import { execFileSync } from "node:child_process";

/**
 * Indirizzo e chiavi di Supabase in locale, letti da `supabase status` (sono le chiavi dimostrative della CLI, uguali
 * per le due copie): così non stanno in nessun file del progetto. Li impostiamo solo se mancano, per gli script (seed,
 * reset) e per `next dev` dei test e2e.
 */
export function loadSupabaseLocalEnv(workdir = process.env.SUPABASE_WORKDIR ?? ".") {
  if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SECRET_KEY) return;
  const out = execFileSync("npx", ["--yes", "supabase", "status", "--workdir", workdir, "-o", "json"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  });
  const status = JSON.parse(out.slice(out.indexOf("{"))) as { API_URL: string; PUBLISHABLE_KEY: string; SECRET_KEY: string };
  process.env.NEXT_PUBLIC_SUPABASE_URL ??= status.API_URL;
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??= status.PUBLISHABLE_KEY;
  process.env.SUPABASE_SECRET_KEY ??= status.SECRET_KEY;
}

/** Copia di Supabase in locale che corrisponde al database (54332 = test e2e, altrimenti sviluppo). */
export const workdirForDatabase = (url: string) => (new URL(url).port === "54332" ? "supabase-e2e" : ".");
