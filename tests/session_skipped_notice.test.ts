/** Unlesbare Einträge im Gesprächsprotokoll werden dem Nutzer gemeldet: beim Start (`current.jsonl`) und beim Öffnen eines alten Chats. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import KodaPlugin from "../src/main";
import { KODA_LOG_PAYLOAD } from "../src/core/memory/koda-archive";
import { Notice, makeFakeApp } from "./vendor/kit/obsidian-mock";

const frage = { role: "user", content: "Hallo" };

function makePlugin(current: string | null): KodaPlugin {
  const app = makeFakeApp();
  app.vault.adapter.exists = async (p: string) => current !== null && p.endsWith("current.jsonl");
  app.vault.adapter.read = async () => current ?? "";
  app.vault.adapter.append = async () => undefined;
  app.vault.adapter.write = async () => undefined;
  const plugin = new KodaPlugin(app, { id: "koda-agent", name: "Koda", version: "0.0.0", author: "Jay", minAppVersion: "1.0.0", description: "Test-Manifest" });
  (plugin as any).registerBasesView = () => true;
  (plugin as any).views = () => []; // der Kit-Mock belegt `views` auf dem Plugin selbst; Ansichten spielen hier keine Rolle
  return plugin;
}

const skippedNotices = (): string[] => Notice.instances.map((n) => String(n.message)).filter((m) => m.includes("could not be read"));

describe("Meldung bei unlesbaren Einträgen", () => {
  beforeEach(() => { Notice.instances.length = 0; vi.spyOn(console, "warn").mockImplementation(() => {}); vi.stubGlobal("window", globalThis); });
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

  it("beim Start: die Zahl steht in der Meldung, das Gespräch lädt", async () => {
    const plugin = makePlugin(`{kaputt}\n${JSON.stringify(frage)}\nnull\n`);
    await plugin.onload();
    expect(plugin.chatLog).toEqual([frage]);
    expect(skippedNotices()).toEqual([expect.stringContaining("2")]);
  });

  it("beim Start mit heiler Datei: keine Meldung", async () => {
    const plugin = makePlugin(`${JSON.stringify(frage)}\n`);
    await plugin.onload();
    expect(skippedNotices()).toEqual([]);
  });

  it("beim Öffnen eines alten Chats", async () => {
    const plugin = makePlugin(null);
    await plugin.onload();
    (plugin as any).syncAll = () => undefined;
    const record = { payloadType: KODA_LOG_PAYLOAD, created: "2026-11-01T10:00:00.000Z", payload: [frage, { kaputt: 1 }] };
    await (plugin as any).loadArchived(record, { name: "x.json" });
    expect(plugin.chatLog).toEqual([frage]);
    expect(skippedNotices()).toEqual([expect.stringContaining("1")]);
  });
});
