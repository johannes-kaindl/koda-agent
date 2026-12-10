// vendored from obsidian-kit@0.145.0, src/apps/koda-agent/obsidian/open-linked.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/* Eine Notiz auf einen Klick hin zeigen: Kit `openNote` (Strg/Cmd- oder Mittelklick → neuer Tab), und ein Ziel, das es nicht gibt, meldet sich — angelegt wird nichts. */
import { Notice, type App } from "obsidian";
import "../strings";
import { openNote, type OpenNoteOptions, type OpenNoteResult } from "../../../kit-obsidian/open-note";
import { t } from "../../../kit/i18n";

export async function openLinked(app: App, target: string, opts: OpenNoteOptions = {}): Promise<OpenNoteResult> {
  const r = await openNote(app, target, opts);
  if (!r.ok) new Notice(r.reason === "failed" ? t("err.generic", r.message) : t("open.notFound", target));
  return r;
}
