// =====================================================================
// P1 + P3 — alliances, wars with many sides, and graded hierarchy (docs/state-phase-fantasies.md, docs/states-ext-api.md).
//  (1) Ties: pairwise defensive or offensive pacts that arise from a shared threat (the enemy of my enemy), shared faith,
//      kin, trade and ideology, and fade when the danger passes. A tie that fights together, or lasts, is CEMENTED into a
//      named alliance (name from a member's town, flag, leader, members, founding year, wars). Alliances dissolve.
//  (2) Calls to arms on warStart: partners, alliance members, patrons and subjects' levies join w.sides by conditions
//      (trust, their own fear of the enemy, other wars). Refusal costs trust. Co-belligerents fight their own fronts in
//      warTick, can make a separate peace, and are settled in warEnd. Rebels may find a foreign backer (liberation wars).
//  (3) Balance of power: a hegemon index per sphere and for the world; states that fear a rising power make COALITIONS.
//  (4) Graded hierarchy over the core's vassal flag: tributary, protectorate, client, puppet — loyalty, tribute share,
//      levies, foreign-policy control, intrigue with the overlord's rival, and integration over time.
//  (5) Leagues: alliances with a common treasury; the leader's drift turns contributions into tribute and members into
//      clients (Athens and Delos); members secede. (6) Federations: small threatened states of one faith or people
//      unite into one federal state. (7) Partition treaties among maritime powers over overseas regions; colonial rivalry.
//  (8) Blocs: great powers with camps of allies and clients; deterrence between strong bloc leaders turns their
//      rivalry into proxy wars. Other modules feed deterrence and ideology through mod.deterrence / mod.affinity.
// Nothing here is an order: AI states act on these pressures, and the player buys pushes priced by the same conditions.
// API: States.alliances (see the end of the file and docs/states-ext-api.md §16).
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
  const rnd = () => Math.random();
  const chance = (ratePerCentury, dtY) => rnd() < 1 - Math.exp(-ratePerCentury * dtY / 100);
  const MEM = () => ST.memory || null;
  const mine = (...L) => L.some(P => P && P.id === E.playerId);
  const zh = n => ST.zhN(n);

  // ---------------- tuning ----------------
  const TIE_MAX = 4, AL_MAX = 9, NEAR = 26;   // ties per state; members per alliance; capitals this close (degrees) can ally without a shared border
  const GRADES = ['tributary', 'protectorate', 'client', 'puppet'];
  // share: of gross revenue paid as tribute; levy: odds of joining the overlord's wars; defend: odds the overlord defends it;
  // absorb: odds per ~50 years of integration (×loyalty); ctl: foreign policy follows the overlord; burden: loyalty cost
  const G = {
    tributary: { share: 0.05, levy: 0.15, defend: 0.2, absorb: 0.015, ctl: false, burden: 0 },
    protectorate: { share: 0.04, levy: 0.35, defend: 0.85, absorb: 0.04, ctl: true, burden: -0.08 },
    client: { share: 0.1, levy: 0.7, defend: 0.6, absorb: 0.08, ctl: true, burden: 0.06 },
    puppet: { share: 0.14, levy: 0.95, defend: 0.8, absorb: 0.2, ctl: true, burden: 0.14 },
  };
  const gradeOf = P => P && P.overlord ? (G[P.hiGrade] ? P.hiGrade : 'client') : null;

  // ---------------- state ----------------
  // ties[key] = { a, b, k: 'def' | 'off', t (sworn, S.t), trust 0–1, fought (wars side by side), won }
  // als: [{ id, nt (name template), site, css, color, flag, lead, mem: [ids], t, wars, won, coh, vs (the power it stands against),
  //        kind: 'alliance' | 'coalition' | 'holy', league: null | { t, tre, rate, drift, emp }, bloc, peak, ended, why }]
  // heg[sphere | 'w'] = { pid, idx, t0, rise, n }; blocs: [{ lead, camp: [ids], al, share }]; bip: { a, b, score }
  // trs: partition treaties [{ id, t, site, mem: [ids], alloc: { region: pid }, broken }]
  let ties = {}, als = [], nextA = 1, heg = {}, blocs = [], bip = null, trs = [], nextT = 1, cnt = {};
  let cache = null; // rebuilt every slow tick (and lazily after a load): strength, borders, threats, deterrence, proxies, overseas holdings
  let tIdx = null, aIdx = null; // id → [ties]; id → alliance
  const libPend = new Map(); // a state that just broke from its overlord → that overlord (this tick)
  const bump = k => { cnt[k] = (cnt[k] || 0) + 1; };
  const dirty = () => { tIdx = null; aIdx = null; wSet = null; };

  function idx() {
    if (tIdx) return;
    tIdx = new Map(); aIdx = new Map();
    for (const k in ties) { const t = ties[k]; for (const id of [t.a, t.b]) { const L = tIdx.get(id); if (L) L.push(t); else tIdx.set(id, [t]); } }
    for (const al of als) if (!al.ended) for (const id of al.mem) aIdx.set(id, al);
  }
  const tieOf = (a, b) => ties[key(a, b)] || null;
  const tiesOf = id => { idx(); return tIdx.get(id) || []; };
  const alOf = id => { idx(); return aIdx.get(id) || null; };
  const other = (t, id) => t.a === id ? t.b : t.a;
  const alName = al => T(al.nt, { x: zh(al.site) });
  // everyone bound to `id`: tie partners and fellow members of its alliance, with how far each can be trusted
  function partners(id) {
    const out = new Map();
    for (const t of tiesOf(id)) out.set(other(t, id), { id: other(t, id), trust: t.trust, k: t.k, tie: t });
    const al = alOf(id); if (al) for (const m of al.mem) if (m !== id) { const x = out.get(m); if (x) x.trust = Math.max(x.trust, al.coh); else out.set(m, { id: m, trust: al.coh, k: 'def', al }); }
    return [...out.values()];
  }
  // per-tick memos: partners of each state, and the pairs on opposite sides of a war
  let memoT = -1, wsT = -1, wSet = null; const pMemo = new Map();
  function partnersM(id) { if (memoT !== E.stT || !tIdx) { memoT = E.stT; pMemo.clear(); } let r = pMemo.get(id); if (!r) pMemo.set(id, r = partners(id)); return r; }
  function warSet() { if (wsT !== E.stT || !wSet) { wsT = E.stT; wSet = new Set(); for (const w of E.wars) { const s = ST.sidesOf(w); for (const x of s.a) for (const y of s.b) wSet.add(key(x, y)); } } return wSet; }
  const bound = (a, b) => { for (const t of tiesOf(a)) if (t.a === b || t.b === b) return true; const al = alOf(a); return !!al && al === alOf(b); }; // tieOf(a, b) through the id index (no key string)

  // ---------------- conditions ----------------
  function faithOf(P) {
    const fm = ST.faiths; if (fm && typeof fm.of === 'function') { try { const f = fm.of(P); if (f != null) return 'f' + f; } catch (e) { /* the faiths module is optional */ } }
    if (P.faithId != null) return 'f' + P.faithId;
    const D = S.deme(P.deme); return D ? D.belief : null;
  }
  const sameFaith = (P, Q) => { const a = faithOf(P); return !!a && a === faithOf(Q); };
  function kin(P, Q) {
    const hm = ST.houses; if (hm && typeof hm.kin === 'function') { try { if (hm.kin(P, Q)) return true; } catch (e) { /* optional */ } }
    return !!(P.dynasty && Q.dynasty && P.dynasty.name === Q.dynasty.name) || P.deme === Q.deme;
  }
  // other modules may define mod.affinity(P, Q) → −1…1 (ideology, government form) and mod.deterrence(P, Q) → 0…1 (how far a
  // direct war between P and Q is unthinkable: nuclear arms, mutual ruin). Their answers are summed (affinity) or maxed (deterrence).
  let mwT = null, mwC = {};
  function modsWith(fn) { if (mwT !== E.stT) { mwT = E.stT; mwC = {}; } return mwC[fn] || (mwC[fn] = ST.ext.list().filter(m => m.on && m.name !== 'alliances' && m.mod && typeof m.mod[fn] === 'function')); }
  function affinity(P, Q) { let v = 0; for (const m of modsWith('affinity')) { try { const r = +m.mod.affinity(P, Q); if (Number.isFinite(r)) v += r; } catch (e) { /* ignore */ } } return clamp(v, -1, 1); }
  function extDeterrence(P, Q, L) { let v = 0; for (const m of L || modsWith('deterrence')) { try { const r = +m.mod.deterrence(P, Q); if (Number.isFinite(r)) v = Math.max(v, r); } catch (e) { /* ignore */ } } return clamp(v, 0, 1); }
  const sphereOf = P => ST.recog ? ST.recog.sphereOf(P) : W.region[P.cap];
  const str = P => cache && cache.str.has(P.id) ? cache.str.get(P.id) : Math.max(1, ST.strength(P));

  // how much P fears X (0–1): relative strength across a shared border, grievance and rivalry, raiders, a war under way
  function threatOf(P, X, sP, sX, border, Mm) {
    let v = clamp((sX / sP - 0.7) / 1.8, 0, 1) * (border ? 1 : 0.45);
    if (Mm) v += 0.25 * Mm.grievance(P.id, X.id) + 0.12 * Mm.rivalry(P.id, X.id);
    if (X.kind === 'nomad' && P.kind !== 'nomad') v += 0.12;
    if (warSet().has(key(P.id, X.id))) v += 0.3;
    return clamp(v, 0, 1);
  }
  // the strongest danger two states share (not each other): { v, x }
  function common(a, b) {
    if (!cache) return { v: 0, x: null };
    const ta = cache.thr.get(a), tb = cache.thr.get(b); if (!ta || !tb) return { v: 0, x: null };
    let v = 0, x = null; for (const [o, va] of ta) { if (o === b) continue; const vb = tb.get(o); if (vb && Math.min(va, vb) > v) { v = Math.min(va, vb); x = o; } }
    return { v, x };
  }
  const fear = (P, X) => cache && cache.thr.get(P.id) ? cache.thr.get(P.id).get(X.id) || 0 : 0;
  const borders = (a, b) => !!(E.pairs && E.pairs.has(key(a, b)));
  const near = (P, Q) => borders(P.id, Q.id) || ST.d2deg(P.cap, Q.cap) < NEAR;
  const det = (a, b) => cache ? cache.det.get(key(a, b)) || 0 : 0;
  // a subject whose foreign policy its overlord decides
  const ctl = P => !!P.overlord && G[gradeOf(P)].ctl;

  // ---------------- the slow rebuild: strengths, borders, hegemons, threats, blocs, deterrence, proxies, overseas ----------------
  function rebuild() { rebuildCore(); rebuildOv(); rebuildBlocs(); }
  function rebuildCore() {
    const L = ST.alive(), strM = new Map(), nb = new Map(), sph = new Map();
    for (const P of L) { strM.set(P.id, Math.max(1, ST.strength(P))); nb.set(P.id, new Set()); sph.set(P.id, sphereOf(P)); }
    if (E.pairs) for (const { a, b } of E.pairs.values()) if (nb.has(a) && nb.has(b)) { nb.get(a).add(b); nb.get(b).add(a); }
    cache = { str: strM, nb, sph, thr: new Map(), det: cache ? cache.det : new Map(), proxy: cache ? cache.proxy : new Map(), ov: cache ? cache.ov : new Map(), free: cache ? cache.free : {}, camp: cache ? cache.camp : new Map() };
    const thr = cache.thr, Mm = MEM();
    for (const P of L) {
      const m = new Map(), sP = strM.get(P.id);
      for (const x of nb.get(P.id)) { const X = by(x); const v = threatOf(P, X, sP, strM.get(x), true, Mm); if (v > 0.05) m.set(x, v); }
      const h = heg[sph.get(P.id)];
      if (h && h.pid !== P.id && h.hx > 0) { const H = by(h.pid); if (live(H)) { const d = ST.d2deg(P.cap, H.cap); if (d < 35) m.set(h.pid, Math.max(m.get(h.pid) || 0, clamp((h.hx - 0.3) / 0.3, 0, 1) * (d < 18 ? 0.8 : 0.5) * (h.rise > 0.02 ? 1.2 : 1))); } }
      thr.set(P.id, m);
    }
    pMemo.clear();
  }
  // overseas holdings of each state with ships, by macro-region (for spheres of influence and partition treaties)
  function rebuildOv() {
    const ov = cache.ov = new Map(), fr = cache.free = {};
    for (const P of ST.alive()) {
      if (P.kind === 'nomad' || !(ST.seaRange(P) >= 9)) continue; // only states with sea-going ships hold land overseas
      const cr = W.region[P.cap]; let m = null;
      for (const c of P.cl) { const r = W.region[c]; if (r === cr || F.own[c] !== P.id) continue; if (ST.d2deg(c, P.cap) < 12) continue; if (!m) m = new Map(); m.set(r, (m.get(r) || 0) + 1); }
      if (m) ov.set(P.id, m);
    }
    for (const c of W.landIdx) if (!F.own[c] && F.pop[c] > 0) fr[W.region[c]] = (fr[W.region[c]] || 0) + 1;
  }
  // camps of the blocs, deterrence between their leaders, and the proxy pairs that pressure turns into
  function rebuildBlocs() {
    const nb = cache.nb; cache.det = new Map(); cache.proxy = new Map(); cache.camp = new Map();
    for (const b of blocs) { const s = new Set(b.camp); s.add(b.lead); for (const id of s) cache.camp.set(id, b.lead); }
    const pairs = E.pairs ? [...E.pairs.values()] : [];
    const ext = modsWith('deterrence');
    if (ext.length) for (const { a, b } of pairs) { const A = by(a), B = by(b); if (!live(A) || !live(B)) continue; const d = extDeterrence(A, B, ext); if (d > 0.02) cache.det.set(key(a, b), d); }
    for (let i = 0; i < blocs.length; i++) for (let j = i + 1; j < blocs.length; j++) {
      const A = by(blocs[i].lead), B = by(blocs[j].lead); if (!live(A) || !live(B)) continue;
      let d = blocDet(A, B); if (ext.length) d = Math.max(d, extDeterrence(A, B, ext)); if (d > 0.02) cache.det.set(key(A.id, B.id), d);
      if (d < 0.3) continue;
      const ca = new Set(blocs[i].camp.concat(A.id)), cb = new Set(blocs[j].camp.concat(B.id));
      const Mm = MEM(), hostile = 0.5 + (Mm ? Mm.rivalry(A.id, B.id) * 0.3 + 0.2 * (Mm.grievance(A.id, B.id) + Mm.grievance(B.id, A.id)) : 0);
      const f = 1.2 + 0.6 * d * Math.min(1.5, hostile);
      for (const { a, b } of pairs) {
        if ((a === A.id && b === B.id) || (a === B.id && b === A.id)) continue;
        const sa = ca.has(a) ? 'A' : cb.has(a) ? 'B' : null, sb = ca.has(b) ? 'A' : cb.has(b) ? 'B' : null;
        if (sa === sb || (!sa && !sb)) continue;
        // a buffer: a state in neither camp that borders both
        if (!sa || !sb) { const z = sa ? b : a, zn = nb.get(z); if (!zn || ![...zn].some(x => ca.has(x)) || ![...zn].some(x => cb.has(x))) continue; }
        cache.proxy.set(key(a, b), { f, A: A.id, B: B.id });
      }
    }
  }
  // two bloc leaders of comparable strength do not fight each other directly
  function blocDet(A, B) {
    const ba = blocs.find(b => b.lead === A.id), bb = blocs.find(b => b.lead === B.id); if (!ba || !bb) return 0;
    const r = (cache.str.get(A.id) || 1) / (cache.str.get(B.id) || 1); if (r < 0.4 || r > 2.5) return 0;
    return 0.6 * clamp(Math.min(ba.share, bb.share) / 0.12, 0, 1);
  }

  // ---------------- hegemony: the strongest power's share of each sphere's strength, and the world's ----------------
  function hegemony() {
    const acc = new Map(); let wt = 0, wtop = null, wn = 0;
    for (const P of ST.alive()) {
      const s = str(P), k = sphereOf(P); let x = acc.get(k); if (!x) acc.set(k, x = { sum: 0, top: null, ts: 0, n: 0 });
      x.sum += s; x.n++; if (s > x.ts) { x.ts = s; x.top = P; } wt += s; wn++; if (!wtop || s > str(wtop)) wtop = P;
    }
    const next = {};
    // hegemonic (hx > 0) only well above a fair share: a third of four states' strength is no hegemony, of ten it is
    const set = (k, top, idx, n) => { const p = heg[k]; next[k] = { pid: top.id, idx: +idx.toFixed(3), hx: idx >= Math.max(0.36, 1.8 / n) ? +idx.toFixed(3) : 0, t0: p && p.pid === top.id ? p.t0 : S.t, rise: p && p.pid === top.id ? +(idx - p.idx).toFixed(3) : 0, n }; };
    for (const [k, x] of acc) if (x.n >= 3 && x.top) set(k, x.top, x.ts / x.sum, x.n);
    if (wtop && wn >= 3) set('w', wtop, str(wtop) / wt, wn);
    heg = next;
  }
  const hegOf = P => { if (!P) return 0; let v = 0; for (const k in heg) if (heg[k].pid === P.id) v = Math.max(v, heg[k].hx || 0); return v; };

  // ---------------- ties ----------------
  function tieScore(A, B, border) {
    const ct = common(A.id, B.id), Mm = MEM();
    let v = 0.9 * ct.v;
    if (sameFaith(A, B)) v += 0.18;
    if (kin(A, B)) v += 0.12;
    const tr = A.trade.find(t => t.id === B.id); if (tr) v += Math.min(0.15, 0.3 * tr.v);
    v += 0.2 * affinity(A, B);
    if (Mm) v -= 0.4 * (Mm.grievance(A.id, B.id) + Mm.grievance(B.id, A.id)) + 0.25 * Mm.rivalry(A.id, B.id);
    if (border) v -= 0.08; // neighbours quarrel: the natural ally is the neighbour's neighbour (Kautilya's mandala)
    return { v, ct };
  }
  function makeTie(A, B, k, trust, quiet) {
    const t = ties[key(A.id, B.id)] = { a: Math.min(A.id, B.id), b: Math.max(A.id, B.id), k, t: S.t, trust, fought: 0, won: 0 };
    dirty(); bump('ties');
    if (!quiet) ST.chron(A, T(k === 'off' ? '{a} and {b} swear an alliance of arms: what one attacks, the other attacks too.' : '{a} and {b} swear a defensive alliance: an attack on one is an attack on both.', { a: ST.the(A), b: ST.the(B) }), { icon: '🤝', quiet: !mine(A, B), key: mine(A, B) });
    return t;
  }
  function breakTie(t, why) { delete ties[key(t.a, t.b)]; dirty(); if (why) bump('tieEnd:' + why); }
  function formTies(dtY) {
    const L = ST.alive().filter(P => P.kind !== 'nomad' && P.cells >= 2);
    const thrN = L.map(P => cache.thr.get(P.id).size), nbS = L.map(P => cache.nb.get(P.id)), lat = L.map(P => W.lat[P.cap]); // per state, read once for the O(n²) pass
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
      const A = L[i], B = L[j];
      if (!(thrN[i] && thrN[j]) && !A.trade.some(t => t.id === B.id)) continue; // no danger and no trade: no reason to bind
      const border = !!nbS[i] && nbS[i].has(B.id); if (!border && (Math.abs(lat[i] - lat[j]) > NEAR || ST.d2deg(A.cap, B.cap) > NEAR)) continue; // (cheap distance test before the tie lookups)
      if (tieOf(A.id, B.id) || (alOf(A.id) && alOf(A.id) === alOf(B.id))) continue;
      if (A.overlord === B.id || B.overlord === A.id || ST.atWar(A.id, B.id)) continue;
      if ((ctl(A) && A.overlord !== B.overlord) || (ctl(B) && B.overlord !== A.overlord)) continue; // the overlord decides
      const pa = mine(A) && (A.policy.allies || 'loyal') === 'aloof', pb = mine(B) && (B.policy.allies || 'loyal') === 'aloof'; if (pa || pb) continue;
      const nA = tiesOf(A.id).length, nB = tiesOf(B.id).length; if (nA >= TIE_MAX || nB >= TIE_MAX) continue;
      const sc = tieScore(A, B, border); if (sc.v <= 0.3) continue;
      if (!chance(0.7 * (sc.v - 0.3) / (1 + 0.5 * (nA + nB)), dtY)) continue;
      const Mm = MEM(), X = sc.ct.x, off = X && Mm && Mm.grievance(A.id, X) + Mm.grievance(B.id, X) > 0.5 && rnd() < 0.5;
      makeTie(A, B, off ? 'off' : 'def', 0.45 + 0.15 * (sameFaith(A, B) ? 1 : 0) + 0.2 * sc.ct.v);
    }
  }
  // trust drifts toward what the shared danger warrants; a tie with no danger behind it lapses
  function tendTies(dtY) {
    for (const k in ties) {
      const t = ties[k], A = by(t.a), B = by(t.b);
      if (!live(A) || !live(B)) { breakTie(t); continue; }
      const ct = common(t.a, t.b).v, al = alOf(t.a), same = al && al === alOf(t.b);
      const target = 0.05 + 0.7 * ct + (sameFaith(A, B) ? 0.1 : 0) + (kin(A, B) ? 0.05 : 0) + (same ? 0.1 : 0) + 0.1 * affinity(A, B);
      t.trust = clamp(t.trust + (target - t.trust) * Math.min(1, dtY / 220), 0, 1);
      if (t.trust < 0.13 && !same) {
        breakTie(t, 'lapsed');
        ST.chron(A, T('The alliance between {a} and {b} lapses: the danger that bound them has passed.', { a: ST.the(A), b: ST.the(B) }), { icon: '🍂', quiet: !mine(A, B), key: mine(A, B) });
      }
    }
  }

  // ---------------- named alliances ----------------
  function hsl(h, s, l) { const f = n => { const k = (n + h * 12) % 12, a = s * Math.min(l, 1 - l); return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); }; return [f(0), f(8), f(4)]; }
  function makeFlag(L, css) {
    try { const f = ST.genFlag({ id: 0, css, neo: false, kind: 'kingdom', deme: L.deme, cl: L.cl, cap: L.cap, inst: L.inst, flag: L.flag }, L); if (f && f.f) { f.f[0] = css; return f; } } catch (e) { /* headless or no flag rules */ }
    return { f: [css, '#f2efe6', '#1d1d22'], div: 'chief', ch: '', cc: '#f2efe6' };
  }
  function siteFor(A, B) { // named after the smaller member's seat (Delos, Cambrai): unless another living alliance has it
    const tryN = [B.capName, A.capName].filter(Boolean);
    for (const n of tryN) if (!als.some(al => !al.ended && al.site === n)) return n;
    let n = null; try { if (typeof Lang !== 'undefined' && Lang.name) n = Lang.name(S.deme(B.deme), 'city'); } catch (e) { /* no languages */ }
    return n || tryN[0] || '?';
  }
  function createAlliance(A, B, kind, vs) {
    const [L, O] = str(A) >= str(B) ? [A, B] : [B, A];
    const nt = kind === 'coalition' ? (rnd() < 0.5 ? 'Grand Alliance of {x}' : 'Coalition of {x}') : kind === 'holy' ? 'Holy League of {x}' : rnd() < 0.55 ? 'League of {x}' : 'Alliance of {x}';
    const color = hsl(((L.hue || 0) + 0.45 + 0.1 * rnd()) % 1, 0.6, 0.5), css = ST.hex(color);
    const al = { id: nextA++, nt, site: siteFor(L, O), css, color, flag: makeFlag(L, css), lead: L.id, mem: [L.id, O.id], t: S.t, wars: 0, won: 0, coh: 0.6, vs: vs || null, kind, league: null, bloc: false, peak: 2, ended: null, why: null };
    als.push(al); dirty(); bump('cemented');
    const V = vs ? by(vs) : null;
    ST.chron(L, V ? T('{a} and {b} bind themselves in the {n} against {v}.', { a: ST.the(L), b: ST.the(O), n: alName(al), v: ST.the(V) }) : T('{a} and {b} bind themselves in the {n}.', { a: ST.the(L), b: ST.the(O), n: alName(al) }), { icon: '🛡', key: mine(L, O), big: kind === 'coalition' && hegOf(V) > 0.45, world: kind === 'coalition' });
    ST.ext.event('allianceFormed', { al, A: L, B: O });
    return al;
  }
  function joinAl(al, P, quiet) {
    if (al.mem.includes(P.id)) return;
    const old = alOf(P.id); if (old) leaveAl(old, P, 'switched', true);
    al.mem.push(P.id); al.peak = Math.max(al.peak, al.mem.length); dirty();
    const Ld = by(al.lead); if (Ld && !tieOf(P.id, Ld.id) && Ld !== P) makeTie(P, Ld, 'def', al.coh, true);
    if (!quiet) ST.chron(P, T('{p} joins the {n}.', { p: ST.the(P), n: alName(al) }), { icon: '🛡', quiet: !mine(P) && !mine(Ld), key: mine(P) });
  }
  function leaveAl(al, P, why, quiet) {
    al.mem = al.mem.filter(id => id !== P.id); dirty(); bump('left:' + why);
    if (!quiet && live(P)) ST.chron(P, T(why === 'expelled' ? '{p} is expelled from the {n} for attacking an ally.' : '{p} leaves the {n}.', { p: ST.the(P), n: alName(al) }), { icon: '🚪', quiet: !mine(P), key: mine(P) });
    if (al.mem.length < 2) endAl(al, why === 'fell' ? 'fell' : 'empty');
    else if (al.lead === P.id) electLead(al);
  }
  function electLead(al) { let best = null; for (const id of al.mem) { const Q = by(id); if (live(Q) && (!best || str(Q) > str(best))) best = Q; } if (best && best.id !== al.lead) { al.lead = best.id; bump('newLead'); } }
  function endAl(al, why) {
    if (al.ended) return;
    al.ended = S.t; al.why = why; dirty(); bump('ended:' + why);
    const L = by(al.lead);
    const TX = { empty: 'The {n} is no more: too few members are left to keep it.', faded: 'The {n} dissolves: the danger that made it has passed.', fell: 'The {n} dies with its last members.', federation: '', drift: '' };
    if (TX[why]) ST.chron(live(L) ? L : null, T(TX[why], { n: alName(al) }), { icon: '🍂', quiet: !mine(L), key: mine(L), world: al.peak >= 4 });
    ST.ext.event('allianceEnded', { al, why });
  }
  // a tie that has fought side by side, or held for generations, becomes a named alliance; a common foe that dominates
  // the sphere makes it a coalition, a common faith against an unbeliever a holy league
  function cement(dtY) {
    for (const k in ties) {
      const t = ties[k], A = by(t.a), B = by(t.b); if (!live(A) || !live(B)) continue;
      const aA = alOf(t.a), aB = alOf(t.b); if (aA && aA === aB) continue;
      const age = t.t - S.t, ct = common(t.a, t.b), hg = ct.x ? hegOf(by(ct.x)) : 0;
      const zx = ct.x && ST.govern && ST.govern.zealOf ? ST.govern.zealOf(by(ct.x)) : 0; // govern: a zealous revolutionary state; the old order closes ranks
      const ok = (t.fought >= 1 && age >= 30 && t.trust >= 0.5) || (age >= 150 && t.trust >= 0.62) || (hg >= 0.38 && ct.v >= 0.4 && age >= 20 && t.trust >= 0.5) || (zx >= 0.25 && ct.v >= 0.3 && age >= 15 && t.trust >= 0.45);
      if (!ok || !chance(60, dtY)) continue;
      if (!aA && !aB) {
        const X = ct.x ? by(ct.x) : null;
        const kind = hg >= 0.38 || zx >= 0.25 ? 'coalition' : X && sameFaith(A, B) && !sameFaith(A, X) ? 'holy' : 'alliance';
        createAlliance(A, B, kind, X && ct.v > 0.25 ? X.id : null);
      } else if (aA && !aB && aA.mem.length < AL_MAX && !aA.mem.some(m => ST.atWar(m, t.b))) joinAl(aA, B);
      else if (aB && !aA && aB.mem.length < AL_MAX && !aB.mem.some(m => ST.atWar(m, t.a))) joinAl(aB, A);
    }
  }
  // what the alliance as a whole fears: the outside power that most of its members fear
  function alThreat(al) {
    const acc = new Map();
    for (const id of al.mem) { const m = cache.thr.get(id); if (m) for (const [x, v] of m) if (!al.mem.includes(x)) acc.set(x, (acc.get(x) || 0) + v); }
    let v = 0, x = null; for (const [o, s] of acc) if (s / al.mem.length > v) { v = s / al.mem.length; x = o; }
    return { v, x };
  }
  function tendAlliances(dtY) {
    for (const al of als) {
      if (al.ended) continue;
      al.mem = al.mem.filter(id => live(by(id))); if (al.mem.length < 2) { endAl(al, 'empty'); continue; }
      electLead(al);
      const th = alThreat(al); al.thr = +th.v.toFixed(3);
      if (th.x && th.v > 0.2) al.vs = th.x; else if (al.vs && !live(by(al.vs))) al.vs = null;
      if (al.kind === 'alliance' && al.vs && ST.govern && ST.govern.zealOf && ST.govern.zealOf(by(al.vs)) >= 0.25) al.kind = 'coalition'; // govern: against a revolutionary state the alliance becomes a coalition of the old order
      const target = 0.12 + 0.75 * th.v + (al.league ? 0.05 : 0) + Math.min(0.1, 0.03 * al.won);
      al.coh = clamp(al.coh + (target - al.coh) * Math.min(1, dtY / 180), 0, 1);
      if (al.coh < 0.16) { endAl(al, 'faded'); continue; }
      // newcomers: a state tied to a member that fears the alliance's foe
      if (al.mem.length < AL_MAX && al.vs) {
        for (const id of al.mem.slice()) for (const t of tiesOf(id)) {
          const o = other(t, id), Q = by(o); if (!live(Q) || al.mem.includes(o) || alOf(o) || ctl(Q) || t.trust < 0.45 || al.mem.some(m => ST.atWar(m, o))) continue;
          if (fear(Q, by(al.vs)) > 0.3 && chance(40, dtY)) joinAl(al, Q);
        }
      }
      if (!al.ended) league(al, dtY);
    }
    if (als.length > 120) als = als.filter(al => !al.ended || al.ended - S.t < 1500);
  }

  // ---------------- leagues: a common treasury, and the leader's drift towards empire ----------------
  function league(al, dtY) {
    const L = by(al.lead); if (!live(L)) return;
    const tot = al.mem.reduce((s, id) => s + str(by(id)), 0), share = str(L) / Math.max(1, tot);
    if (!al.league) {
      if (L.id !== E.playerId && al.mem.length >= 3 && al.t - S.t >= 50 && al.coh >= 0.5 && share > 0.3 && share < 0.75 && (al.vs || al.wars) && chance(25, dtY)) foundLeague(al, false);
      return;
    }
    const lg = al.league;
    // drift: a dominant leader treats the treasury as its own (Athens moved Delos's chest to the Acropolis in 454 BCE)
    lg.drift = clamp(lg.drift + dtY / 100 * 0.05 * clamp((share - 0.4) / 0.3, -1, 1.5) + (L.kind === 'empire' ? dtY / 100 * 0.02 : 0), 0, 1);
    if (!lg.emp && lg.drift >= 0.5) {
      lg.emp = S.t; bump('leagueEmpire');
      ST.chron(L, T('{p} moves the treasury of the {n} to {c}: the allies\' contributions are now tribute.', { p: ST.the(L), n: alName(al), c: zh(L.capName) }), { icon: '🏛', big: true, key: mine(L) });
      for (const id of al.mem.slice()) { const X = by(id); if (!live(X) || X === L || X.overlord || X.id === E.playerId && str(X) > 0.45 * str(L)) continue; if (str(X) < 0.45 * str(L)) subjugate(X, L, 'client', 'league'); }
    }
    // members' resistance: secession from a league turned empire (Naxos, Thasos)
    for (const id of al.mem.slice()) {
      const X = by(id); if (!live(X) || X === L || X.id === E.playerId) continue;
      const Mm = MEM(), res = lg.drift * (1 - (al.thr || 0)) + (Mm ? 0.3 * Mm.grievance(X.id, L.id) : 0) - (X.overlord === L.id ? 0.4 * (X.hiLoyal - 0.4) : 0);
      if (res > 0.35 && chance(25 * res, dtY)) {
        ST.chron(X, T('{p} secedes from the {n} and refuses its dues.', { p: ST.the(X), n: alName(al) }), { icon: '✊', quiet: !mine(L), key: mine(L) });
        bump('secede'); leaveAl(al, X, 'seceded', true); const t = tieOf(X.id, L.id); if (t) breakTie(t);
        if (Mm) Mm.addGrievance(L.id, X.id, 0.2, 'secession');
        if (X.overlord === L.id && rnd() < 0.6) ST.startWar(X, L, 'revolt');
        if (al.ended) return;
      }
    }
  }
  function foundLeague(al, paid) {
    const L = by(al.lead);
    al.league = { t: S.t, tre: 0, rate: 0.03, drift: paid ? 0.1 : 0, emp: null };
    bump('leagues');
    ST.chron(L, T('The {n} becomes a league with a common treasury at {c}: each member pays its share for the common defence.', { n: alName(al), c: zh(al.site) }), { icon: '🏛', key: mine(L), world: al.mem.length >= 4 });
  }
  // contributions every tick: members pay (tribOut, read by econ on the next tick), the leader skims what drift allows
  function leagueFlows(dtY) {
    for (const al of als) {
      if (al.ended || !al.league) continue;
      const lg = al.league, L = by(al.lead); if (!live(L)) continue;
      let pot = 0;
      for (const id of al.mem) { const X = by(id); if (!live(X) || (X.overlord === L.id && X !== L)) continue; const c = lg.rate * X.revenue; X.tribOut += c; pot += c; }
      L.tribIn += lg.drift * pot;
      lg.tre = clamp(lg.tre * Math.pow(0.97, dtY / 10) + (1 - lg.drift) * pot * dtY / 10, 0, 1e12);
      if (E.wars.some(w => al.mem.some(id => ST.warHas(w, id)))) lg.tre *= 0.8; // a war chest is spent
    }
  }

  // ---------------- graded hierarchy ----------------
  function subjugate(X, O, grade, how) {
    if (X.overlord && X.overlord !== O.id) return false;
    const was = X.overlord; X.overlord = O.id; X.hiGrade = grade; X.hiLoyal = 0.35; X.hiSince = S.t;
    const al = alOf(X.id); if (al && !al.mem.includes(O.id) && G[grade].ctl) leaveAl(al, X, 'subjugated', true);
    if (!was) ST.ext.event('vassal', { P: X, O, how });
    return true;
  }
  function hierarchy(dtY) {
    const Mm = MEM();
    for (const P of ST.alive()) {
      if (!P.overlord) { if (P.hiGrade) { P.hiGrade = null; P.hiIntr = null; } continue; }
      const O = by(P.overlord); if (!live(O)) continue;
      if (!G[P.hiGrade]) P.hiGrade = 'client';
      const g = G[P.hiGrade], sP = str(P), sO = str(O);
      // loyalty: awe and protection hold a subject; tribute, grievance, foreign faith and a strong rival next door loosen it
      let rival = null, rv = 0;
      for (const x of cache.nb.get(P.id) || []) { if (x === O.id) continue; const X = by(x); const r = (Mm ? Mm.rivalry(O.id, x) + Mm.grievance(x, O.id) : 0) + (ST.atWar(O.id, x) ? 1 : 0); if (r > 0.4 && str(X) > 0.8 * sP && r > rv) { rv = r; rival = X; } }
      const outside = [...(cache.thr.get(P.id) || new Map())].filter(([x]) => x !== O.id).reduce((m, [, v]) => Math.max(m, v), 0);
      const target = 0.45 + (sameFaith(P, O) ? 0.12 : -0.05) + (P.lineage === O.lineage ? 0.1 : -0.05) + 0.12 * clamp((sO / sP - 2) / 4, 0, 1)
        - (Mm ? 0.25 * Mm.grievance(P.id, O.id) : 0) - g.burden + 0.15 * (O.legit - 0.5) + 0.15 * outside - (rival ? 0.2 : 0);
      P.hiLoyal = clamp(P.hiLoyal + (clamp(target, 0, 1) - P.hiLoyal) * Math.min(1, dtY / 150), 0, 1);
      // intrigue with the overlord's rival
      if (P.hiLoyal < 0.35 && rival) { if (P.hiIntr !== rival.id) { P.hiIntr = rival.id; bump('intrigue'); ST.chron(P, T('{p} sends secret envoys to {r}, the rival of its overlord {o}.', { p: ST.the(P), r: ST.the(rival), o: ST.the(O) }), { icon: '🕯', quiet: !mine(P, O, rival), key: mine(O) }); } }
      else if (P.hiLoyal > 0.5) P.hiIntr = null;
      if (O.id === E.playerId || P.id === E.playerId) continue; // the player's own subjects and overlord change grade only by paid acts or war
      // grade drift: a loyal subject of a far stronger overlord is drawn in; a disloyal one slips its leash; a threatened one seeks protection
      const yrs = P.hiSince != null ? P.hiSince - S.t : 100, i = GRADES.indexOf(P.hiGrade);
      if (P.hiGrade === 'tributary' && outside > 0.5 && P.hiLoyal > 0.45 && chance(20, dtY)) regrade(P, O, 'protectorate');
      else if (yrs > 100 && P.hiLoyal > 0.55 && sO > 3 * sP && i < 3 && chance(15, dtY)) regrade(P, O, GRADES[i === 0 ? 2 : i + 1]);
      else if (P.hiLoyal < 0.22 && i > 0 && chance(20, dtY)) regrade(P, O, GRADES[i === 3 ? 2 : 0]);
    }
  }
  function regrade(P, O, grade) {
    if (!G[grade] || P.hiGrade === grade) return;
    const tighter = GRADES.indexOf(grade) > GRADES.indexOf(P.hiGrade);
    P.hiGrade = grade; P.hiSince = S.t; bump('regrade');
    const al = alOf(P.id); if (al && G[grade].ctl && !al.mem.includes(O.id)) leaveAl(al, P, 'subjugated', true);
    ST.chron(O, T(tighter ? '{p} tightens its hold: {q} is now its {g}.' : '{q} loosens the hold of {p}: it is now its {g}.', { p: ST.the(O), q: ST.the(P), g: T(grade) }), { icon: '⛓', quiet: !mine(P, O), key: mine(P, O) });
  }
  function integrate(P, O) {
    const n = P.cl.length;
    for (const c of P.cl) if (F.own[c] === P.id) { ST.claim(O, c); O.cl.push(c); }
    ST.chron(O, T('{o} integrates its {g} {p}: {n} provinces become its own.', { o: ST.the(O), g: T(gradeOf(P)), p: ST.the(P), n }), { icon: '⛓', key: mine(O) });
    bump('integrated');
    ST.ext.event('vassalEnd', { P, O, how: 'absorbed' });
    ST.endPolity(P, O, T('absorbed by {p}', { p: O.name }));
  }

  // ---------------- federations ----------------
  // small states of one faith or one people, bordering each other, long allied against a strong foe, swear an oath of union
  function fedFit(al) {
    const M = al.mem.map(by).filter(live); if (M.length < 2) return null;
    if (al.league && al.league.drift > 0.3) return null;
    if (M.some(X => X.overlord || X.cells > 30 || X.kind === 'empire' || X.kind === 'nomad')) return null;
    const fa = {}, ln = {}; for (const X of M) { const f = faithOf(X); fa[f] = (fa[f] || 0) + 1; ln[X.lineage] = (ln[X.lineage] || 0) + 1; }
    const one = Math.max(...Object.values(fa), ...Object.values(ln)) / M.length;
    const joined = M.every(X => M.some(Y => Y !== X && borders(X.id, Y.id)));
    return { M, one, joined, thr: al.thr || 0 };
  }
  function federations(dtY) {
    for (const al of als) {
      if (al.ended || al.t - S.t < 80) continue;
      const f = fedFit(al); if (!f || !f.joined || f.one < 0.75 || f.thr < 0.45) continue;
      if (f.M.some(X => X.id === E.playerId)) continue; // the player's alliance federates only by the paid act
      if (chance(15, dtY)) federate(al, f.M.slice().sort((a, b) => b.pop - a.pop)[0]);
    }
  }
  function federate(al, core) {
    const M = al.mem.map(by).filter(X => live(X) && X !== core);
    const rec = { t: S.t, n: alName(al), mem: [], styled: null };
    for (const X of M) {
      const cells = X.cl.filter(c => F.own[c] === X.id);
      rec.mem.push({ id: X.id, base: X.base, capName: X.capName, cap: X.cap, cells: cells.slice(0, 300) });
      for (const c of cells) { ST.claim(core, c); core.cl.push(c); }
      for (const Q of ST.alive()) if (Q.overlord === X.id) Q.overlord = core.id;
    }
    endAl(al, 'federation');
    const names = M.map(X => ST.the(X)).join(', ');
    for (const X of M) ST.endPolity(X, core, T('joined the federation of {p}', { p: core.name }));
    core.alFed = rec; core.alRg.fedT = S.t;
    if (!core.customName && !core.baseCustom && core.kind !== 'city') { core.customName = T('{b} Confederation', { b: zh(core.base) }); rec.styled = core.customName; core.name = ST.nameOf(core); }
    bump('federations');
    ST.chron(core, T('An oath of union: {list} and {p} become one federation, {q}. Each keeps its own laws; together they stand.', { list: names, p: ST.the(core), q: core.name }), { icon: '🤝', big: true, key: mine(core) });
    ST.ext.event('allianceEnded', { al, why: 'federation', P: core });
  }
  function fedTension(P) {
    const f = P.alFed; if (!f || !f.mem.length || f.t - S.t < 60) return 0;
    let n = 0, tot = 0; for (const m of f.mem) for (const c of m.cells) { tot++; if (F.own[c] === P.id) n++; }
    const share = P.cells ? n / P.cells : 0, thr = cache ? Math.max(0, ...[...(cache.thr.get(P.id) || new Map()).values()]) : 0.5;
    return share * (0.08 + 0.45 * (1 - Math.min(1, thr / 0.5)));
  }

  // ---------------- partition treaties and spheres of influence overseas ----------------
  function partitions(dtY) {
    for (const tr of trs) if (!tr.broken && !tr.ended) { tr.mem = tr.mem.filter(id => live(by(id))); if (tr.mem.length < 2 || tr.t - S.t > 400) tr.ended = S.t; }
    const byReg = new Map();
    for (const [pid, m] of cache.ov) for (const [r, n] of m) if (n >= 3) { const L = byReg.get(r); if (L) L.push(pid); else byReg.set(r, [pid]); }
    const alloc = new Set(); for (const tr of trs) if (!tr.ended && !tr.broken) for (const r in tr.alloc) alloc.add(+r);
    for (const [r, ps] of byReg) {
      if (ps.length < 2 || alloc.has(r) || (cache.free[r] || 0) < 8) continue;
      const pw = ps.map(by).filter(P => live(P) && !P.overlord).sort((a, b) => str(b) - str(a)).slice(0, 4);
      const grp = []; for (const P of pw) if (grp.every(Q => !ST.atWar(P.id, Q.id))) grp.push(P);
      if (grp.length < 2 || grp.some(P => P.id === E.playerId) || !chance(30, dtY)) continue;
      makeTreaty(grp, r);
    }
  }
  function makeTreaty(grp, r0) {
    const host = grp[0], tr = { id: nextT++, t: S.t, site: host.capName, mem: grp.map(P => P.id), alloc: {}, broken: null, ended: null };
    const regs = new Set([r0]); for (const P of grp) { const m = cache.ov.get(P.id); if (m) for (const [r, n] of m) if (n >= 3 && grp.filter(Q => (cache.ov.get(Q.id) || new Map()).get(r) >= 3).length >= 2) regs.add(r); }
    for (const r of regs) { let best = null, bn = -1; for (const P of grp) { const n = (cache.ov.get(P.id) || new Map()).get(r) || 0; if (n > bn) { bn = n; best = P; } } tr.alloc[r] = best.id; }
    trs.push(tr); bump('partitions');
    ST.chron(host, T('At {x}, {list} draw a line across the world: each takes its sphere in {r}.', { x: zh(tr.site), list: grp.map(P => ST.the(P)).join(', '), r: [...regs].map(r => T(W.REGIONS[r] || '?')).join(', ') }), { icon: '🗺', big: true, key: mine(...grp) });
    return tr;
  }
  const treatyOf = (a, b) => trs.find(tr => !tr.ended && !tr.broken && tr.mem.includes(a) && tr.mem.includes(b)) || null;
  // a sphere of influence: the region a treaty gave a power, though it does not own the land
  const sphereHolder = r => { for (const tr of trs) if (!tr.ended && !tr.broken && tr.alloc[r] != null) return tr.alloc[r]; return null; };
  function violations() { // a party that takes land in a sphere the treaty gave another provokes it
    if (!cache) return;
    for (const tr of trs) { if (tr.ended || tr.broken) continue;
      for (const id of tr.mem) { const m = cache.ov.get(id); if (!m) continue; for (const r in tr.alloc) { const h = tr.alloc[r]; if (h === id || !(m.get(+r) > 0)) continue; const Mm = MEM(); if (Mm) Mm.addGrievance(h, id, 0.05, 'partition'); } } }
  }

  // ---------------- blocs ----------------
  function blocsStep() {
    const L = ST.alive(); let tot = 0; for (const P of L) tot += str(P);
    const big = L.slice().sort((a, b) => str(b) - str(a)).slice(0, 4);
    const next = [];
    for (const P of big) {
      const share = str(P) / Math.max(1, tot); if (share < 0.08) continue;
      const camp = new Set(), al = alOf(P.id);
      if (al && al.lead === P.id) for (const m of al.mem) if (m !== P.id) camp.add(m);
      for (const Q of L) if (Q.overlord === P.id || (Q.overlord && camp.has(Q.overlord))) camp.add(Q.id);
      if (camp.size < 3) continue;
      const old = blocs.find(b => b.lead === P.id);
      next.push({ lead: P.id, camp: [...camp], al: al && al.lead === P.id ? al.id : null, share: +share.toFixed(3), t0: old ? old.t0 : S.t });
      if (al && al.lead === P.id && !al.bloc) { al.bloc = S.t; ST.chron(P, T('The {n} has become a bloc: {p} leads a camp of {k} allies and clients.', { n: alName(al), p: ST.the(P), k: camp.size }), { icon: '🌐', world: true, key: mine(P) }); }
    }
    for (const al of als) if (al.bloc && !next.some(b => b.al === al.id)) al.bloc = false;
    blocs = next;
    // the two-bloc world: two camps whose leaders hold much of the world's strength and do not fight each other
    const bs = blocs.slice().sort((a, b) => b.share - a.share);
    if (bs.length >= 2) { const [a, b] = bs; bip = { a: a.lead, b: b.lead, score: +Math.min(b.share / 0.14, (a.share + b.share) / 0.4, Math.min(a.camp.length, b.camp.length) / 3, ST.atWar(a.lead, b.lead) ? 0.5 : 9).toFixed(3) }; }
    else bip = null;
  }

  // ---------------- calls to arms ----------------
  // who might stand with `id` in a war against `enemy`: partners, alliance members, a patron, the levies of its subjects
  function callees(id, enemy, offensive) {
    const out = new Map(), P = by(id);
    for (const p of partners(id)) {
      const al = p.al || alOf(id), coal = al && al.mem.includes(p.id) && (al.kind === 'coalition' || al.league) && al.vs === enemy.id;
      if (offensive && p.k !== 'off' && !coal) continue;
      out.set(p.id, { kind: 'ally', trust: p.trust, tie: p.tie || null, al: al && al.mem.includes(p.id) ? al : null });
    }
    if (!offensive && P.overlord && P.overlord !== enemy.id) out.set(P.overlord, { kind: 'patron', g: G[gradeOf(P)] });
    for (const Q of ST.alive()) if (Q.overlord === id && Q.id !== enemy.id) out.set(Q.id, { kind: 'levy', g: G[gradeOf(Q)] });
    return out;
  }
  function willJoin(C, via, enemy, offensive) {
    if (C.id === E.playerId) { const pol = (C.policy && C.policy.allies) || 'loyal'; return pol === 'loyal' || (pol === 'cautious' && !offensive); }
    let p;
    if (via.kind === 'levy') p = via.g.levy * (0.4 + 0.6 * C.hiLoyal);
    else if (via.kind === 'patron') p = via.g.defend * (0.5 + 0.5 * clamp(str(C) / str(enemy), 0, 1));
    else p = (0.3 + 0.7 * via.trust) * (offensive ? 0.6 : 1) * (0.55 + 0.45 * fear(C, enemy)) * (C.policy && C.policy.allies === 'cautious' && offensive ? 0.3 : 1);
    if (ST.warsOf(C.id).length) p *= 0.35;
    if (str(C) < 0.15 * str(enemy)) p *= 0.5;
    if (C.legit < 0.25) p *= 0.6;
    return rnd() < p;
  }
  function addToWar(w, sd, C, aid) {
    const s = ST.sidesOf(w), L = by(sd === 'a' ? w.a : w.b), En = by(sd === 'a' ? w.b : w.a);
    if (aid) { w.aid = w.aid || { a: 0, b: 0 }; w.aid[sd] += 0.35 * str(C); (w.aidBy = w.aidBy || []).push(C.id); bump('aid');
      ST.chron(C, T('{c} will not fight {e} openly, but sends gold and arms to {l}.', { c: ST.the(C), e: ST.the(En), l: ST.the(L) }), { icon: '💰', quiet: !mine(C, L, En), key: mine(C, L, En) }); return; }
    s[sd].push(C.id); bump('joins');
    ST.chron(C, T('{c} answers the call of {l} and goes to war with {e}.', { c: ST.the(C), l: ST.the(L), e: ST.the(En) }), { icon: '📯', type: 'conflict', quiet: !mine(C, L, En), key: mine(C, L, En), big: C.kind === 'empire' && En.kind === 'empire' });
  }
  function callToArms(w, A, B) {
    const s = ST.sidesOf(w), seen = new Set([A.id, B.id]);
    const plan = [['b', B, A, false], ['a', A, B, true]];
    for (const [sd, Ld, En, off] of plan) {
      for (const [cid, via] of callees(Ld.id, En, off)) {
        const C = by(cid); if (!live(C) || seen.has(cid) || ST.warHas(w, cid)) continue;
        seen.add(cid);
        const oth = sd === 'a' ? s.b : s.a, mineS = s[sd];
        if (via.kind !== 'levy' && (bound(cid, En.id) || C.overlord === En.id)) continue; // torn between both sides: it stays out
        if (mineS.some(x => ST.atWar(cid, x))) continue;
        if (ctl(C) && via.kind !== 'levy' && C.overlord !== Ld.id && !mineS.includes(C.overlord)) continue; // its overlord decides
        if (willJoin(C, via, En, off)) addToWar(w, sd, C, oth.some(x => det(cid, x) >= 0.4) || det(cid, En.id) >= 0.4);
        else refuse(C, Ld, via);
      }
    }
  }
  function refuse(C, L, via) {
    bump('refusals');
    if (via.kind === 'levy') { C.hiLoyal = Math.max(0, C.hiLoyal - 0.1); const Mm = MEM(); if (Mm) Mm.addGrievance(L.id, C.id, 0.1, 'levy'); return; }
    if (via.kind === 'patron') return;
    if (via.tie) via.tie.trust = Math.max(0, via.tie.trust - 0.15);
    if (via.al) via.al.coh = Math.max(0, via.al.coh - 0.08);
    const Mm = MEM(); if (Mm) Mm.addGrievance(L.id, C.id, 0.1, 'refusal');
    ST.chron(C, T('{c} ignores the call to arms of its ally {l}.', { c: ST.the(C), l: ST.the(L) }), { icon: '🙈', quiet: !mine(C, L), key: mine(C, L) });
  }
  // a rebel may find a foreign backer: the overlord's rival, an aggrieved neighbour, a coreligionist, its secret correspondent
  function backer(w, rebel, opp) {
    const Mm = MEM(); let best = null, bv = 0;
    for (const X of ST.alive()) {
      if (X === rebel || X === opp || ST.warHas(w, X.id) || X.overlord === opp.id || bound(X.id, opp.id) || X.kind === 'nomad') continue;
      if (!(near(X, opp) || near(X, rebel)) || str(X) < 0.4 * str(opp)) continue;
      let v = (Mm ? 0.4 * Math.min(1, Mm.rivalry(X.id, opp.id)) + 0.3 * Mm.grievance(X.id, opp.id) : 0) + (rebel.hiIntr === X.id ? 0.5 : 0) + (alOf(X.id) && alOf(X.id).vs === opp.id ? 0.3 : 0) + (sameFaith(X, rebel) && !sameFaith(opp, rebel) ? 0.15 : 0) + (ST.warsOf(X.id).length ? -0.3 : 0);
      if (v > bv) { bv = v; best = X; }
    }
    if (!best || bv < 0.35 || rnd() > Math.min(0.85, bv)) return;
    const sd = ST.sideOf(w, rebel.id);
    w.lib = { rebel: rebel.id, by: best.id };
    if (det(best.id, opp.id) >= 0.4) { addToWar(w, sd, best, true); return; }
    ST.sidesOf(w)[sd].push(best.id); bump('backers');
    ST.chron(best, T('{x} backs the war of liberation of {r} against {o}.', { x: ST.the(best), r: ST.the(rebel), o: ST.the(opp) }), { icon: '🗡', type: 'conflict', key: mine(best, rebel, opp), quiet: !mine(best, rebel, opp) && best.kind !== 'empire' });
  }

  // ---------------- co-belligerents in the field ----------------
  function front(X, Y) { const out = []; for (const c of X.cl) { if (F.own[c] !== X.id) continue; for (let m = 0; m < 8; m++) { const j = W.nb[c * 8 + m]; if (j < 0) break; if (F.own[j] === Y.id) { out.push(c); break; } } } return out; }
  const gauss = () => { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  function warTick(w, dtY) {
    const s = ST.sidesOf(w); if (s.a.length + s.b.length <= 2 && !w.aid) return;
    const A = by(w.a), B = by(w.b); if (!live(A) || !live(B)) return;
    // allies weigh on the leaders' score: fully where they border the enemy, less from afar
    let EA = w.aid ? w.aid.a : 0, EB = w.aid ? w.aid.b : 0;
    for (const sd of ['a', 'b']) for (const id of s[sd]) {
      if (id === w.a || id === w.b) continue; const X = by(id); if (!live(X)) continue;
      const en = sd === 'a' ? s.b : s.a, reach = en.some(y => borders(id, y)) ? 1 : ST.d2deg(X.cap, (sd === 'a' ? B : A).cap) < 20 ? 0.45 : 0.2;
      const v = ST.strength(X) * reach * (X.overlord && s[sd].includes(X.overlord) ? 0.7 : 1); if (sd === 'a') EA += v; else EB += v;
    }
    const SA = ST.strength(A), SB = ST.strength(B);
    if (EA + EB > 0) w.score = clamp(w.score + dtY * 0.05 * (EA - EB) / (SA + SB + EA + EB), -1, 1);
    // fronts between co-belligerents and enemies who share a border (the leaders' own front is the core's)
    w.fr = w.fr || {}; w.ex = w.ex || {};
    for (const x of s.a.slice()) for (const y of s.b.slice()) {
      if ((x === w.a && y === w.b) || !borders(x, y)) continue;
      const X = by(x), Y = by(y); if (!live(X) || !live(Y) || !ST.warHas(w, x) || !ST.warHas(w, y)) continue;
      const k = key(x, y), sx = ST.strength(X), sy = ST.strength(Y) * 1.1;
      let ps = w.fr[k] || 0; ps = clamp(ps + dtY * 0.05 * (sx - sy) / (sx + sy) + 0.12 * gauss() * Math.sqrt(dtY / 10), -1, 1); w.fr[k] = +ps.toFixed(4);
      const win = ps > 0 ? X : Y, los = win === X ? Y : X, lf = front(los, win);
      const n = Math.floor(Math.abs(ps) * lf.length * 0.1 * dtY / 10 + rnd());
      const leader = los.id === w.a || los.id === w.b;
      for (let i = 0; i < n && lf.length; i++) {
        const c = lf.splice(Math.floor(rnd() * lf.length), 1)[0];
        if (c === los.cap && leader) continue; // a leader's capital falls only on the leaders' own front
        ST.claim(win, c); win.cl.push(c);
        if (c === los.cap) { capFall(w, win, los); break; }
      }
      X.army *= 1 - Math.min(0.3, dtY * 0.006); Y.army *= 1 - Math.min(0.3, dtY * 0.006);
    }
    // a co-belligerent that has had enough makes a separate peace
    for (const sd of ['a', 'b']) for (const id of s[sd].slice()) {
      if (id === w.a || id === w.b) continue; const X = by(id); if (!live(X)) continue;
      const myS = sd === 'a' ? w.score : -w.score;
      w.ex[id] = +((w.ex[id] || 0) + dtY * (0.012 + 0.015 * Math.max(0, -myS))).toFixed(4);
      if (X.cells < 3 || w.ex[id] > 1 + 0.5 * rnd()) separatePeace(w, X);
    }
  }
  function leaveWar(w, id) { const s = ST.sidesOf(w); s.a = s.a.filter(x => x !== id); s.b = s.b.filter(x => x !== id); }
  function separatePeace(w, X) {
    const sd = ST.sideOf(w, X.id); if (!sd || X.id === w.a || X.id === w.b) return;
    const en = (sd === 'a' ? ST.sidesOf(w).b : ST.sidesOf(w).a).slice(), Ld = by(sd === 'a' ? w.a : w.b);
    leaveWar(w, X.id); bump('separate');
    for (const y of en) ST.setPact(X.id, y, 'truce', 30);
    const t = Ld && tieOf(X.id, Ld.id); if (t) t.trust = Math.max(0, t.trust - 0.08);
    ST.chron(X, T('{x} makes a separate peace and leaves the war.', { x: ST.the(X) }), { icon: '🕊', quiet: !mine(X, Ld), key: mine(X, Ld) });
  }
  // a co-belligerent loses its capital: annexed if small, else it submits and leaves the war
  function capFall(w, win, los) {
    leaveWar(w, los.id); bump('capFall');
    if (los.cells <= 4 || los.cells < 0.25 * win.cells) {
      for (const c of los.cl) if (F.own[c] === los.id) { ST.claim(win, c); win.cl.push(c); }
      ST.chron(win, T('{w} takes {c} and conquers {l}.', { w: ST.the(win), c: zh(los.capName), l: ST.the(los) }), { icon: '⚔', type: 'conflict', key: mine(win, los) });
      ST.endPolity(los, win, T('conquered by {p}', { p: win.name }));
    } else {
      for (const y of ST.sidesOf(w)[ST.sideOf(w, win.id)] || []) ST.setPact(los.id, y, 'truce', 30);
      win.glory = Math.min(1.5, win.glory + 0.2);
      if (!los.overlord && los.id !== E.playerId) { subjugate(los, win, 'tributary', 'conquest'); ST.chron(win, T('{l} loses {c} and submits to {w} as a tributary.', { l: ST.the(los), c: zh(los.capName), w: ST.the(win) }), { icon: '🤝', type: 'conflict', key: mine(win, los) }); }
      else ST.chron(win, T('{l} loses {c} to {w} and sues for peace.', { l: ST.the(los), c: zh(los.capName), w: ST.the(win) }), { icon: '🕊', type: 'conflict', key: mine(win, los) });
    }
  }

  // ---------------- events ----------------
  const on = {
    warStart({ w, A, B, why }) {
      const t = tieOf(A.id, B.id);
      if (t) { breakTie(t, 'betrayed'); const Mm = MEM(); if (Mm) Mm.addGrievance(B.id, A.id, 0.3, 'betrayal'); ST.chron(A, T('{a} turns on its own ally {b}.', { a: ST.the(A), b: ST.the(B) }), { icon: '🗡', quiet: !mine(A, B), key: mine(A, B) }); }
      const al = alOf(A.id); if (al && al.mem.includes(B.id)) leaveAl(al, A, 'expelled');
      for (const tr of trs) if (!tr.ended && !tr.broken && tr.mem.includes(A.id) && tr.mem.includes(B.id)) { tr.broken = S.t; bump('treatyBroken'); }
      if (!cache) rebuild();
      w.hg = { a: +hegOf(A).toFixed(3), b: +hegOf(B).toFixed(3) };
      const px = cache.proxy.get(key(A.id, B.id));
      if (px) { const a = cache.camp.get(A.id) || (by(px.A) && near(A, by(px.A)) ? px.A : px.B), b = a === px.A ? px.B : px.A; w.proxy = { a, b }; bump('proxy');
        ST.chron(A, T('A proxy war: {a} fights {b}, with {x} behind the one and {y} behind the other.', { a: ST.the(A), b: ST.the(B), x: ST.the(by(a)), y: ST.the(by(b)) }), { icon: '♟', type: 'conflict', world: true, key: mine(A, B, by(a), by(b)) }); }
      callToArms(w, A, B);
      if (why === 'revolt' || why === 'independence') {
        const rebel = libPend.has(A.id) ? A : libPend.has(B.id) ? B : why === 'independence' ? B : null;
        if (rebel) backer(w, rebel, rebel === A ? B : A);
      }
    },
    warEnd({ w, how, winner, loser }) {
      const s = ST.sidesOf(w), ws = winner ? ST.sideOf(w, winner.id) : null;
      for (const sd of ['a', 'b']) {
        const L = s[sd].filter(id => live(by(id)));
        for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const t = tieOf(L[i], L[j]); if (t) { t.fought++; if (ws === sd) t.won++; t.trust = clamp(t.trust + (ws === sd ? 0.15 : 0.05), 0, 1); } }
        const seenAl = new Set(); for (const id of L) { const al = alOf(id); if (al && !seenAl.has(al) && L.filter(x => al.mem.includes(x)).length >= 2) { seenAl.add(al); al.wars++; if (ws === sd) al.won++; } }
        for (const id of L) { if (id === w.a || id === w.b) continue; const X = by(id); if (ws === sd) X.glory = Math.min(1.5, X.glory + 0.15); else if (ws) X.legit = Math.max(0.01, X.legit - 0.03); }
      }
      if (s.a.length + s.b.length > 2) for (const x of s.a) for (const y of s.b) if (key(x, y) !== key(w.a, w.b) && live(by(x)) && live(by(y))) ST.setPact(x, y, 'truce', 30);
      // a coalition broke a hegemon
      if (winner && loser && ws) {
        const hl = (w.hg && w.hg[ws === 'a' ? 'b' : 'a']) || 0, wsL = s[ws].filter(id => live(by(id)));
        if (hl >= 0.35 && wsL.length >= 2) {
          bump('hegemonBroken');
          for (const id of wsL) by(id).alRg.broke = { t: S.t, h: loser.id, hn: loser.name };
          ST.chron(winner, T('A coalition breaks the hegemony of {h}: {list} stood together and prevailed.', { h: ST.the(loser), list: wsL.map(id => ST.the(by(id))).join(', ') }), { icon: '⚖', big: true, world: true, key: wsL.includes(E.playerId) });
        }
      }
      // a war of liberation that succeeded binds the rebel to its backer
      if (w.lib && winner && winner.id === w.lib.rebel) { const R = by(w.lib.rebel), X = by(w.lib.by); if (live(R) && live(X)) { R.alRg.freed = { t: S.t, by: X.id }; if (!tieOf(R.id, X.id)) makeTie(R, X, 'def', 0.7, true); bump('liberated'); } }
    },
    vassal({ P, O, how }) {
      if (!G[P.hiGrade] || how !== 'league') { P.hiGrade = how === 'league' ? 'client' : how === 'conquest' && P.cells * 4 < O.cells ? 'client' : 'tributary'; P.hiLoyal = how === 'paid' ? 0.45 : 0.3; P.hiSince = S.t; }
      const al = alOf(P.id); if (al && G[P.hiGrade].ctl && !al.mem.includes(O.id)) leaveAl(al, P, 'subjugated', true);
      for (const t of tiesOf(P.id).slice()) if (ST.atWar(other(t, P.id), O.id)) breakTie(t, 'subjugated');
    },
    vassalEnd({ P, O, how }) { P.hiGrade = null; P.hiIntr = null; P.hiSince = null; if (how === 'war' || how === 'revolt') libPend.set(P.id, O.id); },
    died({ P }) {
      for (const t of tiesOf(P.id).slice()) breakTie(t);
      for (const al of als) if (!al.ended && al.mem.includes(P.id)) leaveAl(al, P, 'fell', true);
      for (const tr of trs) if (!tr.ended) tr.mem = tr.mem.filter(id => id !== P.id);
      libPend.delete(P.id); dirty();
    },
    secession({ P, Q, fault }) {
      if (fault === 'cantons' && P.alFed) { const set = new Set(Q.cl); P.alFed.mem = P.alFed.mem.filter(m => !m.cells.some(c => set.has(c))); if (!P.alFed.mem.length) { if (P.alFed.styled && P.customName === P.alFed.styled) { P.customName = null; P.name = ST.nameOf(P); } P.alFed = null; } }
    },
  };

  // ---------------- terms in the core's pressures ----------------
  function warParts(P, Q, parts) {
    if (!cache) return;
    const sQ = str(Q);
    // the target's allies and patron deter (those not also bound to the attacker)
    let dq = 0;
    for (const p of partnersM(Q.id)) { if (p.id === P.id || bound(P.id, p.id)) continue; const X = by(p.id); if (!live(X)) continue; dq += str(X) * p.trust * (near(X, P) ? 1 : 0.4); }
    if (Q.overlord && Q.overlord !== P.id) { const O = by(Q.overlord); if (live(O) && !bound(P.id, O.id)) dq += str(O) * G[gradeOf(Q)].defend * 0.7; }
    if (dq > 0) parts.allies = Math.pow(sQ / (sQ + dq), 0.7);
    // an ally at war with them is a cause; a coalition presses on the power it stands against
    const pp = partnersM(P.id), ws = pp.length ? warSet() : null; for (const p of pp) if (ws.has(key(p.id, Q.id))) { parts.allyWar = 1.4 + 0.6 * p.trust; break; }
    const al = alOf(P.id); if (al && al.vs === Q.id && al.kind === 'coalition') parts.coalition = 1.3;
    // a subject weighs revolt by its loyalty, and by the backer it has found
    if (P.overlord === Q.id) { parts.loyalty = 0.4 + 1.6 * (1 - P.hiLoyal); if (P.hiIntr && live(by(P.hiIntr))) parts.backer = 1.4; }
    if (Q.alFed) parts.federal = 0.8; // every canton turns out against an invader
    if (cache.det.size || cache.proxy.size) { const k = key(P.id, Q.id), d = cache.det.get(k) || 0, px = cache.proxy.get(k); if (d > 0.02) parts.deterrence = 1 - d; if (px) parts.proxy = px.f; }
    // overseas: rival colonial powers in one region, unless a treaty has drawn the line (and is kept)
    const oP = cache.ov.get(P.id), oQ = cache.ov.get(Q.id);
    if (oP && oQ) {
      const tr = treatyOf(P.id, Q.id); let shared = false, viol = false;
      for (const [r] of oP) if (oQ.has(r)) { shared = true; if (tr && tr.alloc[r] === P.id && (oQ.get(r) || 0) > 0) viol = true; }
      if (shared) { if (viol) parts.partition = 1.5; else if (tr) parts.treatyLine = 0.75; else parts.colonial = 1.35; }
    }
  }
  const treatyRate = (v, A, B) => bound(A.id, B.id) ? v * 2 : v;
  const tribShare = (v, P) => P.overlord && G[P.hiGrade] ? G[P.hiGrade].share : v;
  function absorb(v, P, O) {
    const g = G[gradeOf(P)]; if (!g) return v;
    const yrs = P.hiSince != null ? P.hiSince - S.t : 150;
    return g.absorb * (0.4 + 1.2 * P.hiLoyal) * Math.min(1, yrs / 150) * (1 - 0.5 * ST.cultDist(P.deme, O.deme)) * (P.id === E.playerId ? 0.5 : 1);
  }
  function strength(s, P) { // a league's war chest hires men for members at war
    const al = aIdx ? aIdx.get(P.id) : alOf(P.id); if (!al || !al.league || !(al.league.tre > 0)) return s;
    if (!E.wars.some(w => ST.warHas(w, P.id))) return s;
    let rev = 0; for (const id of al.mem) { const X = by(id); if (live(X)) rev += X.revenue || 0; }
    return s * (1 + 0.15 * clamp(al.league.tre / Math.max(1, rev), 0, 1));
  }
  function cohesion(P, C) { if (P.alFed) C.federal = 0.08; }
  function legit(P, L) { if (P.alFed) L.federal = -0.02; if (P.overlord && P.hiGrade === 'puppet') L.puppet = -0.06; }
  function tension(P, Tn) { if (!P.alFed) return; Tn.ethnic *= 0.6; Tn.religious *= 0.6; const v = fedTension(P); if (v > 0) Tn.cantons = v; }
  function faultCells(P, fault, cells) {
    if (fault !== 'cantons' || !P.alFed) return undefined;
    const set = new Set(cells); let best = null, bn = 0;
    for (const m of P.alFed.mem) { const n = m.cells.filter(c => set.has(c)).length; if (n > bn) { bn = n; best = m; } }
    return best ? best.cells.filter(c => set.has(c)) : undefined;
  }
  const faultText = (P, Q, fault) => fault === 'cantons' ? T('The oath of union frays: the canton of {c} leaves {p} as {q}.', { c: zh(Q.capName), p: ST.the(P), q: ST.the(Q) }) : undefined;
  function aiPolicy(P, pol) { const D = S.deme(P.deme), agg = D && D.traits ? D.traits.aggression : 0.4; pol.allies = agg > 0.55 || rnd() < 0.7 ? 'loyal' : 'cautious'; }

  // ---------------- the tick ----------------
  function tick(dtY) { if (!cache) rebuild(); leagueFlows(dtY); libPend.clear(); }
  function slow(dtY) {
    hegemony(); rebuildCore(); rebuildOv();
    tendTies(dtY); if ((cnt.slowN = (cnt.slowN || 0) + 1) % 2 === 0) formTies(2 * dtY); cement(dtY); // new ties are sought every other slow tick (pairwise over all states) tendAlliances(dtY); hierarchy(dtY); federations(dtY); partitions(dtY); violations(); blocsStep();
    rebuildBlocs(); // blocs changed: deterrence and proxies follow // blocs changed: deterrence and proxies follow // blocs and alliances changed: deterrence and proxies follow
  }

  // ---------------- the player's paid acts ----------------
  function dipPlans(P, Q, add, ctx) {
    if (!cache) rebuild();
    if (ctx.war) return;
    const t = tieOf(P.id, Q.id), alP = alOf(P.id), alQ = alOf(Q.id), same = !!alP && alP === alQ, Mm = MEM();
    const ct = common(P.id, Q.id).v, fa = sameFaith(P, Q), g = Mm ? Mm.grievance(Q.id, P.id) : 0, sP = str(P), sQ = str(Q);
    // subjects: integrate, tighten, loosen
    if (Q.overlord === P.id) {
      const gr = gradeOf(Q), yrs = Q.hiSince != null ? Q.hiSince - S.t : 150, cd = ST.cultDist(P.deme, Q.deme);
      add('alliances.integrate', 22 * ctx.sz * Math.pow(1.7 - Q.hiLoyal, 2) * (1 + cd) * (1 + Math.max(0, 150 - yrs) / 150) * Math.sqrt(Math.max(1, Q.cells) / 5),
        gr === 'tributary' || gr === 'protectorate' ? T('a {g} keeps its own crown: make it a client first', { g: T(gr) }) : Q.hiLoyal < 0.3 ? T('they are too disloyal: integration would mean a revolt') : ctx.cool);
      const i = GRADES.indexOf(gr);
      if (i < 3) add('alliances.tighten', 9 * ctx.sz * (1.6 - Q.hiLoyal) * Math.pow(clamp(3 * sQ / sP, 0.4, 3), 0.6), ctx.cool, { to: GRADES[i === 0 ? 2 : i + 1] });
      if (i > 0) add('alliances.loosen', 3 * ctx.sz, ctx.cool, { to: GRADES[i === 3 ? 2 : 0] });
    }
    // calling a partner into a war it has not joined
    const myWars = ST.warsOf(P.id).filter(w => !ST.warHas(w, Q.id));
    if ((t || same) && myWars.length) {
      const w = myWars[0], En = by(ST.sideOf(w, P.id) === 'a' ? w.b : w.a), tr = t ? t.trust : alP.coh;
      add('alliances.call', 7 * ctx.sz * (1.8 - tr) * (1.3 - 0.8 * fear(Q, En)) * (ST.warsOf(Q.id).length ? 2 : 1), bound(Q.id, En.id) ? T('they are bound to the enemy too') : ctl(Q) && Q.overlord !== P.id ? T('their overlord decides their wars') : det(Q.id, En.id) >= 0.4 ? T('they dare not fight the enemy openly') : ctx.cool, { ws: w.start, wa: w.a, wb: w.b });
    }
    if (t) {
      if (!same) add('alliances.cement', 10 * ctx.sz * (1.6 - t.trust) * (t.fought ? 0.7 : 1.3), alQ && alP ? T('they belong to another alliance') : alQ && alQ.mem.length >= AL_MAX ? T('the alliance is full') : ctx.cool);
      if (t.k === 'def') add('alliances.offensive', 8 * ctx.sz * (1.5 - ct) * (1 + g), ctx.cool);
      add('alliances.leave', 3 * ctx.sz * (1 + 0.3 * t.fought), ctx.cool);
    } else if (!same) {
      const nb = borders(P.id, Q.id), far = !nb && ST.d2deg(P.cap, Q.cap) > 2 * NEAR;
      const why = ctl(Q) && Q.overlord !== P.id ? T('their overlord decides their friends') : ctl(P) ? T('your overlord decides your friends') : tiesOf(Q.id).length >= TIE_MAX ? T('they are already bound to {n} allies', { n: tiesOf(Q.id).length }) : far ? T('too far away to come to each other\'s aid') : Q.overlord === P.id || P.overlord === Q.id ? T('overlord and subject are not allies') : null;
      add('alliances.propose', 9 * ctx.sz * (1.7 - 1.2 * ct) * (fa ? 0.8 : 1.25) * (1 + 1.5 * g) * Math.pow(clamp(sQ / sP, 0.5, 3), 0.4), why || ctx.cool);
      if (alQ && !alP) { const th = alQ.vs ? fear(P, by(alQ.vs)) : 0; add('alliances.join', 11 * ctx.sz * (1.7 - 1.2 * th) * (fa ? 0.85 : 1.2) * (1 + g), why || (alQ.mem.length >= AL_MAX ? T('the alliance is full') : null) || ctx.cool, { al: alQ.id }); }
    }
    // partition: two powers with holdings in the same overseas region
    const oP = cache.ov.get(P.id), oQ = cache.ov.get(Q.id);
    if (oP && oQ && !treatyOf(P.id, Q.id)) { let n = 0; for (const [r, k] of oP) if (k >= 3 && (oQ.get(r) || 0) >= 3) n++; if (n) add('alliances.partition', 12 * ctx.sz * (1 + 2 * g) * (ST.atWar(P.id, Q.id) ? 3 : 1) / Math.sqrt(n), ctx.cool); }
  }
  function dipAct(P, Q, act, pln) {
    const t = tieOf(P.id, Q.id), v = { p: ST.the(P), q: ST.the(Q) };
    if (act === 'alliances.propose') { makeTie(P, Q, 'def', 0.55, true); ST.chron(P, T('Envoys of {p} and {q} swear a defensive alliance.', v), { icon: '🤝', key: true }); }
    else if (act === 'alliances.join') { const al = als.find(a => a.id === pln.al && !a.ended); if (al) joinAl(al, P); }
    else if (act === 'alliances.cement') { if (!t) return; const aQ = alOf(Q.id), aP = alOf(P.id); if (aQ) joinAl(aQ, P); else if (aP) joinAl(aP, Q); else { const ct = common(P.id, Q.id), X = ct.x ? by(ct.x) : null; createAlliance(P, Q, X && hegOf(X) >= 0.38 ? 'coalition' : X && sameFaith(P, Q) && !sameFaith(P, X) ? 'holy' : 'alliance', X && ct.v > 0.25 ? X.id : null); } }
    else if (act === 'alliances.offensive') { if (t) { t.k = 'off'; ST.chron(P, T('{p} and {q} make their alliance one of arms: they will attack together.', v), { icon: '⚔', key: true }); } }
    else if (act === 'alliances.leave') { if (t) { breakTie(t, 'left'); P.legit = Math.max(0.01, P.legit - 0.02); const Mm = MEM(); if (Mm) Mm.addGrievance(Q.id, P.id, 0.1, 'desertion'); ST.chron(P, T('{p} renounces its alliance with {q}.', v), { icon: '📜', key: true }); } }
    else if (act === 'alliances.call') { const w = E.wars.find(x => x.start === pln.ws && x.a === pln.wa && x.b === pln.wb); if (w && !ST.warHas(w, Q.id)) addToWar(w, ST.sideOf(w, P.id), Q, false); }
    else if (act === 'alliances.integrate') { if (Q.overlord === P.id) integrate(Q, P); }
    else if (act === 'alliances.tighten' || act === 'alliances.loosen') { if (Q.overlord === P.id && pln.to) { regrade(Q, P, pln.to); Q.hiLoyal = clamp(Q.hiLoyal + (act === 'alliances.tighten' ? -0.12 : 0.1), 0, 1); } }
    else if (act === 'alliances.partition') { if (!cache) rebuild(); const r = [...(cache.ov.get(P.id) || new Map()).keys()].find(x => ((cache.ov.get(Q.id) || new Map()).get(x) || 0) >= 1); if (r != null) makeTreaty([P, Q].sort((a, b) => str(b) - str(a)), r); }
    dirty();
  }
  // state-level acts: found a league, propose a federation, leave the alliance
  function plans(P) {
    const out = [], al = alOf(P.id); if (!al) return out;
    if (!cache) rebuild();
    const tot = al.mem.reduce((s, id) => s + str(by(id)), 0), share = str(P) / Math.max(1, tot);
    if (al.lead === P.id && !al.league) out.push({ act: 'league', cost: ST.price(P, 18) * (1.6 - al.coh) * (share > 0.7 ? 1.5 : 1), reason: al.mem.length < 3 ? T('a league needs at least three members') : null });
    const f = fedFit(al);
    if (f) {
      const big = f.M.reduce((m, X) => Math.max(m, X.cells), 0), sum = f.M.reduce((s, X) => s + X.cells, 0);
      out.push({ act: 'federate', cost: ST.price(P, 30) * (1.8 - Math.min(1, f.thr / 0.6)) * (f.one >= 0.75 ? 1 : 2) * Math.sqrt(Math.max(1, sum - P.cells) / Math.max(1, P.cells)) * (P.cells < big ? 1.5 : 1),
        reason: !f.joined ? T('the members do not all border one another') : al.t - S.t < 40 ? T('the alliance is too young for an oath of union') : null });
    }
    out.push({ act: 'leaveAl', cost: ST.price(P, 4) * (1 + 0.5 * al.coh), reason: null });
    return out;
  }
  function act(P, a) {
    const al = alOf(P.id); if (!al) return;
    if (a === 'league') foundLeague(al, true);
    else if (a === 'federate') federate(al, P);
    else if (a === 'leaveAl') { leaveAl(al, P, 'left'); for (const id of al.mem) { const t = tieOf(P.id, id); if (t) t.trust *= 0.6; } }
  }

  // ---------------- recognition ----------------
  const R = ST.recog;
  if (R) {
    R.destiny({ id: 'coalition', n: 'a coalition-breaker', ic: '⚖', desc: 'stood with others against a hegemon, and broke it', score: P => P.alRg.broke && P.alRg.broke.t - S.t < 300 ? 1 : 0 });
    R.destiny({ id: 'leagueHeg', n: 'master of a league', ic: '🏛', desc: 'its allies\' common treasury sits in its capital, and their dues are tribute', score: P => { const al = alOf(P.id); return al && al.lead === P.id && al.league ? Math.min(al.league.drift / 0.5, al.mem.length / 3) : 0; } });
    R.destiny({ id: 'bloc', n: 'leader of a bloc', ic: '🌐', desc: 'a great power at the head of a camp of allies and clients', score: P => { const b = blocs.find(x => x.lead === P.id); return b ? Math.min(b.camp.length / 4, b.share / 0.15) : 0; } });
    R.destiny({ id: 'federation', n: 'a federation forged', ic: '🤝', desc: 'small states swore an oath of union and stand as one', score: P => P.alFed && P.alFed.mem.length ? 1 : 0 });
    R.destiny({ id: 'grand', n: 'head of a grand alliance', ic: '🛡', desc: 'leads an alliance of four states or more', score: P => { const al = alOf(P.id); return al && al.lead === P.id ? al.mem.length / 4 : 0; } });
    R.destiny({ id: 'patron', n: 'patron of clients', ic: '⛓', desc: 'kings pay it tribute and march in its wars', score: P => { let n = 0; for (const Q of ST.alive()) if (Q.overlord === P.id) n += Q.hiGrade === 'tributary' ? 0.5 : 1; return n / 3; } });
    R.destiny({ id: 'liberated', n: 'freed by the sword', ic: '🗡', desc: 'won its freedom from an overlord with a foreign backer', score: P => P.alRg.freed && P.alRg.freed.t - S.t < 400 ? 1 : 0 });
    R.era({ id: 'bipolar', n: 'A two-bloc world', ic: '🌐', scope: 'world', hold: 0.75, minYrs: 60, score: () => bip ? bip.score : 0,
      startText: () => T('A two-bloc world: {a} and {b} divide the world into camps.', { a: bip && by(bip.a) ? ST.the(by(bip.a)) : '?', b: bip && by(bip.b) ? ST.the(by(bip.b)) : '?' }),
      endText: (c, r) => T('The two-bloc world ends after {y} years.', { y: Math.round(r.from - r.to) }) });
    R.era({ id: 'balance', n: 'A balance of power', ic: '⚖', scope: 'sphere', hold: 0.6, minYrs: 60,
      score: c => { const h = heg[c.id]; if (!h || !h.hx) return 0; return als.some(al => !al.ended && al.vs === h.pid && al.mem.length >= 2 && al.mem.every(id => cache && cache.sph.get(id) === c.id)) ? h.idx / 0.38 : 0; },
      startText: c => T('A balance of power in {s}: as {h} grows strong, its neighbours band together against it.', { s: c.name, h: heg[c.id] && by(heg[c.id].pid) ? ST.the(by(heg[c.id].pid)) : '?' }),
      endText: (c, r) => T('The balance of power in {s} gives way after {y} years.', { s: r.name, y: Math.round(r.from - r.to) }) });
    R.record({ id: 'alliance', n: 'Largest alliance', value: P => { const al = alOf(P.id); return al && al.lead === P.id ? al.mem.length : 0; }, fmt: v => T('{n} members', { n: v }), min: 5, text: 'World record: {p} leads the largest alliance yet ({v}).' });
  }

  // ---------------- UI ----------------
  const GLBL = { tributary: 'tributary', protectorate: 'protectorate', client: 'client', puppet: 'puppet' };
  const GTIP = {
    tributary: 'Pays a little tribute and keeps its own foreign policy. Rarely sends troops. Hardly ever integrated.',
    protectorate: 'Its overlord defends it and decides its friends; it pays little.',
    client: 'Pays tribute, sends levies to the overlord\'s wars, follows its foreign policy. Integrated over time when loyal.',
    puppet: 'Its overlord rules through it: heavy tribute, levies always, soon a province.',
  };
  function relTags(P, Q) {
    const K = ST.uiKit, out = [], t = tieOf(P.id, Q.id), alP = alOf(P.id);
    if (t) out.push(`<span class="tag trade" data-tip="${K.esc(T('Trust {x}; fought together {n} times. Allies are called to each other\'s wars; trust falls when a call goes unanswered and fades when no danger binds them.', { x: K.pct(t.trust), n: t.fought }))}">${T(t.k === 'off' ? 'ally in arms' : 'ally')}</span>`);
    if (alP && alP.mem.includes(Q.id)) out.push(`<span class="tag trade">${K.esc(alName(alP))}</span>`);
    else { const aQ = alOf(Q.id); if (aQ) out.push(`<span class="tag" data-tip="${K.esc(T('Member of an alliance led by {l}.', { l: by(aQ.lead) ? by(aQ.lead).name : '?' }))}">${K.esc(alName(aQ))}</span>`); }
    if (Q.overlord === P.id && G[Q.hiGrade]) out.push(`<span class="tag" data-tip="${K.esc(T(GTIP[Q.hiGrade]))}">${DETm(T('your {g}', { g: T(GLBL[Q.hiGrade]) }), T('loyal {x}', { x: K.pct(Q.hiLoyal) }), !!Q.hiIntr && '🕯')}</span>`);
    if (P.overlord === Q.id && G[P.hiGrade]) out.push(`<span class="tag" data-tip="${K.esc(T(GTIP[P.hiGrade]))}">${T('you are its {g}', { g: T(GLBL[P.hiGrade]) })}</span>`);
    if (treatyOf(P.id, Q.id)) out.push(`<span class="tag trade">${T('partition treaty')}</span>`);
    if (det(P.id, Q.id) >= 0.3) out.push(`<span class="tag" data-tip="${K.esc(T('Neither dares fight the other openly: their rivalry turns into proxy wars.'))}">${T('deterrence')}</span>`);
    return out.join(' ');
  }
  function alLine(al, P) {
    const K = ST.uiKit, esc = K.esc, L = by(al.lead), V = al.vs ? by(al.vs) : null;
    const mem = al.mem.map(by).filter(live).map(Q => `<span data-pid="${Q.id}">${K.flagOf(Q, 14)} ${esc(Q.name)}</span>`).join(', ');
    let h = `<div class="small">${ST.uiKit.flagSVG ? ST.uiKit.flagSVG(al.flag, 22) : ''} ${DETm(`<b>${esc(alName(al))}</b>${al.bloc ? ' 🌐' : ''}${al.league ? ' 🏛' : ''}`, T('since {t}', { t: K.when(al.t) }), T('led by {l}', { l: L ? esc(L.name) : '?' }), V && live(V) && T('against {v}', { v: esc(V.name) }), T('{n} wars, {w} won', { n: al.wars, w: al.won }))}`;
    h += `<br><span class="m">${mem}</span>`;
    const lg = al.league;
    h += `<br>${SEQm(T('cohesion') + ' ' + K.bar(al.coh, 'trade'), lg && T('treasury {x}', { x: ST.fmtN ? ST.fmtN(lg.tre) : Math.round(lg.tre) }), lg && T('the leader\'s hold') + ' ' + K.bar(lg.drift, 'war'), !!(lg && lg.emp) && T('an empire in all but name'))}`;
    return h + '</div>';
  }
  function forSection(P, own) {
    const K = ST.uiKit, esc = K.esc; let h = '';
    const al = alOf(P.id), ts = tiesOf(P.id), subs = ST.alive().filter(Q => Q.overlord === P.id);
    if (!al && !ts.length && !subs.length && !P.overlord && !own) return '';
    h += `<div class="lbl" data-tip="${esc(T('Alliances arise from shared danger, faith, kin and trade, and fade when the danger passes. Allies are called to each other\'s wars. A tie that has fought together, or lasted, becomes a named alliance. Subjects pay tribute by grade, send levies, and may be integrated when loyal.'))}">${T('Alliances & subjects ⓘ')}</div>`;
    if (al) {
      h += alLine(al, P);
      if (own) for (const p of ST.ext.plans(P).filter(x => x.mod === 'alliances')) {
        const LB = { league: ['🏛 Found a league', 'A common treasury at the alliance\'s seat: each member pays a share, and the chest hires men in war. Cheap when the alliance is close-knit. A leader that dominates the league will slowly treat it as its own.'],
          federate: ['🤝 Propose a federation', 'An oath of union: the members become one federal state led by you. Each keeps its laws; diversity costs less and invaders face every canton. Cheap under a strong common threat, among states of one faith or people.'],
          leaveAl: ['🚪 Leave the alliance', 'Your allies will trust you less.'] }[p.act] || [p.act, ''];
        h += K.tpButton(`data-xact="alliances:${p.act}"`, T(LB[0]), p.cost, p.key, p.reason, T(LB[1]));
      }
    }
    for (const t of ts) { const Q = by(other(t, P.id)); if (!live(Q) || (al && al.mem.includes(Q.id))) continue; h += `<div class="small" data-pid="${Q.id}">🤝 ${K.flagOf(Q, 14)} ${DETm(esc(Q.name), T(t.k === 'off' ? 'ally in arms' : 'ally'), T('trust {x}', { x: K.pct(t.trust) }), t.fought > 0 && T('fought together {n}×', { n: t.fought }))}</div>`; }
    for (const Q of subs) h += `<div class="small" data-pid="${Q.id}" data-tip="${esc(T(GTIP[Q.hiGrade] || GTIP.client))}">⛓ ${K.flagOf(Q, 14)} ${DETm(esc(Q.name), T(GLBL[Q.hiGrade] || 'client'), T('loyal') + ' ' + K.bar(Q.hiLoyal, Q.hiLoyal < 0.3 ? 'war' : 'trade'), !!(Q.hiIntr && by(Q.hiIntr)) && T('intrigues with {r}', { r: esc(by(Q.hiIntr).name) }))}</div>`;
    if (P.overlord && by(P.overlord)) h += `<div class="small">⛓ ${T('You are the {g} of {o}.', { g: T(GLBL[P.hiGrade] || 'client'), o: esc(by(P.overlord).name) })}</div>`;
    for (const w of ST.warsOf(P.id)) { if (w.a === P.id || w.b === P.id) continue; const sd = ST.sideOf(w, P.id), L = by(sd === 'a' ? w.a : w.b), En = by(sd === 'a' ? w.b : w.a); if (L && En) h += `<div class="small">📯 ${T('At war beside {l} against {e}', { l: esc(L.name), e: esc(En.name) })}</div>`; }
    return h;
  }
  function polSection(P, own) {
    const K = ST.uiKit, cur = (P.policy && P.policy.allies) || 'loyal';
    const L = [['loyal', 'Loyal', 'Answer every call of your allies, and swear new alliances when danger is shared.'], ['cautious', 'Cautious', 'Defend your allies when they are attacked; stay out of their own wars.'], ['aloof', 'Aloof', 'Answer no call and swear no new alliance. Allies stop trusting you.']];
    return `<div class="lbl" data-tip="${K.esc(T('How your state answers its allies. Calls to arms come when an ally is at war; refusing one costs trust.'))}">${T('Allies ⓘ')}</div><div class="seg small">${L.map(([k, n, tip]) => `<button data-xui="alliances" data-allies="${k}" class="${cur === k ? 'on' : ''}" ${own ? '' : 'disabled'} data-tip="${K.esc(T(tip))}">${T(n)}</button>`).join('')}</div>`;
  }
  function worldSection() {
    const K = ST.uiKit, esc = K.esc; let h = '';
    const act = als.filter(al => !al.ended);
    h += `<div class="lbl" data-tip="${esc(T('Named alliances: ties that fought together or lasted. 🏛 a league with a common treasury; 🌐 a bloc around a great power.'))}">${T('Alliances & blocs ⓘ')}</div>`;
    if (!act.length) h += `<div class="small m">${T('No named alliance stands today.')}</div>`;
    for (const al of act.sort((a, b) => b.mem.length - a.mem.length)) h += alLine(al);
    for (const b of blocs) { const L = by(b.lead); if (L) h += `<div class="small">🌐 ${K.flagOf(L, 14)} ${DETm(`<b>${esc(L.name)}</b>`, T('a bloc of {k} allies and clients', { k: b.camp.length }), T('{x} of the world\'s strength', { x: K.pct(b.share) }))}</div>`; }
    const past = als.filter(al => al.ended).slice(-5).reverse();
    for (const al of past) h += `<div class="small m">${DETm(esc(alName(al)), K.when(al.t) + ' – ' + K.when(al.ended), al.why === 'federation' && T('became a federation'))}</div>`;
    h += `<div class="lbl" data-tip="${esc(T('The strongest power\'s share of all the strength in its sphere. Above a third, its neighbours start to fear it and band together.'))}">${T('Hegemons ⓘ')}</div>`;
    const hs = Object.entries(heg).filter(([k, x]) => x.idx >= 0.3 && by(x.pid)).sort((a, b) => b[1].idx - a[1].idx).slice(0, 6);
    if (!hs.length) h += `<div class="small m">${T('No power dominates its sphere.')}</div>`;
    for (const [k, x] of hs) { const H = by(x.pid); h += `<div class="small">${K.flagOf(H, 14)} ${DETm(`<b>${esc(H.name)}</b>`, `${k === 'w' ? T('the world') : esc(ST.recog ? ST.recog.sphereName(+k) : k)} ${K.bar(x.idx, 'war')} ${K.pct(x.idx)}${x.rise > 0.02 ? ' ▲' : x.rise < -0.02 ? ' ▼' : ''}`)}</div>`; }
    const tl = trs.filter(tr => !tr.ended);
    if (tl.length) { h += `<div class="lbl">${T('Partition treaties')}</div>`; for (const tr of tl) h += `<div class="small">🗺 ${DETm(T('Treaty of {x}', { x: esc(zh(tr.site)) }), K.when(tr.t), !!tr.broken && T('broken'))}<br><span class="m">${Object.entries(tr.alloc).map(([r, p]) => `${esc(T(W.REGIONS[r] || '?'))} → ${by(p) ? esc(by(p).name) : '?'}`).join(', ')}</span></div>`; }
    return h;
  }
  // map: alliance members in the alliance's colour, subjects of members fainter, spheres a treaty gave a power faintly;
  // lines from each alliance's leader to its members, dashed for ties not yet cemented
  function paint(data) {
    const col = new Map();
    for (const al of als) if (!al.ended) for (const id of al.mem) col.set(id, [al.color, 190]);
    for (const P of ST.alive()) if (P.overlord && !col.has(P.id)) { const O = by(P.overlord), c = col.get(P.overlord); col.set(P.id, [c ? c[0] : O ? O.color : [150, 150, 150], P.hiGrade === 'tributary' ? 70 : 115]); }
    for (const c of W.landIdx) {
      const o = F.own[c], j = c * 4;
      if (o) { const x = col.get(o); if (!x) continue; data[j] = x[0][0]; data[j + 1] = x[0][1]; data[j + 2] = x[0][2]; data[j + 3] = x[1]; }
      else { const h = sphereHolder(W.region[c]); if (h == null || F.pop[c] <= 0) continue; const H = by(h); if (!live(H)) continue; data[j] = H.color[0]; data[j + 1] = H.color[1]; data[j + 2] = H.color[2]; data[j + 3] = 45; }
    }
  }
  function pixels(out, OW, OS) {
    const K = ST.uiKit;
    for (const al of als) { if (al.ended) continue; const L = by(al.lead); if (!live(L)) continue; for (const id of al.mem) { const Q = by(id); if (live(Q) && Q !== L) K.line(out, OW, OS, L.cap, Q.cap, al.color, 200, null, al.bloc); } }
    for (const k in ties) { const t = ties[k], A = by(t.a), B = by(t.b); if (!live(A) || !live(B) || (alOf(t.a) && alOf(t.a) === alOf(t.b))) continue; K.line(out, OW, OS, A.cap, B.cap, [120, 200, 140], 150, [5, 4]); }
  }
  function tip(c) {
    const o = F.own[c];
    if (!o) { const h = sphereHolder(W.region[c]); return h != null && by(h) ? T('Sphere of {p} by treaty', { p: ST.uiKit.esc(by(h).name) }) : ''; }
    const al = alOf(o), P = by(o), out = [];
    if (al) out.push(T('Member of the {n}', { n: ST.uiKit.esc(alName(al)) }));
    if (P && P.overlord && by(P.overlord)) out.push(T('{g} of {o}', { g: T(GLBL[P.hiGrade] || 'client'), o: ST.uiKit.esc(by(P.overlord).name) }));
    return SEQm(out);
  }

  // ---------------- registration ----------------
  const mod = {
    // the core asks who a state's allies are (medicine shared within a bloc: NATO, the Soviet bloc)
    allyIds(P) { const al = alOf(P.id); return al ? al.mem.filter(m => m !== P.id) : undefined; },
    order: 20,
    polFields: { hiGrade: null, hiLoyal: 0.5, hiSince: null, hiIntr: null, alFed: null, alRg: () => ({}) },
    reset() { ties = {}; als = []; nextA = 1; heg = {}; blocs = []; bip = null; trs = []; nextT = 1; cnt = {}; cache = null; dirty(); libPend.clear(); },
    serialize: () => ({ ties, als, nextA, heg, blocs, bip, trs, nextT, cnt }),
    deserialize(o) {
      if (!o) { // an older save: rebuild from the core's vassals; alliances will grow back from conditions
        for (const P of ST.alive()) if (P.overlord && !P.hiGrade) { P.hiGrade = P.cells * 4 < (by(P.overlord) ? by(P.overlord).cells : 0) ? 'client' : 'tributary'; P.hiLoyal = 0.45; P.hiSince = S.t; }
        return;
      }
      ties = o.ties || {}; als = Array.isArray(o.als) ? o.als : []; nextA = o.nextA || als.reduce((m, a) => Math.max(m, a.id + 1), 1);
      heg = o.heg || {}; blocs = o.blocs || []; bip = o.bip || null; trs = Array.isArray(o.trs) ? o.trs : []; nextT = o.nextT || 1; cnt = o.cnt || {};
      cache = null; dirty();
    },
    tick, slow, warParts, warTick, strength, treatyRate, tribShare, absorb, cohesion, legit, tension, faultCells, faultText, aiPolicy, dipPlans, dipAct, plans, act, on,
    check() {
      const bad = [];
      for (const k in ties) { const t = ties[k]; if (!Number.isFinite(t.trust)) bad.push('tie trust NaN ' + k); }
      for (const al of als) { if (al.ended) continue; if (!al.mem.includes(al.lead)) bad.push(`alliance ${al.id} led by a non-member`); for (const id of al.mem) if (!live(by(id))) bad.push(`alliance ${al.id} has dead member ${id}`); if (!Number.isFinite(al.coh)) bad.push('alliance cohesion NaN'); if (new Set(al.mem).size !== al.mem.length) bad.push(`alliance ${al.id} lists a member twice`); }
      const seen = new Map(); for (const al of als) if (!al.ended) for (const id of al.mem) { if (seen.has(id)) bad.push(`P${id} in two alliances`); seen.set(id, al.id); }
      for (const P of ST.alive()) { if (!Number.isFinite(P.hiLoyal)) bad.push(`P${P.id} loyalty NaN`); }
      for (const w of E.wars) { const s = ST.sidesOf(w); if (s.a.some(x => s.b.includes(x))) bad.push(`war ${w.a}-${w.b} has a state on both sides`); }
      return bad;
    },
    debugSummary() {
      const A = als.filter(a => !a.ended), sub = {}; for (const P of ST.alive()) if (P.overlord) sub[P.hiGrade || '?'] = (sub[P.hiGrade || '?'] || 0) + 1;
      const hw = heg.w ? `${heg.w.idx}` : '-', top = A.slice().sort((a, b) => b.mem.length - a.mem.length)[0];
      return `ties ${Object.keys(ties).length}, alliances ${A.length} (${A.filter(a => a.kind === 'coalition').length} coalitions, ${A.filter(a => a.league).length} leagues, ${A.filter(a => a.bloc).length} blocs; ended ${als.length - A.length})`
        + `; subjects ${Object.entries(sub).map(([k, v]) => k + ':' + v).join(' ') || '-'}; treaties ${trs.filter(t => !t.ended).length}; world hegemon ${hw}`
        + (top ? `; largest ${top.nt.replace('{x}', top.site)} ×${top.mem.length}` : '') + `; ${Object.entries(cnt).sort().map(([k, v]) => k + ' ' + v).join(', ')}`;
    },
    ui: {
      chips: { allies: 'their allies', allyWar: 'they fight an ally', coalition: 'coalition against them', loyalty: 'disloyalty', backer: 'a foreign backer', federal: 'a federation in arms', deterrence: 'deterrence', proxy: 'proxy rivalry', partition: 'they broke the partition', treatyLine: 'a partition treaty', colonial: 'colonial rivalry' },
      acts: {
        'alliances.propose': ['🤝 Propose an alliance', 'A defensive alliance: each is called to the other\'s wars. Cheap when you fear the same enemy, share a faith, and they hold nothing against you.'],
        'alliances.join': ['🛡 Join their alliance', 'Become a member of their named alliance. Cheap when you fear the power it stands against.'],
        'alliances.cement': ['🛡 Cement the alliance', 'Turn the tie into a named alliance (or bring them into yours). Cheap when trust is high and you have fought side by side.'],
        'alliances.offensive': ['⚔ Alliance of arms', 'They will join your wars of attack, not only your defence. Cheap when you share an enemy.'],
        'alliances.leave': ['📜 Renounce the alliance', 'End the tie. They will remember it.'],
        'alliances.call': ['📯 Call them to arms', 'Bring them into your war now. Dear when they have little to fear from your enemy or are at war elsewhere.'],
        'alliances.integrate': ['⛓ Integrate the vassal', 'Make a loyal client or puppet into provinces of your own. Cheap when it is loyal, long subject and of your own people.'],
        'alliances.tighten': ['⛓ Tighten the hold', 'Raise its grade: more tribute and levies, less loyalty.'],
        'alliances.loosen': ['🕊 Loosen the hold', 'Lower its grade: less tribute, more loyalty.'],
        'alliances.partition': ['🗺 Propose a partition', 'Draw a line across the overseas regions where you both hold land: each gets its sphere, and colonial rivalry eases while the treaty is kept.'],
      },
      relTags,
      sections: [{ tab: 'for', html: forSection }, { tab: 'pol', html: polSection }, { tab: 'wld', html: () => worldSection() }],
      layers: [{ id: 'alliances', label: 'Alliances & blocs', paint, pixels, legend: () => `<div>${T('Alliances & blocs')}</div><div class="cat"><span class="sw" style="background:#4a8fd6"></span>${T('Members of a named alliance, in its colour')}</div><div class="cat"><span class="sw" style="background:#4a8fd677"></span>${T('Their subjects, fainter')}</div><div class="cat"><span class="sw" style="background:#4a8fd633"></span>${T('A sphere a partition treaty gave a power')}</div><div class="cat"><span class="bl" style="border-top:2px dashed #78c88c"></span>${T('A tie not yet cemented')}</div>` }],
      tip,
      click(d, P) { if (d.allies && P && P.id === E.playerId && P.policy) P.policy.allies = d.allies; },
    },
  };
  ST.ext.register('alliances', mod);
  // the API other modules use
  ST.alliances = {
    // joinWar: another module (faiths: holy war) brings a state into a war on one side; false if it is already in it
    // form(L, members, name): a named alliance led by L (a historical start's NATO or Soviet bloc); its name stands as given
    form(L, mem, name) {
      if (!live(L)) return null; const M = (mem || []).filter(Q => live(Q) && Q !== L); if (!M.length) return null;
      for (const P of [L, ...M]) { const old = alOf(P.id); if (old) leaveAl(old, P, 'switched', true); }
      const al = createAlliance(L, M[0], 'alliance'); al.lead = L.id; if (name) al.nt = name;
      for (const Q of M.slice(1)) joinAl(al, Q, true);
      for (const Q of M) if (!tieOf(L.id, Q.id)) makeTie(L, Q, 'def', 0.8, true);
      dirty(); return al;
    },
    joinWar(w, id, side, why) { if (!w || ST.warHas(w, id) || (side !== 'a' && side !== 'b')) return false; ST.sidesOf(w)[side].push(id); bump('joins:' + (why || 'other')); return true; },
    leaveWar, separatePeace: (w, id) => { const X = by(id); if (live(X)) separatePeace(w, X); },
    tieOf, tiesOf, alOf, partners, bound, alName, gradeOf, GRADES, subjugate, regrade, threat: fear, common, hegOf,
    hegemon: s => heg[s == null ? 'w' : s] || null, deterrence: det, affinity,
    get alliances() { return als.filter(a => !a.ended); }, get blocs() { return blocs; }, get treaties() { return trs.filter(t => !t.ended); },
  };
})();
