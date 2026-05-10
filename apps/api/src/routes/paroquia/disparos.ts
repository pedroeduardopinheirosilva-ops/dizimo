import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { db } from '../../db/client';
import { requireSecretary } from '../../middlewares/requireSecretary';
import { sicoob } from '../../services/sicoob.service';
import { gerarTxid } from '../../services/pix.service';
import { getTaxaEfetiva, calcularTaxa } from '../../services/taxa.service';
import { disparoQueue } from '../../queues/disparo.queue';

const TEMPLATE_WA_PADRAO = `Paz e Bem, {nome}! 🙏
"Trazei todos os dízimos à casa do tesouro... e provai-me nisto, diz o Senhor dos Exércitos, se eu não vos abrir as janelas do céu e não derramar sobre vós uma bênção sem medida."
— Malaquias 3:10

Chegou o momento de renovar sua oferta de dízimo referente a {mes}/{ano}.

💰 Valor: R$ {valor}
📅 Vencimento: {vencimento}

Nas próximas mensagens você recebe o PIX copia e cola e o QR Code para pagamento. É rápido e seguro! 😊

Que Deus abençoe imensamente sua generosidade e fidelidade!
— {padre} | {paroquia}`;

export async function paroquiaDisparosRoutes(app: FastifyInstance) {

  /**
   * Dispara dízimos em lote para todos os fiéis ativos do mês.
   * 1. Gera QR Code PIX para cada fiel (se ainda não existe)
   * 2. Enfileira envio por WhatsApp e/ou e-mail com throttle
   */
  app.post('/paroquia/disparos/enviar', { preHandler: requireSecretary }, async (req, reply) => {
    const { referencia_mes, canais } = z.object({
      referencia_mes: z.string().regex(/^\d{4}-\d{2}$/).optional(),
      canais:         z.array(z.enum(['whatsapp', 'email'])).default(['whatsapp', 'email']),
    }).parse(req.body);

    const paroquiaId = req.paroquiaId!;
    const mes        = referencia_mes ?? new Date().toISOString().slice(0, 7);

    // Busca paróquia e templates
    const { rows: [paroquia] } = await db.query(
      `SELECT nome, cidade, sicoob_chave_pix, padre_nome,
              template_whatsapp, template_aviso_pix, template_aviso_qrcode
       FROM paroquias WHERE id = $1`,
      [paroquiaId]
    );

    const templates = {
      whatsapp:      paroquia.template_whatsapp      || TEMPLATE_WA_PADRAO,
      aviso_pix:     paroquia.template_aviso_pix     || '',
      aviso_qrcode:  paroquia.template_aviso_qrcode  || '',
    };

    // Busca todos os fiéis ativos
    const { rows: fieis } = await db.query(
      `SELECT * FROM fieis WHERE paroquia_id = $1 AND ativo = true ORDER BY nome`,
      [paroquiaId]
    );

    const taxaPct = await getTaxaEfetiva(paroquiaId);
    const chavePix = paroquia.sicoob_chave_pix || sicoob.getPixKey();

    let gerados = 0, jaExistiam = 0, erros = 0, enfileirados = 0;
    const detalhes: any[] = [];

    for (let i = 0; i < fieis.length; i++) {
      const fiel = fieis[i];

      try {
        // Busca ou gera cobrança
        let cobranca: any;
        const { rows: ex } = await db.query(
          `SELECT * FROM cobrancas WHERE fiel_id = $1 AND referencia_mes = $2`,
          [fiel.id, mes]
        );

        if (ex.length) {
          cobranca = ex[0];
          jaExistiam++;
        } else {
          // Gera PIX + QR Code
          const { valor_bruto, valor_taxa, valor_liquido } = calcularTaxa(Number(fiel.valor_dizimo), taxaPct);
          const txid = gerarTxid(fiel.id, mes);
          const [ano, mesNum] = mes.split('-');

          const pix = await sicoob.criarCobranca({
            txid,
            valor: valor_bruto,
            nomeRecebedor: paroquia.nome,
            cidadeRecebedor: paroquia.cidade ?? 'BRASIL',
            chavePix,
            descricao: `Dizimo ${mesNum}/${ano} ${fiel.nome}`.slice(0, 72),
            expiracao: 2592000, // 30 dias
          });

          const { rows } = await db.query(`
            INSERT INTO cobrancas (
              paroquia_id, fiel_id, fiel_nome, fiel_cpf,
              valor_bruto, taxa_plataforma, valor_taxa, valor_liquido,
              referencia_mes, pix_txid, pix_payload, pix_qrcode, status
            ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'pendente')
            RETURNING *
          `, [
            paroquiaId, fiel.id, fiel.nome, fiel.cpf,
            valor_bruto, taxaPct, valor_taxa, valor_liquido,
            mes, pix.txid, pix.payload, pix.qrcode_base64,
          ]);

          cobranca = rows[0];
          gerados++;
        }

        // Enfileira envio com delay escalonado (12s entre cada fiel)
        // jobId inclui timestamp para permitir re-disparos sem bloqueio de deduplicação
        const jobId = `dizimo-${fiel.id}-${mes}-${Date.now()}`;
        await disparoQueue.add(
          jobId,
          {
            cobranca_id:  cobranca.id,
            fiel_nome:    fiel.nome,
            fiel_cpf:     fiel.cpf,
            telefone:     fiel.telefone ?? '',
            email:        fiel.email    ?? null,
            valor_bruto:  Number(cobranca.valor_bruto),
            dia_vencimento: fiel.dia_vencimento,
            referencia_mes: mes,
            pix_payload:  cobranca.pix_payload  ?? '',
            pix_qrcode:   cobranca.pix_qrcode   ?? '',
            paroquia_nome: paroquia.nome,
            paroquia_id:  paroquiaId,
            padre_nome:   paroquia.padre_nome   ?? '',
            template_whatsapp:     templates.whatsapp,
            template_aviso_pix:    templates.aviso_pix,
            template_aviso_qrcode: templates.aviso_qrcode,
            canais,
          },
          {
            delay: i * 12_000,   // 12s entre cada fiel
            jobId,
          }
        );

        enfileirados++;
        detalhes.push({ nome: fiel.nome, status: 'enfileirado', delay_s: i * 12 });

      } catch (err: any) {
        erros++;
        detalhes.push({ nome: fiel.nome, status: 'erro', erro: err.message });
      }
    }

    const tempo_estimado_min = Math.ceil((fieis.length * 12) / 60);

    return {
      mes,
      canais,
      total_fieis:   fieis.length,
      qr_gerados:    gerados,
      qr_ja_existiam: jaExistiam,
      enfileirados,
      erros,
      tempo_estimado_min,
      detalhes,
    };
  });

  /**
   * Status da fila de disparos.
   */
  app.get('/paroquia/disparos/status', { preHandler: requireSecretary }, async (req, reply) => {
    const [waiting, active, completed, failed] = await Promise.all([
      disparoQueue.getWaitingCount(),
      disparoQueue.getActiveCount(),
      disparoQueue.getCompletedCount(),
      disparoQueue.getFailedCount(),
    ]);

    const jobs = await disparoQueue.getJobs(['active', 'waiting'], 0, 10);

    return {
      fila: { waiting, active, completed, failed },
      proximos: jobs.map(j => ({
        nome: j.data?.fiel_nome,
        canal: j.data?.canais,
        delay_restante_s: j.opts.delay ? Math.max(0, Math.round((j.opts.delay - Date.now()) / 1000)) : 0,
      })),
    };
  });

  /**
   * Histórico de envios do mês.
   */
  app.get('/paroquia/disparos/historico', { preHandler: requireSecretary }, async (req, reply) => {
    const { mes } = req.query as { mes?: string };
    const refMes  = mes ?? new Date().toISOString().slice(0, 7);
    const paroquiaId = req.paroquiaId!;

    const { rows } = await db.query(`
      SELECT
        c.fiel_nome, c.fiel_cpf, c.valor_bruto, c.status AS status_cobranca,
        json_agg(json_build_object(
          'canal',      e.canal,
          'status',     e.status,
          'enviado_em', e.enviado_em,
          'erro',       e.erro
        ) ORDER BY e.enviado_em) AS envios
      FROM cobrancas c
      LEFT JOIN envios e ON e.cobranca_id = c.id
      WHERE c.paroquia_id = $1 AND c.referencia_mes = $2
      GROUP BY c.id, c.fiel_nome, c.fiel_cpf, c.valor_bruto, c.status
      ORDER BY c.fiel_nome
    `, [paroquiaId, refMes]);

    const resumo = {
      total:         rows.length,
      whatsapp_ok:   rows.filter(r => r.envios?.some((e: any) => e.canal === 'whatsapp' && e.status === 'enviado')).length,
      email_ok:      rows.filter(r => r.envios?.some((e: any) => e.canal === 'email'     && e.status === 'enviado')).length,
      sem_envio:     rows.filter(r => !r.envios || r.envios.every((e: any) => e.status === null)).length,
    };

    return { mes: refMes, resumo, fieis: rows };
  });
}
