import { FastifyInstance } from 'fastify';
import { db } from '../../db/client';
import { requireAdmin } from '../../middlewares/requireAdmin';
import multipart from '@fastify/multipart';

export async function adminCertificadoRoutes(app: FastifyInstance) {
  await app.register(multipart, { limits: { fileSize: 5 * 1024 * 1024 } }); // 5MB

  app.post('/admin/paroquias/:id/certificado', { preHandler: requireAdmin }, async (req, reply) => {
    const { id } = req.params as { id: string };

    const data = await req.file();
    if (!data) return reply.status(400).send({ error: 'Nenhum arquivo enviado' });

    const buffer = await data.toBuffer();
    const base64 = buffer.toString('base64');

    await db.query(`
      UPDATE paroquias
      SET sicoob_certificado = $1, sicoob_certificado_nome = $2, atualizado_em = NOW()
      WHERE id = $3
    `, [base64, data.filename, id]);

    return { ok: true, nome: data.filename, tamanho: buffer.length };
  });
}
