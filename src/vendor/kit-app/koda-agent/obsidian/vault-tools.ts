// vendored from obsidian-kit@0.176.0, src/apps/koda-agent/obsidian/vault-tools.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import { parseYaml } from "obsidian";
import { markedPath } from "../../../kit/marked-path";
import { stringOr } from "../../../kit/read-value";
import type { ToolOutcome, ToolRunner, TracedOutcome } from "../core/agent/types";
import { notSavedText, worthRetry } from "./note-writes";
import { clamp } from "../../../kit/num";
import { HOST_TOOL_NAMES } from "../core/tools/defs";
import { noteForModel } from "../core/context/note-for-model";
import { callProviderTool, outcomeFromProvider, type ProviderConfirmPreview, type ToolProviderApi } from "../../../kit/tool-provider";
import { resolveFolderPath, resolveNotePath, READ_EXTENSIONS } from "../core/tools/path-guard";
import type { FolderGrants } from "../core/tools/folder-grant";
import { wholePrefix } from "../../../kit/text-clip";
import { MEMORY_FILE, writePolicy, type WriteDecision, type WriteMode } from "../core/tools/write-policy";
import { SHARED_SKILLS_SUBFOLDER, libraryBase, libraryEntryName } from "../../../kit/agent-library";
import { movePolicy, planMove } from "../core/tools/move";
import { appendMemoryLine } from "../core/memory/memory";
import { serializeFrontmatter } from "../../../kit/frontmatter";
import { sanitizeSkillName, skillPath } from "../core/skills/path";
import { cleanSkillRef } from "../core/skills/load";
import { parseSkill } from "../core/skills/skill";
import { SKILLS_SUBFOLDER } from "../core/tools/write-policy";
import { isInFolder } from "../../../kit/folder-scope";
import { baseName } from "../../../kit/rel-path";
import { t } from "../../../kit/i18n";
import type { SkillMode } from "../core/abilities/types";
import { formatSearchResult, type TextHit } from "../core/tools/retrieval";
import type { VaultRetrievalReadApi } from "../../../kit/vault-retrieval-source";
import {
  collectFolderNotes, formatListResult, suggestFolders, formatEmptyFolder,
  collectSubfolders, folderExists,
} from "../core/tools/list";
import { validateInput, unsupportedSchemaKeywords } from "../../../kit/validate-input";
import { pickFields } from "../../../kit/note-fields";
import { parseWhere, matchesWhere, describeWhere } from "../../../kit/note-where";
import { collectFolderTree, renderTreeBlock } from "../core/tools/tree";
import { decodeByteTokens } from "../core/tools/decode-byte-tokens";
import { normalizeModelChars } from "../../../kit/llm-answer";
import { splitSelectionAffix } from "../../../kit/editor-span";
import type { ProposalScope } from "../../../kit/critic-proposal";
import { sameNoteText } from "../../../kit/note-edit";
import { editedNoteText, foreignPiece } from "../../../kit-obsidian/foreign-note";
import { zonedDateTime } from "../../../kit/time-text";
import { externalRefs } from "../../../kit/external-refs";
import { RAHMEN_STANDARD, kappeLesen, type RahmenSchalter } from "../core/agent/rahmen";
import { prepareStructured, structuredKind, structuredProblem, type StructuredDeps, type StructuredKind } from "./structured-file";
import type { EditorPort, TextAround, WorkspacePort } from "../core/context/ports";
import { renderWorkspaceReport } from "../core/context/workspace-line";
import { DEFAULT_SETTINGS } from "../core/settings-types";
import { textResult, visionResult, type ImageMode } from "../core/tools/images";
import type { OcrProviderApi } from "../../../kit/ocr-provider";
import type { DescribeProviderApi } from "../../../kit/describe-provider";
import type { ImageGenProviderApi, ImageGenProviderError } from "../../../kit/image-gen-provider";
import { imageGenErrorText } from "../../../kit/provider-error-texts";
import type { CrewFileReport } from "../../../kit-obsidian/crew-file-check";
import { errorMessage } from "../../../kit/error-message";
import { raceAbort } from "../../../kit/race-abort";
import { joinVaultPath, vaultDirname } from "../../../kit/vault-path";

/** Wie ein Überschreiben geschrieben hat, wenn davon abhängt, was danach in der Datei steht: über den offenen Quell-Editor (LF ohne BOM), über den Vault in den Zeilenenden der Datei,
 *  oder gar nicht (`none`: die Datei trug den Text schon). Ohne Angabe steht dort der übergebene Text. */
export type OverwriteRoute = "editor" | "vault" | "none";

export interface VaultPort {
  listMarkdownPaths(): string[];
  /** `.base`- und `.canvas`-Dateien: `read_note` liest sie, `listMarkdownPaths` kennt sie nicht.
   *  Optional, damit ein Port ohne diese Quelle (Tests, Altbestand) weiter gilt. */
  listOtherReadablePaths?(): string[];
  /** Alle Ordner des Vaults, auch die ohne eine einzige Notiz. Aus `listMarkdownPaths` sind
   *  genau diese nicht ableitbar — und ein Ordner, den das Werkzeug nicht sieht, wird vom
   *  Modell als „existiert nicht" berichtet (gemessen 2026-09-25, `_Koda/Brain`). */
  listFolderPaths(): string[];
  read(path: string): Promise<string>;
  /** Der Stand, über den ein Ersetzen schreiben würde: bei einer im Quell-Editor offenen Notiz der Editorstand (auch ungespeichert). Fehlt es, gilt `read`. */
  readCurrent?(path: string): Promise<string>;
  exists(path: string): Promise<boolean>;
  create(path: string, content: string): Promise<void>;
  append(path: string, content: string): Promise<OverwriteRoute | void>;
  /** `expected`: geschrieben wird nur, wenn die Notiz im Zug des Schreibens noch diesen Text trägt (ohne BOM, `\r\n` als `\n`), sonst Wurf. */
  overwrite(path: string, content: string, expected?: string): Promise<OverwriteRoute | void>;
  /** Frontmatter aus Obsidians metadataCache — `null`, wenn die Notiz keins hat oder
   *  nicht im Cache steht. Bewusst synchron und ohne Dateizugriff: `list_notes` fragt
   *  sonst je Aufruf N Dateien an, und ein Werkzeug gegen teure Pruefschritte darf
   *  nicht selbst der teuerste Aufruf sein. */
  frontmatterOf(path: string): Record<string, unknown> | null;
  /** Verschieben ODER Umbenennen — fuer Obsidian dieselbe Operation. Die Implementierung
   *  muss `fileManager.renameFile` nutzen, nicht `vault.rename`: nur erstere zieht die
   *  Wikilinks der verweisenden Notizen nach. Ein Move ohne Nachzug hinterlaesst tote
   *  Links und verletzt die Zero-Broken-Links-Regel des Vaults. */
  move(from: string, to: string): Promise<void>;
  /** In den Papierkorb, nicht `unlink`. Die Implementierung muss `fileManager.trashFile`
   *  nutzen, weil das der Papierkorb-Einstellung des Vaults folgt — damit ist der Vorgang
   *  in der Regel umkehrbar, und genau darauf beruht die Entscheidung, Koda ueberhaupt
   *  loeschen zu lassen. */
  trash(path: string): Promise<void>;
  /** Wie viele Notizen auf diese verweisen. Synchron und ohne Dateizugriff (aus
   *  `metadataCache.resolvedLinks`), weil die Zahl im Bestaetigungs-Modal steht und ein
   *  Modal nicht auf Dateizugriffe warten darf. */
  backlinkCount(path: string): number;
}

/** Eine Schreibfreigabe. Drei Arten, EIN Modal (UI-STANDARD §2: ein Confirm-Modal je
 *  Plugin) — unterschieden ueber `kind`, damit der Modal-Code nicht raten muss, ob
 *  `newText` eine Vorschau oder ein leerer Platzhalter ist. `kind` fehlt beim Schreiben
 *  bewusst nicht: es ist verpflichtend, sonst waere ein vergessenes Feld ein stiller
 *  Fall-through in den Text-Zweig. */
export type WriteRequest = WriteFileRequest | MoveRequest | DeleteRequest;

export interface WriteFileRequest {
  kind: "write";
  path: string;
  mode: "create" | "append" | "replace";
  oldText: string;
  newText: string;
  /** Klartext, was sich kuenftig aendert — nur bei Skills gesetzt. Additiv: das Modal
   *  zeigt ihn ZUSAETZLICH zur vollstaendigen Vorschau, nie an ihrer Stelle. */
  effect?: string;
  /** Was mit `newText` schon geschehen ist, in einem Satz: Abfragen und Befehle darin sind Text. Fehlt, wenn nichts davon darin stand. */
  hint?: string;
  /** Nur beim Ersetzen: was `oldText` ist (die ganze Datei oder eine Markierung), für die Prüfung in der Notiz. */
  scope?: ProposalScope;
  /** Darf ein Ergebnis der Prüfung geschrieben werden? Eine Meldung hält den Prüfdialog offen (Skills: die Beschreibung bleibt). */
  check?: (text: string) => string | null;
  /** Nur Anlegen und Anhängen: der Ordner, den der Nutzer mit dem Schreiben für dieses Gespräch freigeben kann. */
  offerFolder?: string;
  /** Nur Anlegen und Anhängen: der Nutzer kann mit dem Schreiben den ganzen Vault für dieses Gespräch freigeben. */
  offerVault?: boolean;
}

/** EINE Freigabe für mehrere neue Notizen und Anhänge: die Stellen der gewählten Einträge (`grantVault`: dazu den Vault freigeben), `null` = abgelehnt. */
export type ConfirmBatchPort = (items: WriteFileRequest[], alsoFree: string[]) => Promise<{ chosen: number[]; grantVault?: boolean } | null>;

export interface MoveRequest {
  kind: "move";
  path: string;
  destination: string;
  /** Umbenennen (gleicher Ordner) oder Verschieben — das Modal benennt den Vorgang so,
   *  wie er dem Nutzer erscheint. */
  rename: boolean;
  /** Zahl der verweisenden Notizen. Sie steht im Modal, weil sie die Reichweite des
   *  Vorgangs sichtbar macht: ohne sie sieht ein Move nach einer Datei aus, waehrend er
   *  N weitere anfasst. */
  backlinks: number;
  /** Klartext, was sich kuenftig aendert — nur bei `<Koda>/Memory.md` gesetzt (der Prompt liest das Gedaechtnis unter genau diesem
   *  Namen). Additiv: das Modal zeigt ihn ZUSAETZLICH zu den Pfaden, nie an ihrer Stelle. */
  effect?: string;
  /** Der Ordner des Ziels, den der Nutzer mit dem Verschieben für dieses Gespräch freigeben kann. */
  offerFolder?: string;
  offerVault?: boolean;
}

export interface DeleteRequest {
  kind: "delete";
  path: string;
  backlinks: number;
}

/** Urteil der Schreibfreigabe: `true`/`false` für ganz oder gar nicht; nach einer Prüfung je Änderung das Ergebnis (`text`, geschrieben wird genau er), dazu eine Meldung und die Rückmeldung
 *  des Nutzers zum Abgelehnten. `revise`: nichts schreiben, die Rückmeldung steuert die nächste Runde. `marked`: `text` ist die Notiz mit offenen Änderungsmarken, sie wird genau so geschrieben. */
export type WriteVerdict =
  | boolean
  | { ok: true; text?: string; marked?: boolean; message?: string; feedback?: string; grantFolder?: boolean; grantVault?: boolean }
  | { ok: false; revise?: boolean; feedback?: string };

export type ConfirmWritePort = (req: WriteRequest) => Promise<WriteVerdict>;

/** `feedback` steht immer am Ende einer Meldung: Was dahinter käme, läse das Modell als Worte des Nutzers. */
type Asked = { ok: true; text: string | undefined; marked: boolean; note: string; feedback: string; grantFolder?: boolean; grantVault?: boolean } | { ok: false; error: string };

/** So viele Notizen nimmt ein Aufruf von `write_notes`. */
const BATCH_MAX = 50;
/** So viel Kopf je Notiz steht im Ergebnis. */
const HEADER_MAX = 400;

