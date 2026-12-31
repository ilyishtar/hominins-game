// =====================================================================
// Impacts and solar storms of the record: scripted at their real dates (never random repeats), whatever the game state.
//  (a) Impacts of the last 2 Myr with dated craters or airbursts (the Younger Dryas impact hypothesis is not included: it
//      is not supported by the evidence). Energy from crater size, then a lethal and a damage radius; people in those cells
//      die or suffer, the land is scarred (Impacts.scar, read by sim.js computeK) and recovers over decades. The largest
//      leave a short impact winter: a few years, far shorter than a game step, so it is counted as one bad year for every
//      people on Earth (a small share dies). Craters are drawn on the map from the date of their impact (or from the start
//      when older), tektite strewn fields on the Impacts map layer.
//  (b) Solar storms: the Carrington event (1859) and the Miyake extreme solar particle events found in tree rings. They
//      touch only technology: telegraphs, power grids, satellites. A pre-industrial world sees nothing (no aurora simulation).
// Energy scaling. Final crater diameter D (km) → impact energy E: transient crater D/1.25 (simple) or the complex-crater
// relation (Collins, Melosh & Marcus 2005, Earth Impact Effects Program) give E ∝ D^~3.4 for a stony asteroid at 17–20 km/s
// and 45°; anchored on Meteor Crater (1.19 km) ≈ 10 Mt (Kring 2007: 2.5–10 Mt). Airbursts carry their own energy.
// Damage radii scale with E^(1/3) like any blast: the 1908 Tunguska airburst (~10–15 Mt) flattened ~2,150 km² of forest
// (radius ~26 km, the ~2 psi line) → damage radius 12 km × E^(1/3); lethal (heavy blast, thermal, ejecta) about half that
// for airbursts and 7 km × E^(1/3) for surface impacts, whose fireball and ejecta add to the blast.
// =====================================================================
'use strict';

