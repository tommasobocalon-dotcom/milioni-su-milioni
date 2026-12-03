import "server-only";
import { cookies, headers } from "next/headers";
import { forwardedIp, supabaseWithCookies } from "./ssr";

/**
 * Client di Supabase Auth per Server Component, Server Action e Route Handler. Nei Server Component i cookie non si
 * possono scrivere: il rinnovo lo fa src/proxy.ts, quindi qui l'errore si ignora. Mai `getSession()` lato server:
 * `getClaims()`, che verifica la firma.
 */
export async function supabaseServer() {
  const store = await cookies();
  return supabaseWithCookies(
    {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          for (const { name, value, options } of list) store.set(name, value, options);
        } catch {
          // Server Component: i cookie li rinnova il proxy.
        }
      },
    },
    forwardedIp(await headers()),
  );
}

/** Supabase è configurato (variabili presenti): senza, gli accessi non funzionano e lo diciamo chiaramente. */
export const supabaseConfigured = () => Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
