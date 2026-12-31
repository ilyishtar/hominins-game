// =====================================================================
// P13: Coupled systemic shocks (docs/state-phase-fantasies.md fantasy 29, docs/states-ext-api.md §23).
//  (a) coupled failure: when a partner falls, is cut off by war, blockade or embargo, or sinks into its own crisis, the states
//      that drew grain, strategic goods (metals, timber, horses), luxuries or revenue from or through it lose them in proportion
//      to the trade pillar's dependency shares. The cut strains legitimacy and cohesion, starves the army of metal and horses,
//      and turns grain shortfalls into famine (granaries drain, carrying capacity falls). Collapses can cascade.
//  (b) compounding: drought, broken routes, raiders, epidemic or famine and war at once are worse than any one alone.
//      Granaries, reserves and diversified partners cushion it.
//  (c) displaced peoples ("sea peoples"): a realm that falls apart sets bands of its people moving. Coastal seafarers raid by
//      sea, others by land. They strike surviving neighbours (core raid losses, scarred fields), are taken in as federates,
//      scatter, or seize a coast and found a state of their own.
//  (d) systemic crises: the trade network is tracked in snapshots; when an interlinked network loses most of its wealth and
//      several of its states fall apart within 50–110 years, the crisis is named, its hub, its survivors and the states that
//      rise from its ashes are tracked, and the recognition `collapse` era is driven by it.
//  (e) levers: three standing policies (imports, reserves, refugees), each with a cost; AI states pick by the same conditions.
//  UI: a Fragility meter in the Overview, the policies in the Policy tab, a World-tab section, the "Dependency & fragility" layer.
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
  const rnd = () => Math.random();
  const P10 = [1, 10, 100, 1e3], rd = (x, k) => Math.round(x * P10[k]) / P10[k];
  const on = () => !!ST.ext.get('shocks');

  // ---------------- policies (P.policy; absent = default) ----------------
  const SPOL = {
    shkTrade: { def: 'open', label: 'Imports', opts: {
      open: ['🌐 Open markets', 'Buy wherever it is cheapest: the most trade income, but grain, metal and revenue hang on whoever sells them.'],
      diverse: ['🔀 Diversify suppliers', 'Spread purchases over many partners and keep old routes alive at a loss: trade worth about 8% less, but a broken route costs a third less and is rerouted twice as fast.'],
      self: ['🏠 Self-sufficiency', 'Grow your own grain, mine your own metal: trade worth about a quarter less, but a broken route costs little more than half as much.'] } },
    shkRes: { def: 'none', label: 'Strategic reserves', opts: {
      none: ['∅ No reserves', 'Nothing set aside beyond the ordinary granaries: the treasury fills in peace.'],
      grain: ['🌾 Grain reserve', 'Royal storehouses beyond the granary budget: granaries fill faster and a lost grain route or a drought bites a quarter less. It eats half the treasury\'s peacetime savings.'],
      full: ['🛡 Grain and armoury', 'Grain stores and stockpiled bronze, timber and remounts: the army keeps its strength when imports stop. It eats all the treasury\'s peacetime savings.'] } },
    shkRef: { def: 'screen', label: 'Refugees and raiders', opts: {
      screen: ['⚖ Case by case', 'Neither welcome nor walls: displaced bands raid you like anyone else.'],
      close: ['🚫 Close the frontier', 'Guard the coasts and passes against the displaced: raiders strike harder targets elsewhere and do less harm here, but the watch costs about 2% of revenue while bands roam nearby.'],
      admit: ['🤲 Take them in', 'Settle displaced bands as federates and soldiers: they stop raiding and swell the army, but they draw more bands to you, and feeding and settling them strains cohesion and the treasury.'] } },
  };
  const sp = (P, k) => (P && P.policy && P.policy[k]) || SPOL[k].def;
  const TRADE_F = { open: 1, diverse: 0.92, self: 0.75 };
  const CUSH = { open: 0, diverse: 0.35, self: 0.45 };
  const TAU = { open: 35, diverse: 18, self: 25 }; // years for a cut to e-fold as routes are rebuilt

  // ---------------- module state ----------------
  let bands = [], nextBand = 1, crises = [], nextCrisis = 1, snaps = [], stats = {}, seeded = false;
  const STAT0 = () => ({ cuts: 0, big: 0, breakdowns: 0, falls: 0, conquered: 0, cascade: 0, bands: 0, sea: 0, raids: 0, settled: 0, absorbed: 0, scattered: 0, crises: 0 });
  stats = STAT0();
  const SHK0 = () => ({ food: 0, strat: 0, lux: 0, rev: 0, fr: 0, p: {}, cc: null, ccBy: null, raid: null, ref: 0, n: 0, cmp: 1, sm: 0, dr: 0, t: null });

  // ---------------- conditions ----------------
  function droughtSev(P) { // the core's climate events (the 8.2 ka and 4.2 ka events...) over the capital, as in shocks()
    const ev = S.climate && S.climate.events; if (!ev || !ev.length) return 0;
    const lat = W.lat[P.cap], lon = W.lon[P.cap]; let s = 0;
    for (const e of ev) {
      if (!e.arid && !e.dT) continue;
      const inBox = e.box ? lat >= e.box.lat0 && lat <= e.box.lat1 && lon >= e.box.lon0 && lon <= e.box.lon1 : (!e.nh || lat > 20);
      if (inBox) s += (e.arid ? 1 - e.arid : 0) + (e.dT ? -e.dT * 0.08 : 0);
    }
    return clamp(s, 0, 1);
  }
  // per-tick caches: peoples with an epidemic spreading among them (disease.js), polities at war
  let stamp = -1; const epi = new Set(), atWar = new Set();
  function fresh() {
    if (stamp === E.stT) return; stamp = E.stT; epi.clear(); atWar.clear();
    for (const d of S.demes || []) if (d.dis && d.dis.waves && d.dis.waves.length) epi.add(d.id);
    for (const w of E.wars) { const s = ST.sidesOf(w); for (const id of s.a) atWar.add(id); for (const id of s.b) atWar.add(id); }
  }
  const epidemic = P => (['Epidemic', 'Famine', 'Livestock epidemic'].includes(P.lastCrisisKind) && P.lastCrisis - S.t < 30) || epi.has(P.deme); // famine or plague showed in the census, or a wave spreads
  // sets x.dr (drought severity), x.sm (bit mask of STR keys), x.n (count; war counts half) and x.cmp (1 + 0.5 per stressor beyond the first)
  const STR = ['drought', 'cut', 'raiders', 'plague', 'war'];
  function stressors(P, x) {
    fresh(); let m = 0, n = 0;
    const dr = x.dr = droughtSev(P); if (dr > 0.04) { m |= 1; n++; }
    if (x.food > 0.06 || x.strat > 0.06 || x.rev > 0.06 || x.lux > 0.12) { m |= 2; n++; }
    if (x.raid != null && x.raid - S.t < 25) { m |= 4; n++; }
    if (epidemic(P)) { m |= 8; n++; }
    if (atWar.has(P.id)) { m |= 16; n += 0.5; }
    x.sm = m; x.n = n; x.cmp = n > 1 ? 1 + 0.5 * (n - 1) : 1;
  }
  const strList = x => STR.filter((_, i) => (x.sm || 0) & (1 << i));
  const resCush = (P, k) => { const r = sp(P, 'shkRes'), ok = (P.treasury || 0) > 0.03 ? 1 : 0.5; return k === 'food' ? (r !== 'none' ? 0.25 * ok : 0) : (r === 'full' ? 0.5 * ok : 0); };
  function conc(P) { // how concentrated the realm's dependence is on its single largest partner (0 = spread, 1 = one partner)
    const pt = P.trd && P.trd.part; if (!pt || !pt.length) return 0.5;
    let s = 0, m = 0; for (const a of pt) { const v = a[1] + a[2] + 0.5 * a[3] + a[4]; s += v; if (v > m) m = v; }
    return s > 0 ? m / s : 0.5;
  }

  // ---------------- (a) coupled failure ----------------
  // how much of a lost flow is really lost: a fallen partner's trade is gone; a conqueror soon reopens the route; war, blockade
  // and embargo leak (smugglers, neutral middlemen); a partner's own crisis only thins it
  const WHY_F = { collapse: 1, conquered: 0.45, war: 0.6, blockade: 0.7, embargo: 0.5, crisis: 1 };
  function cut(P, loss, why, srcId, quiet) {
    if (!live(P) || !P.shk) return 0;
    const x = P.shk, pol = sp(P, 'shkTrade');
    const f = (0.55 + 0.45 * conc(P)) * (1 - CUSH[pol]) * (WHY_F[why] != null ? WHY_F[why] : 0.6);
    const add = { food: loss.food * f, strat: loss.strat * f, lux: loss.lux * f, rev: loss.rev * f };
    for (const k in add) x[k] = clamp(x[k] + add[k], 0, 1);
    const mx = Math.max(add.food, add.strat, 0.5 * add.lux, add.rev);
    if (mx > 0.02) { x.t = S.t; stats.cuts++; if (mx > 0.15) stats.big++; }
    if (why === 'collapse' && mx > 0.06) { x.cc = S.t; x.ccBy = srcId; }
    return mx;
  }
  const onRouteBroken = ({ P, why, via, loss }) => { const D = via && by(via[0]); cut(P, loss || {}, why === 'collapse' && D && D.died !== null && D.endBy != null ? 'conquered' : why, via && via[0]); };

  // partners sinking into their own crisis export less: a softer, earlier coupling than outright collapse
  function partnerCrises(P) {
    const pt = P.trd && P.trd.part; if (!pt) return;
    for (const a of pt) {
      const Q = by(a[0]); if (!live(Q)) continue;
      const sev = clamp(Math.max((Q.stress - 0.9) / 0.6, (0.2 - Q.legit) / 0.15), 0, 1); if (sev <= 0) continue;
      cut(P, { food: a[1] * 0.3 * sev, strat: a[2] * 0.3 * sev, lux: a[3] * 0.3 * sev, rev: a[4] * 0.3 * sev }, 'crisis', Q.id, true);
    }
  }

  // ---------------- pressure terms ----------------
  function legit(P, L) {
    const x = P.shk; if (!x) return;
    const k = x.cmp || 1;
    const v = (0.5 * x.food + 0.3 * x.strat + 0.15 * x.lux + 0.35 * x.rev) * k; // the palace that cannot feed its city, arm its chariots or pay its scribes
    if (v > 0.003) L.importsCut = -Math.min(0.45, v);
    if (x.n >= 2) L.compound = -0.035 * (x.n - 1);
    if (x.ref > 0.01) L.refugees = -0.04 * x.ref;
  }
  function cohesion(P, C) {
    const x = P.shk; if (!x) return;
    const v = (0.08 * x.lux + 0.08 * x.rev + 0.05 * x.food) * (x.cmp || 1); // the palace gift economy: no luxuries to hand down, no loyalty bought
    if (v > 0.003) C.importsCut = -Math.min(0.2, v);
    if (x.ref > 0.01) C.refugees = -0.12 * x.ref;
    if (x.raid != null && x.raid - S.t < 25) C.raiders = -0.04;
  }

  function polTick(P, dtY) {
    const x = P.shk; if (!x) return;
    const tau = TAU[sp(P, 'shkTrade')] * (x.cc != null && x.cc - S.t < 60 ? 1.6 : 1), d = Math.exp(-dtY / tau); // a fallen partner does not come back
    x.food *= d; x.strat *= d; x.lux *= d; x.rev *= d; x.ref *= Math.exp(-dtY / 50);
    stressors(P, x);
    // food: imports that no longer come must come out of the granary, and then out of the people
    const gc = clamp(P.granary / 4, 0, 0.85), foodE = x.food * (1 + x.dr) * (1 - resCush(P, 'food'));
    if (foodE > 0.01) {
      P.granary = Math.max(0, P.granary - dtY * 0.06 * foodE);
      P.shock += dtY * 0.02 * foodE * (1 - gc) * x.cmp;
    }
    // no tin, no bronze; no timber, no chariots; no remounts: the army shrinks towards what the realm can still equip
    if (x.strat > 0.02) P.army *= 1 - Math.min(0.3, dtY * 0.02 * x.strat * (1 - resCush(P, 'strat')));
    // import policy: what diversified or home-grown supply costs in trade income (this tick's income, read by econ next tick)
    const tf = TRADE_F[sp(P, 'shkTrade')]; if (tf < 1) { P.tradeInc *= tf; P.tradeIncLast = (P.tradeIncLast || 0) * tf; }
    // breakdown: a palace economy that has lost what fed, armed and paid it, under shocks that come together, and with little
    // legitimacy left, can fall apart outright (the core's own collapse needs a far deeper crisis)
    const sev = (0.6 * x.food + 0.4 * x.strat + 0.5 * x.rev + 0.15 * x.lux) * x.cmp;
    if (sev > 0.12 && P.legit < 0.6 && P.cells >= 6 && P.kind !== 'nomad') {
      const hz = 0.03 * clamp((sev - 0.12) / 0.3, 0, 2) * clamp((0.6 - P.legit) / 0.3, 0, 1.5) * (1.3 - 0.6 * P.cohesion);
      if (rnd() < 1 - Math.exp(-hz * dtY)) { stats.breakdowns++; x.bd = S.t; ST.collapse(P, 'the loss of its grain, metal and trade'); return; }
    }
    // reserves: the storehouses fill, the treasury pays
    const r = sp(P, 'shkRes');
    if (r !== 'none' && P.kind !== 'nomad') {
      P.treasury = Math.max(0, (P.treasury || 0) - dtY * (r === 'full' ? 0.012 : 0.006));
      if (P.treasury > 0.03) P.granary = Math.min(P.fx ? P.fx.granCap : 4, P.granary + dtY * 0.02);
    }
  }
  // after land(): famine where grain imports mattered (the core rebuilds kmul each tick)
  function famine() {
    const km = F.kmul;
    for (const P of ST.alive()) {
      const x = P.shk; if (!x || x.food < 0.03 || P.kind === 'nomad') continue;
      const gc = clamp(P.granary / 4, 0, 0.85), f = clamp(x.food * (1 + (x.dr || 0)) * (1 - resCush(P, 'food')) * (1 - gc) * 0.4 * (x.cmp || 1), 0, 0.35);
      if (f < 0.01) continue;
      for (const c of P.cl) if (F.own[c] === P.id) km[c] *= 1 - f;
    }
  }

  // ---------------- (c) displaced peoples ----------------
  function displace(P, scale = 1) {
    const R = S.deme && S.deme(P.deme); if (!R || P.pop < 1.5e5) return;
    const x = P.shk || SHK0(), sev = 0.5 + Math.min(1, Math.max(x.food, x.strat, x.rev) * 2) + (droughtSev(P) > 0.04 ? 0.3 : 0);
    const sea = (P.coastShare || 0) > 0.25 && ST.lvR(P, 'seatrade') >= 0.3;
    const nB = P.pop > 3e6 ? 2 : 1, cr = crisisOf(P.id);
    for (let i = 0; i < nB; i++) {
      if (bands.length >= 14) break;
      const str = Math.round(Math.min(60000, 0.012 * P.pop * sev * scale * (0.7 + 0.6 * rnd()) / nB));
      if (str < 800) continue;
      const b = { id: nextBand++, d: P.deme, yn: R.name, from: P.id, fromName: P.name, at: P.cap, home: P.cap, sea, str, t0: S.t, tgt: null, hits: 0, loot: 0, cr: cr ? cr.id : null, seen: [] };
      bands.push(b); stats.bands++; if (sea) stats.sea++;
      if (cr) cr.bands = (cr.bands || 0) + 1;
      if (i === 0) ST.chron(null, T(sea ? 'The fall of {p} sets its people moving: the {y} take to the ships as raiders.' : 'The fall of {p} sets its people moving: bands of displaced {y} roam the lands around.', { p: ST.the(P), y: R.name }), { icon: sea ? '⛵' : '🔥', world: true, big: P.pop > 2e6 || P.kind === 'empire' });
      ST.ext.event('displaced', { band: b, P });
    }
  }
  const bandPow = b => Math.pow(Math.max(1, b.str), 0.75) * 1.3;
  function pickTarget(b) {
    const R = b.sea ? 26 : 11; let best = null, bv = 0;
    for (const Q of ST.alive()) {
      if (Q.kind === 'nomad' || Q.id === b.from || Q.revenue <= 0) continue;
      if (b.sea && (Q.coastShare || 0) < 0.08) continue;
      const d = ST.d2deg(b.at, Q.cap); if (d > R) continue;
      const pol = sp(Q, 'shkRef');
      const w = Math.pow(Q.revenue, 0.6) / (1 + d / 5) / Math.pow(1 + ST.strength(Q) / bandPow(b), 0.5) * (pol === 'close' ? 0.55 : pol === 'admit' ? 1.35 : 1) * (Q.parent === b.from ? 0.3 : Q.deme === b.d ? 0.6 : 1) * (0.6 + 0.8 * rnd());
      if (w > bv) { bv = w; best = Q; }
    }
    return best;
  }
  function landing(b, Q) {
    let best = Q.cap, bd = Infinity;
    for (const c of Q.cl) { if (F.own[c] !== Q.id || (b.sea && !W.coast[c])) continue; const d = ST.d2deg(b.at, c); if (d < bd) { bd = d; best = c; } }
    return best;
  }
  function endBand(b, how) { b.end = how; stats[how] = (stats[how] || 0) + 1; }
  function bandTick(b, dtY) {
    const age = b.t0 - S.t;
    b.str *= Math.exp(-dtY / 120); // the old and the wounded drop out; the young are born on the road
    if (age > 160 || b.str < 500) { if (b.hits) ST.chron(null, T('The {y} raiders scatter after {n} years on the move.', { y: b.yn, n: Math.round(age) }), { icon: '🔥', world: true, quiet: true }); return endBand(b, 'scattered'); }
    let Q = by(b.tgt);
    if (!live(Q) || rnd() < 0.25 * dtY / 10) { Q = pickTarget(b); b.tgt = Q ? Q.id : null; if (!Q) { b.str *= 0.8; return; } b.lc = landing(b, Q); b.at = b.lc; }
    // taken in as federates
    if (sp(Q, 'shkRef') === 'admit' && rnd() < 0.6) {
      const load = b.str / Math.max(1, Q.army + b.str);
      Q.army += 0.6 * b.str; Q.shk.ref = clamp(Q.shk.ref + 1.5 * load, 0, 1);
      Q.treasury = Math.max(0, (Q.treasury || 0) - 0.4 * load);
      ST.chron(Q, T('{p} takes in the displaced {y}: {n} warriors and their families settle as federates on its frontier.', { p: ST.the(Q), y: b.yn, n: ST.fmtN(Math.round(b.str)) }), { icon: '🤲', key: Q.id === E.playerId, quiet: Q.id !== E.playerId });
      return endBand(b, 'absorbed');
    }
    // a raid
    const sQ = ST.strength(Q) * (sp(Q, 'shkRef') === 'close' ? 1.6 : 1) * (b.sea && ST.trade ? 1 + 0.5 * Math.min(1, ST.trade.navIdx ? +ST.trade.navIdx(Q) || 0 : 0) : 1);
    const bp = bandPow(b), dmg = bp / (bp + sQ), f = dtY / 10;
    const loot = Q.revenue * 0.3 * dmg * f;
    Q.raidLoss += loot; b.loot += loot; b.hits++; stats.raids++;
    Q.army = Math.max(0, Q.army * (1 - 0.05 * dmg * f));
    b.str *= (1 - 0.12 * (1 - dmg) * f) * (1 + 0.08 * dmg * f); // losses against a strong host; success draws followers
    Q.shk.raid = S.t;
    const sc = F.scar, c0 = b.lc != null && F.own[b.lc] === Q.id ? b.lc : Q.cap;
    sc[c0] = Math.min(0.5, sc[c0] + 0.15 * dmg);
    for (let m = 0; m < 8; m++) { const j = W.nb[c0 * 8 + m]; if (j < 0) break; if (F.own[j] === Q.id) sc[j] = Math.min(0.5, sc[j] + 0.1 * dmg); }
    if (!b.seen.includes(Q.id) && !bands.some(o => o !== b && o.from === b.from && o.seen.includes(Q.id))) {
      b.seen.push(Q.id); if (b.seen.length > 12) b.seen.shift();
      ST.chron(Q, T(b.sea ? 'Raiders from the sea, the displaced {y} of fallen {f}, fall upon the coasts of {p}.' : 'Displaced {y} from fallen {f} raid the borderlands of {p}.', { y: b.yn, f: b.fromName, p: ST.the(Q) }), { icon: b.sea ? '⛵' : '🔥', key: Q.id === E.playerId, quiet: Q.id !== E.playerId && Q.kind !== 'empire', type: 'conflict' });
    }
    // raiders become rulers: a weak host loses a stretch of coast to them (the Philistines)
    if (dmg > 0.45 && (Q.legit < 0.45 || Q.cohesion < 0.4) && age > 15 && Q.cells > 8 && rnd() < 0.3 * f) settle(b, Q);
  }
  function settle(b, Q) {
    const Y = S.deme && S.deme(b.d); if (!Y) return;
    const c0 = b.lc != null && F.own[b.lc] === Q.id && b.lc !== Q.cap ? b.lc : null; if (c0 == null) return;
    const take = [c0], seen = new Set(take);
    for (let i = 0; i < take.length && take.length < 6; i++) for (let m = 0; m < 8; m++) { const j = W.nb[take[i] * 8 + m]; if (j < 0) break; if (!seen.has(j) && F.own[j] === Q.id && j !== Q.cap && F.pop[j] > 0) { seen.add(j); take.push(j); if (take.length >= 6) break; } }
    if (take.length < 3) return;
    const nm = ST.uniqueName(W.region[c0], b.d, 'city');
    const R = ST.found({ deme: b.d, cap: c0, capName: nm, base: nm, kind: 'kingdom', r: 0.01, legit: 0.5, asab: 0.85, why: 'seapeoples', parent: null });
    if (!R) return;
    for (const c of take) if (F.own[c] !== R.id) { ST.claim(R, c); R.cl.push(c); }
    R.cl = R.cl.filter((c, i, a) => F.own[c] === R.id && a.indexOf(c) === i); R.cells = R.cl.length; let pp = 0; for (const c of R.cl) pp += F.pop[c]; R.pop = pp;
    R.army = b.str * 0.8; R.shk.raid = null;
    Q.cl = Q.cl.filter(c => F.own[c] === Q.id); Q.legit = Math.max(0.01, Q.legit - 0.05);
    ST.chron(Q, T('Raiders become rulers: the {y} seize the coast of {p} and found {q}.', { y: b.yn, p: ST.the(Q), q: ST.the(R) }), { icon: b.sea ? '⛵' : '🔥', key: Q.id === E.playerId, big: Q.kind === 'empire' || Q.id === E.playerId, world: true });
    ST.ext.event('secession', { P: Q, Q: R, fault: 'invasion', cells: take.slice() });
    E.ver++;
    endBand(b, 'settled');
  }
  // closing the frontier: a watch on the coasts and passes while bands roam within reach
  function watchCost() {
    if (!bands.length) return;
    for (const P of ST.alive()) {
      if (sp(P, 'shkRef') !== 'close') continue;
      if (bands.some(b => ST.d2deg(b.at, P.cap) < (b.sea ? 26 : 11))) P.wallCost += 0.02 * P.revenue;
    }
  }

  // ---------------- (d) systemic crises ----------------
  const sphereOf = P => ST.recog ? ST.recog.sphereOf(P) : W.region[P.cap];
  const sphereName = id => ST.recog ? ST.recog.sphereName(id) : T(W.REGIONS[id] || '?');
  const crisisOf = pid => crises.find(c => !c.end && c.mem.includes(pid)) || null;
  // a snapshot of the dependency web every slow tick: who leaned on whom (v ≥ 0.05), revenue, population, centrality
  function snapshot() {
    const L = ST.alive(), idx = new Map(L.map((P, i) => [P.id, i])), cen = new Float64Array(L.length), ed = L.map(() => []);
    for (let i = 0; i < L.length; i++) {
      for (const a of (L[i].trd && L[i].trd.part) || []) { const j = idx.get(a[0]); if (j == null) continue; const v = a[1] + a[2] + 0.5 * a[3] + a[4]; cen[j] += v; if (v >= 0.05) { ed[i].push(a[0]); ed[j].push(L[i].id); } }
    }
    return { t: S.t, id: L.map(P => P.id), rv: L.map(P => Math.round(P.revenue)), pp: L.map(P => Math.round(P.pop)), cn: Array.from(cen, v => rd(v, 3)), ed: ed.map(e => [...new Set(e)]) };
  }
  // an interlinked world around each hub: the hub, the realms that leaned on it and those it leaned on. A crisis is one that
  // lost most of its wealth (not wealth moved to a conqueror) and several of its realms, within 45–115 years
  function detect() {
    const old = snaps.find(s => s.t - S.t >= 45 && s.t - S.t <= 115); if (!old) return;
    const ix = new Map(old.id.map((id, i) => [id, i]));
    const kids = new Map(); for (const P of ST.alive()) if (P.parent && P.born < old.t) { const k = kids.get(P.parent) || []; k.push(P); kids.set(P.parent, k); }
    let wRev = 0; for (const P of ST.alive()) wRev += P.revenue;
    const cand = [];
    for (let h = 0; h < old.id.length; h++) {
      if (old.cn[h] < 0.25 || old.ed[h].length < 2) continue;
      const ids = [old.id[h], ...old.ed[h].filter(id => ix.has(id))]; if (ids.length < 3) continue;
      let rv = 0, pp = 0, big = 0; for (const id of ids) { const i = ix.get(id); rv += old.rv[i]; pp += old.pp[i]; big = Math.max(big, old.pp[i]); }
      if (pp < 5e5 || rv <= 0) continue;
      let now = 0, apart = 0, dead = 0; const fell = [], set = new Set(ids);
      for (const id of ids) {
        const P = by(id); if (!P) continue;
        if (live(P)) now += P.revenue;
        else { dead++; fell.push(id); if (P.endBy == null) apart++; else now += old.rv[ix.get(id)]; } // a conquered member's wealth moved, it was not lost
        for (const K of kids.get(id) || []) if (!set.has(K.id)) now += K.revenue; // successors keep what they hold
      }
      const loss = clamp(1 - now / rv, 0, 1), score = Math.min(loss / 0.35, (apart + 0.5 * (dead - apart)) / 2);
      if (score >= 1) cand.push({ ids, rv, pp, big, hub: old.id[h], hubRv: old.rv[h], loss, fell, score });
    }
    cand.sort((a, b) => b.score - a.score);
    for (const g of cand) {
      let cr = crises.find(c => !c.end && c.mem.some(id => g.ids.includes(id)));
      if (cr) { for (const id of g.ids) if (!cr.mem.includes(id)) cr.mem.push(id); for (const id of g.fell) if (!cr.fell.includes(id)) cr.fell.push(id); cr.loss = Math.max(cr.loss, rd(g.loss, 3)); continue; }
      const H = by(g.hub), sph = H ? sphereOf(H) : null;
      const prior = crises.filter(c => c.sph === sph).length;
      cr = { id: nextCrisis++, sph, t0: old.t, t1: S.t, last: S.t, mem: g.ids.slice(), fell: g.fell.slice(), loss: rd(g.loss, 3), rv0: g.rv, pp0: g.pp, big: g.big, hub: g.hub, hubRv: g.hubRv, hubName: H ? H.name : '?', share: rd(g.rv / Math.max(1, wRev), 3), cas: 0, bands: 0, surv: [], risen: [], end: null,
        n: prior || !H || H.kind === 'empire' ? (H ? T('the fall of the world of {h}', { h: ST.zhN ? ST.zhN(H.base || H.name) : H.base || H.name }) : T('a systemic collapse')) : (/^the /i.test(sphereName(sph)) ? T('the collapse of the palaces of {s}', { s: sphereName(sph) }) : T('the collapse of the {s} palaces', { s: sphereName(sph) })) };
      for (const id of g.fell) { const P = by(id); if (P && P.shk && P.shk.cc != null && P.died != null && P.shk.cc - P.died < 70) cr.cas++; }
      crises.push(cr); if (crises.length > 40) { const k = crises.findIndex(c => c.end); if (k >= 0) crises.splice(k, 1); }
      stats.crises++;
      if (seeded) ST.chron(H && live(H) ? H : null, T('Systemic crisis: {n}. {k} of the {m} states of an interlinked trading world have fallen, and {x}% of its wealth is gone within a century.', { n: cr.n, k: g.fell.length, m: g.ids.length, x: Math.round(g.loss * 100) }), { detail: { iconId: 'event-collapse', crisis: 'Trade network collapse' }, world: true, big: true, type: 'disaster' });
      ST.ext.event('systemicCrisis', { crisis: cr, on: true });
    }
  }
  function crisisEnd() {
    for (const cr of crises) {
      if (cr.end || cr.last - S.t < 100 || cr.t1 - S.t < 60) continue;
      cr.end = S.t;
      const memSet = new Set(cr.mem), fellSet = new Set(cr.fell);
      for (const id of cr.mem) { const P = by(id); if (live(P)) { cr.surv.push(id); P.rg = P.rg || {}; P.rg.survived = { t: S.t, sphere: cr.sph, from: cr.t0, cid: cr.id }; } }
      for (const P of ST.alive()) { // states that rose from the ashes: successors of the network's realms, born during the crisis
        if (memSet.has(P.id) || P.born > cr.t0) continue;
        let q = P, k = 0; while (q && q.parent && k++ < 4 && !memSet.has(q.parent)) q = by(q.parent);
        const heir = q && q.parent && memSet.has(q.parent);
        if (!heir && !(P.why === 'seapeoples' && sphereOf(P) === cr.sph)) continue;
        cr.risen.push(P.id); P.rg = P.rg || {}; P.rg.ashes = { cid: cr.id, pk: Math.max(1e5, cr.big), n: cr.n };
      }
      const H = by(cr.hub);
      if (live(H)) { if (H.rg && cr.hubRv && H.revenue < 0.65 * cr.hubRv) H.rg.hubFell = { cid: cr.id, n: cr.n }; }
      else if (H) { const heirs = ST.alive().filter(Q => Q.parent === H.id).sort((a, b) => (b.neo ? 1e12 : 0) + b.pop - (a.neo ? 1e12 : 0) - a.pop); if (heirs[0]) heirs[0].rg.hubFell = { cid: cr.id, n: cr.n, heir: true }; }
      if (seeded) ST.chron(null, T('{n} has run its course after {y} years: {f} states fell, {s} came through it, and {r} rose from its ashes.', { n: cr.n.charAt(0).toUpperCase() + cr.n.slice(1), y: Math.round(cr.t0 - S.t), f: cr.fell.length, s: cr.surv.length, r: cr.risen.length }), { icon: '🏚', world: true });
      ST.ext.event('systemicCrisis', { crisis: cr, on: false });
    }
  }
  // the recognition era `collapse` is driven by a live systemic crisis in the sphere, and named after it
  function hookEra() {
    const R = ST.recog; if (!R || !R.ERAS) return;
    const e = R.ERAS.find(x => x.id === 'collapse'); if (!e || e._shk) return;
    const sc = e.score, st = e.startText; e._shk = true;
    e.score = c => { const b = sc(c); if (!on()) return b; const cr = crises.find(x => !x.end && x.sph === c.id); return cr ? Math.max(b, 1 + cr.loss) : b; };
    e.startText = c => { const cr = on() && crises.find(x => !x.end && x.sph === c.id); return cr ? T('Systemic collapse in {s}: {n}. Realm after realm falls, trade breaks and the cities empty.', { s: c.name, n: cr.n }) : st(c); };
  }

  // ---------------- fragility (slow) ----------------
  function fragility(P) {
    const x = P.shk, dp = ST.trade ? ST.trade.dep(P) : { food: 0, strat: 0, lux: 0, rev: 0 };
    const pol = sp(P, 'shkTrade'), cc = conc(P);
    const base = { grain: 0.5 * dp.food, strategic: 0.35 * dp.strat, luxuries: 0.12 * dp.lux, revenue: 0.4 * dp.rev };
    let b = 0; for (const k in base) b += base[k];
    let ps = 0, pw = 0; for (const a of (P.trd && P.trd.part) || []) { const Q = by(a[0]), w = a[1] + a[2] + a[4]; if (!Q || w <= 0) continue; ps += w * (live(Q) ? clamp((Q.stress - 0.4) / 0.8, 0, 1) : 1); pw += w; }
    const pst = pw ? ps / pw : 0;
    const mult = (0.6 + 0.8 * cc) * (1 + 0.6 * pst) * (1 - CUSH[pol]) * (1 - 0.5 * resCush(P, 'food'));
    const p = Object.assign({}, base);
    p.concentration = b * (0.6 + 0.8 * cc - 1); p.partners = b * (0.6 + 0.8 * cc) * 0.6 * pst;
    p.policy = -b * (0.6 + 0.8 * cc) * (1 + 0.6 * pst) * (1 - (1 - CUSH[pol]) * (1 - 0.5 * resCush(P, 'food')));
    const st = { dr: x.dr || 0, list: strList(x) }; // as of this tick's polTick
    p.drought = 0.15 * Math.min(1, st.dr * 3); p.raiders = x.raid != null && x.raid - S.t < 25 ? 0.12 : bands.some(bd => ST.d2deg(bd.at, P.cap) < (bd.sea ? 26 : 11)) ? 0.06 : 0;
    p.plague = st.list.includes('plague') ? 0.08 : 0; p.cutNow = 0.5 * Math.max(x.food, x.strat, x.rev, 0.5 * x.lux);
    p.granaries = -0.12 * clamp(P.granary / 4, 0, 1);
    let fr = b * mult; for (const k of ['drought', 'raiders', 'plague', 'cutNow', 'granaries']) fr += p[k];
    x.fr = rd(clamp(fr, 0, 1), 3); for (const k in p) p[k] = rd(p[k], 3); x.p = p;
  }

  // ---------------- AI ----------------
  function aiPolicy(P, pol, init) {
    if (P.kind === 'nomad') { pol.shkTrade = 'open'; pol.shkRes = 'none'; pol.shkRef = 'screen'; return; }
    const x = P.shk || SHK0(), dp = ST.trade ? ST.trade.dep(P) : { food: 0, strat: 0, lux: 0, rev: 0 };
    const expo = 0.5 * dp.food + 0.3 * dp.strat + 0.3 * dp.rev, hit = x.t != null && x.t - S.t < 150;
    const crisisNear = crises.some(c => !c.end && c.sph === sphereOf(P)), merchant = (P.tradeIncLast || 0) / Math.max(1, P.revenue) > 0.18;
    const fear = (hit ? 1 : 0) + (crisisNear ? 1 : 0) + (x.fr > 0.45 ? 1 : 0);
    pol.shkTrade = init ? 'open' : dp.food > 0.3 && fear >= 2 && !merchant ? 'self' : expo > 0.2 && fear >= 1 && (!merchant || fear >= 2) ? 'diverse' : 'open';
    const tr = P.treasury || 0, dry = (P.rg && P.rg.droughts) || droughtSev(P) > 0.04;
    pol.shkRes = tr > 0.7 && dp.strat > 0.2 && (fear >= 1 || ST.warsOf(P.id).length) ? 'full' : tr > 0.35 && (dry || dp.food > 0.2 || hit) ? 'grain' : 'none';
    const raided = x.raid != null && x.raid - S.t < 50;
    pol.shkRef = P.cohesion < 0.45 || (P.rulerShare || 1) < 0.55 ? (raided ? 'close' : 'screen') : (P.peak && P.pop < 0.7 * P.peak) || (P.legit > 0.6 && P.cohesion > 0.65 && P.prs < 0.8 && rnd() < 0.5) ? 'admit' : raided ? 'close' : 'screen';
  }

  // ---------------- hooks ----------------
  function tick(dtY) {
    if (ST.trade && ST.trade.opts) ST.trade.opts.brokenLegit = false; // this module carries the legitimacy cost of broken routes
    for (const P of ST.alive()) if (P.shk) polTick(P, dtY);
    famine();
    for (const b of bands) if (!b.end) bandTick(b, dtY);
    bands = bands.filter(b => !b.end);
    watchCost();
  }
  function slow() {
    for (const P of ST.alive()) { if (!P.shk) continue; partnerCrises(P); fragility(P); }
    detect(); crisisEnd();
    snaps.push(snapshot()); while (snaps.length && snaps[0].t - S.t > 120) snaps.shift();
    seeded = true;
  }
  const events = {
    routeBroken: onRouteBroken,
    died({ P, by: K }) {
      if (P.kind === 'nomad' || P.peakCells < 8) return;
      const x = P.shk, cr = crisisOf(P.id);
      if (cr) { cr.last = S.t; if (!cr.fell.includes(P.id)) cr.fell.push(P.id); }
      // a cascade: it fell (apart or to a conqueror) within 70 years of losing a fallen partner's trade
      if (x && x.cc != null && x.cc - S.t < 70) { stats.cascade++; const c2 = cr || crisisOf(x.ccBy); if (c2) c2.cas++; }
      if (K) { // conquered: a strained realm's people scatter before the conqueror too, though fewer of them
        stats.conquered++;
        if ((x && x.t != null && x.t - S.t < 50 && Math.max(x.food, x.strat, x.rev) > 0.08) || P.legit < 0.3 || cr) displace(P, 0.5);
        return;
      }
      stats.falls++;
      displace(P);
    },
  };

  // ---------------- destinies ----------------
  if (ST.recog) {
    ST.recog.destiny({ id: 'ashes', n: 'risen from the ashes', ic: '🔥', desc: 'born of a fallen trading world, and grown great in the ruins', minAge: 50,
      score: P => { const a = P.rg && P.rg.ashes; return a ? P.pop / (0.5 * a.pk) : 0; } });
    ST.recog.destiny({ id: 'hubfell', n: 'the hub that fell', ic: '🕸', desc: 'the centre of a trading world that broke apart around it', score: P => P.rg && P.rg.hubFell ? 1 : 0 });
    ST.recog.destiny({ id: 'weathered', n: 'weathered the storm', ic: '⚓', desc: 'hit by drought, broken routes and raiders at once, and still standing', minAge: 60,
      score: P => { const x = P.shk; if (!x) return 0; if (x.n >= 2.5 && P.legit > 0.3) x.wx = S.t; return x.wx != null && x.wx - S.t > 40 && x.wx - S.t < 400 ? Math.min(1.2, P.legit / 0.35) : 0; } });
  }
  hookEra();

  // ---------------- UI ----------------
  const NAMES = { grain: 'grain imports', strategic: 'metals, timber & horses', luxuries: 'luxuries', revenue: 'trade revenue', concentration: 'one main supplier', partners: 'partners in crisis', policy: 'diversification & reserves',
    drought: 'drought', raiders: 'raiders nearby', plague: 'epidemic or famine', cutNow: 'imports cut now', granaries: 'granaries' };
  const STR_N = { drought: '🌵 drought', cut: '💔 broken routes', raiders: '⛵ raiders', plague: '☠ epidemic or famine', war: '⚔ war' };
  function ovrSection(P, own) {
    if (!P.shk || P.kind === 'nomad') return '';
    const K = ST.uiKit, x = P.shk, cls = x.fr > 0.5 ? 'war' : 'trade';
    let h = K.meter(T('Fragility'), x.fr, cls, T('How exposed the realm is to the failure of others: grain, metals, timber, horses, luxuries and revenue that come from or through other states, how concentrated they are on one partner, whether those partners are themselves in crisis, and the shocks acting now. Granaries, reserves and diversified suppliers lower it (Policy tab).'));
    const impact = P.lastCrisisKind === 'Famine' && P.lastCrisis - S.t < 30 ? T('Famine') : T('Epidemic');
    const labels = Object.fromEntries(Object.entries(NAMES).map(([k, v]) => [k, T(v)]));
    labels.plague = impact;
    h += K.chips(x.p, false, null, labels);
    const cuts = [['food', 'grain'], ['strat', 'metals, timber & horses'], ['lux', 'luxuries'], ['rev', 'trade revenue']].filter(([k]) => x[k] > 0.03);
    if (cuts.length) h += `<div class="small bad">💔 ${T('Imports cut off: {l}', { l: cuts.map(([k, n]) => T(n) + ' −' + K.pct(x[k])).join(', ') })}</div>`;
    if (x.n >= 2) h += `<div class="small bad" data-tip="${K.esc(T('Shocks that come together compound: each one beyond the first makes the others weigh half as much again.'))}">⚡ ${T('Compounding shocks ×{k}: {l}', { k: x.cmp.toFixed(2), l: strList(x).map(s => s === 'plague' ? impact : T(STR_N[s])).join(' + ') })}</div>`;
    return h;
  }
  function polSection(P, own) {
    const K = ST.uiKit, dis = own ? '' : 'disabled';
    let h = `<div class="lbl" data-tip="${K.esc(T('Standing rules against the failure of others: what you buy abroad, what you store, and whom you let in. Each costs something in good times; the Fragility meter on the Overview shows what they buy.'))}">${T('Resilience ⓘ')}</div>`;
    for (const k in SPOL) {
      const D = SPOL[k], cur = sp(P, k);
      h += `<div class="lbl">${T(D.label)}</div><div class="stopts">${Object.entries(D.opts).map(([v, [n, d]]) => `<button data-xui="shocks" data-sk="${k}" data-sv="${v}" class="${cur === v ? 'on' : ''}" data-tip="${K.esc(T(d))}" ${dis}>${T(n)}</button>`).join('')}</div><div class="small">${T(D.opts[cur][1])}</div>`;
    }
    return h;
  }
  function click(d, P) { if (!P || P.id !== E.playerId || !SPOL[d.sk] || !SPOL[d.sk].opts[d.sv]) return; P.policy[d.sk] = d.sv; E.ver++; }
  function worldSection() {
    const K = ST.uiKit, esc = K.esc, when = K.when, nm = id => { const P = by(id); return P ? `<span data-pid="${id}">${esc(P.name)}</span>${live(P) ? '' : '†'}` : '?'; };
    let h = `<div class="lbl" data-tip="${esc(T('A systemic crisis: an interlinked trading world loses most of its wealth and several of its states fall apart within a century, one fall cutting the imports of the next. Survivors are the network\'s states still standing when it ends; risen are the states born of its ruins.'))}">${T('Systemic crises ⓘ')}</div>`;
    if (!crises.length) h += `<div class="small m">${T('No trading world has collapsed yet.')}</div>`;
    for (const cr of crises.slice(-6).reverse()) {
      h += `<div class="small">🏚 ${DETm(`<b>${esc(cr.n)}</b>`, cr.end ? when(cr.t0) + ' – ' + when(cr.end) : T('since {t}', { t: when(cr.t0) }), T('{f} of {m} states fell, {x}% of its wealth lost', { f: cr.fell.length, m: cr.mem.length, x: Math.round(cr.loss * 100) }), !!cr.cas && T('{n} by cascade', { n: cr.cas }), !!cr.bands && T('{n} displaced bands', { n: cr.bands }))}</div>`;
      h += `<div class="small m" style="margin-left:14px">${SEQm(T('hub') + ': ' + nm(cr.hub), cr.surv.length > 0 && T('came through it') + ': ' + cr.surv.slice(0, 5).map(nm).join(', '), cr.risen.length > 0 && T('rose from the ashes') + ': ' + cr.risen.slice(0, 4).map(nm).join(', '))}</div>`;
    }
    const bl = bands.filter(b => !b.end);
    if (bl.length) {
      h += `<div class="lbl" data-tip="${esc(T('Peoples displaced by the fall of their realm. They raid the survivors until they scatter, are taken in as federates, or seize a coast of their own.'))}">${T('Displaced peoples ⓘ')}</div>`;
      for (const b of bl.slice(0, 8)) { const Q = by(b.tgt); h += `<div class="small">${b.sea ? '⛵' : '🔥'} ${DETm(esc(b.yn), T('from {f}', { f: esc(b.fromName) }), T('{n} warriors', { n: ST.fmtN(Math.round(b.str)) }), !!Q && T('raiding {p}', { p: `<span data-pid="${Q.id}">${esc(Q.name)}</span>` }))}</div>`; }
    }
    return h;
  }
  const ramp = v => v < 0.5 ? [80 + 330 * v, 190, 90] : [245, 190 - 280 * (v - 0.5), 70];
  function paint(data) {
    const col = {}; for (const P of ST.alive()) if (P.shk) col[P.id] = P.shk.fr;
    for (const c of W.landIdx) { const o = F.own[c]; if (!o || col[o] == null) continue; const k = ramp(clamp(col[o], 0, 1)), j = c * 4; data[j] = k[0]; data[j + 1] = k[1]; data[j + 2] = k[2]; data[j + 3] = 90 + 120 * Math.min(1, col[o] * 1.5); }
    for (const b of bands) { const j = b.at * 4; data[j] = 255; data[j + 1] = 40; data[j + 2] = 40; data[j + 3] = 255; }
  }
  function pixels(out, OW, OS) { // each realm's main dependency: a line to the partner it leans on most (redder: more)
    const K = ST.uiKit;
    for (const P of ST.alive()) {
      const pt = P.trd && P.trd.part; if (!pt || !pt.length) continue;
      let best = null, bv = 0; for (const a of pt) { const v = a[1] + a[2] + 0.3 * a[3] + a[4]; if (v > bv) { bv = v; best = a; } }
      const Q = best && by(best[0]); if (!live(Q) || bv < 0.08) continue;
      const f = Math.min(1, bv / 0.5); K.line(out, OW, OS, P.cap, Q.cap, [255, 200 - 150 * f, 80 - 60 * f], 90 + 140 * f, best[5] ? null : [4, 3], f > 0.6);
    }
    for (const b of bands) if (b.at !== b.home) K.line(out, OW, OS, b.home, b.at, [255, 60, 60], 220, [3, 3], false);
  }
  function tip(c, layer) {
    if (layer !== 'fragility') return ''; const P = by(F.own[c]); if (!live(P) || !P.shk) return '';
    const K = ST.uiKit; let best = null, bv = 0; for (const a of (P.trd && P.trd.part) || []) { const v = Math.max(a[1], a[2], a[4]); if (v > bv) { bv = v; best = a; } }
    const Q = best && by(best[0]);
    return DETm(T('Fragility {x}', { x: K.pct(P.shk.fr) }), !!Q && bv >= 0.05 && T('leans on {q} for {v} of its {k}', { q: K.esc(Q.name), v: K.pct(bv), k: T(best[1] >= bv ? 'grain' : best[2] >= bv ? 'metals, timber & horses' : 'trade revenue') }));
  }
  function relTags(P, Q) {
    if (!ST.trade) return ''; const K = ST.uiKit, d = ST.trade.depOn(P, Q), m = Math.max(d.food, d.strat, d.rev);
    if (m < 0.1) return '';
    const k = d.food >= m ? 'grain' : d.strat >= m ? 'metals, timber & horses' : 'trade revenue';
    return `<span class="tag ${m > 0.25 ? 'war' : 'trade'}" data-tip="${K.esc(T('If they fall or the route is cut, you lose this share at once.'))}">${T('we lean on them: {k} {x}', { k: T(k), x: K.pct(m) })}</span>`;
  }

  ST.ext.register('shocks', {
    order: 70,
    polFields: { shk: SHK0 },
    reset() { bands = []; nextBand = 1; crises = []; nextCrisis = 1; snaps = []; stats = STAT0(); seeded = false; },
    serialize: () => ({ bands, nextBand, crises, nextCrisis, snaps, stats, seeded }),
    deserialize(o) { // o is undefined for a save made before this module: start empty and stay quiet on the first detection
      if (!o) return;
      bands = o.bands || []; nextBand = o.nextBand || 1; crises = o.crises || []; nextCrisis = o.nextCrisis || 1; snaps = o.snaps || []; stats = Object.assign(STAT0(), o.stats || {}); seeded = !!o.seeded;
    },
    init() { hookEra(); },
    tick, slow, legit, cohesion, aiPolicy, on: events,
    check() {
      const bad = [];
      for (const b of bands) if (!Number.isFinite(b.str) || b.str < 0 || !(b.at >= 0)) bad.push('band ' + b.id + ' str ' + b.str + ' at ' + b.at);
      for (const P of ST.alive()) { const x = P.shk; if (!x) { bad.push('P' + P.id + ' without shk'); continue; } for (const k of ['food', 'strat', 'lux', 'rev', 'fr', 'ref']) if (!Number.isFinite(x[k]) || x[k] < 0 || x[k] > 1.0001) bad.push(`P${P.id} shk.${k} ${x[k]}`); }
      return bad;
    },
    debugSummary() {
      const L = ST.alive().filter(P => P.shk && P.kind !== 'nomad'), fr = L.map(P => P.shk.fr).sort((a, b) => a - b);
      const cnt = k => { const o = {}; for (const P of L) { const v = sp(P, k); o[v] = (o[v] || 0) + 1; } return Object.entries(o).map(([a, b]) => a + ':' + b).join(' '); };
      const cut = L.filter(P => Math.max(P.shk.food, P.shk.strat, P.shk.rev) > 0.06).length, comp = L.filter(P => P.shk.n >= 2).length;
      const cr = crises.map(c => `${c.n.slice(0, 40)}[${c.fell.length}/${c.mem.length} fell, cas ${c.cas}, loss ${Math.round(c.loss * 100)}%, bands ${c.bands}, surv ${c.surv.length}, risen ${c.risen.length}${c.end ? '' : ', live'}]`).join('; ');
      return `fragility median ${(fr[fr.length >> 1] || 0).toFixed(2)} p90 ${(fr[Math.floor(fr.length * 0.9)] || 0).toFixed(2)} max ${(fr[fr.length - 1] || 0).toFixed(2)}; cut now ${cut}, compounding ${comp}; ` +
        `stats ${Object.entries(stats).map(([k, v]) => k + ' ' + v).join(', ')}; bands now ${bands.length}; policies ${cnt('shkTrade')} | ${cnt('shkRes')} | ${cnt('shkRef')}; crises ${crises.length}${cr ? ': ' + cr : ''}`;
    },
    ui: {
      chips: { importsCut: 'imports cut off', compound: 'compounding shocks', refugees: 'settling refugees', raiders: 'raiders', seapeoples: 'raiders who seized a coast' },
      sections: [{ tab: 'ovr', html: ovrSection }, { tab: 'pol', html: polSection },
        { tab: 'wld', html: () => worldSection(), wire: (P, own, el) => el.querySelectorAll('[data-pid]').forEach(s => { s.style.cursor = 'pointer'; s.onclick = () => { const Q = by(+s.dataset.pid); if (Q) { try { Render.flyTo(W.lat[Q.cap], W.lon[Q.cap]); } catch (e) {} } }; }) }],
      layers: [{ id: 'fragility', label: 'Dependency & fragility', paint, pixels, legend: () => `<div>${T('Dependency & fragility')}</div><div class="cat"><span class="sw" style="background:#50be5a"></span>${T('Self-reliant')}</div><div class="cat"><span class="sw" style="background:#f5be46"></span>${T('Exposed')}</div><div class="cat"><span class="sw" style="background:#f55046"></span>${T('Fragile: a fall elsewhere could break it')}</div><div class="cat"><span class="bl" style="border-top:2px solid #ff6432"></span>${T('Its main supplier (dashed: through a middleman)')}</div><div class="cat"><span class="bl" style="border-top:2px dashed #ff3c3c"></span>${T('Displaced raiders on the move')}</div>` }],
      tip, relTags, click,
    },
  });
})();
