/** Die Vault-Vorschau im Kontext-Tab hängt am Entwurf: entprellt, und mit dem Schliessen der Ansicht (wie mit dem Senden) ist der offene Aufruf verworfen. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import KodaPlugin from "../src/main";
import { KodaView } from "../src/obsidian/view";
import { WorkspaceLeaf, makeFakeApp } from "./vendor/kit/obsidian-mock";

async function openView(): Promise<{ view: any; plugin: any; queries: string[]; type: (v: string) => void }> {
  const app = makeFakeApp();
  const plugin: any = new KodaPlugin(app, { id: "koda-agent", name: "Koda", version: "0.0.0", author: "Jay", minAppVersion: "1.0.0", description: "Test-Manifest" });
  plugin.registerBasesView = () => true;
  plugin.views = () => [];
  await plugin.onload();
  const queries: string[] = [];
  plugin.setContextQuery = (q: string) => { queries.push(q); };
  plugin.ask = async () => undefined;
  const view: any = new KodaView(new (WorkspaceLeaf as any)(), plugin);
  view.app = app;
  view.addChild = (c: unknown) => c;
  view.removeChild = (c: unknown) => c;
  view.renderLog = () => undefined;
  view.paintStatus = () => undefined;
  await view.onOpen();
  const type = (v: string): void => { view.inputEl.value = v; view.inputEl.dispatchEvent({ type: "input" }); };
  return { view, plugin, queries, type };
}

describe("entprellte Kontext-Frage der Ansicht", () => {
  beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal("window", globalThis); });
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

  it("meldet nach 400 ms Ruhe einmal den letzten Stand", async () => {
    const { queries, type } = await openView();
    type("ab");
    await vi.advanceTimersByTimeAsync(399);
    type("abc");
    await vi.advanceTimersByTimeAsync(399);
    expect(queries).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(queries).toEqual(["abc"]);
  });

  it("Schliessen verwirft den offenen Aufruf (der Text selbst bleibt als Entwurf)", async () => {
    const { view, plugin, queries, type } = await openView();
    type("ungesendet");
    await view.onClose();
    await vi.advanceTimersByTimeAsync(1000);
    expect(queries).toEqual([]);
    expect(plugin.draft).toBe("ungesendet");
  });

  it("Senden verwirft den offenen Aufruf: danach steht nur die leere Frage", async () => {
    const { view, queries, type } = await openView();
    type("Frage");
    view.send();
    await vi.advanceTimersByTimeAsync(1000);
    expect(queries).toEqual([""]);
  });
});
