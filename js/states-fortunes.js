// =====================================================================
// Fortunes: destinies and records for the fantasies of land, people, wealth and climate (docs/states-ext-api.md).
// Each destiny is a condition held, read from what the other pillars simulate: paddy heartlands and grain exports (sim.js,
// states-trade.js), the great acceleration (states-techs.js), the demographic transition (sim.js demoTick, States.realmDemo),
// living standards (P.wealthPC, states.js wealthProd) and the climate (states-climate.js). Nothing here changes the simulation;
// it only tracks the few things a destiny needs over time (how long a state has led the world in wealth, its population and
// wealth fifty years apart, the largest youth bulge it has come through, the sea level at its founding).
// API: States.ext.get('fortunes').ranks(P) → { wPct, popPct, grain } (its place in the world this slow tick).
// =====================================================================
'use strict';

(() => {
  if (typeof States === 'undefined' || !States.ext) return;
  const ST = States, S = Sim, W = World, E = ST.E, F = ST.fields;
  const T = window.T || ((s, v) => v ? s.replace(/\{(\w+)\}/g, (m, k) => v[k] != null ? v[k] : m) : s);
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
  const il = (P, k) => ST.il(P, k);
  const age = t => (t == null ? 0 : t - S.t);
  const BIG = 1e6; // states of at least a million people rank in the world tables

  // ---------------- tracking ----------------
  let ranks = new Map(); // P.id → { wPct, popPct, grain }
  function slow(dtY) {
    const L = ST.alive().filter(P => P.kind !== 'nomad' && P.pop >= BIG);
    const byW = [...L].sort((a, b) => (a.wealthPC || 0) - (b.wealthPC || 0)), byP = [...L].sort((a, b) => a.pop - b.pop);
    let gTot = 0; for (const P of L) gTot += Math.max(0, (P.trd && P.trd.exG && P.trd.exG[0]) || 0);
    ranks = new Map();
    const n = Math.max(1, L.length - 1);
    byW.forEach((P, i) => ranks.set(P.id, { wPct: L.length > 1 ? i / n : 0, popPct: 0, grain: 0 }));
    byP.forEach((P, i) => { const r = ranks.get(P.id); r.popPct = L.length > 1 ? i / n : 0; r.grain = gTot > 0 ? Math.max(0, (P.trd && P.trd.exG && P.trd.exG[0]) || 0) / gTot : 0; });
    const top = byW.length >= 3 ? byW[byW.length - 1] : null; // the richest people on earth, among at least three ranked states
    for (const P of ST.alive()) {
      P.fRichY = P === top ? (P.fRichY || 0) + dtY : 0;
    }
  }
  function polSlow(P, dtY) {
    // living standards and population every 50 years, the last 250 years kept
    const H = P.fHist || (P.fHist = []);
    if (!H.length || H[H.length - 1][0] - S.t >= 50) { H.push([S.t, +(P.wealthPC || 0).toFixed(3), Math.round(P.pop)]); if (H.length > 6) H.shift(); }
    // people on paddy land under the realm (its own paddy farmers and any subjects who farm paddies)
    if (S.paddyAt) {
      let pp = 0;
      for (const c of P.cl) { if (F.own[c] !== P.id) continue; const d = S.deme(F.dom[c]); if (d && d.techs.level('paddy') >= 0.5) pp += F.pop[c] * Math.min(1, 1.5 * S.paddyAt(c)); }
      P.fPaddy = pp;
    }
    // the great acceleration held: fertiliser and breeding both running strongly
    if (il(P, 'fertiliser') >= 0.8 && il(P, 'breeding') >= 0.8) { if (P.fGreenT == null) P.fGreenT = S.t; } else P.fGreenT = null;
    // the transition completed: few children, long lives
    const D = P.demo;
    if (D && D.stage >= 4 && D.tfr < 2.3) { if (P.fTransT == null) P.fTransT = S.t; } else P.fTransT = null;
    if (D) P.fBulge = Math.max(P.fBulge || 0, D.bulge || 0);
    // climate: an industrial realm through glacial cold; the sea at its founding
    const C = S.carbon || {};
    if (P.fSea0 == null) P.fSea0 = C.slr || 0;
    if ((P.mInd || 0) > 0.3 && S.climate && S.climate.Gt > 0.3) P.fWinterY = (P.fWinterY || 0) + dtY;
    const clim = ST.ext.get('climate');
    if (clim && clim.member(P) && il(P, 'geoeng') >= 0.8) { const ac = clim.accord(); if (ac && Math.abs(ac.geo || 0) > 0.3) P.fGeoY = (P.fGeoY || 0) + dtY; }
  }
  const hist = (P, yrs) => { const H = P.fHist || []; for (let i = H.length - 1; i >= 0; i--) if (H[i][0] - S.t >= yrs) return H[i]; return null; };
  const rk = P => ranks.get(P.id) || { wPct: 0, popPct: 0, grain: 0 };
  function worldEmisPC() { // tonnes a person a year, over industrial states
    const clim = ST.ext.get('climate'); if (!clim) return 0;
    let e = 0, p = 0; for (const P of ST.alive()) if ((P.mInd || 0) > 0.3) { e += clim.emissionsPC(P) * P.pop; p += P.pop; }
    return p > 0 ? e / p : 0;
  }
  let ePCc = { t: null, v: 0 };
  const ePC = () => { if (ePCc.t !== E.stT) ePCc = { t: E.stT, v: worldEmisPC() }; return ePCc.v; };

  // ---------------- destinies and records ----------------
  const RG = ST.recog;
  if (RG) {
    // land and people
    RG.destiny({ id: 'ricebowl', n: 'the rice bowl', ic: '🍚', desc: 'its paddies feed a hundred million people', minAge: 50, score: P => (P.fPaddy || 0) / 1e8 });
    RG.destiny({ id: 'breadbasket', n: 'breadbasket of the world', ic: '🌾', desc: 'a quarter of the grain that crosses borders is its harvest', minAge: 50, score: P => P.pop >= BIG ? rk(P).grain / 0.25 : 0 });
    RG.destiny({ id: 'greenrev', n: 'the green revolution', ic: '🌱', desc: 'fertiliser and bred seed have run in its fields for a century', score: P => P.fGreenT == null ? 0 : age(P.fGreenT) / 100 });
    RG.destiny({ id: 'billion', n: 'a billion souls', ic: '👥', desc: 'a billion people under one state', score: P => P.pop / 1e9 });
    // demography
    RG.destiny({ id: 'transition', n: 'through the transition', ic: '👪', desc: 'few children and long lives for a century, and the realm still stands', minAge: 100,
      score: P => P.fTransT == null ? 0 : age(P.fTransT) / 100 * (P.legit > 0.35 ? 1 : 0.8) });
    RG.destiny({ id: 'bulge', n: 'the youth bulge mastered', ic: '🧑', desc: 'a generation of young people came of age without tearing the realm apart',
      score: P => { const pk = P.fBulge || 0, now = (P.demo && P.demo.bulge) || 0; return pk < 0.06 ? 0 : Math.min(pk / 0.06, now < 0.3 * pk ? 1.2 : 0.5) * (P.legit > 0.3 ? 1 : 0.6); } });
    // wealth
    RG.destiny({ id: 'richest', n: 'the richest people on earth', ic: '💎', desc: 'a century as the wealthiest people per head in the world', score: P => (P.fRichY || 0) / 100 });
    RG.destiny({ id: 'malthus', n: 'out of the Malthusian trap', ic: '📈', desc: 'more people and richer people at once, for two centuries', minAge: 200,
      score: P => { const h = hist(P, 200); if (!h || !(h[1] > 0) || !(h[2] > 0)) return 0; const wr = (P.wealthPC || 0) / h[1], pr = P.pop / h[2]; return wr <= 1 || pr <= 1 ? 0 : Math.min(Math.log(wr) / Math.log(1.6), Math.log(pr) / Math.log(1.3)); } });
    RG.destiny({ id: 'golden', n: 'a golden age', ic: '🌅', desc: 'fewer people after plague or famine, and those who lived grew rich', hold: 0.6,
      score: P => { const h = hist(P, 100); if (!h || !(h[2] > 0) || !(h[1] > 0)) return 0; const drop = 1 - P.pop / h[2], rise = (P.wealthPC || 0) / h[1] - 1; return drop <= 0 || rise <= 0 ? 0 : Math.min(drop / 0.3, rise / 0.3); } });
    RG.destiny({ id: 'smallrich', n: 'small and rich', ic: '🪙', desc: 'among the smallest states, yet among the richest per head', minAge: 50,
      score: P => { if (P.pop < BIG) return 0; const r = rk(P); return Math.min((1 - r.popPct) / 0.6, r.wPct / 0.9); } });
    RG.destiny({ id: 'welfare', n: 'a welfare state', ic: '🏥', desc: 'wealthy, schooled and healthy, and its elites kept in check', minAge: 50,
      score: P => P.pop < BIG ? 0 : Math.min(il(P, 'publichealth') / 0.8, il(P, 'schooling') / 0.8, rk(P).wPct / 0.75, clamp((0.35 - (P.elite || 0)) / 0.2, 0, 1.5)) });
    // climate
    RG.destiny({ id: 'cleanpower', n: 'the clean industrial power', ic: '🌬', desc: 'factories at full stretch and a third of the carbon per head of other industrial states', minAge: 50,
      score: P => { const clim = ST.ext.get('climate'); const w = ePC(); if (!clim || !(w > 0) || (P.mInd || 0) < 0.3) return 0; return Math.min((P.mInd || 0) / 0.5, 0.35 * w / Math.max(1e-3, clim.emissionsPC(P))); } });
    RG.destiny({ id: 'accordkeeper', n: 'keeper of the accord', ic: '🌏', desc: 'it brought the world together on the climate and held it there for a century',
      score: P => { const clim = ST.ext.get('climate'), ac = clim && clim.accord(); return ac && ac.founder === P.id && clim.member(P) ? age(ac.t) / 100 : 0; } });
    RG.destiny({ id: 'thermostat', n: 'the hand on the thermostat', ic: '🛰', desc: 'for half a century its engineers have held the world\'s climate', score: P => (P.fGeoY || 0) / 50 });
    RG.destiny({ id: 'winter', n: 'the long winter', ic: '❄', desc: 'an industrial realm that has kept going through three centuries of glacial cold', score: P => (P.fWinterY || 0) / 300 });
    RG.destiny({ id: 'seas', n: 'survivor of the rising seas', ic: '🌊', desc: 'the sea has risen a metre on its long coasts, and it endures', minAge: 100,
      score: P => { const C = S.carbon || {}; const rise = (C.slr || 0) - (P.fSea0 || 0); return rise <= 0 ? 0 : Math.min(rise / 1, (P.coastShare || 0) / 0.25); } });
    RG.record({ id: 'wealthPC', n: 'Richest people per head', value: P => P.pop >= BIG ? P.wealthPC || 0 : 0, fmt: v => v.toFixed(1), min: 4,
      text: 'World record: the people of {p} are the richest per head the world has known ({v}).' });
  }

  ST.ext.register('fortunes', {
    order: 72,
    polFields: { fHist: () => [], fRichY: 0, fPaddy: 0, fGreenT: null, fTransT: null, fBulge: 0, fSea0: null, fWinterY: 0, fGeoY: 0 },
    reset() { ranks = new Map(); },
    slow, polSlow,
    ranks: P => rk(P),
    check() { const bad = []; for (const P of ST.alive()) if (!Array.isArray(P.fHist)) bad.push('fHist ' + P.id); return bad; },
    debugSummary() { const L = ST.alive().filter(P => P.pop >= BIG).sort((a, b) => (b.wealthPC || 0) - (a.wealthPC || 0)); return L.length ? `richest ${L[0].name} ${(L[0].wealthPC || 0).toFixed(2)}/head, ${L.length} ranked` : 'no ranked states'; },
  });
})();
