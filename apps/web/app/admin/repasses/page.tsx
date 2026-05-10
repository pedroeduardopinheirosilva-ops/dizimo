'use client';
import { useEffect, useState } from 'react';
import { get, post, patch, formatBRL } from '../../../lib/api';

export default function AdminRepasses() {
  const [data, setData] = useState<any>(null);
  const [filtro, setFiltro] = useState({ mes: '', ano: '', status: '' });
  const [loading, setLoading] = useState(true);

  function carregar() {
    const params = new URLSearchParams();
    if (filtro.mes)    params.set('mes',    filtro.mes);
    if (filtro.ano)    params.set('ano',    filtro.ano);
    if (filtro.status) params.set('status', filtro.status);
    setLoading(true);
    get<any>(`/admin/repasses?${params}`).then(d => { setData(d); setLoading(false); });
  }

  useEffect(() => { carregar(); }, [filtro]);

  async function marcarPago(id: number) {
    const e2eid = prompt('E2E ID da transação PIX (opcional):') ?? '';
    await patch(`/admin/repasses/${id}/pago`, { sicoob_e2eid: e2eid });
    carregar();
  }

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold text-gray-900">Repasses</h1>

      {/* Filtros */}
      <div className="flex gap-3 flex-wrap">
        <input type="number" placeholder="Mês" min={1} max={12} className="input w-24"
          value={filtro.mes} onChange={e => setFiltro(p => ({ ...p, mes: e.target.value }))} />
        <input type="number" placeholder="Ano" className="input w-28"
          value={filtro.ano} onChange={e => setFiltro(p => ({ ...p, ano: e.target.value }))} />
        <select className="input w-36"
          value={filtro.status} onChange={e => setFiltro(p => ({ ...p, status: e.target.value }))}>
          <option value="">Todos</option>
          <option value="pendente">Pendentes</option>
          <option value="pago">Pagos</option>
        </select>
      </div>

      {/* Totais */}
      {data?.totais && (
        <div className="grid grid-cols-3 gap-4">
          {[
            { label: 'Volume bruto',    value: formatBRL(data.totais.total_bruto) },
            { label: 'Taxa retida',     value: formatBRL(data.totais.total_taxa) },
            { label: 'Repassado',       value: formatBRL(data.totais.total_liquido) },
          ].map(s => (
            <div key={s.label} className="card p-4">
              <div className="text-xl font-bold text-primary-700">{s.value}</div>
              <div className="text-xs text-gray-500">{s.label}</div>
            </div>
          ))}
        </div>
      )}

      <div className="card overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b">
            <tr className="text-left text-gray-500">
              <th className="px-4 py-3">Paróquia</th>
              <th className="px-4 py-3">Período</th>
              <th className="px-4 py-3 text-right">Bruto</th>
              <th className="px-4 py-3 text-right">Taxa</th>
              <th className="px-4 py-3 text-right">Líquido</th>
              <th className="px-4 py-3 text-center">Status</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {loading
              ? <tr><td colSpan={7} className="py-8 text-center text-gray-400 animate-pulse">Carregando...</td></tr>
              : data?.repasses?.map((r: any) => (
                <tr key={r.id} className="hover:bg-gray-50">
                  <td className="px-4 py-2">
                    <div className="font-medium">{r.paroquia_nome}</div>
                    <div className="text-xs text-gray-400">{r.paroquia_cnpj}</div>
                  </td>
                  <td className="px-4 py-2 text-xs text-gray-500">
                    {new Date(r.periodo_inicio).toLocaleDateString('pt-BR')} →{' '}
                    {new Date(r.periodo_fim).toLocaleDateString('pt-BR')}
                  </td>
                  <td className="px-4 py-2 text-right">{formatBRL(r.total_bruto)}</td>
                  <td className="px-4 py-2 text-right text-primary-700">{formatBRL(r.total_taxa)}</td>
                  <td className="px-4 py-2 text-right">{formatBRL(r.total_liquido)}</td>
                  <td className="px-4 py-2 text-center">
                    {r.status === 'pago'
                      ? <span className="badge-green">Pago</span>
                      : <span className="badge-yellow">Pendente</span>}
                  </td>
                  <td className="px-4 py-2 text-right">
                    {r.status !== 'pago' && (
                      <button onClick={() => marcarPago(r.id)}
                        className="text-green-600 hover:underline text-xs">Marcar pago</button>
                    )}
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
