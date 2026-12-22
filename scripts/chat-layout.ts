/**
 * Layout-Messung des Chats (Welle 29, Chat-Zeile mit obsidian-kit 0.74.0; seit Welle 47 auf dem Dach-Baustein): Mobil-Emulation 390 × 844 mit und ohne die Höhe einer iOS-Tastatur (336 pt) und der Desktop
 * (1280 × 800), Standardtheme hell und dunkel, Bild und Maße je Zustand. Misst, was ein DOM-Smoke nicht sieht: Höhe des Antwortbereichs in Zeilen, Abstand der
 * Knopfreihe zum unteren Rand, Tippflächen (Neu, Verlauf, Neu laden, Senden), Überdeckung der Teile des Composers, Reihenfolge von oben nach unten.
 * Der Treiber startet und beendet seine Zweitinstanz selbst (nur die eigene PID). Vorlage: `settings-assistant/scripts/chat-layout.ts`.
 *
 * ```bash
 * npm run build && npm run smoke:gui -- --setup            # baut den Staging-Vault (und kopiert den Build hinein)
 * lsof -nP -iTCP:<PORT> -sTCP:LISTEN
 * python3 ~/.claude/hooks/obsidian-cdp-lock.py acquire --label koda-agent --intent "chat-layout <tag>" --exclusive focus --port <PORT> --ttl 600
 * npm run chat-layout -- --port <PORT> --tag nachher [--out /tmp/koda-w29] [--plugin-dir <ordner mit main.js, styles.css, manifest.json>] [--keep 5]
 * python3 ~/.claude/hooks/obsidian-cdp-lock.py release --port <PORT>
 * ```
 *
 * `--plugin-dir` legt einen anderen Build (etwa den alten für „vorher“) in den Staging-Vault; ohne die Angabe bleibt, was `--setup` hineingelegt hat.
 * `--keep` setzt die Aufbewahrung des Verlaufs (Vorgabe 5, damit der Verlauf-Knopf im Bild steht; 0 zeigt die Vorgabe der Auslieferung).
 *
 * Grenze: die Emulation verkleinert den Viewport um die Tastaturhöhe; sie ersetzt weder das Verhalten von WKWebView noch die Schublade von Obsidian Mobile am Gerät.
 */
import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { argv, exit } from "node:process";

import { Cdp, attachTo, bereiteInstanzVor, requireVisible } from "../../../tools/obsidian-cdp/cdp.js";
import { zweitinstanzStartargumente } from "../../../tools/obsidian-cdp/instanz.js";
import { THEMEN, kurz, messeChatLayout, messeZustaende, mobilAus, mobilEin, type ChatLayoutSpec, type ChatMessung } from "../../../tools/obsidian-cdp/chat-layout.js";
import { startLlmStub } from "../../../tools/obsidian-cdp/llm-stub.js";
import { capture } from "../../../tools/obsidian-cdp/shot.js";
import { stagingVaultDir } from "../../../tools/obsidian-cdp/vault.js";
import { beendeZweitinstanzMitHome, starteZweitinstanzMitHome, type ZweitinstanzMitHome } from "../../../tools/obsidian-cdp/zweitinstanz.js";

const REPO_NAME = "koda-agent";
const PLUGIN_ID = "koda-agent";
const PROFILE = "/tmp/obs-test-koda-agent";
const FAKE_MODEL = "qwen3-8b";

const q = (s: string): string => JSON.stringify(s);
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const flag = (name: string): string | undefined => { const i = argv.indexOf(name); return i === -1 ? undefined : argv[i + 1]; };

const ANTWORT = [
  "Eine Liste der offenen Aufgaben, kurz zusammengefasst:",
  "",
  "1. Die Rechnung an das Amt prüfen und freigeben.",
  "2. Den Termin beim Zahnarzt verschieben.",
  "3. Die Notizen zum Projekt in einen Absatz bringen.",
  "",
  "Soll ich daraus eine Notiz anlegen?",
].join("\n");

/** Start und Ende der Zweitinstanz aus der Brücke (Welle 35, TREIBER-HOME): fremdes `HOME` mit Link auf den Schlüsselbund, die CLI der Haupt-App bleibt heil. */
type Instanz = ZweitinstanzMitHome;
function startInstanz(vaultDir: string, port: number): Instanz {
  return starteZweitinstanzMitHome({
    port,
    profilBasis: PROFILE,
    frisch: true,
    vaultName: REPO_NAME,
    vaultPfad: vaultDir,
    startargumente: (profil) => zweitinstanzStartargumente({ profil, port, sprache: "en" }),
  });
}
async function stopInstanz(inst: Instanz): Promise<void> {
  await beendeZweitinstanzMitHome(inst);
}
async function warteAufFenster(port: number, timeoutMs: number): Promise<Cdp> {
  const bis = Date.now() + timeoutMs;
  let letzter = "";
  while (Date.now() < bis) {
    try { const cdp = await attachTo("workspace", port, REPO_NAME); if (cdp) return cdp; } catch (e) { letzter = (e as Error).message; }
    await sleep(1000);
  }
  throw new Error(`Kein Obsidian-Fenster fuer Vault "${REPO_NAME}" auf Port ${port}. ${letzter}`);
}

