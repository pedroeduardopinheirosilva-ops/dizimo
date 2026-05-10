import { FastifyInstance } from 'fastify';
import { db } from '../../db/client';
import { requireSecretary } from '../../middlewares/requireSecretary';

export async function paroquiaRelatoriosRoutes(app: FastifyInstance) {
  // Relatório mensal com nome e CPF (para controle da secretária)
  app.get('/paroquia/relatorio/mensal', { preHandler: requireSecretary }, async (req, reply) => {
    const { mes } = req.query as { mes: string }; // 'YYYY-MM'
    const paroquiaId = req.paroquiaId!;

    const { rows } = await db.query(`
      SELECT
        c.fiel_nome                                     AS nome,
        c.fiel_cpf                                      AS cpf,
        f.email,
        f.telefone,
        c.valor_bruto                                   AS valor_dizimo,
        c.taxa_plataforma                               AS taxa_pct,
        c.valor_taxa,
        c.valor_liquido,
        c.status,
        TO_CHAR(c.pago_em, 'DD/MM/YYYY HH24:MI')       AS pago_em,
        c.sicoob_e2eid                                  AS comprovante_pix,
        c.pix_txid
      FROM cobrancas c
      LEFT JOIN fieis f ON f.id = c.fiel_id
      WHERE c.paroquia_id = $1 AND c.referencia_mes = $2
      ORDER BY c.status, c.fiel_nome
    `, [paroquiaId, mes]);

    const totais = rows.reduce((acc, r) => {
      acc.total_cobrado  += Number(r.valor_dizimo);
      if (r.status === 'pago') {
        acc.total_recebido += Number(r.valor_liquido);
        acc.total_taxa     += Number(r.valor_taxa);
        acc.pagos++;
      } else {
        acc.pendentes++;
      }
      return acc;
    }, { total_cobrado: 0, total_recebido: 0, total_taxa: 0, pagos: 0, pendentes: 0 });

    return { fieis: rows, totais, mes };
  });

  // Export CSV — stream para não travar memória
  app.get('/paroquia/relatorio/csv', { preHandler: requireSecretary }, async (req, reply) => {
    const { mes } = req.query as { mes: string };
    const paroquiaId = req.paroquiaId!;

    const { rows } = await db.query(`
      SELECT c.fiel_nome, c.fiel_cpf, f.email, f.telefone,
             c.valor_bruto, c.valor_taxa, c.valor_liquido, c.taxa_plataforma,
             c.status, c.pago_em, c.sicoob_e2eid, c.pix_txid
      FROM cobrancas c
      LEFT JOIN fieis f ON f.id = c.fiel_id
      WHERE c.paroquia_id = $1 AND c.referencia_mes = $2
      ORDER BY c.fiel_nome
    `, [paroquiaId, mes]);

    const header = 'Nome,CPF,Email,Telefone,Valor Dízimo,Taxa (%),Valor Taxa,Valor Líquido,Status,Data Pagamento,E2E ID PIX\n';
    const csv = rows.map(r =>
      [
        `"${r.fiel_nome}"`,
        `"${r.fiel_cpf}"`,
        `"${r.email ?? ''}"`,
        `"${r.telefone ?? ''}"`,
        r.valor_bruto,
        r.taxa_plataforma,
        r.valor_taxa,
        r.valor_liquido,
        r.status,
        `"${r.pago_em ? new Date(r.pago_em).toLocaleString('pt-BR') : ''}"`,
        `"${r.sicoob_e2eid ?? ''}"`,
      ].join(',')
    ).join('\n');

    const nomeArquivo = `dizimo-${mes}.csv`;
    reply.header('Content-Type', 'text/csv; charset=utf-8');
    reply.header('Content-Disposition', `attachment; filename="${nomeArquivo}"`);
    return reply.send('\uFEFF' + header + csv); // BOM para Excel abrir corretamente
  });

  // Dashboard da paróquia
  app.get('/paroquia/dashboard', { preHandler: requireSecretary }, async (req, reply) => {
    const paroquiaId = req.paroquiaId!;
    const mesAtual = new Date().toISOString().slice(0, 7);

    const [resumoMes, historico, inadimplentes] = await Promise.all([
      db.query(`
        SELECT
          COUNT(*) FILTER (WHERE status = 'pago')     AS pagos,
          COUNT(*) FILTER (WHERE status = 'pendente') AS pendentes,
          SUM(valor_bruto)   FILTER (WHERE status = 'pago') AS total_bruto,
          SUM(valor_taxa)    FILTER (WHERE status = 'pago') AS total_taxa,
          SUM(valor_liquido) FILTER (WHERE status = 'pago') AS total_liquido
        FROM cobrancas
        WHERE paroquia_id = $1 AND referencia_mes = $2
      `, [paroquiaId, mesAtual]),

      db.query(`
        SELECT referencia_mes,
          COUNT(*) FILTER (WHERE status = 'pago')     AS pagos,
          SUM(valor_liquido) FILTER (WHERE status = 'pago') AS total_liquido
        FROM cobrancas WHERE paroquia_id = $1
        GROUP BY referencia_mes ORDER BY referencia_mes DESC LIMIT 6
      `, [paroquiaId]),

      db.query(`
        SELECT f.nome, f.cpf, f.telefone, c.valor_bruto, c.referencia_mes
        FROM cobrancas c JOIN fieis f ON f.id = c.fiel_id
        WHERE c.paroquia_id = $1 AND c.status = 'pendente' AND c.referencia_mes = $2
        ORDER BY f.nome LIMIT 20
      `, [paroquiaId, mesAtual]),
    ]);

    return {
      mes_atual: resumoMes.rows[0],
      historico: historico.rows,
      inadimplentes: inadimplentes.rows,
    };
  });
}
