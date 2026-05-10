import { db } from '../db/client';

/**
 * Resolve a taxa efetiva da paróquia com hierarquia de 3 níveis:
 * 1. Taxa específica da paróquia (override manual pelo admin)
 * 2. Taxa padrão do plano da paróquia
 * 3. Taxa global da plataforma (fallback final)
 */
export async function getTaxaEfetiva(paroquiaId: number): Promise<number> {
  const { rows } = await db.query(
    `SELECT p.taxa_plataforma, pl.taxa_padrao
     FROM paroquias p
     LEFT JOIN planos pl ON pl.id = p.plano_id
     WHERE p.id = $1`,
    [paroquiaId]
  );

  if (!rows.length) throw new Error(`Paróquia ${paroquiaId} não encontrada`);

  const { taxa_plataforma, taxa_padrao } = rows[0];

  // 1. Override da paróquia
  if (taxa_plataforma !== null) return Number(taxa_plataforma);

  // 2. Taxa do plano
  if (taxa_padrao !== null) return Number(taxa_padrao);

  // 3. Taxa global
  const config = await db.query(
    `SELECT valor FROM configuracoes_plataforma WHERE chave = 'taxa_padrao_global'`
  );
  return parseFloat(config.rows[0]?.valor ?? '2.50');
}

export function calcularTaxa(valorBruto: number, taxaPct: number) {
  const valorTaxa = Math.round(valorBruto * taxaPct) / 100;
  return {
    valor_bruto: valorBruto,
    taxa_percentual: taxaPct,
    valor_taxa: valorTaxa,
    valor_liquido: Number((valorBruto - valorTaxa).toFixed(2)),
  };
}