const Impacts = (() => {
  const T = (typeof window !== 'undefined' && window.T) || ((s, v) => v ? s.replace(/\{(\w+)\}/g, (m, k) => v[k] != null ? v[k] : m) : s);
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
  const gameT = ce => 2026 - ce;       // a CE year on the game clock (years before 2026)
  const BCE = y => 2026 + y - 1;        // a BCE year (no year 0)

  /* ---------------- the record ----------------
     t: years before 2026; D: final crater diameter (km) or E: airburst energy (Mt); src: dating and size. */
  const EVENTS = [
    { id: 'bosumtwi', n: 'Bosumtwi', lat: 6.50, lon: -1.41, t: 1.07e6, D: 10.5, tek: 'ivory',
      src: 'Koeberl et al. 1997 (1.07 ± 0.05 Ma, 40Ar/39Ar on Ivory Coast tektites); 10.5 km; Earth Impact Database' },
    { id: 'zhamanshin', n: 'Zhamanshin', lat: 48.35, lon: 60.93, t: 0.9e6, D: 14, tek: 'irgiz',
      src: 'Earth Impact Database (0.9 ± 0.1 Ma; ~14 km); irgizite glasses' },
    { id: 'pantasma', n: 'Pantasma', lat: 13.37, lon: -85.95, t: 8.04e5, D: 14,
      src: 'Rochette et al. 2019 (804 ± 9 ka; ~14 km)' },
    { id: 'australasian', n: 'Bolaven (Australasian tektites)', lat: 15.2, lon: 106.3, t: 7.88e5, D: 17, tek: 'australasian',
      src: 'Jourdan et al. 2019 (788.1 ± 2.8 ka, the tektites); source crater proposed beneath the Bolaven volcanic field, southern Laos, ~17 × 13 km (Sieh et al. 2020, PNAS) — the location is not certain' },
    { id: 'lonar', n: 'Lonar', lat: 19.98, lon: 76.51, t: 5.76e5, D: 1.88,
      src: 'Jourdan et al. 2011 (576 ± 47 ka, replacing the older ~50 ka); 1.88 km' },
    { id: 'wolfecreek', n: 'Wolfe Creek', lat: -19.17, lon: 127.80, t: 1.2e5, D: 0.875,
      src: 'Barrows et al. 2019 (120 ± 9 ka); 0.875 km' },
    { id: 'meteor', n: 'Meteor Crater', lat: 35.03, lon: -111.02, t: 4.9e4, D: 1.19,
      src: 'Sutton 1985 / Phillips et al. 1991 (49 ± 3 ka); 1.19 km; ~10 Mt (Kring 2007)' },
    { id: 'tenoumer', n: 'Tenoumer', lat: 22.92, lon: -10.40, t: 2.14e4, D: 1.9,
      src: 'Storzer et al. (21.4 ± 9.7 ka, fission track; range ~12–31 ka); 1.9 km' },
    { id: 'macha', n: 'Macha', lat: 59.98, lon: 118.0, t: 7.3e3, D: 0.3,
      src: 'Earth Impact Database (< 7.3 ka); five craters, largest ~0.3 km' },
    { id: 'henbury', n: 'Henbury', lat: -24.57, lon: 133.15, t: 4.7e3, D: 0.157,
      src: 'Earth Impact Database (4.2 ± 1.9 ka; cosmogenic ~4.7 ka); 13 craters, largest 0.157 km' },
    { id: 'campo', n: 'Campo del Cielo', lat: -27.63, lon: -61.70, t: 4.5e3, D: 0.115,
      src: 'Cassidy et al.; ~4,000–4,500 radiocarbon years; craters to ~0.1 km' },
    { id: 'kaali', n: 'Kaali', lat: 58.37, lon: 22.67, t: 3.5e3, D: 0.11, folk: true,
      src: 'Losiak et al. 2016 (~3,500 cal BP; earlier estimates to ~7,500 BP); main crater 0.11 km; possibly remembered in Baltic and Finnish folklore' },
    { id: 'tunguska', n: 'Tunguska', lat: 60.89, lon: 101.89, t: gameT(1908), E: 12, air: true, alt: 8,
      src: 'airburst of 30 June 1908 at ~5–10 km, ~10–15 Mt; ~2,150 km² of forest flattened, few if any deaths reported (Boslough & Crawford 2008)' },
    { id: 'chelyabinsk', n: 'Chelyabinsk', lat: 54.82, lon: 61.12, t: gameT(2013), E: 0.45, air: true, alt: 30, hurtOnly: true,
      src: 'airburst of 15 February 2013 at ~30 km, ~0.4–0.5 Mt; ~1,500 people hurt, mostly by broken glass, none killed (Popova et al. 2013)' },
  ];
  // tektite strewn fields: [centre lat, centre lon, half-height deg, half-width deg] ellipses (approximate outlines)
  const STREWN = {
    australasian: { n: 'Australasian strewn field', box: [[-5, 112, 32, 40]], src: 'Glass & Simonson 2013: southern China and Indochina to Australia, the Indian Ocean and (microtektites) Antarctica; ~10–20% of Earth\'s surface' },
    ivory: { n: 'Ivory Coast strewn field', box: [[6, -8, 6, 12]], src: 'Ivory Coast tektites and eastern Atlantic microtektites (Glass et al. 1991)' },
    irgiz: { n: 'Irgizites', box: [[48.35, 60.93, 1.5, 2]], src: 'irgizites around Zhamanshin' },
  };
  /* Solar storms: strength relative to the Carrington event (1). Miyake events from radiocarbon spikes in tree rings; their
     particle fluence is far above any storm of the instrument era (Usoskin et al. 2013; Mekhaldi et al. 2015); the 774 CE event
     is taken as ~10× Carrington-class, the ~12,350 BCE one about twice 774 (Bard et al. 2023). All strengths are rough. */
  const STORMS = [
    { id: 'm12350', n: 'Extreme solar storm (~12,350 BCE)', t: BCE(12350), s: 20, src: 'Bard et al. 2023 (~14,300 years ago; the largest known, ~2× 774 CE)' },
    { id: 'm7176', n: 'Extreme solar storm (7176 BCE)', t: BCE(7176), s: 10, src: 'Paleari et al. 2022' },
    { id: 'm5259', n: 'Extreme solar storm (5259 BCE)', t: BCE(5259), s: 7, src: 'Miyake et al. 2021' },
    { id: 'm660', n: 'Extreme solar storm (~660 BCE)', t: BCE(660), s: 8, src: 'O\'Hare et al. 2019' },
    { id: 'm774', n: 'Extreme solar storm (774 CE)', t: gameT(774), s: 10, src: 'Miyake et al. 2012' },
    { id: 'm993', n: 'Extreme solar storm (993 CE)', t: gameT(993), s: 6, src: 'Miyake et al. 2013' },
    { id: 'carrington', n: 'The Carrington event', t: gameT(1859), s: 1, src: '1–2 September 1859: telegraph systems failed and sparked across Europe and North America (Cliver & Dietrich 2013)' },
  ];

  // ---------------- physics ----------------
  const energy = e => e.E != null ? e.E : 10 * Math.pow(e.D / 1.19, 3.4);           // Mt TNT
  const radii = e => { const c = Math.cbrt(energy(e)); return { kill: e.air ? Math.max(0, 3.5 * c - (e.alt || 0)) : 7 * c, harm: 12 * c }; }; // km; an airburst high up (alt, km) spends its blast on the air above
  const winter = e => { const E = energy(e); return E < 5e3 ? 0 : clamp(0.012 * Math.sqrt(E / 1e4), 0, 0.08); }; // share of people lost to one impact-winter year

  // ---------------- state ----------------
  let scar = null; // per cell: share of capacity lost to the blast and fires (recovers over decades); read by sim.js computeK
  const fresh = () => ({ done: {}, storms: {}, log: [] });
  function ensure(S, W) { if (!S.impacts) S.impacts = fresh(); if (!scar || scar.length !== W.N) scar = new Float32Array(W.N); return S.impacts; }
  // a new game: what happened before the start is history (craters already there); nothing fires for it
  function init(S, W) {
    S.impacts = fresh(); scar = new Float32Array(W.N);
    for (const e of EVENTS) if (e.t > S.t) S.impacts.done[e.id] = 'before';
    for (const s of STORMS) if (s.t > S.t) S.impacts.storms[s.id] = 'before';
  }

  function strike(S, W, e) {
    const st = S.impacts, r = radii(e), la = e.lat, lo = e.lon;
    let killed = 0, harmed = 0, near = 0; const peoples = new Set();
    for (let q = 0; q < W.landIdx.length; q++) {
      const c = W.landIdx[q]; if (Math.abs(W.lat[c] - la) > r.harm / 111 + 1.5) continue;
      const dk = W.gcDist(la, lo, W.lat[c], W.lon[c]); if (dk > r.harm + 60) continue;
      // the share of the ~1° cell (radius ~ √(area/π)) that lies inside each radius
      const cr = Math.sqrt(W.area[c] / Math.PI), inK = clamp((r.kill - dk + cr) / (2 * cr), 0, 1), inH = clamp((r.harm - dk + cr) / (2 * cr), 0, 1);
      if (inH <= 0) continue;
      const lost = e.hurtOnly ? 0 : 0.95 * inK + (e.air ? 0.05 : 0.25) * Math.max(0, inH - inK); // most within the lethal radius; beyond it a quarter after an impact (blast, fires, the winter after), few under an airburst
      scar[c] = Math.max(scar[c], clamp(0.9 * inK + 0.4 * (inH - inK), 0, 0.95));
      for (const d of S.alive()) { const v = d.dens[c]; if (!(v > 0)) continue; const k = v * lost; d.dens[c] = v - k; d.total = Math.max(0, d.total - k); killed += k; harmed += v; near++; peoples.add(d); d.kDirty = true; }
    }
    // the impact winter: a few years of cold and failed harvests, shorter than a game step (one bad year for everyone)
    const w = winter(e); let wKill = 0;
    if (w > 0) for (const d of S.alive()) { const f = w * (d.techs && d.techs.level('agriculture') >= 0.5 ? 1.5 : 1); for (let q = 0; q < W.landIdx.length; q++) { const c = W.landIdx[q], v = d.dens[c]; if (v > 0) { d.dens[c] = v * (1 - f); wKill += v * f; } } d.total *= 1 - f; d.kDirty = true; }
    for (const d of S.alive()) d.kDirty = true;
    st.done[e.id] = S.t; st.log.push({ id: e.id, t: S.t, killed: Math.round(killed), winter: Math.round(wKill) });
    const E = energy(e), Etxt = E >= 1000 ? T('{n} gigatons', { n: (E / 1000).toFixed(E >= 1e4 ? 0 : 1) }) : E >= 1 ? T('{n} megatons', { n: E.toFixed(E >= 10 ? 0 : 1) }) : T('{n} kilotons', { n: Math.round(E * 1000) });
    const who = peoples.size ? T('{list} lived within reach: {k} died.', { list: [...peoples].slice(0, 3).map(d => d.name).join(', '), k: fmt(killed) }) : T('No one lived within reach to see it.');
    const what = e.air ? T('An asteroid explodes in the air over {n} ({e}): forests are flattened for tens of kilometres.', { n: T(e.n), e: Etxt })
      : T('An asteroid strikes at {n} ({e}), leaving a crater {d} km across.', { n: T(e.n), e: Etxt, d: e.D >= 1 ? e.D.toFixed(1) : e.D.toFixed(2) });
    const win = w > 0 ? ' ' + T('Dust and soot dim the Sun for a few years: harvests and game fail across the world ({k} lost).', { k: fmt(wKill) }) : '';
    S.log('disaster', what + ' ' + who + win + (e.folk && peoples.size ? ' ' + T('The fire from the sky may live on in their stories.') : ''), la, lo, killed > 1000 || E >= 1e4, { icon: '☄', iconId: 'event-impact' });
    S.emit('impact', e);
  }
  const fmt = n => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? Math.round(n / 1e3) + 'k' : String(Math.round(n));

  // ---------------- solar storms: only technology suffers ----------------
  function storm(S, s) {
    const st = S.impacts; st.storms[s.id] = S.t;
    const ST = typeof States !== 'undefined' && States.alive ? States : null; if (!ST) return;
    const space = ST.ext && ST.ext.get ? ST.ext.get('space') : null;
    const hit = [];
    for (const P of ST.alive()) {
      const il = k => ST.il(P, k), wire = il('telegraph'), grid = Math.min(1, il('electricity') * Math.max(0.3, P.mInd || 0));
      const sats = space && space.done ? (space.done(P).apps != null ? 1 : space.done(P).satellite != null ? 0.5 : 0) : 0;
      const vuln = 0.06 * wire + 0.5 * grid + 0.25 * sats; if (vuln < 0.01) continue;
      const harm = clamp(vuln * s.s / 10, 0, 1); // 1 ≈ a modern grid and fleet of satellites under a 774-class storm
      P.shock = (P.shock || 0) + 0.45 * harm;
      if (grid > 0) P.mInd = Math.max(0, (P.mInd || 0) * (1 - 0.35 * Math.min(1, grid * s.s / 10))); // transformers burn: years without full power
      if (sats > 0 && s.s >= 1) P.stormOut = S.t - Math.min(10, Math.round(s.s)); // satellites dead until replaced
      P.treasury = Math.max(0, (P.treasury || 0) - harm);
      hit.push([P, harm]);
    }
    if (!hit.length) return; // a world without wires or satellites notices nothing (no aurora simulation)
    hit.sort((a, b) => b[1] - a[1]);
    const worst = hit[0][1], P0 = hit[0][0];
    const txt = worst < 0.05 ? T('{n}: telegraph lines spark and fail for a few days; operators run messages on the storm current alone.', { n: T(s.n) })
      : worst < 0.4 ? T('{n}: power grids trip and satellites fail; {p} and {k} other states lose weeks of power and communication.', { n: T(s.n), p: P0.name, k: hit.length - 1 })
      : T('{n}: transformers burn out across whole continents and the satellites go dark; {p} faces years without full power.', { n: T(s.n), p: P0.name });
    ST.chron(P0, txt, { detail: { icon: '🌞', iconId: 'event-solar-storm' }, type: 'disaster', key: true, big: worst >= 0.4 });
  }

  // ---------------- per step (called by sim.js after the climate) ----------------
  function step(S, W) {
    const st = ensure(S, W);
    for (const e of EVENTS) if (st.done[e.id] == null && S.t <= e.t) strike(S, W, e);
    for (const s of STORMS) if (st.storms[s.id] == null && S.t <= s.t) storm(S, s);
    // land recovers: forests regrow within decades (an e-fold of ~40 years)
    if (st.scarT == null) st.scarT = S.t;
    const yrs = st.scarT - S.t; if (yrs >= 10) { const f = Math.exp(-yrs / 40); let any = false; for (let c = 0; c < scar.length; c++) if (scar[c] > 0) { scar[c] = scar[c] > 0.005 ? scar[c] * f : 0; any = true; } st.scarT = S.t; if (any) for (const d of S.alive()) d.kDirty = true; }
  }
  // craters shown on the map: every impact that has happened by now (older ones from the start)
  const visible = S => EVENTS.filter(e => !e.air && S.t <= e.t);
  function serialize(S) { return S.impacts ? JSON.parse(JSON.stringify(S.impacts)) : null; }
  function deserialize(S, W, o) { S.impacts = Object.assign(fresh(), o || {}); if (!o) { for (const e of EVENTS) if (e.t > S.t) S.impacts.done[e.id] = 'before'; for (const s of STORMS) if (s.t > S.t) S.impacts.storms[s.id] = 'before'; } scar = new Float32Array(W.N); }

  // ---------------- map layer and state hooks (States module, if present) ----------------
  function registerStates() {
    if (typeof States === 'undefined' || !States.ext || States.ext.get('impacts')) return;
    const ST = States, S = Sim, W = World;
    function pixels(out, OW, OS) {
      const OH = W.GH * OS, blend = (o, r, g, b, a) => { if (!out[o + 3]) { out[o] = r; out[o + 1] = g; out[o + 2] = b; out[o + 3] = a; return; } const t = Math.min(1, a / 255), u = 1 - t; out[o] = r * t + out[o] * u; out[o + 1] = g * t + out[o + 1] * u; out[o + 2] = b * t + out[o + 2] * u; out[o + 3] = Math.max(out[o + 3], a); };
      for (const e of EVENTS) {
        if (S.t > e.t) continue; // not yet happened
        if (e.tek && STREWN[e.tek]) for (const [la, lo, hh, hw] of STREWN[e.tek].box) {
          const cx = (lo + 180) / 360 * OW, cy = (90 - la) / 180 * OH, ry = hh / 180 * OH, rx = hw / 360 * OW;
          for (let y = Math.max(0, Math.floor(cy - ry)); y <= Math.min(OH - 1, Math.ceil(cy + ry)); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
            const dx = (x - cx) / rx, dy = (y - cy) / ry, q = dx * dx + dy * dy; if (q > 1) continue;
            blend((y * OW + ((x % OW) + OW) % OW) * 4, 120, 200, 120, 95 * (1 - 0.5 * q));
          }
        }
        // the crater (to scale: one overlay pixel is ~111/OS km) with a ring a few pixels wide so small ones stay findable
        const r = radii(e), cx = (e.lon + 180) / 360 * OW, cy = (90 - e.lat) / 180 * OH, kmPx = 111 / OS, cos = Math.max(0.15, Math.cos(e.lat * Math.PI / 180));
        const recent = e.t - S.t < 300, rr = r.harm / kmPx;
        for (let y = Math.max(0, Math.floor(cy - rr - 2)); y <= Math.min(OH - 1, Math.ceil(cy + rr + 2)); y++) for (let x = Math.floor(cx - rr / cos - 2); x <= Math.ceil(cx + rr / cos + 2); x++) {
          const dk = Math.hypot((x + 0.5 - cx) * cos, y + 0.5 - cy) * kmPx;
          const o = (y * OW + ((x % OW) + OW) % OW) * 4;
          if (!e.air && dk <= Math.max(e.D / 2, kmPx * 0.5)) blend(o, 40, 30, 25, 230);
          else if (recent && dk <= r.kill) blend(o, 90, 50, 30, 160);
          else if (recent && dk <= r.harm) blend(o, 150, 110, 60, 90);
        }
      }
    }
    function tip(c) {
      for (const e of EVENTS) if (S.t <= e.t && W.gcDist(e.lat, e.lon, W.lat[c], W.lon[c]) < Math.max(60, radii(e).harm)) return `☄ ${DETAILS(`<b>${T(e.n)}</b>`, T('{t} years ago', { t: Math.round(e.t - Math.max(0, S.t)).toLocaleString() }))}<br>${e.src}`;
      for (const k in STREWN) { const sf = STREWN[k], e = EVENTS.find(x => x.tek === k); if (!e || S.t > e.t) continue; for (const [la, lo, hh, hw] of sf.box) { const dy = (W.lat[c] - la) / hh, dx = (((W.lon[c] - lo + 540) % 360) - 180) / hw; if (dx * dx + dy * dy <= 1) return `<b>${T(sf.n)}</b><br>${sf.src}`; } }
      return '';
    }
    function legend() {
      return `<div><span data-icon="layer-impacts"></span> ${T('Impacts')}</div><div class="cat"><span class="sw" style="background:#281e19"></span>${T('crater (to scale)')}</div><div class="cat"><span class="sw" style="background:#5a321e"></span>${T('lethal radius (recent impacts)')}</div><div class="cat"><span class="sw" style="background:#966e3c"></span>${T('blast and fire damage (recent impacts)')}</div><div class="cat"><span class="sw" style="background:#78c878"></span>${T('tektite strewn field')}</div><div class="small">${T('Energy from crater size (Collins et al. 2005); radii scale with the cube root of the energy.')}</div>`;
    }
    ST.ext.register('impacts', {
      order: 78,
      polFields: { stormOut: null },
      // satellites killed by a storm: the trade the satellites carried (+6%, js/states-space.js) is gone until they are replaced
      tradeV(v, A, B) { const out = P => P && P.stormOut != null && P.stormOut < S.t; return out(A) || out(B) ? v / 1.06 : v; },
      polSlow(P) { if (P.stormOut != null && P.stormOut >= S.t) P.stormOut = null; },
      ui: { layers: [{ id: 'impacts', label: 'Impacts', core: true, paint() {}, pixels, legend, tip }] },
    });
    // a map layer from the first step (impacts predate states): its own entry in the layer menu, before "none"
    const addOpt = () => { const sel = document.getElementById('layer'); if (!sel || sel.querySelector('option[value="impacts"]')) return; const o = document.createElement('option'); o.value = 'impacts'; o.textContent = T('Impacts'); sel.insertBefore(o, sel.querySelector('option[value="none"]'));
      sel.addEventListener('change', () => { if (sel.value === 'impacts' && typeof UI !== 'undefined' && UI.legend) setTimeout(() => UI.legend(), 0); }); };
    if (typeof document !== 'undefined' && document.getElementById) { if (document.readyState === 'loading' && document.addEventListener) document.addEventListener('DOMContentLoaded', addOpt); else addOpt(); }
  }
  if (typeof States !== 'undefined') registerStates();

  return { EVENTS, STORMS, STREWN, energy, radii, winter, init, step, visible, serialize, deserialize, get scar() { return scar; } };
})();
