// =====================================================================
// P14: the modern era (docs/state-phase-fantasies.md fantasies 30, 25, 26 and the modern tail of 16/27; docs/states-ext-api.md).
//  (a) industrialisation: P.mInd (0–1) grows over decades towards what a state's tier-9/10 institutions (js/states-techs.js,
//      fx key `ind`) and its legitimacy can sustain; it multiplies strength, trade and the pull of empire. Railways and the
//      telegraph extend reach through their fx (generic techFx support in states.js).
//  (b) mass armies and total war: wars between industrial, mobilised states burn out fast and bloodily; mass-politics states
//      at war build war weariness, a legitimacy term that topples governments after lost wars.
//  (c) mass politics: once a state runs "Nationalism & mass politics" its government has a modern REGIME (constitutional
//      monarchy, liberal democracy, one-party state, military junta) scored from conditions, with incumbency; revolutions,
//      coups and constitutions follow when another fits far better. A paid push (reform) is priced by how far it runs
//      against conditions. Regimes carry an ideology vector → ideologyAffinity(P, Q) (democratic peace, rival camps).
//  (d) deterrence(P, Q): nuclear weapons (and, weaker, industrial great-power parity) suppress direct war pressure; the
//      alliances pillar can turn the suppressed pressure into proxy wars.
//  (e) the age of nationalism: the world share of people under mass-politics states raises a new 'colonial' fault line
//      in realms ruling other peoples in other macro-regions; it breaks along those lands (creoles or natives).
//  (f) recognition: destinies (industrial power, superpower, nuclear power), eras (industrial revolution per sphere,
//      age of total war, cold war unless the alliances pillar names a bipolar era), a record, an Ideologies map layer,
//      an Overview section with the paid pushes, and a World-tab section.
// API (States.ext.get('modern')): ideologyAffinity(P, Q) → -1…1, deterrence(P, Q) → 0…1, industry(P) → 0…1,
//   regimeOf(P) → id | null, regimeScores(P), nationalismAge() → 0…1, isNuclear(P), REGIMES.
// Test: node tools/test-states-harness.cjs --modules modern --from 1000
// =====================================================================
'use strict';

