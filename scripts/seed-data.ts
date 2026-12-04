/**
 * Dati di esempio per sviluppo e demo, coerenti con le schermate Figma.
 * Nomi di aziende e persone sono inventati. Tutti i 560 comuni del Veneto arrivano dalla migrazione
 * 0018_comuni_veneto (elenco ISTAT); qui restano quelli usati dagli esempi, con coordinate e frazioni scritte a mano.
 */

export const REGIONS = [{ id: 5, name: "Veneto", slug: "veneto", active: true }];

export const PROVINCES = [
  { id: 23, code: "VR", name: "Verona", slug: "verona" },
  { id: 24, code: "VI", name: "Vicenza", slug: "vicenza" },
  { id: 25, code: "BL", name: "Belluno", slug: "belluno" },
  { id: 26, code: "TV", name: "Treviso", slug: "treviso" },
  { id: 27, code: "VE", name: "Venezia", slug: "venezia" },
  { id: 28, code: "PD", name: "Padova", slug: "padova" },
  { id: 29, code: "RO", name: "Rovigo", slug: "rovigo" },
];

export const MUNICIPALITIES = [
  { id: 28060, provinceId: 28, name: "Padova", lat: 45.4064, lng: 11.8768, aliases: [] },
  { id: 28001, provinceId: 28, name: "Abano Terme", lat: 45.36, lng: 11.79, aliases: [] },
  { id: 28003, provinceId: 28, name: "Albignasego", lat: 45.347, lng: 11.859, aliases: [] },
  { id: 28016, provinceId: 28, name: "Cadoneghe", lat: 45.44, lng: 11.928, aliases: [] },
  { id: 28058, provinceId: 28, name: "Noventa Padovana", lat: 45.415, lng: 11.953, aliases: [] },
  { id: 28072, provinceId: 28, name: "Rubano", lat: 45.427, lng: 11.788, aliases: [] },
  { id: 28086, provinceId: 28, name: "Selvazzano Dentro", lat: 45.395, lng: 11.786, aliases: ["Selvazzano"] },
  { id: 28100, provinceId: 28, name: "Vigonza", lat: 45.443, lng: 11.985, aliases: [] },
  { id: 27042, provinceId: 27, name: "Venezia", lat: 45.4408, lng: 12.3155, aliases: ["Mestre", "Marghera", "Lido di Venezia", "Venezia-Mestre"] },
  { id: 27008, provinceId: 27, name: "Chioggia", lat: 45.219, lng: 12.279, aliases: ["Sottomarina"] },
  { id: 27024, provinceId: 27, name: "Mirano", lat: 45.493, lng: 12.108, aliases: [] },
  { id: 27026, provinceId: 27, name: "Noale", lat: 45.55, lng: 12.071, aliases: [] },
  { id: 26086, provinceId: 26, name: "Treviso", lat: 45.6669, lng: 12.243, aliases: [] },
  { id: 26043, provinceId: 26, name: "Mogliano Veneto", lat: 45.562, lng: 12.237, aliases: ["Mogliano"] },
  { id: 26012, provinceId: 26, name: "Castelfranco Veneto", lat: 45.671, lng: 11.927, aliases: ["Castelfranco"] },
  { id: 24116, provinceId: 24, name: "Vicenza", lat: 45.5455, lng: 11.5354, aliases: [] },
  { id: 23091, provinceId: 23, name: "Verona", lat: 45.4384, lng: 10.9916, aliases: [] },
  { id: 29041, provinceId: 29, name: "Rovigo", lat: 45.07, lng: 11.79, aliases: [] },
  { id: 25006, provinceId: 25, name: "Belluno", lat: 46.1425, lng: 12.2167, aliases: [] },
];

type Unit = "flat" | "sqm" | "hour" | "visit" | "percent" | "month" | "unit";

export const CATEGORIES: {
  slug: string;
  partnerType: "agency" | "technician" | "artisan" | "b2b";
  name: string;
  pluralName: string;
  icon: string;
  services: [slug: string, name: string, unit: Unit][];
}[] = [
  {
    slug: "agenzia-immobiliare",
    partnerType: "agency",
    name: "Agenzia immobiliare",
    pluralName: "Agenzie immobiliari",
    icon: "building",
    services: [
      ["compravendita", "Compravendita", "percent"],
      ["valutazione", "Valutazione immobile", "flat"],
      ["affitti", "Locazione residenziale", "month"],
      ["foto-planimetria", "Foto professionali e planimetria", "flat"],
    ],
  },
  {
    slug: "idraulico",
    partnerType: "artisan",
    name: "Idraulico",
    pluralName: "Idraulici",
    icon: "droplet",
    services: [
      ["sopralluogo", "Sopralluogo", "flat"],
      ["caldaia", "Sostituzione caldaia a condensazione", "flat"],
      ["bagno", "Rifacimento bagno completo", "flat"],
      ["manutenzione-caldaia", "Manutenzione caldaia annuale", "visit"],
      ["climatizzazione", "Installazione climatizzatore", "unit"],
      ["perdite", "Perdite e riparazioni", "visit"],
      ["pompa-di-calore", "Pompa di calore", "flat"],
    ],
  },
  {
    slug: "elettricista",
    partnerType: "artisan",
    name: "Elettricista",
    pluralName: "Elettricisti",
    icon: "zap",
    services: [
      ["impianto", "Rifacimento impianto elettrico", "sqm"],
      ["certificazione", "Certificazione di conformità", "flat"],
      ["pronto-intervento", "Pronto intervento", "visit"],
      ["fotovoltaico", "Impianto fotovoltaico", "flat"],
    ],
  },
  {
    slug: "geometra",
    partnerType: "technician",
    name: "Geometra",
    pluralName: "Geometri",
    icon: "ruler",
    services: [
      ["pratiche-catastali", "Pratiche catastali", "flat"],
      ["ape", "Certificato APE", "flat"],
      ["successioni", "Successioni", "flat"],
      ["cila", "CILA e sanatorie", "flat"],
    ],
  },
  {
    slug: "architetto",
    partnerType: "technician",
    name: "Architetto",
    pluralName: "Architetti",
    icon: "ruler",
    services: [
      ["progetto-ristrutturazione", "Progetto di ristrutturazione", "flat"],
      ["interior-design", "Interior design", "sqm"],
      ["direzione-lavori", "Direzione lavori", "percent"],
    ],
  },
  {
    slug: "imbianchino",
    partnerType: "artisan",
    name: "Imbianchino",
    pluralName: "Imbianchini",
    icon: "roller",
    services: [
      ["tinteggiatura", "Tinteggiatura interni", "sqm"],
      ["cappotto", "Cappotto termico", "sqm"],
      ["decorazioni", "Decorazioni e stucchi", "sqm"],
    ],
  },
  {
    slug: "ristrutturazioni",
    partnerType: "artisan",
    name: "Impresa di ristrutturazioni",
    pluralName: "Imprese di ristrutturazioni",
    icon: "wrench",
    services: [
      ["ristrutturazione-completa", "Ristrutturazione completa", "sqm"],
      ["bagno", "Rifacimento bagno", "flat"],
      ["cartongesso", "Posa cartongesso", "sqm"],
    ],
  },
];

/**
 * Questionari del modulo di richiesta (PRD §5.5; per servizio dal 4/12/2026): per ogni categoria le domande comuni
 * (`all`) e quelle di un solo servizio (`services`, per slug) o, per le agenzie, di un solo tipo di richiesta
 * (`requests`). Il cliente vede le comuni più quelle del lavoro scelto. Domande prese da quello che le ditte chiedono
 * per un primo preventivo (traslochi: piani e arrivo; idraulici: caldaia, perdita, sanitari; agenzie: budget, mutuo,
 * stato dell'immobile). Le chiavi sono uniche nella categoria: sono il nome della risposta salvata con la richiesta.
 * Il seed le usa per le categorie che crea lui; la migrazione 0044_questionari è generata da qui.
 */
export type QuestionSeed = {
  key: string;
  label: string;
  type: "text" | "textarea" | "number" | "select";
  options?: string[];
  required?: boolean;
  help?: string;
};

