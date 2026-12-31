// vendored from obsidian-kit@0.176.0, src/apps/koda-agent/core/settings-types.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import { AGENT_LIBRARY_DEFAULT_FOLDER } from "../../../kit/agent-library";
import {
  validateSettings,
  clampIntField,
  oneOf,
  isPlainObject,
  type FieldCheck,
  type SettingsSchema,
} from "../../../kit/settings_schema";
import type { EndpointConfig } from "../../../kit/endpoint_config";
import type { EndpointChoice } from "../../../kit/endpoint-source";
import { loadLlmSettings } from "../../../kit/llm-settings";
import { THINKING_LEVELS, type ThinkingLevel } from "../../../kit/sampling-profiles";
import { CONTEXT_MODES, type ContextMode } from "./context/types";

/** Obergrenze für `maxRounds` — einzige Quelle, gegen die sowohl `validateKodaSettings`
 *  klemmt als auch der Settings-Slider (`src/obsidian/settings.ts`) seine Limits setzt.
 *
 *  Die Zahl begrenzt die Bedienbarkeit des Sliders, nicht die Sicherheit: das Runden-Limit
 *  existiert gegen die Endlosschleife, und dagegen ist 50 so wirksam wie 16. Bis 0.3.0 stand
 *  hier 16 — ein Wert, der mit dem Settings-Tab entstand und nie inhaltlich begründet wurde;
 *  er kappte von Hand gesetzte Wünsche (25) beim Laden still weg. Wer ihn erneut verschiebt,
 *  wiegt Slider-Ergonomie gegen Laufzeit ab, nicht Risiko. */
export const MAX_ROUNDS_LIMIT = 50;

/** Spanne für `timeoutSec` — der Idle-Timeout des Chat-Clients (Stille seit dem letzten
 *  Byte, NICHT Gesamtdauer der Antwort; siehe `KodaChatClient`). Untergrenze so hoch,
 *  dass ein JIT-ladendes lokales Modell vor dem ersten Token nicht abgeschnitten wird. */
export const TIMEOUT_SEC_MIN = 30;
export const TIMEOUT_SEC_MAX = 900;

/** Spanne für `skillBudgetChars` — wie viele Zeichen Skill-Body höchstens in den
 *  System-Prompt wandern. Bewusst eine Einstellung und keine Konstante: die Grenze soll
 *  sichtbar sein, weil sie stillschweigend Verhalten weglässt.
 *
 *  Das Budget wird SUMMIERT über alle geladenen Skills verbraucht (`selectSkills`), nicht
 *  je Skill — eine gewachsene Sammlung sprengt die alte Obergrenze 20000 deshalb schnell,
 *  und zwar lautlos: wer nicht mehr hineinpasst, steht nur noch mit seiner `description`
 *  im Prompt. Die Obergrenze bemisst sich am Kontextfenster des Endpunkts; 100000 Zeichen
 *  sind grob 25000–29000 Token und damit auch bei einem 128K-Fenster noch vertretbar.
 *  Der Step wächst mit: 500er-Schritte über diese Spanne wären 200 Slider-Rasten. */
export const SKILL_BUDGET_MIN = 1000;
export const SKILL_BUDGET_MAX = 100000;
export const SKILL_BUDGET_STEP = 1000;

/** Spanne für `listNotesMaxRows` — wie viele Zeilen `list_notes` höchstens ausgibt.
 *  Wie `skillBudgetChars` bewusst eine Einstellung und keine Konstante: die Grenze lässt
 *  stillschweigend Verhalten weg (hier: Notizen), und solche Grenzen gehören sichtbar.
 *  Der Default 150 sind bei 40–120 Zeichen je Zeile grob 1.500–4.500 Token. Über der
 *  Grenze verschwindet nichts heimlich — die Kappung meldet sich in Zeile 1 der Antwort. */
export const LIST_ROWS_MIN = 20;
export const LIST_ROWS_MAX = 1000;
export const LIST_ROWS_STEP = 10;

