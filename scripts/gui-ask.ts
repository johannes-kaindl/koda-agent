/**
 * Praxistest-Treiber — stellt Koda im **laufenden** Obsidian eine echte Frage und misst,
 * WAS ER TUT (CORE-TEST-02 b).
 *
 * ## Warum er neben dem GUI-Smoke steht und nicht darin
 *
 * `gui-smoke.ts` prueft ausdruecklich nichts, was eine Modell-Antwort braucht: gemessen
 * am 2026-08-07 ist `qwen/qwen3.6-27b` ueber einem grossen Vault > 90 s stumm, bevor das
 * erste Token kommt — ein Pruefpunkt darauf waere langsam und nicht deterministisch.
 * Beides stimmt weiterhin. Aber genau dahinter liegt eine Klasse von Befunden, die sonst
 * niemand sieht: `VaultTools` haengt am Gespraech, nicht am Plugin-Objekt, und ob Koda ein
 * Werkzeug **waehlt**, entscheidet das Modell. Zwei Beispiele aus dem Betrieb:
 *
 * - 2026-08-14: Koda waehlte `list_notes` von selbst — bei einem Skill, der weiterhin
 *   `search_notes` + `read_note` vorschrieb. Das belegte die Lehre „ein Verbot wirkt, eine
 *   Anordnung nicht" und war mit keinem Unit-Test erreichbar.
 * - 2026-08-13: Die Schwelle der semantischen Suche (< 3 Volltext-Treffer) schnitt genau
 *   die thematischen Fragen ab, fuer die es den semantischen Weg gibt. Das Gate war gruen,
 *   der Smoke auch — sichtbar wurde es erst in einem echten Gespraech.
 *
 * Dieser Treiber ist also nicht die schnelle Variante des Smokes, sondern seine Ergaenzung:
 * langsam, nicht deterministisch, dafuer die einzige Messung von Kodas **Verhalten**.
 * Deshalb hat er auch keine Prueflisten-Semantik (n/n gruen), sondern gibt einen Bericht
 * aus. `--expect` ist ein Zusatz fuer gezielte Gegenproben, keine Testsuite.
 *
 * ## Die Messgroesse ist der Tool-Aufruf, nicht der Antworttext
 *
 * Ein Modell kann behaupten, etwas getan zu haben, ohne den Aufruf zu senden (gemessen
 * 2026-08-08, dort als Sampling-Varianz belegt). Der Bericht zeigt deshalb zuerst die
 * Aufrufe aus `chatLog` und erst danach die Prosa.
 *
 * Aus demselben Grund weist er **Verdichtungs-Marken** aus (`kind: "compaction"`): ab einer
 * Verdichtung sieht das Modell die Runden davor nur noch als Stub oder Zusammenfassung.
 * Ohne die Marke laese sich der Bericht so, als haette Koda den ganzen Verlauf vor Augen —
 * und ein spaeteres Neu-Lesen derselben Notiz saehe nach Verschwendung aus statt nach Folge.
 * Die Stufe-2-Zusammenfassung steht nur mit `--full` vollstaendig da; sie ist der Beleg
 * dafuer, WAS in die Verdichtung gerettet wurde.
 *
 * Seit Etappe 1 des Arbeitskontexts weist der Bericht je Nutzer-Nachricht den mitgesendeten
 * Block aus (`⊕`); ohne `--full` gekuerzt. Ohne diese Zeile waere der Praxistest blind fuer
 * den Kontext — ein `read_note` auf den richtigen Pfad liesse sich nicht von einem geratenen
 * unterscheiden.
 *
 * ## Nicht deterministisch — bewusst
 *
 * Zwei Laeufe derselben Frage koennen verschiedene Werkzeuge waehlen. Ein einzelner Lauf
 * belegt „Koda KANN das", nie „Koda TUT das immer". Fuer eine Aussage ueber Zuverlaessigkeit
 * gehoert der Lauf wiederholt (`--runs`), und selbst dann bleibt es eine Stichprobe.
 *
 * ## Voraussetzung
 *
 * Gefragt wird in einer **Zweitinstanz** mit eigenem Profil und eigenem Port (Rezept im Kopf von
 * `gui-smoke.ts`: Profil, `.asar`, `obsidian.json`, Lock je Port); die regulaere Instanz wird nie
 * angefasst und nie beendet. `--port` ist Pflicht (kein Standardport); den Port der eigenen Zweitinstanz nennt der Auftrag.
 * Das Modell (Endpunkt der Zeile im Staging-Vault) muss erreichbar sein; LM Studio auf :1234 ist
 * geteilt, vorher beim Master anmelden.
 *
 * ```bash
 * npm run gui:ask -- --port <PORT> --vault koda-agent --ask "Welche Notizen behandeln lokale KI-Modelle?"
 * npm run gui:ask -- --port <PORT> --vault koda-agent --ask "…" --expect "Lokale KI/" --expect "search_notes" --full
 * ```
 *
 * `--expect` prueft gegen den ganzen Verlauf — Tool-Ergebnis UND Antworttext. Es belegt
 * daher NICHT, dass ein Treffer aus dem Werkzeug stammt; ein Modell kann Pfade erfinden.
 * Der Arbeitskontext-Block ist ausgenommen: Eingaben werden nicht als Verhalten gemessen.
 * Wer das unterscheiden muss, liest mit `--full` das ungekuerzte Tool-Ergebnis.
 *
 * ⚠️ Nur Lesefragen ohne Aufsicht stellen. Will Koda ausserhalb des Koda-Ordners schreiben,
 * oeffnet sich das Bestaetigungs-Modal und wartet auf einen Menschen — der Treiber laeuft
 * dann in seine Zeitueberschreitung, ohne dass etwas kaputt waere.
 */

