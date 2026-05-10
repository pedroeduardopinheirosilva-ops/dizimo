import { FastifyRequest, FastifyReply } from 'fastify';

export interface SecretariaJWTPayload {
  sub: string;
  role: 'secretaria' | 'paroquia_admin';
  paroquia_id: number;
  paroquia_nome: string;
  iat: number;
  exp: number;
}

declare module 'fastify' {
  interface FastifyRequest {
    secretariaUser?: SecretariaJWTPayload;
    paroquiaId?: number;
  }
}

export async function requireSecretary(request: FastifyRequest, reply: FastifyReply) {
  try {
    const payload = await request.jwtVerify<SecretariaJWTPayload>();
    if (payload.role !== 'secretaria' && payload.role !== 'paroquia_admin') {
      return reply.status(403).send({ error: 'Acesso negado' });
    }
    // Injeta paroquia_id em todas as rotas — scoping de tenant automático
    request.secretariaUser = payload;
    request.paroquiaId = payload.paroquia_id;
  } catch {
    return reply.status(401).send({ error: 'Não autenticado' });
  }
}
