"use strict";

/* ---------- Hilfsfunktionen ---------- */
const $ = (sel, el = document) => el.querySelector(sel);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const zahl = n => n == null ? "–" : Number(n).toLocaleString("de-DE");
const raqText = v => v == null ? "–" : v.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const signed = n => n == null ? "" : n > 0 ? `+${zahl(n)}` : n < 0 ? `−${zahl(Math.abs(n))}` : "0";
const klasse = n => n > 0 ? "plus" : n < 0 ? "minus" : "";
// Lange Kicker-Namen kürzen: einen Zusatz in Klammern am Ende weglassen, z. B. "Mr. Bundesliga (manager united)"
const kuerze = n => (n || "").replace(/\s*\([^)]*\)\s*$/, "") || n;
const anzeigeName = p => p.forum_name || kuerze(p.kicker_name);
const SLOTS = ["--s1", "--s2", "--s3", "--s4", "--s5", "--s6", "--s7", "--s8"];
const SVG = "http://www.w3.org/2000/svg";

/* RAQ-Farbskala nach den bisherigen Stufen: 1,5 2 3 4 5 7 10 20 50 */
const STUFEN = [1.5, 2, 3, 4, 5, 7, 10, 20, 50];
// Index 0 = knapp über/unter 1 (zartes Grün/Rot), danach die Stufen 1,5 … 50
const GRUEN_L = [88, 82, 76, 70, 63, 56, 49, 42, 35, 27];
const ROT_L = [90, 85, 79, 73, 67, 61, 55, 48, 41, 34];
function stufe(v) {
  const a = Math.abs(v);
  let s = 0;
  for (let i = 0; i < STUFEN.length; i++) if (a >= STUFEN[i]) s = i + 1;
  return s;
}
function raqStil(v) {
  if (v == null) return "";
  if (Math.abs(v) === 1) return ""; // gleicher Rang wie zum Start
  const s = stufe(v); // 0 = zwischen 1 und 1,5
  if (v > 0) {
    const weiss = s >= 5; // ab 5 weiße Schrift
    return `background:hsl(130 ${s ? 48 : 60}% ${GRUEN_L[s]}%);color:${weiss ? "#fff" : "#10240f"}`;
  }
  const weiss = s >= 4; // Rot früher auf Weiß
  return `background:hsl(0 ${s ? 62 : 75}% ${ROT_L[s]}%);color:${weiss ? "#fff" : "#2a0d0d"}`;
}

/* ---------- Zustand ---------- */
const state = {
  index: null,
  cache: {},
  saison: null,      // z. B. "2026"
  data: null,
  filter: "alle",    // alle | liga | extra
  sort: { key: "pos", auf: true },
  suche: "",
  auswahl: null,     // Set mit ausgewählten Spieler-IDs im Verlauf
};

/* ---------- Routing: #/<jahr>/<ansicht>/<id> ---------- */
function route() {
  const teile = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  let [jahr, ansicht, id] = teile;
  if (jahr && !/^\d{4}$/.test(jahr)) { id = ansicht; ansicht = jahr; jahr = null; }
  // Die frühere Namens-Seite ist jetzt die Spieler-Übersicht
  return { jahr, ansicht: ansicht === "namen" ? "spieler" : ansicht || "raq", id };
}
function gehe(ansicht, id) {
  location.hash = `#/${state.saison}/${ansicht}${id ? "/" + id : ""}`;
}

async function ladeSaison(jahr) {
  const eintrag = state.index.saisons.find(s => s.id.endsWith(jahr));
  if (!eintrag) return null;
  if (!state.cache[jahr]) {
    const r = await fetch(eintrag.datei + "?v=" + Date.now().toString().slice(0, -5));
    if (!r.ok) throw new Error("Daten nicht gefunden");
    state.cache[jahr] = await r.json();
  }
  return state.cache[jahr];
}

async function render() {
  const { jahr, ansicht, id } = route();
  const aktuell = state.index.saisons.find(s => s.aktuell) || state.index.saisons[0];
  const ziel = jahr || aktuell.id.slice(-4);
  if (!jahr) { history.replaceState(null, "", `#/${ziel}/${ansicht}${id ? "/" + id : ""}`); }
  if (state.saison !== ziel) {
    state.saison = ziel;
    state.auswahl = null;
    $("#saison").value = ziel;
    $("#inhalt").innerHTML = '<p class="hinweis">Lade Daten …</p>';
    try { state.data = await ladeSaison(ziel); }
    catch (e) { $("#inhalt").innerHTML = `<p class="hinweis">Für diese Saison liegen noch keine Daten vor.</p>`; return; }
  }
  const d = state.data;
  const rr = runden(d);
  $("#stand").textContent = `Saison ${d.saison} · Stand nach Spieltag ${d.aktueller_spieltag} · Referenz: Spieltag ${d.referenz_spieltag} · Rallye über ${34 - d.referenz_spieltag} Spieltage` + (herbstwechsel(d) ? ` · Herbstwechsel nach ST${herbstwechsel(d) - 1}` : "") +
    (d.aktualisiert ? ` · aktualisiert ${new Date(d.aktualisiert).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" })}` : "");
  document.querySelectorAll("#tabs a").forEach(a => {
    a.href = `#/${ziel}/${a.dataset.tab}`;
    a.classList.toggle("aktiv", a.dataset.tab === (ansicht === "kicker" ? "allzeit" : ansicht));
  });
  zeigeTop3(d, rr);
  const el = $("#inhalt");
  if (ansicht === "verlauf") renderVerlauf(el, d, rr);
  else if (ansicht === "spieler") renderSpieler(el, d, rr, id);
  else if (ansicht === "ruhm") renderRuhm(el);
  else if (ansicht === "allzeit") renderAllzeit(el);
  else if (ansicht === "kicker") renderKickerAllzeit(el);
  else renderRaq(el, d, rr);
}

/* Autos: jedem Spieler ein einmaliges Auto (Variante), Vorschau nur im eigenen Browser */
state.autos = {};
state.vorschau = {};
function autoVariante(id) {
  if (state.vorschau[id] != null) return state.vorschau[id];
  if (state.autos[id] == null) {
    // Spieler ohne Eintrag in der Namensliste: nächste freie Variante
    const belegt = new Set(Object.entries(state.autos).map(([k, v]) => AUTO.merkmale(k, v).schluessel));
    let v = 0;
    while (belegt.has(AUTO.merkmale(id, v).schluessel)) v++;
    state.autos[id] = v;
  }
  return state.autos[id];
}
function autoWaehlbar(d, rr) {
  const s = state.index.saisons.find(x => x.id === d.saison_id);
  return !!(s && s.aktuell) && !rr.length;
}

/* Die drei Führenden fahren im Kopf */
function fuehrende(d, rr) {
  const akt = String(d.aktueller_spieltag), ref = String(d.referenz_spieltag);
  const liste = d.spieler.filter(p => p.rang[ref] != null);
  if (rr.length) return liste.filter(p => p.pos[akt] != null).sort((a, b) => a.pos[akt] - b.pos[akt]).slice(0, 3);
  return liste.sort((a, b) => a.rang[ref] - b.rang[ref]).slice(0, 3);
}
function zeigeTop3(d, rr) {
  zeigeSpitze(fuehrende(d, rr).map(p => ({ id: p.id, name: anzeigeName(p) })));
}
/* Die drei Autos auf der Rennstrecke im Kopf: [{id, name}] in Reihenfolge Platz 1 bis 3 */
function zeigeSpitze(liste) {
  const g = $("#top3");
  if (!g) return;
  const x = [640, 450, 260];
  g.innerHTML = liste.slice(0, 3).map((p, i) =>
    `<a href="#/${state.saison}/spieler/${esc(p.id)}"><title>Platz ${i + 1}: ${esc(p.name)}</title><g transform="translate(${x[i]} 24)">${AUTO.svg(p.id, { name: p.name, nummer: i + 1, flamme: i === 0, staub: true, klasse: "fahrt f" + i, variante: autoVariante(p.id) })}</g></a>`).reverse().join("");
}

function runden(d) {
  const r = [];
  for (let n = d.referenz_spieltag + 1; n <= d.aktueller_spieltag; n++) r.push(n);
  return r;
}

function gefiltert(d) {
  const q = state.suche.trim().toLowerCase();
  return d.spieler.filter(p =>
    (state.filter === "alle" || (state.filter === "liga" ? p.liga : !p.liga)) &&
    (!q || anzeigeName(p).toLowerCase().includes(q) || p.kicker_name.toLowerCase().includes(q)));
}

function werkzeuge(mitSuche = true) {
  const f = state.filter;
  return `<div class="werkzeuge">
    <div class="segment" role="group" aria-label="Teilnehmer">
      <button data-f="alle" class="${f === "alle" ? "an" : ""}">Alle</button>
      <button data-f="liga" class="${f === "liga" ? "an" : ""}">RRR-Liga</button>
      <button data-f="extra" class="${f === "extra" ? "an" : ""}">Extra-Spieler</button>
    </div>
    ${mitSuche ? `<span class="suchfeld"><input type="text" id="suche" placeholder="Name suchen" value="${esc(state.suche)}" aria-label="Name suchen" autocomplete="off"><button type="button" class="suche-x" id="suche-x" aria-label="Suche löschen" title="Suche löschen" ${state.suche ? "" : "hidden"}>×</button></span>` : ""}
  </div>`;
}
function bindeWerkzeuge(el, neu) {
  el.querySelectorAll("[data-f]").forEach(b => b.addEventListener("click", () => { state.filter = b.dataset.f; neu(); }));
  const s = $("#suche", el);
  if (s) s.addEventListener("input", () => { state.suche = s.value; const pos = s.selectionStart; neu(); const s2 = $("#suche"); s2.focus(); s2.setSelectionRange(pos, pos); });
  const x = $("#suche-x", el);
  if (x) x.addEventListener("click", () => { state.suche = ""; neu(); const s2 = $("#suche"); if (s2) s2.focus(); });
}
// Werte, die bei Kicker fehlten und aus den Nachbarspieltagen geschätzt wurden
const geschaetzt = (p, n) => (p.luecken || {})[String(n)] === "geschaetzt";
const GESCHAETZT_TITEL = "Bei Kicker fehlt dieser Spieltag, Rang aus den Nachbarspieltagen geschätzt";
// Spieler ohne Startrang am Referenzspieltag, die erst später eingestiegen sind: erster Spieltag mit Daten
function einstieg(p, ref) {
  if (p.rang[String(ref)] != null) return null;
  const runden = Object.keys(p.rang).filter(k => p.rang[k] != null).map(Number).sort((a, b) => a - b);
  return runden.length && runden[0] > ref ? runden[0] : null;
}

