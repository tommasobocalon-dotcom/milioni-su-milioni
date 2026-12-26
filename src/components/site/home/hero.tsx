import { getMunicipalities, getOpenProvinceCodes } from "@/lib/data/catalog";
import { HERO_SLIDES } from "@/lib/data/home-content";
import { HeroSearchWatcher } from "@/components/site/header-client";
import { HeroSearchForm } from "./hero-search-form";
import { HeroSlides } from "./hero-slides";

/**
 * Hero della Home (cliente, 26/12/2026, ispirata a lionard.com): video a tutto schermo anche sotto la navbar trasparente,
 * titolo grande al centro in alto, ricerca in fondo. Niente numeri di partner: all'inizio sono pochi (soci, 15/11/2026).
 * La ricerca porta a /cerca (PRD §5.1). `data-hero` rende trasparente la navbar (variante over-hero in globals.css).
 */
export async function Hero() {
  // Suggeriti solo i comuni delle province aperte (cliente, 26/12/2026): oggi Treviso, le altre si aggiungono da sole
  // quando si aprono da Gestionale → Zone. Un comune fuori zona scritto a mano resta valido: /cerca spiega che non è ancora attivo.
  const [municipalities, openCodes] = await Promise.all([getMunicipalities(), getOpenProvinceCodes()]);
  const places = municipalities.filter((p) => openCodes.includes(p.provinceCode));

  return (
    <section
      data-hero
      aria-labelledby="hero-titolo"
      className="relative isolate -mt-[72px] flex min-h-dvh flex-col overflow-hidden bg-black text-on-brand"
    >
      <HeroSlides slides={HERO_SLIDES}>
        <div className="relative z-10 flex w-full flex-1 flex-col justify-between gap-[min(3rem,6dvh)] px-4 pt-[calc(72px+min(7dvh,4.5rem))] pb-16 sm:pb-12 md:px-8">
          <div className="text-center">
            {/* Oltre 1920 px titolo, testo e ricerca crescono con lo schermo (vw), altrimenti sui monitor grandi sembrano minuscoli. */}
            {/* Sempre su due righe (cliente, 23/11/2026): il titolo si stringe con lo schermo invece di andare a capo a caso. */}
            <h1
              id="hero-titolo"
              className="hero-rise font-display text-[min(max(6.5rem,5.4vw),calc((100vw-2rem)/10.5),13dvh)] [font-variation-settings:'wght'_400] leading-none tracking-[-0.04em] [word-spacing:0.05em]"
            >
              <span className="block whitespace-nowrap">Per ogni immobile</span>
              <span className="block whitespace-nowrap">il suo professionista.</span>
            </h1>
            <p className="hero-rise mx-auto mt-5 max-w-[21rem] text-body text-balance [animation-delay:80ms] sm:max-w-none md:mt-[min(1.75rem,3dvh)] md:text-[max(1.3125rem,1.1vw)] md:leading-[1.4]">
              Agenzie immobiliari, tecnici e artigiani del Veneto, per lavori grandi e piccoli.
            </p>
          </div>

          <HeroSearchForm>
            <datalist id="comuni-veneto">
              {places.map((p) => (
                <option key={p.id} value={`${p.name} (${p.provinceCode})`} />
              ))}
              {/* Le frazioni più cercate ("Mestre"): findPlace le riconosce già, qui compaiono anche tra i suggerimenti. */}
              {places.flatMap((p) => p.aliases.map((a) => <option key={`${p.id}-${a}`} value={`${a} (${p.provinceCode})`} />))}
            </datalist>
          </HeroSearchForm>
          <HeroSearchWatcher />
        </div>
      </HeroSlides>
    </section>
  );
}