/** Spannen fuer „Kontext & Verdichtung“ (Spec 2026-08-18-koda-compaction-design.md).
 *  Alle vier sind Einstellungen und keine Konstanten, weil sie beobachtbares Verhalten
 *  steuern: das Fenster ist die Bezugsgroesse, die Schwelle sagt WANN verdichtet wird, K
 *  entscheidet, ob Koda seinen Arbeitsplan noch woertlich hat, die Zusammenfassungslaenge,
 *  wie viel er „erinnert“. Das Fenster ist ein Zahlenfeld, kein Slider — 2048 bis eine
 *  Million in Rasten waere unbedienbar. */
export const CONTEXT_WINDOW_MIN = 2048;
export const CONTEXT_WINDOW_MAX = 1_000_000;
export const COMPACT_AT_MIN = 40;
export const COMPACT_AT_MAX = 95;
export const COMPACT_AT_STEP = 5;
export const KEEP_TOOLS_MIN = 0;
export const KEEP_TOOLS_MAX = 20;
export const SUMMARY_PCT_MIN = 3;
export const SUMMARY_PCT_MAX = 30;

/** Spannen fuer den Arbeitskontext (Spec E8). Alle vier sind Einstellungen: jeder Wert, der
 *  Kodas Arbeit beeinflusst, ist aenderbar (Johannes, 2026-09-02) — die Kappungen melden
 *  sich trotzdem im Block, Einstellbarkeit und Meldung schliessen sich nicht aus. */
export const CONTEXT_SELECTION_MIN = 100;
export const CONTEXT_SELECTION_MAX = 5000;
export const CONTEXT_SELECTION_STEP = 100;
export const CONTEXT_TABS_MIN = 1;
export const CONTEXT_TABS_MAX = 100;
export const CONTEXT_FRONTMATTER_MIN = 0;
export const CONTEXT_FRONTMATTER_MAX = 2000;
export const CONTEXT_FRONTMATTER_STEP = 50;

/** Spanne fuer `contextBudgetChars` — wie viele Zeichen Notiz-INHALT hoechstens in einen
 *  Kontextblock wandern (Modi Notiz, Alle Tabs, Manuell). Zeiger-Blöcke des Modus
 *  Arbeitsplatz zaehlen nicht mit: sie sind wenige Zeilen und kosten kein Fenster.
 *  Wie `skillBudgetChars` bewusst eine Einstellung: die Grenze laesst Inhalt weg, und
 *  solche Grenzen gehoeren sichtbar. 20000 Zeichen sind grob 5000 Token. */
export const CONTEXT_BUDGET_MIN = 2000;
export const CONTEXT_BUDGET_MAX = 200000;
export const CONTEXT_BUDGET_STEP = 1000;

/** Spanne fuer `contextLinkDepth` — wie viele Ebenen ausgehender Links und Backlinks der
 *  Modus „Notiz" einsammelt. Obergrenze 3, weil die Nachbarschaft je Ebene multiplikativ
 *  waechst: schon Ebene 2 kann in einem gepflegten Vault dreistellig werden, und das Budget
 *  verteilt sich dann auf lauter Schnipsel. */
export const CONTEXT_LINK_DEPTH_MIN = 1;
export const CONTEXT_LINK_DEPTH_MAX = 3;

/** Spanne fuer `contextAutoK` — wie viele Notizen vault-rag im Modus Vault (Treffer zur
 *  Frage) und im Modus Notiz (semantische Nachbarn) beisteuert. 0 schaltet beides ab;
 *  eine eigene Schalter-Einstellung daneben waere ein zweiter Weg zum selben Zustand
 *  (Spec E8, Etappe-3-Zuschnitt Punkt 4). */
export const CONTEXT_AUTO_K_MIN = 0;
export const CONTEXT_AUTO_K_MAX = 20;

