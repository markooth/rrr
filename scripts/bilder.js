#!/usr/bin/env node
"use strict";
/* Erzeugt nach jedem Spieltag die Team-Grafiken fürs Forum:
     docs/bilder/<Jahr>/st<Spieltag>/<name>.png   (fester Link je Spieler und Spieltag)
     docs/bilder/index.json                       (welche Bilder es gibt; liest die Website)
   Neu gezeichnet wird nur, was fehlt oder sich inhaltlich geändert hat. Bilder früherer Spieltage bleiben liegen.

   node scripts/bilder.js --pruefen    gibt nur die Anzahl der nötigen Bilder aus (ohne Browser)
   BILDER_NUR=<Kicker-ID> …            nur diesen Spieler (zum Testen)
   node scripts/bilder.js              zeichnet (braucht playwright-core, sharp und Chrome) */
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const ROOT = path.join(__dirname, ".."), DOCS = path.join(ROOT, "docs"), ZIEL = process.env.BILDER_ZIEL || path.join(DOCS, "bilder");
const lies = f => fs.readFileSync(f, "utf8"), json = f => JSON.parse(lies(f));
const modul = (datei, name) => new Function(`${lies(path.join(DOCS, datei))};return ${name}`)();
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const z = n => n == null ? "–" : Number(n).toLocaleString("de-DE");
const dez = n => n == null ? "–" : n.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const name = p => p.forum_name || p.kicker_name;
const REIHEN = ["FORWARD", "MIDFIELDER", "DEFENDER", "GOALKEEPER"];
const BREITE = 560;

function dateiname(s) {
  return s.toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
    .normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "spieler";
}
const startelf = (p, st) => p.kader?.[st]?.spieler.filter(x => x[2]) || [];
/* Spieltagspunkte; bei frisch beigetretenen Mitgliedern fehlen sie bei Kicker, dann Summe der Startelf */
function tagespunkte(p, st) {
  if (p.st_punkte[st] != null) return p.st_punkte[st];
  const elf = startelf(p, st);
  return elf.length ? elf.reduce((a, x) => a + (x[1] || 0), 0) : null;
}

function css() {
  const f = (familie, datei, stil, bereich) => `@font-face{font-family:${familie};font-style:${stil};src:url(data:font/woff2;base64,${fs.readFileSync(path.join(__dirname, "fonts", datei)).toString("base64")});${bereich ? `unicode-range:${bereich}` : ""}}`;
  const ext = "U+0100-02BA,U+1E00-1E9F,U+1EF2-1EFF,U+2C60-2C7F";
  return f("B", "bebas-neue-latin-400-normal.woff2", "normal") + f("B", "bebas-neue-latin-ext-400-normal.woff2", "normal", ext)
    + f("C", "barlow-condensed-latin-600-normal.woff2", "normal") + f("C", "barlow-condensed-latin-ext-600-normal.woff2", "normal", ext) + f("C", "barlow-condensed-latin-600-italic.woff2", "italic") + `
*{box-sizing:border-box;margin:0}body{background:transparent;width:${BREITE}px}
#g{width:${BREITE}px;border-radius:10px;overflow:hidden;border:2px solid #0a0a0a;font:14px/1.2 C;color:#fff;background:#0a3019}
.kopf{padding:10px 16px 9px;background:repeating-linear-gradient(100deg,#ffffff09 0 60px,#00000009 60px 120px),linear-gradient(170deg,#145a32,#0a3019);display:flex;justify-content:space-between;align-items:center;gap:14px}
.kopf>div:first-child{min-width:0}.z1{font:19px/1 B;letter-spacing:.8px;display:flex;align-items:center;gap:8px;white-space:nowrap}.rrr{background:#ffd43b;color:#111;padding:3px 8px 0;transform:skew(-10deg)}
.name{font:42px/1 B;letter-spacing:.8px;margin-top:5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.name.lang{font-size:27px}
.p{flex:none;background:#ffd43b;color:#111;transform:skew(-10deg);padding:5px 16px 3px;text-align:center;box-shadow:3px 3px 0 #0a0a0a;margin-right:7px}.p>*{transform:skew(10deg)}.p b{display:block;font:52px/.9 B}.p span{font:16px/1 B;letter-spacing:1.5px}
.werte{display:grid;grid-template-columns:repeat(4,1fr);background:#0a0a0a}.werte div{padding:6px 4px 5px;text-align:center;border-left:1px solid #333}.werte div:first-child{border:0}.werte b{display:block;font:23px/1 B;letter-spacing:.4px}.werte span{font-size:13px;color:#cfd4d0}.plus{color:#69db7c}.minus{color:#ff8787}
.feld{position:relative;padding:11px 8px 8px;background:repeating-linear-gradient(180deg,#2b8a3e 0 44px,#27803a 44px 88px)}.feld>svg{position:absolute;inset:0;width:100%;height:100%}
.r{position:relative;display:flex;justify-content:space-evenly;margin-bottom:7px}.r:last-child{margin:0}.s{width:106px;text-align:center}.tr{position:relative;width:49px;height:46px;margin:0 auto 1px}.trikot-bild{width:49px;height:46px;display:block}
.tr b{position:absolute;right:-19px;top:-4px;min-width:28px;padding:3px 5px 0;background:#fff;color:#111;font:20px/1 B;transform:skew(-10deg);border:2px solid #0a0a0a}.tr b.top{background:#ffd43b}.tr b.neg{background:#ff8787}
.nm{display:block;width:fit-content;max-width:106px;margin:0 auto;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;background:#0a0a0a;padding:3px 7px 1px;font:17px/1 B;letter-spacing:.4px;border-radius:2px}.vn{font-size:13px;line-height:1.15;text-shadow:0 1px 2px #000a}
.bank{background:#f6f6f4;color:#191919;padding:6px 16px;font-size:15px;display:flex;gap:12px;align-items:baseline}.bank em{font:18px/1 B;letter-spacing:.8px;white-space:nowrap}
.fuss{position:relative;height:62px;background:linear-gradient(#145a32 0 32px,#33373b 32px)}.fuss:before{content:"";position:absolute;left:0;right:0;top:45px;border-top:2px dashed #ffffff80}.auto-bild{position:absolute;left:100px;top:1px;height:53px}
.fuss p{position:absolute;right:16px;top:9px;font:italic 15px/1 C;color:#d3f9d8}.zf{height:10px;background:repeating-conic-gradient(#111 0 25%,#fff 0 50%) 0 0/10px 10px}.auto-name{font-family:B;letter-spacing:.5px}`;
}

