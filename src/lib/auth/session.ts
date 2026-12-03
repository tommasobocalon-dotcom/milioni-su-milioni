import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { cache } from "react";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { db } from "@/lib/db/client";
import { partnerMembers, partners, users } from "@/lib/db/schema";
import { findPartnerView, PARTNER_VIEW_COOKIE, type PartnerView } from "@/lib/auth/partner-view";
import { isAdmin } from "@/lib/domain/admin";
import { safeNextPath } from "@/lib/domain/format";
import { parseEmailList } from "@/lib/domain/support";
import { supabaseConfigured, supabaseServer } from "@/lib/supabase/server";

/**
 * Due accessi separati sullo stesso account: chi entra dall'accesso aziende ha l'area aziende (solo Area Partner),
 * chi entra dall'accesso clienti quella clienti (Area cliente e gestionale). Entrare da una parte non apre l'altra.
 *
 * La sessione è di Supabase Auth (una per browser, cookie sb-*); ogni area ha in più un suo cookie httpOnly con l'id
 * di quella sessione, messo dalla pagina da cui si entra. Un cookie d'area falsificato o rimasto da una sessione
 * vecchia non vale: deve avere l'id della sessione Supabase attuale, e anche così è lo stesso account, con i permessi
 * (aziende, gestionale) controllati sul database. Piano in PIANO-SUPABASE-AUTH.md.
 */
const AREA_COOKIE = { client: "geco_area_cliente", business: "geco_area_azienda" } as const;
const TTL_DAYS = 30;

/**
 * Valore del cookie d'area: id della sessione Supabase + firma HMAC con una chiave del server. Lo può emettere solo il
 * nostro sito (enterArea), dopo i suoi controlli: una sessione ottenuta parlando direttamente con Supabase (la chiave
 * pubblica è nel browser) non apre nessuna area, quindi non salta blocco dei tentativi, regole di Google e simili.
 */
function areaToken(audience: Audience, sessionId: string) {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) throw new Error("SUPABASE_SECRET_KEY mancante");
  return `${sessionId}.${createHmac("sha256", `geco-area:${key}`).update(`${audience}:${sessionId}`).digest("base64url")}`;
}

