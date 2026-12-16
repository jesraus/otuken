// Ötüken - the main menu's own pictures (owner 2026-12-16: "ana menüyü ... ötükene özgü bir şekilde düzenleyelim ...
// genel hissiyatı ve kullanışlılığı bozma"). The play list and tiles keep their places, sizes and clicks; only what
// is drawn on them changes:
//   - ICONS: low-poly painted icons drawn in code (each shape split into a lit and a shaded facet, like the old
//     painted ones), in place of the knights' helmets, crossed longswords and the treasure chest: a Turkic recurve bow
//     with its arrow, two crossed tuğ (one black, one white horsetail), a yurt going up (lattice wall, roof poles, a
//     felt half on), an arrow in flight, a bitig stele on its turtle, two yurts of an oba, a rune scroll.
//   - STEPPE_ARTS: the faint scenes behind the buttons, steppe instead of castles and pines: yurt camps with their
//     tuğ, riders across the hills, the Altay peaks, a kurgan with its balbals.
// ?menu=eski brings the old pictures back (menu3.js).

const svg = (inner) => `<svg class="m3-pic" viewBox="0 0 64 64" aria-hidden="true">${inner}</svg>`;
// a two-tone facet: the lit side, then the shade side, split along the shape's middle
const P = (pts, fill) => `<polygon points="${pts}" fill="${fill}"/>`;

const GOLD = ['#ffe29a', '#e9b44c', '#a8721f'];
const WOOD = ['#b77a43', '#8a5530', '#5e3a1f'];
const FELT = ['#f4ead2', '#d8c8a4', '#a8977a'];
const RED = ['#e0584a', '#b8342a', '#7d1f19'];
const STONE = ['#c9c3b5', '#9a9384', '#6b665b'];
const HAIR_B = ['#4a3f37', '#2a2420', '#151210'];
const HAIR_W = ['#fbf6ea', '#ddd3bf', '#ada28c'];

// ---- Yeni Oyun: a Turkic recurve bow, its arrow nocked ----
const BOW = svg(`<g transform="rotate(-38 32 32)">
  <path d="M39 4 Q43 8 38 12 Q17 20 17 32 Q17 44 38 52 Q43 56 39 60" fill="none" stroke="${WOOD[2]}" stroke-width="6.4" stroke-linecap="round"/>
  <path d="M39 4 Q43 8 38 12 Q17 20 17 32 Q17 44 38 52 Q43 56 39 60" fill="none" stroke="${WOOD[0]}" stroke-width="3" stroke-linecap="round"/>
  <path d="M38 11.5 Q20 19 18.6 30" fill="none" stroke="${GOLD[0]}" stroke-width="1.1" opacity=".75"/>
  <rect x="14.2" y="27.5" width="6.4" height="9" rx="1.5" fill="${RED[1]}"/><rect x="14.2" y="27.5" width="3.2" height="9" rx="1.2" fill="${RED[0]}"/>
  <circle cx="39.4" cy="4.6" r="2.3" fill="${GOLD[1]}"/><circle cx="39.4" cy="59.4" r="2.3" fill="${GOLD[1]}"/>
  <path d="M39.4 5 L46 32 L39.4 59" fill="none" stroke="#efe3c4" stroke-width="1.1"/>
  <rect x="8" y="31" width="40" height="2.2" fill="${WOOD[1]}"/><rect x="8" y="31" width="40" height="1.1" fill="${GOLD[0]}" opacity=".8"/>
  ${P('48,28.6 58,32.1 48,35.6', GOLD[2])}${P('48,28.6 58,32.1 48,32.1', GOLD[0])}
  ${P('4,27.5 13,31 11,32.1 2,30', RED[1])}${P('4,36.7 13,33.2 11,32.1 2,34.2', RED[2])}${P('9,28.5 15,31 13.5,32.1 7,30.5', FELT[0])}
</g>`);

