import { NextResponse } from 'next/server';
import { callTool, checkMcpKey, SERVER_INSTRUCTIONS, TOOLS } from '@/lib/mcp';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

/**
 * Serveur MCP (transport Streamable HTTP, sans état, réponses JSON).
 * L'URL contient la clé secrète affichée dans Réglages → Claude.
 */

type Ctx = { params: Promise<{ key: string }> };
type RpcRequest = { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> };

const VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];

const ok = (id: RpcRequest['id'], result: unknown) => ({ jsonrpc: '2.0', id: id ?? null, result });
const fail = (id: RpcRequest['id'], code: number, message: string) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });

async function handle(msg: RpcRequest) {
  const { id, method, params = {} } = msg;
  // Les notifications (sans id) n'attendent pas de réponse.
  if (id === undefined || id === null) return null;
  switch (method) {
    case 'initialize': {
      const asked = String(params.protocolVersion ?? '');
      return ok(id, {
        protocolVersion: VERSIONS.includes(asked) ? asked : VERSIONS[1],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'au-taf', title: 'Au taf', version: '1.0.0' },
        instructions: SERVER_INSTRUCTIONS,
      });
    }
    case 'ping':
      return ok(id, {});
    case 'tools/list':
      return ok(id, { tools: TOOLS });
    case 'tools/call': {
      const name = String(params.name ?? '');
      if (!TOOLS.some((t) => t.name === name)) return fail(id, -32602, `Outil inconnu : ${name}`);
      const r = await callTool(name, (params.arguments as Record<string, unknown>) ?? {});
      return ok(id, {
        content: [{ type: 'text', text: r.text }],
        ...(r.data && typeof r.data === 'object' && !Array.isArray(r.data) ? { structuredContent: r.data } : {}),
        isError: Boolean(r.isError),
      });
    }
    case 'resources/list':
      return ok(id, { resources: [] });
    case 'resources/templates/list':
      return ok(id, { resourceTemplates: [] });
    case 'prompts/list':
      return ok(id, { prompts: [] });
    default:
      return fail(id, -32601, `Méthode non prise en charge : ${method}`);
  }
}

export async function POST(req: Request, ctx: Ctx) {
  if (!(await checkMcpKey((await ctx.params).key))) {
    return NextResponse.json({ error: 'Introuvable' }, { status: 404 });
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(fail(null, -32700, 'JSON invalide'), { status: 400 });
  }
  const batch = Array.isArray(body);
  const msgs = (batch ? body : [body]) as RpcRequest[];
  const replies = (await Promise.all(msgs.map((m) => handle(m).catch((e) => fail(m.id, -32603, (e as Error).message))))).filter(Boolean);
  if (!replies.length) return new Response(null, { status: 202 });
  return NextResponse.json(batch ? replies : replies[0]);
}

const notAllowed = () => new Response(null, { status: 405, headers: { Allow: 'POST' } });
export const GET = notAllowed;
export const DELETE = notAllowed;
