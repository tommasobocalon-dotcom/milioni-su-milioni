/**
 * Messa online di Supabase Auth (fase 10 di PIANO-SUPABASE-AUTH.md): crea in Supabase Auth gli utenti della tabella
 * `users` che non ci sono ancora, con lo stesso id (aziende, richieste e ticket restano collegati) e senza password:
 * si entra con "Password dimenticata" (decisione D5, nessuna migrazione delle password). L'email resta confermata
 * solo per chi l'aveva confermata. Si può ripetere: chi c'è già si lascia com'è.
 *
 * Uso: DATABASE_URL, NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SECRET_KEY del progetto giusto, poi
 *   npx tsx scripts/auth-import-users.ts            (mostra cosa farebbe)
 *   npx tsx scripts/auth-import-users.ts --applica  (crea gli utenti)
 * `--account-prova`: rimette all'account azienda di esempio la password mostrata nella pagina di accesso
 * (`DEMO_ACCOUNT`), ma solo sul sito di prova (DEMO_MODE=1 e SITE_ACCESS): la password è nel repository.
 *
 * Su Vercel gira a ogni deploy (`vercel.json`, prima della build) con le variabili del progetto: la DATABASE_URL di
 * produzione è un segreto che non si legge dal pannello. Un conflitto o un errore ferma il deploy, quindi il codice
 * nuovo non va online con utenti scollegati. Nelle anteprime senza Supabase configurato non fa niente.
 */
import { connect } from "./db-connection";
import { supabaseAdmin } from "../src/lib/supabase/admin";
import { DEMO_ACCOUNT } from "../src/lib/auth/demo";

async function main() {
  const apply = process.argv.includes("--applica");
  const admin = supabaseAdmin();
  if (!admin) {
    if (process.env.VERCEL_ENV === "preview") return console.log("[auth] Supabase Auth non configurato in anteprima: import saltato");
    throw new Error("servono NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SECRET_KEY");
  }
  const { sql } = connect();
  const missing = await sql<{ id: string; email: string; name: string; confirmed: boolean }[]>`
    select u.id, u.email, u.name, u.email_verified_at is not null as confirmed
    from users u where not exists (select 1 from auth.users a where a.id = u.id) order by u.created_at`;
  // Stessa email già in Supabase con un altro id: l'utente resterebbe scollegato dai suoi dati. Va sistemato a mano.
  const clashes = await sql<{ email: string; authId: string; userId: string }[]>`
    select u.email, a.id as "authId", u.id as "userId" from users u join auth.users a on lower(a.email) = lower(u.email) and a.id <> u.id`;
  for (const c of clashes) console.error(`  CONFLITTO: ${c.email} è in users con id ${c.userId} e in Supabase Auth con id ${c.authId}`);
  console.log(`[auth] ${missing.length} utenti da creare in Supabase Auth${apply ? "" : " (prova: aggiungi --applica per crearli)"}`);
  let failed = clashes.length;
  for (const u of missing) {
    if (!apply) {
      console.log(`  ${u.email}${u.confirmed ? "" : " (email non confermata)"}`);
      continue;
    }
    const { data, error } = await admin.auth.admin.createUser({ id: u.id, email: u.email, email_confirm: u.confirmed, user_metadata: { name: u.name } });
    if (error || data.user?.id !== u.id) failed++;
    console.log(`  ${u.email}: ${error ? `NON creato (${error.message})` : data.user?.id !== u.id ? "creato con un id diverso!" : "creato"}`);
  }
  const testSite = process.env.DEMO_MODE === "1" && Boolean(process.env.SITE_ACCESS?.trim());
  if (apply && testSite && process.argv.includes("--account-prova")) {
    const [demo] = await sql<{ id: string }[]>`select id from users where lower(email) = ${DEMO_ACCOUNT.email}`;
    const { error } = demo ? await admin.auth.admin.updateUserById(demo.id, { password: DEMO_ACCOUNT.password }) : { error: new Error("account non trovato") };
    if (error) failed++;
    console.log(`  account di prova ${DEMO_ACCOUNT.email}: ${error ? `password NON impostata (${error.message})` : "password di prova impostata"}`);
  }
  await sql.end();
  // Un errore o un conflitto fa fallire lo script: la messa online non va avanti finché non è sistemato.
  if (failed) {
    console.error(`[auth] ${failed} utenti con problemi`);
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error("[auth] importazione non riuscita:", err);
  process.exit(1);
});
