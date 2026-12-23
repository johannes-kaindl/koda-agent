/**
 * Aufnahmen für die Store-Bilder und den README-Clip (clipwerk). Die README-Bilder bleiben bei `shots.ts`. Vertrag:
 * `docs/images/README.md` § Store listing. Gemeinsame Schritte (dunkel, Fenstermaß, Herkunft, Bild samt JSON): `tools/obsidian-cdp/listing.ts`.
 *
 * ## Die Antworten sind echt
 *
 * Kein Stub: Koda spricht mit einem Modell in LM Studio. Der Treiber lädt es (und entlädt nur, was er selbst geladen hat); ist
 * schon ein anderes Sprachmodell geladen, bricht er ab. Dazwischen steht nur ein Durchreicher auf localhost, der CORS-Kopfzeilen
 * ergänzt (LM Studios CORS ist aus, und Koda streamt nur mit CORS); Anfrage und Antwort gehen unverändert hindurch, an LM Studio
 * wird nichts umgestellt. Kein Text wird bearbeitet: trifft eine Antwort die Prüfung nicht, fragt der Treiber neu und zählt die
 * Anläufe (`out/listing/modell.json`).
 *
 * ```bash
 * npm run build && npm run shots -- --setup
 * # Zweitinstanz mit eigenem Profil und Port, Lock, Arbeitsbaum committet (Dach: tools/obsidian-cdp/messlauf.sh, RUNNER=listing)
 * npm run listing -- --port <port> --only messung-kurz   # Messlauf mit 3 Anläufen, kein Bild (messung: 10)
 * npm run listing -- --port <port> [--only <namen>]      # Aufnahmen; --list nennt die Namen
 * ```
 *
 * `KODA_MODELL` wählt das Modell der Aufnahmen.
 */
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer, request } from "node:http";
import { homedir } from "node:os";
import { join } from "node:path";
import { argv, cwd, env, exit } from "node:process";

import { type Cdp, attachTo, bereiteInstanzVor, closeExtraLeaves, pollUntil, requireVisible } from "../../../tools/obsidian-cdp/cdp.js";
import { mobilAus, mobilEin } from "../../../tools/obsidian-cdp/chat-layout.js";
import { bereichSetzen, dunkelBereit, herkunftAus, nimmMotiv, sequenzSchrift, type Herkunft, type Motiv } from "../../../tools/obsidian-cdp/listing.js";
import type { Schritt } from "../../../tools/obsidian-cdp/sequenz.js";
import { aufnehmen, ergebnisSchreiben, tasteSenden } from "../../../tools/obsidian-cdp/sequenz-aufnahme.js";
import { capture, setWindowSize, type Rect } from "../../../tools/obsidian-cdp/shot.js";
import { buildHerkunft, stagingVaultDir } from "../../../tools/obsidian-cdp/vault.js";
import { type Abzug, bestaetigung, DIALOG, dialogPruefen, ErkennungsFehler, liesDialog, type Ziel } from "./listing-dialog.js";

const PLUGIN_ID = "koda-agent";
const REPO_NAME = "koda-agent";
const VIEW = "koda-agent-view";
const OUT_DIR = "out/listing";
const FIXTURE = "docs/images/fixture/notes";
const LISTING = "docs/images/fixture/listing";
const DICHTE = 4;
const TELEFON: Rect = { x: 0, y: 0, width: 440, height: 956 };
/** Schmal und hoch: im Clip steht das Fenster rechts über die volle Höhe. */
const SEQUENZ = { name: "checkliste", breite: 340, hoehe: 408 };
/** Messläufe und ihre Anläufe. */
const MESSUNGEN: Record<string, number> = { "messung-kurz": 3, messung: 10 };
/** 3 von 3 Messläufen vollständig, Dialog im Median nach 17 s (gemma-4-31b: 59 s). */
const MODELL = env.KODA_MODELL ?? "qwen/qwen4-35b-a3b";
const KONTEXTLAENGE = 16384;
const PFAD = "Tasks/This week.md";
const AUFTRAG = `Make a short watering checklist from my garden notes. Save it to ${PFAD} and open it.`;
const FRAGE = "Which bed needs water most? Answer in one short sentence.";
/** Am Telefon fasst die Lupe über dem Bild nur rund 250 px Breite: dort müssen Zeilen und Antwort kurz sein. */
const AUFTRAG_KURZ = `Make a tiny watering checklist from my garden notes, no heading, under 20 characters per line. Save it to ${PFAD} and open it.`;
const FRAGE_KURZ = "Which bed is thirstiest? Reply in under five words.";
const AENDERUNG = `In ${PFAD}, change Bed B to three times a week.`;
/** Für die Prüfansicht: die Kachel im Store fasst nur rund 160 px Breite, die Vorlage `extra/this-week.md` hat kurze Zeilen. */
const KURZE_AENDERUNG = `In ${PFAD}, change B to 3x.`;
const MERKEN = "Remember that I water in the morning.";
const LESEN = ["read_note", "search_notes", "list_notes"];
/** Ab hier beginnt kein neuer Anlauf mehr; messlauf.sh bricht bei 900 s ab. */
const BUDGET_MS = 700_000;
const FRIST_LAUF_MS = 150_000;
const KONFIG = ["theme", "cssTheme", "showRibbon", "readableLineLength", "showInlineTitle"];

const P = `app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}]`;
/** Ein lebendes Blatt im Hauptbereich: nach dem Abräumen liefert Obsidian sonst auch ein abgetrenntes. */
const BLATT_JS = `let leaf = app.workspace.getMostRecentLeaf(app.workspace.rootSplit); if (!leaf || !leaf.parent) leaf = app.workspace.getLeaf(true);`;
const START = Date.now();
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const flag = (name: string): string | undefined => {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : undefined;
};
const erwarte: (ok: unknown, was: string) => asserts ok = (ok, was) => { if (!ok) throw new Error(was); };

const modell = MODELL;
let endpunkt = "";
/** Was jedes Motiv vom Modell bekam; geht nach `out/listing/modell.json`. */
const protokoll: Record<string, unknown> = {};

// --- Modell und Durchreicher ---------------------------------------------------

const lms = (...a: string[]): string => execFileSync(join(homedir(), ".lmstudio", "bin", "lms"), a, { encoding: "utf-8", timeout: 300_000 });

/** Lädt das Modell, wenn keines geladen ist; liefert, was am Ende zurückzunehmen ist. */
function modellBereit(id: string): () => void {
  const geladen = (JSON.parse(lms("ps", "--json")) as { identifier: string; type?: string }[]).filter((m) => m.type !== "embedding");
  const fremd = geladen.filter((m) => m.identifier !== id);
  erwarte(fremd.length === 0, `LM Studio hat ein anderes Modell geladen (${fremd.map((m) => m.identifier).join(", ")}): nichts entladen, nichts aufgenommen`);
  if (geladen.length > 0) { console.log(`Modell ${id} war schon geladen`); return () => undefined; }
  const t0 = Date.now();
  lms("load", id, "--identifier", id, "--context-length", String(KONTEXTLAENGE), "--ttl", "1200", "-y");
  console.log(`Modell ${id} geladen in ${Math.round((Date.now() - t0) / 1000)} s`);
  return () => { lms("unload", id); console.log(`Modell ${id} entladen`); };
}

