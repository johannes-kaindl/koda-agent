// vendored from obsidian-kit@0.162.3, src/obsidian/tasknotes-tool-provider.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/** Wirtsseite: die Anbieter nach dem Kit-Vertrag `tool-provider` plus TaskNotes, das den Vertrag nicht selbst erfüllt und deshalb adaptiert wird
 *  (`pure/tasknotes-provider`), weich gekoppelt und bei jedem Aufruf frisch gelesen. Gehoben aus app `koda-agent` (W48 F11). */
import type { ProviderOffer, ToolLang, ToolProviderApi } from "../kit/tool-provider";
import { createTaskNotesProvider, type TaskNotesProviderOptions } from "../kit/tasknotes-provider";
import { TASKNOTES_PLUGIN_ID } from "../kit/tasknotes-source";
import { readTaskNotesDirectApi } from "./capability-apis";
import { findToolProvider, readProviderOffers } from "./tool-providers";

const tasknotes = (app: unknown, options: TaskNotesProviderOptions): ToolProviderApi => createTaskNotesProvider(() => readTaskNotesDirectApi(app), options);

/** Alle Angebote: die Anbieter nach dem Kit-Vertrag, dann TaskNotes (adaptiert). Ein Plugin mit der Id `tasknotes`, das den Vertrag selbst erfüllt, gewinnt:
 *  sein Angebot steht schon in der Kit-Liste, und die Id wird nicht doppelt montiert. */
export function readOffersWithTaskNotes(app: unknown, lang: ToolLang, options: TaskNotesProviderOptions = {}): ProviderOffer[] {
  const kit = readProviderOffers(app, lang);
  if (kit.some((o) => o.id === TASKNOTES_PLUGIN_ID)) return kit;
  const tools = tasknotes(app, options).tools({ lang });
  return tools.length > 0 ? [...kit, { id: TASKNOTES_PLUGIN_ID, tools }] : kit;
}

/** Der Anbieter hinter einer Route (Id aus `MountedTools.routes`), frisch gelesen. */
export function findProviderWithTaskNotes(app: unknown, id: string, options: TaskNotesProviderOptions = {}): ToolProviderApi | null {
  const kit = findToolProvider(app, id);
  if (kit !== null || id !== TASKNOTES_PLUGIN_ID) return kit;
  return readTaskNotesDirectApi(app) === null ? null : tasknotes(app, options);
}
