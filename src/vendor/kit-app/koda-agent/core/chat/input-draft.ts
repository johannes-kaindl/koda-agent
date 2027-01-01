// vendored from obsidian-kit@0.177.0, src/apps/koda-agent/core/chat/input-draft.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/** Der Text in einem Eingabefeld und, Abschnitt für Abschnitt, was davon aus einem anderen Plugin übergeben wurde („In Koda weiterreden“).
 *
 *  An der Herkunft hängt, ob das LLM Lab eine Frage aufzeichnen darf. Koda führt deshalb die Stelle mit, während jemand tippt, kürzt und umstellt: Was davon beim Senden noch dasteht, gibt der Frage seine Notizen, und nur das.
 *  Der Vergleich der Wörter entscheidet nur, wo eine Änderung die Stelle ganz ersetzt oder Text eingefügt hat (ausgeschnitten und zurückgeholt, umgestellt). Im Zweifel zählt die Herkunft mit: Zu viel kostet einen Eintrag im Lab, zu wenig
 *  zeichnet eine private Notiz auf. */
import { editBetween, insertedWords, rangeAfterEdit, type TextRange } from "../../../../kit/range-after-edit";
import { sharedLines, sharedPassages } from "../../../../kit/shared-passages";

/** Eine Übergabe. `intro`: die Kopfzeile, die Koda darüber schreibt. `paths: null`: Der Absender hat keine Notizen genannt. `from` fehlt, sobald ihre Frage einmal gesendet war: Dann wartet nichts mehr, wovor eine Zeile warnen müsste. */
export interface Handoff { text: string; from?: string; intro?: string; paths: string[] | null }
/** Ein übergebener Abschnitt einer Frage, wie er im Verlauf und im Entwurf auf der Platte steht. */
export interface HandoffPart extends TextRange { paths: string[] | null; sender?: string }
/** `at: null`: Von ihr steht gerade nichts da. Kommt ihr Text zurück, findet {@link editDraft} ihn. Steht sie an mehreren Stellen, hat sie mehrere Einträge. */
interface Placed { readonly handoff: Handoff; readonly at: TextRange | null }
/** Ein früherer Stand, bevor etwas gelöscht wurde: „Rückgängig“ bringt ihn wieder. `cut`: was dabei wegfiel, `of`: welches Stück davon zu welcher Übergabe gehörte. */
interface Past { readonly text: string; readonly placed: readonly Placed[]; readonly cut: string; readonly of: readonly { readonly handoff: Handoff; readonly piece: string }[] }
/** Jemand löscht gerade Zeichen für Zeichen: der Stand vor dem ersten, und ob er schon in `past` steht. */
interface Erasing { readonly text: string; readonly placed: readonly Placed[]; readonly kept: boolean }
export interface InputDraft { readonly text: string; readonly placed: readonly Placed[]; readonly past?: readonly Past[]; readonly erasing?: Erasing }

export const EMPTY_DRAFT: InputDraft = { text: "", placed: [] };
const PAST_MAX = 20;
const WORDY = /[\p{L}\p{N}]/u;
const moved = (at: TextRange, by: number): TextRange => ({ from: at.from + by, to: at.to + by });
const gone = (placed: readonly Placed[]): Placed[] => placed.map(({ handoff }) => ({ handoff, at: null }));
/** Je Übergabe, von der nichts dasteht, ein Eintrag; die übrigen nach ihrer Stelle. */
function tidy(placed: readonly Placed[]): Placed[] {
  const here = placed.filter((p) => p.at !== null), lost = new Set(placed.map((p) => p.handoff));
  for (const p of here) lost.delete(p.handoff);
  return [...here, ...[...lost].map((handoff) => ({ handoff, at: null }))];
}

