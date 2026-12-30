// vendored from obsidian-kit@0.172.0, src/apps/koda-agent/obsidian/app.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import { Platform, WorkspaceLeaf, normalizePath, Notice, parseYaml, type App, type Editor, type Menu, type Plugin, type PluginManifest } from "obsidian";
import { contextWindowFor, type ContextWindowSource } from "../../../kit/model-profiles";
import { profileThinking, type ModelProfile } from "../../../kit/sampling-profiles";
import { managerProfile } from "../../../kit/endpoint-source";
import { chooseThinking, effectiveThinking, type ThinkingChoice } from "../core/chat/profile-thinking";
import { isRecord } from "../../../kit/is-record";
import { probeModelList } from "../../../kit-obsidian/endpoint-probe";
import { clamp } from "../../../kit/num";
import "../strings";
import { getLang, t } from "../../../kit/i18n";
import { ensureDir } from "../../../kit/ensure-dir";
import type { Lang } from "../../../kit/i18n";
import { initPluginLanguage } from "../../../kit-obsidian/plugin-language";
import { openChatLeaf } from "../../../kit-obsidian/chat-leaf";
import { openNote } from "../../../kit-obsidian/open-note";
import { openLinked } from "./open-linked";
import { noteName } from "../../../kit/rel-path";
import { vaultDirname, joinVaultPath } from "../../../kit/vault-path";
import { safeFileName } from "../../../kit-obsidian/safe-file-name";
import { rowModel, type EndpointConfig } from "../../../kit/endpoint_config";
import { loadKodaSettings } from "../core/settings-migration";
import type { EndpointStatus } from "../../../kit/endpoint_diagnostics";
import { realClock } from "../../../kit-obsidian/clock";
import { hydrateLocalEndpoints, migrateRawEndpointKeys, prepareLocalEndpoints } from "../../../kit-obsidian/endpoint-secrets";
import { redactExchange, type ChatWireMessage } from "../../../kit-obsidian/chat-client";
import { KodaChatClient, canGrowBudget, sentParams, type AnthropicTransports, type ChatConfig, type LlmResult } from "./KodaChatClient";
import { PROBE_TIMEOUT_MS } from "../core/llm/probe";
import { probeModelContextInfo } from "../core/llm/context-probe";
import { effectiveContext, type ModelContext } from "../../../kit/model-context";
import {
  baseSkillMode, effectiveContext as resolveContext, effectiveDisabledTools, selectEffective, skillModeLookup,
  unknownEntries, withOverlayBulk, withOverlayKontext, withOverlayProvider, withOverlaySkill, withOverlayTool, type BulkGroup, type EffectiveContext, type ProviderTools,
} from "../core/abilities/resolve";
import { arbeitFrontmatter, skillModeFrontmatter, type SaveInput } from "../core/abilities/save";
import { skillTextRule } from "../core/abilities/projection";
import { latestSessionState, needsSessionRecord, sessionForNewChat } from "../core/abilities/session";
import { parseArbeit } from "../core/abilities/parse";
import { checkBaseView, parseBaseRef, type BaseRef } from "../core/abilities/base-ref";
import { removeBase, renderTables, upsertBase, withBaseTables, type BaseSnapshot } from "../core/context/bases";
import { registerKodaBasesView } from "./bases-view";
import { emptyOverlay, emptySessionState, type Arbeit, type OnOff, type Overlay, type SessionState, type SkillMode } from "../core/abilities/types";
import { abilitiesViewModel, type AbilitiesVM } from "../core/abilities/panel-vm";
import { expandPathEntries, isInFolder, pathsInFolder } from "../../../kit/folder-scope";
import { providerToolGroups, toolRows } from "../core/prompt/view-model";
import { arbeitenDir, arbeitName, isArbeitPath, readArbeiten, writeArbeitFrontmatter } from "./arbeiten";
import { createKodaResolver } from "../core/llm/failover";
import { withEndpointRetry } from "../../../kit/endpoint-resolver";
import { createModelBarLlm, type ModelBarLlm } from "../core/llm/model-bar-llm";
import { createThinkingBinding, effectiveSuppress, type ThinkingBinding } from "../core/chat/thinking-binding";
import { requestUrlProbe } from "./http-probe";
import { createSessionSink } from "./session-sink";
import { requestUrlTransport, xhrSseTransport } from "../../../kit-obsidian/chat-transport";
import { createAnthropicChatTransport, createAnthropicState } from "../../../kit-obsidian/anthropic-transport";
import { findEndpointManager, onEndpointManagerChanged } from "../../../kit-obsidian/endpoint-source";
import { runAgent, type LoopLlm, type CompactionDeps } from "../core/agent/loop";
import { isChatMessage, type ChatMessage, type ErrorRecord, type LogEntry, type SessionStateRecord, type TracedOutcome, type TurnEditRecord } from "../core/agent/types";
import { HOST_TOOL_NAMES, READ_ONLY_TOOL_NAMES, takesNoArguments, toolSet, toWireTools, type ToolDef, type ToolSet } from "../core/tools/defs";
import { findProviderWithTaskNotes, readOffersWithTaskNotes } from "../../../kit-obsidian/tasknotes-tool-provider";
import { markedPath } from "../../../kit/marked-path";
import type { ProviderOffer } from "../../../kit/tool-provider";
import { confirmAction } from "../../../kit-obsidian/confirm";
import { MEMORY_FILE, SKILLS_SUBFOLDER } from "../core/tools/write-policy";
import { buildSystemPrompt } from "../core/prompt/build";
import { zonedDate } from "../../../kit/time-text";
import { contextHintFromModelName } from "../../../kit/model-context";
import { effectiveRules, renderRules } from "../core/prompt/rules";
import { toLabMessages, describeLlmFailure } from "../core/agent/lab-trace";
import { logToLab, type LabLogInput, type LabToolCall } from "../../../kit-obsidian/lab-client";
import { SessionStore, type AppendChain } from "../core/memory/session";
import { ConvoArchive, KODA_LOG_PAYLOAD, fromPayload, renderKodaNote, type ArchivedFile } from "../core/memory/koda-archive";
import { checkChatArchiveFolder, createChatArchive, type ChatArchive, type ChatArchiveEntry } from "../../../kit/chat-archive-store";
import { chatArchiveAdapter } from "../../../kit-obsidian/chat-archive-adapter";
import { openChatArchive } from "../../../kit-obsidian/chat-archive-dialog";
import type { ChatRecord } from "../../../kit/chat-archive";
import { parseSkill, type Skill } from "../core/skills/skill";
import { ROLES_SUBFOLDER, SHARED_SKILLS_SUBFOLDER, libraryBase, mergeSkills, type Role } from "../../../kit/agent-library";
import { readAgentLibrary } from "../../../kit-obsidian/agent-library";
import type { Selection } from "../core/skills/select";
import { CONTEXT_AUTO_K_MAX, CONTEXT_AUTO_K_MIN, CONTEXT_LINK_DEPTH_MAX, CONTEXT_LINK_DEPTH_MIN, DEFAULT_SETTINGS, type KodaSettings } from "../core/settings-types";
import { VaultTools, type ConfirmWritePort, type VaultPort } from "./vault-tools";
import { isVaultRetrievalApi, VAULT_RETRIEVAL_PLUGIN_ID } from "../../../kit/vault-retrieval-source";
import { pluginWaits, readPluginApi } from "../../../kit-obsidian/plugin-api";
import { readDescribeApi, readImageGenApi, readOcrApi } from "../../../kit-obsidian/capability-apis";
import { checkWrittenCrewFile } from "../../../kit-obsidian/crew-file-check";
import { createImageUrlResolver } from "./image-urls";
import { chooseImageMode, textResult, type ImageMode } from "../core/tools/images";
import { modelTraits, visionFromName } from "../../../kit/capabilities";
import { modelVision, type EndpointSourceResult } from "../../../kit/endpoint-source";
import { mayCarryCredentials } from "../../../kit/loopback";
import { managerErrorText, resolveLlmConnectionStrings } from "../../../kit-obsidian/llm-connection-strings";
import { confirmBatch, createWriteConfirm, steersKoda } from "./confirm-write";
import { FolderGrants } from "../core/tools/folder-grant";
import { appendToNote, overwriteNote } from "./note-writes";
import { kodaRunLabel, NothingWritten, secureEditorWrite, securedVaultPort } from "./runs";
import { createExclusive } from "../../../kit-obsidian/path-reservation";
import { registerCriticReview } from "../../../kit-obsidian/critic-review-view";
import { createInNoteReview } from "../../../kit-obsidian/in-note-review";
import { registerThinkingCommand } from "../../../kit-obsidian/model-bar";
import { addRunListCommand, addSnapshotBrowserCommand, openRunList } from "../../../kit-obsidian/snapshot-browser";
import { readNoteText } from "../../../kit/note-edit";
import { editFrontmatter } from "../../../kit-obsidian/edit-frontmatter";
import { runReported } from "../../../kit-obsidian/run-reported";
import { obsidianWritePorts } from "../../../kit-obsidian/write-ports";
import { estimateTokens } from "../core/agent/compaction/estimate";
import { contextUsage, type ContextUsage } from "../core/chat/context-usage";
import { KodaView, VIEW_TYPE_KODA } from "./view";
import { KodaSettingsTab } from "./settings";
import { listHistory, projectForModel, type TurnView } from "../core/agent/compaction/project";
import { promptText } from "../../../kit-obsidian/prompt-text";

import { AVAILABLE_MODES, type ContextAttachment, type ContextMode } from "../core/context/types";
import { modeLabel } from "../core/context/labels";
import { renderWorkspaceContext } from "../core/context/workspace-line";
import { buildFullContext } from "../core/context/build";
import { fetchSemanticHits, type SemanticHits } from "../core/context/semantic";
import type { WorkspaceSnapshot } from "../core/context/ports";
import { contentPort, linkPort } from "./links";
import { noteForModel } from "../core/context/note-for-model";
import { editorPort, linesAround, readWorkspace } from "./workspace";
import { applySelection, itemKey, type SelectionKey } from "../core/context/selection";
import type { ContextSource } from "../core/context/types";
import { buildPanelViewModel, type PanelViewModel } from "../core/context/panel-vm";
import { addPaths, removePath } from "../core/context/manual";
import { pickFolder, pickNote } from "../../../kit-obsidian/pick-note";
import { rewindBefore } from "../core/chat/rewind";
import type { TurnChange } from "./context-panel";
import { carriesForeignText } from "../core/context/foreign";
import { createNote } from "../../../kit-obsidian/create-note";
import { watchFolder, type FolderChange } from "../../../kit-obsidian/watch-folder";
import { arbeitNameValid } from "./arbeiten";
import { resolveFolderPath } from "../core/tools/path-guard";
import type { CollapsibleStorage } from "../../../kit-obsidian/collapsible";
import { errorMessage } from "../../../kit/error-message";
import { cliState, kodaCliActions } from "./cli";
import { registerCliActions } from "../../../kit-obsidian/cli-actions";
import { pluginDir } from "../../../kit-obsidian/plugin-dir";
import { addOpenSidebarCommand } from "../../../kit-obsidian/sidebar-view";
import { HANDOFF_MAX_CHARS, KODA_HANDOFF_API_VERSION, type KodaHandoffApi, type KodaHandoffInput, type KodaHandoffResult } from "../../../kit/koda-handoff-source";
import { sharedPassages } from "../../../kit/shared-passages";

/** TaskNotes-Werkzeuge verweisen auf Kodas Lese-Werkzeug. */
// Kodas Bestätigung liest ein Mensch; für `create` zeigt sie keine Pfadzeile.
const TASKNOTES_OPTIONS = { readTool: "read_note", createPaths: () => [] };

/** Die Notizen, die ein Werkzeug-Aufruf berührt, soweit sie VOLLSTÄNDIG aus seinen Argumenten folgen. `null`: unbekannt (Treffer aus vielen Notizen, Arbeitsplatz, fremdes Werkzeug, unlesbare
 *  Argumente) — dann gehen weder Argumente noch Ergebnis ins Lab, das ausgeschlossene Ordner nur an diesen Pfaden erkennt. */
function notesTouchedBy(name: string, argsJson: string, kodaFolder: string): string[] | null {
  if (name === "get_datetime") return [];
  if (name === "save_memory") return [joinVaultPath(kodaFolder, MEMORY_FILE)];
  let args: Record<string, unknown>;
  try {
    args = (JSON.parse(argsJson) ?? {}) as Record<string, unknown>;
  } catch {
    return null;
  }
  const text = (key: string): string | null => {
    const value = args[key];
    const path = typeof value === "string" ? value.trim().replace(/^\/+/, "") : "";
    return path === "" ? null : path;
  };
  const all = (...paths: (string | null)[]): string[] | null => (paths.every((p): p is string => p !== null) ? paths : null);
  switch (name) {
    case "read_note": case "open_note": case "write_note": case "edit_active_note": case "delete_note": case "read_image": return all(text("path"));
    case "move_note": return all(text("source_path"), text("destination_path"));
    case "write_notes": {
      const notes = args.notes;
      if (!Array.isArray(notes) || notes.length === 0) return null;
      return all(...notes.map((n: unknown) => {
        const path = typeof n === "object" && n !== null ? (n as { path?: unknown }).path : null;
        const clean = typeof path === "string" ? path.trim().replace(/^\/+/, "") : "";
        return clean === "" ? null : clean;
      }));
    }
    case "load_skill": case "write_skill": {
      const skill = text("name");
      if (skill === null) return null;
      // Geraten aus dem Namen; ein gemeinsamer Skill liegt woanders, deshalb gehen die Trefferpfade des Ergebnisses vor (`load_skill`).
      return [joinVaultPath(joinVaultPath(kodaFolder, SKILLS_SUBFOLDER), `${skill.replace(/\.md$/i, "")}.md`)];
    }
    default: return null;
  }
}

/** Eine Liste aus einem gespeicherten Verlauf; ein kaputtes Feld zählt als leer. */
const storedList = (value: unknown): string[] => (Array.isArray(value) ? value.filter((p): p is string => typeof p === "string") : []);
/** Die Trefferpfade, die ein gespeichertes Werkzeug-Ergebnis trägt (nur eigene Werkzeuge mit vollständiger Trefferliste). */
const storedPaths = (entry: LogEntry): string[] => storedList((entry as { paths?: unknown }).paths);
/** Die Notizen, deren Text im System-Prompt stand, als diese Antwort entstand (am ersten Eintrag eines Laufs): Sie kann ihn zitieren, auch wenn Rolle oder Skill längst abgewählt sind. */
const storedPromptPaths = (entry: LogEntry): string[] => storedList((entry as { promptPaths?: unknown }).promptPaths);
/** Die Notizen hinter einem Kontext-Block: die Einträge selbst und bei einer Base als Tabelle die ihrer gezeigten Zeilen. */
const contextNotes = (context: ContextAttachment | undefined): string[] => context?.items.flatMap((i) => [i.path, ...storedList(i.rows)]) ?? [];

/** Der Endpunkt, an den ein Aufruf ging. */
type Asked = Parameters<Parameters<typeof withEndpointRetry>[1]>[0];

/** Die Herkunft einer übergebenen Frage („In Koda weiterreden“), am Eintrag im Verlauf. `paths: null`: der Absender hat keine Notizen genannt. */
interface HandoffMark { paths: string[] | null }
const handoffOf = (entry: LogEntry): HandoffMark | undefined => (entry as { handoff?: HandoffMark }).handoff;
/** Eine Übergabe dieser Sitzung. `from` fehlt an einer Frage, die „Bearbeiten“ aus dem Verlauf zurückholte. */
interface Handoff extends HandoffMark { text: string; from?: string }
/** Die Herkunft, die diese Übergaben zusammen einer Frage geben. Nennt eine ihre Notizen nicht, sind sie für die ganze Frage unbekannt. */
const markOf = (handoffs: readonly Handoff[]): HandoffMark | null =>
  handoffs.length === 0 ? null : { paths: handoffs.some((h) => h.paths === null) ? null : [...new Set(handoffs.flatMap((h) => h.paths ?? []))] };

/** Alle Notizen, aus denen ein früherer Verlauf schöpft (Werkzeug-Argumente, Trefferpfade, Kontext der Fragen, Übergaben): spätere Antworten können sie zitieren.
 *  Ergebnisse ohne gespeicherte Trefferpfade (fremde Werkzeuge, ältere Verläufe) werden mit `pathsIn` durchsucht. */
function notesInHistory(log: readonly LogEntry[], kodaFolder: string, pathsIn: (text: string) => string[]): string[] {
  const out: string[] = [];
  const unread: string[] = [];
  const known = new Set<string>();
  // `load_skill` nennt im Ergebnis die Datei, die es gelesen hat: dann wird nicht geraten.
  const located = new Set(log.flatMap((e) => ("role" in e && e.role === "tool" && storedPaths(e).length > 0 && e.toolCallId !== undefined ? [e.toolCallId] : [])));
  for (const e of log) {
    if (!("role" in e)) continue;
    out.push(...storedPaths(e), ...(handoffOf(e)?.paths ?? []));
    for (const call of e.toolCalls ?? []) {
      if (call.name === "load_skill" && located.has(call.id)) { known.add(call.id); continue; }
      const paths = notesTouchedBy(call.name, call.arguments, kodaFolder);
      if (paths !== null) { out.push(...paths); known.add(call.id); }
      else known.delete(call.id);
    }
    if (e.role === "tool" && !("paths" in e) && !known.has(e.toolCallId ?? "")) unread.push(e.content);
    out.push(...contextNotes(e.context));
  }
  if (unread.length > 0) out.push(...pathsIn(unread.join("\n")));
  return out;
}

/** Die Marke eines gescheiterten Versuchs im Verlauf. */
const errorEntry = (text: string): ErrorRecord => ({ kind: "error", at: new Date().toISOString(), text });

/** Eine Skill-Datei, die NICHT in die Auswahl kam — mit Ursache statt Sammelbegriff:
 *  "read-error" (Datei liess sich nicht lesen) und "no-description" (Frontmatter ohne
 *  description) brauchen unterschiedliche Meldungen, siehe `skillStatusText`. */
interface SkillFailure {
  name: string;
  reason: "read-error" | "no-description";
}

/** So lange gilt eine Messung des Kontextfensters, bevor der Server wieder gefragt wird. */
const CONTEXT_RECHECK_MS = 60_000;

export class KodaApp {
  constructor(readonly plugin: Plugin) {}

  // Die Aufrufe der Plugin-Basisklasse, unter denselben Namen wie zuvor an der Plugin-Klasse: sie gehen spät gebunden an das Plugin-Objekt.
  get app(): App { return this.plugin.app; }
  get manifest(): PluginManifest { return this.plugin.manifest; }
  loadData(): Promise<unknown> { return this.plugin.loadData() as Promise<unknown>; }
  saveData(data: unknown): Promise<void> { return this.plugin.saveData(data); }
  addCommand(command: Parameters<Plugin["addCommand"]>[0]): void { this.plugin.addCommand(command); }
  addRibbonIcon(icon: string, title: string, callback: (evt: MouseEvent) => unknown): void { this.plugin.addRibbonIcon(icon, title, callback); }
  addSettingTab(tab: Parameters<Plugin["addSettingTab"]>[0]): void { this.plugin.addSettingTab(tab); }
  registerView(...args: Parameters<Plugin["registerView"]>): void { this.plugin.registerView(...args); }
  registerEvent(ref: Parameters<Plugin["registerEvent"]>[0]): void { this.plugin.registerEvent(ref); }
  register(callback: () => unknown): void { this.plugin.register(callback); }

  settings: KodaSettings = DEFAULT_SETTINGS;
  chatLog: LogEntry[] = [];
  busy = false;
  /** Was der laufende Block schon gestreamt hat (Antworttext und Denken seit dem letzten Werkzeugschritt). Die Ansicht legt ihren Strombereich erst beim nächsten Stück an; wandert das Blatt mitten in
   *  der Antwort (Handy: Schublade → Tab), bekäme die neue Ansicht sonst nur, was danach kommt (Smoke 135: „Zwei“ statt „Eins Zwei“). `replayLiveStream` zeichnet es in die neue Ansicht nach. */
  private liveText = "";
  private liveReasoning = "";
  /** Der ungesendete Text im Eingabefeld, solange keine Ansicht offen ist: die Ansicht legt ihn beim Schließen hier ab und nimmt ihn beim Öffnen wieder auf (das Blatt wandert am Handy von der Schublade in den Hauptbereich). */
  draft = "";
  /** Transiente Notiz (Fehler/Abbruch/Rundenlimit) als Plugin-State statt DOM-Append —
   *  renderLog() zeichnet sie am Ende neu; ein Voll-Redraw kann sie sonst sofort wieder loeschen. */
  lastNotice: { text: string; kind: "error" | "neutral" } | null = null;
  /** Ladezustand der Skills — eigener Slot NEBEN lastNotice und oberhalb des Verlaufs
   *  gezeichnet. Ueber lastNotice zu laufen hiesse, dass jeder Fehler im selben Turn
   *  die Zeile ueberschreibt: sie waere genau dann weg, wenn etwas schiefgeht. */
  skillNotice: string | null = null;
  /** Zuletzt GESENDETER Prompt. `null`, solange in dieser Sitzung nichts gefragt wurde.
   *  Nur im Speicher — er traegt Memory-Zeilen und gehoert nicht auf Platte (Spec E6). */
  lastSystemPrompt: string | null = null;

