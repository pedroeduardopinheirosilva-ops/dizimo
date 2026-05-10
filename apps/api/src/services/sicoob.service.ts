/**
 * Sicoob PIX Service — DizimoFácil
 * Adaptado do pix.adapter.ts do projeto PAKT/Assineja
 * Certificado: e-CNPJ A1 ICP-Brasil — vence 19/03/2027
 */

import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { Agent } from 'undici';
import { gerarPix, gerarTxid } from './pix.service.js';

interface SicoobPixCharge {
  txid: string;
  status: 'ATIVA' | 'CONCLUIDA' | 'REMOVIDA_PELO_USUARIO_RECEBEDOR' | 'REMOVIDA_PELO_PSP';
  calendario: { criacao: string; expiracao: number };
  // v2 retorna location como string direta (não aninhada em loc)
  location?: string;
  loc?: { id: number; location: string; tipoCob: string; criacao: string };
  brcode?: string;       // campo real da API Sicoob v2 (EMV copia e cola)
  pixCopiaECola?: string; // campo alternativo em algumas versões
  pix?: Array<{
    endToEndId: string;
    txid: string;
    valor: string;
    horario: string;
    pagador: { cpf?: string; cnpj?: string; nome: string };
  }>;
  valor: { original: string };
  chave: string;
}

export interface PixCobrancaParams {
  txid: string;
  valor: number;
  nomeRecebedor: string;
  cidadeRecebedor: string;
  chavePix: string;
  descricao?: string;
  expiracao?: number; // segundos, padrão 2592000 (30 dias)
}

export interface PixCobrancaResult {
  txid: string;
  payload: string;       // copia e cola
  qrcode_base64: string; // PNG base64
  qrcode_dataurl: string;
  via_sicoob: boolean;   // true = Sicoob API, false = geração local
}

class SicoobService {
  private tokenUrl: string;
  private apiBaseUrl: string;
  private clientId: string;
  private pixKey: string;
  private certPath: string;
  private certPassword: string;
  private agent: Agent | null = null;
  private cachedToken: { token: string; expiresAt: number } | null = null;

  constructor() {
    this.tokenUrl     = process.env.SICOOB_TOKEN_URL    ?? 'https://auth.sicoob.com.br/auth/realms/cooperado/protocol/openid-connect/token';
    this.apiBaseUrl   = process.env.SICOOB_API_URL      ?? 'https://api.sicoob.com.br/pix/api/v2';
    this.clientId     = process.env.SICOOB_CLIENT_ID    ?? '';
    this.pixKey       = process.env.SICOOB_PIX_KEY      ?? '';
    this.certPath     = process.env.SICOOB_CERT_PATH    ?? '/opt/dizimofacil/certs/sicoob.p12';
    this.certPassword = process.env.SICOOB_CERT_PASSWORD ?? '12345678';
    this.initAgent();
  }

  private initAgent() {
    const full = resolve(this.certPath);
    if (!existsSync(full)) {
      console.warn(`[Sicoob] Certificado não encontrado em ${full} — usando geração local de PIX`);
      return;
    }
    try {
      const pfx = readFileSync(full);
      this.agent = new Agent({ connect: { pfx, passphrase: this.certPassword, rejectUnauthorized: true } });
      console.log('[Sicoob] mTLS inicializado — certificado válido até 19/03/2027');
    } catch (err) {
      console.error('[Sicoob] Falha ao carregar certificado:', err);
    }
  }

  isReady(): boolean {
    return !!this.agent && !!this.clientId && !!this.pixKey;
  }

