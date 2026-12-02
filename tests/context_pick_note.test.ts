/** „+ Notiz…“: der Auswahldialog (Kit `pickNote`) bietet Markdown-Notizen an und trägt die gewählte in die manuelle Kontextliste ein. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import KodaPlugin from "../src/main";
import { FuzzySuggestModal, TFile, makeFakeApp } from "./vendor/kit/obsidian-mock";

function makePlugin(paths: string[]): KodaPlugin {
  const app = makeFakeApp();
  const files = paths.map((p) => new TFile(p));
  app.vault.getFiles = () => files;
  app.vault.getMarkdownFiles = () => files.filter((f) => f.extension === "md");
  const plugin = new KodaPlugin(app, { id: "koda", name: "Koda", version: "0.0.0", author: "Jay", minAppVersion: "1.0.0", description: "Test-Manifest" });
  (plugin as any).views = () => []; // der Kit-Mock belegt `views` auf dem Plugin selbst; die Ansicht ist hier ohne Belang
  return plugin;
}

const dialog = (): any => (FuzzySuggestModal as any).__instance;

describe("addContextNote", () => {
  beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal("window", globalThis); });
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

  it("bietet nur Markdown-Notizen an, beschriftet mit dem Pfad", () => {
    const plugin = makePlugin(["A/eins.md", "A/bild.png", "zwei.md"]);
    plugin.addContextNote();
    const d = dialog();
    expect(d.getItems().map((f: TFile) => d.getItemText(f))).toEqual(["A/eins.md", "zwei.md"]);
  });

  it("trägt die gewählte Notiz mit ihrem Pfad ein, auch wenn Obsidian vorher schliesst", async () => {
    const plugin = makePlugin(["A/eins.md"]);
    plugin.addContextNote();
    const d = dialog();
    d.__close();
    d.__choose(d.getItems()[0]);
    await vi.runAllTimersAsync();
    expect(plugin.contextManual).toEqual(["A/eins.md"]);
  });

  it("ein Abbruch trägt nichts ein", async () => {
    const plugin = makePlugin(["A/eins.md"]);
    plugin.addContextNote();
    dialog().__close();
    await vi.runAllTimersAsync();
    expect(plugin.contextManual).toEqual([]);
  });
});
