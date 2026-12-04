import { createHash } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as s from "../src/lib/db/schema";
import { slugify } from "../src/lib/domain/format";
import { ADMIN_DEMO_ACCOUNT, ADMIN_DEMO_TOTP_SECRET, DEMO_ACCOUNT } from "../src/lib/auth/demo";
import { ensureAuthUsers, supabaseAdmin } from "../src/lib/supabase/admin";

import {
  CATEGORIES,
  MUNICIPALITIES,
  PARTNERS,
  PLANS,
  PROVINCES,
  questionRows,
  REGIONS,
  ROSSI_LEADS } from "./seed-data";

type Db = PostgresJsDatabase<typeof s>;

/**
 * UUID stabile ricavato da una chiave: lo stesso dato di esempio ha lo stesso id a ogni reset,
 * così la cache del server di sviluppo resta coerente col database.
 */
function sid(key: string): string {
  const h = createHash("sha256").update(`geco-seed:${key}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-${((parseInt(h[16], 16) & 0x3) | 0x8).toString(16)}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

const HOUR = 3600_000;
const DAY = 24 * HOUR;

/** Generatore pseudo-casuale deterministico: lo stesso seed produce sempre gli stessi dati. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}


async function insertChunks<T extends Record<string, unknown>>(db: Db, table: Parameters<Db["insert"]>[0], rows: T[], size = 200) {
  for (let i = 0; i < rows.length; i += size) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await db.insert(table).values(rows.slice(i, i + size) as any);
  }
}

/**
 * Amministratore di prova del gestionale (/admin). Se l'email esiste già non cambia nulla, così si può
 * richiamare anche su un database già pieno (sito di prova, scripts/db-seed.ts).
 */
export async function ensureDemoAdmin(db: Db): Promise<{ id: string }> {
  await db
    .insert(s.users)
    .values({ id: sid("user:admin"), email: ADMIN_DEMO_ACCOUNT.email, name: "Team geco", role: "admin", emailVerifiedAt: new Date() })
    .onConflictDoNothing();
  const [admin] = await db.select({ id: s.users.id }).from(s.users).where(eq(s.users.email, ADMIN_DEMO_ACCOUNT.email));
  return admin;
}

export async function seed(db: Db) {
  const now = new Date();
  const rand = rng(20261023);

  // Regione, province e comuni li crea già la migrazione 0018_comuni_veneto: qui si aggiungono coordinate e frazioni scritte a mano.
  await db.insert(s.regions).values(REGIONS).onConflictDoNothing();
  await db.insert(s.provinces).values(PROVINCES.map((p) => ({ ...p, regionId: 5 }))).onConflictDoNothing();
  await db
    .insert(s.municipalities)
    .values(MUNICIPALITIES.map((m) => ({ ...m, slug: slugify(m.name) })))
    .onConflictDoUpdate({ target: s.municipalities.id, set: { lat: sql`excluded.lat`, lng: sql`excluded.lng`, aliases: sql`excluded.aliases` } });
  const muni = new Map(MUNICIPALITIES.map((m) => [m.id, m]));
  const provinceByCode = new Map(PROVINCES.map((p) => [p.code, p]));

  // Tassonomia
  const categoryIds = new Map<string, string>();
  const serviceIds = new Map<string, string>(); // "categoria/servizio" → id
  for (const [i, c] of CATEGORIES.entries()) {
    const [cat] = await db
      .insert(s.categories)
      .values({ id: sid(`category:${c.slug}`), partnerType: c.partnerType, name: c.name, pluralName: c.pluralName, slug: c.slug, icon: c.icon, sortOrder: i })
      .returning({ id: s.categories.id });
    categoryIds.set(c.slug, cat.id);
    const svcs = await db
      .insert(s.services)
      .values(c.services.map(([slug, name, unit]) => ({ id: sid(`service:${c.slug}/${slug}`), categoryId: cat.id, slug, name, defaultUnit: unit })))
      .returning({ id: s.services.id, slug: s.services.slug });
    for (const sv of svcs) serviceIds.set(`${c.slug}/${sv.slug}`, sv.id);

    const qs = questionRows(c.slug);
    if (qs.length) {
      await db.insert(s.serviceQuestions).values(
        qs.map(({ q, service, requestType, sortOrder }) => ({
          categoryId: cat.id,
          serviceId: service ? serviceIds.get(`${c.slug}/${service}`)! : null,
          requestType,
          key: q.key,
          label: q.label,
          help: q.help ?? null,
          type: q.type,
          options: q.options?.map((o) => ({ value: o, label: o })) ?? null,
          required: q.required ?? false,
          sortOrder,
        })),
      );
    }
  }

  const plans = await db
    .insert(s.plans)
    .values(PLANS.map((p) => ({ ...p, id: sid(`plan:${p.code}`) })))
    .returning({ id: s.plans.id, code: s.plans.code });
  const planId = new Map(plans.map((p) => [p.code, p.id]));

  // Partner
  const partnerIds = new Map<string, string>();
  for (const p of PARTNERS) {
    const m = muni.get(p.municipality)!;
    const cat = CATEGORIES.find((c) => c.slug === p.category)!;
    const [row] = await db
      .insert(s.partners)
      .values({
        id: sid(`partner:${p.slug}`),
        type: cat.partnerType,
        categoryId: categoryIds.get(p.category)!,
        businessName: p.businessName,
        displayName: p.displayName,
        slug: p.slug,
        vatNumber: String(Math.floor(rand() * 9e10) + 1e10).padStart(11, "0"),
        sdiCode: "M5UXCR1",
        address: "Indirizzo di esempio",
        municipalityId: p.municipality,
        lat: m.lat + (rand() - 0.5) * 0.02,
        lng: m.lng + (rand() - 0.5) * 0.02,
        tagline: p.tagline,
        description: p.description,
        specialties: p.specialties,
        foundedYear: p.foundedYear,
        phone: "049 000 0000",
        email: `info@${p.slug.replace(/-/g, "")}.example`,
        hideDirectContacts: true,
        openingHours: p.hours ?? [],
        responseMinutes: p.responseMinutes,
        verificationStatus: "verified",
        accountStatus: "active",
        completeness: 70 + Math.floor(rand() * 26),
      })
      .returning({ id: s.partners.id });
    partnerIds.set(p.slug, row.id);

    await db.insert(s.partnerServices).values(
      p.prices.map(([svc, from, to, notes], order) => ({
        partnerId: row.id,
        serviceId: serviceIds.get(`${p.category}/${svc}`)!,
        priceFrom: from,
        priceTo: to,
        unit: cat.services.find(([slug]) => slug === svc)![2],
        notes: notes ?? null,
        sortOrder: order,
      })),
    );

    const areas = [
      ...(p.areas.provinces ?? []).map((code) => ({ partnerId: row.id, provinceId: provinceByCode.get(code)!.id })),
      ...(p.areas.municipalities ?? []).map((id) => ({ partnerId: row.id, municipalityId: id })),
    ];
    await db.insert(s.serviceAreas).values(areas);

    if (p.portfolio.length) {
      await db.insert(s.portfolioItems).values(
        p.portfolio.map((item, order) => ({
          partnerId: row.id,
          kind: cat.partnerType === "agency" ? ("property" as const) : ("work" as const),
          title: item.title,
          municipalityId: item.municipality ?? p.municipality,
          contract: item.contract ?? null,
          priceCents: item.priceCents ?? null,
          sqm: item.sqm ?? null,
          rooms: item.rooms ?? null,
          status: item.contract ? ("available" as const) : null,
          hasBeforeAfter: item.beforeAfter ?? false,
          sortOrder: order,
        })),
      );
    }

    // Abbonamento attivo
    const periodStart = new Date(now.getTime() - (10 + Math.floor(rand() * 15)) * DAY);
    await db.insert(s.subscriptions).values({
      partnerId: row.id,
      planId: planId.get(p.plan)!,
      period: rand() < 0.6 ? "yearly" : "monthly",
      status: "active",
      currentPeriodStart: periodStart,
      currentPeriodEnd: new Date(periodStart.getTime() + 30 * DAY),
    });

    if (p.boosted) {
      const province = PROVINCES.find((pr) => pr.id === m.provinceId)!;
      // Entrambi i boost: Sponsorizzato nella ricerca e logo nella fascia della Home.
      await db.insert(s.boosts).values(
        (["search", "home"] as const).map((placement) => ({
          partnerId: row.id,
          placement,
          categoryId: categoryIds.get(p.category)!,
          provinceId: province.id,
          startsAt: new Date(now.getTime() - 2 * DAY),
          endsAt: new Date(now.getTime() + 5 * DAY),
          tokensSpent: 60,
        })),
      );
    }
  }

  // Utente partner per la demo dell'Area Partner
  const [mario] = await db
    .insert(s.users)
    .values({ id: sid("user:mario@rossiimpianti.it"), email: "mario@rossiimpianti.it", name: "Mario Rossi", phone: "+393475550192", role: "partner", emailVerifiedAt: new Date() })
    .returning({ id: s.users.id });
  const rossiId = partnerIds.get("rossi-impianti")!;
  await db.insert(s.partnerMembers).values({ partnerId: rossiId, userId: mario.id, role: "owner" });

  // Lead di esempio per Rossi Impianti
  const idraulico = CATEGORIES.find((c) => c.slug === "idraulico")!;
  for (const l of ROSSI_LEADS) {
    const createdAt = new Date(now.getTime() - l.hoursAgo * HOUR);
    const serviceName = idraulico.services.find(([slug]) => slug === l.service)![1];
    const [lead] = await db
      .insert(s.leads)
      .values({
        partnerId: rossiId,
        categoryId: categoryIds.get("idraulico")!,
        serviceId: serviceIds.get(`idraulico/${l.service}`)!,
        municipalityId: l.municipality,
        requestType: serviceName,
        answers: l.answers.map(([label, value]) => ({ key: slugify(label), label, value })),
        description: l.description ?? l.summary,
        timing: l.timing,
        callbackSlot: l.slot,
        clientName: l.name,
        clientEmail: l.email,
        clientPhone: l.phone,
        privacyConsent: true,
        marketingConsent: false,
        status: l.status,
        charge: "quota",
        verifiedAt: createdAt,
        deliveredAt: createdAt,
        createdAt,
      })
      .returning({ id: s.leads.id });
    await db.insert(s.leadEvents).values([
      { leadId: lead.id, type: "verified", message: "Richiesta inviata e verificata con codice SMS", actor: "Cliente", createdAt },
      { leadId: lead.id, type: "delivered", message: "Notifica inviata via email e in Area Partner", actor: "Sistema", createdAt },
    ]);
  }

  // Una richiesta arrivata qualche ora fa, ancora da gestire
  const chiaraAt = new Date(now.getTime() - 7 * HOUR);
  const [chiara] = await db
    .insert(s.leads)
    .values({
      partnerId: rossiId,
      categoryId: categoryIds.get("idraulico")!,
      serviceId: serviceIds.get("idraulico/bagno")!,
      municipalityId: 28060,
      requestType: "Rifacimento bagno completo",
      answers: [
        { key: "immobile", label: "Tipo di immobile", value: "Appartamento" },
        { key: "mq", label: "Metri quadri interessati", value: "7" },
      ],
      description: "Vorrei rifare il bagno e spostare l'attacco della lavatrice.",
      timing: "Entro 3 mesi",
      callbackSlot: "18:00 – 20:00",
      clientName: "Chiara M.",
      clientEmail: "chiara.m@example.com",
      clientPhone: "+393405556677",
      privacyConsent: true,
      status: "new",
      charge: "quota",
      verifiedAt: chiaraAt,
      deliveredAt: chiaraAt,
      createdAt: chiaraAt,
    })
    .returning({ id: s.leads.id });
  await db.insert(s.leadEvents).values({
    leadId: chiara.id,
    type: "delivered",
    message: "Richiesta consegnata",
    actor: "Sistema",
    createdAt: chiaraAt,
  });

  // Statistiche di esempio per Rossi Impianti: 90 giorni di comparse, visite e clic, con un boost passato
  // (40–33 giorni fa) oltre a quello in corso, così il grafico mostra il salto nei giorni promossi.
  const pastBoostStart = new Date(now.getTime() - 40 * DAY);
  await db.insert(s.boosts).values({
    partnerId: rossiId,
    categoryId: categoryIds.get("idraulico")!,
    provinceId: PROVINCES.find((pr) => pr.slug === "padova")?.id ?? PROVINCES[0].id,
    startsAt: pastBoostStart,
    endsAt: new Date(pastBoostStart.getTime() + 7 * DAY),
    tokensSpent: 60,
  });
  const events: { partnerId: string; type: "impression" | "view" | "contact_click"; createdAt: Date }[] = [];
  for (let d = 89; d >= 0; d--) {
    const boosted = (d <= 40 && d > 33) || d <= 2;
    const weekend = [0, 6].includes(new Date(now.getTime() - d * DAY).getDay());
    const impressions = Math.round((22 + rand() * 14) * (boosted ? 2.4 : 1) * (weekend ? 0.6 : 1));
    for (let i = 0; i < impressions; i++) {
      const createdAt = new Date(now.getTime() - d * DAY - Math.floor(rand() * 12 * HOUR));
      events.push({ partnerId: rossiId, type: "impression", createdAt });
      if (rand() < 0.16) {
        events.push({ partnerId: rossiId, type: "view", createdAt: new Date(createdAt.getTime() + 60_000) });
        if (rand() < 0.28) events.push({ partnerId: rossiId, type: "contact_click", createdAt: new Date(createdAt.getTime() + 120_000) });
      }
    }
  }
  await insertChunks(db, s.profileEvents, events, 500);

  // Amministratore del gestionale (/admin) e richieste di assistenza di esempio
  const admin = await ensureDemoAdmin(db);
  const tickets = [
    {
      subject: "Fattura di ottobre",
      topic: "payments",
      channel: "partner_area" as const,
      status: "open" as const,
      requesterName: "Mario Rossi",
      requesterEmail: "mario@rossiimpianti.it",
      userId: mario.id,
      partnerId: rossiId,
      messages: [{ kind: "inbound" as const, hoursAgo: 5, author: "Mario Rossi", authorUserId: mario.id, body: "Buongiorno, non trovo la fattura dell'abbonamento di ottobre. Dove posso scaricarla?" }],
    },
    {
      subject: "Il professionista non mi ha richiamato",
      topic: "leads",
      channel: "web" as const,
      status: "waiting" as const,
      requesterName: "Giulia Verdi",
      requesterEmail: "giulia.verdi@example.com",
      userId: null,
      partnerId: null,
      messages: [
        { kind: "inbound" as const, hoursAgo: 30, author: "Giulia Verdi", authorUserId: null, body: "Ho mandato una richiesta per un elettricista tre giorni fa ma nessuno mi ha chiamato." },
        { kind: "note" as const, hoursAgo: 28, author: "Team geco", authorUserId: admin.id, body: "Sentito il partner: richiama domani mattina." },
        { kind: "reply" as const, hoursAgo: 27, author: "Team geco", authorUserId: admin.id, body: "Ciao Giulia, abbiamo sentito il professionista: ti richiama domani in mattinata. Facci sapere se non succede." },
      ],
    },
    {
      subject: "Collaborazione per la pubblicità locale",
      topic: "other",
      channel: "email" as const,
      status: "resolved" as const,
      requesterName: "Ufficio marketing",
      requesterEmail: "marketing@example.com",
      userId: null,
      partnerId: null,
      messages: [{ kind: "inbound" as const, hoursAgo: 96, author: "Ufficio marketing", authorUserId: null, body: "Salve, vorremmo proporvi una collaborazione per la pubblicità sulle radio locali." }],
    },
  ];
  for (const { messages, ...t } of tickets) {
    const last = new Date(now.getTime() - messages[messages.length - 1].hoursAgo * HOUR);
    const [ticket] = await db
      .insert(s.supportTickets)
      // Aperto da dentro l'account se il primo messaggio porta l'utente: solo questi compaiono nelle aree private.
      .values({ ...t, openedFromAccount: !!messages[0].authorUserId, lastMessageAt: last, createdAt: new Date(now.getTime() - messages[0].hoursAgo * HOUR) })
      .returning({ id: s.supportTickets.id });
    await db.insert(s.supportMessages).values(
      messages.map((m) => ({ ticketId: ticket.id, kind: m.kind, authorName: m.author, authorUserId: m.authorUserId, body: m.body, createdAt: new Date(now.getTime() - m.hoursAgo * HOUR) })),
    );
  }

  await seedAuthAccounts(db);
}

/**
 * Gli account di esempio anche in Supabase Auth, con lo stesso id (PIANO-SUPABASE-AUTH.md, fase 2). Si può ripetere:
 * db-prepare la chiama a ogni avvio, così anche un database già caricato li riceve. Senza Supabase (server di prova di
 * Kali) non fa niente.
 */
export async function seedAuthAccounts(db: PostgresJsDatabase<typeof s>) {
  // Password e chiave della verifica in due passaggi degli account di esempio sono pubbliche (demo.ts): solo sui
  // database in locale (sviluppo ed e2e), mai su un progetto online.
  if (!/@(127\.0\.0\.1|localhost)[:/]/.test(process.env.DATABASE_URL ?? "")) return;
  const auth = await ensureAuthUsers([
    { id: sid("user:admin"), email: ADMIN_DEMO_ACCOUNT.email, name: "Team geco", password: ADMIN_DEMO_ACCOUNT.password, emailConfirmed: true },
    { id: sid("user:mario@rossiimpianti.it"), email: DEMO_ACCOUNT.email, name: "Mario Rossi", password: DEMO_ACCOUNT.password, emailConfirmed: true },
  ]);
  if (auth) console.log(`[db] ${auth} account di esempio creati anche in Supabase Auth`);
  // Verifica in due passaggi dell'amministratore di esempio (obbligatoria per il gestionale), con la chiave nota di
  // demo.ts. Senza Supabase (server di prova di Kali) non c'è lo schema auth.
  if (supabaseAdmin()) {
    const adminId = sid("user:admin");
    await db.execute(sql`
      insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at, secret)
      select gen_random_uuid(), ${adminId}, 'GecoItalia (prova)', 'totp', 'verified', now(), now(), ${ADMIN_DEMO_TOTP_SECRET}
      where exists (select 1 from auth.users where id = ${adminId})
        and not exists (select 1 from auth.mfa_factors where user_id = ${adminId})`);
  }
}