  /** Der Sitzungszustand an EINER Stelle (Spec Faehigkeiten § 9): gewaehlte Arbeit, Overlay dieses Gespraechs und
   *  die manuell hinzugefuegten Notizen. Wird mit dem Gespraech gespeichert (Sitzungs-Marke im JSONL). Die Werkstatt
   *  (Welle 25) haengt ihre Entscheidungen hier an. `contextOff` steht daneben: die Abwahl gilt je
   *  Nachricht und geht nicht in die Arbeit (Spec § 5). In die Marke kommt sie erst beim Speichern (`sessionNow`), damit „Bearbeiten“ und ein Neustart sie zurueckholen. */
  session: SessionState = emptySessionState();

  /** Notizen, die Koda seit dem Öffnen des Gesprächs gelesen hat, mit dem Stand beim Lesen (`VaultTools.opts.seen`, nicht gespeichert). */
  private readonly seenNotes = new Map<string, string>();
  /** Ordner, die der Nutzer in diesem Gespräch zum Anlegen und Anhängen freigegeben hat (nicht gespeichert). */
  private readonly folderGrants = new FolderGrants(
    (path) => steersKoda(path, this.settings.kodaFolder, this.steeringNotes(), this.settings.libraryFolder),
    () => { for (const v of this.views()) v.syncAbilities(); },
  );

  /** Die Arbeiten aus `<Koda-Ordner>/Arbeiten/`, sortiert; gepflegt von `refreshArbeiten`. */
  arbeiten: Arbeit[] = [];
  private arbeitParseInvalid = new Map<string, string[]>();
  /** Die zuletzt gelesenen Skills — fuer die synchrone Abfrage „welche Stellung hat dieser Skill“ (`load_skill`,
   *  Projektion). Aktualisiert bei jedem `readSkills()`. */
  private skillsCache: Skill[] = [];
  /** Die zuletzt gelesenen Rollen der gemeinsamen Sammlung und, je gemeinsamem Skill, sein Ort. */
  private rolesCache: Role[] = [];
  private sharedSkillPaths = new Map<string, string>();
  /** Eintraege von `kontext.notizen`, die beim letzten Anwenden auf nichts zeigten. */
  private notizenMissing: string[] = [];
  /** Gruende, aus denen die `base:` der gewaehlten Arbeit nicht geoeffnet wurde (Verweis, Datei, Ansicht) — als Hinweis im Tab. */
  private baseHints: string[] = [];
  /** Die Base, die eine Arbeit geoeffnet hat und uebernommen haben will; die Ansicht (`bases-view.ts`) liest sie und uebernimmt,
   *  sobald Obsidian Zeilen liefert. `null`, wenn keine wartet. */
  pendingBase: BaseRef | null = null;
  /** Der Tab, den eine Arbeit fuer ihre Base geoeffnet hat — nur den schliesst Koda wieder (`openArbeitBase`). */
  private arbeitBaseLeaf: WorkspaceLeaf | null = null;

  /** Name der geltenden Rolle: Wahl im Gespräch, sonst Arbeit, sonst Einstellung. */
  roleName(): string | null {
    if (this.session.role !== undefined) return this.session.role;
    return this.defaultRoleName();
  }

  private defaultRoleName(): string | null {
    const own = this.currentArbeit()?.rolle;   // `null`: die Arbeit sagt ausdrücklich „keine Rolle“
    return own !== undefined ? own : this.settings.role === "" ? null : this.settings.role;
  }

  /** `undefined`, wenn keine Rolle gilt oder die genannte fehlt bzw. abgeschaltet ist. */
  private currentRole(): Role | undefined {
    const name = this.roleName()?.toLowerCase();
    return name === undefined ? undefined : this.rolesCache.find((r) => r.enabled && r.name.toLowerCase() === name);
  }

  setRole(name: string | null): void {
    const { role: _alt, ...rest } = this.session;
    this.session = name === this.defaultRoleName() ? rest : { ...rest, role: name };
    void this.readSkills().then(() => { this.syncAll(); });
  }

  roleNames(): string[] {
    return this.rolesCache.filter((r) => r.enabled).map((r) => r.name);
  }

  currentArbeit(): Arbeit | null {
    const name = this.session.arbeit;
    return name === null ? null : (this.arbeiten.find((a) => a.name === name) ?? null);
  }

  /** Was fuer die naechste Nachricht gilt: Overlay, sonst Arbeit, sonst Einstellung. EINE Stelle fuer alle
   *  Lesestellen von Modus, Tiefe, Budget und Nachbarn (Spec § 3). */
  effectiveContextNow(): EffectiveContext {
    return resolveContext(this.settings, this.currentArbeit(), this.session.overlay);
  }

  /** Der Wert ohne Overlay — gegen ihn entscheidet ein Setter, ob ein Eintrag noetig ist. */
  private contextBase(): EffectiveContext {
    return resolveContext(this.settings, this.currentArbeit(), emptyOverlay());
  }

  /** Der Modus fuer die NAECHSTE Nachricht — kein eigenes Feld mehr, sondern die Antwort auf „was gilt“.
   *  Schreiben legt einen Overlay-Eintrag an (oder nimmt ihn zurueck, wenn der Wert dem Grundwert gleicht).
   *  „Neues Gespraech" aendert ihn nicht, solange keine Arbeit gewaehlt ist (Spec § 3). */
  get contextMode(): ContextMode {
    return this.effectiveContextNow().mode;
  }
  set contextMode(m: ContextMode) {
    this.session = { ...this.session, overlay: withOverlayKontext(this.session.overlay, "modus", m, this.contextBase().mode) };
  }

  /** Ist vault-rags API da (Version und Form geprueft)? Je Aufruf frisch — vault-rag kann zur
   *  Laufzeit an- oder abgeschaltet werden (Muster `readPluginApi`). Ob ein Index geladen
   *  ist, entscheidet diese Frage NICHT: das meldet die Suche selbst als Grund. */
  vaultAvailable(): boolean {
    return readPluginApi(this.app, VAULT_RETRIEVAL_PLUGIN_ID, isVaultRetrievalApi) !== null;
  }

  /** Wuerde `setContextMode` den Modus gerade ablehnen? Eine Frage fuer Befehl, Dropdowns, Start und CLI (dessen Probelauf fragt, ohne umzuschalten). Wartet Vault Retrieval nur auf seine Einstellungen, bleibt der Modus wählbar: Es startet,
   *  sobald die Datei lesbar ist, und bis dahin nennt der Kontext den Grund. */
  needsVaultRag(mode: ContextMode): boolean {
    return mode === "vault" && !this.vaultAvailable() && !pluginWaits(this.app, VAULT_RETRIEVAL_PLUGIN_ID);
  }

  setContextMode(mode: ContextMode): void {
    if (!AVAILABLE_MODES.includes(mode)) return;
    if (this.needsVaultRag(mode)) {
      // Befehl oder veraltetes Dropdown: nicht still ignorieren, sondern sagen, was fehlt.
      new Notice(t("context.vaultNeedsRag"));
      return;
    }
    this.contextMode = mode;
    for (const v of this.views()) v.syncContextMode();
  }

  /** Abgewählte Teile des Arbeitsplatzes. Lebt im Plugin, nicht in der View: `currentContext()`
   *  braucht ihn, die View zeigt ihn nur an (UI-STANDARD §4 — DOM ist Funktion des Zustands).
   *  Nicht persistiert: eine Abwahl gilt für diese Sitzung, `contextKeepChoices` steuert nur,
   *  ob sie das Senden überlebt. */
  contextOff: Set<SelectionKey> = new Set();

  /** Vom Nutzer hinzugefuegte Notizen, in der Reihenfolge des Hinzufuegens (oder aus `kontext.notizen` der
   *  Arbeit aufgeloest). Liegt im Sitzungszustand und wird mit dem Gespraech gespeichert. Wirkt in den Modi Notiz
   *  und Alle Tabs; im Modus Arbeitsplatz stehen die Chips weiter da, tragen dort aber einen Hinweis statt einer
   *  Groesse (der Block schickt Zeiger, keine Inhalte — Spec E1). */
  get contextManual(): string[] {
    return this.session.manual;
  }
  set contextManual(v: string[]) {
    this.session = { ...this.session, manual: v };
  }

  /** Uebernommene Bases-Schnappschuesse — wie `contextManual` im Sitzungszustand, damit sie mit dem Gespraech zurueckkommen. „Auswahl
   *  zuruecksetzen“ und ein neues Gespraech raeumen sie ab. */
  get contextBases(): BaseSnapshot[] {
    return this.session.bases ?? [];
  }
  set contextBases(v: BaseSnapshot[]) {
    this.session = { ...this.session, bases: v };
  }

  /** `auto`: die Ansicht hat selbst uebernommen (Arbeit mit `base:`) — andere Meldung, gleicher Weg. */
  adoptContextBase(snap: BaseSnapshot, auto = false): void {
    this.contextBases = upsertBase(this.contextBases, snap);
    new Notice(auto ? t("bases.adoptedAuto", snap.viewName, String(snap.rows.length)) : t("bases.adopted", String(snap.rows.length), snap.viewName));
    const p = this.pendingBase;
    if (p !== null && p.path === snap.basePath && p.view === snap.viewName) this.pendingBase = null;
    this.syncAll();
  }

  removeContextBase(id: string): void {
    const naechste = removeBase(this.contextBases, id);
    if (naechste === this.contextBases) return;
    this.contextBases = naechste;
    for (const v of this.views()) v.syncContextPanel();
  }

  /** Der Entwurf im Eingabefeld, entprellt aus der View gemeldet. Speist NUR die Vorschau im
   *  Kontext-Tab — gesendet wird mit dem echten Nachrichtentext (`ask(question)`), sonst
   *  haette wer vor Ablauf der Verzoegerung sendet, Treffer zu einem halben Satz im Block
   *  (Etappe-3-Zuschnitt Punkt 2). */
  contextQuery = "";

  setContextQuery(input: string): void {
    // Ein übergebener, noch nicht gesendeter Text geht auch nicht als Vorschau-Suche an den Embedding-Endpunkt.
    const q = this.waitingHandoffs.length > 0 ? "" : input;
    if (q === this.contextQuery) return;
    this.contextQuery = q;
    // Nur der Vault-Modus haengt an der Frage — in allen anderen waere ein Neuzeichnen je
    // Tastendruck reine Arbeit ohne sichtbare Aenderung.
    if (this.contextMode === "vault") for (const v of this.views()) v.syncContextPanel();
  }

  /** vault-rag fragen, falls der Modus es verlangt. Ein Weg fuer Vorschau und Senden. */
  private semanticHits(mode: ContextMode, query: string, snap: WorkspaceSnapshot): Promise<SemanticHits> {
    return fetchSemanticHits(readPluginApi(this.app, VAULT_RETRIEVAL_PLUGIN_ID, isVaultRetrievalApi), {
      mode, query, activePath: snap.active?.path ?? null, k: this.effectiveContextNow().autoK,
      waits: pluginWaits(this.app, VAULT_RETRIEVAL_PLUGIN_ID),
    });
  }

  /** Regler „Nachbarn“: gilt fuer dieses Gespraech, nicht mehr dauerhaft (Spec § 3); der Default steht im Settings-Tab. */
  setContextAutoK(n: number): void {
    const geklemmt = clamp(Math.round(n), CONTEXT_AUTO_K_MIN, CONTEXT_AUTO_K_MAX);
    if (geklemmt === this.effectiveContextNow().autoK) return;
    this.session = { ...this.session, overlay: withOverlayKontext(this.session.overlay, "nachbarn", geklemmt, this.contextBase().autoK) };
    for (const v of this.views()) v.syncContextPanel();
  }

  addContextPaths(paths: readonly string[]): void {
    const naechster = addPaths(this.contextManual, paths);
    if (naechster === this.contextManual) return;
    this.contextManual = naechster;
    for (const v of this.views()) v.syncContextPanel();
  }

  removeContextPath(path: string): void {
    const naechster = removePath(this.contextManual, path);
    if (naechster === this.contextManual) return;
    this.contextManual = naechster;
    for (const v of this.views()) v.syncContextPanel();
  }

  /** „+ Aktive Notiz": Befehl UND Knopf im Kontext-Tab rufen DIESE Methode (Befund 6, Review
   *  2026-09-05: der Knopf baute die Orchestrierung des gleichnamigen Befehls bislang
   *  woertlich nach — ein Zustand, zwei geschriebene Wege, die auseinanderlaufen koennen). */
  addContextActive(): void {
    const aktiv = readWorkspace(this.app, VIEW_TYPE_KODA).active;
    if (aktiv !== null) this.addContextPaths([aktiv.path]);
  }

  /** „+ Notiz…": Fuzzy-Picker, dann in die manuelle Liste — wie `addContextActive` ein Weg
   *  fuer Befehl und Knopf gemeinsam. */
  addContextNote(): void {
    void pickNote(this.app, { strings: { placeholder: t("picker.note.placeholder") } }).then((f) => { if (f !== null) this.addContextPaths([f.path]); });
  }

  /** „+ Ordner": die Markdown-Pfade des Ordners werden SOFORT einzeln eingetragen, nicht
   *  der Ordner gemerkt. Ein gemerkter Ordner aenderte seinen Inhalt zwischen zwei
   *  Nachrichten, ohne dass der Nutzer etwas tut — die Chips zeigten dann etwas anderes
   *  als der Block. Rekursiv, weil ein Ordner mit Unterordnern sonst fast leer wirkt. */
  async addContextFolder(): Promise<void> {
    // Kit `pickFolder` (K12): unscharfe Ordnerauswahl wie `pickNote`, die Wurzel als `/`; der Rest dieser Methode erwartet "" für die Wurzel.
    const picked = await pickFolder(this.app, { includeRoot: true, strings: { lang: getLang() } });
    if (picked === null) return;
    const ordner = picked.path === "/" ? "" : picked.path;
    // `resolveFolderPath` wirft bei "..", und diese Methode ist async — ein Aufrufer, der
    // sie mit `void` verwirft, wuerde einen solchen Wurf sonst stillschweigend schlucken
    // (Befund 5). Deshalb hier fangen und melden, statt es dem Aufrufer zu ueberlassen.
    let norm: string;
    try {
      norm = resolveFolderPath(ordner);
    } catch (err) {
      new Notice(t("picker.folder.invalid", errorMessage(err)));
      return;
    }
    // Ein leeres Feld normalisiert auf "" — das ist der ganze Vault, keine Auswahl, die
    // ohne Rueckfrage durchgehen sollte (Befund 2). Ablehnen und sagen, was passiert waere.
    if (norm === "") { new Notice(t("picker.folder.emptyRoot")); return; }
    const pfade = pathsInFolder(this.app.vault.getMarkdownFiles().map((f) => f.path), norm);
    if (pfade.length === 0) { new Notice(t("picker.folder.empty", ordner)); return; }
    this.addContextPaths(pfade);
  }

  toggleContextItem(source: ContextSource, path: string): void {
    const key = itemKey(source, path);
    if (this.contextOff.has(key)) this.contextOff.delete(key);
    else this.contextOff.add(key);
    for (const v of this.views()) v.syncContextPanel();
  }

  /** Gibt es etwas zurueckzusetzen (abgewaehlt, von Hand hinzugefuegt, Base-Schnappschuss)? */
  private hasContextChoices(): boolean {
    return this.contextOff.size > 0 || this.contextManual.length > 0 || this.contextBases.length > 0;
  }

  /** Sitzungszustand samt Abwahl, wie er in die Marke einer Frage und in den Entwurf geht. */
  private sessionNow(): SessionState {
    return { ...structuredClone(this.session), ...(this.contextOff.size > 0 ? { off: [...this.contextOff].sort() } : {}) };
  }
  private restoreSession(state: SessionState): void {
    const { off, ...session } = state;
    this.session = session;
    this.contextOff = new Set(off ?? []);
  }

  /** Die Auswahl, die „Bearbeiten“ zuletzt mit einer Frage zurückgeholt hat. Steht sie noch unverändert da, gehört sie zu jener Frage und weicht der nächsten. */
  private broughtBack: string | null = null;
  private choices(): string { return JSON.stringify([this.contextManual, this.contextBases, [...this.contextOff].sort()]); }

  resetContextSelection(): void {
    if (!this.hasContextChoices()) return;
    this.broughtBack = null;
    this.contextOff.clear();
    this.contextManual = [];
    if (this.contextBases.length > 0) this.contextBases = [];
    for (const v of this.views()) v.syncContextPanel();
  }

  /** Speist den Kontext-Tab. Liest denselben Snapshot und dieselben Einstellungen wie
   *  `currentContext()` — es gibt keinen zweiten Weg zu dem, was angezeigt wird. */
  async contextViewModel(): Promise<PanelViewModel> {
    const s = this.settings;
    const eff = this.effectiveContextNow();
    const modus = eff.mode === "off" ? "workspace" : eff.mode;
    const snap = readWorkspace(this.app, VIEW_TYPE_KODA);
    const hits = await this.semanticHits(modus, this.contextQuery, snap);
    return buildPanelViewModel(modus, snap, this.contextOff, {
      lang: this.promptLang(),
      selectionMax: s.contextSelectionChars,
      tabsMax: s.contextTabsMax,
      frontmatterMax: s.contextFrontmatterChars,
      windowTokens: this.contextWindow().tokens,
      budget: eff.budget,
      linkDepth: eff.depth,
      autoK: eff.autoK,
      hits,
      query: this.contextQuery,
      manual: this.contextManual,
      links: linkPort(this.app),
      content: contentPort(this.app),
      bases: this.contextBases,
    });
  }

  /** Regler „Tiefe“: wie `setContextAutoK` ein Wert fuer dieses Gespraech. */
  setContextLinkDepth(n: number): void {
    const geklemmt = clamp(Math.round(n), CONTEXT_LINK_DEPTH_MIN, CONTEXT_LINK_DEPTH_MAX);
    if (geklemmt === this.effectiveContextNow().depth) return;
    this.session = { ...this.session, overlay: withOverlayKontext(this.session.overlay, "tiefe", geklemmt, this.contextBase().depth) };
    for (const v of this.views()) v.syncContextPanel();
  }

  /** Auf/Zu-Zustand der Abschnitte, persistiert in `data.json`. */
  sectionStorage(): CollapsibleStorage {
    return {
      getCollapsed: (key) => this.settings.contextSections[key],
      setCollapsed: (key, collapsed) => {
        this.settings.contextSections = { ...this.settings.contextSections, [key]: collapsed };
        void this.saveSettings();
      },
    };
  }

  /** Der Kontext, der mit der naechsten Nachricht geht — `ask()` ruft DIESE Methode, der
   *  GUI-Smoke misst sie: es gibt keinen zweiten Weg, auf dem der Block entsteht.
   *
   *  Asynchron seit Etappe 2b: die Volltext-Modi lesen Notizen. Ein Inhalts-Cache im
   *  Plugin waere synchron geblieben und haette eine zweite Wahrheit neben der Datei
   *  eingefuehrt — `ask()` ist ohnehin async und wartet hier an Ort und Stelle.
   *
   *  `query` ist die Frage, die gerade gesendet wird; der Vault-Modus sucht mit ihr, nicht
   *  mit dem Entwurf. */
  async currentContext(query?: string): Promise<ContextAttachment | null> {
    const s = this.settings;
    const eff = this.effectiveContextNow();
    const snap = readWorkspace(this.app, VIEW_TYPE_KODA);
    switch (eff.mode) {
      case "off":
        return null;
      case "workspace":
        return withBaseTables(
          renderWorkspaceContext(applySelection(snap, this.contextOff), {
            lang: this.promptLang(),
            selectionMax: s.contextSelectionChars,
            tabsMax: s.contextTabsMax,
            frontmatterMax: s.contextFrontmatterChars,
          }),
          renderTables(this.contextBases, eff.budget, this.promptLang()),
        );
      case "note":
      case "tabs":
      case "vault":
        return await buildFullContext({
          mode: eff.mode,
          snap,
          links: linkPort(this.app),
          content: contentPort(this.app),
          manual: this.contextManual,
          off: this.contextOff,
          linkDepth: eff.depth,
          budget: eff.budget,
          lang: this.promptLang(),
          bases: this.contextBases,
          // `query` fehlt nur beim GUI-Smoke und bei gui:ask ohne Frage — dann gilt der Entwurf.
          hits: await this.semanticHits(eff.mode, query ?? this.contextQuery, snap),
        });
    }
  }