// ---- Çok Oyunculu: two crossed tuğ, a black and a white horsetail ----
const tug = (hair, rot, dx) => `<g transform="translate(${dx} 0) rotate(${rot} 32 44)">
  <rect x="30.4" y="13" width="3.2" height="49" fill="${WOOD[2]}"/><rect x="30.4" y="13" width="1.6" height="49" fill="${WOOD[0]}"/>
  ${P('32,1 35.4,9.5 32,12.6', GOLD[2])}${P('32,1 28.6,9.5 32,12.6', GOLD[0])}
  <circle cx="32" cy="14.6" r="2.9" fill="${GOLD[1]}"/><circle cx="31" cy="13.6" r="1.1" fill="${GOLD[0]}"/>
  ${P('25,18 32,18 32,37 29,32 24.5,36', hair[0])}${P('39,18 32,18 32,37 35,32 39.5,36', hair[1])}
  ${P('27,30 29,32 32,37 30,40', hair[2])}${P('37,30 35,32 32,37 34,40', hair[2])}
  <rect x="24.6" y="16.6" width="14.8" height="2.6" rx="1" fill="${GOLD[1]}"/><rect x="24.6" y="16.6" width="14.8" height="1.1" fill="${GOLD[0]}"/>
</g>`;
const TUGS = svg(tug(HAIR_W, 18, 6) + tug(HAIR_B, -18, -6));

// ---- Sandbox: a yurt going up: the lattice wall, the roof poles to the crown, half of its felt on ----
const lattice = (() => {
  let s = '';
  for (let x = 10; x <= 54; x += 5.5) s += `<path d="M${x} 36 L${x + 8} 52 M${x + 8} 36 L${x} 52" stroke="${WOOD[1]}" stroke-width="1.5"/>`;
  return s;
})();
let poles = '';
for (let i = 0; i <= 8; i++) { const x = 10 + i * 5.5; poles += `<path d="M${32 + (x - 32) * .17} 15.5 L${x} 36" stroke="${i < 4 ? WOOD[0] : WOOD[1]}" stroke-width="1.6"/>`; }
const YURT_UP = svg(`<ellipse cx="32" cy="55" rx="27" ry="4.5" fill="#000" opacity=".28"/>
  <clipPath id="otk-wall"><rect x="10" y="36" width="44" height="16"/></clipPath>
  <g clip-path="url(#otk-wall)">${lattice}</g>
  <rect x="9" y="34.6" width="46" height="2" fill="${WOOD[2]}"/>
  ${poles}
  ${P('32,13 10,36 10,52 32,52 32,36', FELT[0])}${P('32,13 10,36 32,36', FELT[1])}
  <path d="M10 41 H32" stroke="${RED[1]}" stroke-width="1.6"/><path d="M10 46 H32" stroke="${RED[1]}" stroke-width="1"/>
  <rect x="23" y="40" width="7" height="12" fill="${RED[1]}"/><rect x="23" y="40" width="3.5" height="12" fill="${RED[0]}"/>
  <ellipse cx="32" cy="14.6" rx="5.8" ry="2.6" fill="none" stroke="${WOOD[0]}" stroke-width="2"/>
  <path d="M26.4 14.6 H37.6 M32 12.2 V17" stroke="${WOOD[1]}" stroke-width="1.2"/>`);

// ---- Devam Et: an arrow in flight, its wake behind it ----
const ARROW = svg(`<g transform="rotate(-24 32 32)">
  <path d="M4 26 H20 M2 32 H16 M6 38 H19" stroke="${FELT[0]}" stroke-width="1.8" stroke-linecap="round" opacity=".55"/>
  <rect x="16" y="30.6" width="32" height="2.8" fill="${WOOD[1]}"/><rect x="16" y="30.6" width="32" height="1.3" fill="${GOLD[0]}" opacity=".75"/>
  ${P('46,25 62,32 46,39 49.5,32', GOLD[2])}${P('46,25 62,32 49.5,32', GOLD[0])}
  ${P('15,32 24,32 19,24 11,24', RED[0])}${P('15,32 24,32 19,40 11,40', RED[2])}${P('19,32 26,32 22,26.5 17,26.5', FELT[0])}
</g>`);