export type Questionnaire = { all?: QuestionSeed[]; services?: Record<string, QuestionSeed[]>; requests?: Record<string, QuestionSeed[]> };

const select = (key: string, label: string, options: string[], required = false): QuestionSeed => ({ key, label, type: "select", options, required });
const number = (key: string, label: string, help = "Anche una stima va bene"): QuestionSeed => ({ key, label, type: "number", help });
const text = (key: string, label: string, help?: string): QuestionSeed => ({ key, label, type: "text", help });

const HOME = ["Appartamento", "Casa indipendente", "Villetta a schiera", "Ufficio o negozio"];
const home = (options = HOME) => select("immobile", "Tipo di immobile", options, true);
const YES_NO = ["Sì", "No"];
const YES_NO_MAYBE = ["Sì", "No", "Non so"];
const FLOOR = ["Piano terra", "Piano alto con ascensore", "Piano alto senza ascensore"];
const URGENCY = ["Sì, è un'emergenza", "Entro oggi o domani", "Nei prossimi giorni"];
const ROOMS = ["Tutta la casa", "Zona giorno", "Cucina", "Camere", "Bagno"];
const BATHROOM_WORK = ["Rifare tutto il bagno", "Sostituire i sanitari", "Da vasca a doccia", "Solo impianto idraulico"];
const SMALL_BUDGET = ["Fino a 1.000 €", "1.000 – 5.000 €", "5.000 – 15.000 €", "Oltre 15.000 €", "Non so ancora"];
const BIG_BUDGET = ["Fino a 30.000 €", "30.000 – 80.000 €", "80.000 – 150.000 €", "Oltre 150.000 €", "Non so ancora"];
const PROPERTY = ["Appartamento", "Casa indipendente", "Villetta a schiera", "Rustico o casale", "Terreno", "Ufficio o negozio"];
const BEDROOMS = ["1", "2", "3", "4 o più"];
const MORTGAGE = ["Sì, già approvato", "Sì, da chiedere", "No", "Non so ancora"];
const TILES = ["Sì, le ho già", "No, da scegliere"];
const HOUSE_SIZE = ["Monolocale", "2 o 3 locali", "4 o 5 locali", "Più di 5 locali"];
const ARRIVAL = "Il comune di partenza lo scrivi al passo dopo";

