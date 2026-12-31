import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import KodaPlugin from "../src/main";
import { makeFakeApp } from "./vendor/kit/obsidian-mock";

const MANIFEST = JSON.parse(readFileSync("manifest.json", "utf8")) as { id: string };

/** Eine `data.json`, wie 0.44.1 sie speichert: alle 44 Schlüssel von damals, jeder Wert abseits der Vorgabe (ein auf die Vorgabe
 *  zurückgefallener Wert wäre sonst vom übernommenen nicht zu unterscheiden). Keine echten Schlüssel oder Adressen. */
const STORED_0_44_1: Record<string, unknown> = {
  endpoints: [{ url: "http://192.0.2.7:4321", model: "beispiel-modell" }],
  useEndpointManager: true,
  choice: { endpointId: "beispiel", model: "beispiel-modell" },
  suppressThinking: false,
  thinkingLevel: "high",
  kodaFolder: "Agent/Koda",
  maxRounds: 17,
  timeoutSec: 450,
  skillBudgetChars: 9000,
  skillHintInHistory: false,
  saveThinking: false,
  listNotesMaxRows: 220,
  imageMaxKb: 2048,
  textFallback: true,
  language: "de",
  openOnStartup: true,
  allowObsidianLinks: true,
  allowLocalImages: true,
  chatFolder: "Agent/Chats",
  chatKeep: 25,
  changeReview: "in-note",
  chatInputPosition: "top",
  enterSends: false,
  contextWindowTokens: 32768,
  compactAtPercent: 60,
  keepToolResults: 5,
  summarizeEnabled: false,
  summaryPercent: 15,
  contextModeDefault: "note",
  contextSelectionChars: 900,
  contextTabsMax: 20,
  contextFrontmatterChars: 450,
  contextBudgetChars: 40000,
  contextLinkDepth: 2,
  contextAutoK: 8,
  contextKeepChoices: false,
  contextSections: { tabs: false },
  systemPromptOverride: "Eigene Anweisung",
  toolsDisabled: ["move_note"],
  toolDescriptions: { read_note: "Eigene Beschreibung" },
};

async function load(stored: unknown): Promise<any> {
  const app: any = makeFakeApp();
  app.workspace.onLayoutReady = () => undefined;
  const plugin: any = new (KodaPlugin as any)(app, MANIFEST);
  plugin.registerBasesView = () => true; // der Kit-Mock kennt die Methode nicht, Obsidian schon
  plugin.storedData = structuredClone(stored);
  await plugin.onload();
  return plugin;
}

/** Erwarteter Stand nach dem Update: derselbe Bestand, `openOnStartup` unter dem neuen Namen, die gespeicherte Sprache entfällt (D1). */
function expectedAfterUpdate(): Record<string, unknown> {
  const { openOnStartup, language: _language, ...rest } = STORED_0_44_1;
  // `settingsLayout`, `libraryFolder`, `role` und `thinkingByModel` kamen in Welle 50 dazu, die Schreibfreigaben danach; ein älterer Bestand bekommt die Vorgaben.
  return { ...rest, openSidebarOnStartup: openOnStartup, settingsLayout: "jump", libraryFolder: "AI", role: "", thinkingByModel: {}, writeGrantVault: false, writeGrantFolders: [], localOnlyFolders: [] };
}

describe("Update von 0.44.1: data.json", () => {
  it("liest jeden Wert, openOnStartup kommt als openSidebarOnStartup an, und speichert einmal so zurück", async () => {
    const plugin = await load(STORED_0_44_1);
    expect(plugin.settings).toEqual(expectedAfterUpdate());
    expect(plugin.storedData).toEqual(expectedAfterUpdate());
  });

  it("ist nach dem zweiten Start unverändert", async () => {
    const first = await load(STORED_0_44_1);
    const second = await load(first.storedData);
    expect(second.settings).toEqual(expectedAfterUpdate());
  });

  it("übernimmt auch ein ausgeschaltetes openOnStartup und lässt einen schon gespeicherten neuen Wert gewinnen", async () => {
    expect((await load({ ...STORED_0_44_1, openOnStartup: false })).settings.openSidebarOnStartup).toBe(false);
    expect((await load({ ...STORED_0_44_1, openSidebarOnStartup: false })).settings.openSidebarOnStartup).toBe(false);
  });
});
