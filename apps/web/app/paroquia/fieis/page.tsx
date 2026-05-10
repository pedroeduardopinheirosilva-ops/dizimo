'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { get, post, formatBRL, mascaraCPF } from '../../../lib/api';
import { Plus, Search, X, ChevronRight } from 'lucide-react';

interface Fiel {
  id: number; nome: string; cpf: string; email: string; telefone: string;
  valor_dizimo: string; ativo: boolean; total_pagamentos: string;
  total_arrecadado: string; ultimo_pagamento: string;
}

const FORM_VAZIO = { nome: '', cpf: '', email: '', telefone: '', valor_dizimo: '', dia_vencimento: 10 };

export default function ParoquiaFieis() {
  const [fieis, setFieis] = useState<Fiel[]>([]);
  const [busca, setBusca] = useState('');
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState({ ...FORM_VAZIO });
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');

  function carregar(q = '') {
    get<Fiel[]>(`/paroquia/fieis?busca=${q}&ativo=true`).then(setFieis);
  }

  useEffect(() => { carregar(); }, []);

  function setF(k: string, v: any) { setForm(prev => ({ ...prev, [k]: v })); }

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    setSalvando(true);
    setErro('');
    try {
      const novo = await post<Fiel>('/paroquia/fieis', {
        ...form,
        cpf: form.cpf.replace(/\D/g, ''),
        valor_dizimo: parseFloat(form.valor_dizimo),
        dia_vencimento: Number(form.dia_vencimento),
      });
      setFieis(prev => [novo, ...prev]);
      setModal(false);
      setForm({ ...FORM_VAZIO });
    } catch (e: any) {
      setErro(e.message);
    } finally {
      setSalvando(false);
    }
  }

  const filtrados = fieis.filter(f =>
    !busca || f.nome.toLowerCase().includes(busca.toLowerCase()) || f.cpf.includes(busca.replace(/\D/g, ''))
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">Fiéis</h1>
          <p className="page-subtitle">{fieis.length} cadastros</p>
        </div>
        <button className="btn-primary" onClick={() => setModal(true)}>
          <Plus size={15} /> Cadastrar Fiel
        </button>
      </div>

      {/* Search */}
      <div className="relative max-w-sm">
        <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400" />
        <input className="input pl-10" placeholder="Buscar por nome ou CPF..."
          value={busca} onChange={e => { setBusca(e.target.value); carregar(e.target.value); }} />
      </div>

      <div className="card overflow-hidden">
        <table className="tbl">
          <thead>
            <tr>
              <th>Nome</th>
              <th>CPF</th>
              <th>WhatsApp</th>
              <th className="text-right">Dízimo/mês</th>
              <th className="text-right">Total pago</th>
              <th className="text-center">Último pag.</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {filtrados.map(f => (
              <tr key={f.id}>
                <td className="font-medium text-stone-800">{f.nome}</td>
                <td className="font-mono text-xs text-stone-500">{mascaraCPF(f.cpf)}</td>
                <td className="text-stone-500">{f.telefone}</td>
                <td className="text-right">{formatBRL(f.valor_dizimo)}</td>
                <td className="text-right font-semibold text-primary-700">{formatBRL(f.total_arrecadado ?? 0)}</td>
                <td className="text-center text-xs text-stone-400">
                  {f.ultimo_pagamento ? new Date(f.ultimo_pagamento).toLocaleDateString('pt-BR') : '—'}
                </td>
                <td className="text-right">
                  <Link href={`/paroquia/fieis/${f.id}`}
                    className="inline-flex items-center gap-0.5 text-sm text-primary-600 hover:text-primary-700 font-medium">
                    Ver <ChevronRight size={13} />
                  </Link>
                </td>
              </tr>
            ))}
            {filtrados.length === 0 && (
              <tr><td colSpan={7} className="px-4 py-10 text-center text-stone-400 text-sm">
                Nenhum fiel encontrado
              </td></tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Modal de cadastro */}
      {modal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="card p-7 w-full max-w-md">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-lg font-semibold text-primary-900"
                style={{ fontFamily: 'var(--font-display, Georgia, serif)' }}>
                Cadastrar Fiel
              </h2>
              <button onClick={() => setModal(false)} className="p-1.5 rounded-lg text-stone-400 hover:text-stone-600 hover:bg-stone-100 transition-colors">
                <X size={16} />
              </button>
            </div>

            <form onSubmit={salvar} className="space-y-4">
              <div>
                <label className="label">Nome completo *</label>
                <input className="input" required value={form.nome} onChange={e => setF('nome', e.target.value)} />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="label">CPF *</label>
                  <input className="input" required value={form.cpf} onChange={e => setF('cpf', e.target.value)}
                    placeholder="000.000.000-00" maxLength={14} />
                </div>
                <div>
                  <label className="label">WhatsApp *</label>
                  <input className="input" required value={form.telefone} onChange={e => setF('telefone', e.target.value)}
                    placeholder="(11) 99999-9999" />
                </div>
              </div>
              <div>
                <label className="label">E-mail</label>
                <input className="input" type="email" value={form.email} onChange={e => setF('email', e.target.value)} />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="label">Valor do dízimo (R$) *</label>
                  <input className="input" required type="number" step="0.01" min="1"
                    value={form.valor_dizimo} onChange={e => setF('valor_dizimo', e.target.value)} />
                </div>
                <div>
                  <label className="label">Dia vencimento</label>
                  <input className="input" type="number" min="1" max="28"
                    value={form.dia_vencimento} onChange={e => setF('dia_vencimento', e.target.value)} />
                </div>
              </div>
              {erro && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200/80 text-red-700 text-sm">{erro}</div>
              )}
              <div className="flex gap-3 pt-2">
                <button type="button" className="btn-secondary flex-1" onClick={() => setModal(false)}>Cancelar</button>
                <button type="submit" className="btn-primary flex-1" disabled={salvando}>
                  {salvando ? 'Salvando...' : 'Cadastrar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