function hasArea(store: Awaited<ReturnType<typeof cookies>>, audience: Audience, sessionId: string) {
  const value = store.get(AREA_COOKIE[audience])?.value;
  if (!value) return false;
  const expected = Buffer.from(areaToken(audience, sessionId));
  const given = Buffer.from(value);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** Da quale pagina si entra: /accedi (clienti) o /accedi/azienda. */
export type Audience = "client" | "business";

export type Claims = { sub: string; session_id: string; /** "aal2" dopo il codice della verifica in due passaggi. */ aal?: string };

/** Utente e sessione dal token di Supabase, con la firma verificata (`getClaims`, mai `getSession` lato server). */
export const currentClaims = cache(async (): Promise<Claims | null> => {
  await connection();
  if (!supabaseConfigured()) return null;
  const { data } = await (await supabaseServer()).auth.getClaims();
  const c = data?.claims;
  return c && typeof c.sub === "string" && typeof c.session_id === "string" ? { sub: c.sub, session_id: c.session_id, aal: c.aal } : null;
});

/** Utente e sessione scritti nel token appena ricevuto da Supabase (che l'ha appena firmato per noi). */
function claimsOf(accessToken: string): Claims {
  const { sub, session_id } = JSON.parse(Buffer.from(accessToken.split(".")[1], "base64url").toString());
  return { sub, session_id };
}

/** Chiude una sessione Supabase sul server: il token, che vale ancora fino a un'ora, smette subito di bastare. */
export const endAuthSession = (sessionId: string) => db.execute(sql`delete from auth.sessions where id = ${sessionId}`);

/**
 * Dopo un accesso riuscito (password, link, Google): apre l'area scelta. Se prima c'era un'altra sessione Supabase,
 * l'altra area resta aperta solo se era dello stesso account (passa alla sessione nuova); la sessione vecchia si chiude.
 * Solo in Server Action o Route Handler. `previous`: i claims letti prima dell'accesso.
 */
export async function enterArea(audience: Audience, accessToken: string, previous: Claims | null) {
  const now = claimsOf(accessToken);
  const store = await cookies();
  const options = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/", maxAge: TTL_DAYS * 24 * 3600 };
  for (const area of ["client", "business"] as const) {
    const keep = area === audience || (previous?.sub === now.sub && hasArea(store, area, previous.session_id));
    if (keep) store.set(AREA_COOKIE[area], areaToken(area, now.session_id), options);
    else store.delete(AREA_COOKIE[area]);
  }
  if (previous && previous.session_id !== now.session_id) await endAuthSession(previous.session_id);
}

/**
 * Dopo l'accesso: la pagina richiesta (`next`), se è della stessa area. Accesso clienti: Area cliente (o gestionale
 * per gli amministratori). Accesso aziende: Area Partner per chi ha un'azienda, altrimenti la registrazione partner.
 * Chi non ha ancora un'azienda e chiedeva una pagina dell'Area Partner (es. "Il tuo logo qui") va prima a registrarla.
 */
export async function landingPathFor(userId: string, audience: Audience = "client", next?: string) {
  const target = next?.startsWith("/accedi") ? null : safeNextPath(next);
  if (audience === "client") {
    if (target && !target.startsWith("/area-partner") && target !== "/registrazione-partner") return target;
    // Con il gestionale su un indirizzo suo (ADMIN_URL) il cookie del sito non vale lì: sul sito l'admin resta un utente normale.
    if (!process.env.ADMIN_URL && (await userIsAdmin(userId))) return "/admin";
    return "/area-cliente";
  }
  if (target && !target.startsWith("/area-partner")) return target;
  const [m] = await db.select({ id: partnerMembers.userId }).from(partnerMembers).where(eq(partnerMembers.userId, userId)).limit(1);
  return m ? (target ?? "/area-partner") : "/registrazione-partner";
}

/** Esce da un'area. Uscendo dall'ultima aperta si chiude anche la sessione Supabase. */
export async function destroySession(audience: Audience = "client") {
  const store = await cookies();
  const claims = await currentClaims();
  store.delete(AREA_COOKIE[audience]);
  if (audience === "business") store.delete(COMPANY_COOKIE);
  const otherArea: Audience = audience === "client" ? "business" : "client";
  if (claims && hasArea(store, otherArea, claims.session_id)) return;
  store.delete(AREA_COOKIE[otherArea]);
  if (claims) await endAuthSession(claims.session_id);
  // Toglie i cookie sb-* anche se il token era già scaduto o la sessione già chiusa.
  if (supabaseConfigured()) await (await supabaseServer()).auth.signOut({ scope: "local" }).catch(() => {});
}

/**
 * Utente della sessione Supabase attuale, se ha aperto almeno una delle aree in `areas`. `mfa`: ha attivato la verifica
 * in due passaggi; `aal2`: in questa sessione ha già dato il codice.
 */
export async function userOfAreas(areas: Audience[]) {
  const claims = await currentClaims();
  if (!claims) return null;
  const store = await cookies();
  if (!areas.some((a) => hasArea(store, a, claims.session_id))) return null;
  // La sessione deve esistere ancora: il token vale un'ora anche dopo l'uscita o un cambio password.
  const [row] = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      role: users.role,
      verifiedAt: users.emailVerifiedAt,
      mfa: sql<boolean>`exists (select 1 from auth.mfa_factors f where f.user_id = "users"."id" and f.status = 'verified')`,
    })
    .from(users)
    .where(
      and(
        eq(users.id, claims.sub),
        sql`exists (select 1 from auth.sessions s where s.id = ${claims.session_id} and s.user_id = ${claims.sub} and (s.not_after is null or s.not_after > now()))`,
      ),
    )
    .limit(1);
  return row ? { ...row, aal2: claims.aal === "aal2" } : null;
}

export type SessionUser = { id: string; name: string; email: string; role: "client" | "partner" | "sales" | "admin" };

export async function getSessionUser(audience: Audience = "client"): Promise<SessionUser | null> {
  const u = await userOfAreas([audience]);
  return u ? { id: u.id, name: u.name, email: u.email, role: u.role } : null;
}

