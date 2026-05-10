import '@fastify/jwt';

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload:
      | { sub: string; role: 'plataforma_admin'; nome: string }
      | { sub: string; role: 'secretaria' | 'paroquia_admin'; paroquia_id: number; paroquia_nome: string };
    user: {
      sub: string;
      role: string;
      paroquia_id?: number;
    };
  }
}
