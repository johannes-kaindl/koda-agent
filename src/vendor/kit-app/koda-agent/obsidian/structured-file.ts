// vendored from obsidian-kit@0.175.0, src/apps/koda-agent/obsidian/structured-file.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/** Vorbereiten einer ganzen `.canvas`- oder `.base`-Datei vom Modell, vor Freigabe und Schreiben (Spec 2026-12-30 „Koda schreibt .base und .canvas“, Teil 1).
 *  Was kaputt ist, wird nicht geschrieben; die Meldung liest das Modell. Die Aufbau-Regeln liegen in code-kit (`canvas-check`, `base-check`, `external-refs`).
 *
 *  Die Umschreibungen für Notizen laufen hier NICHT über die ganze Datei (sie könnten JSON oder YAML beschädigen). Eine Textkarte rendert Obsidian als
 *  Markdown: nur dort werden Abfragen stillgelegt, und nur dann wird die Datei neu als JSON geschrieben. */
import { checkBase, type BaseProblem } from "../../../kit/base-check";
import { checkCanvas, type CanvasCheck, type CanvasProblem } from "../../../kit/canvas-check";
import { errorMessage } from "../../../kit/error-message";
import { externalRefs } from "../../../kit/external-refs";
import { isRecord } from "../../../kit/is-record";
import { unwrapAnswer } from "../../../kit/llm-answer";
import { quietMarkdown } from "../../../kit/quiet-code";
import { KODA_BASES_VIEW_TYPE } from "../core/abilities/base-ref";

export type StructuredKind = "base" | "canvas";

export interface StructuredDeps {
  parseYaml(text: string): unknown;
  /** Gibt es eine Datei unter diesem Pfad (jede Endung)? Nur für den Hinweis auf Datei-Karten ohne Ziel. */
  exists(path: string): boolean | Promise<boolean>;
}

/** `quieted`: in einer Textkarte wurde eine Abfrage stillgelegt, `text` ist neu geschrieben. `newImages`: Quellen, aus denen eine
 *  Base neu Bilder lädt. `steers`: die Base trägt (oder trug) eine Ansicht, aus der Koda Kontext übernimmt. */
export type StructuredResult =
  | { ok: true; text: string; quieted: boolean; newRefs: string[]; newImages: string[]; steers: boolean; notes: string[] }
  | { ok: false; error: string };

const MAX_NOTES = 10;

export function structuredKind(path: string): StructuredKind | null {
  const lower = path.toLowerCase();
  if (lower.endsWith(".canvas")) return "canvas";
  return lower.endsWith(".base") ? "base" : null;
}

/** Modelle packen die Datei gern in einen Zaun. Nur dann wird angefasst: ohne Zaun bleibt der Text Zeichen für Zeichen. */
const unfenced = (content: string): string => (content.trimStart().startsWith("```") ? unwrapAnswer(content, { keepIndent: true }) : content);

const where = (at: string): string => (at === "" ? "" : `${at}: `);

function canvasSentence(p: CanvasProblem): string {
  const detail = p.detail ?? "";
  switch (p.code) {
    case "json": return `kein gültiges JSON, Zeile ${p.line ?? 1}, Spalte ${p.col ?? 1}: ${detail}`;
    case "not-object": return "oben steht kein Objekt mit `nodes` und `edges`";
    case "not-list": return `\`${p.at}\` ist keine Liste`;
    case "not-entry": return `${where(p.at)}ist kein Objekt`;
    case "id": return `${where(p.at)}die id fehlt`;
    case "duplicate-id": return `${where(p.at)}die id "${detail}" gibt es schon`;
    case "type": return `${where(p.at)}type muss text, file, link oder group sein`;
    case "geometry": return `${where(p.at)}\`${detail}\` muss eine Zahl sein`;
    case "field": return `${where(p.at)}das Feld \`${detail}\` fehlt`;
    case "endpoint": return `${where(p.at)}zeigt auf keine vorhandene Karte: "${detail}"`;
    case "side": return `${where(p.at)}${detail} muss top, right, bottom oder left sein`;
  }
}

function baseSentence(p: BaseProblem): string {
  switch (p.code) {
    case "not-map": return "oben steht keine Zuordnung (zum Beispiel `views:` oder `filters:`)";
    case "not-list": return `\`${p.at}\` ist keine Liste`;
    case "not-entry": return `${where(p.at)}ist keine Zuordnung`;
    case "view-type": return `${where(p.at)}der type fehlt`;
    case "view-name": return `${where(p.at)}der name fehlt`;
    case "group": return `${where(p.at)}braucht property (Name der Spalte) und direction`;
    case "not-text": return `${where(p.at)}ist kein Text`;
    case "filter": return `\`${p.at}\` ist weder ein Text noch and/or/not mit einer Liste`;
    case "section": return `\`${p.at}\` ist keine Zuordnung`;
  }
}

const refused = (kind: StructuredKind, sentences: string[]): string =>
  `Nicht geschrieben: ${sentences.length === 1 ? sentences[0] : `das ist keine gültige ${kind === "canvas" ? "Canvas" : "Base"}:\n- ${sentences.join("\n- ")}`}`;

/** Die Zeile eines YAML-Fehlers, soweit der Leser sie nennt (`linePos` oder „line N“ in der Meldung). */
function yamlError(error: unknown): string {
  const pos: unknown = isRecord(error) || error instanceof Error ? (error as { linePos?: unknown }).linePos : undefined;
  const first: unknown = Array.isArray(pos) ? pos[0] : undefined;
  const message = errorMessage(error);
  const line = isRecord(first) && typeof first.line === "number" ? String(first.line) : /\bline (\d+)/i.exec(message)?.[1];
  return `kein gültiges YAML${line === undefined ? "" : `, Zeile ${line}`}: ${message}`;
}

