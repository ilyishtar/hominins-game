// =====================================================================
// P2 — memory between states (docs/state-phase-fantasies.md §3, docs/states-ext-api.md).
// States remember. A sparse pairwise store, like E.pacts, keeps what each state holds against another (grievance, one way),
// how often the two have fought (rivalry, both ways, with the timeline of their wars) and claims: land a state lost and
// wants back, and the name, capital and land of a fallen realm. Claims outlive their holders: a fallen realm's claim lies
// dormant until a successor takes up its name (or the player buys the mantle). Everything is built by events the core
// already produces (wars, lost provinces, broken pacts, conquest, vassalage, secession), decays slowly, and enters
// warPressure as the named parts grievance, rivalry and claims. Nothing here orders a war.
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
  const key = (a, b) => a < b ? a + ':' + b : b + ':' + a;

  // ---- tuning ----
  const G_DECAY = 300, R_DECAY = 700;          // e-folding years of grievance and rivalry
  const C_DECAY = 600, C_DECAY_DORMANT = 1500; // of a claim with a living holder, and of a dormant one
  const G_MAX = 2, R_MAX = 3, CELLS_MAX = 300, WARS_KEPT = 12;

  // rel[key] = { a, b (a < b), g: [a against b, b against a], r: rivalry, nw: wars fought, wars: [[start, end|null, winner id|0]] }
  // claims: [{ id, by: holder id | null (dormant), from: original holder, why: 'lands' | 'realm', base, cap, capName, cells: [c], w, t }]
  let rel = {}, claims = [], nextC = 1, own0 = null, cDirty = true;
  const onQ = new Map(); // per holder id: Map(owner id → claimed cells that owner now holds), rebuilt each tick
  const cellIdx = new Map(); // cell → claims on it (rebuilt when claims change)

  function pair(a, b, make) { const k = key(a, b); let x = rel[k]; if (!x && make) x = rel[k] = { a: Math.min(a, b), b: Math.max(a, b), g: [0, 0], r: 0, nw: 0, wars: [] }; return x || null; }
  const gi = (x, from) => from === x.a ? 0 : 1;
  // grievance that `from` holds against `to`
  function grievance(from, to) { const x = pair(from, to); return x ? x.g[gi(x, from)] : 0; }
  function addGrievance(from, to, v, why) { if (!from || !to || from === to || !(v > 0)) return; const x = pair(from, to, true), i = gi(x, from); x.g[i] = Math.min(G_MAX, x.g[i] + v); }
  function rivalry(a, b) { const x = pair(a, b); return x ? x.r : 0; }
  function addRivalry(a, b, v) { if (!a || !b || a === b || !(v > 0)) return; const x = pair(a, b, true); x.r = Math.min(R_MAX, x.r + v); rVer++; }
  // the state `id` is most bitterly at odds with: { id, r, nw, wars }. One pass over the pairs answers it for every state; the
  // index holds while rivalries, wars fought and the living states stay as they were (rVer, the alive list, the tick)
  let rVer = 0, rIdx = null, rKey = null, rAl = null, rT = null;
  function rivalOf(id) {
    const al = ST.alive();
    if (!rIdx || rKey !== rVer || rAl !== al || rT !== E.stT) {
      rIdx = new Map(); rKey = rVer; rAl = al; rT = E.stT;
      for (const k in rel) { const x = rel[k]; if (!(x.r > 0.05)) continue; for (let s = 0; s < 2; s++) { const id0 = s ? x.b : x.a, o = s ? x.a : x.b, b = rIdx.get(id0); if ((!b || x.r > b.r) && live(by(o))) rIdx.set(id0, { id: o, r: x.r, nw: x.nw, wars: x.wars }); } }
    }
    return rIdx.get(id) || null;
  }
  function warsBetween(a, b) { const x = pair(a, b); return x ? x.wars : []; }

  // ---- claims ----
  function addClaim(holder, cells, why, o) {
    if (!cells || !cells.length) return null;
    let c = why === 'lands' ? claims.find(x => x.by === holder && x.why === 'lands') : null;
    if (!c) { c = Object.assign({ id: nextC++, by: holder, from: holder, why, base: '', cap: -1, capName: '', cells: [], w: 1, t: S.t }, o || {}); claims.push(c); }
    const have = new Set(c.cells); for (const x of cells) if (!have.has(x)) { c.cells.push(x); have.add(x); }
    if (c.cells.length > CELLS_MAX) c.cells = c.cells.slice(-CELLS_MAX); // the oldest losses are forgotten first
    c.w = Math.max(c.w, 1); c.t = S.t; cDirty = true;
    return c;
  }
  function claimsOf(id) { return claims.filter(c => c.by === id); }
  function claimsOn(cell) { if (cDirty) indexCells(); return cellIdx.get(cell) || []; }
  function dormant() { return claims.filter(c => c.by === null); }
  // how much of a claim's land a polity holds (0–1)
  function heldShare(c, pid) { if (!c || !c.cells.length) return 0; let n = 0; for (const x of c.cells) if (F.own[x] === pid) n++; return n / c.cells.length; }
  function claimedCellsOf(P, Q) { const m = onQ.get(P.id); return m ? m.get(Q.id) || 0 : 0; }
  function indexCells() { cellIdx.clear(); for (const c of claims) for (const x of c.cells) { const a = cellIdx.get(x); if (a) a.push(c); else cellIdx.set(x, [c]); } cDirty = false; }
  function rebuildOnQ() {
    onQ.clear();
    for (const c of claims) {
      if (c.by === null) continue;
      let m = onQ.get(c.by); if (!m) onQ.set(c.by, m = new Map());
      const keep = [];
      for (const x of c.cells) { const o = F.own[x]; if (o === c.by) continue; keep.push(x); if (o) m.set(o, (m.get(o) || 0) + 1); } // land won back is no longer claimed
      if (keep.length !== c.cells.length && c.why === 'lands') { c.cells = keep; cDirty = true; }
    }
    claims = claims.filter(c => c.cells.length && c.w > 0.08);
  }
  function inherit(c, P, how) {
    if (!c || !live(P)) return;
    c.by = P.id; c.w = Math.max(c.w, 0.8); c.t = S.t; cDirty = true;
    if (how !== 'quiet') ST.chron(P, T('{p} takes up the claims of the fallen {b} realm: its capital {c} and its old provinces.', { p: ST.the(P), b: ST.zhN(c.base), c: ST.zhN(c.capName) }), { icon: '📜', quiet: P.id !== E.playerId });
  }

  // ---- what happened this tick: land that changed hands (wars, risings, tribes) leaves claims and grievances ----
  const recentWar = new Set(); // pairs whose war ended this tick
  function diffLand() {
    const own = F.own, li = W.landIdx;
    if (!own0 || own0.length !== own.length) { own0 = Int32Array.from(own); return; }
    const lost = new Map(); // loser → Map(gainer|0 → [cells])
    for (let q = 0; q < li.length; q++) {
      const c = li[q], o = own0[c], n = own[c];
      if (o === n) continue;
      own0[c] = n;
      if (!o) continue; // expansion into unclaimed land
      let m = lost.get(o); if (!m) lost.set(o, m = new Map());
      const a = m.get(n); if (a) a.push(c); else m.set(n, [c]);
    }
    for (const [o, m] of lost) {
      const L = by(o); if (!live(L)) continue; // a realm that died: its claim is made in died()
      for (const [n, cells] of m) {
        const G = n ? by(n) : null;
        if (G && G.parent === L.id && G.born - S.t < 15) { addClaim(L.id, cells, 'lands'); continue; } // a breakaway: grievance comes with the secession event
        if (G && G.id === L.overlord) continue; // absorbed by the overlord: the vassal is gone or will be
        addClaim(L.id, cells, 'lands');
        if (G) {
          const k = cells.length;
          addGrievance(L.id, G.id, Math.min(0.6, 0.03 * k + 0.6 * k / (L.cells + k)), 'lands');
          addRivalry(L.id, G.id, 0.01 * k);
        }
      }
    }
  }

  // ---- decay ----
  function decay(dtY) {
    const fg = Math.exp(-dtY / G_DECAY), fr = Math.exp(-dtY / R_DECAY);
    for (const k in rel) {
      const x = rel[k]; x.g[0] *= fg; x.g[1] *= fg; x.r *= fr; rVer++;
      if (x.g[0] < 0.005) x.g[0] = 0; if (x.g[1] < 0.005) x.g[1] = 0; if (x.r < 0.005) x.r = 0;
      const A = by(x.a), B = by(x.b), dead = !live(A) && !live(B);
      if (!x.g[0] && !x.g[1] && !x.r && (dead || !x.wars.length)) delete rel[k];
      else if (dead && x.r < 0.05) delete rel[k];
    }
    for (const c of claims) c.w *= Math.exp(-dtY / (c.by === null ? C_DECAY_DORMANT : C_DECAY));
    // a vassal resents its tribute
    for (const P of ST.alive()) if (P.overlord) addGrievance(P.id, P.overlord, 0.004 * dtY, 'tribute');
  }

  // ---- events ----
  const on = {
    warStart({ w, A, B, broke }) {
      const x = pair(A.id, B.id, true);
      x.wars.push([w.start, null, 0]); if (x.wars.length > WARS_KEPT) x.wars.shift(); x.nw++; rVer++;
      addGrievance(B.id, A.id, 0.15 + (broke.includes('peace') ? 0.5 : broke.includes('truce') ? 0.25 : 0), broke.length ? 'oath' : 'war');
      addRivalry(A.id, B.id, 0.1);
    },
    warEnd({ w, how, winner, loser }) {
      const x = pair(w.a, w.b, true), last = x.wars.length ? x.wars[x.wars.length - 1] : null;
      if (last && last[1] === null) { last[1] = S.t; last[2] = winner ? winner.id : 0; }
      addRivalry(w.a, w.b, 0.25 + Math.min(0.5, (w.start - S.t) / 100));
      if (winner && loser) addGrievance(loser.id, winner.id, how === 'conquest' ? 0.5 : 0.2, 'defeat');
      recentWar.add(key(w.a, w.b));
      // co-belligerents (alliances): everyone on one side remembers everyone on the other, a little
      if (w.sides && w.sides.a.length + w.sides.b.length > 2) for (const p of w.sides.a) for (const q of w.sides.b) if (key(p, q) !== key(w.a, w.b)) { addGrievance(p, q, 0.05); addGrievance(q, p, 0.05); addRivalry(p, q, 0.05); }
    },
    vassal({ P, O }) { addGrievance(P.id, O.id, 0.3, 'vassal'); },
    vassalEnd({ P, O, how }) { if (how === 'revolt' || how === 'war') { addGrievance(O.id, P.id, 0.3, 'revolt'); addRivalry(P.id, O.id, 0.1); } },
    secession({ P, Q, fault, cells }) {
      addGrievance(P.id, Q.id, 0.4, 'secession'); addGrievance(Q.id, P.id, fault === 'ethnic' || fault === 'religious' ? 0.4 : 0.2, 'oppression');
      addRivalry(P.id, Q.id, fault === 'succession' ? 0.3 : 0.15);
      if (cells && cells.length) addClaim(P.id, cells, 'lands');
    },
    died({ P, by: K }) {
      for (const c of claims) if (c.by === P.id) { c.by = null; c.from = c.from || P.id; cDirty = true; } // the claims lie dormant
      if (P.peakCells >= 12 || P.kind === 'empire') { // the fallen realm itself: its name, capital and land
        const step = Math.max(1, Math.ceil(P.cl.length / CELLS_MAX)), cells = P.cl.filter((_, i) => i % step === 0);
        if (!cells.includes(P.cap)) cells.push(P.cap);
        claims.push({ id: nextC++, by: null, from: P.id, why: 'realm', base: P.base, cap: P.cap, capName: P.capName, cells, w: 1, t: S.t, peak: P.peakCells, kind: P.kind });
        cDirty = true;
      }
    },
    collapse({ P, succ }) { // the heartland successor that keeps the name takes up the realm's claim
      const c = claims.find(x => x.why === 'realm' && x.from === P.id && x.by === null);
      const H = succ.find(Q => Q.neo && Q.base === P.base) || succ.find(Q => Q.cl.includes(P.cap));
      if (c && H) inherit(c, H, 'quiet');
    },
    mantle({ P, base }) { const c = claims.filter(x => x.why === 'realm' && x.by === null && x.base === base).sort((a, b) => b.w - a.w)[0]; if (c) inherit(c, P); },
  };

  // ---- the player's paid acts ----
  // reconcile: gifts, hostages and a shared shrine; dear when they hold much against you, or the rivalry is old
  function dipPlans(P, Q, add, ctx) {
    if (ctx.war) return;
    const gP = grievance(P.id, Q.id), gQ = grievance(Q.id, P.id), r = rivalry(P.id, Q.id);
    if (gP + gQ + r < 0.2) return;
    add('memory.reconcile', 6 * ctx.sz * (1 + 3 * gQ + gP) * (1 + 0.8 * r), ctx.cool, { gP, gQ, r });
  }
  function dipAct(P, Q, act) {
    if (act !== 'memory.reconcile') return;
    const x = pair(P.id, Q.id, true); x.g[0] *= 0.35; x.g[1] *= 0.35; x.r *= 0.7; rVer++;
    ST.chron(P, T('Envoys, gifts and hostages: {p} and {q} put old wrongs behind them.', { p: ST.the(P), q: ST.the(Q) }), { icon: '🕊', key: true });
  }
  // proclaim yourself heir of a fallen realm whose capital or land you hold: dear when you hold little of its old core
  function plans(P) {
    const out = []; if (P.kind === 'nomad') return out;
    for (const c of claims) {
      if (c.why !== 'realm' || c.by === P.id || (c.by !== null && live(by(c.by)))) continue;
      const hs = heldShare(c, P.id), cap = F.own[c.cap] === P.id;
      if (hs < 0.1 && !cap) continue;
      const taken = ST.alive().some(Q => Q !== P && Q.base === c.base);
      const cost = ST.price(P, 22) * Math.pow(1.6 - Math.min(1, hs + (cap ? 0.3 : 0)), 2) * (c.kind === 'empire' ? 1.4 : 1) / clamp(c.w, 0.3, 1);
      out.push({ act: 'heir', arg: c.id, cost, reason: taken ? T('another living state already bears the name') : null, base: c.base, held: hs, cap });
    }
    return out;
  }
  function act(P, a, pln) {
    if (a !== 'heir') return;
    const c = claims.find(x => x.id === +pln.arg); if (!c) return;
    const old = ST.the(P);
    P.neo = true; P.base = c.base; if (!P.shadow) P.shadow = 'nostalgia'; P.name = ST.nameOf(P); P.legit = Math.min(1, P.legit + 0.05); P.restored = { t: S.t, base: c.base, from: c.from };
    inherit(c, P, 'quiet');
    ST.chron(P, T('{old} proclaims itself heir to the fallen {b} realm and takes its name: {p}.', { old, b: ST.zhN(c.base), p: ST.the(P) }), { icon: '🏺', key: true, big: c.kind === 'empire' });
    ST.ext.event('mantle', { P, base: c.base, paid: true });
  }

  // ---- terms in the core's pressures ----
  function warParts(P, Q, parts) {
    const g = grievance(P.id, Q.id), r = rivalry(P.id, Q.id), cl = claimedCellsOf(P, Q);
    if (g > 0.005) parts.grievance = 1 + 0.6 * g;
    if (r > 0.005) parts.rivalry = 1 + 0.35 * Math.min(r, R_MAX);
    if (cl) parts.claims = 1 + 0.5 * Math.min(1, cl / 8);
  }
  const treatyRate = (v, A, B) => { const x = pair(A.id, B.id); return x ? v / (1 + x.g[0] + x.g[1] + 0.5 * x.r) : v; };

  // ---- UI ----
  const tags = (P, Q) => {
    const K = ST.uiKit, out = [], gP = grievance(P.id, Q.id), gQ = grievance(Q.id, P.id), r = rivalry(P.id, Q.id);
    if (r >= 1) out.push(`<span class="tag war" data-tip="${K.esc(T('They have fought {n} wars; each one makes the next likelier.', { n: pair(P.id, Q.id).nw }))}">${T('old rivals')}</span>`);
    if (gQ > 0.15) out.push(`<span class="tag war" data-tip="${K.esc(T('What they hold against you: lost wars and provinces, broken oaths, tribute. It fades over centuries.'))}">${T('their grievance {x}', { x: K.pct(gQ / G_MAX) })}</span>`);
    if (gP > 0.15) out.push(`<span class="tag">${T('your grievance {x}', { x: K.pct(gP / G_MAX) })}</span>`);
    const a = claimedCellsOf(P, Q), b = claimedCellsOf(Q, P);
    if (a) out.push(`<span class="tag" data-tip="${K.esc(T('Provinces you lost that they now hold.'))}">${T('you claim {n}', { n: a })}</span>`);
    if (b) out.push(`<span class="tag war" data-tip="${K.esc(T('Provinces they lost that you now hold.'))}">${T('they claim {n}', { n: b })}</span>`);
    return out.join(' ');
  };
  function section(P, own) {
    const K = ST.uiKit, when = K.when, esc = K.esc; let h = '';
    const mine = []; for (const k in rel) { const x = rel[k]; if (x.a === P.id || x.b === P.id) mine.push(x); }
    const other = x => by(x.a === P.id ? x.b : x.a);
    const riv = mine.filter(x => x.r > 0.3 && other(x)).sort((a, b) => b.r - a.r).slice(0, 4);
    const ag = mine.map(x => ({ Q: other(x), g: x.g[gi(x, x.a === P.id ? x.b : x.a)] })).filter(o => o.Q && o.g > 0.1).sort((a, b) => b.g - a.g).slice(0, 4);
    const cl = claimsOf(P.id), dorm = ST.ext.plans(P).filter(x => x.mod === 'memory'); // priced and keyed by the ext layer
    if (!riv.length && !ag.length && !cl.length && !dorm.length) return '';
    h += `<div class="lbl" data-tip="${esc(T('States remember lost wars, lost provinces, broken oaths and tribute. Grievance and rivalry make war likelier and pacts rarer; they fade over centuries. Claims outlive the realms that made them.'))}">${T('Memory ⓘ')}</div>`;
    for (const x of riv) { const Q = other(x);
      const tl = x.wars.slice(-6).map(v => `${when(v[0])}${v[1] === null ? '…' : ''}${v[2] ? (v[2] === P.id ? ' ✓' : ' ✗') : ''}`).join(', ');
      h += `<div class="small">⚔ ${K.flagOf(Q, 14)} ${DETm(`<b>${esc(Q.name)}</b>`, T('rivalry {x}', { x: x.r.toFixed(2) }), T('{n} wars', { n: x.nw }))}${tl ? `<br><span class="m">${tl}</span>` : ''}</div>`; }
    for (const o of ag) h += `<div class="small">😠 ${T('{q} holds a grievance against you: {x}', { q: '<b>' + esc(o.Q.name) + '</b>', x: K.pct(o.g / G_MAX) })}</div>`;
    for (const c of cl) { let held = new Map(); for (const x of c.cells) { const o = F.own[x]; if (o && o !== P.id) held.set(o, (held.get(o) || 0) + 1); }
      const who = [...held].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([o, n]) => (by(o) ? esc(by(o).name) : '?') + ' ' + n).join(', ');
      h += `<div class="small">📜 ${DETm(c.why === 'realm' ? T('Heir of the {b} realm: {n} of its provinces held by others', { b: esc(ST.zhN(c.base)), n: c.cells.filter(x => F.own[x] && F.own[x] !== P.id).length }) : T('Claims on {n} lost provinces', { n: c.cells.length }), who)}</div>`; }
    for (const p of dorm) h += `<div class="small">🏺 ${T('The fallen {b} realm: you hold {x} of its land{c}.', { b: esc(ST.zhN(p.base)), x: K.pct(p.held), c: p.cap ? T(' and its old capital') : '' })}</div>`
      + (own ? K.tpButton(`data-xact="memory:heir" data-arg="${p.arg}"`, T('🏺 Proclaim yourself its heir'), p.cost, p.key, p.reason, T('Take the old name and arms, and its claims on the land that was its own. Cheap when you hold its capital and most of its core.')) : '');
    return h;
  }
  // map: claimed land in the claimant's colour (dormant claims grey); lines between capitals of old rivals
  function paint(data) {
    for (const c of claims) {
      const H = c.by ? by(c.by) : null, col = H && H.color ? H.color : [150, 150, 160], a = 50 + 130 * clamp(c.w, 0, 1);
      for (const x of c.cells) { if (F.own[x] === c.by) continue; const j = x * 4; if (data[j + 3] >= a) continue; data[j] = col[0]; data[j + 1] = col[1]; data[j + 2] = col[2]; data[j + 3] = a; }
    }
  }
  function pixels(out, OW, OS) {
    const K = ST.uiKit;
    for (const k in rel) { const x = rel[k]; if (x.r < 0.8) continue; const A = by(x.a), B = by(x.b); if (!live(A) || !live(B)) continue; K.line(out, OW, OS, A.cap, B.cap, [255, 120, 60], 90 + 60 * Math.min(1, x.r / 2), [6, 4], x.r > 1.6); }
  }
  function tip(c) {
    const L = claimsOn(c).filter(x => x.by !== F.own[c]); if (!L.length) return '';
    return SEQm(L.slice(0, 2).map(x => { const H = x.by ? by(x.by) : null; return H ? T('Claimed by {p}', { p: ST.uiKit.esc(H.name) }) : T('Once part of the fallen {b} realm', { b: ST.uiKit.esc(ST.zhN(x.base || '?')) }); }));
  }

  const mod = {
    order: 10,
    polFields: { restored: null }, // { t, base, from }: this state took up a fallen realm's name by proclamation
    reset() { rVer++; rel = {}; claims = []; nextC = 1; own0 = null; cDirty = true; onQ.clear(); recentWar.clear(); },
    serialize: () => ({ rel, claims, nextC }),
    deserialize(o) { rVer++; if (!o) return; rel = o.rel || {}; claims = Array.isArray(o.claims) ? o.claims : []; nextC = o.nextC || claims.reduce((m, c) => Math.max(m, c.id + 1), 1); cDirty = true; own0 = null; },
    tick(dtY) { diffLand(); decay(dtY); rebuildOnQ(); recentWar.clear(); },
    warParts, treatyRate, dipPlans, dipAct, plans, act, on,
    check() {
      const bad = [];
      for (const k in rel) { const x = rel[k]; if (![x.g[0], x.g[1], x.r].every(Number.isFinite)) bad.push('NaN in pair ' + k); }
      for (const c of claims) { if (c.by !== null && !live(by(c.by))) bad.push(`claim ${c.id} held by dead ${c.by}`); if (!Number.isFinite(c.w)) bad.push('claim weight NaN'); }
      return bad;
    },
    debugSummary() {
      const ks = Object.values(rel), g = ks.filter(x => x.g[0] > 0.1 || x.g[1] > 0.1).length, rv = ks.filter(x => x.r >= 1);
      const act = claims.filter(c => c.by !== null), dor = claims.filter(c => c.by === null);
      const top = ks.filter(x => live(by(x.a)) && live(by(x.b))).sort((a, b) => b.r - a.r)[0];
      return `pairs ${ks.length}, grievances ${g}, rivals ${rv.length}, claims ${act.length} active (${act.reduce((n, c) => n + c.cells.length, 0)} cells) / ${dor.length} dormant (${dor.filter(c => c.why === 'realm').length} realms)` + (top ? `; top rivalry ${by(top.a).base}–${by(top.b).base} r=${top.r.toFixed(2)} wars=${top.nw}` : '');
    },
    ui: {
      chips: { grievance: 'grievance', rivalry: 'old rivalry', claims: 'claims on their land' },
      acts: { 'memory.reconcile': ['🕊 Reconcile', 'Gifts, hostages and a shared shrine: old grievances on both sides fade and the rivalry cools. Dear when they hold much against you.'] },
      relTags: tags,
      sections: [{ tab: 'for', html: section }],
      layers: [{ id: 'claims', label: 'Claims & rivalries', paint, pixels, legend: () => `<div>${T('Claims & rivalries')}</div><div class="cat"><span class="sw" style="background:#c7743099"></span>${T('Land a state lost and claims, in its colour')}</div><div class="cat"><span class="sw" style="background:#9696a099"></span>${T('Land of a fallen realm (a dormant claim)')}</div><div class="cat"><span class="bl" style="border-top:2px dashed #ff783c"></span>${T('Old rivals')}</div>` }],
      tip,
    },
  };
  ST.ext.register('memory', mod);
  // the API other modules use
  ST.memory = { grievance, addGrievance, rivalry, addRivalry, rivalOf, warsBetween, pair: (a, b) => pair(a, b), claimsOf, claimsOn, dormant, heldShare, addClaim, inherit, claimedCellsOf,
    get claims() { return claims; }, get rel() { return rel; } };
})();
