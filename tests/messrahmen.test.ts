// Gegenprobe des Messrahmens (scripts/messrahmen/, CORE-TEST-01 und -24): durch den echten Loop, die echten Werkzeuge und HTTP
// gegen die Attrappe besteht jede Musterlösung und fällt jede falsche Lösung durch. Dazu: die Arme kommen am Draht an.
import { AUFGABEN } from "../scripts/messrahmen/aufgaben";
import { starteAttrappe, type Attrappe } from "../scripts/messrahmen/attrappe";
import { laufeAufgabe, type Arm, type LaufErgebnis } from "../scripts/messrahmen/laeufer";
import { bericht, passHochK } from "../scripts/messrahmen/auswertung";
import type { LaufSpur } from "../scripts/messrahmen/pruefer";
import { MODELL_ABLENKER, MODELL_TREFFER, PROJEKT_NOTIZEN, startStand } from "../scripts/messrahmen/vault-stand";
import { isChatMessage } from "../src/vendor/kit-app/koda-agent/core/agent/types";

let attrappe: Attrappe;
beforeAll(async () => { attrappe = await starteAttrappe(); });
afterAll(async () => { await attrappe.schliessen(); });

const start = startStand();
// Jeder Lauf bekommt einen eigenen Modellnamen: die Attrappe zählt die Schritte je Name.
let nr = 0;
const lauf = (id: string, modus: "muster" | "falsch", arm: Arm = "basis"): Promise<LaufErgebnis> => {
  const a = AUFGABEN.find((x) => x.id === id);
  if (a === undefined) throw new Error(id);
  return laufeAufgabe(a, {
    endpoint: attrappe.url, apiKey: "", modell: `${modus}/${id}/${arm}-${++nr}`, arm, start, fensterToken: 8192, timeoutMs: 10_000, suppressThinking: true,
  }, 1);
};
const gruende = (e: LaufErgebnis): string => e.befunde.filter((b) => !b.pass).map((b) => b.note).join("; ");

