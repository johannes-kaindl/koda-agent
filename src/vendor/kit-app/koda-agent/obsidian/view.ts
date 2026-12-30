// vendored from obsidian-kit@0.175.0, src/apps/koda-agent/obsidian/view.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import { Component, ItemView, MarkdownRenderer, Notice, setIcon, type WorkspaceLeaf } from "obsidian";
import { watchTyping } from "../../../kit-obsidian/chat-window";
import { t, getLang } from "../../../kit/i18n";
import { confirmAction } from "../../../kit-obsidian/confirm";
import { buildHubInto, type HubController, type HubPanel } from "../../../kit-obsidian/hub";
import { markChatHost } from "../../../kit-obsidian/chat-host";
import { openLinked } from "./open-linked";
import { realClock } from "../../../kit-obsidian/clock";
import { debounced } from "../../../kit/debounce";
import { buildModelBar, type ModelBar } from "../../../kit-obsidian/model-bar";
import type { SessionState } from "../core/abilities/types";
import { describeStateChange } from "../core/abilities/session";
import { isChatMessage, isCompactionRecord, isErrorRecord, isSessionStateRecord, isTurnEditRecord, type CompactionRecord, type LogEntry } from "../core/agent/types";
import { nextActivity, toolStepLine, IDLE, type Activity, type ActivityEvent } from "../core/chat/activity";
import { buildReasoningBlock, buildStreamArea, type StreamArea } from "../../../kit-obsidian/stream-area";
import { createCopyButton, type CopyButton } from "../../../kit-obsidian/copy-button";
import { rewindBefore } from "../core/chat/rewind";
import { createStableWriter, type StableMarkdownWriter } from "../../../kit-obsidian/stable-writer";
import { renderMarkdownGuarded, type DomGuardOptions } from "../../../kit-obsidian/dom-guard";
import { isSafeHref } from "../../../kit/link-guard";
import { neutralizeModelMarkdown } from "../../../kit/safe-markdown";
import { thinkingAlwaysGuessHint, thinkingLevelTexts, thinkingLockedTexts, thinkingOffTexts } from "../../../kit-obsidian/thinking-control";
import { isContextMode, type ContextAttachment } from "../core/context/types";
import { contextSummary, sourceChips } from "../core/context/labels";
import { fillModeSelect } from "./mode-select";
import { attachTextareaSuggest, type TextareaSuggest } from "../../../kit-obsidian/textarea-suggest";
import { matchByQuery } from "../../../kit/slash-query";
import { ContextPanel } from "./context-panel";
import { AbilitiesPanel } from "./abilities-panel";
import { promptText } from "../../../kit-obsidian/prompt-text";
import { runReported } from "../../../kit-obsidian/run-reported";
import { formatBytes } from "../../../kit/format-bytes";
import { arbeitNameValid } from "./arbeiten";
import type { KodaApp } from "./app";

// uebernommen aus vault-rag/src/chat_view.ts:103-106 (scheduleQuery, 400 ms), 2026-09-25
const CONTEXT_QUERY_DEBOUNCE_MS = 400;

export const VIEW_TYPE_KODA = "koda-agent-view";

type KodaTab = "chat" | "context" | "abilities";

/** Ein Eintrag im „/“-Menue: ein Skill (wird fuer dieses Gespraech auf „ganz“ gestellt) oder eine Arbeit. */
type SlashItem = { kind: "skill"; name: string } | { kind: "arbeit"; name: string };

/** Chat-Sidebar. Rendert plugin.chatLog; Streaming/Tool-Schritte kommen als
 *  gezielte DOM-Appends (kein Voll-Redraw pro Token). */
export class KodaView extends ItemView {
  private logEl!: HTMLElement;
  private inputEl!: HTMLTextAreaElement;
  /** Die Vault-Vorschau im Kontext-Tab haengt am Entwurf (code-kit `debounced`). Beim Senden und Schliessen wird der offene Aufruf VERWORFEN, nicht nachgeholt: gespeichert ist nichts daran, der Text selbst liegt in `plugin.draft`. */
  private readonly queryDebounce = debounced(() => { this.plugin.setContextQuery(this.inputEl.value); }, CONTEXT_QUERY_DEBOUNCE_MS, realClock);
  /** Lebensdauer-Anker fuer alles, was MarkdownRenderer im Log anlegt (Embeds, Hover-
   *  Handler). Wird bei jedem Voll-Redraw ausgetauscht, sonst wachsen die Kind-Komponenten
   *  mit jeder Antwort weiter an. */
  private mdComp: Component | null = null;

  // — Statuszeile (§8-Baustein „Status-Indikator": Form UND Farbe UND Klasse UND aria-label) —
  private statusEl!: HTMLElement;
  private statusIconEl!: HTMLElement;
  private statusLabelEl!: HTMLElement;
  private act: Activity = IDLE;

  // — Streaming-Antwortbereich aus dem Kit (UI-STANDARD §8, `buildStreamArea` +
  //   `createStableWriter`): eine Bubble je Antwort, `null` zwischen zwei Antworten und
  //   nach jedem Voll-Redraw (`logEl.empty()` reisst ihre DOM-Referenzen aus). Verhaltens-
  //   wechsel gegenueber dem Eigenbau (CHANGELOG Unreleased): der Gedankenblock steht
  //   waehrend des Streams offen (Kit-Default), der Scroll folgt nur bei `atBottom` statt
  //   hart ans Ende zu springen. —
  private streamArea: StreamArea | null = null;
  private streamWriter: StableMarkdownWriter | null = null;

  /** Die Modellzeile des Chats mit der Denk-Steuerung (Kit `buildModelBar`, Welle 27; `thinking` seit obsidian-kit 0.70.1). */
  private bar: ModelBar | null = null;
  /** Nimmt die Host-Markierung des Kits (`okit-chat-host`, 0.76.1) zurueck: der Abstand unten am Handy kommt vom Kit, nicht von einer eigenen Regel. */
  private releaseHost: (() => void) | null = null;
  private releaseTyping: (() => void) | null = null;
  /** Modus-Dropdown in der Knopfzeile — null vor onOpen. */
  private modeEl: HTMLSelectElement | null = null;
  /** Knopfreihe des Composers (Kit-Aufbau, von Hand): Neu und Verlauf links, Senden/Stopp rechts. */
  private newBtn: HTMLButtonElement | null = null;
  private archiveBtn: HTMLButtonElement | null = null;
  private sendBtn: HTMLButtonElement | null = null;
  private stopBtn: HTMLButtonElement | null = null;

