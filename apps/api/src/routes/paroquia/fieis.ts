import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { db } from '../../db/client';
import { requireSecretary } from '../../middlewares/requireSecretary';

const fielSchema = z.object({
  nome: z.string().min(3),
  cpf: z.string().length(11),
  email: z.union([z.string().email(), z.literal(''), z.null()]).optional().transform(v => v || null),
  telefone: z.string().optional().transform(v => v || null),
  valor_dizimo: z.number().positive(),
  dia_vencimento: z.number().int().min(1).max(28).default(10),
});

export async function paroquiaFieisRoutes(app: FastifyInstance) {
  // Lista fiéis com busca e totais
  app.get('/paroquia/fieis', { preHandler: requireSecretary }, async (req, reply) => {
    const { busca, ativo } = req.query as any;
    const paroquiaId = req.paroquiaId!;

    let where = 'WHERE f.paroquia_id = $1';
    const params: any[] = [paroquiaId];
    let i = 2;

    if (busca) {
      where += ` AND (f.nome ILIKE $${i} OR f.cpf LIKE $${i})`;
      params.push(`%${busca}%`);
      i++;
    }
    if (ativo !== undefined) {
      where += ` AND f.ativo = $${i++}`;
      params.push(ativo === 'true');
    }

    const { rows } = await db.query(`
      SELECT
        f.*,
        COUNT(c.id) FILTER (WHERE c.status = 'pago')          AS total_pagamentos,
        SUM(c.valor_bruto) FILTER (WHERE c.status = 'pago')   AS total_arrecadado,
        MAX(c.pago_em)                                          AS ultimo_pagamento
      FROM fieis f
      LEFT JOIN cobrancas c ON c.fiel_id = f.id
      ${where}
      GROUP BY f.id
      ORDER BY f.nome
    `, params);

    return rows;
  });

  // Detalhe do fiel com histórico completo
  app.get('/paroquia/fieis/:id', { preHandler: requireSecretary }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const paroquiaId = req.paroquiaId!;

    const [fiel, historico] = await Promise.all([
      db.query(
        'SELECT * FROM fieis WHERE id = $1 AND paroquia_id = $2',
        [id, paroquiaId]
      ),
      db.query(`
        SELECT referencia_mes, valor_bruto, valor_taxa, valor_liquido,
               status, pago_em, pix_txid, sicoob_e2eid
        FROM cobrancas
        WHERE fiel_id = $1
        ORDER BY referencia_mes DESC
      `, [id]),
    ]);

    if (!fiel.rows.length) return reply.status(404).send({ error: 'Fiel não encontrado' });
    return { fiel: fiel.rows[0], historico: historico.rows };
  });

  // Cadastra fiel
  app.post('/paroquia/fieis', { preHandler: requireSecretary }, async (req, reply) => {
    const data = fielSchema.parse(req.body);
    const paroquiaId = req.paroquiaId!;

    const { rows } = await db.query(`
      INSERT INTO fieis (paroquia_id, nome, cpf, email, telefone, valor_dizimo, dia_vencimento)
      VALUES ($1,$2,$3,$4,$5,$6,$7)
      RETURNING *
    `, [paroquiaId, data.nome, data.cpf, data.email ?? null,
        data.telefone ?? null, data.valor_dizimo, data.dia_vencimento]);

    return reply.status(201).send(rows[0]);
  });

  // Edita fiel
  app.patch('/paroquia/fieis/:id', { preHandler: requireSecretary }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const paroquiaId = req.paroquiaId!;
    const data = fielSchema.partial().parse(req.body);

    const fields = Object.entries(data).map(([k], i) => `${k} = $${i + 3}`).join(', ');
    const values = Object.values(data);

    if (!fields) return reply.status(400).send({ error: 'Nenhum campo' });

    const { rows } = await db.query(
      `UPDATE fieis SET ${fields} WHERE id = $1 AND paroquia_id = $2 RETURNING *`,
      [id, paroquiaId, ...values]
    );

    return rows[0];
  });

  // Soft delete
  app.delete('/paroquia/fieis/:id', { preHandler: requireSecretary }, async (req, reply) => {
    const { id } = req.params as { id: string };
    await db.query(
      'UPDATE fieis SET ativo = false WHERE id = $1 AND paroquia_id = $2',
      [id, req.paroquiaId]
    );
    return { ok: true };
  });
}
