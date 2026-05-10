'use client';
import { useEffect, useState } from 'react';
import { get, formatBRL, mascaraCPF } from '../../../lib/api';
import { CheckCircle2, Clock, Banknote, Building2 } from 'lucide-react';

export default function ParoquiaDashboard() {
  const [data, setData] = useState<any>(null);

  useEffect(() => { get<any>('/paroquia/dashboard').then(setData); }, []);

  if (!data) return (
    <div className="space-y-6">
      <div className="h-8 w-48 bg-stone-200 rounded-lg animate-pulse" />
      <div className="grid grid-cols-4 gap-4">
        {[...Array(4)].map((_, i) => <div key={i} className="h-28 bg-stone-200 rounded-2xl animate-pulse" />)}
      </div>
    </div>
  );

  const { mes_atual: m, historico, inadimplentes } = data;

  const stats = [
    { label: 'Pagamentos',         value: m.pagos ?? 0,                  icon: <CheckCircle2 size={18} />, color: 'text-emerald-600' },
    { label: 'Pendentes',          value: m.pendentes ?? 0,              icon: <Clock size={18} />,        color: 'text-amber-600'   },
    { label: 'Arrecadado (mês)',   value: formatBRL(m.total_bruto ?? 0), icon: <Banknote size={18} />,     color: 'text-primary-700' },
    { label: 'Líquido (paróquia)', value: formatBRL(m.total_liquido ?? 0),icon: <Building2 size={18} />,   color: 'text-primary-700' },
  ];

  return (
    <div className="space-y-7">
      <div>
        <h1 className="page-title">Dashboard</h1>
        <p className="page-subtitle">Resumo do mês atual</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map(s => (
          <div key={s.label} className="stat-card">
            <div className={`mb-3 ${s.color}`}>{s.icon}</div>
            <div className="stat-value">{s.value}</div>
            <div className="stat-label">{s.label}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card">
          <div className="px-6 py-4 border-b border-stone-100">
            <h2 className="text-sm font-semibold text-primary-900">Histórico (6 meses)</h2>
          </div>
          <table className="tbl">
            <thead>
              <tr>
                <th>Mês</th>
                <th className="text-right">Pagos</th>
                <th className="text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              {historico.map((h: any, i: number) => (
                <tr key={i}>
                  <td className="font-medium">{h.referencia_mes}</td>
                  <td className="text-right">{h.pagos}</td>
                  <td className="text-right font-semibold text-primary-700">{formatBRL(h.total_liquido ?? 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="card">
          <div className="px-6 py-4 border-b border-stone-100">
            <h2 className="text-sm font-semibold text-primary-900">Inadimplentes (mês atual)</h2>
          </div>
          {inadimplentes.length === 0 ? (
            <div className="px-6 py-8 flex items-center gap-2 text-emerald-600 text-sm">
              <CheckCircle2 size={16} />
              <span>Todos pagaram este mês!</span>
            </div>
          ) : (
            <table className="tbl">
              <tbody>
                {inadimplentes.map((f: any, i: number) => (
                  <tr key={i}>
                    <td>
                      <div className="font-medium text-stone-800">{f.nome}</div>
                      <div className="text-xs text-stone-400 mt-0.5">{mascaraCPF(f.cpf)}</div>
                    </td>
                    <td className="text-right font-semibold text-stone-700">{formatBRL(f.valor_bruto)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
