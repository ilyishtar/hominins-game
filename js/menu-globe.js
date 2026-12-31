// =====================================================================
// Start-screen globe: the spread and mixing of human populations over two
// million years, drawn as land dots coloured by ancestry. A hand-scripted
// schematic (waves, fades, routes and labels below), not driven by the
// simulation. Fact-checked against the literature; the contested choices
// are noted where they are made. Used by js/menu.js.
// =====================================================================
const MenuGlobe = (() => {
'use strict';
const T = window.T || (s => s);
const D2R = Math.PI / 180, TAU = Math.PI * 2;
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const sm = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const vec = (lat, lon) => { const a = lat * D2R, b = lon * D2R, c = Math.cos(a); return [c * Math.sin(b), Math.sin(a), c * Math.cos(b)]; };

/* ------------------------------------------------------------------ ancestry components */
const COMPS = [
  ['PAR', 'Paranthropus',              '#6f7a4e', 'Early hominins'],
  ['HAB', 'Early Homo (habilis and kin)', '#9a6248', 'Early hominins'],
  ['ERE', 'Homo erectus & island kin', '#66758f', 'Early hominins'],
  ['HEI', 'Heidelberg & Bodo people',  '#c2a878', 'Archaic humans'],
  ['NEA', 'Neanderthal',               '#f1ead8', 'Archaic humans'],
  ['DEN', 'Denisovan',                 '#2fd3c0', 'Archaic humans'],
  ['AFS', 'Southern African foragers', '#d4622a', 'Africa'],
  ['AFW', 'West & Central African',    '#f3e15a', 'Africa'],
  ['AFE', 'East African',              '#e8a33d', 'Africa'],
  ['WEH', 'West Eurasian foragers',    '#4fb3e8', 'West Eurasia'],
  ['EEF', 'Near Eastern & Iranian',    '#45c486', 'West Eurasia'],
  ['ANE', 'Ancient North Eurasian',    '#a67bf5', 'West Eurasia'],
  ['SAS', 'South Eurasian foragers',   '#ee5fc0', 'East Eurasia & Oceania'],
  ['EAS', 'East Asian',                '#f0506e', 'East Eurasia & Oceania'],
  ['SAH', 'Papuan & Australian',       '#b4e24d', 'East Eurasia & Oceania'],
];
const K = COMPS.length, CI = {};
COMPS.forEach((c, i) => CI[c[0]] = i);
const MIX = [];
const mix = o => { const m = new Float32Array(K); for (const k in o) m[CI[k]] = o[k]; MIX.push(m); return MIX.length - 1; };

/* ------------------------------------------------------------------ the script: who spread where, and when
   wave(t0 ka, origin [lat,lon], speed °/ka, replacement 0..1, mix, circles [[lat,lon,radius°]...])
   A wave leaves its origin at t0 and reaches each land dot inside its circles after distance / speed.
   On arrival the dot's ancestry becomes (1 - f) × what was there + f × the wave's mix.
   A mix that sums to less than 1 leaves some dots empty (thinly peopled land).
   Schematic: dates and routes follow ancient-DNA results in outline only. */
const WAVES = [];
const wave = (t0, o, speed, f, m, circles) => WAVES.push({ t0, o: vec(o[0], o[1]), speed, f, m: mix(m), circles });
const EVER = Infinity;
/* fade(component, from ka, to ka, circles): inside the circles that component dwindles to nothing between the two dates,
   whatever waves have passed. For lineages that die out in place instead of being replaced by a front. */
const FADES = [];
const fade = (k, from, to, circles) => FADES.push({ k, from, to, circles });
const AF_EAST = [[3, 37, 8], [-5, 35, 6], [10, 40, 5], [-12, 34, 5]];                          // Afar, Turkana, Olduvai, Malawi
const AF_OPEN = [[15, 30, 12], [32, -4, 4.5], [35.5, 5.5, 4.5], [30, 29, 5], [12, 8, 11], [-15, 28, 10], [-24, 26, 12]];   // open country beyond the rift
const AF_SOUTH = [[-26, 27.5, 6]];
const W_EURASIA = [[48, 8, 11], [40.3, -4, 5], [41, 14.5, 4], [52, -1, 4], [41.5, 27, 8.5], [39, 32, 6.5], [36, 44, 9], [44, 66, 12]];   // Neanderthal range: Europe to Central Asia, not Africa or the far north
const EUR_CORE = [[48, 8, 11.5], [40.3, -4, 5.2], [41, 14.5, 4.5], [53, -2, 5], [41.5, 27, 9.5]];
const ARABIA = [[21, 47, 12]];
const E_EURASIA = [[36, 106, 15], [30, 92, 8], [18, 102, 10], [46, 124, 9]];

// 2 million years ago: early Homo and Paranthropus in eastern and southern Africa; stone tools (makers unknown) already in Algeria and China
wave(EVER, [0, 0], 1, 1, { HAB: .4, PAR: .3, ERE: .1 },    AF_EAST);
wave(EVER, [0, 0], 1, 1, { PAR: .4, HAB: .2, ERE: .1 },    AF_SOUTH);
wave(EVER, [0, 0], 1, 1, { HAB: .25 },                     [[35.5, 5.5, 3]]);
wave(EVER, [0, 0], 1, 1, { HAB: .3 },                      [[34, 109, 4.5]]);

// Homo erectus: across Africa, out to the Caucasus, then Asia, Java and southern Europe
wave(1950, [-3, 36],   .18, 1, { ERE: .5, PAR: .25, HAB: .12 },      AF_EAST);
wave(1900, [0, 36],    .2,  1, { ERE: .5 },                          AF_OPEN);
wave(1900, [-20, 30],  .2,  1, { ERE: .45, PAR: .3 },                AF_SOUTH);
wave(1900, [15, 40],   .4,  1, { ERE: .45 },                         [[30, 35, 5], [24, 45, 9], [41.3, 44.3, 4.5], [34, 52, 8]]);
wave(1800, [38, 50],   .4,  1, { ERE: .5 },                          [[27, 70, 8], [21, 79, 10], [12, 78, 6], [23, 95, 7], [25, 103, 6], [33, 110, 9], [40, 115, 6], [15, 102, 9]]);
wave(1650, [15, 102],  .15, 1, { ERE: .5 },                          [[3, 103, 6], [-7, 110, 5], [0, 113, 6]]);
wave(1500, [38, 36],   .25, 1, { ERE: .3 },                          [[39, 32, 6], [42, 23, 6], [43, 12, 5], [44, 3, 5], [40.3, -4, 5.2]]);
wave(1400, [0, 36],    2,   1, { ERE: .6, PAR: .18 },                AF_EAST);
wave(1250, [0, 36],    2,   1, { ERE: .75 },                         AF_EAST);
wave(1050, [-7, 112],  .5,  1, { ERE: .6 },                          [[-8.5, 121, 2.5], [-4, 120, 2.5]]);
wave(1000, [-26, 27],  2,   1, { ERE: .7 },                          AF_SOUTH);
wave(950,  [45, 3],    .25, 1, { ERE: .25 },                         [[51, 0, 5], [49, 9, 6]]);
wave(750,  [5, 117],   .5,  1, { ERE: .5 },                          [[16.5, 121.5, 3]]);

// Larger-brained humans appear and spread into Eurasia in a second wave, meeting the Homo erectus already there.
// One reading of a debated period: the dates and the African origin are model results, not fossils.
wave(850,  [8, 39],    .22, .92, { HEI: .8 },                        AF_EAST.concat(AF_OPEN));
wave(700,  [30, 33],   .35, .9,  { HEI: .6, ERE: .04 },              W_EURASIA.concat([[32, 36, 4.5]]));
wave(700,  [25, 36],   .35, 1,   { HEI: .3 },                        ARABIA);
wave(650,  [33, 50],   .35, 1,   { HEI: .3, ERE: .15 },              [[27, 70, 8], [21, 79, 10], [12, 78, 6], [8, 80.5, 2.5]]);
wave(660,  [40, 66],   .5,  1,   { HEI: .3, ERE: .25 },              E_EURASIA.concat([[51, 86, 5]]));

// Their Eurasian descendants part into Neanderthals in the west and Denisovans in the east
wave(520,  [45, 20],   2,   1, { NEA: .6 },                          W_EURASIA);
wave(520,  [36, 106],  2,   1, { DEN: .5, ERE: .05 },                E_EURASIA);
wave(520,  [51, 86],   2,   1, { NEA: .3, DEN: .3 },                 [[51, 86, 5]]);
wave(105,  [-7, 110],  1,   1, { ERE: .12 },                         [[3, 103, 6], [-7, 110, 5], [0, 113, 6]]);   // last Homo erectus on Java about 110 ka

// Where a newcomer's range only partly overlaps the old one, a few dots of the old lineage are left on the fringe.
// These fades close each lineage's story at its last known date so no stray dots outlive it.
const WORLD = [[0, 0, 91], [0, 180, 91]];
fade('HAB', 1500, 1350, WORLD);
fade('PAR', 1150, 950, WORLD);
fade('HEI', 520, 420, W_EURASIA.concat(E_EURASIA, [[51, 86, 5]]).map(c => [c[0], c[1], c[2] + 2]));
fade('HEI', 52, 46, WORLD);   // southern Asia's older humans, until Homo sapiens arrives
fade('ERE', 52, 46, WORLD);   // Flores and Luzon, to about 50 ka

// Homo sapiens takes shape across Africa as several deep lineages
const AFRICA = [[3, 37, 8], [-5, 35, 7.5], [10, 40, 5], [-12, 34, 7], [15, 30, 12], [32, -4, 4.5], [35.5, 5.5, 4.5], [30, 29, 5], [12, 8, 13], [-15, 28, 12], [-24, 26, 13.5]];
wave(345,  [0, 25],    4,   .75, { AFE: .35, AFW: .3 },              AFRICA);
fade('HEI', 300, 200, AFRICA);
fade('ERE', 300, 200, AFRICA.concat([[-23, 24, 15]]));   // and the last small-brained relicts (Homo naledi, to about 240 ka)   // the older Africans (Kabwe, about 300 ka) live on beside early sapiens for a while, then are gone
wave(320,  [26, 12],   .5,  1, { AFE: .3, AFW: .2 },                 [[23, 8, 13], [31, -5, 5], [32, 7, 4.5], [25, 27, 9]]);
wave(320,  [11, 22],   .5,  1, { AFW: .5, AFE: .4 },                 [[11, 22, 8]]);
wave(320,  [8, 4],     .5,  1, { AFW: .97 },                [[9, -2, 14], [6, 12, 9]]);
wave(320,  [0, 20],    .5,  1, { AFW: .52, AFS: .45 },     [[0, 20, 10]]);
wave(320,  [-14, 34],  .5,  1, { AFS: .5, AFE: .48 },                [[-14, 34, 8]]);
wave(320,  [6, 36],    .5,  1, { AFE: .98 },                         [[6, 37, 11], [14, 33, 8], [-6, 35, 7]]);
wave(320,  [-23, 24],  .5,  1, { AFS: .9, ERE: .08 },                [[-23, 24, 14]]);
wave(235,  [-23, 24],  1,   1, { AFS: .98 },                         [[-23, 24, 14]]);

// Early sapiens reach the Neanderthals, twice: a little gene flow, then a stay in the Levant that does not last
wave(240,  [31, 34],   1.2, 1, { NEA: .58, AFE: .02 },               W_EURASIA);
wave(125,  [15, 42],   1.5, 1, { AFE: .4 },                          ARABIA);
wave(125,  [28, 33],   1.5, 1, { AFE: .45, NEA: .15 },               [[32, 36, 4.5]]);
wave(78,   [36, 38],   2,   1, { NEA: .55 },                         [[32, 36, 4.5]]);

// Out of Africa, the meeting with Neanderthals, and the first spread across Eurasia and Sahul
wave(65,   [12, 43],   2.2, 1, { AFE: .8 },                          [[21, 47, 12], [32, 37, 7], [31, 52, 10]]);
wave(51,   [34, 42],   8,   1, { WEH: .8, AFE: .04, NEA: .02 },      [[32, 37, 7], [31, 52, 10], [21, 47, 12], [39, 32.5, 7], [36, 44, 10]]);
wave(50.5, [29, 57],   45,  1, { SAS: .87, NEA: .02 },               [[33, 73, 4], [-4, 120, 3.5], [27, 68, 7], [22, 79, 11.5], [18, 102, 10.5], [12, 78, 7], [8, 80.5, 2.5], [23, 93, 7], [16, 101, 10], [4, 102, 7], [0, 113, 8], [-7, 110, 5], [-8.5, 119, 4], [12, 123, 7], [11.8, 92.8, 2]]);
wave(50.3, [-8, 121],  20,  1, { SAH: .84, DEN: .04, NEA: .02 },     [[-9, 125, 2.5], [-3, 128, 6], [-5.5, 141, 7.5], [-24, 134, 19], [-42, 146.5, 3], [-5.5, 151, 3.5], [-8.5, 159.5, 3]]);
wave(46.5, [21, 105],  4.5, 1, { EAS: .88, NEA: .02 },               [[36, 106, 15.5], [30, 92, 9], [46, 124, 10], [29, 110, 12], [38, 113, 10], [37, 127.5, 4], [36, 138, 5], [43.5, 142.5, 3], [47, 126, 9], [31, 90, 8], [23.7, 121, 1.8], [45, 105, 8]]);
wave(47.5, [38, 34],   7,   1, { WEH: .87, NEA: .02 },               EUR_CORE.concat([[51, 30, 12], [42, 44, 5]]));
wave(45.5, [37, 60],   5,   1, { ANE: .7, NEA: .02 },                [[40, 82, 7], [44, 66, 13], [52, 72, 11], [55, 92, 12], [60, 112, 13], [64, 135, 11], [49, 47, 8]]);

// Ice age: North Africa, Beringia, then the Americas
wave(23,   [31, 33],   5,   .9, { WEH: .42, AFE: .28 },              [[30, -4, 6], [31, 6, 5.5], [29, 21, 7], [27, 31, 4]]);
wave(24,   [57, 132],  12,  1, { EAS: .42, ANE: .26, NEA: .02 },     [[66, 165, 10], [65, -168, 6], [64, -151, 7], [57, 160, 5]]);
wave(17.5, [61, -149], 60,  1, { EAS: .56, ANE: .34, NEA: .02 },     [[54, -128, 8], [45, -105, 17], [36, -98, 15], [54, -98, 14], [48, -72, 9], [24, -102, 8], [16, -90, 7], [7, -73, 9], [-6, -62, 17], [-14, -47, 10], [-27, -61, 13], [-41, -68, 8], [-52, -70, 4],
  [60, -133, 7], [27.5, -113, 3.5], [30, -83, 6], [37, -78, 5], [50, -62, 8], [56, -66, 7], [16, -98, 4], [9.5, -82.5, 4.5], [-3, -79, 4], [-6, -40, 7], [-47, -74, 4]]);   // second row: coasts and corners the first circles missed (south-east Alaska, Baja, Florida and the Atlantic seaboard, Labrador, the isthmus, Ecuador, north-east Brazil, the Chilean channels)
wave(6,    [10, -66],  8,   1, { EAS: .56, ANE: .34, NEA: .02 },     [[20, -74, 7]]);
wave(11,   [53, 12],   6,   1, { WEH: .5, ANE: .33, NEA: .02 },      [[62, 13, 7.5], [65, 26, 6], [60, 40, 9]]);
wave(19,   [47, 128],  4,   .8, { EAS: .78, ANE: .1, NEA: .02 },     [[55, 107, 8], [60, 112, 13], [64, 135, 11], [52, 128, 8]]);   // East Asian-related peoples replace the Ancient North Siberians

// Farming. Iranian-related ancestry reaches South Asia before farming does, so it is not drawn as a farmers' route.
wave(11.6, [36, 39],   6,   .9,  { EEF: .85, WEH: .1, NEA: .02 },    [[33, 38, 7], [32, 51, 9], [38.5, 32, 6.5], [42, 44, 5]]);
wave(8.6,  [39, 29],   22,  .75, { EEF: .82, WEH: .14, NEA: .02 },   EUR_CORE.filter(c => c[0] !== 53).concat([[50, 26, 7]]));
wave(6.1,  [49, 2],    10,  .75, { EEF: .82, WEH: .14, NEA: .02 },   [[53, -2, 5]]);
wave(6,    [54, 10],   10,  .4,  { EEF: .82, WEH: .14, NEA: .02 },   [[60, 15, 6]]);
wave(8,    [31, 40],   8,   .6,  { EEF: .8 },                        [[21, 47, 12]]);
wave(7.5,  [31, 33],   10,  .45, { EEF: .9 },                        [[30, -4, 6], [31, 6, 5.5], [29, 21, 7], [27, 31, 4.5]]);
wave(12,   [32, 56],   3,   .38, { EEF: 1 },                         [[28, 68, 7], [23, 77, 10], [14, 78, 6]]);

// Steppe herders
const STEPPE = { ANE: .45, EEF: .3, WEH: .2, NEA: .02 };
wave(5.4,  [49, 46],   20,  .9,  STEPPE,                             [[49, 45, 9]]);
wave(5,    [49, 40],   45,  .45, STEPPE,                             EUR_CORE.concat([[51, 30, 12], [62, 13, 7.5], [65, 26, 6]]));
wave(4.6,  [49, 50],   20,  .6,  STEPPE,                             [[43, 66, 11], [52, 72, 11], [52, 88, 7], [40, 82, 7]]);
wave(3.8,  [40, 66],   14,  .28, STEPPE,                             [[29, 70, 8], [25, 78, 9]]);

// East Asian farmers and Austronesian voyagers
const EASF = { EAS: .96, NEA: .02 };
wave(4.5,  [27, 108],  10,  .88, EASF,                               [[17, 102, 9], [22, 96, 6], [4, 102, 6]]);
wave(4.6,  [24, 121],  14,  .88, EASF,                               [[13, 122.5, 7.5], [0, 114, 8], [-7, 111, 5], [-4, 120, 3.5]]);
wave(4.6,  [24, 121],  14,  .5,  EASF,                               [[-8.5, 119, 4], [-2, 127, 4], [-9, 125, 2.5]]);   // eastern Indonesia keeps much of its Papuan-related ancestry
wave(3.5,  [12, 125],  60,  1,   { EAS: .9, SAH: .08 },              [[13.4, 144.8, 2.2], [7.5, 134.5, 2.2]]);
wave(2.2,  [-9, 160],  60,  1,   { EAS: .75, SAH: .22 },             [[7, 158.2, 2.2], [7.1, 171.2, 2.2], [1.4, 173, 2.2]]);   // central Micronesia: a later stream from the south
const POLY = { EAS: .7, SAH: .27, DEN: .01 };
// Lapita voyagers carried almost no Papuan ancestry; it followed them out a few centuries later
wave(3.1,  [-5, 150],  120, 1,   { EAS: .93, SAH: .04 },             [[-16, 167.5, 3], [-21.3, 165.5, 2.5], [-17.8, 178, 2.5], [-21.2, -175.2, 2.2], [-13.8, -172, 2.2]]);
wave(2.5,  [-5, 150],  60,  .85, { SAH: .86, EAS: .08, DEN: .04 },   [[-16, 167.5, 3], [-21.3, 165.5, 2.5]]);
wave(2.3,  [-16, 168], 60,  .3,  { SAH: .9, DEN: .04 },              [[-17.8, 178, 2.5], [-21.2, -175.2, 2.2], [-13.8, -172, 2.2]]);
wave(1.1,  [-13.8, -172], 150, 1, POLY,                              [[-21.2, -159.8, 2.2], [-17.6, -149.5, 2.2], [-9.5, -139.8, 2.2], [-27.1, -109.4, 2.2], [20.5, -157, 3.5], [-41.5, 173, 7.5]]);
wave(1.3,  [-16, 47],  40,  1,   { EAS: .4, AFW: .52, SAS: .04 },    [[-19.5, 46.8, 6.2]]);

// Africa: herders from the north-east, then the Bantu expansion
wave(5,    [20, 34],   13,  .4,  { EEF: .7, WEH: .3 },               [[10, 40, 8], [1, 36, 5]]);
wave(4,    [6, 11],    16,  .82, { AFW: .97 },                       [[-2, 19, 11], [-3, 33, 8], [-13, 30, 10], [-21, 31, 7], [-28.5, 29.5, 4.5], [-12, 17, 7]]);
wave(2.2,  [-12, 17],  16,  .5,  { AFW: .97 },                       [[-19, 18, 5]]);
wave(1.6,  [-18, 25],  20,  .3,  { AFW: .97 },                       [[-22, 25, 4.5]]);

// The Arctic, the eastern steppe, Iceland
wave(5,    [66, -166], 90,  1,   { EAS: .45, ANE: .2 },              [[70, -125, 9], [68, -98, 10], [66, -72, 8], [68, -51.5, 3.5], [61.5, -46, 3]]);
wave(2,    [47, 105],  40,  .5,  EASF,                               [[43, 66, 11], [52, 72, 11], [55, 92, 12], [60, 112, 13], [64, 135, 11], [66, 165, 10]]);
const EUR = { EEF: .42, WEH: .3, ANE: .24, NEA: .02 };
wave(1.12, [61, 5],    80,  1,   EUR,                                [[65, -18.5, 3.5]]);

// The last five centuries
wave(.5,   [19, -70],  250, .5,  { EEF: .4, WEH: .28, ANE: .2, AFW: .1 },             [[23, -102, 8], [15, -89, 6.5], [5, -74, 8], [-14, -70, 9], [-30, -64, 12], [-41, -68, 8]]);
wave(.5,   [15, -60],  250, .85, { AFW: .5, EEF: .22, WEH: .15, ANE: .11 },           [[20, -74, 7], [-11, -42, 9], [6, -58, 5]]);
wave(.45,  [-23, -43], 250, .85, { EEF: .32, WEH: .22, ANE: .17, AFW: .22 },           [[-21, -47, 9]]);
wave(.42,  [40, -72],  220, .86, { EEF: .37, WEH: .26, ANE: .21, AFW: .12, NEA: .02 }, [[40, -96, 19], [52, -104, 14], [47, -70, 8]]);
wave(.42,  [57, 60],   300, .6,  EUR,                                [[56, 80, 12], [55, 104, 10], [52, 128, 8]]);
wave(.35,  [-34, 19],  100, .35, EUR,                                [[-32, 22, 5]]);
wave(.23,  [-34, 151], 300, .85, EUR,                                [[-30, 143, 13], [-31, 119, 7], [-41.5, 173, 7.5], [-42, 146.5, 3]]);

/* Routes drawn as moving arcs: [from ka, to ka, component, lift, [[lat,lon]...]] */
const ARCS = [
  [1900, 1790, 'ERE', 0, [[5, 38], [14, 41], [24, 38], [31, 36], [37, 40], [41.3, 44.3]]],
  [1790, 1500, 'ERE', 0, [[41, 46], [35, 58], [28, 72], [24, 90], [26, 102], [34, 110], [40, 115]]],
  [1650, 1480, 'ERE', 0, [[22, 100], [12, 101], [3, 103], [-7, 110]]],
  [1500, 1380, 'ERE', 0, [[35, 36], [40, 28], [43, 14], [43, 3], [38, -3]]],
  [700, 590, 'HEI', 0, [[14, 38], [27, 33], [33, 37], [40, 28], [47, 12], [50, 2]]],
  [660, 570, 'HEI', 0, [[34, 40], [38, 58], [44, 76], [42, 96], [37, 110]]],
  [245, 205, 'AFE', 0, [[12, 38], [24, 34], [32, 36], [39, 30], [43, 20]]],
  [66, 58, 'AFE', 0, [[8, 39], [12.5, 43.5], [18, 47], [27, 47], [33, 42]]],
  [50.5, 49.3, 'SAS', 0, [[30, 52], [26, 64], [20, 74], [14, 80], [20, 92], [14, 100], [2, 103], [-7, 112]]],
  [50.3, 48.3, 'SAH', .02, [[-8, 116], [-8, 126], [-6, 134], [-14, 134], [-27, 134]]],
  [46.5, 42, 'EAS', 0, [[16, 104], [25, 110], [34, 113], [38, 125], [36, 138]]],
  [47.5, 42, 'WEH', 0, [[36, 37], [40, 29], [45, 18], [48, 5], [41, -3]]],
  [45.5, 40, 'ANE', 0, [[36, 58], [43, 66], [52, 80], [56, 100], [62, 125]]],
  [24, 20.5, 'ANE', 0, [[56, 108], [62, 135], [66, 165]]],
  [24, 20.5, 'EAS', 0, [[40, 118], [52, 135], [61, 158], [66, 170]]],
  [17.7, 14.5, 'EAS', .02, [[65, -168], [60, -148], [50, -126], [35, -112], [18, -97], [5, -76], [-15, -70], [-35, -68], [-52, -70]]],
  [8.6, 7.2, 'EEF', 0, [[38, 32], [41, 24], [46, 16], [49, 5], [52, -1]]],
  [8.4, 7.4, 'EEF', .02, [[37, 30], [38, 15], [40, 0]]],
  [5, 4, 'ANE', 0, [[48, 44], [50, 28], [51, 12], [47, 2]]],
  [4.4, 3.5, 'ANE', 0, [[48, 50], [42, 64], [34, 70], [27, 76]]],
  [4.8, 3.6, 'EAS', .03, [[24, 121], [15, 121], [5, 120], [-3, 126], [-5, 146]]],
  [3.5, 3.1, 'EAS', .05, [[12, 124], [13.4, 144.8]]],
  [3.1, 2.75, 'EAS', .05, [[-5, 150], [-10, 161], [-16, 168], [-18, 178], [-14, -172]]],
  [4, 2.5, 'AFW', 0, [[6, 11], [0, 16], [-4, 26], [-2, 33]]],
  [3.4, 1.9, 'AFW', 0, [[3, 12], [-6, 14], [-13, 16], [-20, 18]]],
  [2.6, 1.5, 'AFW', 0, [[-4, 26], [-14, 28], [-22, 30], [-29, 29]]],
  [1.4, 1.2, 'EAS', .06, [[-3, 110], [-6, 85], [-12, 60], [-18, 48]]],
  [1.35, 1.2, 'AFW', .03, [[-12, 39], [-17, 45]]],
  [1.1, .78, 'EAS', .06, [[-14, -172], [-17.5, -149.5], [-27, -109.4]]],
  [1.0, .8, 'EAS', .06, [[-17.5, -149.5], [20.5, -157]]],
  [.98, .78, 'EAS', .06, [[-21, -160], [-41, 174]]],
  [.86, .76, 'ANE', .06, [[2, -79], [-9.5, -139.8]]],
  [.5, .3, 'WEH', .06, [[40, -8], [28, -25], [19, -66]]],
  [.5, .3, 'AFW', .06, [[6, 2], [0, -20], [-10, -36]]],
  [.42, .25, 'WEH', .06, [[50, -4], [46, -40], [41, -72]]],
  [.46, .28, 'AFW', .06, [[8, -13], [14, -40], [18, -72]]],
  [.24, .12, 'WEH', .06, [[36, -6], [-34, 18], [-38, 80], [-34, 138]]],
];

/* Moments named on the globe and in the header: [ka, lat, lon, text] (lat null = header only) */
const EVENTS = [
  [2000, -2, 36, 'Homo habilis, Homo erectus and Paranthropus'],
  [1999, null, 0, 'Several kinds of hominin share Africa'],
  [1820, 41.3, 44.3, 'Homo erectus reaches the Caucasus'],
  [1620, 34, 109, 'Homo erectus across Asia'],
  [1390, 38, -3, 'First people in Europe'],
  [1050, null, 0, 'Across the sea to Flores'],
  [800, 9, 40, 'Larger-brained humans appear'],
  [690, 32, 36, 'A second wave into Eurasia'],
  [600, 39, 60, 'Newcomers meet Homo erectus'],
  [510, 47, 55, 'Neanderthals and Denisovans part ways'],
  [300, 3, 24, 'Homo sapiens: many African lineages'],
  [299.9, 47, 12, 'Neanderthals'],
  [299.8, 38, 100, 'Denisovans'],
  [299.7, null, 0, 'One species in the making, among other humans'],
  [235, 39, 30, 'Early Homo sapiens × Neanderthals'],
  [125, 32, 36, 'Homo sapiens in the Levant, for a time'],
  [65, 14, 45, 'Out of Africa'],
  [51, 34, 42, 'Neanderthal admixture'],
  [50, -4, 127, 'Denisovan admixture, on the way to Sahul'],
  [41, 39, -4, 'The last Neanderthals'],
  [24, 65, 172, 'East Asian × North Eurasian: the first Americans'],
  [16.5, 44, -110, 'Into the Americas (perhaps far earlier)'],
  [11.6, 36, 39, 'First farmers'],
  [8.2, 46, 14, 'Farmers × hunter-gatherers'],
  [5, 49, 38, 'Steppe herders move west and south'],
  [3.0, -15, 170, 'Lapita voyagers reach Remote Oceania'],
  [2.45, -16, 168, 'Papuan ancestry follows'],
  [2.3, -8, 27, 'Bantu expansion'],
  [1.3, -19, 47, 'Madagascar: Borneo × East Africa'],
  [1.0, -17, -150, 'Polynesia settled'],
  [.8, 0, -84, 'Polynesian × Native American contact'],
  [.5, 18, -52, 'Atlantic crossings: three continents meet'],
  [.03, null, 0, 'Today: every one of us is a mosaic'],
];

/* Pacing: [seconds, ka]. Time slows as it nears the present: 2 Ma to 300 ka, 300 ka to 12 ka and the last 12,000 years
   each get roughly a third of the loop. */
const TK = [[0, 2000], [5, 1800], [10, 1500], [13, 1300], [17, 1000], [21, 700], [26, 430], [29, 300], [33, 200], [36, 100],
  [40, 66], [45, 52], [53, 47], [60, 43], [66, 39.5], [70, 26], [74, 22], [77, 16.5], [83, 12.5], [88, 11.6],
  [92, 8.8], [98, 5.6], [104, 4.2], [108, 3.4], [113, 2.7], [117, 2.2], [122, 1.35], [129, 1.15], [134, .7], [138, .52], [146, 0]];
const S_NOW = 146, S_END = 154, SPEED = 1.2;   // script seconds, and script seconds per real second
/* Camera: [seconds, centre longitude (continuous), centre latitude] */
const CAM = [[0, 25, 0], [5, 40, 18], [9, 90, 15], [13, 15, 38], [17, 22, 22], [20, 30, 8], [23, 42, 35], [26, 65, 38], [29, 18, 4],
  [32, 25, 30], [36, 30, 15], [40, 30, 8], [45, 45, 20], [49, 75, 15], [53, 105, 0], [57, 125, -12], [60, 110, 25], [64, 45, 45], [66, 60, 50],
  [70, 120, 55], [74, 175, 58], [77, 215, 50], [80, 255, 25], [83, 285, -5], [88, 390, 32], [92, 378, 42], [98, 385, 45], [101, 400, 42],
  [104, 430, 30], [108, 500, -5], [112, 520, -10], [118, 385, -5], [122, 400, -12], [129, 560, -8], [134, 575, -10], [138, 665, 18], [146, 690, 20], [154, 745, 0]];

function kaAt(s) {
  if (s >= S_NOW) return 0;
  let i = 1; while (TK[i][0] < s) i++;
  const a = TK[i - 1], b = TK[i];
  return a[1] + (b[1] - a[1]) * (s - a[0]) / (b[0] - a[0]);
}
function sOf(ka) {
  if (ka >= TK[0][1]) return 0; if (ka <= 0) return S_NOW;
  let i = 1; while (TK[i][1] > ka) i++;
  const a = TK[i - 1], b = TK[i];
  return a[0] + (b[0] - a[0]) * (a[1] - ka) / (a[1] - b[1]);
}
function camAt(s, c) {   // Catmull-Rom through the camera keys
  let i = 1; while (i < CAM.length - 1 && CAM[i][0] < s) i++;
  const p1 = CAM[i - 1], p2 = CAM[i], p0 = CAM[i - 2] || p1, p3 = CAM[i + 1] || p2;
  const h = p2[0] - p1[0], t = clamp((s - p1[0]) / h, 0, 1);
  const m1 = p0 === p1 ? (p2[c] - p1[c]) / h : ((p2[c] - p1[c]) / h + (p1[c] - p0[c]) / (p1[0] - p0[0])) / 2;
  const m2 = p3 === p2 ? (p2[c] - p1[c]) / h : ((p3[c] - p2[c]) / (p3[0] - p2[0]) + (p2[c] - p1[c]) / h) / 2;
  const t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * p1[c] + (t3 - 2 * t2 + t) * h * m1 + (-2 * t3 + 3 * t2) * p2[c] + (t3 - t2) * h * m2;
}

/* ------------------------------------------------------------------ land dots */
const MW = 360, MH = 180;
const MASK = atob('AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP//4AAH///AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA////B//////7eAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAfDf/4////////wAAAAAAAAAAAMAAAAAHgAAAAAAAAAAAAAAAAAAAAAAAAAAAf//4Af//////8AAAAA7ngAAAAAAAAAAD8AAAAAAAAAAAAAAAAAAAAAAAAABzH3/w////////4AAAAAX0AAAAAAAAAAAAD4AAAAAAAAAAAAAAAAAAAAAAAIAAAP/AP///////8AAAAAHAAAAAAAAAAAAAAYAAAAAAAAAAAAAAAAAAAAABpCAM2OGAH///////4AAAAAAAAAAAAAA4AAAAB/8AAAAAAAAAAAAAAAAAAAAAD/wMz78AAAP/////8AAAAAAAAAAAADwAAAA///+AAAB/AAAAAAAAAAAAAAACAAAAAAAAAAH/////8AAAAAAAAAAAAOAAAAH///wAAAAAAAAAAAAAAAAAAAAP8AIceM7AAAD/////wAAAAAAAAAAAA4AAAH////v8CAAAAAAAAAAAAAAAAAAfP+4eQ54wAAB/////gAAAAAAAAAAABwAHgH///////4APgAAAAAAAAAAAAAAOP/4Ew//9AABf////wAAAAAAAAAAADwAPJ9///////4kP/AAAAAAAAP8AAAAAH/+A8P//4AAn///+wAAAAAAA/AAAAAAfv/////////////8AAAAAB///+A/WD//COBwP8AAn////AAAAAAA//4AAAAcPv/////////////89n8wAP///////+AYDPzwD8AAH///gAAAAAAH///wABf/3m/////////////////+AD////////+///3wY/wA///4AAAAAAAH///+I////P//////////////////4E//////8f////9gDv8Af//gAAAAAAAf//88P///+f/////////////////Dwf//////4/////6AD+YAf/wAAP8AAAA/8f+D///////////////////////AgAf///////////zwz/gAP/gAAP4AAAB/4/+P//////////////////////8AAA//////////f+CAA/gAH/gAAAAAAAP/j/////////////////////////+AAH///////////4AgAGAAD/AAAAAAAAf/H/////////////////////////6AAP///////8f//wAA/AAAB+AAAAAAAB/+D/O////////////////////jP+AAAH/9z////////gAA/wAAAGAAAAAAAB//D5n///////////////////+A/YAAAA/wAB////9//gAA/wQAAAAAAAAAAA//gT///////////////////+cBgAAAAABwAAf//////4AA/94AAAAAAAAAQA5+A7/3////////////////4AAHAAAAAACIAAP//////4AAf/8AAAAAAAAA8AA+C///////////////////wAAfgAAAAAMAAAD///////wAP/+AAAAAAAAA4AMcH///////////////////AAA/gAAAAAAAAAB///////8Af//AAAAAAAAAcANAH//////////////v///8AAA/AAAAAAAAAAAP///////x///wAAAAAAAHGAEDv//////////////v///+AAA8AAAAAAAAAABP////r//x///8AAAAAAAPHAf///////////////+f////6AA8AAAAAAAAAAAH////5//x///8AAAAAAAPPx////////////////9/////6AAwAAAAAAAAAAAD///////9///8AAAAAAAAPj//////////////////////6AAAAAAAAAAAAAAD///////////EAAAAAAAAAP//////////////////////zAAAAAAAAAAAAAAA/////////8AMAAAAAAAAA///////////////////////zAAAAAAAAAAAAAAAf/////j///gfAAAAAAAAP///////////////////////yAAAAAAAAAAAAAAAP////+B///gCgAAAAAAAH///////////////////////iAAAAAAAAAAAAAAAP/////////xAAAAAAAAAD/////uP/x///3//////////AAAAAAAAAAAAAAAAP/////5D//eAAAAAAAAAB//P//GP/D+////////////+AAAAAAAAAAAAAAAAP/////zn/8wAAAAAAAAAB//H/+AP+H+////////////8CAAAAAAAAAAAAAAAP/////zuPwAAAAAAAAADD9jj/8AD+H/////////////4HgAAAAAAAAAAAAAAP/////zx/gAAAAAAAAAH/4Bwf8AA/B///+////////+AKAAAAAAAAAAAAAAAP/v////v/gAAAAAAAAAH/wAcP8PB/g////////////8AAAAAAAAAAAAAAAAAP///////8AAAAAAAAAAH/AMGPJ///x///////////v4AMAAAAAAAAAAAAAAAP///////8AAAAAAAAAAH/AICOP///h//////////+BwAMAAAAAAAAAAAAAAAH///////4AAAAAAAAAAH/AAAHH///g//////////8BwAIAAAAAAAAAAAAAAAD///////wAAAAAAAAAAH8AAYCH///w//////////+wYAYAAAAAAAAAAAAAAAD///////wAAAAAAAAAAAgf+AABM//////////////gYD4AAAAAAAAAAAAAAAB///////wAAAAAAAAAAAh/+AAAA//////////////AYPwAAAAAAAAAAAAAAAA///////gAAAAAAAAAAA//8AAAA//////////////AA2AAAAAAAAAAAAAAAAAP/////+AAAAAAAAAAAD//+AAAB//////////////gCwAAAAAAAAAAAAAAAAAH/////8AAAAAAAAAAAH///4GAB//////////////gDAAAAAAAAAAAAAAAAAAC/////4AAAAAAAAAAAP///8PwD//////////////wAAAAAAAAAAAAAAAAAAACf////wAAAAAAAAAAAP////v////////////////gAAAAAAAAAAAAAAAAAAABP//hAYAAAAAAAAAAAP/////////H///////////wAAAAAAAAAAAAAAAAAAAAv/+AAYAAAAAAAAAAAf/////////H///////////gAAAAAAAAAAAAAAAAAAAAz/+AAcAAAAAAAAAAB///////8//h///////////gAAAAAAAAAAAAAAAAAAAAR/+AAMAAAAAAAAAAD///////8//wH//////////AAAAAAAAAAAAAAAAAAAAAJ/+AAEAAAAAAAAAAH///////+f/wB/////////+AAAAAAAAAAAAAAAAAAAAAI/8AAAAAAAAAAAAAH///////+P/4YAf///////8QAAAAAAAAAAAAAAAAAAAAAf8AAAAAAAAAAAAAP///////+H//+AP///////4gAAAAAAAAAAAAAAAAAAAAAP8AAuAAAAAAAAAAP////////H///AD///v///AAAAAAAAAAAAAAAAAAAAAAAH8AABgAAAAAAAAAf////////n//+ADf/4P//YAAAAAAAAAAAAAAAAAAAAAAAH+A4AYAAAAAAAAAP////////j//8AAf/4H/8AAAAAAAAAAAAAAAAgAAAAAAAH/BwABwAAAAAAAAP////////h//8AAf/gD/8YAAAAAAAAAAAAAAAAAAAAAAAB/nwAAwAAAAAAAAP////////x//4AAf/AD/8QAAAAAAAAAAAAAAAAAAAAAAAAf/wAAAAAAAAAAAP////////4//gAAf+AB/+AAwAAAAAAAAAAAAAAAAAAAAAAH/gAAAAAAAAAAAP////////4f+AAAf8ADf/AAwAAAAAAAAAAAAAAAAAAAAAAAH/AAAAAAAAAAAf////////8f8AAAPwAAP/gAgAAAAAAAAAAAAAAAAAAAAAAAD/gAAAAAAAAAAf////////+fgAAAPwAAP/gAQAAAAAAAAAAAAAAAAAAAAAAAAfAAAAAAAAAAAf/////////cAAAAHwAAN/gAEAAAAAAAAAAAAAAAAAAAAAAAAHAAAAAAAAAAAP/////////gAAAAHwAAE/gAAAAAAAAAAAAAAAAAAAAAAAAAABABIAAAAAAAAH/////////gIAAADwAAEfgAIAAAAAAAAAAAAAAAAAAAAAAAADgH9IAAAAAAAD/////////34AAADgAAIOAAAAAAAAAAAAAAAAAAAAAAAAAAAAgPf+AAAAAAAB//////////4AAADgAAIEAAAAAAAAAAAAAAAAAAAAAAAAAAAAc///AAAAAAAB//////////wAAABIAAMAAABAAAAAAAAAAAAAAAAAAAAAAAAAE///gAAAAAAA//////////wAAAAMAAEAAADAAAAAAAAAAAAAAAAAAAAAAAAAAf//wAAAAAAAf/7///////gAAAAMAADAAECAAAAAAAAAAAAAAAAAAAAAAAAAAf///gAAAAAAP/B///////gAAAAAAADgAOAAAAAAAAAAAAAAAAAAAAAAAAAAAf///wAAAAAAAAAn//////AAAAAAAAxgA8AAAAAAAAAAAAAAAAAAAAAAAAAAAf///4AAAAAAAAAD/////+AAAAAAAAZgB8AAAAAAAAAAAAAAAAAAAAAAAAAAA////4AAAAAAAAAD/////8AAAAAAAAMwH8AAAAAAAAAAAAAAAAAAAAAAAAAAB////8AAAAAAAAAD/////wAAAAAAAAHAf8AAAAAAAAAAAAAAAAAAAAAAAAAAD////8AAAAAAAAAD/////gAAAAAAAAHgf8EAAAAAAAAAAAAAAAAAAAAAAAAAD////+AAAAAAAAAH///z/AAAAAAAAADgf4AAgAAAAAAAAAAAAAAAAAAAAAAAH/////4AAAAAAAAH///z/AAAAAAAAABwP5wAwAAAAAAAAAAAAAAAAAAAAAAAD/////+AAAAAAAAD////8AAAAAAAAAB8PxwATwAAAAAAAAAAAAAAAAAAAAAAD//////4AAAAAAAB////8AAAAAAAAAA8AxQAf+AAAAAAAAAAAAAAAAAAAAAAH//////8AAAAAAAA//+/4AAAAAAAAAAcAAIAD/gAAAAAAAAAAAAAAAAAAAAAH///////gAAAAAAA//+/4AAAAAAAAAAIAAAAA/wAAAAAAAAAAAAAAAAAAAAAD///////gAAAAAAAf///4AAAAAAAAAADgAAAAf4AAAAAAAAAAAAAAAAAAAAAB///////gAAAAAAAf///4AAAAAAAAAAA+AAAA/4AAAAAAAAAAAAAAAAAAAAAB///////gAAAAAAAf///4AAAAAAAAAAAAEgAAOMAAAAAAAAAAAAAAAAAAAAAA///////AAAAAAAAf///8AAAAAAAAAAAAACAAAGAAAAAAAAAAAAAAAAAAAAAA//////+AAAAAAAAP///8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAf/////+AAAAAAAAP//98AAAAAAAAAAAAAAAACAAAAAAAAAAAAAAAAAAAAAAAf/////8AAAAAAAAf//98AAAAAAAAAAAAAAB8CAAAAAAAAAAAAAAAAAAAAAAAP/////4AAAAAAAAf///+AwAAAAAAAAAAAAD8CAAAAAAAAAAAAAAAAAAAAAAAP/////4AAAAAAAA////+AwAAAAAAAAAAAAz8DgAAAAAAAAAAAAAAAAAAAAAAH3////4AAAAAAAA////8BwAAAAAAAAAAAB/8DgAAAAAAAAAAAAAAAAAAAAAAB/////4AAAAAAAA////8PwAAAAAAAAAAAD//HwAAAAAAAAAAAAAAAAAAAAAAAf////4AAAAAAAA////gPgAAAAAAAAAAAP//3wAAAAAAAAAAAAAAAAAAAAAAAP////wAAAAAAAA////gPgAAAAAAAAAAAP///wAAAAAAAAAAAAAAAAAAAAAAAP////wAAAAAAAAf//+APgAAAAAAAAAAAf///4AAAAAAAAAAAAAAAAAAAAAAAP////wAAAAAAAAf//+APgAAAAAAAAAAD////+AAAAAAAAAAAAAAAAAAAAAAAP////gAAAAAAAAP//+APAAAAAAAAAAAf////+AAAAAAAAAAAAAAAAAAAAAAAP////AAAAAAAAAP//+AfAAAAAAAAAAA//////AAAAAAAAAAAAAAAAAAAAAAAP///4AAAAAAAAAH//+APAAAAAAAAAAA//////gAAAAAAAAAAAAAAAAAAAAAAP///gAAAAAAAAAH//+AOAAAAAAAAAAA//////wAAAAAAAAAAAAAAAAAAAAAAf///AAAAAAAAAAH//4AAAAAAAAAAAAA//////4AAAAAAAAAAAAAAAAAAAAAAf//+AAAAAAAAAAH//4AAAAAAAAAAAAA//////4AAAAAAAAAAAAAAAAAAAAAAf//+AAAAAAAAAAH//4AAAAAAAAAAAAA//////4AAAAAAAAAAAAAAAAAAAAAAf//+AAAAAAAAAAD//wAAAAAAAAAAAAA//////8AAAAAAAAAAAAAAAAAAAAAAf//8AAAAAAAAAAB//gAAAAAAAAAAAAAf/////4AAAAAAAAAAAAAAAAAAAAAA///4AAAAAAAAAAB//gAAAAAAAAAAAAAf/////4AAAAAAAAAAAAAAAAAAAAAAf//wAAAAAAAAAAA//AAAAAAAAAAAAAAP/////4AAAAAAAAAAAAAAAAAAAAAAf//gAAAAAAAAAAA/8AAAAAAAAAAAAAAP+AP//wAAAAAAAAAAAAAAAAAAAAAA///gAAAAAAAAAAA/4AAAAAAAAAAAAAAf8AG//gAAAAAAAAAAAAAAAAAAAAAA//3AAAAAAAAAAAAAAAAAAAAAAAAAAAAOAAA//gAAAAAAAAAAAAAAAAAAAAAB//4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAf/AAAAAAAAAAAAAAAAAAAAAAB//4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP/AAAAAAAAAAAAAAAAAAAAAAB//4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP/AAAAQAAAAAAAAAAAAAAAAAB//gAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABIAAAAcAAAAAAAAAAAAAAAAAB/8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4AAAAAAAAAAAAAAAAAD/8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAD/gAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAcAAADAAAAAAAAAAAAAAAAAAB/gAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAcAAAHAAAAAAAAAAAAAAAAAAB/gAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOAAAAAAAAAAAAAAAAAAD/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4AAAAAAAAAAAAAAAAAAD+AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB4AAAAAAAAAAAAAAAAAAH+AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgAAAAAAAAAAAAAAAAAAD/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAH+AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAH8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAH4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABsAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOAAAAAAAAAAAAAAAAAAAAAAAAABwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/AAAAAAAAAAAAAAAAAAH4AAAD+B/+HgHD/AAAAAAAAAAAAAAAAAAAAAAAAAB+AAAAAAAAAAAAAAAAAD//gAAD//////////AAAAAAAAAAAAAAAAAAAAAAAAB+AAAAAAAAAAAAAAAAB////8w////////////0AAAAAAAAAAAAAAAAAAAAABz+AAAAAAAAABAAMAA+D///////////////////8AAAAAAAAAAAAAAAAAAAAD/+AAAAAAAAB///////////////////////////+gAAAAAAAAAAAAAAAAAAAH//AAAAAAAA//////////////////////////////wAAAAAAAAAAAAAB/gAAB//AAAAAAAP//////////////////////////////wAAAAAAAAABgAAB//+H///AAAAAAD//////////////////////////////8AAAAAAAAAB///4Af/////+AAAAAAf//////////////////////////////4AAAAAAAAH/////////////gAAAAD///////////////////////////////gAAAAAAA///////////////+AAAAf///////////////////////////////gAAAAAD//////////////////AAf////////////////////////////////x+A//z/////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////');   // 1° land mask, 1 bit per cell, made from vendor/img/earth-water.png
const isLand = (lat, lon) => {
  const col = ((Math.floor(lon + 180) % MW) + MW) % MW, row = clamp(Math.floor(90 - lat), 0, MH - 1), i = row * MW + col;
  return (MASK.charCodeAt(i >> 3) >> (7 - (i & 7))) & 1;
};
const ISLANDS = [[20.8, -156.5], [19.6, -155.5], [21.4, -158], [-13.8, -172], [-13.5, -172.7], [-21.2, -175.2], [-17.8, 178], [-17.6, -149.5],
  [-9.5, -139.8], [-27.1, -109.4], [-21.2, -159.8], [-16, 167.5], [-15.2, 167], [-21.3, 165.5], [-9.5, 160], [13.4, 144.8], [7.5, 134.5],
  [7, 158.2], [7.1, 171.2], [1.4, 173], [11.8, 92.8], [-8.5, 121], [-9, 125], [1, 128], [-5.5, 151]];
const dots = [];
{
  const N = 24000, GA = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < N; i++) {
    const y = 1 - 2 * (i + .5) / N, lat = Math.asin(y) / D2R;
    let lon = ((i * GA) % TAU) / D2R; if (lon > 180) lon -= 360;
    if (lat > -60 && isLand(lat, lon)) dots.push(vec(lat, lon));
  }
  for (const [la, lo] of ISLANDS) dots.push(vec(la, lo));
}
const ND = dots.length;
const PXa = new Float32Array(ND), PYa = new Float32Array(ND), PZa = new Float32Array(ND);
const U1 = new Float32Array(ND), U2 = new Float32Array(ND);
let seed = 20261122;
const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
dots.forEach((d, i) => { PXa[i] = d[0]; PYa[i] = d[1]; PZa[i] = d[2]; U1[i] = rnd(); U2[i] = rnd(); });

// For every dot, the waves that reach it, earliest first
const evS = new Int32Array(ND + 1);
let evA, evW, evR, evM;
{
  const A = [], Wt = [], Rm = [], Mx = [];
  const cc = WAVES.map(w => w.circles.map(c => ({ v: vec(c[0], c[1]), r: c[2] * D2R, soft: Math.min(4, c[2] * .4) * D2R })));
  // The dots within 4° of each dot. A wave's range thins out toward land it does not reach, but not toward the sea: where a
  // circle's rim lies offshore the coast is as fully peopled as the interior. (Measured from the rim alone, every coast near
  // the edge of a circle stayed grey: the Pacific shore of the Americas, Baja, Florida, north-east Brazil.)
  const NB_R = 4 * D2R, cosNB = Math.cos(NB_R), nbOf = dots.map(() => []), latOf = dots.map(p => Math.asin(p[1]));
  for (let i = 0; i < ND; i++) { const p = dots[i], la = latOf[i]; for (let j = i + 1; j < ND; j++) { if (Math.abs(latOf[j] - la) > NB_R) continue; const q = dots[j], dp = p[0] * q[0] + p[1] * q[1] + p[2] * q[2]; if (dp > cosNB) { const g = Math.acos(Math.min(1, dp)); nbOf[i].push(j, g); nbOf[j].push(i, g); } } }
  const edges = WAVES.map((w, wi) => {
    const raw = new Float32Array(ND), soft = new Float32Array(ND);
    for (let i = 0; i < ND; i++) {
      const p = dots[i];
      for (const c of cc[wi]) {
        const d = Math.acos(clamp(p[0] * c.v[0] + p[1] * c.v[1] + p[2] * c.v[2], -1, 1));
        if (d < c.r) { const e = sm((c.r - d) / c.soft); if (e > raw[i]) { raw[i] = e; soft[i] = c.soft; } }
      }
    }
    const out = Float32Array.from(raw);
    for (let i = 0; i < ND; i++) {
      if (raw[i] <= 0 || raw[i] >= 1) continue;
      let near = soft[i]; const nb = nbOf[i];
      for (let q = 0; q < nb.length; q += 2) if (raw[nb[q]] <= 0 && nb[q + 1] < near) near = nb[q + 1]; // nearest land the wave does not reach
      out[i] = Math.max(raw[i], sm(near / soft[i]));
    }
    return out;
  });
  for (let i = 0; i < ND; i++) {
    const p = dots[i], list = [];
    WAVES.forEach((w, wi) => {
      const edge = edges[wi][i];
      if (edge <= 0) return;
      let arr = EVER;
      if (w.t0 !== EVER) {
        const lag = Math.acos(clamp(p[0] * w.o[0] + p[1] * w.o[1] + p[2] * w.o[2], -1, 1)) / D2R / w.speed;
        arr = w.t0 - lag * (1 + rnd() * .15) - rnd() * .01 * w.t0;
      }
      list.push({ arr, w: w.f * edge, m: w.m, ramp: w.t0 > 300 ? .04 * w.t0 : clamp(.025 * w.t0, .1, 1.5), o: wi });
    });
    list.sort((a, b) => a.arr === b.arr ? a.o - b.o : b.arr - a.arr);
    evS[i] = A.length;
    for (const e of list) { A.push(e.arr); Wt.push(e.w); Rm.push(e.ramp); Mx.push(e.m); }
  }
  evS[ND] = A.length;
  evA = Float32Array.from(A); evW = Float32Array.from(Wt); evR = Float32Array.from(Rm); evM = Int16Array.from(Mx);
  for (const f of FADES) {
    const cs = f.circles.map(c => ({ v: vec(c[0], c[1]), cos: Math.cos(c[2] * D2R) }));
    f.ki = CI[f.k];
    f.on = Uint8Array.from(dots, p => cs.some(c => p[0] * c.v[0] + p[1] * c.v[1] + p[2] * c.v[2] > c.cos) ? 1 : 0);
  }
}

const comp = new Int8Array(ND).fill(-1), flash = new Float32Array(ND), tally = new Float32Array(K);
const anc = new Float32Array(K), boost = new Float32Array(K);
let quiet = 3;   // frames during which colour changes do not sparkle (after a jump in time)
function compute(T) {
  tally.fill(0);
  for (let i = 0; i < ND; i++) {
    anc.fill(0);
    for (let e = evS[i], e1 = evS[i + 1]; e < e1; e++) {
      const arr = evA[e]; let w = evW[e];
      if (arr !== EVER) { if (arr <= T) break; w *= sm((arr - T) / evR[e]); }
      const m = MIX[evM[e]], q = 1 - w;
      for (let k = 0; k < K; k++) anc[k] = anc[k] * q + m[k] * w;
    }
    for (const f of FADES) if (T < f.from && f.on[i]) anc[f.ki] *= sm((T - f.to) / (f.from - f.to));
    // each dot shows one ancestry, drawn in proportion (minor ones enlarged a little: a 2% share shows as about 3%)
    let S = 0, B = 0;
    for (let k = 0; k < K; k++) { const a = anc[k]; S += a; const b = a > 0 ? Math.pow(a, .9) : 0; boost[k] = b; B += b; }
    let c = -1;
    if (U1[i] < S) {
      const t = U2[i] * B; let acc = 0;
      for (let k = 0; k < K; k++) { if (boost[k] > 0) { acc += boost[k]; c = k; if (t < acc) break; } }
    }
    if (c !== comp[i]) { if (!quiet && c >= 0) flash[i] = 1; comp[i] = c; }
    if (c >= 0) tally[c]++;
  }
  if (quiet) quiet--;
}

/* ------------------------------------------------------------------ arcs, graticule, events */
function buildLine(pts, step) {
  const out = []; const vs = pts.map(p => vec(p[0], p[1])); let total = 0; const angs = [];
  for (let i = 0; i < vs.length - 1; i++) { const a = vs[i], b = vs[i + 1]; const g = Math.acos(clamp(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1, 1)); angs.push(g); total += g; }
  let acc = 0;
  for (let i = 0; i < vs.length - 1; i++) {
    const a = vs[i], b = vs[i + 1], g = angs[i], n = Math.max(2, Math.ceil(g / (step * D2R))), sg = Math.sin(g) || 1;
    for (let j = i ? 1 : 0; j <= n; j++) {
      const t = j / n, ka_ = Math.sin((1 - t) * g) / sg, kb = Math.sin(t * g) / sg;
      out.push([a[0] * ka_ + b[0] * kb, a[1] * ka_ + b[1] * kb, a[2] * ka_ + b[2] * kb, (acc + g * t) / total]);
    }
    acc += g;
  }
  return out;
}
const hexRGB = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const arcs = ARCS.map(a => ({ s0: sOf(a[0]), s1: sOf(a[1]), rgb: hexRGB(COMPS[CI[a[2]]][2]).join(','), lift: a[3], pts: buildLine(a[4], 2) }));
const grat = [];
for (let lon = -180; lon < 180; lon += 30) { const l = []; for (let lat = -84; lat <= 84; lat += 4) l.push(vec(lat, lon)); grat.push(l); }
for (let lat = -60; lat <= 60; lat += 30) { const l = []; for (let lon = -180; lon <= 180; lon += 4) l.push(vec(lat, lon)); grat.push(l); }

const fmtDate = ka => {
  const y = ka * 1000; if (y < 30) return T('Today');
  const r = y >= 400000 ? 10000 : y >= 100000 ? 5000 : y >= 20000 ? 1000 : y >= 2000 ? 100 : y >= 300 ? 50 : 10, n = Math.round(y / r) * r;
  return (window.I18n && I18n.ago(n)) || T('{n} years ago', { n: n.toLocaleString('en-US') });
};
const events = EVENTS.map(e => ({ ka: e[0], s: sOf(e[0]), v: e[1] === null ? null : vec(e[1], e[2]), t: T(e[3]), d: fmtDate(e[0]) }));

/* ------------------------------------------------------------------ canvas */
let host = null, cv = null, ctx = null, getLeft = () => 0, getTs = () => 1;
let W = 0, H = 0, cx = 0, cy = 0, R = 200, x0 = 0, dotR = 2;
function resize() {
  if (!cv) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  W = host.clientWidth || innerWidth; H = host.clientHeight || innerHeight;
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (W > 820) {
    x0 = getLeft() + 36;
    const aw = W - x0 - (W > 1000 && H > 560 ? 216 : 20);   // keep clear of the legend column when it is shown
    R = Math.max(110, Math.min((H - 150) / 2, aw / 2 - 6)); cx = x0 + aw / 2; cy = H / 2 - 10;
  } else {
    x0 = 0;
    const portrait = H > W;
    R = portrait ? Math.min(W * .38, H * .19) : Math.min(W, H) * .38;
    cx = portrait ? W / 2 : W * .75;
    cy = portrait ? H * .28 : H / 2;
  }
  dotR = R * .0087;
  host.style.setProperty('--ss-x0', x0 + 'px');
  thinLabels();
}
// the timeline's date labels: where the track is too short for all of them, the ends and the major dates are kept and the
// ones that would overlap a kept label are hidden
const TL_KEEP = [0, 9, 3, 1, 5, 7, 2, 4, 6, 8];   // indices into the label list, most wanted first (2M, today, 47k, 1M, ...)
function thinLabels() {
  const box = host && host.querySelector('.ss-tlabels'); if (!box) return;
  const els = [...box.children]; for (const e of els) e.style.visibility = '';
  const rs = els.map(e => e.getBoundingClientRect()); if (!rs.length || !rs[0].width) return;   // not laid out (the timeline is hidden)
  const kept = [];
  for (const i of TL_KEEP) {
    const r = rs[i]; if (!r) continue;
    if (kept.some(k => r.left < k.right + 6 && r.right > k.left - 6)) els[i].style.visibility = 'hidden';
    else kept.push(r);
  }
}

let cl = 1, sl = 0, ct = 1, st = 0, PX = 0, PY = 0, PZ = 0;
function proj(x, y, z, k) {
  const x1 = x * cl - z * sl, z1 = x * sl + z * cl, y2 = y * ct - z1 * st;
  PZ = y * st + z1 * ct; PX = cx + R * k * x1; PY = cy - R * k * y2;
}

const bucket = Array.from({ length: K + 1 }, () => new Float32Array(ND * 3)), bn = new Int32Array(K + 1);
const EMPTY = '#65645f';
function drawGlobe(s, dt) {
  // A flat ground keeps ancestry colours legible at every date.
  ctx.fillStyle = '#090909';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#151515';
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.fill();
  // graticule
  ctx.strokeStyle = 'rgba(200,198,190,.15)'; ctx.lineWidth = 1; ctx.beginPath();
  for (const l of grat) {
    let pen = false;
    for (const p of l) { proj(p[0], p[1], p[2], 1); if (PZ > 0) { pen ? ctx.lineTo(PX, PY) : ctx.moveTo(PX, PY); pen = true; } else pen = false; }
  }
  ctx.stroke();
  // dots, batched by colour
  bn.fill(0);
  const fl = [];
  for (let i = 0; i < ND; i++) {
    proj(PXa[i], PYa[i], PZa[i], 1);
    if (PZ <= .02) continue;
    const b = comp[i] + 1, n = bn[b]++ * 3, B = bucket[b];
    let r = dotR * (.38 + .62 * PZ) * (b ? 1 : .8);
    const f = flash[i];
    if (f > 0) { r *= 1 + .7 * f; fl.push(PX, PY, r, f); flash[i] = Math.max(0, f - dt * 1.8); }
    B[n] = PX; B[n + 1] = PY; B[n + 2] = r;
  }
  for (let b = 0; b <= K; b++) {
    const n = bn[b] * 3, B = bucket[b]; if (!n) continue;
    ctx.fillStyle = b ? COMPS[b - 1][2] : EMPTY; ctx.beginPath();
    for (let j = 0; j < n; j += 3) { ctx.moveTo(B[j] + B[j + 2], B[j + 1]); ctx.arc(B[j], B[j + 1], B[j + 2], 0, TAU); }
    ctx.fill();
  }
  ctx.fillStyle = '#fff';
  for (let j = 0; j < fl.length; j += 4) { ctx.globalAlpha = fl[j + 3] * .55; ctx.beginPath(); ctx.arc(fl[j], fl[j + 1], fl[j + 2] * 1.5, 0, TAU); ctx.fill(); }
  ctx.globalAlpha = 1;
  // shading towards the limb, and the fade between loops
  const veil = reduced ? 0 : Math.max(sm((s - (S_END - 1.4)) / 1.4), 1 - sm(s / 1.2));
  const g3 = ctx.createRadialGradient(cx - R * .25, cy - R * .3, R * .25, cx, cy, R * 1.01);
  g3.addColorStop(0, 'rgba(255,255,255,.04)'); g3.addColorStop(.5, 'rgba(8,8,8,0)'); g3.addColorStop(1, 'rgba(8,8,8,.78)');
  ctx.fillStyle = g3; ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.fill();
  if (veil > 0) { ctx.fillStyle = `rgba(12,12,12,${veil * .5})`; ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.fill(); }
  ctx.strokeStyle = 'rgba(200,198,190,.3)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.stroke();
}

function drawArcs(s) {
  ctx.lineCap = 'round';
  for (const a of arcs) {
    if (s < a.s0 || s > a.s1 + 4) continue;
    const head = clamp((s - a.s0) / (a.s1 - a.s0), 0, 1), life = s <= a.s1 ? 1 : 1 - (s - a.s1) / 4;
    let prev = null;
    for (const p of a.pts) {
      if (p[3] > head) break;
      proj(p[0], p[1], p[2], 1 + a.lift * Math.sin(Math.PI * p[3]));
      const cur = PZ > 0 ? [PX, PY] : null;
      if (prev && cur) {
        const al = life * (.16 + .84 * Math.max(0, 1 - (head - p[3]) / .45)) * clamp(PZ * 3, 0, 1);
        ctx.strokeStyle = `rgba(${a.rgb},${al})`; ctx.lineWidth = 1 + 1.6 * al;
        ctx.beginPath(); ctx.moveTo(prev[0], prev[1]); ctx.lineTo(cur[0], cur[1]); ctx.stroke();
      }
      prev = cur;
    }
    if (prev && s <= a.s1) {
      ctx.fillStyle = `rgba(${a.rgb},.28)`; ctx.beginPath(); ctx.arc(prev[0], prev[1], 6, 0, TAU); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(prev[0], prev[1], 2, 0, TAU); ctx.fill();
    }
  }
}

const SHOW = 5.5;
function drawLabels(s) {
  const ts = getTs(), f1 = `500 ${11.5 * ts}px Inter, system-ui, sans-serif`, f2 = `${10 * ts}px "JetBrains Mono", ui-monospace, monospace`;
  for (const e of events) {
    if (!e.v || s < e.s || s > e.s + SHOW) continue;
    proj(e.v[0], e.v[1], e.v[2], 1);
    const a = sm((s - e.s) / .5) * sm((e.s + SHOW - s) / .8) * clamp((PZ - .1) / .2, 0, 1);
    if (a <= 0) continue;
    const ph = (s * .8) % 1;
    ctx.strokeStyle = `rgba(232,163,61,${a * (1 - ph)})`; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(PX, PY, 4 + ph * 15, 0, TAU); ctx.stroke();
    ctx.fillStyle = `rgba(255,255,255,${a})`; ctx.beginPath(); ctx.arc(PX, PY, 2.4, 0, TAU); ctx.fill();
    let dx = PX - cx, dy = PY - cy; const d = Math.hypot(dx, dy);
    if (d < R * .22) { dx = .6; dy = -.8; } else { dx /= d; dy /= d; }
    ctx.font = f1; const tw = ctx.measureText(e.t).width;
    ctx.font = f2; const dw = ctx.measureText(e.d).width;
    const bw = Math.max(tw, dw) + 18, bh = 39 * ts, ax = PX + dx * 28, ay = PY + dy * 28;
    let bx = dx < -.3 ? ax - bw : dx > .3 ? ax : ax - bw / 2, by = dy < -.3 ? ay - bh : dy > .3 ? ay : ay - bh / 2;
    bx = clamp(bx, x0 + 6, W - bw - 6); by = clamp(by, 6, H - bh - 6);
    ctx.globalAlpha = a;
    ctx.strokeStyle = 'rgba(232,163,61,.7)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(PX + dx * 7, PY + dy * 7); ctx.lineTo(ax, ay); ctx.stroke();
    ctx.fillStyle = '#111111'; ctx.strokeStyle = 'rgba(200,198,190,.28)';
    ctx.beginPath(); ctx.rect(bx, by, bw, bh); ctx.fill(); ctx.stroke();
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#e8a33d'; ctx.fillText(e.d, bx + 9, by + 15 * ts);
    ctx.font = f1; ctx.fillStyle = '#eeece6'; ctx.fillText(e.t, bx + 9, by + 30 * ts);
    ctx.globalAlpha = 1;
  }
}

/* ------------------------------------------------------------------ DOM around the globe */
let dateEl, evEl, ancBars = [], fillEl, headEl, track, pp, legItems = [], legGroups = [];
const legOn = new Uint8Array(K);
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const tlLabel = ka => {
  if (!ka) return T('today');
  if (window.I18n && I18n.lang === 'zh') return (I18n.ago(ka * 1000) || '').replace('年前', '');
  return ka >= 1000 ? ka / 1000 + 'M' : ka + 'k';
};
function build() {
  host.insertAdjacentHTML('afterbegin', `
    <canvas class="ss-globe" aria-label="${esc(T('Animated globe: the spread and mixing of human populations over the last two million years'))}"></canvas>
    <div class="ss-hud">
      <div class="ss-date"></div>
      <div class="ss-ev"></div>
      <div class="ss-ancwrap"><div class="ss-lbl" title="${esc(T('Share of peopled land, not of people'))}">${esc(T('Major Ancestries'))}</div><div class="ss-anc"></div></div>
    </div>
    <details class="ss-legend"><summary>${esc(T('Populations'))}</summary><div class="ss-key"></div></details>
    <div class="ss-tl">
      <div class="ss-lbl ss-cap">${esc(T('Years ago'))}</div>
      <button class="ss-pp" type="button" title="${esc(T('Pause or play the animation'))}"></button>
      <div class="ss-track" title="${esc(T('Click or drag to move through time'))}"><div class="ss-fill"></div><div class="ss-head"></div></div>
      <div class="ss-tlabels"></div>
    </div>`);
  const q = c => host.querySelector(c);
  new ResizeObserver(() => { resize(); once(); }).observe(host.querySelector('.kmenu'));
  cv = q('.ss-globe'); ctx = cv.getContext('2d');
  dateEl = q('.ss-date'); evEl = q('.ss-ev'); fillEl = q('.ss-fill'); headEl = q('.ss-head'); track = q('.ss-track'); pp = q('.ss-pp');
  const legend = q('.ss-legend');
  const compact = matchMedia('(max-width: 1000px), (max-height: 560px)');
  const fitLegend = () => { legend.open = !compact.matches; };
  fitLegend();
  compact.addEventListener('change', fitLegend);
  const groups = [];
  COMPS.forEach(c => { if (!groups.includes(c[3])) groups.push(c[3]); });
  q('.ss-key').innerHTML = groups.map(g => `<div class="ss-grp off"><div class="ss-lbl">${esc(T(g))}</div>${COMPS.filter(c => c[3] === g).map(c =>
    `<div class="ss-it off" data-k="${CI[c[0]]}"><i class="ss-sw" style="background:${c[2]}"></i>${esc(T(c[1]))}</div>`).join('')}</div>`).join('');
  q('.ss-anc').innerHTML = COMPS.map(c => `<div style="background:${c[2]};width:0" title="${esc(T(c[1]))}"></div>`).join('');
  ancBars = [...q('.ss-anc').children];
  legGroups = [...host.querySelectorAll('.ss-grp')].map(g => ({ el: g, ks: [...g.querySelectorAll('.ss-it')].map(it => +it.dataset.k) }));
  host.querySelectorAll('.ss-it').forEach(it => legItems[+it.dataset.k] = it);
  events.forEach(e => { const t = document.createElement('div'); t.className = 'ss-tick'; t.style.left = (e.s / S_NOW * 100) + '%'; t.title = e.d + ': ' + e.t; track.insertBefore(t, fillEl); e.tick = t; });
  q('.ss-tlabels').innerHTML = [2000, 1000, 300, 47, 22, 11.6, 5.6, 2.7, 1.15, 0].map(ka => `<span style="left:${sOf(ka) / S_NOW * 100}%">${esc(tlLabel(ka))}</span>`).join('');

  cv.addEventListener('pointerdown', e => { dragging = true; cv.classList.add('drag'); cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', e => { if (!dragging) return; offLon -= e.movementX / R / D2R; offLat += e.movementY / R / D2R; touched = performance.now(); if (!playing) once(); });
  const endDrag = () => { dragging = false; cv.classList.remove('drag'); touched = performance.now(); };
  cv.addEventListener('pointerup', endDrag); cv.addEventListener('pointercancel', endDrag);
  const seek = e => { const r = track.getBoundingClientRect(); s = clamp((e.clientX - r.left) / r.width, 0, 1) * S_NOW; quiet = 3; if (!playing) once(); };
  track.addEventListener('pointerdown', e => { scrubbing = true; track.setPointerCapture(e.pointerId); seek(e); });
  track.addEventListener('pointermove', e => { if (scrubbing) seek(e); });
  track.addEventListener('pointerup', () => { scrubbing = false; });
  track.addEventListener('pointercancel', () => { scrubbing = false; });
  pp.addEventListener('click', () => { if (!playing && s >= S_NOW) { s = 0; quiet = 3; } setPlaying(!playing); });
  addEventListener('resize', () => { if (running) { resize(); once(); } });
}

let lastDate = '', lastEv = null, frameNo = 0;
function updateHud(s, T_) {
  const d = fmtDate(T_); if (d !== lastDate) dateEl.textContent = lastDate = d;
  let cur = null; for (const e of events) if (e.s <= s + .01) cur = e;
  if (cur !== lastEv) { lastEv = cur; evEl.textContent = cur ? cur.t : ''; }
  const f = clamp(s / S_NOW, 0, 1) * 100; fillEl.style.width = f + '%'; headEl.style.left = f + '%';
  if (frameNo++ % 8 === 0 || quiet) {   // every few frames, and at once after a jump in time
    let tot = 0; for (let k = 0; k < K; k++) tot += tally[k];
    for (let k = 0; k < K; k++) ancBars[k].style.width = (tot ? tally[k] / tot * 100 : 0) + '%';
    for (const e of events) e.tick.classList.toggle('done', e.s <= s);
    // legend: list an ancestry once a few dots carry it, drop it when the last ones go (the gap stops flicker)
    for (let k = 0; k < K; k++) { legOn[k] = tally[k] >= (legOn[k] ? 1 : 3) ? 1 : 0; legItems[k].classList.toggle('off', !legOn[k]); }
    for (const g of legGroups) g.el.classList.toggle('off', !g.ks.some(k => legOn[k]));
  }
}

/* ------------------------------------------------------------------ loop and controls */
let s = 0, playing = true, reduced = false, running = false, raf = 0, last = 0, offLon = 0, offLat = 0, dragging = false, scrubbing = false, touched = -1e9;
function setPlaying(p) { playing = p; if (pp) { { const im = window.Icons && Icons.img(p ? 'ui-pause' : 'ui-speed-1', 'button', p ? '❚❚' : '▶'); if (im) pp.replaceChildren(im); else { pp.textContent = p ? '❚❚' : '▶'; if (!window.Icons) window.addEventListener('load', () => setPlaying(playing), { once: true }); } } /* the start screen is .noico: its icons are set here */ pp.setAttribute('aria-label', p ? T('Pause') : T('Play')); } }
function paint(dt) {
  const T_ = kaAt(s), lon0 = (camAt(s, 1) + offLon) * D2R, lat0 = clamp(camAt(s, 2) + offLat, -85, 85) * D2R;
  cl = Math.cos(lon0); sl = Math.sin(lon0); ct = Math.cos(lat0); st = Math.sin(lat0);
  compute(T_);
  drawGlobe(s, dt); drawArcs(s); drawLabels(s); updateHud(s, T_);
}
function once() { if (running && cv) paint(0); }   // one frame while the animation is paused
function frame(now) {
  if (!running) return;
  raf = requestAnimationFrame(frame);
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  if (playing && !scrubbing) { s += dt * SPEED; if (s >= S_END) { s = 0; quiet = 3; } }
  if (!dragging && now - touched > 2500) { const k = Math.exp(-dt * 1.6); offLon *= k; offLat *= k; }
  paint(dt);
}

return {
  // root: the start screen element. opts.left(): right edge of the menu box in px; opts.ts(): text-size factor
  mount(root, opts) { host = root; getLeft = opts.left; getTs = opts.ts || getTs; build(); setPlaying(playing); },
  start() { if (running || !cv) return; running = true; quiet = 3; resize(); last = performance.now(); raf = requestAnimationFrame(frame); },
  stop() { running = false; cancelAnimationFrame(raf); },
  resize() { if (running) { resize(); once(); } },
  // reduced motion: hold the picture at the present day instead of playing the loop
  setReduced(on) { reduced = on; if (on) { s = S_NOW; quiet = 3; setPlaying(false); } else if (!playing) { s = 0; quiet = 3; setPlaying(true); } once(); },
  // For checking the script from the console: where(ka, key) lists [lat, lon] of the dots showing an ancestry at a date;
  // probe(ka, lat, lon, r°) gives the share of dots showing each ancestry in a region.
  where(ka, key) {
    quiet = 3; compute(ka);
    const out = [];
    for (let i = 0; i < ND; i++) if (comp[i] >= 0 && COMPS[comp[i]][0] === key) out.push([Math.round(Math.asin(PYa[i]) / D2R), Math.round(Math.atan2(PXa[i], PZa[i]) / D2R)]);
    return out;
  },
  probe(ka, lat, lon, r) {
    quiet = 3; compute(ka);
    const c = vec(lat, lon), lim = Math.cos(r * D2R), out = {}; let n = 0;
    for (let i = 0; i < ND; i++) {
      if (PXa[i] * c[0] + PYa[i] * c[1] + PZa[i] * c[2] < lim) continue;
      n++; const k = comp[i] < 0 ? '-' : COMPS[comp[i]][0]; out[k] = (out[k] || 0) + 1;
    }
    for (const k in out) out[k] = Math.round(out[k] / n * 100);
    out.n = n; return out;
  },
  texts: () => [...new Set([...COMPS.map(c => c[1]), ...COMPS.map(c => c[3]), ...EVENTS.map(e => e[3])])],   // every string shown, for translators
};
})();
