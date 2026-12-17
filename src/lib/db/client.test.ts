import { beforeAll, describe, expect, it, vi } from "vitest";

/**
 * Client del database con il driver `pg` (dal 17/12/2026, prima postgres.js): righe, array delle colonne, date,
 * transazioni ed errori come prima. Sul database dei test end-to-end; senza, il test è saltato.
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

describe.skipIf(!UP)("client del database", () => {
  let client: typeof import("./client");
  let schema: typeof import("./schema");

  beforeAll(async () => {
    process.env.DATABASE_URL = URL_E2E;
    client = await import("./client");
    schema = await import("./schema");
  });

  it("restituisce le righe", async () => {
    const rows = await client.db.select({ code: schema.provinces.code }).from(schema.provinces).limit(2);
    expect(rows).toHaveLength(2);
    expect(typeof rows[0].code).toBe("string");
  });

  it("gli array delle colonne tornano come array", async () => {
    const [row] = await client.db.select({ aliases: schema.municipalities.aliases }).from(schema.municipalities).limit(1);
    expect(Array.isArray(row.aliases)).toBe(true);
  });

  it("le date tornano come Date", async () => {
    const [row] = await client.db.select({ createdAt: schema.partners.createdAt }).from(schema.partners).limit(1);
    expect(row.createdAt).toBeInstanceOf(Date);
  });

  it("le transazioni funzionano", async () => {
    const count = await client.db.transaction(async (tx) => (await tx.select({ id: schema.provinces.id }).from(schema.provinces)).length);
    expect(count).toBeGreaterThan(0);
  });

  it("un errore della query arriva a chi l'ha chiesta", async () => {
    await expect(client.db.execute("select * from tabella_che_non_esiste")).rejects.toThrow();
  });
});
