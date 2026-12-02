/** Änderungen unter `Arbeiten/` und `Skills/` im Koda-Ordner (Kit `watchFolder`): gebündelt, einmal je Schub, nie für fremde Ordner. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import KodaPlugin from "../src/main";
import { makeFakeApp } from "./vendor/kit/obsidian-mock";

async function start(kodaFolder = "Koda"): Promise<{ plugin: any; emit: (event: string, path: string, oldPath?: string) => void; reads: { arbeiten: number; skills: number } }> {
  const app = makeFakeApp();
  const handlers: Record<string, ((...a: any[]) => void)[]> = {};
  const on = (name: string, cb: (...a: any[]) => void): { id: string } => { (handlers[name] ??= []).push(cb); return { id: name }; };
  app.vault.on = on;
  app.metadataCache.on = on;
  const plugin: any = new KodaPlugin(app, { id: "koda-agent", name: "Koda", version: "0.0.0", author: "Jay", minAppVersion: "1.0.0", description: "Test-Manifest" });
  plugin.registerBasesView = () => true;
  plugin.views = () => [];
  plugin.loadData = async () => ({ kodaFolder });
  await plugin.onload();
  await vi.advanceTimersByTimeAsync(1000);
  const reads = { arbeiten: 0, skills: 0 };
  plugin.refreshArbeiten = () => { reads.arbeiten++; };
  plugin.readSkills = async () => { reads.skills++; return { selection: { loaded: [] }, failed: [] }; };
  plugin.syncAll = () => undefined;
  const emit = (event: string, path: string, oldPath?: string): void => { for (const h of handlers[event] ?? []) h({ path }, oldPath); };
  return { plugin, emit, reads };
}

describe("Koda-Ordner beobachten", () => {
  beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal("window", globalThis); });
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

  it("ein Schub aus mehreren Aenderungen liest einmal", async () => {
    const { emit, reads } = await start();
    emit("changed", "Koda/Arbeiten/a.md");
    emit("changed", "Koda/Arbeiten/b.md");
    emit("delete", "koda/skills/x.md");
    expect(reads).toEqual({ arbeiten: 0, skills: 0 });
    await vi.advanceTimersByTimeAsync(300);
    expect(reads).toEqual({ arbeiten: 1, skills: 1 });
  });

  it("ein Wegschieben zaehlt ueber den alten Pfad", async () => {
    const { emit, reads } = await start();
    emit("rename", "Archiv/x.md", "Koda/Skills/x.md");
    await vi.advanceTimersByTimeAsync(300);
    expect(reads).toEqual({ arbeiten: 0, skills: 1 });
  });

  it("fremde Ordner loesen nichts aus, auch nicht `modify` oder `create`", async () => {
    const { emit, reads } = await start();
    emit("changed", "Koda2/Skills/x.md");
    emit("delete", "Notizen/Arbeiten/a.md");
    emit("modify", "Koda/Skills/x.md");
    emit("create", "Koda/Skills/x.md");
    await vi.advanceTimersByTimeAsync(1000);
    expect(reads).toEqual({ arbeiten: 0, skills: 0 });
  });

  it("ein leerer Koda-Ordner beobachtet weiter `Arbeiten/` in der Vault-Wurzel", async () => {
    const { emit, reads } = await start("");
    emit("changed", "Arbeiten/a.md");
    await vi.advanceTimersByTimeAsync(300);
    expect(reads).toEqual({ arbeiten: 1, skills: 0 });
  });
});
