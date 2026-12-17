import "server-only";
import { attachDatabasePool } from "@vercel/functions";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool, type PoolConfig } from "pg";
import { logError } from "@/lib/domain/log";
import * as schema from "./schema";
import { databaseSsl, databaseUrl } from "./url";

/**
 * Driver `pg` (node-postgres) dal 17/12/2026, prima postgres.js 3. Con `prepare: false` (obbligatorio col pooler di
 * Supabase in modalità transaction) postgres.js mandava ogni query con parametri in due tempi: Parse + Describe + Flush,
 * attesa della risposta, poi Bind + Execute + Sync. Il pooler a volte perdeva il secondo pezzo: il database restava in
 * attesa fino ai 2 minuti di statement_timeout e il sito aspettava per sempre ("[db] query in attesa" nei log di
 * Vercel, Sentry GECO-8 / GECO-7 / GECO-F, build fallite con "use cache took too long"). `pg` manda tutto in un colpo.
 * postgres.js resta solo negli script da terminale e nei test.
 */
function poolConfig(url: string): PoolConfig {
  const ssl = databaseSsl(url);
  // sslmode nella stringa vincerebbe sull'opzione ssl qui sotto (e in pg "require" vuol dire verifica completa).
  const connectionString = new URL(url);
  connectionString.searchParams.delete("sslmode");
  return {
    connectionString: connectionString.toString(),
    max: process.env.NODE_ENV === "production" ? 5 : 3,
    // Connessione cifrata (TLS) verso Supabase, con verifica del certificato se c'è DATABASE_CA_CERT; in locale niente TLS.
    ssl: ssl === "require" ? { rejectUnauthorized: false } : ssl,
    // Le connessioni inattive si chiudono presto: su Vercel attachDatabasePool tiene viva l'istanza fino ad allora, così
    // non resta nel pool una connessione già chiusa dal pooler quando l'istanza viene congelata (9/11/2026).
    idleTimeoutMillis: 5_000,
    maxLifetimeSeconds: 60 * 5,
    connectionTimeoutMillis: 10_000,
    // Una query che non torna fallisce dopo 20 s invece di tenere ferma la pagina (Next abbandona a 54 s).
    // Non statement_timeout: pg lo manda come parametro di avvio della connessione, che il pooler può rifiutare.
    query_timeout: 20_000,
  };
}

// In sviluppo il modulo viene ricaricato a ogni modifica: riusa lo stesso pool.
const globalForDb = globalThis as unknown as { pool?: Pool };

const pool = globalForDb.pool ?? createPool();
if (process.env.NODE_ENV !== "production") globalForDb.pool = pool;

function createPool() {
  const created = new Pool(poolConfig(databaseUrl()));
  // Una connessione inattiva chiusa dal pooler emette "error" sul pool: senza chi lo ascolta il processo cadrebbe.
  // pg la toglie dal pool da solo.
  created.on("error", (e) => logError("[db] connessione inattiva chiusa con errore:", e));
  return created;
}

// Su Vercel tiene viva l'istanza finché le connessioni inattive non sono chiuse; fuori da Vercel non fa nulla.
attachDatabasePool(pool);

export const db = drizzle(pool, { schema });
export type Db = typeof db;
