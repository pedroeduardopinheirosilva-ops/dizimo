'use client';
import { useEffect, useState, useCallback } from 'react';
import { get, post, del } from '../../../lib/api';
import { Smartphone, Wifi, WifiOff, QrCode, Hash, Plus, Trash2, RefreshCw, X } from 'lucide-react';

interface Instancia {
  name: string;
  connectionStatus: 'open' | 'close' | 'connecting';
  ownerJid?: string;
  profileName?: string;
}

type Modal =
  | { tipo: 'qrcode'; nome: string; base64?: string; code?: string }
  | { tipo: 'pairing'; nome: string; phoneNumber: string; pairingCode?: string }
  | { tipo: 'nova' };

function statusBadge(status: string) {
  if (status === 'open')
    return <span className="flex items-center gap-1 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full"><Wifi size={11} /> Conectado</span>;
  if (status === 'connecting')
    return <span className="flex items-center gap-1 text-xs font-medium text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full"><RefreshCw size={11} className="animate-spin" /> Conectando</span>;
  return <span className="flex items-center gap-1 text-xs font-medium text-red-700 bg-red-50 border border-red-200 px-2 py-0.5 rounded-full"><WifiOff size={11} /> Desconectado</span>;
}

function phoneFromJid(jid?: string) {
  if (!jid) return '';
  const n = jid.replace('@s.whatsapp.net', '');
  return n.replace(/^55(\d{2})(\d{4,5})(\d{4})$/, '($1) $2-$3');
}

