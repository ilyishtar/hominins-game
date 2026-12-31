// =====================================================================
// Space: the late modern and near-future frontier (docs/states-ext-api.md §26).
//  (a) Missions per state on five branches (Earth orbit, the Moon, Mars, the inner planets, the outer planets), from sounding
//      rockets to a Mars outpost and a probe at Pluto. The player can start a project with statecraft or reserves. Each programme pays
//      for construction from its treasury and has a duration, and odds from industry, science
//      (recorded knowledge), wealth per head and the programme's own record. Failures are common early on, as they were (about
//      half the first orbital launches, most early lunar probes and about half of all Mars missions failed); crewed flights can
//      lose their crews. Planetary missions leave only in launch windows one synodic period apart, anchored on real launches;
//      the outer planets need gravity assists, and a grand-tour alignment (every ~175 years; 1977 for Voyager 2) shortens them.
//  (b) Rockets are weapons too: the launcher milestones are the military twins of ballistic missiles (the V-2 was both; the R-7
//      Semyorka was the first ICBM and launched Sputnik in 1957; Atlas and Titan ICBMs launched the Mercury and Gemini crews).
//      delivery(P) gives the nuclear module bombers, missiles or ICBMs; a state with an arsenal builds its launchers faster.
//  (c) Off Earth: crews in orbit (station crews of 3, then 7 as on the ISS), and lunar and Martian settlements that grow while
//      funded and can fail. Sealed habitats bring the Antarctic ice within reach too: research stations once a state flies to
//      orbit (cf. the IGY stations of 1957), settlements once it can build on the Moon or Mars; the claims are held back where
//      states keep strong international institutions (cf. the Antarctic Treaty, 1959).
//  (d) Prestige (legitimacy, cohesion), a space race era between rival ideologies, destinies and records, and practical returns
//      from satellites (weather warnings soften famine shocks; communications add to trade).
//  (e) UI: a 🪐 Reach button in the State panel (separate from ⛵ voyage reach); hotkey O once the player's state is late modern or already runs a space programme. It opens
//      the space window: the mission tree, the Earth–Moon system and the planets to scale, launch windows,
//      people off Earth, the flight log. Figures and history live in the tooltips.
// Real figures (NASA/JPL fact sheets; Standish 1992 mean elements): Kármán line 100 km; low orbit ~7.8 km/s; geostationary
// 35,786 km up (orbital radius 42,164 km); Earth radius 6,371 km; Moon 384,400 km, radius 1,737 km; semi-major axes (AU) Mercury
// 0.387, Venus 0.723, Mars 1.524, Jupiter 5.203, Saturn 9.537, Uranus 19.19, Neptune 30.07, Pluto 39.48; synodic periods (days)
// Mercury 115.88, Venus 583.92, Mars 779.94, Jupiter 398.88, Saturn 378.09, Uranus 369.66, Neptune 367.49, Pluto 366.73.
// API: States.ext.get('space'): MISSIONS, done(P), project(P), odds(P, m), blocker(P, m), nextWindow(key, year), nextMarsWindow(year),
//   grandTour(year), delivery(P) → 'bomber' | 'irbm' | 'icbm', offWorld(P), offTotal(), antarctic(P), buttonReady(P), worldFull(),
//   log(), plans/act ('fund', 'antarctic'), skill(P). States.khab: per-cell habitat capacity on the ice (people per km², read by
//   sim.js computeK).
// =====================================================================
'use strict';

