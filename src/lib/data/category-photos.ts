/**
 * Foto delle categorie in Home, da archivi aperti (scaricate con assets.mjs della taste-skill, fonti in
 * public/foto/categorie/credits.json). Mostrano il mestiere, non i partner: i crediti sono in fondo alla pagina Termini (MediaCredits).
 */
export type CategoryPhoto = {
  src: string;
  alt: string;
  /** Assente per le foto nostre, che non vanno citate. */
  credit?: { title: string; author?: string; license: string; licenseUrl: string; page: string };
};

export const CATEGORY_PHOTOS: Record<string, CategoryPhoto> = {
  "agenzia-immobiliare": {
    src: "/foto/categorie/agenzie-immobiliari.jpg",
    alt: "Case colorate affacciate su un canale a Treviso",
    credit: { title: "Treviso", author: "Christine und Hagen Graf", license: "CC BY 2.0", licenseUrl: "https://creativecommons.org/licenses/by/2.0/", page: "https://www.flickr.com/photos/17963290@N00/2109875291" },
  },
  idraulico: {
    src: "/foto/categorie/idraulici.webp",
    alt: "Tubi in rame con valvole rosse",
    credit: { title: "Water valve", license: "CC0", licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/", page: "https://www.rawpixel.com/image/6041215/water-valve-free-public-domain-cc0-photo" },
  },
  elettricista: {
    src: "/foto/categorie/elettricisti.jpg",
    alt: "Elettricista al lavoro con cavi e attrezzi sul pavimento",
    credit: { title: "Electrician Working", author: "editor B", license: "CC BY 2.0", licenseUrl: "https://creativecommons.org/licenses/by/2.0", page: "https://commons.wikimedia.org/wiki/File:Electrician_Working.jpg" },
  },
  geometra: {
    src: "/foto/categorie/geometri.jpg",
    alt: "Geometra che misura con la stazione totale su treppiede",
    credit: { title: "Land Surveyor", author: "Random Guy of the Century", license: "CC BY-SA 3.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/3.0", page: "https://commons.wikimedia.org/wiki/File:Land_Surveyor.jpg" },
  },
  architetto: {
    src: "/foto/categorie/architetti.jpg",
    alt: "Tavole di progetto con piante e prospetti di una casa",
    credit: { title: "Regionarkivet i Östergötland 20151114 16", author: "LA2", license: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/", page: "https://commons.wikimedia.org/w/index.php?curid=45064770" },
  },
  imbianchino: {
    src: "/foto/categorie/imbianchini.jpg",
    alt: "Imbianchino in salopette che dipinge una parete gialla",
    credit: { title: "Guy Man", author: "Michal Jarmoluk", license: "CC0", licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/", page: "https://stocksnap.io/photo/guy-man-Q67DPDQSC1" },
  },
  ristrutturazioni: {
    src: "/foto/categorie/ristrutturazioni.jpg",
    alt: "Muratore che posa mattoni con la cazzuola",
    credit: { title: "Bricklayer J5", author: "Jamain", license: "CC BY-SA 3.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/3.0/", page: "https://commons.wikimedia.org/w/index.php?curid=30586926" },
  },
};

/** Foto della pagina Chi siamo, da Pexels (fonti in public/foto/chi-siamo/credits.json), creditate nel footer. */
export const ABOUT_PHOTOS = {
  // Foto del team (12/12/2026): nostra, quindi senza credito.
  hero: {
    src: "/foto/chi-siamo/apertura-finestra.webp",
    alt: "Finestra con persiane verdi scrostate, edera sul muro e vasi di fiori gialli sul davanzale",
  },
  // Foto del team (12/12/2026): nostra, quindi senza credito.
  why: {
    src: "/foto/chi-siamo/perche-portici.webp",
    alt: "Via del centro storico di Treviso con portici e selciato, persone a passeggio davanti ai negozi",
  },
  businesses: {
    src: "/foto/chi-siamo/imprese-territorio.jpg",
    alt: "Agente immobiliare con una giovane coppia, tutti con il casco, in un appartamento in ristrutturazione",
    credit: { title: "Agente immobiliare e giovane coppia con i caschi", author: "Pavel Danilyuk", license: "Licenza Pexels", licenseUrl: "https://www.pexels.com/it-it/license/", page: "https://www.pexels.com/it-it/foto/abito-completo-coppia-persone-7937366/" },
  },
  profile: {
    src: "/foto/chi-siamo/perche.jpg",
    alt: "Coppia che esamina la planimetria della casa da ristrutturare",
    credit: { title: "Coppia che discute di planimetrie", author: "Tima Miroshnichenko", license: "Licenza Pexels", licenseUrl: "https://www.pexels.com/it-it/license/", page: "https://www.pexels.com/it-it/foto/uomo-coppia-donna-costruzione-6474498/" },
  },
  // Foto fornita dal team (14/12/2026), senza credito.
  contact: {
    src: "/foto/chi-siamo/primo-contatto-incontro.webp",
    alt: "Professionista e cliente seduti a un tavolino di un bar che parlano davanti a un caffè",
  },
} satisfies Record<string, CategoryPhoto>;

const PEXELS = { license: "Licenza Pexels", licenseUrl: "https://www.pexels.com/it-it/license/" };

/**
 * Foto della pagina Come funziona. Apertura e chiusura da Pexels (fonti in public/foto/come-funziona/credits.json),
 * creditate nel footer; le 4 dei passi sono nostre (22/12/2026, stessa villa dei volantini), senza credito.
 */
export const HOW_PHOTOS = {
  hero: {
    src: "/foto/come-funziona/verona.jpg",
    alt: "Case colorate affacciate sull'Adige a Verona, con il campanile sullo sfondo",
    credit: { title: "Case colorate sull'Adige a Verona", author: "Merve Türk", ...PEXELS, page: "https://www.pexels.com/it-it/foto/19158705/" },
  },
  search: {
    src: "/foto/come-funziona/descrivi-divano.jpg",
    alt: "Coppia sorridente sul divano del soggiorno che guarda insieme il telefono, con la vetrata aperta sul giardino",
  },
  compare: {
    src: "/foto/come-funziona/confronta-pergolato.jpg",
    alt: "Coppia seduta al tavolo sotto il pergolato che confronta le aziende sul portatile, con due caffè",
  },
  request: {
    src: "/foto/come-funziona/richiedi-porta.jpg",
    alt: "Donna davanti alla porta di casa che conferma una richiesta dal telefono",
  },
  done: {
    src: "/foto/come-funziona/richiamato-telefonata.jpg",
    alt: "Foto divisa in due: a sinistra la cliente al telefono davanti a casa, a destra l'artigiano accanto al furgone che la chiama",
  },
  newHome: {
    src: "/foto/come-funziona/chiavi-casa.jpg",
    alt: "Coppia distesa sul pavimento tra gli scatoloni con in mano le chiavi della casa nuova",
    credit: { title: "Coppia con le chiavi della casa nuova tra gli scatoloni", author: "Vitaly Gariev", ...PEXELS, page: "https://www.pexels.com/it-it/foto/36729696/" },
  },
} satisfies Record<string, CategoryPhoto>;
