import { FastifyInstance } from 'fastify';
import axios from 'axios';
import { requireAdmin } from '../../middlewares/requireAdmin';
import { db } from '../../db/client';

async function evolutionCfg() {
  const { rows } = await db.query(
    `SELECT chave, valor FROM configuracoes_plataforma WHERE chave IN ('evolution_url','evolution_apikey')`
  );
  const m = Object.fromEntries(rows.map(r => [r.chave, r.valor]));
  return {
    url: m.evolution_url || process.env.EVOLUTION_URL || 'http://localhost:8084',
    key: m.evolution_apikey || process.env.EVOLUTION_API_KEY || '',
  };
}

function evoHeaders(key: string) {
  return { apikey: key, 'Content-Type': 'application/json' };
}

export async function adminInstanciasRoutes(app: FastifyInstance) {

  // Lista todas as instâncias
  app.get('/admin/instancias', { preHandler: requireAdmin }, async (req, reply) => {
    const { url, key } = await evolutionCfg();
    const res = await axios.get(`${url}/instance/fetchInstances`, { headers: evoHeaders(key) });
    return res.data;
  });

  // Cria nova instância
  app.post('/admin/instancias', { preHandler: requireAdmin }, async (req, reply) => {
    const { instanceName } = req.body as { instanceName: string };
    const { url, key } = await evolutionCfg();
    const res = await axios.post(
      `${url}/instance/create`,
      { instanceName, integration: 'WHATSAPP-BAILEYS', qrcode: true },
      { headers: evoHeaders(key) }
    );
    return res.data;
  });

  // Estado de conexão
  app.get('/admin/instancias/:nome/status', { preHandler: requireAdmin }, async (req, reply) => {
    const { nome } = req.params as { nome: string };
    const { url, key } = await evolutionCfg();
    const res = await axios.get(`${url}/instance/connectionState/${nome}`, { headers: evoHeaders(key) });
    return res.data;
  });

  // QR Code para conectar
  app.get('/admin/instancias/:nome/qrcode', { preHandler: requireAdmin }, async (req, reply) => {
    const { nome } = req.params as { nome: string };
    const { url, key } = await evolutionCfg();
    try {
      const res = await axios.get(`${url}/instance/connect/${nome}`, { headers: evoHeaders(key) });
      return res.data;
    } catch (err: any) {
      const status = err.response?.status ?? 500;
      return reply.status(status).send(err.response?.data ?? { error: err.message });
    }
  });

  // Pairing code (conectar por código de 8 dígitos)
  // Inicia a sessão (connect) automaticamente antes de pedir o código
  app.post('/admin/instancias/:nome/pairing', { preHandler: requireAdmin }, async (req, reply) => {
    const { nome } = req.params as { nome: string };
    const { phoneNumber } = req.body as { phoneNumber: string };
    const { url, key } = await evolutionCfg();
    try {
      // Verifica estado atual
      const stateRes = await axios.get(`${url}/instance/connectionState/${nome}`, { headers: evoHeaders(key) });
      const state = stateRes.data?.instance?.state ?? stateRes.data?.state;

      // Se ainda não está em connecting/open, inicia a conexão
      if (state !== 'connecting' && state !== 'open') {
        await axios.get(`${url}/instance/connect/${nome}`, { headers: evoHeaders(key) });
        // Pequena pausa para a sessão iniciar
        await new Promise(r => setTimeout(r, 1500));
      }

      const res = await axios.post(
        `${url}/instance/pairingCode/${nome}`,
        { phoneNumber },
        { headers: evoHeaders(key) }
      );
      return res.data;
    } catch (err: any) {
      const status = err.response?.status ?? 500;
      return reply.status(status).send(err.response?.data ?? { error: err.message });
    }
  });

  // Desconectar (logout)
  app.post('/admin/instancias/:nome/desconectar', { preHandler: requireAdmin }, async (req, reply) => {
    const { nome } = req.params as { nome: string };
    const { url, key } = await evolutionCfg();
    try {
      const res = await axios.delete(`${url}/instance/logout/${nome}`, { headers: evoHeaders(key) });
      return res.data;
    } catch (err: any) {
      const status = err.response?.status ?? 500;
      return reply.status(status).send(err.response?.data ?? { error: err.message });
    }
  });

  // Deletar instância
  app.delete('/admin/instancias/:nome', { preHandler: requireAdmin }, async (req, reply) => {
    const { nome } = req.params as { nome: string };
    const { url, key } = await evolutionCfg();
    try {
      const res = await axios.delete(`${url}/instance/delete/${nome}`, { headers: evoHeaders(key) });
      return res.data;
    } catch (err: any) {
      const status = err.response?.status ?? 500;
      return reply.status(status).send(err.response?.data ?? { error: err.message });
    }
  });
}