/** Ein geprüfter, noch nicht geschriebener Schreibvorgang. `effective` ist, was Vorschau und Schreiben verwenden. */
interface Prepared {
  asked: string;
  norm: string;
  mode: WriteMode;
  exists: boolean;
  plain: string;
  effective: string;
  toMemory: boolean;
  asText: (text: string, note: string) => string;
  /** Nur bei `.canvas` und `.base`. */
  structured?: Structured;
  /** Nur beim Ersetzen einer Notiz, die eine Freigabe sonst ohne Fenster überschriebe: Koda kennt nicht alles, was verloren ginge. */
  blind?: { truncated: boolean; unread: boolean; newRefs: string[] };
}

interface Structured {
  kind: StructuredKind;
  /** Netzadressen, die der vorhandene Stand nicht hatte. */
  newRefs: string[];
  /** Die Datei, die ersetzt wird, ist länger, als `read_note` liefert: das Modell kennt sie nicht ganz. */
  truncated: boolean;
  /** Die Datei, die ersetzt wird, hat Koda in diesem Gespräch nie gelesen. */
  unread: boolean;
  /** Quellen, aus denen die Base neu Bilder lädt. */
  newImages: string[];
  /** Die Base liefert Koda Kontext (Ansicht „Koda-Kontext“). */
  steers: boolean;
  /** Hinweise für das Ergebnis. */
  notes: string[];
}

/** Diese Schreibvorgänge bestätigt immer der Nutzer, auch im Koda-Ordner und in freigegebenen Ordnern. */
const alwaysAsk = (p: Prepared): boolean => {
  const s = p.structured;
  return s !== undefined && (s.newRefs.length > 0 || s.newImages.length > 0 || s.steers || s.truncated || s.unread);
};

/** Der Frontmatter-Block am Anfang, gekürzt; ohne Block leer. */
function headerOf(text: string): string {
  const m = /^---\r?\n[\s\S]*?\r?\n---/.exec(text.replace(/^\uFEFF/, ""));
  if (m === null) return "";
  return m[0].length <= HEADER_MAX ? m[0] : `${wholePrefix(m[0], HEADER_MAX)}…`;
}

export const selectionKey = (path: string, text: string): string => `${path}\u0000${text}`;

/** Netzadressen, die `next` hat und `before` nicht. */
const addedRefs = (before: string, next: string): string[] => {
  const known = new Set(externalRefs(before, { calls: false }));
  return externalRefs(next, { calls: false }).filter((ref) => !known.has(ref));
};

const CHANGED_SINCE_READ = "Die Notiz hat sich seit dem Lesen geändert — nichts geschrieben. Lies sie neu mit read_note und ruf erneut auf.";
const CHANGED_MEANWHILE = "Die Notiz hat sich seit dem Vorschlag geändert — nichts geschrieben. Lies sie neu und ruf erneut auf.";

const SEARCH_CAP = 10;
/** Endungen, die `read_image` annimmt — dieselbe Menge wie `isImagePath`. */
const IMAGE_READ_EXTENSIONS = [".png", ".jpg", ".jpeg", ".gif", ".webp"];

const SNIPPET = 80;

/** `normalizeModelChars` für neuen Text, ohne Bestand umzuschreiben: ein Zeichen, das der alte Text schon trägt, bleibt, und Linkziele (`[[…]]`, `](…)`) bleiben wörtlich. */
function normalizeNewText(text: string, old: string): string {
  return text
    .split(/(\[\[[^\]\n]*\]\]|\]\([^)\n]*\))/)
    .map((part, i) => (i % 2 === 1 ? part : Array.from(part, (c) => (old.includes(c) ? c : normalizeModelChars(c))).join("")))
    .join("");
}

/** Die Absage, wenn ein Aufruf in einen gesperrten Ordner greift. `refused`: Er hat nichts gelesen und zählt im Verlauf nicht. */
const REFUSED = { ok: false as const, error: "Gesperrt: Notizen aus diesem Ordner gehen nicht an diesen Endpunkt. Arbeite ohne sie weiter.", refused: true, paths: [] as string[] };

export class VaultTools implements ToolRunner {
  constructor(
    private readonly vault: VaultPort,
    private readonly confirm: ConfirmWritePort,
    private readonly opts: {
      kodaFolder(): string;
      today(): string;
      /** Frisch je Aufruf gelesen — vault-rag kann zur Laufzeit an- oder abgeschaltet
       *  werden. Fehlt das Feld ganz, verhaelt sich Koda wie vor der Andockung. */
      retrieval?: () => VaultRetrievalReadApi | null;
      /** Frisch je Aufruf gelesen, damit eine Aenderung in den Einstellungen sofort greift. */
      listMaxRows(): number;
      /** Liest das YAML einer Base; ohne Angabe Obsidians `parseYaml`. */
      parseYaml?: (text: string) => unknown;
      /** Das Abbruchsignal des laufenden Laufs (Stopp). Fehlt es, wartet `move_note` wie bisher, bis Obsidian fertig ist. */
      signal?: () => AbortSignal | undefined;
      /** Die Namen, die gerade angeboten werden — Quelle ist `currentToolNames()`.
       *  Bewusst als Funktion und nicht als Wert: schaltet der Nutzer mitten im Gespraech
       *  ein Werkzeug ab, greift das ab dem naechsten Aufruf, statt bis zum Neustart auf
       *  dem Stand vom Aufbau zu stehen (dieselbe Ueberlegung wie bei `retrieval`).
       *  Fehlt das Feld ganz, ist alles erlaubt — Altaufrufer und Tests, die nur den
       *  Werkzeug-Kern messen, sollen keine Liste mitfuehren muessen. */
      allowed?: () => Set<string>;
      /** Arbeitsplatz fuer `get_workspace` — fehlt in Tests, die nur den Vault-Kern messen. */
      workspace?: WorkspacePort;
      /** Oeffnet eine Notiz im Workspace (`open_note`); fehlt → das Werkzeug meldet es. */
      openNote?: (linktext: string) => Promise<void>;
      /** Editor fuer `edit_active_note`; jede Methode liest frisch (Invariante, Spec E5). */
      editor?: EditorPort;
      /** Uhr fuer `get_datetime` (`ClockPort.now()`); fehlt → `Date.now`. Tests injizieren sie. */
      now?: () => number;
      /** IANA-Zeitzone fuer `get_datetime`; fehlt → die des Rechners. */
      timeZone?: () => string;
      /** Sprache der Werkzeug-Texte; fehlt → deutsch wie die Stubs. */
      lang?: () => "de" | "en";
      /** Einstellung `contextFrontmatterChars`, frisch je Aufruf gelesen. Sie wird hier
       *  GESPALTEN gelesen — > 0 kappt nur den Block, 0 waehlt die Kopfdaten ueberall ab;
       *  die Begruendung steht an `renderWorkspaceReport`. Fehlt das Feld, gilt der
       *  Auslieferungswert, also keine Abwahl (Tests, die nur den Vault-Kern messen). */
      contextFrontmatterChars?: () => number;
      /** Werkzeug-Anbieter (Spike 2026-09-25): liefert fuer einen montierten Namen die API
       *  des Anbieters — frisch je Aufruf, weil das Plugin zwischen Prompt-Bau und Aufruf
       *  deaktiviert worden sein kann. `null` heisst: kein Anbieter (mehr) fuer diesen Namen. */
      provider?: (name: string) => ToolProviderApi | null;
      /** Bestaetigung fuer ein schreibendes Anbieter-Werkzeug; der Anbieter ruft sie mit
       *  seiner Vorschau, BEVOR er schreibt. Fehlt sie, endet jedes `writes:true`-Werkzeug
       *  beim Anbieter mit `needs-confirm` — das ist der Vertrag, nicht ein Defekt. */
      confirmProvider?: (preview: ProviderConfirmPreview) => Promise<boolean>;
      /** Wie Koda ein Bild liest: Vision (das Bild haengt am Ergebnis), OCR (Text) oder gar
       *  nicht. Frisch je Aufruf — Modellwahl und OCR-Plugin aendern sich zur Laufzeit. */
      imageMode?: () => ImageMode;
      /** OCR-Anbieter (image-to-markdown) und Bildgenerierungs-Anbieter (local-image-generator),
       *  frisch je Aufruf aus dem Plugin-Register; `null` = nicht (mehr) da. */
      ocr?: () => OcrProviderApi | null;
      /** Bildbeschreibung (`describeImage`, dasselbe Plugin): vor der Texterkennung, wenn da. */
      describe?: () => DescribeProviderApi | null;
      imageGen?: () => ImageGenProviderApi | null;
      /** Bringt einen NEU gebildeten Namen (ein Segment, kein Pfad) in die Dateinamen-Richtlinie des Nutzers: `safeFileName` aus dem Kit,
       *  zuerst ueber die API von `filename-sanitizer`, sonst mit den Kit-Regeln. Fehlt das Feld, bleibt der Name, wie das Modell ihn
       *  schrieb (Tests, die nur den Werkzeug-Kern messen). Angewendet wird nur auf Namen, die das Modell erfindet: das Ziel von
       *  `write_note` (create) und `move_note`, nie auf einen vorhandenen Pfad. */
      safeName?: (name: string, kind: "file" | "folder") => string;
      /** Dateigroesse des Bildes in Byte, `null` wenn es nicht existiert. Synchron aus dem
       *  Datei-Index — kein Lesen, bevor die Grenze geprueft ist. */
      imageSize?: (path: string) => number | null;
      /** Einstellung `imageMaxKb`, frisch je Aufruf. */
      imageMaxKb?: () => number;
      /** Bestaetigung VOR einer Bilderzeugung ausserhalb des Koda-Ordners. Fehlt der Port,
       *  wird dort nie erzeugt — dieselbe Regel wie beim Schreiben ohne Modal. */
      confirmImage?: (req: { prompt: string; folder: string }) => Promise<boolean>;
      /** Effektive Stellung eines Skills in diesem Gespraech (Overlay, Arbeit, Frontmatter), frisch je
       *  Aufruf; `null` = unbekannt. `load_skill` lehnt einen Skill ab, der `aus` ist — auch wenn ihn nur
       *  das Overlay oder die Arbeit abgeschaltet hat (Spec Faehigkeiten § 7). Fehlt es, gilt das Frontmatter. */
      skillMode?: (name: string) => SkillMode | null;
      /** Gemeinsamer Ordner (Kit `agent-library`): seine Skills lädt `load_skill` mit, und dort wird vor jedem Schreiben gefragt. Fehlt er, gibt es ihn nicht. */
      libraryFolder?: () => string;
      /** Prüft eine gerade geschriebene Notiz als Crew-Datei (Kit `checkWrittenCrewFile`); `null` = keine Crew-Datei oder niemand kann prüfen. Fehlt der Port, wird nicht geprüft. */
      crewFile?: (path: string, content: string) => Promise<CrewFileReport | null>;
      /** Freigabe-Liste von `write_notes`; fehlt sie, wird nichts geschrieben, was eine Bestätigung braucht. */
      confirmBatch?: ConfirmBatchPort;
      /** Ordner, die der Nutzer in diesem Gespräch zum Anlegen und Anhängen freigegeben hat; fehlt → jede Notiz wird einzeln bestätigt. */
      folderGrants?: FolderGrants;
      /** Je in diesem Gespräch gelesener Notiz der Stand beim Lesen: ein Ersetzen über einen älteren Stand hält an. */
      /** Gesperrte Ordner, solange die Anfrage nach draußen ging: dieser Pfad bleibt zu. */
      withheld?: (path: string) => boolean;
      /** Nennt das Ergebnis eines fremden Werkzeugs eine gesperrte Notiz? */
      withheldIn?: (text: string) => boolean;
      /** Die Notizen dieses Namens: Fremde Werkzeuge nehmen auch einen Namen ohne Pfad. */
      notesNamed?: (name: string) => string[];
      seen?: Map<string, string>;
      /** Markierungen, die das Modell im Gespräch bekommen hat (`selectionKey`); nur sie ersetzt eine Freigabe ohne Fenster. */
      shownSelections?: Set<string>;
      /** Interne Schalter des Messrahmens (`rahmen.ts`); fehlt → `RAHMEN_STANDARD`. Das Plugin setzt es nie. */
      rahmen?: Readonly<RahmenSchalter>;
    },
  ) {}

