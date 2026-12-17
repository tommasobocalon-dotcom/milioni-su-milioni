import "server-only";
import { randomUUID } from "node:crypto";
import { revalidateTag } from "next/cache";
import { and, eq, gt, inArray, isNotNull, isNull, like, or, sql } from "drizzle-orm";
import Stripe from "stripe";
import { db } from "@/lib/db/client";
import { areaExtensions, boosts, partners, plans, provinces, stripeProcessed, subscriptions } from "@/lib/db/schema";
import { accountStatusFrom, cancellationDate, areaExtensionFromCheckout, listingStatus, homeSponsorFromCheckout, searchBoostFromCheckout, periodFromItems, planFromLookupKey, planLookupKey, subscriptionStatusFromStripe, TRIAL_DAYS } from "@/lib/domain/billing";
import { AREA_EXTENSION_OFFER, changePromo, HOME_SPONSOR_PACKAGES, homeSponsorPrice, launchDate, planPromo, provinceIdsFrom, SEARCH_BOOST_PACKAGES } from "@/lib/domain/offers";
import { grantAreaExtensions, grantHomeSponsor, grantSearchBoost, lockBillingPartner, unlockLeads, type Tx } from "@/lib/leads/service";
import { alertTeam } from "@/lib/notify";

/**
 * Stripe Billing e Checkout (PRD §7, §13.1). Le azioni creano solo le sessioni di pagamento: abbonamenti e
 * pacchetti cambiano quando Stripe conferma l'incasso, via webhook o rileggendo la sessione al ritorno dal Checkout.
 */

let client: Stripe | undefined;

export const stripeConfigured = () => !!process.env.STRIPE_SECRET_KEY;

export function stripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("STRIPE_SECRET_KEY non impostata");
  client ??= new Stripe(key);
  return client;
}

const idOf = (v: string | { id: string } | null | undefined) => (typeof v === "string" ? v : (v?.id ?? null));

const appUrl = () => process.env.APP_URL ?? "http://localhost:3000";

/** Carta e addebito SEPA (decisione del 26/10/2026), tra quelli attivi nel Dashboard: niente Klarna, Satispay… */
const PAYMENT_METHODS: Stripe.Checkout.SessionCreateParams.AllowedPaymentMethodType[] = ["card", "sepa_debit"];

let vatRateId: string | undefined;

/**
 * IVA 22% applicata a ogni addebito: l'aliquota creata da `npm run stripe:setup` (metadato geco=iva22),
 * cercata in Stripe la prima volta. STRIPE_TAX_RATE_ID, se impostata, ha la precedenza.
 */
async function taxRates(): Promise<string[] | undefined> {
  if (process.env.STRIPE_TAX_RATE_ID) return [process.env.STRIPE_TAX_RATE_ID];
  vatRateId ??= (await stripe().taxRates.list({ active: true, limit: 100 })).data.find((r) => r.metadata?.geco === "iva22")?.id;
  return vatRateId ? [vatRateId] : undefined;
}

/** Prezzo Stripe del piano: l'id salvato nel database o, se manca, quello con la lookup_key del piano. */
async function planPrice(plan: { code: string; stripeMonthlyPriceId: string | null; stripeYearlyPriceId: string | null }, period: "monthly" | "yearly") {
  const saved = period === "yearly" ? plan.stripeYearlyPriceId : plan.stripeMonthlyPriceId;
  if (saved) return saved;
  return (await stripe().prices.list({ lookup_keys: [planLookupKey(plan.code, period)], active: true, limit: 1 })).data[0]?.id ?? null;
}

/** Errore da mostrare al partner così com'è. */
export class BillingError extends Error {}

type Payer = { partnerId: string; email: string; name: string };

/** Cliente Stripe del partner, creato al primo pagamento. */
async function customerFor({ partnerId, email, name }: Payer, tx: Tx | typeof db = db): Promise<string> {
  const [p] = await tx
    .select({ customer: partners.stripeCustomerId, businessName: partners.businessName, vat: partners.vatNumber })
    .from(partners)
    .where(eq(partners.id, partnerId));
  if (p?.customer) return p.customer;
  // La chiave di idempotenza evita due clienti se il partner preme due volte.
  const customer = await stripe().customers.create(
    {
      email,
      name: p?.businessName ?? name,
      metadata: { partnerId, vatNumber: p?.vat ?? "" },
      preferred_locales: ["it"],
      // Partita IVA (11 cifre, già controllata alla registrazione): compare su ricevute e fatture Stripe.
      ...(p?.vat && /^\d{11}$/.test(p.vat) ? { tax_id_data: [{ type: "eu_vat" as const, value: `IT${p.vat}` }] } : {}),
    },
    { idempotencyKey: `customer:${partnerId}` },
  );
  await tx.update(partners).set({ stripeCustomerId: customer.id }).where(eq(partners.id, partnerId));
  return customer.id;
}

/** Pacchetto a pagamento unico (logo in Home, boost nella ricerca): una riga con IVA, ricevuta e fattura per email. */
async function packageCheckout(payer: Payer, p: { kind: string; code: string; name: string; cents: number; back: string }): Promise<string> {
  const metadata = { kind: p.kind, partnerId: payer.partnerId, packageCode: p.code };
  const session = await stripe().checkout.sessions.create({
    mode: "payment",
    customer: await customerFor(payer),
    locale: "it",
    allowed_payment_method_types: PAYMENT_METHODS,
    line_items: [{ quantity: 1, tax_rates: await taxRates(), price_data: { currency: "eur", unit_amount: p.cents, product_data: { name: p.name } } }],
    metadata,
    payment_intent_data: { metadata },
    invoice_creation: { enabled: true, invoice_data: { metadata } },
    success_url: `${appUrl()}/api/stripe/ritorno?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${appUrl()}/area-partner/sponsorizzazioni#${p.back}`,
  });
  if (!session.url) throw new Error("Stripe non ha restituito l'indirizzo del Checkout");
  return session.url;
}

