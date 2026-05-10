import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { db } from '../../db/client';
import { requireAdmin } from '../../middlewares/requireAdmin';

const configSchema = z.object({
  taxa_padrao_global:   z.number().min(0).max(100).optional(),
  plataforma_chave_pix: z.string().optional(),
  plataforma_nome:      z.string().optional(),
  auto_reply_template:  z.string().optional(),
  evolution_url:        z.string().optional(),
  evolution_apikey:     z.string().optional(),
  evolution_instance:   z.string().optional(),
});

export async function adminConfiguracoesRoutes(app: FastifyInstance) {
  app.get('/admin/configuracoes', { preHandler: requireAdmin }, async (req, reply) => {
    const { rows } = await db.query('SELECT chave, valor FROM configuracoes_plataforma');
    return Object.fromEntries(rows.map(r => [r.chave, r.valor]));
  });

  app.patch('/admin/configuracoes', { preHandler: requireAdmin }, async (req, reply) => {
    const data = configSchema.parse(req.body);

    for (const [chave, valor] of Object.entries(data)) {
      if (valor === undefined) continue;
      await db.query(`
        INSERT INTO configuracoes_plataforma (chave, valor, atualizado_em)
        VALUES ($1, $2, NOW())
        ON CONFLICT (chave) DO UPDATE SET valor = $2, atualizado_em = NOW()
      `, [chave, String(valor)]);
    }

    return { ok: true };
  });
}