(() => {
  if (typeof States === 'undefined' || !States.ext) return;
  const ST = States, S = Sim, W = World, E = ST.E, F = ST.fields;
  const T = window.T || ((s, v) => v ? s.replace(/\{(\w+)\}/g, (m, k) => v[k] != null ? v[k] : m) : s);
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
  const by = id => ST.by(id), live = P => !!P && P.died === null;
  const il = (P, k) => P && P.inst ? (P.inst[k] || 0) : 0;
  const fxv = (P, k) => P && P.fx ? (P.fx[k] || 0) : 0;

  // ---------------- regimes of the age of mass politics ----------------
  // ideo: [economy: plan −1 … market +1, politics: closed −1 … open +1]
  const REGIMES = {
    constitutional: { n: 'constitutional monarchy', ic: '👑', ideo: [0.5, 0.4], col: [150, 110, 205], d: 'a crowned head bound by a written constitution and an elected parliament' },
    liberal: { n: 'liberal democracy', ic: '🗳', ideo: [1, 1], col: [70, 135, 225], d: 'elected governments, a free press and open markets' },
    oneparty: { n: 'one-party state', ic: '🚩', ideo: [-1, -1], col: [215, 50, 50], d: 'a revolutionary party that owns the state, the press and the economy' },
    junta: { n: 'military junta', ic: '🎖', ideo: [0.2, -0.8], col: [160, 140, 60], d: 'generals in power, ruling by decree' },
  };
  const RK = Object.keys(REGIMES);
  const IND_FULL = 1.4; // the fx `ind` of a state running every industrial institution
  const PUSH_COOL = 20, REFORM_COOL = 30, CHANGE_COOL = 25;

  // module state (saved)
  let state = {};
  const fresh = () => ({ firstInd: null, firstNuke: null, natAge: 0, intl: 0, twLog: [], indDone: {}, decol: 0, revs: 0, inv: 0, firstInv: {}, cold: null, seeded: false });
  state = fresh();
  // transient (rebuilt in slow)
  let shareOf = new Map(), topIds = new Set(), twSeen = new Set();

    function regimeOf(P) {
    if (!P) return null;
    if (ST.ext.get('govern') && REGIMES[P.government]) return P.government;
    return P.mReg || null;
  }
  const massL = P => il(P, 'nationalism');
  function indTarget(P) {
    const f = fxv(P, 'ind'); if (f <= 0 || P.kind === 'nomad') return 0;
    return clamp(f / IND_FULL, 0, 1) * (0.6 + 0.4 * P.legit) * (P.cells < 3 ? 0.7 : 1);
  }

  // ---------------- public API ----------------
  function ideologyAffinity(P, Q) {
    const a = regimeOf(P), b = regimeOf(Q); if (!a || !b) return 0;
    const x = REGIMES[a].ideo, y = REGIMES[b].ideo, d = Math.hypot(x[0] - y[0], x[1] - y[1]);
    return clamp(1 - d / Math.SQRT2, -1, 1); // same regime 1; liberal democracy vs one-party state −1
  }
  function deterrence(P, Q) { // how far P is deterred from a direct war on Q
    if (!P || !Q) return 0;
    if (Q.mNuke != null) return P.mNuke != null ? 0.97 : 0.9;
    if (topIds.has(P.id) && topIds.has(Q.id) && P.mInd >= 0.5 && Q.mInd >= 0.5) {
      const r = ST.strength(P) / Math.max(1, ST.strength(Q));
      if (r > 0.6 && r < 1.67) return 0.35 * Math.min(P.mInd, Q.mInd);
    }
    return 0;
  }
  function regimeScores(P) {
    const Sc = il(P, 'schooling'), M = il(P, 'massmedia'), Wy = P.mWeary || 0, El = P.elite || 0, L = P.legit, ind = P.mInd || 0;
    const armyB = P.policy && P.policy.budget ? P.policy.budget.army : 0.25, succ = P.policy ? P.policy.succession : 'primo';
    const tradeR = clamp((P.tradeIncLast || 0) / Math.max(1, P.revenue) * 4, 0, 1), dynAge = P.dynasty ? P.dynasty.from - S.t : 0;
    const h = k => (((P.id * 2654435761 + k * 40503) >>> 0) % 1000 / 1000 - 0.5) * 0.3; // each state's own political tradition: contingency, ±0.15
    const cls = 0.4 * El * ind; // the class struggle of an industrial society with an entrenched elite
    return {
      constitutional: h(1) + 0.45 + (succ !== 'elective' ? 0.2 : -0.2) + 0.2 * clamp(dynAge / 200, 0, 1) + 0.3 * (L - 0.5) - 0.4 * Wy - 0.2 * El,
      liberal: 0.15 + 0.4 * Sc + 0.35 * tradeR + 0.3 * (L - 0.4) + 0.25 * ind + (succ === 'elective' ? 0.15 : 0) - 0.4 * El - 0.3 * Wy - 0.6 * cls + h(2),
      oneparty: 0.05 + (P.mRedNb || 0) + 0.9 * Wy + 0.5 * El + 0.4 * (0.45 - L) + 0.25 * M + 0.2 * ind * (1 - tradeR) + ((P.glory || 0) < 0 ? 0.15 : 0) + cls + h(3),
      junta: 1.0 * Math.max(0, armyB - 0.28) + 0.4 * (0.4 - L) + 0.4 * Wy * (1 - Sc) + 0.3 * (0.5 - P.cohesion) - 0.2 * ind * Sc + ((P.glory || 0) < 0 ? 0.15 : 0) + h(4),
    };
  }

  // ---------------- regime change ----------------
  const TXT_TO = {
    oneparty: 'Revolution in {p}: a mass party seizes power and proclaims a one-party state.',
    junta: 'Coup in {p}: the generals take power and rule as a military junta.',
    liberal: '{p} becomes a liberal democracy: free elections, a free press, and a government that answers to parliament.',
    constitutional: '{p} adopts a constitution: the crown now rules with an elected parliament.',
  };
  function setRegime(P, to, how) {
    const from = P.mReg || null; if (from === to) return;
    P.mReg = to; P.mRegT = S.t;
    if (ST.leanArmy) ST.leanArmy(P, from, to); // juntas and one-party states arm; a liberalising one disarms
    const mine = P.id === E.playerId, R = REGIMES[to];
    if (how === 'paid') ST.chron(P, T('{p} pushes through a new order: it is now a {r}. Conditions keep acting.', { p: ST.the(P), r: T(R.n) }), { icon: R.ic, key: true });
    else if (!from) ST.chron(P, T('The age of mass politics reaches {p}: it is now a {r}.', { p: ST.the(P), r: T(R.n) }), { icon: R.ic, key: mine, quiet: !mine });
    else {
      state.revs++;
      ST.chron(P, T(TXT_TO[to], { p: ST.the(P) }), { icon: R.ic, key: mine, big: P.kind === 'empire' || (P.mInd || 0) > 0.5, quiet: !mine && P.kind !== 'empire' && (P.mInd || 0) < 0.3 });
      if (to === 'oneparty' || to === 'junta') { P.elite *= 0.6; P.legit = Math.max(P.legit, 0.35); } // the old elite is purged; a honeymoon of order
      P.mWeary *= 0.5;
    }
    if (how === 'paid') P.legit = Math.max(0.01, P.legit - 0.04);
    ST.ext.event('regime', { P, from, to, how: how || 'conditions' });
  }
  function evalRegime(P) {
    if (massL(P) < 0.5) { if (P.mReg && massL(P) < 0.25) P.mReg = null; return; }
    const G = ST.govern; if (G && ST.ext.get('govern') && REGIMES[P.government]) { if (P.mReg !== P.government) { P.mReg = P.government; P.mRegT = S.t; } return; } // the govern pillar has made it a modern form
    const sc = regimeScores(P), cur = P.mReg;
    let best = null, bv = -Infinity; for (const k of RK) { const v = sc[k] + (k === cur ? 0.25 : 0); if (v > bv) { bv = v; best = k; } }
    if (!cur) { setRegime(P, best); return; }
    if (best !== cur && (P.mRegT == null || P.mRegT - S.t >= CHANGE_COOL)) setRegime(P, best);
  }

  // ---------------- per tick ----------------
  function polTick(P, dtY) {
    if (P.mWeary > 0.001) P.mWeary *= Math.exp(-dtY / 25); else P.mWeary = 0;
    const tgt = indTarget(P);
    if (tgt > 0 || P.mInd > 0) {
      P.mInd = clamp(P.mInd + (tgt - P.mInd) * Math.min(1, dtY / (tgt > P.mInd ? 45 : 30)), 0, 1);
      if (P.mInd < 0.002 && tgt === 0) P.mInd = 0;
      if (P.mInd >= 0.25 && !state.firstInd) {
        state.firstInd = { pid: P.id, name: P.name, t: S.t };
        if (state.seeded) ST.chron(P, T('The industrial revolution begins in {p}: coal, iron and steam turn its workshops into factories.', { p: ST.the(P) }), { icon: '🏭', world: true, big: true, key: P.id === E.playerId });
      }
    }
    if (P.mNuke == null && il(P, 'nuclear') >= 0.5) {
      P.mNuke = S.t; const first = !state.firstNuke;
      if (first) state.firstNuke = { pid: P.id, name: P.name, t: S.t };
      if (state.seeded) ST.chron(P, T(first ? '{p} tests the first nuclear weapon. War between great powers will never be the same.' : '{p} becomes a nuclear power.', { p: ST.the(P) }), { icon: '☢', world: true, big: first, key: P.id === E.playerId });
    }
  }
  // wars between industrial, mobilised states: short, bloody and exhausting; mass-politics states at war grow weary
  function warTick(w, dtY) {
    const A = by(w.a), B = by(w.b); if (!live(A) || !live(B)) return;
    const I = ((A.mInd || 0) + (B.mInd || 0)) / 2 + 0.25 * (il(A, 'totalwar') + il(B, 'totalwar'));
    if (I > 0.05) {
      w.exh += dtY * 0.05 * I;
      const k = 1 - Math.min(0.3, dtY * 0.006 * I); A.army *= k; B.army *= k;
      if (il(A, 'totalwar') >= 0.5 && il(B, 'totalwar') >= 0.5 && A.mInd >= 0.3 && B.mInd >= 0.3) { const key = w.a + ':' + w.b + ':' + w.start; if (!twSeen.has(key)) { twSeen.add(key); state.twLog.push(w.start); } }
    }
    const sides = ST.sidesOf(w);
    for (const s of ['a', 'b']) for (const id of sides[s]) {
      const P = by(id); if (!live(P)) continue; const m = massL(P); if (m <= 0) continue;
      const losing = s === 'a' ? w.score < -0.1 : w.score > 0.1;
      P.mWeary = Math.min(1, (P.mWeary || 0) + dtY * 0.012 * (0.4 + I) * m * (losing ? 1.6 : 0.8));
    }
  }

  // ---------------- terms in the core's pressures ----------------
  function legit(P, L) {
    if (P.mInd > 0.01) { L.industry = 0.04 * P.mInd; L.socialQ = -0.1 * P.mInd * (1 - 0.4 * il(P, 'schooling')) * (regimeOf(P) === 'oneparty' ? 0.4 : 1); } // factories enrich the realm and uproot its people: the social question
    if (P.mWeary > 0.01) L.weariness = -0.25 * P.mWeary;
    const r = regimeOf(P);
    if (r) L.ideology = r === 'liberal' ? 0.03 + 0.05 * il(P, 'schooling') : r === 'constitutional' ? 0.04 : r === 'oneparty' ? 0.02 + 0.05 * il(P, 'massmedia') : -0.05;
  }
  function cohesion(P, C) {
    const r = regimeOf(P); if (r) C.ideology = r === 'oneparty' ? 0.06 : r === 'junta' ? -0.02 : 0.02;
  }
  const identityHandles = () => !!ST.ext.get('identity'); // the identity pillar multiplies national awakening by nationalism(P, d) instead
  function tension(P, Tn) {
    const na = state.natAge; if (na < 0.02) return;
    if (P.mCol > 0.02 && !ST.ext.get('decolon')) Tn.decolon = P.mCol * 1.8 * na * (1 + 0.5 * state.intl); // the decolonisation pillar (states-decolon.js) owns colonies, one by one, while it is on
    if (Tn.ethnic > 0 && !identityHandles()) Tn.ethnic *= 1 + 0.5 * na; // national awakening of subject peoples
  }
  function faultCells(P, fault, cells) { if (fault !== 'decolon') return undefined; const r0 = W.region[P.cap]; return cells.filter(c => W.region[c] !== r0); }
  function faultText(P, Q, fault) {
    if (fault !== 'decolon') return undefined;
    return T('The age of nationalism reaches {r}: {q} declares its independence from {p}.', { r: T(W.REGIONS[W.region[Q.cap]] || '?'), q: ST.the(Q), p: ST.the(P) });
  }
  function strength(s, P) { return P.mInd > 0.005 ? s * (1 + 1.6 * P.mInd) : s; }
  function tradeV(v, A, B) {
    const m = Math.max(A.mInd || 0, B.mInd || 0); let f = m > 0.01 ? 1 + 0.4 * m : 1;
    const a = regimeOf(A), b = regimeOf(B);
    if (a && b) { if (a === 'liberal' && b === 'liberal') f *= 1.15; else if (a === 'oneparty' || b === 'oneparty') f *= 0.85; const af = ideologyAffinity(A, B); if (af < 0) f *= 1 + 0.3 * af; }
    return f === 1 ? v : v * f;
  }
  function warParts(P, Q, parts) {
    const a = regimeOf(P), b = regimeOf(Q);
    if (a && b) { const af = ideologyAffinity(P, Q); parts.ideology = a === 'liberal' && b === 'liberal' ? 0.35 : af >= 0 ? 1 - 0.3 * af : 1 - 0.5 * af; } // democratic peace; rival camps
    if (!ST.ext.get('alliances')) { const d = deterrence(P, Q); if (d > 0.01) parts.deterrence = 1 - d; } // alliances folds ours into its own deterrence term (and proxy wars)
    if (P.mWeary > 0.1) parts.weariness = 1 - 0.6 * P.mWeary;
  }
  function drive(P, parts) { if (P.mInd > 0.05 && il(P, 'companies') >= 0.5) parts.industry = 1 + 0.5 * P.mInd; } // the new imperialism: markets and raw materials
  function treatyRate(v, A, B) {
    let f = 1; const af = ideologyAffinity(A, B); if (af > 0) f *= 1 + 0.8 * af;
    const i = il(A, 'intlorder') + il(B, 'intlorder'); if (i > 0) f *= 1 + 0.6 * i;
    return f === 1 ? v : v * f;
  }

  // ---------------- invention and diffusion of the modern institutions ----------------
  // Unguided peoples take up skills only every ~200 years (sim.js aiSpend), far too coarse for an age that changed every
  // generation. An advanced state's ruling people therefore invent a modern institution once its requirements and the
  // conditions for inventing it (the skill's `rate` in js/states-techs.js: years of companies and print for steam, of steam
  // for railways…) are met, at a rate set by how advanced, schooled and printed the state is and how ripe those conditions
  // are; neighbours then copy it through the core's contact path. Guided and unguided peoples share the same opportunities.
  // industry: the people's factory economy, which follows their steam; tier 8 skills with conditions of their own (gunpowder,
  // ocean-going ships, chartered companies: STATE_TECHS `rate`) lead to the engine, and wait as long between ~200-year choices
  const MODERN = ['industry'].concat(typeof STATE_TECHS !== 'undefined' ? STATE_TECHS.filter(x => x.tier >= 9 || x.tier === 8 && x.rate).map(x => x.id) : []);
  const LEARN = MODERN.filter(id => !STATE_TECHS.some(x => x.id === id && x.tier === 8)); // tier 8 is learnt from the state at the core's pace
  let demeById = null;
  const demes = () => demeById || (demeById = new Map(S.alive().map(d => [d.id, d])));
  function invent(dtY) {
    if (!S.TECH) return;
    const dm = demes();
    for (const P of ST.alive()) {
      if (P.kind === 'nomad') continue;
      const R = dm.get(P.deme); if (!R) continue;
      const adv = clamp(ST.advance(P) / 1.5, 0, 1); if (adv < 0.3) continue;
      for (const id of MODERN) {
        const Tk = S.TECH[id]; if (!Tk || R.techs.level(id) >= 0.5) continue;
        let miss; try { miss = Tk.req(R); } catch (e) { miss = true; } if (miss) continue;
        const ripe = Tk.rate ? Math.min(1, Tk.rate(R)) : 1; if (!(ripe > 0)) continue;
        const rate = ST.informationIds.includes(id) ? (Tk.tier === 13 ? 0.012 : 0.035) : Tk.tier === 8 ? 0.004 : 0.006;
        const p = rate * ripe * adv * (1 + il(P, 'schooling') + 0.5 * il(P, 'printing'));
        if (Math.random() < 1 - Math.exp(-p * dtY)) { R.techs.lv[id] = 0.55; (R.techT = R.techT || {})[id] = S.t; R.kDirty = true; state.inv++;
          if (!state.firstInv[id] && !S.alive().some(d => d !== R && d.techs.level(id) >= 0.5)) { state.firstInv[id] = { pid: P.id, t: S.t }; if (state.seeded) ST.chron(P, T('A first in the world: {p} pioneers {x}.', { p: ST.the(P), x: Tk.n }), { icon: Tk.ic || '💡', world: true, big: id === 'steam' || id === 'nuclear' }); }
        }
      }
    }
  }
  function tick(dtY) { // the ruling people learn the modern institutions their state runs within a generation (core: ~200 years)
    demeById = null;
    invent(dtY);
    const dm = demes();
    for (const P of ST.alive()) {
      if (!P.inst) continue; let R = null;
      for (const id of LEARN) if ((P.inst[id] || 0) >= 0.6) { R = R || dm.get(P.deme); if (R && R.techs.level(id) < 0.5 && Math.random() < dtY / 40) { R.techs.lv[id] = 0.55; (R.techT = R.techT || {})[id] = S.t; R.kDirty = true; } }
    }
  }

  // ---------------- slow: the world picture ----------------
  function updateRegime(P) {
    // revolutions are contagious: a one-party state on the border or among trade partners
    let red = 0; if (massL(P) >= 0.5 && P.front) for (const o of P.front.keys()) { const Q = by(o); if (live(Q) && Q !== P && regimeOf(Q) === 'oneparty') { red = 0.15; break; } }
    P.mRedNb = red;
    evalRegime(P);
  }
  function polSlow(P, dtY) {
    // colonial nationalism: overseas subjects break away on their own, however stable the metropole (stress alone rarely lets them)
    const tc = P.tension ? P.tension.decolon || 0 : 0;
    if (tc > 0.4 && P.cells >= 8 && !ST.ext.get('decolon') && Math.random() < 1 - Math.exp(-0.015 * (tc - 0.4) / 0.4 * (dtY || 50))) { ST.secede(P, 'decolon'); if (P.died !== null) return; }
    if (state.natAge > 0.02 && P.cells >= 6 && P.kind !== 'nomad') { // the colonial share: people in other macro-regions; settlers count half (creoles)
      const r0 = W.region[P.cap]; let s = 0, t = 0;
      for (const c of P.cl) { const v = F.pop[c]; t += v; if (W.region[c] !== r0) s += v * (F.dom[c] !== P.deme ? 1 : 0.5); }
      P.mCol = t > 0 ? s / t : 0;
    } else P.mCol = 0;
    if (!E.monthly) updateRegime(P);
    // only a great power, or one facing a nuclear rival, runs the cost of the bomb (the player decides for their own state)
    if (P.id !== E.playerId && P.inst && il(P, 'nuclear') < 0.5) {
      let want = P.mInd >= 0.5 && share(P) >= 0.07;
      if (!want && P.mInd >= 0.4 && P.front) for (const o of P.front.keys()) { const Q = by(o); if (live(Q) && Q.mNuke != null && ideologyAffinity(P, Q) < 0.3) { want = true; break; } }
      P.pursue = P.pursue || {}; if (want) delete P.pursue.nuclear; else P.pursue.nuclear = false;
    }
  }
  function slow(dtY) {
    const L = ST.alive(); let tot = 0, nat = 0, intl = 0, sTot = 0;
    const st = [];
    for (const P of L) { tot += P.pop; if (massL(P) >= 0.5) nat += P.pop; intl += P.pop * il(P, 'intlorder'); const s = ST.strength(P); sTot += s; st.push([P, s]); }
    state.natAge = tot > 0 ? clamp(nat / tot / 0.35, 0, 1) : 0;
    state.intl = tot > 0 ? clamp(intl / tot / 0.35, 0, 1) : 0;
    shareOf = new Map(st.map(([P, s]) => [P.id, sTot > 0 ? s / sTot : 0]));
    st.sort((a, b) => b[1] - a[1]); topIds = new Set(st.slice(0, 3).map(x => x[0].id));
    while (state.twLog.length && state.twLog[0] - S.t > 60) state.twLog.shift();
    // a cold war: the two mightiest states, deterred from each other, of opposed ideologies, and not at war
    const [x, y] = st; state.cold = null;
    if (x && y) {
      const A = x[0], B = y[0], sh = (x[1] + y[1]) / Math.max(1, sTot);
      if (sh >= 0.4 && deterrence(A, B) >= 0.3 && deterrence(B, A) >= 0.3 && !ST.atWar(A.id, B.id) && (ideologyAffinity(A, B) < 0 || (regimeOf(A) && regimeOf(A) !== regimeOf(B)))) state.cold = { a: A.id, b: B.id, an: A.name, bn: B.name };
    }
    state.seeded = true;
  }
  const share = P => { if (!shareOf.size) return 0; return shareOf.get(P.id) || 0; };

  // ---------------- paid pushes ----------------
  function plans(P) {
    const out = []; if (P.kind === 'nomad') return out;
    const tgt = indTarget(P), gap = tgt - P.mInd;
    if (il(P, 'steam') > 0.05 || P.mInd > 0) {
      const cool = P.mPushT != null && P.mPushT - S.t < PUSH_COOL ? Math.ceil(PUSH_COOL - (P.mPushT - S.t)) : 0;
      out.push({ act: 'industrialise', cost: ST.price(P, 24) * (1.7 - 1.4 * clamp(gap / 0.3, 0, 1)),
        reason: il(P, 'steam') < 0.5 ? T('needs Steam power & factories') : gap < 0.03 ? T('industry already stands at what the realm can sustain') : cool ? T('the last push was recent: {n} more years', { n: cool }) : null, gap, tgt });
    }
    if (massL(P) >= 0.5 && !(ST.govern && ST.ext.get('govern'))) { // with the govern pillar, its reform push covers these forms
      const sc = regimeScores(P), cur = regimeOf(P), mx = Math.max(...RK.map(k => sc[k]));
      const cool = P.mRegT != null && P.mRegT - S.t < REFORM_COOL ? Math.ceil(REFORM_COOL - (P.mRegT - S.t)) : 0;
      for (const k of RK) if (k !== cur) {
        const fit = clamp(sc[k] / Math.max(0.05, mx), 0, 1);
        out.push({ act: 'reform', arg: k, cost: ST.price(P, 30) * (1.8 - 1.5 * fit), reason: cool ? T('a new order needs time: {n} more years', { n: cool }) : null, fit });
      }
    }
    return out;
  }
  function act(P, a, pln) {
    if (a === 'industrialise') {
      P.mInd = Math.min(Math.max(P.mInd, pln.tgt || indTarget(P)), P.mInd + 0.12); P.mPushT = S.t;
      ST.chron(P, T('{p} spends statecraft on state works, guaranteed loans and engineering schools: industry surges ahead. Conditions keep acting.', { p: ST.the(P) }), { icon: '🏭', key: true });
    } else if (a === 'reform' && REGIMES[pln.arg]) setRegime(P, pln.arg, 'paid');
  }

  // ---------------- the govern pillar's form registry ----------------
  // The four regimes are also forms of government there (available once a state runs mass politics), scored from the same
  // conditions plus a premium over the older forms; govern's review, revolutions and paid reform then change them.
  if (ST.govern && typeof ST.govern.register === 'function') {
    const TITLE = { liberal: 'Republic of {b}', oneparty: "People's Republic of {b}", junta: 'State of {b}' };
    for (const k of RK) { const R = REGIMES[k]; try {
      ST.govern.register({ id: k, n: R.n.charAt(0).toUpperCase() + R.n.slice(1), ic: R.ic, colour: R.col, title: TITLE[k], desc: R.d, fx: 'A regime of the age of mass politics (modern era): its ideology binds it to kindred states and sets it against rival camps.',
        avail: P => massL(P) >= 0.5 && P.kind !== 'nomad', score: P => 0.55 + regimeScores(P)[k], civic: k === 'liberal', term: k === 'liberal' ? [4, 8] : undefined,
        trade: k === 'liberal' ? 1.05 : k === 'oneparty' ? 0.95 : 1, war: k === 'junta' ? () => 1.15 : () => 1 });
    } catch (e) { /* already registered */ } }
  }

  // ---------------- recognition ----------------
  const RG = ST.recog;
  if (RG) {
    RG.destiny({ id: 'industrial', n: 'an industrial power', ic: '🏭', desc: 'coal, steel and railways: its factories outproduce whole continents', score: P => (P.mInd || 0) / 0.55 * (P.cells >= 8 ? 1 : 0.6) });
    RG.destiny({ id: 'superpower', n: 'a superpower', ic: '⭐', desc: 'an industrial giant with a fifth of the might on earth', score: P => Math.min((P.mInd || 0) / 0.7, share(P) / 0.2, P.cells / 40) });
    RG.destiny({ id: 'nuclear', n: 'a nuclear power', ic: '☢', desc: 'it holds the bomb, and with it a veto over war', score: P => P.mNuke != null ? 1 : 0 });
    RG.record({ id: 'army', n: 'Largest army', value: P => P.army || 0, fmt: v => ST.fmtN(v), min: 1e6, text: 'World record: {p} fields the largest army in history ({v}).' });
    const indShare = c => { let s = 0; for (const P of c.pols) if ((P.mInd || 0) >= 0.15) s += P.pop * Math.min(1, P.mInd / 0.5); return c.govPop > 0 ? s / c.govPop : 0; };
    const topInd = c => c.pols.reduce((a, P) => !a || (P.mInd || 0) * P.pop > (a.mInd || 0) * a.pop ? P : a, null);
    RG.era({ id: 'indrev', n: 'The industrial revolution', ic: '🏭', scope: 'sphere', hold: 0.4, minYrs: 60,
      score: c => { if (state.indDone[c.id]) return 0; const sh = indShare(c); return sh >= 0.85 ? 0.2 : !c.pols.some(P => (P.mInd || 0) >= 0.25) ? Math.min(0.5, sh / 0.2) : sh / 0.2; },
      startText: c => T('The industrial revolution reaches {s}: {p} leads the way with factories and railways.', { s: c.name, p: ST.the(topInd(c) || c.top) }),
      endText: (c, r) => c && indShare(c) >= 0.8 ? T('{s} has industrialised, {y} years after its first factories.', { s: r.name, y: Math.round(r.from - r.to) }) : T('The industrial revolution in {s} stalls after {y} years.', { s: r.name, y: Math.round(r.from - r.to) }),
      onEnd: (c, r) => { if (c && indShare(c) >= 0.8) state.indDone[r.sphere] = S.t; } });
    RG.era({ id: 'totalwar', n: 'An age of total war', ic: '💣', scope: 'world', hold: 0.5, minYrs: 30,
      score: () => state.twLog.length / 2,
      startText: () => T('An age of total war: industrial nations hurl mass armies and whole economies at each other.'),
      endText: (c, r) => T('The age of total war ends after {y} years.', { y: Math.round(r.from - r.to) }) });
    if (!RG.ERAS.some(e => /bipolar|cold/i.test(e.id))) { // the alliances pillar may name the two-bloc world itself
      RG.era({ id: 'coldwar', n: 'A cold war', ic: '🧊', scope: 'world', hold: 0.7, minYrs: 40,
        score: () => state.cold ? 1 : 0,
        startText: () => T('A cold war: {a} and {b} divide the world between them, deterred from fighting each other and fighting through others.', { a: state.cold ? ST.zhN(state.cold.an) : '?', b: state.cold ? ST.zhN(state.cold.bn) : '?' }),
        endText: (c, r) => T('The cold war ends after {y} years.', { y: Math.round(r.from - r.to) }) });
    }
  }

  // ---------------- UI ----------------
  function overview(P, own) {
    const r = regimeOf(P), tgt = indTarget(P);
    if (!(P.mInd > 0.005 || r || tgt > 0 || il(P, 'steam') > 0.05 || il(P, 'nationalism') > 0.05)) return '';
    const K = ST.uiKit, esc = K.esc;
    let h = `<div class="lbl" data-tip="${esc(T('Industry, mass politics and modern war. Industry grows over decades towards what the state\'s institutions and legitimacy can sustain, and multiplies its strength and trade. A state that runs Nationalism & mass politics has a modern regime, which emerges from conditions.'))}">${T('Modern age ⓘ')}</div>`;
    h += `<div class="small" data-tip="${esc(T('Industrialisation now, and what the realm can sustain (steam, railways, telegraph, schools and electricity, times legitimacy).'))}">🏭 ${T('Industry')} ${K.bar(P.mInd, 'trade')} ${DETAILS(K.pct(P.mInd) + (tgt > P.mInd + 0.01 ? ' → ' + K.pct(tgt) : ''), P.mInd > 0.01 && T('strength ×{x}', { x: (1 + 1.6 * P.mInd).toFixed(2) }))}</div>`;
    if (r) { const R = REGIMES[r]; h += `<div class="small" data-tip="${esc(T(R.d))}">${R.ic} ${DETAILS(`<b>${esc(T(R.n))}</b>`, P.mRegT != null && T('since {t}', { t: K.when(P.mRegT) }))}</div>`; }
    if (P.mWeary > 0.05) h += `<div class="small" data-tip="${esc(T('Mass armies and casualty lists: war weariness lowers legitimacy and the will to fight. It fades in peace; after a lost war it can bring revolution.'))}">😩 ${T('War weariness')} ${K.bar(P.mWeary, 'war')}</div>`;
    if (P.mNuke != null) h += `<div class="small">☢ ${T('Nuclear power since {t}', { t: K.when(P.mNuke) })}</div>`;
    if (P.mCol > 0.02 && state.natAge > 0.02) h += `<div class="small" data-tip="${esc(T('People ruled from afar in other parts of the world. In the age of nationalism they want their own states.'))}">🗺 ${SEQ(T('Colonial share {x}', { x: K.pct(P.mCol) }), T('age of nationalism {x}', { x: K.pct(state.natAge) }))}</div>`;
    if (own) {
      const pl = ST.ext.plans(P).filter(x => x.mod === 'modern');
      const ind = pl.find(x => x.act === 'industrialise');
      if (ind) h += K.tpButton('data-xact="modern:industrialise"', T('🏭 Industrialise'), ind.cost, ind.key, ind.reason, T('State works, guaranteed railway bonds and engineering schools: industry leaps ahead, up to what the realm can sustain. Cheap when it lags far behind that.'));
      for (const p of pl.filter(x => x.act === 'reform')) { const R = REGIMES[p.arg]; h += K.tpButton(`data-xact="modern:reform" data-arg="${p.arg}"`, `${R.ic} ${T('Become a {r}', { r: T(R.n) })}`, p.cost, p.key, p.reason, T('Push through a new order. Cheap when conditions already favour it ({x} of the best fit); the regime then stands or falls on conditions.', { x: K.pct(p.fit) })); }
    }
    return h;
  }
  // items on one line, as the realm panel joins them (States.uiKit, else js/i18n.js): English "a, b" and "head (a, b)",
  // Chinese the middle dot; null, false and '' parts are dropped
  const keepPart = x => x !== null && x !== undefined && x !== false && x !== '';
  const joinFn = (k, f) => (...a) => { const g = (ST.uiKit && ST.uiKit[k]) || (typeof window !== 'undefined' && window[k]); return g ? g(...a) : f(...a); };
  const SEQ = joinFn('SEQ', (...a) => a.flat(Infinity).filter(keepPart).join(', '));
  const DETAILS = joinFn('DETAILS', (h, ...a) => { const x = SEQ(...a); return !x ? h : keepPart(h) ? h + ' (' + x + ')' : x; });
  function worldSection() {
    const K = ST.uiKit, esc = K.esc, L = ST.alive(); let tot = 0; const cnt = {}, pop = {};
    for (const P of L) { tot += P.pop; const r = regimeOf(P); if (r) { cnt[r] = (cnt[r] || 0) + 1; pop[r] = (pop[r] || 0) + P.pop; } }
    const ind = L.filter(P => P.mInd > 0.1).sort((a, b) => b.mInd * b.pop - a.mInd * a.pop).slice(0, 5), nukes = L.filter(P => P.mNuke != null);
    if (!Object.keys(cnt).length && !ind.length && !nukes.length) return '';
    let h = `<div class="lbl" data-tip="${esc(T('The modern world: which states have industrialised, how their governments rule in the age of mass politics, and who holds the bomb.'))}">${T('Ideologies & industry ⓘ')}</div>`;
    for (const k of RK) if (cnt[k]) h += `<div class="small">${DETAILS(REGIMES[k].ic + ' ' + esc(T(REGIMES[k].n)), T('{n} states', { n: cnt[k] }), T('{x} of the governed', { x: K.pct(tot ? pop[k] / tot : 0) }))}</div>`;
    if (ind.length) h += `<div class="small">🏭 ${T('Industrial powers')}: ${ind.map(P => `<span data-pid="${P.id}">${esc(P.name)}</span> ${K.pct(P.mInd)}`).join(', ')}</div>`;
    if (nukes.length) h += `<div class="small">☢ ${T('Nuclear powers')}: ${nukes.map(P => `<span data-pid="${P.id}">${esc(P.name)}</span>`).join(', ')}</div>`;
    if (state.natAge > 0.02) h += `<div class="small m">${SEQ(T('Age of nationalism: {x}', { x: K.pct(state.natAge) }), state.decol && T('{n} colonies have broken away', { n: state.decol }))}</div>`;
    if (state.cold) h += `<div class="small">🧊 ${T('Cold war: {a} and {b}', { a: esc(state.cold.an), b: esc(state.cold.bn) })}</div>`;
    return h;
  }
  function paint(data) {
    const col = new Map();
    for (const P of ST.alive()) { const r = regimeOf(P), m = P.mInd || 0; col.set(P.id, r ? [...REGIMES[r].col, 120 + 110 * m] : [120, 120, 120, m > 0.02 ? 60 + 150 * m : 25]); }
    for (const c of W.landIdx) { const o = F.own[c]; if (!o) continue; const x = col.get(o); if (!x) continue; const j = c * 4; data[j] = x[0]; data[j + 1] = x[1]; data[j + 2] = x[2]; data[j + 3] = x[3]; }
  }
  const legend = () => `<div>${T('Ideologies')}</div>` + RK.map(k => `<div class="cat"><span class="sw" style="background:rgb(${REGIMES[k].col.join(',')})"></span>${T(REGIMES[k].n)}</div>`).join('')
    + `<div class="cat"><span class="sw" style="background:#787878"></span>${T('Before mass politics (darker: more industrial)')}</div><div class="m">${T('Stronger colour: more industrial')}</div>`;
  function tip(c, layer) {
    if (layer !== 'ideologies') return '';
    const P = by(F.own[c]); if (!live(P)) return '';
    const r = regimeOf(P); return DETAILS(r && REGIMES[r].ic + ' ' + T(REGIMES[r].n), T('industry {x}', { x: Math.round((P.mInd || 0) * 100) + '%' }));
  }
  function relTags(P, Q) {
    const K = ST.uiKit, out = [];
    const d = deterrence(P, Q); if (d >= 0.5) out.push(`<span class="tag" data-tip="${K.esc(T('They hold the bomb: a direct war is all but unthinkable.'))}">☢ ${T('deterred')}</span>`);
    const a = regimeOf(P), b = regimeOf(Q);
    if (a && b) { const af = ideologyAffinity(P, Q); if (af >= 0.6) out.push(`<span class="tag" data-tip="${K.esc(T('Kindred governments trade, make peace and side with each other more readily.'))}">${T('kindred regime')}</span>`); else if (af < -0.2) out.push(`<span class="tag war" data-tip="${K.esc(T('Opposed ideologies: war is likelier, trade and pacts rarer.'))}">${T('rival ideology')}</span>`); }
    return out.join(' ');
  }

  ST.ext.register('modern', {
    order: 60,
    polFields: { mRedNb: 0, mInd: 0, mReg: null, mRegT: null, mWeary: 0, mNuke: null, mCol: 0, mPushT: null },
    reset() { state = fresh(); shareOf = new Map(); topIds = new Set(); twSeen = new Set(); },
    serialize: () => state,
    deserialize(o) { state = Object.assign(fresh(), o || {}); if (!o) state.seeded = false; },
    month() { for (const P of ST.alive()) updateRegime(P); },
    tick, polTick, warTick, legit, cohesion, tension, faultCells, faultText, strength, tradeV, warParts, drive, treatyRate, polSlow, slow, plans, act,
    on: { secession({ fault }) { if (fault === 'decolon') state.decol++; } },
    // the API other pillars use (States.ext.get('modern'))
    ideologyAffinity, affinity: ideologyAffinity, deterrence, regimeOf,
    nationalism: (P, d) => 1 + 1.2 * state.natAge + 0.3 * il(P, 'schooling'), // identity: multiplier on a subject people's national awakening
    regimeScores, industry: P => (P && P.mInd) || 0, nationalismAge: () => state.natAge, isNuclear: P => !!P && P.mNuke != null, REGIMES,
    check() {
      const bad = [];
      for (const P of ST.alive()) {
        if (!Number.isFinite(P.mInd) || P.mInd < 0 || P.mInd > 1) bad.push(`P${P.id} mInd ${P.mInd}`);
        if (!Number.isFinite(P.mWeary)) bad.push(`P${P.id} mWeary ${P.mWeary}`);
        if (P.mReg != null && !REGIMES[P.mReg]) bad.push(`P${P.id} regime ${P.mReg}`);
      }
      if (!Number.isFinite(state.natAge)) bad.push('natAge NaN');
      return bad;
    },
    debugSummary() {
      const L = ST.alive(), ind = L.filter(P => P.mInd >= 0.1), reg = {}; for (const P of L) if (P.mReg) reg[P.mReg] = (reg[P.mReg] || 0) + 1;
      const mx = L.reduce((a, P) => Math.max(a, P.mInd || 0), 0);
      return `industrial ${ind.length} (max ${mx.toFixed(2)}), regimes ${Object.entries(reg).map(([k, v]) => k + ':' + v).join(' ') || '-'}, regime changes ${state.revs}, nuclear ${L.filter(P => P.mNuke != null).length}, nationalism age ${state.natAge.toFixed(2)}, decolonised ${state.decol}, total-war wars ${state.twLog.length}, inventions ${state.inv}` + (state.firstInd ? `, first industrial ${state.firstInd.name} ${Math.round(state.firstInd.t)}` : '') + (state.cold ? `, cold war ${state.cold.an}-${state.cold.bn}` : '');
    },
    ui: {
      chips: { socialQ: 'the social question', industry: 'industry', weariness: 'war weariness', ideology: 'ideology', deterrence: 'deterrence', decolon: 'colonial nationalism' },
      sections: [{ tab: 'ovr', html: overview }, { tab: 'wld', html: worldSection }],
      layers: [{ id: 'ideologies', label: 'Ideologies', paint, legend }],
      relTags, tip,
    },
  });
})();