// Die CDP-Bruecke liegt seit 2026-08-16 zentral im Dach (tools/obsidian-cdp/) und wird
// importiert, nicht vendored — sie ist plugin-neutral. Fehlt das Dach (fremder
// Checkout), bricht esbuild beim Aufloesen ab: das ist die gewollte Meldung.
import { Cdp, attachTo, bereiteInstanzVor, requireVisible } from "../../../tools/obsidian-cdp/cdp.js";
import { errorMessage } from "../src/vendor/kit/error-message";

const PLUGIN_ID = "koda-agent";

/** Kodas interne Nachrichtenform (`src/vendor/kit-app/koda-agent/core/agent/types.ts`), soweit hier gebraucht. */
interface ToolCall { id: string; name: string; arguments: string }
interface ChatMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  toolCalls?: ToolCall[];
  toolCallId?: string;
  /** Das Denken der Antwort (Anzeige-Feld, `saveThinking`); die Messgroesse von `--level`. */
  thinking?: string;
  context?: { mode: string; items: { source: string; path: string }[]; text: string };
}

/** Verdichtungs-Marke (`CompactionRecord` in `src/vendor/kit-app/koda-agent/core/agent/types.ts`) — der zweite Shape
 *  im `chatLog` neben `ChatMessage`. Referenziert nichts: ihre POSITION im Verlauf sagt,
 *  was verdichtet wurde. Hier gespiegelt statt importiert, wie `ChatMessage` darueber. */
interface CompactionRecord {
  kind: "compaction";
  stage: 1 | 2;
  at: string;
  forced?: true;
  keepToolResults: number;
  summary?: string;
  turns?: number;
  stats: { stubbed: number; bytes: number };
}

type LogEntry = ChatMessage | CompactionRecord;

/** Eine Zeile Bericht je Schritt, den Koda tatsaechlich gegangen ist. */
interface Step {
  kind: "tool-call" | "tool-result" | "answer" | "compaction" | "context" | "thinking";
  label: string;
  body: string;
}

function clip(text: string, max: number): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length <= max ? flat : `${flat.slice(0, max)}…`;
}

/** Eine Marke je Verdichtung. Wortlaut bewusst nah an der Marke im Chat
 *  (`view.compaction.*`), damit Bericht und Fenster dasselbe Ereignis gleich benennen.
 *  Defensiv gelesen wie dort: `acceptLogEntry` prueft nur, DASS `stats` ein Objekt ist. */
