import { afterAll, describe, expect, it, vi } from "vitest";

/**
 * Anti forza bruta per email (reserveLoginAttempt) sul database dei test end-to-end: al massimo 10 password in 15
 * minuti arrivano a Supabase, anche con tante richieste nello stesso istante. Serve il Supabase degli e2e avviato.
 */

vi.mock("server-only", () => ({}));

const URL_E2E = "postgres://postgres:postgres@127.0.0.1:54332/postgres";
const postgres = (await import("postgres")).default;
const owner = postgres(URL_E2E, { max: 1, onnotice: () => {}, connect_timeout: 2 });
const UP = await owner`select 1 from audit_logs limit 1`.then(
  () => true,
  () => false,
);

describe.skipIf(!UP)("reserveLoginAttempt", async () => {
  vi.stubEnv("DATABASE_URL", URL_E2E);
  const { reserveLoginAttempt, releaseLoginAttempt, FAILED_LIMIT } = await import("./login-attempts");
  const emails: string[] = [];
  const fresh = () => {
    const e = `forza-bruta-${crypto.randomUUID()}@esempio.it`;
    emails.push(e);
    return e;
  };

  afterAll(async () => {
    await owner`delete from audit_logs where entity = 'login' and entity_id in ${owner(emails)}`;
    await owner.end();
  });

  it("dopo 10 tentativi sbagliati ferma l'11°", async () => {
    const email = fresh();
    const ns: number[] = [];
    for (let i = 0; i < FAILED_LIMIT.attempts; i++) ns.push((await reserveLoginAttempt(email))!.n);
    expect(ns).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(await reserveLoginAttempt(email)).toBeNull();
  });

  it("con 40 richieste nello stesso istante ne passano al massimo 10", async () => {
    const email = fresh();
    const results = await Promise.all(Array.from({ length: 40 }, () => reserveLoginAttempt(email)));
    expect(results.filter(Boolean).length).toBeLessThanOrEqual(FAILED_LIMIT.attempts);
    // Le richieste fermate non allungano il blocco: restano solo le righe dei tentativi passati.
    const [{ n }] = await owner`select count(*)::int as n from audit_logs where entity = 'login' and entity_id = ${email}`;
    expect(n).toBe(results.filter(Boolean).length);
  });

  it("un tentativo liberato (password giusta) non conta", async () => {
    const email = fresh();
    const first = await reserveLoginAttempt(email);
    await releaseLoginAttempt(first!.id);
    expect((await reserveLoginAttempt(email))!.n).toBe(1);
  });
});