export async function requireUser(audience: Audience = "client"): Promise<SessionUser> {
  const u = await userOfAreas([audience]);
  if (!u) redirect(audience === "business" ? "/accedi/azienda" : "/accedi");
  // Area aziende: chi ha attivato la verifica in due passaggi dà il codice anche qui, come in requirePartner.
  if (audience === "business" && u.mfa && !u.aal2) redirect("/accedi/due-passaggi");
  return { id: u.id, name: u.name, email: u.email, role: u.role };
}

/** Chi è entrato da almeno uno dei due accessi (assistenza, conferma email): prima quello clienti. */
export async function getAnySessionUser(): Promise<SessionUser | null> {
  return (await getSessionUser("client")) ?? (await getSessionUser("business"));
}

/** Ruolo "admin" nel database, oppure email in ADMIN_EMAILS già confermata (src/lib/domain/admin.ts). */
export async function userIsAdmin(userId: string): Promise<boolean> {
  const [u] = await db.select({ role: users.role, email: users.email, verifiedAt: users.emailVerifiedAt }).from(users).where(eq(users.id, userId)).limit(1);
  return !!u && isAdmin({ role: u.role, email: u.email, emailVerified: !!u.verifiedAt }, parseEmailList(process.env.ADMIN_EMAILS));
}

/**
 * Backoffice: ogni pagina e azione di /admin passa da qui. Chi non è entrato va al login del gestionale; chi è entrato
 * ma non è amministratore riceve un 404, così il Backoffice non si rivela.
 */
export const requireAdmin = cache(async (): Promise<SessionUser> => {
  // Layout e pagina la chiamano nella stessa richiesta: cache() fa una sola lettura. Vale l'una o l'altra area.
  const u = await userOfAreas(["client", "business"]);
  if (!u) redirect("/admin/accedi");
  if (!isAdmin({ role: u.role, email: u.email, emailVerified: !!u.verifiedAt }, parseEmailList(process.env.ADMIN_EMAILS))) notFound();
  // Verifica in due passaggi obbligatoria per il gestionale (decisione D2): attiva e, in questa sessione, codice dato.
  if (!u.mfa || !u.aal2) redirect("/admin/due-passaggi");
  return { id: u.id, name: u.name, email: u.email, role: u.role };
});


/** Azienda scelta nell'Area Partner da chi ne ha più di una. */
export const COMPANY_COOKIE = "geco_azienda";

/** Aziende dell'account, in ordine fisso: la prima registrata per prima. */
export async function partnersOfUser(userId: string) {
  return db
    .select({
      memberRole: partnerMembers.role,
      id: partners.id,
      slug: partners.slug,
      displayName: partners.displayName,
      logoUrl: partners.logoUrl,
      type: partners.type,
      accountStatus: partners.accountStatus,
    })
    .from(partnerMembers)
    .innerJoin(partners, eq(partners.id, partnerMembers.partnerId))
    .where(eq(partnerMembers.userId, userId))
    .orderBy(partners.createdAt, partners.id);
}

/** Chi gestisce l'azienda (accesso aziende): vede l'anteprima della sua scheda anche prima che vada online. */
export async function managesPartner(partnerId: string): Promise<boolean> {
  const user = await userOfAreas(["business"]);
  // Chi ha la verifica in due passaggi attiva vede l'anteprima solo dopo il codice, come il resto dell'area aziende.
  if (!user || (user.mfa && !user.aal2)) return false;
  return (await partnersOfUser(user.id)).some((p) => p.id === partnerId);
}

export type PartnerSession = {
  user: SessionUser;
  partner: { id: string; slug: string; displayName: string; logoUrl: string | null; type: "agency" | "technician" | "artisan" | "b2b"; accountStatus: string };
  memberRole: "owner" | "member";
  /** Solo quando il team guarda l'Area Partner dal gestionale ("Vedi come l'azienda"), in sola lettura. */
  view?: { adminId: string; expiresAt: Date };
  /** Chi è entrato ha attivato la verifica in due passaggi (se no, in home gliela proponiamo). */
  mfa?: boolean;
};

