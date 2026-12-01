import "server-only";
import { randomBytes } from "node:crypto";
import { and, count, desc, eq, gte, isNotNull, lt, ne, sql } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { boosts, dailySalts, leads, municipalities, profileEvents, services } from "@/lib/db/schema";
import { dayKeys, fillDaily, romeDay, type StatsPeriod } from "@/lib/domain/stats";
import type { BrowserEventType } from "@/lib/domain/track-event";

type ProfileEventType = (typeof profileEvents.$inferInsert)["type"];

let saltCache: { day: string; salt: string } | null = null;

/**
 * Sale casuale del giorno italiano per l'impronta dei visitatori (visitorKey): uno solo per tutte le istanze del server,
 * salvato nel database. Il primo uso del giorno lo crea e cancella quelli dei giorni prima: l'impronta di ieri non si
 * può più ricalcolare, quindi non è un dato personale (informativa privacy, "Statistiche delle schede").
 */
export async function visitorSalt(now = new Date()): Promise<string> {
  const day = romeDay(now);
  if (saltCache?.day === day) return saltCache.salt;
  await db.insert(dailySalts).values({ day, salt: randomBytes(32).toString("hex") }).onConflictDoNothing();
  await db.delete(dailySalts).where(lt(dailySalts.day, day));
  const [row] = await db.select({ salt: dailySalts.salt }).from(dailySalts).where(eq(dailySalts.day, day));
  saltCache = { day, salt: row.salt };
  return row.salt;
}

// ponytail: conta anche i bot; filtrare per user agent quando le statistiche diventano un criterio di fatturazione.
export async function recordProfileEvents(partnerIds: string[], type: ProfileEventType) {
  if (partnerIds.length === 0) return;
  await db.insert(profileEvents).values(partnerIds.map((partnerId) => ({ partnerId, type })));
}

/**
 * Visita o apertura del modulo dal browser (/api/evento): scritta solo se lo stesso visitatore (visitorKey, che cambia
 * ogni giorno) non l'ha già fatta per questa azienda, così ricaricare la pagina non gonfia le statistiche.
 */
export async function recordBrowserEvent(partnerId: string, type: BrowserEventType, visitor: string) {
  // In fila per visitatore: due richieste nello stesso istante non passano entrambe il "not exists".
  await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`evento:${partnerId}:${type}:${visitor}`}))`);
    await tx.execute(sql`
      insert into ${profileEvents} (partner_id, type, visitor)
      select ${partnerId}, ${type}, ${visitor}
      where not exists (
        select 1 from ${profileEvents}
        where partner_id = ${partnerId} and type = ${type} and visitor = ${visitor}
      )`);
  });
}

const romeDaySql = (col: typeof profileEvents.createdAt | typeof leads.createdAt) =>
  sql<string>`to_char(${col} at time zone 'Europe/Rome', 'YYYY-MM-DD')`;

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

export type StatsSeries = { impressions: number[]; views: number[]; contactClicks: number[]; leads: number[] };

/**
 * Statistiche della scheda negli ultimi `days` giorni, con i totali del periodo precedente
 * della stessa durata per il confronto. L'id del partner arriva sempre dalla sessione.
 */
export async function getPartnerStats(partnerId: string, now: Date, days: StatsPeriod) {
  // Periodo + quello precedente, e almeno 90 giorni per misurare l'effetto dei boost passati.
  const span = Math.max(days * 2, 90);
  const keys = dayKeys(now, span);
  // Un giorno di margine per il fuso orario: le righe fuori dai giorni elencati le scarta fillDaily.
  const since = new Date(Date.parse(keys[0]) - 86_400_000);
  const current = keys.slice(span - days);
  const visibleLeads = and(eq(leads.partnerId, partnerId), isNotNull(leads.deliveredAt), ne(leads.charge, "duplicate"));
  const inPeriod = and(visibleLeads, gte(leads.createdAt, since), gte(romeDaySql(leads.createdAt), current[0]));

  const [eventRows, leadRows, byStatus, byPlace, byService, boostRows] = await Promise.all([
    db
      .select({ type: profileEvents.type, day: romeDaySql(profileEvents.createdAt), n: count() })
      .from(profileEvents)
      .where(and(eq(profileEvents.partnerId, partnerId), gte(profileEvents.createdAt, since)))
      .groupBy(profileEvents.type, romeDaySql(profileEvents.createdAt)),
    db
      .select({ day: romeDaySql(leads.createdAt), n: count() })
      .from(leads)
      .where(and(visibleLeads, gte(leads.createdAt, since)))
      .groupBy(romeDaySql(leads.createdAt)),
    db.select({ status: leads.status, n: count() }).from(leads).where(inPeriod).groupBy(leads.status),
    db
      .select({ label: municipalities.name, n: count() })
      .from(leads)
      .innerJoin(municipalities, eq(municipalities.id, leads.municipalityId))
      .where(inPeriod)
      .groupBy(municipalities.name)
      .orderBy(desc(count()), municipalities.name)
      .limit(5),
    db
      .select({ label: sql<string>`coalesce(${services.name}, ${leads.requestType})`, n: count() })
      .from(leads)
      .leftJoin(services, eq(services.id, leads.serviceId))
      .where(inPeriod)
      .groupBy(sql`coalesce(${services.name}, ${leads.requestType})`)
      .orderBy(desc(count()))
      .limit(5),
    db
      .select({ id: boosts.id, placement: boosts.placement, startsAt: boosts.startsAt, endsAt: boosts.endsAt, tokensSpent: boosts.tokensSpent })
      .from(boosts)
      .where(eq(boosts.partnerId, partnerId))
      .orderBy(desc(boosts.startsAt))
      .limit(10),
  ]);

  const daily = (type: ProfileEventType) =>
    fillDaily(
      eventRows.filter((r) => r.type === type),
      keys,
    );
  const all: StatsSeries = {
    impressions: daily("impression"),
    views: daily("view"),
    contactClicks: daily("contact_click"),
    leads: fillDaily(leadRows, keys),
  };
  const split = <T extends Record<string, number[]>>(s: T, from: number, to: number) =>
    Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v.slice(from, to)])) as T;
  const series = split(all, span - days, span);
  const previous = split(all, span - days * 2, span - days);
  const totals = (s: StatsSeries) => ({
    impressions: sum(s.impressions),
    views: sum(s.views),
    contactClicks: sum(s.contactClicks),
    leads: sum(s.leads),
  });

  return {
    days: current,
    /** Ultimi 90 giorni (o più), per stimare l'effetto dei boost. */
    history: { days: keys.slice(-90), views: all.views.slice(-90) },
    series,
    totals: totals(series),
    previousTotals: totals(previous),
    leadsByStatus: Object.fromEntries(byStatus.map((r) => [r.status, r.n])) as Partial<Record<(typeof byStatus)[number]["status"], number>>,
    topPlaces: byPlace,
    topServices: byService,
    boosts: boostRows.map((b) => ({ ...b, active: b.startsAt <= now && b.endsAt > now, upcoming: b.startsAt > now })),
  };
}

export type PartnerStats = Awaited<ReturnType<typeof getPartnerStats>>;
