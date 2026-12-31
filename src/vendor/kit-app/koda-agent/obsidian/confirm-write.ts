// vendored from obsidian-kit@0.176.0, src/apps/koda-agent/obsidian/confirm-write.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import { isAgentLibraryProtected } from "../../../kit/agent-library";
import { Notice, type App } from "obsidian";
import "../strings";
import { changeFeedbackText, createChangeReviewHook, openChangeReview, type ChangeReviewHookOptions, type ChangeReviewMode, type InNoteReview } from "../../../kit-obsidian/change-review";
import { resolveCriticReviewStrings } from "../../../kit-obsidian/critic-review-strings";
import { askChoice } from "../../../kit-obsidian/choice-modal";
import { compareTexts } from "../../../kit/change-review";
import { markRevision } from "../../../kit/critic-proposal";
import { isInFolder } from "../../../kit/folder-scope";
import { ARBEITEN_SUBFOLDER } from "../core/abilities/types";
import { MEMORY_FILE, SKILLS_SUBFOLDER } from "../core/tools/write-policy";
import { diffLines } from "../../../kit/diff";
import { renderRedline, type RedlineSegment } from "../../../kit-obsidian/redline";
import { changesInsideTag } from "../../../kit/quiet-decision";
import { t } from "../../../kit/i18n";
import type { ConfirmWritePort, DeleteRequest, MoveRequest, WriteFileRequest, WriteRequest, WriteVerdict } from "./vault-tools";
import { normalizeVaultDir } from "../../../kit/vault-path";
import { markedPath } from "../../../kit/marked-path";
import { linksFollowMoves } from "../../../kit-obsidian/link-update-setting";
import { structuredKind } from "./structured-file";

/** Wie viele Notizen hierher verlinken, als Satz. Getrennt nach Vorgang, weil die Zahl
 *  Verschiedenes bedeutet: beim Verschieben werden die Links MITGEZOGEN (eine Zusage),
 *  beim Loeschen BRECHEN sie (eine Warnung). Dieselbe Zahl, gegenteilige Nachricht — sie
 *  neutral zu formulieren waere die schlechteste der drei Moeglichkeiten. */
function backlinkLine(n: number, destructive: boolean): string {
  if (n === 0) return destructive ? "" : t("confirm.backlinks.none");
  if (destructive) {
    return n === 1 ? t("confirm.delete.backlinks.one") : t("confirm.delete.backlinks.many", String(n));
  }
  return n === 1 ? t("confirm.backlinks.one") : t("confirm.backlinks.many", String(n));
}

/** Quelle → Ziel als zwei beschriftete Zeilen statt eines Pfeils in einer: Pfade sind lang,
 *  und in einer Zeile bricht der Umbruch mitten im Pfad — dann ist nicht mehr erkennbar,
 *  wo der eine aufhoert und der andere anfaengt. */
function pathPair(parent: HTMLElement, from: string, to: string): void {
  const box = parent.createDiv({ cls: "koda-move-paths" });
  for (const [label, value] of [[t("confirm.move.from"), from], [t("confirm.move.to"), to]]) {
    const row = box.createDiv({ cls: "koda-move-row" });
    row.createEl("strong", { text: `${label}: ` });
    row.createSpan({ cls: "koda-move-path", text: value });
  }
}

/** Schreibfreigabe mit Vorschau. Drei Vorgaenge, EIN Modal (UI-STANDARD §2):
 *  create/append zeigen den neuen Text, replace den Zeilen-Diff, move/delete die
 *  betroffenen Pfade und die Reichweite ueber die Backlinks.
 *  Esc/Wegklicken = Ablehnung (loest genau einmal auf). */
