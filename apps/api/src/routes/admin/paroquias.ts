import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import bcrypt from 'bcrypt';
import { db } from '../../db/client';
import { requireAdmin } from '../../middlewares/requireAdmin';

const taxaSchema = z.object({
  taxa_plataforma: z.number().min(0).max(100).nullable(),
});

const paroquiaSchema = z.object({
  nome: z.string().min(3),
  cnpj: z.string().optional(),
  diocese: z.string().optional(),
  cidade: z.string().optional(),
  estado: z.string().length(2).optional(),
  padre_nome: z.string().optional().nullable(),
  plano_id: z.number().optional(),
  taxa_plataforma: z.number().min(0).max(100).nullable().optional(),
  ativo: z.boolean().optional(),
  evolution_instance: z.string().optional().nullable(),
  sicoob_chave_pix: z.string().optional(),
  sicoob_client_id: z.string().optional(),
  sicoob_client_secret: z.string().optional(),
  sicoob_cooperativa: z.string().optional(),
  sicoob_conta: z.string().optional(),
  sicoob_agencia: z.string().optional(),
});

export async function adminParoquiasRoutes(app: FastifyInstance) {
  // Lista todas as paróquias com totais do mês atual
  app.get('/admin/paroquias', { preHandler: requireAdmin }, async (req, reply) => {
    const mesAtual = new Date().toISOString().slice(0, 7); // 'YYYY-MM'

    const { rows } = await db.query(`
      SELECT
        p.*,
        pl.nome                                           AS plano_nome,
        pl.taxa_padrao                                    AS plano_taxa_padrao,
        COALESCE(p.taxa_plataforma, pl.taxa_padrao, 2.5)  AS taxa_efetiva,
        COUNT(f.id)                                       AS total_fieis,
        COUNT(c.id) FILTER (WHERE c.status = 'pago'
          AND c.referencia_mes = $1)                      AS pagos_mes,
        SUM(c.valor_bruto) FILTER (WHERE c.status = 'pago'
          AND c.referencia_mes = $1)                      AS arrecadado_mes,
        SUM(c.valor_taxa) FILTER (WHERE c.status = 'pago'
          AND c.referencia_mes = $1)                      AS taxa_mes
      FROM paroquias p
      LEFT JOIN planos pl ON pl.id = p.plano_id
      LEFT JOIN fieis f ON f.paroquia_id = p.id AND f.ativo = true
      LEFT JOIN cobrancas c ON c.paroquia_id = p.id
      GROUP BY p.id, pl.nome, pl.taxa_padrao
      ORDER BY p.nome
    `, [mesAtual]);

    return rows;
  });

  // Detalhe de uma paróquia
  app.get('/admin/paroquias/:id', { preHandler: requireAdmin }, async (req, reply) => {
    const { id } = req.params as { id: string };

    if (isNaN(parseInt(id))) return reply.status(404).send({ error: 'Paróquia não encontrada' });

    const [paroquia, repasses, ultimosMeses] = await Promise.all([
      db.query(`
        SELECT p.*, pl.nome AS plano_nome, pl.taxa_padrao,
               COALESCE(p.taxa_plataforma, pl.taxa_padrao, 2.5) AS taxa_efetiva
        FROM paroquias p LEFT JOIN planos pl ON pl.id = p.plano_id
        WHERE p.id = $1
      `, [id]),

      db.query(`
        SELECT * FROM repasses WHERE paroquia_id = $1
        ORDER BY periodo_inicio DESC LIMIT 12
      `, [id]),

      db.query(`
        SELECT referencia_mes,
          COUNT(*) FILTER (WHERE status = 'pago')       AS pagos,
          COUNT(*) FILTER (WHERE status = 'pendente')   AS pendentes,
          SUM(valor_bruto) FILTER (WHERE status = 'pago')  AS total_bruto,
          SUM(valor_taxa) FILTER (WHERE status = 'pago')   AS total_taxa,
          SUM(valor_liquido) FILTER (WHERE status = 'pago') AS total_liquido
        FROM cobrancas
        WHERE paroquia_id = $1
        GROUP BY referencia_mes ORDER BY referencia_mes DESC LIMIT 12
      `, [id]),
    ]);

    if (!paroquia.rows.length) return reply.status(404).send({ error: 'Paróquia não encontrada' });

    return {
      paroquia: paroquia.rows[0],
      repasses: repasses.rows,
      historico_meses: ultimosMeses.rows,
    };
  });

  // Cadastra nova paróquia
  app.post('/admin/paroquias', { preHandler: requireAdmin }, async (req, reply) => {
    const data = paroquiaSchema.parse(req.body);

    const { rows } = await db.query(`
      INSERT INTO paroquias (nome, cnpj, diocese, cidade, estado, plano_id, taxa_plataforma,
        sicoob_chave_pix, sicoob_client_id, sicoob_client_secret,
        sicoob_cooperativa, sicoob_conta, sicoob_agencia)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
      RETURNING *
    `, [
      data.nome, data.cnpj ?? null, data.diocese ?? null, data.cidade ?? null,
      data.estado ?? null, data.plano_id ?? null, data.taxa_plataforma ?? null,
      data.sicoob_chave_pix ?? null, data.sicoob_client_id ?? null,
      data.sicoob_client_secret ?? null, data.sicoob_cooperativa ?? null,
      data.sicoob_conta ?? null, data.sicoob_agencia ?? null,
    ]);

    return reply.status(201).send(rows[0]);
  });

  // Atualiza paróquia — incluindo taxa_plataforma
  app.patch('/admin/paroquias/:id', { preHandler: requireAdmin }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const data = paroquiaSchema.partial().parse(req.body);

    const fields = Object.entries(data)
      .map(([key], i) => `${key} = $${i + 2}`)
      .join(', ');
    const values = Object.values(data);

    if (!fields) return reply.status(400).send({ error: 'Nenhum campo para atualizar' });

    const { rows } = await db.query(
      `UPDATE paroquias SET ${fields}, atualizado_em = NOW() WHERE id = $1 RETURNING *`,
      [id, ...values]
    );

    return rows[0];
  });

  // Ativa / desativa paróquia
  app.patch('/admin/paroquias/:id/status', { preHandler: requireAdmin }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const { ativo } = req.body as { ativo: boolean };

    await db.query('UPDATE paroquias SET ativo = $1 WHERE id = $2', [ativo, id]);
    return { ok: true };
  });

  // Lista secretarias de uma paróquia
  app.get('/admin/paroquias/:id/secretarias', { preHandler: requireAdmin }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const { rows } = await db.query(
      `SELECT id, nome, email, role, ativo, criado_em FROM secretarias WHERE paroquia_id = $1 ORDER BY nome`,
      [id]
    );
    return rows;
  });

  // Cria secretaria para uma paróquia
  app.post('/admin/paroquias/:id/secretarias', { preHandler: requireAdmin }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const { nome, email, senha } = req.body as { nome: string; email: string; senha: string };

    if (!nome || !email || !senha || senha.length < 6) {
      return reply.status(400).send({ error: 'Nome, e-mail e senha (mín. 6 chars) são obrigatórios' });
    }

    const hash = await bcrypt.hash(senha, 10);
    const { rows } = await db.query(
      `INSERT INTO secretarias (paroquia_id, nome, email, senha_hash)
       VALUES ($1, $2, $3, $4) RETURNING id, nome, email, role, ativo`,
      [id, nome, email, hash]
    );
    return reply.status(201).send(rows[0]);
  });

  // Ativa/desativa secretaria
  app.patch('/admin/paroquias/:id/secretarias/:sid/status', { preHandler: requireAdmin }, async (req, reply) => {
    const { sid } = req.params as { id: string; sid: string };
    const { ativo } = req.body as { ativo: boolean };
    await db.query('UPDATE secretarias SET ativo = $1 WHERE id = $2', [ativo, sid]);
    return { ok: true };
  });
}
