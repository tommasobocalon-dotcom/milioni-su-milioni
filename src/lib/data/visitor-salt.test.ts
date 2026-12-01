import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

/**
 * Sale del giorno per l'impronta dei visitatori, sul database dei test end-to-end (geco_e2e): uguale per tutto il
 * giorno, nuovo il giorno dopo, e quello di ieri non esiste più. Serve il database di `npm run dev` avviato.
 */

vi.mock("server-only", () => ({}));

const URL_E2E = "postgres://postgres:postgres@127.0.0.1:54329/geco_e2e";
const postgres = (await import("postgres")).default;
const owner = postgres(URL_E2E, { max: 1, onnotice: () => {}, connect_timeout: 2 });
const UP = await owner`select 1 from daily_salts limit 1`.then(
  () => true,
  () => false,
);

describe.skipIf(!UP)("sale giornaliero delle statistiche", () => {
  let stats: typeof import("./stats");

  beforeAll(async () => {
    process.env.DATABASE_URL = URL_E2E;
    stats = await import("./stats");
  });

  afterAll(async () => {
    await owner`delete from daily_salts where day like '2031-%'`;
    await owner.end();
  });

  it("stesso sale per tutto il giorno, nuovo il giorno dopo, e quello di ieri si cancella", async () => {
    const monday = new Date("2031-03-03T09:00:00Z");
    const later = new Date("2031-03-03T20:00:00Z");
    const tuesday = new Date("2031-03-04T09:00:00Z");
    const a = await stats.visitorSalt(monday);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(await stats.visitorSalt(later)).toBe(a);
    const b = await stats.visitorSalt(tuesday);
    expect(b).not.toBe(a);
    const rows = await owner<{ day: string }[]>`select day from daily_salts where day like '2031-%'`;
    expect(rows.map((r) => r.day)).toEqual(["2031-03-04"]);
  });
});
