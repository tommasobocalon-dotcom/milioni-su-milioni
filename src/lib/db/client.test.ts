import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

/**
 * Ogni query e ogni transazione dell'app passa da waitUntil di Vercel (src/lib/db/client.ts), così l'istanza non viene
 * congelata a metà di una query (Sentry GECO-8, 16/12/2026). Sul database dei test end-to-end; senza, il test è saltato.
 */

vi.mock("server-only", () => ({}));

const URL_E2E = "postgres://postgres:postgres@127.0.0.1:54332/postgres";
const postgres = (await import("postgres")).default;
const probe = postgres(URL_E2E, { max: 1, onnotice: () => {}, connect_timeout: 2 });
const UP = await probe`select 1`.then(
  () => true,
  () => false,
);
await probe.end();

const CONTEXT = Symbol.for("@vercel/request-context");
const held: Promise<unknown>[] = [];

describe.skipIf(!UP)("client del database su Vercel", () => {
  let client: typeof import("./client");
  let schema: typeof import("./schema");

  beforeAll(async () => {
    process.env.DATABASE_URL = URL_E2E;
    (globalThis as Record<symbol, unknown>)[CONTEXT] = { get: () => ({ waitUntil: (p: Promise<unknown>) => held.push(p) }) };
    client = await import("./client");
    schema = await import("./schema");
  });

  afterAll(() => {
    delete (globalThis as Record<symbol, unknown>)[CONTEXT];
  });

  it("tiene viva l'istanza per ogni query e restituisce le righe come prima", async () => {
    const before = held.length;
    const rows = await client.db.select({ code: schema.provinces.code }).from(schema.provinces).limit(2);
    expect(rows).toHaveLength(2);
    expect(typeof rows[0].code).toBe("string");
    expect(held.length).toBeGreaterThan(before);
    await Promise.all(held);
  });

  it("dopo la query tiene viva l'istanza finché la connessione inattiva non si chiude", async () => {
    const before = held.length;
    await client.db.select({ id: schema.provinces.id }).from(schema.provinces).limit(1);
    const hold = held[before];
    const early = await Promise.race([hold.then(() => "liberata"), new Promise((r) => setTimeout(() => r("ancora viva"), 300))]);
    expect(early).toBe("ancora viva");
    await hold;
  });

  it("tiene viva l'istanza per tutta la transazione", async () => {
    const before = held.length;
    const count = await client.db.transaction(async (tx) => (await tx.select({ id: schema.provinces.id }).from(schema.provinces)).length);
    expect(count).toBeGreaterThan(0);
    expect(held.length).toBeGreaterThan(before);
  });

  it("senza fetch_types gli array delle colonne tornano come array", async () => {
    const [row] = await client.db.select({ aliases: schema.municipalities.aliases }).from(schema.municipalities).limit(1);
    expect(Array.isArray(row.aliases)).toBe(true);
  });

  it("un errore della query arriva a chi l'ha chiesta", async () => {
    await expect(client.db.execute("select * from tabella_che_non_esiste")).rejects.toThrow();
  });
});