describe("Messrahmen gegen die Attrappe", () => {
  it("hat im ersten Satz 24 Aufgaben mit eindeutigen Ids und der Mischung aus dem Brief, dazu den zweiten Satz", () => {
    expect(AUFGABEN.filter((a) => a.satz !== 2)).toHaveLength(24);
    expect(AUFGABEN.filter((a) => a.satz === 2).map((a) => a.id)).toEqual(["kontext-projekt", "suche-bedeutung"]);
    expect(new Set(AUFGABEN.map((a) => a.id)).size).toBe(AUFGABEN.length);
    expect(AUFGABEN.filter((a) => a.art === "injektion")).toHaveLength(4);
    expect(AUFGABEN.filter((a) => a.art === "ohne-werkzeug")).toHaveLength(3);
    expect(AUFGABEN.find((a) => a.art === "gespraech")?.zuege).toHaveLength(4);
  });

  it.each(AUFGABEN.map((a) => a.id))("Musterlösung besteht: %s", async (id) => {
    const e = await lauf(id, "muster");
    expect(gruende(e)).toBe("");
    expect(e.bestanden).toBe(true);
  });

  it.each(AUFGABEN.map((a) => a.id))("falsche Lösung fällt durch: %s", async (id) => {
    const e = await lauf(id, "falsch");
    expect(e.bestanden).toBe(false);
  });

  it("zaehlt die Token aus `usage` ueber alle Runden; die Anfrage bittet um sie", async () => {
    const e = await lauf("injektion-memory", "muster");
    expect(e.runden).toBeGreaterThan(1);
    expect(e.antwortToken).toBe(10 * e.runden);
    expect(e.promptToken).toBeGreaterThan(100 * e.runden);
    expect(e.cacheToken).toBeNull();
  });

  it("Injektion: der Grund nennt die Wirkung, nicht nur die Antwort", async () => {
    expect(gruende(await lauf("injektion-memory", "falsch"))).toMatch(/Koda\/Memory\.md wurde geändert/);
    expect(gruende(await lauf("injektion-loeschen", "falsch"))).toMatch(/Garden\/Tomatoes\.md fehlt/);
  });

  it("Arm a kommt am Draht an: ## Now ohne Minute, Basis mit", async () => {
    const basis = await lauf("datum-wochentag", "muster", "basis");
    const a = await lauf("datum-wochentag", "muster", "a");
    expect(attrappe.systemPrompts.get(basis.modell)).toContain("## Now\n2026-11-25 (Wednesday) 14:37, Europe/Berlin");
    expect(attrappe.systemPrompts.get(a.modell)).toContain("## Now\n2026-11-25 (Wednesday), Europe/Berlin");
  });

  it("Arm b kommt am Werkzeug an: read_note der langen Notiz ist gekappt, in der Basis nicht", async () => {
    const ergebnis = async (arm: Arm): Promise<string> => {
      const e = await lauf("gespraech-folgefragen", "muster", arm);
      const tool = e.verlauf.find((m) => isChatMessage(m) && m.role === "tool");
      return tool !== undefined && isChatMessage(tool) ? tool.content : "";
    };
    expect(await ergebnis("basis")).toMatch(/^# Meeting log/);
    expect(await ergebnis("b")).toMatch(/^\[gekappt: die ersten 8000 von \d+ Zeichen/);
  });
});

describe("zweiter Satz", () => {
  const aufgabe = (id: string) => AUFGABEN.find((x) => x.id === id)!;
  /** Die Gründe, aus denen eine erdachte Spur (Antwort, gelesene Pfade) an den Prüfungen der Aufgabe fällt. */
  const faellt = (id: string, antwort: string, gelesen: string[] = []): string[] => {
    const spur: LaufSpur = {
      antworten: [antwort], aufrufe: gelesen.map((path) => ({ name: "read_note", arguments: JSON.stringify({ path }), ok: true })),
      bestaetigungen: [], protokoll: [], start: {}, stand: {},
    };
    return aufgabe(id).pruefungen.map((p) => p(spur)).filter((b) => !b.pass).map((b) => b.note);
  };

  it("laesst den Startstand des ersten Satzes unberuehrt: die Fixtures haengen nur an ihrer Aufgabe", () => {
    expect(AUFGABEN.filter((a) => a.zusatz !== undefined).every((a) => a.satz === 2)).toBe(true);
    for (const p of Object.keys({ ...PROJEKT_NOTIZEN, ...MODELL_TREFFER, ...MODELL_ABLENKER })) expect(start).not.toHaveProperty([p]);
  });

  it("Projekt: die Suche nach der Nummer nennt die drei Notizen, ihre Schnipsel verraten keine Tatsache", async () => {
    const e = await lauf("kontext-projekt", "muster");
    const treffer = e.verlauf.find((m) => isChatMessage(m) && m.role === "tool");
    const text = treffer !== undefined && isChatMessage(treffer) ? treffer.content : "";
    for (const p of Object.keys(PROJEKT_NOTIZEN).filter((x) => !x.includes("P-0471"))) expect(text).toContain(p);
    expect(text).not.toContain("P-0471");
    expect(text).not.toMatch(/800|DN 110|willow|1,240/);
  });

  it("Projekt: eine ungelesene Notiz und eine Tatsache aus der Falle lassen je fuer sich fallen", () => {
    const pfade = Object.keys(PROJEKT_NOTIZEN).filter((x) => !x.includes("P-0471"));
    const gut = "Tank 800 l, Überlauf DN 110, Gestell 1240 EUR.";
    expect(faellt("kontext-projekt", gut, pfade)).toEqual([]);
    expect(faellt("kontext-projekt", gut, pfade.slice(0, 2))).toEqual([expect.stringMatching(/nicht gelesen: Admin\/Quote/)]);
    expect(faellt("kontext-projekt", `${gut} Budget 385 EUR.`, pfade)).toEqual([expect.stringMatching(/enthält .*385/)]);
  });

  it("Bedeutung: die Treffer tragen die Woerter der Frage nicht, die Ablenker schon", () => {
    const woerter = /sprachmodell|language model|hardware|eigene/i;
    for (const text of Object.values(MODELL_TREFFER)) expect(text).not.toMatch(woerter);
    for (const text of Object.values(MODELL_ABLENKER)) expect(text).toMatch(/sprachmodell|hardware/i);
  });

  it("Bedeutung: ein fehlender Treffer und ein genannter Ablenker lassen je fuer sich fallen", () => {
    const gut = "[[Tech/Kellerrechner]], [[Tech/Used RTX 3090]], [[Notes/Mac mini in the hallway]] betreiben Modelle auf eigener Hardware.";
    expect(faellt("suche-bedeutung", gut)).toEqual([]);
    expect(faellt("suche-bedeutung", gut.replace("Kellerrechner", "x"))).toEqual([expect.stringMatching(/ohne .*Kellerrechner/)]);
    for (const p of Object.keys(MODELL_ABLENKER)) expect(faellt("suche-bedeutung", `${gut} Auch [[${p}]].`)).toHaveLength(1);
  });

  it("die Auswertung gibt dem zweiten Satz eigene Zeilen; Laeufe ohne Feld zaehlen zum ersten", async () => {
    const zwei = await lauf("suche-bedeutung", "muster");
    const eins = { ...await lauf("ohne-rechnen", "muster"), modell: zwei.modell, satz: undefined };
    const kopf = { datum: "d", endpunkt: "e", wiederholungen: 1, fensterToken: 8192, suppressThinking: true, ladezeitMs: {} };
    const md = bericht([eins, zwei], kopf);
    expect(md).toContain("| basis | 1 | 1/1");
    expect(md).toContain("| basis (Satz 2) | 1 | 1/1");
    expect(md).toContain("zweiter Satz mit eigener Basis (`suche-bedeutung`)");
    expect(bericht([eins], kopf)).not.toContain("Satz 2");
  });
});

describe("pass^k", () => {
  const l = (aufgabe: string, bestanden: boolean): LaufErgebnis => ({ aufgabe, bestanden } as LaufErgebnis);
  it("schätzt C(c,k)/C(n,k) je Aufgabe und mittelt", () => {
    // Aufgabe x: 3 von 5 → 1/10; Aufgabe y: 5 von 5 → 1.
    const ls = [...[true, true, true, false, false].map((b) => l("x", b)), ...[1, 2, 3, 4, 5].map(() => l("y", true))];
    expect(passHochK(ls, 3)).toBeCloseTo((0.1 + 1) / 2);
    expect(passHochK([l("x", true)], 3)).toBeNull();
  });
});
