// vendored from obsidian-kit@0.175.0, src/apps/koda-agent/obsidian/session-sink.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/* Schreibweg des Sitzungsprotokolls (`sessions/current.jsonl`). Ersetzt wird über den Kit-Weg `.tmp` → `.prev` → Ziel (`adapter.write` kürzte vor dem Schreiben auf 0);
   Anhängen steht in derselben Reihe: ein `append` zwischen Beiseitelegen und Umbenennen legte das Ziel neu an und ließe das Ersetzen scheitern.
   Die Reihe liegt am Adapter, nicht im Modul (dort hält sie `runExclusive`): beim Neuladen des Plugins hat die neue Instanz eine eigene Modulkopie, und ihr Lesen muss hinter allem stehen, was die alte vorgemerkt hat. */
import type { DataAdapter } from "obsidian";
import { REPLACE_PREV_SUFFIX, replaceTextSafely, type ReplaceFileAdapter } from "../../../kit-obsidian/replace-file-safely";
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
  const dropPrev = async (path: string): Promise<void> => {
    const prev = `${path}${REPLACE_PREV_SUFFIX}`;
    try { if (await adapter.exists(prev)) await adapter.remove(prev); } catch (e) { console.warn("Koda: removing an old session file failed", e); }
  };
  const textAt = async (path: string): Promise<string | null> => ((await adapter.exists(path)) ? new TextDecoder().decode(await adapter.readBinary(path)) : null);
  /** Leer oder voller Nullbytes: So lässt ein Stromausfall eine Datei zurück, deren Name schon stand, ihr Inhalt noch nicht. Was Koda schreibt, ist nie leer (`SessionStore`). */
  const readable = (text: string | null): text is string => text !== null && /[^\0]/.test(text);
  const readOrRestore = async (path: string): Promise<string | null> => {
    const text = await textAt(path);
    // Liegt beides da, ist `.prev` ein Rest: Das Aufräumen scheiterte, und der alte Text stünde dort weiter, auch wenn ihn die Person längst verworfen hat.
    if (readable(text)) { await dropPrev(path); return text; }
    const prev = `${path}${REPLACE_PREV_SUFFIX}`, old = await textAt(prev);
    if (!readable(old)) return text;
    if (text !== null) await adapter.remove(path);
    await adapter.rename(prev, path);
    return old;
  };
  return {
    read: (path) => inTurn(path, () => readOrRestore(path)),
    write: (path, data) => inTurn(path, async () => { await ensureDir(); await replace(path, data); }),
    append: (path, data, chain) => inTurn(path, async () => {
      if (chain?.broken === true) throw new Error("an earlier line of this run was not written");
      try {
        await ensureDir();
        // Nach einem gescheiterten Ersetzen liegt nur `.prev` da: Das Anhängen begänne sonst eine neue Datei ohne den alten Stand.
        if (!(await adapter.exists(path))) await readOrRestore(path);
        await adapter.append(path, data);
      } catch (e) {
        if (chain !== undefined) chain.broken = true;
        throw e;
      }
    }),
  };
}
