// vendored from obsidian-kit@0.175.0, src/apps/koda-agent/core/memory/session.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import { isRecord } from "../../../../kit/is-record";
import { appendJsonl, parseJsonl, serializeJsonlLine, type JsonlParseResult } from "../../../../kit/jsonl";
import { isSessionState } from "../abilities/session";
import { isBaseSnapshot } from "../context/bases";
import type { SessionState } from "../abilities/types";
import { isTurnEditRecord, type LogEntry } from "../agent/types";
import type { Rename } from "../context/selection";
import { isContextAttachment } from "../context/types";
import { readParts, type HandoffPart } from "../chat/input-draft";

/** Anhänge, die zusammengehören (die Zeilen eines Laufs): nach dem ersten gescheiterten schreibt keiner mehr, sonst stünde im Verlauf eine spätere Zeile ohne die frühere. */
export interface AppendChain { broken: boolean }

export interface SessionSink {
  read(path: string): Promise<string | null>;
  write(path: string, data: string): Promise<void>;
  /** `chain` prüft und setzt der Auftrag selbst, wenn er an der Reihe ist: die Zeilen dahinter sind dann schon vorgemerkt. */
  append(path: string, data: string, chain?: AppendChain): Promise<void>;
}

/** Eine Frage, die abgeschickt oder mit „Bearbeiten“ zurückgeholt war und (noch) nicht im Gespräch steht: unterwegs oder in einer Eingabe wartend. */
export interface StoredInput {
  text: string;
  /** So viele Fragen standen im Gespräch, als sie gesichert wurde. Steht dahinter eine mit demselben Text, ist sie gesendet; „Bearbeiten“ sichert sie, bevor es sie aus dem Gespräch nimmt. */
  after: number;
  /** Was davon aus einem anderen Plugin übergeben wurde. */
  parts: HandoffPart[];
  /** Die Auswahl, die zu ihr gehört. `broughtBack`: Sie kam mit der Frage zurück und weicht mit ihr, ganz (`true`) oder nur, was hier steht. */
  state?: SessionState;
  broughtBack?: true | BroughtBack;
  /** Die Notiz, deren offene Marken die Frage ersetzen darf („In der Notiz prüfen“, überarbeiten). */
  revising?: string;
}

/** Was von einer Auswahl mit der Frage zurückkam; Bases mit ihrer `id`. */
export interface BroughtBack { manual: string[]; bases: string[]; off: string[] }

/** Was neben den wartenden Fragen gesichert wird, weil es nicht im Gespräch steht. */
export interface StoredChoices {
  /** Arbeit, Einstellungen und Auswahl, seit sie sich nach der letzten Frage geändert haben. `after`: So viele Fragen standen da im Gespräch. `exact`: gilt nur, wenn es noch genau so viele sind („Bearbeiten“ kürzt es gleich). */
  now?: { after: number; state: SessionState; exact?: true };
  /** Die Abwahl, während Koda das Gespräch auf der Platte gegen ein anderes tauscht: Sie gilt, welches von beiden der Start auch vorfindet. */
  off?: string[];
  /** Umbenannte Notizen, die in der Auswahl früherer Fragen noch unter ihrem alten Pfad stehen, die älteste Umbenennung zuerst. */
  renamed?: LaterRename[];
}
/** `after`: So viele Fragen standen im Gespräch, als Obsidian die Umbenennung meldete. Sie gilt für die Auswahl dieser Fragen, nicht für die der späteren. */
export interface LaterRename extends Rename { after: number }
export interface StoredDraft extends StoredChoices { inputs: StoredInput[] }

function readState(v: unknown): SessionState | undefined {
  return isSessionState(v) ? { ...v, ...(v.bases !== undefined ? { bases: v.bases.filter(isBaseSnapshot) } : {}) } : undefined;
}
const texts = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
const readBack = (v: unknown): true | BroughtBack | undefined => (v === true ? true : isRecord(v) ? { manual: texts(v.manual), bases: texts(v.bases), off: texts(v.off) } : undefined);
const isCount = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;

function parseChoices(v: Record<string, unknown>): StoredChoices {
  const state = isRecord(v.now) ? readState(v.now.state) : undefined, after = isRecord(v.now) ? v.now.after : undefined;
  const renamed = Array.isArray(v.renamed) ? v.renamed.filter((r): r is LaterRename => isRecord(r) && typeof r.from === "string" && typeof r.to === "string" && isCount(r.after)) : [];
  return { ...(state !== undefined && isCount(after) ? { now: { after, state, ...(isRecord(v.now) && v.now.exact === true ? { exact: true as const } : {}) } } : {}), ...(texts(v.off).length > 0 ? { off: texts(v.off) } : {}), ...(renamed.length > 0 ? { renamed } : {}) };
}

