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
