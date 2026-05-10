'use client';
import { useEffect, useState } from 'react';
import { get, patch } from '../../../lib/api';
import { Save, CheckCircle2, MessageSquare } from 'lucide-react';

const TEMPLATE_PADRAO =
  '🤖 Mensagem automática — não responda.\n' +
  'Este WhatsApp é utilizado exclusivamente para o envio do Dízimo Fácil da {paroquia}. ' +
  'Em caso de dúvidas, procure a Secretaria Paroquial pelos números que você já conhece. 🙏';

function previewAutoReply(tpl: string) {
  return (tpl || '')
    .replace(/\{paroquia\}/g, 'Paróquia São José')
    .replace(/\{telefone_secretaria\}/g, '(77) 99999-0000');
}

export default function AdminConfiguracoes() {
  const [cfg, setCfg] = useState<any>({});
  const [salvando, setSalvando] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => { get<any>('/admin/configuracoes').then(setCfg); }, []);

  function set(k: string, v: string) { setCfg((p: any) => ({ ...p, [k]: v })); }

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    setSalvando(true);
    setMsg('');
    try {
      await patch('/admin/configuracoes', {
        taxa_padrao_global:   parseFloat(cfg.taxa_padrao_global),
        plataforma_chave_pix: cfg.plataforma_chave_pix,
        plataforma_nome:      cfg.plataforma_nome,
        auto_reply_template:  cfg.auto_reply_template,
      });
      setMsg('Configurações salvas');
      setTimeout(() => setMsg(''), 3000);
    } catch (e: any) {
      setMsg('Erro: ' + e.message);
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">Configurações da Plataforma</h1>
          <p className="page-subtitle">Parâmetros globais do sistema</p>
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

        {/* ── Identidade da plataforma ── */}
        <div className="card p-6 space-y-4">
          <h2 className="section-title">Plataforma</h2>
          <div>
            <label className="label">Nome da Plataforma</label>
            <input className="input" value={cfg.plataforma_nome ?? ''}
              onChange={e => set('plataforma_nome', e.target.value)} />
          </div>
          <div>
            <label className="label">Taxa Padrão Global (%)</label>
            <p className="text-xs text-stone-400 mb-2">
              Aplicada a paróquias sem plano e sem taxa específica.
            </p>
            <div className="flex items-center gap-2">
              <input type="number" step="0.1" min="0" max="100" className="input w-28"
                value={cfg.taxa_padrao_global ?? ''}
                onChange={e => set('taxa_padrao_global', e.target.value)} />
              <span className="text-stone-500 font-medium">%</span>
            </div>
          </div>
          <div>
            <label className="label">Chave PIX da Plataforma</label>
            <p className="text-xs text-stone-400 mb-2">
              Conta que recebe o repasse das taxas das paróquias.
            </p>
            <input className="input" value={cfg.plataforma_chave_pix ?? ''}
              placeholder="CPF, CNPJ, e-mail ou chave aleatória"
              onChange={e => set('plataforma_chave_pix', e.target.value)} />
          </div>
        </div>

        {/* ── Resposta automática WhatsApp ── */}
        <div className="card p-6 space-y-4">
          <div className="flex items-center gap-2">
            <MessageSquare size={16} className="text-primary-600" />
            <h2 className="section-title mb-0">Resposta Automática — WhatsApp</h2>
          </div>
          <p className="text-xs text-stone-400">
            Enviada automaticamente para qualquer fiel que enviar mensagem ao número do Dízimo Fácil.
          </p>

          <div className="p-3 rounded-lg bg-primary-50 border border-primary-100">
            <p className="text-xs font-semibold text-primary-800 mb-1.5 uppercase tracking-wide">Variáveis disponíveis:</p>
            <div className="flex flex-wrap gap-2">
              <span><code className="text-xs bg-white border border-primary-200 text-primary-700 px-2 py-0.5 rounded font-mono">{'{paroquia}'}</code> <span className="text-xs text-primary-700">nome da paróquia</span></span>
              <span><code className="text-xs bg-white border border-primary-200 text-primary-700 px-2 py-0.5 rounded font-mono">{'{telefone_secretaria}'}</code> <span className="text-xs text-primary-700">telefone da secretaria</span></span>
            </div>
          </div>

          <textarea
            rows={5}
            className="input font-mono text-xs"
            value={cfg.auto_reply_template ?? ''}
            placeholder={TEMPLATE_PADRAO}
            onChange={e => set('auto_reply_template', e.target.value)}
          />

          <div className="rounded-xl border border-emerald-200 overflow-hidden">
            <div className="px-3 py-1.5 bg-emerald-50 border-b border-emerald-200">
              <p className="text-xs font-semibold text-emerald-800">Preview</p>
            </div>
            <pre className="p-4 text-xs text-stone-700 whitespace-pre-wrap bg-white leading-relaxed">
              {previewAutoReply(cfg.auto_reply_template || TEMPLATE_PADRAO)}
            </pre>
          </div>

          <p className="text-xs text-stone-400">
            Se a paróquia do fiel não for encontrada, <code className="font-mono">{'{paroquia}'}</code> é substituído por <em>Dízimo Fácil</em>.
          </p>
        </div>

        {/* hierarquia de taxa */}
        <div className="card p-5 border-l-4 border-amber-400 bg-amber-50">
          <h3 className="font-semibold text-amber-800 mb-1">Hierarquia de Taxa</h3>
          <ol className="text-sm text-amber-700 space-y-1 list-decimal list-inside">
            <li><strong>Taxa específica da paróquia</strong> — override manual</li>
            <li><strong>Taxa padrão do plano</strong> — configurada por plano</li>
            <li><strong>Taxa global da plataforma</strong> — este campo (fallback)</li>
          </ol>
        </div>

      </form>
    </div>
  );
}
