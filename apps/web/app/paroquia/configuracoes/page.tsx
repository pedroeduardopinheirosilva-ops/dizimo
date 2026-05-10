'use client';
import { useEffect, useState } from 'react';
import { get, patch } from '../../../lib/api';
import { Save, CheckCircle2, Church, MapPin, Hash, User } from 'lucide-react';

const VARS_DISPARO = ['{nome}', '{mes}', '{ano}', '{paroquia}', '{valor}', '{vencimento}', '{padre}'];
const VARS_AVISO   = ['{mes}', '{ano}', '{paroquia}'];
const VARS_RECIBO  = ['{nome}', '{mes}', '{ano}', '{paroquia}', '{valor}', '{data_pagamento}', '{e2eid}', '{padre}'];

const PV: Record<string, string> = {
  '{nome}': 'Maria Silva', '{mes}': 'Maio', '{ano}': '2026',
  '{paroquia}': 'Paróquia São José', '{valor}': '150,00',
  '{vencimento}': '10/05/2026', '{padre}': 'Pe. João',
  '{data_pagamento}': '10/05/2026 14:35',
  '{e2eid}': 'E31872495202605101722yr8xv65p6sW',
};

function previewTpl(tpl: string, paroquia?: string, padre?: string) {
  return (tpl || '')
    .replace(/\{paroquia\}/g,      paroquia || PV['{paroquia}'])
    .replace(/\{padre\}/g,         padre    || PV['{padre}'])
    .replace(/\{nome\}/g,          PV['{nome}'])
    .replace(/\{mes\}/g,           PV['{mes}'])
    .replace(/\{ano\}/g,           PV['{ano}'])
    .replace(/\{valor\}/g,         PV['{valor}'])
    .replace(/\{vencimento\}/g,    PV['{vencimento}'])
    .replace(/\{pix_payload\}/g,   '00020126580014BR.GOV.BCB.PIX...')
    .replace(/\{data_pagamento\}/g, PV['{data_pagamento}'])
    .replace(/\{e2eid\}/g,         PV['{e2eid}']);
}

function formatCnpj(v: string) {
  const n = v.replace(/\D/g, '').slice(0, 14);
  return n.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
}

function Vars({ vars }: { vars: string[] }) {
  if (!vars.length) return null;
  return (
    <div className="flex flex-wrap gap-1.5 mb-3">
      {vars.map(v => (
        <code key={v} className="text-xs bg-white border border-primary-200 text-primary-700 px-2 py-0.5 rounded font-mono">{v}</code>
      ))}
    </div>
  );
}

function TemplateCard({ title, subtitle, vars, value, onChange, paroquiaNome, padreNome }: {
  title: string; subtitle: string; vars: string[];
  value: string; onChange: (v: string) => void;
  paroquiaNome?: string; padreNome?: string;
}) {
  return (
    <div className="card p-6 space-y-3">
      <div>
        <h2 className="section-title">{title}</h2>
        <p className="text-xs text-stone-400 mt-0.5">{subtitle}</p>
      </div>
      {vars.length > 0 && (
        <div className="p-3 rounded-lg bg-primary-50 border border-primary-100">
          <p className="text-xs font-semibold text-primary-800 mb-1.5 uppercase tracking-wide">Variáveis:</p>
          <Vars vars={vars} />
        </div>
      )}
      <textarea rows={6} className="input font-mono text-xs" value={value} onChange={e => onChange(e.target.value)} />
      <div className="rounded-xl border border-emerald-200 overflow-hidden">
        <div className="px-3 py-1.5 bg-emerald-50 border-b border-emerald-200">
          <p className="text-xs font-semibold text-emerald-800">Preview</p>
        </div>
        <pre className="p-4 text-xs text-stone-700 whitespace-pre-wrap bg-white leading-relaxed">
          {previewTpl(value, paroquiaNome, padreNome)}
        </pre>
      </div>
    </div>
  );
}

