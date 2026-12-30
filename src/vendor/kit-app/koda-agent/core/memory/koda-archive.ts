// vendored from obsidian-kit@0.174.0, src/apps/koda-agent/core/memory/koda-archive.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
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
export interface ArchivedFile { title: string; created: string; model: string | null; thinking: ThinkingLevel | null; payload: JsonValue; untouched: boolean }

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
 *  `held`: Dieser Stand des Gesprächs steht in der Datei, solange dort dieser Inhalt steht (beide als JSON; verschieden, wenn die Datei beim Öffnen unlesbare Einträge hatte).
 *  `ours`: Koda hat diesen Inhalt selbst geschrieben. `search`: Zu diesem Stand kann es schon eine Datei geben, die noch zu suchen ist.
 *  `removed`: Diesen Stand (als JSON) hat die Person aus der Ablage gelöscht. */
interface Convo { ref: ConvoRef | null; held: { log: string; file: string } | null; ours: boolean; search: boolean; removed: string | null }
const fresh = (): Convo => ({ ref: null, held: null, ours: false, search: false, removed: null });

/** Was eine Datei für einen Stand bedeutet. `holds`: er steht schon ganz in ihr; `extends`: er darf sie überschreiben, dabei geht nichts verloren; `other`: ein anderer Stand, sie bleibt liegen. */
type Fit = "holds" | "extends" | "other";
/** Wohin ein Stand gehört. `same`: Die Datei enthält genau ihn, unverändert. */
interface ArchiveSpot { ref: ConvoRef; fit: Exclude<Fit, "other">; same: boolean; file: ArchivedFile }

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

  /** Legt das Gespräch ab (oder schreibt es in seine Datei zurück). `true` heißt: Der Stand steht in einer Datei, nachgesehen und nicht erinnert (ein anderes Gerät oder die Aufbewahrung kann sie
   *  entfernt haben), oder es gibt noch keine Frage. `false` bei Verlauf aus, Fehler oder Wurf. Wirft nie. `renew`: Die Datei zählt danach als eben benutzt, damit die Aufbewahrung sie nicht als Nächstes nimmt.
   *  Alle Schreibvorgänge laufen hintereinander: das Ende einer Runde und dann Neu überholen sich nicht und legen nie zwei Dateien für ein Gespräch an. */
  persist(log: readonly LogEntry[], meta: { model: string | null; thinking: ThinkingLevel | null }, renew = false): Promise<boolean> {
    const snapshot = toPayload(log);
    const title = archiveTitle(log);
    const hasQuestion = askedQuestion(log);
    const c = this.cur;
    const job = this.chain.then(async (): Promise<boolean> => {
      if (!hasQuestion) return true;
      const text = JSON.stringify(snapshot);
      // Gerade ausgeschaltet (der Dialog war noch offen): Geschrieben wird nichts mehr, in seiner Datei kann der Stand trotzdem stehen.
      if (!this.port.enabled()) return (await this.fileFor(c, snapshot, text, title))?.fit === "holds";
      if (!renew && c.removed === text) return true;   // gelöscht heißt gelöscht, bis das Gespräch weitergeht
      const at = await this.fileFor(c, snapshot, text, title);
      if (at?.fit === "holds") {
        // Dieselbe Datei wie der Stand (nach einem Neustart gefunden): Ab jetzt gehört sie zu diesem Gespräch. Eine längere, weitergeführte nicht.
        if (at.same && c.ref === null) { c.ref = at.ref; c.held = { log: text, file: text }; c.ours = true; }
        if (!renew || !at.same) return true;
      }
      const created = at?.ref.created ?? c.ref?.created ?? this.now().toISOString();
      c.search = true;   // Meldet der Speicher einen Fehler, kann die Datei trotzdem stehen: Das nächste Ablegen sucht sie.
      const saved = await this.port.save({
        ...(at === null ? {} : { name: at.ref.name }),
        // Steht der Stand schon in der Datei, wird sie nur aufgefrischt: Titel, Modell und Denkstufe gehören zu ihr, nicht zu dem, was gerade eingestellt ist.
        ...(at?.fit === "holds" ? { title: at.file.title, model: at.file.model, thinking: at.file.thinking } : { title, model: meta.model, thinking: meta.thinking }),
        created, payloadType: KODA_LOG_PAYLOAD, payload: snapshot,
      });
      // Scheitert das Schreiben, kann es die Datei zerstört haben (Platte voll): Ob der Stand noch irgendwo steht, sagt nur ein neuer Blick.
      if (saved === null) return (await this.fileFor(c, snapshot, text, title))?.fit === "holds";
      c.ref = { name: saved.name, created };
      c.held = { log: text, file: text };
      c.ours = true;
      return true;
    }).catch((e: unknown): boolean => { console.warn("Koda: Verlauf konnte nicht abgelegt werden", e); return false; });
    this.chain = job;
    return job;
  }

  /** Überschrieben wird nur, was der neue Stand ganz enthält oder was Koda selbst zuletzt schrieb. Hat jemand die Datei von Hand geändert oder ein anderes Gerät das Gespräch dort weitergeführt, bleibt sie liegen. */
  private fit(file: ArchivedFile, snapshot: JsonValue, title: string): Fit {
    if (isStartOf(snapshot, file.payload)) return "holds";
    return file.untouched && hasOwnTitle(file, title) && isStartOf(file.payload, snapshot) ? "extends" : "other";
  }

  /** Die Datei dieses Stands; `null`: Er braucht eine neue. Liegt die Datei des Gesprächs nicht mehr an ihrem Platz, wird sie gesucht (umbenannt), wie nach einem Neustart. */
  private async fileFor(c: Convo, snapshot: JsonValue, text: string, title: string): Promise<ArchiveSpot | null> {
    if (c.ref !== null) {
      const file = await this.port.load(c.ref.name);
      if (file !== null) {
        const now = JSON.stringify(file.payload);
        const same = file.untouched && now === text;
        if (c.held?.file === now && c.held.log === text) return { ref: c.ref, fit: "holds", same, file };
        const fit = c.ours && c.held?.file === now && file.untouched && hasOwnTitle(file, title) ? "extends" : this.fit(file, snapshot, title);
        return fit === "other" ? null : { ref: c.ref, fit, same, file };
      }
    } else if (!c.search) return null;
    return this.find(snapshot, text, title);
  }

  /** Unter den Dateien mit dem Titel des Gesprächs eine, in der der Stand schon steht, sonst die mit dem längsten Stand, der ganz an seinem Anfang steht. Gesucht statt neben `current.jsonl` vermerkt:
   *  So findet auch ein Gespräch seine Datei, das eine frühere Fassung begonnen hat, und ein Vermerk kann nicht auf die Datei eines anderen Gesprächs zeigen. */
  private async find(snapshot: JsonValue, text: string, title: string): Promise<ArchiveSpot | null> {
    const look = async (name: string): Promise<(ArchiveSpot & { len: number }) | null> => {
      const file = await this.port.load(name);
      const fit = file === null ? "other" : this.fit(file, snapshot, title);
      if (file === null || fit === "other") return null;
      return { ref: { name, created: file.created }, fit, same: file.untouched && JSON.stringify(file.payload) === text, file, len: Array.isArray(file.payload) ? file.payload.length : 0 };
    };
    let best: (ArchiveSpot & { len: number }) | null = null;
    for (const e of (await this.port.list()).entries) {
      if (e.payloadType !== KODA_LOG_PAYLOAD || !hasOwnTitle(e, title)) continue;
      const at = await look(e.name);
      if (at?.fit === "holds") return at;
      if (at !== null && (best === null || at.len > best.len)) best = at;
    }
    // Seit dem Lesen kamen alle übrigen Dateien an die Reihe, und ein Abgleich kann diese inzwischen ersetzt haben: vor dem Schreiben noch einmal hinsehen.
    return best === null ? null : look(best.ref.name);
  }

  /** Die Person hat eine Datei gelöscht. War es die mit dem Stand dieses Gesprächs, bleibt er gelöscht. Eine längere, in der er nur den Anfang bildet, war ein anderer Chat. */
  removed(name: string, payload: JsonValue, log: readonly LogEntry[]): void {
    const text = JSON.stringify(toPayload(log));
    if (JSON.stringify(payload) === text || (this.cur.ref?.name === name && this.cur.held?.log === text)) this.cur.removed = text;
  }

  /** Hat die Person genau diesen Stand gelöscht? Dann liegt er nirgends, und niemand soll es behaupten. */
  isRemoved(log: readonly LogEntry[]): boolean { return this.cur.removed !== null && this.cur.removed === JSON.stringify(toPayload(log)); }

  /** Ein neues, leeres Gespräch. */
  reset(): void { this.cur = fresh(); }

  /** Zu diesem Stand kann es schon eine Datei geben (das Gespräch aus `current.jsonl` nach einem Neustart, ein gekürztes nach „Bearbeiten“): Das nächste Ablegen sucht sie. */
  resume(): void { this.cur = { ...fresh(), search: true }; }

  /** Ein geöffneter alter Chat: weitere Runden gehen in seine Datei zurück. `payload` ist ihr Inhalt; `log` kann kürzer sein (unlesbare Einträge). */
  adopt(ref: ConvoRef, log: readonly LogEntry[], payload: JsonValue): void {
    this.cur = { ...fresh(), ref: { ...ref }, held: { log: JSON.stringify(toPayload(log)), file: JSON.stringify(payload) } };
  }
}
