// vendored from obsidian-kit@0.151.0, src/apps/koda-agent/obsidian/retrieval.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import type { RetrievalApi } from "../core/tools/retrieval";
import { readPluginApi } from "../../../kit-obsidian/plugin-api";

/** Version, gegen die Koda gebaut ist. Meldet vault-rag eine andere, wird die API
 *  ignoriert statt geraten — genau dafuer traegt sie die Nummer. */
const SUPPORTED_API_VERSION = 1;
const PLUGIN_ID = "vault-retrieval";

/**
 * Liest vault-rags oeffentliche API defensiv aus dem Plugin-Register.
 *
 * Bewusst bei JEDEM Aufruf statt einmal beim Laden: vault-rag kann zur Laufzeit
 * aktiviert oder deaktiviert werden, und der Zugriff ist nur ein Objekt-Lookup.
 * Der Register-Zugriff liegt im Kit (`readPluginApi`): ein fehlendes Zwischenglied
 * ergibt `null` statt einer Ausnahme mitten im Tool-Lauf.
 */
export function readRetrievalApi(app: unknown): RetrievalApi | null {
  return readPluginApi(app, PLUGIN_ID, isRetrievalApi);
}

/** Version und Form pruefen, nicht nur Vorhandensein: ein halb initialisiertes oder fremdes Objekt unter demselben Schluessel darf nicht bis in einen Tool-Aufruf durchrutschen. */
function isRetrievalApi(x: unknown): x is RetrievalApi {
  const api = x as RetrievalApi | null | undefined;
  return !!api && api.apiVersion === SUPPORTED_API_VERSION
    && typeof api.status === "function"
    && typeof api.search === "function"
    && typeof api.related === "function";
}
