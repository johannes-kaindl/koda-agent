// vendored from obsidian-kit@0.131.0, src/apps/koda-agent/core/context/note-for-model.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/** Notiztext, wie er zum Modell geht (Opus-Review koda B4): in Markdown gelten offene Änderungsvorschläge als abgelehnt (code-kit `pure/machine-read`), ein nicht angenommener Vorschlag steuert nichts.
 *  Andere Textformate (`.base`, `.canvas`) bleiben, wie sie sind: dort schreibt niemand Marken. **Nur zum Lesen:** wer schreibt, anhängt, überarbeitet oder den gezeigten Stand vergleicht, liest roh. */
import { machineReadText } from "../../../../kit/machine-read";

export function noteForModel(path: string, text: string): string {
  return /\.md$/i.test(path) ? machineReadText(text) : text;
}
