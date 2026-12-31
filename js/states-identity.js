// =====================================================================
// P7 + P10 — identity in motion (docs/state-phase-fantasies.md, fantasies 6, 7, 13, 14, 16, 28; docs/states-ext-api.md).
//  (a) Subject policy per people (P10): P.subPol { demeId: assimilate | autonomy | coerce } overrides the realm-wide policy
//      for one people (the core reads it through States.subPolOf). Each subject people has a loyalty, a national awakening
//      and co-opted elites (its nobility in office). They feed the ethnic fault line through P.subMul (a per-people factor
//      the core multiplies into that people's tension), legitimacy, cohesion and elite pressure.
//  (b) Ethnogenesis (fantasy 6): the stock of the ruling people on the realm's land is tracked by origin (the core reports
//      who joined the rulers in P.asmBy). When most of it is assimilated stock from several peoples, long enough, a new
//      people emerges named after the realm (a split of the ruling deme in sim.js, or the ruling deme renamed when it lives
//      almost wholly inside the realm), with the sources' ancestry and loanwords blended in.
//  (c) Reverse assimilation (fantasy 13): conquest elites who are a small minority either keep their ways (dual
//      administration: cohesion cost, asabiyya kept, absorption delayed) or adopt their subjects' (legitimacy, faster
//      absorption). The core's absorption reads P.absorbAt / P.absorbAge, set here from the policy and cultural prestige.
//  (d) Creole drift (fantasy 16): settlers far overseas drift from the metropole and build a grievance; a new fault line
//      'creole' carries them out, often as a new people.
//  (e) National awakening (fantasy 14): literacy and print, grievance, distinctness, numbers and a remembered state of
//      their own raise a subject people's awakening; it multiplies their tension and credits their liberation.
//  (f) Cultural spheres & prestige (fantasy 28): scripts spread from the states that had them; a state's sphere is the
//      culture whose script, words, institutions and faith it shares most, weighted by that centre's prestige. The most
//      prestigious state of a sphere holds a tribute order: lesser states of the sphere send nominal tribute (investiture
//      legitimacy for them, trade and standing for the centre). Replaces recognition's placeholder sphere.
// API: States.identity (see the bottom of this file).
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
  const age = t0 => t0 - S.t;
  const POLS = ['assimilate', 'autonomy', 'coerce'];
  const SPH0 = 100; // sphere ids from here on are cultures (100 + the script's root people); below, macro-regions (recognition's default)

  // ---- tuning ----
  const ETH_O = 0.5, ETH_SRC = 0.06, ETH_HOLD = 100, ETH_AGE = 200, ETH_GAP = 400; // ethnogenesis: original stock ≤ ETH_O, ≥2 sources ≥ ETH_SRC, for ETH_HOLD years
  const MIN_SHARE = 0.01; // peoples below this share of the realm get no record

  // module state: scripts by people { demeId: { r: root people, from: polity id that taught it, t } }, sphere names, a short log
  let state = { scr: {}, sphN: {}, log: [], n: { eth: 0, ren: 0, creole: 0, lib: 0, rev: 0 } };
  let seeded = false; // the first evaluation after an older save announces nothing

  // ---- deme lookup (S.deme is a linear search) ----
  let dmT = -1, dm = new Map();
  const D = id => { if (dmT !== E.stT) { dmT = E.stT; dm = new Map(); for (const d of S.alive()) dm.set(d.id, d); } return dm.get(id) || null; };
  const lmA = c => S.landmassArea ? S.landmassArea(c) : 0;
  const lvD = (d, k) => d && d.techs ? d.techs.level(k) : 0;
  const faithOf = P => { const fm = ST.ext.get('faiths'); if (fm && typeof fm.faithOf === 'function') { try { const f = fm.faithOf(P); if (f != null) return f; } catch (e) {} } const R = D(P.deme); return R ? R.belief || 'none' : 'none'; };
  const nationalism = (P, d) => { const mo = ST.ext.get('modern'); if (mo && typeof mo.nationalism === 'function') { try { const v = +mo.nationalism(P, d); if (Number.isFinite(v) && v > 0) return v; } catch (e) {} } return 1; };

  // =================================================================
  // (a) per-people records: loyalty, awakening, co-opted elites
  // =================================================================
  const polOf = (P, d) => (P.subPol && P.subPol[d]) || P.policy.subjects;
  let stateful = {}; // per people: 2 = rules a state now, 1 = once ruled one (refreshed each slow tick)
  function peoples(P, dtY) {
    const R = D(P.deme); if (!R) return;
    const st = P.idStat = {}; let Rloc = 0;
    const Rd = R.dens, pop = F.pop, dom = F.dom, asg = F.assim, bur = F.burden;
    for (const c of P.cl) {
      const v = pop[c]; if (v <= 0) continue;
      const d = dom[c]; let x = st[d]; if (!x) x = st[d] = { v: 0, as: 0, bu: 0 };
      x.v += v; x.as += v * asg[c]; x.bu += v * bur[c];
      Rloc += Rd[c];
    }
    P.idRloc = Rloc;
    // (b) the ruling stock by origin
    const g = P.idg; const inflow = P.asmBy || {}; let m = 0; for (const k in inflow) m += inflow[k];
    if (Rloc > 0) {
      const keep = clamp((Rloc - m) / Rloc, 0, 1);
      g.o *= keep; for (const k in g.s) { g.s[k] *= keep; if (g.s[k] < 0.002) delete g.s[k]; }
      for (const k in inflow) g.s[k] = (g.s[k] || 0) + inflow[k] / Rloc;
      let tot = g.o; for (const k in g.s) tot += g.s[k]; if (tot > 0) { g.o /= tot; for (const k in g.s) g.s[k] /= tot; }
    }
    P.asmBy = {};
    // (a) subject peoples
    const peo = P.idPeo, rb = R.belief || 'none', nat0 = P.legit - 0.5;
    let cs = 0;
    for (const k in peo) if (!st[k] || st[k].v < MIN_SHARE * P.pop || +k === P.deme) delete peo[k];
    const mul = P.subMul = {};
    for (const k in st) {
      const d = +k; if (d === P.deme) continue;
      const x = st[k], share = x.v / Math.max(1, P.pop); if (share < MIN_SHARE) continue;
      const Y = D(d); if (!Y) continue;
      const asm = x.as / x.v, bu = x.bu / x.v, pol = polOf(P, d);
      let p = peo[k];
      // targets
      const eT = pol === 'autonomy' ? 0.55 : pol === 'assimilate' ? 0.2 + 0.35 * asm : 0.05;
      const dist = clamp(ST.cultDist(P.deme, d) + ((Y.belief || 'none') !== rb ? 0.1 : 0), 0, 1);
      const lit = 0.55 * lvD(Y, 'writing') + 0.45 * Math.max(lvD(Y, 'printing'), (P.inst && P.inst.printing) || 0);
      const num = clamp(share / 0.15, 0, 1) * clamp((Math.log10(Math.max(1, x.v)) - 4) / 2, 0, 1);
      const mem = stateful[d] === 2 ? 0.2 : stateful[d] === 1 ? 0.12 : 0;
      if (!p) { p = peo[k] = { l: 0.5, a: 0, e: eT * 0.5, t: S.t, fresh: true }; }
      const polL = pol === 'autonomy' ? 0.15 : pol === 'coerce' ? -0.25 : -0.05 + 0.15 * asm;
      const lT = clamp(0.45 + polL + 0.25 * p.e + 0.3 * nat0 + ((Y.belief || 'none') === rb ? 0.08 : -0.06) - 1.2 * Math.max(0, bu - 0.12) - 0.3 * p.a + 0.08 * clamp(age(p.t) / 300, 0, 1) - (Y.lineage !== P.lineage ? 0.05 : 0), 0.02, 0.98);
      const aT = clamp(dist * (0.08 + 0.4 * lit + 0.3 * (1 - p.l) + mem) * (0.4 + 0.6 * num) * (1 - 0.5 * asm) * nationalism(P, d), 0, 1);
      if (p.fresh) { p.l = lT; p.a = aT * 0.6; delete p.fresh; }
      p.l += (lT - p.l) * Math.min(1, dtY / 30);
      p.a += (aT - p.a) * Math.min(1, dtY / (aT > p.a ? 120 : 250));
      p.e += (eT - p.e) * Math.min(1, dtY / (eT > p.e ? 120 : 60));
      p.s = share; p.as = asm;
      cs += share * p.e;
      mul[k] = (1 - 0.45 * p.e) * (0.6 + 1.6 * p.a) * (1.25 - 0.5 * p.l) * (P.idRuleNow === 'adopt' ? 0.75 : 1);
    }
    P.idCo = cs;
    // co-opted nobles crowd the court: more aspirants for the same offices (Turchin's elite overproduction)
    if (cs > 0) P.elite = clamp(P.elite + dtY * 0.002 * cs * (1 - P.elite), 0, 1);
  }

  // (d) creole drift: the rulers' own people settled far overseas (or very far overland) drift from the metropole (slow tick)
  const isSettlerCell = (P, c, R, lm0) => { if (c === P.cap || !(R.dens[c] > 0.3 * F.pop[c])) return 0; const over = lmA(c) !== lm0; if (!over && Math.abs(W.lat[c] - W.lat[P.cap]) < 20 && Math.abs(W.lon[c] - W.lon[P.cap]) < 20) return 0; const dg = ST.d2deg(c, P.cap); return (over && dg > 6) || dg > 30 ? dg * (over ? 1 : 0.5) : 0; };
  function creole(P, dtY) {
    const R = D(P.deme), cr = P.idCre; if (!R || !cr) return;
    let sett = 0, settC = 0, settBu = 0, settDeg = 0, setPop = 0; const lm0 = lmA(P.cap);
    if (P.kind !== 'nomad') for (const c of P.cl) { const w = isSettlerCell(P, c, R, lm0); if (!w) continue; const r = R.dens[c]; sett += r; settC++; settBu += r * F.burden[c]; settDeg += r * w; setPop += F.pop[c]; }
    cr.n = sett; cr.share = setPop / Math.max(1, P.pop);
    if (sett > 2000 && settC >= 2) {
      const dF = clamp((settDeg / sett - 5) / 35, 0.15, 1), vic = ST.il ? ST.il(P, 'viceroys') : 0;
      cr.c = clamp(cr.c + dtY * (0.0035 * dF * (1 - 0.4 * vic) * (1 - cr.c) - 0.0004 * cr.c), 0, 1);
      const bu = settBu / sett, coerce = P.policy.subjects === 'coerce' ? 0.3 : 0;
      cr.g = clamp(cr.g + dtY * (0.004 * cr.c * (0.5 * dF + bu / 0.12 + coerce + (P.legit < 0.4 ? 0.4 : 0)) - 0.003 * cr.g), 0, 1.5);
    } else { cr.c *= Math.pow(0.996, dtY); cr.g *= Math.pow(0.99, dtY); }
  }

  // =================================================================
  // (c) reverse assimilation: conquest elites who are a small minority
  // =================================================================
  // a culture's standing (0 … ~2): letters, statecraft, institutions its people know
  const cultPrestige = d => d ? lvD(d, 'writing') + 0.5 * lvD(d, 'states') + 0.3 * lvD(d, 'religion') + 0.08 * ['lawcode', 'bureaucracy', 'census', 'coinage', 'salvation', 'printing'].reduce((a, k) => a + lvD(d, k), 0) : 0;
  function topSubject(P) { let md = null, mv = 0; for (const k in P.comp) { if (+k === P.deme) continue; if (P.comp[k] > mv) { mv = P.comp[k]; md = +k; } } return md; }
  const isConqElite = P => (P.conquestBy || P.idNom) && (P.rulerShare || 1) < 0.4 && P.kind !== 'nomad';
  function ruleFor(P) {
    if (!isConqElite(P)) { P.idRuleNow = null; P.absorbAt = undefined; P.absorbAge = undefined; return; }
    const R = D(P.deme), Y = D(topSubject(P));
    const gap = cultPrestige(Y) - cultPrestige(R); // > 0: the subjects' culture carries more prestige
    let r = P.idRule;
    if (r !== 'keep' && r !== 'adopt') r = gap > 0.2 || (P.legit < 0.35 && gap > -0.2) ? 'adopt' : 'keep';
    P.idRuleNow = r; P.idGap = gap;
    const g = clamp(gap, -1, 1.5);
    if (r === 'keep') { P.absorbAt = clamp(0.1 + 0.06 * g, 0.04, 0.2); P.absorbAge = 300; }
    else { P.absorbAt = clamp(0.4 + 0.1 * g, 0.3, 0.55); P.absorbAge = Math.round(clamp(60 - 20 * g, 30, 100)); }
  }

  // =================================================================
  // (b) ethnogenesis
  // =================================================================
  function ethProgress(P) {
    const g = P.idg; if (!g) return { p: 0, src: [] };
    const src = Object.entries(g.s).filter(([k, v]) => v >= 0.02).sort((a, b) => b[1] - a[1]);
    const big = src.filter(([k, v]) => v >= ETH_SRC).length;
    const fusion = src.length && src[0][1] >= 0.3 ? Math.min(1, (1 - g.o) / 0.6) : 0; // rulers and one large people fused (o ≤ 0.4)
    return { p: Math.max(Math.min((1 - g.o) / (1 - ETH_O), big / 2), fusion), src, o: g.o };
  }
  const plain = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  function ethnoName(P) {
    const used = new Set(S.alive().filter(d => d.ethno).map(d => plain(d.ethno)));
    for (const n of [P.base, P.capName, P.name]) if (n && !used.has(plain(n)) && String(n).length <= 14) return n;
    return null;
  }
  // a new people for the realm P from the ruling people R living on `cells`; src: { demeId: share of the stock }
  function newPeople(P, cells, src, how) {
    const R = D(P.deme); if (!R || !R.alive || !S.splitOff) return null;
    const name = ethnoName(P); if (!name) return null;
    let inside = 0; for (const c of P.cl) inside += R.dens[c];
    const oldName = R.name;
    let N = null, renamed = false;
    if (how !== 'creole' && inside >= 0.85 * R.total) { N = R; renamed = true; } // the ruling people lives almost wholly inside the realm: it takes the realm's name
    else {
      const cs = cells.filter(c => R.dens[c] > 0);
      if (!cs.length) return null;
      N = S.splitOff(R, cs, 'ethnogenesis'); if (!N) return null;
      N.splitT = S.t; N.kDirty = true;
      try { if (typeof Lang !== 'undefined') { Lang.shift(N, R); for (const k in src) { const Y = D(+k); if (Y) for (let i = 0; i < 4; i++) Lang.contact(Y, N, Math.min(1, src[k] * 3)); } } } catch (e) {}
      if (state.scr[R.id]) state.scr[N.id] = Object.assign({}, state.scr[R.id]);
    }
    // the sources' ancestry: R carries them already, thinly spread over all its people; the new people carries the local mix
    if (S.blendDeme) for (const k in src) { const Y = D(+k); if (Y && Y !== N && src[k] > 0.01) try { S.blendDeme(N, Y, Math.min(0.4, src[k] * (renamed ? 0.3 : 0.6)), 0.5); } catch (e) {} }
    if (!N.customName) { N.ethno = name; N.tag = null; if (S.renameDeme) S.renameDeme(N); }
    if (!renamed) for (const Q of ST.alive()) if (Q.deme === R.id && Q.cl.length && cells.includes(Q.cap)) Q.deme = N.id; // P and any polity seated in the same land
    P.deme = N.id;
    return { N, R, renamed, oldName, name };
  }
  function forge(P, paid) {
    const pr = ethProgress(P);
    const src = {}; for (const [k, v] of pr.src) src[k] = v;
    const cells = P.cl.filter(c => F.own[c] === P.id);
    const res = newPeople(P, cells, src, 'forge'); if (!res) return false;
    const names = pr.src.slice(0, 3).map(([k]) => { const Y = D(+k); return Y ? Y.name : null; }).filter(Boolean);
    P.idEth = { t: S.t, deme: res.N.id, name: res.name, from: res.R.id, how: res.renamed ? 'rename' : 'split', paid: !!paid };
    P.idg = { o: 1, s: {}, since: null };
    state.n[res.renamed ? 'ren' : 'eth']++;
    state.log.push({ t: S.t, pid: P.id, p: P.name, n: res.name, how: P.idEth.how }); if (state.log.length > 40) state.log.shift();
    const mine = P.id === E.playerId;
    ST.chron(P, names.length
      ? T('A new people is born: under {p}, {r} and the {l} they absorbed have become one people, the {n}.', { p: ST.the(P), r: res.oldName, l: names.join(T(', ')), n: ST.zhN(res.name) })
      : T('A new people is born: the subjects and rulers of {p} have become one people, the {n}.', { p: ST.the(P), n: ST.zhN(res.name) }), { icon: '🧬', key: mine, big: mine || P.kind === 'empire', world: P.kind === 'empire' });
    ST.ext.event('ethnogenesis', { P, d: res.N, from: res.R, how: P.idEth.how });
    return true;
  }
  function ethCheck(P) {
    if (P.kind === 'nomad' || age(P.born) < ETH_AGE || (P.cells < 10 && P.pop < 1e6)) { if (P.idg) P.idg.since = null; return; }
    if (P.idEth && (age(P.idEth.t) < ETH_GAP || P.idEth.deme === P.deme)) return; // a forged people goes on absorbing under its own name
    const pr = ethProgress(P), g = P.idg;
    if (pr.p >= 1) { if (g.since == null) g.since = S.t; else if (age(g.since) >= ETH_HOLD) forge(P, false); }
    else if (pr.p < 0.9) g.since = null;
  }

  // =================================================================
  // (f) scripts, prestige, cultural spheres, the tribute order (slow)
  // =================================================================
  function scripts() {
    const lit = S.alive().filter(d => !state.scr[d.id] && lvD(d, 'writing') >= 0.5).sort((a, b) => ((b.techT && b.techT.writing) || 0) - ((a.techT && a.techT.writing) || 0));
    for (const d of lit) {
      if (d.splitFrom && state.scr[d.splitFrom]) { state.scr[d.id] = Object.assign({}, state.scr[d.splitFrom]); continue; }
      let best = null, bw = 0.04;
      for (const Q of ST.alive()) {
        const s = state.scr[Q.deme]; if (!s || Q.deme === d.id) continue;
        const dl = W.lat[Q.cap] - d.lat, dn = ((W.lon[Q.cap] - d.lon + 540) % 360 - 180) * Math.cos(d.lat * Math.PI / 180), dd = Math.sqrt(dl * dl + dn * dn);
        if (dd > 35) continue;
        const w = (0.1 + (Q.prestige || 0)) / (1 + dd / 10); if (w > bw) { bw = w; best = Q; }
      }
      if (best) state.scr[d.id] = { r: state.scr[best.deme].r, from: best.id, t: S.t };
      else { state.scr[d.id] = { r: d.id, from: 0, t: S.t }; }
      const s = state.scr[d.id]; if (!state.sphN[SPH0 + s.r]) { const Q = best || ST.alive().filter(x => x.deme === d.id).sort((a, b) => b.pop - a.pop)[0]; state.sphN[SPH0 + s.r] = Q ? Q.base || Q.name : (d.ethno || d.name); }
    }
  }
  const rootOf = P => { const s = state.scr[P.deme]; return s ? s.r : null; };
  function prestige(P, dtY) {
    const R = D(P.deme);
    let inst = 0; for (const k in P.inst || {}) if (P.inst[k] >= 0.5) inst++;
    const dest = P.dest ? Object.keys(P.dest).length : 0;
    const t = 0.3 * clamp((Math.log10(Math.max(1, P.pop)) - 5) / 2.5, 0, 1) + 0.15 * clamp(inst / 10, 0, 1) + 0.12 * clamp(age(P.born) / 600, 0, 1)
      + 0.1 * P.legit + 0.1 * Math.min(1, P.glory || 0) + 0.1 * lvD(R, 'writing') + 0.05 * Math.min(4, dest) / 4 + 0.08 * Math.min(1, (P.idTribN || 0) / 3) + (P.kind === 'empire' ? 0.05 : 0) - (P.kind === 'nomad' ? 0.1 : 0);
    P.prestige = (P.prestige || 0) + (clamp(t, 0, 1.2) - (P.prestige || 0)) * Math.min(1, dtY / 80);
  }
  const langCache = new Map(), rootCache = new Map();
  const rootsOf = l => { let r = rootCache.get(l); if (!r) { r = Lang.SEMS.map(s => JSON.stringify(l.roots[s])); rootCache.set(l, r); } return r; };
  // how close two states' languages of government are (Lang.speechOf: a 1950 France and West Germany share a ruling
  // people but not a language); shared cognates count half when sound change has made the words differ (Lang.similarity)
  function langSim(C, Q) {
    if (typeof Lang === 'undefined' || !Lang.L) return C.deme === Q.deme ? 1 : 0;
    const la = Lang.speechOf ? Lang.speechOf(C) : Lang.L.langs[Lang.L.deme[C.deme]], lb = Lang.speechOf ? Lang.speechOf(Q) : Lang.L.langs[Lang.L.deme[Q.deme]];
    if (!la || !lb) return C.deme === Q.deme ? 1 : 0;
    if (la === lb) return 1;
    const k = la.id < lb.id ? la.id + ':' + lb.id : lb.id + ':' + la.id; let v = langCache.get(k); if (v !== undefined) return v;
    if (Lang.similarity) v = Lang.similarity(la, lb);
    else { const ra = rootsOf(la), rb = rootsOf(lb); let n = 0; for (let i = 0; i < ra.length; i++) if (ra[i] === rb[i]) n++; v = n / ra.length; }
    langCache.set(k, v); return v;
  }
  function built(P) { const o = []; for (const k in P.inst || {}) if (P.inst[k] >= 0.5) o.push(k); return o; }
  // how much of C's culture Q uses (0 … 1): script, words, institutions, faith
  let fCache = new Map();
  const faithC = P => { let f = fCache.get(P.id); if (f === undefined) { f = faithOf(P); fCache.set(P.id, f); } return f; };
  function affinity(C, Q, bC) {
    const rc = rootOf(C), rq = rootOf(Q);
    let io = 0; if (bC.length) { let n = 0; for (const k of bC) if ((Q.inst && Q.inst[k] || 0) >= 0.5) n++; io = n / bC.length; }
    return 0.3 * (rc != null && rc === rq ? 1 : 0) + 0.25 * langSim(C, Q) + 0.25 * io + 0.2 * (faithC(C) === faithC(Q) ? 1 : 0);
  }
  function spheres(dtY) {
    langCache.clear(); rootCache.clear(); fCache = new Map();
    const L = ST.alive();
    for (const P of L) prestige(P, dtY);
    const cands = L.filter(P => P.kind !== 'nomad' && P.prestige > 0.25).sort((a, b) => b.prestige - a.prestige).slice(0, 14);
    const bI = new Map(cands.map(C => [C.id, built(C)]));
    const order = L.slice().sort((a, b) => b.prestige - a.prestige);
    const cen = {};
    for (const Q of order) {
      let best = Q, bv = Q.prestige * Q.prestige * 0.9;
      for (const C of cands) {
        if (C === Q || C.prestige <= Q.prestige) continue;
        const dd = ST.d2deg(C.cap, Q.cap); if (dd > 45) continue;
        const v = C.prestige * C.prestige * affinity(C, Q, bI.get(C.id)) / (1 + (dd / 12) * (dd / 12));
        if (v > bv * (Q.idSphC === C.id ? 0.8 : 1)) { bv = v; best = C; }
      }
      if (best !== Q && Q.idSphC !== best.id && Q.idSphC != null) { const cur = by(Q.idSphC); if (live(cur) && cur !== Q && cen[cur.id] !== undefined) { const dd = ST.d2deg(cur.cap, Q.cap); const v0 = cur.prestige * cur.prestige * affinity(cur, Q, bI.get(cur.id) || built(cur)) / (1 + (dd / 12) * (dd / 12)); if (v0 * 1.25 > bv) best = cur; } }
      cen[Q.id] = best.id;
      Q.idSphC = best.id;
      const C = best, r = rootOf(C);
      Q.idSph = C !== Q ? (C.idSph != null ? C.idSph : (r != null ? SPH0 + r : W.region[C.cap])) : (r != null ? SPH0 + r : W.region[Q.cap]);
    }
    // the tribute order: in each sphere the most prestigious realm receives nominal tribute from the lesser states near it
    const sp = new Map(); for (const P of L) { if (P.idSph == null) continue; let a = sp.get(P.idSph); if (!a) sp.set(P.idSph, a = []); a.push(P); }
    for (const P of L) { P.idTribN = 0; }
    for (const [id, M] of sp) {
      const C = M.filter(P => P.kind !== 'nomad').sort((a, b) => b.prestige - a.prestige)[0];
      for (const Q of M) {
        const was = Q.idTrib; Q.idTrib = null;
        if (!C || Q === C || M.length < 3 || id < SPH0) continue;
        const ok = Q.prestige < 0.6 * C.prestige && ST.strength(Q) < 0.6 * ST.strength(C) && !ST.atWar(Q.id, C.id) && !(Q.overlord && Q.overlord !== C.id) && ST.d2deg(C.cap, Q.cap) < 25;
        if (!ok) continue;
        if (Q.idTribPol === 'refuse') { if (ST.memory) ST.memory.addGrievance(C.id, Q.id, 0.04, 'tribute refused'); continue; }
        Q.idTrib = C.id; C.idTribN++;
        if (was !== C.id && seeded && (Q.id === E.playerId || C.id === E.playerId)) ST.chron(Q, T('Envoys of {q} bring tribute to the court of {c}: {q} takes its place in the {s} order.', { q: ST.the(Q), c: ST.the(C), s: sphereName(id) }), { icon: '🎁', key: true });
      }
    }
  }
  function sphereName(id) { if (id == null) return T('no sphere'); if (id >= SPH0) { const n = state.sphN[id]; return n ? T('the {p} world', { p: ST.zhN(n) }) : T('a cultural sphere'); } return T(W.REGIONS[id] || '?'); }

  // =================================================================
  // slow work: stateful peoples, ethnogenesis, mosaic, spheres
  // =================================================================
  function slowAll(dtY) {
    stateful = {}; for (const P of E.list) { const v = P.died === null ? 2 : 1; if ((stateful[P.deme] || 0) < v) stateful[P.deme] = v; }
    scripts();
    for (const P of ST.alive()) {
      ethCheck(P);
      creole(P, dtY);
      // a mosaic: many peoples, none of them a majority of the rulers' kind, held together
      const n = Object.keys(P.comp || {}).filter(k => +k !== P.deme && P.comp[k] >= 0.04 * P.pop).length;
      if (n >= 4 && (P.rulerShare || 1) < 0.6 && P.cohesion > 0.3) { if (P.idMos == null) P.idMos = S.t; } else P.idMos = null;
    }
    sphAcc += dtY; if (sphAcc >= 90 || !seeded) { spheres(sphAcc); sphAcc = 0; } // spheres move slowly: every other slow tick
    if (ST.recog && !sphSet) { sphSet = true; ST.recog.setSphere(P => P.idSph != null ? P.idSph : W.region[P.cap], sphereName); }
    seeded = true;
  }
  let sphSet = false, sphAcc = 0;

  // =================================================================
  // events
  // =================================================================
  const on = {
    founded({ P, parent }) {
      if (typeof HistoryIdentity !== 'undefined') HistoryIdentity.successor(P, parent);
    },
    kind({ P, from }) { if (from === 'nomad') P.idNom = true; },
    conquest({ winner, loser, how }) { if (how === 'dynasty' && loser) loser.idNom = !!(winner && winner.kind === 'nomad') || loser.idNom; },
    secession({ P, Q, fault, cells }) {
      if (fault === 'ethnic') {
        const p = P.idPeo && P.idPeo[Q.deme];
        if (p && p.a >= 0.4) {
          Q.idLib = { t: S.t, how: 'nation', from: P.id, deme: Q.deme, a: +p.a.toFixed(2) }; state.n.lib++;
          Q.legit = clamp(Q.legit + 0.15 * p.a, 0, 1); Q.asab = clamp(Q.asab + 0.1 * p.a, 0, 0.98);
          const Y = D(Q.deme);
          ST.chron(Q, T('Long stirring, the national awakening of the {y} has found its state: {q} breaks free of {p}.', { y: Y ? Y.name : T('subject peoples'), q: ST.the(Q), p: ST.the(P) }), { icon: '🔥', key: Q.id === E.playerId || P.id === E.playerId, big: p.a > 0.6, world: p.a > 0.6 });
        }
      } else if (fault === 'creole' || (fault === 'decolon' && Q.deme === P.deme)) { // the modern pillar's colonial fault line, when settlers lead it
        const cr = P.idCre || { c: 0, g: 0 };
        Q.idLib = { t: S.t, how: 'creole', from: P.id, deme: Q.deme, a: +cr.c.toFixed(2) }; state.n.creole++;
        Q.legit = clamp(Q.legit + 0.1, 0, 1);
        if (ST.memory) ST.memory.addGrievance(Q.id, P.id, 0.5 * cr.g, 'colonial rule');
        if (cr.c >= 0.5) { const res = newPeople(Q, cells, {}, 'creole'); if (res) { Q.idEth = { t: S.t, deme: res.N.id, name: res.name, from: res.R.id, how: 'creole' }; Q.idLib.deme = res.N.id; ST.chron(Q, T('Born overseas and long apart, the settlers of {q} no longer call themselves {r}: they are {n}.', { q: ST.the(Q), r: res.oldName, n: ST.zhN(res.name) }), { icon: '🧬', key: Q.id === E.playerId || P.id === E.playerId }); ST.ext.event('ethnogenesis', { P: Q, d: res.N, from: res.R, how: 'creole' }); } }
        cr.c *= 0.4; cr.g *= 0.3;
      }
    },
  };

  // =================================================================
  // paid acts: bring a people's nobles into office; proclaim one people
  // =================================================================
  function plans(P) {
    const out = [];
    const peo = P.idPeo || {};
    for (const k in peo) {
      const p = peo[k]; if (p.s < 0.03) continue;
      const pol = polOf(P, +k);
      const cost = ST.price(P, 9) * (0.6 + 1.4 * (1 - p.l)) * (0.6 + 2 * p.s) * (pol === 'autonomy' ? 0.7 : pol === 'coerce' ? 1.7 : 1) * (1 + p.a);
      out.push({ act: 'coopt', arg: +k, cost, reason: p.e >= 0.85 ? T('their nobles already fill the offices') : null });
    }
    const pr = ethProgress(P);
    if (pr.p >= 0.6 && P.kind !== 'nomad') {
      const reason = P.idEth && P.idEth.deme === P.deme ? T('the {n} were already forged here', { n: ST.zhN(P.idEth.name) }) : P.idEth && age(P.idEth.t) < ETH_GAP ? T('a people was proclaimed here {n} years ago', { n: Math.round(age(P.idEth.t)) }) : age(P.born) < 100 ? T('the realm is too young') : !ethnoName(P) ? T('the realm\'s name is already a people\'s name') : null;
      out.push({ act: 'forge', cost: ST.price(P, 30) * Math.pow(0.5 + 2 * (1 - Math.min(1, pr.p)), 2), reason });
    }
    return out;
  }
  function act(P, a, pln) {
    if (a === 'coopt') {
      const p = P.idPeo && P.idPeo[pln.arg]; if (!p) return;
      p.e = Math.min(0.95, p.e + 0.3); p.l = Math.min(0.98, p.l + 0.08);
      const Y = D(+pln.arg);
      ST.chron(P, T('Titles, offices and brides: the nobles of the {y} take their seats at the court of {p}.', { y: Y ? Y.name : '?', p: ST.the(P) }), { icon: '🎖', key: true });
    } else if (a === 'forge') forge(P, true);
  }

  // =================================================================
  // hooks into the core pressures
  // =================================================================
  function legit(P, L) {
    if (P.idCo) L.coopted = 0.06 * P.idCo;
    if (P.idRuleNow === 'adopt') L.nativeWays = 0.06 * (1 - (P.rulerShare || 1));
    else if (P.idRuleNow === 'keep') L.dualRule = -0.03 * (1 - (P.rulerShare || 1));
    if (P.idTrib) L.investiture = 0.03;
    if (P.idTribN) L.tributeOrder = Math.min(0.06, 0.015 * P.idTribN);
  }
  function cohesion(P, C) {
    if (P.idRuleNow === 'keep') C.dualAdmin = -0.07 * (1 - (P.rulerShare || 1));
    const peo = P.idPeo; if (!peo) return;
    let a = 0; for (const k in peo) a += (peo[k].s || 0) * peo[k].a; if (a > 0.005) C.awakening = -0.12 * a;
  }
  function asab(P, AP) {
    if (P.idRuleNow === 'keep') AP.dualAdmin = 0.0012 * P.asab;
    else if (P.idRuleNow === 'adopt') AP.nativeWays = -0.0015 * P.asab;
  }
  function tension(P, Tn) {
    const cr = P.idCre; if (!cr || cr.c < 0.05) return;
    const v = cr.c * (0.25 + cr.g) * Math.min(1, cr.share * 6) * 1.2 * (P.fx ? P.fx.detached : 1);
    if (v > 0.01) Tn.creole = v;
  }
  function faultCells(P, fault, cells) {
    if (fault !== 'creole') return undefined;
    const R = D(P.deme); if (!R) return [];
    const lm0 = lmA(P.cap);
    return cells.filter(c => isSettlerCell(P, c, R, lm0) > 0);
  }
  function faultText(P, Q, fault) { return fault === 'creole' ? T('The settlers of {c}, born overseas and long apart, declare themselves free of {p}: {q} is born.', { c: ST.zhN(Q.capName), p: ST.the(P), q: ST.the(Q) }) : undefined; }
  function tradeV(v, A, B) { return A.idTrib === B.id || B.idTrib === A.id ? v * 1.25 : v; }
  function aiPolicy(P, pol, init) {
    if (init) { P.subPol = {}; return; }
    // a millet bargain: a large, stirring people is left its own law; a small one of another lineage on a forward frontier is pressed
    const peo = P.idPeo || {};
    for (const k in peo) {
      const p = peo[k];
      if (p.s > 0.1 && p.a > 0.45 && pol.subjects !== 'autonomy' && Math.random() < 0.6) P.subPol[k] = 'autonomy';
      else if (P.subPol[k] && p.a < 0.25 && Math.random() < 0.5) delete P.subPol[k];
    }
  }
  function polTick(P, dtY) {
    if (!P.idg) P.idg = { o: 1, s: {}, since: null };
    if (!P.asmBy) P.asmBy = {};
    if (P.subPol) for (const k in P.subPol) if (!POLS.includes(P.subPol[k]) || P.subPol[k] === P.policy.subjects) delete P.subPol[k];
    // reverse assimilation done by the core: the ruling people changed to the subjects'
    if (P.idD0 != null && P.idD0 !== P.deme && P.idWasConq && !P.conquestBy && (!P.idEth || P.idEth.deme !== P.deme)) { P.idRev = { t: S.t, from: P.idD0, to: P.deme }; state.n.rev++; P.idg = { o: 1, s: {}, since: null }; }
    P.idD0 = P.deme; P.idWasConq = !!P.conquestBy;
    // the per-people census runs every fourth tick, staggered across polities (its cell loop is the module's main cost)
    P.idAcc = (P.idAcc || 0) + dtY;
    const plain = (P.rulerShare || 0) > 0.995 && !Object.keys(P.asmBy).length && !Object.keys(P.idPeo).length && P.idStat; // one people, nobody joining: nothing to count
    if (!plain && ((E.stT + P.id) % 4 === 0 || P.idAcc > 50 || !P.idStat)) { peoples(P, P.idAcc); P.idAcc = 0; } else if (plain) P.idAcc = 0;
    ruleFor(P);
  }

  // =================================================================
  // recognition
  // =================================================================
  if (ST.recog) {
    const R = ST.recog;
    R.destiny({ id: 'idForged', n: 'a forge of peoples', ic: '🧬', desc: 'many peoples went in; one came out, named after the realm', minAge: 100,
      score: P => P.idEth && P.idEth.deme === P.deme && P.idEth.how !== 'creole' ? 1 : 0.9 * ethProgress(P).p });
    R.destiny({ id: 'idMosaic', n: 'a mosaic empire', ic: '🧩', desc: 'many peoples, each with its own law and gods, held together for four centuries',
      score: P => P.idMos == null ? 0 : age(P.idMos) / 400 });
    R.destiny({ id: 'idMiddle', n: 'the middle kingdom', ic: '🏯', desc: 'its neighbours write its script and send tribute to its court',
      score: P => { if (!P.idSph || P.idSph < SPH0 || P.idSphC !== P.id) return 0; const m = ST.alive().filter(Q => Q !== P && Q.idSph === P.idSph).length; return Math.min(m / 3, (P.idTribN || 0) / 2); } });
    R.destiny({ id: 'idNation', n: 'a nation set free', ic: '🔥', desc: 'an awakened people threw off its rulers and holds its own state',
      score: P => P.idLib && P.idLib.how === 'nation' && P.deme === P.idLib.deme ? Math.min(1, age(P.idLib.t) / 50) : 0 });
    R.destiny({ id: 'idCreole', n: 'a colony come of age', ic: '🌎', desc: 'settlers born overseas broke with the mother country',
      score: P => P.idLib && P.idLib.how === 'creole' ? Math.min(1, age(P.idLib.t) / 50) : 0 });
    R.destiny({ id: 'idAbsorbed', n: 'a conquest house gone native', ic: '🗣', desc: 'its conquering house took the language and ways of its subjects, and ruled on',
      score: P => P.idRev && P.deme === P.idRev.to ? Math.min(1, age(P.idRev.t) / 30) : 0 });
    R.record({ id: 'idPeoples', n: 'Most peoples ruled', value: P => Object.keys(P.comp || {}).filter(k => P.comp[k] >= 0.02 * P.pop).length, fmt: v => T('{n} peoples', { n: v }), min: 6, text: 'World record: {p} rules more peoples than any realm before it ({v}).' });
  }

  // =================================================================
  // UI
  // =================================================================
  const POLI = { assimilate: '🗣', autonomy: '🏘', coerce: '⛓' };
  const POLN = { assimilate: 'Assimilate', autonomy: 'Autonomy', coerce: 'Coerce' };
  function subHTML(P, own) {
    const K = ST.uiKit, esc = K.esc, pct = K.pct;
    const peo = P.idPeo || {}; let h = '';
    const rows = Object.entries(peo).map(([k, p]) => ({ d: D(+k), k: +k, p })).filter(x => x.d && x.p.s >= MIN_SHARE).sort((a, b) => b.p.s - a.p.s).slice(0, 10);
    if (rows.length) {
      h += `<div class="lbl" data-tip="${esc(T('Each subject people can be ruled its own way. Loyalty follows the policy, their nobles in office, the burden they bear, legitimacy and shared faith. Awakening rises with letters and print, grievance, distinctness, numbers and the memory of a state of their own; it multiplies the tension along the ethnic fault line. Nobles in office calm a people but crowd the court.'))}">${T('Subject peoples ⓘ')}</div>`;
      h += `<table class="sttab"><tr><th>${T('People')}</th><th>${T('Share')}</th><th>${T('Policy')}</th><th>${T('Loyalty')}</th><th>${T('Awakening')}</th><th data-tip="${esc(T('Their nobility in office'))}">${T('Elites')}</th></tr>`;
      for (const { d, k, p } of rows) {
        const pol = polOf(P, k), over = !!(P.subPol && P.subPol[k]);
        const sel = own ? POLS.map(v => `<button class="mini${pol === v ? ' on' : ''}" data-xui="identity" data-k="pol" data-d="${k}" data-v="${v}" data-tip="${esc(T(POLN[v]))}">${POLI[v]}</button>`).join('') : `<span data-tip="${esc(T(POLN[pol]))}">${POLI[pol]}</span>`;
        h += `<tr><td>${esc(d.name)}${over ? '' : ' <span class="m">' + T('(realm)') + '</span>'}</td><td>${pct(p.s)}</td><td>${sel}</td><td data-tip="${pct(p.l)}">${K.bar(p.l, 'leg')}</td><td data-tip="${pct(p.a)}">${K.bar(p.a, 'war')}</td><td data-tip="${pct(p.e)}">${K.bar(p.e, 'coh')}</td></tr>`;
      }
      h += '</table>';
      if (own) {
        const pl = ST.ext.plans(P).filter(x => x.mod === 'identity' && x.act === 'coopt').sort((a, b) => (peo[b.arg] ? peo[b.arg].s : 0) - (peo[a.arg] ? peo[a.arg].s : 0)).slice(0, 4);
        for (const x of pl) { const Y = D(+x.arg); if (Y) h += K.tpButton(`data-xact="identity:coopt" data-arg="${x.arg}"`, T('🎖 Bring the {y} nobles into office', { y: esc(Y.name) }), x.cost, x.key, x.reason, T('Titles, offices and marriages for their nobility: their loyalty rises and their tension falls, but the court grows crowded (elite pressure). Cheap under autonomy and with a disloyal people; dear under coercion or once they are stirring.')); }
      }
    }
    // the ruling stock
    const pr = ethProgress(P), R = D(P.deme);
    if (R && P.idg) {
      h += `<div class="lbl" data-tip="${esc(T('Where the ruling people on your land came from. When most of it is assimilated stock from several peoples, for a century, a new people emerges named after the realm.'))}">${T('The making of a people ⓘ')}</div>`;
      h += `<div class="small">${DETm(T('{r} on the realm\'s land: {o} old stock', { r: esc(R.name), o: pct(P.idg.o) }), pr.src.length > 0 && pr.src.slice(0, 4).map(([k, v]) => { const Y = D(+k); return esc(Y ? Y.name : T('peoples now gone')) + ' ' + pct(v); }).join(', '))}</div>`;
      if (P.idEth) h += `<div class="small">🧬 ${T('The {n} were born here, {t}.', { n: esc(ST.zhN(P.idEth.name)), t: K.when(P.idEth.t) })}</div>`;
      else h += K.meter(T('Towards a new people'), Math.min(1, pr.p), 'trade', T('Old stock at most half with two peoples each a twentieth of it, or under two fifths with one people fused in, held for a century.'), DETm(pct(Math.min(1, pr.p)), P.idg.since != null && T('{n} years held', { n: Math.round(age(P.idg.since)) })));
      if (own) { const x = ST.ext.plans(P).find(y => y.mod === 'identity' && y.act === 'forge'); if (x) h += K.tpButton('data-xact="identity:forge"', T('🧬 Proclaim one people'), x.cost, x.key, x.reason, T('Proclaim the realm\'s peoples one people under its name now. Cheap when the mixing is nearly done; dear while the old stock still dominates.')); }
    }
    // conquest elites
    if (isConqElite(P) || (P.idRule && P.idRule !== 'auto' && (P.rulerShare || 1) < 0.45)) {
      const cur = P.idRule || 'auto', now = P.idRuleNow;
      h += `<div class="lbl" data-tip="${esc(T('Your rulers are a small conquering minority. Keeping your own ways (a dual administration) preserves the solidarity of the conquerors but strains cohesion; adopting the subjects\' ways wins legitimacy, and the rulers soon become the people they rule.'))}">${T('Conquerors among their subjects ⓘ')}</div>`;
      const B = [['auto', T('Let the court decide')], ['keep', T('🏹 Keep our ways')], ['adopt', T('📜 Adopt their ways')]];
      h += '<div class="seg small">' + B.map(([v, n]) => own ? `<button class="${cur === v ? 'on' : ''}" data-xui="identity" data-k="rule" data-v="${v}">${n}</button>` : (cur === v ? `<span>${n}</span>` : '')).join('') + '</div>';
      const rule = now === 'adopt' ? T('The court speaks the subjects\' language; the conquerors will be absorbed once they are under {x} of the realm and their house is {y} years old.', { x: pct(P.absorbAt || 0), y: P.absorbAge || 0 }) : T('A dual administration: two laws, two languages; the conquerors are absorbed only below {x} of the realm.', { x: pct(P.absorbAt || 0) });
      const stop = rule.endsWith('.') ? '.' : '';
      h += `<div class="small m">${DETm(stop ? rule.slice(0, -1) : rule, P.idGap != null && (P.idGap > 0 ? T('their culture carries more prestige') : T('ours carries more prestige')))}${stop}</div>`;
    }
    if (P.idRev) h += `<div class="small">🗣 ${T('The conquering house took its subjects\' ways {t}.', { t: K.when(P.idRev.t) })}</div>`;
    // creole drift
    const cr = P.idCre;
    if (cr && (cr.c > 0.03 || cr.n > 2000)) {
      h += `<div class="lbl" data-tip="${esc(T('Settlers of your people far overseas drift apart: born there, ruled from afar, taxed for the metropole. Their grievance opens a new fault line.'))}">${T('Settlers overseas ⓘ')}</div>`;
      h += K.meter(T('Creole drift'), cr.c, 'trade', T('How far the settlers see themselves as a people apart.'), DETm(pct(cr.c), K.fmtPop(cr.n)));
      h += K.meter(T('Settler grievance'), clamp(cr.g, 0, 1), 'war', T('Taxes and neglect felt by the settlers; it fades under a light hand.'));
    }
    if (P.idLib) h += `<div class="small">${P.idLib.how === 'creole' ? '🌎 ' + T('Born of a settler colony that broke away, {t}.', { t: K.when(P.idLib.t) }) : '🔥 ' + T('Born of a national awakening, {t}.', { t: K.when(P.idLib.t) })}</div>`;
    return h;
  }
  function relSection(P, own) {
    const K = ST.uiKit, esc = K.esc;
    if (P.idSph == null) return '';
    const C = by(P.idSphC);
    let h = `<div class="lbl" data-tip="${esc(T('A cultural sphere is the world whose script, words, institutions and faith a state shares most, weighted by the prestige of its centre. Lesser states of a sphere send nominal tribute to its most prestigious court: investiture for them, trade and standing for it.'))}">${T('Cultural sphere ⓘ')}</div>`;
    h += `<div class="small">${DETm(esc(sphereName(P.idSph)), C && C !== P ? T('centre: {c}', { c: esc(C.name) }) : P.idSph >= SPH0 && T('your court is a centre'), T('prestige {x}', { x: Math.round((P.prestige || 0) * 100) }))}</div>`;
    if (P.idTrib) { const Q = by(P.idTrib); h += `<div class="small">🎁 ${T('Sends tribute missions to {c}', { c: esc(Q ? Q.name : '?') })}</div>`; }
    if (P.idTribN) h += `<div class="small">🏯 ${T('{n} courts send tribute', { n: P.idTribN })}</div>`;
    if (own) { const cur = P.idTribPol || 'auto'; h += '<div class="seg small">' + [['auto', T('🎁 Send tribute when due')], ['refuse', T('✋ Refuse tribute')]].map(([v, n]) => `<button class="${cur === v ? 'on' : ''}" data-xui="identity" data-k="trib" data-v="${v}">${n}</button>`).join('') + '</div>'; }
    return h;
  }
  function worldSection() {
    const K = ST.uiKit, esc = K.esc;
    const sp = new Map(); for (const P of ST.alive()) { if (P.idSph == null || P.idSph < SPH0) continue; let a = sp.get(P.idSph); if (!a) sp.set(P.idSph, a = []); a.push(P); }
    let h = `<div class="lbl" data-tip="${esc(T('Cultures whose script, words, institutions and faith their neighbours use, by the prestige of their centre.'))}">${T('Cultural spheres ⓘ')}</div>`;
    const list = [...sp.entries()].sort((a, b) => b[1].length - a[1].length).slice(0, 8);
    if (!list.length) h += `<div class="small m">${T('No culture yet draws others into its orbit.')}</div>`;
    for (const [id, M] of list) { const C = M.slice().sort((a, b) => b.prestige - a.prestige)[0]; const tr = M.filter(P => P.idTrib).length; h += `<div class="small">🏯 ${DETm(`<b>${esc(sphereName(id))}</b>`, T('centre: {c}', { c: `<span data-pid="${C.id}">${esc(C.name)}</span>` }), T('{n} states', { n: M.length }), tr > 0 && T('{n} tributaries', { n: tr }))}</div>`; }
    const top = ST.alive().slice().sort((a, b) => (b.prestige || 0) - (a.prestige || 0)).slice(0, 5);
    if (top.length) h += `<div class="small m">${T('Most prestigious courts:')} ${top.map(P => `<span data-pid="${P.id}">${esc(P.name)}</span> ${Math.round((P.prestige || 0) * 100)}`).join(', ')}</div>`;
    if (state.log.length) h += `<div class="small m">${T('Peoples forged:')} ${state.log.slice(-5).reverse().map(x => esc(ST.zhN(x.n)) + ' (' + K.when(x.t) + ')').join(', ')}</div>`;
    return h;
  }
  const hue = id => { const h = (id * 137.508) % 360, s = 0.55, l = 0.55; const f = n => { const k = (n + h / 30) % 12, a = s * Math.min(l, 1 - l); return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); }; return [f(0), f(8), f(4)]; };
  function paintSph(data) {
    const info = {}; for (const P of ST.alive()) info[P.id] = P;
    for (const c of W.landIdx) {
      const P = info[F.own[c]]; if (!P || P.idSph == null) continue;
      const col = P.idSph >= SPH0 ? hue(P.idSph) : [150, 150, 160], j = c * 4;
      data[j] = col[0]; data[j + 1] = col[1]; data[j + 2] = col[2];
      data[j + 3] = P.idSph < SPH0 ? 50 : P.idSphC === P.id ? 230 : P.idTrib ? 165 : 115;
    }
  }
  function paintNat(data) {
    const info = {}; for (const P of ST.alive()) info[P.id] = P;
    for (const c of W.landIdx) {
      const P = info[F.own[c]]; if (!P) continue; const j = c * 4, d = F.dom[c];
      if (d === P.deme) { data[j] = 120; data[j + 1] = 130; data[j + 2] = 150; data[j + 3] = 45; continue; }
      const p = P.idPeo && P.idPeo[d]; if (!p) continue;
      const a = clamp(p.a, 0, 1), l = clamp(p.l, 0, 1);
      data[j] = 80 + 170 * a; data[j + 1] = 90 + 140 * l * (1 - a); data[j + 2] = 70 + 60 * (1 - a); data[j + 3] = 120 + 110 * Math.max(a, 1 - l);
    }
  }
  function tip(c, layer) {
    const P = by(F.own[c]); if (!live(P)) return '';
    if (layer === 'idsph' && P.idSph != null) { const C = by(P.idSphC); return DETm(T('Sphere: {s}', { s: ST.uiKit.esc(sphereName(P.idSph)) }), !!C && C !== P && T('centre: {c}', { c: ST.uiKit.esc(C.name) })); }
    if (layer === 'idnat') { const p = P.idPeo && P.idPeo[F.dom[c]], Y = D(F.dom[c]); if (p && Y) return T('{y}: loyalty {l}, awakening {a}, nobles in office {e}', { y: ST.uiKit.esc(Y.name), l: ST.uiKit.pct(p.l), a: ST.uiKit.pct(p.a), e: ST.uiKit.pct(p.e) }); }
    return '';
  }
  function click(ds, P) {
    if (!live(P) || P.id !== E.playerId) return;
    if (ds.k === 'pol' && POLS.includes(ds.v)) { P.subPol = P.subPol || {}; if (ds.v === P.policy.subjects) delete P.subPol[ds.d]; else P.subPol[ds.d] = ds.v; }
    else if (ds.k === 'rule' && ['auto', 'keep', 'adopt'].includes(ds.v)) P.idRule = ds.v;
    else if (ds.k === 'trib' && ['auto', 'refuse'].includes(ds.v)) P.idTribPol = ds.v;
    E.ver++;
  }

  ST.ext.register('identity', {
    order: 45,
    polFields: {
      subPol: () => ({}), idPeo: () => ({}), idRule: 'auto', idg: () => ({ o: 1, s: {}, since: null }), idEth: null, idCre: () => ({ c: 0, g: 0, n: 0, share: 0 }),
      prestige: 0, idSph: null, idSphC: null, idTrib: null, idTribN: 0, idTribPol: 'auto', idMos: null, idLib: null, idRev: null, idNom: false, idD0: null, idWasConq: false,
    },
    transient: ['asmBy', 'subMul', 'absorbAt', 'absorbAge', 'idStat', 'idRuleNow', 'idGap', 'idCo', 'idRloc', 'idAcc'],
    reset() { state = { scr: {}, sphN: {}, log: [], n: { eth: 0, ren: 0, creole: 0, lib: 0, rev: 0 } }; seeded = false; stateful = {}; dmT = -1; },
    serialize: () => Object.assign({}, state, { seeded }),
    deserialize(o) { if (!o) return; state = { scr: o.scr || {}, sphN: o.sphN || {}, log: o.log || [], n: Object.assign({ eth: 0, ren: 0, creole: 0, lib: 0, rev: 0 }, o.n || {}) }; seeded = !!o.seeded; },
    init() { for (const P of E.list) if (!P.asmBy) P.asmBy = {}; },
    polTick, legit, cohesion, asab, tension, faultCells, faultText, tradeV, aiPolicy, plans, act, on,
    slow: slowAll,
    check() {
      const bad = [];
      for (const P of ST.alive()) {
        for (const k in P.subPol || {}) if (!POLS.includes(P.subPol[k])) bad.push('P' + P.id + ' subPol ' + k + '=' + P.subPol[k]);
        for (const k in P.idPeo || {}) { const p = P.idPeo[k]; if (![p.l, p.a, p.e].every(Number.isFinite)) bad.push('P' + P.id + ' idPeo ' + k + ' not finite'); }
        if (!Number.isFinite(P.prestige)) bad.push('P' + P.id + ' prestige ' + P.prestige);
        if (P.idg && !(P.idg.o >= 0 && P.idg.o <= 1.0001)) bad.push('P' + P.id + ' idg.o ' + P.idg.o);
        if (P.idCre && !Number.isFinite(P.idCre.c + P.idCre.g)) bad.push('P' + P.id + ' creole not finite');
      }
      return bad;
    },
    debugSummary() {
      const L = ST.alive(); let np = 0, aw = 0, awMax = 0, lo = 0, ov = 0, el = 0, cr = 0, crMax = 0, crT = 0;
      for (const P of L) { for (const k in P.idPeo || {}) { const p = P.idPeo[k]; np++; aw += p.a; awMax = Math.max(awMax, p.a); lo += p.l; } ov += Object.keys(P.subPol || {}).length; if (isConqElite(P)) el++; if (P.idCre) { cr += P.idCre.c > 0.05 ? 1 : 0; crMax = Math.max(crMax, P.idCre.c); crT = Math.max(crT, (P.tension && P.tension.creole) || 0); } }
      const sph = new Set(L.filter(P => P.idSph >= SPH0).map(P => P.idSph)).size, trib = L.filter(P => P.idTrib).length;
      const minO = L.reduce((m, P) => Math.min(m, P.idg ? P.idg.o : 1), 1);
      return `peoples ${np} (loyalty ${(lo / Math.max(1, np)).toFixed(2)}, awakening ${(aw / Math.max(1, np)).toFixed(2)} max ${awMax.toFixed(2)}), overrides ${ov}; ethnogenesis ${state.n.eth} split + ${state.n.ren} renamed, min old stock ${minO.toFixed(2)}; conquest elites ${el}, reverse-assimilated ${state.n.rev}; creole drifting ${cr} (max ${crMax.toFixed(2)}, tension ${crT.toFixed(2)}), creole states ${state.n.creole}, liberations ${state.n.lib}; spheres ${sph}, tributaries ${trib}, scripts ${new Set(Object.values(state.scr).map(s => s.r)).size}`;
    },
    ui: {
      sections: [{ tab: 'sub', html: subHTML }, { tab: 'for', html: relSection }, { tab: 'wld', html: () => worldSection(), wire: (P, own, el) => el.querySelectorAll('[data-pid]').forEach(s => { s.style.cursor = 'pointer'; s.onclick = () => { const Q = by(+s.dataset.pid); if (Q) { try { Render.flyTo(W.lat[Q.cap], W.lon[Q.cap]); } catch (e) {} } }; }) }],
      layers: [
        { id: 'idsph', label: 'Cultural spheres', mode: 'block', paint: paintSph, legend: () => `<div>${T('Cultural spheres')}</div><div class="cat"><span class="sw" style="background:#c8a050"></span>${T('A sphere\'s centre (bright), its tributaries (mid) and other members (faint)')}</div><div class="cat"><span class="sw" style="background:#9696a055"></span>${T('States outside any sphere')}</div>` },
        { id: 'idnat', label: 'Loyalty & awakening', mode: 'block', paint: paintNat, legend: () => `<div>${T('Loyalty & awakening')}</div><div class="cat"><span class="sw" style="background:#5ac850"></span>${T('Loyal subject peoples')}</div><div class="cat"><span class="sw" style="background:#f05a46"></span>${T('Awakened or disloyal peoples')}</div><div class="cat"><span class="sw" style="background:#78829655"></span>${T('The rulers\' own people')}</div>` },
      ],
      tip,
      click,
      chips: { coopted: 'nobles in office', nativeWays: 'adopted their ways', dualRule: 'foreign court', investiture: 'investiture', tributeOrder: 'tribute missions', dualAdmin: 'dual administration', awakening: 'awakened peoples', creole: 'settlers drifting apart' },
    },
  });

  // API for other modules and the UI
  ST.identity = {
    loyalty: (P, d) => P && P.idPeo && P.idPeo[d] ? P.idPeo[d].l : null,
    awakening: (P, d) => P && P.idPeo && P.idPeo[d] ? P.idPeo[d].a : null,
    elites: (P, d) => P && P.idPeo && P.idPeo[d] ? P.idPeo[d].e : null,
    subPolicy: polOf, prestige: P => P ? P.prestige || 0 : 0, sphereOf: P => P ? P.idSph : null, sphereCentre: P => P ? by(P.idSphC) : null, sphereName,
    tributaryOf: P => P && P.idTrib ? by(P.idTrib) : null, creole: P => P && P.idCre ? Object.assign({}, P.idCre) : null, ethnogenesis: P => ethProgress(P), scriptOf: d => state.scr[d] || null,
  };
})();
