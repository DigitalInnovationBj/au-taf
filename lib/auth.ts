import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { db, getSetting, setSetting } from './db';

const COOKIE = 'autaf_s';
type PinRecord = { salt: string; hash: string };

export function hashPin(pin: string, salt = randomBytes(16).toString('hex')): PinRecord {
  return { salt, hash: scryptSync(pin, salt, 32).toString('hex') };
}

export async function pinConfigured() {
  return Boolean(await getSetting<PinRecord | null>('pin', null));
}

export async function checkPin(pin: string) {
  const rec = await getSetting<PinRecord | null>('pin', null);
  if (!rec) return false;
  const a = Buffer.from(hashPin(pin, rec.salt).hash, 'hex');
  const b = Buffer.from(rec.hash, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function savePin(pin: string) {
  await setSetting('pin', hashPin(pin));
}

export const validPin = (pin: unknown): pin is string => typeof pin === 'string' && /^\d{4}$/.test(pin);

export async function openSession() {
  const token = randomBytes(32).toString('hex');
  const sql = await db();
  const store = await cookies();
  const previous = store.get(COOKIE)?.value;
  if (previous) await sql`DELETE FROM sessions WHERE token = ${previous}`;
  await sql`DELETE FROM sessions WHERE created_at < now() - interval '400 days'`;
  await sql`INSERT INTO sessions (token) VALUES (${token})`;
  store.set(COOKIE, token, {
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
  });
}

export async function closeSession() {
  const store = await cookies();
  const token = store.get(COOKIE)?.value;
  if (token) {
    const sql = await db();
    await sql`DELETE FROM sessions WHERE token = ${token}`;
  }
  store.delete(COOKIE);
}

export async function isAuthed() {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return false;
  const sql = await db();
  const rows = await sql`SELECT 1 FROM sessions WHERE token = ${token}`;
  return (rows as unknown[]).length > 0;
}

/** Renvoie une réponse 401 si la session n'est pas ouverte, sinon null. */
export async function guard() {
  return (await isAuthed()) ? null : NextResponse.json({ error: 'Code requis' }, { status: 401 });
}
