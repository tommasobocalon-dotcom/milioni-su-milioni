import { createHmac } from "node:crypto";
import { expect, type Page } from "@playwright/test";
import { ADMIN_DEMO_TOTP_SECRET } from "../src/lib/auth/demo";

/** Codice TOTP (RFC 6238: 30 secondi, 6 cifre, SHA-1) da una chiave base32, come lo calcola l'app sul telefono. */
export function totp(secret: string, now = Date.now()): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const bits = [...secret.replace(/=+$/, "")].map((c) => alphabet.indexOf(c).toString(2).padStart(5, "0")).join("");
  const key = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(now / 30_000)));
  const hmac = createHmac("sha1", key).update(counter).digest();
  const offset = hmac[hmac.length - 1] & 15;
  return String((hmac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

/**
 * Dopo email e password il gestionale chiede la verifica in due passaggi (obbligatoria): l'amministratore di esempio
 * ha la chiave nota (seed, solo in locale), qui si calcola il codice e si entra.
 */
export async function passAdminMfa(page: Page) {
  await page.waitForURL(/\/admin\/due-passaggi$/);
  await page.getByLabel(/^Codice dall'app/).fill(totp(ADMIN_DEMO_TOTP_SECRET));
  await page.getByRole("button", { name: "Entra" }).click();
  await page.waitForURL(/\/admin$/);
  await expect(page.getByRole("navigation", { name: "Gestionale" })).toBeVisible();
}
