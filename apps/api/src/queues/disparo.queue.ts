import { Queue, Worker, Job } from 'bullmq';
import { Redis } from 'ioredis';
import { db } from '../db/client';
import { enviarTexto, enviarImagem } from '../services/whatsapp.service';
import { metaWhatsappReady, metaEnviarTexto, metaEnviarImagem } from '../services/whatsapp.meta.service';
import { render, buildVars } from '../services/template.service';

const connection = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379', {
  maxRetriesPerRequest: null,
});

export interface DisparoJob {
  cobranca_id: number;
  fiel_nome:   string;
  fiel_cpf:    string;
  telefone:    string;
  valor_bruto: number;
  dia_vencimento: number;
  referencia_mes: string;
  pix_payload:   string;
  pix_qrcode:    string;  // PNG base64
  paroquia_nome: string;
  paroquia_id:   number;
  padre_nome:    string;
  template_whatsapp:     string;
  template_aviso_pix:    string;
  template_aviso_qrcode: string;
  canais: ('whatsapp' | 'email')[];
}

// ── Fila com throttle: máx 50 mensagens / hora ──────────────────────────────
export const disparoQueue = new Queue<DisparoJob>('disparo-dizimo', {
  connection,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: 'exponential', delay: 60_000 },
    removeOnComplete: 200,
    removeOnFail: 100,
  },
});

const AVISO_PIX_PADRAO =
  '💳 Seu PIX copia e cola — Dízimo {mes}/{ano} está na próxima mensagem!\n' +
  '⚠️ Antes de confirmar, verifique se o nome *{paroquia}* aparece na tela do seu banco. Isso garante que seu dízimo chegará com segurança! ✅';

const AVISO_QR_PADRAO = '📷 Prefere escanear? Use o QR Code abaixo:';

// ── Worker: concurrency 1 = um envio por vez ─────────────────────────────────
const worker = new Worker<DisparoJob>(
  'disparo-dizimo',
  async (job: Job<DisparoJob>) => {
    const d = job.data;

    const vars = buildVars({
      nomeField:     d.fiel_nome,
      referenciaMes: d.referencia_mes,
      diaVencimento: d.dia_vencimento,
      paroquiaNome:  d.paroquia_nome,
      valorBruto:    d.valor_bruto,
      pixPayload:    d.pix_payload,
      padreNome:     d.padre_nome,
    });

    const erros: string[] = [];

    // ─ WhatsApp: 5 mensagens em sequência ────────────────────────────────────
    if (d.canais.includes('whatsapp') && d.telefone) {
      try {
        const msg1 = render(d.template_whatsapp, vars);
        const msg2 = render(d.template_aviso_pix || AVISO_PIX_PADRAO, vars);
        const msg4 = render(d.template_aviso_qrcode || AVISO_QR_PADRAO, vars);
        const legenda = `QR Code PIX — Dízimo ${vars.mes}/${vars.ano}`;

        const enviarT = metaWhatsappReady() ? metaEnviarTexto : enviarTexto;
        const enviarI = metaWhatsappReady() ? metaEnviarImagem : enviarImagem;

        // Msg 1 — cobrança principal
        await enviarT(d.telefone, msg1);
        await sleep(2000);

        // Msg 2 — aviso PIX copia e cola
        if (d.pix_payload) {
          await enviarT(d.telefone, msg2);
          await sleep(1500);

          // Msg 3 — código PIX isolado
          await enviarT(d.telefone, d.pix_payload);
          await sleep(2000);
        }

        // Msg 4 — aviso QR Code
        if (d.pix_qrcode) {
          await enviarT(d.telefone, msg4);
          await sleep(1500);

          // Msg 5 — imagem QR Code
          await enviarI(d.telefone, d.pix_qrcode, legenda);
        }

        await registrarEnvio(d.cobranca_id, 'whatsapp', 'enviado');
      } catch (err: any) {
        erros.push(`WhatsApp: ${err.message}`);
        await registrarEnvio(d.cobranca_id, 'whatsapp', 'falhou', err.message);
      }
    }

    if (erros.length) throw new Error(erros.join(' | '));
  },
  {
    connection,
    concurrency: 1,
    limiter: {
      max:      50,
      duration: 3_600_000,
    },
  }
);

worker.on('completed', job => {
  console.log(`[Disparo] ✓ ${job.data.fiel_nome} — ${job.data.referencia_mes}`);
});

worker.on('failed', (job, err) => {
  console.error(`[Disparo] ✗ ${job?.data?.fiel_nome}: ${err.message}`);
});

// ── Helpers ──────────────────────────────────────────────────────────────────
async function registrarEnvio(cobranca_id: number, canal: string, status: string, erro?: string) {
  await db.query(
    `INSERT INTO envios (cobranca_id, canal, status, erro) VALUES ($1,$2,$3,$4)`,
    [cobranca_id, canal, status, erro ?? null]
  );
}

function sleep(ms: number) { return new Promise(r => setTimeout(r, ms)); }

export { worker as disparoWorker };
