import { describe, expect, it } from "vitest";
import { questionsFor } from "./options";

const q = (key: string, serviceId: string | null = null, requestType: string | null = null) => ({ key, serviceId, requestType });

describe("questionsFor", () => {
  const questions = [q("immobile"), q("arrivo", "trasloco"), q("piano", "sgombero"), q("budget", null, "Voglio comprare casa"), q("canone", null, "Cerco casa in affitto")];
  const keys = (serviceId: string | null, requestType: string) => questionsFor(questions, serviceId, requestType).map((x) => x.key);

  it("mostra le domande comuni più quelle del servizio scelto", () => {
    expect(keys("trasloco", "Trasloco di casa")).toEqual(["immobile", "arrivo"]);
    expect(keys("sgombero", "Sgombero")).toEqual(["immobile", "piano"]);
  });

  it("con «Altro lavoro» restano solo le comuni", () => {
    expect(keys(null, "Altro lavoro")).toEqual(["immobile"]);
  });

  it("per le agenzie sceglie col tipo di richiesta", () => {
    expect(keys(null, "Voglio comprare casa")).toEqual(["immobile", "budget"]);
    expect(keys(null, "Cerco casa in affitto")).toEqual(["immobile", "canone"]);
  });
});