  // — Hub: Chat- und Kontext-Tab —
  private hub: HubController<KodaTab> | null = null;
  private ctxPanel: ContextPanel | null = null;
  private abPanel: AbilitiesPanel | null = null;
  private suggest: TextareaSuggest | null = null;
  /** Namen der Skills fuer das „/“-Menue, beim Oeffnen des Menues frisch gelesen (siehe `slashGroups`). */
  private slashSkills: string[] = [];
  private copyButtons: CopyButton[] = [];

  constructor(leaf: WorkspaceLeaf, private readonly plugin: KodaApp) {
    super(leaf);
  }

  getViewType(): string { return VIEW_TYPE_KODA; }
  getDisplayText(): string { return t("view.title"); }
  getIcon(): string { return "dog"; }

  onOpen(): Promise<void> {
    const root = this.contentEl;
    root.empty();
    root.addClass("koda-root");

    // Keine Kopfzeile mehr: „Neues Gespraech" und „Vergangene Chats" sitzen als Symbole in der Knopfreihe unter dem Eingabefeld (`mountChat`), die Modellzeile im selben Composer.
    // Obsidian blendet den View-Kopf in jeder Seitenleiste aus (`app.css`: `.workspace-split.mod-left-split .view-header, .workspace-split.mod-right-split .view-header { display: none }`),
    // darum gab es nie `addAction`; und jede Aktion hat einen Befehl (main.ts), der von der Darstellung unabhaengig ist (Lehre 0.10.1).

    const chatPanel: HubPanel<KodaTab> = {
      id: "chat",
      get label() { return t("view.tab.chat"); },
      icon: "message-square",
      mount: (c) => { this.mountChat(c); },
      destroy: () => undefined,
    };
    this.ctxPanel = new ContextPanel({
      mode: () => this.plugin.contextMode,
      setMode: (m) => { this.plugin.setContextMode(m); },
      setAutoK: (n) => { this.plugin.setContextAutoK(n); },
      vaultAvailable: () => !this.plugin.needsVaultRag("vault"),
      viewModel: () => this.plugin.contextViewModel(),
      history: () => this.plugin.historyTurns(),
      conversation: () => this.plugin.chatLog,
      historyLocked: () => this.plugin.busy,
      applyHistory: (changes) => this.plugin.applyTurnEdits(changes),
      askReplacement: (question) => this.plugin.askTurnReplacement(question),
      toggle: (s, p) => { this.plugin.toggleContextItem(s, p); },
      remove: (p, elsewhere) => { this.plugin.removeContextPath(p, elsewhere); },
      removeBase: (id) => { this.plugin.removeContextBase(id); },
      // Befund 6 (Review 2026-09-05): Knopf und Befehl (main.ts) rufen dieselbe
      // Plugin-Methode — kein zweiter geschriebener Weg zum selben Zustand.
      addActive: () => { this.plugin.addContextActive(); },
      addNote: () => { this.plugin.addContextNote(); },
      addFolder: () => void this.plugin.addContextFolder(),
      setDepth: (n) => { this.plugin.setContextLinkDepth(n); },
      reset: () => { this.plugin.resetContextSelection(); },
      openNote: (p) => { void openLinked(this.app, p); },
      sectionStorage: () => this.plugin.sectionStorage(),
      lang: () => this.lang(),
    });
    this.abPanel = new AbilitiesPanel({
      viewModel: () => this.plugin.abilitiesViewModel(),
      chooseArbeit: (n) => { this.plugin.chooseArbeit(n); },
      chooseRole: (n) => { this.plugin.setRole(n); },
      save: () => { runReported(() => this.plugin.saveArbeit()); },
      saveAs: () => { this.askArbeitName(); },
      resetOverlay: () => { this.plugin.resetOverlay(); },
      setSkillMode: (n, m) => void this.plugin.setSkillMode(n, m),
      setToolOn: (n, on) => { this.plugin.setToolOn(n, on); },
      setAll: (group, value) => void this.plugin.setAll(group, value),
      undoAll: () => { this.plugin.undoAll(); },
      revokeFolder: (folder) => { this.plugin.revokeFolder(folder); },
      revokeVault: () => { this.plugin.revokeVault(); },
      openSettings: () => { this.plugin.openSettings(); },
      setProviderOn: (id, on) => { this.plugin.setProviderOn(id, on); },
      sectionStorage: () => this.plugin.sectionStorage(),
    });
    this.hub = buildHubInto<KodaTab>(root.createDiv({ cls: "koda-hub" }), [chatPanel, this.ctxPanel, this.abPanel], "chat");

    // Kontext-Tab lebt vom aktuellen Datei-Kontext — ohne diese Weiterleitung zeigt er
    // beim Notiz-Wechsel weiter den alten Stand (Befund 2, Review 2026-09-05).
    this.registerEvent(
      this.app.workspace.on("file-open", (f) => { this.hub?.notifyFileOpen(f?.path ?? null); }),
    );

    this.renderLog();
    // Ein Lauf, der schon läuft, wenn die Ansicht entsteht (das Blatt wanderte mitten in der Antwort): die Statuszeile und die Modellzeile zeigen ihn ab jetzt, nicht erst beim nächsten Ereignis des Laufs.
    if (this.plugin.busy) { this.activity({ kind: "ask" }); this.plugin.replayLiveStream(this); }
    else this.paintStatus();
    return Promise.resolve();
  }

  /** Die Gruppen des „/“-Menues. Skills kommen aus dem Cache des Plugins (`readSkills` ist asynchron, das Menue
   *  fragt synchron): nach jedem Tastendruck waere ein Dateizugriff zu teuer, und die Liste aendert sich selten. Keine
   *  Werkzeuge — das Modell waehlt sie selbst. Ein abgeschalteter Skill steht trotzdem drin: „/name“ ist gerade der Weg,
   *  ihn fuer dieses Gespraech einzuschalten. */
  private slashGroups(query: string): { label: string; items: SlashItem[] }[] {
    this.slashSkills = this.plugin.skillNames();
    const skills = matchByQuery(this.slashSkills, query, (n) => n).map((name): SlashItem => ({ kind: "skill", name }));
    const arbeiten = matchByQuery(this.plugin.arbeiten.map((a) => a.name), query, (n) => n).map((name): SlashItem => ({ kind: "arbeit", name }));
    return [
      { label: t("slash.skills"), items: skills },
      { label: t("slash.arbeiten"), items: arbeiten },
    ];
  }

