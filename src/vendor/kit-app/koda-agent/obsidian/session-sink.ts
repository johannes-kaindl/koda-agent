// vendored from obsidian-kit@0.162.3, src/apps/koda-agent/obsidian/session-sink.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/* Schreibweg des Sitzungsprotokolls (`sessions/current.jsonl`). Ersetzt wird über den Kit-Weg `.tmp` → `.prev` → Ziel (`adapter.write` kürzte vor dem Schreiben auf 0);
   Anhängen steht in derselben Reihe: ein `append` zwischen Beiseitelegen und Umbenennen legte das Ziel neu an und ließe das Ersetzen scheitern. */
import type { DataAdapter } from "obsidian";
import { readTextOrPrev, replaceTextSafely, type ReplaceFileAdapter } from "../../../kit-obsidian/replace-file-safely";
import { runExclusive } from "../../../kit/run-exclusive";
import type { SessionSink } from "../core/memory/session";

export type SessionAdapter = ReplaceFileAdapter & Pick<DataAdapter, "append">;

export function createSessionSink(adapter: SessionAdapter, ensureDir: () => Promise<void>): SessionSink {
  const inTurn = <T>(path: string, job: () => Promise<T>): Promise<T> => runExclusive(`koda-session:${path}`, job);
  const replace = async (path: string, data: string): Promise<void> => {
    const result = await replaceTextSafely(adapter, path, data);
    if (!result.ok) throw new Error(result.message);
  };
  return {
    read: (path) => inTurn(path, async () => {
      const text = await readTextOrPrev(adapter, path);
      // Nach einem Abbruch liegt nur `.prev` da: zurücklegen, sonst begänne das nächste Anhängen eine neue Datei ohne den alten Stand.
      if (text !== null && !(await adapter.exists(path))) await replace(path, text);
      return text;
    }),
    write: (path, data) => inTurn(path, () => replace(path, data)),
    append: (path, data) => inTurn(path, async () => {
      await ensureDir();
      await adapter.append(path, data);
    }),
  };
}