async function durchreicher(): Promise<{ url: string; close: () => void }> {
  const server = createServer((ein, aus) => {
    const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET, POST, OPTIONS" };
    if (ein.method === "OPTIONS") { aus.writeHead(204, cors); aus.end(); return; }
    const weiter = request({ host: "127.0.0.1", port: 1234, path: ein.url, method: ein.method, headers: { ...ein.headers, host: "127.0.0.1:1234" } }, (antwort) => {
      aus.writeHead(antwort.statusCode ?? 502, { ...antwort.headers, ...cors });
      antwort.pipe(aus);
    });
    weiter.on("error", () => { if (!aus.headersSent) aus.writeHead(502, cors); aus.end(); });
    aus.on("close", () => weiter.destroy());
    ein.pipe(weiter);
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const adresse = server.address();
  erwarte(adresse && typeof adresse === "object", "Durchreicher ohne Port");
  return { url: `http://127.0.0.1:${adresse.port}`, close: () => { server.closeAllConnections(); server.close(); } };
}

// --- Vault ----------------------------------------------------------------------

const vaultDir = (): string => stagingVaultDir(REPO_NAME);
const pluginDatei = (name: string): string => join(vaultDir(), ".obsidian", "plugins", PLUGIN_ID, name);

/** Alle Notizen des Staging-Vaults durch die aus `quelle` ersetzen und warten, bis Obsidian sie kennt. */
async function szene(cdp: Cdp, quelle: string): Promise<void> {
  for (const e of readdirSync(vaultDir())) if (e !== ".obsidian") rmSync(join(vaultDir(), e), { recursive: true, force: true });
  cpSync(join(cwd(), quelle), vaultDir(), { recursive: true });
  const soll = readFileSync(join(cwd(), quelle, "Garden/Garden plan.md"), "utf-8");
  erwarte(await pollUntil<boolean>(cdp, `
    const f = app.vault.getAbstractFileByPath("Garden/Garden plan.md");
    return !!f && (await app.vault.read(f)) === ${JSON.stringify(soll)} && !app.vault.getAbstractFileByPath(${JSON.stringify(PFAD)});
  `, 20_000, 500), `Vault zeigt ${quelle} nicht`);
  await sleep(500);
}

async function lege(cdp: Cdp, pfad: string, text: string): Promise<void> {
  await cdp.evaluate(`
    const dir = ${JSON.stringify(pfad)}.split("/").slice(0, -1).join("/");
    if (dir && !app.vault.getAbstractFileByPath(dir)) await app.vault.createFolder(dir);
    const alt = app.vault.getAbstractFileByPath(${JSON.stringify(pfad)});
    if (alt) await app.vault.modify(alt, ${JSON.stringify(text)});
    else await app.vault.create(${JSON.stringify(pfad)}, ${JSON.stringify(text)});
    await new Promise((r) => setTimeout(r, 500));
    return true;
  `);
}

async function loesche(cdp: Cdp, pfad: string): Promise<void> {
  await cdp.evaluate(`const f = app.vault.getAbstractFileByPath(${JSON.stringify(pfad)}); if (f) await app.vault.delete(f, true); await new Promise((r) => setTimeout(r, 300)); return true;`);
}

// --- Koda -------------------------------------------------------------------------

const zeigerWeg = (cdp: Cdp): Promise<unknown> => cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 1, y: 1, buttons: 0 });

async function dialogeZu(cdp: Cdp): Promise<void> {
  await cdp.evaluate(`
    for (let i = 0; i < 4 && document.querySelector(".modal-container"); i++) {
      const b = [...document.querySelectorAll(".modal-container button")].find((x) => x.textContent.trim() === "Cancel")
        ?? document.querySelector(".modal-container")?.querySelector(${JSON.stringify(SCHLIESSEN)});
      b?.click();
      await new Promise((r) => setTimeout(r, 400));
    }
    return true;
  `);
  erwarte(await pollUntil<boolean>(cdp, `return !document.querySelector(".modal-container");`, 5_000, 200), "Dialog schließt nicht");
}

/** Ausgangszustand jedes Motivs: kein Lauf, kein Dialog, leeres Gespräch, Endpunkt auf den Durchreicher. */
async function grundzustand(cdp: Cdp, modus = "workspace"): Promise<void> {
  await dialogeZu(cdp);
  await cdp.evaluate(`${P}.stopRun(); return true;`);
  await dialogeZu(cdp);
  erwarte(await pollUntil<boolean>(cdp, `return ${P}.busy === false;`, 15_000, 250), "Koda bleibt beschäftigt");
  // Spuren früherer Motive weg: die erzeugte Notiz, der Skill und die gemerkte Zeile.
  await loesche(cdp, "Tasks");
  await loesche(cdp, "Koda/Skills");
  await lege(cdp, "Koda/Memory.md", readFileSync(join(cwd(), LISTING, "notes/Koda/Memory.md"), "utf-8"));
  await cdp.evaluate(`
    const p = ${P};
    p.settings.endpoints = [{ url: ${JSON.stringify(endpunkt)}, model: ${JSON.stringify(modell)} }];
    await p.saveSettings();
    await p.newChat();
    p.draft = "";
    p.setContextMode(${JSON.stringify(modus)});
    app.workspace.detachLeavesOfType(${JSON.stringify(VIEW)});
    app.workspace.leftSplit.collapse();
    app.workspace.rightSplit.collapse();
    await new Promise((r) => setTimeout(r, 400));
    return true;
  `);
}

/** Koda als einziges Blatt im Hauptbereich (so zieht ein Nutzer das Blatt dorthin), Inhalt `breite` × `hoehe`. */
async function kodaBlatt(cdp: Cdp, breite: number, hoehe: number, mobil: boolean): Promise<Rect> {
  await cdp.evaluate(`
    ${BLATT_JS}
    await leaf.setViewState({ type: ${JSON.stringify(VIEW)}, active: true });
    app.workspace.setActiveLeaf(leaf, { focus: true });
    await new Promise((r) => setTimeout(r, 500));
    return true;
  `);
  await closeExtraLeaves(cdp);
  const box = mobil ? TELEFON : await bereichSetzen(cdp, breite, hoehe);
  erwarte(await pollUntil<boolean>(cdp, `return [...document.querySelectorAll(".koda-input")].some((e) => e.getBoundingClientRect().width > 1);`, 8_000, 200), "Koda-Eingabe fehlt");
  return box;
}

/** Der Schließen-Knopf eines Dialogs: Obsidian 1.15.1 nennt ihn `.modal-header-button`, ältere Fassungen `.modal-close-button`. */
const SCHLIESSEN = ".modal-header-button, .modal-close-button";

const eingabe = `[...document.querySelectorAll(".koda-input")].find((e) => e.getBoundingClientRect().width > 1)`;

async function tippe(cdp: Cdp, text: string): Promise<void> {
  await cdp.evaluate(`const e = ${eingabe}; e.focus(); e.value = ${JSON.stringify(text)}; e.dispatchEvent(new Event("input", { bubbles: true })); return true;`);
}

