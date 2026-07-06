import 'dotenv/config';
import express from 'express';
import { randomUUID } from 'node:crypto';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { z } from 'zod';

import {
  getAdAccounts,
  getCampaigns,
  getAdSets,
  getAds,
  getInsights,
  pauseObject,
  activateObject,
  setBudget,
} from './campaigns.js';
import {
  createCampaign,
  createAdSet,
  createAdCreative,
  uploadImageFromUrl,
  createAd,
} from './create.js';

// ─── AUTH ────────────────────────────────────────────────────────────────
// Secreto que protege tu servidor. Claude.ai lo enviará en el header
// Authorization: Bearer <MCP_AUTH_TOKEN>. Configúralo en el hosting.
const AUTH_TOKEN = process.env.MCP_AUTH_TOKEN;

function isAuthorized(req) {
  if (!AUTH_TOKEN) return true; // sin token configurado = abierto (solo para pruebas locales)
  const header = req.headers['authorization'] || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : header;
  return token === AUTH_TOKEN;
}

// ─── HELPER: respuesta MCP como texto JSON ─────────────────────────────────
function json(data) {
  return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
}

// ─── CONSTRUYE EL SERVIDOR MCP CON SUS HERRAMIENTAS ────────────────────────
function buildServer() {
  const server = new McpServer({
    name: 'meta-ads-manager',
    version: '1.0.0',
  });

  server.tool(
    'ping',
    'Herramienta de diagnóstico: responde sin llamar a Meta.',
    {},
    async () => json({ ok: true, time: new Date().toISOString() }),
  );

  server.tool(
    'list_ad_accounts',
    'Lista todas las cuentas publicitarias de Meta a las que tienes acceso.',
    {},
    async () => json(await getAdAccounts()),
  );

  server.tool(
    'list_campaigns',
    'Lista las campañas de una cuenta publicitaria.',
    { account_id: z.string().describe('ID de la cuenta, con o sin "act_" (ej: 123456 o act_123456)') },
    async ({ account_id }) => json(await getCampaigns(account_id)),
  );

  server.tool(
    'list_ad_sets',
    'Lista los conjuntos de anuncios (ad sets) de una cuenta.',
    { account_id: z.string() },
    async ({ account_id }) => json(await getAdSets(account_id)),
  );

  server.tool(
    'list_ads',
    'Lista los anuncios de una cuenta.',
    { account_id: z.string() },
    async ({ account_id }) => json(await getAds(account_id)),
  );

  server.tool(
    'get_insights',
    'Obtiene métricas de rendimiento (impresiones, clics, gasto, CPM, CTR, conversiones).',
    {
      account_id: z.string(),
      level: z.enum(['account', 'campaign', 'adset', 'ad']).optional().describe('Nivel de agregación'),
      date_preset: z.string().optional().describe('Rango, ej: last_7d, last_30d, this_month'),
      breakdown: z.string().optional().describe('Desglose, ej: country, age, gender'),
    },
    async ({ account_id, level, date_preset, breakdown }) =>
      json(await getInsights(account_id, { level, datePreset: date_preset, breakdown })),
  );

  server.tool(
    'pause_object',
    'Pausa una campaña, ad set o anuncio por su ID.',
    { object_id: z.string() },
    async ({ object_id }) => json(await pauseObject(object_id)),
  );

  server.tool(
    'activate_object',
    'Activa una campaña, ad set o anuncio por su ID.',
    { object_id: z.string() },
    async ({ object_id }) => json(await activateObject(object_id)),
  );

  server.tool(
    'set_budget',
    'Cambia el presupuesto de una campaña o ad set. El importe va en centavos (1000 = $10.00).',
    {
      object_id: z.string(),
      amount_cents: z.number().int(),
      type: z.enum(['daily', 'lifetime']).optional(),
    },
    async ({ object_id, amount_cents, type }) =>
      json(await setBudget(object_id, amount_cents, type || 'daily')),
  );

  server.tool(
    'create_campaign',
    'Crea una nueva campaña (por defecto en estado PAUSED).',
    {
      account_id: z.string(),
      name: z.string(),
      objective: z.string().optional().describe('ej: OUTCOME_TRAFFIC, OUTCOME_LEADS, OUTCOME_SALES'),
      status: z.enum(['PAUSED', 'ACTIVE']).optional(),
    },
    async ({ account_id, name, objective, status }) =>
      json(await createCampaign(account_id, { name, objective, status })),
  );

  return server;
}

// ─── EXPRESS + STREAMABLE HTTP ─────────────────────────────────────────────
const app = express();
app.use(express.json());

// Health check (útil para el hosting)
app.get('/', (_req, res) => res.json({ ok: true, service: 'meta-ads-mcp' }));

// Endpoint MCP en modo STATELESS (sin sesiones, respuestas JSON directas).
// Esto evita las respuestas SSE de larga duración que el proxy de Render
// (y otros hosts) cortan con 502. Cada request es autocontenido y compatible
// con Claude.ai.
app.post('/mcp', async (req, res) => {
  if (!isAuthorized(req)) {
    return res.status(401).json({ error: 'unauthorized' });
  }
  try {
    const server = buildServer();
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined, // stateless: sin manejo de sesión
      enableJsonResponse: true,      // devuelve JSON en vez de stream SSE
    });
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
    // Limpieza SOLO después de que la respuesta terminó de escribirse.
    res.on('finish', () => {
      transport.close();
      server.close();
    });
  } catch (err) {
    console.error('MCP error:', err);
    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: '2.0',
        error: { code: -32603, message: String(err.message || err) },
        id: null,
      });
    }
  }
});

// En modo stateless no hay GET/DELETE de sesión que atender.
app.get('/mcp', (_req, res) =>
  res.status(405).json({ error: 'Method Not Allowed (stateless mode)' }),
);

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Meta Ads MCP server escuchando en puerto ${PORT}`);
  console.log(`Endpoint MCP: http://localhost:${PORT}/mcp`);
  if (!AUTH_TOKEN) console.warn('AVISO: MCP_AUTH_TOKEN no configurado — servidor SIN protección.');
});
