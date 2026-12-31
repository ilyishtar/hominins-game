// =====================================================================
// P6: Trade networks (docs/state-phase-fantasies.md fantasies 10, 26, 27, 29; contract docs/states-ext-api.md).
//  (a) goods: grain, metals, timber, horses, spices & ivory, silk & fine wares, slaves. Each polity's supply and demand
//      follow its land (biome, ore, forest, steppe, the tropics), its skills and institutions, its captives and its elite.
//  (b) a network: polities are nodes; borders, sea lanes (water paths found on the grid and cached), trade treaties and
//      trading posts are edges. Goods flow from exporters to importers along the cheapest path (gravity model), so
//      intermediaries carry other people's trade and take a margin: entrepôts and middlemen (the Silk Road effect).
//  (c) chokepoints: straits, isthmuses and passes found once on the grid. Whoever holds the shore tolls the transit.
//  (d) fleets: a stock funded from the army head by a naval policy; it secures lanes against piracy, blockades and seizes
//      chokepoints in war, and weighs in wars between coastal states.
//  (e) core and periphery: who captures the value of the flows (transit, tolls, processing) and who only ships raw goods;
//      periphery extraction raises the burden on the land that produces for export.
//  (f) dependency: per polity, the share of its food, strategic goods, luxuries and revenue that comes from or through each
//      partner, and a 'routeBroken' event when war, collapse, embargo or blockade cut it (read by the shocks pillar, P13).
// API: States.trade (see the end of this file and docs/states-ext-api.md §16).
// =====================================================================
'use strict';