/** Logo in evidenza in Home per 7 o 30 giorni, pagato in euro (prezzo promo nei primi 6 mesi dal lancio). */
export async function createHomeSponsorCheckout(payer: Payer, packageCode: string): Promise<string> {
  const pkg = HOME_SPONSOR_PACKAGES.find((p) => p.code === packageCode);
  if (!pkg) throw new BillingError("Pacchetto non valido");
  const price = homeSponsorPrice(pkg, new Date(), launchDate());
  const name = `Logo in evidenza in Home · ${pkg.days} giorni${price.promo ? " (promo lancio)" : ""}`;
  return packageCheckout(payer, { kind: "home_sponsor", code: pkg.code, name, cents: price.cents, back: "home" });
}

/** Boost "Sponsorizzato nella ricerca" per 24 o 48 ore, pagato in euro. */
export async function createSearchBoostCheckout(payer: Payer, packageCode: string): Promise<string> {
  const pkg = SEARCH_BOOST_PACKAGES.find((p) => p.code === packageCode);
  if (!pkg) throw new BillingError("Pacchetto non valido");
  return packageCheckout(payer, { kind: "search_boost", code: pkg.code, name: `Sponsorizzato nella ricerca · ${pkg.hours} ore`, cents: pkg.priceCents, back: "boost" });
}

/** Estensione territoriale: 49 € + IVA per ogni provincia scelta, per 30 giorni. */
export async function createAreaExtensionCheckout(payer: Payer, ids: number[]): Promise<string> {
  const valid = provinceIdsFrom(ids);
  const chosen = valid ? await db.select({ id: provinces.id, name: provinces.name }).from(provinces).where(inArray(provinces.id, valid)) : [];
  if (chosen.length === 0) throw new BillingError("Scegli almeno una provincia");
  const metadata = { kind: "area_extension", partnerId: payer.partnerId, provinceIds: chosen.map((p) => p.id).join(",") };
  const session = await stripe().checkout.sessions.create({
    mode: "payment",
    customer: await customerFor(payer),
    locale: "it",
    allowed_payment_method_types: PAYMENT_METHODS,
    line_items: [
      {
        quantity: chosen.length,
        tax_rates: await taxRates(),
        price_data: {
          currency: "eur",
          unit_amount: AREA_EXTENSION_OFFER.priceCents,
          product_data: {
            name: `Estensione territoriale · ${AREA_EXTENSION_OFFER.days} giorni per provincia`,
            description: chosen.map((p) => `Provincia di ${p.name}`).join(", ").slice(0, 500),
          },
        },
      },
    ],
    metadata,
    payment_intent_data: { metadata },
    invoice_creation: { enabled: true, invoice_data: { metadata } },
    success_url: `${appUrl()}/api/stripe/ritorno?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${appUrl()}/area-partner/sponsorizzazioni#estensione`,
  });
  if (!session.url) throw new Error("Stripe non ha restituito l'indirizzo del Checkout");
  return session.url;
}

/**
 * Sconto Stripe della promo sul primo pagamento del piano. Dura un mese da quando si applica: copre la prima fattura
 * dopo i 7 giorni di prova, mentre con "once" lo consumerebbe la fattura a 0 € della prova. L'id contiene l'importo,
 * così se cambia la promo nasce un coupon nuovo.
 */
async function promoCoupon(planCode: string, period: "monthly" | "yearly", amountOffCents: number, duration: "repeating" | "once" = "repeating"): Promise<string> {
  const id = `geco-promo-${planCode}-${period}-${amountOffCents}${duration === "once" ? "-once" : ""}`;
  try {
    return (await stripe().coupons.retrieve(id)).id;
  } catch (err) {
    if (!(err instanceof Stripe.errors.StripeInvalidRequestError && err.code === "resource_missing")) throw err;
  }
  const coupon = await stripe().coupons.create(
    { id, amount_off: amountOffCents, currency: "eur", ...(duration === "once" ? { duration } : { duration, duration_in_months: 1 }), name: period === "yearly" ? "Promo lancio annuale" : "Promo primo mese" },
    { idempotencyKey: `coupon:${id}` },
  );
  return coupon.id;
}

async function hasFreePlan(tx: Tx, partnerId: string): Promise<boolean> {
  const [row] = await tx.select({ id: subscriptions.id }).from(subscriptions)
    .where(and(eq(subscriptions.partnerId, partnerId), eq(subscriptions.free, true))).limit(1);
  return !!row;
}

