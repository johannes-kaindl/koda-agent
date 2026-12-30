// vendored from obsidian-kit@0.172.0, src/apps/koda-agent/core/memory/session.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import { isRecord } from "../../../../kit/is-record";
import { appendJsonl, parseJsonl, serializeJsonlLine, type JsonlParseResult } from "../../../../kit/jsonl";
import { isSessionState } from "../abilities/session";
import type { SessionState } from "../abilities/types";
import { isTurnEditRecord, type LogEntry } from "../agent/types";
import { isContextAttachment } from "../context/types";

/** Anhänge, die zusammengehören (die Zeilen eines Laufs): nach dem ersten gescheiterten schreibt keiner mehr, sonst stünde im Verlauf eine spätere Zeile ohne die frühere. */
export interface AppendChain { broken: boolean }

export interface SessionSink {
  read(path: string): Promise<string | null>;
  write(path: string, data: string): Promise<void>;
  /** `chain` prüft und setzt der Auftrag selbst, wenn er an der Reihe ist: die Zeilen dahinter sind dann schon vorgemerkt. */
  append(path: string, data: string, chain?: AppendChain): Promise<void>;
}

/** Eine abgeschickte Frage, die (noch) nicht im Gespräch steht: unterwegs, nicht gesendet oder mit „Bearbeiten“ zurückgeholt. Mit den Übergaben, aus denen sie stammt, und der Auswahl, die zu ihr gehört. */
export interface StoredDraft { text: string; handoffs: { text: string; from?: string; paths: string[] | null }[]; state?: SessionState }

/** `null`, wenn der Text keiner ist. Eine Übergabe oder Auswahl, die sich nicht lesen lässt, kostet nur sich selbst. */
function parseDraft(json: string): StoredDraft | null {
  let v: unknown;
  try { v = JSON.parse(json); } catch { return null; }
  if (!isRecord(v) || typeof v.text !== "string" || v.text.trim() === "") return null;
  const handoffs = (Array.isArray(v.handoffs) ? v.handoffs : []).filter(isRecord).flatMap((h) => {
    if (typeof h.text !== "string") return [];
    const paths = Array.isArray(h.paths) ? h.paths.filter((p): p is string => typeof p === "string") : null;
    return [{ text: h.text, ...(typeof h.from === "string" ? { from: h.from } : {}), paths }];
  });
  return { text: v.text, handoffs, ...(isSessionState(v.state) ? { state: v.state } : {}) };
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

  /** Den Entwurf auf die Platte legen, `null` räumt ihn ab. Scheitert es, geht die Frage trotzdem hinaus. */
  async saveDraft(draft: StoredDraft | null): Promise<void> {
    try { await this.sink.write(this.draft, draft === null ? "" : JSON.stringify(draft)); } catch (e) { console.warn("Koda: saving the draft failed", e); }
  }

  async loadDraft(): Promise<StoredDraft | null> {
    try {
      const text = await this.sink.read(this.draft);
      if (text === null || text === "") return null;
      const draft = parseDraft(text);
      if (draft === null) console.warn("Koda: the saved draft is not readable");
      return draft;
    } catch (e) {
      console.warn("Koda: loading the draft failed", e);
      return null;
    }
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
    await this.sink.write(this.current, "");
  }

  /** Ersetzt das laufende Gespräch (ein aus dem Verlauf geöffneter Chat), damit ein Neustart ihn wiederfindet. */
  async replace(msgs: LogEntry[]): Promise<void> {
    await this.sink.write(this.current, msgs.map(serializeLine).join(""));
  }
}