  /** Sidebar oeffnen, Modus mindestens Arbeitsplatz, Eingabefeld fokussieren — der Weg aus
   *  dem Editor-Kontextmenue und der Befehlspalette. */
  async askWithSelection(): Promise<void> {
    if (this.contextMode === "off") this.setContextMode("workspace");
    // activateView statt nur runInView: eine eingeklappte Seitenleiste hat eine View und
    // wuerde sonst nicht aufgeklappt — dieselbe Lehre wie 0.10.1 (Aktion ohne sichtbare Wirkung).
    await this.activateView();
    await this.runInView((v) => { v.focusInput(); return Promise.resolve(); });
  }

  // ── Arbeiten und Faehigkeiten (Spec Faehigkeiten und Arbeiten, Plan 1) ─────────────────────────────

  private isArbeitFile(path: string): boolean {
    return isArbeitPath(path, this.settings.kodaFolder);
  }

  /** Dateien unter `Arbeiten/` oder `Skills/` haben sich geaendert: die Arbeiten neu lesen bzw. den Skill-Cache
   *  auffrischen (das „/“-Menue und `load_skill` fragen synchron). Beim Umbenennen zaehlen beide Pfade. */
  private onKodaFolderChanges(changes: readonly FolderChange[]): void {
    const paths = changes.flatMap((c) => (c.oldPath === undefined ? [c.path] : [c.path, c.oldPath]));
    if (paths.some((p) => this.isArbeitFile(p))) this.refreshArbeiten();
    const skills = `${this.settings.kodaFolder}/${SKILLS_SUBFOLDER}`;
    if (paths.some((p) => isInFolder(p, skills, { ignoreCase: true }))) void this.readSkills().then(() => { this.syncAll(); });
  }

  /** Zeichnet alles neu, was vom Sitzungszustand abhaengt: Modus-Dropdown, Kontext-Tab, Tab Faehigkeiten. */
  private syncAll(): void {
    for (const v of this.views()) { v.syncContextMode(); v.syncContextPanel(); v.syncAbilities(); }
  }

  /** Die Arbeiten neu lesen (Start, Aenderung einer Arbeits-Notiz). Die gewaehlte Arbeit wirkt danach mit dem
   *  neuen Inhalt ab der naechsten Frage; ihre Notizen-Liste wird erst beim erneuten Waehlen neu aufgeloest. */
  refreshArbeiten(): void {
    const { arbeiten } = readArbeiten(this.app, this.settings.kodaFolder);
    this.arbeiten = arbeiten.map((a) => a.arbeit);
    this.arbeitParseInvalid = new Map(arbeiten.map((a) => [a.arbeit.name, a.invalid]));
    this.syncAll();
  }

  /** Waehlt eine Arbeit (oder `null` = keine): das Overlay wird geleert, die Arbeit frisch angewendet, ihre
   *  `kontext.notizen` jetzt zu Einzelpfaden aufgeloest (Spec § 4). Eine fehlende Arbeit bleibt gewaehlt und
   *  meldet sich im Tab als „nicht gefunden“, statt still zu verschwinden. */
  chooseArbeit(name: string | null): void {
    const a = name === null ? null : (this.arbeiten.find((x) => x.name === name) ?? null);
    // Ordner (`/` am Ende) werden JETZT zu Einzelpfaden, ein Eintrag ohne Ziel landet in `missing` und im Tab (Spec § 4).
    // Die Aufloesung kommt aus code-kit `folder-scope`: das Bibliotheks-Gate hat eine Fassung im Plugin abgelehnt.
    const exp = a === null ? { paths: [] as string[], missing: [] as string[] } : expandPathEntries(a.kontext.notizen ?? [], this.app.vault.getMarkdownFiles().map((f) => f.path));
    this.notizenMissing = exp.missing;
    this.baseHints = [];
    this.pendingBase = null;
    this.contextOff.clear();
    this.session = { arbeit: name, overlay: emptyOverlay(), manual: exp.paths };
    this.syncAll();
    if (a !== null && a.base !== null) void this.openArbeitBase(a);
  }

  /** `base:` einer Arbeit (Plan 2): die Ansicht muss in der .base schon vom Typ „Koda-Kontext“ sein — Koda schreibt nie in eine .base
   *  des Nutzers. Stimmt alles, wird die Base geoeffnet und die Ansicht uebernimmt, sobald Obsidian Zeilen liefert (`pendingBase`);
   *  sonst steht der Grund als Hinweis im Tab und nichts wird geoeffnet. */
  private async openArbeitBase(a: Arbeit): Promise<void> {
    const gewaehlt = (): boolean => this.session.arbeit === a.name;
    const melde = (hint: string): void => { if (gewaehlt()) { this.baseHints = [hint]; this.syncAll(); } };
    const ref = parseBaseRef(a.base ?? "");
    if (ref === null) { melde(t("abilities.hint.baseInvalid")); return; }
    const file = this.app.vault.getFileByPath(ref.path);
    if (file === null) { melde(t("abilities.hint.baseNoFile", ref.path)); return; }
    let yaml: unknown = null;
    try { yaml = parseYaml(await this.app.vault.cachedRead(file)); } catch { yaml = null; }
    if (!gewaehlt()) return;
    const check = checkBaseView(yaml, ref.view);
    if (check === "missing") { melde(t("abilities.hint.baseViewMissing", ref.view, ref.path)); return; }
    if (check === "wrong-type") { melde(t("abilities.hint.baseWrongType", ref.view)); return; }
    this.pendingBase = ref;
    this.syncAll();
    // Den Tab, den Koda selbst beim letzten Mal geoeffnet hat, schliessen und frisch oeffnen: nur eine NEUE Ansicht bekommt von Obsidian
    // ein `onDataUpdated` (ein schon offener Tab schickt keins, die Uebernahme bliebe aus). Ein Tab, den der Nutzer selbst geoeffnet hat,
    // wird nie angefasst — dann entsteht ein zweiter.
    const bases = (): WorkspaceLeaf[] => this.app.workspace.getLeavesOfType("bases");
    if (this.arbeitBaseLeaf !== null) {
      if (bases().includes(this.arbeitBaseLeaf)) this.arbeitBaseLeaf.detach();
      this.arbeitBaseLeaf = null;
    }
    const davor = new Set(bases());
    await openLinked(this.app, ref.path, { where: "tab", subpath: `#${ref.view}` });
    this.arbeitBaseLeaf = bases().find((l) => !davor.has(l)) ?? null;
  }

  /** Eine Skill-Stellung fuer dieses Gespraech. Der Grundwert (ohne Overlay) kommt aus Arbeit und Frontmatter;
   *  steht der Schalter wieder darauf, verschwindet der Overlay-Eintrag. */
  async setSkillMode(name: string, mode: SkillMode): Promise<void> {
    const { skills } = await this.readSkills();
    const skill = skills.find((x) => x.name.toLowerCase() === name.toLowerCase());
    if (skill === undefined) return;
    this.session = { ...this.session, overlay: withOverlaySkill(this.session.overlay, skill.name, mode, baseSkillMode(skill, this.currentArbeit())) };
    this.syncAll();
  }

  /** Der Stand vor dem letzten Schalter „alle“ und der danach: zurücknehmen geht, solange seither nichts anderes geschaltet wurde. */
  private bulkUndo: { before: Overlay; after: Overlay } | null = null;

  /** Alle Skills, Werkzeuge oder Plugins (oder alles) dieses Gesprächs auf denselben Wert. */
  async setAll(group: BulkGroup, value: SkillMode | OnOff): Promise<void> {
    const { skills } = await this.readSkills();
    const current = this.session.overlay;
    const next = withOverlayBulk(current, group, value, {
      skills, ownTools: this.ownToolNames(), providers: this.providerTools().map((p) => p.id),
      arbeit: this.currentArbeit(), settingsDisabled: this.settings.toolsDisabled,
    });
    // Mehrere Klicks hintereinander gehen gemeinsam zurück: auf den Stand vor dem ersten.
    this.bulkUndo = { before: this.bulkUndo?.after === current ? this.bulkUndo.before : current, after: next };
    this.session = { ...this.session, overlay: next };
    this.syncAll();
  }

  revokeFolder(folder: string): void {
    this.folderGrants.revoke(folder);
  }

  undoAll(): void {
    if (this.bulkUndo === null || this.bulkUndo.after !== this.session.overlay) return;
    this.session = { ...this.session, overlay: this.bulkUndo.before };
    this.bulkUndo = null;
    this.syncAll();
  }

  /** Kodas eigene Werkzeuge, die der Tab „Fähigkeiten“ zeigt. */
  private ownToolNames(): string[] {
    return toolRows(this.settings, { read: this.imageMode() !== "none", generate: readImageGenApi(this.app) !== null })
      .filter((r) => !r.unavailable).map((r) => r.name);
  }

  setToolOn(name: string, on: boolean): void {
    const base: OnOff = this.currentArbeit()?.werkzeuge[name] ?? (this.settings.toolsDisabled.includes(name) ? "aus" : "an");
    this.session = { ...this.session, overlay: withOverlayTool(this.session.overlay, name, on ? "an" : "aus", base) };
    this.syncAll();
  }

  /** Anbieter-Schalter: „an“ heisst „wie in den Einstellungen“ (Spec § 3), der Grundwert ohne Overlay ist deshalb
   *  der der Arbeit oder „an“. */
  setProviderOn(id: string, on: boolean): void {
    const base: OnOff = this.currentArbeit()?.anbieter[id] ?? "an";
    this.session = { ...this.session, overlay: withOverlayProvider(this.session.overlay, id, on ? "an" : "aus", base) };
    this.syncAll();
  }

  /** Grundeinstellung eines Skills: schreibt ins Frontmatter der Skill-Datei (Spec § 6). Eine Handlung des Nutzers im
   *  Settings-Tab, kein Modell-Werkzeug — die Bestaetigungspflicht von `write_skill` gilt dafuer nicht. `editFrontmatter`
   *  (Kit) laesst den uebrigen Frontmatter und den Body unberuehrt. */
  async setSkillDefault(name: string, mode: SkillMode): Promise<void> {
    const dir = joinVaultPath(this.settings.kodaFolder, SKILLS_SUBFOLDER);
    const file = this.app.vault.getMarkdownFiles().find((f) =>
      isInFolder(f.path, dir, { recursive: false, ignoreCase: true })
      && noteName(f.path).toLowerCase() === name.toLowerCase())
      ?? this.app.vault.getFileByPath(this.sharedSkillPaths.get(name.toLowerCase()) ?? "");
    if (file === undefined || file === null) return;
    await editFrontmatter(this.app, file, (fm) => {
      delete fm["enabled"];
      delete fm["pinned"];
      Object.assign(fm, skillModeFrontmatter(mode));
    });
    this.syncAll();
  }

  resetOverlay(): void {
    const { role: _role, ...rest } = this.session;
    this.session = { ...rest, overlay: emptyOverlay() };
    void this.readSkills().then(() => { this.syncAll(); });
  }

  /** Was der Tab als Hinweis nennt: ungueltige und unbekannte Eintraege der Arbeit, Notizen ohne Ziel — die Arbeit
   *  gilt trotzdem (CORE-DATA-01: nicht still verwerfen). */
  async arbeitHints(): Promise<string[]> {
    const role = this.roleName();
    const roleHints = role !== null && this.currentRole() === undefined ? [t("abilities.hint.roleMissing", role, this.settings.libraryFolder)] : [];
    const name = this.session.arbeit;
    if (name === null) return roleHints;
    const a = this.currentArbeit();
    if (a === null) return [...roleHints, t("abilities.hint.notFound", name)];
    const { skills } = await this.readSkills();
    const offers = readOffersWithTaskNotes(this.app, this.promptLang(), TASKNOTES_OPTIONS);
    const unknown = unknownEntries(a, { skills: skills.map((x) => x.name), ownTools: [...HOST_TOOL_NAMES], providers: offers.map((o) => o.id) });
    return [
      ...roleHints,
      ...(this.arbeitParseInvalid.get(a.name) ?? []).map((e) => t("abilities.hint.invalid", e)),
      ...unknown.map((e) => t("abilities.hint.unknown", e)),
      ...this.notizenMissing.map((e) => t("abilities.hint.missingNote", e)),
      ...this.baseHints,
      // Solange die Base auf ihre Zeilen wartet (oder die Ansicht nicht die genannte ist), sagt der Tab, was der Nutzer tun kann.
      ...(this.pendingBase === null ? [] : [t("abilities.hint.basePending", this.pendingBase.view)]),
    ];
  }

  /** Fremde Werkzeuge je Anbieter, wie sie wirklich montiert sind (Kollisionen mit Kodas eigenen Namen fallen
   *  heraus — ein „Anbieter aus“ darf kein eigenes Werkzeug mit abschalten). Dieselbe Gruppierung wie der Settings-Tab. */
  providerTools(offers: ProviderOffer[] = readOffersWithTaskNotes(this.app, this.promptLang(), TASKNOTES_OPTIONS)): ProviderTools[] {
    return providerToolGroups({ toolsDisabled: [], toolDescriptions: {} }, offers, HOST_TOOL_NAMES)
      .groups.map((g) => ({ id: g.id, tools: g.rows.map((r) => r.name) }));
  }

  /** Speist den Tab „Fähigkeiten“: dieselben Quellen, die `ask()` liest — es gibt keinen zweiten Weg zu dem, was gilt. */
  async abilitiesViewModel(): Promise<AbilitiesVM> {
    const { skills, failed } = await this.readSkills();
    const offers = readOffersWithTaskNotes(this.app, this.promptLang(), TASKNOTES_OPTIONS);
    const eigene = this.ownToolNames();
    return abilitiesViewModel({
      canUndo: this.bulkUndo !== null && this.bulkUndo.after === this.session.overlay,
      grantedFolders: this.folderGrants.list(),
      skills, failed, arbeiten: this.arbeiten.map((a) => a.name), selected: this.session.arbeit, arbeit: this.currentArbeit(),
      hints: await this.arbeitHints(), overlay: this.session.overlay, settingsDisabled: this.settings.toolsDisabled,
      ownTools: eigene, providers: this.providerTools(offers), budgetChars: this.settings.skillBudgetChars,
      roles: this.roleNames(), role: this.roleName(), roleChanged: this.session.role !== undefined,
    });
  }

  /** Die Namen der zuletzt gelesenen Skills — synchron, fuer das „/“-Menue. Die Liste wird bei jedem `readSkills()` frisch
   *  (beim Oeffnen des Tabs, bei jeder Frage, im Settings-Tab); ein vor dem ersten Lesen geoeffnetes Menue stuende leer. */
  skillNames(): string[] {
    return this.skillsCache.map((s) => s.name);
  }

  private async saveInput(arbeit: Arbeit | null): Promise<SaveInput> {
    const { skills } = await this.readSkills();
    return {
      skills, arbeit, overlay: this.session.overlay,
      settings: this.settings, ownTools: [...HOST_TOOL_NAMES], providers: this.providerTools(), manual: this.session.manual,
      ...(this.session.role === undefined ? {} : { rolle: this.session.role }),
    };
  }

  private findArbeitFile(name: string) {
    return this.app.vault.getMarkdownFiles().find((f) => this.isArbeitFile(f.path) && arbeitName(f.path, this.settings.kodaFolder) === name) ?? null;
  }

  /** Nach dem Schreiben gilt der Stand sofort, nicht erst wenn der metadataCache nachzieht. */
  private adoptArbeit(name: string, fm: Record<string, unknown>): void {
    const parsed = parseArbeit(name, fm);
    if (parsed === null) return;
    this.arbeiten = [...this.arbeiten.filter((a) => a.name !== name), parsed.arbeit].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    this.arbeitParseInvalid.set(name, parsed.invalid);
  }

  /** „Speichern“: der effektive Stand als Abweichung in die gewaehlte Arbeit (Spec § 5). Das ist eine Handlung
   *  des Nutzers und fragt nicht nach; der Text unter dem Frontmatter bleibt unberuehrt. */
  async saveArbeit(): Promise<boolean> {
    const a = this.currentArbeit();
    const file = a === null ? null : this.findArbeitFile(a.name);
    if (a === null || file === null) return false;
    const fm = arbeitFrontmatter(await this.saveInput(a));
    await writeArbeitFrontmatter(this.app, file, fm);
    this.adoptArbeit(a.name, fm);
    const { role: _role, ...rest } = this.session;
    this.session = { ...rest, overlay: emptyOverlay() };
    this.syncAll();
    return true;
  }

  /** „Als neue Arbeit …“: legt `<Koda-Ordner>/Arbeiten/<name>.md` an. `false`, wenn der Name nicht taugt oder
   *  die Datei schon existiert (Gross/klein egal) — eine bestehende Arbeit wird nie ueberschrieben. */
  async saveArbeitAs(rawName: string): Promise<boolean> {
    const name = rawName.trim().replace(/\.md$/i, "");
    if (!arbeitNameValid(name) || this.arbeitExists(name)) return false;
    // Kit `createNote` mit `ifExists: "reject"` (obsidian-kit 0.114.0, K3): legt den Ordner an, reserviert den Pfad gegen ein gleichzeitiges Anlegen und
    // überschreibt nie; ein belegter Name kommt als `exists` zurück, auch wenn ihn ein anderer Schreiber zwischen Prüfung und Anlegen nimmt.
    const r = await createNote(this.app, { folder: arbeitenDir(this.settings.kodaFolder), name, content: "", caller: this.manifest.id, ifExists: "reject" });
    if (!r.ok) return false;
    const file = r.file;
    const fm = arbeitFrontmatter(await this.saveInput(this.currentArbeit()));
    await writeArbeitFrontmatter(this.app, file, fm);
    this.adoptArbeit(name, fm);
    const { role: _role, ...rest } = this.session;
    this.session = { ...rest, arbeit: name, overlay: emptyOverlay() };
    this.syncAll();
    return true;
  }

  /** Gibt es die Arbeit `name` schon (Groß/klein egal)? Für die Prüfung im Namensdialog. */
  arbeitExists(name: string): boolean {
    const path = `${arbeitenDir(this.settings.kodaFolder)}/${name}.md`.toLowerCase();
    return this.app.vault.getMarkdownFiles().some((f) => f.path.toLowerCase() === path);
  }

  /** Regeln der Projektion (Skill-Hinweis statt zweitem Skill-Text); aus, wenn der Schalter es sagt. */
  projectionRules(): ReturnType<typeof skillTextRule>[] {
    if (!this.settings.skillHintInHistory) return [];
    return [skillTextRule(skillModeLookup(this.skillsCache, this.currentArbeit(), this.session.overlay))];
  }

  private abort: AbortController | null = null;
  private labMismatchWarned = false;
  private readonly transport = xhrSseTransport;
  /** Zustand der Anthropic-Transporte (Denkbloecke je Werkzeug-Aufruf, Modell-Liste): lebt mit dem Plugin, nicht mit
   *  dem Chat-Client je Lauf — die zweite Runde eines Werkzeug-Aufrufs braucht den Denkblock der ersten. Stream und
   *  Rueckfall ueber `requestUrl` teilen ihn. */
  private readonly anthropicState = createAnthropicState();
  private readonly anthropic: AnthropicTransports = {
    primary: createAnthropicChatTransport({ http: xhrSseTransport, state: this.anthropicState }),
    fallback: createAnthropicChatTransport({ http: requestUrlTransport, state: this.anthropicState }),
  };

  /** Der Manager ist Opt-in: nur mit dem Schalter gelten er und die Wahl an ihm. */
  private endpointSource(): { manager: ReturnType<typeof findEndpointManager>; choice: KodaSettings["choice"] } {
    return this.settings.useEndpointManager ? { manager: findEndpointManager(this.app), choice: this.settings.choice } : { manager: null, choice: {} };
  }

  /** Loest "erster erreichbarer Endpunkt" auf und merkt sich das Ergebnis fuer die Sitzung.
   *  Liest `this.settings` bei jedem Durchlauf frisch — eine im Editor geaenderte Liste
   *  wirkt dadurch ohne Neustart, sobald `saveSettings()` den Zwischenstand verwirft. */
  private readonly resolver = createKodaResolver(
    // Die Liste liegt mit Schlüssel-IDs in den Settings; `apiKey` steht nur im Speicher
    // (Schlüsselbund). Ein noch vorhandener Klartext-Schlüssel wandert hier beim ersten
    // Auflösen in den Schlüsselbund, auch wenn der Settings-Tab nie geöffnet wird.
    () => prepareLocalEndpoints({
      app: this.app,
      pluginId: this.manifest.id,
      list: this.settings.endpoints,
      persist: (list) => {
        this.settings.endpoints = list;
        return this.saveSettings();
      },
    }),
    async (ep) => (await this.probe(ep)).reachable,
    // Der gemerkte Endpunkt hat sich geändert: die Modellzeile samt Denk-Knopf liest sein Modell. Sie abonniert die Verbindung selbst (Kit 0.87.0, `subscribe`), also melden statt jede Ansicht anzustoßen.
    (result) => { this.modelBarLlm.notify(); this.endpointFound(result); },
    () => this.endpointSource(),
  );

