import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { SupabaseClient, User } from "@supabase/supabase-js";

/**
 * Ritorno da Google su un account che esiste già con la stessa email (acceptGoogleLogin): Supabase collega da solo
 * Google all'account, e le nostre regole decidono se il collegamento vale. Sul database dei test end-to-end (Supabase
 * in supabase-e2e/); senza quella copia accesa il test viene saltato. L'identità Google si scrive a mano come la
 * scriverebbe Supabase al ritorno da Google.
 */

vi.mock("server-only", () => ({}));

const URL_E2E = "postgres://postgres:postgres@127.0.0.1:54332/postgres";
const postgres = (await import("postgres")).default;
const owner = postgres(URL_E2E, { max: 1, onnotice: () => {}, connect_timeout: 2 });
const UP = await owner`select 1`.then(
  () => true,
  () => false,
);

describe.skipIf(!UP)("collegamento di Google a un account esistente", () => {
  let google: typeof import("./google");
  let admin: SupabaseClient;
  const usersCreated: string[] = [];

  /** Account con password (in Supabase Auth e in users), confermato o no, con una sessione aperta. */
  async function passwordAccount(email: string, verified: boolean) {
    const { data, error } = await admin.auth.admin.createUser({ email, password: "password di chi l'ha creato", email_confirm: verified });
    if (error) throw error;
    const id = data.user.id;
    usersCreated.push(id);
    await owner`insert into users (id, email, name, email_verified_at) values (${id}, ${email}, 'Chi si è registrato', ${verified ? new Date() : null})`;
    await owner`insert into auth.sessions (id, user_id, created_at, updated_at) values (gen_random_uuid(), ${id}, now(), now())`;
    return id;
  }

  /** L'identità Google come la scrive Supabase, e l'utente come lo restituisce exchangeCodeForSession (email confermata). */
  async function withGoogle(id: string, email: string, extra: Record<string, unknown> = {}): Promise<User> {
    const sub = `google-${email}`;
    const data = { sub, email, email_verified: true, full_name: "Proprietaria vera", ...extra };
    await owner`insert into auth.identities (provider_id, user_id, identity_data, provider, created_at, updated_at) values (${sub}, ${id}, ${owner.json(data)}, 'google', now(), now())`;
    const { data: u } = await admin.auth.admin.getUserById(id);
    return { ...u.user!, email_confirmed_at: u.user!.email_confirmed_at ?? new Date().toISOString() };
  }

  /** Sessione appena aperta dal ritorno da Google: deve restare. */
  async function newSession(id: string) {
    const [{ sid }] = await owner<{ sid: string }[]>`insert into auth.sessions (id, user_id, created_at, updated_at) values (gen_random_uuid(), ${id}, now(), now()) returning id as sid`;
    return sid;
  }

  const state = async (id: string) => {
    const [u] = await owner<{ p: string; verified: boolean }[]>`
      select a.encrypted_password as p, u.email_verified_at is not null as verified from auth.users a join users u on u.id = a.id where a.id = ${id}`;
    const [{ n }] = await owner<{ n: number }[]>`select count(*)::int as n from auth.sessions where user_id = ${id}`;
    const [{ g }] = await owner<{ g: number }[]>`select count(*)::int as g from auth.identities where user_id = ${id} and provider = 'google'`;
    return { password: u.p !== "", verified: u.verified, sessions: n, google: g === 1 };
  };

  beforeAll(async () => {
    process.env.DATABASE_URL = URL_E2E;
    const { loadSupabaseLocalEnv } = await import("../../../scripts/supabase-env");
    loadSupabaseLocalEnv("supabase-e2e");
    admin = (await import("@/lib/supabase/admin")).supabaseAdmin()!;
    google = await import("./google");
  });

  afterAll(async () => {
    if (usersCreated.length) {
      await owner`delete from users where id in ${owner(usersCreated)}`;
      for (const id of usersCreated) await admin.auth.admin.deleteUser(id);
    }
    await owner.end();
  });

  it("su un account mai confermato toglie password e sessioni di chi l'aveva creato (furto preparato in anticipo)", async () => {
    const email = `prova.oauth.${Date.now()}@gmail.com`;
    const id = await passwordAccount(email, false);
    const user = await withGoogle(id, email);
    const sid = await newSession(id);
    await google.acceptGoogleLogin(user, sid);
    expect(await state(id)).toEqual({ password: false, verified: true, sessions: 1, google: true });
  });

  it("con un'email non Gmail e senza dominio aziendale non si collega a un account esistente", async () => {
    // Google segna verificata un'email esterna anche se la casella nel frattempo è passata a un'altra persona.
    const email = `prova-oauth-esterna-${Date.now()}@example.com`;
    const id = await passwordAccount(email, true);
    const user = await withGoogle(id, email);
    await expect(google.acceptGoogleLogin(user, await newSession(id))).rejects.toMatchObject({ code: "link" });
    // La sessione aperta da Google la chiude chi chiama (route di ritorno): qui conta che l'identità sia sparita.
    expect(await state(id)).toMatchObject({ password: true, verified: true, google: false });
  });

  it("con un dominio Workspace (hd) si collega e lascia password e sessioni", async () => {
    const email = `prova-oauth-azienda-${Date.now()}@example.com`;
    const id = await passwordAccount(email, true);
    const user = await withGoogle(id, email, { custom_claims: { hd: "example.com" } });
    await google.acceptGoogleLogin(user, await newSession(id));
    expect(await state(id)).toEqual({ password: true, verified: true, sessions: 2, google: true });
  });

  it("su un account con l'email già confermata lascia password e sessioni", async () => {
    const email = `prova.oauth.ok.${Date.now()}@gmail.com`;
    const id = await passwordAccount(email, true);
    const user = await withGoogle(id, email);
    await google.acceptGoogleLogin(user, await newSession(id));
    expect(await state(id)).toEqual({ password: true, verified: true, sessions: 2, google: true });
    // Collegato una volta, vale anche le volte dopo.
    await google.acceptGoogleLogin(user, await newSession(id));
  });

  it("un account nuovo creato da Supabase riceve la riga in users con lo stesso id, già confermato", async () => {
    const email = `prova.oauth.nuovo.${Date.now()}@gmail.com`;
    const { data } = await admin.auth.admin.createUser({ email, email_confirm: true });
    usersCreated.push(data.user!.id);
    const user = await withGoogle(data.user!.id, email);
    await google.acceptGoogleLogin(user, await newSession(data.user!.id), true);
    const [u] = await owner<{ name: string; verified: boolean; terms: string | null; acceptedAt: Date | null }[]>`
      select name, email_verified_at is not null as verified, terms_version as terms, terms_accepted_at as "acceptedAt" from users where id = ${data.user!.id}`;
    const { LEGAL_VERSION } = await import("@/lib/domain/legal");
    expect(u).toMatchObject({ name: "Proprietaria vera", verified: true, terms: LEGAL_VERSION });
    expect(u.acceptedAt).toBeInstanceOf(Date);
  });

  it("senza la spunta su Termini e informativa un account nuovo non nasce", async () => {
    // Giro con Google partito da "Accedi" (o da "Crea account" senza spunta) con un'email mai vista.
    const email = `prova.oauth.senza-termini.${Date.now()}@gmail.com`;
    const { data } = await admin.auth.admin.createUser({ email, email_confirm: true });
    usersCreated.push(data.user!.id);
    const user = await withGoogle(data.user!.id, email);
    await expect(google.acceptGoogleLogin(user, await newSession(data.user!.id))).rejects.toMatchObject({ code: "terms" });
    const rows = await owner`select 1 from users where id = ${data.user!.id}`;
    expect(rows).toHaveLength(0);
  });

  it("chi ha già l'account entra con Google anche senza la spunta", async () => {
    const email = `prova.oauth.esistente.${Date.now()}@gmail.com`;
    const id = await passwordAccount(email, true);
    const user = await withGoogle(id, email);
    await google.acceptGoogleLogin(user, await newSession(id));
    expect(await state(id)).toMatchObject({ google: true });
  });
});