export async function createSubscriptionCheckout(payer: Payer, planCode: string, period: "monthly" | "yearly"): Promise<string> {
  return db.transaction(async (tx) => {
    await lockBillingPartner(tx, payer.partnerId);
    const [plan] = await tx.select().from(plans).where(eq(plans.code, planCode));
    if (!plan) throw new BillingError("Piano non valido");
    const price = await planPrice(plan, period);
    if (!price) throw new BillingError("Il piano non è ancora collegato a Stripe (npm run stripe:setup)");
    const [open] = await tx.select({ id: subscriptions.id }).from(subscriptions).where(and(
      eq(subscriptions.partnerId, payer.partnerId),
      isNotNull(subscriptions.stripeSubscriptionId),
      inArray(subscriptions.status, ["active", "suspended"]),
    ));
    const alreadySubscribed = () => new BillingError("Hai già un abbonamento: cambia piano o metodo di pagamento dal portale");
    if (open) throw alreadySubscribed();

    const customer = await customerFor(payer, tx);
    for await (const session of stripe().checkout.sessions.list({ customer, status: "open", limit: 100 })) {
      if (session.mode !== "subscription" || (session.metadata?.partnerId && session.metadata.partnerId !== payer.partnerId)) continue;
      try {
        await stripe().checkout.sessions.expire(session.id, {}, { idempotencyKey: `expire-checkout:${session.id}` });
      } catch (error) {
        const latest = await stripe().checkout.sessions.retrieve(session.id);
        if (latest.status === "complete") throw alreadySubscribed();
        if (latest.status !== "expired") throw error;
      }
    }
    // Dopo la scadenza dei Checkout: uno potrebbe essersi appena concluso senza che sia già arrivato il webhook.
    for await (const sub of stripe().subscriptions.list({ customer, status: "all", limit: 100 })) {
      if (sub.status !== "canceled" && sub.status !== "incomplete_expired") throw alreadySubscribed();
    }

    const [past] = await tx.select({ id: subscriptions.id }).from(subscriptions)
      .where(and(eq(subscriptions.partnerId, payer.partnerId), isNotNull(subscriptions.stripeSubscriptionId))).limit(1);
    const fromFree = await hasFreePlan(tx, payer.partnerId);
    const metadata = { kind: "subscription", partnerId: payer.partnerId };
    const promo = planPromo(plan, period, new Date(), launchDate(), { guaranteed: fromFree });
    const coupon = promo ? await promoCoupon(plan.code, period, promo.listCents - promo.payNowCents) : null;
    const session = await stripe().checkout.sessions.create({
      mode: "subscription",
      customer,
      locale: "it",
      allowed_payment_method_types: PAYMENT_METHODS,
      line_items: [{ price, quantity: 1 }],
      metadata,
      ...(coupon ? { discounts: [{ coupon }] } : {}),
      subscription_data: {
        metadata: promo?.giftHomeDays ? { ...metadata, giftHomeDays: String(promo.giftHomeDays), giftHomePrice: price } : metadata,
        default_tax_rates: await taxRates(),
        // La prova spetta solo al primo abbonamento di chi non viene dal piano gratuito di lancio.
        ...(past || fromFree ? {} : { trial_period_days: TRIAL_DAYS }),
      },
      success_url: `${appUrl()}/api/stripe/ritorno?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${appUrl()}/area-partner/abbonamento`,
    }, { idempotencyKey: `subscription-checkout:${payer.partnerId}:${randomUUID()}` });
    if (!session.url) throw new Error("Stripe non ha restituito l'indirizzo del Checkout");
    return session.url;
  });
}

/** Customer Portal: metodo di pagamento, fatture, cambio piano, disdetta. */
export async function createPortalSession(partnerId: string): Promise<string> {
  const [p] = await db.select({ customer: partners.stripeCustomerId }).from(partners).where(eq(partners.id, partnerId));
  if (!p?.customer) throw new BillingError("Nessun pagamento ancora registrato con Stripe");
  const session = await stripe().billingPortal.sessions.create({
    customer: p.customer,
    locale: "it",
    return_url: `${appUrl()}/area-partner/abbonamento`,
    ...(await portalConfiguration()),
  });
  return session.url;
}

/** Configurazione del portale creata da `npm run stripe:setup` (metadato geco=portale); altrimenti quella predefinita. */
async function portalConfiguration(): Promise<{ configuration?: string }> {
  const id = (await stripe().billingPortal.configurations.list({ active: true, limit: 100 })).data.find((c) => c.metadata?.geco === "portale")?.id;
  return id ? { configuration: id } : {};
}

/**
 * Cambio piano o periodo durante l'abbonamento: apre la pagina di conferma del portale Stripe, che mostra l'importo.
 * Regole nel portale (stripe:setup): salendo di piano si paga subito la differenza per i giorni che restano,
 * scendendo il cambio vale dal prossimo rinnovo. Con la promo ancora da usare (salendo o scendendo) il cambio è
 * invece immediato, con `changePlanWithPromo`. Il webhook allinea poi il piano nel database.
 */