async function bereiteVor(cdp: Cdp): Promise<void> {
  const vor = await bereiteInstanzVor(cdp, { pluginIds: [PLUGIN_ID], nurVault: REPO_NAME, sprache: "en" });
  const lang = await cdp.evaluate<string>(`return String(window.moment ? window.moment.locale() : "?");`);
  console.log(`Plugin: ${vor.hinweis}; Sprache ${lang}`);
  if (!vor.hinweis.includes(`${PLUGIN_ID}:geladen`) || vor.hinweis.includes("FEHLT")) throw new Error(`Plugin nicht geladen — ${vor.hinweis}`);
}

async function setzeEinstellungen(cdp: Cdp, url: string, keep: number): Promise<void> {
  await cdp.evaluate(`
    const p = app.plugins.plugins[${q(PLUGIN_ID)}];
    p.settings.endpoints = [{ url: ${q(url)}, model: ${q(FAKE_MODEL)} }];
    p.settings.chatKeep = ${keep};
    await p.saveSettings();
    return true;`);
}

// --- Messung -------------------------------------------------------------------------------------
// Schleife, Emulation und Maße kommen aus dem Dach-Baustein (`tools/obsidian-cdp/chat-layout.ts`); hier stehen nur Kodas Selektoren. `chat` zeigt ins Leere: Koda hat kein
// Kit-Chat-Fenster, die Wurzel ist `wurzel`.
const SPEC: ChatLayoutSpec = {
  wurzel: ".koda-root",
  kit: {
    chat: ".koda-kein-kit-chat", verlauf: ".koda-log", eingabe: ".koda-input", knopfreihe: ".koda-buttons-start", neu: ".koda-new",
    verlaufKnopf: ".koda-archive", senden: ".koda-send", zustandszeile: ".koda-status",
  },
  teile: { kopfzeile: ".koda-header", composer: ".koda-input-bar", modus: ".koda-mode", stopp: ".koda-stop" },
  antwortKoerper: ".koda-msg",
  ohneUeberdeckung: ["chat", "verlauf", "knopfreihe", "composer"],
};

// Beim Tippen am Telefon sollen Modellzeile und Hub-Tabs weichen. Einmal mit den Klassen, die die Emulation selbst setzt, einmal zusätzlich mit `is-phone` und `is-mobile` an html und body.
async function messeTippen(cdp: Cdp): Promise<void> {
  for (const erzwungen of [false, true]) {
    const r = await cdp.evaluate<string>(`
      if (${String(erzwungen)}) for (const el of [document.documentElement, document.body]) el.classList.add("is-phone", "is-mobile");
      const input = document.querySelector(".koda-input");
      if (!input) return "keine Eingabe";
      const zeige = (sel) => { const e = document.querySelector(sel); return e ? (e.getClientRects().length > 0 ? "sichtbar" : "aus") : "fehlt"; };
      const stand = () => "Klasse " + Boolean(document.querySelector(".okit-chat-typing")) + " · Modellzeile " + zeige(".koda-input-bar > .okit-model-bar") + " · Hub-Tabs " + zeige(".okit-hub-tabs");
      const klassen = [document.documentElement, document.body].map((el) => el.tagName.toLowerCase() + "[" + [...el.classList].filter((c) => /^is-(phone|mobile|tablet)$/.test(c)).join(" ") + "]").join(" ");
      input.blur(); await new Promise((res) => setTimeout(res, 1500));
      const vorher = stand();
      input.focus(); await new Promise((res) => setTimeout(res, 500));
      const waehrend = stand();
      input.blur(); await new Promise((res) => setTimeout(res, 2200));
      return klassen + " | vorher: " + vorher + " | beim Tippen: " + waehrend + " | danach: " + stand();`);
    console.log(`Tippen (${erzwungen ? "Klassen erzwungen" : "Emulation"}): ${r}`);
  }
}

