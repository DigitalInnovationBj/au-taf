import { NextResponse } from 'next/server';
import { guard } from '@/lib/auth';
import { mcpKey, rotateMcpKey } from '@/lib/mcp';

export const dynamic = 'force-dynamic';

/** Clé du connecteur Claude (visible seulement avec le code PIN). */
export async function GET() {
  const denied = await guard();
  if (denied) return denied;
  return NextResponse.json({ key: await mcpKey() });
}

/** Nouvelle clé : l'ancienne URL cesse de fonctionner. */
export async function POST() {
  const denied = await guard();
  if (denied) return denied;
  return NextResponse.json({ key: await rotateMcpKey() });
}
