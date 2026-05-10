import cron from 'node-cron';
import { db } from '../db/client';
import { sicoob } from '../services/sicoob.service';
import { gerarTxid } from '../services/pix.service';
import { getTaxaEfetiva, calcularTaxa } from '../services/taxa.service';
import { disparoQueue } from '../queues/disparo.queue';

const TEMPLATE_WA_PADRAO = `Paz e Bem, {nome}! 🙏

Chegou a hora do seu dízimo de {mes}/{ano} — {paroquia}.

Valor: {valor}
Vencimento: {vencimento}

Pague pelo PIX (copia e cola):
{pix_payload}

Que Deus abençoe sua generosidade!
— {padre}, {paroquia}`;

/**
 * Todo dia 5 de cada mês às 8h:
 * Para cada paróquia ativa, gera QR Codes e enfileira disparos
 * para todos os fiéis ativos.
 */
export function iniciarCron() {
  cron.schedule('0 8 5 * *', async () => {
    const mes = new Date().toISOString().slice(0, 7);
    console.log(`[CRON] Iniciando disparo mensal — ${mes}`);

    const { rows: paroquias } = await db.query(
      `SELECT id, nome, cidade, sicoob_chave_pix, padre_nome,
              template_whatsapp, template_email_assunto, template_email_corpo
       FROM paroquias WHERE ativo = true`
    );

    for (const p of paroquias) {
      try {
        await dispararParaParoquia(p, mes);
        console.log(`[CRON] ✓ ${p.nome} — jobs enfileirados`);
      } catch (err: any) {
        console.error(`[CRON] ✗ ${p.nome}: ${err.message}`);
      }
    }
  }, { timezone: 'America/Sao_Paulo' });

  console.log('[CRON] Agendado: todo dia 5 às 8h (America/Sao_Paulo)');
}

async function dispararParaParoquia(paroquia: any, mes: string) {
  const { rows: fieis } = await db.query(
    `SELECT * FROM fieis WHERE paroquia_id = $1 AND ativo = true ORDER BY nome`,
    [paroquia.id]
  );

  const taxaPct  = await getTaxaEfetiva(paroquia.id);
  const chavePix = paroquia.sicoob_chave_pix || sicoob.getPixKey();

  for (let i = 0; i < fieis.length; i++) {
    const fiel = fieis[i];

    // Pula se já tem cobrança e já foram enviadas as mensagens
    const { rows: ex } = await db.query(
      `SELECT id FROM cobrancas WHERE fiel_id = $1 AND referencia_mes = $2`,
      [fiel.id, mes]
    );

    let cobrancaId: number;

    if (ex.length) {
      cobrancaId = ex[0].id;
    } else {
      const { valor_bruto, valor_taxa, valor_liquido } = calcularTaxa(fiel.valor_dizimo, taxaPct);
      const [ano, mesNum] = mes.split('-');
      const pix = await sicoob.criarCobranca({
        txid: gerarTxid(fiel.id, mes),
        valor: valor_bruto,
        nomeRecebedor: paroquia.nome,
        cidadeRecebedor: paroquia.cidade ?? 'BRASIL',
        chavePix,
        descricao: `Dizimo ${mesNum}/${ano} ${fiel.nome}`.slice(0, 72),
        expiracao: 2592000,
      });

      const { rows } = await db.query(`
        INSERT INTO cobrancas (
          paroquia_id, fiel_id, fiel_nome, fiel_cpf,
          valor_bruto, taxa_plataforma, valor_taxa, valor_liquido,
          referencia_mes, pix_txid, pix_payload, pix_qrcode, status
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'pendente')
        ON CONFLICT (fiel_id, referencia_mes) DO NOTHING
        RETURNING id
      `, [
        paroquia.id, fiel.id, fiel.nome, fiel.cpf,
        calcularTaxa(fiel.valor_dizimo, taxaPct).valor_bruto, taxaPct,
        calcularTaxa(fiel.valor_dizimo, taxaPct).valor_taxa,
        calcularTaxa(fiel.valor_dizimo, taxaPct).valor_liquido,
        mes, pix.txid, pix.payload, pix.qrcode_base64,
      ]);

      if (!rows.length) continue; // conflito, já existia
      cobrancaId = rows[0].id;
    }

    // Busca cobrança completa para ter payload e qrcode
    const { rows: [cob] } = await db.query(
      `SELECT * FROM cobrancas WHERE id = $1`, [cobrancaId]
    );

    await disparoQueue.add(
      `cron-${fiel.id}-${mes}`,
      {
        cobranca_id: cob.id,
        fiel_nome: fiel.nome,
        fiel_cpf:  fiel.cpf,
        telefone:  fiel.telefone ?? '',
        email:     fiel.email    ?? null,
        valor_bruto: Number(cob.valor_bruto),
        dia_vencimento: fiel.dia_vencimento,
        referencia_mes: mes,
        pix_payload:  cob.pix_payload ?? '',
        pix_qrcode:   cob.pix_qrcode  ?? '',
        paroquia_nome: paroquia.nome,
        paroquia_id:  paroquia.id,
        padre_nome:   paroquia.padre_nome ?? '',
        template_whatsapp:      paroquia.template_whatsapp      || TEMPLATE_WA_PADRAO,
        template_email_assunto: paroquia.template_email_assunto || 'Dízimo {mes}/{ano} — {paroquia}',
        template_email_corpo:   paroquia.template_email_corpo   || '<p>Olá {nome}, segue seu dízimo.</p>',
        canais: ['whatsapp', 'email'],
      },
      {
        delay:  i * 12_000,
        jobId:  `cron-${fiel.id}-${mes}`,
      }
    );
  }
}
