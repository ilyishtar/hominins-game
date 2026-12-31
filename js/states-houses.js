// =====================================================================
// P5 — dynastic houses and marriages (docs/state-phase-fantasies.md fantasies 4, 9, 17, 21 and the appanages of 25;
// docs/states-ext-api.md).
//  (a) Houses as actors spanning polities: a registry of ruling houses (founder, seat, cadet branches, the crowns they wear,
//      rulers, age) that survives conquests, partitions and unions. Cadet branches form on partible splits, appanages, failed
//      lines (a collateral line takes the throne), conquest dynasties and broken unions.
//  (b) Heirs: a small abstract pool per ruler (kinsmen, the heir's age and ability, how disputed the succession is). The core's
//      newRuler takes the heir through the heirOf hook. A line with no kinsman left fails at the king's death.
//  (c) Marriages between courts as a sparse pairwise pact that arises from peace, shared faith and alliance; it lowers war
//      pressure and eases treaties. When a married court's line fails, or its succession is contested, the other house gains
//      a claim to the throne (also a memory claim), and may inherit it (personal union) or fight for it (succession war).
//  (d) Personal unions: the junior realm keeps its own government but follows the senior's foreign policy (unionWith); it may
//      merge over time, or part at a later succession.
//  (e) Brother kingdoms: partible heirs' realms are one house: lower war pressure, but rival claims to each other's throne.
//  (f) Appanages: very large realms grant far provinces to cadet branches as a managed split (no war).
// Paid pushes: designate an heir, end a regency, grant an appanage; towards another court: a marriage, pressing a claim to
// its throne, uniting a junior crown. Priced by ST.price × how far the act runs against conditions.
// API: States.houses (see the bottom of the file and docs/states-ext-api.md).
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
  const rnd = () => Math.random();
  const by = id => ST.by(id), live = P => !!P && P.died === null;
  const key = (a, b) => a < b ? a + ':' + b : b + ':' + a;
  const zhN = n => ST.zhN ? ST.zhN(n) : n, zhR = n => ST.zhRuler ? ST.zhRuler(n) : n;
  const MAJ = 16;

  // ---- tuning ----
  const MAR_DECAY = 90;      // e-folding years of a marriage tie (a generation or two)
  const CLAIM_DECAY = 260;   // of a claim to a throne
  const MAR_RATE = 0.16;     // marriages per bordering pair per 50 years, before conditions
  const MAX_TIES = 4;        // a court rarely keeps more than a few live marriage ties

  // houses[id] = { id, name, br (branch label), brK ('seat' | 'ruler'), par (house id) | null, root, depth, how, from, to (extinct) | null,
  //   seat (cell), seatName, founder (polity id), crowns: [polity ids] (refreshed each slow tick), peak, rulers, ever: [polity ids] }
  // mar[pairKey] = { a, b, t (last wedding), n (weddings), w (tie strength 0–1), ha, hb (the houses that married) }
  // tcl = [{ h (house id), on (polity id), why: 'marriage' | 'brother' | 'union' | 'line', t, w }]: claims of a house to a throne
  let endCause = null;
  let houses = {}, nextH = 1, mar = {}, tcl = [], st = {}, seeded = false;
  const tIdx = new Map(), mIdx = new Map(); // numeric keys: house·2^20 + polity → claim; pair → marriage (rebuilt when the stores change)
  const nk = (a, b) => a * 1048576 + b, pk = (a, b) => a < b ? nk(a, b) : nk(b, a);
  // how ruling dynasties end (each entry of P.dynasties): [from, to, cause], for the lifetime distribution in debugSummary
  function recordEnd(d, cause) {
    if (!d || d.from == null) return;
    const L = st.spans || (st.spans = []); L.push([Math.round(d.from), Math.round(S.t), cause]); if (L.length > 4000) L.shift();
    if (st.t0 == null || d.from <= st.t0) { const b = st.ends || (st.ends = {}); b[cause] = (b[cause] || 0) + 1; }
  }
  const freshStats = () => ({ coups: 0, extinct: 0, elected: 0, seized: 0, interregna: 0, succ: 0, marriages: 0, unions: 0, unionWar: 0, merges: 0, splits: 0, swars: 0, appan: 0, fails: 0, cadets: 0, desig: 0, inheritBlocked: 0 });

  // ---------------- houses ----------------
  function newHouse(P, how, par, br, brK, from) {
    const H = { id: nextH++, name: P.dynasty.name, br: br || '', brK: brK || 'seat', par: par ? par.id : null, root: par ? par.root : 0, depth: par ? par.depth + 1 : 0,
      how: how || 'founded', from: from != null ? from : S.t, to: null, seat: P.cap, seatName: P.capName, founder: P.id, crowns: [P.id], peak: 1, rulers: 0, ever: [] };
    if (!H.root) H.root = H.id;
    houses[H.id] = H; if (par) st.cadets++; kc.clear(); hVer++;
    return H;
  }
  function setHouse(P, H) {
    if (P.houseId === H.id) return;
    P.houseId = H.id; hVer++; (P.hsHist = P.hsHist || []).push([H.id, S.t]); if (P.hsHist.length > 24) P.hsHist.shift();
    if (!H.ever.includes(P.id)) { H.ever.push(P.id); if (H.ever.length > 16) H.ever.shift(); }
    if (!H.crowns.includes(P.id)) H.crowns.push(P.id);
    H.to = null;
  }
  const houseOf = P => P && P.houseId ? houses[P.houseId] || null : null;
  const rootOf = H => H ? houses[H.root] || H : null;
  // the house record a polity's dynasty belongs to; creates one when the dynasty changed by a path without an event (or on an older save)
  function ensureHouse(P) {
    const D = P.dynasty; if (!D) return null;
    const H = houseOf(P); if (H && H.name === D.name) return H;
    let par = null;
    const sib = P.sibling ? by(P.sibling) : null, sh = houseOf(sib);
    if (sh && sib.dynasty && sib.dynasty.name === D.name) par = sh;
    else if (H && D.how === 'usurped') par = null;
    else { // the same name rules elsewhere: the same house (e.g. an older save with brother kingdoms)
      for (const Q of ST.alive()) { const h = houseOf(Q); if (Q !== P && h && h.name === D.name) { par = h; break; } }
    }
    const N = par && !P.sibling && par.name === D.name && D.how !== 'usurped' ? par : newHouse(P, D.how === 'rebellion' ? 'founded' : D.how, par, par ? P.capName : '', 'seat', D.from);
    setHouse(P, N);
    return N;
  }
  // living polities ruled by a house (refreshed each slow tick) and its head: the largest of them
  function head(h) { const H = houses[h]; if (!H) return null; let best = null; for (const id of H.crowns) { const P = by(id); if (live(P) && P.houseId === h && (!best || P.pop > best.pop)) best = P; } return best; }
  // kin: branches of one house count as one while they are young (a collateral line is always the same house); after ~250 years
  // cadet branches have grown into houses of their own (H.root still keeps the genealogy, for the house's age)
  const KIN_YRS = 250, kc = new Map();
  function kr(H) { if (!H) return 0; let r = kc.get(H.id); if (r) return r; let x = H; for (let i = 0; i < 30 && x.par && houses[x.par] && (x.how === 'collateral' || x.from - S.t < KIN_YRS); i++) x = houses[x.par]; kc.set(H.id, x.id); return x.id; }
  const kin = (P, Q) => { const a = houseOf(P), b = houseOf(Q); return !!a && !!b && kr(a) === kr(b); };
  const label = H => !H ? '?' : H.br ? T('the {d} house ({b} line)', { d: zhN(H.name), b: H.brK === 'ruler' ? zhR(H.br) : zhN(H.br) }) : T('the {d} house', { d: zhN(H.name) });
  const houseAge = H => H ? H.from - S.t : 0;
  // all crowns of one root house (the house and its cadet branches)
  // the crowns of a kin group (kr id). One pass groups every living crown; the index holds while the houses, the living states
  // and the tick stay the same (hVer is bumped wherever a crown changes house or the kin cache is cleared). Callers must not modify it.
  let hVer = 0, rcIdx = null, rcKey = -1, rcAl = null, rcT = null;
  function rootCrowns(kid) {
    const al = ST.alive();
    if (!rcIdx || rcKey !== hVer || rcAl !== al || rcT !== E.stT) {
      rcIdx = new Map(); rcKey = hVer; rcAl = al; rcT = E.stT;
      for (const P of al) { const H = houseOf(P); if (!H) continue; const k = kr(H), L = rcIdx.get(k); if (L) L.push(P); else rcIdx.set(k, [P]); }
    }
    return rcIdx.get(kid) || [];
  }

  // ---------------- heirs ----------------
  // ---- house policies (standing settings in the Policy tab; AI states set them in aiPolicy). Each has a trade-off. ----
  const HPOL = {
    hsArmy: { def: 'levies', label: 'Army command', opts: {
      princes: ['👑 Royal princes', 'Princes of the blood command the armies: generals rarely turn on the house (coup risk ×0.85), but princes with armies back rival claims (more disputed successions) and command less well (strength ×0.97).'],
      generals: ['🎖 Professional generals', 'Career generals command: the army fights better (strength ×1.08), but a strong general beside a weak king is the classic usurper (coup risk ×1.25, ×1.6 under a weak or child king).'],
      levies: ['🛡 Noble levies', 'The great nobles lead their own levies: no general rises above them, but the army is weaker (strength ×0.93) and armed nobles press harder (elite pressure weighs ×1.2).'] } },
    hsCourt: { def: 'closed', label: 'The court', opts: {
      open: ['🚪 Open court', 'Offices, pensions and grants for the nobility: elite pressure weighs half as much on the throne, but the grants cost about 2.5% of revenue every year.'],
      closed: ['🔒 Closed court', 'Offices stay with the king\'s own men: cheap, but the excluded nobles are restless (coup risk ×1.15).'] } },
    hsAdopt: { def: 'no', label: 'Adoption', opts: {
      yes: ['🤝 Adoption permitted', 'A king without an heir may adopt an able adult, as the Roman emperors did: lines fail far less often, but an adopted heir lacks blood right (legitimacy −0.02, more disputed successions).'],
      no: ['🩸 Blood right only', 'Only kin of the blood may inherit: unquestioned heirs, but a king without sons leaves the line at risk.'] } },
    hsHousehold: { def: 'one', label: 'Royal household', opts: {
      many: ['💞 Many consorts', 'Many wives and concubines, as at the Ottoman or Mongol courts: a large heir pool (more births, line failures ×0.7), but half-brothers contest every succession.'],
      one: ['💍 A single queen', 'One queen and her children, as in Western Europe: few disputed heirs, but a smaller pool of sons.'] } },
  };
  const hp = (P, k) => (P.policy && P.policy[k]) || HPOL[k].def;
  const sameR = (h, r) => !!r && h.rf === r.from && h.rn === r.name; // is this heir pool (or record) about ruler r?
  function pickHeir(P, h, law, a) {
    const fert = clamp((a - 18) / 16, 0, 1);
    let age;
    if (law === 'elective') { age = 22 + 23 * rnd(); h.able = Math.max(rnd(), rnd(), rnd()); }
    else {
      age = a > 20 && rnd() < 0.3 + 0.6 * fert ? Math.max(0.5, a - (18 + 16 * rnd())) : clamp(a - 10 + 20 * rnd(), 3, 70); // a son, or else a brother or nephew
      h.able = law === 'partible' ? Math.max(rnd(), rnd()) : rnd();
    }
    h.tb = S.t + age; h.des = 0; h.ad = 0;
    h.disp = dispute(h, law, P);
  }
  const dispute = (h, law, P) => clamp((law === 'elective' ? 0.35 : law === 'partible' ? 0.25 : 0.1) + (h.tb && h.tb - S.t < MAJ ? 0.2 : 0) + (h.n >= 3 ? 0.1 : 0) + (h.des ? 0.25 : 0) + (h.ad ? 0.15 : 0)
    + (P ? (hp(P, 'hsHousehold') === 'many' ? 0.12 : -0.04) + (hp(P, 'hsArmy') === 'princes' ? 0.08 : 0) : 0), 0, 1);
  function genHeirs(P) {
    const r = P.ruler, law = P.policy ? P.policy.succession : 'primo', a = ST.rulerAge(r);
    const fert = clamp((a - 16) / 18, 0, 1), pk = (0.1 + 0.32 * fert + (law === 'primo' ? 0 : 0.12)) * (hp(P, 'hsHousehold') === 'many' ? 1.25 : 0.92);
    let n = 0; for (let i = 0; i < 4; i++) if (rnd() < pk) n++;
    const h = { rn: r.name, rf: r.from, n, tb: null, able: 0, des: 0, disp: 0 };
    if (n) pickHeir(P, h, law, a);
    P.hsHeir = h;
  }
  function heirTick(P, dtY) {
    const r = P.ruler; if (!r) return;
    let h = P.hsHeir;
    if (!h || !sameR(h, r)) { genHeirs(P); return; }
    const a = ST.rulerAge(r), law = P.policy ? P.policy.succession : 'primo';
    const fert = clamp((a - 17) / 10, 0, 1) * clamp((52 - a) / 15, 0, 1);
    if (h.n < 4 && rnd() < 1 - Math.exp(-0.05 * fert * (hp(P, 'hsHousehold') === 'many' ? 1.6 : 0.85) * dtY)) { // a child is born (or a kinsman comes of age)
      h.n++;
      if (!h.tb) { if (law === 'elective') pickHeir(P, h, law, a); else { h.tb = S.t; h.able = law === 'partible' ? Math.max(rnd(), rnd()) : rnd(); h.disp = dispute(h, law, P); } }
    }
    // adoption: a king past forty with no heir adopts an able adult (where the law allows it)
    if (!h.tb && a > 38 && hp(P, 'hsAdopt') === 'yes' && rnd() < 1 - Math.exp(-0.04 * dtY)) { h.n = Math.max(1, h.n); h.tb = S.t + 18 + 15 * rnd(); h.able = Math.max(rnd(), rnd()); h.des = 0; h.ad = 1; h.disp = dispute(h, law, P); }
    if (h.tb) {
      const ha = h.tb - S.t, haz = ha < 5 ? 0.02 : ha < 16 ? 0.006 : 0.008 + 0.00035 * Math.exp(0.09 * (ha - 20));
      if (rnd() < 1 - Math.exp(-haz * dtY)) {
        h.n = Math.max(0, h.n - 1); const was = h.des;
        if (P.id === E.playerId) ST.chron(P, T(h.n ? 'The heir of {p} dies; another kinsman stands next in line.' : 'The heir of {p} dies, and no kinsman is left: the line may fail.', { p: ST.the(P) }), { icon: '🕯', key: true });
        h.tb = null; h.des = 0; h.ad = 0; if (h.n) pickHeir(P, h, law, a);
        if (was && P.id === E.playerId) ST.chron(P, T('The heir you named is dead.'), { icon: '🕯', quiet: true });
      } else if (ha >= MAJ && ha - dtY < MAJ) h.disp = dispute(h, law, P);
    }
  }
  // the core's newRuler asks who inherits (docs/states-ext-api.md heirOf): the heir of the pool, or undefined (a collateral kinsman)
  function heirOf(P) {
    if (P.unionWith) { const Sn = by(P.unionWith); if (live(Sn) && Sn.ruler) return { age: ST.rulerAge(Sn.ruler), able: Sn.ruler.able0 != null ? Sn.ruler.able0 : Sn.ruler.able }; }
    const h = P.hsHeir; if (!h || !sameR(h, P.ruler)) return undefined;
    P.hsLast = { fail: !h.tb, des: h.des, disp: h.disp };
    if (!h.tb) return undefined;
    return { age: Math.max(0.5, h.tb - S.t), able: h.able };
  }

  // ---------------- marriages and claims ----------------
  const marOf = (a, b) => mIdx.get(pk(a, b)) || null;
  const tie = (a, b) => { const m = mIdx.get(pk(a, b)); return m ? m.w : 0; };
  function remar() { mIdx.clear(); for (const k in mar) { const m = mar[k]; mIdx.set(pk(m.a, m.b), m); } }
  function ties(id) { const out = []; for (const k in mar) { const m = mar[k]; if ((m.a === id || m.b === id) && m.w > 0.15) out.push(m); } return out; }
  function marry(P, Q, why) {
    const k = key(P.id, Q.id); let m = mar[k];
    if (!m) { m = mar[k] = { a: Math.min(P.id, Q.id), b: Math.max(P.id, Q.id), t: S.t, n: 0, w: 0, ha: 0, hb: 0 }; mIdx.set(pk(m.a, m.b), m); }
    const A = P.id === m.a ? P : Q, B = A === P ? Q : P;
    m.t = S.t; m.n++; m.w = Math.min(1, m.w + 0.8); m.ha = A.houseId || 0; m.hb = B.houseId || 0;
    st.marriages++;
    const mine = P.id === E.playerId || Q.id === E.playerId;
    ST.chron(P, T(why === 'paid' ? 'A royal marriage, arranged by the envoys of {p}, binds its house to the court of {q}.' : 'A royal marriage binds the courts of {p} and {q}.', { p: ST.the(P), q: ST.the(Q) }), { icon: '💍', key: mine, quiet: !mine });
    if (Q.log && !mine) Q.log.push({ t: S.t, text: T('A royal marriage binds the courts of {p} and {q}.', { p: ST.the(Q), q: ST.the(P) }), icon: '💍', pid: Q.id });
    ST.ext.event('marriage', { P, Q, why: why || 'peace' });
  }
  function addThroneClaim(h, on, why, w) {
    if (!h || !on) return null;
    const k = nk(h, on); let c = tIdx.get(k);
    if (!c) { c = { h, on, why, t: S.t, w: 0 }; tcl.push(c); tIdx.set(k, c); }
    c.w = Math.min(1, c.w + w); c.t = S.t; c.why = why;
    return c;
  }
  const claimOf = (h, on) => tIdx.get(nk(h, on)) || null;
  function reindex() { tIdx.clear(); for (const c of tcl) tIdx.set(nk(c.h, c.on), c); }
  // a claim to a throne is also a claim on its capital and core (States.memory), so it shows on the claims map and in warParts
  function memoryClaim(O, Q) {
    const M = ST.memory; if (!M || !M.addClaim) return;
    if (M.claimsOf(O.id).some(c => c.why === 'realm' && c.hsOn === Q.id)) return;
    const near = [Q.cap]; for (const c of Q.cl) { if (near.length >= 8) break; if (c !== Q.cap && F.own[c] === Q.id && (F.dist[c] || 0) < 3) near.push(c); } // the capital and its home provinces
    if (near.length) M.addClaim(O.id, near, 'realm', { base: Q.base, cap: Q.cap, capName: Q.capName, from: Q.id, hsOn: Q.id, w: 0.8 });
  }
  function faithOf(P) { const fm = ST.faiths; if (fm && fm.of) { try { const f = fm.of(P); if (f != null) return 'f' + f; } catch (e) { /* optional */ } } return P.faithId != null ? 'f' + P.faithId : ((S.deme && S.deme(P.deme)) || {}).belief || 'none'; }
  const allied = (a, b) => { const A = ST.alliances; try { return !!(A && A.bound && A.bound(a, b)); } catch (e) { return false; } }; // a tie or one alliance (alliances module)

  // ---------------- personal unions ----------------
  const seniorOf = P => P && P.unionWith ? by(P.unionWith) : null;
  let unionN = 0; // living junior crowns (counted each tick; bumped when a union is made), so most calls skip the scan
  // senior id → its junior crowns, grouped in one pass and kept while no union changes (uVer), nor the living states, nor the tick
  let uVer = 0, jIdx = null, jKey = -1, jAl = null, jT = null;
  const juniors = P => {
    if (!unionN) return [];
    const al = ST.alive();
    if (!jIdx || jKey !== uVer || jAl !== al || jT !== E.stT) { jIdx = new Map(); jKey = uVer; jAl = al; jT = E.stT; for (const Q of al) if (Q.unionWith) { const L = jIdx.get(Q.unionWith); if (L) L.push(Q); else jIdx.set(Q.unionWith, [Q]); } }
    const L = jIdx.get(P.id); return L ? L.slice() : [];
  };
  // the crowns that follow one foreign policy: the senior and its juniors
  function unionSet(P) { const Sn = live(seniorOf(P)) ? seniorOf(P) : P; return [Sn].concat(juniors(Sn)); }
  function copyRuler(Q, Sn) { const r = Sn.ruler; if (!r) return; Q.ruler = { name: r.name, from: r.from, age: r.age, able: r.able, able0: r.able0, minor: r.minor }; }
  function makeUnion(O, Q, how) {
    if (live(seniorOf(O))) O = seniorOf(O); // a junior's crowns go to its senior
    if (!live(O) || !live(Q) || O === Q || ST.atWar(O.id, Q.id)) return false;
    for (const J of juniors(Q)) { J.unionWith = null; uVer++; ST.chron(J, T('{j} is no longer bound to {q}: its crown passes elsewhere.', { j: ST.the(J), q: ST.the(Q) }), { icon: '👑', quiet: true }); }
    const H = houseOf(O) || ensureHouse(O);
    const last = Q.dynasties[Q.dynasties.length - 1]; if (last && last.to === null) last.to = S.t;
    recordEnd(last, endCause || 'union'); endCause = null;
    Q.dynasty = { name: O.dynasty.name, from: S.t, how: 'union', pool: O.dynasty.pool.slice(), used: Object.assign({}, O.dynasty.used) };
    Q.dynasties.push({ name: O.dynasty.name, from: S.t, to: null, how: 'union' });
    Q.unionWith = O.id; Q.hsUnionT = S.t; unionN++; uVer++;
    if (Q.overlord === O.id) { Q.overlord = null; ST.ext.event('vassalEnd', { P: Q, O, how: 'released' }); } // one king: no tribute between his crowns
    if (O.overlord === Q.id) { O.overlord = null; ST.ext.event('vassalEnd', { P: O, O: Q, how: 'released' }); }
    if (H) setHouse(Q, H);
    copyRuler(Q, O); Q.hsHeir = null;
    for (const c of tcl) if (c.on === Q.id) c.w *= 0.2; // rival claims fade before the new king
    if (how === 'war') st.unionWar++; else st.unions++;
    const mine = O.id === E.playerId || Q.id === E.playerId;
    ST.chron(O, T(how === 'kin' ? 'The main line of {q} has failed, and its crown passes to its kinsman, the king of {o}: one house, two crowns ({h}).' : how === 'war' ? 'The war of succession is won: {o} places its king on the throne of {q}. One king now wears both crowns ({h}).' : how === 'paid' ? 'The nobles of {q} acclaim the king of {o} as their own: one king now wears both crowns ({h}).' : 'The line of {q} has failed, and its crown passes by marriage to the king of {o}: a personal union under {h}.', { o: ST.the(O), q: ST.the(Q), h: label(H) }), { icon: '👑', key: mine, big: mine || O.kind === 'empire' || Q.kind === 'empire' || Q.pop > 3e6, world: Q.kind === 'empire' });
    if (Q.log) Q.log.push({ t: S.t, text: T('{q} enters a personal union with {o}.', { q: ST.the(Q), o: ST.the(O) }), icon: '👑', pid: Q.id });
    ST.ext.event('personalUnion', { P: O, Q, how, on: true });
    E.ver++;
    return true;
  }
  function endUnion(J, why) {
    const Sn = by(J.unionWith); J.unionWith = null; J.hsUnionT = null; uVer++;
    const H = houseOf(J), C = H ? newHouse(J, 'branch', H, J.capName, 'seat') : null;
    if (C) setHouse(J, C);
    if (live(Sn) && H) addThroneClaim(H.id, J.id, 'union', 0.5);
    J.hsHeir = null;
    if (why === 'split') {
      st.splits++;
      const mine = J.id === E.playerId || (Sn && Sn.id === E.playerId);
      ST.chron(J, T('The crowns part: {j} takes a king of its own from a cadet line, and its union with {s} ends.', { j: ST.the(J), s: Sn ? ST.the(Sn) : '?' }), { icon: '👑', key: mine, quiet: !mine });
    } else if (why) ST.chron(J, T('The personal union of {j} with {s} ends.', { j: ST.the(J), s: Sn ? ST.the(Sn) : '?' }), { icon: '👑', quiet: J.id !== E.playerId });
    ST.ext.event('personalUnion', { P: Sn, Q: J, how: why || 'end', on: false });
  }
  function mergeUnion(Sn, J, paid) {
    let n = 0; for (const c of J.cl) if (F.own[c] === J.id) { ST.claim(Sn, c); Sn.cl.push(c); n++; }
    st.merges++;
    const mine = Sn.id === E.playerId;
    ST.chron(Sn, T('Union of crowns: after {y} years under one king, {j} merges into {s} ({n} provinces).', { y: Math.round((J.hsUnionT || S.t) - S.t), j: ST.the(J), s: ST.the(Sn), n }), { icon: '👑', key: mine, big: J.kind === 'empire' || J.pop > 3e6 });
    Sn.hsWhole = S.t;
    ST.ext.event('personalUnion', { P: Sn, Q: J, how: paid ? 'paid' : 'merge', on: false });
    ST.ext.event('union', { P: Sn, Q: J, how: 'crowns' });
    ST.endPolity(J, Sn, T('united with {p}', { p: Sn.name }));
  }

  // ---------------- succession: failed lines, contested thrones, claimants ----------------
  // claimant houses for Q's throne: married courts and houses that already hold a claim; [{ O (polity), H, w }] best first
  function claimants(Q) {
    const out = [], seen = new Set(), QH = houseOf(Q);
    for (const m of ties(Q.id)) {
      const O = by(m.a === Q.id ? m.b : m.a), H = houseOf(O);
      if (!live(O) || !H || (QH && kr(H) === kr(QH)) || seen.has(H.id)) continue;
      seen.add(H.id); out.push({ O: live(seniorOf(O)) ? seniorOf(O) : O, H, w: m.w, why: 'marriage' });
    }
    for (const c of tcl) {
      if (c.on !== Q.id || c.w < 0.15 || seen.has(c.h)) continue;
      const O = head(c.h); if (!live(O) || O === Q) continue;
      seen.add(c.h); out.push({ O, H: houses[c.h], w: c.w, why: c.why });
    }
    for (const x of out) x.s = x.w * Math.pow(ST.strength(x.O) / Math.max(1, ST.strength(Q)), 0.5);
    return out.filter(x => x.O.id !== Q.id && x.O.unionWith !== Q.id).sort((a, b) => b.s - a.s);
  }
  // returns 'union' | 'war' | null; ext: the house died out (the caller writes the player's line)
  function contest(Q, fail, ext) {
    const L = claimants(Q); if (!L.length) return null;
    const x = L[0], O = x.O, ratio = ST.strength(O) / Math.max(1, ST.strength(Q));
    addThroneClaim(x.H.id, Q.id, x.why, fail ? 0.6 : 0.35);
    memoryClaim(O, Q);
    if (ST.atWar(O.id, Q.id)) return null;
    // the crown passes peacefully: a failed line, a strong tie, one faith, a mighty claimant and a weak court
    const pI = fail ? clamp(0.08 + 0.38 * x.w + (faithOf(O) === faithOf(Q) ? 0.12 : -0.1) + 0.12 * clamp(Math.log2(ratio), -1, 1.5) - 0.25 * (Q.legit - 0.4), 0.03, 0.75) : 0;
    if (rnd() < pI) {
      if (Q.id === E.playerId) { st.inheritBlocked++; if (!ext) ST.chron(Q, T('The line of {q} has failed. The house of {o} claims the throne by marriage; your nobles crown a kinsman instead.', { q: ST.the(Q), o: ST.the(O) }), { icon: '👑', key: true }); return null; }
      if (ext) endCause = 'extinct';
      const ok = makeUnion(O, Q, 'inherit'); endCause = null;
      return ok ? 'union' : null;
    }
    // or the claimant fights for it: likelier for a strong neighbour with a fresh tie
    const n = E.pairs && E.pairs.get(ST.pairKey(O.id, Q.id));
    const pW = (n ? 1 : 0.15) * clamp(0.1 + 0.3 * x.w, 0, 0.5) * clamp(Math.pow(ratio, 0.8), 0.15, 2) * (fail ? 1.4 : 0.8) * (ST.warsOf ? (ST.warsOf(O.id).length ? 0.4 : 1) : 1);
    if (O.id === E.playerId) { ST.chron(O, T('The succession of {q} is contested: your house holds a claim to its throne.', { q: ST.the(Q) }), { icon: '📜', key: true }); return null; }
    if (rnd() < pW) { pressWar(O, Q, x.H.id); return 'war'; }
    return null;
  }
  // ---------------- the end of a house: usurpation and extinction ----------------
  // Usurpation hazard per year, from conditions (no timer): a shaky throne, restless nobles, a child or weak king beside a
  // strong man, lost wars, famine and plague, a contested succession, and an old house whose charisma has worn thin.
  const COUP_BASE = 0.0006;
  // parts (optional): the named multipliers, for the Coup risk meter
  function coupHazard(P, parts) {
    const r = P.ruler, D = P.dynasty; if (!r || !D || P.unionWith) return 0;
    const age = D.from - S.t; if (age < 25 && !parts) return 0;
    const x = parts || {};
    x.legitimacy = Math.exp(4 * (0.5 - P.legit));
    const el = clamp(P.elite, 0, 1) * (hp(P, 'hsArmy') === 'levies' ? 1.2 : 1);
    x.elite = 1 + 1.5 * el;
    x.court = hp(P, 'hsCourt') === 'open' ? (1 + 0.75 * el) / (1 + 1.5 * el) : 1.15;
    const cmd = hp(P, 'hsArmy'); x.command = cmd === 'princes' ? 0.85 : cmd === 'generals' ? (r.minor || r.able < 0.45 ? 1.6 : 1.25) : 1;
    x.prestige = 1 + Math.pow(Math.max(0, age) / 220, 1.5); // an old house's charisma wears thin, faster and faster
    x.ruler = r.minor ? 2.5 : r.able < 0.3 ? 1.5 : 1;
    x.strongman = P.asab > 0.6 && r.able < 0.45 ? 1.4 : 1; // a strong man under a weak king
    x.defeats = P.glory < 0 ? 1 + 2 * Math.min(1, -P.glory) : 1;
    x.famine = 1 + 1.5 * clamp(P.shock || 0, 0, 1); // famine, plague, devastation
    x.crisis = 1 + Math.min(2, P.succCrisis || 0);
    const hh = P.hsHeir; x.disputed = hh && hh.disp > 0.3 ? 1 + hh.disp : 1;
    x.city = P.kind === 'city' ? 0.7 : 1;
    if (ST.govern && ST.govern.coupMul && ST.ext.get('govern')) x.institutions = ST.govern.coupMul(P); // govern: a hallowed constitution deters plotters, a hollow one invites them
    let h = COUP_BASE; for (const k in x) h *= x[k];
    return age < 25 ? 0 : h;
  }
  function newLine(P, how, ext) { // a new ruling house on the same throne (the core's newDynasty), with the dynasty event
    const old = P.dynasty ? P.dynasty.name : '', last = P.dynasties[P.dynasties.length - 1]; if (last && last.to === null) last.to = S.t;
    if (ST.newDynasty) ST.newDynasty(P, how);
    ST.ext.event('dynasty', { P, how, old, ext: !!ext });
    return old;
  }
  function coup(P) {
    const r = P.ruler, k = r.name, kind = r.minor ? 'regent' : P.asab > 0.55 && P.army > P.pop * 0.008 ? 'general' : P.bureau > 0.4 ? 'minister' : 'nobles';
    if (ST.govern && ST.govern.onCoup && ST.ext.get('govern') && ST.govern.onCoup(P, kind) === false) return; // govern: the coup fails, or in a civic realm ends the constitution
    const a = newLine(P, 'usurped');
    P.legit = Math.max(P.legit, 0.42); P.asab = Math.min(0.98, P.asab + 0.06); P.shock *= 0.6; P.elite *= 0.6; P.succCrisis *= 0.5;
    st.coups++;
    const v = { p: ST.the(P), k: zhR(k), r: zhR(P.ruler.name), a: zhN(a), b: zhN(P.dynasty.name) };
    const TX = { regent: 'Coup in {p}: the regent {r} sets aside the child king {k} and founds the {b} dynasty; the {a} house falls.',
      general: 'Coup in {p}: the general {r} seizes the throne from {k} of the {a} house and founds the {b} dynasty.',
      minister: 'Palace coup in {p}: the chief minister {r} deposes {k}; the {b} dynasty replaces the {a} house.',
      nobles: 'The nobles of {p} depose {k} of the {a} house; {r} founds the {b} dynasty.' };
    const mine = P.id === E.playerId;
    ST.chron(P, T(TX[kind], v), { icon: '🗡', key: mine, quiet: !mine && P.kind !== 'empire', big: P.kind === 'empire' && P.pop > 3e6 });
  }
  // The main line has failed. Close kinsmen may still carry the house on (a collateral line); if not, the house dies out and
  // the throne goes to a kinsman's realm, a married-in claimant, an elected noble, a strong man, or through an interregnum.
  // the share of failed lines that end the house; parts (optional): the named multipliers, for the Line at risk meter
  function extinctOdds(P, parts) {
    const law = P.policy ? P.policy.succession : 'primo', f = ST.govern && ST.govern.formOf ? ST.govern.formOf(P) : null;
    const short = (P.hsReigns || []).filter(x => x[2] - S.t < 80 && x[1] - x[2] < 12).length; // many short reigns: few grown sons
    const x = parts || {};
    x.law = law === 'partible' ? 0.6 : law === 'elective' ? 0.85 : 1;
    x.nomad = P.kind === 'nomad' ? 0.6 : 1; // large, polygamous steppe houses
    x.theocracy = P.government === 'theocracy' || (f && f.id === 'theocracy') ? 1.5 : 1;
    x.famine = 1 + clamp(P.shock || 0, 0, 1);
    x.shortReigns = 1 + 0.25 * short;
    x.war = ST.warsOf && ST.warsOf(P.id).length ? 1.2 : 1;
    x.household = hp(P, 'hsHousehold') === 'many' ? 0.7 : 1;
    x.adoption = hp(P, 'hsAdopt') === 'yes' ? 0.6 : 1; // a late adoption can still save the house
    let v = 0.4; for (const k in x) v *= x[k];
    return clamp(v, 0.05, 0.9);
  }
  // the chance that the main line fails at the next succession, from the heir pool (for the meter only)
  function failOdds(P) {
    const h = P.hsHeir, r = P.ruler; if (!h || !r) return 0.1;
    if (!h.tb) return ST.rulerAge(r) > 45 ? 0.75 : 0.35;
    return h.n <= 1 ? 0.15 : h.n === 2 ? 0.07 : 0.03;
  }
  function extinction(P, oldR) {
    const H = houseOf(P), mine = P.id === E.playerId, v = { p: ST.the(P), d: label(H), r: zhR(oldR) };
    st.extinct++;
    // a kinsman's realm: the crown passes within the house (brother kingdoms, cadet branches)
    const kinR = H ? rootCrowns(kr(H)).filter(K => K !== P && !K.unionWith).sort((a, b) => b.pop - a.pop)[0] : null;
    if (kinR && !mine && rnd() < 0.4 && makeUnion(kinR, P, 'kin')) return;
    if (H && !rootCrowns(kr(H)).some(K => K !== P)) H.ext = S.t;
    ST.chron(P, T('The {d} house died out with {r}.', Object.assign({}, v, { d: H ? zhN(H.name) : '?' })), { icon: '🕯', key: mine, quiet: !mine && P.kind !== 'empire' });
    if (contest(P, true, true) === 'union') return;
    const law = P.policy ? P.policy.succession : 'primo', f = ST.govern && ST.govern.formOf ? ST.govern.formOf(P) : null;
    const civic = !!(f && (f.civic || f.id === 'oligarchy')) || P.government === 'oligarchy' || P.government === 'republic';
    const pEl = law === 'elective' ? 0.6 : civic ? 0.7 : 0.25, pG = P.asab > 0.55 || P.elite > 0.4 ? 0.5 : 0.25, u = rnd();
    if (u < pEl) { newLine(P, 'elected', true); st.elected++; ST.chron(P, T('The nobles of {p} elect {r}: the {b} dynasty begins.', { p: ST.the(P), r: zhR(P.ruler.name), b: zhN(P.dynasty.name) }), { icon: '🗳', key: mine, quiet: !mine }); }
    else if (u < pEl + (1 - pEl) * pG) { newLine(P, 'usurped', true); st.seized++; P.legit = Math.max(P.legit, 0.38); ST.chron(P, T('No heir is left in {p}: {r}, a general, seizes the empty throne and founds the {b} dynasty.', { p: ST.the(P), r: zhR(P.ruler.name), b: zhN(P.dynasty.name) }), { icon: '🗡', key: mine, quiet: !mine }); }
    else {
      newLine(P, 'interregnum', true); st.interregna++;
      P.legit = Math.max(0.01, P.legit - 0.12); P.succCrisis += 0.6; P.elite = Math.min(1, P.elite + 0.05);
      ST.chron(P, T('Interregnum in {p}: with no heir, rival factions fight over the throne until {r} founds the {b} dynasty.', { p: ST.the(P), r: zhR(P.ruler.name), b: zhN(P.dynasty.name) }), { icon: '👑', key: mine, quiet: !mine && P.kind !== 'empire' });
    }
  }
  function pressWar(O, Q, h) {
    ST.startWar(O, Q, 'succession');
    const w = ST.atWar(O.id, Q.id);
    if (w && typeof w === 'object' && w.a === O.id) { w.hsClaim = { h, q: Q.id }; st.swars++; }
  }

  // ---------------- appanages ----------------
  let appFor = 0;
  function faultCells(P, fault, cells) {
    if (fault !== 'appanage' || P.id !== appFor) return undefined;
    const far = P.seats.slice(1).filter(s => F.own[s.c] === P.id && F.dist[s.c] !== Infinity).sort((a, b) => F.dist[b.c] * Math.sqrt(F.pop[b.c]) - F.dist[a.c] * Math.sqrt(F.pop[a.c]));
    if (!far.length) return [];
    const take = new Set([P.seats.indexOf(far[0])]); if (far[1]) take.add(P.seats.indexOf(far[1]));
    return cells.filter(c => take.has(F.prov[c]));
  }
  const faultText = (P, Q, fault) => fault === 'appanage' ? T('{p} grants its far provinces around {c} to a cadet branch of {h}: the appanage of {q}.', { p: ST.the(P), c: zhN(Q.capName), h: label(houseOf(P) || ensureHouse(P)), q: ST.the(Q) }) : undefined;
  function grantAppanage(P) {
    if (ST.alive().length >= ST.kcap() || P.seats.length < 3) return null;
    appFor = P.id;
    let Q = null; try { Q = ST.secede(P, 'appanage', { noWar: true }); } finally { appFor = 0; }
    if (Q) st.appan++;
    return Q;
  }
  const appanageFit = P => clamp(((P.m && P.m.over) || 0) * 1.5 + Math.max(0, P.cells - 80) / 200, 0, 1); // overstretched and huge

  // ---------------- events ----------------
  const on = {
    secession({ P, Q, fault }) {
      if (fault !== 'succession' && fault !== 'appanage') return;
      const H = houseOf(P) || ensureHouse(P); if (!H) return;
      if (fault === 'appanage') { Q.dynasty.name = P.dynasty.name; Q.dynasty.how = 'appanage'; Q.dynasty.pool = P.dynasty.pool.slice(); Q.dynasties[0].name = P.dynasty.name; Q.dynasties[0].how = 'appanage'; ST.setPact(P.id, Q.id, 'peace', 100); }
      const C = newHouse(Q, fault === 'appanage' ? 'appanage' : 'partible', H, Q.capName, 'seat');
      setHouse(Q, C);
      // brothers: each line holds a claim to the other's throne
      addThroneClaim(C.id, P.id, 'brother', fault === 'appanage' ? 0.2 : 0.45);
      addThroneClaim(H.id, Q.id, 'brother', fault === 'appanage' ? 0.3 : 0.45);
    },
    dynasty({ P, how, by: K, ext }) {
      const old = houseOf(P);
      recordEnd(P.dynasties[P.dynasties.length - 2], ext ? 'extinct' : how === 'conquest' ? 'conquered' : how === 'usurped' ? 'usurped' : how === 'revolution' ? 'revolution' : 'other');
      let par = null;
      if (how === 'conquest' && K) par = houseOf(K); // the conquerors' house founds a branch on the old throne
      const H = newHouse(P, how, par, par ? P.capName : '', 'seat');
      setHouse(P, H);
      if (P.unionWith) endUnion(P, 'usurped');
      for (const J of juniors(P)) endUnion(J, 'usurped');
      if (old && how === 'usurped') addThroneClaim(old.id, P.id, 'line', 0.3); // the fallen house remembers, if any of it still reigns
    },
    succession({ P, old, crisis, usurped }) {
      const last = P.hsLast; P.hsLast = null;
      if (usurped || P.unionWith) return;
      st.succ++;
      for (const J of juniors(P)) { // the union is tested at each death of the common king
        const p = 0.04 + (J.policy && P.policy && J.policy.succession !== P.policy.succession ? 0.12 : 0) + (J.deme !== P.deme ? 0.08 : 0) + 0.12 * (1 - J.legit) + (E.pairs && E.pairs.has(ST.pairKey(P.id, J.id)) ? 0 : 0.1) - (J.hsUnionT && J.hsUnionT - S.t > 120 ? 0.06 : 0);
        if (rnd() < p) endUnion(J, 'split'); else copyRuler(J, P);
      }
      if (last && last.fail) { // no heir in the main line: a collateral line takes the throne (and married courts press claims), or the house dies out
        st.fails++;
        if (rnd() < extinctOdds(P)) { extinction(P, old); return; }
        const H = houseOf(P);
        if (H) setHouse(P, newHouse(P, 'collateral', H, P.ruler.name, 'ruler'));
        if (P.id === E.playerId) ST.chron(P, T('The main line of {p} has died out: a collateral kinsman, {r}, takes the throne.', { p: ST.the(P), r: zhR(P.ruler.name) }), { icon: '👑', key: true });
        contest(P, true);
      } else if (crisis || (last && last.disp > 0.45 && rnd() < 0.3)) contest(P, false);
      // a huge, overstretched realm shares out its far provinces among the king's kin (AI; the player buys it)
      if (P.id !== E.playerId && P.cells >= 70 && P.seats.length >= 4) {
        const law = P.policy ? P.policy.succession : 'primo';
        if (rnd() < 0.35 * appanageFit(P) * (law === 'partible' || P.kind === 'nomad' ? 2 : law === 'elective' ? 1 : 0.6)) grantAppanage(P);
      }
    },
    union({ P, Q, how }) { if (how === 'reunion') P.hsWhole = S.t; Q.hsEnd = 'union'; },
    died({ P, by: K }) {
      recordEnd(P.dynasties[P.dynasties.length - 1], P.hsEnd || (K ? 'conquered' : 'fell'));
      for (const J of juniors(P)) endUnion(J, 'fallen');
      for (const k in mar) if (mar[k].a === P.id || mar[k].b === P.id) delete mar[k];
      remar();
      if (tcl.some(c => c.on === P.id)) { tcl = tcl.filter(c => c.on !== P.id); reindex(); }
      const H = houseOf(P); if (H) H.crowns = H.crowns.filter(id => id !== P.id);
    },
    warStart({ w, A, B }) {
      // union partners break a union if they fight each other; otherwise the crowns of one king go to war together
      if (A.unionWith === B.id) { endUnion(A, 'war'); return; } if (B.unionWith === A.id) { endUnion(B, 'war'); return; }
      const sides = ST.sidesOf ? ST.sidesOf(w) : w.sides; if (!sides) return;
      for (const [s, X, Y] of [['a', A, B], ['b', B, A]]) for (const U of unionSet(X)) {
        if (U === X || !live(U) || U.id === Y.id || ST.warHas(w, U.id) || U.unionWith === Y.id) continue;
        sides[s].push(U.id);
      }
      // a claimant's kin houses back the war of succession
      if (w.why === 'succession' && A.houseId) {
        let n = 0; const HA = houseOf(A);
        for (const K of rootCrowns(kr(HA))) { if (n >= 2) break; if (K === A || K === B || ST.warHas(w, K.id) || !E.pairs || !E.pairs.has(ST.pairKey(K.id, B.id)) || K.id === E.playerId || kin(K, B)) continue; sides.a.push(K.id); n++; }
      }
    },
    warEnd({ w, winner, loser }) {
      const c = w.hsClaim; if (!c) return;
      const Q = by(c.q), O = by(w.a);
      if (winner && winner === O && live(Q) && Q === loser && Q.id !== E.playerId) makeUnion(O, Q, 'war');
      else { const x = claimOf(c.h, c.q); if (x) x.w *= 0.4; } // a lost war of succession: the claim is half-renounced
    },
  };

  // ---------------- per-polity work ----------------
  const strength = (v, P) => v * (hp(P, 'hsArmy') === 'generals' ? 1.08 : hp(P, 'hsArmy') === 'levies' ? 0.93 : 0.97);
  // AI states set the house policies from their conditions (and the player's state at its founding)
  function aiPolicy(P, pol, init) {
    const law = pol.succession, nomad = P.kind === 'nomad';
    if (init || !pol.hsArmy) pol.hsArmy = nomad ? (rnd() < 0.6 ? 'princes' : 'levies') : P.bureau > 0.45 ? (rnd() < 0.7 ? 'generals' : 'princes') : rnd() < 0.3 ? 'princes' : 'levies';
    if (init || !pol.hsHousehold) pol.hsHousehold = nomad || law === 'partible' ? (rnd() < 0.8 ? 'many' : 'one') : rnd() < 0.3 ? 'many' : 'one';
    pol.hsCourt = P.elite > 0.3 && P.treasury > 0.8 ? 'open' : P.treasury < 0.3 ? 'closed' : pol.hsCourt || (rnd() < 0.4 ? 'open' : 'closed');
    const h = P.hsHeir; if (init || !pol.hsAdopt) pol.hsAdopt = law === 'elective' || rnd() < 0.2 ? 'yes' : 'no';
    else if (h && !h.tb && P.ruler && ST.rulerAge(P.ruler) > 40 && rnd() < 0.4) pol.hsAdopt = 'yes';
  }
  function tick() { if (st.t0 == null) st.t0 = Math.round(S.t); let n = 0; for (const P of ST.alive()) if (P.unionWith) n++; unionN = n; }
  function polTick(P, dtY) {
    ensureHouse(P);
    if (P.unionWith) {
      const Sn = by(P.unionWith);
      if (!live(Sn)) endUnion(P, 'fallen');
      else if (Sn.houseId !== P.houseId && houses[Sn.houseId] && houses[P.houseId] && kr(houses[Sn.houseId]) !== kr(houses[P.houseId])) endUnion(P, 'usurped');
      else if (Sn.ruler && (!P.ruler || Sn.ruler.from !== P.ruler.from || Sn.ruler.name !== P.ruler.name)) copyRuler(P, Sn);
    }
    if (hp(P, 'hsCourt') === 'open' && P.kind !== 'nomad') P.treasury = Math.max(0, P.treasury - 0.025 * dtY); // pensions and grants: ~2.5% of revenue a year
    if (!P.unionWith) { heirTick(P, dtY); if (rnd() < 1 - Math.exp(-coupHazard(P) * dtY)) coup(P); }
    // the reigns of this realm (for the Annals)
    const r = P.ruler, q = P.hsRk;
    if (r && (!q || q[0] !== r.name || q[1] !== r.from)) {
      if (q) { (P.hsReigns = P.hsReigns || []).push([q[0], q[1], S.t, q[2]]); if (P.hsReigns.length > 40) P.hsReigns.shift(); }
      P.hsRk = [r.name, r.from, P.houseId || 0];
      const H = houseOf(P); if (H) H.rulers++;
    }
  }
  function polSlow(P) {
    if (P.id === E.playerId || P.unionWith) return;
    const h = P.hsHeir; if (!h || !P.ruler) return;
    // an old king with a child heir names an adult kinsman, if the court is strong enough to bear it
    if (h.tb && h.tb - S.t < 13 && h.n >= 2 && !h.des && ST.rulerAge(P.ruler) > 50 && P.legit > 0.45 && rnd() < 0.4) designate(P);
  }
  function designate(P) {
    const h = P.hsHeir, law = P.policy ? P.policy.succession : 'primo';
    h.tb = S.t + 20 + 18 * rnd(); h.able = Math.max(rnd(), rnd(), rnd()); h.des = 1; h.disp = dispute(h, law, P);
    P.legit = Math.max(0.01, P.legit - 0.03 * lawF(law)); st.desig++;
  }
  const lawF = law => law === 'primo' ? 1.5 : law === 'partible' ? 1 : 0.6;

  // ---------------- slow: crowns, decay, marriages, claims pressed, unions merged ----------------
  function slow(dtY) {
    kc.clear(); hVer++;
    for (const id in houses) houses[id].crowns = [];
    for (const P of ST.alive()) { const H = houseOf(P); if (H) H.crowns.push(P.id); }
    for (const id in houses) { const H = houses[id]; if (H.crowns.length) { H.to = null; H.peak = Math.max(H.peak, H.crowns.length); } else if (H.to === null) H.to = S.t; }
    const fm = Math.exp(-dtY / MAR_DECAY), fc = Math.exp(-dtY / CLAIM_DECAY);
    for (const k in mar) { const m = mar[k]; m.w *= fm; if (m.w < 0.04 || !live(by(m.a)) || !live(by(m.b))) delete mar[k]; }
    remar();
    tcl = tcl.filter(c => { c.w *= fc; if (c.w < 0.06 || !live(by(c.on))) return false; const H = houses[c.h]; return H && H.to === null; }); reindex();
    // marriages arise between neighbouring courts at peace
    const tc = new Map(); for (const k in mar) { const m = mar[k]; if (m.w > 0.15) { tc.set(m.a, (tc.get(m.a) || 0) + 1); tc.set(m.b, (tc.get(m.b) || 0) + 1); } }
    if (E.pairs) for (const { a, b } of E.pairs.values()) {
      const A = by(a), B = by(b); if (!live(A) || !live(B) || ST.atWar(a, b) || (A.kind === 'nomad' && B.kind === 'nomad') || A.unionWith === b || B.unionWith === a) continue;
      const m = marOf(a, b); if (m && m.w > 0.45) continue;
      if ((tc.get(a) || 0) >= MAX_TIES || (tc.get(b) || 0) >= MAX_TIES) continue;
      const pc = ST.pactOf ? ST.pactOf(a, b) : null, peace = pc && pc.peace != null && S.t > pc.peace;
      const M = ST.memory, g = M ? M.grievance(a, b) + M.grievance(b, a) : 0;
      const steppe = (A.kind === 'nomad') !== (B.kind === 'nomad') ? 1.3 : 1; // the khan's bride from the court he bleeds
      const sP = ST.strength(A), sQ = ST.strength(B), bal = clamp(Math.min(sP, sQ) / Math.max(1, sP, sQ) * 2, 0.4, 1.2);
      const rate = MAR_RATE * (peace ? 1.8 : 1) * (faithOf(A) === faithOf(B) ? 1.4 : 0.5) * (allied(a, b) ? 2 : 1) * steppe * bal / (1 + g) * (kin(A, B) ? 0.6 : 1) * (A.kind === 'city' || B.kind === 'city' ? 0.5 : 1);
      if (rnd() < 1 - Math.exp(-rate * dtY / 50)) marry(A, B);
    }
    // claims pressed when the claimed court is weak (AI claimants; the player buys the push)
    for (const c of tcl) {
      if (c.w < 0.3) continue;
      const O = head(c.h), Q = by(c.on); if (!live(O) || !live(Q) || O === Q || O.id === E.playerId || ST.atWar(O.id, Q.id) || O.unionWith === Q.id || Q.unionWith === O.id) continue;
      if (!E.pairs || !E.pairs.has(ST.pairKey(O.id, Q.id))) continue;
      const weak = (Q.ruler && Q.ruler.minor ? 1 : 0) + (Q.legit < 0.35 ? 1 : 0); if (!weak) continue;
      const ratio = ST.strength(O) / Math.max(1, ST.strength(Q));
      if (ratio > 1 && rnd() < 0.08 * c.w * weak * Math.min(2, ratio) * (dtY / 50)) pressWar(O, Q, c.h);
    }
    // unions grow into one realm over generations
    for (const J of ST.alive()) {
      if (!J.unionWith || J.id === E.playerId) continue;
      const Sn = by(J.unionWith); if (!live(Sn) || !J.hsUnionT || J.hsUnionT - S.t < 80 || !E.pairs || !E.pairs.has(ST.pairKey(Sn.id, J.id))) continue;
      const pm = 0.1 * (J.deme === Sn.deme ? 1.5 : J.lineage === Sn.lineage ? 1 : 0.45) * (faithOf(J) === faithOf(Sn) ? 1 : 0.5) * (J.cohesion < 0.5 ? 1.3 : 1) * (dtY / 50);
      if (rnd() < pm) mergeUnion(Sn, J);
    }
    // forget extinct houses that left no mark
    const ids = Object.keys(houses); if (ids.length > 500) {
      const used = new Set(); for (const id of ids) if (houses[id].par) used.add(houses[id].par);
      for (const P of E.list) { if (P.houseId) used.add(P.houseId); if (P.died === null) for (const x of P.hsHist || []) used.add(x[0]); }
      for (const id of ids) { const H = houses[id]; if (H.to !== null && S.t < H.to - 600 && !used.has(H.id) && H.peak < 3 && houseAge(H) - (S.t - H.to) < 200 ) delete houses[id]; }
    }
    seeded = true;
  }

  // ---------------- terms in the core's pressures ----------------
  function warParts(P, Q, parts) {
    if (P.unionWith === Q.id || Q.unionWith === P.id || (P.unionWith && P.unionWith === Q.unionWith)) { parts.union = 0.03; return; }
    if (P.unionWith) parts.union = 0.35; // a junior crown follows its king's wars rather than starting its own
    const m = marOf(P.id, Q.id); if (m && m.w > 0.03) parts.marriage = 1 - 0.45 * Math.min(1, m.w);
    if (kin(P, Q)) parts.kinHouse = 0.65;
    if (P.houseId) { const c = claimOf(P.houseId, Q.id); if (c) parts.throneClaim = 1 + 0.6 * c.w; }
  }
  const treatyRate = (v, A, B) => { const w = tie(A.id, B.id); return v * (1 + 1.5 * w) * (kin(A, B) ? 1.3 : 1); };
  function legit(P, L) {
    let t = 0; const h = P.hsHeir, r = P.ruler;
    if (h && r && !P.unionWith && sameR(h, r)) {
      const a = ST.rulerAge(r);
      if (!h.tb && a > 40) t -= 0.05 * clamp((a - 40) / 25, 0, 1); // an ageing king with no heir
      else if (h.tb && h.tb - S.t >= MAJ) t += 0.02;
      if (h.disp > 0.3) t -= 0.06 * (h.disp - 0.3);
      if (h.ad && h.tb) t -= 0.02; // an adopted heir lacks blood right
    }
    if (t) L.heirs = t;
    if (P.unionWith && P.hsUnionT && P.hsUnionT - S.t < 80) L.union = -0.04; // an absent king
    const H = houseOf(P); if (H) { const n = H.crowns.length; if (n > 1) L.house = 0.03 * Math.min(3, n - 1); }
  }

  // ---------------- the player's paid acts ----------------
  function plans(P) {
    const out = [], h = P.hsHeir, law = P.policy ? P.policy.succession : 'primo';
    if (P.unionWith) return out;
    if (h && P.ruler) {
      const adult = h.tb && h.tb - S.t >= MAJ;
      // name an heir: bypasses the law; dear under strict primogeniture, with restless nobles and a shaky throne, or when the heir is already able
      out.push({ act: 'heir', cost: ST.price(P, 7) * lawF(law) * (1 + P.elite) * (1.5 - P.legit) * (adult ? 0.6 + h.able : 0.8),
        reason: h.des ? T('you have already named your heir') : h.n < 2 && h.tb ? T('there is no other kinsman to name') : !h.n ? T('there is no kinsman to name') : null });
    }
    if (P.ruler && P.ruler.minor) out.push({ act: 'regency', cost: ST.price(P, 5) * (0.6 + (MAJ - ST.rulerAge(P.ruler)) / 5) * (1.4 - P.legit), reason: null });
    if (P.cells >= 50 && P.kind !== 'city') {
      const fit = appanageFit(P);
      out.push({ act: 'appanage', cost: ST.price(P, 10) * (1.7 - 1.4 * fit),
        reason: P.seats.length < 3 ? T('too few provincial seats to share out') : ST.alive().length >= ST.kcap() ? T('the world has no room for another state now') : null });
    }
    return out;
  }
  function act(P, a) {
    const v = { p: ST.the(P) };
    if (a === 'heir') { designate(P); ST.chron(P, T('{p} names its heir: an able kinsman, set before the law of succession. The nobles grumble.', v), { icon: '👑', key: true }); }
    else if (a === 'regency') { const r = P.ruler; r.minor = false; r.able = (r.able0 != null ? r.able0 : r.able) * 0.85; ST.chron(P, T('The regents of {p} are dismissed: the young {r} is declared of age and rules in person.', { p: ST.the(P), r: zhR(r.name) }), { icon: '👑', key: true }); }
    else if (a === 'appanage') { const Q = grantAppanage(P); if (Q) P.legit = Math.min(1, P.legit + 0.03); else ST.chron(P, T('No province of {p} could be shared out as an appanage.', v), { icon: '👑', key: true }); }
  }
  function dipPlans(P, Q, add, ctx) {
    if (ctx.war || P.unionWith) return;
    if (Q.unionWith === P.id) { // a junior crown: unite the two realms
      const yrs = Q.hsUnionT ? Q.hsUnionT - S.t : 0;
      add('houses.unite', 12 * ctx.sz * (yrs < 100 ? 1.8 : yrs < 200 ? 1.2 : 0.8) * (Q.deme === P.deme ? 0.7 : Q.lineage === P.lineage ? 1 : 1.6) * (faithOf(Q) === faithOf(P) ? 1 : 1.4) * (0.5 + Q.legit) * Math.pow(clamp(Q.pop / Math.max(1, P.pop), 0.2, 2), 0.5),
        ctx.n ? ctx.cool : T('no shared border'));
      return;
    }
    if (Q.unionWith) return;
    const M = ST.memory, g = M ? M.grievance(Q.id, P.id) : 0, m = marOf(P.id, Q.id);
    add('houses.marry', 7 * ctx.sz * (faithOf(P) === faithOf(Q) ? 0.7 : 1.5) * (1 + g) * Math.pow(clamp(ctx.sQ / ctx.sP, 0.5, 4), 0.5) * (m && m.w > 0.3 ? 1.6 : 1) * (Q.kind === 'nomad' && P.kind !== 'nomad' ? 0.8 : 1),
      Q.id === E.playerId ? T('your own court') : ties(Q.id).length >= MAX_TIES + 1 ? T('their court has no one left to marry') : ctx.cool);
    // press your house's claim to their throne (a brother kingdom, a marriage, an old union)
    const c = P.houseId ? claimOf(P.houseId, Q.id) : null;
    if (c && c.w > 0.1) {
      const rQ = Q.ruler;
      add('houses.claim', 16 * ctx.sz * Math.pow(clamp(ctx.sQ / ctx.sP, 0.3, 4), 0.7) * (0.5 + Q.legit) * (rQ && rQ.minor ? 0.6 : 1) * (kin(P, Q) ? 0.8 : 1) / (0.4 + c.w),
        Q.overlord === P.id ? null : P.overlord === Q.id ? T('you are their vassal') : ctx.cool, { cw: c.w });
    }
  }
  function dipAct(P, Q, a) {
    if (a === 'houses.marry') marry(P, Q, 'paid');
    else if (a === 'houses.claim') { if (!makeUnion(P, Q, 'paid')) ST.chron(P, T('The nobles of {q} will not crown a foreign king.', { q: ST.the(Q) }), { icon: '👑', key: true }); }
    else if (a === 'houses.unite') mergeUnion(P, Q, true);
  }

  // ---------------- recognition ----------------
  const R = ST.recog;
  if (R) {
    const isHead = P => { const H = houseOf(P); if (!H) return false; for (const Q of rootCrowns(kr(H))) if (Q.pop > P.pop) return false; return true; };
    R.destiny({ id: 'manycrowns', n: 'a house of many crowns', ic: '🏰', desc: 'one house wears the crowns of several realms', score: P => { const H = houseOf(P); return H && !P.unionWith && isHead(P) ? rootCrowns(kr(H)).length / 3 : 0; } });
    R.destiny({ id: 'oldhouse', n: 'a thousand-year house', ic: '⏳', desc: 'its ruling house has reigned, line after line, for a thousand years', score: P => { const H = houseOf(P); return H ? houseAge(houses[kr(H)] || H) / 1000 : 0; } });
    R.destiny({ id: 'dynweb', n: 'the dynastic web', ic: '💍', desc: 'its house is married into court after court', score: P => ties(P.id).filter(m => m.w > 0.25).length / 3 });
    R.destiny({ id: 'inheritance', n: 'the inheritance made whole', ic: '🧩', desc: 'divided realms of one house, united again', score: P => P.hsWhole != null && P.hsWhole - S.t < 400 ? 1 : 0 });
    R.record({ id: 'oldhouse', n: 'Oldest ruling house', value: P => { const H = houseOf(P); return H ? houseAge(houses[kr(H)] || H) : 0; }, fmt: v => T('{n} years', { n: Math.round(v) }), min: 300, text: 'World record: the house that rules {p} is the oldest on earth ({v}).' });
    R.record({ id: 'manycrowns', n: 'Most crowns of one house', value: P => { const H = houseOf(P); return H && isHead(P) ? rootCrowns(kr(H)).length : 0; }, fmt: v => T('{n} crowns', { n: v }), min: 3, text: 'World record: the house that rules {p} wears more crowns than any before it ({v}).' });
  }

  // ---------------- UI ----------------
  const hsl = (h, s, l) => { const a = s * Math.min(l, 1 - l), f = n => { const k = (n + h / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); }; return [f(0), f(8), f(4)]; };
  const houseRGB = H => { const k = houses[kr(H)] || H; return hsl((k.id * 137.508) % 360, 0.65, clamp(0.5 + 0.08 * ((H.depth || 0) - (k.depth || 0)), 0.4, 0.78)); };
  const css = c => `rgb(${c[0]},${c[1]},${c[2]})`;
  const HOW = { founded: 'founded', usurped: 'usurped the throne', conquest: 'conquest dynasty', partible: 'partible heirs', appanage: 'appanage', collateral: 'collateral line', branch: 'cadet branch', rebellion: 'rebellion', union: 'personal union', elected: 'elected by the nobles', interregnum: 'after an interregnum', revolution: 'revolution' };
  function houseSection(P, own) {
    const K = ST.uiKit, esc = K.esc, when = K.when, H = houseOf(P); if (!H) return '';
    let h = `<div class="lbl" data-tip="${esc(T('Ruling houses outlive the states they rule: branches form when realms are divided, when lines fail and when appanages are granted; marriages give claims to foreign thrones, and a house that inherits one rules both crowns.'))}">${T('The ruling house ⓘ')}</div>`;
    h += `<div class="small"><span class="sw mini" style="background:${css(houseRGB(H))}"></span> ${DETm(`<b>${esc(label(H))}</b>`, T('since {t}', { t: when(H.from) }), `<span class="m">${esc(T(HOW[H.how] || H.how))}</span>`)}</div>`;
    // the line of descent: parents up to the root
    const chain = []; let x = H; while (x && x.par && houses[x.par] && chain.length < 6) { x = houses[x.par]; chain.push(x); }
    if (chain.length) h += `<div class="small m">${T('A branch of {c}', { c: chain.map(y => esc(label(y)) + ' (' + when(y.from) + ')').join(' ← ') })}</div>`;
    const crowns = rootCrowns(kr(H));
    if (crowns.length > 1) h += `<div class="small">🏰 ${T('Crowns of the house: {c}', { c: crowns.map(Q => `${K.flagOf(Q, 12)} ${esc(Q.name)}${Q.unionWith ? ' <span class="m">(' + T('in union') + ')</span>' : ''}`).join(', ') })}</div>`;
    const kids = Object.values(houses).filter(y => y.par === H.id).slice(-6);
    if (kids.length) h += `<div class="small m">${T('Cadet branches: {b}', { b: kids.map(y => esc(label(y)) + (y.to === null ? '' : ' †')).join(', ') })}</div>`;
    const Sn = seniorOf(P), J = juniors(P);
    if (live(Sn)) h += `<div class="small">👑 ${T('In personal union with {s} since {t}: its king is ours, and its wars are ours.', { s: '<b>' + esc(Sn.name) + '</b>', t: when(P.hsUnionT) })}</div>`;
    if (J.length) h += `<div class="small">👑 ${T('Our king also wears the crown of {j}.', { j: J.map(Q => '<b>' + esc(Q.name) + '</b>').join(', ') })}</div>`;
    // the heir
    const hr = P.hsHeir;
    if (P.ruler && !P.unionWith && hr) {
      const ha = hr.tb ? Math.floor(hr.tb - S.t) : null;
      h += `<div class="small" data-tip="${esc(T('Kinsmen who could inherit, and how contested the succession is likely to be. A line with no kinsman left fails at the king\'s death: a collateral line takes the throne, and courts married into the house may claim it.'))}">🧒 ${SEQm(hr.tb ? T(ha < MAJ ? 'Heir: a child of {a}, {q}' : 'Heir: aged {a}, {q}', { a: ha, q: hr.able > 0.66 ? T('able') : hr.able < 0.33 ? T('unpromising') : T('of middling promise') }) + (hr.des ? ' ' + T('(named against the law)') : '') : T('No heir'), T('{n} kinsmen', { n: hr.n }), T('disputed {x}', { x: K.pct(hr.disp) }))}</div>`;
    }
    if (own) {
      const pl = ST.ext.plans(P).filter(p => p.mod === 'houses'), g = a => pl.find(p => p.act === a);
      const ph = g('heir'), pr = g('regency'), pa = g('appanage');
      if (ph) h += K.tpButton('data-xact="houses:heir"', T('👑 Name an heir'), ph.cost, ph.key, ph.reason, T('Set an able adult kinsman before the law of succession. It costs legitimacy, and the succession becomes more disputed; dear under strict primogeniture and restless nobles.'));
      if (pr) h += K.tpButton('data-xact="houses:regency"', T('🗝 End the regency'), pr.cost, pr.key, pr.reason, T('Dismiss the regents and declare the young ruler of age. Dearer the younger the ruler and the weaker the throne.'));
      if (pa) h += K.tpButton('data-xact="houses:appanage"', T('🗺 Grant an appanage'), pa.cost, pa.key, pa.reason, T('Give the far provinces to a cadet branch of your house as a kingdom of its own, without a war: a brother kingdom. Cheap when the realm is overstretched.'));
    }
    // marriages and claims
    const tl = ties(P.id).sort((a, b) => b.w - a.w).slice(0, 6);
    if (tl.length) h += `<div class="small">💍 ${T('Married into: {c}', { c: tl.map(m => { const Q = by(m.a === P.id ? m.b : m.a); return Q ? esc(Q.name) + ' <span class="m">' + when(m.t) + '</span>' : '?'; }).join(', ') })}</div>`;
    const us = unionSet(P), cl = tcl.filter(c => c.h === H.id && c.w > 0.1).map(c => by(c.on)).filter(Q => live(Q) && !us.includes(Q));
    if (cl.length) h += `<div class="small">📜 ${T('Claims to the thrones of {c}', { c: cl.map(Q => esc(Q.name)).join(', ') })}</div>`;
    const on = tcl.filter(c => c.on === P.id && c.w > 0.1).map(c => head(c.h)).filter(live);
    if (on.length) h += `<div class="small">⚠ ${T('Claimants to our throne: {c}', { c: on.map(Q => esc(Q.name)).join(', ') })}</div>`;
    // the rulers
    const rs = (P.hsReigns || []).slice(-10).reverse();
    if (rs.length) h += `<div class="small m" style="margin-top:3px">${T('Rulers: {r}', { r: SEQm(rs.map(x => esc(zhR(x[0])) + ' ' + when(x[1]) + '–' + when(x[2]))) })}</div>`;
    return h;
  }
  // the Overview meters for the player's own state: coup risk and line at risk per generation (25 years), with their drivers
  // as named chips; each chip's tooltip names the lever that moves it. Computed only when the window draws.
  const GEN = 25;
  const RISK_N = {
    legitimacy: ['legitimacy', 'Legitimacy: raise the temples budget, keep tax near what people are used to, win wars and fill the granaries.'],
    elite: ['elite pressure', 'Elite pressure: law codes and bureaucracy; partible succession buys the nobles off with offices.'],
    prestige: ['worn prestige', 'An old house\'s charisma wears thin with the years; victories and legitimacy offset it.'],
    ruler: ['child or weak ruler', 'End the regency. Succession law: elective gives able rulers, primogeniture risks child kings.'],
    strongman: ['strong general, weak king', 'A strong man stands beside a weak king: Name an heir (an able adult kinsman); a smaller army budget breeds fewer strong men.'],
    defeats: ['lost wars', 'Defeats: make peace before the war is lost; army budget and walls.'],
    famine: ['famine and plague', 'Granaries budget against famine; peace against devastation.'],
    crisis: ['succession crisis', 'A recent succession crisis: it fades with time; primogeniture and bureaucracy make crises rarer.'],
    disputed: ['disputed heir', 'Who inherits is contested: primogeniture is least disputed; an heir named against the law is disputed too.'],
    city: ['city councils', 'In a city-state the councils check would-be usurpers.'],
    institutions: ['institutions', 'The state of the constitution (Government tab): law codes, bureaucracy, peace and time build it; long wars, inequality and armies loyal to generals wear it away.'],
    law: ['succession law', 'Succession law: partible and elective houses have many eligible kinsmen; primogeniture has few.'],
    nomad: ['steppe house', 'Large, polygamous steppe houses rarely run out of kinsmen.'],
    theocracy: ['theocratic rule', 'Theocratic rule: celibate rulers leave few heirs (government form).'],
    shortReigns: ['short reigns', 'Many short reigns in a row leave few grown sons; an able adult heir breaks the run.'],
    war: ['at war', 'War thins the house: make peace.'],
    command: ['army command', 'Policy, Army command: royal princes keep generals loyal; professional generals fight better but may seize the throne from a weak king.'],
    court: ['the court', 'Policy, The court: an open court buys off the nobles with offices and grants (it costs revenue); a closed court is cheap but restless.'],
    household: ['royal household', 'Policy, Royal household: many consorts give many sons (but disputed successions); a single queen gives few.'],
    adoption: ['adoption', 'Policy, Adoption: a king without an heir may adopt an able adult (but the heir lacks blood right).'],
    heirs: ['heir pool', 'Kinsmen who could inherit: children come in a ruler\'s adult years. Name an heir to set an able adult in line.'],
  };
  function riskChips(parts) {
    const K = ST.uiKit;
    return '<div class="chips">' + Object.entries(parts).filter(([, v]) => Math.abs(v - 1) > 0.04).sort((a, b) => Math.abs(b[1] - 1) - Math.abs(a[1] - 1)).slice(0, 7)
      .map(([k, v]) => { const n = RISK_N[k] || [k, '']; return `<span class="chip ${v > 1 ? 'up' : 'down'}" data-tip="${K.esc(T(n[1]))}">${v > 1 ? '▲' : '▼'} ${K.esc(T(n[0]))} ×${v.toFixed(2)}</span>`; }).join('') + '</div>';
  }
  function riskSection(P, own) {
    if (!own || !P.ruler || !P.dynasty) return '';
    const K = ST.uiKit;
    if (P.unionWith) return `<div class="small m">${T('In personal union: the risks to the crown are those of the senior realm.')}</div>`;
    const cp = {}, h = coupHazard(P, cp), young = P.dynasty.from - S.t < 25, coup = young ? 0 : 1 - Math.exp(-h * GEN);
    const ep = {}, ex = extinctOdds(P, ep), fo = failOdds(P), line = fo * ex, hr = P.hsHeir;
    let out = K.meter(T('Coup risk'), coup, 'war', T('The chance that a regent, a general, a minister or the nobles overthrow your house within a generation (25 years). It comes from conditions, not a timer.'), young ? T('none yet') : K.pct(coup)) + riskChips(cp);
    out += K.meter(T('Line at risk'), line, 'war', T('The chance that your house dies out at the next succession: the main line fails for want of an heir, and no close kinsman is left. The throne then goes to a married-in claimant, an elected noble, a general, or an interregnum.'), K.pct(line))
      + riskChips(Object.assign({ heirs: fo / 0.1 }, ep)).replace('</div>', '') + `<span class="m small" style="margin-left:4px">${hr ? (hr.tb ? T('{n} kinsmen; the heir is {a}', { n: hr.n, a: Math.floor(hr.tb - S.t) }) : T('{n} kinsmen; no heir yet', { n: hr.n })) : ''}</span></div>`;
    return out;
  }
  function policySection(P, own) {
    const K = ST.uiKit, dis = own ? '' : 'disabled';
    let h = `<div class="lbl" data-tip="${K.esc(T('Standing rules of the royal house. Each trades one risk against another cost; the Coup risk and Line at risk meters on the Overview show their effect.'))}">${T('The royal house ⓘ')}</div>`;
    for (const k in HPOL) {
      const D = HPOL[k], cur = hp(P, k);
      h += `<div class="lbl">${T(D.label)}</div><div class="stopts">${Object.entries(D.opts).map(([v, [n, d]]) => `<button data-xui="houses" data-hk="${k}" data-hv="${v}" class="${cur === v ? 'on' : ''}" data-tip="${K.esc(T(d))}" ${dis}>${T(n)}</button>`).join('')}</div><div class="small">${T(D.opts[cur][1])}</div>`;
    }
    return h;
  }
  function click(d, P) { if (!P || P.id !== E.playerId || !HPOL[d.hk] || !HPOL[d.hk].opts[d.hv]) return; P.policy[d.hk] = d.hv; E.ver++; }
  function worldSection() {
    const K = ST.uiKit, esc = K.esc, when = K.when;
    const roots = new Map(); for (const P of ST.alive()) { const H = houseOf(P); if (!H) continue; const k = kr(H); let x = roots.get(k); if (!x) roots.set(k, x = { H: houses[k], L: [], pop: 0 }); x.L.push(P); x.pop += P.pop; }
    const top = [...roots.values()].map(x => Object.assign(x, { sc: x.L.length * 2 + Math.log10(1 + x.pop) + houseAge(rootOf(x.H)) / 250 })).sort((a, b) => b.sc - a.sc).slice(0, 8);
    if (!top.length) return '';
    let h = `<div class="lbl" data-tip="${esc(T('The great ruling houses: how many crowns they wear (with their cadet branches) and how long they have reigned.'))}">${T('Great houses ⓘ')}</div>`;
    for (const x of top) h += `<div class="small"><span class="sw mini" style="background:${css(houseRGB(x.H))}"></span> ${DETm(`<b>${esc(label(x.H))}</b>`, T('{y} years', { y: Math.round(houseAge(rootOf(x.H))) }), x.L.slice(0, 4).map(P => `<span data-pid="${P.id}">${esc(P.name)}</span>`).join(', ') + (x.L.length > 4 ? ' …' : ''))}</div>`;
    const un = ST.alive().filter(P => P.unionWith && live(by(P.unionWith)));
    if (un.length) h += `<div class="small m">👑 ${T('Personal unions: {u}', { u: un.slice(0, 6).map(J => esc(by(J.unionWith).name) + ' + ' + esc(J.name)).join(', ') })}</div>`;
    return h;
  }
  function relTags(P, Q) {
    const K = ST.uiKit, out = [];
    if (Q.unionWith === P.id || P.unionWith === Q.id) out.push(`<span class="tag ok" data-tip="${K.esc(T('One king wears both crowns: the junior realm follows the senior\'s wars and treaties.'))}">${T('personal union')}</span>`);
    else if (kin(P, Q)) out.push(`<span class="tag ok" data-tip="${K.esc(T('Ruled by branches of one house: wars between them are rarer, but each line has a claim to the other\'s throne.'))}">${T('kin house')}</span>`);
    const m = marOf(P.id, Q.id); if (m && m.w > 0.15) out.push(`<span class="tag ok" data-tip="${K.esc(T('Royal marriages make war between the courts rarer, and give each house a claim when the other\'s line fails.'))}">💍 ${T('married {t}', { t: K.when(m.t) })}</span>`);
    if (P.houseId && claimOf(P.houseId, Q.id)) out.push(`<span class="tag">${T('claim to their throne')}</span>`);
    if (Q.houseId && claimOf(Q.houseId, P.id)) out.push(`<span class="tag war">${T('they claim your throne')}</span>`);
    return out.join(' ');
  }
  function paint(data) {
    const col = {}; for (const P of ST.alive()) { const H = houseOf(P); if (H) col[P.id] = houseRGB(H); }
    for (const c of W.landIdx) { const o = F.own[c]; if (!o) continue; const k = col[o]; if (!k) continue; const j = c * 4; data[j] = k[0]; data[j + 1] = k[1]; data[j + 2] = k[2]; data[j + 3] = 175; }
  }
  function pixels(out, OW, OS) {
    const K = ST.uiKit;
    for (const k in mar) { const m = mar[k]; if (m.w < 0.2) continue; const A = by(m.a), B = by(m.b); if (!live(A) || !live(B)) continue; K.line(out, OW, OS, A.cap, B.cap, [255, 140, 200], 80 + 120 * m.w, [4, 4], false); }
    for (const J of ST.alive()) { const Sn = seniorOf(J); if (live(Sn)) K.line(out, OW, OS, Sn.cap, J.cap, [255, 205, 70], 220, null, true); }
  }
  function tip(c) {
    const P = by(F.own[c]); if (!live(P)) return ''; const H = houseOf(P); if (!H) return '';
    const n = rootCrowns(kr(H)).length;
    return T(n > 1 ? 'Ruled by {h} ({n} crowns)' : 'Ruled by {h}', { h: ST.uiKit.esc(label(H)), n });
  }
  // the polity tree (states-ui drawPolities, ui.treeLane): a thin bar in the ruling house's colour under each lane, and a gold
  // link from a senior crown to its junior partner at the start of a union
  function treeLane(g, P, y, laneH, X, end, yOf) {
    const hh = P.hsHist; if (!hh || !hh.length || laneH < 3) return;
    const t1 = P.died === null ? S.t : P.died;
    for (let i = 0; i < hh.length; i++) {
      const H = houses[hh[i][0]]; if (!H) continue;
      const a = Math.min(P.born, hh[i][1]), b = i + 1 < hh.length ? hh[i + 1][1] : t1;
      g.fillStyle = css(houseRGB(H)); g.fillRect(X(i ? a : P.born), y + laneH * 0.32, Math.max(1, X(b) - X(i ? a : P.born)), Math.max(1, laneH * 0.12));
    }
    if (P.unionWith && P.hsUnionT != null && yOf) { const ys = yOf(P.unionWith); if (ys != null) { const x = X(P.hsUnionT); g.strokeStyle = '#ffcd46aa'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, ys); g.lineTo(x, y); g.stroke(); } }
  }

  const mod = {
    order: 35,
    polFields: { houseId: null, hsHeir: null, hsReigns: () => [], hsHist: () => [], hsRk: null, unionWith: null, hsUnionT: null, hsWhole: null },
    transient: ['hsLast'],
    reset() { houses = {}; nextH = 1; kc.clear(); hVer++; mar = {}; tcl = []; tIdx.clear(); mIdx.clear(); st = freshStats(); seeded = false; appFor = 0; unionN = 0; },
    serialize: () => ({ houses, nextH, mar, tcl, st }),
    deserialize(o) {
      if (!o) { for (const P of E.list) { P.houseId = null; P.hsHist = []; } return; } // an older save: houses are rebuilt from the dynasties on the next tick
      houses = o.houses || {}; kc.clear(); hVer++;
      for (const P of E.list) if (P.houseId && !houses[P.houseId]) P.houseId = null; mar = o.mar || {}; tcl = Array.isArray(o.tcl) ? o.tcl : []; st = Object.assign(freshStats(), o.st || {}); seeded = true;
      nextH = o.nextH || Object.keys(houses).reduce((m, k) => Math.max(m, +k + 1), 1); reindex(); remar();
      unionN = E.list.filter(P => P.died === null && P.unionWith).length;
    },
    init() { st = freshStats(); },
    tick, polTick, polSlow, slow, strength, aiPolicy, warParts, treatyRate, legit, heirOf, faultCells, faultText, plans, act, dipPlans, dipAct, on,
    check() {
      const bad = [];
      for (const P of ST.alive()) {
        if (P.houseId && !houses[P.houseId]) bad.push(`P${P.id} house ${P.houseId} missing`);
        if (P.unionWith) { const Sn = by(P.unionWith); if (!Sn) bad.push(`P${P.id} union with missing ${P.unionWith}`); else if (Sn.unionWith) bad.push(`P${P.id} union with a junior ${Sn.id}`); }
        if (P.hsHeir && !Number.isFinite(P.hsHeir.disp)) bad.push(`P${P.id} heir NaN`);
      }
      for (const k in mar) if (!Number.isFinite(mar[k].w)) bad.push('marriage NaN ' + k);
      for (const c of tcl) if (!Number.isFinite(c.w)) bad.push('claim NaN');
      return bad;
    },
    lifetimes() {
      const q = (a, f) => { if (!a.length) return 0; const b = a.slice().sort((x, y) => x - y); return Math.round(b[Math.min(b.length - 1, Math.floor(f * b.length))]); };
      const t0 = st.t0 != null ? st.t0 : Infinity, ended = (st.spans || []).filter(x => x[0] <= t0).map(x => x[0] - x[1]);
      const living = ST.alive().filter(P => P.dynasty).map(P => P.dynasty.from - S.t);
      const all = ended.concat(ST.alive().filter(P => P.dynasty && P.dynasty.from <= t0).map(P => P.dynasty.from - S.t));
      return { ended: ended.length, med: q(ended, 0.5), p90: q(ended, 0.9), max: q(ended, 1), all: all.length, allMed: q(all, 0.5), allP90: q(all, 0.9), livMed: q(living, 0.5), livP90: q(living, 0.9), livMax: q(living, 1), ends: Object.assign({}, st.ends || {}), over1000: living.filter(v => v >= 1000).length };
    },
    debugSummary() {
      const L = ST.alive(), roots = new Map(); for (const P of L) { const H = houseOf(P); if (H) roots.set(kr(H), (roots.get(kr(H)) || 0) + 1); }
      const multi = [...roots.values()].filter(n => n > 1).length, maxC = Math.max(0, ...roots.values());
      const old = L.map(P => houseAge(rootOf(houseOf(P)))).reduce((m, v) => Math.max(m, v), 0);
      return `houses ${Object.keys(houses).length} (${roots.size} ruling roots, ${multi} with 2+ crowns, max ${maxC}, oldest ${Math.round(old)} y); ties ${Object.values(mar).filter(m => m.w > 0.15).length}; claims ${tcl.length}; unions now ${L.filter(P => P.unionWith).length}; ` +
        Object.entries(st).filter(([k, v]) => typeof v === 'number' && k !== 't0').map(([k, v]) => k + ' ' + v).join(', ') +
        (() => { const x = mod.lifetimes(); return `; dynasties begun in run: ${x.ended} ended (median ${x.med} y, p90 ${x.p90}, max ${x.max}); with the living ${x.all} (median ${x.allMed}, p90 ${x.allP90}); living now median ${x.livMed}, p90 ${x.livP90}, max ${x.livMax}, ≥1000 y: ${x.over1000}; ends ${Object.entries(x.ends).map(([k, v]) => k + ' ' + v).join(', ')}`; })();
    },
    ui: {
      click,
      sections: [{ tab: 'pol', html: policySection }, { tab: 'ovr', html: riskSection }, { tab: 'ann', html: houseSection }, { tab: 'wld', html: () => worldSection() }],
      relTags,
      chips: { marriage: 'royal marriage', kinHouse: 'one ruling house', union: 'personal union', throneClaim: 'claim to their throne', heirs: 'the heir', house: 'crowns of the house' },
      acts: {
        'houses.marry': ['💍 Arrange a marriage', 'A royal marriage: war between the courts becomes rarer, treaties easier, and each house gains a claim if the other\'s line fails. Cheap between courts of one faith; dear when they hold grievances or are far mightier.'],
        'houses.claim': ['👑 Press your claim to their throne', 'Win over their nobles to crown your king: the realm becomes a junior partner in a personal union. Cheap when their throne is weak or held by a child, and when your claim is fresh.'],
        'houses.unite': ['🧩 Unite the crowns', 'Merge the junior realm into yours. Cheap after a long union, between one people and one faith.'],
      },
      layers: [{ id: 'houses', label: 'Ruling houses', paint, pixels, legend: () => `<div>${T('Ruling houses')}</div><div class="cat"><span class="sw" style="background:linear-gradient(90deg,#c74,#7c4,#47c)"></span>${T('Realms by ruling house; cadet branches in lighter shades')}</div><div class="cat"><span class="bl" style="border-top:2px dashed #ff8cc8"></span>${T('Royal marriages')}</div><div class="cat"><span class="bl" style="border-top:3px solid #ffcd46"></span>${T('Personal unions')}</div>` }],
      tip,
      treeLane,
    },
  };
  ST.ext.register('houses', mod);
  // the API other modules use (docs/states-ext-api.md)
  ST.houses = { houseOf, ensureHouse, rootOf, label, kin, head, rootCrowns, tie, ties, marry, seniorOf, juniors, unionSet, claimOf, addThroneClaim, makeUnion, houseAge,
    get houses() { return houses; }, get marriages() { return mar; }, get claims() { return tcl; }, get stats() { return st; } };
})();
