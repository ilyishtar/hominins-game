// =====================================================================
// Phase 2 — territorial states & empires (see docs/states-design.md).
// Polities are sets of 1° cells owned by a government, laid over the
// demes (peoples) of sim.js. They tax what they can see (Scott 1998,
// 2017), extend their reach with roads, scribes and granaries, rise
// on metaethnic frontiers (Ibn Khaldun; Turchin 2003), breed nomad
// "shadow empires" beyond their borders (Barfield 2001), fight,
// trade, import, and splinter along fault lines. Nothing here is an
// order: the player only shapes conditions through policies.
// =====================================================================
'use strict';

const States = (() => {
  const W = World, S = Sim, N = W.N, GW = W.GW, GH = W.GH;
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
  // localisation (js/i18n.js): English templates are the keys; generated proper names are transliterated in Chinese
  const T = window.T || ((str, v) => v ? str.replace(/\{(\w+)\}/g, (m, k) => v[k] != null ? v[k] : m) : str);
  const ZH = () => typeof I18n !== 'undefined' && I18n.lang === 'zh';
  const zhN = n => ZH() && typeof Lang !== 'undefined' && n ? Lang.zh(n) : n;
  const CN_NUM = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二', '十三', '十四', '十五', '十六', '十七', '十八', '十九', '二十'];
  const R2N = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8, IX: 9, X: 10, XI: 11, XII: 12, XIII: 13, XIV: 14, XV: 15, XVI: 16, XVII: 17, XVIII: 18, XIX: 19, XX: 20 };
  const zhRuler = n => { if (!ZH() || !n) return n; const m = /^(\S+)(?: ([IVX]+))?$/.exec(n); return m ? zhN(m[1]) + (m[2] && R2N[m[2]] ? CN_NUM[R2N[m[2]]] + '世' : '') : zhN(n); };
  const rnd = Math.random;
  const gauss = () => { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const MAXP = 180;         // includes room for successor states
  const TICK = 10;          // years per state tick
  const SLOW = 50;          // years per slow tick (trade, imports, pressure, formation)

  // ---------------- per-cell fields ----------------
  const own = new Int32Array(N), pop = new Float32Array(N), dom = new Int32Array(N), domV = new Float32Array(N);
  const grain = new Float32Array(N), hort = new Float32Array(N), herd = new Float32Array(N);
  const circ = new Float32Array(N);
  const kmul = new Float32Array(N).fill(1); // what being governed does to each cell's carrying capacity (read by sim.js computeK)
  const kfarm = new Float32Array(N).fill(1); // modern farming the state brings (fertiliser, breeding, pumps): multiplies the field gain in computeK
  const kmed = new Float32Array(N);         // modern medicine the state brings (0–1): lifts the crowd-disease and malaria penalties in computeK
  // what reaches each governed province's people for the demographic transition (sim.js demoTick): schooling, public health, factories and towns (0–1)
  const kschool = new Float32Array(N), kpub = new Float32Array(N), kurb = new Float32Array(N);
  const klong = new Float32Array(N), kgen = new Float32Array(N), kcea = new Float32Array(N); // longevity medicine, crop engineering, desalination & indoor farming (0–1, read by sim.js)
  const kwealth = new Float32Array(N); // the state's wealth per head (P.wealthPC) in each governed province: a future input to the fertility transition
  const gran = new Float32Array(N); // how far stored grain cushions famine deaths in each governed cell (0–0.85, read by sim.js step); it adds no food
  const scar = new Float32Array(N);
  const BKEYS = ['none'].concat(Object.keys(Bio.BELIEFS)), BIDX = Object.fromEntries(BKEYS.map((k, i) => [k, i]));
  const faithC = new Int8Array(N); // faith of each cell's people: follows the dominant people outside states, converts slowly under one         // war devastation: burned fields, broken canals, slowly healing // environmental circumscription: share of nearby land that cannot be farmed (desert, sea, ice, high mountains)
  const terr = new Float32Array(N), mcost = new Float32Array(N), rough = new Float32Array(N), res = new Uint8Array(N);
  const leg = new Float32Array(N), dist = new Float32Array(N), press = new Float32Array(N), pressBy = new Int32Array(N);
  const assim = new Float32Array(N), burden = new Float32Array(N), ownT = new Float32Array(N), prevOwn = new Int32Array(N), prov = new Int8Array(N);
  const mark = new Int32Array(N); let markGen = 1;
  const SLOTS = S.CELL_SLOTS || 8, slotN = new Uint8Array(N), slot = new Int16Array(N * SLOTS); let Aarr = []; // which peoples live in each cell
  const bq = new Int32Array(N), bd = new Uint8Array(N);
  const RES = { metal: 1, timber: 2, horses: 4 };
  // terrain legibility by biome: open alluvial and cereal country is easy to see, count and tax; hills, forest, marsh, steppe and desert are not
  const BLEG = [0, 0, 0.05, 0.12, 0.4, 0.3, 0.7, 0.85, 0.9, 0.3, 0.5, 0.6, 0.5, 0.2, 0.18, 0];
  const BCOST = [9, 9, 5, 3, 0.9, 2.4, 1.4, 0.9, 1, 2.6, 1.5, 1, 1.6, 3.2, 4, 9];

  const E = { pacts: {}, list: [], byId: new Map(), nextId: 1, events: [], wars: [], acc: 0, slowAcc: 0, histAcc: 0, firstT: null, playerId: null, names: new Set(), terrKey: '', ver: 0, hue: 0.13, worldHist: [], dark: [] };
  let aliveC = null; const aliveDirty = () => { aliveC = null; };
  const alive = () => aliveC || (aliveC = E.list.filter(p => p.died === null));
  // how many polities the world can carry follows how much land favours statehood (dense, legible, circumscribed grain land with a state tradition)
  const kcap = () => Math.min(MAXP, E.kcap || 6);
  const room = () => Math.pow(clamp(1 - alive().length / kcap(), 0, 1), 1.5); // formation slows as the suitable land fills up
  // next to an existing state the ceiling is soft: partitions and breakaways fill it, yet a state's neighbours still organise
  // Sim.t counts back from 2026. Ramp through the turn of the era over five centuries.
  const commonEra = () => clamp((2276 - S.t) / 500, 0, 1);
  const roomNear = near => alive().length >= MAXP - 8 ? 0 : Math.max(room(), 0.34 * commonEra(), near > 0.2 ? 0.25 : 0);
  const by = id => E.byId.get(id);

  function reset() {
    own.fill(0); kmul.fill(1); kfarm.fill(1); kmed.fill(0); kschool.fill(0); kpub.fill(0); kurb.fill(0); kwealth.fill(0); klong.fill(0); kgen.fill(0); kcea.fill(0); gran.fill(0); scar.fill(0); faithC.fill(0); if (typeof Lang !== 'undefined' && !E.loading) Lang.reset(); leg.fill(0); assim.fill(0); press.fill(0); pressBy.fill(0); burden.fill(0); ownT.fill(0); prevOwn.fill(0); dist.fill(Infinity); prov.fill(0);
    aliveDirty();
    demeMap.clear(); Aarr = []; blendAcc.clear(); cdMemo.clear(); xFor = '';
    for (const field of [pop, dom, domV, herd, hort, grain, slotN, circ, terr]) field.fill(0);
    Object.assign(E, { dShare: {}, dSince: {}, dNone: {}, pairs: new Map(), tradeSeen: new Set(),
      plAskT: null, monthly: false, slowStage: null, slowDt: 0, stT: 0, hue: 0.13 });
    Object.assign(E, { pacts: {}, kcap: 6, suitable: 0, list: [], byId: new Map(), nextId: 1, events: [], wars: [], acc: 0, slowAcc: 0, histAcc: 0, firstT: null, playerId: null, plOffered: false, plNever: false, names: new Set(), terrKey: '', worldHist: [], dark: [] });
    E.ver++;
    for (const m of X.mods) if (m.mod.reset) try { m.mod.reset(); } catch (e) { xErr(m, 'reset', e); }
    emit('reset');
  }
  const listeners = {};
  function on(ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); }
  function emit(ev, x) { (listeners[ev] || []).forEach(f => { try { f(x); } catch (e) { console.error(e); } }); }

  // ---------------- extension modules (docs/states-ext-api.md) ----------------
  // Pillar modules (js/states-*.js) register here and live in their own files. The core calls them through a few generic
  // hooks: per-tick work, named terms added to existing pressures, lifecycle events, save data, paid acts and UI pieces.
  // A hook with no module costs one array-length check. A module that throws is reported once and the game goes on.
  const HOOKS = ['month', 'tick', 'slow', 'slowEarly', 'polTick', 'polSlow', 'legit', 'cohesion', 'asab', 'tension', 'warParts', 'drive', 'strength', 'tradeV',
    'formation', 'treatyRate', 'aiPolicy', 'faultCells', 'faultText', 'warTick', 'dipPlans', 'check', 'heirOf', 'policyView', 'styleKind', 'tribShare', 'absorb', 'civic', 'allyIds'];
  const X = { mods: [], by: {}, h: {}, ev: {}, errs: [], prof: { by: {}, ticks: 0 }, profOn: true, polF: {}, transient: new Set() };
  for (const k of HOOKS) X.h[k] = [];
  function xRebuild() {
    for (const k of HOOKS) X.h[k] = []; X.ev = {};
    for (const m of X.mods) { if (!m.on) continue; for (const k of HOOKS) if (typeof m.mod[k] === 'function') X.h[k].push(m); if (m.mod.on) for (const e in m.mod.on) (X.ev[e] = X.ev[e] || []).push(m); }
  }
  function xErr(m, k, e) {
    const s = m.name + '.' + k + ': ' + (e && e.message || e);
    if (X.errs.length < 50) X.errs.push(s);
    if (!m.warned) { m.warned = true; console.error('[States.ext] ' + s, e && e.stack || ''); }
  }
  const xt = m => X.profOn ? performance.now() : 0;
  const xp = (m, t0) => { if (X.profOn) X.prof.by[m.name] = (X.prof.by[m.name] || 0) + performance.now() - t0; };
  // call every module's hook k(a, b, c, d)
  function xcall(k, a, b, c, d) { const L = X.h[k]; for (let i = 0; i < L.length; i++) { const m = L[i], t0 = xt(m); try { m.mod[k](a, b, c, d); } catch (e) { xErr(m, k, e); } xp(m, t0); } }
  // pass a number through every module's hook k(v, a, b, c); a module returns the new value (anything not a finite number keeps it)
  function xfold(k, v, a, b, c) { const L = X.h[k]; for (let i = 0; i < L.length; i++) { const m = L[i], t0 = xt(m); try { const r = m.mod[k](v, a, b, c); if (typeof r === 'number' && Number.isFinite(r)) v = r; } catch (e) { xErr(m, k, e); } xp(m, t0); } return v; }
  // the first module answer that is not undefined
  function xfirst(k, a, b, c) { const L = X.h[k]; for (let i = 0; i < L.length; i++) { const m = L[i]; try { const r = m.mod[k](a, b, c); if (r !== undefined) return r; } catch (e) { xErr(m, k, e); } } return undefined; }
  // lifecycle events: modules' on[name](o), then the ordinary listeners (States.on(name, fn), e.g. the UI)
  function xevent(name, o) { const L = X.ev[name]; if (L) for (const m of L) { const t0 = xt(m); try { m.mod.on[name](o); } catch (e) { xErr(m, 'on.' + name, e); } xp(m, t0); } if (listeners[name]) emit(name, o); }
  const xclone = d => typeof d === 'function' ? d() : d && typeof d === 'object' ? JSON.parse(JSON.stringify(d)) : d;
  function xPolDefaults(P) { for (const k in X.polF) if (P[k] === undefined) P[k] = xclone(X.polF[k].def); }
  function register(name, mod) {
    if (X.by[name]) throw new Error('States.ext: module "' + name + '" is registered twice');
    for (const k in mod.polFields || {}) { if (X.polF[k]) throw new Error('States.ext: polity field "' + k + '" of ' + name + ' is already declared by ' + X.polF[k].mod); X.polF[k] = { def: mod.polFields[k], mod: name }; }
    for (const k of mod.transient || []) X.transient.add(k);
    const m = { name, mod, on: mod.enabled !== false };
    X.mods.push(m); X.by[name] = m; X.mods.sort((a, b) => (a.mod.order || 50) - (b.mod.order || 50));
    xRebuild();
    for (const P of E.list) xPolDefaults(P);
    if (mod.init) try { mod.init(); } catch (e) { xErr(m, 'init', e); }
    return mod;
  }
  // state-level paid acts a module offers (not tied to another state): plan list, and buying one
  function xPlans(P, arg) {
    const out = []; if (!P || P.died !== null) return out;
    for (const m of X.mods) { if (!m.on || !m.mod.plans) continue; try { for (const x of m.mod.plans(P, arg) || []) out.push(Object.assign({ mod: m.name, key: 'x:' + m.name + ':' + x.act + (x.arg != null ? ':' + x.arg : '') }, x, { cost: Math.max(3, Math.round(x.cost)) })); } catch (e) { xErr(m, 'plans', e); } }
    return out;
  }
  function xAct(P, mod, act, arg) {
    if (!P || P.id !== E.playerId) return false;
    const m = X.by[mod]; if (!m || !m.on || !m.mod.act) return false;
    const pln = xPlans(P, arg).find(x => x.mod === mod && x.act === act && (arg == null || x.arg == null || String(x.arg) === String(arg)));
    if (!pln || pln.reason || !spendStatecraft(pln.cost)) return false;
    try { m.mod.act(P, act, pln); } catch (e) { xErr(m, 'act', e); }
    E.ver++;
    return true;
  }
  // UI pieces modules declare in mod.ui[kind] (read by states-ui.js): arrays are concatenated, objects merged, functions listed
  function xui(kind) {
    const out = [];
    for (const m of X.mods) { if (!m.on || !m.mod.ui || m.mod.ui[kind] == null) continue; const v = m.mod.ui[kind]; if (Array.isArray(v)) for (const x of v) out.push(Object.assign({ mod: m.name }, x)); else out.push(typeof v === 'function' ? { mod: m.name, fn: v } : Object.assign({ mod: m.name }, v)); }
    return out;
  }
  const ext = {
    register, event: xevent, call: xcall, fold: xfold, ui: xui, plans: xPlans, act: xAct,
    get: name => X.by[name] && X.by[name].on ? X.by[name].mod : null,
    list: () => X.mods.map(m => ({ name: m.name, on: m.on, mod: m.mod })),
    enable(name, on) { const m = X.by[name]; if (m) { m.on = on !== false; xRebuild(); } },
    only(names) { for (const m of X.mods) m.on = names.includes(m.name); xRebuild(); },
    check() { const out = []; for (const m of X.h.check) { try { for (const s of m.mod.check() || []) out.push(m.name + ': ' + s); } catch (e) { xErr(m, 'check', e); } } return out; },
    errors: () => X.errs.slice(),
    prof() { const n = Math.max(1, X.prof.ticks), by = {}; let t = 0; for (const k in X.prof.by) { by[k] = X.prof.by[k] / n; t += by[k]; } return { total: t, by, ticks: X.prof.ticks }; },
    set profiling(v) { X.profOn = !!v; },
  };

  // ---------------- terrain ----------------
  function terrain() {
    const key = W.landVersion + ':' + W.climVersion;
    if (key === E.terrKey) return;
    E.terrKey = key;
    for (let c = 0; c < N; c++) {
      if (!W.land[c]) { terr[c] = 0; mcost[c] = 9; rough[c] = 0; res[c] = 0; if (own[c]) own[c] = 0; continue; }
      let r = 0;
      for (let m = 0; m < 8; m++) { const j = W.nb[c * 8 + m]; if (j < 0) break; r = Math.max(r, Math.abs(W.elev[j] - W.elev[c])); }
      rough[c] = r;
      const bi = W.biome[c], e = W.elev[c];
      terr[c] = BLEG[bi] * clamp(1 - r / 1600, 0.15, 1) * (e > 2600 ? 0.5 : 1);
      mcost[c] = BCOST[bi] * (1 + r / 700) * (e > 3000 ? 1.5 : 1);
      res[c] = (r > 450 || e > 1300 ? RES.metal : 0) | (bi === 5 || bi === 6 || bi === 12 || bi === 13 ? RES.timber : 0) | (bi === 4 || bi === 7 ? RES.horses : 0);
    }
    circumscription();
  }
  // Approximate catchments on the one-degree grid. These weights represent access to
  // exchange and settlement networks. They only matter where people produce a surplus.
  // Latitude, longitude, N/S and E/W radii (degrees), strength.
  const hearths = [
    [32,45,4,4,.80], [36,39,3,4,.65], [28,31.5,6,2,.80], // Mesopotamia, Syria, Nile
    [28,69,5,4,.75], [26,82,4,9,.55], [35,114,4,7,.75], [31,116,4,8,.70],
    [19,-99,3,5,.70], [17,-96,3,5,.65], [16,-90,4,5,.65], [-10,-77.5,5,2.5,.80],
    [-8,-79,3,2,.65], [-13,-74,3,2,.65], [-16.5,-69,3,2,.70], // north-coast valleys, Ayacucho and the Titicaca basin
    [45,21,3,4,.40], [47.5,28,3,5,.45], [49,31,3,4,.40], // Danube and Trypillia
    [19,103,4,3,.35], [14,-4.5,4,5,.45], [9,7,4,5,.35], // Laos, inland Niger, West Africa
  ];
  const hearth = new Float32Array(N);
  let hearthReady = false;
  function circumscription() {
    const bad = j => W.BIOMES[W.biome[j]].ag < 1.5 || W.elev[j] > 2500 || rough[j] > 1000;
    for (let q = 0; q < W.landIdx.length; q++) {
      const c = W.landIdx[q], cy = (c / GW) | 0, cx = c - cy * GW; let b = 0, n = 0;
      for (let dy = -3; dy <= 3; dy++) { const y = cy + dy; if (y < 0 || y >= GH) continue; for (let dx = -3; dx <= 3; dx++) { if (!dx && !dy) continue; const j = y * GW + (cx + dx + GW) % GW; if (!W.land[j]) continue; n++; if (bad(j)) b++; } }
      circ[c] = n ? b / n : 0;
    }
    if (!hearthReady) {
      for (let c = 0; c < N; c++) for (const [lat, lon, ry, rx, weight] of hearths) {
        const distance = ((W.lat[c] - lat) / ry) ** 2 + ((W.lon[c] - lon) / rx) ** 2;
        if (distance < 1) hearth[c] = Math.max(hearth[c], weight * (1 - distance));
      }
      hearthReady = true;
    }
  }
  // where a state can crystallise (0 … ~1.5): legible cereal surplus × circumscription × crowding × the people's tradition of statecraft
  function potential(c, d) {
    if (!settledCore(c)) return 0;
    const dens = pop[c] / W.area[c];
    // A cell averages over ~10,000 km². Settled farmers can concentrate in a
    // valley floor occupying only part of it, particularly on an irrigated river.
    const valley = W.river[c] && W.elev[c] < 1200 ? 1 + 1.5 * (d ? Math.max(d.techs.level('irrigation'), d.techs.level('paddy')) : 1) : 1; // canals or paddies
    const dF = clamp(Math.log10(1 + dens * valley) / 1.3, 0, 1.3);
    const gF = clamp(grain[c] * 1.3, 0, 1);              // grain is easiest to assess and store (Scott 2017); root crops count only when irrigated or temple-stored, at 60%
    const network = 0.58 + 0.22 * circ[c] + 0.55 * W.river[c] + hearth[c];
    const hinterland = 0.50 + 0.50 * Math.min(1, S.landmassArea(c) / 120000);
    // local complexity, not a borrowed skill: towns, records and metal, and millennia of farming behind them
    const tradition = d ? clamp(0.2 + 0.4 * d.techs.level('protocities') + 0.25 * d.techs.level('writing') + 0.25 * d.techs.level('metallurgy'), 0.2, 1) * clamp(S.techAge(d, 'agriculture') / 4000, 0.15, 1) : 1;
    return gF * network * hinterland * dF * tradition * (0.85 + 0.4 * terr[c]);
  }
  function settledCore(c) {
    const d = demeMap.get(dom[c]);
    return !!d && grain[c] >= 0.12 && S.townSite(d, c, domV[c]);
  }
  function pastoralCore(c) {
    const d = demeMap.get(dom[c]);
    return !!d && herd[c] >= 0.25 && S.lifewayAt(d, c) === 4;
  }
  function stepLen(c, j) {
    const rc = (c / GW) | 0, rj = (j / GW) | 0;
    if (rc === rj) return W.cosLat[c] + 0.05;
    if (c - rc * GW === j - rj * GW) return 1;
    return Math.hypot(W.cosLat[c], 1);
  }

  // ---------------- peoples' farming & herding per biome ----------------
  const suitCache = new WeakMap();
  function suitOf(d) {
    const lv = k => d.techs.level(k) >= 0.5 ? 1 : 0;
    const key = (d.domVer || 0) + ':' + lv('agriculture') + lv('pastoralism') + lv('irrigation') + lv('religion') + lv('storage') + ':' + (d.dom ? d.dom.size : 0);
    const rootTax = lv('irrigation') || lv('religion'); /* chuño, pondfield taro, yam stores: root crops a state can count, at a discount */
    const cc = suitCache.get(d); if (cc && cc.k === key) return cc;
    const g = new Float32Array(16), h = new Float32Array(16), t = new Float32Array(16);
    if (d.dom) for (const x of d.dom) {
      const def = x.startsWith('c:') ? Bio.CROPS[x.slice(2)] : x.startsWith('a:') ? Bio.ANIMALS[x.slice(2)] : null; if (!def || def.barnyard && !lv('agriculture')) continue;
      const arr = x.startsWith('a:') ? (lv('pastoralism') ? h : null) : lv('agriculture') ? (def.cereal ? g : t) : null; if (!arr) continue;
      for (const b in def.suit) arr[b] = Math.max(arr[b], def.suit[b]);
      if (arr === t && rootTax) for (const b in def.suit) g[b] = Math.max(g[b], 0.6 * def.suit[b]);
      // The plateau's potato/quinoa package supplies storable food even without irrigated cereal fields.
      if (arr === t && x === 'c:potato' && lv('storage')) g[W.B.ALPINE] = Math.max(g[W.B.ALPINE], 0.9 * def.suit[W.B.ALPINE]);
    }
    const o = { k: key, g, h, t, irr: lv('irrigation') };
    suitCache.set(d, o);
    return o;
  }

  // ---------------- census ----------------
  let demeMap = new Map(); const dLin = [], dBel = []; // per deme id: lineage, belief
  const censusMix = new Map();
  function census() {
    terrain();
    const A = S.alive(); demeMap = new Map(A.map(d => [d.id, d])); Aarr = A;
    pop.fill(0); domV.fill(0); dom.fill(0); slotN.fill(0); censusMix.clear();
    for (const P of alive()) censusMix.set(P.id, {});
    const li = W.landIdx, RS = W.rowStart;
    for (let di = 0; di < A.length; di++) {
      const d = A[di], n = d.dens;
      for (let q = RS[d.r0]; q < RS[d.r1 + 1]; q++) {
        const c = li[q], v = n[c]; if (!(v > 0)) continue;
        pop[c] += v;
        if (v > domV[c]) { domV[c] = v; dom[c] = d.id; }
        if (v > 1 && slotN[c] < SLOTS) slot[c * SLOTS + slotN[c]++] = di;
        const residents = own[c] && censusMix.get(own[c]);
        if (residents) residents[d.id] = (residents[d.id] || 0) + v;
      }
    }
    const suitArr = [];
    dLin.length = 0; dBel.length = 0; for (const d of A) { dLin[d.id] = d.lineage; dBel[d.id] = d.belief || 'none'; }
    for (let q = 0; q < li.length; q++) {
      const c = li[q]; grain[c] = hort[c] = herd[c] = 0;
      if (!dom[c]) continue;
      const su = suitArr[dom[c]] || (suitArr[dom[c]] = suitOf(demeMap.get(dom[c]))), bi = W.biome[c];
      grain[c] = clamp((su.g[bi] + S.cropGain(su.g, c, su.irr)) / 14, 0, 1);
      hort[c] = clamp((su.t[bi] + S.cropGain(su.t, c, su.irr)) / 14, 0, 1); herd[c] = su.h[bi] * (bi === 4 || bi === 7 || bi === 10 || bi === 9 || bi === 11 || bi === 14 ? 1 : 0.4);
    }
    for (let q = 0; q < li.length; q++) { const c = li[q]; if (!dom[c]) continue; if (!own[c] || !faithC[c]) faithC[c] = BIDX[dBel[dom[c]] || 'none'] || 0; }
    for (const P of E.list) { P.cl = []; }
    for (let q = 0; q < li.length; q++) { const c = li[q], o = own[c]; if (!o) continue; const P = by(o); if (!P || P.died !== null) { own[c] = 0; continue; } P.cl.push(c); }
    for (const P of alive()) {
      if (!P.cl.length) { endPolity(P, null, T('faded away')); continue; }
      if (!demeMap.has(P.deme)) { // the ruling people merged into another or vanished: the elite are now whoever dominates the core
        const nd = dom[P.cap] || dom[P.cl[0]]; if (nd) P.deme = nd;
      }
      const R = demeMap.get(P.deme); if (R) P.lineage = R.lineage;
      if (own[P.cap] !== P.id) moveCapital(P);
    }
  }

  // ---------------- naming & colours ----------------
  // names come from the speakers' own language (js/lang.js) when there is one, else from regional syllable pools
  const HAS_LANG = () => typeof Lang !== 'undefined';
  // d: a deme, a deme id, or a polity (which names in its language of government, see Lang.speechOf)
  function langName(region, d, kind) {
    const D = typeof d === 'number' ? (demeMap.get(d) || S.deme(d)) : d;
    return HAS_LANG() && D ? Lang.name(D, kind || 'city') || Bio.placeName(region, rnd) : Bio.placeName(region, rnd);
  }
  function uniqueName(region, d, kind) {
    for (let g = 0; g < 40; g++) {
      const n = langName(region, d, kind);
      if (!E.names.has(n) && !S.places.some(p => p.name === n)) { E.names.add(n); return n; }
    }
    for (let g = 0; g < 20; g++) { const n = langName(region, d, kind) + langName(region, d, 'city').slice(0, 3).toLowerCase(); if (!E.names.has(n)) { E.names.add(n); return n; } }
    return langName(region, d, kind);
  }
  const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX'];
  // A confederation and a dynastic court have different styles. Preserve the founding region on a move.
  const innerSteppe = c => W.lat[c] >= 39 && W.lat[c] <= 55 && W.lon[c] >= 45 && W.lon[c] <= 125;
  function nomadTitle(P) {
    if (P.government === 'monarchy' || P.government === 'despotate') {
      if (innerSteppe(P.foundingCap ?? P.cap) && P.born <= 1826) return '{b} Khaganate';
      return 'Kingdom of {b}';
    }
    if (P.government === 'theocracy') return 'Theocracy of {b}';
    return '{b} Confederacy';
  }
  // Forms of government belong to the govern module (js/states-govern.js, docs/states-ext-api.md §17): it seeds, reviews and
  // overturns P.government / P.govSince, styles the realm's name (styleKind) and applies each form's effects. The core only
  // reads the form: a civic one (councils, elected magistrates) has no dynasty to legitimise, usurp or reunite, its heads of
  // state carry no regnal numbers, and its succession law is elective. A module answers civic(P) through the 'civic' hook;
  // with no such module, P.government stays null (a plain monarchy) except in a save that has one, and CIVIC is the fallback.
  // GOV names the six base forms for display when no module is on.
  const GOV = {
    monarchy: 'Monarchy', republic: 'Republic', oligarchy: 'Oligarchy',
    despotate: 'Despotate', theocracy: 'Theocracy', confederacy: 'Confederacy',
  };
  const CIVIC = new Set(['republic', 'oligarchy']); // the same as the govern module's civic forms
  const govOwned = () => X.h.civic.length > 0;
  const civic = P => { if (!P || !P.government) return false; const r = govOwned() ? xfirst('civic', P) : undefined; return r !== undefined ? !!r : CIVIC.has(P.government); };
  function nameOf(P) {
    if (P.customName) return P.customName; // a full style the player wrote
    const b0 = P.baseCustom ? P.base : zhN(P.base); // a name the player typed is not transliterated
    const b = P.neo ? T('Neo-{b}', { b: b0 }) : b0;
    if (P.kind === 'nomad') return T(nomadTitle(P), { b });
    if (P.kind === 'empire') return T('{b} Empire', { b });
    if (P.kind === 'kingdom') return T((X.h.styleKind.length && xfirst('styleKind', P)) || 'Kingdom of {b}', { b }); // a module may restyle it (government forms: 'Republic of {b}')
    return P.vassal ? `${b}` : `${b}`;
  }
  // a realm with a proper name of its own (the 1950 states, former colonies, a united nation: customName) takes "the" only when the
  // name wants one ("the United Kingdom", "the Soviet Union", "the Federation of Nigeria"), not "the Iceland"
  const NEEDS_THE = /^(United|Soviet|People's|Republic|Netherlands|Federation|Union|Kingdom|Free|Saar|Dominican|Philippines|Vatican|Ivory|Gold|Gambia|Bahamas|Gaza|Faroe|Cayman|Seychelles|Maldives|Comoros|Solomon|Marshall|Central|Holy|Democratic|Islamic|Grand|Federal|Commonwealth|Empire|Caliphate|Emirate|Sultanate|Principality|Duchy|Confederation|Trucial)|\bof\b|\bIslands\b|\bStates\b|\bHebrides\b/;
  const the = P => ZH() || (P.kind === 'city' && !P.neo) ? P.name : P.customName && !NEEDS_THE.test(P.customName) ? P.name : 'the ' + P.name;
  function hsl(h, s, l) {
    const f = n => { const k = (n + h * 12) % 12, a = s * Math.min(l, 1 - l); return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
    return [f(0), f(8), f(4)];
  }
  function newColor(parent) {
    let h;
    if (parent && by(parent)) h = (by(parent).hue + 0.06 + rnd() * 0.12) % 1;
    else { E.hue = (E.hue + 0.618034) % 1; h = E.hue; }
    return h;
  }
  const hex = c => '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
  const unhex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  // ---------------- flags & symbols ----------------
  // tinctures: two "metals" (gold, silver) and colours; the rule of tincture puts metal on colour for contrast
  const TINCT = { or: '#e8b82e', argent: '#f2efe6', gules: '#c0392b', azure: '#2c5fa8', vert: '#2e8b57', sable: '#1d1d22', purpure: '#6c3483', tenne: '#c46a22', sky: '#5aa9d6', ochre: '#9a6a2a', crimson: '#7d1a2a', teal: '#1f8080' };
  const METALS = ['#e8b82e', '#f2efe6'];
  const DIVS = ['plain', 'pale', 'fess', 'bend', 'triV', 'triH', 'cross', 'saltire', 'chief', 'border', 'canton', 'quarterly', 'chevron'];
  const HAS_FLAG_RULES = typeof FlagSymbols !== 'undefined';
  const CHARGES = HAS_FLAG_RULES ? FlagSymbols.ids.slice() : ['sun', 'star', 'star8', 'crescent', 'disc', 'ring', 'cross', 'tower', 'crown', 'tree', 'horns', 'eye', 'wheel', 'labrys', 'lotus', 'mountain', 'wave', 'bird', 'bow', 'spears'];
  const BELIEF_CH = { skygods: ['sun', 'star8', 'crown', 'bird'], warrior: ['labrys', 'spears', 'bow', 'horns'], earthmother: ['tree', 'lotus', 'wave', 'disc'], mystery: ['eye', 'star', 'ring', 'wheel'], ancestors: ['tower', 'mountain', 'cross', 'ring'], animism: ['horns', 'bird', 'tree', 'crescent'] };
  const pick = a => a[Math.floor(rnd() * a.length)];
  const lum = h => { const [r, g, b] = unhex(h); return 0.299 * r + 0.587 * g + 0.114 * b; };
  function chargeContext(P) {
    const R = S.deme(P.deme);
    const familiarity = id => {
      const cultural = R && R.techs ? R.techs.level(id) : 0;
      // State institutions spread locally; cultural knowledge alone gives a
      // smaller exposure bonus for imported or newly encountered devices.
      return INST_IDS.includes(id) ? Math.max(P.inst && P.inst[id] || 0, (cultural || 0) * 0.25) : cultural;
    };
    return FlagSymbols.context(W, P, { owns: c => !P.id || own[c] === P.id, belief: R && R.belief, techLevel: familiarity });
  }
  function chargeCulture(P) {
    const R = S.deme(P.deme);
    return P.kind === 'nomad' ? ['horse', 'wolf', 'ram', 'bow', 'crescent', 'horns', 'sun', 'bird', 'spears'] : R && BELIEF_CH[R.belief] || [];
  }
  function pickCharge(P) { return HAS_FLAG_RULES ? FlagSymbols.choose(chargeContext(P), rnd, chargeCulture(P)) : pick(CHARGES); }
  function chargeOptions(P) {
    if (!HAS_FLAG_RULES) return CHARGES.map(id => ({ id, label: id, eligible: true, weight: 1, reason: '' }));
    const ctx = chargeContext(P), culture = chargeCulture(P);
    return CHARGES.map(id => Object.assign({ label: FlagSymbols.rules[id].label, group: FlagSymbols.rules[id].group }, FlagSymbols.evaluate(id, ctx, culture)));
  }
  function genFlag(P, parent) {
    if (parent && parent.flag) { // heraldic continuity: successors keep the parent's arms with a difference
      const f = JSON.parse(JSON.stringify(parent.flag));
      if (P.neo) return f;
      if (rnd() < 0.5) f.div = pick(DIVS); else f.ch = pickCharge(P);
      f.f[0] = P.css; if (Math.abs(lum(f.f[0]) - lum(f.f[1])) < 60) f.f[1] = lum(f.f[0]) > 128 ? TINCT.sable : pick(METALS);
      return f;
    }
    const R = S.deme(P.deme), c0 = P.css, dark = lum(c0) < 150;
    const metal = pick(METALS), c1 = dark ? metal : rnd() < 0.5 ? TINCT.sable : pick([TINCT.gules, TINCT.azure, TINCT.vert, TINCT.purpure]);
    const c2 = pick(Object.values(TINCT).filter(c => c !== c0 && c !== c1));
    const div = P.kind === 'nomad' ? pick(['plain', 'fess', 'bend', 'chief']) : pick(DIVS.concat(['plain', 'plain']));
    const ch = rnd() < 0.85 ? pickCharge(P) : '';
    const cc = div === 'plain' || div === 'border' ? (dark ? metal : TINCT.sable) : lum(c1) > 150 && lum(c0) > 150 ? TINCT.sable : metal === c1 ? (dark ? TINCT.argent : TINCT.sable) : metal;
    return { f: [c0, c1, c2], div, ch, cc };
  }
  function setFlag(id, patch) {
    const P = by(id); if (!P || P.id !== E.playerId) return false;
    P.flag = Object.assign({}, P.flag, patch); if (patch.f) P.flag.f = patch.f.slice(0, 3);
    P.flagCustom = true; E.ver++; emit('flag', P); return true;
  }
  // the player's state can be renamed: `base` is the short name the kind's title wraps ("Kingdom of …"); `full` replaces the whole style
  function rename(id, base, full) {
    const P = by(id); if (!P || P.id !== E.playerId || P.died !== null) return false;
    base = String(base || '').trim().slice(0, 28); full = String(full || '').trim().slice(0, 44);
    if (!base && !full) return false;
    const old = P.name;
    if (base && base !== P.base) { P.base = base; P.baseCustom = true; P.neo = false; E.names.add(base); }
    P.customName = full || null;
    P.name = nameOf(P);
    if (P.name !== old) chron(P, T('{old} is henceforth known as {p}.', { old, p: P.name }), { icon: '✒' });
    E.ver++; emit('flag', P); return true;
  }
  function setColor(id, h) {
    const P = by(id); if (!P || P.id !== E.playerId || !/^#[0-9a-f]{6}$/i.test(h)) return false;
    P.css = h.toLowerCase(); P.color = unhex(P.css); P.colorCustom = true; E.ver++; emit('flag', P); return true;
  }

  // ---------------- chronicle ----------------
  function chron(P, text, opts = {}) {
    text = text.charAt(0).toUpperCase() + text.slice(1);
    const lat = opts.c != null ? W.lat[opts.c] : P ? W.lat[P.cap] : null, lon = opts.c != null ? W.lon[opts.c] : P ? W.lon[P.cap] : null;
    const e = { t: S.t, text, icon: opts.icon || '🏛', pid: P ? P.id : null, kind: opts.kind || 'polity', big: !!opts.big };
    if (opts.detail) Object.assign(e, opts.detail);
    if (P) { P.log.push(e); if (P.log.length > 80) P.log.shift(); }
    if (opts.quiet && !(P && P.id === E.playerId)) return; // routine: only in the polity's own annals
    E.events.push(e); if (E.events.length > 500) E.events.shift();
    const mine = P && (P.id === E.playerId || P.deme === S.trackedId || P.founderDeme === S.trackedId);
    if (opts.big || mine || opts.world) S.log(opts.type || 'civilization', text, lat, lon, !!(opts.big || (mine && opts.key)), opts.detail || opts.icon || '🏛');
    emit('event', e);
  }

  // ---------------- rulers & dynasties ----------------
  function newDynasty(P, how, region) {
    const r = region != null ? region : W.region[P.cap];
    const nm = uniqueName(r, P, 'dynasty'); // the state's language of government (Lang.speechOf), else its rulers' speech
    const pool = [0, 1, 2, 3].map(() => langName(r, P, 'person'));
    P.dynasty = { name: nm, from: S.t, how: how || 'founded', pool, used: {} };
    P.dynasties.push({ name: nm, from: S.t, to: null, how: how || 'founded' });
    newRuler(P, true);
  }
  function newRuler(P, newLine) {
    const D = P.dynasty, law = P.policy ? P.policy.succession : 'primo';
    const nm = civic(P) ? langName(W.region[P.cap], P, 'person') : D.pool[Math.floor(rnd() * D.pool.length)];
    D.used[nm] = (D.used[nm] || 0) + 1;
    if (!civic(P) && D.used[nm] >= 6 && rnd() < 0.5) D.pool[D.pool.indexOf(nm)] = langName(W.region[P.cap], P, 'person'); // fashions in royal names change
    // primogeniture takes whoever is born first (and sometimes a child); partible and elective systems pick among several kinsmen
    let able0 = law === 'elective' ? Math.max(rnd(), rnd(), rnd()) : law === 'partible' ? Math.max(rnd(), rnd()) : rnd();
    // the heir's age: under primogeniture the eldest son, a generation younger than the king who died (so a child only when
    // the father died young); kinsmen chosen by election or shared out among heirs are grown men; founders and usurpers too
    const prev = P.ruler, prevAge = prev && !newLine ? rulerAge(prev) : null;
    const people = S.deme(P.deme), majority = ageOfMajority(people);
    let age;
    if (law === 'primo' && prevAge != null) {
      const gap = people && people.arche.has('elves') ? S.lifeCached(people).gen * (0.75 + 0.5 * rnd()) : 20 + 14 * rnd();
      age = Math.max(1, prevAge - gap);
    } else age = majority + 6 + 23 * rnd();
    const hx = !newLine && X.h.heirOf.length ? xfirst('heirOf', P, law) : undefined; // a module's heir pool names who inherits: { age, able }
    if (hx) { if (hx.age > 0) age = hx.age; if (hx.able >= 0) able0 = hx.able; }
    const minor = age < majority;
    P.ruler = { name: nm + (!civic(P) && (D.used[nm] > 1 || rnd() < 0.3) ? ' ' + ROMAN[Math.min(20, D.used[nm])] : ''), from: S.t, age, able: minor ? Math.min(able0, 0.3) : able0, able0, minor };
    P.reigns = (P.reigns || 0) + 1;
  }
  const ageOfMajority = d => d && (d.arche.has('elves') || d.traits.childhood > 20) ? d.traits.childhood : 16;
  const rulerAge = r => (r.age != null ? r.age : 35) + (r.from - S.t);
  // yearly chance that the ruler dies or is deposed: violence and disease at any age, and ageing (Gompertz) on top
  function rulerExitChance(P, years) {
    const age = rulerAge(P.ruler), d = S.deme(P.deme);
    if (!d) return 1 - Math.exp(-(0.012 + (age < 10 ? 0.01 : 0) + 0.00035 * Math.exp(0.09 * (age - 20))) * years);
    const elapsed = Math.min(years, Math.max(0, P.ruler.from - S.t));
    return 1 - S.lifeCached(d).surviveInterval(Math.max(0, age - elapsed), elapsed) * Math.exp(-0.002 * elapsed);
  }
  // a child ruler comes of age and governs in their own right
  function comeOfAge(P) {
    const r = P.ruler; if (!r || !r.minor || rulerAge(r) < ageOfMajority(S.deme(P.deme))) return;
    r.minor = false; r.able = r.able0 != null ? r.able0 : r.able;
    chron(P, T('{r} comes of age and rules {p} in person; the regency ends.', { r: zhRuler(r.name), p: the(P) }), { icon: '👑', quiet: true });
  }
  function endDynasty(P) { const d = P.dynasties[P.dynasties.length - 1]; if (d && d.to === null) d.to = S.t; }

  // ---------------- policies ----------------
  /* generals in power, and mass parties that rule by mobilising society, arm: a junta or a one-party state that the player does not lead
     leans its budget towards the army (the Soviet bloc, North Korea, military Latin America). leanArmy moves a live budget when a regime
     takes or loses power (states-modern setRegime, the 1950 start); aiPolicy adds it whenever it draws a new budget. */
  const REG_ARMY = { junta: 0.3, oneparty: 0.25 };
  function leanArmy(P, from, to) {
    const b = P.policy && P.policy.budget, d = (REG_ARMY[to] || 0) - (REG_ARMY[from] || 0); if (!b || !d || P.id === E.playerId || P.kind === 'nomad') return;
    b.army = Math.max(0.05, b.army + d); let t = 0; for (const k in b) t += b[k]; for (const k in b) b[k] /= t;
  }
  const DEF_POLICY = () => ({ tax: 0.18, budget: { army: 0.25, roads: 0.2, granary: 0.15, admin: 0.2, temples: 0.2 }, frontier: 'walls', religion: 'cult', subjects: 'autonomy', succession: 'primo' });
  function aiPolicy(P, init) {
    if (P.id === E.playerId && !init) return;
    const R = demeMap.get(P.deme) || S.deme(P.deme);
    const pol = P.policy || DEF_POLICY();
    const agg = R ? R.traits.aggression : 0.4, open = R ? R.policy.openness : 1;
    pol.tax = clamp(0.13 + 0.1 * P.bureau + 0.04 * (agg - 0.4) + 0.03 * gauss() - (P.legit < 0.35 ? 0.04 : 0), 0.06, 0.38);
    const nomadThreat = P.m ? P.m.nomad : 0, atWar = E.wars.some(w => warHas(w, P.id));
    const b = { army: 0.22 + (REG_ARMY[P.mReg] || 0) + (atWar ? 0.12 : 0) + 0.2 * nomadThreat + 0.05 * rnd(), roads: 0.17 + 0.08 * rnd(), granary: 0.12 + (P.shock > 0.1 ? 0.1 : 0) + 0.05 * rnd(), admin: 0.17 + 0.08 * rnd(), temples: 0.15 + 0.1 * rnd() };
    if (P.kind === 'nomad') { b.roads = 0.02; b.granary = 0.04; b.admin = 0.06; b.army = 0.6; b.temples = 0.12; }
    const t = Object.values(b).reduce((a, x) => a + x, 0); for (const k in b) b[k] /= t;
    pol.budget = b;
    if (P.kind === 'nomad') pol.frontier = 'forward';
    else if (nomadThreat > 0.25) pol.frontier = P.fc > 1.1 && rnd() < 0.55 ? 'tribute' : 'walls';
    else pol.frontier = P.asab > 0.55 && P.legit > 0.45 && rnd() < 0.5 + 0.4 * (agg - 0.4) ? 'forward' : rnd() < 0.7 ? 'walls' : 'tribute';
    const otherFaith = P.m ? P.m.otherFaith : 0;
    pol.religion = R && R.belief === 'skygods' && otherFaith < 0.35 ? 'cult' : otherFaith > 0.3 ? (rnd() < 0.5 ? 'tolerant' : 'syncretic') : rnd() < 0.6 ? 'cult' : 'syncretic';
    pol.subjects = agg > 0.6 && rnd() < 0.6 ? 'coerce' : open > 1.2 || rnd() < 0.35 ? 'assimilate' : 'autonomy';
    if (init) pol.succession = P.kind === 'nomad' ? (rnd() < 0.6 ? 'partible' : 'elective') : rnd() < 0.6 ? 'primo' : rnd() < 0.6 ? 'partible' : 'elective';
    P.policy = pol;
    P.nextAI = S.t - (80 + rnd() * 120);
    if (X.h.aiPolicy.length) xcall('aiPolicy', P, pol, !!init); // modules set their own levers for AI states (and the player's at founding)
  }

  // ---------------- founding & ending ----------------
  // no two living polities share a name or a capital's name ("Kingdom of Tǒto" twice): a seat named after a nearby town that is
  // another state's capital, or two towns with the same name, get a fresh name from the founders' language
  const nameTaken = n => !!n && alive().some(Q => Q.base === n || Q.capName === n);
  // Regional styles available to a new Han-speaking court. Political boundaries and dates emerge in play.
  const hanRegions = [['Shu',30.7,104.1], ['Wu',32.1,118.8], ['Wei',36.3,114.6],
    ['Chu',30.4,112.2], ['Qin',34.3,108.9], ['Qi',36.8,118.3], ['Yan',39.9,116.4],
    ['Yue',30,120.6], ['Liang',37.9,102.6], ['Jin',35.6,111.4]];
  function regionalStyle(o) {
    if (o.why === 'history' || o.kind === 'nomad') return null;
    if (S.deme(o.deme)?.histId === 'han') {
      let best = null, nearest = 8;
      for (const [name, lat, lon] of hanRegions) {
        const distance = Math.hypot(W.lat[o.cap] - lat, (W.lon[o.cap] - lon) * W.cosLat[o.cap]);
        if (distance < nearest && !nameTaken(name)) { best = name; nearest = distance; }
      }
      if (best) return best;
    }
    const speech = HAS_LANG() && Lang.L.langs[Lang.L.deme[o.deme]];
    const available = speech?.history?.names?.state?.filter(name => !nameTaken(name));
    return available?.length ? pick(available) : null;
  }
  function freshNames(o) {
    const r = W.region[o.cap];
    if (nameTaken(o.capName)) {
      const isPlace = S.places.some(p => p.c === o.cap && !p.ruined && p.name === o.capName);
      if (isPlace) { if (o.base === o.capName || !o.base) o.base = uniqueName(r, o.deme, 'state'); } // the town keeps its name; the realm takes another
      else { const was = o.capName; o.capName = uniqueName(r, o.deme, 'city'); if (o.base === was) o.base = o.capName; }
    }
    if (nameTaken(o.base) && !o.neo) o.base = uniqueName(r, o.deme, 'state');
  }
  function makePolity(o) {
    if (o.kind === 'nomad' && o.parent) o.base = confederateName(S.deme(o.deme), o.cap);
    else if (!o.neo && (!o.base || o.base === o.capName || o.why === 'primary' || o.why === 'secondary')) o.base = regionalStyle(o) || o.base;
    freshNames(o);
    const R = S.deme(o.deme);
    const P = {
      id: E.nextId++, base: o.base, neo: !!o.neo, name: '', kind: o.kind || 'city', shadow: o.shadow || null,
      deme: o.deme, founderDeme: o.founderDeme || o.deme, lineage: R ? R.lineage : null, parent: o.parent || null,
      born: S.t, died: null, endBy: null, endHow: null, cap: o.cap, capName: o.capName, seats: [{ c: o.cap, name: o.capName }],
      foundingCap: o.cap,
      hue: newColor(o.parent), color: null, css: null,
      pop: 0, cells: 0, comp: {}, output: 0, wealthPC: by(o.parent)?.wealthPC ?? 0, ecA: by(o.parent)?.ecA ?? 1,
      legit: o.legit != null ? o.legit : 0.6, cohesion: 0.7, asab: o.asab != null ? o.asab : 0.6,
      bureau: o.bureau != null ? o.bureau : 0.08, roads: o.roads != null ? o.roads : 0.04, granary: 0.6, army: 0, revenue: 0, taxBase: 0,
      tradeInc: 0, tribIn: 0, tribOut: 0, raidIn: 0, raidLoss: 0, wallCost: 0, legMean: 0, burdenMean: 0, reach: 4, fc: 1,
      glory: 0, elite: 0.1, succCrisis: 0, shock: 0, fled: 0, captives: 0, assimilated: 0, vultureGain: 0, peak: 0, peakCells: 0,
      policy: null, dynasty: null, dynasties: [], ruler: null, reigns: 0, trade: [], imports: [], overlord: null,
      hist: [], log: [], tension: {}, stress: 0, m: null, cl: [], bio: new Float32Array(16), firstEmpire: false, why: o.why || '',
      treasury: 0.3, adv: 0, era: null, eras: [], near: o.near || null,
    };
    const cc = hsl(P.hue, o.kind === 'nomad' ? 0.45 : 0.62, o.kind === 'nomad' ? 0.6 : 0.55);
    P.color = cc; P.css = hex(cc);
    { const par = o.parent ? by(o.parent) : null; P.inst = {}; P.pursue = {}; if (par && par.inst) for (const k in par.inst) P.inst[k] = par.inst[k] * 0.8; else if (R) for (const id of INST_IDS) if (R.techs.level(id) >= 0.5) P.inst[id] = 0.3; }
    P.flag = genFlag(o.flagCells ? Object.assign({}, P, { cl: o.flagCells, id: 0 }) : P, o.parent ? by(o.parent) : null);
    E.list.push(P); E.byId.set(P.id, P); aliveDirty();
    aiPolicy(P, true);
    if (o.policy) { P.policy = JSON.parse(JSON.stringify(o.policy)); P.nextAI = S.t - (60 + rnd() * 100); }
    newDynasty(P, o.dynHow || 'founded', R ? R.region : undefined);
    P.name = nameOf(P);
    xPolDefaults(P);
    if (E.firstT === null) { E.firstT = S.t; emit('firstState', P); }
    E.ver++;
    xevent('founded', { P, parent: P.parent ? by(P.parent) : null, why: P.why }); // no land yet: secession, tribes and collapse fire their own events once it has some
    return P;
  }
  function claim(P, c) {
    if (own[c] && own[c] !== P.id) { const Q = by(own[c]); prevOwn[c] = own[c]; if (Q && Q.kind === 'empire' && (Q.died !== null || Q.legit < 0.3)) P.vultureGain++; }
    own[c] = P.id; ownT[c] = S.t; leg[c] *= 0.4; assim[c] = P.deme === dom[c] ? 1 : 0;
  }
  function claimRadius(P, c0, r, pred) {
    const q = [c0], cost = new Map([[c0, 0]]);
    claim(P, c0);
    for (let i = 0; i < q.length; i++) {
      const c = q[i], k = cost.get(c);
      for (let m = 0; m < 8; m++) {
        const j = W.nb[c * 8 + m]; if (j < 0) break;
        if (own[j] || pop[j] <= 0 || cost.has(j)) continue;
        if (pred && !pred(j)) continue;
        const nk = k + 0.5 * (mcost[c] + mcost[j]) * stepLen(c, j);
        if (nk > r) continue;
        cost.set(j, nk); claim(P, j); q.push(j);
      }
    }
    return q.length;
  }
  function addSeatPlace(P, c, name, d, historical = false) {
    if (!historical && (P.kind === 'nomad' || !settledCore(c))) return;
    if (S.places.some(p => p.c === c && !p.ruined)) return;
    const p = { type: 'capital', name, lat: W.lat[c], lon: W.lon[c], c, t: S.t, deme: d, lineage: S.deme(d) ? S.deme(d).lineage : null, ruined: false, polity: P.id };
    S.places.push(p); S.emit('place', p);
  }
  function found(o) {
    if (alive().length >= MAXP + (o.kind === 'nomad' ? 10 : 0)) return null;
    if (!o.base) o.base = o.kind === 'kingdom' && HAS_LANG() && rnd() < 0.5 ? uniqueName(W.region[o.cap], o.deme, 'state') : o.capName;
    const P = makePolity(o);
    const hinterland = !o.pred && ['primary', 'city', 'secondary'].includes(o.why)
      ? c => !pastoralCore(c) && pop[c] / W.area[c] > 0.25 : o.pred;
    claimRadius(P, o.cap, o.r || 1.5, hinterland);
    if (o.addPlace !== false) addSeatPlace(P, o.cap, o.capName, o.deme, o.why === 'history');
    P.cl = []; for (let q = 0; q < W.landIdx.length; q++) { const c = W.landIdx[q]; if (own[c] === P.id) P.cl.push(c); }
    // The new realm now has its real territory, including coasts away from its capital.
    if (!o.parent) P.flag.ch = rnd() < 0.85 ? pickCharge(P) : '';
    P.cells = P.cl.length; let pp = 0; for (const c of P.cl) pp += pop[c]; P.pop = pp;
    refreshKind(P, true);
    return P;
  }
  function endPolity(P, byP, how) {
    if (P.died !== null) return;
    P.died = S.t; P.endBy = byP ? byP.id : null; P.endHow = how; endDynasty(P); aliveDirty();
    for (const p of S.places) if (p.polity === P.id) { p.polity = undefined; p.polityWas = P.id; }
    for (const c of P.cl) if (own[c] === P.id) { own[c] = 0; prevOwn[c] = P.id; }
    for (let q = 0; q < W.landIdx.length; q++) { const c = W.landIdx[q]; if (own[c] === P.id) { own[c] = 0; prevOwn[c] = P.id; } }
    const ended = E.wars.filter(w => w.a === P.id || w.b === P.id);
    E.wars = E.wars.filter(w => w.a !== P.id && w.b !== P.id);
    for (const w of E.wars) if (w.sides) for (const s of ['a', 'b']) w.sides[s] = w.sides[s].filter(id => id !== P.id); // a fallen ally leaves the war
    if (P.era) endEra(P, true);
    for (const k in E.pacts) { const [a, b] = k.split(':'); if (+a === P.id || +b === P.id) delete E.pacts[k]; }
    const freed = [];
    for (const Q of alive()) { Q.trade = Q.trade.filter(t => t.id !== P.id); if (Q.overlord === P.id) { Q.overlord = null; freed.push(Q); } }
    if (P.kind === 'empire' || P.peakCells > 60) E.dark.push({ id: P.id, t: S.t, c: P.cap, base: P.base });
    demote(P, null);
    E.ver++;
    for (const w of ended) endWarEv(w, 'fallen', w.a === P.id ? by(w.b) : by(w.a), P);
    for (const Q of freed) xevent('vassalEnd', { P: Q, O: P, how: 'fallen' });
    xevent('died', { P, by: byP || null, how });
    if (P.id === E.playerId) emit('playerFell', P);
  }
  // a fallen or abandoned royal seat becomes an ordinary town on the map
  function demote(P, keep) {
    for (const p of S.places) if ((p.polity === P.id || p.polityWas === P.id) && p.type === 'capital' && p.c !== keep) { p.type = 'city'; emit('demoted', p); }
  }
  function moveCapital(P) {
    let best = -1, bv = -1;
    for (const c of P.cl) { const v = pop[c] * (0.5 + terr[c]); if (v > bv) { bv = v; best = c; } }
    if (best < 0) return;
    const seat = P.seats.find(s => s.c === best);
    const old = P.capName;
    P.cap = best; P.capName = seat ? seat.name : uniqueName(W.region[best], P, 'city');
    P.seats = [{ c: best, name: P.capName }, ...P.seats.filter(s => s.c !== best && own[s.c] === P.id)];
    addSeatPlace(P, best, P.capName, P.deme); demote(P, best);
    chron(P, T('{p} moves its capital from {a} to {b}.', { p: the(P), a: zhN(old), b: zhN(P.capName) }), { icon: '👑' });
    xevent('capital', { P, from: old, to: P.capName });
  }
  function refreshKind(P, silent) {
    const R = demeMap.get(P.deme);
    const peoples = Object.values(P.comp).filter(v => v > 0.1 * P.pop).length;
    let k = P.kind;
    if (P.kind !== 'nomad') k = P.cells > 55 || (P.cells > 30 && peoples >= 2 && R && R.techs.level('empire') >= 0.5) ? 'empire' : P.cells > 3 ? 'kingdom' : 'city';
    if (P.kind === 'empire' && k !== 'empire' && P.cells > 40) k = 'empire'; // hysteresis
    if (k !== P.kind) {
      const old = the(P), was = P.kind; P.kind = k; P.name = nameOf(P); E.ver++;
      xevent('kind', { P, from: was, to: k });
      if (!silent && k === 'empire' && !P.firstEmpire) { // announced once per polity, not each time it crosses the size line
        const first = !E.list.some(Q => Q !== P && Q.firstEmpire);
        P.firstEmpire = true;
        chron(P, T(first ? 'The first empire: {old} becomes {p}, ruling {n} people of {k} peoples across {c} provinces of land.' : '{old} becomes {p}, ruling {n} people of {k} peoples across {c} provinces of land.', { old, p: the(P), n: fmtN(P.pop), k: peoples, c: P.cells }), { icon: '🦅', big: true, key: true });
      }
    } else P.name = nameOf(P);
  }
  const fmtN = n => ZH() && I18n.num ? I18n.num(n) : n >= 1e9 ? (n / 1e9).toFixed(2) + ' billion' : n >= 1e6 ? (n / 1e6).toFixed(1) + ' million' : n >= 1e3 ? Math.round(n / 1e3) + ' thousand' : Math.round(n) + '';

  // ---------------- distances from the capital ----------------
  const hk = new Float32Array(N * 3), hn = new Int32Array(N * 3); let hs = 0;
  function hpush(n, k) { let i = hs++; while (i > 0) { const p = (i - 1) >> 1; if (hk[p] <= k) break; hk[i] = hk[p]; hn[i] = hn[p]; i = p; } hk[i] = k; hn[i] = n; }
  function hpop() { const n = hn[0], k = hk[0]; const lk = hk[--hs], ln = hn[hs]; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= hs) break; if (c + 1 < hs && hk[c + 1] < hk[c]) c++; if (hk[c] >= lk) break; hk[i] = hk[c]; hn[i] = hn[c]; i = c; } hk[i] = lk; hn[i] = ln; popK = k; return n; }
  let popK = 0;
  function dijkstra(P) {
    for (const c of P.cl) dist[c] = Infinity;
    const R = demeMap.get(P.deme);
    const sea = R && (R.techs.level('boats') >= 0.5 || R.techs.level('navigation') >= 0.5 || il(P, 'oceanships') >= 0.5) ? (R.techs.level('seatrade') >= 0.5 ? 1.3 : 2.4) : 0;
    const roadF = 1 - 0.55 * P.roads, id = P.id;
    const seaF = sea * (1 - 0.3 * il(P, 'harbours'));
    hs = 0; dist[P.cap] = 0; hpush(P.cap, 0);
    while (hs) {
      const c = hpop(), k = popK; if (k > dist[c]) continue;
      for (let m = 0; m < 8; m++) {
        const j = W.nb[c * 8 + m]; if (j < 0) break;
        if (own[j] !== id) continue;
        const nk = k + 0.5 * (mcost[c] + mcost[j]) * stepLen(c, j) * roadF;
        if (nk < dist[j]) { dist[j] = nk; hpush(j, nk); }
      }
      if (sea && W.coast[c]) for (let s = W.seaStart[c]; s < W.seaStart[c + 1]; s++) {
        const j = W.seaTo[s]; if (own[j] !== id) continue;
        const nk = k + W.seaDist[s] * seaF;
        if (nk < dist[j]) { dist[j] = nk; hpush(j, nk); }
      }
    }
    // provinces across open ocean: with ocean-going ships they are far, not cut off; viceroys bring them closer still
    if (sea && il(P, 'oceanships') >= 0.5) { const far = (P.reach || 4) * (2 - 0.8 * il(P, 'viceroys')); for (const c of P.cl) if (dist[c] === Infinity) dist[c] = far; }
  }
  const reachF = (d, R) => d === Infinity ? 0 : Math.exp(-(d / R) * (d / R));
  const STATECRAFT_YRS = 200; // the most a state not led by the player keeps banked, in years of its statecraft income (see econ)
  const IND_TAX = 1; // the industry tax's yield on the modern product, against the land tax's on the harvest surplus (see econ)
  const MIL_EQ = 5, MIL_MAT = 0.75; // an industrial soldier's kit, in multiples of his pay at full industry; returns to matériel per soldier, the same as to men (strength ∝ army^0.75), so money buys as much strength in either (see econ)
  const armyEq = P => P.army * (P.milScale || 1); // the army in the old establishment's soldiers: what its budget would have raised in men

  // ---------------- economy, legitimacy, cohesion, asabiyya ----------------
  function lvR(P, k) { const R = demeMap.get(P.deme); return R ? R.techs.level(k) : 0; }
  // The budget. Revenue is split by the five budget shares into heads: army, works (roads and canals), granaries,
  // administration and temples. A head's funding F is measured against a standard establishment (1 = the usual share of an
  // ordinary revenue per head). Institutions are not a tax on all revenue: each salaried or garrisoned one belongs to a head
  // and makes that head's establishment dearer (INST_LOAD), so the same money buys fewer soldiers, roads or clerks; customs,
  // crafts and knowledge (law codes, coinage, iron, salvation religions…) cost nothing to keep. A head funded below 60% of
  // what its institutions need runs them at reduced effect, and below half they decay.
  const STD = { army: 0.25, roads: 0.2, granary: 0.15, admin: 0.2, temples: 0.2 };
  const HEAD = { standing: 'army', frontier: 'army', cavalry: 'army', chariots: 'army', gunpowder: 'army', conscription: 'army', harbours: 'army',
    census: 'admin', bureaucracy: 'admin', governors: 'admin', viceroys: 'admin', cadastre: 'admin', embassies: 'admin',
    roads: 'roads', canals: 'roads', colonies: 'roads', granaries: 'granary' };
  const INST_LOAD = { standing: 0.3, frontier: 0.15, cavalry: 0.08, chariots: 0.05, gunpowder: 0.15, conscription: 0.1, harbours: 0.12,
    census: 0.1, bureaucracy: 0.3, governors: 0.2, viceroys: 0.15, cadastre: 0.1, embassies: 0.05,
    roads: 0.25, canals: 0.25, colonies: 0.1, granaries: 0.2 };
  if (typeof STATE_TECHS !== 'undefined') for (const T of STATE_TECHS) { if (T.head) HEAD[T.id] = T.head; if (T.load) INST_LOAD[T.id] = T.load; } // institutions may declare their own budget head and upkeep (states-techs.js)
  const FX_TECHS = typeof STATE_TECHS !== 'undefined' ? STATE_TECHS.filter(T => T.fx) : []; // ... and their effects as { fxKey: amount at full level }, added in techFx
  const instCost = id => ({ head: HEAD[id] || null, load: INST_LOAD[id] || 0 });
  const il = (P, k) => P.inst ? (P.inst[k] || 0) : 0;
  function ledger(P, fc) {
    const bud = P.policy.budget, Fd = {}, load = { army: 0, roads: 0, granary: 0, admin: 0, temples: 0 }, eff = {}, G = {};
    if (P.inst) for (const k in P.inst) { const h = HEAD[k]; if (h) load[h] += P.inst[k] * INST_LOAD[k]; }
    load.admin *= 1 - 0.2 * il(P, 'printing'); // cheap paper: clerks cost less
    for (const h in STD) { Fd[h] = fc * bud[h] / STD[h]; const cost = 1 + load[h]; G[h] = Fd[h] / cost; eff[h] = load[h] > 0.01 ? clamp(Fd[h] / (0.6 * cost), 0.3, 1) : 1; }
    return { F: Fd, load, eff, G };
  }
  // how advanced a state is (0 … 1.8): the institutions it runs, its scribes and its roads
  function advance(P) { let s = 0; if (P.inst) for (const k in P.inst) s += P.inst[k]; return clamp(s / 10 + 0.4 * P.bureau + 0.2 * P.roads, 0, 1.8); }
  const INST_IDS = typeof STATE_TECHS !== 'undefined' ? STATE_TECHS.map(T => T.id) : [];
  const BASE_PRE = typeof STATE_TECHS !== 'undefined' ? Object.fromEntries(STATE_TECHS.map(T => [T.id, (T.implement || T.pre).filter(p => !INST_IDS.includes(p) && p !== 'states')])) : {};
  const INST_PRE = typeof STATE_TECHS !== 'undefined' ? Object.fromEntries(STATE_TECHS.map(T => [T.id, (T.implement || T.pre).filter(p => INST_IDS.includes(p))])) : {};
  const INST_STRONG = typeof STATE_TECHS !== 'undefined' ? Object.fromEntries(STATE_TECHS.map(T => [T.id, T.strong || []])) : {}; // institutions that must run strongly first
  // Institutions are adopted polity by polity, not handed to a whole people. A state can pursue one its rulers' culture knows
  // or that a trade partner or neighbour already runs; building it takes decades of administrative effort and costs upkeep.
  // Running it long enough teaches the ruling people (it enters their culture). Abandoned ones decay.
  const NOMAD_INSTITUTIONS = ['compbow', 'cavalry', 'stirrups', 'iron', 'chariots'];
  const FUTURE_INSTITUTIONS = new Set(typeof STATE_TECHS === 'undefined' ? [] : STATE_TECHS.filter(t => t.tier === 13).map(t => t.id));
  const FUTURE_PREREQS = [...new Set([...FUTURE_INSTITUTIONS].flatMap(id => INST_STRONG[id]))];
  const FUTURE_STRONG_YEARS = 20;
  const informationIds = typeof FUTURE_TECHS === 'undefined' ? [] : FUTURE_TECHS.map(t => t.id);
  const informationSet = new Set(informationIds);
  const industrialIds = typeof STATE_TECHS === 'undefined' ? [] : STATE_TECHS.filter(t => t.tier >= 11).map(t => t.id);
  const industrialSet = new Set(industrialIds);
  const otherInstIds = INST_IDS.filter(id => !industrialSet.has(id));
  const factoryIds = typeof STATE_TECHS === 'undefined' ? [] : STATE_TECHS.filter(t => t.tier >= 9 && t.tier < 11).map(t => t.id);
  const preFactoryIds = otherInstIds.filter(id => !factoryIds.includes(id));
  const effectiveInst = (P, id) => il(P, id) * (P.led?.eff?.[HEAD[id]] ?? 1);
  const projectCost = 0.04; // treasury is measured in years of state revenue
  const discoveryYears = id => FUTURE_INSTITUTIONS.has(id) ? 25 : 12;
  const buildYears = id => informationSet.has(id) ? (FUTURE_INSTITUTIONS.has(id) ? 40 : 22) : industrialSet.has(id) ? 38 : 120;
  const institutionEffort = P => clamp(P.led ? P.led.G.admin : P.fc * P.policy.budget.admin / 0.2, 0.15, 1.6) * (P.ruler ? 0.7 + 0.6 * P.ruler.able : 1) * (1 + 0.4 * il(P, 'printing'));
  const canResearch = (P, R) => P.kind !== 'nomad' && R?.techs.has('industry') && R.techs.has('schooling');
  function researchSource(P, id, R) {
    if (R?.techs.has(id)) return 'local';
    const threshold = 0.6 - 0.2 * il(P, 'printing');
    const sources = [...(P.trade || []).map(t => t.id), ...(P.front?.keys() || [])];
    return sources.some(pid => { const Q = by(pid); return Q && effectiveInst(Q, id) >= threshold; }) ? 'import' : null;
  }
  function needsFoundations(R, id) {
    const goal = (S.TECH[id].knowledge || 0) * S.KNOW_IND;
    return (R.know || 0) < goal && S.TECH_PRE[id].every(k => R.techs.has(k));
  }
  const researchKnowledgeRate = P => 6 * Math.max(0.4, institutionEffort(P));
  function fundResearch(P, R, id, dtY, effort) {
    const threshold = (S.TECH[id].knowledge || 0) * S.KNOW_IND;
    const knowledge = R.know || 0;
    if (knowledge < threshold) {
      // Finance the foundational surveys and experiments first. Other projects can use the resulting records.
      const rate = researchKnowledgeRate(P);
      const years = Math.max(0, Math.min(dtY, P.treasury / projectCost, (threshold - knowledge) / rate));
      R.know = knowledge + years * rate;
      P.treasury -= years * projectCost;
      dtY -= years;
      if (R.know + 1e-9 < threshold) return 0;
      R.know = threshold;
    }
    if (S.TECH[id].req(R)) return 0;
    const work = P.researchWork ??= {};
    const years = discoveryYears(id), speed = Math.max(0.4, effort);
    const funded = Math.max(0, Math.min(dtY, P.treasury / projectCost, (1 - (work[id] || 0)) * years / speed));
    P.treasury -= funded * projectCost;
    work[id] = (work[id] || 0) + funded * speed / years;
    if (work[id] < 1 - 1e-9) return 0;
    R.techs.lv[id] = 0.55; (R.techT ??= {})[id] = S.t; R.kDirty = true;
    delete work[id];
    chron(P, T('{p} completes research into {x}.', { p: the(P), x: S.TECH[id].n }), { icon: S.TECH[id].ic, key: P.id === E.playerId });
    return dtY - funded;
  }
  function implementationNeeds(P, id, R = demeMap.get(P.deme)) {
    if (P.kind === 'nomad') return NOMAD_INSTITUTIONS.includes(id) ? [] : ['settled'];
    const level = p => informationSet.has(id) ? effectiveInst(P, p) : il(P, p);
    return INST_PRE[id].filter(p => level(p) < 0.5)
      .concat(INST_STRONG[id].filter(p => level(p) < 0.8 && !(level(p) < 0.5 && INST_PRE[id].includes(p))).map(p => 'strong:' + p)) // 'strong:x': x must run at level 0.8 or more
      .concat(FUTURE_INSTITUTIONS.has(id) ? INST_STRONG[id].filter(p => level(p) >= 0.8 && (P.strongSince?.[p] == null || P.strongSince[p] - S.t < FUTURE_STRONG_YEARS)).map(p => 'duration:' + p) : [])
      .concat(BASE_PRE[id].filter(p => !R || !R.techs.has(p)));
  }
  function institutions(dtY, ids) {
    for (const P of alive()) {
      if (!P.inst) P.inst = {};
      if (!P.pursue) P.pursue = {};
      const R = demeMap.get(P.deme);
      const contacts = new Set(P.trade.map(t => t.id)); if (P.front) for (const o of P.front.keys()) contacts.add(o);
      const effort = institutionEffort(P);
      const copyAt = 0.6 - 0.2 * il(P, 'printing'); // print spreads the neighbours' methods sooner
      for (const id of ids) {
        const lv = P.inst[id] || 0, want = P.pursue[id] !== false;
        const modern = informationSet.has(id);
        let known = modern ? researchSource(P, id, R) : (R && R.techs.has(id)) || [...contacts].some(o => { const Q = by(o); return Q && il(Q, id) >= copyAt; });
        const focus = modern && want && P.policy.research === id && canResearch(P, R);
        let buildTime = dtY;
        const focusTime = focus ? Math.min(dtY, Math.max(0, (P.researchSince ?? (S.t + dtY)) - S.t)) : 0;
        if (focus && !known && (needsFoundations(R, id) || !S.TECH[id].req(R))) {
          buildTime = fundResearch(P, R, id, focusTime, effort);
          known = R.techs.has(id);
        }
        const preOk = want && known && !implementationNeeds(P, id, R).length; // writing, iron, horses… from the rulers' culture
        const starved = HEAD[id] && P.led && P.led.eff[HEAD[id]] < 0.5 && lv > 0.3; // the head that pays for it is too poor: garrisons desert, canals silt up
        if (focus && preOk && !starved) {
          const extra = Math.max(0, Math.min(focusTime, buildTime, P.treasury / projectCost, (1 - lv) * buildYears(id) / effort - buildTime));
          P.treasury -= extra * projectCost;
          buildTime += extra;
        }
        if (starved) P.inst[id] = Math.max(0.3, lv - dtY / 400);
        else if (preOk) { P.inst[id] = Math.min(1, lv + buildTime / buildYears(id) * effort); if (lv < 0.5 && P.inst[id] >= 0.5) xevent('institution', { P, id }); }
        else if (lv > 0) { P.inst[id] = Math.max(0, lv - dtY / (want ? 600 : 250)); if (!P.inst[id]) delete P.inst[id]; }
        if (known && P.researchWork?.[id] !== undefined) delete P.researchWork[id];
        if (focus && P.inst[id] >= 1) delete P.policy.research;
        // the ruling people learn what their state has long run
        if (R && (P.inst[id] || 0) >= 0.8 && R.techs.level(id) < 0.5 && rnd() < dtY / 200) { R.techs.lv[id] = 0.55; (R.techT = R.techT || {})[id] = S.t; R.kDirty = true; }
      }
      if (ids === industrialIds) for (const id of FUTURE_PREREQS) {
        if (effectiveInst(P, id) >= 0.8) {
          P.strongSince ??= {};
          P.strongSince[id] ??= S.t;
        } else if (P.strongSince) delete P.strongSince[id];
      }
    }
  }
  // phase 2 skills (js/states-techs.js) as modifiers for a polity; neutral when its rulers lack them
  function techFx(P) {
    const ef = P.led ? P.led.eff : null; // institutions on an underfunded budget head work at reduced effect
    const l = k => (P.inst ? (P.inst[k] || 0) : lvR(P, k)) * (ef && HEAD[k] ? ef[HEAD[k]] : 1), nomad = P.kind === 'nomad';
    const mount = 0.3 * l('cavalry') + 0.25 * l('stirrups');
    const o = {
      leg: 1 + 0.25 * l('census') + 0.1 * l('canals') + 0.2 * l('cadastre'), rough: 0.15 * l('cadastre'),
      granGain: 1 + 0.6 * l('granaries'), granCap: 7 + 2 * l('granaries'),
      grain: 1 + 0.1 * l('iron'), dry: 1 + 0.25 * l('canals'),
      legit: 0.06 * l('lawcode') + 0.04 * l('salvation'), coh: 0.04 * l('lawcode') + 0.05 * l('salvation'),
      succ: 1 - 0.2 * l('lawcode'),
      str: 0.25 * l('chariots') + 0.3 * l('iron') + 0.2 * l('standing') + 0.6 * l('gunpowder') + mount * (nomad ? 1.6 : 1) + (nomad ? 0.3 * l('compbow') : 0.1 * l('compbow')),
      army: (1 + 0.2 * l('iron') + 0.3 * l('standing') + 0.4 * l('conscription')), standing: l('standing'),
      trade: (1 + 0.6 * l('coinage')) * (1 + 0.3 * l('companies')), comp: 1 + 0.08 * l('coinage') + 0.15 * l('taxfarm'),
      burden: 1 + 0.3 * l('taxfarm') + 0.1 * l('canals'), elite: (1 + 0.3 * l('taxfarm')) * (1 - 0.3 * l('bureaucracy')),
      roads: 1 + 0.5 * l('roads'), reach: 2 * l('roads') + 1 * l('governors') + 1 * l('viceroys'),
      expand: 1 + 0.4 * l('colonies'), expCost: (1 - 0.25 * l('colonies')) * (1 - 0.35 * l('companies')), colonise: 0.3 + l('colonies') + 0.5 * l('harbours') + 1.5 * l('oceanships') + l('companies'),
      detached: (1 - 0.3 * l('harbours')) * (1 - 0.6 * l('viceroys')), dip: 1 - 0.3 * l('embassies'), pactYrs: 1 + 0.5 * l('embassies'),
      tribute: 1 + 0.5 * l('tributary'), halo: 2 * l('tributary'), bank: l('banking'),
      wall: 2 * l('frontier'), bureauCap: 0.25 * l('bureaucracy'), bureauG: 1 + 0.5 * l('bureaucracy'),
      regional: (1 - 0.4 * l('governors')) * (1 - 0.2 * l('viceroys')), ethnic: 1 - 0.3 * l('salvation'), religious: 1 - 0.4 * l('salvation'), guns: l('gunpowder'), salv: l('salvation'),
    };
    for (const T of FX_TECHS) { const v = l(T.id); if (v) for (const k in T.fx) o[k] = (o[k] || 0) + T.fx[k] * v; } // generic: an institution's declared fx, scaled by its level
    return o;
  }
  function techMult(P) { return (P.fx ? P.fx.str : 0) + 1 + 0.4 * lvR(P, 'metallurgy') + 0.45 * lvR(P, 'horses') + 0.3 * lvR(P, 'fortification') + 0.25 * lvR(P, 'empire') + 1.5 * lvR(P, 'industry') + 0.2 * lvR(P, 'projectile'); }
  function strength(P) { return P._st !== undefined && P._stT === E.stT ? P._st : (P._stT = E.stT, P._st = strengthRaw(P)); }
  function strengthRaw(P) { const s = strengthCore(P); return X.h.strength.length ? Math.max(0, xfold('strength', s, P)) : s; }
  function strengthCore(P) { return Math.pow(Math.max(1, P.army), 0.75) * (P.milMat || 1) * techMult(P) * (0.35 + 1.1 * P.asab) * (0.55 + 0.45 * P.legit) * (P.ruler ? 0.85 + 0.3 * P.ruler.able : 1) * (P.kind === 'nomad' ? 1.6 : 1); } // logistics cap numbers; solidarity wins battles (Ibn Khaldun)
  const pLin = [], pNom = [], pDem = [];
  // how foreign one people is to another (0 … 1), for Turchin's metaethnic frontiers. Another lineage is wholly foreign; within
  // a lineage a distinct people with its own speech counts a little, another faith more, and long separation (genetic
  // divergence from Sim.getD, ×100 = kyr) up to the rest. So a world of one lineage still has frontiers between its peoples.
  const cdMemo = new Map(); let cdGen = -1;
  function cultDist(a, b) {
    if (a === b || !a || !b) return 0;
    if (dLin[a] !== dLin[b]) return 1;
    if (cdGen !== E.stT) { cdMemo.clear(); cdGen = E.stT; }
    const k = a < b ? a * 1048576 + b : b * 1048576 + a; let v = cdMemo.get(k);
    if (v === undefined) { const g = S.getD ? S.getD(a, b) : 0; v = Math.min(1, 0.3 + (dBel[a] !== dBel[b] ? 0.4 : 0) + 0.3 * clamp(g / 0.3, 0, 1)); cdMemo.set(k, v); }
    return v;
  }
  // subjects policy per people: P.subPol { demeId: policy } (set by the identity module) overrides the realm-wide policy for that people
  const SUBF = { ten: { coerce: 1.4, autonomy: 0.7, assimilate: 1 }, int: { assimilate: 1.8, autonomy: 0.5, coerce: 0.8 }, asm: { assimilate: 1.7, autonomy: 0.45, coerce: 0.9 } };
  const subPolOf = (P, d) => (P.subPol && P.subPol[d]) || P.policy.subjects;
  function subMix(P, comp) {
    const m = { assimilate: 0, autonomy: 0, coerce: 0 }; let n = 0;
    if (P.subPol) for (const k in comp) if (+k !== P.deme) { m[subPolOf(P, +k)] += comp[k]; n += comp[k]; }
    if (!n) { m[P.policy.subjects] = 1; return m; }
    for (const k in m) m[k] /= n; return m;
  }
  function econ(P, dtY, updateTreasury = true) {
    const R = demeMap.get(P.deme);
    const pol = (X.h.policyView.length && xfirst('policyView', P)) || P.policy, bud = pol.budget, nomad = P.kind === 'nomad'; // the policy in force (a module may lag a new decree in far provinces)
    const fx = P.fx = techFx(P);
    P.reach = nomad ? 6 + 4 * lvR(P, 'horses') : 3.2 + 8 * P.roads + 3 * lvR(P, 'horses') + 3 * P.bureau + 1.5 * lvR(P, 'empire') + fx.reach;
    const Rr = P.reach;
    let kSum = 0;
    let full = 0, output = 0, produce = 0, area = 0;
    let tot = 0, base = 0, legS = 0, burS = 0, far = 0, det = 0, assimS = 0, subj = 0, coast = 0, grainPop = 0, thin = 0;
    const comp = censusMix.get(P.id) || {}, faith = {}, bio = P.bio; bio.fill(0);
    const rb = P.belOv || (R ? R.belief : null); // belOv: the realm's official tradition when it differs from its people's (faiths module)
    const admin = 0.25 + 0.75 * P.bureau;
    let meta = 0, borderN = 0, metaN = 0;
    P.front = new Map(); P.frontier = [];
    markGen++;
    /* the modern state sees its land: telegraph, railways, schools and a census reach town and countryside alike (Scott's legibility
       made routine), so legibility no longer hangs on open grain country near the capital; colonies and far provinces still less */
    const modLeg = nomad ? 0 : clamp(0.3 * il(P, 'telegraph') + 0.3 * il(P, 'railways') + 0.2 * il(P, 'schooling') + 0.2 * il(P, 'census'), 0, 1) * (0.5 + 0.5 * admin);
    const coerce = pol.subjects === 'coerce' ? 1.3 : 1, sPol = P.subPol; // sPol: per-people subjects policy (identity module), else the realm's
    const prodW = wealthProd(P, fx); let hh = 0; // living standards: what a household produces per head (see wealthProd)
    /* gross product per province: the realm's industrial multiplier applies as far as the province's own people work with industry
       (a colony of an industrial empire produces as its own people do, not as the metropole's factories) */
    const indW = 1 + 3 * (P.mInd || 0) + 0.5 * (fx?.fert || 0) + 1.5 * Math.min(1, fx?.auto || 0), restW = prodW / indW, indLv = new Map();
    const indOfDeme = k => { let l = indLv.get(k); if (l === undefined) { const D = demeMap.get(k); l = D ? D.techs.level('industry') : 0; indLv.set(k, l); } return l; };
    /* the modern product: what a province makes beyond what the same people would on a pre-industrial realm's productivity (crowding and
       demography alone), i.e. industry, technique and new energy. It is all surplus, so taxable without a subsistence floor; zero before industry. */
    const preW = restW / ((P.ecA || 1) * (1 + 0.5 * Math.min(1, fx?.fusion || 0)));
    let modern = 0, modFull = 0, preOut = 0;
    for (const c of P.cl) {
      const v = pop[c]; tot += v; thin += 1 - Math.min(1, v / 30000); // thin: how far a province falls short of a settled one (~30,000 people)
      { const Dk = demeMap.get(dom[c]); if (Dk && Dk.K) kSum += Dk.K[c] + (v - domV[c]); }
      const rf = reachF(dist[c], Rr);
      if (dist[c] === Infinity) det += v; else if (rf < 0.25) far += v;
      const gp = Math.min(1, grain[c] * 1.5 + 0.4 * hort[c]);
      const lt = nomad ? 0.1 * rf : Math.max(Math.min(1, (terr[c] + fx.rough * (1 - terr[c])) * (0.15 + 0.85 * rf) * admin * (0.35 + 0.65 * gp) * fx.leg), modLeg * (0.7 + 0.3 * terr[c]) * (0.6 + 0.4 * rf));
      leg[c] += (lt - leg[c]) * Math.min(1, dtY / (lt > leg[c] ? 45 : 20));
      const bic = W.biome[c], y = (grain[c] * (bic === 9 || bic === 10 ? fx.dry : 1) * fx.grain + 0.3 * hort[c] + 0.35 * herd[c] + 0.06);
      area += W.area[c];
      produce += v * y;
      const gW = restW * (1 + (indW - 1) * indOfDeme(dom[c]));
      output += v * y * gW; // gross product: the same work valued with its productivity (industry, technique, crowding)
      if (gW > preW) { const mv = v * y * (gW - preW); modFull += mv; modern += mv * leg[c]; } // the state taxes the modern product it can see
      preOut += v * y * preW;
      base += v * Math.max(0, y - 0.3) * leg[c]; // only the surplus above subsistence can be taken
      full += v * Math.max(0, y - 0.3);
      hh += v * Math.max(0, y * prodW - 0.3);
      legS += v * leg[c];
      const bu = pol.tax * leg[c] * (dom[c] !== P.deme ? (sPol && sPol[dom[c]] ? (sPol[dom[c]] === 'coerce' ? 1.3 : 1) : coerce) : 1) * fx.burden; burden[c] = bu; burS += v * bu;
      const subjectPop = Math.max(0, v - (R?.dens[c] || 0));
      assimS += subjectPop * assim[c]; subj += subjectPop;
      const fb = BKEYS[faithC[c]] || 'none'; faith[fb] = (faith[fb] || 0) + v;
      bio[W.biome[c]] += v;
      if (W.coast[c]) coast += v;
      if (grain[c] >= 0.12 && !pastoralCore(c)) grainPop += v;
      // borders: neighbouring polities, frontier land and metaethnic edges
      for (let m = 0; m < 8; m++) {
        const j = W.nb[c * 8 + m]; if (j < 0) break;
        const o = own[j]; if (o === P.id) continue;
        borderN++;
        if (o) { P.front.set(o, (P.front.get(o) || 0) + 1); metaN++; meta += pNom[o] !== nomad || pLin[o] !== P.lineage ? 1 : cultDist(P.deme, pDem[o]); }
        else {
          if (mark[j] !== markGen) { mark[j] = markGen; P.frontier.push(j); }
          const dj = dom[j];
          if (dj && pop[j] > 50) { metaN++; meta += (!nomad && herd[j] > grain[j] + 0.2) ? 1 : 0.3 + 0.7 * cultDist(P.deme, dj); } // the edge of the governed world is itself a frontier (Turchin), the more so facing a foreign people
        }
      }
    }
    /* P.output is gross product, PPP-like: every realm's goods at the same prices, so it ranks economies as Maddison's figures do
       (1950: the US about three times the Soviet Union and five or six times China or India), not by farming headcount.
       P.produce is the harvest and trade income alone, which emissions and space programmes scale with their own industry terms. */
    /* soldiers are men of working age taken from the fields and factories (about two workers for every soldier counted against the whole
       population), so a large standing army costs output and living standards; a nomad host is its herders and costs nothing extra */
    const drafted = nomad ? 0 : Math.min(0.5, 2 * P.army / Math.max(1, tot)), lab = 1 - drafted;
    P.drafted = drafted;
    P.area = area; P.output = output * lab + P.tradeInc; P.produce = produce + P.tradeInc; // per year, before taxes
    P.milWage = preOut > 0 ? Math.max(1, output / preOut) : 1; // what a man earns at home against a pre-industrial realm's worker: a soldier's pay
    P.pop = tot; P.cells = P.cl.length; P.comp = comp; P.faith = faith;
    P.demo = realmDemo(comp);
    P.peak = Math.max(P.peak, tot); P.peakCells = Math.max(P.peakCells, P.cells);
    P.legMean = tot ? legS / tot : 0; P.burdenMean = tot ? burS / tot : 0;
    P.coastShare = tot ? coast / tot : 0; P.grainShare = tot ? grainPop / tot : 0;
    const share = k => tot ? (comp[k] || 0) / tot : 0;
    const rulerShare = share(P.deme), assimMean = subj ? assimS / subj : 1;
    P.rulerShare = rulerShare; P.assimMean = assimMean;
    /* Statecraft: what a state spends on acts of state (wars and peace, treaties, reforms, ventures, space programmes). It comes from
       the people the state governs, not from the whole of its ruling people wherever they live: each people under its rule adds its
       tradition-point income per head (sim.js accrue, d.cpRate) for every member inside the realm, its ruling people in full and other
       subjects by how far they have been assimilated (half when not at all). A people split between states gives each state its own
       part; an empire of many peoples draws on all of them. A people that lives within one state yields as much statecraft as it
       earns tradition points, so prices set against the old shared pool hold for it. Banked like the treasury; a state the player
       does not lead banks at most STATECRAFT_YRS years of income (or its opening endowment), so a long-lived state taken over late
       does not arrive with millennia saved. */
    { let r = 0; for (const k in comp) { const D = demeMap.get(+k), v = comp[k]; if (!D || !(D.total > 0) || !(v > 0)) continue; r += v * Math.max(0, D.cpRate || 0) / D.total * (+k === P.deme ? 1 : 0.5 + 0.5 * assimMean); }
      P.statecraftRate = r; // per 1,000 years
      if (updateTreasury) {
        P.statecraft = (P.statecraft || 0) + r * dtY / 1000;
        if (P.id !== E.playerId) P.statecraft = Math.min(P.statecraft, Math.max(P.scSeed || 0, r * STATECRAFT_YRS / 1000));
      } }
    const mix = P.subMix = subMix(P, comp); // shares of the subjects under each subjects policy
    // revenue
    // secular cycle (Turchin & Nefedov 2009): good times breed more elite aspirants than posts; they skim revenue and split into factions
    // secular cycles (Turchin & Nefedov 2009): when commoners crowd the land, labour is cheap and rents high, so elites multiply;
    // when population falls (famine, plague, war) or the realm is in crisis, elite incomes collapse and their numbers thin out
    const prs = tot / Math.max(1, kSum); P.prs = prs;
    const tabE = R && typeof Taboos !== 'undefined' ? Taboos.eliteMul(R) : 1; /*taboos:elite*/ // weak clans (cousin-marriage taboo): fewer kin-based factions
    P.elite = clamp(P.elite + dtY * fx.elite * (P.era ? 0.7 : 1) * (0.0065 * tabE * clamp(0.5 + P.fc / 2, 0.5, 1.5) * clamp((prs - 0.7) / 0.3, 0, 1) * (1 - P.elite) - 0.0015 * P.elite - (prs < 0.6 ? 0.01 * P.elite : 0) - (P.shock > 0.2 ? 0.006 * P.elite : 0)), 0, 1);
    // custom: people accept roughly what they and their parents paid; the customary rate drifts up behind actual taxes (and down more slowly)
    if (P.custom == null) P.custom = pol.tax;
    P.custom += (pol.tax - P.custom) * Math.min(1, dtY / (pol.tax > P.custom ? 150 : 400));
    const overTax = Math.max(0, pol.tax - (P.custom + 0.03 + 0.06 * P.bureau)); // evasion: hidden harvests, false registers, runaway households
    // state control: garrisons back the tax-collector (a little), elites and evasion hollow the take out
    const garr = clamp(armyEq(P) / Math.max(1, tot * 0.011), 0, 1.5);
    const CP = P.ctlParts = { money: fx.comp, elites: 1 - 0.35 * P.elite, evasion: 1 - 1.3 * overTax, legitimacy: 0.55 + 0.45 * P.legit,
      subjects: 0.85 * mix.autonomy + 1.12 * mix.coerce + mix.assimilate, garrisons: nomad ? 1 : 0.94 + 0.06 * garr };
    let compliance = 1; for (const k in CP) compliance *= CP[k];
    P.taxBase = base;
    P.control = full > 0 ? clamp(base * Math.min(1, compliance) / full, 0, 1) : 0; // share of the taxable surplus the state both sees and collects
    const herdTax = nomad ? tot * 0.004 : 0;
    const Ov = P.overlord ? by(P.overlord) : null;
    const vassalOut = P.overlord ? (X.h.tribShare.length ? xfold('tribShare', 0.1, P, Ov) : 0.1) * (Ov && Ov.fx ? Ov.fx.tribute : 1) : 0; // tribShare: graded subjects pay by grade (alliances)
    const autoF = Math.min(1, fx.auto || 0), work = P.demo ? 1 - (1 - P.demo.work) * (1 - 0.7 * autoF) : 1; // automation stands in for missing hands
    const landTax = base * pol.tax * compliance * work; // an ageing people has fewer working hands to tax
    /* industry tax: excises, customs, income and company taxes on the modern product, at the same rate, legibility and compliance as the land.
       Industrial states collect several times what their harvests yield (1950: the US about ten times India), though P.fc still caps their
       budgets per head at ×3. Only its army share is taken from living standards (guns, below). */
    const indTax = modern * pol.tax * compliance * work * IND_TAX;
    P.indBase = modFull * IND_TAX;
    // Household stores and capital accumulate from the after-tax surplus. Annual saving
    // of 12% and depreciation of 4% imply three years of retained surplus at equilibrium.
    /* guns or butter: the industry tax spent at home (schools, roads, pensions) stays in living standards, but its army share (soldiers'
       kit, arms, bases) does not; nor does the work of the men under arms */
    const guns = indTax * clamp(bud.army, 0, 1);
    const targetWealth = 3 * Math.max(0, hh * lab - landTax - guns + P.tradeInc - P.raidLoss) / Math.max(1, tot);
    P.wealthPC = P.wealthPC == null || (!P.m && !P.parent) ? targetWealth : targetWealth + (P.wealthPC - targetWealth) * Math.exp(-0.04 * dtY);
    // what people have come to expect: a slow memory of wealth (about a lifetime); living standards above it build legitimacy, below it unrest
    P.wealthRef = P.wealthRef == null ? P.wealthPC : P.wealthRef + (P.wealthPC - P.wealthRef) * Math.min(1, dtY / 60);
    P.wealthTrend = (P.wealthPC - P.wealthRef) / Math.max(0.3, P.wealthRef);
    const gross = landTax + indTax + herdTax + P.tradeInc + P.tribIn + P.raidIn;
    P.upkeep = 0; // institutions no longer take a flat share of revenue: they load the budget head they belong to (ledger)
    P.revenue = Math.max(0, gross * (1 - vassalOut) - P.tribOut - P.raidLoss - P.wallCost);
    P.tribute = gross * vassalOut;
    P.fc = tot ? clamp(P.revenue / tot / 0.032, 0, 3) : 0;
    const fc = P.fc;
    const led = P.led = ledger(P, fc), G = led.G;
    P.adv = advance(P);
    P.income = { land: landTax, industry: indTax, herds: herdTax, trade: P.tradeInc, tribute: P.tribIn, raids: P.raidIn, vassal: -P.tribute, paid: -P.tribOut, raided: -P.raidLoss, walls: -P.wallCost };
    // the treasury, in years of revenue: thrift in peace and whatever the budget heads cannot use; wars spend it
    const nWars = E.wars.reduce((n, w) => n + (warHas(w, P.id) ? 1 : 0), 0);
    let spare = 0; if (!nomad) for (const h in STD) spare += Math.max(0, G[h] - 2) * STD[h] * 0.5;
    if (P.treasury == null) P.treasury = 0.3;
    if (updateTreasury) P.treasury = clamp(P.treasury + dtY * ((nWars ? 0 : 0.012) + spare - nWars * 0.15 * (1 - 0.5 * fx.bank)), 0, 3 + 3 * fx.bank);
    const chest = nWars ? (P.treasury > 0.05 ? 1 + 0.15 * Math.min(1, P.treasury) : 0.9) : 1; // a war chest hires and feeds; an empty one sends levies home
    // stocks
    /* what the army head buys. A soldier costs what he could earn at home (P.milWage) and, in an industrial army, his rifle, trucks, guns
       and aircraft on top (MIL_EQ): so a rich industrial state fields fewer men than its budget would raise in peasants, each far better
       equipped. The army head's money is counted before the ×3 cap on fiscal strength (gRaw); what it cannot spend on men within the
       ordinary establishment buys matériel (P.milMat, a strength multiplier with the same diminishing returns as men). Only industrial
       states: a pre-industrial realm keeps the old rule (one unit of money, one soldier, the establishment capped at ×2.5). */
    const modArmy = !nomad && ((P.mInd || 0) > 0 || P.milWage > 1);
    const gRaw = fc > 0 ? G.army * (P.revenue / Math.max(1, tot) / 0.032) / fc : G.army;
    const pay = modArmy ? P.milWage * (1 + MIL_EQ * (P.mInd || 0)) : 1;
    const men = modArmy ? clamp(Math.min(G.army, gRaw / pay), 0.1, 2.5) : clamp(G.army, 0.1, 2.5);
    P.milPay = pay; P.milScale = modArmy && men > 0 ? Math.max(1, G.army / men) : 1; // how many of the old establishment's soldiers each one stands for
    P.milMat = modArmy ? Math.pow(Math.max(1, gRaw / men / P.milWage), MIL_MAT) : 1;
    const armyT = nomad ? tot * 0.06 * (0.5 + P.asab) * clamp(0.6 + (P.raidIn + P.tribIn) / Math.max(1, tot * 0.01), 0.6, 1.6)
      : tot * 0.011 * fx.army * men * (pol.frontier === 'forward' ? 1.2 : pol.frontier === 'tribute' ? 0.9 : 1) * ((0.45 + 0.8 * P.asab) * (1 - 0.6 * fx.standing) + 0.6 * fx.standing); // standing armies need less elite solidarity
    P.army += (armyT * chest * (P.era ? 1.2 : 1) * (P.demo ? P.demo.army + Math.max(0, 1 - P.demo.army) * 0.5 * Math.min(1, fx.auto || 0) : 1) - P.army) * Math.min(1, dtY / 15); // young men fill the ranks; an ageing people raises fewer
    const wr = R ? R.techs.level('writing') : 0, statesLv = R ? R.techs.level('states') : 0;
    if (!nomad) {
      const upk = 1 + P.cells / 300;
      P.roads = clamp(P.roads + dtY * (0.004 * Math.min(2, G.roads) * (1 + 0.4 * lvR(P, 'empire')) * fx.roads * (1 - P.roads) - 0.003 * upk * P.roads), 0, 1);
      P.bureau = clamp(P.bureau + dtY * (0.005 * Math.min(2, G.admin) * (0.4 + 0.6 * wr) * fx.bureauG * (P.ruler ? 0.7 + 0.6 * P.ruler.able : 1) * (1 - P.bureau) - 0.003 * upk * P.bureau - (statesLv < 0.5 ? 0.003 * P.bureau : 0)), 0, Math.min(1, 0.25 + 0.75 * wr + fx.bureauCap));
      const cer = R && S.hasCereal(R) ? 1 : 0.35;
      P.granary = clamp(P.granary + dtY * (0.06 * G.granary * cer * fx.granGain - 0.05 * P.granary), 0, fx.granCap);
    } else { P.roads *= 1 - 0.01 * dtY; P.bureau = clamp(P.bureau + dtY * (0.001 * wr - 0.003 * P.bureau), 0, 0.3); P.granary = clamp(P.granary * (1 - 0.05 * dtY) + 0.01 * dtY, 0, 1); }
    // legitimacy
    const age = P.dynasty.from - S.t;
    const dynF = age < 25 ? -0.06 : age < 180 ? 0.05 : Math.max(-0.12, 0.05 - (age - 180) / 800);
    const tempF = clamp(G.temples, 0, 2);
    const foreignF = (1 - (rulerShare + (1 - rulerShare) * assimMean * 0.8)) * (1.3 * mix.coerce + 0.6 * mix.autonomy + mix.assimilate);
    const raidHurt = P.raidLoss / Math.max(1, P.revenue + P.raidLoss);
    const shareF = tot ? (faith[rb || 'none'] || 0) / tot : 1;
    const L = P.legParts = {
      ruler: P.ruler ? 0.14 * (P.ruler.able - 0.5) : 0,
      base: 0.42,
      temples: 0.12 * tempF,
      faith: (pol.religion === 'cult' ? 0.18 * shareF - 0.12 * (1 - shareF) : pol.religion === 'syncretic' ? 0.08 * shareF : 0.02) + (rb === 'skygods' ? 0.08 * shareF : 0) + 0.06 * (R ? R.techs.level('religion') : 0),
      extraction: -0.25 * pol.tax - 2.2 * overTax,
      foreign: -0.3 * foreignF * fx.ethnic,
      dynasty: civic(P) ? 0 : dynF,
      glory: 0.12 * P.glory,
      granaries: 0.04 * Math.min(P.granary, 3) / 3,
      prosperity: 0.06 * Math.min(1, P.tradeInc / Math.max(1, P.revenue) * 4),
      living: clamp(0.12 * (P.wealthTrend || 0), -0.1, 0.06), // rising living standards (after a plague, with industry) or falling ones (crowding, war, lost trade)
      raids: -0.3 * raidHurt,
      darkAge: statesLv < 0.5 && !nomad ? -0.1 : 0,
      factions: -0.25 * P.elite,
      laws: fx.legit,
      kinship: R && typeof Taboos !== 'undefined' ? Taboos.stateLegit(R) : 0, /*taboos:legit*/
      treasury: nomad ? 0 : nWars && P.treasury <= 0.05 ? -0.04 : 0.02 * Math.min(1, P.treasury / 2),
      era: P.era ? 0.05 : 0,
    };
    if (nomad) { const inflow = (P.raidIn + P.tribIn) / Math.max(1, tot * 0.01); const host = P.host ? by(P.host) : null; L.base = 0.12; L.temples = 0.04 * tempF; L.faith *= 0.3; L.extraction = 0; L.foreign *= 0.5; L.prosperity = 0.6 * clamp(inflow, 0, 1); L.host = P.host && (!host || host.died !== null) ? -0.15 : 0; }
    if (X.h.legit.length) xcall('legit', P, L, dtY); // modules add named terms to the legitimacy target
    let Lt = 0; for (const k in L) Lt += L[k];
    P.legitT = clamp(Lt, 0.02, 1);
    P.legit = clamp(P.legit + (P.legitT - P.legit) * Math.min(1, dtY / 35), 0.01, 1);
    // asabiyya: grows on metaethnic frontiers, decays in safe interiors and with size (Turchin 2003)
    const F = clamp(meta / (2 * Math.sqrt(P.cells) + 2), 0, 1.5);
    P.metaF = F; P.metaN = metaN; P.metaShare = metaN ? meta / metaN : 0; // how foreign, on average, the peopled land and states along the border are
    // every term is proportional to asabiyya itself, so a realm at its floor can recover on a real frontier (the dynastic
    // term used to be a fixed loss that pinned old realms at the floor whatever their frontier)
    const eraF = P.era ? 0.4 : 1, a0 = P.asab;
    const AP = P.asabParts = { // per year; shown per century as drivers
      frontier: 0.011 * F * a0 * (1 - a0),                                   // forged facing foreign peoples (Turchin's metaethnic frontier)
      peace: -0.0026 * a0 * eraF,                                            // solidarity fades in peace and comfort
      size: -0.0026 * a0 * (P.cells / 150) * eraF,                           // a large, safe interior
      dynasty: nomad || civic(P) ? 0 : -0.0025 * a0 * clamp((age - 120) / 400, 0, 2) * eraF,
    };
    if (P.rally) { AP.rally = P.rally.v * Math.max(0, RALLY_TO - a0); if (S.t <= P.rally.until) delete P.rally; } // a proclaimed age of expansion rallies the elite for a generation
    if (X.h.asab.length) xcall('asab', P, AP, dtY); // per year; keep terms proportional to asabiyya (see the note above)
    let da = 0; for (const k in AP) da += AP[k];
    P.asab = clamp(P.asab + dtY * da, 0.03, 0.98);
    // cohesion
    let frac = 0; for (const k in comp) { const s = comp[k] / Math.max(1, tot); const Dk = demeMap.get(+k); frac += s * s * (Dk && Dk.lineage !== P.lineage ? 0.7 : 1); }
    const ethTerm = 1 - (1 - frac) * (1 - 0.6 * assimMean);
    let otherFaith = 0; for (const k in faith) if (k !== (rb || 'none')) otherFaith += faith[k]; otherFaith /= Math.max(1, tot);
    const relTerm = 1 - otherFaith * (pol.religion === 'tolerant' ? 0.3 : pol.religion === 'syncretic' ? 0.6 : 1);
    const farS = tot ? far / tot : 0, detS = tot ? det / tot : 0;
    /* with the telegraph, empty land (tundra, taiga, desert) no longer stretches the state: provinces count by how settled they are
       (the Soviet Union's 3,600 one-degree cells are ~930 settled ones; before, Siberia overextended it until it split around 1960) */
    const over = clamp((P.cells - il(P, 'telegraph') * thin - 2.2 * Rr * Rr) / (2.2 * Rr * Rr), 0, 1);
    const C = P.cohParts = { laws: fx.coh, factions: -0.18 * P.elite, asabiyya: 0.32 * P.asab, peoples: 0.22 * ethTerm, faith: 0.14 * relTerm, infrastructure: 0.16 * (P.roads + P.bureau) / 2, base: 0.2, distance: -0.5 * fx.regional * Math.max(0, farS - 0.25), detached: -0.3 * detS * fx.detached, overextension: -0.25 * over };
    if (typeof Taboos !== 'undefined') C.taboos = Taboos.stateCohesion(R, comp, tot, id => demeMap.get(id)); /*taboos:cohesion*/ // shared taboos bind, divergent ones divide
    if (X.h.cohesion.length) xcall('cohesion', P, C, dtY);
    let Ct = 0; for (const k in C) Ct += C[k];
    P.cohesion = clamp(P.cohesion + (clamp(Ct, 0.02, 1) - P.cohesion) * Math.min(1, dtY / 30), 0.01, 1);
    // fault-line tensions
    let topSub = null, topV = 0;
    for (const k in comp) {
      if (+k === P.deme) continue;
      const Dk = demeMap.get(+k); const s = comp[k] / Math.max(1, tot);
      const v = fx.ethnic * s * (1 - assimMean) * (Dk && Dk.lineage !== P.lineage ? 1.4 : 1) * SUBF.ten[subPolOf(P, +k)] * (P.subMul && P.subMul[k] || 1); // subMul: per-people factor from modules (loyalty, co-opted elites, awakening)
      if (v > topV) { topV = v; topSub = +k; }
    }
    let topFaith = null, tfV = 0; for (const k in faith) if (k !== (rb || 'none') && faith[k] > tfV) { tfV = faith[k]; topFaith = k; }
    P.tension = {
      regional: farS * (1 - 0.5 * P.roads) * 1.3 * fx.regional
        + (P.kind === 'empire' ? 0.55 * (1 - il(P, 'telegraph')) * clamp(P.cells / 300, 0, 1) *
          clamp((P.born - S.t) / 250, 0, 1) * (1 - P.legit) : 0),
      ethnic: topV,
      religious: fx.religious * tfV / Math.max(1, tot) * (pol.religion === 'cult' ? 1.4 : pol.religion === 'tolerant' ? 0.4 : 0.7),
      geographic: detS * 1.6 * fx.detached,
      overextension: over * 0.8,
      succession: P.succCrisis,
    };
    if (X.h.tension.length) xcall('tension', P, P.tension, dtY); // a new key is a new fault line: give secession its cells through the faultCells hook
    P.topSub = topSub; P.topFaith = topFaith;
    let mx = 0, mk = 'regional', sum = 0; for (const k in P.tension) { sum += P.tension[k]; if (P.tension[k] > mx) { mx = P.tension[k]; mk = k; } }
    P.fault = mk;
    P.stress = 0.65 * (1 - P.legit) + 0.6 * (1 - P.cohesion) + 0.55 * mx + 0.15 * (sum - mx) + P.shock + 0.3 * Math.max(0, 0.45 - P.asab) + (P.demo ? P.demo.bulge : 0);
    P.m = Object.assign(P.m || {}, { otherFaith, farS, detS, over, meta: F, rulerShare });
    P.shock *= Math.pow(0.95, dtY); P.succCrisis *= Math.pow(0.96, dtY); P.glory *= Math.pow(0.97, dtY);
  }

  // ---------------- the land under the state ----------------
  // Being governed changes what the land can feed: order, markets, roads and canals intensify farming on legible land;
  // stored grain smooths bad years; captive labour works the core. Over-extraction starves peasants; war scars fields.
  // Beyond the border, hill and forest refuges grow as people escape the state (Scott's Zomia).
  /* What the great acceleration multiplies a province's field gain by at full strength. It levels the land: the river plains led
     the farming world for millennia, but fertiliser does most for poor soils (×2.5 on podzols and laterites, ×1.5 on alluvium),
     bred short-season varieties most where summers are short (the prairies, the black earth, Scandinavia), and pumps most on dry land,
     so by the modern age temperate and once-marginal land carries dense populations too. */
  function modernFarm(c, fert, breed, pumps) {
    const bi = W.biome[c], so = S.soilAt ? S.soilAt(c) : 1, se = S.seasonAt ? S.seasonAt(c) : 1;
    const dry = bi === 9 || bi === 10 ? 1.5 : bi === 7 || bi === 8 || bi === 11 ? 0.4 : 0;
    return (1 + fert * clamp(1.6 - 0.6 * so, 0.5, 1.6)) * (1 + 0.5 * breed * (2 - se)) * (1 + dry * pumps);
  }
  /* a realm's age structure, from the life tables of the peoples it rules (weighted by numbers). A youth bulge (deaths have
     fallen, births not yet: many young adults without land or work) feeds unrest (Goldstone); it also fills the ranks. An old
     population raises fewer soldiers and pays less tax. */
  const BULGE0 = 0.24, OLD0 = 0.15;
  /* Living standards (P.wealthPC: about three years of a household's surplus above subsistence, after tax, with trade and raids).
     Output per head: (1) falls as people press on what the land feeds (diminishing returns, the Malthusian trap): survivors of a plague
     or famine are richer, a crowded realm poorer; (2) industry multiplies it (up to ×4), fertiliser adds; (3) many children per woman
     dilute it, few concentrate it (the demographic dividend). The fertility transition, legitimacy and emissions read it. */
  function wealthProd(P, fx) {
    const crowd = clamp(1.45 - 0.55 * (P.prs != null ? P.prs : 0.8), 0.6, 1.4);
    const ind = 1 + 3 * (P.mInd || 0) + 0.5 * (fx?.fert || 0) + 1.5 * Math.min(1, fx?.auto || 0);
    const energy = 1 + 0.5 * Math.min(1, fx?.fusion || 0);
    const dep = P.demo && isFinite(P.demo.tfr) ? clamp(1.1 - 0.05 * (P.demo.tfr - 2), 0.8, 1.1) : 1;
    return crowd * ind * dep * energy * (P.ecA || 1); // ecA: productivity (technique, organisation, skills), see productivity()
  }
  /* Productivity (P.ecA, 1 = a pre-industrial realm's; it multiplies output per head in wealthProd). Modern growth is not factories
     alone: the most productive realm (the frontier) keeps raising its own productivity by innovation, ~1.5–2% a year where industry,
     schools, legitimacy and an open society come together (the 20th-century frontier grew ~1.9% a year per head, Maddison); others
     close part of the gap each year by borrowing technique, at a rate set by what they can absorb (schools, industry, legitimacy,
     an open regime, peace). Planned one-party economies innovate and absorb less (the Soviet slowdown from the 1970s). Nothing
     grows without industry: before it ecA stays 1, so earlier eras are unchanged. No date enters: an early industrial world would
     grow the same way. */
  const ECO_G = 0.015, ECO_CATCH = 0.035;
  const MIL_DRAG = 2.5, MIL_FREE = 0.3; // productivity growth lost per unit of army budget share above MIL_FREE, see productivity()
  const milDrag = P => { const a = P.policy && P.policy.budget ? P.policy.budget.army : STD.army; return clamp(1 - MIL_DRAG * Math.max(0, a - MIL_FREE), 0.3, 1); };
  const ECO_REG = { liberal: 1, constitutional: 0.9, republic: 0.8, oligarchy: 0.7, junta: 0.55, oneparty: 0.5 };
  function productivity(L, dtY) {
    let F = 1; for (const P of L) if ((P.ecA || 1) > F && P.pop >= 1e6) F = P.ecA || 1; // the frontier: realms of a million or more
    E.ecF = F;
    for (const P of L) {
      const A = P.ecA || 1, ind = P.mInd || 0; if (ind <= 0.01 && A <= 1) continue;
      const reg = ECO_REG[P.mReg || P.government] ?? 0.45, school = il(P, 'schooling'), war = E.wars.some(w => warHas(w, P.id)) ? 0.6 : 1;
      /* the military burden: an army budget above the standard share takes engineers, steel and capital from the civilian economy
         (the Soviet defence sector, ~15–20% of output against ~6% in the US, starved consumer industry and innovation) */
      const mil = milDrag(P);
      const innov = ind * school * reg * (0.6 + 0.4 * P.legit) * mil;
      const absorb = clamp(school * (0.3 + 0.7 * ind) * reg * (0.5 + 0.5 * P.legit) * war * mil, 0, 1);
      const g = ECO_G * innov * (A / F) + ECO_CATCH * absorb * Math.log(Math.max(1, F / A));
      P.ecA = A * Math.exp(g * dtY - 0.05 * P.shock * dtY); // a shock (famine, plague, collapse) sets productivity back
      if (!(P.ecA > 0.2)) P.ecA = 0.2;
    }
  }
  function realmDemo(comp) {
    if (!S.demography) return null;
    let w = 0, y = 0, o = 0, t = 0, st = 0;
    for (const k in comp) {
      const D = demeMap.get(+k), v = comp[k]; if (!D || !(v > 0)) continue;
      const G = S.demography(D); if (!G || !isFinite(G.youth)) continue;
      w += v; y += v * G.youth; o += v * G.old; t += v * G.tfr; st += v * G.stage;
    }
    if (!w) return null;
    const youth = y / w, old = o / w;
    return { youth, old, tfr: t / w, stage: Math.round(st / w), bulge: 3 * Math.max(0, youth - BULGE0),
      work: clamp(1 - 0.6 * Math.max(0, old - OLD0), 0.75, 1), army: clamp((1 + 0.8 * Math.max(0, youth - 0.25)) * (1 - 0.8 * Math.max(0, old - OLD0)), 0.6, 1.3) };
  }
  function land(dtY) {
    kmul.fill(1); kfarm.fill(1); kmed.fill(0); kschool.fill(0); kpub.fill(0); kurb.fill(0); kwealth.fill(0); klong.fill(0); kgen.fill(0); kcea.fill(0); gran.fill(0);
    const li = W.landIdx, decay = Math.pow(0.97, dtY);
    for (let q = 0; q < li.length; q++) { const c = li[q]; if (scar[c] > 0.001) scar[c] *= decay; else scar[c] = 0; }
    /* medicine travels ahead of factories, through the organisations a world actually built (life expectancy in India and Indonesia
       rose ~15 years by 1990 with little industry). Three channels; a state takes the best:
       - world: once three or more states run International institutions (a UN, a WHO, a UNICEF), their members share what medicine
         the members have, in proportion to how fully a state takes part. A world that never built them has no such aid;
       - bloc: the members of a named alliance (NATO, the Soviet bloc; allyIds hook, alliances module) share theirs;
       - patron: an overlord supplies its vassals and clients. */
    // The same channels carry the Green Revolution (fertiliser, high-yield seed, pumped wells: the Rockefeller and Ford foundations,
    // USAID, the FAO), at 0.5 of the givers' level: farms need more than a campaign
    const ownK = (P, k) => Math.min(1, (P.fx || techFx(P))[k] || 0), AIDK = ['med', 'fert', 'breed', 'pumps'];
    let memP = 0, nMem = 0; const memK = { med: 0, fert: 0, breed: 0, pumps: 0 };
    for (const P of alive()) if (il(P, 'intlorder') >= 0.5) { nMem++; memP += P.pop; for (const k of AIDK) memK[k] += P.pop * ownK(P, k); }
    const orgSupply = k => nMem >= 3 && memP > 0 ? memK[k] / memP : 0;
    function aidOf(P, k, rate) {
      let aid = rate * orgSupply(k) * il(P, 'intlorder');
      const ids = X.h.allyIds.length ? xfirst('allyIds', P) : null;
      if (ids && ids.length) { let p = 0, m = 0; for (const id of ids) { const Q = by(id); if (Q && Q.died === null) { p += Q.pop; m += Q.pop * ownK(Q, k); } } if (p > 0) aid = Math.max(aid, 0.85 * rate * m / p); }
      const O = P.overlord ? by(P.overlord) : null; if (O && O.died === null) aid = Math.max(aid, 0.85 * rate * ownK(O, k));
      return aid;
    }
    const medAid = P => aidOf(P, 'med', 0.7);
    for (const P of alive()) {
      if (P.kind === 'nomad') continue;
      const fx = P.fx || techFx(P);
      const gb = clamp(Math.min(P.granary, 4) / 4, 0, 0.85); /* granaries buffer bad years (fewer famine deaths, see gran) but raise no mean yield */
      const lab = 1 + clamp((P.captives || 0) / Math.max(1, P.pop) * 5, 0, 0.2);
      const rd = 1 + 0.25 * P.roads;
      const fert = Math.max(fx.fert || 0, aidOf(P, 'fert', 0.5)), breed = Math.max(fx.breed || 0, aidOf(P, 'breed', 0.5)), pumps = Math.max(fx.pumps || 0, aidOf(P, 'pumps', 0.5)), med = Math.max(Math.min(1, fx.med || 0), medAid(P)), modern = fert + breed + pumps + med > 0;
      const school = il(P, 'schooling'), pubh = il(P, 'publichealth'), urb = P.mInd || 0, demo = school + pubh + urb > 0, wpc = P.wealthPC || 0;
      for (const c of P.cl) {
        if (own[c] !== P.id) continue;
        const bi = W.biome[c];
        kwealth[c] = wpc;
        if (fx.long || fx.gen || fx.cea) { const g = leg[c]; klong[c] = Math.min(1, fx.long || 0) * (0.4 + 0.6 * g); kgen[c] = Math.min(1, fx.gen || 0) * (0.4 + 0.6 * g); kcea[c] = Math.min(1, fx.cea || 0) * g; }
        if (demo) { const g = 0.4 + 0.6 * leg[c]; kschool[c] = school * g; kpub[c] = pubh * g; kurb[c] = urb * g; } // schools, clinics and factories reach even thinly governed provinces in part
        if (modern) { // the great acceleration reaches a province as far as the state governs it
          const g = leg[c];
          kfarm[c] = 1 + (modernFarm(c, fert, breed, pumps) - 1) * g;
          kmed[c] = med * (0.3 + 0.7 * g);
        }
        // Preindustrial works support the cultivated part of a province. A distant claim over
        // grazing or forest land cannot immediately feed as many people as a developed farming core.
        const fields = Math.min(1, (grain[c] + hort[c]) * (0.25 + S.clear[c]));
        const served = modern ? 1 : fields;
        let m = 1 + ((1 + 1.3 * leg[c]) * rd - 1) * served;
        gran[c] = gb * served;
        if (bi === 9 || bi === 10) m *= fx.dry + 0.25 * (fx.dry - 1);
        m *= 1 - 0.7 * Math.max(0, burden[c] - 0.15);
        m *= 1 - scar[c];
        if (prov[c] === 0) m *= lab;
        kmul[c] = m;
      }
      P.drought = false;
    }
    for (const P of alive()) for (const c of P.pressCells || []) if (!own[c] && terr[c] < 0.35 && press[c] > 0.05) kmul[c] = Math.max(kmul[c], 1 + 0.3 * press[c]);
  }

  // ---------------- subjects: flight, assimilation, slaving ----------------
  const blendAcc = new Map();
  // fem: share of women among the people moved (father and mother lines, see Sim.uniBlend); noPop: genes only, no people moved
  function blendInto(R, Y, m, fem, noPop) { if (m <= 0 || !R || !Y || R === Y || !S.sameClade(R,Y)) return; const f0 = fem === undefined ? 0.5 : fem, k = (noPop ? -1 : 1) * (R.id * 4194304 + Y.id + 1); const o = blendAcc.get(k); if (o) { o.m += m; o.mf += m * f0; } else blendAcc.set(k, { R, Y, m, mf: m * f0, noPop: !!noPop }); }
  function flushBlend() {
    for (const { R, Y, m, mf, noPop } of blendAcc.values()) {
      const tot = Math.max(1, R.total) + (noPop ? 0 : m), f = m / tot;
      if (f <= 0) continue;
      if (S.blendDeme) { S.blendDeme(R, Y, f, mf / m); if (!noPop) R.total += m; continue; } // genome, Y/mt, divergence, load and traits (Sim.mixInto)
      if (S.uniBlend) S.uniBlend(R, Y, f, mf / m, Y);
      for (const k in Y.anc) R.anc[k] = (R.anc[k] || 0) * (1 - f) + Y.anc[k] * f;
      for (const k in R.anc) if (!(k in Y.anc)) R.anc[k] *= (1 - f);
      for (const k in Y.alleles) R.alleles[k] = (R.alleles[k] || 0) * (1 - f) + Y.alleles[k] * f;
      for (const k in R.alleles) if (!(k in Y.alleles)) R.alleles[k] *= (1 - f);
      if (!noPop) R.total += m;
    }
    blendAcc.clear();
  }
  const inWin = (d, c) => { const r = (c / GW) | 0; return r >= d.r0 && r <= d.r1; };
  function subjects(P, dtY) {
    let R = demeMap.get(P.deme); if (!R) return;
    if ((P.conquestBy || P.absorbAt) && (P.rulerShare ?? 1) < (P.absorbAt || 0.25) && P.dynasty && P.dynasty.from - S.t > (P.absorbAge || 120)) { // absorbAt/absorbAge: identity module (reverse assimilation)
      let md = P.deme, mv = 0; for (const k in P.comp) if (P.comp[k] > mv) { mv = P.comp[k]; md = +k; }
      const M = demeMap.get(md);
      if (M && M !== R) { chron(P, T('The {d} conquerors of {p} have become {m} in all but name: the subjects absorb their rulers.', { d: zhN(P.dynasty.name), p: the(P), m: M.name }), { icon: '🗣' }); P.deme = md; P.lineage = M.lineage; P.conquestBy = null; R = M; }
    }
    const pol = P.policy, A = Aarr;
    let fled = 0, asm = 0;
    const aRate = 0.0016 * (0.3 + P.bureau + 0.5 * P.roads), iRate = 0.004 * (0.3 + P.bureau + 0.4 * P.roads), asmBy = P.asmBy; // × the people's subjects policy (SUBF)
    const legF = 1.2 - P.legit;
    const rbI = pol.faithPolicy && pol.faithPolicy !== 'established' ? 0 : BIDX[P.belOv || R.belief || 'none'] || 0;
    const tempF = clamp(P.led ? P.led.G.temples : P.fc * pol.budget.temples / 0.2, 0, 2);
    for (const c of P.cl) {
      const v = pop[c]; if (v <= 0) continue;
      // integration of subjects (language, law, elite co-option)
      if (dom[c] !== P.deme) assim[c] = clamp(assim[c] + dtY * iRate * SUBF.int[subPolOf(P, dom[c])] * leg[c] * 2 * (1 - assim[c]), 0, 1);
      else assim[c] = Math.min(1, assim[c] + dtY * 0.01);
      // conversion: a state cult converts subjects, syncretism slowly, tolerance barely; universal faiths spread fastest
      if (rbI && faithC[c] !== rbI) { const cr = (pol.religion === 'cult' ? 0.004 : pol.religion === 'syncretic' ? 0.0025 : 0.0006) * leg[c] * (0.5 + tempF) * (1 + (P.fx ? P.fx.salv : 0)); if (rnd() < cr * dtY) faithC[c] = rbI; }
      // flight from legible, heavily taxed fields into the hills and beyond the border (Scott 2009)
      const bu = burden[c];
      if (bu > 0.05 && P.kind !== 'nomad') {
        const f = clamp(0.003 * dtY * (bu - 0.05) / 0.1 * legF, 0, 0.05);
        let bj = -1, bs = -1;
        for (let m = 0; m < 8; m++) { const j = W.nb[c * 8 + m]; if (j < 0) break; const s = (own[j] !== P.id ? 1 : 0) + (1 - terr[j]) - (own[j] === P.id ? leg[j] : 0) + 0.05 * rnd(); if (s > bs) { bs = s; bj = j; } }
        if (bj >= 0 && bs > 0.6) for (let k = 0; k < slotN[c]; k++) {
          const d = A[slot[c * SLOTS + k]]; if (!d || !d.dens) continue; const x = d.dens[c]; if (x <= 1 || !(d.K[bj] > 0) || !inWin(d, bj)) continue;
          const mv = x * f; d.dens[c] -= mv; d.dens[bj] += mv; fled += mv;
        }
      }
      if (S.mode?.manyKinds) for (let k=0;k<slotN[c];k++) { const subject=A[slot[c*SLOTS+k]]; if(subject && subject.dens[c]>2 && !S.sameClade(R,subject)) ManyKinds.subjects(S,P,R,subject,dtY,c); }
      // elite dominance: where rulers live among their subjects, their men father a share of the subjects' children
      // (male-biased: the father lines of conquerors spread far beyond their numbers)
      if (dom[c] !== P.deme && R.dens[c] > 0.5 && inWin(R, c)) for (let k = 0; k < slotN[c]; k++) {
        const Y = A[slot[c * SLOTS + k]]; if (!Y || Y === R || !Y.dens) continue; const x = Y.dens[c]; if (x <= 2) continue;
        blendInto(Y, R, Math.min(R.dens[c], x) * clamp(dtY * 0.003 * (P.conquestBy ? 2 : 1), 0, 0.1), 0.1, true);
      }
      // assimilation of subject peoples into the ruling people, genes and all
      if ((P.rulerShare ?? 1) >= 0.25 && (dom[c] !== P.deme || R.dens[c] < v * 0.95)) { // a thin conquering elite assimilates no one
        if (!(R.K[c] > 0) || !inWin(R, c)) continue;
        for (let k = 0; k < slotN[c]; k++) {
          const Y = A[slot[c * SLOTS + k]]; if (!Y || Y === R || !Y.dens) continue; const x = Y.dens[c]; if (x <= 2) continue;
          if (!S.sameClade(R,Y)) continue;
          const mv = x * clamp(dtY * aRate * SUBF.asm[subPolOf(P, Y.id)] * leg[c] * (0.3 + assim[c]) * (Y.lineage === R.lineage ? 1.4 : 0.6), 0, 0.2);
          Y.dens[c] -= mv; Y.total = Math.max(0, Y.total - mv);
          R.dens[c] += mv; asm += mv; blendInto(R, Y, mv);
          if (asmBy) asmBy[Y.id] = (asmBy[Y.id] || 0) + mv; // who joined the rulers (identity module: ethnogenesis)
        }
      }
    }
    // slaving & captives from the pressured periphery
    if ((pol.subjects === 'coerce' || (P.subMix && P.subMix.coerce > 0.3) || pol.frontier === 'forward') && P.kind !== 'nomad' && P.pressCells && P.pressCells.length) {
      const core = P.cl.filter(c => R.K[c] > 0 && inWin(R, c)).sort((a, b) => pop[b] - pop[a]).slice(0, 6);
      if (core.length) {
        let taken = 0;
        const destinations = new Map();
        for (const c of P.pressCells) {
          if (own[c] || pressBy[c] !== P.id) continue;
          const Y = demeMap.get(dom[c]); if (!Y || Y === R) continue;
          const x = Y.dens[c]; if (x <= 5) continue;
          const mv = x * clamp(0.0007 * dtY * press[c] * (pol.subjects === 'coerce' ? 1.5 : 0.6), 0, 0.03);
          // Captivity moves people. Cultural assimilation, if it occurs, happens among residents later.
          if (!destinations.has(Y.id)) {
            const capacity = S.capacityAt(Y, core);
            destinations.set(Y.id, core.filter(j => capacity[j] > 0));
          }
          const to = destinations.get(Y.id);
          for (const j of to) taken += relocate(Y, c, j, mv / to.length);
        }
        P.captives = P.captives * Math.pow(0.98, dtY) + taken;
      }
    }
    P.fled = P.fled * Math.pow(0.97, dtY) + fled; P.assimilated = P.assimilated * Math.pow(0.97, dtY) + asm;
    P.fledRate = fled / dtY; P.asmRate = asm / dtY;
  }

  // ---------------- expansion ----------------
  function expansionDrive(P) {
    const st = P.policy.frontier, armyR = armyEq(P) / Math.max(1, P.pop * (P.kind === 'nomad' ? 0.05 : 0.011));
    const parts = {
      asabiyya: P.asab, legitimacy: 0.4 + P.legit, cohesion: 0.5 + P.cohesion,
      stance: st === 'forward' ? 1.6 : st === 'walls' ? 0.6 : 0.9, army: clamp(armyR, 0.3, 2), overextension: 1 - clamp(P.m ? P.m.over : 0, 0, 0.9),
      era: P.era ? 1.7 : 1, colonies: P.fx ? P.fx.expand : 1,
    };
    if (X.h.drive.length) xcall('drive', P, parts); // named multipliers
    let e = 1; for (const k in parts) e *= parts[k];
    return { e, parts };
  }
  function cellValue(P, f) {
    if (P.kind === 'nomad') return pop[f] * (herd[f] + 0.04) * (1.25 - terr[f]);
    const dv = pop[f] / W.area[f] * (grain[f] + 0.3 * hort[f] + 0.22 * herd[f] + 0.04) * (0.25 + terr[f]);
    return 25000 * dv * dv / 4; // value rises steeply with density: ~20% at 1 person/km², ~50% at 2, ~86% at 5
  }
  function frontierRate(P, c, dd, drive, late) {
    if (pop[c] < 30) return 0;
    const v = cellValue(P, c), reach = P.reach;
    let pr = 0.011 * drive * v / (v + 25000) * Math.exp(-((dd / reach) ** 2));
    if (P.kind === 'nomad') return pr * (pastoralCore(c) ? 1.5 : 0.15);
    const density = pop[c] / W.area[c];
    const settlement = density / (density + 0.8) * clamp((grain[c] + hort[c]) * 2, 0, 1);
    const access = reach * (1.4 + P.roads + il(P, 'governors') + 0.6 * W.river[c]);
    pr += 0.013 * late * settlement * P.legit * P.cohesion / (1 + (dd / access) ** 2);
    if (pastoralCore(c)) pr *= 0.08 + 0.6 * il(P, 'railways');
    return pr;
  }
  function expand(P, dtY) {
    const { e } = expansionDrive(P); P.drive = e;
    const late = commonEra();
    if ((e < 0.02 && !late) || !P.frontier.length) return;
    let n = 0; const cap = Math.max(2, Math.ceil(P.cells * 0.06));
    const mobility = 1 + commonEra() * (2 + P.roads + P.bureau);
    for (const f of P.frontier) {
      if (own[f] || !W.land[f]) continue;
      let dm = Infinity; for (let m = 0; m < 8; m++) { const j = W.nb[f * 8 + m]; if (j < 0) break; if (own[j] === P.id && dist[j] < dm) dm = dist[j]; }
      if (dm === Infinity) continue;
      const dd = dm + mcost[f];
      const pr = frontierRate(P, f, dd, e, late);
      if (rnd() < 1 - Math.exp(-pr * mobility * dtY)) { claim(P, f); dist[f] = dd; P.cl.push(f); if (++n >= Math.ceil(cap * mobility)) break; }
    }
  }

  // ---------------- wars, raids, tribute ----------------
  const pairKey = (a, b) => a < b ? a + ':' + b : b + ':' + a;
  // a war is fought between two leaders, w.a and w.b; w.sides = { a: [ids], b: [ids] } lists everyone on each side, leader first
  // (alliances add co-belligerents there; fronts and the score stay between the leaders unless a module fights the others)
  const sidesOf = w => w.sides || (w.sides = { a: [w.a], b: [w.b] });
  const warHas = (w, id) => w.a === id || w.b === id || (!!w.sides && (w.sides.a.includes(id) || w.sides.b.includes(id)));
  const sideOf = (w, id) => { const s = sidesOf(w); return s.a.includes(id) ? 'a' : s.b.includes(id) ? 'b' : null; };
  const warsOf = id => E.wars.filter(w => warHas(w, id));
  const opposed = (w, a, b) => { const s = w.sides; return !!s && ((s.a.includes(a) && s.b.includes(b)) || (s.a.includes(b) && s.b.includes(a))); };
  const atWar = (a, b) => E.wars.find(w => (w.a === a && w.b === b) || (w.a === b && w.b === a) || (w.sides && w.sides.a.length + w.sides.b.length > 2 && opposed(w, a, b)));
  // every pair at war (leaders, and co-belligerents on opposite sides), as a set of numeric pair keys: the same answer as
  // atWar for a pass over many pairs while the wars do not change (rebuild it after startWar)
  const wpk = (a, b) => a < b ? a * 1048576 + b : b * 1048576 + a;
  function warPairs() { const s = new Set(); for (const w of E.wars) { s.add(wpk(w.a, w.b)); const sd = w.sides; if (sd && sd.a.length + sd.b.length > 2) for (const x of sd.a) for (const y of sd.b) s.add(wpk(x, y)); } return s; }
  // every way a war ends (peace, conquest, a fallen leader) passes here once
  function endWarEv(w, how, winner, loser) { if (w.ended) return; w.ended = S.t; xevent('warEnd', { w, how, winner: winner || null, loser: loser || null }); }
  function warPressure(P, Q, border) {
    const R = demeMap.get(P.deme), RQ = demeMap.get(Q.deme);
    const st = P.policy.frontier;
    const tr = P.trade.find(t => t.id === Q.id);
    const ratio = strength(P) / Math.max(1, strength(Q));
    const pc = E.pacts[pairKey(P.id, Q.id)]; // the pair's pacts, looked up once (pIn = pact)
    const parts = {
      border: Math.sqrt(border) / 4,
      stance: P.kind === 'nomad' ? (Q.kind !== 'nomad' && Q.policy.frontier === 'tribute' ? 0.25 : 1.2) : st === 'forward' ? 1.8 : st === 'walls' ? 0.65 : 0.5,
      advantage: Math.pow(clamp(ratio, 0.3, 3), 0.8),
      faith: R && RQ && R.belief !== RQ.belief ? 1.3 : 1,
      peoples: P.lineage !== Q.lineage ? 1.25 : P.deme !== Q.deme ? 1.1 : 0.9,
      worlds: (P.kind === 'nomad') !== (Q.kind === 'nomad') ? 1.4 : 1,
      diversion: 1 + 0.9 * Math.max(0, 0.5 - P.legit),
      trade: tr ? 1 - clamp(tr.v * 2, 0, 0.6) : 1,
      asabiyya: 0.35 + P.asab,
      temper: R ? 0.6 + R.traits.aggression : 1,
      era: P.era ? 1.5 : 1,
      treaty: pIn(pc, 'peace') ? 0.08 : pIn(pc, 'truce') ? 0.2 : 1,
      governance: 1 - 0.7 * Math.min(Math.min(1, (P.fx && P.fx.gov) || 0), Math.min(1, (Q.fx && Q.fx.gov) || 0)), // global governance: members arbitrate rather than fight
      embargo: pIn(pc, 'embargo') ? 1.25 : 1,
    };
    if (X.h.warParts.length) xcall('warParts', P, Q, parts, { border, ratio }); // modules add named multipliers (grievance, alliances, faith...)
    let p = 0.012; for (const k in parts) p *= parts[k];
    if (P.overlord === Q.id || Q.overlord === P.id) p *= P.overlord === Q.id && P.asab > Q.asab && Q.legit < 0.35 ? 1.5 : 0.1;
    return { p: clamp(p, 0, 0.25), parts, ratio };
  }
  function startWar(P, Q, why) {
    if (atWar(P.id, Q.id) || P.died !== null || Q.died !== null) return;
    const w = { a: P.id, b: Q.id, start: S.t, score: 0, exh: 0, why: why || 'border', an: P.name, bn: Q.name, gainA: 0, gainB: 0, sides: { a: [P.id], b: [Q.id] } };
    E.wars.push(w);
    P.trade = P.trade.filter(t => t.id !== Q.id); Q.trade = Q.trade.filter(t => t.id !== P.id);
    const broke = ['peace', 'truce', 'trade'].filter(k => pact(P.id, Q.id, k));
    for (const k of ['peace', 'truce', 'trade']) endPact(P.id, Q.id, k);
    if (P.overlord === Q.id) { P.overlord = null; xevent('vassalEnd', { P, O: Q, how: 'war' }); }
    const WHY = { ordered: 'by royal command', border: 'a border dispute', independence: 'a war of independence', campaign: 'a punitive campaign against the raiders', raid: 'a great raid', revolt: 'a vassal revolt', succession: 'a war between rival heirs' };
    const big = (P.kind === 'empire' || Q.kind === 'empire') && rnd() < 0.5;
    chron(P, T('War: {p} marches on {q} — {why}.', { p: the(P), q: the(Q), why: T(WHY[why] || why) }), { icon: '⚔', type: 'conflict', big, c: P.cap });
    if (Q.log) Q.log.push({ t: S.t, text: T('{p} attacks {q}.', { p: the(P), q: the(Q) }), icon: '⚔', pid: Q.id });
    xevent('warStart', { w, A: P, B: Q, why: w.why, broke }); // broke: the pacts the attacker tore up (peace, truce, trade); handlers may add allies to w.sides
  }
  function frontCells(P, Q) { const out = []; for (const c of P.cl) { if (own[c] !== P.id) continue; for (let m = 0; m < 8; m++) { const j = W.nb[c * 8 + m]; if (j < 0) break; if (own[j] === Q.id) { out.push(c); break; } } } return out; }
  function warTick(w, dtY) {
    const A = by(w.a), B = by(w.b);
    if (!A || !B || A.died !== null || B.died !== null) return false;
    const fa = frontCells(A, B), fb = frontCells(B, A);
    if (!fa.length && !fb.length) { w.exh += dtY * 0.05; return w.exh < 1; }
    const logi = (P, fr) => { let s = 0; for (const c of fr) s += reachF(dist[c], P.reach * 1.5); return 0.3 + 0.7 * s / Math.max(1, fr.length); };
    const def = (X, Y) => 1.1 + (0.3 * lvR(X, 'fortification') + (X.policy.frontier === 'walls' ? 0.3 + (X.fx ? 0.3 * X.fx.wall : 0) : 0)) * (1 - 0.7 * (Y.fx ? Y.fx.guns : 0)); // walls defend; cannon breach them
    const SA = strength(A) * logi(A, fa) * def(A, B), SB = strength(B) * logi(B, fb) * def(B, A) * 1.1; // the attacked side fights on home ground
    w.score = clamp(w.score + dtY * 0.05 * (SA - SB) / (SA + SB) + 0.12 * gauss() * Math.sqrt(dtY / 10), -1, 1);
    const win = w.score > 0 ? A : B, los = win === A ? B : A, lf = win === A ? fb : fa;
    const k = Math.floor(Math.abs(w.score) * lf.length * 0.12 * (1 + 1.6 * commonEra()) * dtY / 10 + rnd());
    for (let i = 0; i < k && lf.length; i++) {
      const c = lf.splice(Math.floor(rnd() * lf.length), 1)[0];
      claim(win, c); dist[c] = (dist[c] || 0) + 1; win.cl.push(c);
      if (win === A) w.gainA++; else w.gainB++;
      if (c === los.cap) { conquest(win, los, w); return false; }
    }
    A.army *= 1 - Math.min(0.5, dtY * 0.008 * (1 + Math.max(0, -w.score))); B.army *= 1 - Math.min(0.5, dtY * 0.008 * (1 + Math.max(0, w.score)));
    for (const c of fa.concat(fb)) scar[c] = Math.min(0.5, scar[c] + 0.02 * dtY / 10 * (1 + Math.abs(w.score)));
    for (const c of fa.concat(fb)) for (let k = 0; k < slotN[c]; k++) { const d = Aarr[slot[c * SLOTS + k]]; if (d && d.dens && d.dens[c] > 0) d.dens[c] *= 1 - Math.min(0.2, 0.002 * dtY); }
    w.exh += dtY * (0.012 + 0.012 * Math.abs(w.score)) * (1.4 - 0.5 * Math.max(A.asab, B.asab));
    // a loser whose heartland is nearly gone may capitulate
    const peaceAt = E.monthly ? (w.peaceAt ??= 1 + rnd() * 0.6) : 1 + rnd() * 0.6;
    if (los.cells < 3 || w.exh > peaceAt) { peace(w, A, B); return false; }
    return true;
  }
  function peace(w, A, B) {
    const winner = w.score > 0.2 ? A : w.score < -0.2 ? B : null, loser = winner === A ? B : winner === B ? A : null;
    if (winner) { winner.glory = Math.min(1.5, winner.glory + 0.4); loser.legit = Math.max(0.01, loser.legit - 0.1); loser.glory -= 0.2; loser.elite *= 0.85; if (loser.era) endEra(loser); }
    setPact(A.id, B.id, 'truce', 40 * Math.max(A.fx ? A.fx.pactYrs : 1, B.fx ? B.fx.pactYrs : 1)); // a truce follows every peace, whoever made it
    const yrs = Math.round(w.start - S.t);
    const g = winner ? (winner === A ? w.gainA : w.gainB) : 0;
    const txt = winner ? (g ? T(g === 1 ? 'Peace: after {y} years, {w} prevails over {l}, taking 1 province of land.' : 'Peace: after {y} years, {w} prevails over {l}, taking {g} provinces of land.', { y: yrs, w: the(winner), l: the(loser), g }) : T('Peace: after {y} years, {w} prevails over {l}.', { y: yrs, w: the(winner), l: the(loser) })) : T('Peace: {a} and {b} end {y} years of war in exhaustion.', { a: the(A), b: the(B), y: yrs });
    chron(A, txt, { icon: '🕊', type: 'conflict', big: (A.kind === 'empire' || B.kind === 'empire') && yrs > 30 && rnd() < 0.4 });
    B.log.push({ t: S.t, text: txt, icon: '🕊', pid: B.id });
    xevent('peace', { w, A, B, winner, loser, gain: g, yrs });
    if (loser && loser.cells < 4 && winner.cells > 10) conquest(winner, loser, w, true);
    endWarEv(w, 'peace', winner, loser);
  }
  function conquest(W2, L, w, mop) {
    const nomadConq = W2.kind === 'nomad' && L.kind !== 'nomad' && L.cells > W2.cells * 0.4;
    if (nomadConq) {
      // a conquest dynasty: the nomads take over the agrarian state rather than destroy it (Barfield 1989)
      const old = the(L);
      for (const c of W2.cl) { claim(L, c); }
      L.deme = W2.deme; L.lineage = W2.lineage; endDynasty(L);
      L.dynasty = null; newDynasty(L, 'conquest', W.region[W2.cap]);
      L.legit = 0.35; L.asab = Math.max(L.asab, W2.asab * 0.9); L.army += W2.army * 0.8; L.conquestBy = W2.base; if (!L.flagCustom && W2.flag) L.flag = Object.assign({}, L.flag, { ch: W2.flag.ch, cc: W2.flag.cc }); // the conquerors' emblem on the old banner
      chron(L, T('Conquest dynasty: {w} takes {c}. {old} survives under its new {d} rulers, foreigners on the throne of an old state.', { w: the(W2), c: zhN(L.capName), old, d: zhN(L.dynasty.name) }), { icon: '🐎', type: 'conflict', big: true, key: true });
      E.wars = E.wars.filter(x => x !== w);
      xevent('conquest', { w, winner: W2, loser: L, how: 'dynasty' }); // the nomads' state W2 ends: L lives on under their house
      endWarEv(w, 'conquest', W2, L);
      endPolity(W2, L, T('became the ruling house of {p}', { p: L.name }));
      L.name = nameOf(L);
      xevent('dynasty', { P: L, how: 'conquest', by: W2 });
      return;
    }
    if (L.cells <= W2.cells * 1.3 || mop) {
      const n = L.cl.length;
      for (const c of L.cl) if (own[c] === L.id) { claim(W2, c); W2.cl.push(c); }
      chron(W2, n > 4 ? T('{w} conquers {l} and annexes all {n} of its provinces.', { w: the(W2), l: the(L), n }) : T('{w} conquers {l}.', { w: the(W2), l: the(L) }), { icon: '⚔', type: 'conflict', big: L.kind === 'empire' || W2.kind === 'empire' || L.pop > 5e6 });
      W2.glory = Math.min(1.5, W2.glory + 0.5);
      xevent('conquest', { w, winner: W2, loser: L, how: 'annex' });
      E.wars = E.wars.filter(x => x !== w); endWarEv(w, 'conquest', W2, L);
      endPolity(L, W2, T('conquered by {p}', { p: W2.name }));
    } else {
      L.overlord = W2.id; L.legit = Math.max(0.02, L.legit - 0.25);
      chron(W2, T('{l} submits to {w} and pays tribute as a vassal.', { l: the(L), w: the(W2) }), { icon: '🤝', type: 'conflict' });
      L.log.push({ t: S.t, text: T('{l} becomes a vassal of {w}.', { l: the(L), w: the(W2) }), icon: '⛓', pid: L.id });
      W2.glory = Math.min(1.5, W2.glory + 0.3);
      xevent('conquest', { w, winner: W2, loser: L, how: 'vassal' });
      xevent('vassal', { P: L, O: W2, how: 'conquest' });
    }
    E.wars = E.wars.filter(x => x !== w);
    endWarEv(w, 'conquest', W2, L);
  }
  function relations(dtY) {
    const L = alive();
    // pairs that share a border
    for (const P of L) P.tradeInc = P.tribIn = P.tribOut = P.raidIn = P.raidLoss = P.wallCost = 0; // incomes are recomputed each tick
    const pairs = new Map(); let wps = null; // wps: the pairs at war (warPairs), dropped whenever a war starts
    for (const P of L) for (const [o, n] of P.front) { if (o === P.id) continue; const k = pairKey(P.id, o); const x = pairs.get(k); if (x) x.n += n; else pairs.set(k, { a: P.id, b: o, n }); }
    E.pairs = pairs;
    // nomads raid or receive tribute; vassals pay; walls cost
    for (const { a, b, n } of pairs.values()) {
      const A = by(a), B = by(b); if (!A || !B || A.died !== null || B.died !== null) continue;
      for (const [Nm, Ag] of [[A, B], [B, A]]) {
        if (Nm.kind !== 'nomad' || Ag.kind === 'nomad') continue;
        const st = Ag.policy.frontier;
        if (st === 'tribute' && !(wps || (wps = warPairs())).has(wpk(Nm.id, Ag.id))) { const pay = Ag.revenue * 0.08 * clamp(n / 6, 0.4, 1.5); Ag.tribOut += pay; Nm.tribIn += pay; }
        else {
          const wallF = (st === 'walls' ? 2.5 + 2 * lvR(Ag, 'fortification') + (Ag.fx ? Ag.fx.wall : 0) : st === 'forward' ? 1.4 : 1) * (Ag.fx && Ag.fx.guns ? 1 + Ag.fx.guns : 1);
          const sN = strength(Nm), sA = strength(Ag);
          const raid = Ag.revenue * 0.16 * clamp(n / 6, 0.4, 1.5) * sN / (sN + sA * wallF);
          Nm.raidIn += raid; Ag.raidLoss += raid;
          if (st === 'walls') Ag.wallCost += Ag.revenue * 0.04;
        }
        Ag.m = Ag.m || {}; Ag.m.nomadT = (Ag.m.nomadT || 0) + strength(Nm);
      }
    }
    for (const P of L) if (P.overlord) { const O = by(P.overlord); if (O && O.died === null) O.tribIn += P.tribute || 0; else P.overlord = null; }
    for (const P of L) { if (!P.m) continue; P.m.nomad = clamp((P.m.nomadT || 0) / Math.max(1, strength(P) * 2), 0, 1); P.m.nomadT = 0; }
    // trade income from partners
    for (const P of L) for (const t of P.trade) { const Q = by(t.id); if (Q && Q.died === null) P.tradeInc += 0.045 * (P.fx ? P.fx.trade : 1) * Math.min(P.revenue, Q.revenue) * t.v; }
    // war outbreaks
    for (const { a, b, n } of pairs.values()) {
      const A = by(a), B = by(b); if (!A || !B || (wps || (wps = warPairs())).has(wpk(a, b))) continue;
      for (const [P, Q] of [[A, B], [B, A]]) {
        const wp = warPressure(P, Q, n);
        if (rnd() < 1 - Math.exp(-wp.p * dtY / 10)) { wps = null; startWar(P, Q, P.kind === 'nomad' ? 'raid' : Q.kind === 'nomad' && P.policy.frontier === 'forward' ? 'campaign' : P.overlord === Q.id ? 'revolt' : 'border'); break; }
      }
    }
    E.wars = E.wars.filter(w => warTick(w, dtY)).filter(w => !w.ended); // a conquest inside warTick ends other wars (endPolity); the outer filter must not bring them back
    if (X.h.warTick.length) for (const w of E.wars.slice()) if (!w.ended) xcall('warTick', w, dtY); // co-belligerents' fronts, war goals...
    for (const P of alive()) P.cl = P.cl.filter(c => own[c] === P.id);
  }

  // ---------------- crises: succession, shocks, secession, collapse, migrating tribes ----------------
  function succession(P) {
    const law = P.policy.succession, oldR = P.ruler.name;
    if (law === 'partible' && P.seats.length >= 2 && P.cells >= 20 && rnd() < 0.18) {
      const Q = secede(P, 'succession');
      if (Q) { newRuler(P); return; }
    }
    let crisis = rnd() < (law === 'elective' ? 0.1 : law === 'primo' ? 0.04 : 0.06) * (1.6 - (P.ruler ? P.ruler.able : 0.5)) * (1.4 - 0.6 * P.bureau) * (1.3 - 0.6 * P.legit) * (1 + P.elite) * (P.fx ? P.fx.succ : 1);
    newRuler(P);
    if (law === 'partible') { P.elite *= 0.9; P.asab = Math.min(0.98, P.asab + 0.02); } // offices and appanages for the heirs buy peace among the elite
    if (P.ruler.minor) chron(P, T('A child, {r}, inherits the throne of {p}; a regency rules.', { r: zhRuler(P.ruler.name), p: the(P) }), { icon: '👑', quiet: true });
    if (P.era && P.ruler.able < 0.35 && rnd() < 0.5) endEra(P); // a weak heir lets the drive lapse
    if (!crisis) { xevent('succession', { P, old: oldR, crisis: false, usurped: false }); return; }
    if (P.era) endEra(P);
    P.legit = Math.max(0.01, P.legit - 0.1); P.succCrisis += 0.5;
    if (!civic(P) && P.legit < 0.32 && rnd() < 0.6) {
      endDynasty(P); const oldD = P.dynasty.name; newDynasty(P, 'usurped');
      P.legit = 0.42; P.asab = Math.min(0.98, P.asab + 0.08); P.shock *= 0.5; P.elite *= 0.5;
      chron(P, T('Usurpation in {c}: the {a} dynasty falls, and {r} founds the {b} dynasty.', { c: zhN(P.capName), a: zhN(oldD), r: zhRuler(P.ruler.name), b: zhN(P.dynasty.name) }), { icon: '👑', key: true, big: P.kind === 'empire' && rnd() < 0.5 });
      xevent('succession', { P, old: oldR, crisis: true, usurped: true });
      xevent('dynasty', { P, how: 'usurped', old: oldD });
    } else xevent('succession', { P, old: oldR, crisis: true, usurped: false }), chron(P, T('Succession crisis in {p}: the death of {a} sets rival claimants against each other; {b} prevails.', { p: the(P), a: zhRuler(oldR), b: zhRuler(P.ruler.name) }), { icon: '👑', quiet: true });
  }
  function shocks(P, dtY) {
    // climate: droughts and cold snaps strain granaries (the 4.2 ka event, the 8.2 ka event...)
    const lat = W.lat[P.cap], lon = W.lon[P.cap];
    const active = [];
    for (const e of (S.climate && S.climate.events) || []) {
      if (!e.arid && !e.dT) continue;
      const inBox = e.box ? lat >= e.box.lat0 && lat <= e.box.lat1 && lon >= e.box.lon0 && lon <= e.box.lon1 : (!e.nh || lat > 20);
      if (!inBox) continue;
      const sev = (e.arid ? 1 - e.arid : 0) + (e.dT ? -e.dT * 0.08 : 0);
      if (sev <= 0) continue;
      active.push(e.id);
      const cushion = clamp(P.granary / 4, 0, 0.85); P.drought = true;
      P.legit = Math.max(0.01, P.legit - dtY * 0.006 * sev / 0.3 * (1 - cushion));
      P.shock += dtY * 0.004 * sev * (1 - cushion);
      P.granary = Math.max(0, P.granary - dtY * 0.05 * sev / 0.3);
      if (!(P.climateHits || [P.climHit]).includes(e.id)) { chron(P, T(cushion > 0.5 ? 'The {e} strains {p}: its granaries hold.' : 'The {e} strains {p}: harvests fail and the granaries run dry.', { e: T(e.name), p: the(P) }), { detail: { iconId: e.arid ? 'event-climate-strain' : 'event-glacial', crisis: e.arid ? 'Drought' : 'Cold snap' }, key: true, big: P.kind === 'empire' && cushion < 0.4 }); }
    }
    P.climateHits = active;
    if (E.histAcc >= 20) censusCrisis(P);
  }

  // Compare the same inhabited land at consecutive censuses. Expansion into empty
  // territory and the loss of a province should not read as deaths.
  function recordCrisisLoss(c, cause, deaths) {
    const sample = own[c] && by(own[c])?.crisisCensus;
    if (!sample || !sample.cells[c] || !(deaths > 0)) return;
    const tally = sample.loss[c] || (sample.loss[c] = {});
    tally[cause] = (tally[cause] || 0) + deaths;
  }
  function censusCrisis(P) {
    const previous = P.crisisCensus;
    const cells = {}, causes = {};
    let before = 0, now = 0, total = 0, warLoss = 0;
    for (const c of P.cl) {
      if (own[c] !== P.id) continue;
      cells[c] = pop[c]; total += pop[c];
      const old = previous?.cells[c];
      if (!(old > 0) || (ownT[c] > 0 && ownT[c] < previous.t)) continue;
      before += old; now += pop[c];
      if (scar[c] >= 0.04) warLoss += Math.max(0, old - pop[c]);
      for (const [cause, deaths] of Object.entries(previous.loss[c] || {}))
        causes[cause] = (causes[cause] || 0) + deaths;
    }
    P.crisisCensus = { t: S.t, cells, total, loss: {} };
    if (!before || before < previous.total * 0.5) return;
    const decline = before - now, loss = decline / before;
    if (loss <= 0.05) P.crisisOngoing = false;
    if (loss <= 0.15 || P.crisisOngoing || (P.lastCrisis != null && P.lastCrisis - S.t < 80)) return;
    const [cause, deaths] = Object.entries(causes).sort((a, b) => b[1] - a[1])[0] || [];
    let detail = { crisis: 'Population decline', iconId: 'event-population-decline' };
    let message = 'The census of {p} records a {x}% decline in its continuing settlements.';
    const args = { p: the(P), x: Math.round(loss * 100) };
    if (deaths >= decline / 3) {
      if (cause === 'famine') {
        detail = { crisis: 'Famine', iconId: 'event-famine' };
        message = 'Famine in {p}: hunger takes its toll as the population of its continuing settlements falls by {x}%.';
      } else if (typeof Disease !== 'undefined') {
        detail = Disease.diseaseEvent(cause, cause === 'rinder' ? 'Livestock epidemic' : 'Epidemic');
        args.dis = Disease.PI[cause]?.n || T('Novel pathogens');
        message = '{dis} strikes {p}. Its continuing settlements lose {x}% of their population.';
      }
    } else if (warLoss >= decline / 2) {
      detail = { crisis: 'War devastation', iconId: 'death-warfare' };
      message = 'The war-torn settlements of {p} bear the brunt of a {x}% population decline.';
    }
    const cushion = clamp(P.granary / 3, 0, 0.7);
    P.legit = Math.max(0.01, P.legit - loss * (1 - cushion) * 0.8);
    P.shock += loss * (1 - cushion); P.granary *= 0.5;
    P.lastCrisis = S.t; P.lastCrisisKind = detail.crisis; P.crisisOngoing = true;
    chron(P, T(message, args), { detail, type: 'disaster', key: true });
  }
  function successorSeat(cells, preferred) {
    if (preferred != null && cells.includes(preferred) && (settledCore(preferred) || pastoralCore(preferred))) return preferred;
    let cap = -1;
    for (const c of cells) if ((cap < 0 || pop[c] > pop[cap]) && (settledCore(c) || pastoralCore(c))) cap = c;
    return cap;
  }
  function residentsOf(cells) {
    const residents = {};
    for (const d of Aarr) {
      let n = 0;
      for (const c of cells) n += d.dens[c];
      if (n > 0) residents[d.id] = n;
    }
    return residents;
  }
  function secede(P, fault, opt) {
    if (alive().length >= MAXP) return null;
    seats(P);
    if (alive().length >= kcap() && commonEra() < 0.5 && fault !== 'succession') return release(P, fault);
    const cells = P.cl.filter(c => own[c] === P.id && c !== P.cap);
    let out = [];
    if (fault === 'ethnic' && P.topSub) out = cells.filter(c => dom[c] === P.topSub && assim[c] < 0.6);
    else if (fault === 'religious' && P.topFaith) out = cells.filter(c => { const d = demeMap.get(dom[c]); return (d && d.belief || 'none') === P.topFaith; });
    else if (fault === 'geographic') out = cells.filter(c => dist[c] === Infinity);
    else if (fault === 'succession' && P.seats.length >= 2) {
      const s2 = P.seats.slice(1).filter(s => own[s.c] === P.id).sort((a, b) => pop[b.c] - pop[a.c])[0];
      if (s2) { const d2 = (c, s) => { const dl = W.lat[c] - W.lat[s], dn = ((W.lon[c] - W.lon[s] + 540) % 360 - 180) * W.cosLat[c]; return dl * dl + dn * dn; }; out = cells.filter(c => d2(c, s2.c) < d2(c, P.cap)); }
    } else if (X.h.faultCells.length && !['regional', 'overextension'].includes(fault) && (out = xfirst('faultCells', P, fault, cells) || []).length) {
      // a fault line a module added (see the tension hook): the module names the cells that go
    } else {
      // regional / overextension: the most distant province breaks away
      const far = P.seats.slice(1).filter(s => own[s.c] === P.id && dist[s.c] !== Infinity).sort((a, b) => dist[b.c] * Math.sqrt(pop[b.c]) - dist[a.c] * Math.sqrt(pop[a.c]))[0];
      if (far) { const si = P.seats.indexOf(far); out = cells.filter(c => prov[c] === si); }
      if (out.length < 3) out = cells.filter(c => reachF(dist[c], P.reach) < 0.2);
    }
    if (out.length < 2) return null;
    // keep the largest connected piece
    const set = new Set(out); const seen = new Set(); let best = [], bp = 0;
    for (const c0 of out) {
      if (seen.has(c0)) continue; const comp = [c0]; seen.add(c0); let pp = 0;
      for (let i = 0; i < comp.length; i++) { const c = comp[i]; pp += pop[c]; for (let m = 0; m < 8; m++) { const j = W.nb[c * 8 + m]; if (j < 0) break; if (set.has(j) && !seen.has(j)) { seen.add(j); comp.push(j); } } }
      if (pp > bp) { bp = pp; best = comp; }
    }
    if (opt && opt.all) { best = out; bp = out.reduce((n, c) => n + pop[c], 0); } // opt.all: every named cell goes, islands too (a colony leaves whole)
    if (best.length < (opt && opt.minCells || 4) || bp < (opt && opt.minShare != null ? opt.minShare : 0.06) * P.pop || bp > 0.75 * P.pop) return null;
    // the rebels' people: whoever dominates the breakaway land
    const cnt = residentsOf(best);
    let rd = P.deme, rv = 0; for (const k in cnt) if (cnt[k] > rv) { rv = cnt[k]; rd = +k; }
    if (fault !== 'ethnic' && fault !== 'religious' && (cnt[P.deme] || 0) > 0.3 * bp) rd = P.deme;
    const seat = P.seats.find(s => best.includes(s.c));
    const cap = successorSeat(best, seat?.c);
    if (cap < 0) return release(P, fault);
    const mobile = pastoralCore(cap) && rd === dom[cap];
    const capName = seat?.c === cap ? seat.name : uniqueName(W.region[cap], rd, mobile ? 'people' : 'city');
    const Q = makePolity({ deme: rd, founderDeme: P.founderDeme === S.trackedId && rd === P.deme ? P.founderDeme : rd, cap, capName, flagCells: best, base: capName, parent: P.id, legit: 0.55, asab: Math.min(0.95, P.asab + 0.2), bureau: P.bureau * 0.7, roads: P.roads * 0.7, kind: mobile ? 'nomad' : 'kingdom', policy: P.id === E.playerId || mobile !== (P.kind === 'nomad') ? null : P.policy, dynHow: 'rebellion' });
    for (const c of best) { own[c] = Q.id; ownT[c] = S.t; Q.cl.push(c); }
    P.cl = P.cl.filter(c => own[c] === P.id);
    const share = bp / Math.max(1, P.pop);
    Q.army = P.army * share * 1.2; P.army *= 1 - share;
    Q.granary = P.granary; P.legit = Math.max(0.01, P.legit - 0.08); P.succCrisis *= 0.5; P.elite *= 0.75; Q.elite = 0.15;
    P.seats = P.seats.filter(s => own[s.c] === P.id);
    Q.seats = [{ c: cap, name: Q.capName }].concat(P.seats.filter(s => false));
    addSeatPlace(Q, cap, Q.capName, rd);
    Q.pop = bp; Q.cells = best.length; refreshKind(Q, true);
    const Y = demeMap.get(rd), reg = W.REGIONS[W.region[cap]];
    const TXT = {
      ethnic: T('{y} rise against {p} and found {q}.', { y: Y ? Y.name : T('Subject peoples'), p: the(P), q: the(Q) }),
      religious: T('Followers of {f} break with {p}: {q} is born in {r}.', { f: Bio.BELIEFS[P.topFaith] ? (ZH() ? Bio.BELIEFS[P.topFaith].n : Bio.BELIEFS[P.topFaith].n.toLowerCase()) : T('another faith'), p: the(P), q: the(Q), r: T(reg) }),
      regional: T('The distant province of {c} breaks away from {p} as {q}.', { c: zhN(Q.capName), p: the(P), q: the(Q) }),
      overextension: T('Overstretched, {p} loses its far frontier: {q} goes its own way.', { p: the(P), q: the(Q) }),
      geographic: T('Cut off from {a}, the lands around {b} secede from {p} as {q}.', { a: zhN(P.capName), b: zhN(Q.capName), p: the(P), q: the(Q) }),
      succession: T('On the death of {r}, {p} is divided between heirs: {q} goes to a rival claimant.', { r: P.ruler ? zhRuler(P.ruler.name) : T('the king'), p: the(P), q: the(Q) }),
    };
    chron(P, TXT[fault] || (X.h.faultText.length && xfirst('faultText', P, Q, fault)) || TXT.regional, { icon: '💔', key: true, big: P.kind === 'empire' && share > 0.15 });
    Q.why = fault;
    if (fault === 'succession') { Q.sibling = P.id; Q.dynasty.name = P.dynasty.name; Q.dynasties[0].name = P.dynasty.name; Q.dynasty.pool = P.dynasty.pool.slice(); }
    xevent('secession', { P, Q, fault, cells: best });
    const warP = fault === 'succession' ? 0.35 : fault === 'geographic' ? 0.2 : 0.55;
    if (!(opt && opt.noWar) && rnd() < warP) startWar(P, Q, fault === 'succession' ? 'succession' : 'independence'); // opt.noWar: a managed split (houses: an appanage)
    E.ver++;
    return Q;
  }
  // rebels who cannot hold a state of their own: the province simply stops paying (Scott's "ungoverned" margins)
  function release(P, fault) {
    let far = P.cl.filter(c => own[c] === P.id && c !== P.cap && reachF(dist[c], P.reach) < 0.3);
    if (fault === 'ethnic' && P.topSub) far = P.cl.filter(c => own[c] === P.id && dom[c] === P.topSub && c !== P.cap);
    if (far.length < 3) return null;
    far = far.slice(0, Math.max(3, Math.ceil(far.length * 0.6)));
    for (const c of far) { own[c] = 0; prevOwn[c] = P.id; }
    P.cl = P.cl.filter(c => own[c] === P.id); P.legit = Math.max(0.01, P.legit - 0.05);
    chron(P, T('{n} provinces of {p} slip out of royal control — no taxes, no levies, no new king either.', { n: far.length, p: the(P) }), { icon: '🏚', quiet: P.kind !== 'empire' });
    xevent('release', { P, fault, cells: far });
    E.ver++;
    return null;
  }
  function collapse(P, why) {
    seats(P);
    const cells = P.cl.filter(c => own[c] === P.id);
    const groups = new Map();
    for (const c of cells) { const s = P.seats[prov[c]] ? prov[c] : 0; if (!groups.has(s)) groups.set(s, []); groups.get(s).push(c); }
    const succ = [];
    const name = the(P), wasEmpire = P.kind === 'empire';
    endPolity(P, null, T('collapsed ({why})', { why: T(why) }));
    for (const [si, gc] of groups) {
      const seat = P.seats[si]; let gp = 0; for (const c of gc) gp += pop[c];
      if (gc.length < 6 || gp < 0.08 * P.pop || alive().length >= MAXP || (alive().length >= kcap() && gp < 300000)) continue;
      const cap = successorSeat(gc, seat?.c);
      if (cap < 0) continue;
      const capName = seat && seat.c === cap ? seat.name : uniqueName(W.region[cap], dom[cap], 'city');
      const cnt = residentsOf(gc);
      let rd = P.deme; if ((cnt[P.deme] || 0) < 0.3 * gp) { let rv = 0; for (const k in cnt) if (cnt[k] > rv) { rv = cnt[k]; rd = +k; } }
      const mobile = pastoralCore(cap) && rd === dom[cap];
      const heart = si === 0 && wasEmpire && rd === P.deme && !mobile && S.deme(rd)?.histId !== 'han';
      const Q = makePolity({ deme: rd, founderDeme: rd === P.deme ? P.founderDeme : rd, cap, capName, flagCells: gc, base: heart ? P.base : capName, neo: heart, shadow: heart ? 'nostalgia' : null, parent: P.id, legit: 0.45, asab: 0.55, bureau: P.bureau * 0.5, roads: P.roads * 0.6, kind: mobile ? 'nomad' : 'kingdom', policy: mobile !== (P.kind === 'nomad') ? null : P.policy, dynHow: 'successor', why: 'collapse' });
      for (const c of gc) { own[c] = Q.id; ownT[c] = S.t; Q.cl.push(c); }
      Q.army = P.army * gp / Math.max(1, P.pop) * 0.6; Q.granary = P.granary * 0.5;
      addSeatPlace(Q, cap, Q.capName, rd);
      Q.pop = gp; Q.cells = gc.length; refreshKind(Q, true);
      succ.push(Q);
    }
    const WHY = { stress: 'rebellion, bankruptcy and civil war', sack: 'the sack of its capital', famine: 'famine and revolt', nomads: 'nomad invasions' };
    chron(P, succ.length ? T('Collapse: {p} falls apart amid {why}. Successor states: {s}.', { p: name, why: T(WHY[why] || why), s: succ.map(q => q.name).join(ZH() ? '、' : ', ') }) : T('Collapse: {p} falls apart amid {why}. Its lands revert to villages and chiefdoms — a dark age.', { p: name, why: T(WHY[why] || why) }), { icon: '🏚', type: 'disaster', key: true, big: wasEmpire || P.peak > 5e6 });
    xevent('collapse', { P, succ, why });
    if (P.id === E.playerId && succ.length) emit('playerSuccessors', { P, succ });
    E.ver++;
  }
  /* When the ice returns. Farming fails in unstable glacial climates (sim.js cultureLoss: a people's agriculture drops to a
     remnant; it can also fade where it is of little use), and a state cannot outlive the harvest it taxes: granaries empty, legitimacy drains, and once it is spent the
     realm dissolves without successors. Towns are abandoned and its people go back to hunting and gathering. A full granary
     buys a few years, the state's machinery a generation or two, but no more (legitimacy alone recovered too fast to end them:
     in test runs, states of non-farmers outlived their fields by 6,000 years). Nomad states live on herds and tribute, not fields, and are left to their own rules. */
  function fieldsFail(P, dtY) {
    const R = demeMap.get(P.deme);
    if (P.kind === 'nomad' || (R && R.techs.level('agriculture') >= 0.3)) { P.famineT = null; return false; }
    // rulers who do not farm can still tax farming subjects (conquerors, herders): only a realm whose own people no longer farm starves
    let farm = 0, all = 0;
    for (const c of P.cl) { const d = demeMap.get(dom[c]); all += pop[c]; if (d && d.techs.level('agriculture') >= 0.3) farm += pop[c]; }
    if (all > 0 && farm / all >= 0.25) { P.famineT = null; return false; }
    if (P.famineT == null) { P.famineT = S.t; chron(P, T('Farming fails among the people of {p}: the fields go back to the wild and the granaries are opened.', { p: the(P) }), { icon: '❄', type: 'disaster', key: true }); }
    // the stores last a few years per unit of granary, then the realm has a generation or two (mean ~40 years) before it breaks up
    P.granary = Math.max(0, P.granary - dtY * 0.1);
    P.legit = Math.max(0.01, P.legit - dtY * 0.012); P.shock += dtY * 0.01;
    if (P.granary > 0 || P.famineT - S.t < 30 || rnd() > 1 - Math.exp(-dtY / 40)) return false;
    const name = the(P);
    for (const p of S.places) if ((p.polity === P.id || p.deme === P.deme) && !p.ruined && (p.type === 'city' || p.type === 'capital') && own[p.c] === P.id) p.ruined = true;
    endPolity(P, null, T('dissolved as farming failed'));
    chron(P, T('Collapse: with the fields abandoned, {p} dissolves. Its towns empty and its people return to hunting and gathering.', { p: name }), { icon: '🏚', type: 'disaster', key: true, big: true });
    emit('fieldsFailed', P);
    return true;
  }
  function tribes(P, dtY) {
    if (P.cohesion > 0.45 || P.kind === 'nomad') return;
    const lost = [];
    for (const c of P.cl) {
      if (c === P.cap || dom[c] === P.deme || assim[c] > 0.3 || ownT[c] - S.t < 50) continue;
      const Y = demeMap.get(dom[c]); if (!Y || Y.techs.level('states') >= 0.5 || domV[c] < 0.55 * pop[c]) continue;
      const R = demeMap.get(P.deme); if (R && R.dens[c] > 0.25 * pop[c]) continue;
      if (rnd() < dtY * 0.006 * (0.45 - P.cohesion) / 0.45) lost.push(c);
    }
    if (!lost.length) return;
    const byY = new Map(); for (const c of lost) { const k = dom[c]; if (!byY.has(k)) byY.set(k, []); byY.get(k).push(c); }
    for (const [yid, cs] of byY) {
      const Y = demeMap.get(yid);
      // join a kingdom of their own people next door, or carve out a new one
      const nbP = alive().find(Q => Q !== P && Q.deme === yid && cs.some(c => { for (let m = 0; m < 8; m++) { const j = W.nb[c * 8 + m]; if (j < 0) break; if (own[j] === Q.id) return true; } return false; }));
      if (nbP) { for (const c of cs) { claim(nbP, c); nbP.cl.push(c); } continue; }
      let gp = 0; for (const c of cs) gp += pop[c];
      if (cs.length >= 5 && gp > 3e5 && alive().length < kcap()) {
        const cap = cs.reduce((a, c) => pop[c] > pop[a] ? c : a, cs[0]); const nm = uniqueName(W.region[cap], yid, 'state');
        const nomadic = pastoralCore(cap);
        if (!nomadic && !settledCore(cap)) { for (const c of cs) { own[c] = 0; prevOwn[c] = P.id; } continue; }
        const Q = makePolity({ deme: yid, cap, capName: nm, flagCells: cs, base: nm, parent: P.id, legit: 0.5, asab: 0.85, kind: nomadic ? 'nomad' : 'kingdom', shadow: P.kind === 'empire' ? 'vulture' : null, dynHow: 'invasion', why: 'invasion' });
        for (const c of cs) { own[c] = Q.id; ownT[c] = S.t; Q.cl.push(c); }
        Q.army = gp * 0.03; addSeatPlace(Q, cap, nm, yid); Q.pop = gp; Q.cells = cs.length; refreshKind(Q, true);
        xevent('secession', { P, Q, fault: 'invasion', cells: cs });
        chron(P, T('Migrating {y} overrun the provinces of {p} and carve out {q}.', { y: Y.name, p: the(P), q: the(Q) }), { icon: '🐎', type: 'conflict', key: true, big: P.kind === 'empire' });
      } else for (const c of cs) { own[c] = 0; prevOwn[c] = P.id; }
    }
    P.cl = P.cl.filter(c => own[c] === P.id);
    E.ver++;
  }
  // too many would-be rulers for too few thrones: rival factions raise armies in the provinces (Turchin & Nefedov 2009)
  function civilWar(P) {
    P.legit = Math.max(0.01, P.legit - 0.15); P.cohesion = Math.max(0.01, P.cohesion - 0.1); P.elite *= 0.55; P.shock += 0.15; P.army *= 0.8;
    const n = 1 + Math.floor(rnd() * Math.min(3, P.seats.length / 3)); const out = [];
    for (let i = 0; i < n; i++) { const Q = secede(P, rnd() < 0.6 ? 'regional' : P.fault === 'overextension' ? 'regional' : P.fault); if (Q) out.push(Q); if (P.died !== null) break; }
    xevent('civilWar', { P, out });
    chron(P, out.length ? T('Civil war in {p}: too many nobles chase too few offices, and rival factions raise the provinces — {s} break away.', { p: the(P), s: out.map(q => q.name).join(ZH() ? '、' : ', ') }) : T('Civil war in {p}: too many nobles chase too few offices, and rival factions raise the provinces.', { p: the(P) }), { icon: '🔥', type: 'conflict', key: true, big: P.kind === 'empire' && P.pop > 5e6 });
  }
  function crises(P, dtY) {
    if (P.ruler) {
      comeOfAge(P);
      if (!govOwned() && P.government === 'republic' && P.ruler.from - S.t >= 10) newRuler(P); // fallback terms of office; the govern module runs its own (form.term)
      else if (rnd() < rulerExitChance(P, dtY)) succession(P);
    }
    if (P.died !== null) return;
    eraTick(P, dtY);
    shocks(P, dtY);
    tribes(P, dtY);
    if (P.cells > 30 && P.elite > 0.5 && P.stress > 0.6 && rnd() < dtY * 0.004 * (P.elite - 0.5) / 0.5 * (1.5 - P.legit)) civilWar(P);
    if (P.died !== null) return;
    if (P.cells >= 6 && P.stress > 0.72) {
      const rate = 0.03 * (1 + 2 * commonEra()) * Math.pow(P.stress - 0.72, 1.4);
      if (rnd() < 1 - Math.exp(-rate * dtY)) secede(P, P.fault === 'overextension' ? 'regional' : P.fault);
    }
    if (fieldsFail(P, dtY)) return;
    if (((P.legit < 0.12 && P.cohesion < 0.32) || (P.stress > 1.2 && P.legit < 0.3)) && rnd() < dtY * 0.02) collapse(P, P.shock > 0.3 ? 'famine' : 'stress');
    else if (P.kind === 'nomad' && P.legit < 0.12 && rnd() < dtY * 0.04) {
      chron(P, T('With no more wealth flowing from its neighbours, {p} dissolves into its tribes.', { p: the(P) }), { icon: '🏚', type: 'disaster', big: P.peak > 2e6 });
      endPolity(P, null, T('dissolved into its tribes'));
    }
  }

  // ---------------- slow tick: provinces, pressure, trade, imports, formation ----------------
  function seats(P) {
    // provincial seats at populous places far from existing ones
    const maxSeats = Math.min(12, 1 + Math.floor(P.cells / 14));
    P.seats = P.seats.filter(s => own[s.c] === P.id);
    if (!P.seats.length || P.seats[0].c !== P.cap) P.seats.unshift({ c: P.cap, name: P.capName });
    const d2 = (c, s) => { const dl = W.lat[c] - W.lat[s], dn = ((W.lon[c] - W.lon[s] + 540) % 360 - 180) * W.cosLat[c]; return dl * dl + dn * dn; };
    if (P.seats.length < maxSeats && P.kind !== 'nomad') {
      let best = -1, bv = 0;
      for (const c of P.cl) { if (pop[c] <= bv) continue; let ok = true; for (const s of P.seats) if (d2(c, s.c) < 25) { ok = false; break; } if (ok) { bv = pop[c]; best = c; } }
      if (best >= 0) {
        const pl = S.places.find(p => !p.ruined && p.type !== 'monument' && Math.abs(p.lat - W.lat[best]) < 1.5 && Math.abs(p.lon - W.lon[best]) < 1.5 / Math.max(0.3, W.cosLat[best]));
        P.seats.push({ c: best, name: pl && !nameTaken(pl.name) && !P.seats.some(s => s.name === pl.name) ? pl.name : uniqueName(W.region[best], dom[best] || P.deme, 'city') });
      }
    }
    for (const c of P.cl) { let bi = 0, bd = Infinity; for (let i = 0; i < P.seats.length; i++) { const d = d2(c, P.seats[i].c); if (d < bd) { bd = d; bi = i; } } prov[c] = bi; }
  }
  function pressure() {
    press.fill(0); pressBy.fill(0);
    for (const P of alive()) {
      P.pressCells = [];
      const s = clamp(Math.log10(P.pop + 10) / 7, 0.15, 1) * (0.5 + 0.5 * P.asab) * (P.kind === 'nomad' ? 1.1 : 1);
      const Dp = Math.round(2 + 3 * P.roads + (P.policy.frontier === 'forward' ? 2 : 0) + (P.kind === 'empire' ? 2 : 0) + (P.kind === 'nomad' ? 2 : 0) + 1.5 * (P.adv || 0) + (P.fx ? P.fx.halo : 0)); // an advanced state is felt further off
      markGen++; let qt = 0;
      for (const f of P.frontier || []) if (!own[f] && W.land[f] && mark[f] !== markGen) { mark[f] = markGen; bd[f] = 1; bq[qt++] = f; }
      for (let i = 0; i < qt; i++) {
        const c = bq[i], d = bd[c];
        const v = s * (1 - (d - 1) / (Dp + 1));
        if (v > press[c]) { press[c] = v; pressBy[c] = P.id; }
        P.pressCells.push(c);
        if (d >= Dp) continue;
        for (let m = 0; m < 8; m++) { const j = W.nb[c * 8 + m]; if (j < 0) break; if (own[j] || mark[j] === markGen) continue; mark[j] = markGen; bd[j] = d + 1; bq[qt++] = j; }
      }
    }
  }
  function d2deg(a, b) { const dl = W.lat[a] - W.lat[b], dn = ((W.lon[a] - W.lon[b] + 540) % 360 - 180) * Math.cos((W.lat[a] + W.lat[b]) * Math.PI / 360); return Math.sqrt(dl * dl + dn * dn); }
  function trade() {
    const L = alive().filter(P => P.kind !== 'nomad' || rnd() < 0.3);
    for (const P of alive()) P.trade = [];
    const lv = (P, k) => lvR(P, k);
    const cand = [];
    // the rulers' skills, read once per realm (the pair loop below is O(n²))
    const wps = warPairs(); // no war starts or ends in here
    const lB = L.map(P => lv(P, 'boats')), lS = L.map(P => lv(P, 'seatrade')), lN = L.map(P => lv(P, 'navigation')), lO = L.map(P => il(P, 'oceanships'));
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
      const A = L[i], B = L[j];
      const dd = d2deg(A.cap, B.cap);
      const landR0 = 10 + 14 * (A.roads + B.roads) / 2;
      const seaOk = A.coastShare > 0.05 && B.coastShare > 0.05 && Math.min(lB[i], lB[j]) >= 0.5;
      const seaR = seaOk ? 16 + 30 * Math.max(lS[i], lS[j]) + 20 * Math.max(lN[i], lN[j]) + 40 * Math.max(lO[i], lO[j]) : 0;
      if (dd > Math.max(landR0 + 8, seaR) * 1.6) continue; // out of reach even for neighbours: skip the war and pact lookups
      if (wps.has(wpk(A.id, B.id)) || pact(A.id, B.id, 'embargo')) continue;
      const landR = landR0 + (E.pairs && E.pairs.has(pairKey(A.id, B.id)) ? 8 : 0);
      const R = Math.max(landR, seaR); if (dd > R * 1.6) continue;
      let dot = 0, na = 0, nb = 0; for (let k = 0; k < 16; k++) { dot += A.bio[k] * B.bio[k]; na += A.bio[k] * A.bio[k]; nb += B.bio[k] * B.bio[k]; }
      const comp = 1 - dot / Math.sqrt(Math.max(1e-9, na * nb));
      const RA = demeMap.get(A.deme), RB = demeMap.get(B.deme);
      const open = RA && RB ? Math.sqrt(RA.policy.openness * RB.policy.openness) : 1;
      const v = (0.25 + 0.75 * comp) * (0.3 + 0.4 * Math.min(lv(A, 'exchange'), lv(B, 'exchange')) + 0.3 * Math.max(lS[i], lS[j])) * open * Math.exp(-dd / R) * (A.policy.religion === 'tolerant' || B.policy.religion === 'tolerant' ? 1.15 : 1);
      const vx = X.h.tradeV.length ? xfold('tradeV', v, A, B, { dd, R, sea: seaR > landR }) : v;
      if (vx > 0.06) cand.push({ A, B, v: vx, sea: seaR > landR });
    }
    cand.sort((x, y) => y.v - x.v);
    for (const { A, B, v, sea } of cand) {
      if (A.trade.length >= 4 || B.trade.length >= 4) continue;
      A.trade.push({ id: B.id, v, sea }); B.trade.push({ id: A.id, v, sea });
      const k = pairKey(A.id, B.id);
      if (!E.tradeSeen) E.tradeSeen = new Set();
      if (!E.tradeSeen.has(k)) { E.tradeSeen.add(k); if (v > 0.2 || A.id === E.playerId || B.id === E.playerId) chron(A, T(sea ? 'Trade: ships link {a} and {b}.' : 'Trade: caravans link {a} and {b}.', { a: the(A), b: the(B) }), { icon: '🐫', quiet: !(A.kind === 'empire' && B.kind === 'empire') }); }
    }
    // trade treaties hold a route open even where merchants would not have made one on their own
    for (const k in E.pacts) {
      const [a, b] = k.split(':'), A = by(+a), B = by(+b);
      if (!A || !B || A.died !== null || B.died !== null || !pact(+a, +b, 'trade') || atWar(+a, +b)) continue;
      const tp = tradePot(A, B), ex = A.trade.find(t => t.id === B.id);
      if (ex) { ex.pact = true; ex.v = Math.max(ex.v, 0.25); const ey = B.trade.find(t => t.id === A.id); if (ey) { ey.pact = true; ey.v = Math.max(ey.v, 0.25); } }
      else { const v = Math.max(0.25, tp.v); A.trade.push({ id: B.id, v, sea: tp.sea, pact: true }); B.trade.push({ id: A.id, v, sea: tp.sea, pact: true }); }
    }
  }
  // what trade two states could carry: reach by land or sea, how different their lands are, how open their peoples
  function tradePot(A, B) {
    const lv = (P, k) => lvR(P, k), dd = d2deg(A.cap, B.cap);
    const landR = 10 + 14 * (A.roads + B.roads) / 2 + (E.pairs && E.pairs.has(pairKey(A.id, B.id)) ? 8 : 0);
    const seaOk = A.coastShare > 0.05 && B.coastShare > 0.05 && Math.min(lv(A, 'boats'), lv(B, 'boats')) >= 0.5;
    const seaR = seaOk ? 16 + 30 * Math.max(lv(A, 'seatrade'), lv(B, 'seatrade')) + 20 * Math.max(lv(A, 'navigation'), lv(B, 'navigation')) + 40 * Math.max(il(A, 'oceanships'), il(B, 'oceanships')) : 0;
    const R = Math.max(landR, seaR);
    let dot = 0, na = 0, nb = 0; for (let k = 0; k < 16; k++) { dot += A.bio[k] * B.bio[k]; na += A.bio[k] * A.bio[k]; nb += B.bio[k] * B.bio[k]; }
    const comp = 1 - dot / Math.sqrt(Math.max(1e-9, na * nb));
    const RA = demeMap.get(A.deme) || S.deme(A.deme), RB = demeMap.get(B.deme) || S.deme(B.deme);
    const open = RA && RB ? Math.sqrt(RA.policy.openness * RB.policy.openness) : 1;
    let v = (0.25 + 0.75 * comp) * (0.3 + 0.4 * Math.min(lv(A, 'exchange'), lv(B, 'exchange')) + 0.3 * Math.max(lv(A, 'seatrade'), lv(B, 'seatrade'))) * open * Math.exp(-dd / R);
    if (X.h.tradeV.length) v = xfold('tradeV', v, A, B, { dd, R, sea: seaR > landR });
    return { dd, R, comp, open, v, sea: seaR > landR };
  }
  function imports() {
    for (const P of alive()) {
      P.imports = [];
      if (P.kind === 'nomad') continue;
      const needs = [];
      let have = 0; for (const c of P.cl) have |= res[c];
      if (lvR(P, 'metallurgy') >= 0.5 && !(have & RES.metal)) needs.push('metal');
      if (!(have & RES.timber) && P.cells > 3) needs.push('timber');
      if (lvR(P, 'horses') >= 0.5 && !(have & RES.horses)) needs.push('horses');
      P.lack = needs.slice();
      const found = {};
      if (needs.length) {
        markGen++; let qh = 0, qt = 0, want = 0; for (const nd of needs) want |= RES[nd];
        for (const c of P.cl) { mark[c] = markGen; bd[c] = 0; bq[qt++] = c; }
        while (qh < qt && want) {
          const c = bq[qh++];
          if (own[c] !== P.id && (res[c] & want)) for (const nd of needs) if ((res[c] & RES[nd]) && !found[nd]) { found[nd] = c; want &= ~RES[nd]; }
          if (bd[c] >= 18) continue;
          for (let m = 0; m < 8; m++) { const j = W.nb[c * 8 + m]; if (j < 0) break; if (mark[j] === markGen) continue; mark[j] = markGen; bd[j] = bd[c] + 1; bq[qt++] = j; }
        }
      }
      for (const nd of needs) {
        const best = found[nd] != null ? found[nd] : -1;
        if (best < 0) continue;
        const o = own[best], Q = o ? by(o) : null, Y = demeMap.get(dom[best]);
        P.imports.push({ res: nd, c: best, from: Q ? Q.name : Y ? Y.name : T('empty land'), pid: Q ? Q.id : 0, deme: Y ? Y.id : 0 });
        P.lack.splice(P.lack.indexOf(nd), 1);
        if (Q) { const t = P.trade.find(t => t.id === Q.id); if (t) t.v += 0.15; else if (P.trade.length < 6 && !atWar(P.id, Q.id)) { P.trade.push({ id: Q.id, v: 0.15, res: nd }); Q.trade.push({ id: P.id, v: 0.15, res: nd }); } }
        else {
          // a resource frontier: the hinterland that feeds the state feels its pull
          const s = 0.55 * clamp(Math.log10(P.pop + 10) / 7, 0.2, 1);
          for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
            const r = ((best / GW) | 0) + dy; if (r < 0 || r >= GH) continue; const c = r * GW + ((best % GW) + dx + GW) % GW;
            if (!W.land[c] || own[c]) continue; const v = s * (1 - 0.2 * Math.max(Math.abs(dx), Math.abs(dy)));
            if (v > press[c]) { press[c] = v; pressBy[c] = P.id; (P.pressCells || (P.pressCells = [])).push(c); }
          }
        }
      }
    }
  }
  function nearCap(c, r) { const la = W.lat[c]; for (const P of alive()) { if (Math.abs(W.lat[P.cap] - la) >= r) continue; if (d2deg(P.cap, c) < r) return P; } return null; } // |Δlat| ≥ r: too far, skip the trigonometry
  // States breed states: a town near an existing state copies its kings, scribes and walls, and must, to resist it.
  // The pull is strongest right at the border and reaches further the more advanced the state is.
  function contagion(c) {
    let best = 0, who = null;
    for (const P of alive()) {
      if (P.kind === 'nomad') continue;
      const r = 9 + 6 * (P.adv || 0) + 8 * commonEra(), sq = 0.6 * Math.sqrt(P.cells); if (Math.abs(W.lat[P.cap] - W.lat[c]) - sq >= r) continue; // |Δlat| bounds the distance
      const d = Math.max(0, d2deg(P.cap, c) - sq); if (d >= r) continue;
      const v = (1 - d / r) * (0.5 + (P.adv || 0)) * clamp((P.born - S.t) / 200, 0.25, 1);
      if (v > best) { best = v; who = P; }
    }
    return { f: 1 + 2 * press[c] + 2.5 * best, near: best, who };
  }
  // formation rates pass through the modules' formation(rate, kind, cell, people) hook (kind: primary | city | kingdom | secondary | nomad)
  const xform = (r, kind, c, d) => X.h.formation.length ? Math.max(0, xfold('formation', r, kind, c, d)) : r;
  function formation(dtY) {
    if (!S.farmAge) return; // no farmers anywhere, nothing to tax (was a calendar gate at 14 ka: states may now rise in any interglacial whose farmers build towns)
    if (alive().length >= MAXP - 8) return;
    const late = commonEra(), sites = new Map(), basins = new Map();
    for (const p of S.places) if (!p.ruined && (p.type === 'city' || p.type === 'capital')) sites.set(p.c, p);
    for (const c of W.landIdx) {
      if (own[c] || !settledCore(c)) continue;
      const d = demeMap.get(dom[c]);
      if (!d || d.techs.level('agriculture') < 0.5 || (S.farmYears ? S.farmYears(d) < S.STATE_FARM : false)) continue; // states need generations of farming (Sim.farmYears)
      const place = sites.get(c), towns = d.techs.level('protocities') >= 0.5;
      if (!towns && !place && !(late && pop[c] / W.area[c] >= 1.2 && d.techs.level('storage') >= 0.5)) continue;
      const former = prevOwn[c] && by(prevOwn[c]);
      const continuity = former && former.deme === d.id && d.techs.has('states') ? 0.12 : 0;
      const fp = potential(c, d) + continuity + (place ? (place.type === 'capital' ? 0.14 : 0.08) : 0);
      const floor = 0.22 - 0.07 * late;
      if (fp <= floor) continue;
      const row = Math.floor(c / GW), basin = Math.floor(row / 8) * GW + Math.floor((c % GW) / 8);
      if (basins.has(basin) && basins.get(basin).fp >= fp) continue;
      if (nearCap(c, place ? 2 : 3)) continue;
      basins.set(basin, { c, d, place, fp, floor, towns });
    }
    // Independent waiting times prevent place-list or latitude order deciding who founds first.
    const births = [];
    for (const site of basins.values()) {
      const { c, fp, floor, towns } = site, cg = contagion(c);
      if (!towns && !site.place && cg.near < 0.10 && press[c] < 0.12) continue;
      const rate = xform((0.75 + 4 * late) * Math.pow(fp - floor, 1.35) * cg.f * roomNear(cg.near), site.place ? (site.place.type === 'city' ? 'city' : 'primary') : 'kingdom', c, site.d) / 100;
      if (!rate) continue;
      const wait = -Math.log(1 - rnd()) / rate;
      if (wait < dtY) births.push({ site, cg, wait });
    }
    births.sort((a, b) => a.wait - b.wait);
    for (const { site, cg } of births) {
      const { c, d, place } = site;
      if (own[c] || nearCap(c, place ? 2 : 3)) continue;
      if (alive().length >= MAXP - 8) break;
      const nm = place ? place.name : uniqueName(W.region[c], d, 'city');
      const near = cg.near > 0.10 && cg.who;
      const P = found({ deme: d.id, cap: c, capName: nm, kind: place?.type === 'city' ? 'city' : 'kingdom',
        r: 2 + late, addPlace: !place, why: near ? 'secondary' : place?.type === 'city' ? 'city' : 'primary', near: near ? near.id : null });
      if (!P) break;
      if (place) place.polity = P.id;
      const first = E.list.length === 1;
      chron(P, T(first ? 'The first state forms around {c}. Its rulers govern {n} people.' : near ? '{s} forms around {c}, following the example of {q}.' : '{s} forms around {c}, governing {n} people.',
        { s: P.name, c: zhN(nm), n: fmtN(P.pop), q: near && near.name }), { key: true, world: first, big: first || d.id === S.trackedId });
    }
  }
  function secondary(dtY) {
    // secondary state formation: farming peoples under the shadow of states organise to resist, copy or join them
    const cand = [];
    for (const P of alive()) {
      // a young or small state barely reshapes its neighbours; a large, old and advanced one does so strongly
      const em = P.kind === 'city' || P.kind === 'nomad' ? 0 : clamp((P.born - S.t) / 300, 0.1, 1) * clamp(P.pop / 1e6, 0.1, 1) * (0.5 + 1.2 * (P.adv || 0)) * (1 + 0.5 * il(P, 'tributary'));
      P.emit = em;
      if (em < 0.15) continue;
      for (const c of P.pressCells || []) {
      if (own[c] || pressBy[c] !== P.id || press[c] < 0.25) continue;
      const Y = demeMap.get(dom[c]); if (!Y || Y.techs.level('agriculture') < 0.5) continue;
      if (pop[c] / W.area[c] < 1.2 || grain[c] < 0.25) continue;
      const fp = potential(c, Y); if (fp < 0.3) continue;
      cand.push({ c, Y, P, fp, em });
      }
    }
    cand.sort((a, b) => pop[b.c] - pop[a.c]);
    let n = 0;
    for (const { c, Y, P, fp, em } of cand) {
      if (n >= 2 + Math.round(4 * commonEra()) || alive().length >= MAXP - 8) break;
      const rate = (0.06 + 0.75 * commonEra()) * em * roomNear(1) * press[c] * Math.min(1, (fp - 0.3) * 3) * (Y.techs.level('metallurgy') >= 0.5 ? 1 : 0.3) * (Y.techs.level('writing') >= 0.5 ? 1.4 : 1) * clamp(pop[c] / W.area[c] / 3, 0.3, 2);
      if (rnd() > 1 - Math.exp(-xform(rate, 'secondary', c, Y) * dtY / 100)) continue;
      if (nearCap(c, 4) || own[c]) continue;
      const nm = uniqueName(W.region[c], Y, 'city');
      const Q = found({ deme: Y.id, cap: c, capName: nm, kind: 'kingdom', r: 1.8, legit: 0.5, asab: 0.7, why: 'secondary', near: P.id });
      if (!Q) break; n++;
      if (P.inst) for (const k in P.inst) if (P.inst[k] >= 0.6 && INST_PRE[k] && !INST_PRE[k].length) Q.inst[k] = Math.max(Q.inst[k] || 0, 0.25); // the new court copies what it can see next door
      chron(Q, T('Secondary state: under pressure from {p}, {y} around {c} organise a new state, {q}.', { p: the(P), y: Y.name, c: zhN(nm), q: the(Q) }), { icon: '👑' });
    }
  }
  function confederateName(d, c) {
    if (!d) return uniqueName(W.region[c], null, 'people');
    const speech = HAS_LANG() && Lang.L.langs[Lang.L.deme[d.id]];
    const groups = { xiongnu: ['Xiongnu'], sarmatians: ['Sarmatians','Scythians'], saka: ['Saka','Wusun'] };
    const available = (speech?.history?.names?.people || groups[d.histId] || []).filter(name => !nameTaken(name));
    return available.length ? pick(available) : uniqueName(W.region[c], d, 'people');
  }
  function nomads(dtY) {
    // mirror empires: herders on the frontier of a rich state confederate to milk it (Barfield 2001)
    for (const A of alive()) {
      if (A.kind === 'nomad' || A.revenue <= 0 || !A.pressCells) continue;
      const byY = new Map();
      for (const c of A.pressCells) {
        if (own[c] || pressBy[c] !== A.id || pop[c] < 150 || !pastoralCore(c)) continue;
        const Y = demeMap.get(dom[c]); if (!Y) continue;
        const hz = Y.techs.level('horses') >= 0.5 ? 1 : Y.techs.level('pastoralism') >= 0.5 ? 0.3 : 0; if (!hz) continue;
        const x = byY.get(Y.id) || { Y, pop: 0, best: c, hz }; x.pop += pop[c]; if (pop[c] > pop[x.best]) x.best = c; byY.set(Y.id, x);
      }
      for (const x of byY.values()) {
        const wealth = A.revenue;
        const rate = 1.6 * (wealth / (wealth + 1.2e5)) * x.hz * (x.pop / (x.pop + 2e5)) * (A.kind === 'empire' ? 1.5 : 1);
        if (rnd() > 1 - Math.exp(-xform(rate, 'nomad', x.best, x.Y) * dtY / 100) || nearCap(x.best, 4)) continue;
        const tribe = confederateName(x.Y, x.best);
        const Y = x.Y, rr = 3.5 + 4 * Y.techs.level('horses');
        const P = found({ deme: Y.id, cap: x.best, capName: tribe, base: tribe, kind: 'nomad', shadow: 'mirror', r: rr, legit: 0.55, asab: 0.85, pred: j => pastoralCore(j) && (dom[j] === Y.id || rnd() < 0.3), addPlace: false, why: 'mirror' });
        if (!P) return;
        P.army = P.pop * 0.05; P.host = A.id;
        chron(P, T('Shadow empire: drawn by the wealth of {a}, the horse-riding {y} confederate as {p}.', { a: the(A), y: Y.name, p: the(P) }), { icon: '🐎', big: A.kind === 'empire' || A.pop > 5e6, key: true });
      }
    }
  }
  function slowMisc(P, dtY) {
    // Distant, poorly administered margins can cease paying while their residents stay in place.
    if (P.kind !== 'nomad' && il(P, 'telegraph') < 0.5) {
      let lost = 0;
      for (const c of P.cl) {
        if (own[c] !== P.id || c === P.cap || ownT[c] - S.t < 50 || leg[c] > 0.22 ||
            dist[c] < P.reach || (pop[c] / W.area[c] >= 0.5 && !pastoralCore(c))) continue;
        const rate = 0.008 * (1 - P.cohesion) * (1 - leg[c]);
        if (rnd() < 1 - Math.exp(-dtY * rate)) { own[c] = 0; prevOwn[c] = P.id; lost++; }
      }
      if (lost) { P.cl = P.cl.filter(c => own[c] === P.id); E.ver++; }
    }
    if (P.kind === 'nomad' && P.grainShare > 0.5) { P.sedT = P.sedT || S.t; if (P.sedT - S.t > 80) { const old = the(P); P.kind = 'kingdom'; refreshKind(P, true); P.shadow = P.shadow === 'mirror' ? null : P.shadow; P.name = nameOf(P); chron(P, T('The horsemen settle: {old} takes to grain fields and tax-rolls and becomes {p}.', { old, p: the(P) }), { icon: '🌾', key: true }); } }
    else P.sedT = null;
    if (!P.shadow && P.kind !== 'nomad' && lvR(P, 'seatrade') >= 0.5 && P.coastShare > 0.5 && P.trade.filter(t => t.sea).length >= 2 && P.tradeIncLast > 0.15 * P.revenue) { P.shadow = 'maritime'; chron(P, T('{p} grows rich on the sea lanes: a maritime trading power.', { p: the(P) }), { icon: '⛵', quiet: true }); }
    if (!P.shadow && P.vultureGain > 0.3 * P.cells && P.cells > 6) { P.shadow = 'vulture'; chron(P, T('{p} feeds on the carcass of a fallen empire, seizing its provinces one by one.', { p: the(P) }), { icon: '🦅' }); }
    if (P.sibling) { const O = by(P.sibling); if (!O || O.died !== null || civic(P) || civic(O) || O.dynasty.name !== P.dynasty.name) P.sibling = null; else if (!atWar(O.id, P.id) && E.pairs && E.pairs.has(pairKey(O.id, P.id)) && rnd() < 0.1) { const [big, small] = O.pop >= P.pop ? [O, P] : [P, O]; for (const c of small.cl) if (own[c] === small.id) { claim(big, c); big.cl.push(c); } chron(big, T('Dynastic union: on the death of a childless king, {s} passes to {b} and the {d} realm is whole again.', { s: the(small), b: the(big), d: zhN(big.dynasty.name) }), { icon: '💍' }); xevent('union', { P: big, Q: small, how: 'reunion' }); endPolity(small, big, T('reunited with {p}', { p: big.name })); return; } }
    if (P.overlord) { const O = by(P.overlord); if (O && O.died === null && O.cohesion > 0.55 && rnd() < (X.h.absorb.length ? xfold('absorb', 0.12, P, O) : 0.12)) { const n = P.cl.length; for (const c of P.cl) { claim(O, c); O.cl.push(c); } chron(O, T(n === 1 ? '{o} absorbs its vassal {p} (1 province).' : '{o} absorbs its vassal {p} ({n} provinces).', { o: the(O), p: the(P), n }), { icon: '⛓' }); xevent('vassalEnd', { P, O, how: 'absorbed' }); endPolity(P, O, T('absorbed by {p}', { p: O.name })); return; } }
    // nostalgia: a new state at the seat of a fallen empire claims its name
    if (!P.neo && !P.shadow && P.born - S.t < 60 && P.kind !== 'nomad') { const D = E.dark.find(x => d2deg(x.c, P.cap) < 3 && x.t - S.t < 600 && x.id !== P.parent); if (D) { P.neo = true; P.base = D.base; P.shadow = 'nostalgia'; P.name = nameOf(P); chron(P, T('Empire of nostalgia: {p} claims the mantle of the fallen {b} Empire.', { p: the(P), b: zhN(D.base) }), { icon: '🏺' }); xevent('mantle', { P, base: D.base, from: D }); } }
    if (S.t < P.nextAI) aiPolicy(P);
  }
  // how much of each people lives under a state, and for how long: statecraft is learned by generations of living under kings
  function peoplesUnderStates() {
    const inS = {}, tot = {};
    for (let q = 0; q < W.landIdx.length; q++) { const c = W.landIdx[q]; if (!dom[c]) continue; tot[dom[c]] = (tot[dom[c]] || 0) + pop[c]; if (own[c]) inS[dom[c]] = (inS[dom[c]] || 0) + pop[c]; }
    E.dShare = E.dShare || {}; E.dSince = E.dSince || {}; E.dNone = E.dNone || {};
    for (const d of demeMap.values()) {
      const sh = tot[d.id] ? (inS[d.id] || 0) / tot[d.id] : 0; E.dShare[d.id] = sh;
      if (sh >= 0.1 || (inS[d.id] || 0) >= 1e6) { if (E.dSince[d.id] == null) E.dSince[d.id] = S.t; } else E.dSince[d.id] = null;
      if (sh < 0.03) { if (E.dNone[d.id] == null) E.dNone[d.id] = S.t; } else E.dNone[d.id] = null;
      const lv = d.techs.level('states');
      if (E.dSince[d.id] != null && E.dSince[d.id] - S.t >= 150 && lv < 1) {
        d.techs.lv.states = Math.min(1, lv + 0.08);
        if (lv < 0.5 && d.techs.lv.states >= 0.5) { (d.techT = d.techT || {}).states = S.t; d.kDirty = true; S.log('civilization', T('{d} have lived under kings for generations: statecraft becomes part of their culture.', { d: d.name }), d.lat, d.lon, d.id === S.trackedId, '👑'); }
      } else if (E.dNone[d.id] != null && E.dNone[d.id] - S.t >= 600 && lv > 0) {
        d.techs.lv.states = Math.max(0, lv - 0.03);
        if (lv >= 0.5 && d.techs.lv.states < 0.5) { d.kDirty = true; S.log('civilization', T('Centuries without a state: {d} forget the arts of kingship.', { d: d.name }), d.lat, d.lon, d.id === S.trackedId, '🏚'); }
      }
    }
  }
  function statesReq(d) {
    const sh = E.dShare ? E.dShare[d.id] || 0 : 0, since = E.dSince ? E.dSince[d.id] : null;
    if (since != null && since - S.t >= 150) return null;
    return T('Live under a state for generations ({x}% of your people do now)', { x: Math.round(sh * 100) });
  }
  // the language of the rulers seeps into the speech of their subjects (loanwords)
  // crops and herds travel with trade: the ruling peoples of two trading states pass on what suits the other's land, however far
  // apart (maize, potatoes and sweet potatoes into the Old World, wheat and cattle into the New: the Columbian exchange)
  function cropExchange(dtY) {
    if (!S.shareDomesticate) return;
    for (const P of alive()) {
      const R = demeMap.get(P.deme); if (!R || !P.trade) continue;
      for (const t of P.trade) { const Q = by(t.id), Rq = Q && demeMap.get(Q.deme); if (Rq && Rq !== R && rnd() < dtY / 400 * clamp(t.v, 0.1, 1) * (1 + 2 * Math.min(1, (P.fx && P.fx.chains) || 0))) S.shareDomesticate(Rq, R, true); }
    }
  }
  function languages(dtY) {
    for (const P of alive()) {
      const R = demeMap.get(P.deme); if (!R) continue;
      for (const k in P.comp) { if (+k === P.deme || P.comp[k] < 0.1 * P.pop) continue; const Y = demeMap.get(+k); if (Y) Lang.contact(R, Y, Math.min(0.5, 0.06 * dtY / 50 * (P.kind === 'empire' ? 2 : 1))); }
    }
  }
  function capacity() {
    let n = 0;
    for (let q = 0; q < W.landIdx.length; q++) { const c = W.landIdx[q]; if (pop[c] <= 0 || grain[c] < 0.2) continue; if (potential(c, demeMap.get(dom[c])) > 0.35) n++; }
    E.suitable = n; E.kcap = clamp(Math.round(5 + 18 * commonEra() + n / 14), 4, MAXP);
  }
  // the slow work is spread over three consecutive ticks so no single frame pays for all of it
  function slow(stage, dtY) {
    if (stage === 0) { for (const P of alive()) seats(P); pressure(); capacity(); peoplesUnderStates(); xcall('slowEarly', dtY); }
    else if (stage === 1) {
      trade(); imports(); institutions(dtY, E.monthly ? preFactoryIds : otherInstIds); cropExchange(dtY);
      for (const P of alive()) colonialMigration(P, dtY);
      if (HAS_LANG()) languages(dtY);
    }
    else {
      formation(dtY); secondary(dtY); nomads(dtY); if (!E.monthly) treaties(dtY); ventures(dtY); goalCheck(); for (const P of alive()) { P.tradeIncLast = P.tradeIncLast || 0; slowMisc(P, dtY); }
      if (X.h.polSlow.length) for (const P of alive()) xcall('polSlow', P, dtY);
      xcall('slow', dtY); // alliances, recognition, eras... (every ~50 years)
    }
  }

  // ---------------- main tick ----------------
  // the state of an established world without its events: census, borders, economy and the land under government, no crises, wars or
  // expansion (a historical start settles its states with it before play)
  function settle(dtY) {
    census();
    const L = alive();
    E.stT = (E.stT || 0) + 1; pLin.length = 0; pNom.length = 0; pDem.length = 0; for (const P of L) { pLin[P.id] = P.lineage; pNom[P.id] = P.kind === 'nomad'; pDem[P.id] = P.deme; }
    for (const P of L) dijkstra(P);
    for (const P of L) econ(P, dtY);
    E.stT++;
    land(dtY);
    census();
  }
  function tick(dt, monthly = false) {
    E.monthly = monthly;
    if ((!monthly || Number.isInteger(S.t)) && HAS_LANG()) Lang.tick();
    if (!S.farmAge && !alive().length) return; // the state layer sleeps while no one farms and no state stands
    E.acc += dt; E.slowAcc += dt; E.histAcc += dt;
    const coarse = E.acc >= TICK - 1e-8;
    if (!coarse && !monthly) return;
    const coarseYears = E.acc;
    if (coarse) E.acc = 0;
    const dtY = monthly ? dt : coarseYears;
    const t0 = performance.now();
    const pr = E.prof || (E.prof = {}); let tp = t0; const lap = k => { const n = performance.now(); pr[k] = (pr[k] || 0) * 0.9 + (n - tp) * 0.1; tp = n; };
    census();
    lap('census');
    if (E.slowAcc >= SLOW || !E.list.length) {
      if (!E.list.length) { if (E.slowAcc < 25) { E.tick = performance.now() - t0; return; } capacity(); formation(E.slowAcc); E.slowAcc = 0; if (!E.list.length) { E.tick = performance.now() - t0; return; } census(); }
      else { E.slowDt = E.slowAcc; E.slowAcc = 0; E.slowStage = 0; }
    }
    if (E.slowStage != null && E.list.length) { slow(E.slowStage, E.slowDt || SLOW); E.slowStage = E.slowStage >= 2 ? null : E.slowStage + 1; census(); }
    lap('slow');
    const L = alive();
    E.stT = (E.stT || 0) + 1; pLin.length = 0; pNom.length = 0; pDem.length = 0; for (const P of L) { pLin[P.id] = P.lineage; pNom[P.id] = P.kind === 'nomad'; pDem[P.id] = P.deme; }
    for (const P of L) dijkstra(P);
    lap('dijkstra');
    for (const P of L) econ(P, dtY);
    productivity(L, dtY);
    E.stT++;
    lap('econ');
    if (L.some(P => P.mInd > 0 || P.policy.research || il(P, 'computing') > 0)) institutions(dtY, industrialIds);
    if (monthly) institutions(dt, factoryIds);
    relations(dtY);
    if (monthly) { treaties(dt); xcall('month', dt); }
    lap('relations');
    for (const P of L) { if (P.died !== null) continue; P.tradeIncLast = P.tradeInc; }
    if (!coarse) { E.ver++; E.tick = performance.now() - t0; return; }
    for (const P of alive()) subjects(P, coarseYears);
    lap('subjects');
    for (const P of alive()) expand(P, coarseYears);
    flushBlend();
    lap('expand');
    for (const P of alive()) { crises(P, coarseYears); if (P.died === null) refreshKind(P); }
    land(coarseYears);
    lap('crises');
    if (X.h.polTick.length) for (const P of alive()) xcall('polTick', P, coarseYears);
    xcall('tick', coarseYears, monthly);
    X.prof.ticks++;
    lap('ext');
    if (E.histAcc >= 20) {
      E.histAcc = 0;
      let inS = 0, tot = 0; for (const q of W.landIdx) { tot += pop[q]; if (own[q]) inS += pop[q]; }
      for (const P of alive()) { P.hist.push([S.t, Math.round(P.pop), P.cells, +P.legit.toFixed(2), Math.round(P.army)]); if (P.hist.length > 400) P.hist = P.hist.filter((_, i) => i % 2 === 0 || i > 380); }
      E.worldHist.push([S.t, inS, tot, alive().length]); if (E.worldHist.length > 600) E.worldHist = E.worldHist.filter((_, i) => i % 2 === 0);
    }
    if (E.playerId) { const P = by(E.playerId); if (!P || P.died !== null) E.playerId = null; }
    mineCheck();
    E.ver++;
    E.tick = performance.now() - t0;
  }

  // ---------------- treaties ----------------
  // E.pacts[pairKey] = { truce | peace | trade | embargo: the game year (years before 2026) the term runs out }. A truce follows every peace;
  // pacts of peace arise between neighbours on their own, and the player can buy one (dipAct).
  function pactOf(a, b) { return E.pacts[pairKey(a, b)] || null; }
  function pact(a, b, k) { const x = E.pacts[pairKey(a, b)]; return !!(x && x[k] != null && S.t > x[k]); }
  const pIn = (x, k) => !!(x && x[k] != null && S.t > x[k]); // pact() on an already looked-up E.pacts entry
  function setPact(a, b, k, yrs) { const key = pairKey(a, b); (E.pacts[key] = E.pacts[key] || {})[k] = S.t - yrs; E.ver++; xevent('pact', { a, b, k, yrs }); }
  function endPact(a, b, k) { const x = E.pacts[pairKey(a, b)]; if (x) delete x[k]; }
  function treaties(dtY) {
    for (const k in E.pacts) { const x = E.pacts[k]; for (const q in x) if (S.t <= x[q]) delete x[q]; if (!Object.keys(x).length) delete E.pacts[k]; }
    if (!E.pairs) return;
    for (const { a, b } of E.pairs.values()) {
      const A = by(a), B = by(b); if (!A || !B || A.died !== null || B.died !== null || atWar(a, b) || pact(a, b, 'peace')) continue;
      if (A.kind === 'nomad' || B.kind === 'nomad') continue;
      const RA = demeMap.get(A.deme), RB = demeMap.get(B.deme);
      const rate = 0.03 * (A.trade.some(t => t.id === b) ? 2 : 1) * (RA && RB && RA.belief === RB.belief ? 1.5 : 0.7) * (A.policy.frontier === 'forward' || B.policy.frontier === 'forward' ? 0.4 : 1)
        * (1 + il(A, 'embassies') + il(B, 'embassies')) * (A.era || B.era ? 0.3 : 1) * (X.h.treatyRate.length ? xfold('treatyRate', 1, A, B) : 1);
      if (rnd() > 1 - Math.exp(-rate * dtY / 100)) continue;
      const yrs = Math.round((60 + 60 * rnd()) * Math.max(A.fx ? A.fx.pactYrs : 1, B.fx ? B.fx.pactYrs : 1));
      setPact(a, b, 'peace', yrs);
      chron(B.id === E.playerId ? B : A, T('{a} and {b} swear a pact of peace for {y} years.', { a: the(A), b: the(B), y: yrs }), { icon: '🤝', quiet: true });
    }
  }

  // ---------------- diplomacy bought with statecraft (the player's state) ----------------
  // Relations follow from conditions (warPressure, trade, treaties above). The player may also force or break one by spending
  // the statecraft of the state they lead (econ). Every price scales with how far the act runs against those conditions:
  // a war nobody wants, a peace while losing, a treaty with a distant or closed people, the submission of a strong neighbour.
  const pl = () => S.deme(S.trackedId);
  function tpOf() { const d = pl(); return d ? d.CP : 0; }
  function spendTP(n) { const d = pl(); if (!d || d.CP < n) return false; d.CP -= n; S.CP = d.CP; if (d.stGoal) delete d.stGoal; return true; }
  // acts of state are paid from the led state's statecraft; the people's tradition points pay only for acts taken without a state
  // (founding one, raising a rising, funding a national movement) and for the people's own skills and customs
  const plState = () => { const P = E.playerId ? by(E.playerId) : null; return P && P.died === null ? P : null; };
  function statecraftOf() { const P = plState(); return P ? P.statecraft || 0 : 0; }
  function spendStatecraft(n) { const P = plState(); if (!P || !((P.statecraft || 0) >= n)) return false; P.statecraft -= n; const d = pl(); if (d && d.stGoal) delete d.stGoal; E.ver++; return true; }
  // what a literate realm brings into a historical start: the bank a literate people of its size is given (history-starts.js), on the
  // realm's own headcount
  function statecraftSeed(P) { const R = S.deme(P.deme); return R && R.techs.has('writing') ? 300 * Math.sqrt(Math.max(1, P.pop / S.CP_POP)) : 0; }
  function seedStatecraft(P) { P.scSeed = statecraftSeed(P); P.statecraft = Math.max(P.statecraft || 0, P.scSeed); }
  // saving towards an act the people cannot yet afford raises the cap on banked points (sim.js)
  function setGoal(key, cost) { const d = pl(); if (!d) return; if (!key || (d.stGoal && d.stGoal.key === key)) delete d.stGoal; else d.stGoal = { key, cost }; E.ver++; }
  // a goal lapses when its act is no longer possible (the other state fell, the land was taken, the era began), so the cap on banked points drops back
  function goalCheck() {
    const d = pl(); if (!d || !d.stGoal) return;
    const P = by(E.playerId), k = String(d.stGoal.key).split(':');
    let ok = !!P && P.died === null;
    if (ok && k[0] === 'dip') { const Q = by(+k[2]); ok = !!Q && Q.died === null && dipPlans(P, Q).some(x => x.act === k[1]); }
    else if (ok && k[0] === 'exp') ok = !own[+k[1]];
    else if (ok && k[0] === 'era') ok = !P.era;
    else if (ok && k[0] === 'x') ok = xPlans(P, k[3]).some(x => x.key === d.stGoal.key);
    if (!ok) { delete d.stGoal; E.ver++; }
  }
  const dipSize = P => 1 + 0.35 * Math.max(0, Math.log10(Math.max(1, P.pop)) - 5); // a large realm is harder to turn
  // the means: a state whose subjects' ideas come fast can mobilise more, so the same act costs it more statecraft (it stays a choice
  // late in the game, when income comes at thousands per millennium). ×1 below MEANS_REF per 1,000 years. Without a state (founding
  // one, a rising) the guided people's income of tradition points sets it.
  const MEANS_REF = 400;
  function meansRate() { const P = plState(); if (P) return Math.max(0, P.statecraftRate || 0); const d = pl(); return d && d.cpRate > 0 ? d.cpRate : 0; }
  function means() { return clamp(Math.pow(meansRate() / MEANS_REF, 0.6), 1, 4); }
  // ventures in the last VENT_YRS years, paid or not: every new colony still needs garrisons, ships and settlers
  const VENT_YRS = 150;
  const recentVentures = P => (P.vents || []).filter(t => t - S.t < VENT_YRS).length;
  const DIP_COOL = 15;
  function dipPlans(P, Q) {
    const out = [];
    if (!P || !Q || P === Q || P.died !== null || Q.died !== null) return out;
    const pr = E.pairs && E.pairs.get(pairKey(P.id, Q.id)), n = pr ? pr.n : 0;
    const war = atWar(P.id, Q.id), sP = Math.max(1, strength(P)), sQ = Math.max(1, strength(Q)), sz = dipSize(P) * (P.fx ? P.fx.dip : 1) * means();
    const cool = P.dipT != null && P.dipT - S.t < DIP_COOL ? T('your envoys set out {n} years ago; they need {m} more', { n: Math.round(P.dipT - S.t), m: Math.ceil(DIP_COOL - (P.dipT - S.t)) }) : null;
    const add = (act, cost, reason, x) => out.push(Object.assign({ act, cost: Math.max(3, Math.round(cost)), reason: reason || cool, key: 'dip:' + act + ':' + Q.id }, x));
    const p100 = (A, B) => n ? 1 - Math.exp(-warPressure(A, B, n).p * 10) : 0;
    const tr = P.trade.find(t => t.id === Q.id);
    const RP = demeMap.get(P.deme) || S.deme(P.deme), RQ = demeMap.get(Q.deme) || S.deme(Q.deme);
    const weak = Math.pow(clamp(sQ / sP, 0.6, 2.5), 0.5);
    if (war) {
      const sc = sideOf(war, P.id) === 'a' ? war.score : -war.score;
      add('peace', 10 * sz * (1 + 2.5 * Math.max(0, -sc)) * (sc > 0.2 ? 0.6 : 1) * clamp(1.4 - 0.7 * war.exh, 0.5, 1.4) * weak, null, { sc });
      xdip(P, Q, add, { sz, war, n, sP, sQ, cool, weak, sc });
      return out;
    }
    const broken = pact(P.id, Q.id, 'peace') ? 2.5 : pact(P.id, Q.id, 'truce') ? 2 : 1, pw = p100(P, Q);
    add('war', 12 * sz * (1.7 - 1.4 * pw) * (tr ? 1 + 3 * tr.v : 1) * broken * (Q.overlord === P.id ? 1.5 : 1) * (P.deme === Q.deme ? 1.3 : 1), n ? null : T('no shared border: an army cannot reach them'), { oath: broken > 1, p: pw });
    if (pact(P.id, Q.id, 'peace')) add('denounce', 4 * sz, null);
    else add('pact', 8 * sz * (0.6 + 2 * p100(Q, P)) * weak * (RP && RQ && RP.belief !== RQ.belief ? 1.25 : 1) * (P.lineage !== Q.lineage ? 1.2 : 1), null);
    if (pact(P.id, Q.id, 'embargo')) add('lift', 3 * sz, null);
    else if (tr) add('embargo', 4 * sz * (1 + 4 * tr.v), null);
    else { const tp = tradePot(P, Q); add('trade', 6 * sz * Math.pow(0.6 + tp.dd / tp.R, 1.3) * (1.6 - tp.comp) * clamp(1 / tp.open, 0.7, 3), tp.dd > tp.R * 3 ? T('too far for caravans or ships') : null); }
    if (P.overlord === Q.id) add('revolt', 14 * sz * Math.pow(clamp(sQ / sP, 0.5, 4), 0.8) * (0.6 + Q.legit), null);
    else if (Q.overlord === P.id) add('release', 3 * sz, null);
    else if (!P.overlord) {
      const ratio = sP / sQ;
      add('vassal', 26 * sz * Math.pow(2.2 / Math.max(1.3, ratio), 1.4) * (0.6 + 0.8 * Q.legit) * Math.pow(clamp(Q.pop / Math.max(1, P.pop), 0.2, 1.5), 0.5) * (Q.overlord ? 1.5 : 1) / (P.fx ? P.fx.tribute : 1),
        ratio < 1.3 ? T('they are too strong to bow: your strength is ×{x} theirs, and it takes ×1.3', { x: ratio.toFixed(2) }) : !n ? T('no shared border') : null, { ratio });
    }
    xdip(P, Q, add, { sz, war: null, n, sP, sQ, cool, weak });
    return out;
  }
  // modules' acts towards another state: dipPlans(P, Q, add, ctx) calls add(act, cost, reason, extra) like the core; price with
  // ctx.sz (realm size × institutions × the people's means) and pass ctx.cool as the reason while envoys are away, as the core does
  function xdip(P, Q, add, ctx) {
    for (const m of X.h.dipPlans) { try { m.mod.dipPlans(P, Q, (act, cost, reason, x) => add(act, cost, reason, Object.assign({ mod: m.name }, x)), ctx); } catch (e) { xErr(m, 'dipPlans', e); } }
  }
  function dipAct(P, Q, act) {
    if (!P || !Q || P.id !== E.playerId) return false;
    const pln = dipPlans(P, Q).find(x => x.act === act); if (!pln || pln.reason || !spendStatecraft(pln.cost)) return false;
    P.dipT = S.t;
    if (pln.mod) { const m = X.by[pln.mod]; if (m && m.mod.dipAct) try { m.mod.dipAct(P, Q, act, pln); } catch (e) { xErr(m, 'dipAct', e); } E.ver++; return true; }
    const yrs = n => Math.round(n * (P.fx ? P.fx.pactYrs : 1)), sP = Math.max(1, strength(P)), sQ = Math.max(1, strength(Q));
    const v = { p: the(P), q: the(Q) };
    if (act === 'war') { if (pln.oath) { P.legit = Math.max(0.01, P.legit - 0.08); chron(P, T('{p} breaks its sworn peace with {q}: oath-breakers, say the neighbours.', v), { icon: '⚔', quiet: true }); } startWar(P, Q, 'ordered'); }
    else if (act === 'peace') { const w = atWar(P.id, Q.id); if (w && !((w.a === P.id || w.b === P.id) && (w.a === Q.id || w.b === Q.id))) { const x = w.a === P.id || w.b === P.id ? Q.id : P.id; for (const k of ['a', 'b']) w.sides[k] = w.sides[k].filter(i => i !== x); setPact(P.id, Q.id, 'truce', 30); chron(P, T('{p} and {q} make a separate peace.', v), { icon: '🕊', key: true }); } else if (w) { const A = by(w.a), B = by(w.b); peace(w, A, B); E.wars = E.wars.filter(x => x !== w); } } // a co-belligerent (not a leader) leaves the war alone
    else if (act === 'pact') { const y = yrs(120); setPact(P.id, Q.id, 'peace', y); chron(P, T('Envoys of {p} bind {q} to a pact of peace for {y} years.', Object.assign({ y }, v)), { icon: '🤝', key: true }); }
    else if (act === 'denounce') { endPact(P.id, Q.id, 'peace'); P.legit = Math.max(0.01, P.legit - 0.03); chron(P, T('{p} denounces its pact of peace with {q}.', v), { icon: '📜', key: true }); }
    else if (act === 'trade') { setPact(P.id, Q.id, 'trade', yrs(250)); const tp = tradePot(P, Q), x = Math.max(0.25, tp.v); P.trade.push({ id: Q.id, v: x, sea: tp.sea, pact: true }); Q.trade.push({ id: P.id, v: x, sea: tp.sea, pact: true }); chron(P, T('A trade treaty opens the markets of {q} to {p}.', v), { icon: '🐫', key: true }); }
    else if (act === 'embargo') { P.trade = P.trade.filter(t => t.id !== Q.id); Q.trade = Q.trade.filter(t => t.id !== P.id); endPact(P.id, Q.id, 'trade'); setPact(P.id, Q.id, 'embargo', 200); chron(P, T('{p} closes its markets and roads to {q}.', v), { icon: '🚫', key: true }); }
    else if (act === 'lift') { endPact(P.id, Q.id, 'embargo'); chron(P, T('{p} reopens its markets to {q}.', v), { icon: '🐫', key: true }); }
    else if (act === 'vassal') { Q.overlord = P.id; Q.legit = Math.max(0.02, Q.legit - 0.15); P.glory = Math.min(1.5, P.glory + 0.2); chron(P, T('{q} bows to {p} without a battle and pays tribute as a vassal.', v), { icon: '🤝', type: 'conflict', key: true }); Q.log.push({ t: S.t, text: T('{l} becomes a vassal of {w}.', { l: the(Q), w: the(P) }), icon: '⛓', pid: Q.id }); xevent('vassal', { P: Q, O: P, how: 'paid' }); }
    else if (act === 'release') { Q.overlord = null; setPact(P.id, Q.id, 'peace', yrs(60)); chron(P, T('{p} releases {q} from its tribute.', v), { icon: '🕊', key: true }); xevent('vassalEnd', { P: Q, O: P, how: 'released' }); }
    else if (act === 'revolt') { P.overlord = null; P.legit = Math.min(1, P.legit + 0.05); chron(P, T('{p} throws off the overlordship of {q} and pays no more tribute.', v), { icon: '⛓', type: 'conflict', key: true }); xevent('vassalEnd', { P, O: Q, how: 'revolt' }); if (rnd() < clamp(0.3 + 0.3 * (sQ / sP - 1), 0.1, 0.9)) startWar(Q, P, 'revolt'); }
    E.ver++;
    return true;
  }

  // ---------------- expeditions: land beyond the border ----------------
  // Frontier cells next to the border are annexed by ordinary expansion (expand). An expedition goes further: overland
  // through stateless country, or by sea to another shore, and claims the neighbourhood of its landfall. States with settler
  // colonies, fleets and chartered companies send them on their own (ventures), with a chance of failing; the player may pay
  // tradition points for one that arrives (expedition(P, c, true)), priced by distance, sea, the people living there, the
  // state's own drive and overextension.
  const xk = new Float32Array(N), xland = new Float32Array(N), xsea = new Float32Array(N), xg = new Int32Array(N); let xgen = 0, xFor = '', xcells = []; // xcells: every cell of the current field (xg === xgen)
  function seaRange(P) { // cells of water, summed over island hops, that the rulers' ships carry settlers
    const R = demeMap.get(P.deme) || S.deme(P.deme); if (!R) return 0;
    const base = R.techs.level('navigation') >= 0.5 || il(P, 'oceanships') >= 0.5 ? 9 : R.techs.level('boats') >= 0.5 ? 3 : 0; if (!base) return 0;
    return base + (R.techs.level('seatrade') >= 0.5 ? 3 : 0) + 6 * il(P, 'harbours') + 30 * il(P, 'oceanships') + 15 * il(P, 'companies');
  }
  function blueRange(P) { return seaRange(P) ? 55 * il(P, 'oceanships') + 25 * il(P, 'companies') : 0; } // degrees of open ocean a fleet crosses with no islands on the way
  function expField(P) {
    const key = P.id + ':' + E.ver + ':' + P.cl.length; if (key === xFor) return; xFor = key; xgen++; xcells = [];
    const sr = seaRange(P), lr = Math.max(5, (P.reach || 4) * 1.3);
    hs = 0;
    for (const c of P.cl) { if (own[c] !== P.id) continue; if (xg[c] !== xgen) xcells.push(c); xg[c] = xgen; xk[c] = 0; xland[c] = 0; xsea[c] = 0; hpush(c, 0); }
    while (hs) {
      const c = hpop(), k = popK; if (k > xk[c]) continue;
      for (let m = 0; m < 8; m++) {
        const j = W.nb[c * 8 + m]; if (j < 0) break;
        if (!W.land[j] || W.ice[j] || own[j]) continue;
        const st = 0.5 * (mcost[c] + mcost[j]) * stepLen(c, j), nl = xland[c] + st; if (nl > lr) continue;
        const nk = k + st;
        if (xg[j] !== xgen || nk < xk[j]) { if (xg[j] !== xgen) xcells.push(j); xg[j] = xgen; xk[j] = nk; xland[j] = nl; xsea[j] = xsea[c]; hpush(j, nk); }
      }
      if (sr && W.coast[c]) for (let s = W.seaStart[c]; s < W.seaStart[c + 1]; s++) {
        const j = W.seaTo[s]; if (own[j] || W.ice[j]) continue;
        const ns = xsea[c] + W.seaDist[s]; if (ns > sr) continue;
        const nk = k + W.seaDist[s] * 1.2;
        if (xg[j] !== xgen || nk < xk[j]) { if (xg[j] !== xgen) xcells.push(j); xg[j] = xgen; xk[j] = nk; xland[j] = xland[c]; xsea[j] = ns; hpush(j, nk); }
      }
    }
  }
  function expCells(c, r) { // the neighbourhood an expedition claims around its landfall
    const q = [c], cost = new Map([[c, 0]]);
    for (let i = 0; i < q.length; i++) {
      const x = q[i], k = cost.get(x);
      for (let m = 0; m < 8; m++) { const j = W.nb[x * 8 + m]; if (j < 0) break; if (!W.land[j] || W.ice[j] || own[j] || cost.has(j)) continue; const nk = k + 0.5 * (mcost[x] + mcost[j]) * stepLen(x, j); if (nk > r) continue; cost.set(j, nk); q.push(j); }
    }
    return q;
  }
  const MIN_SETTLERS = 25;
  function relocate(d, source, destination, requested) {
    const moved = Math.min(requested, d.dens[source]);
    if (!(moved > 0) || source === destination) return 0;
    d.dens[source] -= moved;
    d.dens[destination] += moved;
    const row = Math.floor(destination / GW);
    if (row < d.r0 || row > d.r1) d.kDirty = true;
    d.r0 = Math.min(d.r0, row); d.r1 = Math.max(d.r1, row);
    return moved;
  }
  function colonialMigration(P, dtY) {
    const colonies = il(P, 'colonies'), R = demeMap.get(P.deme);
    if (!R || colonies < 0.25 || P.kind === 'nomad') return;
    const { source, settlers } = embarkation(P, R);
    if (settlers < MIN_SETTLERS) return;
    const home = S.landmassId(P.cap);
    const sites = P.cl.filter(c => own[c] === P.id && c !== source && c !== P.cap && !W.ice[c] &&
      Number.isFinite(dist[c]) && (P.colonySites?.includes(c) ||
      (dom[c] !== P.deme && d2deg(P.cap, c) > 6 && (S.landmassId(c) !== home || W.region[c] !== W.region[P.cap]))));
    if (!sites.length) return;
    const capacity = S.capacityAt(R, sites);
    const room = c => Math.max(0, capacity[c] - pop[c]);
    sites.sort((a, b) => room(b) - room(a));
    // A single recruitment budget for the whole realm, shared by its best supplied destinations.
    const transport = 1 + 2 * il(P, 'oceanships') + 3 * il(P, 'railways');
    let budget = Math.floor(Math.min(R.dens[source] * 0.05, settlers * transport * colonies * Math.min(2, dtY / 50)));
    const ports = sites.slice(0, 4).filter(c => room(c) >= MIN_SETTLERS);
    if (!ports.length) return;
    // A mixed embarkation port sends households of its resident peoples. Test each group's food capacity separately.
    const passengers = Aarr.filter(d => d.dens[source] >= MIN_SETTLERS);
    const residents = passengers.reduce((n, d) => n + d.dens[source], 0);
    const shares = passengers.map(d => d.dens[source] / residents);
    const space = passengers.map(d => {
      const K = S.capacityAt(d, ports);
      return ports.map(c => Math.max(0, K[c] - pop[c]));
    });
    for (let i = 0; i < ports.length; i++) {
      const c = ports[i], wave = Math.floor(budget / (ports.length - i));
      let arrived = 0;
      for (let j = 0; j < passengers.length; j++) {
        const seats = Math.floor(Math.min(wave * shares[j], space[j][i] - arrived));
        if (seats > 0) arrived += relocate(passengers[j], source, c, seats);
      }
      budget -= arrived;
    }
  }
  function embarkation(P, R) {
    let source = -1, available = 0;
    if (R && R.alive) for (const c of P.cl) {
      if (own[c] === P.id && R.dens[c] > available) { source = c; available = R.dens[c]; }
    }
    return { source, settlers: Math.min(4000, Math.floor(available * 0.03)) };
  }
  function expeditionPlan(P, c) {
    const out = { c, cost: 0, reason: null, cool: false, land: 0, sea: 0, blue: false, cells: [], people: 0, key: 'exp:' + c };
    if (!P || P.died !== null) { out.reason = T('No state'); return out; }
    if (!W.land[c]) { out.reason = T('Open sea'); return out; }
    if (W.ice[c]) { out.reason = T('That land is under ice'); return out; }
    if (own[c] === P.id) { out.reason = T('Already part of your state'); return out; }
    if (own[c]) { const Q = by(own[c]); out.reason = T('Held by {q}: only war takes land from a state', { q: Q ? Q.name : '?' }); return out; }
    expField(P);
    if (xg[c] === xgen) { out.land = xland[c]; out.sea = xsea[c]; }
    else {
      const br = blueRange(P); let best = Infinity;
      if (br > 0 && W.coast[c]) for (const k of P.cl) if (own[k] === P.id && W.coast[k]) { const d = d2deg(k, c); if (d < best) best = d; }
      if (best <= br) { out.sea = best; out.blue = true; }
      else { out.reason = seaRange(P) ? T('Beyond the reach of your roads and ships') : T('Beyond the reach of your roads, and your rulers have no sea-going ships'); return out; }
    }
    const R = demeMap.get(P.deme) || S.deme(P.deme);
    const { source, settlers } = embarkation(P, R);
    out.source = source;
    out.settlers = settlers > 0 ? Math.min(settlers, Math.max(0, Math.floor(S.capacityAt(R, [c])[c] - pop[c]))) : 0;
    if (out.sea && out.settlers < MIN_SETTLERS) { out.reason = T('Too few settlers can establish themselves here'); return out; }
    if (pop[c] < 1 && out.settlers < MIN_SETTLERS) { out.reason = T('Too few settlers can establish themselves here'); return out; }
    out.cells = expCells(c, 1.7); for (const x of out.cells) out.people += pop[x];
    const fx = P.fx || techFx(P), e = expansionDrive(P).e, over = P.m ? P.m.over || 0 : 0;
    const parts = out.parts = {
      distance: 6 + 1.1 * out.land + 0.9 * out.sea,                          // getting there, overland and by sea
      ocean: out.blue ? 1.6 : 1,                                             // open ocean, no islands on the way
      people: 1 + 0.25 * Math.max(0, Math.log10(out.people + 1) - 3.5),      // more people to win over or subdue
      thin: pop[c] / W.area[c] < 1 ? 1.4 : 1,                                // thinly peopled land is costly to hold (Herbst)
      drive: clamp(1.9 - e, 0.7, 1.9),                                       // a state with no push of its own must be pushed
      overextension: 1 + over,
      size: dipSize(P) * (1 + P.cells / 50),                                  // a large realm has more to garrison already
      ventures: 1 + 0.5 * recentVentures(P),                                 // colonies of the last 150 years still need ships, men and money
      institutions: fx.expCost,
      era: P.era ? 0.75 : 1,
      means: means(),                                                        // a people rich in ideas pays more points for the same venture
    };
    let cost = 1; for (const k in parts) cost *= parts[k];
    out.cost = Math.max(5, Math.round(cost));
    // Blue-water range is measured in degrees; the coastal field measures water cells along a route.
    // A fleet equipped for the open ocean pays for the fraction of its sailing range used.
    const seaRisk = out.blue ? 0.14 + 0.40 * out.sea / blueRange(P) : 0.012 * out.sea;
    out.chance = clamp(0.92 - seaRisk - 0.03 * out.land, 0.2, 0.9);
    if (P.expT != null && P.expT - S.t < 25) { out.cool = true; out.reason = T('the last expedition set out {n} years ago; the next can leave in {m}', { n: Math.round(P.expT - S.t), m: Math.ceil(25 - (P.expT - S.t)) }); }
    return out;
  }
  function expedition(P, c, paid) {
    const pln = expeditionPlan(P, c);
    if (paid) { if (P.id !== E.playerId || pln.reason || !spendStatecraft(pln.cost)) return false; }
    else if (pln.reason) return false;
    const R = demeMap.get(P.deme) || S.deme(P.deme);
    let n = 0;
    for (const x of pln.cells) { if (own[x]) continue; claim(P, x); P.cl.push(x); n++; }
    if (!n) return false;
    if (pln.settlers > 0) {
      relocate(R, pln.source, c, pln.settlers);
      P.colonySites = (P.colonySites || []).filter(site => site !== c && own[site] === P.id);
      P.colonySites.push(c);
    }
    P.expT = S.t; P.treasury = Math.max(0, (P.treasury || 0) - 0.3);
    P.vents = (P.vents || []).filter(t => t - S.t < VENT_YRS); P.vents.push(S.t);
    const over = pln.sea > 0, reg = T(W.REGIONS[W.region[c]]); let nm = '';
    if (over) {
      nm = uniqueName(W.region[c], P, 'city'); P.seats.push({ c, name: nm }); P.colonies = (P.colonies || 0) + 1;
      if (!S.places.some(p => p.c === c && !p.ruined)) { const p = { type: 'city', name: nm, lat: W.lat[c], lon: W.lon[c], c, t: S.t, deme: P.deme, lineage: R ? R.lineage : null, ruined: false }; S.places.push(p); S.emit('place', p); }
    }
    chron(P, over ? T(n === 1 ? (paid ? 'Colony: a fleet outfitted by {p} founds {c} in {r} and claims 1 province of land.' : 'Colony: ships from {p} found {c} in {r} and claim 1 province of land.') : paid ? 'Colony: a fleet outfitted by {p} founds {c} in {r} and claims {n} provinces of land.' : 'Colony: ships from {p} found {c} in {r} and claim {n} provinces of land.', { p: the(P), c: zhN(nm), r: reg, n })
      : T(n === 1 ? (paid ? 'Expedition: soldiers and settlers sent by {p} take 1 province of land in {r}.' : 'Expedition: soldiers and settlers from {p} take 1 province of land in {r}.') : paid ? 'Expedition: soldiers and settlers sent by {p} take {n} provinces of land in {r}.' : 'Expedition: soldiers and settlers from {p} take {n} provinces of land in {r}.', { p: the(P), r: reg, n }), { icon: over ? '⛵' : '🚩', c, key: true, big: pln.blue && P.kind === 'empire' });
    xFor = ''; E.ver++;
    return true;
  }
  // coastal land cells in land-index order (rebuilt when the land changes)
  let coastL = null, coastLi = null;
  function coastCells() { if (coastLi !== W.landIdx || !coastL) { coastLi = W.landIdx; const a = []; for (let q = 0; q < coastLi.length; q++) if (W.coast[coastLi[q]]) a.push(coastLi[q]); coastL = Int32Array.from(a); } return coastL; }
  // the most promising destinations: `far` leaves out land right at the border, which ordinary expansion takes
  function expTargets(P, far, shoreChoices) {
    if (!P || P.died !== null) return [];
    expField(P);
    const cand = [];
    const R = demeMap.get(P.deme) || S.deme(P.deme);
    const canSettle = embarkation(P, R).settlers >= MIN_SETTLERS;
    function consider(c, sea, land, blue, discount) {
      if (W.ice[c]) return;
      if (pop[c] < 200 || (canSettle && sea > 0 && pop[c] / W.area[c] < 0.5)) {
        if (canSettle && (sea > 0 || il(P, 'colonies') >= 0.5)) cand.push({ c, sea, land, blue, discount });
        return;
      }
      const v = (pop[c] / W.area[c]) * (grain[c] + 0.3 * hort[c] + 0.2 * herd[c] + 0.05) * (0.25 + terr[c]) / discount;
      if (v > 0.02 || (canSettle && sea > 0)) cand.push({ c, v, sea, land, blue, discount });
    }
    const fc = Int32Array.from(xcells).sort(); // the field's cells in land-index (ascending) order, as a scan of W.landIdx would meet them
    for (let q = 0; q < fc.length; q++) {
      const c = fc[q]; if (own[c] || !W.land[c]) continue;
      if (far && !(xsea[c] > 0 || xland[c] > 3)) continue;
      consider(c, xsea[c], xland[c], false, 1 + xk[c] / 8);
    }
    const br = blueRange(P);
    if (br > 0) {
      const coastal = P.cl.filter(c => own[c] === P.id && W.coast[c]); const step = Math.max(1, Math.floor(coastal.length / 12));
      const mine = coastal.filter((_, i) => i % step === 0);
      const cl = coastCells();
      for (let q = 0; q < cl.length; q++) {
        const c = cl[q]; if (own[c] || xg[c] === xgen) continue;
        const lc = W.lat[c], lo = W.lon[c], cc = W.cosLat[c]; let best = Infinity;
        for (const k of mine) { // lower bounds on d2deg (|Δlat|, and |Δlon| × the smaller cos(lat)) skip ports that cannot be nearer
          const dl = Math.abs(W.lat[k] - lc); if (dl >= best || dl > br) continue;
          const lb = Math.abs((W.lon[k] - lo + 540) % 360 - 180) * Math.min(cc, W.cosLat[k]) * 0.999; if (lb >= best || lb > br) continue;
          const d = d2deg(k, c); if (d < best) best = d;
        }
        if (best > br) continue;
        consider(c, best, 0, true, 1 + best / 12);
      }
    }
    // Compare inhabited and empty landfalls in the same units. A port needs space for arrivals;
    // existing communities also provide a market. Sovereign territory was excluded above.
    let newShore = null;
    const landings = cand.filter(site => site.sea || site.v == null);
    const K = canSettle && landings.length ? S.capacityAt(R, landings.map(site => site.c)) : null;
    const held = new Set(P.cl.filter(c => own[c] === P.id).map(S.landmassId));
    for (const site of landings) {
      const c = site.c, room = K ? K[c] - pop[c] : 0;
      if (room < MIN_SETTLERS) { site.v = 0; continue; }
      const provision = Math.log1p(room / 200) * (0.25 + terr[c]) / site.discount;
      if (site.v == null) site.v = provision;
      if (!site.sea || !W.coast[c] || held.has(S.landmassId(c))) continue;
      const hinterland = Math.min(1, S.landmassArea(c) / 200000);
      const market = Math.min(1, Math.log1p(pop[c] / 100) / 5);
      site.shoreValue = provision * (1 + market) * (0.2 + 0.8 * hinterland);
      if (!newShore || site.shoreValue > newShore.shoreValue) newShore = site;
    }
    cand.sort((a, b) => b.v - a.v);
    if (newShore) {
      // Represent each stretch of coast once. Long, finely gridded coasts would otherwise
      // receive many more tickets than an equally promising shorter coast.
      if (shoreChoices && br > 0) {
        const competitive = landings.filter(site => site.shoreValue >= 0.70 * newShore.shoreValue);
        competitive.sort((a, b) => b.shoreValue - a.shoreValue);
        for (const site of competitive) {
          if (shoreChoices.some(other => d2deg(other.c, site.c) < 8)) continue;
          shoreChoices.push(site);
          if (shoreChoices.length >= 6) break;
        }
      }
      newShore.newShore = true;
      cand.splice(cand.indexOf(newShore), 1);
      const first = cand[0];
      cand.splice(first && first.v > newShore.v && d2deg(first.c, newShore.c) >= 5 ? 1 : 0, 0, newShore);
    }
    const out = [];
    for (const x of cand) {
      if (!(x.v > 0)) continue;
      if (out.some(o => d2deg(o.c, x.c) < 5)) continue;
      out.push(x);
      if (out.length >= 6) break;
    }
    return out;
  }
  // colonial ventures set out on their own, for every state alike: rare without the institutions, common with them
  function ventureRate(P) {
    if (P.kind === 'nomad' || P.cells < 6 || !P.fx) return 0;
    const over = P.m ? P.m.over || 0 : 0;
    const fleets = P.coastShare > 0 ? il(P, 'oceanships') * (0.22 + 0.25 * il(P, 'companies')) : 0;
    return (0.06 + fleets) * Math.min(1.5, P.drive || 0) * P.fx.colonise * (P.era ? 2 : 1) * (1 - clamp(over * 2, 0, 0.9));
  }
  function ventures(dtY) {
    for (const P of alive()) {
      const rate = P.ventureRate = ventureRate(P); // per century
      if (!rate || (P.expT != null && P.expT - S.t < 50)) continue;
      if (rnd() > 1 - Math.exp(-rate * dtY / 100)) continue;
      const shoreChoices = [];
      const targets = expTargets(P, true, shoreChoices);
      const shore = targets.find(site => site.newShore);
      let tg = targets[0];
      if (!tg) continue;
      if (shore) {
        const roll = rnd(), share = tg === shore ? 1 : il(P, 'oceanships') * 0.65;
        if (roll < share) {
          tg = shore;
          // Conditional on sailing for a new shore, weight the prospects by their settlement scores.
          // Reuse the expedition draw so opening the target list never advances the simulation RNG.
          let ticket = roll / share * shoreChoices.reduce((sum, site) => sum + site.shoreValue, 0);
          for (const site of shoreChoices) {
            ticket -= site.shoreValue;
            if (ticket < 0) { tg = site; break; }
          }
        }
      }
      const pln = expeditionPlan(P, tg.c); if (pln.reason && !pln.cool) continue;
      if (rnd() < pln.chance) expedition(P, tg.c, false);
      else { P.expT = S.t; chron(P, T('An expedition from {p} towards {r} is lost.', { p: the(P), r: T(W.REGIONS[W.region[tg.c]]) }), { icon: '⛵', quiet: true }); }
    }
  }

  // ---------------- expansionist eras ----------------
  // Now and then everything lines up (a solid elite, an able ruler, victories, a full treasury, crowded land) and a state turns
  // outward for a few generations. It ends with a weak heir, a defeat, a crisis or simply time; what it took may not hold.
  function eraFit(P) {
    const age = P.dynasty ? P.dynasty.from - S.t : 0, armyR = armyEq(P) / Math.max(1, P.pop * (P.kind === 'nomad' ? 0.05 : 0.011));
    const parts = {
      asabiyya: 0.9 * (P.asab - 0.45), ruler: P.ruler ? 0.6 * (P.ruler.able - 0.5) : 0, legitimacy: 0.5 * (P.legit - 0.5),
      victories: 0.25 * clamp(P.glory, 0, 1), treasury: 0.08 * Math.min(2, P.treasury || 0), army: 0.15 * (clamp(armyR, 0, 2) - 1),
      landHunger: 0.4 * clamp((P.prs || 0) - 0.85, 0, 0.4), overextension: -0.6 * (P.m ? P.m.over || 0 : 0), dynasty: age < 150 ? 0.08 : -0.05,
      factions: -0.3 * P.elite, crisis: -0.5 * clamp(P.shock + P.succCrisis, 0, 1),
    };
    let fit = 0; for (const k in parts) fit += parts[k];
    return { fit, parts };
  }
  const RALLY_TO = 0.6, RALLY_V = 0.012, RALLY_YRS = 40; // a proclaimed age pulls asabiyya towards RALLY_TO at RALLY_V a year for RALLY_YRS years
  const ERA_REST = 150, ERA_BAR = 0.45; // years before the next can begin; how well conditions must line up before one begins on its own
  // provinces that ordinary expansion would take at the border over `yrs` years with drive `e` (the same odds as expand())
  function expectGain(P, e, yrs) {
    if (!P.frontier || !P.frontier.length || e <= 0) return 0;
    const late = commonEra(), mobility = 1 + late * (2 + P.roads + P.bureau);
    let n = 0;
    for (const f of P.frontier) {
      if (own[f] || !W.land[f]) continue;
      let dm = Infinity; for (let m = 0; m < 8; m++) { const j = W.nb[f * 8 + m]; if (j < 0) break; if (own[j] === P.id && dist[j] < dm) dm = dist[j]; }
      if (dm === Infinity) continue;
      n += 1 - Math.exp(-frontierRate(P, f, dm + mcost[f], e, late) * mobility * yrs);
    }
    return Math.min(n, Math.ceil(Math.max(2, Math.ceil(P.cells * 0.06)) * mobility) * yrs / TICK);
  }
  // what a proclaimed age would do: the rally lifts asabiyya over its first decades, the era multiplies the drive
  function eraEffect(P, yrs) {
    const now = expansionDrive(P), a0 = P.asab, aR = a0 + (RALLY_TO - a0 > 0 ? (RALLY_TO - a0) * (1 - Math.exp(-RALLY_V * RALLY_YRS)) : 0) * 0.6; // mean lift over the era
    const eEra = now.e / (P.era ? 1.7 : 1) * 1.7 * (aR / Math.max(0.01, a0)), base = expectGain(P, now.e, yrs), withE = expectGain(P, eEra, yrs);
    return { yrs, base, gain: withE, extra: Math.max(0, withE - base), eNow: now.e, eEra, asab: aR };
  }
  function eraPlan(P) {
    const { fit, parts } = eraFit(P), out = { fit, parts, cost: 0, reason: null, key: 'era' };
    const yrs = Math.round(60 + 40 * clamp(fit, 0, 1)), fxE = out.effect = eraEffect(P, yrs);
    // the price follows how well conditions favour it (fit) and how much it would actually take: a proclamation that can win
    // little land is cheap, one that would double the realm is dear
    const ref = Math.max(3, 0.15 * P.cells);
    out.effF = clamp(Math.sqrt((fxE.extra + 0.5) / ref), 0.4, 1.8);
    out.meansF = means();
    out.cost = Math.max(8, Math.round(22 * dipSize(P) * Math.pow(1.6 - clamp(fit, -0.4, 1.1), 1.6) * out.effF * out.meansF));
    out.rate = fit > ERA_BAR ? 1 - Math.exp(-0.008 * Math.pow(fit - ERA_BAR, 1.5) * 100) : 0; // chance per century that one begins on its own
    if (P.era) out.reason = T('an age of expansion is already under way');
    else if (P.eraEnd != null && P.eraEnd - S.t < ERA_REST) out.reason = T('the last age of expansion ended {n} years ago; the realm needs {m} more to recover', { n: Math.round(P.eraEnd - S.t), m: Math.ceil(ERA_REST - (P.eraEnd - S.t)) });
    return out;
  }
  function eraStart(P, paid) {
    const f = eraFit(P).fit;
    if (paid) { const pln = eraPlan(P); if (P.id !== E.playerId || pln.reason || !spendStatecraft(pln.cost)) return false; }
    const yrs = Math.round(paid ? 60 + 40 * clamp(f, 0, 1) : 50 + 90 * rnd());
    P.era = { from: S.t, until: S.t - yrs, paid: !!paid };
    if (paid) P.rally = { v: RALLY_V, until: S.t - RALLY_YRS }; xevent('expansionAge', { P, on: true, paid: !!paid }); // heralds, feasts and a holy cause: the court and the war-bands close ranks for a generation
    chron(P, T('An age of expansion: under {r}, {p} turns its armies and settlers outward.', { r: P.ruler ? zhRuler(P.ruler.name) : T('its rulers'), p: the(P) }), { icon: '🚩', key: true, big: P.kind === 'empire' && rnd() < 0.5 });
    E.ver++;
    return true;
  }
  function endEra(P, silent) {
    if (!P.era) return;
    (P.eras = P.eras || []).push([P.era.from, S.t]); if (P.eras.length > 12) P.eras.shift();
    P.era = null; P.eraEnd = S.t; xevent('expansionAge', { P, on: false });
    if (!silent) chron(P, T('The age of expansion of {p} is over.', { p: the(P) }), { icon: '🚩', quiet: true });
    E.ver++;
  }
  function eraTick(P, dtY) {
    if (P.era) { if (S.t <= P.era.until || P.legit < 0.25 || P.stress > 1) endEra(P); return; }
    if (P.cells < 4 || (P.eraEnd != null && P.eraEnd - S.t < ERA_REST)) return;
    const f = eraFit(P).fit;
    if (f > ERA_BAR && rnd() < 1 - Math.exp(-0.008 * Math.pow(f - ERA_BAR, 1.5) * dtY)) eraStart(P, false);
  }

  // where a people's first state is likeliest, and how much a neighbouring state hastens it (for the "No state yet" panel)
  function formationOutlook(d) {
    if (!d || !d.dens) return null;
    let best = -1, bv = 0;
    for (let q = W.rowStart[d.r0]; q < W.rowStart[d.r1 + 1]; q++) { const c = W.landIdx[q]; if (!(d.dens[c] > 0) || own[c] || dom[c] !== d.id || grain[c] < 0.2) continue; const fp = potential(c, d); if (fp > bv) { bv = fp; best = c; } }
    if (best < 0) return { c: -1, potential: 0, f: 1, near: 0, who: null, room: room() };
    const cg = contagion(best);
    return { c: best, potential: bv, f: cg.f, near: cg.near, who: cg.who, room: room() };
  }

  // ---------------- player ----------------
  function candidates(demeId) {
    const id = demeId != null ? demeId : S.trackedId;
    return alive().filter(P => P.deme === id || P.founderDeme === id).sort((a, b) => b.pop - a.pop);
  }
  // states ruled by any of the player's peoples (d.pl: the guided group, its split-offs, colonies and hybrids), largest first
  const isMine = P => { const R = demeMap.get(P.deme) || S.deme(P.deme); return !!(R && R.pl); };
  function kin() { return alive().filter(isMine).sort((a, b) => b.pop - a.pop); }
  const canLead = P => !!P && P.died === null && (P.deme === S.trackedId || P.founderDeme === S.trackedId || isMine(P));
  // lead a state: if another of your groups rules it, you now guide that group (and use its tradition points)
  function lead(id) {
    const P = by(id); if (!canLead(P)) return false;
    if (P.deme !== S.trackedId && P.founderDeme !== S.trackedId) { const R = S.deme(P.deme); if (!R || !R.alive) return false; S.track(R.id); }
    return setPlayer(id);
  }
  // your people found a state while you lead none: say so once (a modal in states-ui.js), then in the chronicle
  function mineCheck() {
    if (E.playerId) { for (const P of alive()) P.plSeen = true; return; }
    const fresh = alive().filter(P => !P.plSeen && isMine(P));
    for (const P of alive()) P.plSeen = true;
    if (!fresh.length) return;
    const P = fresh.sort((a, b) => (b.deme === S.trackedId) - (a.deme === S.trackedId) || b.pop - a.pop)[0], R = S.deme(P.deme);
    S.log('civilization', T(R && R.id === S.trackedId ? 'Your people found a state: {p}. Lead it from the 🏛 State window.' : 'Your people, the {d}, found a state: {p}. Lead it from the 🏛 State window.', { p: P.name, d: R ? R.name : '?' }), W.lat[P.cap], W.lon[P.cap], true, '🏛');
    emit('mineFounded', { P, first: !E.plOffered, guided: P.deme === S.trackedId, all: fresh });
  }
  function setPlayer(id) {
    const P = by(id); if (!P || P.died !== null) { E.playerId = null; emit('player'); return false; }
    E.playerId = id; emit('player', P);
    chron(P, T('You now guide {p}.', { p: the(P) }), { icon: '🏛' });
    return true;
  }
  function setPolicy(id, patch) {
    const P = by(id); if (!P || P.died !== null || id !== E.playerId) return false;
    if (patch.faithPolicy !== undefined) {
      if (!States.faiths?.setReligiousPolicy(P,patch.faithPolicy)) return false;
      E.ver++; return true;
    }
    if (patch.succession && civic(P) && patch.succession !== 'elective') return false;
    if (patch.research !== undefined) {
      const id = patch.research;
      if (id && (!informationSet.has(id) || !canResearch(P, S.deme(P.deme)) || il(P, id) >= 1)) return false;
      if (id) { if (P.policy.research !== id) P.researchSince = S.t; P.policy.research = id; (P.pursue ??= {})[id] = true; } else delete P.policy.research;
      E.ver++; return true;
    }
    if (patch.pursue) {
      P.pursue = Object.assign(P.pursue || {}, patch.pursue);
      if (P.pursue[P.policy.research] === false) delete P.policy.research;
      E.ver++; return true;
    }
    if (patch.budget) { const b = Object.assign({}, P.policy.budget, patch.budget); const t = Object.values(b).reduce((a, x) => a + Math.max(0, x), 0) || 1; for (const k in b) b[k] = Math.max(0, b[k]) / t; P.policy.budget = b; }
    for (const k of ['tax', 'frontier', 'religion', 'subjects', 'succession']) if (patch[k] !== undefined) P.policy[k] = k === 'tax' ? clamp(+patch[k], 0.05, 0.45) : patch[k];
    E.ver++;
    return true;
  }
  // meters for the realm panel: every lever's effect shows up here as a driver, never as an order
  function outlook(P) {
    if (!P || P.died !== null) return null;
    const ex = expansionDrive(P);
    let war = { p: 0, parts: {} }, rival = null;
    if (E.pairs) for (const { a, b, n } of E.pairs.values()) {
      if (a !== P.id && b !== P.id) continue; const Q = by(a === P.id ? b : a); if (!Q || Q.died !== null || atWar(P.id, Q.id)) continue;
      const w1 = warPressure(P, Q, n), w2 = warPressure(Q, P, n);
      const w = w1.p >= w2.p ? Object.assign({ dir: 'out' }, w1) : Object.assign({ dir: 'in' }, w2);
      if (w.p > war.p) { war = w; rival = Q; }
    }
    const sec = P.cells >= 6 ? 1 - Math.exp(-0.03 * Math.pow(Math.max(0, P.stress - 0.72), 1.4) * 100) : 0;
    return {
      expansion: { v: clamp(ex.e / 1.5, 0, 1), parts: ex.parts },
      war: { v: clamp(1 - Math.exp(-war.p * 10), 0, 1), parts: war.parts, rival, dir: war.dir },
      secession: { v: sec, stress: P.stress, fault: P.fault, tension: P.tension },
      nomads: { v: P.m ? P.m.nomad || 0 : 0, raids: P.raidLoss, tribute: P.tribOut },
      flight: { v: clamp((P.fledRate || 0) / Math.max(1, P.pop) * 300, 0, 1), rate: P.fledRate || 0 },
      famine: { v: clamp(P.granary / 4, 0, 1), years: P.granary },
      assimilation: { v: clamp((P.asmRate || 0) / Math.max(1, P.pop) * 500, 0, 1), rate: P.asmRate || 0 },
      legit: P.legParts, cohesion: P.cohParts,
    };
  }

  // ---------------- save / load ----------------
  function serialize() {
    const strip = P => { const o = {}; for (const k in P) if (k !== 'cl' && k !== 'front' && k !== 'frontier' && k !== 'pressCells' && k !== 'led' && k !== 'fx' && !X.transient.has(k)) o[k] = P[k]; o.bio = Array.from(P.bio); return o; };
    const ext = {}; for (const m of X.mods) if (m.on && m.mod.serialize) try { ext[m.name] = m.mod.serialize(); } catch (e) { xErr(m, 'serialize', e); }
    return { v: 1, list: E.list.map(strip), nextId: E.nextId, events: E.events.slice(-300), wars: E.wars, acc: E.acc, slowAcc: E.slowAcc, slowStage: E.slowStage, slowDt: E.slowDt, histAcc: E.histAcc, firstT: E.firstT, playerId: E.playerId, plOffered: !!E.plOffered, plNever: !!E.plNever,
      names: [...E.names], hue: E.hue, kcap: E.kcap, pacts: E.pacts || {}, dShare: E.dShare || {}, dSince: E.dSince || {}, dNone: E.dNone || {}, worldHist: E.worldHist, dark: E.dark, tradeSeen: E.tradeSeen ? [...E.tradeSeen] : [], own: own.slice(), scar: scar.slice(), faithC: faithC.slice(), lang: HAS_LANG() ? Lang.serialize() : null, leg: leg.slice(), assim: assim.slice(), ownT: ownT.slice(), prevOwn: prevOwn.slice(), ext };
  }
  function deserialize(o) {
    reset();
    if (HAS_LANG()) Lang.deserialize(o && o.lang);
    if (!o) { emit('loaded'); return; }
    const D = { elite: 0.1, glory: 0, succCrisis: 0, shock: 0, fled: 0, captives: 0, assimilated: 0, vultureGain: 0, peak: 0, peakCells: 0, tradeInc: 0, tribIn: 0, tribOut: 0, raidIn: 0, raidLoss: 0, wallCost: 0, reigns: 0, trade: [], imports: [], hist: [], log: [], dynasties: [], seats: [] };
    for (const P of o.list) for (const k in D) if (P[k] === undefined || (typeof D[k] === 'number' && !isFinite(P[k]))) P[k] = Array.isArray(D[k]) ? [] : D[k];
    E.list = o.list.map(P => Object.assign(P, { cl: [], front: new Map(), frontier: [], pressCells: [], bio: Float32Array.from(P.bio || new Array(16).fill(0)) }));
    E.byId = new Map(E.list.map(P => [P.id, P])); aliveDirty();
    for (const P of E.list) if (!P.flag) P.flag = genFlag(P, null);
    const australia = E.list.find(p => p.histId === 'Australia' && !p.colorCustom && p.css === '#b9a55f');
    if (australia && typeof HistoryStarts !== 'undefined') {
      australia.css = HistoryStarts.START['1950'].states.find(s => s.n === 'Australia').color;
      australia.color = unhex(australia.css);
    }
    for (const P of E.list) { P.plSeen = true; if (P.treasury == null) P.treasury = 0.3; if (!P.eras) P.eras = []; if (P.era === undefined) P.era = null; delete P.led; delete P.fx; xPolDefaults(P); }
    for (const P of E.list) if (!P.inst) { P.inst = {}; P.pursue = {}; const R = S.deme(P.deme); if (R) for (const id of INST_IDS) if (R.techs.level(id) >= 0.5) P.inst[id] = 0.8; }
    Object.assign(E, { nextId: o.nextId, events: o.events || [], wars: o.wars || [], acc: o.acc || 0, slowAcc: o.slowAcc ?? SLOW, slowStage: o.slowStage ?? null, slowDt: o.slowDt || 0, histAcc: o.histAcc || 0, firstT: o.firstT, playerId: o.playerId, plOffered: o.plOffered != null ? !!o.plOffered : o.firstT != null, plNever: !!o.plNever, names: new Set(o.names || []), hue: o.hue || 0.1, kcap: o.kcap || 6, dShare: o.dShare || {}, dSince: o.dSince || {}, dNone: o.dNone || {}, worldHist: o.worldHist || [], dark: o.dark || [], tradeSeen: new Set(o.tradeSeen || []), pacts: o.pacts || {} });
    for (const w of E.wars) sidesOf(w); // older saves: two-sided wars
    own.set(o.own); leg.set(o.leg); if (o.scar) scar.set(o.scar); if (o.faithC) faithC.set(o.faithC); assim.set(o.assim); if (o.ownT) ownT.set(o.ownT); if (o.prevOwn) prevOwn.set(o.prevOwn);
    E.terrKey = '';
    census();
    pLin.length = 0; pNom.length = 0; pDem.length = 0; for (const P of alive()) { pLin[P.id] = P.lineage; pNom[P.id] = P.kind === 'nomad'; pDem[P.id] = P.deme; }
    for (const P of alive()) { dijkstra(P); econ(P, 0.01, false); seats(P); }
    { // older saves: acts of state were paid from the guided people's tradition points; the led state starts with its share of them
      const P = plState(), d = pl();
      if (P && P.statecraft == null) P.statecraft = d ? Math.max(0, d.CP) * clamp((P.comp?.[d.id] || 0) / Math.max(1, d.total), 0, 1) : 0; }
    pressure();
    land(0.01);
    for (const m of X.mods) if (m.on && m.mod.deserialize) try { m.mod.deserialize(o.ext ? o.ext[m.name] : undefined); } catch (e) { xErr(m, 'deserialize', e); } // undefined: an older save
    E.ver++;
    emit('loaded');
  }

  return {
    FUTURE_STRONG_YEARS, effectiveInst, informationIds, canResearch, researchSource, needsFoundations, researchKnowledgeRate, institutionEffort, discoveryYears, buildYears, projectCost,
    kfarm, kmed, kschool, kpub, kurb, kwealth, klong, kgen, kcea, realmDemo, wealthProd, modernFarm, kmul, gran, recordCrisisLoss, statesOn: true, statesReq, GOV, civic, INST_LOAD, HEAD, STD, instCost, ledger, advance, zhN, zhRuler,
    pact, pactOf, dipPlans, dipAct, rename, expeditionPlan, expedition, expTargets, seaRange, blueRange, eraFit, eraPlan, eraStart, formationOutlook, contagion, tpOf, setGoal, statecraftOf, spendStatecraft, seedStatecraft, meansRate, STATECRAFT_YRS,
    E, tick, settle, reset, serialize, deserialize, on, emit, alive, by, candidates, implementationNeeds, kin, canLead, lead, means, MEANS_REF, recentVentures, eraEffect, rulerAge, setPlayer, setPolicy, outlook, strength, warPressure, expansionDrive, atWar, reachF,
    fields: { circ, kmul, scar, faithC, BKEYS, own, pop, dom, grain, hort, herd, terr, leg, dist, press, pressBy, assim, burden, prov, rough },
    get playerId() { return E.playerId; }, get ver() { return E.ver; }, get started() { return E.firstT !== null; },
    fmtN, nameOf, hex, found, setFlag, setColor, genFlag, chargeOptions, TINCT, DIVS, CHARGES, techFx, secede, collapse, census, d2deg, DEF_POLICY,
    potential, uniqueName, newRuler, newDynasty, // govern: founding push, chiefdoms, revolutions, elected magistrates
    leanArmy, milDrag, // modern: a regime's lean towards the army; the military burden on growth
    // for extension modules (docs/states-ext-api.md)
    ext, chron, the, pairKey, subPolOf, warHas, sideOf, sidesOf, warsOf, startWar, spendTP, dipSize, cultDist, lvR, il, endPolity, claim, setPact, endPact, kcap, MAXP, TICK, SLOW,
    price: (P, base) => base * dipSize(P) * (P.fx ? P.fx.dip : 1) * means(), // what an act of state costs the player, before the act's own condition factors
  };
})();

