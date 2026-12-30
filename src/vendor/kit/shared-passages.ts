// vendored from obsidian-kit@0.173.0, src/pure/shared-passages.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import type { TextRange } from "./range-after-edit";

/** Which passages of a text also stand in a source, and where?
 *
 *  Asked when a text was put somewhere (an input field, a note) and a person may have cut it, shortened it or written around it before it moves on: does what arrives still carry a piece of it?
 *  A passage is a run of at least `words` consecutive words, compared without case, punctuation, Markdown marks and line breaks. A source with fewer words counts as a whole, one without any word by its characters.
 *  Han, Kana and the scripts of South-East Asia write no spaces: there every character is a word of its own.
 *
 *  Few words find a shortened piece but also a common phrase, many words the reverse; the caller decides which mistake is worse. */
const WORD = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]\p{M}*|(?:(?![\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}])[\p{L}\p{N}\p{M}])+/gu;
interface Word extends TextRange { readonly text: string }
const wordsOf = (text: string): Word[] => [...text.matchAll(WORD)].map((m) => ({ text: m[0].normalize("NFC").toLowerCase(), from: m.index, to: m.index + m[0].length }));

/** The passages in the order of `text`, none overlapping, each with the number of its words. */
export function sharedPassages(text: string, source: string, words: number): (TextRange & { readonly words: number })[] {
  const from = wordsOf(source);
  if (from.length === 0) { const mark = source.trim(), at = mark === "" ? -1 : text.indexOf(mark); return at === -1 ? [] : [{ from: at, to: at + mark.length, words: 0 }]; }
  const into = wordsOf(text), size = Math.max(1, Math.min(Math.floor(words) || 1, from.length));
  if (into.length < size) return [];
  const run = (list: Word[], i: number): string => list.slice(i, i + size).map((w) => w.text).join(" ");
  const known = new Set<string>();
  for (let i = 0; i + size <= from.length; i++) known.add(run(from, i));
  const found: { first: number; last: number }[] = [];
  for (let i = 0; i + size <= into.length; i++) {
    if (!known.has(run(into, i))) continue;
    const before = found.at(-1);
    if (before !== undefined && i <= before.last) before.last = i + size - 1;
    else found.push({ first: i, last: i + size - 1 });
  }
  return found.flatMap(({ first, last }) => {
    const start = into[first], end = into[last];
    return start === undefined || end === undefined ? [] : [{ from: start.from, to: end.to, words: last - first + 1 }];
  });
}

/** The lines of a text that stand in the source word for word, however short: a list whose lines somebody rearranged, a few words copied out of it. A number in front of a line does not count. */
export function sharedLines(text: string, source: string): (TextRange & { readonly words: number })[] {
  const known = ` ${wordsOf(source).map((w) => w.text).join(" ")} `;
  return [...text.matchAll(/[^\n]+/g)].flatMap((line) => {
    const words = wordsOf(line[0]);
    if (words.length > 1 && /^\s*\d+[.)]\s/.test(line[0])) words.shift();
    const first = words[0], last = words.at(-1);
    if (first === undefined || last === undefined || !known.includes(` ${words.map((w) => w.text).join(" ")} `)) return [];
    return [{ from: line.index + first.from, to: line.index + last.to, words: words.length }];
  });
}