(() => {
  if (typeof States === 'undefined' || !States.ext) return;
  const ST = States, S = Sim, W = World, E = ST.E, F = ST.fields;
  const T = window.T || ((s, v) => v ? s.replace(/\{(\w+)\}/g, (m, k) => v[k] != null ? v[k] : m) : s);
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
  const il = (P, k) => ST.il(P, k);
  const by = id => ST.by(id), live = P => !!P && P.died === null;
  const rnd = () => Math.random();
  const year = () => 2026 - S.t; // Sim.t counts back from 2026
  const KNOW = (S.KNOW_IND || 200);
  const khab = new Float32Array(W.N); ST.khab = khab; // people per km² the state's sealed habitats keep alive on the ice

  // ---------------- the missions ----------------
  // br: branch; km: reach (for the record); yrs: years to build; tp: tradition-point base (player); f: share of a year's revenue
  // spent each year; p: base odds; loss: crew loss odds per attempt; need: earlier missions; min: { ind, sci, w }; win: launch
  // window (synodic) key; transit: years in flight; outer: needs gravity assists (grand tour); twin: military twin; d: history
  const MISSIONS = [
    { id: 'sounding', br: 'orbit', ic: '🚀', n: 'Sounding rockets', km: 100, yrs: 10, tp: 18, f: 0.015, p: 0.75, need: [], min: { ind: 0.3, sci: 0.35, w: 1.5 }, twin: 'irbm',
      d: 'Liquid-fuelled rockets past the Kármán line (100 km), where space begins: the V-2 reached 176 km in June 1944.' },
    { id: 'satellite', br: 'orbit', ic: '📡', n: 'First artificial satellite', km: 940, yrs: 10, tp: 32, f: 0.025, p: 0.55, need: ['sounding'], min: { ind: 0.45, sci: 0.55, w: 3 }, twin: 'icbm',
      d: 'About 7.8 km/s to stay up: Sputnik 1 (4 October 1957) circled the Earth every 96 minutes, 215–939 km high. About half the first orbital launches failed.' },
    { id: 'crewed', br: 'orbit', ic: '👨‍🚀', n: 'Crewed orbital flight', km: 327, yrs: 10, tp: 42, f: 0.035, p: 0.8, loss: 0.04, crew: true, need: ['satellite'], min: { ind: 0.5, sci: 0.6, w: 4 }, twin: 'icbm',
      d: 'Vostok 1, 12 April 1961: Yuri Gagarin, one orbit in 108 minutes. Atlas and Titan missiles launched the American crews.' },
    { id: 'apps', br: 'orbit', ic: '📶', n: 'Satellite applications', km: 35786, yrs: 10, tp: 28, f: 0.02, p: 0.85, need: ['satellite'], min: { ind: 0.5, sci: 0.6, w: 4 },
      d: 'Weather satellites (TIROS-1, 1960), communications from geostationary orbit 35,786 km up (Syncom 3, 1964), navigation (Transit, then GPS). Storms and failed harvests are seen coming; trade is faster.' },
    { id: 'station', br: 'orbit', ic: '🧑‍🚀', n: 'Space station', km: 400, yrs: 10, tp: 55, f: 0.04, p: 0.85, loss: 0.03, crew: true, need: ['crewed'], min: { ind: 0.55, sci: 0.7, w: 5 },
      d: 'People living in orbit for months: Salyut 1 (1971), Mir (1986–2001), the International Space Station, ~400 km up and crewed without a break since November 2000.' },
    { id: 'probes', br: 'moon', ic: '🌘', n: 'Lunar probes', km: 384400, yrs: 8, tp: 32, f: 0.025, p: 0.5, need: ['satellite'], min: { ind: 0.5, sci: 0.65, w: 4 },
      d: 'Luna 2 struck the Moon in 1959; Luna 9 landed softly in 1966. Early lunar probes failed more often than not.' },
    { id: 'moon', br: 'moon', ic: '🌕', n: 'Crewed lunar landing', km: 384400, yrs: 10, tp: 75, f: 0.06, p: 0.75, loss: 0.05, crew: true, need: ['crewed', 'probes'], min: { ind: 0.6, sci: 0.75, w: 6 },
      d: 'Apollo 11 reached lunar orbit ~76 hours after launch and landed on 20 July 1969; twelve people walked on the Moon in 1969–72.' },
    { id: 'moonbase', br: 'moon', ic: '🌗', n: 'Lunar base', km: 384400, yrs: 20, tp: 105, f: 0.07, p: 0.8, loss: 0.04, crew: true, need: ['moon', 'station'], min: { ind: 0.7, sci: 1, w: 9 },
      d: 'Near future: a permanent base near the lunar south pole, where craters in permanent shadow hold water ice.' },
    { id: 'marsprobe', br: 'mars', ic: '🤖', n: 'Mars landers', km: 5.46e7, yrs: 10, tp: 48, f: 0.03, p: 0.45, need: ['probes'], min: { ind: 0.55, sci: 0.75, w: 5 }, win: 'mars', transit: 0.85,
      d: 'Viking 1 landed on 20 July 1976 after about ten months in flight. Roughly half of all missions to Mars have failed.' },
    { id: 'marscrew', br: 'mars', ic: '👣', n: 'Crewed Mars landing', km: 5.46e7, yrs: 20, tp: 130, f: 0.09, p: 0.65, loss: 0.08, crew: true, need: ['moon', 'station', 'marsprobe'], min: { ind: 0.7, sci: 1, w: 9 }, win: 'mars', transit: 2.5,
      d: 'Near future: about 259 days each way on a Hohmann transfer; a conjunction-class mission waits ~500 days on the surface (~2.5 years in all), an opposition-class one stays ~30 days at a far higher energy cost.' },
    { id: 'marsbase', br: 'mars', ic: '🛖', n: 'Mars outpost', km: 5.46e7, yrs: 30, tp: 170, f: 0.11, p: 0.7, loss: 0.06, crew: true, need: ['marscrew', 'moonbase'], min: { ind: 0.8, sci: 1.25, w: 12 }, win: 'mars', transit: 0.71,
      d: 'Near future: a lasting outpost resupplied every launch window, its people 3–22 light-minutes from home.' },
    { id: 'venus1', br: 'inner', ic: '♀', n: 'Venus flyby', km: 3.8e7, yrs: 6, tp: 30, f: 0.02, p: 0.5, need: ['satellite'], min: { ind: 0.5, sci: 0.6, w: 4 }, win: 'venus', transit: 0.3,
      d: 'Mariner 2 passed Venus on 14 December 1962, 3.5 months after launch: the first planetary flyby, and a surface far hotter than expected.' },
    { id: 'venus2', br: 'inner', ic: '♀', n: 'Venus lander', km: 3.8e7, yrs: 8, tp: 45, f: 0.03, p: 0.45, need: ['venus1', 'probes'], min: { ind: 0.55, sci: 0.75, w: 5 }, win: 'venus', transit: 0.33,
      d: 'Venera 7 (15 December 1970) sent the first signals from another planet\'s surface: about 465 °C and 90 times Earth\'s air pressure.' },
    { id: 'mercury1', br: 'inner', ic: '☿', n: 'Mercury flyby', km: 7.7e7, yrs: 8, tp: 40, f: 0.025, p: 0.6, need: ['venus1'], min: { ind: 0.55, sci: 0.7, w: 5 }, win: 'mercury', transit: 0.42,
      d: 'Mariner 10 swung past Venus, the first gravity assist, to reach Mercury on 29 March 1974.' },
    { id: 'mercury2', br: 'inner', ic: '☿', n: 'Mercury orbiter', km: 7.7e7, yrs: 10, tp: 60, f: 0.035, p: 0.65, need: ['mercury1'], min: { ind: 0.65, sci: 0.9, w: 7 }, win: 'mercury', transit: 6.6,
      d: 'Falling towards the Sun is costly: MESSENGER needed six planetary flybys and 6.6 years to enter Mercury orbit (18 March 2011).' },
    { id: 'jupiter1', br: 'outer', ic: '♃', n: 'Jupiter flyby', km: 5.88e8, yrs: 8, tp: 45, f: 0.03, p: 0.6, need: ['probes', 'venus1'], min: { ind: 0.55, sci: 0.75, w: 5 }, win: 'jupiter', transit: 1.75, outer: true,
      d: 'Pioneer 10 crossed the asteroid belt and passed Jupiter on 3 December 1973, 21 months out, powered by radioisotope generators where sunlight is too weak.' },
    { id: 'jupiter2', br: 'outer', ic: '♃', n: 'Jupiter orbiter', km: 5.88e8, yrs: 12, tp: 70, f: 0.04, p: 0.65, need: ['jupiter1'], min: { ind: 0.65, sci: 0.9, w: 7 }, win: 'jupiter', transit: 6.1, outer: true,
      d: 'Galileo reached Jupiter orbit on 7 December 1995 after flybys of Venus and twice of Earth, and dropped a probe into the planet\'s atmosphere.' },
    { id: 'saturn1', br: 'outer', ic: '♄', n: 'Saturn flyby', km: 1.2e9, yrs: 10, tp: 55, f: 0.035, p: 0.6, need: ['jupiter1'], min: { ind: 0.6, sci: 0.85, w: 6 }, win: 'saturn', transit: 6.5, outer: true,
      d: 'Pioneer 11 used Jupiter\'s gravity to reach Saturn on 1 September 1979.' },
    { id: 'saturn2', br: 'outer', ic: '♄', n: 'Saturn orbiter and Titan probe', km: 1.2e9, yrs: 15, tp: 90, f: 0.05, p: 0.65, need: ['saturn1', 'jupiter2'], min: { ind: 0.7, sci: 1, w: 8 }, win: 'saturn', transit: 6.7, outer: true,
      d: 'Cassini entered Saturn orbit on 1 July 2004; its Huygens probe landed on Titan on 14 January 2005.' },
    { id: 'uranus', br: 'outer', ic: '⛢', n: 'Uranus flyby', km: 2.59e9, yrs: 12, tp: 65, f: 0.035, p: 0.6, need: ['saturn1'], min: { ind: 0.65, sci: 0.9, w: 7 }, win: 'uranus', transit: 8.4, outer: true,
      d: 'Voyager 2, the only craft to visit Uranus (24 January 1986), got there in 8.4 years by way of Jupiter and Saturn.' },
    { id: 'neptune', br: 'outer', ic: '♆', n: 'Neptune flyby', km: 4.3e9, yrs: 12, tp: 70, f: 0.035, p: 0.6, need: ['uranus'], min: { ind: 0.65, sci: 0.95, w: 7 }, win: 'neptune', transit: 12, outer: true,
      d: 'Voyager 2 reached Neptune on 25 August 1989, twelve years out; its radio signals took four hours to arrive.' },
    { id: 'pluto', br: 'outer', ic: '♇', n: 'Pluto flyby', km: 4.77e9, yrs: 12, tp: 75, f: 0.035, p: 0.65, need: ['jupiter1', 'saturn1'], min: { ind: 0.7, sci: 1, w: 8 }, win: 'pluto', transit: 9.5, outer: true,
      d: 'New Horizons, launched faster than any craft before (16.3 km/s), used Jupiter\'s gravity to reach Pluto on 14 July 2015, 9.5 years out.' },
  ];
  const MI = Object.fromEntries(MISSIONS.map(m => [m.id, m]));
  const BRANCHES = [['orbit', 'Earth orbit'], ['moon', 'The Moon'], ['mars', 'Mars'], ['inner', 'Mercury and Venus'], ['outer', 'The outer planets']];

  // ---------------- the planets ----------------
  // [synodic period (days), a real launch in a window (decimal year)]
  const WIN = { mercury: [115.88, 2004 + 215 / 365], venus: [583.92, 1962 + 238 / 365], mars: [779.94, 2020 + 211 / 365], jupiter: [398.88, 2011 + 216 / 365],
    saturn: [378.09, 1997 + 287 / 365], uranus: [369.66, 1977 + 231 / 365], neptune: [367.49, 1977 + 231 / 365], pluto: [366.73, 2006 + 18 / 365] };
  function nextWindow(key, y) { const [syn, a] = WIN[key], p = syn / 365.25, k = Math.ceil((y - a) / p - 1e-9); return a + k * p; }
  const nextMarsWindow = y => nextWindow('mars', y);
  // the outer planets in one sweep: Jupiter, Saturn, Uranus and Neptune line up about every 175 years (Flandro 1965), as for the
  // Voyagers in 1977: an outer mission launched within three years of it flies about a third faster
  const GT_PERIOD = 175, GT_ANCHOR = 1977.6;
  function grandTour(y) { const ph = (((y - GT_ANCHOR) % GT_PERIOD) + GT_PERIOD) % GT_PERIOD; return Math.min(ph, GT_PERIOD - ph) <= 3; }
  const nextGrandTour = y => { let g = GT_ANCHOR + Math.ceil((y - 3 - GT_ANCHOR) / GT_PERIOD) * GT_PERIOD; while (g + 3 < y) g += GT_PERIOD; return g; };
  // [semi-major axis (AU), mean longitude at J2000 (°), degrees a day] (Standish 1992): good to a few degrees, enough to draw them
  const PLANETS = { mercury: [0.387, 252.251, 4.0923344], venus: [0.723, 181.980, 1.6021303], earth: [1, 100.464, 0.9856091], mars: [1.524, 355.447, 0.5240207],
    jupiter: [5.203, 34.396, 0.0830853], saturn: [9.537, 49.954, 0.0334442], uranus: [19.19, 313.238, 0.0117283], neptune: [30.07, 304.880, 0.0059810], pluto: [39.48, 238.929, 0.0039757] };
  const lonOf = (k, y) => { const [, L0, n] = PLANETS[k]; return ((L0 + n * (y - 2000) * 365.25) % 360 + 360) % 360; };
  function fmtYM(y) {
    if (!Number.isInteger(y) || (S.monthlySince != null && 2026 - y <= S.monthlySince)) return S.monthDate(y);
    return y > 0 ? String(y) : T('{n} BCE', { n: 1 - y });
  }

  // ---------------- state ----------------
  const fresh = () => ({ log: [], race: 0, firsts: {}, off: { orbit: 0, moon: 0, mars: 0, ice: 0 }, treaty: false });
  let state = fresh();
  const done = P => (P && P.spDone) || {};
  const proj = P => (P && P.spProj) || null;
  function firstRecord(P, y) {
    return { pid: P.id, pn: P.name, y, flag: P.flag ? { ...P.flag, f: P.flag.f.slice() } : null };
  }
  // A historical start can predate the flight log. Preserve the earliest known
  // achievement so that a later programme cannot claim that world first.
  ST.on('loaded', () => {
    const seeded = {};
    // The archived winner survives a dissolved realm and an exact-date tie.
    for (const entry of state.log) {
      if (entry.what !== 'first' || !MI[entry.id] || state.firsts[entry.id] || !Number.isFinite(entry.t)) continue;
      const polity = entry.pid != null && by(entry.pid);
      state.firsts[entry.id] = { pid: entry.pid, pn: entry.pn, y: entry.t, flag: polity?.flag ? firstRecord(polity, entry.t).flag : null };
    }
    for (const P of E.list) for (const [id, t] of Object.entries(done(P))) {
      if (!MI[id] || !Number.isFinite(t)) continue;
      const y = 2026 - t;
      if (!state.firsts[id] && (!seeded[id] || y < seeded[id].y)) seeded[id] = firstRecord(P, y);
    }
    Object.assign(state.firsts, seeded);
    for (const rec of Object.values(state.firsts)) {
      const polity = rec.pid != null && by(rec.pid);
      if (!rec.flag && polity?.flag) rec.flag = firstRecord(polity, rec.y).flag;
    }
  });
  function indOf(P) { const R = S.deme(P.deme); const own = R ? R.techs.level('industry') * clamp((S.techAge ? S.techAge(R, 'industry') : 100) / 100, 0, 1) : 0; return Math.max(P.mInd || 0, 0.6 * own); }
  function sciOf(P) { const R = S.deme(P.deme); return R ? clamp((R.know || 0) / (3 * KNOW), 0, 1.5) : 0; }
  const wOf = P => P.wealthPC || 0;
  function skill(P) { return 0.35 * Math.min(1, indOf(P)) + 0.35 * Math.min(1, sciOf(P)) + 0.3 * wOf(P) / (wOf(P) + 6); }
  // rockets and missiles: the launcher missions are the military twins of ballistic missiles
  function delivery(P) { const D = done(P); return D.satellite != null ? 'icbm' : D.sounding != null ? 'irbm' : 'bomber'; }
  const armed = P => (P.nukes || 0) > 0;
  const launcher = m => m.id === 'sounding' || m.id === 'satellite' || m.id === 'crewed';
  // A national launcher needs an industrial supply chain and trained personnel.
  // Output is measured in simulation units. These are balance parameters, not GDP estimates.
  function programmeBase(P) {
    const industry = clamp(indOf(P), 0, 1.5);
    const education = clamp(0.65 * il(P, 'schooling') + 0.35 * sciOf(P), 0, 1.25);
    return Math.max(0, P.produce ?? P.output ?? 0) * industry * education; // produce, not gross product: industry enters here
  }
  function scaleNeeded(m) {
    if (m.id === 'sounding') return 120000;
    if (m.id === 'satellite' || m.id === 'apps') return 2200000;
    return m.crew ? 6500000 : 3500000;
  }
  function yrsOf(P, m) {
    const years = m.yrs * (armed(P) && launcher(m) ? 0.7 : 1);
    if (m.id === 'sounding') return years;
    return years * clamp(Math.pow(8 * scaleNeeded(m) / Math.max(1, programmeBase(P)), 0.23), 0.68, 1.8);
  }
  function odds(P, m, launchYear = year()) {
    const xp = Math.min(8, P.spXp || 0);
    const p = clamp(m.p + 0.35 * (skill(P) - 0.6) + 0.05 * il(P, 'computing') + 0.04 * xp + (armed(P) && launcher(m) ? 0.08 : 0) + (m.outer && grandTour(launchYear) ? 0.05 : 0), 0.15, 0.97);
    const loss = m.crew && m.loss ? Math.min(1 - p, clamp(m.loss * (1 - 0.06 * xp) * (1.3 - 0.6 * skill(P)), 0.005, 0.2)) : 0;
    return { p, loss };
  }
  // why a mission cannot begin (null when it can)
  function blocker(P, m) {
    if (!live(P) || P.kind === 'nomad') return T('a settled state');
    if (done(P)[m.id] != null) return T('achieved');
    const miss = m.need.filter(k => done(P)[k] == null); if (miss.length) return T('first: {x}', { x: miss.map(k => T(MI[k].n)).join(', ') });
    if (indOf(P) < m.min.ind) return T('industry {a} of {b}', { a: Math.round(100 * indOf(P)) + '%', b: Math.round(100 * m.min.ind) + '%' });
    if (sciOf(P) < m.min.sci) return T('recorded knowledge {a} of {b}', { a: Math.round(100 * sciOf(P)) + '%', b: Math.round(100 * m.min.sci) + '%' });
    if (wOf(P) < m.min.w) return T('wealth per head {a} of {b}', { a: wOf(P).toFixed(1), b: m.min.w });
    const base = programmeBase(P), required = scaleNeeded(m);
    if (base < required) return T('Industrial and educational base at {n}% of the requirement', { n: Math.floor(100 * base / required) });
    if (proj(P)) return T('the programme is busy with {x}', { x: T(MI[proj(P).id].n) });
    if (P.spPause != null && S.t > P.spPause + 1e-9) return /* tolerance: month dates round-trip through 2026 − t */ T('grounded after a lost crew (until {y})', { y: fmtYM(2026 - P.spPause) });
    return null;
  }
  const late = P => live(P) && P.kind !== 'nomad' && indOf(P) >= 0.3 && sciOf(P) >= 0.35;
  // every macro-region with habitable land has people (Antarctica aside)
  function worldFullNow() {
    const pop = new Float64Array(W.REGIONS.length), hab = new Uint8Array(W.REGIONS.length);
    for (const c of W.landIdx) if (W.kBase[c] > 0) hab[W.region[c]] = 1;
    for (const d of S.alive()) { if (!d.dens) continue; for (let q = W.rowStart[d.r0]; q < W.rowStart[Math.min(W.GH, d.r1 + 1)]; q++) { const c = W.landIdx[q], v = d.dens[c]; if (v > 0) pop[W.region[c]] += v; } }
    for (let r = 0; r < hab.length; r++) if (r !== 17 && hab[r] && pop[r] < 2e4) return false;
    return true;
  }
  const buttonReady = P => live(P) && (late(P) || !!proj(P) || Object.keys(done(P)).length > 0);

  function logIt(P, m, what, t = year()) {
    const entry = { t, pid: P.id, pn: P.name, id: m.id, what };
    const next = state.log.findIndex(e => e.t > t);
    state.log.splice(next < 0 ? state.log.length : next, 0, entry);
    if (state.log.length > 200) state.log.shift();
  }
  const QUEUE_LIMIT = 4;
  const queueOf = P => P.spQueue || (P.spQueue = []);
  const traditionCost = (P, m) => Math.max(3, Math.round(ST.price(P, m.tp)));
  function queueChoices(P) {
    const queue = queueOf(P);
    const planned = new Set(queue.map(entry => entry.id));
    if (proj(P)) planned.add(proj(P).id);
    return MISSIONS.filter(m => done(P)[m.id] == null && !planned.has(m.id) &&
      m.need.every(id => done(P)[id] != null || planned.has(id)));
  }
  function addQueued(P, id, source) {
    if (!live(P) || P.id !== E.playerId || !['reserves', 'tp'].includes(source)) return false;
    const queue = queueOf(P);
    if (queue.length >= QUEUE_LIMIT || !queueChoices(P).some(m => m.id === id)) return false;
    queue.push({ id, source });
    E.ver++;
    return true;
  }
  function editQueued(P, id, action) {
    if (!live(P) || P.id !== E.playerId) return false;
    const queue = queueOf(P), index = queue.findIndex(item => item.id === id);
    if (index < 0) return false;
    if (action === 'remove') queue.splice(index, 1);
    else {
      const next = action === 'up' ? index - 1 : action === 'down' ? index + 1 : -1;
      if (next < 0 || next >= queue.length) return false;
      [queue[index], queue[next]] = [queue[next], queue[index]];
    }
    E.ver++;
    return true;
  }
  function queueBlocker(P, entry) {
    const m = MI[entry.id], reason = blocker(P, m);
    if (reason) return reason;
    if (entry.source === 'tp' && ST.statecraftOf() < traditionCost(P, m)) return T('Needs {n} statecraft', { n: traditionCost(P, m) });
    if (entry.source === 'reserves' && !(P.treasury >= setupCost(m))) return T('Needs reserves worth {n}% of annual revenue', { n: +(setupCost(m) * 100).toFixed(1) });
    return null;
  }
  function startNext(P, when) {
    if (!live(P) || P.id !== E.playerId || proj(P)) return;
    const entry = P.spQueue?.[0];
    if (!entry || queueBlocker(P, entry)) return;
    const m = MI[entry.id];
    if (entry.source === 'tp') {
      if (!ST.spendStatecraft(traditionCost(P, m))) return;
    } else P.treasury -= setupCost(m);
    start(P, m, P.spPause == null ? when : Math.max(when, 2026 - P.spPause));
  }
  function start(P, m, when = year()) {
    // Manual funding or a later AI programme can also fulfil a queued order.
    const at = P.spQueue?.findIndex(entry => entry.id === m.id) ?? -1;
    if (at >= 0) P.spQueue.splice(at, 1);
    if (m.id === 'station' || m.id === 'probes' || m.id === 'moon') P.spBranchWait = 0;
    const stamp = when === year() ? S.t : 2026 - when;
    P.spProj = { id: m.id, prog: 0, build: yrsOf(P, m), t0: stamp, launch: null, tieDraw: rnd() };
    logIt(P, m, 'begun', when);
    ST.chron(P, T('{p} begins work on {m} {ic}.', { p: ST.the(P), m: T(m.n), ic: m.ic }), { detail: { t: stamp, icon: m.ic, iconId: 'space-' + m.id }, quiet: P.id !== E.playerId });
  }
  function resolve(P, m) {
    const flight = P.spProj, when = flight.arrival, stamp = 2026 - when, detail = { t: stamp, icon: m.ic, iconId: 'space-' + m.id };
    const mine = P.id === E.playerId;
    if (flight.result === 'lost' && !m.crew) flight.result = 'failed';
    if (flight.result === 'lost') {
      P.spLost = (P.spLost || 0) + 1; P.spLossT = stamp; P.spPause = stamp - 10; P.spProj = null; P.legit = Math.max(0.01, P.legit - 0.03);
      logIt(P, m, 'lost', when);
      ST.chron(P, T('Disaster: a crew of {p} is lost on {m} {ic}. The programme is grounded while the cause is found.', { p: ST.the(P), m: T(m.n), ic: m.ic }), { detail: { t: stamp, icon: '🖤', iconId: 'event-crew-lost' }, key: mine, type: 'disaster' });
      return;
    }
    if (flight.result === 'failed') {
      P.spFail = (P.spFail || 0) + 1; P.spXp = (P.spXp || 0) + 0.3;
      P.spProj = { id: m.id, prog: flight.build * 0.65, build: flight.build, t0: stamp, launch: null, tieDraw: rnd() }; // the hardware exists, a third of the work remains
      logIt(P, m, 'failed', when);
      ST.chron(P, T('{m} of {p} fails {ic}; its engineers try again.', { m: T(m.n), p: ST.the(P), ic: m.ic }), { detail, quiet: !mine });
      return;
    }
    (P.spDone || (P.spDone = {}))[m.id] = stamp; P.spXp = (P.spXp || 0) + 1; P.spProj = null;
    const first = !state.firsts[m.id]; if (first) state.firsts[m.id] = firstRecord(P, when);
    P.spGlory = (P.spGlory || 0) + (first ? 0.6 : 0.25);
    const off = P.spOff || (P.spOff = { orbit: 0, moon: 0, mars: 0 });
    if (m.id === 'moonbase') off.moon = Math.max(off.moon, 8);
    if (m.id === 'marsbase') off.mars = Math.max(off.mars, 12);
    logIt(P, m, first ? 'first' : 'done', when);
    ST.chron(P, T(first ? 'A first in the world: {p} achieves {m} {ic}.' : '{p} achieves {m} {ic}.', { p: ST.the(P), m: T(m.n), ic: m.ic }), { detail, key: mine || first, big: first });
  }
  function advanceProject(P, from, now) {
    const pr = proj(P), m = MI[pr.id];
    if (!m) { P.spProj = null; return false; }
    // Projects stored before construction times were recorded retain their original duration.
    pr.build ??= m.yrs * (armed(P) && launcher(m) ? 0.7 : 1);
    if (pr.launch == null) {
      const begin = Math.max(from, 2026 - pr.t0, pr.updated ?? -Infinity);
      const remaining = Math.max(0, pr.build - pr.prog);
      const funded = Math.min(remaining, Math.max(0, now - begin), Math.max(0, P.treasury || 0) / m.f);
      P.treasury = Math.max(0, (P.treasury || 0) - funded * m.f);
      pr.prog += funded;
      pr.updated = now;
      if (remaining - funded > 1e-8) return false;
      pr.prog = pr.build;
      const ready = begin + funded;
      pr.launch = m.win ? nextWindow(m.win, ready) : ready;
    }
    if (pr.arrival == null) {
      pr.gt = !!(m.outer && grandTour(pr.launch));
      pr.arrival = pr.launch + (m.transit || 0) * (pr.gt ? 0.65 : 1);
    }
    if (pr.launch > now) return false;
    if (!pr.result) {
      const o = odds(P, m, pr.launch), roll = rnd();
      pr.odds = o; // keep the odds and the outcome of this launch through a save
      pr.result = roll < o.p ? 'done' : roll < o.p + o.loss ? 'lost' : 'failed';
    }
    return pr.arrival <= now;
  }
  function tick(dtY) {
    const now = year(), arrivals = [], idle = [];
    for (const P of ST.alive()) {
      if (P.spGlory > 0.001) P.spGlory *= Math.exp(-dtY / 60); else P.spGlory = 0;
      if (!proj(P)) {
        if (P.id === E.playerId) startNext(P, now);
        else idle.push(P);
        continue;
      }
      if (advanceProject(P, now - dtY, now)) arrivals.push(P);
    }
    while (arrivals.length) {
      arrivals.sort((a, b) => {
        const x = a.spProj, y = b.spProj;
        return x.arrival - y.arrival || x.launch - y.launch || y.t0 - x.t0 ||
          (x.tieDraw ?? 0.5) - (y.tieDraw ?? 0.5) || a.id - b.id;
      });
      const P = arrivals.shift(), flight = P.spProj;
      resolve(P, MI[flight.id]);
      startNext(P, flight.arrival);
      if (proj(P) && advanceProject(P, flight.arrival, now)) arrivals.push(P);
    }
    for (const P of idle) aiChoose(P, dtY);
  }
  // AI states: rival programmes spur each other; wealth and science make it affordable; an arsenal wants its launchers
  function aiChoose(P, dtY) {
    if (!late(P) || P.kind === 'nomad' || (P.treasury || 0) < 0.3) return;
    const completed = done(P);
    let paths = [];
    if (completed.crewed != null && (completed.station == null || completed.moon == null)) {
      // A lunar probe is the first leg of the landing programme. Follow it through
      // when the landing is feasible, including after loading an existing game.
      const lunar = completed.probes == null ? MI.probes : MI.moon;
      paths = [lunar, MI.station].filter(mission => !blocker(P, mission));
      if (completed.probes != null && paths[0] === MI.moon) paths = [MI.moon];
    }
    const m = paths[0] || MISSIONS.find(x => !blocker(P, x)); if (!m) return;
    const rivals = ST.alive().filter(Q => Q !== P && Q.spDone && Object.keys(Q.spDone).length > Object.keys(done(P)).length).length;
    const capacity = programmeBase(P);
    // The same share of national revenue buys very different programmes. An early
    // orbital programme absorbs resources that a smaller economy can use elsewhere.
    // An established sounding programme has staff and facilities for the
    // move to orbit. Keep a path for educated mid-sized economies to invest.
    const orbital = m.id === 'satellite';
    const investment = capacity / (capacity + (orbital ? 8 * scaleNeeded(m) : 26000000));
    const commitment = investment * (0.15 + 0.85 * investment);
    // A rival satellite makes an eligible country's first crewed programme more urgent.
    const crewRace = m.id === 'crewed' && ST.alive().some(Q => Q !== P && done(Q).satellite != null);
    const branchRace = paths.length > 0 && ST.alive().some(Q => {
      if (Q === P) return false;
      const id = proj(Q)?.id, other = done(Q);
      return id === 'station' || id === 'probes' || id === 'moon' ||
        other.station != null || other.probes != null || other.moon != null;
    });
    const baseRate = orbital ? 0.085 : (crewRace || branchRace) ? 0.128 : 0.032;
    let rate = baseRate * commitment * (1 + 1.5 * Math.min(2, rivals) + 1.5 * state.race)
      * (wOf(P) / (wOf(P) + 6)) * (0.5 + skill(P)) * (armed(P) && launcher(m) ? 2 : 1);
    if (paths.length && !branchRace && completed.station == null && completed.probes == null && completed.moon == null) {
      // Count only funded, eligible decision time before a country's first branch.
      // After two years, raise the annual start-rate floor by 0.04 per idle year.
      const waited = P.spBranchWait || 0;
      const floor = clamp(0.04 * (waited + dtY / 2 - 2), 0, 0.4);
      rate = Math.max(rate, floor);
      P.spBranchWait = Math.min(12, waited + dtY);
    }
    if (rnd() < 1 - Math.exp(-rate * dtY)) {
      // Draw only when funding starts, so the country commits once.
      start(P, paths.length === 2 && rnd() < 0.5 ? paths[1] : m);
    }
  }

  // ---------------- off Earth ----------------
  // station crews of 3 (Salyut) rising to 7 (the ISS) over 30 years; lunar and Martian settlements grow while funded (Mars by
  // arrivals each window) and wither or fail without money or luck
  function offWorld(P) { const o = P && P.spOff; return o ? Math.round((o.orbit || 0) + (o.moon || 0) + (o.mars || 0)) : 0; }
  function offTick(P, dtY) {
    const D = done(P); if (D.station == null && D.moonbase == null && D.marsbase == null) { if (P.spOff) P.spOff.orbit = 0; return; }
    const o = P.spOff || (P.spOff = { orbit: 0, moon: 0, mars: 0 }), k = skill(P);
    o.orbit = D.station != null ? Math.round(3 + 4 * clamp((D.station - S.t) / 30, 0, 1)) : 0;
    for (const [key, cap, up, g0, fail] of [['moon', 3000, 0.01, 3, 0.002], ['mars', 10000, 0.015, 5, 0.003]]) {
      if (!(o[key] > 0)) continue;
      const cost = (up + o[key] / 50000) * dtY, rich = (P.treasury || 0) > cost;
      if (rich) { P.treasury -= cost; const lim = cap * (0.5 + k); o[key] = Math.min(lim, o[key] + dtY * (0.05 * o[key] + g0) * (0.5 + k)); }
      else o[key] *= Math.exp(-dtY / 20);
      if (rnd() < 1 - Math.exp(-dtY * fail * (1.5 - k) * (rich ? 1 : 4)) || o[key] < 1) {
        const n = Math.round(o[key]); o[key] = 0; P.spOffLost = (P.spOffLost || 0) + 1;
        if (n > 0) ST.chron(P, T('The {w} settlement of {p} is lost with its {n} people.', { w: T(key === 'moon' ? 'lunar' : 'Martian'), p: ST.the(P), n }), { icon: '🖤', key: P.id === E.playerId, type: 'disaster' });
      }
      o[key] = Math.round(o[key] * 10) / 10;
    }
    if (Math.max(o.moon, o.mars) >= 100) { if (P.spSettleT == null) P.spSettleT = S.t; } else P.spSettleT = null;
  }

  // ---------------- the Antarctic ice ----------------
  const ANT = c => W.region[c] === 17 && W.land[c];
  const stationReady = P => done(P).satellite != null; // a state that flies to orbit can winter on the ice (cf. the IGY stations, 1957)
  const colonyReady = P => done(P).moonbase != null || done(P).marsbase != null; // sealed habitats for the Moon or Mars work on the ice too
  const antOf = P => (P && P.spAnt) || null;
  function treatyNow() { return ST.alive().filter(P => il(P, 'intlorder') >= 0.5).length >= 3; } // cf. the Antarctic Treaty (1959): claims frozen
  function antCells(P, n) { // unclaimed Antarctic cells nearest the realm's capital (and next to its own where it already holds some)
    const A = antOf(P), have = A ? A.cells.filter(c => F.own[c] === P.id) : [], out = [];
    const cand = Array.from(W.landIdx).filter(c => ANT(c) && !F.own[c]);
    const near = c => have.length ? Math.min(...have.map(h => ST.d2deg(c, h))) : ST.d2deg(c, P.cap);
    cand.sort((a, b) => near(a) - near(b));
    for (const c of cand) { if (out.length >= n) break; if (have.length && near(c) > 4) break; out.push(c); }
    return out;
  }
  // Imported pre-game flights count towards experience and prevent later duplicate firsts.
  function recordSounding(P, y) {
    if (done(P).sounding != null) return;
    (P.spDone ||= {}).sounding = 2026 - y;
    P.spXp = (P.spXp || 0) + 1;
    // The world first goes to the earliest imported flight: in the 1950 start, the United States' captured V-2 that reached
    // 112 km from White Sands on 10 May 1946 (the wartime German flights belong to no state in the game)
    const first = !state.firsts.sounding || y < state.firsts.sounding.y;
    if (first) state.firsts.sounding = firstRecord(P, y);
    logIt(P, MI.sounding, first ? 'first' : 'done', y);
  }
  function settleIce(P, how) {
    const R = S.deme(P.deme); if (!R || !live(P)) return false;
    let A = antOf(P);
    const colony = colonyReady(P);
    if (A && (A.stage === 'colony' || !colony)) return false;
    const cells = antCells(P, A ? 5 : 1); if (!cells.length) return false;
    for (const c of cells) ST.claim(P, c);
    const founders = A ? 1000 : 150;
    const Dold = A && S.deme(A.deme);
    if (Dold && Dold.alive) { for (const c of cells) Dold.dens[c] += founders / cells.length; Dold.total += founders; const rows = cells.map(c => (c / W.GW) | 0); Dold.r0 = Math.min(Dold.r0, Math.min(...rows) - 1); Dold.r1 = Math.max(Dold.r1, Math.max(...rows) + 1); Dold.kDirty = true; }
    for (const c of cells) khab[c] = (colony ? 400 : 120) / W.area[c]; // capacity before the colony's first slow tick
    const D = Dold && Dold.alive ? Dold : S.foundHabitat ? S.foundHabitat(R, cells, founders) : null;
    P.spAnt = { cells: (A ? A.cells : []).concat(cells), stage: colony ? 'colony' : 'station', deme: D ? D.id : null, t: S.t };
    ST.E.ver++;
    const treaty = treatyNow();
    ST.chron(P, T(colony ? '{p} builds sealed habitats on the Antarctic ice: a settlement of {n} people{tr}.' : '{p} opens a research station on the Antarctic ice{tr}.',
      { p: ST.the(P), n: founders.toLocaleString(), tr: treaty ? T(', despite the treaty that froze claims there') : '' }), { detail: { icon: '🧊', iconId: colony ? 'space-ice-settlement' : 'space-ice-station' }, key: P.id === E.playerId || how === 'paid' });
    if (treaty) P.legit = Math.max(0.01, P.legit - 0.02);
    return true;
  }
  function iceTick(P, dtY) {
    const A = antOf(P); if (!A) return;
    A.cells = A.cells.filter(c => F.own[c] === P.id);
    const D = A.deme != null ? S.deme(A.deme) : null;
    if (!A.cells.length || !D || !D.alive) { P.spAnt = null; return; }
    const cost = (A.stage === 'colony' ? 0.01 : 0.003) * dtY, rich = (P.treasury || 0) > cost; if (rich) P.treasury -= cost;
    const per = (A.stage === 'colony' ? 4000 * (0.5 + skill(P)) : 300) * (rich ? 1 : 0.3); // people a cell the habitats keep alive
    for (const c of A.cells) khab[c] = per / W.area[c];
    D.kDirty = true;
  }
  function antarctic(P) { const A = antOf(P); if (!A) return null; const D = A.deme != null ? S.deme(A.deme) : null; return { stage: A.stage, cells: A.cells.length, people: D && D.alive ? Math.round(D.total) : 0 }; }

  function slow(dtY) {
    state.treaty = treatyNow();
    // a space race: rival ideologies both flying in the last 40 years
    const mod = ST.ext.get('modern'), recent = ST.alive().filter(P => P.spDone && Object.values(P.spDone).some(t => t - S.t < 40));
    let race = 0;
    for (let i = 0; i < recent.length; i++) for (let j = i + 1; j < recent.length; j++) {
      const a = mod && mod.ideologyAffinity ? mod.ideologyAffinity(recent[i], recent[j]) : 0;
      if (a < 0) race = Math.max(race, 1 + Math.min(1, -a));
    }
    state.race = race;
    khab.fill(0);
    const off = { orbit: 0, moon: 0, mars: 0, ice: 0 };
    for (const P of ST.alive()) {
      offTick(P, dtY); iceTick(P, dtY);
      if (P.spOff) { off.orbit += P.spOff.orbit || 0; off.moon += P.spOff.moon || 0; off.mars += P.spOff.mars || 0; }
      const a = antarctic(P); if (a) off.ice += a.people;
      // AI states settle the ice when they want land or prestige (rarely while the treaty holds)
      if (P.id !== E.playerId && P.kind !== 'nomad' && stationReady(P)) {
        const A = antOf(P), want = (A ? (A.stage === 'station' && colonyReady(P) ? 0.01 : 0) : 0.004) * ((P.prs || 0) > 0.95 ? 2 : 1) * (P.spGlory > 0.2 ? 1.5 : 1) * (state.treaty ? 0.2 : 1);
        if (want > 0 && rnd() < 1 - Math.exp(-want * dtY)) settleIce(P);
      }
    }
    for (const k in off) off[k] = Math.round(off[k]);
    state.off = off;
  }
  function legit(P, L) {
    if (P.spGlory > 0.01) L.spacePrestige = Math.min(0.06, 0.05 * P.spGlory);
    if (P.spLossT != null && P.spLossT - S.t < 20) L.spaceLoss = -0.03;
  }
  function cohesion(P, C) { if (P.spGlory > 0.01) C.spacePride = Math.min(0.04, 0.03 * P.spGlory); }
  // satellites: weather warnings soften famine shocks; communications and navigation speed trade
  function polSlow(P, dtY) { if (done(P).apps != null && P.shock > 0) P.shock *= Math.exp(-dtY / 25); }
  function tradeV(v, A, B) { return done(A).apps != null || done(B).apps != null ? v * 1.06 : v; }

  // ---------------- paid acts ----------------
  // Mobilising a programme can use the state's statecraft or a one-off
  // appropriation from the state's reserves. Both still pay for construction.
  const setupCost = m => 3 * m.f;
  function fundFromTreasury(P, id) {
    const m = MI[id];
    if (!m || !live(P) || P.id !== E.playerId || blocker(P, m) || !(P.treasury >= setupCost(m))) return false;
    P.treasury -= setupCost(m);
    start(P, m);
    E.ver++;
    return true;
  }
  function plans(P) {
    const out = [];
    for (const m of MISSIONS) {
      if (done(P)[m.id] != null) continue;
      if (m.need.some(k => done(P)[k] == null) && !(proj(P) && proj(P).id === m.id)) continue;
      const o = odds(P, m);
      out.push({ act: 'fund', arg: m.id, cost: Math.round(ST.price(P, m.tp)), reason: blocker(P, m), p: o.p, loss: o.loss });
    }
    const A = antOf(P);
    if (stationReady(P) && (!A || (A.stage === 'station' && colonyReady(P))))
      out.push({ act: 'antarctic', arg: A ? 'colony' : 'station', cost: Math.round(ST.price(P, A ? 60 : 25) * (state.treaty ? 1.8 : 1)), reason: antCells(P, 1).length ? null : T('no unclaimed ice within reach') });
    return out;
  }
  function act(P, a, pln) {
    if (a === 'fund' && MI[pln.arg] && !blocker(P, MI[pln.arg])) start(P, MI[pln.arg]);
    else if (a === 'antarctic') settleIce(P, 'paid');
  }

  // ---------------- recognition ----------------
  const RG = ST.recog;
  if (RG) {
    RG.destiny({ id: 'spacefaring', iconId: 'destiny-spacefaring', n: 'a spacefaring power', ic: '📡', desc: 'its satellites circle the Earth', score: P => done(P).satellite != null ? 1 : 0 });
    RG.destiny({ id: 'cosmonauts', iconId: 'destiny-cosmonauts', n: 'the first among the stars', ic: '👨‍🚀', desc: 'its people have flown in orbit and come home', score: P => done(P).crewed != null ? 1 : 0 });
    RG.destiny({ id: 'moonwalkers', iconId: 'destiny-moonwalkers', n: 'the Moon walkers', ic: '🌕', desc: 'its crews have walked on the Moon', score: P => done(P).moon != null ? 1 : 0 });
    RG.destiny({ id: 'orbitkeeper', iconId: 'destiny-orbitkeeper', n: 'a foothold in orbit', ic: '🧑‍🚀', desc: 'people of the realm have lived in orbit for half a century', score: P => done(P).station != null ? (done(P).station - S.t) / 50 : 0 });
    RG.destiny({ id: 'marsfarers', iconId: 'destiny-marsfarers', n: 'footprints on Mars', ic: '👣', desc: 'its crews have stood on another planet', score: P => done(P).marscrew != null ? 1 : 0 });
    RG.destiny({ id: 'twoworlds', iconId: 'destiny-twoworlds', n: 'a people of two worlds', ic: '🪐', desc: 'its people live on the Moon and on Mars as well as on Earth', score: P => (done(P).moonbase != null ? 0.5 : 0) + (done(P).marsbase != null ? 0.5 : 0) });
    RG.destiny({ id: 'planets', n: 'the explorer of the planets', ic: '🔭', desc: 'its probes have reached every planet', score: P => ['mercury1', 'venus1', 'marsprobe', 'jupiter1', 'saturn1', 'uranus', 'neptune'].filter(k => done(P)[k] != null).length / 7 });
    RG.destiny({ id: 'grandtour', n: 'the grand tour', ic: '♆', desc: 'its probes flew past the four giant planets', score: P => ['jupiter1', 'saturn1', 'uranus', 'neptune'].filter(k => done(P)[k] != null).length / 4 });
    RG.destiny({ id: 'offhome', n: 'a home beyond the Earth', ic: '🛖', desc: 'a hundred of its people have lived off the Earth for half a century', score: P => P.spSettleT == null ? 0 : (P.spSettleT - S.t) / 50 });
    RG.destiny({ id: 'icefolk', n: 'the people of the ice', ic: '🧊', desc: 'thousands of its people live on the Antarctic ice', score: P => { const a = antarctic(P); return a ? a.people / 5000 : 0; } });
    RG.record({ id: 'spaceReach', n: 'Farthest reach into space', value: P => { let k = 0; for (const id in done(P)) k = Math.max(k, MI[id] ? MI[id].km : 0); return k; },
      fmt: v => T('{n} km', { n: Math.round(v).toLocaleString() }), min: 100, text: 'World record: {p} reaches farther into space than anyone before ({v}).' });
    RG.record({ id: 'offWorld', n: 'Most people off the Earth', value: P => offWorld(P), fmt: v => T('{n} people', { n: Math.round(v).toLocaleString() }), min: 10,
      text: 'World record: {p} has more people living off the Earth than any state before ({v}).' });
    RG.era({ id: 'spacerace', iconId: 'era-spacerace', n: 'the space race', ic: '🚀', scope: 'world', score: () => state.race, hold: 0.7, minYrs: 20,
      startText: () => T('The space race begins: rival powers compete to be first in orbit, on the Moon and beyond.'),
      endText: () => T('The space race is over.') });
  }

  // ---------------- UI ----------------
  const BR = typeof document !== 'undefined' && document.getElementById;
  let open = false, timer = null;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  // items on one line, as the realm panel joins them (States.uiKit, else js/i18n.js): English "a, b" and "head (a, b)",
  // Chinese the middle dot; null, false and '' parts are dropped
  const keepPart = x => x !== null && x !== undefined && x !== false && x !== '';
  const joinFn = (k, f) => (...a) => { const g = (ST.uiKit && ST.uiKit[k]) || (typeof window !== 'undefined' && window[k]); return g ? g(...a) : f(...a); };
  const SEQ = joinFn('SEQ', (...a) => a.flat(Infinity).filter(keepPart).join(', '));
  const DETAILS = joinFn('DETAILS', (h, ...a) => { const x = SEQ(...a); return x ? h + ' (' + x + ')' : h; });
  const LEAD = joinFn('LEAD', (l, x) => x ? l + ': ' + x : l);
  function projectStatus(P) {
    const pr = proj(P);
    if (!pr || !MI[pr.id]) return '';
    const m = MI[pr.id], mission = T(m.n);
    if (pr.launch == null) {
      const progress = T('Building {m} ({a} of {b} funded years)', { m: mission, a: +pr.prog.toFixed(1), b: +(pr.build ?? yrsOf(P, m)).toFixed(1) });
      return P.treasury > 0 ? progress : SEQ(progress, T('Awaiting funds'));
    }
    if (year() < pr.launch) return T('{m} ready (launch window {date})', { m: mission, date: fmtYM(pr.launch) });
    if (pr.arrival <= year()) return T('{m} (awaiting flight report for {date})', { m: mission, date: fmtYM(pr.arrival) });
    const months = Math.max(1, Math.ceil((pr.arrival - year()) * 12 - 1e-8));
    return SEQ(T('{m} in flight (expected arrival {date})', { m: mission, date: fmtYM(pr.arrival) }),
      T(months === 1 ? '1 month to arrival' : '{n} months to arrival', { n: months }));
  }
  function css() {
    if (document.getElementById('spaceCss')) return;
    const st = document.createElement('style'); st.id = 'spaceCss';
    st.textContent = `
#spaceWin{position:fixed;inset:7vh 6vw;z-index:8;background:#121212;border:1px solid var(--line);box-shadow:0 0 0 100vmax #000a;display:none;flex-direction:column;font-size:12px}
#spaceWin.show{display:flex}
#spaceWin .sph{display:flex;align-items:center;gap:10px;padding:10px 14px;border-bottom:1px solid var(--line)}
#spaceWin .sph .tname{font-size:16px}#spaceWin .sph .chips{display:flex;flex-wrap:wrap;gap:4px;margin-top:3px}
#spaceWin .spb{display:grid;grid-template-columns:minmax(360px,1.25fr) minmax(320px,1fr);gap:0;flex:1;min-height:0}
#spaceWin .spcol{overflow:auto;padding:8px 14px 12px}
#spaceWin .spdetails{display:flex;flex-direction:column;min-width:0;min-height:0;border-left:1px solid var(--line)}
#spaceWin .sptabs{display:flex;flex-wrap:wrap;gap:4px;padding:8px;border-bottom:1px solid var(--line)}
#spaceWin [role=tab]{padding:4px 8px}
#spaceWin [role=tab][aria-selected=true]{color:var(--acc);border-bottom:2px solid var(--acc)}
#spaceWin [role=tab]:focus-visible,#spaceWin [role=tabpanel]:focus-visible{outline:2px solid var(--acc);outline-offset:-2px}
#spaceWin [role=tabpanel]{overflow:auto;padding:8px 14px 12px}
@media(max-width:800px){#spaceWin{inset:3vh 2vw}#spaceWin .spb{grid-template-columns:minmax(0,1fr);grid-template-rows:1fr 1fr}#spaceWin .spdetails{border-left:0;border-top:1px solid var(--line)}}
#spaceWin .spbr{margin:2px 0 6px}#spaceWin .spbr .ctn{gap:8px 6px}
#spaceWin .cnode.lock{opacity:1}#spaceWin .cnode.lock>:not(.spFirst){opacity:.4}
#spaceWin .spFirst{display:inline-flex;align-items:center;justify-content:center;gap:3px;color:var(--ink);font:9px var(--mono);white-space:nowrap}
#spaceWin .spFlight{display:grid;grid-template-columns:auto 1fr auto;gap:6px;padding:3px 0;border-bottom:1px solid var(--line);align-items:baseline}
#spaceWin .spOutcome{font-size:11px}#spaceWin .spFlight time{font-family:var(--mono)}
#spaceWin .cnode{width:58px}#spaceWin .cnode .ci{font-size:16px}
#spaceWin .cnode .ci{background:radial-gradient(circle,#141414 58%,transparent 60%),conic-gradient(var(--ring,#393937) 0 var(--pg,100%),#393937 var(--pg,100%) 100%)}
#spaceWin .cnode.own{--ring:#7bd36a}#spaceWin .cnode.run{--ring:#4fb3e8}#spaceWin .cnode.can{cursor:pointer}
#spaceWin .cnode .cr{position:absolute;top:11px;left:0;z-index:2;font:8.5px var(--mono);background:#161616;border:1px solid #5a2a2f;color:#e8a0a8;padding:0 3px}
#spaceWin .cnode .cw{position:absolute;top:-2px;left:0;z-index:2;font:8.5px var(--mono);background:#161616;border:1px solid #393937;color:#9bc7e8;padding:0 3px}
#spaceWin .scale{display:block;width:100%}#spaceWin .scale text{font:9px var(--mono);fill:var(--dim)}
#spaceWin .pl2{display:grid;grid-template-columns:1fr 1fr;gap:8px}
#spaceWin table.sptab{width:100%;border-collapse:collapse;font-size:11px}#spaceWin table.sptab td{padding:2px 4px;border-bottom:1px solid #ffffff0d}
#spaceWin table.sptab td.n{font-family:var(--mono);text-align:right;color:var(--text)}#spaceWin table.sptab td.m{color:var(--dim)}
#spaceWin .splog{font-size:11px;color:var(--dim)}#spaceWin .splog div{padding:1px 0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#spaceWin .splog b{color:var(--text);font-weight:500}
#spaceWin .splog .bad{color:var(--bad)}#spaceWin .splog .good{color:var(--good)}
#spaceWin .splogCtl{display:flex;flex-wrap:wrap;gap:4px;margin-bottom:6px}#spaceWin .splogCtl input{flex:1 1 140px;min-width:0}
#spaceWin table.splogT th{text-align:left;font-weight:500;color:var(--dim);padding:2px 4px;border-bottom:1px solid var(--line);cursor:pointer;white-space:nowrap;user-select:none}
#spaceWin table.splogT th:hover,#spaceWin table.splogT th:focus{color:var(--text)}#spaceWin table.splogT b{color:var(--text);font-weight:500}
#spaceWin table.splogT tr.bad td{color:var(--bad)}#spaceWin table.splogT tr.good td{color:var(--good)}
#spaceWin .spact{display:flex;gap:6px;align-items:center;margin:6px 0 2px;font-size:11px}#spaceWin .spact button.pri2{background:var(--acc);color:#1a1104;font-weight:700;border-color:var(--acc);padding:3px 9px;font-size:11px}
#spaceWin .spProgramme,#spaceWin .spQueue{border:1px solid var(--line);padding:12px 14px;margin-bottom:8px;background:#191b1d;color:#eceeed}
#spaceWin .spProgramme{border-inline-start:3px solid #88c9ef}
#spaceWin .spProgramme h3,#spaceWin .spQueue h3{font:600 13px var(--mono);margin:0}
#spaceWin .spProgramme p,#spaceWin .spQueue p{color:#c4c8cb;font-size:12px;line-height:1.45;margin:5px 0}
#spaceWin .spProgramme progress{display:block;width:100%;height:7px;margin-top:7px;accent-color:#88c9ef}
#spaceWin .spQueue header,#spaceWin .spQueue li{display:flex;align-items:center;gap:8px}
#spaceWin .spQueue header{justify-content:space-between;font-variant-numeric:tabular-nums}
#spaceWin .spQueue ol{list-style:none;padding:0;margin:8px 0}
#spaceWin .spQueue li{border-top:1px solid var(--line);padding:4px 0}
#spaceWin .cnode.queued .cc{color:#c0dcf1;border-color:#7593a5}
#spaceWin .spOrder{font-family:var(--mono);color:#b3d6ed}
#spaceWin .spQName{flex:1;min-width:0;overflow-wrap:anywhere}#spaceWin .spQName small{display:block;color:#c4c8cb}
#spaceWin .spQTools{display:flex;gap:4px}#spaceWin .spQTools button{min-width:34px;min-height:34px;font-size:16px}
#spaceWin .spQForm{display:flex;align-items:end;flex-wrap:wrap;gap:8px;margin:10px 0}
#spaceWin .spQForm label{flex:1 1 135px;min-width:0;font-size:11px;color:#ddd}
#spaceWin .spQForm select{display:block;width:100%;margin-top:3px}
#spaceWin .spQForm button,#spaceWin .spQForm select{min-height:34px}
#spaceWin #spQueueAdd{background:#b0d6ef;color:#15212b;font-weight:700}
#spaceWin .spQueue .spHold{color:#ffce80}
#spaceWin .spQueue :focus-visible,#spaceWin .spProgramme :focus-visible{outline:2px solid #c9ebff;outline-offset:2px}
#spaceWin .spAnnounce{position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden}
@media(pointer:coarse){#spaceWin .spQTools button,#spaceWin .spQForm button,#spaceWin .spQForm select{min-height:44px;min-width:44px}}
#tSpace{margin-left:6px!important}`;
    document.head.appendChild(st);
  }
  const pct = x => Math.round(x * 100) + '%';
  const DELIV = { bomber: ['✈', 'bombers'], irbm: ['🚀', 'ballistic missiles'], icbm: ['🚀', 'ICBMs'] };
  function missionTip(P, m, canQueue) {
    const pr = proj(P), run = pr?.id === m.id;
    const o = run && pr.odds || odds(P, m, run ? pr.launch ?? year() : year()), b = blocker(P, m), Y = run ? pr.build ?? yrsOf(P, m) : yrsOf(P, m);
    const rows = [`<b><span data-icon="space-${m.id}">${m.ic}</span> ${esc(T(m.n))}</b>`, esc(T(m.d)),
      esc(SEQ(T('odds {p}', { p: pct(o.p) }), m.crew && T('crew risk {r}', { r: (o.loss * 100).toFixed(1) + '%' }), T('{y} years to build', { y: Math.round(Y) }), T('{f}% of revenue a year', { f: (m.f * 100).toFixed(1) })))];
    if (m.win) rows.push(esc(T('launch windows every {d} days; next {w}', { d: WIN[m.win][0], w: fmtYM(nextWindow(m.win, year())) })), esc(T('{t} years in flight', { t: m.transit })));
    if (m.outer) rows.push(esc(grandTour(year()) ? T('Grand tour: the giant planets are aligned now; outer missions fly about a third faster.') : T('Next grand-tour alignment of the giant planets: {y}.', { y: Math.round(nextGrandTour(year())) })));
    if (m.twin) rows.push(esc(T(m.twin === 'icbm' ? 'Military twin: the intercontinental ballistic missile. The R-7 Semyorka was the first ICBM and launched Sputnik.' : 'Military twin: the ballistic missile. The V-2 was both.')));
    if (armed(P) && launcher(m)) rows.push(esc(T('The realm\'s missile programme builds the launchers: 30% faster, odds +8%.')));
    if (run) rows.push(esc(projectStatus(P)));
    else if (done(P)[m.id] != null) rows.push(esc(T('achieved {y}', { y: fmtYM(2026 - done(P)[m.id]) })));
    else if (queueOf(P).some(entry => entry.id === m.id)) rows.push(esc(T('Queued {n}', { n: queueOf(P).findIndex(entry => entry.id === m.id) + 1 })));
    else if (canQueue) rows.push(esc(T('Select to plan this mission.')));
    else if (b) rows.push('⛔ ' + esc(b));
    else rows.push(esc(T('Choose how to fund this mission.')));
    return rows.join('<br>');
  }
  function node(P, m, pl, canQueue) {
    const d0 = done(P)[m.id], pr = proj(P), run = pr && pr.id === m.id, o = run && pr.odds || odds(P, m, run ? pr.launch ?? year() : year()), b = blocker(P, m);
    const Y = run ? pr.build ?? yrsOf(P, m) : yrsOf(P, m), pg = run ? clamp(pr.prog / Y, 0, 1) : 1;
    const position = queueOf(P).findIndex(entry => entry.id === m.id) + 1;
    const cls = d0 != null ? 'own' : run ? 'run' : position ? 'queued' : canQueue || (!b && pl) ? 'can' : 'lock';
    const action = canQueue ? 'data-qpick' : 'data-sfund';
    const badge = d0 != null ? '✓' : run ? '⏳' : position ? '#' + position : canQueue ? '+' : b ? '🔒' : (pl ? pl.cost : '');
    return `<div class="cnode ${cls}" ${cls === 'can' ? `${action}="${m.id}" id="spMission-${m.id}" role="button" tabindex="0" aria-label="${esc(T(canQueue ? 'Queue {m}' : 'Fund {m}', { m: T(m.n) }))}"` : ''} style="--pg:${Math.round(pg * 100)}%" data-tip="${esc(missionTip(P, m, canQueue))}">
      <div class="ci"><span data-icon="space-${m.id}" data-ictx="tree">${m.ic}</span></div><div class="cn">${esc(T(m.n))}</div>${firstBadge(m.id)}
      <div class="cc">${badge}</div>${d0 == null ? `<div class="cw">${pct(o.p)}</div>` : ''}${m.crew && d0 == null ? `<div class="cr">☠${(o.loss * 100).toFixed(o.loss < 0.01 ? 1 : 0)}%</div>` : ''}</div>`;
  }
  function firstBadge(id) {
    const rec = state.firsts[id];
    if (!rec) return '';
    const date = fmtYM(rec.y);
    const label = esc(T('World first: {p}, {date}', { p: rec.pn, date }));
    const flag = rec.flag ? ST.flagSVG(rec.flag, 16) : '';
    return `<span class="spFirst" data-first="${id}" title="${label}" aria-label="${label}">${flag}${esc(date)}</span>`;
  }
  function earthMoonSVG() {
    // true scale: Earth radius 6,371 km, geostationary orbit radius 42,164 km, Moon at 384,400 km (Moon radius 1,737 km)
    const Wd = 520, x0 = 12, k = (Wd - 30) / 384400, er = 6371 * k, geo = 42164 * k, moon = 1737 * k, leo = (6371 + 400) * k, mx = x0 + 384400 * k;
    const tip = T('To scale: Earth (radius 6,371 km), the ISS ~400 km up, geostationary orbit 35,786 km up, the Moon 384,400 km away (radius 1,737 km); Apollo took ~3 days.');
    return `<svg class="scale" viewBox="0 0 ${Wd} 40" role="img" data-tip="${esc(tip)}">
<line x1="${x0}" y1="22" x2="${mx}" y2="22" stroke="#ffffff1a" stroke-dasharray="2 4"/>
<circle cx="${x0}" cy="22" r="${geo}" fill="none" stroke="#4fb3e866"/><circle cx="${x0}" cy="22" r="${leo}" fill="none" stroke="#9fe6ff88"/>
<circle cx="${x0}" cy="22" r="${er}" fill="#3a78c9"/><circle cx="${mx}" cy="22" r="${Math.max(1.4, moon)}" fill="#c9c6bd"/>
<text x="${x0 + geo + 3}" y="12">GEO</text><text x="${mx}" y="36" text-anchor="end">${esc(T('Moon'))} 384,400 km</text></svg>`;
  }
  const PCOL = { mercury: '#a39d93', venus: '#e3cf9a', earth: '#3a78c9', mars: '#c1440e', jupiter: '#d8b48a', saturn: '#e6d29b', uranus: '#9fd8e0', neptune: '#4f6fd8', pluto: '#c9b29a' };
  const PNAME = { mercury: 'Mercury', venus: 'Venus', earth: 'Earth', mars: 'Mars', jupiter: 'Jupiter', saturn: 'Saturn', uranus: 'Uranus', neptune: 'Neptune', pluto: 'Pluto' };
  const REACHED = { mercury: ['mercury1', 'mercury2'], venus: ['venus1', 'venus2'], mars: ['marsprobe', 'marscrew', 'marsbase'], jupiter: ['jupiter1', 'jupiter2'], saturn: ['saturn1', 'saturn2'], uranus: ['uranus'], neptune: ['neptune'], pluto: ['pluto'] };
  function orbitsSVG(P, keys, maxAU, label) {
    // circular orbits at the true semi-major axes, planets at their mean longitudes for the current year
    const R = 64, c = 72, y = year(), rad = a => a * Math.PI / 180, sc = R / maxAU;
    const gid = 'spSun' + (keys.includes('mercury') ? 'In' : 'Out'), sr = keys.includes('mercury') ? 3 : 1.6;
    let h = `<svg class="scale" viewBox="0 0 144 144" role="img" data-tip="${esc(T('To scale: {l}. Circles are the mean orbits (in fact slightly elliptical); each planet stands at its mean position for the year.', { l: label }))}">`;
    h += `<defs><radialGradient id="${gid}"><stop offset="0" stop-color="#ffe9a0" stop-opacity="0.9"/><stop offset="0.35" stop-color="#ffcc4d" stop-opacity="0.45"/><stop offset="1" stop-color="#ff9a1f" stop-opacity="0"/></radialGradient></defs>`;
    h += `<circle cx="${c}" cy="${c}" r="${sr * 4}" fill="url(#${gid})"/><circle cx="${c}" cy="${c}" r="${sr}" fill="#ffcc4d"/>`; // the Sun, glowing
    const labs = []; // the names, drawn last so no planet hides them
    for (const k of keys) {
      const a = PLANETS[k][0] * sc, L = rad(lonOf(k, y)), px = c + a * Math.cos(L), py = c - a * Math.sin(L), got = (REACHED[k] || []).some(id => done(P)[id] != null);
      h += `<circle cx="${c}" cy="${c}" r="${a.toFixed(1)}" fill="none" stroke="${k === 'earth' ? '#3a78c955' : '#ffffff1f'}"/>`;
      h += `<g data-tip="${esc(DETAILS(T(PNAME[k]), T('{a} AU from the Sun', { a: PLANETS[k][0] }), WIN[k] && T('next window {w}', { w: fmtYM(nextWindow(k, y)) }), got && T('reached by your probes')))}">`
        + (k === 'saturn' ? `<ellipse cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" rx="5.6" ry="1.9" transform="rotate(-24 ${px.toFixed(1)} ${py.toFixed(1)})" fill="none" stroke="${PCOL[k]}" stroke-width="0.9" opacity="0.85"/>` : '')
        + `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${got ? 3.6 : 2.6}" fill="${PCOL[k]}"${got ? ' stroke="#7bd36a" stroke-width="1.2"' : ''}/>`
        + (() => { // a name by each planet, on the outer side, flipped inward where it would leave the frame
          const nm = T(PNAME[k]), fs = 3.8, w = nm.length * fs * 0.62; let right = px >= c;
          if (right && px + 3 + w > 143) right = false; else if (!right && px - 3 - w < 1) right = true;
          const below = keys.indexOf(k) % 2 === 1; // neighbours alternate above and below their dots
          labs.push(`<text x="${(px + (right ? 3 : -3)).toFixed(1)}" y="${(py + (below ? 5.2 : -2.4)).toFixed(1)}" text-anchor="${right ? 'start' : 'end'}" style="font:${fs}px var(--mono);fill:#d8d8d8" stroke="#121212" stroke-width="0.8" paint-order="stroke">${esc(nm)}</text>`); return '';
        })() + '</g>';
    }
    return h + labs.join('') + '</svg>';
  }
  function windowsTable(P) {
    const y = year(), rows = [['mercury', '☿'], ['venus', '♀'], ['mars', '♂'], ['jupiter', '♃'], ['saturn', '♄'], ['uranus', '⛢'], ['neptune', '♆'], ['pluto', '♇']];
    const tr = { mercury: 0.42, venus: 0.3, mars: 0.71, jupiter: 1.75, saturn: 6.5, uranus: 8.4, neptune: 12, pluto: 9.5 };
    return `<table class="sptab">${rows.map(([k, g]) => `<tr data-tip="${esc(T('Launch windows to {p} come once every synodic period, {d} days; the fastest real missions took {t} years.', { p: T(PNAME[k]), d: WIN[k][0], t: tr[k] }))}"><td>${g} ${esc(T(PNAME[k]))}</td><td class="n">${esc(fmtYM(nextWindow(k, y)))}</td><td class="m">${tr[k]} ${esc(T('yr'))}</td></tr>`).join('')}
      <tr data-tip="${esc(T('Jupiter, Saturn, Uranus and Neptune line up about every 175 years (Voyager 2 used the 1977 alignment): an outer-planet mission launched within three years of it flies about a third faster.'))}"><td>⟳ ${esc(T('Grand tour'))}</td><td class="n">${grandTour(y) ? esc(T('now')) : Math.round(nextGrandTour(y))}</td><td class="m"></td></tr></table>`;
  }
  function offTable(P) {
    const L = ST.alive().map(Q => ({ Q, o: offWorld(Q), a: antarctic(Q) })).filter(x => x.o > 0 || (x.a && x.a.people > 0)).sort((a, b) => (b.o + (b.a ? b.a.people : 0)) - (a.o + (a.a ? a.a.people : 0))).slice(0, 6);
    const s = state.off;
    let h = `<table class="sptab"><tr data-tip="${esc(T('People living off the Earth now: station crews in orbit, lunar and Martian settlements; and on the Antarctic ice, in research stations and sealed habitats.'))}"><td class="m">${esc(T('World'))}</td><td class="n"><span data-icon="space-station" aria-label="${esc(T('Earth orbit'))}">🛰</span> ${s.orbit}</td><td class="n"><span data-icon="space-moonbase" aria-label="${esc(T('The Moon'))}">🌗</span> ${s.moon}</td><td class="n"><span data-icon="space-marsbase" aria-label="${esc(T('Mars'))}">♂</span> ${s.mars}</td><td class="n"><span data-icon="space-ice-settlement" aria-label="${esc(T('The Antarctic ice'))}">🧊</span> ${s.ice.toLocaleString()}</td></tr>`;
    for (const x of L) { const o = x.Q.spOff || {}; h += `<tr${x.Q.id === P.id ? ' style="color:var(--acc)"' : ''}><td>${esc(x.Q.name)}</td><td class="n">${Math.round(o.orbit || 0)}</td><td class="n">${Math.round(o.moon || 0)}</td><td class="n">${Math.round(o.mars || 0)}</td><td class="n">${x.a ? x.a.people.toLocaleString() : 0}</td></tr>`; }
    return h + '</table>';
  }
  const outcomes = { begun: 'Work began', first: 'World first', done: 'Achieved', failed: 'Mission failed', lost: 'Crew lost' };
  let selectedMission = '';
  function fundingHTML(P, pls) {
    if (proj(P)) return '';
    const available = pls.filter(x => x.act === 'fund' && !x.reason);
    const pl = available.find(x => x.arg === selectedMission) || available[0];
    if (!pl) return '';
    const m = MI[pl.arg], cost = setupCost(m);
    const options = available.map(x => `<option value="${x.arg}" ${x === pl ? 'selected' : ''}>${esc(T(MI[x.arg].n))}</option>`).join('');
    return `<div class="spact" style="flex-wrap:wrap"><select id="spMission" aria-label="${esc(T('Space mission'))}">${options}</select>
      <button id="spFundTP" data-stp="${m.id}" ${ST.statecraftOf() < pl.cost ? 'disabled' : ''}>${esc(T('Fund with {n} statecraft', { n: pl.cost }))}</button>
      <button id="spFundReserves" data-sreserve="${m.id}" ${P.treasury >= cost ? '' : 'disabled'}>${esc(T('Fund from reserves ({n}%)', { n: +(cost * 100).toFixed(1) }))}</button></div>
      <div class="small">${esc(T('Reserve costs are shares of annual revenue. Construction also costs {n}% per funded year.', { n: +(m.f * 100).toFixed(1) }))}</div>`;
  }
  let queuePick = '', queueSource = 'reserves';
  function activeHTML(P, plans) {
    const pr = proj(P);
    const heading = pr ? T('Active mission') : T('Mission slot open');
    let h = `<section class="spProgramme" aria-labelledby="spActiveHeading"><h3 id="spActiveHeading">${esc(heading)}</h3>
      <p>${esc(T('One mission at a time, from construction through arrival.'))}</p>`;
    if (pr) {
      h += `<strong>${esc(projectStatus(P))}</strong>`;
      if (pr.launch == null) h += `<progress aria-label="${esc(T('Construction progress'))}" value="${pr.prog}" max="${pr.build ?? yrsOf(P, MI[pr.id])}"></progress>`;
    } else h += fundingHTML(P, plans);
    return h + '</section>';
  }
  function queueHTML(P) {
    const pr = proj(P), queue = queueOf(P);
    let h = `<section class="spQueue" aria-labelledby="spQueueHeading"><header><h3 id="spQueueHeading" tabindex="-1">${esc(T('Mission queue'))}</h3><span>${queue.length} / ${QUEUE_LIMIT}</span></header>`;
    const first = queue[0];
    if (first && !pr) {
      const why = queueBlocker(P, first);
      if (why) h += `<p class="spHold">${DETAILS(esc(T('Queue on hold')), esc(T(MI[first.id].n)), esc(why))}</p>`;
    }
    if (queue.length) {
      const earlier = new Set(pr ? [pr.id] : []);
      h += '<ol>';
      for (const [i, entry] of queue.entries()) {
        const m = MI[entry.id], name = T(m.n);
        const missing = m.need.filter(id => done(P)[id] == null && !earlier.has(id));
        earlier.add(m.id);
        const source = entry.source === 'tp' ? T('Statecraft') : T('Reserves');
        const button = (action, symbol, label, disabled) => {
          const title = esc(T(label, { m: name }));
          return `<button type="button" id="spQ-${action}-${m.id}" data-qaction="${action}" data-qid="${m.id}" aria-label="${title}" title="${title}" ${disabled ? 'disabled' : ''}>${symbol}</button>`;
        };
        h += `<li><span class="spOrder" aria-hidden="true">${i + 1}</span><div class="spQName"><b>${esc(name)}</b><small>${esc(source)}</small>
          ${missing.length ? `<small class="spHold">${esc(T('Needs earlier in queue: {m}', { m: missing.map(id => T(MI[id].n)).join(', ') }))}</small>` : ''}</div>
          <div class="spQTools">${button('up', '↑', 'Move {m} up', i === 0)}${button('down', '↓', 'Move {m} down', i === queue.length - 1)}${button('remove', '×', 'Remove {m} from queue', false)}</div></li>`;
      }
      h += '</ol>';
    }
    const choices = queueChoices(P);
    if (queue.length === QUEUE_LIMIT) h += `<p>${esc(T('Queue full. Remove a mission to add another.'))}</p>`;
    else if (!pr && !queue.length) h += `<p>${esc(T('Fund a mission to queue up to four more.'))}</p>`;
    else if (choices.length) {
      const m = choices.find(m => m.id === queuePick) || choices[0];
      const options = choices.map(x => `<option value="${x.id}" ${x === m ? 'selected' : ''}>${esc(T(x.n))}</option>`).join('');
      const tp = esc(T('{n} statecraft', { n: traditionCost(P, m) }));
      const reserves = esc(T('Reserves ({n}% of annual revenue)', { n: +(setupCost(m) * 100).toFixed(1) }));
      h += `<div class="spQForm"><label>${esc(T('Next mission'))}<select id="spQueuePick">${options}</select></label>
        <label>${esc(T('Funding at start'))}<select id="spQueueSource"><option value="reserves">${reserves}</option><option value="tp" ${queueSource === 'tp' ? 'selected' : ''}>${tp}</option></select></label>
        <button type="button" id="spQueueAdd" data-qadd="${m.id}">${esc(T('Add to queue'))}</button></div>`;
    }
    if (pr || queue.length) h += `<p>${esc(T('Missions start in order when ready. Funding is charged at start.'))}</p>`;
    return h + '</section>';
  }
  function spaceHeader(P, K) {
    const deliveryType = delivery(P), dv = DELIV[deliveryType], dvTip = T('How its nuclear weapons would be delivered. Space launchers and ballistic missiles are the same rockets: sounding rockets give ballistic missiles (the V-2), the orbital launcher gives ICBMs (the R-7 launched Sputnik). Missiles get through and answer a strike more surely than bombers.');
    const chip = (txt, tip, cls) => `<span class="chip${cls ? ' ' + cls : ''}" data-tip="${esc(tip)}">${txt}</span>`;
    return `${K.flagOf(P, 32)}<div style="flex:1;min-width:0"><div class="tname">${esc(T('Space Programme of {p}', { p: ST.the(P) }))}</div><div class="chips">`
      + chip(T('skill {s}', { s: pct(skill(P)) }), T('Industry, recorded knowledge and wealth per head: they set the odds of every mission, with the programme\'s own experience.'))
      + chip(`✓ ${Object.keys(done(P)).length} ✗ ${P.spFail || 0} <span data-icon="event-crew-lost">☠</span> ${P.spLost || 0}`, T('Missions achieved, failed, and crews lost.'))
      + chip(`<span data-icon="space-offworld"></span> ${offWorld(P)}`, T('People of the realm living off the Earth now.'))
      + (state.race ? chip('<span data-icon="era-spacerace"></span> ' + esc(T('space race')), T('Rival powers of opposed ideology have both flown in the last 40 years.'), 'up') : '')
      + `</div></div><button id="spClose" class="icon" aria-label="${esc(T('Close'))}" title="${esc(T('Close'))}">✕</button>`;
  }
  function missionsHTML(P, pls) {
    let h = '';
    const plannable = new Set(proj(P) && queueOf(P).length < QUEUE_LIMIT ? queueChoices(P).map(m => m.id) : []);
    for (const [br, name] of BRANCHES) {
      h += `<div class="spbr"><div class="ctl">${esc(T(name))}</div><div class="ctn">${MISSIONS.filter(m => m.br === br).map(m => node(P, m, pls.find(x => x.arg === m.id), plannable.has(m.id))).join('')}</div></div>`;
    }
    const ant = pls.find(x => x.act === 'antarctic'), A = antarctic(P);
    h += `<div class="spbr"><div class="ctl">${esc(T('The Antarctic ice'))}</div>`;
    if (P.spIceClaim) h += '<div class="small">' + esc(T('Territorial claim established before 1950')) + '</div>';
    if (A) h += `<div class="small" data-tip="${esc(T('Sealed habitats keep people alive on ice that feeds nobody, for as long as the realm pays for them.'))}"><span data-icon="space-ice-${A.stage === 'colony' ? 'settlement' : 'station'}"></span> ${DETAILS(esc(T(A.stage === 'colony' ? 'settlement' : 'research station')), esc(T('{n} people', { n: A.people.toLocaleString() })), esc(T(A.cells === 1 ? '1 province' : '{n} provinces', { n: A.cells })))}</div>`;
    if (ant) h += `<div class="spact"><button class="pri2" data-sant="1" ${ant.reason ? 'disabled' : ''} data-tip="${esc(T(ant.arg === 'colony' ? 'Sealed habitats like those built for the Moon and Mars: a settlement of a thousand on the ice, growing while funded.' : 'A research station on the ice nearest the realm (cf. the IGY stations of 1957): prestige and a claim.') + (state.treaty ? ' ' + T('Strong international institutions keep a treaty freezing claims (cf. the Antarctic Treaty, 1959): dearer, and it costs legitimacy.') : ''))}"><span data-icon="space-ice-${ant.arg === 'colony' ? 'settlement' : 'station'}"></span> ${DETAILS(esc(T(ant.arg === 'colony' ? 'Build a settlement' : 'Open a research station')), T('{n} TP', { n: ant.cost }))}</button>${ant.reason ? `<span class="small">⛔ ${esc(ant.reason)}</span>` : ''}</div>`;
    if (!A && !ant) h += `<div class="small">${esc(T('Reachable once the realm flies to orbit.'))}</div>`;
    return h + '</div>';
  }
  function detailHTML(P, tab) {
    if (tab === 'off') return offTable(P);
    if (tab === 'log') return flightLog();
    let h = `<div class="lbl">${esc(T('Earth and Moon'))} <span class="chip">${esc(T('to scale'))}</span></div>${earthMoonSVG()}`;
    h += `<div class="lbl">${esc(T('The planets'))} <span class="chip">${esc(T('to scale'))}</span></div><div class="pl2">${orbitsSVG(P, ['mercury', 'venus', 'earth', 'mars'], 1.6, T('the inner planets out to Mars'))}${orbitsSVG(P, ['earth', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'], 40, T('the giant planets and Pluto'))}</div>`;
    h += `<div class="lbl">${esc(T('Launch windows'))}</div>${windowsTable(P)}`;
    return h;
  }
  // the body a mission flies to
  const BODY = { orbit: 'Earth orbit', moon: 'Moon', mars: 'Mars' };
  const bodyOf = m => { for (const k in REACHED) if (REACHED[k].includes(m.id)) return PNAME[k]; return BODY[m.br] || 'Earth orbit'; };
  const logView = { q: '', who: '', body: '', what: '', sort: 't', dir: -1 };
  function logEntries() {
    return state.log.filter(e => MI[e.id] && outcomes[e.what]).map(e => {
      const m = MI[e.id], what = e.what === 'lost' && !m.crew ? 'failed' : e.what;
      return { t: e.t, who: e.pn, mission: T(m.n), body: T(bodyOf(m)), what, out: T(outcomes[what]) };
    });
  }
  function flightRows() {
    const v = logView, q = v.q.trim().toLowerCase();
    const L = logEntries().filter(r => (!v.who || r.who === v.who) && (!v.body || r.body === v.body) && (!v.what || r.what === v.what)
      && (!q || (r.who + ' ' + r.mission + ' ' + r.body + ' ' + r.out).toLowerCase().includes(q)));
    // t is years before 2026: a smaller t is later. dir -1 = newest first (dates) or Z–A (text)
    L.sort((a, b) => (v.sort === 't' ? (a.t - b.t) * -v.dir : String(a[v.sort]).localeCompare(String(b[v.sort])) * v.dir) || (a.t - b.t));
    if (!L.length) return `<tr><td colspan="5" class="m">${esc(T(state.log.length ? 'No flights match.' : 'No flights yet.'))}</td></tr>`;
    return L.slice(0, 400).map(r => `<tr class="${r.what === 'failed' || r.what === 'lost' ? 'bad' : r.what === 'first' ? 'good' : ''}"><td class="n">${esc(fmtYM(r.t))}</td><td><b>${esc(r.who)}</b></td><td>${esc(r.mission)}</td><td>${esc(r.body)}</td><td>${esc(r.out)}</td></tr>`).join('')
      + (L.length > 400 ? `<tr><td colspan="5" class="m">${esc(T('and {n} more', { n: L.length - 400 }))}</td></tr>` : '');
  }
  function flightLog() {
    const all = logEntries(), uniq = k => [...new Set(all.map(r => r[k]))].sort((a, b) => String(a).localeCompare(String(b)));
    const sel = (id, label, cur, opts) => `<select id="${id}" aria-label="${esc(label)}"><option value="">${esc(label)}</option>${opts.map(([v, n]) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select>`;
    const v = logView, arrow = k => v.sort === k ? (v.dir > 0 ? ' ▲' : ' ▼') : '';
    const th = (k, n) => `<th data-lsort="${k}" aria-sort="${v.sort === k ? (v.dir > 0 ? 'ascending' : 'descending') : 'none'}" tabindex="0">${esc(T(n))}${arrow(k)}</th>`;
    return `<div class="splogCtl"><input id="spLogQ" type="search" placeholder="${esc(T('Search flights'))}" aria-label="${esc(T('Search flights'))}" value="${esc(v.q)}">`
      + sel('spLogWho', T('All countries'), v.who, uniq('who').map(x => [x, x]))
      + sel('spLogBody', T('All bodies'), v.body, uniq('body').map(x => [x, x]))
      + sel('spLogWhat', T('All outcomes'), v.what, Object.keys(outcomes).map(k => [k, T(outcomes[k])])) + '</div>'
      + `<table class="sptab splogT"><thead><tr>${th('t', 'Date')}${th('who', 'Country')}${th('mission', 'Mission')}${th('body', 'Body')}${th('out', 'Outcome')}</tr></thead><tbody id="spLogRows">${flightRows()}</tbody></table>`;
  }
  const spaceTabs = { orbits: 'Orbits', off: 'Off-World Population', log: 'Flight log' };
  let selectedTab = 'orbits', opener = null;
  function selectSpaceTab(w, key) {
    if (!spaceTabs[key]) key = 'orbits';
    selectedTab = key;
    for (const tab of w.querySelectorAll('[role=tab]')) {
      const active = tab.dataset.spaceTab === key;
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      document.getElementById(tab.getAttribute('aria-controls')).hidden = !active;
    }
    const P = by(E.playerId); if (!P) return;
    const panel = w.querySelector('#spPanel-' + key), rows = key === 'log' && panel.querySelector('#spLogRows');
    if (rows) ST.uiKit.setHTML(rows, flightRows()); // the log's search box and filters keep their focus: only the rows refresh
    else ST.uiKit.setHTML(panel, detailHTML(P, key));
  }
  function draw() {
    const w = document.getElementById('spaceWin'), P = by(E.playerId), K = ST.uiKit;
    if (!w || !P || !K) return;
    const focus = document.activeElement;
    K.setHTML(w.querySelector('.sph'), spaceHeader(P, K));
    const plans = ST.ext.plans(P).filter(x => x.mod === 'space');
    const active = proj(P)?.id || '';
    if (w.dataset.realm === String(P.id) && w.dataset.mission !== active && active) {
      w.querySelector('.spAnnounce').textContent = LEAD(T('Active mission'), T(MI[active].n));
    }
    w.dataset.realm = String(P.id);
    w.dataset.mission = active;
    K.setHTML(w.querySelector('#spActive'), activeHTML(P, plans));
    K.setHTML(w.querySelector('#spUpcoming'), queueHTML(P));
    K.setHTML(w.querySelector('#spTree'), missionsHTML(P, plans));
    selectSpaceTab(w, selectedTab);
    if (!focus.isConnected) {
      const control = focus.id ? document.getElementById(focus.id) : null;
      const fallback = focus.id?.startsWith('spQ') ? w.querySelector('#spQueueHeading') : w.querySelector('#spClose');
      (control && !control.disabled ? control : fallback).focus({ preventScroll: true });
    }
  }
  function show(on) {
    const w = document.getElementById('spaceWin'); if (!w) return;
    if (on === open) return;
    open = on;
    w.classList.toggle('show', on);
    if (on) {
      opener = document.activeElement;
      draw();
      w.querySelector('[aria-selected="true"]').focus();
      timer = setInterval(draw, 2000);
    } else {
      clearInterval(timer);
      timer = null;
      const target = opener?.isConnected && opener.getClientRects().length ? opener : document.getElementById('tSpace');
      target?.focus({ preventScroll: true });
      opener = null;
    }
  }
  function mountUI() {
    if (!BR || !document.body || document.getElementById('spaceWin')) return;
    css();
    const w = document.createElement('div'); w.id = 'spaceWin'; document.body.appendChild(w);
    w.setAttribute('role', 'dialog');
    w.setAttribute('aria-label', T('Space programme'));
    const keys = Object.keys(spaceTabs);
    const tabs = keys.map(key => `<button type="button" role="tab" id="spTab-${key}" data-space-tab="${key}" aria-controls="spPanel-${key}">${esc(T(spaceTabs[key]))}</button>`).join('');
    const panels = keys.map(key => `<div role="tabpanel" id="spPanel-${key}" aria-labelledby="spTab-${key}" tabindex="0" hidden></div>`).join('');
    w.innerHTML = `<span class="spAnnounce" role="status" aria-live="polite" aria-atomic="true"></span><div class="sph"></div><div class="spb"><div class="spcol"><div id="spActive"></div><div id="spUpcoming"></div><div id="spTree"></div></div><div class="spdetails"><div class="sptabs" role="tablist" aria-label="${esc(T('Space programme'))}">${tabs}</div>${panels}</div></div>`;
    w.addEventListener('keydown', e => {
      if (e.target.matches('[data-sfund], [data-qpick]') && ['Enter', ' '].includes(e.key)) {
        e.preventDefault(); e.stopPropagation(); e.target.click(); return;
      }
      const key = e.target.dataset.spaceTab;
      if (!key || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
      e.preventDefault();
      e.stopPropagation();
      let i = keys.indexOf(key);
      if (e.key === 'Home') i = 0;
      else if (e.key === 'End') i = keys.length - 1;
      else i = (i + (e.key === 'ArrowRight' ? 1 : -1) + keys.length) % keys.length;
      selectSpaceTab(w, keys[i]);
      w.querySelector('#spTab-' + keys[i]).focus();
    });
    // The game menu handles Escape in the document capture phase.
    window.addEventListener('keydown', e => {
      if (open && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); show(false); }
    }, true);
    const logRows = () => { const r = w.querySelector('#spLogRows'); if (r) ST.uiKit.setHTML(r, flightRows()); };
    w.addEventListener('input', e => { if (e.target.id === 'spLogQ') { logView.q = e.target.value; logRows(); } });
    const LOGSEL = { spLogWho: 'who', spLogBody: 'body', spLogWhat: 'what' };
    const sortBy = th => {
      const k = th.dataset.lsort; logView.dir = logView.sort === k ? -logView.dir : (k === 't' ? -1 : 1); logView.sort = k;
      const panel = w.querySelector('#spPanel-log'), P = by(E.playerId);
      if (panel && P) { ST.uiKit.setHTML(panel, detailHTML(P, 'log')); panel.querySelector(`[data-lsort="${k}"]`)?.focus(); }
    };
    w.addEventListener('keydown', e => { const th = e.target.closest && e.target.closest('[data-lsort]'); if (th && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); sortBy(th); } });
    w.addEventListener('change', e => {
      if (LOGSEL[e.target.id]) { logView[LOGSEL[e.target.id]] = e.target.value; logRows(); return; }
      if (e.target.id === 'spMission') selectedMission = e.target.value;
      else if (e.target.id === 'spQueuePick') queuePick = e.target.value;
      else if (e.target.id === 'spQueueSource') queueSource = e.target.value;
      else return;
      draw();
    });
    w.addEventListener('click', e => {
      const sortTh = e.target.closest('[data-lsort]'); if (sortTh) return sortBy(sortTh);
      const tab = e.target.closest('[data-space-tab]');
      if (tab) return selectSpaceTab(w, tab.dataset.spaceTab);
      if (e.target.closest('#spClose')) return show(false);
      const P = by(E.playerId); if (!P) return;
      const planned = e.target.closest('[data-qpick]');
      if (planned) { queuePick = planned.dataset.qpick; draw(); w.querySelector('#spQueuePick')?.focus(); return; }
      const order = e.target.closest('[data-qaction], [data-qadd]');
      if (order) {
        const id = order.dataset.qid || order.dataset.qadd, action = order.dataset.qaction;
        const ok = action ? editQueued(P, id, action) : addQueued(P, id, queueSource);
        if (!ok) { draw(); return; }
        draw();
        const queue = queueOf(P), pos = queue.findIndex(item => item.id === id) + 1;
        const heading = document.getElementById('spQueueHeading');
        let focus = heading;
        if (!action) focus = document.getElementById('spQueuePick') || heading;
        if (action === 'up' || action === 'down') {
          const move = document.getElementById(order.id);
          const reverse = document.getElementById('spQ-' + (action === 'up' ? 'down' : 'up') + '-' + id);
          focus = move && !move.disabled ? move : reverse || heading;
        }
        focus.focus();
        w.querySelector('.spAnnounce').textContent = action === 'remove' ? T('Removed {m} from queue', { m: T(MI[id].n) })
          : T('{m}, queue position {n} of {count}', { m: T(MI[id].n), n: pos, count: queue.length });
        return;
      }
      const n = e.target.closest('[data-sfund]'), a = e.target.closest('[data-sant]'), tp = e.target.closest('[data-stp]'), reserve = e.target.closest('[data-sreserve]');
      if (n) { selectedMission = n.dataset.sfund; draw(); w.querySelector('#spMission')?.focus(); }
      else if (tp || reserve) {
        const ok = tp ? ST.ext.act(P, 'space', 'fund', tp.dataset.stp) : fundFromTreasury(P, reserve.dataset.sreserve);
        window.GameAudio?.cueEffect(ok ? 'milestone' : 'unavailable'); draw();
        if (ok) w.querySelector('#spQueuePick')?.focus();
      }
      else if (a) { const ok = ST.ext.act(P, 'space', 'antarctic'); window.GameAudio?.cueEffect(ok ? 'milestone' : 'unavailable'); draw(); }
    });
    document.addEventListener('keydown', e => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'KeyO' && buttonReady(by(E.playerId))) show(!open);
    });
    setInterval(() => { if (open && !buttonReady(by(E.playerId))) show(false); }, 1000);
  }
  if (BR) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountUI); else setTimeout(mountUI, 0); }
  // the World tab: people off the Earth and on the ice
  function worldSection() {
    const s = state.off; if (!(s.orbit + s.moon + s.mars + s.ice) && !Object.keys(state.firsts).length) return '';
    const K = ST.uiKit;
    let h = `<div class="lbl" data-tip="${esc(T('People living off the Earth (station crews, lunar and Martian settlements) and on the Antarctic ice; firsts reached in space.'))}">${esc(T('Space and the ice ⓘ'))}</div>`;
    h += `<div class="small">${SEQ(`<span data-icon="space-station" aria-label="${esc(T('Earth orbit'))}">🛰</span> ${s.orbit}`, `<span data-icon="space-moonbase" aria-label="${esc(T('The Moon'))}">🌗</span> ${s.moon}`, `<span data-icon="space-marsbase" aria-label="${esc(T('Mars'))}">♂</span> ${s.mars}`, `<span data-icon="space-ice-settlement" aria-label="${esc(T('The Antarctic ice'))}">🧊</span> ${s.ice.toLocaleString()}`)}</div>`;
    const claimants = ST.E.list.filter(P => P.spIceClaim);
    if (claimants.length) h += '<div class="small">' + LEAD('<b>' + esc(T('Antarctic claims before 1950')) + '</b>', claimants.map(P => esc(P.name)).join(', ')) + '</div>';
    const top = ST.alive().filter(P => offWorld(P) > 0).sort((a, b) => offWorld(b) - offWorld(a)).slice(0, 3);
    if (top.length) h += `<div class="small">${SEQ(top.map(P => `${K ? K.flagOf(P, 12) : ''} ${esc(P.name)} ${offWorld(P)}`))}</div>`;
    const far = Object.keys(state.firsts).map(k => MI[k]).filter(Boolean).sort((a, b) => b.km - a.km)[0];
    if (far) h += `<div class="small"><span data-icon="space-${far.id}">${far.ic}</span> ${esc(T('Farthest first: {m}, {p}', { m: T(far.n), p: state.firsts[far.id].pn }))}</div>`;
    return h;
  }

  ST.ext.register('space', {
    order: 74,
    polFields: { spDone: () => ({}), spProj: null, spQueue: () => [], spBranchWait: 0, spXp: 0, spFail: 0, spLost: 0, spLossT: null, spPause: null, spGlory: 0, spOff: null, spOffLost: 0, spSettleT: null, spAnt: null },
    reset() { state = fresh(); khab.fill(0); },
    serialize: () => state,
    deserialize(o) {
      state = Object.assign(fresh(), o || {});
      if (!state.off) state.off = fresh().off;
      state.log = (state.log || []).map(e => e.what === 'lost' && MI[e.id] && !MI[e.id].crew ? { ...e, what: 'failed' } : e);
    },
    month: tick, tick(dt, monthly) { if (!monthly) tick(dt); }, polSlow, slow, legit, cohesion, tradeV, plans, act,
    MISSIONS, done, project: proj, odds, blocker, nextWindow, nextMarsWindow, grandTour, delivery, offWorld, offTotal: () => Object.assign({}, state.off), antarctic, settleIce, recordSounding,
    buttonReady, openProgramme() { if (buttonReady(by(E.playerId))) show(true); }, worldFull: worldFullNow, log: () => state.log.slice(), skill, projectStatus, fundFromTreasury, addQueued, editQueued,
    ui: { chips: { spacePrestige: 'space prestige', spaceLoss: 'lost crews', spacePride: 'space pride' }, sections: [{ tab: 'wld', html: worldSection }],
      acts: { 'space.fund': ['Space mission', 'Begin a space mission.'], 'space.antarctic': ['Antarctic habitats', 'Build on the Antarctic ice.'] } },
    check() { const bad = []; for (const P of ST.alive()) { if (P.spProj && !MI[P.spProj.id]) bad.push('project ' + P.spProj.id); if (P.spDone && typeof P.spDone !== 'object') bad.push('spDone'); } return bad; },
    debugSummary() { const L = ST.alive().filter(P => P.spDone && Object.keys(P.spDone).length), s = state.off; return `${L.length} programmes, race ${state.race.toFixed(2)}, off Earth ${s.orbit + s.moon + s.mars}, ice ${s.ice}, log ${state.log.length}`; },
  });
})();
