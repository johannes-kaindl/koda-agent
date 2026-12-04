// The plugin's commands at the Obsidian CLI, wired through the real `onload` against the kit mock (`runCli` stands in for the CLI).
// The vault is invented. What only the real CLI can show is not claimed here.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import KodaPlugin from "../src/main";
import { cliState, kodaCliActions } from "../src/obsidian/cli";
import { registerCliActions } from "../src/vendor/kit-obsidian/cli-actions";
import { validateCliEnvelope, validateCliStatus } from "../src/vendor/kit/cli-contract";
import { Plugin, TFile, TFolder, makeFakeApp, runCli } from "./vendor/kit/obsidian-mock";

const MANIFEST = { id: "koda-agent", name: "Koda", version: "9.9.9", author: "x", minAppVersion: "1.0.0", description: "test" };
const ACTIONS = ["status", "prompt", "list", "context-mode", "context-add"];

const NOTES: Record<string, { body: string; frontmatter?: Record<string, unknown> }> = {
  "Koda/Memory.md": { body: "- 2026-01-01 the garden gate is green" },
  "shelf/Garden.md": { body: "text", frontmatter: { status: "open" } },
  "shelf/Shed.md": { body: "text", frontmatter: { status: "done" } },
  "shelf/deep/Seeds.md": { body: "text", frontmatter: { status: "open" } },
  "twin/a/Twin.md": { body: "a" },
  "twin/b/Twin.md": { body: "b" },
};

function vault() {
  const app = makeFakeApp();
  const entries = new Map<string, TFile | TFolder>();
  const root = new TFolder("/");
  const folderAt = (path: string): TFolder => {
    if (path === "") return root;
    const known = entries.get(path);
    if (known instanceof TFolder) return known;
    const folder = new TFolder(path);
    entries.set(path, folder);
    const parent = folderAt(path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "");
    folder.parent = parent;
    parent.children.push(folder);
    return folder;
  };
  for (const path of [...Object.keys(NOTES), "shelf/pic.png"]) {
    const file = new TFile(path);
    file.parent = folderAt(path.slice(0, path.lastIndexOf("/")));
    file.parent.children.push(file);
    entries.set(path, file);
  }
  const files = (): TFile[] => [...entries.values()].filter((e): e is TFile => e instanceof TFile);
  app.vault.getAbstractFileByPath.mockImplementation((p: string) => (p === "/" ? root : entries.get(p) ?? null));
  app.vault.getRoot.mockReturnValue(root);
  app.vault.getFiles.mockImplementation(files);
  app.vault.getMarkdownFiles.mockImplementation(() => files().filter((f) => f.extension === "md"));
  app.vault.getAllFolders.mockImplementation(() => [...entries.values()].filter((e): e is TFolder => e instanceof TFolder));
  app.vault.cachedRead.mockImplementation(async (f: TFile) => NOTES[f.path]?.body ?? "");
  app.metadataCache.getFileCache.mockImplementation((f: TFile) => ({ frontmatter: NOTES[f.path]?.frontmatter }));
  app.metadataCache.getFirstLinkpathDest.mockImplementation((name: string) => files().find((f) => f.basename === name || f.path === name) ?? null);
  const writes: string[] = [];
  for (const [owner, names] of [
    [app.vault, ["create", "createBinary", "createFolder", "modify", "append", "process", "delete", "trash", "rename"]],
    [app.vault.adapter, ["write", "writeBinary", "append", "mkdir", "remove", "rename"]],
    [app.fileManager, ["processFrontMatter", "renameFile", "trashFile"]],
  ] as const) {
    for (const name of names) (owner as Record<string, unknown>)[name] = async () => { writes.push(name); };
  }
  return { app, writes };
}

