import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "../src/lib/db/schema";
import { databaseSsl, databaseUrl } from "../src/lib/db/url";

/** Database dei test end-to-end: separato da quello di `npm run dev`, che i test non toccano mai. */
/** Supabase in locale dei test e2e (supabase-e2e/, porte 5433x): separato da quello di sviluppo. */
export const E2E_DATABASE_PORT = "54332";

/** Connessione per gli script da terminale (migrazioni, seed). */
export function connect() {
  // Stesso TLS dell'app (databaseSsl): con l'SSL obbligatorio su Supabase e DATABASE_CA_CERT le migrazioni del deploy
  // controllano il certificato per prime, e se è sbagliato il deploy si ferma invece di pubblicare un sito senza database.
  const url = databaseUrl();
  const sql = postgres(url, { max: 1, infer: true, prepare: false, onnotice: () => {}, ssl: databaseSsl(url) });
  return { sql, db: drizzle(sql, { schema }) };
}

/** Crea il database indicato da DATABASE_URL se sul server locale non esiste ancora (es. quello dei test). */
export async function ensureDatabase() {
  const url = new URL(databaseUrl());
  const name = decodeURIComponent(url.pathname.slice(1));
  if (!name || name === "postgres") return;
  url.pathname = "/postgres";
  const admin = postgres(url.toString(), { max: 1, onnotice: () => {} });
  try {
    const [row] = await admin`select 1 from pg_database where datname = ${name}`;
    if (!row) await admin.unsafe(`create database "${name.replaceAll('"', '""')}"`);
  } finally {
    await admin.end();
  }
}
