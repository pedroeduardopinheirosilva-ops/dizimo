import { FastifyRequest, FastifyReply } from 'fastify';

export interface AdminJWTPayload {
  sub: string;
  role: 'plataforma_admin';
  nome: string;
  iat: number;
  exp: number;
}

declare module 'fastify' {
  interface FastifyRequest {
    adminUser?: AdminJWTPayload;
  }
}

export async function requireAdmin(request: FastifyRequest, reply: FastifyReply) {
  try {
    const payload = await request.jwtVerify<AdminJWTPayload>();
    if (payload.role !== 'plataforma_admin') {
      return reply.status(403).send({ error: 'Acesso negado' });
    }
    request.adminUser = payload;
  } catch {
    return reply.status(401).send({ error: 'Não autenticado' });
  }
}
