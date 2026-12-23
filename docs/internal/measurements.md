---
plugin: koda-agent
bereich: internal
summary: "Gemessenes, das eine Voreinstellung oder eine Bauart trägt und sich nicht aus dem Code ablesen lässt."
---

# Messungen — worauf Voreinstellungen beruhen

Gemessenes, das eine Voreinstellung oder eine Bauart trägt und sich nicht aus dem Code ablesen lässt. Gründe zu den Entscheidungen: [`decisions.md`](decisions.md). Alle Werte gelten für den genannten Stand; vor dem Kippen einer Voreinstellung neu messen.

## Natives Tool-Calling (2026-08-05, LM Studio)

`qwen/qwen3.6-27b` und `google/gemma-4-26b-a4b-qat` riefen in drei Fällen (Suche, Lesen, kein Werkzeug nötig) verlässlich nativ auf, ohne falsch-positiven Aufruf. Deshalb ist `textFallback` in der Voreinstellung aus; der Text-Parser bleibt für Modelle ohne natives Tool-Calling. Nachmessen: `npm run lab:tools -- --model <id>` (ein Modell je Lauf, sonst dominiert die Ladezeit).

## Zwei Nutzer-Nachrichten hintereinander (2026-08-18, LM Studio)

Acht Modelle (vier Gemma, vier Qwen) nahmen `[user, user]` ohne Fehler an. Dass die Verdichtung frühere Nutzer-Nachrichten zu einer zusammenfasst, ist damit Vorsorge für strengere Chat-Templates und nicht durch Messung erzwungen; es schadet nicht. Nachmessen: `npm run lab:tools -- --alternation`.

## Bases-View-API (2026-09-06, Obsidian 1.14.0)

Was der Code der Bases-Ansicht voraussetzt:

- Die View entsteht erst, wenn eine Base mit ihrem Ansichtstyp geöffnet wird; eine eingebettete Base (`![[x.base]]`) erzeugt sie, lieferte ihr aber in 20 s keine Daten.
- Werttypen lassen sich nur mit `instanceof` unterscheiden, `constructor.name` ist minifiziert. Ein fehlender Wert ist ein `NullValue`, eine unbekannte Formel echtes `null`; `isTruthy()` trennt „fehlt“ nicht von `false` oder `0`.
- `toString()` liefert die Darstellung, nicht den Rohwert (eine Dauer als lokalisierte Prosa).
- Eine Base im Hintergrund meldet nichts; `data` und jede `BasesEntry` werden bei jedem Update ersetzt, alte Objekte antworten still mit dem alten Wert.
- `config.get` kennt den in `options` deklarierten Default nicht; er gehört in den Lesecode.
- `config.set` schreibt die ganze `.base` neu und streicht dabei das Präfix `note.` in `order` und `sort`.