function grafik({ d, p, st, auto, AUTO, TRIKOT }) {
  const f = x => { const e = d.fussballer[x[0]] || [x[0], "", ""]; return { name: e[0], verein: e[1], pos: REIHEN.includes(e[2]) ? e[2] : "MIDFIELDER", pkt: x[1] || 0 }; };
  const elf = startelf(p, st).map(f), bank = p.kader[st].spieler.filter(x => !x[2]).map(f);
  const max = Math.max(...elf.map(x => x.pkt)), punkte = tagespunkte(p, st);
  const gruppe = d.spieler.filter(x => (p.liga ? x.liga : true) && tagespunkte(x, st) != null);
  const platz = 1 + gruppe.filter(x => tagespunkte(x, st) > punkte).length;
  const vor = String(st - 1), diff = p.rang[vor] && p.rang[st] ? p.rang[vor] - p.rang[st] : null;
  const wert = (w, t, k = "") => `<div><b class="${k}">${w}</b><span>${t}</span></div>`;
  const raq = p.raq[st];
  const reihe = q => { const l = elf.filter(x => x.pos === q); return l.length ? `<div class="r">${l.map(x => `<div class="s"><div class="tr">${TRIKOT.svg(x.verein, q === "GOALKEEPER")}<b class="${x.pkt < 0 ? "neg" : x.pkt === max && max > 0 ? "top" : ""}">${z(x.pkt)}</b></div><div class="nm">${esc(x.name)}</div><div class="vn">${esc(TRIKOT.kurz(x.verein))}</div></div>`).join("")}</div>` : ""; };
  const mitPunkten = bank.filter(x => x.pkt).sort((a, b) => b.pkt - a.pkt);
  return `<div id="g"><div class="kopf"><div><div class="z1"><span class="rrr">RRR</span>Spieltag ${st} · Saison ${esc(d.saison)}</div><div class="name ${name(p).length > 17 ? "lang" : ""}">${esc(name(p))}</div></div><div class="p"><b>${z(punkte)}</b><span>Punkte</span></div></div>
<div class="werte">${wert(z(p.rang[st]), "Gesamtrang")}${diff == null ? wert("–", `Plätze zum ST${vor}`) : diff === 0 ? wert("± 0", `Plätze zum ST${vor}`) : wert(`${diff < 0 ? "▼" : "▲"} ${z(Math.abs(diff))}`, `Plätze zum ST${vor}`, diff < 0 ? "minus" : "plus")}${wert(`${platz}. von ${gruppe.length}`, p.liga ? "RRR-Liga am Spieltag" : "RRR am Spieltag")}${raq != null ? wert(dez(raq), `RAQ · Platz ${p.pos[st] ?? "–"}`) : wert(z(p.punkte[st]), "Punkte gesamt")}</div>
<div class="feld"><svg viewBox="0 0 556 366" preserveAspectRatio="none" fill="none" stroke="#fff" stroke-opacity=".32" stroke-width="2"><path d="M6 6H550V360H6ZM6 118H550M206 118A72 48 0 0 0 350 118M206 118A72 48 0 0 1 350 118M150 360V282H406V360M214 360V330H342V360"/></svg>${REIHEN.map(reihe).join("")}</div>
<div class="bank"><em>Bank ${z(bank.reduce((a, x) => a + x.pkt, 0))}</em><span>${mitPunkten.map(x => `${esc(x.name)} ${z(x.pkt)}`).join(" · ") || "keine Punkte"}</span></div>
<div class="fuss">${AUTO.bild(p.id, { name: name(p), variante: auto, staub: true })}<p>markooth.github.io/rrr</p></div><div class="zf"></div></div>`;
}