export async function confirmWrite(app: App, req: WriteRequest, signal?: AbortSignal): Promise<WriteVerdict> {
  const view = req.kind === "write" ? writeView(req) : req.kind === "move" ? moveView(app, req) : deleteView(req);
  const folder = req.kind === "delete" ? undefined : req.offerFolder;
  const vault = req.kind !== "delete" && req.offerVault === true;
  const answer = await askChoice(app, {
    title: view.title,
    render: view.render,
    cancelLabel: t("confirm.cancel"),
    options: [
      { value: "ok", label: view.ok, ...(view.destructive ? { destructive: true } : { cta: true }) },
      ...(folder === undefined ? [] : [{ value: "folder", label: t(req.kind === "move" ? "confirm.move.folder" : "confirm.write.folder") }]),
      ...(vault ? [{ value: "vault", label: t("confirm.write.vault") }] : []),
    ],
    // „Stopp“ während der Dialog offen steht: ablehnen und schließen, sonst schriebe ein späteres „Schreiben“ für einen beendeten Lauf.
    ...(signal === undefined ? {} : { signal }),
  });
  if (answer === "folder") return { ok: true, grantFolder: true };
  return answer === "vault" ? { ok: true, grantVault: true } : answer === "ok";
}

/** EINE Freigabe für mehrere neue Notizen und Anhänge: je Eintrag ein Häkchen (vorbelegt), Pfad und Inhalt aufklappbar. Ergebnis: die Stellen der gewählten Einträge, `null` = abgelehnt. */
export async function confirmBatch(app: App, items: readonly WriteFileRequest[], alsoFree: readonly string[] = [], signal?: AbortSignal): Promise<{ chosen: number[]; grantVault?: boolean } | null> {
  const chosen = new Set(items.map((_, i) => i));
  // Nur wenn kein Eintrag Koda steuert.
  const vault = items.every((item) => item.offerVault === true);
  const answer = await askChoice(app, {
    title: t("confirm.batch.title", String(items.length)),
    render: (contentEl) => {
      // Was in diesem Aufruf ohne Rückfrage geschrieben wird (Koda-Ordner, freigegebene Ordner), steht sichtbar dabei.
      if (alsoFree.length > 0) contentEl.createDiv({ cls: "koda-move-note", text: t("confirm.batch.free", alsoFree.map(markedPath).join(", ")) });
      if (vault) contentEl.createDiv({ cls: "koda-move-note", text: t("confirm.write.vaultHint") });
      const list = contentEl.createDiv({ cls: "koda-preview" });
      items.forEach((item, i) => {
        const row = list.createDiv({ cls: "koda-batch-item" });
        const head = row.createEl("label", { cls: "koda-batch-head" });
        const box = head.createEl("input", { attr: { type: "checkbox" } });
        box.checked = true;
        box.addEventListener("change", () => { if (box.checked) chosen.add(i); else chosen.delete(i); });
        head.createSpan({ cls: "koda-move-path", text: t("confirm.batch.item", item.mode, markedPath(item.path)) });
        effectLine(row, item.effect);
        if (item.hint !== undefined) row.createDiv({ cls: "koda-move-note", text: item.hint });
        const details = row.createEl("details");
        details.createEl("summary", { text: t("confirm.batch.content") });
        details.createEl("pre", { text: item.newText });
      });
    },
    cancelLabel: t("confirm.cancel"),
    options: [{ value: "ok", label: t("confirm.batch.ok"), cta: true }, ...(vault ? [{ value: "vault", label: t("confirm.write.vault") }] : [])],
    ...(signal === undefined ? {} : { signal }),
  });
  // Nach „Stopp“ gibt auch ein gerade noch geklicktes „Schreiben“ nichts frei.
  if ((answer !== "ok" && answer !== "vault") || signal?.aborted === true) return null;
  return { chosen: [...chosen].sort((a, b) => a - b), ...(answer === "vault" ? { grantVault: true } : {}) };
}

interface ConfirmView { title: string; ok: string; destructive: boolean; render: (contentEl: HTMLElement) => void }

