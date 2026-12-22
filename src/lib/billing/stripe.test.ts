import { beforeEach, describe, expect, it, vi } from "vitest";
import type Stripe from "stripe";
import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { areaExtensions, boosts, partners, plans, stripeProcessed, subscriptions } from "@/lib/db/schema";
import { createPlanChangeSession, createSubscriptionCheckout, handleStripeEvent } from "./stripe";

const fake = vi.hoisted(() => ({
  db: { select: vi.fn(), insert: vi.fn(), update: vi.fn(), delete: vi.fn(), transaction: vi.fn() },
  txLock: vi.fn(),
  grantHome: vi.fn(),
  grantBoost: vi.fn(),
  grantExtensions: vi.fn(),
  unlock: vi.fn(),
  stripe: {
    checkout: { sessions: { list: vi.fn(), expire: vi.fn(), create: vi.fn(), retrieve: vi.fn() } },
    subscriptions: { list: vi.fn(), retrieve: vi.fn(), update: vi.fn() },
    subscriptionSchedules: { release: vi.fn() },
    coupons: { retrieve: vi.fn() },
    invoices: { listLineItems: vi.fn() },
    invoicePayments: { list: vi.fn() },
    paymentIntents: { retrieve: vi.fn() },
  },
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidateTag: vi.fn() }));
vi.mock("@/lib/db/client", () => ({ db: fake.db }));
vi.mock("@/lib/notify", () => ({ alertTeam: vi.fn() }));
vi.mock("@/lib/leads/service", () => ({
  lockBillingPartner: fake.txLock,
  grantHomeSponsor: fake.grantHome,
  grantSearchBoost: fake.grantBoost,
  grantAreaExtensions: fake.grantExtensions,
  unlockLeads: fake.unlock,
}));
vi.mock("stripe", () => ({
  default: class {
    static errors = { StripeCardError: class extends Error {}, StripeInvalidRequestError: class extends Error {} };
    constructor() { return fake.stripe; }
  },
}));

const partnerId = "6a4ca7ca-8463-4f4f-894b-eb8873b3fd7f";
const payer = { partnerId, email: "azienda@example.com", name: "Azienda" };
const partner = { customer: "cus_1", slug: "azienda", verification: "verified", suspendedByTeam: false };
const premium = { id: "premium-id", code: "premium", monthly: "price_premium_month", stripeMonthlyPriceId: "price_premium_month",
  stripeYearlyPriceId: "price_premium_year", monthlyPriceCents: 19900, yearlyPriceCents: 190800 };
const ledger = new Map<string, { key: string; createdAt: Date }>();
const dialect = new PgDialect();
const subscriptionWrites = vi.fn();
const writes = vi.fn();
let localSubscription: { customer: string; subscriptionId: string } | undefined;
let inTransaction: boolean;

async function* page<T>(...items: T[]) {
  yield* items;
}

function event(type: Stripe.Event.Type, object: object) {
  return handleStripeEvent({ type, data: { object } } as Stripe.Event);
}

function subscription(status = "active", invoiceStatus = "paid", billingReason = "subscription_create") {
  return {
    id: "sub_1", status, customer: "cus_1", metadata: { partnerId }, schedule: null,
    cancel_at_period_end: false, cancel_at: null,
    latest_invoice: { id: "in_1", status: invoiceStatus, amount_paid: 100, billing_reason: billingReason },
    items: { data: [{ id: "si_1", price: { id: "price_normal_month", lookup_key: "geco_normal_monthly" },
      current_period_start: 100, current_period_end: 200 }] },
  };
}

