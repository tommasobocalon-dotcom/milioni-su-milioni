import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

/**
 * Email "Com'è andata?" ai clienti, sul database dei test end-to-end (geco_e2e): parte una volta sola per richiesta,
 * dopo 3 giorni dalla consegna e non oltre 14. Serve il database di `npm run dev` avviato; senza, il test viene saltato.
 */

vi.mock("server-only", () => ({}));

const URL_E2E = "postgres://postgres:postgres@127.0.0.1:54329/geco_e2e";
const postgres = (await import("postgres")).default;
const owner = postgres(URL_E2E, { max: 1, onnotice: () => {}, connect_timeout: 2 });
const UP = await owner`select 1`.then(
  () => true,
  () => false,
);

const DAY = 24 * 60 * 60 * 1000;

describe.skipIf(!UP)("email \"Com'è andata?\"", () => {
  let followUp: typeof import("./lead-follow-up");
  const now = new Date();
  const created: string[] = [];
  const sent: string[] = [];

  /** Una richiesta consegnata `daysAgo` giorni fa, copiata da una esistente. */
  async function deliveredLead(daysAgo: number, extra: Record<string, unknown> = {}) {
    const at = new Date(now.getTime() - daysAgo * DAY).toISOString();
    const [{ id }] = await owner<{ id: string }[]>`
      insert into leads
      select * from jsonb_populate_record(null::leads, (select to_jsonb(l) from leads l limit 1)
        || jsonb_build_object('id', gen_random_uuid(), 'delivered_at', ${at}::text, 'verified_at', ${at}::text,
             'charge', 'quota', 'report_status', null, 'follow_up_sent_at', null, 'follow_up_token', null, 'client_contacted', null,
             'client_answered_at', null)
        || ${owner.json(extra as never)})
      returning id`;
    created.push(id);
    return id;
  }

  const tokenOf = async (id: string) => (await owner<{ t: string | null }[]>`select follow_up_token as t from leads where id = ${id}`)[0].t;

  beforeAll(async () => {
    process.env.DATABASE_URL = URL_E2E;
    vi.doMock("@/lib/notify", () => ({
      sendEmail: async (_to: string, _subject: string, text: string) => {
        const token = text.match(/com-e-andata\/([0-9a-f]{64})/)?.[1];
        if (token) sent.push(token);
      },
    }));
    followUp = await import("./lead-follow-up");
  });

  afterAll(async () => {
    if (created.length) await owner`delete from leads where id in ${owner(created)}`;
    await owner.end();
  });

  it("scrive solo alle richieste consegnate da 3 a 14 giorni fa, una volta sola", async () => {
    const due = await deliveredLead(4);
    const tooRecent = await deliveredLead(1);
    const tooOld = await deliveredLead(20);
    const answered = await deliveredLead(5, { client_contacted: true, client_answered_at: now.toISOString() });
    const rejected = await deliveredLead(5, { report_status: "accepted" });

    await followUp.sendFollowUps(now);
    // Il link porta il codice segreto della richiesta, non il suo id.
    const dueToken = await tokenOf(due);
    expect(dueToken).toMatch(/^[0-9a-f]{64}$/);
    expect(sent).toContain(dueToken);
    for (const id of [tooRecent, tooOld, answered, rejected]) expect(await tokenOf(id)).toBeNull();

    sent.length = 0;
    await followUp.sendFollowUps(now);
    expect(sent).not.toContain(dueToken);
  });

  it("chi ha chiesto di non ricevere più l'email non la riceve", async () => {
    const token = "d4".repeat(32);
    const email = `non-scrivermi-${Date.now()}@example.com`;
    await deliveredLead(5, { follow_up_token: token, client_email: email });
    const due = await deliveredLead(4, { client_email: email });
    expect(await followUp.optOutFollowUps(token)).toBe(true);
    expect(await followUp.isOptedOut(token)).toBe(true);
    sent.length = 0;
    await followUp.sendFollowUps(now);
    expect(await tokenOf(due)).toBeNull();
    await owner`delete from follow_up_opt_outs where email = ${email}`;
  });

  it("salva la risposta del cliente solo sulle richieste consegnate", async () => {
    const token = "a1".repeat(32);
    const id = await deliveredLead(4, { follow_up_token: token });
    // L'id della richiesta lo conosce anche l'azienda: da solo non basta per rispondere.
    expect(await followUp.answerFollowUp(id, true)).toBe(false);
    expect(await followUp.answerFollowUp(token, false)).toBe(true);
    const [row] = await owner<{ client_contacted: boolean; client_answered_at: Date | null }[]>`
      select client_contacted, client_answered_at from leads where id = ${id}`;
    expect(row.client_contacted).toBe(false);
    expect(row.client_answered_at).not.toBeNull();

    const notDeliveredToken = "b2".repeat(32);
    await deliveredLead(4, { delivered_at: null, follow_up_token: notDeliveredToken });
    expect(await followUp.answerFollowUp(notDeliveredToken, true)).toBe(false);
  });
});
