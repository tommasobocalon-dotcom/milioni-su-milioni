import { randomInt } from "node:crypto";

/**
 * Ogni file di test come un visitatore con un suo indirizzo IP (`test.use(ownIp())`): il sito limita gli accessi per
 * IP (50 ogni 15 minuti, src/lib/security/ip-limit.ts) e la suite intera, tutta da 127.0.0.1, lo supererebbe. Vale
 * anche per le pagine aperte con browser.newPage(), che prendono le opzioni di `use`.
 */
export const ownIp = () => ({ extraHTTPHeaders: { "x-forwarded-for": `10.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}` } });
