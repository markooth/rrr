#!/usr/bin/env python3
"""Holt die Kicker-Daten der RRR-Teilnehmer und schreibt docs/data/saison-JJJJ.json.

Ablauf:
1. Aktuellste fertig ausgewertete Runde ermitteln.
2. Liga-Mitglieder abrufen, neue Spieler in data/spieler.csv ergänzen.
3. Für alle Teilnehmer (Liga + extra=ja) den Saisonverlauf holen.
4. RAQ je Spieltag ab dem Referenzspieltag berechnen und als JSON speichern.
5. Vergangene Saisons (laut data/config.json) einmalig berechnen.
   Mit ALLE_SAISONS=1 werden sie neu berechnet.

Zwischenspeicher: Die Rohdaten je Spieler und Saison (Verlauf und Kader) liegen in data/cache/saison-JJJJ.json.gz.
Bei einem Lauf wird beim Kicker nur abgefragt, was fehlt oder seit dem letzten Abruf neu ist
(neuer Spieler, neuer Spieltag). Abgeschlossene Saisons werden nie erneut abgefragt.
Alles Berechnete (RAQ, Plätze, geschätzte Ränge, Hin-/Rückrunde der Fußballer) entsteht weiter bei jedem Lauf neu
aus den Rohdaten. Mit NEU_LADEN=1 wird der Zwischenspeicher ignoriert und alles frisch geholt.

Nur Standardbibliothek, keine Zugangsdaten nötig.
"""
import csv
import gzip
import json
import math
import os
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CONFIG = ROOT / "data" / "config.json"
SPIELER = ROOT / "data" / "spieler.csv"
OUT_DIR = ROOT / "docs" / "data"
CACHE_DIR = ROOT / "data" / "cache"

API = "https://www.kicker-libero.de/api/ranking/v1"
UA = "Mozilla/5.0 (RRR-Dashboard; +https://github.com/markooth/rrr)"


def get_json(url, tries=3):
    for i in range(tries):
        req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None
            if i == tries - 1:
                raise
        except urllib.error.URLError:
            if i == tries - 1:
                raise
        time.sleep(2 * (i + 1))
    return None


def round_id(saison, nr):
    # se-k00012026 -> rn-k000120260014
    return "rn-k0001" + saison[-4:] + f"{nr:04d}"


def round_nr(rid):
    return int(rid[-4:])


def raq(ref_rank, rank):
    if not ref_rank or not rank:
        return None
    ratio = ref_rank / rank
    val = ratio if ratio >= 1 else -1 / ratio
    return round(val, 4)


VORGEMERKT = ROOT / "data" / "forum_namen_vorgemerkt.csv"


def load_vorgemerkt():
    """Forum-Namen für Spieler, die noch nicht in der Liga-Tabelle auftauchen (Zuordnung über den Kicker-Namen)."""
    if not VORGEMERKT.exists():
        return {}
    with VORGEMERKT.open(encoding="utf-8", newline="") as f:
        return {" ".join(r["kicker_name"].split()).lower(): r["forum_name"].strip()
                for r in csv.DictReader(f) if r.get("kicker_name") and r.get("forum_name")}


def load_spieler():
    with SPIELER.open(encoding="utf-8", newline="") as f:
        rows = list(csv.DictReader(f))
    for r in rows:
        r.setdefault("auto", "")
        r["auto"] = r.get("auto") or ""
        r["im_forum"] = r.get("im_forum") or ""
    return rows