export async function createPlanChangeSession(partnerId: string, planCode: string, period: "monthly" | "yearly"): Promise<string> {
  const prepared = await db.transaction(async (tx) => {
    await lockBillingPartner(tx, partnerId);
    const [row] = await tx.select({ customer: partners.stripeCustomerId, subscriptionId: subscriptions.stripeSubscriptionId })
      .from(subscriptions).innerJoin(partners, eq(partners.id, partnerId))
      .where(and(eq(subscriptions.partnerId, partnerId), eq(subscriptions.status, "active"), isNotNull(subscriptions.stripeSubscriptionId)));
    if (!row?.customer || !row.subscriptionId) throw new BillingError("Nessun abbonamento attivo da cambiare");
    const [plan] = await tx.select().from(plans).where(eq(plans.code, planCode));
    if (!plan) throw new BillingError("Piano non valido");
    const price = await planPrice(plan, period);
    if (!price) throw new BillingError("Il piano non è ancora collegato a Stripe (npm run stripe:setup)");
    const current = await stripe().subscriptions.retrieve(row.subscriptionId);
    const item = current.items.data[0];
    if (!item) throw new Error(`Abbonamento Stripe ${row.subscriptionId} senza voci`);
    if (current.status !== "active" && current.status !== "trialing") throw new BillingError("Nessun abbonamento attivo da cambiare");

    const pending = await pendingPromoChange(tx, partnerId);
    if (pending) {
      if (pending.change.subscriptionId !== current.id || pending.change.price !== price)
        throw new BillingError("C'è già un cambio piano in corso. Attendi la conferma o riprova la stessa scelta");
      return { reservation: pending };
    }
    if (item.price.id === price) throw new BillingError("È già il tuo piano");

    const promo = changePromo(planPromo(plan, period, new Date(), launchDate(), { guaranteed: await hasFreePlan(tx, partnerId) }), await changePromoUsed(partnerId, tx));
    if (promo) {
      const trialing = current.status === "trialing";
      const change: PromoChange = {
        id: randomUUID(), subscriptionId: current.id, itemId: item.id, fromPrice: item.price.id, price, trialing,
        coupon: await promoCoupon(plan.code, period, promo.listCents - promo.payNowCents, trialing ? "repeating" : "once"),
        giftDays: promo.giftHomeDays,
        scheduleId: idOf(current.schedule),
      };
      // La prenotazione deve essere già confermata nel DB quando parte l'aggiornamento su Stripe.
      const key = `${pendingPromoPrefix(partnerId)}${JSON.stringify(change)}`;
      const [reservation] = await tx.insert(stripeProcessed).values({ key }).returning({ key: stripeProcessed.key, createdAt: stripeProcessed.createdAt });
      return { reservation: { ...reservation, change } };
    }

    // Stripe non accetta un cambio dal portale con una discesa già programmata.
    if (current.schedule) throw new BillingError("Hai già un cambio programmato. Potrai scegliere un altro piano quando sarà entrato in vigore");
    const session = await stripe().billingPortal.sessions.create({
      customer: row.customer,
      locale: "it",
      return_url: `${appUrl()}/area-partner/abbonamento`,
      ...(await portalConfiguration()),
      flow_data: {
        type: "subscription_update_confirm",
        subscription_update_confirm: { subscription: row.subscriptionId, items: [{ id: item.id, price, quantity: 1 }] },
        after_completion: { type: "redirect", redirect: { return_url: `${appUrl()}/area-partner/abbonamento?pagamento=cambio` } },
      },
    });
    return { url: session.url };
  });
  if (!prepared.reservation) return prepared.url;
  await changePlanWithPromo(partnerId, prepared.reservation);
  return `${appUrl()}/area-partner/abbonamento?pagamento=cambio`;
}

/** Abbonamento Stripe ancora in corso dell'azienda (attivo, in prova o sospeso), per disdetta e annullamento. */
async function currentStripeSubscription(tx: Tx, partnerId: string): Promise<string> {
  const [row] = await tx
    .select({ id: subscriptions.stripeSubscriptionId })
    .from(subscriptions)
    .where(and(eq(subscriptions.partnerId, partnerId), inArray(subscriptions.status, ["active", "suspended"]), isNotNull(subscriptions.stripeSubscriptionId)));
  if (!row?.id) throw new BillingError("Nessun abbonamento da disdire");
  return row.id;
}

/**
 * Disdetta dall'Area aziende (28/11/2026): l'abbonamento resta attivo fino alla fine del periodo già pagato, poi Stripe lo
 * chiude e il webhook toglie la scheda dal sito. Nessun altro addebito. Una discesa di piano programmata non serve più e si toglie.
 * Restituisce la data di chiusura.
 */
export async function cancelSubscriptionAtPeriodEnd(partnerId: string, reason: string): Promise<Date> {
  const synced = await db.transaction(async (tx) => {
    await lockBillingPartner(tx, partnerId);
    const id = await currentStripeSubscription(tx, partnerId);
    const current = await stripe().subscriptions.retrieve(id);
    const scheduleId = idOf(current.schedule);
    if (scheduleId) await stripe().subscriptionSchedules.release(scheduleId, {}, { idempotencyKey: `release-schedule:${scheduleId}` });
    if (!current.cancel_at_period_end || scheduleId) {
      await stripe().subscriptions.update(id, {
        cancel_at_period_end: true,
        cancellation_details: { comment: reason.slice(0, 500) || undefined },
      }, { idempotencyKey: `cancel-subscription:${id}:${randomUUID()}` });
    }
    return syncSubscriptionLocked(tx, partnerId, id);
  });
  refreshPublicPages(synced.slug);
  if (!synced.cancelAt) throw new Error(`Disdetta di ${synced.subscriptionId} non registrata`);
  return synced.cancelAt;
}

/** Ripensamento prima della scadenza: l'abbonamento torna a rinnovarsi da solo, come prima della disdetta. */
export async function resumeSubscription(partnerId: string): Promise<void> {
  const synced = await db.transaction(async (tx) => {
    await lockBillingPartner(tx, partnerId);
    const id = await currentStripeSubscription(tx, partnerId);
    const current = await stripe().subscriptions.retrieve(id);
    if (current.cancel_at_period_end) {
      await stripe().subscriptions.update(id, { cancel_at_period_end: false }, { idempotencyKey: `resume-subscription:${id}:${randomUUID()}` });
    }
    return syncSubscriptionLocked(tx, partnerId, id);
  });
  refreshPublicPages(synced.slug);
}

const changePromoKey = (partnerId: string) => `change-promo:${partnerId}`;
const pendingPromoPrefix = (partnerId: string) => `change-promo-pending:${partnerId}:`;

type PromoChange = {
  id: string;
  subscriptionId: string;
  itemId: string;
  fromPrice: string;
  price: string;
  trialing: boolean;
  coupon: string;
  giftDays: number;
  scheduleId: string | null;
};