/* ---------- RAQ-Tabelle ---------- */
function renderRaq(el, d, rr) {
  const ref = d.referenz_spieltag, akt = d.aktueller_spieltag;
  const letzte = rr.length ? String(akt) : null;
  const vor = rr.length > 1 ? String(akt - 1) : null;
  const laufend = !!(state.index.saisons.find(x => x.id === d.saison_id) || {}).aktuell;
  let zeilen = gefiltert(d).map(p => {
    const pos = letzte ? p.pos[letzte] : null;
    const posVor = vor ? p.pos[vor] : null;
    const rang = p.rang[String(akt)], rangVor = p.rang[String(akt - 1)];
    return {
      p, pos,
      posDelta: pos != null && posVor != null ? posVor - pos : null,
      start: p.rang[String(ref)],
      rang,
      stDelta: rang != null && rangVor != null ? rangVor - rang : null,
      raq: letzte ? p.raq[letzte] : null,
    };
  });
  if (!rr.length) {
    [...zeilen].sort((a, b) => (a.start ?? 1e9) - (b.start ?? 1e9)).forEach((z, i) => { if (z.start != null) z.pos = i + 1; });
  }
  const { key, auf } = state.sort;
  const wert = z => key === "name" ? anzeigeName(z.p).toLowerCase() : key.startsWith("r") && /^r\d+$/.test(key) ? z.p.raq[key.slice(1)] : z[key];
  zeilen.sort((a, b) => {
    let x = wert(a), y = wert(b);
    if (x == null && y == null) return 0;
    if (x == null) return 1;
    if (y == null) return -1;
    const c = typeof x === "string" ? x.localeCompare(y, "de") : x - y;
    return auf ? c : -c;
  });
  const th = (k, t, cls = "", tipp = "") => `<th data-k="${k}" data-tip="${esc(tipp)}" class="${cls} ${key === k ? "sortiert" + (auf ? " auf" : "") : ""}">${t}</th>`;
  // Schmale Bildschirme: Start/aktueller Rang werden nicht festgehalten, sonst bleibt kein Platz für die RAQ-Werte
  const schmal = innerWidth < 560;
  const fixK = schmal ? "" : " fix4", fixK5 = schmal ? "" : " fix5";
  const rangKopf = `${th("start", "Start", "blau" + fixK, `Kicker-Gesamtrang nach Spieltag ${ref}, dem Referenzspieltag`)}${rr.length ? th("rang", `ST${akt}`, "blau" + fixK5, `Kicker-Gesamtrang nach Spieltag ${akt}`) : ""}${laufend ? th("stDelta", "ST+/-", "blau2", "Rangveränderung im Kicker-Gesamtranking zum Vor-Spieltag (+ = Plätze gewonnen)") : ""}`;
  const kopf = `<tr>${th("pos", "Pos", "fix1", rr.length ? `Platz in der RAQ-Wertung nach Spieltag ${akt}` : `Platz nach Startrang (Spieltag ${ref})`)}${th("posDelta", "+/-", "fix2", "Plätze gewonnen oder verloren in der RAQ-Wertung gegenüber dem Vor-Spieltag")}${th("name", "Name", "name fix3", "Forum-Name, sonst Kicker-Name. Klick öffnet die Spielerseite.")}
    ${rangKopf}${rr.map(n => th("r" + n, `RAQ${n}`, "", `RAQ nach Spieltag ${n} = Startrang ÷ Gesamtrang nach Spieltag ${n}`)).join("")}</tr>`;
  const STUFEN_MEDAILLE = [
    { min: 10, kl: "gold", text: "★ Ruhmeshalle · RAQ 10+" },
    { min: 5, kl: "silber", text: "Silber · RAQ 5+" },
    { min: 2, kl: "bronze", text: "Bronze · RAQ 2+" },
  ];
  const medaille = v => v == null ? null : STUFEN_MEDAILLE.find(m => v >= m.min) || null;
  const spalten = 3 + 1 + (rr.length ? 1 : 0) + (laufend ? 1 : 0) + rr.length;
  const trennen = key === "pos" && auf && rr.length;
  const startZelle = z => { const e = z.start == null ? einstieg(z.p, ref) : null; return e ? `<span class="spaet" title="Erst ab Spieltag ${e} dabei, daher kein Startrang und kein RAQ">ab ST${e}</span>` : geschaetzt(z.p, ref) && z.start != null ? `<span class="geschaetzt" title="${GESCHAETZT_TITEL}">≈${zahl(z.start)}</span>` : zahl(z.start); };
  const rangZellen = z => `<td class="blau${fixK}">${startZelle(z)}</td>${rr.length ? `<td class="blau${fixK5}">${zahl(z.rang)}</td>` : ""}${laufend ? `<td class="blau2 ${klasse(z.stDelta)}">${z.stDelta == null ? "" : signed(z.stDelta)}</td>` : ""}`;
  const body = zeilen.map((z, i) => { const m = medaille(z.raq), mNext = i + 1 < zeilen.length ? medaille(zeilen[i + 1].raq) : null; return `<tr class="${m ? "medaille " + m.kl : ""}">
      <td class="fix1">${rr.length && z.pos && z.pos <= 3 ? `<span class="podest p${z.pos}">${z.pos}</span>` : z.pos ?? "–"}</td>
      <td class="fix2 ${klasse(z.posDelta)}">${z.posDelta == null ? "" : signed(z.posDelta)}</td>
      <td class="name fix3" title="${esc(z.p.kicker_name)}"><div class="name-zelle"><a href="#/${state.saison}/spieler/${z.p.id}">${AUTO.mini(z.p.id, autoVariante(z.p.id))}${esc(anzeigeName(z.p))}</a>${sterne(z.p.id)}</div></td>
      ${rangZellen(z)}
      ${rr.map(n => { const v = z.p.raq[String(n)], g = v != null && (geschaetzt(z.p, n) || geschaetzt(z.p, ref)); return `<td class="raq ${v == null ? "leer" : ""}${g ? " geschaetzt" : ""}" style="${raqStil(v)}"${g ? ` title="${GESCHAETZT_TITEL}"` : ""}>${raqText(v)}</td>`; }).join("")}
    </tr>${trennen && m && m !== mNext ? `<tr class="ruhm-trenner ${m.kl}"><td colspan="3" class="fix1 ruhm-label"><span>${m.text}</span></td><td colspan="${spalten - 3}"></td></tr>` : ""}`; }).join("");
  const vorStart = !rr.length
    ? `<p class="hinweis">Die Rückrunde beginnt nach Spieltag ${ref}. Die ersten RAQ-Werte erscheinen, sobald Spieltag ${ref + 1} ausgewertet ist. Bis dahin siehst du hier die Startränge.</p>` : "";
  el.innerHTML = `<section class="karte">${werkzeuge()}${vorStart}
    <div class="tabelle-rahmen"><table><thead>${kopf}</thead><tbody>${body}</tbody></table></div>
    <p class="erklaerung"><b>+/-</b> Plätze in der RAQ-Wertung zum Vor-Spieltag · <b>Start</b> Kicker-Gesamtrang am Referenzspieltag ST${ref}${laufend ? " · <b>ST+/-</b> Rangveränderung im Kicker-Gesamtranking zum Vor-Spieltag" : ""} · <span class="ruhm-stern">★</span> je ein Stern pro Saison in der <a href="#/${state.saison}/ruhm">Ruhmeshalle</a> (RAQ 10+ am Saisonende) · Gold/Silber/Bronze: aktuell RAQ 10+ / 5+ / 2+ · <b>Sortieren:</b> Spaltenkopf antippen, nochmal antippen dreht die Reihenfolge</p>
    ${legende()}
  </section>`;
  bindeWerkzeuge(el, () => renderRaq(el, d, rr));
  const rahmen = $(".tabelle-rahmen", el);
  // Start und aktueller Rang bleiben beim seitlichen Scrollen stehen: Versatz aus den echten Spaltenbreiten
  const tabelle = $("table", rahmen), kopfZeile = $("thead tr", rahmen);
  const fixBreite = k => { const c = kopfZeile.querySelector("." + k); return c ? c.getBoundingClientRect().width : 0; };
  const l4 = fixBreite("fix1") + fixBreite("fix2") + fixBreite("fix3");
  tabelle.style.setProperty("--l4", l4 + "px");
  tabelle.style.setProperty("--l5", (l4 + fixBreite("fix4")) + "px");
  // Einrasten an Spaltengrenzen, damit keine RAQ-Spalte halb unter den festen Spalten steckt
  rahmen.style.scrollPaddingLeft = (schmal ? l4 : l4 + fixBreite("fix4") + fixBreite("fix5")) + "px";
  requestAnimationFrame(() => {
    // neuester Spieltag sichtbar
    rahmen.style.scrollSnapType = "none";
    rahmen.scrollLeft = rahmen.scrollWidth;
    requestAnimationFrame(() => { rahmen.style.scrollSnapType = ""; });
  });
  el.querySelectorAll("th[data-tip]").forEach(h => {
    h.addEventListener("mousemove", ev => { if (h.dataset.tip) zeigeTip(esc(h.dataset.tip), ev); });
    h.addEventListener("mouseleave", versteckeTip);
  });
  el.querySelectorAll("th[data-k]").forEach(h => h.addEventListener("click", () => {
    const k = h.dataset.k;
    state.sort = state.sort.key === k ? { key: k, auf: !state.sort.auf } : { key: k, auf: ["pos", "name", "start", "rang"].includes(k) };
    versteckeTip();
    renderRaq(el, d, rr);
  }));
}

function legende() {
  const pos = `<span style="${raqStil(1.01)}">&gt; 1</span>` + STUFEN.map(s => `<span style="${raqStil(s)}">≥ ${raqText(s).replace(",00", "")}</span>`).join("");
  const neg = `<span style="${raqStil(-1.01)}">&lt; −1</span>` + STUFEN.map(s => `<span style="${raqStil(-s)}">≤ −${raqText(s).replace(",00", "")}</span>`).join("");
  return `<div class="legende">RAQ-Farben: ${pos}</div><div class="legende" style="margin-top:2px">&nbsp;${neg}</div>`;
}

