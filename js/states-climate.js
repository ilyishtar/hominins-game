// =====================================================================
// Climate pillar: human-made climate change, clean industry and climate cooperation (docs/states-ext-api.md §24).
//  (a) emissions: a state burns fossil carbon in proportion to its industrial output (P.output × its people's industry × its
//      industrial base P.mInd), so richer states emit more per head (P.cEmisPC) unless clean-industry institutions (fx.clean:
//      cleaner fuels, renewables, carbon capture) decouple them; less as the cheap fossil fuel runs out (Sim.fossilLeft). Industrial
//      peoples outside states burn a little per head. They go to Sim.addCarbon; js/sim.js turns the carbon stock into
//      warming and sea-level rise laid on the climate record (Climate.force), which can hold back the next glacial onset.
//  (b) pollution: dense industrial provinces lose some carrying capacity to smoke and soot (States.kpoll, read by computeK),
//      cut by cleaner fuels and renewables (fx.pollCut).
//  (c) a climate accord: industrial states join when they feel the damage (warming, the sea, or an ice age coming back), when they
//      run international institutions and envoys, and when their bloc's leader is in it; big emitters are more reluctant. Members
//      build the clean institutions; outsiders ride free. Leaving costs legitimacy and goodwill with the members (mod.affinity).
//  (d) climate engineering (fx.geo): while the accord covers half the world's industry, members that run it hold the climate
//      near today's: cooling against strong warming, or warming against a returning ice age (Sim.carbon.geo).
//  (e) bad ends: tipping points (js/sim.js tipStep: permafrost, ice sheets, the AMOC, the monsoons) are announced here; past ~+6 °C
//      the humid tropics grow unlivable (Sim.climLive). A realm may run climate engineering alone (state.uni), at its own target: the
//      AI only when desperate and only back towards +1.5 °C, the player at any target it pays for, so cooling can fail the monsoons
//      and bring on an ice age (the glacial index rises, farming collapses); neighbours resent it. When engineering that masked
//      warming stops at once (its realm falls, the accord breaks), the masked warming returns within decades (termination shock).
//      "Burn everything" (P.cBurn): fossil expansion, ×2.5 emissions and no clean institutions, for cheap energy and standing.
//  Paid acts: join (or found) the accord, priced by how far the realm's own interest lies from it; leave; sabotage the accord;
//      burn everything (and stop); run climate engineering alone (cool, cool hard, warm) and stop it. Each priced by conditions.
//  Left out: carbon markets and transfers, adaptation (sea walls), fossil depletion's effect on industry itself, the Amazon dieback.
// API: States.ext.get('climate'): emissionsOf(P) (GtC a year), emissionsPC(P) (tC a person a year), accord(), member(P), damage(), willingness(P).
// =====================================================================
'use strict';

