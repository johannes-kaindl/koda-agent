// vendored from obsidian-kit@0.176.0, src/apps/koda-agent/core/agent/types.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import { isTurnEditRecord, type TurnEditRecord } from "../../../../kit/agent-compaction";
import type { SessionState } from "../abilities/types";
import type { ToolOutcome } from "../../../../kit/agent-loop";
import type { ContextAttachment } from "../context/types";
import { toAgentWireMessages, type AgentMessage, type AgentToolCall, type CompactionRecord as KitCompactionRecord } from "../../../../kit/agent-messages";

/** Die Form des Verlaufs liegt im Kit (code-kit `agent-messages`, gehoben aus dieser Datei, W48 E24): hier nur die Bindung an Kodas Kontextanhang. */
export type ToolCall = AgentToolCall;
export type ChatMessage = AgentMessage<ContextAttachment>;
export type CompactionRecord = KitCompactionRecord;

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

/** Von Hand gesetzte Marke zu einer Runde (Kontext-Werkstatt, code-kit `agent-compaction`): weggelassen, durch eigenen Text ersetzt oder zurückgenommen. Sie wirkt nur auf das, was ans Modell geht; der Verlauf behält die Runde. */
export type { TurnEditRecord };
export { isTurnEditRecord };

export type LogEntry = ChatMessage | CompactionRecord | ErrorRecord | SessionStateRecord | TurnEditRecord;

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
  return !isCompactionRecord(e) && !isErrorRecord(e) && !isSessionStateRecord(e) && (e as TurnEditRecord).kind !== "turn-edit";
}

export type { ToolOutcome, ToolRunner } from "../../../../kit/agent-loop";

/** ChatMessage → OpenAI-Wire-Format (code-kit `toAgentWireMessages`). */
export function toWireMessages(msgs: ChatMessage[], imageUrls?: ReadonlyMap<string, string>): unknown[] {
  return toAgentWireMessages(msgs, imageUrls);
}

/** Ein Werkzeug-Ergebnis mit den Notizen, aus denen es schöpft. `paths` steht nur an eigenen Werkzeugen, deren Treffer VOLLSTÄNDIG bekannt sind (Suche, Liste, Arbeitsplatz);
 *  daran erkennt der Ordner-Ausschluss des LLM Lab, was gemeldet werden darf. */
export type TracedOutcome = ToolOutcome & {
  paths?: string[];
  /** Fremde Werkzeuge: die Notizen aus Argumenten und Daten. Nicht vollständig, zählt nur für die gesperrten Ordner. */
  dataPaths?: string[];
};
