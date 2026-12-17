import { expect, test } from "@playwright/test";
import { ownIp } from "./client-ip";
import postgres from "postgres";
import Stripe from "stripe";
import { E2E_DATABASE_URL, E2E_STRIPE_WEBHOOK_SECRET } from "../playwright.config";

const sql = postgres(E2E_DATABASE_URL, { max: 1, onnotice: () => {} });
test.use(ownIp());

test.afterAll(() => sql.end());

const NO_SECRET = "server avviato senza STRIPE_WEBHOOK_SECRET di test: chiudi il server dei test sulla porta 3100 e rilancia i test";

/** Evento firmato come lo firmerebbe Stripe con il segreto del webhook. */
function signed(event: object, secret = E2E_STRIPE_WEBHOOK_SECRET) {
  const payload = JSON.stringify(event);
  return { data: payload, headers: { "content-type": "application/json", "stripe-signature": Stripe.webhooks.generateTestHeaderString({ payload, secret }) } };
}

async function homeSponsors(partnerId: string) {
  const [{ count }] = await sql<{ count: number }[]>`select count(*)::int as count from boosts where partner_id = ${partnerId} and placement = 'home'`;
  return count;
}

test("il webhook rifiuta un evento senza firma valida", async ({ request }) => {
  const res = await request.post("/api/stripe/webhook", signed({ id: "evt_falso", type: "checkout.session.completed", data: { object: {} } }, "whsec_sbagliato"));
  test.skip(res.status() === 503, NO_SECRET);
  expect(res.status()).toBe(400);
});

test("evento di un'azienda che non esiste in questo database: ignorato, senza errore né nuovi tentativi di Stripe", async ({ request }) => {
  // La sandbox Stripe è condivisa tra sito di prova, sviluppo e test (17/12/2026): prima il webhook rispondeva 500,
  // Stripe riprovava per giorni e ogni tentativo mandava un allarme al team.
  const missing = "00000000-0000-4000-8000-000000000000";
  const sessionId = `cs_test_e2e_altrove_${Date.now()}`;
  const event = {
    id: `evt_altrove_${sessionId}`,
    object: "event",
    type: "checkout.session.completed",
    data: { object: { id: sessionId, object: "checkout.session", mode: "payment", payment_status: "paid", subscription: null, metadata: { kind: "home_sponsor", partnerId: missing, packageCode: "home-7" } } },
  };
  const res = await request.post("/api/stripe/webhook", signed(event));
  test.skip(res.status() === 503, NO_SECRET);
  expect(res.status()).toBe(200);
  expect(await homeSponsors(missing)).toBe(0);
});

test("pacchetto Logo in Home pagato: applicato una sola volta anche se Stripe ripete l'evento", async ({ request }) => {
  const [{ id: partnerId }] = await sql<{ id: string }[]>`select id from partners where slug = 'rossi-impianti'`;
  const sessionId = `cs_test_e2e_${Date.now()}`;
  const event = (id: string, type: string) => ({
    id,
    object: "event",
    type,
    data: {
      object: {
        id: sessionId,
        object: "checkout.session",
        mode: "payment",
        payment_status: "paid",
        subscription: null,
        metadata: { kind: "home_sponsor", partnerId, packageCode: "home-7" },
      },
    },
  });
  const before = await homeSponsors(partnerId);

  const first = await request.post("/api/stripe/webhook", signed(event(`evt_a_${sessionId}`, "checkout.session.completed")));
  test.skip(first.status() === 503, NO_SECRET);
  expect(first.status()).toBe(200);
  // Stessa consegna ripetuta e l'evento SEPA della stessa sessione: nessun logo in più.
  expect((await request.post("/api/stripe/webhook", signed(event(`evt_a_${sessionId}`, "checkout.session.completed")))).status()).toBe(200);
  expect((await request.post("/api/stripe/webhook", signed(event(`evt_b_${sessionId}`, "checkout.session.async_payment_succeeded")))).status()).toBe(200);

  expect(await homeSponsors(partnerId)).toBe(before + 1);
});