export const QUESTIONS: Record<string, Questionnaire> = {
  "agenzia-immobiliare": {
    requests: {
      "Voglio comprare casa": [
        select("acq_tipo", "Che immobile cerchi?", PROPERTY, true),
        text("acq_zona", "In quali zone o comuni cerchi?", "Anche più di uno"),
        select("acq_camere", "Quante camere da letto?", BEDROOMS),
        select("acq_budget", "Budget massimo", ["Fino a 150.000 €", "150.000 – 250.000 €", "250.000 – 400.000 €", "Oltre 400.000 €"]),
        select("acq_mutuo", "Ti serve un mutuo?", MORTGAGE),
        select("acq_vendita", "Devi prima vendere la casa in cui abiti?", YES_NO),
      ],
      "Voglio vendere o far valutare un immobile": [
        select("ven_tipo", "Tipo di immobile", PROPERTY, true),
        number("ven_mq", "Metri quadri"),
        select("ven_camere", "Quante camere da letto?", BEDROOMS),
        select("ven_stato", "Com'è l'immobile?", ["Nuovo o ristrutturato da poco", "In buono stato", "Da rinnovare", "Da ristrutturare"]),
        select("ven_obiettivo", "Cosa vuoi fare?", ["Vendere", "Solo sapere quanto vale", "Decidere se vendere o affittare"]),
        select("ven_libero", "Oggi l'immobile è", ["Libero", "Abitato da me", "Affittato"]),
      ],
      "Cerco casa in affitto": [
        select("aff_tipo", "Che immobile cerchi?", ["Appartamento", "Casa indipendente", "Stanza", "Ufficio o negozio"], true),
        text("aff_zona", "In quali zone o comuni cerchi?", "Anche più di uno"),
        select("aff_camere", "Quante camere da letto?", BEDROOMS),
        select("aff_canone", "Affitto massimo al mese", ["Fino a 600 €", "600 – 900 €", "900 – 1.300 €", "Oltre 1.300 €"]),
        select("aff_arredato", "Lo vuoi arredato?", ["Sì", "No", "Indifferente"]),
        select("aff_durata", "Per quanto tempo?", ["Contratto lungo (4+4 o 3+2)", "Transitorio (fino a 18 mesi)", "Per studenti"]),
      ],
      "Voglio dare in affitto un immobile": [
        select("loc_tipo", "Tipo di immobile", PROPERTY, true),
        number("loc_mq", "Metri quadri"),
        select("loc_arredato", "È arredato?", ["Sì", "In parte", "No"]),
        select("loc_libero", "Quando è libero?", ["Subito", "Entro 3 mesi", "Più avanti"]),
        select("loc_servizio", "Cosa ti serve dall'agenzia?", ["Trovare l'inquilino", "Trovare l'inquilino e gestire l'affitto", "Un consiglio sul canone"]),
      ],
      "Informazioni su un immobile del portfolio": [
        text("info_immobile", "Quale immobile ti interessa?", "Il titolo o il comune dell'annuncio"),
        select("info_cosa", "Cosa vorresti?", ["Fissare una visita", "Avere più informazioni", "Fare un'offerta"]),
        select("info_mutuo", "Ti serve un mutuo?", MORTGAGE),
      ],
    },
  },

  idraulico: {
    all: [home()],
    services: {
      sopralluogo: [select("sop_motivo", "Per cosa serve il sopralluogo?", ["Perdita o guasto", "Caldaia o riscaldamento", "Bagno o cucina", "Nuovo impianto", "Altro"])],
      caldaia: [
        select("cal_attuale", "Che caldaia hai oggi?", ["A gas tradizionale", "A condensazione", "A gasolio, GPL o pellet", "Nessuna caldaia", "Non so"]),
        select("cal_anni", "Quanti anni ha?", ["Meno di 10", "Da 10 a 15", "Più di 15", "Non so"]),
        select("cal_uso", "A cosa serve?", ["Riscaldamento e acqua calda", "Solo acqua calda", "Solo riscaldamento"]),
        select("cal_bonus", "Vuoi usare detrazioni o Conto termico?", YES_NO_MAYBE),
      ],
      bagno: [
        select("bag_lavoro", "Che lavoro serve?", BATHROOM_WORK),
        number("bag_mq", "Metri quadri del bagno"),
        select("bag_quanti", "Quanti bagni?", ["1", "2", "3 o più"]),
      ],
      "manutenzione-caldaia": [
        select("man_tipo", "Che caldaia hai?", ["A gas", "A condensazione", "A gasolio o pellet", "Non so"]),
        select("man_ultima", "Ultimo controllo", ["Meno di 1 anno fa", "Da 1 a 2 anni fa", "Più di 2 anni fa", "Non so"]),
        select("man_libretto", "Hai il libretto d'impianto?", YES_NO_MAYBE),
      ],
      climatizzazione: [
        select("cli_lavoro", "Che lavoro serve?", ["Nuova installazione", "Sostituzione", "Manutenzione o ricarica del gas"]),
        number("cli_split", "Quanti condizionatori (split)?", "Di solito uno per stanza"),
        select("cli_predisposizione", "C'è già la predisposizione?", YES_NO_MAYBE),
      ],
      perdite: [
        select("per_dove", "Dove vedi il problema?", ["Rubinetto o sanitario", "Tubo a vista", "Macchia su muro o soffitto", "Scarico intasato", "Caldaia", "Non si vede, ma la bolletta è alta"]),
        select("per_urgenza", "È urgente?", URGENCY),
      ],
      "pompa-di-calore": [
        select("pdc_attuale", "Come scaldi la casa oggi?", ["Caldaia a gas", "Caldaia a gasolio o GPL", "Stufa o camino", "Casa nuova, niente impianto"]),
        number("pdc_mq", "Metri quadri da scaldare"),
        select("pdc_uso", "A cosa ti serve?", ["Solo riscaldamento", "Riscaldamento e acqua calda", "Anche per rinfrescare d'estate"]),
        select("pdc_fotovoltaico", "Hai il fotovoltaico?", ["Sì", "No", "Lo sto valutando"]),
      ],
    },
  },

  elettricista: {
    all: [home()],
    services: {
      impianto: [
        select("imp_lavoro", "Che lavoro serve?", ["Rifacimento completo", "Rifacimento di una parte", "Nuove prese o punti luce", "Nuovo quadro elettrico"]),
        number("imp_mq", "Metri quadri della casa"),
        select("imp_anni", "Quanti anni ha l'impianto?", ["Meno di 20", "Da 20 a 40", "Più di 40", "Non so"]),
        select("imp_domotica", "Ti interessa la domotica?", ["Sì", "No", "Vorrei saperne di più"]),
      ],
      certificazione: [
        select("cer_documento", "Che documento ti serve?", ["Dichiarazione di conformità (DiCo)", "Dichiarazione di rispondenza (DiRi)", "Non so"]),
        select("cer_motivo", "Per cosa ti serve?", ["Vendita o affitto", "Aumento di potenza o nuovo contatore", "Pratica edilizia o bonus", "Altro"]),
        number("cer_mq", "Metri quadri della casa"),
      ],
      "pronto-intervento": [
        select("pi_problema", "Cosa succede?", ["Salta la corrente", "Manca la corrente in una parte della casa", "Presa o interruttore guasto", "Odore di bruciato o scintille", "Altro"]),
        select("pi_urgenza", "È urgente?", URGENCY),
      ],
      fotovoltaico: [
        select("fv_tetto", "Che tetto hai?", ["A falde con tegole", "Piano", "In lamiera", "Non so"]),
        select("fv_bolletta", "Quanto spendi di luce al mese?", ["Fino a 80 €", "Da 80 a 150 €", "Oltre 150 €"]),
        select("fv_accumulo", "Vuoi le batterie di accumulo?", YES_NO_MAYBE),
        select("fv_esistente", "Hai già un impianto?", ["No, è nuovo", "Sì, da ampliare", "Sì, da riparare"]),
      ],
    },
  },

  geometra: {
    all: [home(["Appartamento", "Casa indipendente", "Villetta a schiera", "Terreno", "Ufficio o negozio", "Capannone"])],
    services: {
      "pratiche-catastali": [
        select("cat_pratica", "Che pratica ti serve?", ["Aggiornare la planimetria", "Accatastare un immobile nuovo", "Frazionamento o fusione", "Controllo di visure e planimetrie", "Non so"]),
        select("cat_documenti", "Hai già visura e planimetria?", ["Sì", "Solo alcuni documenti", "No"]),
      ],
      ape: [
        number("ape_mq", "Metri quadri"),
        select("ape_motivo", "Per cosa ti serve l'APE?", ["Vendita", "Affitto", "Bonus o detrazioni", "Altro"]),
        select("ape_riscaldamento", "Che riscaldamento c'è?", ["Autonomo", "Centralizzato", "Pompa di calore", "Non so"]),
      ],
      successioni: [
        select("suc_immobili", "Quanti immobili ci sono nell'eredità?", ["Nessuno", "1", "Da 2 a 3", "4 o più"]),
        select("suc_veneto", "Sono tutti in Veneto?", YES_NO_MAYBE),
        select("suc_testamento", "C'è un testamento?", YES_NO_MAYBE),
      ],
      cila: [
        select("cila_pratica", "Che lavoro devi fare o mettere in regola?", ["Lavori interni (CILA)", "Lavori più importanti (SCIA)", "Sanatoria di un abuso", "Non so"]),
        number("cila_mq", "Metri quadri interessati"),
        select("cila_bonus", "Vuoi usare bonus o detrazioni?", YES_NO_MAYBE),
      ],
    },
  },

  architetto: {
    all: [home(["Appartamento", "Casa indipendente", "Villetta a schiera", "Rustico o casale", "Ufficio o negozio"])],
    services: {
      "progetto-ristrutturazione": [
        select("pr_intervento", "Che intervento?", ["Ristrutturazione completa", "Una parte della casa", "Ampliamento o cambio d'uso", "Nuova costruzione"]),
        number("pr_mq", "Metri quadri"),
        select("pr_anno", "Quando è stato costruito?", ["Prima del 1970", "Dal 1970 al 2000", "Dopo il 2000", "Non so"]),
        select("pr_budget", "Budget indicativo dei lavori", BIG_BUDGET),
      ],
      "interior-design": [
        select("int_ambienti", "Quali ambienti?", ROOMS),
        number("int_mq", "Metri quadri"),
        select("int_servizio", "Cosa ti serve?", ["Solo il progetto", "Progetto e scelta degli arredi", "Progetto e direzione lavori"]),
      ],
      "direzione-lavori": [
        select("dl_progetto", "Hai già progetto e permessi?", ["Sì", "Solo il progetto", "No"]),
        select("dl_impresa", "Hai già scelto l'impresa?", YES_NO),
        select("dl_importo", "Importo indicativo dei lavori", ["Fino a 50.000 €", "50.000 – 150.000 €", "Oltre 150.000 €", "Non so ancora"]),
      ],
    },
  },

  imbianchino: {
    all: [home()],
    services: {
      tinteggiatura: [
        select("tin_stanze", "Quante stanze?", ["1", "Da 2 a 3", "Da 4 a 6", "Tutta la casa"]),
        number("tin_mq", "Metri quadri di pavimento", "Anche una stima: le pareti si calcolano da qui"),
        select("tin_pareti", "Ci sono muffa, crepe o macchie?", ["No", "Sì, poche", "Sì, molte"]),
        select("tin_arredata", "La casa è arredata?", ["Sì", "No, è vuota"]),
      ],
      cappotto: [
        number("cap_mq", "Metri quadri di facciata"),
        select("cap_piani", "Quanti piani ha l'edificio?", ["1", "2", "3 o più"]),
        select("cap_bonus", "Vuoi usare le detrazioni?", YES_NO_MAYBE),
      ],
      decorazioni: [
        select("dec_finitura", "Che finitura ti interessa?", ["Stucco veneziano", "Effetti decorativi", "Carta da parati", "Cornici e stucchi", "Altro"]),
        number("dec_mq", "Metri quadri di parete"),
      ],
    },
  },

  ristrutturazioni: {
    all: [home()],
    services: {
      "ristrutturazione-completa": [
        select("rc_lavori", "Cosa va rifatto?", ["Tutto, impianti compresi", "Pavimenti, bagni e cucina", "Solo alcune stanze"]),
        number("rc_mq", "Metri quadri"),
        select("rc_progetto", "Hai già un progetto o un tecnico?", ["Sì", "No, serve anche il progetto"]),
        select("rc_abitata", "La casa sarà abitata durante i lavori?", YES_NO),
        select("rc_budget", "Budget indicativo", BIG_BUDGET),
      ],
      bagno: [
        select("rb_lavoro", "Che lavoro serve?", BATHROOM_WORK),
        number("rb_mq", "Metri quadri del bagno"),
        select("rb_budget", "Budget indicativo", SMALL_BUDGET),
      ],
      cartongesso: [
        select("cg_lavoro", "Cosa vuoi realizzare?", ["Parete divisoria", "Controsoffitto", "Controparete o isolamento", "Libreria o nicchie"]),
        number("cg_mq", "Metri quadri"),
      ],
    },
  },

  "designer-interni": {
    all: [home()],
    services: {
      "progetto-interni": [
        select("di_ambienti", "Quali ambienti?", ROOMS),
        number("di_mq", "Metri quadri"),
        select("di_stile", "Hai già uno stile in mente?", ["Moderno", "Classico", "Industriale", "Scandinavo", "Da scegliere insieme"]),
        select("di_budget", "Budget indicativo", SMALL_BUDGET),
      ],
      "arredamento-su-misura": [
        select("asm_cosa", "Cosa vuoi su misura?", ["Cucina", "Armadi e cabine armadio", "Librerie e pareti attrezzate", "Mobili del bagno", "Altro"]),
        select("asm_misure", "Hai già misure o planimetria?", YES_NO),
      ],
      "home-staging": [
        select("hs_motivo", "Lo prepari per", ["Vendita", "Affitto", "Affitto breve"]),
        select("hs_arredato", "È arredato?", ["Sì", "In parte", "No, è vuoto"]),
        number("hs_mq", "Metri quadri"),
      ],
      "consulenza-colori": [
        select("cc_ambienti", "Quali ambienti?", ROOMS),
        select("cc_modo", "Come preferisci la consulenza?", ["A casa mia", "Online", "Indifferente"]),
      ],
      "progetto-illuminazione": [
        select("il_ambienti", "Dove?", ["Tutta la casa", "Zona giorno", "Cucina", "Esterni o giardino", "Negozio o ufficio"]),
        select("il_lavori", "Si possono fare lavori all'impianto?", ["Sì", "No, solo lampade", "Non so"]),
      ],
    },
  },

  giardiniere: {
    all: [home(["Casa indipendente", "Villetta a schiera", "Condominio", "Ufficio o azienda"])],
    services: {
      "manutenzione-giardino": [
        number("mg_mq", "Metri quadri del giardino"),
        select("mg_frequenza", "Ogni quanto?", ["Ogni settimana", "Ogni 2 settimane", "Ogni mese", "Solo in primavera ed estate"]),
        select("mg_cosa", "Cosa comprende?", ["Solo prato", "Prato e siepi", "Tutto il giardino"]),
      ],
      "taglio-prato-siepi": [
        number("tps_mq", "Metri quadri di prato"),
        number("tps_siepe", "Metri di siepe", "Lunghezza indicativa, 0 se non c'è"),
        select("tps_frequenza", "Una volta o periodico?", ["Una volta", "Periodico"]),
      ],
      potatura: [
        number("pot_alberi", "Quanti alberi?"),
        select("pot_altezza", "Quanto sono alti?", ["Fino a 5 metri", "Da 5 a 10 metri", "Oltre 10 metri"]),
        select("pot_rami", "Vanno portati via i rami?", YES_NO),
      ],
      "progettazione-giardini": [
        select("pg_cosa", "Cosa vuoi realizzare?", ["Giardino nuovo", "Rifare un giardino esistente", "Aiuole o orto", "Terrazzo o balcone"]),
        number("pg_mq", "Metri quadri"),
        select("pg_budget", "Budget indicativo", SMALL_BUDGET),
      ],
      irrigazione: [
        select("irr_lavoro", "Che lavoro serve?", ["Nuovo impianto automatico", "Ampliamento", "Riparazione"]),
        number("irr_mq", "Metri quadri da irrigare"),
        select("irr_acqua", "Da dove arriva l'acqua?", ["Rubinetto", "Pozzo", "Tutti e due", "Non c'è ancora"]),
      ],
      prato: [
        select("pra_tipo", "Come lo vuoi?", ["Prato a rotoli", "Semina", "Non so"]),
        number("pra_mq", "Metri quadri"),
        select("pra_terreno", "Il terreno è già pronto?", ["Sì", "No, va preparato", "Non so"]),
      ],
      piscine: [
        select("pis_tipo", "Cosa hai?", ["Piscina interrata", "Piscina fuori terra", "Vasca idromassaggio", "Laghetto o fontana"]),
        select("pis_servizio", "Che servizio ti serve?", ["Pulizia una volta", "Manutenzione periodica", "Apertura o chiusura di stagione"]),
      ],
    },
  },

  "impresa-pulizie": {
    all: [home(["Appartamento", "Casa indipendente", "Villetta a schiera", "Condominio", "Ufficio o negozio"])],
    services: {
      "pulizie-ordinarie": [
        number("po_mq", "Metri quadri da pulire"),
        select("po_frequenza", "Ogni quanto?", ["Una volta", "Ogni settimana", "Ogni 2 settimane", "Ogni mese"]),
        select("po_ore", "Quante ore per volta?", ["2", "3", "4 o più", "Non so"]),
        select("po_prodotti", "Chi porta i prodotti?", ["Li ho io", "L'impresa"]),
      ],
      "pulizia-fondo": [
        number("pf_mq", "Metri quadri da pulire"),
        select("pf_motivo", "Per quale occasione?", ["Prima di entrare in casa", "Dopo un trasloco", "Fine affitto", "Pulizia di stagione"]),
        select("pf_arredata", "La casa è arredata?", YES_NO),
      ],
      "fine-cantiere": [
        number("fc_mq", "Metri quadri da pulire"),
        select("fc_lavori", "Che lavori sono stati fatti?", ["Ristrutturazione completa", "Tinteggiatura", "Lavori in una parte della casa"]),
        select("fc_vetri", "Ci sono vetri e infissi da pulire?", YES_NO),
      ],
      condomini: [
        number("con_scale", "Quante scale o ingressi?"),
        number("con_piani", "Quanti piani?"),
        select("con_frequenza", "Ogni quanto?", ["Ogni settimana", "Ogni 2 settimane", "Ogni mese"]),
      ],
      "uffici-negozi": [
        number("un_mq", "Metri quadri da pulire"),
        select("un_frequenza", "Ogni quanto?", ["Ogni giorno", "2 o 3 volte a settimana", "Ogni settimana", "Una volta"]),
        select("un_orario", "Quando si può pulire?", ["Durante l'orario di lavoro", "Fuori orario", "Nel fine settimana"]),
      ],
      vetri: [
        number("vet_finestre", "Quante finestre o vetrate?"),
        select("vet_altezza", "Ci sono vetri in alto o difficili da raggiungere?", YES_NO),
      ],
    },
  },

  piastrellista: {
    all: [home()],
    services: {
      "posa-pavimenti": [
        number("pp_mq", "Metri quadri da posare"),
        select("pp_materiale", "Che materiale?", ["Gres porcellanato", "Ceramica", "Parquet o laminato", "Marmo o pietra", "Non so ancora"]),
        select("pp_sotto", "Cosa c'è sotto?", ["Un pavimento vecchio da togliere", "Un pavimento su cui posare sopra", "Un massetto nuovo", "Non so"]),
        select("pp_piastrelle", "Hai già il materiale?", TILES),
      ],
      "rivestimento-bagno": [
        number("rvb_mq", "Metri quadri di parete"),
        select("rvb_altezza", "Fino a che altezza?", ["Tutta la parete", "Circa 120 cm", "Solo la zona doccia"]),
        select("rvb_vecchio", "C'è un rivestimento da togliere?", YES_NO),
        select("rvb_piastrelle", "Hai già le piastrelle?", TILES),
      ],
      "rivestimento-cucina": [
        number("rvc_metri", "Metri di parete da rivestire", "Lunghezza indicativa"),
        select("rvc_vecchio", "C'è un rivestimento da togliere?", YES_NO),
        select("rvc_piastrelle", "Hai già le piastrelle?", TILES),
      ],
      "pavimenti-esterni": [
        select("pe_dove", "Dove?", ["Terrazzo", "Balcone", "Cortile o vialetto", "Bordo piscina"]),
        number("pe_mq", "Metri quadri"),
        select("pe_infiltrazioni", "Ci sono infiltrazioni d'acqua sotto?", YES_NO_MAYBE),
      ],
      "rimozione-pavimenti": [
        select("rp_cosa", "Cosa va tolto?", ["Piastrelle", "Parquet o moquette", "Pavimento e massetto"]),
        number("rp_mq", "Metri quadri"),
        select("rp_smaltimento", "Serve anche lo smaltimento?", YES_NO),
      ],
      "riparazione-piastrelle": [
        select("rip_problema", "Che problema c'è?", ["Piastrelle rotte o crepate", "Piastrelle che si muovono o suonano vuote", "Fughe da rifare"]),
        number("rip_quante", "Quante piastrelle?"),
        select("rip_ricambio", "Hai piastrelle uguali di ricambio?", YES_NO),
      ],
    },
  },

  serramentista: {
    all: [home(["Appartamento", "Casa indipendente", "Villetta a schiera", "Condominio", "Ufficio o negozio"])],
    services: {
      finestre: [
        number("fin_quante", "Quante finestre e portefinestre?"),
        select("fin_materiale", "Materiale preferito", ["PVC", "Legno", "Alluminio", "Legno-alluminio", "Non so ancora"]),
        select("fin_oscuranti", "Vanno cambiati anche tapparelle o scuri?", YES_NO),
        select("fin_bonus", "Vuoi usare le detrazioni fiscali?", YES_NO_MAYBE),
      ],
      "porte-blindate": [
        select("pb_dove", "Che porta?", ["Porta di casa", "Portoncino esterno", "Porta di cantina o garage"]),
        select("pb_classe", "Classe di sicurezza", ["Classe 3", "Classe 4", "Non so"]),
        select("pb_telaio", "Va tolto il vecchio telaio?", YES_NO_MAYBE),
      ],
      "porte-interne": [
        number("pi_quante", "Quante porte?"),
        select("pi_apertura", "Che apertura?", ["A battente", "Scorrevole esterna al muro", "Scorrevole a scomparsa", "Non so"]),
        select("pi_finitura", "Che finitura?", ["Laminato", "Legno", "Laccata", "Vetro", "Non so ancora"]),
      ],
      "tapparelle-persiane": [
        select("tap_cosa", "Cosa?", ["Tapparelle", "Persiane", "Scuri"]),
        number("tap_quante", "Quante?"),
        select("tap_lavoro", "Che lavoro serve?", ["Nuove", "Sostituzione", "Riparazione", "Motorizzazione"]),
      ],
      zanzariere: [
        number("zan_quante", "Quante zanzariere?"),
        select("zan_dove", "Per", ["Finestre", "Portefinestre", "Finestre e portefinestre"]),
        select("zan_modello", "Che modello?", ["A rullo", "Plissettata", "Fissa", "Non so"]),
      ],
      "tende-pergole": [
        select("ten_cosa", "Cosa ti serve?", ["Tenda da sole", "Pergola", "Pergola bioclimatica", "Vetrata o veranda"]),
        number("ten_larghezza", "Larghezza in metri"),
        select("ten_motore", "Motorizzata?", YES_NO_MAYBE),
      ],
      "riparazione-infissi": [
        select("ri_problema", "Che problema c'è?", ["Non chiude bene", "Spifferi o infiltrazioni", "Maniglia o ferramenta rotta", "Vetro rotto", "Altro"]),
        number("ri_quanti", "Quanti infissi?"),
        select("ri_materiale", "Di che materiale sono?", ["PVC", "Legno", "Alluminio", "Non so"]),
      ],
    },
  },

  // Il comune di partenza è quello del passo "Dove e quando?": qui si chiede l'arrivo.
  traslochi: {
    services: {
      "trasloco-casa": [
        text("tc_arrivo", "Comune di arrivo", ARRIVAL),
        select("tc_casa", "Quanto è grande la casa?", HOUSE_SIZE),
        select("tc_piano_partenza", "Piano di partenza", FLOOR),
        select("tc_piano_arrivo", "Piano di arrivo", FLOOR),
        select("tc_servizi", "Cosa ti serve oltre al trasporto?", ["Niente, solo trasporto", "Smontaggio e montaggio mobili", "Imballaggio", "Servizio completo"]),
      ],
      "trasloco-uffici": [
        text("tu_arrivo", "Comune di arrivo", ARRIVAL),
        number("tu_postazioni", "Quante postazioni di lavoro?"),
        select("tu_piano_partenza", "Piano di partenza", FLOOR),
        select("tu_piano_arrivo", "Piano di arrivo", FLOOR),
        select("tu_orario", "Va fatto fuori orario o nel fine settimana?", YES_NO),
      ],
      "piccoli-traslochi": [
        text("pt_cosa", "Cosa va trasportato?", "Per esempio un divano e un armadio"),
        text("pt_arrivo", "Comune di arrivo", ARRIVAL),
        select("pt_piano_partenza", "Piano di partenza", FLOOR),
        select("pt_piano_arrivo", "Piano di arrivo", FLOOR),
        select("pt_montaggio", "Va smontato o montato qualcosa?", YES_NO),
      ],
      imballaggio: [
        select("imb_servizio", "Cosa ti serve?", ["Solo il materiale (scatole, nastro…)", "Imballaggio fatto dall'impresa"]),
        select("imb_casa", "Quanto è grande la casa?", HOUSE_SIZE),
        select("imb_fragili", "Ci sono oggetti fragili o di valore?", YES_NO),
      ],
      "montaggio-mobili": [
        select("mm_lavoro", "Che lavoro serve?", ["Smontaggio", "Montaggio", "Smontaggio e montaggio"]),
        select("mm_cosa", "Quali mobili?", ["Cucina", "Armadi", "Letti", "Più mobili di casa"]),
        number("mm_pezzi", "Quanti mobili?"),
      ],
      "deposito-mobili": [
        select("dep_volume", "Quanto c'è da depositare?", ["Pochi mobili e scatole", "Una stanza", "Mezza casa", "Una casa intera"]),
        select("dep_durata", "Per quanto tempo?", ["Meno di 1 mese", "Da 1 a 6 mesi", "Più di 6 mesi", "Non so"]),
        select("dep_ritiro", "Serve anche il ritiro a casa?", YES_NO),
      ],
      autoscala: [
        number("as_piano", "A che piano?", "Il piano più alto da raggiungere"),
        select("as_durata", "Per quanto tempo?", ["Fino a 2 ore", "Mezza giornata", "Una giornata"]),
        select("as_spazio", "C'è spazio per il mezzo davanti all'edificio?", YES_NO_MAYBE),
      ],
      "sgombero-case": [
        number("sc_mq", "Metri quadri"),
        select("sc_piano", "Piano", FLOOR),
        select("sc_recupero", "Ci sono oggetti da recuperare o valutare?", YES_NO),
        select("sc_pulizia", "Serve anche la pulizia finale?", YES_NO),
      ],
      "cantine-soffitte": [
        select("cs_dove", "Cosa va sgomberato?", ["Cantina", "Soffitta", "Garage", "Più di uno"]),
        select("cs_quantita", "Quanto materiale?", ["Poco, sta in un furgone", "Abbastanza", "Tanto"]),
        select("cs_accesso", "Com'è l'accesso?", ["Facile", "Scale strette", "Piano alto senza ascensore"]),
      ],
      "locali-commerciali": [
        select("lc_tipo", "Che locale?", ["Negozio", "Ufficio", "Magazzino o capannone"]),
        number("lc_mq", "Metri quadri"),
        select("lc_scaffali", "Ci sono attrezzature o scaffali da smontare?", YES_NO),
      ],
      "ingombranti-raee": [
        text("ing_cosa", "Cosa va portato via?", "Per esempio un divano e una lavatrice"),
        number("ing_pezzi", "Quanti pezzi?"),
        select("ing_piano", "Piano", FLOOR),
      ],
      "dopo-successione": [
        number("ds_mq", "Metri quadri"),
        select("ds_piano", "Piano", FLOOR),
        select("ds_recupero", "Ci sono oggetti da recuperare o valutare?", YES_NO),
        select("ds_documenti", "Vanno cercati documenti o ricordi da tenere?", YES_NO),
      ],
    },
  },
};

