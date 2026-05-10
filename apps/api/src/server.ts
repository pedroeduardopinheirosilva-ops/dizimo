import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';

import { adminLoginRoutes } from './routes/auth/adminLogin';
import { paroquiaLoginRoutes } from './routes/auth/paroquiaLogin';
import { adminDashboardRoutes } from './routes/admin/dashboard';
import { adminParoquiasRoutes } from './routes/admin/paroquias';
import { adminRepassesRoutes } from './routes/admin/repasses';
import { adminConfiguracoesRoutes } from './routes/admin/configuracoes';
import { paroquiaFieisRoutes } from './routes/paroquia/fieis';
import { paroquiaRelatoriosRoutes } from './routes/paroquia/relatorios';
import { paroquiaConfiguracoesRoutes } from './routes/paroquia/configuracoes';
import { paroquiaCobrancasRoutes } from './routes/paroquia/cobrancas';
import { paroquiaDisparosRoutes } from './routes/paroquia/disparos';
import { adminCertificadoRoutes } from './routes/admin/certificado';
import { adminInstanciasRoutes } from './routes/admin/instancias';
import { sicoobWebhookRoutes } from './routes/webhooks/sicoob';
import { whatsappWebhookRoutes } from './routes/webhooks/whatsapp';
import { iniciarCron } from './jobs/cron';

async function bootstrap() {
  const app = Fastify({ logger: true });

  await app.register(cors, {
    origin: process.env.WEB_URL ?? 'http://localhost:3300',
    credentials: true,
  });

  await app.register(cookie);

  await app.register(jwt, {
    secret: process.env.JWT_SECRET ?? 'troque-este-secret-em-producao',
    cookie: { cookieName: 'dizimo_token', signed: false },
  });

  // Rotas públicas (auth)
  await app.register(adminLoginRoutes);
  await app.register(paroquiaLoginRoutes);

  // Rotas admin (plataforma)
  await app.register(adminDashboardRoutes);
  await app.register(adminParoquiasRoutes);
  await app.register(adminRepassesRoutes);
  await app.register(adminConfiguracoesRoutes);

  // Rotas paróquia (secretaria)
  await app.register(paroquiaFieisRoutes);
  await app.register(paroquiaRelatoriosRoutes);
  await app.register(paroquiaConfiguracoesRoutes);
  await app.register(paroquiaCobrancasRoutes);
  await app.register(paroquiaDisparosRoutes);

  // Upload de certificado Sicoob
  await app.register(adminCertificadoRoutes);
  await app.register(adminInstanciasRoutes);

  // Webhooks externos (sem auth JWT)
  await app.register(sicoobWebhookRoutes);
  await app.register(whatsappWebhookRoutes);

  app.get('/health', async () => ({ status: 'ok', ts: new Date() }));

  // Inicia cron mensal
  iniciarCron();

  const PORT = Number(process.env.PORT ?? 3301);
  await app.listen({ port: PORT, host: '0.0.0.0' });
  console.log(`API rodando na porta ${PORT}`);
}

bootstrap().catch(err => {
  console.error(err);
  process.exit(1);
});
