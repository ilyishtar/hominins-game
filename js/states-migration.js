// =====================================================================
// Migration between states (docs/states-ext-api.md §31). People move as the people they are (their deme), so diasporas form and the
// core's assimilation slowly absorbs them. Three flows, all from conditions, none from dates:
//  (a) Refugees, in every age: a state in crisis (stress, a losing war, a shock: famine, plague, a collapse) loses people to its
//      neighbours at peace with it, more to those that take refugees in (the shocks pillar's refugee policy: admit, screen, close).
//  (b) Exiles: a coup or a revolution to one-party rule sends part of the old order abroad, to the nearest free state.
//  (c) Economic migration, once ocean ships or railways carry people far: from poorer states to richer, by the gap in living
//      standards (P.wealthPC), what the poor can afford (the very poor rarely emigrate), distance, a shared people or a colonial
//      tie, earlier migrants (chain migration), the push of a youth bulge or war at home, and the destination's own policy
//      (open, quota, closed: P.policy.migOpen). A large inflow costs legitimacy where nationalism runs high.
//  Settlement of a realm's own colonies stays with the core (colonialMigration: open, temperate land with room draws settlers;
//  crowded, malarial land does not).
// =====================================================================
'use strict';

(() => {
  if (typeof States === 'undefined' || !States.ext) return;
  const ST = States, S = Sim, W = World, E = ST.E, F = ST.fields;
  const T = (typeof window !== 'undefined' && window.T) || ((s, v) => v ? s.replace(/\{(\w+)\}/g, (m, k) => v[k] != null ? v[k] : m) : s);
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
  const by = id => ST.by(id), live = P => !!P && P.died === null;
  const il = (P, k) => P && P.inst ? (P.inst[k] || 0) : 0;
  // items on one line, as the realm panel joins them (States.uiKit, else js/i18n.js): English "a, b" and "head (a, b)",
  // Chinese the middle dot; null, false and '' parts are dropped
  const keepPart = x => x !== null && x !== undefined && x !== false && x !== '';
  const joinFn = (k, f) => (...a) => { const g = (ST.uiKit && ST.uiKit[k]) || (typeof window !== 'undefined' && window[k]); return g ? g(...a) : f(...a); };
  const SEQ = joinFn('SEQ', (...a) => a.flat(Infinity).filter(keepPart).join(', '));
  const DETAILS = joinFn('DETAILS', (h, ...a) => { const x = SEQ(...a); return !x ? h : keepPart(h) ? h + ' (' + x + ')' : x; });
  const km = (a, b) => W.gcDist(W.lat[a], W.lon[a], W.lat[b], W.lon[b]);

  // ---------------- policy ----------------
  // [label, tip, pull factor, most a destination takes a year as a share of its people]
  const POL = {
    open: ['🚪 Open doors', 'Migrants come and settle freely: workers for an ageing realm, but a large inflow strains legitimacy where nationalism runs high.', 1, 0.012],
    quota: ['📋 Quotas', 'Visas and quotas: some come, chosen and counted.', 0.5, 0.004],
    closed: ['🚫 Closed', 'Hardly anyone may settle: borders guarded, visas refused.', 0.1, 0.0006],
  };
  // societies of settlers in 1950 (their people came over the sea within a few lifetimes): doors held open by tradition
  const SETTLER1950 = ['United States', 'Canada', 'Australia', 'New Zealand', 'Argentina', 'Brazil', 'Uruguay', 'Israel'];
  // and the traditions of others in 1950: nations that kept their doors shut, and Western Europe's quotas, guest workers and colonial ties
  const TRAD1950 = { Japan: 'closed', 'South Korea': 'closed', 'North Korea': 'closed', 'Republic of China': 'closed',
    'United Kingdom': 'quota', France: 'quota', 'West Germany': 'quota', Netherlands: 'quota', Belgium: 'quota', Switzerland: 'quota', Sweden: 'quota', Luxembourg: 'quota' };
  const polOf = P => (P && P.policy && POL[P.policy.migOpen]) ? P.policy.migOpen : 'quota';
  const REF = { admit: 1.6, screen: 1, close: 0.3 }; // the shocks pillar's refugee policy
  const refOf = P => REF[(P && P.policy && P.policy.shkRef) || 'screen'] || 1;

  // ---------------- module state (saved) ----------------
  // stock[`${originDeme}>${destId}`] = migrants (and their children, counted until they are absorbed) from a people in a state
  // flows: recent large flows for the World tab; n: totals by kind
  const fresh = () => ({ acc: 0, stock: {}, flows: [], n: { econ: 0, ref: 0, exile: 0 }, seeded: false });
  let state = fresh();

  // move n people of deme d from cell a to cell b (the core's relocate, for a module)
  function move(d, a, b, n) {
    const m = Math.min(n, d.dens[a] * 0.5); if (!(m > 0.5) || a === b) return 0;
    d.dens[a] -= m; d.dens[b] = (d.dens[b] || 0) + m; d.total = Math.max(0, d.total);
    const row = Math.floor(b / W.GW); if (row < d.r0 || row > d.r1) d.kDirty = true;
    d.r0 = Math.min(d.r0, row); d.r1 = Math.max(d.r1, row);
    return m;
  }
  // provinces, and the most peopled ones, worked out once a year per state (the year's step clears the cache)
  let cache = new Map();
  function cellsOf(P) {
    let x = cache.get(P.id); if (x) return x;
    x = { own: P.cl.filter(c => F.own[c] === P.id), top: null }; cache.set(P.id, x); return x;
  }
  const owned = P => cellsOf(P).own;
  function biggest(P, n) { // the six most peopled provinces, by a single pass (no sort of the whole realm)
    const x = cellsOf(P);
    if (!x.top) { const t = []; for (const c of x.own) { const v = F.pop[c]; if (t.length < 6) { t.push(c); t.sort((a, b) => F.pop[b] - F.pop[a]); } else if (v > F.pop[t[5]]) { t[5] = c; t.sort((a, b) => F.pop[b] - F.pop[a]); } } x.top = t; }
    return x.top.slice(0, n);
  }
  // send n people from state O to state Q: from O's most peopled provinces (its dominant peoples there), into Q's
  function send(O, Q, n, kind) {
    if (!(n >= 50)) return 0;
    const src = biggest(O, 6), dst = kind === 'ref' ? borderCells(Q, O) : biggest(Q, 6); if (!src.length || !dst.length) return 0;
    let sent = 0;
    for (let i = 0; i < src.length && sent < n; i++) {
      const c = src[i], d = S.deme(F.dom[c]); if (!d || !d.alive) continue;
      const share = n / src.length, to = dst[i % dst.length];
      const m = move(d, c, to, share); sent += m;
      if (m > 0) { const k = d.id + '>' + Q.id; state.stock[k] = (state.stock[k] || 0) + m; }
    }
    if (sent > 0) { state.n[kind] += sent; O.mgOut = (O.mgOut || 0) + sent; Q.mgIn = (Q.mgIn || 0) + sent; }
    return sent;
  }
  // refugees cross the nearest border
  function borderCells(Q, O) {
    const out = []; for (const c of owned(Q)) { for (let m = 0; m < 8; m++) { const j = W.nb[c * 8 + m]; if (j < 0) break; if (F.own[j] === O.id) { out.push(c); break; } } if (out.length >= 6) break; }
    return out.length ? out : biggest(Q, 3);
  }

  // ---------------- (a) refugees ----------------
  function severity(P) {
    // acute crises only: a shock (famine, plague, a collapse), a breakdown of order, a losing war; chronic stress is the normal state of
    // many realms and drives no one abroad
    let s = Math.min(1, P.shock || 0) + (P.stress > 1.1 && P.legit < 0.4 ? 0.5 + Math.min(0.5, P.stress - 1.1) : 0);
    for (const w of E.wars) { const sd = ST.sideOf(w, P.id); if (!sd) continue; const losing = sd === 'a' ? w.score < -0.15 : w.score > 0.15; s += losing ? 0.6 : 0.2; }
    return clamp(s, 0, 2);
  }
  function refugees(P, dt) {
    const sev = severity(P); if (sev < 0.4 || P.pop < 2e5 || !P.front) return;
    const rate = 0.0025 * (sev - 0.3); // up to ~0.4% of the people a year in the worst years
    const nbs = [...P.front.keys()].map(by).filter(Q => live(Q) && Q !== P && !ST.atWar(P.id, Q.id));
    if (!nbs.length) return;
    const wts = nbs.map(Q => Math.sqrt(Q.pop) * refOf(Q)), tw = wts.reduce((a, b) => a + b, 0); if (!(tw > 0)) return;
    const total = rate * P.pop * dt;
    nbs.forEach((Q, i) => { const n = send(P, Q, total * wts[i] / tw, 'ref'); if (n > 1e5) note(P, Q, n, 'ref'); });
  }

  // ---------------- (b) exiles ----------------
  function exile(P, how) {
    if (!live(P) || P.pop < 5e5) return;
    let best = null, bd = Infinity;
    for (const Q of ST.alive()) { if (Q === P || ST.atWar(P.id, Q.id)) continue; const r = Q.mReg || Q.government; if (r !== 'liberal' && r !== 'constitutional') continue; const d = km(P.cap, Q.cap); if (d < bd) { bd = d; best = Q; } }
    if (!best) return;
    const n = send(P, best, 0.004 * P.pop, 'exile');
    if (n > 2e4) note(P, best, n, 'exile', how);
  }

  // ---------------- (c) economic migration ----------------
  const mobility = P => Math.max(il(P, 'oceanships'), il(P, 'railways'), 0.6 * il(P, 'navigation'));
  function econ(dt) {
    const L = ST.alive().filter(P => P.pop >= 1e6 && P.kind !== 'nomad' && (P.wealthPC || 0) > 0);
    const dests = L.slice().sort((a, b) => b.wealthPC - a.wealthPC).slice(0, 25), mobD = Math.max(0, ...dests.map(mobility));
    const want = []; // [O, Q, n]: the wish to move, before each side's limits
    for (const O of L) {
      const wO = Math.max(0.2, O.wealthPC), mob = Math.max(mobility(O), 0.5 * mobD);
      if (mob < 0.2) continue;
      const afford = wO / (wO + 2), dm = O.demo, push = 1 + (dm ? 1.5 * (dm.bulge || 0) : 0) + 0.5 * Math.min(1, severity(O));
      for (const Q of dests) {
        if (Q === O || ST.atWar(O.id, Q.id)) continue;
        const gap = Math.log(Q.wealthPC / wO) - Math.log(1.6); if (gap <= 0) continue;
        const d = km(O.cap, Q.cap), near = O.front && O.front.has(Q.id) ? 1 : 0;
        const tie = (O.dcFree && O.dcFree.from === Q.id) || (Q.dcFree && Q.dcFree.from === O.id) || O.parent === Q.id ? 1 : 0;
        const reach = 4000 + 8000 * Math.min(mobility(O), mobility(Q)); // steamships and railways at both ends shrink the world
        const access = Math.exp(-d / reach) * (1 + 1.5 * near) * (1 + tie);
        const k = O.deme + '>' + Q.id, net = 1 + 4 * Math.min(1, (state.stock[k] || 0) / Math.max(1, Q.pop) * 20); // chain migration
        const rate = MIG_K * Math.min(2.5, gap) * mob * afford * access * push * net * POL[polOf(Q)][2];
        want.push([O, Q, rate * O.pop * dt]);
      }
    }
    // limits: a destination takes at most its policy's share of its people a year, an origin loses at most 0.6% a year
    const inW = new Map(), outW = new Map();
    for (const [O, Q, n] of want) { inW.set(Q, (inW.get(Q) || 0) + n); outW.set(O, (outW.get(O) || 0) + n); }
    for (const [O, Q, n] of want) {
      const fq = Math.min(1, POL[polOf(Q)][3] * Q.pop * dt / Math.max(1, inW.get(Q))), fo = Math.min(1, 0.006 * O.pop * dt / Math.max(1, outW.get(O)));
      const sent = send(O, Q, n * Math.min(fq, fo), 'econ'); if (sent > 5e5) note(O, Q, sent, 'econ');
    }
  }
  const MIG_K = 0.0005; // calibrated on UN migrant stocks (rich states 10–20% foreign-born by 2020)

  function note(O, Q, n, kind, how) {
    state.flows.push({ t: S.t, o: O.id, on: O.name, q: Q.id, qn: Q.name, n: Math.round(n), kind });
    if (state.flows.length > 300) state.flows.shift();
    if (kind === 'ref' && n > 5e5 && state.seeded) ST.chron(O, T('Refugees flee {o}: some {n} people cross into {q}.', { o: ST.the(O), n: ST.fmtN(Math.round(n)), q: ST.the(Q) }), { icon: '🧳', key: O.id === E.playerId || Q.id === E.playerId, quiet: O.id !== E.playerId && Q.id !== E.playerId });
    if (kind === 'exile' && state.seeded) ST.chron(O, T('Exiles leave {o} for {q} as the new order takes hold.', { o: ST.the(O), q: ST.the(Q) }), { icon: '🧳', key: O.id === E.playerId || Q.id === E.playerId, quiet: true });
  }

  // ---------------- the yearly step ----------------
  function year(dt) {
    cache = new Map();
    for (const P of ST.alive()) {
      P.mgInY = P.mgIn || 0; P.mgOutY = P.mgOut || 0; P.mgIn = 0; P.mgOut = 0;
      if (P.id !== E.playerId && P.policy && (P.mgPolT == null || P.mgPolT - S.t >= 10)) { aiPolicy(P, P.policy); P.mgPolT = S.t; } // the core asks only at founding and every ~50 years
    }
    for (const P of ST.alive()) refugees(P, dt);
    econ(dt);
    for (const P of ST.alive()) { P.mgRate = ((P.mgIn || 0) - (P.mgOut || 0)) / Math.max(1, P.pop) / dt; P.mgInRate = (P.mgIn || 0) / Math.max(1, P.pop) / dt; }
    // the foreign-born are counted apart for ~50 years (they die or their children are counted as natives)
    const f = Math.exp(-dt / 50); for (const k in state.stock) { state.stock[k] *= f; if (state.stock[k] < 100) delete state.stock[k]; }
    state.seeded = true;
  }
  function advance(dtY, step) { state.acc += dtY; if (state.acc < step - 1e-8) return; const dt = state.acc; state.acc = 0; if (ST.alive().length) year(dt); }
  const stockIn = Q => { let s = 0; const tail = '>' + Q.id; for (const k in state.stock) if (k.endsWith(tail)) s += state.stock[k]; return s; };

  // ---------------- AI policy and terms ----------------
  function aiPolicy(P, pol) {
    const r = P.mReg || P.government, dm = P.demo;
    if (P.mgSettler == null && S.scenario === '1950' && P.histId) { P.mgSettler = SETTLER1950.includes(P.histId); P.mgTrad = TRAD1950[P.histId] || null; }
    const ageing = dm ? (dm.old || 0) > 0.14 || (dm.tfr || 3) < 1.8 : false;
    const trad = (((P.id * 2654435761) >>> 0) % 1000) / 1000; // each realm's own tradition about strangers (contingency)
    pol.migOpen = r === 'oneparty' || r === 'junta' ? 'closed'
      : P.mgSettler ? 'open'
      : P.mgTrad ? P.mgTrad
      : trad < 0.3 ? 'closed'                                    // some nations keep their doors shut whatever their age (cf. Japan)
      : ageing && P.legit > 0.5 && P.cohesion > 0.5 && trad > 0.7 ? 'open' : 'quota';
  }
  function legit(P, L) {
    const inR = P.mgInRate || 0; if (inR < 0.002) return;
    L.immigration = -0.12 * clamp(inR / 0.01, 0, 1.5) * (0.5 + 0.5 * il(P, 'nationalism')) * (polOf(P) === 'open' ? 1 : 0.6);
  }

  // ---------------- UI ----------------
  function ovrSection(P) {
    const K = ST.uiKit, esc = K.esc, st = stockIn(P);
    if (!(st > 1e4) && !(P.mgInY > 0) && !(P.mgOutY > 0)) return '';
    let h = `<div class="lbl" data-tip="${esc(T('People moving between states: refugees from wars, famines and collapse; exiles after a revolution; and, once ships and railways carry people far, migrants from poorer states to richer ones. Migrants keep their own people for a generation or two before the realm absorbs them.'))}">${T('🧳 Migration ⓘ')}</div>`;
    h += `<div class="small">${T('Foreign-born: {n} ({x} of the people)', { n: K.fmtPop(st), x: K.pct(st / Math.max(1, P.pop)) })}</div>`;
    const net = P.mgRate || 0; h += `<div class="small m">${DETAILS(T('Net migration {x} a year', { x: (net >= 0 ? '+' : '') + (net * 100).toFixed(2) + '%' }), T('policy: {p}', { p: T(POL[polOf(P)][0]) }))}</div>`;
    const orig = Object.entries(state.stock).filter(([k]) => k.endsWith('>' + P.id)).sort((a, b) => b[1] - a[1]).slice(0, 4);
    if (orig.length) h += `<div class="small m">${T('Largest groups')}: ${orig.map(([k, v]) => { const d = S.deme(+k.split('>')[0]); return esc(d ? d.name : '?') + ' ' + K.fmtPop(v); }).join(', ')}</div>`;
    return h;
  }
  function polSection(P, own) {
    const K = ST.uiKit, dis = own ? '' : 'disabled', cur = polOf(P);
    return `<div class="lbl" data-tip="${K.esc(T('Who may come and settle. Migrants follow the gap in living standards and earlier migrants; an open door brings workers to an ageing realm but strains legitimacy where nationalism runs high. Refugees follow the refugee policy above.'))}">${T('Immigration ⓘ')}</div><div class="stopts">`
      + Object.entries(POL).map(([v, [n, d]]) => `<button data-xui="migration" data-mv="${v}" class="${cur === v ? 'on' : ''}" data-tip="${K.esc(T(d))}" ${dis}>${T(n)}</button>`).join('') + '</div>';
  }
  function wldSection() {
    const K = ST.uiKit, esc = K.esc, n = state.n; if (!(n.econ + n.ref + n.exile > 0)) return '';
    let h = `<div class="lbl" data-tip="${esc(T('People who have crossed between states: migrants, refugees and exiles.'))}">${T('🧳 Migration ⓘ')}</div>`;
    h += `<div class="small">${T('Since the start: {e} migrants, {r} refugees, {x} exiles', { e: K.fmtPop(n.econ), r: K.fmtPop(n.ref), x: K.fmtPop(n.exile) })}</div>`;
    const top = ST.alive().map(P => [P, stockIn(P)]).filter(([P, s]) => s > 1e6).sort((a, b) => b[1] - a[1]).slice(0, 6);
    if (top.length) h += `<div class="small">${T('Most foreign-born')}: ${top.map(([P, s]) => `<span data-pid="${P.id}">${esc(P.name)}</span> ${K.fmtPop(s)} (${K.pct(s / Math.max(1, P.pop))})`).join(', ')}</div>`;
    for (const f of state.flows.slice(-5).reverse()) h += `<div class="small m">${f.kind === 'ref' ? '🧳' : f.kind === 'exile' ? '🕊' : '🚢'} ${K.when(f.t)}: ${esc(f.on)} → ${esc(f.qn)} ${K.fmtPop(f.n)}</div>`;
    return h;
  }

  ST.ext.register('migration', {
    order: 70,
    polFields: { mgIn: 0, mgOut: 0, mgInY: 0, mgOutY: 0, mgRate: 0, mgInRate: 0, mgSettler: null, mgTrad: null, mgPolT: null },
    reset() { state = fresh(); },
    serialize: () => state,
    deserialize(o) { state = o && o.stock ? Object.assign(fresh(), o) : Object.assign(fresh(), { seeded: true }); },
    month(dtY) { advance(dtY, 1); },
    tick(dtY, monthly) { if (!monthly) advance(dtY, 10); },
    aiPolicy, legit,
    on: {
      regime({ P, to, how }) { if ((to === 'oneparty' || to === 'junta') && how !== 'paid') exile(P, to); },
      government({ P, to, how }) { if (how === 'revolution' || how === 'seized') exile(P, to); },
    },
    check() { const bad = []; for (const k in state.stock) if (!Number.isFinite(state.stock[k])) bad.push('stock ' + k + ' NaN'); return bad; },
    debugSummary: () => {
      const top = Object.entries(state.stock).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => { const [d, q] = k.split('>'); const D = S.deme(+d), Q = by(+q); return `${D ? D.name : '?'}→${Q ? Q.name + ' (' + (W.REGIONS[W.region[Q.cap]] || '?') + ')' : '?'} ${(v / 1e6).toFixed(1)}M`; });
      return `migrants ${(state.n.econ / 1e6).toFixed(1)}M, refugees ${(state.n.ref / 1e6).toFixed(1)}M, exiles ${(state.n.exile / 1e6).toFixed(1)}M; largest: ${top.join('; ')}`;
    },
    // API
    stockIn, stocks: () => state.stock, flows: () => state.flows, totals: () => state.n, policyOf: polOf,
    ui: {
      sections: [{ tab: 'ovr', html: ovrSection }, { tab: 'pol', html: polSection }, { tab: 'wld', html: wldSection }],
      chips: { immigration: 'a large inflow of migrants' },
      click(ds, P) { if (!P || P.id !== E.playerId || !POL[ds.mv]) return; P.policy.migOpen = ds.mv; E.ver++; },
    },
  });
})();