/** Domande di una categoria in fila, nell'ordine del modulo: prima le comuni, poi quelle di ogni servizio o richiesta. */
export function questionRows(category: string) {
  const qn = QUESTIONS[category] ?? {};
  return [
    ...(qn.all ?? []).map((q) => ({ q, service: null, requestType: null })),
    ...Object.entries(qn.services ?? {}).flatMap(([service, qs]) => qs.map((q) => ({ q, service, requestType: null }))),
    ...Object.entries(qn.requests ?? {}).flatMap(([requestType, qs]) => qs.map((q) => ({ q, service: null, requestType }))),
  ].map((row, sortOrder) => ({ ...row, sortOrder }));
}

/** Annuale = 10 mensilità (2 mesi di sconto, PRD §7.1). Prezzi come nel prototipo Figma, da confermare. */
export const PLANS = [
  { code: "base", name: "Base", monthlyPriceCents: 3900, yearlyPriceCents: 34800, leadsIncluded: 0, visibilityWeight: 1, maxProvinces: 1, maxServices: 5, maxPortfolioItems: 5, maxUsers: 1, renewalTokens: 0, featuredSlots: false },
  { code: "normal", name: "Normal", monthlyPriceCents: 8900, yearlyPriceCents: 82800, leadsIncluded: 0, visibilityWeight: 2, maxProvinces: 7, maxServices: 15, maxPortfolioItems: 25, maxUsers: 2, renewalTokens: 0, featuredSlots: true },
  { code: "premium", name: "Premium", monthlyPriceCents: 19900, yearlyPriceCents: 190800, leadsIncluded: 0, visibilityWeight: 3, maxProvinces: 99, maxServices: null, maxPortfolioItems: null, maxUsers: 5, renewalTokens: 0, featuredSlots: true },
];