/* ---------- Tooltip ---------- */
const tip = () => $("#tooltip");
function zeigeTip(html, ev) {
  const t = tip();
  t.innerHTML = html;
  t.hidden = false;
  const w = t.offsetWidth, h = t.offsetHeight;
  let x = ev.clientX + 14, y = ev.clientY + 14;
  if (x + w > innerWidth - 8) x = ev.clientX - w - 14;
  if (y + h > innerHeight - 8) y = ev.clientY - h - 14;
  t.style.left = x + "px"; t.style.top = y + "px";
}
const versteckeTip = () => { tip().hidden = true; };

function svgEl(name, attrs = {}, parent) {
  const e = document.createElementNS(SVG, name);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (parent) parent.appendChild(e);
  return e;
}
function farbe(slot) { return getComputedStyle(document.documentElement).getPropertyValue(SLOTS[slot % SLOTS.length]).trim(); }

/* ---------- Verlauf (Bump-Chart der RAQ-Positionen) ---------- */
function renderVerlauf(el, d, rr) {
  if (rr.length < 1) {
    el.innerHTML = `<section class="karte"><p class="hinweis">Der Verlauf startet, sobald Spieltag ${d.referenz_spieltag + 1} ausgewertet ist.</p></section>`;
    return;
  }
  const spieler = gefiltert(d).filter(p => rr.some(n => p.pos[String(n)] != null));
  // Positionen innerhalb der gefilterten Gruppe neu durchzählen
  const pos = {};
  rr.forEach(n => {
    const k = String(n);
    spieler.filter(p => p.raq[k] != null).sort((a, b) => b.raq[k] - a.raq[k]).forEach((p, i) => { (pos[p.id] ||= {})[k] = i + 1; });
  });
  const letzte = String(rr[rr.length - 1]);
  const sortiert = [...spieler].sort((a, b) => (pos[a.id]?.[letzte] ?? 999) - (pos[b.id]?.[letzte] ?? 999));
  if (!state.auswahl) state.auswahl = new Set(sortiert.slice(0, 3).map(p => p.id));
  const auswahl = [...state.auswahl].filter(id => spieler.some(p => p.id === id));
  const slotVon = id => auswahl.indexOf(id);

  el.innerHTML = `<section class="karte">${werkzeuge(false)}
    <h3>RAQ-Platzierung je Spieltag</h3>
    <p class="hinweis" style="margin:0 0 8px;font-size:13px">Linie berühren zeigt die Werte, Klick auf Linie oder Namen hebt Spieler hervor (bis zu 8).</p>
    <div class="diagramm" id="bump"></div>
    <div class="chips" id="chips"></div>
  </section>`;
  bindeWerkzeuge(el, () => renderVerlauf(el, d, rr));

  const n = spieler.length;
  const zeile = 15, oben = 28, unten = 30, links = 34, nameBreite = 240;
  const schritt = Math.max(42, Math.min(90, 900 / Math.max(rr.length - 1, 1)));
  const breite = links + schritt * Math.max(rr.length - 1, 1) + nameBreite;
  const hoehe = oben + zeile * (n - 1) + unten;
  const X = i => links + i * schritt;
  const Y = p => oben + (p - 1) * zeile;
  const svg = svgEl("svg", { width: breite, height: hoehe, viewBox: `0 0 ${breite} ${hoehe}`, role: "img", "aria-label": "Verlauf der RAQ-Platzierungen" });
  $("#bump").appendChild(svg);

  const ach = svgEl("g", { class: "achse" }, svg);
  rr.forEach((r, i) => {
    svgEl("line", { x1: X(i), x2: X(i), y1: oben - 8, y2: hoehe - unten + 8, class: "gitter" }, ach);
    const t = svgEl("text", { x: X(i), y: 14, "text-anchor": "middle" }, ach); t.textContent = `ST${r}`;
  });
  [1, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70].filter(p => p <= n).forEach(p => {
    const t = svgEl("text", { x: links - 10, y: Y(p) + 4, "text-anchor": "end" }, ach); t.textContent = p;
  });

  const grau = getComputedStyle(document.documentElement).getPropertyValue("--grau-linie").trim();
  const textFarbe = getComputedStyle(document.documentElement).getPropertyValue("--text").trim();
  const text2 = getComputedStyle(document.documentElement).getPropertyValue("--text-2").trim();
  const hinten = svgEl("g", {}, svg), vorne = svgEl("g", {}, svg), namen = svgEl("g", {}, svg);

  const pfad = p => {
    let dstr = "", offen = false;
    rr.forEach((r, i) => {
      const v = pos[p.id]?.[String(r)];
      if (v == null) { offen = false; return; }
      dstr += `${offen ? "L" : "M"}${X(i)} ${Y(v)}`; offen = true;
    });
    return dstr;
  };
  const tipHtml = (p, r) => {
    const k = String(r);
    return `<b>${esc(anzeigeName(p))}</b><br>ST${r}: Platz ${pos[p.id]?.[k] ?? "–"} · RAQ ${raqText(p.raq[k])}<br>Gesamtrang ${zahl(p.rang[k])}`;
  };
  const naechsteRunde = ev => {
    const pt = svg.getBoundingClientRect();
    const x = (ev.clientX - pt.left) * (breite / pt.width);
    return rr[Math.max(0, Math.min(rr.length - 1, Math.round((x - links) / schritt)))];
  };

  sortiert.forEach(p => {
    const sl = slotVon(p.id);
    const an = sl >= 0;
    const c = an ? farbe(sl) : grau;
    const g = svgEl("g", { "data-id": p.id, style: "cursor:pointer" }, an ? vorne : hinten);
    svgEl("path", { d: pfad(p), fill: "none", stroke: "transparent", "stroke-width": 10 }, g);
    const linie = svgEl("path", { d: pfad(p), fill: "none", stroke: c, "stroke-width": an ? 2.5 : 1.25, "stroke-linejoin": "round", "stroke-linecap": "round" }, g);
    rr.forEach((r, i) => {
      const v = pos[p.id]?.[String(r)];
      if (v != null && an) svgEl("circle", { cx: X(i), cy: Y(v), r: 3.5, fill: c, stroke: "var(--surface)", "stroke-width": 1.5 }, g);
    });
    const endPos = pos[p.id]?.[letzte];
    if (endPos != null) {
      const t = svgEl("text", { x: X(rr.length - 1) + 10, y: Y(endPos) + 4, "font-size": 11, fill: an ? textFarbe : text2, "font-weight": an ? 650 : 400, style: "cursor:pointer" }, namen);
      t.textContent = `${endPos}. ${anzeigeName(p)}`;
      t.addEventListener("click", () => umschalten(p.id));
      t.addEventListener("mouseenter", () => { linie.setAttribute("stroke-width", 3.5); if (!an) linie.setAttribute("stroke", text2); vorne.appendChild(g); });
      t.addEventListener("mouseleave", () => { linie.setAttribute("stroke-width", an ? 2.5 : 1.25); linie.setAttribute("stroke", c); if (!an) hinten.appendChild(g); });
    }
    g.addEventListener("mousemove", ev => zeigeTip(tipHtml(p, naechsteRunde(ev)), ev));
    g.addEventListener("mouseenter", () => { linie.setAttribute("stroke-width", 3.5); if (!an) linie.setAttribute("stroke", text2); vorne.appendChild(g); });
    g.addEventListener("mouseleave", () => { versteckeTip(); linie.setAttribute("stroke-width", an ? 2.5 : 1.25); linie.setAttribute("stroke", c); if (!an) hinten.appendChild(g); });
    g.addEventListener("click", () => umschalten(p.id));
  });

  function umschalten(id) {
    if (state.auswahl.has(id)) state.auswahl.delete(id);
    else if (state.auswahl.size < 8) state.auswahl.add(id);
    versteckeTip();
    renderVerlauf(el, d, rr);
  }

  const chips = $("#chips");
  chips.innerHTML = sortiert.map(p => {
    const sl = slotVon(p.id);
    return `<button class="chip ${sl >= 0 ? "an" : ""}" data-id="${p.id}">${sl >= 0 ? `<span class="punkt" style="background:${farbe(sl)}"></span>` : ""}${esc(anzeigeName(p))}</button>`;
  }).join("");
  chips.querySelectorAll(".chip").forEach(b => b.addEventListener("click", () => umschalten(b.dataset.id)));
}

/* ---------- Spielerseite ---------- */
function kickerLink(d, p) {
  const rid = "rn-k0001" + d.saison_id.slice(-4) + String(d.aktueller_spieltag).padStart(4, "0");
  return `https://www.kicker.de/managerspiel/interactive/${d.saison_id}/group/round/${rid}/${state.index.liga_id}/user-details/round/${rid}/${p.id}`;
}