/** Additiv, nie ersetzend: die vollstaendige Vorschau bzw. die Pfade bleiben die Grundlage der Freigabe. */
function effectLine(parent: HTMLElement, effect: string | undefined): void {
  if (effect === undefined || effect === "") return;
  const eff = parent.createDiv({ cls: "koda-effect" });
  eff.createEl("strong", { text: t("confirm.effect") });
  eff.createSpan({ text: ` ${effect}` });
}

function writeView(r: WriteFileRequest): ConfirmView {
  return {
    title: t("confirm.title", r.mode, markedPath(r.path)),
    ok: t("confirm.write"),
    // replace ist destruktiv (ueberschreibt bestehenden Inhalt), create/append sind additiv.
    destructive: r.mode === "replace",
    render: (contentEl) => {
      // Invariante "Vorschau == geschriebener Inhalt".
      effectLine(contentEl, r.effect);
      if (r.hint !== undefined) contentEl.createDiv({ cls: "koda-move-note", text: r.hint });
      grantHints(contentEl, r);
      const box = contentEl.createDiv({ cls: "koda-preview" });
      if (r.mode === "replace") {
        // Die Zeilen des Diffs als Segmente (Kit `renderRedline`, vorher eigene Farbflaechen): Loeschung durchgestrichen, Einfuegung
        // unterstrichen — die Art der Aenderung traegt die Form, nicht allein die Farbe (Rot-Gruen-Schwaeche).
        const segmente: RedlineSegment[] = diffLines(r.oldText, r.newText).map((l) => ({
          kind: l.kind === "add" ? "ins" : l.kind === "del" ? "del" : "same", text: `${l.text}\n`,
        }));
        renderRedline(box, segmente, { labels: { del: t("confirm.diff.del"), ins: t("confirm.diff.ins") } });
      } else {
        box.createEl("pre", { text: r.newText });
      }
    },
  };
}

/** Was die Freigabe-Knöpfe bedeuten, samt dem, was trotzdem fragt. */
function grantHints(parent: HTMLElement, r: { offerFolder?: string; offerVault?: boolean }): void {
  if (r.offerFolder !== undefined) parent.createDiv({ cls: "koda-move-note", text: t("confirm.write.folderHint", markedPath(r.offerFolder)) });
  if (r.offerVault === true) parent.createDiv({ cls: "koda-move-note", text: t("confirm.write.vaultHint") });
}

/** Kein Diff und keine Textvorschau: der Inhalt aendert sich beim Verschieben nicht.
 *  Was sich aendert, ist der Ort — und wie weit die Aenderung reicht. */
function moveView(app: App, r: MoveRequest): ConfirmView {
  return {
    title: t(r.rename ? "confirm.rename.title" : "confirm.move.title"),
    ok: t(r.rename ? "confirm.rename.ok" : "confirm.move.ok"),
    // Ein Move ist nicht destruktiv: nichts geht verloren, und Obsidian zieht die Links nach.
    destructive: false,
    render: (contentEl) => {
      pathPair(contentEl, r.path, r.destination);
      // Nach den Pfaden und vor der Zahl der Verweise: was sich kuenftig aendert (`<Koda>/Memory.md` verlaesst den Prompt).
      effectLine(contentEl, r.effect);
      contentEl.createDiv({ cls: "koda-move-note", text: backlinkLine(r.backlinks, false) });
      if (r.backlinks > 0 && !linksFollowMoves(app)) contentEl.createDiv({ cls: "koda-move-note", text: t("confirm.move.linkPrompt") });
      grantHints(contentEl, r);
    },
  };
}

function deleteView(r: DeleteRequest): ConfirmView {
  return {
    title: t("confirm.delete.title"),
    ok: t("confirm.delete.ok"),
    destructive: true,
    render: (contentEl) => {
      contentEl.createDiv({ cls: "koda-move-path", text: r.path });
      const warn = backlinkLine(r.backlinks, true);
      if (warn !== "") contentEl.createDiv({ cls: "koda-delete-warn", text: warn });
      // Der Hinweis auf den Papierkorb ist keine Beschwichtigung, sondern die Information,
      // die den Unterschied zwischen "weg" und "wiederherstellbar" ausmacht.
      contentEl.createDiv({ cls: "koda-move-note", text: t("confirm.delete.hint") });
    },
  };
}

