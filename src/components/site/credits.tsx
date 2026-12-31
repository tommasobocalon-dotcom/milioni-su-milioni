import { CATEGORY_PHOTOS, PEXELS_PHOTOS, type CategoryPhoto } from "@/lib/data/category-photos";

const ISTAT_CREDIT = {
  title: "Confini delle province del Veneto",
  author: "ISTAT",
  license: "CC BY 3.0",
  licenseUrl: "https://creativecommons.org/licenses/by/3.0/it/",
  page: "https://www.istat.it/it/archivio/210584",
};

/**
 * Crediti di foto e mappa: le licenze CC BY e CC BY-SA di alcune foto e dei confini ISTAT chiedono di citare autore e licenza.
 * Quelle di Pexels non lo chiedono, ma si citano lo stesso; foto e video fatti con l'IA si dichiarano (cliente, 31/12/2026).
 * Prima stavano nel footer; dal 20/11/2026 (cliente) stanno in fondo alla pagina Termini.
 */
export function MediaCredits() {
  const photos: CategoryPhoto[] = [...Object.values(PEXELS_PHOTOS), ...Object.values(CATEGORY_PHOTOS)];
  const credits = [
    ...new Map(photos.flatMap((p) => (p.credit ? [[p.credit.page, p.credit] as const] : []))).values(),
    ISTAT_CREDIT,
  ];
  return (
    <section id="crediti" aria-labelledby="crediti-titolo" className="flex scroll-mt-24 flex-col gap-2">
      <h2 id="crediti-titolo" className="text-h3 font-semibold">
        Crediti e licenze di foto, video e mappe
      </h2>
      <p className="text-body">
        La maggior parte delle foto e dei video del sito è stata creata con l&apos;intelligenza artificiale: i video in apertura della Home e le foto delle pagine Chi
        siamo e Come funziona. Sono immagini illustrative e non mostrano aziende, clienti o lavori reali.
      </p>
      <p className="text-body">Le altre foto e la mappa sono di questi autori, usate con le licenze indicate:</p>
      <ul className="flex flex-col gap-1.5 text-body-s text-ink-2">
        {credits.map((cr) => (
          <li key={cr.page}>
            <a href={cr.page} className="underline underline-offset-2 hover:text-primary" rel="noopener" target="_blank">
              “{cr.title}”
            </a>
            {cr.author ? ` di ${cr.author}` : ""},{" "}
            <a href={cr.licenseUrl} className="underline underline-offset-2 hover:text-primary" rel="noopener license" target="_blank">
              {cr.license}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
