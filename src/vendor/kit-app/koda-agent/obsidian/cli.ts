// vendored from obsidian-kit@0.161.0, src/apps/koda-agent/obsidian/cli.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
// The plugin's actions at the Obsidian CLI (`koda-agent:<name>`), under the contract of the kit (`cli-actions`).
// Each action translates parameters into the call the surface or the agent makes and the result into an answer; the work stays in
// the plugin. No action here writes to the vault: what Koda asks about before writing is not offered at the CLI. The answers are
// English and do not go through the plugin's i18n; the text of a listing is the one the model reads.
import type { KodaApp } from "./app";
import { isChatMessage } from "../core/agent/types";
import { addPaths } from "../core/context/manual";
import { AVAILABLE_MODES, type ContextMode } from "../core/context/types";
import { parseWhere, WHERE_OPS } from "../core/tools/where";
import { cliTargetLabel, cliTargetNote, type CliAction, type CliCall } from "../../../kit-obsidian/cli-actions";
import { CliActionError, cliStateText, type CliOutcome } from "../../../kit/cli-contract";
import { splitList } from "../../../kit/split-list";
import { visibleLine } from "../../../kit/visible-line";

const LIST_TOOL = "list_notes";
const DEFAULT_AROUND = 20;

/** Modes that send the text of notes added by hand; `workspace` sends pointers to what is open, `off` nothing. */
const MODES_WITH_NOTE_TEXT: readonly ContextMode[] = ["note", "tabs", "vault"];

/** What `koda-agent:status` shows: switches, numbers and names of choices. No endpoint address, no key, nothing from a note or an answer. */
export function cliState(plugin: KodaApp): Record<string, unknown> {
  const s = plugin.settings;
  return {
    busy: plugin.busy,
    messages: plugin.chatLog.filter(isChatMessage).length,
    task: cliStateText(plugin.session.arbeit ?? ""),
    context_mode: plugin.contextMode,
    context_notes_added: plugin.contextManual.length,
    context_base_snapshots: plugin.contextBases.length,
    context_used_percent: plugin.contextUsage()?.percent ?? 0,
    context_window_size: s.contextWindowTokens,
    tasks: plugin.arbeiten.length,
    skills: plugin.skillNames().length,
    list_notes_tool_on: plugin.currentToolNames().includes(LIST_TOOL),
    list_rows_max: s.listNotesMaxRows,
    vault_rag_available: plugin.vaultAvailable(),
    past_chats_on: plugin.archiveOn(),
    endpoint_manager_switch: s.useEndpointManager,
    model: cliStateText(plugin.sentModel()),
    koda_folder: cliStateText(s.kodaFolder),
  };
}

async function showInstructions(plugin: KodaApp): Promise<CliOutcome> {
  const instructions = await plugin.previewSystemPrompt();
  return {
    summary: `The instructions Koda would send with the next question (${instructions.length} characters).`,
    details: instructions.split("\n"),
    effect: "none",
    data: { characters: instructions.length, instructions },
  };
}

function whereClauses(raw: string | undefined): unknown {
  if (raw === undefined) return undefined;
  const bad = (): CliActionError => new CliActionError(
    "usage",
    "where= is not a list of conditions",
    `Give JSON like [{"field":"status","op":"=","value":"open"}]; op is one of ${WHERE_OPS.join(", ")} (exists and missing take no value).`,
  );
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw bad();
  }
  if (!parseWhere(parsed).ok) throw bad();
  return parsed;
}

async function listFolder(plugin: KodaApp, call: CliCall): Promise<CliOutcome> {
  const target = call.target;
  if (target === null || target.kind === "file") throw new CliActionError("usage", "this action needs a folder", "Give folder= or all.");
  const where = whereClauses(call.values.where);
  // The switch under "What Koda may do" also holds here: the same tool answers.
  if (!plugin.currentToolNames().includes(LIST_TOOL)) {
    throw new CliActionError("refused", `the tool ${LIST_TOOL} is switched off for Koda`, "Switch it on in the settings or in the Abilities tab.");
  }
  const folder = target.kind === "all" || target.folder.isRoot() ? "" : target.folder.path;
  const fields = splitList(call.values.fields ?? "");
  const recursive = call.flags.direct !== true;
  const result = await plugin.buildTools().run(LIST_TOOL, { folder, recursive, fields, ...(where === undefined ? {} : { where }) });
  if (!result.ok) throw new CliActionError("failed", `the listing of ${cliTargetLabel(target)} failed: ${result.error}`);
  return {
    summary: `Listed ${cliTargetLabel(target)}${recursive ? " with its subfolders" : " (direct notes only)"}.`,
    details: result.content.split("\n"),
    effect: "none",
    data: { folder: folder === "" ? "/" : folder, recursive, fields, listing: result.content },
  };
}

