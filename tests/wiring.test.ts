import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import KodaPlugin from "../src/main";
import { SEAM } from "../src/vendor/kit-app/koda-agent";
import { KODA_AGENT_CSS } from "../src/vendor/kit-app/koda-agent/css";
import { makeFakeApp } from "./vendor/kit/obsidian-mock";

const MANIFEST = JSON.parse(readFileSync("manifest.json", "utf8")) as { id: string };

async function load(): Promise<any> {
  const app: any = makeFakeApp();
  app.workspace.onLayoutReady = () => undefined;
  const plugin: any = new (KodaPlugin as any)(app, MANIFEST);
  plugin.registerBasesView = () => true; // der Kit-Mock kennt die Methode nicht, Obsidian schon
  await plugin.onload();
  return plugin;
}

describe("Verdrahtung: main.ts montiert die App aus dem Kit", () => {
  it("meldet Befehle, Einstellungs-Tab und CLI-Aktionen am Plugin an", async () => {
    const plugin = await load();
    const ids = plugin.commands.map((c: { id: string }) => c.id);
    expect(ids).toEqual(expect.arrayContaining(["open", "new-chat", "toggle-thinking", "bases-adopt"]));
    expect(plugin.settingTabs).toHaveLength(1);
    expect(Object.keys(plugin.cliHandlers).some((k) => k.startsWith(MANIFEST.id + ":"))).toBe(true);
  });

  it("legt die Naht der App unter den alten Namen ans Plugin-Objekt, lesend und schreibend", async () => {
    const plugin = await load();
    expect(SEAM).not.toContain("settingTab");
    for (const name of ["settings", "chatLog", "ask", "activateView", "session", "resolver"]) {
      expect(SEAM).toContain(name);
      expect(plugin[name]).not.toBeUndefined();
    }
    plugin.draft = "über die Naht";
    expect(plugin.draft).toBe("über die Naht");
    expect(plugin.contextMode).toBe("workspace");
  });

  it("styles.css ist die Kopie von KODA_AGENT_CSS (npm run styles)", () => {
    const css = readFileSync("styles.css", "utf8");
    expect(css.slice(css.indexOf("\n") + 1)).toBe(KODA_AGENT_CSS);
  });
});