export default function AdminInstancias() {
  const [instancias, setInstancias] = useState<Instancia[]>([]);
  const [modal, setModal] = useState<Modal | null>(null);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState('');
  const [nomeNova, setNomeNova] = useState('');
  const [criando, setCriando] = useState(false);
  const [acao, setAcao] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    try {
      const data = await get<Instancia[]>('/admin/instancias');
      setInstancias(data ?? []);
    } catch { /* silencioso */ }
    finally { setLoading(false); }
  }, []);

  useEffect(() => {
    carregar();
    const t = setInterval(carregar, 10_000);
    return () => clearInterval(t);
  }, [carregar]);

  // Abre modal QR e busca o código
  async function abrirQrCode(nome: string) {
    setModal({ tipo: 'qrcode', nome });
    try {
      const d = await get<any>(`/admin/instancias/${nome}/qrcode`);
      setModal({ tipo: 'qrcode', nome, base64: d.base64, code: d.code });
    } catch (e: any) {
      setMsg('Erro ao buscar QR Code: ' + (e.message ?? 'verifique se a instância está desconectada'));
      setModal(null);
    }
  }

  // Busca pairing code
  async function buscarPairingCode(nome: string, phone: string) {
    try {
      const num = phone.replace(/\D/g, '');
      if (num.length < 10) return setMsg('Digite um número válido com DDD');
      const d = await post<any>(`/admin/instancias/${nome}/pairing`, { phoneNumber: num.startsWith('55') ? num : `55${num}` });
      setModal(m => m?.tipo === 'pairing' ? { ...m, pairingCode: d.pairingCode } : m);
    } catch (e: any) {
      setMsg('Erro: ' + e.message);
    }
  }

  async function desconectar(nome: string) {
    setAcao(nome + '-desconectar');
    try {
      await post(`/admin/instancias/${nome}/desconectar`, {});
      setMsg(`Instância "${nome}" desconectada`);
      await carregar();
    } catch (e: any) { setMsg('Erro: ' + e.message); }
    finally { setAcao(null); }
  }

  async function deletar(nome: string) {
    if (!confirm(`Deletar instância "${nome}"? Esta ação não pode ser desfeita.`)) return;
    setAcao(nome + '-deletar');
    try {
      await del(`/admin/instancias/${nome}`);
      setMsg(`Instância "${nome}" deletada`);
      await carregar();
    } catch (e: any) { setMsg('Erro: ' + e.message); }
    finally { setAcao(null); }
  }

  async function criar() {
    if (!nomeNova.trim()) return;
    setCriando(true);
    try {
      const d = await post<any>('/admin/instancias', { instanceName: nomeNova.trim() });
      setMsg(`Instância "${nomeNova}" criada`);
      setNomeNova('');
      setModal(null);
      await carregar();
      // Se veio QR code na criação, abre o modal
      if (d.qrcode?.base64) {
        setModal({ tipo: 'qrcode', nome: nomeNova.trim(), base64: d.qrcode.base64, code: d.qrcode.code });
      }
    } catch (e: any) { setMsg('Erro: ' + e.message); }
    finally { setCriando(false); }
  }

  if (loading) return <div className="text-stone-400 text-sm animate-pulse">Carregando...</div>;

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">Instâncias WhatsApp</h1>
          <p className="page-subtitle">Gerenciamento de conexões Evolution API</p>
        </div>
        <div className="flex items-center gap-3">
          {msg && <span className={`text-sm ${msg.startsWith('Erro') ? 'text-red-600' : 'text-emerald-600'}`}>{msg}</span>}
          <button className="btn-primary" onClick={() => { setModal({ tipo: 'nova' }); setMsg(''); }}>
            <Plus size={14} /> Nova Instância
          </button>
          <button className="btn-secondary" onClick={carregar}>
            <RefreshCw size={14} />
          </button>
        </div>
      </div>

      {instancias.length === 0 && (
        <div className="card p-12 text-center text-stone-400">
          <Smartphone size={32} className="mx-auto mb-3 opacity-30" />
          <p>Nenhuma instância cadastrada</p>
        </div>
      )}

      <div className="space-y-3">
        {instancias.map(inst => (
          <div key={inst.name} className="card p-5 flex items-center gap-4">
            <div className={`w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0
              ${inst.connectionStatus === 'open' ? 'bg-emerald-100' : 'bg-stone-100'}`}>
              <Smartphone size={18} className={inst.connectionStatus === 'open' ? 'text-emerald-600' : 'text-stone-400'} />
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <p className="font-semibold text-stone-800 font-mono">{inst.name}</p>
                {statusBadge(inst.connectionStatus)}
              </div>
              {inst.ownerJid && (
                <p className="text-xs text-stone-500 mt-0.5">
                  {inst.profileName ? `${inst.profileName} · ` : ''}{phoneFromJid(inst.ownerJid)}
                </p>
              )}
            </div>

            <div className="flex items-center gap-2">
              {inst.connectionStatus !== 'open' && (
                <>
                  <button className="btn-secondary text-xs" onClick={() => abrirQrCode(inst.name)}>
                    <QrCode size={13} /> QR Code
                  </button>
                  <button className="btn-secondary text-xs" onClick={() => { setModal({ tipo: 'pairing', nome: inst.name, phoneNumber: '' }); setMsg(''); }}>
                    <Hash size={13} /> Pairing
                  </button>
                </>
              )}
              {inst.connectionStatus === 'open' && (
                <button className="btn-secondary text-xs text-amber-700"
                  disabled={acao === inst.name + '-desconectar'}
                  onClick={() => desconectar(inst.name)}>
                  <WifiOff size={13} /> Desconectar
                </button>
              )}
              <button className="btn-secondary text-xs text-red-600"
                disabled={acao === inst.name + '-deletar'}
                onClick={() => deletar(inst.name)}>
                <Trash2 size={13} />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* ── Modal QR Code ── */}
      {modal?.tipo === 'qrcode' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-white rounded-2xl shadow-2xl p-6 w-96 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-stone-800">Conectar via QR Code</h2>
              <button onClick={() => setModal(null)}><X size={18} className="text-stone-400" /></button>
            </div>
            <p className="text-xs text-stone-500">Instância: <code className="font-mono">{modal.nome}</code></p>

            {modal.base64
              ? <img src={modal.base64} alt="QR Code" className="w-64 h-64 mx-auto border rounded-lg" />
              : <div className="w-64 h-64 mx-auto flex items-center justify-center bg-stone-50 rounded-lg animate-pulse">
                  <p className="text-stone-400 text-sm">Carregando QR...</p>
                </div>
            }
            <p className="text-xs text-stone-400 text-center">
              Abra o WhatsApp → Dispositivos conectados → Conectar dispositivo → escaneie
            </p>
            <button className="btn-secondary w-full text-sm" onClick={() => abrirQrCode(modal.nome)}>
              <RefreshCw size={13} /> Atualizar QR
            </button>
          </div>
        </div>
      )}

      {/* ── Modal Pairing Code ── */}
      {modal?.tipo === 'pairing' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-white rounded-2xl shadow-2xl p-6 w-96 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-stone-800">Conectar via Código</h2>
              <button onClick={() => setModal(null)}><X size={18} className="text-stone-400" /></button>
            </div>
            <p className="text-xs text-stone-500">Instância: <code className="font-mono">{modal.nome}</code></p>

            {!modal.pairingCode ? (
              <>
                <div>
                  <label className="label">Número do WhatsApp (com DDD)</label>
                  <input className="input" placeholder="77999999999"
                    value={modal.phoneNumber}
                    onChange={e => setModal(m => m?.tipo === 'pairing' ? { ...m, phoneNumber: e.target.value } : m)} />
                </div>
                <button className="btn-primary w-full"
                  onClick={() => buscarPairingCode(modal.nome, modal.phoneNumber)}>
                  Gerar Código
                </button>
              </>
            ) : (
              <>
                <div className="bg-stone-50 rounded-xl p-6 text-center">
                  <p className="text-xs text-stone-500 mb-2">Código de pareamento</p>
                  <p className="text-3xl font-mono font-bold tracking-widest text-primary-700">{modal.pairingCode}</p>
                </div>
                <p className="text-xs text-stone-400 text-center">
                  No WhatsApp do número informado: Dispositivos conectados → Conectar com número de telefone → insira o código acima
                </p>
              </>
            )}
          </div>
        </div>
      )}

      {/* ── Modal Nova Instância ── */}
      {modal?.tipo === 'nova' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-white rounded-2xl shadow-2xl p-6 w-80 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-stone-800">Nova Instância</h2>
              <button onClick={() => setModal(null)}><X size={18} className="text-stone-400" /></button>
            </div>
            <div>
              <label className="label">Nome da instância</label>
              <input className="input font-mono" placeholder="paroquia-sao-jose"
                value={nomeNova}
                onChange={e => setNomeNova(e.target.value.toLowerCase().replace(/\s/g, '-'))} />
              <p className="text-xs text-stone-400 mt-1">Apenas letras, números e hífens</p>
            </div>
            <button className="btn-primary w-full" disabled={criando || !nomeNova.trim()} onClick={criar}>
              {criando ? 'Criando...' : 'Criar e conectar'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