  /** Ein montiertes Werkzeug geht an seinen Anbieter — auch wenn es einen Wirts-Namen traegt
   *  (`related_notes` kommt von vault-rag, s. `toolSet`). Gemessen am
   *  2026-09-25 im Praxistest: die erste Fassung routete nach HOST_TOOL_NAMES und schickte das
   *  montierte `related_notes` in Kodas eigenen Pfad, der ohne vault-rag-API ins Leere lief;
   *  der Unit-Test sah es nicht, weil er nur fremde Namen montierte. */
  private async runProvided(api: ToolProviderApi, name: string, args: Record<string, unknown>): Promise<ToolOutcome> {
    const erlaubt = this.opts.allowed?.();
    if (erlaubt !== undefined && !erlaubt.has(name)) {
      return { ok: false, error: `Werkzeug abgeschaltet: ${name} — der Nutzer hat es in den Einstellungen deaktiviert. Nutze ein anderes.` };
    }
    // Der Vertrag (tool-provider.ts) legt die Pruefung der Argumente gegen `parameters` in die Hand des Wirts.
    // Ein Schema ausserhalb der Teilmenge, die `validateInput` kennt, wird NICHT halb geprueft (es meldete
    // gueltige Aufrufe als Fehler): dann entscheidet der Anbieter allein, wie bisher.
    const lang = this.opts.lang?.();
    let call = args;
    const schema = this.schemaOf(api, name, lang);
    if (schema !== null && unsupportedSchemaKeywords(schema).length === 0) {
      const v = validateInput(schema, args, { unknownFields: "ignore" });
      if (!v.ok) return { ok: false, error: `Ungueltige Argumente fuer ${name}: ${v.errors.join("; ")}` };
      call = v.value;
    }
    const r = await callProviderTool(api, name, call, { lang, confirm: this.opts.confirmProvider });
    const paths = this.notesIn([args, (r as { data?: unknown } | null)?.data]);
    return { ...outcomeFromProvider(r), ...(paths.length > 0 ? { dataPaths: paths } : {}) };
  }

  /** Das Schema des Werkzeugs, frisch beim Anbieter gelesen; `null`, wenn er es nicht (mehr) nennt oder wirft. */
  private schemaOf(api: ToolProviderApi, name: string, lang: "de" | "en" | undefined): object | null {
    try {
      return api.tools(lang === undefined ? undefined : { lang }).find((d) => d.name === name)?.parameters ?? null;
    } catch {
      return null;
    }
  }

  /** Hat dieser Lauf (eine Frage, eine Instanz) fremden Inhalt gelesen? Dann fragt jeder Weg ins Gedaechtnis nach (Entscheidung
   *  2026-12-02): sonst schreibt eine eingeschleuste Anweisung aus einer Notiz still in jeden kuenftigen Prompt. */
  private foreignRead = false;

  /** Der Aufrufer meldet fremden Inhalt, der nicht ueber ein Werkzeug kam (Volltext im Kontext der Frage). */
  noteForeignContent(): void {
    this.foreignRead = true;
  }

  async run(name: string, args: unknown): Promise<ToolOutcome> {
    const a = (typeof args === "object" && args !== null ? args : {}) as Record<string, unknown>;
    const provided = (this.opts.provider?.(name) ?? null) !== null;
    if (this.touchesWithheld(name, a, provided)) return { ...REFUSED };
    const outcome: ToolOutcome & { dataPaths?: string[] } = await this.dispatch(name, a);
    if (provided && (this.opts.withheldIn?.(outcome.ok ? outcome.content : outcome.error) === true || outcome.dataPaths?.some((p) => this.opts.withheld?.(p) === true) === true)) return { ...REFUSED };
    if (outcome.ok && (provided || this.readsForeign(name, a))) this.foreignRead = true;
    return outcome;
  }

  /** Nennen die Argumente eine gesperrte Notiz? Bei fremden Werkzeugen zählt jeder Text, der so aussieht. */
  private touchesWithheld(name: string, a: Record<string, unknown>, provided: boolean): boolean {
    const gate = this.opts.withheld;
    if (gate === undefined) return false;
    const paths: unknown[] = provided ? this.notesIn(a)
      : name === "write_skill" || name === "load_skill" ? []
      : [a.path, a.source_path, a.destination_path, a.folder, ...(Array.isArray(a.notes) ? a.notes.map((n) => (n as { path?: unknown } | null)?.path) : [])];
    return paths.some((p) => typeof p === "string" && p.trim() !== "" && gate(p.trim().replace(/^\.?\/+/, "")));
  }

  /** Die Notizen, die Argumente oder Daten eines fremden Werkzeugs nennen, in Listen und Unterobjekten: was wie ein Pfad aussieht, sonst jede Notiz dieses Namens. */
  private notesIn(value: unknown): string[] {
    const out = new Set<string>();
    const walk = (v: unknown, depth: number): void => {
      if (depth > 6) return;
      if (typeof v === "string") {
        const text = v.trim();
        if (text === "" || text.length > 500) return;
        if (/\/|\.md$/i.test(text)) out.add(text.replace(/^\.?\/+/, ""));
        else for (const path of this.opts.notesNamed?.(text) ?? []) out.add(path);
      } else if (typeof v === "object" && v !== null) for (const child of Object.values(v)) walk(child, depth + 1);
    };
    walk(value, 0);
    return [...out];
  }

  /** Liefert ein gelungener Aufruf dieses eigenen Werkzeugs Inhalt, den Koda nicht selbst geschrieben hat? Ordnerlisten ohne Felder
   *  (nur Pfade), Skills (vom Nutzer freigegeben) und die Uhr zaehlen nicht. */
  private readsForeign(name: string, a: Record<string, unknown>): boolean {
    switch (name) {
      case "search_notes": case "get_workspace": case "read_image": return true;
      case "read_note": return !isInFolder(str(a.path).replace(/^\/+/, ""), this.opts.kodaFolder(), { ignoreCase: true });
      case "list_notes": return strArray(a.fields).length > 0;
      default: return false;
    }
  }

  /** Muss ein Schreiben an diesen Pfad nach fremdem Lesen bestaetigt werden? */
  private memoryAfterReading(path: string): boolean {
    return this.foreignRead && isInFolder(path, `${this.opts.kodaFolder()}/${MEMORY_FILE}`, { self: true, reading: "filesystem" });
  }

