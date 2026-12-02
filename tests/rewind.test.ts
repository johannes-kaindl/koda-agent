/** Eigene Nachricht kopieren und bearbeiten: der Kern (wo endet der Verlauf), die Ansicht (Knöpfe, Rückfrage, Eingabe) und das Plugin (Speicher, Verlaufsablage). */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import KodaPlugin from "../src/main";
import { KodaView } from "../src/obsidian/view";
import { rewindBefore } from "../src/core/chat/rewind";
import type { LogEntry } from "../src/core/agent/types";
import { WorkspaceLeaf, makeFakeApp } from "./vendor/kit/obsidian-mock";

const frage1: LogEntry = { role: "user", content: "erste" };
const antwort1: LogEntry = { role: "assistant", content: "A1" };
const frage2: LogEntry = { role: "user", content: "zweite" };
const antwort2: LogEntry = { role: "assistant", content: "A2" };
const log: LogEntry[] = [frage1, antwort1, frage2, antwort2];

describe("rewindBefore", () => {
  it("endet vor der Nachricht und zählt, was außer ihr verloren geht", () => {
    expect(rewindBefore(log, frage2)).toEqual({ head: [frage1, antwort1], text: "zweite", dropped: 1 });
    expect(rewindBefore(log, frage1)).toEqual({ head: [], text: "erste", dropped: 3 });
    expect(rewindBefore([frage1], frage1)).toEqual({ head: [], text: "erste", dropped: 0 });
  });

  it("nimmt nur eigene Nachrichten, die noch im Verlauf stehen", () => {
    expect(rewindBefore(log, antwort1)).toBeNull();
    expect(rewindBefore(log, { role: "user", content: "erste" })).toBeNull();
    expect(rewindBefore(log, { kind: "error", at: "x", text: "y" })).toBeNull();
  });

  it("verändert den Verlauf nicht", () => {
    rewindBefore(log, frage1);
    expect(log).toHaveLength(4);
  });
});

async function plugin(): Promise<any> {
  const app = makeFakeApp();
  const p: any = new KodaPlugin(app, { id: "koda-agent", name: "Koda", version: "0.0.0", author: "Jay", minAppVersion: "1.0.0", description: "Test-Manifest" });
  p.registerBasesView = () => true;
  p.views = () => [];
  await p.onload();
  p.chatLog = [...log];
  return p;
}

describe("Plugin.rewindChat", () => {
  beforeEach(() => { vi.stubGlobal("window", globalThis); });
  afterEach(() => { vi.unstubAllGlobals(); });

  it("kürzt Verlauf und Speicher, beginnt eine neue Ablage-Datei und liefert den Text", async () => {
    const p = await plugin();
    const gespeichert: LogEntry[][] = [];
    p.store.replace = async (msgs: LogEntry[]) => { gespeichert.push([...msgs]); };
    const reset = vi.spyOn(p.convo, "reset");
    expect(await p.rewindChat(frage2)).toBe("zweite");
    expect(p.chatLog).toEqual([frage1, antwort1]);
    expect(gespeichert).toEqual([[frage1, antwort1]]);
    expect(reset).toHaveBeenCalledTimes(1);
  });

  it("legt bei eingeschaltetem Verlauf zuerst den alten Stand ab; scheitert das, bleibt alles stehen", async () => {
    const p = await plugin();
    p.archiveOn = () => true;
    p.convo.needsSave = () => true;
    p.persistConvo = async () => false;
    const replace = vi.fn(async () => undefined);
    p.store.replace = replace;
    expect(await p.rewindChat(frage2)).toBeNull();
    expect(p.chatLog).toHaveLength(4);
    expect(replace).not.toHaveBeenCalled();
    const reihenfolge: string[] = [];
    p.persistConvo = async () => { reihenfolge.push(`ablegen:${p.chatLog.length}`); return true; };
    p.store.replace = async () => { reihenfolge.push("speichern"); };
    expect(await p.rewindChat(frage2)).toBe("zweite");
    expect(reihenfolge).toEqual(["ablegen:4", "speichern"]);
  });

  it("tut im Lauf nichts", async () => {
    const p = await plugin();
    p.busy = true;
    expect(await p.rewindChat(frage2)).toBeNull();
    expect(p.chatLog).toHaveLength(4);
  });

  it("ein Fehler beim Speichern lässt den Verlauf stehen und gibt die Sperre frei", async () => {
    const p = await plugin();
    p.store.replace = async () => { throw new Error("Platte voll"); };
    expect(await p.rewindChat(frage2)).toBeNull();
    expect(p.chatLog).toHaveLength(4);
    expect(p.busy).toBe(false);
  });
});

async function view(p: any): Promise<any> {
  const v: any = new KodaView(new (WorkspaceLeaf as any)(), p);
  v.app = p.app;
  v.addChild = (c: unknown) => c;
  v.removeChild = (c: unknown) => c;
  v.paintStatus = () => undefined;
  v.renderMarkdownInto = async () => undefined;
  v.renderLog = () => undefined;
  await v.onOpen();
  delete v.renderLog;
  v.logEl.scrollTo = () => undefined;
  return v;
}

const finde = (el: any, cls: string): any[] => Array.from(el.querySelectorAll(`.${cls}`));

describe("Knöpfe an der eigenen Nachricht", () => {
  beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal("window", globalThis); });
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

  it("jede eigene Nachricht trägt Kopieren und Bearbeiten, und die Blase behält ihren reinen Text", async () => {
    const p = await plugin();
    const v = await view(p);
    v.renderLog();
    expect(finde(v.logEl, "koda-copy-own")).toHaveLength(2);
    expect(finde(v.logEl, "koda-edit")).toHaveLength(2);
    expect(finde(v.logEl, "koda-user").map((e) => e.textContent)).toEqual(["erste", "zweite"]);
  });

  it("Bearbeiten legt den Text in die Eingabe; ohne Verlust und leere Eingabe fragt nichts", async () => {
    const p = await plugin();
    p.chatLog = [frage1];
    p.store.replace = async () => undefined;
    const v = await view(p);
    v.confirmEdit = vi.fn(async () => true);
    await v.editMessage(frage1);
    expect(v.confirmEdit).not.toHaveBeenCalled();
    expect(v.inputEl.value).toBe("erste");
    expect(p.chatLog).toEqual([]);
  });

  it("gehen Antworten verloren oder steht Anderes in der Eingabe, fragt es; ein Nein lässt alles stehen", async () => {
    const p = await plugin();
    p.store.replace = async () => undefined;
    const v = await view(p);
    v.inputEl.value = "Entwurf";
    v.confirmEdit = vi.fn(async () => false);
    await v.editMessage(frage2);
    expect(v.confirmEdit).toHaveBeenCalledWith({ losesAnswers: true, replacesDraft: true });
    expect(p.chatLog).toHaveLength(4);
    expect(v.inputEl.value).toBe("Entwurf");
  });
});
