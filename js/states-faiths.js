// =====================================================================
// In the 1 CE scenario the core tradition remains a broad cultural category. Court patronage,
// overlapping local rites and membership communities are tracked independently of that field.
// P4 — religions as transnational actors (docs/state-phase-fantasies.md fantasies 8, 23, 28; docs/states-ext-api.md).
// The core keeps one belief tradition per cell (States.fields.faithC: ancestors, sky gods, mystery cults…) and converts
// subjects towards the rulers' tradition. This module lays organised FAITHS over it: named bodies that outlive the states
// that made them, each with a tradition, a holy city, a centre of authority (the member state that holds its see), doctrine
// traits that drift, and a family tree of schisms. A cell belongs to a faith only while its tradition matches (fid[c] is
// dropped the moment the core converts the cell), so the core's conversion, legitimacy and tension logic keeps working.
//  - founding: a state cult codified by an old temple-state, a salvation religion where that institution exists, or a
//    prophet at a crowded, troubled crossroads. Names come from the founders' language (js/lang.js).
//  - spread: a state's church organises its realm's converts; missionaries win border provinces abroad (AI, priced by
//    distance, legibility and the rival church); preachers of a faith without a state spread it cell by cell; a ruling
//    house converts when its subjects, neighbours and the faith's prestige pull hard enough (P.belOv: a realm's official
//    tradition when it differs from its people's; the core reads it).
//  - authority: the seat grants legitimacy to loyal members and excommunicates those at war with it.
//  - schism: members far from the see, at war with it, excommunicated or long drifting break away into a church of their own.
//  - the holy city: legitimacy for whoever of the faith holds it; its loss to another faith leaves grievance in every member
//    (States.memory) and war pressure; a war to retake it is a holy war that co-religionists join.
//  - terms: warParts faith (shared faith calms, rival faiths inflame) and holyCity, treatyRate, legit, cohesion and a
//    'sectarian' fault line. API for other pillars: States.faiths (sphere contribution for identity, relation(P, Q)…).
// =====================================================================
'use strict';

