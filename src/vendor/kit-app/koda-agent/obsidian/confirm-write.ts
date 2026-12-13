// vendored from obsidian-kit@0.151.0, src/apps/koda-agent/obsidian/confirm-write.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import { ButtonComponent, Modal, Notice, type App } from "obsidian";
import "../strings";
import { changeFeedbackText, createChangeReviewHook, openChangeReview, type ChangeReviewHookOptions, type ChangeReviewMode, type InNoteReview } from "../../../kit-obsidian/change-review";
import { resolveCriticReviewStrings } from "../../../kit-obsidian/critic-review-strings";
import { applyDestructive } from "../../../kit-obsidian/confirm";
import { compareTexts } from "../../../kit/change-review";
import { markRevision } from "../../../kit/critic-proposal";
import { isInFolder } from "../../../kit/folder-scope";
import { ARBEITEN_SUBFOLDER } from "../core/abilities/types";
import { MEMORY_FILE, SKILLS_SUBFOLDER } from "../core/tools/write-policy";
import { diffLines } from "../../../kit/diff";
import { renderRedline, type RedlineSegment } from "../../../kit-obsidian/redline";
import { t } from "../../../kit/i18n";
import type { ConfirmWritePort, DeleteRequest, MoveRequest, WriteFileRequest, WriteRequest, WriteVerdict } from "./vault-tools";
import { normalizeVaultDir } from "../../../kit/vault-path";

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
export function confirmWrite(app: App, req: WriteRequest, signal?: AbortSignal): Promise<boolean> {
  return new Promise((resolve) => {
    if (signal?.aborted === true) { resolve(false); return; }
    let settled = false;
    let stop: (() => void) | null = null;
    const done = (v: boolean): void => {
      if (!settled) {
        settled = true;
        if (stop !== null) signal?.removeEventListener("abort", stop);
        resolve(v);
      }
    };
    const modal = new (class extends Modal {
      onOpen(): void {
        const btns = req.kind === "write"
          ? this.renderWrite(req)
          : req.kind === "move" ? this.renderMove(req) : this.renderDelete(req);
        btns();
      }

      /** Button-Reihenfolge und -Container folgen UI-STANDARD §2 (verbindlich): Cancel links,
       *  Bestaetigen rechts, beide im nativen modal-button-container — wie im vendorten
       *  kit-obsidian/confirm.ts. mod-cta und destructive schliessen sich gegenseitig aus
       *  (Kit-Konvention). */
      private buttons(okLabel: string, destructive: boolean): () => void {
        return () => {
          const row = this.contentEl.createDiv({ cls: "modal-button-container" });
          new ButtonComponent(row).setButtonText(t("confirm.cancel")).onClick(() => { done(false); this.close(); });
          const ok = new ButtonComponent(row).setButtonText(okLabel).onClick(() => { done(true); this.close(); });
          if (destructive) applyDestructive(ok); else ok.setCta();
        };
      }

      private renderWrite(r: WriteFileRequest): () => void {
        this.titleEl.setText(t("confirm.title", r.mode, r.path));
        // Additiv, nie ersetzend: die vollstaendige Vorschau darunter bleibt die
        // Grundlage der Freigabe (Invariante "Vorschau == geschriebener Inhalt").
        if (r.effect !== undefined && r.effect !== "") {
          const eff = this.contentEl.createDiv({ cls: "koda-effect" });
          eff.createEl("strong", { text: t("confirm.effect") });
          eff.createSpan({ text: ` ${r.effect}` });
        }
        const box = this.contentEl.createDiv({ cls: "koda-preview" });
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
        // replace ist destruktiv (ueberschreibt bestehenden Inhalt), create/append sind additiv.
        return this.buttons(t("confirm.write"), r.mode === "replace");
      }

      /** Kein Diff und keine Textvorschau: der Inhalt aendert sich beim Verschieben nicht.
       *  Was sich aendert, ist der Ort — und wie weit die Aenderung reicht. */
      private renderMove(r: MoveRequest): () => void {
        this.titleEl.setText(t(r.rename ? "confirm.rename.title" : "confirm.move.title"));
        pathPair(this.contentEl, r.path, r.destination);
        // Additiv, nach den Pfaden und vor der Zahl der Verweise: was sich kuenftig aendert (`<Koda>/Memory.md` verlaesst den Prompt).
        if (r.effect !== undefined && r.effect !== "") {
          const eff = this.contentEl.createDiv({ cls: "koda-effect" });
          eff.createEl("strong", { text: t("confirm.effect") });
          eff.createSpan({ text: ` ${r.effect}` });
        }
        this.contentEl.createDiv({ cls: "koda-move-note", text: backlinkLine(r.backlinks, false) });
        if (r.backlinks > 0 && asksBeforeUpdatingLinks(app)) this.contentEl.createDiv({ cls: "koda-move-note", text: t("confirm.move.linkPrompt") });
        // Ein Move ist nicht destruktiv: nichts geht verloren, und Obsidian zieht die Links nach.
        return this.buttons(t(r.rename ? "confirm.rename.ok" : "confirm.move.ok"), false);
      }

      private renderDelete(r: DeleteRequest): () => void {
        this.titleEl.setText(t("confirm.delete.title"));
        this.contentEl.createDiv({ cls: "koda-move-path", text: r.path });
        const warn = backlinkLine(r.backlinks, true);
        if (warn !== "") this.contentEl.createDiv({ cls: "koda-delete-warn", text: warn });
        // Der Hinweis auf den Papierkorb ist keine Beschwichtigung, sondern die Information,
        // die den Unterschied zwischen "weg" und "wiederherstellbar" ausmacht.
        this.contentEl.createDiv({ cls: "koda-move-note", text: t("confirm.delete.hint") });
        return this.buttons(t("confirm.delete.ok"), true);
      }

      onClose(): void {
        done(false);
        this.contentEl.empty();
      }
    })(app);
    // „Stopp“ während der Dialog offen steht: ablehnen und schließen, sonst schriebe ein späteres „Schreiben“ für einen beendeten Lauf.
    stop = (): void => { done(false); modal.close(); };
    signal?.addEventListener("abort", stop, { once: true });
    modal.open();
  });
}

