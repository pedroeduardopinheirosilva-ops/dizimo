'use client';
import { useEffect, useState, useRef, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { get, patch, post, del, uploadFile, formatBRL } from '../../../../lib/api';
import { Wifi, WifiOff, QrCode, Hash, Plus, Trash2, RefreshCw, X, Smartphone } from 'lucide-react';

interface ParoquiaDetalhe {
  paroquia: any;
  repasses: any[];
  historico_meses: any[];
}

interface Instancia {
  name: string;
  connectionStatus: 'open' | 'close' | 'connecting';
  ownerJid?: string;
  profileName?: string;
}

type Modal =
  | { tipo: 'qrcode'; nome: string; base64?: string }
  | { tipo: 'pairing'; nome: string; phoneNumber: string; pairingCode?: string }
  | { tipo: 'nova' };

const ABA = ['Geral', 'Sicoob', 'WhatsApp', 'Financeiro', 'Secretarias'] as const;
type Aba = typeof ABA[number];

function StatusBadge({ status }: { status: string }) {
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

export default function AdminParoquiaDetalhe() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const isNova = id === 'nova';
  const [data, setData] = useState<ParoquiaDetalhe | null>(null);
  const [aba, setAba] = useState<Aba>('Geral');
  const [form, setForm] = useState<any>({});
  const [salvando, setSalvando] = useState(false);
  const [msg, setMsg] = useState('');
  const certRef = useRef<HTMLInputElement>(null);
  const [secretarias, setSecretarias] = useState<any[]>([]);
  const [novaSecr, setNovaSecr] = useState({ nome: '', email: '', senha: '' });
  const [criandoSecr, setCriandoSecr] = useState(false);

  // WhatsApp
  const [instanciaAtual, setInstanciaAtual] = useState<Instancia | null>(null);
  const [modal, setModal] = useState<Modal | null>(null);
  const [nomeNova, setNomeNova] = useState('');
  const [criandoInst, setCriandoInst] = useState(false);
  const [acaoInst, setAcaoInst] = useState<string | null>(null);
  const [msgWa, setMsgWa] = useState('');

  useEffect(() => {
    if (isNova) return;
    get<ParoquiaDetalhe>(`/admin/paroquias/${id}`).then(d => {
      setData(d);
      setForm(d.paroquia);
    });
    get<any[]>(`/admin/paroquias/${id}/secretarias`).then(setSecretarias).catch(() => {});
  }, [id]);

  function slugParoquia(nome: string) {
    return (nome || '')
      .toLowerCase()
      .normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
  }

  const carregarInstancia = useCallback(async (nome: string) => {
    try {
      const d = await get<any>(`/admin/instancias/${nome}/status`);
      setInstanciaAtual({
        name: nome,
        connectionStatus: d.instance?.state ?? d.state ?? 'close',
        ownerJid: d.instance?.ownerJid,
        profileName: d.instance?.profileName,
      });
    } catch {
      setInstanciaAtual({ name: nome, connectionStatus: 'close' });
    }
  }, []);

  useEffect(() => {
    const nome = form.evolution_instance;
    if (!nome) { setInstanciaAtual(null); return; }
    carregarInstancia(nome);
    const t = setInterval(() => carregarInstancia(nome), 10_000);
    return () => clearInterval(t);
  }, [form.evolution_instance, carregarInstancia]);

  function set(key: string, value: any) {
    setForm((prev: any) => ({ ...prev, [key]: value }));
  }

  async function salvar() {
    setSalvando(true); setMsg('');
    try {
      if (isNova) {
        const nova = await post<any>('/admin/paroquias', form);
        router.push(`/admin/paroquias/${nova.id}`);
      } else {
        await patch(`/admin/paroquias/${id}`, form);
        setMsg('✓ Salvo com sucesso');
      }
    } catch (e: any) { setMsg('Erro: ' + e.message); }
    finally { setSalvando(false); }
  }

  async function uploadCertificado() {
    const file = certRef.current?.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('certificado', file);
    try {
      await uploadFile(`/admin/paroquias/${id}/certificado`, fd);
      setMsg('✓ Certificado enviado');
    } catch (e: any) { setMsg('Erro: ' + e.message); }
  }

  async function criarSecretaria() {
    if (!novaSecr.nome || !novaSecr.email || !novaSecr.senha) return;
    setCriandoSecr(true);
    try {
      const s = await post<any>(`/admin/paroquias/${id}/secretarias`, novaSecr);
      setSecretarias(prev => [...prev, s]);
      setNovaSecr({ nome: '', email: '', senha: '' });
      setMsg('✓ Secretaria criada com sucesso');
    } catch (e: any) { setMsg('Erro: ' + e.message); }
    finally { setCriandoSecr(false); }
  }

  // ── WhatsApp handlers ──
  async function abrirQrCode(nome: string) {
    setModal({ tipo: 'qrcode', nome });
    try {
      const d = await get<any>(`/admin/instancias/${nome}/qrcode`);
      setModal({ tipo: 'qrcode', nome, base64: d.base64 });
    } catch (e: any) {
      setMsgWa('Erro ao buscar QR Code: ' + e.message);
      setModal(null);
    }
  }

  async function buscarPairing(nome: string, phone: string) {
    try {
      const num = phone.replace(/\D/g, '');
      if (num.length < 10) return setMsgWa('Digite um número válido com DDD');
      const d = await post<any>(`/admin/instancias/${nome}/pairing`, {
        phoneNumber: num.startsWith('55') ? num : `55${num}`,
      });
      setModal(m => m?.tipo === 'pairing' ? { ...m, pairingCode: d.pairingCode } : m);
    } catch (e: any) { setMsgWa('Erro: ' + e.message); }
  }

  async function desconectar(nome: string) {
    setAcaoInst(nome + '-desconectar');
    try {
      await post(`/admin/instancias/${nome}/desconectar`, {});
      setMsgWa(`"${nome}" desconectada`);
      await carregarInstancia(nome);
    } catch (e: any) { setMsgWa('Erro: ' + e.message); }
    finally { setAcaoInst(null); }
  }

  async function deletarInstancia(nome: string) {
    if (!confirm(`Deletar instância "${nome}"? Esta ação remove o WhatsApp desta paróquia.`)) return;
    setAcaoInst(nome + '-deletar');
    try {
      await del(`/admin/instancias/${nome}`);
      set('evolution_instance', null);
      await patch(`/admin/paroquias/${id}`, { ...form, evolution_instance: null });
      setInstanciaAtual(null);
      setMsgWa(`Instância deletada`);
    } catch (e: any) { setMsgWa('Erro: ' + e.message); }
    finally { setAcaoInst(null); }
  }

  async function criarInstancia() {
    if (!nomeNova.trim()) return;
    setCriandoInst(true);
    try {
      const d = await post<any>('/admin/instancias', { instanceName: nomeNova.trim() });
      const nome = nomeNova.trim();
      set('evolution_instance', nome);
      await patch(`/admin/paroquias/${id}`, { ...form, evolution_instance: nome });
      setMsgWa(`Instância "${nome}" criada e atribuída`);
      setNomeNova('');
      setModal(null);
      if (d.qrcode?.base64) {
        setModal({ tipo: 'qrcode', nome, base64: d.qrcode.base64 });
      } else {
        await carregarInstancia(nome);
      }
    } catch (e: any) { setMsgWa('Erro: ' + e.message); }
    finally { setCriandoInst(false); }
  }

  if (!isNova && !data) return <div className="text-gray-400 animate-pulse">Carregando...</div>;

  const p = data?.paroquia ?? {};

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <button onClick={() => history.back()} className="text-gray-400 hover:text-gray-600">←</button>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{isNova ? 'Nova Paróquia' : p.nome}</h1>
          {!isNova && <p className="text-sm text-gray-500">{p.cidade}/{p.estado}</p>}
        </div>
        <div className="ml-auto flex items-center gap-3">
          {msg && <span className={`text-sm ${msg.startsWith('✓') ? 'text-green-600' : 'text-red-600'}`}>{msg}</span>}
          <button className="btn-primary" onClick={salvar} disabled={salvando}>
            {salvando ? 'Salvando...' : 'Salvar alterações'}
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 border-b">
        {ABA.filter(a => !isNova || a === 'Geral').map(a => (
          <button key={a} onClick={() => setAba(a)}
            className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors
              ${aba === a ? 'border-primary-600 text-primary-700' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>
            {a === 'WhatsApp' && instanciaAtual
              ? <span className="flex items-center gap-1.5">WhatsApp {instanciaAtual.connectionStatus === 'open' ? '🟢' : '🔴'}</span>
              : a}
          </button>
        ))}
      </div>

      {/* === ABA GERAL === */}
      {aba === 'Geral' && (
        <div className="card p-6 space-y-4 max-w-xl">
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2">
              <label className="label">Nome da Paróquia</label>
              <input className="input" value={form.nome ?? ''} onChange={e => set('nome', e.target.value)} />
            </div>
            <div>
              <label className="label">CNPJ</label>
              <input className="input" value={form.cnpj ?? ''} onChange={e => set('cnpj', e.target.value)} />
            </div>
            <div>
              <label className="label">Diocese</label>
              <input className="input" value={form.diocese ?? ''} onChange={e => set('diocese', e.target.value)} />
            </div>
            <div>
              <label className="label">Cidade</label>
              <input className="input" value={form.cidade ?? ''} onChange={e => set('cidade', e.target.value)} />
            </div>
            <div>
              <label className="label">Estado</label>
              <input className="input" maxLength={2} value={form.estado ?? ''} onChange={e => set('estado', e.target.value.toUpperCase())} />
            </div>
            <div>
              <label className="label">Nome do Padre</label>
              <input className="input" value={form.padre_nome ?? ''} onChange={e => set('padre_nome', e.target.value)} placeholder="Pe. João da Silva" />
            </div>
          </div>

          <div className="border-t pt-4">
            <label className="label font-semibold text-primary-800">Taxa da Plataforma (%)</label>
            <p className="text-xs text-gray-500 mb-2">
              Deixe em branco para usar a taxa do plano ({p.plano_taxa_padrao ?? p.plano_nome ?? 'N/A'}).
            </p>
            <div className="flex items-center gap-2">
              <input type="number" step="0.1" min="0" max="100" className="input w-28"
                value={form.taxa_plataforma ?? ''}
                placeholder={p.taxa_efetiva}
                onChange={e => set('taxa_plataforma', e.target.value === '' ? null : parseFloat(e.target.value))} />
              <span className="text-gray-500">%</span>
              <span className="text-xs text-gray-400">(taxa efetiva: {p.taxa_efetiva}%)</span>
            </div>
          </div>

          <div className="flex items-center gap-3 border-t pt-4">
            <label className="label mb-0">Paróquia ativa</label>
            <input type="checkbox" className="w-4 h-4"
              checked={form.ativo ?? true}
              onChange={e => set('ativo', e.target.checked)} />
          </div>
        </div>
      )}

      {/* === ABA SICOOB === */}
      {aba === 'Sicoob' && (
        <div className="card p-6 space-y-4 max-w-xl">
          <p className="text-sm text-gray-500">Dados de integração com a conta Sicoob da paróquia.</p>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label">Cooperativa</label>
              <input className="input" value={form.sicoob_cooperativa ?? ''}
                onChange={e => set('sicoob_cooperativa', e.target.value)} placeholder="ex: 0756" />
            </div>
            <div>
              <label className="label">Agência</label>
              <input className="input" value={form.sicoob_agencia ?? ''}
                onChange={e => set('sicoob_agencia', e.target.value)} placeholder="ex: 0001" />
            </div>
            <div>
              <label className="label">Conta</label>
              <input className="input" value={form.sicoob_conta ?? ''}
                onChange={e => set('sicoob_conta', e.target.value)} placeholder="ex: 12345-6" />
            </div>
            <div>
              <label className="label">Chave PIX</label>
              <input className="input" value={form.sicoob_chave_pix ?? ''}
                onChange={e => set('sicoob_chave_pix', e.target.value)}
                placeholder="CNPJ, e-mail ou chave aleatória" />
            </div>
            <div className="col-span-2">
              <label className="label">Client ID (OAuth)</label>
              <input className="input font-mono text-xs" value={form.sicoob_client_id ?? ''}
                onChange={e => set('sicoob_client_id', e.target.value)} />
            </div>
            <div className="col-span-2">
              <label className="label">Client Secret</label>
              <input className="input font-mono text-xs" type="password"
                value={form.sicoob_client_secret ?? ''}
                onChange={e => set('sicoob_client_secret', e.target.value)} />
            </div>
          </div>
          <div className="border-t pt-4">
            <label className="label">Certificado Digital (.p12)</label>
            <p className="text-xs text-gray-500 mb-2">
              Obrigatório para mTLS Sicoob.
              {p.sicoob_certificado_nome && (
                <span className="ml-2 text-green-600 font-medium">✓ {p.sicoob_certificado_nome}</span>
              )}
            </p>
            <div className="flex items-center gap-3">
              <input ref={certRef} type="file" accept=".p12,.pfx"
                className="text-sm text-gray-600 file:btn-secondary file:mr-3 file:cursor-pointer" />
              <button className="btn-secondary" onClick={uploadCertificado}>Enviar</button>
            </div>
          </div>
        </div>
      )}

      {/* === ABA WHATSAPP === */}
      {aba === 'WhatsApp' && (
        <div className="space-y-5 max-w-xl">
          {msgWa && (
            <div className={`text-sm px-4 py-2 rounded-lg ${msgWa.startsWith('Erro') ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-700'}`}>
              {msgWa}
            </div>
          )}

          <div className="card p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-gray-700">Instância WhatsApp dedicada</h3>
              {instanciaAtual && (
                <button className="btn-secondary text-xs" onClick={() => carregarInstancia(instanciaAtual.name)}>
                  <RefreshCw size={12} /> Atualizar
                </button>
              )}
            </div>

            {!form.evolution_instance ? (
              <div className="space-y-4">
                <p className="text-sm text-stone-500">
                  Esta paróquia ainda não possui uma instância WhatsApp. Crie uma instância dedicada para que ela possa enviar mensagens automáticas aos fiéis.
                </p>
                <button className="btn-primary" onClick={() => {
                  setNomeNova(slugParoquia(form.nome));
                  setModal({ tipo: 'nova' });
                  setMsgWa('');
                }}>
                  <Plus size={14} /> Criar instância WhatsApp
                </button>
              </div>
            ) : instanciaAtual ? (
              <div className="space-y-4">
                <div className="flex items-center gap-4 p-4 rounded-xl bg-stone-50 border border-stone-200">
                  <div className={`w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0
                    ${instanciaAtual.connectionStatus === 'open' ? 'bg-emerald-100' : 'bg-stone-200'}`}>
                    <Smartphone size={18} className={instanciaAtual.connectionStatus === 'open' ? 'text-emerald-600' : 'text-stone-400'} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-mono font-semibold text-stone-800">{instanciaAtual.name}</p>
                      <StatusBadge status={instanciaAtual.connectionStatus} />
                    </div>
                    {instanciaAtual.ownerJid && (
                      <p className="text-xs text-stone-500 mt-0.5">
                        {instanciaAtual.profileName ? `${instanciaAtual.profileName} · ` : ''}
                        {phoneFromJid(instanciaAtual.ownerJid)}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {instanciaAtual.connectionStatus !== 'open' && (
                    <>
                      <button className="btn-secondary text-xs" onClick={() => abrirQrCode(instanciaAtual.name)}>
                        <QrCode size={13} /> Conectar via QR Code
                      </button>
                      <button className="btn-secondary text-xs" onClick={() => { setModal({ tipo: 'pairing', nome: instanciaAtual.name, phoneNumber: '' }); setMsgWa(''); }}>
                        <Hash size={13} /> Conectar via Código
                      </button>
                    </>
                  )}
                  {instanciaAtual.connectionStatus === 'open' && (
                    <button className="btn-secondary text-xs text-amber-700"
                      disabled={acaoInst === instanciaAtual.name + '-desconectar'}
                      onClick={() => desconectar(instanciaAtual.name)}>
                      <WifiOff size={13} /> Desconectar
                    </button>
                  )}
                  <button className="btn-secondary text-xs text-red-600 ml-auto"
                    disabled={acaoInst === instanciaAtual.name + '-deletar'}
                    onClick={() => deletarInstancia(instanciaAtual.name)}>
                    <Trash2 size={13} /> Excluir instância
                  </button>
                </div>
              </div>
            ) : (
              <div className="py-4 text-sm text-stone-400 animate-pulse">Verificando status...</div>
            )}
          </div>
        </div>
      )}

      {/* === ABA FINANCEIRO === */}
      {aba === 'Financeiro' && (
        <div className="space-y-6">
          <div className="grid grid-cols-3 gap-4">
            {data.historico_meses.map((h, i) => (
              <div key={i} className="card p-4">
                <div className="text-xs text-gray-500">{h.referencia_mes}</div>
                <div className="text-lg font-bold mt-1">{formatBRL(h.total_bruto ?? 0)}</div>
                <div className="text-xs text-primary-600">Taxa: {formatBRL(h.total_taxa ?? 0)}</div>
                <div className="text-xs text-gray-400">{h.pagos} pago(s) · {h.pendentes} pendente(s)</div>
              </div>
            ))}
          </div>
          <div className="card overflow-hidden">
            <div className="px-5 py-4 border-b font-semibold text-gray-700">Repasses</div>
            <table className="w-full text-sm">
              <thead className="bg-gray-50">
                <tr className="text-left text-gray-500">
                  <th className="px-4 py-2">Período</th>
                  <th className="px-4 py-2 text-right">Bruto</th>
                  <th className="px-4 py-2 text-right">Taxa</th>
                  <th className="px-4 py-2 text-right">Líquido</th>
                  <th className="px-4 py-2 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {data.repasses.map((r, i) => (
                  <tr key={i}>
                    <td className="px-4 py-2">{r.periodo_inicio} → {r.periodo_fim}</td>
                    <td className="px-4 py-2 text-right">{formatBRL(r.total_bruto)}</td>
                    <td className="px-4 py-2 text-right text-primary-700">{formatBRL(r.total_taxa)}</td>
                    <td className="px-4 py-2 text-right">{formatBRL(r.total_liquido)}</td>
                    <td className="px-4 py-2 text-center">
                      {r.status === 'pago'
                        ? <span className="badge-green">Pago</span>
                        : <span className="badge-yellow">Pendente</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* === ABA SECRETARIAS === */}
      {aba === 'Secretarias' && (
        <div className="space-y-6 max-w-xl">
          <div className="card p-6 space-y-4">
            <h3 className="font-semibold text-gray-700">Nova Secretaria / Acesso</h3>
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="label">Nome</label>
                <input className="input" value={novaSecr.nome} onChange={e => setNovaSecr(p => ({...p, nome: e.target.value}))} placeholder="Nome completo" />
              </div>
              <div>
                <label className="label">E-mail</label>
                <input className="input" type="email" value={novaSecr.email} onChange={e => setNovaSecr(p => ({...p, email: e.target.value}))} placeholder="secretaria@paroquia.com" />
              </div>
              <div>
                <label className="label">Senha</label>
                <input className="input" type="password" value={novaSecr.senha} onChange={e => setNovaSecr(p => ({...p, senha: e.target.value}))} placeholder="Mín. 6 caracteres" />
              </div>
            </div>
            <button className="btn-primary" onClick={criarSecretaria} disabled={criandoSecr}>
              {criandoSecr ? 'Criando...' : '+ Criar acesso'}
            </button>
          </div>
          <div className="card overflow-hidden">
            <div className="px-5 py-4 border-b font-semibold text-gray-700">Acessos cadastrados</div>
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b">
                <tr className="text-left text-gray-500">
                  <th className="px-4 py-2">Nome</th>
                  <th className="px-4 py-2">E-mail</th>
                  <th className="px-4 py-2 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {secretarias.map(s => (
                  <tr key={s.id}>
                    <td className="px-4 py-2 font-medium">{s.nome}</td>
                    <td className="px-4 py-2 text-gray-500">{s.email}</td>
                    <td className="px-4 py-2 text-center">
                      {s.ativo ? <span className="badge-green">Ativo</span> : <span className="badge-gray">Inativo</span>}
                    </td>
                  </tr>
                ))}
                {secretarias.length === 0 && (
                  <tr><td colSpan={3} className="px-4 py-6 text-center text-gray-400">Nenhum acesso criado</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── Modal QR Code ── */}
      {modal?.tipo === 'qrcode' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-white rounded-2xl shadow-2xl p-6 w-96 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-stone-800">QR Code — {modal.nome}</h2>
              <button onClick={() => setModal(null)}><X size={18} className="text-stone-400" /></button>
            </div>
            {modal.base64
              ? <img src={modal.base64} alt="QR Code" className="w-64 h-64 mx-auto border rounded-lg" />
              : <div className="w-64 h-64 mx-auto flex items-center justify-center bg-stone-50 rounded-lg animate-pulse">
                  <p className="text-stone-400 text-sm">Carregando...</p>
                </div>
            }
            <p className="text-xs text-stone-400 text-center">
              WhatsApp → Dispositivos conectados → Conectar dispositivo
            </p>
            <button className="btn-secondary w-full text-sm" onClick={() => abrirQrCode(modal.nome)}>
              <RefreshCw size={13} /> Atualizar QR
            </button>
          </div>
        </div>
      )}

      {/* ── Modal Pairing ── */}
      {modal?.tipo === 'pairing' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-white rounded-2xl shadow-2xl p-6 w-96 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-stone-800">Pairing Code — {modal.nome}</h2>
              <button onClick={() => setModal(null)}><X size={18} className="text-stone-400" /></button>
            </div>
            {!modal.pairingCode ? (
              <>
                <div>
                  <label className="label">Número WhatsApp (com DDD)</label>
                  <input className="input" placeholder="77999999999"
                    value={modal.phoneNumber}
                    onChange={e => setModal(m => m?.tipo === 'pairing' ? { ...m, phoneNumber: e.target.value } : m)} />
                </div>
                <button className="btn-primary w-full" onClick={() => buscarPairing(modal.nome, modal.phoneNumber)}>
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
                  No WhatsApp: Dispositivos conectados → Conectar com número → insira o código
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
              <p className="text-xs text-stone-400 mt-1">Apenas letras, números e hífens. Será atribuída automaticamente a esta paróquia.</p>
            </div>
            <button className="btn-primary w-full" disabled={criandoInst || !nomeNova.trim()} onClick={criarInstancia}>
              {criandoInst ? 'Criando...' : 'Criar e atribuir'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
