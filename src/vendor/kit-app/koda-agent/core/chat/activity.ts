// vendored from obsidian-kit@0.177.0, src/apps/koda-agent/core/chat/activity.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/* Was Koda gerade tut — als Zustand, nicht als Ja/Nein.
 *
 * Anlass (Quicktask Johannes): „Wenn Koda aktiv ist, ohne etwas zu schreiben, dann weiss man
 * momentan nicht, ob gerade was passiert." Ein blosses Lebenszeichen reicht dafuer nicht: die
 * lange Stille sitzt VOR dem ersten Token und zwischen den Werkzeugschritten, und beides sieht
 * von aussen gleich aus. Die Zeile muss also die Taetigkeit tragen.
 *
 * Pure gehalten, damit die Abfolge einer echten Runde testbar ist, ohne Obsidian zu starten —
 * dieselbe Bauart wie src/core/agent/compaction/.
 *
 * Loest die transiente Blase `summarizingHint()` in der View ab: das war derselbe Mechanismus
 * an einem zweiten Ort, und zwei Orte fuer „Koda arbeitet" melden dasselbe Ereignis doppelt. */

import { capText } from "../../../../kit/text-clip";

export type ActivityEvent =
  /** ask() startet. */                       | { kind: "ask" }
  /** Tool-Call-Kopf da (Name bekannt), Argumente werden noch gepuffert generiert — die lange
   *  Stille aus Kit DEFAULT_TOOL_CALL_IDLE_TIMEOUT_MS braucht ein eigenes Lebenszeichen,
   *  sonst steht die Statuszeile noch auf "denkt nach" waehrend das Modell schon schreibt. */
                                              | { kind: "tool-call-head"; name: string }
  /** ein Werkzeug beginnt (args = roher JSON-String des Modells). */
                                              | { kind: "tool-start"; name: string; args: string }
  /** das Werkzeug ist zurueck. */            | { kind: "tool-end" }
  /** erstes/weiteres Antwort-Token. */       | { kind: "token" }
  /** erstes/weiteres Reasoning-Token. */     | { kind: "reasoning" }
  /** Stufe-2-Verdichtung laeuft an. */       | { kind: "summarizing" }
  /** abschliessender renderLog(). */         | { kind: "done" };

export interface Activity {
  busy: boolean;
  /** i18n-Key der Taetigkeit; leer im Ruhezustand. */
  labelKey: string;
  /** Platzhalter {0} des Keys; leer, wenn der Key keinen braucht. */
  labelArg: string;
}

export const IDLE: Activity = { busy: false, labelKey: "", labelArg: "" };

const THINKING: Activity = { busy: true, labelKey: "activity.thinking", labelArg: "" };

/** Das eine Feld, das eine Werkzeug-Taetigkeit fuer einen Menschen lesbar macht.
 *  `save_memory` fehlt bewusst: sein einziges Feld ist der volle Merksatz — als Zeilen-Suffix
 *  waere er zu lang und als Fragment irrefuehrend. Dort steht das Werkzeug fuer sich. */
const ARG_FIELD: Record<string, string> = {
  search_notes: "query",
  read_note: "path",
  list_notes: "folder",
  write_note: "path",
  write_skill: "name",
  related_notes: "path",
};

const KNOWN_TOOLS = new Set([...Object.keys(ARG_FIELD), "save_memory"]);

/** Weitere Werkzeuge mit einem kurzen Ziel, nur für die Zeile im Verlauf ({@link toolStepLine}): die Statuszeile hat für sie keinen eigenen Satz und bleibt beim allgemeinen. */
const STEP_FIELD: Record<string, string> = {
  ...ARG_FIELD,
  open_note: "path",
  edit_active_note: "path",
  move_note: "source_path",
  delete_note: "path",
  load_skill: "name",
  read_image: "path",
};

const ARG_MAX = 40;

function shorten(s: string): string {
  return capText(s, ARG_MAX);
}

