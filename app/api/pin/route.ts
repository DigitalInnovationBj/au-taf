import { NextResponse } from 'next/server';
import { checkPin, guard, openSession, pinConfigured, savePin, validPin } from '@/lib/auth';
import { getSetting, setSetting } from '@/lib/db';

export const dynamic = 'force-dynamic';

type Body = { action: 'setup' | 'unlock' | 'change'; pin?: string; current?: string };
type Throttle = { fails: number; until: number };

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as Body;

  if (body.action === 'setup') {
    if (await pinConfigured()) return NextResponse.json({ error: 'Un code existe déjà' }, { status: 409 });
    if (!validPin(body.pin)) return NextResponse.json({ error: '4 chiffres' }, { status: 400 });
    await savePin(body.pin);
    await openSession();
    return NextResponse.json({ ok: true });
  }

  if (body.action === 'unlock') {
    const t = await getSetting<Throttle>('pin_throttle', { fails: 0, until: 0 });
    if (Date.now() < t.until) {
      return NextResponse.json({ error: 'Trop d’essais. Réessaie dans 30 s.', wait: t.until - Date.now() }, { status: 429 });
    }
    if (!validPin(body.pin) || !(await checkPin(body.pin))) {
      const fails = t.fails + 1;
      await setSetting('pin_throttle', { fails: fails >= 5 ? 0 : fails, until: fails >= 5 ? Date.now() + 30_000 : 0 });
      return NextResponse.json({ error: 'Mauvais code' }, { status: 401 });
    }
    await setSetting('pin_throttle', { fails: 0, until: 0 });
    await openSession();
    return NextResponse.json({ ok: true });
  }

  if (body.action === 'change') {
    const denied = await guard();
    if (denied) return denied;
    if (!validPin(body.current) || !(await checkPin(body.current))) {
      return NextResponse.json({ error: 'Code actuel incorrect' }, { status: 401 });
    }
    if (!validPin(body.pin)) return NextResponse.json({ error: '4 chiffres' }, { status: 400 });
    await savePin(body.pin);
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: 'Action inconnue' }, { status: 400 });
}