export default function ParoquiaConfiguracoes() {
  const [cfg, setCfg] = useState<any>(null);
  const [salvando, setSalvando] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => { get<any>('/paroquia/configuracoes').then(setCfg); }, []);

  function set(k: string, v: string) { setCfg((p: any) => ({ ...p, [k]: v })); }

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    setSalvando(true); setMsg('');
    try {
      await patch('/paroquia/configuracoes', {
        nome:                  cfg.nome,
        diocese:               cfg.diocese,
        cidade:                cfg.cidade,
        estado:                cfg.estado,
        cnpj:                  cfg.cnpj,
        padre_nome:            cfg.padre_nome,
        telefone_secretaria:   cfg.telefone_secretaria,
        template_whatsapp:     cfg.template_whatsapp,
        template_aviso_pix:    cfg.template_aviso_pix,
        template_aviso_qrcode: cfg.template_aviso_qrcode,
        template_recibo:       cfg.template_recibo,
      });
      setMsg('Configurações salvas');
      setTimeout(() => setMsg(''), 3000);
    } catch (e: any) {
      setMsg('Erro: ' + e.message);
    } finally { setSalvando(false); }
  }

  if (!cfg) return <div className="text-stone-400 text-sm animate-pulse">Carregando...</div>;

  return (
    <div className="space-y-6 max-w-2xl">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">Configurações</h1>
          <p className="page-subtitle">Dados da paróquia e templates de mensagem</p>
        </div>
        <div className="flex items-center gap-3">
          {msg && (
            <span className={`flex items-center gap-1.5 text-sm ${msg.startsWith('Erro') ? 'text-red-600' : 'text-emerald-600'}`}>
              {!msg.startsWith('Erro') && <CheckCircle2 size={14} />}
              {msg}
            </span>
          )}
          <button className="btn-primary" onClick={salvar} disabled={salvando}>
            <Save size={14} />
            {salvando ? 'Salvando...' : 'Salvar'}
          </button>
        </div>
      </div>

      <form onSubmit={salvar} className="space-y-5">

        {/* ── Identidade da Paróquia ── */}
        <div className="card overflow-hidden">
          {/* cabeçalho colorido */}
          <div className="bg-gradient-to-r from-primary-600 to-primary-700 px-6 py-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center flex-shrink-0">
                <Church size={20} className="text-white" />
              </div>
              <div>
                <p className="text-white/70 text-xs font-medium uppercase tracking-wider">Paróquia</p>
                <p className="text-white font-bold text-lg leading-tight">
                  {cfg.nome || <span className="opacity-50 italic">Nome não informado</span>}
                </p>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="bg-white/10 rounded-lg px-3 py-2">
                <p className="text-white/60 text-xs mb-0.5">Diocese / Rede</p>
                <p className="text-white text-sm font-medium">{cfg.diocese || '—'}</p>
              </div>
              <div className="bg-white/10 rounded-lg px-3 py-2">
                <p className="text-white/60 text-xs mb-0.5">Localização</p>
                <p className="text-white text-sm font-medium">
                  {[cfg.cidade, cfg.estado].filter(Boolean).join(' — ') || '—'}
                </p>
              </div>
              <div className="bg-white/10 rounded-lg px-3 py-2">
                <p className="text-white/60 text-xs mb-0.5">CNPJ</p>
                <p className="text-white text-sm font-medium font-mono">
                  {cfg.cnpj ? formatCnpj(cfg.cnpj) : '—'}
                </p>
              </div>
              <div className="bg-white/10 rounded-lg px-3 py-2">
                <p className="text-white/60 text-xs mb-0.5">Padre / Responsável</p>
                <p className="text-white text-sm font-medium">{cfg.padre_nome || '—'}</p>
              </div>
            </div>
          </div>

          {/* campos editáveis */}
          <div className="p-6 space-y-4">
            <h2 className="section-title">Editar dados</h2>
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2">
                <label className="label flex items-center gap-1.5">
                  <Church size={12} className="text-stone-400" /> Nome da Paróquia / Instituição
                </label>
                <input className="input" value={cfg.nome ?? ''}
                  onChange={e => set('nome', e.target.value)}
                  placeholder="Paróquia Nossa Senhora da Assunção" />
              </div>
              <div>
                <label className="label flex items-center gap-1.5">
                  <Hash size={12} className="text-stone-400" /> Diocese / Rede
                </label>
                <input className="input" value={cfg.diocese ?? ''}
                  onChange={e => set('diocese', e.target.value)}
                  placeholder="Diocese de Curitiba" />
              </div>
              <div>
                <label className="label flex items-center gap-1.5">
                  <Hash size={12} className="text-stone-400" /> CNPJ
                </label>
                <input className="input font-mono" value={cfg.cnpj ? formatCnpj(cfg.cnpj) : ''}
                  onChange={e => set('cnpj', e.target.value.replace(/\D/g, ''))}
                  placeholder="00.000.000/0001-00" maxLength={18} />
              </div>
              <div>
                <label className="label flex items-center gap-1.5">
                  <MapPin size={12} className="text-stone-400" /> Cidade
                </label>
                <input className="input" value={cfg.cidade ?? ''}
                  onChange={e => set('cidade', e.target.value)}
                  placeholder="Curitiba" />
              </div>
              <div>
                <label className="label flex items-center gap-1.5">
                  <MapPin size={12} className="text-stone-400" /> Estado (UF)
                </label>
                <input className="input uppercase" value={cfg.estado ?? ''}
                  onChange={e => set('estado', e.target.value.toUpperCase().slice(0, 2))}
                  placeholder="PR" maxLength={2} />
              </div>
              <div className="col-span-2">
                <label className="label flex items-center gap-1.5">
                  <User size={12} className="text-stone-400" /> Nome do Padre / Responsável
                </label>
                <input className="input" value={cfg.padre_nome ?? ''}
                  onChange={e => set('padre_nome', e.target.value)}
                  placeholder="Pe. João da Silva" />
                <p className="text-xs text-stone-400 mt-1.5">Usado como <code className="font-mono">{'{padre}'}</code> nas mensagens</p>
              </div>
              <div className="col-span-2">
                <label className="label flex items-center gap-1.5">
                  <User size={12} className="text-stone-400" /> Telefone da Secretaria Paroquial
                </label>
                <input className="input" value={cfg.telefone_secretaria ?? ''}
                  onChange={e => set('telefone_secretaria', e.target.value)}
                  placeholder="(77) 99999-9999" />
                <p className="text-xs text-stone-400 mt-1.5">Usado como <code className="font-mono">{'{telefone_secretaria}'}</code> na resposta automática do WhatsApp</p>
              </div>
            </div>
          </div>
        </div>

        {/* ── Templates ── */}
        <TemplateCard
          title="Mensagem 1 — Cobrança principal"
          subtitle="Primeira mensagem enviada no disparo do dízimo"
          vars={VARS_DISPARO}
          value={cfg.template_whatsapp ?? ''}
          onChange={v => set('template_whatsapp', v)}
          paroquiaNome={cfg.nome}
          padreNome={cfg.padre_nome}
        />

        <TemplateCard
          title="Mensagem 2 — Aviso do PIX copia e cola"
          subtitle="Enviada antes do código PIX isolado (Mensagem 3)"
          vars={VARS_AVISO}
          value={cfg.template_aviso_pix ?? ''}
          onChange={v => set('template_aviso_pix', v)}
          paroquiaNome={cfg.nome}
          padreNome={cfg.padre_nome}
        />

        <div className="card p-6 space-y-2 opacity-60">
          <h2 className="section-title">Mensagem 3 — Código PIX (automático)</h2>
          <p className="text-xs text-stone-400">O código copia e cola é enviado isolado — não editável.</p>
          <pre className="p-3 text-xs font-mono bg-stone-50 border border-stone-200 rounded-lg text-stone-400 select-none">
            00020126580014BR.GOV.BCB.PIX...
          </pre>
        </div>

        <TemplateCard
          title="Mensagem 4 — Aviso do QR Code"
          subtitle="Enviada antes da imagem do QR Code (Mensagem 5)"
          vars={VARS_AVISO}
          value={cfg.template_aviso_qrcode ?? ''}
          onChange={v => set('template_aviso_qrcode', v)}
          paroquiaNome={cfg.nome}
          padreNome={cfg.padre_nome}
        />

        <div className="card p-6 space-y-2 opacity-60">
          <h2 className="section-title">Mensagem 5 — QR Code (automático)</h2>
          <p className="text-xs text-stone-400">A imagem do QR Code PIX é enviada automaticamente — não editável.</p>
        </div>

        <TemplateCard
          title="Mensagem 6 — Recibo de pagamento"
          subtitle="Enviada automaticamente após confirmação do PIX pelo banco"
          vars={VARS_RECIBO}
          value={cfg.template_recibo ?? ''}
          onChange={v => set('template_recibo', v)}
          paroquiaNome={cfg.nome}
          padreNome={cfg.padre_nome}
        />
      </form>
    </div>
  );
}