async function pendingPromoChange(tx: Tx, partnerId: string) {
  const prefix = pendingPromoPrefix(partnerId);
  const [row] = await tx.select().from(stripeProcessed).where(like(stripeProcessed.key, `${prefix}%`)).limit(1);
  return row ? { ...row, change: JSON.parse(row.key.slice(prefix.length)) as PromoChange } : null;
}

type PromoReservation = NonNullable<Awaited<ReturnType<typeof pendingPromoChange>>>;

/** L'azienda ha già avuto la promo in un cambio piano. */
export async function changePromoUsed(partnerId: string, tx: Tx | typeof db = db): Promise<boolean> {
  const [row] = await tx.select({ key: stripeProcessed.key }).from(stripeProcessed).where(eq(stripeProcessed.key, changePromoKey(partnerId)));
  return Boolean(row);
}

/**
 * Cambio di piano già programmato in Stripe (discesa dal prossimo rinnovo, scelta nel portale): piano e data in cui
 * parte, o null. Il database lo scopre solo al rinnovo, così la pagina abbonamento lo dice prima.
 */
export async function pendingPlanChange(subscriptionId: string): Promise<{ planCode: string; period: "monthly" | "yearly"; from: Date } | null> {
  const sub = await stripe().subscriptions.retrieve(subscriptionId, { expand: ["schedule.phases.items.price"] });
  if (!sub.schedule || typeof sub.schedule === "string") return null;
  const next = sub.schedule.phases.find((ph) => ph.start_date * 1000 > Date.now());
  const price = next?.items[0]?.price;
  const plan = price && typeof price !== "string" && "lookup_key" in price ? planFromLookupKey(price.lookup_key) : null;
  return next && plan ? { planCode: plan.code, period: plan.period, from: new Date(next.start_date * 1000) } : null;
}

/**
 * Cambio piano con la promo, senza passare dal portale (che non sa applicare lo sconto come sulle schede).
 * In prova: cambia il prezzo e lo sconto vale sul primo pagamento, come per un abbonamento nuovo. Già pagante: il nuovo
 * periodo parte oggi, si paga subito il prezzo promo meno i giorni non usati del piano di prima; se la carta non passa
 * Stripe rifiuta il cambio e resta tutto com'era.
 */
async function changePlanWithPromo(partnerId: string, reservation: PromoReservation): Promise<void> {
  const { change, key, createdAt } = reservation;
  const result = await db.transaction(async (tx) => {
    await lockBillingPartner(tx, partnerId);
    const pending = await pendingPromoChange(tx, partnerId);
    let current = await stripe().subscriptions.retrieve(change.subscriptionId, { expand: ["latest_invoice"] });
    if (current.metadata.changePromoId !== change.id) {
      if (pending?.key !== key) return { error: new BillingError("La richiesta di cambio piano è scaduta. Riprova") };
      const item = current.items.data[0];
      // Stripe può rimuovere le chiavi dopo 24 ore. Oltre quella finestra serve verificare l'esito prima di riprovare.
      if (Date.now() - createdAt.getTime() >= 23 * 3600_000 ||
          item?.id !== change.itemId || item.price.id !== change.fromPrice ||
          current.status !== (change.trialing ? "trialing" : "active") || idOf(current.schedule) !== change.scheduleId)
        return { error: new BillingError("Il cambio precedente è in verifica. Contatta l’assistenza") };

      const params: Stripe.SubscriptionUpdateParams = {
        items: [{ id: change.itemId, price: change.price, quantity: 1 }],
        metadata: {
          changePromoId: change.id,
          giftHomeDays: change.giftDays ? String(change.giftDays) : "",
          giftHomePrice: change.giftDays ? change.price : "",
        },
        discounts: [{ coupon: change.coupon }],
        proration_behavior: change.trialing ? "none" : "create_prorations",
        expand: ["latest_invoice"],
      };
      if (!change.trialing) Object.assign(params, { billing_cycle_anchor: { type: "now" }, payment_behavior: "error_if_incomplete" });
      try {
        current = await stripe().subscriptions.update(change.subscriptionId, params, { idempotencyKey: `change-promo:${change.id}` });
      } catch (error) {
        if (error instanceof Stripe.errors.StripeCardError || error instanceof Stripe.errors.StripeInvalidRequestError) {
          await tx.delete(stripeProcessed).where(eq(stripeProcessed.key, key));
          return {
            error: error instanceof Stripe.errors.StripeCardError
              ? new BillingError("Pagamento non riuscito: controlla la carta in Gestisci pagamenti e riprova")
              : error,
          };
        }
        throw error;
      }
    }
    return { synced: await syncSubscriptionLocked(tx, partnerId, change.subscriptionId, current) };
  });
  if (result.error) throw result.error;
  refreshPublicPages(result.synced.slug);
  if (result.synced.latestInvoice) await grantInvoiceGift(result.synced.latestInvoice, partnerId);
}

/** Segna un'operazione come eseguita. false se lo era già: l'effetto non va ripetuto. */
async function firstTime(tx: Tx, key: string): Promise<boolean> {
  const rows = await tx.insert(stripeProcessed).values({ key }).onConflictDoNothing().returning({ key: stripeProcessed.key });
  return rows.length > 0;
}

/** Le schede sospese o riattivate devono sparire o tornare subito nei risultati. */
function refreshPublicPages(slug: string) {
  revalidateTag(`partner:${slug}`, { expire: 0 });
  revalidateTag("catalog", { expire: 0 });
}