  /** Die Verbindung der Modellzeile (Kit `buildModelBar`, Welle 27): ein Adapter über Resolver und Einstellungen (`core/llm/model-bar-llm.ts`). Eine Wahl schreibt in dieselbe
   *  Stelle wie der Einstellungs-Tab (Zeile des gesendeten Endpunkts, mit Manager `choice.model`), `saveSettings()` verwirft danach den Zwischenstand des Resolvers. */
  private readonly modelBarLlm: ModelBarLlm = createModelBarLlm({
    resolver: this.resolver,
    settings: {
      getEndpoints: () => this.settings.endpoints,
      getChoice: () => this.settings.choice,
      update: async (patch) => {
        if (patch.endpoints !== undefined) this.settings.endpoints = patch.endpoints;
        if (patch.choice !== undefined) this.settings.choice = patch.choice;
        await this.saveSettings();
      },
    },
    listModels: async (ep) => { const r = await this.probeModels(ep); return { models: r.models, reachable: r.status.reachable }; },
    manager: () => this.endpointSource().manager,
  });

  /** Für die Ansicht: die Verbindung der Modellzeile. */
  modelBar(): ModelBarLlm { return this.modelBarLlm; }

  /** Für die Ansicht: der Zustand der Denk-Steuerung in der Modellzeile (`core/chat/thinking-binding.ts`). Ein Klick schreibt `suppressThinking` und `thinkingLevel`, `saveSettings()` zeichnet die Zeile neu;
   *  der Einstellungs-Tab schaltet denselben Wert und läuft über denselben Weg. */
  thinkingBinding(): ThinkingBinding {
    return createThinkingBinding({
      model: () => this.sentModel(),
      family: () => this.resolver.peekFamily(),
      backend: () => this.sentBackend(),
      suppress: () => this.thinkingForModel(this.sentModel()).suppressThinking,
      level: () => this.thinkingForModel(this.sentModel()).thinkingLevel,
      // `saveSettings()` verwirft den Zwischenstand des Resolvers (Modell der ersten Zeile, Backend unbekannt): wieder auflösen, sonst liest der Knopf bis zur nächsten Frage das falsche Modell (Muster `setModel` in `model-bar-llm.ts`).
      setThinking: async (patch) => {
        const model = this.sentModel();
        const next = chooseThinking(this.settings, this.settings.thinkingByModel, model, profileThinking(this.modelProfile(model), "agent"), patch);
        this.settings.suppressThinking = next.general.suppressThinking;
        this.settings.thinkingLevel = next.general.thinkingLevel;
        this.settings.thinkingByModel = next.byModel;
        await this.saveSettings();
        await this.resolver.resolve();
      },
    });
  }

  /** Die Namen, unter denen ein Profil zum Modell stehen kann: erst der gewählte (Alias), dann der gesendete, wie die Kit-Verbindung fragt. */
  profileModelNames(model: string = this.sentModel()): string[] {
    const chosen = model === this.sentModel() ? this.resolver.peekSelected(this.settings.endpoints) : "";
    return [...new Set([chosen, model])].filter(Boolean);
  }

  /** Das Profil des Modells beim LLM Endpoint Manager, frisch gelesen. */
  modelProfile(model: string = this.sentModel()): ModelProfile | undefined {
    return managerProfile(this.endpointSource().manager, ...this.profileModelNames(model));
  }

  /** Denken für dieses Modell: die Wahl für das Modell vor seinem Profil vor den allgemeinen Werten. */
  private thinkingForModel(model: string): ThinkingChoice {
    return effectiveThinking(this.settings, this.settings.thinkingByModel[model], profileThinking(this.modelProfile(model), "agent"));
  }

  /** Was der Server je Endpunkt und Modell geladen hat (Probe und Namens-Suffix), sobald bekannt. Nur im Speicher. */
  private measuredWindow = new Map<string, number>();

  private windowKey(model: string): string {
    return `${this.resolver.peekEndpointId() ?? ""}|${model}`;
  }

  /** Das Kontextfenster, mit dem Koda rechnet: Profil des Modells, sonst die Einstellung, nie mehr als gemessen. `from` nennt die Quelle. */
  contextWindow(model: string = this.sentModel()): { tokens: number; from: ContextWindowSource } {
    return contextWindowFor(this.modelProfile(model), this.settings.contextWindowTokens, this.measuredWindow.get(this.windowKey(model)));
  }

  /** Die Zeile mit `apiKey` aus dem Schlüsselbund. Die Listen-Zeilen der Settings tragen nur
   *  die Schlüssel-ID; ohne diesen Schritt ginge die Probe ohne Authorization-Header raus. */
  private hydrated(ep: EndpointConfig): EndpointConfig {
    return hydrateLocalEndpoints(this.app, this.manifest.id, [ep])[0] ?? ep;
  }

  /** Erreichbarkeits-Probe einer Endpunkt-Zeile (Settings-Testknopf). Liegt am Plugin,
   *  weil der Failover sie spaeter ebenfalls braucht. */
  probe(ep: EndpointConfig): Promise<EndpointStatus> {
    return this.probeModels(ep).then((r) => r.status);
  }

  /** Erreichbarkeit UND Modell-Liste aus einem Aufruf (Settings-Modellauswahl). */
  probeModels(ep: EndpointConfig): Promise<{ status: EndpointStatus; models: string[] }> {
    return probeModelList(this.hydrated(ep), { timeoutMs: PROBE_TIMEOUT_MS, timers: realClock });
  }

  /** Wann Endpunkt|Modell zuletzt gefragt wurde. Die Runden einer Agenten-Schleife fragen nicht jede neu, ein neu geladenes Modell
   *  wird trotzdem bald wieder gemessen. Der Eintrag wird VOR der Probe gesetzt: zwei Runden kurz hintereinander duerfen nicht beide fragen. */
  private contextChecked = new Map<string, number>();
  /** Endpunkt|Modell|Fenster, zu denen der Hinweis schon stand: einmal je Sitzung und Messwert. */
  private contextTold = new Set<string>();

  /** Merkt, was der Server für das Modell geladen hat, und sagt es einmal, wenn das unter Profil oder Einstellung liegt.
   *  Quellen: das Suffix `-ctxNNNk` im gesendeten oder vom Server gemeldeten Modellnamen und die Probe des Endpunkts.
   *  Der kleinere Wert gilt von selbst als Obergrenze (`contextWindow`); gespeicherte Werte ändern sich nicht (Entscheidung Johannes 2026-12-30).
   *  Wirft nie: ein Hinweis darf den Chat nicht mitreißen. */
  async checkContextWindow(ep: EndpointConfig, sentModel: string, reportedModel?: string, provider?: "anthropic"): Promise<void> {
    const key = `${ep.url}|${reportedModel ?? sentModel}`;
    if (this.closed || Date.now() - (this.contextChecked.get(key) ?? -CONTEXT_RECHECK_MS) < CONTEXT_RECHECK_MS) return;
    this.contextChecked.set(key, Date.now());
    const windowKey = this.windowKey(sentModel);
    try {
      const probed = await this.probeContext(ep, sentModel, provider).catch(() => null);
      if (this.closed) return;
      const found = [contextHintFromModelName(reportedModel), contextHintFromModelName(sentModel), probed].filter((n): n is number => typeof n === "number" && n > 0);
      if (found.length === 0) return;
      const measured = Math.min(...found);
      const wanted = contextWindowFor(this.modelProfile(sentModel), this.settings.contextWindowTokens).tokens;
      this.measuredWindow.set(windowKey, measured);
      if (measured >= wanted || this.contextTold.has(`${key}|${measured}`)) return;
      this.contextTold.add(`${key}|${measured}`);
      const notice = new Notice(t("context.capped", reportedModel ?? sentModel, String(measured), String(wanted)), 15000);
      this.register(() => { notice.hide(); });
    } catch (e) {
      console.warn("Koda: Kontextfenster-Pruefung fehlgeschlagen", e);
    }
  }

  /** Kontextfenster laut Endpunkt (LM Studio/Ollama), sonst null. Nutzt das Modell, das fuer
   *  diese Zeile effektiv gilt. */
  probeContext(ep: EndpointConfig, model: string = rowModel(ep), provider?: "anthropic"): Promise<number | null> {
    return this.probeContextInfo(ep, model, provider).then(effectiveContext);
  }
  /** Beide Laengen (geladen, hoechstens) — die Endpunkt-Liste zeigt beide unter der Zeile. */
  probeContextInfo(ep: EndpointConfig, model: string = rowModel(ep), provider?: "anthropic"): Promise<ModelContext | null> {
    return probeModelContextInfo(this.hydrated(ep), model, requestUrlProbe, realClock, undefined, provider);
  }
  private settingTab: KodaSettingsTab | null = null;
  private store!: SessionStore;
  /** Der Verlauf vergangener Chats (Kit `chat-archive`); Getter-Verdrahtung, damit eine geänderte Einstellung ohne Neuaufbau wirkt. Je Sprache neu gebaut (die Meldungen des Speichers). */
  private archiveStore: ChatArchive | null = null;
  private archiveLang = "";
  private convo!: ConvoArchive;

  /** Klartext-Schlüssel der lokalen Liste wandern vor jeder Prüfung in den Schlüsselbund (Kit `migrateRawEndpointKeys`), auch wenn der Endpoint-Manager liefert und die
   *  Liste nie aufgelöst wird. Auf den Rohzeilen: eine ungültige Zeile geht unverändert zurück nach data.json. */
  private async moveStoredKeys(stored: unknown): Promise<unknown> {
    if (!isRecord(stored) || !Array.isArray(stored.endpoints)) return stored;
    let saving: Promise<void> = Promise.resolve();
    const moved = migrateRawEndpointKeys({
      app: this.app,
      pluginId: this.manifest.id,
      rows: stored.endpoints,
      persist: (rows) => (saving = this.saveData({ ...stored, endpoints: rows })),
    });
    await saving.catch(() => undefined); // gemeldet hat es das Kit schon
    return moved.changed ? { ...stored, endpoints: moved.rows } : stored;
  }

  /** data.json kam von außen (Sync): derselbe Prüfweg wie beim Start; abhängige Zustände und der Einstellungs-Tab ziehen nach. */
  async reloadSettings(data: Record<string, unknown>): Promise<void> {
    const loaded = loadKodaSettings(await this.moveStoredKeys(data));
    Object.assign(this.settings, loaded.settings);
    this.applyLanguage();
    this.forgetEndpoint();
    for (const v of this.views()) v.syncModelBar({ models: true });
    this.settingTab?.update();
  }

  async onload(): Promise<void> {
    const loaded = loadKodaSettings(await this.moveStoredKeys(await this.loadData()));
    this.settings = loaded.settings;
    // Das globale Modell-Feld ist weg: sein Wert ist einmal in die Zeilen gewandert, der
    // Schlüssel fliegt beim Speichern aus data.json (sonst liefe die Migration bei jedem Start).
    // Mit verworfenen Endpunkt-Zeilen nicht von sich aus speichern: sie bleiben so in data.json, bis der Nutzer selbst etwas aendert.
    if (loaded.changed && loaded.dropped.length === 0) await this.saveData(this.settings);
    // Deaktivieren oder Aktualisieren des Plugins: ein laufender Lauf endet, sonst fragte und schriebe die alte Instanz weiter.
    this.register(() => { this.closed = true; this.stopRun(); });
    // Der Manager kann jederzeit installiert, an- oder ausgeschaltet oder umkonfiguriert werden: dann neu aufloesen.
    this.register(onEndpointManagerChanged(this.app, () => {
      this.forgetEndpoint();
      for (const v of this.views()) v.syncModelBar();
    }));
    // Ein gespeicherter Default aus einer spaeteren Etappe ist hier noch nicht angeboten — dann faellt der Start
    // auf Arbeitsplatz zurueck, statt den Chat in einem Modus zu starten, den er gar nicht anbietet.
    if (!AVAILABLE_MODES.includes(this.contextMode)) this.contextMode = "workspace";
    // Erst wenn alle Plugins geladen sind, ist die Frage „gibt es vault-rag?" beantwortbar.
    // Ein gespeicherter Default „vault" ohne vault-rag faellt dann auf Arbeitsplatz zurueck,
    // und die Dropdowns bekommen ihre Sperre (sie wurden womoeglich vor vault-rag gebaut).
    this.app.workspace.onLayoutReady(() => {
      if (this.needsVaultRag(this.contextMode)) this.contextMode = "workspace";
      // Erst jetzt steht der metadataCache: die Arbeiten lesen und mit ihnen das Gespraech wiederherstellen.
      this.refreshArbeiten();
      void this.readSkills();
    });
    // Kit `watchFolder`: Loeschen, Umbenennen und der fertige metadataCache unter dem Koda-Ordner, gebuendelt. `root`: ein leerer Koda-Ordner
    // heisst Vault-Wurzel, dort liegen dann `Arbeiten/` und `Skills/`. Was betroffen ist, entscheidet `onKodaFolderChanges`.
    watchFolder(this.app, this.plugin, { folder: () => this.settings.kodaFolder, ignoreCase: true, root: true, events: ["delete", "rename", "changed"] },
      (changes) => { this.onKodaFolderChanges(changes); });
    watchFolder(this.app, this.plugin, { folder: () => this.settings.libraryFolder, ignoreCase: true, root: true, events: ["delete", "rename", "changed"] },
      (changes) => {
        const dirs = [ROLES_SUBFOLDER, SHARED_SKILLS_SUBFOLDER].map((d) => joinVaultPath(libraryBase(this.settings.libraryFolder), d));
        const paths = changes.flatMap((c) => (c.oldPath === undefined ? [c.path] : [c.path, c.oldPath]));
        if (paths.some((p) => dirs.some((d) => isInFolder(p, d, { ignoreCase: true })))) void this.readSkills().then(() => { this.syncAll(); });
      });
    this.applyLanguage();
    if (loaded.dropped.length > 0) new Notice(t("settings.endpoints.dropped", loaded.dropped.length));

    const dir = normalizePath(`${pluginDir(this.plugin)}/sessions`);
    const adapter = this.app.vault.adapter;
    this.store = new SessionStore(createSessionSink(adapter, () => this.ensureDir(dir)), dir);
    this.convo = new ConvoArchive({
      enabled: () => this.chatArchive().enabled(), save: (input) => this.chatArchive().save(input),
      load: (name) => this.readArchived(name), list: () => this.chatArchive().list(),
    });
    const stored = await this.store.load();
    this.chatLog = stored.entries;
    if (this.chatLog.length > 0) this.convo.resume();
    this.reportSkippedEntries(stored.skipped);
    // Arbeit und Overlay gehoeren zum Gespraech (Spec § 3): die juengste Sitzungs-Marke stellt sie her. Eine
    // Marke aus einer Sitzung vor den Arbeiten gibt es nicht — dann beginnt der Zustand leer.
    const restored = latestSessionState(this.chatLog);
    if (restored !== null) this.restoreSession(restored);
    // Die Marke trägt auch die Auswahl der letzten Frage. Die war nach dem Senden abgeräumt und gehört nicht zur nächsten.
    if (!this.settings.contextKeepChoices) this.resetContextSelection();
    await this.takeStoredDraft();

    this.registerView(VIEW_TYPE_KODA, (leaf) => new KodaView(leaf, this));
    const basesViews = registerKodaBasesView(this.plugin, { adopt: (snap, auto) => { this.adoptContextBase(snap, auto); }, pending: () => this.pendingBase });
    const handoff: KodaHandoffApi = { apiVersion: KODA_HANDOFF_API_VERSION, openChat: (input) => this.openChatWith(input) };
    (this.plugin as Plugin & { api?: unknown }).api = handoff;
    this.addRibbonIcon("dog", t("cmd.open"), () => void this.activateView());
    addOpenSidebarCommand(this.plugin, { id: "open", lang: getLang(), open: () => void this.activateView() });
    // Zweiter Zugang zu beiden Kopfzeilen-Aktionen. Nicht Bequemlichkeit, sondern Lehre aus
    // dem Befund vom 2026-09-01: „Neues Gespraech" hing bis dahin an EINEM unsichtbaren Knopf,
    // und damit war die Aktion fuer niemanden erreichbar. Ein Befehl ist von der Darstellung
    // unabhaengig — er ueberlebt jede kuenftige Umgestaltung der Oberflaeche.
    // UI-STANDARD § 11: Verb plus Gegenstand, nur bei offener Ansicht (`checkCallback`); „Vergangene Chats“ zusätzlich nur, solange der Verlauf an ist.
    this.addCommand({
      id: "new-chat", name: t("cmd.newChat"),
      checkCallback: (checking) => {
        const view = this.views()[0];
        if (view === undefined) return false;
        if (!checking) void view.askNewChat();
        return true;
      },
    });
    this.addCommand({
      id: "open-past-chats", name: t("cmd.openPastChats"),
      checkCallback: (checking) => {
        if (this.views().length === 0 || !this.archiveOn()) return false;
        if (!checking) this.openPastChats();
        return true;
      },
    });
    // Kit-Befehl „Denken umschalten“ (Kennung `toggle-thinking` wie bisher, ein Tastenkürzel hält): er wirkt auf die Modellzeile der offenen Ansicht und sagt das Ergebnis an.
    registerThinkingCommand(this.plugin, () => this.views()[0]?.modelRow() ?? null, { strings: { lang: this.promptLang() } });
    // Rückweg (Kit): alle gesicherten Läufe und die Stände der aktiven Datei.
    const snapshots = { pluginId: this.manifest.id, strings: { lang: this.promptLang() }, runLabel: kodaRunLabel };
    addRunListCommand(this.plugin, snapshots);
    addSnapshotBrowserCommand(this.plugin, snapshots);
    // „In der Notiz prüfen“: Ansicht, Befehl und Marken im Editor; „Überarbeiten“ legt die Anmerkungen in die Eingabe.
    registerCriticReview(this.plugin, { strings: () => ({ lang: this.promptLang() }), revise: (source, text) => this.reviseInChat(source.path, text) });
    for (const mode of AVAILABLE_MODES) {
      this.addCommand({
        id: `context-mode-${mode}`,
        name: t("cmd.contextMode", modeLabel(mode, this.promptLang())),
        callback: () => this.setContextMode(mode),
      });
    }
    this.addCommand({ id: "ask-with-selection", name: t("cmd.askWithSelection"), callback: () => void this.askWithSelection() });
    // Jede Aktion braucht einen Weg, der nicht an der Darstellung haengt (Lehre 0.10.1):
    // ein Tab, den nur ein Knopf erreicht, ist bei ausgeblendetem Knopf unerreichbar.
    this.addCommand({ id: "tab-chat", name: t("cmd.tabChat"), callback: () => { void this.runInView((v) => { v.setTab("chat"); return Promise.resolve(); }); } });
    this.addCommand({ id: "tab-abilities", name: t("cmd.tabAbilities"), callback: () => { void this.runInView((v) => { v.setTab("abilities"); return Promise.resolve(); }); } });
    this.addCommand({ id: "tab-context", name: t("cmd.tabContext"), callback: () => { void this.runInView((v) => { v.setTab("context"); return Promise.resolve(); }); } });
    this.addCommand({
      id: "context-add-active",
      name: t("cmd.contextAddActive"),
      callback: () => this.addContextActive(),
    });
    this.addCommand({
      id: "context-add-note",
      name: t("cmd.contextAddNote"),
      callback: () => this.addContextNote(),
    });
    this.addCommand({
      id: "context-add-folder",
      name: t("cmd.contextAddFolder"),
      callback: () => void this.addContextFolder(),
    });
    this.addCommand({
      id: "edit-last-message", name: t("cmd.editLast"),
      checkCallback: (checking) => {
        const last = this.lastQuestion();
        if (this.busy || last === null) return false;
        if (!checking) void this.runInView((v) => v.editMessage(last));
        return true;
      },
    });
    this.addCommand({
      id: "context-reset", name: t("cmd.contextReset"),
      checkCallback: (checking) => {
        if (!this.hasContextChoices()) return false;
        if (!checking) this.resetContextSelection();
        return true;
      },
    });
    this.addCommand({
      id: "task-save", name: t("cmd.taskSave"),
      checkCallback: (checking) => {
        const task = this.currentArbeit();
        if (task === null) return false;
        // Der Befehl braucht eine sichtbare Antwort: der Tab „Faehigkeiten“ ist dabei vielleicht nicht offen.
        if (!checking) runReported(() => this.saveArbeit().then((saved) => { if (saved) new Notice(t("abilities.saved", task.name)); }));
        return true;
      },
    });
    this.addCommand({ id: "task-save-as", name: t("cmd.taskSaveAs"), callback: () => void this.runInView((v) => { v.askArbeitName(); return Promise.resolve(); }) });
    this.addCommand({
      id: "bases-adopt", name: t("cmd.basesAdopt"),
      checkCallback: (checking) => basesViews.adoptShown(this.app.workspace.getMostRecentLeaf()?.view.containerEl, checking),
    });
    // Rechtsklick auf markierten Text: nur dann, sonst ist der Eintrag Rauschen.
    this.registerEvent(
      this.app.workspace.on("editor-menu", (menu: Menu, editor: Editor) => {
        if (editor.getSelection() === "") return;
        menu.addItem((item) => item.setTitle(t("menu.askKoda")).setIcon("dog").onClick(() => void this.askWithSelection()));
      }),
    );
    this.settingTab = new KodaSettingsTab(this.app, this);
    this.addSettingTab(this.settingTab);

    // Die Befehle am Obsidian-CLI (`koda-agent:status` und die Aktionen aus `obsidian/cli.ts`); auf einer App ohne diese API passiert nichts.
    registerCliActions(this.plugin, kodaCliActions(this), { state: () => cliState(this) });

    if (this.settings.openSidebarOnStartup) {
      this.app.workspace.onLayoutReady(() => void this.activateView());
    }
  }