/** Eine leere Datei gilt als abgebrochenes Schreiben, und die Fassung davor käme zurück (`session-sink`). Was absichtlich leer ist, hat deshalb einen Inhalt. */
const EMPTY_DRAFT = JSON.stringify({ inputs: [] }), EMPTY_LOG = "\n";

/** `null`, wenn die Datei keine Entwürfe enthält. Ein Abschnitt oder eine Auswahl, die sich nicht lesen lässt, kostet nie die Frage. */
function parseDraft(json: string): StoredDraft | null {
  let v: unknown;
  try { v = JSON.parse(json); } catch { return null; }
  if (!isRecord(v) || !Array.isArray(v.inputs)) return null;
  const inputs = v.inputs.filter(isRecord).flatMap((i): StoredInput[] => {
    const { text, after } = i;
    if (typeof text !== "string" || text.trim() === "") return [];
    const state = readState(i.state), broughtBack = readBack(i.broughtBack);
    return [{
      text, after: isCount(after) ? after : 0, parts: readParts(i.parts, text) ?? [],
      ...(state !== undefined ? { state } : {}), ...(broughtBack !== undefined ? { broughtBack } : {}), ...(typeof i.revising === "string" ? { revising: i.revising } : {}),
    }];
  });
  const choices = parseChoices(v);
  return inputs.length === 0 && Object.keys(choices).length === 0 ? null : { inputs, ...choices };
}

export function serializeLine(m: LogEntry): string {
  return serializeJsonlLine(m);
}

/** Ein geparster Wert als Log-Eintrag; `undefined`, wenn er keiner ist (Kit `parseJsonl` meldet die Zeile dann). Repariert wird an einer Kopie. */
export function acceptLogEntry(value: unknown): LogEntry | undefined {
  if (!isRecord(value)) return undefined;
  const parsed: Record<string, unknown> = { ...value };
  if (parsed.kind === "compaction") {
    // Zweiter Shape neben ChatMessage. Minimal geprueft: stage 1|2 und stats-Objekt —
    // eine kaputte Marke kostet die Marke, nicht die Session.
    return (parsed.stage === 1 || parsed.stage === 2) && typeof parsed.stats === "object" && parsed.stats !== null
      ? (parsed as unknown as LogEntry) : undefined;
  }
  if (parsed.kind === "error") {
    // Dritter Shape: ohne Text keine Marke (Idiom wie bei der Verdichtungs-Marke).
    return typeof parsed.text === "string" && typeof parsed.at === "string" ? (parsed as unknown as LogEntry) : undefined;
  }
  if (parsed.kind === "session") {
    // Vierter Shape: eine Marke mit unlesbarem Zustand kostet die Marke, nicht das Gespraech.
    return typeof parsed.at === "string" && isSessionState(parsed.state) ? (parsed as unknown as LogEntry) : undefined;
  }
  if (parsed.kind === "turn-edit") {
    // Fünfter Shape (Kontext-Werkstatt): eine kaputte Marke kostet die Marke, nicht die Session.
    return isTurnEditRecord(parsed) && typeof parsed.at === "string" ? parsed : undefined;
  }
  if (typeof parsed.role !== "string" || typeof parsed.content !== "string") return undefined;
  // Ein kaputtes Kontextfeld kostet das Feld, nicht die Nachricht (Idiom wie bei der Marke).
  if ("context" in parsed && !isContextAttachment(parsed.context)) delete parsed.context;
  // Dasselbe fuer das Denken: ein kaputtes Anzeige-Feld kostet das Feld, nicht die Antwort.
  if ("thinking" in parsed && typeof parsed.thinking !== "string") delete parsed.thinking;
  return parsed as unknown as LogEntry;
}

/** Das Protokoll aus JSONL-Text (Kit `parseJsonl`): eine kaputte Zeile kostet die Zeile, nicht die Session, und steht in `issues`. */
export function parseLog(text: string): JsonlParseResult<LogEntry> {
  return parseJsonl<LogEntry>(text, { accept: acceptLogEntry });
}

/** Append-only-JSONL im Plugin-Datenordner (traceStore-Muster aus vim-dojo).
 *  Bewusst NICHT im Vault: JSONL wuerde Suche und Sync zumuellen. */
