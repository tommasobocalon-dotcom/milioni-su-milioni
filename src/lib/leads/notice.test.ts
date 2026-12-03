import { describe, expect, it } from "vitest";
import { leadDetails, leadRecipients } from "./notice";

describe("avviso di nuova richiesta all'azienda", () => {
  it("riassume la richiesta senza i contatti del cliente", () => {
    const text = leadDetails({ requestType: "Rifare il bagno", place: "Treviso", timing: "Entro 1 mese", callbackSlot: "14:00 – 18:00" });
    expect(text).toBe("Richiesta: Rifare il bagno\nComune: Treviso\nQuando: Entro 1 mese\nOrario per richiamare: 14:00 – 18:00");
  });

  it("scrive alla scheda e ai titolari, una volta per indirizzo", () => {
    expect(leadRecipients("Info@Rossi.it", ["info@rossi.it", "mario@rossi.it", "MARIO@rossi.it"])).toEqual(["info@rossi.it", "mario@rossi.it"]);
    expect(leadRecipients(null, ["mario@rossi.it"])).toEqual(["mario@rossi.it"]);
    expect(leadRecipients(null, [])).toEqual([]);
  });
});
