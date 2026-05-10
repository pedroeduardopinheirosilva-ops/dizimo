import { FastifyInstance } from 'fastify';
import bcrypt from 'bcrypt';
import { z } from 'zod';
import { db } from '../../db/client';

const schema = z.object({
  email: z.string().email(),
  senha: z.string().min(6),
});

export async function adminLoginRoutes(app: FastifyInstance) {
  app.post('/auth/admin/login', async (req, reply) => {
    const { email, senha } = schema.parse(req.body);

    const { rows } = await db.query(
      'SELECT * FROM platform_admins WHERE email = $1 AND ativo = true',
      [email]
    );

    if (!rows.length || !(await bcrypt.compare(senha, rows[0].senha_hash))) {
      return reply.status(401).send({ error: 'Credenciais inválidas' });
    }

    const token = app.jwt.sign(
      {
        sub: String(rows[0].id),
        role: 'plataforma_admin',
        nome: rows[0].nome,
      },
      { expiresIn: '8h' }
    );

    return reply
      .setCookie('dizimo_token', token, { httpOnly: true, path: '/', sameSite: 'lax' })
      .send({ ok: true, nome: rows[0].nome });
  });
}