/** Spanne fuer `imageMaxKb` — groesser als diese Dateigroesse liest `read_image` ein Bild nicht
 *  als Bild (Base64 blaeht um ein Drittel auf, und ein lokaler Server bricht bei zu grossen
 *  Anfragen ab). Eine Einstellung statt einer Konstante: die Grenze laesst Verhalten weg, und
 *  ein Scan ist schnell 5 MB gross. */
export const IMAGE_MAX_KB_MIN = 256;
export const IMAGE_MAX_KB_MAX = 20480;
export const IMAGE_MAX_KB_STEP = 256;

export interface KodaSettings {
  endpoints: EndpointConfig[];
  /** Endpunkte vom LLM Endpoint Manager statt aus der lokalen Liste. Opt-in: aus heisst wie bisher,
   *  auch wenn der Manager installiert ist. Ohne installierten Manager gilt die lokale Liste. */
  useEndpointManager: boolean;
  /** Wahl am Manager (Endpunkt und Modell); ohne Manager ohne Wirkung. */
  choice: EndpointChoice;
  suppressThinking: boolean;
  /** Die Denkstufe, die der Nutzer in der Modellzeile gewaehlt hat, solange das Denken an ist (`suppressThinking: false`): `low` bis `max`. `null`: keine eigene Wahl, es gilt wie bisher der
   *  Modellstandard (HTTP sendet nichts, Claude `medium`). „aus“ ist `suppressThinking: true`, nie ein Wert hier; die Stufe bleibt beim Ausschalten stehen und kommt beim Einschalten zurueck. */
  thinkingLevel: ThinkingLevel | null;
  /** Wahl der Denkstufe für ein einzelnes Modell (Schlüssel: gesendeter Modellname); geschrieben nur, wenn dessen Profil selbst eine Stufe festlegt (`core/chat/profile-thinking`). */
  thinkingByModel: Record<string, ThinkingLevel>;
  kodaFolder: string;
  /** Gemeinsamer Ordner für Rollen, Skills und Gedächtnis (Kit `agent-library`). */
  libraryFolder: string;
  /** Rolle, die ohne Wahl im Gespräch oder in der Arbeit gilt; leer = keine. */
  role: string;
  maxRounds: number;
  timeoutSec: number;
  skillBudgetChars: number;
  /** Ein per `load_skill` geholter Skill-Text, der inzwischen im System-Prompt steht (oder abgeschaltet ist), geht im
   *  Verlauf ans Modell als Hinweis statt als zweiter Text (Spec Faehigkeiten § 7). Aus: wie bisher. */
  skillHintInHistory: boolean;
  /** Das Denken einer Antwort mit dem Gespraech speichern (aufklappbarer Block nach der Antwort). Aus: es verschwindet mit dem Antwortende. */
  saveThinking: boolean;
  listNotesMaxRows: number;
  imageMaxKb: number;
  textFallback: boolean;
  /** Seitenleiste beim Start öffnen (Kit-Zeile `openSidebarOnStartup`; bis 0.44 `openOnStartup`, `loadKodaSettings` übernimmt den alten Wert). */
  openSidebarOnStartup: boolean;
  /** Linkschutz der Antworten (Kit `domGuard`, Default aus): `obsidian://`-Links behalten ihr Ziel, Bilder aus dem Vault werden gezeigt. */
  allowObsidianLinks: boolean;
  allowLocalImages: boolean;
  /** Verlauf vergangener Chats (Kit `chat-archive`): Ordner im Vault (leer = `<Plugin-Name>/Chats`) und Aufbewahrung (0 bis 500, 0 = kein Verlauf: ein Gespräch, das Neu verwirft, ist danach weg). Vorgabe 50. */
  chatFolder: string;
  chatKeep: number;
  /** „Änderungen prüfen“ (Kit `change-review`): beim Ersetzen vor dem Schreiben im Dialog (Vorgabe) oder als Marken in der Notiz. Der Stand davor wird in beiden Stellungen gesichert. */
  changeReview: "before-write" | "in-note";
  /** Eingabe des Chats (Kit `chat-input-settings`): unten oder oben; „Enter sendet“ an: Enter sendet, Shift+Enter neue Zeile, aus: umgekehrt. */
  chatInputPosition: "bottom" | "top";
  /** Aufbau der Einstellungsseite (`jump` | `pages` | `single`). */
  settingsLayout: string;
  enterSends: boolean;
  contextWindowTokens: number;
  compactAtPercent: number;
  keepToolResults: number;
  summarizeEnabled: boolean;
  summaryPercent: number;
  /** Modus beim Laden des Plugins; der Chat ueberstimmt ihn je Nachricht (Spec E1). Erlaubt
   *  sind alle fuenf Modi, auch die noch nicht gebauten — ein Default fuer eine spaetere
   *  Etappe soll nicht beim Laden verworfen werden. Angeboten wird er erst, wenn er geht. */
  contextModeDefault: ContextMode;
  contextSelectionChars: number;
  contextTabsMax: number;
  contextFrontmatterChars: number;
  contextBudgetChars: number;
  contextLinkDepth: number;
  contextAutoK: number;
  /** Bleiben Abwahl und manuelle Zusaetze ueber die Nachricht hinaus stehen? Default `true`:
   *  der weniger ueberraschende Zustand — was abgewuehlt ist, bleibt abgewuehlt, bis „Auswahl
   *  zuruecksetzen" oder ein neues Gespraech. vault-rag lebt das Gegenteil, weil dort die
   *  Kandidaten je Frage neu kommen; hier sind sie stabil (Spec § E6). */
  contextKeepChoices: boolean;
  /** Auf/Zu-Zustand der Abschnitte im Kontext-Tab. Kein Bedienelement in den Einstellungen,
   *  nur Persistenz — der Nutzer klappt im Panel. */
  contextSections: Record<string, boolean>;
  /** Ersetzt den ausgelieferten Regelblock. "" heisst Auslieferungsstand — der Default wird
   *  NIE in die data.json kopiert, sonst friere er beim ersten Oeffnen des Feldes ein und
   *  jede spaetere Verbesserung erreichte genau die Nutzer nicht mehr, die hineingesehen
   *  haben (Spec E2). */
  systemPromptOverride: string;
  /** Werkzeuge, die dem Modell nicht angeboten werden. */
  toolsDisabled: string[];
  /** Eigene Beschreibung je Werkzeug; fehlend oder leer heisst Auslieferungsstand. */
  toolDescriptions: Record<string, string>;
  /** Koda schreibt und verschiebt im ganzen Vault ohne Rückfrage (nie Löschen, nie Kodas Steuerdateien). */
  writeGrantVault: boolean;
  /** Dasselbe je Ordner samt Unterordnern. */
  writeGrantFolders: string[];
  /** Ordner, deren Notizen nur an Endpunkte auf diesem Gerät oder im eigenen Netz gehen. */
  localOnlyFolders: string[];
}