  onClose(): Promise<void> {
    if (this.inputEl !== undefined) this.plugin.parkInput(this, this.inputEl.value);
    this.suggest?.destroy();
    this.suggest = null;
    this.queryDebounce.cancel();
    this.bar?.destroy();
    this.bar = null;
    this.releaseHost?.();
    this.releaseHost = null;
    this.releaseTyping?.();
    this.releaseTyping = null;
    this.hub?.destroy();
    this.hub = null;
    this.disposeCopyButtons();
    return Promise.resolve();
  }

  // — Arbeitskontext: Dropdown-Sync, Fokus aus main.ts (Editor-Kontextmenue, Befehlspalette) —
  private lang(): "de" | "en" { return getLang() === "de" ? "de" : "en"; }

  /** `setTab` bleibt gekapselt: Befehlspalette/Deep-Links kennen die View, nicht den Hub. */
  setTab(id: KodaTab): void { this.hub?.setTab(id); }

  syncContextMode(): void {
    if (this.modeEl !== null) fillModeSelect(this.modeEl, this.lang(), !this.plugin.needsVaultRag("vault"), this.plugin.contextMode);
    this.ctxPanel?.render();
  }

  /** Auch die Statuszeile: ihre Prozentzahl hängt am selben Verlauf (Weglassen, Ersetzen). */
  syncContextPanel(): void {
    this.ctxPanel?.render();
    if (this.statusEl !== undefined) this.paintStatus();
  }

  /** Die Modellzeile dieser Ansicht, für den Befehl „Denken umschalten“. */
  modelRow(): ModelBar | null { return this.bar; }

  /** Text in die Eingabe legen, hinter einen vorhandenen Entwurf (nie ersetzen: Eingaben gehen nicht verloren). Ohne `focus` bleibt der Cursor, wo er ist, wenn gerade in einer Notiz geschrieben wird. */
  appendInput(text: string, focus = true): void {
    if ((this.inputEl as HTMLTextAreaElement | undefined) === undefined) return;   // Die Ansicht geht gerade erst auf und nimmt sich den Text selbst.
    this.setTab("chat");
    this.inputEl.value = this.inputEl.value.trim() === "" ? text : `${this.inputEl.value}\n\n${text}`;
    this.late.push(text);
    this.plugin.inputChanged(this, this.inputEl.value);
    this.queryDebounce.schedule();
    const active = (this.inputEl.ownerDocument as Document | null)?.activeElement ?? null;
    if (focus || (active !== null && this.containerEl.contains(active))) this.inputEl.focus();
  }
  /** Zeichnet den Tab „Fähigkeiten“ und die Statuszeile neu (dort steht der Name der gewählten Arbeit). */
  syncAbilities(): void {
    this.abPanel?.render();
    if (this.statusEl !== undefined) this.paintStatus();
  }

  /** „Als neue Arbeit …“: fragt nach dem Namen; ein belegter oder unbrauchbarer Name haelt den Dialog offen. */
  askArbeitName(): void {
    // Kit `promptText`: die Prüfung hält den Dialog offen und nennt den Grund im Dialog; das Anlegen lehnt einen inzwischen belegten Namen ab (`createNote` reject).
    const clean = (v: string): string => v.replace(/\.md$/i, "");
    void promptText(this.app, {
      title: t("abilities.saveAs.title"),
      placeholder: t("abilities.saveAs.placeholder"),
      okLabel: t("abilities.saveAs.ok"),
      cancelLabel: t("abilities.saveAs.cancel"),
      validate: (v) => (!arbeitNameValid(clean(v)) ? t("abilities.saveAs.invalid") : this.plugin.arbeitExists(clean(v)) ? t("abilities.saveAs.exists") : null),
    }).then(async (name) => {
      if (name === null) return;
      if (!(await this.plugin.saveArbeitAs(clean(name)))) new Notice(t("abilities.saveAs.exists"));
    });
  }

