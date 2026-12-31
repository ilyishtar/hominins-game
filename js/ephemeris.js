// =====================================================================
// Ephemeris: where the Sun, Moon and planets stand in Earth's sky in a given game year, for the sky behind the globe (render.js).
//
// Planets: Keplerian elements and their rates from E. M. Standish, "Keplerian Elements for Approximate Positions of the Major
// Planets" (JPL Solar System Dynamics), Table 2a/2b, valid 3000 BC – 3000 AD (errors of a few arcminutes for the inner planets,
// up to ~0.5° for Saturn–Neptune at the ends of that span). Outside it the elements are held at their value at the nearer end
// and only the mean longitudes (and the periodic terms of Jupiter–Neptune) run on, so each planet keeps its true mean motion
// and the sky stays plausible however far back the game goes (2 Ma): the slow drift of orbits and the precession of Earth's
// axis are not followed, and the frame is the ecliptic and equator of J2000 throughout.
// Moon: the low-precision lunar theory of the Astronomical Almanac (mean elements and the six largest periodic terms: about
// 0.3° in longitude, 0.2° in latitude). Sun: the Almanac's low-precision solar formula (~0.01°).
//
// The game's clock moves in years, so the sky is drawn for one fixed moment of each year: 21 June (day 172) at 12:00 UT. The
// Earth's rotation is fixed at that moment too (Greenwich mean sidereal time at 12:00 UT that day), so the Moon and planets
// stand over the right part of the globe for that instant of the year.
// =====================================================================
'use strict';
(function (root) {
  const D2R = Math.PI / 180, R2D = 180 / Math.PI;
  const J2000 = 2451545.0, EPS = 23.43928 * D2R; // obliquity of the ecliptic at J2000
  const FIXED_DOY = 172, FIXED_UT = 0.5;         // 21 June, 12:00 UT
  const norm360 = x => ((x % 360) + 360) % 360;
  const sin = x => Math.sin(x * D2R), cos = x => Math.cos(x * D2R);

  // [a (AU), e, I (°), L (°), long. perihelion ϖ (°), long. ascending node Ω (°)] and their rates per Julian century (Table 2a)
  const EL = {
    mercury: [[0.38709843, 0.20563661, 7.00559432, 252.25166724, 77.45771895, 48.33961819], [0, 0.00002123, -0.00590158, 149472.67486623, 0.15940013, -0.12214182]],
    venus:   [[0.72332102, 0.00676399, 3.39777545, 181.97970850, 131.76755713, 76.67261496], [-0.00000026, -0.00005107, 0.00043494, 58517.81560260, 0.05679648, -0.27274174]],
    earth:   [[1.00000018, 0.01673163, -0.00054346, 100.46691572, 102.93005885, -5.11260389], [-0.00000003, -0.00003661, -0.01337178, 35999.37306329, 0.31795260, -0.24123856]],
    mars:    [[1.52371243, 0.09336511, 1.85181869, -4.56813164, -23.91744784, 49.71320984], [0.00000097, 0.00009149, -0.00724757, 19140.29934243, 0.45223625, -0.26852431]],
    jupiter: [[5.20248019, 0.04853590, 1.29861416, 34.33479152, 14.27495244, 100.29282654], [-0.00002864, 0.00018026, -0.00322699, 3034.90371757, 0.18199196, 0.13024619]],
    saturn:  [[9.54149883, 0.05550825, 2.49424102, 50.07571329, 92.86136063, 113.63998702], [-0.00003065, -0.00032044, 0.00451969, 1222.11494724, 0.54179478, -0.25015002]],
    uranus:  [[19.18797948, 0.04685740, 0.77298127, 314.20276625, 172.43404441, 73.96250215], [-0.00020455, -0.00001550, -0.00180155, 428.49512595, 0.09266985, 0.05739699]],
    neptune: [[30.06952752, 0.00895439, 1.77005520, 304.22289287, 46.68158724, 131.78635853], [0.00006447, 0.00000818, 0.00022400, 218.46515314, 0.01009938, -0.00606302]],
  };
  // extra terms of the mean anomaly for the outer planets (Table 2b): M += b T² + c cos(f T) + s sin(f T)
  const EXTRA = { jupiter: [-0.00012452, 0.06064060, -0.35635438, 38.35125000], saturn: [0.00025899, -0.13434469, 0.87320147, 38.35125000],
    uranus: [0.00058331, -0.97731848, 0.17689245, 7.67025000], neptune: [-0.00041348, 0.68346318, -0.10162547, 7.67025000] };
  const T_MIN = -50, T_MAX = 10; // the span of Table 2a in Julian centuries from J2000 (3000 BC – 3000 AD)
  // planets for the sky: [id, name, H (magnitude at 1 AU from Sun and Earth, full phase), colour (true visual tint), mean radius km]
  const PLANETS = [['mercury', 'Mercury', -0.42, [0.70, 0.68, 0.65], 2439.7], ['venus', 'Venus', -4.40, [0.98, 0.95, 0.85], 6051.8],
    ['mars', 'Mars', -1.52, [0.86, 0.50, 0.32], 3389.5], ['jupiter', 'Jupiter', -9.40, [0.91, 0.86, 0.76], 69911],
    ['saturn', 'Saturn', -8.88, [0.92, 0.85, 0.66], 58232], ['uranus', 'Uranus', -7.19, [0.72, 0.89, 0.91], 25362],
    ['neptune', 'Neptune', -6.87, [0.52, 0.64, 0.93], 24622]];

  // Julian date of the fixed moment of a (proleptic Julian-calendar) astronomical year: year 0 = 1 BC
  function jdOfYear(year) { return J2000 + (year - 2000) * 365.25 + (FIXED_DOY - 1) + FIXED_UT - 0.5; }
  const yearOfGameT = t => 2026 - t; // the game counts years before 2026

  function kepler(M, e) { // eccentric anomaly (degrees in, degrees out)
    const ed = e * R2D; let E = M + ed * sin(M);
    for (let i = 0; i < 12; i++) { const dM = M - (E - ed * sin(E)), dE = dM / (1 - e * cos(E)); E += dE; if (Math.abs(dE) < 1e-7) break; }
    return E;
  }
  // heliocentric ecliptic J2000 coordinates (AU) of a body in Table 2a
  function helio(id, jd) {
    const T = (jd - J2000) / 36525, Tc = Math.min(T_MAX, Math.max(T_MIN, T)), [e0, r] = EL[id];
    const a = e0[0] + r[0] * Tc, e = e0[1] + r[1] * Tc, I = e0[2] + r[2] * Tc;
    const L = e0[3] + r[3] * T, w = e0[4] + r[4] * Tc, O = e0[5] + r[5] * Tc; // only the mean longitude runs on outside the span
    let M = L - w;
    const x = EXTRA[id]; if (x) M += x[0] * Tc * Tc + x[1] * cos(x[3] * T) + x[2] * sin(x[3] * T);
    M = ((M + 180) % 360 + 360) % 360 - 180;
    const E = kepler(M, e), om = w - O;
    const xp = a * (cos(E) - e), yp = a * Math.sqrt(1 - e * e) * sin(E);
    const co = cos(om), so = sin(om), cO = cos(O), sO = sin(O), cI = cos(I), sI = sin(I);
    return [(co * cO - so * sO * cI) * xp + (-so * cO - co * sO * cI) * yp,
      (co * sO + so * cO * cI) * xp + (-so * sO + co * cO * cI) * yp,
      (so * sI) * xp + (co * sI) * yp];
  }
  // geocentric ecliptic of the Moon (Astronomical Almanac low-precision formulae): [λ°, β°, distance km]
  function moonEcl(jd) {
    const T = (jd - J2000) / 36525;
    const lam = 218.32 + 481267.881 * T + 6.29 * sin(135.0 + 477198.87 * T) - 1.27 * sin(259.3 - 413335.36 * T) + 0.66 * sin(235.7 + 890534.22 * T)
      + 0.21 * sin(269.9 + 954397.74 * T) - 0.19 * sin(357.5 + 35999.05 * T) - 0.11 * sin(186.5 + 966404.03 * T);
    const bet = 5.13 * sin(93.3 + 483202.02 * T) + 0.28 * sin(228.2 + 960400.89 * T) - 0.28 * sin(318.3 + 6003.15 * T) - 0.17 * sin(217.6 - 407332.21 * T);
    const par = 0.9508 + 0.0518 * cos(135.0 + 477198.87 * T) + 0.0095 * cos(259.3 - 413335.36 * T) + 0.0078 * cos(235.7 + 890534.22 * T) + 0.0028 * cos(269.9 + 954397.74 * T);
    return [norm360(lam), bet, 6378.14 / sin(par)];
  }
  function sunEcl(jd) { // geocentric ecliptic longitude of the Sun (°) and distance (AU)
    const n = jd - J2000, L = 280.460 + 0.9856474 * n, g = 357.528 + 0.9856003 * n;
    return [norm360(L + 1.915 * sin(g) + 0.020 * sin(2 * g)), 1.00014 - 0.01671 * cos(g) - 0.00014 * cos(2 * g)];
  }
  const eclVec = (lam, bet) => [cos(bet) * cos(lam), cos(bet) * sin(lam), sin(bet)];
  /* Earth's axis over the game's span: the equator of date. Precession is taken as a rotation of the equinox along the (fixed,
     J2000) ecliptic, at a rate that follows the obliquity, dψ/dt = k cos ε, with k set so that the rate is 50.29″ a year today
     (a full turn in ~25,800 years); the obliquity swings between ~22.1° and ~24.5° with the 41,000-year period of Laskar's
     solutions, at 23.44° and falling today, highest ~9,500 years ago. Since the Vondrák, Capitaine & Wallace (2011) model below
     covers ±200,000 years, this schematic, phase-uncertain model is used only beyond that range (the motion of the ecliptic
     itself, a few tenths of an arcsecond a year, is ignored there). The Moon, planets, Sun and stars all use toEq, so the sky
     turns together. */
  const OBL_MEAN = 23.3, OBL_AMP = 1.2, OBL_P = 41040, OBL_TMAX = -9500, K_PREC = 50.29 / Math.cos(23.4393 * D2R) / 3600; // °/yr
  function obliquity(y) { return OBL_MEAN + OBL_AMP * Math.cos(2 * Math.PI * (y - OBL_TMAX) / OBL_P); } // y: years from J2000
  function precession(y) { // accumulated precession in longitude since J2000 (°), ∫ k cos ε dt with cos ε linearised about the mean
    const w = 2 * Math.PI / OBL_P, cm = Math.cos(OBL_MEAN * D2R), sm = Math.sin(OBL_MEAN * D2R), A = OBL_AMP * D2R;
    const lin = (t) => cm * t - sm * (A / w) * Math.sin(w * (t - OBL_TMAX));
    return K_PREC * (lin(y) - lin(0)) * (Math.cos(23.4393 * D2R) / (cm - sm * A * Math.cos(w * (0 - OBL_TMAX)))); // rate exactly 50.29″/yr at J2000
  }
  /* Within ±200,000 years of J2000 the equator of date comes from the Vondrák, Capitaine & Wallace (2011, A&A 534, A22; erratum
     2012, A&A 541, C1) long-term precession: the ecliptic pole (P_A, Q_A) and the equator pole (X, Y) as polynomials plus periodic
     terms, assembled into the precession matrix as in the IAU SOFA / ERFA routines eraLtpecl, eraLtpequ and eraLtp (ERFA, BSD
     licence, © NumFOCUS; coefficients copied from those routines). Beyond ±190,000 years the model above takes over, blended in
     by 200,000 years, where the published model stops being valid. */
  const AS2R = D2R / 3600, EPS0 = 84381.406 * AS2R;
  const PQPOL = [[5851.607687, -0.1189000, -0.00028913, 0.000000101], [-1600.886300, 1.1689818, -0.00000020, -0.000000437]];
  const PQPER = [[708.15, -5486.751211, -684.661560, 667.666730, -5523.863691], [2309.00, -17.127623, 2446.283880, -2354.886252, -549.747450],
    [1620.00, -617.517403, 399.671049, -428.152441, -310.998056], [492.20, 413.442940, -356.652376, 376.202861, 421.535876],
    [1183.00, 78.614193, -186.387003, 184.778874, -36.776172], [622.00, -180.732815, -316.800070, 335.321713, -145.278396],
    [882.00, -87.676083, 198.296701, -185.138669, -34.744450], [547.00, 46.140315, 101.135679, -120.972830, 22.885731]];
  const XYPOL = [[5453.282155, 0.4252841, -0.00037173, -0.000000152], [-73750.930350, -0.7675452, -0.00018725, 0.000000231]];
  const XYPER = [[256.75, -819.940624, 75004.344875, 81491.287984, 1558.515853], [708.15, -8444.676815, 624.033993, 787.163481, 7774.939698],
    [274.20, 2600.009459, 1251.136893, 1251.296102, -2219.534038], [241.45, 2755.175630, -1102.212834, -1257.950837, -2523.969396],
    [2309.00, -167.659835, -2660.664980, -2966.799730, 247.850422], [492.20, 871.855056, 699.291817, 639.744522, -846.485643],
    [396.10, 44.769698, 153.167220, 131.600209, -1393.124055], [288.90, -512.313065, -950.865637, -445.040117, 368.526116],
    [231.10, -819.415595, 499.754645, 584.522874, 749.045012], [1610.00, -538.071099, -145.188210, -89.756563, 444.704518],
    [620.00, -189.793622, 558.116553, 524.429630, 235.934465], [157.87, -402.922932, -23.923029, -13.549067, 374.049623],
    [220.30, 179.516345, -165.405086, -210.157124, -171.330180], [1200.00, -9.814756, 9.344131, -44.919798, -22.899655]];
  function polePer(t, pol, per) { // the two series (arcseconds → radians) at t Julian centuries from J2000
    let a = 0, b = 0; const w = 2 * Math.PI * t;
    for (const r of per) { const ang = w / r[0], s = Math.sin(ang), c = Math.cos(ang); a += c * r[1] + s * r[3]; b += c * r[2] + s * r[4]; }
    let p = 1; for (let i = 0; i < 4; i++) { a += pol[0][i] * p; b += pol[1][i] * p; p *= t; }
    return [a * AS2R, b * AS2R];
  }
  const cross = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const unit = u => { const r = Math.hypot(u[0], u[1], u[2]) || 1; return [u[0] / r, u[1] / r, u[2] / r]; };
  let ltpMemo = { y: NaN, m: null };
  function ltpMatrix(y) { // rows: equinox, middle, equator pole of date, in J2000 equatorial axes (eraLtp)
    if (y === ltpMemo.y) return ltpMemo.m;
    const t = y / 100;
    const [p, q] = polePer(t, PQPOL, PQPER), w = Math.sqrt(Math.max(0, 1 - p * p - q * q));
    const pecl = [p, -q * Math.cos(EPS0) - w * Math.sin(EPS0), -q * Math.sin(EPS0) + w * Math.cos(EPS0)];
    const [x, yy] = polePer(t, XYPOL, XYPER), peq = [x, yy, Math.sqrt(Math.max(0, 1 - x * x - yy * yy))];
    const eqx = unit(cross(peq, pecl)), mid = cross(peq, eqx);
    ltpMemo = { y, m: [eqx, mid, peq] };
    return ltpMemo.m;
  }
  const LTP_FULL = 190000, LTP_END = 200000; // years from J2000: the published model's range, and the blend to the approximation
  // ecliptic (J2000) vector → equatorial vector of date; jd null: J2000 itself
  function toEq(v, jd) {
    const ce0 = Math.cos(EPS), se0 = Math.sin(EPS), q = [v[0], v[1] * ce0 - v[2] * se0, v[1] * se0 + v[2] * ce0]; // J2000 equatorial
    if (jd == null) return q;
    const yr = (jd - J2000) / 365.25, a = Math.abs(yr);
    let out = null;
    if (a < LTP_END) { const M = ltpMatrix(yr); out = M.map(r => r[0] * q[0] + r[1] * q[1] + r[2] * q[2]); }
    if (a > LTP_FULL) { // the schematic model: precessed by ψ along the J2000 ecliptic, tilted by the ε of date
      let x = v[0], y = v[1], z = v[2]; const p = precession(yr) * D2R, c = Math.cos(p), s = Math.sin(p); [x, y] = [x * c - y * s, x * s + y * c];
      const e = obliquity(yr) * D2R, ce = Math.cos(e), se = Math.sin(e), ap = [x, y * ce - z * se, y * se + z * ce];
      const w = out ? Math.min(1, (a - LTP_FULL) / (LTP_END - LTP_FULL)) : 1;
      out = out ? unit(out.map((u, i) => u * (1 - w) + ap[i] * w)) : ap;
    }
    return out;
  }
  const eqToEcl = q => [q[0], q[1] * Math.cos(EPS) + q[2] * Math.sin(EPS), -q[1] * Math.sin(EPS) + q[2] * Math.cos(EPS)]; // J2000 equatorial → J2000 ecliptic
  /* Stars: straight-line space motion from the catalogue (J2000 position, parallax, proper motion, radial velocity), good to
     ~1 Myr; beyond that the true paths curve with the Galaxy's rotation (galactic orbits) and this is an estimate only. A star
     without a parallax is put at the distance its magnitude gives for an absolute magnitude of +0.5 (typical of the catalogue's
     A stars and giants). Its magnitude changes with its distance. row: [ra°, dec°, plx mas, μα* mas/yr, μδ mas/yr, rv km/s, V×100, ...] */
  const KMS_PCYR = 1.0227e-6, MAS = D2R / 3.6e6;
  function starMotion(row, years) { // J2000 equatorial unit vector, distance (pc) and magnitude after `years`
    const a = row[0] * D2R, d = row[1] * D2R, V = row[6] / 100;
    const dist = row[2] > 0 ? 1000 / row[2] : Math.pow(10, (V - 0.5 + 5) / 5);
    const ca = Math.cos(a), sa = Math.sin(a), cd = Math.cos(d), sd = Math.sin(d);
    const u = [cd * ca, cd * sa, sd], ea = [-sa, ca, 0], ed = [-sd * ca, -sd * sa, cd];
    const vt1 = dist * row[3] * MAS, vt2 = dist * row[4] * MAS, vr = row[5] * KMS_PCYR; // pc a year
    const r = [0, 1, 2].map(k => dist * u[k] + years * (vt1 * ea[k] + vt2 * ed[k] + vr * u[k]));
    const dn = Math.hypot(r[0], r[1], r[2]);
    return { u: [r[0] / dn, r[1] / dn, r[2] / dn], dist: dn, mag: V + 5 * Math.log10(dn / dist) };
  }
  // the whole catalogue at a date: sub-point latitude/longitude (° on the turned Earth, as for the planets) and magnitude
  function starsAt(rows, jd) {
    const n = rows.length, lat = new Float32Array(n), lon = new Float32Array(n), mag = new Float32Array(n), g = gmst(jd), yrs = (jd - J2000) / 365.25;
    for (let i = 0; i < n; i++) {
      const m = starMotion(rows[i], yrs), q = toEq(eqToEcl(m.u), jd), rd = raDec(q);
      lat[i] = rd[1]; lon[i] = ((rd[0] - g + 540) % 360) - 180; mag[i] = m.mag;
    }
    return { lat, lon, mag };
  }
  function raDec(q) { const r = Math.hypot(q[0], q[1], q[2]); return [norm360(Math.atan2(q[1], q[0]) * R2D), Math.asin(q[2] / r) * R2D, r]; }
  const gmst = jd => norm360(280.46061837 + 360.98564736629 * (jd - J2000)); // Greenwich mean sidereal time (°)
  // geocentric ecliptic longitude/latitude (°) and distance (AU) of a planet
  function geoEcl(id, jd) {
    const p = helio(id, jd), e = helio('earth', jd), v = [p[0] - e[0], p[1] - e[1], p[2] - e[2]], r = Math.hypot(...v);
    return [norm360(Math.atan2(v[1], v[0]) * R2D), Math.asin(v[2] / r) * R2D, r, p, e];
  }
  // apparent visual magnitude (H + 5 log10(rΔ) + a phase law; Mallama & Hilton 2018 simplified)
  function magnitude(id, H, r, d, alpha) {
    const a = alpha / 100; let ph = 0;
    if (id === 'mercury') ph = 3.80 * a - 2.73 * a * a + 2.00 * a * a * a;
    else if (id === 'venus') ph = 0.09 * a + 2.39 * a * a - 0.65 * a * a * a;
    else if (id === 'mars') ph = 0.016 * alpha; else if (id === 'jupiter') ph = 0.005 * alpha; else if (id === 'saturn') ph = 0.044 * alpha;
    return H + 5 * Math.log10(r * d) + ph;
  }
  // the sky at a Julian date: directions as sub-points on Earth (lat = declination, lon = RA − GMST), with distance, phase, magnitude
  function skyAt(jd) {
    const g = gmst(jd), sub = (ra, dec) => ({ lat: dec, lon: ((ra - g + 540) % 360) - 180 });
    const [sl, sd] = sunEcl(jd), sEq = raDec(toEq(eclVec(sl, 0), jd));
    const sun = Object.assign(sub(sEq[0], sEq[1]), { ra: sEq[0], dec: sEq[1], au: sd });
    const [ml, mb, mkm] = moonEcl(jd), mEq = raDec(toEq(eclVec(ml, mb), jd));
    const elong = Math.acos(Math.max(-1, Math.min(1, cos(mb) * cos(ml - sl)))) * R2D; // Moon–Sun elongation
    const moon = Object.assign(sub(mEq[0], mEq[1]), { ra: mEq[0], dec: mEq[1], km: mkm, elong, illum: (1 - cos(elong)) / 2, waxing: norm360(ml - sl) < 180 });
    const planets = PLANETS.map(([id, name, H, col, rad]) => {
      const [lam, bet, d, p] = geoEcl(id, jd), eq = raDec(toEq(eclVec(lam, bet), jd)), r = Math.hypot(...p);
      const alpha = Math.acos(Math.max(-1, Math.min(1, (r * r + d * d - sd * sd) / (2 * r * d)))) * R2D; // Sun–planet–Earth phase angle
      return Object.assign(sub(eq[0], eq[1]), { id, name, ra: eq[0], dec: eq[1], au: d, r, alpha, illum: (1 + cos(alpha)) / 2, mag: magnitude(id, H, r, d, alpha), col, km: rad });
    });
    return { jd, gmst: g, sun, moon, planets };
  }
  const skyOfGameT = t => skyAt(jdOfYear(yearOfGameT(t)));
  const E = { obliquity, precession, toEq, ltpMatrix, eqToEcl, raDec, starMotion, starsAt, jdOfYear, yearOfGameT, helio, geoEcl, moonEcl, sunEcl, gmst, skyAt, skyOfGameT, PLANETS, FIXED_DOY, FIXED_UT, J2000, T_MIN, T_MAX };
  root.Ephemeris = E;
  if (typeof module !== 'undefined' && module.exports) module.exports = E;
})(typeof window !== 'undefined' ? window : globalThis);