export const DEFAULT_SETTINGS: KodaSettings = {
  endpoints: [{ url: "http://127.0.0.1:1234" }],
  useEndpointManager: false,
  choice: {},
  suppressThinking: true,
  thinkingLevel: null,
  thinkingByModel: {},
  kodaFolder: "Koda",
  libraryFolder: AGENT_LIBRARY_DEFAULT_FOLDER,
  role: "",
  maxRounds: 8,
  timeoutSec: 300,
  skillBudgetChars: 6000,
  skillHintInHistory: true,
  saveThinking: true,
  listNotesMaxRows: 150,
  imageMaxKb: 4096,
  textFallback: false, // aus: die gemessenen Modelle rufen Werkzeuge nativ auf (koda-agent `docs/internal/measurements.md`)
  openSidebarOnStartup: false,
  allowObsidianLinks: false,
  allowLocalImages: false,
  chatFolder: "",
  chatKeep: 50,
  changeReview: "before-write",
  chatInputPosition: "bottom",
  enterSends: true,
  settingsLayout: "jump",
  contextWindowTokens: 8192,
  compactAtPercent: 75,
  keepToolResults: 3,
  summarizeEnabled: true,
  summaryPercent: 10,
  contextModeDefault: "workspace",
  contextSelectionChars: 600,
  contextTabsMax: 12,
  contextFrontmatterChars: 300,
  contextBudgetChars: 20000,
  contextLinkDepth: 1,
  contextAutoK: 5,
  contextKeepChoices: true,
  contextSections: {},
  systemPromptOverride: "",
  toolsDisabled: [],
  toolDescriptions: {},
  writeGrantVault: false,
  writeGrantFolders: [],
  localOnlyFolders: [],
};