  /** Der Chat-Inhalt (Verlauf, Statuszeile, Eingabe) in einen beliebigen Container.
   *  Aufgeteilt fuer den Hub: bis Etappe 2 baute `onOpen` direkt in `contentEl`. Der Baum ist
   *  derselbe geblieben — wer hier etwas aendert, aendert den Chat, nicht den Umbau. */
  private mountChat(container: HTMLElement): void {
    // Verlauf, Statuszeile, dann der Composer (Eingabe, Knopfreihe, Modellzeile): die Anordnung des Kit-Chatfensters (obsidian-kit 0.74.0), von Hand gebaut, weil Koda sein eigenes Gespraech zeichnet.
    // Das Kit gibt eine alte Modellzeile nicht frei: vor jedem neuen Aufbau abmelden.
    this.bar?.destroy();
    // Der Chat steht in einem `view-content`; auf dem Handy setzt das Kit dort den Abstand unten (bei offener Tastatur keine leere Flaeche). Erst die alte Markierung zurueck, dann neu.
    this.releaseHost?.();
    this.releaseHost = markChatHost(container);
    this.logEl = container.createDiv({ cls: "koda-log" });
    // Wikilinks aus Kodas Antworten oeffnen die Notiz. Delegiert statt pro Link
    // registriert, damit jeder spaetere Redraw automatisch mitgedeckt ist.
    this.logEl.addEventListener("click", (e) => this.onLogClick(e));

    // Statuszeile zwischen Verlauf und Eingabe: waehrend eines Laufs die Taetigkeit, im
    // Ruhezustand die Belegung des Kontextfensters. Ein Ort fuer „was ist gerade los".
    this.statusEl = container.createDiv({ cls: "koda-status" });
    this.statusIconEl = this.statusEl.createSpan({ cls: "koda-status-icon" });
    this.statusLabelEl = this.statusEl.createSpan({ cls: "koda-status-label" });

    // Eingabe oben oder unten (Kit-Einstellung „Eingabe-Position“, greift beim nächsten Öffnen): oben steht der Composer vor Statuszeile und Verlauf.
    const top = this.plugin.settings.chatInputPosition === "top";
    const composer = container.createDiv({ cls: top ? "koda-input-bar koda-input-top" : "koda-input-bar" });
    // Modell und Denk-Steuerung in einer Zeile (Kit `buildModelBar`) als erstes Kind des Composers: ein DIREKTES Kind, sonst greift der kompakte Composer nicht (CSS `.koda-input-bar > .okit-model-bar`).
    // Der Denk-Knopf ist der des Kits (`thinking-control`, seit obsidian-kit 0.70.1 mit `locked` fuer „immer an“); Kodas Zustand liefert `thinkingBinding()`.
    const think = this.plugin.thinkingBinding();
    const lang = this.lang();
    this.bar = buildModelBar({
      app: this.app,
      containerEl: composer,
      llm: this.plugin.modelBar(),
      label: t("view.modelLabel"),
      strings: { lang },
      disabled: () => this.plugin.busy,
      thinking: {
        family: think.family,
        backend: think.backend,
        current: think.current,
        onLevel: think.onLevel,
        setLevel: think.setLevel,
        levelPicker: think.levelPicker,
        // „aus“ ist bei Claude (und gemma 4 auf LM Studio) nicht möglich, die niedrigste Stufe geht raus: der Text des Kits sagt das, wo Kodas Knopf „aus“ zeigte.
        strings: { button: (level) => (level === "off" ? t("view.thinkingOff") : t("view.thinkingOn")), pickerLabel: t("view.thinkingDone"), ...thinkingLevelTexts(lang), offNotPossible: thinkingOffTexts(lang) },
        locked: () => (think.alwaysOn() ? thinkingLockedTexts(lang) : undefined),
        // „denkt vermutlich immer“: die Entscheidung trifft das Kit (`thinkToggleState`), der Text kommt aus dem Kit; im gesperrten Zustand entfällt der Hinweis dort von selbst.
        hint: () => (think.guessAlways() ? thinkingAlwaysGuessHint(lang) : undefined),
      },
    });
    this.inputEl = composer.createEl("textarea", { cls: "koda-input", attr: { placeholder: t("view.placeholder"), rows: "2" } });
    // Kit `watchTyping`: `okit-chat-typing` an Chat und Hub, solange die Eingabe den Fokus hat; was am Telefon dann ausgeblendet wird, steht in der CSS.
    this.releaseTyping?.();
    this.releaseTyping = watchTyping(container, this.inputEl);
    // Ein ungesendeter Text liegt im Feld dieser Ansicht; wandert das Blatt (Handy: Schublade → Tab), stirbt die Ansicht mit ihm. `onClose` legt ihn im Plugin ab, die nächste Ansicht nimmt ihn hier wieder auf.
    this.inputEl.value = this.plugin.takeInput(this);
    // Mit dem uebernommenen Entwurf zieht die Vorschau im Kontext-Tab nach, sonst haengt sie bis zum naechsten Tastendruck am alten Stand.
    if (this.inputEl.value !== "") this.queryDebounce.schedule();
    this.inputEl.addEventListener("keydown", (e) => {
      // „Enter sendet“ (Kit-Einstellung, je Taste gelesen): an sendet Enter und Shift+Enter bricht um, aus umgekehrt.
      if (e.key === "Enter" && (this.plugin.settings.enterSends ? !e.shiftKey : e.shiftKey)) { e.preventDefault(); this.send(); }
    });
    // „/“-Menue (Spec Faehigkeiten § 8): der Baustein haengt seinen Tasten-Listener im Capture an dieses Feld, laeuft also VOR
    // dem Senden-Listener oben und faengt Enter nur bei offener Liste ab; bei geschlossener Liste sendet Enter wie bisher.
    this.suggest = attachTextareaSuggest<SlashItem>(this.inputEl, {
      groups: (q) => this.slashGroups(q),
      label: (item) => item.name,
      onChoose: (item) => {
        if (item.kind === "skill") void this.plugin.setSkillMode(item.name, "ganz");
        else this.plugin.chooseArbeit(item.name);
      },
    });
    // Der Entwurf speist die Vault-Vorschau im Kontext-Tab — entprellt, damit nicht jeder
    // Tastendruck eine Embedding-Anfrage ausloest. Der Generationszaehler im Panel verwirft
    // eine verspaetete Antwort, falls die Anfragen sich ueberholen.
    this.inputEl.addEventListener("input", (event) => {
      this.queryDebounce.schedule();
      this.plugin.inputChanged(this, this.inputEl.value, (event as InputEvent | undefined)?.inputType);
    });
    // Knopfreihe, direkte Kinder des Composers (wie im Kit: kein Wrapper, den die Anordnung mit `display: contents` aufloesen muesste):
    // links Neu (Symbol, gesperrt bei leerem Gespraech und im Lauf) und Verlauf (nur bei eingeschaltetem Verlauf), dann das Modus-Dropdown, rechts Senden, im Lauf stattdessen Stopp.
    const start = composer.createDiv({ cls: "koda-buttons-start" });
    this.newBtn = start.createEl("button", { cls: "clickable-icon koda-new", attr: { type: "button", "aria-label": t("view.newChat") } });
    setIcon(this.newBtn, "square-pen");
    this.newBtn.addEventListener("click", () => void this.askNewChat());
    this.archiveBtn = start.createEl("button", { cls: "clickable-icon koda-archive", attr: { type: "button", "aria-label": t("view.archive") } });
    setIcon(this.archiveBtn, "history");
    this.archiveBtn.addEventListener("click", () => { this.plugin.openPastChats(); });
    const runsBtn = start.createEl("button", { cls: "clickable-icon koda-runs", attr: { type: "button", "aria-label": t("runs.button") } });
    setIcon(runsBtn, "undo-2");
    runsBtn.addEventListener("click", () => { this.plugin.openRuns(); });
    // Modus-Dropdown: fuenf Zustaende sind kein Schalter. Ein Zustand, zwei Bedienstellen (Befehle setzen denselben Wert) — syncContextMode zieht nach.
    this.modeEl = composer.createEl("select", { cls: "dropdown koda-mode", attr: { "aria-label": t("context.dropdownAria") } });
    this.modeEl.addEventListener("change", () => {
      const v = this.modeEl?.value;
      if (isContextMode(v)) this.plugin.setContextMode(v);
    });
    this.syncContextMode();
    this.sendBtn = composer.createEl("button", { text: t("view.send"), cls: "mod-cta koda-send", attr: { type: "button" } });
    this.sendBtn.addEventListener("click", () => this.send());
    this.stopBtn = composer.createEl("button", { text: t("view.stop"), cls: "koda-stop", attr: { type: "button" } });
    this.stopBtn.addEventListener("click", () => this.plugin.stopRun());
    this.syncComposer();
    if (top) { container.insertBefore(composer, this.logEl); container.insertBefore(this.statusEl, this.logEl); }
  }