/** Eine Übergabe und die Stellen eines Texts, die aus ihr stammen. */
interface Match { readonly handoff: Handoff; readonly hits: readonly TextRange[] }
/** Die Stellen von `text`, die aus `source` stammen: fünf Wörter hintereinander, drei lange („Verdacht auf eine Schilddrüsenerkrankung“) oder ganze Zeilen, etwa eine umgestellte Liste. Zwei kurze Allerweltswörter („ist die“) sind keine. */
function piecesOf(text: string, source: string): readonly TextRange[] {
  const runs = [...sharedPassages(text, source, 5), ...sharedPassages(text, source, 3).filter((h) => h.words >= 3 && h.to - h.from >= 24)];
  const lines = sharedLines(text, source), words = lines.reduce((n, h) => n + h.words, 0), letters = lines.reduce((n, h) => n + h.to - h.from, 0);
  return words >= 3 || (words === 2 && letters >= 10) ? [...runs, ...lines] : runs;
}
/** Ohne Satzzeichen und Leerraum am Rand: Wer eine Zeile ausschneidet, erwischt das Aufzählungszeichen einmal vor ihr und einmal hinter ihr. */
const core = (text: string): string => text.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}\p{M}]+$/gu, "");
/** Dazu die Stellen, an denen steht, was jemand aus `handoff` ausgeschnitten hat, auch wenn es nur ein langes Wort war. */
const cutPieces = (text: string, handoff: Handoff, past: readonly Past[]): readonly TextRange[] =>
  past.flatMap((p) => p.of).filter((c) => c.handoff === handoff && core(c.piece).length >= 8).flatMap((c) => sharedPassages(text, c.piece, 5));
const spanOf = (hits: readonly TextRange[]): TextRange => ({ from: Math.min(...hits.map((h) => h.from)), to: Math.max(...hits.map((h) => h.to)) });
/** Das Stück eines Schnitts, für das eine Stelle steht. Überlappt sie eine andere, ist offen, wem der Text gehört: Dann stehen beide für das Ganze. */
function pieceOf(text: string, cut: TextRange, at: TextRange, all: readonly TextRange[]): string {
  const span = spanOf(all.filter((o) => o.from < at.to && o.to > at.from));
  return text.slice(Math.max(cut.from, span.from), Math.min(cut.to, span.to)).trim();
}
/** Ohne die, deren Stellen alle nur ein Teil einer längeren Stelle einer anderen sind: Zwei Übergaben beginnen oft mit derselben Schnellfrage, und wer die eine einfügt, meint nicht die andere. */
function distinct(matches: readonly Match[]): Match[] {
  const longer = (a: TextRange, b: TextRange): boolean => a.from <= b.from && a.to >= b.to && a.to - a.from > b.to - b.from;
  return matches.filter((m) => m.hits.length > 0 && !m.hits.every((hit) => matches.some((o) => o !== m && o.hits.some((h) => longer(h, hit)))));
}

