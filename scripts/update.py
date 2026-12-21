#!/usr/bin/env python3
"""Holt die Kicker-Daten der RRR-Teilnehmer und schreibt docs/data/rrr.json.

Ablauf:
1. Aktuellste fertig ausgewertete Runde ermitteln.
2. Liga-Mitglieder abrufen, neue Spieler in data/spieler.csv ergänzen.
3. Für alle Teilnehmer (Liga + extra=ja) den Saisonverlauf holen.
4. RAQ je Spieltag ab dem Referenzspieltag berechnen und als JSON speichern.

Nur Standardbibliothek, keine Zugangsdaten nötig.
"""
import csv
import json
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CONFIG = ROOT / "data" / "config.json"
SPIELER = ROOT / "data" / "spieler.csv"
OUT = ROOT / "docs" / "data" / "rrr.json"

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


def load_spieler():
    with SPIELER.open(encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


def save_spieler(rows):
    with SPIELER.open("w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=["kicker_id", "kicker_name", "forum_name", "extra"], lineterminator="\n")
        w.writeheader()
        w.writerows(rows)


def latest_round(cfg):
    """Höchste Runde, für die die Liga-Tabelle bereits final ist."""
    saison, liga = cfg["saison"], cfg["liga_id"]
    for nr in range(34, 0, -1):
        data = get_json(f"{API}/season-ranking/{saison}/{round_id(saison, nr)}/group/{liga}.json")
        if data and data.get("entries"):
            return nr, data["entries"]
    return None, []


def main():
    cfg = json.loads(CONFIG.read_text(encoding="utf-8"))
    saison, ref = cfg["saison"], int(cfg["referenz_spieltag"])

    akt, liga_entries = latest_round(cfg)
    if not akt:
        print("Keine fertige Runde gefunden, Abbruch.")
        return 1
    print(f"Aktuellste fertige Runde: ST{akt}, Liga-Mitglieder: {len(liga_entries)}")

    # Spielerliste pflegen
    spieler = load_spieler()
    by_id = {s["kicker_id"]: s for s in spieler}
    liga_ids = set()
    neu = []
    for e in liga_entries:
        uid, name = e["userId"], (e.get("name") or "").strip()
        liga_ids.add(uid)
        if uid not in by_id:
            row = {"kicker_id": uid, "kicker_name": name, "forum_name": "", "extra": "nein"}
            spieler.append(row)
            by_id[uid] = row
            neu.append(name)
        elif name and by_id[uid]["kicker_name"] != name:
            by_id[uid]["kicker_name"] = name
    spieler.sort(key=lambda s: (s["forum_name"] or s["kicker_name"]).lower())
    save_spieler(spieler)
    if neu:
        print("Neu in der Spielerliste (Forum-Name fehlt):", ", ".join(neu))

    teilnehmer = [s for s in spieler if s["kicker_id"] in liga_ids or s["extra"].strip().lower() == "ja"]
    print(f"Teilnehmer: {len(teilnehmer)}")

    players = []
    for s in teilnehmer:
        uid = s["kicker_id"]
        data = get_json(f"{API}/opponent-ranking/{saison}/{uid}.json") or {}
        rang, punkte, st_punkte = {}, {}, {}
        for e in data.get("seasonEntries", []):
            nr = round_nr(e["roundId"])
            if nr <= akt:
                rang[nr], punkte[nr] = e.get("rank"), e.get("score")
        for e in data.get("roundEntries", []):
            nr = round_nr(e["roundId"])
            if nr <= akt:
                st_punkte[nr] = e.get("score")
        ref_rank = rang.get(ref)
        raqs = {nr: raq(ref_rank, rang.get(nr)) for nr in range(ref + 1, akt + 1)}
        players.append({
            "id": uid,
            "kicker_name": s["kicker_name"],
            "forum_name": s["forum_name"] or None,
            "liga": uid in liga_ids,
            "extra": s["extra"].strip().lower() == "ja",
            "rang": {str(k): v for k, v in sorted(rang.items())},
            "punkte": {str(k): v for k, v in sorted(punkte.items())},
            "st_punkte": {str(k): v for k, v in sorted(st_punkte.items())},
            "raq": {str(k): v for k, v in raqs.items()},
        })
        time.sleep(0.3)

    # RAQ-Platzierung je Spieltag (nur Spieler mit RAQ)
    for nr in range(ref + 1, akt + 1):
        key = str(nr)
        ranked = sorted((p for p in players if p["raq"].get(key) is not None), key=lambda p: -p["raq"][key])
        for i, p in enumerate(ranked, 1):
            p.setdefault("pos", {})[key] = i
    for p in players:
        p.setdefault("pos", {})

    out = {
        "saison": cfg.get("saison_name", saison),
        "saison_id": saison,
        "liga_id": cfg["liga_id"],
        "referenz_spieltag": ref,
        "aktueller_spieltag": akt,
        "spieler": sorted(players, key=lambda p: (p["pos"].get(str(akt)) or 9999, (p["forum_name"] or p["kicker_name"]).lower())),
    }

    # Nur schreiben, wenn sich inhaltlich etwas geändert hat
    old = json.loads(OUT.read_text(encoding="utf-8")) if OUT.exists() else {}
    old_cmp = {k: v for k, v in old.items() if k != "aktualisiert"}
    if old_cmp == out:
        print("Keine Änderungen.")
        return 0
    out["aktualisiert"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"Geschrieben: {OUT.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
