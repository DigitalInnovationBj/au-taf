import { neon } from '@neondatabase/serverless';

type Sql = ReturnType<typeof neon>;

let client: Sql | null = null;
let ready: Promise<void> | null = null;

function connectionString() {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.DATABASE_URL_UNPOOLED;
  if (!url) throw new Error('DATABASE_URL manquante : reliez la base Neon au projet Vercel.');
  return url;
}

function raw(): Sql {
  if (!client) client = neon(connectionString());
  return client;
}

/** Les tables sont créées au premier appel : aucune migration à lancer. */
async function ensureSchema() {
  const sql = raw();
  await sql`CREATE TABLE IF NOT EXISTS settings (key text PRIMARY KEY, value jsonb NOT NULL)`;
  await sql`CREATE TABLE IF NOT EXISTS sessions (token text PRIMARY KEY, created_at timestamptz NOT NULL DEFAULT now())`;
  await sql`CREATE TABLE IF NOT EXISTS clients (
    id serial PRIMARY KEY,
    name text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
  )`;
  await sql`CREATE UNIQUE INDEX IF NOT EXISTS clients_name_key ON clients (lower(name))`;
  await sql`CREATE TABLE IF NOT EXISTS tasks (
    id serial PRIMARY KEY,
    title text NOT NULL,
    client_id integer REFERENCES clients(id) ON DELETE SET NULL,
    importance smallint NOT NULL DEFAULT 2,
    priority smallint NOT NULL DEFAULT 2,
    deadline timestamptz NOT NULL,
    intensity text NOT NULL DEFAULT 'intensif',
    notes text NOT NULL DEFAULT '',
    postpones smallint NOT NULL DEFAULT 0,
    done_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
  )`;
  // Deadline d'origine, pour mesurer la ponctualité même après un report.
  await sql`ALTER TABLE tasks ADD COLUMN IF NOT EXISTS first_deadline timestamptz`;
  await sql`UPDATE tasks SET first_deadline = deadline WHERE first_deadline IS NULL`;
  // Origine de la tâche (« app » ou « claude ») et tâche à finir avant celle-ci.
  await sql`ALTER TABLE tasks ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'app'`;
  await sql`ALTER TABLE tasks ADD COLUMN IF NOT EXISTS blocked_by integer REFERENCES tasks(id) ON DELETE SET NULL`;
  await sql`CREATE TABLE IF NOT EXISTS push_subs (
    endpoint text PRIMARY KEY,
    sub jsonb NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
  )`;
  await sql`CREATE TABLE IF NOT EXISTS sent (
    task_id integer NOT NULL,
    slot text NOT NULL,
    sent_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (task_id, slot)
  )`;
}

export async function db(): Promise<Sql> {
  if (!ready) {
    ready = ensureSchema().catch((e) => {
      ready = null;
      throw e;
    });
  }
  await ready;
  return raw();
}

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const sql = await db();
  const rows = (await sql`SELECT value FROM settings WHERE key = ${key}`) as { value: T }[];
  return rows.length ? rows[0].value : fallback;
}

export async function setSetting(key: string, value: unknown) {
  const sql = await db();
  await sql`INSERT INTO settings (key, value) VALUES (${key}, ${JSON.stringify(value)}::jsonb)
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`;
}
