import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

/**
 * "Vedi come l'azienda" sul database dei test end-to-end (geco_e2e): il link del gestionale si usa una volta sola e
 * diventa il codice del cookie, che vale solo fino alla scadenza. Serve il database di `npm run dev` avviato;
 * senza, il test viene saltato.
 */

vi.mock("server-only", () => ({}));

const URL_E2E = "postgres://postgres:postgres@127.0.0.1:54332/postgres";
const postgres = (await import("postgres")).default;
const owner = postgres(URL_E2E, { max: 1, onnotice: () => {}, connect_timeout: 2 });
const UP = await owner`select 1 from partner_views limit 1`.then(
  () => true,
  () => false,
);

describe.skipIf(!UP)("vista dell'Area Partner dal gestionale", () => {
  let view: typeof import("./partner-view");
  let partnerId: string;
  let adminId: string;

  beforeAll(async () => {
    process.env.DATABASE_URL = URL_E2E;
    view = await import("./partner-view");
    [{ id: partnerId }] = await owner<{ id: string }[]>`select id from partners limit 1`;
    [{ id: adminId }] = await owner<{ id: string }[]>`select id from users where role = 'admin' limit 1`;
  });

  afterAll(async () => {
    await owner`delete from partner_views where admin_id = ${adminId}`;
    await owner.end();
  });

  it("il link si usa una volta sola e il cookie apre l'azienda giusta", async () => {
    const link = await view.createPartnerView(adminId, partnerId);
    const cookie = await view.openPartnerView(link);
    expect(cookie).toBeTruthy();
    expect(cookie).not.toBe(link);
    expect(await view.openPartnerView(link)).toBeNull();
    // Il codice del link non vale come cookie.
    expect(await view.findPartnerView(link)).toBeNull();
    expect(await view.findPartnerView(cookie!)).toMatchObject({ partnerId, adminId });
  });

  it("scaduta l'ora, né link né cookie valgono più", async () => {
    const start = new Date();
    const later = new Date(start.getTime() + 61 * 60_000);
    const link = await view.createPartnerView(adminId, partnerId, start);
    const cookie = await view.openPartnerView(link, start);
    expect(await view.findPartnerView(cookie!, later)).toBeNull();
    expect(await view.openPartnerView(await view.createPartnerView(adminId, partnerId, start), later)).toBeNull();
  });

  it("tolto il ruolo di amministratore, la vista aperta non vale più", async () => {
    // Un utente che non è (più) amministratore, con una vista ancora entro l'ora.
    const [{ id: client }] = await owner<{ id: string }[]>`
      insert into users (email, name, role) values (${`ex-admin-${Date.now()}@example.com`}, 'Ex admin', 'client') returning id`;
    try {
      const cookie = await view.openPartnerView(await view.createPartnerView(client, partnerId));
      expect(cookie).toBeTruthy();
      expect(await view.findPartnerView(cookie!)).toBeNull();
    } finally {
      await owner`delete from users where id = ${client}`;
    }
  });

  it("chiusa la vista, il cookie non vale più", async () => {
    const cookie = await view.openPartnerView(await view.createPartnerView(adminId, partnerId));
    await view.closePartnerView(cookie!);
    expect(await view.findPartnerView(cookie!)).toBeNull();
  });
});
