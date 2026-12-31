/**
 * Foto delle categorie in Home, da archivi aperti (scaricate con assets.mjs della taste-skill, fonti in
 * public/foto/categorie/credits.json). Mostrano il mestiere, non i partner: i crediti sono in fondo alla pagina Termini (MediaCredits).
 */
export type CategoryPhoto = {
  src: string;
  alt: string;
  /** Assente per le foto create con l'IA, dichiarate tutte insieme in MediaCredits. */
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

const PEXELS = { license: "Licenza Pexels", licenseUrl: "https://www.pexels.com/it-it/license/" };

/** Foto di Pexels in Home (schede di ricerca) e Per i professionisti, riconosciute confrontandole con gli originali (31/12/2026). */
export const PEXELS_PHOTOS = {
  professionals: {
    src: "/foto/home/professionisti-card-v2.jpg",
    alt: "Artigiano che monta una finestra in una stanza in ristrutturazione",
    credit: { title: "Artigiano che monta una finestra", author: "Ksenia Chernaya", ...PEXELS, page: "https://www.pexels.com/photo/faceless-handyman-mounting-window-in-new-house-5691551/" },
  },
  agencies: {
    src: "/foto/home/agenzia-card.jpg",
    alt: "Agente immobiliare sorridente con il portatile sotto il braccio",
    credit: { title: "Donna sorridente con il portatile sotto il braccio", author: "Pavel Danilyuk", ...PEXELS, page: "https://www.pexels.com/photo/7518984/" },
  },
  forProfessionals: {
    src: "/foto/per-i-professionisti-3.jpg",
    alt: "Professionista che esamina un progetto con una coppia attorno a un tavolo",
    credit: { title: "Coppia che guarda un progetto con un professionista", author: "Alena Darmel", ...PEXELS, page: "https://www.pexels.com/photo/man-and-woman-standing-near-brown-wooden-table-7641857/" },
  },
} satisfies Record<string, CategoryPhoto>;

/** Foto della pagina Chi siamo, tutte create con l'IA (Higgsfield, 28-30/12/2026): dichiarate in MediaCredits. */
export const ABOUT_PHOTOS = {
  hero: {
    src: "/foto/chi-siamo/apertura-facciata.jpg",
    alt: "Facciata bianca di una casa veneta al tramonto, con persiane e porta verdi e un artigiano che monta la lampada accanto alla porta",
  },
  why: {
    src: "/foto/chi-siamo/perche-esistiamo-divano-calda.jpg",
    alt: "Coppia sul divano verde davanti a un tavolino pieno di biglietti da visita; sopra di loro una barra di ricerca con scritto gecoitalia.it",
  },
  businesses: {
    src: "/foto/chi-siamo/cosa-imprese-attrezzi-luce.jpg",
    alt: "Attrezzi dei mestieri della casa, un po' usati, in ordine su un tavolo chiaro: chiavi di casa, metro e matita, chiave inglese, cercafase, filo elettrico, pennello, cazzuola e un rotolo di disegni",
  },
  profile: {
    src: "/foto/chi-siamo/cosa-scheda-bacheca-luce.jpg",
    alt: "Bacheca di sughero con le foto dei lavori su case venete (tetto di coppi, travi, portici, pavimento alla veneziana) e un foglio scritto a mano con servizi e orari",
  },
  contact: {
    src: "/foto/chi-siamo/cosa-contatto-agenda-luce.jpg",
    alt: "Telefono che squilla accanto a un'agenda marrone aperta con 7 marzo, 13:30 cerchiato a matita e una tazzina di caffè",
  },
} satisfies Record<string, CategoryPhoto>;

/**
 * Foto della pagina Come funziona, tutte create con l'IA (22/12/2026, stessa villa dei volantini): dichiarate in MediaCredits.
 * Prima erano da Pexels: foto e crediti tolti.
 */
export const HOW_PHOTOS = {
  hero: {
    src: "/foto/come-funziona/apertura-villa.jpg",
    alt: "Coppia che cammina in giardino verso la villa e alza le chiavi di casa, al tramonto",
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
    src: "/foto/come-funziona/richiamato-coppia.jpg",
    alt: "Foto divisa in due: a sinistra l'artigiano al telefono accanto al furgone, a destra la coppia davanti a casa che risponde in vivavoce",
  },
  newHome: {
    src: "/foto/come-funziona/chiusura-villa-sera.jpg",
    alt: "La villa la sera con le luci accese e una coppia seduta sui gradini della terrazza",
  },
} satisfies Record<string, CategoryPhoto>;