/** L'evento indica l'azienda. Lo stato Stripe si rilegge solo dopo aver acquisito il lock. */
async function syncSubscription(subscriptionId: string, partnerId: string | undefined, customerId: string | null) {
  // Evento senza l'azienda (ridotto o vecchio): la si legge dall'abbonamento in Stripe.
  if (!partnerId && !customerId) {
    const sub = await stripe().subscriptions.retrieve(subscriptionId);
    partnerId = sub.metadata.partnerId;
    customerId = idOf(sub.customer);
  }
  if (partnerId) partnerId = await partnerHere(partnerId);
  if (!partnerId && customerId) {
    const [partner] = await db.select({ id: partners.id }).from(partners).where(eq(partners.stripeCustomerId, customerId));
    partnerId = partner?.id;
  }
  if (!partnerId) {
    console.error("[stripe] abbonamento senza partner in questo database:", subscriptionId);
    return null;
  }
  const id = partnerId;
  const synced = await db.transaction(async (tx) => {
    await lockBillingPartner(tx, id);
    return syncSubscriptionLocked(tx, id, subscriptionId);
  });
  refreshPublicPages(synced.slug);
  return synced;
}

async function syncSubscriptionLocked(tx: Tx, partnerId: string, subscriptionId: string, snapshot?: Stripe.Subscription) {
  const sub = snapshot ?? await stripe().subscriptions.retrieve(subscriptionId, { expand: ["latest_invoice"] });
  const price = sub.items.data[0]?.price;
  if (!price) throw new Error(`Abbonamento Stripe ${sub.id} senza voci`);
  const latestInvoice = typeof sub.latest_invoice === "string" ? await stripe().invoices.retrieve(sub.latest_invoice) : sub.latest_invoice;
  const paid = latestInvoice?.status === "paid";
  // In attesa di incasso solo la prima fattura dell'abbonamento (es. SEPA, che impiega giorni). A ogni rinnovo Stripe
  // crea la fattura nuova come bozza un'ora prima dell'addebito: lì l'azienda ha già pagato e resta online.
  const awaitingFirstPayment = !paid && latestInvoice?.billing_reason === "subscription_create";
  const byKey = planFromLookupKey(price.lookup_key);
  const [plan] = await tx.select({ id: plans.id, code: plans.code, monthly: plans.stripeMonthlyPriceId, yearly: plans.stripeYearlyPriceId })
    .from(plans)
    .where(byKey ? eq(plans.code, byKey.code) : or(eq(plans.stripeMonthlyPriceId, price.id), eq(plans.stripeYearlyPriceId, price.id)));
  if (!plan) throw new Error(`Prezzo Stripe ${price.id} non collegato a nessun piano`);
  const [partner] = await tx
    .select({ slug: partners.slug, customer: partners.stripeCustomerId })
    .from(partners).where(eq(partners.id, partnerId));
  if (!partner || (sub.metadata.partnerId ? sub.metadata.partnerId !== partnerId : idOf(sub.customer) !== partner.customer))
    throw new Error(`Azienda non corrispondente all'abbonamento Stripe ${sub.id}`);

  if (sub.metadata.changePromoId) {
    const pending = await pendingPromoChange(tx, partnerId);
    if (pending?.change.id === sub.metadata.changePromoId && pending.change.subscriptionId === sub.id) {
      const confirmed = pending.change.trialing || paid || price.id !== pending.change.price;
      if (confirmed) {
        const scheduleId = pending.change.scheduleId;
        if (scheduleId && idOf(sub.schedule) === scheduleId && price.id === pending.change.price) {
          await stripe().subscriptionSchedules.release(scheduleId, {}, { idempotencyKey: `release-schedule:${scheduleId}` });
        }
        await firstTime(tx, changePromoKey(partnerId));
        await tx.delete(stripeProcessed).where(eq(stripeProcessed.key, pending.key));
      }
    }
  }

  const period = byKey?.period ?? (plan.monthly === price.id ? "monthly" : "yearly");
  if ((sub.status === "trialing" || sub.status === "active") && sub.metadata.giftHomeDays &&
      (plan.code !== "premium" || period !== "yearly" ||
      (sub.metadata.giftHomePrice && sub.metadata.giftHomePrice !== price.id))) {
    await stripe().subscriptions.update(sub.id, { metadata: { giftHomeDays: "", giftHomePrice: "" } },
      { idempotencyKey: `clear-home-gift:${sub.id}:${randomUUID()}` });
  }

  const { start, end } = periodFromItems(sub.items.data);
  const values = {
    planId: plan.id,
    period,
    // Stripe può dire «active» anche mentre la banca sta ancora elaborando l'addebito SEPA.
    // La prova resta utilizzabile. Un piano in attesa di incasso non sostituisce il gratuito.
    status: sub.status === "active" && awaitingFirstPayment ? "activating" as const : subscriptionStatusFromStripe(sub.status),
    currentPeriodStart: start,
    currentPeriodEnd: end,
    cancelAt: cancellationDate(sub, end),
  };
  await tx.insert(subscriptions).values({ ...values, partnerId, stripeSubscriptionId: sub.id })
    .onConflictDoUpdate({ target: subscriptions.stripeSubscriptionId, set: values });
  if (sub.status === "active" && !awaitingFirstPayment) {
    await tx.update(subscriptions).set({ status: "cancelled" })
      .where(and(eq(subscriptions.partnerId, partnerId), isNull(subscriptions.stripeSubscriptionId)));
    await unlockLeads(tx, partnerId);
  }
  const all = await tx.select({ status: subscriptions.status }).from(subscriptions).where(eq(subscriptions.partnerId, partnerId));
  // La verifica del team e il webhook non si sovrascrivono a vicenda.
  const [{ verification, suspendedByTeam }] = await tx.select({ verification: partners.verificationStatus, suspendedByTeam: partners.suspendedByTeam })
    .from(partners).where(eq(partners.id, partnerId)).for("update");
  await tx.update(partners).set({ accountStatus: listingStatus(accountStatusFrom(all.map((s) => s.status)), verification, suspendedByTeam) })
    .where(eq(partners.id, partnerId));
  return { slug: partner.slug, partnerId, subscriptionId: sub.id, cancelAt: values.cancelAt, latestInvoice };
}

