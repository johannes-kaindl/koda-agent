// vendored from code-kit@0.152.0, src/ts/pure/external-refs.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
// Origin: written here for Koda (koda-agent, 2026-12-30): before a model's `.canvas` or `.base` file is written without a
// question, the host must know whether the file newly reaches out to the network (a link card, an image address, a Bases formula
// that draws HTML). Compare the result for the old and the new content; a new entry is a reason to ask.
//
// It answers "what could leave the machine", not "what will a renderer load": it errs towards listing. Entities, tabs and
// backslashes are read as a browser reads them (`decodeEntities` "html"), line breaks are dropped inside a quoted attribute
// value, and the web schemes count without `//` (Obsidian 1.16.2 loaded `http:host/x` from a canvas card, measured
// 2026-12-30). Not seen: an address put together from parts outside a Bases loading call.
import { decodeEntities } from "./decode-entities";

/** No lookbehind (iOS before 16.4 cannot compile it): the boundary is its own group. Every run of scheme characters is entered
 *  once, so a long run without `://` stays linear. An address ends at blank, quote, angle bracket or backtick only: what follows a
 *  `(` or `'` belongs to it and must change the result. */
const WITH_SCHEME = /(^|[^a-z0-9+.-])([a-z0-9+.-]*:\/\/[^\s"<>`]+)/gi;
/** `//host.tld…` without a scheme. Not behind a word, `:` or `/`: that is a path or the rest of an address above. */
const PROTOCOL_RELATIVE = /(^|[^\p{L}\p{N}_:/])(\/\/(?:[\p{L}\p{N}-]+\.)+[\p{L}\p{N}-]+[^\s"<>`]*)/gu;
/** The web schemes need no `//`: a browser reads `https:host` and `https:/host` as the same address. Prose such as "https: and"
 *  has a blank behind the colon. `file:` is left out, it is a common word in front of a colon. */
const WEB_SCHEME = /(^|[^a-z0-9+.-])((?:https?|wss?|ftp):\/*[^\s"'<>`/][^\s"<>`]*)/gi;
/** A quoted attribute value: a browser drops the line breaks in it before it reads an address. */
const ATTRIBUTE = /=\s*(?:"[^"]*"|'[^']*')/g;
/** Sentence and Markdown punctuation behind an address is not part of it. */
const TRAILING = new Set([")", "]", "}", "'", ".", ",", ";", ":", "!", "?"]);
/** Bases functions that load what their argument names; the argument may be put together at runtime. */
const LOADING_CALL = /(?:html|image)\s*\(/;

export interface ExternalRefsOptions {
  /** `false` for content that has no formulas (a canvas): "see the image (left)" is then plain text. Default `true`. */
  calls?: boolean;
}

function trimTail(address: string): string {
  let end = address.length;
  // An index scan: `/[…]+$/` is quadratic on a long run of punctuation that does not end the text.
  while (end > 0 && TRAILING.has(address.charAt(end - 1))) end--;
  return address.slice(0, end);
}

function collect(text: string, calls: boolean, found: Set<string>): void {
  if (calls && LOADING_CALL.test(text)) found.add(text);
  const read = decodeEntities(text, "html").replace(/\t/g, "").replace(ATTRIBUTE, (value) => value.replace(/[\r\n]/g, "")).replace(/\\/g, "/");
  for (const scheme of [WITH_SCHEME, WEB_SCHEME]) {
    for (const match of read.matchAll(scheme)) {
      const address = trimTail((match[2] ?? "").replace(/^[^a-z]+/i, ""));
      if (address !== "") found.add(address);
    }
  }
  for (const match of read.matchAll(PROTOCOL_RELATIVE)) found.add(trimTail(match[2] ?? ""));
}

/** The network addresses in all texts of a parsed value (keys included), and every whole text with a loading call. Unique and
 *  sorted. Every object is read once, so shared and self-containing values (YAML anchors) end. */
export function externalRefs(value: unknown, options: ExternalRefsOptions = {}): string[] {
  const calls = options.calls !== false;
  const found = new Set<string>();
  const seen = new Set<object>();
  const open: unknown[] = [value];
  while (open.length > 0) {
    const node = open.pop();
    if (typeof node === "string") collect(node, calls, found);
    else if (typeof node === "object" && node !== null && !seen.has(node)) {
      seen.add(node);
      for (const [key, child] of Object.entries(node)) {
        if (!Array.isArray(node)) collect(key, calls, found);
        open.push(child);
      }
    }
  }
  return [...found].sort();
}
