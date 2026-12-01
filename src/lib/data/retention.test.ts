import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

/**
 * Tempi di conservazione dell'informativa privacy (applyRetention), sul database dei test end-to-end (geco_e2e):
 * richieste anonimizzate dopo 24 mesi, ticket chiusi cancellati dopo 24 mesi (10 anni se segnati come reclamo o
 * contestazione), registro di sicurezza cancellato dopo 6 mesi. Serve il database di `npm run dev` avviato.
 */

vi.mock("server-only", () => ({}));

const URL_E2E = "postgres://postgres:postgres@127.0.0.1:54329/geco_e2e";
const postgres = (await import("postgres")).default;
const owner = postgres(URL_E2E, { max: 1, onnotice: () => {}, connect_timeout: 2 });
const UP = await owner`select 1 from support_tickets where legal_hold limit 1`.then(
  () => true,
  () => false,
);

// Data vera di oggi: i dati di esempio sono recenti, quindi la pulizia tocca solo quelli creati qui, molto più vecchi.
const now = new Date();
const monthsAgo = (m: number) => {
  const d = new Date(now);
  d.setUTCMonth(d.getUTCMonth() - m);
  return d.toISOString();
};

describe.skipIf(!UP)("conservazione dei dati", () => {
  let retention: typeof import("./retention");
  const leadsCreated: string[] = [];
  const ticketsCreated: string[] = [];
  const tag = `conservazione-${Date.now()}`;

  async function lead(createdAt: string) {
    const [{ id }] = await owner<{ id: string }[]>`
      insert into leads
      select * from jsonb_populate_record(null::leads, (select to_jsonb(l) from leads l limit 1)
        || jsonb_build_object('id', gen_random_uuid(), 'created_at', ${createdAt}::text, 'client_name', 'Mario Bianchi',
             'client_email', ${`${tag}@example.com`}::text, 'client_phone', '+393330000000', 'description', 'Rifare il bagno',
             'follow_up_token', null))
      returning id`;
    leadsCreated.push(id);
    return id;
  }

  async function ticket(lastMessageAt: string, status: string, legalHold = false) {
    const [{ id }] = await owner<{ id: string }[]>`
      insert into support_tickets (subject, channel, requester_name, requester_email, status, legal_hold, last_message_at)
      values (${tag}, 'web', 'Cliente', ${`${tag}@example.com`}, ${status}, ${legalHold}, ${lastMessageAt})
      returning id`;
    ticketsCreated.push(id);
    return id;
  }

  async function log(action: string, createdAt: string) {
    await owner`insert into audit_logs (actor, action, entity, entity_id, created_at) values (${tag}, ${action}, 'ip', ${tag}, ${createdAt})`;
  }

  beforeAll(async () => {
    process.env.DATABASE_URL = URL_E2E;
    retention = await import("./retention");
  });

  afterAll(async () => {
    if (leadsCreated.length) await owner`delete from leads where id in ${owner(leadsCreated)}`;
    if (ticketsCreated.length) await owner`delete from support_tickets where id in ${owner(ticketsCreated)}`;
    await owner`delete from audit_logs where actor = ${tag}`;
    await owner.end();
  });

  it("applica i tempi dell'informativa e lascia stare il resto", async () => {
    const oldLead = await lead(monthsAgo(25));
    const recentLead = await lead(monthsAgo(23));
    const oldClosed = await ticket(monthsAgo(25), "resolved");
    const oldOpen = await ticket(monthsAgo(25), "open");
    const held = await ticket(monthsAgo(25), "resolved", true);
    const recentClosed = await ticket(monthsAgo(23), "resolved");
    await log("ip.login", monthsAgo(7));
    await log("auth.login_failed", monthsAgo(7));
    await log("ip.lead", monthsAgo(5));
    await log("partner.verification", monthsAgo(7));

    await retention.applyRetention(now);

    const leads = await owner<{ id: string; client_name: string; client_email: string; client_phone: string; description: string | null }[]>`
      select id, client_name, client_email, client_phone, description from leads where id in ${owner([oldLead, recentLead])}`;
    const byId = new Map(leads.map((l) => [l.id, l]));
    expect(byId.get(oldLead)).toMatchObject({ client_email: "", client_phone: "", description: null });
    expect(byId.get(oldLead)?.client_name).not.toBe("Mario Bianchi");
    expect(byId.get(recentLead)).toMatchObject({ client_name: "Mario Bianchi", client_email: `${tag}@example.com` });

    const tickets = (await owner<{ id: string }[]>`select id from support_tickets where id in ${owner(ticketsCreated)}`).map((t) => t.id);
    expect(tickets).not.toContain(oldClosed);
    expect(tickets).toEqual(expect.arrayContaining([oldOpen, held, recentClosed]));

    const logs = (await owner<{ action: string }[]>`select action from audit_logs where actor = ${tag}`).map((l) => l.action).sort();
    expect(logs).toEqual(["ip.lead", "partner.verification"]);
  });
});