const packagePrefix = (paymentId: string) => `package:${paymentId}:`;
const packageRevokedKey = (paymentId: string) => `package-revoked:${paymentId}`;

/** Checkout concluso: abbonamento allineato o pacchetto pagato applicato (una volta sola). */
/**
 * L'id dell'azienda se esiste in questo database. La sandbox Stripe è condivisa tra sito di prova, sviluppo e test: un
 * evento di un'azienda che qui non c'è si ignora con una riga nel log, invece di rispondere 500 a Stripe, che lo
 * riproverebbe per giorni con un allarme al team ogni volta (17/12/2026).
 */
async function partnerHere(partnerId: string | null | undefined): Promise<string | undefined> {
  if (!partnerId) return undefined;
  const valid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(partnerId);
  const [row] = valid ? await db.select({ id: partners.id }).from(partners).where(eq(partners.id, partnerId)) : [];
  if (!row) console.warn(`[stripe] evento di un'azienda che non c'è in questo database, ignorato: ${partnerId}`);
  return row ? partnerId : undefined;
}

async function applyCheckoutSession(session: Stripe.Checkout.Session): Promise<void> {
  const subscriptionId = idOf(session.subscription);
  if (subscriptionId) {
    await syncSubscription(subscriptionId, session.metadata?.partnerId, idOf(session.customer));
    return;
  }
  const boost = searchBoostFromCheckout(session);
  const extension = areaExtensionFromCheckout(session);
  const sponsor = homeSponsorFromCheckout(session);
  const partnerId = await partnerHere((boost ?? extension ?? sponsor)?.partnerId);
  if (!partnerId) return;
  const paymentId = idOf(session.payment_intent);
  await db.transaction(async (tx) => {
    await lockBillingPartner(tx, partnerId);
    if (!(await firstTime(tx, `checkout:${session.id}`))) return;
    if (paymentId) {
      const [revoked] = await tx.select({ key: stripeProcessed.key }).from(stripeProcessed)
        .where(eq(stripeProcessed.key, packageRevokedKey(paymentId)));
      if (revoked) return;
    }

    const prefix = paymentId ? packagePrefix(paymentId) : null;
    if (extension) {
      const ids: string[] = [];
      await grantAreaExtensions(tx, partnerId, extension.provinceIds, AREA_EXTENSION_OFFER.days, new Date(), ids);
      if (prefix && ids.length) await tx.insert(stripeProcessed).values(ids.map((id) => ({ key: `${prefix}extension:${id}` })));
    } else {
      const granted = boost
        ? await grantSearchBoost(tx, partnerId, boost.hours)
        : await grantHomeSponsor(tx, partnerId, sponsor!.days);
      if (prefix) await tx.insert(stripeProcessed).values({ key: `${prefix}boost:${granted.id}` });
    }
  });
  revalidateTag("boosts", { expire: 0 });
}

/** Un rimborso (anche parziale) o una contestazione revoca solo le righe comprate con quel pagamento. */
async function revokePackage(paymentId: string | null): Promise<void> {
  if (!paymentId) return;
  const { metadata } = await stripe().paymentIntents.retrieve(paymentId);
  const { partnerId, kind } = metadata;
  if (!partnerId || (kind !== "home_sponsor" && kind !== "search_boost" && kind !== "area_extension") || !(await partnerHere(partnerId))) return;
  await db.transaction(async (tx) => {
    await lockBillingPartner(tx, partnerId);
    // Vale anche se lo storno arriva prima del webhook del Checkout o del ritorno dell'azienda.
    if (!(await firstTime(tx, packageRevokedKey(paymentId)))) return;
    const prefix = `${packagePrefix(paymentId)}${kind === "area_extension" ? "extension" : "boost"}:`;
    const links = await tx.select({ key: stripeProcessed.key }).from(stripeProcessed)
      .where(like(stripeProcessed.key, `${prefix}%`));
    const ids = links.filter(({ key }) => key.startsWith(prefix)).map(({ key }) => key.slice(prefix.length));
    if (!ids.length) return;
    const table = kind === "area_extension" ? areaExtensions : boosts;
    const now = new Date();
    // Conserva lo storico e azzera anche le attivazioni future di questo acquisto.
    await tx.update(table)
      .set({ startsAt: sql`least(${table.startsAt}, ${now.toISOString()}::timestamptz)`, endsAt: now })
      .where(and(eq(table.partnerId, partnerId), inArray(table.id, ids), gt(table.endsAt, now)));
  });
  revalidateTag("boosts", { expire: 0 });
}