/** Steuert diese Datei, was Koda tut (Koda-Ordner, Skills, Arbeiten, Gedächtnis und jede Notiz oder jeder Ordner aus `kontext.notizen` einer Arbeit, `contextNotes`: sie laden von selbst)? Dann wird sie nie
 *  als Marken geschrieben, sondern vor dem Schreiben geprüft: ein nicht angenommener Vorschlag darf nichts steuern. Gelesen wie das strengste Dateisystem (`Skills `, `memory.md`); ohne Koda-Ordner gelten
 *  die drei Namen an der Vault-Wurzel. */
export function steersKoda(path: string, kodaFolder: string, contextNotes: readonly string[] = [], libraryFolder: string | null = null): boolean {
  if (isAgentLibraryProtected(path, libraryFolder)) return true;
  const folder = normalizeVaultDir(kodaFolder);
  const prefix = folder === "" ? "" : `${folder}/`;
  return [folder, `${prefix}${SKILLS_SUBFOLDER}`, `${prefix}${ARBEITEN_SUBFOLDER}`, `${prefix}${MEMORY_FILE}`, ...contextNotes]
    .some((root) => root !== "" && isInFolder(path, root, { self: true, reading: "filesystem" }));
}

export interface WriteConfirmOptions {
  /** Die Einstellung „Änderungen prüfen“, zur Zeit des Schreibens gelesen. */
  mode: () => ChangeReviewMode;
  lang: () => "de" | "en";
  kodaFolder: () => string;
  /** Der gemeinsame Ordner für Rollen, Skills und Gedächtnis: was dort liegt, steuert Koda ebenso. */
  libraryFolder?: () => string;
  /** Die Einträge `kontext.notizen` ALLER Arbeiten (Notizen und Ordner mit `/` am Ende), zur Zeit des Schreibens gelesen; ihre Notizen steuern Koda ({@link steersKoda}). */
  contextNotes: () => readonly string[];
  /** Der Schreibweg „In der Notiz“ (`createInNoteReview`); fehlt er, wird vor dem Schreiben geprüft. */
  inNote?: InNoteReview;
  /** `true` genau einmal für den Pfad, den der Nutzer aus der Prüfung in der Notiz zur Überarbeitung gegeben hat: dann ersetzt der neue Vorschlag die offenen Marken (`markRevision`). */
  takeRevision?: (path: string) => boolean;
  /** Ersetzt den Prüfdialog (Tests). */
  open?: ChangeReviewHookOptions["open"];
  /** Das Abbruch-Signal des laufenden Laufs: nach „Stopp“ gibt keine Freigabe mehr frei, auch nicht aus einem noch offenen Dialog. */
  signal?: () => AbortSignal | undefined;
  /** Ersetzt den Ganz-oder-gar-nicht-Dialog (Tests). */
  dialog?: (req: WriteRequest) => Promise<WriteVerdict>;
}

const MARKED = "als Änderungsmarken in die Notiz geschrieben, noch nicht angenommen: der Nutzer entscheidet jede Änderung dort";
const PARTIAL = "nicht alle Änderungen angenommen, geschrieben wurde der geprüfte Stand";

/** Die Freigabe des Agenten. Ersetzen (Notiz, Skill, Markierung) wird je Änderung geprüft (Kit `change-review`, Stellung „Vor dem Schreiben“ oder „In der Notiz“); Anlegen, Anhängen, Verschieben und
 *  Löschen sind ganz oder gar nicht ({@link confirmWrite}), dort gibt es keine alte Fassung, aus der sich auswählen ließe. */