async function frage(cdp: Cdp, text: string): Promise<void> {
  await tippe(cdp, text);
  await cdp.evaluate(`${eingabe}.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); return true;`);
  erwarte(await pollUntil<boolean>(cdp, `return [...document.querySelectorAll(".koda-user")].some((e) => e.textContent === ${JSON.stringify(text)});`, 8_000, 100), "Frage kam nicht im Verlauf an");
}

interface Lauf { werkzeuge: { name: string; args: Record<string, unknown>; ergebnis: string }[]; antwort: string; fehler: string[] }

/** Was seit der letzten Frage im Verlauf steht. */
const laufStand = (cdp: Cdp): Promise<Lauf> => cdp.evaluate<Lauf>(`
  const log = ${P}.chatLog;
  let ab = -1;
  log.forEach((m, i) => { if (m.role === "user") ab = i; });
  const rest = log.slice(ab + 1);
  const rufe = rest.flatMap((m) => m.role === "assistant" ? (m.toolCalls ?? []) : []);
  return {
    werkzeuge: rufe.map((c) => {
      let args = {};
      try { args = JSON.parse(c.arguments); } catch { args = { roh: c.arguments }; }
      return { name: c.name, args, ergebnis: String(rest.find((m) => m.role === "tool" && m.toolCallId === c.id)?.content ?? "") };
    }),
    antwort: String(rest.filter((m) => m.role === "assistant" && !m.toolCalls?.length).at(-1)?.content ?? ""),
    fehler: rest.filter((m) => m.kind === "error").map((m) => m.text).concat(${P}.lastNotice?.kind === "error" ? [${P}.lastNotice.text] : []),
  };
`);

const ablage = (): string => env.LISTING_DIAGNOSE ?? join(cwd(), OUT_DIR);

/** Von einem unverstandenen Dialog bleibt das HTML in der Diagnose. */
function festhalten(e: unknown): void {
  if (!(e instanceof ErkennungsFehler) || !e.html) return;
  mkdirSync(ablage(), { recursive: true });
  writeFileSync(join(ablage(), "dialog-unbekannt.html"), e.html);
}

/** Auf den Dialog warten und ihn gegen das Ziel halten; endet der Lauf ohne ihn, ist das ein Fehlschlag des Modells. */
async function aufDialog(cdp: Cdp, ziel: Ziel): Promise<Abzug> {
  const r = await pollUntil<string>(cdp, `
    if (${DIALOG}) return "dialog";
    return ${P}.busy ? null : "ende";
  `, FRIST_LAUF_MS, 200);
  try {
    if (r !== "dialog") {
      const html = await cdp.evaluate<string>(`return document.querySelector(".modal")?.outerHTML ?? "";`);
      if (html) throw new ErkennungsFehler("ein Dialog steht da, aber nicht unter .modal-container .modal", html);
      if (r !== "ende") throw new Error("Frist abgelaufen ohne Dialog");
      const s = await laufStand(cdp);
      throw new Error(`Lauf endete ohne Dialog; Werkzeuge: ${kurz(s)}; Antwort: ${JSON.stringify(s.antwort.slice(0, 120))}; Fehler: ${s.fehler.join(" | ")}`);
    }
    return await dialogPruefen(cdp, ziel);
  } catch (e) {
    festhalten(e);
    throw e;
  }
}

async function aufEnde(cdp: Cdp): Promise<Lauf> {
  erwarte(await pollUntil<boolean>(cdp, `return ${P}.busy === false;`, FRIST_LAUF_MS, 250), "Lauf endet nicht");
  await sleep(700);
  const s = await laufStand(cdp);
  erwarte(s.fehler.length === 0, `Fehler im Chat: ${s.fehler.join(" | ")}`);
  return s;
}

/**
 * Bis zum Laufende jeden Dialog zu `pfad` bestätigen. Ob und wann Koda fragt, hängt am Lauf: ins Gedächtnis schreibt es ohne
 * Rückfrage, außer es hat im selben Lauf Notizen gelesen.
 */
async function bisEnde(cdp: Cdp, pfad: string): Promise<Lauf> {
  for (let i = 0; i < 5; i++) {
    const r = await pollUntil<string>(cdp, `
      if (${DIALOG}) return "dialog";
      return ${P}.busy ? null : "ende";
    `, FRIST_LAUF_MS, 200);
    if (r === "ende") return aufEnde(cdp);
    erwarte(r === "dialog", "Lauf endet nicht");
    await sleep(400);
    let art: "freigabe" | "pruefung";
    try {
      art = bestaetigung(await liesDialog(cdp), pfad);
    } catch (e) {
      festhalten(e);
      throw e;
    }
    await cdp.evaluate(art === "freigabe" ? `${WRITE}.click(); return true;` : `${DIALOG}.querySelector(".modal-button-container button.mod-cta").click(); return true;`);
    erwarte(await pollUntil<boolean>(cdp, `return !${DIALOG};`, 5_000, 100), "der bestätigte Dialog schließt nicht");
  }
  throw new Error(`mehr als fünf Rückfragen zu ${pfad} in einem Lauf`);
}

const kurz = (s: Lauf): string => s.werkzeuge.map((w) => `${w.name}(${String(w.args.path ?? w.args.query ?? w.args.folder ?? "")})`).join(", ") || "keine";

/** Der Dialog liegt ganz im Fenster, samt beider Knöpfe und ohne seitlichen Überlauf der Vorschau. */
async function dialogPasst(cdp: Cdp, box: Rect): Promise<void> {
  const m = await cdp.evaluate<{ x: number; y: number; w: number; h: number; ueber: number }>(`
    const d = ${DIALOG};
    const r = d.getBoundingClientRect();
    const pre = d.querySelector("pre");
    return { x: r.x, y: r.y, w: r.width, h: r.height, ueber: pre ? pre.scrollWidth - pre.clientWidth : 0 };
  `);
  erwarte(m.x >= box.x - 1 && m.y >= box.y - 1 && m.x + m.w <= box.x + box.width + 1 && m.y + m.h <= box.y + box.height + 1,
    `Dialog ragt aus dem Ausschnitt (${Math.round(m.w)} × ${Math.round(m.h)} bei ${Math.round(m.x)}/${Math.round(m.y)})`);
  erwarte(m.ueber <= 1, `die Vorschau im Dialog läuft um ${m.ueber} px seitlich über`);
}

/** Frage nach der Checkliste stellen, bis der Schreibdialog für genau `PFAD` offen ist. */
async function bisDialog(cdp: Cdp, auftrag = AUFTRAG): Promise<{ eintraege: string[]; dialog: { titel: string; vorschau: string } }> {
  await frage(cdp, auftrag);
  const a = await aufDialog(cdp, { art: "anlegen", pfad: PFAD });
  const text = a.vorschau ?? "";
  const eintraege = text.split("\n").filter((z) => /^\s*[-*] /.test(z));
  erwarte(eintraege.length >= 2, `Vorschau ohne Liste: ${JSON.stringify(text.slice(0, 120))}`);
  return { eintraege, dialog: { titel: a.titel, vorschau: text } };
}

