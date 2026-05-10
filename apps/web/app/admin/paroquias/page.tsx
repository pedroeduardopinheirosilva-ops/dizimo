'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { get, patch, formatBRL } from '../../../lib/api';
import { Plus, Check, X, Pencil, ChevronRight } from 'lucide-react';

interface Paroquia {
  id: number; nome: string; cidade: string; estado: string; ativo: boolean;
  taxa_efetiva: string; taxa_plataforma: string | null; plano_nome: string | null;
  total_fieis: string; pagos_mes: string; arrecadado_mes: string; taxa_mes: string;
}

export default function AdminParoquias() {
  const [paroquias, setParoquias] = useState<Paroquia[]>([]);
  const [editandoTaxa, setEditandoTaxa] = useState<number | null>(null);
  const [novaTaxa, setNovaTaxa] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    get<Paroquia[]>('/admin/paroquias').then(p => { setParoquias(p); setLoading(false); });
  }, []);

  async function salvarTaxa(id: number) {
    const taxa = novaTaxa === '' ? null : parseFloat(novaTaxa);
    await patch(`/admin/paroquias/${id}`, { taxa_plataforma: taxa });
    setParoquias(prev => prev.map(p =>
      p.id === id ? { ...p, taxa_plataforma: novaTaxa, taxa_efetiva: novaTaxa || p.taxa_efetiva } : p
    ));
    setEditandoTaxa(null);
  }

  if (loading) return (
    <div className="space-y-6">
      <div className="h-8 w-48 bg-stone-200 rounded-lg animate-pulse" />
      <div className="h-64 bg-stone-200 rounded-2xl animate-pulse" />
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">Paróquias</h1>
          <p className="page-subtitle">{paroquias.length} paróquias cadastradas</p>
        </div>
        <Link href="/admin/paroquias/nova" className="btn-primary">
          <Plus size={15} />
          Nova Paróquia
        </Link>
      </div>

      <div className="card overflow-hidden">
        <table className="tbl">
          <thead>
            <tr>
              <th>Paróquia</th>
              <th className="text-center">Fiéis</th>
              <th className="text-right">Arrec. mês</th>
              <th className="text-center">Taxa %</th>
              <th className="text-right">Taxa mês</th>
              <th className="text-center">Status</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {paroquias.map(p => (
              <tr key={p.id}>
                <td>
                  <div className="font-medium text-stone-800">{p.nome}</div>
                  <div className="text-xs text-stone-400 mt-0.5">
                    {p.cidade}/{p.estado} · {p.plano_nome ?? 'Sem plano'}
                  </div>
                </td>
                <td className="text-center text-stone-600">{p.total_fieis}</td>
                <td className="text-right">{formatBRL(p.arrecadado_mes ?? 0)}</td>

                <td className="text-center">
                  {editandoTaxa === p.id ? (
                    <div className="flex items-center gap-1 justify-center">
                      <input
                        type="number" step="0.1" min="0" max="100"
                        className="input w-18 text-center py-1 px-2 text-xs"
                        style={{ maxWidth: '64px' }}
                        value={novaTaxa}
                        placeholder={p.taxa_efetiva}
                        onChange={e => setNovaTaxa(e.target.value)}
                        autoFocus
                      />
                      <span className="text-stone-400 text-xs">%</span>
                      <button onClick={() => salvarTaxa(p.id)} className="p-1 text-emerald-600 hover:text-emerald-700">
                        <Check size={13} />
                      </button>
                      <button onClick={() => setEditandoTaxa(null)} className="p-1 text-red-500 hover:text-red-600">
                        <X size={13} />
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => { setEditandoTaxa(p.id); setNovaTaxa(p.taxa_plataforma ?? ''); }}
                      className="group inline-flex items-center gap-1.5 font-semibold text-primary-700 hover:text-primary-500 transition-colors"
                      title={p.taxa_plataforma ? 'Taxa específica desta paróquia' : 'Herdado do plano/global'}
                    >
                      {p.taxa_efetiva}%
                      {!p.taxa_plataforma && <span className="text-[10px] text-stone-400 font-normal">(herdado)</span>}
                      <Pencil size={11} className="opacity-0 group-hover:opacity-70 transition-opacity" />
                    </button>
                  )}
                </td>

                <td className="text-right font-semibold text-primary-700">{formatBRL(p.taxa_mes ?? 0)}</td>
                <td className="text-center">
                  {p.ativo ? <span className="badge-green">Ativa</span> : <span className="badge-gray">Inativa</span>}
                </td>
                <td className="text-right">
                  <Link href={`/admin/paroquias/${p.id}`}
                    className="inline-flex items-center gap-1 text-sm text-primary-600 hover:text-primary-700 font-medium">
                    Detalhes <ChevronRight size={14} />
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