/** La vista del team aperta in questo browser, se c'è e non è scaduta. Una sola lettura per richiesta. */
export const currentPartnerView = cache(async () => {
  await connection();
  const token = (await cookies()).get(PARTNER_VIEW_COOKIE)?.value;
  return token ? findPartnerView(token) : null;
});

/** L'azienda come la vede il suo titolare (o, senza titolare, un collaboratore). */
async function partnerViewSession(view: PartnerView): Promise<PartnerSession | null> {
  const [m] = await db
    .select({
      user: { id: users.id, name: users.name, email: users.email, role: users.role },
      partner: {
        id: partners.id,
        slug: partners.slug,
        displayName: partners.displayName,
        logoUrl: partners.logoUrl,
        type: partners.type,
        accountStatus: partners.accountStatus,
      },
    })
    .from(partners)
    .innerJoin(partnerMembers, eq(partnerMembers.partnerId, partners.id))
    .innerJoin(users, eq(users.id, partnerMembers.userId))
    .where(eq(partners.id, view.partnerId))
    // Nell'enum "owner" viene prima di "member".
    .orderBy(partnerMembers.role, partnerMembers.userId)
    .limit(1);
  return m ? { ...m, memberRole: "owner", view: { adminId: view.adminId, expiresAt: view.expiresAt } } : null;
}

/**
 * Utente autenticato membro di un partner. Ogni pagina e azione dell'Area Partner passa da qui:
 * l'id del partner viene sempre dalla sessione, mai dal client.
 *
 * Account sospeso (pagamento fallito): l'Area Partner si riduce al solo pagamento, così il partner
 * torna attivo pagando. Le pagine e azioni che devono restare raggiungibili (abbonamento, portale
 * Stripe) chiamano `requirePartner({ allowSuspended: true })`.
 *
 * Vista del team ("Vedi come l'azienda", cookie geco_vista): vale prima della sessione aziende e solo per chi passa
 * `allowView`, cioè pagine e componenti che leggono. Azioni e route che scrivono non lo passano e vengono rifiutate:
 * se scivolassero sulla sessione aziende di chi guarda, modificherebbero un'altra azienda da quella mostrata.
 */
export async function requirePartner(opts: { allowSuspended?: boolean; allowView?: boolean } = {}): Promise<PartnerSession> {
  await connection();
  if ((await cookies()).has(PARTNER_VIEW_COOKIE)) {
    const view = await currentPartnerView();
    const viewSession = view ? await partnerViewSession(view) : null;
    // Vista scaduta o di un'azienda senza account: si chiude e si torna al gestionale. Mai scivolare in silenzio sulla
    // sessione aziende di chi guarda, che mostrerebbe (e lascerebbe modificare) la sua azienda al posto di quella.
    if (!viewSession) redirect("/area-partner/vista?fine=1");
    if (!opts.allowView) throw new Error("Vista del team in sola lettura: nessuna modifica è consentita.");
    if (viewSession.partner.accountStatus === "suspended" && !opts.allowSuspended) redirect("/area-partner/abbonamento");
    return viewSession;
  }
  const u = await userOfAreas(["business"]);
  if (!u) redirect("/accedi/azienda");
  // Verifica in due passaggi facoltativa per le aziende (D2), ma chi l'ha attivata deve dare il codice.
  if (u.mfa && !u.aal2) redirect("/accedi/due-passaggi");
  const user: SessionUser = { id: u.id, name: u.name, email: u.email, role: u.role };
  // Un account può avere più aziende: vale quella scelta (cookie), altrimenti sempre la stessa, la prima registrata.
  // Senza un ordine fisso Postgres ne restituiva una a caso e pagine e azioni finivano su aziende diverse (12/11/2026).
  const all = await partnersOfUser(user.id);
  const chosen = (await cookies()).get(COMPANY_COOKIE)?.value;
  const m = all.find((p) => p.id === chosen) ?? all[0];
  if (!m) redirect("/area-cliente");
  const { memberRole, ...partner } = m;
  if (partner.accountStatus === "suspended" && !opts.allowSuspended) redirect("/area-partner/abbonamento");
  return { user, partner, memberRole, mfa: u.mfa };
}
