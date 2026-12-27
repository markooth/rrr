/* Vereinfachte Vereinstrikots (angelehnt an die Heimtrikots) für die Teamansicht.
   g=Grund, a=Ärmel, m=Bündchen, k=Kragen, s=Muster, l=Schulterstreifen, n=Kurzname */
(function () {
const v=(xs,w,f)=>xs.map(x=>`<rect x="${x}" y="0" width="${w}" height="66" fill="${f}"/>`).join('');
const linie=(d,c,w,o=1)=>`<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" opacity="${o}"/>`;
let raute='';for(let y=8;y<70;y+=13)for(let x=22;x<56;x+=13)raute+=`M${x} ${y-6}l6.5 6.5l-6.5 6.5l-6.5 -6.5z`;
let schach='';for(let y=0,i=0;y<66;y+=8.5,i++)for(let x=18+(i%2)*8.5;x<52;x+=17)schach+=`<rect x="${x}" y="${y}" width="8.5" height="8.5" fill="#f4f4f0"/>`;
let punkte='';for(let i=0;i<6;i++)for(let j=0;j<3;j++){const x=20+i*6+j*1,y=58-i*8+j*8.5,r=2.7-j*.5;punkte+=`<path d="M${x} ${y-r*1.3}l${r*1.3} ${r*1.3}l${-r*1.3} ${r*1.3}l${-r*1.3} ${-r*1.3}z" fill="#00864b"/>`}
const winkel=(c,w,o)=>[20,33,46,59].map(y=>linie(`M16 ${y+7}L35 ${y-5}L54 ${y+7}`,c,w,o)).join('');
const KITS={
'Bayern München':{n:'Bayern',g:'#dc052d',m:'#fff',k:'#fff',l:'#fff',s:v([21,28,35,42,49],3,'#a30020')},
'1. FSV Mainz 05':{n:'Mainz',g:'#d5152b',m:'#fff',k:'#fff',s:linie(raute,'#fff',1.3,.75)},
'1. FC Union Berlin':{n:'Union',g:'#d4011d',a:'#d4011d',m:'#ffd200',k:'#ffd200',l:'#fff',s:winkel('#8a0012',4,1)},
'Bayer 04 Leverkusen':{n:'Leverkusen',g:'#111',a:'#111',m:'#e32221',k:'#e32221',s:v([22,38.5],9.5,'#e32221')},
'SC Freiburg':{n:'Freiburg',g:'#fff',a:'#d50014',m:'#fff',k:'#d50014',s:v([18],4,'#d50014')+v([26],7,'#d50014')+v([37],3,'#d50014')+v([44],8,'#d50014')},
'Eintracht Frankfurt':{n:'Frankfurt',g:'#111',a:'#111',m:'#e1000f',k:'#fff',s:v([22,31,45],2.2,'#e1000f')+v([26.5,38],1.6,'#fff')+v([49],1.2,'#fff')+linie('M3 19L17 12M6 25L18 19M67 19L53 12M64 25L52 19','#e1000f',2)},
'1. FC Köln':{n:'Köln',g:'#fff',a:'#fff',m:'#e2001a',k:'#e2001a',l:'#e2001a',s:''},
'RB Leipzig':{n:'Leipzig',g:'#fff',a:'#dd0741',m:'#fff',k:'#dd0741',s:v([22,27.5,33,38.5,44,49],1.2,'#dd0741')},
'VfB Stuttgart':{n:'Stuttgart',g:'#fff',a:'#fff',m:'#fff',k:'#e32219',s:'<rect x="0" y="22" width="70" height="12" fill="#e32219"/>'},
'Hamburger SV':{n:'HSV',g:'#fff',a:'#fff',m:'#0a5ca8',k:'#0a5ca8',l:'#0a5ca8',s:linie('M35 20L49 38L35 56L21 38ZM35 27L44 38L35 49L26 38ZM18 22L35 6M52 22L35 6M18 54L27 66M52 54L43 66','#74b3e6',2.4)},
'Bor. Mönchengladbach':{n:'Gladbach',g:'#fff',a:'#fff',m:'#00864b',k:'#111',s:punkte},
'FC Augsburg':{n:'Augsburg',g:'#fff',a:'#fff',m:'#c9a24a',k:'#c9a24a',s:linie('M16 20Q26 24 30 36T54 48M30 36Q26 46 16 50','#a01c26',2.4)+linie('M54 14Q42 20 40 30T28 66M40 30Q48 34 54 32','#1f6b43',2.4)},
'Borussia Dortmund':{n:'Dortmund',g:'#fde100',m:'#111',k:'#111',l:'',s:linie('M18 36H52M18 46H52M18 56H52M26 26V66M35 36V66M44 26V66','#d9b800',1.8)},
'SV Elversberg':{n:'Elversberg',g:'#111',a:'#111',m:'#fff',k:'#fff',s:schach},
'SC Paderborn 07':{n:'Paderborn',g:'#111',a:'#111',m:'#1f7ad1',k:'#1f7ad1',l:'#1f7ad1',s:linie('M35 26L46 45L24 45Z','#1f7ad1',2.6)},
'FC Schalke 04':{n:'Schalke',g:'#0a58b5',m:'#0a58b5',k:'#fff',l:'#8cc4f5',s:'<rect x="0" y="38" width="70" height="30" fill="#063a80"/><rect x="0" y="30" width="70" height="8" fill="#084a9b"/>'},
'TSG Hoffenheim':{n:'Hoffenheim',g:'#1961b5',a:'#fff',m:'#0d2c5c',k:'#fff',s:linie('M28 60Q24 42 34 26M29 46L22 38M31 36L41 32M28 54L38 46','#5b9be0',2.6)},
'Werder Bremen':{n:'Bremen',g:'#1d9053',a:'#1d9053',m:'#fff',k:'#fff',s:v([23.5,33.5,43.5],4.5,'#fff')},
'1. FC Heidenheim':{n:'Heidenheim',g:'#e2001a',a:'#003a7d',m:'#fff',k:'#003a7d',s:''},
'FC St. Pauli':{n:'St. Pauli',g:'#5a3a22',a:'#5a3a22',m:'#fff',k:'#fff',s:''},
'Hertha BSC':{n:'Hertha',g:'#fff',a:'#004d9e',m:'#004d9e',k:'#004d9e',s:v([22,31,40,49],4.5,'#004d9e')},
'SV Darmstadt 98':{n:'Darmstadt',g:'#004e9f',a:'#004e9f',m:'#fff',k:'#fff',s:'<rect x="0" y="26" width="70" height="10" fill="#fff"/>'},
'VfL Bochum':{n:'Bochum',g:'#005ca9',a:'#005ca9',m:'#fff',k:'#fff',l:'#fff',s:''},
'VfL Wolfsburg':{n:'Wolfsburg',g:'#65b32e',a:'#fff',m:'#fff',k:'#fff',s:''},
};
const T = "M20 4 L27 2 Q35 8 43 2 L50 4 L67 14 L60 29 L52 25 L52 62 L18 62 L18 25 L10 29 L3 14 Z";
const AR = "M20 4L3 14L10 29L18 25V8ZM50 4L67 14L60 29L52 25V8Z";
let n = 0;
function svg(verein, torwart, groesse) {
  let q = KITS[verein] || { g: "#ccc", m: "#555", k: "#555", s: "" };
  if (torwart) q = { g: "#ffa94d", m: "#111", k: "#111", s: "" };
  const id = "kit" + n++, breit = /Stuttgart|Frankfurt|Darmstadt/.test(verein);
  const w = groesse || 44, h = Math.round(w * 66 / 70);
  const muster = `<clipPath id="${id}k"><rect x="${breit ? 0 : 18}" width="${breit ? 70 : 34}" height="66"/></clipPath><g clip-path="url(#${id}k)">${q.s}</g>`;
  return `<svg class="kit" viewBox="0 0 70 66" width="${w}" height="${h}" aria-hidden="true"><clipPath id="${id}"><path d="${T}"/></clipPath><g clip-path="url(#${id})"><rect width="70" height="66" fill="${q.g}"/>${q.a ? `<path d="${AR}" fill="${q.a}"/>` : ""}${muster}`
    + `${q.l ? `<path d="M20 5L5 15M50 5L65 15" stroke="${q.l}" stroke-width="3.4"/>` : ""}<path d="M1 15L10 32L14 29L5 11ZM69 15L60 32L56 29L65 11Z" fill="${q.m}"/><rect x="46" width="6" height="66" fill="#000" opacity=".08"/></g>`
    + `<path d="M18 26V14M52 26V14" stroke="#0a0a0a" stroke-width="1" opacity=".45"/><path d="M27 2Q35 8 43 2" fill="none" stroke="${q.k}" stroke-width="5"/><path d="${T}" fill="none" stroke="#0a0a0a" stroke-width="2" stroke-linejoin="round"/></svg>`;
}
window.TRIKOT = { svg, kurz: v => (KITS[v] || {}).n || v };
})();