def save_spieler(rows):
    with SPIELER.open("w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=["kicker_id", "kicker_name", "forum_name", "extra", "auto", "im_forum"], restval="", lineterminator="\n")
        w.writeheader()
        w.writerows(rows)


def liga_tabelle(saison, liga_id, nr):
    data = get_json(f"{API}/season-ranking/{saison}/{round_id(saison, nr)}/group/{liga_id}.json")
    return data.get("entries") if data else None


def latest_round(saison, liga_id):
    """Höchste Runde, für die die Liga-Tabelle bereits final ist."""
    for nr in range(34, 0, -1):
        entries = liga_tabelle(saison, liga_id, nr)
        if entries:
            return nr, entries
    return None, []


# Zwischenspeicher der aktuell bearbeiteten Saison: {"daten": {uid: {...}}, "akt": n, "fest": bool, "geaendert": bool, "abrufe": n}
CACHE = {"daten": {}, "akt": 0, "fest": False, "geaendert": False, "abrufe": 0}
NEU_LADEN = os.environ.get("NEU_LADEN") == "1"


def cache_pfad(saison):
    return CACHE_DIR / f"saison-{saison[-4:]}.json.gz"


def cache_laden(saison, akt, fest):
    daten = {}
    pfad = cache_pfad(saison)
    if pfad.exists() and not NEU_LADEN:
        daten = json.loads(gzip.decompress(pfad.read_bytes()).decode("utf-8"))
    CACHE.update(daten=daten, akt=akt, fest=fest, geaendert=False, abrufe=0)


def cache_speichern(saison):
    if not CACHE["geaendert"]:
        return
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    roh = json.dumps(CACHE["daten"], ensure_ascii=False, separators=(",", ":"), sort_keys=True).encode("utf-8")
    cache_pfad(saison).write_bytes(gzip.compress(roh, mtime=0))
    print(f"Zwischenspeicher geschrieben: {cache_pfad(saison).name} ({CACHE['abrufe']} Abrufe beim Kicker)")


def roh(uid, art, url, kuerzen):
    """Rohdaten eines Spielers aus dem Zwischenspeicher oder beim Kicker.
    Gültig, wenn sie mindestens bis zum aktuellen Spieltag abgerufen wurden; in abgeschlossenen Saisons immer."""
    e = CACHE["daten"].get(uid, {}).get(art)
    if e is not None and (CACHE["fest"] or e["stand"] >= CACHE["akt"]):
        return e["daten"]
    daten = kuerzen(get_json(url) or {})
    CACHE["daten"].setdefault(uid, {})[art] = {"stand": CACHE["akt"], "daten": daten}
    CACHE["geaendert"] = True
    CACHE["abrufe"] += 1
    time.sleep(0.3)
    return daten


def _verlauf_kuerzen(d):
    return {"seasonEntries": [{k: e.get(k) for k in ("roundId", "rank", "score")} for e in d.get("seasonEntries", [])],
            "roundEntries": [{k: e.get(k) for k in ("roundId", "score")} for e in d.get("roundEntries", [])]}


def _kader_kuerzen(d):
    return {"roundResults": [{"roundId": r["roundId"], "formationId": r.get("formationId"),
                              "players": [{"id": pl.get("id"), "points": pl.get("points")} for pl in r.get("players", [])]}
                             for r in d.get("roundResults", [])]}


def verlauf(saison, uid, bis):
    data = roh(uid, "verlauf", f"{API}/opponent-ranking/{saison}/{uid}.json", _verlauf_kuerzen)
    rang, punkte, st_punkte = {}, {}, {}
    for e in data.get("seasonEntries", []):
        nr = round_nr(e["roundId"])
        if nr <= bis:
            rang[nr], punkte[nr] = e.get("rank"), e.get("score")
    for e in data.get("roundEntries", []):
        nr = round_nr(e["roundId"])
        if nr <= bis:
            st_punkte[nr] = e.get("score")
    return rang, punkte, st_punkte


SPORTS = API.replace("/ranking/v1", "/sportsdata/v1")
_VEREINE = {}


def vereine():
    """teamId -> Vereinsname aus den Spieldatenbanken aller Saisons."""
    if not _VEREINE:
        for sz in json.loads((ROOT / "data" / "config.json").read_text(encoding="utf-8"))["saisons"]:
            for t in (get_json(f"{SPORTS}/client_database/{sz['id']}.json") or {}).get("teams", []):
                _VEREINE.setdefault(t["id"], t["name"])
    return _VEREINE


RUNDENPUNKTE = {}
STAMM_CACHE = {}


def kader(saison, uid, runden):
    """Kader (22 Spieler, die ersten 11 = Startelf) für die gewünschten Runden,
    dazu alle Kaderwechsel der Saison (Herbst- und Winterwechsel)."""
    data = roh(uid, "kader", f"{API.replace('/ranking/v1', '/gameloop/v1')}/results/{saison}/{uid}/other.json", _kader_kuerzen)
    out = {}
    folge = sorted(((round_nr(r["roundId"]), [pl.get("id") for pl in r.get("players", []) if pl.get("id")]) for r in data.get("roundResults", [])))
    wechsel = []
    for (_, vorher), (nr, nachher) in zip(folge, folge[1:]):
        if not vorher or not nachher:
            continue
        a, b = set(vorher), set(nachher)
        if a != b:
            # "ab": gilt ab diesem Spieltag, gewechselt wurde also nach Spieltag ab-1
            wechsel.append({"ab": nr, "zu": sorted(b - a), "weg": sorted(a - b)})
    for r in data.get("roundResults", []):
        nr = round_nr(r["roundId"])
        # Punkte je Fußballer und Spieltag: über alle Teams gesammelt, für die Hin-/Rückrunden-Bilanz
        for pl in r.get("players", []):
            if pl.get("id") and pl.get("points") is not None:
                RUNDENPUNKTE.setdefault(pl["id"], {})[nr] = pl["points"]
        if nr in runden:
            out[str(nr)] = {
                "formation": r.get("formationId"),
                "spieler": [[pl["id"], pl.get("points"), i < 11] for i, pl in enumerate(r.get("players", []))],
            }
    return out, wechsel


def spieler_stammdaten(saison):
    """id -> [Name, Verein, Position] aus der öffentlichen Spielerliste."""
    url = f"{API.replace('/ranking/v1', '/sportsdata/v1')}/players-details/{saison}.csv"
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            text = r.read().decode("utf-8-sig")
    except urllib.error.URLError:
        return {}
    out = {}
    leser = csv.DictReader(text.splitlines(), delimiter=";")
    spalten = leser.fieldnames or []
    print(f"Spalten der Spielerliste {saison}: {spalten}")
    # Saison-Gesamtpunkte des Fußballers, falls die Liste sie enthält
    mw_spalte = next((c for c in spalten if c and c.strip().lower() in ("marktwert", "preis", "price", "market value")), None)
    pkt_spalte = next((c for c in spalten if c and c.strip().lower() in ("punkte", "gesamtpunkte", "punkte gesamt", "saisonpunkte", "points", "total points")), None)
    for row in leser:
        pid = row.get("ID")
        if pid:
            pkt = None
            if pkt_spalte:
                try:
                    pkt = int(float((row.get(pkt_spalte) or "").replace(",", ".")))
                except ValueError:
                    pkt = None
            mw = None
            if mw_spalte:
                try:
                    mw = float((row.get(mw_spalte) or "").replace(",", "."))
                except ValueError:
                    mw = None
            out[pid] = [row.get("Angezeigter Name (kurz)") or row.get("Nachname") or row.get("Angezeigter Name"), row.get("Verein"), row.get("Position"), pkt, mw]
    if out:
        print("Beispiel Spielerliste:", next(iter(out.items())))
    return out


_TABELLEN = {}


def tabelle_runde(saison, liga_id, nr):
    """Liga-Tabelle eines Spieltags als {userId: (Gesamtrang, Gesamtpunkte)}, zwischengespeichert."""
    key = (saison, nr)
    if key not in _TABELLEN:
        entries = liga_tabelle(saison, liga_id, nr) or []
        if entries and len(_TABELLEN) == 0:
            print("Felder der Liga-Tabelle:", sorted(entries[0].keys()))
        def wert(e, *namen):
            for n in namen:
                if e.get(n) is not None:
                    return e[n]
            return None
        _TABELLEN[key] = {e["userId"]: (wert(e, "rank", "overallRank", "totalRank"), wert(e, "score", "points", "totalScore"))
                          for e in entries if e.get("userId")}
    return _TABELLEN[key]


def luecken_fuellen(saison, liga_id, rang, punkte, st_punkte, bis):
    """Fehlende Spieltage in der Verlaufsabfrage: Gesamtpunkte aus der Liga-Tabelle des Spieltags
    (die zeigt aber nur den Rang innerhalb der Liga) oder als Summe der Spieltagspunkte.
    Rückgabe: Liste der Spieltage, deren Gesamtrang noch geschätzt werden muss."""
    da = sorted(n for n, v in rang.items() if v is not None)
    if not da:
        return []
    offen = []
    for n in range(da[0] + 1, bis + 1):
        if rang.get(n) is not None:
            continue
        p_ = tabelle_runde(saison, liga_id, n).get(UID_AKTUELL[0], (None, None))[1] if liga_id else None
        if p_ is None and punkte.get(n - 1) is not None and st_punkte.get(n) is not None:
            p_ = punkte[n - 1] + st_punkte[n]
        if p_ is not None:
            punkte[n] = p_
        offen.append(n)
    return offen


def rang_schaetzen(players, p, n):
    """Gesamtrang aus den Gesamtpunkten schätzen: zwischen den Spielern mit den nächsthöheren und
    nächstniedrigeren Punkten am selben Spieltag (log. Rang linear in den Punkten). Ohne Punkte:
    geometrisch zwischen den Nachbarspieltagen."""
    k = str(n)
    pkt = p["punkte"].get(k)
    paare = sorted((q["punkte"][k], q["rang"][k]) for q in players
                   if q is not p and q["punkte"].get(k) is not None and q["rang"].get(k) and (q.get("luecken") or {}).get(k) is None)
    if pkt is not None and paare:
        unten = [x for x in paare if x[0] <= pkt]
        oben = [x for x in paare if x[0] >= pkt]
        if unten and oben:
            (p1, r1), (p2, r2) = unten[-1], oben[0]
            if p1 == p2:
                return round(math.sqrt(r1 * r2))
            t = (pkt - p1) / (p2 - p1)
            return round(math.exp(math.log(r1) * (1 - t) + math.log(r2) * t))
    da = sorted(int(x) for x, v in p["rang"].items() if v)
    vor = max((x for x in da if x < n), default=None)
    nach = min((x for x in da if x > n), default=None)
    if vor is not None and nach is not None:
        t = (n - vor) / (nach - vor)
        return round(math.exp(math.log(p["rang"][str(vor)]) * (1 - t) + math.log(p["rang"][str(nach)]) * t))
    return None


UID_AKTUELL = [None]


def hin_rueck(runden, gesamt, ref, akt):
    """Punkte eines Fußballers in Hin- (bis Referenzspieltag) und Rückrunde.
    Spieltage, an denen ihn kein beobachtetes Team hatte, werden über die Saison-Gesamtpunkte ergänzt,
    wenn sie alle in derselben Hälfte liegen. Sonst ist die Aufteilung ungenau (genau = False)."""
    hin = sum(v for n, v in runden.items() if n <= ref)
    rueck = sum(v for n, v in runden.items() if ref < n <= akt) if akt > ref else None
    fehlt = [n for n in range(1, akt + 1) if n not in runden]
    genau = True
    if fehlt and gesamt is not None:
        rest = gesamt - hin - (rueck or 0)
        if rest:
            if all(n <= ref for n in fehlt):
                hin += rest
            elif all(n > ref for n in fehlt):
                rueck = (rueck or 0) + rest
            else:
                genau = False
    return hin, rueck, genau


def baue_saison(saison, ref, akt, teilnehmer, liga_id=None):
    """teilnehmer: Liste von dicts mit id, kicker_name, forum_name, liga, extra."""
    players = []
    for t in teilnehmer:
        rang, punkte, st_punkte = verlauf(saison, t["id"], akt)
        if not rang:
            continue  # in dieser Saison nicht aktiv
        UID_AKTUELL[0] = t["id"]
        luecken = luecken_fuellen(saison, liga_id, rang, punkte, st_punkte, akt)
        ref_rank = rang.get(ref)
        kd, wechsel = kader(saison, t["id"], {ref, akt})
        players.append({
            **t,
            "rang": {str(k): v for k, v in sorted(rang.items())},
            "punkte": {str(k): v for k, v in sorted(punkte.items())},
            "st_punkte": {str(k): v for k, v in sorted(st_punkte.items())},
            "raq": {str(nr): raq(ref_rank, rang.get(nr)) for nr in range(ref + 1, akt + 1)},
            "kader": kd,
            "wechsel": wechsel,
            "luecken": {str(k): "geschaetzt" for k in luecken},
        })
    # Fehlende Gesamtränge schätzen, wenn alle Spieler geladen sind, und RAQ dafür neu rechnen
    for p in players:
        if not p["luecken"]:
            continue
        for k in p["luecken"]:
            p["rang"][k] = rang_schaetzen(players, p, int(k))
        p["rang"] = {k: p["rang"][k] for k in sorted(p["rang"], key=int)}
        ref_rank = p["rang"].get(str(ref))
        p["raq"] = {str(nr): raq(ref_rank, p["rang"].get(str(nr))) for nr in range(ref + 1, akt + 1)}
        print(f"  Lücken bei {p['kicker_name']}: " + ", ".join(f"ST{k} ≈ {p['rang'][k]}" for k in p["luecken"]))
    for nr in range(ref + 1, akt + 1):
        key = str(nr)
        ranked = sorted((p for p in players if p["raq"].get(key) is not None), key=lambda p: -p["raq"][key])
        for i, p in enumerate(ranked, 1):
            p.setdefault("pos", {})[key] = i
    for p in players:
        p.setdefault("pos", {})
    players.sort(key=lambda p: (p["pos"].get(str(akt)) or 9999, (p["forum_name"] or p["kicker_name"]).lower()))
    return players


def schreibe(path, out):
    """Schreibt nur, wenn sich inhaltlich etwas geändert hat."""
    old = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    if {k: v for k, v in old.items() if k != "aktualisiert"} == out:
        print(f"{path.name}: keine Änderungen.")
        return
    out["aktualisiert"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Geschrieben: {path.relative_to(ROOT)}")


def datei(saison):
    return OUT_DIR / f"saison-{saison[-4:]}.json"


def main():
    cfg = json.loads(CONFIG.read_text(encoding="utf-8"))
    liga_id, aktuell = cfg["liga_id"], cfg["aktuelle_saison"]
    neu_berechnen = os.environ.get("ALLE_SAISONS") == "1"
    spieler = load_spieler()
    by_id = {s["kicker_id"]: s for s in spieler}

    if os.environ.get("NUR_WENN_NEU") == "1" and datei(aktuell).exists():
        # Geplanter Lauf: erst mit einer einzigen Abfrage schauen, ob ein neuer Spieltag final ist.
        # Nur dann werden alle Spieler abgefragt. Manuelle Läufe und Änderungen an der Spielerliste rechnen immer.
        stand = json.loads(datei(aktuell).read_text(encoding="utf-8")).get("aktueller_spieltag") or 0
        if stand < 34 and not liga_tabelle(aktuell, liga_id, stand + 1):
            print(f"Spieltag {stand + 1} noch nicht final, nichts zu tun.")
            return

    def eintrag(uid, name, in_liga):
        s = by_id.get(uid)
        return {
            "id": uid,
            "kicker_name": (s["kicker_name"] if s else name) or name,
            "forum_name": (s["forum_name"] if s else "") or None,
            # Spieler, die nicht im Forum sind: Kicker-Name wird überall verwendet
            "nicht_im_forum": bool(s) and s.get("im_forum", "").strip().lower() == "nein",
            "liga": in_liga,
            # Wer in der Liga ist, zählt immer als Liga-Spieler, auch wenn er zusätzlich auf der Extra-Liste steht
            "extra": (not in_liga) and bool(s) and s["extra"].strip().lower() == "ja",
        }

    # Spieler, die Markus aus der Wertung genommen hat (config.json "ausgeschlossen"). Ihre Rohdaten bleiben im Zwischenspeicher.
    ausgeschlossen = sorted(cfg.get("ausgeschlossen", []))

    index = []
    for sz in cfg["saisons"]:
        saison, ref, name = sz["id"], int(sz["referenz_spieltag"]), sz["name"]
        ist_aktuell = saison == aktuell
        path = datei(saison)
        index.append({"id": saison, "name": name, "datei": f"data/{path.name}", "aktuell": ist_aktuell, "referenz_spieltag": ref})
        if not ist_aktuell and path.exists() and not neu_berechnen:
            # abgeschlossene Saison: nur neu rechnen, wenn seitdem Spieler in die Namensliste dazugekommen sind
            alt = json.loads(path.read_text(encoding="utf-8"))
            bekannt = set(alt.get("geprueft", [])) | {p["id"] for p in alt["spieler"]}
            # ... oder wenn sich der Referenzspieltag in config.json geändert hat
            # ... oder wenn sich die Liste der aus der Wertung genommenen Spieler geändert hat
            if (alt.get("referenz_spieltag") == ref and all(s["kicker_id"] in bekannt for s in spieler)
                    and alt.get("ausgeschlossen", []) == ausgeschlossen):
                continue

        akt, liga_entries = latest_round(saison, liga_id)
        if not akt:
            # Liga-Tabelle nicht abrufbar (z. B. alte Saison): Spielstand über einen Teilnehmer ermitteln
            akt, liga_entries = 34, []
        print(f"{name}: Spieltag {akt}, Liga-Mitglieder {len(liga_entries)}")
        liga_ids = {e["userId"]: (e.get("name") or "").strip() for e in liga_entries}

        if ist_aktuell:
            # Neue Mitglieder tauchen in der aktuellen Tabelle erst nach dem nächsten Spieltag auf.
            # Die Liga-Tabellen älterer Saisons zeigen bei Kicker aber schon die heutigen Mitglieder,
            # sofern sie damals gespielt haben. Die Saison direkt davor ist eingefroren und bleibt außen vor.
            vorher = [x["id"] for x in cfg["saisons"] if x["id"] < saison]
            for alt in sorted(vorher)[:-1]:
                for e in liga_tabelle(alt, liga_id, 34) or []:
                    liga_ids.setdefault(e["userId"], (e.get("name") or "").strip())
            print(f"Liga-Mitglieder inkl. Neuzugänge aus älteren Tabellen: {len(liga_ids)}")
            # Neuzugänge, deren ID Markus per Link geschickt hat (erscheinen öffentlich erst nach ihrem ersten Liga-Spieltag)
            for uid in cfg.get("neue_mitglieder", []):
                liga_ids.setdefault(uid, (by_id.get(uid) or {}).get("kicker_name", ""))

        if ist_aktuell:
            # Spielerliste pflegen: neue Liga-Mitglieder ergänzen, Kicker-Namen aktualisieren
            vorgemerkt = load_vorgemerkt()
            neu = []
            for uid, kname in liga_ids.items():
                if uid not in by_id:
                    forum = vorgemerkt.get(" ".join(kname.split()).lower(), "")
                    row = {"kicker_id": uid, "kicker_name": kname, "forum_name": forum, "extra": "nein", "auto": ""}
                    spieler.append(row)
                    by_id[uid] = row
                    neu.append(kname)
                elif kname and by_id[uid]["kicker_name"] != kname:
                    by_id[uid]["kicker_name"] = kname
            spieler.sort(key=lambda s: (s["forum_name"] or s["kicker_name"]).lower())
            save_spieler(spieler)
            if neu:
                print("Neu in der Spielerliste (Forum-Name fehlt):", ", ".join(neu))
            teilnehmer = [eintrag(s["kicker_id"], s["kicker_name"], s["kicker_id"] in liga_ids)
                          for s in spieler
                          if s["kicker_id"] in liga_ids or s["extra"].strip().lower() == "ja"]
        else:
            # Vergangene Saison: alle bekannten Spieler plus die damaligen Liga-Mitglieder
            ids = list(dict.fromkeys(list(liga_ids) + [s["kicker_id"] for s in spieler]))
            teilnehmer = [eintrag(uid, liga_ids.get(uid, ""), uid in liga_ids) for uid in ids]

        teilnehmer = [t for t in teilnehmer if t["id"] not in ausgeschlossen]
        RUNDENPUNKTE.clear()
        cache_laden(saison, akt, fest=not ist_aktuell and akt == 34)
        players = baue_saison(saison, ref, akt, teilnehmer, liga_id)
        print(f"{name}: {len(players)} Spieler mit Daten")
        stamm = spieler_stammdaten(saison)
        genutzt = {sp[0] for p in players for k in p["kader"].values() for sp in k["spieler"] if sp[0]}
        genutzt |= {pid for p in players for w in p.get("wechsel", []) for pid in w["zu"] + w["weg"]}
        fussballer = {pid: stamm[pid] + list(hin_rueck(RUNDENPUNKTE.get(pid, {}), stamm[pid][3], ref, akt))
                      for pid in sorted(genutzt) if pid in stamm}
        # Spieler, die in der Liste dieser Saison fehlen (z. B. im Winter ins Ausland gewechselt):
        # Name, Verein und Position aus den Listen anderer Saisons, Punkte aus den beobachteten Spieltagen
        fehlend = [pid for pid in sorted(genutzt) if pid not in stamm]
        if fehlend:
            for anders in sorted((x["id"] for x in cfg["saisons"] if x["id"] != saison), key=lambda x: abs(int(x[-4:]) - int(saison[-4:]))):
                if not fehlend:
                    break
                if anders not in STAMM_CACHE:
                    STAMM_CACHE[anders] = spieler_stammdaten(anders)
                for pid in list(fehlend):
                    if pid in STAMM_CACHE[anders]:
                        name_, verein_, pos_ = STAMM_CACHE[anders][pid][:3]
                        rp = RUNDENPUNKTE.get(pid, {})
                        hin, rueck, _ = hin_rueck(rp, None, ref, akt)
                        fussballer[pid] = [name_, verein_, pos_, sum(rp.values()) if rp else None, None, hin, rueck, False]
                        fehlend.remove(pid)
            # Rest: Einzelabfrage beim Kicker (player-detail kennt auch Spieler, die die Liga verlassen haben)
            for pid in list(fehlend):
                pd = roh("fussballer:" + pid, "detail", f"{SPORTS}/player-detail/{saison}/{pid}.json",
                         lambda d: {k: d.get(k) for k in ("id", "displayName", "lastName", "teamId", "position", "marketValue")})
                if pd.get("id") != pid or not (pd.get("displayName") or pd.get("lastName")):
                    continue
                rp = RUNDENPUNKTE.get(pid, {})
                hin, rueck, _ = hin_rueck(rp, None, ref, akt)
                fussballer[pid] = [pd.get("displayName") or pd.get("lastName"), vereine().get(pd.get("teamId"), ""), pd.get("position"),
                                   sum(rp.values()) if rp else None, pd.get("marketValue"), hin, rueck, False]
                fehlend.remove(pid)
            print(f"{name}: fehlende Fußballer ergänzt, noch ohne Namen: {fehlend}")
        cache_speichern(saison)
        schreibe(path, {
            "saison": name,
            "saison_id": saison,
            "referenz_spieltag": ref,
            "aktueller_spieltag": akt,
            "abgeschlossen": akt == 34,
            "spieler": players,
            "fussballer": fussballer,
            "geprueft": sorted(s["kicker_id"] for s in spieler),
            "ausgeschlossen": ausgeschlossen,
        })

    # Namen in bereits berechneten Saisons auf den aktuellen Stand der Namensliste bringen
    for sz in cfg["saisons"]:
        path = datei(sz["id"])
        if not path.exists():
            continue
        dd = json.loads(path.read_text(encoding="utf-8"))
        geaendert = False
        for p in dd["spieler"]:
            s = by_id.get(p["id"])
            if not s:
                continue
            kn, fn = s["kicker_name"] or p["kicker_name"], s["forum_name"] or None
            nf = s.get("im_forum", "").strip().lower() == "nein"
            if p["kicker_name"] != kn or p.get("forum_name") != fn or p.get("nicht_im_forum", False) != nf:
                p["kicker_name"], p["forum_name"], p["nicht_im_forum"] = kn, fn, nf
                geaendert = True
        if geaendert:
            path.write_text(json.dumps(dd, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
            print(f"Namen aktualisiert: {path.name}")

    # Bilanz aller abgeschlossenen Saisons (für Ruhmeshalle und All-Time-Ranking)
    bilanz, namen = [], {}
    for sz in cfg["saisons"]:
        path = datei(sz["id"])
        if not path.exists():
            continue
        dd = json.loads(path.read_text(encoding="utf-8"))
        if not dd.get("abgeschlossen"):
            continue
        a = str(dd["aktueller_spieltag"])
        feld = sum(1 for p in dd["spieler"] if p["pos"].get(a) is not None)
        for p in dd["spieler"]:
            v = p["raq"].get(a)
            if v is None:
                continue
            s = by_id.get(p["id"])
            namen[p["id"]] = (s and s["forum_name"]) or p["forum_name"] or p["kicker_name"]
            bilanz.append({"id": p["id"], "saison": dd["saison"], "jahr": sz["id"][-4:], "raq": v,
                           "platz": p["pos"].get(a), "feld": feld,
                           "start": p["rang"].get(str(dd["referenz_spieltag"])), "ende": p["rang"].get(a), "punkte": p["punkte"].get(a)})
    bilanz.sort(key=lambda r: (r["jahr"], r["platz"] or 9999))
    ruhm = [dict(r, name=namen[r["id"]]) for r in bilanz if r["raq"] >= 10]
    ruhm.sort(key=lambda r: (r["jahr"], -r["raq"]))

    index_path = OUT_DIR / "index.json"
    # Autowahl der Spieler (Spalte "auto" = Variante; leer = Grundauto)
    autos = {s["kicker_id"]: int(s["auto"]) if str(s.get("auto") or "").strip().isdigit() else 0 for s in spieler}
    idx = {"liga_id": liga_id, "saisons": index, "autos": autos, "ruhm": ruhm, "bilanz": bilanz, "namen": namen}
    old = json.loads(index_path.read_text(encoding="utf-8")) if index_path.exists() else None
    if old != idx:
        index_path.write_text(json.dumps(idx, ensure_ascii=False, indent=1), encoding="utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main())
