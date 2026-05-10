import QRCode from 'qrcode';

interface PixParams {
  chavePix: string;        // chave PIX da paróquia
  valor: number;           // valor em reais
  nomeRecebedor: string;   // nome da paróquia (máx 25 chars)
  cidade: string;          // cidade da paróquia
  txid: string;            // identificador único (máx 25 chars, alfanumérico)
  descricao?: string;      // informação ao pagador (máx 72 chars)
}

/**
 * Gera o payload PIX EMV (padrão Banco Central) — o "Copia e Cola"
 * Implementação manual do EMV QR Code estático/dinâmico
 */
function buildPixPayload(params: PixParams): string {
  const { chavePix, valor, nomeRecebedor, cidade, txid, descricao } = params;

  // Sanitiza strings
  const nome   = nomeRecebedor.normalize('NFD').replace(/[\u0300-\u036f]/g, '').slice(0, 25).toUpperCase();
  const cid    = cidade.normalize('NFD').replace(/[\u0300-\u036f]/g, '').slice(0, 15).toUpperCase();
  const txidSan = txid.replace(/[^A-Za-z0-9]/g, '').slice(0, 25) || 'DIZIMOFACIL';
  const desc   = (descricao ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').slice(0, 72);

  function tlv(id: string, value: string): string {
    const len = String(value.length).padStart(2, '0');
    return `${id}${len}${value}`;
  }

  // GUI do arranjo PIX
  const guiPix = tlv('00', 'BR.GOV.BCB.PIX');
  // Chave PIX
  const chaveTlv = tlv('01', chavePix);
  // Descrição (opcional)
  const descTlv = desc ? tlv('02', desc) : '';

  const merchantAccountInfo = tlv('26', guiPix + chaveTlv + descTlv);
  const merchantCategoryCode = tlv('52', '0000');
  const transactionCurrency  = tlv('53', '986');
  const transactionAmount    = tlv('54', valor.toFixed(2));
  const countryCode          = tlv('58', 'BR');
  const merchantName         = tlv('59', nome);
  const merchantCity         = tlv('60', cid);
  const txidField            = tlv('05', txidSan);
  const additionalData       = tlv('62', txidField);

  // Monta payload sem CRC
  const payloadSemCrc =
    tlv('00', '01') +
    merchantAccountInfo +
    merchantCategoryCode +
    transactionCurrency +
    transactionAmount +
    countryCode +
    merchantName +
    merchantCity +
    additionalData +
    '6304'; // placeholder CRC

  // Calcula CRC-16/CCITT-FALSE
  const crc = crc16(payloadSemCrc);
  return payloadSemCrc + crc;
}

function crc16(payload: string): string {
  let crc = 0xFFFF;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) : (crc << 1);
    }
  }
  return ((crc & 0xFFFF).toString(16).toUpperCase().padStart(4, '0'));
}

export interface PixGerado {
  payload: string;      // copia e cola
  qrcode_base64: string; // PNG em base64 (sem prefixo data:image)
  qrcode_dataurl: string; // com prefixo — pronto para <img src="">
}

export async function gerarPix(params: PixParams): Promise<PixGerado> {
  const payload = buildPixPayload(params);

  // Gera QR Code como PNG base64
  const qrcode_dataurl = await QRCode.toDataURL(payload, {
    errorCorrectionLevel: 'M',
    margin: 2,
    scale: 8,
    color: { dark: '#000000', light: '#FFFFFF' },
  });

  const qrcode_base64 = qrcode_dataurl.replace('data:image/png;base64,', '');

  return { payload, qrcode_base64, qrcode_dataurl };
}

export function gerarTxid(fielId: number, mes: string): string {
  // Sicoob exige txid com 26-35 chars [a-zA-Z0-9]
  const mesFormatado = mes.replace('-', ''); // 6 chars: YYYYMM
  return `DZM${String(fielId).padStart(17, '0')}${mesFormatado}`; // 3+17+6 = 26 chars
}
