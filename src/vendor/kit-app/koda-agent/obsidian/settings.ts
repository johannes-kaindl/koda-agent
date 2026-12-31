// vendored from obsidian-kit@0.176.0, src/apps/koda-agent/obsidian/settings.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
// Deklarative Settings (Floor 1.15.1): `getSettingDefinitions()` ist die einzige Definition,
// der Host zeichnet sie, nur so erscheinen die Settings in der Settings-Suche. Neu gezeichnet
// wird mit `update()`; eine eigene `display()`-Methode gibt es nicht.
//
// Muster uebernommen aus `3d-codeblocks/src/obsidian/settings.ts` (minimale Form: reine
// Controls) + `vault-rag/src/settings.ts` (render-Hatch fuer die Endpunkt-Liste — dort
// das Erst-Exemplar der Hatch-Mechanik, REGISTRY „Zweigleisige deklarative Settings —
// eine-Wahrheit-Walker").
//
// Die Endpunkt-Liste selbst kommt seit 2026-08-28 aus dem Kit (`buildEndpointList`).
// Hier stand davor ein Eigenbau mit der Begruendung „gegenueber vault-rag bewusst
// abgespeckt: kein Erreichbarkeits-Ping, keine Modell-Liste, kein Test-Button (MVP-
// Schnitt)". Die Begruendung war zu diesem Zeitpunkt seit Wochen hinfaellig — alle drei
// Verzichte hatte die QoL-Schicht zurueckgenommen —, nur hatte sie das niemand nachgeprueft.
// Merksatz fuer den naechsten Sonderweg: eine Ausnahme verfaellt nicht mit ihrem Grund.
// Wer eine deklariert, nennt die Bedingung, unter der sie endet (UI-STANDARD §1a).

import { isInFolder } from "../../../kit/folder-scope";
import { adoptProfileSettingName, applyAdoptProfileSetting, canAdoptProfile, type AdoptProfileOptions } from "../../../kit-obsidian/adopt-profile";
import {
  Notice,
  PluginSettingTab,
  Setting,
  type App,
  type SettingDefinitionItem,
} from "obsidian";
import { t, getLang } from "../../../kit/i18n";
import { githubHelpUrls } from "../../../kit-obsidian/help-setting";
import { installSettingsOverviewRefresh, settingsOverviewDefinitions, type SettingsArea } from "../../../kit-obsidian/settings-overview";
import { openSidebarOnStartupSettingDefinition } from "../../../kit-obsidian/sidebar-view";
import { shortcutTimeoutDefinition } from "../../../kit-obsidian/shortcut-settings";
import { lineListSettingDefinition } from "../../../kit-obsidian/line-list-setting";
import { chatArchiveSettingDefinitions, type ChatArchiveSettingKey } from "../../../kit-obsidian/chat-archive-settings";
import { resolveChatArchiveStrings } from "../../../kit/chat-archive-strings";
import { linkSettingDefinitions, resolveLinkSettingsStrings, type LinkSettingKey } from "../../../kit-obsidian/link-settings";
import { changeReviewSettingDefinition } from "../../../kit-obsidian/change-review";
import { chatInputSettingDefinitions } from "../../../kit-obsidian/chat-input-settings";
import { modeLabel } from "../core/context/labels";
import { AVAILABLE_MODES } from "../core/context/types";
import { settingBodyHost, refreshSettingsTab } from "../../../kit-obsidian/settings_walker";
import { rowModel, type EndpointConfig } from "../../../kit/endpoint_config";
import { effectiveContext, type ModelContext } from "../../../kit/model-context";
import { buildEndpointList, type EndpointListStrings } from "../../../kit-obsidian/endpoint-list";
import { buildEndpointSourceSection, findEndpointManager, type EndpointSourceSectionStrings } from "../../../kit-obsidian/endpoint-source";
import { createModelListCache, type ModelListCache, type ModelListClient } from "../../../kit/model-list-cache";
import { ENDPOINT_PRESETS } from "../../../kit/endpoint_diagnostics";
import type { EndpointStatus } from "../../../kit/endpoint_diagnostics";
import { endpointStatusView } from "../core/llm/endpoint-status-view";
import { readToolProviderRejections } from "../../../kit-obsidian/tool-providers";
import { readOffersWithTaskNotes } from "../../../kit-obsidian/tasknotes-tool-provider";
import { renderSkillDefaults } from "./skill-defaults";
import { renderPromptRow, renderToolList, type ModelControlCtx } from "./model-control";
import { openPromptPreview } from "./prompt-modal";
import { readImageGenApi } from "../../../kit-obsidian/capability-apis";
import { isVaultRetrievalApi, VAULT_RETRIEVAL_PLUGIN_ID } from "../../../kit/vault-retrieval-source";
import { readPluginApi } from "../../../kit-obsidian/plugin-api";
import {
  DEFAULT_SETTINGS,
  validateKodaSettings,
  MAX_ROUNDS_LIMIT,
  TIMEOUT_SEC_MIN,
  TIMEOUT_SEC_MAX,
  SKILL_BUDGET_MIN,
  SKILL_BUDGET_MAX,
  LIST_ROWS_MIN,
  LIST_ROWS_MAX,
  IMAGE_MAX_KB_MIN,
  IMAGE_MAX_KB_MAX,
  COMPACT_AT_MIN,
  COMPACT_AT_MAX,
  COMPACT_AT_STEP,
  KEEP_TOOLS_MIN,
  KEEP_TOOLS_MAX,
  SUMMARY_PCT_MIN,
  SUMMARY_PCT_MAX,
  CONTEXT_SELECTION_MIN,
  CONTEXT_SELECTION_MAX,
  CONTEXT_TABS_MIN,
  CONTEXT_TABS_MAX,
  CONTEXT_FRONTMATTER_MIN,
  CONTEXT_FRONTMATTER_MAX,
  CONTEXT_BUDGET_MIN,
  CONTEXT_BUDGET_MAX,
  CONTEXT_LINK_DEPTH_MIN,
  CONTEXT_LINK_DEPTH_MAX,
  CONTEXT_AUTO_K_MIN,
  CONTEXT_AUTO_K_MAX,
  type KodaSettings,
} from "../core/settings-types";
import type { KodaApp } from "./app";
import { resolveLlmConnectionStrings } from "../../../kit-obsidian/llm-connection-strings";

