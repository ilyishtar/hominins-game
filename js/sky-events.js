// =====================================================================
// Sky events: historical and prehistoric supernovae near enough to see by eye, for the sky behind the globe (js/render.js) and
// the chronicle. Each one stands where its remnant or pulsar is (J2000 coordinates; a pulsar's birth place is traced back along its
// proper motion), in the sky frame of its date (js/ephemeris.js), and brightens and fades with a light curve for its type.
//
// Light curves (V magnitude a number of days after the explosion), simplified from the template curves:
//   Where a record gives durations (seen by day for n days, at night for m days), the curve is fitted to it instead (ev.lc).
//   Ia (thermonuclear): rises ~18 days to peak, fades ~3 mag in the next 40 days, then ~1.5 mag per 100 days (cobalt decay with
//     escaping gamma rays). Core collapse (II-P): ~100 days on a plateau ~1 mag below peak, a ~2 mag drop over 30 days, then
//     ~1 mag per 100 days (the ⁵⁶Co tail).
// Visible to the eye while brighter than +6, by day while brighter than about −4.
// The game's steps are long: an event shows while a step falls inside the time it was visible, or, when a step leaps right over
// it (in deep time steps last decades to centuries), during the step that crossed it.
//
// Sources (all coordinates J2000):
//   SN 185  — RCW 86; Hou Hanshu (Chinese records, Dec 185 – Jul/Aug 187); Williams et al. 2011 ApJ 741 96 (type Ia, ~2.5 kpc).
//   SN 393  — likely remnant RX J1713.7−3946 (G347.3−0.5); Chinese record, Feb – Oct 393; Wang et al. 1997 A&A 318 L59 (~1 kpc).
//   SN 1006 — PKS 1459−41; Chinese, Japanese, Arab (Ali ibn Ridwan, Cairo), European (St. Gall) records, ~3 years visible;
//             peak ≈ −7.5 (Winkler, Gupta & Long 2003 ApJ 585 324, 2.2 kpc), type Ia.
//   SN 1054 — the Crab Nebula (M1); Song Huiyao and other Chinese, Japanese and Arab (Ibn Butlan) records: seen by day for 23
//             days, at night for 653 days; peak ≈ −6 (Stephenson & Green 2002, "Historical Supernovae and their Remnants"); ~2 kpc.
//   SN 1181 — Pa 30 (Ritter et al. 2021 ApJL 918 L33; type Iax, ~2.3 kpc); Chinese and Japanese records, 185 days; peak ≈ 0.
//   SN 1572 — Tycho's supernova; Tycho Brahe, Korean and Chinese records, ~16 months; peak ≈ −4; type Ia (Krause et al. 2008
//             Nature 456 617), ~2.5–3 kpc.
//   SN 1604 — Kepler's supernova; Kepler, Korean and Chinese records, ~18 months; peak ≈ −2.5; type Ia, ~5 kpc.
//   Cas A   — Cassiopeia A, exploded ~1680 ± 20 (Thorstensen, Fesen & van den Bergh 2001 AJ 122 297), type IIb (Krause et al.
//             2008 Science 320 1195), 3.4 kpc behind ~5 magnitudes of dust: probably no brighter than ~+5–6 and unrecorded
//             (Flamsteed's "3 Cas" of 1680 is a disputed candidate). Kept as a faint, unseen event.
//   Vela    — the Vela pulsar PSR B0833−45 and remnant; VLBI parallax 3.5 mas (Dodson et al. 2003 ApJ 596 1137, ~287 pc);
//             characteristic age 11,300 years, true age estimates ~11,000–12,300 years; a core collapse at that distance would
//             have peaked near −10 (an estimate, not a record).
//   Geminga — PSR J0633+1746; parallax ~4 mas (~250 pc, Faherty, Walter & Anderson 2007 Ap&SS 308 225), proper motion
//             μα* 142 mas/yr, μδ 107 mas/yr; characteristic age 342,000 years, here an explosion ~300,000 years ago (the true
//             age is uncertain by tens of thousands of years); peak, like Vela's, an estimate near −10.
// =====================================================================
'use strict';
(function (root) {
  // yr: explosion (decimal CE, astronomical: 0 = 1 BC); ra, dec: J2000 (°); plx (mas), pmra (μα*), pmdec (mas/yr): pulsar motion
  // for birth sites; peak: V at maximum; dist: pc; seen: who recorded it (null: before writing or unrecorded)
  const LIST = [
    { id: 'geminga', n: 'Geminga supernova', ra: 98.4756, dec: 17.7703, plx: 4.0, pmra: 142.2, pmdec: 107.4, yr: -298000, type: 'cc', peak: -10, dist: 250, seen: null, cons: 'Gemini',
      note: 'A core collapse ~250 pc away; the pulsar Geminga is what is left. Its age (characteristic age 342,000 years) is uncertain by tens of thousands of years, and its peak brightness is an estimate.' },
    { id: 'vela', n: 'Vela supernova', ra: 128.8360, dec: -45.1764, plx: 3.5, pmra: -49.68, pmdec: 29.9, yr: -9700, type: 'cc', peak: -10, dist: 287, seen: null, cons: 'Vela',
      note: 'A core collapse ~290 pc away, 11,000–12,300 years ago; the Vela pulsar and its remnant are what is left. Its peak brightness is an estimate.' },
    { id: 'sn185', n: 'SN 185', ra: 220.77, dec: -62.47, yr: 185.93, type: 'Ia', peak: -6, dist: 2500, seen: 'Chinese astronomers of the Han (Hou Hanshu)', cons: 'Centaurus',
      note: 'The oldest supernova in a written record: a "guest star" near Alpha Centauri, seen for about 20 months. Its remnant is RCW 86.' },
    { id: 'sn393', n: 'SN 393', ra: 258.46, dec: -39.77, yr: 393.12, type: 'cc', peak: -1, dist: 1000, seen: 'Chinese astronomers (Book of Song)', cons: 'Scorpius', lc: [[0, -1], [20, -1], [240, 6]],
      note: 'A guest star in the tail of Scorpius, seen for about eight months; its likely remnant is RX J1713.7−3946.' },
    { id: 'sn1006', n: 'SN 1006', ra: 225.71, dec: -41.93, yr: 1006.33, type: 'Ia', peak: -7.5, dist: 2200, seen: 'Chinese, Japanese, Egyptian (Ali ibn Ridwan), Iraqi and Swiss (St. Gall) observers', cons: 'Lupus', lc: [[0, -7.5], [60, -6], [120, -4], [1000, 6]],
      note: 'The brightest star in recorded history, bright enough to cast shadows and visible for about three years.' },
    { id: 'sn1054', n: 'SN 1054', ra: 83.6331, dec: 22.0145, yr: 1054.51, type: 'cc', peak: -6, dist: 2000, seen: 'Song Chinese, Japanese and Arab (Ibn Butlan) observers', cons: 'Taurus', lc: [[0, -6], [23, -4], [653, 6]],
      note: 'Seen by day for 23 days and at night for 653; it left the Crab Nebula and its pulsar.' },
    { id: 'sn1181', n: 'SN 1181', ra: 13.30, dec: 67.50, yr: 1181.60, type: 'Ia', peak: 0, dist: 2300, seen: 'Chinese and Japanese observers', cons: 'Cassiopeia', lc: [[0, 0], [30, 0.5], [185, 6]],
      note: 'A guest star in Cassiopeia for 185 days; its remnant is Pa 30, around an unusual surviving white dwarf.' },
    { id: 'sn1572', n: 'Tycho’s supernova (SN 1572)', ra: 6.33, dec: 64.14, yr: 1572.86, type: 'Ia', peak: -4, dist: 2700, seen: 'Tycho Brahe and European, Korean and Chinese observers', cons: 'Cassiopeia',
      note: 'Tycho Brahe measured no parallax: the "new star" lay beyond the Moon, against the old belief in unchanging heavens.' },
    { id: 'sn1604', n: 'Kepler’s supernova (SN 1604)', ra: 262.67, dec: -21.48, yr: 1604.77, type: 'Ia', peak: -2.5, dist: 5000, seen: 'Johannes Kepler and European, Korean and Chinese observers', cons: 'Ophiuchus', lc: [[0, -2.5], [40, -1.5], [545, 6]],
      note: 'The last supernova in our galaxy seen by eye.' },
    { id: 'casa', n: 'Cassiopeia A', ra: 350.85, dec: 58.815, yr: 1680, type: 'cc', peak: 5.5, dist: 3400, seen: null, cons: 'Cassiopeia', unseen: true,
      note: 'Exploded about 1680, 3,400 pc away behind thick dust: probably no brighter than a faint star, and unrecorded (Flamsteed\'s "3 Cas" is a disputed candidate).' },
  ];
  // V magnitude `days` after the explosion
  function magAt(ev, days) {
    if (days < 0) return Infinity;
    if (ev.lc) { // fitted to the recorded durations (by day, by night): piecewise linear in magnitude
      const P = ev.lc; if (days >= P[P.length - 1][0]) return P[P.length - 1][1] + 0.01 * (days - P[P.length - 1][0]);
      for (let i = 1; i < P.length; i++) if (days < P[i][0]) { const [d0, m0] = P[i - 1], [d1, m1] = P[i]; return m0 + (m1 - m0) * (days - d0) / (d1 - d0); }
    }
    const p = ev.peak;
    if (ev.type === 'Ia') {
      if (days < 18) return p + 2.5 * (1 - days / 18) * (1 - days / 18) * 2;
      if (days < 58) return p + 3 * (days - 18) / 40;
      return p + 3 + 0.015 * (days - 58);
    }
    if (days < 10) return p + 2 * (1 - days / 10);
    if (days < 110) return p + 1;
    if (days < 140) return p + 1 + 2 * (days - 110) / 30;
    return p + 3 + 0.01 * (days - 140);
  }
  const daysUntil = (ev, lim) => { let lo = 18, hi = 40000; if (magAt(ev, lo) > lim) return 0; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (magAt(ev, m) < lim) lo = m; else hi = m; } return lo; };
  // the years (CE) in which it was visible to the eye (brighter than +6), and seen by day (brighter than −4)
  function windowOf(ev) { const d = daysUntil(ev, 6), dd = daysUntil(ev, -4); return { from: ev.yr, to: ev.yr + d / 365.25, dayTo: ev.yr + dd / 365.25, days: d, dayDays: dd }; }
  // events to show for a step that ended in year y1 (CE) and began in y0 (≤ y1): visible during the step, or exploded within it
  function active(y0, y1) {
    const out = [];
    for (const ev of LIST) {
      const w = windowOf(ev);
      if ((y1 >= w.from && y1 <= w.to) || (ev.yr > y0 && ev.yr <= y1) || (w.to >= y0 && w.to <= y1 && ev.yr <= y1)) {
        const days = y1 >= w.from && y1 <= w.to ? (y1 - ev.yr) * 365.25 : 60; // a leapt-over event is shown near its peak
        out.push({ ev, mag: magAt(ev, Math.max(18, days)), w, leapt: !(y1 >= w.from && y1 <= w.to) });
      }
    }
    return out;
  }
  // its place in the sky of its date: the pulsar traced back to its birth site, then the frame of date (Ephemeris.starsAt)
  function placeOf(ev) {
    const E = root.Ephemeris; if (!E) return null;
    const row = [ev.ra, ev.dec, ev.plx || 1000 / ev.dist, ev.pmra || 0, ev.pmdec || 0, 0, 0, 0, 0];
    const jd = E.jdOfYear(Math.floor(ev.yr)), s = E.starsAt([row], jd);
    return { lat: s.lat[0], lon: s.lon[0], jd };
  }
  // the band of latitudes from which it rose above the horizon at all (declination of date δ: from 90°−|δ| on the far side)
  function seenFrom(ev) { const E = root.Ephemeris; const p = placeOf(ev); const d = p ? p.lat : ev.dec; return d >= 0 ? { south: -(90 - d), north: 90 } : { south: -90, north: 90 + d }; }
  const S = { LIST, magAt, windowOf, active, placeOf, seenFrom };
  root.SkyEvents = S;
  if (typeof module !== 'undefined' && module.exports) module.exports = S;
})(typeof window !== 'undefined' ? window : globalThis);