/** Liste von Strings — Nicht-Strings fliegen raus, die Schluesselmenge bleibt offen.
 *  Die geschlossene Welt von `validateSettings` gilt auf FELD-Ebene und endet hier
 *  bewusst: `related_notes` existiert nur, solange vault-rag laeuft, und ein Filter gegen
 *  die bekannte Werkzeugmenge loeschte die Anpassung genau dann, wenn es aus ist (Spec E4). */
const stringArray: FieldCheck<string[]> = (raw, fallback) =>
  Array.isArray(raw) ? raw.filter((v): v is string => typeof v === "string") : fallback;

/** Record von Strings — dieselbe bewusste Ausnahme wie `stringArray`. */
const stringRecord: FieldCheck<Record<string, string>> = (raw, fallback) => {
  if (!isPlainObject(raw)) return fallback;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) if (typeof v === "string") out[k] = v;
  return out;
};

/** Record von Booleans — dieselbe bewusste Ausnahme wie `stringRecord`: unbekannte Werttypen
 *  kosten den EINTRAG, nicht das ganze Feld. Ein einzelner kaputter Abschnitts-Zustand soll
 *  nicht alle anderen zuruecksetzen. */
const boolRecord: FieldCheck<Record<string, boolean>> = (raw, fallback) => {
  if (!isPlainObject(raw)) return fallback;
  const out: Record<string, boolean> = {};
  for (const [k, v] of Object.entries(raw)) if (typeof v === "boolean") out[k] = v;
  return out;
};

/** Feldpruefer fuer die Felder, bei denen die generische Bauform-Pruefung des Kits nicht
 *  reicht. Ein Schema-Eintrag ERSETZT sie fuer sein Feld und bekommt den ROHEN Wert —
 *  genau deshalb kommt `"25"` ueberhaupt bei `clampInt` an. Die uebrigen fuenf Felder
 *  (suppressThinking, kodaFolder, textFallback, openSidebarOnStartup, summarizeEnabled)
 *  brauchen keinen Eintrag: ihre Defaults tragen die Typinformation, die die generische
 *  Pruefung braucht. */
