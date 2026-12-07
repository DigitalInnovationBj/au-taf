import { NextResponse } from 'next/server';
import { isAuthed, pinConfigured } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const [configured, unlocked] = await Promise.all([pinConfigured(), isAuthed()]);
    return NextResponse.json({ configured, unlocked });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
