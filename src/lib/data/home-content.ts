/** Contenuti fissi della Home. */

/** Id della ricerca nella hero: quando esce dallo schermo, la versione compatta entra nella navbar. */
export const HERO_SEARCH_ID = "ricerca-hero";

/**
 * Video della hero (in `public/hero/`, 1600x900 senza audio, ~2 MB) con la prima immagine come poster.
 * Sono in cache nel browser per un anno (next.config.ts): un video nuovo va salvato con un nome nuovo.
 */
export type HeroSlide = { video: string; poster: string };

/**
 * Video che scorrono dietro la hero, uno dopo l'altro; con uno solo va in loop.
 * Tre storie di tre scene (26/12/2026): villa veneta, casa moderna, casale in ristrutturazione.
 */
export const HERO_SLIDES: HeroSlide[] = [
  { video: "/hero/villa-900.mp4", poster: "/hero/villa-900.jpg" },
  { video: "/hero/moderna-900.mp4", poster: "/hero/moderna-900.jpg" },
  { video: "/hero/cantiere-900.mp4", poster: "/hero/cantiere-900.jpg" },
];

/** Le sette province con uno slogan breve e il capoluogo da cercare. Chiave: sigla. */
export const PROVINCE_BLOCKS: { code: string; name: string; slogan: string; city: string }[] = [
  { code: "VE", name: "Venezia", slogan: "Dalla laguna all'entroterra", city: "Venezia" },
  { code: "PD", name: "Padova", slogan: "Tra i Colli Euganei e il Brenta", city: "Padova" },
  { code: "TV", name: "Treviso", slogan: "La Marca, tra Sile e Piave", city: "Treviso" },
  { code: "VR", name: "Verona", slogan: "Dal Garda alla Lessinia", city: "Verona" },
  { code: "VI", name: "Vicenza", slogan: "Ville palladiane e Altopiano", city: "Vicenza" },
  { code: "BL", name: "Belluno", slogan: "Ai piedi delle Dolomiti", city: "Belluno" },
  { code: "RO", name: "Rovigo", slogan: "Il Polesine, tra Adige e Po", city: "Rovigo" },
];
