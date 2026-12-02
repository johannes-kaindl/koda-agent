import { SessionStore, parseLog, serializeLine, type SessionSink } from "../src/core/memory/session";
import type { ChatMessage, CompactionRecord } from "../src/core/agent/types";

function memSink(): SessionSink & { files: Map<string, string> } {
  const files = new Map<string, string>();
  return {
    files,
    read: async (p) => files.get(p) ?? null,
    write: async (p, d) => void files.set(p, d),
    append: async (p, d) => void files.set(p, (files.get(p) ?? "") + d),
  };
}

const msg: ChatMessage = { role: "user", content: "Hallo" };

describe("serialize/parse", () => {
  it("Roundtrip inkl. toolCalls und toolCallId", () => {
    const m: ChatMessage = { role: "assistant", content: "", toolCalls: [{ id: "c1", name: "read_note", arguments: "{}" }] };
    expect(parseLog(serializeLine(m) + serializeLine({ role: "tool", content: "x", toolCallId: "c1" })).rows).toEqual([
      m, { role: "tool", content: "x", toolCallId: "c1" },
    ]);
  });
  it("kaputte Zeilen werden uebersprungen statt alles zu verlieren, und gemeldet (CORE-DATA-01)", () => {
    const r = parseLog('{kaputt}\n' + serializeLine(msg) + 'null\n{"kind":"error","at":"x"}\n');
    expect(r.rows).toEqual([msg]);
    expect(r.issues.map((i) => [i.line, i.kind])).toEqual([[1, "invalid-json"], [3, "rejected"], [4, "rejected"]]);
  });
  it("ein Zeilentrenner U+2028 im Text reisst die Zeile nicht auf", () => {
    const m: ChatMessage = { role: "user", content: "a\u2028b" };
    expect(serializeLine(m)).not.toContain("\u2028");
    expect(parseLog(serializeLine(m)).rows).toEqual([m]);
  });
});

describe("SessionStore", () => {
  it("load auf leerem Store liefert []", async () => {
    const store = new SessionStore(memSink(), "sessions");
    expect((await store.load()).entries).toEqual([]);
  });
  it("appendMessages + load ist der Roundtrip", async () => {
    const sink = memSink();
    const store = new SessionStore(sink, "sessions");
    await store.appendMessages([msg, { role: "assistant", content: "Hi" }]);
    expect((await store.load()).entries).toHaveLength(2);
  });
  it("startNew leert current und legt nichts mehr nach archive.jsonl (das übernimmt der Verlauf im Vault)", async () => {
    const sink = memSink();
    const store = new SessionStore(sink, "sessions");
    await store.appendMessages([msg]);
    await store.startNew();
    expect((await store.load()).entries).toEqual([]);
    expect(sink.files.has("sessions/archive.jsonl")).toBe(false);
  });
  it("startNew lässt eine vorhandene archive.jsonl aus älteren Versionen unangetastet", async () => {
    const sink = memSink();
    sink.files.set("sessions/archive.jsonl", "ALT\n");
    const store = new SessionStore(sink, "sessions");
    await store.appendMessages([msg]);
    await store.startNew();
    expect(sink.files.get("sessions/archive.jsonl")).toBe("ALT\n");
  });
  it("replace ersetzt das laufende Gespräch (ein geöffneter alter Chat überlebt einen Neustart)", async () => {
    const store = new SessionStore(memSink(), "sessions");
    await store.appendMessages([msg]);
    await store.replace([{ role: "user", content: "alt" }, { role: "assistant", content: "antwort" }]);
    expect((await store.load()).entries).toEqual([{ role: "user", content: "alt" }, { role: "assistant", content: "antwort" }]);
  });
});

describe("CompactionRecord im JSONL", () => {
  const rec: CompactionRecord = { kind: "compaction", stage: 1, at: "2026-08-18T20:00:00.000Z", keepToolResults: 3, stats: { stubbed: 2, bytes: 4096 } };
  const rec2: CompactionRecord = { kind: "compaction", stage: 2, at: "2026-08-18T20:01:00.000Z", keepToolResults: 3, summary: "Bisher: A gelesen.", turns: 2, stats: { stubbed: 0, bytes: 900 } };

  it("Roundtrip Record neben Nachrichten, Reihenfolge bleibt", () => {
    const text = serializeLine(msg) + serializeLine(rec) + serializeLine({ role: "assistant", content: "Hi" }) + serializeLine(rec2);
    expect(parseLog(text).rows).toEqual([msg, rec, { role: "assistant", content: "Hi" }, rec2]);
  });
  it("Record ohne gueltige stage wird uebersprungen, kostet nur die Zeile", () => {
    const text = '{"kind":"compaction","stage":9}\n' + serializeLine(msg);
    expect(parseLog(text).rows).toEqual([msg]);
  });
  it("Store persistiert Records ueber appendMessages + load", async () => {
    const store = new SessionStore(memSink(), "sessions");
    await store.appendMessages([msg, rec]);
    expect((await store.load()).entries).toEqual([msg, rec]);
  });
});

