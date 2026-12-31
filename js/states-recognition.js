// =====================================================================
// P9 — recognising the system (docs/state-phase-fantasies.md §3, docs/states-ext-api.md).
//  (a) state destinies: held while their conditions hold, with hysteresis (a destiny is gained at score ≥ 1 and kept down to
//      its `hold` score), chronicle lines on gain and loss, the world's first holder noted. Other modules register their own.
//  (b) world records: the largest, most populous, longest-lived realm, the longest dynasty.
//  (c) eras: named periods detected per cultural sphere or for the world (warring states, systemic collapse); registry.
//  (d) the World politics tab (also reachable without a state from the pick screen) and the "Spheres & eras" map layer;
//      other modules add sections to the tab (tab id 'wld') and layers of their own.
// API: States.recog = { destiny(def), era(def), record(def), sphereOf(P), setSphere(fn), sphereName(id), held(P), progress(P),
//      eras(), activeEras(), records(), spheres() }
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
  const by = id => ST.by(id), live = P => !!P && P.died === null;
  const age = (t0) => t0 - S.t;
  const QUIET = 300; // a destiny regained within this many years comes back without a chronicle line

  const iconMarkup = def => def.iconId ? `<span data-icon="${def.iconId}">${def.ic}</span>` : def.ic;
  const eventIcon = def => def.iconId ? { detail: { icon: def.ic, iconId: def.iconId } } : { icon: def.ic };

  // ---------------- registries ----------------
  const DEST = [], ERAS = [], RECS = [];
  // destiny: { id, n (name), ic, desc (what it means), score(P, ctx) → ≥ 1 when met, hold (default 0.85), minAge (years of statehood) }
  function destiny(def) { if (DEST.some(d => d.id === def.id)) throw new Error('recognition: destiny ' + def.id + ' twice'); DEST.push(Object.assign({ hold: 0.85, minAge: 0 }, def)); }
  // era: { id, n, ic, scope: 'sphere' | 'world', score(ctx) → ≥ 1 starts it, hold (default 0.7), minYrs (default 60), startText(ctx), endText(ctx, rec), onEnd(ctx, rec) }
  //   ctx (sphere): { id, name, pols, govPop, top, topShare, warsN (wars begun among its states in the last 100 years), falls (realms
  //   of 12+ provinces fallen in 150 years), drop (fall of its governed population from its 200-year high) }; world: the same over all
  function era(def) { if (ERAS.some(e => e.id === def.id)) throw new Error('recognition: era ' + def.id + ' twice'); ERAS.push(Object.assign({ scope: 'sphere', hold: 0.7, minYrs: 60 }, def)); }
  // record: { id, n, value(P) → number, fmt(v) → text, min (smallest value worth a record), text: chronicle template with {p} {v} }
  function record(def) { RECS.push(def); }

  // cultural spheres: by default the macro-region of the capital; the identity or faith pillar may replace this
  let sphereFn = P => W.region[P.cap];
  let sphereNameFn = id => T(W.REGIONS[id] || '?');
  const sphereOf = P => { try { return sphereFn(P); } catch (e) { return W.region[P.cap]; } };

  // ---------------- state ----------------
  let firsts = {}, recs = {}, eraLog = [], active = {}, warLog = [], fallLog = [], gHist = {};
  const polFields = { dest: () => ({}), destRec: () => ({}), rg: () => ({}) }; // held destinies {id: since}; {id: {lostT, shown}}; misc marks (survived, unified, droughts)

  // ---------------- (a) destinies ----------------
  function ctxOf() {
    const L = ST.alive(); let big = null, big2 = 0;
    for (const P of L) { if (!big || P.cells > big.cells) { big2 = big ? big.cells : big2; big = P; } else if (P.cells > big2) big2 = P.cells; }
    const oldHouses = L.filter(P => P.dynasty).sort((a, b) => b.dynasty.from - a.dynasty.from).slice(0, 5); // the five oldest ruling houses
    return { L, biggest: big, second: big2, oldHouses };
  }
  let seeded = false; // destinies and records already true when the module first runs (an older save) are not news
  function evalDest(P, ctx) {
    const rec = P.destRec, held = P.dest, mine = P.id === E.playerId;
    for (const d of DEST) {
      if (age(P.born) < d.minAge) continue;
      let sc = 0; try { sc = +d.score(P, ctx) || 0; } catch (e) { console.error('[recognition] ' + d.id, e); continue; }
      const has = held[d.id] != null;
      if (!has && sc >= 1) {
        held[d.id] = S.t; const r = rec[d.id] || (rec[d.id] = {});
        const first = !firsts[d.id]; if (first) firsts[d.id] = { t: S.t, pid: P.id, name: P.name };
        const quiet = r.lostT != null && r.lostT - S.t < QUIET;
        if (!quiet && seeded) ST.chron(P, T(first ? 'A first in the world — {p} becomes {n} {ic}: {d}' : 'Destiny: {p} becomes {n} {ic}: {d}', { p: ST.the(P), n: T(d.n), ic: d.ic, d: T(d.desc) }), { ...eventIcon(d), key: mine, big: first && (mine || P.kind === 'empire'), quiet: !mine && !first, world: first });
        if (seeded) ST.ext.event('destiny', { P, id: d.id, on: true, first });
      } else if (has && sc < d.hold) {
        delete held[d.id]; const r = rec[d.id] || (rec[d.id] = {}); r.lostT = S.t;
        if (mine) ST.chron(P, T('{p} is no longer {n} {ic}.', { p: ST.the(P), n: T(d.n), ic: d.ic }), { ...eventIcon(d), key: true });
        ST.ext.event('destiny', { P, id: d.id, on: false });
      }
    }
  }
  // every destiny with the polity's progress towards it (for the UI): [{ def, score, held, since }]
  function progress(P) { const ctx = ctxOf(); return DEST.map(d => { let s = 0; try { s = +d.score(P, ctx) || 0; } catch (e) {} return { def: d, score: s, held: P.dest && P.dest[d.id] != null, since: P.dest ? P.dest[d.id] : null }; }); }
  const held = P => DEST.filter(d => P.dest && P.dest[d.id] != null);

  // ---------------- (b) records ----------------
  function evalRecords(ctx) {
    for (const r of RECS) {
      let best = null, bv = -Infinity;
      for (const P of ctx.L) { const v = r.value(P); if (v > bv) { bv = v; best = P; } }
      if (!best || bv < r.min) continue;
      const cur = recs[r.id];
      if (!cur || bv > cur.v * 1.02) {
        const newHolder = !cur || cur.pid !== best.id;
        recs[r.id] = { v: bv, pid: best.id, name: best.name, t: S.t };
        if (seeded && newHolder && (!cur || bv > cur.v * 1.1)) ST.chron(best, T(r.text, { p: ST.the(best), v: r.fmt(bv) }), { icon: '🏆', key: best.id === E.playerId, quiet: best.id !== E.playerId && best.kind !== 'empire', world: best.kind === 'empire' });
      }
    }
  }

  // ---------------- (c) eras ----------------
  let lastStats = null; // the stats of the last slow tick (sphereStats(true) also advances the 200-year population history)
  function sphereStats(advance) {
    const sp = new Map(), mk = id => { let x = sp.get(id); if (!x) sp.set(id, x = { id, name: sphereNameFn(id), pols: [], govPop: 0, top: null, topShare: 0, warsN: 0, falls: 0, drop: 0 }); return x; };
    const all = { id: 'world', name: T('the world'), pols: [], govPop: 0, top: null, topShare: 0, warsN: 0, falls: 0, drop: 0 };
    for (const P of ST.alive()) { const x = mk(sphereOf(P)); x.pols.push(P); x.govPop += P.pop; all.pols.push(P); all.govPop += P.pop; if (!x.top || P.pop > x.top.pop) x.top = P; if (!all.top || P.pop > all.top.pop) all.top = P; }
    for (const x of [...sp.values(), all]) x.topShare = x.top && x.govPop ? x.top.pop / x.govPop : 0;
    for (const w of warLog) if (w.t - S.t <= 100) { if (w.sa === w.sb) { const x = sp.get(w.sa); if (x) x.warsN++; } all.warsN++; }
    for (const f of fallLog) if (f.t - S.t <= 150) { mk(f.s).falls++; all.falls++; }
    if (advance) for (const x of [...sp.values(), all]) { const h = gHist[x.id] || (gHist[x.id] = []); h.push([S.t, x.govPop]); while (h.length && h[0][0] - S.t > 200) h.shift(); const mx = Math.max(...h.map(v => v[1])); x.drop = mx > 0 ? clamp(1 - x.govPop / mx, 0, 1) : 0; }
    else for (const x of [...sp.values(), all]) { const h = gHist[x.id] || []; const mx = Math.max(x.govPop, ...h.map(v => v[1])); x.drop = mx > 0 ? clamp(1 - x.govPop / mx, 0, 1) : 0; }
    if (advance) for (const id in gHist) if (id !== 'world' && !sp.has(+id)) { const h = gHist[id]; h.push([S.t, 0]); while (h.length && h[0][0] - S.t > 200) h.shift(); if (h.every(v => !v[1])) delete gHist[id]; }
    return (lastStats = { list: [...sp.values()], all });
  }
  function evalEras() {
    const st = sphereStats(true);
    for (const e of ERAS) {
      const ctxs = e.scope === 'world' ? [st.all] : st.list;
      const seen = new Set();
      for (const c of ctxs) {
        const k = e.id + ':' + c.id; seen.add(k);
        let sc = 0; try { sc = +e.score(c) || 0; } catch (x) { console.error('[recognition] era ' + e.id, x); continue; }
        const a = active[k];
        if (!a && sc >= 1) {
          active[k] = { id: e.id, sphere: c.id, name: c.name, from: S.t, peak: sc };
          ST.chron(c.top, e.startText ? e.startText(c) : T('{e} begins in {s}.', { e: T(e.n), s: c.name }), { ...eventIcon(e), world: true, big: true });
          ST.ext.event('era', { id: e.id, sphere: c.id, on: true, ctx: c });
        } else if (a) {
          a.peak = Math.max(a.peak, sc);
          if (sc < e.hold && a.from - S.t >= e.minYrs) endEra(e, k, c);
        }
      }
      for (const k in active) if (k.startsWith(e.id + ':') && !seen.has(k)) endEra(e, k, null); // the sphere has no states left
    }
  }
  function endEra(e, k, c) {
    const a = active[k]; delete active[k];
    const rec = { id: e.id, sphere: a.sphere, name: a.name, from: a.from, to: S.t };
    eraLog.push(rec); if (eraLog.length > 60) eraLog.shift();
    if (e.onEnd) try { e.onEnd(c, rec); } catch (x) { console.error(x); }
    ST.chron(c && c.top ? c.top : null, e.endText ? e.endText(c, rec) : T('{e} in {s} is over after {y} years.', { e: T(e.n), s: a.name, y: Math.round(a.from - S.t) }), { ...eventIcon(e), world: true });
    ST.ext.event('era', { id: e.id, sphere: a.sphere, on: false, ctx: c, rec });
  }

  // ---------------- seeded destinies (fantasies the game already supports) ----------------
  destiny({ id: 'legible', n: 'a state that sees', ic: '👁', desc: 'counted, surveyed and taxed to the hills — and the peasants stay', minAge: 100,
    score: P => P.kind === 'nomad' ? 0 : Math.min(P.legMean / 0.5, (P.control || 0) / 0.45, P.cells / 6, 0.3 / Math.max(0.05, clamp((P.fledRate || 0) / Math.max(1, P.pop) * 300, 0, 1))) });
  destiny({ id: 'hydraulic', n: 'a hydraulic state', ic: '🌾', desc: 'canals and granaries carried it through drought', minAge: 100,
    score: P => P.kind === 'nomad' ? 0 : Math.min(((P.inst && P.inst.canals) || 0) / 0.8, P.granary / 2.5, (P.rg.droughts || 0) >= 1 ? 1.5 : 0.6) });
  destiny({ id: 'dynasty', n: 'a long dynasty', ic: '👑', desc: 'three centuries of one ruling house, among the oldest on earth', score: (P, c) => P.dynasty ? age(P.dynasty.from) / 300 * (c.oldHouses.includes(P) ? 1 : 0) : 0 });
  destiny({ id: 'phoenix', n: 'an empire restored', ic: '🏺', desc: 'a fallen realm\'s name, capital and core, taken back',
    score: P => { if (!P.neo) return 0; const M = ST.memory, c = M && M.claimsOf(P.id).find(x => x.why === 'realm' && x.base === P.base);
      if (c) return M.heldShare(c, P.id) / 0.5; const D = E.dark.find(x => x.base === P.base), O = D && by(D.id); return O ? P.cells / Math.max(6, 0.5 * O.peakCells) : 0; } });
  destiny({ id: 'unifier', n: 'the unifier', ic: '🐉', desc: 'ended an age of warring states and rules its world', score: P => { const u = P.rg.unified; if (!u || u.sphere !== sphereOf(P)) return 0; const x = (lastStats || sphereStats(false)).list.find(s => s.id === u.sphere); return x && x.govPop ? (P.pop / x.govPop) / 0.6 : 0; } });
  destiny({ id: 'world', n: 'a world-empire', ic: '🌍', desc: 'the largest realm on earth, and held together', score: (P, c) => P.cells / 120 * (c.biggest === P ? 1 : 0.6) * (P.cohesion > 0.3 ? 1 : 0.8) });
  destiny({ id: 'thalassocracy', n: 'a thalassocracy', ic: '⛵', desc: 'rich on every cargo that passes', score: P => P.shadow !== 'maritime' ? 0 : Math.min(P.trade.filter(t => t.sea).length / 3, P.coastShare / 0.5, ((P.tradeIncLast || 0) / Math.max(1, P.revenue)) / 0.2) });
  destiny({ id: 'rivals', n: 'an eternal rival', ic: '⚔', desc: 'war after war with the same enemy, and still standing', score: P => { const M = ST.memory; if (!M) return 0; const r = M.rivalOf(P.id); return r ? Math.min(r.r / 1.5, r.nw / 3) : 0; } });
  destiny({ id: 'survivor', n: 'survivor of the collapse', ic: '🛡', desc: 'came through the fall of the world around it', score: P => P.rg.survived ? 1 : 0 });

  // ---------------- seeded records ----------------
  const num = v => ST.fmtN(v);
  record({ id: 'area', n: 'Largest realm', value: P => P.cells, fmt: v => T('{n} provinces', { n: v }), min: 40, text: 'World record: {p} is the largest realm the world has seen ({v}).' });
  record({ id: 'people', n: 'Most populous realm', value: P => P.pop, fmt: num, min: 5e6, text: 'World record: {p} rules more people than any realm before it ({v}).' });
  record({ id: 'age', n: 'Oldest realm', value: P => age(P.born), fmt: v => T('{n} years', { n: Math.round(v) }), min: 400, text: 'World record: {p} is the oldest realm on earth ({v}).' });
  record({ id: 'dynasty', n: 'Longest dynasty', value: P => P.dynasty ? age(P.dynasty.from) : 0, fmt: v => T('{n} years', { n: Math.round(v) }), min: 250, text: 'World record: the house of {p} has ruled longer than any other ({v}).' });

  // ---------------- seeded eras ----------------
  const peers = c => c.pols.filter(P => P.kind !== 'nomad' && P.kind !== 'city' && P.pop > 0.05 * c.govPop);
  era({ id: 'warring', n: 'An age of warring states', ic: '⚔', scope: 'sphere', hold: 0.6, minYrs: 80,
    score: c => { const n = peers(c).length; return Math.min(n / 4, c.warsN / 3, 0.5 / Math.max(0.05, c.topShare)); },
    startText: c => T('An age of warring states begins in {s}: {n} kingdoms of one world fight for it.', { s: c.name, n: peers(c).length }),
    endText: (c, r) => c && c.topShare >= 0.6 ? T('{p} ends the age of warring states in {s} after {y} years: one realm rules its world.', { p: ST.the(c.top), s: r.name, y: Math.round(r.from - r.to) }) : T('The age of warring states in {s} fades after {y} years.', { s: r.name, y: Math.round(r.from - r.to) }),
    onEnd: (c, r) => { if (c && c.top && c.topShare >= 0.6) c.top.rg.unified = { sphere: c.id, t: S.t, from: r.from }; } });
  era({ id: 'collapse', n: 'A systemic collapse', ic: '🏚', scope: 'sphere', hold: 0.5, minYrs: 50,
    score: c => c.pols.length + c.falls < 3 ? 0 : Math.max(c.falls / 3, c.drop / 0.35),
    startText: c => T('Systemic collapse in {s}: realm after realm falls, trade breaks and the cities empty.', { s: c.name }),
    endText: (c, r) => T('The collapse in {s} has run its course after {y} years.', { s: r.name, y: Math.round(r.from - r.to) }),
    onEnd: (c, r) => { for (const P of ST.alive()) if (sphereOf(P) === r.sphere && P.born >= r.from) P.rg.survived = { t: S.t, sphere: r.sphere, from: r.from }; } });

  // ---------------- hooks ----------------
  const on = {
    warStart({ A, B }) { warLog.push({ t: S.t, a: A.id, b: B.id, sa: sphereOf(A), sb: sphereOf(B) }); while (warLog.length && warLog[0].t - S.t > 300) warLog.shift(); },
    // a realm that fell apart (not one conquered; nomad confederations come and go)
    died({ P, by: K }) { if (P.peakCells >= 12 && !K && P.kind !== 'nomad') { fallLog.push({ t: S.t, s: sphereOf(P), pid: P.id }); while (fallLog.length && fallLog[0].t - S.t > 300) fallLog.shift(); } },
  };
  function polSlow(P) { // climate events the realm came through
    const r = P.rg; if (P.climHit && r.clim !== P.climHit) { r.clim = P.climHit; r.climT = S.t; }
    if (r.clim && r.climT != null && r.climT - S.t > 150 && r.counted !== r.clim && P.legit > 0.3) { r.counted = r.clim; r.droughts = (r.droughts || 0) + 1; }
  }
  function slow() { const ctx = ctxOf(); for (const P of ctx.L) evalDest(P, ctx); evalRecords(ctx); evalEras(); seeded = true; }

  // ---------------- UI ----------------
  function destSection(P, own) {
    const K = ST.uiKit, pr = progress(P), h0 = pr.filter(x => x.held), near = pr.filter(x => !x.held && x.score >= 0.4).sort((a, b) => b.score - a.score).slice(0, own ? 3 : 0);
    if (!h0.length && !near.length) return '';
    let h = `<div class="lbl" data-tip="${K.esc(T('What this state has become. A destiny holds while its conditions hold and lapses when they fail.'))}">${T('Destinies ⓘ')}</div>`;
    for (const x of h0) h += `<div class="small">${iconMarkup(x.def)} ${DETm(`<b>${K.esc(T(x.def.n))}</b>`, `<span class="m">${SEQm(K.esc(T(x.def.desc)), T('since {t}', { t: K.when(x.since) }))}</span>`)}</div>`;
    for (const x of near) h += `<div class="small m" data-tip="${K.esc(T(x.def.desc))}">${iconMarkup(x.def)} ${K.esc(T(x.def.n))} ${K.bar(x.score, 'trade')}</div>`;
    return h;
  }
  function worldHTML() {
    const K = ST.uiKit, esc = K.esc, when = K.when;
    let h = `<div class="lbl" data-tip="${esc(T('Named periods the chronicle recognises: many peer kingdoms of one world fighting each other, or realm after realm falling at once. A sphere is a macro-region of the world.'))}">${T('Eras ⓘ')}</div>`;
    const act = Object.values(active);
    if (!act.length) h += `<div class="small m">${T('No named era is under way.')}</div>`;
    for (const a of act) { const e = ERAS.find(x => x.id === a.id); h += `<div class="small">${iconMarkup(e)} ${DETm(`<b>${esc(T(e.n))}</b>`, esc(a.name), T('since {t}', { t: when(a.from) }))}</div>`; }
    for (const r of eraLog.slice(-8).reverse()) { const e = ERAS.find(x => x.id === r.id); if (e) h += `<div class="small m">${iconMarkup(e)} ${DETm(esc(T(e.n)), esc(r.name), when(r.from) + ' – ' + when(r.to))}</div>`; }
    h += `<div class="lbl">${T('World records')}</div>`;
    for (const r of RECS) { const x = recs[r.id]; if (x) h += `<div class="small">🏆 ${esc(T(r.n))}: ${DETm(`<b>${esc(x.name)}</b>`, esc(r.fmt(x.v)), `<span class="m">${SEQm(when(x.t), !live(by(x.pid)) && T('fallen'))}</span>`)}</div>`; }
    if (!Object.keys(recs).length) h += `<div class="small m">${T('No realm has yet set a record.')}</div>`;
    const holders = DEST.map(d => ({ d, L: ST.alive().filter(P => P.dest && P.dest[d.id] != null) })).filter(x => x.L.length || firsts[x.d.id]);
    if (holders.length) {
      h += `<div class="lbl">${T('Destinies of states')}</div>`;
      for (const { d, L } of holders) h += `<div class="small">${iconMarkup(d)} ${DETm(`<b>${esc(T(d.n))}</b>`, L.length > 0 && L.slice(0, 4).map(P => `<span data-pid="${P.id}">${esc(P.name)}</span>`).join(', ') + (L.length > 4 ? ' …' : ''), !!firsts[d.id] && `<span class="m">${T('first: {p}, {t}', { p: esc(firsts[d.id].name), t: when(firsts[d.id].t) })}</span>`)}</div>`;
    }
    return h;
  }
  // map: governed land tinted by its sphere's era (warring states orange, collapse dark red), other governed land faintly by sphere
  const SPH = [[200, 120, 80], [90, 160, 200], [150, 200, 110], [210, 180, 90], [170, 120, 200], [100, 190, 170], [220, 140, 160], [140, 140, 220], [190, 200, 140], [230, 160, 90], [120, 200, 220], [200, 110, 110], [160, 170, 120], [110, 150, 120], [180, 150, 210], [210, 200, 120], [130, 180, 200], [200, 200, 200]];
  function paint(data) {
    const eraOf = {}; for (const a of Object.values(active)) eraOf[a.sphere] = a.id === 'collapse' ? [150, 30, 30] : [235, 130, 40];
    const sp = {}; for (const P of ST.alive()) sp[P.id] = sphereOf(P);
    for (const c of W.landIdx) { const o = F.own[c]; if (!o) continue; const s = sp[o]; const col = eraOf[s] || SPH[(+s || 0) % SPH.length]; const j = c * 4; data[j] = col[0]; data[j + 1] = col[1]; data[j + 2] = col[2]; data[j + 3] = eraOf[s] ? 200 : 90; }
  }

  ST.ext.register('recognition', {
    order: 90, polFields,
    reset() { seeded = false; lastStats = null; firsts = {}; recs = {}; eraLog = []; active = {}; warLog = []; fallLog = []; gHist = {}; },
    serialize: () => ({ firsts, recs, eraLog, active, warLog, fallLog, gHist, seeded }),
    deserialize(o) { if (!o) return; firsts = o.firsts || {}; recs = o.recs || {}; eraLog = o.eraLog || []; active = o.active || {}; warLog = o.warLog || []; fallLog = o.fallLog || []; gHist = o.gHist || {}; seeded = !!o.seeded; },
    polSlow, slow, on,
    check() { const bad = []; for (const P of ST.alive()) { if (!P.dest || !P.rg) bad.push('P' + P.id + ' without recognition fields'); } return bad; },
    debugSummary() {
      const cnt = {}; for (const P of ST.alive()) for (const k in P.dest) cnt[k] = (cnt[k] || 0) + 1;
      return `destinies held ${Object.entries(cnt).map(([k, v]) => k + ':' + v).join(' ') || '-'}; eras now ${Object.values(active).map(a => a.id + '@' + a.name).join(', ') || '-'}, past ${eraLog.length}; records ${Object.entries(recs).map(([k, x]) => k + '=' + Math.round(x.v)).join(' ')}`;
    },
    ui: {
      tabs: [{ id: 'wld', label: '🌍 World', global: true, html: () => worldHTML(), wire: (P, own, el) => el.querySelectorAll('[data-pid]').forEach(s => { s.style.cursor = 'pointer'; s.onclick = () => { const Q = by(+s.dataset.pid); if (Q) { try { Render.flyTo(W.lat[Q.cap], W.lon[Q.cap]); } catch (e) {} } }; }) }],
      sections: [{ tab: 'ovr', html: destSection }],
      layers: [{ id: 'spheres', label: 'Spheres & eras', paint, legend: () => `<div>${T('Spheres & eras')}</div><div class="cat"><span class="sw" style="background:#eb8228"></span>${T('An age of warring states')}</div><div class="cat"><span class="sw" style="background:#961e1e"></span>${T('A systemic collapse')}</div><div class="cat"><span class="sw" style="background:#8888cc66"></span>${T('Other states, by cultural sphere')}</div>` }],
    },
  });
  ST.recog = { destiny, era, record, sphereOf, setSphere: (fn, nameFn) => { sphereFn = fn; if (nameFn) sphereNameFn = nameFn; }, sphereName: id => sphereNameFn(id), held, progress,
    eras: () => eraLog.slice(), activeEras: () => Object.values(active), records: () => Object.assign({}, recs), spheres: () => lastStats || sphereStats(false), DEST, ERAS, RECS };
})();
