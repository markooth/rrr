"use strict";
/* Prozedurale Rallyeautos: jedes Auto wird aus der Spieler-ID abgeleitet und bleibt damit immer gleich.
   Lokales Koordinatensystem: ca. x -8 … 162, Boden bei y = 64. */

const AUTO = (() => {
  function hash(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function rng(seed) {
    let a = seed;
    return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const wahl = (r, liste) => liste[Math.floor(r() * liste.length)];
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const LACK = ["#f1f3f5", "#212529", "#e03131", "#1971c2", "#fcc419", "#f76707", "#2f9e44", "#0c8599", "#7048e8", "#adb5bd", "#e64980", "#1b2a4a", "#a5d8ff", "#8c1d18"];
  const AKZENT = ["#f1f3f5", "#212529", "#e03131", "#1c7ed6", "#ffd43b", "#ff922b", "#40c057", "#15aabf", "#845ef7", "#f06595", "#74c0fc"];
  const FELGE = ["#e9ecef", "#f2c14e", "#343a40", "#ced4da", "#ff922b"];

  function hell(hex) {
    const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  }

  /* Karosserieformen */
  const FORMEN = {
    hatchback: {
      body: "M5 56 L4 34 Q5 26 15 23 L31 20 L41 7 Q44 4 51 4 L85 4 Q92 4 97 9 L115 24 L141 29 Q152 31 154 38 L156 56 Z",
      fenster: ["M45 8 L51 7 L71 7 L71 21 L35 21 Z", "M76 7 L85 7 Q90 7 94 11 L105 21 L76 21 Z"],
      glanz: "M53 8 L59 8 L47 21 L41 21 Z",
      raeder: [31, 130], r: 12.5, cy: 51.5,
      fluegel: "M-4 8 L31 9 L30 15 L-2 14 Z", pfosten: "M9 26 L13 14 M21 25 L23 14",
      hutze: "M57 4 L61 -1 L77 -1 L79 4 Z",
      licht: [138, 31], name: [80, 36], band: 40, front: 154, heck: 5,
    },
    coupe: {
      body: "M2 56 L2 38 Q3 30 14 28 L40 24 L58 12 Q62 10 70 10 L92 10 Q100 10 106 14 L122 26 L148 30 Q157 32 158 40 L158 56 Z",
      fenster: ["M60 14 L68 13 L84 13 L84 25 L46 25 Z", "M89 13 L98 13 Q102 13 106 16 L116 25 L89 25 Z"],
      glanz: "M68 14 L73 14 L60 25 L55 25 Z",
      raeder: [30, 131], r: 13, cy: 51,
      fluegel: "M-4 19 L24 20 L23 25 L-2 24 Z", pfosten: "M8 28 L9 24 M17 27 L17 24",
      hutze: "M70 10 L73 6 L86 6 L88 10 Z",
      licht: [140, 33], name: [80, 39], band: 43, front: 158, heck: 2,
    },
    raid: {
      body: "M4 52 L3 22 Q4 14 12 13 L24 12 L32 0 Q34 -3 40 -3 L100 -3 Q106 -3 110 2 L122 16 L146 20 Q155 22 156 30 L157 52 Z",
      fenster: ["M36 1 L40 0 L68 0 L68 14 L28 14 Z", "M73 0 L98 0 Q102 0 105 4 L114 14 L73 14 Z"],
      glanz: "M42 1 L48 1 L36 14 L30 14 Z",
      raeder: [32, 128], r: 16, cy: 48,
      dachtraeger: true,
      licht: [140, 22], name: [80, 30], band: 34, front: 157, heck: 3,
    },
    klassik: {
      body: "M4 56 L4 26 L14 22 L34 20 L44 6 L96 6 L112 22 L148 26 Q155 27 156 34 L156 56 Z",
      fenster: ["M47 10 L68 10 L68 21 L39 21 Z", "M73 10 L94 10 L106 21 L73 21 Z"],
      glanz: "M52 10 L58 10 L48 21 L42 21 Z",
      raeder: [32, 128], r: 13, cy: 51,
      fluegel: "M-6 3 L34 5 L33 11 L-4 9 Z", pfosten: "M12 22 L14 10 M26 21 L27 10",
      licht: [138, 28], name: [80, 35], band: 40, front: 156, heck: 4,
    },
  };
  const FORM_NAMEN = Object.keys(FORMEN);

  /* Wunschautos: feste Sonderanfertigungen, die der Generator niemandem sonst gibt.
     Gelten, solange beim Spieler keine andere Variante eingetragen ist. */
  const BULLI = {
    body: "M4 56 L4 4 Q4 -9 17 -9 L126 -9 Q137 -9 142 1 L152 21 Q156 28 156 38 L156 56 Z",
    fenster: ["M12 -2 H33 V12 H12 Z", "M37 -2 H60 V12 H37 Z", "M64 -2 H87 V12 H64 Z", "M91 -2 H115 V12 H91 Z", "M120 -2 H131 Q134 -2 136 2 L141 12 H120 Z"],
    glanz: "M43 -2 L49 -2 L42 12 L37 12 L37 10 Z",
    raeder: [33, 127], r: 12.5, cy: 51.5,
    licht: [147, 37], name: [78, 34], band: 18, front: 156, heck: 4,
    // Unterteil mit der typischen Schwinge zum Bug, dazu Zierleiste, Türfugen und Lüftungsschlitze
    muster: (a1, a2) => `<path d="M-10 18 H126 Q146 18 158 44 V72 H-10 Z" fill="${a1}"/><path d="M-10 18 H126 Q146 18 158 44" fill="none" stroke="${a2}" stroke-width="2"/><path d="M89 -4V56M117.5 -4V40M62 20V56" stroke="#111" stroke-width=".7" opacity=".4"/><path d="M8 24h9M8 27h9M8 30h9" stroke="#111" stroke-width="1.2" opacity=".5"/>`,
  };
  const TRAKTOR = {
    body: "M34 32 L38 -9 L80 -9 L85 13 L141 14 Q149 15 150 23 L150 41 L112 44 L72 48 L40 46 Z",
    fenster: ["M43 -5 H58 V17 H40.5 Z", "M62 -5 H77 L81 17 H62 Z"],
    glanz: "M48 -5 L53 -5 L47 17 L42 17 Z",
    raeder: [40, 131], r: 14, cy: 50, radR: [25, 14],
    licht: [146, 22], name: [115, 26.5], band: 30, front: 150, heck: 19, nummer: [76, 28],
    // Motorhaube mit gelbem Streifen und Lüftungsschlitzen
    muster: (a1, a2) => `<path d="M84 30.5 H152 V34 H84 Z" fill="${a2}"/><path d="M34 40 H152 V50 H34 Z" fill="${a1}"/><path d="M85 12V48" stroke="#111" stroke-width="1" opacity=".5"/>`,
    // Auspuff und Dach liegen hinter bzw. über der Karosserie
    dahinter: () => `<path d="M100 15V-7l4-4" fill="none" stroke="#111" stroke-width="4" stroke-linejoin="round"/><g fill="#adb5bd" opacity=".55"><circle cx="99" cy="-12" r="2.5"/><circle cx="93" cy="-13" r="3"/></g>`,
    davor: (lack, ink) => `<rect x="32" y="-13.5" width="54" height="6" rx="2.5" fill="${lack}" stroke="${ink}" stroke-width="1.5"/>`,
    kotfluegel: (lack, ink) => `<path d="M14 25 A29 29 0 0 1 67 27" fill="none" stroke="${ink}" stroke-width="7"/><path d="M14.5 24.5 A29 29 0 0 1 66.5 26.5" fill="none" stroke="${lack}" stroke-width="4"/>`,
  };
  // Bulli mit großem Dachflügel über dem Heck (moorhead)
  const BULLI_FLUEGEL = { ...BULLI, fluegel: "M-18 -24 L34 -23 L33 -17 L-15 -18 Z M-18 -26 L-16 -15 M34 -25 L33 -15", pfosten: "M5 -9 L3 -18 M24 -9 L23 -17", oben: -28 };
  // Clio Rally3 (Brudi_Voeller): Schrägheck in Anthrazit mit kantigen blauen Flächen,
  // großer schwarzer Heckflügel auf Schwanenhälsen, blaue Dachhutze, schwarze Felgen
  const CLIO = {
    // Clio V Rally3, Seitenansicht nach Foto: kurze Front, flaches langes Dach, steile Heckklappe
    body: "M6 57.5 L4 43 Q4 33 7 28 L18 13 Q21 9.5 28 9 L57 7.6 L85 8.6 Q90 9 94 12 L117 23.5 L141 29 Q151 31 154 36 L157 52 L159 55 L157 57.5 Z",
    fenster: ["M30 20 L36.5 13 Q38 12.4 41 12.4 L65 12 L65 25 L32 22.5 Z", "M69 11.9 L87 11.4 Q90 11.6 93 13.5 L114 27 L69 25.4 Z"],
    glanz: "M72 12.5 L77 12.4 L69 25 L69 19 Z",
    raeder: [25, 133], r: 12.6, cy: 51.4,
    licht: [146, 32], name: [80, 41], band: 42, front: 157, heck: 4,
    // großer Heckflügel auf Dachhöhe mit Seitenplatte, ragt über das Heck hinaus
    fluegel: "M2 6.2 L27 5.6 L26.5 9.4 L17 10 L18.5 19 L4 15.5 Z",
    pfosten: "M21 11 L23 8.5",
    muster: (a1, a2) => `<path d="M-10 46 L14 34 L22 44 L8 62 L-10 62 Z" fill="${a1}"/><path d="M40 62 L54 40 L64 38 L50 62 Z" fill="${a2}"/><path d="M64 62 L80 36 L92 36 L78 62 Z" fill="${a1}"/><path d="M96 33 L124 28 L117 39 L100 39 Z" fill="${a1}"/><path d="M118 62 L132 39 L166 36 L166 62 Z" fill="${a1}"/><path d="M26 27.5 L114 30 L112 32.5 L26 30 Z" fill="${a1}"/><path d="M96 62 L110 45 L120 45 L106 62 Z" fill="${a2}"/>`,
    // blaue Dachhutze, ausgestellte Radläufe, schwarzer Frontsplitter
    davor: (lack, ink) => `<path d="M76 8.2 L79 4 L90 4.4 L91 9 Z" fill="#1c6fe0" stroke="${ink}" stroke-width="1"/>`
      + [25, 133].map(x => `<path d="M${x - 17} 54 Q${x - 16} 35 ${x} 34.5 Q${x + 16} 35 ${x + 17} 54" fill="none" stroke="${ink}" stroke-width="2"/>`).join("")
      + `<path d="M142 57 H161" stroke="${ink}" stroke-width="2.5" stroke-linecap="round"/><path d="M40 58.5 H112" stroke="${ink}" stroke-width="2"/>`,
  };
  // Lancia Stratos (hittmar_otzfeld): flacher Keil, kurzer Radstand, weiß mit grün-roten Streifen,
  // gelbe Felgen, Zusatzscheinwerfer vorn, kleiner Heckspoiler
  const STRATOS = {
    // Proportionen nach den Maßen des Stratos HF (3,71 m lang, 1,11 m hoch, 2,18 m Radstand):
    // sehr flach, kurzer Radstand, stark geneigte Frontscheibe, langes leicht abfallendes Heck mit Spoiler
    body: "M6 56 L6 28 Q6 25 9 25 L52 19.5 Q56 17.5 62 17.5 L80 17.5 Q85 17.5 90 20 L114 30 L150 38 Q156 40 157 45 L157 56 Z",
    fenster: ["M59 21 Q61 20 64 20 L72 20 L72 29 L54 29 Z", "M75 20 L81 20 Q85 20 89 22 L101 29 L75 29 Z"],
    glanz: "M78 20.5 L83 20.5 L78 29 L74 29 Z",
    raeder: [34, 124], r: 12.6, cy: 51.4,
    licht: [151, 47], name: [80, 43], band: 42, front: 157, heck: 6,
    fluegel: "M1 21 L17 21.5 L16 25 L3 25 Z", pfosten: "M8 25 L8 25",
    muster: (a1, a2) => `<path d="M46 37 H132 L129 47.5 H46 Z" fill="${a1}"/>`
      + `<path d="M16 56 L36 26 L44 25 L24 56 Z" fill="${a1}"/><path d="M24 56 L44 25 L49 24.5 L29 56 Z" fill="${a2}"/><path d="M29 56 L49 24.5 L54 24 L34 56 Z" fill="${a1}"/>`
      + `<path d="M-10 52.5 H170 V60 H-10 Z" fill="${a1}"/>`
      + `<path d="M91 21 L115 31 L152 39 L152 41.5 L114 33.5 L90 23.5 Z" fill="${a2}"/><path d="M89 24.5 L113 35 L152 43 L152 45 L112 37 L88 26.5 Z" fill="${a1}"/>`
      + `<path d="M58 17 H84 V19.5 H58 Z" fill="${a2}"/>`
      + `<path d="M14 27.5 L46 23.5 M14 30 L46 26 M14 32.5 L46 28.5" stroke="#111" stroke-width="1" opacity=".55"/>`,
    // Reihe Zusatzscheinwerfer auf der flachen Front, kleine grüne Dachhutze
    davor: (lack, ink) => `<path d="M63 17.5 L65 14.5 L74 14.5 L75 17.5 Z" fill="#0b6b3a" stroke="${ink}" stroke-width="1"/>`
      + `<rect x="139" y="34" width="18" height="6.5" rx="3" fill="${ink}"/>` + [143, 148.5, 154].map(x => `<circle cx="${x}" cy="37.2" r="2.4" fill="#fff8c4" stroke="${ink}" stroke-width=".6"/>`).join(""),
  };
  // Ford Taunus 17 M Turnier (Turniermannschaft), nach Prospektbild: Kombi in Senfgelb mit dunkelblauem Dach,
  // Weißwandreifen mit Chromkappen, Chromstoßstangen, lange Fensterreihe
  const TAUNUS = {
    body: "M5 52 L5 41 Q6 36 10 34 L13 32 L18 19.5 Q19 18 22 17.8 L52 15.4 L92 15.6 Q95 16 97 18 L112 29.3 L136 29.5 Q148 30.5 153 34 Q156 37 156.6 42 L157 52 Q157 55.5 154 55.5 L8 55.5 Q5 55.5 5 52 Z",
    fenster: ["M14.5 31.5 L19.5 20.5 L42 19 L42 31.5 Z", "M44.5 18.8 L66 18 L66 31 L44.5 31.3 Z", "M68.5 18 L88 18 L88 30.3 L68.5 30.8 Z", "M90.5 18.3 Q93 18.5 95 20 L108 29.5 L90.5 30 Z"],
    glanz: "M100 21 L104 24 L98 29.5 L94 29.5 Z",
    raeder: [40, 130.5], r: 9.6, cy: 54.4, weisswand: true,
    licht: [151, 37], name: [76, 44.5], band: 40, front: 157, heck: 5,
    // dunkelblaues Dach, dunkle Radhäuser, Chromleiste
    muster: (a1, a2) => `<path d="M-10 -10 H170 V18.6 H-10 Z" fill="${a2}"/>`
      + [40, 130.5].map(x => `<circle cx="${x}" cy="54.4" r="11.6" fill="#1a1a1a"/>`).join("")
      + `<path d="M8 34.5 L150 32" stroke="#ced4da" stroke-width="1"/>`,
    kotfluegel: () => "",
    davor: (lack, ink) => `<rect x="2.5" y="44" width="8" height="5.5" rx="2" fill="#dee2e6" stroke="${ink}" stroke-width="1"/>`
      + `<rect x="150" y="42.5" width="9" height="6" rx="2" fill="#dee2e6" stroke="${ink}" stroke-width="1"/>`
      + `<path d="M80 36.5 h6" stroke="#adb5bd" stroke-width="1.4" stroke-linecap="round"/>`,
  };
  // Fiat 500 (PizzaPasta): kleine runde Knutschkugel, weiß mit breitem rotem Streifen, schwarzes Faltdach,
  // weiße Felgen mit Chromkappen, runde Scheinwerfer. Bewusst kürzer als die anderen Autos.
  const FIAT500 = {
    // Form nach Seitenfoto: hohes rundes Heck mit Motorhaube, kurzes Dach, steile Scheibe, kurze runde Front
    body: "M23 54.6 Q20 52 20 46 Q19 38 23 34 Q27 26 33 22 Q38 16 46 13 Q52 10 58 9.8 L85 9.1 Q95 9.4 99 11 L110 25 L113 26.9 L129 29.4 Q136 31 137.5 35 L138.5 42 Q138.5 50 136 54.6 Z",
    fenster: ["M47.6 26.3 Q48 15 57 13.8 L68.4 13.8 L68.6 26.3 Z", "M72 13.8 L93.4 13.8 Q96 14.2 97.6 16.5 L102.8 25 Q103 26.3 101 26.3 L72 26.3 Z"],
    glanz: "M77 14 L82 14 L76 26 L72 26 L72 22 Z",
    raeder: [44.5, 123.2], r: 10.7, cy: 53.3,
    licht: [134, 37], name: [80, 35.5], band: 32, front: 139, heck: 20,
    muster: (a1, a2) => `<path d="M-10 29 H122 L137 32 L137.5 35.5 L122 37.5 H-10 Z" fill="${a1}"/>` + [44.5, 123.2].map(x => `<circle cx="${x}" cy="53.3" r="12.6" fill="#1a1a1a"/>`).join(""),
    kotfluegel: () => "",
    // schwarzes Faltdach und Chromstoßstange hinten
    davor: (lack, ink) => `<path d="M57 9.9 L86 9.2 L86 11.8 L57 12.4 Z" fill="#212529"/><rect x="16.5" y="44" width="9" height="3.5" rx="1.5" fill="#dee2e6" stroke="${ink}" stroke-width=".8"/>`,
  };

  // Mitsubishi Lancer Evo (Sutti), nach Seitenfoto (gespiegelt): Stufenheck-Limousine in Rot mit schwarz-weißen
  // Splitter-Grafiken, großer GT-Flügel auf Stützen, schwarze Fünfspeichenfelgen, Frontsplitter
  const EVO = {
    body: "M13.5 56 L11.6 51.6 L11.8 29.8 L15 27.9 L27 27.2 L42 17.4 Q45 15.3 50 15 L68 14.8 Q86 15 91 17.4 L116 31.7 L145.6 35.1 Q151 36.5 153 41 L155 46 L156.7 55 L158 57 L150 57.5 L16 57.5 Z",
    fenster: ["M102.5 32.2 L89.5 18.4 Q87 18 84 18 L70.5 18 L70.5 31.2 Z", "M67.5 18 L49 18.3 Q46.5 18.5 45 19.5 L33 28.6 L67.5 31 Z"],
    glanz: "M86 18.5 L90 18.5 L84 30.8 L80 30.8 Z",
    raeder: [32.1, 124.3], r: 11.6, cy: 51.6,
    licht: [150, 41], name: [72, 43], band: 40, front: 157, heck: 12,
    fluegel: "M7 17.6 L25 19.2 L24.6 22.6 L7.5 21.5 Z M7 16 L6.5 27.5 L11 27.5",
    pfosten: "M15 27.5 L15.5 21.5 M21 27.2 L21.5 22",
    muster: (a1, a2) => `<path d="M30 28 L42 27.8 L116 44 L111 50 Z" fill="${a1}"/>`
      + `<path d="M84 50 L92 36 L98 39 L104 34 L110 38 L114 36 L108 48 L100 46 L96 51 Z" fill="${a2}"/>`
      + `<path d="M76 54 L86 42 L94 45 L88 54 Z" fill="${a1}"/><path d="M104 50 L118 40 L122 44 L112 52 Z" fill="${a1}"/>`
      + `<path d="M40 26.3 L117 41 L116.6 42 L40 27.2 Z" fill="${a2}"/>`
      + `<path d="M40 55.5 H112 V58 H40 Z" fill="${a1}"/>`
      + `<path d="M138 46 L157 44 L158 50 L140 50 Z" fill="${a1}"/>`,
    // Frontsplitter mit Canards
    davor: (lack, ink) => `<path d="M138 57.5 H160" stroke="${ink}" stroke-width="2.2" stroke-linecap="round"/><path d="M150 49 L158 47.5 M151 52 L158.5 51" stroke="${ink}" stroke-width="1.4"/>`,
  };
  // DeLorean-Stil (ChrisDangerous): flacher Keil aus gebürstetem Edelstahl, schwarze Zierleiste unten,
  // Lamellen über der Heckscheibe. Proportionen nach den echten Maßen (4,21 m lang, 1,14 m hoch, 2,41 m Radstand)
  const DELOREAN = {
    // nach Seitenfoto: flacher Keil, lange Haube, dreieckige hintere Seitenscheibe, schwarzer Doppelstreifen
    body: "M7 54 L5 49 L4 42 L6.5 31 L10 29.8 L15 27.5 L53.6 22.1 Q56 21.8 60 21.9 L79.4 22.8 L105.2 33.7 L151.3 38.7 Q155.5 39.5 156.4 42.1 L157 47 L152.5 54.5 L150 57.3 L10 57.3 Z",
    fenster: ["M16.5 31.6 L46.6 23.9 L46.2 31.6 Z", "M57.8 23.6 L79.6 23.6 L87.6 33.4 L57.8 33.4 Z", "M48.4 23.8 H51.6 V32.6 H48.4 Z"],
    glanz: "M66 24 L71 24 L64 33.2 L59 33.2 Z",
    raeder: [36.8, 126], r: 11.8, cy: 52.2,
    licht: [151, 40.5], name: [86, 40.6], band: 40, front: 157, heck: 5,
    muster: (a1, a2) => Array.from({ length: 10 }, (_, i) => `<path d="M-10 ${24 + i * 3} H170" stroke="#fff" stroke-width=".5" opacity=".3"/>`).join("")
      + `<path d="M-10 41.3 H170 V46 H-10 Z" fill="${a2}"/><path d="M8 43.4 H150 V44 H8 Z" fill="#c9ced3" opacity=".8"/>`
      + `<path d="M-10 53.5 H170 V60 H-10 Z" fill="${a2}"/>`
      + `<path d="M52.5 22.5 V53 M93.5 34 L88 53.5" stroke="#495057" stroke-width=".7" opacity=".6"/>`,
    // Lamellen in der hinteren Seitenscheibe, schwarze Stoßfänger vorn und hinten
    davor: (lack, ink) => [19, 21.5, 24].map(x => `<path d="M${x} ${31.2 - (x - 16.5) * 0.25} L${x + 1.5} ${31.4}" stroke="${lack}" stroke-width="1"/>`).join("")
      + `<rect x="3" y="41" width="6" height="6" rx="1" fill="${ink}"/><rect x="152" y="43.5" width="6" height="5.5" rx="1" fill="${ink}"/>`,
  };

  // Porsche 911 Turbo Typ 930 (mik_muc), nach dem Prospektfoto (gespiegelt): Elfer-Linie mit abfallendem Heck,
  // großer schwarzer Heckflügel, breite hintere Radläufe, schwarze Stoßfänger und Schweller, Lack champagner-metallic
  const PORSCHE930 = {
    // glatte Elfer-Linie: lange abfallende Heckpartie, flaches Dach, kurze Haube mit Scheinwerferbuckel
    body: "M7 57.4 Q5 56 5.2 52 L6 45.2 Q8 40.5 14 39.2 Q22 35.5 30 31.2 Q41 26 52 23.2 Q59 21.2 66 21 L82 21 Q85 21.2 87 22.6 L98 34 Q118 35.2 134 38 Q143 39.5 148 42 Q153 45 154 49.2 L156 54 L154 57.4 Z",
    fenster: ["M46.5 34 Q52 28 59.5 25.4 L63.6 25.2 L63.2 34.2 Z", "M66 25.2 L83.4 24.6 Q85.6 24.8 87 26.4 L93.2 34 L66 34.2 Z", "M88.4 24 L96.6 33.6 L94.2 33.8 Z"],
    glanz: "M74 25 L79 24.9 L75 34 L70 34 Z",
    raeder: [41.2, 125.3], r: 10.4, cy: 53.6,
    licht: [147.5, 42.5], name: [86, 45], band: 40, front: 157, heck: 6,
    fluegel: "M8 33 Q9 31.6 12 31.8 L32.5 33.4 L31 35.6 L13 37.4 Q9 37 8 35 Z", pfosten: "M18 37 L18 37",
    muster: (a1, a2) => `<path d="M-10 56 H170 V60 H-10 Z" fill="${a2}"/>`
      // schwarzer Steinschlagschutz vor dem Hinterrad
      + `<path d="M55 44 Q58 50 58 57 L64 57 Q62 49 57.5 43.6 Z" fill="${a2}"/>`,
    kotfluegel: (lack, ink) => [41.2, 125.3].map(x => `<path d="M${x - 14} 55 Q${x - 13} 41 ${x} 40.6 Q${x + 13} 41 ${x + 14} 55" fill="none" stroke="${ink}" stroke-width="1.4"/>`).join(""),
    // schlanke schwarze Stoßfänger mit Blinkern
    davor: (lack, ink) => `<path d="M144 50 L157.5 49.5 L157.5 55 L146 55.5 Z" fill="${ink}"/><rect x="151.5" y="46" width="5" height="2.4" rx=".8" fill="#ff922b"/>`
      + `<path d="M3.8 49.5 L13 49.5 L13 55 L4 55 Z" fill="${ink}"/><rect x="5" y="45.4" width="7" height="2.6" rx=".8" fill="#ff922b"/>`,
  };


  // Käfer (IjonT): frei gezeichnet ohne Vorlage, eigene Gestaltung ohne Filmlackierung.
  // Kuppeldach, abfallende Motorhaube mit Lüftungsschlitzen, tropfenförmige Kotflügel mit Scheinwerfer, Trittbrett
  const KAEFER = {
    // Nach Seitenfoto nachgezogen (1:1 gemessen): hohe runde Kuppel, rund abfallendes Heck, kurze gewölbte Haube,
    // große hohe Kotflügel, kleine Seitenfenster mit runder hinterer Ecke, Trittbrett
    body: "M21 53.5L20.5 45Q21 38 24.5 32.5C28.76 24 34.88 15 45 11Q58 7 73 7.2Q88 7.5 97 11L106.05 22.8Q121 25.5 132 31Q138 34 140 38L142 53.5Z",
    fenster: ["M66.2 12.6Q67.6 12.6 67.6 14L67.6 27L46 27Q42 27 43.6 23.6Q47.5 16.5 55 13.6Q58.5 12.6 62 12.6Z", "M70.3 26.5L70.3 12.8L91 12.8Q94 12.9 96 14.5L103.8 26.5Z"],
    glanz: "M82 13L87 13L80 26.2L75 26.2Z",
    raeder: [36.79, 127.9], r: 11.2, cy: 52.8, weisswand: true,
    licht: [143.5, 38.4], name: [88, 44], band: 30, front: 151, heck: 16,
    muster: (a1, a2) => `<path d="M-6 28.6H166V30.4H-6Z" fill="#c92a2a"/><path d="M-6 31.6H166V33.4H-6Z" fill="#1c4f9c"/>`
      + `<path d="M69.2 12.6V54" stroke="#111" stroke-width=".7" opacity=".45"/><path d="M71 36.5h6" stroke="#adb5bd" stroke-width="1.6" stroke-linecap="round"/>`
      + `<path d="M25 27.5l3 -3M26 29.6l3 -3M27 31.7l3 -3" stroke="#111" stroke-width=".9" opacity=".5"/>`
      + [36.79, 127.9].map(x => `<circle cx="${x}" cy="52.8" r="12.5" fill="#1a1a1a"/>`).join(""),
    kotfluegel: () => "",
    // große Kotflügel (hinten mit Rücklicht, vorn mit Scheinwerfer), Trittbrett, Chromstoßstangen
    davor: (lack, ink) => `<path d="M20 55Q19.5 45 22 40Q25.5 33.5 31.06 32.4Q38.71 30.8 46 34Q53 38 54.8 55Z" fill="${lack}" stroke="${ink}" stroke-width="1.5"/>`
      + `<path d="M107.17 55Q107.39 43 110.48 38.5Q114 32.6 122 32Q133 31.4 140 35.5Q145 39 145.8 45L146 52L143 55Z" fill="${lack}" stroke="${ink}" stroke-width="1.5"/>`
      + `<ellipse cx="143.6" cy="39.2" rx="2.4" ry="3.2" fill="#ffe066" stroke="${ink}" stroke-width="1"/>`
      + `<path d="M21.4 40.5Q22.4 37.6 25.2 36.6L26 41Q23.5 41.8 21.4 40.5Z" fill="#e8590c" stroke="${ink}" stroke-width=".6"/>`
      + `<path d="M54.8 54.4H107.17" stroke="${ink}" stroke-width="2.6" stroke-linecap="round"/><path d="M56 53H106.26" stroke="#dee2e6" stroke-width=".8"/>`
      + `<path d="M14.5 47.5H22.5M144 46.5H152" stroke="#dee2e6" stroke-width="3" stroke-linecap="round"/><path d="M14.5 47.5H22.5M144 46.5H152" stroke="${ink}" stroke-width=".6" opacity=".5"/>`,
  };





  const VESPA = {
    // Motorroller mit Fahrer: runde Motorhaube hinten, hohe Sitzbank, tiefes Trittbrett,
    // geschwungenes Beinschild bis zum Lenkkopf, eigener Kotflügel über dem Vorderrad
    body: "M12 50 Q9.5 40 17 32.5 Q25 25 36 24 L70 24 Q75 24.5 74 29.5 Q67 35.5 67 41.5 Q67.5 46.5 74 46.5 L100 46.5 Q105.5 46 105.5 40 Q105 28 109 16 Q112 7 111.5 1.5 L117.5 1.5 Q119.5 11 119 21 Q118.5 33 123 40.5 L119 44.5 Q114 50.5 106 51 L62 51 Q60 51 59.5 53.5 Q42 51.5 22 53.5 Q13 53.5 12 50 Z",
    fenster: [],
    glanz: "M20 31 Q27 26.5 38 26 L36.5 28.6 Q28 29 22.5 33 Z",
    raeder: [42, 130], r: 9.5, cy: 54.5, skala: 0.8, // kleiner als die Autos
    licht: [123.6, -1.6], name: [47, 38.5], nummer: [128, 33], band: 30, front: 130, heck: 12,
    muster: (a1, a2) => `<path d="M12 44 Q36 40 66 43.5" fill="none" stroke="${a2}" stroke-width="1.3"/><path d="M107.5 42 Q107 28 111 16 Q113.5 8 113.5 3" fill="none" stroke="${a2}" stroke-width="1.2"/>`
      + `<path d="M19 40.5 h9 M18.6 42.6 h9" stroke="#111" stroke-width=".9" opacity=".45"/>`,
    // Sitzbank, Trittbrettgummi, Rücklicht, Lenkkopf und Fahrer
    davor: (lack, ink) => `<path d="M23 24.5 Q23 17 31 17 L68 17 Q76 17 76 22 L75 24.5 Z" fill="#212529" stroke="${ink}" stroke-width="1.2"/><path d="M30 19 H66" stroke="#495057" stroke-width="1.2" stroke-linecap="round"/>`
      + `<rect x="74" y="45.2" width="30" height="2.2" fill="#343a40"/><rect x="8.6" y="33.5" width="4" height="4.5" rx="1" fill="#e03131" stroke="${ink}" stroke-width=".6"/>`
      + `<path d="M114.5 1.5 L114 -3" stroke="${ink}" stroke-width="3"/><path d="M99 -3.5 L107 -1.5" stroke="${ink}" stroke-width="2.6" stroke-linecap="round"/>`
      + `<path d="M106.5 -1 Q108.5 -5.5 114 -5.5 L121 -5.5 Q125 -5.5 125 -1 L124.5 2.5 L108 2.8 Z" fill="${lack}" stroke="${ink}" stroke-width="1.2"/>`
      // Fahrer: rote Jacke, graue Hose, Stiefel, Jethelm mit Visier
      + `<path d="M52.5 17.5 Q49.5 5 56 -3.5 Q60 -8.5 66.5 -8.5 Q73 -8 74.5 -2 Q76 8 70.5 17.5 Z" fill="#c92a2a" stroke="${ink}" stroke-width="1.2"/><path d="M63 -7 Q60 4 62 16" fill="none" stroke="#f1f3f5" stroke-width="1.4"/>`
      + `<path d="M54 18.5 Q53.5 10 62 9.5 L86 9 Q92.5 9.5 92.5 15 Q92 19.5 86 19.5 L58 20 Z" fill="#495057" stroke="${ink}" stroke-width="1.2"/>`
      + `<path d="M85 13.5 L91.8 11.5 L99.5 40.5 L93.2 42.2 Z" fill="#495057" stroke="${ink}" stroke-width="1.2" stroke-linejoin="round"/>`
      + `<path d="M92 39.5 L100 38.6 Q105.5 40 105.5 45 L92.4 45 Z" fill="#212529" stroke="${ink}" stroke-width="1"/>`
      + `<path d="M69 -3 L81 3.5 L98.5 -3" fill="none" stroke="${ink}" stroke-width="6.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M69 -3 L81 3.5 L98.5 -3" fill="none" stroke="#c92a2a" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/>`
      + `<circle cx="99.6" cy="-3.6" r="2.6" fill="#212529"/>`
      + `<path d="M64 -9 L65 -11.5 L69 -11.5 L69.5 -8.5 Z" fill="#e9c4a0" stroke="${ink}" stroke-width=".8"/>`
      + `<path d="M58.6 -13.5 Q58 -24.5 67.5 -25 Q76.5 -24.5 76.5 -15 L76.2 -11.5 Q71 -9.8 64.5 -10.5 Q59.2 -11 58.6 -13.5 Z" fill="#fff" stroke="${ink}" stroke-width="1.2"/>`
      + `<path d="M60 -16.5 Q61 -23.2 67.5 -23.6 Q71 -23.6 73.5 -22" fill="none" stroke="#c92a2a" stroke-width="2.2"/>`
      + `<path d="M69.5 -19.2 Q74.8 -19.5 76.4 -15.5 L76.2 -12.4 L69.5 -12.8 Z" fill="#1b2a38"/><path d="M71 -18.2 L73.5 -18" stroke="#fff" stroke-width=".8" opacity=".6"/>`,
    // Haube reicht über das Hinterrad, Federbein und Kotflügel vorn
    kotfluegel: (lack, ink) => `<path d="M24 43.6 L60.5 43.6 L59.5 53.5 Q42 51.5 24 53.3 Z" fill="${lack}"/><path d="M22 53.5 Q42 51.5 59.5 53.5 L61 50.6" fill="none" stroke="${ink}" stroke-width="1.7" stroke-linejoin="round"/>`
      + `<path d="M121 43 L130 54.5" stroke="${ink}" stroke-width="3" stroke-linecap="round"/><path d="M123 45.5 l3 -2 M124.5 47.5 l3 -2 M126 49.5 l3 -2" stroke="#868e96" stroke-width="1"/>`
      + `<path d="M118.5 50 Q120 39.5 131 39 Q142 39.5 146 47 L142.5 48 Q139 43.5 131 43.5 Q123.5 43.5 121.5 50 Z" fill="${lack}" stroke="${ink}" stroke-width="1.2"/>`,
  };


  const ENTE = {
    // Citroën-2CV-Stil nach Silhouette: lang abfallendes Heck, flaches Dach, steile Scheibe,
    // lange flache Haube, kleine Räder weit außen, freistehender Kotflügel vorn
    body: "M7 51 L6.5 47 L9.5 37 Q22 17 40 6 Q46 3 58 2.8 Q76 3 87 4.6 Q91 5.4 93 8.5 L104.7 23.2 Q128 25.5 142 28.8 Q150 31.5 152 37 L153 46 L152 51 Z",
    fenster: ["M29.5 24 Q35 13 46 9.6 L45 24 Z", "M48.5 24 L48.5 11 Q48.6 8.6 51 8.4 L68 8.2 Q70 8.3 70 10.5 L70 24 Z", "M73.5 24 L73.5 10.5 Q73.6 8.4 76 8.5 L88 9 Q90.5 9.3 92 11.5 L101 24 Z"],
    glanz: "M58 8.6 L63 8.6 L56 23.6 L51 23.6 Z",
    raeder: [33.5, 128], r: 11.2, cy: 52.8, weisswand: true,
    licht: [146, 30.5], name: [72, 37.5], band: 30, front: 157, heck: 6,
    // Zweifarbig: dunkles Dach, Heck und Schweller, geschwungene Trennlinie mit weißer Zierlinie
    muster: (a1, a2) => `<path d="M-10 -10 H170 V6.5 H49 Q46 24 44.5 34 Q60 45.5 100 44.8 Q120 44.5 170 46 V70 H-10 Z" fill="${a2}"/>`
      + `<path d="M49 6.5 Q46 24 44.5 34 Q60 45.5 100 44.8 Q120 44.5 157 46" fill="none" stroke="#f1f3f5" stroke-width=".9"/>`
      + `<path d="M71.8 8 V49 M47 8 V27" stroke="#111" stroke-width=".7" opacity=".5"/><path d="M63 27.5 h4 M90 27.5 h4" stroke="#dee2e6" stroke-width="1.4" stroke-linecap="round"/>`,
    // Vorderer Kotflügel mit Scheinwerfer, Kühlergrill, dünne Stoßstangen
    davor: (lack, ink) => `<path d="M111 54 Q111 40 119 35 Q128 31 140 32.3 Q150 34.5 153.2 44 L154 54 Z" fill="#1d1f22" stroke="${ink}" stroke-width="1.3"/>`
      + `<path d="M150.5 38 V47 M152.5 39 V47" stroke="#adb5bd" stroke-width=".9"/>`
      + `<path d="M2.5 45 H10" stroke="#dee2e6" stroke-width="2.6" stroke-linecap="round"/><path d="M2.5 45 H10" stroke="${ink}" stroke-width=".5" opacity=".5"/><rect x="6.4" y="39" width="2.4" height="3.6" rx=".6" fill="#e03131"/>`,
    // Hinterrad oben vom Radlauf verdeckt
    kotfluegel: (lack, ink) => `<path d="M23.5 47.8 A11.2 11.2 0 0 1 43.5 47.8 Q33.5 41.2 23.5 47.8 Z" fill="#1d1f22"/><path d="M21 47.5 Q33.5 41.5 46 47.5" fill="none" stroke="${ink}" stroke-width="1.4"/>`,
  };


  const ISETTA = {
    // BMW-Isetta-Stil im echten Größenverhältnis (2,3 m statt rund 4 m): Fronttür als runde Nase,
    // hohes Dach, kleine Räder, kurzes Heck. Nach Seitenfoto nachgezogen (gespiegelt).
    body: "M38.5 57 L37.4 47 Q37.5 40 42.8 35.8 Q46.5 32.5 48.3 29.6 Q50 25 52.2 21.8 Q55 15 61 14 L88 13.2 Q93 13.2 96 14.2 Q104 17.5 109.3 27 Q114.5 31 116.6 37.4 Q121.5 40 122.2 45 Q122.6 52 119 57 Z",
    fenster: ["M100.7 29.8 L89.8 17.6 L60.5 17.9 Q57.6 18.1 57.3 21 L57 30 Z", "M55 20.4 Q52.6 24.5 51.2 30 L54.6 30 Z", "M109 27.5 Q104 20.5 97.6 16.6 L96.6 18.2 Q100.8 22 103.6 29.6 Z"],
    glanz: "M81 18 L86 18 L80 29.6 L75 29.6 Z",
    raeder: [49.9, 107.8], r: 8.2, cy: 55.8, schatten: [80, 47],
    licht: [104, 34], name: [79, 51], nummer: [115, 46], band: 36, front: 124, heck: 38,
    // unten schwarz, oben rot (Freiburger Farben), Chromleiste auf der Gürtellinie
    muster: (a1, a2) => `<path d="M-10 40.2 Q60 39.4 106 38.6 Q110 38.6 111.2 41 Q112.4 46 113.2 50.5 L170 50.5 V70 H-10 Z" fill="${a1}"/>`
      + `<path d="M36 40.2 Q60 39.4 106 38.6" fill="none" stroke="#dee2e6" stroke-width="1"/>`
      + `<path d="M71.2 17.8 V30" stroke="#dee2e6" stroke-width="1"/><path d="M109.3 27 Q112.6 40 113 56" fill="none" stroke="#111" stroke-width=".8" opacity=".55"/>`
      + [49.9, 107.8].map(x => `<circle cx="${x}" cy="55.8" r="9.8" fill="#0b0b0c"/>`).join(""),
    // Hinterrad oben leicht vom Kotflügel verdeckt (vorn frei im Radlauf)
    kotfluegel: (lack, ink, m) => `<path d="M42.3 49.6 A9.8 9.8 0 0 1 57.5 49.4 Q50 47.4 42.3 49.6 Z" fill="${m ? m.a1 : lack}"/><path d="M42.3 49.6 A9.8 9.8 0 0 1 57.5 49.4 Q50 47.4 42.3 49.6 Z" fill="#000" opacity=".085"/><path d="M42.3 49.6 Q50 47.4 57.5 49.4" fill="none" stroke="${ink}" stroke-width="1"/>`,
    // Faltdach, Rücklicht, hintere Stoßstange
    davor: (lack, ink) => `<path d="M64 13.9 L85 13.4" stroke="#212529" stroke-width="2.2" stroke-linecap="round"/>`
      + `<ellipse cx="39.6" cy="38.5" rx="1.6" ry="2.2" fill="#e03131" stroke="${ink}" stroke-width=".6"/>`
      + `<path d="M33.5 52.5 H41" stroke="#dee2e6" stroke-width="2.6" stroke-linecap="round"/><path d="M33.5 52.5 H41" stroke="${ink}" stroke-width=".5" opacity=".5"/>`,
  };

  // Fazer: sein bisheriges Coupé mit eigenen Ergänzungen (nach seiner Skizze): Startnummer 70 mit Doppelpfeilen,
  // Dachgriff, Antenne, vier Lufthutzen auf der Haube. Kotflügelverbreiterung und Schmutzfänger hatte es schon.
  const FAZER = { ...FORMEN.coupe, nummer: [118, 35],
    muster: (a1, a2) => `<rect x="-10" y="41" width="180" height="30" fill="#f1f3f5"/><rect x="-10" y="39" width="180" height="2.5" fill="#ffd43b"/>`
      + `<text x="80" y="54.2" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-style="italic" font-weight="700" font-size="13" fill="#111">70</text>`
      + [[58, 1], [62.5, 1], [97.5, -1], [102, -1]].map(([x, r]) => `<path d="M${x + 2 * r} 45.5 L${x - 2 * r} 48.8 L${x + 2 * r} 52" fill="none" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/>`).join(""),
    dahinter: () => `<path d="M60 11 L51.5 3.5" stroke="#111" stroke-width="1.6" stroke-linecap="round"/>`,
    davor: (lack, ink) => `<path d="M78.6 10 V6.6 Q78.6 5.4 80 5.4 H85 L86.2 3.6 L87.4 5.4 H92.6 Q94 5.4 94 6.6 V10" fill="none" stroke="${ink}" stroke-width="2"/>`
      + [131.3, 135.6, 139.9, 144.2].map(x => { const y = 26 + (x + 1.5 - 122) * 4 / 26; return `<rect x="${x}" y="${(y - 3.4).toFixed(1)}" width="3" height="3.6" fill="${ink}"/>`; }).join(""),
  };

  const QUATTRO_S1 = {
    // Audi-Sport-quattro-S1-Stil nach Seitenfoto (gespiegelt): kurzes kantiges Heck mit großem Flügel, steile Scheibe,
    // lange flache Front mit Zusatzscheinwerfern, Antenne. Lackierung weiß/gelb mit orangen Linien, ohne Sponsoren und Logos.
    body: "M5.5 56 L5 31 L6 29.6 L17.6 28.6 L43.9 13.1 L81.6 13.6 Q84 13.8 86 15.5 L101 28.6 L125 31.2 L143 32.4 Q148.5 33 149.5 36 L154 43 L154.5 56 Z",
    fenster: ["M57 30.3 L57 16.7 L81 16.7 Q83 16.8 84.5 18.5 L96 30.3 Z", "M55 16.7 L44.8 16.7 L32.2 29.7 L55 29.7 Z"],
    glanz: "M70 17 L75 17 L68 30 L63 30 Z",
    raeder: [35.9, 118.2], r: 11.4, cy: 52.6,
    fluegel: "M-2 13.6 L23.5 15.2 L24.5 19.5 L1 19.2 Q-2 18.5 -2 16 Z", pfosten: "M10 28.8 L12 19 M19 28.6 L20 19.2",
    licht: [147.6, 38.2], name: [72, 46.2], nummer: [110, 41], band: 36, front: 154, heck: 5,
    muster: (a1, a2) => `<rect x="-10" y="30.3" width="180" height="5.6" fill="${a1}"/><rect x="-10" y="50.6" width="180" height="8" fill="${a1}"/>`
      + `<path d="M-10 36.6 H170 M-10 49.8 H170" stroke="#e8590c" stroke-width=".7"/>`
      + `<path d="M44.5 12.5 L41 12.5 L33.5 20.5 L37 20.5 Z" fill="#e03131"/><path d="M40.4 12.5 L36.9 12.5 L29.4 20.5 L32.9 20.5 Z" fill="#868e96"/>`
      + `<path d="M103 36.2 Q128 40 152.5 54" fill="none" stroke="#212529" stroke-width="2.6"/>`
      + `<rect x="46.4" y="34.5" width="4.4" height="17" rx="1" fill="#212529"/>`,
    dahinter: () => `<path d="M55.3 13 L44.4 1.6" stroke="#adb5bd" stroke-width="1" stroke-linecap="round"/>`,
    // Zusatzscheinwerfer vorn
    davor: (lack, ink) => `<ellipse cx="155.6" cy="36.4" rx="2.4" ry="3.2" fill="#212529" stroke="${ink}" stroke-width=".8"/><ellipse cx="155.6" cy="43.4" rx="2.4" ry="3.2" fill="#212529" stroke="${ink}" stroke-width=".8"/>`,
  };

  const GOLF1 = {
    // VW-Golf-1-Stil (Dreitürer) nach Seitenzeichnung (gespiegelt): kantige Keilform, steile Heckklappe,
    // schwarze Stoßstangen, Zierleiste, Blinker vorn. Etwas kürzer als die großen Rallyeautos wie im Original.
    body: "M149.8 53.3 L151.3 42.7 L151.8 35.8 Q151.6 34.4 148.1 33.8 Q129.7 30.6 115.3 29 L109 28.7 L96.7 13.7 Q95.8 12.8 87.7 11.9 Q60.7 11.1 38.8 13.3 Q37.5 13.5 36.8 14.7 L18.7 29.8 Q17.5 31 17.5 33 L17.5 43.9 L18.7 46.2 L23.9 53.6 Z",
    fenster: ["M105.8 29.5 L95.4 16 Q94 14.9 91.8 14.8 L68.2 14.5 Q66.7 14.8 66.9 16.3 L68.5 28.9 Q69 30.1 70.1 30.1 L104.9 30.1 Q106.1 30.1 105.8 29.5 Z",
      "M65.1 16.3 Q64.8 14.7 63.2 14.7 L46.3 15.1 Q45.2 15.4 44.4 16.3 L36.8 25.5 Q36 26.9 37.1 28 L39.8 29.8 L65.3 29.8 Q66.2 29.8 66 28.9 Z",
      "M115.6 29 L97.3 14 L96.2 13.6 L109 28.7 Z"],
    glanz: "M84.8 14.9 L79.1 14.9 L88.3 29.8 L94 29.8 Z",
    raeder: [38.3, 126.8], r: 10.7, cy: 53.3, schatten: [85, 72],
    licht: [146, 38], name: [76, 45.5], nummer: [110, 41.5], band: 36, front: 155, heck: 15,
    // Radhäuser dunkel, Zierleiste, Türfugen, Griff, Tankdeckel
    muster: () => [38.3, 126.8].map(x => `<circle cx="${x}" cy="53.3" r="12.6" fill="#1d1f22"/>`).join("")
      + `<path d="M151 35.6 L19.3 35.2" stroke="#111" stroke-width="1"/><path d="M151 36.5 L19.3 36.1" stroke="#adb5bd" stroke-width=".7"/>`
      + `<path d="M109.2 29.5 L108.8 52.8 M66.5 15.1 L66.9 51 M93.5 15.1 L95.4 29.8" fill="none" stroke="#111" stroke-width=".6" opacity=".7"/>`
      + `<path d="M75.6 32.6 L69.2 32.6" stroke="#adb5bd" stroke-width="1.3" stroke-linecap="round"/><circle cx="32.3" cy="33.1" r="1.5" fill="none" stroke="#111" stroke-width=".5"/>`,
    // Stoßstangen, Blinker, Rücklicht, Schweller, Auspuff
    davor: (lack, ink) => `<path d="M155 44.1 L138.9 44.1 L139.1 46.4 L155 46.4 Z" fill="#1d1f22"/><path d="M154.8 46.4 L139.1 46.4 L140.1 48.7 L152.9 48.7 Z" fill="#adb5bd" stroke="${ink}" stroke-width=".4"/>`
      + `<path d="M26 44.1 L14.7 44.1 L14.5 46.4 L26 46.4 Z" fill="#1d1f22"/><path d="M26 46.4 L14.5 46.4 L15.3 48.7 L25 48.7 Z" fill="#adb5bd" stroke="${ink}" stroke-width=".4"/>`
      + `<rect x="143.2" y="37.9" width="4.3" height="2.2" fill="#ff6b00" stroke="${ink}" stroke-width=".3"/><rect x="22.4" y="36.9" width="4.4" height="2.1" fill="#ff6b00" stroke="${ink}" stroke-width=".3"/>`
      + `<rect x="17.2" y="35.8" width="2" height="4.9" fill="#e03131"/><rect x="151" y="36.6" width="1.2" height="3.2" fill="#ffe066"/>`
      + `<rect x="52.4" y="53.1" width="61.2" height="1.5" fill="#111"/><rect x="18.5" y="52" width="6" height="1.4" rx=".6" fill="#868e96"/>`,
    kotfluegel: (lack, ink) => [38.3, 126.8].map(x => `<path d="M${x - 12.6} 53.4 A12.6 12.6 0 0 1 ${x + 12.6} 53.4" fill="none" stroke="${ink}" stroke-width="1.1"/>`).join(""),
  };

  const LEICHENWAGEN = {
    // Alter Mercedes-Leichenwagen (Heckflossen-Basis) nach Seitenfoto (gespiegelt): lang, hoher Kastenaufbau,
    // steile Scheibe, kurze Haube, kleine Räder, viel Chrom, pinke Vorhänge im großen Seitenfenster
    body: "M143.9 54.4 L147.1 50.9 L148.0 40.6 Q147.5 36.8 142.4 35.8 L108.8 33.9 L96.0 19.3 Q94.2 17.3 89.9 16.7 L22.3 16.1 Q19.4 16.4 18.4 19 L14.3 35.8 L13.4 49.7 L14.3 54.4 Z",
    fenster: ["M98.3 35.1 L97.6 28.1 Q96.3 25.9 93.4 25.9 L79.9 25.9 L79.9 35.1 Z", "M107.7 33.6 L96.4 20.8 L94.8 20.5 L99.8 33.6 Z",
      "M74.5 35.4 L74.5 23.1 Q74.3 21.8 73.4 21.8 L21.3 21.5 Q19.5 21.8 19.1 23.4 L17.2 34.5 Q17.0 35.4 18.4 35.4 Z"],
    glanz: "M87.0 26.3 L84.0 26.3 L89.9 34.8 L92.8 34.8 Z",
    raeder: [47.1, 128.9], r: 9.3, cy: 54.6, schatten: [81, 70], skala: 1.254, skalaMitte: 104,
    licht: [150, 40], name: [80, 51.2], nummer: [114, 43], band: 40, front: 155, heck: 11,
    // Radhäuser, Chromleiste, Türfugen, Griffe
    muster: () => [47.1, 128.9].map(x => `<circle cx="${x}" cy="54.6" r="10.9" fill="#050506"/>`).join("")
      + `<path d="M146.8 42.4 L13.7 42.4" stroke="#dee2e6" stroke-width="1"/>`
      + `<path d="M79.7 25.9 L79.7 54.1 M108.8 35.1 L108.1 54.1 M74.5 35.8 L74.5 54.1" fill="none" stroke="#495057" stroke-width=".6"/>`
      + `<path d="M86.2 39.2 L82.6 39.2 M57.3 39 L53.7 39" stroke="#dee2e6" stroke-width="1.1" stroke-linecap="round"/>`,
    // Vorhänge, Chromrahmen, Stoßstangen, Scheinwerfer, Rücklicht, Schwellerleiste
    davor: (lack, ink) => `<path d="M74.0 35 L74.0 23.9 Q73.9 22.8 73.1 22.8 L21.8 22.5 Q20.4 22.8 20.1 24 L18.2 34.3 Q18.1 35 19.2 35 Z" fill="#e64980"/>`
      + Array.from({ length: 13 }, (_, i) => `<path d="M${(22.5 + i * 4.08).toFixed(1)} 23 V34.8" stroke="#a61e4d" stroke-width=".8"/>`).join("")
      + `<path d="M20.5 23.6 H73.9" stroke="#c2255c" stroke-width="1.2"/>`
      + `<path d="M74.5 35.4 L74.5 23.1 Q74.3 21.8 73.4 21.8 L21.3 21.5 Q19.5 21.8 19.1 23.4 L17.2 34.5 Q17.0 35.4 18.4 35.4 ZM98.3 35.1 L97.6 28.1 Q96.3 25.9 93.4 25.9 L79.9 25.9 L79.9 35.1 Z" fill="none" stroke="#ced4da" stroke-width=".9"/>`
      + `<path d="M149.4 50.4 L140.7 50.4 L140.7 52.6 L148.3 54.7 Q149.4 53.8 149.4 51.9 ZM23.8 50.9 L11.1 50.9 Q10.5 52.6 11.4 54.7 L23.8 54.7 Z" fill="#dee2e6" stroke="${ink}" stroke-width=".6"/>`
      + `<ellipse cx="147" cy="40.6" rx="1.6" ry="2.8" fill="#fff3bf" stroke="#ced4da" stroke-width=".9"/><path d="M148.2 45 V49.5" stroke="#dee2e6" stroke-width="1.4"/>`
      + `<rect x="13.3" y="44.6" width="2" height="5" fill="#e03131"/><path d="M57.3 54.2 L119.1 54.2" stroke="#dee2e6" stroke-width="1.2"/>`,
    kotfluegel: () => "",
  };

  const IDBUZZ = {
    // VW-ID.-Buzz-Stil nach Zeichnung: hoher Van mit kurzer runder Front, großen Fenstern, drei Schlitzen an der hinteren Säule,
    // dunklere untere Flanke, gelbe Linie am Schweller, schwarze Radläufe. Ohne Film-Emblem.
    body: "M7.6 54.4 L6.3 29.3 Q7.2 13.3 14.6 4.9 Q17.8 3 24.9 2.7 L105.2 2.4 Q112.2 2.7 118 5.6 L136.3 19.7 Q144.3 22.9 148.8 29.3 Q153 34.5 153 40.9 L153.3 54.4 Z",
    fenster: ["M26.8 6.2 L46.4 6.2 L46.4 21.3 L28.8 21.3 Q25.2 21.3 25.5 18.1 Z", "M48.7 6.2 L78.8 5.6 L78.5 21.3 L48.7 21.3 Z",
      "M82 5.6 L104.5 5.6 Q107.7 5.9 109.6 8.5 L118.6 21.3 L81.7 21.3 Z", "M111 6 L116.7 5.9 L134.7 20 L127.6 21.6 L121 21.6 Z"],
    glanz: "M53.8 6.9 L57.6 6.9 L51.2 20.3 L47.4 20.3 Z",
    raeder: [32.9, 128.6], r: 12.6, cy: 51.6, schatten: [80, 76], oben: -12,
    licht: [145.9, 30], name: [81, 38.5], nummer: [110, 32], band: 40, front: 155, heck: 6,
    muster: (a1, a2) => `<rect x="-10" y="43.8" width="180" height="30" fill="${a1}"/><rect x="-10" y="50.8" width="180" height="1.8" fill="#fcc419"/>`
      + [32.9, 128.6].map(x => `<circle cx="${x}" cy="51.6" r="15.4" fill="#17181b"/>`).join("")
      + `<path d="M47.7 6.2 L47.7 54.4 M80.1 5.6 L80.1 54.4 M119 22.3 L119.6 54.4" fill="none" stroke="#111" stroke-width=".6" opacity=".6"/>`
      + `<path d="M19.8 8.8 L26.2 8.1 M18.8 13 L25.9 12.3 M18.2 17.1 L25.5 16.5" stroke="#17181b" stroke-width="1.6" stroke-linecap="round"/>`,
    // Rücklicht, runder Scheinwerfer, Grill, Tagfahrlicht, Stoßfänger hinten
    davor: (lack, ink) => `<path d="M8.2 24.8 L21.7 24.8 L21.1 28.7 L8.9 28.7 Z" fill="#e03131" stroke="${ink}" stroke-width=".6"/>`
      + `<circle cx="145.9" cy="30" r="2.6" fill="#ffe066" stroke="${ink}" stroke-width=".8"/>`
      + `<path d="M148.8 41.5 L152.7 41.5 L152.7 50.5 L149.5 50.5 Z" fill="#17181b"/>`
      + `<rect x="144.3" y="53.8" width="11" height="1.9" rx=".9" fill="#f8f9fa" stroke="${ink}" stroke-width=".5"/><rect x="4.4" y="50.5" width="7" height="2.6" rx=".8" fill="#f8f9fa" stroke="${ink}" stroke-width=".5"/>`,
    kotfluegel: () => "",
  };

  const DB5 = {
    // Aston-Martin-DB5-Stil nach Seitenfoto (gespiegelt): lange Haube, Fließheck, Silbermetallic, Chromstoßstangen,
    // Luftschlitz mit Chromleiste hinter dem Vorderrad, Speichenfelgen
    body: "M152.6 55.7 L154.6 49.9 Q154.3 42.1 148.7 38.6 Q140.2 34.8 116.2 33.3 L101.8 32.6 L90.6 23 Q88.9 21 83.8 20.7 L58.4 20.4 Q50 21 44 23.8 Q30.2 30.2 23.2 33 Q10.5 34.4 9.1 36.8 L8.5 50.6 Q9.1 54.6 14.7 55.4 Z",
    fenster: ["M100.2 32.4 L90.3 23.4 L88.9 23 L92 32.4 Z", "M90.6 33.3 L86.9 24.9 Q85.8 23.7 83.1 23.7 L61.7 23.7 L62.5 33.3 Z", "M60.2 33.3 L59.7 24.1 Q51.1 24.1 44.3 27.5 L39.5 32 Q39 33.3 40.4 33.3 Z"],
    glanz: "M78.2 24.1 L75.1 24.1 L79 32.8 L82.1 32.8 Z",
    raeder: [46.9, 130], r: 11.4, cy: 52.6, schatten: [82, 74],
    licht: [152, 44], name: [78, 47.5], nummer: [110, 48.3], band: 40, front: 155, heck: 8,
    muster: () => [46.9, 130].map(x => `<circle cx="${x}" cy="52.6" r="13.2" fill="#1d1f22"/>`).join("")
      + `<path d="M100.7 33.7 L100.7 53.4 L60.5 52.9 L60.5 33.7" fill="none" stroke="#111" stroke-width=".6" opacity=".6"/>`
      + `<path d="M114.8 40 L104.9 40 Q104.1 41 104.9 42.1 L114.8 42.1 Q115.7 41 114.8 40 Z" fill="#1d1f22"/><path d="M116 41 L101.6 41" stroke="#f1f3f5" stroke-width=".6"/>`
      + `<path d="M67.4 36.6 L62.4 36.6" stroke="#f1f3f5" stroke-width="1.1" stroke-linecap="round"/>`,
    // Chromstoßstangen, Rücklicht, Scheinwerfer, Schwellerleiste, Seitenspiegel
    davor: (lack, ink) => `<path d="M155 50.6 L144.7 51.2 Q144.1 52.7 145 54.3 L154.3 54 Q155.4 52.3 155 50.6 Z M24.6 46.7 L6 46.4 Q4.8 48.1 6 50 L24.3 49.9 Q25.3 48.3 24.6 46.7 Z" fill="#e9ecef" stroke="${ink}" stroke-width=".6"/>`
      + `<path d="M9.6 35.4 L8.2 35.4 L8.2 42.1 L9.3 42.1 Z" fill="#e03131"/><path d="M8.2 39.5 L9.4 39.5 L9.3 42.1 L8.2 42.1 Z" fill="#ff922b"/>`
      + `<path d="M154.3 42.9 Q152.6 42.1 151.8 44.3 Q152.6 46.1 154.3 45.4 Z" fill="#fff3bf" stroke="${ink}" stroke-width=".5"/>`
      + `<path d="M117.6 55.6 L59.1 55.6" stroke="#dee2e6" stroke-width="1"/><path d="M117.4 33 L116.2 30.6 Q114.1 29.7 113.4 31.6 L115.1 33.4 Z" fill="#dee2e6" stroke="${ink}" stroke-width=".5"/>`,
    // Speichenfelgen über den Standardfelgen
    kotfluegel: (lack, ink) => [46.9, 130].map(x => `<circle cx="${x}" cy="52.6" r="6.8" fill="#dee2e6"/>`
      + Array.from({ length: 16 }, (_, i) => { const w = i * Math.PI / 8; return `<path d="M${x} 52.6 L${(x + 6.6 * Math.cos(w)).toFixed(1)} ${(52.6 + 6.6 * Math.sin(w)).toFixed(1)}" stroke="#868e96" stroke-width=".35"/>`; }).join("")
      + `<circle cx="${x}" cy="52.6" r="6.8" fill="none" stroke="#adb5bd" stroke-width=".8"/><circle cx="${x}" cy="52.6" r="1.8" fill="#f8f9fa" stroke="${ink}" stroke-width=".5"/>`).join(""),
  };

  const RTW = {
    // Rettungswagen mit Kofferaufbau (eigener Entwurf): weiß, leuchtrote Bänder, Blaulicht, ohne Rotes Kreuz
    body: "M8 54 L8 3 Q8 0 11 0 L106 0 Q109 0 109 3 L109 9 L127.5 9 Q131.5 9 133.5 12 L145 28.5 Q152.5 30.5 154.3 36 L155 54 Z",
    fenster: ["M113 13 L127.5 13 Q129.6 13 131 15 L139.5 28 L113 28 Z", "M132.6 12.4 L135.4 12.4 L146.4 28.6 L142.4 28.6 Z"],
    glanz: "M118 13.5 L121.5 13.5 L117.5 27.5 L114 27.5 Z",
    raeder: [30, 132], r: 10.5, cy: 53.5, schatten: [82, 76], oben: -12,
    licht: [150, 38], name: [58, 28.5], nummer: [117, 42.5], band: 36, front: 155, heck: 8,
    muster: (a1) => `<rect x="-10" y="33.5" width="180" height="6" fill="${a1}"/><rect x="-10" y="40.6" width="180" height="1.4" fill="${a1}"/>`
      + `<rect x="-10" y="2.6" width="119" height="3.2" fill="${a1}"/>`
      + [30, 132].map(x => `<circle cx="${x}" cy="53.5" r="12.6" fill="#1d1f22"/>`).join("")
      + `<path d="M109 9 V54 M112 30 V54 M74 7 V54 M98 7 V54" fill="none" stroke="#868e96" stroke-width=".6"/>`
      + `<rect x="79" y="9" width="14" height="10" rx="1.2" fill="#dee2e6" stroke="#868e96" stroke-width=".6"/>`
      + `<path d="M104 44 L108 44 M125 31.5 L129 31.5" stroke="#868e96" stroke-width="1.1" stroke-linecap="round"/>`,
    // Blaulichter, Scheinwerfer, Stoßfänger, Trittstufe
    davor: (lack, ink) => `<rect x="99" y="-3.4" width="9" height="3.6" rx="1.2" fill="#339af0" stroke="${ink}" stroke-width=".7"/>`
      + `<rect x="9" y="-3.4" width="6" height="3.6" rx="1.2" fill="#339af0" stroke="${ink}" stroke-width=".7"/>`
      + `<rect x="113" y="5.6" width="14" height="3.6" rx="1.2" fill="#339af0" stroke="${ink}" stroke-width=".7"/><rect x="115" y="6.3" width="4" height="1.4" rx=".6" fill="#d0ebff"/>`
      + `<rect x="149.5" y="37" width="5" height="3" rx="1" fill="#fff3bf" stroke="${ink}" stroke-width=".5"/><rect x="152" y="41.2" width="2.4" height="2" fill="#ff922b"/>`
      + `<rect x="145" y="48.5" width="11" height="5.5" rx="1.4" fill="#343a40"/><rect x="6" y="49" width="7" height="5" rx="1" fill="#343a40"/>`
      + `<rect x="8.5" y="8" width="2" height="6" fill="#e03131"/><rect x="62" y="54" width="14" height="1.6" fill="#495057"/>`,
    kotfluegel: () => "",
  };

  const WUNSCHAUTOS = {
    "5f48d3cb07fda652fc3fec14": { formName: "traktor", f: TRAKTOR, lack: "#2f8f3a", a1: "#1f5f28", a2: "#ffd43b", felge: "#ffd43b" }, // Heinzvomstein
    // moorhead: VW Bulli T1 hellblau/weiß mit Dachflügel. Bisheriger Wagen (zum Zurückwechseln diese Zeile löschen):
    // Variante 0 = "klassik", Lack #212529, Akzente #74c0fc/#1c7ed6, Muster "schraeg", Flügel #74c0fc
    "5f48cf954b9b885cbed9748a": { formName: "bulli", f: BULLI_FLUEGEL, lack: "#ffffff", a1: "#74c0fc", a2: "#ffffff", felge: "#f1f3f5", mitFluegel: true, fluegelFarbe: "#74c0fc", mitLicht: true },
    // ChrisDangerous: DeLorean-Stil. Bisheriger Wagen (zum Zurückwechseln diese Zeile löschen):
    // Variante 0 = "klassik", Lack lila #7048e8, Akzente hellblau #74c0fc/orange #ff922b, Muster "dach", Felgen #f2c14e, Heckflügel hellblau
    "5f48dbdc4b9b885cbedd84a7": { formName: "delorean", f: DELOREAN, lack: "#c9ced3", a1: "#8a929a", a2: "#1d1f22", felge: "#adb5bd" },
    // mik_muc: Porsche 911 Turbo (930). Bisheriger Wagen (zum Zurückwechseln diese Zeile löschen):
    // Variante 0 = "coupe", Lack grün #2f9e44, Akzente schwarz #212529/gelb #ffd43b, Muster "pfeile", Felgen #343a40, schwarzer Heckflügel
    "5f48d35b07fda652fc3fb6e9": { formName: "porsche930", f: PORSCHE930, lack: "#b9a46c", a1: "#cbb987", a2: "#1d1f22", felge: "#212529", mitFluegel: true, fluegelFarbe: "#1d1f22" },
    // Garnet: Vespa-Roller mit Fahrer. Bisheriger Wagen (zum Zurückwechseln diese Zeile löschen):
    // Variante 0 = "raid", Lack dunkelblau #1b2a4a, Akzente orange #ff922b/hellgrau #f1f3f5, Muster "dach", Felgen #343a40
    "5f48cf0c07fda652fc3f2f67": { formName: "vespa", f: VESPA, lack: "#2f5fae", a1: "#2f5fae", a2: "#f1f3f5", felge: "#ced4da" },
    // Relax: Ente (2CV-Stil), bordeaux/schwarz. Bisheriger Wagen (zum Zurückwechseln diese Zeile löschen):
    // Variante 0 = "coupe", Lack gelb #fcc419, Akzente rot #e03131/lila #845ef7, Muster "pfeile", Felgen #f2c14e, Hutze, Zusatzscheinwerfer
    "5f48d99c4b9b885cbedcb471": { formName: "ente", f: ENTE, lack: "#8a1c2b", a1: "#8a1c2b", a2: "#1d1f22", felge: "#c92a2a" },
    // McGi87: VW Golf 1 in Giftgrün. Bisheriger Wagen (zum Zurückwechseln diese Zeile löschen):
    // Variante 0 = "coupe", Lack rot #e03131, Akzente orange #ff922b/hellgrau #f1f3f5, Muster "schraeg", Felgen #f2c14e, Heckflügel orange, Hutze, Zusatzscheinwerfer
    "5f575103a4c3633b4f13285c": { formName: "golf1", f: GOLF1, lack: "#a6d400", a1: "#a6d400", a2: "#1d1f22", felge: "#adb5bd", keinLicht: true },
    // j.ko: alter Mercedes-Leichenwagen (Heckflosse), schwarz mit Chrom und pinken Vorhängen. Bisheriger Wagen (zum Zurückwechseln diese Zeile löschen):
    // Variante 0 = "klassik", Lack dunkelblau #1b2a4a, Akzente gelb #ffd43b/orange #ff922b, Muster "streifen", Felgen #ff922b, Heckflügel schwarz (falls gezogen), Zusatzscheinwerfer
    "5f48d3724b9b885cbed9ed3c": { formName: "leichenwagen", f: LEICHENWAGEN, lack: "#17181b", a1: "#17181b", a2: "#dee2e6", felge: "#ced4da", keinLicht: true },
    // Der Lutz: VW ID. Buzz, silbergrau/grau mit gelben Felgen und gelber Linie (ohne Film-Emblem). Bisheriger Wagen (zum Zurückwechseln diese Zeile löschen):
    // Variante 0 = "hatchback", Lack blau #1971c2, Akzente gelb #ffd43b/hellblau #74c0fc, Muster "streifen", Felgen #f2c14e, Heckflügel schwarz, Hutze, Zusatzscheinwerfer
    "5f48ceff4b9b885cbed9367c": { formName: "idbuzz", f: IDBUZZ, lack: "#c3c7cc", a1: "#8a9098", a2: "#fcc419", nameGrund: "#c3c7cc", felge: "#fcc419", keinLicht: true },
    // Benni007: Aston-Martin-DB5-Stil in Silber (Wunsch von Markus). Bisheriger Wagen (zum Zurückwechseln diese Zeile löschen):
    // Variante 0 = "coupe", Lack petrol #0c8599, Akzente orange #ff922b/gelb #ffd43b, Muster "schraeg", Felgen #f2c14e, ohne Flügel, Hutze, Zusatzscheinwerfer
    "5f48cf104b9b885cbed93e0f": { formName: "db5", f: DB5, lack: "#bfc3c7", a1: "#bfc3c7", a2: "#1d1f22", felge: "#dee2e6", keinLicht: true },
    // NoLimitFan112: Rettungswagen (Wunsch von Markus, passend zur 112). Bisheriger Wagen (zum Zurückwechseln diese Zeile löschen):
    // Variante 0 = "klassik", Lack grün #2f9e44, Akzente hellgrau #f1f3f5/gelb #ffd43b, Muster "dach", Felgen #ff922b, ohne Flügel
    "5f49024e4b9b885cbedf5c1e": { formName: "rtw", f: RTW, lack: "#f8f9fa", a1: "#f03e3e", a2: "#f8f9fa", nameGrund: "#f8f9fa", felge: "#ced4da", keinLicht: true },
    "65db47f2219ff333ea1bf1cb": { formName: "bulli", f: BULLI, lack: "#fffdf7", a1: "#8a1220", a2: "#e9ecef", felge: "#f1f3f5" }, // Frau J
    // Fazer: eigenes Coupé mit 70, Dachgriff, Antenne, Hutzen. Bisheriger Wagen (zum Zurückwechseln diese Zeile löschen):
    // Variante 0 = "coupe", Lack orange #f76707, Akzente #f1f3f5/#ffd43b, Muster "zweifarbig", Felgen #ff922b, schwarzer Heckflügel
    "5f48d53f4b9b885cbedab02f": { formName: "fazer", f: FAZER, lack: "#f76707", a1: "#f1f3f5", nameGrund: "#f76707", a2: "#ffd43b", felge: "#ff922b", mitFluegel: true, fluegelFarbe: "#111", grundLicht: true },
    // SR66: Audi Sport quattro S1 (Rallye-Stil weiß/gelb, ohne Logos). Bisheriger Wagen (zum Zurückwechseln diese Zeile löschen):
    // Variante 0 = "coupe", Lack dunkelrot #8c1d18, Akzente orange #ff922b/lila #845ef7, Muster "zweifarbig", Felgen #ced4da, Hutze, Zusatzscheinwerfer
    "5f48da894b9b885cbedd31a2": { formName: "quattro_s1", f: QUATTRO_S1, lack: "#f8f9fa", a1: "#f4b400", a2: "#212529", nameGrund: "#f8f9fa", felge: "#f8f9fa", mitFluegel: true, fluegelFarbe: "#f8f9fa" },
    // Amitaener (neu seit 01.01.2027): ganz rote Isetta mit schwarzem Heckflügel. Vorher kein Auto in der Liste.
    "5f48d8ef4b9b885cbedc586f": { formName: "isetta", f: { ...ISETTA, fluegel: "M32 22 L52 21.2 L52.4 24.4 L33.8 25.2 Q31.6 25 32 23.6 Z", pfosten: "M41.5 33 L40 25 M48 29.5 L47 24.6" }, mitFluegel: true, fluegelFarbe: "#17181b", lack: "#d7262e", a1: "#d7262e", a2: "#d7262e", felge: "#d7262e" },
    // freigeschaltet am 01.01.2027 (vorher vorgemerkt):
    // McEbi: BMW Isetta rot/schwarz (Freiburger Farben), klein wie im Original. Bisheriger Wagen:
    // Variante 0 = "hatchback", Lack schwarz #212529, Akzente blau #1c7ed6/gelb #ffd43b, Muster "schraeg", Felgen #ced4da, schwarzer Heckflügel, Hutze
    "5f48dca04b9b885cbeddee66": { formName: "isetta", f: ISETTA, lack: "#d7262e", a1: "#17181b", a2: "#17181b", felge: "#d7262e" },
    // IjonT: VW Käfer, eigene Gestaltung. Bisheriger Wagen: Variante 0 = "klassik", Lack dunkelrot #8c1d18,
    // Akzente orange #ff922b/lila #845ef7, Muster "zweifarbig", Felgen #f2c14e, ohne Flügel
    "5f48d35c4b9b885cbed9e43d": { formName: "kaefer", f: KAEFER, lack: "#fbfbf8", a1: "#fbfbf8", a2: "#1f6f43", felge: "#e9ecef" },
    // Sutti: Mitsubishi Lancer Evo
    "5f48da9c4b9b885cbedd3b8d": { formName: "evo", f: EVO, lack: "#e01818", a1: "#17181b", a2: "#f8f9fa", felge: "#2b2d31", mitFluegel: true, fluegelFarbe: "#2b2d31" },
    // PizzaPasta: Fiat 500
    "5f48d3aa4b9b885cbeda0595": { formName: "fiat500", f: FIAT500, lack: "#f8f6f0", a1: "#c92a2a", a2: "#212529", felge: "#f1f3f5" },
    // Turniermannschaft: Ford Taunus 17 M Turnier
    "5f48dc994b9b885cbeddea22": { formName: "taunus", f: TAUNUS, lack: "#e8b75a", a1: "#e8b75a", a2: "#1f2a5a", felge: "#ced4da" },
    // hittmar_otzfeld: Lancia Stratos
    "5f48dca24b9b885cbeddef3c": { formName: "stratos", f: STRATOS, lack: "#fbfbf8", a1: "#0b6b3a", a2: "#d7262e", felge: "#f2c14e", mitFluegel: true, fluegelFarbe: "#fbfbf8" },
    // Brudi_Voeller: Renault Clio Rally3
    "627d59edb6c8d82028360933": { formName: "clio", f: CLIO, lack: "#33363b", a1: "#1c6fe0", a2: "#17181b", felge: "#17181b", mitFluegel: true, fluegelFarbe: "#111" },
  };
  // Vorgemerkte Wunschautos (erst aktiv ab Ruhmeshalle). Seit 01.01.2027 sind alle freigeschaltet, die Liste ist leer.
  const WUNSCHAUTOS_SPAETER = {
  };

  let zaehler = 0;

  /* Erzeugt den SVG-Inhalt (eine <g>) eines Autos.
     opt: { name, nummer, flamme, staub, klasse } */
  /* Merkmale eines Autos aus ID und Variante (0 = Grundauto) */
  function merkmale(id, variante = 0) {
    const wunsch = !variante && WUNSCHAUTOS[id];
    if (wunsch) return { muster: "wunsch", ...wunsch, schluessel: "wunsch|" + id };
    const r = rng(hash(String(id) + (variante ? ":" + variante : "")));
    const formName = wahl(r, FORM_NAMEN);
    const f = FORMEN[formName];
    const lack = wahl(r, LACK);
    const akzente = AKZENT.filter(c => Math.abs(hell(c) - hell(lack)) > 0.18);
    const a1 = wahl(r, akzente);
    const a2 = wahl(r, akzente.filter(c => c !== a1));
    const felge = wahl(r, FELGE);
    const muster = wahl(r, ["streifen", "schraeg", "zweifarbig", "pfeile", "dach"]);
    const mitFluegel = f.fluegel && r() < 0.8;
    const mitLicht = r() < 0.65;
    const mitHutze = f.hutze && r() < 0.6;
    const fluegelFarbe = wahl(r, ["#111", a1]);
    return { formName, f, lack, a1, a2, felge, muster, mitFluegel, mitLicht, mitHutze, fluegelFarbe,
      schluessel: [formName, lack, muster, a1].join("|") };
  }

  /* Vergibt jedem Spieler ein einmaliges Auto. wunsch: {id: Variante}.
     Reihenfolge nach ID, damit alle Browser dasselbe Ergebnis bekommen. */
  function verteile(ids, wunsch = {}) {
    const belegt = new Set(), ergebnis = {};
    // erst die ausdrücklich gewählten Autos, dann der Rest
    const sortiert = [...new Set(ids)].sort((a, b) => (wunsch[b] != null) - (wunsch[a] != null) || (a < b ? -1 : a > b ? 1 : 0));
    for (const id of sortiert) {
      let v = Number(wunsch[id]) || 0;
      while (belegt.has(merkmale(id, v).schluessel)) v++;
      belegt.add(merkmale(id, v).schluessel);
      ergebnis[id] = v;
    }
    return ergebnis;
  }
  /* Nächste freie Variante für einen Spieler, ohne die Autos der anderen zu doppeln */
  function naechste(id, v, vergeben) {
    const belegt = new Set(Object.entries(vergeben).filter(([k]) => k !== id).map(([k, w]) => merkmale(k, w).schluessel));
    do { v++; } while (belegt.has(merkmale(id, v).schluessel));
    return v;
  }

  /* Erzeugt den SVG-Inhalt (eine <g>) eines Autos.
     opt: { name, nummer, flamme, staub, klasse, variante } */
  function svg(id, opt = {}) {
    const m = merkmale(id, opt.variante || 0);
    const { formName, f, lack, a1, a2, felge, muster, mitFluegel, mitLicht, mitHutze } = m;
    const clip = `ka${(zaehler++).toString(36)}${hash(String(id)).toString(36)}`;
    const ink = "#111";
    const yb = f.band;
    let liv = "";
    if (muster === "wunsch") liv = f.muster(a1, a2);
    else if (muster === "streifen") liv = `<rect x="-10" y="${yb}" width="180" height="5" fill="${a1}"/><rect x="-10" y="${yb + 5}" width="180" height="3.5" fill="${a2}"/>`;
    else if (muster === "schraeg") liv = `<path d="M-10 ${yb} L60 ${yb} L95 ${yb - 22} L118 ${yb - 22} L83 ${yb} L170 ${yb} L170 ${yb + 6} L-10 ${yb + 6} Z" fill="${a1}"/><rect x="-10" y="${yb + 6}" width="180" height="3" fill="${a2}"/>`;
    else if (muster === "zweifarbig") liv = `<rect x="-10" y="${yb - 2}" width="180" height="30" fill="${a1}"/><rect x="-10" y="${yb - 4}" width="180" height="2.5" fill="${a2}"/>`;
    else if (muster === "pfeile") liv = [0, 1, 2].map(i => `<path d="M${14 + i * 12} ${yb - 14} L${24 + i * 12} ${yb + 2} L${14 + i * 12} ${yb + 18} L${8 + i * 12} ${yb + 18} L${18 + i * 12} ${yb + 2} L${8 + i * 12} ${yb - 14} Z" fill="${i === 1 ? a2 : a1}"/>`).join("") + `<rect x="-10" y="${yb + 9}" width="180" height="3" fill="${a1}"/>`;
    else liv = `<rect x="-10" y="-10" width="180" height="${yb - 18}" fill="${a1}"/><rect x="-10" y="${yb + 6}" width="180" height="3.5" fill="${a2}"/>`;

    // Namensfarbe: gegen die Fläche hinter dem Namen kontrastieren. Bei Zweifarbigen steht er über dem Farbwechsel, also auf dem Lack.
    const grund = muster === "wunsch" ? (m.nameGrund || a1) : lack;
    const nameFarbe = hell(grund) > 0.55 ? "#111" : "#fff";
    let name = String(opt.name || "");
    if (name.length > 13) name = name.slice(0, 12) + "…";
    const nameGroesse = name.length > 10 ? 10 : 11.5;

    const rad = (x, i) => {
      const r = f.radR ? f.radR[i] : f.r, cy = f.radR ? 64 - r : f.cy; // Traktor: hinten größer als vorn
      const stollen = f.radR ? `<circle cx="${x}" cy="${cy}" r="${r - 1}" fill="none" stroke="#495057" stroke-width="2" stroke-dasharray="3 3.2"/>` : "";
      const weiss = f.weisswand ? `<circle cx="${x}" cy="${cy}" r="${r * 0.82}" fill="#f8f9fa"/>` : "";
      return `<g class="rad"><circle cx="${x}" cy="${cy}" r="${r}" fill="${ink}"/>${stollen}${weiss}<circle cx="${x}" cy="${cy}" r="${r * 0.58}" fill="${felge}"/><path d="M${x} ${cy - r * 0.55}v${r * 1.1}M${x - r * 0.55} ${cy}h${r * 1.1}" stroke="${ink}" stroke-width="1.4" opacity=".45"/><circle cx="${x}" cy="${cy}" r="2" fill="${ink}"/></g>`;
    };
    const kotfluegel = x => `<path d="M${x - f.r - 3} ${f.cy + 4} A${f.r + 4} ${f.r + 4} 0 0 1 ${x + f.r + 3} ${f.cy + 4}" fill="none" stroke="${ink}" stroke-width="4.5"/>`;
    const [lx, ly] = f.licht;
    const [nx, ny] = f.nummer || [f.raeder[1] - 4, f.cy - f.r - 9];
    const nr = opt.nummer != null ? `<circle cx="${nx}" cy="${ny}" r="6.5" fill="#fff" stroke="${ink}" stroke-width="1"/><text x="${nx}" y="${ny + 3.2}" text-anchor="middle" class="auto-nr">${esc(opt.nummer)}</text>` : "";

    const sk = f.skala ? `<g transform="translate(${f.skalaMitte || 80} 64) scale(${f.skala}) translate(${-(f.skalaMitte || 80)} -64)">` : "";
    return `<g class="wagen ${opt.klasse || ""}" data-form="${formName}">${sk}
      <ellipse cx="${f.schatten ? f.schatten[0] : 80}" cy="64.5" rx="${f.schatten ? f.schatten[1] : f.front / 2 + 4}" ry="3.2" fill="#000" opacity=".35"/>
      ${opt.staub ? `<g class="staub" fill="#e6dccb" opacity=".35"><ellipse cx="-14" cy="58" rx="22" ry="6"/><ellipse cx="-40" cy="56" rx="15" ry="4.5"/></g><g fill="#b79f7c" opacity=".9"><path d="M-6 60l5-3 3 4-4 3z"/><path d="M-20 54l4-2 2 3-3 2z"/><path d="M-30 61l3-2 2 3-3 1z"/></g>` : ""}
      ${opt.flamme ? `<path class="flamme" d="M${f.heck} 50 L${f.heck - 14} 47 L${f.heck - 8} 50 L${f.heck - 18} 52 L${f.heck} 53 Z" fill="#ff922b"/>` : ""}
      ${mitFluegel ? `<path d="${f.pfosten}" stroke="${ink}" stroke-width="3"/><path d="${f.fluegel}" fill="${m.fluegelFarbe}" stroke="${ink}" stroke-width="1.2"/>` : ""}
      ${f.dachtraeger ? `<path d="M38 -3 L38 -7 M98 -3 L98 -7 M36 -7 L102 -7" stroke="${ink}" stroke-width="2"/>${[50, 62, 74, 86].map(x => `<circle cx="${x}" cy="-10" r="3.6" fill="#ffe066" stroke="${ink}" stroke-width="1"/>`).join("")}` : ""}
      ${f.dahinter ? f.dahinter() : ""}<clipPath id="${clip}"><path d="${f.body}"/></clipPath>
      <path d="${f.body}" fill="${lack}"/>
      <g clip-path="url(#${clip})">${liv}<rect x="-10" y="-10" width="180" height="80" fill="url(#autoGlanz)" opacity=".35"/></g>
      <path d="${f.body}" fill="none" stroke="${ink}" stroke-width="1.7" stroke-linejoin="round"/>
      ${f.fenster.map(p => `<path d="${p}" fill="#1b2a38"/>`).join("")}
      <path d="${f.glanz}" fill="#fff" opacity=".25"/>
      ${mitHutze ? `<path d="${f.hutze}" fill="${ink}"/>` : ""}
      ${name ? `<text x="${f.name[0]}" y="${f.name[1]}" text-anchor="middle" class="auto-name" font-size="${nameGroesse}" fill="${nameFarbe}">${esc(name)}</text>` : ""}
      ${m.keinLicht ? "" : muster === "wunsch" && !m.grundLicht ? `<circle cx="${lx}" cy="${ly}" r="4.2" fill="#ffe066" stroke="${ink}" stroke-width="1.2"/>${f.radR ? "" : `<path d="M${f.front - 10} 55h13" stroke="#dee2e6" stroke-width="3.5" stroke-linecap="round"/>`}` : mitLicht ? `<rect x="${lx}" y="${ly}" width="16" height="7" rx="2" fill="${ink}"/><circle cx="${lx + 4}" cy="${ly + 3.5}" r="2.5" fill="#ffe066"/><circle cx="${lx + 12}" cy="${ly + 3.5}" r="2.5" fill="#ffe066"/>`
        : `<path d="M${f.front - 9} ${ly + 1} L${f.front - 1} ${ly + 2} L${f.front} ${ly + 6} L${f.front - 8} ${ly + 5} Z" fill="#ffe066" stroke="${ink}" stroke-width=".8"/>`}
      ${f.davor ? f.davor(lack, ink) : ""}
      ${f.kotfluegel ? "" : `${f.raeder.map(kotfluegel).join("")}
      <rect x="${f.raeder[0] + f.r + 4}" y="${f.cy - 2}" width="4" height="${64 - f.cy - 1}" fill="${a1}" stroke="${ink}" stroke-width=".8"/>`}
      ${f.raeder.map(rad).join("")}${f.kotfluegel ? f.kotfluegel(lack, ink, m) : ""}
      ${nr}
    ${sk ? "</g>" : ""}</g>`;
  }

  /* Gemeinsame Definitionen (einmal pro SVG nötig) */
  const DEFS = `<linearGradient id="autoGlanz" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".5"/></linearGradient>`;

  /* Eigenständiges SVG, z. B. für die Spielerseite */
  function bild(id, opt = {}) {
    const oben = merkmale(id, opt.variante || 0).f.oben ?? -16;
    return `<svg class="auto-bild" viewBox="-30 ${oben} 200 ${84 - 16 - oben}" role="img" aria-label="Rallyeauto von ${esc(opt.name)}"><defs>${DEFS}</defs>${svg(id, opt)}</svg>`;
  }
  /* Winzige Version ohne Namen, z. B. für Tabellen */
  function mini(id, variante = 0) {
    const fm = merkmale(id, variante || 0).f, oben = fm.oben ?? -14, breit = (fm.skala || 1) > 1.2; // sehr große Autos: etwas mehr Platz in der Breite
    return `<svg class="auto-mini" viewBox="${breit ? -14 : -8} ${Math.min(oben, -14)} ${breit ? 188 : 174} ${82 - 14 - Math.min(oben, -14)}" aria-hidden="true">${svg(id, { variante })}</svg>`;
  }
  return { svg, bild, mini, DEFS, merkmale, verteile, naechste };
})();