/** Der neue Inhalt des Feldes nach einer Änderung. `elsewhere`: Übergaben, deren Text in einem anderen Feld steht oder dort eben ausgeschnitten wurde. */
export function editDraft(draft: InputDraft, text: string, elsewhere: readonly Handoff[] = []): InputDraft {
  if (text === draft.text) return draft;
  const past = draft.past ?? [];
  const seen = past.findLast((p) => p.text === text);
  if (seen !== undefined) return { text, placed: tidy([...seen.placed, ...gone(draft.placed)]), past };
  const edit = editBetween(draft.text, text), end = edit.at + edit.removed;
  const ranges = draft.placed.flatMap((p) => (p.at === null ? [] : [p.at]));
  const placed = draft.placed.map(({ handoff, at }): Placed => {
    const left = at === null ? null : rangeAfterEdit(at, draft.text, edit, ranges.filter((r) => r !== at));
    // Übrig sein muss ein Wort. Ein Satzzeichen, das zufällig stehen blieb, ist kein Stück der Übergabe.
    return { handoff, at: left !== null && !WORDY.test(text.slice(left.from, left.to)) && WORDY.test(handoff.text) ? null : left };
  });
  const added: Placed[] = [];
  const known = new Set([...draft.placed.map((p) => p.handoff), ...elsewhere]);
  const fresh = known.size === 0 || edit.inserted.trim().length < 3 ? null : insertedWords(text, edit);
  if (fresh !== null) {
    const inserted = text.slice(fresh.from, fresh.to), pasted = core(inserted);
    // Zeichen, die jemand tippt, bringen nichts zurück, und je Tastendruck einen langen Text zu durchsuchen wäre zu teuer. Was eben wegfiel, zählt wieder, gleich wie kurz es ist.
    const hitsOf = (handoff: Handoff): readonly TextRange[] =>
      past.some((p) => core(p.cut) === pasted && p.of.some((c) => c.handoff === handoff)) ? [{ from: 0, to: inserted.length }] : edit.inserted.length < Math.min(5, handoff.text.length) ? [] : piecesOf(inserted, handoff.text);
    for (const { handoff, hits } of distinct([...known].map((h) => ({ handoff: h, hits: hitsOf(h) })))) {
      const { from, to } = spanOf(hits), line = handoff.intro === undefined ? -1 : inserted.slice(0, from).lastIndexOf(handoff.intro);
      const here = moved({ from: line === -1 ? from : line, to }, fresh.from);
      if (!placed.some((p) => p.handoff === handoff && p.at !== null && p.at.from <= here.from && p.at.to >= here.to)) added.push({ handoff, at: here });
    }
  }
  // Wer Zeichen für Zeichen löscht, holt mit „Rückgängig“ den Stand vor dem ersten zurück, auch wenn das noch zu einem eigenen Wort gehörte.
  const start = edit.removed === 1 && edit.inserted === "" ? draft.erasing ?? { text: draft.text, placed: draft.placed, kept: false } : undefined;
  const touched = draft.placed.flatMap(({ handoff, at }) => (at !== null && at.from < end && at.to > edit.at ? [{ handoff, at }] : []));
  const keep = touched.length > 0 && start?.kept !== true;
  const cut = keep ? insertedWords(draft.text, { at: edit.at, removed: edit.inserted.length, inserted: draft.text.slice(edit.at, end) }) : null;
  return {
    text, placed: tidy([...placed, ...added]), ...(start !== undefined ? { erasing: { ...start, kept: start.kept || keep } } : {}),
    past: cut !== null ? [...past, { text: (start ?? draft).text, placed: (start ?? draft).placed, cut: draft.text.slice(cut.from, cut.to).trim(), of: touched.map(({ handoff, at }) => ({ handoff, piece: pieceOf(draft.text, cut, at, touched.map((o) => o.at)) })) }].slice(-PAST_MAX) : past,
  };
}

/** Hängt `more` an, durch eine Leerzeile getrennt; steht nur Leerraum da, ersetzt es ihn. Ausgeschnittene Übergaben beider Seiten bleiben gemerkt. */
export function appendDraft(draft: InputDraft, more: InputDraft): InputDraft {
  if (more.text.trim() === "") return more.placed.length === 0 ? draft : { ...draft, placed: tidy([...draft.placed, ...gone(more.placed)]) };
  if (draft.text.trim() === "") return { ...more, placed: tidy([...more.placed, ...gone(draft.placed)]) };
  const before = `${draft.text}\n\n`;
  return { text: before + more.text, placed: tidy([...draft.placed, ...more.placed.map((p) => ({ ...p, at: p.at && moved(p.at, before.length) }))]) };
}

/** `next` ersetzt den Inhalt des Feldes („Bearbeiten“). Was dort stand oder ausgeschnitten war, kann in der Zwischenablage liegen und bleibt gemerkt. */
export const replaceDraft = (draft: InputDraft, next: InputDraft): InputDraft => ({ ...next, placed: tidy([...next.placed, ...gone(draft.placed)]) });

