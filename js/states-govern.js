// =====================================================================
// P8 + P11 + P12 and single-state polish: governments, founding, monuments, famine, the reach of decrees, continuity and the
// stateless path (docs/state-phase-fantasies.md fantasies 1, 2, 3, 5, 9, 11, 14, 25; contract docs/states-ext-api.md).
//  (a) Forms of government as a registry (monarchy, despotate, theocracy, oligarchy, republic, confederacy; the modern pillar
//      registers more). Each is scored from conditions (ruling people's rank, law, faith, trade, budget, institutions) and
//      has modest, named effects on legitimacy, cohesion, asabiyya, expansion drive, war pressure, trade, strength, elite
//      growth and succession. Forms drift by peaceful reform when conditions favour another one, and by revolution when they
//      do so in a troubled realm: a civil war whose winner changes the form instead of splitting the realm.
//      The player can buy a reform, priced by how far the scores favour the new form, at the risk of a counter-coup.
//  (b) Founding (fantasy 1): paramount chiefdoms, a visible pre-state stage drawn from potential() and the state halo; a
//      paid push to found a state for a stateless player's people, priced by 1/potential, with an origin (temple, war-chief,
//      trade-town) that sets the first government and budget. Every state has an origin.
//  (c) Monuments (a budget sink, or bought with points) that buy legitimacy and prestige and outlast their builders as ruins;
//      a standing famine response (open the granaries / requisition / let them flee); a revenue-versus-tax readout.
//  (d) The reach of decrees (fantasy 25): a change of tax, faith or subjects policy reaches far provinces years later.
//  (e) Continuity (P12): when your state falls, the successor that holds your capital or your people is offered; a rising of
//      your people can be led (or bought) as a war of liberation. One state at a time.
//  (f) The stateless path (P11): "remain free", and the people-level destiny "the never-taxed".
// API: States.govern = { forms, register(form), formOf(P), scores(P), lag(P), chiefdoms(), foundPlan(d), risingPlan(d), continuity() }
// =====================================================================
'use strict';

