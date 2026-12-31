// =====================================================================
// Decolonisation (docs/states-ext-api.md §27). Colonies break away one by one, as the territories they were, when the
// conditions of the age of nationalism make it so; the metropole answers each crisis as its own conditions incline it.
//  (a) Colonies: a realm's land in another macro-region than its capital. In the 1950 start a colony is a census district of
//      the opening atlas (Nigeria, the Gold Coast, Algeria…); elsewhere a connected stretch of one macro-region. Built, and
//      extended as realms gain land, every 10 years; each keeps its name and identity through changes of owner.
//  (b) Pressure (yearly): a national movement (0–1) grows towards a target summed from named parts: the age of nationalism,
//      the colony people's awakening (identity pillar), the schools, press and clinics of the metropole, the world order
//      (international institutions), anti-colonial great powers, a wave of nearby independences, size, distance, and the
//      metropole's weariness and illegitimacy; settlers, colonies reached overland and integrated territories push it down.
//  (c) Crises: past 0.55 a movement forces a decision. The metropole hands over power, grants self-rule, integrates the
//      territory (small or settled ones) or fights, scored from its regime, weariness, settlers, losses so far and the world
//      order. A colonial war drains the metropole (weariness, legitimacy, treasury, army) until it gives up or crushes the
//      movement, which can rise again.
//  (d) Independence: the colony secedes whole (core `secede`, opt.all) with its own name; small neighbours of the same ruler,
//      and kindred ones whose movements are strong, join it as a federation. States under ~1M people are not modelled: a
//      colony that small cannot stand alone, and stays, integrates or joins a federation.
//  (e) The player: as the metropole, paid acts to hand over, grant self-rule, integrate or crack down; toward another state,
//      back the movements in its colonies; as a people under colonial rule, fund your national movement (and lead the state
//      it founds).
// Replaces the modern pillar's region-wide `decolon` fault line while it is on (states-modern.js defers to it).
// =====================================================================
'use strict';