  private async dispatch(name: string, a: Record<string, unknown>): Promise<ToolOutcome> {
    try {
      // VOR dem switch: der Runner darf nicht allein am Namen entscheiden. Ein Modell kann
      // ein abgeschaltetes Werkzeug halluzinieren oder es aus einer aelteren Runde im
      // Verlauf aufgreifen — ohne diese Zeile schriebe `write_note` dann trotzdem, im
      // Koda-Ordner sogar ohne Rueckfrage. Die Oberflaeche verspricht „Was Koda tun darf";
      // gehalten wird das Versprechen hier (Spec E3: messen statt annehmen).
      // Anbieter-Werkzeuge VOR dem Erlaubnis-Guard: die Route entscheidet (frisch je Aufruf),
      // nicht der Name. Ein verschwundener Anbieter soll „nicht mehr verfuegbar" melden, nicht
      // „vom Nutzer abgeschaltet" — die Erlaubnis-Menge wird frisch gebaut und kennt den Namen
      // dann ebenfalls nicht mehr.
      const anbieter = this.opts.provider?.(name) ?? null;
      if (anbieter !== null) return await this.runProvided(anbieter, name, a);
      if (!HOST_TOOL_NAMES.has(name)) {
        return { ok: false, error: `Werkzeug nicht mehr verfügbar: ${name} — das anbietende Plugin ist nicht (mehr) geladen. Nutze ein anderes.` };
      }
      const erlaubt = this.opts.allowed?.();
      if (erlaubt !== undefined && !erlaubt.has(name) && !this.fehltAusFremdemGrund(name)) {
        return { ok: false, error: `Werkzeug abgeschaltet: ${name} — der Nutzer hat es in den Einstellungen deaktiviert. Nutze ein anderes.` };
      }
      switch (name) {
        case "search_notes": return await this.search(str(a.query), num(a.max_results, SEARCH_CAP));
        case "read_note": return await this.read(str(a.path));
        case "write_note": return await this.write(str(a.path), str(a.content), str(a.mode));
        case "write_notes": return await this.writeNotes(a.notes);
        case "move_note": return await this.moveNote(str(a.source_path), str(a.destination_path));
        case "delete_note": return await this.deleteNote(str(a.path));
        case "write_skill":
          return await this.writeSkill(str(a.name), str(a.description), str(a.body), str(a.mode));
        case "save_memory": return await this.saveMemory(str(a.text));
        case "list_notes":
          // `folder` ist Pflicht, aber "" (Vault-Wurzel) ist ein gueltiger, ausdruecklicher
          // Wert dafuer — `str(undefined)` liefert ebenfalls "" und wuerde ein vergessenes
          // Feld sonst still zur Wurzel machen (rekursiver Dump statt Fehlermeldung). Beide
          // Faelle muessen daher VOR dem str()-Aufruf auseinandergehalten werden, analog zu
          // "query fehlt" bei search_notes und dem gemeldeten Modus bei write_note.
          if (a.folder === undefined) return { ok: false, error: "folder fehlt" };
          // Bewusst mit await, anders als die Brief-Vorlage: `resolveFolderPath` wirft
          // SYNCHRON innerhalb der async-Methode, was ohne await eine abgelehnte Promise
          // ausserhalb dieses try/catch ergibt (Traversal wuerde nicht als Fehler-Result
          // gemeldet, sondern als unbehandelte Ablehnung durchschlagen).
          return await this.listNotes(str(a.folder), bool(a.recursive), strArray(a.fields), depthOf(a.depth), a.where, offsetOf(a.offset));
        case "get_workspace": {
          // Eigene Spanne statt num(): num() kappt bei 25 (fuer max_results gedacht) und
          // behandelt 0 als "fehlt" — around_cursor: 0 ("nur die Cursor-Zeile") ist aber ein
          // gueltiger, ausdruecklicher Wert.
          const radius = typeof a.around_cursor === "number" && Number.isFinite(a.around_cursor)
            ? clamp(Math.trunc(a.around_cursor), 0, 200)
            : 20;
          return this.getWorkspace(radius);
        }
        case "load_skill": return await this.loadSkill(str(a.name));
        case "open_note": return await this.openNote(str(a.path), a.heading === undefined ? "" : str(a.heading));
        case "get_datetime": return { ok: true, content: zonedDateTime((this.opts.now ?? Date.now)(), { timeZone: this.opts.timeZone?.() }) };
        case "read_image": return await this.readImage(str(a.path));
        case "generate_image": return await this.generateImage(str(a.prompt), a.folder === undefined ? undefined : str(a.folder));
        case "edit_active_note": {
          const r = await this.editActiveNote(str(a.path), str(a.mode), str(a.text));
          // Erst hier: `editActiveNote` schließt im `finally` seinen gesicherten Lauf ab, das Prüfen gehört nicht hinein.
          return r.ok ? { ok: true, content: `${r.content}${await this.crewFindings(r.path)}${r.feedback}` } : r;
        }
        default: return { ok: false, error: `unbekanntes Tool: ${name}` };
      }
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : "Tool fehlgeschlagen" };
    }
  }

  /** Fehlt der Name aus einem Grund, den der Guard NICHT kennt? Dann schweigt er und laesst
   *  durch — die Meldung soll von der Stelle kommen, die den Grund wirklich kennt.
   *
   *  `read_image` und `generate_image` fehlen in der angebotenen Liste aus ZWEI Gruenden — der
   *  Nutzer hat sie abgeschaltet, ODER das Modell sieht keine Bilder bzw. das Nachbarplugin ist
   *  aus. Der Guard sieht nur die Liste und kann die beiden nicht auseinanderhalten; `readImage()`
   *  und `generateImage()` fragen die Lage selbst und melden Klartext. Ohne diese Ausnahme
   *  beschuldigte die Antwort ans Modell den falschen Verursacher („der Nutzer hat es
   *  deaktiviert"), obwohl nur das Nachbarplugin aus ist — genau die plausible, aber falsche
   *  Ursachenmeldung, die in diesem Repo schon einmal teuer war. (`related_notes` gehoerte bis
   *  Welle 25 dazu; es kommt jetzt von vault-rag und geht den Anbieter-Weg.)
   *
   *  Die bewusste Abschaltung durch den Nutzer bleibt gedeckt: ist der fremde Grund nicht
   *  gegeben, greift der Guard wie fuer jedes andere Werkzeug. */
  private fehltAusFremdemGrund(name: string): boolean {
    if (name === "read_image") return (this.opts.imageMode?.() ?? "none") === "none";
    return name === "generate_image" && (this.opts.imageGen?.() ?? null) === null;
  }

  /** Ein Bild ansehen. Vision: das Bild haengt als Pfad am Ergebnis (nie als Base64 — das
   *  entsteht erst am Transport-Rand). OCR: der Anbieter liefert Text. Ueber der Groessen-
   *  grenze geht Vision nicht (der Request wuerde zu gross) — dann, wenn moeglich, OCR. */
  private async readImage(path: string): Promise<ToolOutcome> {
    if (path.trim() === "") return { ok: false, error: "path fehlt" };
    const norm = resolveNotePath(path, IMAGE_READ_EXTENSIONS);
    const mode = this.opts.imageMode?.() ?? "none";
    if (mode === "none") {
      return { ok: false, error: "Koda kann dieses Bild nicht lesen: das Modell sieht keine Bilder und kein Texterkennungs-Plugin (image-to-markdown) ist aktiv." };
    }
    const size = this.opts.imageSize?.(norm) ?? null;
    if (size === null) return { ok: false, error: `nicht gefunden: "${norm}"` };
    const maxKb = this.opts.imageMaxKb?.() ?? DEFAULT_SETTINGS.imageMaxKb;
    const ocr = this.opts.ocr?.() ?? null;
    const describe = this.opts.describe?.() ?? null;
    const tooBig = size > maxKb * 1024;
    if (mode === "ocr" || (tooBig && (ocr !== null || describe !== null))) {
      return await textResult({ describe, ocr }, norm, mode === "ocr" ? "no-vision" : "too-big");
    }
    if (tooBig) {
      return { ok: false, error: `Bild zu groß: "${norm}" hat ${Math.ceil(size / 1024)} KB, die Grenze liegt bei ${maxKb} KB (Einstellung „Größtes Bild, das Koda liest“).` };
    }
    return visionResult(norm);
  }

  /** Bild erzeugen ueber den Kit-Vertrag `generateImage` (schreibt sofort). Koda-Zusage:
   *  Bestaetigung VOR der Erzeugung, wo auch ein Schreiben bestaetigt wuerde. */
  private async generateImage(prompt: string, folder: string | undefined): Promise<ToolOutcome> {
    const api = this.opts.imageGen?.() ?? null;
    if (api === null) return { ok: false, error: "Bildgenerierung nicht verfügbar: das Plugin local-image-generator ist nicht (mehr) aktiv." };
    const text = prompt.trim();
    if (text === "") return { ok: false, error: "prompt fehlt" };
    const target = folder === undefined || folder.trim() === ""
      ? `${resolveFolderPath(this.opts.kodaFolder())}/images`.replace(/^\//, "")
      : resolveFolderPath(folder);
    // Geschrieben wird eine Datei IM Ordner: nach ihr fragt die Freigabe.
    if (this.policy(target) === "confirm" && !this.granted(joinVaultPath(target, "image.png"))) {
      if (this.opts.confirmImage === undefined) return { ok: false, error: `Erzeugen außerhalb des Koda-Ordners braucht die Bestätigung des Nutzers, und die ist hier nicht möglich: "${target}"` };
      const approved = await this.opts.confirmImage({ prompt: text, folder: target });
      if (!approved) return { ok: false, error: "vom Nutzer abgelehnt" };
    }
    let r: string | ImageGenProviderError;
    try {
      r = await api.generateImage(text, { targetFolder: target });
    } catch (e) {
      return { ok: false, error: `Bildgenerierung fehlgeschlagen: ${errorMessage(e)}` };
    }
    // Die Saetze kommen aus dem Kit; deutsch wie jeder Werkzeug-Text Kodas, nicht nach UI-Sprache (siehe `ocrResult`).
    if (typeof r !== "string") return { ok: false, error: imageGenErrorText(r, "de") };
    return { ok: true, content: `Bild erzeugt: ${r}\n\n![[${r}]]` };
  }

  private async search(query: string, cap: number): Promise<ToolOutcome> {
    if (query.trim() === "") return { ok: false, error: "query fehlt" };
    const q = query.toLowerCase();
    const hits: TextHit[] = [];
    for (const path of this.vault.listMarkdownPaths()) {
      if (hits.length >= cap) break;
      if (path.toLowerCase().includes(q)) {
        hits.push({ path, snippet: "(Dateiname)" });
        continue;
      }
      const text = noteForModel(path, await this.vault.read(path).catch(() => ""));
      const at = text.toLowerCase().indexOf(q);
      if (at !== -1) {
        const from = Math.max(0, at - SNIPPET / 2);
        const snippet = text.slice(from, from + SNIPPET).replace(/\s+/g, " ").trim();
        hits.push({ path, snippet: `…${snippet}…` });
      }
    }

    // Immer beide Wege — die fruehere Trefferzahl-Schwelle schnitt genau die Fragen ab,
    // fuer die es den semantischen Weg gibt (Begruendung in core/tools/retrieval.ts).
    // Ein Fehler der Fremd-API darf die Volltextsuche NIE mitreissen: sie ist der
    // verlaessliche Teil der Antwort.
    const api = this.opts.retrieval?.() ?? null;
    const found = api === null ? null : await api.search(query, { k: cap }).catch(() => null);
    const semantic = found?.ok === true && this.opts.withheld !== undefined ? { ...found, hits: found.hits.filter((h) => !this.opts.withheld!(h.path)) } : found;

    const paths = [...hits.map((h) => h.path), ...(semantic?.ok === true ? semantic.hits.map((h) => h.path) : [])];
    const outcome: TracedOutcome = { ok: true, content: formatSearchResult(hits, semantic), paths };
    return outcome;
  }

  /** Die einzige Stelle mit erweiterter Erlaubnis. Schreiben, Verschieben und Loeschen
   *  rufen `resolveNotePath` weiter ohne zweiten Parameter — der Default ist `.md`. */
  private async read(path: string): Promise<ToolOutcome> {
    const norm = resolveNotePath(path, READ_EXTENSIONS);
    // Gemerkt wird genau der Text, den das Modell bekommt, samt Ungespeichertem aus dem Editor. Ist die Notiz gerade beschäftigt, gilt der Plattenstand und nichts wird gemerkt.
    const live = this.opts.seen === undefined ? null : await this.current(norm).catch(() => null);
    const text = live ?? await this.vault.read(norm).catch(() => null);
    if (live !== null) this.opts.seen?.set(norm, live);
    return text === null ? { ok: false, error: `Notiz nicht gefunden: "${path}"` } : { ok: true, content: kappeLesen(noteForModel(norm, text), this.opts.rahmen ?? RAHMEN_STANDARD) };
  }

  /** Oeffnet, ohne zu schreiben und ohne Rueckfrage: der Schutz ist die Werkzeugbeschreibung
   *  („nur auf ausdruecklichen Wunsch"). Der Pfad muss existieren — `openLinkText` legt sonst
   *  still eine leere Notiz an, und ein Oeffnen darf nichts erzeugen. */
  private async openNote(path: string, heading: string): Promise<ToolOutcome> {
    const open = this.opts.openNote;
    if (open === undefined) return { ok: false, error: "Notizen öffnen ist hier nicht verfügbar." };
    const norm = resolveNotePath(path, READ_EXTENSIONS);
    if (!(await this.vault.exists(norm))) return { ok: false, error: `Notiz nicht gefunden: "${path}"` };
    const h = heading.trim().replace(/^#+\s*/, "");
    await open(h === "" ? norm : `${norm}#${h}`);
    return { ok: true, content: h === "" ? `geöffnet: ${norm}` : `geöffnet: ${norm} (Abschnitt „${h}“)` };
  }

  /** Der Pfad, den das Modell fuer eine NEUE Notiz nennt, mit Namen nach der Richtlinie: die Datei immer, ein Ordner nur, wenn es ihn
   *  noch nicht gibt (ein vorhandener Ordner heisst, wie er heisst, sonst fuehrt der Pfad ins Leere). Ein Pfad ohne `safeName` bleibt. */
  private safePath(norm: string): string {
    const clean = this.opts.safeName;
    if (clean === undefined) return norm;
    const folders = new Set(this.vault.listFolderPaths());
    const parts = norm.split("/");
    return parts
      .map((seg, i) => {
        if (i === parts.length - 1) return clean(seg, "file");
        return folders.has(parts.slice(0, i + 1).join("/")) ? seg : clean(seg, "folder");
      })
      .join("/");
  }

  /** Der Hinweis hinter einer Erfolgsmeldung, wenn die Richtlinie den Namen des Modells geaendert hat; sonst leer. */
  private static renamedNote(asked: string, written: string): string {
    return asked === written ? "" : ` — Name an die Dateinamen-Richtlinie angepasst (angefragt: ${asked})`;
  }

  /** Fragt die Freigabe ein und übersetzt das Urteil: die Meldung an das Modell trägt die Rückmeldung des Nutzers, damit sie die nächste Runde steuert. */
  private async ask(req: WriteRequest): Promise<Asked> {
    const verdict = await this.confirm(req);
    if (verdict === true) return { ok: true, text: undefined, marked: false, note: "", feedback: "" };
    if (verdict === false) return { ok: false, error: "vom Nutzer abgelehnt" };
    const feedback = verdict.feedback === undefined || verdict.feedback === "" ? "" : `\n\nRückmeldung des Nutzers:\n${verdict.feedback}`;
    if (!verdict.ok) return { ok: false, error: `${verdict.revise === true ? "vom Nutzer zur Überarbeitung zurückgegeben — nichts geschrieben" : "vom Nutzer abgelehnt"}${feedback}` };
    return { ok: true, text: verdict.text, marked: verdict.marked === true, note: verdict.message === undefined ? "" : ` — ${verdict.message}`, feedback, grantFolder: verdict.grantFolder === true, grantVault: verdict.grantVault === true };
  }

  /** Zusatz zum Ergebnis eines gelungenen Schreibens: was vault-crews an einer Crew-Datei auszusetzen hat, mit Vorlage. Geprüft wird der Stand, der jetzt in der Notiz steht, nicht der Text des
   *  Aufrufs (Anhängen, Einfügen, vom Nutzer geänderte Freigabe). Das Schreiben ist geschehen und bleibt gemeldet: Wer nicht prüfen kann, sagt nichts. */
  private async crewFindings(path: string): Promise<string> {
    if (this.opts.crewFile === undefined) return "";
    try {
      const { crewFile } = this.opts;
      // Stopp beendet das Warten: Geschrieben ist schon, und vault-crews antwortet erst, wenn seine Liste steht.
      const report = await raceAbort(async () => crewFile(path, await this.current(path)), this.opts.signal?.());
      if (report === null) return "";
      if (report.valid) return " — von Vault Crews geprüft: gültig";
      // Die Befunde zitieren die Notiz und nennen vorhandene Agenten: fremder Inhalt wie bei `read_note`.
      this.foreignRead = true;
      const template = report.template === null ? "" : report.kind === "team"
        ? `\n\nBeispiel für ein Team, zum Vergleich des Aufbaus (die Agenten, die es nennt, müssen unter agents/ vorhanden sein):\n\n${report.template.trim()}`
        : `\n\nBeispiel für einen Agenten, zum Vergleich des Aufbaus:\n\n${report.template.trim()}`;
      return `\n\nVault Crews hat die Datei geprüft und kann sie so nicht verwenden:\n${report.errors.map((e) => `- ${e}`).join("\n")}${template}`;
    } catch {
      return "";
    }
  }

  private current(path: string): Promise<string> {
    return this.vault.readCurrent === undefined ? this.vault.read(path) : this.vault.readCurrent(path);
  }

  /** Steht die Notiz noch so da, wie sie zuletzt gelesen wurde? Ohne gemerkten Stand: nein. */
  private async stillSeen(path: string): Promise<boolean> {
    const known = this.opts.seen?.get(path);
    if (known === undefined) return false;
    const now = await this.current(path).catch(() => null);
    return now !== null && sameNoteText(now, known);
  }

  /** Alles vor der Freigabe: Pfad, Namensgleichheit, Bestand und der Text, der geschrieben würde. */
  private async prepare(path: string, content: string, mode: WriteMode, allow?: readonly string[]): Promise<Prepared | { error: string }> {
    const decoded = decodeByteTokens(content);
    if (!decoded.ok) return { error: decoded.error };
    // Geschützte Bindestriche/Leerzeichen, die Modelle setzen, gehören nicht in die Notiz. Nur der neue Text, nie Pfade oder Suchtexte.
    content = decoded.text;
    const asked = resolveNotePath(path, allow);
    const kind = structuredKind(asked);
    // An JSON und YAML macht ein angehängter Teiltext die Datei kaputt; nur ganz und geprüft.
    if (kind !== null && mode === "append") return { error: "append geht nur bei .md — lies die Datei und nutze replace" };
    // Nur eine neue Notiz bekommt einen neuen Namen; append/replace nennen eine vorhandene und bleiben bei ihrem Pfad.
    const norm = mode === "create" ? this.safePath(asked) : asked;
    const exists = await this.vault.exists(norm);
    if (mode === "create" && exists) return { error: `existiert schon: "${norm}" — nutze ${kind === null ? "append oder replace" : "replace"}` };
    if (mode === "create" && kind === null) {
      // Dieselbe Namensgleichheit, an der Obsidian einen Kurzlink [[Name]] aufloest (Basisname,
      // Gross-/Kleinschreibung egal): eine zweite Notiz gleichen Namens in einem anderen Ordner
      // macht jeden Kurzlink mehrdeutig und die aeltere Fassung unsichtbar.
      const base = (p: string): string => baseName(p).normalize("NFC").toLowerCase();
      const wanted = base(norm);
      const twin = this.vault.listMarkdownPaths().find((p) => p !== norm && base(p) === wanted);
      if (twin !== undefined) {
        return { error: `gleichnamige Notiz existiert schon: "${twin}" — ergaenze sie mit append/replace oder waehle einen anderen Titel` };
      }
    }
    if (mode !== "create" && !exists) return { error: `nicht gefunden: "${norm}" — nutze create` };
    const stood = exists ? await this.current(norm) : "";
    if (kind !== null) return this.prepareFile(kind, { asked, norm, mode, exists }, content, stood);
    content = normalizeNewText(content, mode === "replace" ? stood : "");

    // Effektiver Inhalt, EINMAL berechnet: append ergaenzt ggf. einen fuehrenden
    // Zeilenumbruch. Vorschau (ConfirmWritePort.newText) und der tatsaechliche
    // Schreib-Call unten verwenden exakt denselben Wert — sonst zeigt das Modal
    // etwas anderes an, als am Ende landet (Spec-Invariante: approved == written).
    const plain = mode === "append" && !content.startsWith("\n") ? `\n${content}` : content;
    // Text aus dem Modell bleibt in der Notiz Text; was dort schon stand, bleibt, wie es ist.
    const asText = (text: string, note: string): string => (mode === "append" ? foreignPiece(norm, text, { before: note }) : editedNoteText(norm, note, text, "foreign"));
    const effective = asText(plain, stood);

    const blind = this.blindUnderGrant(norm, mode, stood, effective);
    return { asked, norm, mode, exists, plain, effective, toMemory: this.memoryAfterReading(norm), asText, ...(blind === undefined ? {} : { blind }) };
  }

  /** Was eine Freigabe an einer Notiz nicht deckt: neue Netzadressen (die Notiz lädt sie beim Öffnen) und das Ersetzen von Text, den Koda nicht (ganz) gelesen hat. Ohne Lese-Protokoll gilt nichts als gelesen. Im Koda-Ordner bleibt es frei. */
  private blindUnderGrant(path: string, mode: WriteMode, stood: string, next: string): Prepared["blind"] {
    if (this.policy(path, mode) !== "confirm" || !this.granted(path)) return undefined;
    const newRefs = addedRefs(stood, next);
    const replaces = mode === "replace";
    const unread = replaces && this.opts.seen?.has(path) !== true;
    const truncated = replaces && kappeLesen(stood, this.opts.rahmen ?? RAHMEN_STANDARD) !== stood;
    return unread || truncated || newRefs.length > 0 ? { truncated, unread, newRefs } : undefined;
  }

  /** Darf dieser Pfad ohne Rückfrage geschrieben werden, weil der Nutzer es freigegeben hat? */
  private granted(path: string): boolean {
    return this.opts.folderGrants?.allows(path) === true;
  }

  private structuredDeps(): StructuredDeps {
    return { parseYaml: this.opts.parseYaml ?? parseYaml, exists: (path) => this.vault.exists(path) };
  }

  /** `.canvas` und `.base`: ganz, geprüft und ohne die Umschreibungen für Notizen. */
  private async prepareFile(kind: StructuredKind, at: Pick<Prepared, "asked" | "norm" | "mode" | "exists">, content: string, stood: string): Promise<Prepared | { error: string }> {
    const r = await prepareStructured(kind, content, stood, this.structuredDeps());
    if (!r.ok) return { error: r.error };
    const truncated = at.mode === "replace" && kappeLesen(stood, this.opts.rahmen ?? RAHMEN_STANDARD) !== stood;
    const unread = at.mode === "replace" && at.exists && this.opts.seen !== undefined && !this.opts.seen.has(at.norm);
    return {
      ...at, plain: r.quieted ? content : r.text, effective: r.text, toMemory: this.memoryAfterReading(at.norm), asText: (text) => text,
      structured: { kind, newRefs: r.newRefs, newImages: r.newImages, steers: r.steers, notes: r.notes, truncated, unread },
    };
  }

  /** Was die Freigabe ausdrücklich nennt. */
  private effectOf(p: Prepared): string {
    const s = p.structured;
    return [
      ...(p.toMemory ? [t("confirm.memory.afterReading")] : []),
      ...(s !== undefined && s.newRefs.length > 0 ? [t("confirm.newRefs", s.newRefs.map(markedPath).join(", "))] : []),
      ...(p.blind !== undefined && p.blind.newRefs.length > 0 ? [t("confirm.newRefs", p.blind.newRefs.map(markedPath).join(", "))] : []),
      ...(s !== undefined && s.newImages.length > 0 ? [t("confirm.baseImages", s.newImages.map(markedPath).join(", "))] : []),
      ...(s?.steers === true ? [t("confirm.baseSteers")] : []),
      ...(s?.truncated === true || p.blind?.truncated === true ? [t("confirm.truncated")] : []),
      ...(s?.unread === true || p.blind?.unread === true ? [t("confirm.unread")] : []),
    ].join(" ");
  }

  /** Muss der Nutzer diesen Schreibvorgang bestätigen? Eine Freigabe deckt nie das Gedächtnis nach fremdem Lesen. */
  private needsConfirm(p: Prepared): boolean {
    if (p.toMemory || alwaysAsk(p)) return true;
    if (this.policy(p.norm, p.mode) !== "confirm") return false;
    return p.blind !== undefined || !this.granted(p.norm);
  }

  /** Was das Fenster für diesen Pfad zur Freigabe anbietet; steuernde Dateien bekommen nichts. */
  private offers(path: string): { offerFolder?: string; offerVault?: boolean } {
    const grants = this.opts.folderGrants;
    if (grants === undefined) return {};
    return {
      ...(grants.grantable(path) ? { offerFolder: vaultDirname(path) } : {}),
      ...(grants.vaultGrantable(path) ? { offerVault: true } : {}),
    };
  }

  /** Nur was angeboten war, wird freigegeben. */
  private grantChosen(verdict: { grantFolder?: boolean; grantVault?: boolean }, offered: { offerFolder?: string; offerVault?: boolean }, path: string): void {
    if (offered.offerFolder !== undefined && verdict.grantFolder === true) this.opts.folderGrants?.grant(path);
    if (offered.offerVault === true && verdict.grantVault === true) this.opts.folderGrants?.grantVault();
  }

  private requestFor(p: Prepared, oldText: string): WriteFileRequest {
    const effect = this.effectOf(p);
    const kind = p.structured?.kind;
    return {
      kind: "write", path: p.norm, mode: p.mode, oldText, newText: p.effective, ...(p.mode === "replace" ? { scope: { kind: "file" as const } } : {}),
      ...(effect === "" ? {} : { effect }), ...asTextHint(p.plain, p.effective),
      // Eine Auswahl aus der Prüfung läuft durch dieselbe Formatprüfung.
      ...(kind === undefined ? {} : { check: (text: string) => structuredProblem(kind, text, this.structuredDeps()) }),
    };
  }

  private async write(path: string, content: string, mode: string): Promise<ToolOutcome> {
    if (mode !== "create" && mode !== "append" && mode !== "replace") {
      return { ok: false, error: `mode muss create|append|replace sein, war: "${mode}"` };
    }
    const p = await this.prepare(path, content, mode, READ_EXTENSIONS);
    if ("error" in p) return { ok: false, error: p.error };
    const { asked, norm, exists, effective, toMemory, asText } = p;

    let approved = effective;
    let note = "";
    let feedback = "";
    // Der Stand, den die Prüfung gezeigt hat: ein Ersetzen schreibt nur über genau ihn (zwischen Zeigen und Schreiben liegt Nutzerzeit).
    let shown: string | undefined;
    // Seit dem Lesen Angehängtes (etwa in eine Sammelnotiz) stünde nicht im neuen Text und ginge verloren.
    const known = mode === "replace" && exists ? this.opts.seen?.get(norm) : undefined;
    if (known !== undefined && !sameNoteText(await this.current(norm), known)) return { ok: false, error: CHANGED_SINCE_READ };
    if (this.needsConfirm(p)) {
      const oldText = exists ? await this.current(norm) : "";
      const offer = mode !== "replace" && !toMemory && !alwaysAsk(p);
      const offered = offer ? this.offers(norm) : {};
      const verdict = await this.ask({ ...this.requestFor(p, oldText), ...offered });
      if (!verdict.ok) return verdict;
      this.grantChosen(verdict, offered, norm);
      // Eine Auswahl aus der Prüfung ist ein anderer Text als der gezeigte, und angehängt wird an den Stand von jetzt.
      approved = verdict.marked ? verdict.text ?? effective : asText(verdict.text ?? effective, mode === "append" ? await this.current(norm) : oldText);
      note = verdict.note;
      feedback = verdict.feedback;
      if (p.structured !== undefined && approved !== effective) {
        const broken = structuredProblem(p.structured.kind, approved, this.structuredDeps());
        if (broken !== null) return { ok: false, error: broken };
      }
      if (mode === "replace") {
        if (!sameNoteText(await this.current(norm), oldText)) return { ok: false, error: CHANGED_MEANWHILE };
        shown = oldText;
      }
    }

    // Ein Anhängen führt den gemerkten Stand nur nach, wenn davor nichts Fremdes dazugekommen war, sonst sähe das nächste Ersetzen es als gelesen an.
    const unchangedBefore = mode !== "append" || (known === undefined && await this.stillSeen(norm));
    if (mode === "create") await this.vault.create(norm, approved);
    else if (mode === "append") await this.vault.append(norm, approved);
    else await this.vault.overwrite(norm, approved, shown ?? known);
    // Geschrieben ist geschrieben: ein Fehler beim Nachlesen darf keinen zweiten Versuch auslösen.
    if (unchangedBefore && (mode === "create" || this.opts.seen?.has(norm) === true)) {
      const after = await this.current(norm).catch(() => null);
      if (after !== null) this.opts.seen?.set(norm, after);
    }
    const hints = (p.structured?.notes ?? []).map((n) => `\n${n}`).join("");
    return { ok: true, content: `geschrieben: ${norm} (${mode})${VaultTools.renamedNote(asked, norm)}${note}${hints}${await this.crewFindings(norm)}${feedback}` };
  }

  /** Mehrere Notizen anlegen oder ergänzen: erst alle prüfen, dann EINE Freigabe für die, die eine brauchen, dann nacheinander schreiben. Ein Abbruch der Freigabe schreibt nichts. */
  private async writeNotes(raw: unknown): Promise<ToolOutcome> {
    if (!Array.isArray(raw) || raw.length === 0) return { ok: false, error: "notes fehlt: eine Liste aus {path, content, mode}" };
    if (raw.length > BATCH_MAX) return { ok: false, error: `höchstens ${BATCH_MAX} Notizen je Aufruf, es waren ${raw.length} — teile die Liste` };
    const ready: Prepared[] = [];
    const refused: string[] = [];
    const paths = new Set<string>();
    const names = new Set<string>();
    for (const item of raw) {
      const o = (typeof item === "object" && item !== null ? item : {}) as Record<string, unknown>;
      const label = str(o.path) === "" ? "(ohne Pfad)" : str(o.path);
      const mode = str(o.mode);
      if (mode !== "create" && mode !== "append") {
        refused.push(`✗ ${label}: mode muss create|append sein, war: "${mode}" — ersetzen geht einzeln mit write_note`);
        continue;
      }
      let p: Prepared | { error: string };
      try {
        p = await this.prepare(str(o.path), str(o.content), mode);
      } catch (e) {
        p = { error: errorMessage(e) };
      }
      if ("error" in p) { refused.push(`✗ ${label}: ${p.error}`); continue; }
      const key = p.norm.normalize("NFC").toLowerCase();
      const name = baseName(p.norm).normalize("NFC").toLowerCase();
      if (paths.has(key) || (p.mode === "create" && names.has(name))) { refused.push(`✗ ${label}: dieselbe oder eine gleichnamige Notiz steht schon in diesem Aufruf`); continue; }
      paths.add(key);
      if (p.mode === "create") names.add(name);
      ready.push(p);
    }
    if (ready.length === 0) return { ok: false, error: `nichts geschrieben:\n${refused.join("\n")}` };

    const asking = ready.filter((p) => this.needsConfirm(p));
    let chosen = ready;
    if (asking.length > 0) {
      if (this.opts.confirmBatch === undefined) return { ok: false, error: "diese Notizen brauchen die Bestätigung des Nutzers, und die ist hier nicht möglich" };
      const items: WriteFileRequest[] = [];
      for (const p of asking) {
        const offerVault = !p.toMemory && !alwaysAsk(p) && this.opts.folderGrants?.vaultGrantable(p.norm) === true;
        items.push({ ...this.requestFor(p, p.exists ? await this.current(p.norm) : ""), ...(offerVault ? { offerVault } : {}) });
      }
      const answer = await this.opts.confirmBatch(items, ready.filter((p) => !asking.includes(p)).map((p) => p.norm));
      if (answer === null || answer.chosen.length === 0) return { ok: false, error: "vom Nutzer abgelehnt — nichts geschrieben" };
      if (answer.grantVault === true && items.every((i) => i.offerVault === true)) this.opts.folderGrants?.grantVault();
      const selected = new Set(answer.chosen);
      const dropped = new Set(asking.filter((_, i) => !selected.has(i)));
      for (const p of dropped) refused.push(`✗ ${p.norm}: vom Nutzer abgewählt`);
      chosen = ready.filter((p) => !dropped.has(p));
    }

    const done: string[] = [];
    for (const p of chosen) {
      if (this.opts.signal?.()?.aborted === true) { refused.push(`✗ ${p.norm}: abgebrochen, nicht geschrieben`); continue; }
      try {
        // Zwischen Prüfen und Schreiben liegt Nutzerzeit.
        if ((await this.vault.exists(p.norm)) !== p.exists) { refused.push(`✗ ${p.norm}: hat sich seit dem Vorschlag geändert, nicht geschrieben`); continue; }
        if (p.mode === "create") await this.vault.create(p.norm, p.effective);
        else await this.vault.append(p.norm, p.asText(p.plain, await this.current(p.norm)));
      } catch (e) {
        refused.push(`✗ ${p.norm}: ${errorMessage(e)}`);
        continue;
      }
      // Ab hier ist geschrieben: ein Fehler beim Zurücklesen ändert daran nichts.
      const header = headerOf(await this.current(p.norm).catch(() => ""));
      // Der Kopf einer ergänzten Notiz ist fremder Inhalt wie bei `read_note`.
      if (header !== "" && p.mode === "append") this.foreignRead = true;
      done.push(`✓ ${p.norm} (${p.mode})${VaultTools.renamedNote(p.asked, p.norm)}${await this.crewFindings(p.norm)}${header === "" ? "" : `\n${header}`}`);
    }
    const report = [`geschrieben: ${done.length} von ${raw.length}`, ...done, ...refused].join("\n");
    return done.length === 0 ? { ok: false, error: report } : { ok: true, content: report };
  }

  /** Verschieben und Umbenennen — fuer Obsidian dieselbe Operation, fuer den Nutzer nicht.
   *
   *  Reihenfolge ist hier Sicherheit, nicht Stil: erst planen (beide Pfade durch den Guard,
   *  Gleichheit raus), dann Existenz pruefen, dann fragen, dann schreiben. Wer die Freigabe
   *  vor die Existenzpruefung zieht, laesst den Nutzer einen Vorgang bestaetigen, der
   *  danach an einer Kleinigkeit scheitert — und gewoehnt ihn daran, Modale wegzuklicken. */
  private async moveNote(source: string, destination: string): Promise<ToolOutcome> {
    // Das Ziel ist ein vom Modell erfundener Name; die Quelle ist vorhanden und bleibt. Vor `planMove`, damit auch die Gleichheit
    // von Quelle und Ziel am bereinigten Namen gemessen wird.
    const askedDestination = resolveNotePath(destination, READ_EXTENSIONS);
    const plan = planMove(source, this.safePath(askedDestination));
    if (!(await this.vault.exists(plan.source))) {
      return { ok: false, error: `nicht gefunden: "${plan.source}"` };
    }
    // Ein belegtes Ziel wird gemeldet, nie ueberschrieben: ein Move, der still eine fremde
    // Notiz ersetzt, ist Datenverlust mit Erfolgsmeldung.
    if (await this.vault.exists(plan.destination)) {
      return { ok: false, error: `existiert schon: "${plan.destination}" — Ziel ist belegt` };
    }

    const toMemory = this.memoryAfterReading(plan.destination);
    // Eine Freigabe deckt ein Verschieben nur, wenn Quelle UND Ziel darin liegen.
    const covered = this.granted(plan.source) && this.granted(plan.destination);
    if (toMemory || (!covered && movePolicy(plan.source, plan.destination, this.opts.kodaFolder(), this.opts.libraryFolder?.() ?? null) === "confirm")) {
      const req: MoveRequest = {
        kind: "move",
        path: plan.source,
        destination: plan.destination,
        rename: plan.kind === "rename",
        backlinks: this.vault.backlinkCount(plan.source),
      };
      // Die Quelle ist die Memory-Datei genau dann, wenn die Schreibregel sie frei schreiben laesst, aber das Ersetzen (`replace`) fragt:
      // dieselbe Entscheidung wie in `movePolicy`, kein zweiter Pfadvergleich. Skills und Arbeiten fragen schon ohne Modus.
      if (this.policy(plan.source) === "free" && this.policy(plan.source, "replace") === "confirm") {
        req.effect = t("confirm.move.memoryEffect");
      }
      if (toMemory) req.effect = t("confirm.memory.afterReading");
      // Angeboten wird nur, wenn weder Quelle noch Ziel Koda steuern; der Ordner ist der des Ziels.
      const offered = !toMemory && this.opts.folderGrants?.vaultGrantable(plan.source) === true && this.opts.folderGrants.vaultGrantable(plan.destination) ? this.offers(plan.destination) : {};
      const verdict = await this.ask({ ...req, ...offered });
      if (!verdict.ok) return verdict;
      this.grantChosen(verdict, offered, plan.destination);
    }

    // `renameFile` wartet, solange Obsidians Dialog „Update links“ offen ist, und kennt kein Abbruchsignal: Stopp löst den Aufruf hier, die Datei ist dann schon verschoben.
    const signal = this.opts.signal?.();
    if (signal?.aborted) return { ok: false, error: `abgebrochen, nicht verschoben: ${plan.source}` };
    const moving = this.vault.move(plan.source, plan.destination);
    if (signal !== undefined) {
      const stopped = await Promise.race([
        moving.then(() => false),
        new Promise<boolean>((resolve) => {
          if (signal.aborted) resolve(true);
          else signal.addEventListener("abort", () => resolve(true), { once: true });
        }),
      ]);
      if (stopped) {
        moving.catch(() => undefined);
        // Der Zustand wird gemessen, nicht angenommen: ein späteres Scheitern von `renameFile` ließe die Datei an der Quelle.
        const moved = !(await this.vault.exists(plan.source)) && (await this.vault.exists(plan.destination));
        if (!moved) return { ok: false, error: `abgebrochen: ${plan.source} → ${plan.destination} — Zustand unklar, bitte prüfen, wo die Datei liegt` };
        return { ok: false, error: `abgebrochen: ${plan.source} → ${plan.destination} — die Datei ist verschoben, Obsidian hat die Verweise noch nicht nachgezogen (Dialog „Update links“ offen)` };
      }
    } else await moving;
    const read = this.opts.seen?.get(plan.source);
    this.opts.seen?.delete(plan.source);
    if (read !== undefined) this.opts.seen?.set(plan.destination, read);
    const verb = plan.kind === "rename" ? "umbenannt" : "verschoben";
    return { ok: true, content: `${verb}: ${plan.source} → ${plan.destination}${VaultTools.renamedNote(askedDestination, plan.destination)}` };
  }

  /** Loeschen fragt IMMER — auch im Koda-Ordner, wo Schreiben frei ist.
   *
   *  Der raeumliche Freibrief begruendet sich damit, dass Kodas eigener Kram den Vault des
   *  Nutzers nicht beruehrt. Beim Loeschen traegt das nicht: die Wirkung ist dieselbe, egal
   *  wo die Datei liegt, und sie ist die einzige, die nichts hinterlaesst, woran man sie
   *  bemerken koennte. Dieselbe Ueberlegung wie bei `write_skill` — Wirkung schlaegt Ort. */
  private async deleteNote(path: string): Promise<ToolOutcome> {
    const norm = resolveNotePath(path, READ_EXTENSIONS);
    if (!(await this.vault.exists(norm))) return { ok: false, error: `nicht gefunden: "${norm}"` };

    const verdict = await this.ask({
      kind: "delete", path: norm, backlinks: this.vault.backlinkCount(norm),
    });
    if (!verdict.ok) return verdict;

    await this.vault.trash(norm);
    return { ok: true, content: `in den Papierkorb gelegt: ${norm}` };
  }

  /** Skills schreibt das Plugin, nicht das Modell: Pfad und Frontmatter entstehen hier,
   *  damit sie strukturell nicht kaputt sein koennen. Kein append — an Verhaltens-
   *  anweisungen anzuhaengen produziert Widerspruchsmengen statt Skills. */
  private async writeSkill(name: string, description: string, body: string, mode: string): Promise<ToolOutcome> {
    if (mode !== "create" && mode !== "replace") {
      return { ok: false, error: `mode muss create|replace sein, war: "${mode}"` };
    }
    // Vor allem anderen und vor dem Confirm: die Vorschau zeigt, was geschrieben wird.
    const decBody = decodeByteTokens(body);
    if (!decBody.ok) return { ok: false, error: decBody.error };
    const decDesc = decodeByteTokens(description);
    if (!decDesc.ok) return { ok: false, error: decDesc.error };
    body = decBody.text;
    description = decDesc.text;
    const stripped = sanitizeSkillName(name);
    if (stripped === "") return { ok: false, error: "name fehlt oder besteht nur aus unerlaubten Zeichen" };
    // Der Name kommt vom Modell und wird ein Dateiname: durch die Richtlinie (ersetzt statt zu loeschen: „Plan: Q1“ wird „Plan — Q1“). `sanitizeSkillName`
    // bleibt die Vorpruefung (ein Name nur aus unerlaubten Zeichen ist ein Fehler, kein Skill namens „---“) und der Rueckfall ohne die Option.
    const policy = this.opts.safeName;
    const clean = policy === undefined ? stripped : policy(`${name.replace(/\.md$/i, "")}.md`, "file").replace(/\.md$/i, "").replace(/\s+/g, " ").trim();
    const desc = oneLine(normalizeModelChars(description));
    if (desc === "") return { ok: false, error: "description fehlt — sie erklaert dem Nutzer, was sich kuenftig aendert" };

    const path = skillPath(this.opts.kodaFolder(), clean);
    const exists = await this.vault.exists(path);
    if (mode === "create" && exists) return { ok: false, error: `Skill existiert schon: "${clean}" — nutze replace` };
    if (mode === "replace" && !exists) return { ok: false, error: `Skill nicht gefunden: "${clean}" — nutze create` };

    // `replace` schreibt das Frontmatter neu — ein vom Nutzer gesetzter Pin darf dabei nicht
    // verloren gehen, sonst verschwaende der Skill beim naechsten Gespraech aus dem Prompt.
    const oldRaw = exists ? await this.vault.read(path) : "";
    body = normalizeNewText(body, oldRaw);
    const old = exists ? parseSkill(clean, oldRaw) : null;
    const pinned = old !== null && old.ok && old.skill.pinned;
    const fm: Record<string, string> = pinned ? { description: desc, enabled: "true", pinned: "true" } : { description: desc, enabled: "true" };
    const plain = `${serializeFrontmatter(fm, pinned ? ["description", "enabled", "pinned"] : ["description", "enabled"])}\n${body.trim()}\n`;
    const content = editedNoteText(path, oldRaw, plain, "foreign");

    // Die Policy wird gefragt, obwohl die Antwort hier feststeht: die Grenze gehoert
    // an EINE Stelle, und diese Zeile bricht auffaellig, wenn sie dort je wegfaellt.
    let approved = content;
    let note = "";
    let feedback = "";
    let shown: string | undefined;
    if (this.policy(path) === "confirm") {
      const oldText = exists ? await this.current(path) : "";
      const verdict = await this.ask({
        kind: "write", path, mode, oldText, newText: content, effect: desc, ...asTextHint(plain, content), ...(mode === "replace" ? { scope: { kind: "file" as const } } : {}),
        // Wer in der Prüfung die Beschreibung abwählt, bekäme einen Skill, der nicht mehr lädt.
        check: (text) => (parseSkill(clean, text).ok ? null : t("confirm.review.skillBroken")),
      });
      if (!verdict.ok) return verdict;
      approved = verdict.marked ? verdict.text ?? content : editedNoteText(path, oldText, verdict.text ?? content, "foreign");
      note = verdict.note;
      feedback = verdict.feedback;
      if (mode === "replace") {
        if (!sameNoteText(await this.current(path), oldText)) return { ok: false, error: CHANGED_MEANWHILE };
        shown = oldText;
      }
    }

    if (mode === "create") await this.vault.create(path, approved);
    else await this.vault.overwrite(path, approved, shown);
    return { ok: true, content: `Skill geschrieben: ${path}${note}${feedback}` };
  }

  private policy(path: string, mode?: WriteMode): WriteDecision {
    return writePolicy(path, this.opts.kodaFolder(), mode, this.opts.libraryFolder?.() ?? null);
  }

  /** Eigene Skills, dahinter die gemeinsamen; bei Namensgleichheit (Groß/klein egal) gewinnt der eigene. */
  private skillFiles(): { path: string; name: string }[] {
    const paths = [...this.vault.listMarkdownPaths()].sort((a, b) => (a < b ? -1 : 1));
    const own = joinVaultPath(this.opts.kodaFolder(), SKILLS_SUBFOLDER);
    const files = paths.filter((p) => isInFolder(p, own, { recursive: false, ignoreCase: true }))
      .map((path) => ({ path, name: path.slice(own.length + 1).replace(/\.md$/i, "") }));
    const library = this.opts.libraryFolder?.();
    if (library === undefined) return files;
    const shared = joinVaultPath(libraryBase(library), SHARED_SKILLS_SUBFOLDER);
    const taken = new Set(files.map((f) => f.name.toLowerCase()));
    for (const path of paths) {
      const name = libraryEntryName(path, shared, { skillFolders: true });
      if (name !== null && !taken.has(name.toLowerCase())) { taken.add(name.toLowerCase()); files.push({ path, name }); }
    }
    return files;
  }

  /** Der Body eines Skills aus `<Koda-Ordner>/Skills/` — die zweite Stufe des Skill-Ladens.
   *  Gelesen wird ausschliesslich unter `Skills/` und flach: der Name wird nie zum Pfad, er
   *  wird gegen die Dateiliste des Ordners aufgeloest (ohne Beachtung der Gross-/Kleinschreibung,
   *  wie `writePolicy`). Gepinnte Skills liefern ihren Body trotzdem — idempotent, das Modell
   *  muss nicht wissen, welche schon im Prompt stehen. */
  private async loadSkill(name: string): Promise<ToolOutcome> {
    const ref = cleanSkillRef(name);
    if (ref === null) return { ok: false, error: `Ungueltiger Skill-Name: "${name}" — nur der Name aus der Liste unter ## Skills, ohne Pfad.` };
    const files = this.skillFiles();
    const byPath = new Map(files.map((f) => [f.path, f.name]));
    const nameOf = (p: string): string => byPath.get(p) ?? "";
    const hit = files.find((f) => f.name.toLowerCase() === ref.toLowerCase())?.path;
    const available = async (): Promise<string> => {
      const names: string[] = [];
      for (const { path: p } of files) {
        const r = parseSkill(nameOf(p), noteForModel(p, await this.vault.read(p).catch(() => "")));
        if (r.ok && (this.opts.skillMode?.(r.skill.name) ?? (r.skill.enabled ? "beschreibung" : "aus")) !== "aus") names.push(r.skill.name);
      }
      return names.length === 0 ? "keine" : names.sort().join(", ");
    };
    if (hit === undefined) return { ok: false, error: `Skill nicht gefunden: "${ref}". Verfuegbar: ${await available()}` };
    const parsed = parseSkill(nameOf(hit), noteForModel(hit, await this.vault.read(hit)));
    if (!parsed.ok) return { ok: false, error: `Skill "${ref}" hat keine description im Frontmatter und ist damit nicht aktiv.` };
    // Der effektive Stand gewinnt ueber das Frontmatter: ein im Tab eingeschalteter Skill mit `enabled: false`
    // ist erreichbar, ein im Tab abgeschalteter nicht.
    const mode = this.opts.skillMode?.(parsed.skill.name) ?? null;
    if (mode === "aus") return { ok: false, error: `Skill "${ref}" ist abgeschaltet (in diesem Gespraech oder im gewaehlten Arbeitsprofil). Verfuegbar: ${await available()}` };
    if (mode === null && !parsed.skill.enabled) return { ok: false, error: `Skill "${ref}" ist abgeschaltet (enabled: false). Verfuegbar: ${await available()}` };
    const { name: skillName, description, body } = parsed.skill;
    const content = body === "" ? `### ${skillName}\n${description}` : `### ${skillName}\n${description}\n\n${body}`;
    const outcome: TracedOutcome = { ok: true, content, paths: [hit] };
    return outcome;
  }

  private async saveMemory(text: string): Promise<ToolOutcome> {
    if (text.trim() === "") return { ok: false, error: "text fehlt" };
    // Meist ohne Confirm: deshalb direkt vor dem Schreiben dekodieren, auch vor der Rueckfrage nach fremdem Lesen.
    const decoded = decodeByteTokens(text);
    if (!decoded.ok) return { ok: false, error: decoded.error };
    text = normalizeModelChars(decoded.text);
    // Abweichung vom Brief: LLM-Text kann eingebettete Zeilenumbrueche enthalten;
    // appendMemoryLine setzt genau EINE Zeile pro Eintrag voraus (Bullet-Format).
    // Ein bloßes trim() liesse Folgezeilen als nicht-Bullet-Text im Memory-File
    // landen. Daher innere Zeilenumbrueche (+ das sie umgebende Whitespace) auf
    // ein Leerzeichen kollabieren.
    const path = joinVaultPath(this.opts.kodaFolder(), MEMORY_FILE);
    const plain = oneLine(text), clean = foreignPiece(path, plain);
    const read = async (): Promise<string> => ((await this.vault.exists(path)) ? this.current(path) : "");
    // Ein leerer Koda-Ordner enthaelt nichts: dann ist `Memory.md` an der Wurzel eine Datei des Nutzers und wird wie jede andere nur mit Rueckfrage ergaenzt.
    if (this.foreignRead || this.policy(path) === "confirm") {
      const old = await read();
      const next = appendMemoryLine(old, clean, this.opts.today(), t("memory.header"));
      const added = next.startsWith(old) ? next.slice(old.length) : next;
      const verdict = await this.ask({ kind: "write", path, mode: "append", oldText: old, newText: added, ...(this.foreignRead ? { effect: t("confirm.memory.afterReading") } : {}), ...asTextHint(plain, clean) });
      if (!verdict.ok) return verdict;
    }
    // Nach der Rueckfrage neu gelesen: angehaengt wird an den Stand von jetzt. Geschrieben wird nur ueber genau diesen Stand; aendert er sich dazwischen, neu lesen.
    for (let attempt = 1; ; attempt++) {
      const exists = await this.vault.exists(path);
      const old = exists ? await this.current(path) : "";
      try {
        const next = appendMemoryLine(old, clean, this.opts.today(), t("memory.header"));
        // Fehlt die Datei, anlegen statt ersetzen: `create` überschreibt nie, ein inzwischen entstandener Stand wirft und wird neu gelesen.
        if (exists) await this.vault.overwrite(path, next, old);
        else await this.vault.create(path, next);
        break;
      } catch (error) {
        if (!worthRetry(error) || attempt >= 3) throw error;
      }
    }
    return { ok: true, content: `gemerkt: ${clean}` };
  }

  /** Ordnerinhalt in EINEM Aufruf. Die Kappung liegt vor dem Frontmatter-Holen: gezaehlt
   *  wird ueber die Pfadliste (billig), geholt nur fuer die Zeilen, die auch erscheinen. */
  private async listNotes(folder: string, recursive: boolean, fields: string[], depth: number, whereRaw?: unknown, offset = 0): Promise<ToolOutcome> {
    const norm = resolveFolderPath(folder);
    const where = parseWhere(whereRaw);
    if (!where.ok) return { ok: false, error: where.error };
    const all = this.vault.listMarkdownPaths();
    const folders = this.vault.listFolderPaths();
    // Ein Ordner ohne Notiz ist ein Befund, kein Fehler — nur ein Ordner, den es nicht gibt,
    // ist einer. Erst die Ordnerliste macht die beiden unterscheidbar.
    if (!folderExists(all, folders, norm)) {
      return { ok: false, error: formatEmptyFolder(norm, suggestFolders(all, norm), true) };
    }
    const inFolder = collectFolderNotes(all, norm, recursive);
    // Der Filter wirkt VOR der Kappung: „N von M“ zählt die gefilterte Menge, sonst meldete die
    // Warnung eine Vollständigkeit, die der Filter längst durchlöchert hat.
    const filtered = where.clauses.length > 0;
    const paths = filtered ? inFolder.filter((p) => matchesWhere(this.vault.frontmatterOf(p), where.clauses)) : inFolder;
    const max = Math.max(1, this.opts.listMaxRows());
    const shown = paths.slice(offset, offset + max);
    const rows = shown.map((p) => ({ path: p, fields: pickFields(this.vault.frontmatterOf(p), fields) }));
    const otherAll = this.vault.listOtherReadablePaths?.() ?? [];
    // Unterordner-Zählung, Baum und Weitere Dateien kennen den Filter nicht: mit Filter weggelassen,
    // statt ungefilterte Zahlen neben einer gefilterten Liste zu zeigen.
    const subfolders = filtered ? [] : collectSubfolders(all, folders, norm, recursive, otherAll);
    const others = filtered ? [] : collectFolderNotes(otherAll, norm, recursive);
    // Tiefe 1 ist die Unterordner-Zeile, die es schon gibt — ein Baum lohnt erst ab 2. Er
    // teilt sich die Zeilengrenze mit der Notizliste: beides landet im selben Kontextfenster.
    const tree = depth >= 2 && !filtered ? renderTreeBlock(collectFolderTree(all, folders, norm, depth, max), depth) : undefined;
    const outcome: TracedOutcome = {
      ok: true,
      content: formatListResult({ folder: norm, recursive, total: paths.length, offset, rows, subfolders, subfolderMax: max, tree, others, filter: filtered ? describeWhere(where.clauses) : undefined }),
      paths: [...shown, ...others],
    };
    return outcome;
  }

  private getWorkspace(radius: number): ToolOutcome {
    const ws = this.opts.workspace;
    if (ws === undefined) return { ok: false, error: "Arbeitsplatz nicht verfügbar: kein Zugriff auf den Workspace." };
    const snap = ws.snapshot();
    if (snap.active !== null && snap.active.selection !== "") this.opts.shownSelections?.add(selectionKey(snap.active.path, snap.active.selection));
    const fmMax = this.opts.contextFrontmatterChars?.() ?? DEFAULT_SETTINGS.contextFrontmatterChars;
    const outcome: TracedOutcome = {
      ok: true,
      content: renderWorkspaceReport(snap, ws.linesAround(radius), this.opts.lang?.() ?? "de", fmMax),
      paths: [...(snap.active === null ? [] : [snap.active.path]), ...snap.tabs.map((tab) => tab.path)],
    };
    return outcome;
  }

  /** Invariante „Vorschau == geschriebener Inhalt": Pfad und Markierung werden VOR dem Modal
   *  gelesen und NACH der Bestaetigung erneut geprueft. Zwischen beiden liegt Nutzerzeit. */
  private async editActiveNote(path: string, mode: string, text: string): Promise<{ ok: true; content: string; path: string; feedback: string } | { ok: false; error: string }> {
    const ed = this.opts.editor;
    if (ed === undefined) return { ok: false, error: "Kein Editor verfügbar." };
    if (mode !== "replace_selection" && mode !== "insert_at_cursor") {
      return { ok: false, error: `unbekannter Modus: ${mode} — erlaubt sind replace_selection und insert_at_cursor` };
    }
    const decoded = decodeByteTokens(text);
    if (!decoded.ok) return { ok: false, error: decoded.error };
    text = decoded.text;
    const target = resolveNotePath(path);
    const active = ed.path();
    if (active === null) return { ok: false, error: "Keine aktive Notiz mit Editor im Hauptbereich — nichts geschrieben." };
    // Case-insensitiv wie writePolicy: ein vom Modell leicht anders grossgeschriebener Pfad
    // ("notes/plan.md" gegen "Notes/Plan.md") ist dieselbe Notiz, kein Wechsel. Ab hier gilt der Pfad der aktiven Notiz, nicht die Schreibweise des Modells (Opus-Review B2):
    // Speichern und Sichern vergleichen genau.
    if (active.toLowerCase() !== target.toLowerCase()) {
      return { ok: false, error: `Aktiv ist inzwischen eine andere Notiz, nicht ${target} — nichts geschrieben.` };
    }
    // Vor der Rückfrage: Bestätigen hülfe hier nicht.
    const inReading = `${active} ist in der Leseansicht offen, dort gibt es keine Schreibmarke — nichts geschrieben. Den Nutzer bitten, in die Bearbeitungsansicht zu wechseln; ans Ende der Notiz schreibt write_note mit mode append.`;
    if (ed.reading?.() === true) return { ok: false, error: inReading };
    const old = mode === "replace_selection" ? ed.selection() : "";
    if (mode === "replace_selection" && old === "") {
      return { ok: false, error: "Keine Markierung im Editor — für replace_selection muss Text markiert sein." };
    }
    // Der Rand der Markierung (Zeilenumbrueche davor und danach) gehoert der Notiz, nicht dem Modell: ohne ihn verschwindet die Leerzeile hinter dem Ersatz und die Folgezeile
    // haengt an Tabelle oder Liste (gemessen 2026-12-02, 10 von 10 Laeufen). Vor der Rueckfrage, damit die Vorschau das Geschriebene zeigt.
    text = normalizeNewText(text, old);
    const rand = splitSelectionAffix(old);
    if (rand.lead !== "" || rand.trail !== "") text = rand.lead + splitSelectionAffix(text).core + rand.trail;
    // Text aus dem Modell bleibt in der Notiz Text; was in der Markierung schon stand, bleibt. Der Rand zählt mit und wird beim Schreiben noch einmal gelesen.
    const replaces = mode === "replace_selection";
    const asText = (piece: string, around: TextAround | undefined): string => foreignPiece(active, piece, { ...around, ...(replaces ? { keep: old } : {}) });
    const plain = text;
    text = asText(plain, ed.around?.(replaces ? "selection" : "cursor"));
    let marked = false;
    const toMemory = this.memoryAfterReading(active);
    let note = "";
    let feedback = "";
    // Eine Freigabe deckt auch hier nur, was das Modell gesehen hat (die Markierung kann seither gewechselt haben) und keine neue Netzadresse.
    const asks = this.policy(active, replaces ? "replace" : "append") === "confirm";
    const newRefs = asks && this.granted(active) ? addedRefs(old, text) : [];
    const unseen = replaces && this.opts.shownSelections?.has(selectionKey(active, old)) !== true;
    if (toMemory || (asks && (!this.granted(active) || unseen || newRefs.length > 0))) {
      const scope = mode === "replace_selection" ? ed.noteScope?.() ?? null : null;
      const req: WriteFileRequest = { kind: "write", path: active, mode: mode === "replace_selection" ? "replace" : "append", oldText: old, newText: text, ...asTextHint(plain, text), ...(scope === null ? {} : { scope }) };
      // Additiv, nur bei insert_at_cursor: WriteRequest.mode bleibt "append" (Wortlaut fuer
      // append-artiges Verhalten), aber das Modal zeigte dafuer "append" an — irrefuehrend fuer
      // eine Einfuegung an der Cursor-Position. Die effect-Zeile steht ZUSAETZLICH ueber der
      // Vorschau, ersetzt sie nicht.
      if (mode === "insert_at_cursor") {
        req.effect = (this.opts.lang?.() ?? "de") === "de"
          ? "wird an der Cursor-Position eingefügt, nicht angehängt"
          : "will be inserted at the cursor position, not appended";
      }
      if (newRefs.length > 0) req.effect = t("confirm.newRefs", newRefs.map(markedPath).join(", "));
      if (toMemory) req.effect = t("confirm.memory.afterReading");
      const verdict = await this.ask(req);
      if (!verdict.ok) return verdict;
      text = verdict.text ?? text;
      marked = verdict.marked;
      note = verdict.note;
      feedback = verdict.feedback;
    }
    // Der Text geht mit zurück: In der Prüfung kann der Nutzer ihn geändert haben, und dann kennt ihn sonst niemand mehr.
    const refused = (why: string): { ok: false; error: string } => ({ ok: false, error: `${why}\n\nNicht geschriebener Text:\n${text}` });
    // Der Stand vor dem Schreiben, VOR den letzten Prüfungen: das Sichern wartet, und danach darf zwischen Prüfen und Schreiben nichts mehr liegen.
    let secured: { done(written?: string | null): Promise<void> } | undefined;
    try {
      secured = await ed.secure?.(active);
    } catch (error) {
      return refused(`Der Stand vor dem Schreiben konnte nicht gesichert werden — nichts geschrieben: ${errorMessage(error)}`);
    }
    // Was Koda in den Editor geschrieben hat: `null` solange nichts, sonst der Editorstand direkt nach dem Schreiben (`undefined`: unbekannt, dann zählt die Platte).
    let written: string | null | undefined = null;
    try {
      // Was daneben steht, kann sich seit der Rückfrage geändert haben: Der Text wird im Zug des Schreibens noch einmal daran gemessen, außer der Nutzer hat ihn selbst bearbeitet.
      const approved = text;
      const r = await ed.write(active, mode === "replace_selection" ? { mode, old } : { mode }, (around) => (text = marked ? approved : asText(approved, around)));
      if (r.kind === "moved") {
        const activeNow = ed.path();
        if (activeNow !== active) return refused(`Aktiv ist inzwischen ${activeNow === null ? "keine Notiz" : "eine andere Notiz"}, nicht ${active} — nichts geschrieben.`);
        return refused(ed.reading?.() === true ? inReading : `${active} wird gerade gewechselt oder geladen — nichts geschrieben. Erneut aufrufen.`);
      }
      if (r.kind === "selection") return refused("Die Markierung hat sich seit dem Aufruf geändert — nichts geschrieben. Erneut aufrufen.");
      if (r.kind === "failed") {
        if (r.wrote) written = undefined;
        return refused(r.why);
      }
      written = r.after;
      if (r.kind === "unsaved") return { ok: false, error: notSavedText(active) };
      return { ok: true, path: active, feedback, content: mode === "replace_selection" ? `Markierung ersetzt (${old.length} → ${text.length} Zeichen) in ${active}${note}` : `${text.length} Zeichen am Cursor eingefügt in ${active}${note}` };
    } finally {
      await secured?.done(written);
    }
  }
}

const str = (v: unknown): string => stringOr(v, "");

/** Der Satz für die Rückfrage, wenn im Text etwas zu Text geworden ist. */
const asTextHint = (plain: string, written: string): { hint?: string } => (plain === written ? {} : { hint: t("confirm.asText") });

/** Eine Zeile aus Modelltext: jeder Leerraum-Lauf mit Zeilenumbruch wird ein Leerzeichen. Frühere Fassung (Regex aus Leerraum, Zeilenumbruch, Leerraum) war auf einem langen Lauf
 *  ohne Zeilenumbruch quadratisch (Fuzz in `tests/linear-fuzz.test.ts`, dort an `formatFieldValue` gemessen, dieselbe Form). */
function oneLine(text: string): string {
  return text.trim().replace(/\s+/g, (run) => (run.includes("\n") ? " " : run));
}
function num(v: unknown, fallback: number): number { return typeof v === "number" && v > 0 ? Math.min(v, 25) : fallback; }

/** Modelle liefern Booleans mal als `true`, mal als `"true"`, mal als `1`/`0`. Tolerant
 *  lesen ist hier richtig: der strenge Weg wuerde einen gemeinten rekursiven Aufruf
 *  still zu einem flachen machen — wieder ein Ergebnis, das vollstaendig aussieht und
 *  keines ist. */
function bool(v: unknown): boolean {
  if (typeof v === "boolean") return v;
  if (typeof v === "string") return v.toLowerCase() === "true";
  if (typeof v === "number") return v === 1;
  return false;
}

/** Versatz von `list_notes`: ganze Zahl ab 0, alles andere gilt als 0. */
const offsetOf = (v: unknown): number => Math.max(0, Math.floor(Number(v)) || 0);

/** `depth` tolerant wie `bool`: Modelle schicken Zahlen auch als String. Fehlend, kaputt
 *  oder kleiner 1 heisst 1 — das bisherige Verhalten, nie ein Fehler. Keine Obergrenze: die
 *  Zeilengrenze kappt den Baum ohnehin, und die Kappung meldet sich in Zeile 1. */
function depthOf(v: unknown): number {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  return Number.isFinite(n) && n >= 1 ? Math.trunc(n) : 1;
}

function strArray(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
}