function invoice() {
  return {
    id: "in_1", status: "paid", amount_paid: 181780, billing_reason: "subscription_cycle", customer: "cus_1",
    parent: { subscription_details: { subscription: "sub_1", metadata: { partnerId, giftHomeDays: "30", giftHomePrice: "price_premium_year" } } },
  };
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_finta");
  vi.stubEnv("STRIPE_TAX_RATE_ID", "txr_finta");
  vi.stubEnv("LANCIO_SITO", "");
  ledger.clear();
  localSubscription = undefined;
  inTransaction = false;
  fake.db.transaction.mockImplementation(async (run) => {
    inTransaction = true;
    try {
      return await run(fake.db);
    } finally {
      inTransaction = false;
    }
  });
  fake.db.select.mockImplementation(() => ({
    from: (table: unknown) => {
      const query = {
        innerJoin: () => query,
        where: (where: SQL) => {
          const condition = dialect.sqlToQuery(where);
          let rows: unknown[] = [];
          if (table === partners) rows = [partner];
          if (table === plans) rows = [premium];
          if (table === subscriptions && localSubscription && !condition.params.includes(true)) rows = [localSubscription];
          if (table === stripeProcessed) {
            const key = String(condition.params[0]);
            rows = [...ledger.values()].filter((row) => condition.sql.includes(" like ")
              ? row.key.startsWith(key.slice(0, -1)) : row.key === key);
          }
          return Object.assign(Promise.resolve(rows), { limit: () => rows, for: () => rows });
        },
      };
      return query;
    },
  }));
  fake.db.insert.mockImplementation((table) => ({
    values: (values: { key: string } | { key: string }[]) => {
      const store = () => (Array.isArray(values) ? values : [values]).flatMap(({ key }) => {
        if (ledger.has(key)) return [];
        const row = { key, createdAt: new Date() };
        ledger.set(key, row);
        return [row];
      });
      if (table === stripeProcessed) {
        return {
          then: (resolve: (value: unknown) => void) => resolve(store()),
          returning: store,
          onConflictDoNothing: () => ({ returning: store }),
        };
      }
      return { onConflictDoUpdate: () => subscriptionWrites(values) };
    },
  }));
  fake.db.update.mockImplementation((table) => ({
    set: (values: object) => ({ where: (where: SQL) => writes(table, values, dialect.sqlToQuery(where).params) }),
  }));
  fake.db.delete.mockImplementation(() => ({
    where: (where: SQL) => ledger.delete(String(dialect.sqlToQuery(where).params[0])),
  }));
  fake.stripe.subscriptions.retrieve.mockResolvedValue(subscription());
  fake.stripe.checkout.sessions.list.mockImplementation(() => page());
  fake.stripe.subscriptions.list.mockImplementation(() => page());
  fake.stripe.coupons.retrieve.mockImplementation((id) => Promise.resolve({ id }));
  fake.stripe.invoicePayments.list.mockImplementation(() => page({ amount_paid: 100, payment: { type: "payment_intent" } }));
  fake.grantHome.mockResolvedValue({ id: "boost-home" });
  fake.grantBoost.mockResolvedValue({ id: "boost-search" });
  fake.grantExtensions.mockImplementation((_tx, _id, _provinces, _days, _now, ids) => { ids.push("estensione-a", "estensione-b"); });
});

describe("Checkout abbonamento", () => {
  it("fa scadere solo i Checkout abbonamento aperti prima di crearne un altro", async () => {
    fake.stripe.checkout.sessions.list.mockImplementation(() => page(
      { id: "cs_abbonamento", mode: "subscription", metadata: { partnerId } },
      { id: "cs_pacchetto", mode: "payment", metadata: { partnerId } },
    ));
    fake.stripe.checkout.sessions.create.mockResolvedValue({ url: "https://checkout.stripe.test/" });
    await expect(createSubscriptionCheckout(payer, "premium", "monthly")).resolves.toMatch(/checkout/);
    expect(fake.txLock).toHaveBeenCalledWith(fake.db, partnerId);
    expect(fake.stripe.checkout.sessions.expire).toHaveBeenCalledExactlyOnceWith("cs_abbonamento", {}, { idempotencyKey: "expire-checkout:cs_abbonamento" });
    expect(fake.stripe.checkout.sessions.expire).toHaveBeenCalledBefore(fake.stripe.checkout.sessions.create);
  });

  it("nessun periodo di prova: si paga subito, con la promo sulla sola prima fattura", async () => {
    fake.stripe.checkout.sessions.create.mockResolvedValue({ url: "https://checkout.stripe.test/" });
    await createSubscriptionCheckout(payer, "premium", "monthly");
    const [[params]] = fake.stripe.checkout.sessions.create.mock.calls;
    expect(params.subscription_data).not.toHaveProperty("trial_period_days");
    expect(params.discounts[0].coupon).toMatch(/-once$/);
  });

  it("rinuncia al nuovo Checkout se quello precedente si è appena concluso", async () => {
    fake.stripe.checkout.sessions.list.mockImplementation(() => page({ id: "cs_in_corso", mode: "subscription" }));
    fake.stripe.checkout.sessions.expire.mockRejectedValue(new Error("Sessione non più aperta"));
    fake.stripe.checkout.sessions.retrieve.mockResolvedValue({ status: "complete" });
    await expect(createSubscriptionCheckout(payer, "premium", "monthly")).rejects.toThrow("Hai già un abbonamento");
    expect(fake.stripe.checkout.sessions.create).not.toHaveBeenCalled();
  });
});

