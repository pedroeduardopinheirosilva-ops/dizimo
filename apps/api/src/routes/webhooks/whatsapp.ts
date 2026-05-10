/**
 * Webhook Evolution API — Resposta automática para mensagens recebidas
 * Template editável no admin. Suporta placeholder {paroquia}.
 */
import { FastifyInstance } from 'fastify';
import { db } from '../../db/client';
import { enviarTexto } from '../../services/whatsapp.service';

const TEMPLATE_PADRAO =
  '🤖 Mensagem automática — não responda.\n' +
  'Este WhatsApp é utilizado exclusivamente para o envio do Dízimo Fácil da {paroquia}. ' +
  'Em caso de dúvidas, procure a Secretaria Paroquial pelo número {telefone_secretaria}. 🙏';

async function getTemplate(): Promise<string> {
  try {
    const { rows } = await db.query(
      `SELECT valor FROM configuracoes_plataforma WHERE chave = 'auto_reply_template'`
    );
    return rows[0]?.valor || TEMPLATE_PADRAO;
  } catch {
    return TEMPLATE_PADRAO;
  }
}

async function getParoquiaInfo(telefone: string): Promise<{ nome: string; telefone_secretaria: string }> {
  try {
    const digits = telefone.replace(/\D/g, '');
    const local = digits.startsWith('55') && digits.length >= 12 ? digits.slice(2) : digits;
    const chave = local.slice(0, 2) + local.slice(-8);

    const { rows } = await db.query(`
      SELECT p.nome, p.telefone_secretaria
      FROM fieis f
      JOIN paroquias p ON p.id = f.paroquia_id
      WHERE (LEFT(REGEXP_REPLACE(f.telefone, '[^0-9]', '', 'g'), 2)
          || RIGHT(REGEXP_REPLACE(f.telefone, '[^0-9]', '', 'g'), 8)) = $1
        AND f.ativo = true
      LIMIT 1
    `, [chave]);
    return {
      nome:                 rows[0]?.nome                 || 'Dízimo Fácil',
      telefone_secretaria:  rows[0]?.telefone_secretaria  || '',
    };
  } catch {
    return { nome: 'Dízimo Fácil', telefone_secretaria: '' };
  }
}

export async function whatsappWebhookRoutes(app: FastifyInstance) {

  app.post('/webhooks/whatsapp', async (req, reply) => {
    reply.status(200).send({ ok: true });

    const body = req.body as any;
    if (body?.event !== 'messages.upsert') return;

    const data = body?.data;
    if (data?.key?.fromMe) return;

    const remoteJid: string = data?.key?.remoteJid ?? '';
    if (remoteJid.includes('@g.us')) return;

    const numero = remoteJid.replace('@s.whatsapp.net', '');
    if (!numero) return;

    const instancia: string = body?.instance ?? process.env.EVOLUTION_INSTANCE ?? 'dizimofacil';

    try {
      const [template, paroquia] = await Promise.all([
        getTemplate(),
        getParoquiaInfo(numero),
      ]);

      const mensagem = template
        .replace(/\{paroquia\}/g,             paroquia.nome)
        .replace(/\{telefone_secretaria\}/g,  paroquia.telefone_secretaria);
      await enviarTexto(numero, mensagem, instancia);
      console.log(`[WhatsApp] Resposta automática enviada para ${numero} (paróquia: ${paroquia.nome})`);
    } catch (err: any) {
      console.warn(`[WhatsApp] Falha ao enviar resposta automática para ${numero}:`, err.message);
    }
  });
}
