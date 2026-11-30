import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, inArray } from "drizzle-orm";
import { cache } from "react";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { db } from "@/lib/db/client";
import { partnerMembers, partners, sessions, users } from "@/lib/db/schema";
import { findPartnerView, PARTNER_VIEW_COOKIE, type PartnerView } from "@/lib/auth/partner-view";
import { isAdmin } from "@/lib/domain/admin";
import { safeNextPath } from "@/lib/domain/format";
import { parseEmailList } from "@/lib/domain/support";

/**
 * Due accessi separati sullo stesso account: chi entra dall'accesso aziende ha la sessione aziende (solo Area
 * Partner), chi entra dall'accesso clienti quella clienti (Area cliente e gestionale). Entrare da una parte non
 * apre l'altra: ognuna chiede il suo login.
 */
const COOKIE = { client: "geco_session", business: "geco_session_azienda" } as const;
const TTL_DAYS = 30;

const hash = (token: string) => createHash("sha256").update(token).digest("hex");

/** Da quale pagina si entra: /accedi (clienti) o /accedi/azienda. */
export type Audience = "client" | "business";

/** Crea la sessione e imposta il cookie dell'accesso scelto. Solo in Server Action o Route Handler. */
export async function createSession(userId: string, audience: Audience = "client") {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + TTL_DAYS * 24 * 3600_000);
  await db.insert(sessions).values({ id: hash(token), userId, expiresAt });
  (await cookies()).set(COOKIE[audience], token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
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

export async function destroySession(audience: Audience = "client") {
  const store = await cookies();
  const token = store.get(COOKIE[audience])?.value;
  if (token) await db.delete(sessions).where(eq(sessions.id, hash(token)));
  store.delete(COOKIE[audience]);
  if (audience === "business") store.delete(COMPANY_COOKIE);
}

export type SessionUser = { id: string; name: string; email: string; role: "client" | "partner" | "sales" | "admin" };

export async function getSessionUser(audience: Audience = "client"): Promise<SessionUser | null> {
  // La sessione si legge sempre al momento della richiesta, mai in prerender.
  await connection();
  const token = (await cookies()).get(COOKIE[audience])?.value;
  if (!token) return null;
  const [row] = await db
    .select({ id: users.id, name: users.name, email: users.email, role: users.role })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.id, hash(token)), gt(sessions.expiresAt, new Date())))
    .limit(1);
  return row ?? null;
}

export async function requireUser(audience: Audience = "client"): Promise<SessionUser> {
  const user = await getSessionUser(audience);
  if (!user) redirect(audience === "business" ? "/accedi/azienda" : "/accedi");
  return user;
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
  // Layout e pagina la chiamano nella stessa richiesta: cache() fa una sola lettura, e la sessione porta già
  // ruolo ed email confermata, così sul database remoto è un solo viaggio invece di quattro in fila.
  await connection();
  const store = await cookies();
  const tokens = [store.get(COOKIE.client)?.value, store.get(COOKIE.business)?.value].filter((t): t is string => !!t);
  if (!tokens.length) redirect("/admin/accedi");
  const rows = await db
    .select({ id: users.id, name: users.name, email: users.email, role: users.role, verifiedAt: users.emailVerifiedAt, sessionId: sessions.id })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(inArray(sessions.id, tokens.map(hash)), gt(sessions.expiresAt, new Date())));
  // Come getAnySessionUser(): vale prima l'accesso clienti.
  const u = rows.find((r) => r.sessionId === hash(tokens[0])) ?? rows[0];
  if (!u) redirect("/admin/accedi");
  if (!isAdmin({ role: u.role, email: u.email, emailVerified: !!u.verifiedAt }, parseEmailList(process.env.ADMIN_EMAILS))) notFound();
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
  const user = await getSessionUser("business");
  return !!user && (await partnersOfUser(user.id)).some((p) => p.id === partnerId);
}

export type PartnerSession = {
  user: SessionUser;
  partner: { id: string; slug: string; displayName: string; logoUrl: string | null; type: "agency" | "technician" | "artisan" | "b2b"; accountStatus: string };
  memberRole: "owner" | "member";
  /** Solo quando il team guarda l'Area Partner dal gestionale ("Vedi come l'azienda"), in sola lettura. */
  view?: { adminId: string; expiresAt: Date };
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
  const user = await getSessionUser("business");
  if (!user) redirect("/accedi/azienda");
  // Un account può avere più aziende: vale quella scelta (cookie), altrimenti sempre la stessa, la prima registrata.
  // Senza un ordine fisso Postgres ne restituiva una a caso e pagine e azioni finivano su aziende diverse (12/11/2026).
  const all = await partnersOfUser(user.id);
  const chosen = (await cookies()).get(COMPANY_COOKIE)?.value;
  const m = all.find((p) => p.id === chosen) ?? all[0];
  if (!m) redirect("/area-cliente");
  const { memberRole, ...partner } = m;
  if (partner.accountStatus === "suspended" && !opts.allowSuspended) redirect("/area-partner/abbonamento");
  return { user, partner, memberRole };
}