/** Prezzo in token di un lead oltre quota (PRD §7.4, da confermare in §20). */
export const TOKEN_COST_PER_LEAD = 8;

type PartnerSeed = {
  slug: string;
  category: string;
  businessName: string;
  displayName: string;
  municipality: number;
  tagline: string;
  description: string;
  specialties: string[];
  foundedYear: number;
  responseMinutes: number;
  plan: "base" | "normal" | "premium";
  /** Province servite (sigle) e comuni extra. */
  areas: { provinces?: string[]; municipalities?: number[] };
  prices: [service: string, from: number | null, to: number | null, notes?: string][];
  portfolio: { title: string; municipality?: number; beforeAfter?: boolean; contract?: "sale" | "rent"; priceCents?: number; sqm?: number; rooms?: number }[];
  boosted?: boolean;
  hours?: { label: string; value: string }[];
};

const H_ART = [
  { label: "Lun – Ven", value: "8:00 – 18:00" },
  { label: "Sabato", value: "8:30 – 12:30" },
  { label: "Urgenze", value: "Su richiesta" },
];
const H_AG = [
  { label: "Lun – Ven", value: "9:00 – 19:00" },
  { label: "Sabato", value: "9:00 – 13:00" },
  { label: "Visite", value: "Anche su appuntamento" },
];
const H_STUDIO = [
  { label: "Lun – Ven", value: "9:00 – 13:00, 14:30 – 18:30" },
  { label: "Sabato", value: "Chiuso" },
];