/** Listenzeilen ohne Kästchen und Fettung: mehr als 24 Zeichen passen am Telefon nicht in die Lupe. */
function kurzeZeilen(eintraege: string[]): void {
  const lang = eintraege.map((z) => z.replace(/^\s*[-*] (\[.\] )?/, "").replaceAll("**", "")).filter((z) => z.length > 24);
  erwarte(lang.length === 0, `Zeilen zu lang für das Telefonbild: ${lang.join(" | ")}`);
}

const WRITE = `[...document.querySelectorAll(".modal-container button")].find((b) => b.textContent.trim() === "Write")`;

/** Nach dem Klick auf *Write*: Datei da, `open_note` gerufen, die Notiz sichtbar. */
async function nachSchreiben(cdp: Cdp): Promise<Lauf> {
  const s = await aufEnde(cdp);
  erwarte(await cdp.evaluate<boolean>(`return !!app.vault.getAbstractFileByPath(${JSON.stringify(PFAD)});`), `${PFAD} fehlt`);
  // Der Dialog galt dem Anlegen und die Datei ist da: fehlt der Aufruf hier, liest der Treiber den Verlauf falsch.
  if (!s.werkzeuge.some((w) => w.name === "write_note" && w.args.path === PFAD)) throw new ErkennungsFehler(`kein write_note im Verlauf nach dem Schreiben: ${kurz(s)}`, "");
  erwarte(s.werkzeuge.some((w) => w.name === "open_note" && String(w.args.path).startsWith("Tasks/This week")), `open_note fehlt: ${kurz(s)}`);
  erwarte(await cdp.evaluate<string>(`return app.workspace.activeLeaf.view.file?.path ?? "";`) === PFAD, "die neue Notiz ist nicht offen");
  return s;
}

/** Bis zu `anlaeufe` Mal fragen; jeder Anlauf beginnt im Grundzustand. Der Text der Antwort wird nie angefasst. */
async function mitAnlaeufen<T>(name: string, anlaeufe: number, lauf: (n: number) => Promise<T>): Promise<T> {
  let letzter = new Error("kein Anlauf mehr im Zeitbudget");
  for (let n = 1; n <= anlaeufe && Date.now() - START < BUDGET_MS; n++) {
    try {
      const r = await lauf(n);
      return r;
    } catch (e) {
      if (e instanceof ErkennungsFehler) throw e;
      letzter = e as Error;
      console.log(`      · ${name}, Anlauf ${n}: ${letzter.message}`);
    }
  }
  throw letzter;
}

const merke = async (cdp: Cdp, name: string, anlauf: number, prompt: string, extra: Record<string, unknown> = {}): Promise<void> => {
  // Solange der Dialog offen ist, läuft der Lauf noch und der Verlauf kennt die Aufrufe nicht: dann zählt der Dialog (`extra`).
  const s = (await cdp.evaluate<boolean>(`return ${P}.busy;`)) ? null : await laufStand(cdp);
  protokoll[name] = { modell, prompt, anlauf, ...(s ? { werkzeuge: kurz(s), antwort: s.antwort } : {}), ...extra };
};

// --- Motive -------------------------------------------------------------------

interface Vorlage { name: string; hauptstelle: string; nurDesktop?: boolean; stelle(cdp: Cdp, mobil: boolean, name: string): Promise<Rect> }

async function notizBlatt(cdp: Cdp, pfad: string, mobil: boolean, hoehe: number): Promise<Rect> {
  await cdp.evaluate(`
    ${BLATT_JS}
    await leaf.openFile(app.vault.getAbstractFileByPath(${JSON.stringify(pfad)}), { state: { mode: "preview" } });
    app.workspace.setActiveLeaf(leaf, { focus: true });
    await new Promise((r) => setTimeout(r, 900));
    return true;
  `);
  await closeExtraLeaves(cdp);
  return mobil ? TELEFON : bereichSetzen(cdp, 340, hoehe);
}

async function textSteht(cdp: Cdp, woerter: string[]): Promise<void> {
  const fehlt = await cdp.evaluate<string[]>(`const t = app.workspace.activeLeaf.view.contentEl.innerText; return ${JSON.stringify(woerter)}.filter((w) => !t.includes(w));`);
  erwarte(fehlt.length === 0, `Im Blatt fehlt: ${fehlt.join(", ")}`);
}

