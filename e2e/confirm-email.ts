import { expect, type Page } from "@playwright/test";

/**
 * Dopo "Crea account" si entra solo confermando l'email (Supabase Auth, PIANO-SUPABASE-AUTH.md): nei test l'email non
 * parte e il link compare a schermo. Lo apre nello stesso browser della registrazione, quindi si entra subito.
 */
export async function confirmEmail(page: Page) {
  await openConfirmation(page, await confirmationLink(page));
}

/** Il link di conferma senza aprirlo (per aprirlo da un altro browser). */
export async function confirmationLink(page: Page) {
  await expect(page.getByRole("heading", { name: "Controlla la tua email" })).toBeVisible();
  return (await page.getByRole("link", { name: "Apri il link" }).getAttribute("href"))!;
}

/** Apre il link di conferma e preme il pulsante: aprire il link da solo non conferma (gli antivirus lo fanno). */
export async function openConfirmation(page: Page, link: string) {
  await page.goto(link);
  await page.getByRole("button", { name: "Conferma ed entra" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/accedi/conferma-email"));
}

/** Dalla scheda "Crea account" già aperta (?modo=registrati): iscrive un cliente, conferma l'email ed entra. */
export async function signUpClient(page: Page, name: string, email: string) {
  await page.getByLabel(/^Nome e cognome/).fill(name);
  await page.getByRole("textbox", { name: /^Email/ }).fill(email);
  await page.getByLabel(/^Password/).fill("password di prova 1");
  await page.getByLabel(/^Accetto i termini/).check();
  await page.getByRole("button", { name: "Crea il tuo account" }).click();
  await confirmEmail(page);
}