(() => {
  if (typeof States === 'undefined' || !States.ext) return;
  const ST = States, S = Sim, W = World, E = ST.E, F = ST.fields;
  const T = window.T || ((s, v) => v ? s.replace(/\{(\w+)\}/g, (m, k) => v[k] != null ? v[k] : m) : s);
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
  const rnd = () => Math.random();
  // details on one line: English "head (a, b)" and "a, b", Chinese middle dots (window.DETAILS / window.SEQ, js/i18n.js)
  const SEQm = (...a) => (typeof window !== 'undefined' && window.SEQ) ? window.SEQ(...a) : a.flat(Infinity).filter(x => x != null && x !== false && x !== '').join(', ');
  const DETm = (h, ...a) => { if (typeof window !== 'undefined' && window.DETAILS) return window.DETAILS(h, ...a); const p = a.flat(Infinity).filter(x => x != null && x !== false && x !== ''); return p.length ? h + ' (' + p.join(', ') + ')' : h; };
  const by = id => ST.by(id), live = P => !!P && P.died === null;
  const BK = F.BKEYS, BI = Object.fromEntries(BK.map((k, i) => [k, i]));
  const Bel = k => (typeof Bio !== 'undefined' && Bio.BELIEFS[k]) || null;

  // ---- tuning ----
  const AUTH_YRS = { grant: 80, exc: 100 };     // how long a grant of legitimacy or an excommunication lasts
  const EXILE_MOVE = 100;                      // years a see may stand in infidel hands before the faith's centre moves
  const KIND_N = { cult: 'Cult of {n}', universal: '{n} faith', prophet: 'Faith of {n}', schism: '{n} Church' };
  const KIND_D = { cult: 'a state cult', universal: 'a religion of salvation', prophet: 'a prophet\'s faith', schism: 'a schismatic church' };

  // ---- state ----
  // faith: { id, n (name stem), kind, bk (tradition key), parent, born, died, by (founder polity), byName, holy, holyName,
  //          see (cell of the centre of authority), seat (member polity holding authority | null), seeLost (since | null),
  //          doc: { u universalism, h hierarchy, m militancy, o orthodoxy }, col [r,g,b], sch, conv, lost (holy city lost since),
  //          lostTo, peak (member states) }
  let faiths = [], nextF = 1, hw = [], seeded = false, tickN = 0, fid = null, syncDt = 0;
  const byF = new Map();
  // A province can support several rites and communities. Each value is a local participation share.
  // Civic/devotional rites can overlap. Community affiliations share the available population.
  const worship = new Map();
  const profiles = {
    customary: { label:'Local rites', growth:.001, contact:0, trade:0, adoption:.40, plural:true },
    community: { label: 'Religious community', growth: 0.001, contact: 0.001, trade: 0, adoption: 0.35 },
    civic:      { label: 'Civic rites', growth: 0.002, contact: 0.001, trade: 0, adoption: 0.38, plural: true },
    devotional: { label: 'Devotional cult', growth: 0.005, contact: 0.005, trade: 0.003, adoption: 0.38, plural: true },
    regional:   { label: 'Regional tradition', growth: 0.003, contact: 0.002, trade: 0.001, adoption: 0.34 },
    diaspora:   { label: 'Diaspora communities', growth: 0.002, contact: 0.001, trade: 0.005, adoption: 0.40 },
    monastic:   { label: 'Monasteries and merchants', growth: 0.012, contact: 0.010, trade: 0.012, adoption: 0.20 },
    mission:    { label: 'Congregations and preachers', growth: 0.023, contact: 0.022, trade: 0.018, adoption: 0.18 },
  };
  let emergence = 'pending';
  function addPresence(c, f, gain) {
    if (!(F.pop[c] > 0 && gain > 0)) return;
    let row = worship.get(c);
    if (!row) worship.set(c, row = new Map());
    const old = row.get(f.id) || 0, share = Math.min(1, old + gain);
    if (!profiles[f.mode].plural) {
      let others = 0;
      for (const [id, v] of row) if (id !== f.id && !profiles[fOf(id).mode].plural) others += v;
      if (others > 1 - share) for (const [id, v] of row) {
        if (id !== f.id && !profiles[fOf(id).mode].plural) row.set(id, v * (1 - share) / others);
      }
    }
    row.set(f.id, share);
    statC.delete(F.own[c]);
  }
  const arrangements = {
    established: ['State religion', '#e4ae47'], pluralist: ['Pluralist', '#28bba1'],
    secular: ['Secular', '#87a9cb'], supervised: ['State-supervised religion', '#a279bb'], atheist: ['State atheist', '#cb5866']
  };
  const neutralCourt = P => P.policy?.faithPolicy && P.policy.faithPolicy !== 'established';
  function historicalCommunity(P, spec, holy) {
    return makeFaith({ n:spec.n, fixedName:true, kind:spec.kind, mode:spec.mode || 'community',
      bk:rbkOf(P) || 'ancestors', by:P?.id ?? null, byName:P?.name ?? null, holy, holyName:spec.hn,
      see:holy, seat:null, predatesStart:true });
  }
  function setReligiousPolicy(P, policy, officialFaithId) {
    if (S.scenario !== '1950' || !Object.hasOwn(arrangements,policy)) return false;
    let id = 0;
    if (policy === 'established') {
      id = officialFaithId || P.faithId || leading(P.cap);
      if (!id) {
        const local = [...statOf(P).by].sort((a,b) => b[1]-a[1]);
        id = local[0]?.[0];
      }
      if (!liveF(fOf(id))) return false;
    }
    P.faithId = id;
    P.belOv = policy === 'atheist' ? 'none' : null;
    if (P.policy.faithPolicy !== policy) delete P.policy.faithPolicyNote;
    P.policy.faithPolicy = policy;
    P.policy.religion = policy === 'established' ? 'cult' : 'tolerant';
    statC.delete(P.id);
    return true;
  }
  function seedWorship(P, spec, holy, sites, home, patrons, legacy) {
    let f = faiths.find(g => g.fixedName && g.n === spec.n);
    if (legacy && f?.died != null) return;
    if (!f) f = makeFaith({ n: spec.n, fixedName: true, bk: rbkOf(P) || 'skygods',
      kind: spec.mode === 'monastic' ? 'universal' : 'cult', by: P.id, byName: P.name,
      holy, holyName: spec.hn, see: holy, seat: null, predatesStart: true });
    f.mode = spec.mode;
    for (const Q of patrons) if (!legacy || !Q.faithId) Q.faithId = f.id;
    if (spec.home && (!legacy || S.t === 2025 || spec.peoples)) for (const c of home) addPresence(c, f, spec.home);
    for (const [c, share] of [[holy, 0.20], ...sites]) {
      addPresence(c, f, share - (worship.get(c)?.get(f.id) || 0));
    }
    f.seat = members(f)[0]?.id || null;
    f.cells = 0; f.pop = 0;
    for (const [c, row] of worship) if (row.has(f.id)) { f.cells++; f.pop += F.pop[c] * row.get(f.id); }
  }
  function judeanMovement(dtY) {
    if (S.scenario !== '1ce' || emergence !== 'pending') return;
    const year = 2026 - S.t;
    if (year < 30) return;
    if (year - dtY >= 40) { emergence = 'expired'; return; }
    const jewish = faiths.find(f => liveF(f) && f.mode === 'diaspora' && f.n === 'Judaism');
    const c = jewish?.holy;
    if (!(F.pop[c] > 0 && worship.get(c)?.get(jewish.id) >= 0.05)) {
      if (year >= 40) emergence = 'expired';
      return;
    }
    const P = by(F.own[c]);
    const f = makeFaith({ n: 'Christianity', fixedName: true, kind: 'universal', mode: 'mission',
      bk: 'mystery', born: 2026 - Math.min(year, 39), by: P?.id || null, byName: P?.name || 'Judaea',
      holy: c, holyName: 'Jerusalem', see: c, seat: null, cells: 1, pop: F.pop[c] * 0.004 });
    emergence = 'founded';
    addPresence(c, f, 0.004);
    ST.chron(P, T('Followers of Jesus form a community within Jewish Jerusalem.'), { world: true, big: true });
    ST.ext.event('faithFounded', { f, P, kind: f.kind });
  }
  // Grow existing communities before applying new contacts. A new outpost cannot relay its faith in the same tick.
  function spreadWorship(dtY) {
    const contacts = [];
    for (const [c, row] of worship) {
      if (!(F.pop[c] > 0)) { worship.delete(c); continue; }
      const P = by(F.own[c]);
      for (const [id, share] of row) {
        const f = fOf(id), profile = profiles[f.mode], patron = P?.faithId === id;
        const policy = P?.policy.faithPolicy;
        const growth = profile.growth * (policy === 'atheist' ? 0.4 : patron ? 1.4 : policy === 'pluralist' ? 1.1 : 1);
        addPresence(c, f, share * (1 - share) * (1 - Math.exp(-growth * dtY)));
        const reach = Math.min(1, 0.45 + share);
        if (profile.contact && rnd() < 1 - Math.exp(-dtY * profile.contact * reach)) {
          const neighbors = [];
          for (let i = 0; i < 8; i++) {
            const j = W.nb[c * 8 + i]; if (j < 0) break;
            if (F.pop[j] > 0 && (!profile.plural || profile.trade || F.own[j] === F.own[c])) neighbors.push(j);
          }
          if (neighbors.length) contacts.push([neighbors[Math.floor(rnd() * neighbors.length)], f]);
        }
        if (P && profile.trade && rnd() < 1 - Math.exp(-dtY * profile.trade * reach)) {
          // A congregation reaches its regional centre, then the towns of actual trading partners.
          const routes = P.trade.map(t => by(t.id)).filter(live);
          const target = c === P.cap && routes.length ? routes[Math.floor(rnd() * routes.length)].cap : P.cap;
          if (target !== c) contacts.push([target, f]);
        }
      }
    }
    for (const [c, f] of contacts) addPresence(c, f, 0.008);
  }
  const fidA = () => fid || (fid = new Int16Array(F.own.length));
  const fOf = id => id ? byF.get(id) || null : null;
  const liveF = f => !!f && f.died == null;
  const nameF = f => f ? (f.fixedName ? T(f.n) : T(KIND_N[f.kind] || '{n} faith', { n: ST.zhN(f.n) })) : T('no organised faith'); // fixedName: a real faith's own name (historical starts)
  const rbkOf = P => { if (!P) return null; if (P.belOv) return P.belOv; const R = S.deme(P.deme); return R && R.belief || null; };
  const isTheo = P => !!P && (P.gov === 'theocracy' || P.govForm === 'theocracy' || P.government === 'theocracy' || (P.gv && P.gv.form === 'theocracy'));
  const authOf = P => P && P.faithAuth && S.t > P.faithAuth.t ? P.faithAuth : null; // active grant or excommunication
  const memberOf = (P, f) => live(P) && f && P.faithId === f.id;
  const members = f => ST.alive().filter(P => P.faithId === f.id);
  const hsl = (h, s, l) => { const a = s * Math.min(l, 1 - l), k = n => (n + h * 12) % 12, f = n => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1)); return [Math.round(255 * f(0)), Math.round(255 * f(8)), Math.round(255 * f(4))]; };

  // ---- the faiths of a realm's subjects (cached per state tick) ----
  // { tot, by: Map(fid → pop), folk (pop of the official tradition with no organised faith), off (pop of the official tradition) }
  const statC = new Map();
  function statOf(P) {
    const k = statC.get(P.id); if (k && k.n === tickN) return k;
    const A = fidA(), fc = F.faithC, pop = F.pop, rb = BI[rbkOf(P) || 'none'] || 0, m = new Map();
    let tot = 0, folk = 0, off = 0;
    for (const c of P.cl) { const v = pop[c]; if (!(v > 0)) continue; tot += v; const f = A[c]; if (f) m.set(f, (m.get(f) || 0) + v); if (rb && fc[c] === rb) { off += v; if (!f) folk += v; } }
    for (const c of P.cl) {
      const row = worship.get(c);
      if (row) for (const [id, share] of row) m.set(id, (m.get(id) || 0) + pop[c] * share);
    }
    const o = { n: tickN, tot, by: m, folk, off };
    statC.set(P.id, o); return o;
  }
  const shareIn = (P, f) => { if (!f) return 0; const s = statOf(P); return s.tot ? (s.by.get(f.id) || 0) / s.tot : 0; };

  // ---- founding ----
  function personName(P) { const R = S.deme(P.deme); let n = null; try { n = typeof Lang !== 'undefined' && R ? Lang.name(R, 'person') : null; } catch (e) {} return n || P.base; }
  function placeName(P, c) { const s = P.seats && P.seats.find(x => x.c === c); if (c === P.cap) return P.capName; if (s) return s.name; const R = S.deme(P.deme); let n = null; try { n = typeof Lang !== 'undefined' && R ? Lang.name(R, 'city') : null; } catch (e) {} return n || P.capName; }
  function docFor(kind, bk, parent) {
    const j = () => (rnd() - 0.5) * 0.2;
    const d = parent ? { u: parent.doc.u + 2.5 * j(), h: parent.doc.h + 2.5 * j(), m: parent.doc.m + 2.5 * j(), o: parent.doc.o + 0.1 + j() }
      : kind === 'cult' ? { u: 0.15 + j(), h: 0.6 + j(), m: 0.4 + j(), o: 0.4 + j() }
      : kind === 'universal' ? { u: 0.75 + j(), h: 0.5 + j(), m: 0.3 + j(), o: 0.5 + j() }
      : { u: 0.8 + j(), h: 0.3 + j(), m: 0.4 + j(), o: 0.6 + j() };
    if (!parent) { if (bk === 'warrior') d.m += 0.25; if (bk === 'mystery') d.u += 0.15; if (bk === 'skygods') d.h += 0.15; if (bk === 'ancestors') d.u -= 0.1; }
    for (const k in d) d[k] = clamp(d[k], 0.05, 0.95);
    return d;
  }
  function makeFaith(o) {
    const f = Object.assign({ id: nextF++, parent: null, born: S.t, died: null, seat: null, seeLost: null, sch: 0, conv: 0, lost: null, lostTo: null, peak: 0 }, o);
    if (!f.doc) f.doc = docFor(f.kind, f.bk, fOf(f.parent));
    if (faiths.some(g => g.n === f.n && g.kind === f.kind)) f.n = f.holyName && !faiths.some(g => g.n === f.holyName && g.kind === f.kind) ? f.holyName : f.n + (f.holyName ? f.holyName.slice(0, 3).toLowerCase() : f.id); // two faiths never share a name
    if (!f.col) { const p = fOf(f.parent); f.col = p ? hsl(((rgbHue(p.col) + 0.08 + 0.1 * rnd()) % 1), 0.6, 0.5) : hsl(rnd(), 0.65, 0.5); }
    styleHistorical(f);
    faiths.push(f); byF.set(f.id, f);
    return f;
  }
  function rgbHue([r, g, b]) { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; if (!d) return 0; const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return ((h / 6) + 1) % 1; }
  // a state codifies its cult, or a religion of salvation takes shape at its court
  function found(P, kind, holy) {
    const bk = rbkOf(P); if (!bk || bk === 'none') return null;
    const f = makeFaith({ kind, bk, n: kind === 'cult' ? P.capName : kind === 'universal' ? placeName(P, holy) : personName(P), by: P.id, byName: P.name, holy, holyName: placeName(P, holy), see: P.cap, seat: P.id });
    if (kind === 'universal') f.n = personName(P);
    const A = fidA(), rb = BI[bk];
    if (S.scenario === '1ce') {
      f.mode = kind === 'cult' ? 'civic' : 'mission';
      addPresence(holy, f, 0.08);
    } else for (const c of P.cl) if (F.faithC[c] === rb && !A[c]) A[c] = f.id;
    P.faithId = f.id; f.peak = 1;
    const v = { p: ST.the(P), f: nameF(f), c: ST.zhN(f.holyName), b: T(Bel(bk) ? Bel(bk).n : bk) };
    ST.chron(P, kind === 'cult' ? T('The priests of {p} write down its rites and gods: the {f} is born, with {c} as its holy city.', v)
      : T('A religion of salvation for all peoples takes shape in {p}: the {f}, with its holy city at {c}.', v), { icon: '🕍', key: P.id === E.playerId, big: kind === 'universal', world: kind === 'universal', quiet: kind === 'cult' && P.id !== E.playerId });
    ST.ext.event('faithFounded', { f, P, kind });
    return f;
  }
  // a prophet at a crowded, troubled crossroads: the faith begins as a few provinces around its holy site
  function prophet(P) {
    const A = fidA(); let best = -1, bv = -1;
    for (const c of P.cl) { const v = F.pop[c] * (0.5 + rnd()); if (v > bv) { bv = v; best = c; } }
    if (best < 0) return null;
    let bk = BK[F.faithC[best]] || 'none'; if (bk === 'none' || bk === 'animism') bk = 'mystery';
    const f = makeFaith({ kind: 'prophet', bk, n: personName(P), by: P.id, byName: P.name, holy: best, holyName: placeName(P, best), see: best, seat: null });
    const ring = [best]; for (let m = 0; m < 8; m++) { const j = W.nb[best * 8 + m]; if (j < 0) break; if (F.own[j] === P.id && rnd() < 0.7) ring.push(j); }
    if (S.scenario === '1ce') { f.mode = 'mission'; addPresence(best, f, 0.012); }
    else for (const c of ring) { F.faithC[c] = BI[bk]; A[c] = f.id; }
    ST.chron(P, T('A prophet, {n}, preaches in {c} in the land of {p}: the {f} wins its first followers.', { n: ST.zhN(f.n), c: ST.zhN(f.holyName), p: ST.the(P), f: nameF(f) }), { icon: '✨', big: true, world: true, key: P.id === E.playerId });
    ST.ext.event('faithFounded', { f, P, kind: 'prophet' });
    if (!f.mode && P.id !== E.playerId && rnd() < 0.3 + 0.3 * (1 - P.legit)) convertHouse(P, f, 'prophet');
    return f;
  }

  // ---- a ruling house changes faith ----
  function convertHouse(P, f, why) {
    if (!live(P) || !liveF(f) || P.faithId === f.id) return;
    const R = S.deme(P.deme), old = fOf(P.faithId), oldShare = old ? shareIn(P, old) : 0;
    P.faithId = f.id; P.belOv = f.mode || R && R.belief === f.bk ? null : f.bk; P.faithDrift = 0; P.faithAuth = null; P.faithT = S.t;
    P.legit = clamp(P.legit - 0.1 * oldShare, 0.02, 1); // the old faithful resent it
    const A = fidA(), rb = BI[f.bk]; if (!f.mode) for (const c of P.cl) if (F.faithC[c] === rb && !A[c]) A[c] = f.id;
    const v = { p: ST.the(P), f: nameF(f), o: old ? nameF(old) : T(Bel(R && R.belief) ? Bel(R.belief).n.toLowerCase() : 'the old gods') };
    ST.chron(P, f.mode ? T('The court of {p} gives its patronage to {f}.', v) : why === 'paid' ? T('The court of {p} accepts the {f}; priests of the {o} mutter in the temples.', v)
      : why === 'court' ? T('Missionaries win the court: the ruler of {p} is baptised into the {f}.', v)
      : T('The ruler of {p} embraces the {f}, turning from the {o}.', v), { icon: '🕯', key: P.id === E.playerId, quiet: P.id !== E.playerId && P.kind !== 'empire', big: P.kind === 'empire' });
    ST.ext.event('conversion', { P, from: old, to: f, why });
  }

  // ---- schism: a member state breaks with the centre and takes its church with it ----
  function schism(f, M, why) {
    const seat = by(f.seat);
    const g = makeFaith({ kind: 'schism', parent: f.id, bk: f.bk, n: M.base, by: M.id, byName: M.name, holy: f.holy, holyName: f.holyName, see: M.cap, seat: M.id });
    const A = fidA(), fol = [M];
    if (f.mode) g.mode = f.mode;
    for (const N of members(f)) if (N !== M && N.id !== f.seat && N.faithId === f.id && (N.overlord === M.id || (strain(N, f) > 0.7 && ST.d2deg(N.cap, M.cap) < ST.d2deg(N.cap, f.see) && rnd() < 0.5))) fol.push(N);
    for (const N of fol) { for (const c of N.cl) if (A[c] === f.id) A[c] = g.id; N.faithId = g.id; N.faithDrift = 0; N.faithAuth = null; N.faithT = S.t; }
    if (f.mode) for (const N of fol) for (const c of N.cl) {
      const row = worship.get(c), share = row?.get(f.id) || 0;
      if (share) { row.set(f.id, share * 0.3); addPresence(c, g, share * 0.7); }
    }
    f.sch++; g.peak = fol.length;
    if (seat && ST.memory) for (const N of fol) { ST.memory.addGrievance(seat.id, N.id, 0.25, 'schism'); ST.memory.addGrievance(N.id, seat.id, 0.15, 'schism'); ST.memory.addRivalry(seat.id, N.id, 0.15); }
    const v = { p: ST.the(M), f: nameF(f), g: nameF(g), n: fol.length - 1 };
    ST.chron(M, why === 'paid' ? T('{p} breaks with the {f} and proclaims a church of its own: the {g}.', v)
      : fol.length > 1 ? T('Schism: {p} and {n} other realms break with the {f} and form the {g}.', v) : T('Schism: {p} breaks with the {f}; its clergy form the {g}.', v), { icon: '⛪', big: true, world: fol.length > 1 || M.kind === 'empire', key: fol.some(N => N.id === E.playerId) });
    ST.ext.event('schism', { f, g, P: M, followers: fol });
    return g;
  }
  // how far a member state has drifted from its faith's centre (0 … ~2.5)
  function strain(M, f) {
    const seat = by(f.seat); if (!seat || seat === M) return 0;
    const d = ST.d2deg(M.cap, f.see), a = authOf(M);
    return 0.4 * Math.min(1.5, d / 30) + (ST.atWar(M.id, seat.id) ? 0.5 : 0) + (a && a.k === 'exc' ? 0.8 : a && a.k === 'grant' ? -0.3 : 0)
      + (ST.memory ? 0.3 * Math.min(1, ST.memory.grievance(M.id, seat.id)) : 0) + 0.5 * (M.faithDrift || 0) + 0.3 * clamp(M.pop / Math.max(1, seat.pop), 0, 1.5) - 0.4 * f.doc.h;
  }

  // ---- per tick: cells follow the core's traditions; realms' churches organise their converts ----
  let pfA = new Int32Array(64), rrA = new Float32Array(64), meA = new Float64Array(64), seA = new Float64Array(64), toA = new Float64Array(64);
  function sync(dtY) {
    const A = fidA(), fc = F.faithC, own = F.own, leg = F.leg, pop = F.pop, li = W.landIdx;
    const fbk = new Int8Array(nextF + 1).fill(-1); for (const f of faiths) if (f.died == null) fbk[f.id] = BI[f.bk] || 0;
    if (pfA.length <= E.nextId) { const n = E.nextId * 2; pfA = new Int32Array(n); rrA = new Float32Array(n); meA = new Float64Array(n); seA = new Float64Array(n); toA = new Float64Array(n); }
    const L = ST.alive(); pfA.fill(0); let sectM = null;
    for (const P of L) { const f = fOf(P.faithId); meA[P.id] = seA[P.id] = toA[P.id] = 0; if (!liveF(f)) continue; pfA[P.id] = f.id; const pol = P.policy; rrA[P.id] = (pol.religion === 'cult' ? 0.004 : pol.religion === 'syncretic' ? 0.0022 : 0.0006) * (0.5 + clamp(pol.budget.temples / 0.2, 0, 2)) * (1 + 0.5 * f.doc.o) * dtY; }
    for (let q = 0; q < li.length; q++) {
      const c = li[q]; let f = A[c];
      if (f && fbk[f] !== fc[c]) { A[c] = 0; f = 0; } // the core converted the cell (or the faith is gone): its church loses it
      const o = own[c]; if (!o) continue;
      const pf = pfA[o]; if (!pf || byF.get(pf)?.mode) continue;
      const v = pop[c]; toA[o] += v;
      if (f === pf) { meA[o] += v; continue; }
      if (fbk[pf] !== fc[c]) continue; // another tradition altogether: the core's business
      if (!f) { A[c] = pf; meA[o] += v; continue; } // the realm's church organises its new converts
      if (rnd() < rrA[o] * leg[c]) { A[c] = pf; meA[o] += v; continue; } // a rival church of the same tradition loses ground slowly
      seA[o] += v; const k = o * 65536 + f; (sectM || (sectM = new Map())).set(k, (sectM.get(k) || 0) + v);
    }
    const top = new Map(); if (sectM) for (const [k, v] of sectM) { const o = Math.floor(k / 65536), t = top.get(o); if (!t || v > t[1]) top.set(o, [k - o * 65536, v]); }
    for (const P of L) { const t = toA[P.id]; P.fMix = pfA[P.id] && t ? { sect: seA[P.id] / t, top: top.has(P.id) ? top.get(P.id)[0] : 0, me: meA[P.id] / t } : null; }
  }

  // ---- the slow tick: membership, seats, holy cities, doctrine, founding, schisms, missions, conversions, authority ----
  function slow(dtY) {
    const L = ST.alive(), A = fidA();
    // official faith of each realm: keep it while its tradition is the realm's; else the organised faith most of its people share
    for (const P of L) {
      if (neutralCourt(P)) continue;
      const rbk = rbkOf(P), f = fOf(P.faithId);
      if (P.belOv) { const R = S.deme(P.deme); if (R && R.belief === P.belOv) P.belOv = null; }
      if (liveF(f) && (f.mode || f.bk === rbk)) continue;
      if (f && !liveF(f)) P.faithId = 0;
      if (f && liveF(f) && f.bk !== rbk) P.faithId = 0;
      const st = statOf(P); let best = 0, bv = 0; for (const [g, v] of st.by) { const G = fOf(g); if (liveF(G) && !G.mode && G.bk === rbk && v > bv) { bv = v; best = g; } }
      if (best && bv > 0.15 * st.tot) P.faithId = best;
    }
    // counts per faith
    const cells = new Int32Array(nextF + 1), popF = new Float64Array(nextF + 1);
    const mem = new Map(); for (const P of L) if (P.faithId) { const a = mem.get(P.faithId); if (a) a.push(P); else mem.set(P.faithId, [P]); }
    const headless = new Map(); for (const f of faiths) if (f.died == null && !mem.has(f.id)) headless.set(f.id, []);
    for (const c of W.landIdx) { const f = A[c]; if (f) { cells[f]++; popF[f] += F.pop[c]; const h = headless.get(f); if (h) h.push(c); } }
    for (const [c, row] of worship) for (const [id, share] of row) if (F.pop[c] > 0 && share > 0) {
      cells[id]++; popF[id] += F.pop[c] * share;
    }
    for (const f of faiths) {
      if (f.died != null) continue;
      const M = mem.get(f.id) || [];
      f.cells = cells[f.id]; f.pop = popF[f.id]; f.peak = Math.max(f.peak || 0, M.length);
      if (!M.length && !f.cells) { f.died = S.t; f.seat = null; ST.chron(null, T('The {f} has no followers left: its rites are forgotten.', { f: nameF(f) }), { world: true, icon: '🕯', quiet: true }); continue; }
      if (f.mode !== 'customary') seatOf(f, M);
      if (!f.mode) { holyCity(f, M); drift(f, M, dtY); }
    }
    for (const P of L) {
      if (P.kind === 'nomad') continue;
      // drift from the centre accumulates with distance and time
      const f = fOf(P.faithId);
      if (f && f.seat && f.seat !== P.id) P.faithDrift = Math.min(2, (P.faithDrift || 0) + dtY / 1000 * (0.3 + Math.min(1.5, ST.d2deg(P.cap, f.see) / 30)));
      // the holy-city keeper
      if (f && F.own[f.holy] === P.id) { if (P.faithKeep == null) P.faithKeep = S.t; } else P.faithKeep = null;
      if (P.faithConv) P.faithConv *= Math.exp(-dtY / 400);
      if (!neutralCourt(P)) foundings(P, dtY);
    }
    for (const f of faiths) if (f.died == null && !(f.mode && profiles[f.mode].plural)) { schisms(f, mem.get(f.id) || [], dtY); authority(f, mem.get(f.id) || []); if (!f.mode && headless.has(f.id)) preach(f, headless.get(f.id), dtY); }
    for (const P of L) if (P.kind !== 'nomad' && P.id !== E.playerId) { missions(P, dtY); courtConversion(P); }
    while (hw.length && hw[0].t - S.t > 400) hw.shift();
    seeded = true;
  }
  function seatOf(f, M) {
    const old = f.seat;
    const holder = by(F.own[f.see]);
    if (holder && memberOf(holder, f)) { f.seat = holder.id; f.seeLost = null; }
    else {
      if (f.seeLost == null) f.seeLost = S.t;
      const cur = by(f.seat), big = M.slice().sort((a, b) => b.pop - a.pop)[0] || null;
      f.seat = memberOf(cur, f) ? cur.id : big ? big.id : null;
      // in exile too long: the centre of authority moves to the protector's capital
      const P = by(f.seat); if (P && f.seeLost - S.t > EXILE_MOVE) { f.see = P.cap; f.seeLost = null; ST.chron(P, T('The see of the {f} moves to {c} in {p}.', { f: nameF(f), c: ST.zhN(P.capName), p: ST.the(P) }), { icon: '⛪', quiet: P.id !== E.playerId, key: P.id === E.playerId }); }
    }
    if (old !== f.seat && f.seat && seeded) { const P = by(f.seat); if (P && P.id === E.playerId) ST.chron(P, T('{p} becomes the centre of authority of the {f}.', { p: ST.the(P), f: nameF(f) }), { icon: '⛪', key: true }); }
  }
  // the holy city: its loss to another faith is felt in every member state
  // in other hands: held by a realm outside the faith's family (a mother or sister church sharing the holy city does not count)
  const infidel = (f, H) => !!H && H.faithId !== f.id && !(fOf(H.faithId) && rootOf(fOf(H.faithId)) === rootOf(f));
  function holyCity(f, M) {
    const o = F.own[f.holy], H = o ? by(o) : null, lostNow = infidel(f, H), was = f.holder;
    f.holder = o || 0;
    if (lostNow && f.lost == null) {
      f.lost = S.t; f.lostTo = H.id;
      if (ST.memory) for (const P of M) ST.memory.addGrievance(P.id, H.id, 0.2 + 0.35 * f.doc.m, 'holy city');
      const v = { c: ST.zhN(f.holyName), f: nameF(f), p: ST.the(H), n: M.length }, o2 = { icon: '🕌', big: M.length >= 2, world: M.length >= 2, key: M.some(P => P.id === E.playerId) || H.id === E.playerId };
      if (seeded && M.length) ST.chron(H, was === H.id ? (M.length > 1 ? T('{p}, keeper of the holy city {c}, has left the {f}: the faithful of {n} realms are aghast.', v) : T('{p}, keeper of the holy city {c}, has left the {f}: the faithful are aghast.', v))
        : M.length > 1 ? T('The holy city {c} of the {f} falls to {p}, of another faith: the faithful of {n} realms cry out.', v) : T('The holy city {c} of the {f} falls to {p}, of another faith: the faithful cry out.', v), o2);
    } else if (lostNow && f.lostTo !== H.id) f.lostTo = H.id;
    else if (!lostNow && f.lost != null) {
      f.lost = null; f.lostTo = null;
      if (seeded && H && H.faithId === f.id) ST.chron(H, T('{p} holds the holy city {c} of the {f} again.', { p: ST.the(H), c: ST.zhN(f.holyName), f: nameF(f) }), { icon: '🕌', big: M.length >= 2, key: H.id === E.playerId });
    }
  }
  // doctrine drifts like a language: a random walk, pushed by conditions
  function drift(f, M, dtY) {
    const s = 0.04 * Math.sqrt(dtY / 50), d = f.doc, seat = by(f.seat);
    d.u += s * (rnd() - 0.5) * 2 + (seat && seat.fx && seat.fx.salv > 0.5 ? 0.01 : 0);
    d.h += s * (rnd() - 0.5) * 2 + (seat && seat.kind === 'empire' ? 0.01 : 0) - (M.length > 4 ? 0.01 : 0) + (isTheo(seat) ? 0.015 : 0);
    d.m += s * (rnd() - 0.5) * 2 + (f.lost != null ? 0.03 : -0.005);
    d.o += s * (rnd() - 0.5) * 2 + (f.sch ? 0.005 : 0);
    for (const k in d) d[k] = clamp(d[k], 0.05, 0.95);
    // a state cult whose centre learns a religion of salvation opens itself to all peoples
    if (!f.fixedName && f.kind === 'cult' && seat && seat.fx && seat.fx.salv > 0.5 && rnd() < 0.15 * dtY / 50 && !univNear(f.holy)) {
      f.kind = 'universal'; d.u = clamp(d.u + 0.4, 0.05, 0.95);
      ST.chron(seat, T('The {old} becomes a religion of salvation open to every people: the {f}.', { old: T(KIND_N.cult, { n: ST.zhN(f.n) }), f: nameF(f) }), { icon: '🕍', big: true, world: true, key: seat.id === E.playerId });
    }
  }
  function foundings(P, dtY) {
    const k = dtY / 50, rbk = rbkOf(P);
    if (!rbk || rbk === 'none' || P.id === E.playerId) return; // the player founds a church with a paid act
    const st = statOf(P); if (!st.tot) return;
    const salv = P.fx ? P.fx.salv : 0, relLv = (() => { const R = S.deme(P.deme); return R ? R.techs.level('religion') : 0; })();
    if (!P.faithId) {
      // the church of a neighbour of the same tradition crosses the border
      let J = null; if (P.front) for (const o of P.front.keys()) { const Q = by(o), g = Q && fOf(Q.faithId); if (live(Q) && liveF(g) && !g.mode && g.bk === rbk && !ST.atWar(P.id, Q.id) && (!J || Q.pop > J.pop)) J = Q; }
      if (J && rnd() < 0.3 * k * (0.2 + fOf(J.faithId).doc.u)) { const g = fOf(J.faithId); P.faithId = g.id; ST.chron(P, T('The {f} takes root in {p}: its priests answer to {c}.', { f: nameF(g), p: ST.the(P), c: by(g.seat) ? ST.the(by(g.seat)) : ST.zhN(g.holyName) }), { icon: '🕍', quiet: true }); return; }
      const age = P.born - S.t, tmp = clamp(P.policy.budget.temples / 0.2, 0, 2);
      const cultOK = !J && P.cells >= 8 && age >= 100 && P.policy.religion !== 'tolerant' && st.folk >= 0.4 * st.tot;
      const univ = salv >= 0.5 && st.folk >= 0.3 * st.tot && !univNear(P.cap);
      const rate = (cultOK ? 0.03 * (0.5 + tmp) * (1 + relLv) : 0) + (univ ? 0.08 : 0);
      if (rnd() < rate * k) { found(P, univ ? 'universal' : 'cult', P.cap); return; }
    }
    // a prophet: a crowded realm in trouble, at a crossroads of trade, with organised religion
    const trouble = clamp((P.stress || 0) - 0.4, 0, 1.5) + clamp(P.shock || 0, 0, 1) + clamp(0.4 - P.legit, 0, 0.4);
    if (relLv >= 0.5 && P.cells >= 4 && trouble > 0 && rnd() < 0.006 * k * trouble * (1 + 2 * salv) * (1 + Math.min(3, P.trade.length) / 3)) prophet(P);
  }
  // a religion of salvation is rare: one takes shape only where none is preached within reach
  const univNear = c => faiths.some(f => f.died == null && f.kind !== 'cult' && ST.d2deg(f.holy, c) < 30);
  function schisms(f, M, dtY) {
    if (M.length < 2 || !f.seat) return;
    const k = dtY / 50;
    for (const P of M) {
      if (P.id === f.seat || P.faithId !== f.id || P.kind === 'nomad') continue;
      if (P.id === E.playerId) continue; // the player breaks away with a paid act
      const s = strain(P, f) + (M.length >= 4 ? 0.2 : 0);
      if (rnd() < k * clamp(0.04 * (s - 0.35) * (0.5 + f.doc.o), 0, 0.25)) { schism(f, P, 'strain'); return; }
    }
  }
  // the centre grants legitimacy to loyal members and casts out those who make war on it
  function authority(f, M) {
    const C = by(f.seat); if (!C || C.id === E.playerId || M.length < 2) return;
    const h = f.doc.h * (isTheo(C) ? 1.3 : 1);
    for (const P of M) {
      if (P === C || authOf(P)) continue;
      if (ST.atWar(C.id, P.id) && rnd() < 0.6 * h) excommunicate(C, P, f);
      else if (!ST.atWar(C.id, P.id) && (ST.memory ? ST.memory.grievance(C.id, P.id) < 0.2 : true) && rnd() < 0.12 * h) grant(C, P, f);
    }
  }
  function grant(C, P, f) { P.faithAuth = { k: 'grant', t: S.t - AUTH_YRS.grant, by: f.id, from: C.id }; P.faithDrift = Math.max(0, (P.faithDrift || 0) - 0.3); ST.chron(P, T('The {f} blesses the ruler of {p}: a crown from {c}.', { f: nameF(f), p: ST.the(P), c: ST.the(C) }), { icon: '🙏', quiet: P.id !== E.playerId && C.id !== E.playerId, key: P.id === E.playerId || C.id === E.playerId }); }
  function excommunicate(C, P, f) { P.faithAuth = { k: 'exc', t: S.t - AUTH_YRS.exc, by: f.id, from: C.id }; P.legit = clamp(P.legit - 0.05, 0.02, 1); ST.chron(P, T('Anathema: {c} casts the ruler of {p} out of the {f}.', { f: nameF(f), p: ST.the(P), c: ST.the(C) }), { icon: '🚫', big: P.kind === 'empire' || C.kind === 'empire', key: P.id === E.playerId || C.id === E.playerId }); }
  // preachers of a faith without a state behind it spread it from province to province
  function preach(f, own, dtY) {
    if (!own.length) return;
    const A = fidA(), rb = BI[f.bk], k = dtY / 50, cand = [];
    for (const c of own) for (let m = 0; m < 8; m++) { const j = W.nb[c * 8 + m]; if (j < 0) break; if (A[j] !== f.id && F.own[j] && F.pop[j] > 0) cand.push(j); }
    let n = 0; for (const j of cand) if (rnd() < 0.15 * k * f.doc.u * (0.4 + F.leg[j])) { F.faithC[j] = rb; A[j] = f.id; n++; }
    // a court won over from below
    if (n || f.cells > 3) for (const P of ST.alive()) if (P.id !== E.playerId && P.kind !== 'nomad' && rnd() < k * clamp(1.5 * (shareIn(P, f) - 0.25), 0, 0.5)) { convertHouse(P, f, 'below'); break; }
  }
  // missionaries over the border (AI); the player buys the same act (dipPlans)
  function missionTargets(P) {
    const f = fOf(P.faithId), out = []; if (!liveF(f) || !P.front) return out;
    for (const [o, n] of P.front) { const Q = by(o); if (!live(Q) || Q.faithId === f.id || Q.kind === 'nomad' && P.kind !== 'nomad') continue; out.push({ Q, n }); }
    for (const t of P.trade) { const Q = by(t.id); if (live(Q) && Q.faithId !== f.id && !P.front.has(t.id) && Q.kind !== 'nomad') out.push({ Q, n: 2 * t.v }); } // merchants carry preachers
    return out;
  }
  function mission(P, Q, f, power) {
    if (f.mode) {
      if (!profiles[f.mode].trade || !(F.pop[Q.cap] > 0)) return 0;
      addPresence(Q.cap, f, profiles[f.mode].contact * power);
      return 1;
    }
    const A = fidA(), rb = BI[f.bk], cand = [];
    const qf = fOf(Q.faithId), qStrict = qf ? (Q.policy.religion === 'cult' ? 0.35 : Q.policy.religion === 'syncretic' ? 0.6 : 0.85) : 1;
    for (const c of Q.cl) { if (A[c] === f.id) continue; let near = 0; for (let m = 0; m < 8; m++) { const j = W.nb[c * 8 + m]; if (j < 0) break; if (A[j] === f.id || F.own[j] === P.id) { near = 1; break; } } if (near) cand.push(c); }
    if (!cand.length) for (const c of Q.cl) if (A[c] !== f.id && F.pop[c] > 0) cand.push(c); // a far mission lands in the towns
    cand.sort((a, b) => F.pop[b] - F.pop[a]);
    let n = 0; const K = Math.round(2 + 6 * f.doc.u * power);
    for (const c of cand.slice(0, K * 3)) { if (n >= K) break; const rival = A[c] && A[c] === Q.faithId ? qStrict : 1; if (rnd() < 0.35 * (0.5 + f.doc.u) * (0.4 + F.leg[c]) * rival * power) { F.faithC[c] = rb; A[c] = f.id; n++; } }
    if (n) { P.faithConv = (P.faithConv || 0) + n; f.conv = (f.conv || 0) + n; }
    return n;
  }
  function missions(P, dtY) {
    const f = fOf(P.faithId); if (!liveF(f) || f.mode || f.doc.u < 0.3) return;
    if (rnd() > (dtY / 50) * (0.15 + 0.8 * f.doc.u) * clamp(P.policy.budget.temples / 0.2, 0.2, 2) * 0.6) return;
    const T0 = missionTargets(P); if (!T0.length) return;
    let tot = 0; const w = T0.map(x => { const v = x.n * (x.Q.faithId ? (fOf(x.Q.faithId).bk === f.bk ? 0.6 : 0.8) : 2); tot += v; return v; });
    let r = rnd() * tot, i = 0; while (i < w.length - 1 && (r -= w[i]) > 0) i++;
    const Q = T0[i].Q, n = mission(P, Q, f, 1);
    if (n) ST.chron(P, T('Missionaries of the {f} from {p} win {n} provinces of {q}.', { f: nameF(f), p: ST.the(P), q: ST.the(Q), n }), { icon: '📿', quiet: Q.id !== E.playerId, key: Q.id === E.playerId });
  }
  // a court converts when its subjects, its neighbours and the faith's prestige pull hard enough
  function courtConversion(P) {
    if (neutralCourt(P)) return;
    if (P.faithT != null && P.faithT - S.t < 150) return; // a court that just changed faith does not change again soon
    const own = fOf(P.faithId), st = statOf(P); if (!st.tot) return;
    const cand = new Map(); for (const [g, v] of st.by) if (g !== P.faithId) cand.set(g, v / st.tot);
    let nbT = 0; const nbP = new Map();
    if (P.front) for (const o of P.front.keys()) { const Q = by(o); if (!live(Q)) continue; nbT += Q.pop; if (Q.faithId && Q.faithId !== P.faithId) { nbP.set(Q.faithId, (nbP.get(Q.faithId) || 0) + Q.pop); if (!cand.has(Q.faithId)) cand.set(Q.faithId, 0); } }
    const ownSh = own ? shareIn(P, own) : st.folk / st.tot;
    let best = null, ba = 0;
    for (const [g, share] of cand) {
      const G = fOf(g); if (!liveF(G)) continue;
      if (share < (profiles[G.mode]?.adoption || 0.10)) continue;
      const nbS = nbT ? (nbP.get(g) || 0) / nbT : 0;
      const a = 1.6 * share + 0.5 * nbS * G.doc.u + (G.kind !== 'cult' ? 0.1 : -0.1) + (own && own.kind === 'cult' && G.kind !== 'cult' ? 0.1 : !own ? 0.05 : 0)
        - (own ? 0.35 : 0.2) * ownSh - (own ? 0.1 * own.doc.h : 0) - (P.faithAuth && P.faithAuth.k === 'grant' ? 0.15 : 0);
      if (a > ba) { ba = a; best = G; }
    }
    if (best && rnd() < clamp(0.3 * (ba - 0.05), 0, 0.3)) convertHouse(P, best, 'below');
  }

  // ---- terms in the core's pressures ----
  function legit(P, L) {
    const f = fOf(P.faithId); if (!liveF(f)) return;
    let hc = 0;
    if (F.own[f.holy] === P.id) hc = 0.05 + 0.05 * f.doc.h; // pilgrims and the prestige of the holy city
    else if (f.lost != null) hc = -0.03; // the shame of a holy city in other hands
    if (hc) L.holySite = hc;
    if (f.seat === P.id) L.faithSeat = 0.02 + 0.05 * f.doc.h * Math.min(1, (f.peak || 1) / 4) * (isTheo(P) ? 1.5 : 1);
    const a = authOf(P); if (a) { const g = fOf(a.by); L.faithAuth = a.k === 'grant' ? 0.04 + 0.06 * (g ? g.doc.h : 0.5) : -0.06 - 0.08 * (g ? g.doc.h : 0.5); }
  }
  function cohesion(P, C) { const x = P.fMix; if (x && x.sect > 0.05) C.sects = -0.15 * x.sect; }
  function tension(P, Tn) {
    const x = P.fMix, f = fOf(P.faithId); if (!x || x.sect < 0.08 || !f) return;
    const pol = P.policy.religion;
    Tn.sectarian = x.sect * (pol === 'cult' ? 1.2 : pol === 'syncretic' ? 0.7 : 0.35) * (0.5 + f.doc.o) * (P.fx ? P.fx.religious : 1);
  }
  function faultCells(P, fault, cells) { if (fault !== 'sectarian' || !P.fMix || !P.fMix.top) return; const A = fidA(), t = P.fMix.top, out = cells.filter(c => A[c] === t); return out.length ? out : undefined; }
  function faultText(P, Q, fault) { if (fault !== 'sectarian' || !P.fMix) return; return T('Sectarian strife: followers of the {f} break with {p} and found {q}.', { f: nameF(fOf(P.fMix.top)), p: ST.the(P), q: ST.the(Q) }); }
  function relation(P, Q) {
    const a = fOf(P.faithId), b = fOf(Q.faithId);
    if (!liveF(a) || !liveF(b)) return null;
    if (a === b) return 'same';
    if (a.mode || b.mode) return profiles[a.mode]?.plural || profiles[b.mode]?.plural ? null : rootOf(a) === rootOf(b) ? 'sect' : 'other';
    return a.bk === b.bk ? 'sect' : 'other';
  }
  function warParts(P, Q, parts) {
    const a = fOf(P.faithId), b = fOf(Q.faithId), r = relation(P, Q);
    if (r === 'same') { const ex = authOf(P), ey = authOf(Q); parts.faith = (ex && ex.k === 'exc') || (ey && ey.k === 'exc') ? 1.2 : 0.75 - 0.1 * a.doc.h; }
    else if (r === 'sect') parts.faith = 1.1 + 0.25 * a.doc.o + (a.parent === b.id || b.parent === a.id ? 0.1 : 0);
    else if (r === 'other') parts.faith = 1.15 + 0.35 * a.doc.m;
    else if (liveF(a) && !b) parts.faith = 1 + 0.15 * a.doc.m;
    if (liveF(a) && !a.mode && F.own[a.holy] === Q.id && infidel(a, Q)) parts.holyCity = 1.3 + 1.2 * a.doc.m; // they hold our holy city
    const e = authOf(Q); if (liveF(a) && e && e.k === 'exc' && e.by === a.id) parts.anathema = e.from === P.id ? 1.5 : 1.25; // the faithful turn on an outcast
  }
  const treatyRate = (v, A, B) => { const r = relation(A, B); return r === 'same' ? v * 1.3 : r === 'other' ? v * 0.85 : v; };

  // ---- events ----
  const on = {
    died({ P }) { for (const f of faiths) if (f.seat === P.id) f.seat = null; },
    founded({ P, parent }) {
      if (!parent) return;
      if (parent.policy.faithPolicy && setReligiousPolicy(P,parent.policy.faithPolicy,parent.faithId)) return;
      if (parent.belOv && parent.deme === P.deme) P.belOv = parent.belOv;
      const f = fOf(parent.faithId); if (liveF(f) && (f.mode ? worship.get(P.cap)?.get(f.id) >= 0.1 : f.bk === rbkOf(P))) P.faithId = f.id;
    },
    // a war to free the holy city is a holy war: co-religionists take up arms
    warStart({ w, A, B }) {
      const f = fOf(A.faithId); if (!liveF(f) || f.mode) return;
      const ex = authOf(B), crusade = f.seat === A.id && ex && ex.k === 'exc' && ex.by === f.id;
      const holyC = F.own[f.holy] === B.id && infidel(f, B), kin = !crusade && !holyC && f.doc.m >= 0.55 && infidel(f, B) && shareIn(B, f) >= 0.2; // the faithful under rival rule
      if (!crusade && !holyC && !kin) return;
      w.holy = f.id; w.crusade = !!crusade; w.kin = kin;
      const side = ST.sideOf(w, A.id) || 'a', AL = ST.alliances, joined = [];
      for (const M of members(f)) {
        if (M === A || ST.warHas(w, M.id) || M.overlord === B.id || B.overlord === M.id || ST.pact(M.id, B.id, 'peace') || M.kind === 'nomad') continue;
        const ex = authOf(M); if (ex && ex.k === 'exc') continue;
        const near = ST.d2deg(M.cap, f.holy) < 35 ? 1 : 0.4;
        if (rnd() > (0.2 + 0.6 * f.doc.m) * near * (kin ? 0.4 : 1) * (M.id === E.playerId ? 0 : 1)) continue;
        if (AL && typeof AL.joinWar === 'function') { try { AL.joinWar(w, M.id, side, 'faith'); } catch (e) { ST.sidesOf(w)[side].push(M.id); } }
        else ST.sidesOf(w)[side].push(M.id);
        joined.push(M);
      }
      hw.push({ t: S.t, f: f.id, a: A.id, b: B.id, s: ST.recog ? ST.recog.sphereOf(A) : 0, j: joined.length, won: null });
      if (kin) ST.chron(A, joined.length ? T('Holy war: {p} marches to deliver the faithful of the {f} under the rule of {q}; {n} realms join it.', { p: ST.the(A), f: nameF(f), q: ST.the(B), n: joined.length }) : T('Holy war: {p} marches to deliver the faithful of the {f} under the rule of {q}.', { p: ST.the(A), f: nameF(f), q: ST.the(B) }), { icon: '⚔', big: joined.length > 0, world: joined.length > 0, quiet: !joined.length && A.id !== E.playerId && B.id !== E.playerId, key: A.id === E.playerId || B.id === E.playerId || joined.some(M => M.id === E.playerId) });
      else if (crusade) ST.chron(A, joined.length ? T('Holy war: {p}, centre of the {f}, calls the faithful against the outcast ruler of {q}; {n} realms answer.', { p: ST.the(A), f: nameF(f), q: ST.the(B), n: joined.length }) : T('Holy war: {p}, centre of the {f}, marches against the outcast ruler of {q}.', { p: ST.the(A), f: nameF(f), q: ST.the(B) }), { icon: '⚔', big: true, world: joined.length > 0, key: A.id === E.playerId || B.id === E.playerId || joined.some(M => M.id === E.playerId) });
      else ST.chron(A, joined.length > 1 ? T('Holy war: {p} marches to free {c}, holy city of the {f}; {n} realms of the faith take up arms with it.', { p: ST.the(A), c: ST.zhN(f.holyName), f: nameF(f), n: joined.length })
        : joined.length ? T('Holy war: {p} marches to free {c}, holy city of the {f}; {q} takes up arms with it.', { p: ST.the(A), c: ST.zhN(f.holyName), f: nameF(f), q: ST.the(joined[0]) })
        : T('Holy war: {p} marches to free {c}, holy city of the {f}.', { p: ST.the(A), c: ST.zhN(f.holyName), f: nameF(f) }), { icon: '⚔', big: true, world: joined.length > 0, key: A.id === E.playerId || B.id === E.playerId || joined.some(M => M.id === E.playerId) });
    },
    warEnd({ w, winner }) {
      if (!w.holy) return;
      const f = fOf(w.holy), h = hw.find(x => x.f === w.holy && x.a === w.a && x.b === w.b && x.won === null);
      const freed = liveF(f) && (w.crusade || w.kin ? !!winner && ST.sideOf(w, winner.id) === 'a' : !!F.own[f.holy] && !!by(F.own[f.holy]) && by(F.own[f.holy]).faithId === f.id);
      if (h) h.won = !!freed;
      if (freed) for (const id of ST.sidesOf(w).a.concat(ST.sidesOf(w).b)) { const P = by(id); if (live(P) && P.faithId === f.id) P.faithHW = (P.faithHW || 0) + 1; }
    },
  };

  // ---- the player's paid acts ----
  function plans(P) {
    const out = []; if (P.kind === 'nomad' || neutralCourt(P)) return out;
    const f = fOf(P.faithId), rbk = rbkOf(P), st = statOf(P), R = S.deme(P.deme);
    const relLv = R ? R.techs.level('religion') : 0, tot = Math.max(1, st.tot);
    if (!liveF(f)) {
      const own = st.folk / tot, salv = P.fx ? P.fx.salv : 0;
      out.push({ act: 'found', arg: 'church', cost: ST.price(P, 16) * (1.7 - 1.2 * own) * (1.4 - 0.5 * relLv) * (salv >= 0.5 ? 0.8 : 1), reason: !rbk || rbk === 'none' ? T('your people hold no tradition to codify') : P.cells < 2 ? T('the realm is too small to keep a priesthood') : own < 0.15 ? T('too few of your subjects share your tradition') : null, kind: salv >= 0.5 ? 'universal' : 'cult' });
    } else if (!profiles[f.mode]?.plural && f.seat && f.seat !== P.id) {
      const s = strain(P, f);
      out.push({ act: 'found', arg: 'schism', cost: ST.price(P, 24) * clamp(2 - s, 0.5, 2.4) * (0.6 + f.doc.h), reason: null, kind: 'schism', strain: s });
    }
    // convert the court: to a faith many of your subjects or neighbours follow
    const opts = new Map();
    for (const [g, v] of st.by) if (g !== P.faithId && liveF(fOf(g)) && v > 0.05 * tot) opts.set(g, v / tot);
    if (P.front) for (const o of P.front.keys()) { const Q = by(o); if (live(Q) && Q.faithId && Q.faithId !== P.faithId && liveF(fOf(Q.faithId)) && !opts.has(Q.faithId)) opts.set(Q.faithId, 0); }
    const ownSh = liveF(f) ? shareIn(P, f) : st.folk / tot;
    for (const [id, v] of st.by) {
      const g = fOf(id);
      if (profiles[g?.mode]?.plural && v > 0) out.push({ act: 'sponsor', arg: id, name: nameF(g), cost: ST.price(P, 6) });
    }
    for (const [id, sh] of opts) if (fOf(id)?.mode && sh < profiles[fOf(id).mode].adoption) opts.delete(id);
    for (const [g, sh] of [...opts].sort((a, b) => b[1] - a[1]).slice(0, 3)) {
      const G = fOf(g);
      out.push({ act: 'convert', arg: g, cost: ST.price(P, 20) * Math.pow(1.7 - 1.5 * sh, 1.3) * (1 + 0.8 * ownSh) * (G.bk === (R && R.belief) ? 0.8 : 1.2), reason: null, share: sh, name: nameF(G) });
    }
    return out;
  }
  function act(P, a, pln) {
    if (a === 'found') {
      const f = fOf(P.faithId);
      if (pln.arg === 'schism' && liveF(f)) schism(f, P, 'paid');
      else found(P, (P.fx && P.fx.salv >= 0.5) ? 'universal' : 'cult', P.cap);
    } else if (a === 'convert') convertHouse(P, fOf(+pln.arg), 'paid');
    else if (a === 'sponsor') {
      const g = fOf(+pln.arg);
      addPresence(P.cap, g, 0.04);
      ST.chron(P, T('{p} sponsors public rites for {f}.', { p: ST.the(P), f: nameF(g) }), { key: true });
    }
  }
  function dipPlans(P, Q, add, ctx) {
    if (ctx.war) return;
    const f = fOf(P.faithId); if (!liveF(f)) return;
    if (Q.faithId !== f.id) {
      const d = ST.d2deg(P.cap, Q.cap), qf = fOf(Q.faithId), rival = qf ? (Q.policy.religion === 'cult' ? 1 : 0.6) * (0.5 + shareIn(Q, qf)) : 0.25;
      const far = !ctx.n && d > 25 && !P.trade.some(t => t.id === Q.id);
      const outreach = f.mode ? 'faiths.community' : 'faiths.mission';
      if (!f.mode || profiles[f.mode].trade) add(outreach, 7 * ctx.sz * (0.6 + d / 30) * (1.5 - (Q.legMean || 0)) * (0.6 + rival) / (0.4 + f.doc.u), ctx.cool || (far ? T('too far: missionaries need a shared border, a trade route or a short road') : null), { d });
      const sh = shareIn(Q, f), R = S.deme(Q.deme);
      const threshold = profiles[f.mode]?.adoption || 0.1;
      add('faiths.court', 14 * ctx.sz * Math.pow(clamp(1.6 - 2 * sh, 0.3, 1.6), 2) * (R && R.belief === f.bk ? 1 : 1.4) * (qf ? 1 + qf.doc.h : 1), ctx.cool || (sh < threshold ? T('Requires {n}% local participation', { n: Math.round(100 * threshold) }) : null), { share: sh });
    } else if (f.seat === P.id && !profiles[f.mode]?.plural) {
      const a = authOf(Q);
      add('faiths.grant', 5 * ctx.sz * (1.6 - f.doc.h), ctx.cool || (a ? T('they are already under a ruling of your see') : null));
      add('faiths.excommunicate', 8 * ctx.sz * (1.7 - f.doc.h) * Math.pow(clamp(ctx.sQ / ctx.sP, 0.5, 3), 0.5), ctx.cool || (a && a.k === 'exc' ? T('they are already cast out') : null));
    }
  }
  function dipAct(P, Q, a) {
    const f = fOf(P.faithId); if (!liveF(f)) return;
    if (a === 'faiths.community' && f.mode) {
      if (mission(P, Q, f, 1.6)) ST.chron(P, T('{p} supports a community of {f} in {q}.', { p: ST.the(P), f: nameF(f), q: ST.the(Q) }), { key: true });
      return;
    }
    if (a === 'faiths.mission') { const n = mission(P, Q, f, 1.6); ST.chron(P, n ? T('Missionaries of the {f} from {p} win {n} provinces of {q}.', { f: nameF(f), p: ST.the(P), q: ST.the(Q), n }) : T('The missionaries of {p} preach in {q}, but win no province.', { p: ST.the(P), q: ST.the(Q) }), { icon: '📿', key: true }); }
    else if (a === 'faiths.court') convertHouse(Q, f, 'court');
    else if (a === 'faiths.grant') grant(P, Q, f);
    else if (a === 'faiths.excommunicate') excommunicate(P, Q, f);
  }

  // ---- recognition ----
  if (ST.recog) {
    const R = ST.recog;
    R.destiny({ id: 'defender', n: 'defender of the faith', ic: '🛡', desc: 'won a holy war for its faith', score: P => (P.faithHW || 0) * (liveF(fOf(P.faithId)) ? 1 : 0.5) });
    R.destiny({ id: 'keeper', n: 'keeper of the holy city', ic: '🕌', desc: 'holds the holy city of its faith, and the pilgrims come', score: P => P.faithKeep == null ? 0 : (P.faithKeep - S.t) / 200 * Math.min(1, ST.alive().filter(Q => Q.faithId === P.faithId).length / 2) });
    R.destiny({ id: 'missionary', n: 'a missionary state', ic: '📿', desc: 'its missionaries carried the faith across its borders', score: P => (P.faithConv || 0) / 25 });
    R.destiny({ id: 'see', n: 'a holy see', ic: '⛪', desc: 'the centre of authority of a faith many realms share', score: P => { let b = 0; for (const f of faiths) if (f.died == null && f.seat === P.id) b = Math.max(b, ST.alive().filter(Q => Q.faithId === f.id).length / 3); return b; } });
    R.destiny({ id: 'prophetic', n: 'founder of a world religion', ic: '✨', desc: 'the faith born in this land is followed by many realms', score: P => { let b = 0; for (const f of faiths) if (f.died == null && f.by === P.id) b = Math.max(b, ST.alive().filter(Q => Q.faithId === f.id).length / 4); return b; } });
    R.era({ id: 'holywars', n: 'An age of holy wars', ic: '⚔', scope: 'sphere', hold: 0.5, minYrs: 80,
      score: c => hw.filter(x => x.s === c.id && x.t - S.t <= 150).length / 3,
      startText: c => T('An age of holy wars begins in {s}: realms march under the banners of their faiths.', { s: c.name }),
      endText: (c, r) => T('The age of holy wars in {s} burns out after {y} years.', { s: r.name, y: Math.round(r.from - r.to) }) });
    R.record({ id: 'faith', n: 'Largest faith', value: P => { let b = 0; for (const f of faiths) if (f.died == null && f.seat === P.id) b = Math.max(b, f.pop || 0); return b; }, fmt: v => ST.fmtN(v), min: 3e6, text: 'World record: {p} heads the largest faith the world has seen ({v} faithful).' });
  }

  // ---- UI ----
  const docTxt = f => [['u', 'missionary'], ['h', 'hierarchical'], ['m', 'militant'], ['o', 'orthodox']].filter(([k]) => f.doc[k] > 0.6).map(([, n]) => T(n)).join(', ') || T('tolerant and loose');
  // Conventional associations where available; adjacent traditions have distinct
  // map colours. Glyphs supplement the illustrated icons in the existing set.
  const historicalStyles = {
    'Armenian Apostolic Church':['#b46940','✚'], 'Coptic Orthodox Church':['#95608a','✚'],
    Daoism:['#5e9298','☯'], Sikhism:['#e99438','☬'], 'Vietnamese local traditions':['#879a57','✦'],
    'Chinese popular religion':['#c4584a','香'], 'African local traditions':['#9a8945','✦'],
    'Pacific local traditions':['#599ca3','✦'], 'Siberian local traditions':['#829a76','✦'],
    'Korean local traditions':['#797ca2','✦'], 'Ryukyuan traditions':['#937b9b','✦'],
    'Island Southeast Asian traditions':['#6c964f','✦'],
    Buddhism: ['#a74963','faith-buddhism'], Zoroastrianism: ['#d85c2c','faith-zoroastrianism'],
    'Vedic religion': ['#cb7535','faith-vedic'], Hinduism: ['#ef842f','faith-vedic'],
    'Catholic Church': ['#edcf73','faith-catholic'], Islam: ['#288757','faith-islam'],
    'Ethiopian Orthodox Tewahedo Church': ['#915e24','✚'], 'Orthodox Church': ['#86579d','☦'], 'Protestant churches': ['#946347','✝'],
    Judaism: ['#3879bf','✡'], Shinto: ['#ce4538','⛩'], 'Confucian tradition': ['#398b88','儒'],
    Christianity: ['#8466ad','✝'], 'Roman imperial cult': ['#994268','♛'],
    'Roman civic gods': ['#b07a52','🏛'], 'Greek civic cults': ['#5b9fbf','🏛'],
    'Cult of Isis': ['#2b9287','☥'], 'Brittonic local cults': ['#759346','🌿']
  };
  function styleHistorical(f) {
    const style = f.fixedName && Object.hasOwn(historicalStyles,f.n) && historicalStyles[f.n];
    if (style) f.col = [1,3,5].map(i => parseInt(style[0].slice(i,i+2),16));
  }
  function faithIcon(f) {
    const glyph = (f.fixedName && historicalStyles[f.n]?.[1]) || '🕯';
    return glyph.startsWith('faith-') ? `<span data-icon="${glyph}"></span> `
      : `<span aria-hidden="true">${glyph}</span> `;
  }
  const swatch = f => `<span class="sw mini" style="background:rgb(${f.col.join(',')})"></span> ${faithIcon(f)}`;
  function worshipHTML(P) {
    const st = statOf(P), esc = ST.uiKit.esc;
    const rows = [...st.by].filter(([id, v]) => fOf(id)?.mode && v > 0).sort((a,b) => b[1] - a[1]);
    const patron = fOf(P.faithId);
    if (!rows.length && !patron?.mode) return '';
    let h = `<div class="lbl">${T('Worship')}</div>`;
    const policy = arrangements[P.policy.faithPolicy];
    if (policy) h += `<div class="small">${DETm(T(policy[0]), patron && esc(nameF(patron)))}</div>`;
    else if (patron || S.scenario === '1ce') h += `<div class="small">${DETm(T('Court patronage'), esc(nameF(patron)))}</div>`;
    if (P.policy.faithPolicyNote) h += `<div class="small">${esc(T(P.policy.faithPolicyNote))}</div>`;
    for (const plural of [true, false]) {
      const group = rows.filter(([id]) => !!profiles[fOf(id).mode].plural === plural);
      if (!group.length) continue;
      h += `<div class="lbl">${T(plural ? 'Overlapping rites' : 'Local communities')}</div>`;
      for (const [id, v] of group) {
        const g = fOf(id), pct = 100 * v / st.tot;
        h += `<div class="small">${swatch(g)}${DETm(esc(nameF(g)), (pct < 0.1 ? '&lt;0.1' : pct.toFixed(1)) + '%', T(profiles[g.mode].label))}</div>`;
      }
    }
    return h;
  }
  function ovrSection(P, own) {
    const K = ST.uiKit, esc = K.esc, f = fOf(P.faithId);
    let h = `<div class="lbl" data-tip="${esc(T('An organised faith outlives the states that hold it: a holy city, a centre of authority, doctrines that drift, schisms. The realm\'s church organises the converts the state makes; missionaries carry it abroad.'))}">${T('Faith ⓘ')}</div>`;
    const local = worshipHTML(P);
    if (local) h = local;
    if (!liveF(f) && !local) h += `<div class="small m">${T(P.belOv === 'none' ? 'The state officially endorses atheism. Its peoples retain their own beliefs.' : 'No organised faith: the realm keeps the rites of its peoples.')}</div>`;
    else if (liveF(f) && !f.mode) {
      const seat = by(f.seat), H = by(F.own[f.holy]), a = authOf(P), n = ST.alive().filter(Q => Q.faithId === f.id).length;
      h += `<div class="small">${swatch(f)} ${DETm(`<b>${esc(nameF(f))}</b>`, esc(T(KIND_D[f.kind])), Bel(f.bk) && Bel(f.bk).ic + ' ' + esc(T(Bel(f.bk).n)))}</div>`;
      h += `<div class="small">${SEQm(T('{n} member realms', { n }), T('centre: {s}', { s: seat ? esc(seat.name) : T('none') }), T('holy city {c}', { c: esc(ST.zhN(f.holyName)) }) + (H ? (H.faithId === f.id ? (H === P ? ' ✓' : '') : ' — ' + T('held by {p}', { p: esc(H.name) })) : ''))}</div>`;
      h += `<div class="small m">${DETm(T('Doctrine: {d}', { d: docTxt(f) }), !!(f.parent && fOf(f.parent)) && T('broke from the {f}', { f: esc(nameF(fOf(f.parent))) }))}</div>`;
      if (a) h += `<div class="small">${a.k === 'grant' ? '🙏 ' + T('Blessed by the see until {t}', { t: K.when(a.t) }) : '🚫 ' + T('Excommunicated until {t}', { t: K.when(a.t) })}</div>`;
      if (f.seat && f.seat !== P.id) h += K.meter(T('Drift from the centre'), clamp(strain(P, f) / 2, 0, 1), 'war', T('Distance from the see, wars and grievances with the centre, excommunication and long separation. High drift makes a schism likely.'));
    }
    if (own) for (const p of ST.ext.plans(P).filter(x => x.mod === 'faiths')) {
      if (p.act === 'sponsor') h += K.tpButton(`data-xact="faiths:sponsor" data-arg="${p.arg}"`, T('Sponsor rites for {f}', { f: p.name }), p.cost, p.key, null, T('Support public worship in the capital.'));
      if (p.act === 'found') h += K.tpButton(`data-xact="faiths:found" data-arg="${p.arg}"`, p.arg === 'schism' ? T('⛪ Proclaim a church of your own') : T('🕍 Codify a state faith'), p.cost, p.key, p.reason,
        p.arg === 'schism' ? T('Break with the centre of your faith: your clergy answer to you. Cheap when you have drifted far from it.') : T('Write down the rites and gods of your people: an organised faith with your capital as its holy city. Cheap where most subjects share your tradition and religion is old.'));
      else if (p.act === 'convert') h += K.tpButton(`data-xact="faiths:convert" data-arg="${p.arg}"`, T('🕯 Convert the court to the {f}', { f: p.name }), p.cost, p.key, p.reason, fOf(p.arg)?.mode ? T('Court patronage helps local communities grow over time.') : T('Your ruling house adopts this faith; the state then converts its subjects to it. Cheap when many of your subjects already follow it; the old faithful resent it.'));
    }
    return h;
  }
  function subSection(P) {
    if (S.scenario === '1ce') return worshipHTML(P);
    const K = ST.uiKit, st = statOf(P); if (!st.tot) return '';
    const rows = [...st.by].filter(([, v]) => v > 0.02 * st.tot).sort((a, b) => b[1] - a[1]).slice(0, 5);
    if (!rows.length) return '';
    return `<div class="small">${T('Local faiths')} ${SEQm(rows.map(([g, v]) => { const G = fOf(g); return G ? swatch(G) + ' ' + K.esc(nameF(G)) + ' ' + K.pct(v / st.tot) : ''; }), P.fMix && P.fMix.sect > 0.08 && `<span class="war">${T('sectarian strife')}</span>`)}</div>`;
  }
  function worldHTML() {
    const K = ST.uiKit, esc = K.esc, when = K.when, L = faiths.filter(f => f.died == null).sort((a, b) => (b.pop || 0) - (a.pop || 0));
    let h = `<div class="lbl" data-tip="${esc(T('Organised faiths: their member realms, holy cities, centres of authority and schisms.'))}">${T('Faiths ⓘ')}</div>`;
    if (!L.length) return h + `<div class="small m">${T('No organised faith yet.')}</div>`;
    for (const f of L.filter((f, i) => i < 12 || f.fixedName)) {
      const M = ST.alive().filter(Q => Q.faithId === f.id), seat = by(f.seat), H = by(F.own[f.holy]), p = fOf(f.parent);
      if (f.mode) {
        h += `<div class="small">${swatch(f)}${DETm(`<b>${esc(nameF(f))}</b>`, T(profiles[f.mode].label), f.holyName && esc(T(f.holyName)), !f.predatesStart && when(f.born))}<br>${SEQm(DETm(T('Court patronage'), String(M.length)), T('Participation in {n} provinces', { n: f.cells || 0 }))}</div>`;
        continue;
      }
      h += `<div class="small">${swatch(f)} ${DETm(`<b>${esc(nameF(f))}</b>`, when(f.born), T('{n} realms', { n: M.length }), ST.fmtN(f.pop || 0), p && `<span class="m">${T('from the {f}', { f: esc(nameF(p)) })}</span>`)}<br><span class="m">${SEQm(T('holy city {c}', { c: esc(ST.zhN(f.holyName)) }) + (H && H.faithId !== f.id ? ' — ' + T('held by {p}', { p: esc(H.name) }) : ''), T('centre: {s}', { s: seat ? `<span data-pid="${seat.id}">${esc(seat.name)}</span>` : T('none') }), f.sch > 0 && T('{n} schisms', { n: f.sch }), docTxt(f))}</span></div>`;
    }
    const gone = faiths.filter(f => f.died != null).length; if (gone) h += `<div class="small m">${T('{n} faiths forgotten', { n: gone })}</div>`;
    const recent = hw.filter(x => x.t - S.t <= 300).slice(-5).reverse();
    for (const x of recent) { const f = fOf(x.f), A = by(x.a), B = by(x.b); if (f && A && B) h += `<div class="small m">⚔ ${SEQm(when(x.t), T('holy war of {a} on {b} for {c}', { a: esc(A.name), b: esc(B.name), c: esc(ST.zhN(f.holyName)) }))}${x.won === true ? ' ✓' : x.won === false ? ' ✗' : ''}</div>`; }
    return h;
  }
  function paint(data) {
    const A = fidA(), holy = new Set(); for (const f of faiths) if (f.died == null && f.holy >= 0) holy.add(f.holy);
    for (const c of W.landIdx) { const f = A[c]; if (!f) continue; const G = byF.get(f); if (!G) continue; const j = c * 4; data[j] = G.col[0]; data[j + 1] = G.col[1]; data[j + 2] = G.col[2]; data[j + 3] = F.own[c] ? 190 : 110; }
    for (const [c, row] of worship) {
      const f = fOf(leading(c, row)); if (!f) continue;
      data.set([...f.col, F.own[c] ? 190 : 110], c * 4);
    }
    for (const c of holy) { const j = c * 4; data[j] = 255; data[j + 1] = 250; data[j + 2] = 220; data[j + 3] = 255; }
  }
  function leading(c, row = worship.get(c)) {
    let id = fidA()[c], best = id ? 1 : 0;
    if (row) for (const [g, share] of row) if (share > best) { best = share; id = g; }
    return id;
  }
  // A small stripe at each capital leaves the local faith colour and holy site visible.
  function policyPixels(out, width, scale) {
    if (S.scenario !== '1950') return;
    for (const P of ST.alive()) {
      const entry = arrangements[P.policy.faithPolicy];
      if (!entry || P.cap < 0) continue;
      const rgb = [1,3,5].map(i => parseInt(entry[1].slice(i,i+2),16));
      const start = (Math.floor(P.cap/W.GW)*scale*width + (P.cap%W.GW)*scale)*4;
      for (let x=0; x<scale; x++) out.set([...rgb,255],start+x*4);
    }
  }
  function legend() {
    const L = faiths.filter(f => f.died == null).sort((a, b) => (b.pop || 0) - (a.pop || 0)).filter((f, i) => i < 8 || f.fixedName);
    const policies = S.scenario === '1950' ? `<div>${T('Capital stripe shows religious policy')}</div>` +
      Object.values(arrangements).map(([label,col]) => `<div class="cat"><span class="sw" style="background:${col}"></span>${T(label)}</div>`).join('') : '';
    return `<div>${T('Faiths')}</div>` + L.map(f => `<div class="cat"><span class="sw" style="background:rgb(${f.col.join(',')})"></span>${faithIcon(f)}${ST.uiKit.esc(nameF(f))}</div>`).join('') + `<div class="cat"><span class="sw" style="background:#fffadc"></span>${T('Holy city')}</div>` + policies;
  }
  function tip(c) { const f = fOf(fidA()[c]); if (!f) return ''; return DETm(ST.uiKit.esc(nameF(f)), f.holy === c && T('holy city')); }
  function relTags(P, Q) {
    const r = relation(P, Q), a = authOf(Q); let s = '';
    if (r === 'same') s = `<span class="tag" data-tip="${ST.uiKit.esc(T('Same faith: war between you is less likely and pacts come easier.'))}">${T('same faith')}</span>`;
    else if (r === 'sect') s = `<span class="tag war" data-tip="${ST.uiKit.esc(T('Rival churches of one tradition: heresy is hated more than unbelief.'))}">${T('rival church')}</span>`;
    else if (r === 'other') s = `<span class="tag war">${T('other faith')}</span>`;
    if (a && a.k === 'exc') s += ` <span class="tag war">${T('excommunicated')}</span>`;
    const f = fOf(P.faithId); if (liveF(f) && F.own[f.holy] === Q.id && infidel(f, Q)) s += ` <span class="tag war">${T('holds your holy city')}</span>`;
    return s;
  }

  // ---- registration ----
  ST.ext.register('faiths', {
    order: 30,
    faithOf: P => { const k = faithKey(P); return k == null ? null : 'f' + k; }, // read by identity (states-identity.js) for cultural spheres
    polFields: { faithId: 0, belOv: null, faithAuth: null, faithDrift: 0, faithConv: 0, faithHW: 0, faithKeep: null, faithT: null },
    transient: ['fMix'],
    aiPolicy(P, pol) {
      if (pol.faithPolicy) pol.religion = pol.faithPolicy === 'established' ? 'cult' : 'tolerant';
    },
    reset() { faiths = []; byF.clear(); worship.clear(); emergence = 'pending'; nextF = 1; hw = []; seeded = false; tickN = syncDt = 0; statC.clear(); if (fid) fid.fill(0); },
    serialize() { const A = fidA(), cells = []; for (const c of W.landIdx) if (A[c]) cells.push(c, A[c]); return { faiths, nextF, hw, seeded, cells, worship: Array.from(worship, ([c, row]) => [c, [...row]]), emergence, tickN, syncDt }; },
    deserialize(o) {
      worship.clear();
      if (!o) { for (const P of E.list) { P.faithId = 0; P.faithAuth = null; } o = {}; }
      faiths = Array.isArray(o.faiths) ? o.faiths : []; byF.clear(); for (const f of faiths) { styleHistorical(f); byF.set(f.id, f); }
      nextF = o.nextF || faiths.reduce((m, f) => Math.max(m, f.id + 1), 1); hw = o.hw || []; seeded = !!o.seeded;
      const A = fidA(); A.fill(0); const c = o.cells || []; for (let i = 0; i + 1 < c.length; i += 2) A[c[i]] = c[i + 1];
      tickN = o.tickN || 0; syncDt = o.syncDt || 0;
      emergence = o.emergence || (faiths.some(f => f.fixedName && f.n === 'Christianity') ? 'founded' : 2026 - S.t >= 40 ? 'expired' : 'pending');
      if (o.worship) for (const [cell, row] of o.worship) worship.set(cell, new Map(row));
      else if (S.scenario === '1ce') {
        HistoryStarts.seedClassicalFaiths(ST, W, true);
        for (const cell of W.landIdx) {
          const f = fOf(A[cell]);
          if (f?.mode) { addPresence(cell, f, 0.7 - (worship.get(cell)?.get(f.id) || 0)); A[cell] = 0; }
        }
      }
      statC.clear();
    },
    tick(dtY) {
      tickN++; syncDt += dtY;
      if (tickN % 2 === 0) { sync(syncDt); syncDt = 0; }
      if (worship.size) spreadWorship(dtY);
      judeanMovement(dtY);
    },
    slow, legit, cohesion, tension, faultCells, faultText, warParts, treatyRate, dipPlans, dipAct, plans, act, on,
    check() {
      const bad = [];
      for (const P of ST.alive()) { if (P.faithId && !byF.has(P.faithId)) bad.push(`P${P.id} faith ${P.faithId} missing`); if (P.belOv && BI[P.belOv] == null) bad.push(`P${P.id} bad belOv ${P.belOv}`); }
      for (const f of faiths) { for (const k in f.doc) if (!Number.isFinite(f.doc[k])) bad.push(`faith ${f.id} doc ${k} NaN`); if (f.seat && f.died == null && !live(by(f.seat))) bad.push(`faith ${f.id} seat ${f.seat} dead`); }
      const A = fidA(); for (const c of W.landIdx) if (A[c] >= nextF) { bad.push('cell faith id out of range'); break; }
      return bad;
    },
    debugSummary() {
      const L = faiths.filter(f => f.died == null), A = fidA(), cells = new Map(); for (const c of W.landIdx) if (A[c]) cells.set(A[c], (cells.get(A[c]) || 0) + 1);
      const mem = f => ST.alive().filter(P => P.faithId === f.id).length, kinds = {}; for (const f of L) kinds[f.kind] = (kinds[f.kind] || 0) + 1;
      const top = L.slice().sort((a, b) => (cells.get(b.id) || 0) - (cells.get(a.id) || 0)).slice(0, 3).map(f => `${f.n}/${f.kind}:${mem(f)}r/${cells.get(f.id) || 0}c`).join(' ');
      const conv = ST.alive().filter(P => P.belOv).length, exc = ST.alive().filter(P => authOf(P) && authOf(P).k === 'exc').length;
      return `missions ${faiths.reduce((n, f) => n + (f.conv || 0), 0)} cells; faiths ${L.length} alive (${Object.entries(kinds).map(([k, v]) => k + ':' + v).join(' ')}), ${faiths.length - L.length} gone; schisms ${faiths.filter(f => f.kind === 'schism').length}; holy wars ${hw.length}; ruled in another tradition ${conv}; excommunicated ${exc}; holy cities lost ${L.filter(f => f.lost != null).length}; top ${top || '-'}`;
    },
    ui: {
      tabs: [{ id: 'worship', label: 'Worship', html: ovrSection }],
      sections: [{ tab: 'ovr', html: ovrSection }, { tab: 'sub', html: subSection }, { tab: 'wld', html: worldHTML }],
      layers: [{ id: 'faiths', label: 'Faiths', paint, pixels:policyPixels, legend }],
      tip(c, layer) {
        const row = worship.get(c);
        const local = row ? SEQm([...row.keys()].map(id => ST.uiKit.esc(nameF(fOf(id))))) : tip(c);
        const P = layer === 'faiths' && by(F.own[c]);
        const policy = P && arrangements[P.policy.faithPolicy];
        if (!policy) return local;
        const note = c === P.cap && P.policy.faithPolicyNote;
        return SEQm(local, T(policy[0]), note && ST.uiKit.esc(T(note)));
      }, relTags,
      chips: { holySite: 'the holy city', holyCity: 'they hold our holy city', anathema: 'anathema from the see', faithSeat: 'centre of a faith', faithAuth: 'ruling of the see', sects: 'rival churches', sectarian: 'sectarian strife' },
      acts: {
        'faiths.community': ['Support a worshipping community', 'Help a small community establish itself at their capital.'],
        'faiths.mission': ['📿 Send missionaries', 'Preachers win provinces of theirs to your faith. Dear far away, in illegible land, and against a strict rival church.'],
        'faiths.court': ['🕯 Mission to their court', 'Win their ruling house to your faith. Cheap when many of their subjects already follow it.'],
        'faiths.grant': ['🙏 Bless their ruler', 'As centre of your faith, grant them legitimacy for some generations; their drift from your see eases.'],
        'faiths.excommunicate': ['🚫 Excommunicate', 'Cast their ruler out of the faith: their legitimacy falls and the faithful may turn on them. They may break away in schism.'],
      },
    },
  });

  // ---- API for other pillars ----
  ST.faiths = {
    of: P => faithKey(P), get: P => { const f = fOf(P && P.faithId); return liveF(f) ? f : null; }, faith: fOf, list: () => faiths.slice(), alive: () => faiths.filter(f => f.died == null), name: nameF, relation, members, strain,
    cellFaith: leading, presence: c => new Map(worship.get(c)), shareIn, seedWorship,
    holyCity: id => { const f = fOf(id); return f ? f.holy : -1; },
    // identity (fantasy 28): a cultural-sphere contribution: the faith a realm belongs to, as a sphere key and name
    sphere: P => { const f = fOf(P && P.faithId); return liveF(f) ? { id: 'faith:' + (f.parent && fOf(f.parent) ? rootOf(f).id : f.id), name: nameF(rootOf(f)), faith: f.id } : null; },
    convertHouse, found, schism, styleHistorical, historicalCommunity, addPresence, setReligiousPolicy, arrangements,
  };
  function rootOf(f) { let g = f, n = 0; while (g.parent && fOf(g.parent) && n++ < 20) g = fOf(g.parent); return g; }
  // a comparable key of a realm's faith: its organised faith's id, or (without one) 'b' + its tradition, so faithless realms of one tradition still match
  function faithKey(P) { if (!P) return null; const f = fOf(P.faithId); if (liveF(f)) return f.id; const b = rbkOf(P); return b ? 'b' + b : null; }
})();