/** Sprache der Kit-Texte: die des Plugins (folgt Obsidian). */
const lang = (): "de" | "en" => (getLang() === "de" ? "de" : "en");

/** Hinweis unter einer Endpunkt-Zeile, deren Schlüssel nicht mitgeht (für einen anderen Server eingegeben, auf diesem Gerät nicht da): Wortlaut des Kits. */
function keyNoteTexts(): Pick<EndpointListStrings, "secretHeld" | "secretHeldDesc" | "secretAllowHere" | "secretMissing" | "secretMissingDesc"> {
  const { secretHeld, secretHeldDesc, secretAllowHere, secretMissing, secretMissingDesc } = resolveLlmConnectionStrings({ lang: lang() }).endpointList;
  return { secretHeld, secretHeldDesc, secretAllowHere, secretMissing, secretMissingDesc };
}

/** „Keine“ plus die Rollen; eine eingestellte, gerade fehlende bleibt wählbar, statt still zu verschwinden. */
function roleOptions(names: readonly string[], current: string): Record<string, string> {
  const out: Record<string, string> = { "": t("abilities.role.none") };
  for (const n of current === "" || names.includes(current) ? names : [...names, current]) out[n] = n;
  return out;
}

export class KodaSettingsTab extends PluginSettingTab {
  constructor(
    app: App,
    private readonly koda: KodaApp,
  ) {
    super(app, koda.plugin);
    // Kurzwert und Warnzeichen der Unterseiten ziehen nach, wenn ein gespeicherter Wert sie ändert.
    installSettingsOverviewRefresh(this, () => this.areas(), koda.plugin);
  }

  // ── Die eine Wahrheit ────────────────────────────────────────────────────
  // Der Generic-Parameter bindet jeden `key` an ein echtes Settings-Feld: ein
  // Tippfehler bricht den Build, statt zur Laufzeit stumm ins Leere zu greifen
  // (der Host liest den Wert nur ueber getControlValue). Die Endpunkt-Liste hat
  // keinen Skalar-`key` (sie ist ein Array komplexer Objekte) und ist deshalb ein
  // `render`-Hatch statt eines `control` — die einzige Stelle in dieser Datei, die
  // die klassische Setting-API direkt aufruft statt vom deklarativen Host bedient
  // zu werden.
  getSettingDefinitions(): SettingDefinitionItem<keyof KodaSettings>[] {
    return settingsOverviewDefinitions({
      // UI-STANDARD §8: die Hilfe-Zeile steht vor jedem Bereich (die Übersicht setzt sie an den Anfang).
      help: {
        ...githubHelpUrls("koda-agent"),
        texts: {
          name: t("settings.help.name"),
          desc: t("settings.help.desc"),
          openDocs: t("settings.help.openDocs"),
          reportIssue: t("settings.help.reportIssue"),
        },
      },
      areas: this.areas(),
      lang: lang(),
      // Zeile „Aufbau der Einstellungen“ in der Darstellung; ein Wert des Settings Assistant geht vor.
      layout: {
        tab: this,
        value: () => this.koda.settings.settingsLayout,
        onChange: async (value) => {
          const before = this.koda.settings.settingsLayout;
          this.koda.settings.settingsLayout = value;
          // Scheitert das Speichern, gilt weiter der gespeicherte Stand (der Baustein meldet den Fehler und zeichnet neu).
          try { await this.koda.saveSettings(); } catch (e) { this.koda.settings.settingsLayout = before; throw e; }
        },
      },
    }) as SettingDefinitionItem<keyof KodaSettings>[];
  }

  /** Die Bereiche der Seite (Einstellungs-Angleichung Runde 2): Fachbereiche zuerst, dann fest Ablage · Darstellung · Verbindung · Erweitert. 37 Zeilen, also je Bereich eine Unterseite. */
  /** Ein Eintrag der gesperrten Ordner, der nichts zurückhält: leer, mit `..`, vertippt oder außerhalb von Obsidian umbenannt. */
  localOnlyProblem(entry: string): string | null {
    const parts = entry.split("/");
    if (parts.every((part) => part === "" || part === ".") || parts.includes("..")) return t("settings.localOnly.invalid");
    return this.app.vault.getAllFolders().some((f) => isInFolder(f.path, entry, { self: true, ignoreCase: true })) ? null : t("settings.localOnly.missing");
  }

