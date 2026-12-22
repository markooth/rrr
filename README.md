# RRR – Rückrunden-Rallye

Dashboard für die Rückrunden-Auswertung (RAQ) der RRR-Liga im Kicker-Managerspiel.

**RAQ** = Gesamtrang am Referenzspieltag ÷ aktueller Gesamtrang. Ab 1 ist es eine Verbesserung;
eine Verschlechterung wird als negativer Kehrwert gezeigt (Rang verdoppelt = −2,00).

## So funktioniert es

- `scripts/update.py` holt die Daten über die öffentliche Kicker-Schnittstelle (ohne Login)
  und schreibt sie nach `docs/data/`.
- Der Workflow `.github/workflows/update.yml` läuft viermal täglich und speichert nur, wenn sich etwas geändert hat.
- Die Seite in `docs/` wird über GitHub Pages ausgeliefert.

## Pflege

- **Forum-Namen nachtragen:** `data/spieler.csv` auf GitHub öffnen, Stift-Symbol, Namen in der Spalte
  `forum_name` eintragen, speichern. Neue Liga-Mitglieder werden automatisch ergänzt.
- **Extra-Spieler hinzufügen:** neue Zeile mit Kicker-ID und `extra` = `ja`.
- **Neue Saison / anderer Referenzspieltag:** `data/config.json` anpassen.
- **Vergangene Saisons neu berechnen:** unter *Actions → Kicker-Daten aktualisieren → Run workflow*
  den Haken „Vergangene Saisons neu berechnen“ setzen.

## Autos

Jeder Spieler bekommt ein prozedural erzeugtes, einmaliges Rallyeauto (`docs/auto.js`).
Über die Spalte `auto` in `data/spieler.csv` lässt sich bei Bedarf ein anderer Wagen festlegen (Zahl = Variante, leer = Grundauto).
Einzelne Spieler haben ein fest gezeichnetes Wunschauto (Bulli, Traktor), siehe `WUNSCHAUTOS` in `docs/auto.js`.

## Bilder fürs Forum

`scripts/bilder.js` zeichnet nach jedem Spieltag pro Spieler eine Team-Grafik nach `docs/bilder/<Jahr>/st<Spieltag>/<name>.png`.
Bilder früherer Spieltage bleiben unverändert, damit Links in alten Beiträgen weiter stimmen. Auf der Spielerseite gibt es dazu
den Knopf „Fürs Forum kopieren“. Die Trikots stehen in `docs/trikots.js`, ein neuer Verein braucht dort eine Zeile.

## Forum-Namen vormerken

Taucht ein neues Liga-Mitglied noch nicht in der Kicker-Tabelle auf (das passiert erst mit dem
nächsten ausgewerteten Spieltag), kann sein Forum-Name in `data/forum_namen_vorgemerkt.csv`
über den Kicker-Namen vorgemerkt werden. Sobald er in der Liga erscheint, wird der Name übernommen.
