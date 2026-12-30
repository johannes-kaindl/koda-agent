// vendored from code-kit@0.152.0, src/ts/pure/base-check.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
// Origin: written here for Koda (koda-agent, 2026-12-30): a model writes a whole `.base` file, and a broken one must not reach the
// vault. The input is the PARSED YAML (the parser is the host's). Structure as Obsidian Bases reads it. Says only WHAT is wrong,
// as codes: the wording is the caller's.
//
// Not checked on purpose: whether a filter or formula expression works, unknown keys and unknown view types (views of other
// plugins). A key without a value (`filters:`, YAML `null`) reads as not there.
import { isRecord } from "./is-record";

export type BaseProblemCode = "not-map" | "not-list" | "not-entry" | "view-type" | "filter" | "section";
/** `at`: `""`, `"views"`, `"views[1]"`, `"filters"`, `"views[1].filters"` or the name of the section. */
export interface BaseProblem { code: BaseProblemCode; at: string }

const MAX_PROBLEMS = 10;
const SECTIONS = ["formulas", "properties", "summaries"] as const;
const OPERATORS: ReadonlySet<string> = new Set(["and", "or", "not"]);

const absent = (v: unknown): boolean => v === undefined || v === null;

/** A text, or a map with exactly one of `and`/`or`/`not` over a list of filters (`not` also over a single one). A stack, not
 *  recursion, and every map once: YAML anchors can build a filter that contains itself. */
function isFilter(filter: unknown): boolean {
  const open: unknown[] = [filter];
  const seen = new Set<unknown>();
  while (open.length > 0) {
    const node = open.pop();
    if (typeof node === "string" || seen.has(node)) continue;
    if (!isRecord(node)) return false;
    seen.add(node);
    const keys = Object.keys(node);
    const operator = keys[0];
    if (keys.length !== 1 || operator === undefined || !OPERATORS.has(operator)) return false;
    const operands = node[operator];
    if (Array.isArray(operands)) for (const operand of operands) open.push(operand);
    else if (operator === "not") open.push(operands);
    else return false;
  }
  return true;
}

export function checkBase(value: unknown): BaseProblem[] {
  if (!isRecord(value)) return [{ code: "not-map", at: "" }];
  const problems: BaseProblem[] = [];
  const add = (code: BaseProblemCode, at: string): void => {
    if (problems.length < MAX_PROBLEMS) problems.push({ code, at });
  };

  if (!absent(value.filters) && !isFilter(value.filters)) add("filter", "filters");
  const views = value.views;
  if (Array.isArray(views)) {
    views.forEach((view, i) => {
      const at = `views[${i}]`;
      if (!isRecord(view)) return add("not-entry", at);
      if (typeof view.type !== "string" || view.type === "") add("view-type", at);
      if (!absent(view.filters) && !isFilter(view.filters)) add("filter", `${at}.filters`);
    });
  } else if (!absent(views)) add("not-list", "views");
  for (const key of SECTIONS) {
    if (!absent(value[key]) && !isRecord(value[key])) add("section", key);
  }
  return problems;
}
