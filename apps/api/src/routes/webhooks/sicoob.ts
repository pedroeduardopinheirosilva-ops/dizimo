/**
 * Webhook Sicoob PIX — DizimoFácil
 *
 * Fluxo:
 *   1. Fiel paga o QR Code PIX → Sicoob confirma
 *   2. Sicoob envia POST /webhooks/sicoob com o txid
 *   3. Marcamos cobrança como "pago"
 *   4. Enviamos recibo via WhatsApp usando template_recibo da paróquia
 */

import { FastifyInstance } from 'fastify';
import { db } from '../../db/client';
import { enviarTexto } from '../../services/whatsapp.service';
import { metaWhatsappReady, metaEnviarTexto } from '../../services/whatsapp.meta.service';

const MESES = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho',
               'Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];

const TEMPLATE_RECIBO_PADRAO = `Paz e Bem, {nome}! 🙏

✅ *Recibo de Dízimo — {paroquia}*

Seu dízimo de *{mes}/{ano}* foi recebido com sucesso!

💰 Valor: *{valor}*
📅 Pago em: {data_pagamento}
🔑 Comprovante: \`{e2eid}\`

Que Deus abençoe a sua generosidade e fidelidade!
— _{padre}, {paroquia}_`;

interface SicoobPixEvent {
  pix: Array<{
    endToEndId: string;
    txid: string;
    valor: string;
    horario: string;
    pagador?: { cpf?: string; cnpj?: string; nome: string };
    infoPagador?: string;
  }>;
}

function renderRecibo(template: string, vars: {
  nome: string;
  paroquia: string;
  mes: string;
  ano: string;
  valor: string;
  data_pagamento: string;
  e2eid: string;
  padre: string;
}): string {
  return template
    .replace(/\{nome\}/g,           vars.nome)
    .replace(/\{paroquia\}/g,       vars.paroquia)
    .replace(/\{mes\}/g,            vars.mes)
    .replace(/\{ano\}/g,            vars.ano)
    .replace(/\{valor\}/g,          vars.valor)
    .replace(/\{data_pagamento\}/g, vars.data_pagamento)
    .replace(/\{e2eid\}/g,          vars.e2eid)
    .replace(/\{padre\}/g,          vars.padre);
}

export async function sicoobWebhookRoutes(app: FastifyInstance) {

  /**
   * Recebe notificações de pagamento PIX do Sicoob.
   * Sicoob exige resposta 200 em até 5s — processa em background.
   */
  app.post('/webhooks/sicoob', async (req, reply) => {
    const body = req.body as SicoobPixEvent;
    const eventos = body?.pix ?? [];

    reply.status(200).send({ ok: true });

    for (const pix of eventos) {
      processarPagamento(pix).catch(err =>
        console.error(`[Webhook] Erro processando txid ${pix.txid}:`, err)
      );
    }
  });

  /**
   * Simula um pagamento PIX (para testes).
   */
  app.post('/webhooks/sicoob/simular', async (req, reply) => {
    const { txid, valor, endToEndId, horario } = req.body as {
      txid: string; valor?: number; endToEndId?: string; horario?: string;
    };
    if (!txid) return reply.status(400).send({ error: 'txid obrigatório' });

    const evento = {
      endToEndId: endToEndId ?? `ESIMULADO${Date.now()}`,
      txid,
      valor: (valor ?? 0).toFixed(2),
      horario: horario ?? new Date().toISOString(),
    };
    const resultado = await processarPagamento(evento);
    return resultado;
  });
}

async function processarPagamento(pix: {
  endToEndId: string;
  txid: string;
  valor: string;
  horario: string;
}) {
  const { txid, endToEndId, valor, horario } = pix;
  console.log(`[Webhook] Processando pagamento txid=${txid} valor=${valor}`);

  // Busca por txid exato ou pela versão de 25 chars (limite EMV do QR Code local)
  const { rows: cobRows } = await db.query(
    `SELECT c.*,
            p.nome       AS paroquia_nome,
            p.padre_nome AS padre_nome,
            p.template_recibo,
            f.telefone   AS fiel_telefone,
            f.nome       AS fiel_nome_completo
     FROM cobrancas c
     JOIN paroquias p ON p.id = c.paroquia_id
     LEFT JOIN fieis f ON f.id = c.fiel_id
     WHERE c.pix_txid = $1
        OR c.pix_txid LIKE LEFT($1, 25) || '%'
        OR LEFT(c.pix_txid, 25) = LEFT($1, 25)`,
    [txid]
  );

  if (!cobRows.length) {
    console.warn(`[Webhook] txid ${txid} não encontrado em cobrancas`);
    return { ignorado: true, motivo: 'txid não encontrado' };
  }

  const cob = cobRows[0];

  if (cob.status === 'pago') {
    console.log(`[Webhook] txid ${txid} já pago — ignorando duplicata`);
    return { ignorado: true, motivo: 'já processado' };
  }

  await db.query(
    `UPDATE cobrancas SET status = 'pago', pago_em = $1, pix_e2eid = $2 WHERE id = $3`,
    [horario, endToEndId, cob.id]
  );

  console.log(`[Webhook] Cobrança #${cob.id} marcada como paga — fiel: ${cob.fiel_nome}`);

  // Enviar recibo via WhatsApp
  const telefone = cob.fiel_telefone;
  if (telefone) {
    const [anoStr, mesStr] = (cob.referencia_mes as string).split('-');
    const mesNome = MESES[parseInt(mesStr, 10) - 1] ?? mesStr;
    const valorFmt = Number(cob.valor_bruto).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    const dataPagamento = (() => {
      try {
        return new Date(horario).toLocaleString('pt-BR', {
          day: '2-digit', month: '2-digit', year: 'numeric',
          hour: '2-digit', minute: '2-digit',
        });
      } catch { return horario; }
    })();

    const templateRecibo = cob.template_recibo || TEMPLATE_RECIBO_PADRAO;
    const mensagem = renderRecibo(templateRecibo, {
      nome:           cob.fiel_nome_completo || cob.fiel_nome,
      paroquia:       cob.paroquia_nome,
      mes:            mesNome,
      ano:            anoStr,
      valor:          valorFmt,
      data_pagamento: dataPagamento,
      e2eid:          endToEndId || '—',
      padre:          cob.padre_nome ? `Pe. ${cob.padre_nome}` : cob.paroquia_nome,
    });

    try {
      if (metaWhatsappReady()) {
        await metaEnviarTexto(telefone, mensagem);
      } else {
        await enviarTexto(telefone, mensagem);
      }
      console.log(`[Webhook] Recibo enviado via WhatsApp para ${telefone}`);
    } catch (e) {
      console.warn(`[Webhook] Falha ao enviar recibo WhatsApp:`, e);
    }
  }

  return {
    processado: true,
    cobranca_id: cob.id,
    fiel: cob.fiel_nome,
    valor_bruto: Number(cob.valor_bruto),
  };
}