async function main(): Promise<void> {
  const port = Number(flag("--port"));
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error("--port <1024-65535> ist Pflicht (9222 gehoert der regulaeren Instanz).");
  const tag = flag("--tag") ?? "lauf";
  const out = flag("--out") ?? "/tmp/koda-w30";
  const keep = Number(flag("--keep") ?? "5");
  const pluginDir = flag("--plugin-dir");
  mkdirSync(out, { recursive: true });

  const vaultDir = stagingVaultDir(REPO_NAME);
  if (pluginDir) {
    for (const f of ["main.js", "styles.css", "manifest.json"]) copyFileSync(join(pluginDir, f), join(vaultDir, ".obsidian/plugins", PLUGIN_ID, f));
    console.log(`Build aus ${pluginDir} in den Staging-Vault gelegt`);
  }
  const stub = await startLlmStub({ models: [FAKE_MODEL, "qwen3-14b"], standard: { text: ANTWORT, teile: 2, model: FAKE_MODEL }, port: 0 });
  const inst = startInstanz(vaultDir, port);
  let cdp: Cdp | null = null;
  const messungen: ChatMessung[] = [];
  try {
    cdp = await warteAufFenster(port, 60_000);
    await sleep(2500);
    await bereiteVor(cdp);
    await setzeEinstellungen(cdp, stub.url, keep);
    // Eine Runde im Desktop-Zustand fuehren, damit der Verlauf nicht leer ist (Neu ist sonst gesperrt).
    await cdp.evaluate(`const p = app.plugins.plugins[${q(PLUGIN_ID)}]; if (p.views().length === 0) await p.activateView(); await p.newChat(); return true;`);
    await sleep(800);
    await cdp.evaluate(`const p = app.plugins.plugins[${q(PLUGIN_ID)}]; await p.ask("Welche Aufgaben sind offen?"); return true;`);
    await sleep(1200);

    const oeffneChat = async (c: Cdp): Promise<void> => {
      await c.evaluate(`const p = app.plugins.plugins[${q(PLUGIN_ID)}]; if (p.views().length === 0) await p.activateView(); app.commands.executeCommandById(${q(`${PLUGIN_ID}:tab-chat`)}); return true;`);
    };

    // Desktop 1280 × 800: ein Zustand je Thema.
    await cdp.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    await oeffneChat(cdp);
    for (const [schema, name] of THEMEN) {
      await cdp.evaluate(`app.vault.setConfig("theme", ${q(schema)}); app.updateTheme(); app.workspace.trigger("css-change"); await new Promise((r) => setTimeout(r, 600)); return true;`);
      const m = await messeChatLayout(cdp, SPEC, `${tag}-desktop-${name}`);
      messungen.push(m);
      console.log(kurz(m));
      const pfad = join(out, `${m.zustand}.png`);
      writeFileSync(pfad, await capture(cdp, undefined, 1));
      console.log(`  Bild ${pfad}`);
    }

    // Telefon 390 × 844: ohne Tastatur, alte Emulation, Gerätelage (`MODI` des Bausteins).
    cdp = await mobilEin(cdp, async () => {
      const neu = await attachTo("workspace", port, REPO_NAME);
      if (!neu) throw new Error("nach dem Neuladen kein Fenster");
      await requireVisible(neu);
      await bereiteInstanzVor(neu, { pluginIds: [PLUGIN_ID], nurVault: REPO_NAME, sprache: "en" });
      await setzeEinstellungen(neu, stub.url, keep);
      return neu;
    });
    // Auf dem Handy öffnet Koda als Tab im Hauptbereich (Welle 30): die Ansicht aus der Seitenleiste schließen und neu öffnen, wie ein Nutzer am Gerät.
    await cdp.evaluate(`app.workspace.detachLeavesOfType("koda-agent-view"); await new Promise((r) => setTimeout(r, 400)); return true;`);
    await oeffneChat(cdp);
    await sleep(800);
    if (await cdp.evaluate<boolean>(`return app.plugins.plugins[${q(PLUGIN_ID)}].chatLog.length === 0;`)) {
      await cdp.evaluate(`const p = app.plugins.plugins[${q(PLUGIN_ID)}]; await p.ask("Welche Aufgaben sind offen?"); return true;`);
    }
    await sleep(1500);
    messungen.push(...await messeZustaende(cdp, { spec: SPEC, tag: `${tag}-mobil`, out, bild: (c) => capture(c as Cdp, undefined, 1) }));
    writeFileSync(join(out, `${tag}-messung.json`), JSON.stringify(messungen, null, 2));
    await messeTippen(cdp);
  } finally {
    if (cdp) {
      await mobilAus(cdp);
      cdp.close();
    }
    await stopInstanz(inst);
    await stub.stop();
  }
}

main().catch((err: Error) => {
  console.error(err.message);
  exit(1);
});
