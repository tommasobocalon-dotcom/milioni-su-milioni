import { migrate } from "drizzle-orm/postgres-js/migrator";
import { connect, ensureDatabase } from "./db-connection";
import { seed, seedAuthAccounts } from "./seed";

/**
 * Primo avvio: crea il database di DATABASE_URL (es. quello dei test), le tabelle e i dati di esempio,
 * così `npm run dev` basta da solo. Poi applica sempre le migrazioni nuove. Vale sia per Supabase in locale
 * (db-supabase.ts) sia per il PostgreSQL integrato (db-server.ts, server di prova per Kali).
 */
export async function prepareDatabase() {
  await ensureDatabase();
  const { sql, db } = connect();
  const [{ exists }] = await sql<{ exists: boolean }[]>`select to_regclass('public.partners') is not null as exists`;
  await migrate(db, { migrationsFolder: "drizzle" });
  if (!exists) {
    await seed(db);
    console.log("[db] tabelle create e dati di esempio caricati");
  } else {
    await seedAuthAccounts(db);
  }
  await sql.end();
}
