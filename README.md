# RRR – Rückrunden-Rallye

Dashboard für die Rückrunden-Auswertung (RAQ) der RRR-Liga im Kicker-Managerspiel.

**RAQ** = Gesamtrang am Referenzspieltag ÷ aktueller Gesamtrang. Ab 1 ist es eine Verbesserung;
eine Verschlechterung wird als negativer Kehrwert gezeigt (Rang verdoppelt = −2,00).

## So funktioniert es

- `scripts/update.py` holt die Daten über die öffentliche Kicker-Schnittstelle (ohne Login)
  und schreibt sie nach `docs/data/`.
- Der Workflow `.github/workflows/update.yml` läuft montags und donnerstags stündlich von etwa 8 bis 13 Uhr deutscher Zeit
  und zusätzlich täglich gegen 18:23 Uhr (Sommerzeit: 19:23 Uhr). GitHub startet geplante Läufe oft etwas später.
- Ein geplanter Lauf prüft zuerst nur, ob ein neuer Spieltag fertig gewertet ist. Erst dann werden alle Spieler abgefragt.
- Änderungen an `data/spieler.csv`, `data/config.json`, `scripts/update.py` oder am Workflow starten das Update sofort.
  Von Hand geht es unter *Actions → Kicker-Daten aktualisieren → Run workflow*.
- Gespeichert wird nur, wenn sich etwas geändert hat.
- Die Seite in `docs/` wird über GitHub Pages ausgeliefert.

## Pflege

- **Forum-Namen nachtragen:** `data/spieler.csv` auf GitHub öffnen, Stift-Symbol, Namen in der Spalte
  `forum_name` eintragen, speichern. Neue Liga-Mitglieder werden automatisch ergänzt.
- **Nicht im Forum:** Spalte `im_forum` = `nein`, dann wird überall der Kicker-Name verwendet.
- **Extra-Spieler hinzufügen:** neue Zeile mit Kicker-ID und `extra` = `ja`. Wer in der Liga ist, zählt immer als Liga-Spieler.
- **Neue Saison / anderer Referenzspieltag:** `data/config.json` anpassen. Ein geänderter Referenzspieltag löst die Neuberechnung aus.
- **Vergangene Saisons neu berechnen:** unter *Actions → Kicker-Daten aktualisieren → Run workflow*
  den Haken „Vergangene Saisons neu berechnen“ setzen.

## Autos

Jeder Spieler bekommt ein prozedural erzeugtes, einmaliges Rallyeauto (`docs/auto.js`).
Über die Spalte `auto` in `data/spieler.csv` lässt sich bei Bedarf ein anderer Wagen festlegen (Zahl = Variante, leer = Grundauto).
Einzelne Spieler haben ein fest gezeichnetes Wunschauto (Bulli, Traktor), siehe `WUNSCHAUTOS` in `docs/auto.js`.

## Neue Mitglieder und vorgemerkte Forum-Namen

Neue Liga-Mitglieder werden automatisch aufgenommen und ihre früheren Saisons nachgerechnet. Wer schon eine ältere Saison
gespielt hat (die Saison direkt davor zählt dafür nicht), wird beim nächsten vollständigen Update erkannt, alle anderen
nach dem nächsten ausgewerteten Spieltag.

Bis dahin kann der Forum-Name in `data/forum_namen_vorgemerkt.csv` über den Kicker-Namen vorgemerkt werden. Er wird
übernommen, sobald der Spieler in der Liga erscheint.

## Rallye-Filme

Zu ausgewählten Spieltagen entstehen auf Zuruf kurze Filme, in denen die Autos die Veränderung der RAQ-Rangliste zeigen.
Sie nutzen `docs/auto.js` und die Daten aus `docs/data/`. Filme und Filmskripte liegen nicht in diesem Repository.