/** Logo in Home in regalo solo su un incasso Stripe del Premium annuale con il suo sconto, una volta per abbonamento. */
async function grantInvoiceGift(invoice: Stripe.Invoice, partnerId: string): Promise<void> {
  const details = invoice.parent?.subscription_details;
  const subscriptionId = idOf(details?.subscription);
  const metadata = details?.metadata;
  const paidPeriod = ["subscription_create", "subscription_cycle", "subscription_update"].includes(invoice.billing_reason ?? "");
  if (!subscriptionId || invoice.status !== "paid" || !paidPeriod || invoice.amount_paid <= 0 || metadata?.giftHomeDays !== "30") return;

  let eligible = false;
  for await (const line of stripe().invoices.listLineItems(invoice.id, { expand: ["data.discount_amounts.discount"] })) {
    const item = line.parent?.subscription_item_details;
    const priceId = idOf(line.pricing?.price_details?.price);
    if (!item || item.proration || !priceId || line.amount <= 0) continue;
    const discounts = line.discount_amounts ?? [];
    const promo = discounts.some(({ amount, discount }) =>
      amount > 0 && typeof discount !== "string" && idOf(discount.source.coupon)?.startsWith("geco-promo-premium-yearly-"));
    if (!promo || line.amount <= discounts.reduce((sum, discount) => sum + discount.amount, 0)) continue;
    // Le promo già in corso prima di giftHomePrice si riconoscono dalla lookup_key o dal prezzo salvato del piano.
    if (metadata.giftHomePrice) {
      eligible = priceId === metadata.giftHomePrice;
    } else {
      const [premium] = await db.select({ price: plans.stripeYearlyPriceId }).from(plans).where(eq(plans.code, "premium"));
      eligible = priceId === premium?.price || (await stripe().prices.retrieve(priceId)).lookup_key === planLookupKey("premium", "yearly");
    }
    if (eligible) break;
  }
  if (!eligible) return;
  let collected = false;
  for await (const payment of stripe().invoicePayments.list({ invoice: invoice.id, status: "paid" })) {
    if ((payment.amount_paid ?? 0) > 0 && (payment.payment.type === "payment_intent" || payment.payment.type === "charge")) {
      collected = true;
      break;
    }
  }
  if (!collected) return;
  await db.transaction(async (tx) => {
    await lockBillingPartner(tx, partnerId);
    if (await firstTime(tx, `gift:${subscriptionId}`)) await grantHomeSponsor(tx, partnerId, 30);
  });
  revalidateTag("boosts", { expire: 0 });
}

async function applyPaidInvoice(invoice: Stripe.Invoice): Promise<void> {
  const details = invoice.parent?.subscription_details;
  const subscriptionId = idOf(details?.subscription);
  if (!subscriptionId) return;
  const synced = await syncSubscription(subscriptionId, details?.metadata?.partnerId, idOf(invoice.customer));
  if (synced) await grantInvoiceGift(invoice, synced.partnerId);
}

/**
 * Ritorno dal Checkout: rilegge la sessione da Stripe e ne applica gli effetti subito, senza aspettare il
 * webhook (che in locale senza Stripe CLI non arriva). Gli effetti sono gli stessi del webhook e idempotenti:
 * se arrivano entrambi, gli effetti si applicano una volta. Ignora le sessioni di un altro partner.
 */
export async function confirmCheckoutReturn(
  sessionId: string,
  partnerId: string,
): Promise<{ kind: "subscription" | "home_sponsor" | "area_extension" | "search_boost"; confirmed: boolean } | null> {
  const session = await stripe().checkout.sessions.retrieve(sessionId);
  const kind = session.metadata?.kind;
  if (session.metadata?.partnerId !== partnerId || (kind !== "subscription" && kind !== "home_sponsor" && kind !== "area_extension" && kind !== "search_boost")) return null;
  // Con l'addebito SEPA la sessione è completa ma l'incasso arriva giorni dopo (webhook async_payment_succeeded).
  const confirmed = session.status === "complete" && session.payment_status !== "unpaid";
  if (!confirmed) return { kind, confirmed };
  await applyCheckoutSession(session);
  const invoiceId = idOf(session.invoice);
  if (kind === "subscription" && invoiceId) await grantInvoiceGift(await stripe().invoices.retrieve(invoiceId), partnerId);
  return { kind, confirmed };
}

/** Effetti di un evento webhook già verificato. Ogni effetto è idempotente. */
export async function handleStripeEvent(event: Stripe.Event): Promise<void> {
  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded":
      await applyCheckoutSession(event.data.object);
      return;

    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
    case "customer.subscription.paused":
    case "customer.subscription.resumed": {
      const sub = event.data.object;
      await syncSubscription(sub.id, sub.metadata?.partnerId, idOf(sub.customer));
      return;
    }

    case "invoice.paid":
      await applyPaidInvoice(event.data.object);
      return;

    case "charge.dispute.created": {
      const dispute = event.data.object;
      const charge = dispute.charge;
      const paymentId = idOf(dispute.payment_intent) ??
        idOf((typeof charge === "string" ? await stripe().charges.retrieve(charge) : charge).payment_intent);
      await revokePackage(paymentId);
      return;
    }

    case "charge.refunded":
      await revokePackage(idOf(event.data.object.payment_intent));
      return;

    // Solo avvisi: la sospensione arriva con customer.subscription.updated (stato past_due/unpaid).
    case "invoice.payment_failed": {
      const inv = event.data.object;
      const who = inv.customer_name || inv.customer_email || idOf(inv.customer) || "cliente sconosciuto";
      await alertTeam(
        `Pagamento non riuscito: ${who}`,
        `Fattura ${inv.id} di ${(inv.amount_due / 100).toFixed(2)} € (${inv.customer_email ?? "senza email"}), tentativo ${inv.attempt_count}.\nL'azienda viene sospesa finché non paga. Dettagli in Stripe → Fatture.`,
      );
      return;
    }

    case "checkout.session.async_payment_failed": {
      const s = event.data.object;
      const who = s.customer_details?.name || s.customer_details?.email || "cliente sconosciuto";
      await alertTeam(`Addebito SEPA non riuscito: ${who}`, `Checkout ${s.id} (${s.metadata?.kind ?? "pagamento"}): l'addebito sul conto non è andato a buon fine, quindi nulla è stato attivato.`);
      return;
    }

    default:
      return;
  }
}
