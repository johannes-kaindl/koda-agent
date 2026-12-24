// vendored from obsidian-kit@0.167.0, src/apps/koda-agent/core/agent/compaction/project.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/* Projektion des Verlaufs für das Modell (code-kit `agent-compaction`, gehoben aus dieser Datei, W48 E24). Der Verlauf bleibt, was er ist; was auf den Draht geht, ist eine
 * Projektion: ein Fold von links über die Verdichtungs-Marken. Hier nur die Bindung an Kodas Typen und Sätze (`../texts.ts`). Spec: Vault-Cockpit `_SDD/2026-08-18-koda-compaction-design.md` */
import type { ChatMessage, LogEntry } from "../types";
import {
  STUB_MIN_CHARS,
  listTurns as listKitTurns,
  projectForModel as projectKitForModel,
  shouldStub,
  stage1Targets,
  stubbableChars,
  type ToolResultRule,
  type TurnView,
} from "../../../../../kit/agent-compaction";
import { MERGED_HEADER, formatContextStub, kodaCompactionTexts } from "../texts";

export { STUB_MIN_CHARS, MERGED_HEADER, formatContextStub, shouldStub, stage1Targets, stubbableChars };
export type { ToolResultRule, TurnView };

export function projectForModel(entries: LogEntry[], rules: readonly ToolResultRule[] = []): ChatMessage[] {
  return projectKitForModel(entries, { rules, texts: kodaCompactionTexts() });
}

/** Die Runden, wie der Kontext-Tab sie zeigt (Größe, Zustand), mit denselben Regeln und Sätzen wie die Projektion. */
export function listHistory(entries: LogEntry[], rules: readonly ToolResultRule[] = []): TurnView[] {
  return listKitTurns(entries, { rules, texts: kodaCompactionTexts() });
}