function renderSpieler(el, d, rr, id) {
  const p = id && d.spieler.find(s => s.id === id);
  if (!p) {
    const fehlt = id ? (state.index.namen || {})[id] || "Dieser Spieler" : null;
    el.innerHTML = `${fehlt ? `<section class="karte"><p class="hinweis" style="margin:0">${esc(fehlt)} war in der Saison ${esc(d.saison)} nicht dabei. Wähle oben eine andere Saison oder hier einen anderen Spieler.</p></section>` : ""}${spielerListeHtml(d)}`;
    bindeWerkzeuge(el, () => renderSpieler(el, d, rr, id));
    el.querySelectorAll("[data-ls]").forEach(th => th.addEventListener("click", () => {
      const k = th.dataset.ls;
      state.listeSort = { k, auf: state.listeSort.k === k ? !state.listeSort.auf : true };
      renderSpieler(el, d, rr, id);
    }));
    return;
  }
  const akt = String(d.aktueller_spieltag), ref = d.referenz_spieltag;
  const alleRunden = Object.keys(p.rang).map(Number).sort((a, b) => a - b);
  const bestRaq = rr.reduce((m, n) => { const v = p.raq[String(n)]; return v != null && (m == null || v > m.v) ? { v, n } : m; }, null);
  el.innerHTML = `<section class="karte">
    <div class="spieler-garage-box">
      <div class="spieler-garage" id="garage">${garageBild(p, akt)}</div>
    </div>
    <div class="spieler-kopf">
      <h2>${esc(anzeigeName(p))}${sterne(p.id)} <span class="saison-marke">Saison ${esc(d.saison)}</span></h2>
    </div>
    <div class="hinweis" style="font-size:13px">Kicker-Name: ${esc(p.kicker_name)}${p.forum_name ? "" : p.nicht_im_forum ? " · nicht im Forum" : " · Forum-Name noch nicht eingetragen"}</div>
    <div class="kennzahlen">
      <div class="kennzahl"><div class="wert">${p.pos[akt] ?? "–"}</div><div class="titel">RAQ-Platz nach ST${akt}</div></div>
      <div class="kennzahl"><div class="wert">${raqText(p.raq[akt])}</div><div class="titel">RAQ aktuell</div></div>
      <div class="kennzahl"><div class="wert">${einstieg(p, ref) ? `<span style="font-size:.6em">erst ab ST${einstieg(p, ref)} dabei</span>` : zahl(p.rang[String(ref)])}</div><div class="titel">Startrang ST${ref}</div></div>
      <div class="kennzahl"><div class="wert">${zahl(p.rang[akt])}</div><div class="titel">Gesamtrang ST${akt}</div></div>
      <div class="kennzahl"><div class="wert">${zahl(p.punkte[akt])}</div><div class="titel">Punkte gesamt</div></div>
      ${bestRaq ? `<div class="kennzahl"><div class="wert">${raqText(bestRaq.v)}</div><div class="titel">Bester RAQ (ST${bestRaq.n})</div></div>` : ""}
    </div>
    <p style="margin:12px 0 0"><a href="${esc(kickerLink(d, p))}" target="_blank" rel="noopener">Kicker-Profil öffnen ↗</a></p>
  </section>
  <div class="raster">
    <section class="karte karte-eng"><h3>Gesamtrang je Spieltag · ${esc(d.saison)}</h3><div class="diagramm" id="d-rang"></div></section>
    <section class="karte karte-eng"><h3>Punkte je Spieltag · ${esc(d.saison)}</h3><div class="diagramm" id="d-punkte"></div></section>
  </div>
  <section class="karte" id="historie"><h3>RAQ-Bilanz aller Jahre</h3><p class="hinweis">Lade …</p></section>
  <section class="karte" id="kicker-ergebnisse"><h3>Kicker-Ergebnisse aller Jahre</h3><p class="hinweis">Lade …</p></section>
  ${teamHtml(d, p)}
`;

  bindeTeam(el, d, p);
  zeigeHistorie(p.id);
  linienDiagramm($("#d-rang"), alleRunden.map(n => ({ x: n, y: p.rang[String(n)] })), { log: true, invertiert: true, ref, format: zahl, titel: "Gesamtrang" });
  balkenDiagramm($("#d-punkte"), alleRunden.map(n => ({ x: n, y: p.st_punkte[String(n)] })).filter(v => v.y != null), { ref });
}

function linienDiagramm(box, punkte, opt) {
  const pts = punkte.filter(p => p.y != null && p.y > 0);
  if (!pts.length) { box.innerHTML = '<p class="hinweis">Keine Daten.</p>'; return; }
  const w = 560, h = 240, l = 58, r = 14, o = 14, u = 26;
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
  const xmin = Math.min(...xs), xmax = Math.max(...xs, xmin + 1);
  const f = opt.log ? Math.log10 : v => v;
  let ymin = f(Math.min(...ys)), ymax = f(Math.max(...ys));
  if (ymin === ymax) { ymin -= 0.5; ymax += 0.5; }
  const pad = (ymax - ymin) * 0.08; ymin -= pad; ymax += pad;
  const X = x => l + (x - xmin) / (xmax - xmin) * (w - l - r);
  const Y = y => { const t = (f(y) - ymin) / (ymax - ymin); return opt.invertiert ? o + t * (h - o - u) : h - u - t * (h - o - u); };
  const svg = svgEl("svg", { viewBox: `0 0 ${w} ${h}`, width: "100%", role: "img", "aria-label": opt.titel });
  box.appendChild(svg);
  const ach = svgEl("g", { class: "achse" }, svg);
  const ticks = opt.log ? [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000, 200000, 500000, 1000000].filter(t => f(t) >= ymin && f(t) <= ymax) : [];
  ticks.forEach(t => {
    svgEl("line", { x1: l, x2: w - r, y1: Y(t), y2: Y(t), class: "gitter" }, ach);
    const tx = svgEl("text", { x: l - 6, y: Y(t) + 4, "text-anchor": "end" }, ach); tx.textContent = opt.format(t);
  });
  for (let x = xmin; x <= xmax; x++) if ((x - xmin) % Math.ceil((xmax - xmin + 1) / 12) === 0 || x === xmax) {
    const tx = svgEl("text", { x: X(x), y: h - 8, "text-anchor": "middle" }, ach); tx.textContent = x;
  }
  if (opt.ref >= xmin && opt.ref <= xmax) {
    svgEl("line", { x1: X(opt.ref), x2: X(opt.ref), y1: o, y2: h - u, stroke: "var(--accent)", "stroke-dasharray": "4 4" }, svg);
    const t = svgEl("text", { x: X(opt.ref) + 4, y: o + 10, class: "achse-text" }, svg); t.textContent = "Start";
  }
  const dstr = pts.map((p, i) => `${i ? "L" : "M"}${X(p.x)} ${Y(p.y)}`).join("");
  svgEl("path", { d: dstr, fill: "none", stroke: "var(--accent)", "stroke-width": 2, "stroke-linejoin": "round" }, svg);
  pts.forEach(p => {
    const c = svgEl("circle", { cx: X(p.x), cy: Y(p.y), r: 3, fill: "var(--accent)" }, svg);
    const hit = svgEl("circle", { cx: X(p.x), cy: Y(p.y), r: 10, fill: "transparent" }, svg);
    hit.addEventListener("mousemove", ev => zeigeTip(`ST${p.x}: ${opt.titel} ${opt.format(p.y)}`, ev));
    hit.addEventListener("mouseleave", versteckeTip);
  });
}

function balkenDiagramm(box, punkte, opt) {
  if (!punkte.length) { box.innerHTML = '<p class="hinweis">Keine Daten.</p>'; return; }
  const w = 560, h = 260, l = 26, r = 4, o = 18, u = 22;
  const xs = punkte.map(p => p.x);
  const xmin = Math.min(...xs), xmax = Math.max(...xs);
  const ymax = Math.max(10, ...punkte.map(p => p.y)), ymin = Math.min(0, ...punkte.map(p => p.y));
  const n = xmax - xmin + 1, bw = (w - l - r) / n;
  const Y = v => o + (ymax - v) / (ymax - ymin) * (h - o - u);
  const svg = svgEl("svg", { viewBox: `0 0 ${w} ${h}`, width: "100%", role: "img", "aria-label": "Punkte je Spieltag" });
  box.appendChild(svg);
  const ach = svgEl("g", { class: "achse" }, svg);
  const stepY = ymax > 120 ? 50 : 20;
  for (let t = Math.ceil(ymin / stepY) * stepY; t <= ymax; t += stepY) {
    svgEl("line", { x1: l, x2: w - r, y1: Y(t), y2: Y(t), class: "gitter" }, ach);
    const tx = svgEl("text", { x: l - 6, y: Y(t) + 4, "text-anchor": "end" }, ach); tx.textContent = t;
  }
  punkte.forEach(p => {
    const x = l + (p.x - xmin) * bw + 1;
    const y0 = Y(Math.max(0, p.y)), y1 = Y(Math.min(0, p.y));
    const nach = p.x > opt.ref;
    const rect = svgEl("rect", { x, y: y0, width: Math.max(1, bw - 2), height: Math.max(1, y1 - y0), rx: 2, fill: nach ? "var(--accent)" : "var(--grau-linie)" }, svg);
    rect.addEventListener("mousemove", ev => zeigeTip(`ST${p.x}: ${zahl(p.y)} Punkte`, ev));
    // Spieltagspunkte senkrecht in den Balken, bei kurzen oder negativen Balken darüber
    const txt = String(p.y), lang = txt.length * 7.4 + 6, cx = x + Math.max(1, bw - 2) / 2;
    const innen = p.y > 0 && (y1 - y0) >= lang;
    const lab = svgEl("text", { class: "balken-wert" + (innen ? "" : " aussen"), "text-anchor": innen ? "end" : "start", transform: `translate(${cx + 4.2},${innen ? y0 + 4 : y0 - 3}) rotate(-90)` }, svg);
    lab.textContent = txt;
    rect.addEventListener("mouseleave", versteckeTip);
    if ((p.x - xmin) % Math.ceil(n / 12) === 0 || p.x === xmax) {
      const tx = svgEl("text", { x: x + bw / 2 - 1, y: h - 8, "text-anchor": "middle" }, ach); tx.textContent = p.x;
    }
  });
  const t = svgEl("text", { x: w - r, y: 10, "text-anchor": "end", class: "achse-text" }, svg);
  t.textContent = "grau = Hinrunde, blau = Rückrunde";
}

