/** Svuota il database locale e lo ricrea: migrazioni + dati di esempio. Solo sviluppo. */
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { databaseUrl } from "../src/lib/db/url";
import { connect, E2E_DATABASE_PORT, ensureDatabase } from "./db-connection";
import { loadSupabaseLocalEnv, workdirForDatabase } from "./supabase-env";
import { seed } from "./seed";

async function main() {
  const url = process.env.DATABASE_URL ?? "";
  if (url && !/127\.0\.0\.1|localhost/.test(url)) {
    throw new Error("db:reset si usa solo sul database locale");
  }
  // Dai test end-to-end si azzera solo il loro database, mai quello su cui si prova l'app a mano.
  if (process.env.E2E === "1" && new URL(databaseUrl()).port !== E2E_DATABASE_PORT) {
    throw new Error(`i test end-to-end possono azzerare solo il loro Supabase in locale (porta ${E2E_DATABASE_PORT})`);
  }
  await ensureDatabase();
  const { sql, db } = connect();
  await sql.unsafe("drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public;");
  // Con Supabase in locale anche gli utenti di Supabase Auth ripartono da zero (il seed ricrea quelli di esempio).
  const [{ supabase }] = await sql<{ supabase: boolean }[]>`select to_regclass('auth.users') is not null as supabase`;
  if (supabase) {
    await sql`delete from auth.users`;
    loadSupabaseLocalEnv(workdirForDatabase(databaseUrl()));
  }
  await migrate(db, { migrationsFolder: "drizzle" });
  await seed(db);
  console.log("[db] database locale ricreato con i dati di esempio");
  await sql.end();
}

main().catch((err) => {
  console.error("[db] reset non riuscito:", err);
  process.exit(1);
});