  private areas(): SettingsArea[] {
    return [
      {
        kind: "fach", name: t("settings.area.agent"), desc: t("settings.area.agent.desc"),
        items: [
      // „Änderungen prüfen“ (Kit `change-review`): wie ein Ersetzen geprüft wird. Der Stand davor wird immer gesichert („Gesicherte Läufe“).
      changeReviewSettingDefinition({
        value: () => this.koda.settings.changeReview,
        strings: { lang: getLang() === "de" ? "de" : "en" },
        inNoteAvailable: true,
        onChange: async (mode) => {
          const previous = this.koda.settings.changeReview;
          this.koda.settings.changeReview = mode;
          try { await this.koda.saveSettings(); }
          catch (e) {
            // Der Schalter springt zurück (Kit): der Speicher darf nicht bei der neuen Stellung bleiben, mit der sonst weiter geschrieben würde.
            if (this.koda.settings.changeReview === mode) this.koda.settings.changeReview = previous;
            throw e;
          }
        },
      }),
      {
        type: "group",
        heading: t("settings.grants"),
        items: [
          { name: t("settings.grants.vault"), desc: t("settings.grants.vault.desc"), control: { type: "toggle", key: "writeGrantVault" } },
          lineListSettingDefinition({
            name: t("settings.grants.folders"),
            desc: t("settings.grants.folders.desc"),
            lang: lang(),
            value: () => this.koda.settings.writeGrantFolders.join("\n"),
            // Ein Eintrag, der auf keinen Ordner zeigt, gibt nichts frei: das soll man sehen.
            validate: (entry) => (entry.split("/").every((part) => part === "" || part === ".") || entry.split("/").includes("..") ? t("settings.grants.folders.invalid") : null),
            onChange: async (_text, entries) => { await this.setControlValue("writeGrantFolders", entries); },
          }),
        ],
      },
      lineListSettingDefinition({
        name: t("settings.localOnly"),
        desc: t("settings.localOnly.desc"),
        lang: lang(),
        value: () => this.koda.settings.localOnlyFolders.join("\n"),
        validate: (entry) => this.localOnlyProblem(entry),
        onChange: async (_text, entries) => { await this.setControlValue("localOnlyFolders", entries); },
      }),
      {
        name: t("settings.rounds"),
        desc: t("settings.rounds.desc"),
        control: { type: "number", key: "maxRounds", min: 1, max: MAX_ROUNDS_LIMIT, step: 1, defaultValue: DEFAULT_SETTINGS.maxRounds },
      },
      {
        name: t("settings.skills"),
        render: (setting) => { renderSkillDefaults(setting, {
          readSkills: () => this.koda.readSkills(),
          setDefault: (n, m) => this.koda.setSkillDefault(n, m),
        }); },
      },
      {
        name: t("settings.skillHint"),
        desc: t("settings.skillHint.desc"),
        control: { type: "toggle", key: "skillHintInHistory" },
      },
      {
        name: t("settings.listRows"),
        desc: t("settings.listRows.desc"),
        control: { type: "number", key: "listNotesMaxRows", min: LIST_ROWS_MIN, max: LIST_ROWS_MAX, step: 1, defaultValue: DEFAULT_SETTINGS.listNotesMaxRows },
      },
      {
        name: t("settings.imageMax"),
        desc: t("settings.imageMax.desc"),
        control: { type: "number", key: "imageMaxKb", min: IMAGE_MAX_KB_MIN, max: IMAGE_MAX_KB_MAX, step: 1, defaultValue: DEFAULT_SETTINGS.imageMaxKb },
      },
      {
        name: t("settings.skillBudget"),
        desc: t("settings.skillBudget.desc"),
        control: { type: "number", key: "skillBudgetChars", min: SKILL_BUDGET_MIN, max: SKILL_BUDGET_MAX, step: 1, defaultValue: DEFAULT_SETTINGS.skillBudgetChars },
      },
      {
        type: "group",
        heading: t("settings.modelControl"),
        items: [
          // `name` ist bei der nativen 1.13-API Pflicht (Suchindex) — `renderPromptRow`/
          // `renderToolList` setzen ihn intern noch einmal, das ist idempotent (wie bei
          // `renderModelPicker`).
          { name: t("settings.prompt"), render: (setting, group) => renderPromptRow(setting, this.modelCtx(), group) },
          // Block-Body statt Ausdrucks-Body: `renderToolList` gibt die Zeilen-Handles
          // zurueck (Fix-Runde 1), die Definition erwartet aber `void | (() => void)` —
          // der Aufrufer hier braucht sie nicht und darf den Rueckgabewert ignorieren.
          { name: t("settings.tools"), render: (setting) => { renderToolList(setting, this.modelCtx()); } },
        ],
      },
        ],
      },
      {
        kind: "fach", name: t("settings.area.chat"), desc: t("settings.area.chat.desc"),
        items: [
      {
        name: t("settings.suppress"),
        // "Chat" ist Loanword-Stil (Kit-Vorlage: "{feature}-Call" statt "{feature}-Aufruf")
        // und bleibt in beiden Sprachen gleich — kein getLang()-Branch noetig.
        desc: t("settings.suppress.desc", "Chat"),
        control: { type: "toggle", key: "suppressThinking" },
      },
      {
        name: t("settings.saveThinking"),
        desc: t("settings.saveThinking.desc"),
        control: { type: "toggle", key: "saveThinking" },
      },
      // Eingabe des Chats (Kit `chat-input-settings`): Position und „Enter sendet“.
      ...chatInputSettingDefinitions({ keys: { inputPosition: "chatInputPosition" as const, enterSends: "enterSends" as const }, strings: { lang: getLang() === "de" ? "de" : "en" } }),
      // „Links und Bilder in Antworten“ (Kit `link-settings`, UI-STANDARD §8): zwei Schalter, beide aus. Die Ansicht liest sie je Antwort (`view.ts`, `guardOptions`).
      {
        type: "group",
        heading: resolveLinkSettingsStrings({ lang: getLang() }).heading,
        items: linkSettingDefinitions({
          allowObsidianLinks: () => this.koda.settings.allowObsidianLinks,
          allowLocalImages: () => this.koda.settings.allowLocalImages,
          strings: { lang: getLang() },
          onChange: async (key: LinkSettingKey, value: boolean) => { this.koda.settings[key] = value; await this.koda.saveSettings(); },
        }),
      },
        ],
      },
      {
        kind: "fach", name: t("settings.area.context"), desc: t("settings.area.context.desc"),
        items: [
      {
        type: "group",
        heading: t("settings.context"),
        items: [
          {
            name: t("settings.contextMode"),
            desc: t("settings.contextMode.desc"),
            control: {
              type: "dropdown",
              key: "contextModeDefault",
              // Dieselben Labels wie das Dropdown im Chat — ein Wortlaut, zwei Bedienstellen.
              // Alle fuenf Modi sind gebaut; Vault als *Default* ist auch ohne vault-rag erlaubt —
              // der Chat faellt beim Start auf Arbeitsplatz zurueck, wenn vault-rag fehlt
              // (`onLayoutReady` in main.ts).
              options: Object.fromEntries(AVAILABLE_MODES.map((m) => [m, modeLabel(m, getLang() === "de" ? "de" : "en")])),
            },
          },
          {
            name: t("settings.contextSelection"),
            desc: t("settings.contextSelection.desc"),
            control: { type: "number", key: "contextSelectionChars", min: CONTEXT_SELECTION_MIN, max: CONTEXT_SELECTION_MAX, step: 1, defaultValue: DEFAULT_SETTINGS.contextSelectionChars },
          },
          {
            name: t("settings.contextTabs"),
            desc: t("settings.contextTabs.desc"),
            control: { type: "number", key: "contextTabsMax", min: CONTEXT_TABS_MIN, max: CONTEXT_TABS_MAX, step: 1, defaultValue: DEFAULT_SETTINGS.contextTabsMax },
          },
          {
            name: t("settings.contextFrontmatter"),
            desc: t("settings.contextFrontmatter.desc"),
            control: { type: "number", key: "contextFrontmatterChars", min: CONTEXT_FRONTMATTER_MIN, max: CONTEXT_FRONTMATTER_MAX, step: 1, defaultValue: DEFAULT_SETTINGS.contextFrontmatterChars },
          },
          {
            name: t("settings.contextBudget"),
            desc: t("settings.contextBudget.desc"),
            control: { type: "number", key: "contextBudgetChars", min: CONTEXT_BUDGET_MIN, max: CONTEXT_BUDGET_MAX, step: 1, defaultValue: DEFAULT_SETTINGS.contextBudgetChars },
          },
          {
            name: t("settings.contextLinkDepth"),
            desc: t("settings.contextLinkDepth.desc"),
            control: { type: "slider", key: "contextLinkDepth", min: CONTEXT_LINK_DEPTH_MIN, max: CONTEXT_LINK_DEPTH_MAX, step: 1 },
          },
          {
            name: t("settings.contextAutoK"),
            desc: readPluginApi(this.app, VAULT_RETRIEVAL_PLUGIN_ID, isVaultRetrievalApi) === null ? `${t("settings.contextAutoK.desc")} ${t("settings.contextAutoK.noRag")}` : t("settings.contextAutoK.desc"),
            control: { type: "slider", key: "contextAutoK", min: CONTEXT_AUTO_K_MIN, max: CONTEXT_AUTO_K_MAX, step: 1 },
          },
          {
            name: t("settings.contextKeep"),
            desc: t("settings.contextKeep.desc"),
            control: { type: "toggle", key: "contextKeepChoices" },
          },
        ],
      },
      {
        // Eigene Gruppe: alles, was beobachtbares Verdichtungs-Verhalten steuert. Der
        // deklarative Host kennt keine aufklappbaren Gruppen — eine Ueberschrift ist, was
        // beide Renderpfade koennen.
        type: "group",
        heading: t("settings.compaction"),
        items: [
          {
            name: t("settings.contextWindow"),
            desc: this.contextWindowDesc(),
            control: { type: "number", key: "contextWindowTokens" },
          },
          {
            name: adoptProfileSettingName(getLang()),
            visible: () => canAdoptProfile(this.adoptOptions()),
            render: (setting: Setting) => { applyAdoptProfileSetting(setting, this.adoptOptions()); },
          },
          {
            name: t("settings.compactAt"),
            desc: t("settings.compactAt.desc"),
            control: { type: "slider", key: "compactAtPercent", min: COMPACT_AT_MIN, max: COMPACT_AT_MAX, step: COMPACT_AT_STEP },
          },
          {
            name: t("settings.keepTools"),
            desc: t("settings.keepTools.desc"),
            control: { type: "slider", key: "keepToolResults", min: KEEP_TOOLS_MIN, max: KEEP_TOOLS_MAX, step: 1 },
          },
          {
            name: t("settings.summarize"),
            desc: t("settings.summarize.desc"),
            control: { type: "toggle", key: "summarizeEnabled" },
          },
          {
            name: t("settings.summaryLen"),
            desc: t("settings.summaryLen.desc"),
            control: { type: "number", key: "summaryPercent", min: SUMMARY_PCT_MIN, max: SUMMARY_PCT_MAX, step: 1, defaultValue: DEFAULT_SETTINGS.summaryPercent },
          },
        ],
      },
        ],
      },
      {
        kind: "storage",
        items: [
      {
        name: t("settings.folder"),
        desc: t("settings.folder.desc"),
        control: { type: "folder", key: "kodaFolder" },
      },
      {
        name: t("settings.libraryFolder"),
        desc: t("settings.libraryFolder.desc"),
        control: { type: "folder", key: "libraryFolder" },
      },
      {
        name: t("settings.role"),
        desc: t("settings.role.desc"),
        control: { type: "dropdown", key: "role", options: roleOptions(this.koda.roleNames(), this.koda.settings.role) },
      },
      // „Vergangene Chats“ (Kit `chat-archive`, UI-STANDARD §8): Ordner und Aufbewahrung. Vorgabe aus (0); eine Änderung der Aufbewahrung sagt es dem Plugin, damit der Verlauf-Knopf folgt.
      {
        type: "group",
        heading: resolveChatArchiveStrings({ lang: getLang() }).settingsHeading,
        items: chatArchiveSettingDefinitions({
          app: this.app,
          folder: () => this.koda.settings.chatFolder,
          keep: () => this.koda.settings.chatKeep,
          defaultFolder: `${this.koda.manifest.name}/Chats`,
          configDir: this.app.vault.configDir,
          strings: { lang: getLang() },
          onChange: async (key: ChatArchiveSettingKey, value: string | number) => {
            if (key === "folder") this.koda.settings.chatFolder = String(value);
            else this.koda.settings.chatKeep = Number(value);
            await this.koda.saveSettings();
            this.koda.syncChatArchive();
          },
        }),
      },
        ],
      },
      {
        kind: "appearance",
        // D2: die eine Zeile aus dem Kit; der Schlüssel `openOnStartup` heißt jetzt `openSidebarOnStartup` (Übernahme beim Laden, `loadKodaSettings`).
        items: [openSidebarOnStartupSettingDefinition({ lang: lang() })],
      },
      {
        kind: "connection",
        // „Nicht eingerichtet“: weder eine lokale Endpunkt-Zeile noch der Manager als Quelle.
        status: () => (this.connectionMissing() ? "warning" : null),
        displayValue: () => (this.connectionMissing() ? t("settings.connection.notSet") : ""),
        items: [
      {
        name: t("settings.endpoints"),
        desc: t("settings.endpoints.desc"),
        render: (setting) => this.renderEndpointSource(setting),
      },
      // D8: die Zeile „Zeitlimit“ aus dem Kit, in Sekunden; gespeichert wird `timeoutSec` wie bisher in Sekunden (keine Umrechnung, keine Migration).
      shortcutTimeoutDefinition({
        key: "timeoutSec",
        defaultSeconds: DEFAULT_SETTINGS.timeoutSec,
        minSeconds: TIMEOUT_SEC_MIN,
        maxSeconds: TIMEOUT_SEC_MAX,
        desc: t("settings.timeout.desc"),
        lang: lang(),
      }),
        ],
      },
      { kind: "advanced", items: [
      {
        name: t("settings.fallback"),
        desc: t("settings.fallback.desc"),
        control: { type: "toggle", key: "textFallback" },
      },
      ] },
    ];
  }

