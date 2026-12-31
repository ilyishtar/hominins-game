// =====================================================================
// Satellites and divided nations (docs/states-ext-api.md §28). A patron keeps a satellite's regime in place for as long as
// its hold lasts; when the patron weakens, falls or changes its own regime, the satellites go their own way, one revolution
// making the next likelier (1989). Halves of a divided nation unite once nothing holds them apart (1990).
//  (a) Satellites: in the 1950 start the Soviet bloc's people's republics (patron: the Soviet Union); otherwise any state whose
//      regime a patron imposed (govern's gImp) or a client or puppet (alliances' grades).
//  (b) Hold (yearly): the patron alive and at peace with it × the same regime as the satellite (else 0.35) × the patron's
//      legitimacy × its size against its peak, squared (a shrinking empire) × (1 − 0.6 × its war weariness).
//  (c) Below 0.6 the satellite may turn: a peaceful revolution to liberal democracy, at a rate from the lost hold, its schools
//      and liberal neighbours, and the revolutions near it in the last six years. Above it, restless satellites rise now and
//      then and the patron crushes them (1953, 1956, 1968).
//  (d) Divided nations: states that share a nation (1950: Germany with West Berlin and the Saar; Korea) unite, the bigger
//      taking in the smaller, once they are at peace, kindred in regime, and no patron holds either apart from the other.
//      The last state of a nation takes its name.
//  (e) The player: as a satellite, break with the patron; as a patron, tighten the grip; toward the other half of the
//      nation, push for unity. All priced by how far they run against conditions.
// =====================================================================
'use strict';

