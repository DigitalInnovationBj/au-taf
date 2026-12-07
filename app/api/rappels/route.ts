import { NextResponse } from 'next/server';
import { runReminders } from '@/lib/tick';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

/** Envoie les rappels dus. Sans risque à appeler souvent : rien n'est envoyé deux fois. */
async function handle() {
  try {
    const sent = await runReminders();
    return NextResponse.json({ sent: sent.length });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

export const GET = handle;
export const POST = handle;