  /** Kit `initPluginLanguage`: liest Obsidians Sprache (D1: keine eigene Wahl mehr); scheitert das Lesen, bleibt die bisherige Sprache (nie still
   *  Englisch, der Befund vom 2026-08-30, den der eigene Cache `resolveLang` abfing). Läuft beim Laden und nach `saveSettings`; ein erneutes Lesen ist harmlos,
   *  weil Obsidians Sprache in einer Sitzung fest ist. Die vendorte Datei importiert `../kit/i18n`, dieselbe wie `t()`. */
  applyLanguage(): void {
    initPluginLanguage();
  }

  /** Sprache fuer den System-Prompt — dieselbe Quelle wie die Oberflaeche. Zwei getrennte
   *  Erkennungen koennten auseinanderlaufen, und dann antwortet Koda in einer anderen
   *  Sprache, als seine Knoepfe tragen. */
  promptLang(): Lang {
    return getLang();
  }

  private async ensureDir(dir: string): Promise<void> {
    await ensureDir(this.app.vault.adapter, dir);
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
    this.applyLanguage();
    // Eine geaenderte Liste macht den gemerkten Endpunkt zu einer Aussage ueber die alte.
    this.forgetEndpoint();
    // Die Modellzeile samt Denk-Knopf folgt den Einstellungen (der Einstellungs-Tab schaltet denselben suppressThinking-Wert wie der Knopf); die Liste wird nur bei einem anderen Endpunkt neu geholt (der Abruf löst selbst auf, jede Auflösung ruft `update` zurück).
    const key = this.settings.endpoints.map((e) => e.url).join("\n") + `|${String(this.settings.useEndpointManager)}|${this.settings.choice.endpointId ?? ""}`;
    const endpointChanged = key !== this.modelBarKey;
    this.modelBarKey = key;
    for (const v of this.views()) v.syncModelBar(endpointChanged ? { models: true } : {});
  }

  /** Schlüssel der Endpunkt-Wahl beim letzten Speichern (`saveSettings`): ändert er sich, lädt die Modellzeile ihre Liste neu. */
  private modelBarKey = "";

  /** Eine Kopfzeilen-Aktion aus der Befehlspalette ausfuehren. Ist die Sidebar zu, wird sie
   *  erst geoeffnet: ein Befehl, der stillschweigend nichts tut, weil gerade keine View
   *  offen ist, waere derselbe Fehler wie der unsichtbare Knopf — nur leiser. */
  private async runInView(fn: (view: KodaView) => Promise<void>): Promise<void> {
    if (this.views().length === 0) await this.activateView();
    const view = this.views()[0];
    if (view !== undefined) await fn(view);
  }

  /** Die Plattformfrage von `activateView`, als eigene Methode, damit der GUI-Smoke sie am Desktop-Fenster umlegen kann (Pruefpunkt 116) statt `emulateMobile` zu rufen, das Obsidian neu laedt. */
  isMobileDevice(): boolean { return Platform.isMobile; }

  /** „Gesicherte Läufe“ (Knopf in der Knopfreihe, wie der Befehl). */
  openRuns(): void {
    openRunList(this.app, { pluginId: this.manifest.id, strings: { lang: this.promptLang() }, runLabel: kodaRunLabel });
  }

  async activateView(): Promise<void> {
    // Wo Koda öffnet, entscheidet der Kit-Baustein (Entscheidung Johannes 2026-11-02): Handy und Tablet als Tab im Hauptbereich, ein in der Schublade gespeichertes Blatt wandert dorthin; der Desktop bleibt in der rechten Seitenleiste.
    // Der Chat hält seinen Zustand im Plugin (`chatLog`, `session`), nicht im Blatt: das Schließen des Schubladen-Blatts verliert nichts.
    await openChatLeaf(this.app.workspace, VIEW_TYPE_KODA, { isMobile: this.isMobileDevice() });
  }

  /** Belegung des Kontextfensters fuer die Statuszeile. Dieselbe Schaetzung, derselbe
   *  Tool-Overhead und dieselbe Schwelle wie die Verdichtungs-Entscheidung in ask() — aber
   *  OHNE den System-Prompt (Memory + Skills): der steht ohne einen Lauf nicht zur Verfuegung.
   *  Die Anzeige liegt dadurch um ein paar Prozent NIEDRIGER als die tatsaechliche Belegung,
   *  nie hoeher. */
  contextUsage(): ContextUsage | null {
    const s = this.settings;
    const used = estimateTokens(
      // Die PROJEKTION, nicht der rohe Verlauf: gestubbte Tool-Ergebnisse zaehlen so mit ihrer
      // Stub-Laenge, und der Kontextblock zaehlt ueberhaupt (er steht nur dort in content).
      projectForModel(this.chatLog, this.projectionRules()),
      JSON.stringify(toWireTools(this.currentToolDefs())).length,
    );
    return contextUsage(used, this.contextWindow().tokens, s.compactAtPercent);
  }

  /** Die Werkzeuge, die beim naechsten Gespraech gesendet werden. `ask()` ruft diese Methode;
   *  jeder Messpunkt darf sie ebenfalls rufen und misst damit die WIRKLICHE Liste — es gibt
   *  keinen zweiten Weg, auf dem die gesendete Liste entsteht. */
  currentToolDefs(): ToolDef[] {
    return this.currentToolSet().defs;
  }

  /** Wirts- UND Anbieter-Werkzeuge als eine Menge (Spike Werkzeug-Anbieter, 2026-09-25):
   *  Anbieter werden bei jedem Aufruf frisch aus dem Plugin-Register gelesen, ihre
   *  Definitionen in der Prompt-Sprache geholt. Dieselbe Menge liefert dem Runner die Route
   *  — ein zweiter Aufbau waere eine zweite Wahrheit. */
  currentToolSet(): ToolSet {
    const lang = this.promptLang();
    const providers = readOffersWithTaskNotes(this.app, lang, TASKNOTES_OPTIONS);
    const opts = {
      readImage: this.imageMode() !== "none",
      generateImage: readImageGenApi(this.app) !== null,
      descriptions: this.settings.toolDescriptions,
      providers,
    };
    // Abgeschaltet ist, was die Einstellungen, die gewaehlte Arbeit und das Overlay dieses Gespraechs zusammen sagen.
    const disabled = effectiveDisabledTools(
      this.settings.toolsDisabled, [...HOST_TOOL_NAMES], this.providerTools(providers), this.currentArbeit(), this.session.overlay,
    );
    return toolSet({ ...opts, disabled });
  }

  /** Das Modell, über das der Chat tatsächlich sendet (aufgelöster Endpunkt, davor die erste
   *  Zeile). Es gibt kein globales Modell-Feld mehr. */
  sentModel(): string {
    return this.resolver.peek(this.settings.endpoints);
  }

  /** Backend des gemerkten Endpunkts (`"anthropic"` bei Claude); vor der ersten Aufloesung `unknown`. */
  sentBackend(): string {
    return this.resolver.peekTransport().backend;
  }

  /** Der Name des gewählten Endpunkts am Manager; kennt ihn keiner (gelöscht, Manager aus), seine Kennung. `null`: „Automatisch“ oder die lokale Liste. */
  private chosenEndpoint(): string | null {
    const { manager, choice } = this.endpointSource();
    if (!choice.endpointId) return null;
    try { return manager?.get(choice.endpointId)?.label || choice.endpointId; } catch { return choice.endpointId; }
  }

  /** Der Text zu „kein Endpunkt“: beim Manager der Grund, samt dem gewählten Endpunkt und wo man einen anderen wählt; sonst die lokale Liste. */
  private noEndpointText(): string {
    const reason = this.resolver.failure();
    const chosen = this.chosenEndpoint();
    if (reason === null) return t("error.noEndpoint");
    if (reason === "insecure-key") return this.keyBlockedText();
    return chosen === null ? t(`error.manager.${reason}`) : `${t(`error.chosen.${reason}`, chosen)} ${t(reason === "unreachable" ? "error.chosen.turnOn" : "error.chosen.pick")}`;
  }

  /** Der Schlüssel ginge unverschlüsselt an ein anderes Gerät, und der Endpunkt hat dafür keine Freigabe: Gesendet wird nichts. Wortlaut des Kits. */
  private keyBlockedText(): string {
    return managerErrorText(resolveLlmConnectionStrings({ lang: getLang() }), "insecure-key");
  }

  /** Ohne Wahl war die Probe grün und der Chat rot: „Server aus“ wäre der falsche Rat (siehe `withEndpointRetry`). */
  private blockedText(transport: Asked["transport"] = this.resolver.peekTransport().transport): string {
    return transport === "anthropic" ? t("error.anthropicUnreachable") : t("error.chatBlocked");
  }

  /** Der gewählte Endpunkt antwortet auch beim zweiten Versuch nicht. Ihn hat vorher niemand geprüft, also jetzt: Ist er aus, oder antwortet er nur dem Chat nicht? */
  private async silentChosenText(chosen: string, asked: Asked): Promise<string> {
    const down = asked.transport !== "anthropic" && !(await this.probe(asked.config)).reachable;
    return `${t("error.chosen.silent", chosen)} ${down ? t("error.chosen.down") : this.blockedText(asked.transport)} ${t("error.chosen.pick")}`;
  }

  /** Ein Modellaufruf am aufgelösten Endpunkt, mit einem zweiten Versuch. Erneut versucht wird nur, wenn der Endpunkt gar nicht geantwortet hat und noch kein Token beim Nutzer war: Nach einem
   *  angefangenen Strom stünde die halbe Antwort sonst ein zweites Mal in der Blase. Ein HTTP-Fehler wird nicht wiederholt (der Server antwortet ja), ein Abbruch schon gar nicht. */
  private async onEndpoint(run: Parameters<typeof withEndpointRetry<LlmResult>>[1]): Promise<LlmResult> {
    const silent = (r: LlmResult): boolean => !r.ok && r.kind === "network" && r.partial === "";
    const lost = (detail: string): LlmResult => ({ ok: false, kind: "network", detail, partial: "" });
    // Wer wirklich gefragt wurde: Bis die Antwort ausbleibt, kann jemand einen anderen wählen.
    const calls: { id: string | undefined; name: string | null; asked: Asked }[] = [];
    let keyBlocked = false;
    const noted = async (asked: Asked): Promise<LlmResult> => {
      const { url, apiKey, allowInsecureHttp } = asked.config;
      keyBlocked = (apiKey?.trim() ?? "") !== "" && !mayCarryCredentials(url, allowInsecureHttp);
      if (keyBlocked) return lost(this.keyBlockedText());
      calls.push({ id: this.endpointSource().choice.endpointId, name: this.chosenEndpoint(), asked });
      return run(asked);
    };
    const failed = (r: LlmResult): boolean => silent(r) && !keyBlocked;
    const r = await withEndpointRetry<LlmResult>(this.resolver, noted, failed, () => lost(this.noEndpointText()), () => lost(this.blockedText()));
    const last = calls.at(-1);
    if (!failed(r) || last === undefined || last.name === null) return r;
    // Er kann währenddessen auch ausgeschaltet worden sein: Dieser Grund hilft mehr als der Netzfehler.
    const gone = this.endpointSource().choice.endpointId === last.id && (await this.resolver.resolve().catch(() => null)) === null;
    return lost(gone ? this.noEndpointText() : await this.silentChosenText(last.name, last.asked));
  }

  /** Wie Koda ein Bild liest: kann das Modell Bilder, als Bild; sonst OCR, wenn image-to-markdown aktiv ist. Was der Manager zu `models[].vision` sagt, gilt; schweigt er,
   *  entscheiden seine Familie (`modelTraits`, auch für einen Alias wie `verdigado-think`) oder ohne sie der Name. Nur ein `yes` schickt das Bild: „unbekannt“ ist nicht „ja“, ein Modell ohne Vision
   *  antwortet auf ein Bild mit HTTP 400. Das Modell ist das gesendete (`sentModel()`) — dasselbe wie beim Thinking-Schalter. */
  imageMode(): ImageMode {
    const model = this.sentModel();
    const rows = this.resolver.peekModels();
    let vision = modelVision(model, rows);
    if (vision === "unknown") {
      // Die Familie zählt hier nur, wenn der Manager sie nennt: aus dem Namen geraten, schickte sie Bilder an ein lokales Modell ohne Bild-Zusatz (mmproj).
      const family = (rows?.find((m) => m.id === model) ?? rows?.find((m) => m.aliasOf === model))?.family;
      vision = family ? modelTraits(model, family).vision : visionFromName(model);
    }
    return chooseImageMode(vision === "yes" ? "likely" : "no", readOcrApi(this.app) !== null || readDescribeApi(this.app) !== null);
  }

  /** Die Freigabe jedes Schreibens, einmal gebaut (die Prüfung merkt sich die Entscheidungen zum selben Vorschlag). */
  private confirmCache: ConfirmWritePort | null = null;
  private writeConfirm(): ConfirmWritePort {
    this.confirmCache ??= createWriteConfirm(this.app, {
      mode: () => this.settings.changeReview,
      lang: () => this.promptLang(),
      kodaFolder: () => this.settings.kodaFolder,
      libraryFolder: () => this.settings.libraryFolder,
      contextNotes: () => this.steeringNotes(),
      signal: () => this.abort?.signal,
      inNote: createInNoteReview({ strings: () => ({ lang: this.promptLang() }) }),
      takeRevision: (path) => {
        if (this.revising !== path) return false;
        this.revising = null;
        return true;
      },
    });
    return this.confirmCache;
  }

  /** Die Notizen, die von selbst in den Kontext laden: `kontext.notizen` aller Arbeiten und die im Chat hinzugefügten Kontext-Notizen. */
  private steeringNotes(): string[] {
    return [...readArbeiten(this.app, this.settings.kodaFolder).arbeiten.flatMap((a) => a.arbeit.kontext.notizen ?? []), ...this.contextManual];
  }

  /** Aus der Prüfung in der Notiz zur Überarbeitung gegeben: die Anweisung liegt in der Eingabe (angehängt, nie ersetzt); erst die gesendete Frage schärft die Prüfung ({@link revising}). */
  private pendingRevision: string | null = null;
  /** Der Pfad, dessen offene Marken der nächste Vorschlag dieses Laufs ersetzen darf. */
  private revising: string | null = null;

  async reviseInChat(path: string, notes: string): Promise<void> {
    const prompt = t("review.revisePrompt", path, notes);
    this.pendingRevision = path;
    await this.activateView();
    this.toInput(prompt);
  }

  /** Text in die Eingabe legen, hinter einen vorhandenen Entwurf; ohne Ansicht in den Entwurf. */
  private toInput(text: string): void {
    const view = this.views()[0];
    if (view !== undefined) view.appendInput(text);
    else this.draft = this.draft === "" ? text : `${this.draft}\n\n${text}`;
  }

  /** Der Entwurf auf der Platte. Eine abgeschickte Frage steht dort, bis sie im Gespräch steht: Endet Koda unterwegs oder kam sie zurück, liegt sie nach dem Neustart wieder in der Eingabe. */
  private storedDraft: { text: string; handoffs: readonly Handoff[] } | null = null;
  private storeDraft(text: string, handoffs: readonly Handoff[]): void {
    this.storedDraft = { text, handoffs };
    void this.store.saveDraft({ text, handoffs: [...handoffs], state: this.sessionNow() });
  }
  private dropDraft(): void {
    if (this.storedDraft === null) return;
    this.storedDraft = null;
    void this.store.saveDraft(null);
  }
  /** Nach einem Wechsel des Gesprächs: Die Frage wartet weiter in der Eingabe, Arbeit und Auswahl sind die des neuen. */
  private redateDraft(): void { if (this.storedDraft !== null) this.storeDraft(this.storedDraft.text, this.storedDraft.handoffs); }
  /** Die Person hat die Eingabe geleert. Im Lauf gehört der Entwurf der Frage, die unterwegs ist. */
  forgetDraft(): void { if (!this.busy && !this.closed) this.dropDraft(); }
  private async takeStoredDraft(): Promise<void> {
    const stored = await this.store.loadDraft();
    if (stored === null) return;
    this.storedDraft = stored;
    // Zuletzt noch ins Gespräch geschrieben, nur nicht mehr abgeräumt.
    const last = this.chatLog.at(-1);
    if (last !== undefined && isChatMessage(last) && last.role === "user" && last.content === stored.text) { this.dropDraft(); return; }
    this.draft = stored.text;
    this.handoffs = stored.handoffs;
    this.waitingHandoffs = [...stored.handoffs];
    if (stored.state !== undefined) this.restoreSession(stored.state);
  }

  /** Die Übergaben dieser Sitzung mit ihrem Text. Eine Frage gehört zu denen, von deren Text sie ein Stück trägt ({@link handoffsIn}), auch nach „Bearbeiten“ oder wenn jemand ihn später einfügt. */
  private handoffs: Handoff[] = [];
  /** Die davon, die im Eingabefeld auf das Senden warten. */
  private waitingHandoffs: Handoff[] = [];
  /** Wohin die nächste Frage ginge, als Satz; leer, solange gesucht wird. */
  private handoffTarget = "";

  /** Die Zeile einer wartenden Übergabe. Ein eigener Platz neben `lastNotice`: Sie steht, bis der Text gesendet ist, gleich welche Meldung dazukommt oder geht. */
  get handoffLine(): string | null {
    const from = [...new Set(this.waitingHandoffs.flatMap((h) => h.from ?? []))];
    return from.length === 0 ? null : `${t("handoff.from", from.join(", "))} ${this.handoffTarget}`.trim();
  }

  private setHandoffTarget(resolved: Pick<EndpointSourceResult, "config" | "sentModel"> | null): void {
    this.handoffTarget = resolved?.config ? t("handoff.target", resolved.sentModel, resolved.config.url) : this.resolver.failure() === null ? t("handoff.noTarget") : this.noEndpointText();
  }

  private renderNotices(): void { for (const v of this.views()) v.renderNotice(); }

  /** Meldung „nicht gesendet, weil …“: Sie gilt, bis Koda wieder einen Endpunkt hat. */
  private notSent: KodaApp["lastNotice"] = null;
  private waitsForEndpoint(): boolean { return this.handoffLine !== null || (this.notSent !== null && this.notSent === this.lastNotice); }

  /** Nach jeder neuen Auflösung: Die Zeile nennt, wohin die Übergabe jetzt ginge, und „nicht gesendet“ ist überholt, sobald es wieder einen Endpunkt gibt. */
  private endpointFound(resolved: EndpointSourceResult | null): void {
    this.setHandoffTarget(resolved);
    if (this.closed || !this.waitsForEndpoint()) return;
    if (resolved?.config && this.notSent === this.lastNotice) this.lastNotice = this.notSent = null;
    this.renderNotices();
  }

  /** Modell, Endpunkt oder Manager haben sich geändert. Wartet eine Übergabe, wird gleich neu aufgelöst (sonst erst bei der nächsten Frage), und bis dahin nennt ihre Zeile keinen Endpunkt: Der alte gilt nicht mehr. */
  private forgetEndpoint(): void {
    this.resolver.invalidate();
    this.handoffTarget = "";
    if (!this.waitsForEndpoint()) return;
    this.renderNotices();
    this.resolver.resolve().catch(() => { this.endpointFound(null); });
  }

  /** Von welchen Übergaben trägt eine Frage ein Stück? Beim Text, der gerade im Eingabefeld wartete (`sending`), reichen fünf Wörter hintereinander: Jemand kürzt ihn vor dem Senden. Für die übrigen
   *  der Sitzung (weggelegt und später eingefügt) vierzig, sonst hinge an einer eigenen Frage die Herkunft eines Gesprächs, das nur dieselbe Wendung enthält.
   *  Dieselbe Schnellfrage steht oft in mehreren Übergaben: Eine, von der nichts dasteht, was nicht auch eine andere mit mehr erklärt, ist nicht gemeint. */
  private handoffsIn(question: string, sending: readonly Handoff[]): Handoff[] {
    const older = this.handoffs.filter((h) => !sending.includes(h) && sharedPassages(question, h.text, 40).size > 0);
    const found = [...sending, ...older].map((handoff) => ({ handoff, runs: sharedPassages(question, handoff.text, 5) })).filter((f) => f.runs.size > 0);
    return found.filter((f) => !found.some((g) => g.runs.size > f.runs.size && [...f.runs].every((r) => g.runs.has(r)))).map((f) => f.handoff);
  }