/* ---------- Team / Kader ---------- */
const POS_REIHE = { GOALKEEPER: 0, DEFENDER: 1, MIDFIELDER: 2, FORWARD: 3 };
const POS_KURZ = { GOALKEEPER: "TW", DEFENDER: "AB", MIDFIELDER: "MF", FORWARD: "ST" };
/* Endergebnisse aller Saisons nebeneinander */
// Länge der Rallye = Rückrundenspieltage nach dem Referenzspieltag
function rallyeLaenge(saisonName) {
  const s = state.index.saisons.find(x => x.name === saisonName || x.id === saisonName);
  return s && s.referenz_spieltag ? 34 - s.referenz_spieltag : null;
}
function rallyeText(saisonName, kurz) {
  const n = rallyeLaenge(saisonName);
  return n == null ? "" : kurz ? `${n} ST` : `${n} Spieltage`;
}
async function zeigeHistorie(id) {
  const box = $("#historie");
  const saisons = [...state.index.saisons].sort((a, b) => b.id.localeCompare(a.id)); // neueste Saison zuerst
  const karten = [], ergebnisse = [];
  for (const s of saisons) {
    let d2;
    try { d2 = await ladeSaison(s.id.slice(-4)); } catch (e) { continue; }
    const p = d2 && d2.spieler.find(x => x.id === id);
    if (!p) continue;
    const akt = String(d2.aktueller_spieltag), ref = String(d2.referenz_spieltag);
    {
      // Kicker-Ergebnis der Saison: letzter bekannter Gesamtrang und Punktestand
      const nrn = Object.keys(p.rang).map(Number).filter(n => p.rang[n] != null).sort((a, b) => a - b);
      if (nrn.length) {
        const last = nrn[nrn.length - 1];
        const bester = nrn.reduce((m, n) => p.rang[n] < p.rang[m] ? n : m, nrn[0]);
        ergebnisse.push({ s, last, rang: p.rang[last], punkte: p.punkte[last], halb: p.rang[ref], bester, besterRang: p.rang[bester],
          fertig: !s.aktuell && last === 34, geschaetzt: geschaetzt(p, last) });
      }
    }
    const laeuft = d2.aktueller_spieltag > d2.referenz_spieltag;
    const v = laeuft ? p.raq[akt] : null;
    const teilnehmer = d2.spieler.filter(x => x.pos[akt] != null).length;
    const spaet = einstieg(p, d2.referenz_spieltag);
    if (p.rang[ref] == null && !spaet) continue;
    if (spaet) {
      karten.push(`<a class="jahr" href="#/${s.id.slice(-4)}/spieler/${esc(id)}">
        <div class="jahr-name">${esc(s.name)}</div>
        <div class="jahr-info" title="Rallye über ${34 - d2.referenz_spieltag} Spieltage, ab ST${d2.referenz_spieltag + 1}">Rallye ${34 - d2.referenz_spieltag} ST</div>
        <div class="jahr-raq">–</div>
        <div class="jahr-info">erst ab ST${spaet} dabei, daher kein RAQ</div>
      </a>`);
      continue;
    }
    karten.push(`<a class="jahr ${v != null && v >= 10 ? "ruhm" : ""}" href="#/${s.id.slice(-4)}/spieler/${esc(id)}">
      <div class="jahr-name">${esc(s.name)}${s.aktuell ? ' <span class="badge">läuft</span>' : ""}</div>
      <div class="jahr-info" title="Rallye über ${34 - d2.referenz_spieltag} Spieltage, ab ST${d2.referenz_spieltag + 1}">Rallye ${34 - d2.referenz_spieltag} ST</div>
      <div class="jahr-raq" style="${raqStil(v)}">${v != null ? raqText(v) : "–"}${v != null && v >= 10 ? ' <span class="ruhm-stern">★</span>' : ""}</div>
      <div class="jahr-info">${laeuft ? `Platz ${p.pos[akt] ?? "–"} von ${teilnehmer}` : "noch nicht gestartet"}</div>
      <div class="jahr-info">Rang ${zahl(p.rang[ref])} → ${laeuft ? zahl(p.rang[akt]) : "?"}${s.aktuell && laeuft ? ` (ST${akt})` : ""}</div>
    </a>`);
  }
  const kbox = $("#kicker-ergebnisse");
  if (kbox && kbox.isConnected) {
    const fertig = ergebnisse.filter(e => e.fertig);
    const zeilen = ergebnisse.map(e => `<tr>
      <td class="name"><a href="#/${e.s.id.slice(-4)}/spieler/${esc(id)}">${esc(e.s.name)}</a>${e.fertig ? "" : ` <span class="badge">${e.s.aktuell ? "läuft, ST" + e.last : "bis ST" + e.last}</span>`}</td>
      <td class="zahl${e.geschaetzt ? " geschaetzt" : ""}"${e.geschaetzt ? ` title="${esc(GESCHAETZT_TITEL)}"` : ""}><b>${zahl(e.rang)}</b></td>
      <td class="zahl">${zahl(e.punkte)}</td></tr>`).join("");
    const best = fertig.reduce((m, e) => !m || e.rang < m.rang ? e : m, null);
    const typ = fertig.length ? Math.round(Math.exp(fertig.reduce((a, e) => a + Math.log(e.rang), 0) / fertig.length)) : null;
    kbox.innerHTML = `<h3>Kicker-Ergebnisse aller Jahre</h3>
      ${fertig.length ? `<p class="hinweis" style="font-size:13px;margin:2px 0 10px">Bester Endrang: <b>${zahl(best.rang)}</b> (${esc(best.s.name)}) · typischer Endrang: <b>${zahl(typ)}</b> · ${fertig.length} abgeschlossene Saison${fertig.length === 1 ? "" : "s"}</p>` : ""}
      ${ergebnisse.length ? `<div class="tabelle-rahmen"><table class="kicker-erg"><thead><tr><th class="name">Saison</th><th title="Kicker-Gesamtrang am Saisonende (laufende Saison: aktueller Stand)">Endrang</th><th>Punkte</th></tr></thead><tbody>${zeilen}</tbody></table></div>` : '<p class="hinweis">Keine Daten.</p>'}`;
  }
  if (!box || !box.isConnected) return;
  box.innerHTML = `<h3>RAQ-Bilanz aller Jahre</h3><p class="hinweis" style="font-size:13px;margin:2px 0 10px">RAQ am Saisonende (laufende Saison: aktueller Stand). Klick öffnet die jeweilige Saison.</p>
    <div class="jahre">${karten.join("") || '<p class="hinweis">Keine Daten aus anderen Jahren.</p>'}</div>`;
}

function garageBild(p, akt) {
  return AUTO.bild(p.id, { name: anzeigeName(p), nummer: p.pos[akt] ?? undefined, flamme: true, variante: autoVariante(p.id) });
}
function bindeGarage(d, p, akt) {
  const neu = $("#auto-neu");
  if (!neu) return;
  const zurueck = $("#auto-zurueck"), nehmen = $("#auto-nehmen"), info = $("#garage-info");
  const zeige = () => {
    $("#garage").innerHTML = garageBild(p, akt);
    const anders = state.vorschau[p.id] != null && state.vorschau[p.id] !== state.autos[p.id];
    zurueck.hidden = nehmen.hidden = !anders;
    info.textContent = anders ? `Vorschau: Wagen ${state.vorschau[p.id]}. Gefällt er dir? Dann „Dieses nehmen“.` : "";
    zeigeTop3(d, runden(d));
  };
  neu.addEventListener("click", () => {
    const alle = { ...state.autos };
    state.vorschau[p.id] = AUTO.naechste(p.id, autoVariante(p.id), alle);
    zeige();
  });
  zurueck.addEventListener("click", () => { delete state.vorschau[p.id]; zeige(); });
  nehmen.addEventListener("click", async () => {
    const text = `RRR-Auto: ${anzeigeName(p)} (${p.id}) = Wagen ${state.vorschau[p.id]}`;
    try { await navigator.clipboard.writeText(text); info.innerHTML = `Kopiert! Schick diese Zeile an moorhead (PN im Forum), dann wird dein Auto für alle gespeichert:<br><code>${esc(text)}</code>`; }
    catch (e) { info.innerHTML = `Schick diese Zeile an moorhead (PN im Forum), dann wird dein Auto für alle gespeichert:<br><code>${esc(text)}</code>`; }
  });
}