/** Das Feld, nachdem seine Frage hinausging. Was jemand vorher ausgeschnitten hat, kann noch in der Zwischenablage liegen und bleibt gemerkt: die ganze Übergabe oder, ging der Rest mit hinaus, das fehlende Stück. Ging der Schnitt über mehrere, behält jede nur ihres; sonst stünde die erste für den Text der zweiten. */
export const sentDraft = (draft: InputDraft): InputDraft => ({
  text: "",
  placed: [
    ...draft.placed.filter((p) => p.at === null),
    ...(draft.past ?? []).flatMap((p) => p.of).filter((c) => core(c.piece).length >= 8 && !draft.text.includes(core(c.piece)) && draft.placed.some((x) => x.handoff === c.handoff && x.at !== null))
      .map(({ handoff: { paths, from }, piece }): Placed => ({ handoff: { text: piece, paths, ...(from !== undefined ? { from } : {}) }, at: null })),
  ],
});

/** Ohne Leerraum an den Rändern, wie eine Frage gesendet wird. */
export const trimDraft = (draft: InputDraft): InputDraft => editDraft(editDraft(draft, draft.text.trimEnd()), draft.text.trim());

/** Eine angekommene Übergabe. Ihre Kopfzeile gehört dazu: Bleibt nur sie stehen, gehört die Frage trotzdem zu ihr. */
export function handoffDraft(intro: string, handoff: Handoff): InputDraft {
  const text = `${intro}\n\n${handoff.text}`;
  return { text, placed: [{ handoff: { ...handoff, intro }, at: { from: 0, to: text.length } }] };
}

export const draftParts = (draft: InputDraft): HandoffPart[] => draft.placed.flatMap(({ handoff, at }) => (at === null ? [] : [{ ...at, paths: handoff.paths, ...(handoff.from !== undefined ? { sender: handoff.from } : {}) }]));

/** Eine Frage aus dem Verlauf oder vom letzten Mal, mit ihren Abschnitten. Für das Wiederfinden zählt ein Abschnitt ohne seine Kopfzeile. */
export const draftWithParts = (text: string, parts: readonly HandoffPart[]): InputDraft => ({
  text,
  placed: parts.map(({ from, to, paths, sender }) => ({ handoff: { text: text.slice(from, to).replace(/^[^\n]*:\n\n(?=\S)/, ""), paths, ...(sender !== undefined ? { from: sender } : {}) }, at: { from, to } })),
});

/** Abschnitte aus einer Datei, `null` ohne Liste. Einer, der sich nicht lesen lässt, gilt für den ganzen Text und ohne genannte Notizen: Die Herkunft geht nie still verloren. */
export function readParts(value: unknown, text: string): HandoffPart[] | null {
  if (!Array.isArray(value)) return null;
  return value.map((v: unknown): HandoffPart => {
    const p = (typeof v === "object" && v !== null ? v : {}) as Record<string, unknown>;
    const { from, to } = p;
    const range = Number.isInteger(from) && Number.isInteger(to) && (from as number) >= 0 && (to as number) > (from as number) && (to as number) <= text.length ? { from: from as number, to: to as number } : { from: 0, to: text.length };
    const paths = Array.isArray(p.paths) && p.paths.every((x) => typeof x === "string") ? (p.paths) : null;
    return { ...range, paths, ...(typeof p.sender === "string" ? { sender: p.sender } : {}) };
  });
}

/** Ist die Stelle eine ganze Zeile? */
const alone = (text: string, at: TextRange): boolean => !WORDY.test(text.slice(text.lastIndexOf("\n", at.from - 1) + 1, at.from)) && !WORDY.test(text.slice(at.to).split("\n", 1)[0] ?? "");

/** Stellen, die lang genug sind, um eine frühere Übergabe zu verraten: vierzig Wörter hintereinander (oder alle, mindestens fünf) oder ein ganzer Absatz ab fünfzehn. */
const longPieces = (text: string, source: string): TextRange[] => [...sharedPassages(text, source, 40).filter((h) => h.words >= 5 || alone(text, h)), ...sharedLines(text, source).filter((h) => h.words >= 15)];

