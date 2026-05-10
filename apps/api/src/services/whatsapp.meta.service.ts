/**
 * Meta WhatsApp Cloud API — DizimoFácil
 * Docs: https://developers.facebook.com/docs/whatsapp/cloud-api
 */

const BASE = 'https://graph.facebook.com/v19.0';

function getConfig() {
  return {
    token:         process.env.META_WA_TOKEN ?? '',
    phoneNumberId: process.env.META_WA_PHONE_NUMBER_ID ?? '',
  };
}

export function metaWhatsappReady(): boolean {
  const { token, phoneNumberId } = getConfig();
  return !!token && !!phoneNumberId;
}

/**
 * Formata número para E.164 (ex: 11999999999 → 5511999999999)
 */
function formatarTelefone(tel: string): string {
  const digits = tel.replace(/\D/g, '');
  if (digits.startsWith('55')) return digits;
  return `55${digits}`;
}

/**
 * Envia mensagem de texto via Meta Cloud API
 */
export async function metaEnviarTexto(telefone: string, texto: string): Promise<void> {
  const { token, phoneNumberId } = getConfig();

  const res = await fetch(`${BASE}/${phoneNumberId}/messages`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to: formatarTelefone(telefone),
      type: 'text',
      text: { body: texto },
    }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({})) as any;
    throw new Error(`Meta WA texto (${res.status}): ${err?.error?.message ?? res.statusText}`);
  }
}

/**
 * Faz upload de imagem PNG (base64) para os servidores Meta e retorna media_id
 */
async function uploadImagem(base64: string, token: string, phoneNumberId: string): Promise<string> {
  const buffer = Buffer.from(base64, 'base64');

  const form = new FormData();
  form.append('messaging_product', 'whatsapp');
  form.append('type', 'image/png');
  form.append('file', new Blob([buffer], { type: 'image/png' }), 'qrcode.png');

  const res = await fetch(`${BASE}/${phoneNumberId}/media`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({})) as any;
    throw new Error(`Meta WA upload (${res.status}): ${err?.error?.message ?? res.statusText}`);
  }

  const data = await res.json() as { id: string };
  return data.id;
}

/**
 * Envia QR Code como imagem via Meta Cloud API
 * Faz upload do PNG para Meta antes de enviar
 */
export async function metaEnviarImagem(
  telefone: string,
  base64: string,
  legenda: string,
): Promise<void> {
  const { token, phoneNumberId } = getConfig();

  const mediaId = await uploadImagem(base64, token, phoneNumberId);

  const res = await fetch(`${BASE}/${phoneNumberId}/messages`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to: formatarTelefone(telefone),
      type: 'image',
      image: { id: mediaId, caption: legenda },
    }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({})) as any;
    throw new Error(`Meta WA imagem (${res.status}): ${err?.error?.message ?? res.statusText}`);
  }
}
