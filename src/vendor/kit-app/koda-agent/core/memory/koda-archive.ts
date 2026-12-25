// vendored from obsidian-kit@0.168.0, src/apps/koda-agent/core/memory/koda-archive.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
// Der Verlauf vergangener Gespräche (Kit `chat-archive`, Payload `koda-log/1`): hier nur, was Kodas Log betrifft und ohne Obsidian-Import zu prüfen ist.
// Der Kit-Speicher schreibt eine `.json` je Gespräch in einen Vault-Ordner; `current.jsonl` bleibt die Absturzsicherung des laufenden Gesprächs (`SessionStore`).
// Eine Wahrheit je Gespräch: `ConvoArchive` merkt sich, welche Datei zu ihm gehört, damit das Ende einer Runde und dann Neu keine zweite Datei anlegen. Nach einem Neustart findet es sie
// am Inhalt wieder; sonst legte jeder Neustart eine zweite an, und die Doppel verdrängten in der Aufbewahrung ältere Gespräche.
import { isChatMessage, type LogEntry } from "../agent/types";
import { chatTitle, type ChatRecord } from "../../../../kit/chat-archive";
import type { JsonValue } from "../../../../kit/chat-history";
import { neutralizeModelMarkdown } from "../../../../kit/safe-markdown";
import type { ThinkingLevel } from "../../../../kit/sampling-profiles";
import { acceptLogEntry } from "./session";

export const KODA_LOG_PAYLOAD = "koda-log/1";

/** Das Log als JSON-Wert: eine Kopie, damit spätere Nachrichten die abgelegte Fassung nicht ändern. */
export function toPayload(log: readonly LogEntry[]): JsonValue {
  return JSON.parse(JSON.stringify(log)) as JsonValue;
}

/** Das Log aus einem Payload; dieselbe Prüfung wie für `current.jsonl` (ein kaputter Eintrag kostet den Eintrag; wer lädt, meldet die Differenz zur Payload-Länge). `null`, wenn nichts Lesbares darin steht. */
export function fromPayload(payload: unknown): LogEntry[] | null {
  if (!Array.isArray(payload)) return null;
  const entries = payload.map(acceptLogEntry).filter((e): e is LogEntry => e !== undefined);
  return entries.length > 0 ? entries : null;
}

const askedQuestion = (log: readonly LogEntry[]): boolean => log.some((e) => isChatMessage(e) && e.role === "user");

/** Die erste Frage; der Speicher kürzt sie zum Titel. Ohne Frage leer. */
export function archiveTitle(log: readonly LogEntry[]): string {
  for (const e of log) if (isChatMessage(e) && e.role === "user") return e.content;
  return "";
}

export interface KodaNoteTexts { question: string; answer: string; thinking: string }

/** Das Gespräch als Notiz (einweg): je Frage `## Frage`, das Denken zugeklappt, `## Antwort`. Werkzeugschritte und Systemtext bleiben draußen, Modelltext geht durch `neutralizeModelMarkdown`
 *  (kein Fernbild, kein Prozessor-Fence). `null` für einen fremden Payload-Typ oder einen unlesbaren Payload. */
export function renderKodaNote(record: ChatRecord, texts: KodaNoteTexts): string | null {
  if (record.payloadType !== KODA_LOG_PAYLOAD) return null;
  const log = fromPayload(record.payload);
  if (log === null) return null;
  const parts: string[] = [];
  for (const e of log) {
    if (!isChatMessage(e)) continue;
    if (e.role === "user") parts.push(`## ${texts.question}\n\n${e.content}`);
    else if (e.role === "assistant") {
      if (e.thinking !== undefined && e.thinking.trim() !== "") {
        const lines = neutralizeModelMarkdown(e.thinking).split(/\r?\n/).map((l) => `> ${l}`);
        parts.push([`> [!note]- ${texts.thinking}`, ...lines].join("\n"));
      }
      if (e.content.trim() !== "") parts.push(`## ${texts.answer}\n\n${neutralizeModelMarkdown(e.content)}`);
    }
  }
  return parts.length === 0 ? null : `${parts.join("\n\n")}\n`;
}

export interface ArchiveSave {
  name?: string;
  title: string;
  created: string;
  model: string | null;
  thinking: ThinkingLevel | null;
  payloadType: string;
  payload: JsonValue;
}

/** Eine Datei der Ablage, wie sie jetzt dasteht. `untouched`: Zeichen für Zeichen so, wie der Speicher sie schrieb. */
export interface ArchivedFile { title: string; created: string; payload: JsonValue; untouched: boolean }

/** Was `ConvoArchive` vom Speicher braucht (`ChatArchive` des Kits, `load` mit der Auskunft über Änderungen von Hand). */
export interface ArchivePort {
  enabled(): boolean;
  save(input: ArchiveSave): Promise<{ name: string } | null>;
  /** `null`, wenn es die Datei nicht (mehr) gibt oder sie sich nicht lesen lässt. */
  load(name: string): Promise<ArchivedFile | null>;
  list(): Promise<{ entries: readonly { name: string; title: string; payloadType: string }[] }>;
}

export interface ConvoRef { name: string; created: string }

/** Der Stand eines Gesprächs gegenüber seiner Datei. Ein Neu oder Öffnen legt ein neues Objekt an; Schreibvorgänge, die noch laufen, tragen ihr altes weiter und können das neue nie berühren.
 *  `saved`: was Koda selbst zuletzt in die Datei schrieb. `resumed`: ein Gespräch aus `current.jsonl`, dessen Datei noch zu suchen ist. */
interface Convo { ref: ConvoRef | null; savedLen: number | null; saved: string | null; resumed: boolean }
const fresh = (): Convo => ({ ref: null, savedLen: null, saved: null, resumed: false });

