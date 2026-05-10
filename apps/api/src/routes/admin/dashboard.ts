import { FastifyInstance } from 'fastify';
import { db } from '../../db/client';
import { requireAdmin } from '../../middlewares/requireAdmin';

export async function adminDashboardRoutes(app: FastifyInstance) {
  app.get('/admin/dashboard', { preHandler: requireAdmin }, async (req, reply) => {
    const mesAtual = new Date().toISOString().slice(0, 7);

    const [plataforma, paroquias, ultimosMeses] = await Promise.all([
      // Totais globais do mês
      db.query(`
        SELECT
          COUNT(DISTINCT c.paroquia_id)                       AS paroquias_ativas,
          COUNT(*) FILTER (WHERE c.status = 'pago'
            AND c.referencia_mes = $1)                        AS pagamentos_mes,
          SUM(c.valor_bruto) FILTER (WHERE c.status = 'pago'
            AND c.referencia_mes = $1)                        AS arrecadado_mes,
          SUM(c.valor_taxa) FILTER (WHERE c.status = 'pago'
            AND c.referencia_mes = $1)                        AS taxa_plataforma_mes,
          SUM(c.valor_taxa) FILTER (WHERE c.status = 'pago') AS taxa_plataforma_total
        FROM cobrancas c
        JOIN paroquias p ON p.id = c.paroquia_id AND p.ativo = true
      `, [mesAtual]),

      // Top paróquias do mês
      db.query(`
        SELECT p.nome, p.cidade, p.estado,
          COUNT(*) FILTER (WHERE c.status = 'pago') AS pagamentos,
          SUM(c.valor_taxa) FILTER (WHERE c.status = 'pago') AS taxa_gerada
        FROM paroquias p
        JOIN cobrancas c ON c.paroquia_id = p.id AND c.referencia_mes = $1
        WHERE p.ativo = true
        GROUP BY p.id ORDER BY taxa_gerada DESC LIMIT 10
      `, [mesAtual]),

      // Histórico últimos 12 meses
      db.query(`
        SELECT referencia_mes,
          SUM(valor_bruto) FILTER (WHERE status = 'pago') AS total_bruto,
          SUM(valor_taxa)  FILTER (WHERE status = 'pago') AS total_taxa,
          COUNT(*) FILTER (WHERE status = 'pago')         AS pagamentos
        FROM cobrancas
        GROUP BY referencia_mes
        ORDER BY referencia_mes DESC LIMIT 12
      `),
    ]);

    return {
      resumo: plataforma.rows[0],
      top_paroquias: paroquias.rows,
      historico: ultimosMeses.rows,
    };
  });
}