export const PARTNERS: PartnerSeed[] = [
  {
    slug: "rossi-impianti",
    category: "idraulico",
    businessName: "Rossi Impianti S.n.c.",
    displayName: "Rossi Impianti",
    municipality: 28060,
    tagline: "Caldaie, climatizzazione e rifacimento bagni",
    description:
      "Impresa artigiana a conduzione familiare, attiva a Padova e provincia dal 2009. Ci occupiamo di installazione e manutenzione caldaie a condensazione, climatizzatori e rifacimento completo di bagni, con sopralluogo gratuito entro 48 ore.",
    specialties: ["Caldaie a condensazione", "Climatizzazione", "Rifacimento bagno", "Perdite e riparazioni", "Pompe di calore", "Pratiche detrazioni"],
    foundedYear: 2009,
    responseMinutes: 110,
    plan: "normal",
    areas: { provinces: ["PD"] },
    prices: [
      ["sopralluogo", 0, 0, "Entro 48 ore"],
      ["caldaia", 120000, 240000, "Smaltimento incluso, esclusa pratica ENEA"],
      ["bagno", 650000, 1200000, "Fino a 6 m², sanitari esclusi"],
      ["manutenzione-caldaia", 9000, 13000, "Con bollino blu"],
      ["climatizzazione", 65000, 90000, "Dual split +350 €"],
    ],
    portfolio: [
      { title: "Bagno in stile naturale", municipality: 28001, beforeAfter: true },
      { title: "Caldaia a condensazione", municipality: 28060 },
      { title: "Climatizzazione trilocale", municipality: 28100 },
      { title: "Pompa di calore in villetta", municipality: 27026, beforeAfter: true },
    ],
    hours: H_ART,
  },
  {
    slug: "termoidraulica-brenta",
    category: "idraulico",
    businessName: "Termoidraulica Brenta S.r.l.",
    displayName: "Termoidraulica Brenta",
    municipality: 28100,
    tagline: "Impianti e caldaie, pronto intervento in giornata",
    description:
      "Squadra di sei tecnici specializzati in impianti termici e idraulici per case e condomini della provincia di Padova e della Riviera del Brenta. Interveniamo in giornata sulle urgenze.",
    specialties: ["Caldaie", "Impianti a pavimento", "Pronto intervento", "Condomini"],
    foundedYear: 2001,
    responseMinutes: 55,
    plan: "premium",
    areas: { provinces: ["PD", "VE"] },
    prices: [
      ["sopralluogo", 5000, null, "Scalato dal preventivo"],
      ["caldaia", 140000, 260000],
      ["perdite", 8000, 15000, "Uscita e prima ora"],
    ],
    portfolio: [
      { title: "Centrale termica condominio", municipality: 28060 },
      { title: "Riscaldamento a pavimento", municipality: 27024, beforeAfter: true },
    ],
    boosted: true,
    hours: H_ART,
  },
  {
    slug: "bianchi-idrotermica",
    category: "idraulico",
    businessName: "Bianchi Idrotermica di Bianchi Luca",
    displayName: "Bianchi Idrotermica",
    municipality: 28001,
    tagline: "Idraulica e bagni chiavi in mano",
    description: "Artigiano idraulico ad Abano Terme: bagni chiavi in mano, sostituzione sanitari e piccole riparazioni in tutta la zona termale.",
    specialties: ["Bagni chiavi in mano", "Sanitari", "Riparazioni"],
    foundedYear: 2014,
    responseMinutes: 180,
    plan: "base",
    areas: { municipalities: [28001, 28086, 28060, 28003] },
    prices: [
      ["bagno", 580000, 950000, "Fino a 5 m²"],
      ["perdite", 6000, 12000],
    ],
    portfolio: [{ title: "Bagno di servizio", municipality: 28086, beforeAfter: true }],
    hours: H_ART,
  },
  {
    slug: "euganea-manutenzioni",
    category: "idraulico",
    businessName: "Euganea Manutenzioni S.r.l.",
    displayName: "Euganea Manutenzioni",
    municipality: 28086,
    tagline: "Manutenzione caldaie e climatizzatori",
    description: "Centro assistenza autorizzato per caldaie e climatizzatori dei principali marchi. Contratti di manutenzione annuale con bollino blu.",
    specialties: ["Manutenzione caldaie", "Climatizzatori", "Bollino blu"],
    foundedYear: 2006,
    responseMinutes: 240,
    plan: "normal",
    areas: { provinces: ["PD"] },
    prices: [
      ["manutenzione-caldaia", 8500, 11000, "Bollino blu incluso"],
      ["climatizzazione", 59000, 85000],
    ],
    portfolio: [{ title: "Sostituzione climatizzatori ufficio", municipality: 28072 }],
    hours: H_ART,
  },
  {
    slug: "idraulica-lagunare",
    category: "idraulico",
    businessName: "Idraulica Lagunare S.n.c.",
    displayName: "Idraulica Lagunare",
    municipality: 27042,
    tagline: "Idraulici a Venezia, Mestre e Lido",
    description: "Lavoriamo in centro storico e in terraferma: bagni, caldaie e impianti anche in edifici vincolati, con barca attrezzata per il centro storico.",
    specialties: ["Centro storico", "Bagni", "Caldaie", "Edifici vincolati"],
    foundedYear: 1998,
    responseMinutes: 150,
    plan: "premium",
    areas: { provinces: ["VE"] },
    prices: [
      ["sopralluogo", 0, 0, "Mestre e terraferma"],
      ["bagno", 750000, 1400000, "Centro storico +15%"],
      ["caldaia", 150000, 280000],
    ],
    portfolio: [
      { title: "Bagno in palazzo storico", municipality: 27042, beforeAfter: true },
      { title: "Caldaia a Mestre", municipality: 27042 },
    ],
    hours: H_ART,
    boosted: true,
  },
  {
    slug: "studio-tecnico-bianchi",
    category: "geometra",
    businessName: "Studio Tecnico Bianchi",
    displayName: "Studio Tecnico Bianchi",
    municipality: 28060,
    tagline: "Catasto, APE e pratiche edilizie",
    description: "Studio di geometri a Padova: pratiche catastali, certificati APE, successioni e CILA. Sopralluogo e preventivo scritto in 3 giorni lavorativi.",
    specialties: ["Pratiche catastali", "APE", "Successioni", "CILA"],
    foundedYear: 1995,
    responseMinutes: 300,
    plan: "normal",
    areas: { provinces: ["PD"] },
    prices: [
      ["ape", 15000, 25000, "Appartamenti fino a 120 m²"],
      ["pratiche-catastali", 30000, 60000, "Variazione DOCFA"],
      ["successioni", 60000, 120000, "Escluse imposte"],
      ["cila", 80000, 150000],
    ],
    portfolio: [{ title: "Accatastamento villetta", municipality: 28003 }],
    hours: H_STUDIO,
  },
  {
    slug: "geom-gatto",
    category: "geometra",
    businessName: "Studio Tecnico Geom. Gatto",
    displayName: "Studio Tecnico Geom. Gatto",
    municipality: 26086,
    tagline: "Geometra a Treviso",
    description: "Pratiche catastali, APE e assistenza tecnica alle compravendite a Treviso e provincia.",
    specialties: ["APE", "Catasto", "Compravendite"],
    foundedYear: 2011,
    responseMinutes: 420,
    plan: "base",
    areas: { provinces: ["TV"] },
    prices: [
      ["ape", 14000, 22000],
      ["pratiche-catastali", 28000, 50000],
    ],
    portfolio: [],
    hours: H_STUDIO,
  },
  {
    slug: "elettro-bortolin",
    category: "elettricista",
    businessName: "Elettro Bortolin di Bortolin Marco",
    displayName: "Elettro Bortolin",
    municipality: 26086,
    tagline: "Impianti elettrici e fotovoltaico",
    description: "Elettricista a Treviso: rifacimento impianti, certificazioni di conformità e fotovoltaico residenziale con accumulo.",
    specialties: ["Impianti civili", "Fotovoltaico", "Certificazioni"],
    foundedYear: 2008,
    responseMinutes: 200,
    plan: "normal",
    areas: { provinces: ["TV"] },
    prices: [
      ["impianto", 4500, 6500, "Appartamenti, materiale incluso"],
      ["certificazione", 18000, 30000],
      ["fotovoltaico", 650000, 1100000, "Impianto 4,5 kW con accumulo"],
    ],
    portfolio: [{ title: "Fotovoltaico con accumulo", municipality: 26043 }],
    hours: H_ART,
    boosted: true,
  },
  {
    slug: "elettro-zanon",
    category: "elettricista",
    businessName: "Elettro Zanon S.r.l.",
    displayName: "Elettro Zanon",
    municipality: 28003,
    tagline: "Elettricisti a Padova sud",
    description: "Impianti elettrici civili e domotica, pronto intervento su Padova e comuni della cintura sud.",
    specialties: ["Domotica", "Pronto intervento", "Impianti civili"],
    foundedYear: 2016,
    responseMinutes: 95,
    plan: "base",
    areas: { municipalities: [28003, 28060, 28001] },
    prices: [
      ["pronto-intervento", 7000, 12000, "Uscita e prima ora"],
      ["impianto", 5000, 7000],
    ],
    portfolio: [],
    hours: H_ART,
  },
  {
    slug: "pittura-mazzon",
    category: "imbianchino",
    businessName: "Pittura Mazzon",
    displayName: "Pittura Mazzon",
    municipality: 28072,
    tagline: "Tinteggiature, cappotti e decorazioni",
    description: "Imbianchini da tre generazioni: tinteggiatura interni ed esterni, cappotto termico e decorazioni a calce.",
    specialties: ["Interni", "Cappotto termico", "Decorazioni a calce"],
    foundedYear: 1987,
    responseMinutes: 360,
    plan: "normal",
    areas: { provinces: ["PD"] },
    prices: [
      ["tinteggiatura", 700, 1200, "Pareti e soffitti, due mani"],
      ["cappotto", 9000, 13000, "Esclusi ponteggi"],
    ],
    portfolio: [{ title: "Cappotto termico bifamiliare", municipality: 28072, beforeAfter: true }],
    hours: H_ART,
  },
  {
    slug: "edil-brenta",
    category: "ristrutturazioni",
    businessName: "Edil Brenta Ristrutturazioni S.r.l.",
    displayName: "Edil Brenta Ristrutturazioni",
    municipality: 28016,
    tagline: "Ristrutturazioni chiavi in mano",
    description: "Impresa edile per ristrutturazioni complete di appartamenti e case, con un unico referente dal progetto alla consegna.",
    specialties: ["Chiavi in mano", "Bagni", "Cartongesso", "Detrazioni fiscali"],
    foundedYear: 2003,
    responseMinutes: 480,
    plan: "premium",
    areas: { provinces: ["PD", "VE"] },
    prices: [
      ["ristrutturazione-completa", 55000, 90000, "Escluse finiture di pregio"],
      ["cartongesso", 3500, 5500],
    ],
    portfolio: [
      { title: "Trilocale anni '70 rinnovato", municipality: 28016, beforeAfter: true },
      { title: "Open space con cartongesso", municipality: 28060 },
    ],
    hours: H_ART,
    boosted: true,
  },
  {
    slug: "arch-pavan",
    category: "architetto",
    businessName: "Arch. Giulia Pavan",
    displayName: "Arch. Giulia Pavan",
    municipality: 26086,
    tagline: "Progetti di ristrutturazione e interni",
    description: "Architetta a Treviso: progetti di ristrutturazione, interior design e direzione lavori per case e piccoli negozi.",
    specialties: ["Interior design", "Ristrutturazioni", "Direzione lavori"],
    foundedYear: 2012,
    responseMinutes: 600,
    plan: "premium",
    areas: { provinces: ["TV", "VE"] },
    prices: [
      ["progetto-ristrutturazione", 150000, 400000, "Appartamenti fino a 120 m²"],
      ["interior-design", 2500, 4500],
    ],
    portfolio: [{ title: "Casa sul Sile", municipality: 26086 }],
    hours: H_STUDIO,
    boosted: true,
  },
  {
    slug: "immobiliare-prato-della-valle",
    category: "agenzia-immobiliare",
    businessName: "Immobiliare Prato della Valle S.r.l.",
    displayName: "Immobiliare Prato della Valle",
    municipality: 28060,
    tagline: "Vendita, affitto e valutazioni a Padova",
    description:
      "Agenzia indipendente nel cuore di Padova dal 1998. Seguiamo compravendite e affitti residenziali in città e nei comuni della cintura, con valutazione gratuita dell'immobile in 48 ore e assistenza fino al rogito.",
    specialties: ["Compravendita", "Affitti", "Valutazione gratuita", "Nuove costruzioni", "Immobili di pregio"],
    foundedYear: 1998,
    responseMinutes: 115,
    plan: "premium",
    areas: { provinces: ["PD"] },
    prices: [
      ["valutazione", 0, 0, "Relazione scritta entro 48 ore"],
      ["compravendita", 200, 300, "+ IVA, dovuta solo al rogito"],
      ["affitti", null, null, "Una mensilità + IVA"],
      ["foto-planimetria", 0, 0, "Per incarichi in esclusiva"],
    ],
    portfolio: [
      { title: "Trilocale con terrazzo", municipality: 28060, contract: "sale", priceCents: 28500000, sqm: 95, rooms: 3 },
      { title: "Villetta a schiera", municipality: 28001, contract: "sale", priceCents: 34000000, sqm: 160, rooms: 5 },
      { title: "Bilocale arredato", municipality: 28060, contract: "rent", priceCents: 75000, sqm: 55, rooms: 2 },
    ],
    boosted: true,
    hours: H_AG,
  },
  {
    slug: "casa-veneta-immobiliare",
    category: "agenzia-immobiliare",
    businessName: "Casa Veneta Immobiliare S.a.s.",
    displayName: "Casa Veneta Immobiliare",
    municipality: 28060,
    tagline: "Residenziale a Padova e cintura",
    description: "Agenzia specializzata nel residenziale: appartamenti e case in città e nei comuni della cintura nord.",
    specialties: ["Residenziale", "Valutazione gratuita"],
    foundedYear: 2010,
    responseMinutes: 170,
    plan: "normal",
    areas: { provinces: ["PD"] },
    prices: [
      ["valutazione", 0, 0],
      ["compravendita", 250, 300, "+ IVA"],
    ],
    portfolio: [
      { title: "Quadrilocale con giardino", municipality: 28016, contract: "sale", priceCents: 31000000, sqm: 120, rooms: 4 },
      { title: "Monolocale per studenti", municipality: 28060, contract: "rent", priceCents: 55000, sqm: 35, rooms: 1 },
    ],
    hours: H_AG,
  },
  {
    slug: "studio-immobiliare-euganeo",
    category: "agenzia-immobiliare",
    businessName: "Studio Immobiliare Euganeo S.r.l.",
    displayName: "Studio Immobiliare Euganeo",
    municipality: 28001,
    tagline: "Nuove costruzioni ai Colli Euganei",
    description: "Seguiamo la vendita di nuove costruzioni e case ai piedi dei Colli Euganei, in collaborazione con le imprese costruttrici della zona.",
    specialties: ["Nuove costruzioni", "Case indipendenti"],
    foundedYear: 2005,
    responseMinutes: 1300,
    plan: "normal",
    areas: { provinces: ["PD"] },
    prices: [["compravendita", 200, 300, "+ IVA"]],
    portfolio: [{ title: "Villa in classe A", municipality: 28001, contract: "sale", priceCents: 52000000, sqm: 210, rooms: 6 }],
    hours: H_AG,
  },
  {
    slug: "gruppo-casa-padova",
    category: "agenzia-immobiliare",
    businessName: "Gruppo Casa Padova S.r.l.",
    displayName: "Gruppo Casa Padova",
    municipality: 28060,
    tagline: "Affitti e immobili commerciali",
    description: "Gestione affitti residenziali e commerciali, con contratti, registrazione e assistenza durante la locazione.",
    specialties: ["Gestione affitti", "Commerciale"],
    foundedYear: 2000,
    responseMinutes: 230,
    plan: "base",
    areas: { provinces: ["PD"] },
    prices: [["affitti", null, null, "Una mensilità + IVA"]],
    portfolio: [{ title: "Negozio su strada", municipality: 28060, contract: "rent", priceCents: 180000, sqm: 80, rooms: 2 }],
    hours: H_AG,
  },
  {
    slug: "immobiliare-canova",
    category: "agenzia-immobiliare",
    businessName: "Immobiliare Canova S.r.l.",
    displayName: "Immobiliare Canova",
    municipality: 26086,
    tagline: "Case e appartamenti a Treviso",
    description: "Agenzia in Piazza dei Signori: compravendite residenziali nel centro storico di Treviso e nei comuni vicini.",
    specialties: ["Centro storico", "Compravendita"],
    foundedYear: 1992,
    responseMinutes: 160,
    plan: "premium",
    areas: { provinces: ["TV"] },
    prices: [
      ["valutazione", 0, 0],
      ["compravendita", 250, 300, "+ IVA"],
    ],
    portfolio: [{ title: "Attico in centro storico", municipality: 26086, contract: "sale", priceCents: 46000000, sqm: 130, rooms: 4 }],
    hours: H_AG,
    boosted: true,
  },
];