const VORLAGEN: Vorlage[] = [
  {
    name: "bedienung", hauptstelle: ".modal-container .modal pre",
    async stelle(cdp, mobil, name) {
      return mitAnlaeufen(name, 5, async (n) => {
        await grundzustand(cdp);
        const box = await kodaBlatt(cdp, 360, 460, mobil);
        const auftrag = mobil ? AUFTRAG_KURZ : AUFTRAG;
        const { dialog, eintraege } = await bisDialog(cdp, auftrag);
        if (mobil) kurzeZeilen(eintraege);
        await sleep(500);
        await dialogPasst(cdp, box);
        await merke(cdp, name, n, auftrag, { dialog });
        return box;
      });
    },
  },
  {
    name: "ergebnis", hauptstelle: ".koda-assistant",
    async stelle(cdp, mobil, name) {
      return mitAnlaeufen(name, 5, async (n) => {
        await grundzustand(cdp);
        const box = await kodaBlatt(cdp, 360, 640, mobil);
        const gefragt = mobil ? FRAGE_KURZ : FRAGE;
        await frage(cdp, gefragt);
        const s = await aufEnde(cdp);
        erwarte(s.werkzeuge.some((w) => LESEN.includes(w.name) && !w.ergebnis.startsWith("ERROR:")), `ohne gelesene Notiz: ${kurz(s)}`);
        erwarte(s.antwort.length >= 4 && s.antwort.length <= (mobil ? 30 : 320), `Antwort mit ${s.antwort.length} Zeichen`);
        const lage = await cdp.evaluate<{ sichtbar: boolean; spanne: number }>(`
          const log = [...document.querySelectorAll(".koda-log")].find((e) => e.getBoundingClientRect().width > 1);
          const l = log.getBoundingClientRect();
          const [f, a] = [log.querySelector(".koda-user"), [...log.querySelectorAll(".koda-assistant")].at(-1)].map((e) => e.getBoundingClientRect());
          return { sichtbar: [f, a].every((r) => r.top >= l.top - 1 && r.bottom <= l.bottom + 1), spanne: Math.round(a.bottom - f.top) };
        `);
        erwarte(lage.sichtbar, "Frage und Antwort passen nicht zusammen in den Verlauf");
        // Das Store-Bild schneidet 360 × 480 px aus: Frage bis Antwort müssen hineinpassen.
        erwarte(mobil || lage.spanne <= 470, `Frage bis Antwort ${lage.spanne} px, der Ausschnitt fasst 480`);
        await merke(cdp, name, n, gefragt);
        return box;
      });
    },
  },
  {
    name: "vorher", hauptstelle: ".markdown-preview-view li",
    async stelle(cdp, mobil) {
      await grundzustand(cdp);
      const box = await notizBlatt(cdp, "Garden/Watering schedule.md", mobil, 420);
      await textSteht(cdp, ["Bed A", "Bed B", "Bed C"]);
      return box;
    },
  },
  {
    name: "nachher", hauptstelle: ".markdown-preview-view li",
    async stelle(cdp, mobil, name) {
      return mitAnlaeufen(name, 5, async (n) => {
        await grundzustand(cdp);
        await kodaBlatt(cdp, 340, 408, mobil);
        const auftrag = mobil ? AUFTRAG_KURZ : AUFTRAG;
        const { eintraege } = await bisDialog(cdp, auftrag);
        if (mobil) kurzeZeilen(eintraege);
        await cdp.evaluate(`${WRITE}.click(); return true;`);
        await nachSchreiben(cdp);
        await merke(cdp, name, n, auftrag);
        const box = await notizBlatt(cdp, PFAD, mobil, 360);
        await textSteht(cdp, ["Bed"]);
        return box;
      });
    },
  },
  {
    name: "kontext", hauptstelle: ".koda-ctx-chip-label",
    async stelle(cdp, mobil) {
      // Am Telefon ist Koda ein Tab im Hauptbereich: der Modus „Note“ findet dort keine aktive Notiz. Er zeigt stattdessen die offenen Tabs.
      await grundzustand(cdp, mobil ? "workspace" : "note");
      await cdp.evaluate(`
        ${BLATT_JS}
        await leaf.openFile(app.vault.getAbstractFileByPath("Garden/Garden plan.md"));
        app.workspace.setActiveLeaf(leaf, { focus: true });
        await new Promise((r) => setTimeout(r, 600));
        return true;
      `);
      await closeExtraLeaves(cdp);
      if (mobil) await cdp.evaluate(`
        for (const pfad of ["Garden/Tomatoes.md", "Garden/Watering schedule.md"]) await app.workspace.getLeaf("tab").openFile(app.vault.getAbstractFileByPath(pfad));
        await new Promise((r) => setTimeout(r, 600));
        return true;
      `);
      // Am Desktop bleibt Koda, wo es ab Werk steht: in der rechten Seitenleiste.
      if (!mobil) await setWindowSize(cdp, 1100, 720);
      await cdp.evaluate(`await ${P}.activateView(); await new Promise((r) => setTimeout(r, 900)); return true;`);
      if (!mobil) await cdp.evaluate(`const rs = app.workspace.rightSplit; rs.expand(); await new Promise((r) => setTimeout(r, 800)); rs.setSize(340); await new Promise((r) => setTimeout(r, 600)); return true;`);
      await cdp.evaluate(`for (const l of app.workspace.getLeavesOfType(${JSON.stringify(VIEW)})) l.view.setTab("context"); return true;`);
      erwarte(await pollUntil<boolean>(cdp, `return [...document.querySelectorAll(".koda-ctx-chip-label")].filter((e) => e.getBoundingClientRect().width > 1).length >= 3;`, 10_000, 250), "weniger als drei Kontext-Chips");
      await sleep(600);
      if (mobil) return TELEFON;
      return cdp.evaluate<Rect>(`const r = app.workspace.getLeavesOfType(${JSON.stringify(VIEW)})[0].view.contentEl.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height };`);
    },
  },
  {
    name: "aenderungen", hauptstelle: ".modal-container .okit-review",
    async stelle(cdp, mobil, name) {
      return mitAnlaeufen(name, 5, async (n) => {
        await grundzustand(cdp);
        await lege(cdp, PFAD, readFileSync(join(cwd(), LISTING, "extra/this-week.md"), "utf-8"));
        const box = await kodaBlatt(cdp, 360, 520, mobil);
        await frage(cdp, KURZE_AENDERUNG);
        const dialog = await aufDialog(cdp, { art: "pruefen", pfad: PFAD });
        await sleep(600);
        const text = await cdp.evaluate<string>(`return ${DIALOG}.innerText;`);
        erwarte(/3x/.test(text), "die Änderung steht nicht im Dialog");
        await merke(cdp, name, n, KURZE_AENDERUNG, { dialog: { titel: dialog.titel, intro: dialog.intro } });
        // Der Dialog sitzt mittig im ganzen Fenster und ragt über den Inhalt des Blatts: der Ausschnitt beginnt über seiner Überschrift.
        const oben = await cdp.evaluate<number>(`return ${DIALOG}.getBoundingClientRect().top;`);
        const y = Math.max(0, Math.min(box.y, Math.floor(oben) - 8));
        const ganz = { ...box, y, height: box.y + box.height - y };
        await dialogPasst(cdp, ganz);
        return ganz;
      });
    },
  },
  {
    name: "laeufe", hauptstelle: ".modal-container .modal",
    async stelle(cdp, mobil, name) {
      return mitAnlaeufen(name, 4, async (n) => {
        await grundzustand(cdp);
        // Die Liste zeigt jeden Lauf im Vault, auch die früherer Motive und Messläufe. `pluginDatei` liegt im Wegwerf-Vault.
        rmSync(pluginDatei("snapshots"), { recursive: true, force: true });
        await kodaBlatt(cdp, 420, 480, mobil);
        await bisDialog(cdp);
        await cdp.evaluate(`${WRITE}.click(); return true;`);
        await nachSchreiben(cdp);

        await kodaBlatt(cdp, 420, 520, mobil);
        await cdp.evaluate(`await ${P}.newChat(); return true;`);
        await frage(cdp, AENDERUNG);
        await aufDialog(cdp, { art: "pruefen", pfad: PFAD });
        await bisEnde(cdp, PFAD);

        await cdp.evaluate(`await ${P}.newChat(); return true;`);
        await frage(cdp, MERKEN);
        const s = await bisEnde(cdp, "Koda/Memory.md");
        erwarte(s.werkzeuge.some((w) => w.name === "save_memory" && !w.ergebnis.startsWith("ERROR:")), `save_memory fehlt: ${kurz(s)}`);

        // Breit genug, dass Datum und Text jeder Zeile ganz dastehen.
        const box = await kodaBlatt(cdp, 920, 480, mobil);
        await cdp.evaluate(`${P}.openRuns(); return true;`);
        erwarte(await pollUntil<boolean>(cdp, `return (${DIALOG}?.innerText ?? "").includes("This week");`, 10_000, 250), "die Liste der Läufe nennt This week nicht");
        await sleep(500);
        const liste = await cdp.evaluate<{ zeilen: string[]; gekuerzt: number }>(`
          const d = ${DIALOG};
          return {
            zeilen: [...d.querySelectorAll(".okit-vlist-row")].map((r) => r.innerText.replace(/\\s+/g, " ")),
            gekuerzt: [...d.querySelectorAll(".okit-vlist-label, .okit-vlist-meta")].filter((e) => e.scrollWidth > e.clientWidth).length,
          };
        `);
        erwarte(liste.zeilen.length >= 3 && liste.zeilen.length <= 4, `${liste.zeilen.length} Läufe statt 3 bis 4: ${liste.zeilen.join(" | ")}`);
        // Am Telefon ist die Breite fest; dort zählt, was Obsidian zeigt.
        erwarte(mobil || liste.gekuerzt === 0, `${liste.gekuerzt} Angaben in der Liste abgeschnitten`);
        await dialogPasst(cdp, box);
        await merke(cdp, name, n, `${AUFTRAG} / ${AENDERUNG} / ${MERKEN}`, { laeufe: liste.zeilen, abgeschnitten: liste.gekuerzt });
        return box;
      });
    },
  },
  {
    name: "skill", hauptstelle: ".markdown-preview-view p", nurDesktop: true,
    async stelle(cdp) {
      await grundzustand(cdp);
      await lege(cdp, "Koda/Skills/weekly-review.md", readFileSync(join(cwd(), LISTING, "extra/weekly-review.md"), "utf-8"));
      const box = await notizBlatt(cdp, "Koda/Skills/weekly-review.md", false, 360);
      await textSteht(cdp, ["Weekly review", "notes first"]);
      return box;
    },
  },
];