  private connectionMissing(): boolean {
    const s = this.koda.settings;
    return s.endpoints.length === 0 && !(s.useEndpointManager && findEndpointManager(this.app) !== null);
  }

  getControlValue(key: string): unknown {
    return (this.koda.settings as unknown as Record<string, unknown>)[key];
  }

  async setControlValue(key: string, value: unknown): Promise<void> {
    // Immer durch validateKodaSettings: das ist die einzige Stelle, die Muellwerte
    // abfaengt (z.B. maxRounds ausserhalb 1..MAX_ROUNDS_LIMIT). Der deklarative
    // Host validiert nur den Typ, nicht unsere Grenzen.
    // Der zweite Einsatz als SCHREIBpfad ist kein Nebengebrauch: das Kit-Modul
    // dahinter (vendor/kit/settings_schema.ts) ist ausdruecklich idempotent und
    // genau dafuer gebaut — validateSettings(D, { ...settings, [key]: value }).
    this.koda.settings = validateKodaSettings({ ...this.koda.settings, [key]: value });
    await this.koda.saveSettings();
  }

  /** Kit-Vertrag von `ModelListCache`: der Cache haelt Promises und ueberlebt jeden
   *  Tab-Neuaufbau bewusst — verworfen wird er erst, wenn der Tab wirklich zugeht.
   *  Ohne diesen Aufruf bliebe ein einmal als „nicht erreichbar" gemessener Endpunkt
   *  fuer die restliche Sitzung so stehen: wer seinen LLM-Server erst danach startet
   *  und die Einstellungen erneut oeffnet, saehe dauerhaft den alten Zustand.
   *  NICHT aus `refreshUi()` heraus aufrufen — das ist ein Neuaufbau, kein Schliessen. */
  hide(): void {
    this.modelCache.clear();
    this.contextCache.clear();
    super.hide();
  }