async function start(data: Record<string, unknown> = {}) {
  const { app, writes } = vault();
  const plugin: any = new KodaPlugin(app, MANIFEST);
  plugin.registerBasesView = () => true;
  plugin.loadData = async () => ({ kodaFolder: "Koda", ...data });
  plugin.saveData = async () => { writes.push("saveData"); };
  plugin.views = () => [];
  await plugin.onload();
  writes.length = 0;
  const call = async (command: string, params: Record<string, string> = {}): Promise<any> => {
    const answer = JSON.parse(await runCli(plugin, `koda-agent:${command}`, { format: "json", ...params }));
    expect(validateCliEnvelope(answer)).toEqual([]);
    return answer;
  };
  return { plugin, app, writes, call };
}

describe("koda-agent at the CLI", () => {
  beforeEach(() => { vi.stubGlobal("window", globalThis); });
  afterEach(() => { vi.unstubAllGlobals(); });

  it("registers the status command and the four actions without defects", async () => {
    const { plugin } = await start();
    expect(Object.keys(plugin.cliHandlers).sort()).toEqual(ACTIONS.map((a) => `koda-agent:${a}`).sort());
    const bare: any = new Plugin(makeFakeApp(), MANIFEST);
    const registered = registerCliActions(bare, kodaCliActions(plugin), { state: () => cliState(plugin) });
    expect(registered.defects).toEqual([]);
    expect(registered.commands).toHaveLength(ACTIONS.length);
  });

  it("registers nothing on an app without the API and loads all the same", async () => {
    const { app } = vault();
    const plugin: any = new KodaPlugin(app, MANIFEST);
    plugin.registerBasesView = () => true;
    plugin.registerCliHandler = undefined;
    plugin.views = () => [];
    await plugin.onload();
    expect(plugin.cliHandlers).toEqual({});
  });

  it("status shows switches and choices, never an address or a key", async () => {
    const { call, plugin } = await start({ endpoints: [{ url: "http://host.invalid:1/v1", apiKey: "sk-secret-value", model: "tiny" }] });
    const answer = await call("status");
    expect(validateCliStatus(answer)).toEqual([]);
    expect(answer.data.state).toMatchObject({ busy: false, context_mode: "workspace", context_notes_added: 0, list_notes_tool_on: true, koda_folder: "Koda", model: "tiny" });
    const raw = await runCli(plugin, "koda-agent:status", { format: "json" });
    expect(raw).not.toContain("sk-secret-value");
    expect(raw).not.toContain("host.invalid");
  });

  it.each(ACTIONS.slice(1))("%s: an unknown parameter is usage", async (action) => {
    const { call, writes, plugin } = await start();
    const answer = await call(action, { bogus: "1" });
    expect(answer.error.code).toBe("usage");
    expect(writes).toEqual([]);
    expect(plugin.contextManual).toEqual([]);
  });

  it("prompt shows the instructions with the memory note and writes nothing", async () => {
    const { call, writes } = await start();
    const answer = await call("prompt");
    expect(answer).toMatchObject({ ok: true, effect: "none" });
    expect(answer.data.instructions).toContain("the garden gate is green");
    expect(answer.data.characters).toBe(answer.data.instructions.length);
    expect(writes).toEqual([]);
  });

  it("list lists a folder with its subfolders and the fields asked for", async () => {
    const { call, writes } = await start();
    const answer = await call("list", { folder: "shelf", fields: "status" });
    expect(answer).toMatchObject({ ok: true, effect: "none", data: { folder: "shelf", recursive: true, fields: ["status"] } });
    expect(answer.data.listing).toContain("shelf/deep/Seeds.md");
    expect(answer.data.listing).toContain("status=done");
    expect(answer.data.listing).not.toContain("Twin.md");
    expect(writes).toEqual([]);
  });

  it("list: direct, where and all", async () => {
    const { call } = await start();
    const direct = await call("list", { folder: "shelf", direct: "true" });
    expect(direct.data.listing).not.toContain("shelf/deep/Seeds.md");
    const where = await call("list", { folder: "shelf", where: '[{"field":"status","op":"=","value":"open"}]' });
    expect(where.data.listing).toContain("shelf/deep/Seeds.md");
    expect(where.data.listing).not.toContain("Shed.md");
    const all = await call("list", { all: "true" });
    expect(all.data.folder).toBe("/");
    expect(all.data.listing).toContain("twin/b/Twin.md");
    const root = await call("list", { folder: "/" });
    expect(root.data.listing).toContain("twin/b/Twin.md");
  });

  it("list: its failures", async () => {
    const { call } = await start();
    expect((await call("list")).error.code).toBe("usage");
    expect((await call("list", { folder: "nowhere" })).error.code).toBe("not-found");
    expect((await call("list", { folder: "shelf/Garden.md" })).error.code).toBe("not-found");
    expect((await call("list", { folder: "shelf", where: "status=open" })).error.code).toBe("usage");
    expect((await call("list", { folder: "shelf", where: '[{"field":"status","op":"~"}]' })).error.code).toBe("usage");
  });

  it("list is refused when the tool is switched off for Koda", async () => {
    const { call } = await start({ toolsDisabled: ["list_notes"] });
    const answer = await call("list", { folder: "shelf" });
    expect(answer.error.code).toBe("refused");
    expect(answer.error.message).toContain("switched off");
  });

  it("context-mode: the dry run switches nothing, the run switches", async () => {
    const { call, plugin, writes } = await start();
    const dry = await call("context-mode", { mode: "tabs", "dry-run": "true" });
    expect(dry).toMatchObject({ ok: true, dry_run: true, effect: "none", planned: { effect: "changed" }, data: { mode: "tabs", previous: "workspace" } });
    expect(plugin.contextMode).toBe("workspace");
    const real = await call("context-mode", { mode: "tabs" });
    expect(real).toMatchObject({ ok: true, effect: "changed", state_only: true });
    expect(plugin.contextMode).toBe("tabs");
    expect((await call("context-mode", { mode: "tabs" })).effect).toBe("unchanged");
    expect(writes).toEqual([]);
  });

  it("context-mode: its failures", async () => {
    const { call, plugin } = await start();
    expect((await call("context-mode")).error.code).toBe("usage");
    expect((await call("context-mode", { mode: "everything" })).error.code).toBe("usage");
    expect((await call("context-mode", { mode: "vault" })).error.code).toBe("refused");
    expect((await call("context-mode", { mode: "vault", "dry-run": "true" })).error.code).toBe("refused");
    expect(plugin.contextMode).toBe("workspace");
  });

  it("context-add: the dry run adds nothing, the run adds one note", async () => {
    const { call, plugin, writes } = await start();
    const dry = await call("context-add", { path: "shelf/Garden.md", "dry-run": "true" });
    expect(dry).toMatchObject({ ok: true, dry_run: true, effect: "none", planned: { effect: "changed" } });
    expect(plugin.contextManual).toEqual([]);
    const real = await call("context-add", { file: "Garden" });
    expect(real).toMatchObject({ ok: true, effect: "changed", state_only: true, data: { note: "shelf/Garden.md", notes_in_list: 1, mode_sends_note_text: false } });
    expect(plugin.contextManual).toEqual(["shelf/Garden.md"]);
    expect((await call("context-add", { path: "shelf/Garden.md" })).effect).toBe("unchanged");
    await call("context-mode", { mode: "note" });
    expect((await call("context-add", { path: "shelf/Shed.md" })).data.mode_sends_note_text).toBe(true);
    expect(writes).toEqual([]);
  });

  it("context-add: its failures", async () => {
    const { call, plugin } = await start();
    expect((await call("context-add")).error.code).toBe("usage");
    expect((await call("context-add", { path: "shelf/Nothing.md" })).error.code).toBe("not-found");
    expect((await call("context-add", { path: "shelf/pic.png" })).error.code).toBe("usage");
    expect((await call("context-add", { file: "Twin" })).error.code).toBe("usage");
    expect(plugin.contextManual).toEqual([]);
  });
});