/** One reading tool of Koda, answered at the CLI: the same tool, the same switch under "What Koda may do". */
async function readTool(plugin: KodaApp, tool: string, args: Record<string, unknown>, what: string): Promise<string> {
  if (!plugin.currentToolNames().includes(tool)) {
    throw new CliActionError("refused", `the tool ${tool} is switched off for Koda`, "Switch it on in the settings or in the Abilities tab.");
  }
  const result = await plugin.buildTools().run(tool, args);
  if (!result.ok) throw new CliActionError("failed", `${what} failed: ${result.error}`);
  return result.content;
}

function readAnswer(summary: string, content: string, data: Record<string, unknown>): CliOutcome {
  return { summary, details: content.split("\n"), effect: "none", data: { ...data, content } };
}

async function readNote(plugin: KodaApp, call: CliCall): Promise<CliOutcome> {
  if (call.target?.kind !== "file") throw new CliActionError("usage", "this action needs one note", "Give path= or file=.");
  const { path } = call.target.file;
  return readAnswer(`Read ${path}.`, await readTool(plugin, "read_note", { path }, `reading ${path}`), { note: path });
}

async function readSkill(plugin: KodaApp, call: CliCall): Promise<CliOutcome> {
  const name = call.values.name ?? "";
  const shown = visibleLine(name, 60);
  return readAnswer(`Read the skill ${shown}.`, await readTool(plugin, "load_skill", { name }, `reading the skill ${shown}`), { skill: name });
}

async function workspaceReport(plugin: KodaApp, call: CliCall): Promise<CliOutcome> {
  const raw = call.values.around;
  if (raw !== undefined && !/^\d{1,3}$/.test(raw)) throw new CliActionError("usage", "around= is not a number of lines", "Give a number from 0 to 200.");
  const around = raw === undefined ? DEFAULT_AROUND : Math.min(Number(raw), 200);
  const content = await readTool(plugin, "get_workspace", { around_cursor: around }, "reading the workspace");
  return readAnswer("The workspace as Koda reads it.", content, { around });
}

async function dateTime(plugin: KodaApp): Promise<CliOutcome> {
  const content = await readTool(plugin, "get_datetime", {}, "reading the clock");
  return readAnswer("The date and time as Koda reads them.", content, {});
}

function modeParam(call: CliCall): ContextMode {
  const given = call.values.mode ?? "";
  const mode = AVAILABLE_MODES.find((m) => m === given);
  if (mode === undefined) throw new CliActionError("usage", `"${visibleLine(given, 40)}" is not a context mode`, `mode= is one of ${AVAILABLE_MODES.join(", ")}.`);
  return mode;
}

/** The switch of the context mode, planned (`apply` false) or done. */
function contextMode(plugin: KodaApp, call: CliCall, apply: boolean): CliOutcome {
  const mode = modeParam(call);
  if (plugin.needsVaultRag(mode)) {
    throw new CliActionError("refused", "the mode vault needs the plugin Vault Retrieval, which is not available", "Choose another mode, or enable Vault Retrieval.");
  }
  const previous = plugin.contextMode;
  if (previous === mode) {
    return { summary: `The context mode of this conversation is already ${mode}.`, effect: "unchanged", data: { mode, previous } };
  }
  if (apply) plugin.setContextMode(mode);
  return {
    summary: `${apply ? "Switched" : "Would switch"} the context mode of this conversation from ${previous} to ${mode}.`,
    effect: "changed",
    data: { mode, previous },
  };
}