  /** Re-Render des Tabs nach einer Endpunkt-Mutation. */
  private refreshUi(): void {
    refreshSettingsTab(this);
  }

  /** Kontext fuer die Modell-Steuerung (`renderPromptRow`/`renderToolList`). Eine
   *  Hilfsmethode statt eines Feldes: `relatedAvailable` haengt an den Anbietern,
   *  die bei JEDEM Aufruf frisch gelesen werden, weil vault-rag zur Laufzeit an- und ausgehen
   *  kann — ein einmal gebauter Kontext wuerde das nicht mehr sehen. */
  private modelCtx(): ModelControlCtx {
    const offers = readOffersWithTaskNotes(this.app, this.koda.promptLang(), { readTool: "read_note" });
    return {
      settings: this.koda.settings,
      save: () => this.koda.saveSettings(),
      refresh: () => this.refreshUi(),
      // `related_notes` gehoert vault-rag: ob das Lesewerkzeug da ist, sagt der Anbieter, nicht Kodas Liste.
      relatedAvailable: offers.some((o) => o.tools.some((tool) => tool.name === "related_notes")),
      imagesAvailable: { read: this.koda.imageMode() !== "none", generate: readImageGenApi(this.app) !== null },
      providers: {
        offers,
        rejections: readToolProviderRejections(this.app),
      },
      openPreview: () => { void openPromptPreview(this.app, this.koda); },
    };
  }