export class SessionStore {
  constructor(private readonly sink: SessionSink, private readonly dir: string) {}

  private get current(): string { return `${this.dir}/current.jsonl`; }
  private get draft(): string { return `${this.dir}/draft.json`; }

  /** Was zuletzt in den Entwurf ging oder dort stand: Derselbe Inhalt geht nicht noch einmal auf die Platte. */
  private lastDraft: { text: string; done: Promise<boolean> } | null = null;

  /** Die wartenden Fragen auf die Platte legen und was sonst nicht im Gespräch steht; ohne beides steht dort `EMPTY_DRAFT`. `false`: Die Platte hat abgelehnt, die Datei steht wie zuvor. */
  saveInputs(inputs: readonly StoredInput[], choices: StoredChoices = {}): Promise<boolean> {
    const text = inputs.length === 0 && Object.keys(choices).length === 0 ? EMPTY_DRAFT : JSON.stringify({ inputs, ...choices });
    if (this.lastDraft?.text === text) return this.lastDraft.done;
    const mine = { text, done: this.writeDraft(text).then((ok) => { if (!ok && this.lastDraft === mine) this.lastDraft = null; return ok; }) };
    this.lastDraft = mine;
    return mine.done;
  }
  private async writeDraft(text: string): Promise<boolean> {
    try { await this.sink.write(this.draft, text); return true; } catch (e) { console.warn("Koda: saving the draft failed", e); return false; }
  }

  /** `null`: Die Datei ist da und ließ sich gerade nicht lesen (ein anderes Programm hält sie fest). */
  async loadDraft(): Promise<StoredDraft | null> {
    let text: string | null;
    try { text = await this.sink.read(this.draft); } catch (e) { console.warn("Koda: loading the draft failed", e); return null; }
    text ||= EMPTY_DRAFT;
    this.lastDraft = { text, done: Promise.resolve(true) };
    if (text === EMPTY_DRAFT) return { inputs: [] };
    const draft = parseDraft(text.replace(/^\uFEFF/, ""));
    if (draft === null) console.warn("Koda: the saved draft is not readable");
    return draft ?? { inputs: [] };
  }

  /** Das laufende Gespraech. `skipped` zaehlt die Zeilen, die kein Eintrag wurden; der Aufrufer meldet sie dem Nutzer. Die Konsole bekommt Zeilennummer und Art, nie den Inhalt. */
  async load(): Promise<{ entries: LogEntry[]; skipped: number }> {
    const text = await this.sink.read(this.current);
    if (text === null) return { entries: [], skipped: 0 };
    const { rows, issues } = parseLog(text);
    if (issues.length > 0) console.warn("Koda: unreadable lines in the session log", issues.map((i) => `${i.line} (${i.kind})`).join(", "));
    // Ein abgebrochenes Anhaengen laesst die Datei ohne Zeilenende: sonst klebt die naechste Nachricht an der halben Zeile und geht mit ihr verloren.
    if (text !== "" && !text.endsWith("\n")) await this.terminateLine();
    return { entries: rows, skipped: issues.length };
  }

  private async terminateLine(): Promise<void> {
    try {
      await this.sink.append(this.current, "\n");
    } catch (e) {
      console.warn("Koda: session append failed", e);
    }
  }

  /** Merkt die Zeilen sofort beim Aufruf vor. false: das Anhängen scheiterte (gemeldet in der Konsole); der Lauf stützt sich darauf, welche Zeilen schon auf der Platte stehen. */
  async appendMessages(msgs: LogEntry[], chain?: AppendChain): Promise<boolean> {
    try {
      await appendJsonl({ append: (path, data) => this.sink.append(path, data, chain) }, this.current, msgs);
      return true;
    } catch (e) {
      console.warn("Koda: session append failed", e);
      return false;
    }
  }

  /** Leert das laufende Gespräch. Abgelegt wird es vorher vom Verlauf (`ConvoArchive`, Kit-Speicher im Vault); eine `archive.jsonl` aus Versionen vor dem Verlauf bleibt unangetastet liegen und wird nicht mehr beschrieben. */
  async startNew(): Promise<void> {
    await this.sink.write(this.current, EMPTY_LOG);
  }

  /** Ersetzt das laufende Gespräch (ein aus dem Verlauf geöffneter Chat), damit ein Neustart ihn wiederfindet. */
  async replace(msgs: LogEntry[]): Promise<void> {
    await this.sink.write(this.current, msgs.map(serializeLine).join("") || EMPTY_LOG);
  }
}
