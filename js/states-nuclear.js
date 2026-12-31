// =====================================================================
// Nuclear arsenals and exchanges (docs/states-ext-api.md §25). Until now the bomb only deterred (states-modern.js: the 'nuclear'
// institution, P.mNuke, deterrence). Here states build arsenals, deterrence can fail under pressure, and an exchange sets the
// world back in proportion to its size. Nothing is random without pressure: a nuclear state uses the bomb when it is losing a war
// badly (provinces lost, a collapsing regime), more readily against an ideological enemy and against one that cannot answer in
// kind; rival nuclear powers suffer rare false alarms, and very rarely one ends in a launch. A first use climbs a ladder: a few
// weapons on military targets, a limited exchange, a full exchange, each step likelier when the other side can retaliate.
//
// The physics are taken from Glasstone & Dolan, "The Effects of Nuclear Weapons" (3rd ed., 1977) and OTA, "The Effects of
// Nuclear War" (1979), and kept to scale on the map (states map layer "Nuclear war"):
//  - blast: 5 psi overpressure (most buildings destroyed, ~50% killed) at 7.0 km × Y^(1/3) for an optimum-height airburst
//    (Y in megatons; G&D fig. 3.73: ~4.4 miles for 1 Mt), about three-quarters of that for a surface burst;
//  - fire: third-degree burns at ~11 km for 1 Mt on a clear day, scaling ~Y^0.41 (G&D table 7.41);
//  - deaths: OTA's "lethal area" approach: everyone within the 5-psi ring counted dead, everyone outside alive (it errs both
//    ways and is roughly right on average), applied to a city's people spread at ~3,000 per km² (an industrial metropolis);
//  - fallout (surface bursts only): an elongated plume downwind with the prevailing winds of the latitude (trades, westerlies,
//    polar easterlies). The idealised unit-time dose-rate contours of G&D table 9.93 put the 100 rad/h (H+1) contour ~270 km
//    downwind of a 1 Mt fission surface burst in a 25 km/h wind (length scaling ~Y^0.45, width about a tenth); the lethal
//    zone (≥ ~1,000 rad/h at H+1, a lethal dose unsheltered within a day) is about a third as long and a sixth as wide.
//    The dose rate falls by the 7–10 rule (×7 the time, ÷10 the rate), so acute fallout kills within weeks; the land stays
//    contaminated by caesium-137 (half-life 30 years), which is what the map shows, fading with that half-life;
//  - nuclear winter: contested. Robock, Toon et al. (2007, 2019) and Xia et al. (Nature Food, 2022) model ~1.25 °C of global
//    cooling from 5 Tg of soot (100 Hiroshima-size weapons on cities) and several degrees from 150 Tg, with famine following;
//    Reisner et al. (2018) found far less soot reaching the stratosphere. The game takes the modest end: soot ~0.05 Tg per
//    city weapon of 15 kt (Toon et al. 2007), more for larger yields as burned area (~Y^(2/3)), capped at 150 Tg; cooling
//    1.5 °C × √(soot / 150 Tg), e-folding over 6 years; harvests fall ~1% of people per °C where granaries are empty.
// API: States.ext.get('nuclear'): arsenal(P), arsenalParts(P), strikes(), exchanges(), cooling(), pressure(P, w), strike(P, Q, level),
//      detonate(Q, n, yieldMt, mode, by) → deaths, windDir(lat, c), contamination(s), STRIKE (constants).
// =====================================================================
'use strict';

