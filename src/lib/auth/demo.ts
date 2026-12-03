/** Utente azienda dei dati di esempio locali (scripts/seed.ts), mostrato a schermo solo in sviluppo. */
export const DEMO_ACCOUNT = { email: "mario@rossiimpianti.it", password: "geco-demo-2026" } as const;

/** Amministratore dei dati di esempio locali: entra nel gestionale /admin con la stessa password di prova. */
export const ADMIN_DEMO_ACCOUNT = { email: "admin@gecoitalia.it", password: DEMO_ACCOUNT.password } as const;

/**
 * Chiave della verifica in due passaggi dell'amministratore di esempio (base32, da scrivere nell'app dei codici), messa
 * dal seed solo sui database in locale (sviluppo e test e2e, che ne calcolano i codici): mai online, dove è pubblica.
 */
export const ADMIN_DEMO_TOTP_SECRET = "GECODEMOADMIN234";