/** Steht alles aus `part` am Anfang von `whole`? Dann geht beim Überschreiben nichts verloren. */
function isStartOf(part: JsonValue, whole: JsonValue): part is JsonValue[] {
  return Array.isArray(part) && Array.isArray(whole) && part.length <= whole.length && part.every((e, i) => JSON.stringify(e) === JSON.stringify(whole[i]));
}

/** Trägt die Datei noch den Titel, den der Speicher aus der ersten Frage bildet? Eine Frage ohne Text bekommt einen Titel je Sprache, da sagt der Vergleich nichts. */
const hasOwnTitle = (file: { title: string }, title: string): boolean => { const own = chatTitle(title, undefined, ""); return own === "" || file.title === own; };

export class ConvoArchive {
  private cur: Convo = fresh();
  private chain: Promise<unknown> = Promise.resolve();

  constructor(private readonly port: ArchivePort, private readonly now: () => Date = () => new Date()) {}

  /** Gibt es etwas Neues für die Datei? Nur mit mindestens einer Frage und nur, wenn sich der Stand seit dem letzten Speichern geändert hat. */
  needsSave(log: readonly LogEntry[]): boolean {
    return askedQuestion(log) && this.cur.savedLen !== log.length;
  }

  /** Legt das Gespräch ab (oder schreibt es in seine Datei zurück). `true`, wenn die Datei den Stand hat (auch wenn nichts zu schreiben war); `false` bei Verlauf aus, Fehler oder Wurf. Wirft nie.
   *  Alle Schreibvorgänge laufen hintereinander: das Ende einer Runde und dann Neu überholen sich nicht und legen nie zwei Dateien für ein Gespräch an. */
  persist(log: readonly LogEntry[], meta: { model: string | null; thinking: ThinkingLevel | null }): Promise<boolean> {
    const snapshot = toPayload(log);
    const len = log.length;
    const title = archiveTitle(log);
    const hasQuestion = askedQuestion(log);
    const c = this.cur;
    const job = this.chain.then(async (): Promise<boolean> => {
      if (!this.port.enabled()) return false;
      if (!hasQuestion || c.savedLen === len) return true;
      const file = await this.fileFor(c, snapshot, title);
      if (file?.len === len) {   // nach einem Neustart: die Datei hat den Stand schon
        c.ref = file.ref; c.savedLen = len; c.saved = JSON.stringify(snapshot);
        return true;
      }
      const created = file?.ref.created ?? c.ref?.created ?? this.now().toISOString();
      const saved = await this.port.save({
        ...(file === null ? {} : { name: file.ref.name }),
        title, created, model: meta.model, thinking: meta.thinking, payloadType: KODA_LOG_PAYLOAD, payload: snapshot,
      });
      if (saved === null) return false;
      c.ref = { name: saved.name, created };
      c.savedLen = len;
      c.saved = JSON.stringify(snapshot);
      return true;
    }).catch((e: unknown): boolean => { console.warn("Koda: Verlauf konnte nicht abgelegt werden", e); return false; });
    this.chain = job;
    return job;
  }

  /** Die Datei, in die dieser Stand darf; `null`: eine neue. Überschrieben wird nur, was der neue Stand ganz enthält oder was Koda selbst zuletzt schrieb. Hat jemand die Datei von Hand geändert
   *  oder ein anderes Gerät das Gespräch dort weitergeführt, bleibt sie liegen. Liegt sie nicht mehr an ihrem Platz, wird sie gesucht (umbenannt), wie nach einem Neustart. */
  private async fileFor(c: Convo, snapshot: JsonValue, title: string): Promise<{ ref: ConvoRef; len: number | null } | null> {
    if (c.ref !== null) {
      const file = await this.port.load(c.ref.name);
      if (file !== null) {
        const ours = file.untouched && hasOwnTitle(file, title) && (JSON.stringify(file.payload) === c.saved || isStartOf(file.payload, snapshot));
        return ours ? { ref: c.ref, len: null } : null;
      }
    } else if (!c.resumed) return null;
    return this.find(snapshot, title);
  }

  /** Unter den Dateien mit dem Titel des Gesprächs die mit dem längsten Stand, der ganz an seinem Anfang steht. Gesucht statt neben `current.jsonl` vermerkt: So findet auch ein Gespräch seine Datei,
   *  das eine frühere Fassung begonnen hat, und ein Vermerk kann nicht auf die Datei eines anderen Gesprächs zeigen. */
  private async find(snapshot: JsonValue, title: string): Promise<{ ref: ConvoRef; len: number } | null> {
    let best: { ref: ConvoRef; len: number } | null = null;
    for (const e of (await this.port.list()).entries) {
      if (e.payloadType !== KODA_LOG_PAYLOAD || !hasOwnTitle(e, title)) continue;
      const file = await this.port.load(e.name);
      if (file === null || !file.untouched || !isStartOf(file.payload, snapshot)) continue;
      if (best === null || file.payload.length > best.len) best = { ref: { name: e.name, created: file.created }, len: file.payload.length };
    }
    return best;
  }

  /** Ein neues, leeres Gespräch. */
  reset(): void { this.cur = fresh(); }

  /** Das Gespräch aus `current.jsonl` geht weiter: Beim nächsten Ablegen sucht es seine Datei. */
  resume(): void { this.cur = { ...fresh(), resumed: true }; }

  /** Ein geöffneter alter Chat: weitere Runden gehen in seine Datei zurück. */
  adopt(ref: ConvoRef, log: readonly LogEntry[]): void { this.cur = { ...fresh(), ref: { ...ref }, savedLen: log.length }; }
}