  // ── Endpunkt-Liste (render-Hatch auf den Kit-Baustein) ───────────────────

  /** Endpunkte: ist der LLM Endpoint Manager installiert, steht davor der Schalter „vom Manager nehmen“ (Opt-in,
   *  Default aus); an → der Manager-Abschnitt des Kits (Endpunkt, Modell, Import), sonst die lokale Liste. Ohne
   *  Manager sieht der Nutzer genau das, was er vor dem Schalter sah, dazu mit einer Wahl am Manager den Hinweis des Kits:
   *  Sie sperrt die Liste, bis er sie verwirft oder den Manager einschaltet. */
  private renderEndpointSource(setting: Setting): void {
    const host = settingBodyHost(setting);
    if (findEndpointManager(this.app) !== null) {
      new Setting(host)
        .setName(t("settings.source.useManager"))
        .setDesc(t("settings.source.useManager.desc"))
        .addToggle((tg) => tg.setValue(this.koda.settings.useEndpointManager).onChange((v) => {
          void this.setControlValue("useEndpointManager", v).then(() => { this.refreshUi(); });
        }));
    }
    if (!this.koda.settings.useEndpointManager) { this.renderEndpointList(host); return; }
    buildEndpointSourceSection({
      app: this.app,
      containerEl: host,
      capability: "chat",
      transports: ["http", "anthropic"],
      caller: "koda-agent",
      strictChoice: true,
      choice: () => this.koda.settings.choice,
      setChoice: async (c) => {
        this.koda.settings = validateKodaSettings({ ...this.koda.settings, choice: c });
        await this.koda.saveSettings();
      },
      local: () => this.koda.settings.endpoints,
      pluginId: this.koda.manifest.id,
      renderLocalList: () => { this.renderEndpointList(host); },
      rerender: () => { this.refreshUi(); },
      strings: this.sourceStrings(),
    });
  }

  private sourceStrings(): EndpointSourceSectionStrings {
    const e = this.endpointStrings();
    const { choiceGone, choiceNoManager, discardChoice } = resolveLlmConnectionStrings({ lang: getLang() }).endpointSource;
    return {
      choiceGone, choiceNoManager, discardChoice,
      managed: t("settings.source.managed"),
      managedDesc: t("settings.source.managedDesc"),
      openManager: t("settings.source.openManager"),
      pickEndpoint: t("settings.source.pick"),
      automatic: t("settings.source.automatic"),
      importLocal: t("settings.source.import"),
      imported: (r) => t("settings.source.imported", String(r.added.length), String(r.merged.length), String(r.skipped.length)),
      importFailed: t("settings.source.importFailed"),
      saveFailed: t("settings.source.saveFailed"),
      model: t("settings.source.model"),
      modelHint: (key) => (key === "" ? "" : t(`settings.model.hint.${key}`)),
      savedSuffix: e.savedSuffix,
      refreshModels: e.refreshModels,
    };
  }

  /** render-Hatch: delegiert an `buildEndpointList` (obsidian-kit@0.27.0). Bis 0.7.1 stand
   *  hier ein Eigenbau — begruendet als „gegenueber vault-rag bewusst abgespeckt: kein
   *  Erreichbarkeits-Ping, keine Modell-Liste, kein Test-Knopf (MVP-Schnitt)". Alle drei
   *  Verzichte waren laengst zurueckgenommen (QoL-Schicht), die Begruendung galt also nicht
   *  mehr, waehrend der Eigenbau stehenblieb. Gemessen am 2026-08-28: das Kit-Modul entstand
   *  am 08.08., Kodas Fassung am 05.08. — es war kein Design-Entscheid, sondern die aeltere
   *  Linie, die niemand nachgezogen hat (UI-STANDARD §8 fuehrt den Baustein als verbindlich).
   *
   *  Zwei Kodas-Gotchas sind in der Zentrale bereits richtig geloest und deshalb kein Grund
   *  fuer einen Sonderweg: der Status sitzt in `controlEl` statt als `setText` im `descEl`,
   *  und Knoepfe schalten ueber `buttonEl.disabled` statt `setDisabled()` (beides
   *  Renderer-Endlosschleifen, 2026-08-06, `_docs/docs/obsidian-api-gotchas.md`). */
  private renderEndpointList(host: HTMLElement): void {
    buildEndpointList({
      containerEl: host,
      label: t("settings.endpoints"),
      desc: t("settings.endpoints.desc"),
      placeholder: t("settings.addEndpoint"),
      strings: this.endpointStrings(),
      cache: this.modelCache,
      get: () => this.koda.settings.endpoints,
      set: (eps) => {
        this.koda.settings = validateKodaSettings({ ...this.koda.settings, endpoints: eps });
      },
      active: () => this.koda.settings.endpoints[0]?.url ?? null,
      clientFor: (cfg) => this.endpointClient(cfg),
      save: () => this.koda.saveSettings(),
      // Koda haelt keine stehende Verbindung — es gibt nichts wiederherzustellen. Der
      // Kit-Vertrag verlangt den Callback trotzdem, weil andere Consumer (vault-rag) beim
      // Endpunktwechsel ihren Index neu anbinden muessen.
      reconnect: () => Promise.resolve(),
      rerender: () => { this.refreshUi(); },
      presets: ENDPOINT_PRESETS,
      // Kontextlaenge unter der Zeile (obsidian-kit 0.56.0). Dieselbe Abfrage wie die Fenster-
      // Uebernahme in `endpointClient().probe()`: beide gehen durch `contextInfo`, sodass je Zeile
      // und Modell nur EINE Anfrage laeuft. „Modelle neu laden“ verwirft den Eintrag.
      modelContext: {
        load: (cfg) => this.contextInfo(cfg),
        invalidate: (cfg) => { this.contextCache.delete(this.contextKey(cfg)); },
      },
      // Schluessel liegen im Schluesselbund (`app.secretStorage`), nicht in data.json; ein noch
      // vorhandener Klartext-Schluessel wandert beim Zeichnen der Liste dorthin.
      app: this.app,
      pluginId: this.koda.manifest.id,
    });
  }