  /** Neu: gesperrt, solange das Gespraech leer ist und solange ein Lauf laeuft (wer laeuft, drueckt erst Stopp); Verlauf: nur sichtbar, solange der Verlauf an ist; Senden und Stopp teilen sich einen Platz. */
  syncComposer(): void {
    const busy = this.plugin.busy;
    if (this.newBtn !== null) this.newBtn.disabled = busy || !this.plugin.chatLog.some((e) => isChatMessage(e) && e.role === "user");
    if (this.archiveBtn !== null) { this.archiveBtn.toggleClass("koda-hidden", !this.plugin.archiveOn()); this.archiveBtn.disabled = busy; }
    if (this.sendBtn !== null) this.sendBtn.toggleClass("koda-hidden", busy);
    if (this.stopBtn !== null) this.stopBtn.toggleClass("koda-hidden", !busy);
  }

  focusInput(): void {
    this.inputEl.focus();
  }

  private onLogClick(e: MouseEvent): void {
    const target = e.target;
    if (!(target instanceof HTMLElement)) return;
    const link = target.closest("a.internal-link");
    if (link === null) return;
    const href = link.getAttribute("data-href") ?? link.getAttribute("href") ?? "";
    if (href === "") return;
    e.preventDefault();
    // Ein `[[javascript:alert(1)]]` wird ein innerer Link mit diesem Ziel (gemessen): geöffnet wird nur, was der Linkschutz als Ziel einer Notiz gelten lässt.
    if (!isSafeHref(href, { internal: true })) return;
    void openLinked(this.app, href, { event: e });
  }

  // — Neues Gespraech (auch ueber die Befehlspalette erreichbar, s. main.ts) —

  /** Bei eingeschaltetem Verlauf fragt Neu nicht: es legt das Gespraech ab, leert und sagt es (Kit-Verhalten seit 0.73.0). Gelingt das Ablegen nicht, fragt es, bevor etwas verloren geht.
   *  Bei ausgeschaltetem Verlauf ist Verwerfen endgueltig und fragt immer (Kit-confirmAction, §8). */
  async askNewChat(): Promise<void> {
    if (this.plugin.busy) return;
    const hasChat = this.plugin.chatLog.some((e) => isChatMessage(e) && e.role === "user");
    if (!hasChat) return;
    let unsaved = false;
    if (this.plugin.archiveOn()) {
      if (await this.plugin.archiveThenNew()) return;
      unsaved = true;
    }
    const ok = await confirmAction(this.app, {
      title: unsaved ? t("view.newChat.unsaved") : t("view.newChat.confirm"),
      message: unsaved ? t("view.newChat.unsaved.body") : t("view.newChat.confirm.body"),
      confirmLabel: t("view.newChat.confirm.ok"),
      cancelLabel: t("confirm.cancel"),
    });
    if (ok) await this.plugin.newChat();
  }

  // — Statuszeile —

  /** Einziger Weg, den Taetigkeits-Zustand zu aendern. */
  activity(e: ActivityEvent): void {
    this.act = nextActivity(this.act, e);
    this.paintStatus();
    this.bar?.update();   // die Modellzeile sperrt sich während eines Laufs und gibt sich danach frei
    this.syncComposer();  // Neu und Verlauf sperren sich im Lauf, Stopp ersetzt Senden
  }

  /** Modell, Endpunkt oder Einstellung haben sich geändert (Einstellungs-Tab, Resolver): die Zeile zeichnet sich aus dem Zustand neu, `models` lädt die Liste neu. */
  syncModelBar(opts: { models?: boolean } = {}): void {
    this.bar?.update();
    if (opts.models === true) void this.bar?.refresh();
  }

  private paintStatus(): void {
    const el = this.statusEl;
    el.removeClass("is-checking");
    el.removeClass("is-ok");
    el.removeClass("is-warning");
    if (this.act.busy) {
      el.addClass("is-checking");
      setIcon(this.statusIconEl, "loader");
      const text = this.act.labelArg === "" ? t(this.act.labelKey) : t(this.act.labelKey, this.act.labelArg);
      this.statusLabelEl.setText(text);
      el.setAttribute("aria-label", text);
      el.hidden = false;
      return;
    }
    const usage = this.plugin.contextUsage();
    const arbeit = this.plugin.session.arbeit;
    if (usage === null) {
      // Ohne bekanntes Fenster gibt es nichts, wovon Prozent zu nehmen waeren — dann lieber
      // nichts zeigen als eine Zahl erfinden. Die gewaehlte Arbeit steht trotzdem da: sie ist
      // keine Schaetzung (Spec Faehigkeiten § 5).
      if (arbeit === null) { el.hidden = true; return; }
      el.addClass("is-ok");
      setIcon(this.statusIconEl, "sliders-horizontal");
      this.statusLabelEl.setText(arbeit);
      el.setAttribute("aria-label", arbeit);
      el.hidden = false;
      return;
    }
    el.addClass(usage.warn ? "is-warning" : "is-ok");
    setIcon(this.statusIconEl, usage.warn ? "alert-triangle" : "gauge");
    const base = t("activity.context", String(usage.percent));
    const text = arbeit === null ? base : t("activity.withTask", arbeit, base);
    this.statusLabelEl.setText(text);
    el.setAttribute("aria-label", text);
    el.hidden = false;
  }

