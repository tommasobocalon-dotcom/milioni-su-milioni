import { describe, expect, it, vi } from "vitest";
import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { subscriptions } from "@/lib/db/schema";
import { syncFreePlan, unlockLeads, type Tx } from "@/lib/leads/service";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/client", () => ({ db: {} }));

const dialect = new PgDialect();
const partnerId = "6a4ca7ca-8463-4f4f-894b-eb8873b3fd7f";

describe("Concorrenza tra piano gratuito e incasso", () => {
  it("blocca l'azienda prima della lettura e riattiva solo un gratuito ancora sospeso", async () => {
    const execute = vi.fn();
    const select = vi.fn()
      .mockReturnValueOnce({ from: () => ({ where: () => [{ id: "sub_gratuito", status: "suspended" }] }) })
      .mockReturnValueOnce({ from: () => ({ where: () => [{ n: 2 }] }) });
    const where = vi.fn((_condition: SQL) => ({ returning: () => [] }));
    const update = vi.fn(() => ({ set: () => ({ where }) }));
    const tx = { execute, update, select } as unknown as Tx;

    await expect(syncFreePlan(tx, partnerId)).resolves.toBe(false);
    expect(execute).toHaveBeenCalledBefore(select);
    expect(dialect.sqlToQuery(execute.mock.calls[0][0])).toMatchObject({
      sql: "select pg_advisory_xact_lock(hashtext($1))", params: [partnerId],
    });
    expect(update).toHaveBeenCalledExactlyOnceWith(subscriptions);
    expect(dialect.sqlToQuery(where.mock.calls[0][0]).params).toEqual(["sub_gratuito", "suspended"]);
  });

  it("non aspetta una richiesta già bloccata dalla moderazione", async () => {
    const conflict = new Error("Richiesta bloccata");
    const lockRow = vi.fn().mockRejectedValue(conflict);
    const select = vi.fn(() => ({ from: () => ({ where: () => ({ for: lockRow }) }) }));
    const update = vi.fn();
    const tx = { select, update } as unknown as Tx;

    await expect(unlockLeads(tx, partnerId)).rejects.toBe(conflict);
    expect(lockRow).toHaveBeenCalledExactlyOnceWith("update", { noWait: true });
    expect(update).not.toHaveBeenCalled();
  });
});
