// vendored from obsidian-kit@0.173.0, src/apps/koda-agent/core/agent/loop.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import { type ChatMessage, type LogEntry, type ToolOutcome, type ToolRunner } from "./types";
import type { LlmResult } from "../../obsidian/KodaChatClient";
import type { ToolResultRule } from "./compaction/project";
import { RAHMEN_STANDARD, WIEDERHOLUNGS_HINWEIS, type RahmenSchalter } from "./rahmen";
import { KODA_AGENT_TEXTS, kodaCompactionTexts } from "./texts";
import type { ContextAttachment } from "../context/types";
import { runAgent as runKitAgent, type AgentDeps as KitAgentDeps, type AgentEvent as KitAgentEvent, type AgentRecovery, type AgentRequest } from "../../../../kit/agent-loop";

export type { ToolOutcome, ToolRunner, AgentRecovery, AgentRequest };

export interface LoopLlm {
  complete(
    messages: ChatMessage[],
    onToken: (t: string) => void,
    onReasoning: (t: string) => void,
    signal: AbortSignal,
    // Optional: feuert, sobald ein Tool-Call-Kopf (Name bekannt, Argumente noch leer) da ist —
    // die UI kann daraus "schreibt Tool-Aufruf <name> …" zeigen, statt in der gepufferten
    // Stille (Kit DEFAULT_TOOL_CALL_IDLE_TIMEOUT_MS) ohne Lebenszeichen dazustehen.
    onToolCallHead?: (name: string) => void,
    // Optional: Gemma 4 auf LM Studio schreibt das Denken ohne Öffner in `content`; erst das Kanalende verrät es.
    // Der Aufruf heißt: den bisher gezeigten Antworttext verwerfen, das Denken kommt über `onReasoning`.
    onContentReset?: () => void,
    /** Nur bei einer Wiederholung (`AgentDeps.recovery`): größeres Antwortbudget. */
    request?: AgentRequest,
  ): Promise<LlmResult>;
}

/** Die Ereignisse des Laufs (code-kit `agent-loop`): tool-start/-end, tool-call-head, final, error, round-limit, compaction, summarizing, vision-fallback. */
export type AgentEvent = KitAgentEvent;

/** Verdichtung — alle Zahlen kommen aus den Settings, umgerechnet in `main.ts`.
 *  `summarize === null` heisst: Stufe 2 ist aus. */
export interface CompactionDeps {
  /** Schwelle in Token (Fenster × Prozent). Darueber wird verdichtet. */
  budgetTokens: number;
  /** K — Tool-Ergebnisse, die woertlich bleiben. */
  keepToolResults: number;
  /** Zeichen, die neben den Nachrichten mitgehen (Tool-Definitionen). */
  overheadChars: number;
  /** Stufe 2: ein Modellaufruf ohne Tools; null bei Fehler/leer. */
  summarize: ((msgs: ChatMessage[]) => Promise<string | null>) | null;
  /** Obergrenze fuer den Zusammenfassungstext in Zeichen. */
  summaryMaxChars: number;
  lang: "de" | "en";
  /** ISO-Zeitstempel fuer Records — injiziert, damit Tests deterministisch sind. */
  now: () => string;
}

export interface AgentDeps {
  llm: LoopLlm;
  tools: ToolRunner;
  maxRounds: number;
  /** Die Antwort, mit der ein Lauf am Rundenlimit endet (Sprache des Aufrufers). Fehlt sie: englischer Satz. */
  roundLimitText?: string;
  /** true: JSON-Tool-Objekte im Antworttext werden als Tool-Call behandelt
   *  (Vorgabe aus, Messung in koda-agent `docs/internal/measurements.md`). */
  textFallback: boolean;
  /** true: das Werkzeug hat kein Pflichtfeld, ein leerer Argument-Text läuft mit `{}` (code-kit `agent-loop`). */
  emptyArgumentsOk?: (name: string) => boolean;
  /** Fehlt: keine Verdichtung (Bestandsverhalten, alte Tests). */
  compaction?: CompactionDeps;
  /** Rueckfall fuer Bilder: liest ein Bild per Texterkennung. Fehlt er (kein OCR-Anbieter),
   *  bleibt ein HTTP-Fehler nach einem Bild ein Fehler. */
  ocrFallback?: (path: string) => Promise<ToolOutcome>;
  /** Regeln, die ein Werkzeug-Ergebnis in der Projektion ersetzen (Skill-Hinweis). Als Funktion, weil ein
   *  Schalter im Tab mitten in einem Lauf schon ab der naechsten Runde greifen soll (wie `currentToolNames`). */
  projectionRules?: () => readonly ToolResultRule[];
  /** Interne Schalter des Messrahmens (`rahmen.ts`); fehlt → `RAHMEN_STANDARD`. Das Plugin setzt es nie. */
  rahmen?: Readonly<RahmenSchalter>;
  /** Fehlerart → Reaktion (code-kit `agent-loop`): abgeschnitten → einmal mit größerem Budget, Denken trotz „aus“ → Ereignis. `reconnect` setzt Koda nicht: `withEndpointRetry` versucht es schon. */
  recovery?: AgentRecovery;
}

/** Der Agent-Loop (code-kit `runAgent`, gehoben aus dieser Datei, W48 E24): LLM → Tools → LLM … bis zur finalen Antwort, zum Fehler oder zum Runden-Limit, mit Verdichtung vor jedem
 *  Modellaufruf. Hier nur die Bindung: Kodas Sätze (`texts.ts`), der Wiederholungs-Hinweis des Messrahmens, die Sprache der Zusammenfassung. Rückgabe sind die NEU erzeugten Einträge
 *  (Nachrichten und Verdichtungs-Marken); `reasoning` wird zum Anzeige-Feld `thinking` und gelangt nie in die gespeicherte Session. */
export async function runAgent(
  deps: AgentDeps,
  history: LogEntry[],
  onToken: (t: string) => void,
  onReasoning: (t: string) => void,
  onEvent: (e: AgentEvent) => void,
  signal: AbortSignal,
  onContentReset?: () => void,
): Promise<LogEntry[]> {
  const c = deps.compaction;
  const rahmen = deps.rahmen ?? RAHMEN_STANDARD;
  const kit: KitAgentDeps<ContextAttachment> = {
    llm: deps.llm,
    tools: deps.tools,
    maxRounds: deps.maxRounds,
    textFallback: deps.textFallback,
    ...(deps.emptyArgumentsOk !== undefined ? { emptyArgumentsOk: deps.emptyArgumentsOk } : {}),
    texts: KODA_AGENT_TEXTS,
    compactionTexts: kodaCompactionTexts(c?.lang),
    ...(deps.roundLimitText !== undefined ? { roundLimitText: deps.roundLimitText } : {}),
    ...(c !== undefined ? { compaction: { budgetTokens: c.budgetTokens, keepToolResults: c.keepToolResults, overheadChars: c.overheadChars, summarize: c.summarize, summaryMaxChars: c.summaryMaxChars, now: c.now } } : {}),
    ...(deps.ocrFallback !== undefined ? { ocrFallback: deps.ocrFallback } : {}),
    ...(deps.projectionRules !== undefined ? { projectionRules: deps.projectionRules } : {}),
    ...(deps.recovery !== undefined ? { recovery: deps.recovery } : {}),
    ...(rahmen.wiederholungsHinweis ? { repeatHint: WIEDERHOLUNGS_HINWEIS } : {}),
  };
  return runKitAgent(kit, history, onToken, onReasoning, onEvent, signal, onContentReset);
}
