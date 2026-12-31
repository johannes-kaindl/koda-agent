// vendored from obsidian-kit@0.176.0, src/pure/withheld-folders.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/* Ordner, deren Notizen im eigenen Netz bleiben: was eine Adresse ist und was ein Pfad. Pure. `isOwnNetwork` trifft keine Vault-Annahme und kann nach code-kit. */
import { isInFolder } from "./folder-scope";
import { isLoopbackHost } from "./loopback";
import { normalizeRelPath, pathAfterRename } from "./rel-path";

/** Liegt die Adresse auf diesem Gerät oder im eigenen Netz (private IPv4-Bereiche, Tailscale-IPv4, Link-Local, IPv6 ULA, `.local` und die übrigen für Heimnetze reservierten
 *  Endungen)? Im Zweifel nein, auch bei einem Namen ohne Punkt: Er kann über eine Suchdomain überall hinzeigen. */
export function isOwnNetwork(url: string): boolean {
  let host: string;
  try {
    // Ohne Schema läse `URL` den Namen als Schema; die Endpunkt-Liste kennt auch „localhost:1234“.
    host = new URL(url.includes("://") ? url : `http://${url}`).hostname.toLowerCase().replace(/\.$/, "");
  } catch {
    return false;
  }
  if (isLoopbackHost(host)) return true;
  const v4 = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(host);
  if (v4 !== null) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    return a === 10 || a === 127 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254) || (a === 100 && b >= 64 && b <= 127);
  }
  if (host.startsWith("[")) return /^\[(f[cd][0-9a-f]{2}|fe[89ab][0-9a-f]):/.test(host);
  return /\.(local|localhost|lan|internal|home\.arpa)$/.test(host);
}

/** Ein Pfad, wie ihn die Umbenennungen nennen: ohne `./` und doppelte `/`, Umlaute zusammengesetzt. Was sich nicht so lesen lässt, bleibt, wie es ist. */
function plain(path: string): string {
  const read = normalizeRelPath(path, { absolute: "strip" });
  return (read.ok ? read.path : path).normalize("NFC");
}

/** Liegt die Notiz in einem gesperrten Ordner, früher oder nach den bekannten Umbenennungen heute? Dem Pfad fehlt der Zeitpunkt, und Namen kommen wieder
 *  („Unbenannt.md“): Jede Stelle der Liste kann der Anfang seiner Kette sein. Endet eine davon in einem gesperrten Ordner, gilt er als gesperrt. */
export function isWithheld(path: string, folders: readonly string[], renames: readonly { from: string; to: string }[] = []): boolean {
  if (folders.length === 0) return false;
  const names = new Set([plain(path)]);
  for (const { from, to } of renames) {
    let added: string[] | null = null;
    for (const name of names) {
      const moved = pathAfterRename(name, from, to);
      if (moved !== null) (added ??= []).push(moved);
    }
    for (const name of added ?? []) names.add(name);
  }
  return [...names].some((name) => folders.some((folder) => isInFolder(name, folder, { self: true, ignoreCase: true })));
}

/** Zieht `from` nach `to` um: Wo die gesperrten Ordner darin (oder `from` selbst) jetzt liegen, soweit noch nicht gesperrt. */
export function movedFolders(folders: readonly string[], from: string, to: string): string[] {
  const moved: string[] = [];
  for (const folder of folders) {
    const clean = plain(folder);
    if (!isInFolder(clean, from, { self: true, ignoreCase: true })) continue;
    const now = plain(to) + clean.slice(plain(from).length);
    if (![...folders, ...moved].some((f) => plain(f).toLowerCase() === now.toLowerCase())) moved.push(now);
  }
  return moved;
}

/** Nennt der Text einen gesperrten Ordner als Teil eines Pfads? Für Werkzeug-Ergebnisse ohne vollständige Trefferliste. */
export function namesFolder(text: string, folders: readonly string[]): boolean {
  const lower = text.normalize("NFC").toLowerCase();
  return folders.some((folder) => {
    const clean = folder.normalize("NFC").replace(/^\/+|\/+$/g, "").toLowerCase();
    return clean !== "" && lower.includes(`${clean}/`);
  });
}
