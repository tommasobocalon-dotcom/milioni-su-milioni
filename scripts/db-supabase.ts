/**
 * Supabase in locale per lo sviluppo e i test (Docker, Supabase CLI): lo stesso sistema della produzione, con gli
 * accessi (Supabase Auth) nello stesso database. `npm run dev` usa la copia in supabase/ (porte 5432x), i test e2e
 * quella in supabase-e2e/ (porte 5433x, scelta con SUPABASE_WORKDIR), così il reset dei test non tocca mai i dati di
 * sviluppo. Avvia (se serve), applica le migrazioni e al primo avvio carica i dati di esempio. Piano in
 * PIANO-SUPABASE-AUTH.md.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { prepareDatabase } from "./db-prepare";
import { loadSupabaseLocalEnv } from "./supabase-env";

/** Riga che aspettano gli script che partono dopo il database (come db-server.ts). */
const DATABASE_READY = "[db] database pronto";

/**
 * Accesso con Google nella copia di sviluppo (supabase/config.jsonc): le chiavi del client Google di .env.local, e
 * solo quelle (il resto di .env.local, come il database di sviluppo, non deve arrivare agli e2e). Senza, valori finti.
 */
function googleEnv(): NodeJS.ProcessEnv {
  const local = existsSync(".env.local") ? parseEnv(readFileSync(".env.local", "utf8")) : {};
  return {
    ...process.env,
    SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID || local.GOOGLE_CLIENT_ID || "non-configurato",
    SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET: process.env.GOOGLE_CLIENT_SECRET || local.GOOGLE_CLIENT_SECRET || "non-configurato",
  };
}

async function main() {
  const workdir = process.env.SUPABASE_WORKDIR ?? ".";
  console.log(`[db] avvio Supabase in locale (${workdir === "." ? "sviluppo" : workdir})…`);
  // Se è già acceso, `supabase start` lo dice ed esce subito.
  const start = spawnSync("npx", ["--yes", "supabase", "start", "--workdir", workdir], { stdio: ["ignore", "ignore", "inherit"], env: googleEnv() });
  if (start.status !== 0) throw new Error("supabase start non riuscito: Docker è acceso?");
  // Chiavi per il seed, che crea gli account di esempio anche in Supabase Auth.
  loadSupabaseLocalEnv(workdir);
  await prepareDatabase();
  console.log(DATABASE_READY);
  // Resta acceso come db-server.ts: `concurrently -k` chiude il sito quando questo processo esce. Supabase resta in
  // Docker anche dopo (si ferma con `npx supabase stop`).
  setInterval(() => {}, 1 << 30);
}

main().catch((err) => {
  console.error("[db] avvio non riuscito:", err);
  process.exit(1);
});
