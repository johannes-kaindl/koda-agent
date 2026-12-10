// vendored from obsidian-kit@0.145.0, src/apps/koda-agent/index.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/** Koda als App im Kit (Welle 42): die Chat-Sidebar, die Notizen sucht, liest und schreibt (mit Rückfrage vor jeder Änderung) und mit einem OpenAI-kompatiblen Modell des Nutzers spricht, samt Werkzeugen, Arbeitskontext,
 *  Fähigkeiten und Arbeiten, Bases-Übernahme, Chat-Verlauf, Einstellungs-Tab und Obsidian-CLI. Das Plugin trägt nur noch Manifest, `main.ts` (`extends Plugin`, ruft `mountKoda`), `styles.css` (Kopie von `KODA_AGENT_CSS` aus `./css`,
 *  nicht aus diesem Index), Doku, den GUI-Smoke und den Messrahmen; vendort wird `src/apps/koda-agent/` über `tools/kit-sync` nach `src/vendor/kit-app/koda-agent/`. Kein Export über das Haupt-Barrel.
 *
 *  Die Naht für Treiber bleibt, wie sie am Plugin war: alle Felder und Methoden der App stehen unter denselben Namen am Plugin-Objekt ({@link SEAM}). */
import type { Plugin } from "obsidian";
import { KodaApp } from "./obsidian/app";

export { KODA_AGENT_STRINGS_EN, KODA_AGENT_STRINGS_DE } from "./strings";
export { KodaApp } from "./obsidian/app";

/** Die Namen, unter denen die App am Plugin-Objekt sichtbar bleibt. Bis zum Umzug standen sie als Felder und Methoden an der Plugin-Klasse (auch `private`, zur Laufzeit sichtbar); der GUI-Smoke,
 *  `gui:ask`, die README-Aufnahme und die Messtreiber rufen sie dort. `settingTab` fehlt mit Absicht: Obsidian 1.15.1 setzt den Namen in `addSettingTab` selbst.
 *  Wer hier eine Attrappe setzt, schreibt danach das gemerkte Original zurück: `delete plugin.<name>` entfernt nur die Durchreiche, die Attrappe bliebe in der App stehen. */
export const SEAM = [
  "settings", "chatLog", "busy", "liveText", "liveReasoning", "draft", "lastNotice", "skillNotice", "lastSystemPrompt", "session", "arbeiten", "arbeitParseInvalid", "skillsCache", "notizenMissing",
  "baseHints", "pendingBase", "arbeitBaseLeaf", "currentArbeit", "effectiveContextNow", "contextBase", "contextMode", "vaultAvailable", "needsVaultRag", "setContextMode", "contextOff",
  "contextManual", "contextBases", "adoptContextBase", "removeContextBase", "contextQuery", "setContextQuery", "semanticHits", "setContextAutoK", "addContextPaths", "removeContextPath",
  "addContextActive", "addContextNote", "addContextFolder", "toggleContextItem", "hasContextChoices", "resetContextSelection", "contextViewModel", "setContextLinkDepth", "sectionStorage",
  "currentContext", "askWithSelection", "isArbeitFile", "onKodaFolderChanges", "syncAll", "refreshArbeiten", "chooseArbeit", "openArbeitBase", "setSkillMode", "setToolOn", "setProviderOn",
  "setSkillDefault", "resetOverlay", "arbeitHints", "providerTools", "abilitiesViewModel", "skillNames", "saveInput", "findArbeitFile", "adoptArbeit", "saveArbeit", "saveArbeitAs", "arbeitExists",
  "projectionRules", "abort", "labMismatchWarned", "transport", "anthropicState", "anthropic", "endpointSource", "resolver", "modelBarLlm", "modelBar", "thinkingBinding", "hydrated", "probe",
  "probeModels", "contextChecked", "checkContextWindow", "probeContext", "probeContextInfo", "store", "archiveStore", "archiveLang", "convo", "applyLanguage", "promptLang", "ensureDir",
  "saveSettings", "modelBarKey", "runInView", "isMobileDevice", "activateView", "contextUsage", "currentToolDefs", "currentToolSet", "sentModel", "sentBackend", "noEndpointText", "imageMode",
  "currentToolNames", "buildTools", "previewSystemPrompt", "views", "stopRun", "chatArchive", "archiveOn", "syncChatArchive", "persistConvo", "archiveThenNew", "openPastChats", "loadArchived",
  "reportSkippedEntries", "newChat", "labFeature", "reportToLab", "rewindChat", "lastQuestion", "ask", "replayLiveStream", "recordFailure", "ensureParents", "readMemory", "readSkills",
  "skillStatusText", "steeringNotes", "reviseInChat", "openRuns",
] as const;

/** Legt je Name aus {@link SEAM} eine Durchreiche ans Plugin-Objekt: Lesen liefert das Feld der App (eine Methode an die App gebunden), Schreiben setzt es dort. */
function exposeSeam(plugin: Plugin, app: KodaApp): void {
  const target = app as unknown as Record<string, unknown>;
  const props: PropertyDescriptorMap = {};
  for (const name of SEAM) {
    props[name] = {
      get: (): unknown => {
        const value = target[name];
        return typeof value === "function" ? (value as (...args: unknown[]) => unknown).bind(app) : value;
      },
      set: (value: unknown): void => { target[name] = value; },
      configurable: true,
    };
  }
  Object.defineProperties(plugin, props);
}

/** Baut die App und legt die Naht ans Plugin; geladen ist damit noch nichts. */
export function attachKoda(plugin: Plugin): KodaApp {
  const app = new KodaApp(plugin);
  exposeSeam(plugin, app);
  return app;
}

/** Aufrufort: `onload`. Rückgabe ist die App (Zustand) für den Verdrahtungstest. */
export async function mountKoda(plugin: Plugin): Promise<KodaApp> {
  const app = attachKoda(plugin);
  await app.onload();
  return app;
}
