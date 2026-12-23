/**
 * Versione di Termini e Informativa privacy. Si cambia a ogni revisione dei testi: compare in cima alle due pagine
 * e si salva sull'account (`users.terms_version` e `terms_accepted_at`) quando qualcuno crea un account, con password
 * o Google, o registra un'azienda, e su ogni richiesta (`leads.terms_version`): così si sa quale versione ha accettato.
 */
export const LEGAL_VERSION = "2026-12-23";
export const LEGAL_UPDATED = "23 dicembre 2026";

/** Contatto per privacy e reclami finché non c'è la società con i suoi dati. */
export const LEGAL_EMAIL = "info@gecoitalia.it";

/**
 * Titolare del trattamento provvisorio, persona fisica, finché la società non è iscritta al Registro delle Imprese con
 * P.IVA (indicazione del legale, 1/12/2026). Senza questi dati il sito non va aperto al pubblico: oggi è dietro la
 * password del team (SITE_ACCESS). Alla costituzione della società si sostituiscono con ragione sociale, sede, P.IVA e PEC.
 */
export const LEGAL_OWNER: { name: string; taxCode: string; address: string } | null = null;
