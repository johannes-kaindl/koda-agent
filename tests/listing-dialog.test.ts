import { Window } from "happy-dom";
import { describe, expect, it } from "vitest";

import { bestaetigung, dialogPruefen, ErkennungsFehler, liesDialog } from "../scripts/listing-dialog";

const PFAD = "Tasks/This week.md";

/** Nachbau nach `choice-modal.ts` und `confirm-write.ts`. */
const freigabe = (titel: string, inhalt = `<pre>- Bed A: today\n- Bed B: twice a week</pre>`): string => `
  <div class="modal-container"><div class="modal">
    <div class="modal-header-button clickable-icon"></div>
    <div class="modal-header"><div class="modal-title">${titel}</div></div>
    <div class="modal-content"><div class="koda-preview">${inhalt}</div>
      <div class="modal-button-container"><button>Cancel</button><button>Write</button></div></div>
  </div></div>`;

/** Nachbau nach `change-review.ts`. */
const pruefung = (pfad: string): string => `
  <div class="modal-container"><div class="modal okit-change-review-modal">
    <div class="modal-header"><div class="modal-title">Review changes</div></div>
    <div class="modal-content"><div class="okit-change-review-intro">Changes to ${pfad}.</div><div class="okit-review"></div></div>
  </div></div>`;

/** Der Stand mitten im Lauf: der Dialog steht, `chatLog` kennt nur die Frage. */
const mitten = (html: string): { evaluate<T>(js: string): Promise<T> } => {
  const window = new Window();
  window.document.body.innerHTML = html;
  const app = { plugins: { plugins: { "koda-agent": { busy: true, chatLog: [{ role: "user", content: "make a list" }] } } } };
  return {
    // Der Treiber schickt Funktionsrümpfe; sie laufen hier gegen das nachgebaute Dokument.
    evaluate: async <T>(js: string): Promise<T> => new Function("document", "app", js)(window.document, app) as T,
  };
};

const fehler = async (html: string, art: "anlegen" | "pruefen" = "anlegen"): Promise<Error> =>
  dialogPruefen(mitten(html), { art, pfad: PFAD }).then(() => { throw new Error("kein Fehler"); }, (e: Error) => e);

describe("Dialogerkennung des Aufnahme-Treibers", () => {
  it("erkennt die Freigabe mitten im Lauf, ohne Werkzeugaufrufe in chatLog", async () => {
    const a = await dialogPruefen(mitten(freigabe(`Koda wants to create: ${PFAD}`)), { art: "anlegen", pfad: PFAD });
    expect(a.vorschau).toContain("- Bed B");
  });

  it("erkennt die Änderungsprüfung mitten im Lauf", async () => {
    await expect(dialogPruefen(mitten(pruefung(PFAD)), { art: "pruefen", pfad: PFAD })).resolves.toBeTruthy();
  });

  it.each([
    ["anderer Pfad", freigabe("Koda wants to create: Notes/list.md")],
    ["anhängen statt anlegen", freigabe(`Koda wants to append: ${PFAD}`)],
    ["löschen", freigabe("Koda wants to delete a note")],
    ["ersetzen mit Prüfung", pruefung(PFAD)],
  ])("zählt %s als Fehlschlag des Modells", async (_was, html) => {
    const e = await fehler(html);
    expect(e).not.toBeInstanceOf(ErkennungsFehler);
    expect(e.message).toContain("Dialog gilt nicht");
  });

  it.each([
    ["unbekannter Titel", freigabe("Something new")],
    ["Freigabe ohne pre", freigabe(`Koda wants to create: ${PFAD}`, "<p>x</p>")],
    ["kein Dialog", "<div></div>"],
  ])("meldet %s als Fehler der Erkennung", async (_was, html) => {
    expect(await fehler(html)).toBeInstanceOf(ErkennungsFehler);
  });

  it("bestätigt die Rückfrage vor dem Schreiben ins Gedächtnis", async () => {
    const a = await liesDialog(mitten(freigabe("Koda wants to append: Koda/Memory.md")));
    expect(bestaetigung(a, "Koda/Memory.md")).toBe("freigabe");
  });

  it.each([
    ["eine andere Notiz", freigabe("Koda wants to append: Garden/Tomatoes.md")],
    ["Löschen", freigabe("Koda wants to delete a note")],
    ["die Prüfung einer anderen Notiz", pruefung(PFAD)],
  ])("bestätigt nicht %s", async (_was, html) => {
    const a = await liesDialog(mitten(html));
    expect(() => bestaetigung(a, "Koda/Memory.md")).toThrow("Unerwarteter Dialog");
  });

  it("gibt das HTML des unverstandenen Dialogs mit", async () => {
    expect((await fehler(freigabe("Something new")) as ErkennungsFehler).html).toContain("Something new");
  });
});
