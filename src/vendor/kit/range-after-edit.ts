// vendored from obsidian-kit@0.175.0, src/pure/range-after-edit.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/** Where does a marked stretch of a text lie after somebody edited the text?
 *
 *  An input field reports only its new value. One edit changes one place: What stands before and after it is the same in both values, so the place follows from the two texts alone, without a selection or an editor. */
export interface TextRange { readonly from: number; readonly to: number }

/** What an edit did: `removed` characters at `at` made way for `inserted`. */
export interface TextEdit { readonly at: number; readonly removed: number; readonly inserted: string }

export function editBetween(before: string, after: string): TextEdit {
  const most = Math.min(before.length, after.length);
  let head = 0, tail = 0;
  while (head < most && before[head] === after[head]) head++;
  while (tail < most && before[before.length - 1 - tail] === after[after.length - 1 - tail]) tail++;
  // Repeated characters fit on both sides. If one text ends with the whole other one, the change stands before it; otherwise the common beginning counts first.
  if (tail === most) head = 0;
  else tail = Math.min(tail, most - head);
  return { at: head, removed: before.length - head - tail, inserted: after.slice(head, after.length - tail) };
}

/** A letter of a word that can be cut in two. Scripts without spaces have none: There every character stands for itself. */
const LETTER = /(?![\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}])[\p{L}\p{N}\p{M}]/u;
const SCRAP = 4;
/** Does a word run across this position? */
const insideWord = (text: string, at: number): boolean => LETTER.test(text[at - 1] ?? "") && LETTER.test(text[at] ?? "");

/** The range after the edit, `null` when nothing of it is left. Text typed inside belongs to it, text typed at its edges does not.
 *  A scrap of a word at the cut, shorter than four letters, is no longer part of it: Whoever selects everything and types “T” over “The report …” keeps nothing, although both begin with the same letter. Deleting letter by letter keeps it.
 *  Neither is a beginning or an end that the text around it has as well: Deleting “The report. ” from “The report. The garden.” leaves “The ”, and it is the one of the garden.
 *  `others`: further ranges of the same text. Is the garden one of them, its twin is no stranger: One of the two is left, and this range keeps it. */
export function rangeAfterEdit(range: TextRange, before: string, edit: TextEdit, others: readonly TextRange[] = []): TextRange | null {
  const end = edit.at + edit.removed, shift = edit.inserted.length - edit.removed;
  if (range.to <= edit.at) return range;
  if (range.from >= end) return { from: range.from + shift, to: range.to + shift };
  const head = range.from < edit.at, tail = range.to > end;
  if (head && tail) return { from: range.from, to: range.to + shift };
  if (!head && !tail) return null;
  // The same deletion, read a little further to the left or right, may take the whole range.
  if (edit.inserted === "") {
    const by = head ? edit.at - range.from : range.to - end;
    const same = head ? end - by >= range.to && before.slice(range.from, edit.at) === before.slice(end - by, end) : edit.at + by <= range.from && before.slice(end, range.to) === before.slice(edit.at, edit.at + by);
    const twin = head ? { from: end - by, to: end } : { from: edit.at, to: edit.at + by };
    if (same && !others.some((o) => o.from < twin.to && o.to > twin.from)) return null;
  }
  const whole = edit.inserted === "" && edit.removed === 1;
  if (head) {
    let word = edit.at;
    while (word > range.from && insideWord(before, word)) word--;
    const to = whole || edit.at - word >= SCRAP ? edit.at : word;
    return to > range.from ? { from: range.from, to } : null;
  }
  let word = end;
  while (word < range.to && insideWord(before, word)) word++;
  const from = whole || word - end >= SCRAP ? end : word;
  return from < range.to ? { from: from + shift, to: range.to + shift } : null;
}

/** Where the inserted text stands in the new value, in whole words. A letter that the old text had at the same place counts as unchanged for {@link editBetween}: “Diabetes” pasted before “Dauert” reads as “iabetes D”. */
export function insertedWords(after: string, edit: TextEdit): TextRange {
  let from = edit.at, to = edit.at + edit.inserted.length;
  if (edit.removed === 0) {
    let by = 0;
    while (insideWord(after, from - by) && after[from - by - 1] === after[to - by - 1]) by++;
    if (!insideWord(after, from - by)) { from -= by; to -= by; }
  }
  while (insideWord(after, from)) from--;
  while (insideWord(after, to)) to++;
  return { from, to };
}