type Read = { ok: true; value: Record<string, unknown> } | { ok: false; error: string };

function read(kind: StructuredKind, text: string, deps: StructuredDeps): Read {
  if (kind === "canvas") {
    const checked: CanvasCheck = checkCanvas(text);
    return checked.ok ? checked : { ok: false, error: refused(kind, checked.problems.map(canvasSentence)) };
  }
  let value: unknown;
  try {
    value = deps.parseYaml(text);
  } catch (error) {
    return { ok: false, error: refused(kind, [yamlError(error)]) };
  }
  const problems = checkBase(value);
  // `checkBase` ohne Befund heißt: oben steht eine Zuordnung.
  return problems.length === 0 ? { ok: true, value: value as Record<string, unknown> } : { ok: false, error: refused(kind, problems.map(baseSentence)) };
}

/** Prüft einen fertigen Stand, auch den aus einer Teil-Übernahme im Prüfdialog: `null`, wenn er geschrieben werden darf. */
export function structuredProblem(kind: StructuredKind, text: string, deps: StructuredDeps): string | null {
  const r = read(kind, text, deps);
  return r.ok ? null : r.error;
}

/** Der Stand, gegen den neue Netzadressen gemessen werden. Lässt er sich nicht lesen, zählt der Rohtext. */
function previous(kind: StructuredKind, before: string, deps: StructuredDeps): unknown {
  try {
    return kind === "canvas" ? JSON.parse(before) : deps.parseYaml(before);
  } catch {
    return before;
  }
}

const nodesOf = (value: unknown): Record<string, unknown>[] => (isRecord(value) && Array.isArray(value.nodes) ? value.nodes.filter(isRecord) : []);

/** Jede `url` einer Link-Karte zählt, auch ohne Netzschema (`data:`): die Karte lädt sie beim Öffnen. */
const linkUrls = (value: unknown): string[] => nodesOf(value).flatMap((n) => (n.type === "link" && typeof n.url === "string" && n.url !== "" ? [n.url] : []));

const viewsOf = (value: unknown): Record<string, unknown>[] => (isRecord(value) && Array.isArray(value.views) ? value.views.filter(isRecord) : []);

/** Was eine Ansicht lädt, ohne dass die Adresse in der Datei steht: die Eigenschaft unter `image` (Karten-Ansicht, gemessen an
 *  Obsidian 1.16.2), bei einer Formel samt ihrem Ausdruck, damit auch dessen Änderung zählt. */
function imageSources(value: unknown): string[] {
  const formulas = isRecord(value) && isRecord(value.formulas) ? value.formulas : {};
  return viewsOf(value).flatMap((view) => {
    if (typeof view.image !== "string" || view.image === "") return [];
    const expression = view.image.startsWith("formula.") ? formulas[view.image.slice("formula.".length)] : undefined;
    return [typeof expression === "string" ? `${view.image} = ${expression}` : view.image];
  });
}

const steersKodaContext = (value: unknown): boolean => viewsOf(value).some((view) => view.type === KODA_BASES_VIEW_TYPE);

/** Was in `next` steht und in `before` nicht, ohne Doppelte. */
const added = (next: string[], before: string[]): string[] => {
  const known = new Set(before);
  return [...new Set(next.filter((entry) => !known.has(entry)))];
};

/** Legt Abfragen in Textkarten still; was auf der Karte mit derselben id schon stand, bleibt. `true`, wenn sich eine Karte geändert hat. */
function quietCards(value: Record<string, unknown>, before: unknown): boolean {
  const old = new Map(nodesOf(before).flatMap((n) => (typeof n.id === "string" && typeof n.text === "string" ? [[n.id, n.text] as const] : [])));
  let changed = false;
  for (const node of nodesOf(value)) {
    if (node.type !== "text" || typeof node.text !== "string") continue;
    const keep = old.get(String(node.id));
    const quiet = quietMarkdown(node.text, keep === undefined ? {} : { keep });
    if (quiet !== node.text) {
      node.text = quiet;
      changed = true;
    }
  }
  return changed;
}

async function missingTargets(value: Record<string, unknown>, deps: StructuredDeps): Promise<string[]> {
  const notes: string[] = [];
  for (const node of nodesOf(value)) {
    if (notes.length === MAX_NOTES) break;
    if (node.type === "file" && typeof node.file === "string" && !(await deps.exists(node.file))) notes.push(`Datei-Karte zeigt auf nichts: ${node.file}`);
  }
  return notes;
}

/** `before` ist der Stand auf der Platte, beim Anlegen leer. */
export async function prepareStructured(kind: StructuredKind, content: string, before: string, deps: StructuredDeps): Promise<StructuredResult> {
  let text = unfenced(content);
  const checked = read(kind, text, deps);
  if (!checked.ok) return checked;
  const { value } = checked;
  const old = previous(kind, before, deps);
  const quieted = kind === "canvas" && quietCards(value, old);
  if (quieted) text = JSON.stringify(value, null, "\t");
  const calls = { calls: kind === "base" };
  const newRefs = added([...externalRefs(value, calls), ...linkUrls(value)], [...externalRefs(old, calls), ...linkUrls(old)]);
  const newImages = added(imageSources(value), imageSources(old));
  const steers = steersKodaContext(value) || steersKodaContext(old);
  const notes = kind === "canvas" ? await missingTargets(value, deps) : ["Filter- und Formelausdrücke wurden nicht geprüft."];
  return { ok: true, text, quieted, newRefs, newImages, steers, notes };
}