/** Vor dem Senden: Übergaben, deren Text in der Frage steht, ohne dass das Feld ihm folgen konnte, zu dem, was nicht schon zu einer gehört.
 *  Eine, die in diesem Feld ausgeschnitten oder überschrieben wurde, und eine aus einem anderen Feld (`elsewhere`) erkennt sie an fünf Wörtern wie {@link editDraft}. Eine frühere der Sitzung an vierzig hintereinander (oder allen, mindestens fünf) oder einem ganzen Absatz
 *  ab fünfzehn, sonst hinge an einer eigenen Frage die Herkunft eines Gesprächs mit derselben Wendung. Mit der Kopfzeile reicht jedes Stück, und passt keines, zählen alle Übergaben dieses Absenders. */
export function withEarlier(draft: InputDraft, earlier: readonly Handoff[], elsewhere: readonly Handoff[] = []): InputDraft {
  const lost = new Set([...draft.placed.filter((p) => p.at === null).map((p) => p.handoff), ...elsewhere]);
  const here = draft.placed.flatMap((p) => (p.at === null ? [] : [{ handoff: p.handoff, at: p.at }]));
  const gaps: TextRange[] = [];
  let end = 0;
  for (const { at } of [...here].sort((a, b) => a.at.from - b.at.from)) { if (at.from > end) gaps.push({ from: end, to: at.from }); end = Math.max(end, at.to); }
  if (end < draft.text.length) gaps.push({ from: end, to: draft.text.length });
  const found: Placed[] = [];
  for (const gap of gaps) {
    const text = draft.text.slice(gap.from, gap.to);
    const lines = new Map<string, { at: number; from: Handoff[] }>();
    const matches = distinct([...new Set([...lost, ...earlier])].filter((h) => !here.some((p) => p.handoff === h)).map((handoff): Match => {
      const line = handoff.intro === undefined ? -1 : text.indexOf(handoff.intro);
      if (line !== -1) lines.set(handoff.intro as string, { at: line, from: [...(lines.get(handoff.intro as string)?.from ?? []), handoff] });
      if (lost.has(handoff)) return { handoff, hits: [...piecesOf(text, handoff.text), ...cutPieces(text, handoff, draft.past ?? [])] };
      const long = longPieces(text, handoff.text);
      return { handoff, hits: long.length > 0 || line === -1 ? long : piecesOf(text, handoff.text) };
    }));
    for (const { handoff, hits } of matches) {
      const at = spanOf(hits), line = lines.get(handoff.intro ?? "")?.at;
      found.push({ handoff, at: moved(line === undefined ? at : { from: Math.min(line, at.from), to: at.to }, gap.from) });
    }
    for (const { at, from } of lines.values()) if (!matches.some((m) => from.includes(m.handoff))) found.push(...from.map((handoff) => ({ handoff, at: { from: gap.from + at, to: gap.to } })));
  }
  // Auch dort, wo schon eine Übergabe steht: Wer eine frühere über sie oder mitten in sie einfügt, bringt deren Text mit. Was auch in ihr selbst steht, gehört ihr.
  const others = [...new Set(earlier)].filter((h) => !lost.has(h) && !here.some((p) => p.handoff === h) && !found.some((p) => p.handoff === h));
  for (const { handoff: own, at } of here) {
    const text = draft.text.slice(at.from, at.to);
    for (const { handoff, hits } of distinct(others.map((h): Match => ({ handoff: h, hits: longPieces(text, h.text).filter((x) => !own.text.includes(text.slice(x.from, x.to).trim())) })))) found.push({ handoff, at: moved(spanOf(hits), at.from) });
  }
  return found.length === 0 ? draft : { text: draft.text, placed: [...here, ...found] };
}