// ---- Kayıtlı Oyunlar: a bitig stele on its stone turtle, rune lines down its face ----
let runes = '';
for (let c = 0; c < 3; c++) for (let r = 0; r < 5; r++) {
  const x = 25 + c * 6.5, y = 17 + r * 5.6, k = (c * 5 + r) % 4;
  runes += k === 0 ? `<path d="M${x} ${y} v3.6 M${x - 1.4} ${y + 1.4} h2.8" />` : k === 1 ? `<path d="M${x - 1.3} ${y} l2.6 3.6 M${x + 1.3} ${y} l-2.6 3.6"/>` : k === 2 ? `<path d="M${x} ${y} v3.6 l1.6 -1.6"/>` : `<path d="M${x - 1.4} ${y + 1.8} h2.8 M${x} ${y} v1.4"/>`;
}
const STELE = svg(`<ellipse cx="32" cy="57" rx="26" ry="4.2" fill="#000" opacity=".28"/>
  ${P('8,56 14,45 32,41 32,56', STONE[0])}${P('56,56 50,45 32,41 32,56', STONE[1])}${P('8,56 4,53 10,50 14,45', STONE[2])}
  ${P('20,46 20,12 32,8 32,46', STONE[0])}${P('44,46 44,12 32,8 32,46', STONE[1])}
  ${P('18,13 23,4 32,2 32,10', GOLD[1])}${P('46,13 41,4 32,2 32,10', GOLD[2])}
  <g stroke="#4c463c" stroke-width="1.3" fill="none" stroke-linecap="round">${runes}</g>`);

// ---- Arkadaşlar: two yurts of one oba, smoke from the bigger one ----
const yurt = (x, y, s, door) => `<g transform="translate(${x} ${y}) scale(${s})">
  ${P('-12,0 -12,-9 0,-9 0,0', FELT[0])}${P('12,0 12,-9 0,-9 0,0', FELT[1])}
  ${P('-13,-8.6 0,-19 0,-8.6', FELT[0])}${P('13,-8.6 0,-19 0,-8.6', FELT[2])}
  <path d="M-12 -5.2 H12" stroke="${RED[1]}" stroke-width="1.3"/><path d="M-12.6 -9 H12.6" stroke="${WOOD[1]}" stroke-width="1.1"/>
  ${door ? `<rect x="-2.8" y="-7" width="5.6" height="7" fill="${RED[1]}"/><rect x="-2.8" y="-7" width="2.8" height="7" fill="${RED[0]}"/>` : ''}
  <rect x="-2" y="-20.5" width="4" height="2" fill="${WOOD[2]}"/></g>`;
const OBA = svg(`<ellipse cx="32" cy="55" rx="28" ry="4.2" fill="#000" opacity=".28"/>
  <path d="M43 20 q-3 -5 1 -9 q4 -4 0 -9" fill="none" stroke="${FELT[0]}" stroke-width="2" stroke-linecap="round" opacity=".55"/>
  ${yurt(19, 53, 1.05, false)}${yurt(41, 55, 1.38, true)}`);

// ---- Nasıl Oynanır: a scroll unrolled, rune lines on it ----
let srunes = '';
for (let r = 0; r < 4; r++) srunes += `<path d="M${18 + (r % 2) * 2} ${21 + r * 6.6} h${22 - (r % 3) * 4}" stroke="#7a4d26" stroke-width="1.6" stroke-dasharray="3 1.6" stroke-linecap="round"/>`;
const SCROLL = svg(`<ellipse cx="32" cy="56" rx="24" ry="3.6" fill="#000" opacity=".25"/>
  ${P('13,14 51,14 51,50 13,50', FELT[0])}${P('32,14 51,14 51,50 32,50', FELT[1])}
  ${srunes}
  <rect x="9" y="9" width="46" height="6.4" rx="3.2" fill="${WOOD[1]}"/><rect x="9" y="9" width="46" height="3" rx="1.5" fill="${WOOD[0]}"/>
  <rect x="9" y="48" width="46" height="6.4" rx="3.2" fill="${WOOD[1]}"/><rect x="9" y="48" width="46" height="3" rx="1.5" fill="${WOOD[0]}"/>
  <circle cx="9" cy="12.2" r="3" fill="${GOLD[1]}"/><circle cx="55" cy="12.2" r="3" fill="${GOLD[2]}"/><circle cx="9" cy="51.2" r="3" fill="${GOLD[1]}"/><circle cx="55" cy="51.2" r="3" fill="${GOLD[2]}"/>
  <circle cx="42" cy="40" r="4.4" fill="${RED[1]}"/><circle cx="41" cy="39" r="2" fill="${RED[0]}"/>`);