(() => {
  if (typeof States === 'undefined' || !States.ext) return;
  const ST = States, S = Sim, W = World, E = ST.E, F = ST.fields;
  const T = window.T || ((s, v) => v ? s.replace(/\{(\w+)\}/g, (m, k) => v[k] != null ? v[k] : m) : s);
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
  const by = id => ST.by(id), live = P => !!P && P.died === null;
  const il = (P, k) => ST.il(P, k);
  const PERCAP = 1.25e-9;  // GtC a person burns a year at full industry (about today's world average)
  const POLL_REF = 300;    // industrial people per km² at which smoke costs the most (POLL_MAX of capacity)
  const POLL_MAX = 0.1;
  const DEFECT_YRS = 150;  // how long leaving an accord is held against a state
  const kpoll = new Float32Array(W.N);
  ST.kpoll = kpoll;

  const fresh = () => ({ accord: null, defect: {}, emis: 0, peak: 0, uni: null, tipSeen: {}, sabot: null, lastGeo: 0 });
  const BURN = 2.5;        // how much more a realm burns under "burn everything"
  const UNI_T = { cool: 0, deep: -5, warm: 2 }; // a realm running engineering alone: cool to the natural climate (0 °C above the record), cool hard (−5 °C: an ice age), or warm by 2 °C
  let state = fresh();

  // ---------------- emissions and pollution ----------------
  /* A state burns carbon in proportion to its industrial OUTPUT (P.produce: harvest and trade income, before productivity), not its headcount: OUT_K per
     unit of output at full industry, scaled by the share of its people whose culture has industry and by its industrial base
     (0.3 + 0.7 P.mInd), less what clean institutions avoid and as fossil fuel runs out. So richer states emit more per head unless
     clean techs decouple them (P.cEmisPC, emissionsPC). OUT_K is set so that a fully industrial state at OPC_REF output per head
     burns PERCAP a person. Peoples outside states burn a little per head. Each province's smoke follows its share of the emissions. */
  const OPC_REF = 1, OUT_K = PERCAP / OPC_REF;
  function tick(dtY) {
    const A = S.alive(), indOf = new Map(); let any = false;
    for (const d of A) { const v = d.techs.level('industry'); if (v > 0.05) { indOf.set(d.id, v); any = true; } }
    const L = ST.alive();
    for (const P of L) { P.cEmis = 0; P.cEmisPC = 0; P._cW = 0; }
    if (!any) { if (state.emis) { kpoll.fill(0); state.emis = 0; } if (S.carbon) S.carbon.emis = 0; return; }
    const fossil = S.fossilLeft ? S.fossilLeft() : 1, pid = new Map(), li = W.landIdx;
    const polOf = o => { let P = pid.get(o); if (P === undefined) { P = by(o); P = live(P) && P.kind !== 'nomad' ? P : null; pid.set(o, P); } return P; };
    // pass 1: each state's industrial people
    for (let q = 0; q < li.length; q++) { const c = li[q], o = F.own[c]; if (!o) continue; const p = F.pop[c]; if (!(p > 0)) continue; const lv = indOf.get(F.dom[c]); if (!lv) continue; const P = polOf(o); if (P) P._cW += p * lv; }
    let tot = 0;
    // richer people consume more: cars, appliances, flights (×0.5 at subsistence, ×1 at a modern industrial realm's wealth per head, up to ×1.6)
    const W_EMIS = 10; // wealth per head (P.wealthPC) of a typical modern industrial realm
    const consume = P => clamp(0.5 + 0.5 * (P.wealthPC || 0) / W_EMIS, 0.5, 1.6);
    for (const P of L) {
      if (!(P._cW > 0) || !(P.pop > 0)) continue;
      const fx = P.fx || {}, clean = Math.min(0.95, fx.clean || 0);
      P.cEmis = OUT_K * Math.max(0, P.produce ?? P.output ?? 0) * Math.min(1, P._cW / P.pop) * (0.3 + 0.7 * (P.mInd || 0)) * fossil * (P.cBurn ? BURN : 1 - clean) * consume(P) * (1 + 0.4 * Math.min(1, (fx.cea) || 0)); // indoor farming and desalination burn energy
      P.cEmisPC = P.cEmis / P.pop; tot += P.cEmis;
    }
    // pass 2: smoke by province (a state's emissions shared by its industrial people), and the stateless industrial peoples
    for (let q = 0; q < li.length; q++) {
      const c = li[q], p = F.pop[c]; kpoll[c] = 0;
      if (!(p > 0)) continue;
      const lv = indOf.get(F.dom[c]); if (!lv) continue;
      const o = F.own[c], P = o ? polOf(o) : null;
      let e, cut = 0;
      if (P) { e = P._cW > 0 ? P.cEmis * p * lv / P._cW : 0; cut = Math.min(0.9, (P.fx && P.fx.pollCut) || 0); }
      else { e = p * 0.3 * lv * PERCAP * fossil; tot += e; }
      kpoll[c] = POLL_MAX * clamp(e / PERCAP / W.area[c] / POLL_REF, 0, 1.5) / 1.5 * (1 - cut);
    }
    state.emis = tot; state.peak = Math.max(state.peak, tot);
    if (S.addCarbon) S.addCarbon(tot * dtY);
    if (S.carbon) S.carbon.emis = tot;
  }
  const emissionsPC = P => (P && P.cEmisPC ? P.cEmisPC * 1e9 : 0); // tonnes of carbon a person a year

  // ---------------- damage, willingness and the accord ----------------
  const weightOf = P => (P.pop || 0) * (P.mInd || 0);
  // how much harm the world feels from its climate: warming beyond ~0.5 °C, the sea's rise, or an ice age returning on an industrial world
  function damage() {
    const C = S.carbon || {}, warm = clamp(((C.warm || 0) - (C.geo || 0) - 0.5) / 2, 0, 1), sea = clamp((C.slr || 0) / 5, 0, 0.5);
    const raw = typeof Climate !== 'undefined' ? Climate.state(Math.max(0, S.t)) : null;
    const ice = raw ? clamp((raw.Gt - 0.2) / 0.3, 0, 1) * clamp((state.emis || 0) / 0.5, 0, 1) : 0; // only a world with industry worries about the ice
    const tp = C.tip || {}, tips = 0.5 * (tp.mon || 0) + 0.3 * ((tp.amoc && tp.amoc.a) || 0), cold = clamp(-(C.warm || 0) / 2, 0, 1); // failed monsoons, a dead AMOC, a world cooled too far
    return Math.min(1, Math.max(warm + sea + tips, ice, cold));
  }
  function shareOf(P) { return state.emis > 0 ? (P.cEmis || 0) / state.emis : 0; }
  function willingness(P, D = damage()) {
    if (!live(P) || P.kind === 'nomad') return 0;
    const al = ST.alliances && ST.alliances.alOf ? ST.alliances.alOf(P.id) : null, ac = state.accord;
    const leadIn = !!(al && ac && al.lead !== P.id && ac.mem.includes(al.lead));
    const left = state.defect[P.id] != null && state.defect[P.id] - S.t < DEFECT_YRS;
    return clamp(0.15 + 0.6 * D + 0.25 * il(P, 'intlorder') + 0.15 * il(P, 'embassies') + (leadIn ? 0.15 : 0) - 0.5 * shareOf(P) + 0.2 * ((P.legit || 0.5) - 0.5) - (left ? 0.3 : 0), 0, 1);
  }
  const member = P => !!(P && state.accord && state.accord.mem.includes(P.id));
  function join(P, how) {
    const ac = state.accord; if (!ac || member(P)) return;
    ac.mem.push(P.id);
    ST.chron(P, T('{p} joins the {a}: it commits to cleaner industry.', { p: ST.the(P), a: ac.n }), { icon: '🌏', quiet: P.id !== E.playerId && how !== 'paid' });
  }
  function leave(P, how) {
    const ac = state.accord; if (!ac || !member(P)) return;
    ac.mem = ac.mem.filter(id => id !== P.id); state.defect[P.id] = S.t;
    ST.chron(P, T('{p} leaves the {a}: its partners will remember.', { p: ST.the(P), a: ac.n }), { icon: '🌏', quiet: P.id !== E.playerId && how !== 'paid' });
  }
  function found(P) {
    state.accord = { n: T('{c} Accord', { c: P.capName || P.name }), t: S.t, founder: P.id, mem: [P.id], cov: 0, geo: 0 };
    ST.chron(P, T('{p} brings states together in the {a} to cut the carbon that is changing the climate.', { p: ST.the(P), a: state.accord.n }), { icon: '🌏', key: true });
  }
  function coverage() {
    const ac = state.accord; if (!ac) return 0;
    let all = 0, mem = 0; for (const P of ST.alive()) { const w = weightOf(P); all += w; if (ac.mem.includes(P.id)) mem += w; }
    return all > 0 ? mem / all : 0;
  }
  function slow(dtY) {
    const L = ST.alive().filter(P => P.kind !== 'nomad' && (P.mInd || 0) > 0.1);
    const D = damage();
    let ac = state.accord;
    if (ac) ac.mem = ac.mem.filter(id => live(by(id)));
    if (!ac && D > 0.15 && L.length >= 3) {
      const keen = L.filter(P => P.id !== E.playerId).map(P => [P, willingness(P, D)]).filter(x => x[1] > 0.55).sort((a, b) => b[1] - a[1]);
      if (keen.length >= 3) { found(keen[0][0]); ac = state.accord; for (const [P] of keen.slice(1)) join(P); }
    }
    if (ac) {
      for (const P of L) {
        if (P.id === E.playerId) continue; // the player joins and leaves by paid acts
        const w = willingness(P, D);
        if (!member(P) && w > 0.5) join(P); else if (member(P) && w < 0.3) leave(P);
      }
      ac.cov = coverage();
      if (ac.mem.length < 2 || (ac.cov < 0.1 && S.t < ac.t - 100)) {
        const P = by(ac.mem[0]); if (live(P)) ST.chron(P, T('The {a} falls apart.', { a: ac.n }), { icon: '🌏', quiet: true });
        state.accord = ac = null;
      }
    }
    // a realm running engineering alone: gone, or (AI) no longer desperate
    if (state.uni) { const U = by(state.uni.pid); if (!live(U) || il(U, 'geoeng') < 0.3) state.uni = null; else if (U.id !== E.playerId && state.uni.aim === 'auto' && D < 0.3) state.uni = null; }
    if (!state.uni && D > 0.6 && !(ac && Math.abs(ac.geo || 0) > 0.2)) { // desperate, and no accord is doing it: the strongest realm that can, does
      const U = L.filter(P => P.id !== E.playerId && il(P, 'geoeng') >= 0.5).sort((a, b) => weightOf(b) - weightOf(a))[0];
      if (U) { state.uni = { pid: U.id, aim: 'auto', t: S.t, geo: 0 }; ST.chron(U, T('{p} begins to cool the world on its own, with aerosols in the stratosphere. No one asked the others.', { p: ST.the(U) }), { icon: '🛰', big: true }); }
    }
    // fossil expansion: big industrial realms that feel no harm and want no accord may burn everything they can dig
    for (const P of L) {
      if (P.id === E.playerId) continue;
      const w = willingness(P, D);
      if (!P.cBurn && w < 0.2 && D < 0.3 && !member(P) && (P.mInd || 0) > 0.4 && Math.random() < dtY / 3000) { P.cBurn = true; ST.chron(P, T('{p} opens every coalfield and well it has: cheap energy, whatever the cost to the air.', { p: ST.the(P) }), { icon: '🛢', quiet: true }); }
      else if (P.cBurn && (D > 0.5 || member(P))) P.cBurn = false;
    }
    engineer(ac);
    tipNews();
  }
  // climate engineering: members running it hold the climate near today's while the accord covers half the world's industry; a realm
  // running it alone sets its own target (state.uni). The world's engineering is the sum of both. A sudden stop of engineering that
  // was masking warming is announced: the warming comes back within decades (the carbon's warming lags only ~40 years).
  const uniCap = P => 4 * il(P, 'geoeng') * clamp(P.mInd || 0, 0.2, 1); // °C one realm can push the world by: stratospheric aerosols are cheap
  function uniGeo(base) {
    const u = state.uni; if (!u) return 0;
    const P = by(u.pid); if (!live(P) || il(P, 'geoeng') < 0.5) return 0;
    const cap = uniCap(P), raw = Climate.state(Math.max(0, S.t)), K = Climate.GT_PER_C;
    let tgt;
    if (u.aim === 'auto') tgt = raw.Gt - K * base > 0.15 ? (raw.Gt - 0.15) / K - base : base > 1.5 ? 1.5 - base : 0; // as the accord would
    else tgt = u.aim === 'warm' ? UNI_T.warm : (UNI_T[u.aim] != null ? UNI_T[u.aim] : 0) - base; // cool, deep: hold the world at the aim (°C above the record); warm: add
    return clamp(tgt, -cap, cap);
  }
  function engineer(ac) {
    const C = S.carbon; if (!C) return;
    const prev = C.geo || 0;
    let cap = 0;
    if (ac && ac.cov >= 0.5) { let all = 0; for (const P of ST.alive()) { const w = weightOf(P); all += w; if (member(P)) cap += w * il(P, 'geoeng'); } cap = all > 0 ? 3 * cap / all : 0;
      let gw = 0, gm = 0; for (const P of ST.alive()) if (member(P)) { const w = weightOf(P); gm += w; gw += w * Math.min(1, (P.fx && P.fx.gov) || 0); }
      cap *= 1 + 0.5 * (gm > 0 ? gw / gm : 0); } // global governance among the members: engineering at a larger scale
    let tgt = 0;
    if (cap > 0.01) {
      const raw = Climate.state(Math.max(0, S.t)), K = Climate.GT_PER_C, base = C.warm - (C.geo || 0);
      if (raw.Gt - K * base > 0.15) tgt = (raw.Gt - 0.15) / K - base; // an ice age returning: warm the world just enough
      else if (base > 1.5) tgt = 1.5 - base;                          // too hot: cool it back towards +1.5 °C
      tgt = clamp(tgt, -cap, cap);
    }
    if (ac) ac.geo = tgt;
    const base = C.warm - prev, u = uniGeo(base);
    if (state.uni) state.uni.geo = u;
    C.geo = clamp(tgt + u, -10, 8);
    if (prev < -1 && C.geo > prev + 0.8) ST.chron(null, T('Termination shock: the aerosols that held back {x} °C of warming are no longer renewed. The heat comes back within decades.', { x: (-prev).toFixed(1) }), { detail: { icon: '🥵', iconId: 'event-termination-shock' }, type: 'disaster', big: true });
    state.lastGeo = C.geo;
  }
  // tipping points crossed (js/sim.js tipStep) enter the chronicle once
  const TIPPING_ICONS = {
    heat: { icon: '🫠', iconId: 'event-deadly-heat' }, mon: { icon: '🚱', iconId: 'event-monsoon-failure' },
    amoc: { icon: '⛈', iconId: 'event-amoc-collapse' }, perma: { icon: '🟫', iconId: 'event-permafrost-thaw' },
  };
  const TIP_TEXT = {
    perma: () => T('Abrupt permafrost thaw: the frozen soils of the north release their carbon, and it will not freeze back.'),
    amoc: () => T('The Atlantic overturning has collapsed: a colder, drier North Atlantic rim, and the tropical rains shift south.'),
    wais: () => T('The West Antarctic ice sheet has begun its collapse: 3 metres of sea-level rise are now committed, whatever comes next.'),
    gis: () => T('Greenland’s ice sheet is past saving: 7 metres of sea-level rise over the coming millennia.'),
    easb: () => T('The East Antarctic subglacial basins are giving way: 2 more metres of sea-level rise committed.'),
    eais: () => T('The East Antarctic ice sheet itself has begun to go: some 50 metres of sea-level rise over ten thousand years.'),
    mon: () => T('The monsoons are failing: the rains that feed South and East Asia and the Sahel are drying up.'),
    heat: () => T('Deadly heat: in the humid tropical lowlands the air is now too hot and wet to cool a body; people can no longer live there outdoors.'),
  };
  function tipNews() {
    const C = S.carbon; if (!C || !C.tip) return;
    const tp = C.tip, seen = state.tipSeen, now = [];
    if (tp.perma && tp.perma.on) now.push('perma');
    if (tp.amoc && tp.amoc.a > 0.5) now.push('amoc');
    for (const id in tp.sheets || {}) if (tp.sheets[id].on) now.push(id);
    if ((tp.mon || 0) > 0.4) now.push('mon');
    if ((C.warm || 0) > 6.5) now.push('heat');
    for (const id of now) if (!seen[id]) {
      seen[id] = S.t;
      const detail = TIPPING_ICONS[id] || { icon: '🏔', iconId: 'event-ice-sheet-collapse' };
      ST.chron(null, TIP_TEXT[id](), { detail, type: 'disaster', big: true });
    }
  }
  // AI states build clean institutions when they are in the accord, feel the harm themselves, or choke on their own smoke
  function polSlow(P, dtY) {
    if (P.id === E.playerId || P.kind === 'nomad' || !P.pursue) return;
    if (!((P.mInd || 0) > 0.05) && !member(P)) return;
    let smoke = 0, n = 0; for (const c of P.cl) if (F.own[c] === P.id) { smoke += kpoll[c]; n++; }
    smoke = n ? smoke / n : 0;
    const w = willingness(P), m = member(P);
    P.pursue.cleanfuel = !P.cBurn && (m || w > 0.6 || smoke > 0.03);
    P.pursue.renewables = !P.cBurn && (m || w > 0.65);
    P.pursue.ccs = !P.cBurn && (m || w > 0.75);
    P.pursue.geoeng = (m && !!state.accord) || damage() > 0.55;
  }

  // ---------------- legitimacy and goodwill ----------------
  function legit(P, L) {
    if (member(P)) L.climateAccord = 0.02;
    if (P.cBurn && damage() < 0.4) L.cheapEnergy = 0.02;
    if (state.uni && state.uni.pid === P.id && Math.abs(state.uni.geo || 0) > 0.3) L.climateRogue = -0.02;
    if (state.defect[P.id] != null && state.defect[P.id] - S.t < DEFECT_YRS) L.climateDefection = -0.03;
  }
  function affinity(P, Q) {
    const ac = state.accord; if (!ac && !state.uni) return 0;
    const a = member(P), b = member(Q), dl = X => state.defect[X.id] != null && state.defect[X.id] - S.t < DEFECT_YRS;
    const u = state.uni && Math.abs(state.uni.geo || 0) > 0.3 ? state.uni.pid : null, tp = (S.carbon && S.carbon.tip) || {};
    if (u && (P.id === u) !== (Q.id === u)) return -0.25 - 0.35 * clamp((tp.mon || 0) + clamp(-(S.carbon.warm || 0), 0, 1), 0, 1); // someone else's hand on the world's climate
    if (!ac) return 0;
    if ((a && dl(Q)) || (b && dl(P))) return -0.2;
    return 0;
  }

  // ---------------- paid acts ----------------
  function plans(P) {
    const out = []; if (P.kind === 'nomad' || !((P.mInd || 0) > 0.05)) return out;
    const w = willingness(P), ac = state.accord, others = ST.alive().filter(Q => Q !== P && (Q.mInd || 0) > 0.1 && Q.kind !== 'nomad').length;
    if (!member(P)) out.push({ act: 'join', cost: ST.price(P, 16) * (1.7 - 1.3 * w),
      reason: !ac && others < 1 ? T('no other industrial state to make an accord with') : null, w });
    else out.push({ act: 'leave', cost: ST.price(P, 4), reason: null });
    const D = damage();
    // fossil expansion: cheap while the world feels no harm and the realm wants no accord, dear when the harm is plain
    if (!P.cBurn) out.push({ act: 'burn', cost: ST.price(P, 8) * (0.6 + 1.6 * D + 0.8 * w), reason: member(P) ? T('leave the accord first') : null });
    else out.push({ act: 'unburn', cost: ST.price(P, 3), reason: null });
    // sabotage: pull the accord's most reluctant members out (bribes, scares, leaks)
    if (ac && !member(P)) out.push({ act: 'sabotage', cost: ST.price(P, 18) * (1 + ac.mem.length / 5) * (0.7 + D), reason: ac.mem.length < 2 ? T('nothing left to break') : null });
    // climate engineering alone, at a target of the realm's choosing
    const can = il(P, 'geoeng') >= 0.5, why = can ? null : T('needs Climate engineering running in the realm');
    const C = S.carbon || {}, hot = clamp(((C.warm || 0) - (C.geo || 0) - 1.5) / 2, 0, 1);
    if (!state.uni || state.uni.pid !== P.id) {
      if (state.uni) out.push({ act: 'uniCool', cost: 0, reason: T('another realm already runs the world’s climate engineering') });
      else {
        out.push({ act: 'uniCool', cost: ST.price(P, 30) * (1.6 - hot), reason: why });
        out.push({ act: 'uniDeep', cost: ST.price(P, 30) * (3.5 - hot), reason: why });
        out.push({ act: 'uniWarm', cost: ST.price(P, 30) * (2.5 + hot), reason: why });
      }
    } else out.push({ act: 'uniStop', cost: ST.price(P, 6), reason: null });
    return out;
  }
  function act(P, a) {
    if (a === 'join') { if (!state.accord) found(P); else join(P, 'paid'); }
    else if (a === 'leave') leave(P, 'paid');
    else if (a === 'burn') { P.cBurn = true; ST.chron(P, T('{p} opens every coalfield and well it has: cheap energy, whatever the cost to the air.', { p: ST.the(P) }), { icon: '🛢', key: true }); }
    else if (a === 'unburn') P.cBurn = false;
    else if (a === 'sabotage') sabotage(P);
    else if (a === 'uniCool' || a === 'uniDeep' || a === 'uniWarm') {
      const aim = a === 'uniCool' ? 'cool' : a === 'uniDeep' ? 'deep' : 'warm';
      state.uni = { pid: P.id, aim, t: S.t, geo: 0 };
      ST.chron(P, aim === 'warm' ? T('{p} begins to warm the world on its own, with greenhouse gases made for the purpose.', { p: ST.the(P) })
        : aim === 'deep' ? T('{p} begins to cool the world hard, on its own: aerosols in the stratosphere, enough to bring back the ice.', { p: ST.the(P) })
        : T('{p} begins to cool the world on its own, with aerosols in the stratosphere. No one asked the others.', { p: ST.the(P) }), { icon: '🛰', key: true, big: true });
    } else if (a === 'uniStop') { if (state.uni && state.uni.pid === P.id) state.uni = null; }
  }
  function sabotage(P) {
    const ac = state.accord; if (!ac) return;
    const out = ac.mem.map(by).filter(live).map(Q => [Q, willingness(Q)]).sort((a, b) => a[1] - b[1]).slice(0, 2);
    for (const [Q] of out) leave(Q, 'sabotage');
    state.sabot = { t: S.t, by: P.id };
    if (Math.random() < 0.4) { state.defect[P.id] = S.t; ST.chron(P, T('{p} is exposed: it worked to break the {a}.', { p: ST.the(P), a: ac.n }), { icon: '🕵', key: true }); }
  }

  // ---------------- UI ----------------
  // items on one line, as the realm panel joins them (States.uiKit, else js/i18n.js): English "a, b" and "head (a, b)",
  // Chinese the middle dot; null, false and '' parts are dropped
  const keepPart = x => x !== null && x !== undefined && x !== false && x !== '';
  const joinFn = (k, f) => (...a) => { const g = (ST.uiKit && ST.uiKit[k]) || (typeof window !== 'undefined' && window[k]); return g ? g(...a) : f(...a); };
  const SEQ = joinFn('SEQ', (...a) => a.flat(Infinity).filter(keepPart).join(', '));
  const DETAILS = joinFn('DETAILS', (h, ...a) => { const x = SEQ(...a); return !x ? h : keepPart(h) ? h + ' (' + x + ')' : x; });
  const gtc = x => x >= 10 ? Math.round(x).toLocaleString() : x >= 0.1 ? x.toFixed(1) : x.toFixed(2);
  function overview(P, own) {
    if (!((P.mInd || 0) > 0.02) && !member(P) && !(P.cEmis > 0) && !(state.uni && state.uni.pid === P.id)) return '';
    const flags = (P.cBurn ? '<div class="small" style="color:#e8a33d">🛢 ' + T('Burning everything: every coalfield and well open') + '</div>' : '') + (state.uni && state.uni.pid === P.id ? '<div class="small" style="color:#e8a33d">🛰 ' + T('Engineering the world’s climate alone: {x} °C', { x: ((state.uni.geo || 0) >= 0 ? '+' : '') + (state.uni.geo || 0).toFixed(1) }) + '</div>' : '');
    const K = ST.uiKit, esc = K.esc, fx = P.fx || {}, clean = Math.min(0.95, fx.clean || 0);
    let h = `<div class="lbl" data-tip="${esc(T('What the realm’s industry puts into the air, and its part in the world’s effort to stop the climate changing.'))}">${T('Climate ⓘ')}</div>`;
    h += `<div class="small" data-tip="${esc(T('Fossil carbon burnt each year by the realm’s industry (billions of tonnes of carbon), its share of the world’s, and tonnes a person: it follows the realm’s industrial output, so a richer realm burns more per head. Clean-industry institutions avoid part of it.'))}">🏭 ${DETAILS(T('Emissions {x} GtC a year', { x: gtc(P.cEmis || 0) }), T('{s} of the world', { s: K.pct(shareOf(P)) }), T('{t} t a person', { t: emissionsPC(P).toFixed(1) }), clean > 0.01 && T('{c} avoided', { c: K.pct(clean) }))}</div>`;
    let smoke = 0, n = 0; for (const c of P.cl) if (F.own[c] === P.id) { smoke += kpoll[c]; n++; } smoke = n ? smoke / n : 0;
    if (smoke > 0.005) h += `<div class="small" data-tip="${esc(T('Smoke and soot in the industrial provinces: they carry fewer people. Cleaner fuels and renewables cut it.'))}">💨 ${T('Pollution')} ${K.bar(smoke / POLL_MAX, 'war')} ${T('−{x} capacity in its provinces', { x: K.pct(smoke) })}</div>`;
    h += flags;
    const ac = state.accord;
    if (ac) h += `<div class="small" data-tip="${esc(T('Members commit to clean industry and gain standing; those who stay out ride free; those who leave are remembered.'))}">🌏 ${member(P) ? T('Member of the {a}', { a: esc(ac.n) }) : T('Outside the {a}', { a: esc(ac.n) })}</div>`;
    if (own) {
      const pl = ST.ext.plans(P).filter(x => x.mod === 'climate');
      const j = pl.find(x => x.act === 'join'), l = pl.find(x => x.act === 'leave');
      if (j) h += K.tpButton('data-xact="climate:join"', ac ? T('🌏 Join the {a}', { a: esc(ac.n) }) : T('🌏 Found a climate accord'), j.cost, j.key, j.reason, T('Commit the realm to cleaner industry alongside other states. Cheap when the realm already feels the harm or runs international institutions; dear for a big emitter.'));
      if (l) h += K.tpButton('data-xact="climate:leave"', T('Leave the {a}', { a: esc(ac ? ac.n : '') }), l.cost, l.key, l.reason, T('Walk away from the commitments. The other members will hold it against the realm for generations.'));
      const b = pl.find(x => x.act === 'burn'), ub = pl.find(x => x.act === 'unburn'), sb = pl.find(x => x.act === 'sabotage');
      if (b) h += K.tpButton('data-xact="climate:burn"', T('🛢 Burn everything'), b.cost, b.key, b.reason, T('Open every coalfield and well: emissions two and a half times higher and no clean institutions, for cheap energy and a little standing while the world feels no harm. Cheap when the realm wants no accord; dear once the harm is plain.'));
      if (ub) h += K.tpButton('data-xact="climate:unburn"', T('Stop burning everything'), ub.cost, ub.key, ub.reason, T('Back to ordinary fossil use, and the clean institutions may be built again.'));
      if (sb) h += K.tpButton('data-xact="climate:sabotage"', T('🕵 Sabotage the {a}', { a: esc(ac ? ac.n : '') }), sb.cost, sb.key, sb.reason, T('Bribes, scares and leaks pull its two most reluctant members out. Four times in ten the realm is found out, and the members remember.'));
      const uc = pl.find(x => x.act === 'uniCool'), ud = pl.find(x => x.act === 'uniDeep'), uw = pl.find(x => x.act === 'uniWarm'), us = pl.find(x => x.act === 'uniStop');
      if (uc) h += K.tpButton('data-xact="climate:uniCool"', T('🛰 Cool the world alone'), uc.cost, uc.key, uc.reason, T('Aerosols in the stratosphere, run by the realm alone: the world held at its natural climate, as far as the realm’s engineering reaches. Neighbours resent a hand on their climate; strong aerosol cooling weakens the monsoons; and if it stops suddenly, the masked warming returns within decades.'));
      if (ud) h += K.tpButton('data-xact="climate:uniDeep"', T('🥶 Cool the world hard'), ud.cost, ud.key, ud.reason, T('Cool the world five degrees below its natural climate: the monsoons fail, the glacial index rises and farming collapses across the world, and ice sheets grow behind it. An ice age made on purpose.'));
      if (uw) h += K.tpButton('data-xact="climate:uniWarm"', T('♨ Warm the world alone'), uw.cost, uw.key, uw.reason, T('Greenhouse gases made for the purpose: two degrees warmer, against a returning ice age or for its own ends.'));
      if (us) h += K.tpButton('data-xact="climate:uniStop"', T('Stop the engineering'), us.cost, us.key, us.reason, T('Stop at once. If the engineering was masking warming, it returns within decades: a termination shock.'));
    }
    return h;
  }
  function worldSection() {
    const C = S.carbon; if (!C || !(C.burnt > 0.5)) return '';
    const K = ST.uiKit, esc = K.esc, air = (C.c1 || 0) + (C.c2 || 0), fl = S.fossilLeft ? S.fossilLeft() : 1, f = S.climate && S.climate.forced;
    let h = `<div class="lbl" data-tip="${esc(T('Human-made climate change: the carbon industry has put into the air warms the world and raises the sea, slowly, and a long tail of it holds back the next ice age.'))}">${T('Climate ⓘ')}</div>`;
    h += `<div class="small" data-tip="${esc(T('Carbon burnt so far, and how much of it is still in the air above the pre-industrial level. Half is taken up at once by sea and land; most of the rest over centuries; a quarter stays for tens of thousands of years.'))}">🏭 ${T('Burnt {b} GtC, {a} GtC still in the air, {e} GtC a year', { b: gtc(C.burnt), a: gtc(air), e: gtc(state.emis) })}</div>`;
    h += `<div class="small" data-tip="${esc(T('Warming above the climate record, after any climate engineering, and the sea-level rise it has brought so far (it keeps rising for centuries after the warming).'))}">🌡 ${DETAILS(T('Warming {w} °C', { w: (C.warm >= 0 ? '+' : '') + C.warm.toFixed(1) }), T('sea {s} m', { s: (C.slr >= 0 ? '+' : '') + C.slr.toFixed(1) }), fl < 0.95 && T('fossil fuel left {x}', { x: K.pct(fl) }))}</div>`;
    if (f && f.dGt > 0.02) h += `<div class="small" data-tip="${esc(T('The warmth holds back the ice: the glacial index is this much lower than the record, so a glacial onset comes later, or not at all while the carbon lasts.'))}"><span data-icon="ui-ice-held-back"></span> ${T('Holding back the ice: glacial index −{x}', { x: f.dGt.toFixed(2) })}</div>`;
    h += tipSection(C);
    const ac = state.accord;
    if (ac) {
      const mem = ac.mem.map(by).filter(live);
      h += `<div class="small" data-tip="${esc(T('States that have committed to cut their carbon. Climate engineering acts only while they hold half the world’s industry.'))}">🌏 ${DETAILS(esc(ac.n), T('{n} members, {c} of world industry', { n: mem.length, c: K.pct(ac.cov) }))}: ${mem.slice(0, 6).map(P => `<span data-pid="${P.id}">${esc(P.name)}</span>`).join(', ')}${mem.length > 6 ? '…' : ''}</div>`;
      if (Math.abs(ac.geo) > 0.02) h += `<div class="small">🛰 ${ac.geo > 0 ? T('Climate engineering warms the world by {x} °C against the ice', { x: ac.geo.toFixed(1) }) : T('Climate engineering cools the world by {x} °C', { x: (-ac.geo).toFixed(1) })}</div>`;
    }
    return h;
  }

  // the tipping points: each one's threshold, how close the world is, and what is committed once it is crossed
  function tipSection(C) {
    const K = ST.uiKit, esc = K.esc, tp = C.tip; if (!tp || !S.TIP) return '';
    const w = C.warm || 0, rows = [];
    const row = (ic, name, trig, on, what, extra) => {
      const near = !on && w > trig - 0.5, cls = on ? 'color:#e06c5a' : near ? 'color:#e8a33d' : '';
      rows.push('<div class="small" style="' + cls + '" data-tip="' + esc(what) + '">' + DETAILS(ic + ' ' + esc(name), on ? [T('crossed'), extra] : near ? T('close: {t} °C', { t: '+' + trig }) : T('at {t} °C', { t: '+' + trig })) + '</div>');
    };
    const sh = tp.sheets || {}, T_ = S.TIP;
    row('🟫', T('Permafrost'), T_.PERMA_TRIG, tp.perma.on, T('Frozen northern soils hold more carbon than the air. They thaw as the world warms, and past +4 °C abruptly; what they release does not freeze back.'), T('{x} GtC released', { x: Math.round(tp.perma.r || 0) }));
    const sheetName = { wais: T('West Antarctic ice'), gis: T('Greenland ice'), easb: T('East Antarctic basins'), eais: T('East Antarctic ice') };
    for (const hdef of T_.SHEETS) { const X = sh[hdef.id] || {}; row('🏔', sheetName[hdef.id], hdef.trig, X.on, T('Once warming passes its threshold, the ice sheet’s loss is committed and runs on for centuries to millennia even if the world cools again: {m} m of sea-level rise in all.', { m: hdef.m }), T('{x} m of {m} m', { x: (hdef.m * (X.x || 0)).toFixed(1), m: hdef.m })); }
    row('⛈', T('Atlantic overturning'), T_.AMOC_TRIG, tp.amoc.a > 0.5, T('The ocean current that warms Europe and the North Atlantic. Past about +4 °C it collapses within decades: a colder, drier North Atlantic rim, and weaker monsoons. It comes back only far below.'), K.pct(tp.amoc.a));
    let h = '<div class="small" data-tip="' + esc(T('Thresholds beyond which parts of the climate system change on their own and cannot easily be turned back (Armstrong McKay et al. 2022).')) + '"><b>' + T('Tipping points') + '</b></div>' + rows.join('');
    if ((tp.mon || 0) > 0.05) h += '<div class="small" style="color:#e06c5a" data-tip="' + esc(T('Strong aerosol cooling or a collapsed Atlantic overturning weakens the monsoons: much less rain in South and East Asia and the Sahel, and their harvests fail.')) + '">🚱 ' + T('Monsoons failing: {x}', { x: K.pct(tp.mon) }) + '</div>';
    if (w > 5) h += '<div class="small" style="color:#e06c5a" data-tip="' + esc(T('Past about +6 °C the humid tropical lowlands reach wet-bulb temperatures near 35 °C, at which a body cannot cool itself: no one can live there outdoors.')) + '">🫠 ' + (w > 6.5 ? T('Deadly heat in the humid tropics') : T('Deadly heat is near in the humid tropics')) + '</div>';
    if (w < -0.5) h += '<div class="small" style="color:#e06c5a" data-tip="' + esc(T('The world has been cooled below its natural climate: the glacial index rises at once and farming fails; ice sheets grow behind it over millennia.')) + '">🥶 ' + T('Cooled {x} °C below the natural climate', { x: (-w).toFixed(1) }) + '</div>';
    const u = state.uni;
    if (u) { const U = by(u.pid); if (live(U)) h += '<div class="small" data-tip="' + esc(T('One realm runs the world’s climate engineering alone, at a target of its own choosing. If it stops suddenly, the warming it masks returns within decades.')) + '">🛰 ' + T('{p} engineers the climate alone: {x} °C', { p: '<span data-pid="' + U.id + '">' + esc(U.name) + '</span>', x: ((u.geo || 0) >= 0 ? '+' : '') + (u.geo || 0).toFixed(1) }) + '</div>'; }
    if ((C.geo || 0) < -1) h += '<div class="small" style="color:#e8a33d" data-tip="' + esc(T('Engineering is masking this much warming. If it stops at once, the masked warming returns within decades: a termination shock.')) + '">⚠ ' + T('{x} °C of warming masked', { x: (-(C.geo || 0)).toFixed(1) }) + '</div>';
    return h;
  }

  ST.ext.register('climate', {
    order: 65,
    polFields: { cEmis: 0, cEmisPC: 0, cBurn: false },
    transient: ['_cW'],
    reset() { state = fresh(); kpoll.fill(0); },
    serialize: () => state,
    deserialize(o) { state = Object.assign(fresh(), o || {}); },
    tick, slow, polSlow, legit, affinity, plans, act,
    emissionsOf: P => (P && P.cEmis) || 0, emissionsPC, accord: () => state.accord, member, damage, willingness, coverage, uni: () => state.uni, uniCap, sabotage,
    check() {
      const bad = [];
      if (!Number.isFinite(state.emis) || state.emis < 0) bad.push('emissions ' + state.emis);
      const C = S.carbon; if (C && !['c1', 'c2', 'warm', 'slr', 'burnt'].every(k => Number.isFinite(C[k]))) bad.push('carbon ' + JSON.stringify(C));
      return bad;
    },
    debugSummary() {
      const C = S.carbon || {}, ac = state.accord;
      return `emissions ${gtc(state.emis)} GtC/yr, burnt ${gtc(C.burnt || 0)}, warming ${(C.warm || 0).toFixed(2)} °C, sea ${(C.slr || 0).toFixed(2)} m${ac ? `, accord ${ac.mem.length} members ${Math.round(100 * ac.cov)}% geo ${ac.geo.toFixed(2)}` : ''}`;
    },
    ui: { sections: [{ tab: 'ovr', html: overview }, { tab: 'wld', html: worldSection }] },
  });
})();
