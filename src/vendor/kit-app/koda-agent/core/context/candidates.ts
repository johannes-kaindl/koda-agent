// vendored from obsidian-kit@0.149.0, src/apps/koda-agent/core/context/candidates.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/* Welche Notizen ein Modus anbietet — ohne Inhalte, ohne IO. Pure.
 *
 * Reihenfolge (Spec E3: „Quelle, dann Ebene, dann Pfad"): aktive Notiz · Manuelles ·
 * Tabs · Links · Backlinks. Vault: aktiv · Manuelles · Treffer. Notiz: … · Backlinks ·
 * semantische Nachbarn (Quelle `related`, ohne Ebene — sie haben keine). Innerhalb einer Gruppe bleibt die Eingangsreihenfolge stehen —
 * bei Tabs ist das die Reihenfolge des Workspace, und die ist selbst eine Aussage
 * („was liegt links, was rechts"), die eine alphabetische Sortierung zerstoeren wuerde.
 * Deterministisch ist sie trotzdem: sie kommt aus dem Snapshot, nicht aus einer Menge. */
import type { LinkPort, WorkspaceSnapshot } from "./ports";
import type { Candidate } from "./select";

export interface CandidateInput {
  mode: "note" | "tabs" | "vault";
  snap: WorkspaceSnapshot;
  links: LinkPort;
  /** Ebenen fuer Links und Backlinks (Einstellung `contextLinkDepth`). Nur im Modus Notiz. */
  linkDepth: number;
  /** Vom Nutzer hinzugefuegte Pfade, in der Reihenfolge des Hinzufuegens. */
  manual: readonly string[];
  /** Pfade aus vault-rag (`semantic.ts`): im Modus Vault die Treffer zur Frage, im Modus
   *  Notiz die Nachbarn der aktiven Notiz. Reihenfolge der API — Koda sortiert nicht um. */
  semantic?: readonly string[];
  /** Zeilenpfade aus Bases-Schnappschuessen mit Uebergabeform notes/both (`basePaths`). */
  basePaths?: readonly string[];
}

export function collectCandidates(input: CandidateInput): Candidate[] {
  const out: Candidate[] = [];
  const gesehen = new Set<string>();
  const nimm = (c: Candidate): void => {
    if (gesehen.has(c.path)) return;
    gesehen.add(c.path);
    out.push(c);
  };

  const aktiv = input.snap.active;
  if (aktiv !== null) nimm({ source: "active", path: aktiv.path });

  // Manuelles vor Automatischem: es ist die einzige Quelle, die der Nutzer ausdruecklich
  // gewaehlt hat — bei knappem Budget soll sie nicht hinter einer Link-Ebene anstehen.
  for (const p of input.manual) nimm({ source: "manual", path: p });

  // Bases nach Manuellem: ebenfalls vom Nutzer gewaehlt (per „Als Kontext uebernehmen"),
  // aber ueber einen Filter statt einzeln — Einzelwahl gewinnt bei knappem Budget.
  for (const p of input.basePaths ?? []) nimm({ source: "base", path: p });

  if (input.mode === "tabs") {
    for (const tab of input.snap.tabs) nimm({ source: "tab", path: tab.path });
    return out;
  }

  if (input.mode === "vault") {
    for (const p of input.semantic ?? []) nimm({ source: "vault", path: p });
    return out;
  }

  if (aktiv === null) return out;

  // Breitensuche. `grenze` ist die Ebene, deren Nachbarn als naechstes drankommen; die
  // Quelle (link/backlink) stammt aus der ERSTEN Entdeckung und bleibt danach stehen —
  // auf Ebene 2 waere sie ohnehin nicht mehr eindeutig.
  //
  // `gesehen` entscheidet, ob ein Knoten eingesammelt wird (das macht `nimm`); `expandiert`
  // entscheidet getrennt davon, ob ein Knoten schon als Startpunkt der naechsten Ebene diente.
  // Ein manuell hinzugefuegter Zwischenknoten ist zwar schon in `gesehen` (er behaelt seine
  // Quelle „manual" und bekommt keine `depth`), aber noch nicht `expandiert` — seine eigenen
  // Nachbarn muessen trotzdem gefunden werden, sonst verkuerzt eine manuelle Ergaenzung die
  // Link-Nachbarschaft. Die aktive Notiz startet vorbelegt in `expandiert`, damit sie nicht
  // ueber einen Backlink-Umweg erneut expandiert wird und die Suche im Kreis liefe.
  let grenze: string[] = [aktiv.path];
  const expandiert = new Set<string>([aktiv.path]);
  for (let ebene = 1; ebene <= input.linkDepth; ebene++) {
    const naechste: string[] = [];
    for (const p of grenze) {
      for (const ziel of input.links.outgoing(p)) {
        nimm({ source: "link", path: ziel, depth: ebene });
        if (!expandiert.has(ziel)) {
          expandiert.add(ziel);
          naechste.push(ziel);
        }
      }
    }
    for (const p of grenze) {
      for (const quelle of input.links.backlinks(p)) {
        nimm({ source: "backlink", path: quelle, depth: ebene });
        if (!expandiert.has(quelle)) {
          expandiert.add(quelle);
          naechste.push(quelle);
        }
      }
    }
    grenze = naechste;
    if (grenze.length === 0) break;
  }
  // Semantische Nachbarn zuletzt: sie sind eine Zugabe zur Link-Nachbarschaft. Ein Pfad, den
  // die Breitensuche schon gefunden hat, behaelt seine Link-Quelle — `nimm` entdoppelt.
  for (const p of input.semantic ?? []) nimm({ source: "related", path: p });
  return out;
}
