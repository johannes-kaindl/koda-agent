// vendored from obsidian-kit@0.162.3, src/apps/koda-agent/core/agent/compaction/estimate.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import type { ChatMessage } from "../types";
import { estimateMessageTokens } from "../../../../../kit/agent-compaction";

/** Grobe Token-Schätzung der Wire-Form samt Tool-Definitionen (`overheadChars`) und Bildzuschlag: code-kit `estimateMessageTokens`. */
export function estimateTokens(msgs: ChatMessage[], overheadChars = 0): number {
  return estimateMessageTokens(msgs, overheadChars);
}