(() => {
  if (typeof States === 'undefined' || !States.ext) return;
  const ST = States, S = Sim, W = World, E = ST.E, F = ST.fields;
  const T = (typeof window !== 'undefined' && window.T) || ((s, v) => v ? s.replace(/\{(\w+)\}/g, (m, k) => v[k] != null ? v[k] : m) : s);
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
  const by = id => ST.by(id), live = P => !!P && P.died === null;
  const il = (P, k) => P && P.inst ? (P.inst[k] || 0) : 0;
  // a named state (the 1950 states, the former colonies) reads without an article unless its name wants one ("the United Kingdom")
  const ARTICLE = /^(United|Soviet|People's|Republic|Netherlands|Federation|Union|Kingdom|Free|Saar|Dominican|Philippines|Vatican|Ivory|Gold|Gambia|Bahamas|Gaza|Faroe|Cayman|Seychelles|Maldives|Comoros|Solomon|Marshall|Central)|of/;
  const theOf = P => !P ? '' : P.customName ? (ARTICLE.test(P.customName) ? T('the {n}', { n: P.customName }) : P.customName) : ST.the(P);
  // items on one line, as the realm panel joins them (States.uiKit, else js/i18n.js): English "a, b" and "head (a, b)",
  // Chinese the middle dot; null, false and '' parts are dropped
  const keepPart = x => x !== null && x !== undefined && x !== false && x !== '';
  const joinFn = (k, f) => (...a) => { const g = (ST.uiKit && ST.uiKit[k]) || (typeof window !== 'undefined' && window[k]); return g ? g(...a) : f(...a); };
  const SEQ = joinFn('SEQ', (...a) => a.flat(Infinity).filter(keepPart).join(', '));
  const DETAILS = joinFn('DETAILS', (h, ...a) => { const x = SEQ(...a); return !x ? h : keepPart(h) ? h + ' (' + x + ')' : x; });

  const MIN_POP = 1e6;     // a state under ~1M people is not modelled (docs: state-phase decisions)
  const CRISIS = 0.55;     // a movement this strong forces the metropole to decide
  const TAU = 8;           // years for a movement to close the gap to its target (e-fold)
  const BUILD_EVERY = 10;  // years between rebuilds of the colony map
  const WAVE_YRS = 25, WAVE_KM = 4000;

  // the 1950 atlas districts that were colonies, by key (history-modern-atlas.js roster)
  const NAMES = {
    JAM: 'Jamaica', TTO: 'Trinidad and Tobago', BRB: 'Barbados', BHS: 'the Bahamas', BLZ: 'British Honduras', GUY: 'British Guiana', BMU: 'Bermuda',
    CYM: 'the Cayman Islands', TCA: 'the Turks and Caicos', AIA: 'Anguilla', VGB: 'the British Virgin Islands', MSR: 'Montserrat', LCA: 'St Lucia',
    KNA: 'St Kitts and Nevis', VCT: 'St Vincent', GRD: 'Grenada', DMA: 'Dominica', ATG: 'Antigua', FLK: 'the Falkland Islands', SHN: 'St Helena',
    PCN: 'Pitcairn', MLT: 'Malta', CYP: 'Cyprus', NGA: 'Nigeria', GHA: 'the Gold Coast', GMB: 'the Gambia', SLE: 'Sierra Leone', KEN: 'Kenya',
    UGA: 'Uganda', TZA: 'Tanganyika', MWI: 'Nyasaland', ZMB: 'Northern Rhodesia', ZWE: 'Southern Rhodesia', LSO: 'Basutoland', BWA: 'Bechuanaland',
    SWZ: 'Swaziland', SDN: 'the Sudan', SSD: 'the Southern Sudan', ERI: 'Eritrea', SOMUK: 'British Somaliland', LIBUK: 'Tripolitania', MYS: 'Malaya',
    SGP: 'Singapore', HKG: 'Hong Kong', BRN: 'Brunei', BHR: 'Bahrain', KWT: 'Kuwait', QAT: 'Qatar', ARE: 'the Trucial States', ADEN: 'Aden',
    MUS: 'Mauritius', SYC: 'the Seychelles', MDV: 'the Maldives', FJI: 'Fiji', SLB: 'the Solomon Islands', KIR: 'the Gilbert Islands',
    TUV: 'the Ellice Islands', TON: 'Tonga', CAMUK: 'the British Cameroons', IOT: 'the Chagos Islands', CXR: 'Christmas Island', CCK: 'the Cocos Islands',
    DZA: 'Algeria', MAR: 'Morocco', TUN: 'Tunisia', SEN: 'Senegal', MRT: 'Mauritania', MLI: 'the French Sudan', GIN: 'Guinea', CIV: 'the Ivory Coast',
    BFA: 'Upper Volta', BEN: 'Dahomey', NER: 'Niger', TGO: 'Togo', TCD: 'Chad', CAF: 'Ubangi-Shari', COG: 'the Middle Congo', GAB: 'Gabon',
    CAMFR: 'Cameroun', DJI: 'French Somaliland', MDG: 'Madagascar', COM: 'the Comoros', MYT: 'Mayotte', REU: 'Réunion', VNM: 'Vietnam', LAO: 'Laos',
    KHM: 'Cambodia', POND: 'French India', FEZZAN: 'the Fezzan', GUF: 'French Guiana', GLP: 'Guadeloupe', MTQ: 'Martinique',
    SPM: 'St Pierre and Miquelon', PYF: 'French Polynesia', NCL: 'New Caledonia', WLF: 'Wallis and Futuna', ATF: 'the French Southern Lands',
    MAF: 'St Martin', BLM: 'St Barthélemy',
    COD: 'the Belgian Congo', RWA: 'Ruanda', BDI: 'Urundi',
    SUR: 'Suriname', ABW: 'Aruba', CUW: 'Curaçao', SXM: 'Sint Maarten', NLY: 'the Netherlands Antilles', WESTPAPUA: 'Netherlands New Guinea',
    AGO: 'Angola', MOZ: 'Mozambique', GNB: 'Portuguese Guinea', CPV: 'Cape Verde', STP: 'São Tomé', TLS: 'Portuguese Timor', MAC: 'Macau', GOA: 'Goa',
    SAH: 'the Spanish Sahara', GNQ: 'Spanish Guinea', RIF: 'Spanish Morocco', IFNI: 'Ifni', SOMIT: 'Somalia',
    GRL: 'Greenland', FRO: 'the Faroe Islands', NAM: 'South West Africa', GAZ: 'Gaza',
    ALASKA: 'Alaska', HAWAII: 'Hawaiʻi', PRI: 'Puerto Rico', VIR: 'the US Virgin Islands', GUM: 'Guam', ASM: 'American Samoa', FSM: 'the Carolines',
    MHL: 'the Marshall Islands', MNP: 'the Marianas', PLW: 'Palau', RYUKYU: 'the Ryukyu Islands', CANAL: 'the Canal Zone',
    PNG: 'Papua and New Guinea', NRU: 'Nauru', NFK: 'Norfolk Island', WSM: 'Western Samoa', COK: 'the Cook Islands', NIU: 'Niue', TKL: 'Tokelau',
  };
  const plain = n => n.replace(/^the /, ''); // 'the Gold Coast' → 'Gold Coast' as a state's name
  // the names the colonies took as states (the colony keeps its own name in the panels)
  const INDEP = { GHA: 'Ghana', MLI: 'Mali', COD: 'Congo', CAF: 'Central African Republic', COG: 'Republic of the Congo', MWI: 'Malawi', ZMB: 'Zambia',
    ZWE: 'Zimbabwe', BWA: 'Botswana', LSO: 'Lesotho', RWA: 'Rwanda', BDI: 'Burundi', DJI: 'Djibouti', GUY: 'Guyana', BLZ: 'Belize', CAMFR: 'Cameroon',
    CAMUK: 'Cameroon', GNQ: 'Equatorial Guinea', SAH: 'Western Sahara', GNB: 'Guinea-Bissau', TLS: 'East Timor', NAM: 'Namibia', PNG: 'Papua New Guinea',
    LIBUK: 'Libya', FEZZAN: 'Libya', SSD: 'South Sudan', SDN: 'Sudan', SOMUK: 'Somaliland', TZA: 'Tanzania', MRT: 'Mauritania', COM: 'Comoros',
    WESTPAPUA: 'West Papua', KHM: 'Cambodia', RIF: 'Morocco', IFNI: 'Morocco', ARE: 'United Arab Emirates', ADEN: 'South Yemen', KIR: 'Kiribati', TUV: 'Tuvalu',
    SLB: 'Solomon Islands', WSM: 'Samoa', BEN: 'Dahomey', BFA: 'Upper Volta', CIV: 'Ivory Coast', MYS: 'Malaya' };
  const stateName = x => INDEP[x.k] || plain(x.n);
  // settlers of the metropole's stock in 1950, as shares of the colony's people (they seldom make up most of a map cell, so the
  // cell census misses them): pieds-noirs ~1M of 9M in Algeria (Stora), Rhodesia ~130k of 2.4M, Angola ~80k (1950 census),
  // South West Africa ~50k, New Caledonia's Caldoches. Their political weight outruns their numbers: see settlerWeight.
  const SETTLERS = { DZA: 0.11, TUN: 0.07, MAR: 0.04, ZWE: 0.05, KEN: 0.01, ZMB: 0.02, AGO: 0.04, MOZ: 0.01, NAM: 0.12, COD: 0.01, NCL: 0.35, REU: 0.2,
    ALASKA: 0.6, HAWAII: 0.25, FLK: 1, BMU: 0.35, GIB: 1, PYF: 0.05, GUF: 0.1, SPM: 1, CPV: 0.02, MAC: 0.03 };
  const settlerWeight = x => clamp(Math.max(x.set, 6 * (SETTLERS[x.k] || 0)), 0, 1);
  // colonial wars already under way in June 1950: the First Indochina War (from December 1946) and the Malayan Emergency (June 1948)
  const WARS1950 = { VNM: 1946, MYS: 1948 };

  // ---------------- module state (saved) ----------------
  // deps[id] = { id, n, k, o (owner id), cells, t, mv, pr, st: colony|self|integrated|free, d (native deme), set, pop, hub, cont,
  //              war: null | { t, r }, cT (last crisis), ckT (last crackdown), q (successor), fT (freed at), how }
  const fresh = () => ({ deps: {}, next: 1, acc: 0, buildT: null, w: { nat: 0, intl: 0, anti: 0 }, freed: [], n: { handover: 0, war: 0, won: 0, selfrule: 0, integrate: 0, crushed: 0, fed: 0, crackdown: 0 }, seeded: false });
  let state = fresh();
  let cellDep = null, pending = null, pendingText = null, ownerCol = new Map(), contig = new Map(); // transient

  const deps = () => Object.values(state.deps);
  const active = () => deps().filter(x => x.st !== 'free');
  const depOf = c => cellDep && cellDep[c] ? state.deps[cellDep[c]] || null : null;
  function index() {
    const N = F.own.length;
    if (!cellDep || cellDep.length !== N) cellDep = new Int32Array(N); else cellDep.fill(0);
    for (const x of deps()) if (x.st !== 'free') for (const c of x.cells) cellDep[c] = x.id;
  }
  const hash = (a, b) => (((a * 2654435761 + b * 40503) >>> 0) % 1000) / 1000 - 0.5;
  const regimeOf = P => { const M = ST.ext.get('modern'); return M && M.regimeOf ? M.regimeOf(P) : null; };
  const kmBetween = (a, b) => W.gcDist(W.lat[a], W.lon[a], W.lat[b], W.lon[b]);

  // ---------------- the colony map ----------------
  // land of P that a sea crossing (or another realm) separates from its capital
  function overlandOf(P) {
    let s = contig.get(P.id); if (s && s.t === S.t) return s.set;
    const set = new Set([P.cap]), q = [P.cap];
    for (let i = 0; i < q.length; i++) { const c = q[i]; for (let m = 0; m < 8; m++) { const j = W.nb[c * 8 + m]; if (j < 0) break; if (F.own[j] === P.id && !set.has(j)) { set.add(j); q.push(j); } } }
    contig.set(P.id, { t: S.t, set }); return set;
  }
  function build() {
    index();
    const H = S.scenario === '1950' && typeof HistoryStarts !== 'undefined' ? HistoryStarts.START['1950'] : null; // the opening atlas (history-modern-atlas.js sets areaAt on the start)
    const atlas = H && typeof H.areaAt === 'function' ? H.areaAt : null;
    const byKey = new Map(); for (const x of deps()) if (x.k && x.st !== 'free') byKey.set(x.o + ':' + x.k, x);
    for (const P of ST.alive()) {
      if (P.kind === 'nomad' || P.cap == null || P.cap < 0) continue;
      const r0 = W.region[P.cap];
      const free = P.cl.filter(c => F.own[c] === P.id && W.region[c] !== r0 && !cellDep[c]);
      if (!free.length) continue;
      const groups = new Map(), rest = [];
      for (const c of free) {
        const k = atlas ? atlas(W.lat[c], W.lon[c]) : null;
        if (k && NAMES[k]) { if (!groups.has(k)) groups.set(k, []); groups.get(k).push(c); }
        else if (!k) rest.push(c); // a district the atlas does not list as a colony is home territory (southern Spain, Sicily, the Nile valley)
      }
      // the rest: connected land of one macro-region
      const left = new Set(rest);
      for (const c0 of rest) {
        if (!left.has(c0)) continue; left.delete(c0); const comp = [c0];
        for (let i = 0; i < comp.length; i++) { const c = comp[i]; for (let m = 0; m < 8; m++) { const j = W.nb[c * 8 + m]; if (j < 0) break; if (left.has(j) && W.region[j] === W.region[c0]) { left.delete(j); comp.push(j); } } }
        // join a neighbouring colony of the same ruler in the same region, if there is one; scraps (under 3 cells) join any
        let host = null; for (const c of comp) { for (let m = 0; m < 8 && !host; m++) { const j = W.nb[c * 8 + m]; if (j < 0) break; const x = depOf(j); if (x && x.o === P.id && W.region[x.hub] === W.region[c0]) host = x; } if (host) break; }
        if (!host && comp.length < 3) host = deps().find(x => x.o === P.id && x.st !== 'free' && W.region[x.hub] === W.region[c0]) || null;
        if (host) { for (const c of comp) { host.cells.push(c); cellDep[c] = host.id; } }
        else groups.set('c' + c0, comp);
      }
      for (const [k, cells] of groups) {
        const key = NAMES[k] ? k : null, old = key && byKey.get(P.id + ':' + key);
        if (old) { for (const c of cells) { old.cells.push(c); cellDep[c] = old.id; } continue; }
        const id = state.next++;
        const x = { id, n: key ? NAMES[key] : null, k: key, o: P.id, cells, t: S.t, mv: 0, pr: 0, st: 'colony', d: null, set: 0, pop: 0, hub: cells[0], cont: false, war: null, cT: null, ckT: null, q: null, fT: null, how: null };
        state.deps[id] = x; for (const c of cells) cellDep[c] = id;
        measure(x, P);
        if (!x.n) x.n = T('{r} (under {p})', { r: T(W.REGIONS[W.region[x.hub]] || '?'), p: P.name });
        if (x.cont) x.st = 'integrated'; // land reached overland is part of the realm itself (cf. the Soviet republics): salt-water colonies are what decolonise
        x.fresh = true; // its movement is set once the world has been measured (year)
        if (S.scenario === '1950' && state.buildT == null && key && WARS1950[key]) x.war = { t: 2026 - WARS1950[key], r: 0.45 };
      }
    }
    state.buildT = S.t;
  }

  // ---------------- measures and pressure ----------------
  function measure(x, P) {
    const cells = x.cells.filter(c => F.own[c] === P.id); let pop = 0, set = 0, hub = x.hub, hp = -1; const nat = {};
    for (const c of cells) { const v = F.pop[c]; pop += v; if (F.dom[c] === P.deme) set += v; else nat[F.dom[c]] = (nat[F.dom[c]] || 0) + v; if (v > hp) { hp = v; hub = c; } }
    let d = null, dv = 0; for (const k in nat) if (nat[k] > dv) { dv = nat[k]; d = +k; }
    x.pop = pop; x.set = pop > 0 ? set / pop : 0; x.d = d; x.hub = hub;
    const ov = overlandOf(P); x.cont = cells.some(c => ov.has(c));
  }
  let recentFreed = null; // independences of the last WAVE_YRS years, gathered once per yearly step
  function wave(x) {
    const L = recentFreed || state.freed;
    let s = 0; for (const f of L) { const age = f.t - S.t; if (age > WAVE_YRS || age < 0) continue; const km = kmBetween(x.hub, f.c); if (km < WAVE_KM) s += (1 - age / WAVE_YRS) * (1 - km / WAVE_KM); }
    return clamp(s / 2, 0, 1);
  }
  function target(x, P) {
    const w = state.w, I = ST.identity, aw = I && x.d != null ? I.awakening(P, x.d) : null;
    const educ = clamp(0.5 * il(P, 'schooling') + 0.25 * il(P, 'massmedia') + 0.25 * il(P, 'publichealth'), 0, 1);
    const km = P.cap != null ? kmBetween(x.hub, P.cap) : 0;
    const parts = {
      nationalism: 0.25 * w.nat,
      awakening: 0.2 * (0.3 + 0.7 * (aw != null ? aw : 0.3 * w.nat)),
      schooling: 0.1 * educ,
      worldOrder: 0.12 * w.intl,
      superpowers: 0.1 * w.anti * w.nat,
      wave: 0.4 * wave(x),
      size: 0.15 * clamp(Math.log10(Math.max(1, x.pop) / 1e5) / 2, 0, 1) - 0.1,
      distance: 0.08 * clamp(km / 8000, 0, 1),
      settlers: -0.6 * settlerWeight(x),
      weariness: 0.3 * (P.mWeary || 0),
      illegitimacy: 0.2 * (0.5 - P.legit),
      selfRule: x.st === 'self' ? 0.1 : 0,
      overland: x.cont ? -0.35 : 0,
    };
    let v = 0; for (const k in parts) v += parts[k];
    if (x.st === 'integrated') v *= 0.25;
    // a failing centre: when the state that rules it loses its legitimacy, even land long integrated looks to its own people (1991)
    const fc = failing(x, P); if (fc > 0) { parts.failingCentre = fc; v += fc; }
    return { v: clamp(v, 0, 2), parts };
  }

  function failing(x, P) {
    if (x.d == null || settlerWeight(x) >= 0.5 || x.pop < MIN_POP) return 0; // its own people, not the rulers' settlers; land that could stand alone
    const regimeFell = (P.gHist || []).some(h => h.from === 'oneparty' && h.t - S.t < 15) ? 0.3 : 0; // the party's monopoly broken in the last 15 years
    return clamp((0.4 - P.legit) / 0.3, 0, 1) + regimeFell;
  }

  // ---------------- the yearly step ----------------
  function world() {
    const L = ST.alive(); let tot = 0, nat = 0, intl = 0;
    for (const P of L) { tot += P.pop; if (il(P, 'nationalism') >= 0.5) nat += P.pop; intl += P.pop * il(P, 'intlorder'); }
    state.w.nat = tot > 0 ? clamp(nat / tot / 0.35, 0, 1) : 0;
    state.w.intl = tot > 0 ? clamp(intl / tot / 0.35, 0, 1) : 0;
    const top = L.map(P => [P, ST.strength(P)]).sort((a, b) => b[1] - a[1]).slice(0, 2);
    state.w.anti = top.length ? top.filter(([P]) => (ownerCol.get(P.id) || 0) < 0.1 * Math.max(1, P.pop)).length / top.length : 0;
  }
  function year(dt) {
    if (state.buildT == null || state.buildT - S.t >= BUILD_EVERY) build();
    ownerCol = new Map();
    for (const x of active()) {
      // the owner: whoever holds most of it now; a colony whose holder rules it from its own macro-region is no colony
      const cnt = new Map(); for (const c of x.cells) { const o = F.own[c]; if (o) cnt.set(o, (cnt.get(o) || 0) + 1); }
      let o = 0, n = 0; for (const [k, v] of cnt) if (v > n) { n = v; o = k; }
      const P = by(o);
      if (!live(P) || W.region[P.cap] === W.region[x.hub]) { x.st = 'free'; x.fT = S.t; x.how = x.how || 'absorbed'; x.war = null; continue; }
      if (o !== x.o) { x.o = o; x.war = null; }
      measure(x, P);
      if (x.pop <= 0) continue;
      ownerCol.set(o, (ownerCol.get(o) || 0) + x.pop);
    }
    world();
    recentFreed = state.freed.filter(f => f.t - S.t <= WAVE_YRS);
    for (const x of active()) {
      const P = by(x.o); if (!live(P) || x.pop <= 0) continue;
      const tg = target(x, P); x.pr = tg.v;
      if (x.fresh) { delete x.fresh; x.mv = 0.6 * tg.v; continue; } // movements already under way when a colony is first seen
      x.mv = clamp(x.mv + (tg.v - x.mv) * (1 - Math.exp(-dt / TAU)), 0, 1.5);
      if (x.war) { warYear(x, P, dt); continue; }
      if (x.mv >= CRISIS && (x.st !== 'integrated' || failing(x, P) >= 0.2) && (x.cT == null || x.cT - S.t >= 8)) {
        const h = 0.6 * (x.mv - CRISIS) / (1 - CRISIS) + 0.15 * wave(x);
        if (Math.random() < 1 - Math.exp(-h * dt)) respond(x, P);
      }
    }
    index(); recentFreed = null;
  }

  function advance(dtY, step) {
    if (!ST.alive().length) return;
    if (step > 1 && state.w.nat < 0.02 && state.seeded) step = 50; // before the age of nationalism nothing moves: look in every 50 years
    state.acc += dtY; if (state.acc < step - 1e-8) return;
    const dt = state.acc; state.acc = 0;
    if (!cellDep) index();
    contig = new Map();
    year(dt);
    state.seeded = true;
  }

  // ---------------- crises: how the metropole answers ----------------
  const OPEN = { liberal: 1, constitutional: 0.75, junta: 0.15, oneparty: 0.1 };
  function lostShare(P) {
    let lost = 0, all = 0; for (const x of deps()) { if (x.o !== P.id && !(x.st === 'free' && x.fromId === P.id)) continue; all++; if (x.st === 'free' && x.q) lost++; }
    return all ? lost / all : 0;
  }
  function choices(x, P) {
    const open = OPEN[regimeOf(P)] ?? 0.4, weary = P.mWeary || 0, s = settlerWeight(x), lost = lostShare(P), w = state.w;
    const fed = federation(x), fpop = fed.reduce((n, y) => n + y.pop, 0), small = fpop < MIN_POP;
    const nz = k => 0.15 * hash(x.id, k + 7 * (x.nCr || 0)), fc = failing(x, P);
    return {
      handover: small ? -9 : 1.2 * fc + 0.7 * open + 0.6 * weary + 0.2 * w.intl + 0.5 * lost + 0.5 * (x.mv - CRISIS) - 1.4 * s - (x.cont ? 0.5 : 0) + (x.st === 'self' ? 0.3 : 0) + nz(1),
      selfrule: x.st === 'colony' ? 0.35 + 0.5 * open - 1.0 * (x.mv - CRISIS) - 0.4 * lost + nz(2) : -9,
      integrate: (small || s > 0.4) && x.st !== 'integrated' ? 0.35 + 0.6 * s + (small ? 0.4 : 0) + (x.cont ? 0.3 : 0) - 0.3 * x.mv + nz(3) : -9,
      fight: small ? -9 : 0.15 + 0.8 * (1 - open) + 1.2 * s + 0.3 * (1 - weary) - 0.2 * w.intl - 0.3 * lost + (x.cont ? 0.4 : 0) - (small ? 0.3 : 0) + nz(4),
    };
  }
  function respond(x, P) {
    x.cT = S.t; x.nCr = (x.nCr || 0) + 1;
    const sc = choices(x, P); let best = null, bv = -5; for (const k in sc) if (sc[k] > bv) { bv = sc[k]; best = k; }
    if (!best) return; // nothing to decide: a territory too small to stand alone, already integrated, simply stays
    if (best === 'handover') independence(x, 'handover');
    else if (best === 'selfrule') selfRule(x, P, false);
    else if (best === 'integrate') integrate(x, P, false);
    else startWar(x, P);
  }
  const mine = P => P && (P.id === E.playerId);
  function selfRule(x, P, paid) {
    x.st = 'self'; x.mv = Math.max(0, x.mv - 0.15); state.n.selfrule++;
    ST.chron(P, T('{p} grants {c} self-government: an elected assembly and ministers of its own, with defence and foreign affairs kept back.', { p: theOf(P), c: x.n }), { icon: '🏛', key: mine(P) || paid, quiet: !mine(P) });
  }
  function integrate(x, P, paid) {
    x.st = 'integrated'; x.mv *= 0.4; state.n.integrate++;
    ST.chron(P, T('{c} becomes an integral part of {p}, its people citizens with seats in the national parliament.', { c: x.n, p: theOf(P) }), { icon: '🔗', key: mine(P) || paid, quiet: !mine(P) });
  }
  function startWar(x, P) {
    x.war = { t: S.t, r: 0.15 + 0.2 * x.mv }; state.n.war++;
    ST.chron(P, T('War in {c}: the independence movement takes up arms, and {p} sends troops to hold the colony.', { c: x.n, p: theOf(P) }), { icon: '⚔', key: mine(P), big: x.pop > 5e6, world: x.pop > 5e6 });
  }
  function warYear(x, P, dt) {
    const q = x.war, w = state.w, weary = P.mWeary || 0, sz = clamp(x.pop / Math.max(1, P.pop) * 3, 0, 1);
    const far = P.cap != null ? clamp(kmBetween(x.hub, P.cap) / 8000, 0, 1) : 0;
    const sw = settlerWeight(x);
    q.r = clamp(q.r + dt * (0.05 * x.mv + 0.04 * w.anti + 0.04 * wave(x) - 0.03 * sw), 0, 1);
    P.mWeary = Math.min(1, weary + dt * 0.03 * (0.4 + sz) * (1 + far) * (1 - 0.5 * sw));
    P.legit = Math.max(0.01, P.legit - dt * 0.004);
    P.treasury = (P.treasury || 0) - dt * 0.02 * (0.5 + sz);
    P.army *= 1 - Math.min(0.1, dt * 0.01 * (0.5 + sz));
    const age = q.t - S.t; if (age < 2) return;
    const open = OPEN[regimeOf(P)] ?? 0.4; // democracies give up sooner: elections, a free press, conscripts' families
    const give = 0.1 * dt * clamp(q.r + (P.mWeary || 0) * (0.5 + open) - 0.6 * sw - 0.2, 0, 2);
    const crush = 0.04 * dt * clamp(0.6 * sw + 0.4 * (1 - (P.mWeary || 0)) - q.r, 0, 1.5);
    const r = Math.random();
    if (r < give) independence(x, 'war');
    else if (r < give + crush) {
      x.war = null; x.mv *= 0.5; state.n.crushed++;
      ST.chron(P, T('{p} crushes the rising in {c}. The movement goes underground.', { p: theOf(P), c: x.n }), { icon: '⛓', key: mine(P), quiet: !mine(P) });
    }
  }

  // ---------------- independence ----------------
  function neighbours(x) {
    const out = new Set();
    for (const c of x.cells) for (let m = 0; m < 8; m++) { const j = W.nb[c * 8 + m]; if (j < 0) break; const y = depOf(j); if (y && y !== x && y.o === x.o && y.st !== 'free') out.add(y); }
    return [...out];
  }
  // a colony leaves with small neighbours of the same ruler, and with kindred ones whose movements are strong (at most four)
  function federation(x) {
    const fed = [x], seen = new Set([x.id]);
    for (let i = 0; i < fed.length && fed.length < 4; i++) for (const y of neighbours(fed[i])) {
      if (seen.has(y.id) || fed.length >= 4) continue; seen.add(y.id);
      if (y.war || y.st === 'integrated') continue;
      // small neighbours join; kindred ones with strong movements now and then (the Mali Federation, Tanganyika and Zanzibar)
      if (y.pop < MIN_POP || (y.mv >= CRISIS && y.d === x.d && x.d != null && hash(x.id, y.id) > 0.35)) fed.push(y);
    }
    return fed;
  }
  function independence(x, how, paid) {
    const P = by(x.o); if (!live(P)) return null;
    const fed = how === 'war' ? [x] : federation(x);
    const cells = new Set(); for (const y of fed) for (const c of y.cells) if (F.own[c] === P.id && c !== P.cap) cells.add(c);
    const pop = [...cells].reduce((n, c) => n + F.pop[c], 0);
    if (pop < MIN_POP || cells.size < 2) { x.cT = S.t; if (x.war) x.war = null; return null; }
    const lead = fed.slice().sort((a, b) => b.pop - a.pop)[0], name = !lead.k ? null : fed.length > 1 ? T('Federation of {n}', { n: stateName(lead) }) : stateName(lead); // unnamed lands keep the core's name
    pending = cells;
    const style = Q => { if (name) { Q.base = name; Q.customName = name; Q.name = name; } }; // the colony's own name as the state's whole style (as the 1950 states have)
    pendingText = Q => (style(Q), how === 'war')
      ? T('{q} wins its war of independence: {p} withdraws from {c}.', { q: theOf(Q), p: theOf(P), c: x.n })
      : fed.length > 1 ? T('Independence: {p} hands over power, and {c} and its neighbours become {q}.', { p: theOf(P), c: x.n, q: theOf(Q) })
        : T('Independence: {p} hands over power in {c}, and {q} is born.', { p: theOf(P), c: x.n, q: theOf(Q) });
    let Q = null;
    try { Q = ST.secede(P, 'decolon', { noWar: true, all: true, minShare: 0, minCells: 2 }); } finally { pending = null; pendingText = null; }
    if (!Q) { x.cT = S.t; if (x.war) x.war = null; return null; }
    if (!Q.front) { Q.front = new Map(); Q.frontier = []; } // born between the core's econ() and expand() (month hook): empty until its first econ
    style(Q);
    if (ST.genFlag) Q.flag = ST.genFlag(Q, null); // a flag of its own, not the empire's arms with a difference
    Q.ecA = Math.min(Q.ecA || 1, 0.35 + 0.15 * (Q.ecA || 1)); // a colony's own productivity, not the metropole's (it catches up as it can absorb)
    for (const k of ['colonies', 'viceroys', 'companies']) delete Q.inst[k]; // the empire's offices stay with the empire
    /* a mass movement founded it, where mass politics exists: the empire runs it or the colony's people know it. A colony that
       breaks away before then (a 16th-century revolt in a 1 CE world) is a new kingdom, not a nation (seeds 1–2: nationalism in 1512) */
    const R = S.deme(Q.deme);
    if (il(P, 'nationalism') >= 0.5 || (R && R.techs.level('nationalism') >= 0.5)) Q.inst.nationalism = Math.max(Q.inst.nationalism || 0, 0.6);
    Q.dcFree = { t: S.t, from: P.id, how, deps: fed.map(y => y.id) };
    for (const y of fed) { y.st = 'free'; y.q = Q.id; y.fT = S.t; y.how = how; y.fromId = P.id; y.war = null; }
    state.freed.push({ t: S.t, c: x.hub, q: Q.id, n: Q.name, from: P.id, fromN: P.name, how, pop });
    if (state.freed.length > 400) state.freed.shift();
    if (how === 'war') { state.n.won++; if (ST.memory) { ST.memory.addGrievance(Q.id, P.id, 0.8, 'colonial war'); if (ST.memory.addRivalry) ST.memory.addRivalry(P.id, Q.id, 0.5); } }
    else { state.n.handover++; ST.setPact(P.id, Q.id, 'trade', 60); }
    if (fed.length > 1) state.n.fed++;
    // a player whose people this was, leading no state, leads the new one
    if (!E.playerId && S.trackedId === Q.deme && ST.canLead && ST.canLead(Q)) ST.lead(Q.id);
    ST.ext.event('independence', { P, Q, how, paid: !!paid, deps: fed.map(y => y.id) });
    index();
    return Q;
  }

  // ---------------- paid acts ----------------
  const fitOf = x => clamp((x.mv - 0.2) / 0.6, 0, 1);
  function plans(P) {
    const out = [];
    for (const x of active()) {
      if (x.o !== P.id || x.pop <= 0) continue;
      const fed = federation(x), fpop = fed.reduce((n, y) => n + y.pop, 0), fit = fitOf(x);
      const full = ST.alive().length >= ST.MAXP ? T('the world has no room for another state') : null;
      out.push({ act: 'handover', arg: String(x.id), cost: ST.price(P, 10) * (1.7 - 1.4 * fit) * (1 + 1.5 * settlerWeight(x)),
        reason: fpop < MIN_POP ? T('too small to stand alone (under a million people)') : full, x });
      if (x.st === 'colony' && !x.war) out.push({ act: 'selfrule', arg: String(x.id), cost: ST.price(P, 6) * (1.5 - fit), reason: null, x });
      if (x.st !== 'integrated' && !x.war && (x.pop < MIN_POP || settlerWeight(x) > 0.3)) out.push({ act: 'integrate', arg: String(x.id), cost: ST.price(P, 8) * (1.6 - 1.2 * (x.pop < MIN_POP ? 1 : settlerWeight(x))) * (1 + x.mv), reason: null, x });
      if (x.mv > 0.2) out.push({ act: 'crackdown', arg: String(x.id), cost: ST.price(P, 12) * (0.6 + 2 * x.mv) * (1 + state.w.intl) * (1 - 0.5 * settlerWeight(x)),
        reason: x.ckT != null && x.ckT - S.t < 15 ? T('the last crackdown was recent: {n} more years', { n: Math.ceil(15 - (x.ckT - S.t)) }) : null, x });
    }
    return out;
  }
  function act(P, a, pln) {
    const x = pln && pln.x || state.deps[+pln.arg]; if (!x || x.o !== P.id || x.st === 'free') return false;
    if (a === 'handover') return !!independence(x, 'handover', true);
    if (a === 'selfrule') { selfRule(x, P, true); return true; }
    if (a === 'integrate') { integrate(x, P, true); return true; }
    if (a === 'crackdown') {
      x.mv = Math.max(0, x.mv - 0.25); x.ckT = S.t; state.n.crackdown++; if (x.war) x.war.r = Math.max(0, x.war.r - 0.2);
      P.mWeary = Math.min(1, (P.mWeary || 0) + 0.05); P.legit = Math.max(0.01, P.legit - 0.02);
      ST.chron(P, T('{p} cracks down in {c}: leaders arrested, papers closed, troops in the streets.', { p: theOf(P), c: x.n }), { icon: '⛓', key: true });
      return true;
    }
    return false;
  }
  // toward another state: back the movements in its colonies
  function dipPlans(P, Q, add, ctx) {
    if (ctx.war || P.id === Q.id) return;
    let mx = 0; for (const x of active()) if (x.o === Q.id && x.pop >= MIN_POP / 2) mx = Math.max(mx, x.mv);
    if (mx < 0.25) return;
    add('decolon.back', 12 * ctx.sz * clamp(1.6 - mx, 0.4, 1.4), ctx.cool, {});
  }
  function dipAct(P, Q, a) {
    if (a !== 'decolon.back') return;
    const L = active().filter(x => x.o === Q.id && x.pop >= MIN_POP / 2).sort((a, b) => b.mv - a.mv).slice(0, 3);
    for (const x of L) { x.mv = Math.min(1.5, x.mv + 0.15); if (x.war) x.war.r = Math.min(1, x.war.r + 0.15); }
    if (ST.memory) ST.memory.addGrievance(Q.id, P.id, 0.3, 'backing rebels');
    ST.chron(P, T('{p} backs the independence movements in the colonies of {q}: money, arms and a voice at the world\'s tables.', { p: theOf(P), q: theOf(Q) }), { icon: '✊', key: true });
  }
  // a people under colonial rule (the player on the people layer): fund the national movement
  function fundPlan() {
    const d = S.deme(S.trackedId); if (!d || !d.alive || E.playerId) return null;
    const L = active().filter(x => x.d === d.id && x.pop > 0).sort((a, b) => b.pop - a.pop); if (!L.length) return null;
    const x = L[0], P = by(x.o); if (!live(P)) return null;
    const cost = Math.round(14 * ST.means() * clamp(1.5 - x.mv, 0.3, 1.5));
    return { x, P, cost, reason: x.st === 'free' ? T('already free') : null };
  }
  function fund() {
    const f = fundPlan(); if (!f || f.reason || !ST.spendTP(f.cost)) return false;
    f.x.mv = Math.min(1.5, f.x.mv + 0.2); if (f.x.war) f.x.war.r = Math.min(1, f.x.war.r + 0.2);
    S.log('conflict', T('Your people fund the national movement in {c}: newspapers, party offices and strikes against {p}.', { c: f.x.n, p: theOf(f.P) }), W.lat[f.x.hub], W.lon[f.x.hub], true, '✊');
    E.ver++; return true;
  }

  // ---------------- UI ----------------
  const STI = { colony: '🗺', self: '🏛', integrated: '🔗', free: '🗽' };
  const STN = { colony: 'colony', self: 'self-governing', integrated: 'integrated', free: 'independent' };
  function partsTip(x) {
    const P = by(x.o); if (!live(P)) return '';
    const tg = target(x, P), K = ST.uiKit;
    return Object.entries(tg.parts).filter(([, v]) => Math.abs(v) >= 0.01).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
      .map(([k, v]) => `${T(CHIPS[k] || k)} ${v > 0 ? '+' : ''}${Math.round(v * 100)}`).join(', ') + ` → ${K.pct(Math.min(1, tg.v))}`;
  }
  function ovrSection(P, own) {
    const L = active().filter(x => x.o === P.id && x.pop > 0).sort((a, b) => b.mv - a.mv); if (!L.length) return '';
    const K = ST.uiKit, esc = K.esc;
    let h = `<div class="lbl" data-tip="${esc(T('Lands this realm rules in other parts of the world. In the age of nationalism each colony\'s movement grows with its people\'s awakening, schools, the world order and the wave of independence around it; settlers and land reached overland hold it back. A strong movement forces a decision: hand over power, grant self-rule, integrate the territory or fight.'))}">${T('🗺 Colonies ⓘ')}</div>`;
    h += `<div class="small m">${SEQ(T('{n} colonies, {p} people', { n: L.length, p: K.fmtPop(L.reduce((n, x) => n + x.pop, 0)) }), T('age of nationalism {x}', { x: K.pct(state.w.nat) }))}</div>`;
    const pl = own ? ST.ext.plans(P).filter(x => x.mod === 'decolon') : [];
    let bt = 0; // the player's buttons under the three most pressing colonies only
    for (const x of L.slice(0, own ? 10 : 6)) {
      h += `<div class="small" data-tip="${esc(partsTip(x))}">${STI[x.st]} <b>${esc(x.n)}</b> ${K.fmtPop(x.pop)} ${K.bar(Math.min(1, x.mv), x.mv >= CRISIS ? 'war' : 'trade')} ${DETAILS(K.pct(Math.min(1, x.mv)), x.war ? '⚔ ' + T('colonial war since {t}', { t: K.when(x.war.t) }) : x.st !== 'colony' && T(STN[x.st]), Math.max(x.set, SETTLERS[x.k] || 0) > 0.02 && T('settlers {x}', { x: K.pct(Math.max(x.set, SETTLERS[x.k] || 0)) }))}</div>`;
      if (own && bt++ < 3) for (const p of pl.filter(q => q.arg === String(x.id))) h += K.tpButton(`data-xact="decolon:${p.act}" data-arg="${p.arg}"`, T(LABEL[p.act][0]), p.cost, p.key, p.reason, T(LABEL[p.act][1]));
    }
    if (L.length > (own ? 10 : 6)) h += `<div class="small m">${T('and {n} more', { n: L.length - (own ? 10 : 6) })}</div>`;
    return h;
  }
  const LABEL = {
    handover: ['🗽 Hand over power', 'Independence by agreement: the colony (with small or kindred neighbours) becomes a state that keeps its trade with you. Cheap when its movement is strong; dear where settlers hold land.'],
    selfrule: ['🏛 Grant self-rule', 'An elected assembly and ministers of its own: the movement cools for a time, and a later handover comes easier.'],
    integrate: ['🔗 Integrate it', 'Make the territory part of the realm, its people citizens: its movement all but fades. Open to small territories and to ones where settlers are many.'],
    crackdown: ['⛓ Crack down', 'Arrests, censorship and troops: the movement falls back, at a cost in weariness and legitimacy. Dear when the movement is strong and the world order frowns on it.'],
  };
  function wldSection() {
    const K = ST.uiKit, esc = K.esc, all = deps(); if (!all.length) return '';
    const live1 = active().filter(x => x.pop > 0), wars = live1.filter(x => x.war), recent = state.freed.slice(-8).reverse();
    let h = `<div class="lbl" data-tip="${esc(T('Colonies breaking away one by one as the age of nationalism reaches them, and how their rulers answered.'))}">${T('🗽 Decolonisation ⓘ')}</div>`;
    h += `<div class="small">${DETAILS(T('{a} colonies still ruled from afar ({p} people); {b} have become states', { a: live1.filter(x => x.st !== 'integrated').length, p: K.fmtPop(live1.reduce((n, x) => n + x.pop, 0)), b: state.n.handover + state.n.won }), T('{h} by agreement, {w} by war', { h: state.n.handover, w: state.n.won }))}</div>`;
    if (wars.length) h += `<div class="small">⚔ ${T('Colonial wars')}: ${wars.map(x => `${esc(x.n)} (<span data-pid="${x.o}">${esc(by(x.o)?.name || '?')}</span>)`).join(', ')}</div>`;
    for (const f of recent) h += `<div class="small">🗽 ${K.when(f.t)}: <span data-pid="${f.q}">${esc(f.n)}</span> ${T(f.how === 'war' ? 'after a war against {p}' : 'from {p}', { p: esc(f.fromN) })}</div>`;
    return h;
  }
  function pickSection() {
    const f = fundPlan(); if (!f) return '';
    const K = ST.uiKit, esc = K.esc;
    let h = `<div class="lbl">${T('✊ Your national movement')}</div><div class="small">${T('Your people in {c} live under {p}; the movement stands at {x}.', { c: esc(f.x.n), p: '<b>' + esc(f.P.name) + '</b>', x: K.pct(Math.min(1, f.x.mv)) })}</div>`;
    h += K.tpButton('data-xui="decolon" data-op="fund"', T('✊ Fund the movement'), f.cost, 'x:decolon:fund', f.reason, T('Newspapers, party offices and strikes: the movement grows. When it forces independence you lead the new state.'), 'tp');
    return h;
  }
  function paint(data) {
    for (const x of active()) {
      if (x.pop <= 0) continue; const m = Math.min(1, x.mv);
      const col = x.war ? [200, 40, 40, 220] : x.st === 'integrated' ? [130, 130, 150, 140] : x.st === 'self' ? [70, 130, 210, 120 + 100 * m] : [230, 160 - 120 * m, 40, 90 + 140 * m];
      for (const c of x.cells) { if (!F.own[c]) continue; const j = c * 4; data[j] = col[0]; data[j + 1] = col[1]; data[j + 2] = col[2]; data[j + 3] = col[3]; }
    }
    for (const f of state.freed) { const Q = by(f.q); if (!live(Q)) continue; for (const c of Q.cl) { if (F.own[c] !== Q.id) continue; const j = c * 4; if (data[j + 3]) continue; data[j] = 90; data[j + 1] = 190; data[j + 2] = 110; data[j + 3] = 110; } }
  }
  const legend = () => `<div>${T('Colonies & independence')}</div>`
    + `<div class="cat"><span class="sw" style="background:rgb(230,120,40)"></span>${T('Colony (redder: stronger movement)')}</div>`
    + `<div class="cat"><span class="sw" style="background:rgb(70,130,210)"></span>${T('Self-governing')}</div>`
    + `<div class="cat"><span class="sw" style="background:rgb(130,130,150)"></span>${T('Integrated')}</div>`
    + `<div class="cat"><span class="sw" style="background:rgb(200,40,40)"></span>${T('Colonial war')}</div>`
    + `<div class="cat"><span class="sw" style="background:rgb(90,190,110)"></span>${T('Independent former colony')}</div>`;
  function tip(c, layer) {
    const x = depOf(c); if (!x) return '';
    const P = by(x.o); if (!live(P)) return '';
    return `${STI[x.st]} ${DETAILS(T('{c}, {s} of {p}', { c: x.n, s: T(STN[x.st]), p: P.name }), T('movement {x}', { x: Math.round(Math.min(1, x.mv) * 100) + '%' }), x.war && '⚔')}`;
  }
  function relTags(P, Q) {
    const n = active().filter(x => x.o === Q.id && x.war).length; if (!n) return '';
    return `<span class="tag war" data-tip="${ST.uiKit.esc(T('Fighting to hold its colonies.'))}">⚔ ${T('colonial war')}</span>`;
  }
  const CHIPS = {
    nationalism: 'the age of nationalism', awakening: 'national awakening', schooling: 'schools, press and clinics', worldOrder: 'the world order',
    superpowers: 'anti-colonial great powers', failingCentre: 'a failing centre', wave: 'the wave of independence', size: 'size', distance: 'distance from the metropole',
    settlers: 'settlers', weariness: 'war weariness at home', illegitimacy: 'an illegitimate metropole', selfRule: 'self-rule', overland: 'reached overland',
  };

  ST.ext.register('decolon', {
    order: 48, // before modern (60): its faultCells answer first for the 'decolon' fault line
    polFields: { dcFree: null },
    reset() { state = fresh(); cellDep = null; ownerCol = new Map(); contig = new Map(); },
    serialize: () => state,
    deserialize(o) { state = o && o.deps ? Object.assign(fresh(), o) : fresh(); cellDep = null; contig = new Map(); index(); },
    // yearly in the industrial age (the month hook), every state tick (~10 years) before it
    month(dtY) { advance(dtY, 1); },
    tick(dtY, monthly) { if (!monthly) advance(dtY, 5); },
    faultCells(P, fault, cells) { if (fault !== 'decolon' || !pending) return undefined; return cells.filter(c => pending.has(c)); },
    faultText(P, Q, fault) { if (fault !== 'decolon' || !pendingText) return undefined; return pendingText(Q); },
    plans, act, dipPlans, dipAct,
    check() {
      const bad = [];
      for (const x of deps()) { if (!Number.isFinite(x.mv) || !Number.isFinite(x.pr)) bad.push('colony ' + x.id + ' movement NaN'); if (x.war && x.st === 'free') bad.push('colony ' + x.id + ' at war after independence'); }
      return bad;
    },
    debugSummary() {
      const a = active().filter(x => x.pop > 0);
      return `colonies ${a.length} (${a.filter(x => x.mv >= CRISIS).length} in crisis, ${a.filter(x => x.war).length} at war), independent ${state.n.handover + state.n.won} (${state.n.handover} handed over, ${state.n.won} by war, ${state.n.fed} federations), self-rule ${state.n.selfrule}, integrated ${state.n.integrate}, crushed ${state.n.crushed}, nationalism ${state.w.nat.toFixed(2)}`;
    },
    // API
    colonies: () => deps(), colonyAt: depOf, pressure: x => { const P = by(x.o); return live(P) ? target(x, P) : null; }, world: () => state.w, freed: () => state.freed, choices,
    independence: (x, how) => independence(x, how || 'handover'), fundPlan, MIN_POP, CRISIS,
    ui: {
      sections: [{ tab: 'ovr', html: ovrSection }, { tab: 'wld', html: wldSection }, { tab: 'pick', html: pickSection }],
      layers: [{ id: 'colonies', label: 'Colonies & independence', paint, legend }],
      tip, relTags, chips: CHIPS,
      acts: { 'decolon.back': ['✊ Back their independence movements', 'Money, arms and a voice at the world\'s tables for the national movements in their colonies. Cheap when those movements are already strong; they will hold it against you.'] },
      click(ds) { if (ds.op === 'fund') fund(); },
    },
  });
})();
