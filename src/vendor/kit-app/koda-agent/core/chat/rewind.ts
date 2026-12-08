// vendored from obsidian-kit@0.137.1, src/apps/koda-agent/core/chat/rewind.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import { isChatMessage, type LogEntry } from "../agent/types";

/** Eine eigene Nachricht noch einmal bearbeiten: der Verlauf endet VOR ihr (`head`), ihr Text geht zurueck in die Eingabe.
 *  `dropped` zaehlt, was ausser ihr verloren geht (Antworten, Werkzeugschritte, Marken); `null`, wenn der Eintrag keine
 *  eigene Nachricht (mehr) ist. Der Eintrag wird als Objekt gesucht, nicht als Index: zwischen Klick und Bestaetigung
 *  kann der Verlauf gewachsen sein. */
export function rewindBefore(log: readonly LogEntry[], entry: LogEntry): { head: LogEntry[]; text: string; dropped: number } | null {
  const at = log.indexOf(entry);
  if (at === -1 || !isChatMessage(entry) || entry.role !== "user") return null;
  return { head: log.slice(0, at), text: entry.content, dropped: log.length - at - 1 };
}
