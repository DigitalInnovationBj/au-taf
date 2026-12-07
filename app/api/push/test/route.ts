import { NextResponse } from 'next/server';
import { guard } from '@/lib/auth';
import { pushAll } from '@/lib/push';

export const dynamic = 'force-dynamic';

export async function POST() {
  const denied = await guard();
  if (denied) return denied;
  const r = await pushAll({ title: 'Test réussi', body: 'Les rappels arrivent bien. Maintenant, au taf.', tag: 'test', url: '/' });
  return NextResponse.json(r);
}