  /** Legt eine nicht gesendete Frage zurück in die Eingabe, samt den Übergaben, die mit ihr gegangen wären. */
  private giveBack(question: string, sending: readonly Handoff[], reason: string): void {
    this.lastNotice = { text: t("error.notSent", reason), kind: "error" };
    this.waitingHandoffs = [...sending, ...this.waitingHandoffs];
    this.toInput(question);
  }

  /** Plugin-API „In Koda weiterreden“: der Text steht danach im Eingabefeld, gesendet wird nichts. Die Zeile darüber nennt Modell und Endpunkt. */
  async openChatWith(input: KodaHandoffInput): Promise<KodaHandoffResult> {
    const text = input.text.trim().slice(-(HANDOFF_MAX_CHARS + 8)) /* samt der Kürzungsmarke des Absenders */;
    if (this.closed) return { ok: false, reason: "unavailable" };
    if (text === "") return { ok: false, reason: "empty" };
    const resolved = await this.resolver.resolve().catch(() => null);
    if (this.closed) return { ok: false, reason: "unavailable" };   // inzwischen entladen: der Text käme nirgends an
    this.setHandoffTarget(resolved);
    const handoff: Handoff = { text, from: input.from, paths: Array.isArray(input.paths) ? input.paths.filter((p): p is string => typeof p === "string") : null };
    this.handoffs.push(handoff);
    this.waitingHandoffs = [...this.waitingHandoffs, handoff];
    await this.activateView();
    this.toInput(`${t("handoff.intro", input.from)}\n\n${text}`);
    this.renderNotices();
    return { ok: true };
  }

  /** Nur die Namen — was der GUI-Smoke braucht (Pruefpunkt 17). */
  currentToolNames(): string[] {
    return this.currentToolDefs().map((d) => d.name);
  }

  /** Legt `path` an und überschreibt nie: `vault.create` überschriebe still, was nach der Prüfung an den Pfad kam (Kit `path-reservation`). */
  private async createExclusive(path: string, content: string): Promise<void> {
    await this.ensureParents(path);
    if ((await createExclusive(this.app, path, content)) === null) throw new NothingWritten(`Die Notiz ist inzwischen angelegt worden — nichts geschrieben: ${path}`);
  }

  /** Die Werkzeuge, wie `ask()` sie baut. Oeffentlich, weil der GUI-Smoke `edit_active_note`
   *  ueber DENSELBEN Weg ruft (Pruefpunkt 23) — ein zweiter Aufbau waere eine zweite Wahrheit. */
  buildTools(opts: { outsideChat?: boolean } = {}): VaultTools {
    const vaultPort: VaultPort = {
      listMarkdownPaths: () => this.app.vault.getMarkdownFiles().map((f) => f.path),
      listFolderPaths: () => this.app.vault.getAllFolders().map((f) => f.path),
      listOtherReadablePaths: () => this.app.vault.getFiles().filter((f) => f.extension === "base" || f.extension === "canvas").map((f) => f.path),
      read: async (p) => {
        const f = this.app.vault.getFileByPath(p);
        if (f === null) throw new Error(`nicht gefunden: ${p}`);
        return this.app.vault.cachedRead(f);
      },
      // Der Stand, den die Prüfung zeigt und über den geschrieben wird: im Quell-Editor offen gilt der Editorstand (Kit `readNoteText`, dieselbe Quelle wie `swapNote`).
      readCurrent: (p) => readNoteText(obsidianWritePorts(this.app), p),
      exists: async (p) => this.app.vault.getFileByPath(p) !== null,
      create: (p, c) => this.createExclusive(p, c),
      append: (p, c) => appendToNote(this.app, p, c),
      overwrite: async (p, c, expected) => {
        if (expected === undefined && this.app.vault.getFileByPath(p) === null) { await this.createExclusive(p, c); return; }
        return overwriteNote(this.app, p, c, expected);
      },
      /** Obsidians Cache ist die Wahrheit, an der sich auch Bases und Board-Filter im
       *  Vault orientieren — wer hier selbst parst, beantwortet eine andere Frage als
       *  die, die der Nutzer sieht. `getFileCache` ist synchron und ohne Dateizugriff. */
      frontmatterOf: (p) => {
        const f = this.app.vault.getFileByPath(p);
        return f === null ? null : this.app.metadataCache.getFileCache(f)?.frontmatter ?? null;
      },
      /** `fileManager.renameFile`, NICHT `vault.rename` — nur ersteres zieht die Wikilinks
       *  der verweisenden Notizen nach. `vault.rename` verschiebt die Datei und laesst
       *  ueberall tote Links zurueck; der Unterschied ist an der Signatur nicht zu sehen
       *  und der Grund, warum der Port-Vertrag die API benennt.
       *
       *  ⚠️ Fehlende Zielordner legt `renameFile` NICHT an — entgegen der Annahme beim
       *  Entwurf. Gemessen am 2026-09-04 (GUI-Smoke 24): ein Move nach `Archiv/Tools.md`
       *  scheitert mit `ENOENT ... rename`, wenn `Archiv/` nicht existiert. Fuer das Modell
       *  ist das die schlechteste Fehlerart — die Meldung nennt einen Systemfehler, nicht
       *  die Ursache, und ein Ordner, den es gerade erfinden wollte, ist der Normalfall.
       *  Deshalb `ensureParents` davor, wie bei `create`. */
      move: async (from, to) => {
        const f = this.app.vault.getFileByPath(from);
        if (f === null) throw new Error(`nicht gefunden: ${from}`);
        await this.ensureParents(to);
        await this.app.fileManager.renameFile(f, to);
      },
      /** `fileManager.trashFile` folgt der Papierkorb-Einstellung des Vaults (System-
       *  Papierkorb, `.trash/` im Vault oder endgueltig) — `vault.delete` entscheidet
       *  das selbst und uebergeht damit, was der Nutzer eingestellt hat. */
      trash: async (p) => {
        const f = this.app.vault.getFileByPath(p);
        if (f === null) throw new Error(`nicht gefunden: ${p}`);
        await this.app.fileManager.trashFile(f);
      },
      /** Zaehlt die Notizen, die auf diese verweisen — nicht die Zahl der Links: zwei
       *  Verweise aus derselben Notiz sind eine betroffene Notiz, und das Modal sagt
       *  "N Notizen verlinken hierher". `resolvedLinks` ist Quelle → Ziel → Anzahl,
       *  gefragt ist also die Gegenrichtung, die Obsidian nicht fertig vorhaelt. */
      backlinkCount: (p) => {
        const all = this.app.metadataCache.resolvedLinks;
        let n = 0;
        for (const quelle of Object.keys(all)) {
          if (quelle !== p && (all[quelle]?.[p] ?? 0) > 0) n++;
        }
        return n;
      },
    };
    // Jeder Schreibvorgang bekommt vorher einen Lauf (Kit `run-snapshot`): „Gesicherte Läufe“ und „Stände dieser Datei“ holen ihn zurück.
    return new VaultTools(securedVaultPort(this.app, this.manifest.id, vaultPort, () => this.settings.kodaFolder), this.writeConfirm(), {
      kodaFolder: () => this.settings.kodaFolder,
      libraryFolder: () => this.settings.libraryFolder,
      today: () => zonedDate(realClock.now()),
      now: () => realClock.now(),
      confirmBatch: (items, alsoFree) => confirmBatch(this.app, items, alsoFree, this.abort?.signal),
      folderGrants: this.folderGrants,
      // Ein Lesen am Terminal ist nicht, was das Modell im Gespräch gesehen hat.
      ...(opts.outsideChat === true ? {} : { seen: this.seenNotes }),
      // Bewusst als Callback, nicht als Wert: zwischen Prompt-Bau und Tool-Aufruf
      // kann vault-rag deaktiviert worden sein. Der Adapter prueft dann erneut und
      // meldet Klartext, statt zu werfen.
      retrieval: () => readPluginApi(this.app, VAULT_RETRIEVAL_PLUGIN_ID, isVaultRetrievalApi),
      listMaxRows: () => this.settings.listNotesMaxRows,
      signal: () => this.abort?.signal,
      // Aus derselben Quelle wie die gesendete Liste — es gibt keinen zweiten Weg, auf
      // dem sie entsteht. Ebenfalls als Callback: eine Aenderung in den Einstellungen
      // wirkt damit ab dem naechsten Werkzeug-Aufruf, nicht erst im naechsten Gespraech.
      allowed: () => new Set(this.currentToolNames()),
      workspace: {
        snapshot: () => readWorkspace(this.app, VIEW_TYPE_KODA),
        linesAround: (r) => linesAround(this.app, r),
      },
      editor: { ...editorPort(this.app), secure: (p) => secureEditorWrite(this.app, this.manifest.id, p, () => this.settings.kodaFolder) },
      openNote: async (linktext) => {
        const r = await openNote(this.app, linktext);
        if (!r.ok) throw new Error(r.reason === "failed" ? r.message : `Notiz nicht gefunden: "${linktext}"`);
      },
      lang: () => this.promptLang(),
      contextFrontmatterChars: () => this.settings.contextFrontmatterChars,
      // Anbieter-Werkzeuge: Route aus derselben Menge wie die gesendete Liste, API frisch aus
      // dem Register — ein zwischenzeitlich deaktiviertes Plugin ergibt null, der Runner
      // meldet Klartext.
      provider: (name) => {
        const id = this.currentToolSet().routes.get(name);
        if (id === undefined) return null;
        return findProviderWithTaskNotes(this.app, id, TASKNOTES_OPTIONS);
      },
      skillMode: (name) => skillModeLookup(this.skillsCache, this.currentArbeit(), this.session.overlay)(name),
      // Dateinamen, die das Modell erfindet (write_note create, move_note): erst die API von filename-sanitizer, sonst die Kit-Regeln.
      safeName: (name, kind) => safeFileName(this.app, name, { caller: this.manifest.id, kind }).name,
      crewFile: (path, content) => checkWrittenCrewFile(this.app, { path, content }, { timers: realClock, lang: this.promptLang() }),
      imageMode: () => this.imageMode(),
      ocr: () => readOcrApi(this.app),
      describe: () => readDescribeApi(this.app),
      imageGen: () => readImageGenApi(this.app),
      imageSize: (p) => this.app.vault.getFileByPath(p)?.stat.size ?? null,
      imageMaxKb: () => this.settings.imageMaxKb,
      // Beide Freigaben achten „Stopp“ wie die Schreib-Freigabe: ein Bestätigen im noch offenen Dialog nach dem Stopp legt keine Aufgabe an und erzeugt kein Bild.
      confirmImage: (req) => confirmAction(this.app, {
        title: t("image.confirm.title"),
        message: [t("image.confirm.prompt", req.prompt), t("image.confirm.folder", req.folder === "" ? "/" : req.folder)],
        confirmLabel: t("image.confirm.ok"),
        warning: false,
        signal: this.abort?.signal,
      }),
      confirmProvider: (preview) => confirmAction(this.app, {
        title: t("provider.confirm.title"),
        message: [
          preview.summary,
          ...(preview.paths.length > 0 ? [t("provider.confirm.paths", preview.paths.map(markedPath).join(", "))] : []),
          ...((preview.outside ?? []).length > 0 ? [t("provider.confirm.outside", (preview.outside ?? []).join("; "))] : []),
        ],
        confirmLabel: t("provider.confirm.ok"),
        warning: false,
        signal: this.abort?.signal,
      }),
    });
  }

  /** Der Prompt, wie er beim NAECHSTEN Gespraech aussehen wird — inklusive Memory und
   *  Skills. Fuer das Ansehen-Modal (Spec E6). Ruft dieselbe `buildSystemPrompt` wie
   *  `ask()`, kein Nachbau: zwei Wege zu einem Text waeren zwei Wahrheiten. */
  async previewSystemPrompt(): Promise<string> {
    const { text: memory } = await this.readMemory();
    const { selection } = await this.readSkills();
    return buildSystemPrompt({
      lang: this.promptLang(),
      memory,
      kodaFolder: this.settings.kodaFolder,
      skills: selection,
      ...this.roleOption(),
      rulesOverride: this.settings.systemPromptOverride,
      now: realClock.now(),
    });
  }

  private roleOption(): { role?: Role } {
    const role = this.currentRole();
    return role === undefined ? {} : { role };
  }

  private views(): KodaView[] {
    return this.app.workspace
      .getLeavesOfType(VIEW_TYPE_KODA)
      .map((l) => l.view)
      .filter((v): v is KodaView => v instanceof KodaView);
  }

  /** Das Plugin ist entladen: keine Anfrage, kein Schreiben und kein neuer Lauf mehr aus dieser Instanz. */
  private closed = false;

  stopRun(): void {
    this.abort?.abort();
  }

  /** Der Verlauf-Speicher des Kits mit den Einstellungen als Getter und den Meldungen in der Sprache der Oberfläche. */
  private chatArchive(): ChatArchive {
    const lang = getLang() === "de" ? "de" : "en";
    if (this.archiveStore === null || this.archiveLang !== lang) {
      this.archiveLang = lang;
      const store = createChatArchive({
        adapter: chatArchiveAdapter(this.app),
        folder: () => this.settings.chatFolder,
        defaultFolder: `${this.manifest.name}/Chats`,
        keep: () => this.settings.chatKeep,
        plugin: this.manifest.id,
        configDir: this.app.vault.configDir,
        normalizePath,
        strings: { lang },
        onError: (message) => { new Notice(message); },
      });
      this.archiveStore = {
        ...store,
        // Löscht jemand das laufende Gespräch im Dialog, legt das nächste Ablegen es nicht wieder an.
        remove: async (name) => {
          const file = await store.load(name);
          const gone = await store.remove(name);
          if (gone && file !== null) this.convo.removed(name, file.payload, this.chatLog);
          return gone;
        },
      };
    }
    return this.archiveStore;
  }

  /** Eine Datei der Ablage. Der Speicher liest nur die Felder, die er kennt; ob jemand von Hand etwas ergänzt hat, zeigt erst der Vergleich mit dem Text der Datei. */
  private async readArchived(name: string): Promise<ArchivedFile | null> {
    const record = await this.chatArchive().load(name);
    const place = checkChatArchiveFolder(this.settings.chatFolder, `${this.manifest.name}/Chats`, this.app.vault.configDir);
    if (record === null || !place.ok) return null;
    const path = normalizePath(`${place.folder}/${name}`);
    let text: string;
    try { text = await this.app.vault.adapter.read(path); } catch (e) {
      if (!(await this.app.vault.adapter.exists(path))) return null;
      throw e;   // Ob jemand sie geändert hat, ist unbekannt: Wer ablegt, meldet das Scheitern, statt eine zweite Datei anzulegen.
    }
    return { ...record, untouched: text === JSON.stringify(record) };
  }

  /** Ist der Verlauf an (Aufbewahrung über 0)? */
  archiveOn(): boolean { return this.chatArchive().enabled(); }

  /** Die Aufbewahrung hat sich geändert: der Verlauf-Knopf folgt (sichtbar nur bei eingeschaltetem Verlauf). */
  syncChatArchive(): void { for (const v of this.views()) v.syncComposer(); }

  /** Das Gespräch ablegen (oder in seine Datei zurückschreiben). Wirft nie; `false` bei Verlauf aus oder Fehler (die Meldung kam vom Speicher). `renew`: siehe `ConvoArchive.persist`. */
  persistConvo(renew = false): Promise<boolean> {
    return this.convo.persist(this.chatLog, { model: this.sentModel() || null, thinking: null }, renew);
  }

  /** „Neues Gespräch“ bei eingeschaltetem Verlauf: ablegen, dann leeren. `false`, wenn das Ablegen nicht gelang (die Ansicht fragt dann, ob trotzdem neu begonnen werden soll). */
  async archiveThenNew(): Promise<boolean> {
    if (this.busy) return false;
    return this.switching(async () => {
      if (!(await this.persistConvo())) return false;
      if (this.closed) return true;   // abgelegt; das Leeren gehört der neuen Instanz
      const removed = this.convo.isRemoved(this.chatLog);
      if ((await this.clearChat()) && !removed) new Notice(t("view.newChat.archived"));
      return true;
    });
  }

  /** Hält `busy`, solange das Gespräch gewechselt wird: Eine Frage, die in dieser Zeit käme, landete im falschen Gespräch oder ginge verloren; so bleibt sie im Eingabefeld. */
  private async switching<T>(change: () => Promise<T>): Promise<T> {
    const before = this.chatLog;
    this.busy = true;
    try {
      return await change();
    } finally {
      this.busy = false;
      // Erst jetzt zeichnen: Solange `busy` gilt, stünde Stopp statt Senden da, und „Bearbeiten“ bliebe gesperrt.
      const changed = this.chatLog !== before;
      if (changed) this.syncAll();
      for (const v of this.views()) { if (changed) v.renderLog(); else v.syncComposer(); }
    }
  }

  /** Der Dialog „Vergangene Chats“; ein gewählter Chat ersetzt das laufende Gespräch (das wird vorher abgelegt). */
  openPastChats(): void {
    if (this.busy || !this.archiveOn()) return;
    const texts = { question: t("archive.note.question"), answer: t("archive.note.answer"), thinking: t("archive.note.thinking") };
    openChatArchive(this.app, this.chatArchive(), {
      strings: { lang: getLang() === "de" ? "de" : "en" },
      render: (record) => renderKodaNote(record, texts),
      onPick: (record, entry) => { void this.loadArchived(record, entry); },
    });
  }

  private async loadArchived(record: ChatRecord, entry: ChatArchiveEntry): Promise<void> {
    if (this.busy) return;
    const opened = await this.switching(async (): Promise<boolean> => {
      // Das laufende Gespräch wird gleich ersetzt: zuerst ablegen (die Kette im Speicher hält die Reihenfolge), gelingt es nicht, bleibt alles beim Alten.
      if (!(await this.persistConvo())) return false;
      // Erst jetzt lesen: Der gewählte Chat kann das laufende Gespräch sein, das gerade eine Runde dazubekam, oder ein anderes Gerät hat ihn weitergeführt, während der Dialog offen war.
      const current = (await this.chatArchive().load(entry.name)) ?? record;
      const log = current.payloadType === KODA_LOG_PAYLOAD ? fromPayload(current.payload) : null;
      if (log === null || this.closed) return false;
      try { await this.store.replace(log); } catch (e) { console.warn("Koda: opening a past chat failed", e); return false; }
      this.showArchived(current, entry, log);
      return true;
    });
    if (!opened && !this.closed) new Notice(t("view.archive.openFailed"));
    if (opened) for (const v of this.views()) v.focusInput();
  }

  private showArchived(record: ChatRecord, entry: ChatArchiveEntry, log: LogEntry[]): void {
    this.chatLog = log;
    this.reportSkippedEntries(Array.isArray(record.payload) ? record.payload.length - log.length : 0);
    this.folderGrants.clear();
    this.seenNotes.clear();
    this.convo.adopt({ name: entry.name, created: record.created }, log, record.payload);
    this.lastNotice = null;
    this.skillNotice = null;
    // Arbeit und Overlay gehören zum Gespräch (Spec § 3): die jüngste Sitzungs-Marke stellt sie her, wie beim Start.
    this.restoreSession(latestSessionState(log) ?? sessionForNewChat(this.session));
    this.resetContextSelection();
    this.redateDraft();
  }

  /** Einträge eines Gesprächs, die sich nicht lesen ließen, werden gesagt statt still verworfen. */
  private reportSkippedEntries(count: number): void {
    if (count > 0) new Notice(t("session.skipped", count));
  }

  async newChat(): Promise<void> {
    if (this.busy || this.closed) return;
    await this.switching(() => this.clearChat());
  }

  /** Leert das Gespräch. `false`, wenn die Platte es ablehnt: Dann bleibt es stehen, und eine Meldung sagt warum. */
  private async clearChat(): Promise<boolean> {
    try {
      await this.store.startNew();
    } catch (e) {
      new Notice(t("err.generic", e instanceof Error ? e.message : "unknown error"));
      return false;
    }
    this.convo.reset();
    this.folderGrants.clear();
    this.seenNotes.clear();
    this.chatLog = [];
    this.lastNotice = null;
    this.skillNotice = null;
    // Mit Arbeit bleibt sie und wird frisch angewendet; ohne Arbeit ueberlebt nur der Kontext-Teil des Overlays,
    // wie heute der Modus (Spec § 3).
    this.session = sessionForNewChat(this.session);
    this.resetContextSelection();
    if (this.session.arbeit !== null) {
      // `chooseArbeit` setzt die Sitzung neu; die Rollenwahl gehört zum Nutzer und bleibt über ein neues Gespräch.
      const role = this.session.role;
      this.chooseArbeit(this.session.arbeit);
      if (role !== undefined) this.session = { ...this.session, role };
    }
    this.redateDraft();
    return true;
  }

