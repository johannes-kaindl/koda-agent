// vendored from obsidian-kit@0.161.0, src/apps/koda-agent/core/agent/compaction/stage2.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/** Stufe 2 (code-kit `agent-compaction`): abgeschlossene Runden durch das Modell zusammenfassen. Hier nur Kodas Sätze (`texts.ts`). */
import type { ChatMessage, CompactionRecord } from "../types";
import {
  PACK_RATIO,
  buildSummaryPrompt as buildKitSummaryPrompt,
  flattenTurnForSummary as flattenKitTurn,
  makeStage2Record,
  splitTurns,
  summarizeTurns as summarizeKitTurns,
} from "../../../../../kit/agent-compaction";
import { kodaCompactionTexts } from "../texts";

export { PACK_RATIO, makeStage2Record, splitTurns };
export type { CompactionRecord };

export function buildSummaryPrompt(lang: "de" | "en", maxChars: number, carry: string | null): string {
  return buildKitSummaryPrompt({ maxChars, carry, agentName: "Koda", language: lang === "de" ? "German" : "English" });
}

export function flattenTurnForSummary(turn: ChatMessage[]): [ChatMessage, ChatMessage] {
  return flattenKitTurn(turn, kodaCompactionTexts());
}

export function summarizeTurns(
  turns: ChatMessage[][],
  opts: { lang: "de" | "en"; maxChars: number; packChars: number; summarize: (msgs: ChatMessage[]) => Promise<string | null> },
): Promise<string | null> {
  return summarizeKitTurns(turns, { maxChars: opts.maxChars, packChars: opts.packChars, summarize: opts.summarize, texts: kodaCompactionTexts(opts.lang) });
}
