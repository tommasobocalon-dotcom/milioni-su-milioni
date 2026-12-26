import Link from "next/link";
import { Menu } from "lucide-react";
import { getCategories } from "@/lib/data/catalog";
import { ExploreMenu, HeaderFrame, HeaderSearch } from "./header-client";
import { Wordmark } from "./wordmark";
import { cn } from "@/lib/utils";

const SECTIONS = [
  { href: "/trova-professionista", label: "Trova un professionista", note: "Tecnici e artigiani, con prezzi indicativi" },
  { href: "/trova-casa", label: "Trova un'agenzia", note: "Comprare, vendere, affittare o far valutare casa" },
  { href: "/ispirazione", label: "Ispirazione", note: "Lavori veri delle aziende, per farti un'idea" },
  { href: "/come-funziona", label: "Come funziona", note: "Cerchi, confronti e vieni richiamato" },
];

/** Voci dirette accanto al marchio; lasciano il posto alla ricerca compatta quando compare. */
const MAIN_LINKS = [
  { href: "/trova-casa", label: "Trova casa" },
  { href: "/trova-professionista", label: "Trova un professionista" },
  { href: "/chi-siamo", label: "Chi siamo" },
];

/** Voce della barra: scura sulla barra bianca, bianca sopra il video della hero. */
const BAR_ITEM =
  "inline-flex h-11 items-center rounded-full px-4 text-body font-medium whitespace-nowrap text-ink transition-colors hover:bg-subtle over-hero:text-on-brand over-hero:hover:bg-white/15 over-hero:focus-visible:outline-white";

/**
 * Navbar unica per tutte le pagine (cliente, 26/12/2026): stesse voci nello stesso posto, trasparente sopra la hero della Home
 * e bianca altrove o appena la pagina scorre.
 */
export async function SiteHeader() {
  const categories = (await getCategories())
    .filter((c) => c.partnerType !== "agency")
    .map((c) => ({ href: `/trova-professionista?categoria=${c.slug}`, label: c.pluralName }));

  return (
    <HeaderFrame>
      <div className="flex h-[72px] items-center gap-4 px-4 lg:gap-6 md:px-8 xl:px-14">
        <Wordmark className="text-xl over-hero:text-on-brand over-hero:focus-visible:outline-white" />
        <nav aria-label="Sezioni" className="hidden items-center xl:flex xl:hero-search-hidden:hidden">
          {MAIN_LINKS.map((l) => (
            <Link key={l.href} href={l.href} className={BAR_ITEM}>
              {l.label}
            </Link>
          ))}
        </nav>
        <HeaderSearch />
        <nav aria-label="Principale" className="ml-auto hidden items-center md:flex">
          <ExploreMenu sections={SECTIONS} categories={categories} />
          {/* Sotto xl le voci dirette non ci stanno: Chi siamo resta qui. */}
          <Link href="/chi-siamo" className={cn(BAR_ITEM, "lg:hero-search-hidden:hidden xl:hidden")}>
            Chi siamo
          </Link>
          <Link href="/accedi" className={BAR_ITEM}>
            Area clienti
          </Link>
          <Link href="/accedi/azienda" className={BAR_ITEM}>
            Area aziende
          </Link>
        </nav>

        {/* Menu mobile senza JavaScript */}
        <details className="relative ml-auto md:hidden">
          <summary className="flex size-11 cursor-pointer list-none items-center justify-center rounded-full hover:bg-subtle over-hero:text-on-brand over-hero:hover:bg-white/15 over-hero:focus-visible:outline-white [&::-webkit-details-marker]:hidden">
            <Menu className="size-6" aria-hidden />
            <span className="sr-only">Apri il menu</span>
          </summary>
          <div className="absolute right-0 mt-2 flex w-[min(20rem,calc(100vw-2rem))] flex-col gap-1 rounded-lg bg-surface p-2 shadow-float">
            {SECTIONS.map((s) => (
              <Link key={s.href} href={s.href} className="rounded-md px-3 py-2.5 text-body font-semibold hover:bg-subtle">
                {s.label}
              </Link>
            ))}
            <Link href="/chi-siamo" className="rounded-md px-3 py-2.5 text-body font-semibold hover:bg-subtle">
              Chi siamo
            </Link>
            <div className="mt-1 grid grid-cols-2 gap-2">
              <Link href="/accedi" className="inline-flex h-11 items-center justify-center rounded-full text-body font-semibold text-primary hover:bg-subtle">
                Area clienti
              </Link>
              <Link
                href="/accedi/azienda"
                className="inline-flex h-11 items-center justify-center rounded-full text-body font-semibold text-primary hover:bg-subtle"
              >
                Area aziende
              </Link>
            </div>
          </div>
        </details>
      </div>
    </HeaderFrame>
  );
}