export function createWriteConfirm(app: App, o: WriteConfirmOptions): ConfirmWritePort {
  const plain = o.dialog ?? ((req: WriteRequest) => confirmWrite(app, req, o.signal?.()));
  // Die Folge-Zeile der laufenden Anfrage steht über den Karten; Anfragen laufen nacheinander (ein Werkzeug zur Zeit).
  let effect: string | undefined;
  let hint: string | undefined;
  let marked = false;
  const inNote: InNoteReview = async (request) => {
    if (o.inNote === undefined) return { action: "fallback", reason: resolveCriticReviewStrings({ lang: o.lang() }).proposalUnsaved };
    // Marken sind Markdown: in JSON oder YAML machten sie die Datei kaputt.
    if (structuredKind(request.path) !== null) return { action: "fallback", reason: t("review.notesOnly") };
    if (steersKoda(request.path, o.kodaFolder(), o.contextNotes(), o.libraryFolder?.() ?? null)) return { action: "fallback", reason: t("review.nothingInFolder") };
    if (request.scope?.kind === "file" && o.takeRevision?.(request.path) === true) {
      const revision = markRevision({ note: request.before, revised: request.after, path: request.path });
      const refused = revision.ok ? (changesInsideTag(revision.text) ? "active-content" : null) : revision.reason;
      if (!revision.ok || refused !== null) return { action: "fallback", reason: resolveCriticReviewStrings({ lang: o.lang() }).proposal[refused ?? "active-content"] };
      marked = true;
      return { action: "apply", text: revision.text, feedback: [] };
    }
    const verdict = await o.inNote(request);
    marked = verdict.action === "apply";
    return verdict;
  };
  const open = o.open ?? openChangeReview;
  const hook = createChangeReviewHook(app, {
    mode: () => o.mode(),
    inNote,
    open: (opts) => {
      const notice = [effect === undefined || effect === "" ? undefined : `${t("confirm.effect")} ${effect}`, hint, opts.notice].filter((x) => x !== undefined).join(" · ");
      return open({ ...opts, strings: { lang: o.lang() }, ...(notice === "" ? {} : { notice }) });
    },
  });
  const decide = async (req: WriteRequest, stopped: () => boolean): Promise<WriteVerdict> => {
    // Nur Zeilenenden oder BOM verschieden: die Prüfung hätte nichts zu zeigen und gäbe ohne Rückfrage frei.
    if (req.kind !== "write" || req.mode !== "replace" || compareTexts(req.oldText, req.newText).sections.length === 0) return plain(req);
    effect = req.effect;
    hint = req.hint;
    marked = false;
    const verdict = await hook({
      before: req.oldText, after: req.newText, path: req.path, label: req.path, savesBefore: true,
      ...(req.scope === undefined ? {} : { scope: req.scope }),
      check: (text) => req.check?.(text) ?? null,
    });
    if (stopped()) return { ok: false };
    const feedback = changeFeedbackText(verdict.feedback, { lang: o.lang() });
    if (verdict.action !== "apply") return { ok: false, ...(verdict.action === "revise" ? { revise: true } : {}), feedback };
    if (marked) {
      new Notice(resolveCriticReviewStrings({ lang: o.lang() }).writtenAsMarks(req.path));
      return { ok: true, text: verdict.text, marked: true, message: MARKED, feedback };
    }
    return { ok: true, text: verdict.text, ...(verdict.text === req.newText ? {} : { message: PARTIAL }), feedback };
  };
  return async (req): Promise<WriteVerdict> => {
    // Das Signal des Laufs, in dem die Anfrage entstand: ein inzwischen gestarteter neuer Lauf hebt den Stopp nicht auf.
    const signal = o.signal?.();
    const stopped = (): boolean => signal?.aborted === true;
    if (stopped()) return { ok: false };
    const verdict = await decide(req, stopped);
    if (!stopped()) return verdict;
    new Notice(t("confirm.stopped"));
    return { ok: false };
  };
}