/** Eine Ja/Nein-Freigabe außerhalb von {@link createWriteConfirm} (Anbieter-Werkzeuge wie TaskNotes, Bild erzeugen), die „Stopp“ achtet: nach dem Stopp antwortet sie sofort `false`, und ein
 *  „Bestätigen“ im noch offenen Dialog gibt nichts mehr frei (Hinweis „nichts geschrieben“). Ohne Signal (kein Lauf) fragt sie wie bisher. */
export function untilStopped(signal: AbortSignal | undefined, ask: () => Promise<boolean>): Promise<boolean> {
  if (signal === undefined) return ask();
  if (signal.aborted) return Promise.resolve(false);
  return new Promise((resolve) => {
    const stop = (): void => { resolve(false); };
    signal.addEventListener("abort", stop, { once: true });
    ask().then((yes) => {
      signal.removeEventListener("abort", stop);
      if (!signal.aborted) { resolve(yes); return; }
      if (yes) new Notice(t("confirm.stopped"));
      resolve(false);
    }, () => {
      signal.removeEventListener("abort", stop);
      resolve(false);
    });
  });
}

/** Steht „Interne Links automatisch aktualisieren“ aus? Dann fragt Obsidian beim Verschieben selbst nach, und der Lauf wartet auf die Antwort. */
function asksBeforeUpdatingLinks(app: App): boolean {
  const vault = app.vault as unknown as { getConfig?: (key: string) => unknown } | undefined;
  return typeof vault?.getConfig === "function" && vault.getConfig("alwaysUpdateLinks") !== true;
}

/** Steuert diese Datei, was Koda tut (Koda-Ordner, Skills, Arbeiten, Gedächtnis und jede Notiz oder jeder Ordner aus `kontext.notizen` einer Arbeit, `contextNotes`: sie laden von selbst)? Dann wird sie nie
 *  als Marken geschrieben, sondern vor dem Schreiben geprüft: ein nicht angenommener Vorschlag darf nichts steuern. Gelesen wie das strengste Dateisystem (`Skills `, `memory.md`); ohne Koda-Ordner gelten
 *  die drei Namen an der Vault-Wurzel. */
export function steersKoda(path: string, kodaFolder: string, contextNotes: readonly string[] = []): boolean {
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
  dialog?: (req: WriteRequest) => Promise<boolean>;
}

const MARKED = "als Änderungsmarken in die Notiz geschrieben, noch nicht angenommen: der Nutzer entscheidet jede Änderung dort";
const PARTIAL = "nicht alle Änderungen angenommen, geschrieben wurde der geprüfte Stand";

/** Die Freigabe des Agenten. Ersetzen (Notiz, Skill, Markierung) wird je Änderung geprüft (Kit `change-review`, Stellung „Vor dem Schreiben“ oder „In der Notiz“); Anlegen, Anhängen, Verschieben und
 *  Löschen sind ganz oder gar nicht ({@link confirmWrite}), dort gibt es keine alte Fassung, aus der sich auswählen ließe. */
export function createWriteConfirm(app: App, o: WriteConfirmOptions): ConfirmWritePort {
  const plain = o.dialog ?? ((req: WriteRequest) => confirmWrite(app, req, o.signal?.()));
  // Die Folge-Zeile der laufenden Anfrage steht über den Karten; Anfragen laufen nacheinander (ein Werkzeug zur Zeit).
  let effect: string | undefined;
  let marked = false;
  const inNote: InNoteReview = async (request) => {
    if (o.inNote === undefined) return { action: "fallback", reason: resolveCriticReviewStrings({ lang: o.lang() }).proposalUnsaved };
    if (steersKoda(request.path, o.kodaFolder(), o.contextNotes())) return { action: "fallback", reason: t("review.nothingInFolder") };
    if (request.scope?.kind === "file" && o.takeRevision?.(request.path) === true) {
      const revision = markRevision({ note: request.before, revised: request.after, path: request.path });
      if (!revision.ok) return { action: "fallback", reason: resolveCriticReviewStrings({ lang: o.lang() }).proposal[revision.reason] };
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
      const notice = [effect === undefined || effect === "" ? undefined : `${t("confirm.effect")} ${effect}`, opts.notice].filter((x) => x !== undefined).join(" · ");
      return open({ ...opts, strings: { lang: o.lang() }, ...(notice === "" ? {} : { notice }) });
    },
  });
  const decide = async (req: WriteRequest, stopped: () => boolean): Promise<WriteVerdict> => {
    // Nur Zeilenenden oder BOM verschieden: die Prüfung hätte nichts zu zeigen und gäbe ohne Rückfrage frei.
    if (req.kind !== "write" || req.mode !== "replace" || compareTexts(req.oldText, req.newText).sections.length === 0) return plain(req);
    effect = req.effect;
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
      return { ok: true, text: verdict.text, message: MARKED, feedback };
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