(() => {
  if (typeof States === 'undefined' || !States.ext) return;
  const ST = States, S = Sim, W = World, E = ST.E, F = ST.fields;
  const T = window.T || ((s, v) => v ? s.replace(/\{(\w+)\}/g, (m, k) => v[k] != null ? v[k] : m) : s);
  // details on one line: English "head (a, b)" and "a, b", Chinese middle dots (window.DETAILS / window.SEQ, js/i18n.js)
  const SEQm = (...a) => (typeof window !== 'undefined' && window.SEQ) ? window.SEQ(...a) : a.flat(Infinity).filter(x => x != null && x !== false && x !== '').join(', ');
  const DETm = (h, ...a) => { if (typeof window !== 'undefined' && window.DETAILS) return window.DETAILS(h, ...a); const p = a.flat(Infinity).filter(x => x != null && x !== false && x !== ''); return p.length ? h + ' (' + p.join(', ') + ')' : h; };
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
  const P10 = [1, 10, 100, 1e3, 1e4], rd = (x, k) => Math.round(x * P10[k]) / P10[k];
  const by = id => ST.by(id), live = P => !!P && P.died === null;
  const GW = W.GW, GH = W.GH, N = W.N;
  const lv = (P, k) => ST.lvR(P, k), il = (P, k) => ST.il(P, k);

  // ---------------- goods ----------------
  // w: value per unit of surplus; L: how far (cost in degrees) it pays to carry it; cls: food | strat | lux (dependency classes)
  const GOODS = [
    { id: 'grain', ic: '🌾', n: 'grain', w: 1.0, L: 12, cls: 0, raw: 1 },
    { id: 'metal', ic: '⛏', n: 'metals', w: 0.9, L: 22, cls: 1, raw: 1 },
    { id: 'timber', ic: '🪵', n: 'timber', w: 0.6, L: 14, cls: 1, raw: 1 },
    { id: 'horses', ic: '🐎', n: 'horses', w: 0.7, L: 22, cls: 1, raw: 1 },
    { id: 'spice', ic: '🌶', n: 'spices & ivory', w: 1.2, L: 60, cls: 2, raw: 1 },
    { id: 'silk', ic: '🧵', n: 'silk & fine wares', w: 1.3, L: 70, cls: 2, raw: 0 },
    { id: 'slaves', ic: '⛓', n: 'slaves', w: 0.8, L: 24, cls: 1, raw: 1 },
  ];
  const NG = GOODS.length, CLS = ['food', 'strat', 'lux'];
  const K_VOL = 0.22;    // share of a realm's revenue that a full surplus (or deficit) of one good is worth
  const HOP = 3;         // extra cost (degrees) of passing through another realm's markets and customs
  const MARGIN = 0.06;   // a middleman's base margin on what passes through
  const TOLL = 0.04;     // a chokepoint holder's base toll on transit
  const opts = { brokenLegit: true }; // the shocks pillar may switch off this module's own legitimacy term for broken trade

  // ---------------- module state ----------------
  let posts = [], nextPost = 1;      // trading posts: { id, by, c, t, host (last known) }
  let blk = {};                      // blockades: { [pid]: { by, t, paid } }, while the war lasts
  let chT = {};                      // chokepoint traffic and holders, by cell: { v, h: [[pid, share]], name, since }
  let edges = [];                    // edges carrying goods at the last slow tick: { a, b, m: 0 land | 1 sea | 2 post | 3 treaty, v, pts }
  let flows = [];                    // the greatest flows: { g, i, j, f, via }
  let G = { vol: 0, long: 0, ocean: 0, spheres: 0, oSpheres: 0, rev: 1, t: null };
  let hist = [];                     // [t, world volume / revenue]
  let breaks = [];                   // recent broken routes: { t, pid, why, via, loss }
  let seeded = false;
  // transient
  let chokes = [], chokeAt = null, chokeKey = '', bridge = null, basin = null;
  const seaCache = new Map();
  let firstSlow = true;

  const prof = { bfs: 0, det: 0, edges: 0, dij: 0, flows: 0, store: 0, n: 0, astar: 0 };
  // ---------------- chokepoints: detected once per coastline ----------------
  const cellXY = (x, y) => y < 0 || y >= GH ? -1 : y * GW + ((x % GW) + GW) % GW;
  const cellAt = (lat, lon) => cellXY(Math.floor(lon + 180), Math.floor(90 - lat));
  const DIRS = [[1, 0], [0, 1], [1, 1], [1, -1]];
  const bfsQ = new Int16Array(400), bfsL = new Uint8Array(400);
  // from a, through cells whose mask is set, inside a (2R+1)² window around c0, never entering blocked cells: [reached b?, count]
  function wbfs(c0, a, b, mask, blocked, R) {
    prof.bfs++; const x0 = c0 % GW, y0 = (c0 / GW) | 0, S2 = 2 * R + 1;
    const loc = c => { const y = ((c / GW) | 0) - y0; let x = c % GW - x0; if (x > GW / 2) x -= GW; else if (x < -GW / 2) x += GW; return Math.abs(x) > R || Math.abs(y) > R ? -1 : (y + R) * S2 + x + R; };
    for (let dy = -R, i = 0; dy <= R; dy++) for (let dx = -R; dx <= R; dx++, i++) { const j = cellXY(x0 + dx, y0 + dy); bfsL[i] = j >= 0 && mask[j] ? 1 : 0; }
    for (const k of blocked) { const l = loc(k); if (l >= 0) bfsL[l] = 0; }
    const la = loc(a), lb = b >= 0 ? loc(b) : -1; if (la < 0) return [false, 0];
    let qh = 0, qt = 0; bfsQ[qt++] = la; bfsL[la] = 0;
    while (qh < qt) {
      const l = bfsQ[qh++], ly = (l / S2) | 0, lx = l - ly * S2;
      for (let dy = -1; dy <= 1; dy++) { const yy = ly + dy; if (yy < 0 || yy >= S2) continue;
        for (let dx = -1; dx <= 1; dx++) { const xx = lx + dx; if (xx < 0 || xx >= S2) continue; const m = yy * S2 + xx; if (!bfsL[m]) continue; if (m === lb) return [true, qt]; bfsL[m] = 0; bfsQ[qt++] = m; } }
    }
    return [false, qt];
  }
  function detect() {
    const key = String(W.landVersion);
    if (key === chokeKey && chokeAt) return;
    chokeKey = key; chokes = []; chokeAt = new Int16Array(N).fill(-1);
    seaCache.clear(); // cached lanes hold indices into the old chokepoint list, and were charted along the old coastline
    const land = W.land, elev = W.elev, bio = W.biome;
    const Wm = new Uint8Array(N), Lm = new Uint8Array(N), Bm = new Uint8Array(N), Om = new Uint8Array(N);
    for (let c = 0; c < N; c++) { if (!land[c]) { Wm[c] = bio[c] !== 15 ? 1 : 0; continue; } Lm[c] = 1; if (elev[c] > 2000 || bio[c] === 9 || bio[c] === 1 || bio[c] === 14) Bm[c] = 1; else Om[c] = 1; }
    const KL = [['strait', Wm, Lm], ['isthmus', Lm, Wm], ['pass', Om, Bm]]; // kind, the cells it runs through, its walls
    const cand = [], gap = [], run = [], DX = [1, 0, 1, 1], DY = [0, 1, 1, -1];
    bridge = new Uint8Array(N); let tS = performance.now();
    // only cells within 2 of a shore or a mountain/desert edge can be chokepoints
    const cls = c => Wm[c] ? 0 : Lm[c] ? (Bm[c] ? 2 : 1) : 3, near = new Uint8Array(N);
    for (let y = 1; y < GH - 1; y++) for (let x = 0; x < GW; x++) { const c = y * GW + x, k = cls(c); if (k !== cls(cellXY(x + 1, y)) || k !== cls(c + GW)) for (let dy = -2; dy <= 3; dy++) for (let dx = -2; dx <= 3; dx++) { const j = cellXY(x + dx, y + dy); if (j >= 0) near[j] = 1; } }
    for (let y = 4; y < GH - 4; y++) for (let x = 0; x < GW; x++) {
      const c = y * GW + x;
      if (!near[c]) continue;
      // a strait the 1° grid has closed: a run of at most 3 land cells between two seas that do not meet nearby
      // (Gibraltar, the Bosporus). Ships cross it at a cost, and it is a strait for tolls.
      if (Lm[c] && !bridge[c]) for (let di = 0; di < 4; di++) {
        const dx = DX[di], dy = DY[di];
        run.length = 0; run.push(c); let e1 = -1, e2 = -1;
        for (let s = 1; s <= 3 && e1 < 0; s++) { const j = cellXY(x + dx * s, y + dy * s); if (j < 0) break; if (Wm[j]) e1 = j; else if (Lm[j]) run.push(j); else break; }
        if (e1 < 0) continue;
        for (let s = 1; s <= 3 && e2 < 0; s++) { const j = cellXY(x - dx * s, y - dy * s); if (j < 0) break; if (Wm[j]) e2 = j; else if (Lm[j]) run.push(j); else break; }
        if (e2 < 0 || run.length > 3) continue;
        const [hit, nA] = wbfs(c, e1, e2, Wm, run, 8); if (hit || nA < 20) continue;
        const nB = wbfs(c, e2, -1, Wm, run, 8)[1]; if (nB < 20) continue;
        for (const j of run) bridge[j] = 1;
        cand.push({ c, k: 'strait', w: Math.min(nA, nB) + 50, gap: run.length, bridge: run.slice() });
        break;
      }
      for (let ki = 0; ki < 3; ki++) {
        const k = KL[ki][0], PM = KL[ki][1], WL = KL[ki][2];
        if (!PM[c]) continue;
        for (let di = 0; di < 4; di++) {
          const dx = DX[di], dy = DY[di];
          let w1 = 0, w2 = 0;
          { const j = cellXY(x + dx, y + dy); if (j < 0) continue; if (WL[j]) w1 = 1; else if (!PM[j]) continue; }
          { const j = cellXY(x - dx, y - dy); if (j < 0) continue; if (WL[j]) w2 = 1; else if (!PM[j]) continue; }
          gap.length = 0; gap.push(c);
          if (!w1) { gap.push(cellXY(x + dx, y + dy)); const j = cellXY(x + dx * 2, y + dy * 2); if (j >= 0 && WL[j]) w1 = 2; }
          if (!w1) continue;
          if (!w2) { gap.push(cellXY(x - dx, y - dy)); const j = cellXY(x - dx * 2, y - dy * 2); if (j >= 0 && WL[j]) w2 = 2; }
          if (!w2 || w1 + w2 - 1 > 3) continue;
          const a = cellXY(x - dy, y + dx), b = cellXY(x + dy, y - dx);
          if (a < 0 || b < 0 || !PM[a] || !PM[b]) continue;
          const [hit, nA] = wbfs(c, a, b, PM, gap, 6); if (hit || nA < 12) continue;
          const nB = wbfs(c, b, -1, PM, gap, 6)[1]; if (nB < 12) continue;
          cand.push({ c, k, w: Math.min(nA, nB), gap: w1 + w2 - 1 });
          break;
        }
      }
    }
    prof.scan = performance.now() - tS; prof.cand = cand.length;
    cand.sort((p, q) => q.w - p.w || p.gap - q.gap);
    for (const x of cand) {
      if (chokes.some(o => (o.k === x.k || (o.bridge && x.k === 'isthmus')) && ST.d2deg(o.c, x.c) < 3.5)) continue;
      const cx = x.c % GW, cy = (x.c / GW) | 0, shore = [], ring = [];
      const r = x.k === 'strait' ? 2 : 1;
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        const j = cellXY(cx + dx, cy + dy); if (j < 0) continue;
        if (land[j] && (x.k !== 'strait' || W.coast[j] || bridge[j])) shore.push(j);
        if (Math.max(Math.abs(dx), Math.abs(dy)) <= 1 && (x.k === 'strait' ? !land[j] || bridge[j] : land[j])) ring.push(j);
      }
      if (x.bridge) for (const j of x.bridge) if (!ring.includes(j)) ring.push(j);
      if (!shore.length) continue;
      const id = chokes.length; chokes.push({ id, c: x.c, k: x.k, w: x.w, shore, ring, bridge: !!x.bridge });
      for (const j of ring) if (chokeAt[j] < 0) chokeAt[j] = id;
      if (chokes.length >= 400) break;
    }
    // seas: connected water (bridges included), so lanes between seas that never meet are not searched
    basin = new Int32Array(N); let nb = 0; const q = new Int32Array(N);
    for (let c0 = 0; c0 < N; c0++) {
      if (basin[c0] || !(Wm[c0] || bridge[c0])) continue; nb++; let qh = 0, qt = 0; q[qt++] = c0; basin[c0] = nb;
      while (qh < qt) { const c = q[qh++], x = c % GW, y = (c / GW) | 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const j = cellXY(x + dx, y + dy); if (j < 0 || basin[j] || !(Wm[j] || bridge[j])) continue; basin[j] = nb; q[qt++] = j; } }
    }
  }
  // the seas a coastal province opens onto
  function seasOf(c) { const x = c % GW, y = (c / GW) | 0, out = []; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const j = cellXY(x + dx, y + dy); if (j >= 0 && basin[j] && !W.land[j] && !out.includes(basin[j])) out.push(basin[j]); } return out; }
  // who holds a chokepoint: the owners of its shore, by share
  function holders(ch) {
    const m = new Map(); let n = 0;
    for (const j of ch.shore) { const o = F.own[j]; n++; if (o) m.set(o, (m.get(o) || 0) + 1); }
    return [...m].map(([pid, k]) => [pid, k / n]).filter(x => x[1] >= 0.15).sort((a, b) => b[1] - a[1]);
  }
  const KNAME = { strait: 'the {x} strait', isthmus: 'the isthmus of {x}', pass: 'the {x} pass' };
  function chokeName(ch) {
    const r = chT[ch.c]; if (r && r.name) return T(KNAME[ch.k], { x: ST.zhN(r.name) });
    return T(ch.k === 'strait' ? 'a strait of {r}' : ch.k === 'isthmus' ? 'an isthmus of {r}' : 'a pass of {r}', { r: T(W.REGIONS[W.region[ch.c]] || '?') });
  }
  function nameChoke(ch) { // the nearest named place, once the chokepoint carries trade
    const r = chT[ch.c]; if (!r || r.name || (r.tried != null && r.tried - S.t < 300)) return; r.tried = S.t;
    let best = null, bd = 4.5; for (const p of S.places || []) { if (p.ruined || p.type === 'monument') continue; const dl = p.lat - W.lat[ch.c], dn = ((p.lon - W.lon[ch.c] + 540) % 360 - 180) * W.cosLat[ch.c]; const d = Math.hypot(dl, dn); if (d < bd) { bd = d; best = p; } }
    if (!best) for (const P of ST.alive()) for (const s of P.seats || []) { const d = ST.d2deg(s.c, ch.c); if (d < bd) { bd = d; best = s; } }
    if (best && best.name) r.name = best.name;
  }

  // ---------------- sea lanes: A* over water, cached by port pair ----------------
  const aG = new Float32Array(N), aSt = new Int32Array(N), aCl = new Int32Array(N), aPar = new Int32Array(N); let aGen = 0;
  const HC = 1 << 18, hN = new Int32Array(HC), hK = new Float32Array(HC); let hs = 0;
  function hpush(n, k) { if (hs >= HC) return; let i = hs++; while (i > 0) { const p = (i - 1) >> 1; if (hK[p] <= k) break; hK[i] = hK[p]; hN[i] = hN[p]; i = p; } hK[i] = k; hN[i] = n; }
  function hpop() { const n = hN[0]; const lk = hK[--hs], ln = hN[hs]; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= hs) break; if (c + 1 < hs && hK[c + 1] < hK[c]) c++; if (hK[c] >= lk) break; hK[i] = hK[c]; hN[i] = hN[c]; i = c; } hK[i] = lk; hN[i] = ln; return n; }
  function seaPath(s, t, maxLen) {
    aGen++; hs = 0; const land = W.land, bio = W.biome;
    const tla = W.lat[t], tlo = W.lon[t], H = j => { const dl = W.lat[j] - tla; let dn = W.lon[j] - tlo; if (dn > 180) dn -= 360; else if (dn < -180) dn += 360; dn *= W.cosLat[j]; return 1.4 * Math.sqrt(dl * dl + dn * dn); }; // weighted A*: a near-shortest lane, found fast
    aG[s] = 0; aSt[s] = aGen; hpush(s, H(s)); let exp = 0, found = false;
    while (hs) {
      const c = hpop(); if (aCl[c] === aGen) continue; aCl[c] = aGen;
      if (c === t) { found = true; break; }
      if (++exp > 4000) break;
      const x = c % GW, y = (c / GW) | 0, g = aG[c], cl = W.cosLat[c];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue; const j = cellXY(x + dx, y + dy); if (j < 0 || aCl[j] === aGen) continue;
        if (land[j] ? j !== t && !bridge[j] : bio[j] === 15) continue;
        if (land[c] && c !== s && !bridge[c]) continue;
        const ng = g + (dy === 0 ? cl + 0.05 : dx === 0 ? 1 : Math.hypot(cl, 1)) + (land[j] && j !== t ? 4 : 0); if (ng > maxLen) continue;
        if (aSt[j] === aGen && aG[j] <= ng) continue;
        aSt[j] = aGen; aG[j] = ng; aPar[j] = c; hpush(j, ng + H(j));
      }
    }
    prof.exp = (prof.exp || 0) + exp; if (!found) { prof.fail = (prof.fail || 0) + 1; return { len: Infinity, bound: maxLen }; }
    const cells = []; for (let c = t; c !== s; c = aPar[c]) cells.push(c); cells.push(s); cells.reverse();
    const ch = new Set(); for (const c of cells) { const k = chokeAt[c]; if (k >= 0 && chokes[k].k === 'strait') ch.add(k); }
    const pts = []; for (let i = 0; i < cells.length; i += 3) pts.push(cells[i]); if (pts[pts.length - 1] !== t) pts.push(t);
    return { len: aG[t], chokes: [...ch], pts, bound: maxLen };
  }
  let aBudget = 0;
  // lanes are cached by 2° blocks of their ports: two harbours a cell apart share a lane
  const blk2 = c => (((c / GW) | 0) >> 1) * 1000 + ((c % GW) >> 1), laneKey = (pa, pb) => { const a = blk2(pa), b = blk2(pb); return a < b ? a + ':' + b : b + ':' + a; };
  function lane(pa, pb, maxLen) {
    const k = laneKey(pa, pb); let r = seaCache.get(k);
    if (r && (r.len < Infinity || r.bound >= maxLen)) return r.len <= maxLen ? r : null;
    if (ST.d2deg(pa, pb) > maxLen) return null;
    { const A = seasOf(pa), B = seasOf(pb); if (!A.some(x => B.includes(x))) { seaCache.set(k, { len: Infinity, bound: 1e9 }); return null; } }
    if (aBudget <= 0) return null; aBudget--; prof.astar++;
    const ta = performance.now(); r = pa < pb ? seaPath(pa, pb, maxLen) : seaPath(pb, pa, maxLen); prof.aT = (prof.aT || 0) + performance.now() - ta;
    seaCache.set(k, r); if (seaCache.size > 6000) seaCache.delete(seaCache.keys().next().value);
    return r.len <= maxLen ? r : null;
  }
  // a realm's port: its coastal province nearest the capital that opens onto the sea
  function portOf(P) {
    if (P.trPortT === E.ver && P.trPort != null) return P.trPort;
    const old = P.trPort != null ? P.trPort : P.trd && P.trd.port; // keep the old harbour while it is ours: lanes are cached by port
    if (old != null && old >= 0 && F.own[old] === P.id) { P.trPort = old; P.trPortT = E.ver; return old; }
    let best = -1, bd = Infinity; const land = W.land, bio = W.biome;
    for (const c of P.cl) {
      if (!W.coast[c]) continue; const d = ST.d2deg(c, P.cap); if (d >= bd) continue;
      const x = c % GW, y = (c / GW) | 0; let ok = false;
      for (let dy = -1; dy <= 1 && !ok; dy++) for (let dx = -1; dx <= 1; dx++) { const j = cellXY(x + dx, y + dy); if (j >= 0 && !land[j] && bio[j] !== 15) { ok = true; break; } }
      if (ok) { bd = d; best = c; }
    }
    P.trPort = best; P.trPortT = E.ver; return best;
  }
  // how far (degrees along the lane) a realm's ships carry trade
  const seaRange = P => P.kind === 'nomad' || lv(P, 'boats') < 0.5 ? 0 : 6 + 12 * lv(P, 'seatrade') + 14 * lv(P, 'navigation') + 10 * il(P, 'harbours') + 70 * il(P, 'oceanships') + 25 * il(P, 'companies') + 40 * lv(P, 'industry'); // coasting before ocean ships: many hops, many middlemen

  // ---------------- fleets ----------------
  const navTech = P => 0.3 * lv(P, 'boats') + 0.4 * lv(P, 'seatrade') + 0.5 * lv(P, 'navigation') + 0.5 * il(P, 'harbours') + 0.8 * il(P, 'oceanships') + 0.3 * il(P, 'gunpowder') + 0.8 * lv(P, 'industry');
  const navIdx = P => P.fleet > 0 ? P.fleet / (0.004 * P.pop + 50) : 0; // ~1 for a coastal realm that funds a real navy
  function autoNavy(P) {
    const cs = P.coastShare || 0;
    if (P.kind === 'nomad' || lv(P, 'boats') < 0.5 || cs < 0.05) return 0;
    const tr = P.revenue > 0 ? clamp((P.tradeIncLast || 0) / P.revenue, 0, 1) : 0;
    return clamp(0.02 + 0.16 * cs + 0.5 * tr + 0.06 * il(P, 'harbours') + 0.08 * il(P, 'oceanships') + (P.shadow === 'maritime' ? 0.06 : 0), 0, 0.35);
  }
  const navyOf = P => Number.isFinite(P.navy) ? P.navy : autoNavy(P);
  function fleetTick(P, dtY) {
    if (!(P.fleet >= 0)) P.fleet = 0;
    const navy = navyOf(P), G0 = P.led ? P.led.G.army : 1;
    const cs = P.coastShare || 0, fT = P.kind === 'nomad' || cs < 0.02 || !(P.pop > 0) ? 0 : P.pop * 0.011 * clamp(G0 || 0, 0.1, 2.5) * navy * 0.35 * navTech(P) * Math.sqrt(cs);
    P.fleet += (fT - P.fleet) * Math.min(1, dtY / 25);
    if (navy > 0) P.army *= 1 - Math.min(0.3, navy * 0.5 * Math.min(1, dtY / 15)); // the ships are paid from the army head
    if (P.trd && P.trd.brk && P.trd.brk.v > 0.005) P.trd.brk.v *= Math.exp(-dtY / 40); else if (P.trd && P.trd.brk) delete P.trd.brk;
  }

  // ---------------- supply and demand ----------------
  function goodsOf(P) {
    const net = new Array(NG).fill(0);
    if (!P.cl.length) return net;
    const land = W.land, elev = W.elev, bio = W.biome, rough = F.rough, grain = F.grain, hort = F.hort, pop = F.pop;
    let tot = 0, gr = 0, met = 0, wood = 0, horse = 0, trop = 0, n = 0;
    for (const c of P.cl) {
      const v = pop[c] + 1; tot += v; n++;
      gr += v * Math.min(1, grain[c] * 1.5 + 0.4 * hort[c]);
      if (rough[c] > 450 || elev[c] > 1300) met++;
      const b = bio[c];
      if (b === 5 || b === 6 || b === 12 || b === 13) wood++;
      if (b === 4 || b === 7) horse++;
      if (Math.abs(W.lat[c]) < 25 && (b === 11 || b === 12 || b === 13 || ((b === 9 || b === 10) && W.coast[c]))) trop += b === 13 || b === 12 ? 1 : 0.6;
    }
    const avgGr = gr / tot, mS = met / n, wS = wood / n, hS = horse / n, tS = trop / n, nomad = P.kind === 'nomad';
    const rich = clamp(P.elite * 2, 0.2, 1) * clamp((P.fc || 1) / 1.2, 0.3, 1.5), adv = clamp((P.adv || 0) / 1.2, 0, 1);
    const metal = lv(P, 'metallurgy'), ind = lv(P, 'industry');
    // grain: surplus land feeds crowded or dry realms
    const cs = P.coastShare || 0, prs = Number.isFinite(P.prs) ? P.prs : 1, adv0 = clamp(P.adv || 0, 0, 1.8);
    net[0] = nomad ? -1 : avgGr * 2 - clamp((prs - 1) * 2, 0, 0.6); // relative to the world below
    net[1] = Math.min(1, mS * 3) * (0.3 + 0.7 * metal) - (0.25 + 0.5 * metal + 0.4 * ind) * (1 - Math.min(1, mS * 2.5));
    net[2] = Math.min(1, wS * 1.6) - (0.15 + 0.25 * Math.min(1, P.cells / 30) + 0.35 * il(P, 'harbours') * cs + 0.2 * il(P, 'oceanships')) * (1 - Math.min(1, wS * 1.5));
    net[3] = (nomad ? 0.8 : Math.min(1, hS * 2) * 0.7) - (nomad ? 0 : (0.4 * lv(P, 'horses') + 0.3 * il(P, 'cavalry') + 0.2 * il(P, 'chariots')) * (1 - Math.min(1, hS * 2)));
    net[4] = Math.min(1, tS * 2) * (0.5 + 0.5 * lv(P, 'agriculture')) - 0.45 * rich * (1 - Math.min(1, tS * 2));
    net[5] = adv0 * 1.5 * (0.4 + 0.3 * lv(P, 'exchange') + 0.3 * lv(P, 'writing')) * (P.cells >= 4 ? 1 : 0.6) - 0.3 * rich; // relative to the world below
    const capt = clamp((P.captives || 0) / Math.max(1, P.pop * 0.01), 0, 1);
    net[6] = (capt * 0.8 + (nomad ? 0.25 : 0) + (P.policy && P.policy.subjects === 'coerce' ? 0.1 : 0)) * (1 - ind) - (0.3 * Math.max(0, net[4]) + 0.25 * Math.max(0, net[1]) + (P.policy && P.policy.subjects === 'coerce' ? 0.15 : 0)) * (1 - capt) * (1 - ind);
    // trading posts tap the goods of the coast around them
    for (const p of posts) if (p.by === P.id) { const lg = localGoods(p.c), f = F.own[p.c] ? 0.35 : 0.7; net[1] += f * lg[1]; net[4] += f * lg[4]; net[6] += f * lg[6]; net[2] += f * 0.5 * lg[2]; }
    for (let g = 0; g < NG; g++) net[g] = Number.isFinite(net[g]) ? clamp(net[g], -1, 2) : 0;
    return net;
  }
  function localGoods(c) { // what a coast around one province can ship: metals, timber, spices & ivory, people to enslave
    const x = c % GW, y = (c / GW) | 0, out = [0, 0, 0, 0, 0, 0, 0]; let n = 0, pp = 0;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const j = cellXY(x + dx, y + dy); if (j < 0 || !W.land[j]) continue; n++; const b = W.biome[j];
      if (F.rough[j] > 450 || W.elev[j] > 1300) out[1]++;
      if (b === 5 || b === 6 || b === 12 || b === 13) out[2]++;
      if (Math.abs(W.lat[j]) < 25 && (b === 11 || b === 12 || b === 13)) out[4]++;
      pp += F.pop[j];
    }
    if (!n) return out;
    out[1] = Math.min(1, out[1] / n * 2); out[2] = out[2] / n; out[4] = Math.min(1, out[4] / n * 1.5); out[6] = clamp(Math.log10(pp + 1) / 6, 0, 1) * 0.6;
    return out;
  }
  const M = P => Math.max(0.5, P.revenue || 0);

  // ---------------- the network (slow) ----------------
  function network() {
    let t0 = performance.now(); detect(); prof.det += performance.now() - t0; t0 = performance.now(); prof.n++;
    const L = ST.alive().filter(P => P.cl.length), n = L.length, ix = new Map(L.map((P, i) => [P.id, i]));
    aBudget = firstSlow ? 50 : 6; firstSlow = false;
    // edges
    const Cm = new Float64Array(n * n).fill(Infinity), Ei = new Int32Array(n * n).fill(-1), Es = [];
    const addE = (i, j, cost, e) => { if (cost < Cm[i * n + j]) { Es.push(e); const k = Es.length - 1; Cm[i * n + j] = Cm[j * n + i] = cost; Ei[i * n + j] = Ei[j * n + i] = k; } };
    const ok = (A, B) => !ST.atWar(A.id, B.id) && !ST.pact(A.id, B.id, 'embargo');
    if (E.pairs) for (const { a, b, n: nb } of E.pairs.values()) {
      const i = ix.get(a), j = ix.get(b); if (i === undefined || j === undefined || !nb) continue; const A = L[i], B = L[j]; if (!ok(A, B)) continue;
      const d = Math.max(1, ST.d2deg(A.cap, B.cap)) * (1.25 - 0.5 * (A.roads + B.roads) / 2);
      const ch = landChokes(A.cap, B.cap);
      addE(i, j, d, { a: A.id, b: B.id, m: 0, cost: d, ch, pts: null, pir: 0 });
    }
    prof.e1 = (prof.e1 || 0) + performance.now() - t0;
    const ports = L.map(P => seaRange(P) > 0 && P.coastShare > 0.03 ? portOf(P) : -1), rng = L.map(seaRange);
    // each port deals with its nearest ports within range (coasting: goods hop from port to port), the cached ones and treaty partners
    const ordS = new Set(), ord = [];
    for (let i = 0; i < n; i++) {
      if (ports[i] < 0) continue; const near = [];
      for (let j = 0; j < n; j++) if (j !== i && ports[j] >= 0) { const d = ST.d2deg(ports[i], ports[j]); if (d <= Math.max(rng[i], rng[j])) near.push([j, d]); }
      near.sort((p, q) => p[1] - q[1]);
      near.forEach(([j, d], k) => { const pk = laneKey(ports[i], ports[j]); if (k < 6 || seaCache.has(pk)) { const key = Math.min(i, j) * 1000 + Math.max(i, j); if (!ordS.has(key)) { ordS.add(key); ord.push([Math.min(i, j), Math.max(i, j), d]); } } });
    }
    ord.sort((p, q) => p[2] - q[2]);
    for (const [i, j] of ord) {
      const A = L[i], B = L[j]; if (!ok(A, B) || blk[A.id] || blk[B.id]) continue;
      const R = Math.max(rng[i], rng[j]); const r = lane(ports[i], ports[j], R); if (!r) continue;
      const sec = clamp(0.5 * (navIdx(A) + navIdx(B)), 0, 0.9), pir = Math.min(0.35, 0.25 * (1 - sec) * clamp(r.len / 25, 0.3, 1.5));
      const cost = r.len * 0.5 * (1 + 2 * pir);
      addE(i, j, cost, { a: A.id, b: B.id, m: 1, cost, ch: r.chokes, pts: r.pts, pir, len: r.len });
    }
    // trade treaties carry goods where nothing else would
    for (const k in E.pacts) {
      const [a, b] = k.split(':').map(Number), i = ix.get(a), j = ix.get(b); if (i === undefined || j === undefined || !ST.pact(a, b, 'trade')) continue;
      const A = L[i], B = L[j]; if (!ok(A, B) || Ei[i * n + j] >= 0) continue; const d = ST.d2deg(A.cap, B.cap) * 0.9;
      addE(i, j, d, { a, b, m: 3, cost: d, ch: [], pts: null, pir: 0 });
    }
    // trading posts link their founders to the host's market
    for (const p of posts) {
      const i = ix.get(p.by), h = F.own[p.c], j = ix.get(h); if (i === undefined || j === undefined || i === j) continue; const A = L[i], B = L[j]; if (!ok(A, B) || blk[A.id]) continue;
      const pa = ports[i] >= 0 ? ports[i] : portOf(A); if (pa < 0) continue; const r = lane(pa, p.c, Math.max(30, rng[i] * 1.3)); const len = r ? r.len : ST.d2deg(pa, p.c) * 1.4;
      const cost = len * 0.4; addE(i, j, cost, { a: A.id, b: B.id, m: 2, cost, ch: r ? r.chokes : [], pts: r ? r.pts : null, pir: 0.05, len });
    }
    prof.edges += performance.now() - t0; t0 = performance.now();
    // all-pairs cheapest paths: Dijkstra from every node over the sparse edge lists, with a binary heap ordered by
    // (distance, index) so nodes settle in the same order (and ties break the same way) as a dense scan would
    const D = new Float64Array(n * n).fill(Infinity), Pr = new Int16Array(n * n).fill(-1), done = new Uint8Array(n);
    const adS = new Int32Array(n + 1), adj = []; for (let i = 0; i < n; i++) { adS[i] = adj.length; for (let j = 0; j < n; j++) if (Cm[i * n + j] !== Infinity) adj.push(j); } adS[n] = adj.length;
    const qd = new Float64Array(adj.length + n + 1), qv = new Int32Array(adj.length + n + 1); let qs = 0;
    const qless = (a, b) => qd[a] < qd[b] || (qd[a] === qd[b] && qv[a] < qv[b]);
    const qswap = (a, b) => { const d = qd[a], v = qv[a]; qd[a] = qd[b]; qv[a] = qv[b]; qd[b] = d; qv[b] = v; };
    const qpush = (d, v) => { let i = qs++; qd[i] = d; qv[i] = v; while (i > 0) { const p = (i - 1) >> 1; if (!qless(i, p)) break; qswap(i, p); i = p; } };
    const qpop = () => { qs--; qswap(0, qs); let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < qs && qless(l, m)) m = l; if (r < qs && qless(r, m)) m = r; if (m === i) break; qswap(i, m); i = m; } return qs; };
    for (let s = 0; s < n; s++) {
      done.fill(0); const o = s * n; D[o + s] = 0; qs = 0; qpush(0, s);
      while (qs) {
        const k = qpop(), u = qv[k], bu = qd[k]; if (done[u]) continue;
        done[u] = 1; const hop = u === s ? 0 : HOP;
        for (let e = adS[u]; e < adS[u + 1]; e++) { const v = adj[e]; if (done[v]) continue; const nd = bu + Cm[u * n + v] + hop; if (nd < D[o + v]) { D[o + v] = nd; Pr[o + v] = u; qpush(nd, v); } }
      }
    }
    prof.dij += performance.now() - t0; t0 = performance.now();
    // chokepoint holders this slow tick
    const chH = new Map(); const holdersOf = k => { let h = chH.get(k); if (!h) chH.set(k, h = holders(chokes[k])); return h; };
    // per-node data
    const net = L.map(goodsOf), Mv = L.map(M);
    // comparative advantage: staples (grain, metals, timber, horses) and fine wares are measured against the world around
    for (const g of [0, 1, 2, 3, 5]) { let s = 0, w = 0; for (let i = 0; i < n; i++) { s += Mv[i] * net[i][g]; w += Mv[i]; } const mu = w ? s / w : 0; for (let i = 0; i < n; i++) net[i][g] = clamp(net[i][g] - mu, -1, 1.5); }
    const margin = L.map(P => MARGIN * (1 + 0.6 * il(P, 'coinage') + 0.5 * il(P, 'companies') + 0.4 * il(P, 'banking')) * (P.kind === 'city' ? 1.4 : 1) * (P.kind === 'nomad' ? 0.6 : 1));
    const advF = L.map(P => clamp((P.adv || 0) / 1.2, 0, 1));
    const R = L.map(() => ({ tr: 0, tl: 0, pr: 0, po: 0, ex: 0, im: [0, 0, 0], imG: new Array(NG).fill(0), exG: new Array(NG).fill(0), thru: 0, paid: {}, part: new Map(), rawEx: 0, lost: 0 }));
    const part = (i, id, cls, v) => { let a = R[i].part.get(id); if (!a) R[i].part.set(id, a = [0, 0, 0, 0, 0]); a[cls] += v; };
    const eVol = new Float64Array(Es.length), chV = new Map(); const fl = [];
    const tmpA = new Float64Array(n), out = new Float64Array(n);
    for (let g = 0; g < NG; g++) {
      const gd = GOODS[g], X = new Float64Array(n), Dm = new Float64Array(n);
      for (let i = 0; i < n; i++) { const v = net[i][g] * gd.w * Mv[i] * K_VOL; if (v > 0) X[i] = v; else Dm[i] = -v; }
      const gf = [];
      out.fill(0);
      for (let j = 0; j < n; j++) {
        if (Dm[j] <= 0) continue; let A = 0;
        for (let i = 0; i < n; i++) { tmpA[i] = 0; if (X[i] <= 0 || i === j) continue; const d = D[i * n + j]; if (d > 5 * gd.L) continue; tmpA[i] = X[i] * Math.exp(-d / gd.L); A += tmpA[i]; }
        if (A <= 0) continue; const sc = Dm[j] / (Dm[j] + A);
        // an importer deals with its five best sources; the rest is too small to follow
        const src = []; for (let i = 0; i < n; i++) if (tmpA[i] > 0) src.push(i); if (src.length > 5) src.sort((p, q) => tmpA[q] - tmpA[p]).length = 5;
        for (const i of src) { const f = tmpA[i] * sc; if (f < 1e-3 * Mv[j]) continue; gf.push([i, j, f]); out[i] += f; }
      }
      for (const x of gf) { const i = x[0]; if (out[i] > X[i]) x[2] *= X[i] / out[i]; }
      for (const [i, j, f] of gf) {
        const path = [j]; for (let v = j, guard = 0; v !== i && guard < n; guard++) { v = Pr[i * n + v]; if (v < 0) break; path.push(v); } path.reverse(); if (path[0] !== i) continue;
        let fv = f; const via = [];
        for (let k = 0; k + 1 < path.length; k++) {
          const e = Ei[path[k] * n + path[k + 1]]; if (e < 0) continue; const ed = Es[e]; eVol[e] += fv;
          if (ed.pir) fv *= 1 - ed.pir;
          for (const ck of ed.ch) {
            chV.set(ck, (chV.get(ck) || 0) + f);
            for (const [h, s] of holdersOf(ck)) {
              const hi = ix.get(h); if (hi === undefined || hi === i || hi === j) continue; const H = L[hi];
              const rate = TOLL * s * (chokes[ck].k === 'strait' ? 0.5 + 0.5 * Math.min(1, navIdx(H)) : 0.5 + 0.5 * H.legit) * (s > 0.8 ? 1.3 : 1);
              const tl = f * rate; R[hi].tl += tl; R[j].paid[h] = (R[j].paid[h] || 0) + tl; part(hi, L[i].id, 3, tl); part(hi, L[j].id, 3, tl);
            }
          }
          if (k > 0) { const m = path[k]; via.push(L[m].id); R[m].tr += f * margin[m]; R[m].thru += f; part(m, L[i].id, 3, f * margin[m]); part(m, L[j].id, 3, f * margin[m]); }
        }
        R[i].ex += f; R[i].exG[g] += f; if (gd.raw) R[i].rawEx += f; R[j].im[gd.cls] += fv; R[j].imG[g] += fv; R[j].lost += f - fv;
        if (gd.raw) R[j].pr += fv * 0.06 * advF[j];
        for (const m of path) if (m !== j) { part(j, L[m].id, gd.cls, fv); part(j, L[m].id, 4, m === i ? 1 : 0); }
        for (const m of path) if (m !== i) part(i, L[m].id, 3, f * 0.05);
        fl.push({ g, i: L[i].id, j: L[j].id, f, via, hops: path.length - 1, cost: D[i * n + j] });
      }
    }
    prof.flows += performance.now() - t0; t0 = performance.now();
    // trading posts: the factor's cut of the host's raw exports
    for (const p of posts) { const i = ix.get(p.by), j = ix.get(F.own[p.c]); if (i === undefined || j === undefined || i === j || ST.atWar(p.by, L[j].id)) continue; const po = Math.min(0.25 * Mv[i], 0.08 * R[j].rawEx); R[i].po += po; part(i, L[j].id, 3, po); }
    // core direct trade income, by partner (the core's own formula)
    for (let i = 0; i < n; i++) { const P = L[i]; for (const t of P.trade) { const Q = by(t.id); if (live(Q)) part(i, Q.id, 3, 0.045 * (P.fx ? P.fx.trade : 1) * Math.min(P.revenue, Q.revenue) * t.v); } }
    // store results, compare with the last slow tick, fire route breaks
    const now = S.t;
    for (let i = 0; i < n; i++) {
      const P = L[i], r = R[i], old = P.trd || {}, Mi = Mv[i];
      const den = [K_VOL * GOODS[0].w * Mi, K_VOL * (GOODS[1].w + GOODS[2].w + GOODS[3].w + GOODS[6].w) * Mi * 0.5, K_VOL * (GOODS[4].w + GOODS[5].w) * Mi * 0.5];
      const dep = { food: clamp(r.im[0] / den[0], 0, 1), strat: clamp(r.im[1] / den[1], 0, 1), lux: clamp(r.im[2] / den[2], 0, 1), rev: 0 };
      let revT = 0; const parts = [];
      for (const [id, a] of r.part) { revT += a[3]; parts.push([id, clamp(a[0] / den[0], 0, 1), clamp(a[1] / den[1], 0, 1), clamp(a[2] / den[2], 0, 1), Mi > 0 ? a[3] / Mi : 0, a[4] > 0 ? 1 : 0]); }
      dep.rev = clamp((P.tradeIncLast || 0) / Mi + (r.tr + r.tl + r.pr + r.po) / Mi, 0, 2);
      parts.sort((a, b) => (b[1] + b[2] + b[3] + b[4]) - (a[1] + a[2] + a[3] + a[4]));
      const inc = r.tr + r.tl + r.pr + r.po;
      const up = r.tr + r.tl + r.pr + r.po, down = r.rawEx * 0.08; // value others capture on what this realm ships raw
      const trd = {
        net: net[i].map(v => rd(v, 3)), ex: rd(r.ex, 4), im: r.im.map(v => rd(v, 4)), imG: r.imG.map(v => rd(v, 4)), exG: r.exG.map(v => rd(v, 4)),
        tr: rd(r.tr, 4), tl: rd(r.tl, 4), pr: rd(r.pr, 4), po: rd(r.po, 4), inc: rd(inc, 4), thru: rd(r.thru, 4), lost: rd(r.lost, 4),
        raw: rd((r.rawEx / Mi), 3), cp: rd(clamp((up - down) / Mi, -1, 1), 3), dep: { food: rd(dep.food, 3), strat: rd(dep.strat, 3), lux: rd(dep.lux, 3), rev: rd(dep.rev, 3) },
        part: parts.slice(0, 8).map(a => a.map((v, k) => k ? rd(v, 3) : v)),
        paid: Object.entries(r.paid).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([h, v]) => [+h, rd((v / Mi), 4)]),
        port: ports[i], t: now, brk: old.brk, nPost: posts.filter(p => p.by === P.id).length,
      };
      if (seeded && old.dep && old.t != null) routeCheck(P, old, trd);
      P.trd = trd;
    }
    // chokepoints: traffic and holders
    const chOld = chT; chT = {};
    for (const [k, v] of chV) {
      const ch = chokes[k], h = holdersOf(k), o = chOld[ch.c];
      chT[ch.c] = { v: rd(v, 4), h: h.map(([p, s]) => [p, rd(s, 2)]), name: o ? o.name : null, tried: o ? o.tried : null, since: o && o.h.length && h.length && o.h[0][0] === h[0][0] ? o.since : now };
      nameChoke(ch);
      if (seeded && h.length && (!o || !o.h.length || o.h[0][0] !== h[0][0]) && v > 0.02 * G.rev / Math.max(1, n)) { const H = by(h[0][0]); if (H && (H.id === E.playerId || H.kind === 'empire')) ST.chron(H, T('{p} now holds {c}: every cargo through it pays toll.', { p: ST.the(H), c: chokeName(ch) }), { icon: '⚓', key: H.id === E.playerId, quiet: H.id !== E.playerId }); }
    }
    for (const c in chOld) if (!chT[c] && chOld[c].name) chT[c] = { v: 0, h: [], name: chOld[c].name, since: now };
    // drawn edges and the greatest flows
    edges = []; for (let e = 0; e < Es.length; e++) if (eVol[e] > 0) { const x = Es[e]; edges.push({ a: x.a, b: x.b, m: x.m, v: rd(eVol[e], 4), pts: x.pts, pir: rd(x.pir, 3), ch: x.ch.map(k => chokes[k].c) }); }
    fl.sort((a, b) => b.f - a.f); flows = fl.slice(0, 60).map(x => ({ g: x.g, i: x.i, j: x.j, f: rd(x.f, 4), via: x.via, hops: x.hops, cost: Math.round(x.cost) }));
    // world statistics (eras)
    const sphM = new Map(L.map(P => [P.id, ST.recog ? ST.recog.sphereOf(P) : W.region[P.cap]])), sph = P => P ? sphM.get(P.id) : -1;
    let vol = 0, long = 0, ocean = 0, rev = 0; const sp = new Set(), osp = new Set();
    for (const P of L) rev += M(P);
    for (const x of fl) { vol += x.f; if (x.hops >= 3 || x.cost >= 45) { long += x.f; const A = by(x.i), B = by(x.j); if (sph(A) !== sph(B) && x.f > 0.002 * rev / n) { sp.add(sph(A)); sp.add(sph(B)); } } }
    for (let e = 0; e < Es.length; e++) { const x = Es[e]; if (x.m >= 1 && x.m <= 2 && x.len >= 55 && eVol[e] > 0.001 * rev / n) { ocean += eVol[e]; osp.add(sph(by(x.a))); osp.add(sph(by(x.b))); } }
    G = { vol: rd(vol, 4), long: rd(long, 4), ocean: rd(ocean, 4), spheres: sp.size, oSpheres: osp.size, rev: rd(rev, 3), t: now };
    hist.push([now, rd((vol / Math.max(1, rev)), 4)]); if (hist.length > 200) hist = hist.filter((_, k) => k % 2 === 0);
    seeded = true; prof.store += performance.now() - t0;
  }
  function landChokes(c1, c2) { // passes and isthmuses on the road between two capitals (sampled on the great circle)
    const d = ST.d2deg(c1, c2); if (d < 1) return []; const k = Math.ceil(d), out = new Set();
    const D = Math.PI / 180, la1 = W.lat[c1] * D, lo1 = W.lon[c1] * D, la2 = W.lat[c2] * D, lo2 = W.lon[c2] * D;
    const a1 = [Math.cos(la1) * Math.cos(lo1), Math.cos(la1) * Math.sin(lo1), Math.sin(la1)], a2 = [Math.cos(la2) * Math.cos(lo2), Math.cos(la2) * Math.sin(lo2), Math.sin(la2)];
    const om = Math.acos(clamp(a1[0] * a2[0] + a1[1] * a2[1] + a1[2] * a2[2], -1, 1)), so = Math.sin(om); if (so < 1e-6) return [];
    for (let s = 1; s < k; s++) {
      const f = s / k, k1 = Math.sin((1 - f) * om) / so, k2 = Math.sin(f * om) / so;
      const vx = k1 * a1[0] + k2 * a2[0], vy = k1 * a1[1] + k2 * a2[1], vz = k1 * a1[2] + k2 * a2[2];
      const c = cellAt(Math.atan2(vz, Math.hypot(vx, vy)) / D, Math.atan2(vy, vx) / D); if (c < 0) continue;
      const ch = chokeAt[c]; if (ch >= 0 && (chokes[ch].k !== 'strait' || chokes[ch].bridge)) out.add(ch);
    }
    return [...out];
  }

  // ---------------- dependency: route breaks ----------------
  function causeOf(P, ids) {
    let why = null; const via = [];
    for (const id of ids) {
      const Q = by(id); if (!Q) continue;
      const w = Q.died !== null ? 'collapse' : ST.atWar(P.id, id) ? 'war' : blk[P.id] || blk[id] ? 'blockade' : ST.pact(P.id, id, 'embargo') ? 'embargo' : null;
      if (!w) continue; via.push(id);
      if (!why || ['collapse', 'war', 'blockade', 'embargo'].indexOf(w) < ['collapse', 'war', 'blockade', 'embargo'].indexOf(why)) why = w;
    }
    return { why, via };
  }
  function brokeRoute(P, why, via, loss) {
    const mx = Math.max(loss.food, loss.strat, 0.5 * loss.lux, loss.rev) * (1 + 0.6 * Math.min(1, (P.fx && P.fx.chains) || 0)); // just-in-time supply chains: a broken route hurts more
    if (mx < 0.08) return;
    const b = P.trd.brk || { v: 0, t: S.t, via: [] }; b.v = Math.min(1, b.v + mx); b.t = S.t; b.via = via.slice(0, 4); b.why = why; P.trd.brk = b;
    breaks.push({ t: S.t, pid: P.id, why, via: via.slice(0, 4), loss: rd(mx, 3) }); if (breaks.length > 60) breaks.shift();
    const Q = by(via[0]);
    if (P.id === E.playerId || mx > 0.3) ST.chron(P, T(why === 'collapse' ? 'Trade routes break: with the fall of {q}, {p} loses {x} of its {k}.' : why === 'war' ? 'War cuts the trade routes of {p} through {q}: {x} of its {k} is lost.' : why === 'blockade' ? 'A blockade closes the sea lanes of {p}: {x} of its {k} is lost.' : 'The embargo with {q} cuts {x} of the {k} of {p}.',
      { p: ST.the(P), q: Q ? ST.the(Q) : '?', x: Math.round(mx * 100) + '%', k: T(loss.food >= mx ? 'grain imports' : loss.strat >= mx ? 'metals, timber and horses' : loss.rev >= mx ? 'trade revenue' : 'luxuries') }), { icon: '💔', key: P.id === E.playerId, quiet: P.id !== E.playerId });
    ST.ext.event('routeBroken', { P, why, via: via.slice(), loss, max: mx });
  }
  function routeCheck(P, old, nw) {
    const loss = { food: Math.max(0, old.dep.food - nw.dep.food), strat: Math.max(0, old.dep.strat - nw.dep.strat), lux: Math.max(0, old.dep.lux - nw.dep.lux), rev: Math.max(0, old.dep.rev - nw.dep.rev) * 0.5 };
    if (Math.max(loss.food, loss.strat, 0.5 * loss.lux, loss.rev) < 0.08) return;
    const prev = new Set((old.part || []).map(a => a[0])), { why, via } = causeOf(P, [...prev]);
    if (!why) return;
    if (old.brk && old.brk.t - S.t < 160 && via.every(id => old.brk.via && old.brk.via.includes(id))) return; // already announced when it happened
    nw.brk = old.brk; P.trd = nw; brokeRoute(P, why, via, loss);
  }
  // a realm falls: everyone who traded with it or through it loses that share now (the network catches up at the next slow tick)
  function onDied({ P: D }) {
    for (const P of ST.alive()) {
      const pt = P.trd && P.trd.part && P.trd.part.find(a => a[0] === D.id); if (!pt) continue;
      brokeRoute(P, 'collapse', [D.id], { food: pt[1], strat: pt[2], lux: pt[3], rev: pt[4] });
    }
    for (const p of posts) if (p.by === D.id) p.dead = true; posts = posts.filter(p => !p.dead);
    delete blk[D.id];
  }

  // a war cuts what each side drew from or through the other at once (the network reroutes at its next rebuild)
  function onWar({ w, A, B }) {
    if (!live(A) || !live(B)) return;
    for (const [X, Y] of [[A, B], [B, A]]) {
      const pt = X.trd && X.trd.part && X.trd.part.find(a => a[0] === Y.id); if (!pt) continue;
      brokeRoute(X, 'war', [Y.id], { food: pt[1], strat: pt[2], lux: pt[3], rev: pt[4] });
    }
  }

  // ---------------- trading posts ----------------
  const maxPosts = P => Math.floor(1 + 5 * il(P, 'companies') + 2 * il(P, 'oceanships') + (P.shadow === 'maritime' ? 1 : 0));
  let richCoast = null, richT = null, coastStatic = null;
  function coastCands() {
    if (richCoast && richT === G.t) return richCoast; richT = G.t;
    if (!coastStatic) { // what each coast could ship, from its ground alone (computed once): metals and spices & ivory
      coastStatic = [];
      for (let q = 0; q < W.landIdx.length; q += 2) { const c = W.landIdx[q]; if (!W.coast[c]) continue; const lg = localGoods(c), v = lg[1] * 0.6 + lg[4] * 1.2; if (v > 0.3) coastStatic.push([c, v]); }
    }
    const all = [];
    for (const [c, v0] of coastStatic) { if (F.own[c]) continue; const v = v0 + 0.6 * clamp(Math.log10(F.pop[c] * 25 + 1) / 6, 0, 1) * 0.6; if (v > 0.5) all.push({ c, v }); }
    all.sort((a, b) => b.v - a.v); const keep = [];
    const near6 = (a, b) => Math.abs(W.lat[a] - W.lat[b]) < 6 && Math.abs((W.lon[a] - W.lon[b] + 540) % 360 - 180) * W.cosLat[a] < 6;
    for (const x of all) { if (keep.some(o => near6(o.c, x.c))) continue; keep.push(x); if (keep.length >= 40) break; }
    return (richCoast = keep);
  }
  function postCands(P) {
    const pa = portOf(P), R = seaRange(P); if (pa < 0 || !R || P.kind === 'nomad') return [];
    const out = [], sP = Math.max(1, ST.strength(P)), mine = posts.filter(p => p.by === P.id);
    const has = c => mine.some(p => ST.d2deg(p.c, c) < 4);
    const reach = R * 1.2;
    const meanV = Math.max(1e-3, G.vol / Math.max(1, ST.alive().length));
    for (const H of ST.alive()) {
      if (H === P || !H.trd || !H.trd.port || H.trd.port < 0 || ST.atWar(P.id, H.id)) continue; const c = H.trd.port, d = ST.d2deg(pa, c); if (d > reach || has(c)) continue;
      const v = (H.trd.ex + 0.5 * H.trd.thru) / meanV;
      out.push({ c, host: H.id, d, v, res: clamp(Math.sqrt(Math.max(1, ST.strength(H)) / sP), 0.5, 3) });
    }
    for (const ch of chokes) { const r = chT[ch.c]; if (!r || !r.v || ch.k !== 'strait') continue; const c = ch.shore.find(j => F.own[j] !== P.id && W.coast[j]); if (c === undefined) continue; const d = ST.d2deg(pa, c); if (d > reach || has(c)) continue;
      const o = F.own[c], H = o ? by(o) : null; if (H && ST.atWar(P.id, H.id)) continue; out.push({ c, host: o || 0, d, v: 1.5 * r.v / meanV, res: H ? clamp(Math.sqrt(Math.max(1, ST.strength(H)) / sP), 0.5, 3) : 0.6, choke: ch.c }); }
    for (const x of coastCands()) { const d = ST.d2deg(pa, x.c); if (d > reach || has(x.c)) continue; out.push({ c: x.c, host: 0, d, v: 0.8 * x.v, res: 0.6 }); }
    for (const x of out) x.score = x.v / (1 + x.d / 30) / x.res;
    return out.sort((a, b) => b.score - a.score).slice(0, 4);
  }
  function foundPost(P, x, paid) {
    posts.push({ id: nextPost++, by: P.id, c: x.c, t: S.t, host: x.host || 0 });
    const H = x.host ? by(x.host) : null, where = H ? ST.the(H) : T(W.REGIONS[W.region[x.c]] || '?');
    ST.chron(P, T(H ? '{p} opens a trading post in the port of {h}: a factory, warehouses and a quay, but no province.' : '{p} plants a trading post on the coast of {h}: a fort, a factory and a quay.', { p: ST.the(P), h: where }), { icon: '🏬', key: P.id === E.playerId, quiet: !paid && P.id !== E.playerId && !(H && H.id === E.playerId) });
    ST.ext.event('tradingPost', { P, c: x.c, host: H, paid: !!paid });
  }
  function postsSlow() {
    for (const p of posts) {
      const P = by(p.by), h = F.own[p.c]; if (!live(P)) { p.dead = true; continue; }
      if (h === P.id) { p.dead = true; continue; } // the coast became its own province
      const H = h ? by(h) : null; p.host = h || 0;
      if (H && ST.atWar(P.id, H.id)) { p.dead = true; ST.chron(H, T('{h} seizes the trading post of {p}.', { h: ST.the(H), p: ST.the(P) }), { icon: '🏬', quiet: P.id !== E.playerId && H.id !== E.playerId, key: P.id === E.playerId || H.id === E.playerId }); continue; }
      if (H && Math.random() < 0.03 * clamp(Math.max(1, ST.strength(H)) / Math.max(1, ST.strength(P) * (0.5 + navIdx(P))) - 1, 0, 3)) { p.dead = true; ST.chron(H, T('{h} expels the merchants of {p} and closes their trading post.', { h: ST.the(H), p: ST.the(P) }), { icon: '🏬', quiet: P.id !== E.playerId && H.id !== E.playerId, key: P.id === E.playerId || H.id === E.playerId }); }
    }
    posts = posts.filter(p => !p.dead);
    // AI ventures: merchant states with companies and ocean ships found posts on their own
    for (const P of ST.alive()) {
      if (P.id === E.playerId || P.kind === 'nomad' || !P.trd || P.trd.port == null || P.trd.port < 0) continue;
      const drive = 0.5 * il(P, 'companies') + 0.3 * il(P, 'oceanships') + 0.12 * lv(P, 'seatrade') * clamp(navIdx(P) - 0.4, 0, 1) + (P.shadow === 'maritime' ? 0.12 : 0);
      if (drive < 0.05 || posts.filter(p => p.by === P.id).length >= maxPosts(P)) continue;
      if (Math.random() > 1 - Math.exp(-0.2 * drive * (E.slowDt || ST.SLOW) / 100)) continue;
      const x = postCands(P)[0]; if (x && x.score > 0.3) foundPost(P, x, false);
    }
  }

  // ---------------- war at sea ----------------
  const wkey = w => w.a + ':' + w.b + ':' + w.start;
  function warTick(w, dtY) {
    const A = by(w.a), B = by(w.b); if (!live(A) || !live(B)) return;
    const fa = A.fleet || 0, fb = B.fleet || 0; if (fa + fb < 1 || A.coastShare < 0.05 || B.coastShare < 0.05) return;
    const bal = (fa - fb) / (fa + fb), border = E.pairs && E.pairs.get(ST.pairKey(A.id, B.id)), sea = Math.sqrt(Math.min(A.coastShare, B.coastShare)) * (border ? 0.5 : 1.2);
    w.score = clamp(w.score + dtY * 0.012 * bal * sea, -1, 1);
    A.fleet *= 1 - Math.min(0.3, dtY * 0.006 * (1 - bal)); B.fleet *= 1 - Math.min(0.3, dtY * 0.006 * (1 + bal));
    for (const [X, Y, fx, fy] of [[A, B, fa, fb], [B, A, fb, fa]]) {
      if (fx > 1.5 * fy + 50 && Y.coastShare > 0.1 && !blk[Y.id] && Math.random() < 1 - Math.exp(-dtY / 20)) {
        blk[Y.id] = { by: X.id, t: S.t, w: wkey(w) };
        ST.chron(X, T('The fleet of {x} blockades the ports of {y}.', { x: ST.the(X), y: ST.the(Y) }), { icon: '⚓', key: X.id === E.playerId || Y.id === E.playerId, quiet: X.id !== E.playerId && Y.id !== E.playerId });
      }
      if (fx > 1.5 * fy + 50 && Math.random() < 1 - Math.exp(-dtY / 100 * Math.min(2, fx / Math.max(1, fy) - 1.5))) seizeFrom(X, Y, false);
    }
  }
  // the most lucrative chokepoint Y holds that X's ships can reach
  function seizable(X, Y) {
    const pa = X.trd && X.trd.port >= 0 ? X.trd.port : portOf(X), R = seaRange(X); if (pa < 0 || !R) return null;
    let best = null, bv = 0;
    for (const ch of chokes) {
      if (ch.k !== 'strait') continue; // a fleet takes straits; passes and isthmuses fall with the land around them
      const r = chT[ch.c]; if (!r || !r.v || !r.h.length || r.h[0][0] !== Y.id) continue;
      const cells = ch.shore.filter(j => F.own[j] === Y.id && j !== Y.cap && (ch.k !== 'strait' || W.coast[j])); if (!cells.length) continue;
      if (ST.d2deg(pa, ch.c) > R) continue; if (r.v > bv) { bv = r.v; best = { ch, cells: cells.slice(0, 3) }; }
    }
    return best;
  }
  function seizeFrom(X, Y, paid) {
    const s = seizable(X, Y); if (!s || Y.cells - s.cells.length < 3) return false;
    for (const c of s.cells) { if (F.own[c] !== Y.id) continue; ST.claim(X, c); X.cl.push(c); }
    ST.chron(X, T('The fleet of {x} seizes {c} from {y}: its tolls now go to {x}.', { x: ST.the(X), y: ST.the(Y), c: chokeName(s.ch) }), { icon: '⚓', key: X.id === E.playerId || Y.id === E.playerId, big: paid || X.kind === 'empire', quiet: !paid && X.id !== E.playerId && Y.id !== E.playerId && X.kind !== 'empire' });
    ST.ext.event('chokeSeized', { P: X, Q: Y, c: s.ch.c, paid: !!paid });
    return true;
  }

  // ---------------- terms in the core's pressures ----------------
  function legit(P, L) {
    const t = P.trd; if (!t) return;
    if (opts.brokenLegit && t.brk && t.brk.v > 0.01) L.brokenTrade = -0.15 * clamp(t.brk.v, 0, 1);
    // periphery extraction: a realm that ships raw goods to others, and the foreign factories on its coast
    const hosted = posts.reduce((n, p) => n + (F.own[p.c] === P.id ? 1 : 0), 0);
    const ext = clamp((t.raw || 0) * 2 - 0.1, 0, 0.6) + 0.12 * hosted;
    if (ext > 0.02) {
      L.plantations = -0.05 * Math.min(1, ext);
      const bump = 0.12 * Math.min(1, ext), bu = F.burden; // plantations and mines: the land producing for export carries more
      for (const c of P.cl) { const b = W.biome[c]; if (F.rough[c] > 450 || W.elev[c] > 1300 || (Math.abs(W.lat[c]) < 25 && (b === 11 || b === 12 || b === 13))) bu[c] += bump; }
    }
  }
  function warParts(P, Q, parts) {
    const t = P.trd; if (!t || !t.paid) return;
    const x = t.paid.find(a => a[0] === Q.id); if (x && x[1] > 0.002) parts.tolls = 1 + Math.min(0.6, 8 * x[1]); // their tolls on our trade: a reason to take the strait
  }
  function treatyRate(v, A, B) {
    const da = A.trd && A.trd.part ? A.trd.part.find(a => a[0] === B.id) : null, db = B.trd && B.trd.part ? B.trd.part.find(a => a[0] === A.id) : null;
    const s = (da ? da[1] + da[2] + da[4] : 0) + (db ? db[1] + db[2] + db[4] : 0);
    return s > 0.02 ? v * (1 + Math.min(1, 2 * s)) : v; // merchants on both sides lobby for peace
  }
  function tradeV(v, A, B) { // complementary goods make a richer route
    const a = A.trd && A.trd.net, b = B.trd && B.trd.net; if (!a || !b || a.length !== NG || b.length !== NG) return v;
    let s = 0; for (let g = 0; g < NG; g++) s += GOODS[g].w * (Math.max(0, a[g]) * Math.max(0, -b[g]) + Math.max(0, b[g]) * Math.max(0, -a[g]));
    return v * (0.85 + 0.6 * Math.min(1, s));
  }
  function tick(dtY) {
    for (const P of ST.alive()) {
      fleetTick(P, dtY); // one loop for every realm (fewer hook calls than polTick)
      const t = P.trd; if (!t || !(t.inc > 0)) continue;
      P.tradeInc += t.inc;
      if (blk[P.id]) { const sea = P.trade.length ? P.trade.filter(x => x.sea).length / P.trade.length : 0; P.tradeInc *= 1 - 0.6 * Math.max(sea, P.coastShare * 0.5); }
    }
  }
  function aiPolicy(P) { P.navy = autoNavy(P); }
  let slowN = 0;
  function slow() {
    for (const id in blk) { const b = blk[id]; if (!live(by(+id)) || !live(by(b.by)) || !ST.atWar(+id, b.by)) delete blk[id]; }
    // the network is rebuilt every third slow tick (~150 years); a fall or a war breaks routes at once (onDied, onWar), blockades act each tick
    if (firstSlow || !seeded || ++slowN % 3 === 0) network();
    const tp = performance.now(); postsSlow(); prof.ps = (prof.ps || 0) + performance.now() - tp;
  }

  // ---------------- paid acts ----------------
  function plans(P) {
    const out = [], n = posts.filter(p => p.by === P.id).length, mx = maxPosts(P), R = seaRange(P);
    const why0 = !R ? T('you have no ships that carry trade') : portOf(P) < 0 ? T('you have no port') : n >= mx ? T('your merchants keep {n} posts; companies and ocean ships allow more', { n }) : null;
    const cand = why0 ? [] : postCands(P);
    for (const x of cand.slice(0, 3)) {
      const H = x.host ? by(x.host) : null;
      const cost = ST.price(P, 16) * (0.7 + x.d / Math.max(10, R)) * x.res * (1.4 - 0.4 * il(P, 'companies')) * (1.3 - 0.3 * Math.min(1, navIdx(P))) / clamp(0.6 + 0.4 * x.v, 0.6, 1.6);
      out.push({ act: 'post', arg: x.c, cost, reason: null, host: H ? H.id : 0, d: x.d, v: x.v, choke: x.choke });
    }
    if (why0 && !cand.length) out.push({ act: 'post', arg: -1, cost: ST.price(P, 16), reason: why0 });
    return out;
  }
  function act(P, a, pln) {
    if (a !== 'post') return; const c = +pln.arg; if (c < 0) return;
    foundPost(P, { c, host: F.own[c] || 0 }, true);
  }
  function dipPlans(P, Q, add, ctx) {
    if (!ctx.war) return;
    const fp = P.fleet || 0, fq = Q.fleet || 0;
    if (Q.coastShare > 0.1 && !blk[Q.id]) add('trade.blockade', 8 * ctx.sz * Math.pow(clamp(1.5 * (fq + 50) / (fp + 50), 0.4, 4), 1.2), fp < 20 ? T('you have no fleet') : ctx.cool);
    const s = seizable(P, Q);
    if (s) add('trade.seize', 14 * ctx.sz * Math.pow(clamp(1.5 * (fq + 50) / (fp + 50), 0.4, 4), 1.3), fp < 20 ? T('you have no fleet') : Q.cells - s.cells.length < 3 ? T('it is all they have left') : ctx.cool);
  }
  function dipAct(P, Q, a) {
    if (a === 'trade.blockade') { blk[Q.id] = { by: P.id, t: S.t, paid: true }; ST.chron(P, T('The fleet of {x} blockades the ports of {y}.', { x: ST.the(P), y: ST.the(Q) }), { icon: '⚓', key: true }); }
    else if (a === 'trade.seize') seizeFrom(P, Q, true);
  }

  // ---------------- recognition ----------------
  const RG = ST.recog;
  if (RG) {
    const share = (P, k) => P.trd && P.revenue > 0 ? (P.trd[k] || 0) / P.revenue : 0;
    const topBy = f => { let b = null, bv = 0; for (const Q of ST.alive()) { const v = f(Q); if (v > bv) { bv = v; b = Q; } } return b; };
    // the leader by some measure, remembered for the tick (destinies ask once per state: O(n²) otherwise)
    const topMemo = new Map(); let topT = null, topAl = null;
    const topOf = (k, f) => { const al = ST.alive(); if (topT !== E.stT || topAl !== al) { topMemo.clear(); topT = E.stT; topAl = al; } if (!topMemo.has(k)) topMemo.set(k, topBy(f)); return topMemo.get(k); };
    RG.destiny({ id: 'strait', n: 'master of the strait', ic: '⚓', desc: 'a strait, an isthmus or a pass in its hands, and every cargo through it pays', minAge: 50,
      score: P => { const t = P.trd; if (!t || !t.tl) return 0; let held = 0; for (const c in chT) { const r = chT[c]; if (r.v && r.h.length && r.h[0][0] === P.id && r.h[0][1] > 0.5) held++; } return held ? Math.min(share(P, 'tl') / 0.03, 1.5) : 0; } });
    RG.destiny({ id: 'entrepot', n: 'entrepôt of the world', ic: '🏛', desc: 'the goods of distant lands change hands in its markets', minAge: 50,
      score: P => { const t = P.trd; if (!t || !t.tr) return 0; return Math.min(share(P, 'tr') / 0.1, t.thru / Math.max(1e-6, 0.15 * G.vol) + 0.4) * (topOf('tr', Q => Q.trd ? Q.trd.tr : 0) === P ? 1.1 : 0.85); } });
    RG.destiny({ id: 'merchant', n: 'a merchant empire', ic: '💰', desc: 'factories and fleets on far coasts; richer from trade than from land', minAge: 50,
      score: P => { const n = P.trd ? P.trd.nPost || 0 : 0; if (!n) return 0; const inc = P.income ? P.income.trade : 0, land = P.income ? P.income.land : 0; return Math.min(n / 3, inc / Math.max(1e-6, 0.35 * (inc + land)), 0.5 + navIdx(P)); } });
    RG.destiny({ id: 'core', n: 'heart of the world-system', ic: '🌐', desc: 'the wealth of distant peripheries flows to its markets', minAge: 100,
      score: P => { const t = P.trd; if (!t || !(t.cp > 0)) return 0; return Math.min(t.cp / 0.06, (t.thru + t.im[0] + t.im[1] + t.im[2]) / Math.max(1e-6, 0.12 * G.vol)) * (topOf('cp', Q => Q.trd && Q.trd.cp > 0 ? Q.trd.cp * M(Q) : 0) === P ? 1.1 : 0.8); } });
    RG.era({ id: 'commerce', n: 'An age of commerce', ic: '🐫', scope: 'world', hold: 0.7, minYrs: 100,
      score: () => G.t == null ? 0 : Math.min(G.long / Math.max(1e-6, G.rev) / 0.012, G.spheres / 3),
      startText: () => T('An age of commerce: caravans and ships tie {n} worlds into one web of trade.', { n: G.spheres }),
      endText: (c, r) => T('The age of commerce fades after {y} years: the long routes thin out.', { y: Math.round(r.from - r.to) }) });
    RG.era({ id: 'worldeconomy', n: 'A world economy', ic: '🌐', scope: 'world', hold: 0.7, minYrs: 100,
      score: () => G.t == null ? 0 : Math.min(G.ocean / Math.max(1e-6, G.rev) / 0.01, G.oSpheres / 4),
      startText: () => T('A world economy: ocean lanes link {n} worlds, and prices on one shore move prices on the other.', { n: G.oSpheres }),
      endText: (c, r) => T('The world economy breaks apart after {y} years.', { y: Math.round(r.from - r.to) }) });
    RG.record({ id: 'fleet', n: 'Greatest fleet', value: P => P.fleet || 0, fmt: v => T('{n} sailors and marines', { n: ST.fmtN(Math.round(v)) }), min: 20000, text: 'World record: {p} puts to sea the greatest fleet the world has seen ({v}).' });
    RG.record({ id: 'routes', n: 'Greatest entrepôt', value: P => P.trd && G.vol > 0 ? Math.round(100 * P.trd.thru / G.vol) : 0, fmt: v => T('{n}% of the world\'s trade passes through it', { n: v }), min: 15, text: 'World record: more of the world\'s trade passes through {p} than through any market before ({v}).' });
  }

  // ---------------- UI ----------------
  const ROLE = P => { const t = P.trd; if (!t || !t.t) return null; if (t.tr > 0 && t.tr / M(P) > 0.06) return 'entrepot'; if (t.cp > 0.04) return 'core'; if (t.raw > 0.12 && t.cp < -0.005) return 'periphery'; return null; };
  const ROLE_N = { entrepot: 'entrepôt', core: 'core', periphery: 'periphery' };
  function goodsLine(P, K) {
    const t = P.trd, ex = [], im = [];
    for (let g = 0; g < NG; g++) { const gd = GOODS[g]; if (t.exG && t.exG[g] > 0.004 * M(P)) ex.push(`<span data-tip="${K.esc(T(gd.n))}">${gd.ic}</span>`); if (t.imG && t.imG[g] > 0.004 * M(P)) im.push(`<span data-tip="${K.esc(T(gd.n))}">${gd.ic}</span>`); }
    return { ex: ex.join(' '), im: im.join(' ') };
  }
  function tradeSection(P, own) {
    const K = ST.uiKit, esc = K.esc, pct = K.pct, t = P.trd; if (!t || !t.t) return '';
    const Mi = M(P), gl = goodsLine(P, K);
    let h = `<div class="lbl" data-tip="${esc(T('Goods follow the land: grain from surplus plains, metals from the hills, timber from forests, horses from the steppe, spices and ivory from the tropics, silk and fine wares from advanced workshops, slaves from raiding. They flow to whoever lacks them along the cheapest chain of borders, sea lanes, treaties and trading posts, and every realm on the way takes a margin.'))}">${T('Trade network ⓘ')}</div>`;
    h += `<div class="small">${SEQm(`${T('Exports')}: ${gl.ex || '—'}`, `${T('Imports')}: ${gl.im || '—'}`)}</div>`;
    const inc = [];
    if (t.tr > 0.005 * Mi) inc.push(T('transit {x}', { x: pct(t.tr / Mi) }));
    if (t.tl > 0.005 * Mi) inc.push(T('tolls {x}', { x: pct(t.tl / Mi) }));
    if (t.pr > 0.005 * Mi) inc.push(T('workshops {x}', { x: pct(t.pr / Mi) }));
    if (t.po > 0.005 * Mi) inc.push(T('trading posts {x}', { x: pct(t.po / Mi) }));
    if (inc.length) h += `<div class="small" data-tip="${esc(T('What the network earns this realm, as a share of revenue: a margin on goods carried through its markets, tolls at the chokepoints it holds, the work its craftsmen add to raw imports, and its factors\' cut abroad. It is counted under Trade & tolls.'))}">💰 ${SEQm(inc)}</div>`;
    const role = ROLE(P);
    if (role) h += `<div class="small" data-tip="${esc(T('Core: captures more of the value of trade than it ships raw. Periphery: ships grain, metals, spices or slaves raw while others take the margin, and its producing land carries a heavier burden.'))}">${role === 'periphery' ? '⛏' : role === 'core' ? '🌐' : '🏛'} ${T('Place in the world-system: {r}', { r: T(ROLE_N[role]) })} ⓘ</div>`;
    const d = t.dep;
    if (d && (d.food > 0.05 || d.strat > 0.05 || d.lux > 0.05)) h += `<div class="small" data-tip="${esc(T('How much of what this realm needs comes from or through others. If a route breaks (war, collapse, embargo, blockade) the shortfall hits at once.'))}">${T('Depends on imports: grain {f}, metals/timber/horses {s}, luxuries {l} ⓘ', { f: pct(d.food), s: pct(d.strat), l: pct(d.lux) })}</div>`;
    const deps = (t.part || []).filter(a => a[1] + a[2] + a[3] > 0.05).slice(0, 4);
    for (const a of deps) { const Q = by(a[0]); if (!Q) continue; h += `<div class="small m">${K.flagOf(Q, 14)} ${DETm(esc(Q.name), a[5] ? T('source') : T('carries your goods'), a[1] > 0.03 && '🌾 ' + pct(a[1]), a[2] > 0.03 && '⛏ ' + pct(a[2]), a[3] > 0.03 && '🧵 ' + pct(a[3]))}</div>`; }
    for (const [hid, v] of t.paid || []) { const H = by(hid); if (H && v >= 0.005) h += `<div class="small bad">⚓ ${T('{h} tolls your trade: {x} of revenue', { h: esc(H.name), x: pct(v) })}</div>`; }
    const held = []; for (const ch of chokes) { const r = chT[ch.c]; if (r && r.h.length && r.h[0][0] === P.id) held.push(ch); }
    for (const ch of held.slice(0, 4)) h += `<div class="small">⚓ ${DETm(T('You hold {c}', { c: esc(chokeName(ch)) }), !chT[ch.c].v && T('no traffic'))}</div>`;
    if (t.brk && t.brk.v > 0.02) h += `<div class="small bad">💔 ${T('Broken trade routes: legitimacy {x}', { x: '−' + Math.round(15 * t.brk.v) + '%' })}</div>`;
    if (blk[P.id]) { const B = by(blk[P.id].by); h += `<div class="small bad">⚓ ${T('Blockaded by {b}', { b: B ? esc(B.name) : '?' })}</div>`; }
    // fleet
    if (P.kind !== 'nomad' && (P.fleet > 1 || seaRange(P))) h += `<div class="small" data-tip="${esc(T('Ships, sailors and marines, paid from the army head by the naval policy. A fleet secures your sea lanes against pirates, blockades enemy ports, seizes straits in war and weighs in wars between coastal states.'))}">⛵ ${T('Fleet: {n} ({x} of a full navy for your size) ⓘ', { n: ST.fmtN(Math.round(P.fleet || 0)), x: pct(Math.min(1.5, navIdx(P))) })}</div>`;
    // posts
    const mine = posts.filter(p => p.by === P.id);
    for (const p of mine) { const H = F.own[p.c] ? by(F.own[p.c]) : null; h += `<div class="small">🏬 ${DETm(H ? T('Trading post in {h}', { h: esc(H.name) }) : T('Trading post on the coast of {r}', { r: T(W.REGIONS[W.region[p.c]] || '?') }), T('since {t}', { t: K.when(p.t) }))}</div>`; }
    if (own) for (const p of ST.ext.plans(P).filter(x => x.mod === 'trade' && x.act === 'post')) {
      const H = p.host ? by(p.host) : null, lb = p.arg < 0 ? T('🏬 Found a trading post') : p.choke != null ? T('🏬 Trading post at {c}', { c: esc(chokeName(chokes.find(c => c.c === p.choke) || { c: p.choke, k: 'strait' })) }) : H ? T('🏬 Trading post in {h}', { h: esc(H.name) }) : T('🏬 Trading post on the coast of {r}', { r: T(W.REGIONS[W.region[p.arg]] || '?') });
      h += K.tpButton(`data-xact="trade:post" data-arg="${p.arg}"`, lb, p.cost, p.key, p.reason, T('A factory, warehouses and a quay on a foreign coast: no province, but a foothold that taps the trade there. Cheap close to home, with a fleet and companies, on a rich coast or at a weak host.'));
    }
    return h;
  }
  function navySection(P, own) {
    if (!own || P.kind === 'nomad' || !seaRange(P)) return '';
    const K = ST.uiKit, esc = K.esc, cur = P.navy == null ? autoNavy(P) : P.navy;
    const opts2 = [[0, '⚓ No navy'], [0.1, '⛵ Coastal squadrons'], [0.2, '🚢 A battle fleet'], [0.3, '⚓ Rule the waves']];
    let near = 0; for (const [v] of opts2) if (Math.abs(v - cur) < Math.abs(near - cur)) near = v;
    return `<div class="lbl" data-tip="${esc(T('A share of the army head that goes to ships, sailors and marines. Fleets protect your sea lanes and trading posts, blockade enemy ports and seize straits in war; the army is smaller by what the ships cost.'))}">${T('Navy ⓘ')}</div><div class="seg small">` +
      opts2.map(([v, l]) => `<button data-xui="trade" data-navy="${v}" class="${near === v ? 'on' : ''}">${T(l)}</button>`).join('') + `</div>`;
  }
  function ovrLine(P) {
    const t = P.trd, K = ST.uiKit; if (!t || !t.t) return '';
    const role = ROLE(P), gl = goodsLine(P, K); if (!role && !gl.ex && !gl.im) return '';
    return `<div class="small">🐫 ${DETm(`${T('Trade')}: ${gl.ex || '—'} → ${gl.im || '—'}`, role && T(ROLE_N[role]))}</div>`;
  }
  function worldSection() {
    const K = ST.uiKit, esc = K.esc;
    if (G.t == null) return '';
    let h = `<div class="lbl" data-tip="${esc(T('The greatest flows of goods between realms, the markets they pass through, and the straits and passes that tax them.'))}">${T('World trade ⓘ')}</div>`;
    h += `<div class="small m">${SEQm(T('Goods moving between realms: {x} of their revenue', { x: K.pct(G.vol / Math.max(1e-6, G.rev)) }), T('long-distance {x}', { x: K.pct(G.long / Math.max(1e-6, G.vol)) }))}</div>`;
    const nm = id => { const P = by(id); return P ? `<span data-pid="${id}">${esc(P.name)}</span>` : '?'; };
    for (const f of flows.filter(x => x.hops >= 2).slice(0, 5)) h += `<div class="small">${GOODS[f.g].ic} ${DETm(`${nm(f.i)} → ${nm(f.j)}`, f.via.length > 0 && `<span class="m">${T('via {v}', { v: f.via.slice(0, 3).map(nm).join(', ') + (f.via.length > 3 ? ' …' : '') })}</span>`)}</div>`;
    const ent = ST.alive().filter(P => P.trd && P.trd.thru > 0).sort((a, b) => b.trd.thru - a.trd.thru).slice(0, 4);
    if (ent.length) h += `<div class="small">🏛 ${T('Entrepôts')}: ${ent.map(P => `${nm(P.id)} <span class="m">${K.pct(P.trd.thru / Math.max(1e-6, G.vol))}</span>`).join(', ')}</div>`;
    const cs = chokes.filter(ch => chT[ch.c] && chT[ch.c].v > 0 && chT[ch.c].h.length).sort((a, b) => chT[b.c].v - chT[a.c].v).slice(0, 5);
    for (const ch of cs) h += `<div class="small">⚓ ${DETm(esc(chokeName(ch)), T('held by {p}', { p: chT[ch.c].h.map(([p]) => nm(p)).join(', ') }))}</div>`;
    const ps = posts.slice(-4); if (ps.length) h += `<div class="small">🏬 ${T('Trading posts')}: ${ps.map(p => nm(p.by)).join(', ')}${posts.length > 4 ? ' …' : ''}</div>`;
    return h;
  }
  const GOLD = [235, 190, 70], TEAL = [70, 200, 190], VIO = [160, 110, 200], GREY = [120, 130, 150];
  function paint(data) {
    const col = {}; for (const P of ST.alive()) { const r = ROLE(P); col[P.id] = r === 'entrepot' ? TEAL : r === 'core' ? GOLD : r === 'periphery' ? VIO : GREY; }
    for (const c of W.landIdx) { const o = F.own[c]; if (!o) continue; const k = col[o] || GREY, j = c * 4; data[j] = k[0]; data[j + 1] = k[1]; data[j + 2] = k[2]; data[j + 3] = k === GREY ? 60 : 130; }
    detect();
    for (const ch of chokes) { const r = chT[ch.c]; if (!r || !r.v) continue; for (const c of ch.ring) { const j = c * 4; data[j] = 255; data[j + 1] = 90; data[j + 2] = 60; data[j + 3] = 230; } }
    for (const p of posts) { const j = p.c * 4; data[j] = 255; data[j + 1] = 255; data[j + 2] = 255; data[j + 3] = 240; }
  }
  function pixels(out, OW, OS) {
    const K = ST.uiKit; if (!edges.length) return; const vs = edges.map(e => e.v).sort((a, b) => a - b), mx = vs[Math.floor(vs.length * 0.85)] || vs[vs.length - 1]; if (!mx) return;
    for (const e of edges) {
      const A = by(e.a), B = by(e.b); if (!live(A) || !live(B)) continue; const f = Math.min(1, Math.sqrt(e.v / mx)); if (f < 0.1) continue;
      const col = e.m === 0 ? [255, 214, 110] : e.m === 2 ? [255, 255, 255] : e.m === 3 ? [200, 230, 140] : [150, 208, 236], a = 110 + 130 * f, wide = f > 0.5;
      if (e.pts && e.pts.length > 1) { K.line(out, OW, OS, A.cap, e.pts[0], col, a * 0.7, [3, 2], false); for (let k = 0; k + 1 < e.pts.length; k++) K.line(out, OW, OS, e.pts[k], e.pts[k + 1], col, a, null, wide); K.line(out, OW, OS, e.pts[e.pts.length - 1], B.cap, col, a * 0.7, [3, 2], false); }
      else K.line(out, OW, OS, A.cap, B.cap, col, a, e.m === 0 ? null : [6, 4], wide);
    }
  }
  function tip(c, layer) {
    if (!chokeAt) return ''; const k = chokeAt[c]; if (k < 0) { const p = posts.find(x => x.c === c); if (!p) return ''; const P = by(p.by); return P ? T('Trading post of {p}', { p: ST.uiKit.esc(P.name) }) : ''; }
    const ch = chokes[k], r = chT[ch.c]; if (!r || (!r.v && layer !== 'trade')) return '';
    return `⚓ ${DETm(ST.uiKit.esc(chokeName(ch)), r.h.length > 0 && T('held by {p}', { p: r.h.map(([p]) => by(p) ? ST.uiKit.esc(by(p).name) : '?').join(', ') }), !r.v && T('no traffic'))}`;
  }
  function relTags(P, Q) {
    const K = ST.uiKit, out = [], t = P.trd; if (!t || !t.part) return '';
    const a = t.part.find(x => x[0] === Q.id);
    if (a && !a[5] && (a[1] + a[2] + a[3]) > 0.05) out.push(`<span class="tag trade" data-tip="${K.esc(T('Your imports pass through their markets.'))}">${T('middleman')}</span>`);
    const pd = (t.paid || []).find(x => x[0] === Q.id); if (pd && pd[1] >= 0.005) out.push(`<span class="tag war" data-tip="${K.esc(T('They hold a chokepoint on your trade routes and toll what passes.'))}">${T('tolls {x}', { x: K.pct(pd[1]) })}</span>`);
    if (posts.some(p => p.by === P.id && F.own[p.c] === Q.id)) out.push(`<span class="tag trade">${T('your trading post')}</span>`);
    if (posts.some(p => p.by === Q.id && F.own[p.c] === P.id)) out.push(`<span class="tag">${T('their trading post')}</span>`);
    if (blk[Q.id] && blk[Q.id].by === P.id) out.push(`<span class="tag war">${T('blockaded')}</span>`);
    return out.join(' ');
  }

  ST.ext.register('trade', {
    order: 40,
    polFields: { trd: () => ({}), fleet: 0, navy: null },
    transient: ['trPort', 'trPortT'],
    reset() { slowN = 0; posts = []; nextPost = 1; blk = {}; chT = {}; edges = []; flows = []; G = { vol: 0, long: 0, ocean: 0, spheres: 0, oSpheres: 0, rev: 1, t: null }; hist = []; breaks = []; seeded = false; firstSlow = true; seaCache.clear(); richCoast = null; coastStatic = null; },
    serialize: () => ({ posts, nextPost, blk, chT, edges, flows, G, hist, breaks, seeded, slowN }),
    deserialize(o) {
      if (!o) return;
      posts = o.posts || []; nextPost = o.nextPost || posts.reduce((m, p) => Math.max(m, p.id + 1), 1); blk = o.blk || {}; chT = o.chT || {}; edges = o.edges || []; flows = o.flows || [];
      G = o.G || G; hist = o.hist || []; breaks = o.breaks || []; seeded = !!o.seeded; slowN = o.slowN || 0;
    },
    tick, slow, legit, warParts, treatyRate, tradeV, warTick, aiPolicy, plans, act, dipPlans, dipAct,
    on: {
      died: onDied, warStart: onWar,
      warEnd({ w }) { const k = wkey(w); for (const id in blk) if (blk[id].w === k || (blk[id].paid && !ST.atWar(+id, blk[id].by))) delete blk[id]; },
    },
    check() {
      const bad = [];
      for (const P of ST.alive()) { if (!Number.isFinite(P.fleet) || P.fleet < 0) bad.push(`P${P.id} fleet ${P.fleet}`); const t = P.trd; if (t && t.inc != null && !Number.isFinite(t.inc)) bad.push(`P${P.id} trade income NaN`); }
      for (const p of posts) if (!live(by(p.by))) bad.push(`post ${p.id} of dead ${p.by}`);
      return bad;
    },
    debugSummary() {
      detect();
      const L = ST.alive(), held = Object.values(chT).filter(r => r.v > 0 && r.h.length).length;
      const top = L.filter(P => P.trd && P.trd.thru).sort((a, b) => b.trd.thru - a.trd.thru)[0];
      const fleets = L.filter(P => P.fleet > 100).length;
      const inc = L.reduce((s, P) => s + (P.trd && P.trd.inc ? P.trd.inc : 0), 0), rev = G.rev; // saved: P.revenue is recomputed on load
      return `chokepoints ${chokes.length} (${chokes.filter(c => c.k === 'strait').length} straits, ${chokes.filter(c => c.k === 'isthmus').length} isthmuses, ${chokes.filter(c => c.k === 'pass').length} passes), with traffic ${held}; edges ${edges.length}; vol ${G.vol} (${(100 * G.vol / Math.max(1e-6, G.rev)).toFixed(1)}% rev), long ${G.long}, ocean ${G.ocean}, spheres ${G.spheres}/${G.oSpheres}; network income ${(100 * inc / Math.max(1e-6, rev)).toFixed(2)}% rev; posts ${posts.length}; fleets ${fleets}; blockades ${Object.keys(blk).length}; breaks ${breaks.length}` + (top ? `; top entrepôt ${top.base} thru ${(100 * top.trd.thru / Math.max(1e-6, G.vol)).toFixed(0)}%` : '');
    },
    ui: {
      chips: { tolls: 'their tolls on our trade', brokenTrade: 'broken trade routes', plantations: 'export plantations & mines' },
      acts: {
        'trade.blockade': ['⚓ Blockade their ports', 'Your fleet closes their harbours: their sea trade stops while the war lasts. Cheap when your fleet is much the stronger.'],
        'trade.seize': ['⚓ Seize their strait', 'Land marines and take the shore of the most lucrative strait they hold; its tolls become yours. Cheap with a fleet much stronger than theirs.'],
      },
      sections: [{ tab: 'for', html: tradeSection }, { tab: 'pol', html: navySection }, { tab: 'ovr', html: ovrLine }, { tab: 'wld', html: () => worldSection(), wire: (P, own, el) => el.querySelectorAll('[data-pid]').forEach(s => { s.style.cursor = 'pointer'; s.onclick = () => { const Q = by(+s.dataset.pid); if (Q) { try { Render.flyTo(W.lat[Q.cap], W.lon[Q.cap]); } catch (e) {} } }; }) }],
      layers: [{ id: 'trade', label: 'World trade', paint, pixels, legend: () => `<div>${T('World trade')}</div><div class="cat"><span class="bl" style="border-top:2px solid #ffd66e"></span>${T('Goods by land (thicker: more)')}</div><div class="cat"><span class="bl" style="border-top:2px solid #96d0ec"></span>${T('Goods by sea')}</div><div class="cat"><span class="bl" style="border-top:2px dashed #ffffff"></span>${T('To a trading post')}</div><div class="cat"><span class="sw" style="background:#ff5a3c"></span>${T('Chokepoint with traffic (strait, isthmus, pass)')}</div><div class="cat"><span class="sw" style="background:#46c8be88"></span>${T('Entrepôt')}</div><div class="cat"><span class="sw" style="background:#ebbe4688"></span>${T('Core: captures the value of trade')}</div><div class="cat"><span class="sw" style="background:#a06ec888"></span>${T('Periphery: ships raw goods')}</div>` }],
      tip, relTags,
      click(d, P) { if (d.navy != null && P && P.id === E.playerId) { P.navy = clamp(+d.navy, 0, 0.35); E.ver++; } },
    },
  });

  // chokepoints are world geometry, like the core's neighbour tables: find them when a game or save is loaded, not inside a tick
  ST.on('loaded', () => { try { if (W.land && W.landIdx && ST.ext.get('trade')) detect(); } catch (e) { console.error(e); } });
  ST.on('firstState', () => { try { if (ST.ext.get('trade')) detect(); } catch (e) { console.error(e); } });

  // ---------------- API (the shocks pillar and others) ----------------
  ST.trade = {
    GOODS, opts,
    // per-polity: { food, strat, lux, rev } shares of its needs/revenue that come from or through others
    dep: P => (P && P.trd && P.trd.dep) || { food: 0, strat: 0, lux: 0, rev: 0 },
    // how much of P's food, strategic goods, luxuries and revenue comes from or through Q (0..1 each); role: 'source' | 'via'
    depOn(P, Q) { const a = P && P.trd && P.trd.part ? P.trd.part.find(x => x[0] === (Q && Q.id != null ? Q.id : Q)) : null; return a ? { food: a[1], strat: a[2], lux: a[3], rev: a[4], role: a[5] ? 'source' : 'via' } : { food: 0, strat: 0, lux: 0, rev: 0, role: null }; },
    partners: P => ((P && P.trd && P.trd.part) || []).map(a => ({ id: a[0], food: a[1], strat: a[2], lux: a[3], rev: a[4], role: a[5] ? 'source' : 'via' })),
    goods: P => GOODS.map((g, k) => ({ id: g.id, net: P.trd && P.trd.net ? P.trd.net[k] || 0 : 0, ex: P.trd && P.trd.exG ? P.trd.exG[k] || 0 : 0, im: P.trd && P.trd.imG ? P.trd.imG[k] || 0 : 0 })),
    income: P => P.trd ? { transit: P.trd.tr || 0, tolls: P.trd.tl || 0, workshops: P.trd.pr || 0, posts: P.trd.po || 0 } : null,
    role: ROLE, coreIndex: P => (P.trd && P.trd.cp) || 0,
    flows: () => flows.slice(), edges: () => edges.slice(), world: () => Object.assign({}, G), breaks: () => breaks.slice(),
    chokepoints: () => { detect(); return chokes.map(ch => ({ c: ch.c, kind: ch.k, name: chokeName(ch), traffic: chT[ch.c] ? chT[ch.c].v : 0, holders: chT[ch.c] ? chT[ch.c].h.slice() : holders(ch) })); },
    _prof: prof, posts: () => posts.slice(), fleet: P => P.fleet || 0, navIdx, blockaded: id => !!blk[id], seaRange,
    // fire a route break yourself (e.g. a shock): loss = { food, strat, lux, rev } shares
    breakRoute: (P, why, via, loss) => brokeRoute(P, why, via || [], Object.assign({ food: 0, strat: 0, lux: 0, rev: 0 }, loss)),
  };
})();
