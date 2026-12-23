/**
 * Erkennung der Koda-Dialoge für `listing.ts`, gelesen aus dem DOM: Koda hängt Antwort und Werkzeugaufrufe erst nach dem Ende
 * eines Laufs an `chatLog`, während der Dialog offen steht, ist dort nur die Frage. Getrennt vom Treiber, damit
 * `tests/listing-dialog.test.ts` sie gegen nachgebautes HTML prüfen kann.
 */

export const DIALOG = `document.querySelector(".modal-container .modal")`;

export interface Abzug { titel: string; intro: string; vorschau: string | null; pruefung: boolean; html: string }

/** `anlegen`: die Freigabe für eine neue Notiz; `pruefen`: „Review changes“ für ein Ersetzen. */
export interface Ziel { art: "anlegen" | "pruefen"; pfad: string }

/** Ein Dialog steht da, den der Treiber nicht versteht: ein Fehler im Treiber, kein Fehlschlag des Modells. Nie neu versuchen. */
export class ErkennungsFehler extends Error {
  constructor(was: string, readonly html: string) {
    super(`Erkennung schlug fehl: ${was}`);
    this.name = "ErkennungsFehler";
  }
}

/** Läuft im Renderer (als Quelltext eingesetzt): darf nichts von außerhalb benutzen. */
export function abzugVon(modal: Element): Abzug {
  const text = (wahl: string): string => modal.querySelector(wahl)?.textContent?.trim() ?? "";
  return {
    titel: text(".modal-title"),
    intro: text(".okit-change-review-intro"),
    vorschau: modal.querySelector("pre")?.textContent ?? null,
    pruefung: modal.classList.contains("okit-change-review-modal") && modal.querySelector(".okit-review") !== null,
    html: modal.outerHTML,
  };
}

/** Englische Titel aus `strings.ts` (`confirm.title`, `confirm.move|rename|delete.title`). */
const SCHREIBEN = /^Koda wants to (create|append|replace): (.+)$/;
const ANDERES = /^Koda wants to (move|rename|delete) a note$/;

/** Wirft `Error`, wenn das Modell daneben lag, `ErkennungsFehler`, wenn der Dialog nicht zu deuten ist. */
export function urteil(a: Abzug, ziel: Ziel): void {
  const soll = `${ziel.art === "anlegen" ? "dem Anlegen" : "dem Ersetzen"} von ${ziel.pfad}`;
  const daneben = (): Error => new Error(`Dialog gilt nicht ${soll}, sondern: ${JSON.stringify(a.pruefung ? a.intro : a.titel)}`);
  if (a.pruefung) {
    if (!a.intro) throw new ErkennungsFehler("„Review changes“ ohne Einleitung", a.html);
    if (ziel.art !== "pruefen" || !a.intro.includes(ziel.pfad)) throw daneben();
    return;
  }
  const m = SCHREIBEN.exec(a.titel);
  if (!m) {
    if (ANDERES.test(a.titel)) throw daneben();
    throw new ErkennungsFehler(`unbekannter Dialog mit Titel ${JSON.stringify(a.titel)}`, a.html);
  }
  if (ziel.art !== "anlegen" || m[1] !== "create" || m[2] !== ziel.pfad) throw daneben();
  if (a.vorschau === null) throw new ErkennungsFehler("Freigabe ohne Vorschau (kein pre)", a.html);
}

/** Darf der Treiber den Dialog bestätigen? Nur Freigabe oder Änderungsprüfung für genau `pfad`; Verschieben und Löschen nie. */
export function bestaetigung(a: Abzug, pfad: string): "freigabe" | "pruefung" {
  const daneben = (): Error => new Error(`Unerwarteter Dialog neben ${pfad}: ${JSON.stringify(a.pruefung ? a.intro : a.titel)}`);
  if (a.pruefung) {
    if (!a.intro.includes(pfad)) throw daneben();
    return "pruefung";
  }
  const m = SCHREIBEN.exec(a.titel);
  if (!m && !ANDERES.test(a.titel)) throw new ErkennungsFehler(`unbekannter Dialog mit Titel ${JSON.stringify(a.titel)}`, a.html);
  if (m?.[2] !== pfad) throw daneben();
  return "freigabe";
}

export async function liesDialog(cdp: { evaluate<T>(js: string): Promise<T> }): Promise<Abzug> {
  const a = await cdp.evaluate<Abzug | null>(`const d = ${DIALOG}; return d ? (${abzugVon.toString()})(d) : null;`);
  if (!a) throw new ErkennungsFehler("kein Dialog unter .modal-container .modal", "");
  return a;
}

/** Den offenen Dialog lesen und gegen das Ziel halten. */
export async function dialogPruefen(cdp: { evaluate<T>(js: string): Promise<T> }, ziel: Ziel): Promise<Abzug> {
  const a = await liesDialog(cdp);
  urteil(a, ziel);
  return a;
}
