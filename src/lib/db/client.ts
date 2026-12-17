import "server-only";
import { waitUntil } from "@vercel/functions";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";
import { databaseSsl, databaseUrl } from "./url";

const url = databaseUrl();
const IDLE_SECONDS = 2;
const labelOf = (query: string) => query.replace(/\s+/g, " ").trim().slice(0, 90);
const sent = new Map<string, { at: number; connection: number }>();
let pending = 0;

// In sviluppo il modulo viene ricaricato a ogni modifica: riusa la stessa connessione.
const globalForDb = globalThis as unknown as { sql?: postgres.Sql };

const sql =
  globalForDb.sql ??
  postgres(url, {
    max: process.env.NODE_ENV === "production" ? 5 : 3,
    // Connessione cifrata (TLS) verso Supabase anche se la stringa non lo chiede, con verifica del certificato se c'è
    // DATABASE_CA_CERT; il database locale non usa TLS.
    ssl: databaseSsl(url),
    // Il pooler di Supabase in modalità transaction non supporta i prepared statement.
    prepare: false,
    // Niente query su pg_type a ogni connessione nuova: la prima query vera aspettava dietro di lei e nella
    // rigenerazione della Home non tornava più (log "[db] query in attesa", Sentry GECO-8 / GECO-F, 17/12/2026; il 16/12
    // la stessa query era andata in statement timeout, GECO-C). Gli array delle colonne li legge e scrive Drizzle.
    fetch_types: false,
    // Su Vercel le funzioni inattive vengono congelate e il pooler chiude le connessioni: senza questi limiti una
    // connessione già chiusa veniva riusata e la richiesta restava appesa fino al timeout di 300 s (9/11/2026).
    // keepAlive qui sotto tiene viva l'istanza finché questo tempo scade, così le connessioni inattive si chiudono prima
    // del congelamento.
    idle_timeout: IDLE_SECONDS,
    max_lifetime: 60 * 5,
    connect_timeout: 10,
    onnotice: () => {},
    // Diagnosi di GECO-F: quando una query parte davvero verso il database e su quale connessione (mai i parametri).
    debug: (connection: number, query: string) => sent.set(labelOf(query), { at: Date.now(), connection }),
  });

if (process.env.NODE_ENV !== "production") globalForDb.sql = sql;

/**
 * Su Vercel tiene viva l'istanza finché la query o la transazione non finisce e poi finché la connessione, rimasta
 * inattiva, non viene chiusa da idle_timeout (come attachDatabasePool di @vercel/functions, che però vuole
 * postgres.js 4). Così al risveglio non resta nel pool una connessione già chiusa dal pooler: la rigenerazione della
 * Home la riusava e la query non rispondeva più (Sentry GECO-F, 17/12/2026). Fuori da Vercel non fa nulla.
 */
function keepAlive<T>(work: PromiseLike<T>, label: string): PromiseLike<T> {
  const started = Date.now();
  pending++;
  // Diagnosi di GECO-F: una query che non torna in 5 s finisce nei log di Vercel con l'inizio dell'SQL (mai i parametri),
  // se è partita davvero verso il database (e su quale connessione) e quante query sono in sospeso.
  const slow = setTimeout(() => {
    const s = sent.get(label);
    const where = s && s.at >= started ? `inviata dopo ${s.at - started} ms sulla connessione ${s.connection}` : "mai inviata (in coda nel pool)";
    console.warn(`[db] query in attesa da 5 s, ${where}, in sospeso ${pending}: ${label}`);
  }, 5000);
  const done = () => {
    pending--;
    clearTimeout(slow);
    if (Date.now() - started > 5000) console.warn(`[db] query tornata dopo ${Date.now() - started} ms: ${label}`);
    return new Promise<void>((resolve) => setTimeout(resolve, IDLE_SECONDS * 1000 + 200));
  };
  waitUntil(Promise.resolve(work).then(done, done));
  return work;
}

/**
 * Vercel congelava l'istanza a risposta inviata mentre Next riempiva ancora le cache "use cache" in sottofondo (dopo
 * updateTag/revalidateTag): al risveglio il timer di 54 s di Next scadeva subito e chi arrivava riceveva "Qualcosa non ha
 * funzionato" (Sentry GECO-8 / GECO-7, 16/12/2026). Ogni query (`unsafe`, che Drizzle usa per tutte) e ogni transazione
 * (`begin`) passa da waitUntil. postgres.js 4 con `attachDatabasePool` farebbe lo stesso, ma la 4 blocca la build su
 * Vercel (17/12/2026). Le query di postgres.js partono al primo `then`: si aggancia lì, così `.values()` di Drizzle
 * resta impostato prima dell'invio.
 */
const tracked = new Proxy(sql, {
  get(target, prop, receiver) {
    const value = Reflect.get(target, prop, receiver);
    if (prop === "begin") return (...args: Parameters<typeof target.begin>) => keepAlive(target.begin(...args), "transazione");
    if (prop === "unsafe") {
      return (...args: Parameters<typeof target.unsafe>) => {
        const query = target.unsafe(...args);
        const then = query.then.bind(query);
        const label = labelOf(String(args[0]));
        query.then = ((ok, ko) => keepAlive(then(ok, ko), label)) as typeof query.then;
        return query;
      };
    }
    return value;
  },
});

export const db = drizzle(tracked, { schema });
export type Db = typeof db;