describe("Allineamento abbonamento", () => {
  it("aspetta l'incasso per chiudere il gratuito e sbloccare i contatti", async () => {
    const pending = subscription("active", "open");
    fake.stripe.subscriptions.retrieve.mockResolvedValueOnce(pending);
    await event("customer.subscription.updated", pending);
    expect(fake.txLock).toHaveBeenCalledBefore(fake.stripe.subscriptions.retrieve);
    expect(subscriptionWrites).toHaveBeenLastCalledWith(expect.objectContaining({ status: "activating" }));
    expect(writes).not.toHaveBeenCalledWith(subscriptions, expect.anything(), expect.anything());
    expect(fake.unlock).not.toHaveBeenCalled();

    const paid = invoice();
    await event("invoice.paid", { ...paid, parent: { subscription_details: { subscription: "sub_1", metadata: { partnerId } } } });
    expect(subscriptionWrites).toHaveBeenLastCalledWith(expect.objectContaining({ status: "active" }));
    expect(writes).toHaveBeenCalledWith(subscriptions, { status: "cancelled" }, expect.anything());
    expect(fake.unlock).toHaveBeenCalledExactlyOnceWith(fake.db, partnerId);
  });

  it("al rinnovo, con la fattura nuova ancora da incassare, la scheda resta online", async () => {
    // Stripe crea la fattura del rinnovo come bozza un'ora prima dell'addebito (con SEPA l'incasso dura giorni).
    const renewing = subscription("active", "draft", "subscription_cycle");
    fake.stripe.subscriptions.retrieve.mockResolvedValueOnce(renewing);
    await event("customer.subscription.updated", renewing);
    expect(subscriptionWrites).toHaveBeenLastCalledWith(expect.objectContaining({ status: "active" }));
  });

  it("rilegge dopo il lock e ignora un vecchio evento che indicava attivo", async () => {
    fake.stripe.subscriptions.retrieve.mockResolvedValueOnce(subscription("canceled"));
    await event("customer.subscription.updated", subscription());
    expect(fake.txLock).toHaveBeenCalledBefore(fake.stripe.subscriptions.retrieve);
    expect(subscriptionWrites).toHaveBeenLastCalledWith(expect.objectContaining({ status: "cancelled" }));
    expect(fake.unlock).not.toHaveBeenCalled();
  });
});