function fussballer(d, id) {
  const f = (d.fussballer || {})[id];
  return f ? { id, name: f[0], verein: f[1], pos: f[2], gesamt: f[3] ?? null, mw: f[4] ?? null, hin: f[5] ?? null, rueck: f[6] ?? null, genau: f[7] !== false }
    : { id, name: id, verein: "", pos: "", gesamt: null, mw: null, hin: null, rueck: null, genau: true };
}
function teamHtml(d, p) {
  const k = p.kader || {};
  const akt = String(d.aktueller_spieltag), ref = String(d.referenz_spieltag);
  if (!k[akt] && !k[ref]) return "";
  const rundeWahl = k[akt] && k[ref] && akt !== ref
    ? `<div class="segment" role="group" aria-label="Spieltag"><button data-runde="${akt}" class="an">ST${akt}</button><button data-runde="${ref}">Start ST${ref}</button></div>` : "";
  return `<section class="karte team-karte" id="team"><div class="spieler-kopf"><h3>Team · ${esc(d.saison)}</h3>${rundeWahl}</div>
    <div id="team-inhalt">${teamRunde(d, p, k[akt] ? akt : ref)}</div>${wechselHtml(d, p)}</section>`;
}
function teamRunde(d, p, runde) {
  const k = p.kader[runde];
  const start = k.spieler.filter(x => x[2]);
  const bankOrdnung = { FORWARD: 0, MIDFIELDER: 1, DEFENDER: 2, GOALKEEPER: 3 };
  const bank = k.spieler.filter(x => !x[2]).sort((a, b) => (bankOrdnung[fussballer(d, a[0]).pos] ?? 9) - (bankOrdnung[fussballer(d, b[0]).pos] ?? 9));
  const reihen = [[], [], [], []];
  start.forEach(x => { const f = fussballer(d, x[0]); reihen[POS_REIHE[f.pos] ?? 2].push({ ...f, pkt: x[1] }); });
  const kit = (f, g) => window.TRIKOT ? TRIKOT.svg(f.verein, f.pos === "GOALKEEPER", g) : "";
  const kurz = v => window.TRIKOT ? TRIKOT.kurz(v) : v;
  // Abgeschlossene Saison: Saison-Gesamtpunkte des Spielers, laufende Saison: Punkte am gewählten Spieltag
  const gesamt = d.abgeschlossen && Object.values(d.fussballer || {}).some(x => x[3] != null);
  const wert = (f, st) => gesamt ? f.gesamt : st;
  const karte = f => `<div class="trikot" tabindex="0" role="button" data-fb="${esc(f.id)}" data-st="${f.pkt ?? ""}"><span class="pkt ${wert(f, f.pkt) < 0 ? "neg" : ""}">${zahl(wert(f, f.pkt))}</span>${kit(f, 44)}<span class="nm">${esc(f.name)}</span><span class="vn">${esc(kurz(f.verein))}</span></div>`;
  const formation = k.formation ? k.formation.slice(1).split("").join("-") : "";
  const summe = start.reduce((a, x) => a + (x[1] || 0), 0);
  const bankSumme = bank.reduce((a, x) => a + (x[1] || 0), 0);
  return `<p class="hinweis" style="margin:4px 0 10px;font-size:13px">Spieltag ${runde} · ${formation} · ${zahl(summe)} Punkte aus der Startelf · Bank ${zahl(bankSumme)} Punkte${gesamt ? " · Zahlen an den Spielern: ihre Saison-Gesamtpunkte" : ""}</p>
    <div class="spielfeld">${[3, 2, 1, 0].map(i => `<div class="reihe">${reihen[i].map(karte).join("")}</div>`).join("")}</div>
    <h3 style="margin-top:14px">Bank</h3>
    <div class="bank">${bank.map(x => { const f = fussballer(d, x[0]); return `<div class="bank-sp" tabindex="0" role="button" data-fb="${esc(f.id)}" data-st="${x[1] ?? ""}"><span class="pos">${POS_KURZ[f.pos] || ""}</span>${kit(f, 20)}${esc(f.name)} <span class="vn">${esc(f.verein)}</span><b>${zahl(wert(f, x[1]))}</b></div>`; }).join("")}</div>`;
}
// Herbstwechsel: Wechselfenster früh in der Saison, das nur einen Teil der Saisons gab.
// Erkannt, wenn mindestens ein Fünftel der Spieler vor demselben Spieltag gewechselt hat.
function herbstwechsel(d) {
  if (d._herbst !== undefined) return d._herbst;
  const zaehl = {};
  d.spieler.forEach(p => (p.wechsel || []).forEach(w => { if (w.ab > 1 && w.ab <= d.referenz_spieltag) zaehl[w.ab] = (zaehl[w.ab] || 0) + 1; }));
  const top = Object.entries(zaehl).sort((a, b) => b[1] - a[1])[0];
  return d._herbst = top && top[1] >= d.spieler.length / 5 ? Number(top[0]) : null;
}
function wechselHtml(d, p) {
  if (!p.wechsel) return "";
  const ref = d.referenz_spieltag, h = herbstwechsel(d);
  const herbst = p.wechsel.filter(w => w.ab <= ref), winter = p.wechsel.filter(w => w.ab > ref);
  const hZu = new Set(herbst.flatMap(w => w.zu)), hWeg = new Set(herbst.flatMap(w => w.weg));
  const zurueck = winter.length && [...hZu].some(x => winter.some(w => w.weg.includes(x))) && [...hWeg].some(x => winter.some(w => w.zu.includes(x)));
  const name = id => { const f = fussballer(d, id); return `${esc(f.name)} <span class="vn">${esc(f.verein)}</span>`; };
  const liste = (ids, art, rueck) => ids.length ? ids.map(id => `<li>${name(id)}${rueck(id) ? ' <span class="rueck">Herbstwechsel rückgängig</span>' : ""}</li>`).join("") : "<li class='hinweis'>keine</li>";
  const block = (titel, ws, rueckZu, rueckWeg) => {
    const zu = ws.flatMap(w => w.zu), weg = ws.flatMap(w => w.weg);
    return `<div class="wechsel-block"><h3>${titel}</h3><div class="raster">
      <div><h4>Zugänge (${zu.length})</h4><ul class="wechsel zu">${liste(zu, "zu", rueckZu)}</ul></div>
      <div><h4>Abgänge (${weg.length})</h4><ul class="wechsel ab">${liste(weg, "weg", rueckWeg)}</ul></div></div></div>`;
  };
  const nach = ws => [...new Set(ws.map(w => w.ab - 1))].map(n => "ST" + n).join(", ");
  let html = "";
  if (h || herbst.length) {
    html += herbst.length
      ? block(`${h ? "Herbstwechsel" : "Wechsel"} nach ${nach(herbst)}`, herbst, () => false, () => false)
      : `<div class="wechsel-block"><h3>Herbstwechsel nach ST${h - 1}</h3><p class="hinweis">Nicht genutzt.</p></div>`;
  }
  if (d.aktueller_spieltag > ref) {
    html += winter.length
      ? block(`Winterwechsel nach ${nach(winter)}`, winter, id => zurueck && hWeg.has(id), id => zurueck && hZu.has(id))
      : `<div class="wechsel-block"><h3>Winterwechsel nach ST${ref}</h3><p class="hinweis">Keine Wechsel.</p></div>`;
  }
  return html ? `<div style="margin-top:14px">${html}</div>` : "";
}
// Marktwert in Mio. €: die Spielerliste liefert ihn je nach Saison in Euro oder schon in Mio.
// 999 Mio. steht bei Spielern, die die Bundesliga verlassen haben: kein echter Preis
const mio = mw => mw == null || mw >= 9e8 ? null : mw >= 1000 ? mw / 1e6 : mw;
const mioText = m => m == null ? "–" : m.toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 2 }) + " Mio.";
const proMio = (pkt, m) => pkt == null || !m ? "–" : (pkt / m).toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const POS_LANG = { GOALKEEPER: "Torwart", DEFENDER: "Abwehr", MIDFIELDER: "Mittelfeld", FORWARD: "Sturm" };
function fussballerKarte(d, id, runde, stPunkte) {
  const f = fussballer(d, id), m = mio(f.mw);
  const ref = d.referenz_spieltag, akt = d.aktueller_spieltag;
  const kit = window.TRIKOT ? TRIKOT.svg(f.verein, f.pos === "GOALKEEPER", 54) : "";
  const proST = (pkt, n) => pkt == null || !n ? "–" : (pkt / n).toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const zeile = (titel, pkt, leer, n) => `<tr><td>${titel}</td><td class="zahl"><b>${leer ? "–" : zahl(pkt)}</b></td><td class="zahl">${leer ? "–" : proST(pkt, n)}</td><td class="zahl">${leer ? "–" : proMio(pkt, m)}</td></tr>`;
  return `<div class="fb-kopf">${kit}<div><div class="fb-name">${esc(f.name)}</div><div class="hinweis">${esc(f.verein && f.verein !== "null" ? f.verein : "nicht mehr in der Bundesliga")}${f.pos && f.pos !== "UNKNOWN" ? " · " + (POS_LANG[f.pos] || f.pos) : ""}</div></div></div>
    <div class="fb-preis">Preis <b>${mioText(m)}</b>${!d.abgeschlossen && stPunkte !== "" && stPunkte != null ? ` · ST${runde}: <b>${zahl(stPunkte)}</b> Punkte` : ""}</div>
    <table class="fb-tab"><thead><tr><th></th><th>Punkte</th><th title="Punkte je Spieltag">Pkt/ST</th><th>Pkt/Mio</th></tr></thead><tbody>
      ${zeile(`Hinrunde <span class="klein">ST1–${ref}</span>`, f.hin, f.hin == null, ref)}
      ${zeile(`Rückrunde <span class="klein">ab ST${ref + 1}</span>`, f.rueck, akt <= ref || f.rueck == null, akt - ref)}
    </tbody></table>
    ${f.genau ? "" : '<div class="klein hinweis">Aufteilung auf Hin- und Rückrunde nicht ganz sicher, weil an einzelnen Spieltagen Daten fehlen.</div>'}
    ${f.hin == null && f.rueck == null ? '<div class="klein hinweis">Für diesen Spieler liegen noch keine Detailpunkte vor.</div>' : ""}`;
}
function zeigeFussballer(html) {
  let o = $("#fb-overlay");
  if (!o) {
    o = document.createElement("div");
    o.id = "fb-overlay";
    o.addEventListener("click", ev => { if (ev.target === o || ev.target.closest(".fb-zu")) o.hidden = true; });
    addEventListener("keydown", ev => { if (ev.key === "Escape") o.hidden = true; });
    document.body.appendChild(o);
  }
  o.innerHTML = `<div class="fb-karte" role="dialog" aria-modal="true"><button class="fb-zu" aria-label="Schließen">×</button>${html}</div>`;
  o.hidden = false;
}
function bindeTeam(el, d, p) {
  let runde = el.querySelector("[data-runde].an")?.dataset.runde || String(p.kader[String(d.aktueller_spieltag)] ? d.aktueller_spieltag : d.referenz_spieltag);
  const hover = matchMedia("(hover: hover) and (pointer: fine)").matches;
  const binde = () => {
    el.querySelectorAll("#team-inhalt [data-fb]").forEach(t => {
      const html = () => fussballerKarte(d, t.dataset.fb, runde, t.dataset.st);
      t.addEventListener("click", () => { versteckeTip(); zeigeFussballer(html()); });
      t.addEventListener("keydown", ev => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); zeigeFussballer(html()); } });
      if (hover) {
        t.addEventListener("mousemove", ev => { zeigeTip(`<div class="fb-tip">${html()}</div>`, ev); });
        t.addEventListener("mouseleave", versteckeTip);
      }
    });
  };
  binde();
  el.querySelectorAll("[data-runde]").forEach(b => b.addEventListener("click", () => {
    el.querySelectorAll("[data-runde]").forEach(x => x.classList.toggle("an", x === b));
    runde = b.dataset.runde;
    $("#team-inhalt").innerHTML = teamRunde(d, p, runde);
    binde();
  }));
}

/* ---------- Namen ---------- */
state.listeSort = { k: "forum", auf: true };
function spielerListeHtml(d) {
  const { k, auf } = state.listeSort;
  const schluessel = { forum: p => p.forum_name || "\uffff" + anzeigeName(p), kicker: p => p.kicker_name, gruppe: p => (p.liga ? "0" : "1") + anzeigeName(p) }[k];
  const liste = gefiltert(d).sort((a, b) => (auf ? 1 : -1) * schluessel(a).localeCompare(schluessel(b), "de", { sensitivity: "base" }));
  const kopf = (key, text) => `<th class="name sortierbar" data-ls="${key}" aria-sort="${k === key ? (auf ? "ascending" : "descending") : "none"}">${text}${k === key ? (auf ? " ▲" : " ▼") : ""}</th>`;
  const fehlend = d.spieler.filter(p => !p.forum_name && !p.nicht_im_forum).length;
  return `<section class="karte">${werkzeuge()}
    <h3>Spieler ${esc(d.saison)} <span class="hinweis" style="font-size:13px;font-weight:400">· Name anklicken für die Spielerseite</span></h3>
    ${fehlend ? `<p class="hinweis" style="font-size:13px">${fehlend} Spieler haben noch keinen Forum-Namen. Nachtragen in der <a href="https://github.com/markooth/rrr/edit/main/data/spieler.csv" target="_blank" rel="noopener">Spielerliste auf GitHub</a>.</p>` : ""}
    <div class="tabelle-rahmen"><table>
      <thead><tr>${kopf("forum", "Forum-Name")}${kopf("kicker", "Kicker-Name")}${kopf("gruppe", "Gruppe")}<th class="name">Profil</th></tr></thead>
      <tbody>${liste.map(p => `<tr>
        <td class="name"><a href="#/${state.saison}/spieler/${p.id}">${AUTO.mini(p.id, autoVariante(p.id))}${p.forum_name ? esc(p.forum_name) : p.nicht_im_forum ? `<span class="nicht-forum">nicht im Forum</span>` : '<span class="fehlt">fehlt</span>'}</a>${sterne(p.id)}</td>
        <td class="name"><a href="#/${state.saison}/spieler/${p.id}" style="color:inherit">${esc(p.kicker_name)}</a></td>
        <td class="name">${p.liga ? "RRR-Liga" : "Extra"}</td>
        <td class="name"><a href="${esc(kickerLink(d, p))}" target="_blank" rel="noopener">Kicker ↗</a></td></tr>`).join("") || '<tr><td colspan="4" class="hinweis">Kein Spieler gefunden.</td></tr>'}</tbody>
    </table></div></section>`;
}