const MOTIVE: Motiv<Cdp>[] = VORLAGEN.flatMap((v) => [false, true].flatMap((mobil): Motiv<Cdp>[] => {
  if (mobil && v.nurDesktop) return [];
  const name = mobil ? `${v.name}-mobil` : v.name;
  return [{
    name, mobil, hauptstelle: v.hauptstelle,
    async run(cdp) {
      await zeigerWeg(cdp);
      const box = await v.stelle(cdp, mobil, name);
      await zeigerWeg(cdp);
      await sleep(400);
      return box;
    },
  }];
}));

// --- Sequenz ------------------------------------------------------------------

async function sequenz(cdp: Cdp, herkunft: Herkunft): Promise<string> {
  return mitAnlaeufen(SEQUENZ.name, 4, async (anlauf) => {
    await grundzustand(cdp);
    const box = await kodaBlatt(cdp, SEQUENZ.breite, SEQUENZ.hoehe, false);
    await tippe(cdp, AUFTRAG);
    await zeigerWeg(cdp);
    await sleep(600);
    const stellen: { key: string; stelle: number[] }[] = [];
    const klicks: { key: string; x: number; y: number }[] = [];
    const lage = async (key: string, finde: string): Promise<{ x: number; y: number; w: number; h: number }> => {
      const r = await cdp.evaluate<{ x: number; y: number; w: number; h: number } | null>(`const e = ${finde}; if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height };`);
      erwarte(r, `${key}: Stelle fehlt`);
      stellen.push({ key, stelle: [r.x - box.x, r.y - box.y, r.w, r.h].map((n) => Math.round(n * DICHTE)) });
      return r;
    };
    await lage("Eingabe", eingabe);
    let gesendet = 0;
    let dialog = 0;
    let geklickt = 0;
    let offen = 0;
    const schritte: Schritt[] = [
      {
        key: "Enter", kind: "key", target: "Eingabe", halt: 0.3,
        aktion: async () => {
          gesendet = Date.now();
          await tasteSenden(cdp, "Enter");
          erwarte(await pollUntil<boolean>(cdp, `return !!document.querySelector(".koda-user");`, 8_000, 100), "Enter ohne Wirkung");
          await lage("Verlauf", `[...document.querySelectorAll(".koda-log")].find((e) => e.getBoundingClientRect().width > 1)`);
        },
      },
      {
        key: "Werkzeug", kind: "key", target: "Verlauf", halt: 0.3,
        aktion: async () => {
          erwarte(await pollUntil<boolean>(cdp, `return !!document.querySelector(".koda-tool") || !!${DIALOG} || !${P}.busy;`, FRIST_LAUF_MS, 100), "kein Werkzeugschritt");
        },
      },
      {
        key: "Dialog", kind: "key", target: "Dialog", halt: 0.6,
        aktion: async () => {
          await aufDialog(cdp, { art: "anlegen", pfad: PFAD });
          dialog = Date.now();
          await sleep(500);
          await dialogPasst(cdp, box);
          await lage("Dialog", DIALOG);
          await lage("Knoepfe", `${DIALOG}.querySelector(".modal-button-container") ?? ${WRITE}.parentElement`);
        },
      },
      {
        key: "Write", kind: "key", target: "Write", halt: 0.3,
        aktion: async () => {
          const r = await lage("Write", WRITE);
          const p = { x: r.x + r.w / 2, y: r.y + r.h / 2 };
          klicks.push({ key: "Write", x: Number(((p.x - box.x) / box.width).toFixed(4)), y: Number(((p.y - box.y) / box.height).toFixed(4)) });
          geklickt = Date.now();
          const m = { x: p.x, y: p.y, button: "left", clickCount: 1 };
          await cdp.send("Input.dispatchMouseEvent", { ...m, type: "mouseMoved", button: "none" });
          await cdp.send("Input.dispatchMouseEvent", { ...m, type: "mousePressed" });
          await cdp.send("Input.dispatchMouseEvent", { ...m, type: "mouseReleased" });
          erwarte(await pollUntil<boolean>(cdp, `return !${DIALOG};`, 5_000, 100), "Klick auf Write ohne Wirkung");
          await zeigerWeg(cdp);
        },
      },
      {
        key: "Notiz", kind: "key", target: "Notiz", halt: 1,
        aktion: async () => {
          const stand = await pollUntil<string>(cdp, `
            if (app.workspace.activeLeaf.view.file?.path === ${JSON.stringify(PFAD)}) return "offen";
            return ${P}.busy ? null : "ende";
          `, FRIST_LAUF_MS, 100);
          erwarte(stand === "offen", `die neue Notiz öffnet sich nicht: ${kurz(await laufStand(cdp))}`);
          offen = Date.now();
          await nachSchreiben(cdp);
          const r = await cdp.evaluate<Rect>(`const r = app.workspace.activeLeaf.view.contentEl.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height };`);
          erwarte(Math.abs(r.x - box.x) <= 2 && Math.abs(r.y - box.y) <= 2 && Math.abs(r.width - box.width) <= 2, "die Notiz steht nicht im selben Ausschnitt wie Koda");
          await lage("Notiz", `app.workspace.activeLeaf.view.contentEl`);
        },
      },
    ];
    const dpr = await cdp.evaluate<number>("return window.devicePixelRatio;");
    const herk: Record<string, unknown> = {
      ...herkunft, license: "AGPL-3.0-or-later", theme: "Standard dunkel (Obsidian)", zoom: 1, inhalt: "docs/images/fixture/listing",
      modell, endpunkt: "LM Studio, lokal (Durchreicher nur für CORS)", kontextlaenge: KONTEXTLAENGE, modell_vorgeladen: true, prompt: AUFTRAG, anlauf, klicks, stellen,
    };
    const ergebnis = await aufnehmen(cdp, SEQUENZ.name, schritte, { outDir: join(OUT_DIR, SEQUENZ.name), modus: "schritt", clip: box, scale: DICHTE / dpr, anschlag: 0.1, vorhalt: 0.8, herkunft: herk });
    herk.wartezeit_ms = dialog - gesendet;
    herk.wartezeit_oeffnen_ms = offen - geklickt;
    const s = await laufStand(cdp);
    herk.werkzeuge = kurz(s);
    herk.antwort = s.antwort;
    protokoll[SEQUENZ.name] = { modell, prompt: AUFTRAG, anlauf, werkzeuge: kurz(s), antwort: s.antwort, wartezeit_ms: herk.wartezeit_ms, wartezeit_oeffnen_ms: herk.wartezeit_oeffnen_ms };
    // Nach der letzten Aktion steht die Notiz offen; gemessen wird die Schrift dort.
    const schrift = await sequenzSchrift(cdp, ".workspace-leaf.mod-active .HyperMD-list-line, .workspace-leaf.mod-active .markdown-preview-view li", ergebnis.pixel_je_css);
    erwarte(Math.abs(schrift.dichte - DICHTE) < 0.05, `Sequenz: Dichte ${schrift.dichte} statt ${DICHTE}`);
    console.log(`      · Wartezeit bis Dialog ${String(herk.wartezeit_ms)} ms, Write bis Notiz ${String(herk.wartezeit_oeffnen_ms)} ms, ${kurz(s)}`);
    return ergebnisSchreiben(join(OUT_DIR, SEQUENZ.name), { ...ergebnis, ...schrift });
  });
}

