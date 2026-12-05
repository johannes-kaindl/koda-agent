// Koda — Einstieg. Das Plugin trägt nur Manifest, diese Verdrahtung und `styles.css`; alles andere ist die App `koda-agent` im obsidian-kit (`src/apps/koda-agent`), hier vendort nach `src/vendor/kit-app/koda-agent/`.
// Die App hängt ihre Naht (`SEAM` im Index: Felder und Methoden unter den alten Namen) an dieses Plugin-Objekt.
import { Plugin } from "obsidian";
import { mountKoda } from "./vendor/kit-app/koda-agent";

export default class KodaPlugin extends Plugin {
  async onload(): Promise<void> {
    await mountKoda(this);
  }
}
