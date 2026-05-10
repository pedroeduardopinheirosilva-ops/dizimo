import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { db } from '../../db/client';
import { requireSecretary } from '../../middlewares/requireSecretary';

const configSchema = z.object({
  // Identificação
  nome:                  z.string().min(3).optional(),
  diocese:               z.string().optional().nullable(),
  cidade:                z.string().optional().nullable(),
  estado:                z.string().length(2).optional().nullable(),
  cnpj:                  z.string().optional().nullable(),
  padre_nome:            z.string().optional().nullable(),
  telefone_secretaria:   z.string().optional().nullable(),
  // Templates
  template_whatsapp:     z.string().optional(),
  template_aviso_pix:    z.string().optional(),
  template_aviso_qrcode: z.string().optional(),
  template_recibo:       z.string().optional(),
});

export async function paroquiaConfiguracoesRoutes(app: FastifyInstance) {
  app.get('/paroquia/configuracoes', { preHandler: requireSecretary }, async (req, reply) => {
    const { rows } = await db.query(`
      SELECT nome, cnpj, diocese, cidade, estado, padre_nome, telefone_secretaria,
             template_whatsapp, template_aviso_pix, template_aviso_qrcode, template_recibo,
             sicoob_chave_pix, sicoob_cooperativa, sicoob_agencia, sicoob_conta,
             sicoob_certificado_nome, taxa_plataforma
      FROM paroquias WHERE id = $1
    `, [req.paroquiaId]);

    if (!rows.length) return reply.status(404).send({ error: 'Paróquia não encontrada' });
    return rows[0];
  });

  app.patch('/paroquia/configuracoes', { preHandler: requireSecretary }, async (req, reply) => {
    const data = configSchema.parse(req.body);
    const cnpj = data.cnpj ? data.cnpj.replace(/\D/g, '') : undefined;

    try {
      await db.query(`
        UPDATE paroquias SET
          nome                   = COALESCE($2,  nome),
          diocese                = COALESCE($3,  diocese),
          cidade                 = COALESCE($4,  cidade),
          estado                 = COALESCE($5,  estado),
          cnpj                   = COALESCE($6,  cnpj),
          padre_nome             = COALESCE($7,  padre_nome),
          telefone_secretaria    = COALESCE($8,  telefone_secretaria),
          template_whatsapp      = COALESCE($9,  template_whatsapp),
          template_aviso_pix     = COALESCE($10, template_aviso_pix),
          template_aviso_qrcode  = COALESCE($11, template_aviso_qrcode),
          template_recibo        = COALESCE($12, template_recibo),
          atualizado_em          = NOW()
        WHERE id = $1
      `, [
        req.paroquiaId,
        data.nome                  ?? null,
        data.diocese               ?? null,
        data.cidade                ?? null,
        data.estado                ?? null,
        cnpj                       ?? null,
        data.padre_nome            ?? null,
        data.telefone_secretaria   ?? null,
        data.template_whatsapp     ?? null,
        data.template_aviso_pix    ?? null,
        data.template_aviso_qrcode ?? null,
        data.template_recibo       ?? null,
      ]);
    } catch (e: any) {
      if (e.code === '23505' && e.constraint?.includes('cnpj'))
        return reply.status(409).send({ error: 'CNPJ já cadastrado para outra paróquia' });
      throw e;
    }

    return { ok: true };
  });
}