function compactionStep(rec: CompactionRecord): Step {
  const forced = rec.forced === true ? ", erzwungen" : "";
  if (rec.stage === 1) {
    const kb = ((rec.stats?.bytes ?? 0) / 1024).toFixed(1);
    return { kind: "compaction", label: `Stufe 1: ${rec.stats?.stubbed ?? 0} Tool-Ergebnisse gekuerzt, ${kb} KB${forced}`, body: "" };
  }
  return { kind: "compaction", label: `Stufe 2: ${rec.turns ?? 0} Runden zusammengefasst${forced}`, body: rec.summary ?? "" };
}

/** `chatLog` → Bericht. Tool-Ergebnisse werden ihrem Aufruf ueber `toolCallId` zugeordnet,
 *  damit im Bericht „was wurde gefragt" und „was kam zurueck" beieinanderstehen. */
function toSteps(entries: LogEntry[]): Step[] {
  const nameById = new Map<string, string>();
  const steps: Step[] = [];
  for (const entry of entries) {
    if ((entry as CompactionRecord).kind === "compaction") {
      steps.push(compactionStep(entry as CompactionRecord));
      continue;
    }
    const m = entry as ChatMessage;
    if (m.role === "user" && m.context !== undefined) {
      const active = m.context.items.find((i) => i.source === "active")?.path ?? "(keine aktive Notiz)";
      steps.push({
        kind: "context",
        label: `${m.context.mode} · ${active} · ${m.context.items.length} Einträge · ${m.context.text.length} Zeichen`,
        body: m.context.text,
      });
    }
    if (m.role === "assistant") {
      for (const c of m.toolCalls ?? []) {
        nameById.set(c.id, c.name);
        steps.push({ kind: "tool-call", label: c.name, body: c.arguments });
      }
      if ((m.thinking ?? "").trim() !== "") steps.push({ kind: "thinking", label: `${(m.thinking ?? "").length} Zeichen`, body: m.thinking ?? "" });
      if (m.content.trim() !== "") steps.push({ kind: "answer", label: "Antwort", body: m.content });
    } else if (m.role === "tool") {
      const name = m.toolCallId === undefined ? "?" : nameById.get(m.toolCallId) ?? "?";
      steps.push({ kind: "tool-result", label: `↳ ${name}`, body: m.content });
    }
  }
  return steps;
}

