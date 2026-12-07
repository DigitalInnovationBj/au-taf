import { NextResponse } from 'next/server';
import { isAuthed, pinConfigured } from '@/lib/auth';
import { getSettings } from '@/lib/data';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const [configured, unlocked, s] = await Promise.all([pinConfigured(), isAuthed(), getSettings()]);
    return NextResponse.json({ configured, unlocked, lockOnOpen: s.lockOnOpen, lockAfter: s.lockAfter });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
