'use client';
import { useEffect, useState } from 'react';
import { get, formatBRL, cpfCompleto } from '../../../lib/api';

const API = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3301';

interface Linha {
  nome: string;
  cpf: string;
  email: string;
  telefone: string;
  valor_dizimo: string;
  taxa_pct: string;
  valor_taxa: string;
  valor_liquido: string;
  status: string;
  pago_em: string;
  comprovante_pix: string;
}

interface Totais {
  total_cobrado: number;
  total_recebido: number;
  total_taxa: number;
  pagos: number;
  pendentes: number;
}

export default function ParoquiaRelatorio() {
  const agora = new Date();
  const [mes, setMes] = useState(`${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, '0')}`);
  const [fieis, setFieis] = useState<Linha[]>([]);
  const [totais, setTotais] = useState<Totais | null>(null);
  const [loading, setLoading] = useState(false);

  async function carregar() {
    setLoading(true);
    const r = await get<{ fieis: Linha[]; totais: Totais }>(`/paroquia/relatorio/mensal?mes=${mes}`);
    setFieis(r.fieis);
    setTotais(r.totais);
    setLoading(false);
  }

  useEffect(() => { carregar(); }, [mes]);

  function exportCSV() {
    window.open(`${API}/paroquia/relatorio/csv?mes=${mes}`, '_blank');
  }

  const statusBadge = (s: string) => {
    if (s === 'pago')     return <span className="badge-green">Pago</span>;
    if (s === 'pendente') return <span className="badge-yellow">Pendente</span>;
    return <span className="badge-gray">{s}</span>;
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h1 className="text-2xl font-bold text-gray-900">Relatório de Dízimos</h1>
        <div className="flex items-center gap-3">
          <input type="month" className="input w-44" value={mes} onChange={e => setMes(e.target.value)} />
          <button className="btn-secondary" onClick={exportCSV}>⬇️ Exportar CSV</button>
        </div>
      </div>

      {/* Totalizadores */}
      {totais && (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          {[
            { label: 'Pagos',           value: totais.pagos,                       cls: 'text-green-700' },
            { label: 'Pendentes',       value: totais.pendentes,                   cls: 'text-yellow-700' },
            { label: 'Total cobrado',   value: formatBRL(totais.total_cobrado),    cls: '' },
            { label: 'Taxa plataforma', value: formatBRL(totais.total_taxa),       cls: 'text-primary-700' },
            { label: 'Líquido paróquia',value: formatBRL(totais.total_recebido),  cls: 'text-green-700' },
          ].map(s => (
            <div key={s.label} className="card p-3">
              <div className={`text-lg font-bold ${s.cls}`}>{s.value}</div>
              <div className="text-xs text-gray-500">{s.label}</div>
            </div>
          ))}
        </div>
      )}

      {/* Tabela detalhada */}
      <div className="card overflow-x-auto">
        <table className="w-full text-sm min-w-[900px]">
          <thead className="bg-gray-50 border-b">
            <tr className="text-left text-gray-500">
              <th className="px-3 py-3">Nome</th>
              <th className="px-3 py-3">CPF</th>
              <th className="px-3 py-3">WhatsApp</th>
              <th className="px-3 py-3 text-right">Dízimo</th>
              <th className="px-3 py-3 text-right">Taxa ({totais ? Math.round(totais.total_taxa / (totais.total_cobrado || 1) * 100) : '—'}%)</th>
              <th className="px-3 py-3 text-right">Líquido</th>
              <th className="px-3 py-3 text-center">Status</th>
              <th className="px-3 py-3 text-center">Data pag.</th>
              <th className="px-3 py-3">Comprovante</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {loading
              ? <tr><td colSpan={9} className="py-8 text-center text-gray-400 animate-pulse">Carregando...</td></tr>
              : fieis.map((f, i) => (
                <tr key={i} className={`hover:bg-gray-50 ${f.status !== 'pago' ? 'bg-yellow-50/30' : ''}`}>
                  <td className="px-3 py-2 font-medium">{f.nome}</td>
                  <td className="px-3 py-2 font-mono text-xs">{cpfCompleto(f.cpf)}</td>
                  <td className="px-3 py-2 text-gray-500">{f.telefone}</td>
                  <td className="px-3 py-2 text-right">{formatBRL(f.valor_dizimo)}</td>
                  <td className="px-3 py-2 text-right text-primary-700">{formatBRL(f.valor_taxa)}</td>
                  <td className="px-3 py-2 text-right">{formatBRL(f.valor_liquido)}</td>
                  <td className="px-3 py-2 text-center">{statusBadge(f.status)}</td>
                  <td className="px-3 py-2 text-center text-xs text-gray-500">{f.pago_em ?? '—'}</td>
                  <td className="px-3 py-2">
                    {f.comprovante_pix
                      ? <span className="font-mono text-xs text-gray-400 truncate max-w-[100px] block" title={f.comprovante_pix}>
                          {f.comprovante_pix.slice(0, 12)}…
                        </span>
                      : <span className="text-gray-300">—</span>}
                  </td>
                </tr>
              ))
            }
          </tbody>
        </table>
      </div>
    </div>
  );
}
