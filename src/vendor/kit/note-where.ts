// vendored from obsidian-kit@0.168.0, src/pure/note-where.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/** Frontmatter-Filter eines Werkzeugs, das Notizen auflistet: Feld, Operator, Wert, alle Bedingungen zusammen (UND). „Alle offenen Aufgaben eines Projekts“ soll ein Aufruf
 *  sein, nicht „alles listen und selbst durchsehen“. Das hier ist STRUKTURELL, kein Urteil über Treffergüte; Retrieval bleibt bei vault-retrieval.
 *  Herkunft: koda-agent `core/tools/where.ts` (Welle 50, BR-13). `lang` ist neu und steht auf „de“, damit Koda dieselben Texte behält. */
import type { ToolLang } from "./tool-provider";
import { nf } from "./note-fields";

export const WHERE_OPS = ["=", "!=", "contains", "exists", "missing"] as const;
export type WhereOp = (typeof WHERE_OPS)[number];
export interface WhereClause { field: string; op: WhereOp; value?: string }

export type WhereParse = { ok: true; clauses: WhereClause[] } | { ok: false; error: string };

const OPS_TEXT = WHERE_OPS.map((o) => `"${o}"`).join(", ");

/** Prüft die Modell-Eingabe. Fehler sind Werte mit Klartext: ein stillschweigend verworfener
 *  Filter lieferte eine vollständig aussehende, aber ungefilterte Liste — genau die
 *  Fehlerklasse, gegen die list_notes antritt. */
export function parseWhere(raw: unknown, lang: ToolLang = "de"): WhereParse {
  const say = (de: string, en: string): { ok: false; error: string } => ({ ok: false, error: lang === "de" ? de : en });
  if (raw === undefined || raw === null) return { ok: true, clauses: [] };
  if (!Array.isArray(raw)) {
    return say(
      `where muss eine Liste von Bedingungen sein, z. B. [{"field":"status","op":"=","value":"offen"}] — bekommen: ${typeof raw}.`,
      `where has to be a list of conditions, e.g. [{"field":"status","op":"=","value":"open"}] — got: ${typeof raw}.`,
    );
  }
  const clauses: WhereClause[] = [];
  for (const [i, c] of raw.entries()) {
    const at = `where[${i}]`;
    if (typeof c !== "object" || c === null) return say(`${at} ist keine Bedingung (erwartet {field, op, value}).`, `${at} is not a condition (expected {field, op, value}).`);
    const o = c as Record<string, unknown>;
    if (typeof o.field !== "string" || o.field.trim() === "") return say(`${at}: field fehlt (Name des Frontmatter-Felds).`, `${at}: field is missing (name of the frontmatter field).`);
    const op = o.op;
    if (typeof op !== "string" || !(WHERE_OPS as readonly string[]).includes(op)) {
      return say(`${at}: unbekannter Operator "${String(op)}" — erlaubt sind ${OPS_TEXT}.`, `${at}: unknown operator "${String(op)}" — allowed are ${OPS_TEXT}.`);
    }
    if (op === "exists" || op === "missing") {
      clauses.push({ field: o.field.trim(), op });
      continue;
    }
    const v = o.value;
    if (typeof v !== "string" && typeof v !== "number" && typeof v !== "boolean") {
      return say(`${at}: value fehlt (Operator "${op}" braucht einen Wert).`, `${at}: value is missing (operator "${op}" needs one).`);
    }
    clauses.push({ field: o.field.trim(), op: op as WhereOp, value: String(v) });
  }
  return { ok: true, clauses };
}

const norm = (s: string): string => nf(s).trim().toLowerCase();

/** Die Werte eines Felds als Texte; Liste → ein Text je Element. Leere Werte fallen weg:
 *  „leer“ und „fehlt“ sind für die Übersicht dasselbe (wie `formatFieldValue`). */
function textsOf(v: unknown): string[] {
  const items = Array.isArray(v) ? v : [v];
  const out: string[] = [];
  for (const x of items) {
    if (x === null || x === undefined) continue;
    if (typeof x === "string" || typeof x === "number" || typeof x === "boolean" || typeof x === "bigint") {
      const s = norm(String(x));
      if (s !== "") out.push(s);
    }
  }
  return out;
}

function valuesOf(fm: Record<string, unknown> | null, field: string): string[] {
  // hasOwnProperty: `field: "toString"` darf nicht den geerbten Prototyp-Eintrag treffen.
  if (fm === null || !Object.prototype.hasOwnProperty.call(fm, field)) return [];
  return textsOf(fm[field]);
}

/** Alle Bedingungen müssen gelten (UND). `=` ist ein ganzer Wert (auf Listen: ein Element),
 *  `contains` ein Teilstring. Ein fehlendes Feld erfüllt weder `=` noch `contains`, wohl
 *  aber `!=` und `missing`. */
export function matchesWhere(fm: Record<string, unknown> | null, clauses: WhereClause[]): boolean {
  return clauses.every((c) => {
    const vals = valuesOf(fm, c.field);
    const want = norm(c.value ?? "");
    switch (c.op) {
      case "exists": return vals.length > 0;
      case "missing": return vals.length === 0;
      case "=": return vals.includes(want);
      case "!=": return !vals.includes(want);
      case "contains": return vals.some((v) => v.includes(want));
    }
  });
}

/** Der Filter lesbar für die Kopfzeile eines Ergebnisses. */
export function describeWhere(clauses: WhereClause[], lang: ToolLang = "de"): string {
  const de = lang === "de";
  return clauses.map((c) => {
    if (c.op === "exists") return `${c.field} ${de ? "gesetzt" : "set"}`;
    if (c.op === "missing") return `${c.field} ${de ? "fehlt" : "missing"}`;
    return `${c.field} ${c.op} "${c.value ?? ""}"`;
  }).join(de ? " UND " : " AND ");
}
