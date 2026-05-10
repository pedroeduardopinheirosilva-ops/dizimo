import axios from 'axios';

const BASE  = process.env.EVOLUTION_URL      ?? 'http://localhost:8453';
const KEY   = process.env.EVOLUTION_API_KEY  ?? '';
const INST  = process.env.EVOLUTION_INSTANCE ?? 'paroquia-demo';

function headers() { return { apikey: KEY, 'Content-Type': 'application/json' }; }

function normalizar(tel: string): string {
  const n = tel.replace(/\D/g, '');
  return n.startsWith('55') ? n : `55${n}`;
}

/** Envia texto com código copia e cola */
export async function enviarTexto(telefone: string, texto: string, instancia = INST) {
  const res = await axios.post(
    `${BASE}/message/sendText/${instancia}`,
    { number: normalizar(telefone), text: texto },
    { headers: headers() }
  );
  return res.data;
}

/** Envia imagem (PNG base64) com legenda */
export async function enviarImagem(telefone: string, base64: string, legenda: string, instancia = INST) {
  const res = await axios.post(
    `${BASE}/message/sendMedia/${instancia}`,
    {
      number: normalizar(telefone),
      mediatype: 'image',
      mimetype: 'image/png',
      media: base64,
      caption: legenda,
    },
    { headers: headers() }
  );
  return res.data;
}
