/** Aktionen der Oberfläche, die auch ein Befehl sind: Auswahl zurücksetzen, Arbeit speichern (auch als neue), Base-Ansicht übernehmen. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import KodaPlugin from "../src/main";
import { makeFakeEl, makeFakeApp, Notice } from "./vendor/kit/obsidian-mock";

async function start(): Promise<{ plugin: any; app: any; cmd: (id: string) => any; factory: () => any }> {
  const app = makeFakeApp();
  const plugin: any = new KodaPlugin(app, { id: "koda-agent", name: "Koda", version: "0.0.0", author: "Jay", minAppVersion: "1.0.0", description: "Test-Manifest" });
  let registration: any = null;
  plugin.registerBasesView = (_type: string, reg: any) => { registration = reg; return true; };
  plugin.views = () => [];
  await plugin.onload();
  plugin.syncAll = () => undefined;
  const cmd = (id: string): any => plugin.commands.find((c: any) => c.id === id);
  return { plugin, app, cmd, factory: () => registration.factory };
}

describe("Befehle zu Aktionen der Oberfläche", () => {
  beforeEach(() => { Notice.instances.length = 0; vi.stubGlobal("window", globalThis); });
  afterEach(() => { vi.unstubAllGlobals(); });

  it("context-reset: nur mit etwas zum Zurücksetzen, und setzt dann zurück", async () => {
    const { plugin, cmd } = await start();
    expect(cmd("context-reset").checkCallback(true)).toBe(false);
    plugin.contextManual = ["A.md"];
    expect(cmd("context-reset").checkCallback(true)).toBe(true);
    expect(plugin.contextManual).toEqual(["A.md"]);
    cmd("context-reset").checkCallback(false);
    expect(plugin.contextManual).toEqual([]);
    plugin.contextOff.add("x");
    expect(cmd("context-reset").checkCallback(true)).toBe(true);
  });

  it("task-save: nur mit gewählter Arbeit, speichert und meldet es", async () => {
    const { plugin, cmd } = await start();
    expect(cmd("task-save").checkCallback(true)).toBe(false);
    plugin.currentArbeit = () => ({ name: "Inbox" });
    const save = vi.fn(async () => true);
    plugin.saveArbeit = save;
    expect(cmd("task-save").checkCallback(true)).toBe(true);
    expect(save).not.toHaveBeenCalled();
    cmd("task-save").checkCallback(false);
    expect(save).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => { expect(Notice.instances.map((n) => String(n.message)).join()).toContain("Inbox"); });
  });

  it("task-save-as: fragt über die Ansicht nach dem Namen", async () => {
    const { plugin, cmd } = await start();
    const ask = vi.fn();
    plugin.runInView = async (fn: (v: unknown) => Promise<void>) => fn({ askArbeitName: ask });
    cmd("task-save-as").callback();
    await Promise.resolve();
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it("bases-adopt: übernimmt die gezeigte Koda-Ansicht des zuletzt genutzten Tabs, sonst nicht verfügbar", async () => {
    const { plugin, app, cmd, factory } = await start();
    const host = makeFakeEl();
    const view: any = factory()({}, host);
    view.app = app; // setzt im echten Obsidian die Basisklasse
    let shown = true;
    app.workspace.getMostRecentLeaf = () => ({ view: { containerEl: { contains: () => shown } } });
    app.workspace.getActiveFile = () => ({ path: "T.base" });
    expect(cmd("bases-adopt").checkCallback(true)).toBe(false); // noch keine Daten
    view.config = { name: "Offen", getOrder: () => [], get: () => undefined, getDisplayName: () => "" };
    const entry = { file: { path: "A.md" }, getValue: () => null };
    view.data = { data: [entry], groupedData: [{ hasKey: () => false, entries: [entry] }] };
    expect(cmd("bases-adopt").checkCallback(true)).toBe(true);
    shown = false;
    expect(cmd("bases-adopt").checkCallback(true)).toBe(false);
    shown = true;
    cmd("bases-adopt").checkCallback(false);
    expect(plugin.contextBases.map((b: any) => b.id)).toEqual(["T.base · Offen"]);
    view.onunload();
    expect(cmd("bases-adopt").checkCallback(true)).toBe(false);
  });
});
