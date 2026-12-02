import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Client di amministrazione di Supabase Auth (chiave segreta, solo lato server e negli script): crea, cancella e cerca
 * gli utenti. La chiave non ha il prefisso NEXT_PUBLIC_, quindi nel browser non esiste. Piano in PIANO-SUPABASE-AUTH.md.
 * Senza URL o chiave (server di prova di Kali con il PostgreSQL integrato) restituisce null: gli accessi di Supabase lì
 * non ci sono.
 */
export function supabaseAdmin(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export type AuthAccount = { id: string; email: string; name: string; password?: string; emailConfirmed: boolean };

/**
 * Crea in Supabase Auth gli utenti che mancano, con lo stesso id della tabella `users`: così aziende, richieste e
 * ticket collegati restano validi. Chi c'è già si lascia com'è. Usata dal seed per gli account di esempio.
 */
export async function ensureAuthUsers(accounts: AuthAccount[]): Promise<number> {
  const admin = supabaseAdmin();
  if (!admin) return 0;
  let created = 0;
  for (const a of accounts) {
    const { error } = await admin.auth.admin.createUser({
      id: a.id,
      email: a.email,
      password: a.password,
      email_confirm: a.emailConfirmed,
      user_metadata: { name: a.name },
    });
    if (!error) created++;
    else if (!/already|exists|registered/i.test(error.message)) throw new Error(`Utente ${a.email} non creato in Supabase Auth: ${error.message}`);
  }
  return created;
}
