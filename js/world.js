// =====================================================================
// World model: real Earth topography / coastlines / vegetation from
// NASA-derived imagery, a synthetic bathymetry for continental shelves,
// a 1° simulation grid, climate fields, biomes and the globe texture.
// =====================================================================
'use strict';

const World = (() => {
  const TW = 2160, TH = 1080;      // texture / pixel model
  const GW = 360, GH = 180, N = GW * GH; // simulation grid (1°)
  const SUB = 6;                    // pixels per cell edge
  const IMG_CDN = 'https://cdn.jsdelivr.net/npm/three-globe@2.31.0/example/img/';
  const IMG = window.HOMININ_LOCAL ? 'vendor/img/' : IMG_CDN; // bundled offline copies when served locally
  const LAKE_H = -99999;

  // ---- biomes ----
  const B = { OCEAN:0, ICE:1, POLAR:2, TUNDRA:3, STEPPE:4, TAIGA:5, TFOREST:6, TGRASS:7, MEDIT:8,
    DESERT:9, XERIC:10, SAVANNA:11, TWOOD:12, RAIN:13, ALPINE:14, LAKE:15 };
  const BIOMES = [
    { n:T('Ocean'), icon:'biome-ocean', c:[16,44,82], p:0, ag:0 },
    { n:T('Ice sheet'), icon:'biome-ice-sheet', c:[236,242,250], p:0, ag:0 },
    { n:T('Polar desert'), icon:'biome-polar-desert', c:[186,186,176], p:0.002, ag:0 },
    { n:T('Tundra'), icon:'biome-tundra', c:[128,134,100], p:0.014, ag:0 },
    { n:T('Mammoth steppe'), icon:'biome-mammoth-steppe', c:[176,166,108], p:0.05, ag:1.5 },
    { n:T('Boreal forest'), icon:'biome-boreal-forest', c:[46,78,54], p:0.024, ag:1.5 },
    { n:T('Temperate forest'), icon:'biome-temperate-forest', c:[56,104,50], p:0.06, ag:20 },
    { n:T('Temperate grassland'), icon:'biome-temperate-grassland', c:[150,158,84], p:0.06, ag:16 },
    { n:T('Mediterranean woodland'), icon:'biome-mediterranean-woodland', c:[122,130,68], p:0.08, ag:24 },
    { n:T('Desert'), icon:'biome-desert', c:[214,190,140], p:0.004, ag:0.3 },
    { n:T('Semi-desert scrub'), icon:'biome-semi-desert-scrub', c:[182,160,106], p:0.02, ag:2.5 },
    { n:T('Savanna'), icon:'biome-savanna', c:[166,154,74], p:0.1, ag:12 },
    { n:T('Tropical dry forest'), icon:'biome-tropical-dry-forest', c:[92,124,46], p:0.08, ag:14 },
    { n:T('Tropical rainforest'), icon:'biome-tropical-rainforest', c:[28,82,34], p:0.035, ag:6 },
    { n:T('Alpine / plateau'), icon:'biome-alpine-plateau', c:[146,138,126], p:0.008, ag:0.5 },
    { n:T('Lake'), icon:'biome-lake', c:[52,104,146], p:0, ag:0 },
  ];

  // ---- continental shelf ellipses (wide shelves exposed at low sea level) ----
  // [lat, lon, ryDeg, rxDeg, widthKm]
  const SHELVES = [
    [3, 107.5, 9.5, 10.5, 950],  // Sunda shelf
    [20, 108, 3.5, 3.5, 450],    // Gulf of Tonkin / Hainan
    [-10, 137, 4.8, 9.5, 750],   // Sahul: Arafura & Torres
    [-15.5, 126, 3.5, 4.5, 330], // NW Australian shelf (Bonaparte)
    [-39.5, 146.3, 2.2, 3.2, 320], // Bass Strait
    [65.5, -169, 6, 16, 850],    // Beringia
    [73.5, 135, 4.5, 38, 650],   // Siberian shelf
    [72, 52, 5, 18, 380],        // Barents / Pechora
    [54.5, 3, 4.5, 7, 520],      // North Sea / Doggerland
    [50, -2.5, 1.5, 5, 300],     // English Channel
    [33, 123.5, 7.5, 6, 750],    // Yellow & East China Sea
    [38.5, 120, 2, 2.5, 400],    // Bohai
    [27, 51, 3.8, 5.5, 520],     // Persian Gulf
    [-49, -64, 7, 6, 520],       // Patagonian shelf
    [24.5, 119.6, 2.3, 2, 320],  // Taiwan Strait (Penghu)
    [9.3, 79.6, 1.4, 1.3, 220],  // Palk Strait (Sri Lanka)
    [43.5, 14.5, 2.2, 3, 300],   // Northern Adriatic
    [27.5, -82.5, 3, 3, 250],    // Florida / Gulf shelf
    [45.5, -54, 3, 5, 300],      // Grand Banks
    [47.5, 142, 4, 3, 250],      // Sakhalin / Tatar strait
    [-53, -69, 2, 3, 200],       // Tierra del Fuego
    [10.5, -61.5, 1.2, 1.5, 150],// Trinidad
    [-1.5, -48, 3, 4, 300],      // Amazon mouth shelf
    [41, 28.5, 0.6, 1.2, 60],    // Bosphorus/Dardanelles
  ];

  // Macro-regions used for population structure and naming
  const REGIONS = [T('Southern Africa'),T('East Africa'),T('West & Central Africa'),T('North Africa & Sahara'),T('Arabia'),
    T('Levant & Near East'),T('Europe'),T('Central Asia'),T('North Asia & Siberia'),T('South Asia'),T('East Asia'),
    T('Sunda (SE Asia)'),T('Wallacea & Philippines'),T('Sahul (Australia–New Guinea)'),T('North America'),T('South America'),T('Oceania'),T('Antarctica')];
  function regionOf(lat, lon) {
    if (lat < -60) return 17; // Antarctica
    if (lat >= 60 && lon < Math.min(-168.5, -168.5 + 2 * (lat - 65.5))) return 8; // Chukotka crosses the date line
    if (lon < -30) return lat > 13 ? 14 : 15;
    if (lon >= 160 || (lon > 130 && lat > 0 && lat < 30 && lon > 150)) return lat > 50 ? 8 : 16;
    if (lon >= -30 && lon < 60 && lat < 38) {
      // Africa / Arabia / Near East
      const inArabia = lat > 12 && lat < 30 && lon > 36 && (lon - 36) > (30 - lat) * 0.1 && !(lat < 30 && lon < 43 && lat < 14);
      if (lat >= 29 && lon > 26) return 5;
      if (inArabia && lon > 38.5 - (lat - 12) * 0.2) return 4;
      if (lat > 15) return 3;
      if (lat < -8) return 0;
      if (lon > 28) return 1;
      return 2;
    }
    if (lat >= 29 && lat < 43 && lon >= 26 && lon < 63) return 5;
    if (lon < 45 && lat >= 35) return 6;
    if (lat >= 50 && lon >= 45) return lon < 60 ? 6 : 8;
    if (lat >= 35 && lon >= 45 && lon < 92) return lat > 28 ? 7 : 9;
    if (lon >= 60 && lon < 92 && lat < 35) return 9;
    if (lon >= 92 && lat >= 18) return 10;
    if (lat > -11 && lat < 18 && lon >= 92 && lon < 119) return 11;
    if (lat > -11 && lat < 21 && lon >= 119 && lon < 131) return 12;
    if (lon >= 105 && lat <= 0) return (lon >= 131 || lat <= -11) ? 13 : 12;
    if (lon >= 131 && lat < 10 && lat > 0) return 13;
    return 16;
  }

  // ---- state ----
  const W = {
    TW, TH, GW, GH, N, SUB, B, BIOMES, REGIONS, regionOf,
    ready: false,
    // pixel fields
    pxH: null, pxM: null, pxIce0: null, pxShade: null, pxPhoto: null, pxBiome0: null, pxLake: null,
    // cell fields
    lat: new Float32Array(N), lon: new Float32Array(N), cosLat: new Float32Array(N),
    areaFull: new Float32Array(N), area: new Float32Array(N),
    cellH: null, land: new Uint8Array(N), land0: new Uint8Array(N), landFrac: new Float32Array(N), hiFrac: new Float32Array(N), hiElev: new Float32Array(N),
    elev: new Float32Array(N), Mbase: new Float32Array(N), ice0: new Uint8Array(N),
    distCoast: new Float32Array(N), region: new Uint8Array(N),
    T0: new Float32Array(N), T: new Float32Array(N), M: new Float32Array(N), mMul: new Float32Array(N), mAdd: new Float32Array(N),
    iceF: new Float32Array(N), ice: new Uint8Array(N), biome: new Uint8Array(N), prod: new Float32Array(N),
    coast: new Uint8Array(N), lake: new Float32Array(N), lakeShore: new Float32Array(N), river: new Float32Array(N), kMul: new Float32Array(N).fill(1), kBase: new Float32Array(N), skinOpt: new Float32Array(N),
    nb: new Int32Array(N * 8), nbw: new Float32Array(N * 8),
    landIdx: new Int32Array(0), rowStart: new Int32Array(GH + 1),
    seaStart: null, seaTo: null, seaDist: null,
    curSL: 999, climate: null, landVersion: 0, climVersion: 0,
  };

  const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
  const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

  function loadImage(url) {
    return new Promise((res, rej) => {
      const im = new Image();
      im.crossOrigin = 'anonymous';
      // decode off the main thread (the three images decode in parallel), so drawing them in pixels() does not stall
      im.onload = () => { if (im.decode) im.decode().then(() => res(im), () => res(im)); else res(im); };
      im.onerror = () => {
        // local copy missing? try the CDN once
        if (url.startsWith('vendor/')) { im.onerror = () => rej(new Error(T('Failed to load {url}', { url }))); im.src = IMG_CDN + url.split('/').pop(); }
        else rej(new Error(T('Failed to load {url}', { url })));
      };
      im.src = url;
    });
  }
  function pixels(im) {
    const cv = document.createElement('canvas');
    cv.width = TW; cv.height = TH;
    const cx = cv.getContext('2d', { willReadFrequently: true });
    cx.imageSmoothingEnabled = true;
    cx.drawImage(im, 0, 0, TW, TH);
    return cx.getImageData(0, 0, TW, TH).data;
  }

  // latitude-band mean annual sea-level temperature for the present day (°C)
  const LAT_T = [[0,27],[10,26.5],[20,25],[30,20],[40,13.5],[50,6.5],[60,-1],[70,-10],[80,-18],[90,-25]];
  const LAT_TS = [[0,27],[10,26],[20,23.5],[30,18.5],[40,12.5],[50,6],[60,0],[70,-10],[80,-25],[90,-40]];
  function latT(lat) {
    const tab = lat >= 0 ? LAT_T : LAT_TS;
    const a = Math.abs(lat);
    const i = Math.min(8, Math.floor(a / 10));
    const f = (a - tab[i][0]) / 10;
    return tab[i][1] + (tab[i + 1][1] - tab[i][1]) * f;
  }

  function pxLatLon(x, y) { return [90 - (y + 0.5) * 180 / TH, -180 + (x + 0.5) * 360 / TW]; }

  async function load(progress) {
    progress(T('Downloading Earth topography…'), 0.05);
    const [imTopo, imWater, imMarble] = await Promise.all([
      loadImage(IMG + 'earth-topology.png'), loadImage(IMG + 'earth-water.png'), loadImage(IMG + 'earth-blue-marble.jpg')]);
    progress(T('Reading elevation & coastlines…'), 0.25);
    await tick();
    const topo = pixels(imTopo), water = pixels(imWater), photo = pixels(imMarble);
    const P = TW * TH;
    W.pxPhoto = photo;
    // determine water polarity: sample mid-Atlantic and Sahara
    const pAt = (lat, lon) => (Math.floor((90 - lat) / 180 * TH) * TW + Math.floor((lon + 180) / 360 * TW)) * 4;
    const waterBright = water[pAt(0, -30)] > water[pAt(22, 15)];
    const isWater = new Uint8Array(P);
    for (let i = 0; i < P; i++) { const v = water[i * 4]; isWater[i] = waterBright ? (v > 128 ? 1 : 0) : (v < 128 ? 1 : 0); }

    // The photographic water mask loses the Maltese islands and straightens
    // long peninsulas on Crete and Cyprus. Resample the surveyed coastline
    // before building bathymetry, elevations and habitable land fractions.
    const coastAtlas = typeof HistoryStarts !== 'undefined' && HistoryStarts.START['1950'];
    if (coastAtlas?.mapOwnerAt) for (const [south,north,west,east] of [
      [34.75,35.8,23.35,26.4], [34.45,35.8,32.18,34.7], [35.75,36.12,14.12,14.6]
    ]) {
      for (let y=Math.floor((90-north)*SUB); y<(90-south)*SUB; y++) {
        for (let x=Math.floor((west+180)*SUB); x<(east+180)*SUB; x++) {
          let dry=0;
          for (const dy of [.2,.5,.8]) for (const dx of [.2,.5,.8])
            if (coastAtlas.mapOwnerAt(90-(y+dy)/SUB,(x+dx)/SUB-180)) dry++;
          isWater[y*TW+x] = dry>=4 ? 0 : 1;
        }
      }
    }

    // lakes: small water components
    progress(T('Finding lakes and seas…'), 0.35); await tick();
    const pxLake = new Uint8Array(P);
    {
      const open = isWater.slice(); // water pixels not yet reached by a flood fill
      const q = new Int32Array(P), lastRow = P - TW;
      for (let s = 0; s < P; s++) {
        if (!open[s]) continue;
        let h = 0, t = 0; q[t++] = s; open[s] = 0;
        while (h < t) {
          const p = q[h++], x = p % TW;
          let n = x < TW - 1 ? p + 1 : p + 1 - TW; if (open[n]) { open[n] = 0; q[t++] = n; }
          n = x > 0 ? p - 1 : p - 1 + TW; if (open[n]) { open[n] = 0; q[t++] = n; }
          if (p >= TW) { n = p - TW; if (open[n]) { open[n] = 0; q[t++] = n; } }
          if (p < lastRow) { n = p + TW; if (open[n]) { open[n] = 0; q[t++] = n; } }
        }
        if (t < 2600) for (let k = 0; k < t; k++) pxLake[q[k]] = 1;
      }
    }
    W.pxLake = pxLake;

    // elevation (topology map: brightness ~ elevation)
    const pxH = new Float32Array(P);
    {
      const hOf = new Float64Array(256); // brightness → metres (256 possible values)
      for (let v = 0; v < 256; v++) hOf[v] = 15 + Math.pow(v / 255, 1.3) * 6300;
      for (let i = 0; i < P; i++) pxH[i] = isWater[i] ? 0 : hOf[topo[i * 4]];
    }

    // ocean distance to land (km), chamfer transform with latitude-scaled x step
    progress(T('Modelling continental shelves…'), 0.45); await tick();
    const dist = new Float32Array(P);
    const INF = 1e9;
    for (let i = 0; i < P; i++) dist[i] = (isWater[i] && !pxLake[i]) ? INF : 0;
    const pkm = 40030 / TW; // km per pixel at equator
    const rowLat = new Float64Array(TH), colLon = new Float64Array(TW);
    for (let y = 0; y < TH; y++) rowLat[y] = 90 - (y + 0.5) * 180 / TH;
    for (let x = 0; x < TW; x++) colLon[x] = -180 + (x + 0.5) * 360 / TW;
    for (let it = 0; it < 2; it++) {
      for (let y = 0; y < TH; y++) {
        const dx = pkm * Math.max(0.05, Math.cos(rowLat[y] * Math.PI / 180)), dy = pkm, dd = Math.hypot(dx, dy);
        const r = y * TW, u = r - TW;
        for (let x = 0; x < TW; x++) {
          const i = r + x; let d = dist[i]; if (d === 0) continue;
          const xl = x > 0 ? x - 1 : TW - 1, xr = x < TW - 1 ? x + 1 : 0;
          let v = dist[r + xl] + dx; if (v < d) d = v;
          if (y > 0) { v = dist[u + x] + dy; if (v < d) d = v; v = dist[u + xl] + dd; if (v < d) d = v; v = dist[u + xr] + dd; if (v < d) d = v; }
          dist[i] = d;
        }
      }
      for (let y = TH - 1; y >= 0; y--) {
        const dx = pkm * Math.max(0.05, Math.cos(rowLat[y] * Math.PI / 180)), dy = pkm, dd = Math.hypot(dx, dy);
        const r = y * TW, u = r + TW;
        for (let x = TW - 1; x >= 0; x--) {
          const i = r + x; let d = dist[i]; if (d === 0) continue;
          const xl = x > 0 ? x - 1 : TW - 1, xr = x < TW - 1 ? x + 1 : 0;
          let v = dist[r + xr] + dx; if (v < d) d = v;
          if (y < TH - 1) { v = dist[u + x] + dy; if (v < d) d = v; v = dist[u + xl] + dd; if (v < d) d = v; v = dist[u + xr] + dd; if (v < d) d = v; }
          dist[i] = d;
        }
      }
    }
    {
      // shelf width per water pixel: only the shelf ellipses whose latitude band covers this row can apply
      const rowS = [], rowB = new Float64Array(SHELVES.length);
      for (let y = 0; y < TH; y++) {
        const lat = rowLat[y], r = y * TW;
        rowS.length = 0;
        for (let k = 0; k < SHELVES.length; k++) { const s = SHELVES[k], b = ((lat - s[0]) / s[2]) ** 2; if (b < 1) { rowB[rowS.length] = b; rowS.push(s); } }
        const ns = rowS.length;
        for (let x = 0; x < TW; x++) {
          const i = r + x;
          if (pxLake[i]) { pxH[i] = LAKE_H; continue; }
          if (!isWater[i]) continue;
          // Western India's shelf follows distance from the coast, rather than a
          // radial Gujarat patch (which drew an artificial circular shoal).
          // Still synthetic bathymetry: taper the regional width into adjacent seas.
          const westIndia = smooth((lat - 17) / 2) * smooth((26 - lat) / 2)
            * smooth((colLon[x] - 65) / 2) * smooth((75 - colLon[x]) / 2);
          let Wk = Math.max(3, westIndia * (110 + 60 * smooth((lat - 19) / 4)));
          if (ns) {
            const lon = colLon[x];
            for (let k = 0; k < ns; k++) {
              const s = rowS[k];
              let dl = lon - s[1]; if (dl > 180) dl -= 360; if (dl < -180) dl += 360;
              const rr = Math.sqrt((dl / s[3]) ** 2 + rowB[k]);
              if (rr < 1) Wk = Math.max(Wk, s[4] * smooth((1 - rr) / 0.35));
            }
          }
          const d = Math.max(0, dist[i] - 12);
          pxH[i] = d < Wk ? -(Wk > 60 ? 20 + 105 * Math.pow(d / Wk, 0.6) : 8 + 117 * d / Wk) : -(125 + (d - Wk) * 25);
        }
      }
    }
    W.pxH = pxH;

    // moisture from vegetation colour; present ice
    progress(T('Reading vegetation…'), 0.6); await tick();
    const pxM = new Float32Array(P), pxIce0 = new Uint8Array(P), pxShade = new Float32Array(P);
    for (let y = 0; y < TH; y++) {
      const polar = Math.abs(rowLat[y]) > 58, r0 = y * TW, up = y > 0 ? -TW : 0, dn = y < TH - 1 ? TW : 0;
      for (let x = 0; x < TW; x++) {
        const i = r0 + x, j = i * 4;
        const r = photo[j], g = photo[j + 1], b = photo[j + 2];
        const s = r + g + b + 1, gf = g / s, rf = r / s, br = s / 765;
        const m = 0.55 + (gf - 0.36) * 6 - (rf - 0.38) * 3.2 - (br - 0.3) * 1.3;
        pxM[i] = m < 0 ? 0 : m > 1 ? 1 : m;
        const h = pxH[i];
        if (h > 0) {
          if (s > 560 && (polar || h > 5200)) {
            const mx = r > g ? (r > b ? r : b) : (g > b ? g : b), mn = r < g ? (r < b ? r : b) : (g < b ? g : b);
            // Seasonal snow in the source photo covers whole valleys on both
            // approaches to the Bering Strait. Keep glacial highlands and the
            // Gulf of Alaska coast; the ice-sheet model supplies glacial-age ice.
            const lat = rowLat[y], lon = colLon[x];
            const beringLowland = h < 1400 && lat < 72 && (
              (lat > 58 && (lon > 125 || lon < -165)) ||
              (lat > 62 && lon >= -165 && lon < -130));
            if (mx - mn < 45 && !beringLowland) pxIce0[i] = 1;
          }
          // hillshade
          const hl = pxH[x > 0 ? i - 1 : i - 1 + TW], hr = pxH[x < TW - 1 ? i + 1 : i + 1 - TW], hu = pxH[i + up], hd = pxH[i + dn];
          const hx = (hr > 0 ? hr : 0) - (hl > 0 ? hl : 0), hy = (hd > 0 ? hd : 0) - (hu > 0 ? hu : 0);
          const sh = 1 - (hx - hy) * 0.00045;
          pxShade[i] = sh < 0.6 ? 0.6 : sh > 1.35 ? 1.35 : sh;
        } else pxShade[i] = 1;
      }
    }
    W.pxM = pxM; W.pxIce0 = pxIce0; W.pxShade = pxShade;
    // multi-octave value noise for natural ice-sheet margins
    {
      const pxN = new Float32Array(P);
      const oct = [[48, 0.55], [140, 0.3], [420, 0.15]];
      for (const [gs, amp] of oct) {
        const gw = gs + 1, gh = Math.ceil(gs / 2) + 1, g = new Float32Array(gw * gh);
        for (let i = 0; i < g.length; i++) g[i] = Math.random() * 2 - 1;
        const X0 = new Int32Array(TW), X1 = new Int32Array(TW), TX = new Float64Array(TW); // column lookups, the same for every row
        for (let x = 0; x < TW; x++) { const fx = x / TW * gs, x0 = Math.floor(fx); X0[x] = x0; X1[x] = (x0 + 1) % gs; TX[x] = fx - x0; }
        for (let y = 0; y < TH; y++) {
          const fy = y / TH * (gh - 1), y0 = Math.floor(fy), ty = fy - y0, y1 = Math.min(gh - 1, y0 + 1);
          const a = y0 * gw, b = y1 * gw, r = y * TW;
          for (let x = 0; x < TW; x++) {
            const x0 = X0[x], x1 = X1[x], tx = TX[x];
            const v = (g[a + x0] * (1 - tx) + g[a + x1] * tx) * (1 - ty) + (g[b + x0] * (1 - tx) + g[b + x1] * tx) * ty;
            pxN[r + x] += v * amp;
          }
        }
      }
      W.pxNoise = pxN;
    }

    // cells
    progress(T('Building simulation grid…'), 0.72); await tick();
    const cellH = new Float32Array(N * SUB * SUB);
    for (let cy = 0; cy < GH; cy++) for (let cx = 0; cx < GW; cx++) {
      const c = cy * GW + cx;
      const lat = 90 - (cy + 0.5), lon = -180 + cx + 0.5;
      W.lat[c] = lat; W.lon[c] = lon; W.cosLat[c] = Math.cos(lat * Math.PI / 180);
      W.areaFull[c] = 12364 * W.cosLat[c];
      W.region[c] = regionOf(lat, lon);
      W.skinOpt[c] = uvSkin(lat, 0, 0.4); // refined with altitude and cloud in updateClimate
      let mS = 0, mN = 0, ic = 0, k = 0, lakePixels = 0;
      for (let py = 0; py < SUB; py++) for (let px = 0; px < SUB; px++) {
        const i = (cy * SUB + py) * TW + cx * SUB + px;
        cellH[c * SUB * SUB + k++] = pxH[i];
        lakePixels += pxLake[i];
        if (pxH[i] > 0) { mS += pxM[i]; mN++; ic += pxIce0[i]; }
      }
      W.lake[c] = lakePixels / (SUB * SUB);
      W.Mbase[c] = mN ? mS / mN : -1;
      W.ice0[c] = mN && ic / mN > 0.45 ? 1 : 0;
      W.land0[c] = mN / (SUB * SUB) >= 0.3 || (mN > 0 && smallIslandCell(lat, lon)) ? 1 : 0;
    }
    // sort each cell's samples descending and build prefix sums for O(log n) land fraction
    const S2 = SUB * SUB;
    W.cellPre = new Float64Array(N * (S2 + 1));
    const tmp = new Float32Array(S2);
    for (let c = 0; c < N; c++) {
      for (let k = 0; k < S2; k++) tmp[k] = cellH[c * S2 + k];
      tmp.sort(); tmp.reverse();
      let acc = 0; W.cellPre[c * (S2 + 1)] = 0;
      for (let k = 0; k < S2; k++) { cellH[c * S2 + k] = tmp[k]; acc += tmp[k]; W.cellPre[c * (S2 + 1) + k + 1] = acc; }
    }
    W.cellH = cellH;
    // caves & karst: rugged terrain plus the great limestone regions of the world
    {
      const KARST = [ // [lat0, lat1, lon0, lon1, weight]
        [21, 30, 102, 113, 1], [14, 23, 97, 107, 0.85], [41, 46.5, 13, 20.5, 1], [17.5, 22, -92, -86, 0.8], [28, 36, 45, 55, 0.7],
        [36, 38.5, 28, 36, 0.7], [42, 44, -8, 3, 0.85], [43, 46, 0, 5.5, 0.85], [36, 38, -88, -84, 0.8], [-32.5, -30, 124, 132, 0.6],
        [-6, 2, 110, 122, 0.6], [-27, -25, 26, 29, 0.7], [44, 46, 33, 42, 0.5], [50, 53, 83, 88, 0.55], [31, 34, 34, 37, 0.6],
        [45, 50, 17, 26, 0.45], [36, 41, 13, 18, 0.5], [26, 31, 30, 33, 0.3], [18, 23, -78, -71, 0.6], [-20, -14, 125, 130, 0.4] ];
      W.karst = new Float32Array(N);
      const S2k = SUB * SUB;
      for (let c = 0; c < N; c++) {
        let n = 0, sm = 0, sq = 0;
        for (let k = 0; k < S2k; k++) { const h = cellH[c * S2k + k]; if (h > 0) { n++; sm += h; sq += h * h; } }
        if (n < 4) continue;
        const mean = sm / n, sd = Math.sqrt(Math.max(0, sq / n - mean * mean));
        const lat = 90 - (((c / GW) | 0) + 0.5), lon = -180 + (c % GW) + 0.5;
        let box = 0;
        for (const [a0, a1, o0, o1, wt] of KARST) if (lat >= a0 && lat <= a1 && lon >= o0 && lon <= o1) box = Math.max(box, wt);
        W.karst[c] = clamp(0.55 * Math.min(1, sd / 700) + 0.75 * box, 0, 1);
      }
    }
    // ice-sheet growth "cost distance" from each centre: ice advances readily over moist uplands,
    // slowly across dry continental interiors (e.g. Siberia stayed mostly ice-free) and barely over deep sea
    const presentDepth = c => { const base = c * S2; return cellH[base + (S2 >> 1)]; }; // median sample
    W.iceCand = Climate.ICE.map(s => {
      const dist = new Float32Array(N).fill(1e9), heap = [];
      const push = (c, v) => { heap.push([v, c]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
      const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
      const c0 = Math.floor(90 - s.lat) * GW + ((Math.floor(s.lon + 180) % GW) + GW) % GW;
      dist[c0] = 0; push(c0, 0);
      const lim = s.r * 1.05;
      while (heap.length) {
        const [v, c] = pop(); if (v > dist[c]) continue;
        const cy = (c / GW) | 0, cx = c - cy * GW;
        for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
          if (!ox && !oy) continue;
          const yy = cy + oy; if (yy < 0 || yy >= GH) continue;
          const j = yy * GW + (cx + ox + GW) % GW;
          const lonj = -180 + (j % GW) + 0.5; if (s.lonMax !== undefined && lonj > s.lonMax) continue;
          const h = presentDepth(j);
          let f;
          if (h > 0) f = (h > 1200 ? 0.6 : h > 400 ? 0.8 : 1) * (0.7 + 0.9 * (1 - Math.max(0, W.Mbase[j])));
          else f = h > -350 ? 1.5 : 4.5;
          const km = 111 * Math.hypot(ox * W.cosLat[c], oy) * f;
          const nv = v + km;
          if (nv < dist[j] && nv < lim) { dist[j] = nv; push(j, nv); }
        }
      }
      const cells = [], dd = [];
      for (let c = 0; c < N; c++) if (dist[c] < lim) { cells.push(c); dd.push(dist[c]); }
      return { cells: Int32Array.from(cells), dist: Float32Array.from(dd) };
    });
    // fill moisture for shelf cells from neighbours (iterative dilation)
    for (let it = 0; it < 40; it++) {
      let changed = 0;
      const nm = W.Mbase.slice();
      for (let c = 0; c < N; c++) {
        if (W.Mbase[c] >= 0) continue;
        const cy = (c / GW) | 0, cx = c - cy * GW;
        let s = 0, n = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const yy = cy + dy; if (yy < 0 || yy >= GH) continue;
          const j = yy * GW + (cx + dx + GW) % GW;
          if (W.Mbase[j] >= 0) { s += W.Mbase[j]; n++; }
        }
        if (n) { nm[c] = s / n; changed++; }
      }
      W.Mbase.set(nm);
      if (!changed) break;
    }
    for (let c = 0; c < N; c++) if (W.Mbase[c] < 0) W.Mbase[c] = 0.4;
    // distance to present coast (km), on cells
    {
      const d = W.distCoast; for (let c = 0; c < N; c++) d[c] = W.land0[c] ? 1e9 : 0;
      for (let it = 0; it < 3; it++) {
        for (let c = 0; c < N; c++) relaxCell(d, c);
        for (let c = N - 1; c >= 0; c--) relaxCell(d, c);
      }
    }

    progress(T('Computing present-day climate…'), 0.82); await tick();
    W.climate = Climate.state(0);
    updateLand(0);
    updateClimate(W.climate);
    // present-day biome per pixel, for photo blending
    W.pxBiome0 = new Uint8Array(P);
    for (let y = 0; y < TH; y++) paintRow(null, y, true);
    W.ready = true;
    progress(T('Ready'), 1);
  }
  function relaxCell(d, c) {
    if (d[c] === 0) return;
    const cy = (c / GW) | 0, cx = c - cy * GW;
    const dx = 111 * W.cosLat[c], dy = 111;
    let v = d[c];
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
      if (!ox && !oy) continue;
      const yy = cy + oy; if (yy < 0 || yy >= GH) continue;
      const j = yy * GW + (cx + ox + GW) % GW;
      const s = Math.hypot(ox * dx, oy * dy);
      if (d[j] + s < v) v = d[j] + s;
    }
    d[c] = v;
  }
  const tick = () => new Promise(r => setTimeout(r, 0));

  // neighbour links to cut: [rowA(lat top edge), lon0, lon1] cuts links between rows (90-lat) and (91-lat)
  const BLOCK = [[37, -8, -1]]; // Strait of Gibraltar
  const blocked = (c, j) => { const ra = (c / GW) | 0, rb = (j / GW) | 0; if (ra === rb) return false; const lo = W.lon[c];
    for (const [lat, l0, l1] of BLOCK) { const r = 90 - lat; if (Math.min(ra, rb) === r && Math.max(ra, rb) === r + 1 && lo > l0 && lo < l1) return true; } return false; };
  /* meridian cuts: the deep Sape Strait (~120° E) kept Flores apart from Sumbawa even at glacial lowstands, so only rafts
     (seaRange ≥ 2) reach it, as in Sim's isleCut; without it Sundaland peoples walked onto Flores over the 1° grid */
  const MCUT = [[-10, -7, 120]];
  const mcut = (c, j) => { for (const [la0, la1, lo] of MCUT) if ((W.lon[c] < lo) !== (W.lon[j] < lo) && ((W.lat[c] > la0 && W.lat[c] < la1) || (W.lat[j] > la0 && W.lat[j] < la1))) return true; return false; };
  let OFFS = null, SEA_TO = null, SEA_D = null;
  const FORCE_LAND = [[-8.5, 120.5], [-8.5, 121.5], [-8.5, 122.5]];
  // These narrow islands straddle 1-degree cells. Retain the land pixels they
  // actually contain even below the normal 30% threshold; never fill empty sea.
  const smallIslandCell = (lat, lon) =>
    (lat > 39 && lat < 40 && lon > 2 && lon < 4) || // Majorca
    (lat > 34 && lat < 36 && lon > 23 && lon < 27) || // Crete
    (lat >= 18.5 && lat <= 22.5 && lon >= -160.5 && lon <= -154.5) || // Hawaiian chain
    (lat >= -22.5 && lat <= -13.5 && lon >= -176.5 && lon <= -169.5) || // Tonga and Samoa
    (lat >= 12.5 && lat <= 18.5 && lon >= 144.5 && lon <= 146.5) || // Marianas
    (lat >= 24.5 && lat <= 28.5 && lon >= 123.5 && lon <= 130.5) || // Ryukyu Islands
    (lat >= 10.5 && lat <= 18.5 && lon >= -64.5 && lon <= -59.5) || // Lesser Antilles
    (lat >= 22.5 && lat <= 27.5 && lon >= -79.5 && lon <= -72.5) || // Bahamas
    (lat >= 34.5 && lat <= 35.5 && lon >= 32.5 && lon <= 34.5) || // Cyprus
    ((lat === 35.5 || lat === 36.5) && lon === 14.5) || // Malta and Gozo
    (lat >= 61.5 && lat <= 62.5 && lon >= -7.5 && lon <= -6.5); // Faroes
  const cellOf = (lat, lon) => Math.floor(90 - lat) * GW + ((Math.floor(lon + 180) % GW) + GW) % GW;
  // ---- exotic rivers: water carried through deserts from wetter headwaters ----
  // A 1° cell of desert scores the desert's productivity, but the floodplain, gallery forest and game along the Nile,
  // Tigris–Euphrates, Indus or the Niger bend fed foragers (and later farmers) in the middle of it. Each course is a
  // [lat, lon] polyline; cells it crosses get a productivity floor (RIVER_P, about semi-desert scrub, for a narrow
  // green strip in a large dry cell). Farming potential is left to the biome.
  const RIVER_P = 0.03;
  const RIVERS = [
    [[31.4, 31.3], [30.1, 31.2], [27.2, 31.2], [25.7, 32.6], [24.1, 32.9], [21.8, 31.3], [19.2, 30.5], [18.5, 31.8], [19.5, 33.3], [17.7, 33.9], [15.6, 32.5]], // Nile to Khartoum
    [[30.4, 47.9], [31.3, 45.9], [32.5, 44.4], [34.4, 41.0], [35.9, 39.0], [37.0, 38.2]], // Euphrates
    [[31.0, 47.4], [32.5, 45.8], [33.3, 44.4], [35.4, 43.3], [36.3, 43.1], [37.9, 40.2]], // Tigris
    [[24.1, 67.6], [25.4, 68.4], [27.7, 68.9], [29.0, 70.8], [30.2, 71.4], [32.9, 71.6], [33.9, 72.2]], // Indus
    [[13.5, -6.2], [14.5, -4.2], [15.6, -3.7], [16.8, -3.0], [16.3, -0.1], [15.0, 1.0], [13.5, 2.1]], // the Niger bend
    [[43.7, 59.0], [41.5, 60.6], [39.1, 63.6], [37.2, 67.3]], // Amu Darya
    [[46.0, 61.5], [44.8, 65.5], [42.3, 68.8], [40.3, 71.0]], // Syr Darya
    [[-4, -73], [-3.5, -70], [-3.2, -65], [-3.1, -60], [-2.4, -55], [-1, -51]], // Amazon
    [[30.7, 111.3], [30.6, 114.3], [29.7, 116.0], [31.5, 118.4], [31.4, 121.5]], // middle and lower Yangtze
    [[34.7,110.3],[34.9,112.5],[34.9,114.3],[35.5,115.2],[36.7,117],[37.8,119.2]], // lower Yellow River
    [[20.3,100.1],[19.9,102.1],[18,101.5],[17.9,103.6],[15.1,105.8],[13.5,106],[11.6,104.9],[9.8,106.3]], // Mekong
    [[25.4,97.4],[22,96.1],[21.2,94.9],[18.8,95.2],[16.3,95.1]], // Irrawaddy
    [[15.7,100.1],[14.4,100.6],[13.5,100.6]], // Chao Phraya
    [[22.5,104],[21.3,105.4],[21,105.9],[20.3,106.4]], // Red River delta
    [[27.8,95.5],[26.8,94.1],[26.2,91.7],[26,90],[24.8,89.7],[23.8,89.8]], // Brahmaputra
    [[19.9,73.5],[19.5,75.6],[19,77.3],[18.8,79.6],[18.5,80.4],[17.6,81.3],[16.7,82.2]], // Godavari
    [[17.9,73.7],[16.6,74.6],[16.3,76.6],[16.1,78.3],[16.6,80.2],[15.8,80.9]], // Krishna
    [[12.4,76.6],[12.2,77.3],[11.8,77.8],[10.9,78.8],[10.9,79.8]], // Kaveri
    [[44.9,20.4],[44.7,22.4],[44.1,23.1],[43.7,25],[44.2,27.4],[45.3,28.8]], // lower Danube
    [[24.8, 80.2], [25.5, 81.9], [25.3, 83], [25.6, 85.1], [24.2, 88.3], [23.2, 90.5]], // Ganges plain
    [[34.9, -90.2], [32.3, -90.9], [30.5, -91.2], [29.2, -89.3]], // lower Mississippi
    [[-28.6, 16.5], [-28.4, 19.5], [-29.4, 22.3], [-29.6, 24.6]], // Orange
  ];
  function markRivers() {
    W.river.fill(0);
    for (const L of RIVERS) for (let i = 1; i < L.length; i++) {
      const [a0, o0] = L[i - 1], [a1, o1] = L[i], n = Math.ceil(Math.hypot(a1 - a0, o1 - o0) / 0.25);
      for (let k = 0; k <= n; k++) { const f = k / n; W.river[cellOf(a0 + (a1 - a0) * f, o0 + (o1 - o0) * f)] = 1; }
    }
    W.riversMarked = true;
  }
  // ---- land/sea for a given sea level ----
  function updateLand(sl) {
    W.curSL = sl;
    const S2 = SUB * SUB;
    const cellH = W.cellH, cellPre = W.cellPre, landFrac = W.landFrac, land = W.land, elev = W.elev, area = W.area, areaFull = W.areaFull, cosLat = W.cosLat, lonA = W.lon;
    for (let c = 0; c < N; c++) {
      // samples sorted descending: count those above sea level by binary search
      const base = c * S2;
      let lo = 0, hi = S2;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (cellH[base + mid] > sl) lo = mid + 1; else hi = mid; }
      const n = lo, es = cellPre[c * (S2 + 1) + n] - n * sl, f = n / S2;
      landFrac[c] = f;
      const smallIsland = smallIslandCell(W.lat[c], lonA[c]);
      land[c] = f >= 0.3 || (n > 0 && smallIsland) ? 1 : 0;
      elev[c] = n ? es / n : 0;
      // sub-cell highlands: the share of this cell's land above 2,500 m and its mean height, so a cell that is half Altiplano and
      // half Amazonian slope (or Ethiopian plateau cut by gorges) is not averaged down to a harmless ~2,000 m
      { const th = sl + 2500; let a = 0, b = n; while (a < b) { const mid = (a + b) >> 1; if (cellH[base + mid] > th) a = mid + 1; else b = mid; }
        W.hiFrac[c] = n ? a / n : 0; W.hiElev[c] = a ? (cellPre[c * (S2 + 1) + a] - a * sl) / a : 0; }
      area[c] = areaFull[c] * (smallIsland ? f : (f > 0.4 ? f : 0.4));
    }
    // sub-grid geography the 1° grid would otherwise get wrong
    if (W.doverRidge) for (const [la, lo] of [[51.5, 1.5], [50.5, 1.5], [51.5, 0.5]]) { const c = cellOf(la, lo); land[c] = 1; elev[c] = Math.max(elev[c], 60); area[c] = areaFull[c] * 0.5; } // Weald–Artois chalk ridge (breached ~450 ka)
    for (const [la, lo] of FORCE_LAND) { const c = cellOf(la, lo); if (!land[c]) { land[c] = 1; elev[c] = Math.max(elev[c], 300); area[c] = areaFull[c] * 0.7; } } // Flores
    // The sampled terrain can miss these islands entirely. Use their actual
    // surface areas for carrying capacity when the raster supplies no dry land.
    for (const [lat, lon, km2] of [[13.5, 144.5, 544], [26.5, 127.5, 1208], [-17.5, 168.5, 899]]) { // Guam, Okinawa, Efate
      const c = cellOf(lat, lon);
      if (!land[c] && sl < 50) {
        land[c] = 1; area[c] = km2; landFrac[c] = km2 / areaFull[c];
        elev[c] = Math.max(50, elev[c]);
      }
    }
    // land index & row starts
    let cnt = 0; for (let c = 0; c < N; c++) if (land[c]) cnt++;
    const li = new Int32Array(cnt); let k = 0;
    const rowStart = W.rowStart;
    for (let r = 0; r < GH; r++) { rowStart[r] = k; for (let x = 0; x < GW; x++) { const c = r * GW + x; if (land[c]) li[k++] = c; } }
    rowStart[GH] = k;
    W.landIdx = li;
    // neighbours
    const nb = W.nb, nbw = W.nbw, coast = W.coast;
    nb.fill(-1); coast.fill(0); W.lakeShore.fill(0);
    const bRow = 90 - BLOCK[0][0], bl0 = BLOCK[0][1], bl1 = BLOCK[0][2];
    for (let q = 0; q < cnt; q++) {
      const c = li[q], cy = (c / GW) | 0, cx = c - cy * GW;
      let m = 0; const cl = cosLat[c]; const ew = Math.min(3, 1 / (cl > 0.2 ? cl : 0.2));
      let oc = 0, lakeShare = W.lake[c];
      const blk = (cy === bRow || cy === bRow + 1) && lonA[c] > bl0 && lonA[c] < bl1;
      for (let oy = -1; oy <= 1; oy++) {
        const yy = cy + oy; if (yy < 0 || yy >= GH) continue;
        if (blk && oy !== 0 && Math.min(cy, yy) === bRow) { oc = 1; continue; }
        for (let ox = -1; ox <= 1; ox++) {
          if (!ox && !oy) continue;
          let xx = cx + ox; if (xx < 0) xx += GW; else if (xx >= GW) xx -= GW;
          const j = yy * GW + xx;
          if (!land[j]) { if (W.lake[j] > 0.5) lakeShare = Math.max(lakeShare, W.lake[j]); else oc = 1; continue; }
          if (mcut(c, j)) { oc = 1; continue; }
          nb[c * 8 + m] = j;
          nbw[c * 8 + m] = oy === 0 ? ew : (ox === 0 ? 1 : 0.5);
          m++;
        }
      }
      coast[c] = oc;
      W.lakeShore[c] = Math.min(1, 3 * lakeShare);
    }
    // sea-crossing links between coastal cells (2–5 cells apart)
    if (!OFFS) {
      const ox = [], oy = [];
      for (let y = -5; y <= 5; y++) for (let x = -5; x <= 5; x++) if (Math.max(Math.abs(x), Math.abs(y)) >= 2) { ox.push(x); oy.push(y); }
      OFFS = { x: Int8Array.from(ox), y: Int8Array.from(oy), mx: Int8Array.from(ox.map(v => Math.round(v / 2))), my: Int8Array.from(oy.map(v => Math.round(v / 2))) };
    }
    const st = new Int32Array(N + 1);
    if (!SEA_TO) { SEA_TO = new Int32Array(600000); SEA_D = new Float32Array(600000); }
    const to = SEA_TO, dd = SEA_D, OX = OFFS.x, OY = OFFS.y, MX = OFFS.mx, MY = OFFS.my, no = OX.length;
    let ns = 0;
    for (let c = 0; c < N; c++) {
      st[c] = ns;
      if (!land[c] || !coast[c]) continue;
      const cy = (c / GW) | 0, cx = c - cy * GW, cl2 = cosLat[c] * cosLat[c];
      for (let o = 0; o < no; o++) {
        const oy = OY[o], yy = cy + oy; if (yy < 0 || yy >= GH) continue;
        const ox = OX[o];
        const d2 = ox * ox * cl2 + oy * oy;
        if (d2 < 1.96 || d2 > 27.04) continue;
        let xx = cx + ox; if (xx < 0) xx += GW; else if (xx >= GW) xx -= GW;
        const j = yy * GW + xx;
        if (!coast[j] || !land[j]) continue;
        let mx = cx + MX[o]; if (mx < 0) mx += GW; else if (mx >= GW) mx -= GW;
        if (land[(cy + MY[o]) * GW + mx]) continue;
        if (ns < to.length) { to[ns] = j; dd[ns] = Math.round(Math.sqrt(d2) * 10) / 10; ns++; }
      }
    }
    st[N] = ns;
    W.seaStart = st; W.seaTo = to.slice(0, ns); W.seaDist = dd.slice(0, ns);
    W.landVersion++;
  }

  // ---- climate per cell ----
  const R_EARTH = 6371;
  function gcDist(lat1, lon1, lat2, lon2) {
    const p = Math.PI / 180;
    const s = Math.sin((lat2 - lat1) * p / 2) ** 2 + Math.cos(lat1 * p) * Math.cos(lat2 * p) * Math.sin((lon2 - lon1) * p / 2) ** 2;
    return 2 * R_EARTH * Math.asin(Math.min(1, Math.sqrt(s)));
  }

  // plateau warming (°C): grows with the height of the surrounding 3×3 block, up to +7 °C on the Tibetan Plateau
  function massElev(c) {
    const cy = (c / GW) | 0, cx = c - cy * GW;
    let s = 0, n = 0;
    for (let oy = -1; oy <= 1; oy++) {
      const yy = cy + oy; if (yy < 0 || yy >= GH) continue;
      for (let ox = -1; ox <= 1; ox++) { const j = yy * GW + (cx + ox + GW) % GW; s += W.land[j] ? W.elev[j] : 0; n++; }
    }
    const h = Math.min(W.elev[c], s / n);
    return h > 1500 ? Math.min(9, (h - 1500) * 0.003) : 0; // plateau heating: high plateaus run 5-9 °C warmer than free air at their height (Tibet, Altiplano)
  }
  // skin tone favoured by the local ultraviolet (0 = palest, 1 = darkest; Jablonski & Chaplin 2000): UV falls with latitude,
  // rises ~6% per km of altitude (the Tibetan Plateau and Altiplano are UV hotspots), and is cut by cloud in wet climates
  // (moisture M as a stand-in for cloudiness; deserts are cloudless). Selection on skin follows this field (sim.js optima)
  function uvSkin(lat, elev, M) {
    return clamp(1.15 - Math.abs(lat) / 45 + 0.06 * Math.max(0, elev) / 1000 - 0.15 * (M - 0.4), 0.05, 1);
  }
  function classify(T, M, elev, ice) {
    if (ice) return B.ICE;
    if (elev > 3700 && T < 3) return B.ALPINE;
    if (T < -15) return B.POLAR;
    if (T < -7) return M > 0.42 ? B.TUNDRA : B.STEPPE;
    if (T < 2) return M > 0.5 ? B.TAIGA : M > 0.2 ? B.STEPPE : B.DESERT;
    if (T < 12) return M > 0.58 ? B.TFOREST : M > 0.3 ? B.TGRASS : M > 0.16 ? B.XERIC : B.DESERT;
    if (T < 18.5) return M > 0.66 ? B.TFOREST : M > 0.45 ? B.MEDIT : M > 0.28 ? B.TGRASS : M > 0.14 ? B.XERIC : B.DESERT;
    return M > 0.8 ? B.RAIN : M > 0.58 ? B.TWOOD : M > 0.32 ? B.SAVANNA : M > 0.15 ? B.XERIC : B.DESERT;
  }

  function updateClimate(st) {
    W.climate = st;
    const G = st.G;
    // ice field
    const iceF = W.iceF;
    for (let c = 0; c < N; c++) iceF[c] = W.ice0[c] ? 1 : 0;
    Climate.ICE.forEach((s, si) => {
      if (G <= s.g0) return;
      const R = s.r * Math.pow((G - s.g0) / (1 - s.g0), 0.7);
      const cd = W.iceCand[si];
      for (let k = 0; k < cd.cells.length; k++) {
        const d = cd.dist[k];
        if (d < R) { const c = cd.cells[k], f = 1.5 - d / R; if (f > iceF[c]) iceF[c] = f; }
      }
    });
    // regional events
    W.kMul.fill(1);
    const boxEv = st.events.filter(e => e.box), nEv = boxEv.length;
    const massE = W.massE || (W.massE = new Float32Array(N));
    // the present-day temperature of each cell before any glacial anomaly (latitude, continentality, ocean currents) never
    // changes, nor does the latitude weighting of the anomaly: worked out once
    if (!W.Tstat) {
      const Ts = W.Tstat = new Float64Array(N), fa = W.dTa = new Float64Array(N), fn = W.dTn = new Float64Array(N);
      for (let c = 0; c < N; c++) {
        const lat = W.lat[c], lon = W.lon[c], al = Math.abs(lat);
        let T = latT(lat);
        // continentality & ocean currents
        if (al > 30) T -= Math.min(2500, W.distCoast[c]) / 1000 * 4.5 * clamp((al - 30) / 30, 0, 1.2);
        if (lat > 42 && lat < 72 && lon > -12 && lon < 35) T += 5 * clamp(1 - Math.max(0, lon - 5) / 30, 0.2, 1); // Gulf Stream
        if (lat > 45 && lat < 62 && lon > -140 && lon < -120) T += 3;
        if (lat > 35 && lat < 55 && lon > 125 && lon < 145) T -= 2; // E Asian winter monsoon
        Ts[c] = T; fa[c] = 0.7 + 1.35 * al / 90; fn[c] = lat > 0 ? clamp(lat / 55, 0, 1.3) : 0;
      }
    }
    const LATc = W.lat, LONc = W.lon, Tstat = W.Tstat, dTa = W.dTa, dTn = W.dTn, ice0 = W.ice0, Mbase = W.Mbase, land = W.land, elev = W.elev, area = W.area;
    const oT0 = W.T0, oT = W.T, oM = W.M, oMM = W.mMul, oMA = W.mAdd, oSkin = W.skinOpt, oIce = W.ice, oBiome = W.biome, oProd = W.prod, oKB = W.kBase, kMul = W.kMul;
    if (!W.riversMarked) markRivers();
    const sdT = st.dT, sdTnh = st.dTnh, green = st.green, monsoon = st.monsoon;
    const mmHi = (1 - 0.32 * st.Gt * 1) * st.arid, mmLo = (1 - 0.32 * st.Gt * 0.7) * st.arid; // moisture multiplier beyond / within 20° of the equator
    for (let c = 0; c < N; c++) {
      const lat = LATc[c], lon = LONc[c], al = lat < 0 ? -lat : lat;
      const T = Tstat[c];
      // glacial anomaly, polar amplified
      let dT = sdT * dTa[c];
      if (lat > 0) dT += sdTnh * dTn[c];
      let iF = iceF[c];
      const iceCool = iF > 0.2 ? 5 * (iF > 1.3 ? 1.3 : iF) : 0; // proximity to ice sheets (periglacial)
      if (iF > 0.2) dT -= iceCool;
      const M = Mbase[c];
      let mMul = al > 20 ? mmHi : mmLo;
      let mAdd = 0;
      // green Sahara & Arabia
      if (green > 0 && lat > 10 && lat < 34 && lon > -18 && lon < 62) {
        const f = smooth((lat - 10) / 4) * smooth((34 - lat) / 6);
        mAdd += green * 0.5 * f;
      }
      // general monsoon modulation of tropical northern hemisphere
      if (lat > 5 && lat < 30 && lon > -20 && lon < 125) mAdd += monsoon * 0.06;
      for (let k = 0; k < nEv; k++) {
        const e = boxEv[k];
        if (lat >= e.box.lat0 && lat <= e.box.lat1 && lon >= e.box.lon0 && lon <= e.box.lon1) {
          if (e.dT) dT += e.dT;
          if (e.arid) mMul *= e.arid;
          if (e.kMul) kMul[c] *= e.kMul;
        }
      }
      oT0[c] = T + dT;
      const isLand = land[c], el = elev[c];
      // mass-elevation effect: broad high plateaus (Tibet, Altiplano, Pamir) heat the air above them and are several °C
      // warmer than the free-air lapse rate gives (Lhasa, 3,650 m, averages ~8 °C). Isolated peaks get none.
      const mE = isLand && el > 1500 ? massElev(c) : 0;
      massE[c] = mE;
      const Mc = clamp(M * mMul + mAdd, 0, 1);
      // ice sheets cannot survive where it is too warm; cold high ground grows its own glaciers — if it gets the snow
      // (the arid Tibetan interior carried valley glaciers, not an ice sheet, even at the LGM)
      if (!ice0[c]) {
        const Tpre = T + dT + iceCool - 0.0065 * el + mE;
        if (iF > 0) { iceF[c] -= Math.max(0, Tpre - 3) / 5; iF = iceF[c]; }
        const gl = -7 - 6 * clamp((0.35 - Mc) / 0.25, 0, 1);
        if (isLand && el > 1400 && Tpre < gl && G > 0.15) { iceF[c] = Math.max(iF, 0.5 + (gl - Tpre) / 8); iF = iceF[c]; }
        if (iF < 0) { iceF[c] = 0; iF = 0; }
      }
      oMM[c] = mMul; oMA[c] = mAdd;
      oT[c] = oT0[c] - 0.0065 * el + mE;
      oM[c] = Mc;
      oSkin[c] = uvSkin(lat, isLand ? el : 0, oM[c]);
      const ic = iF > 0.5 ? 1 : 0;
      oIce[c] = ic;
      if (isLand) {
        const bi = classify(oT[c], oM[c], el, ic);
        oBiome[c] = bi; oProd[c] = BIOMES[bi].p;
        if (W.river[c] && !ic && oProd[c] < RIVER_P) oProd[c] = RIVER_P; // a river through dry land
      } else { oBiome[c] = B.OCEAN; oProd[c] = 0; }
      oKB[c] = area[c] * oProd[c] * kMul[c];
    }
    // smoothed ice field for drawing (two 3×3 passes)
    let src = iceF;
    for (let pass = 0; pass < 2; pass++) {
      const dst = new Float32Array(N);
      for (let cy = 0; cy < GH; cy++) {
        const r1 = cy * GW, r0 = cy > 0 ? r1 - GW : -1, r2 = cy < GH - 1 ? r1 + GW : -1, n = 4 + (r0 >= 0 ? 3 : 0) + (r2 >= 0 ? 3 : 0);
        for (let cx = 0; cx < GW; cx++) {
          const xm = cx > 0 ? cx - 1 : GW - 1, xp = cx < GW - 1 ? cx + 1 : 0;
          let s2 = 0;
          if (r0 >= 0) s2 += src[r0 + xm] + src[r0 + cx] + src[r0 + xp];
          s2 += src[r1 + xm]; s2 += src[r1 + cx] * 2; s2 += src[r1 + xp];
          if (r2 >= 0) { s2 += src[r2 + xm]; s2 += src[r2 + cx]; s2 += src[r2 + xp]; }
          dst[r1 + cx] = s2 / n;
        }
      }
      src = dst;
    }
    for (let c = 0; c < N; c++) if (W.ice0[c]) src[c] = Math.max(src[c], 1);
    W.iceDraw = src;
    W.climVersion++;
  }

  // ---- globe texture painting ----
  let paintImg = null;
  function bil(arr, fx, fy) {
    // fx, fy in cell units (centres at .5)
    let x0 = Math.floor(fx - 0.5), y0 = Math.floor(fy - 0.5);
    const tx = fx - 0.5 - x0, ty = fy - 0.5 - y0;
    let y1 = y0 + 1; if (y0 < 0) y0 = 0; if (y1 >= GH) y1 = GH - 1;
    const x1 = (x0 + 1) % GW; x0 = (x0 + GW) % GW;
    const a = arr[y0 * GW + x0], b = arr[y0 * GW + x1], c = arr[y1 * GW + x0], d = arr[y1 * GW + x1];
    return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
  }
  // paintRow works a pixel row at a time: each cell field is first blended between the two cell rows the pixel row lies
  // between (PR_*), then interpolated along the row with per-column lookups (PX0/PX1/PTX) — the same bilinear value as bil()
  const PX0 = new Int32Array(TW), PX1 = new Int32Array(TW), PTX = new Float64Array(TW), PLON = new Float64Array(TW);
  for (let x = 0; x < TW; x++) { const fx = (x + 0.5) / SUB, x0 = Math.floor(fx - 0.5); PTX[x] = fx - 0.5 - x0; PX1[x] = (x0 + 1) % GW; PX0[x] = (x0 + GW) % GW; PLON[x] = -180 + (x + 0.5) * 360 / TW; }
  const PR_T0 = new Float64Array(GW), PR_ME = new Float64Array(GW), PR_MM = new Float64Array(GW), PR_MA = new Float64Array(GW), PR_ICE = new Float64Array(GW);
  function paintRow(img, y, initBiome) {
    const st = W.climate, sl = W.curSL;
    const fy = (y + 0.5) / SUB;
    const lat = 90 - (y + 0.5) * 180 / TH;
    const photo = W.pxPhoto, pxH = W.pxH, pxNoise = W.pxNoise, pxM = W.pxM, pxIce0 = W.pxIce0, pxShade = W.pxShade, pxBiome0 = W.pxBiome0;
    {
      let y0 = Math.floor(fy - 0.5); const ty = fy - 0.5 - y0, uy = 1 - ty; let y1 = y0 + 1; if (y0 < 0) y0 = 0; if (y1 >= GH) y1 = GH - 1;
      const a = y0 * GW, c = y1 * GW, fT = W.T0, fE = W.massE, fM = W.mMul, fA = W.mAdd, fI = W.iceDraw || W.iceF;
      for (let cx = 0; cx < GW; cx++) {
        PR_T0[cx] = fT[a + cx] * uy + fT[c + cx] * ty; PR_MM[cx] = fM[a + cx] * uy + fM[c + cx] * ty;
        PR_MA[cx] = fA[a + cx] * uy + fA[c + cx] * ty; PR_ICE[cx] = fI[a + cx] * uy + fI[c + cx] * ty;
        PR_ME[cx] = fE ? fE[a + cx] * uy + fE[c + cx] * ty : 0;
      }
    }
    const polarRow = Math.abs(lat) > 40, iceAge = st.G > -1, lakeC = BIOMES[B.LAKE].c;
    // pluvial lakes (Mega-Chad, Bonneville): the latitude term of each ellipse, or 2 (never inside) when the lake is not there
    const chadY = !initBiome && st.green > 0.55 ? ((lat - 13.5) / 3.5) ** 2 : 2, bonY = !initBiome && st.G > 0.55 ? ((lat - 40.8) / 1.6) ** 2 : 2;
    for (let x = 0, i = y * TW; x < TW; x++, i++) {
      const h = pxH[i];
      const x0 = PX0[x], x1 = PX1[x], tx = PTX[x], ux = 1 - tx;
      let r, g, b;
      if (h === LAKE_H) {
        if (initBiome) { pxBiome0[i] = B.LAKE; continue; }
        const T0 = PR_T0[x0] * ux + PR_T0[x1] * tx;
        if (T0 < -4) { r = 220; g = 230; b = 240; } else { r = lakeC[0]; g = lakeC[1]; b = lakeC[2]; }
      } else if (h <= sl) {
        if (initBiome) { pxBiome0[i] = B.OCEAN; continue; }
        const depth = sl - h;
        const T0 = PR_T0[x0] * ux + PR_T0[x1] * tx;
        const iceF = PR_ICE[x0] * ux + PR_ICE[x1] * tx + pxNoise[i] * 0.16;
        // continental shelves (shallower than ~125 m: dry land at a glacial low stand) read clearly as lighter turquoise,
        // with a faint line along the shelf edge; open ocean darkens with depth
        const sh = clamp(1 - depth / 125, 0, 1), dp = clamp((depth - 125) / 2500, 0, 1), sh2 = Math.pow(sh, 0.7);
        r = 14 + 62 * sh2 - 6 * dp; g = 40 + 108 * sh2 - 14 * dp; b = 76 + 92 * sh2 - 24 * dp;
        if (depth > 112 && depth < 128) { r += 14; g += 20; b += 22; }
        if (iceF > 0.55 && polarRow) { r = 225; g = 234; b = 244; }
        else if (T0 < -7) { const k = clamp((-7 - T0) / 8, 0, 0.85); r += (215 - r) * k; g += (228 - g) * k; b += (240 - b) * k; }
      } else {
        const T0 = PR_T0[x0] * ux + PR_T0[x1] * tx;
        const T = T0 - 0.0065 * Math.max(0, h - sl) + (PR_ME[x0] * ux + PR_ME[x1] * tx);
        const M = clamp(pxM[i] * (PR_MM[x0] * ux + PR_MM[x1] * tx) + (PR_MA[x0] * ux + PR_MA[x1] * tx), 0, 1);
        const iceF = PR_ICE[x0] * ux + PR_ICE[x1] * tx;
        const ih = clamp((h - 600) / 6000, -0.1, 0.25) + pxNoise[i] * 0.16; // highlands glaciate first; noisy, lobed margins
        let bi = classify(T, M, h, iceF > 0.42 - ih || (pxIce0[i] && iceAge));
        // pluvial lakes
        if (chadY < 1 && h < 330 && chadY + ((PLON[x] - 16.5) / 5.5) ** 2 < 1) bi = B.LAKE;
        else if (bonY < 1 && h < 1650 && h > 1250 && bonY + ((PLON[x] + 113.2) / 1.6) ** 2 < 1) bi = B.LAKE;
        if (initBiome) { pxBiome0[i] = bi; continue; }
        const pc = BIOMES[bi].c;
        const sh = pxShade[i];
        if (bi === pxBiome0[i] && bi !== B.LAKE) {
          const j = i * 4;
          r = (photo[j] * 0.7 + pc[0] * 0.3) * sh; g = (photo[j + 1] * 0.7 + pc[1] * 0.3) * sh; b = (photo[j + 2] * 0.7 + pc[2] * 0.3) * sh;
        } else {
          const j = i * 4;
          const lum = (photo[j] + photo[j + 1] + photo[j + 2]) / 380 + 0.35;
          const k = h < 0 ? 1 : clamp(lum, 0.75, 1.2);
          r = pc[0] * sh * k; g = pc[1] * sh * k; b = pc[2] * sh * k;
          if (h < 0 && bi !== B.ICE) { r = r * 0.85 + 30; g = g * 0.85 + 26; b = b * 0.85 + 14; } // exposed shelf, sandy
        }
      }
      const j = i * 4;
      img[j] = r; img[j + 1] = g; img[j + 2] = b; img[j + 3] = 255;
    }
  }

  Object.assign(W, { load, updateLand, updateClimate, paintRow, classify, latT, gcDist, bil });
  return W;
})();
