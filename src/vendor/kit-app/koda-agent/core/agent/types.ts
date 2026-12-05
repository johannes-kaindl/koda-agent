// vendored from obsidian-kit@0.131.0, src/apps/koda-agent/core/agent/types.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import type { SessionState } from "../abilities/types";
import type { ContextAttachment } from "../context/types";

export interface ToolCall { id: string; name: string; arguments: string }

export interface ChatMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  toolCalls?: ToolCall[];
  toolCallId?: string;
  /** Nur in der Projektion (`projectForModel`): dieses Tool-Ergebnis ist ein Stub. Nie persistiert. */
  stubbed?: true;
  /** Nur in der Projektion: zusammengesetzte fruehere Nutzer-Nachrichten (Stufe 2). Nie persistiert. */
  merged?: true;
  /** Arbeitskontext, der mit dieser Nutzer-Nachricht ging. PERSISTIERT — anders als die zwei
   *  Felder darueber. `content` bleibt der reine Nutzertext; eingewoben wird erst in der
   *  Projektion (Spec E2/E4). */
  context?: ContextAttachment;
  /** Nur in der Projektion: der Kontextblock dieser Nachricht ist ein Stub (Stufe 1). Nie persistiert. */
  contextStubbed?: true;
  /** Nur waehrend eines laufenden `runAgent`-Aufrufs (Loop-lokal, NIE persistiert — der Loop
   *  entfernt das Feld vor der Rueckgabe): das Denken, mit dem diese Assistant-Runde ihre
   *  Tool-Calls gewaehlt hat. Manche Endpunkte (Open WebUI/gpt-oss, gemessen 2026-09-21,
   *  llm-configs `docs/reference/openwebui-api.md` § „Mehrrundige Werkzeuglaeufe") brechen
   *  einen mehrrundigen Tool-Lauf nach der zweiten Runde stumm ab, wenn dieses Denken der
   *  Vorrunde nicht zurueckgeschickt wird — nur ueber die naechste(n) Folgerunde(n) desselben
   *  Laufs hinweg relevant, nicht ueber Sitzungsgrenzen. */
  reasoning?: string;
  /** Das Denken dieser Antwort, nur zum ANZEIGEN: der aufklappbare Block nach dem Antwortende. PERSISTIERT mit der
   *  Sitzung (Entscheidung Johannes 2026-10-17: aufklappbar, mit der Sitzung gespeichert, beim Teilen und Exportieren
   *  standardmaessig weggelassen). Gegenstueck zu `reasoning`, das Loop-lokal bleibt: `thinking` geht NIE auf den Draht
   *  (`toWireMessages` liest nur `reasoning`), zaehlt in keiner Schaetzung und wird von keiner Verdichtung angefasst. */
  thinking?: string;
  /** Bilder, die an diesem Tool-Ergebnis haengen (`read_image` im Vision-Modus). PERSISTIERT,
   *  aber nur als Vault-PFAD — nie als Base64 in der JSONL-Sitzung. Erst `toWireMessages`
   *  macht daraus `image_url`-Parts, am Transport-Rand. Die Projektion entfernt das Feld
   *  beim Stubbing (Stufe 1), das Bild kostet sonst Kontext ohne Ende. */
  images?: { path: string }[];
}

/** Verdichtungs-Marke im Verlauf. Referenziert nichts — ihre POSITION ist die Referenz:
 *  „alles vor mir wird nach dieser Regel verdichtet“. Robust gegen verlorene JSONL-Zeilen,
 *  braucht keine Nachrichten-IDs und keine Migration (Spec § Datenmodell). */
export interface CompactionRecord {
  kind: "compaction";
  stage: 1 | 2;
  /** ISO-Zeitstempel, nur fuer Anzeige/Log. */
  at: string;
  /** Reaktiv nach einem Ueberlauf erzwungen — die Marke im Chat sagt es dazu. */
  forced?: true;
  /** Stufe 1: die K juengsten Tool-Ergebnisse vor mir bleiben woertlich. */
  keepToolResults: number;
  /** Stufe 2: Zusammenfassungstext. Ohne Text kein Record (leer waere schlimmer als keiner). */
  summary?: string;
  /** Stufe 2: wie viele abgeschlossene Runden zusammengefasst wurden (Anzeige). */
  turns?: number;
  /** Was Stufe 1 gekuerzt hat (Anzahl Tool-Ergebnisse, Zeichen) — fuer die Marke im Chat.
   *  `contexts`: zusaetzlich gekuerzte Kontextbloecke; fehlt bei alten Marken. */
  stats: { stubbed: number; bytes: number; contexts?: number };
}

/** Fehler-Marke im Verlauf: ein gescheiterter Versuch bleibt neben seiner Frage sichtbar,
 *  auch nach einem Neustart. Wie `CompactionRecord` ein zweiter Shape im JSONL; geht nie ans
 *  Modell (`projectForModel` ueberspringt sie), die Ansicht zeigt sie als Fehlerblase. */