// --- Messlauf -----------------------------------------------------------------

interface Messung {
  n: number; ok: boolean; dialog: boolean; gelesen: boolean; geschrieben: boolean; geoeffnet: boolean;
  erkennung: boolean; werkzeuge: string; eintraege: string[]; laengsteZeile: number; dialogPasst: boolean; bisDialogS: number | null; bisEndeS: number | null; antwort: string; grund: string;
}

const median = (w: number[]): string => {
  const s = [...w].sort((a, b) => a - b);
  return s.length === 0 ? "–" : `${s[Math.floor(s.length / 2)]} s (${s[0]} bis ${s[s.length - 1]})`;
};

/** Wie viele Pixel der Titeltext des Dialogs unter dem × liegt (0: frei). */
const titelUnterKreuz = (cdp: Cdp): Promise<{ px: number; dialogBreite: number }> => cdp.evaluate(`
  const d = ${DIALOG};
  const x = d.querySelector(${JSON.stringify(SCHLIESSEN)}).getBoundingClientRect();
  const bereich = document.createRange();
  bereich.selectNodeContents(d.querySelector(".modal-title"));
  const px = Math.max(0, ...[...bereich.getClientRects()]
    .filter((z) => z.bottom > x.top && z.top < x.bottom)
    .map((z) => Math.min(z.right, x.right) - Math.max(z.left, x.left)));
  return { px: Math.round(px), dialogBreite: Math.round(d.getBoundingClientRect().width) };
`);

/** Einmal je Messlauf: Titel und × bei der Clipbreite und beim breitesten erlaubten Fenster, je mit Bild. */
async function titelLage(cdp: Cdp, name: string): Promise<void> {
  for (const breite of [SEQUENZ.breite, 438]) {
    const box = await bereichSetzen(cdp, breite, SEQUENZ.hoehe);
    await sleep(600);
    const l = await titelUnterKreuz(cdp);
    console.log(`      · Fenster ${breite} × ${SEQUENZ.hoehe}: Dialog ${l.dialogBreite} px, Titel ${l.px} px unter dem ×`);
    writeFileSync(join(ablage(), `${name}-titel-${breite}.png`), await capture(cdp, box, 2));
  }
  await bereichSetzen(cdp, SEQUENZ.breite, SEQUENZ.hoehe);
  await sleep(500);
}

async function messung(cdp: Cdp, name: string): Promise<void> {
  const ergebnisse: Messung[] = [];
  mkdirSync(ablage(), { recursive: true });
  let abbruch: ErkennungsFehler | null = null;
  let titelGemessen = false;
  for (let n = 1; n <= (MESSUNGEN[name] ?? 0) && !abbruch && Date.now() - START < BUDGET_MS; n++) {
    const m: Messung = { n, ok: false, erkennung: true, dialog: false, gelesen: false, geschrieben: false, geoeffnet: false, werkzeuge: "", eintraege: [], laengsteZeile: 0, dialogPasst: false, bisDialogS: null, bisEndeS: null, antwort: "", grund: "" };
    let t0 = 0;
    try {
      await grundzustand(cdp);
      const box = await kodaBlatt(cdp, SEQUENZ.breite, SEQUENZ.hoehe, false);
      t0 = Date.now();
      const { eintraege } = await bisDialog(cdp);
      m.dialog = true;
      m.bisDialogS = Math.round((Date.now() - t0) / 100) / 10;
      m.eintraege = eintraege;
      m.laengsteZeile = Math.max(...eintraege.map((z) => z.length));
      await sleep(500);
      m.dialogPasst = await dialogPasst(cdp, box).then(() => true, (e: Error) => { m.grund = e.message; return false; });
      if (!titelGemessen) {
        titelGemessen = true;
        await titelLage(cdp, name).catch((e: Error) => console.log(`      · Titellage nicht gemessen: ${e.message}`));
      }
      await cdp.evaluate(`${WRITE}.click(); return true;`);
      await nachSchreiben(cdp);
      m.bisEndeS = Math.round((Date.now() - t0) / 100) / 10;
      if (n === 1) writeFileSync(join(ablage(), `${name}-ende.png`), await capture(cdp, box, 2));
      m.ok = true;
    } catch (e) {
      m.grund = (e as Error).message;
      if (e instanceof ErkennungsFehler) { abbruch = e; m.erkennung = false; }
      await capture(cdp).then((b) => writeFileSync(join(ablage(), `${name}-fehler-${n}.png`), b)).catch(() => undefined);
    }
    const s = await laufStand(cdp).catch((): Lauf => ({ werkzeuge: [], antwort: "", fehler: [] }));
    m.werkzeuge = kurz(s);
    m.antwort = s.antwort.slice(0, 200);
    m.gelesen = s.werkzeuge.some((w) => LESEN.includes(w.name) && !w.ergebnis.startsWith("ERROR:"));
    m.geschrieben = s.werkzeuge.some((w) => w.name === "write_note" && w.args.path === PFAD && w.args.mode === "create");
    m.geoeffnet = s.werkzeuge.some((w) => w.name === "open_note" && String(w.args.path).startsWith("Tasks/This week"));
    ergebnisse.push(m);
    writeFileSync(join(ablage(), `${name}.json`), `${JSON.stringify({ modell, prompt: AUFTRAG, kontextlaenge: KONTEXTLAENGE, ergebnisse }, null, 2)}\n`);
    console.log(`  ${m.ok ? "✓" : "✗"} ${n}: Dialog ${m.bisDialogS ?? "–"} s, Ende ${m.bisEndeS ?? "–"} s · ${m.werkzeuge}${m.grund ? ` · ${m.grund.slice(0, 200)}` : ""}`);
  }
  const z = (f: (m: Messung) => boolean): string => `${ergebnisse.filter(f).length}/${ergebnisse.length}`;
  const zahlen = (f: (m: Messung) => number | null): number[] => ergebnisse.map(f).filter((x): x is number => x !== null);
  console.log(`\n${name} ${modell}: vollständig ${z((m) => m.ok)} · Dialog mit richtigem Ziel ${z((m) => m.dialog)} · geöffnet ${z((m) => m.geoeffnet)} · vorher gelesen ${z((m) => m.gelesen)} · Dialog passt ${z((m) => m.dialogPasst)}`);
  console.log(`  bis Dialog Median ${median(zahlen((m) => m.bisDialogS))} · bis Ende Median ${median(zahlen((m) => m.bisEndeS))} · Einträge je Liste ${median(zahlen((m) => m.eintraege.length || null)).replaceAll(" s", "")} · längste Zeile ${median(zahlen((m) => m.laengsteZeile || null)).replaceAll(" s", "")}`);
  console.log(`  Einzelwerte: ${join(ablage(), `${name}.json`)}`);
  if (abbruch) throw abbruch;
}