/* ---------- Ruhmeshalle ---------- */
function ruhmVon(id) { return (state.index.ruhm || []).filter(r => r.id === id); }
function sterne(id) {
  const e = ruhmVon(id);
  if (!e.length) return "";
  return `<span class="ruhm-stern" title="Ruhmeshalle: ${esc(e.map(r => `${r.saison} (RAQ ${raqText(r.raq)})`).join(", "))}">${"★".repeat(e.length)}</span>`;
}
function renderRuhm(el) {
  const alle = state.index.ruhm || [];
  const proSpieler = {};
  alle.forEach(r => (proSpieler[r.id] ||= { id: r.id, name: r.name, e: [] }).e.push(r));
  const galerie = Object.values(proSpieler).sort((a, b) => b.e.length - a.e.length || Math.max(...b.e.map(x => x.raq)) - Math.max(...a.e.map(x => x.raq)));
  const rekord = alle.reduce((m, r) => !m || r.raq > m.raq ? r : m, null);
  const jahre = [...new Set(alle.map(r => r.jahr))].sort().reverse();
  const karte = (g, i) => `<a class="ehre ${i === 0 ? "ehre-1" : ""}" href="#/${state.saison}/spieler/${esc(g.id)}">
      <div class="ehre-auto">${AUTO.bild(g.id, { name: g.name, variante: autoVariante(g.id) })}</div>
      <div class="ehre-name">${esc(g.name)}</div>
      <div class="ehre-sterne">${"★".repeat(g.e.length)}</div>
      <ul class="ehre-liste">${g.e.slice().sort((a, b) => a.jahr.localeCompare(b.jahr)).map(r => `<li><span>${esc(r.saison)}</span><b style="${raqStil(r.raq)}">${raqText(r.raq)}</b><span class="hinweis">Platz ${r.platz ?? "–"}</span></li>`).join("")}</ul>
    </a>`;
  el.innerHTML = `<section class="karte ruhm-karte">
      <div class="ruhm-kopf"><h2>★ Ruhmeshalle ★</h2>
      <p>Hier stehen alle, die am Ende einer Rückrunde einen RAQ von 10 oder mehr geschafft haben. Jede Saison zählt einen Stern.</p>
      <div class="ruhm-zahlen"><div><b>${alle.length}</b><span>Einträge</span></div><div><b>${galerie.length}</b><span>Mitglieder</span></div>${rekord ? `<div><b>${raqText(rekord.raq)}</b><span>Rekord: ${esc(rekord.name)} (${esc(rekord.saison)})</span></div>` : ""}</div></div>
      <div class="ehren">${galerie.map(karte).join("") || '<p class="hinweis">Noch niemand. Wer wird der Erste?</p>'}</div>
    </section>
    <section class="karte"><h3>Chronik</h3>
      ${jahre.map(j => { const e = alle.filter(r => r.jahr === j); return `<div class="chronik"><div class="chronik-jahr">${esc(e[0].saison)}<span class="rallye-laenge">${esc(rallyeText(e[0].saison))}</span></div><div class="chips">${e.map(r => `<a class="chip" href="#/${j}/spieler/${esc(r.id)}" style="text-decoration:none">${AUTO.mini(r.id, autoVariante(r.id))}${esc(r.name)} <b style="${raqStil(r.raq)};padding:0 4px;border-radius:3px">${raqText(r.raq)}</b></a>`).join("")}</div></div>`; }).join("")}
      <p class="hinweis" style="font-size:12px;margin-top:10px">Ausgewertet ab Saison 2020/21, berücksichtigt sind alle Spieler, deren Daten vorliegen.</p>
    </section>`;
}

