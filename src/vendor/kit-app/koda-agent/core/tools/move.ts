// vendored from obsidian-kit@0.177.0, src/apps/koda-agent/core/tools/move.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import { resolveNotePath, READ_EXTENSIONS } from "./path-guard";
import { writePolicy } from "./write-policy";
import { vaultDirname } from "../../../../kit/vault-path";

export type MoveDecision = "free" | "confirm";

/** Freigaberegel fuers Verschieben. Sie fragt BEIDE Orte, und das ist der ganze
 *  Unterschied zu `writePolicy`.
 *
 *  Ein Schreibvorgang hat einen Ort, ein Move hat zwei — und der raeumliche
 *  Freibrief des Koda-Ordners ("das ist Kodas eigener Kram, dein Vault bleibt
 *  unberuehrt") gilt nur, solange beide Enden darin liegen. Wer nur die Quelle
 *  pruefte, koennte aus dem Koda-Ordner heraus ueberall hin schreiben; wer nur
 *  das Ziel pruefte, koennte jede Notiz des Vaults ohne Rueckfrage einsammeln.
 *
 *  Umgesetzt als UND ueber `writePolicy`, nicht als eigene Pfadlogik: die
 *  Skills-Ausnahme und der segmentgenaue, case-insensitive Vergleich sind dort
 *  schon entschieden und getestet. Eine zweite Fassung derselben Regel liefe
 *  auseinander, sobald jemand nur eine von beiden anfasst. */
export function movePolicy(source: string, destination: string, kodaFolder: string, libraryFolder: string | null = null): MoveDecision {
  // Die Quelle wird als `replace` gefragt: ein Move nimmt der Quelle ihren Platz, und `<Koda>/Memory.md` ist die eine Datei, die der
  // Prompt unter genau diesem Namen liest — verschoben oder umbenannt verschwindet das Gedaechtnis daraus (Entscheidung Johannes
  // 2026-10-25). Das Ziel bleibt `create`-artig: ein Move nach `Koda/Memory.md` landet auf freiem Platz (ein belegtes Ziel lehnt
  // `move_note` ab), das ist der Fall, in dem eine Datei zum Gedaechtnis wird, ohne dass eines verloren geht.
  const beide = writePolicy(source, kodaFolder, "replace", libraryFolder) === "free"
    && writePolicy(destination, kodaFolder, undefined, libraryFolder) === "free";
  return beide ? "free" : "confirm";
}

/** Was ein Move ist, wenn man ihn ausgerechnet hat. `kind` unterscheidet Umbenennen
 *  (gleicher Ordner) von Verschieben — nicht fuer die Mechanik, die ist identisch,
 *  sondern fuer die Meldung an Modell und Nutzer: "umbenannt" und "verschoben"
 *  beschreiben verschiedene Vorgaenge, und wer beides "verschoben" nennt, macht die
 *  Rueckmeldung an genau der Stelle unscharf, an der der Nutzer sie prueft. */
export interface MovePlan {
  source: string;
  destination: string;
  kind: "rename" | "move";
}


const extension = (path: string): string => path.slice(path.lastIndexOf(".")).toLowerCase();

/** Beide Pfade durch denselben Guard wie `read_note` — kein Traversal, `.md`, `.base`
 *  oder `.canvas`, vault-relativ, und die Endung bleibt: ein Verschieben macht aus einer
 *  Notiz keine Canvas. Identische Pfade sind ein Fehler und keine Nulloperation:
 *  das Modell hat sich dann verrechnet, und ein stilles "ok" bestaerkt es darin. */
export function planMove(source: string, destination: string): MovePlan {
  const from = resolveNotePath(source, READ_EXTENSIONS);
  const to = resolveNotePath(destination, READ_EXTENSIONS);
  if (from === to) throw new Error(`Quelle und Ziel sind der gleiche Pfad: "${from}"`);
  if (extension(from) !== extension(to)) throw new Error(`Die Endung darf beim Verschieben nicht wechseln: "${from}" → "${to}"`);
  return { source: from, destination: to, kind: vaultDirname(from) === vaultDirname(to) ? "rename" : "move" };
}
