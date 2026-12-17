// vendored from obsidian-kit@0.159.2, src/apps/koda-agent/core/agent/compaction/stage1.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import type { ChatMessage, CompactionRecord } from "../types";
import { planStage1 as planKitStage1 } from "../../../../../kit/agent-compaction";

/** Stufe 1 (code-kit `planStage1`): Tool-Ergebnisse und Kontextblöcke jenseits der K jüngsten werden Stubs; ein Record nur, wenn etwas gekürzt wird. */
export function planStage1(projected: ChatMessage[], keep: number, at: string, forced = false): CompactionRecord | null {
  return planKitStage1(projected, keep, at, forced);
}
