import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { db } from '../../db/client';
import { requireSecretary } from '../../middlewares/requireSecretary';
import { sicoob } from '../../services/sicoob.service';
import { gerarTxid } from '../../services/pix.service';
import { getTaxaEfetiva, calcularTaxa } from '../../services/taxa.service';

export async function paroquiaCobrancasRoutes(app: FastifyInstance) {

  /**
   * Gera cobrança PIX para um fiel no mês atual (ou mês informado).
   * Retorna o QR Code + copia e cola prontos para enviar.
   */
  app.post('/paroquia/cobrancas/gerar', { preHandler: requireSecretary }, async (req, reply) => {
    const { fiel_id, referencia_mes } = z.object({
      fiel_id: z.number(),
      referencia_mes: z.string().regex(/^\d{4}-\d{2}$/).optional(),
    }).parse(req.body);

    const paroquiaId = req.paroquiaId!;
    const mes = referencia_mes ?? new Date().toISOString().slice(0, 7);

    // Busca fiel e paróquia
    const { rows: fieis } = await db.query(
      `SELECT f.*, p.nome AS paroquia_nome, p.cidade, p.sicoob_chave_pix, p.padre_nome
       FROM fieis f JOIN paroquias p ON p.id = f.paroquia_id
       WHERE f.id = $1 AND f.paroquia_id = $2`,
      [fiel_id, paroquiaId]
    );
    if (!fieis.length) return reply.status(404).send({ error: 'Fiel não encontrado' });
    const fiel = fieis[0];

    // Verifica se já tem cobrança no mês
    const { rows: existente } = await db.query(
      `SELECT * FROM cobrancas WHERE fiel_id = $1 AND referencia_mes = $2`,
      [fiel_id, mes]
    );

    if (existente.length) {
      // Retorna a cobrança existente com QR code
      const c = existente[0];
      return {
        id: c.id,
        txid: c.pix_txid,
        payload: c.pix_payload,
        qrcode_dataurl: c.pix_qrcode ? `data:image/png;base64,${c.pix_qrcode}` : null,
        qrcode_base64: c.pix_qrcode,
        status: c.status,
        valor: c.valor_bruto,
        referencia_mes: mes,
        ja_existia: true,
      };
    }

    // Calcula taxa
    const taxaPct = await getTaxaEfetiva(paroquiaId);
    const { valor_bruto, valor_taxa, valor_liquido } = calcularTaxa(fiel.valor_dizimo, taxaPct);

    // Gera txid único
    const txid = gerarTxid(fiel_id, mes);

    // Monta descrição
    const [ano, mesNum] = mes.split('-');
    const descricao = `Dizimo ${mesNum}/${ano} ${fiel.nome}`.slice(0, 72);

    // Gera PIX (Sicoob API ou local)
    const chavePix = fiel.sicoob_chave_pix || sicoob.getPixKey();
    const pix = await sicoob.criarCobranca({
      txid,
      valor: valor_bruto,
      nomeRecebedor: fiel.paroquia_nome,
      cidadeRecebedor: fiel.cidade ?? 'BRASIL',
      chavePix,
      descricao,
      expiracao: 2592000, // 30 dias
    });

    // Persiste cobrança no banco
    const { rows } = await db.query(`
      INSERT INTO cobrancas (
        paroquia_id, fiel_id, fiel_nome, fiel_cpf,
        valor_bruto, taxa_plataforma, valor_taxa, valor_liquido,
        referencia_mes, pix_txid, pix_payload, pix_qrcode, status
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'pendente')
      RETURNING *
    `, [
      paroquiaId, fiel_id, fiel.nome, fiel.cpf,
      valor_bruto, taxaPct, valor_taxa, valor_liquido,
      mes, pix.txid, pix.payload, pix.qrcode_base64,
    ]);

    const c = rows[0];
    return reply.status(201).send({
      id: c.id,
      txid: pix.txid,
      payload: pix.payload,
      qrcode_dataurl: pix.qrcode_dataurl,
      qrcode_base64: pix.qrcode_base64,
      status: 'pendente',
      valor: valor_bruto,
      valor_taxa,
      valor_liquido,
      taxa_pct: taxaPct,
      referencia_mes: mes,
      via_sicoob: pix.via_sicoob,
      ja_existia: false,
    });
  });

  /**
   * Gera cobranças PIX para TODOS os fiéis ativos do mês (disparo em lote).
   * Retorna lista com status de cada geração.
   */
  app.post('/paroquia/cobrancas/gerar-lote', { preHandler: requireSecretary }, async (req, reply) => {
    const { referencia_mes } = z.object({
      referencia_mes: z.string().regex(/^\d{4}-\d{2}$/).optional(),
    }).parse(req.body);

    const paroquiaId = req.paroquiaId!;
    const mes = referencia_mes ?? new Date().toISOString().slice(0, 7);

    const { rows: fieis } = await db.query(
      `SELECT f.*, p.nome AS paroquia_nome, p.cidade, p.sicoob_chave_pix
       FROM fieis f JOIN paroquias p ON p.id = f.paroquia_id
       WHERE f.paroquia_id = $1 AND f.ativo = true`,
      [paroquiaId]
    );

    const taxaPct = await getTaxaEfetiva(paroquiaId);
    const resultados: any[] = [];

    for (const fiel of fieis) {
      try {
        // Pula se já gerada
        const { rows: ex } = await db.query(
          'SELECT id FROM cobrancas WHERE fiel_id = $1 AND referencia_mes = $2',
          [fiel.id, mes]
        );
        if (ex.length) {
          resultados.push({ fiel_id: fiel.id, nome: fiel.nome, status: 'já_existia', id: ex[0].id });
          continue;
        }

        const { valor_bruto, valor_taxa, valor_liquido } = calcularTaxa(fiel.valor_dizimo, taxaPct);
        const txid = gerarTxid(fiel.id, mes);
        const [ano, mesNum] = mes.split('-');

        const pix = await sicoob.criarCobranca({
          txid,
          valor: valor_bruto,
          nomeRecebedor: fiel.paroquia_nome,
          cidadeRecebedor: fiel.cidade ?? 'BRASIL',
          chavePix: fiel.sicoob_chave_pix || sicoob.getPixKey(),
          descricao: `Dizimo ${mesNum}/${ano} ${fiel.nome}`.slice(0, 72),
          expiracao: 2592000,
        });

        const { rows } = await db.query(`
          INSERT INTO cobrancas (
            paroquia_id, fiel_id, fiel_nome, fiel_cpf,
            valor_bruto, taxa_plataforma, valor_taxa, valor_liquido,
            referencia_mes, pix_txid, pix_payload, pix_qrcode, status
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'pendente')
          RETURNING id
        `, [
          paroquiaId, fiel.id, fiel.nome, fiel.cpf,
          valor_bruto, taxaPct, valor_taxa, valor_liquido,
          mes, pix.txid, pix.payload, pix.qrcode_base64,
        ]);

        resultados.push({ fiel_id: fiel.id, nome: fiel.nome, status: 'gerado', id: rows[0].id, txid: pix.txid });
      } catch (err: any) {
        resultados.push({ fiel_id: fiel.id, nome: fiel.nome, status: 'erro', erro: err.message });
      }
    }

    return {
      mes,
      total: fieis.length,
      gerados: resultados.filter(r => r.status === 'gerado').length,
      ja_existiam: resultados.filter(r => r.status === 'já_existia').length,
      erros: resultados.filter(r => r.status === 'erro').length,
      resultados,
    };
  });

  /**
   * Busca cobrança existente (com QR Code) de um fiel no mês.
   */
  app.get('/paroquia/cobrancas/:fielId/:mes', { preHandler: requireSecretary }, async (req, reply) => {
    const { fielId, mes } = req.params as { fielId: string; mes: string };

    const { rows } = await db.query(
      `SELECT c.*, f.nome, f.telefone, f.email
       FROM cobrancas c JOIN fieis f ON f.id = c.fiel_id
       WHERE c.fiel_id = $1 AND c.referencia_mes = $2 AND c.paroquia_id = $3`,
      [fielId, mes, req.paroquiaId]
    );

    if (!rows.length) return reply.status(404).send({ error: 'Cobrança não encontrada' });

    const c = rows[0];
    return {
      ...c,
      qrcode_dataurl: c.pix_qrcode ? `data:image/png;base64,${c.pix_qrcode}` : null,
    };
  });

  /**
   * Webhook Sicoob — confirma pagamento automaticamente.
   */
  app.post('/webhooks/sicoob/:paroquiaId', async (req, reply) => {
    const { paroquiaId } = req.params as { paroquiaId: string };
    const body = req.body as any;
    const pixList = body?.pix ?? [];

    for (const pix of pixList) {
      const { txid, endToEndId, valor, horario } = pix;

      await db.query(`
        UPDATE cobrancas
        SET status = 'pago', pago_em = $1, sicoob_e2eid = $2
        WHERE pix_txid = $3 AND paroquia_id = $4 AND status = 'pendente'
      `, [horario, endToEndId, txid, paroquiaId]);

      console.log(`[Webhook] Pago: txid=${txid} | e2e=${endToEndId} | R$${valor}`);
    }

    return reply.send({ ok: true });
  });
}