/** Argument aus dem rohen Werkzeug-JSON ziehen. Alles, was schiefgehen kann, endet in `null`
 *  und damit im generischen Label — eine falsche Beschriftung waere schlimmer als eine grobe. */
function argFor(fields: Record<string, string>, name: string, rawArgs: string): string | null {
  const field = fields[name];
  if (field === undefined) return null;
  try {
    const parsed: unknown = JSON.parse(rawArgs);
    if (typeof parsed !== "object" || parsed === null) return null;
    const value = (parsed as Record<string, unknown>)[field];
    // Nicht-Text (Zahl, Objekt, fehlend) ist kein Anzeigewert: das Modell hat dann etwas
    // geschickt, das der Werkzeugvertrag nicht vorsieht — der generische Fall ist ehrlicher.
    return typeof value === "string" && value !== "" ? shorten(value) : null;
  } catch {
    return null;
  }
}

/** Die Pfade eines `write_notes`-Aufrufs; unlesbar oder leer → `null`. */
function notePaths(rawArgs: string): string[] | null {
  try {
    const notes = (JSON.parse(rawArgs) as { notes?: unknown } | null)?.notes;
    if (!Array.isArray(notes)) return null;
    const paths = notes.map((n: unknown) => (typeof n === "object" && n !== null ? (n as { path?: unknown }).path : null)).filter((p): p is string => typeof p === "string" && p !== "");
    return paths.length === 0 ? null : paths;
  } catch {
    return null;
  }
}

function toolActivity(name: string, rawArgs: string): Activity {
  if (name === "save_memory") return { busy: true, labelKey: "activity.tool.save_memory", labelArg: "" };
  const many = name === "write_notes" ? notePaths(rawArgs) : null;
  if (many !== null) return { busy: true, labelKey: "activity.tool.write_notes", labelArg: String(many.length) };
  const arg = argFor(ARG_FIELD, name, rawArgs);
  if (arg === null || !KNOWN_TOOLS.has(name)) {
    return { busy: true, labelKey: "activity.tool.generic", labelArg: shorten(name) };
  }
  return { busy: true, labelKey: `activity.tool.${name}`, labelArg: arg };
}

/** Die Zeile eines Werkzeugschritts im Verlauf: Ausgang, Werkzeug, Ziel aus dem Aufruf. Das Ergebnis selbst steht bewusst nicht darin:
 *  es ist der Text fürs Modell und immer deutsch (`core/agent/texts.ts`), in englischer Oberfläche stand sonst ein deutscher Satz im Chat. Aufgeklappt bleibt es unverändert lesbar. */
export function toolStepLine(name: string, rawArgs: string, result: string): string {
  const many = name === "write_notes" ? notePaths(rawArgs) : null;
  const target = many !== null ? shorten(many.join(", ")) : argFor(STEP_FIELD, name, rawArgs);
  return `${result.startsWith("ERROR: ") ? "✗" : "✓"} ${name}${target === null ? "" : `: ${target}`}`;
}

/** Jedes Ereignis bestimmt die Taetigkeit vollstaendig — `prev` geht bewusst nicht ein.
 *  Der Parameter bleibt in der Signatur, damit die Aufrufstelle wie ein `reduce` liest und
 *  eine spaetere Regel mit Gedaechtnis nichts umbaut. */
export function nextActivity(_prev: Activity, e: ActivityEvent): Activity {
  switch (e.kind) {
    // `tool-end` gehoert hierher, weil danach wieder das Modell dran ist — genau dort liegt
    // die zweite tote Phase, in der frueher nichts zu sehen war.
    case "ask":
    case "reasoning":
    case "tool-end":
      return THINKING;
    case "token":
      return { busy: true, labelKey: "activity.writing", labelArg: "" };
    case "summarizing":
      return { busy: true, labelKey: "activity.summarizing", labelArg: "" };
    case "tool-start":
      return toolActivity(e.name, e.args);
    case "tool-call-head":
      return { busy: true, labelKey: "activity.writingToolCall", labelArg: shorten(e.name) };
    case "done":
      return IDLE;
  }
}