(() => {
  if (typeof States === 'undefined' || !States.ext) return;
  const ST = States, S = Sim, W = World, E = ST.E, F = ST.fields;
  const T = window.T || ((s, v) => v ? s.replace(/\{(\w+)\}/g, (m, k) => v[k] != null ? v[k] : m) : s);
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
  const by = id => ST.by(id), live = P => !!P && P.died === null, rnd = Math.random;
  const il = (P, k) => P.inst ? (P.inst[k] || 0) : 0;
  const ZH = () => typeof I18n !== 'undefined' && I18n.lang === 'zh';

  // the living peoples by id, rebuilt once per state tick
  let dMap = null, dGen = -1;
  function demeOf(id) { const g = E.stT || 0; if (g !== dGen || !dMap) { dMap = new Map(); for (const d of S.alive()) dMap.set(d.id, d); dGen = g; } return dMap.get(id) || null; }
  const lv = (d, k) => d && d.techs ? d.techs.level(k) : 0;

  // =================================================================
  // (a) forms of government
  // =================================================================
  // form: { id, n, ic, title (style of a kingdom of that form, 'Republic of {b}'), desc, fx (what it does, for the UI), colour,
  //   score(P, x) (how far conditions favour it, ~0–1.5), avail(P) (default: any), nomad (allowed for nomad states),
  //   legit(P, x), coh(P, C, x) (named terms 'government', additive), asab(P, a0) (per year, proportional to a0),
  //   drive, str, trade (multipliers), war(P, Q, x) (multiplier on P's war pressure), elite (per year, share of elite pressure
  //   thinned), civic (elective succession), term: [min, max] years between elected magistrates, works (monument kinds) }
  const FORMS = {}, ORDER = [];
  function register(f) {
    if (FORMS[f.id]) throw new Error('govern: form ' + f.id + ' registered twice');
    FORMS[f.id] = Object.assign({ drive: 1, str: 1, trade: 1, elite: 0, civic: false, nomad: false, colour: [160, 160, 160], works: ['palace'], legit: () => 0, coh: () => 0, asab: () => 0, war: () => 1, avail: () => true }, f);
    ORDER.push(f.id);
    return FORMS[f.id];
  }
  const formOf = P => P && FORMS[P.government] || null;
  // conditions every score reads
  // conditions change slowly: an AI realm reuses them for three ticks (~30 years), the player's every tick
  function fctx(P) {
    const g = E.stT || 0; if (P._gx && (P._gxT === g || (g - P._gxT < 3 && g > P._gxT && P.id !== E.playerId))) return P._gx; P._gxT = g; return (P._gx = fctx0(P));
  }
  function fctx0(P) {
    const R = demeOf(P.deme) || S.deme(P.deme), pol = P.policy || {}, b = pol.budget || {};
    const rb = R ? R.belief || 'none' : 'none', tot = Math.max(1, P.pop || 0);
    return { R, rank: R && R.hier != null ? clamp(R.hier, 0, 1) : 0.5, faith: R ? R.belief : null, law: pol.succession, religion: pol.religion, subjects: pol.subjects, bud: b,
      trade: Math.min(1, (P.trade || []).length / 4), shareF: P.faith && P.pop > 0 ? (P.faith[rb] || 0) / tot : 1, aggr: R ? R.traits.aggression : 0.5,
      tradeW: clamp((P.tradeIncLast || 0) / Math.max(1, P.revenue) * 4, 0, 1), nomad: P.kind === 'nomad' };
  }
  register({ id: 'monarchy', n: 'Monarchy', ic: '👑', colour: [205, 160, 60], nomad: true, works: ['palace', 'royal tomb'],
    desc: 'A crowned house rules by inheritance and sacred right.',
    fx: 'Legitimacy grows with an established house; few other effects: the baseline.',
    score: (P, x) => 0.7 + 0.35 * x.rank + (x.law === 'primo' ? 0.2 : 0) + 0.14 * (x.faith === 'ancestors'),
    legit: P => 0.02 + (P.dynasty && P.dynasty.from - S.t > 60 ? 0.03 : 0) });
  register({ id: 'despotate', n: 'Despotate', ic: '⚔', colour: [175, 55, 50], nomad: true, drive: 1.15, str: 1.08, elite: 0.0015, works: ['victory column', 'citadel'],
    title: 'Despotate of {b}', desc: 'An army and a strongman: power rests on the soldiers and on victory.',
    fx: 'Stronger armies and a harder push outward; rule by victory: legitimacy follows glory; purges thin the elite; the realm holds together less.',
    score: (P, x) => 0.25 + 0.3 * x.rank + (x.nomad ? 0.3 : 0.8) * (x.bud.army || 0) + 0.42 * il(P, 'standing') + 0.25 * (x.faith === 'warrior') + 0.2 * P.succCrisis + 0.15 * Math.max(0, x.aggr - 0.5),
    legit: P => -0.03 + 0.06 * Math.min(1, P.glory), coh: () => -0.03, asab: (P, a) => 0.0006 * a, war: () => 1.1 });
  register({ id: 'theocracy', n: 'Theocracy', ic: '🛕', colour: [235, 225, 160], nomad: true, drive: 0.9, works: ['temple-mountain', 'great temple'],
    title: 'Theocracy of {b}', desc: 'Priests rule in the name of the gods; the temple is the treasury.',
    fx: 'Strong legitimacy and cohesion where one faith prevails, weak where it does not; less eager to expand, keener to fight unbelievers.',
    score: (P, x) => 0.25 + 1.6 * Math.max(0, (x.bud.temples || 0) - 0.15) + 0.36 * il(P, 'salvation') + 0.2 * (x.religion === 'cult') + 0.2 * (x.faith === 'skygods' || x.faith === 'mystery'),
    legit: (P, x) => 0.1 * (2 * x.shareF - 1), coh: (P, C, x) => 0.05 * x.shareF - 0.06 * (1 - x.shareF),
    war: (P, Q) => { const a = demeOf(P.deme), b = demeOf(Q.deme); return a && b && a.belief !== b.belief ? 1.2 : 0.95; } });
  register({ id: 'oligarchy', n: 'Oligarchy', ic: '⚖', colour: [70, 150, 160], drive: 0.85, str: 0.95, trade: 1.12, elite: 0.0012, civic: true, term: [12, 35], works: ['exchange hall', 'great harbour'],
    title: 'Oligarchy of {b}', desc: 'A council of great families and merchants shares the offices.',
    fx: 'Richer trade and an elite kept in check by shared offices; a weaker legitimacy, slower to expand; councils choose the head of state.',
    score: (P, x) => 0.05 + 0.25 * x.rank + 0.3 * x.trade + 0.3 * x.tradeW + 0.15 * P.elite + 0.2 * il(P, 'coinage') + 0.15 * (P.coastShare || 0),
    legit: (P, x) => -0.02 + 0.05 * x.tradeW, coh: () => -0.01, asab: (P, a) => -0.0005 * a,
    war: (P, Q) => (P.trade || []).some(t => t.id === Q.id) ? 0.8 : 0.95 });
  register({ id: 'republic', n: 'Republic', ic: '🏛', colour: [85, 125, 205], drive: 0.92, str: 1.02, trade: 1.04, elite: 0.0008, civic: true, term: [8, 22], works: ['forum', 'basilica'],
    title: 'Republic of {b}', desc: 'Citizens and their assemblies choose magistrates for a term.',
    fx: 'Legitimacy from law, a little more cohesion and civic spirit; regular elections instead of succession crises; slower to decide on war or expansion.',
    score: (P, x) => 0.1 + 0.45 * (1 - x.rank) + 0.3 * il(P, 'lawcode') + 0.24 * il(P, 'embassies') + 0.18 * (x.law === 'elective') + (P.kind === 'city' ? 0.1 : 0),
    legit: P => 0.02 + 0.06 * il(P, 'lawcode'), coh: () => 0.03, asab: (P, a) => 0.0004 * a, war: () => 0.9 });
  register({ id: 'confederacy', n: 'Confederacy', ic: '🤝', colour: [120, 170, 90], nomad: true, drive: 0.8, works: ['assembly ground', 'great council hall'],
    title: 'Confederacy of {b}', desc: 'Chiefs and towns keep their own rule and meet in council.',
    fx: 'A weak centre: less drive and cohesion, but diversity costs it far less, and autonomy for subject peoples buys legitimacy.',
    score: (P, x) => 0.18 + 0.8 * x.nomad + 0.3 * (1 - x.rank) + 0.24 * (x.subjects === 'autonomy') + 0.25 * il(P, 'governors'),
    legit: (P, x) => x.subjects === 'autonomy' ? 0.04 : 0,
    coh: (P, C) => -0.04 + 0.35 * Math.max(0, 0.22 - (C.peoples != null ? C.peoples : 0.22)), war: () => 0.85 });
  // once per tick per realm (review, revolutions, emergencies, imposed regimes and the UI all read it); callers must not mutate
  function scores(P, x) {
    const g = E.stT || 0; if (!x && P._gSc && P._gScT === g) return P._gSc;
    const own = !x; x = x || fctx(P); const out = {};
    for (const id of ORDER) { const f = FORMS[id]; if (P.kind === 'nomad' && !f.nomad) continue; let ok = true; try { ok = f.avail(P, x) !== false; } catch (e) { ok = false; } if (!ok) continue; let v = 0; try { v = +f.score(P, x) || 0; } catch (e) { v = 0; } out[id] = v; }
    if (own) { P._gSc = out; P._gScT = g; }
    return out;
  }
  const ORIGIN_BIAS = { temple: { theocracy: 0.3, monarchy: 0.1 }, warchief: { despotate: 0.25, monarchy: 0.15 }, trade: { oligarchy: 0.3, republic: 0.15 } };
  // a new state's first form: conditions, its origin and its parent's form, with chance
  function seedForm(P) {
    const sc = Object.assign({}, scores(P)), O = ORIGIN_BIAS[P.gOrigin] || {}, par = P.parent ? by(P.parent) : null;
    for (const k in sc) sc[k] += (O[k] || 0) + (par && par.government === k ? 0.3 : 0) + rnd() * 0.45;
    if (P.kind === 'nomad' && P.shadow === 'mirror') sc.confederacy += 0.35;
    return Object.keys(sc).reduce((a, b) => sc[a] >= sc[b] ? a : b, 'monarchy');
  }
  const KEEP = 12;
  // the form changes: how = founding | reform | revolution | coup
  function setForm(P, to, how, o) {
    const from = P.government; if (from === to || !FORMS[to]) return;
    P.government = to; P.govSince = S.t; if (how !== 'founding') P.gNew = S.t;
    const f = FORMS[to];
    if (how !== 'founding') { (P.gHist = P.gHist || []).push({ t: S.t, from, to, how, paid: !!(o && o.paid), cells: P.cells }); if (P.gHist.length > KEEP) P.gHist.shift(); }
    if (f.civic && P.policy) P.policy.succession = 'elective';
    if (f.civic && !(FORMS[from] && FORMS[from].civic) && how !== 'founding' && P.dynasty && ST.newRuler) { ST.newRuler(P); P.gTermY = null; }
    if (how !== 'founding' && P.gInst != null) P.gInst = clamp(INST_AFTER[how] ? INST_AFTER[how](P.gInst) : P.gInst * 0.8, 0, 1); // a new order is not yet hallowed by custom
    if (P.gEmerg && how !== 'emergency') P.gEmerg = null;
    if (P.gImp && how !== 'imposed') P.gImp = null;
    const prior = P.name; P.name = ST.nameOf(P);
    if (how === 'reform') ST.chron(P, T(o && o.paid ? '{p} reforms its constitution: the {old} gives way to a {form}.' : 'A new constitution: {p} turns from {old} to {form}.', { p: prior, old: T(FORMS[from] ? FORMS[from].n : 'Monarchy'), form: T(f.n) }), { icon: f.ic, key: true, quiet: !(o && o.paid) && P.kind !== 'empire' });
    ST.ext.event('government', { P, from, to, how });
    E.ver++;
  }
  // a review every century: conditions that clearly favour another form bring a peaceful change in a settled realm
  function review(P) {
    if (P.gRev) return;
    if (P.gRevT != null && P.gRevT - S.t < 100) return;
    P.gRevT = S.t;
    if (P.govSince != null && P.govSince - S.t < 100) return;
    const sc = scores(P), inc = P.government; if (sc[inc] == null) { setForm(P, seedForm(P), 'reform'); return; }
    let best = inc; for (const k in sc) if (sc[k] > sc[best]) best = k;
    const gap = sc[best] - sc[inc], thr = 0.12 + 0.12 * (instOf(P) - 0.5); // healthy institutions resist reform, hollow ones give way
    if (best === inc || gap <= thr || P.stress >= 0.55 || rnd() >= clamp((gap - thr) / 0.25, 0, 0.8)) return;
    // too far a leap for a peaceful reform (kings to a republic, a monarchy to a one-party state): the old order fights,
    // the more so in a stressed realm with a strong elite and a constitution that still binds
    const a = ideoOf(inc), b = ideoOf(best), d = a && b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : 0;
    if (d >= 1.1 && P.cells >= 3 && !P.gImp && rnd() < clamp(0.25 + 0.8 * P.stress + 0.6 * P.elite - 0.3 * (instOf(P) - 0.5), 0.1, 0.9)) startRev(P, best);
    else setForm(P, best, 'reform');
  }

  // ---------------- revolutions: a civil war over the form itself ----------------
  const REV_MIN = 10, REV_MAX = 30;
  function revGap(P) { const sc = scores(P), inc = P.government; let best = null; for (const k in sc) if (k !== inc && (best === null || sc[k] > sc[best])) best = k; return best ? { to: best, gap: sc[best] - (sc[inc] != null ? sc[inc] : 0) } : null; }
  // chance per slow tick (~50 years) that partisans of another form rise
  // c: contagion from a revolution next door (it lowers the bar); hollow institutions make a rising likelier, healthy ones rarer
  function revRate(P, gap, c) { c = c || 0; return 0.4 * clamp((gap - 0.05) / 0.25, 0, 1.2) * clamp((P.stress - 0.5 + 0.4 * c) / 0.4, 0, 1.2) * (0.6 + P.elite) * clamp(1.4 - P.legit, 0.5, 1.4) * (P.kind === 'nomad' ? 0.3 : 1) * clamp(1 + 1.6 * (0.6 - instOf(P)), 0.4, 1.9) * (1 + 3 * c); }
  function revCheck(P) {
    const c = contOf(P);
    if (P.gRev || P.cells < 4 || P.legit >= 0.5 + 0.45 * c || P.stress <= 0.5 - 0.4 * c || !P.government) return;
    let g = revGap(P), src = null;
    if (c > 0.05) { // the neighbours' revolution offers its own form
      const Q = by(P.gContBy), to = live(Q) ? Q.government : null;
      if (to && to !== P.government) { const sc = scores(P), d = sc[to] != null ? sc[to] - (sc[P.government] || 0) : -9; if (d > -0.2) { g = { to, gap: d + 0.35 * c }; src = Q.id; } }
    }
    if (!g || g.gap <= 0.05) return;
    if (rnd() < revRate(P, g.gap, c)) startRev(P, g.to, src);
  }
  function revOdds(P) {
    const r = P.gRev; if (!r) return 0;
    const sc = scores(P), gap = (sc[r.to] || 0) - (sc[r.from] != null ? sc[r.from] : 0);
    return clamp(0.32 + 1.1 * gap + 0.35 * P.elite + 0.25 * (1 - P.legit) - 0.25 * P.asab - 0.2 * (instOf(P) - 0.5) + (r.sway || 0), 0.1, 0.9);
  }
  // src: the state whose revolution inspired this one (contagion) or that sent agents and money (export)
  function startRev(P, to, src, backer) {
    P.gRev = { to, from: P.government, t: S.t, until: S.t - (REV_MIN + (REV_MAX - REV_MIN) * rnd()), sway: 0, cells: P.cells, cont: src || null, backer: backer || null };
    log.push({ t: S.t, pid: P.id, name: P.name, from: P.government, to, won: null, by: src || null }); if (log.length > 60) log.shift();
    gx().revN++; if (src) gx().contRev++;
    const Sx = src ? by(src) : null;
    ST.chron(P, Sx ? T('Revolution in {p}: inspired by {s}, partisans of a {form} rise against the {old}.', { p: ST.the(P), s: ST.the(Sx), form: T(FORMS[to].n), old: T(formOf(P) ? formOf(P).n : 'Monarchy') }) : T('Revolution in {p}: partisans of a {form} rise against the {old}.', { p: ST.the(P), form: T(FORMS[to].n), old: T(formOf(P) ? formOf(P).n : 'Monarchy') }), { icon: '🔥', type: 'conflict', key: true, big: P.kind === 'empire' });
    ST.ext.event('revolution', { P, to, on: true });
    E.ver++;
  }
  function endRev(P) {
    const r = P.gRev, won = rnd() < revOdds(P), L = log.slice().reverse().find(x => x.pid === P.id && x.won === null);
    P.gRev = null; if (L) { L.won = won; L.end = S.t; } if (won) gx().revWon++;
    (P.gHist = P.gHist || []).push({ t: S.t, from: r.from, to: won ? r.to : r.from, how: won ? 'revolution' : 'crushed', cells: r.cells }); if (P.gHist.length > KEEP) P.gHist.shift();
    if (won) {
      const old = P.dynasty ? P.dynasty.name : '';
      const last = P.dynasties && P.dynasties[P.dynasties.length - 1]; if (last && last.to === null) last.to = S.t;
      if (ST.newDynasty) ST.newDynasty(P, 'revolution');
      const prior = ST.the(P);
      P.gHist.pop(); // setForm writes its own entry
      setForm(P, r.to, 'revolution');
      P.gHist[P.gHist.length - 1].cells = r.cells;
      P.elite *= 0.5; P.legit = Math.max(P.legit, 0.5); P.asab = Math.min(0.98, P.asab + 0.08); P.succCrisis = 0;
      ST.chron(P, T('The revolution triumphs in {old}: the old order falls, and {p} is born, led by the house of {d}.', { old: prior, p: ST.the(P), d: ST.zhN(P.dynasty ? P.dynasty.name : '') }), { icon: '🔥', type: 'conflict', key: true, big: P.kind === 'empire' || P.id === E.playerId });
      ST.ext.event('dynasty', { P, how: 'revolution', old });
      revWon(P, r, L);
    } else {
      P.legit = Math.min(1, P.legit + 0.04); P.elite *= 0.8; if (P.gInst != null) P.gInst = Math.max(0, P.gInst - 0.08);
      ST.chron(P, T('The revolution in {p} is crushed; the {old} endures.', { p: ST.the(P), old: T(formOf(P) ? formOf(P).n : 'Monarchy') }), { icon: '🔥', type: 'conflict', key: P.id === E.playerId, quiet: P.id !== E.playerId && P.kind !== 'empire' });
      if (rnd() < 0.3 && P.cells >= 12) { P._gRevTo = r.to; ST.secede(P, 'revolution'); delete P._gRevTo; } // the defeated partisans hold out in a far province
    }
    ST.ext.event('revolution', { P, to: r.to, on: false, won });
    E.ver++;
  }
  // the defeated revolutionaries' province (a fault line of this module: see the faultCells hook)
  function faultCells(P, fault, cells) {
    if (fault !== 'revolution') return undefined;
    const far = P.seats.slice(1).filter(s => F.own[s.c] === P.id && F.dist[s.c] !== Infinity).sort((a, b) => F.dist[b.c] - F.dist[a.c])[0];
    if (!far) return [];
    const si = P.seats.indexOf(far); return cells.filter(c => F.prov[c] === si);
  }
  function faultText(P, Q, fault) { if (fault === 'revolution') return T('Defeated but unbowed, the revolutionaries of {p} hold {c} and proclaim {q}.', { p: ST.the(P), c: ST.zhN(Q.capName), q: ST.the(Q) }); }

  // ---------------- the player's reform push, and backing a side in a revolution ----------------
  const REFORM_REST = 50;
  function reformPlans(P) {
    const out = []; if (!P.government) return out;
    const sc = scores(P), cur = sc[P.government] != null ? sc[P.government] : 0;
    const rest = P.govSince != null && P.govSince - S.t < REFORM_REST ? T('the constitution changed {n} years ago; it needs {m} more to settle', { n: Math.round(P.govSince - S.t), m: Math.ceil(REFORM_REST - (P.govSince - S.t)) }) : null;
    for (const id in sc) {
      if (id === P.government) continue;
      const gap = sc[id] - cur;
      const H = instOf(P); // a hallowed constitution is dear to change and defended; a hollow one is easy to rewrite
      const cost = ST.price(P, 20) * Math.pow(clamp(1.25 - 1.4 * gap, 0.4, 2.6), 1.5) * (P.kind === 'empire' ? 1.3 : 1) * (0.75 + 0.5 * H);
      const risk = clamp(0.12 + 0.9 * Math.max(0, -gap) + 0.25 * P.elite - 0.2 * (P.legit - 0.5) - 0.3 * Math.max(0, gap) + 0.15 * (H - 0.5), 0.04, 0.75);
      out.push({ act: 'reform', arg: id, cost, reason: P.gRev ? T('a revolution is under way') : rest, gap, risk });
    }
    return out;
  }
  function doReform(P, to, pln) {
    if (rnd() < pln.risk) { // the old order strikes back
      const old = P.ruler ? P.ruler.name : '';
      P.legit = Math.max(0.01, P.legit - 0.12); P.elite = Math.min(1, P.elite + 0.05);
      if (P.legit < 0.35 && ST.newDynasty) { const last = P.dynasties[P.dynasties.length - 1]; if (last && last.to === null) last.to = S.t; ST.newDynasty(P, 'usurped'); ST.ext.event('dynasty', { P, how: 'usurped', old: '' }); }
      else if (ST.newRuler) ST.newRuler(P);
      P.gCoupT = S.t; P.govSince = S.t; // the failed attempt also needs time to be forgotten
      (P.gHist = P.gHist || []).push({ t: S.t, from: P.government, to: P.government, how: 'coup', paid: true, cells: P.cells, want: to }); if (P.gHist.length > KEEP) P.gHist.shift();
      ST.chron(P, T('Counter-coup in {p}: the partisans of the old order depose {r} before the {form} can be proclaimed.', { p: ST.the(P), r: ST.zhRuler ? ST.zhRuler(old) : old, form: T(FORMS[to].n) }), { icon: '🗡', key: true });
      return;
    }
    setForm(P, to, 'reform', { paid: true });
  }
  function swayPlans(P) {
    const r = P.gRev; if (!r) return [];
    const p = revOdds(P), out = [];
    for (const side of ['rev', 'old']) { const pS = side === 'rev' ? p : 1 - p; out.push({ act: 'sway', arg: side, cost: ST.price(P, 10) * Math.pow(clamp(1.3 - pS, 0.4, 1.2), 1.4), reason: Math.abs(r.sway || 0) >= 0.5 && (side === 'rev') === (r.sway > 0) ? T('you have already thrown your weight behind them') : null, odds: pS }); }
    return out;
  }

  // =================================================================
  // (b) founding: chiefdoms, origins and the paid push
  // =================================================================
  const CH_MIN = 0.2, CH_MAX = 40;
  let chiefs = [];                                   // [{ c (seat), d (people), n (cells), lv (0–1.3: how near statehood), since }]
  let chiefCell = null, chiefIdx = null, chiefSet = []; // per cell: consolidation 0–1 and index into chiefs (transient)
  function scanChiefs() {
    const N = W.N; if (!chiefCell) { chiefCell = new Float32Array(N); chiefIdx = new Int16Array(N).fill(-1); }
    for (const c of chiefSet) { chiefCell[c] = 0; chiefIdx[c] = -1; } chiefSet = [];
    if (!ST.potential) return;
    const own = F.own, pop = F.pop, grain = F.grain, dom = F.dom, press = F.press, circ = F.circ, terr = F.terr, li = W.landIdx;
    const val = new Map();
    for (let q = 0; q < li.length; q++) {
      const c = li[q]; if (own[c] || !(pop[c] > 0) || grain[c] < 0.2 || !dom[c]) continue;
      const d = demeOf(dom[c]); if (!d || lv(d, 'agriculture') < 0.5) continue;
      const dF = clamp(Math.log10(1 + pop[c] / W.area[c]) / 1.3, 0, 1.3); if (Math.min(1, grain[c] * 1.3) * (0.15 + circ[c]) * dF * (0.75 + 0.5 * terr[c]) < CH_MIN) continue; // cheap bound first
      const fp = ST.potential(c, d); if (fp < CH_MIN) continue;
      const rank = d.hier != null ? clamp(d.hier, 0, 1) : 0.5; // egalitarian peoples keep their chiefs small (Boehm)
      const v = (fp - CH_MIN) / (0.42 - CH_MIN) * (0.6 + 0.8 * rank) + 0.5 * press[c];
      if (v >= 0.25) val.set(c, v);
    }
    // clusters of one people's chiefly land
    const seen = new Set(), out = [];
    for (const [c0, v0] of val) {
      if (seen.has(c0)) continue; seen.add(c0);
      const d = dom[c0], comp = [c0]; let best = c0, bv = v0;
      for (let i = 0; i < comp.length; i++) { const c = comp[i]; for (let m = 0; m < 8; m++) { const j = W.nb[c * 8 + m]; if (j < 0) break; if (seen.has(j) || !val.has(j) || dom[j] !== d) continue; seen.add(j); comp.push(j); const vj = val.get(j); if (vj > bv) { bv = vj; best = j; } } }
      if (comp.length < 2 && bv < 0.5) continue;
      out.push({ c: best, d, n: comp.length, lv: Math.min(1.3, bv * (comp.length >= 6 ? 1.1 : 1)), cells: comp });
    }
    out.sort((a, b) => b.lv - a.lv); out.length = Math.min(out.length, CH_MAX);
    const prev = chiefs, next = [];
    for (const x of out) {
      const o = prev.find(p => p.d === x.d && ST.d2deg(p.c, x.c) < 4);
      const ch = { c: x.c, d: x.d, n: x.n, lv: +x.lv.toFixed(3), since: o ? o.since : S.t, told: o ? !!o.told : false };
      next.push(ch);
      const cons = clamp((ch.since - S.t) / 300, 0, 1), k = next.length - 1;
      for (const c of x.cells) { chiefCell[c] = Math.max(chiefCell[c], 0.25 + 0.75 * cons); chiefIdx[c] = k; chiefSet.push(c); }
      if (!ch.told && x.d === S.trackedId && (ch.lv >= 0.6 || ch.n >= 6) && seeded) { // your people's chiefs: once per chiefdom
        ch.told = true; const dd = demeOf(x.d);
        S.log('civilization', T('Among the {d}, chiefs in {r} now gather tribute from many villages: a paramount chiefdom, one step from a state.', { d: dd ? dd.name : '?', r: T(W.REGIONS[W.region[x.c]]) }), W.lat[x.c], W.lon[x.c], true, '🪶');
      }
    }
    chiefs = next;
  }
  // a long-standing chiefdom consolidates: states form there a little sooner
  function formation(rate, kind, c) { if (!chiefCell || kind === 'nomad') return rate; const k = chiefCell[c]; return k > 0 ? rate * (1 + 0.5 * k) : rate; }

  // origins: what the first kings were. Temple towns (Uruk), war-chiefs (Akkad, the Zhou), trade towns (Ugarit, the Swahili coast)
  const ORIGINS = {
    temple: { ic: '🛕', n: 'Temple town', d: 'Priests who keep the stores become the first rulers: a temple-state, with high legitimacy and a large temple budget.' },
    warchief: { ic: '⚔', n: 'War-chief', d: 'A war leader keeps his war-band after the war: a martial state, with a larger army and a solid elite.' },
    trade: { ic: '⚖', n: 'Trade town', d: 'Merchant families who control a market or a harbour take charge: richer, with roads and a full treasury, ruled by a council.' },
  };
  function originOf(P) {
    const R = demeOf(P.deme) || S.deme(P.deme), why = P.why;
    if (P.kind === 'nomad' || why === 'mirror' || why === 'invasion' || why === 'rebellion' || why === 'ethnic') return 'warchief';
    const coast = W.coast && W.coast[P.cap] ? 1 : 0;
    const w = { temple: 0.3 + 0.8 * lv(R, 'religion') + 0.3 * (R && (R.belief === 'skygods' || R.belief === 'mystery') ? 1 : 0), warchief: 0.3 + (R ? R.traits.aggression : 0.5) + (why === 'secondary' ? 0.5 : 0), trade: 0.2 + 0.5 * coast + 0.5 * lv(R, 'seatrade') + (why === 'city' ? 0.4 : 0) };
    let s = 0; for (const k in w) s += w[k]; let x = rnd() * s; for (const k in w) { x -= w[k]; if (x <= 0) return k; } return 'warchief';
  }
  function originBudget(P, o) {
    const b = P.policy && P.policy.budget; if (!b) return;
    if (o === 'temple') b.temples += 0.1; else if (o === 'warchief') b.army += 0.1; else if (o === 'trade') b.roads += 0.06;
    const t = Object.values(b).reduce((a, v) => a + v, 0) || 1; for (const k in b) b[k] /= t;
  }
  // the paid push: found a state for the people you guide while you lead none. Priced by 1/potential (cheap where a state is
  // about to form anyway: a dense, hemmed-in grain land with a tradition of chiefs, or the shadow of a neighbouring state)
  function bestSeat(d) {
    let ch = null; for (const x of chiefs) if (x.d === d.id && !F.own[x.c] && (!ch || x.lv > ch.lv)) ch = x;
    if (ch) return { c: ch.c, ch };
    const fo = ST.formationOutlook ? ST.formationOutlook(d) : null;
    return fo && fo.c >= 0 ? { c: fo.c, ch: null } : null;
  }
  function foundPlan(d) {
    const out = { c: -1, fp: 0, ch: null, costs: {}, reason: null };
    if (!d || !d.alive) { out.reason = T('Choose a population first.'); return out; }
    if (E.playerId && live(by(E.playerId))) { out.reason = T('you already lead a state: one at a time'); return out; }
    if (lv(d, 'agriculture') < 0.5) { out.reason = T('your people do not farm: no surplus for kings to take'); return out; }
    const s = bestSeat(d); if (!s) { out.reason = T('none of your land can carry a state yet'); return out; }
    out.c = s.c; out.ch = s.ch; out.fp = ST.potential ? ST.potential(s.c, d) : 0;
    if (out.fp < 0.15) out.reason = T('your best land has too little potential for a state ({x}%)', { x: Math.round(out.fp / 0.42 * 100) });
    else if (ST.alive().length >= ST.MAXP) out.reason = T('the world has no room for another state');
    else if (ST.alive().some(Q => ST.d2deg(Q.cap, s.c) < 3)) out.reason = T('too close to another state\'s capital');
    const cg = ST.contagion ? ST.contagion(s.c) : { f: 1 };
    const base = 30 * ST.means() * Math.pow(0.42 / Math.max(0.12, out.fp), 1.3) / (0.7 + 0.3 * cg.f) * (lv(d, 'states') < 0.5 && lv(d, 'writing') < 0.5 ? 1.3 : 1) * (s.ch ? clamp(1.15 - 0.25 * clamp((s.ch.since - S.t) / 300, 0, 1), 0.85, 1.15) : 1.2);
    const coast = W.coast && W.coast[s.c] ? 1 : 0;
    const fit = { temple: 1.4 - 0.6 * lv(d, 'religion') - 0.25 * (d.belief === 'skygods' || d.belief === 'mystery' ? 1 : 0),
      warchief: 1.4 - 0.5 * d.traits.aggression - 0.4 * Math.min(1, 2 * F.press[s.c]),
      trade: 1.45 - 0.4 * coast - 0.4 * Math.max(lv(d, 'seatrade'), lv(d, 'exchange')) };
    for (const k in fit) out.costs[k] = Math.max(8, Math.round(base * clamp(fit[k], 0.6, 1.6)));
    return out;
  }
  function placeNear(c, d) { let best = null, bd = 1.6; for (const p of S.places) { if (p.ruined || p.type === 'monument' || p.deme !== d.id) continue; const dd = ST.d2deg(p.c, c); if (dd < bd) { bd = dd; best = p; } } return best; }
  function doFound(origin) {
    const d = S.deme(S.trackedId), pln = foundPlan(d), cost = pln.costs[origin];
    if (!ORIGINS[origin] || pln.reason || !cost || !ST.spendTP(cost)) return false;
    const p0 = placeNear(pln.c, d), c = p0 ? p0.c : pln.c;
    const capName = p0 ? p0.name : ST.uniqueName ? ST.uniqueName(W.region[c], d, 'city') : 'X';
    const P = ST.found({ deme: d.id, cap: c, capName, kind: 'kingdom', r: 1.9, why: 'founded', addPlace: !p0 });
    if (!P) { d.CP += cost; S.CP = d.CP; return false; }
    if (p0) { p0.polity = P.id; if (p0.type === 'city') p0.type = 'capital'; }
    P.gOrigin = origin; if (P.policy) P.policy.budget = Object.assign({}, ST.DEF_POLICY().budget); originBudget(P, origin);
    if (origin === 'temple') P.legit = Math.max(P.legit, 0.7); else if (origin === 'warchief') { P.asab = Math.max(P.asab, 0.75); P.army = P.pop * 0.015; } else P.treasury = Math.max(P.treasury, 0.9);
    P.government = null; setForm(P, seedForm(P), 'founding');
    P.name = ST.nameOf(P);
    ST.chron(P, T('{o}: the {d} crown their first king — {p} is founded around {c}.', { o: T(ORIGINS[origin].n), d: d.name, p: ST.the(P), c: ST.zhN(capName) }), { icon: ORIGINS[origin].ic, key: true, big: true, world: true });
    if (state.free) delete state.free[d.id];
    ST.lead(P.id);
    E.ver++;
    return true;
  }

  // =================================================================
  // (c) monuments, famine, the revenue curve
  // =================================================================
  const WORKS = { none: 0, modest: 0.012, grand: 0.035 }; // years of revenue a year
  const MON_COST = 3; // years of revenue for one monument
  function raiseMonument(P, paid) {
    const f = formOf(P) || FORMS.monarchy, ks = f.works, kind = ks[(P.gMon || []).length % ks.length];
    let c = P.cap; const nb = []; for (let m = 0; m < 8; m++) { const j = W.nb[P.cap * 8 + m]; if (j < 0) break; if (F.own[j] === P.id && W.land[j]) nb.push(j); }
    if (nb.length) c = nb[Math.floor(rnd() * nb.length)];
    const nm = T('{place} {kind}', { place: ST.zhN(P.capName), kind: T(kind) });
    const R = S.deme(P.deme);
    const p = { type: 'monument', name: nm, lat: W.lat[c], lon: W.lon[c], c, t: S.t, deme: P.deme, lineage: R ? R.lineage : null, ruined: false, state: P.id };
    S.places.push(p); if (S.emit) S.emit('place', p); if (monLive) monLive.add(monKey(c, nm));
    (P.gMon = P.gMon || []).push({ n: nm, c, t: S.t, k: kind });
    P.gProg = 0; P.gMonV = (P.gMonV || 0) + 0.03;
    ST.chron(P, T(paid ? 'By the will of its people, {p} raises the {m}: crowds gather, and the throne seems more right.' : '{p} completes the {m}, a monument to its rulers that will outlast them.', { p: ST.the(P), m: nm }), { icon: '🗿', key: true, quiet: !paid && P.kind !== 'empire', c });
    E.ver++;
  }
  function monPlan(P) {
    if (P.kind === 'nomad') return [];
    const n = standing(P);
    const cost = ST.price(P, 12) * (1.4 - clamp(P.gProg || 0, 0, 0.9)) * (1 + 0.35 * n) * ((P.treasury || 0) < 0.2 ? 1.3 : 1);
    return [{ act: 'monument', cost, reason: n >= 8 ? T('eight monuments already crowd the capital') : null }];
  }
  function standing(P) { // monuments of this state still standing (once per tick: the builder destiny reads it for every state)
    if (!P.gMon || !P.gMon.length) return 0;
    const g = E.stT || 0; if (P._gStT === g && P._gStN === P.gMon.length) return P._gSt;
    P._gStT = g; P._gStN = P.gMon.length; return (P._gSt = P.gMon.filter(m => !isRuined(m)).length);
  }
  let monLive = null; // standing monuments ('cell|name'), rebuilt in monSlow: no search of every place for each monument
  const monKey = (c, n) => c + '|' + n;
  function isRuined(m) { if (monLive) return !monLive.has(monKey(m.c, m.n)); const p = S.places.find(x => x.type === 'monument' && x.c === m.c && x.name === m.n); return !p || p.ruined; }
  function worksTick(P, dtY) {
    P.gCorvee = 0;
    const r = WORKS[P.gWorks] || 0; if (!r || P.kind === 'nomad') return;
    if ((P.treasury || 0) > 0.15) P.treasury = Math.max(0, P.treasury - r * dtY);
    else P.gCorvee = r; // no money: forced labour instead
    P.gProg = (P.gProg || 0) + r * dtY * (0.7 + 0.6 * P.bureau) * (P.gCorvee ? 0.7 : 1) / MON_COST;
    if (P.gProg >= 1 && standing(P) < 8) raiseMonument(P, false);
  }
  // prestige of the monuments a state holds: its own, and less for those of fallen realms on its land (slow tick)
  function monSlow() {
    for (const P of ST.alive()) P.gMonV = 0;
    monLive = new Set();
    for (const p of S.places) {
      if (p.type !== 'monument' || p.state == null || p.ruined) continue;
      const o = F.own[p.c], B = by(p.state);
      if (!o) { if (!live(B)) p.ruined = true; else monLive.add(monKey(p.c, p.name)); continue; } // the builders are gone and no one keeps it up
      monLive.add(monKey(p.c, p.name));
      const Q = by(o); if (!live(Q)) continue;
      const age = p.t - S.t, w = age < 200 ? 1 : Math.max(0.4, 1 - (age - 200) / 600);
      Q.gMonV = (Q.gMonV || 0) + (o === p.state ? 0.03 : 0.015) * w;
    }
  }

  // famine: a standing order for when the harvests fail
  const FAMINE = {
    open: ['🌾 Open the granaries', 'Feed the hungry from the royal stores: fewer die and the throne is blessed, while the stores last.'],
    requisition: ['⛓ Requisition', 'Seize grain for the army and the towns: the soldiers and the treasury are fed, the countryside starves.'],
    flee: ['🚶 Let them flee', 'Do nothing: the hungry leave for the hills and the neighbours; the stores are kept, the taxpayers lost.'],
  };
  function climSev(P) {
    const lat = W.lat[P.cap], lon = W.lon[P.cap]; let sev = 0;
    for (const e of (S.climate && S.climate.events) || []) {
      if (!e.arid && !e.dT) continue;
      const inBox = e.box ? lat >= e.box.lat0 && lat <= e.box.lat1 && lon >= e.box.lon0 && lon <= e.box.lon1 : (!e.nh || lat > 20);
      if (inBox) sev = Math.max(sev, (e.arid ? 1 - e.arid : 0) + (e.dT ? -e.dT * 0.08 : 0));
    }
    return sev;
  }
  const famineNow = P => (P.lastCrisis != null && P.lastCrisis - S.t < 30) || climSev(P) > 0.05;
  function famineTick(P, dtY) {
    const on = P.kind !== 'nomad' && famineNow(P), resp = FAMINE[P.gFamine] ? P.gFamine : 'open';
    P.gFamOn = on ? resp : null;
    if (!on) { if (P.gFam && P.gFam.t - S.t > 30) { if (P.gFam.resp === 'open' && P.legit > 0.5 && P.granary > 0.3) P.gFamOk = (P.gFamOk || 0) + 1; P.gFam = null; } return; }
    if (!P.gFam) { P.gFam = { t: S.t, resp }; if (P.id === E.playerId) ST.chron(P, T('Famine in {p}. Your standing order: {r}.', { p: ST.the(P), r: T(FAMINE[resp][0]) }), { icon: '🌾', key: true }); }
    P.gFam.resp = resp;
    if (resp === 'open') {
      if (P.granary > 0.2) { P.granary = Math.max(0, P.granary - 0.04 * dtY); for (const c of P.cl) ST.gran[c] = Math.min(0.85, ST.gran[c] + 0.15); }
    } else if (resp === 'requisition') {
      const far = P.reach * 0.5; for (const c of P.cl) if (F.dist[c] > far) ST.gran[c] *= 0.5;
      P.treasury = Math.min(6, (P.treasury || 0) + 0.008 * dtY);
    } else if (resp === 'flee') {
      let moved = 0; const own = F.own, k = Math.min(0.08, 0.004 * dtY);
      for (const c of P.cl) {
        if (F.leg[c] < 0.3) continue; const d = demeOf(F.dom[c]); if (!d || !d.dens || !d.K) continue;
        let bj = -1, bs = -1; for (let m = 0; m < 8; m++) { const j = W.nb[c * 8 + m]; if (j < 0) break; if (own[j] === P.id || !(d.K[j] > 0)) continue; const s = 1 - F.terr[j] + 0.05 * rnd(); if (s > bs) { bs = s; bj = j; } }
        if (bj < 0) continue; const r0 = (bj / W.GW) | 0; if (r0 < d.r0 || r0 > d.r1) continue;
        const mv = d.dens[c] * k; d.dens[c] -= mv; d.dens[bj] += mv; moved += mv;
      }
      P.gFled = (P.gFled || 0) + moved;
    }
  }
  // the expected yield of the land tax at each rate, at today's custom (short run: today's legitimacy; long run: the
  // legitimacy the rate would settle at). The same terms as econ(): evasion above custom, and legitimacy in compliance
  function yieldCurve(P) {
    const CP = P.ctlParts, base = P.taxBase; if (!CP || !(base > 0)) return null;
    let c0 = 1; for (const k in CP) if (k !== 'evasion' && k !== 'legitimacy') c0 *= CP[k];
    const inF = inForce(P), t0 = inF.tax, cust = P.custom != null ? P.custom : t0, thr = cust + 0.03 + 0.06 * P.bureau, over0 = Math.max(0, t0 - thr);
    const pts = []; let peak = 0.05, pv = -1;
    for (let t = 0.05; t <= 0.4501; t += 0.01) {
      const over = Math.max(0, t - thr), ev = Math.max(0, 1 - 1.3 * over);
      const Ll = clamp((P.legitT != null ? P.legitT : P.legit) - 0.25 * (t - t0) - 2.2 * (over - over0), 0.02, 1);
      const now = base * t * c0 * ev * (0.55 + 0.45 * P.legit), long = base * t * c0 * ev * (0.55 + 0.45 * Ll);
      pts.push([t, now, long]); if (long > pv) { pv = long; peak = t; }
    }
    return { pts, peak, thr, cust, t0, decree: P.policy.tax };
  }

  // =================================================================
  // (d) the reach of decrees: a change of policy takes years to reach far provinces
  // =================================================================
  const snap = pol => ({ tax: pol.tax, religion: pol.religion, subjects: pol.subjects });
  const same = (a, b) => Math.abs(a.tax - b.tax) < 0.004 && a.religion === b.religion && a.subjects === b.subjects;
  // years until a decree is in force in a cell: messengers, scribes and governors (roads and bureaucracy shorten it)
  const delayOf = (P, c) => { const d = F.dist[c]; if (d === Infinity) return 40; const x = d / Math.max(1, P.reach); return (2 + 8 * x * x) * (1.3 - 0.6 * P.bureau); };
  const LAG_NB = 100, LAG_BW = 0.5, lagH = new Float64Array(LAG_NB);
  function lagCurve(P) { // years by which 0, 12.5 … 100% of the people have the decree (a histogram in half-years, no sort)
    lagH.fill(0); let tot = 0, mn = Infinity;
    for (const c of P.cl) { const v = F.pop[c]; if (!(v > 0)) continue; const dl = delayOf(P, c); lagH[Math.min(LAG_NB - 1, Math.floor(dl / LAG_BW))] += v; tot += v; if (dl < mn) mn = dl; }
    const out = [tot > 0 ? +mn.toFixed(1) : 0]; let acc = 0, k = 1;
    for (let b = 0; b < LAG_NB && k <= 8; b++) { acc += lagH[b]; while (k <= 8 && acc >= tot * k / 8 - 1e-6) { out.push(Math.max(out[0], (b + 1) * LAG_BW)); k++; } }
    while (out.length < 9) out.push(out[out.length - 1]);
    return out;
  }
  function reached(lag) { // share of the people the decree has reached
    const el = lag.t - S.t, cv = lag.curve; if (el >= cv[8]) return 1; if (el <= cv[0]) return 0;
    for (let i = 1; i <= 8; i++) if (el < cv[i]) return (i - 1) / 8 + (el - cv[i - 1]) / Math.max(1e-6, cv[i] - cv[i - 1]) / 8;
    return 1;
  }
  // the curve changes slowly with the realm: reuse it for 60 years unless the realm grew or shrank by 15%
  function lagCurveC(P) { const c = P._gLC, n = P.cl.length; if (c && c.t - S.t < 60 && Math.abs(c.n - n) <= 0.15 * c.n + 1) return c.v; const v = lagCurve(P); P._gLC = { t: S.t, n, v }; return v; }
  function inForce(P) {
    const pol = P.policy; if (!pol) return null;
    if (!P.gLast) { P.gLast = snap(pol); return pol; }
    const unchanged = same(P.gLast, pol);
    if (unchanged && !P.gLag) return pol; // no decree on its way: the common case
    const g = E.stT || 0;
    if (unchanged && P._gIFT === g && P._gIFp === pol) return P._gIF; // once per tick (econ, the UI)
    if (!unchanged) { // a new decree: the old one stays in force where the new has not arrived
      const from = P.gLag ? mix(P, P.gLag) : P.gLast;
      P.gLag = { from: snap(from), t: S.t, curve: P.cl.length ? lagCurveC(P).slice() : [0, 0, 0, 0, 0, 0, 0, 0, 0] };
      P.gLast = snap(pol);
    }
    let out = pol;
    if (P.gLag) { const s = reached(P.gLag); if (s >= 0.999) P.gLag = null; else out = Object.assign({}, pol, mix(P, P.gLag)); }
    P._gIFT = g; P._gIFp = pol; P._gIF = out;
    return out;
  }
  function mix(P, lag) { const pol = P.policy, s = reached(lag), f = lag.from; return { tax: f.tax + (pol.tax - f.tax) * s, religion: s >= 0.5 ? pol.religion : f.religion, subjects: s >= 0.5 ? pol.subjects : f.subjects }; }
  const policyView = P => { const v = inForce(P); return v === P.policy ? undefined : v; };

  // =================================================================
  // (e) continuity: your state falls, your people rise
  // =================================================================
  let pending = null; // { pid, cap, name, t }
  let lastFall = null; // what the pick screen shows after a fall
  function successors(o) {
    const out = [];
    for (const Q of ST.alive()) {
      const leadable = ST.canLead(Q), cap = F.own[o.cap] === Q.id;
      if (!leadable && !cap) continue;
      out.push({ Q, leadable, cap, child: Q.parent === o.pid, score: (cap ? 3 : 0) + (Q.parent === o.pid ? 2 : 0) + (Q.deme === S.trackedId ? 1 : 0) + Math.log10(Q.pop + 10) / 10 });
    }
    return out.sort((a, b) => b.score - a.score);
  }
  function continuity() {
    const o = pending; pending = null; if (!o) return null;
    const L = successors(o), best = L.find(x => x.leadable) || null, holder = L.find(x => x.cap) || null;
    lastFall = { pid: o.pid, name: o.name, cap: o.cap, t: S.t, best: best ? best.Q.id : null, holder: holder ? holder.Q.id : null, list: L.filter(x => x.leadable).slice(0, 4).map(x => x.Q.id) };
    const d = S.deme(S.trackedId);
    if (best) S.log('civilization', T(best.cap ? '{q} holds your old capital and is ruled by your people: you may lead it from the 🏛 State window.' : '{q}, ruled by your people, carries on from your fallen realm: you may lead it from the 🏛 State window.', { q: best.Q.name }), W.lat[best.Q.cap], W.lon[best.Q.cap], true, '🏛');
    else S.log('civilization', T('No state of your people survives. The {d} live on without kings — the people layer is yours to guide, and a state may rise again.', { d: d ? d.name : '?' }), d ? d.lat : null, d ? d.lon : null, true, '🪶');
    if (!isFree()) offerFall(lastFall);
    return lastFall;
  }
  const isFree = () => !!(state.free && state.free[S.trackedId] != null);
  // a rising of the people you guide (fantasy 14)
  function onSecession({ P, Q, fault }) {
    if (fault === 'revolution' && P._gRevTo && FORMS[P._gRevTo]) { Q.government = P._gRevTo; Q.govSince = S.t; Q.name = ST.nameOf(Q); }
    if (!live(Q) || Q.deme !== S.trackedId || !ST.canLead(Q) || P.id === E.playerId) return;
    const me = by(E.playerId);
    S.log('conflict', T('Your people rise against {p}: {q} is proclaimed.', { p: ST.the(P), q: Q.name }), W.lat[Q.cap], W.lon[Q.cap], true, '✊');
    if (isFree()) return;
    if (!live(me)) { E.plAskT = null; return; } // the core's offer ("your people found a state") follows at the end of the tick
    offerRising(Q, me);
  }
  // buy the rising of your people inside another state (a war of liberation), for a player who leads no state
  function risingPlan(d) {
    const out = { P: null, cost: 0, reason: null, cells: 0, ready: 0 };
    if (!d || !d.alive) return out;
    let best = null, bn = 0;
    for (const P of ST.alive()) { if (P.deme === d.id || !P.comp) continue; const n = P.comp[d.id] || 0; if (n < 1e5 || n < 0.06 * P.pop) continue; if (n > bn) { bn = n; best = P; } }
    if (!best) return out;
    out.P = best; let cells = 0; for (const c of best.cl) if (F.dom[c] === d.id && F.assim[c] < 0.6 && c !== best.cap) cells++; out.cells = cells;
    const Tn = best.tension || {};
    out.ready = clamp(0.35 * Math.min(2, (Tn.ethnic || 0) / 0.2) + 0.35 * clamp((best.stress - 0.3) / 0.6, 0, 1.2) + 0.3 * (1 - best.legit), 0, 1.4);
    out.cost = Math.max(8, Math.round(26 * ST.means() * (1 + 0.35 * Math.max(0, Math.log10(Math.max(1, best.pop)) - 5)) * Math.pow(clamp(1.6 - out.ready, 0.35, 1.6), 1.5)));
    if (E.playerId && live(by(E.playerId))) out.reason = T('you already lead a state: one at a time');
    else if (cells < 4) out.reason = T('your people are the majority in too few of its provinces ({n})', { n: cells });
    else if (ST.alive().length >= ST.MAXP) out.reason = T('the world has no room for another state');
    return out;
  }
  function doRising() {
    const d = S.deme(S.trackedId), pln = risingPlan(d); if (!pln.P || pln.reason || !ST.spendTP(pln.cost)) return false;
    const P = pln.P, before = P.cl.filter(c => F.dom[c] === d.id).length;
    P.topSub = d.id;
    const Q = ST.secede(P, 'ethnic');
    if (Q && Q.deme === d.id) { Q.gOrigin = 'warchief'; ST.chron(Q, T('A war of liberation: the {d} rise against {p} and proclaim {q}.', { d: d.name, p: ST.the(P), q: ST.the(Q) }), { icon: '✊', key: true, big: true }); ST.lead(Q.id); E.ver++; return true; }
    const after = P.cl.filter(c => F.own[c] === P.id && F.dom[c] === d.id).length;
    if (after < before) { S.log('conflict', T('Your people rise against {p}: {n} provinces throw off its rule, but no state of their own comes of it.', { p: ST.the(P), n: before - after }), W.lat[P.cap], W.lon[P.cap], true, '✊'); return true; }
    d.CP += pln.cost; S.CP = d.CP; // nothing happened: the points are returned
    S.log('conflict', T('The rising against {p} fizzles before it begins; your points are returned.', { p: ST.the(P) }), W.lat[P.cap], W.lon[P.cap], true, '✊');
    return false;
  }

  // ---------------- dialogs (browser only; the logic above works without them) ----------------
  function dialog(title, body, buttons, still) {
    if (typeof document === 'undefined' || !document.getElementById) return;
    const show = () => {
      const card = document.getElementById('modalCard'), modal = document.getElementById('modal'); if (!card || !modal) return;
      if (modal.classList.contains('show')) { setTimeout(show, 1500); return; }
      if (still && !still()) return; // the moment passed while it waited behind another dialog
      card.innerHTML = `<h2>${title}</h2>${body}<div class="acts"></div>`;
      const acts = card.querySelector('.acts'), U = typeof UI !== 'undefined' ? UI : null, resume = U && U.ui ? U.ui.speed : 0; if (resume && U.setSpeed) U.setSpeed(0);
      for (const [label, pri, fn] of buttons) { const b = document.createElement('button'); b.textContent = label; if (pri) b.className = 'pri'; b.onclick = () => { modal.classList.remove('show'); try { fn && fn(); } catch (e) { console.error(e); } if (resume && U.setSpeed) U.setSpeed(resume); }; acts.appendChild(b); }
      modal.classList.add('show');
    };
    setTimeout(show, 80);
  }
  const escH = s => String(s == null ? '' : s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
  const openWin = () => { if (ST.uiKit && ST.uiKit.openRealm) { ST.uiKit.state.viewId = null; ST.uiKit.openRealm(); } };
  function offerFall(f) {
    const best = f.best ? by(f.best) : null, holder = f.holder ? by(f.holder) : null, d = S.deme(S.trackedId);
    const body = `<p>${T('{p} is no more.', { p: '<b>' + escH(f.name) + '</b>' })}</p>`
      + (best ? `<p>${T(best === holder ? '{q} holds your old capital and is ruled by your people.' : '{q}, ruled by your people, carries on from it.', { q: '<b>' + escH(best.name) + '</b>' })}</p>` : `<p>${T('No state of your people survives. You go on guiding the {d} on the people layer; a state may rise again.', { d: escH(d ? d.name : '?') })}</p>`)
      + (holder && holder !== best ? `<p class="small">${T('Your old capital is held by {q}, ruled by another people.', { q: escH(holder.name) })}</p>` : '');
    const btns = [];
    if (best) btns.push([T('Lead {p}', { p: best.name }), true, () => { if (ST.lead(best.id)) openWin(); }]);
    btns.push([T('Remain free'), !best, () => setFree(true)]);
    btns.push([T('Decide later'), false, null]);
    dialog(T('🏚 Your realm has fallen'), body, btns);
  }
  // one rising offer at a time; "stay" holds while you lead that state (the risings still go to the log)
  let risingAsk = false;
  function offerRising(Q, me) {
    if (risingAsk || state.riseStay === me.id) return;
    risingAsk = true;
    const done = () => { risingAsk = false; };
    dialog(T('✊ Your people rise'), `<p>${T('{q} has risen among your people. You lead {p}: you may lead only one state at a time.', { q: '<b>' + escH(Q.name) + '</b>', p: '<b>' + escH(me.name) + '</b>' })}</p>`
      + `<p class="small">${T('If you stay, later risings of your people are only logged while you lead {p}.', { p: escH(me.name) })}</p>`,
      [[T('Stay with {p}', { p: me.name }), true, () => { done(); state.riseStay = me.id; }], [T('Lead the rising'), false, () => { done(); if (live(Q) && ST.lead(Q.id)) openWin(); }]],
      () => { const ok = live(Q) && live(me) && E.playerId === me.id && !isFree(); if (!ok) done(); return ok; });
  }
  function setFree(on) {
    const d = S.deme(S.trackedId); if (!d) return;
    state.free = state.free || {};
    if (on) { state.free[d.id] = S.t; E.plOffered = true; E.plAskT = S.t; if (E.playerId) { ST.setPlayer(null); } S.log('civilization', T('The {d} choose to remain free of kings and tax-collectors.', { d: d.name }), d.lat, d.lon, true, '🪶'); }
    else delete state.free[d.id];
    E.ver++;
  }

  // =================================================================
  // (f) the never-taxed: a people-level destiny for a people that stays outside the states around it
  // =================================================================
  const NT_YRS = 300;
  const snC = new Map(); let snT = -1;
  function statesNear(d) { const g = E.stT || 0; if (g !== snT) { snC.clear(); snT = g; } let n = snC.get(d.id); if (n !== undefined) return n; n = statesNear0(d); snC.set(d.id, n); return n; }
  let capA = null, capT = -1;
  function statesNear0(d) {
    const g = E.stT || 0;
    if (capT !== g || !capA) { capA = []; for (const Q of ST.alive()) if (Q.kind !== 'nomad') capA.push(Q.deme, W.lat[Q.cap], W.lon[Q.cap]); capT = g; }
    let n = 0; const cl = Math.cos(d.lat * Math.PI / 180);
    for (let i = 0; i < capA.length; i += 3) { if (capA[i] === d.id) continue; const dl = capA[i + 1] - d.lat, dn = ((capA[i + 2] - d.lon + 540) % 360 - 180) * cl; if (dl * dl + dn * dn < 400) n++; }
    return n;
  }
  const dShare = d => E.dShare ? E.dShare[d.id] || 0 : 0;
  const ntOk = d => dShare(d) <= 0.15 && statesNear(d) >= 3;
  const freeYears = d => state.nt && state.nt[d.id] != null ? state.nt[d.id] - S.t : 0;
  function ntSlow() { state.nt = state.nt || {}; for (const d of S.alive()) { if (ntOk(d)) { if (state.nt[d.id] == null) state.nt[d.id] = S.t; } else delete state.nt[d.id]; } for (const k in state.nt) if (!demeOf(+k)) delete state.nt[k]; }
  if (typeof Bio !== 'undefined' && Bio.ARCHETYPES && Bio.ARCH && !Bio.ARCH.untaxed) {
    const A = { id: 'untaxed', n: T('The never-taxed'), ic: '⛰', insp: T('Zomia: the hill peoples who kept the state at bay (Scott 2009)'),
      cond: [[T('At most 15% of your people live under a state'), d => ST.statesOn && dShare(d) <= 0.15, { kind: 'policy' }], [T('At least 3 states within reach of your land'), d => statesNear(d) >= 3, { kind: 'world' }],
        [T('Free for {n} years while states surround you', { n: NT_YRS }), d => freeYears(d) >= NT_YRS, { kind: 'world' }]],
      mods: { elusive: 0.15 }, fx: T('Hard to count, tax or pin down: hard for any neighbour to drive out.') };
    Bio.ARCHETYPES.push(A); Bio.ARCH.untaxed = A;
  }

  // =================================================================
  // (g) institutional health, coups, emergencies, imposed regimes and exported revolutions (fantasy 5)
  // Rome's republic hollowed by endless wars, inequality and armies loyal to their generals until Caesar; Athens forced into
  // oligarchy in the crisis of 411 and restored; the Thirty Tyrants falling with their Spartan patron; revolutionary France
  // and the USSR exporting their form, and the kings closing ranks against them.
  // =================================================================
  const gx = () => state.gx || (state.gx = { revN: 0, revWon: 0, caesar: 0, coupForm: 0, coupFail: 0, coupKept: 0, emerg: 0, restore: 0, imposed: 0, impFell: 0, impNat: 0, sister: 0, contN: 0, contRev: 0, contWon: 0, chain: 0, exported: 0, expWon: 0, coal: 0, zeal: 0 });
  const instOf = P => P && P.gInst != null ? P.gInst : 0.35;
  // institutional health after a change of form (a reform keeps 80% of it)
  const INST_AFTER = { revolution: () => 0.15, seized: () => 0.1, emergency: h => h - 0.15, restoration: h => Math.max(h, 0.3), imposed: h => Math.min(h, 0.25), overthrown: () => 0.2 };
  // the states at war this tick (one pass over the wars)
  let warSet = null, warSetT = -1;
  function atWar(P) { const g = E.stT || 0; if (warSetT !== g || !warSet) { warSet = new Set(); for (const w of E.wars) { const sd = ST.sidesOf ? ST.sidesOf(w) : { a: [w.a], b: [w.b] }; for (const id of sd.a) warSet.add(id); for (const id of sd.b) warSet.add(id); } warSetT = g; } return warSet.has(P.id); }
  // a first value for a realm that has none (a new state, an older save): law, bureaucracy and the age of its form
  function seedInst(P) { const age = P.govSince != null ? P.govSince - S.t : P.born != null ? P.born - S.t : 0; return clamp(0.2 + 0.25 * il(P, 'lawcode') + 0.15 * clamp(P.bureau, 0, 1) + 0.2 * clamp(age / 300, 0, 1), 0.1, 0.8); }
  // per-year rates, named for the UI: builders (scaled by the room left, 1 − H) and erosions
  function instRates(P, x) {
    const f = formOf(P), room = 1 - instOf(P), age = P.govSince != null ? P.govSince - S.t : 0, wy = P.gWarY || 0;
    x.tenure = 0.004 * clamp(age / 150, 0, 1) * room;
    x.lawcode = 0.004 * il(P, 'lawcode') * room;
    x.bureaucracy = 0.003 * clamp(P.bureau, 0, 1) * room;
    x.handovers = (f && f.civic ? 0.003 : 0.0012) * clamp(1 - (P.succCrisis || 0), 0, 1) * room; // peaceful successions and elections
    x.wars = -0.00012 * Math.max(0, wy - 12); // long or repeated wars (years at war in the last ~60)
    x.inequality = -0.008 * Math.max(0, P.elite - 0.3);
    x.overextension = -0.006 * clamp(P.m ? P.m.over || 0 : 0, 0, 1);
    x.generals = P.policy && P.policy.hsArmy === 'generals' ? -(0.0008 + 0.0006 * Math.min(60, wy) / 10) * (f && f.civic ? 1.3 : 1) : 0; // armies loyal to their commanders
    x.emergency = -0.006 * clamp(P.shock || 0, 0, 1) - (P.gRev ? 0.008 : 0) - (P.gEmerg ? 0.004 : 0);
    x.imposed = P.gImp ? -0.002 : 0;
    return x;
  }
  const IR = {};
  let instN = 0, wyDt = -1, wyK = 1;
  function instTick(P, dtY) {
    if (dtY !== wyDt) { wyDt = dtY; wyK = Math.exp(-dtY / 60); }
    P.gWarY = (P.gWarY || 0) * wyK + (atWar(P) ? dtY : 0);
    if (P.gInst == null) P.gInst = seedInst(P);
    P._gInDt = (P._gInDt || 0) + dtY;
    if ((P.id + instN) % 3 && P._gInDt < 40) return; // a slow stock: each realm is brought up to date every third tick
    instRates(P, IR); let s = 0; for (const k in IR) s += IR[k];
    P.gInst = clamp(P.gInst + s * P._gInDt, 0, 1); P._gInDt = 0;
  }

  // ---------------- coups in civic realms (the houses module calls these) ----------------
  // the multiplier on the usurpation hazard: a hallowed constitution deters plotters, a hollow one invites them
  function coupMul(P) { const g = E.stT || 0; if (P._gCMT === g) return P._gCM; const f = formOf(P), H = instOf(P); P._gCMT = g; return (P._gCM = f && f.civic ? Math.exp(2.4 * (0.45 - H)) : 1.2 - 0.4 * H); } // houses reads it for every realm every tick
  // a coup is about to happen (houses' coup(P)): false = it fails. In a civic realm with hollow institutions, or led by a
  // general, the winner ends the constitution (Caesar); with healthy ones it usually fails, or a faction bends the offices
  function onCoup(P, kind) {
    const f = formOf(P), H = instOf(P); if (P.gInst == null) P.gInst = H;
    if (!f || !f.civic) { P.gInst = Math.max(0, H - 0.06); return true; }
    const mine = P.id === E.playerId, v = { p: ST.the(P), old: T(f.n) };
    if (rnd() >= clamp(1.15 - 1.5 * H, 0.05, 0.95)) { // the constitution holds
      gx().coupFail++; P.gInst = Math.max(0, H - 0.04); P.legit = Math.min(1, P.legit + 0.02);
      (P.gHist = P.gHist || []).push({ t: S.t, from: P.government, to: P.government, how: 'coupFailed', cells: P.cells }); if (P.gHist.length > KEEP) P.gHist.shift();
      ST.chron(P, T('A coup fails in {p}: the magistrates and the assemblies stand firm, and the plotters flee or die.', v), { icon: '🛡', key: mine, quiet: !mine && P.kind !== 'empire' });
      return false;
    }
    const general = kind === 'general' || (P.policy && P.policy.hsArmy === 'generals' && (P.gWarY || 0) > 15);
    if (H < 0.4 || general) {
      const sc = scores(P), to = (general || atWar(P)) && sc.despotate != null ? 'despotate' : sc.monarchy != null ? 'monarchy' : sc.despotate != null ? 'despotate' : null;
      if (to) {
        setForm(P, to, 'seized');
        const e = P.gHist[P.gHist.length - 1]; if (e) e.general = general;
        if (general) { P.gCaesar = S.t; gx().caesar++; } else gx().coupForm++;
        ST.chron(P, T(general ? 'The {old} of {p} falls to its general: with the army behind him, he makes himself sole ruler, and a {form} begins.' : 'The councils of {p} are swept aside: a strongman ends the {old}, and a {form} begins.', Object.assign(v, { form: T(FORMS[to].n) })), { icon: general ? '🦅' : '🗡', key: true, big: P.kind === 'empire' || P.pop > 2e6, world: general && P.kind === 'empire' });
        return true;
      }
    }
    gx().coupKept++; P.gInst = Math.max(0, H - 0.12); // a faction seizes the offices; the constitution survives, bent
    return true;
  }

  // ---------------- acute stress: emergency rule and restoration ----------------
  const EMERG = ['oligarchy', 'despotate', 'junta'];
  const contOf = P => P.gCont > 0 && P.gContT != null ? P.gCont * Math.exp(-(P.gContT - S.t) / 40) : 0;
  function acute(P) { // a losing war, famine or plague, a revolution next door, a realm in turmoil
    let lose = 0;
    if (atWar(P)) for (const w of ST.warsOf(P.id)) { const sd = ST.sideOf ? ST.sideOf(w, P.id) : w.a === P.id ? 'a' : 'b', s = sd === 'a' ? w.score : -w.score; if (s < -0.2) lose = Math.max(lose, Math.min(1, -s)); }
    return clamp(0.8 * lose + 0.5 * clamp(P.shock || 0, 0, 1) + (P.gFamOn ? 0.25 : 0) + 0.6 * contOf(P) + 0.5 * clamp(P.stress - 0.5, 0, 0.5) + (P.glory < -0.2 ? 0.2 : 0), 0, 1.5);
  }
  function stressReview(P) {
    P.gAcT = S.t;
    if (P.gEmerg) { restoreCheck(P); return; }
    const f = formOf(P); if (!f || !f.civic || P.gRev || P.cells < 2 || P.gImp) return;
    if (P.govSince != null && P.govSince - S.t < 10) return;
    const a = acute(P); if (a < 0.55) return;
    const sc = scores(P), cur = sc[P.government] != null ? sc[P.government] : 0, H = instOf(P);
    let best = null, bv = -9;
    for (const k of EMERG) { if (k === P.government || sc[k] == null || (FORMS[k] && FORMS[k].civic && k !== 'oligarchy')) continue; const v = sc[k] - cur + (k === 'oligarchy' ? 0.12 : k === 'junta' ? 0.1 : 0); if (v > bv) { bv = v; best = k; } }
    if (!best) return;
    const push = bv + 0.45 * a - 0.35 * H;
    if (push <= 0.05 || rnd() >= clamp(push * 1.5, 0, 0.6)) return;
    const from = P.government, prior = ST.the(P);
    setForm(P, best, 'emergency');
    P.gEmerg = { from, to: best, t: S.t }; gx().emerg++;
    ST.chron(P, T('In the crisis, {p} suspends its constitution: the {old} gives way to emergency rule by a {form}.', { p: prior, old: T(FORMS[from].n), form: T(FORMS[best].n) }), { icon: '⏳', key: P.id === E.playerId, quiet: P.id !== E.playerId && P.kind !== 'empire' });
  }
  function restoreCheck(P) {
    const e = P.gEmerg, yrs = e.t - S.t;
    if (!FORMS[e.from] || P.government !== e.to || yrs > 80) { P.gEmerg = null; return; } // after 80 years the emergency regime is the constitution
    if (yrs < 5 || P.gRev || acute(P) > 0.35) return;
    const sc = scores(P); if (sc[e.from] == null) { P.gEmerg = null; return; }
    const v = 0.35 + (sc[e.from] - sc[P.government]) + 0.3 * (1 - P.legit) - 0.25 * yrs / 80;
    if (rnd() >= clamp(v, 0.05, 0.7)) return;
    const prior = ST.the(P), cur = P.government;
    setForm(P, e.from, 'restoration'); gx().restore++;
    ST.chron(P, T('The crisis past, {p} restores its old constitution: the {form} returns and the {old} of the emergency is put on trial.', { p: prior, form: T(FORMS[e.from].n), old: T(FORMS[cur].n) }), { icon: '🏛', key: P.id === E.playerId, quiet: P.id !== E.playerId && P.kind !== 'empire' });
  }

  // ---------------- imposed regimes ----------------
  // how readily a patron of each form remakes its clients in its image (per ~50 years, before the grade and zeal)
  const IMP = { republic: 0.22, oligarchy: 0.22, theocracy: 0.18, despotate: 0.1, monarchy: 0.05, confederacy: 0.02, liberal: 0.3, oneparty: 0.5, junta: 0.12, constitutional: 0.08 };
  const GRADE_F = { puppet: 1.6, client: 1, protectorate: 0.45, tributary: 0.12 };
  const gradeF = V => { const g = ST.alliances && ST.alliances.gradeOf ? ST.alliances.gradeOf(V) : null; return g ? GRADE_F[g] || 0.5 : 0.7; };
  function canImpose(V, O) { if (!live(V) || !live(O) || !O.government || V.government === O.government || V.gRev) return false; const sc = scores(V); return sc[O.government] != null; }
  function impose(V, O, how, paid) {
    if (!canImpose(V, O)) return false;
    const to = O.government, from = V.government, prior = ST.the(V);
    setForm(V, to, 'imposed', { paid });
    const e = V.gHist[V.gHist.length - 1]; if (e) e.by = O.id;
    V.gImp = { by: O.id, t: S.t, from, to, how };
    O.gExp = (O.gExp || 0) + 1; gx().imposed++; if (how === 'sister') gx().sister++;
    const mine = V.id === E.playerId || O.id === E.playerId;
    ST.chron(V, T(how === 'sister' ? 'A sister {form}: the armies of {o} carry their revolution into {p}, and its partisans take power.' : '{o} imposes a {form} on {p}: its partisans take power under the protection of {o}\'s arms.', { o: ST.the(O), p: prior, form: T(FORMS[to].n) }), { icon: '⛓', key: mine, quiet: !mine && O.kind !== 'empire' });
    ST.ext.event('imposed', { P: V, O, from, to, how });
    return true;
  }
  function aiImpose(V) {
    const O = by(V.overlord); if (!live(O) || O.id === E.playerId || !canImpose(V, O)) return;
    if (rnd() < ((IMP[O.government] || 0.1) + 0.6 * zealOf(O)) * gradeF(V)) impose(V, O, zealOf(O) > 0.2 ? 'sister' : 'policy');
  }
  // an imposed regime leans on its patron: it falls when the patron weakens, loses a war or the bond ends
  function imposedCheck(P) {
    const g = P.gImp; if (!g) return;
    if (P.government !== g.to) { P.gImp = null; return; }
    if (g.t - S.t > 150) { P.gImp = null; gx().impNat++; return; } // naturalised: the form has outlived its patron's protection
    const O = by(g.by), alive = live(O), bound = alive && (P.overlord === O.id || !!(ST.alliances && ST.alliances.bound && ST.alliances.bound(P.id, O.id)) || (g.how === 'peace' && g.t - S.t < 40 && !!(P.front && P.front.has(O.id)))); // a victor next door, for a while
    const weak = alive && (O.glory < -0.1 || O.stress > 0.65 || O.legit < 0.3 || !!O.gRev);
    const p = (!bound ? 0.65 : weak ? 0.3 : 0.03) * (1.3 - 0.6 * instOf(P));
    if (rnd() >= p) return;
    const sc = scores(P); let to = g.from && sc[g.from] != null ? g.from : null, bv = to ? sc[to] + 0.1 : -9;
    for (const k in sc) if (k !== P.government && sc[k] > bv) { bv = sc[k]; to = k; }
    if (!to) { P.gImp = null; return; }
    const prior = ST.the(P), cur = P.government, why = !alive ? T('gone') : !bound ? T('no longer its protector') : T('weakened');
    setForm(P, to, 'overthrown'); gx().impFell++;
    P.legit = Math.max(P.legit, 0.45);
    ST.chron(P, T('With {o} {why}, the regime it imposed on {p} falls: the {old} is swept away and a {form} takes its place.', { o: alive ? ST.the(O) : ST.zhN(O ? O.name : '?'), why, p: prior, old: T(FORMS[cur].n), form: T(FORMS[to].n) }), { icon: '⚖', key: P.id === E.playerId || (alive && O.id === E.playerId), quiet: P.id !== E.playerId && P.kind !== 'empire' });
  }

  // ---------------- revolutionary zeal, contagion and export ----------------
  const ZEAL_Y = 45;
  const zealOf = P => P && P.gZeal ? P.gZeal.z * clamp(1 - (P.gZeal.t - S.t) / ZEAL_Y, 0, 1) : 0;
  // a revolution has won (endRev): zeal, contagion, credit for the state that inspired or backed it
  function revWon(P, r, L) {
    P.gZeal = { t: S.t, z: clamp(0.45 + 0.35 * P.asab + 0.25 * rnd(), 0, 1) }; gx().zeal++;
    const src = r.cont ? by(r.cont) : null, bk = r.backer ? by(r.backer) : null;
    if (src) {
      gx().contWon++; if (live(src)) src.gExp = (src.gExp || 0) + 1;
      const prev = log.slice().reverse().find(x => x.pid === src.id && x.won === true && x.t - S.t < 120);
      if (L) { L.by = src.id; L.d = (prev && prev.d ? prev.d : 1) + 1; gx().chain = Math.max(gx().chain, L.d); }
    }
    if (live(bk) && bk.government === P.government) { P.gImp = { by: bk.id, t: S.t, from: r.from, to: P.government, how: 'export' }; gx().expWon++; }
    spread(P);
    aiExport(P); // the first years of a revolution are its most expansive
  }
  // the news of a revolution travels: neighbours, trading partners, states of the same script and of the same faith
  // a coalition (new, or an alliance turned coalition) against a zealous revolutionary state: counted once
  function coalSeen(al) { if (!al || al.ended || al.kind !== 'coalition' || !al.vs || zealOf(by(al.vs)) <= 0) return; const s = state.coalIds = state.coalIds || {}; if (s[al.id]) return; s[al.id] = S.t; gx().coal++; }
  const wave = [];
  function spread(P) {
    const sph = ST.identity && ST.identity.sphereOf ? ST.identity.sphereOf(P) : null, fa = ST.faiths && ST.faiths.of ? ST.faiths.of(P) : null;
    const tr = new Map(); for (const t of P.trade || []) tr.set(t.id, t.v);
    const z = zealOf(P); let n = 0;
    for (const Q of ST.alive()) {
      if (Q === P || Q.government === P.government) continue;
      const nb = !!(P.front && P.front.has(Q.id)), tv = tr.get(Q.id) || 0;
      const sameS = sph != null && ST.identity.sphereOf(Q) === sph, sameF = fa != null && ST.faiths.of(Q) === fa;
      if (!nb && !tv && !((sameS || sameF) && ST.d2deg(P.cap, Q.cap) < 30)) continue;
      const c = Math.min(0.9, ((nb ? 0.4 : 0.1) + Math.min(0.25, 0.5 * tv) + (sameS ? 0.15 : 0) + (sameF ? 0.1 : 0)) * (0.7 + 0.5 * z));
      if (c > contOf(Q)) { Q.gCont = +c.toFixed(3); Q.gContT = S.t; Q.gContBy = P.id; n++; if (c >= 0.3) wave.push(Q); }
    }
    for (const Q of wave) if (live(Q)) revCheck(Q); // the news arrives: a wave of risings (1848) where the ground is ready
    wave.length = 0;
    gx().contN += n;
  }
  // how ready a state is to rise for the form `to` (export push and AI agents)
  function readiness(Q, to) {
    const sc = scores(Q); if (sc[to] == null) return null;
    return clamp(0.35 * clamp((Q.stress - 0.3) / 0.5, 0, 1.2) + 0.3 * (1 - Q.legit) + 0.25 * (1 - instOf(Q)) + 0.25 * contOf(Q) + 0.3 * (sc[to] - (sc[Q.government] || 0)), 0, 1.3);
  }
  // agents, money and pamphlets: a revolution for P's form in Q (or weight behind one already under way)
  function exportRev(P, Q, paid) {
    const to = P.government; if (!FORMS[to] || Q.government === to || !live(Q)) return false;
    if (Q.gRev) { if (Q.gRev.to !== to) return false; Q.gRev.sway = clamp((Q.gRev.sway || 0) + (paid ? 0.25 : 0.15), -0.5, 0.5); Q.gRev.backer = P.id; }
    else { if (readiness(Q, to) == null || Q.cells < 3) return false; Q.gCont = Math.max(contOf(Q), 0.5); Q.gContT = S.t; Q.gContBy = P.id; startRev(Q, to, P.id, P.id); Q.gRev.sway = paid ? 0.2 : 0.1; }
    gx().exported++;
    const mine = P.id === E.playerId || Q.id === E.playerId;
    ST.chron(P, T('{p} exports its revolution: agents, arms and money for the partisans of a {form} in {q}.', { p: ST.the(P), q: ST.the(Q), form: T(FORMS[to].n) }), { icon: '🔥', key: mine, quiet: !mine && P.kind !== 'empire', type: 'conflict' });
    return true;
  }
  function aiExport(P) {
    const z = zealOf(P); if (z < 0.25 || P.id === E.playerId || !P.front || rnd() >= 0.35 * z) return;
    let best = null, bv = 0.25;
    for (const o of P.front.keys()) { const Q = by(o); if (!live(Q) || Q.gRev || Q.government === P.government || Q.cells < 3 || Q.id === E.playerId && rnd() < 0.5) continue; const r = readiness(Q, P.government); if (r != null && r > bv) { bv = r; best = Q; } }
    if (best) exportRev(P, best, false);
  }
  // affinity of forms (alliances sums mod.affinity into ties and trust): pre-modern forms on the modern module's two axes
  // [economy plan −1 … market +1, politics closed −1 … open +1]; two modern regimes are left to the modern module. A zealous
  // revolutionary state and any other form are at odds: the counter-revolutionary coalition.
  const IDEO = { monarchy: [0, -0.3], despotate: [-0.2, -0.9], theocracy: [-0.4, -0.6], oligarchy: [0.8, 0.2], republic: [0.4, 0.8], confederacy: [0.2, 0.4] };
  function ideoOf(id) { if (IDEO[id]) return IDEO[id]; const M = ST.ext.get('modern'), R = M && M.REGIMES && M.REGIMES[id]; return R ? R.ideo : null; }
  const AFF = new Map(); // 'a|b' → the forms' affinity (alliances asks for many pairs every tick)
  function formAff(a, b) {
    const k = a + '|' + b; let v = AFF.get(k); if (v !== undefined) return v;
    v = 0; if (IDEO[a] || IDEO[b]) { const x = ideoOf(a), y = ideoOf(b); if (x && y) v = 0.5 * clamp(1 - Math.hypot(x[0] - y[0], x[1] - y[1]) / Math.SQRT2, -1, 1); }
    AFF.set(k, v); return v;
  }
  function affinity(P, Q) {
    const a = P && P.government, b = Q && Q.government; if (!a || !b) return 0;
    let v = formAff(a, b);
    if (a !== b && (P.gZeal || Q.gZeal)) { const z = Math.max(zealOf(P), zealOf(Q)); if (z > 0) v = clamp(v - 0.6 * z, -1, 1); }
    return v;
  }
  // paid pushes towards another state (Relations, Diplomacy): impose your form on a subject; export your revolution
  function dipPlans(P, Q, add, ctx) {
    if (!P.government || !Q.government || P.government === Q.government) return;
    const to = P.government, sc = scores(Q); if (sc[to] == null) return;
    const gap = sc[to] - (sc[Q.government] || 0);
    if (Q.overlord === P.id) {
      const ctl = clamp(gradeF(Q) / 1.6, 0, 1);
      add('govern.impose', 14 * ctx.sz * Math.pow(clamp(1.35 - 1.2 * gap - 0.5 * ctl + 0.4 * instOf(Q), 0.4, 2.2), 1.4), Q.gRev ? T('a revolution is under way there') : ctx.cool, { gap });
    }
    const r = readiness(Q, to), reach = ctx.n > 0 || (P.trade || []).some(t => t.id === Q.id);
    if (Q.gRev && Q.gRev.to !== to) return;
    add('govern.export', 16 * ctx.sz * Math.pow(clamp(1.5 - (r || 0), 0.4, 1.5), 1.5) * (zealOf(P) > 0.2 ? 0.75 : 1) * (Q.kind === 'empire' ? 1.3 : 1),
      !reach ? T('no border or trade: your agents cannot reach them') : Q.cells < 3 ? T('too small for a revolution') : ctx.cool, { ready: r });
  }
  function dipAct(P, Q, act) {
    if (act === 'govern.impose') impose(Q, P, 'paid', true);
    else if (act === 'govern.export') exportRev(P, Q, true);
  }

  // =================================================================
  // module state, hooks
  // =================================================================
  let state = {}, log = [], seeded = false;
  const on = {
    died({ P }) { if (P.id === E.playerId) pending = { pid: P.id, cap: P.cap, name: P.name, t: S.t }; },
    secession: onSecession,
    // a conquered capital or a new client: a zealous state makes a sister regime; others may impose their form by policy
    vassal({ P: V, O }) { if (!live(V) || !live(O) || O.id === E.playerId || !canImpose(V, O)) return; const z = zealOf(O); if (z > 0.2 || rnd() < 1.5 * (IMP[O.government] || 0.1) * gradeF(V)) impose(V, O, z > 0.2 ? 'sister' : 'policy'); },
    // a decisive victor may remake the loser's government as a term of peace (Sparta and the Thirty, 404 BCE)
    peace({ w, winner, loser }) {
      if (!live(winner) || !live(loser) || winner.id === E.playerId || !w || Math.abs(w.score || 0) < 0.45 || !canImpose(loser, winner)) return;
      if (rnd() < ((IMP[winner.government] || 0.1) + 0.6 * zealOf(winner)) * 1.2 * clamp(ST.strength(winner) / Math.max(1, ST.strength(loser)) / 2, 0.3, 1.2)) impose(loser, winner, zealOf(winner) > 0.2 ? 'sister' : 'peace');
    },
    allianceFormed({ al }) { coalSeen(al); },
  };
  function polTick(P, dtY) {
    if (!P.government) { if (!P.gOrigin) P.gOrigin = originOf(P); setForm(P, seedForm(P), 'founding'); }
    if (P.gRev && S.t <= P.gRev.until) endRev(P);
    if (P.died !== null) return;
    const f = formOf(P);
    if (f && f.elite) P.elite = Math.max(0, P.elite - dtY * f.elite * P.elite);
    if (!E.monthly) civicProjects(P, dtY);
    famineTick(P, dtY);
    instTick(P, dtY);
    if (P.gAcT == null || P.gAcT - S.t >= 20 || (P.gEmerg && P.gAcT - S.t >= 10)) stressReview(P);
    if (P.gLag && reached(P.gLag) >= 0.999) P.gLag = null;
  }
  function civicProjects(P, dtY) {
    const f = formOf(P);
    if (f && f.term && P.ruler && P.dynasty && ST.newRuler) { // elected magistrates serve a term
      if (P.gTermY == null) P.gTermY = f.term[0] + rnd() * (f.term[1] - f.term[0]);
      if (P.ruler.from - S.t >= P.gTermY) { ST.newRuler(P); P.gTermY = null; }
    }
    worksTick(P, dtY);
  }
  function polSlow(P) {
    if (!P.government) return;
    review(P); revCheck(P);
    if (P.gImp) imposedCheck(P); else if (P.overlord && P.died === null) aiImpose(P);
    if (P.gZeal) { if (zealOf(P) <= 0) P.gZeal = null; else aiExport(P); }
    if (P.gCont && contOf(P) < 0.02) { P.gCont = 0; P.gContT = null; P.gContBy = null; }
    if ((P.cells >= 30 || P.id === E.playerId || !P.gReach) && (P.gReachT == null || P.gReachT - S.t >= 100 || P.id === E.playerId)) { P.gReachT = S.t; P.gReach = P.cl.length ? lagCurveC(P)[7] : 0; } // years until a decree reaches 7/8 of the people
  }
  const LIVE_L = { despotate: 1, monarchy: 1 }; // their legitimacy reads glory and the dynasty's age, not only the conditions
  function legit(P, L) {
    const f = formOf(P); if (f) { const x = fctx(P); let v = P._gLv; if (P._gLx !== x || P._gLf !== f || LIVE_L[f.id]) { v = 0; try { v = +f.legit(P, x) || 0; } catch (e) {} P._gLv = v; P._gLx = x; P._gLf = f; } L.government = v; } // recomputed with the conditions (fctx)
    if (P.gRev) L.revolution = -0.1;
    if (P.gNew != null && P.gNew - S.t < 40) L.newOrder = -0.04 * (1 - (P.gNew - S.t) / 40); // a new constitution is not yet hallowed by custom
    if (P.gMonV) L.monuments = Math.min(0.12, P.gMonV);
    if (P.gCorvee) L.corvee = -0.06 * P.gCorvee / WORKS.grand;
    if (P.gFamOn) L.famine = P.gFamOn === 'open' ? (P.granary > 0.2 ? 0.05 : 0.01) : P.gFamOn === 'requisition' ? -0.05 : -0.03;
    if (P.gInst != null) { if (f && f.civic) L.constitution = 0.06 * (P.gInst - 0.4); else if (f) L.government += 0.03 * (P.gInst - 0.4); } // a named part where it matters (civic realms)
    if (P.gImp) L.imposed = P.overlord === P.gImp.by ? -0.03 : -0.08;
    if (P.gZeal) { const z = zealOf(P); if (z > 0) L.zeal = 0.05 * z; }
    if (P.gEmerg) L.emergency = -0.03;
  }
  function cohesion(P, C) {
    const f = formOf(P); if (f) { const x = fctx(P); let v = P._gCv; if (P._gCx !== x || P._gCf !== f) { v = 0; try { v = +f.coh(P, C, x) || 0; } catch (e) {} P._gCv = v; P._gCx = x; P._gCf = f; } C.government = v; }
    if (P.gRev) C.revolution = -0.1;
    if (P.gMonV) C.monuments = Math.min(0.04, P.gMonV / 3);
    if (P.gFamOn === 'requisition') C.famine = -0.03;
  }
  function asab(P, AP) { const f = formOf(P); if (f) { const v = +f.asab(P, P.asab) || 0; if (v) AP.government = v; } if (P.gZeal) { const z = zealOf(P); if (z > 0) AP.zeal = 0.004 * z * P.asab; } }
  function drive(P, parts) { const f = formOf(P); if (f && f.drive !== 1) parts.government = f.drive; if (P.gRev) parts.revolution = 0.5; if (P.gZeal) { const z = zealOf(P); if (z > 0) parts.zeal = 1 + 0.25 * z; } }
  function warParts(P, Q, parts) {
    const f = formOf(P); if (f) { const v = +f.war(P, Q) || 1; if (Math.abs(v - 1) > 0.001) parts.government = v; } if (P.gRev) parts.revolution = 0.6;
    if (P.government !== Q.government) { // the revolution carried abroad, and the old order's war on it
      if (P.gZeal) { const z = zealOf(P); if (z > 0) parts.zeal = 1 + 0.5 * z; }
      if (Q.gZeal) { const z = zealOf(Q); if (z > 0) parts.counterRev = 1 + 0.3 * z; }
    }
  }
  function tradeV(v, A, B) { const a = formOf(A), b = formOf(B); return v * (a ? a.trade : 1) * (b ? b.trade : 1); }
  function strength(s, P) { const f = formOf(P); let m = f ? f.str : 1; if (P.gRev) m *= 0.85; if (P.gFamOn === 'requisition') m *= 1.06; if (P.gZeal) m *= 1 + 0.15 * zealOf(P); return s * m; } // zeal: mass levies
  function styleKind(P) { const f = formOf(P); return f && f.title ? f.title : undefined; }
  function civic(P) { const f = formOf(P); return f ? !!f.civic : undefined; } // the core reads it (ST.civic): no dynasty, no regnal numbers, elective succession
  function aiPolicy(P, pol, init) {
    if (init && !P.gOrigin) { P.gOrigin = originOf(P); originBudget(P, P.gOrigin); }
    if (P.id === E.playerId && !init) return;
    const tre = P.treasury || 0;
    P.gWorks = P.kind === 'nomad' ? 'none' : (P.kind === 'empire' && tre > 1.2 && rnd() < 0.2) || (P.legit < 0.45 && tre > 1 && rnd() < 0.15) ? 'grand' : tre > 0.6 && rnd() < 0.25 ? 'modest' : 'none';
    const atWar = ST.warsOf ? ST.warsOf(P.id).length > 0 : false;
    P.gFamine = P.kind === 'nomad' || P.bureau < 0.15 ? 'flee' : P.government === 'despotate' || atWar ? (rnd() < 0.6 ? 'requisition' : 'open') : P.granary >= 1 ? 'open' : rnd() < 0.5 ? 'open' : 'flee';
  }
  function tick() {
    instN++;
    if (pending && !live(by(E.playerId))) continuity(); else if (pending) pending = null;
  }
  let scanN = 0;
  function slowEarly() { if (!chiefs.length && scanN === 0 || scanN++ % (chiefs.length > 3 ? 3 : 6) === 0) scanChiefs(); } // every ~150 years (~300 once few chiefdoms are left)
  function slow() {
    monSlow(); ntSlow();
    if (ST.alliances && ST.alliances.alliances && ST.alive().some(P => P.gZeal)) for (const al of ST.alliances.alliances) coalSeen(al);
    if (isFree()) { E.plOffered = true; E.plAskT = S.t; } // a free people is not asked again to lead a state
    seeded = true;
  }

  // =================================================================
  // recognition
  // =================================================================
  const R = ST.recog;
  if (R) {
    R.destiny({ id: 'reformer', n: 'the reformer', ic: '📜', desc: 'changed its constitution by reform, and the new order held', minAge: 50,
      score: P => { const e = (P.gHist || []).slice().reverse().find(x => x.how === 'reform'); return e && P.government === e.to ? (e.t - S.t) / 100 * (P.legit >= 0.35 ? 1 : 0.8) : 0; } });
    R.destiny({ id: 'revsurvivor', n: 'survivor of revolution', ic: '🔥', desc: 'came through a revolution, whichever side won, and held together',
      score: P => { const e = (P.gHist || []).slice().reverse().find(x => x.how === 'revolution' || x.how === 'crushed'); return e ? Math.min((e.t - S.t) / 60, P.cells / Math.max(1, 0.7 * (e.cells || P.cells))) : 0; } });
    R.destiny({ id: 'builder', n: 'a monument builder', ic: '🗿', desc: 'three great monuments of its rulers still stand', score: P => standing(P) / 3 });
    R.destiny({ id: 'commonwealth', n: 'a lasting republic', ic: '🏛', desc: 'three centuries ruled by citizens or councils', score: P => { const f = formOf(P); return f && f.civic && P.govSince != null ? (P.govSince - S.t) / 300 : 0; } });
    R.destiny({ id: 'hears', n: 'a realm that hears', ic: '📯', desc: 'a great realm whose decrees reach its far provinces within a generation', minAge: 100,
      score: P => P.cells >= 40 && P.gReach > 0 ? Math.min(P.cells / 60, 20 / Math.max(1, P.gReach)) : 0 });
    R.destiny({ id: 'providence', n: 'a provident state', ic: '🌾', desc: 'opened its granaries in a famine and kept the mandate', score: P => (P.gFamOk || 0) / 2 });
    R.destiny({ id: 'republic500', n: 'a republic for five centuries', ic: '🏛', desc: 'five hundred years ruled by citizens or councils, its constitution still sound', minAge: 300,
      score: P => { const f = formOf(P); return f && f.civic && P.govSince != null ? (P.govSince - S.t) / 500 * (instOf(P) >= 0.4 ? 1 : 0.9) : 0; } });
    R.destiny({ id: 'caesar', n: 'Caesar', ic: '🦅', desc: 'its republic fell to a victorious general, who made himself sole ruler', score: P => P.gCaesar != null && P.gCaesar - S.t < 400 ? 1 : 0 });
    R.destiny({ id: 'exporter', n: 'exporter of revolution', ic: '🚩', desc: 'its form spread abroad: sister regimes, and revolutions it inspired or backed', score: P => (P.gExp || 0) / 3 });
    // an age of revolutions: risings in the last century, and more when they spread from one state to the next
    R.era({ id: 'revolutions', n: 'An age of revolutions', ic: '🔥', scope: 'world', minYrs: 60,
      score: () => { let n = 0; for (const x of log) if (x.t - S.t <= 100) n += x.by ? 1.5 : 1; return n / 3; }, startText: () => T('An age of revolutions: thrones and councils fall across the world.'), endText: (c, rec) => T('The age of revolutions is over after {y} years.', { y: Math.round(rec.from - S.t) }) });
    R.record({ id: 'oldRepublic', n: 'Oldest republic', value: P => { const f = formOf(P); return f && f.civic && P.govSince != null ? P.govSince - S.t : 0; }, fmt: v => T('{n} years', { n: Math.round(v) }), min: 200, text: '{p} is now the oldest republic on earth ({v}).' });
  }

  // =================================================================
  // UI
  // =================================================================
  const K = () => ST.uiKit;
  const fname = id => FORMS[id] ? FORMS[id].ic + ' ' + T(FORMS[id].n) : id;
  const HOW = { reform: 'reform', revolution: 'revolution', crushed: 'revolution crushed', coup: 'counter-coup', founding: 'founding', seized: 'seized by force', coupFailed: 'coup defeated', emergency: 'emergency rule', restoration: 'restoration', imposed: 'imposed by a patron', overthrown: 'imposed regime overthrown' };
  const INST_N = { tenure: 'years under one form', lawcode: 'law code', bureaucracy: 'bureaucracy', handovers: 'peaceful handovers', wars: 'long wars', inequality: 'inequality (elite pressure)', overextension: 'overextension', generals: 'armies loyal to generals', emergency: 'crises and emergency rule', imposed: 'imposed from abroad' };
  function instSection(P, own) {
    const k = K(), esc = k.esc, H = instOf(P), f = formOf(P), parts = instRates(P, {}), per = {};
    for (const key in parts) per[key] = parts[key] * 100; // points per century
    const word = H >= 0.7 ? T('hallowed') : H >= 0.45 ? T('sound') : H >= 0.25 ? T('worn') : T('hollow');
    let h = k.meter(T('Institutions ⓘ'), H, 'coh', T('Constitutional norms: how far the rules of the game bind those who hold power. They grow with time under one form, law codes, bureaucracy and peaceful handovers, and wear away under long wars, inequality, overextension, armies loyal to their generals, crises and revolutions. Healthy institutions resist reform and revolution and defeat coups; hollow ones give way, and in a republic a coup then ends the constitution.'), word + ' ' + k.pct(H))
      + k.chips(per, false, null, Object.fromEntries(Object.entries(INST_N).map(([a, b]) => [a, T(b)])));
    if (f && f.civic) h += `<div class="small m">${T('Coup risk ×{x} from the state of the constitution; a successful coup now would {w}.', { x: coupMul(P).toFixed(2), w: H < 0.4 ? T('end the {form}', { form: T(f.n) }) : T('more likely fail, or bend the offices without ending them') })}</div>`;
    const z = zealOf(P), c = contOf(P);
    if (z > 0) h += `<div class="small">🚩 ${T('Revolutionary zeal {x}: a rally behind the new order, mass levies, and war on rival forms for another {n} years.', { x: k.pct(z), n: Math.max(1, Math.round(ZEAL_Y - (P.gZeal.t - S.t))) })}</div>`;
    if (c > 0.05) { const Q = by(P.gContBy); h += `<div class="small bad">🔥 ${T('Revolutionary contagion {x} from {q}: a rising here is likelier.', { x: k.pct(c), q: esc(Q ? Q.name : '?') })}</div>`; }
    if (P.gImp) { const O = by(P.gImp.by); h += `<div class="small">⛓ ${T('Imposed by {o} ({t}): the regime leans on its patron and falls if the patron weakens or the bond ends.', { o: esc(O ? O.name : '?'), t: k.when(P.gImp.t) })}</div>`; }
    if (P.gEmerg) h += `<div class="small">⏳ ${T('Emergency rule since {t}: the {form} may be restored once the crisis passes.', { t: k.when(P.gEmerg.t), form: T(FORMS[P.gEmerg.from] ? FORMS[P.gEmerg.from].n : '?') })}</div>`;
    return h;
  }
  function formTerms(P) {
    const f = formOf(P); if (!f) return {};
    const x = fctx(P), o = {};
    try { o.legitimacy = +f.legit(P, x) || 0; } catch (e) {}
    try { o.cohesion = +f.coh(P, P.cohParts || {}, x) || 0; } catch (e) {}
    return o;
  }
  function govTab(P, own) {
    const k = K(), esc = k.esc, f = formOf(P); if (!f) return `<div class="small">${T('No form of government yet.')}</div>`;
    let h = `<div class="lbl" data-tip="${esc(T('Forms of government emerge from conditions: the ruling people\'s rank and law, its faith, trade and budget. Each has modest effects; conditions that favour another form bring reform in a settled realm and revolution in a troubled one.'))}">${T('Government ⓘ')}</div>`;
    h += `<div class="small">${DETAILS(`<b>${f.ic} ${T(f.n)}</b>`, T('since {t}', { t: k.when(P.govSince != null ? P.govSince : P.born) }), P.gOrigin && ORIGINS[P.gOrigin] && T('origin: {o}', { o: ORIGINS[P.gOrigin].ic + ' ' + T(ORIGINS[P.gOrigin].n) }))}</div>`;
    h += `<div class="small m">${T(f.desc)} ${T(f.fx)}</div>`;
    const terms = formTerms(P), mult = {};
    if (f.drive !== 1) mult.drive = f.drive; if (f.str !== 1) mult.strength = f.str; if (f.trade !== 1) mult.trade = f.trade;
    h += k.chips(terms, false, null, { legitimacy: T('legitimacy'), cohesion: T('cohesion') }) + k.chips(mult, true, null, { drive: T('expansion drive'), strength: T('army strength'), trade: T('trade') });
    h += instSection(P, own);
    if (P.gRev) {
      const p = revOdds(P);
      h += `<div class="lbl">${T('🔥 Revolution')}</div><div class="small">${T('Partisans of a {form} have risen against the {old} ({t}). Their chance of winning: {x}. It ends within {n} years.', { form: T(FORMS[P.gRev.to].n), old: T(FORMS[P.gRev.from] ? FORMS[P.gRev.from].n : 'Monarchy'), t: k.when(P.gRev.t), x: k.pct(p), n: Math.max(1, Math.round(S.t - P.gRev.until)) })}</div>`;
      if (own) for (const pl of ST.ext.plans(P).filter(x => x.mod === 'govern' && x.act === 'sway')) h += k.tpButton(`data-xact="govern:sway" data-arg="${pl.arg}"`, pl.arg === 'rev' ? T('🔥 Back the revolution') : T('🛡 Back the old order'), pl.cost, pl.key, pl.reason, T('Money, arms and your people\'s weight behind one side: its chance of winning rises by a quarter.'));
    }
    // the forms and what favours each
    const sc = scores(P), cur = sc[P.government] != null ? sc[P.government] : 0, mx = Math.max(0.01, ...Object.values(sc));
    const plans = own ? ST.ext.plans(P).filter(x => x.mod === 'govern' && x.act === 'reform') : [];
    h += `<div class="lbl" data-tip="${esc(T('How far today\'s conditions favour each form. A reform is cheap towards a form conditions already favour, and dear (with a real risk of a counter-coup) against them.'))}">${T('What conditions favour ⓘ')}</div>`;
    for (const id of Object.keys(sc).sort((a, b) => sc[b] - sc[a])) {
      const F2 = FORMS[id], pl = plans.find(x => x.arg === id);
      h += `<div class="stm" data-tip="${esc(T(F2.desc) + ' ' + T(F2.fx))}"><div class="stml"><span>${F2.ic} ${T(F2.n)}${id === P.government ? ' ' + T('(now)') : ''}</span><b>${(sc[id] - cur >= 0 ? '+' : '') + (sc[id] - cur).toFixed(2)}</b></div>${k.bar(sc[id] / mx, id === P.government ? 'leg' : 'trade')}</div>`;
      if (pl) h += k.tpButton(`data-xact="govern:reform" data-arg="${id}"`, T('📜 Reform towards a {form}', { form: T(F2.n) }), pl.cost, pl.key, pl.reason, T('Risk of a counter-coup: {x}. It falls when conditions favour the new form, the elite is small and legitimacy high.', { x: k.pct(pl.risk) }));
    }
    const hist = (P.gHist || []).slice(-6).reverse();
    if (hist.length) h += `<div class="lbl">${T('Constitutional history')}</div>` + hist.map(e => `<div class="small">${SEQ(k.when(e.t), `${T(HOW[e.how] || e.how)}: ${fname(e.from)}${e.to !== e.from ? ' → ' + fname(e.to) : ''}${e.paid ? ' ' + T('(your push)') : ''}`)}</div>`).join('');
    // monuments
    if (P.kind !== 'nomad') {
      const mons = P.gMon || [];
      h += `<div class="lbl" data-tip="${esc(T('Great works raised by the state: each adds legitimacy and prestige to the capital while it stands, and outlasts its builders as a ruin. Pay for them from the treasury (Policy & budget), with forced labour when the treasury is empty, or with statecraft.'))}">${T('Monuments ⓘ')}</div>`;
      h += mons.length ? mons.slice(-8).map(m => `<div class="small">🗿 ${DETAILS(esc(m.n), k.when(m.t), isRuined(m) && T('in ruins'))}</div>`).join('') : `<div class="small m">${T('None yet.')}</div>`;
      h += `<div class="small">${DETAILS(T('Works under way: {x}', { x: k.pct(clamp(P.gProg || 0, 0, 1)) }), P.gMonV && T('prestige +{x} legitimacy', { x: Math.round(Math.min(0.12, P.gMonV) * 100) }))}</div>`;
      if (own) { const pl = ST.ext.plans(P).find(x => x.mod === 'govern' && x.act === 'monument'); if (pl) h += k.tpButton('data-xact="govern:monument"', T('🗿 Raise a monument now'), pl.cost, pl.key, pl.reason, T('Your people\'s labour and devotion finish the next monument at once.')); }
    }
    return h;
  }
  // items on one line, as the realm panel joins them (States.uiKit, else js/i18n.js): English "a, b" and "head (a, b)",
  // Chinese the middle dot; null, false and '' parts are dropped
  const keepPart = x => x !== null && x !== undefined && x !== false && x !== '';
  const joinFn = (k, f) => (...a) => { const g = (ST.uiKit && ST.uiKit[k]) || (typeof window !== 'undefined' && window[k]); return g ? g(...a) : f(...a); };
  const SEQ = joinFn('SEQ', (...a) => a.flat(Infinity).filter(keepPart).join(', '));
  const DETAILS = joinFn('DETAILS', (h, ...a) => { const x = SEQ(...a); return !x ? h : keepPart(h) ? h + ' (' + x + ')' : x; });
  // policy tab: famine order, works, the reach of decrees, the revenue curve
  function polSection(P, own) {
    const k = K(), esc = k.esc, dis = own ? '' : 'disabled';
    let h = '';
    if (P.kind !== 'nomad') {
      const fr = FAMINE[P.gFamine] ? P.gFamine : 'open';
      h += `<div class="lbl" data-tip="${esc(T('What the state does when harvests fail. It acts only during a famine (a drought or a sudden loss of people).'))}">${T('When famine strikes ⓘ')}</div><div class="stopts">${Object.entries(FAMINE).map(([v, [n, d]]) => `<button data-xui="govern" data-op="famine" data-v="${v}" class="${fr === v ? 'on' : ''}" data-tip="${esc(T(d))}" ${dis}>${T(n)}</button>`).join('')}</div><div class="small">${T(FAMINE[fr][1])}${P.gFamOn ? ' <b>' + T('Famine now.') + '</b>' : ''}</div>`;
      const wk = WORKS[P.gWorks] != null ? P.gWorks : 'none', WN = { none: ['No great works', 'No monuments are built.'], modest: ['🗿 Modest works', 'About 1% of a year\'s revenue a year goes to monuments.'], grand: ['🏯 Grand works', 'About 3.5% of a year\'s revenue a year: a monument every few decades — and forced labour when the treasury is empty.'] };
      h += `<div class="lbl">${T('Great works')}</div><div class="stopts">${Object.entries(WN).map(([v, [n, d]]) => `<button data-xui="govern" data-op="works" data-v="${v}" class="${wk === v ? 'on' : ''}" data-tip="${esc(T(d))}" ${dis}>${T(n)}</button>`).join('')}</div><div class="small">${T(WN[wk][1])}${P.gCorvee ? ' <b>' + T('The treasury is empty: forced labour.') + '</b>' : ''}</div>`;
    }
    // the reach of decrees
    const r = P.gReach || 0;
    h += `<div class="lbl" data-tip="${esc(T('A new tax rate, faith or subjects policy reaches the far provinces later: messengers, scribes and governors take time. Roads, bureaucracy and a compact realm shorten it.'))}">${T('The reach of decrees ⓘ')}</div>`;
    h += `<div class="small">${T('A decree reaches 7 of 8 subjects in about {n} years.', { n: Math.max(1, Math.round(r)) })}${P.gLag ? ' ' + T('Your last decree is in force for {x} of the people.', { x: '<b>' + k.pct(reached(P.gLag)) + '</b>' }) : ''}</div>`;
    // the revenue curve
    const yc = yieldCurve(P);
    if (yc && P.kind !== 'nomad') {
      const Wd = 280, Hd = 70, ym = Math.max(1e-9, ...yc.pts.map(p => Math.max(p[1], p[2]))), X = t => ((t - 0.05) / 0.4 * Wd).toFixed(1), Y = v => (Hd - 3 - v / ym * (Hd - 8)).toFixed(1);
      const now = yc.pts.map(p => X(p[0]) + ',' + Y(p[1])).join(' '), long = yc.pts.map(p => X(p[0]) + ',' + Y(p[2])).join(' ');
      const vl = (t, col, dash) => t >= 0.05 && t <= 0.45 ? `<line x1="${X(t)}" x2="${X(t)}" y1="0" y2="${Hd}" stroke="${col}" stroke-width="1" ${dash ? 'stroke-dasharray="3 3"' : ''}/>` : '';
      h += `<div class="lbl" data-tip="${esc(T('Expected land tax at each rate, at today\'s custom. Above custom, evasion and lost legitimacy eat the gain; the long-run curve also counts the legitimacy the rate would settle at. Custom slowly follows the rate you keep.'))}">${T('Revenue and the tax rate ⓘ')}</div>`;
      h += `<svg viewBox="0 0 ${Wd} ${Hd}" style="width:100%;height:${Hd}px;display:block" preserveAspectRatio="none">${vl(yc.thr, '#888', true)}${vl(yc.decree, '#ffcd46', false)}<polyline points="${now}" fill="none" stroke="#8fb4ff" stroke-width="1.3" stroke-dasharray="4 2"/><polyline points="${long}" fill="none" stroke="#7fdc8f" stroke-width="1.6"/></svg>`;
      h += `<div class="small">${SEQ(`<span style="color:#7fdc8f">━</span> ${T('long run')}`, `<span style="color:#8fb4ff">┅</span> ${T('now')}`, `<span style="color:#ffcd46">│</span> ${T('your rate {x}', { x: k.pct(yc.decree) })}`, `<span style="color:#888">┆</span> ${T('custom tolerates {x}', { x: k.pct(yc.thr) })}`)}<br>${T('The long-run yield peaks near {x}.', { x: '<b>' + k.pct(yc.peak) + '</b>' })}</div>`;
    }
    return h;
  }
  function ovrSection(P) {
    const k = K(), f = formOf(P); if (!f) return '';
    let h = `<div class="small">${DETAILS(f.ic + ' ' + T(f.n), P.gOrigin && ORIGINS[P.gOrigin] && ORIGINS[P.gOrigin].ic + ' ' + T(ORIGINS[P.gOrigin].n), standing(P) && T('{n} monuments', { n: standing(P) }))}</div>`;
    if (P.gRev) h += `<div class="small bad">🔥 ${T('Revolution: partisans of a {form} are in arms.', { form: T(FORMS[P.gRev.to].n) })}</div>`;
    if (P.gFamOn) h += `<div class="small bad">🌾 ${T('Famine. Standing order: {r}.', { r: T(FAMINE[P.gFamOn][0]) })}</div>`;
    if (P.gImp) { const O = by(P.gImp.by); h += `<div class="small">⛓ ${T('A regime imposed by {o}.', { o: k.esc(O ? O.name : '?') })}</div>`; }
    if (zealOf(P) > 0.05) h += `<div class="small">🚩 ${T('Revolutionary zeal {x}.', { x: k.pct(zealOf(P)) })}</div>`;
    if (P.gEmerg) h += `<div class="small bad">⏳ ${T('Emergency rule.')}</div>`;
    return h;
  }
  // the pick screen: a player with no state
  function pickSection() {
    const k = K(), esc = k.esc, d = S.deme(S.trackedId); if (!d || !d.alive) return '';
    let h = '';
    if (lastFall && lastFall.t - S.t < 300) {
      const L = lastFall.list.map(by).filter(live);
      if (L.length) h += `<div class="lbl">${T('🏚 Your realm has fallen')}</div><div class="small">${T('{p} is no more. These states of your people carry on:', { p: esc(lastFall.name) })}</div>` + L.map(Q => `<button class="stpick" data-id="${Q.id}">${k.flagOf(Q, 24)}<span class="n">${esc(Q.name)}${F.own[lastFall.cap != null ? lastFall.cap : -1] === Q.id ? '<br><span class="m">' + T('holds your old capital') + '</span>' : ''}</span><span class="p">${k.fmtPop(Q.pop)}</span></button>`).join('');
    }
    // founding
    const fp = foundPlan(d);
    if (fp.c >= 0 || fp.reason) {
      h += `<div class="lbl" data-tip="${esc(T('Chiefs who gather tribute from many villages are one step from kingship. You can push your people across it: cheap where a state would soon form anyway (dense grain land hemmed in by desert, sea or mountains, chiefs of long standing, a state next door), very dear elsewhere. The origin sets the first government and budget.'))}">${T('🪶 Found a state ⓘ')}</div>`;
      if (fp.ch) h += `<div class="small">${T('Paramount chiefdom in {r} since {t}: {x} of the way to a state.', { r: T(W.REGIONS[W.region[fp.c]]), t: k.when(fp.ch.since), x: k.pct(Math.min(1, fp.ch.lv)) })} <button class="mini" data-fly="${fp.c}">◎</button></div>`;
      else if (fp.c >= 0) h += `<div class="small">${T('No chiefdom yet; your best land has {x} of a state\'s potential.', { x: k.pct(Math.min(1, fp.fp / 0.42)) })} <button class="mini" data-fly="${fp.c}">◎</button></div>`;
      if (fp.reason) h += `<div class="small m">⛔ ${esc(fp.reason)}</div>`;
      else for (const o of Object.keys(ORIGINS)) h += k.tpButton(`data-xui="govern" data-op="found" data-v="${o}"`, ORIGINS[o].ic + ' ' + T('Found it as a {o}', { o: T(ORIGINS[o].n).toLowerCase() }), fp.costs[o], 'x:govern:found:' + o, null, T(ORIGINS[o].d), 'tp');
    }
    // a rising of your people
    const rp = risingPlan(d);
    if (rp.P) {
      h += `<div class="lbl" data-tip="${esc(T('Your people live as subjects of another state. A rising is cheap when they are restless (ethnic tension, a stressed and illegitimate state) and dear against a strong, accepted one. It often starts a war of independence.'))}">${T('✊ A war of liberation ⓘ')}</div>`;
      h += `<div class="small">${T('{n} of your people live under {p}; readiness to rise {x}.', { n: k.fmtPop(rp.P.comp[d.id] || 0), p: '<b>' + esc(rp.P.name) + '</b>', x: k.pct(Math.min(1, rp.ready)) })}</div>`;
      h += k.tpButton('data-xui="govern" data-op="rise"', T('✊ Raise the rising'), rp.cost, 'x:govern:rise', rp.reason, T('Your people break away from {p} where they are the majority and you lead their new state.', { p: rp.P.name }), 'tp');
    }
    // remaining free
    const free = isFree();
    h += `<div class="lbl" data-tip="${esc(T('You can stay on the people layer: guide your people with their own levers, and leave states to others. A people that stays mostly outside the states around it for centuries becomes the never-taxed.'))}">${T('⛰ Outside the state ⓘ')}</div>`;
    h += `<div class="small">${T('{x} of your people live under a state; {n} states are within reach of your land.', { x: k.pct(dShare(d)), n: statesNear(d) })}${freeYears(d) > 0 ? ' ' + T('Free while surrounded for {n} years.', { n: Math.round(freeYears(d)) }) : ''}</div>`;
    h += `<div class="stact"><button data-xui="govern" data-op="free" data-v="${free ? 0 : 1}" class="mini">${free ? T('Free: allow offers to lead a state again') : T('Remain free (no more offers to lead a state)')}</button></div>`;
    return h;
  }
  function wldSection() {
    const k = K(), esc = k.esc, cnt = {}, pop = {}; let tot = 0;
    for (const P of ST.alive()) { const g = P.government || '?'; cnt[g] = (cnt[g] || 0) + 1; pop[g] = (pop[g] || 0) + P.pop; tot += P.pop; }
    let h = `<div class="lbl">${T('Forms of government')}</div>` + Object.keys(cnt).filter(g => FORMS[g]).sort((a, b) => pop[b] - pop[a]).map(g => `<div class="small">${DETAILS(fname(g), T('{n} states', { n: cnt[g] }), T('{x} of governed people', { x: k.pct(pop[g] / Math.max(1, tot)) }))}</div>`).join('');
    const recent = log.slice(-5).reverse();
    if (recent.length) h += `<div class="lbl">${T('Revolutions')}</div>` + recent.map(x => `<div class="small">${DETAILS(`${esc(x.name)}: ${fname(x.from)} → ${fname(x.to)}`, k.when(x.t), x.won == null ? T('under way') : x.won ? T('won') : T('crushed'), x.by && by(x.by) && T('spread from {s}', { s: esc(by(x.by).name) }))}</div>`).join('');
    // imposed regimes and revolutionary states
    const imp = [], zl = []; for (const P of ST.alive()) { if (P.gImp) imp.push(P); if (zealOf(P) > 0.05) zl.push(P); }
    if (imp.length) h += `<div class="lbl" data-tip="${esc(T('Regimes set up by a patron in a client, a puppet or a conquered land, or brought to power by an exported revolution. They lean on the patron: when it weakens, loses a war or the bond ends, they tend to fall.'))}">${T('Imposed regimes ⓘ')}</div>`
      + `<div class="small">${T('{n} states are ruled by a regime imposed from abroad.', { n: imp.length })}</div>`
      + imp.sort((a, b) => b.pop - a.pop).slice(0, 6).map(P => { const O = by(P.gImp.by); return `<div class="small" data-pid="${P.id}">⛓ ${DETAILS(esc(P.name), fname(P.government), T('imposed by {o}', { o: esc(O ? O.name : '?') }), k.when(P.gImp.t))}</div>`; }).join('');
    if (zl.length) h += `<div class="lbl">${T('Revolutionary states')}</div>` + zl.map(P => `<div class="small" data-pid="${P.id}">🚩 ${DETAILS(esc(P.name), fname(P.government), T('zeal {x}', { x: k.pct(zealOf(P)) }))}</div>`).join('');
    const nCh = chiefs.length, nPar = chiefs.filter(c => c.lv >= 0.6 || c.n >= 6).length;
    if (nCh) h += `<div class="small">🪶 ${T('{n} chiefdoms beyond the states, {m} of them paramount.', { n: nCh, m: nPar })}</div>`;
    return h;
  }
  function paintGov(data) {
    const own = F.own, li = W.landIdx;
    for (let q = 0; q < li.length; q++) { const c = li[q], o = own[c]; if (!o) continue; const P = by(o), f = formOf(P); if (!f) continue; const j = c * 4, col = f.colour; data[j] = col[0]; data[j + 1] = col[1]; data[j + 2] = col[2]; data[j + 3] = P.gRev ? 230 : 160; }
  }
  function paintChief(data) {
    const own = F.own, li = W.landIdx;
    for (let q = 0; q < li.length; q++) { const c = li[q], j = c * 4; if (own[c]) { data[j] = 120; data[j + 1] = 120; data[j + 2] = 130; data[j + 3] = 70; } }
    if (!chiefIdx) return;
    for (const c of chiefSet) { const ch = chiefs[chiefIdx[c]]; if (!ch) continue; const j = c * 4, v = clamp(ch.lv, 0, 1.2); data[j] = 230; data[j + 1] = Math.round(190 - 90 * v); data[j + 2] = 60; data[j + 3] = Math.round(90 + 110 * Math.min(1, v)); }
  }
  function tip(c) {
    if (!chiefIdx || F.own[c] || chiefIdx[c] < 0) return '';
    const ch = chiefs[chiefIdx[c]]; if (!ch) return ''; const d = demeOf(ch.d), k = K();
    return T(ch.lv >= 0.6 || ch.n >= 6 ? '🪶 Paramount chiefdom of the {d} (since {t}): {x} of the way to a state' : '🪶 Chiefdom of the {d} (since {t}): {x} of the way to a state', { d: k.esc(d ? d.name : '?'), t: k.when(ch.since), x: k.pct(Math.min(1, ch.lv)) });
  }
  function click(ds, P) {
    const op = ds.op;
    if (op === 'famine' && P && P.id === E.playerId && FAMINE[ds.v]) { P.gFamine = ds.v; E.ver++; }
    else if (op === 'works' && P && P.id === E.playerId && WORKS[ds.v] != null) { P.gWorks = ds.v; E.ver++; }
    else if (op === 'found') { const ok = doFound(ds.v); if (typeof window !== 'undefined' && window.GameAudio) window.GameAudio.cueEffect(ok ? 'milestone' : 'unavailable'); }
    else if (op === 'rise') { const ok = doRising(); if (typeof window !== 'undefined' && window.GameAudio) window.GameAudio.cueEffect(ok ? 'milestone' : 'unavailable'); }
    else if (op === 'free') setFree(ds.v === '1');
  }

  // =================================================================
  // registration
  // =================================================================
  const mod = {
    order: 55,
    polFields: {
      government: null, govSince: null,          // the form (FORMS id) and since when (S.t); this module is their only owner (the core reads them: ST.civic, ST.GOV)
      gOrigin: null,                             // temple | warchief | trade
      gHist: () => [],                           // [{ t, from, to, how: reform|revolution|crushed|coup, paid, cells }]
      gRev: null,                                // a revolution under way: { to, from, t, until, sway, cells }
      gRevT: null, gNew: null, gCoupT: null, gTermY: null,
      gWorks: 'none', gProg: 0, gMon: () => [], gMonV: 0, gCorvee: 0,
      gFamine: 'open', gFam: null, gFamOn: null, gFamOk: 0, gFled: 0,
      gLast: null, gLag: null, gReach: 0, gReachT: null,        // the decree in force, a decree on its way, years for it to reach 7/8 of the people
      gInst: null, gWarY: 0, gAcT: null,         // institutional health 0–1 (null: seeded on the next tick), years at war (decaying, ~60 y), last stress review
      gEmerg: null,                              // emergency rule: { from, to, t }
      gImp: null,                                // an imposed regime: { by (patron id), t, from, to, how: policy | sister | paid | export }
      gZeal: null, gCont: 0, gContT: null, gContBy: null, // revolutionary zeal { t, z }; contagion from a neighbour's revolution (decays, e-fold 40 y)
      gExp: 0, gCaesar: null,                    // forms exported (sister regimes, revolutions inspired or backed); when a general ended its republic
    },
    transient: ['_gx', '_gxT', '_gLv', '_gLx', '_gLf', '_gCv', '_gCx', '_gCf', '_gCM', '_gCMT', '_gSc', '_gScT', '_gInDt', '_gIF', '_gIFT', '_gIFp', '_gLC', '_gSt', '_gStT', '_gStN'],
    reset() { state = {}; log = []; warSet = null; monLive = null; chiefs = []; pending = null; lastFall = null; seeded = false; if (chiefCell) { chiefCell.fill(0); chiefIdx.fill(-1); } chiefSet = []; },
    serialize: () => ({ state, log, chiefs, lastFall }),
    deserialize(o) {
      seeded = !!o; // an older save: chiefdoms and destinies already present are not news
      if (o) { state = o.state || {}; log = Array.isArray(o.log) ? o.log : []; chiefs = Array.isArray(o.chiefs) ? o.chiefs : []; lastFall = o.lastFall || null; }
      // a save from before forms existed (or one that lost them): give every living realm its form now, not at the next tick,
      // so the state window and anything reading P.government right after a load sees one
      for (const P of ST.alive()) if (!P.government || !FORMS[P.government]) { if (!P.gOrigin) P.gOrigin = originOf(P); P.government = null; setForm(P, seedForm(P), 'founding'); }
    },
    month(dt) { for (const P of ST.alive()) civicProjects(P, dt); },
    polTick, polSlow, legit, cohesion, asab, drive, warParts, tradeV, strength, styleKind, civic, policyView, aiPolicy, formation, faultCells, faultText, tick, slowEarly, slow, affinity, dipPlans, dipAct,
    plans(P) { return reformPlans(P).concat(monPlan(P), swayPlans(P)); },
    act(P, a, pln) {
      if (a === 'reform' && FORMS[pln.arg]) doReform(P, pln.arg, pln);
      else if (a === 'monument') raiseMonument(P, true);
      else if (a === 'sway' && P.gRev) { P.gRev.sway = clamp((P.gRev.sway || 0) + (pln.arg === 'rev' ? 0.25 : -0.25), -0.5, 0.5); ST.chron(P, T(pln.arg === 'rev' ? 'Your people throw their weight behind the revolution in {p}.' : 'Your people rally to the old order in {p}.', { p: ST.the(P) }), { icon: '🔥', key: true }); }
    },
    on,
    check() {
      const bad = [];
      for (const P of ST.alive()) {
        if (P.government && !FORMS[P.government]) bad.push(`P${P.id} unknown form ${P.government}`);
        for (const k of ['gProg', 'gMonV', 'gCorvee']) if (!Number.isFinite(P[k] || 0)) bad.push(`P${P.id}.${k} NaN`);
        if (P.gRev && (!FORMS[P.gRev.to] || !Number.isFinite(P.gRev.until))) bad.push(`P${P.id} bad revolution`);
        if (P.gLag && !(P.gLag.curve && P.gLag.curve.length === 9 && P.gLag.curve.every(Number.isFinite))) bad.push(`P${P.id} bad decree lag`);
        if (P.gLag && !Number.isFinite(P.gLag.from.tax)) bad.push(`P${P.id} lag tax NaN`);
        if (P.gInst != null && !(P.gInst >= 0 && P.gInst <= 1)) bad.push(`P${P.id} institutions ${P.gInst}`);
        if (!Number.isFinite(P.gWarY || 0)) bad.push(`P${P.id} gWarY NaN`);
        if (P.gImp && !FORMS[P.gImp.to]) bad.push(`P${P.id} bad imposed regime`);
      }
      return bad;
    },
    debugSummary() {
      const cnt = {}; for (const P of ST.alive()) cnt[P.government || '-'] = (cnt[P.government || '-'] || 0) + 1;
      const won = log.filter(x => x.won === true).length, lost = log.filter(x => x.won === false).length, now = ST.alive().filter(P => P.gRev).length;
      let ref = 0, paid = 0, mons = 0, lag = 0; for (const P of E.list) { for (const e of P.gHist || []) if (e.how === 'reform') { ref++; if (e.paid) paid++; } mons += (P.gMon || []).length; } for (const P of ST.alive()) if (P.gLag) lag++;
      const x = gx(), A = ST.alive(); let hs = 0, hc = 0, nc = 0, imp = 0, z = 0; for (const P of A) { hs += instOf(P); if (formOf(P) && formOf(P).civic) { hc += instOf(P); nc++; } if (P.gImp) imp++; if (zealOf(P) > 0) z++; }
      return `forms ${Object.entries(cnt).map(([k, v]) => k + ' ' + v).join(', ')}; revolutions ${log.length} (won ${won}, crushed ${lost}, now ${now}); reforms ${ref}; monuments ${mons}; chiefdoms ${chiefs.length}; decrees in transit ${lag}`
        + `; revolutions in the run ${x.revN || 0} (won ${x.revWon || 0}); institutions avg ${(hs / Math.max(1, A.length)).toFixed(2)} (civic ${nc ? (hc / nc).toFixed(2) : '-'}); civic coups: to a general ${x.caesar}, to a strongman ${x.coupForm}, failed ${x.coupFail}, form kept ${x.coupKept}; emergencies ${x.emerg}, restored ${x.restore}`
        + `; imposed ${x.imposed} (sister ${x.sister}, fell ${x.impFell}, naturalised ${x.impNat}, now ${imp}); zeal ${x.zeal} (now ${z}); contagion: states touched ${x.contN}, risings ${x.contRev}, won ${x.contWon}, longest chain ${x.chain}; exported ${x.exported} (won ${x.expWon}); counter-revolutionary coalitions ${x.coal}`;
    },
    ui: {
      tabs: [{ id: 'gov', label: '⚖ Government', html: govTab }],
      sections: [{ tab: 'pol', html: polSection }, { tab: 'ovr', html: ovrSection }, { tab: 'pick', html: pickSection }, { tab: 'wld', html: wldSection }],
      layers: [
        { id: 'govforms', label: 'Governments', paint: paintGov, legend: () => `<div>${T('Governments')}</div>` + ORDER.map(id => `<div class="cat"><span class="sw" style="background:rgb(${FORMS[id].colour.join(',')})"></span>${FORMS[id].ic} ${T(FORMS[id].n)}</div>`).join('') + `<div class="cat m">${T('Brighter: a revolution under way')}</div>` },
        { id: 'chiefdoms', label: 'Chiefdoms & state formation', paint: paintChief, legend: () => `<div>${T('Chiefdoms & state formation')}</div><div class="cat"><span class="sw" style="background:#e6a03c"></span>${T('Chiefdoms: brighter and redder nearer statehood')}</div><div class="cat"><span class="sw" style="background:#78788299"></span>${T('States')}</div>` },
      ],
      tip,
      chips: { government: 'form of government', revolution: 'revolution', newOrder: 'a new constitution', monuments: 'monuments', corvee: 'forced labour on great works', famine: 'famine response',
        constitution: 'institutions', imposed: 'a regime imposed from abroad', zeal: 'revolutionary zeal', counterRev: 'war on the revolution', emergency: 'emergency rule' },
      acts: { 'govern.impose': ['⛓ Impose your form', 'Your partisans take power in your subject and remake it in your image. Cheap where conditions there already favour your form, control is tight and its institutions are weak. The imposed regime depends on you: it tends to fall if you weaken or the bond ends.'],
        'govern.export': ['🔥 Export the revolution', 'Agents, arms and money for partisans of your form: a revolution breaks out there (or the one under way gains your weight). Cheap where the state is stressed, illegitimate and its institutions hollow, or a revolution next door has already stirred it; dear against a settled, accepted order.'] },
      click,
    },
  };
  ST.ext.register('govern', mod);
  ST.govern = { forms: FORMS, order: ORDER, register, formOf, scores: P => Object.assign({}, scores(P)), setForm,
    institutions: instOf, instRates: P => instRates(P, {}), coupMul, onCoup, zealOf, contagionOf: contOf, affinity, impose, exportRev, acute, stats: () => Object.assign({}, gx()), lag: P => P.gLag ? { reached: reached(P.gLag), curve: P.gLag.curve } : null, inForce,
    chiefdoms: () => chiefs, foundPlan, doFound, risingPlan, doRising, continuity: () => lastFall, successors, ORIGINS, revOdds, startRev, setFree };
})();