export interface ErrorRecord {
  kind: "error";
  /** ISO-Zeitstempel, nur fuer Anzeige/Log. */
  at: string;
  /** Der Klartext, den der Nutzer im Moment des Scheiterns sah. */
  text: string;
}

/** Sitzungs-Marke: der Sitzungszustand (Arbeit, Overlay, manuelle Notizen) zum Zeitpunkt einer Frage.
 *  Geht nie ans Modell; die jüngste Marke stellt den Zustand nach einem Neustart wieder her. */
export interface SessionStateRecord {
  kind: "session";
  /** ISO-Zeitstempel, nur fuer Anzeige/Log. */
  at: string;
  state: SessionState;
}

export type LogEntry = ChatMessage | CompactionRecord | ErrorRecord | SessionStateRecord;

export function isCompactionRecord(e: LogEntry): e is CompactionRecord {
  return (e as CompactionRecord).kind === "compaction";
}
export function isErrorRecord(e: LogEntry): e is ErrorRecord {
  return (e as ErrorRecord).kind === "error";
}
export function isSessionStateRecord(e: LogEntry): e is SessionStateRecord {
  return (e as SessionStateRecord).kind === "session";
}
export function isChatMessage(e: LogEntry): e is ChatMessage {
  return !isCompactionRecord(e) && !isErrorRecord(e) && !isSessionStateRecord(e);
}

export type ToolOutcome = { ok: true; content: string; images?: { path: string }[] } | { ok: false; error: string };

export interface ToolRunner {
  run(name: string, args: unknown): Promise<ToolOutcome>;
}

/** Ein Tool-Call, dessen Argumente kein Objekt sind, geht als `{}` auf den Draht.
 *  Modelle brechen einen Tool-Call gelegentlich ab und liefern einen leeren oder halben
 *  Argument-String; LM Studio (Express) quittiert so eine Nachricht im VERLAUF mit
 *  HTTP 500 — und weil der Verlauf mitwaechst, scheitert danach JEDE weitere Anfrage
 *  dieser Sitzung, nicht nur die eine. Gemessen und isoliert am 2026-08-06: derselbe
 *  Verlauf mit `""` → 500, mit `"{}"` → 200. Reparieren gehoert an den Transport-Rand:
 *  die gespeicherte Sitzung bleibt unangetastet und heilt beim naechsten Senden mit. */
function wireArguments(raw: string): string {
  try {
    const parsed: unknown = JSON.parse(raw);
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed) ? raw : "{}";
  } catch {
    return "{}";
  }
}

/** Ein Tool-Ergebnis mit Bild geht als Part-Array `[text, image_url…]` — gemessen am 2026-10-01
 *  (LM Studio, Ollama): beide nehmen Bild-Parts in `role:tool`. Ohne aufgeloeste URL (Datei
 *  weg, zu gross, Schaetzung ohne Lesezugriff) bleibt es beim reinen Text. */
function toolContent(m: ChatMessage, imageUrls: ReadonlyMap<string, string> | undefined): unknown {
  const urls = (m.images ?? []).map((i) => imageUrls?.get(i.path)).filter((u): u is string => u !== undefined);
  if (urls.length === 0) return m.content;
  return [{ type: "text", text: m.content }, ...urls.map((url) => ({ type: "image_url", image_url: { url } }))];
}

/** ChatMessage → OpenAI-Wire-Format. Die interne Form bleibt flach und testbar,
 *  die Wire-Form entsteht nur am Transport-Rand. */
export function toWireMessages(msgs: ChatMessage[], imageUrls?: ReadonlyMap<string, string>): unknown[] {
  return msgs.map((m) => {
    if (m.role === "assistant" && m.toolCalls && m.toolCalls.length > 0) {
      return {
        role: "assistant",
        content: m.content,
        // Beide Feldnamen wie llm-benchmark-harness seit `fade3f6` (2026-09-21) — der
        // Konsument entscheidet, welchen er liest, ein Client kann es nicht wissen (gemessen:
        // opencode liest `reasoning`, Open WebUI/gpt-oss ignoriert `reasoning_content`).
        ...(m.reasoning !== undefined && m.reasoning !== ""
          ? { reasoning: m.reasoning, reasoning_content: m.reasoning }
          : {}),
        tool_calls: m.toolCalls.map((c) => ({
          id: c.id,
          type: "function",
          function: { name: c.name, arguments: wireArguments(c.arguments) },
        })),
      };
    }
    if (m.role === "tool") return { role: "tool", content: toolContent(m, imageUrls), tool_call_id: m.toolCallId ?? "" };
    return { role: m.role, content: m.content };
  });
}