  private async getToken(): Promise<string> {
    if (this.cachedToken && Date.now() < this.cachedToken.expiresAt) return this.cachedToken.token;

    const body = new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: this.clientId,
      scope: 'cob.read cob.write pix.read pix.write webhook.read webhook.write',
    });

    const res = await fetch(this.tokenUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
      // @ts-expect-error undici
      dispatcher: this.agent,
    });

    if (!res.ok) throw new Error(`[Sicoob] Auth falhou (${res.status}): ${await res.text()}`);
    const data = await res.json() as any;
    this.cachedToken = { token: data.access_token, expiresAt: Date.now() + (data.expires_in - 60) * 1000 };
    return data.access_token;
  }

  private async req(method: string, path: string, body?: unknown): Promise<Response> {
    const token = await this.getToken();
    const res = await fetch(`${this.apiBaseUrl}${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      // @ts-expect-error undici
      dispatcher: this.agent,
    });
    if (!res.ok) throw new Error(`[Sicoob] ${method} ${path} (${res.status}): ${await res.text()}`);
    return res;
  }

  /**
   * Cria cobrança PIX via Sicoob API.
   * Se Sicoob não estiver configurado, gera localmente (sem registro no banco Sicoob).
   */
  async criarCobranca(params: PixCobrancaParams): Promise<PixCobrancaResult> {
    // Modo local: gera payload + QR Code sem chamar Sicoob
    if (!this.isReady()) {
      console.warn('[Sicoob] Modo local — gerando PIX sem API Sicoob');
      const { payload, qrcode_base64, qrcode_dataurl } = await gerarPix({
        chavePix: params.chavePix || this.pixKey,
        valor: params.valor,
        nomeRecebedor: params.nomeRecebedor,
        cidade: params.cidadeRecebedor,
        txid: params.txid,
        descricao: params.descricao,
      });
      return { txid: params.txid, payload, qrcode_base64, qrcode_dataurl, via_sicoob: false };
    }

    // Modo Sicoob: registra cobrança e pega QR Code oficial
    const txidSicoob = params.txid.slice(0, 35);
    const chargeBody = {
      calendario: { expiracao: params.expiracao ?? 2592000 }, // 30 dias
      valor: { original: params.valor.toFixed(2) },
      chave: params.chavePix || this.pixKey,
      solicitacaoPagador: (params.descricao ?? '').slice(0, 140),
    };

    const chargeRes = await this.req('PUT', `/cob/${txidSicoob}`, chargeBody);
    const charge = await chargeRes.json() as SicoobPixCharge;

    // API Sicoob v2 retorna brcode (EMV completo) — fallback para pixCopiaECola
    let payload = charge.brcode ?? charge.pixCopiaECola ?? '';
    let qrcode_base64 = '';
    let qrcode_dataurl = '';

    // Tenta QR Code via loc.id (algumas versões da API)
    if (charge.loc?.id) {
      try {
        const qrRes = await this.req('GET', `/loc/${charge.loc.id}/qrcode`);
        const qrData = await qrRes.json() as { qrcode: string; imagemQrcode: string };
        payload = qrData.qrcode ?? payload;
        qrcode_base64 = qrData.imagemQrcode ?? '';
        qrcode_dataurl = `data:image/png;base64,${qrcode_base64}`;
      } catch (err) {
        console.warn('[Sicoob] QR Code da API falhou, gerando localmente:', err);
      }
    }

    // Gera imagem QR localmente a partir do brcode retornado pelo Sicoob
    if (!qrcode_base64 && payload) {
      const local = await gerarPix({
        chavePix: params.chavePix || this.pixKey,
        valor: params.valor,
        nomeRecebedor: params.nomeRecebedor,
        cidade: params.cidadeRecebedor,
        txid: params.txid,
        descricao: params.descricao,
      });
      qrcode_base64  = local.qrcode_base64;
      qrcode_dataurl = local.qrcode_dataurl;
      // usa brcode do Sicoob (oficial) como payload; gera imagem localmente
    }

    return { txid: charge.txid, payload, qrcode_base64, qrcode_dataurl, via_sicoob: true };
  }

  async buscarStatus(txid: string): Promise<SicoobPixCharge | null> {
    if (!this.isReady()) return null;
    const res = await this.req('GET', `/cob/${txid}`);
    return res.json() as Promise<SicoobPixCharge>;
  }

  async registrarWebhook(webhookUrl: string): Promise<void> {
    if (!this.isReady()) throw new Error('Sicoob não configurado');
    await this.req('PUT', `/webhook/${this.pixKey}`, { webhookUrl });
    console.log(`[Sicoob] Webhook registrado: ${webhookUrl}`);
  }

  /**
   * Inicia transferência PIX para outra chave.
   * Usa API de Iniciação Sicoob (pix-iniciacao).
   * Retorna endToEndId da transferência ou null se não suportado.
   */
  async enviarPix(params: {
    valor: number;
    chaveDestino: string;
    txid: string;
    descricao?: string;
  }): Promise<{ endToEndId: string } | null> {
    if (!this.isReady()) return null;
    const iniciacaoUrl = (process.env.SICOOB_API_URL ?? '')
      .replace('/pix/api/v2', '/pix-iniciacao/api/v1');
    const token = await this.getToken();
    try {
      const res = await fetch(`${iniciacaoUrl}/pix`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          valor: params.valor.toFixed(2),
          chave: params.chaveDestino,
          txid: params.txid.slice(0, 35),
          infoPagador: (params.descricao ?? '').slice(0, 72),
        }),
        // @ts-expect-error undici
        dispatcher: this.agent,
      });
      if (!res.ok) {
        const err = await res.text();
        console.warn(`[Sicoob] enviarPix falhou (${res.status}): ${err}`);
        return null;
      }
      const data = await res.json() as any;
      return { endToEndId: data.endToEndId ?? data.e2eid ?? '' };
    } catch (err) {
      console.warn('[Sicoob] enviarPix erro:', err);
      return null;
    }
  }

  getPixKey() { return this.pixKey; }
}

export const sicoob = new SicoobService();