/* ---------- All-Time-Ranking ---------- */
// Umschalter oben auf beiden All-Time-Seiten
function allzeitUmschalter(aktiv) {
  return `<div class="segment allzeit-umschalter" role="group" aria-label="Ranking">
    <a href="#/${state.saison}/allzeit" class="${aktiv === "rrr" ? "an" : ""}">RRR-All-Time</a>
    <a href="#/${state.saison}/kicker" class="${aktiv === "kicker" ? "an" : ""}">Kicker-All-Time</a></div>`;
}
const F1 = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];
const logPunkte = v => v == null ? 0 : Math.sign(v) * Math.log2(Math.abs(v));
const punkteText = n => n.toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const MIN_SAISONS = 3;
state.allzeit = { modus: "log", min: MIN_SAISONS };
function renderAllzeit(el) {
  const bilanz = state.index.bilanz || [], namen = state.index.namen || {};
  const { modus, min } = state.allzeit;
  // "best": Rangfolge nach dem besten End-RAQ; die Punktespalten zeigen dann die Rallye-Punkte
  const wert = r => modus !== "f1" ? logPunkte(r.raq) : (r.platz && r.platz <= 10 ? F1[r.platz - 1] : 0);
  const pro = {};
  bilanz.forEach(r => (pro[r.id] ||= { id: r.id, e: [] }).e.push(r));
  // Beim besten RAQ zählt eine einzige Saison, deshalb sind dort alle dabei
  const mindest = modus === "best" ? 1 : min;
  const ohne = Object.values(pro).filter(g => g.e.length < mindest).length;
  let liste = Object.values(pro).map(g => {
    const punkte = g.e.reduce((a, r) => a + wert(r), 0);
    const best = g.e.reduce((m, r) => !m || r.raq > m.raq ? r : m, null);
    return { ...g, name: namen[g.id] || g.id, n: g.e.length, punkte, schnitt: punkte / g.e.length, best,
      siege: g.e.filter(r => r.platz === 1).length, podien: g.e.filter(r => r.platz && r.platz <= 3).length,
      platzSchnitt: g.e.reduce((a, r) => a + r.platz, 0) / g.e.length };
  }).filter(g => g.n >= mindest);
  // Rangfolge nach Schnitt je gespielter Saison, damit wer weniger Saisons hat, nicht benachteiligt ist
  if (modus === "best") liste.sort((a, b) => b.best.raq - a.best.raq || b.schnitt - a.schnitt);
  else liste.sort((a, b) => b.schnitt - a.schnitt || b.punkte - a.punkte);
  const jahre = [...new Set(bilanz.map(r => r.saison))].sort();
  const seg = (gruppe, wert, text, an) => `<button data-${gruppe}="${wert}" class="${an ? "an" : ""}">${text}</button>`;
  el.innerHTML = `<section class="karte">${allzeitUmschalter("rrr")}
    <div class="spieler-kopf"><h2>RRR-All-Time-Ranking</h2>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <div class="segment" role="group" aria-label="Wertung">${seg("modus", "log", "Rallye-Punkte", modus === "log")}${seg("modus", "f1", "Platzierungspunkte", modus === "f1")}${seg("modus", "best", "Bester RAQ", modus === "best")}</div>
      </div></div>
    <p class="hinweis" style="font-size:13px;margin:4px 0 12px">${modus === "best"
      ? "Gereiht nach dem besten End-RAQ, den jemand in einer abgeschlossenen Rallye erreicht hat (Saison daneben). Hier zählt schon eine einzige Saison, deshalb sind alle dabei. Die Punktespalten zeigen die Rallye-Punkte."
      : modus === "log"
      ? "Jede Saison zählt den Logarithmus des End-RAQ: RAQ 2 = 1 Punkt, 4 = 2, 10 = 3,3, 100 = 6,6. Ein negativer RAQ gibt Minuspunkte (−2 = −1). So zählt ein Ausreißer wie 107,9 doppelt so viel wie eine 10, aber nicht zehnmal so viel."
      : "Jede Saison zählt die Platzierung in der RAQ-Wertung wie in der Formel 1: Platz 1 = 25, 2 = 18, 3 = 15, 4 = 12, 5 = 10, 6 = 8, 7 = 6, 8 = 4, 9 = 2, 10 = 1. Wie hoch der RAQ war, spielt keine Rolle."}
      Gewertet sind die abgeschlossenen Saisons ${esc(jahre[0] || "")} bis ${esc(jahre[jahre.length - 1] || "")}. ${modus === "best" ? "" : `Gereiht wird nach dem Schnitt je gespielter Saison. Eingeordnet wird, wer mindestens ${min} Saisons vorzuweisen hat${ohne ? ` (${ohne} Spieler noch nicht)` : ""}.`}</p>
    <div class="tabelle-rahmen"><table class="allzeit">
      <thead><tr><th>#</th><th class="name">Name</th><th>Saisons</th><th>Ø je Saison</th><th>Punkte gesamt</th><th>Siege</th><th>Podien</th><th>Ø Platz</th><th>Bester RAQ</th>${jahre.map(j => `<th title="Rallye über ${esc(rallyeText(j))}">${esc(j)}<span class="rallye-laenge">${esc(rallyeText(j, true))}</span></th>`).join("")}</tr></thead>
      <tbody>${liste.map((g, i) => `<tr class="${i < 3 ? "top" : ""}">
        <td>${i < 3 ? `<span class="podest p${i + 1}">${i + 1}</span>` : i + 1}</td>
        <td class="name" title="${esc(g.name)}"><div class="name-zelle"><a href="#/${state.saison}/spieler/${esc(g.id)}">${AUTO.mini(g.id, autoVariante(g.id))}${esc(g.name)}</a>${sterne(g.id)}</div></td>
        <td>${g.n}</td>
        <td>${modus === "best" ? punkteText(g.schnitt) : `<b>${punkteText(g.schnitt)}</b>`}</td>
        <td>${modus !== "f1" ? punkteText(g.punkte) : zahl(g.punkte)}</td>
        <td>${g.siege || ""}</td>
        <td>${g.podien || ""}</td>
        <td>${g.platzSchnitt.toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</td>
        <td><span class="zelle-raq" style="${raqStil(g.best.raq)}">${modus === "best" ? `<b>${raqText(g.best.raq)}</b>` : raqText(g.best.raq)}</span> <span class="hinweis" style="font-size:11px">${esc(g.best.saison)}</span></td>
        ${jahre.map(j => { const r = g.e.find(x => x.saison === j); return r ? `<td class="raq" style="${raqStil(r.raq)}" title="Platz ${r.platz} von ${r.feld}">${raqText(r.raq)}</td>` : '<td class="raq leer"></td>'; }).join("")}
      </tr>`).join("")}</tbody></table></div>
    <p class="erklaerung"><b>Ø Platz</b> durchschnittlicher RAQ-Platz am Saisonende · Saisonspalten zeigen den End-RAQ, Mouseover den Platz.</p>
    <p class="hinweis" style="font-size:13px;margin-top:10px">Wer war insgesamt am erfolgreichsten im Managerspiel, unabhängig von der Rückrunde? <a href="#/${state.saison}/kicker">→ Kicker-All-Time-Ranking mit den echten Endplatzierungen</a></p>
  </section>`;
  // Rennstrecke im Kopf: die ersten drei dieses Rankings
  zeigeSpitze(liste.map(g => ({ id: g.id, name: g.name })));
  el.querySelectorAll("[data-modus]").forEach(b => b.addEventListener("click", () => { state.allzeit.modus = b.dataset.modus; renderAllzeit(el); }));
}

/* ---------- Kicker-All-Time (echte Endplatzierungen) ---------- */
state.kickerSort = "stufen";
// Stufenpunkte je Saison nach Endrang: Spitze und Ausrutscher werden beide gedämpft
const STUFEN_RANG = [[100, 13], [250, 12], [500, 11], [1000, 10], [2500, 8], [5000, 6], [10000, 4], [25000, 2], [50000, 1]];
const stufenPunkte = rang => (STUFEN_RANG.find(x => rang <= x[0]) || [0, 0])[1];
function rangStil(r) {
  if (r == null) return "";
  const st = [[1000, "#2b8a3e", "#fff"], [5000, "#40c057", "#fff"], [10000, "#8ce99a", "#111"], [25000, "#d3f9d8", "#111"], [50000, "#f1f3f5", "#111"]];
  const t = st.find(x => r <= x[0]);
  return t ? `background:${t[1]};color:${t[2]}` : "background:#ffe3e3;color:#111";
}
function renderKickerAllzeit(el) {
  const bilanz = (state.index.bilanz || []).filter(r => r.ende != null), namen = state.index.namen || {};
  const pro = {};
  bilanz.forEach(r => (pro[r.id] ||= { id: r.id, e: [] }).e.push(r));
  const jahre = [...new Set(bilanz.map(r => r.saison))].sort();
  // Das Punkteniveau schwankt je Saison stark (2020/21 Median ~1.300, später ~2.200). Damit fehlende Saisons
  // den Schnitt nicht verzerren, wird jede Saison auf das mittlere Niveau aller Saisons umgerechnet.
  const median = v => { const a = v.slice().sort((x, y) => x - y), m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
  const saisonMedian = {};
  jahre.forEach(j => saisonMedian[j] = median(bilanz.filter(r => r.saison === j && r.punkte).map(r => r.punkte)));
  const niveau = jahre.reduce((a, j) => a + saisonMedian[j], 0) / (jahre.length || 1);
  const bereinigt = r => (r.punkte || 0) * niveau / (saisonMedian[r.saison] || niveau);
  let liste = Object.values(pro).map(g => {
    const n = g.e.length;
    const typisch = Math.round(Math.exp(g.e.reduce((a, r) => a + Math.log(r.ende), 0) / n));
    const best = g.e.reduce((m, r) => !m || r.ende < m.ende ? r : m, null);
    const punkte = g.e.reduce((a, r) => a + bereinigt(r), 0);
    return { ...g, name: namen[g.id] || g.id, n, typisch, best, punkte, schnittPunkte: punkte / n,
      stufen: g.e.reduce((a, r) => a + stufenPunkte(r.ende), 0) / n, top1k: g.e.filter(r => r.ende <= 1000).length, top5k: g.e.filter(r => r.ende <= 5000).length, top10k: g.e.filter(r => r.ende <= 10000).length };
  });
  const ohne = liste.filter(g => g.n < MIN_SAISONS).length;
  liste = liste.filter(g => g.n >= MIN_SAISONS);
  const sorts = { stufen: (a, b) => b.stufen - a.stufen || a.typisch - b.typisch, typisch: (a, b) => a.typisch - b.typisch, best: (a, b) => a.best.ende - b.best.ende, punkte: (a, b) => b.schnittPunkte - a.schnittPunkte };
  liste.sort(sorts[state.kickerSort]);
  const seg = (w, t) => `<button data-ks="${w}" class="${state.kickerSort === w ? "an" : ""}">${t}</button>`;
  el.innerHTML = `<section class="karte">${allzeitUmschalter("kicker")}
    <div class="spieler-kopf"><h2>Kicker-All-Time-Ranking</h2>
      <div class="segment" role="group" aria-label="Sortierung">${seg("stufen", "Stufenwertung")}${seg("typisch", "Typischer Endrang")}${seg("best", "Bester Endrang")}${seg("punkte", "Ø Punkte")}</div></div>
    <p class="hinweis" style="font-size:13px;margin:4px 0 12px">Die echten Ergebnisse im Kicker-Managerspiel, ganz ohne RAQ. Die <b>Stufenwertung</b> gibt je Saison Punkte nach dem Endrang: bis 100 = 13, bis 250 = 12, bis 500 = 11, bis 1.000 = 10, bis 2.500 = 8, bis 5.000 = 6, bis 10.000 = 4, bis 25.000 = 2, bis 50.000 = 1, dahinter 0. Gewertet wird der Schnitt je gespielter Saison, bei Gleichstand entscheidet der typische Endrang. <b>Ø Punkte</b> ist der Schnitt je gespielter Saison. Der <b>typische Endrang</b> ist der Mittelwert auf logarithmischer Skala: Ein Ausrutscher auf Rang 80.000 zieht ihn weniger stark nach unten als beim normalen Durchschnitt. Gewertet sind die Saisons ${esc(jahre[0] || "")} bis ${esc(jahre[jahre.length - 1] || "")}, eingeordnet wird ab ${MIN_SAISONS} Saisons${ohne ? ` (${ohne} Spieler noch nicht)` : ""}. <a href="#/${state.saison}/allzeit">← zurück zum RRR-All-Time-Ranking</a></p>
    <div class="tabelle-rahmen"><table class="allzeit">
      <thead><tr><th>#</th><th class="name">Name</th><th>Saisons</th><th title="Ø Stufenpunkte je gespielter Saison">Stufen-Ø</th><th>Typischer Endrang</th><th>Bester Endrang</th><th title="Saisons unter den besten 1.000">Top 1k</th><th title="Saisons unter den besten 5.000">Top 5k</th><th title="Saisons unter den besten 10.000">Top 10k</th><th>Ø Punkte</th>${jahre.map(j => `<th title="Rallye über ${esc(rallyeText(j))}">${esc(j)}<span class="rallye-laenge">${esc(rallyeText(j, true))}</span></th>`).join("")}</tr></thead>
      <tbody>${liste.map((g, i) => `<tr class="${i < 3 ? "top" : ""}">
        <td>${i < 3 ? `<span class="podest p${i + 1}">${i + 1}</span>` : i + 1}</td>
        <td class="name" title="${esc(g.name)}"><div class="name-zelle"><a href="#/${state.saison}/spieler/${esc(g.id)}">${AUTO.mini(g.id, autoVariante(g.id))}${esc(g.name)}</a>${sterne(g.id)}</div></td>
        <td>${g.n}</td>
        <td><b>${g.stufen.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</b></td>
        <td>${zahl(g.typisch)}</td>
        <td><span class="zelle-raq" style="${rangStil(g.best.ende)}">${zahl(g.best.ende)}</span> <span class="hinweis" style="font-size:11px">${esc(g.best.saison)}</span></td>
        <td>${g.top1k || ""}</td>
        <td>${g.top5k || ""}</td>
        <td>${g.top10k || ""}</td>
        <td>${zahl(Math.round(g.schnittPunkte))}</td>
        ${jahre.map(j => { const r = g.e.find(x => x.saison === j); return r ? `<td class="raq" style="${rangStil(r.ende)}" title="${zahl(r.punkte)} Punkte">${zahl(r.ende)}</td>` : '<td class="raq leer"></td>'; }).join("")}
      </tr>`).join("")}</tbody></table></div>
    <p class="erklaerung">Saisonspalten: Kicker-Gesamtrang nach dem 34. Spieltag (Mouseover: Punkte) · Farben: dunkelgrün Top 1.000, grün Top 5.000, hellgrün Top 10.000 / 25.000, grau bis 50.000, rot dahinter</p>
  </section>`;
  zeigeSpitze(liste.map(g => ({ id: g.id, name: g.name })));
  el.querySelectorAll("[data-ks]").forEach(b => b.addEventListener("click", () => { state.kickerSort = b.dataset.ks; renderKickerAllzeit(el); }));
}

let warSchmal = innerWidth < 560;
addEventListener("resize", () => {
  const jetzt = innerWidth < 560;
  if (jetzt !== warSchmal) { warSchmal = jetzt; if (route().ansicht === "raq" || !route().ansicht) render(); }
});

/* ---------- Start ---------- */
(async function start() {
  try {
    const r = await fetch("data/index.json?v=" + Date.now().toString().slice(0, -5));
    state.index = await r.json();
    for (const k in state.index.namen || {}) state.index.namen[k] = kuerze(state.index.namen[k]);
    (state.index.ruhm || []).forEach(x => { x.name = kuerze(x.name); });
    const wunsch = state.index.autos || {};
    state.autos = AUTO.verteile(Object.keys(wunsch), wunsch);
  } catch (e) {
    $("#inhalt").innerHTML = '<p class="hinweis">Daten konnten nicht geladen werden.</p>';
    return;
  }
  const sel = $("#saison");
  sel.innerHTML = state.index.saisons.map(s => `<option value="${s.id.slice(-4)}">${esc(s.name)}${s.referenz_spieltag ? ` · ${34 - s.referenz_spieltag} ST` : ""}${s.aktuell ? " (aktuell)" : ""}</option>`).join("");
  sel.addEventListener("change", () => { const { ansicht, id } = route(); location.hash = `#/${sel.value}/${ansicht}${ansicht === "spieler" && id ? "/" + id : ""}`; });
  addEventListener("hashchange", render);
  render();
})();