/** A note for the context list of this conversation, planned (`apply` false) or added. */
function contextAdd(plugin: KodaApp, call: CliCall, apply: boolean): CliOutcome {
  const file = cliTargetNote(call);
  const before = plugin.contextManual;
  const planned = addPaths(before, [file.path]);
  const mode = plugin.contextMode;
  const sends = MODES_WITH_NOTE_TEXT.includes(mode);
  const data = { note: file.path, notes_in_list: planned.length, context_mode: mode, mode_sends_note_text: sends };
  const details = sends ? [] : [`The context mode is ${mode}: the text of added notes goes along in the modes ${MODES_WITH_NOTE_TEXT.join(", ")}.`];
  if (planned === before) return { summary: `${file.path} is already in the context list of this conversation.`, details, effect: "unchanged", data };
  if (apply) plugin.addContextPaths([file.path]);
  return { summary: `${apply ? "Added" : "Would add"} ${file.path} to the context list of this conversation.`, details, effect: "changed", data };
}

/** The actions of this plugin. */
export function kodaCliActions(plugin: KodaApp): CliAction[] {
  return [
    {
      name: "prompt",
      description: "Show the instructions Koda would send with the next question (rules, memory note, skills), as under \"Show active instructions\". Reads only; no model is called.",
      writes: false,
      run: () => showInstructions(plugin),
    },
    {
      name: "list",
      description: "List the notes of a folder and its subfolders, with the frontmatter fields you ask for (the list_notes tool of Koda; its text is in German). "
        + "The row limit of the settings applies; the first line says so when it cuts. Refused when the tool is switched off for Koda.",
      writes: false,
      scope: ["folder", "all"],
      params: [
        { name: "fields", value: "<name,name>", description: "Frontmatter fields to show for each note, separated by commas." },
        { name: "where", value: "<json>", description: `Only notes that meet all conditions, e.g. [{"field":"status","op":"=","value":"open"}]; op is one of ${WHERE_OPS.join(", ")}.` },
        { name: "direct", description: "Only the notes directly in the folder; its subfolders are named with their note counts." },
      ],
      run: (call) => listFolder(plugin, call),
    },
    {
      name: "read",
      description: "Read one note, .base or .canvas file (the read_note tool of Koda, long files are cut as for the model). Reads only. Refused when the tool is switched off for Koda.",
      writes: false,
      scope: ["path", "file"],
      run: (call) => readNote(plugin, call),
    },
    {
      name: "skill-read",
      description: "Read the instructions of one skill (the load_skill tool of Koda). Reads only; a skill that is switched off is not shown.",
      writes: false,
      params: [{ name: "name", value: "<skill>", description: "Name of the skill, without a path.", required: true }],
      run: (call) => readSkill(plugin, call),
    },
    {
      name: "workspace",
      description: "Show what Koda reads of the workspace: active note with its properties, selection, lines around the cursor, open tabs (the get_workspace tool; its text is in German). Reads only.",
      writes: false,
      params: [{ name: "around", value: "<lines>", description: "Lines above and below the cursor, 0 to 200; default 20." }],
      run: (call) => workspaceReport(plugin, call),
    },
    {
      name: "datetime",
      description: "Show the date and time Koda works with (the get_datetime tool). Reads only.",
      writes: false,
      run: () => dateTime(plugin),
    },
    {
      name: "context-mode",
      description: "Set which context goes along with the next question of the current conversation. Plugin state only; nothing is sent and no note is touched.",
      writes: true,
      dryRun: true,
      stateOnly: true,
      params: [{ name: "mode", value: "<mode>", description: `One of ${AVAILABLE_MODES.join(", ")}.`, required: true }],
      preview: (call) => contextMode(plugin, call, false),
      run: (call) => contextMode(plugin, call, true),
    },
    {
      name: "context-add",
      description: "Add one note to the context list of the current conversation, as \"Add a note to the context\" does. Plugin state only; nothing is sent until a question is asked in Obsidian.",
      writes: true,
      dryRun: true,
      stateOnly: true,
      scope: ["path", "file"],
      preview: (call) => contextAdd(plugin, call, false),
      run: (call) => contextAdd(plugin, call, true),
    },
  ];
}