  /** Trennschaerfe fuer llm-lab (Task-Vorschlag: der Skill-Name). Mehrere geladene Skills
   *  werden zusammengefasst statt nur den ersten zu nennen — sonst waeren zwei Aufrufe mit
   *  unterschiedlichen Zweit-Skills im Lab ununterscheidbar. Ohne Skill bleibt "chat". */
  private labFeature(selection: Selection): string {
    const names = selection.loaded.map((sk) => sk.name);
    return names.length > 0 ? names.join("+") : "chat";
  }

  /** Meldet einen LLM-Aufruf ans llm-lab, falls installiert. Fire-and-forget und darf einen
   *  Chat nie mitreissen — Muster `vault-rag/src/chat_client.ts` (`reportToLab`), hier auf
   *  Kodas turnId/promptTemplate/contextPaths erweitert (llm-lab apiVersion 4). */
  private reportToLab(input: {
    feature: string;
    model: string;
    endpointUrl: string;
    apiKey?: string;
    messages: ChatMessage[];
    result: LlmResult;
    reasoning: string;
    latencyMs: number;
    ttftMs?: number;
    turnId: string;
    promptTemplate: string;
    contextPaths: string[];
    promptPaths: string[];
    params: Record<string, unknown>;
    toolCalls?: LabToolCall[];
  }): void {
    // Ein übergebenes Gespräch ohne genannte Notizen: der Ordner-Ausschluss lässt sich nicht prüfen, also erfährt das Lab nichts (auch nicht von Fehler oder Abbruch).
    if (this.chatLog.some((e) => handoffOf(e)?.paths === null)) return;
    if (this.closed) return;
    try {
      // `logToLab` wirft nie und faengt eine Promise ab, die ein fremdes Plugin entgegen dem
      // Vertrag zurueckgibt (Kit lab-client). Telemetrie darf einen Chat nie mitreissen.
      // Das Log entspricht dem Draht (Master-Entscheidung Welle 15): das Modell sah Platzhalter
      // statt Geheimnissen, das Lab bekommt dieselben. Der Client gibt dem Loop die Originale
      // zurueck, also werden Verlauf, Antwort und Denkspur hier in EINER Sitzung geschwaerzt —
      // derselbe Wert traegt ueberall denselben Platzhalter.
      const answer = input.result.ok ? input.result.content : input.result.partial;
      // Argumente und Ergebnisse der Werkzeuge gehen in derselben Sitzung mit, in der Drahtform (Aufruf, dann je ein Ergebnis): derselbe Wert, derselbe Platzhalter.
      const calls = input.toolCalls ?? [];
      const chat = toLabMessages(input.messages);
      const wire = redactExchange<ChatWireMessage>({
        messages: [
          ...chat,
          { role: "assistant", content: "", tool_calls: calls.map((c, i) => ({ id: String(i), type: "function" as const, function: { name: c.name, arguments: c.arguments ?? "" } })) },
          ...calls.map((c, i) => ({ role: "tool" as const, tool_call_id: String(i), content: c.result ?? "" })),
        ],
        answer, reasoning: input.reasoning,
      });
      const sentArgs = wire.messages[chat.length]?.tool_calls as { function: { arguments: string } }[] | undefined;
      const textOf = (content: unknown): string => (typeof content === "string" ? content : "");
      const toolCalls = calls.map((c, i): LabToolCall => ({
        ...c,
        ...(c.arguments !== undefined ? { arguments: sentArgs?.[i]?.function.arguments ?? "" } : {}),
        ...(c.result !== undefined ? { result: textOf(wire.messages[chat.length + 1 + i]?.content) } : {}),
      }));
      const out = logToLab(this.app, {
        plugin: "koda-agent",
        feature: input.feature,
        model: input.model,
        endpointUrl: input.endpointUrl,
        messages: wire.messages.slice(0, chat.length) as LabLogInput["messages"],
        content: wire.answer,
        params: input.params,
        ...(toolCalls.length > 0 ? { toolCalls } : {}),
        ...(input.reasoning !== "" && wire.reasoning !== null ? { reasoning: wire.reasoning } : {}),
        ...(input.result.ok && input.result.finishReason !== undefined ? { finishReason: input.result.finishReason } : {}),
        latencyMs: input.latencyMs,
        ...(input.ttftMs !== undefined ? { ttftMs: input.ttftMs } : {}),
        ...(input.result.ok ? {} : { error: describeLlmFailure(input.result) }),
        ...(input.apiKey ? { secrets: [input.apiKey] } : {}),
        ...(input.contextPaths.length > 0 ? { contextPaths: [...new Set(input.contextPaths)] } : {}),
        ...(input.promptPaths.length > 0 ? { promptPaths: [...new Set(input.promptPaths)] } : {}),
        ...(input.promptTemplate !== "" ? { promptTemplate: input.promptTemplate } : {}),
        turnId: input.turnId,
      });
      // Ein Lab mit anderer Vertragsversion sah bisher aus wie „kein Lab installiert": einmal je
      // Sitzung melden, sonst bleibt die Aufzeichnung still aus (vault-rag: 22 Tage unbemerkt).
      if (!out.ok && out.reason === "version-mismatch" && !this.labMismatchWarned) {
        this.labMismatchWarned = true;
        console.warn(`Koda: ${out.detail} — Aufrufe werden nicht aufgezeichnet.`);
      }
    } catch { /* Telemetrie darf einen Chat nie mitreissen — auch nicht, wenn der Aufbau der Felder wirft. */ }
  }

  /** Eine eigene Nachricht zurueck in die Eingabe: das Gespraech endet vor ihr, die Antworten danach gehen aus ihm heraus.
   *  Bei eingeschaltetem Verlauf wird der alte Stand zuerst abgelegt und das gekuerzte Gespraech bekommt eine neue Datei (so bleibt
   *  beides lesbar); scheitert das Ablegen, bleibt alles stehen. Liefert den Text der Nachricht, sonst `null`. */
  async rewindChat(entry: LogEntry): Promise<string | null> {
    // Was weggeschnitten wird, hat das Modell nicht mehr: ein Ersetzen liest vorher neu.
    for (const path of this.seenNotes.keys()) this.seenNotes.set(path, "\u0000");
    if (this.busy) return null;
    if (this.archiveOn() && !(await this.persistConvo(true))) { new Notice(t("view.edit.archiveFailed")); return null; }
    // Nach dem Warten neu lesen: ein Lauf aus einer anderen Ansicht darf nicht unter dem Kuerzen weiterlaufen, und nach dem Entladen gehoert die Datei der neuen Instanz.
    if (this.busy || this.closed) return null;
    const rewound = rewindBefore(this.chatLog, entry);
    if (rewound === null) return null;
    this.busy = true;
    try {
      await this.store.replace(rewound.head);
    } catch (e) {
      new Notice(t("err.generic", e instanceof Error ? e.message : "unknown error"));
      return null;
    } finally {
      this.busy = false;
    }
    // Der Text der Frage ersetzt, was im Eingabefeld stand: Dort wartet keine andere Übergabe mehr. Ihre eigene Herkunft geht mit zurück, ohne Zeile. Nach einem Neustart kennt sie nur noch der Verlauf,
    // dann steht die ganze Frage ohne ihre Kopfzeile (`handoff.intro`) für den übergebenen Text.
    const mark = handoffOf(entry), known = this.handoffsIn(rewound.text, []);
    if (mark !== undefined && JSON.stringify(markOf(known)) !== JSON.stringify(mark)) { known.length = 0; known.push({ text: rewound.text.replace(/^[^\n]*:\n\n(?=\S)/, ""), paths: mark.paths }); this.handoffs.push(...known); }
    this.waitingHandoffs = mark === undefined ? [] : known.map((h) => ({ text: h.text, paths: h.paths }));
    this.convo.resume();   // Kürzt jemand zweimal hintereinander, steht der gekürzte Stand schon am Anfang der alten Datei: Das nächste Ablegen findet sie, statt ein Doppel anzulegen.
    this.chatLog = rewound.head;
    // Nach dem Senden abgeräumt (`contextKeepChoices` aus), gehören angeheftete Notizen und Bases zu genau dieser Frage: Sie kommen mit ihr zurück, samt der Abwahl.
    // Was ein „Bearbeiten“ davor zurückgeholt hat, gehört zu jener Frage und weicht.
    if (!this.settings.contextKeepChoices && (!this.hasContextChoices() || this.choices() === this.broughtBack)) {
      const asked = latestSessionState(rewound.head);
      this.contextManual = asked?.manual ?? [];
      this.contextBases = asked?.bases ?? [];
      this.contextOff = new Set(asked?.off ?? []);
      this.broughtBack = this.choices();
    }
    this.storeDraft(rewound.text, this.waitingHandoffs);   // aus dem Gespräch ist sie heraus, also stünde sie sonst nur in der Eingabe
    this.lastNotice = null;
    this.syncAll();
    for (const v of this.views()) v.renderLog();
    return rewound.text;
  }

  /** Die Runden des Gesprächs für den Kontext-Tab (Größe, Zustand). */
  historyTurns(): TurnView[] {
    return listHistory(this.chatLog, this.projectionRules());
  }

  /** Eigener Text, der anstelle der Antwort einer Runde ans Modell geht; `null` bei Abbruch. */
  askTurnReplacement(question: string): Promise<string | null> {
    return promptText(this.app, { title: t("history.replaceTitle"), placeholder: question, okLabel: t("history.replaceOk") });
  }

  /** Gesammelte Änderungen als Marken an den Verlauf hängen: alles oder nichts. Eine Änderung zu einer Runde, die es so nicht mehr gibt, fällt weg. `false`: nichts geschrieben. */
  async applyTurnEdits(changes: readonly TurnChange[]): Promise<boolean> {
    if (this.busy || this.closed) return false;
    const turns = this.historyTurns();
    const at = new Date().toISOString();
    const records: TurnEditRecord[] = changes
      .filter((c) => turns.some((x) => x.turn === c.turn && x.key === c.key && x.state !== "summarized"))
      .map((c) => ({ kind: "turn-edit", at, turn: c.turn, key: c.key, action: c.action, ...(c.text !== undefined ? { text: c.text } : {}) }));
    if (records.length === 0) return false;
    this.busy = true;
    try {
      if ((await this.store.appendMessages(records)) === false) { new Notice(t("history.saveFailed")); return false; }
      this.chatLog.push(...records);
    } finally {
      this.busy = false;
    }
    for (const v of this.views()) v.syncContextPanel();
    if (this.archiveOn() && !this.closed) void this.persistConvo();
    return true;
  }

  /** Die letzte eigene Nachricht im laufenden Gespraech, fuer den Befehl „Bearbeiten“. */
  lastQuestion(): LogEntry | null {
    for (let i = this.chatLog.length - 1; i >= 0; i--) {
      const e = this.chatLog[i];
      if (e !== undefined && isChatMessage(e) && e.role === "user") return e;
    }
    return null;
  }

