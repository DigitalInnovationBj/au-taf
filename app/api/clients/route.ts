import { NextResponse } from 'next/server';
import { guard } from '@/lib/auth';
import { db } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  const denied = await guard();
  if (denied) return denied;
  const sql = await db();
  const clients = await sql`SELECT id, name FROM clients ORDER BY lower(name)`;
  return NextResponse.json({ clients });
}

export async function POST(req: Request) {
  const denied = await guard();
  if (denied) return denied;
  const b = await req.json().catch(() => ({}));
  const name = String(b.name ?? '').trim().replace(/\s+/g, ' ').slice(0, 80);
  if (!name) return NextResponse.json({ error: 'Il manque le nom' }, { status: 400 });
  const sql = await db();
  const rows = (await sql`INSERT INTO clients (name) VALUES (${name}) ON CONFLICT DO NOTHING RETURNING id, name`) as {
    id: number;
    name: string;
  }[];
  if (!rows.length) return NextResponse.json({ error: 'Ce client existe déjà' }, { status: 409 });
  return NextResponse.json({ client: rows[0] });
}