export const ICONS = { play: BOW, multi: TUGS, sandbox: YURT_UP, cont: ARROW, saves: STELE, friends: OBA, howto: SCROLL };

// ---- the faint scenes behind the play buttons (same 260 x 64 frame and white silhouettes as before) ----
const wrap = (inner) => `<svg viewBox="0 0 260 64" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">
  <path d="M0 64 L40 50 L84 56 L128 44 L168 52 L212 42 L260 50 L260 64 Z" fill="#fff" opacity=".045"/>
  <g fill="#fff">${inner}</g>
</svg>`;
const yS = (x, y, s) => `<path d="M${x - 9 * s} ${y} V${y - 7 * s} Q${x} ${y - 17 * s} ${x + 9 * s} ${y - 7 * s} V${y} Z"/><rect x="${x - 1.2 * s}" y="${y - 15.6 * s}" width="${2.4 * s}" height="${1.6 * s}"/>`;
const tS = (x, y, hh) => `<rect x="${x - .6}" y="${y - hh}" width="1.2" height="${hh}"/><path d="M${x - 2.4} ${y - hh + 4} L${x + 2.4} ${y - hh + 4} L${x + 1.4} ${y - hh + 11} L${x} ${y - hh + 9} L${x - 1.4} ${y - hh + 11} Z"/><path d="M${x} ${y - hh - 3} l1.2 3 h-2.4 Z"/>`;
const rider = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-9 -9 L6 -10 L10 -15 L13 -14 L11 -9 L9 -4 L10 0 L8 0 L6 -4 L-5 -4 L-8 0 L-10 0 L-8 -5 L-12 -4 L-10 -8 Z"/><path d="M-3 -10 L0 -18 L2.5 -10 Z"/><circle cx="-.4" cy="-19.4" r="1.7"/><path d="M3 -18 Q8 -14 3 -9" fill="none" stroke="#fff" stroke-width=".8"/></g>`;
const peak = (pts, o) => `<path d="M${pts} Z" opacity="${o}"/>`;
const balbal = (x, y, hh) => `<rect x="${x - 1.6}" y="${y - hh}" width="3.2" height="${hh}"/><circle cx="${x}" cy="${y - hh - 1.6}" r="1.8"/>`;

export const STEPPE_ARTS = {
  // two camps, each by its tuğ
  multi: wrap(`<g opacity=".1">${yS(150, 56, 1)}${yS(170, 57, .8)}${tS(184, 57, 24)}${yS(214, 54, 1.1)}${yS(236, 56, .85)}${tS(198, 55, 26)}</g>`),
  // the Altay peaks over a lone yurt
  sandbox: wrap(`${peak('100 64 L150 30 L168 42 L196 18 L226 40 L246 28 L260 36 L260 64', .07)}<g opacity=".1">${yS(196, 58, 1.2)}${tS(214, 58, 24)}</g>`),
  // riders across the hills
  cont: wrap(`<g opacity=".1">${rider(150, 58, .9)}${rider(184, 55, 1.05)}${rider(222, 57, .95)}</g>`),
  // a kurgan with its balbals
  saves: wrap(`<g opacity=".1"><path d="M150 60 Q192 28 236 60 Z"/>${balbal(146, 60, 8)}${balbal(244, 60, 9)}${balbal(162, 58, 6)}${balbal(228, 58, 7)}</g>`),
  // the morning: the sun over the steppe and one yurt
  resume: wrap(`<g opacity=".1"><circle cx="210" cy="34" r="9"/>${yS(176, 58, 1)}</g>`),
};
