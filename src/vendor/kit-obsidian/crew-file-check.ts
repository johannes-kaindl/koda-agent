// vendored from obsidian-kit@0.169.0, src/obsidian/crew-file-check.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
// Prüft eine gerade geschriebene Crew-Datei über die Crews-API von vault-crews (Welle 50, BR-10; Vertrag `pure/vault-crews-source`: `crewFileKind`, `validate`, `template`).
//
// Für jedes Plugin, das Notizen an frei gewählte Orte schreibt (koda-agent als erster Konsument): Landet eine davon im Crew-Ordner, sagt vault-crews selbst, ob sie so laufen würde. Ob ein Pfad
// eine Crew-Datei ist, entscheidet allein vault-crews (der Ordner ist dort eine Einstellung), der Aufrufer rät nicht. Wie `crew-handover`: die Prüfung ist Zugewinn, keine Kopplung. Ohne vault-crews,
// ohne die Methoden (ältere Version), bei einem Wurf, einem Fehlerwert, einer unlesbaren Antwort oder nach Ablauf der Frist ist das Ergebnis `null`: niemand hat geprüft. `null` heißt nie „gültig“.

import { withTimeout, type TimeoutTimers } from "../kit/timeout";
import type { CrewFileKind, VaultCrewsApi } from "../kit/vault-crews-source";
import { readCrewsApi } from "./capability-apis";

export interface CrewFileReport {
  kind: CrewFileKind;
  valid: boolean;
  /** Anzeigetexte von vault-crews in der Sprache der Oberfläche; leer genau dann, wenn `valid`. */
  errors: string[];
  /** Vorlage für eine Datei dieser Art, nur bei einem Befund und nur, wenn vault-crews eine liefert. */
  template: string | null;
}

export interface CrewFileCheckOptions {
  timers: TimeoutTimers;
  /** Sprache der Vorlage; Vorgabe `en` wie im Vertrag. */
  lang?: "de" | "en";
  /** Längste Wartezeit; Vorgabe 5 s. vault-crews antwortet erst, wenn seine Crew-Liste steht, und der Aufrufer hat schon geschrieben. */
  timeoutMs?: number;
}

function kindOf(api: VaultCrewsApi, path: string): CrewFileKind | null {
  const kind: unknown = typeof api.crewFileKind === "function" ? api.crewFileKind(path) : null;
  return kind === "team" || kind === "agent" ? kind : null;
}

function templateOf(api: VaultCrewsApi, kind: CrewFileKind, lang: "de" | "en"): string | null {
  try {
    const text: unknown = typeof api.template === "function" ? api.template(kind, lang) : null;
    return typeof text === "string" && text.trim() !== "" ? text : null;
  } catch {
    return null;
  }
}

/** Prüft `file` (Vault-Pfad und der Text, der jetzt dort steht). `null`: keine Crew-Datei, oder niemand konnte prüfen. Wirft nie. */
export async function checkWrittenCrewFile(app: unknown, file: { path: string; content: string }, opts: CrewFileCheckOptions): Promise<CrewFileReport | null> {
  try {
    const api = readCrewsApi(app);
    if (api === null || typeof api.validate !== "function") return null;
    const kind = kindOf(api, file.path);
    if (kind === null) return null;
    const answer = await withTimeout<unknown>(Promise.resolve(api.validate({ kind, path: file.path, content: file.content })), opts.timeoutMs ?? 5000, opts.timers);
    if (answer.timedOut || answer.value === null || typeof answer.value !== "object") return null;
    const { valid, errors } = answer.value as { valid?: unknown; errors?: unknown };
    if (valid === true) return { kind, valid: true, errors: [], template: null };
    const texts = Array.isArray(errors) ? errors.filter((e): e is string => typeof e === "string" && e.trim() !== "") : [];
    // „Ungültig“ ohne einen einzigen Grund ist keine Auskunft, mit der jemand etwas anfangen kann, und ein Fehlerwert der API (`{ error }`) trägt beides nicht.
    if (valid !== false || texts.length === 0) return null;
    return { kind, valid: false, errors: texts, template: templateOf(api, kind, opts.lang ?? "en") };
  } catch {
    return null;
  }
}
