import { NextResponse } from 'next/server';
import { guard } from '@/lib/auth';
import { db } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const denied = await guard();
  if (denied) return denied;
  const sub = await req.json().catch(() => null);
  if (!sub?.endpoint || !sub?.keys?.p256dh) return NextResponse.json({ error: 'Abonnement invalide' }, { status: 400 });
  const sql = await db();
  await sql`INSERT INTO push_subs (endpoint, sub) VALUES (${sub.endpoint}, ${JSON.stringify(sub)}::jsonb)
    ON CONFLICT (endpoint) DO UPDATE SET sub = EXCLUDED.sub`;
  return NextResponse.json({ ok: true });
}
