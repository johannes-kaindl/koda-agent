// vendored from obsidian-kit@0.172.0, src/apps/koda-agent/obsidian/session-sink.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/* Schreibweg des Sitzungsprotokolls (`sessions/current.jsonl`). Ersetzt wird über den Kit-Weg `.tmp` → `.prev` → Ziel (`adapter.write` kürzte vor dem Schreiben auf 0);
   Anhängen steht in derselben Reihe: ein `append` zwischen Beiseitelegen und Umbenennen legte das Ziel neu an und ließe das Ersetzen scheitern.
   Die Reihe liegt am Adapter, nicht im Modul (dort hält sie `runExclusive`): beim Neuladen des Plugins hat die neue Instanz eine eigene Modulkopie, und ihr Lesen muss hinter allem stehen, was die alte vorgemerkt hat. */
import type { DataAdapter } from "obsidian";
import { readTextOrPrev, replaceTextSafely, type ReplaceFileAdapter } from "../../../kit-obsidian/replace-file-safely";
import type { SessionSink } from "../core/memory/session";

export type SessionAdapter = ReplaceFileAdapter & Pick<DataAdapter, "append">;

/** Vertrag zwischen Koda-Ständen (Muster `path-reservation`), nie ändern: `Map<Pfad, Ende der Reihe>` am Adapter; das Ende wird nie abgelehnt. Ein anderer Bedarf bekommt ein neues Symbol. */
const LANES = Symbol.for("koda-agent.session-lanes");

function lanesOf(adapter: SessionAdapter): Map<string, Promise<void>> {
  const holder = adapter as SessionAdapter & { [LANES]?: Map<string, Promise<void>> };
  return (holder[LANES] ??= new Map<string, Promise<void>>());
}

export function createSessionSink(adapter: SessionAdapter, ensureDir: () => Promise<void>): SessionSink {
  /** Reiht `job` synchron beim Aufruf ein; er beginnt, wenn der vorige fertig ist, auch nach dessen Fehlschlag. */
  const inTurn = <T>(path: string, job: () => Promise<T>): Promise<T> => {
    const lanes = lanesOf(adapter);
    const next = (lanes.get(path) ?? Promise.resolve()).then(job);
    const tail = next.then(() => undefined, () => undefined);
    lanes.set(path, tail);
    void tail.then(() => { if (lanes.get(path) === tail) lanes.delete(path); });
    return next;
  };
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
    write: (path, data) => inTurn(path, async () => { await ensureDir(); await replace(path, data); }),
    append: (path, data, chain) => inTurn(path, async () => {
      if (chain?.broken === true) throw new Error("an earlier line of this run was not written");
      try {
        await ensureDir();
        await adapter.append(path, data);
      } catch (e) {
        if (chain !== undefined) chain.broken = true;
        throw e;
      }
    }),
  };
}
