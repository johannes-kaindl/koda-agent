/** Persistenz der Endpunkt-Liste und der Manager-Wahl über echte Altformen von `data.json`: nichts, was gültig gespeichert ist, geht beim Laden verloren. */
import { describe, expect, it, vi } from "vitest";
import KodaPlugin from "../src/main";
import { Notice, makeFakeApp } from "./vendor/kit/obsidian-mock";
import { loadKodaSettings } from "../src/core/settings-migration";
import { DEFAULT_SETTINGS, validateKodaSettings } from "../src/core/settings-types";

const load = (raw: unknown) => loadKodaSettings(raw).settings;

describe("Altformen der Endpunkt-Liste", () => {
  it("die erste Form (0.1): Text-Einträge und das globale Modell", () => {
    const s = load({ endpoints: ["http://127.0.0.1:1234", " http://rechner:11434 ", ""], model: "qwen" });
    expect(s.endpoints).toEqual([{ url: "http://127.0.0.1:1234", model: "qwen" }, { url: "http://rechner:11434", model: "qwen" }]);
    expect("model" in s).toBe(false);
  });

  it("Zeilen mit Schlüssel-ID, Klartext-Schlüssel und eigenem Modell bleiben vollständig", () => {
    const endpoints = [
      { url: "http://a:1234", id: "e1", secretId: "koda-agent-endpoint-e1", model: "m1" },
      { url: "https://b.example", apiKey: "klartext-noch-nicht-umgezogen" },
    ];
    expect(load({ endpoints }).endpoints).toEqual(endpoints);
  });

  it("die Wahl am Endpoint Manager und der Schalter bleiben", () => {
    const s = load({ useEndpointManager: true, choice: { endpointId: "abc", model: "claude-sonnet" }, endpoints: [{ url: "http://a" }] });
    expect(s.useEndpointManager).toBe(true);
    expect(s.choice).toEqual({ endpointId: "abc", model: "claude-sonnet" });
  });

  it("fehlende Liste und frische Installation: die Vorgabe als eigene Kopie", () => {
    for (const raw of [null, {}, { endpoints: "http://x" }]) {
      const s = load(raw);
      expect(s.endpoints).toEqual([{ url: "http://127.0.0.1:1234" }]);
      expect(s.endpoints).not.toBe(DEFAULT_SETTINGS.endpoints);
      expect(s.endpoints[0]).not.toBe(DEFAULT_SETTINGS.endpoints[0]);
      expect(s.choice).toEqual({});
    }
  });

  it("eine vom Nutzer geleerte Liste bleibt leer", () => {
    expect(load({ endpoints: [] }).endpoints).toEqual([]);
  });

  it("ein zweites Laden des gespeicherten Standes ändert nichts", () => {
    const first = load({ endpoints: ["http://a"], model: "m", choice: { endpointId: "x" }, maxRounds: 12, kodaFolder: "KI" });
    expect(load(JSON.parse(JSON.stringify(first)))).toEqual(first);
    expect(validateKodaSettings(first)).toEqual(first);
  });
});

describe("verworfene Einträge werden gezählt", () => {
  it("ungültige Zeilen und eine Liste, die keine ist", () => {
    expect(loadKodaSettings({ endpoints: [{ url: "http://a" }, 42, { url: 7 }] }).dropped).toEqual(["endpoints", "endpoints"]);
    expect(loadKodaSettings({ endpoints: "http://x" }).dropped).toEqual(["endpoints"]);
  });

  it("heile, leere und fehlende Daten melden nichts, auch nicht bei einem fremden Schlüssel `request`", () => {
    for (const raw of [null, {}, { endpoints: [] }, { endpoints: ["", { url: " " }] }, { endpoints: [{ url: "http://a" }], request: { overrides: { x: 1 } } }]) {
      expect(loadKodaSettings(raw).dropped).toEqual([]);
    }
  });
});

describe("onload mit verworfenen Zeilen", () => {
  const start = async (data: unknown): Promise<{ saved: unknown[]; notices: string[] }> => {
    Notice.instances.length = 0;
    const plugin: any = new KodaPlugin(makeFakeApp(), { id: "koda-agent", name: "Koda", version: "0.0.0", author: "Jay", minAppVersion: "1.0.0", description: "Test-Manifest" });
    const saved: unknown[] = [];
    plugin.registerBasesView = () => true;
    plugin.views = () => [];
    plugin.loadData = async () => data;
    plugin.saveData = async (d: unknown) => { saved.push(d); };
    vi.stubGlobal("window", globalThis);
    try { await plugin.onload(); } finally { vi.unstubAllGlobals(); }
    return { saved, notices: Notice.instances.map((n) => String(n.message)).filter((m) => m.includes("Endpoint entries")) };
  };

  it("meldet sie und speichert nicht von sich aus, auch bei faelliger Modell-Migration", async () => {
    const r = await start({ model: "alt", endpoints: [{ url: "http://a" }, 42] });
    expect(r.notices).toEqual([expect.stringContaining("1")]);
    expect(r.saved).toEqual([]);
  });

  it("heile Altdaten: die Migration speichert einmal, ohne Meldung", async () => {
    const r = await start({ model: "alt", endpoints: [{ url: "http://a" }] });
    expect(r.notices).toEqual([]);
    expect(r.saved).toHaveLength(1);
  });
});