  /** Assistenten-Text als Markdown rendern — dadurch sind `[[Wikilinks]]` klickbar und
   *  Listen/Fettung erscheinen als das, was sie sind, statt als Rohtext. Nutzertext bleibt
   *  bewusst Plaintext: was jemand eingetippt hat, soll nicht nachtraeglich zu einer
   *  Ueberschrift werden. */
  /** Der Denkblock einer fertigen Antwort: zugeklappt, mit Kopier-Knopf — derselbe Aufbau und dieselben Klassen wie im Strom
   *  (Kit `buildReasoningBlock`, vorher ein Nachbau in `thinking-block.ts`). `koda-thinking` ist der Griff fuer Tests und Treiber. */
  private thinkingBlock(text: string): void {
    buildReasoningBlock(this.logEl, {
      text, cls: "koda-thinking",
      strings: { summary: t("view.thinkingDone"), copyReasoning: t("view.thinkingCopy"), copiedReasoning: t("view.thinkingCopied") },
    });
  }

  /** Der Kopier-Knopf unter einer fertigen Antwort: kopiert den Markdown-Quelltext der Antwort (Kit `createCopyButton`, obsidian-kit 0.86.0; vorher ein Eigenbau mit denselben Massen).
   *  `koda-copy` bleibt als Zusatzklasse und damit der Griff fuer Tests, Treiber und Nutzer-Snippets; die Regeln (leise, Haken, 44-px-Tippflaeche am Handy) tragen jetzt `.okit-copy-button`
   *  aus `COPY_BUTTON_CSS` in `styles.css`. Immer sichtbar und nicht erst beim Hovern, denn auf dem Handy gibt es kein Hover. Der Zeitgeber der Quittung wird beim Neuzeichnen des Verlaufs
   *  und beim Schliessen der Ansicht aufgeraeumt (`disposeCopyButtons`). */
  private answerCopyButton(bubble: HTMLElement, markdown: string): void {
    bubble.addClass("koda-has-actions");
    const row = bubble.createDiv({ cls: "koda-msg-actions" });
    this.copyButtons.push(createCopyButton(row, { label: t("view.answerCopy"), text: markdown, cls: "koda-copy", copiedMessage: t("view.answerCopied") }));
  }

  /** Die Knoepfe unter einer eigenen Nachricht, NEBEN der Blase (ihr `textContent` bleibt der Fragetext): Kopieren und „Bearbeiten und neu senden“. */
  private questionActions(entry: LogEntry & { content: string }): void {
    const row = this.logEl.createDiv({ cls: "koda-msg-actions koda-question-actions" });
    this.copyButtons.push(createCopyButton(row, { label: t("view.messageCopy"), text: entry.content, cls: "koda-copy-own", copiedMessage: t("view.messageCopied") }));
    const edit = row.createEl("button", { cls: "clickable-icon koda-edit", attr: { type: "button", "aria-label": t("view.edit") } });
    setIcon(edit, "pencil");
    edit.disabled = this.plugin.busy;
    edit.addEventListener("click", () => void this.editMessage(entry));
  }

  /** Was seit dem Beginn von „Bearbeiten“ übergeben wurde; das hängt `rewindChat` selbst an. */
  private late: string[] = [];

  /** Fragt nur, wenn etwas verloren geht: Antworten hinter der Nachricht oder ein anderer Text in der Eingabe. */
  async editMessage(entry: LogEntry): Promise<void> {
    if (this.plugin.busy) return;
    const rewound = rewindBefore(this.plugin.chatLog, entry);
    if (rewound === null) return;
    const losesAnswers = rewound.dropped > 0;
    // Kommt während der Rückfrage Text ins Feld (eine Übergabe aus einem anderen Plugin), wird noch einmal gefragt: Er ginge sonst ungesagt verloren.
    for (let draft: string | null = null; draft !== this.inputEl.value.trim();) {
      draft = this.inputEl.value.trim();
      const replacesDraft = draft !== "" && draft !== rewound.text.trim();
      if ((losesAnswers || replacesDraft) && !(await this.confirmEdit({ losesAnswers, replacesDraft }))) return;
    }
    const before = this.inputEl.value;
    this.late = [];
    const text = await this.plugin.rewindChat(entry, this);
    if (text === null) return;
    // Was während des Schreibens dazugetippt wurde, bleibt hinter der zurückgeholten Frage stehen.
    const now = this.late.reduce((n, t) => n.replace(t, () => ""), this.inputEl.value).trimEnd();
    const added = now === before.trimEnd() ? "" : (now.startsWith(before) ? now.slice(before.length) : now).trim();
    this.showInput(added === "" ? text : `${text}\n\n${added}`);
    if (added !== "") this.plugin.inputChanged(this, this.inputEl.value);
  }
  /** Ersetzt den Inhalt des Eingabefelds durch eine zurückgeholte Frage. */
  showInput(text: string): void {
    this.inputEl.value = text;
    this.queryDebounce.schedule();
    this.inputEl.focus();
  }

  private confirmEdit(what: { losesAnswers: boolean; replacesDraft: boolean }): Promise<boolean> {
    const lines: string[] = [];
    if (what.losesAnswers) lines.push(t("view.edit.confirm.answers"), ...(this.plugin.archiveOn() ? [t("view.edit.confirm.kept")] : []));
    if (what.replacesDraft) lines.push(t("view.edit.confirm.draft"));
    return confirmAction(this.app, { title: t("view.edit.confirm"), message: lines.join(" "), confirmLabel: t("view.edit.confirm.ok"), cancelLabel: t("confirm.cancel") });
  }

  private disposeCopyButtons(): void {
    for (const b of this.copyButtons) b.dispose();
    this.copyButtons = [];
  }

  /** Die Schalter „Links und Bilder in Antworten“ (Kit `domGuard`), je Antwort frisch gelesen: ein Umlegen wirkt auf die nächste Antwort und den nächsten Neuzeichnen des Verlaufs. */
  private guardOptions(): DomGuardOptions {
    const s = this.plugin.settings;
    return { allowObsidianLinks: s.allowObsidianLinks, allowLocalImages: s.allowLocalImages };
  }