  /** Die feste Beschreibung, dazu woher das Fenster des aktuellen Modells gerade kommt, wenn nicht aus diesem Feld. */
  private contextWindowDesc(): string {
    const base = t("settings.contextWindow.desc");
    const now = this.koda.contextWindow();
    if (now.from === "setting") return base;
    const tokens = String(now.tokens);
    return `${base} ${now.from === "profile" ? t("settings.contextWindow.fromProfile", tokens, this.koda.modelProfile()?.name ?? "") : t("settings.contextWindow.fromServer", tokens)}`;
  }

  /** „Ins Modellprofil übernehmen“: ein selbst gesetztes Kontextfenster und eine eingeschaltete, gewählte Denkstufe. */
  private adoptOptions(): AdoptProfileOptions {
    return {
      app: this.app, lang: getLang(), models: () => (this.koda.sentModel() === "" ? [] : this.koda.profileModelNames()),
      values: () => {
        const s = this.koda.settings;
        // Nur eine gewählte Stufe: „Denken aus“ ist Kodas Vorgabe und würde über das Profil jedem anderen Plugin das Denken dieses Modells abschalten.
        return { ...(s.contextWindowTokens === DEFAULT_SETTINGS.contextWindowTokens ? {} : { contextWindow: s.contextWindowTokens }), ...(!s.suppressThinking && s.thinkingLevel !== null ? { thinking: s.thinkingLevel } : {}) };
      },
    };
  }

  /** Client GENAU dieser Zeile. `probe()` traegt zusaetzlich Kodas Kontextfenster-Uebernahme:
   *  meldet der Server ein Fenster und steht das Feld noch auf dem Default, wird es
   *  eingetragen (Regel ohne Flag — wer bewusst kleiner eingestellt hat, wird nicht
   *  ueberschrieben). Das haengt hier und nicht im Kit, weil es Kodas Compaction betrifft
   *  und kein Endpunkt-Thema ist: der Kit-Baustein weiss nichts von Verdichtung. */
  private endpointClient(cfg: EndpointConfig): { probe(): Promise<EndpointStatus> } & ModelListClient {
    return {
      probe: async (): Promise<EndpointStatus> => {
        const status = await this.koda.probe(cfg);
        if (!status.reachable) return status;
        const ctx = effectiveContext(await this.contextInfo(cfg));
        if (ctx !== null && this.koda.settings.contextWindowTokens === DEFAULT_SETTINGS.contextWindowTokens) {
          await this.setControlValue("contextWindowTokens", ctx);
          // Die Notice ueberlebt einen Redraw, das eben gesetzte Status-Icon nicht — sie ist
          // deshalb die einzige Meldung, auf die hier Verlass ist.
          new Notice(t("settings.probe.contextApplied", ctx));
          // BEWUSST kein `refreshUi()`. Bis 0.7.1 stand hier einer, weil der Eigenbau nur
          // auf Klick prüfte und sonst nie neu zeichnete. Der Kit-Editor ruft `clientFor(cfg)`
          // dagegen fuer JEDE Zeile schon beim Zeichnen (Modell-Liste vorladen) — ein Redraw
          // aus dem Probe-Ergebnis heraus traefe damit den Aufbau, der ihn ausgeloest hat,
          // und zwar ungefragt beim blossen Oeffnen der Einstellungen. Ein Flag „gerade im
          // Aufbau" hilft nicht: `probe()` ist asynchron und laeuft lange nach dem
          // Aufbau. Der Wert ist gespeichert, die Notice meldet ihn, das Zahlenfeld zieht
          // beim naechsten Aufbau nach.
        }
        return status;
      },
      listModels: async (): Promise<string[]> => (await this.koda.probeModels(cfg)).models,
    };
  }

