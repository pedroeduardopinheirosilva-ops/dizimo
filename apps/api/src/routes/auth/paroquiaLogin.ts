import { FastifyInstance } from 'fastify';
import bcrypt from 'bcrypt';
import { z } from 'zod';
import { db } from '../../db/client';

const schema = z.object({
  email: z.string().email(),
  senha: z.string().min(6),
});

export async function paroquiaLoginRoutes(app: FastifyInstance) {
  app.post('/auth/paroquia/login', async (req, reply) => {
    const { email, senha } = schema.parse(req.body);

    const { rows } = await db.query(
      `SELECT s.*, p.nome AS paroquia_nome
       FROM secretarias s
       JOIN paroquias p ON p.id = s.paroquia_id
       WHERE s.email = $1 AND s.ativo = true AND p.ativo = true`,
      [email]
    );

    if (!rows.length || !(await bcrypt.compare(senha, rows[0].senha_hash))) {
      return reply.status(401).send({ error: 'Credenciais inválidas' });
    }

    const token = app.jwt.sign(
      {
        sub: String(rows[0].id),
        role: rows[0].role,
        paroquia_id: rows[0].paroquia_id,   // scoping de tenant no token
        paroquia_nome: rows[0].paroquia_nome,
      },
      { expiresIn: '8h' }
    );

    return reply
      .setCookie('dizimo_token', token, { httpOnly: true, path: '/', sameSite: 'lax' })
      .send({ ok: true, paroquia: rows[0].paroquia_nome });
  });

  app.post('/auth/logout', async (req, reply) => {
    return reply.clearCookie('dizimo_token').send({ ok: true });
  });
}
