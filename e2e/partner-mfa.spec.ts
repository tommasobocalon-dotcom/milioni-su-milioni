import { expect, test, type Page } from "@playwright/test";
import { ownIp } from "./client-ip";
import { createClient } from "@supabase/supabase-js";
import postgres from "postgres";
import { E2E_DATABASE_URL } from "../playwright.config";
import { loadSupabaseLocalEnv } from "../scripts/supabase-env";
import { passAdminMfa, totp } from "./admin-mfa";

/**
 * Verifica in due passaggi per le aziende (PIANO-SUPABASE-AUTH.md fase 6, decisione D2): facoltativa, proposta al
 * titolare nella home dell'Area Partner. Una volta attiva, ogni accesso all'Area Partner chiede il codice; se il
 * titolare perde il telefono il team la toglie dal gestionale. Account nuovo, titolare di Bianchi Idrotermica.
 */

const sql = postgres(E2E_DATABASE_URL, { max: 1, onnotice: () => {} });
const PASSWORD = "password-di-prova-2026";
let email: string;
let userId: string;

test.use(ownIp());

test.beforeAll(async () => {
  loadSupabaseLocalEnv("supabase-e2e");
  const admin = createClient("http://127.0.0.1:54331", process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
  email = `titolare.mfa.${Date.now()}@example.com`;
  const { data, error } = await admin.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true });
  if (error) throw error;
  userId = data.user.id;
  await sql`insert into users (id, email, name, role, email_verified_at) values (${userId}, ${email}, 'Titolare Prova', 'partner', now())`;
  await sql`insert into partner_members (partner_id, user_id, role) select id, ${userId}, 'owner' from partners where slug = 'bianchi-idrotermica'`;
});

test.afterAll(async () => {
  await sql`delete from partner_members where user_id = ${userId}`;
  await sql`delete from users where id = ${userId}`;
  await sql`delete from auth.users where id = ${userId}`;
  await sql.end();
});

async function login(page: Page) {
  await page.goto("/accedi/azienda");
  await page.getByRole("textbox", { name: /^Email/ }).fill(email);
  await page.getByLabel(/^Password/).fill(PASSWORD);
  await page.locator("form").getByRole("button", { name: "Accedi" }).click();
}

test("il titolare attiva la verifica in due passaggi, poi serve il codice; il team la toglie se perde il telefono", async ({ page, browser }) => {
  // Proposta in home, attivazione con la chiave (al posto del QR) e il primo codice.
  await login(page);
  await expect(page).toHaveURL(/\/area-partner$/);
  await page.getByRole("link", { name: "Attivala" }).click();
  await page.getByRole("button", { name: "Attiva la verifica in due passaggi" }).click();
  await expect(page.getByRole("img", { name: "QR code per l'app dei codici" })).toBeVisible();
  const secret = (await page.locator("code").textContent())!.trim();
  await page.getByLabel(/^Codice dall'app/).fill("000000");
  await page.getByRole("button", { name: "Attiva e continua" }).click();
  await expect(page.getByText("Codice non valido", { exact: false })).toBeVisible();
  await page.getByLabel(/^Codice dall'app/).fill(totp(secret));
  await page.getByRole("button", { name: "Attiva e continua" }).click();
  await expect(page).toHaveURL(/\/area-partner$/);
  await expect(page.getByRole("link", { name: "Attivala" })).toHaveCount(0);

  // Nuovo accesso: senza codice l'Area Partner non si apre.
  await page.context().clearCookies();
  await login(page);
  await expect(page).toHaveURL(/\/accedi\/due-passaggi$/);
  await page.goto("/area-partner/lead");
  await expect(page).toHaveURL(/\/accedi\/due-passaggi$/);
  await page.getByLabel(/^Codice dall'app/).fill(totp(secret));
  await page.getByRole("button", { name: "Entra" }).click();
  await expect(page).toHaveURL(/\/area-partner$/);

  // Telefono perso: il team la toglie dalla scheda dell'azienda nel gestionale.
  const admin = await browser.newPage();
  await admin.goto("/admin/accedi");
  await admin.waitForLoadState("networkidle");
  await admin.getByRole("textbox", { name: /^Email/ }).fill("admin@gecoitalia.it");
  await admin.getByLabel(/^Password/).fill("geco-demo-2026");
  await admin.getByRole("button", { name: "Entra nel gestionale" }).click();
  await passAdminMfa(admin);
  await admin.goto("/admin/partner?q=Bianchi");
  await admin.getByRole("link", { name: /Bianchi Idrotermica/ }).first().click();
  await admin.getByRole("button", { name: "Togli la verifica in due passaggi (telefono perso)" }).click();
  await expect(admin.getByRole("button", { name: "Togli la verifica in due passaggi (telefono perso)" })).toHaveCount(0);

  // Le sessioni aperte si chiudono e si rientra con la sola password.
  await page.goto("/area-partner");
  await expect(page).toHaveURL(/\/accedi\/azienda$/);
  await login(page);
  await expect(page).toHaveURL(/\/area-partner$/);
});
