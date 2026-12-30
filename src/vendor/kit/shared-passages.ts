// vendored from obsidian-kit@0.172.0, src/pure/shared-passages.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/** Which passages do two texts share?
 *
 *  Asked when a text was put somewhere (an input field, a note) and a person may have cut it, shortened it or written around it before it moves on: does what arrives still carry a piece of it, and of which source?
 *  A passage is a run of `words` consecutive words, compared without case, punctuation, Markdown marks and line breaks. A source with fewer words counts as a whole, one without any word by its characters.
 *  Han, Kana and the scripts of South-East Asia write no spaces: there every character is a word of its own.
 *
 *  Few words find a shortened piece but also a common phrase, many words the reverse; the caller decides which mistake is worse. With several sources, compare the sets: one whose passages are all among those of
 *  another source that has more is explained by that other one. */
const WORD = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]|[\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]\p{M}*|[\p{L}\p{N}\p{M}]+/gu;
const wordsOf = (text: string): string[] => text.normalize("NFC").toLowerCase().match(WORD) ?? [];

export function sharedPassages(text: string, source: string, words: number): ReadonlySet<string> {
  const from = wordsOf(source), into = wordsOf(text);
  if (from.length === 0) { const mark = source.trim(); return new Set(mark !== "" && text.includes(mark) ? [mark] : []); }
  const size = Math.max(1, Math.min(Math.floor(words) || 1, from.length));
  const runs = (list: string[]): string[] => list.slice(0, Math.max(0, list.length - size + 1)).map((_, i) => list.slice(i, i + size).join(" "));
  const known = new Set(runs(from));
  return new Set(runs(into).filter((r) => known.has(r)));
}