/** Lead di esempio per Rossi Impianti (schermata "Area Partner — Lead"). Ore fa rispetto al seed. */
export const ROSSI_LEADS: {
  name: string;
  phone: string;
  email: string;
  service: string;
  municipality: number;
  summary: string;
  hoursAgo: number;
  status: "new" | "seen" | "contacted" | "quote_sent" | "won" | "lost";
  slot: string;
  timing: string;
  description?: string;
  answers: [string, string][];
}[] = [
  {
    name: "Marco B.", phone: "+393475551218", email: "marco.b@example.com", service: "bagno", municipality: 27042,
    summary: "Rifacimento bagno · 8 m² · entro 3 mesi", hoursAgo: 2, status: "new", slot: "18:00 – 20:00", timing: "Entro 3 mesi",
    description: "Bagno anni '80 da rifare completamente: vorrei sostituire la vasca con una doccia filo pavimento e spostare il lavandino. Possibile un sopralluogo in settimana dopo le 18?",
    answers: [["Tipo di immobile", "Appartamento"], ["Metri quadri interessati", "8"], ["Piano", "1°–3° piano"], ["Budget indicativo", "5.000 – 15.000 €"]],
  },
  {
    name: "Elena S.", phone: "+393401112233", email: "elena.s@example.com", service: "caldaia", municipality: 28060,
    summary: "Sostituzione caldaia · urgente", hoursAgo: 3, status: "new", slot: "8:00 – 12:00", timing: "Il prima possibile",
    answers: [["Tipo di immobile", "Appartamento"], ["Che impianto hai oggi?", "Caldaia a gas"], ["Budget indicativo", "1.000 – 5.000 €"]],
  },
  {
    name: "Luca F.", phone: "+393389998877", email: "luca.f@example.com", service: "climatizzazione", municipality: 28100,
    summary: "Climatizzazione dual split", hoursAgo: 17, status: "new", slot: "Qualsiasi orario", timing: "Entro 1 mese",
    answers: [["Tipo di immobile", "Villetta a schiera"], ["Metri quadri interessati", "90"]],
  },
  {
    name: "Paola R.", phone: "+393332224455", email: "paola.r@example.com", service: "perdite", municipality: 28001,
    summary: "Perdita sottolavello", hoursAgo: 25, status: "seen", slot: "12:00 – 14:00", timing: "Il prima possibile",
    answers: [["Tipo di immobile", "Appartamento"]],
  },
  {
    name: "Sara N.", phone: "+393297776655", email: "sara.n@example.com", service: "pompa-di-calore", municipality: 27026,
    summary: "Pompa di calore · villetta", hoursAgo: 66, status: "contacted", slot: "18:00 – 20:00", timing: "Entro 3 mesi",
    answers: [["Tipo di immobile", "Casa indipendente"], ["Metri quadri interessati", "140"]],
  },
  {
    name: "Davide P.", phone: "+393281234567", email: "davide.p@example.com", service: "manutenzione-caldaia", municipality: 28072,
    summary: "Manutenzione caldaia annuale", hoursAgo: 96, status: "quote_sent", slot: "8:00 – 12:00", timing: "Entro 1 mese",
    answers: [["Tipo di immobile", "Appartamento"], ["Che impianto hai oggi?", "Caldaia a gas"]],
  },
  {
    name: "Giorgio T.", phone: "+393209876543", email: "giorgio.t@example.com", service: "bagno", municipality: 28086,
    summary: "Rifacimento bagno completo", hoursAgo: 150, status: "won", slot: "Qualsiasi orario", timing: "Entro 3 mesi",
    answers: [["Tipo di immobile", "Appartamento"], ["Metri quadri interessati", "6"]],
  },
  {
    name: "Anna V.", phone: "+393471239876", email: "anna.v@example.com", service: "perdite", municipality: 28016,
    summary: "Installazione scaldabagno", hoursAgo: 200, status: "lost", slot: "14:00 – 18:00", timing: "Entro 1 mese",
    answers: [["Tipo di immobile", "Appartamento"]],
  },
];
