import { FastifyInstance } from 'fastify';
import { db } from '../../db/client';
import { requireAdmin } from '../../middlewares/requireAdmin';

export async function adminRepassesRoutes(app: FastifyInstance) {
  // Lista repasses com filtros
  app.get('/admin/repasses', { preHandler: requireAdmin }, async (req, reply) => {
    const { paroquia_id, status, mes, ano } = req.query as any;

    let where = 'WHERE 1=1';
    const params: any[] = [];
    let i = 1;

    if (paroquia_id) { where += ` AND r.paroquia_id = $${i++}`; params.push(paroquia_id); }
    if (status)      { where += ` AND r.status = $${i++}`;      params.push(status); }
    if (mes && ano)  {
      where += ` AND EXTRACT(MONTH FROM r.periodo_inicio) = $${i++}`;
      params.push(mes);
      where += ` AND EXTRACT(YEAR FROM r.periodo_inicio) = $${i++}`;
      params.push(ano);
    }

    const { rows } = await db.query(`
      SELECT r.*, p.nome AS paroquia_nome, p.cnpj AS paroquia_cnpj
      FROM repasses r
      JOIN paroquias p ON p.id = r.paroquia_id
      ${where}
      ORDER BY r.criado_em DESC
    `, params);

    // Totalizador
    const totais = rows.reduce((acc, r) => {
      acc.total_bruto   += Number(r.total_bruto);
      acc.total_taxa    += Number(r.total_taxa);
      acc.total_liquido += Number(r.total_liquido);
      return acc;
    }, { total_bruto: 0, total_taxa: 0, total_liquido: 0 });

    return { repasses: rows, totais };
  });

  // Gera repasse consolidado para uma paróquia no período
  app.post('/admin/repasses/processar', { preHandler: requireAdmin }, async (req, reply) => {
    const { paroquia_id, periodo_inicio, periodo_fim } = req.body as any;

    // Busca cobranças pagas no período ainda não repassadas
    const { rows: cobrancas } = await db.query(`
      SELECT SUM(valor_bruto) AS total_bruto,
             SUM(valor_taxa)  AS total_taxa,
             SUM(valor_liquido) AS total_liquido,
             COUNT(*) AS qtd
      FROM cobrancas
      WHERE paroquia_id = $1
        AND status = 'pago'
        AND taxa_repassada = false
        AND pago_em BETWEEN $2 AND $3
    `, [paroquia_id, periodo_inicio, periodo_fim]);

    const c = cobrancas[0];
    if (!c.qtd || c.qtd === '0') {
      return reply.status(400).send({ error: 'Sem cobranças a repassar no período' });
    }

    const { rows } = await db.query(`
      INSERT INTO repasses (paroquia_id, periodo_inicio, periodo_fim,
        total_bruto, total_taxa, total_liquido, qtd_pagamentos, status)
      VALUES ($1, $2, $3, $4, $5, $6, $7, 'pendente')
      RETURNING *
    `, [paroquia_id, periodo_inicio, periodo_fim,
        c.total_bruto, c.total_taxa, c.total_liquido, c.qtd]);

    return reply.status(201).send(rows[0]);
  });

  // Marca repasse como pago
  app.patch('/admin/repasses/:id/pago', { preHandler: requireAdmin }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const { sicoob_e2eid } = req.body as any;

    const { rows } = await db.query(`
      UPDATE repasses
      SET status = 'pago', pago_em = NOW(), sicoob_e2eid = $2
      WHERE id = $1
      RETURNING *
    `, [id, sicoob_e2eid ?? null]);

    return rows[0];
  });
}
