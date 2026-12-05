// vendored from obsidian-kit@0.130.0, src/apps/koda-agent/core/lang.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/* Welche Sprache gilt — und wann sie ermittelt wird.
 *
 * Anlass (gemessen 2026-08-30 im laufenden Obsidian): Koda sprach Englisch, obwohl Obsidian
 * deutsch lief. Der Grund war NICHT die Erkennung, sondern ihr Zeitpunkt: `applyLanguage()`
 * hing an `saveSettings()` und ermittelte die Auto-Sprache dadurch immer wieder neu. Der
 * Kit-Modulkopf von `i18n.ts` schreibt ausdruecklich das Gegenteil vor — „ruft setLang()
 * einmalig beim onload" —, und die Nachbarn halten sich daran (`llm-lab/src/main.ts:20`:
 * `setLang(pickLang(getLanguage()))`, einmal). Auf derselben Maschine, in derselben Sitzung
 * war llm-lab deutsch und Koda englisch.
 *
 * Seit Welle 39 trägt das Kit `initPluginLanguage` diese Regel (Fehlschlag behält die bisherige Sprache); hier bleiben die Typen.
 *
 * Damals: die Auto-Sprache wird EINMAL ermittelt und danach wiederverwendet. Eine
 * ausdrueckliche Einstellung wirkt weiterhin sofort — nur die Erkennung friert ein, und
 * genau so ist sie gedacht.
 *
 * Zweiter Teil derselben Lehre: eine misslungene Erkennung ist kein Ergebnis. Vorher fing
 * `safeGetLanguage()` jeden Fehler ab und gab "" zurueck, woraus `pickLang` stillschweigend
 * "en" machte — ein Fehler wurde so zu einer Aussage. `detect` meldet den Fehlschlag jetzt
 * als `null`, und der wird weder als Sprache ausgegeben noch eingefroren. */

export type Lang = "en" | "de";
export type LanguageSetting = "auto" | Lang;
