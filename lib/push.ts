import webpush, { type PushSubscription } from 'web-push';
import { db, getSetting, setSetting } from './db';

type Vapid = { publicKey: string; privateKey: string };

/** Les clés VAPID sont créées une seule fois puis gardées en base : rien à configurer. */
export async function vapid(): Promise<Vapid> {
  let keys = await getSetting<Vapid | null>('vapid', null);
  if (!keys) {
    keys = webpush.generateVAPIDKeys();
    await setSetting('vapid', keys);
  }
  return keys;
}

export type Payload = { title: string; body: string; tag?: string; url?: string; urgent?: boolean };

export async function pushAll(payload: Payload) {
  const keys = await vapid();
  webpush.setVapidDetails('mailto:contact@digitalinnovation.bj', keys.publicKey, keys.privateKey);
  const sql = await db();
  const subs = (await sql`SELECT endpoint, sub FROM push_subs`) as { endpoint: string; sub: PushSubscription }[];
  let delivered = 0;
  await Promise.all(
    subs.map(async ({ endpoint, sub }) => {
      try {
        await webpush.sendNotification(sub, JSON.stringify(payload), { TTL: 3600, urgency: 'high' });
        delivered++;
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) await sql`DELETE FROM push_subs WHERE endpoint = ${endpoint}`;
      }
    }),
  );
  return { devices: subs.length, delivered };
}
