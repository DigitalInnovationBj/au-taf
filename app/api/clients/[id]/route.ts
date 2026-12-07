import { NextResponse } from 'next/server';
import { guard } from '@/lib/auth';
import { db } from '@/lib/db';

export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, ctx: Ctx) {
  const denied = await guard();
  if (denied) return denied;
  const id = Number((await ctx.params).id);
  const b = await req.json().catch(() => ({}));
  const name = String(b.name ?? '').trim().replace(/\s+/g, ' ').slice(0, 80);
  if (!name) return NextResponse.json({ error: 'Il manque le nom' }, { status: 400 });
  const sql = await db();
  try {
    const rows = (await sql`UPDATE clients SET name = ${name} WHERE id = ${id} RETURNING id, name`) as { id: number; name: string }[];
    return NextResponse.json({ client: rows[0] ?? null });
  } catch {
    return NextResponse.json({ error: 'Ce nom est déjà pris' }, { status: 409 });
  }
}

export async function DELETE(_req: Request, ctx: Ctx) {
  const denied = await guard();
  if (denied) return denied;
  const id = Number((await ctx.params).id);
  const sql = await db();
  await sql`DELETE FROM clients WHERE id = ${id}`;
  return NextResponse.json({ ok: true });
}