describe("SessionStore: unlesbare Zeilen im Gesprächsprotokoll", () => {
  it("load meldet die Zahl, laedt den Rest und protokolliert ohne Gespraechsinhalt", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const sink = memSink();
      sink.files.set("sessions/current.jsonl", "{geheim}\n" + serializeLine(msg) + '{"foo":1}\n');
      const r = await new SessionStore(sink, "sessions").load();
      expect(r).toEqual({ entries: [msg], skipped: 2 });
      expect(warnSpy).toHaveBeenCalledTimes(1);
      expect(JSON.stringify(warnSpy.mock.calls)).not.toContain("geheim");
    } finally {
      warnSpy.mockRestore();
    }
  });
  it("eine heile Datei meldet nichts", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const sink = memSink();
      sink.files.set("sessions/current.jsonl", serializeLine(msg));
      expect((await new SessionStore(sink, "sessions").load()).skipped).toBe(0);
      expect(warnSpy).not.toHaveBeenCalled();
    } finally {
      warnSpy.mockRestore();
    }
  });
  it("nach einem abgebrochenen Anhaengen klebt die naechste Nachricht nicht an der halben Zeile", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const sink = memSink();
      sink.files.set("sessions/current.jsonl", serializeLine(msg) + '{"role":"assis');
      const store = new SessionStore(sink, "sessions");
      expect((await store.load()).skipped).toBe(1);
      await store.appendMessages([{ role: "assistant", content: "neu" }]);
      expect((await store.load()).entries).toEqual([msg, { role: "assistant", content: "neu" }]);
    } finally {
      warnSpy.mockRestore();
    }
  });
});

describe("SessionStore Fehlerpfade (swallow vs. propagate)", () => {
  it("appendMessages schluckt einen Append-Fehler (Telemetrie darf den Run nicht kippen)", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const sink: SessionSink = {
        read: async () => null,
        write: async () => {},
        append: async () => { throw new Error("disk full"); },
      };
      const store = new SessionStore(sink, "sessions");
      await expect(store.appendMessages([msg])).resolves.toBeUndefined();
      expect(warnSpy).toHaveBeenCalled();
    } finally {
      warnSpy.mockRestore();
    }
  });

  it("startNew wirft weiter, wenn das Leeren von current fehlschlaegt", async () => {
    const sink: SessionSink = {
      read: async () => serializeLine(msg),
      write: async () => { throw new Error("write failed"); },
      append: async () => {},
    };
    const store = new SessionStore(sink, "sessions");
    await expect(store.startNew()).rejects.toThrow("write failed");
  });
});

describe("Kontextfeld im JSONL", () => {
  const ctx = { mode: "workspace" as const, items: [{ source: "active" as const, path: "A.md", kind: "pointer" as const, chars: 20 }], text: "[Arbeitskontext · Arbeitsplatz]\nAktive Notiz: A.md" };
  it("ueberlebt den Roundtrip an einer Nutzer-Nachricht", () => {
    const m: ChatMessage = { role: "user", content: "Frage", context: ctx };
    expect(parseLog(serializeLine(m)).rows).toEqual([m]);
  });
  it("ein kaputtes Feld kostet das Feld, nicht die Nachricht", () => {
    const line = JSON.stringify({ role: "user", content: "Frage", context: { mode: "off", items: "x" } }) + "\n";
    expect(parseLog(line).rows).toEqual([{ role: "user", content: "Frage" }]);
  });
});

describe("ErrorRecord im JSONL (gescheiterte Anfrage)", () => {
  const rec = { kind: "error" as const, at: "2026-10-14T19:00:00.000Z", text: "Endpunkt nicht erreichbar" };
  it("Roundtrip", () => {
    expect(parseLog(serializeLine(msg) + serializeLine(rec)).rows).toEqual([msg, rec]);
  });
  it("eine kaputte Fehler-Marke (ohne Text) kostet die Marke, nicht die Session", () => {
    expect(parseLog(JSON.stringify({ kind: "error", at: "x" }) + "\n" + serializeLine(msg)).rows).toEqual([msg]);
  });
});
