import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const inserted: unknown[] = [];
vi.mock("@/lib/db/client", () => ({ db: { insert: () => ({ values: async (v: unknown) => void inserted.push(v) }) } }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" }) }));
const alertTeam = vi.fn(async () => {});
vi.mock("@/lib/notify", () => ({ alertTeam }));

/** Account trappola: chi prova a usarli è un intruso, il team riceve un allarme con IP e punto di ingresso. */
describe("springTrap", () => {
  beforeEach(() => {
    inserted.length = 0;
    alertTeam.mockClear();
  });
  afterEach(() => vi.unstubAllEnvs());

  it("su un'email trappola registra il tentativo e avvisa il team", async () => {
    vi.stubEnv("TRAP_EMAILS", "admin@esempio.it, root@esempio.it");
    const { springTrap } = await import("./trap");
    await springTrap("root@esempio.it", "accesso");
    expect(inserted).toEqual([expect.objectContaining({ actor: "203.0.113.7", action: "auth.trap", entityId: "root@esempio.it", data: { where: "accesso" } })]);
    expect(alertTeam).toHaveBeenCalledOnce();
    expect(String((alertTeam.mock.calls[0] as unknown[])[1])).toContain("203.0.113.7");
  });

  it("con un'email normale o senza TRAP_EMAILS non fa niente", async () => {
    vi.stubEnv("TRAP_EMAILS", "admin@esempio.it");
    const { springTrap } = await import("./trap");
    await springTrap("mario@esempio.it", "accesso");
    vi.stubEnv("TRAP_EMAILS", "");
    await springTrap("admin@esempio.it", "accesso");
    expect(inserted).toEqual([]);
    expect(alertTeam).not.toHaveBeenCalled();
  });
});
