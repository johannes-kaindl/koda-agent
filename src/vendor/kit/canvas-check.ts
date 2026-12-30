// vendored from code-kit@0.152.0, src/ts/pure/canvas-check.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
// Origin: written here for Koda (koda-agent, 2026-12-30): a model writes a whole `.canvas` file, and a broken one must not reach
// the vault. Structure per JSON Canvas 1.0 (jsoncanvas.org). Says only WHAT is wrong, as codes: the wording is the caller's.
//
// Not checked on purpose: colors, `label`, `fromEnd`/`toEnd`, `subpath`, unknown keys and unknown values of optional fields (a file
// that Obsidian or a plugin reads more of than this module knows stays writable). Whether the target of a file card exists needs a
// file system and is the caller's. Edge ids are unique among edges; a node and an edge with the same id pass.
import { isRecord } from "./is-record";
import { parseJson } from "./json-document";

export type CanvasProblemCode =
  | "json" | "not-object" | "not-list" | "not-entry" | "id" | "duplicate-id" | "type" | "geometry" | "field" | "endpoint" | "side";

/** `at`: `""`, `"nodes"`, `"edges"`, `"nodes[2]"` or `"edges[0]"`. `detail`: the field, or the duplicate or missing id; for `json`
 *  the message of the engine, which may quote the text. `line`/`col` only for `json`. */
export interface CanvasProblem { code: CanvasProblemCode; at: string; detail?: string; line?: number; col?: number }

export type CanvasCheck = { ok: true; value: Record<string, unknown> } | { ok: false; problems: CanvasProblem[] };

const MAX_PROBLEMS = 10;
/** The one field each node type cannot do without. A text card may be empty; a file or link card may not point at nothing. */
const NEEDED: ReadonlyMap<string, { field: string; empty: boolean } | null> = new Map([
  ["text", { field: "text", empty: true }],
  ["file", { field: "file", empty: false }],
  ["link", { field: "url", empty: false }],
  ["group", null],
]);
const GEOMETRY = ["x", "y", "width", "height"] as const;
const SIDES: ReadonlySet<unknown> = new Set(["top", "right", "bottom", "left"]);
const ENDS = [["fromNode", "fromSide"], ["toNode", "toSide"]] as const;

const isId = (v: unknown): v is string => typeof v === "string" && v !== "";

export function checkCanvas(text: string): CanvasCheck {
  const parsed = parseJson(text);
  if (!parsed.ok) return { ok: false, problems: [{ code: "json", at: "", detail: parsed.error, line: parsed.line, col: parsed.col }] };
  const value: unknown = parsed.value;
  if (!isRecord(value)) return { ok: false, problems: [{ code: "not-object", at: "" }] };

  const problems: CanvasProblem[] = [];
  const add = (code: CanvasProblemCode, at: string, detail?: string): void => {
    if (problems.length < MAX_PROBLEMS) problems.push({ code, at, ...(detail === undefined ? {} : { detail }) });
  };
  const list = (key: "nodes" | "edges"): unknown[] => {
    const v = value[key];
    if (v === undefined) return [];
    if (Array.isArray(v)) return v;
    add("not-list", key);
    return [];
  };
  /** The id of one entry, unique within `seen`. */
  const claim = (entry: Record<string, unknown>, at: string, seen: Set<string>): void => {
    if (!isId(entry.id)) add("id", at);
    else if (seen.has(entry.id)) add("duplicate-id", at, entry.id);
    else seen.add(entry.id);
  };

  const nodes = new Set<string>();
  list("nodes").forEach((node, i) => {
    const at = `nodes[${i}]`;
    if (!isRecord(node)) return add("not-entry", at);
    claim(node, at, nodes);
    const needed = typeof node.type === "string" ? NEEDED.get(node.type) : undefined;
    if (needed === undefined) add("type", at);
    for (const key of GEOMETRY) {
      if (!Number.isFinite(node[key])) { add("geometry", at, key); break; }
    }
    if (needed) {
      const v = node[needed.field];
      if (typeof v !== "string" || (!needed.empty && v === "")) add("field", at, needed.field);
    }
  });

  const edges = new Set<string>();
  list("edges").forEach((edge, i) => {
    const at = `edges[${i}]`;
    if (!isRecord(edge)) return add("not-entry", at);
    claim(edge, at, edges);
    for (const [node, side] of ENDS) {
      const target = edge[node];
      if (typeof target !== "string" || !nodes.has(target)) add("endpoint", at, typeof target === "string" ? target : node);
      if (edge[side] !== undefined && !SIDES.has(edge[side])) add("side", at, side);
    }
  });

  return problems.length === 0 ? { ok: true, value } : { ok: false, problems };
}
