import nodemailer from 'nodemailer';

const transporter = nodemailer.createTransport({
  host:   process.env.SMTP_HOST   ?? 'smtp.gmail.com',
  port:   Number(process.env.SMTP_PORT ?? 587),
  secure: process.env.SMTP_SECURE === 'true',
  auth: {
    user: process.env.SMTP_USER ?? '',
    pass: process.env.SMTP_PASS ?? '',
  },
});

export interface EmailParams {
  para: string;
  assunto: string;
  corpo_html: string;
  qrcode_base64?: string; // PNG base64 — embutido no e-mail
  nome_qrcode?: string;
}

export async function enviarEmail(p: EmailParams) {
  const attachments = p.qrcode_base64
    ? [{
        filename:    p.nome_qrcode ?? 'qrcode-pix.png',
        content:     Buffer.from(p.qrcode_base64, 'base64'),
        contentType: 'image/png',
        cid:         'qrcode@dizimofacil', // referenciado no HTML como cid:qrcode@dizimofacil
      }]
    : [];

  // Adiciona QR Code embutido no corpo se fornecido
  const corpo = p.qrcode_base64
    ? p.corpo_html + `<br/><img src="cid:qrcode@dizimofacil" alt="QR Code PIX" style="width:200px;height:200px"/>`
    : p.corpo_html;

  await transporter.sendMail({
    from:        `"DizimoFácil" <${process.env.SMTP_USER}>`,
    to:          p.para,
    subject:     p.assunto,
    html:        corpo,
    attachments,
  });
}