describe("Cambio piano", () => {
  beforeEach(() => { localSubscription = { customer: "cus_1", subscriptionId: "sub_1" }; });

  it("mantiene la discesa in caso di esito incerto e riprova con la stessa chiave", async () => {
    const original = { ...subscription(), schedule: "sub_sched_1" };
    fake.stripe.subscriptions.retrieve.mockResolvedValue(original);
    fake.stripe.subscriptions.update.mockImplementationOnce(async () => {
      expect(inTransaction).toBe(true);
      expect([...ledger.keys()]).toEqual([expect.stringContaining(`change-promo-pending:${partnerId}:`)]);
      throw new Error("Connessione interrotta");
    });
    await expect(createPlanChangeSession(partnerId, "premium", "monthly")).rejects.toThrow("Connessione interrotta");
    expect(fake.stripe.subscriptionSchedules.release).not.toHaveBeenCalled();

    fake.stripe.subscriptions.update.mockImplementationOnce(async (_id, params) => ({
      ...original,
      metadata: { partnerId, ...params.metadata },
      items: { data: [{ ...original.items.data[0], price: { id: "price_premium_month", lookup_key: "geco_premium_monthly" } }] },
    }));
    await expect(createPlanChangeSession(partnerId, "premium", "monthly")).resolves.toContain("pagamento=cambio");
    const [first, second] = fake.stripe.subscriptions.update.mock.calls;
    expect(second).toEqual(first);
    expect(fake.stripe.subscriptionSchedules.release).toHaveBeenCalledAfter(fake.stripe.subscriptions.update);
    expect([...ledger.keys()]).toEqual([`change-promo:${partnerId}`]);
  });

  it("rifiuta il piano corrente senza toccare la discesa", async () => {
    const current = subscription("trialing");
    current.items.data[0].price = { id: "price_premium_month", lookup_key: "geco_premium_monthly" };
    fake.stripe.subscriptions.retrieve.mockResolvedValue({ ...current, schedule: "sub_sched_1" });
    await expect(createPlanChangeSession(partnerId, "premium", "monthly")).rejects.toThrow("È già il tuo piano");
    expect(fake.stripe.subscriptionSchedules.release).not.toHaveBeenCalled();
    expect(fake.stripe.subscriptions.update).not.toHaveBeenCalled();
  });
});

describe("Regalo Premium", () => {
  it("richiede la riga del Premium annuale scontato e un incasso Stripe", async () => {
    const paid = invoice();
    const line = {
      amount: 190800,
      parent: { subscription_item_details: { proration: false } },
      pricing: { price_details: { price: "price_normal_month" } },
      discount_amounts: [{ amount: 41800, discount: { source: { coupon: "geco-promo-premium-yearly-41800" } } }],
    };
    fake.stripe.invoices.listLineItems.mockImplementationOnce(() => page(line));
    await event("invoice.paid", paid);
    expect(fake.grantHome).not.toHaveBeenCalled();

    line.pricing.price_details.price = "price_premium_year";
    fake.stripe.invoices.listLineItems.mockImplementation(() => page(line));
    fake.stripe.invoicePayments.list.mockImplementationOnce(() => page({ amount_paid: 100, payment: { type: "payment_record" } }));
    await event("invoice.paid", paid);
    expect(fake.grantHome).not.toHaveBeenCalled();

    await event("invoice.paid", paid);
    await event("invoice.paid", paid);
    expect(fake.grantHome).toHaveBeenCalledExactlyOnceWith(fake.db, partnerId, 30);
  });
});

describe("Storno pacchetti", () => {
  it.each([
    { kind: "home_sponsor", packageCode: "home-7", table: boosts, ids: ["boost-home"] },
    { kind: "search_boost", packageCode: "search-24", table: boosts, ids: ["boost-search"] },
    { kind: "area_extension", provinceIds: "1,2", table: areaExtensions, ids: ["estensione-a", "estensione-b"] },
  ])("revoca solo le righe acquistate con $kind, una volta sola", async ({ table, ids, ...metadata }) => {
    const payment_intent = "pi_1";
    fake.stripe.paymentIntents.retrieve.mockResolvedValue({ metadata: { ...metadata, partnerId } });
    await event("checkout.session.completed", {
      id: "cs_1", mode: "payment", payment_status: "paid", payment_intent, metadata: { ...metadata, partnerId },
    });
    await event("charge.refunded", { payment_intent });
    await event("charge.dispute.created", { payment_intent });
    expect(writes).toHaveBeenCalledExactlyOnceWith(table, expect.objectContaining({ endsAt: expect.any(Date) }), expect.arrayContaining(ids));
  });

  it("ignora il Checkout pagato se la contestazione è arrivata prima", async () => {
    const metadata = { kind: "home_sponsor", partnerId, packageCode: "home-7" };
    const payment_intent = "pi_2";
    fake.stripe.paymentIntents.retrieve.mockResolvedValue({ metadata });
    await event("charge.dispute.created", { payment_intent });
    await event("checkout.session.async_payment_succeeded", {
      id: "cs_2", mode: "payment", payment_status: "paid", payment_intent, metadata,
    });
    expect(fake.grantHome).not.toHaveBeenCalled();
  });
});
