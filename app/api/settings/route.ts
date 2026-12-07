import { NextResponse } from 'next/server';
import { guard } from '@/lib/auth';
import { setSetting } from '@/lib/db';
import { getSettings } from '@/lib/data';
import { DEFAULT_SETTINGS, type Settings } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function GET() {
  const denied = await guard();
  if (denied) return denied;
  return NextResponse.json({ settings: await getSettings() });
}

export async function PATCH(req: Request) {
  const denied = await guard();
  if (denied) return denied;
  const b = (await req.json().catch(() => ({}))) as Partial<Settings>;
  const current = await getSettings();
  const next: Settings = { ...current };
  for (const key of Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[]) {
    if (key in b && typeof b[key] === typeof DEFAULT_SETTINGS[key]) (next as Record<string, unknown>)[key] = b[key];
  }
  next.maxPostpones = Math.min(10, Math.max(0, Math.round(next.maxPostpones)));
  if (![0, 60, 300].includes(next.lockAfter)) next.lockAfter = 0;
  try {
    new Intl.DateTimeFormat('fr', { timeZone: next.timezone });
  } catch {
    next.timezone = current.timezone;
  }
  await setSetting('prefs', next);
  return NextResponse.json({ settings: next });
}