async function runOnce(cdp: Cdp, question: string, timeoutMs: number, fresh: boolean): Promise<Step[]> {
  if (fresh) {
    await cdp.evaluate(`await app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}].newChat(); return true;`);
  }

  // Wie viele Nachrichten schon standen — der Bericht zeigt nur diesen Lauf.
  const before = await cdp.evaluate<number>(`
    return app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}].chatLog.length;
  `);

  // Bewusst OHNE await: `ask()` laeuft Minuten, ein `awaitPromise` liefe in das
  // CDP-Zeitlimit. Der Fortschritt wird stattdessen hier gepollt.
  const started = await cdp.evaluate<boolean>(`
    const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
    if (p.busy) return false;
    void p.ask(${JSON.stringify(question)});
    return true;
  `);
  if (!started) throw new Error("Koda war bereits beschaeftigt — laeuft im Fenster noch eine Antwort?");

  const deadline = Date.now() + timeoutMs;
  let lastCount = before;
  for (;;) {
    await new Promise((r) => setTimeout(r, 1000));
    const state = await cdp.evaluate<{ busy: boolean; count: number }>(`
      const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
      return { busy: p.busy, count: p.chatLog.length };
    `);
    // Ein Lebenszeichen je neuem Schritt: bei > 90 s Stille sieht ein stiller Treiber
    // aus wie ein haengender.
    if (state.count > lastCount) {
      lastCount = state.count;
      process.stdout.write(`  … ${state.count - before} Schritte\n`);
    }
    if (!state.busy) break;
    if (Date.now() > deadline) {
      await cdp.evaluate(`app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}].stopRun(); return true;`);
      throw new Error(
        `Zeitueberschreitung nach ${Math.round(timeoutMs / 1000)} s. Moegliche Ursachen: Modell-Endpunkt ` +
          `nicht erreichbar, oder ein Bestaetigungs-Modal wartet im Fenster auf einen Klick.`,
      );
    }
  }

  const messages = await cdp.evaluate<LogEntry[]>(`
    return JSON.parse(JSON.stringify(
      app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}].chatLog.slice(${before}),
    ));
  `);
  return toSteps(messages);
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const flag = (name: string): string | undefined => {
    const index = argv.indexOf(`--${name}`);
    return index === -1 ? undefined : argv[index + 1];
  };
  const all = (name: string): string[] => {
    const found: string[] = [];
    argv.forEach((a, i) => {
      if (a === `--${name}` && argv[i + 1] !== undefined) found.push(argv[i + 1]!);
    });
    return found;
  };

  const question = flag("ask");
  if (question === undefined || question.trim() === "") {
    console.error('Aufruf: npm run gui:ask -- --vault <name> --ask "<Frage>" [--expect <text>] [--runs N] [--level off|low|medium|high|xhigh|max] [--endpoint <url> --model <name>]');
    process.exit(2);
  }
  const port = Number(flag("port"));
  if (!Number.isInteger(port) || port < 1024 || port > 65535) {
    console.error("--port <1024-65535> ist Pflicht (kein Standardport: 9222 gehoert der regulaeren Instanz).");
    process.exit(2);
  }
  const vault = flag("vault");
  const timeoutMs = Number(flag("timeout") ?? 300) * 1000;
  const runs = Number(flag("runs") ?? 1);
  // Ohne `--full` sind Tool-Ergebnisse gekuerzt — bequem zu lesen, aber als BELEG wertlos:
  // gerade der Teil, der eine Gegenprobe traegt (welche Pfade kamen aus dem Werkzeug, welche
  // hat das Modell dazuerfunden?), steht meist hinter dem Schnitt. Bei einer Gegenprobe also
  // immer `--full` — der geklippte Bericht kann nur zeigen, DASS ein Werkzeug lief.
  const full = argv.includes("--full");
  const expects = all("expect");
  const fresh = !argv.includes("--keep-session");
  // `--level off|low|medium|high|xhigh|max`: stellt die Denkstufe wie das Dropdown der Modellzeile (Einstellungen `suppressThinking` und `thinkingLevel`), schaltet `saveThinking` an und stellt nach dem Lauf zurueck.
  // Gemessen wird das Denken der Antwort in Zeichen (Zeile „Denken“ im Bericht, Summe am Ende). Ein Messlauf je Stufe, Muster der vault-rag-Messung (gpt-oss: 55 gegen 41 Zeichen).
  const level = flag("level");
  // `--endpoint <url> --model <name>`: setzt die erste Endpunkt-Zeile fuer den Lauf (der Staging-Vault hat nach `--setup` keinen echten Endpunkt) und stellt sie danach zurueck.
  const endpoint = flag("endpoint");
  const modell = flag("model");
  const LEVELS = ["off", "low", "medium", "high", "xhigh", "max"];
  if (level !== undefined && !LEVELS.includes(level)) {
    console.error(`--level ${level} ist keine Stufe (${LEVELS.join(", ")}).`);
    process.exit(2);
  }

  console.log(`Praxistest — Obsidian auf Port ${port}`);
  // `attachTo` unterscheidet Haupt- und Einstellungen-Fenster an der Sache (nur das
  // Hauptfenster traegt einen Workspace), nicht am lokalisierten Fenstertitel.
  const cdp = await attachTo("workspace", port, vault);
  if (!cdp) {
    throw new Error(
      `Kein Obsidian-Hauptfenster auf Port ${port}` +
        (vault ? ` fuer Vault „${vault}"` : "") +
        ". Laeuft Obsidian mit --remote-debugging-port? (siehe Kopfkommentar)",
    );
  }
  try {
    // Ohne Fokus drosselt Chromium den Renderer — dieselbe Falle wie im GUI-Smoke.
    // `requireVisible` holt das Fenster selbst nach vorn und bricht mit
    // Handlungsanweisung ab, wenn das nicht reicht.
    await requireVisible(cdp);
    // `--bereite-vor`: frisches Profil (Vertrauensdialog, Restricted Mode, Plugin aktivieren, Sprache) wie die anderen Treiber; ohne den Schalter gilt die Instanz als vorbereitet.
    if (argv.includes("--bereite-vor")) {
      const vor = await bereiteInstanzVor(cdp, { pluginIds: [PLUGIN_ID], nurVault: vault, sprache: "en" });
      console.log(`Instanz vorbereitet: ${vor.hinweis}`);
    }

    const plugin = await cdp.evaluate<{ ok: boolean; version?: string; model?: string }>(`
      const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
      if (!p) return { ok: false };
      // Das Modell steht in der Zeile; ein globales Feld gibt es nicht mehr (Welle 17).
      const model = p.sentModel ? p.sentModel() : "";
      return { ok: true, version: p.manifest.version, model: model || "(keins gesetzt)" };
    `);
    if (!plugin.ok) throw new Error(`Plugin ${PLUGIN_ID} ist nicht aktiv. Erst deployen.`);
    console.log(`Vault: ${await cdp.evaluate<string>("return app.vault.getName();")}`);
    console.log(`Koda ${plugin.version} · Modell ${plugin.model}`);
    console.log(`Frage: ${question}\n`);
    let vorher: { suppress: boolean; level: string | null; save: boolean } | null = null;
    if (level !== undefined) {
      vorher = await cdp.evaluate<{ suppress: boolean; level: string | null; save: boolean }>(`
        const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
        const alt = { suppress: p.settings.suppressThinking, level: p.settings.thinkingLevel, save: p.settings.saveThinking };
        p.settings.suppressThinking = ${level === "off" ? "true" : "false"};
        p.settings.thinkingLevel = ${level === "off" ? "null" : JSON.stringify(level)};
        p.settings.saveThinking = true;
        await p.saveSettings();
        return alt;`);
      console.log(`Denkstufe: ${level} (vorher: ${vorher.suppress ? "aus" : "an"}, Stufe ${vorher.level ?? "Modellstandard"})\n`);
    }
    let endpunkteVorher: unknown = null;
    if (endpoint !== undefined) {
      endpunkteVorher = await cdp.evaluate<unknown>(`
        const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
        const alt = JSON.parse(JSON.stringify(p.settings.endpoints));
        p.settings.endpoints = [{ url: ${JSON.stringify(endpoint)}, model: ${JSON.stringify(modell ?? "")} }];
        p.resolver?.invalidate?.();
        await p.saveSettings();
        return alt;`);
      console.log(`Endpunkt: ${endpoint}${modell !== undefined ? ` · Modell ${modell}` : ""}\n`);
    }
    const denkzeichen: number[] = [];

    const seen: string[][] = [];
    for (let run = 1; run <= runs; run++) {
      if (runs > 1) console.log(`--- Lauf ${run}/${runs}`);
      const steps = await runOnce(cdp, question, timeoutMs, fresh);
      seen.push(steps.filter((s) => s.kind === "tool-call").map((s) => s.label));
      denkzeichen.push(steps.filter((s) => s.kind === "thinking").reduce((n, s) => n + s.body.length, 0));

      console.log("");
      // Der System-Prompt VOR den Werkzeug-Aufrufen: was gesendet wurde, nicht nur was
      // danach geschah. `lastSystemPrompt` ist `null`, solange in dieser Sitzung noch
      // nichts lief — die Abweichungs-Zeile kommt bewusst aus dem Einstellungswert, nicht
      // aus einem Textvergleich (der Auslieferungsstand selbst liegt hier nicht vor).
      const promptInfo = await cdp.evaluate<{ prompt: string | null; overridden: boolean }>(`
        const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
        return {
          prompt: p.lastSystemPrompt,
          overridden: (p.settings?.systemPromptOverride ?? "").trim() !== "",
        };
      `);
      if (promptInfo.prompt === null) {
        console.log("=== Aktiver System-Prompt: noch nichts gesendet ===");
      } else {
        const stand = promptInfo.overridden ? "abweichend vom Auslieferungsstand" : "Auslieferungsstand";
        console.log(`=== Aktiver System-Prompt (${promptInfo.prompt.length} Zeichen, ${stand}) ===`);
        console.log(full
          ? promptInfo.prompt
          : `${promptInfo.prompt.slice(0, 400)}${promptInfo.prompt.length > 400 ? "…" : ""}`);
      }
      console.log("");

      for (const s of steps) {
        if (s.kind === "tool-call") console.log(`  → ${s.label}(${clip(s.body, 160)})`);
        else if (s.kind === "tool-result") {
          console.log(full
            ? `    ${s.label}:\n${s.body.split("\n").map((l) => `      ${l}`).join("\n")}`
            : `    ${s.label}: ${clip(s.body, 400)}`);
        }
        else if (s.kind === "compaction") {
          console.log(`  ⇢ Verlauf verdichtet (${s.label})`);
          if (s.body !== "") {
            console.log(full
              ? s.body.split("\n").map((l) => `      ${l}`).join("\n")
              : `      ${clip(s.body, 400)}`);
          }
        }
        else if (s.kind === "thinking") {
          console.log(`  ∴ Denken (${s.label})`);
          console.log(full ? s.body.split("\n").map((l) => `      ${l}`).join("\n") : `      ${clip(s.body, 400)}`);
        }
        else if (s.kind === "context") {
          console.log(`  ⊕ Arbeitskontext (${s.label})`);
          console.log(full ? s.body.split("\n").map((l) => `      ${l}`).join("\n") : `      ${clip(s.body, 400)}`);
        }
        else console.log(`\n  Antwort:\n${s.body.split("\n").map((l) => `    ${l}`).join("\n")}`);
      }

      if (expects.length > 0) {
        // Gegen den GANZEN Verlauf geprueft, nicht nur gegen die Antwort: der Beleg fuer
        // einen Treffer steht im Tool-ERGEBNIS, auch wenn das Modell ihn spaeter unterschlaegt.
        // Der Arbeitskontext ist Eingabe, nicht Verhalten: ein --expect auf einen Pfad darf nicht
        // gruen werden, nur weil der Pfad im mitgesendeten Block steht.
        const haystack = steps.filter((s) => s.kind !== "context").map((s) => `${s.label} ${s.body}`).join("\n");
        console.log("");
        for (const e of expects) {
          const hit = haystack.includes(e);
          console.log(`  ${hit ? "✓" : "✗"} erwartet: ${e}`);
          if (!hit) process.exitCode = 1;
        }
      }
      console.log("");
    }

    console.log(`Denkzeichen je Lauf${level !== undefined ? ` (Stufe ${level})` : ""}: ${denkzeichen.join(", ")}`);
    if (endpunkteVorher !== null) {
      await cdp.evaluate(`
        const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
        p.settings.endpoints = ${JSON.stringify(endpunkteVorher)};
        p.resolver?.invalidate?.();
        await p.saveSettings();
        return true;`);
    }
    if (vorher !== null) {
      await cdp.evaluate(`
        const p = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
        p.settings.suppressThinking = ${JSON.stringify(vorher.suppress)};
        p.settings.thinkingLevel = ${JSON.stringify(vorher.level)};
        p.settings.saveThinking = ${JSON.stringify(vorher.save)};
        await p.saveSettings();
        return true;`);
    }
    if (runs > 1) {
      console.log("Werkzeugwahl je Lauf (nicht deterministisch — Stichprobe, kein Beweis):");
      seen.forEach((tools, i) => console.log(`  ${i + 1}: ${tools.join(", ") || "(keins)"}`));
    }
  } finally {
    cdp.close();
  }
}

main().catch((error: unknown) => {
  console.error(`\nFEHLER: ${errorMessage(error)}`);
  process.exit(1);
});
