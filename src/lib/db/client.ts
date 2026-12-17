import "server-only";
import { attachDatabasePool } from "@vercel/functions";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres, { type Sql } from "postgres";
import * as schema from "./schema";
import { databaseSsl, databaseUrl } from "./url";

const url = databaseUrl();

// In sviluppo il modulo viene ricaricato a ogni modifica: riusa la stessa connessione.
const globalForDb = globalThis as unknown as { sql?: Sql };

const sql =
  globalForDb.sql ??
  postgres(url, {
    // Tipi dei parametri decisi dal client come in postgres.js 3 (Date → timestamptz, booleani, array): senza, la 4 li
    // lascia decidere al server e cambiano date e confronti fuori da UTC.
    infer: true,
    max: process.env.NODE_ENV === "production" ? 5 : 3,
    // Connessione cifrata (TLS) verso Supabase anche se la stringa non lo chiede, con verifica del certificato se c'è
    // DATABASE_CA_CERT; il database locale non usa TLS.
    ssl: databaseSsl(url),
    // Il pooler di Supabase in modalità transaction non supporta i prepared statement.
    prepare: false,
    // Su Vercel le funzioni inattive vengono congelate e il pooler chiude le connessioni: senza questi limiti una
    // connessione già chiusa veniva riusata e la richiesta restava appesa fino al timeout di 300 s (9/11/2026).
    idle_timeout: 5,
    max_lifetime: 60 * 5,
    connect_timeout: 10,
    onnotice: () => {},
  });

if (process.env.NODE_ENV !== "production") globalForDb.sql = sql;

// Su Vercel tiene viva l'istanza finché ci sono query in corso o connessioni aperte. Senza, Vercel la congelava a
// risposta inviata mentre Next riempiva ancora le cache "use cache" in sottofondo (dopo updateTag/revalidateTag): al
// risveglio il timer di 54 s di Next scadeva subito e la richiesta di chi arrivava riceveva "Qualcosa non ha funzionato"
// (Sentry GECO-8 / GECO-7, 16/12/2026). Fuori da Vercel non fa nulla.
attachDatabasePool(sql);

export const db = drizzle(sql, { schema });
export type Db = typeof db;