(() => {
  if (typeof States === 'undefined' || !States.ext) return;
  const ST = States, S = Sim, W = World, E = ST.E, F = ST.fields;
  const T = window.T || ((s, v) => v ? s.replace(/\{(\w+)\}/g, (m, k) => v[k] != null ? v[k] : m) : s);
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
  const rnd = () => Math.random();
  const by = id => ST.by(id), live = P => !!P && P.died === null;
  const il = (P, k) => ST.il(P, k);
  const KM_DEG = 111.32;

  // ---------------- physics (see the header for sources) ----------------
  const STRIKE = {
    R5_AIR: 7.0, R5_SURF: 5.3, R_BURN: 11, BURN_EXP: 0.41,           // km for 1 Mt: 5 psi (air / surface burst), third-degree burns
    CITY_DENS: 3000,                                                     // people per km² over an industrial city's built-up area
    PLUME_1MT: 270, PLUME_EXP: 0.45, PLUME_W: 0.1,                       // km to the 100 rad/h (H+1) contour for 1 Mt; width ratio
    LETHAL_L: 0.35, LETHAL_W: 0.06, SHELTER: 0.85,                       // lethal fallout zone (fractions of the plume); share of its people who shelter in time (OTA's cases assume most do)
    CS_HALF: 30,                                                          // years: caesium-137, the long contamination the map shows
    SOOT_15KT: 0.05, SOOT_MAX: 150, COOL_MAX: 1.5, COOL_TAU: 6, FAMINE: 0.01,
  };
  const r5 = (Y, surface) => (surface ? STRIKE.R5_SURF : STRIKE.R5_AIR) * Math.cbrt(Y);
  const rBurn = Y => STRIKE.R_BURN * Math.pow(Y, STRIKE.BURN_EXP);
  const plumeLen = Y => STRIKE.PLUME_1MT * Math.pow(Y, STRIKE.PLUME_EXP);
  const cellKm2 = c => W.area[c] || KM_DEG * KM_DEG * Math.cos(W.lat[c] * Math.PI / 180);
  // the prevailing wind a plume follows, as the direction it blows TOWARDS (radians, 0 = east, π/2 = north): trades below 30°,
  // westerlies to 60°, polar easterlies beyond; each target its own day's wind within ±20°
  function windDir(lat, c) {
    const a = Math.abs(lat), j = ((((c || 0) * 2654435761) >>> 0) % 1000 / 1000 - 0.5) * 0.7;
    let d;
    if (a < 30) d = lat >= 0 ? Math.PI + 0.35 : Math.PI - 0.35;   // north-east trades blow to the south-west; south-east trades to the north-west
    else if (a < 60) d = lat >= 0 ? 0.25 : -0.25;                // westerlies, a little poleward
    else d = Math.PI;                                            // polar easterlies
    return d + j;
  }
  const contamination = s => Math.pow(0.5, Math.max(0, s.t - S.t) / STRIKE.CS_HALF); // caesium-137 left of what fell

  // ---------------- state ----------------
  let state;
  const fresh = () => ({ strikes: [], exchanges: [], soot: 0, cool: 0, coolT: null, deaths: 0, alarms: 0, firstUse: null, seeded: false });
  state = fresh();

  // ---------------- arsenals: industry, ideology and the threat environment ----------------
  const modern = () => ST.ext.get('modern');
  const strShare = (() => { let t = null, m = new Map(); return P => { if (t !== E.stT) { t = E.stT; m = new Map(); let s = 0; const L = ST.alive(); for (const Q of L) s += ST.strength(Q); for (const Q of L) m.set(Q.id, s > 0 ? ST.strength(Q) / s : 0); } return m.get(P.id) || 0; }; })();
  const REGIME_F = { oneparty: 1.4, junta: 1.3, constitutional: 1, liberal: 0.7 };
  function umbrella(P) { // a nuclear-armed bloc leader whose camp P is in: extended deterrence
    const A = ST.alliances; if (!A) return null;
    for (const b of A.blocs || []) if (b.lead !== P.id && b.camp.includes(P.id)) { const L = by(b.lead); if (live(L) && L.mNuke != null) return L; }
    return null;
  }
  function arsenalParts(P) {
    const M = modern(), reg = M ? M.regimeOf(P) : null;
    let threat = 0, rival = null;
    for (const Q of ST.alive()) {
      if (Q === P || !(Q.nukes > 0)) continue;
      const aff = M ? M.ideologyAffinity(P, Q) : 0, hostile = clamp((1 - aff) / 2 + (ST.atWar(P.id, Q.id) ? 0.4 : 0), 0, 1.2);
      const t = Q.nukes * hostile * (Q.front && Q.front.has(P.id) ? 1 : 0.7);
      if (t > threat) { threat = t; rival = Q; }
    }
    const um = umbrella(P);
    const parts = {
      industry: P.mInd || 0,
      size: 50 + 6000 * strShare(P),
      rival: 0.9 * threat,
      regime: REGIME_F[reg] || 1,
      umbrella: um ? 0.3 : 1,
      armsControl: (1 - 0.3 * il(P, 'intlorder')) * (1 - 0.6 * Math.min(1, (P.fx && P.fx.gov) || 0)), // global governance: binding arms reductions
    };
    const target = clamp(parts.industry * (parts.size + parts.rival) * parts.regime * parts.umbrella * parts.armsControl, 0, 40000);
    return { parts, target, rival: rival ? rival.id : null, umbrella: um ? um.id : null, regime: reg };
  }
  const yieldOf = P => P.mNuke == null ? 0 : (P.mNuke - S.t < 10 ? 0.02 : 0.3); // fission weapons of ~20 kt first; thermonuclear warheads of a few hundred kt within a decade
  function polSlow(P, dtY) {
    if (P.mNuke == null || P.kind === 'nomad') { if (P.nukes) P.nukes = Math.max(0, P.nukes * Math.exp(-dtY / 15)); return; }
    const a = arsenalParts(P); P.nukeT = Math.round(a.target);
    const n = P.nukes || 0;
    if (a.target > n) P.nukes = n + Math.min(a.target - n, Math.max(5, (a.target - n) * (1 - Math.exp(-0.08 * dtY))), 1500 * dtY);
    else P.nukes = a.target + (n - a.target) * Math.exp(-0.04 * dtY);
    P.nukes = Math.max(il(P, 'nuclear') >= 0.5 ? 1 : 0, Math.round(P.nukes));
  }

  // ---------------- pressure: when deterrence fails ----------------
  function enemyOf(P, w) { const s = ST.sidesOf(w), mine = s.a.includes(P.id) ? 'a' : 'b'; return by(mine === 'a' ? w.b : w.a); }
  function pressure(P, w) { // 0 … ~2: how desperate P is in war w
    const s = ST.sidesOf(w), onA = s.a.includes(P.id); if (!onA && !s.b.includes(P.id)) return 0;
    const losing = Math.max(0, onA ? -w.score : w.score), lost = (onA ? w.gainB : w.gainA) || 0;
    const lostF = lost / Math.max(1, P.cells + lost);
    return clamp(1.5 * losing + 2.5 * lostF + 0.4 * Math.max(0, (P.stress || 0) - 1), 0, 2);
  }
  function useRate(P, Q, w) { // per year
    const D = pressure(P, w); if (D <= 0.6) return 0;
    const M = modern(), aff = M ? M.ideologyAffinity(P, Q) : 0, hostile = (1 - aff) / 2;
    const restraint = Q.nukes > 0 ? 0.7 : 0.3; // mutual assured destruction; against a state without the bomb, the taboo alone
    return 0.03 * (D - 0.6) * (0.5 + hostile) * (1 - restraint);
  }
  function warTick(w, dtY) {
    const s = ST.sidesOf(w);
    for (const id of s.a.concat(s.b)) {
      const P = by(id); if (!live(P) || !(P.nukes > 0) || P.id === E.playerId) continue; // the player decides for their own state
      const Q = enemyOf(P, w); if (!live(Q)) continue;
      if (rnd() < 1 - Math.exp(-useRate(P, Q, w) * dtY)) { strike(P, Q, 1, w); return; }
    }
  }
  function slow(dtY) {
    // false alarms between hostile nuclear powers (1962, 1979, 1983 …); about one in thirty ends in a launch
    const N = ST.alive().filter(P => P.nukes >= 100), M = modern();
    for (let i = 0; i < N.length; i++) for (let j = i + 1; j < N.length; j++) {
      const P = N[i], Q = N[j], aff = M ? M.ideologyAffinity(P, Q) : 0; if (aff > 0.2) continue;
      if (rnd() < 1 - Math.exp(-0.002 * dtY * (1 - aff) / 2)) {
        state.alarms++;
        const who = rnd() < 0.5 ? P : Q, other = who === P ? Q : P;
        if (rnd() < 1 / 30 && who.id !== E.playerId) { ST.chron(who, T('A false alarm in {p}: radar shows a launch from {q} that never came, and the answer goes out.', { p: ST.the(who), q: ST.the(other) }), { detail: { icon: '☢', iconId: 'event-false-alarm' }, world: true, big: true }); strike(who, other, 1, null); }
        else ST.chron(who, T('False alarm: {p}\'s early warning shows missiles from {q}. The officers on duty wait, and nothing comes.', { p: ST.the(who), q: ST.the(other) }), { detail: { icon: '☢', iconId: 'event-false-alarm' }, quiet: who.id !== E.playerId && other.id !== E.playerId });
      }
    }
    // soot settles out of the stratosphere
    if (state.soot > 0) { state.soot *= Math.exp(-dtY / STRIKE.COOL_TAU); if (state.soot < 0.05) state.soot = 0; }
    state.cool = coolOf(state.soot); S.nukeCool = state.cool;
  }
  const coolOf = soot => soot > 0 ? STRIKE.COOL_MAX * Math.sqrt(Math.min(STRIKE.SOOT_MAX, soot) / STRIKE.SOOT_MAX) : 0;

  // ---------------- an exchange ----------------
  /* Delivery (states-space.js: launchers and missiles are the same rockets). Bombers can be shot down (air defences took a
     quarter of attacking bombers in the planning of the 1950s) and a bomber force can be caught on the ground, so an answer in kind
     is less sure; ballistic missiles mostly get through; ICBMs in silos and submarines always do, and make retaliation certain. */
  const DELIV = { bomber: { hit: 0.75, answer: 0.8 }, irbm: { hit: 0.9, answer: 0.95 }, icbm: { hit: 1, answer: 1.2 } };
  const delivOf = X => { const sp = ST.ext.get('space'); return DELIV[sp && sp.delivery ? sp.delivery(X) : 'bomber'] || DELIV.bomber; };
  const LEVEL_N = [0, P => Math.min(P.nukes, 1 + Math.floor(rnd() * 3)), P => Math.min(P.nukes, Math.max(5, Math.round(0.05 * P.nukes))), P => Math.round(0.7 * P.nukes)];
  const LEVEL_NAME = ['', 'a nuclear strike', 'a limited nuclear exchange', 'a full nuclear exchange'];
  function strike(P, Q, level, w) {
    if (!live(P) || !live(Q) || !(P.nukes > 0)) return null;
    // the ladder: an answer in kind is likely where the other side can give it
    let L = level || 1;
    const ans = delivOf(Q).answer;
    while (L < 3 && rnd() < (Q.nukes > 0 ? Math.min(0.9, (L === 1 ? 0.55 : 0.45) * ans) : (L === 1 ? 0.1 : 0.05))) L++;
    const ex = { t: S.t, a: P.id, b: Q.id, an: P.name, bn: Q.name, level: L, n: 0, deaths: 0, soot: 0, also: [] };
    const fire = (X, Y) => { const n = LEVEL_N[L](X); if (!(n > 0)) return; X.nukes -= n; ex.n += n; const hit = Math.max(1, Math.round(n * delivOf(X).hit)); const r = volley(X, Y, hit, L); ex.deaths += r.deaths; ex.soot += r.soot; };
    fire(P, Q);
    if (Q.nukes > 0 && L >= 2) fire(Q, P);
    if (L === 3) { const um = umbrella(Q); if (um && um !== P && um.nukes > 0) { ex.also.push(um.id); const n = Math.round(0.5 * um.nukes); um.nukes -= n; ex.n += n; const r = volley(um, P, n, 3); ex.deaths += r.deaths; ex.soot += r.soot; } }
    state.soot = Math.min(STRIKE.SOOT_MAX, state.soot + ex.soot); state.cool = coolOf(state.soot); S.nukeCool = state.cool;
    ex.cool = +state.cool.toFixed(2);
    if (ex.cool > 0.05) ex.deaths += famine(ex.cool);
    ex.deaths = Math.round(ex.deaths); state.deaths += ex.deaths;
    state.exchanges.push(ex); if (state.exchanges.length > 40) state.exchanges.shift();
    const first = !state.firstUse; if (first) state.firstUse = { t: S.t, pid: P.id };
    ST.chron(P, T('{what}: {p} fires {n} nuclear weapons at {q}. About {d} people die.', { what: T(LEVEL_NAME[L]).replace(/^./, c => c.toUpperCase()), p: ST.the(P), q: ST.the(Q), n: ex.n.toLocaleString(), d: ST.fmtN(ex.deaths) }), { detail: { icon: '☢', iconId: 'event-nuclear-exchange' }, world: true, big: true, key: P.id === E.playerId || Q.id === E.playerId, c: Q.cap, type: 'disaster' });
    if (w) w.exh = (w.exh || 0) + (L >= 2 ? 1.2 : 0.3); // a nuclear war ends the war it grew from
    ST.ext.event('nuclear', { P, Q, level: L, n: ex.n, deaths: ex.deaths });
    return ex;
  }
  // P's warheads on Q: at level 1 military targets near the front; above, a share on cities (airbursts) and the rest on
  // forces and bases (surface bursts, which make the fallout) — OTA's mixed attacks
  function volley(P, Q, n, L) {
    const Y = yieldOf(P) || 0.02, own = Q.cl.filter(c => F.own[c] === Q.id); if (!own.length) return { deaths: 0, soot: 0 };
    const cityShare = L === 1 ? 0 : 0.4;
    const nCity = Math.round(n * cityShare), nMil = n - nCity;
    let deaths = 0, soot = 0;
    const pop0 = Q.pop;
    if (nCity > 0) { // the most populous provinces, weapons in proportion to √population
      const cities = own.slice().sort((a, b) => F.pop[b] - F.pop[a]).slice(0, Math.max(1, Math.min(own.length, nCity)));
      const wsum = cities.reduce((a, c) => a + Math.sqrt(F.pop[c]), 0);
      let left = nCity;
      cities.forEach((c, i) => { const k = i === cities.length - 1 ? left : Math.min(left, Math.max(1, Math.round(nCity * Math.sqrt(F.pop[c]) / wsum))); left -= k; if (k > 0) { const r = detonateAt(c, k, Y, false, P, Q); deaths += r.deaths; soot += r.soot; } });
    }
    if (nMil > 0) { // bases and silos spread over the land; at level 1, the provinces at the front
      const pool = L === 1 && P.front ? own.filter(c => { for (let m = 0; m < 8; m++) { const j = W.nb[c * 8 + m]; if (j >= 0 && F.own[j] === P.id) return true; } return false; }) : own;
      const tg = rural(pool.length ? pool : own);
      const per = Math.max(1, Math.ceil(nMil / Math.min(tg.length, Math.max(1, Math.round(nMil / 3)))));
      let left = nMil;
      for (let i = 0; left > 0 && i < tg.length * 3; i++) { const c = tg[Math.floor(rnd() * tg.length)], k = Math.min(left, per); left -= k; const r = detonateAt(c, k, Y, true, P, Q); deaths += r.deaths; soot += r.soot; }
    }
    // the realm struck: industry, institutions, legitimacy and trade fall with the share of its people killed
    const loss = clamp(deaths / Math.max(1, pop0), 0, 1);
    if (loss > 0) {
      if (Q.inst) for (const k in Q.inst) Q.inst[k] = Math.max(0, Q.inst[k] * (1 - Math.min(0.8, 2.5 * loss)));
      Q.mInd = (Q.mInd || 0) * (1 - Math.min(0.9, 3 * loss));
      Q.shock = (Q.shock || 0) + 2 * loss; Q.legit = Math.max(0.01, Q.legit - Math.min(0.5, loss));
      Q.army = (Q.army || 0) * (1 - Math.min(0.9, 2 * loss));
      if (loss > 0.1 && Q.trade) { for (const t of Q.trade) { const R = by(t.id); if (R && R.trade) R.trade = R.trade.filter(x => x.id !== Q.id); } Q.trade = []; }
      Q.nkLoss = Math.max(Q.nkLoss || 0, loss); Q.nkT = S.t;
    }
    return { deaths, soot };
  }
  // forces, bases and silos lie mostly away from the cities: the less populous 70% of a realm's provinces
  const rural = cells => { if (cells.length < 4) return cells; const o = cells.slice().sort((a, b) => F.pop[a] - F.pop[b]); return o.slice(0, Math.max(1, Math.ceil(0.7 * o.length))); };
  function killIn(c, f) { // a share f of everyone in cell c
    if (!(f > 0)) return 0; let k = 0;
    for (const d of S.alive()) { const v = d.dens[c]; if (v > 0) { const x = v * Math.min(1, f); d.dens[c] = v - x; d.total = Math.max(0, d.total - x); k += x; } }
    F.pop[c] = Math.max(0, F.pop[c] - k);
    return k;
  }
  function detonateAt(c, k, Y, surface, P, Q) {
    const area = cellKm2(c), pop = F.pop[c], urb = clamp(0.15 + 0.45 * (Q.mInd || 0), 0.15, 0.7);
    const urbanPop = pop * urb, cityArea = Math.max(10, urbanPop / STRIKE.CITY_DENS), lethal = Math.PI * r5(Y, surface) ** 2;
    // blast and fire: the city's people under the lethal area of k weapons (overlaps saturate), and the countryside around
    const dead = urbanPop * (1 - Math.exp(-k * lethal / cityArea)) + (pop - urbanPop) * (1 - Math.exp(-k * lethal / area));
    let deaths = killIn(c, dead / Math.max(1, pop));
    const burned = Math.min(area, k * Math.PI * rBurn(Y) ** 2);
    F.scar[c] = Math.min(0.85, F.scar[c] + 0.1 + 0.6 * burned / area);
    const soot = surface ? 0 : k * STRIKE.SOOT_15KT * Math.pow(Y / 0.015, 2 / 3) * Math.min(1, urbanPop / 5e5);
    // fallout: the lethal zone downwind, cell by cell
    // the aim point: a city or base somewhere in the 1° cell, not its centre (a deterministic point per strike)
    const hseed = ((c * 2654435761) ^ (state.strikes.length * 40503)) >>> 0, jx = (hseed % 1000) / 1000 - 0.5, jy = ((hseed >>> 10) % 1000) / 1000 - 0.5;
    const s = { t: S.t, c, la: +(W.lat[c] + 0.8 * jy).toFixed(3), lo: +(W.lon[c] + 0.8 * jx).toFixed(3), k, y: Y, sf: surface ? 1 : 0, by: P.id, on: Q.id, d: 0, wd: +windDir(W.lat[c], c + state.strikes.length).toFixed(3), L: Math.round(plumeLen(Y * Math.min(k, 9))) }; // the contours scale with the total yield on the aim point
    if (surface) {
      const Ll = STRIKE.LETHAL_L * s.L, Lw = STRIKE.LETHAL_W * s.L, steps = Math.max(1, Math.ceil(Ll / 40));
      for (let i = 0; i < steps; i++) {
        const dkm = (i + 0.5) * Ll / steps, la = s.la + Math.sin(s.wd) * dkm / KM_DEG, lo = s.lo + Math.cos(s.wd) * dkm / (KM_DEG * Math.max(0.1, Math.cos(s.la * Math.PI / 180)));
        const j = cellAt(la, lo); if (j < 0 || !W.land[j]) continue;
        const a = (Ll / steps) * Lw * Math.PI / 4, f = clamp(a / cellKm2(j), 0, 1) * (1 - STRIKE.SHELTER);
        deaths += killIn(j, f);
        F.scar[j] = Math.min(0.85, F.scar[j] + 0.25 * clamp(a / cellKm2(j) * 4, 0, 1)); // caesium on the fields: fewer can farm there for decades
      }
    }
    s.d = Math.round(deaths);
    state.strikes.push(s); if (state.strikes.length > 4000) state.strikes.splice(0, state.strikes.length - 4000);
    if (ST.recordCrisisLoss) ST.recordCrisisLoss(c, 'nuclear', deaths);
    return { deaths, soot };
  }
  function cellAt(lat, lon) {
    const GW = W.GW, GH = W.GH; lon = ((lon + 180) % 360 + 360) % 360 - 180;
    const y = Math.floor(90 - lat), x = Math.floor(lon + 180); if (y < 0 || y >= GH) return -1;
    return y * GW + ((x % GW) + GW) % GW;
  }
  // a short, modest cooling: harvests fall, and where granaries are empty some people starve
  function famine(dT) {
    let k = 0;
    for (const c of W.landIdx) { const p = F.pop[c]; if (!(p > 0) || !(F.grain[c] > 0.1 || F.hort[c] > 0.1)) continue; k += killIn(c, STRIKE.FAMINE * dT * (1 - (ST.gran ? ST.gran[c] : 0))); }
    return k;
  }
  // the detonation a test or another module asks for: n weapons of Y Mt on Q, 'city' (airbursts) or 'military' (surface bursts)
  function detonate(Q, n, Y, mode, P) {
    const r = { deaths: 0, soot: 0 }, own = Q.cl.filter(c => F.own[c] === Q.id); if (!own.length) return 0;
    const by0 = P || { id: 0, front: null };
    if (mode === 'city') { const c = own.slice().sort((a, b) => F.pop[b] - F.pop[a]); const per = Math.max(1, Math.ceil(n / Math.min(c.length, n))); let left = n; for (const x of c) { if (left <= 0) break; const k = Math.min(per, left); left -= k; const z = detonateAt(x, k, Y, false, by0, Q); r.deaths += z.deaths; r.soot += z.soot; } }
    else { const tg = rural(own); let left = n; for (let i = 0; left > 0; i++) { const x = tg[i % tg.length], k = Math.min(3, left); left -= k; r.deaths += detonateAt(x, k, Y, true, by0, Q).deaths; } }
    state.soot = Math.min(STRIKE.SOOT_MAX, state.soot + r.soot); state.cool = coolOf(state.soot); S.nukeCool = state.cool;
    return r.deaths;
  }

  // ---------------- the player's paid act ----------------
  function plans(P) {
    const out = []; if (!(P.nukes > 0)) return out;
    for (const w of E.wars) {
      if (w.ended || !ST.warHas(w, P.id)) continue;
      const Q = enemyOf(P, w); if (!live(Q)) continue;
      const D = pressure(P, w), M = modern(), aff = M ? M.ideologyAffinity(P, Q) : 0;
      // the taboo is the price: dear when the war is not going badly, dearer still against a state that can answer in kind
      out.push({ act: 'strike', arg: String(Q.id), cost: ST.price(P, 40) * (2.5 - Math.min(1.5, D)) * (Q.nukes > 0 ? 1.6 : 1) * (1.2 - 0.2 * (1 - aff) / 2),
        reason: null, q: Q.id, d: D });
    }
    return out;
  }
  function act(P, a, pln) {
    if (a !== 'strike') return;
    const Q = by(+(pln && (pln.arg || pln.q))); if (!live(Q)) return;
    const w = E.wars.find(x => !x.ended && ST.warHas(x, P.id) && ST.warHas(x, Q.id));
    strike(P, Q, 1, w || null);
  }

  // ---------------- UI ----------------
  const fmtKm = x => x >= 10 ? Math.round(x) : x.toFixed(1);
  // items on one line, as the realm panel joins them (States.uiKit, else js/i18n.js): English "head (a, b)",
  // Chinese the middle dot; null, false and '' parts are dropped
  const keepPart = x => x !== null && x !== undefined && x !== false && x !== '';
  const DETAILS = (h, ...a) => {
    const g = (ST.uiKit && ST.uiKit.DETAILS) || (typeof window !== 'undefined' && window.DETAILS); if (g) return g(h, ...a);
    const x = a.flat(Infinity).filter(keepPart).join(', '); return !x ? h : keepPart(h) ? h + ' (' + x + ')' : x;
  };
  function arsenalTip(P) {
    const a = arsenalParts(P), p = a.parts, R = a.rival ? by(a.rival) : null, U = a.umbrella ? by(a.umbrella) : null;
    return T('Warheads it keeps: industry ×{i}, size of the realm and its rival\'s arsenal ({r}), regime ×{g}, a bloc leader\'s umbrella ×{u}, arms control ×{c}. One-party states and juntas build big arsenals, liberal democracies and states under an ally\'s umbrella small ones; a hostile rival with the bomb drives an arms race. Target {t}.',
      { i: p.industry.toFixed(2), r: R ? T('{q}: {n} warheads', { q: R.name, n: Math.round(R.nukes).toLocaleString() }) : T('none'), g: p.regime.toFixed(1), u: U ? p.umbrella.toFixed(1) + ' (' + U.name + ')' : '1', c: p.armsControl.toFixed(2), t: Math.round(a.target).toLocaleString() });
  }
  function overview(P, own) {
    if (!(P.nukes > 0) && !(P.nkLoss > 0)) return '';
    const K = ST.uiKit, esc = K.esc;
    let h = `<div class="lbl" data-tip="${esc(T('The realm’s nuclear weapons and what they have cost it.'))}">${T('Nuclear arms ⓘ')}</div>`;
    if (P.nukes > 0) h += `<div class="small" data-tip="${esc(arsenalTip(P))}">☢ ${DETAILS(T('{n} warheads', { n: Math.round(P.nukes).toLocaleString() }), T('~{y} kt each', { y: Math.round(yieldOf(P) * 1000) }))}</div>`;
    if (P.nukes > 0) { const sp = ST.ext.get('space'), dv = sp && sp.delivery ? sp.delivery(P) : 'bomber';
      h += `<div class="small" data-tip="${esc(T('Space launchers and ballistic missiles are the same rockets: the V-2 was both, and the R-7 Semyorka, the first ICBM, launched Sputnik in 1957. Sounding rockets give ballistic missiles, the orbital launcher ICBMs (see 🪐 Reach). Bombers can be shot down and caught on the ground; missiles get through, and make an answer in kind certain.'))}"><span data-icon="space-deliv-${dv}"></span> ${dv === 'bomber' ? T('delivered by bombers') : dv === 'irbm' ? T('ballistic missiles, twins of the sounding rockets') : T('ICBMs, twins of the orbital launcher')}</div>`; }
    if (P.nkLoss > 0) h += `<div class="small" data-tip="${esc(T('The share of its people killed by nuclear weapons, at its worst.'))}">💀 ${T('Lost {x}% of its people to nuclear attack ({t})', { x: Math.round(P.nkLoss * 100), t: K.when(P.nkT) })}</div>`;
    return h;
  }
  function worldSection() {
    const L = ST.alive().filter(P => P.nukes > 0).sort((a, b) => b.nukes - a.nukes);
    if (!L.length && !state.exchanges.length) return '';
    const K = ST.uiKit, esc = K.esc;
    let h = `<div class="lbl" data-tip="${esc(T('Nuclear arsenals and the exchanges fought with them. Effects follow Glasstone & Dolan (1977) and OTA (1979); see the Nuclear war map layer.'))}">${T('Nuclear weapons ⓘ')}</div>`;
    const tot = L.reduce((a, P) => a + P.nukes, 0);
    if (L.length) h += `<div class="small">☢ ${T('{n} warheads in {k} states', { n: Math.round(tot).toLocaleString(), k: L.length })}: ${L.slice(0, 5).map(P => `<span data-tip="${esc(arsenalTip(P))}">${esc(P.name)} ${Math.round(P.nukes).toLocaleString()}</span>`).join(', ')}</div>`;
    for (const ex of state.exchanges.slice(-5).reverse()) h += `<div class="small">💥 ${K.when(ex.t)}: ${DETAILS(`${esc(T(LEVEL_NAME[ex.level]))}, ${esc(ex.an)} → ${esc(ex.bn)}${ex.also.length ? ' +' + ex.also.length : ''}`, T('{n} weapons', { n: ex.n.toLocaleString() }), T('{d} dead', { d: ST.fmtN(ex.deaths) }))}</div>`;
    if (state.cool > 0.05) h += `<div class="small" data-tip="${esc(T('Soot from burning cities shades the Earth for a few years. How much is contested: Robock, Toon and colleagues model severe cooling and famine; Reisner and colleagues (2018) found far less soot reaching the stratosphere. The game takes the modest end.'))}">🌫 ${T('Smoke from burned cities: the world {x} °C cooler for a few years', { x: state.cool.toFixed(1) })}</div>`;
    if (state.deaths > 0) h += `<div class="small">${T('Killed by nuclear weapons in all: {d}', { d: ST.fmtN(state.deaths) })}</div>`;
    return h;
  }
  // the map: everything to scale on the 4-pixel-per-degree overlay (one pixel ≈ 28 km north–south), drawn by area covered,
  // so a single city strike is a fraction of a pixel; the ring around recent strikes is a marker only, not to scale
  function pixels(out, OW, OS) {
    if (!state.strikes.length) return;
    const OH = W.GH * OS, kmY = KM_DEG / OS, blend = (o, r, g, b, a) => { if (a <= 0) return; const t = Math.min(1, a / 255), u = 1 - t; out[o] = r * t + out[o] * u; out[o + 1] = g * t + out[o + 1] * u; out[o + 2] = b * t + out[o + 2] * u; out[o + 3] = Math.max(out[o + 3], a); };
    const disc = (cx, cy, rx, ry, col, a) => { // anti-aliased ellipse by 4×4 supersampling
      const x0 = Math.floor(cx - rx - 1), x1 = Math.ceil(cx + rx + 1), y0 = Math.max(0, Math.floor(cy - ry - 1)), y1 = Math.min(OH - 1, Math.ceil(cy + ry + 1));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        let cov = 0; for (let sy = 0; sy < 4; sy++) for (let sx = 0; sx < 4; sx++) { const dx = (x + (sx + 0.5) / 4 - cx) / Math.max(1e-3, rx), dy = (y + (sy + 0.5) / 4 - cy) / Math.max(1e-3, ry); if (dx * dx + dy * dy <= 1) cov++; }
        if (cov) blend((y * OW + ((x % OW) + OW) % OW) * 4, col[0], col[1], col[2], a * cov / 16);
      }
    };
    for (const s of state.strikes) {
      const age = s.t - S.t, la = s.la != null ? s.la : W.lat[s.c], lo = s.lo != null ? s.lo : W.lon[s.c], cosl = Math.max(0.1, Math.cos(la * Math.PI / 180)), kmX = kmY * cosl;
      const cx = (lo + 180) / 360 * OW, cy = (90 - la) / 180 * OH;
      // contaminated ground downwind (surface bursts): the 100 rad/h (H+1) plume's footprint, fading with caesium-137's half-life
      if (s.sf) {
        const cont = contamination(s), Lp = s.L / kmY, wd = s.wd, n = Math.max(2, Math.ceil(Lp * 2));
        for (let i = 0; i < n; i++) {
          const f = (i + 0.5) / n, dkm = f * s.L, hw = 0.5 * STRIKE.PLUME_W * s.L * Math.sqrt(f) * 2; // widening downwind
          const px = cx + Math.cos(wd) * dkm / kmX, py = cy - Math.sin(wd) * dkm / kmY;
          disc(px, py, Math.max(0.05, hw / kmX), Math.max(0.05, hw / kmY), [196, 182, 92], 150 * cont * (1 - 0.7 * f) * Math.min(1, s.L / n / kmY * 2));
        }
      }
      // burned and destroyed ground: third-degree-burn and 5-psi areas of all the weapons on this target, as equal-area discs
      const fade = Math.exp(-age / 40); // cities are rebuilt within decades
      const rb = Math.sqrt(s.k) * rBurn(s.y), r5k = Math.sqrt(s.k) * r5(s.y, s.sf);
      disc(cx, cy, rb / kmX, rb / kmY, [92, 58, 40], 220 * fade);
      disc(cx, cy, r5k / kmX, r5k / kmY, [28, 22, 22], 240 * fade);
      if (age < 150 && !s.sf) { // marker ring around a struck city, not to scale
        for (let t = 0; t < 16; t++) { const an = t / 16 * 2 * Math.PI, x = Math.round(cx + 2.2 * Math.cos(an)), y = Math.round(cy + 2.2 * Math.sin(an)); if (y >= 0 && y < OH) blend((y * OW + ((x % OW) + OW) % OW) * 4, 255, 255, 255, 90 * (1 - age / 150)); }
      }
    }
  }
  function paint(data) { /* cells are left clear: strikes are far smaller than a cell, and drawn to scale on the overlay */ }
  function tip(c, layer) {
    if (layer !== 'nuclear') return '';
    const here = state.strikes.filter(s => s.c === c); if (!here.length) return '';
    const s = here[here.length - 1], K = ST.uiKit;
    const ln = T('Struck {t}: {k} weapons of ~{y} kt ({how}). Each destroyed most buildings within {r5} km (5 psi) and burned exposed skin within {rb} km; about {d} died here.',
      { t: K.when(s.t), k: s.k, y: Math.round(s.y * 1000), how: s.sf ? T('ground bursts') : T('airbursts'), r5: fmtKm(r5(s.y, s.sf)), rb: fmtKm(rBurn(s.y)), d: ST.fmtN(s.d) });
    const fl = s.sf ? ' ' + T('Fallout drifted ~{l} km downwind; its radiation fell tenfold for every sevenfold time within weeks, and {x}% of the caesium-137 is still in the ground (half-life 30 years).', { l: s.L, x: Math.round(100 * contamination(s)) }) : '';
    return K.esc(ln + fl);
  }
  function legend() {
    return `<div>${T('Nuclear war')}</div><div class="cat"><span class="sw" style="background:#1c1616"></span>${T('destroyed (5 psi)')}</div><div class="cat"><span class="sw" style="background:#5c3a28"></span>${T('burned (third-degree burns)')}</div><div class="cat"><span class="sw" style="background:#c4b65c"></span>${T('fallout, caesium-137 remaining')}</div><div class="cat"><span class="sw" style="border:1px solid #fff;background:none"></span>${T('struck city: marker, not to scale')}</div><div class="small">${T('To scale: one pixel ≈ 28 km; a 1 Mt airburst destroys a disc ~14 km across.')}</div>`;
  }

  // ---------------- recognition ----------------
  const RG = ST.recog;
  if (RG) {
    RG.destiny({ id: 'nuclearsurvivor', iconId: 'destiny-nuclear-survivor', n: 'survivor of a nuclear war', ic: '☢', desc: 'struck by nuclear weapons, it lost a tenth of its people or more, and it still stands half a century later',
      score: P => !(P.nkLoss >= 0.1) || P.nkT == null ? 0 : Math.min(P.nkLoss / 0.1, (P.nkT - S.t) / 50) });
    RG.record({ id: 'arsenal', n: 'Largest nuclear arsenal', value: P => P.nukes || 0, fmt: v => T('{n} warheads', { n: Math.round(v).toLocaleString() }), min: 1000, text: 'World record: {p} holds the largest nuclear arsenal in history ({v}).' });
  }

  ST.ext.register('nuclear', {
    order: 62,
    polFields: { nukes: 0, nukeT: 0, nkLoss: 0, nkT: null },
    reset() { state = fresh(); S.nukeCool = 0; },
    serialize: () => state,
    deserialize(o) { state = Object.assign(fresh(), o || {}); S.nukeCool = state.cool || 0; },
    slow, polSlow, warTick, plans, act,
    arsenal: P => (P && P.nukes) || 0, arsenalParts, strikes: () => state.strikes, exchanges: () => state.exchanges, cooling: () => state.cool,
    pressure, strike, detonate, windDir, contamination, STRIKE, r5, rBurn, plumeLen, deliveryOf: delivOf, DELIV,
    check() {
      const bad = [];
      if (!Number.isFinite(state.soot) || state.soot < 0) bad.push('soot ' + state.soot);
      for (const P of ST.alive()) if (!Number.isFinite(P.nukes) || P.nukes < 0) bad.push('nukes ' + P.id + ' ' + P.nukes);
      return bad;
    },
    debugSummary() { const n = ST.alive().reduce((a, P) => a + (P.nukes || 0), 0); return `${Math.round(n)} warheads, ${state.exchanges.length} exchanges, ${ST.fmtN(state.deaths)} killed, cooling ${state.cool.toFixed(2)} °C`; },
    ui: {
      sections: [{ tab: 'ovr', html: overview }, { tab: 'wld', html: worldSection }],
      layers: [{ id: 'nuclear', label: 'Nuclear war', paint, pixels, legend }],
      tip,
      acts: { 'nuclear.strike': ['Nuclear strike', 'Fire nuclear weapons at the enemy. The taboo is the price; the answer may be in kind.'] },
    },
  });
})();