  /** Der Verlauf-Neurender (`renderLog`) läuft am Writer des Kits vorbei und braucht den Linkschutz selbst: gemessen 2026-10-25 (Welle 27) blieben dort `file:`-, `obsidian:` und `app:`-Links
   *  klickbar, die der Strom schon gekappt hatte (Obsidians Renderer lässt sie stehen). `guarded: false` nur für den Writer, der selbst bewacht. */
  private renderMarkdownInto(el: HTMLElement, markdown: string, guarded = true): Promise<void> {
    const comp = this.mdComp;
    if (comp === null) return Promise.resolve();
    // Antworten des Modells tragen Originale (die Schwaerzung ist rueckgaengig gemacht) und
    // sind nicht vertrauenswuerdig: ein Platzhalter in einer Bild-URL oder ein ```dataviewjs
    // -Block wuerde sonst beim Rendern wirken. Idempotent, der Schreiber-Weg neutralisiert
    // ohnehin selbst — der Verlauf-Neurender (`renderLog`) laeuft aber an ihm vorbei.
    return guarded
      ? renderMarkdownGuarded(this.app, neutralizeModelMarkdown(markdown), el, "", comp, this.guardOptions())
      : MarkdownRenderer.render(this.app, neutralizeModelMarkdown(markdown), el, "", comp);
  }

  private send(): void {
    const q = this.inputEl.value.trim();
    if (q === "" || this.plugin.busy) return;
    this.plugin.inputChanged(this, this.inputEl.value);
    this.inputEl.value = "";
    this.queryDebounce.cancel();
    void this.plugin.ask(q, this);
    // Nach dem Start von ask(): der Block ist mit `q` gebaut, der Entwurf ist jetzt leer.
    this.plugin.setContextQuery("");
  }

  /** Verdichtungs-Marke: Stufe 1 als Notizzeile, Stufe 2 aufklappbar mit dem Text — lesbar,
   *  pruefbar, widersprechbar. Der volle Verlauf darueber bleibt stehen: verdichtet wird,
   *  was das MODELL sieht, nicht, was der Nutzer gesagt und gesehen hat. */
  private renderCompaction(host: HTMLElement, rec: CompactionRecord): void {
    const forced = rec.forced === true ? t("view.compaction.forced") : "";
    if (rec.stage === 1) {
      // `acceptLogEntry` prueft nur, dass `stats` ein Objekt ist — nicht, dass die Felder
      // Zahlen sind. Defensiv rendern statt einer NaN-Marke im Chat.
      const kb = formatBytes(rec.stats.bytes ?? 0, { decimalSeparator: getLang() === "de" ? "," : "." });
      const ctxs = rec.stats.contexts ?? 0;
      host.createDiv({ cls: "koda-msg koda-notice koda-compaction", text: t("view.compaction.stage1", rec.stats.stubbed ?? 0, kb) + (ctxs > 0 ? t("view.compaction.contexts", ctxs) : "") + forced });
      return;
    }
    const d = host.createEl("details", { cls: "koda-compaction koda-compaction-summary" });
    d.createEl("summary", { text: t("view.compaction.stage2", rec.turns ?? 0) + forced });
    d.createEl("pre", { text: rec.summary ?? "" });
  }

  /** Live waehrend eines Laufs (onEvent) — bei einem 90-Sekunden-Loop soll man sehen, dass er lebt. */
  compactionMark(rec: CompactionRecord): void {
    this.endStream();
    this.renderCompaction(this.logEl, rec);
    this.logEl.scrollTo({ top: this.logEl.scrollHeight });
  }

  /** Die Meldungszeilen unter dem Verlauf: die letzte Meldung und darunter, näher an der Eingabe, die Zeile eines übergebenen Texts, der dort wartet. */
  private noticeEls: HTMLElement[] = [];

  /** Zeichnet nur die Meldungszeilen neu. Im Lauf bleiben Antwort und Werkzeugzeilen stehen, die erst am Ende im Verlauf sind; `renderLog` nähme sie weg. */
  renderNotice(): void {
    for (const el of this.noticeEls) el.remove();
    const n = this.plugin.lastNotice, handoff = this.plugin.handoffLine;
    this.noticeEls = [...(n === null ? [] : [n]), ...(handoff === null ? [] : [{ kind: "neutral", text: handoff }])]
      .map((line) => this.logEl.createDiv({ cls: line.kind === "error" ? "koda-msg koda-error" : "koda-msg koda-notice", text: line.text }));
    this.logEl.scrollTo({ top: this.logEl.scrollHeight });
  }

