'use client';
import { useEffect, useState } from 'react';
import { post, get, formatBRL } from '../../../lib/api';
import { Send, Clock, Info } from 'lucide-react';

interface StatusFila {
  fila: { waiting: number; active: number; completed: number; failed: number };
  proximos: { nome: string; canal: string[]; delay_restante_s: number }[];
}
interface ResultadoDisparo {
  mes: string; canais: string[]; total_fieis: number; qr_gerados: number;
  qr_ja_existiam: number; enfileirados: number; erros: number; tempo_estimado_min: number;
}
interface HistoricoFiel {
  fiel_nome: string; fiel_cpf: string; valor_bruto: string; status_cobranca: string;
  envios: Array<{ canal: string; status: string; enviado_em: string; erro: string | null }>;
}

export default function ParoquiaDisparos() {
  const agora = new Date();
  const [mes, setMes]            = useState(`${agora.getFullYear()}-${String(agora.getMonth()+1).padStart(2,'0')}`);
  const [canais, setCanais]      = useState<string[]>(['whatsapp', 'email']);
  const [enviando, setEnviando]  = useState(false);
  const [resultado, setResultado]= useState<ResultadoDisparo | null>(null);
  const [status, setStatus]      = useState<StatusFila | null>(null);
  const [historico, setHistorico]= useState<HistoricoFiel[]>([]);
  const [resumo, setResumo]      = useState<any>(null);
  const [erro, setErro]          = useState('');

  useEffect(() => { carregarHistorico(); }, [mes]);
  useEffect(() => {
    const t = setInterval(carregarStatus, 5000);
    carregarStatus();
    return () => clearInterval(t);
  }, []);

  async function carregarStatus() {
    get<StatusFila>('/paroquia/disparos/status').then(setStatus).catch(() => {});
  }
  async function carregarHistorico() {
    const r = await get<any>(`/paroquia/disparos/historico?mes=${mes}`).catch(() => null);
    if (r) { setHistorico(r.fieis); setResumo(r.resumo); }
  }
  function toggleCanal(c: string) {
    setCanais(prev => prev.includes(c) ? prev.filter(x => x !== c) : [...prev, c]);
  }
  async function disparar() {
    if (canais.length === 0) { setErro('Selecione ao menos um canal'); return; }
    setEnviando(true); setErro(''); setResultado(null);
    try {
      const r = await post<ResultadoDisparo>('/paroquia/disparos/enviar', { referencia_mes: mes, canais });
      setResultado(r);
      await carregarHistorico();
    } catch (e: any) { setErro(e.message); }
    finally { setEnviando(false); }
  }

  const statusEnvio = (envios: HistoricoFiel['envios'], canal: string) => {
    const e = envios?.find(x => x.canal === canal);
    if (!e || e.status === null) return <span className="badge-gray">—</span>;
    if (e.status === 'enviado') return <span className="badge-green">✓</span>;
    return <span className="badge-red" title={e.erro ?? ''}>✗</span>;
  };

  return (
    <div className="space-y-7">
      <div>
        <h1 className="page-title">Disparos</h1>
        <p className="page-subtitle">Envie cobranças de dízimo por WhatsApp e e-mail</p>
      </div>

      {/* Painel de disparo */}
      <div className="card p-6 max-w-2xl space-y-5">
        <h2 className="text-sm font-semibold text-primary-900 uppercase tracking-widest"
          style={{ fontFamily: 'var(--font-display, Georgia, serif)' }}>
          Novo disparo
        </h2>

        <div className="flex gap-6 items-end flex-wrap">
          <div>
            <label className="label">Mês de referência</label>
            <input type="month" className="input w-44" value={mes} onChange={e => setMes(e.target.value)} />
          </div>
          <div>
            <label className="label">Canais de envio</label>
            <div className="flex gap-4 mt-1.5">
              {(['whatsapp', 'email'] as const).map(c => (
                <label key={c} className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={canais.includes(c)} onChange={() => toggleCanal(c)}
                    className="w-4 h-4 rounded accent-primary-700" />
                  <span className="text-sm text-stone-700">{c === 'whatsapp' ? 'WhatsApp' : 'E-mail'}</span>
                </label>
              ))}
            </div>
          </div>
        </div>

        {/* Info box */}
        <div className="flex gap-3 p-4 rounded-xl bg-primary-50 border border-primary-100 text-sm text-primary-800">
          <Info size={16} className="flex-shrink-0 mt-0.5 text-primary-500" />
          <div>
            <p className="font-semibold mb-1">O que acontece ao disparar:</p>
            <ol className="list-decimal list-inside space-y-0.5 text-xs text-primary-700">
              <li>Gera QR Code PIX para cada fiel ativo (válido 30 dias)</li>
              <li>Enfileira envio com intervalo de 12s entre cada fiel</li>
              <li>Envia texto + imagem do QR Code via WhatsApp</li>
              <li>Envia e-mail com QR Code em anexo + copia e cola</li>
            </ol>
          </div>
        </div>

        {erro && <div className="p-3 rounded-lg bg-red-50 border border-red-200/80 text-red-700 text-sm">{erro}</div>}

        <button className="btn-primary w-full justify-center py-3" onClick={disparar} disabled={enviando}>
          {enviando ? (
            <span className="flex items-center gap-2">
              <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z"/>
              </svg>
              Gerando e enfileirando...
            </span>
          ) : (
            <span className="flex items-center gap-2">
              <Send size={15} />
              Disparar dízimos — {mes.split('-').reverse().join('/')}
            </span>
          )}
        </button>

        {resultado && (
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-sm space-y-2">
            <p className="font-semibold text-emerald-800">Disparos enfileirados com sucesso</p>
            <div className="grid grid-cols-3 gap-2 text-emerald-700 text-xs">
              {[
                ['Total fiéis', resultado.total_fieis],
                ['QR gerados', resultado.qr_gerados],
                ['Já existiam', resultado.qr_ja_existiam],
                ['Enfileirados', resultado.enfileirados],
                ['Erros', resultado.erros],
                ['Tempo est.', `~${resultado.tempo_estimado_min}min`],
              ].map(([label, val]) => (
                <div key={label as string} className="bg-white/60 rounded-lg p-2">
                  <div className="font-bold text-base text-emerald-900">{val}</div>
                  <div className="text-emerald-600">{label}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Fila em andamento */}
      {status && (status.fila.waiting > 0 || status.fila.active > 0) && (
        <div className="card p-5 max-w-2xl space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-primary-900">
              <Clock size={15} />
              Fila em andamento
            </div>
            <div className="flex gap-3 text-xs">
              <span className="badge-blue">Aguardando: {status.fila.waiting}</span>
              <span className="badge-green">Enviando: {status.fila.active}</span>
            </div>
          </div>
          {status.proximos.slice(0, 5).map((j, i) => (
            <div key={i} className="flex items-center justify-between text-sm border-t border-stone-100 pt-2">
              <span className="text-stone-700">{j.nome}</span>
              <span className="text-stone-400 text-xs">em {j.delay_restante_s}s</span>
            </div>
          ))}
        </div>
      )}

      {/* Histórico do mês */}
      {resumo && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-primary-900">
              Histórico — {mes.split('-').reverse().join('/')}
            </h2>
            <div className="flex gap-4 text-xs text-stone-500">
              <span>WhatsApp: <strong className="text-emerald-700">{resumo.whatsapp_ok}</strong></span>
              <span>E-mail: <strong className="text-emerald-700">{resumo.email_ok}</strong></span>
              <span>Sem envio: <strong className="text-amber-600">{resumo.sem_envio}</strong></span>
            </div>
          </div>

          <div className="card overflow-hidden">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Fiel</th>
                  <th className="text-right">Valor</th>
                  <th className="text-center">Pagamento</th>
                  <th className="text-center">WhatsApp</th>
                  <th className="text-center">E-mail</th>
                </tr>
              </thead>
              <tbody>
                {historico.map((f, i) => (
                  <tr key={i}>
                    <td className="font-medium text-stone-800">{f.fiel_nome}</td>
                    <td className="text-right">{Number(f.valor_bruto).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})}</td>
                    <td className="text-center">
                      {f.status_cobranca === 'pago'
                        ? <span className="badge-green">Pago</span>
                        : <span className="badge-yellow">Pendente</span>}
                    </td>
                    <td className="text-center">{statusEnvio(f.envios, 'whatsapp')}</td>
                    <td className="text-center">{statusEnvio(f.envios, 'email')}</td>
                  </tr>
                ))}
                {historico.length === 0 && (
                  <tr><td colSpan={5} className="px-4 py-10 text-center text-stone-400 text-sm">
                    Nenhum disparo realizado para este mês
                  </td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