async function main() {
  const idx = json(path.join(DOCS, "data", "index.json"));
  const saison = process.env.BILDER_JAHR ? idx.saisons.find(s => s.id.endsWith(process.env.BILDER_JAHR)) : idx.saisons.find(s => s.aktuell);
  const jahr = saison.id.slice(-4), d = json(path.join(DOCS, saison.datei)), st = String(d.aktueller_spieltag);
  const TRIKOT = modul("trikots.js", "TRIKOT"), autos = modul("auto.js", "AUTO").verteile(Object.keys(idx.autos), idx.autos);
  const liste = path.join(ZIEL, "index.json"), alle = fs.existsSync(liste) ? json(liste) : {};
  const runde = ((alle[jahr] ||= {})[st] ||= {}), stil = css();
  const belegt = new Set(Object.values(runde).map(e => e[0])), offen = [];
  for (const p of [...d.spieler].sort((a, b) => (a.id < b.id ? -1 : 1))) {
    if (process.env.BILDER_NUR && p.id !== process.env.BILDER_NUR) continue;
    if (startelf(p, st).length !== 11 || p.rang[st] == null) continue;
    // Frisches AUTO/TRIKOT je Bild, damit die internen Zähler (und so der Fingerabdruck) stabil bleiben
    const html = grafik({ d, p, st, auto: autos[p.id], AUTO: modul("auto.js", "AUTO"), TRIKOT: modul("trikots.js", "TRIKOT") });
    const abdruck = crypto.createHash("sha1").update(stil + html).digest("hex").slice(0, 10);
    let datei = runde[p.id]?.[0];
    if (!datei) {
      const basis = dateiname(name(p));
      datei = `${basis}.png`;
      if (belegt.has(datei)) datei = `${basis}-${p.id.slice(-4)}.png`;
      belegt.add(datei);
    }
    const ziel = path.join(ZIEL, jahr, `st${st}`, datei);
    if (runde[p.id]?.[1] === abdruck && fs.existsSync(ziel)) continue;
    offen.push({ p, html, abdruck, datei, ziel });
  }
  if (process.argv.includes("--pruefen")) return console.log(offen.length);
  if (!offen.length) return console.log("Bilder: nichts zu tun.");
  const { chromium } = require("playwright-core"), sharp = require("sharp");
  const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: "chrome" });
  try {
    const seite = await browser.newPage({ viewport: { width: BREITE, height: 800 } });
    await seite.setContent(`<meta charset="utf-8"><style>${stil}</style><div id="b"></div>`);
    for (const o of offen) {
      await seite.evaluate(async h => { document.querySelector("#b").innerHTML = h; await document.fonts.ready; }, o.html);
      const roh = await seite.locator("#g").screenshot({ omitBackground: true });
      fs.mkdirSync(path.dirname(o.ziel), { recursive: true });
      await sharp(roh).png({ palette: true, quality: 90, effort: 7 }).toFile(o.ziel);
      runde[o.p.id] = [o.datei, o.abdruck];
    }
  } finally { await browser.close(); }
  fs.writeFileSync(liste, JSON.stringify(alle, null, 1));
  console.log(`Bilder: ${offen.length} gezeichnet (Saison ${d.saison}, ST${st}).`);
}
main().catch(e => { console.error(e); process.exit(1); });
