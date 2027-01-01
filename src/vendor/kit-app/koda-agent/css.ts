// vendored from obsidian-kit@0.177.0, src/apps/koda-agent/css.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
// Koda Agent — Plugin-CSS (UI-STANDARD § 4). `styles.css` im Plugin ist die erzeugte Kopie (`npm run styles`); dort nicht ändern. Die eingebetteten Kit-Blöcke stehen verbatim hier, der Test `kit_css` hält sie gegen die Kit-Konstanten.
// Die Konstante bleibt ohne Rückstrich (Wächter `kit-css-literal`): Namen in CSS-Kommentaren stehen in einfachen Anführungszeichen, nicht in Backticks.
import { DROPDOWN_MEASURE_CSS } from "../../kit-obsidian/dropdown-measure";
export const KODA_AGENT_CSS = DROPDOWN_MEASURE_CSS + `.koda-root { display: flex; flex-direction: column; height: 100%; }
.koda-log {
  flex: 1; overflow-y: auto; padding: var(--size-4-2);
  /* Obsidian macht Text in View-Containern nicht von selbst markierbar — ohne diese
     Zeile laesst sich eine Antwort weder auswaehlen noch mit Cmd+C kopieren.
     Dieselbe Zeile steht aus demselben Grund in vault-rag/styles.css. */
  user-select: text;
}
/* Frage und Antwort in derselben Schrift wie das Kit-Chat-Fenster ('.okit-chat-text', '.okit-stream-body'); ohne sie erben die Blasen die Textgroesse der Ansicht und stehen etwa doppelt so gross neben Hinweisen und Werkzeugzeilen. */
.koda-msg { margin-bottom: var(--size-4-2); padding: var(--size-4-2); border-radius: var(--radius-m); font-size: var(--font-ui-small); line-height: var(--line-height-normal); }
/* pre-wrap gilt nur fuer die Plaintext-Blasen. Kodas fertige Antworten laufen durch
   MarkdownRenderer und bringen echte Block-Elemente mit — dort wuerde pre-wrap die
   Quelltext-Umbrueche ZUSAETZLICH zu den Absaetzen anzeigen (doppelte Leerzeilen). */
.koda-user, .koda-placeholder, .koda-notice, .koda-error { white-space: pre-wrap; }
/* Gerendertes Markdown in der Blase: aeussere Blockabstaende gehoeren der Blase. */
.koda-assistant > :first-child { margin-top: 0; }
.koda-assistant > :last-child { margin-bottom: 0; }
.koda-assistant ul, .koda-assistant ol { margin: var(--size-4-1) 0; padding-inline-start: var(--size-4-4); }
/* Das gerenderte Markdown liegt nicht in '.markdown-rendered': ohne eigene Regeln gelten die Browser-Masse (h1 = 2em, grosse Abstaende). Ueberschriften bleiben nah an der Blasenschrift. */
.koda-assistant p, .koda-assistant pre, .koda-assistant table, .koda-assistant blockquote { margin-block: var(--size-4-2); }
.koda-assistant h1, .koda-assistant h2 { font-size: 1.15em; }
.koda-assistant h3, .koda-assistant h4, .koda-assistant h5, .koda-assistant h6 { font-size: 1em; }
.koda-assistant h1, .koda-assistant h2, .koda-assistant h3, .koda-assistant h4, .koda-assistant h5, .koda-assistant h6 { line-height: var(--line-height-tight); margin-block: var(--size-4-3) var(--size-4-1); }
.koda-user { background: var(--background-secondary); }
/* Zeile unter einer fertigen Antwort (view.ts 'answerCopyButton'): der Kopier-Knopf selbst kommt aus dem Kit ('.okit-copy-button', COPY_BUTTON_CSS unten); '.koda-copy' bleibt nur als Griff an ihm. */
.koda-has-actions > :nth-last-child(2) { margin-bottom: 0; }
.koda-msg-actions { display: flex; justify-content: flex-end; margin-top: var(--size-2-1); }
/* Die Knoepfe unter der eigenen Nachricht stehen neben der Blase und ruecken an sie heran. */
.koda-question-actions { gap: var(--size-2-1); margin-top: calc(-1 * var(--size-4-1)); margin-bottom: var(--size-4-2); }
.koda-edit { color: var(--text-faint); height: auto; padding: var(--size-2-1) var(--size-2-2); }
.koda-edit .svg-icon { width: var(--icon-xs); height: var(--icon-xs); }
.koda-edit:disabled { opacity: 0.4; cursor: default; }
/* Am Handy wie '.okit-copy-button': 44 px Tippflaeche; der Abstand haelt die zwei Flaechen nebeneinander. */
.is-mobile .koda-question-actions { gap: var(--size-4-6); margin-top: 0; margin-bottom: var(--size-4-4); }
.is-mobile .koda-edit { position: relative; }
.is-mobile .koda-edit::after { content: ""; position: absolute; top: 50%; left: 50%; width: calc(var(--size-4-10) + var(--size-4-1)); height: calc(var(--size-4-10) + var(--size-4-1)); transform: translate(-50%, -50%); }
.koda-assistant { background: var(--background-primary-alt); }
/* Ein gekappter Link (der Wächter hat das href entfernt, Klasse und Pfeil-Icon blieben) sieht auch im fertigen Antworttext wie Text aus. Das Kit (STREAM_AREA_CSS, 0.72.0) deckt nur
   '.okit-stream-body' ab; der Verlauf ('renderLog') steht in '.koda-assistant'. Dieselben zwei Regeln für ihn; ohne !important, nur gekappte Links (Punkt 106 misst es im Renderer). */
.koda-assistant a:not([href]) { color: inherit; text-decoration: none; cursor: inherit; }
.koda-assistant a.external-link:not([href]) { background-image: none; padding-right: 0; }
.koda-error { color: var(--text-error); }
.koda-notice { color: var(--text-muted); }
.koda-skills { font-size: var(--font-ui-smaller); border-bottom: 1px solid var(--background-modifier-border); padding-bottom: var(--size-4-1); margin-bottom: var(--size-4-2); }
/* Verdichtungs-Marke: sichtbar, aber leise — sie sagt, was das Modell ab hier nicht mehr
   woertlich hat. Der Verlauf darueber bleibt vollstaendig. */
.koda-compaction { font-size: var(--font-ui-smaller); color: var(--text-muted); border-top: 1px dashed var(--background-modifier-border); padding-top: var(--size-4-1); margin: var(--size-4-2) 0; }
.koda-session { font-size: var(--font-ui-smaller); color: var(--text-muted); border-top: 1px dashed var(--background-modifier-border); padding-top: var(--size-4-1); margin: var(--size-4-2) 0; }
.koda-compaction-summary pre { white-space: pre-wrap; margin: var(--size-4-1) 0 0 0; }
.koda-placeholder { color: var(--text-muted); font-style: italic; }
.koda-tool { margin-bottom: var(--size-4-1); font-size: var(--font-ui-smaller); color: var(--text-muted); }
.koda-tool pre { white-space: pre-wrap; margin: var(--size-4-1) 0 0 0; }
/* Streaming-Antwortbereich aus obsidian-kit (UI-STANDARD §8, 'buildStreamArea' +
   'createStableWriter', Stand 0.80.3) — Kit-Vertrag: das Kit injiziert kein CSS, die
   Regeln gehoeren verbatim in die Consumer-'styles.css'. Nicht von Hand aendern, sondern
   den Block bei einem Re-Vendor ersetzen (Herkunft: obsidian-kit/src/obsidian/stream-area.ts). */
.okit-stream { display: flex; flex-direction: column; min-height: 0; gap: var(--size-4-2); }
.okit-stream-body {
  flex: 1 1 auto; min-height: 0; overflow-y: auto;
  font-size: var(--font-ui-small); line-height: var(--line-height-normal);
}
/* Rollt der Wirt selbst, ist der Body KEIN eigener Scroll-Container — sonst entstuende
   ein zweiter Rollbereich im ersten. Wird per Wurzelklasse geschaltet, nicht vom Consumer. */
.okit-stream--host-scroll .okit-stream-body { flex: 0 0 auto; min-height: auto; overflow-y: visible; }
/* Obsidian stellt in Seitenleisten das Markieren ab; Antwort und Denktext lassen sich sonst nicht kopieren. */
.okit-stream-body, .okit-stream-reasoning > pre { user-select: text; }
.okit-stream-block > :first-child { margin-top: 0; }
.okit-stream-block > :last-child { margin-bottom: 0; }
/* Abstand zwischen zwei Absatzblöcken (Aufgabe aus kuro-gamification, Welle 26: ohne ihn klebten die Absätze einer Antwort aneinander, weil jedem Block der erste und letzte Rand genommen wird). */
.okit-stream-block + .okit-stream-block { margin-top: var(--size-4-3); }
/* Ein gekappter Link (der Wächter hat das href entfernt, Klasse und Pfeil-Icon blieben) sieht nicht mehr nach Link aus: Textfarbe, kein Unterstrich, kein Zeiger, kein Icon. Beide Selektoren
   tragen :not([href]), ein Link mit href ändert sich nicht (gemessen in Welle 28, Pilot link-schutz P13: berechnete Werte mit und ohne die Regel, ohne !important). */
.okit-stream-body a:not([href]) { color: inherit; text-decoration: none; cursor: inherit; }
.okit-stream-body a.external-link:not([href]) { background-image: none; padding-right: 0; }
/* overflow-wrap: eine lange Zeile ohne Leerzeichen (JSON im Antwort-Tail) lief rechts aus dem Panel (3d-codeblocks, Welle 23). */
.okit-stream-tail { white-space: pre-wrap; overflow-wrap: anywhere; color: var(--text-muted); }
.okit-stream-status {
  flex: 0 0 auto;
  display: flex; align-items: center; gap: var(--size-4-1);
  font-size: var(--font-ui-smaller); color: var(--text-muted);
}
.okit-stream-reasoning {
  flex: 0 0 auto;
  font-size: var(--font-ui-smaller); color: var(--text-muted);
}
.okit-stream-reasoning > summary { cursor: var(--cursor); color: var(--text-muted); }
.is-mobile .okit-stream-reasoning > summary { min-height: calc(var(--size-4-10) + var(--size-4-1)); box-sizing: border-box; padding-block: var(--size-4-3); }
/* Der Kopier-Knopf sitzt IN der Zusammenfassung, bleibt inline und nimmt der Zeile keine Höhe. Sein Aussehen steht in COPY_BUTTON_CSS (Baustein createCopyButton), die der Konsument einmal selbst kopiert. */
.okit-stream-reasoning-copy { display: inline-flex; vertical-align: middle; margin-inline-start: var(--size-4-2); }
.okit-stream-reasoning > pre {
  max-height: 12em; overflow-y: auto; white-space: pre-wrap;
  background: var(--background-secondary); padding: var(--size-4-2);
}
/* Ein leerer Slot bleibt Flex-Item und kostet einen gap — spürbar bei einem Wirt, der die
   Statuszeile nicht nutzt (Befund aus der ersten Adoption, 2026-09-11). */
.okit-stream-status:empty, .okit-stream-reasoning-slot:empty { display: none; }

/* Statuszeile: was gerade laeuft, im Ruhezustand die Belegung des Kontextfensters.
   Baustein „Status-Indikator" aus UI-STANDARD.md §8 — Form (Icon) UND Farbe UND
   Zustandsklasse UND aria-label; Farbe traegt nie allein die Aussage (WCAG 1.4.1). */
.koda-status {
  display: flex;
  align-items: center;
  gap: var(--size-4-1);
  padding: var(--size-4-1) var(--size-4-2);
  border-top: 1px solid var(--background-modifier-border);
  font-size: var(--font-ui-smaller);
  color: var(--text-muted);
}
.koda-status-icon { display: flex; align-items: center; }
.koda-status-icon svg { width: var(--icon-s); height: var(--icon-s); }
.koda-status-label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.koda-status.is-warning { color: var(--text-warning); }
/* Am Handy (nicht auf dem Tablet) steht die Zustandszeile nur, solange eine Antwort laeuft (is-checking) oder die Warnung gilt (is-warning), wie die des Kits (Entscheidung Johannes 2026-11-02, Welle 30).
   Im Ruhezustand ("Context 30 % used", die gewaehlte Arbeit) kostet sie rund 1,3 Zeilen Verlauf. Bewusst ohne Hoehenbedingung: am iPhone bleibt die Fensterhoehe bei offener Tastatur 844, nur der
   App-Container schrumpft, ein @media (max-height) griffe dort nie (gemessen 2026-11-03). Nebenwirkung: bei geschlossener Tastatur fehlt die Belegung am Handy, solange keine Warnung gilt. */
.is-phone .koda-status:not(.is-checking):not(.is-warning) { display: none; }
/* Tippen am Telefon (Kit 'watchTyping'): die Hub-Leisten blendet CHAT_WINDOW_CSS (unten) aus, die Modellzeile im selbst gebauten Composer diese Regel. */
.is-phone .okit-chat-typing > .koda-input-bar > .okit-model-bar { display: none; }
/* Das animierte Element aus Johannes' Quicktask: solange gearbeitet wird, dreht sich der
   loader. Ohne Bewegung ist eine Statuszeile von einem eingefrorenen Fenster nicht zu
   unterscheiden — genau der Zustand, den sie beheben soll. */
.koda-status.is-checking .koda-status-icon svg { animation: koda-spin 1.2s linear infinite; }
@keyframes koda-spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) {
  .koda-status.is-checking .koda-status-icon svg { animation: none; }
}

/* Composer: Modellzeile, Eingabe, Knopfreihe. Die Anordnung des Kit-Chatfensters (obsidian-kit 0.74.0, 'CHAT_WINDOW_CSS'), von Hand fuer Koda gebaut: ein Grid mit direkten Kindern, kein
   'display: contents' (Store-Warnung „partially supported“), kein ':has()' (verbietet der Store-Lint). Standard: Modellzeile, Eingabe, darunter Neu/Verlauf links, Modus, Senden (im Lauf Stopp) rechts.
   Wer dem Grid ein Kind zufuegt, gibt ihm hier eine Spalte und eine 'order'. */
.koda-input-bar { border-top: 1px solid var(--background-modifier-border); padding: var(--size-4-2); display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: var(--size-4-2); }
.koda-input-bar > * { grid-column: 1 / -1; min-width: 0; order: 1; }
.koda-input-bar > .okit-model-bar { order: -1; }
.koda-input { width: 100%; resize: vertical; }
.koda-buttons-start { grid-column: 1; order: 2; display: flex; align-items: center; gap: var(--size-2-2); }
/* Modus-Dropdown: Obsidians 'dropdown'-Optik, nimmt nur so viel Platz wie sein Label. */
.koda-mode { grid-column: 2; order: 2; justify-self: end; max-width: 100%; }
.koda-send, .koda-stop { grid-column: 3; order: 2; }
.koda-hidden { display: none; }
.koda-new svg, .koda-archive svg { width: var(--icon-s); height: var(--icon-s); }
.koda-new:disabled, .koda-archive:disabled { opacity: 0.4; cursor: not-allowed; }
/* Tippflaechen auf Mobil: 44 x 44 px, das Symbol bleibt gleich gross (wie 'CHAT_WINDOW_CSS'). */
.is-mobile button.clickable-icon.koda-new, .is-mobile button.clickable-icon.koda-archive { min-width: calc(var(--size-4-10) + var(--size-4-1)); min-height: calc(var(--size-4-10) + var(--size-4-1)); display: flex; align-items: center; justify-content: center; }
/* Kompakter Composer (Kit 0.74.0): unter 640 px Fensterhoehe und ab 20 em Breite des Chats steht Zeile eins mit Eingabe und Senden (im Lauf Stopp), Zeile zwei mit Neu, Verlauf und der Modellzeile;
   Senden steht nie neben Neu (Fehlklick). Die Hoehe fragt ein @media (ein Container braucht eine feste Hoehe, die der Chat nicht hat), die Breite ein benannter Container auf der Wurzel.
   Das Modus-Dropdown findet dort keinen Platz (die Modellzeile braucht die ganze zweite Zeile, gemessen 2026-11-01: sonst Breite 0 und Ueberdeckung) und entfaellt in dieser Falte (das Symbol der Denkstufe bleibt seit Kit 0.76.0 stehen); der Modus bleibt
   im Tab „Kontext“ und ueber die Befehle erreichbar (ein Zustand, zwei Bedienstellen). */
@media (max-height: 640px) {
  .koda-root { container-type: inline-size; container-name: koda-chat; }
  @container koda-chat (min-width: 20em) {
    .koda-input-bar > .koda-input { grid-column: 1 / 3; order: 1; }
    .koda-input-bar > .koda-send, .koda-input-bar > .koda-stop { grid-column: 3; order: 2; align-self: end; }
    .koda-input-bar > .koda-buttons-start { grid-column: 1; order: 3; }
    .koda-input-bar > .okit-model-bar { grid-column: 2 / -1; order: 4; width: auto; }
    .koda-input-bar > .koda-mode { display: none; }
    .koda-input-bar > .okit-model-bar .okit-model-bar-row { flex-wrap: nowrap; }
    .koda-input-bar > .okit-model-bar .okit-model-bar-select { min-width: 4em; }
  }
}
/* Kontextzeile unter der Nutzer-Blase: leise wie die Marken, aufklappbar mit dem Block. */
.koda-context { font-size: var(--font-ui-smaller); color: var(--text-muted); margin: calc(-1 * var(--size-4-1)) 0 var(--size-4-2) 0; }
.koda-context summary { cursor: pointer; }
.koda-context pre { white-space: pre-wrap; margin: var(--size-4-1) 0 0 0; }
/* Quellen-Chips unter der Antwort: welche Notizen im Volltext mitgingen, anklickbar. */
.koda-sources { display: flex; flex-wrap: wrap; align-items: center; gap: var(--size-2-2); font-size: var(--font-ui-smaller); }
.koda-sources-label { color: var(--text-muted); font-size: var(--font-ui-smaller); }
.koda-source-chip { padding: 0 var(--size-2-2); border: 1px solid var(--background-modifier-border); border-radius: var(--radius-s); background: var(--background-secondary); cursor: pointer; font-size: var(--font-ui-smaller); }
.koda-source-chip:hover { background: var(--background-modifier-hover); }
.koda-effect { background: var(--background-modifier-hover); border-left: 3px solid var(--interactive-accent); border-radius: var(--radius-s); padding: var(--size-4-2); margin-bottom: var(--size-4-2); }
.koda-preview { max-height: 40vh; overflow-y: auto; border: 1px solid var(--background-modifier-border); border-radius: var(--radius-s); padding: var(--size-4-2); margin-bottom: var(--size-4-2); }
.koda-preview pre { white-space: pre-wrap; margin: 0; }
.koda-batch-item + .koda-batch-item { border-top: 1px solid var(--background-modifier-border); margin-top: var(--size-4-2); padding-top: var(--size-4-2); }
.koda-batch-head { display: flex; align-items: flex-start; gap: var(--size-4-2); overflow-wrap: anywhere; }
.koda-batch-item details pre { margin-top: var(--size-4-1); }
.is-mobile .koda-batch-head, .is-mobile .koda-batch-item summary { min-height: calc(var(--size-4-10) + var(--size-4-1)); align-items: center; }
.koda-ab-grant .koda-ab-name { overflow-wrap: anywhere; }

/* Freigabe-Modal fuer move_note/delete_note. Kein Diff und keine Textvorschau — beim
   Verschieben aendert sich der Inhalt nicht, sondern der Ort. Die Pfade stehen deshalb
   monospaced und umbruchfaehig: ein Pfad, den man pruefen soll, darf nicht abgeschnitten
   werden, und 'word-break' an beliebiger Stelle waere schlechter lesbar als am Trenner. */
.koda-move-paths { border: 1px solid var(--background-modifier-border); border-radius: var(--radius-s); padding: var(--size-4-2); margin-bottom: var(--size-4-2); }
.koda-move-row { display: flex; gap: var(--size-4-1); align-items: baseline; }
.koda-move-row + .koda-move-row { margin-top: var(--size-4-1); }
.koda-move-path { font-family: var(--font-monospace); font-size: var(--font-ui-small); overflow-wrap: anywhere; }
.koda-move-note { color: var(--text-muted); font-size: var(--font-ui-small); margin-bottom: var(--size-4-2); }
/* Die Warnung traegt ihre Aussage im Text (⚠️ + Klartext); die Farbe verstaerkt nur —
   Rot allein traegt sie fuer Farbenblinde nicht (dieselbe Regel wie beim Endpunkt-Status). */
.koda-delete-warn { color: var(--text-error); font-size: var(--font-ui-small); margin-bottom: var(--size-4-2); }

/* Ergebnis der Endpunkt-Probe. Farbe nur als Zugabe zum Text — die Aussage steht im
   Klartext, nicht im Farbton (Rot/Grün allein trägt sie für Farbenblinde nicht). */
/* Statuspunkt der Endpunkt-Zeile: Icon + Tooltip in der Steuerspalte (Form aus vault-rag).
   Die Bedeutung traegt das Icon, nicht die Farbe — Farbe ist Verstaerkung, nicht Traeger. */
.koda-model-hint { font-size: var(--font-ui-smaller); color: var(--text-muted); margin-top: var(--size-4-1); }

/* uebernommen aus obsidian-kit@0.102.0 src/obsidian/endpoint-list.ts (ENDPOINT_LIST_CSS), 2026-11-19
   Der Kit-Vertrag sieht die Uebernahme in die styles.css des Consumers vor (Kit-README).
   Nie von Hand aendern: bei einem Kit-Update den Block ersetzen, sonst laeuft die sichtbare
   Haelfte des Bausteins von der Logik-Haelfte weg — der Dach-Check tools/ui_adoption_check.py
   vergleicht genau diese Regelmenge. */
/* Pro-Zeile-Status der Endpunkt-Fallback-Liste: Form trägt die Bedeutung, Farbe sekundär (WCAG 1.4.1). */
.okit-ep-status { display: inline-flex; align-items: center; margin-right: 8px; vertical-align: middle; color: var(--text-muted); }
.okit-ep-status svg { width: 14px; height: 14px; }
.okit-ep-status.is-ok { color: var(--text-success); }
.okit-ep-status.is-error { color: var(--text-error); }
/* Die Zeile „weiteren Endpunkt anlegen“ hat kein Status-Symbol: der leere Platz samt Abstand rückte ihr Feld um 16 px gegen die Zeilen darüber ein (gemessen 1.15.1). */
.okit-ep-row > .setting-item-control > .okit-ep-status:empty { display: none; }
.okit-ep-warn { display: inline-flex; align-items: center; margin-right: 8px; vertical-align: middle; color: var(--text-warning); }
.okit-ep-warn svg { width: 14px; height: 14px; }
/* Drittanbieter-Hinweis (Schlüssel gesetzt): sachlicher Hinweis, keine Fehler-Warnung — bewusst
   gedämpfter als .okit-ep-warn, Bedeutung trägt das Dreieck + der Tooltip, nicht die Farbe. */
.okit-ep-thirdparty { display: inline-flex; align-items: center; margin-right: 8px; vertical-align: middle; color: var(--text-muted); }
.okit-ep-thirdparty svg { width: 14px; height: 14px; }
.okit-ep-secret { color: var(--text-muted); font-size: var(--font-ui-small); margin-right: 8px; }
/* Vorlagen und Verbindungstest stehen in einer Reihe: im schmalen Fenster bricht sie um, statt rechts aus der Karte zu ragen (560 px, 1.15.1). */
.okit-ep-presets > .setting-item-control { flex-wrap: wrap; }
/* Der Zusatzcontainer sitzt im Control der Zeile und erbte dessen text-align: end; die Namen der Zusatzzeilen standen im schmalen Fenster rechtsbündig, versetzt zum Schalter (gemessen in llm-endpoint-manager f0d4a69, Fenster 610 px). */
.okit-ep-extra { flex: 0 0 100%; order: 2; display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-top: 4px; text-align: start; }
/* Rolle der Zeile als Text unter den Feldern: „aktiv" / „erreichbar, aber Platz N" / … .
   Erreichbarkeit trägt das Icon (Form), die Rolle dieser Text — keins von beiden über Farbe
   allein (WCAG 1.4.1). Die frühere Auszeichnung saß auf dem Icon-Container und war wirkungslos:
   font-weight greift auf einem SVG nicht.
   flex-basis: 100% erzwingt den Umbruch im ohnehin umbrechenden .setting-item-control.
   stateEl wird VOR warnIcon/thirdPartyIcon angelegt (Erst-Render-Reihenfolge in
   buildEndpointList) — ohne order würden die beiden Icons hinter die volle-Breite-Zeile
   rutschen statt in der Feldreihe zu bleiben. order:1 hält die Rolle visuell zuletzt,
   unabhängig davon, was später noch an controlEl angehängt wird. */
.okit-ep-row > .setting-item-control .okit-ep-state {
  flex: 0 0 100%;
  order: 1;
  font-size: var(--font-ui-smaller);
  color: var(--text-muted);
  margin-top: 2px;
}
/* Kontextlänge des Zeilen-Modells: eigene Zeile unter der Rolle, nur wenn der Server die Zahl nennt. */
.okit-ep-row > .setting-item-control .okit-ep-context {
  flex: 0 0 100%;
  order: 2;
  font-size: var(--font-ui-smaller);
  color: var(--text-muted);
}
.okit-ep-row > .setting-item-control .okit-ep-state.is-active {
  color: var(--text-normal);
  font-weight: var(--font-bold);
}
/* Speicher-/Lösch-Fenster: die gerenderten Zeilen-Indizes sind stale, bis der Re-Render kommt —
   Eingaben und Icon-Buttons (divs, kein disabled) sind solange gesperrt. */
.okit-ep-busy { pointer-events: none; opacity: 0.6; }
/* Endpunkt-Zeile: drei Felder (Adresse · Schlüssel · Modell) brauchen die volle Breite.
   Die Beschriftung steht als eigene Zeile darüber, deshalb ist der Info-Block hier leer und
   darf keinen Platz beanspruchen — sonst quetscht er die Felder (gemeldet 2026-08-04).
   Kindselektor (>), kein Nachkomme: der extraRow-Host sitzt in controlEl, und ein Setting
   darin verlor sonst seine Beschriftung (gemessen 2026-09-25, llm-endpoint-manager). */
.okit-ep-row > .setting-item-info {
  display: none;
}
.okit-ep-row > .setting-item-control {
  flex-wrap: wrap;
  justify-content: flex-start;
  gap: var(--size-4-2);
  width: 100%;
}
.okit-ep-row > .setting-item-control input[type="text"],
.okit-ep-row > .setting-item-control input[type="password"] {
  flex: 1 1 12em;
  min-width: 8em;
}
.okit-ep-row > .setting-item-control input[type="password"] {
  flex-basis: 13em;
  min-width: 13em;
}
/* Modell-Platz, Aktionsknöpfe (nach oben, Papierkorb) und Hinweis-Icons sitzen in einem Block
   (okit-ep-tail, darin okit-ep-actions): die Felder dürfen umbrechen, der Block bleibt zusammen
   und steht beim Umbruch rechtsbündig in Zeile zwei, auch wenn nur der Papierkorb da ist.
   Adresse und Modell-ID sind die Hauptinformation der Zeile: eine abgeschnittene Adresse oder ID
   liest sich wie ein anderer Port oder ein anderes Modell. Deshalb behält die Adresse 12em und
   der Modell-Platz mindestens 12em (Basis 14em, reicht für eine typische ID wie
   qwen/qwen3.8-27b); das Schlüsselfeld bekommt mindestens 13em (rund 170 px bei 13 px Schrift): der
   deutsche Platzhalter „API-Schlüssel (optional)" passt in 10em nicht, der englische lief bei 5em bis
   6em abgeschnitten aus dem Feld; wird die Zeile zu schmal, bricht eher das Feld um, als dass es zuschneidet. Eine längere ID endet mit einer Ellipse, die Auswahlliste zeigt sie voll. */
.okit-ep-row > .setting-item-control > .okit-ep-tail {
  display: flex;
  align-items: center;
  gap: var(--size-4-2);
  flex: 1 1 auto;
  min-width: 0;
  justify-content: flex-end;
}
.okit-ep-row > .setting-item-control > .okit-ep-tail > .okit-ep-actions {
  display: flex;
  align-items: center;
  gap: var(--size-4-1);
  flex: 0 0 auto;
}
.okit-ep-row > .setting-item-control > .okit-ep-tail > .okit-ep-actions > .clickable-icon,
.okit-ep-row > .setting-item-control > .okit-ep-tail > .okit-ep-actions > .okit-ep-warn,
.okit-ep-row > .setting-item-control > .okit-ep-tail > .okit-ep-actions > .okit-ep-thirdparty {
  flex: 0 0 auto;
  margin-right: 0;
}
/* Reservierter Platz für das Modell-Dropdown (Auffüllen der Zeile erst nach dem geladenen
   Promise, siehe buildEndpointList). Selbst ein Flex-Container, damit Dropdown/Freitext + der
   „Modelle abrufen"-Knopf innerhalb genauso mitwachsen wie URL/Schlüssel daneben. */
.okit-ep-row > .setting-item-control .okit-model-slot {
  display: flex;
  align-items: center;
  gap: var(--size-4-1);
  flex: 1 1 14em;
  min-width: 12em;
}
.okit-ep-row > .setting-item-control .okit-model-slot select,
.okit-ep-row > .setting-item-control .okit-model-slot input[type="text"] {
  flex: 1 1 auto;
  min-width: 0;
  text-overflow: ellipsis;
}
.koda-warn {
  display: flex; align-items: center; gap: var(--size-4-1);
  font-size: var(--font-ui-smaller); margin-top: var(--size-4-1);
}
.koda-warn.is-warning { color: var(--text-warning); }
.koda-warn-icon { display: flex; }
.koda-tools-setting { flex-wrap: wrap; }
.koda-tools-setting > .koda-tool-list { flex: 1 1 100%; }
.koda-skills-setting { flex-wrap: wrap; }
.koda-skills-setting > .koda-skill-list { flex: 1 1 100%; }
.koda-skill-list { display: flex; flex-direction: column; margin-top: var(--size-4-2); }
.koda-tool-list { display: flex; flex-direction: column; gap: var(--size-4-2); margin-top: var(--size-4-2); }
.koda-tool-row { display: flex; flex-direction: column; gap: var(--size-4-1); }
.koda-tool-row.is-unavailable { opacity: 0.5; }
.koda-tool-head { display: flex; align-items: baseline; gap: var(--size-4-2); }
.koda-tool-name { font-family: var(--font-monospace); font-size: var(--font-ui-small); }
.koda-tool-hint { font-size: var(--font-ui-smaller); color: var(--text-muted); }
.koda-tool-group { display: flex; flex-direction: column; gap: var(--size-4-2); margin-top: var(--size-4-3); }
.koda-tool-group.koda-warn { flex-direction: row; }
.koda-tool-group-title { font-size: var(--font-ui-small); font-weight: var(--font-semibold); color: var(--text-muted); }
.koda-tool-controls { border-top: none; padding-top: 0; }
.koda-tool-controls > .setting-item-info { display: none; }
.koda-tool-controls > .setting-item-control { flex: 1 1 auto; justify-content: flex-start; }
/* Die Hoehe folgt dem Inhalt (mindestens drei Zeilen): ein festes 'rows' liess eine vierte Zeile zur Haelfte in den unteren Innenabstand ragen.
   'lh' ist die Zeilenhoehe des Feldes, 10px sind Innenabstand und Rahmen. */
.koda-tool-controls textarea { flex: 1 1 auto; width: 100%; min-width: 0; field-sizing: content; min-height: calc(3lh + 10px); }
/* uebernommen aus obsidian-kit src/obsidian/show-text.ts (SHOW_TEXT_CSS) */
/* Gezeigt werden JSON, Kalenderdaten, Befehle und Prompts: volle Breite und Dickte, damit Einrückungen lesbar bleiben. */
.okit-show-text { display: block; width: 100%; box-sizing: border-box; resize: vertical; font-family: var(--font-monospace); font-size: var(--font-ui-small); }

/* .koda-hub (der Container aus view.ts, traegt zusaetzlich .okit-hub-root aus buildHubInto)
   hatte bis zum Review 2026-09-05 keine eigene Regel (Befund 5). Ohne sie ist der Chat-Tab
   ein BLOCK-Container (.okit-hub-panel: height:100%; overflow:auto aus der vendorten
   HUB_CSS unten) — '.koda-log { flex: 1 }' ist dort wirkungslos, die Eingabezeile klebt am
   Ende des Verlaufs statt am unteren Rand, und es scrollt das ganze Panel statt nur der
   Verlauf (Befund 1). Fix ist Spalten-Flex NUR fuer den Chat-Tab, als Nachfahren-Selektor
   unter der plugin-eigenen Klasse: die vendorte '.okit-hub-panel'-Regel bleibt unangetastet
   (Namensraum wird von zwei Kit-Consumern im selben Vault geteilt) und der Kontext-Tab
   behaelt sein normales Block-Scrollverhalten (dafuer reicht '.okit-hub-panel' allein).
   'overflow: hidden' hier + 'overflow-y: auto' an '.koda-log' zusammen: das Panel selbst
   scrollt nicht mehr (kein zweiter Scrollbalken, keine doppelte Scroll-Flaeche), und weil
   '.koda-status'/'.koda-input-bar' als Flex-Kinder mit 'flex: 0 0 auto' ihre Inhaltshoehe
   behalten, bleibt fuer '.koda-log' (flex: 1) genau der Rest — der Verlauf scrollt, die
   Eingabe steht am unteren Rand. */
.koda-hub .okit-hub-panel[data-tab="chat"] { display: flex; flex-direction: column; overflow: hidden; }
/* Spezifitaet: die Regel oben (0,3,0) schlug '.okit-hub-panel.is-hidden' (0,2,0) — der Chat blieb im
 * Kontext-Tab stehen und schob das Kontext-Panel 801 px nach unten, aus dem Bild (gemessen
 * 2026-09-25, Screenshot Etappe 3a; seit 0.13.0 so). */
.koda-hub .okit-hub-panel.is-hidden { display: none; }

/* uebernommen aus obsidian-kit@0.116.0 src/obsidian/hub.ts (HUB_CSS), 2026-12-02 — nie von Hand
   aendern, sondern den Block bei einem Kit-Update ersetzen. Das Kit injiziert kein CSS. */
/* Hub-Tab-Leiste (obsidian-kit: buildHubInto). Die vier nummerierten Zutaten gehören
   zusammen — jede einzeln ist wirkungslos, s. Modulkopf von src/obsidian/hub.ts. */
.okit-hub-root { display: flex; flex-direction: column; height: 100%; overflow: hidden; }
.okit-hub-tabs {
  display: flex;
  flex-wrap: wrap;                 /* (1) erlaubt die zweite Zeile */
  gap: var(--size-2-1);
  flex: 0 0 auto;
  border-bottom: 1px solid var(--background-modifier-border);
}
/* Selektor button.okit-hub-tab (0,1,1) statt .okit-hub-tab (0,1,0): Obsidians 'button'-Regel (0,1,1) malte sonst den Knopfgrund in die Leiste. So stark wie Obsidians 'button:focus-visible'
   und später im Stylesheet, hebt box-shadow: none auch dessen Fokusring auf; darum setzt die Regel 'button.okit-hub-tab:focus-visible' ihn unten selbst. */
button.okit-hub-tab {
  display: flex;
  flex: 1 1 auto;                  /* (2) Basis = Inhaltsbreite, sonst bricht nichts um */
  min-width: 0;                    /* (3) hebt min-width:auto auf, sonst sprengt ein langes Label die Zeile */
  align-items: center;
  justify-content: center;
  gap: var(--size-4-1);
  padding: var(--size-2-3) var(--size-4-2);
  background: transparent;
  border: none;
  border-bottom: 2px solid transparent;
  border-radius: 0;
  box-shadow: none;
  color: var(--text-muted);
  cursor: pointer;
}
.okit-hub-tab-label {              /* (4) ohne eigenes Label-Element kann nichts ellipsieren */
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.okit-hub-tab-icon { display: inline-flex; flex: 0 0 auto; }
/* Option iconOnlyBelow (seit Welle 40): unter der Breite zeigt jeder Tab nur das Icon; das Label-Element ist weg, der Name steht im aria-label am Tab. */
.okit-hub-tabs.is-icon-only .okit-hub-tab-label { display: none; }
.okit-hub-tabs.is-icon-only .okit-hub-tab { min-width: calc(var(--size-4-10) + var(--size-4-1)); padding-inline: var(--size-4-2); }   /* 44 px Tippfläche */
button.okit-hub-tab:hover { color: var(--text-normal); background: var(--background-modifier-hover); }
button.okit-hub-tab:focus-visible { box-shadow: 0 0 0 3px var(--background-modifier-border-focus); }
button.okit-hub-tab.is-active { color: var(--text-normal); border-bottom-color: var(--interactive-accent); }
/* Menü-Modus (Option overflow "menu", seit 0.107.0): die Leiste bleibt einzeilig, was nicht passt, liegt hinter dem Knopf.
   Die Tabs behalten Flex-Basis auto und dürfen nur schrumpfen, wenn ein einzelner Tab breiter ist als die Zeile (dann kürzt das Label-Span). is-measuring
   zwingt die natürliche Breite, mit der das Skript misst; is-overflow nimmt einen Tab aus der Zeile, er bleibt über das Menü erreichbar. */
.okit-hub-bar {
  display: flex;
  align-items: stretch;
  flex: 0 0 auto;
  border-bottom: 1px solid var(--background-modifier-border);
}
.okit-hub-bar > .okit-hub-tabs {
  flex: 1 1 auto;
  min-width: 0;
  flex-wrap: nowrap;
  gap: 0;
  border-bottom: none;
}
.okit-hub-bar > .okit-hub-tabs.is-measuring .okit-hub-tab { flex: 0 0 auto; }
.okit-hub-tab.is-overflow { display: none; }
button.okit-hub-more {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  min-width: calc(var(--size-4-10) + var(--size-4-1));
  padding: var(--size-2-3) var(--size-4-2);
  background: transparent;
  border: none;
  border-bottom: 2px solid transparent;
  border-radius: 0;
  box-shadow: none;
  color: var(--text-muted);
  cursor: pointer;
}
button.okit-hub-more:hover { color: var(--text-normal); background: var(--background-modifier-hover); }
button.okit-hub-more.is-hidden { display: none; }
.okit-hub-content { flex: 1 1 auto; min-height: 0; position: relative; overflow: hidden; }
.okit-hub-panel { height: 100%; overflow: auto; }
.okit-hub-panel.is-hidden { display: none; }

/* uebernommen aus obsidian-kit/src/obsidian/collapsible.ts (COLLAPSIBLE_CSS), 2026-09-05 — nie
   von Hand aendern, sondern den Block bei einem Kit-Update ersetzen. Das Kit injiziert kein CSS. */
.okit-collapsible-header {
  display: flex; align-items: center; gap: var(--size-4-2);
  cursor: pointer; padding: var(--size-4-2) 0;
  font-weight: var(--font-semibold); color: var(--text-normal);
  border-bottom: 1px solid var(--background-modifier-border);
}
.okit-collapsible-header:hover { color: var(--text-accent); }
.okit-collapsible-header:focus-visible {
  outline: 2px solid var(--interactive-accent);
  outline-offset: 2px;
  border-radius: var(--radius-s);
}
.okit-collapsible-chevron { display: inline-flex; color: var(--text-muted); }
.okit-collapsible-body { padding-top: var(--size-4-2); }
.okit-collapsible-body.is-collapsed { display: none; }

/* Kontext-Tab. Chip-Form nach dem vault-rag-Muster ('.vault-rag-ctx-chip'), Zustand hier
   'is-off' statt 'is-pinned': bei vault-rag ist Angeheftetsein die Ausnahme, hier ist es
   das Weglassen. */
.koda-ctx-head { display: flex; align-items: center; gap: var(--size-4-2); padding: var(--size-4-2); }
.koda-ctx-summary { display: flex; align-items: center; gap: var(--size-4-1); font-size: var(--font-ui-smaller); color: var(--text-muted); margin-left: auto; } /* -label und -icon erben Größe und Farbe von hier. */
.koda-ctx-summary.is-ok { color: var(--text-muted); }
.koda-ctx-summary.is-warning { color: var(--text-warning); }
.koda-ctx-summary.is-error { color: var(--text-error); }
.koda-ctx-summary-icon { display: flex; }
.koda-ctx-summary-label { font-size: var(--font-ui-smaller); }
.koda-ctx-body { padding: 0 var(--size-4-2) var(--size-4-2); overflow-y: auto; }
.koda-ctx-chips { display: flex; flex-wrap: wrap; gap: var(--size-2-2); }
.koda-ctx-chip { display: flex; align-items: center; gap: var(--size-2-1); font-size: var(--font-ui-smaller); padding: 2px 6px; border-radius: 10px; background: var(--background-modifier-border); }
.koda-ctx-chip.is-off { opacity: 0.5; text-decoration: line-through; }
.koda-ctx-chip-label { cursor: pointer; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 14em; }
.koda-ctx-chip-hint { color: var(--text-muted); }
.koda-ctx-chip-x { display: flex; cursor: pointer; }
.koda-ctx-chip-x svg { width: 12px; height: 12px; }
.koda-ctx-reset { margin-top: var(--size-4-2); }
.koda-empty { color: var(--text-muted); font-size: var(--font-ui-small); padding: var(--size-4-2) 0; }
.koda-ctx-depth { display: flex; align-items: center; gap: var(--size-2-2); font-size: var(--font-ui-smaller); color: var(--text-muted); }
.koda-ctx-depth button { padding: 0 var(--size-2-2); font-size: var(--font-ui-smaller); }
/* Hinweis ueber den Chips eines Abschnitts (Vault: warum leer, warum die Suche ausfiel). */
.koda-ctx-note { font-size: var(--font-ui-smaller); color: var(--text-muted); margin: var(--size-2-1) 0; }
.koda-ctx-add { display: flex; flex-wrap: wrap; gap: var(--size-2-2); margin-top: var(--size-2-2); }
.koda-ctx-add button { font-size: var(--font-ui-smaller); }
.koda-ctx-turns { display: flex; flex-direction: column; gap: var(--size-4-2); }
.koda-ctx-turn-question { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font-size: var(--font-ui-small); }

/* Tab „Fähigkeiten“ (Plan 1, B7) — nur Theme-Variablen. */
.koda-ab-body { padding: var(--size-4-2); overflow-y: auto; }
.koda-ab-head { display: flex; align-items: center; gap: var(--size-4-2); }
.koda-ab-head-label { font-size: var(--font-ui-smaller); color: var(--text-muted); }
.koda-ab-select { flex: 1; min-width: 0; }
.koda-ab-actions { display: flex; flex-wrap: wrap; gap: var(--size-2-2); margin: var(--size-2-2) 0; }
.koda-ab-actions button { font-size: var(--font-ui-smaller); }
.koda-ab-changes { display: flex; align-items: center; gap: var(--size-2-2); font-size: var(--font-ui-smaller); color: var(--text-muted); margin: var(--size-2-2) 0; }
.koda-ab-reset { font-size: var(--font-ui-smaller); padding: 0 var(--size-2-2); }
.koda-ab-hint { display: flex; align-items: flex-start; gap: var(--size-2-2); font-size: var(--font-ui-smaller); color: var(--text-warning); margin: var(--size-2-1) 0; }
.koda-ab-hint-icon { display: flex; }
.koda-ab-row { display: flex; flex-wrap: wrap; align-items: center; gap: var(--size-2-2); padding: var(--size-2-1) 0; font-size: var(--font-ui-small); }
.koda-ab-row.is-failed { color: var(--text-faint); }
.koda-ab-row.koda-ab-all { color: var(--text-muted); border-bottom: 1px solid var(--background-modifier-border); }
.koda-ab-dot { width: 1em; flex: none; text-align: center; color: var(--interactive-accent); }
.koda-ab-name { flex: 1 1 8em; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.koda-ab-size { color: var(--text-muted); font-size: var(--font-ui-smaller); white-space: nowrap; }
.koda-seg { margin-left: auto; flex: none; }
.koda-ab-toggle { font-size: var(--font-ui-smaller); padding: 2px var(--size-4-2); min-width: 3.5em; }
.koda-ab-toggle.is-off { color: var(--text-muted); }
.koda-ab-footer { margin-top: var(--size-4-2); font-size: var(--font-ui-smaller); color: var(--text-muted); }
.koda-ab-footer.is-warning { color: var(--text-warning); }

/* „/“-Menue im Eingabefeld (obsidian-kit 'textarea-suggest', Stand 0.80.3) — Kit-Vertrag wie oben: verbatim kopiert,
   bei einem Re-Vendor ersetzen (Herkunft: obsidian-kit/src/obsidian/textarea-suggest.ts). */
.okit-suggest-host { position: relative; }
.okit-suggest:not(.is-open) { display: none; }
.okit-suggest {
  position: absolute; z-index: var(--layer-popover);
  left: var(--okit-suggest-left, 0); bottom: var(--okit-suggest-bottom, 0); width: var(--okit-suggest-width, auto);
  max-height: 16em; overflow-y: auto;
  background: var(--background-primary);
  border: var(--border-width) solid var(--background-modifier-border); border-radius: var(--radius-m);
  box-shadow: var(--shadow-s);
  padding: var(--size-2-1);
  font-size: var(--font-ui-small);
}
.okit-suggest-group { padding: var(--size-2-1) var(--size-4-2); color: var(--text-muted); font-size: var(--font-ui-smaller); }
.okit-suggest-item { padding: var(--size-2-2) var(--size-4-2); border-radius: var(--radius-s); cursor: var(--cursor); }
.okit-suggest-item:hover, .okit-suggest-item.is-selected { background: var(--background-modifier-hover); }

/* Bases-Ansicht „Koda-Kontext“ (Plan 2) */
.koda-bases-view { padding: var(--size-4-2); }
.koda-bases-head { display: flex; align-items: center; gap: var(--size-4-2); margin-bottom: var(--size-4-2); }
.koda-bases-meta, .koda-bases-more { font-size: var(--font-ui-smaller); color: var(--text-muted); }
.koda-bases-row { font-size: var(--font-ui-small); padding: var(--size-2-1) 0; border-bottom: 1px solid var(--background-modifier-border); }

/* Segment-Schalter aus obsidian-kit 0.126.0 ('buildSegmentedControl', SEGMENTED_CONTROL_CSS) — Kit-Vertrag: verbatim kopiert, bei einem Re-Vendor ersetzen
   (Herkunft: obsidian-kit/src/obsidian/segmented-control.ts). */
.okit-segmented {
  display: inline-flex; flex-wrap: nowrap; align-items: stretch;
  border: 1px solid var(--background-modifier-border); border-radius: var(--radius-s);
  background: var(--background-secondary); overflow: hidden;
}
.okit-segmented-btn {
  flex: 0 0 auto; margin: 0; padding: var(--size-2-1) var(--size-4-2);
  border: 0; border-radius: 0; box-shadow: none;
  background: transparent; color: var(--text-muted);
  font-size: var(--font-ui-small); cursor: var(--cursor);
}
.okit-segmented-btn + .okit-segmented-btn { border-inline-start: 1px solid var(--background-modifier-border); }
.okit-segmented-btn:hover { background: var(--background-modifier-hover); color: var(--text-normal); }
/* Der gewählte Knopf unterscheidet sich im Schnitt UND durch die Fläche, nicht nur durch Farbe (WCAG 1.4.1). */
.okit-segmented-btn.is-active {
  background: var(--background-primary); color: var(--text-normal); font-weight: var(--font-semibold);
  box-shadow: inset 0 -2px 0 var(--interactive-accent);
}
.okit-segmented-btn:focus-visible { outline: 2px solid var(--interactive-accent); outline-offset: -2px; }
.okit-segmented-btn:disabled { color: var(--text-faint); cursor: not-allowed; }
/* Am Telefon eine Tippfläche von mindestens 44 px (Welle 38, K4; vorher rund 21 px bei allen Trägern). Drei Selektorteile mit Element: die Kit-Mobilregel, damit Obsidians Knopfregeln am Telefon nicht gewinnen. */
.is-mobile .okit-segmented button.okit-segmented-btn {
  min-height: calc(var(--size-4-10) + var(--size-4-1));
  min-width: calc(var(--size-4-10) + var(--size-4-1));
  padding-inline: var(--size-4-3);
}
/* Obsidian zieht die Knöpfe einer Einstellungszeile am Telefon (.is-phone .modal) und in einem Behälter bis 400 px (Containerabfrage, auch am Desktop) auf volle Breite. Im Schalter mit overflow hidden lag damit der zweite Knopf außerhalb des Rahmens. Fünf Klassenteile gewinnen gegen beide Obsidian-Regeln (je vier). */
.setting-item .setting-item-control .okit-segmented[role="radiogroup"] button.okit-segmented-btn { width: auto; max-width: none; }
/* Reicht in der gestapelten Zeile die Breite nicht, bricht der Schalter in weitere Reihen um: jede Beschriftung bleibt ganz, nur eine, die allein nicht in die Zeile passt, bricht an Wortgrenzen. Die breite Zeile am Desktop bleibt unberührt. Die Trennlinien liegen oben und vorn an jedem Knopf; die am Rand liegenden schneidet der Rahmen ab. */
.is-phone .modal .setting-item .setting-item-control .okit-segmented[role="radiogroup"] { flex-wrap: wrap; max-width: 100%; }
.is-phone .modal .setting-item .setting-item-control .okit-segmented[role="radiogroup"] button.okit-segmented-btn {
  flex: 1 1 auto; height: auto; white-space: normal; overflow-wrap: break-word; line-height: var(--line-height-tight); text-align: center;
  border-block-start: 1px solid var(--background-modifier-border); border-inline-start: 1px solid var(--background-modifier-border); margin-block-start: -1px; margin-inline-start: -1px;
}
/* Die Schwelle liegt bei 500 px, nicht bei Obsidians 400: darüber stapelt Obsidian die Zeile nicht, und drei lange Beschriftungen ragten bis rund 480 px aus ihr heraus (gemessen 1.15.1: 66 px bei 410, 26 px bei 450). */
@container (max-width: 500px) {
  .setting-item .setting-item-control .okit-segmented[role="radiogroup"] { flex-wrap: wrap; max-width: 100%; }
  .setting-item .setting-item-control .okit-segmented[role="radiogroup"] button.okit-segmented-btn {
    flex: 1 1 auto; height: auto; white-space: normal; overflow-wrap: break-word; line-height: var(--line-height-tight); text-align: center;
    border-block-start: 1px solid var(--background-modifier-border); border-inline-start: 1px solid var(--background-modifier-border); margin-block-start: -1px; margin-inline-start: -1px;
  }
  body:not(.is-mobile) .setting-item .setting-item-control .okit-segmented[role="radiogroup"] button.okit-segmented-btn { min-height: var(--input-height); }
}

/* Redline aus obsidian-kit 0.89.0 ('renderRedline', REDLINE_CSS) — Kit-Vertrag wie oben (Herkunft: obsidian-kit/src/obsidian/redline.ts). */
.okit-redline {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  line-height: var(--line-height-normal);
}

.okit-redline > * {
  unicode-bidi: isolate;
}

/* Die Marke eines unsichtbaren Zeichens: gerahmt und in Schreibmaschinenschrift, damit niemand sie für Text hält. */
.okit-redline-char {
  display: inline-block;
  direction: ltr;
  unicode-bidi: isolate;
  margin: 0 1px;
  padding: 0 var(--size-2-1);
  border: 1px solid currentColor;
  border-radius: var(--radius-s);
  font-family: var(--font-monospace);
  font-size: var(--font-ui-smaller);
}

.okit-redline-del {
  text-decoration: line-through;
  color: var(--color-orange);
}

.okit-redline-ins {
  text-decoration: underline;
  color: var(--color-blue);
}

/* Kontrast 4,5 zu 1: die rohen Akzentfarben der Themes unterschreiten ihn (Orange hell, Blau dunkel, beide in Kuro hell); gegen den Text gemischt halten sie ihn in Standard, Field Report und Kuro, auf dem Grund des Editors und auf dem der Seitenleiste (dunkel Standard: Einfügung 75 Prozent, gemessen 2026-11-12 mit 4,41 bei 80). */
.theme-light .okit-redline-del { color: color-mix(in srgb, var(--color-orange) 60%, var(--text-normal)); }
.theme-light .okit-redline-ins { color: color-mix(in srgb, var(--color-blue) 60%, var(--text-normal)); }
.theme-dark .okit-redline-del { color: color-mix(in srgb, var(--color-orange) 80%, var(--text-normal)); }
.theme-dark .okit-redline-ins { color: color-mix(in srgb, var(--color-blue) 75%, var(--text-normal)); }

.okit-redline-del[data-author="0"],
.okit-redline-ins[data-author="0"] { color: var(--color-blue); }
.okit-redline-del[data-author="1"],
.okit-redline-ins[data-author="1"] { color: var(--color-orange); }
.okit-redline-del[data-author="2"],
.okit-redline-ins[data-author="2"] { color: var(--color-purple); }
.okit-redline-del[data-author="3"],
.okit-redline-ins[data-author="3"] { color: var(--color-cyan); }
.okit-redline-del[data-author="4"],
.okit-redline-ins[data-author="4"] { color: var(--color-yellow); }
.okit-redline-del[data-author="5"],
.okit-redline-ins[data-author="5"] { color: var(--color-pink); }

/* Autorenplätze gegen den Text gemischt, je Modus (Spezifität größer als die Moduszeilen oben, die Reihenfolge ist egal). Hell brauchen alle sechs Plätze den Anteil, dunkel nur Blau und Pink.
   Je größer der Anteil Text, desto näher rücken die Plätze zusammen: Kontrast und Unterscheidbarkeit gehen hier gegeneinander, die gemessenen Abstände stehen im CHANGELOG. */
.theme-light .okit-redline-del[data-author="0"], .theme-light .okit-redline-ins[data-author="0"] { color: color-mix(in srgb, var(--color-blue) 60%, var(--text-normal)); }
.theme-light .okit-redline-del[data-author="1"], .theme-light .okit-redline-ins[data-author="1"] { color: color-mix(in srgb, var(--color-orange) 60%, var(--text-normal)); }
.theme-light .okit-redline-del[data-author="2"], .theme-light .okit-redline-ins[data-author="2"] { color: color-mix(in srgb, var(--color-purple) 60%, var(--text-normal)); }
.theme-light .okit-redline-del[data-author="3"], .theme-light .okit-redline-ins[data-author="3"] { color: color-mix(in srgb, var(--color-cyan) 45%, var(--text-normal)); }
.theme-light .okit-redline-del[data-author="4"], .theme-light .okit-redline-ins[data-author="4"] { color: color-mix(in srgb, var(--color-yellow) 40%, var(--text-normal)); }
.theme-light .okit-redline-del[data-author="5"], .theme-light .okit-redline-ins[data-author="5"] { color: color-mix(in srgb, var(--color-pink) 50%, var(--text-normal)); }
.theme-dark .okit-redline-del[data-author="0"], .theme-dark .okit-redline-ins[data-author="0"] { color: color-mix(in srgb, var(--color-blue) 75%, var(--text-normal)); }
.theme-dark .okit-redline-del[data-author="5"], .theme-dark .okit-redline-ins[data-author="5"] { color: color-mix(in srgb, var(--color-pink) 90%, var(--text-normal)); }

/* Modellzeile (obsidian-kit model-bar, MODEL_BAR_CSS, 0.74.0) und Denk-Steuerung (thinking-control, THINKING_CONTROL_CSS): wortgleich aus dem Kit, nicht von Hand ändern. */
.okit-model-bar { position: relative; width: 100%; min-width: 0; container-type: inline-size; container-name: okit-model-bar; }
.okit-model-bar-row { display: flex; flex-wrap: nowrap; align-items: center; gap: var(--size-2-2) var(--size-4-1); min-width: 0; }
.okit-model-bar-label { flex: 0 0 auto; color: var(--text-muted); font-size: var(--font-ui-small); white-space: nowrap; }
.okit-model-bar-select { flex: 1 1 auto; min-width: 6em; max-width: 100%; font-size: var(--font-ui-small); text-overflow: ellipsis; }
.okit-model-bar select:disabled { opacity: 0.6; cursor: not-allowed; }
.okit-model-bar-warn { flex: 0 0 auto; display: inline-flex; color: var(--text-warning); }
.okit-model-bar-warn.is-hidden { display: none; }
.okit-model-bar-warn svg { width: var(--icon-xs); height: var(--icon-xs); }
.okit-model-bar .okit-model-bar-hint { display: flex; align-items: flex-start; gap: var(--size-2-2); margin-top: var(--size-2-2); font-size: var(--font-ui-small); line-height: 1.4; color: var(--text-muted); }
.okit-model-bar .okit-model-bar-hint.is-hidden { display: none; }
.okit-model-bar .okit-model-bar-hint .okit-status-icon { flex: 0 0 auto; display: inline-flex; align-items: center; height: 1.4em; color: var(--text-warning); }
.okit-model-bar .okit-model-bar-hint .okit-status-icon svg { width: var(--icon-xs); height: var(--icon-xs); }
.okit-model-bar .okit-model-bar-hint .okit-status-label { min-width: 0; overflow-wrap: anywhere; }
.okit-model-bar-refresh { flex: 0 0 auto; }
/* Tippfläche auf Mobil (44 px, das Symbol bleibt klein): gemessen 30 × 26 ohne diese Regel. */
.is-mobile button.clickable-icon.okit-model-bar-refresh { min-width: calc(var(--size-4-10) + var(--size-4-1)); min-height: calc(var(--size-4-10) + var(--size-4-1)); display: inline-flex; align-items: center; justify-content: center; }
.okit-model-bar-refresh:disabled { opacity: 0.4; cursor: not-allowed; }
.okit-model-bar-refresh svg { width: var(--icon-xs); height: var(--icon-xs); }
.okit-model-bar-refresh.is-loading svg { animation: okit-model-bar-spin 1s linear infinite; }
@keyframes okit-model-bar-spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .okit-model-bar-refresh.is-loading svg { animation: none; } .okit-model-bar-refresh.is-loading { opacity: 0.5; } }
.okit-model-bar .okit-thinking-control { flex: 0 0 auto; }
@container okit-model-bar (width < 340px) { .okit-model-bar .okit-thinking-control select { width: calc(var(--size-2-3) + var(--size-4-6) + 1.2em); min-width: 0; padding-inline: var(--size-2-3) var(--size-4-6); text-overflow: clip; } }
@container okit-model-bar (width < 200px) { .okit-model-bar-row { flex-wrap: wrap; } }
.okit-model-bar-status { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; border: 0; overflow: hidden; white-space: nowrap; }

/* Host-Abstand im Hauptbereich auf dem Handy (0.76.0, Befund der Realprobe am iPhone: 215 px leere Fläche zwischen Senden und Tastatur). Die schwebende Navigationsleiste liegt über dem unteren Rand und braucht Platz
   (--navbar-height plus die echte Safe-Area); bei offener Tastatur verkleinert Obsidian den App-Container selbst und die Leiste ist weg, dann braucht der Host nichts. Zwei Fallen: Obsidian setzt bei offener Tastatur
   die Variable --safe-area-inset-bottom auf die Tastaturhöhe (328 px, darum env() statt der Variable: es bleibt der echte Wert), und es gibt keine Tastaturklasse, nur --keyboard-height (0px, offen die Tastaturhöhe):
   die Zehn macht daraus einen Schalter (Leiste plus Safe-Area sind unter 100 px, 10 x Tastaturhöhe weit darüber, max() fängt es bei 0 ab). Mit der Host-Klasse und vier Klassen: die Regel schlägt Obsidians
   .workspace-leaf-content .view-content (max(var(--safe-area-inset-bottom), var(--size-4-8))), die bei offener Tastatur selbst 328 px ergäbe. Nur im Hauptbereich; in einer Seitenleiste deckt die Schublade die Leiste ab.
   Ungemessen: eine angedockte (nicht schwebende) Leiste, dort bleibt Obsidians Regel.
   Mindestabstand seit Welle 39 (kw39b Teil C): Obsidian legt die schwebende Leiste um --navbar-bottom-offset minus 2 px über den Rand, und der ist max(var(--safe-area-inset-bottom), var(--size-4-3))
   (gemessen im Paket 1.15.1 und im geladenen CSS der Zweitinstanz). Ohne Home-Leiste (iPhone SE, Android: Safe-Area 0) schwebt die Leiste also 10 px über dem Rand, die Reserve mit env() allein
   war 52 statt 62 px, die Fußzeile lag 10 px unter der Leiste (Pilot model-bar-hinweis, 390 x 760 und 390 x 560). Darum max(env(), --size-4-3): am iPhone mit Home-Leiste (34 px) bleibt die Reserve 86 px wie in der
   Realprobe, ohne Home-Leiste 64 px. Die Emulation setzt nur die Variable auf 34 px (body.emulate-mobile), env() bleibt dort 0: ein Pilot stellt die Variable auf env() zurück, sonst misst er ein Gerät, das es nicht gibt. */
.is-mobile.is-floating-nav .mod-root .view-content.okit-chat-host { box-sizing: border-box; padding-bottom: max(0px, calc(var(--navbar-height) + max(env(safe-area-inset-bottom), var(--size-4-3)) - 10 * var(--keyboard-height, 0px))); }

.okit-thinking-control { display: inline-flex; align-items: center; }
.okit-thinking-toggle {
  display: inline-flex; align-items: center; gap: var(--size-2-1);
  height: auto; font-size: var(--font-ui-small); white-space: nowrap;
}
.okit-thinking-toggle.is-off { color: var(--text-muted); }
.okit-thinking-toggle:disabled { opacity: 0.4; cursor: not-allowed; }
/* Gesperrt „immer an“ (Option locked): lesbarer als ein gewöhnlich deaktivierter Knopf, denn die Beschriftung trägt die Aussage, aber erkennbar nicht bedienbar (kein Zeiger, kein Hover). */
.okit-thinking-toggle.is-locked:disabled { opacity: 0.85; cursor: default; }
.okit-thinking-toggle svg { width: var(--icon-xs); height: var(--icon-xs); }
.okit-thinking-control select { font-size: var(--font-ui-small); }
/* Das Symbol vor dem Dropdown in der Modellzeile (Option inModelBar): es zeigt den Zustand ein zweites Mal, der Name steht am Dropdown (das Symbol ist aria-hidden). */
.okit-thinking-icon { display: inline-flex; align-items: center; margin-inline-end: var(--size-2-1); color: var(--icon-color); }
.okit-thinking-icon svg { width: var(--icon-xs); height: var(--icon-xs); }

/* Chat-Verlauf (obsidian-kit chat-archive-css, CHAT_ARCHIVE_CSS, 0.74.0): wortgleich aus dem Kit, nicht von Hand ändern. */
.okit-chat-archive-invalid {
  display: flex;
  align-items: center;
  gap: var(--size-4-1);
  margin-top: var(--size-4-1);
  color: var(--text-error);
  font-size: var(--font-ui-smaller);
}
.okit-chat-archive-invalid.is-hidden { display: none; }
.okit-chat-archive-invalid svg { width: var(--icon-s); height: var(--icon-s); flex: none; }
/* Dialog „Vergangene Chats“: die Zeile ist Obsidians Vorschlagszeile, die zwei Symbole stehen rechts und halten die Wahl der Zeile an (Klick und Tastatur laufen über den Dialog). */
.okit-chat-archive-row { display: flex; align-items: center; justify-content: space-between; gap: var(--size-4-2); }
.okit-chat-archive-text { display: flex; flex-direction: column; gap: var(--size-2-1); min-width: 0; flex: 1 1 auto; }
.okit-chat-archive-title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.okit-chat-archive-date { color: var(--text-muted); font-size: var(--font-ui-smaller); }
.okit-chat-archive-actions { display: flex; align-items: center; gap: var(--size-2-2); flex: none; }
.okit-chat-archive-actions svg { width: var(--icon-s); height: var(--icon-s); }
.okit-chat-archive-delete { color: var(--text-muted); }
.okit-chat-archive-unreadable { padding: var(--size-4-2) var(--size-4-3); color: var(--text-muted); font-size: var(--font-ui-smaller); border-top: var(--border-width) solid var(--background-modifier-border); }
/* Auf Mobil sind die Symbole mindestens 44 px hoch und breit (Zielgröße): 4 × 12 = 48 px. Die Stufe --size-4-11 gibt es in Obsidian nicht (Pilot 2026-10-27: Zielgröße blieb bei 30 × 26 px); die Zeile wächst mit. */
.is-mobile .okit-chat-archive-actions .clickable-icon { min-width: var(--size-4-12); min-height: var(--size-4-12); display: flex; align-items: center; justify-content: center; }

/* Kopier-Knopf aus obsidian-kit 0.89.0 ('createCopyButton', COPY_BUTTON_CSS) — Kit-Vertrag wie oben (Herkunft: obsidian-kit/src/obsidian/copy-button.ts). */
.okit-copy-button { color: var(--text-faint); height: auto; min-width: var(--size-4-6); min-height: var(--size-4-6); padding: var(--size-2-1) var(--size-2-2); }
.okit-copy-button.is-copied { color: var(--text-success); }
.okit-copy-button .svg-icon { width: var(--icon-xs); height: var(--icon-xs); }
.is-mobile .okit-copy-button { position: relative; }
.is-mobile .okit-copy-button::after { content: ""; position: absolute; top: 50%; left: 50%; width: calc(var(--size-4-10) + var(--size-4-1)); height: calc(var(--size-4-10) + var(--size-4-1)); transform: translate(-50%, -50%); }

/* uebernommen aus src/vendor/kit-obsidian/system-prompt-setting.ts (SYSTEM_PROMPT_SETTING_CSS), obsidian-kit 0.111.0 */
.okit-sysprompt-setting { flex-wrap: wrap; }
.okit-sysprompt-setting > .setting-item-control { flex: 1 1 100%; flex-wrap: wrap; justify-content: flex-start; }
.okit-sysprompt-textarea { width: 100%; min-height: 8em; font-family: var(--font-monospace); }
.okit-sysprompt-warnings { flex: 1 1 100%; display: flex; flex-direction: column; gap: var(--size-4-1); margin-top: var(--size-4-1); }
.okit-sysprompt-warnings:empty { display: none; }

/* uebernommen aus src/vendor/kit-obsidian/status-indicator.ts (STATUS_INDICATOR_CSS), obsidian-kit 0.111.0 */
.okit-status { display: flex; gap: var(--size-2-2); align-items: center; font-size: var(--font-ui-small); color: var(--text-muted); }
.okit-status-icon { display: inline-flex; align-items: center; }
.okit-status-icon svg { width: 14px; height: 14px; }
.okit-status.is-ok .okit-status-icon { color: var(--text-success); }
.okit-status.is-error .okit-status-icon { color: var(--text-error); }
.okit-status.is-warning .okit-status-icon { color: var(--text-warning); }
.okit-status.is-checking .okit-status-icon svg { animation: okit-status-spin 1.2s linear infinite; }
@keyframes okit-status-spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .okit-status.is-checking .okit-status-icon svg { animation: none; } }

/* Kit: PROMPT_TEXT_CSS (prompt-text.ts) */
/* Ein Feld füllt die Zeile: eine Adresse oder ein Kommentar ist lang, und ein Feld von Standardbreite schnitt den Platzhalter ab (anysource-sideloader, asl-url-field). */
.okit-prompt-field { display: block; width: 100%; box-sizing: border-box; }
textarea.okit-prompt-field { resize: vertical; min-height: calc(var(--size-4-12) * 2); }
/* Mit Fokus gewinnt Obsidians input:focus (Rand und Schein in der Fokusfarbe, gemessen 1.15.1: der Fehlerrand blieb grau), also nennt die Regel den Fokus mit. */
.okit-prompt-field[aria-invalid="true"], .okit-prompt-field[aria-invalid="true"]:focus { border-color: var(--text-error); }
.okit-prompt-field[aria-invalid="true"]:focus { box-shadow: 0 0 0 2px var(--text-error); }
/* Die Meldung ist Text (der zweite Kanal neben der Randfarbe); leer behält sie ihren Platz nicht, der Dialog darf beim ersten Fehler wachsen. */
.okit-prompt-error { margin: var(--size-4-1) 0 0; color: var(--text-error); font-size: var(--font-ui-small); }
.okit-prompt-error:empty { display: none; }

/* Kit: setting-body-host (obsidian-kit 0.126.0, SETTING_BODY_HOST_CSS) */
/* Der Wirt steht in der Kartengruppe wie eine Zeile: seitlicher Abstand und Trennlinie wie bei den Nachbarn. flow-root hält die Abstände der Kinder im Wirt. */
.setting-group .okit-setting-body:not(.setting-item) { display: flow-root; position: relative; padding-inline: var(--setting-items-padding-x); }
.setting-group .okit-setting-body:not(.setting-item):not(:first-child)::before {
  content: ""; position: absolute; top: calc(-1 * var(--border-width)); inset-inline: var(--setting-items-padding-x);
  border-top: var(--setting-items-divider-width) solid var(--setting-items-divider-color);
}
/* Eigene Zeilen im Block stehen schon eingerückt: ihr seitlicher Abstand entfällt, auch in einer Hülle. */
.setting-group .okit-setting-body:not(.setting-item) > * { --setting-items-padding-x: 0px; }
/* Eine Überschrift (setHeading) rückt Obsidian mit eigenem seitlichem Innenabstand ein, nicht über die Variable oben: ohne diese Regel stünde sie doppelt eingerückt (gemessen 318 statt 302 px, llm-endpoint-manager). */
.setting-group .okit-setting-body:not(.setting-item) .setting-item.setting-item-heading { padding-inline: 0; }
/* Anderer Inhalt bekommt oben und unten den Zeilenabstand; steht vorn oder hinten eine eigene Zeile, bringt sie ihn mit. */
.setting-group .okit-setting-body:not(.setting-item) > :first-child:not(.setting-item) { margin-top: var(--setting-items-padding-y); }
.setting-group .okit-setting-body:not(.setting-item) > :last-child:not(.setting-item) { margin-bottom: var(--setting-items-padding-y); }
.setting-group .okit-setting-body:not(.setting-item) > :first-child:not(.setting-item) > .setting-item:first-child { padding-top: 0; }
.setting-group .okit-setting-body:not(.setting-item) > :first-child:not(.setting-item) > .setting-item:first-child::before { content: none; }
.setting-group .okit-setting-body:not(.setting-item) > :last-child:not(.setting-item) > .setting-item:last-child { padding-bottom: 0; }
/* Eine geschlossene Klapp-Sektion (collapsibleSection) am Ende des Wirts: unter ihrer Überschrift steht nichts, die Linie trennte nur Leerraum ab. */
.setting-group .okit-setting-body:not(.setting-item) > .okit-collapsible.is-collapsed:last-child > .okit-collapsible-header { border-bottom: 0; }
/* Kit: CHANGE_REVIEW_CSS (change-review.ts) — wortgleich, nicht von Hand ändern. */
.okit-change-review-modal .modal-content {
  display: flex;
  flex-direction: column;
  gap: var(--size-4-2);
  min-height: 0;
}

.okit-change-review-intro,
.okit-change-review-coarse {
  font-size: var(--font-ui-small);
  color: var(--text-muted);
  overflow-wrap: anywhere;
}

.okit-change-review-notice {
  padding: var(--size-4-2);
  border: 1px solid var(--background-modifier-border);
  border-inline-start: 3px solid var(--interactive-accent);
  border-radius: var(--radius-s);
  font-size: var(--font-ui-small);
}

.okit-change-review-scroll {
  flex: 1 1 auto;
  min-height: 0;
  max-height: 60vh;
  overflow-y: auto;
}

.okit-change-review-status {
  color: var(--text-error);
  font-weight: var(--font-semibold);
  overflow-wrap: anywhere;
}

.okit-change-review-status:empty {
  display: none;
}

.okit-change-review-modal .modal-button-container {
  flex-wrap: wrap;
  gap: var(--size-4-2);
  margin-top: 0;
}
/* Kit: REVIEW_LIST_CSS (review-list.ts) — wortgleich, nicht von Hand ändern. */
.okit-review {
  display: flex;
  flex-direction: column;
  gap: var(--size-4-2);
}

.okit-review[aria-busy="true"] {
  cursor: progress;
}

.okit-review-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--size-4-2);
}

.okit-review-count {
  font-size: var(--font-ui-small);
  color: var(--text-muted);
}

.okit-review-bulk,
.okit-review-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--size-2-3);
}

.okit-review-items {
  display: flex;
  flex-direction: column;
  gap: var(--size-4-2);
}

.okit-review-card {
  display: flex;
  flex-direction: column;
  gap: var(--size-4-2);
  padding: var(--size-4-2);
  background-color: var(--background-secondary);
  border: 1px solid var(--background-modifier-border);
  border-radius: var(--radius-m);
}

.okit-review-card.is-resolved {
  color: var(--text-faint);
}

.okit-review-card.is-accepted {
  border-color: var(--interactive-accent);
}

.okit-review-card.is-rejected {
  color: var(--text-muted);
  border-style: dashed;
}

/* Entscheidung an den Knöpfen: die Hauptknopf-Farbe liegt auf dem gewählten Knopf (aria-pressed), nicht fest auf Annehmen. Ohne Entscheidung fehlt das Attribut, dann gilt mod-cta. */
.okit-review-actions button.okit-review-accept[aria-pressed="false"] {
  background-color: var(--interactive-normal);
  color: var(--text-normal);
}

.okit-review-actions button.okit-review-reject[aria-pressed="true"] {
  background-color: var(--interactive-accent);
  color: var(--text-on-accent);
}

.okit-review-decided {
  font-size: var(--font-ui-smaller);
  font-weight: var(--font-semibold);
  color: var(--text-muted);
}

.okit-review-card.is-accepted .okit-review-decided {
  color: var(--text-accent);
}

.okit-review-main {
  display: flex;
  flex-direction: column;
  gap: var(--size-2-3);
  cursor: pointer;
  border-radius: var(--radius-s);
}

.okit-review-main.is-static {
  cursor: auto;
}

.okit-review-main:focus-visible {
  box-shadow: 0 0 0 2px var(--background-modifier-border-focus);
}

.okit-review-meta {
  font-size: var(--font-ui-smaller);
  color: var(--text-muted);
}

.okit-review-stale {
  font-size: var(--font-ui-smaller);
  color: var(--text-warning);
}

.okit-review-path {
  font-family: var(--font-monospace);
  font-size: var(--font-ui-smaller);
  color: var(--text-muted);
  overflow-wrap: anywhere;
}

.okit-review-note {
  padding-inline-start: var(--size-4-2);
  border-inline-start: 2px solid var(--interactive-accent);
  font-size: var(--font-ui-small);
  overflow-wrap: anywhere;
}

.okit-review-note-label {
  font-weight: var(--font-semibold);
}

.okit-review-note-text {
  white-space: pre-wrap;
}

.okit-review-anchor {
  padding-inline-start: var(--size-4-2);
  border-inline-start: 2px solid var(--background-modifier-border);
  color: var(--text-muted);
  font-size: var(--font-ui-small);
  overflow-wrap: anywhere;
}

.okit-review-orphan {
  font-size: var(--font-ui-smaller);
  color: var(--text-faint);
}

.okit-review-thread {
  display: flex;
  flex-direction: column;
  gap: var(--size-4-1);
}

.okit-review-text {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font-size: var(--font-ui-small);
}

.okit-review-summary {
  font-size: var(--font-ui-small);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.okit-review-actions button {
  flex: 1 1 auto;
  min-height: var(--input-height);
}

.okit-review-empty {
  padding: var(--size-4-4);
  text-align: center;
  color: var(--text-muted);
  font-size: var(--font-ui-small);
}

.okit-review-body {
  display: flex;
  flex-direction: column;
  gap: var(--size-2-3);
}

.okit-review-found {
  font-weight: var(--font-semibold);
  color: var(--text-normal);
  overflow-wrap: anywhere;
}

.okit-review-context {
  padding-inline-start: var(--size-4-2);
  border-inline-start: 2px solid var(--background-modifier-border);
  color: var(--text-muted);
  font-size: var(--font-ui-small);
  overflow-wrap: anywhere;
}

.okit-review-hit {
  background-color: var(--highlight-background, var(--text-highlight-bg));
  font-weight: var(--font-semibold);
  color: var(--text-normal);
  border-bottom: 1px solid currentcolor;
}

.okit-review-more {
  display: flex;
  flex-direction: column;
  gap: var(--size-2-3);
}

.okit-review-toggle {
  align-self: flex-start;
  min-height: calc(var(--size-4-10) + var(--size-4-1));
}

.okit-review-ways .okit-segmented {
  display: flex;
  width: 100%;
}

.okit-review-ways .okit-segmented-btn {
  flex: 1 1 auto;
  min-height: calc(var(--size-4-10) + var(--size-4-1));
}

.okit-review-owner-label {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--size-4-2);
}

.okit-review-select { display: flex; align-items: center; gap: var(--size-4-2); min-height: var(--size-4-12); }
.okit-review-owner-select {
  flex: 1 1 auto;
  min-height: calc(var(--size-4-10) + var(--size-4-1));
  min-width: 0;
}

.okit-review-also {
  font-size: var(--font-ui-smaller);
  color: var(--text-muted);
  overflow-wrap: anywhere;
}

.okit-review-card[data-author="0"] { border-inline-start: 3px solid var(--color-blue); }
.okit-review-card[data-author="1"] { border-inline-start: 3px solid var(--color-orange); }
.okit-review-card[data-author="2"] { border-inline-start: 3px solid var(--color-purple); }
.okit-review-card[data-author="3"] { border-inline-start: 3px solid var(--color-cyan); }
.okit-review-card[data-author="4"] { border-inline-start: 3px solid var(--color-yellow); }
.okit-review-card[data-author="5"] { border-inline-start: 3px solid var(--color-pink); }
/* Kit: SNAPSHOT_BROWSER_CSS (snapshot-browser.ts) — wortgleich, nicht von Hand ändern. */
.okit-snap-modal {
  width: min(720px, 92vw);
}

.okit-snap-path {
  color: var(--text-muted);
  font-size: var(--font-ui-smaller);
  overflow-wrap: anywhere;
  margin-bottom: var(--size-4-3);
}

.okit-snap-back {
  margin-bottom: var(--size-4-2);
}

.okit-snap-heading {
  font-weight: var(--font-semibold);
  margin-bottom: var(--size-4-2);
}

.okit-snap-note,
.okit-snap-legend,
.okit-snap-large,
.okit-snap-loading,
.okit-snap-empty {
  color: var(--text-muted);
  font-size: var(--font-ui-small);
  margin-bottom: var(--size-4-2);
}

.okit-snap-error {
  color: var(--text-error);
  font-size: var(--font-ui-small);
}

.okit-snap-files {
  font-family: var(--font-monospace);
  font-size: var(--font-ui-smaller);
  overflow-wrap: anywhere;
  margin-bottom: var(--size-4-2);
}

.okit-snap-text {
  max-height: 45vh;
  overflow: auto;
  padding: var(--size-4-2);
  border: var(--border-width) solid var(--background-modifier-border);
  border-radius: var(--radius-s);
  user-select: text;
}

.okit-snap-gap {
  color: var(--text-faint);
  font-size: var(--font-ui-smaller);
  text-align: center;
  padding: var(--size-4-1) 0;
}

.okit-snap-actions {
  display: flex;
  justify-content: flex-end;
  margin-top: var(--size-4-3);
}
/* Kit: VERSION_LIST_CSS (version-list.ts) — wortgleich, nicht von Hand ändern. */
.okit-vlist {
  display: flex;
  flex-direction: column;
  gap: var(--size-2-1);
  margin-bottom: var(--size-4-2);
}

.okit-vlist-heading,
.okit-vlist-group {
  font-size: var(--font-ui-smaller);
  color: var(--text-muted);
}

.okit-vlist-group {
  margin-top: var(--size-4-1);
  color: var(--text-faint);
}

.okit-vlist-items {
  display: flex;
  flex-direction: column;
  gap: var(--size-2-1);
}

.okit-vlist-row {
  display: flex;
  align-items: center;
  gap: var(--size-4-1);
  width: 100%;
  text-align: left;
  padding: var(--size-2-2) var(--size-4-1);
  background-color: transparent;
  box-shadow: none;
  font-size: var(--font-ui-small);
  color: var(--text-muted);
}

.okit-vlist-row:hover {
  background-color: var(--background-modifier-hover);
}

.okit-vlist-row:focus-visible {
  box-shadow: 0 0 0 2px var(--background-modifier-border-focus);
}

.okit-vlist-row.is-active {
  background-color: var(--background-modifier-hover);
  color: var(--text-normal);
}

.okit-vlist-no {
  color: var(--text-faint);
  flex-shrink: 0;
}

/* align-items: center, weil Obsidian Knöpfen eine feste Höhe gibt (--input-height, am Handy höher): mit baseline klebte der Text am oberen Rand. */

/* Schmale Seitenleiste (Befund Diachronic, 2026-10-22): die Meta-Spalte war starr und verdrängte das Label. Jetzt ist die Meta auf 45 %
   der Zeile gedeckelt und wird mit einer Ellipse gekürzt (der volle Text steht im title); das Label darf unter seinen Inhalt schrumpfen
   (min-width: 0), sonst ließe die automatische Mindestgröße von Flex-Items die Zeile überlaufen.
   Farbe --text-muted: --text-faint war auf der grauen Hover-Zeile hell und dunkel kaum lesbar (vault-crews, Obsidian 1.15.1). */
.okit-vlist-meta {
  color: var(--text-muted);
  flex: 0 1 auto;
  min-width: 0;
  max-width: 45%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.okit-vlist-label {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
/* Kit: CRITIC_REVIEW_CSS (critic-review-panel.ts) — wortgleich, nicht von Hand ändern. */
.okit-critic-review {
  display: flex;
  flex-direction: column;
  gap: var(--size-4-2);
}

.okit-critic-review-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--size-4-2);
  padding: var(--size-4-4);
  text-align: center;
  color: var(--text-muted);
}

.okit-critic-review-revise {
  min-height: var(--input-height);
}

.okit-critic-review .okit-review-card.is-focused {
  box-shadow: 0 0 0 2px var(--interactive-accent);
}
/* Kit: CRITIC_EDITOR_CSS (critic-editor.ts) — wortgleich, nicht von Hand ändern. */
.okit-critic-decisions { display: inline-flex; gap: var(--size-2-1); margin: 0 var(--size-2-1); vertical-align: baseline; white-space: nowrap; }
.okit-critic-decisions button { padding: 0 var(--size-4-2); height: auto; min-height: var(--size-4-5); line-height: var(--line-height-tight); font-size: var(--font-ui-smaller); }
.okit-critic-ins {
  text-decoration: underline;
  color: var(--color-blue);
}

.okit-critic-del {
  text-decoration: line-through;
  color: var(--color-orange);
}

/* Obsidians eigene Durchstreichung über der Ersetzung (aus den Tilden) gilt ab dem Trenner nicht: durchgestrichen ist nur der alte Text, die Unterstreichung der Einfügung bleibt. */
.cm-content .okit-critic-sub-new span.cm-strikethrough {
  text-decoration: none;
}

.okit-critic-hl {
  background-color: var(--text-highlight-bg);
}

.okit-critic-comment {
  color: var(--text-muted);
  font-style: italic;
}

.okit-critic-delim {
  color: var(--text-faint);
}

/* Der gefaltete Block: eine gedämpfte Zeile statt langer Rohzeilen. Der Pfeil in der Zeile ist der zweite Kanal neben der Farbe. Die Zeile ist ein
   Klickziel und trägt --text-muted: --text-faint hatte im hellen Theme 2,27:1 (gemessen 2026-10-23), gefordert sind 4,5:1 (WCAG AA). */
.okit-critic-fold {
  display: block; padding: var(--size-2-1) 0;
  color: var(--text-muted); font-size: var(--font-smaller);
  border-radius: var(--radius-s); cursor: var(--cursor);
}
.okit-critic-fold:hover { background: var(--background-modifier-hover); color: var(--text-normal); }
.okit-critic-fold:focus-visible { outline: 2px solid var(--interactive-accent); outline-offset: -2px; }

/* Kontrast 4,5 zu 1: dieselben Mischungen gegen den Text wie REDLINE_CSS, dort gemessen und begründet; tests/redline-kontrast.test.ts hält beide gleich. Diese vier Zeilen stehen vor den Autorenplätzen: gleiche Spezifität, dahinter überschrieben sie im Dunklen die Plätze 1 bis 4. Roh lagen Löschung hell bei 2,95 und Einfügung dunkel bei 4,24 (Obsidian 1.16.2, Leseansicht). */
.theme-light .okit-critic-del { color: color-mix(in srgb, var(--color-orange) 60%, var(--text-normal)); }
.theme-light .okit-critic-ins { color: color-mix(in srgb, var(--color-blue) 60%, var(--text-normal)); }
.theme-dark .okit-critic-del { color: color-mix(in srgb, var(--color-orange) 80%, var(--text-normal)); }
.theme-dark .okit-critic-ins { color: color-mix(in srgb, var(--color-blue) 75%, var(--text-normal)); }

.okit-critic-ins[data-author="0"], .okit-critic-del[data-author="0"] { color: var(--color-blue); }
.okit-critic-ins[data-author="1"], .okit-critic-del[data-author="1"] { color: var(--color-orange); }
.okit-critic-ins[data-author="2"], .okit-critic-del[data-author="2"] { color: var(--color-purple); }
.okit-critic-ins[data-author="3"], .okit-critic-del[data-author="3"] { color: var(--color-cyan); }
.okit-critic-ins[data-author="4"], .okit-critic-del[data-author="4"] { color: var(--color-yellow); }
.okit-critic-ins[data-author="5"], .okit-critic-del[data-author="5"] { color: var(--color-pink); }
.theme-light .okit-critic-del[data-author="0"], .theme-light .okit-critic-ins[data-author="0"] { color: color-mix(in srgb, var(--color-blue) 60%, var(--text-normal)); }
.theme-light .okit-critic-del[data-author="1"], .theme-light .okit-critic-ins[data-author="1"] { color: color-mix(in srgb, var(--color-orange) 60%, var(--text-normal)); }
.theme-light .okit-critic-del[data-author="2"], .theme-light .okit-critic-ins[data-author="2"] { color: color-mix(in srgb, var(--color-purple) 60%, var(--text-normal)); }
.theme-light .okit-critic-del[data-author="3"], .theme-light .okit-critic-ins[data-author="3"] { color: color-mix(in srgb, var(--color-cyan) 45%, var(--text-normal)); }
.theme-light .okit-critic-del[data-author="4"], .theme-light .okit-critic-ins[data-author="4"] { color: color-mix(in srgb, var(--color-yellow) 40%, var(--text-normal)); }
.theme-light .okit-critic-del[data-author="5"], .theme-light .okit-critic-ins[data-author="5"] { color: color-mix(in srgb, var(--color-pink) 50%, var(--text-normal)); }
.theme-dark .okit-critic-del[data-author="0"], .theme-dark .okit-critic-ins[data-author="0"] { color: color-mix(in srgb, var(--color-blue) 75%, var(--text-normal)); }
.theme-dark .okit-critic-del[data-author="5"], .theme-dark .okit-critic-ins[data-author="5"] { color: color-mix(in srgb, var(--color-pink) 90%, var(--text-normal)); }
/* Eingabe oben (Einstellung „Eingabe-Position“): die Linie darunter zieht schon die Statuszeile, eine eigene ergäbe sie doppelt. */
.koda-input-bar.koda-input-top { border-top: 0; }
/* Kit: SETTINGS_OVERVIEW_CSS (settings-overview.ts) — wortgleich, nicht von Hand ändern. */
.okit-overview-warning .okit-status { font-size: var(--font-ui-medium); color: var(--text-normal); }
.okit-overview-jump { cursor: var(--cursor-link); }
.okit-overview-jump:focus-visible { box-shadow: 0 0 0 2px var(--background-modifier-border-focus); border-radius: var(--radius-s); }
.okit-overview-jump .setting-item-control { flex: 0 0 auto; gap: var(--size-4-2); }
.okit-overview-value { color: var(--text-muted); font-size: var(--font-ui-small); max-width: 9em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.okit-overview-chevron { display: flex; color: var(--text-muted); }
.okit-overview-jump .okit-status-label { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; border: 0; overflow: hidden; white-space: nowrap; }
.setting-item.okit-overview-jump { align-items: center; }
.is-phone .modal .setting-item.okit-overview-jump { flex-direction: row; align-items: center; }
.is-phone .modal .setting-item.okit-overview-jump .setting-item-info { flex: 1 1 0; min-width: 0; }
.is-phone .modal .setting-item.okit-overview-jump .setting-item-control { width: auto; justify-content: flex-end; }
/* Kit: SETTING_STATUS_CSS (setting-status.ts) — wortgleich, nicht von Hand ändern. */
.okit-setting-status-host { flex-wrap: wrap; }
.okit-setting-status-host > .setting-item-info { flex: 1 1 12em; }
.okit-setting-status-host > .setting-item-control { flex: 0 1 auto; margin-inline-start: auto; }
.okit-setting-status { flex: 1 1 100%; display: flex; flex-direction: column; gap: var(--size-4-1); margin-top: var(--size-4-1); }
.okit-setting-status:empty { display: none; }
.okit-setting-status .okit-status-label { overflow-wrap: anywhere; }

/* uebernommen aus obsidian-kit src/obsidian/chat-window.ts (CHAT_WINDOW_CSS) */
.okit-chat { display: flex; flex-direction: column; min-height: 0; height: 100%; gap: var(--size-4-2); }
.okit-chat-top { flex: 0 0 auto; display: flex; align-items: flex-start; gap: var(--size-4-2); }
.okit-chat-top > .okit-chat-header { flex: 1 1 auto; min-width: 0; }
.okit-chat-header:empty { display: none; }
.okit-chat-top > .okit-chat-new { flex: 0 0 auto; margin-inline-start: auto; }
.okit-chat-log { flex: 1 1 auto; min-height: 0; overflow-y: auto; display: flex; flex-direction: column; gap: var(--size-4-3); }
.okit-chat-round { display: flex; flex-direction: column; gap: var(--size-4-2); user-select: text; }
.okit-chat-turn { display: flex; flex-direction: column; gap: var(--size-4-2); min-width: 0; }
.okit-chat-turn.is-user {
  flex-direction: row; align-items: flex-start; justify-content: space-between; gap: var(--size-4-2);
  padding: var(--size-4-2) var(--size-4-3); border-radius: var(--radius-m);
  background: var(--background-secondary);
  /* Zweiter Kanal neben der Fläche: in einer Seitenleiste hat sie dieselbe Farbe wie der Grund (gemessen: Kontrast 1,000:1, hell wie dunkel). Der Rand trägt die Abgrenzung allein, und
     background-modifier-border liegt im Standardtheme bei 1,18:1 (hell) und 1,17:1 (dunkel) zum Grund. Gemessen in Welle 28 (Pilot chat-rand, vier Themes, hell und dunkel, 260/300/520 px):
     text-faint gibt 2,12:1 und 2,57:1, ruhig im Bild; background-modifier-border-hover nur 1,29:1 und 1,40:1 (in Outpost hell sogar weniger als der alte Rand). */
  border: 1px solid var(--text-faint);
}
/* Dieselbe Größe wie der Antwortkörper (okit-stream-body in STREAM_AREA_CSS): vorher erbte die Frage 15 px, die Antwort setzte 13 px. */
.okit-chat-user-col { display: flex; flex-direction: column; gap: var(--size-2-1); min-width: 0; flex: 1 1 auto; }
.okit-chat-name { font-size: var(--font-ui-smaller); font-weight: var(--font-semibold); color: var(--text-muted); }
.okit-chat-text { white-space: pre-wrap; overflow-wrap: anywhere; min-width: 0; font-size: var(--font-ui-small); line-height: var(--line-height-normal); }
.okit-chat-steps:empty { display: none; }
.okit-chat-actions { display: flex; gap: var(--size-4-1); }
.okit-chat-actions:empty { display: none; }
.okit-chat-note { display: flex; flex-wrap: wrap; align-items: center; gap: var(--size-4-2); font-size: var(--font-ui-small); }
.okit-chat-note:empty { display: none; }
.okit-chat-error { color: var(--text-error); }
.okit-chat-aborted, .okit-chat-hint { color: var(--text-muted); }
.okit-chat-after:empty { display: none; }
.okit-chat-composer { flex: 0 0 auto; display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: var(--size-4-2); }
/* Standardanordnung (0.74.0, ein Grid statt der Spalte): jede Zeile des Composers ist eine Gitterzeile über die ganze Breite, Neu/Verlauf links und Senden rechts teilen sich die letzte. Die Reihenfolge steht in order, nicht im DOM. */
.okit-chat-composer > * { grid-column: 1 / -1; min-width: 0; order: 1; }
.okit-chat-composer > .okit-model-bar { order: -1; }
.okit-chat-composer-extra { order: 0; }
.okit-chat-buttons-start { grid-column: 1; order: 2; }
.okit-chat-send { grid-column: 3; order: 3; }
.okit-chat-composer-extra:empty { display: none; }
.okit-chat-input { width: 100%; height: var(--okit-input-height, auto); resize: none; max-height: 12em; overflow-y: auto; }
.okit-chat-buttons-start { display: flex; align-items: center; gap: var(--size-2-2); }
.okit-chat-new svg { width: var(--icon-s); height: var(--icon-s); }
.okit-chat-new:disabled { opacity: 0.4; cursor: not-allowed; }
.okit-chat-archive svg { width: var(--icon-s); height: var(--icon-s); }
.okit-chat-archive:disabled { opacity: 0.4; cursor: not-allowed; }
.okit-chat-statusbar {
  flex: 0 0 auto; display: flex; align-items: center; justify-content: space-between; gap: var(--size-4-2);
  font-size: var(--font-ui-small); color: var(--text-muted);
}
.okit-chat-status:empty, .okit-chat-timer:empty { display: none; }
.okit-chat-empty { display: flex; flex-direction: column; align-items: flex-start; gap: var(--size-4-2); padding: var(--size-4-4); }
.okit-chat-empty.is-note { flex-direction: row; flex-wrap: wrap; align-items: center; justify-content: space-between; padding: var(--size-4-2) var(--size-4-3); border: var(--border-width) solid var(--background-modifier-border); border-radius: var(--radius-m); }
.okit-chat-empty.is-note .okit-chat-empty-text { flex: 1 1 12em; min-width: 0; }
.okit-chat-empty-title { font-weight: var(--font-semibold); }
.okit-chat-empty-text { margin: 0; color: var(--text-muted); }
.okit-chat-hint { font-size: var(--font-ui-small); }
.okit-chat--input-top { flex-direction: column; }
/* Tippfläche auf Mobil: Neu und Verlauf sind 44 px groß (Obsidian setzt ein Symbolknopf dort sonst nur auf Symbolgröße plus Rand, gemessen 30 × 26). Das Symbol bleibt klein und mittig, nur der Knopf wächst. Mit :not(.okit-chat-hidden): die Regel setzt display, und mit ihrer Spezifität schlüge sie das Verbergen (0.76.0: der Verlauf-Knopf stand bei Aufbewahrung 0 am Handy sichtbar da). */
.is-mobile button.clickable-icon.okit-chat-new:not(.okit-chat-hidden), .is-mobile button.clickable-icon.okit-chat-archive:not(.okit-chat-hidden) { min-width: calc(var(--size-4-10) + var(--size-4-1)); min-height: calc(var(--size-4-10) + var(--size-4-1)); display: flex; align-items: center; justify-content: center; }
/* Kompakter Composer bei geringer Höhe. Die Höhe fragt ein @media ab (die Wurzel hat keine feste Höhe, ein Container mit Höhenabfrage bräuchte eine), die Breite ein Container auf der Wurzel; alles in einem Block, damit Neukopieren genügt. */
@media (max-height: 640px) {
  .okit-chat { container-type: inline-size; container-name: okit-chat; }
  .is-mobile .okit-chat:not(.okit-chat--input-top) { position: relative; }
  /* Die Modellzeile in die untere Zeile falten, aber nur, wo sie dort Platz hat (ab 20 em Breite, auch auf einem schmalen Handy mit Denkstufe; darunter, etwa in einer schmalen Seitenleiste, bleibt die Standardanordnung).
     Zeile eins: Eingabe und Senden. Zeile zwei: Neu, Verlauf und die Modellzeile. Senden steht neben der Eingabe, damit es nie neben Neu liegt (Fehlklick) und die Modellzeile mit Denkstufe neben Neu und Verlauf (je 44 px auf Mobil) Platz hat. */
  @container okit-chat (min-width: 20em) {
    .okit-chat-composer > .okit-chat-input { grid-column: 1 / 3; order: 1; }
    .okit-chat-composer > .okit-chat-send { grid-column: 3; order: 2; align-self: end; }
    .okit-chat-composer > .okit-chat-buttons-start { grid-column: 1; order: 3; }
    .okit-chat-composer > .okit-model-bar { grid-column: 2 / -1; order: 4; width: auto; }
    .okit-chat-composer > .okit-model-bar .okit-model-bar-row { flex-wrap: nowrap; }
    .okit-chat-composer > .okit-model-bar .okit-model-bar-select { min-width: 6em; }
    /* Der Modellname behält den Platz, die Denkstufe schrumpft auf ihr Zeichen (0.76.0, Entscheidung Johannes 2026-11-02): der Eintrag des Dropdowns beginnt mit dem Zeichen der Stufe, das geschlossene Dropdown wird
       darauf beschnitten; die aufgeklappte Liste und der Name (aria-label) tragen den vollen Stufennamen. Das Symbol davor bleibt, es sagt, wofür das Zeichen steht.
       Breite = Innenabstand + ein Zeichen (gemessen im Pilot: bei 3,2 em, genau dem Standard-Innenabstand, bleibt kein Platz und das Zeichen verschwindet ganz; mit dem Standard-Innenabstand und Platz für das Zeichen verlöre der Name 20 px und würde gekürzt). */
    .okit-chat-composer > .okit-model-bar .okit-thinking-control select { width: calc(var(--size-2-3) + var(--size-4-6) + 1.2em); min-width: 0; padding-inline: var(--size-2-3) var(--size-4-6); text-overflow: clip; }
    /* Auf Mobil reserviert die Zustandszeile hier keinen Platz mehr: sie ersetzt, solange die Antwort läuft, die Modellzeile (die Zeile ist dann gesperrt) an derselben Stelle der unteren Zeile, ohne Höhensprung
       und ohne ein anderes Element zu überdecken. Fertig, gestoppt und Fehler stehen im Gespräch selbst (Zeile, Hinweis), die Zustandszeile fehlt dann. Die Höhe der unteren Zeile ist die Tippfläche (44 px). */
    .is-mobile .okit-chat:not(.okit-chat--input-top) .okit-chat-statusbar {
      position: absolute; inset-inline-end: 0; bottom: 0; height: calc(var(--size-4-10) + var(--size-4-1)); gap: var(--size-4-2); align-items: center; pointer-events: none;
    }
    .is-mobile .okit-chat:not(.okit-chat--input-top) .okit-chat-statusbar:not(.is-live) { display: none; }
    .is-mobile .okit-chat:not(.okit-chat--input-top) .okit-chat-composer.is-live > .okit-model-bar { visibility: hidden; }
  }
}
/* Host-Abstand im Hauptbereich auf dem Handy (0.76.0, Befund der Realprobe am iPhone: 215 px leere Fläche zwischen Senden und Tastatur). Die schwebende Navigationsleiste liegt über dem unteren Rand und braucht Platz
   (--navbar-height plus die echte Safe-Area); bei offener Tastatur verkleinert Obsidian den App-Container selbst und die Leiste ist weg, dann braucht der Host nichts. Zwei Fallen: Obsidian setzt bei offener Tastatur
   die Variable --safe-area-inset-bottom auf die Tastaturhöhe (328 px, darum env() statt der Variable: es bleibt der echte Wert), und es gibt keine Tastaturklasse, nur --keyboard-height (0px, offen die Tastaturhöhe):
   die Zehn macht daraus einen Schalter (Leiste plus Safe-Area sind unter 100 px, 10 x Tastaturhöhe weit darüber, max() fängt es bei 0 ab). Mit der Host-Klasse und vier Klassen: die Regel schlägt Obsidians
   .workspace-leaf-content .view-content (max(var(--safe-area-inset-bottom), var(--size-4-8))), die bei offener Tastatur selbst 328 px ergäbe. Nur im Hauptbereich; in einer Seitenleiste deckt die Schublade die Leiste ab.
   Ungemessen: eine angedockte (nicht schwebende) Leiste, dort bleibt Obsidians Regel.
   Mindestabstand seit Welle 39 (kw39b Teil C): Obsidian legt die schwebende Leiste um --navbar-bottom-offset minus 2 px über den Rand, und der ist max(var(--safe-area-inset-bottom), var(--size-4-3))
   (gemessen im Paket 1.15.1 und im geladenen CSS der Zweitinstanz). Ohne Home-Leiste (iPhone SE, Android: Safe-Area 0) schwebt die Leiste also 10 px über dem Rand, die Reserve mit env() allein
   war 52 statt 62 px, die Fußzeile lag 10 px unter der Leiste (Pilot model-bar-hinweis, 390 x 760 und 390 x 560). Darum max(env(), --size-4-3): am iPhone mit Home-Leiste (34 px) bleibt die Reserve 86 px wie in der
   Realprobe, ohne Home-Leiste 64 px. Die Emulation setzt nur die Variable auf 34 px (body.emulate-mobile), env() bleibt dort 0: ein Pilot stellt die Variable auf env() zurück, sonst misst er ein Gerät, das es nicht gibt. */
.is-mobile.is-floating-nav .mod-root .view-content.okit-chat-host { box-sizing: border-box; padding-bottom: max(0px, calc(var(--navbar-height) + max(env(safe-area-inset-bottom), var(--size-4-3)) - 10 * var(--keyboard-height, 0px))); }
/* Beim Tippen am Telefon (W46, Realprobe 2026-12-03: über der Tastatur blieb eine Zeile Antwort): solange die Eingabe den Fokus hat, weichen Tab-Leiste des Hubs, Kopf, Modellzeile und alles im Einschub über dem Textfeld
   (Kontextzeile, Chips). Das Fenster setzt okit-chat-typing an sich und am Hub darüber und nimmt es erst nach dem Tipp wieder weg, der den Fokus genommen hat. Nur .is-phone: Desktop und Tablet bleiben, wie sie sind.
   Im Einschub bleibt stehen, was okit-chat-keep trägt oder gerade is-open ist (ein Wirt, der beim Tippen einen eigenen Knopf zum Aufklappen anbietet, settings-assistant). */
.is-phone .okit-hub-root.okit-chat-typing > .okit-hub-tabs, .is-phone .okit-hub-root.okit-chat-typing > .okit-hub-bar { display: none; }
.is-phone .okit-chat.okit-chat-typing > .okit-chat-top, .is-phone .okit-chat.okit-chat-typing > .okit-chat-composer > .okit-model-bar { display: none; }
.is-phone .okit-chat.okit-chat-typing > .okit-chat-composer > .okit-chat-composer-extra > :not(.is-open):not(.okit-chat-keep) { display: none; }
/* Ans Ende UND mit der Wurzelklasse davor: die Regeln oben setzen display auf flex, und bei gleicher Spezifität gewönne die spätere. Im Fake-DOM der Tests
   unsichtbar, im echten Renderer blieb der Verlauf unter dem Leerzustand stehen (Pilot, 2026-10-23). */
.okit-chat .okit-chat-hidden { display: none; }

/* Kit: REQUEST_SECTION_CSS (request-section.ts) — über chat-window (watchTyping) in der Importmenge, wortgleich, nicht von Hand ändern. */
.okit-request-warning { color: var(--text-warning); margin: var(--size-4-2) 0; }
.okit-request-note { color: var(--text-muted); font-size: var(--font-ui-small); }
.okit-request-own { border-color: var(--interactive-accent); }
.okit-request-last { font-size: var(--font-ui-smaller); background: var(--background-secondary); padding: var(--size-4-2); border-radius: var(--radius-s); white-space: pre-wrap; }
.okit-request-status { display: flex; gap: var(--size-4-2); align-items: center; margin-top: var(--size-4-2); }
.okit-request-status.is-ok { color: var(--text-success); }
.okit-request-status.is-warning { color: var(--text-warning); }
.okit-request-status.is-error { color: var(--text-error); }
.okit-request-deviation-action { margin-inline-start: var(--size-4-2); }
.okit-request-deviation { color: var(--text-muted); font-size: var(--font-ui-small); padding-left: var(--size-4-6); }
/* Kit: MODAL_TITLE_CSS (src/obsidian/confirm.ts). */
body:not(.is-phone) .okit-titled-modal .modal-title { padding-inline-end: var(--size-4-8); }
body.is-phone .okit-titled-modal .modal-title { padding-inline: var(--size-4-16); white-space: normal; text-overflow: clip; overflow-wrap: anywhere; }

/* Kit: LINE_LIST_CSS (line-list-setting.ts) — wortgleich, nicht von Hand ändern. */
.okit-line-list { flex-wrap: wrap; }
.okit-line-list > .setting-item-info { flex: 1 1 100%; }
.okit-line-list > .setting-item-control { flex: 1 1 100%; justify-content: flex-start; margin-top: var(--size-4-2); }
.okit-line-list-textarea { width: 100%; min-height: 6em; resize: vertical; font-family: var(--font-monospace); }
`;
