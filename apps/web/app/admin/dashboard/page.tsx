'use client';
import { useEffect, useState } from 'react';
import { get, formatBRL } from '../../../lib/api';
import { Church, CheckCircle2, TrendingUp, Banknote, BarChart3 } from 'lucide-react';

interface Resumo {
  paroquias_ativas: string;
  pagamentos_mes: string;
  arrecadado_mes: string;
  taxa_plataforma_mes: string;
  taxa_plataforma_total: string;
}
interface DashData { resumo: Resumo; top_paroquias: any[]; historico: any[]; }

export default function AdminDashboard() {
  const [data, setData] = useState<DashData | null>(null);
  const [erro, setErro] = useState('');

  useEffect(() => {
    get<DashData>('/admin/dashboard').then(setData).catch(e => setErro(e.message));
  }, []);

  if (erro) return <div className="text-red-600 text-sm">{erro}</div>;
  if (!data) return (
    <div className="space-y-6">
      <div className="h-8 w-48 bg-stone-200 rounded-lg animate-pulse" />
      <div className="grid grid-cols-5 gap-4">
        {[...Array(5)].map((_, i) => <div key={i} className="h-28 bg-stone-200 rounded-2xl animate-pulse" />)}
      </div>
    </div>
  );

  const { resumo } = data;

  const stats = [
    { label: 'Paróquias ativas',     value: resumo.paroquias_ativas ?? 0,               icon: <Church size={18} />,       color: 'text-primary-700' },
    { label: 'Pagamentos este mês',  value: resumo.pagamentos_mes ?? 0,                 icon: <CheckCircle2 size={18} />, color: 'text-emerald-600' },
    { label: 'Arrecadado (mês)',     value: formatBRL(resumo.arrecadado_mes ?? 0),      icon: <Banknote size={18} />,     color: 'text-primary-700' },
    { label: 'Taxa plataforma (mês)',value: formatBRL(resumo.taxa_plataforma_mes ?? 0), icon: <TrendingUp size={18} />,   color: 'text-gold' },
    { label: 'Taxa plataforma (total)',value: formatBRL(resumo.taxa_plataforma_total ?? 0), icon: <BarChart3 size={18} />, color: 'text-gold' },
  ];

  return (
    <div className="space-y-7">
      <div>
        <h1 className="page-title">Dashboard</h1>
        <p className="page-subtitle">Visão geral da plataforma</p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {stats.map(s => (
          <div key={s.label} className="stat-card">
            <div className={`mb-3 ${s.color}`}>{s.icon}</div>
            <div className="stat-value">{s.value}</div>
            <div className="stat-label">{s.label}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Top paróquias */}
        <div className="card">
          <div className="px-6 py-4 border-b border-stone-100">
            <h2 className="text-sm font-semibold text-primary-900">Top Paróquias do Mês</h2>
          </div>
          {data.top_paroquias.length === 0 ? (
            <div className="px-6 py-8 text-center text-stone-400 text-sm">Sem dados para exibir</div>
          ) : (
            <table className="tbl">
              <thead>
                <tr>
                  <th>Paróquia</th>
                  <th className="text-right">Taxa gerada</th>
                </tr>
              </thead>
              <tbody>
                {data.top_paroquias.map((p, i) => (
                  <tr key={i}>
                    <td>
                      <div className="font-medium text-stone-800">{p.nome}</div>
                      <div className="text-xs text-stone-400 mt-0.5">{p.cidade}/{p.estado}</div>
                    </td>
                    <td className="text-right font-semibold text-primary-700">{formatBRL(p.taxa_gerada ?? 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Histórico */}
        <div className="card">
          <div className="px-6 py-4 border-b border-stone-100">
            <h2 className="text-sm font-semibold text-primary-900">Histórico Mensal</h2>
          </div>
          <table className="tbl">
            <thead>
              <tr>
                <th>Mês</th>
                <th className="text-right">Arrecadado</th>
                <th className="text-right">Taxa</th>
              </tr>
            </thead>
            <tbody>
              {data.historico.map((h, i) => (
                <tr key={i}>
                  <td className="font-medium">{h.referencia_mes}</td>
                  <td className="text-right">{formatBRL(h.total_bruto ?? 0)}</td>
                  <td className="text-right font-semibold text-primary-700">{formatBRL(h.total_taxa ?? 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