  async ask(question: string): Promise<void> {
    if (this.busy || this.closed) return;
    this.busy = true;
    this.liveText = ""; this.liveReasoning = "";
    this.lastNotice = null;
    // Was jetzt im Eingabefeld wartete, geht mit dieser Frage. Kommt danach noch eine Übergabe an, wartet sie auf die nächste.
    const sending = this.waitingHandoffs, revision = this.pendingRevision;
    this.waitingHandoffs = [];
    this.storeDraft(question, sending);
    this.renderNotices();
    let kept = false;   // steht die Frage schon im Verlauf?
    this.abort = new AbortController();
    for (const v of this.views()) v.activity({ kind: "ask" });
    // Ein gelungener Modellaufruf geht erst ins Lab, wenn die Ergebnisse seiner Werkzeuge da sind: beim nächsten Aufruf oder am Ende des Laufs.
    let pendingLab: { input: Parameters<KodaApp["reportToLab"]>[0]; calls: Map<string, LabToolCall> } | null = null;
    // Die Notizen aller Werkzeug-Aufrufe des Laufs und des Verlaufs davor: Grundlage des Ordner-Ausschlusses im Lab, auch für die späteren Aufrufe, deren Antwort daraus schöpft.
    const touched: string[] = notesInHistory(this.chatLog, this.settings.kodaFolder, (text) => this.vaultPathsIn(text));
    // Trefferpfade je Werkzeug-Aufruf: `complete` (eigene Werkzeuge, dürfen samt Ergebnis ins Lab) und `mentioned` (in der Antwort eines fremden Werkzeugs gefundene Vault-Pfade, zählen nur mit).
    const complete = new Map<string, string[]>();
    const mentioned = new Map<string, string[]>();
    const flushLab = (): void => {
      const pending = pendingLab;
      pendingLab = null;
      if (pending === null) return;
      const toolCalls = [...pending.calls.entries()].map(([id, call]): LabToolCall => {
        const read = call.name === "load_skill" ? complete.get(id) : undefined;
        const paths = read ?? notesTouchedBy(call.name, call.arguments ?? "", this.settings.kodaFolder) ?? complete.get(id) ?? null;
        touched.push(...(paths ?? []), ...(mentioned.get(id) ?? []));
        if (paths === null) return { name: call.name, ...(call.failed === true ? { failed: true } : {}) };
        return call;
      });
      // Aufruf-Ids wiederholen sich je Runde (`call_0`, wenn der Server keine liefert): die Zuordnung gilt nur für diese Runde.
      complete.clear();
      mentioned.clear();
      this.reportToLab({ ...pending.input, contextPaths: [...touched], toolCalls });
    };

    try {
      // Der Block ist ein FELD, nie Teil von content: Nutzertext bleibt unantastbar (Spec E2).
      // Innerhalb des try: currentContext() kann werfen (z. B. ein Workspace-Adapter-Fehler),
      // und ausserhalb des try bliebe busy dann haengen — derselbe Fehler wie ein Wurf im Loop.
      // Vor der Suche nach dem Endpunkt: Sie kann dauern, und zur Frage gehört, was beim Senden offen und gewählt war.
      const ctx = await this.currentContext(question);
      // Hat der Manager keinen Endpunkt für Koda (der gewählte ist ausgefallen), geht nichts hinaus: Die Frage kommt zurück in die Eingabe statt in den Verlauf, samt allem, was an ihr hängt.
      // Nur bei einem gewählten: Er steht ohne Probe fest. „Automatisch“ sucht erst im Lauf, je stummem Server bis zu fünf Sekunden, und so lange muss die Frage schon im Gespräch und auf der Platte stehen.
      if (this.chosenEndpoint() !== null && (await this.resolver.resolve()) === null) {
        if (this.closed) return;
        this.giveBack(question, sending, this.noEndpointText());
        this.notSent = this.lastNotice;
        return;
      }
      // Nur die Frage, die den überarbeiteten Pfad nennt, darf dessen offene Marken ersetzen; jede andere verwirft die Vormerkung. Eine, die erst nach dem Senden kam, wartet weiter.
      this.revising = revision !== null && question.includes(revision) ? revision : null;
      if (this.pendingRevision === revision) this.pendingRevision = null;
      const userMsg: ChatMessage = { role: "user", content: question };
      if (ctx !== null) userMsg.context = ctx;
      const handoff = markOf(this.handoffsIn(question, sending));
      if (handoff !== null) (userMsg as ChatMessage & { handoff?: HandoffMark }).handoff = handoff;
      if (this.closed) return;
      // Der Sitzungszustand geht mit der Frage in den Verlauf, wenn er sich geaendert hat — nie ans Modell,
      // aber ein Neustart stellt Arbeit und Overlay daraus wieder her (Spec § 3).
      const toAppend: LogEntry[] = [];
      const state = this.sessionNow();
      if (needsSessionRecord(this.chatLog, state)) {
        const rec: SessionStateRecord = { kind: "session", at: new Date().toISOString(), state };
        toAppend.push(rec);
      }
      touched.push(...contextNotes(userMsg.context), ...(handoff?.paths ?? []));
      toAppend.push(userMsg);
      this.chatLog.push(...toAppend);
      kept = true;

      // Die Zeilen des Laufs (Frage, jede Runde, Abschluss) gehen sofort in den Verlauf: stirbt das Plugin mitten im Lauf, weiß die neue Instanz, was Koda schon getan hat. Ein Aufruf ohne Ergebnis
      // bekommt am Draht den Hinweis „kann gelaufen sein“ (code-kit). Vorgemerkt wird beim Aufruf, nie erst nach einem `await`: das Lesen der neuen Instanz steht dann von selbst dahinter (`session-sink`).
      const chain: AppendChain = { broken: false };
      const journal: Promise<void>[] = [];
      let queued = 0;      // vorgemerkte Zeilen
      let journaled = 0;   // davon geschrieben
      const record = (...entries: LogEntry[]): void => {
        if (this.closed || chain.broken || entries.length === 0) return;
        queued += entries.length;
        journal.push(this.store.appendMessages(entries, chain).then((ok) => {
          if (ok === false) chain.broken = true;
          else { journaled += entries.length; this.dropDraft(); }
        }));
      };
      record(...toAppend);
      await Promise.all(journal);
      for (const v of this.views()) v.renderLog();

      // `contextKeepChoices` aus: die Abwahl galt nur für diese eine Nachricht. Nach dem
      // Senden zurück auf den vollen Kontext — sonst wirkt eine einmalige Abwahl unbemerkt
      // weiter (Spec § E6, Default ist das Gegenteil: behalten).
      if (!this.settings.contextKeepChoices) this.resetContextSelection();

      const s = this.settings;
      const { text: memory, path: memoryPath } = await this.readMemory();
      const { selection, failed, promptNotes } = await this.readSkills();
      // Der Ordner-Ausschluss des Lab kennt nur Pfade: auch die Notizen zählen, deren Text im System-Prompt steht (Skills samt Beschreibung, Rolle, Gedächtnis). Ein eigenes Feld, nicht `touched`:
      // Beim nicht strengen Ausschluss gäbe die fast immer beteiligte Gedächtnis-Notiz sonst ein Gespräch über eine private Notiz zur Aufzeichnung frei.
      const inPrompt = [...new Set([...promptNotes, ...(memory.trim() === "" ? [] : [memoryPath])])];
      // Dazu die aus dem System-Prompt früherer Fragen: Ihre Antworten stehen im Verlauf, der mitgeht.
      const promptPaths = [...new Set([...this.chatLog.flatMap(storedPromptPaths), ...inPrompt])];
      const withPrompt = (entry: LogEntry, nth: number): LogEntry => (nth > 0 || inPrompt.length === 0 ? entry : ({ ...entry, promptPaths: inPrompt } as unknown as LogEntry));
      this.skillNotice = this.skillStatusText(selection, failed);
      const lang = this.promptLang();
      const system: ChatMessage = {
        role: "system",
        content: buildSystemPrompt({
          lang, memory, kodaFolder: s.kodaFolder, skills: selection, ...this.roleOption(),
          rulesOverride: s.systemPromptOverride, now: realClock.now(),
        }),
      };
      // Fuer `gui:ask`: der Treiber liest chatLog, und dort steht der System-Prompt nicht.
      // Nur im Speicher — er traegt Memory-Zeilen und gehoert nicht auf Platte (Spec E6).
      this.lastSystemPrompt = system.content;

      // Werkzeugliste je Lauf: Wirts-Werkzeuge plus die montierten Anbieter-Werkzeuge (`related_notes`
      // kommt von vault-rag), dazu Abschaltung und eigene Beschreibungen aus den Einstellungen.
      // Dieselbe Methode, die auch der GUI-Smoke misst — kein zweiter Weg zur gesendeten Liste.
      const defs = this.currentToolDefs();

      // Client pro Lauf: der Idle-Timeout ist eine Einstellung und darf ohne
      // Plugin-Neustart wirken.
      const client = new KodaChatClient(this.transport, s.timeoutSec * 1000, realClock, this.anthropic);

      // llm-lab-Anbindung (Task „llm-lab als Konsument anschliessen", Design §9):
      // EIN turnId je Nutzer-Handlung, durch alle Runden des Agent-Loops durchgereicht —
      // nur koda kennt diese Zusammengehoerigkeit, aus Zeitnaehe liesse sie sich nur raten.
      const turnId = window.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      // Derselbe stabile Regelblock, den auch `system` traegt — NICHT die ganze
      // System-Nachricht (die haengt an Memory/Skills und variiert pro Lauf; genau daran
      // ist der Vorgaenger `systemPromptHash` gescheitert, s. llm-lab CHANGELOG apiVersion 3).
      const promptTemplate = renderRules(effectiveRules(s.systemPromptOverride), { lang, folder: s.kodaFolder });
      const imageUrls = createImageUrlResolver(this.app, () => s.imageMaxKb);
      // Was der letzte Aufruf an den Server verlangt hat: Grundlage für „größeres Budget“ und „Denken trotz aus“.
      let lastCfg: ChatConfig | null = null;
      const llm: LoopLlm = {
        complete: async (messages, onToken, onReasoning, signal, onToolCallHead, onContentReset, request) => {
          // Die Schleife prüft das Signal nur vor Werkzeugen: ein gestoppter Lauf löst hier keinen Endpunkt mehr auf und sendet nichts.
          const stopped: LlmResult = { ok: false, kind: "aborted", detail: "stream aborted", partial: "" };
          flushLab();
          if (signal.aborted) return stopped;
          const urls = await imageUrls(messages);
          return this.onEndpoint(
            (resolved) => {
              if (signal.aborted) return Promise.resolve(stopped);
              const ep = resolved.config;
              const started = Date.now();
              let firstToken: number | undefined;
              let seenReasoning = "";
              const timedOnToken = (tok: string): void => { firstToken ??= Date.now(); onToken(tok); };
              const timedOnReasoning = (tok: string): void => { seenReasoning += tok; onReasoning(tok); };
              const profile = this.modelProfile(resolved.sentModel);
              const cfg = {
                endpoint: ep.url,
                apiKey: ep.apiKey ?? "",
                model: resolved.sentModel,
                ...this.thinkingForModel(resolved.sentModel),
                ...(profile ? { profile } : {}),
                transport: resolved.transport,
                family: resolved.family,
                backend: resolved.backend,
                ...(ep.allowInsecureHttp === true ? { allowInsecureHttp: true } : {}),
                ...(request?.largerBudget === true ? { largerBudget: true } : {}),
              };
              lastCfg = cfg;
              return client.complete(cfg, messages, defs, timedOnToken, timedOnReasoning, signal, onToolCallHead, urls, onContentReset).then((r) => {
                // Der Anbieter kommt aus dem Transport der aufgelösten Quelle (`EndpointConfig` kennt ihn nicht): Claude nennt das Fenster über die Models-API.
                void this.checkContextWindow(ep, cfg.model, r.ok ? r.model : undefined, resolved.transport === "anthropic" ? "anthropic" : undefined);
                const report = {
                  feature: this.labFeature(selection),
                  model: cfg.model,
                  endpointUrl: cfg.endpoint,
                  apiKey: ep.apiKey,
                  messages,
                  result: r,
                  reasoning: seenReasoning,
                  latencyMs: Date.now() - started,
                  ttftMs: firstToken !== undefined ? firstToken - started : undefined,
                  turnId,
                  promptTemplate,
                  contextPaths: [...touched],
                  promptPaths,
                  params: sentParams(cfg),
                };
                reply = r.ok ? r : null;
                if (r.ok) pendingLab = { input: report, calls: new Map(r.toolCalls.map((c) => [c.id, { name: c.name, arguments: c.arguments }])) };
                else this.reportToLab(report);
                return r;
              });
            },
          );
        },
      };

      // Stufe 2 laeuft ueber DENSELBEN Client und Failover, ohne Werkzeuge und mit
      // unterdruecktem Denken. Fehler und Abbruch werden zu null: der Loop macht dann
      // ohne Zusammenfassung weiter (Spec: kein Record ist besser als ein leerer).
      const summarize = async (messages: ChatMessage[]): Promise<string | null> => {
        if (this.abort?.signal.aborted === true) return null;
        const r = await this.onEndpoint(
          (resolved) =>
            client.complete(
              { ...(this.modelProfile(resolved.sentModel) ? { profile: this.modelProfile(resolved.sentModel) } : {}), endpoint: resolved.config.url, apiKey: resolved.config.apiKey ?? "", model: resolved.sentModel, suppressThinking: true, transport: resolved.transport, family: resolved.family, backend: resolved.backend, ...(resolved.config.allowInsecureHttp === true ? { allowInsecureHttp: true } : {}) },
              messages, [], () => {}, () => {}, this.abort?.signal ?? new AbortController().signal,
            ),
        );
        if (r.ok && r.content.trim() !== "") return r.content;
        // Ein stilles null macht Stufe 2 undiagnostizierbar — derselbe Idiom wie der
        // Append-Fehler in session.ts.
        console.warn("Koda: Zusammenfassung (Stufe 2) fehlgeschlagen", r.ok ? "empty" : r.kind, r.ok ? undefined : r.detail);
        return null;
      };
      // Das Fenster des Modells, mit dem dieser Lauf beginnt (Profil, sonst Einstellung, nie mehr als geladen).
      const windowTokens = this.contextWindow().tokens;
      const compaction: CompactionDeps = {
        budgetTokens: Math.floor((windowTokens * s.compactAtPercent) / 100),
        keepToolResults: s.keepToolResults,
        overheadChars: JSON.stringify(toWireTools(defs)).length,
        summarize: s.summarizeEnabled ? summarize : null,
        summaryMaxChars: Math.floor((windowTokens * 4 * s.summaryPercent) / 100),
        lang,
        now: () => new Date().toISOString(),
      };

      const tools = this.buildTools();
      // Ein übergebener Text bleibt im Verlauf: Gedächtnis-Schreiben fragt, solange er dort steht.
      if (carriesForeignText(userMsg.context, s.kodaFolder) || this.chatLog.some((e) => handoffOf(e) !== undefined)) tools.noteForeignContent();
      let failure: string | null = null;

      let reply: Extract<LlmResult, { ok: true }> | null = null;
      const toolPaths: (string[] | undefined)[] = [];   // je Werkzeug-Ergebnis in der Reihenfolge des Laufs
      let answers = 0;   // schon vorgemerkte Antworten dieses Laufs
      let degraded = false;
      const assistantEntry = (first: { id: string; name: string; arguments: string }): LogEntry => ({
        role: "assistant",
        content: reply?.content ?? "",
        toolCalls: reply !== null && reply.toolCalls.length > 0 ? reply.toolCalls : [first],
        ...(s.saveThinking && reply?.reasoning !== undefined && reply.reasoning !== "" ? { thinking: reply.reasoning } : {}),
      });

      const appended = await runAgent(
        {
          llm, tools, maxRounds: s.maxRounds, textFallback: s.textFallback, compaction,
          emptyArgumentsOk: (name) => takesNoArguments(defs, name),
          recovery: {
            get largerBudget() { return lastCfg !== null && canGrowBudget(lastCfg); },
            requested: () => lastCfg === null ? null : {
              family: lastCfg.family ?? null,
              thinking: effectiveSuppress(lastCfg.model, lastCfg.suppressThinking, lastCfg.family) ? "off" : (lastCfg.thinkingLevel ?? "medium"),
              ...(lastCfg.backend !== undefined ? { backend: lastCfg.backend } : {}),
            },
            isReadOnly: (name) => READ_ONLY_TOOL_NAMES.has(name),
          },
          roundLimitText: t("view.roundLimit", s.maxRounds),
          projectionRules: () => this.projectionRules(),
          // Nur mit aktivem OCR-Anbieter: ein Vision-Aufruf, den der Server mit HTTP-Fehler
          // quittiert, faellt auf den Text im Bild zurueck. Frisch gelesen — der Anbieter
          // kann waehrend des Laufs weg sein, dann scheitert die Texterkennung mit Klartext.
          ...(readOcrApi(this.app) === null && readDescribeApi(this.app) === null ? {} : {
            ocrFallback: async (path: string) => textResult({ describe: readDescribeApi(this.app), ocr: readOcrApi(this.app) }, path, "vision-failed"),
          }),
        },
        [system, ...this.chatLog],
        (tok) => { this.liveText += tok; for (const v of this.views()) { v.activity({ kind: "token" }); v.streamToken(tok); } },
        (r) => { this.liveReasoning += r; for (const v of this.views()) { v.activity({ kind: "reasoning" }); v.streamReasoning(r); } },
        (e) => {
          if (e.kind === "compaction") record(e.record);
          if (e.kind === "tool-start" && reply !== null) {
            record(withPrompt(assistantEntry(e.call), answers++));
            reply = null;
          }
          if (e.kind === "tool-end") {
            const paths = (e.outcome as TracedOutcome).paths;
            toolPaths.push(paths);
            if (paths !== undefined) complete.set(e.call.id, paths);
            else if (e.outcome.ok && notesTouchedBy(e.call.name, e.call.arguments, s.kodaFolder) === null) mentioned.set(e.call.id, this.vaultPathsIn(e.outcome.content));
            record({
              role: "tool", toolCallId: e.call.id, content: e.outcome.ok ? e.outcome.content : `ERROR: ${e.outcome.error}`,
              ...(e.outcome.ok && e.outcome.images !== undefined && e.outcome.images.length > 0 ? { images: e.outcome.images } : {}),
              ...(paths !== undefined ? { paths } : {}),
            });
          }
          if (e.kind === "tool-call-head") for (const v of this.views()) v.activity({ kind: "tool-call-head", name: e.name });
          if (e.kind === "tool-start") for (const v of this.views()) {
            v.activity({ kind: "tool-start", name: e.call.name, args: e.call.arguments });
            v.toolStep(`⚙ ${e.call.name}`, e.call.arguments);
          }
          if (e.kind === "tool-end") pendingLab?.calls.set(e.call.id, {
            name: e.call.name, arguments: e.call.arguments,
            result: e.outcome.ok ? e.outcome.content : e.outcome.error,
            ...(e.outcome.ok ? {} : { failed: true }),
          });
          if (e.kind === "tool-end") for (const v of this.views()) v.activity({ kind: "tool-end" });
          if (e.kind === "tool-end") { this.liveText = ""; this.liveReasoning = ""; }   // das Werkzeug beendet den Block der Ansicht (`toolStep` → `endStream`)
          if (e.kind === "tool-end") for (const v of this.views()) v.toolStep(
            `${e.outcome.ok ? "✓" : "✗"} ${e.call.name}`,
            e.outcome.ok ? e.outcome.content.slice(0, 400) : e.outcome.error,
          );
          if (e.kind === "error") {
            // Ein echter Fehler wandert als Marke in den Verlauf (unten, hinter die Antworten
            // dieses Laufs), nicht in den flüchtigen lastNotice: sonst bliebe nach dem
            // nächsten Versuch nur die Frage stehen, ohne Grund.
            if (e.errorKind === "aborted") this.lastNotice = { text: t("view.stopped"), kind: "neutral" };
            else failure = e.errorKind === "overflow"
              ? t("view.overflow", e.message, windowTokens)
              : e.errorKind === "truncated"
                ? t("error.truncatedEmpty")
                : t("err.generic", e.message);
          }
          if (e.kind === "final" && e.truncated) this.lastNotice = { text: t("view.truncated"), kind: "neutral" };
          if (e.kind === "compaction") for (const v of this.views()) v.compactionMark(e.record);
          if (e.kind === "retry") {
            // Die verworfene Antwort hat keine Zeichen gezeigt, höchstens Gedanken: Anzeige und Mitschnitt leeren.
            this.liveText = ""; this.liveReasoning = "";
            for (const v of this.views()) v.discardStream();
            this.lastNotice = { text: t("view.retryLargerBudget"), kind: "neutral" };
          }
          if (e.kind === "thinking-despite-off") this.lastNotice = { text: t("view.thinkingDespiteOff"), kind: "neutral" };
          if (e.kind === "summarizing") for (const v of this.views()) v.activity({ kind: "summarizing" });
          if (e.kind === "vision-fallback") degraded = true;
          if (e.kind === "vision-fallback") this.lastNotice = { text: t("view.visionFallback", e.paths.join(", ")), kind: "neutral" };
        },
        this.abort.signal,
        () => { this.liveText = ""; for (const v of this.views()) v.resetStreamContent(); },
      );

      // Entladen: die neue Instanz liest und schreibt dieselben Dateien, aus der alten kommt nichts mehr dazu.
      if (this.closed) return;
      // `saveThinking` aus: das Denken verschwindet mit dem Antwortende (Anzeige-Feld, nie am Draht).
      let nth = 0, answer = 0;
      const toStore = appended.map((e): LogEntry => {
        const paths = "role" in e && e.role === "tool" ? toolPaths[nth++] : undefined;
        const withPaths = paths === undefined ? e : ({ ...e, paths } as unknown as LogEntry);
        const marked = (kept: LogEntry): LogEntry => ("role" in kept && kept.role === "assistant" ? withPrompt(kept, answer++) : kept);
        if (s.saveThinking || !("thinking" in withPaths)) return marked(withPaths);
        const { thinking: _gone, ...rest } = withPaths;
        return marked(rest);
      });
      if (failure !== null) toStore.push(errorEntry(failure));
      this.chatLog.push(...toStore);
      const lines = [...toAppend, ...toStore];
      record(...lines.slice(queued));
      // Nach dem Bild-Rückfall trägt ein schon geschriebener Eintrag noch das Bild: die Datei bekommt den Stand aus dem Speicher.
      await Promise.all([...journal, ...(degraded ? [this.store.replace(this.chatLog)] : [])]);
      // Scheiterte eine Zeile, stehen sie und alles danach noch aus: hinterher, in der Reihenfolge des Laufs (das Ersetzen hat sie schon). Nicht nach dem Entladen, dann führt die neue Instanz die Datei.
      const late = chain.broken && !degraded && !this.closed ? await this.store.appendMessages(lines.slice(journaled)) : degraded;
      if (late) this.dropDraft();
    } catch (e) {
      const message = e instanceof Error ? e.message : "unknown error";
      // Vor dem Verlauf gescheitert: Die Eingabe ist schon leer, die Frage stünde sonst nirgends mehr.
      if (!this.closed && !kept) this.giveBack(question, sending, t("err.generic", message));
      else if (!this.closed) await this.recordFailure(t("err.generic", message));
    } finally {
      flushLab();
      this.busy = false;
      this.liveText = ""; this.liveReasoning = "";
      this.abort = null;
      for (const v of this.views()) { v.activity({ kind: "done" }); v.renderLog(); v.syncContextPanel(); }
      // Das Ende jeder Runde (auch Abbruch und Fehler) legt das Gespräch im Verlauf ab; der Lauf wartet nicht darauf und scheitert nie daran.
      if (this.archiveOn() && !this.closed) void this.persistConvo();
    }
  }

  /** Vault-Notizen, deren Pfad im Text steht (Antworten fremder Werkzeuge). Sie zählen für das Lab wie jede andere Notiz des Aufrufs. */
  private vaultPathsIn(text: string): string[] {
    return this.app.vault.getMarkdownFiles().map((f) => f.path).filter((p) => text.includes(p));
  }

  /** Eine Ansicht, die mitten in einem Lauf entsteht (das Blatt wanderte), bekommt den bisherigen Text und das Denken des laufenden Blocks nachgezeichnet; danach kommen die weiteren Stücke wie bei jeder Ansicht. */
  replayLiveStream(view: Pick<KodaView, "streamToken" | "streamReasoning">): void {
    if (!this.busy) return;
    if (this.liveReasoning !== "") view.streamReasoning(this.liveReasoning);
    if (this.liveText !== "") view.streamToken(this.liveText);
  }

  /** Gescheiterter Versuch: Marke in Verlauf und JSONL, damit die Frage nicht ohne Grund
   *  stehen bleibt (Reload, nächster Versuch). */
  private async recordFailure(text: string): Promise<void> {
    const rec = errorEntry(text);
    this.chatLog.push(rec);
    await this.store.appendMessages([rec]);
  }

  /** Elternordner eines Pfades samt aller Ebenen (code-kit `ensureDir`: von oben, ein gewonnenes Rennen ist kein Fehler). Ein Fehler beim Anlegen geht an den
   *  Aufrufer weiter, statt still verschluckt zu werden: das folgende `create` scheiterte sonst mit einer Meldung, die den Ordner nicht nennt. */
  private async ensureParents(path: string): Promise<void> {
    const dir = vaultDirname(path);
    if (dir !== "") await ensureDir(this.app.vault.adapter, dir);
  }

  /** Text und Pfad der Gedächtnis-Notiz. Der Pfad ist der beim Lesen: Der Koda-Ordner kann danach wechseln. */
  private async readMemory(): Promise<{ text: string; path: string }> {
    const path = joinVaultPath(this.settings.kodaFolder, MEMORY_FILE);
    const f = this.app.vault.getFileByPath(path);
    return { path, text: f === null ? "" : noteForModel(f.path, await this.app.vault.cachedRead(f)) };
  }

  /** Liest <Koda-Ordner>/Skills/*.md — flach, Unterordner werden ignoriert.
   *  Der Vergleich ist case-insensitiv wie in `writePolicy`, damit ein Ordner
   *  "koda/skills" dieselbe Wirkung hat wie "Koda/Skills".
   *
   *  Der Unterordner-Name kommt zwingend aus `SKILLS_SUBFOLDER` (derselben Konstante,
   *  die `writePolicy` fuer die Bestaetigungspflicht auswertet) und nicht aus einem
   *  eigenen Literal: liefen die beiden je auseinander, laese diese Methode weiterhin
   *  aus dem alten Ordner in den System-Prompt, waehrend `writePolicy` ihn nicht mehr
   *  als bestaetigungspflichtig erkennt — ein stiller Bestaetigungs-Bypass. */
  async readSkills(): Promise<{ skills: Skill[]; selection: Selection; failed: SkillFailure[]; promptNotes: string[] }> {
    const dir = joinVaultPath(this.settings.kodaFolder, SKILLS_SUBFOLDER);
    const skills: Skill[] = [];
    const ownPaths = new Map<string, string>();
    const failed: SkillFailure[] = [];
    for (const f of this.app.vault.getMarkdownFiles()) {
      // Flach (keine Unterordner), Gross/klein egal — Ordnerzugehoerigkeit aus code-kit `folder-scope`.
      if (!isInFolder(f.path, dir, { recursive: false, ignoreCase: true })) continue;
      const name = noteName(f.path);
      const raw = await this.app.vault.cachedRead(f).catch(() => null);
      if (raw === null) { failed.push({ name, reason: "read-error" }); continue; }
      const r = parseSkill(name, noteForModel(f.path, raw));
      if (r.ok) { skills.push(r.skill); ownPaths.set(r.skill.name, f.path); }
      else failed.push({ name: r.name, reason: "no-description" });
    }
    const library = await readAgentLibrary(this.app, this.settings.libraryFolder, { transform: noteForModel });
    this.rolesCache = library.roles;
    const merged = mergeSkills(skills, library.skills);
    const ownNames = new Set(skills.map((s) => s.name.toLowerCase()));
    this.sharedSkillPaths = new Map([...library.skillPaths].filter(([name]) => !ownNames.has(name)));
    for (const f of library.failed) if (f.kind === "skill" && f.reason !== "no-text") failed.push({ name: f.name, reason: f.reason });
    // Die Skills der Rolle gehen voll in den Prompt; abgeschaltete bleiben aus, Arbeit und Gespräch gehen vor.
    const roleSkills = new Set((this.currentRole()?.skills ?? []).map((n) => n.toLowerCase()));
    const all = merged.map((s) => (roleSkills.has(s.name.toLowerCase()) ? { ...s, rolePinned: true } : s));
    this.skillsCache = all;
    // Die Stellungen aus Overlay, Arbeit und Frontmatter (Spec § 3) — ohne beides dasselbe wie das alte `selectSkills`.
    const selection = selectEffective(all, this.currentArbeit(), this.session.overlay, this.settings.skillBudgetChars);
    const rolePath = library.rolePaths.get(this.currentRole()?.name.toLowerCase() ?? "");
    // Die Notizen, deren Text damit im System-Prompt steht: Skills (auch die nur angekündigten) und Rolle. Die Pfade kommen aus dem Lesen selbst: Bis hierher kann eine umbenannt oder gelöscht sein.
    const promptNotes = [
      ...[...selection.loaded, ...selection.descriptionOnly].flatMap((s) => ownPaths.get(s.name) ?? library.skillPaths.get(s.name.toLowerCase()) ?? []),
      ...(rolePath === undefined ? [] : [rolePath]),
    ];
    return { skills: all, selection, failed, promptNotes };
  }

  private skillStatusText(sel: Selection, failed: SkillFailure[]): string | null {
    const lines: string[] = [];
    if (sel.loaded.length > 0) lines.push(t("skills.active", sel.loaded.map((s) => s.name).join(", ")));
    if (sel.descriptionOnly.length > 0) {
      // Ohne Pin laedt KEIN Skill voll — das muss sichtbar sein, nicht zu erraten (0.20.0
      // hat den Standard von „alles voll" auf „nichts voll" gedreht).
      lines.push(t(sel.loaded.length === 0 ? "skills.nonePinned" : "skills.onDemand", String(sel.descriptionOnly.length)));
    }
    // Pin gewinnt ueber Budget: geladen wird trotzdem, aber der Ueberhang wird genannt.
    if (sel.overBudget > 0) lines.push(t("skills.overBudget", String(sel.overBudget)));
    // Zwei verschiedene Ursachen, zwei verschiedene Meldungen: ein Lesefehler ist
    // kein fehlendes Frontmatter-Feld, und "keine description" waere hier schlicht falsch.
    const readErrors = failed.filter((f) => f.reason === "read-error").map((f) => f.name);
    const noDescription = failed.filter((f) => f.reason === "no-description").map((f) => f.name);
    if (readErrors.length > 0) lines.push(t("skills.readFailed", readErrors.join(", ")));
    if (noDescription.length > 0) lines.push(t("skills.failed", noDescription.join(", ")));
    return lines.length === 0 ? null : lines.join("\n");
  }
}

