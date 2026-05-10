'use client';
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { get, post, formatBRL, cpfCompleto } from '../../../../lib/api';

interface CobrancaAtual {
  txid: string;
  payload: string;
  qrcode_dataurl: string;
  status: string;
  valor: number;
  valor_taxa: number;
  valor_liquido: number;
  taxa_pct: number;
  ja_existia?: boolean;
  via_sicoob?: boolean;
}

export default function FielDetalhe() {
  const { id } = useParams<{ id: string }>();
  const [data, setData]           = useState<any>(null);
  const [cobranca, setCobranca]   = useState<CobrancaAtual | null>(null);
  const [gerando, setGerando]     = useState(false);
  const [erro, setErro]           = useState('');
  const mesAtual = new Date().toISOString().slice(0, 7);

  useEffect(() => {
    get<any>(`/paroquia/fieis/${id}`).then(setData);
    // Tenta buscar cobrança do mês
    get<any>(`/paroquia/cobrancas/${id}/${mesAtual}`)
      .then(c => setCobranca({ ...c, qrcode_dataurl: c.qrcode_dataurl }))
      .catch(() => {});
  }, [id]);

  async function gerarCobranca() {
    setGerando(true);
    setErro('');
    try {
      const res = await post<CobrancaAtual>('/paroquia/cobrancas/gerar', {
        fiel_id: Number(id),
        referencia_mes: mesAtual,
      });
      setCobranca(res);
    } catch (e: any) {
      setErro(e.message);
    } finally {
      setGerando(false);
    }
  }

  function copiarPix() {
    if (cobranca?.payload) {
      navigator.clipboard.writeText(cobranca.payload);
      alert('Código PIX copiado!');
    }
  }

  if (!data) return <div className="text-gray-400 animate-pulse">Carregando...</div>;

  const { fiel, historico } = data;

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="flex items-center gap-3">
        <button onClick={() => history.back()} className="text-gray-400 hover:text-gray-600 text-xl">←</button>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{fiel.nome}</h1>
          <p className="text-sm text-gray-500">CPF: {cpfCompleto(fiel.cpf)}</p>
        </div>
        <div className="ml-auto text-right">
          <div className="text-xl font-bold text-primary-700">{formatBRL(fiel.valor_dizimo)}/mês</div>
          <div className="text-xs text-gray-400">Venc. dia {fiel.dia_vencimento}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* QR Code do Mês */}
        <div className="card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-gray-700">
              Dízimo {mesAtual.split('-').reverse().join('/')}
            </h2>
            {cobranca && (
              <span className={cobranca.status === 'pago' ? 'badge-green' : 'badge-yellow'}>
                {cobranca.status === 'pago' ? 'Pago' : 'Pendente'}
              </span>
            )}
          </div>

          {cobranca ? (
            <div className="space-y-3">
              {/* QR Code */}
              {cobranca.qrcode_dataurl ? (
                <div className="flex flex-col items-center gap-2">
                  <img
                    src={cobranca.qrcode_dataurl}
                    alt="QR Code PIX"
                    className="w-48 h-48 border rounded-lg"
                  />
                  <p className="text-xs text-gray-400">
                    Válido 30 dias · {cobranca.via_sicoob ? 'Via Sicoob' : 'Gerado localmente'}
                  </p>
                </div>
              ) : (
                <div className="w-48 h-48 bg-gray-100 rounded-lg flex items-center justify-center text-gray-400 text-sm">
                  QR Code indisponível
                </div>
              )}

              {/* Valores */}
              <div className="bg-gray-50 rounded-lg p-3 text-sm space-y-1">
                <div className="flex justify-between">
                  <span className="text-gray-500">Valor dízimo</span>
                  <span className="font-medium">{formatBRL(cobranca.valor)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Taxa plataforma ({cobranca.taxa_pct}%)</span>
                  <span className="text-primary-700">− {formatBRL(cobranca.valor_taxa)}</span>
                </div>
                <div className="flex justify-between border-t pt-1 font-semibold">
                  <span>Líquido paróquia</span>
                  <span className="text-green-700">{formatBRL(cobranca.valor_liquido)}</span>
                </div>
              </div>

              {/* Copia e cola */}
              <div>
                <p className="text-xs text-gray-500 mb-1">PIX Copia e Cola:</p>
                <div className="bg-gray-100 rounded p-2 text-xs font-mono break-all text-gray-700 max-h-20 overflow-y-auto">
                  {cobranca.payload}
                </div>
                <button onClick={copiarPix} className="btn-secondary mt-2 w-full justify-center text-xs">
                  📋 Copiar código PIX
                </button>
              </div>

              {cobranca.status !== 'pago' && (
                <button onClick={gerarCobranca} className="btn-secondary w-full justify-center text-xs" disabled={gerando}>
                  🔄 Regenerar QR Code
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-gray-500">Nenhuma cobrança gerada para este mês.</p>
              {erro && <p className="text-red-600 text-sm">{erro}</p>}
              <button onClick={gerarCobranca} className="btn-primary w-full justify-center" disabled={gerando}>
                {gerando ? 'Gerando...' : '⚡ Gerar QR Code PIX'}
              </button>
            </div>
          )}
        </div>

        {/* Info do fiel */}
        <div className="space-y-4">
          <div className="card p-4 space-y-2 text-sm">
            <h3 className="font-semibold text-gray-700 mb-2">Dados de contato</h3>
            <div className="flex gap-2">
              <span className="text-gray-400 w-20">WhatsApp</span>
              <span>{fiel.telefone ?? '—'}</span>
            </div>
            <div className="flex gap-2">
              <span className="text-gray-400 w-20">E-mail</span>
              <span>{fiel.email ?? '—'}</span>
            </div>
            <div className="flex gap-2">
              <span className="text-gray-400 w-20">CPF</span>
              <span className="font-mono">{cpfCompleto(fiel.cpf)}</span>
            </div>
          </div>

          {/* Histórico */}
          <div className="card p-4">
            <h3 className="font-semibold text-gray-700 mb-3">Histórico de pagamentos</h3>
            <table className="w-full text-sm">
              <thead><tr className="text-left text-gray-500 border-b text-xs">
                <th className="pb-2">Mês</th>
                <th className="pb-2 text-right">Valor</th>
                <th className="pb-2 text-center">Status</th>
              </tr></thead>
              <tbody>
                {historico.map((h: any, i: number) => (
                  <tr key={i} className="border-b last:border-0">
                    <td className="py-1.5">{h.referencia_mes}</td>
                    <td className="py-1.5 text-right">{formatBRL(h.valor_bruto)}</td>
                    <td className="py-1.5 text-center">
                      {h.status === 'pago'
                        ? <span className="badge-green">✓</span>
                        : <span className="badge-yellow">—</span>}
                    </td>
                  </tr>
                ))}
                {historico.length === 0 && (
                  <tr><td colSpan={3} className="py-4 text-center text-gray-400 text-xs">Sem histórico</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