  /** Der Textbaustein-Satz fuer den Kit-Editor — das Kit formuliert nicht selbst.
   *  Wortlaut uebernommen aus `vault-crews/src/obsidian/settings.ts` (2026-08-28): derselbe
   *  Baustein soll in beiden Plugins dasselbe sagen. */
  private endpointStrings(): EndpointListStrings {
    // Freigabe „unverschlüsselt im Heimnetz“: Wortlaut des Kits.
    const { insecureHttp, insecureHttpDesc, insecureHttpBlocked } = resolveLlmConnectionStrings({ lang: getLang() }).endpointList;
    return {
      insecureHttp, insecureHttpDesc, insecureHttpBlocked,
      addPlaceholder: t("settings.addEndpoint"),
      apiKeyPlaceholder: t("settings.endpoints.apiKeyPlaceholder"),
      modelPlaceholder: t("settings.endpoints.modelPlaceholder"),
      ariaUrl: t("settings.endpoints.aria.url"),
      ariaAdd: t("settings.endpoints.aria.add"),
      ariaApiKey: (url) => t("settings.endpoints.aria.apiKey", url),
      ariaModel: (url) => t("settings.endpoints.aria.model", url),
      modelHint: (key) => (key === "" ? "" : t(`settings.model.hint.${key}`)),
      savedSuffix: t("settings.model.savedSuffix"),
      emptyModel: t("settings.endpoints.emptyModel"),
      contextText: (c) => c.loadedContextLength !== undefined && c.maxContextLength !== undefined
        ? t("settings.endpoints.context.both", c.loadedContextLength.toLocaleString(getLang()), c.maxContextLength.toLocaleString(getLang()))
        : c.loadedContextLength !== undefined
          ? t("settings.endpoints.context.loaded", c.loadedContextLength.toLocaleString(getLang()))
          : t("settings.endpoints.context.max", (c.maxContextLength ?? 0).toLocaleString(getLang())),
      refreshModels: t("settings.model.fetch"),
      moveToFront: t("settings.endpoints.moveToFront"),
      remove: t("settings.remove"),
      // {content} ist NICHT sprachneutral (anders als {feature} oben): EN baeckt "your"
      // in die Vorlage ein ("with your {0}"), DE nicht — der deutsche Fuellwert traegt
      // Possessiv+Kasus deshalb selbst (Kit-Kopfkommentar explain-texts.ts).
      thirdParty: t("settings.endpoints.thirdParty", getLang() === "de" ? "deinen Nachrichten" : "messages"),
      probing: t("settings.probe.testing"),
      // Ueber `kind` statt ueber das Kit-Feld `klartext`: das Kit formuliert nur auf
      // Deutsch, Koda spricht beide Sprachen. `endpointStatusView` macht genau das.
      statusTooltip: (status) => endpointStatusView(status).tooltip,
      role: (role) =>
        role.kind === "active"
          ? t("settings.endpoints.role.active")
          : role.kind === "unreachable"
            ? t("settings.endpoints.role.unreachable")
            : role.kind === "skipped-model"
              ? t("settings.endpoints.role.modelMismatch")
              : role.kind === "search-only"
                ? t("settings.endpoints.role.searchOnly")
                : t("settings.endpoints.role.standby", String(role.position)),
      warnings: (ws) => ws.map((w) => t(`settings.endpoints.warn.${w.rule}`)).join(" · "),
      presetTooltip: (preset) => t("settings.endpoints.preset", preset.label),
      presetLabel: (preset) => t("settings.endpoints.presetAdd", preset.label),
      checkConnection: t("settings.probe"),
      saveFailed: t("settings.endpoints.saveFailed"),
      secretSaved: t("settings.endpoints.secretSaved"),
      secretChange: t("settings.endpoints.secretChange"),
      secretClear: t("settings.endpoints.secretClear"),
      secretUnavailable: t("settings.endpoints.secretUnavailable"),
      ...keyNoteTexts(),
    };
  }

  // ── Modellauswahl ──────────────────────────────────────────────────────────
  //
  // Das Modell steht je Endpunkt-Zeile (Kit `buildEndpointList`); ein globales Feld gibt es
  // nicht mehr (Welle 17).

  /** Modell-Listen je Endpunkt-Zeile. Gehoert der Lebensdauer des Tabs, nicht dem Render —
   *  deshalb Feld und nicht lokal. Wird in `hide()` verworfen (Kit-Vertrag: sonst bleibt ein
   *  einmal als nicht erreichbar gemessener Endpunkt die ganze Sitzung so stehen). */
  private modelCache: ModelListCache = createModelListCache();

  /** Kontextlaenge je Zeile und Modell, geteilt zwischen Anzeige und Fenster-Uebernahme. Wie
   *  `modelCache` in `hide()` verworfen. Misslungene Abfragen (null) bleiben stehen, bis neu
   *  geladen wird: ein Server, der nichts meldet, wird nicht bei jedem Redraw neu gefragt. */
  private contextCache = new Map<string, Promise<ModelContext | null>>();
  private contextKey(cfg: EndpointConfig): string { return `${cfg.url}|${rowModel(cfg)}`; }
  private contextInfo(cfg: EndpointConfig): Promise<ModelContext | null> {
    const key = this.contextKey(cfg);
    let hit = this.contextCache.get(key);
    if (!hit) {
      hit = this.koda.probeContextInfo(cfg).catch(() => null);
      this.contextCache.set(key, hit);
    }
    return hit;
  }
}

/** Kit-Status → Oberflaechentext. Bewusst ueber `kind` statt ueber das mitgelieferte
 *  `klartext`-Feld: das Kit formuliert nur auf Deutsch, Koda spricht beide Sprachen.
 *  Nur `unknown` traegt eine rohe Serverzeile, die durchgereicht wird. */