// --- Lauf ---------------------------------------------------------------------

async function main(): Promise<void> {
  const aufnahmen = [...MOTIVE.filter((m) => !m.mobil).map((m) => m.name), SEQUENZ.name, ...MOTIVE.filter((m) => m.mobil).map((m) => m.name)];
  const namen = [...aufnahmen, ...Object.keys(MESSUNGEN)];
  if (argv.includes("--list")) { console.log(namen.join("\n")); return; }
  const port = Number(flag("--port"));
  erwarte(Number.isInteger(port) && port >= 1024 && port <= 65535, "--port <1024-65535> ist Pflicht (Port der eigenen Zweitinstanz), es gibt keinen Standardport.");
  const nur = flag("--only")?.split(",");
  const unbekannt = (nur ?? []).filter((n) => !namen.includes(n));
  erwarte(unbekannt.length === 0, `Unbekanntes Motiv ${unbekannt.join(", ")}; bekannt: ${namen.join(", ")}`);
  // Die Messläufe laufen nur, wenn sie genannt sind.
  const dran = namen.filter((n) => (nur ? nur.includes(n) : aufnahmen.includes(n)));
  const messen = dran.filter((n) => n in MESSUNGEN);
  erwarte(messen.length === 0 || dran.length === 1, "Ein Messlauf läuft allein (messung-kurz oder messung), sonst reicht die Frist nicht.");
  // Ein liegengebliebenes Bild eines früheren Laufs sähe nach Erfolg aus.
  for (const n of dran) for (const f of [`${n}.png`, `${n}.json`, ...(n === SEQUENZ.name ? [n] : [])]) rmSync(join(cwd(), OUT_DIR, f), { recursive: true, force: true });
  const build = buildHerkunft(pluginDatei("main.js"), join(cwd(), "main.js"));
  erwarte(build.art === "deployt", `Der Vault trägt nicht den gebauten Stand (${build.art}): npm run build && npm run shots -- --setup`);

  const haenge = async (): Promise<Cdp> => {
    const c = await attachTo("workspace", port, REPO_NAME);
    erwarte(c, `Kein Obsidian-Fenster mit dem Vault "${REPO_NAME}" auf Port ${port}.`);
    await requireVisible(c);
    console.log(`Instanz: ${(await bereiteInstanzVor(c, { pluginIds: [PLUGIN_ID], nurVault: REPO_NAME, sprache: "en" })).hinweis}`);
    return c;
  };
  let cdp = await haenge();
  let entladen = (): void => undefined;
  let reicher: { url: string; close: () => void } | null = null;
  let fehler = 0;
  let mobil = false;
  try {
    erwarte(await cdp.evaluate<string>("return app.vault.adapter.basePath;") === vaultDir(), `Die Instanz auf Port ${port} hat nicht den Staging-Vault geöffnet`);
    // Der Messlauf schreibt keine Bilder; er darf auch mit unsauberem Baum laufen.
    const herkunft = messen.length > 0 ? null : await herkunftAus(cdp, cwd(), PLUGIN_ID);
    entladen = modellBereit(modell);
    reicher = await durchreicher();
    endpunkt = reicher.url;
    const daten = existsSync(pluginDatei("data.json")) ? readFileSync(pluginDatei("data.json")) : null;
    const konfig = await cdp.evaluate<unknown[]>(`return ${JSON.stringify(KONFIG)}.map((k) => app.vault.getConfig(k) ?? null);`);
    const bereit = async (): Promise<void> => {
      await cdp.evaluate(`for (const [k, v] of [["showRibbon", false], ["readableLineLength", false], ["showInlineTitle", true]]) app.vault.setConfig(k, v); return true;`);
      await dunkelBereit(cdp, { zoom: 1 });
    };
    try {
      await bereit();
      await szene(cdp, `${LISTING}/notes`);
      for (const name of dran) {
        try {
          if (name in MESSUNGEN) await messung(cdp, name);
          else if (name === SEQUENZ.name) console.log(`  ✓ ${await sequenz(cdp, herkunft as Herkunft)}`);
          else {
            const motiv = MOTIVE.find((m) => m.name === name) as Motiv<Cdp>;
            if (motiv.mobil && !mobil) {
              mobil = true;
              cdp = await mobilEin(cdp, haenge, { dichte: DICHTE, breite: TELEFON.width, hoehe: TELEFON.height });
              await bereit();
            }
            console.log(`  ✓ ${await nimmMotiv(cdp, motiv, { outDir: OUT_DIR, dichte: DICHTE, herkunft: herkunft as Herkunft })}`);
          }
        } catch (e) {
          fehler++;
          console.log(`  ✗ ${name}: ${(e as Error).message}`);
          if (env.LISTING_DIAGNOSE) await capture(cdp).then((b) => writeFileSync(join(env.LISTING_DIAGNOSE as string, `${name}.png`), b)).catch(() => undefined);
          if (e instanceof ErkennungsFehler) break; // Die übrigen Motive läsen mit demselben Fehler.
        }
      }
    } finally {
      // Der Vault steht danach wieder so da wie nach `shots --setup`.
      await dialogeZu(cdp).catch(() => undefined);
      await cdp.evaluate(`${P}.stopRun(); await app.plugins.disablePlugin(${JSON.stringify(PLUGIN_ID)}); return true;`);
      await szene(cdp, FIXTURE).catch((e: Error) => { fehler++; console.log(`  ✗ Fixture steht nicht wieder: ${e.message}`); });
      if (daten) writeFileSync(pluginDatei("data.json"), daten);
      else rmSync(pluginDatei("data.json"), { force: true });
      await cdp.evaluate(`
        const werte = ${JSON.stringify(konfig)};
        ${JSON.stringify(KONFIG)}.forEach((k, i) => app.vault.setConfig(k, werte[i] ?? undefined));
        app.updateTheme();
        await app.plugins.enablePlugin(${JSON.stringify(PLUGIN_ID)});
        return true;
      `);
      if (mobil) await mobilAus(cdp);
    }
  } finally {
    if (Object.keys(protokoll).length > 0) {
      mkdirSync(join(cwd(), OUT_DIR), { recursive: true });
      writeFileSync(join(cwd(), OUT_DIR, "modell.json"), `${JSON.stringify(protokoll, null, 2)}\n`);
    }
    reicher?.close();
    entladen();
    cdp.close();
  }
  if (fehler > 0) throw new Error(`${fehler} Motiv(e) offen`);
  if (messen.length === 0) console.log("\nJetzt die Bilder ANSEHEN.");
}

main().then(() => exit(0), (e: Error) => { console.error(e.message); exit(1); });