(() => {
  if (typeof States === 'undefined' || !States.ext) return;
  const ST = States, S = Sim, W = World, E = ST.E;
  const T = (typeof window !== 'undefined' && window.T) || ((s, v) => v ? s.replace(/\{(\w+)\}/g, (m, k) => v[k] != null ? v[k] : m) : s);
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
  const by = id => ST.by(id), live = P => !!P && P.died === null;
  const il = (P, k) => P && P.inst ? (P.inst[k] || 0) : 0;
  // a named state (the 1950 states, the former colonies) reads without an article unless its name wants one ("the United Kingdom")
  const ARTICLE = /^(United|Soviet|People's|Republic|Netherlands|Federation|Union|Kingdom|Free|Saar|Dominican|Philippines|Vatican|Ivory|Gold|Gambia|Bahamas|Gaza|Faroe|Cayman|Seychelles|Maldives|Comoros|Solomon|Marshall|Central)|of/;
  const theOf = P => !P ? '' : P.customName ? (ARTICLE.test(P.customName) ? T('the {n}', { n: P.customName }) : P.customName) : ST.the(P);

  const HOLD = 0.6, DOMINO_YRS = 6, DOMINO_KM = 2500;
  // June 1950: the people's republics of the Soviet bloc, and the nations divided by the war's end
  const SAT1950 = { 'Soviet Union': ['Poland', 'Czechoslovakia', 'Hungary', 'Romania', 'Bulgaria', 'East Germany', 'Albania', 'Mongolia', 'North Korea'] };
  const NATIONS1950 = { Germany: ['West Germany', 'East Germany', 'West Berlin', 'Saar Protectorate'], Korea: ['South Korea', 'North Korea'] };

  const fresh = () => ({ acc: 0, init: false, thaws: [], unions: [], crushed: 0, elig: {}, seeded: false });
  let state = fresh();
  const regimeOf = P => { const M = ST.ext.get('modern'); return M && M.regimeOf ? M.regimeOf(P) : (P && P.government) || null; };
  const affinity = (P, Q) => { const M = ST.ext.get('modern'); return M && M.ideologyAffinity ? M.ideologyAffinity(P, Q) : 0; };
  const km = (a, b) => W.gcDist(W.lat[a], W.lon[a], W.lat[b], W.lon[b]);
  const mine = P => !!P && P.id === E.playerId;

  // ---------------- satellites ----------------
  function patronOf(P) {
    if (!P) return null;
    if (P.stPatron) return by(P.stPatron.id) || null;
    if (P.gImp && P.gImp.by != null) return by(P.gImp.by) || null;
    const A = ST.alliances, g = A && A.gradeOf ? A.gradeOf(P) : null;
    if ((g === 'puppet' || g === 'client') && P.overlord) return by(P.overlord) || null;
    return null;
  }
  function holdParts(P, Pa) {
    if (!live(Pa)) return { v: 0, parts: { fallen: 0 } };
    const rp = regimeOf(Pa), rs = regimeOf(P);
    const parts = {
      sameRegime: rp && rp === rs ? 1 : 0.35,
      legitimacy: clamp((Pa.legit - 0.15) / 0.4, 0, 1),
      shrinking: Math.pow(clamp(Pa.pop / Math.max(1, Pa.stPeak || Pa.pop), 0, 1), 2),
      weariness: 1 - 0.6 * (Pa.mWeary || 0),
      atWar: ST.atWar(Pa.id, P.id) ? 0 : 1,
      grip: P.stGrip != null && P.stGrip - S.t < 10 ? 1.3 : 1,
    };
    let v = 1; for (const k in parts) v *= parts[k];
    return { v: clamp(v, 0, 1), parts };
  }
  const hold = (P, Pa) => holdParts(P, Pa).v;
  function domino(P) {
    let s = 0; for (const x of state.thaws) { const age = x.t - S.t; if (age < 0 || age > DOMINO_YRS || x.id === P.id) continue; const d = km(P.cap, x.c); if (d < DOMINO_KM) s += (1 - age / DOMINO_YRS) * (1 - d / DOMINO_KM); }
    return clamp(s, 0, 1);
  }
  function liberalNeighbours(P) {
    if (!P.front || !P.front.size) return 0; let n = 0, l = 0;
    for (const o of P.front.keys()) { const Q = by(o); if (!live(Q) || Q === P) continue; n++; if (regimeOf(Q) === 'liberal') l++; }
    return n ? l / n : 0;
  }
  function thaw(P, Pa, paid) {
    const from = regimeOf(P);
    if (from !== 'liberal') {
      if (ST.govern && ST.govern.setForm && ST.govern.forms && ST.govern.forms.liberal) ST.govern.setForm(P, 'liberal', 'revolution');
      P.mReg = 'liberal'; P.mRegT = S.t;
    }
    P.stPatron = null; if (P.gImp) P.gImp = null; P.stFree = { t: S.t, from: Pa ? Pa.id : null };
    P.legit = Math.max(P.legit, 0.55);
    state.thaws.push({ t: S.t, id: P.id, n: P.name, c: P.cap, from: Pa ? Pa.name : '' }); if (state.thaws.length > 200) state.thaws.shift();
    ST.chron(P, live(Pa)
      ? T('Revolution in {p}: crowds fill the squares, the old regime gives way without a shot, and free elections follow. {q} no longer holds it.', { p: theOf(P), q: theOf(Pa) })
      : T('Revolution in {p}: with its patron gone, the old regime gives way without a shot, and free elections follow.', { p: theOf(P) }),
      { icon: '🕯', key: mine(P) || mine(Pa) || paid, big: true, world: true });
    ST.ext.event('thaw', { P, patron: Pa || null, from, paid: !!paid });
  }
  function crush(P, Pa) {
    P.stCrushT = S.t; state.crushed++;
    P.legit = clamp(P.legit + 0.05, 0, 1); Pa.legit = Math.max(0.01, Pa.legit - 0.02); Pa.mWeary = Math.min(1, (Pa.mWeary || 0) + 0.02);
    if (ST.memory) ST.memory.addGrievance(P.id, Pa.id, 0.4, 'a rising crushed');
    ST.chron(P, T('A rising in {p} against the regime: {q} sends in its tanks, and the rising is crushed.', { p: theOf(P), q: theOf(Pa) }), { icon: '🛡', key: mine(P) || mine(Pa), big: P.pop > 5e6, world: P.pop > 5e6 });
  }
  function satYear(P, dt) {
    if (il(P, 'nationalism') < 0.5) return; // revolutions to free elections belong to the age of mass politics
    const Pa = patronOf(P); if (!Pa) return;
    if (live(Pa) && Pa.id === P.id) { P.stPatron = null; return; }
    const h = hold(P, Pa), dom = domino(P);
    if (h < HOLD) {
      const pull = 0.4 + 0.3 * il(P, 'schooling') + 0.3 * liberalNeighbours(P);
      const rate = 1.2 * (HOLD - h) * pull + 0.6 * dom;
      if (Math.random() < 1 - Math.exp(-rate * dt)) thaw(P, Pa);
    } else if (live(Pa) && (P.stCrushT == null || P.stCrushT - S.t >= 12)) {
      const rest = clamp(0.45 - P.legit, 0, 0.45) + 0.2 * dom;
      if (rest > 0.05 && Math.random() < 1 - Math.exp(-0.04 * dt * rest / 0.45)) crush(P, Pa);
    }
  }

  // ---------------- divided nations ----------------
  function apart(A, B) { // what keeps two halves of a nation apart, or null
    if (ST.atWar(A.id, B.id)) return T('they are at war');
    const ra = regimeOf(A), rb = regimeOf(B);
    if (ra && rb && ra !== rb && affinity(A, B) < 0.6) return T('their regimes are opposed');
    for (const [X, Y] of [[A, B], [B, A]]) {
      const Pa = patronOf(X);
      if (live(Pa) && Pa !== Y && hold(X, Pa) >= 0.5 && regimeOf(Pa) !== regimeOf(Y)) return T('{p} holds {x} apart', { p: Pa.name, x: X.name });
    }
    return null;
  }
  function unite(big, small, paid) {
    const nation = big.stNation;
    for (const c of small.cl) if (ST.fields.own[c] === small.id) { ST.claim(big, c); big.cl.push(c); }
    const rest = ST.alive().filter(Q => Q !== big && Q !== small && Q.stNation === nation);
    ST.chron(big, T('Unity: {s} joins {b}, and the divided {n} nation draws together.', { s: theOf(small), b: theOf(big), n: T(nation) }), { icon: '🤝', key: mine(big) || mine(small) || paid, big: small.pop > 5e6, world: small.pop > 5e6 });
    state.unions.push({ t: S.t, a: big.id, an: big.name, b: small.name, n: nation });
    if (mine(small) && ST.lead) ST.lead(big.id);
    ST.ext.event('union', { P: big, Q: small, how: 'nation' });
    ST.endPolity(small, big, T('united with {p}', { p: big.name }));
    if (!rest.length && big.customName !== T(nation)) { big.customName = T(nation); big.name = big.customName; big.base = nation; }
  }
  function nationsYear(dt) {
    const groups = new Map();
    for (const P of ST.alive()) if (P.stNation) { if (!groups.has(P.stNation)) groups.set(P.stNation, []); groups.get(P.stNation).push(P); }
    for (const [n, L] of groups) {
      if (L.length < 2) continue;
      L.sort((a, b) => b.pop - a.pop); const big = L[0];
      for (const small of L.slice(1)) {
        const k = ST.pairKey(big.id, small.id);
        if (apart(big, small)) { delete state.elig[k]; continue; }
        if (state.elig[k] == null) { state.elig[k] = S.t; continue; }
        if (state.elig[k] - S.t >= 1 && Math.random() < 1 - Math.exp(-0.3 * dt)) { delete state.elig[k]; unite(big, small); return; } // one union a year
      }
    }
  }

  // ---------------- the yearly step ----------------
  function init1950() {
    state.init = true; if (S.scenario !== '1950') return;
    const byName = n => ST.alive().find(P => P.histId === n);
    for (const [pn, list] of Object.entries(SAT1950)) { const Pa = byName(pn); if (!Pa) continue; for (const n of list) { const P = byName(n); if (P) P.stPatron = { id: Pa.id, t: S.t }; } }
    for (const [nation, list] of Object.entries(NATIONS1950)) for (const n of list) { const P = byName(n); if (P) P.stNation = nation; }
  }
  function advance(dtY, step) {
    if (!ST.alive().length) return;
    state.acc += dtY; if (state.acc < step - 1e-8) return;
    const dt = state.acc; state.acc = 0;
    if (!state.init) init1950();
    for (const P of ST.alive()) P.stPeak = Math.max(P.stPeak || 0, P.pop);
    for (const P of ST.alive()) satYear(P, dt);
    nationsYear(dt);
    state.seeded = true;
  }

  // ---------------- paid acts ----------------
  function plans(P) {
    const out = [], Pa = patronOf(P);
    if (Pa && live(P) && il(P, 'nationalism') >= 0.5) { const h = hold(P, Pa); out.push({ act: 'break', cost: ST.price(P, 15) * (0.4 + 2 * h) * (live(Pa) && Pa.mNuke != null ? 1.3 : 1), reason: null, h }); }
    const sats = ST.alive().filter(Q => patronOf(Q) === P);
    if (sats.length) out.push({ act: 'grip', cost: ST.price(P, 8) * (0.6 + 0.4 * sats.length) * (1.6 - Math.min(...sats.map(Q => hold(Q, P)))),
      reason: sats.every(Q => Q.stGrip != null && Q.stGrip - S.t < 10) ? T('the grip was tightened recently') : null });
    return out;
  }
  function act(P, a) {
    if (a === 'break') { const Pa = patronOf(P); if (!Pa) return false; thaw(P, Pa, true); if (live(Pa) && ST.memory) ST.memory.addGrievance(Pa.id, P.id, 0.5, 'defection'); return true; }
    if (a === 'grip') {
      for (const Q of ST.alive().filter(Q => patronOf(Q) === P)) Q.stGrip = S.t;
      P.legit = Math.max(0.01, P.legit - 0.02);
      ST.chron(P, T('{p} tightens its grip on its satellites: advisers, garrisons and purges.', { p: theOf(P) }), { icon: '🛡', key: true });
      return true;
    }
    return false;
  }
  function dipPlans(P, Q, add, ctx) {
    if (!P.stNation || P.stNation !== Q.stNation || ctx.war) return;
    const why = apart(P, Q);
    add('satellites.unite', 14 * ctx.sz * (Q.pop > P.pop ? 1.4 : 1) * (why ? 2 : 1), why || ctx.cool, {});
  }
  function dipAct(P, Q, a) {
    if (a !== 'satellites.unite' || apart(P, Q)) return;
    const [big, small] = P.pop >= Q.pop ? [P, Q] : [Q, P];
    unite(big, small, true);
  }

  // ---------------- UI ----------------
  const HCHIPS = { sameRegime: 'the same regime', legitimacy: 'the patron\'s legitimacy', shrinking: 'the patron shrinking', weariness: 'war weariness', atWar: 'at war', grip: 'a tightened grip', fallen: 'the patron has fallen' };
  function ovrSection(P, own) {
    const K = ST.uiKit, esc = K.esc, Pa = patronOf(P), sats = ST.alive().filter(Q => patronOf(Q) === P);
    if (!Pa && !sats.length && !P.stNation) return '';
    let h = '';
    const pl = own ? ST.ext.plans(P).filter(x => x.mod === 'satellites') : [];
    if (Pa) {
      const hp = holdParts(P, Pa), tip = Object.entries(hp.parts).map(([k, v]) => `${T(HCHIPS[k] || k)} ×${v.toFixed(2)}`).join(', ');
      h += `<div class="lbl" data-tip="${esc(T('A patron keeps this regime in place. When its hold weakens — the patron loses legitimacy, shrinks, tires of war or changes its own regime — the people may turn to free elections, and one revolution makes the next likelier.'))}">${T('🛡 Satellite ⓘ')}</div>`;
      h += `<div class="small" data-tip="${esc(tip)}">${T('Held by {p}', { p: `<span data-pid="${Pa.id}">${esc(Pa.name)}</span>` })} ${K.bar(hp.v, hp.v >= HOLD ? 'war' : 'trade')} ${K.pct(hp.v)}</div>`;
      const b = pl.find(x => x.act === 'break'); if (b) h += K.tpButton('data-xact="satellites:break"', T('🕯 Break with the patron'), b.cost, b.key, b.reason, T('Free elections and a new course: cheap when the patron\'s hold is weak, dear while it is strong. The patron will hold it against you.'));
    }
    if (sats.length) {
      h += `<div class="lbl">${T('🛡 Satellites')}</div>`;
      for (const Q of sats) h += `<div class="small"><span data-pid="${Q.id}">${esc(Q.name)}</span> ${K.bar(hold(Q, P), 'war')} ${K.pct(hold(Q, P))}</div>`;
      const g = pl.find(x => x.act === 'grip'); if (g) h += K.tpButton('data-xact="satellites:grip"', T('🛡 Tighten the grip'), g.cost, g.key, g.reason, T('Advisers, garrisons and purges: your hold on every satellite is a third stronger for ten years, at some cost in legitimacy.'));
    }
    if (P.stNation) {
      const L = ST.alive().filter(Q => Q !== P && Q.stNation === P.stNation);
      if (L.length) h += `<div class="small" data-tip="${esc(T('States of one divided nation unite once they are at peace, kindred in regime, and no patron holds either apart.'))}">🤝 ${T('The divided {n} nation', { n: T(P.stNation) })}: ${L.map(Q => { const why = apart(P, Q); return `<span data-pid="${Q.id}">${esc(Q.name)}</span>${why ? ' (' + esc(why) + ')' : ' (' + T('nothing holds them apart') + ')'}`; }).join(', ')}</div>`;
    }
    return h;
  }
  function wldSection() {
    const K = ST.uiKit, esc = K.esc, sats = ST.alive().filter(Q => patronOf(Q));
    if (!sats.length && !state.thaws.length && !state.unions.length) return '';
    let h = `<div class="lbl" data-tip="${esc(T('States whose regimes a patron keeps in place, the revolutions that freed them, and divided nations made whole.'))}">${T('🛡 Satellites & divided nations ⓘ')}</div>`;
    if (sats.length) h += `<div class="small">${T('{n} satellites', { n: sats.length })}: ${sats.map(Q => `<span data-pid="${Q.id}">${esc(Q.name)}</span> ${K.pct(hold(Q, patronOf(Q)))}`).join(', ')}</div>`;
    for (const x of state.thaws.slice(-6).reverse()) h += `<div class="small">🕯 ${K.when(x.t)}: <span data-pid="${x.id}">${esc(x.n)}</span></div>`;
    for (const u of state.unions.slice(-4).reverse()) h += `<div class="small">🤝 ${K.when(u.t)}: ${T('{s} joins {b}', { s: esc(u.b), b: esc(u.an) })}</div>`;
    if (state.crushed) h += `<div class="small m">${T('{n} risings crushed', { n: state.crushed })}</div>`;
    return h;
  }
  function relTags(P, Q) {
    const K = ST.uiKit, out = [];
    if (patronOf(Q) === P) out.push(`<span class="tag" data-tip="${K.esc(T('Its regime rests on your hold.'))}">${T('your satellite')}</span>`);
    if (patronOf(P) === Q) out.push(`<span class="tag war" data-tip="${K.esc(T('They keep your regime in place.'))}">${T('your patron')}</span>`);
    if (P.stNation && P.stNation === Q.stNation) out.push(`<span class="tag" data-tip="${K.esc(T('Two states of one nation.'))}">${T('one nation')}</span>`);
    return out.join(' ');
  }

  ST.ext.register('satellites', {
    order: 66,
    polFields: { stPatron: null, stNation: null, stPeak: 0, stGrip: null, stCrushT: null, stFree: null },
    reset() { state = fresh(); },
    serialize: () => state,
    deserialize(o) { state = o && o.thaws ? Object.assign(fresh(), o) : Object.assign(fresh(), { init: true }); },
    month(dtY) { advance(dtY, 1); },
    tick(dtY, monthly) { if (!monthly) advance(dtY, 5); },
    on: {
      // a state born of another keeps its nation when its rulers are the same people
      secession({ P, Q }) { if (P && Q && P.stNation && Q.deme === P.deme) Q.stNation = P.stNation; },
    },
    // a patron does not invade a satellite whose regime it holds (it crushes risings instead), nor a held satellite its patron
    warParts(P, Q, parts) {
      if (patronOf(Q) === P && hold(Q, P) >= HOLD) parts.satellite = 0.08;
      else if (patronOf(P) === Q && hold(P, Q) >= HOLD) parts.satellite = 0.15;
    },
    plans, act, dipPlans, dipAct,
    check() { const bad = []; for (const P of ST.alive()) if (P.stPatron && P.stPatron.id === P.id) bad.push(P.name + ' is its own patron'); return bad; },
    debugSummary: () => `satellites ${ST.alive().filter(Q => patronOf(Q)).length}, revolutions ${state.thaws.length}, crushed ${state.crushed}, unions ${state.unions.length}`,
    // API
    patronOf, hold, holdParts, apart, thaws: () => state.thaws, unions: () => state.unions,
    ui: {
      sections: [{ tab: 'ovr', html: ovrSection }, { tab: 'wld', html: wldSection }],
      relTags, chips: { satellite: 'satellite and patron' },
      acts: { 'satellites.unite': ['🤝 Unite the nation', 'Bring the two states of one nation together: the larger takes in the smaller. Possible only when nothing holds them apart; dearer for the smaller partner.'] },
    },
  });
})();