const SCHEMA: SettingsSchema<KodaSettings> = {
  // Endpunkt-Liste und Wahl am Manager liest das Kit (`loadLlmSettings`, eine Form fuer alle LLM-Traeger). Die ganze Liste geht durch die
  // Migration: Alt-Eintraege sind Strings und werden umgeschrieben, nicht gefiltert. Was dabei faellt, meldet `loadKodaSettings`.
  endpoints: (raw, fallback) => loadLlmSettings({ endpoints: raw }, {}, { defaultEndpoints: fallback }).llm.endpoints,
  choice: (raw) => loadLlmSettings({ choice: raw }).llm.choice,
  // `off` ist `suppressThinking`, kein Wert dieses Feldes; alles Unbekannte ist „keine eigene Wahl“, nie ein Wert, der an den Draht ginge.
  thinkingLevel: (raw, fallback) => (typeof raw === "string" && raw !== "off" && (THINKING_LEVELS as readonly string[]).includes(raw) ? (raw as ThinkingLevel) : fallback),
  thinkingByModel: (raw, fallback) => (typeof raw === "object" && raw !== null && !Array.isArray(raw)
    ? Object.fromEntries(Object.entries(raw).filter((e): e is [string, ThinkingLevel] => (THINKING_LEVELS as readonly unknown[]).includes(e[1]))) : fallback),
  maxRounds: clampIntField(1, MAX_ROUNDS_LIMIT),
  timeoutSec: clampIntField(TIMEOUT_SEC_MIN, TIMEOUT_SEC_MAX),
  skillBudgetChars: clampIntField(SKILL_BUDGET_MIN, SKILL_BUDGET_MAX),
  listNotesMaxRows: clampIntField(LIST_ROWS_MIN, LIST_ROWS_MAX),
  imageMaxKb: clampIntField(IMAGE_MAX_KB_MIN, IMAGE_MAX_KB_MAX),
  // Ohne Enum-Pruefung liesse die generische Pruefung jeden String durch (typeof passt).
  changeReview: oneOf(["before-write", "in-note"]),
  chatInputPosition: oneOf(["bottom", "top"]),
  settingsLayout: oneOf(["jump", "pages", "single"]),
  contextWindowTokens: clampIntField(CONTEXT_WINDOW_MIN, CONTEXT_WINDOW_MAX),
  compactAtPercent: clampIntField(COMPACT_AT_MIN, COMPACT_AT_MAX),
  keepToolResults: clampIntField(KEEP_TOOLS_MIN, KEEP_TOOLS_MAX),
  summaryPercent: clampIntField(SUMMARY_PCT_MIN, SUMMARY_PCT_MAX),
  contextModeDefault: oneOf([...CONTEXT_MODES]),
  contextSelectionChars: clampIntField(CONTEXT_SELECTION_MIN, CONTEXT_SELECTION_MAX),
  contextTabsMax: clampIntField(CONTEXT_TABS_MIN, CONTEXT_TABS_MAX),
  contextFrontmatterChars: clampIntField(CONTEXT_FRONTMATTER_MIN, CONTEXT_FRONTMATTER_MAX),
  contextBudgetChars: clampIntField(CONTEXT_BUDGET_MIN, CONTEXT_BUDGET_MAX),
  contextLinkDepth: clampIntField(CONTEXT_LINK_DEPTH_MIN, CONTEXT_LINK_DEPTH_MAX),
  contextAutoK: clampIntField(CONTEXT_AUTO_K_MIN, CONTEXT_AUTO_K_MAX),
  // Die Grenze des Kits (`MAX_KEEP_CHATS`) steht in einem Modul mit Obsidian-Import-Nachbarn nicht im Kern; 500 ist dieselbe Zahl. Ein kaputter Wert wird die Vorgabe dieses Plugins (0, aus), nie die 50 des Kits.
  // Fehlt der Wert, gilt der Standard; ein kaputter heißt „aus“, nicht 50.
  chatKeep: (raw, fallback) => (raw === undefined ? fallback : clampIntField(0, 500)(raw, 0)),
  contextSections: boolRecord,
  toolsDisabled: stringArray,
  toolDescriptions: stringRecord,
  writeGrantFolders: stringArray,
  localOnlyFolders: stringArray,
};

/** Gueltiger Settings-Stand aus einer ungepruften `data.json`. Geschlossene Welt: das
 *  Ergebnis hat GENAU die Schluessel von `DEFAULT_SETTINGS`, jedes Feld ist ein geprueft
 *  uebernommener Wert oder der Default. Unbekannte Alt-Keys ueberleben das nicht — das
 *  ist gewollt (siehe `vendor/kit/settings_schema.ts`). */
export function validateKodaSettings(raw: unknown): KodaSettings {
  return validateSettings(DEFAULT_SETTINGS, raw, SCHEMA);
}