  /** Voll-Redraw aus plugin.chatLog (Sessionstart, final, Fehler). */
  renderLog(): void {
    this.syncComposer();   // Neu ist gesperrt, solange das Gespraech leer ist
    this.disposeCopyButtons();
    this.logEl.empty();
    this.endStream();
    this.streamArea = null;
    if (this.mdComp !== null) this.removeChild(this.mdComp);
    this.mdComp = this.addChild(new Component());
    if (this.plugin.skillNotice !== null) {
      this.logEl.createDiv({ cls: "koda-msg koda-notice koda-skills", text: this.plugin.skillNotice });
    }
    const pending: Promise<void>[] = [];
    const assistantBubble = (content: string, thinking?: string): void => {
      // Das Denken steht VOR dem Antworttext, zugeklappt (Entscheidung 2026-10-17); es ist ein Anzeige-Feld und geht nie ans Modell.
      if (thinking !== undefined && thinking !== "") this.thinkingBlock(thinking);
      const el = this.logEl.createDiv({ cls: "koda-msg koda-assistant" });
      pending.push(this.renderMarkdownInto(el, content).then(() => { this.answerCopyButton(el, content); }));
    };
    let toolCalls = new Map<string, { name: string; arguments: string }>();
    // Die Quellen gehoeren unter die ANTWORT, nicht unter die Frage: dort beantworten sie
    // „woraus stammt das". Gemerkt wird deshalb der Kontext der letzten Nutzer-Nachricht
    // und unter der ersten abschliessenden Antwort danach ausgegeben (eine Antwort mit
    // toolCalls ist ein Zwischenschritt, kein Abschluss).
    let offeneQuellen: ContextAttachment | null = null;
    let lastState: SessionState | null = null;
    for (const m of this.plugin.chatLog) {
      if (isSessionStateRecord(m)) {
        const line = describeStateChange(lastState, m.state, this.lang());
        lastState = m.state;
        if (line !== null) this.logEl.createDiv({ cls: "koda-msg koda-notice koda-session", text: line });
        continue;
      }
      if (isTurnEditRecord(m)) continue;
      if (isCompactionRecord(m)) { this.renderCompaction(this.logEl, m); continue; }
      if (isErrorRecord(m)) { this.logEl.createDiv({ cls: "koda-msg koda-error", text: m.text }); continue; }
      if (m.role === "user") {
        this.logEl.createDiv({ cls: "koda-msg koda-user", text: m.content });
        this.questionActions(m);
        // Unter der Blase, aufklappbar: was Koda zu dieser Frage vor sich hatte. Persistiert,
        // also auch nach einem Neustart nachlesbar (Spec E2, E6).
        if (m.context !== undefined) {
          const d = this.logEl.createEl("details", { cls: "koda-context" });
          d.createEl("summary", { text: t("context.line", contextSummary(m.context, this.lang())) });
          d.createEl("pre", { text: m.context.text });
        }
        offeneQuellen = m.context ?? null;
      } else if (m.role === "assistant") {
        if (m.toolCalls && m.toolCalls.length > 0) {
          toolCalls = new Map(m.toolCalls.map((c) => [c.id, c]));
          if (m.content !== "") assistantBubble(m.content, m.thinking);
          else if (m.thinking !== undefined && m.thinking !== "") this.thinkingBlock(m.thinking);
        } else if (m.content !== "") {
          assistantBubble(m.content, m.thinking);
          if (offeneQuellen !== null) {
            const chips = sourceChips(offeneQuellen);
            if (chips.length > 0) {
              const leiste = this.logEl.createDiv({ cls: "koda-msg koda-notice koda-sources" });
              leiste.createSpan({ cls: "koda-sources-label", text: t("context.sources") });
              for (const c of chips) {
                const el = leiste.createSpan({ cls: "koda-source-chip", text: `${c.label} · ${t("context.sourceChars", String(c.chars))}` });
                el.setAttribute("title", c.path);
                el.setAttribute("role", "button");
                el.setAttribute("tabindex", "0");
                const oeffnen = (): void => { void openLinked(this.app, c.path); };
                el.addEventListener("click", oeffnen);
                el.addEventListener("keydown", (evt: KeyboardEvent) => {
                  if (evt.key === "Enter" || evt.key === " ") { evt.preventDefault(); oeffnen(); }
                });
              }
            }
            offeneQuellen = null;
          }
        } else {
          this.logEl.createDiv({ cls: "koda-msg koda-assistant koda-placeholder", text: t("view.thoughtOnly") });
        }
      } else if (m.role === "tool") {
        const call = toolCalls.get(m.toolCallId ?? "");
        const d = this.logEl.createEl("details", { cls: "koda-tool" });
        d.createEl("summary", { text: toolStepLine(call?.name ?? m.toolCallId ?? "tool", call?.arguments ?? "", m.content) });
        d.createEl("pre", { text: m.content });
      }
    }
    this.renderNotice();
    // Markdown-Rendering ist asynchron: erst danach steht die endgueltige Hoehe fest.
    void Promise.all(pending).then(() => this.logEl.scrollTo({ top: this.logEl.scrollHeight }));
  }

  // — Streaming-Hooks, vom Plugin gerufen —

  /** Der naechste Token-Block ist eine neue Blase. */
  private endStream(): void {
    this.streamArea = null;
    // Seit obsidian-kit 0.52.0 haengt der Schreiber einen Waechter an die Ansicht; wer ihn
    // fallen laesst, ohne `destroy()`, laesst ihn weiterlaufen. Seit 0.55.0 sichert `destroy()`
    // sich selbst ab: laeuft noch ein Block, trennt es den Observer erst nach `settled()`.
    const writer = this.streamWriter;
    this.streamWriter = null;
    writer?.destroy();
  }

  /** Eine verworfene Antwort (Wiederholung des Aufrufs) verschwindet samt ihren Gedanken. */
  discardStream(): void {
    this.streamArea?.rootEl.remove();
    this.endStream();
  }

  /** Legt Bereich + Schreiber einmalig je Antwort an — Gedanken koennen vor dem ersten
   *  Token eintreffen, deshalb rufen beide Hooks dieselbe Stelle. Die Eingabezeile ist
   *  NICHT Teil des Bausteins und bleibt unter `rootEl`, wo sie ist. */
  private ensureStreamArea(): StreamArea {
    if (this.streamArea !== null) return this.streamArea;
    const area = buildStreamArea(this.logEl, {
      strings: { reasoning: t("view.thinking"), copyReasoning: t("view.thinkingCopy"), copiedReasoning: t("view.thinkingCopied") },
      // `opts.cls` geht 1:1 in `rootEl.addClass()` — Obsidians `addClass` ist EIN Token
      // (DOMTokenList.add), kein klassenweiter String. Mehrere Klassen deshalb per
      // `addClasses` nachtragen statt sie hier mit Leerzeichen zu bündeln (das wirft zur
      // Laufzeit eine InvalidCharacterError, gefunden ueber eine direkte Stream-Probe,
      // nicht ueber den GUI-Smoke — der ruft nie echtes Streaming gegen einen Endpunkt).
      scrollEl: this.logEl,
    });
    area.rootEl.addClasses(["koda-msg", "koda-assistant", "koda-streaming"]);
    area.bodyEl.addClass("markdown-rendered");
    this.streamArea = area;
    this.streamWriter = createStableWriter({
      area,
      // Ein kaputter Block kostet die Formatierung, nicht die Antwort (Idiom aus session.ts)
      // — `createStableWriter` faengt das selbst ab.
      render: (el, md) => this.renderMarkdownInto(el, md, false),
      domGuard: this.guardOptions(),
    });
    return area;
  }

  streamToken(text: string): void {
    this.ensureStreamArea();
    this.streamWriter?.push(text);
  }

  /** Gemma 4 ohne Öffner: was als Antwort gezeigt wurde, war Denken. Anzeige leeren, das Denken steht im Denkblock. */
  resetStreamContent(): void {
    this.streamWriter?.resetContent();
  }

  streamReasoning(text: string): void {
    this.ensureStreamArea().appendReasoning(text);
  }

  toolStep(label: string, detail: string): void {
    this.endStream();
    const d = this.logEl.createEl("details", { cls: "koda-tool" });
    d.createEl("summary", { text: label });
    d.createEl("pre", { text: detail });
  }
}
