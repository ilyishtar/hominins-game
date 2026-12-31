// =====================================================================
// Phase 2 UI: the States map layers (borders, legibility, pressure),
// atlas labels, the 🏛 Realm tab (pick a state your people founded,
// follow it, shape its conditions) and the Polities drawer (a polity
// tree / timeline analogous to the phylogeny).
// =====================================================================
'use strict';

(() => {
  const ST = States, S = Sim, W = World, E = ST.E, F = ST.fields, GW = W.GW, GH = W.GH, N = W.N;
  const $ = id => document.getElementById(id);
  const T = window.T || ((str, v) => v ? str.replace(/\{(\w+)\}/g, (m, k) => v[k] != null ? v[k] : m) : str);
  const ZH = () => typeof I18n !== 'undefined' && I18n.lang === 'zh';
  const zhN = n => ST.zhN ? ST.zhN(n) : n, zhR = n => ST.zhRuler ? ST.zhRuler(n) : n;
  // translate every string in a (nested) label table in place
  const trT = o => { if (!ZH()) return o; for (const k in o) { const v = o[k]; if (typeof v === 'string') o[k] = T(v); else if (v && typeof v === 'object') trT(v); } return o; };
  // translate static text nodes and tooltip/title attributes whose whole text is a dictionary key (labels in templates)
  function trDom(root) {
    if (!ZH() || !root) return;
    const D = (window.I18N_DICT || {}).zh || {}, has = k => Object.prototype.hasOwnProperty.call(D, k);
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n;
    while ((n = w.nextNode())) { const t = n.nodeValue, k = t.trim(); if (k && has(k)) n.nodeValue = t.replace(k, D[k]); }
    root.querySelectorAll('[data-tip],[title],[aria-label]').forEach(el => { for (const a of ['data-tip', 'title', 'aria-label']) { const v = el.getAttribute(a); if (v && has(v)) el.setAttribute(a, D[v]); } });
  }
  ST.trDom = trDom;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  /* Items joined on one line, as window.SEQ / window.DETAILS (js/i18n.js): English "a, b, c" and "head (a, b)", Chinese
     the middle dot. These also take parts that carry markup: whether an item has a comma of its own (so the English join
     uses semicolons) is judged on its visible text, not on tooltips in its tags. BR gives the bracketed details alone,
     for a head rendered separately ("<b>Rome</b> <span>(empire, 1.2M)</span>"). */
  const keepPart = p => p !== null && p !== undefined && p !== false && p !== '';
  const SEQ = (...a) => {
    const p = a.flat(Infinity).filter(keepPart);
    if (ZH()) return p.join(' · ');
    return p.join(p.some(x => String(x).replace(/<[^>]*>/g, '').replace(/\([^()]*\)/g, '').includes(', ')) ? '; ' : ', '); // brackets do not count
  };
  const DETAILS = (head, ...a) => {
    const s = SEQ(...a);
    if (!s) return head;
    if (!keepPart(head)) return s;
    return ZH() ? head + ' · ' + s : head + ' (' + s + ')';
  };
  const BR = (...a) => { const s = SEQ(...a); return s && !ZH() ? '(' + s + ')' : s; };
  const LEAD = (label, text) => text ? label + (ZH() ? ' · ' : ': ') + text : label; // "To implement: a, b"
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
  const pct = v => Math.round(v * 100) + '%';
  const fmtPop = p => ZH() && I18n.num ? I18n.num(p) : p >= 1e9 ? (p / 1e9).toFixed(2) + 'B' : p >= 1e6 ? (p / 1e6).toFixed(1) + 'M' : p >= 1e3 ? (p / 1e3).toFixed(1) + 'k' : Math.round(p) + '';
  const when = t => (UI.fmtShort ? UI.fmtShort(t) : Math.round(t) + ' ya');
  const LAYERS = { states: 'States & empires', legib: 'Legibility (Seeing like a state)', spress: 'State pressure & flight' };
  const KIND = { city: 'City-state', kingdom: 'Territorial state', empire: 'Empire', nomad: 'Nomad confederation' };
  const governmentHelp = {
    monarchy: 'Inherited rank, primogeniture and ancestor veneration favour monarchy.',
    republic: 'Levelling customs, law codes and diplomacy favour a republic. The state elects a leader each decade.',
    oligarchy: 'Trade ties, coinage and powerful elites favour government by a few ruling families.',
    despotate: 'A standing army, military spending and a warrior cult strengthen personal rule.',
    theocracy: 'Temple spending, a state cult and salvation religion favour priestly rule. Shared faith strengthens its legitimacy.',
    confederacy: 'Nomadic traditions, autonomous subjects and provincial governors favour a confederacy.',
  };
  // the realm's form for display: the govern module's form (it owns them, modern regimes included), else the core's base names
  const govOf = P => { const f = ST.govern && ST.govern.formOf ? ST.govern.formOf(P) : null; if (f) return { n: f.n, tip: T(f.desc) + ' ' + T(f.fx) }; const n = P && ST.GOV[P.government]; return n ? { n, tip: T(governmentHelp[P.government]) } : null; };
  const govName = P => { const g = govOf(P); return g ? T(g.n) : ''; };
  const SHADOW = {
    mirror: ['Mirror empire', 'A nomad confederation that exists because of a rich agrarian neighbour, living on its tribute and loot (Barfield 2001).'],
    vulture: ['Vulture empire', 'A frontier power that grows by seizing the provinces of a collapsing empire.'],
    nostalgia: ['Empire of nostalgia', 'A successor state that claims the name and mantle of a fallen empire.'],
    maritime: ['Maritime trading power', 'A coastal state that extracts more through commerce and sea lanes than through land.'],
  };
  trT(SHADOW);
  trT(KIND);
  trT(LAYERS);
  const ui = ST.ui = { sub: 'ovr', viewId: null, hl: null, borders: true, sig: '', lastBuild: 0, labels: new Map(), labT: 0, started: false };
  try { ui.borders = localStorage.getItem('he.stBorders') !== '0'; } catch (e) {}

  // ================= map painting (called from render.js) =================
  // map layers of extension modules (mod.ui.layers: [{ id, label, mode, paint(data), pixels(out, OW, OS), legend() }], see docs/states-ext-api.md)
  const XL = {};
  function syncLayers() { for (const L of ST.ext.ui('layers')) { XL[L.id] = L; LAYERS[L.id] = T(L.label); } }
  syncLayers();
  ST.isLayer = l => !!LAYERS[l];
  ST.mode = l => XL[l] ? XL[l].mode || 'smooth' : l === 'states' ? 'soft' : 'smooth'; // states: interiors shade smoothly and pressure washes fade out; paintPixels redraws the cells along borders
  ST.zero = new Uint8Array(N);
  const ramp = (stops, t) => { t = clamp(t, 0, 1) * (stops.length - 1); const i = Math.min(stops.length - 2, Math.floor(t)), f = t - i, a = stops[i], b = stops[i + 1]; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]; };
  const R_LEG = [[40, 20, 70], [120, 50, 140], [230, 120, 70], [255, 230, 110]];
  const R_PR = [[90, 30, 30], [220, 90, 40], [255, 210, 80]];
  const R_BU = [[60, 120, 90], [230, 200, 80], [230, 60, 50]];
  const fillA = l => 100 + 125 * clamp(l / 0.6, 0, 1);
  const lighten = (c, f) => [c[0] + (255 - c[0]) * f, c[1] + (255 - c[1]) * f, c[2] + (255 - c[2]) * f];
  ST.paintCells = (data, layer) => {
    data.fill(0); cellCol = data;
    if (XL[layer]) { try { XL[layer].paint && XL[layer].paint(data); } catch (e) { console.error(e); } return; }
    const own = F.own, li = W.landIdx;
    for (let q = 0; q < li.length; q++) {
      const c = li[q], o = own[c], j = c * 4;
      if (layer === 'states') {
        if (o) { const P = ST.by(o); if (!P) continue; const col = P.color; data[j] = col[0]; data[j + 1] = col[1]; data[j + 2] = col[2]; data[j + 3] = P.kind === 'nomad' ? 105 : fillA(F.leg[c]); }
        else if (F.press[c] > 0.05) { const P = ST.by(F.pressBy[c]); if (!P) continue; const col = P.color; data[j] = col[0]; data[j + 1] = col[1]; data[j + 2] = col[2]; data[j + 3] = 12 + 70 * F.press[c]; }
      } else if (layer === 'legib') {
        if (o) { const col = ramp(R_LEG, F.leg[c] / 0.8); data[j] = col[0]; data[j + 1] = col[1]; data[j + 2] = col[2]; data[j + 3] = 215; }
        else if (F.pop[c] > 0) { const v = F.terr[c]; data[j] = 70 + 60 * v; data[j + 1] = 80 + 60 * v; data[j + 2] = 100 + 50 * v; data[j + 3] = 55; }
      } else if (layer === 'spress') {
        if (o) { const col = ramp(R_BU, F.burden[c] / 0.3); data[j] = col[0]; data[j + 1] = col[1]; data[j + 2] = col[2]; data[j + 3] = 140 + 90 * clamp(F.burden[c] / 0.3, 0, 1); }
        else if (F.press[c] > 0.03) { const col = ramp(R_PR, F.press[c]); data[j] = col[0]; data[j + 1] = col[1]; data[j + 2] = col[2]; data[j + 3] = 30 + 150 * F.press[c]; }
      }
    }
  };
  // Ownership is a 1° raster; the overlay has OS pixels per cell. Each pixel near a border takes the owner with the most
  // weight in a smoothed ownership field: a quadratic B-spline over the 3×3 cells around it (sea cells do not vote), with a
  // small bonus for the owner of the pixel's own cell so one- and two-cell realms keep their shape. A staircase of cells
  // becomes a smooth edge and corners round off, where borders used to trace every cell edge. pixD is the pixel's distance
  // (in pixels) to the contour with the runner-up owner pixS, from the field and its gradient; fills and lines are
  // antialiased with it, since zoomed in each overlay pixel covers several screen pixels.
  let pixOwn = null, pixS = null, pixD = null, cellGen = null, gen = 0, OSc = 0, cellCol = null, W9 = null, X9 = null, Y9 = null;
  const OWN_BONUS = 0.08;
  function setupPix(OW, OS) {
    if (pixOwn && OSc === OS) return;
    const n = OW * GH * OS;
    OSc = OS; pixOwn = new Int32Array(n); pixS = new Int32Array(n); pixD = new Float32Array(n); cellGen = new Int32Array(N);
    // per pixel of a cell: B-spline weights of the 3×3 cells around it (k = row × 3 + column) and their derivatives along x and y
    const bw = new Float64Array(OS * 3), bd = new Float64Array(OS * 3);
    for (let i = 0; i < OS; i++) for (let k = -1; k <= 1; k++) {
      const t = k - ((i + 0.5) / OS - 0.5), at = Math.abs(t);
      bw[i * 3 + k + 1] = at <= 0.5 ? 0.75 - t * t : at < 1.5 ? 0.5 * (1.5 - at) * (1.5 - at) : 0;
      bd[i * 3 + k + 1] = at <= 0.5 ? 2 * t : at < 1.5 ? Math.sign(t) * (1.5 - at) : 0; // d/du, u = the pixel's position in cells
    }
    W9 = new Float64Array(OS * OS * 9); X9 = new Float64Array(OS * OS * 9); Y9 = new Float64Array(OS * OS * 9);
    for (let py = 0; py < OS; py++) for (let px = 0; px < OS; px++) for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
      const k = (py * OS + px) * 9 + j * 3 + i;
      W9[k] = bw[px * 3 + i] * bw[py * 3 + j]; X9[k] = bd[px * 3 + i] * bw[py * 3 + j]; Y9[k] = bw[px * 3 + i] * bd[py * 3 + j];
    }
  }
  // one cell's pixels: the 3×3 cells around it and their distinct land owners are gathered once; each pixel then sums, per
  // owner, its weight and (on the States map) its colour, takes the strongest owner and the runner-up, and its distance to them
  const kI = new Int32Array(9), kR = new Float64Array(9), kG = new Float64Array(9), kB = new Float64Array(9), kA = new Float64Array(9);
  const vId = new Int32Array(9), vW = new Float64Array(9), vA = new Float64Array(9), vR = new Float64Array(9), vG = new Float64Array(9), vB = new Float64Array(9);
  const qR = new Float64Array(9), qG = new Float64Array(9), qB = new Float64Array(9), qU = new Uint8Array(9); // an owner's colour when all its cells here share it (a realm; pressure washes can differ)
  function paintCell(c, OW, OS, own, land, out, fill) {
    const cy = (c / GW) | 0, cx = c - cy * GW, oc = land[c] ? own[c] : -3;
    let n = 0;
    for (let j = 0; j < 3; j++) {
      const yy = cy + j - 1;
      for (let i = 0; i < 3; i++) {
        const k = j * 3 + i; kI[k] = -1;
        if (yy < 0 || yy >= GH) continue;
        const cc = yy * GW + (cx + i - 1 + GW) % GW; if (!land[cc]) continue;
        const o = own[cc]; let q = 0; while (q < n && vId[q] !== o) q++;
        if (fill) { const j4 = cc * 4; kR[k] = cellCol[j4]; kG[k] = cellCol[j4 + 1]; kB[k] = cellCol[j4 + 2]; kA[k] = cellCol[j4 + 3]; }
        if (q === n) { vId[n++] = o; qR[q] = kR[k]; qG[q] = kG[k]; qB[q] = kB[k]; qU[q] = 1; }
        else if (kA[k] > 0 && (qR[q] !== kR[k] || qG[q] !== kG[k] || qB[q] !== kB[k])) qU[q] = 0;
        kI[k] = q;
      }
    }
    for (let py = 0; py < OS; py++) for (let px = 0; px < OS; px++) {
      const p = (cy * OS + py) * OW + cx * OS + px, o4 = p * 4, base = (py * OS + px) * 9;
      if (!n) { pixOwn[p] = -2; pixS[p] = -9; pixD[p] = 9; if (fill) out[o4 + 3] = 0; continue; }
      for (let q = 0; q < n; q++) { vW[q] = 0; vA[q] = 0; vR[q] = 0; vG[q] = 0; vB[q] = 0; }
      for (let k = 0; k < 9; k++) {
        const q = kI[k]; if (q < 0) continue;
        const w = W9[base + k]; vW[q] += w;
        if (fill) { const wa = w * kA[k]; vA[q] += wa; if (!qU[q]) { vR[q] += wa * kR[k]; vG[q] += wa * kG[k]; vB[q] += wa * kB[k]; } }
      }
      let bi = -1, si = -1, bv = -1, sv = -1;
      for (let q = 0; q < n; q++) { const v = vW[q] + (vId[q] === oc ? OWN_BONUS : 0); if (v > bv) { si = bi; sv = bv; bi = q; bv = v; } else if (v > sv) { si = q; sv = v; } }
      pixOwn[p] = vId[bi];
      let d = 9;
      if (si >= 0) {
        pixS[p] = vId[si];
        let gx = 0, gy = 0;
        for (let k = 0; k < 9; k++) { const q = kI[k]; if (q === bi) { gx += X9[base + k]; gy += Y9[base + k]; } else if (q === si) { gx -= X9[base + k]; gy -= Y9[base + k]; } }
        const gr = Math.sqrt(gx * gx + gy * gy) / OS;
        if (gr > 1e-3) d = Math.min(9, (bv - sv) / gr);
      } else pixS[p] = -9;
      pixD[p] = d;
      if (!fill) continue;
      let a = vA[bi], r = qR[bi], g = qG[bi], b = qB[bi];
      if (!qU[bi] && a > 0) { r = vR[bi] / a; g = vG[bi] / a; b = vB[bi] / a; } a /= vW[bi];
      if (si >= 0 && d < 0.5 && vA[si] > 0) { // the edge pixel: mix in the neighbour by coverage
        const as = vA[si], cv = 0.5 + d, a1 = a * cv, a2 = as / vW[si] * (1 - cv), at = a1 + a2;
        const r2 = qU[si] ? qR[si] : vR[si] / as, g2 = qU[si] ? qG[si] : vG[si] / as, b2 = qU[si] ? qB[si] : vB[si] / as;
        r = (r * a1 + r2 * a2) / at; g = (g * a1 + g2 * a2) / at; b = (b * a1 + b2 * a2) / at; a = at;
      } else if (si >= 0 && d < 0.5) a *= 0.5 + d;
      out[o4] = r; out[o4 + 1] = g; out[o4 + 2] = b; out[o4 + 3] = a;
    }
  }
  function blend(out, o4, r, g, b, a) { const t = a / 255, u = 1 - t; out[o4] = r * t + out[o4] * u; out[o4 + 1] = g * t + out[o4 + 1] * u; out[o4 + 2] = b * t + out[o4 + 2] * u; out[o4 + 3] = Math.max(out[o4 + 3], a); }
  ST.paintPixels = (out, OW, OS, layer) => {
    if (!ui.started) { if (XL[layer] && XL[layer].core && XL[layer].pixels) try { XL[layer].pixels(out, OW, OS); } catch (e) { console.error(e); } return; } // core layers (impacts) draw before any state exists
    const full = !!LAYERS[layer], fillSt = layer === 'states' && cellCol;
    const contours = window.Render?.contours;
    const sharp = contours?.active();
    if (!full && !ui.borders && !sharp) return;
    setupPix(OW, OS);
    const own = F.own, li = W.landIdx, nb = W.nb, land = W.land;
    gen++;
    const act = [], rim = []; // land cells with another owner in their 3×3, and sea cells beside a realm (its coastal strips)
    for (let q = 0; q < li.length; q++) {
      const c = li[q], o = own[c];
      let near = !!o;
      if (!near) for (let m = 0; m < 8; m++) { const j = nb[c * 8 + m]; if (j < 0) break; if (own[j]) { near = true; break; } }
      if (!near) continue;
      cellGen[c] = gen;
      const cy = (c / GW) | 0, cx = c - cy * GW, y0 = cy * OS, x0 = cx * OS;
      let edge = false;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = cy + dy; if (yy < 0 || yy >= GH) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const j = yy * GW + (cx + dx + GW) % GW;
          if (!land[j]) { if (o && cellGen[j] !== gen) { cellGen[j] = gen; rim.push(j); } }
          else if (own[j] !== o) edge = true;
        }
      }
      if (edge) { act.push(c); continue; }
      const id = sharp ? contours.ids.get(o) || 0 : 0;
      const interior = 0xffff0000 | (id << 8) | id;
      for (let py = 0; py < OS; py++) {
        const row = (y0 + py) * OW + x0;
        pixOwn.fill(o,row,row+OS); pixS.fill(-9,row,row+OS);
        if (sharp) contours.words.fill(interior,row,row+OS);
      }
    }
    for (const c of rim) act.push(c);
    // vote every pixel of the border and coastal cells; on the States map, repaint them with antialiased fills
    for (const c of act) paintCell(c, OW, OS, own, land, out, !!fillSt);
    const ph = (performance.now() / 180) | 0, pid = E.playerId, hl = ui.hl || ui.viewId;
    // nomad confederations are hatched
    if (layer === 'states') for (const P of ST.alive()) {
      if (P.kind !== 'nomad') continue; const lc = lighten(P.color, 0.35);
      for (const c of P.cl) { const cy = (c / GW) | 0, cx = c - cy * GW; for (let py = 0; py < OS; py++) for (let px = 0; px < OS; px++) { const x = cx * OS + px, y = cy * OS + py; if (((x - y) & 7) < 2 && pixOwn[y * OW + x] === P.id) blend(out, (y * OW + x) * 4, lc[0], lc[1], lc[2], 170); } }
    }
    if (sharp) {
      for (const c of act) {
        const x=(c%GW)*OS, y=Math.floor(c/GW)*OS;
        for (let py=0;py<OS;py++) for (let p=(y+py)*OW+x,end=p+OS;p<end;p++) {
          const a=contours.ids.get(pixOwn[p]) || 0;
          const b=pixS[p]===-9 ? a : contours.ids.get(pixS[p]) || 0;
          const distance=Math.min(255,Math.round(pixD[p]*32));
          contours.words[p]=0xff000000 | (distance<<16) | (b<<8) | a;
        }
      }
      if (fillSt) {
        const ink=contours.ink;
        ink.image.data.fill(0);
        routes(ink.image.data,OW,OS);
        ink.needsUpdate=true;
      }
      contours.finish();
      return;
    }
    // borders: a line centred on the contour, feathered by distance, over a soft dark casing on the state maps.
    // Its look depends only on the two owners, so it is worked out once per pair: [r, g, b, alpha, half-width, dash]
    const sty = new Map();
    const styleOf = (o, o2) => {
      const P = ST.by(o > 0 ? o : o2), Q = o > 0 && o2 > 0 ? ST.by(o2) : null; if (!P) return null;
      let l, a = full ? 255 : 170, hw = full ? 0.9 : 0.6, dash = 0; // dash: 1 = war front, 2 = nomad frontier
      if (o === hl || o2 === hl) { l = [255, 236, 90]; hw += 0.2; }
      else if (Q && ST.atWar(P.id, Q.id)) { l = [255, 60, 50]; dash = 1; }
      else if (o === pid || o2 === pid) { l = [255, 205, 70]; hw += 0.15; }
      else if (!Q) { l = lighten(P.color, 0.4); a = full ? 240 : 140; if (P.kind === 'nomad') dash = 2; }
      else l = lighten(o > 0 ? P.color : Q.color, 0.6);
      return [l[0], l[1], l[2], a, hw, dash];
    };
    for (const c of act) {
      const cy = (c / GW) | 0, cx = c - cy * GW;
      for (let py = 0; py < OS; py++) for (let px = 0; px < OS; px++) {
        const x = cx * OS + px, y = cy * OS + py, p = y * OW + x, o = pixOwn[p], o2 = pixS[p];
        if (o2 === -9 || o === -2 || (o <= 0 && o2 <= 0)) continue;
        const d = pixD[p]; if (d > 3) continue;
        const key = o * 1048576 + o2; let st = sty.get(key);
        if (st === undefined) { st = styleOf(o, o2); sty.set(key, st); }
        if (!st || (st[5] === 1 && (x + y + ph) % 7 >= 4)) continue;
        const hw = st[4];
        if (full) { const k = hw + 1.3 - d; if (k > 0) blend(out, p * 4, 10, 12, 18, 125 * (k < 1 ? k : 1)); } // dark casing so lines stay crisp on any terrain
        const cv = hw + 0.5 - d; if (cv <= 0 || (st[5] === 2 && ((x + y) & 3) > 1)) continue;
        blend(out, p * 4, st[0], st[1], st[2], st[3] * (cv < 1 ? cv : 1));
      }
    }
    if (layer === 'states') routes(out, OW, OS);
    if (XL[layer] && XL[layer].pixels) try { XL[layer].pixels(out, OW, OS); } catch (e) { console.error(e); }
  };
  // trade routes, imports and wars as lines on the texture: anti-aliased strokes along the great circle between two capitals.
  // Nothing here moves: the overlay repaints at uneven intervals, so a marching dash read as flicker.
  // A route on the separate transparent ink layer needs straight-alpha RGB.
  function blendInk(out,j,r,g,b,alpha) {
    const src=alpha/255, dst=(1-src)*out[j+3]/255, total=src+dst;
    if (!total) return;
    out[j]=(src*r+dst*out[j])/total;
    out[j+1]=(src*g+dst*out[j+1])/total;
    out[j+2]=(src*b+dst*out[j+2])/total;
    out[j+3]=255*total;
  }
  function seg(out, OW, OH, x1, y1, x2, y2, col, a, wide, dash, run) {
    const paint=out===window.Render?.contours?.ink.image.data ? blendInk : blend;
    const dx = x2 - x1, dy = y2 - y1, steep = Math.abs(dy) > Math.abs(dx), n = Math.max(1, Math.ceil(steep ? Math.abs(dy) : Math.abs(dx))), len = Math.hypot(dx, dy) / n;
    for (let i = 0; i < n; i++) {
      const r = run + i * len;
      if (dash && (r % dash[0]) >= dash[1]) continue;
      const f = i / n, x = x1 + dx * f, y = y1 + dy * f;
      const u = steep ? x : y, u0 = Math.floor(u), fr = u - u0, v = Math.round(steep ? y : x);
      for (let k = 0; k <= (wide ? 2 : 1); k++) {
        const w = k === 0 ? 1 - fr : k === (wide ? 2 : 1) ? fr : 1; if (w < 0.04) continue;
        let px = steep ? u0 + k : v, py = steep ? v : u0 + k;
        if (py < 0 || py >= OH) continue; px = ((px % OW) + OW) % OW;
        paint(out, (py * OW + px) * 4, col[0], col[1], col[2], a * w);
      }
    }
    return run + n * len;
  }
  function line(out, OW, OS, c1, c2, col, a, dash, wide) {
    const OH = GH * OS, D = Math.PI / 180;
    const la1 = W.lat[c1] * D, lo1 = W.lon[c1] * D, la2 = W.lat[c2] * D, lo2 = W.lon[c2] * D;
    const a1 = [Math.cos(la1) * Math.cos(lo1), Math.cos(la1) * Math.sin(lo1), Math.sin(la1)], a2 = [Math.cos(la2) * Math.cos(lo2), Math.cos(la2) * Math.sin(lo2), Math.sin(la2)];
    const om = Math.acos(clamp(a1[0] * a2[0] + a1[1] * a2[1] + a1[2] * a2[2], -1, 1)); if (om < 1e-4) return;
    const n = Math.max(2, Math.ceil(om / D / 2)), so = Math.sin(om); // a bend every ~2°
    let px = 0, py = 0, run = 0;
    for (let i = 0; i <= n; i++) {
      const f = i / n, k1 = Math.sin((1 - f) * om) / so, k2 = Math.sin(f * om) / so;
      const vx = k1 * a1[0] + k2 * a2[0], vy = k1 * a1[1] + k2 * a2[1], vz = k1 * a1[2] + k2 * a2[2];
      let x = (Math.atan2(vy, vx) / D + 180) / 360 * OW; const y = (90 - Math.atan2(vz, Math.hypot(vx, vy)) / D) / 180 * OH;
      if (i) { if (x - px > OW / 2) x -= OW; else if (px - x > OW / 2) x += OW; run = seg(out, OW, OH, px, py, x, y, col, a, wide, dash, run); }
      px = x; py = y;
    }
  }
  // all strong land routes; sea routes, imports and war lines only for your state and the one you are looking at
  function routes(out, OW, OS) {
    const focus = new Set([E.playerId, ui.viewId, ui.hl].filter(Boolean));
    for (const P of ST.alive()) {
      const fP = focus.has(P.id);
      for (const t of P.trade) {
        if (t.id < P.id && !focus.has(t.id)) continue; const Q = ST.by(t.id); if (!Q || Q.died !== null) continue;
        const f = fP || focus.has(Q.id);
        if (!f && (t.sea || t.v < 0.15)) continue;
        line(out, OW, OS, P.cap, Q.cap, t.sea ? [150, 208, 236] : [255, 214, 110], (f ? 120 : 60) + 80 * clamp(t.v * 2, 0, 1), t.sea ? [5, 2.5] : [9, 6], f);
      }
      if (fP) for (const im of P.imports || []) line(out, OW, OS, im.c, P.cap, [215, 150, 80], 150, [3, 2], false);
    }
    for (const w of E.wars) { if (!focus.has(w.a) && !focus.has(w.b)) continue; const A = ST.by(w.a), B = ST.by(w.b); if (A && B) line(out, OW, OS, A.cap, B.cap, [255, 70, 60], 170, [4, 3], true); }
  }

  // ================= flags =================
  // charges drawn in a 30×20 field, centred on (15, 10)
  const starPts = (n, r1, r2) => Array.from({ length: n * 2 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / n, r = i % 2 ? r2 : r1; return (15 + r * Math.cos(a)).toFixed(2) + ',' + (10 + r * Math.sin(a)).toFixed(2); }).join(' ');
  const CH = {
    sun: c => `<circle cx="15" cy="10" r="2.8" fill="${c}"/>` + Array.from({ length: 8 }, (_, i) => { const a = i * Math.PI / 4; return `<line x1="${15 + 3.8 * Math.cos(a)}" y1="${10 + 3.8 * Math.sin(a)}" x2="${15 + 6 * Math.cos(a)}" y2="${10 + 6 * Math.sin(a)}" stroke="${c}" stroke-width="1.1" stroke-linecap="round"/>`; }).join(''),
    star: c => `<polygon points="${starPts(5, 5.5, 2.3)}" fill="${c}"/>`,
    star8: c => `<polygon points="${starPts(8, 5.5, 2.6)}" fill="${c}"/>`,
    crescent: c => `<path d="M17.5,4.6 A5.6,5.6 0 1 0 17.5,15.4 A4.4,4.4 0 1 1 17.5,4.6Z" fill="${c}"/>`,
    disc: c => `<circle cx="15" cy="10" r="4.4" fill="${c}"/>`,
    ring: c => `<circle cx="15" cy="10" r="4" fill="none" stroke="${c}" stroke-width="1.6"/>`,
    cross: c => `<path d="M13.6,4.4h2.8v4.2h4.2v2.8h-4.2v4.2h-2.8v-4.2h-4.2v-2.8h4.2z" fill="${c}"/>`,
    tower: c => `<path d="M11.2,15.4V7h1.6v1.6h1.4V7h1.6v1.6h1.4V7h1.6v8.4z" fill="${c}"/>`,
    crown: c => `<path d="M10,14.4l-0.6-7 3.1,3 2.5-4.6 2.5,4.6 3.1-3-0.6,7z" fill="${c}"/>`,
    tree: c => `<circle cx="15" cy="8" r="3.8" fill="${c}"/><rect x="14.2" y="10.5" width="1.6" height="5" fill="${c}"/>`,
    horns: c => `<path d="M9,5.5 Q10.5,13.5 15,13.5 Q19.5,13.5 21,5.5 Q19,10.8 15,11 Q11,10.8 9,5.5z" fill="${c}"/>`,
    eye: (c, bg) => `<path d="M8.5,10 Q15,3.6 21.5,10 Q15,16.4 8.5,10z" fill="${c}"/><circle cx="15" cy="10" r="2" fill="${bg}"/>`,
    wheel: c => `<circle cx="15" cy="10" r="4.4" fill="none" stroke="${c}" stroke-width="1.3"/>` + [0, 1, 2, 3].map(i => { const a = i * Math.PI / 4; return `<line x1="${15 - 4.4 * Math.cos(a)}" y1="${10 - 4.4 * Math.sin(a)}" x2="${15 + 4.4 * Math.cos(a)}" y2="${10 + 4.4 * Math.sin(a)}" stroke="${c}" stroke-width="0.9"/>`; }).join(''),
    labrys: c => `<rect x="14.4" y="4" width="1.2" height="12" fill="${c}"/><path d="M15,6.4 C11.5,3.8 9,5.6 9,7.8 C9,10 11.5,11.6 15,9.4Z M15,6.4 C18.5,3.8 21,5.6 21,7.8 C21,10 18.5,11.6 15,9.4Z" fill="${c}"/>`,
    lotus: c => `<ellipse cx="15" cy="8.6" rx="1.8" ry="4" fill="${c}"/><ellipse cx="11.8" cy="10.4" rx="1.5" ry="3.4" transform="rotate(-38 11.8 10.4)" fill="${c}"/><ellipse cx="18.2" cy="10.4" rx="1.5" ry="3.4" transform="rotate(38 18.2 10.4)" fill="${c}"/><rect x="10.5" y="13.4" width="9" height="1.2" fill="${c}"/>`,
    mountain: c => `<path d="M8,15 L13,6 L15.6,10.2 L17.2,8 L22,15z" fill="${c}"/>`,
    wave: c => `<path d="M8,8.4 q1.75,-2.2 3.5,0 t3.5,0 t3.5,0 t3.5,0 M8,12 q1.75,-2.2 3.5,0 t3.5,0 t3.5,0 t3.5,0" fill="none" stroke="${c}" stroke-width="1.4"/>`,
    bird: c => `<path d="M8,7.6 Q12,6.8 15,11 Q18,6.8 22,7.6 Q18,9 15,14 Q12,9 8,7.6z" fill="${c}"/>`,
    bow: c => `<path d="M11,4.5 Q19,10 11,15.5" fill="none" stroke="${c}" stroke-width="1.4"/><line x1="11" y1="4.5" x2="11" y2="15.5" stroke="${c}" stroke-width="0.6"/><path d="M9,10 H20.5 M20.5,10 l-1.8,-1.3 M20.5,10 l-1.8,1.3" stroke="${c}" stroke-width="0.9" fill="none"/>`,
    spears: c => `<path d="M9.5,15.5 L20,4.5 M20.5,15.5 L10,4.5" stroke="${c}" stroke-width="1"/><path d="M20,4.5 l-2.6,0.8 1.8,1.8z M10,4.5 l2.6,0.8 -1.8,1.8z" fill="${c}"/>`,
  };
  const CH_N = { sun: 'Sun', star: 'Star', star8: 'Eight-pointed star', crescent: 'Crescent', disc: 'Disc', ring: 'Ring', cross: 'Cross', tower: 'Tower', crown: 'Crown', tree: 'Tree of life', horns: 'Bull horns', eye: 'Eye', wheel: 'Wheel', labrys: 'Double axe', lotus: 'Lotus', mountain: 'Sacred mountain', wave: 'Waters', bird: 'Bird', bow: 'Bow', spears: 'Crossed spears' };
  for (const id of ST.CHARGES) if (!CH_N[id]) CH_N[id] = typeof FlagSymbols !== 'undefined' && FlagSymbols.rules[id] ? FlagSymbols.rules[id].label : id.replace(/-/g, ' ');
  const DIV_N = { plain: 'Plain', pale: 'Per pale', fess: 'Per fess', bend: 'Per bend', triV: 'Tierced in pale', triH: 'Tierced in fess', cross: 'Cross', saltire: 'Saltire', chief: 'Chief', border: 'Bordure', canton: 'Canton', quarterly: 'Quarterly', chevron: 'Chevron' };
  function fieldSVG(div, [a, b, c]) {
    if (typeof HistoryIdentity !== 'undefined' && Object.hasOwn(HistoryIdentity.designs, div)) {
      return HistoryIdentity.designs[div].draw([a, b, c]);
    }
    const R = (x, y, w, h, f) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}"/>`;
    switch (div) {
      case 'pale': return R(0, 0, 15, 20, a) + R(15, 0, 15, 20, b);
      case 'fess': return R(0, 0, 30, 10, a) + R(0, 10, 30, 10, b);
      case 'bend': return R(0, 0, 30, 20, a) + `<path d="M0,20 L30,0 L30,20z" fill="${b}"/>`;
      case 'triV': return R(0, 0, 10, 20, a) + R(10, 0, 10, 20, b) + R(20, 0, 10, 20, c);
      case 'triH': return R(0, 0, 30, 6.67, a) + R(0, 6.67, 30, 6.67, b) + R(0, 13.33, 30, 6.67, c);
      case 'cross': return R(0, 0, 30, 20, a) + R(12.5, 0, 5, 20, b) + R(0, 7.5, 30, 5, b);
      case 'saltire': return R(0, 0, 30, 20, a) + `<path d="M0,0 L30,20 M30,0 L0,20" stroke="${b}" stroke-width="3.6"/>`;
      case 'chief': return R(0, 0, 30, 20, a) + R(0, 0, 30, 5.5, b);
      case 'border': return R(0, 0, 30, 20, b) + R(2.4, 2.4, 25.2, 15.2, a);
      case 'canton': return R(0, 0, 30, 20, a) + R(0, 0, 12, 9, b);
      case 'quarterly': return R(0, 0, 15, 10, a) + R(15, 0, 15, 10, b) + R(0, 10, 15, 10, b) + R(15, 10, 15, 10, a);
      case 'chevron': return R(0, 0, 30, 20, a) + `<path d="M0,20 L15,9 L30,20 L30,14.5 L15,3.5 L0,14.5z" fill="${b}"/>`;
      default: return R(0, 0, 30, 20, a);
    }
  }
  function flagSVG(fl, w, cls) {
    if (!fl) return '';
    const h = Math.round(w * 2 / 3);
    // emblems use the game's icon silhouettes (assets/icons/charge), tinted through a mask; vector shapes are the fallback
    const src = fl.ch && CHARGE_IMG ? ICON_URL('charge/charge-' + fl.ch + (w >= 60 ? '' : '@32') + '.png') : null;
    const ch = !fl.ch ? '' : src ? `<rect width="30" height="20" fill="${fl.cc}" mask="url(#${chargeMask(fl.ch, w >= 60 ? 'l' : 's', src)})"/>` : CH[fl.ch] ? CH[fl.ch](fl.cc, fl.f[0]) : '';
    const chg = fl.div === 'canton' && ch ? `<g transform="translate(-1.6,-1) scale(0.52)">${ch}</g>` : ch;
    return `<svg class="flag ${cls || ''}" viewBox="0 0 30 20" width="${w}" height="${h}">${fieldSVG(fl.div, fl.f)}${chg}<rect x="0.25" y="0.25" width="29.5" height="19.5" fill="none" stroke="#0008" stroke-width="0.5"/></svg>`;
  }
  // One <mask> per emblem and size, kept in a single always-rendered <svg>. Masks defined inline in each flag shared
  // one id across the page, and when the first copy sat in a hidden panel every later flag with that emblem drew as a
  // dark block.
  const CHARGE_MASKS = new Set();
  let chargeDefs = null;
  function chargeMask(ch, size, src) {
    const id = 'chm-' + ch + '-' + size;
    if (CHARGE_MASKS.has(id) || typeof document === 'undefined') return id;
    if (!chargeDefs || !chargeDefs.isConnected) {
      chargeDefs = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      chargeDefs.setAttribute('width', '0'); chargeDefs.setAttribute('height', '0'); chargeDefs.setAttribute('aria-hidden', 'true');
      chargeDefs.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none';
      document.body.appendChild(chargeDefs);
      CHARGE_MASKS.clear();
    }
    chargeDefs.insertAdjacentHTML('beforeend', `<mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="30" height="20"><image href="${src}" x="8.5" y="3.5" width="13" height="13"/></mask>`);
    CHARGE_MASKS.add(id);
    return id;
  }
  ST.flagSVG = flagSVG;
  // use the icon silhouettes only if they are actually there (the vector charges are the fallback)
  let CHARGE_IMG = false; { const im = new Image(); im.onload = () => { CHARGE_IMG = true; ui.labT = 0; ui.sig = ''; }; im.src = ICON_URL('charge/charge-sun@32.png'); }
  const flagOf = (P, w) => P && P.flag ? flagSVG(P.flag, w) : `<span class="sw" style="background:${P ? P.css : '#888'}"></span>`;

  // ================= atlas labels =================
  function labelAnchor(P) {
    // A colonial realm's population centre can fall inside a distant dependency.
    if (P.inst?.colonies >= 0.5) return [W.lat[P.cap], W.lon[P.cap]];
    let sx = 0, sy = 0, sz = 0;
    for (const c of P.cl) { const v = F.pop[c] + 1, la = W.lat[c] * Math.PI / 180, lo = W.lon[c] * Math.PI / 180; sx += v * Math.cos(la) * Math.cos(lo); sy += v * Math.cos(la) * Math.sin(lo); sz += v * Math.sin(la); }
    const lat = Math.atan2(sz, Math.hypot(sx, sy)) * 180 / Math.PI, lon = Math.atan2(sy, sx) * 180 / Math.PI;
    // Overseas possessions can put the population centre in another country or at sea.
    return F.own[S.cellAt(lat, lon)] === P.id ? [lat, lon] : [W.lat[P.cap], W.lon[P.cap]];
  }
  // Where a realm's name can go: the anchor, then interior cells (far from its borders), each a [lat, lon]; and how wide and
  // tall the realm is there (km), so the label can be fitted to the realm's size on screen. Both come from the stretch of
  // land around the anchor (its connected cells), so overseas possessions do not make the name of a small homeland huge.
  const KM_DEG = 111.32, DEG = 360 / GW;
  let depthBuf = null, bfsQ = null, compBuf = null, compN = 0;
  function labelGeo(P, lat, lon) {
    if (!depthBuf) { depthBuf = new Int16Array(N); bfsQ = new Int32Array(N); compBuf = new Int32Array(N); }
    const own = F.own, id = P.id, a = S.cellAt(lat, lon), ay = (a / GW) | 0, ax = a - ay * GW;
    const cl = [], st = ++compN, s0 = own[a] === id ? a : own[P.cap] === id ? P.cap : P.cl[0];
    compBuf[s0] = st; cl.push(s0);
    for (let h = 0; h < cl.length; h++) {
      const c = cl[h], cy = (c / GW) | 0, cx = c - cy * GW;
      for (let dy = -1; dy <= 1; dy++) { const yy = cy + dy; if (yy < 0 || yy >= GH) continue; for (let dx = -1; dx <= 1; dx++) { const j = yy * GW + (cx + dx + GW) % GW; if (own[j] === id && compBuf[j] !== st) { compBuf[j] = st; cl.push(j); } } }
    }
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, area = 0, qn = 0;
    for (const c of cl) {
      const cy = (c / GW) | 0; let dx = c - cy * GW - ax; if (dx > GW / 2) dx -= GW; else if (dx < -GW / 2) dx += GW;
      if (dx < x0) x0 = dx; if (dx > x1) x1 = dx; if (cy < y0) y0 = cy; if (cy > y1) y1 = cy;
      area += Math.cos(W.lat[c] * Math.PI / 180);
      // depth: steps to the nearest cell outside the realm (sea counts as outside)
      let edge = false;
      for (let k = 0; k < 4 && !edge; k++) { const yy = cy + (k === 2 ? 1 : k === 3 ? -1 : 0); if (yy < 0 || yy >= GH) { edge = true; break; } const xx = (c - cy * GW + (k === 0 ? 1 : k === 1 ? -1 : 0) + GW) % GW; if (own[yy * GW + xx] !== id) edge = true; }
      depthBuf[c] = edge ? 1 : 0; if (edge) bfsQ[qn++] = c;
    }
    for (let h = 0; h < qn; h++) {
      const c = bfsQ[h], cy = (c / GW) | 0, cx = c - cy * GW, d = depthBuf[c] + 1;
      for (let k = 0; k < 4; k++) { const yy = cy + (k === 2 ? 1 : k === 3 ? -1 : 0); if (yy < 0 || yy >= GH) continue; const j = yy * GW + (cx + (k === 0 ? 1 : k === 1 ? -1 : 0) + GW) % GW; if (own[j] === id && depthBuf[j] === 0) { depthBuf[j] = d; bfsQ[qn++] = j; } }
    }
    const cellKm = DEG * KM_DEG, sq = Math.sqrt(area) * cellKm, cosA = Math.max(0.1, Math.cos(lat * Math.PI / 180));
    const ext = Math.min((x1 - x0 + 1) * cellKm * cosA, Math.max(cellKm * cosA, 1.6 * sq)), extH = Math.min((y1 - y0 + 1) * cellKm, Math.max(cellKm, 1.6 * sq));
    // interior candidates: the deepest cell near the anchor, then other deep cells spread across the realm
    const cand = [[lat, lon]], picked = [a];
    if (cl.length >= 3) {
      const far = (c, b) => { const cy = (c / GW) | 0, by = (b / GW) | 0; let dx = Math.abs(c - cy * GW - (b - by * GW)); if (dx > GW / 2) dx = GW - dx; return Math.max(dx, Math.abs(cy - by)); };
      let best = -1, bs = -1e9;
      for (const c of cl) { const s = depthBuf[c] - 0.35 * far(c, a); if (s > bs) { bs = s; best = c; } }
      if (best >= 0 && best !== a) { cand.push([W.lat[best], W.lon[best]]); picked.push(best); }
      const byDepth = cl.slice().sort((p, q) => depthBuf[q] - depthBuf[p]), most = cl.length > 150 ? 9 : 5; // a large realm gets more places to try
      for (const c of byDepth) {
        if (cand.length >= most) break;
        const sep = Math.max(2, depthBuf[c]);
        if (picked.every(b => far(c, b) >= sep)) { cand.push([W.lat[c], W.lon[c]]); picked.push(c); }
      }
    }
    return { cand, ext, extH };
  }
  // text widths for fitting (in em, from a canvas at 100 px, so no layout is forced); letter-spacing by kind as in states.css
  const LS0 = { empire: 0.3, city: 0.02, nomad: 0.22 }, lsOf = k => LS0[k] ?? 0.16;
  let measCtx = null;
  function measure(txt, kind) {
    if (!measCtx) measCtx = document.createElement('canvas').getContext('2d');
    measCtx.font = (kind === 'nomad' ? 'italic ' : '') + (kind === 'empire' ? 800 : kind === 'city' || kind === 'nomad' ? 600 : 700) + ' 100px Inter, system-ui, sans-serif';
    const t = kind === 'city' ? txt : txt.toUpperCase();
    return { tw: measCtx.measureText(t).width / 100, n: [...t].length };
  }
  function labelMetrics(nm, kind, flag, me) {
    const one = measure(nm, kind), sp = [...nm.matchAll(/ /g)].map(m => m.index);
    let two = null;
    if (sp.length && nm.length >= 10) { // the break nearest the middle of the name
      let bi = sp[0]; for (const i of sp) if (Math.abs(i - nm.length / 2) < Math.abs(bi - nm.length / 2)) bi = i;
      const l1 = nm.slice(0, bi), l2 = nm.slice(bi + 1);
      two = { lines: [l1, l2], m: [measure(l1, kind), measure(l2, kind)] };
    }
    if (me) { measCtx.font = '700 100px Inter, system-ui, sans-serif'; }
    return { one, two, flagW: flag ? 21 : 0, starEm: me ? measCtx.measureText('★ ').width / 100 : 0 };
  }
  // font size, letter-spacing and lines that fit the label in maxW × maxH pixels: spacing gives way first, then size; null if it cannot fit
  function fitLabel(M, kind, fMax, fMin, maxW, maxH, flagW) {
    const ls0 = lsOf(kind), lsMin = Math.min(ls0, 0.03);
    for (const lines of M.two ? [[M.one], M.two.m] : [[M.one]]) {
      const nl = lines.length, extra = flagW + 4;
      let f = Math.min(fMax, (maxH - 2) / (nl * 1.15)), ls = ls0;
      const wAt = (f, ls) => { let w = 0; for (const l of lines) w = Math.max(w, f * (l.tw + l.n * ls + M.starEm)); return w + extra; };
      if (wAt(f, ls) > maxW) {
        ls = ls0; for (const l of lines) ls = Math.min(ls, ((maxW - extra) / f - l.tw - M.starEm) / l.n);
        ls = Math.max(lsMin, ls);
        if (wAt(f, ls) > maxW) for (const l of lines) f = Math.min(f, (maxW - extra) / (l.tw + l.n * ls + M.starEm));
      }
      if (f >= fMin) return { f, ls, two: nl === 2, flag: flagW > 0, w: wAt(f, ls), h: Math.max(nl * f * 1.15 + 2, flagW ? 13 : 0) };
    }
    return null;
  }
  const overlap = (a, b) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
  ui.labelBoxes = [];
  ST.frame = project => {
    if (!ui.started) { for (const x of ui.labels.values()) x.el.remove(); ui.labels.clear(); ui.labelBoxes = []; return; }
    const now = performance.now(), full = !!LAYERS[UI.ui.layer];
    document.body.classList.toggle('stlayer', full);
    if (now - ui.labT > 700 || ui.labFull !== full) {
      ui.labT = now; ui.labFull = full;
      // Include local states when zoomed in. A global population ranking alone hid
      // small states even when their territory filled the centre of the viewport.
      const ranked = ST.alive().filter(P => P.cl.length)
        .sort((a,b) => b.pop * (b.kind === 'empire' ? 3 : 1) - a.pop * (a.kind === 'empire' ? 3 : 1));
      const want = full ? ranked.filter((P, i) => {
        if (i < 26) return true;
        const point = project(W.lat[P.cap], W.lon[P.cap]);
        return point && point[0] >= -innerWidth * 0.25 && point[0] <= innerWidth * 1.25 && point[1] >= -innerHeight * 0.25 && point[1] <= innerHeight * 1.25;
      }) : ranked.filter(P => P.id === E.playerId || (P.kind === 'empire' && P.cells > 30));
      const ids = new Set(want.map(P => P.id)), focus = ui.hl || ui.viewId;
      for (const [id, x] of ui.labels) if (!ids.has(id)) { x.el.remove(); ui.labels.delete(id); }
      for (const P of want) {
        let x = ui.labels.get(P.id);
        if (!x) {
          const el = document.createElement('button');
          el.type = 'button'; el.className = 'stlabel'; el.style.display = 'none';
          el.onclick = e => {
            if (x.P.died === null) Render.selectCell(x.P.cap, e);
          };
          $('markers').appendChild(el); x = { el, shown: false, ci: 0 }; ui.labels.set(P.id, x);
        }
        x.el.disabled = !full;
        x.P = P; [x.lat, x.lon] = labelAnchor(P);
        Object.assign(x, labelGeo(P, x.lat, x.lon));
        const cityLabel = P.kind === 'city' && !(full && P.histId), me = P.id === E.playerId, flag = !cityLabel || me;
        const nm = cityLabel ? P.base : P.name;
        const sig = nm + P.kind + full + me + JSON.stringify(P.flag) + P.css + CHARGE_IMG;
        if (x.sig !== sig) {
          x.sig = sig; x.nm = nm; x.two = null;
          x.M = labelMetrics(nm, P.kind, flag, me);
          x.el.className = 'stlabel k-' + P.kind + (me ? ' me' : '') + (full ? '' : ' faint');
          x.el.style.setProperty('--sc', P.css);
        }
        x.fMax = clamp(9 + 2.6 * Math.log2(Math.max(1, P.cells) / 2), 9, 21);
        x.pri = (me ? 4e9 : 0) + (P.id === focus ? 2e9 : 0) + P.cells * (P.kind === 'empire' ? 1.6 : 1) + P.pop * 1e-7;
        x.force = me || P.id === focus;
      }
    }
    // Place the names, most important realm first. A name is fitted to the realm's size on screen (letter-spacing gives way,
    // then size, then it breaks onto two lines); it takes the first of its interior positions that is clear of names already
    // placed and covers the fewest town names; if none is clear it is hidden. Names already showing keep their place and get
    // some slack, so they do not flicker as the globe turns.
    const placed = [], MB = (typeof Render !== 'undefined' && Render.markBoxes) || [], VW = innerWidth, VH = innerHeight;
    const list = [...ui.labels.values()].sort((a, b) => b.pri - a.pri);
    for (const x of list) {
      const was = x.shown; x.shown = false;
      const p = project(x.lat, x.lon);
      let fit = null;
      if (p) {
        const D = 0.5, cosA = Math.max(0.1, Math.cos(x.lat * Math.PI / 180));
        const qe = project(x.lat, x.lon + D), qn = project(Math.min(89.9, x.lat + D), x.lon);
        if (qe && qn) {
          const kmE = Math.hypot(qe[0] - p[0], qe[1] - p[1]) / (D * KM_DEG * cosA), kmN = Math.hypot(qn[0] - p[0], qn[1] - p[1]) / (D * KM_DEG);
          // a name may run a little past a small realm, never far; one on show only goes when clearly too big (no flicker)
          const mw = x.ext * kmE * 1.4 + 14, mh = x.extH * kmN * 1.4 + 20;
          // Fit the same box on every frame. Enlarging an already-visible label can
          // make it collide, disappear, shrink and reappear at a stationary angle.
          fit = fitLabel(x.M, x.P.kind, x.fMax, 9, mw, mh, x.M.flagW) || fitLabel(x.M, x.P.kind, x.fMax, was ? 8.5 : 9, mw, mh, 0);
          if (!fit && x.force) fit = fitLabel(x.M, x.P.kind, 9, 9, 1e4, 1e4, x.M.flagW);
        }
      }
      if (!fit) { x.el.style.display = 'none'; continue; }
      const pad = was ? 3 : 9, hw = fit.w / 2, hh = fit.h / 2;
      let bi = -1, bc = Infinity, bx = 0, by = 0;
      const ci = was && x.ci < x.cand.length ? x.ci : 0; // the place it holds is tried first
      for (let t = 0; t < x.cand.length; t++) {
        const i = t === 0 ? ci : t <= ci ? t - 1 : t, cur = was && i === ci;
        const q = i ? project(x.cand[i][0], x.cand[i][1]) : p; if (!q) continue;
        const ew = (cur ? 0.5 : 0.7) * hw; if (q[0] - ew < 0 || q[0] + ew > VW || q[1] - hh < 0 || q[1] + hh > VH) continue; // (nearly) all of the name on screen
        const B = { x0: q[0] - hw - pad, x1: q[0] + hw + pad, y0: q[1] - hh - pad, y1: q[1] + hh + pad };
        if (placed.some(b => overlap(b, B) > 0)) continue;
        const C = { x0: q[0] - hw, x1: q[0] + hw, y0: q[1] - hh, y1: q[1] + hh };
        let cost = i * 40; // the anchor first, interior points after it
        for (let k = 0; k < MB.length; k += 5) { const m = { x0: MB[k], y0: MB[k + 1], x1: MB[k + 2], y1: MB[k + 3] }, o = overlap(C, m); if (o) cost += o * MB[k + 4]; }
        if (cur) cost = cost * 0.6 - 30;
        if (cost < bc) { bc = cost; bi = i; bx = q[0]; by = q[1]; }
        if (cost <= 0) break;
      }
      if (bi < 0) { x.el.style.display = 'none'; continue; }
      x.shown = true; x.ci = bi;
      placed.push({ x0: bx - hw, x1: bx + hw, y0: by - hh, y1: by + hh });
      if (x.two !== fit.two || x.fl !== fit.flag) { x.two = fit.two; x.fl = fit.flag; x.el.innerHTML = (fit.flag ? flagSVG(x.P.flag, 16, 'lab') : '') + '<span>' + (fit.two ? esc(x.M.two.lines[0]) + ' <br>' + esc(x.M.two.lines[1]) : esc(x.nm)) + '</span>'; }
      const fs = (Math.round(fit.f * 2) / 2).toFixed(1) + 'px', ls = fit.ls.toFixed(2) + 'em';
      if (x._fs !== fs) { x._fs = fs; x.el.style.fontSize = fs; }
      if (x._ls !== ls) { x._ls = ls; x.el.style.letterSpacing = ls; }
      x.el.style.display = ''; x.el.style.left = bx + 'px'; x.el.style.top = by + 'px';
    }
    ui.labelBoxes = placed;
  };
  trT(DIV_N);
  trT(CH_N);
  ST.pick = (c, e) => {
    if (ui.pickExp) { // choosing where an expedition should go (State window, Expansion)
      ui.pickExp = false; document.body.classList.remove('stpicking');
      if (W.land[c]) { ui.expPick = c; ui.expCache = null; }
      ui.viewId = null; ui.sub = 'exp'; openRealm();
      return true;
    }
    if (!LAYERS[UI.ui.layer] || !F.own[c] || e.shiftKey) return false;
    ui.viewId = F.own[c] === E.playerId ? null : F.own[c];
    openRealm(); ui.sig = '';
    return true;
  };

  // ================= tooltip & legend wrappers =================
  const origTip = UI.cellTip;
  UI.cellTip = function (x, y, c, lat, lon) {
    origTip.apply(this, arguments);
    if (!ui.started) return;
    const o = F.own[c], t = $('tip');
    let h = '';
    if (o) {
      const P = ST.by(o);
      if (P) h = `<div class="sttip">${flagOf(P, 18)} <b>${esc(P.name)}</b> <span class="m">${BR((P.kind === 'city' || P.kind === 'nomad') && KIND[P.kind], P.id === E.playerId && T('yours'))}</span>
        <div class="m">${T('Legibility {a}, tax felt {b}, {c}, assimilated {d}', { a: pct(F.leg[c]), b: pct(F.burden[c]), c: F.dist[c] === Infinity ? T('cut off from the capital') : T('reach {x}', { x: pct(ST.reachF(F.dist[c], P.reach)) }), d: pct(F.assim[c]) })}</div>
        ${P.seats[F.prov[c]] ? `<div class="m">${T('Province of {p}', { p: esc(zhN(P.seats[F.prov[c]].name)) })}</div>` : ''}</div>`;
    } else if (F.press[c] > 0.05 && W.land[c]) {
      const P = ST.by(F.pressBy[c]);
      if (P) h = `<div class="sttip"><span class="m">${T('Beyond the frontier of')}</span> <b>${esc(P.name)}</b> <span class="m">${BR(T('state pressure {x}', { x: pct(F.press[c]) }), F.terr[c] < 0.35 && T('hard terrain: a refuge from the state'))}</span></div>`;
    } else if (W.land[c] && F.pop[c] > 0 && F.terr[c] < 0.3) h = '<div class="sttip m">' + T('Rugged or wild country: hard for any state to see, count or tax.') + '</div>';
    for (const x of ST.ext.ui('tip')) { try { const s = x.fn(c, UI.ui.layer); if (s) h += '<div class="sttip m">' + s + '</div>'; } catch (e) { console.error(e); } } // module lines (already translated and escaped)
    if (LAYERS[UI.ui.layer] && W.land[c]) {
      if (!o && !h) h = '<div class="sttip"><b>' + T('Outside state borders') + '</b></div>';
      if (!o && UI.ui.layer === 'legib') h = '<b>' + T('Potential legibility') + ' ' + pct(F.terr[c]) + '</b>' + h;
      if (UI.ui.layer === 'spress') h = '<b>' + T(o ? 'Tax burden' : 'State pressure') + ' ' + pct(o ? F.burden[c] : F.press[c]) + '</b>' + h;
      UI.showTip(x, y, h + t.innerHTML);
    } else if (h && o && t.children[1]) { t.children[1].insertAdjacentHTML('afterend', '<div class="sttop">' + h + '</div>'); UI.showTip(x, y, t.innerHTML); } // a state's land: realm lines right under the place header
    else if (h) UI.showTip(x, y, t.innerHTML + h);
  };
  const origLegend = UI.legend;
  UI.legend = function () {
    origLegend.apply(this, arguments);
    const el = $('legend');
    const L = UI.ui.layer;
    if (!LAYERS[L] || UI.ui.exp) {
      if (ST.started && ui.borders && (L === 'pop' || L === 'contact') && el.querySelector('.lgb') && !el.querySelector('.stkey')) el.querySelector('.lgb').insertAdjacentHTML('beforeend', `<div class="stkey"><div class="cat"><span class="bl" style="border-top:2px solid #ffcd46"></span>Your state's border</div><div class="cat"><span class="bl" style="border-top:2px solid #cfd6e6"></span>Other states' borders</div></div>`);
      return;
    }
    let html = '';
    if (L === 'states') html = `<div>States & empires</div>
      <div class="cat"><span class="sw" style="background:linear-gradient(90deg,#c7743044,#c77430)"></span>Faint → solid: how legible the land is to its ruler</div>
      <div class="cat"><span class="sw hatch"></span>Nomad confederation</div>
      <div class="cat"><span class="bl" style="border-top:2px solid #ffcd46"></span>Your state</div>
      <div class="cat"><span class="bl" style="border-top:2px dashed #ff3c32"></span>Front line (at war)</div>
      <div class="cat"><span class="bl" style="border-top:2px dashed #ffd66e"></span>Trade route by land</div>
      <div class="cat"><span class="bl" style="border-top:2px dotted #96d0ec"></span>Trade route by sea</div>
      <div class="cat"><span class="bl" style="border-top:2px dotted #d79650"></span>Imports: metal, timber, horses</div>
      <div class="cat" data-tip="${esc(T('A tinted wash beyond a border shows that state\'s pressure on its neighbours.'))}"><span class="sw" style="background:#c7743033"></span>${T('State pressure ⓘ')}</div>`;
    else if (XL[L]) html = XL[L].legend ? XL[L].legend() : '<div>' + esc(LAYERS[L]) + '</div>';
    else if (L === 'legib') html = `<div>Legibility: what the state can see, count and tax</div><div class="grad" style="background:linear-gradient(90deg,#281446,#783290,#e67846,#ffe66e)"></div><div class="ends"><span>illegible</span><span>fully legible</span></div><div class="small" data-tip="${esc(T('Grey outside states: unclaimed land, brighter where open, flat country would be easy to rule; dark hills and forests are refuges (Scott\'s Zomia).'))}">${T('Outside states ⓘ')}</div>`;
    else html = `<div>State pressure & flight</div><div class="grad" style="background:linear-gradient(90deg,#3c785a,#e6c850,#e63c32)"></div><div class="ends"><span>light tax</span><span>heavy tax felt</span></div><div class="grad" style="background:linear-gradient(90deg,#5a1e1e,#dc5a28,#ffd250)"></div><div class="ends"><span>weak</span><span>strong pressure beyond borders</span></div>`;
    UI.renderLegend(html);
    trDom(el);
  };

  // ================= unlocking the age of states =================
  function unlock() {
    if (ui.started) return;
    ui.started = true;
    syncLayers();
    for (const el of [$('stDock'), $('btPolBtn'), $('stBordChk')?.parentElement]) if (el) el.style.display = '';
    const sel = $('layer');
    if (sel && !sel.querySelector('option[value="states"]')) {
      const after = sel.querySelector('option[value="pop"]');
      const grp = document.createElement('optgroup'); grp.label = T('Phase 2: states'); grp.id = 'stOpts';
      for (const k in LAYERS) { if (XL[k] && XL[k].core) continue; const o = document.createElement('option'); o.value = k; o.textContent = LAYERS[k]; grp.appendChild(o); } // core layers (impacts) have their own entry
      sel.insertBefore(grp, after ? after.nextSibling : sel.firstChild);
    }
    if (sel && !sel.dataset.stLeg) { sel.dataset.stLeg = '1'; sel.addEventListener('change', () => setTimeout(() => UI.legend(), 0)); }
    const vm = $('viewMenu');
    if (vm && !$('stBordChk')) { const body = vm.querySelector('.menubody'); body.insertAdjacentHTML('beforeend', `<label class="chk" title="Draw state borders on the other map layers"><input type="checkbox" id="stBordChk" ${ui.borders ? 'checked' : ''}> State borders on all maps</label>`); $('stBordChk').onchange = e => { ui.borders = e.target.checked; try { localStorage.setItem('he.stBorders', ui.borders ? '1' : '0'); } catch (x) {} UI.legend(); }; }
    if (!$('stWin')) {
      const dock = document.createElement('div'); dock.id = 'stDock';
      dock.innerHTML = `<button id="stPopBtn" aria-pressed="true">${art('ui/ui-populations')} ${T('Population')}</button><button id="tabRealmBtn" class="realm" aria-pressed="false">${art('ui/tab-realm')} ${T('State')}</button><span id="stWinTP"></span><button id="stFold" aria-controls="stWin" aria-expanded="true" title="${esc(T('Collapse / expand panel'))}">${art('ui/ui-collapse-panel')}</button>`;
      $('left').prepend(dock);
      const w = document.createElement('div'); w.id = 'stWin'; w.className = 'stwin'; w.style.display = 'none';
      w.innerHTML = '<div id="tabRealm"></div>';
      $('left').appendChild(w);
      $('stPopBtn').onclick = () => { if (ui.open) closeRealm(); };
      $('tabRealmBtn').onclick = openRealm;
      $('stFold').onclick = () => {
        const folded = $('left').classList.toggle('realm-folded');
        $('stFold').setAttribute('aria-expanded', String(!folded));
      };
      // while a button is being pressed the panel must not be rebuilt under the pointer (the click would be lost)
      w.addEventListener('pointerdown', () => { ui.held = true; ui.heldT = performance.now(); });
      const rel = () => setTimeout(() => { ui.held = false; }, 0);
      document.addEventListener('pointerup', rel); document.addEventListener('pointercancel', rel);
      w.addEventListener('click', onWinClick);
    }
    // Polities drawer
    const bt = document.querySelector('#bottom .btabs');
    if (bt && !$('btPolBtn')) {
      const b = document.createElement('button'); b.className = 'btab'; b.id = 'btPolBtn'; b.dataset.b = 'polities'; b.textContent = 'Polities';
      bt.insertBefore(b, $('collapse'));
      const body = document.createElement('div'); body.className = 'bbody'; body.id = 'bPolities'; body.style.display = 'none';
      ui.polMode = 'table';
      body.innerHTML = '<canvas id="polCv"></canvas><div id="polTable"></div><div class="polbar"><span class="seg small" id="polMode"><button data-m="table" class="on">Polity table</button><button data-m="tree">Polity tree</button><button data-m="share">Life under states</button></span><label class="chk"><input type="checkbox" id="polAll"> Short-lived too</label></div>';
      $('bottom').appendChild(body);
      setupPolityTable();
      b.addEventListener('click', () => { if (!ui.started) return; for (const x of document.querySelectorAll('#bottom .bbody')) x.style.display = 'none'; document.querySelectorAll('#bottom .btab').forEach(x => x.classList.toggle('on', x === b)); body.style.display = ''; UI.ui.btab = 'polities'; if ($('bottom').classList.contains('collapsed')) $('collapse').click(); drawPolities(true); });
      bt.querySelectorAll('.btab').forEach(t => { if (t !== b && t.id !== 'collapse') t.addEventListener('click', () => { body.style.display = 'none'; b.classList.remove('on'); }); });
      body.querySelectorAll('#polMode button').forEach(x => x.onclick = () => { ui.polMode = x.dataset.m; body.querySelectorAll('#polMode button').forEach(y => y.classList.toggle('on', y === x)); drawPolities(true); });
      $('polAll').onchange = () => drawPolities(true);
      const cv = $('polCv');
      cv.addEventListener('mousemove', e => polHover(e));
      cv.addEventListener('mouseleave', () => { ui.polHov = null; ui.hl = null; UI.hideTip(); });
      cv.addEventListener('click', () => { const P = ui.polHov; if (!P) return; Render.flyTo(W.lat[P.cap], W.lon[P.cap]); if (P.died === null) { ui.viewId = P.id === E.playerId ? null : P.id; ui.sig = ''; openRealm(); } });
    }
    for (const id of ['stBordChk', 'stDock', 'btPolBtn', 'bPolities']) { const el = $(id); if (el) trDom(id === 'stBordChk' ? el.parentElement : el); }
    UI.legend();
  }
  ST.on('firstState', P => {
    unlock();
    setTimeout(() => {
      if (!$('modalCard') || ST.by(P.id) !== P || !ST.started) return;
      const mine = ST.canLead(P) ? P : null, own = mine || (E.playerId ? null : ST.kin()[0] || null); // the first state may be yours, or one of your groups may have founded another
      if (own) { E.plOffered = true; E.plAskT = S.t; ui.mineAsk = null; }
      $('modalCard').innerHTML = `<h2>${T('🏛 The age of states begins')}</h2>
        <p>${T('{p} has risen among {d} — officials governing the grain fields around {c}.', { p: '<b>' + esc(P.name) + '</b>', d: esc((S.deme(P.deme) || {}).name || T('a farming people')), c: esc(zhN(P.capName)) })}</p>
        ${own && own !== P ? `<p>${T('Your own people have a state too: {p}, ruled by {d}.', { p: '<b>' + esc(own.name) + '</b>', d: esc((S.deme(own.deme) || {}).name || '?') })}</p>` : ''}
        <p>${T('New: 🏛 States map layers, the 🏛 State window and the Polities tree.')}${own ? ' <b>' + T(own === P ? 'This state is yours to lead.' : 'It is yours to lead.') + '</b>' : ''}</p><div class="acts"></div>`;
      const acts = $('modalCard').querySelector('.acts');
      const add = (label, pri, fn) => { const b = document.createElement('button'); b.textContent = label; if (pri) b.className = 'pri'; b.onclick = () => { $('modal').classList.remove('show'); fn && fn(); }; acts.appendChild(b); };
      const showMap = Q => { $('layer').value = 'states'; $('layer').dispatchEvent(new Event('change')); Render.flyTo(W.lat[Q.cap], W.lon[Q.cap]); };
      if (own) add(T('Lead {p}', { p: own.name }), true, () => { showMap(own); if (ST.lead(own.id)) { ui.viewId = null; openRealm(); } });
      add(T('Show the states map'), !own, () => showMap(P));
      add(T('Continue'), false);
      $('modal').classList.add('show');
      if (UI.ui.speed) { ui.resume = UI.ui.speed; UI.setSpeed(0); acts.querySelectorAll('button').forEach(b => b.addEventListener('click', () => UI.setSpeed(ui.resume || 2))); }
    }, 50);
  });
  // one of your peoples founds a state while you lead none: offer it (once for your first state, and again for a state of the
  // very group you guide if you have not been asked for a few centuries); the chronicle notes every one
  // the offer waits while another dialog (the age of states, a split of your people…) is open, and is shown when it closes
  ST.on('mineFounded', o => { if (o && o.P && !E.plNever && (!E.plOffered || (o.guided && (E.plAskT == null || E.plAskT - S.t > 500)))) ui.mineAsk = o; });
  function mineOffer() {
    const o = ui.mineAsk; if (!o || !$('modalCard') || $('modal').classList.contains('show')) return;
    ui.mineAsk = null;
    {
      const P = o.P; if (P.died !== null || E.playerId || E.plNever || (E.plOffered && !o.guided)) return;
      E.plOffered = true; E.plAskT = S.t;
      const R = S.deme(P.deme), guided = P.deme === S.trackedId, others = ST.kin().filter(Q => Q !== P);
      const card = $('modalCard');
      card.innerHTML = `<h2>${T('🏛 Your people found a state')}</h2>
        <p>${T(guided ? 'Among the people you guide, {p} has risen — officials governing {n} people around {c}.' : 'Among your people, the {d} found {p} — officials governing {n} people around {c}.', { p: '<b>' + esc(P.name) + '</b>', d: esc(R ? R.name : '?'), n: fmtPop(P.pop), c: esc(zhN(P.capName)) })}</p>
        ${others.length ? `<p class="small">${T('Also founded by your people: {l}.', { l: others.map(Q => esc(Q.name)).join(ZH() ? '、' : ', ') })}</p>` : ''}
        <p>${T('Lead it to set its taxes, budget, frontier, faith and succession, and to spend its statecraft on acts of state.')}${guided ? '' : ' ' + T('You would then guide the {d} (their tradition points: {n}).', { d: esc(R ? R.name : '?'), n: R ? R.CP.toFixed(1) : '0' })}</p>
        <div class="acts"></div>`;
      const acts = card.querySelector('.acts');
      const resume = UI.ui.speed; if (resume) UI.setSpeed(0);
      const add = (label, pri, fn) => { const b = document.createElement('button'); b.textContent = label; if (pri) b.className = 'pri'; b.onclick = () => { $('modal').classList.remove('show'); fn && fn(); if (resume) UI.setSpeed(resume); }; acts.appendChild(b); };
      add(T("Don't ask again"), false, () => { E.plNever = true; }); // the chronicle still notes each new state of your people
      add(T('Not now'), false);
      add(T('Lead {p}', { p: P.name }), true, () => { Render.flyTo(W.lat[P.cap], W.lon[P.cap]); if (ST.lead(P.id)) { ui.viewId = null; openRealm(); } });
      $('modal').classList.add('show');
    }
  }
  // whoever changes the state you lead (the pick list, a dialog, the console), the window follows at once, paused or not
  ST.on('player', () => { ui.sig = ''; ui.viewId = null; ui.expCache = null; ui.dipOpen = null; if (ui.open) buildRealm(true); });
  ST.on('loaded', () => { for (const x of ui.labels.values()) x.el.remove(); ui.labels.clear(); ui.sig = ''; ui.viewId = null; if (E.firstT !== null) { ui.started = false; unlock(); } else ui.started = false; });
  ST.on('demoted', p => { for (const el of document.querySelectorAll('#markers .place.capital')) { const sp = el.querySelector('span'); if (sp && sp.textContent === p.name) { el.className = 'place city' + (el.classList.contains('ruined') ? ' ruined' : ''); el.querySelector('i').textContent = '■'; } } });
  ST.on('reset', () => {
    if (ui.open) closeRealm();
    Object.assign(ui, { started: false, viewId: null, lastView: null, homeSub: null, forQ: '', forAll: null, sig: '', expPick: null, expCache: null, dipOpen: null,
      sub: 'ovr', gtab: null, topics: {}, mineAsk: null, hl: null, polHov: null, pickExp: false, labT: 0 });
    for (const x of ui.labels.values()) x.el.remove();
    ui.labels.clear();
    for (const el of [$('stDock'), $('btPolBtn'), $('stBordChk')?.parentElement, $('bPolities')]) if (el) el.style.display = 'none';
    if (UI.ui.btab === 'polities') {
      UI.ui.btab = 'tree';
      $('btPolBtn')?.classList.remove('on');
      document.querySelector('#bottom [data-b="tree"]')?.classList.add('on');
      $('bTree').style.display = '';
    }
    $('stOpts')?.remove();
    if (LAYERS[UI.ui.layer] && !(XL[UI.ui.layer] && XL[UI.ui.layer].core)) { UI.ui.layer = 'pop'; $('layer').value = 'pop'; UI.legend(); }
  });
  ST.on('playerFell', P => {
    const succ = ST.candidates();
    UI.showTip && UI.hideTip();
    S.log('civilization', succ.length ? T('Your state, {p}, is no more ({how}). You may take up one of its successors in the State window.', { p: P.name, how: P.endHow }) : T('Your state, {p}, is no more ({how}).', { p: P.name, how: P.endHow }), W.lat[P.cap], W.lon[P.cap], true, '🏚');
    ui.sig = '';
  });

  // ================= the Realm tab =================
  function openRealm() {
    if (!ui.started) return;
    const w = $('stWin'); if (!w) return;
    if (!ui.open) window.GameAudio?.cueEffect('panelOpen');
    w.style.display = ''; ui.open = true;
    $('left').classList.add('realm-active'); $('left').classList.remove('realm-folded');
    $('stFold').setAttribute('aria-expanded', 'true');
    $('tabRealmBtn').setAttribute('aria-pressed', 'true'); $('stPopBtn').setAttribute('aria-pressed', 'false');
    UI.legend();
    buildRealm(true);
  }
  function closeRealm() {
    if (ui.open) window.GameAudio?.cueEffect('panelClose');
    const w = $('stWin'); if (w) w.style.display = 'none';
    ui.open = false; ui.pickExp = false; document.body.classList.remove('stpicking');
    $('left').classList.remove('realm-active', 'realm-folded');
    $('tabRealmBtn')?.setAttribute('aria-pressed', 'false'); $('stPopBtn')?.setAttribute('aria-pressed', 'true');
    UI.legend();
  }
  ST.openRealm = openRealm; ST.closeRealm = closeRealm;
  // buttons inside the window that spend tradition points or set a saving goal (delegated: the rows are rebuilt as numbers change)
  function onWinClick(e) {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    const P = ST.by(E.playerId); const d = b.dataset;
    if (b.hasAttribute('data-open-relations')) choosePage('for');
    else if (d.topicPage) {
      ui.topics ||= {};
      ui.topics[d.topicPage] = d.topicKey;
      choosePage(d.topicPage);
    }
    else if (d.dip && P) { const Q = ST.by(+d.q); if (Q && ST.dipAct(P, Q, d.dip)) buildRealm(true); }
    else if (d.goal) { ST.setGoal(d.goal, +d.cost); buildRealm(true); }
    else if (d.forall) { ui.forAll = ui.forAll === d.forall ? null : d.forall; buildRealm(true); }
    else if (d.exp && P) { if (ST.expedition(P, +d.exp, true)) { if (ui.expPick === +d.exp) ui.expPick = null; ui.expCache = null; buildRealm(true); } }
    else if (d.fly) { Render.flyTo(W.lat[+d.fly], W.lon[+d.fly]); }
    else if (d.era && P) { const ok = ST.eraStart(P, true); window.GameAudio?.cueEffect(ok ? 'milestone' : 'unavailable'); if (ok) buildRealm(true); }
    else if (d.pickexp) { ui.pickExp = !ui.pickExp; document.body.classList.toggle('stpicking', ui.pickExp); buildRealm(true); }
    else if (d.unpick) { ui.expPick = null; buildRealm(true); }
    // extension modules: a paid act of their own (data-xact="module:act", optional data-arg), or any other button they mark data-xui="module"
    else if (d.xact && P) { const [mod, act] = d.xact.split(':'); const ok = ST.ext.act(P, mod, act, d.arg); window.GameAudio?.cueEffect(ok ? 'milestone' : 'unavailable'); if (ok) buildRealm(true); }
    else if (d.xui) { const m = ST.ext.get(d.xui); if (m && m.ui && m.ui.click) { try { m.ui.click(d, P, b); } catch (x) { console.error(x); } buildRealm(true); } }
    else if (d.gtab) { ui.gtab = d.gtab === '-' ? null : d.gtab; buildRealm(true); }
  }
  const bar = (v, cls) => `<span class="meter ${cls || ''}"><i style="width:${Math.round(clamp(v, 0, 1) * 100)}%"></i></span>`;
  const CHIP_N = { asabiyya: 'asabiyya', legitimacy: 'legitimacy', cohesion: 'cohesion', stance: 'frontier stance', army: 'army', overextension: 'overextension',
    border: 'long border', advantage: 'strength ratio', faith: 'different faith', peoples: 'different peoples', worlds: 'steppe vs. sown', diversion: 'distract from troubles', trade: 'trade ties', temper: 'temperament',
    base: 'base', temples: 'temples & rites', extraction: 'over-extraction', foreign: 'foreign rule', dynasty: 'dynastic age', glory: 'victories', granaries: 'full granaries', prosperity: 'trade wealth', living: 'living standards', raids: 'raids suffered', darkAge: 'statecraft lost',
    infrastructure: 'roads & scribes', laws: 'law codes & universal faith', factions: 'elite overproduction', distance: 'distant provinces', detached: 'cut-off lands',
    kinship: 'weak clans (cousin-marriage taboo)', taboos: 'shared taboos', /*taboos:chips*/
    era: 'age of expansion', colonies: 'settler colonies', treaty: 'sworn peace', embargo: 'embargo', treasury: 'treasury',
    money: 'coin & tax farming', elites: 'elites skimming', evasion: 'tax evasion', subjects: 'subjects policy', garrisons: 'garrisons',
    ruler: 'the ruler\'s ability', victories: 'victories', landHunger: 'crowded land', crisis: 'crisis',
    ocean: 'open ocean', people: 'people living there', thin: 'thinly peopled land', drive: 'the state\'s own drive', size: 'size of your realm', institutions: 'colonies & companies', ventures: 'recent ventures', means: 'your people\'s means' };
  // names of the parts modules add to pressures (mod.ui.chips: { key: 'name' })
  const xChip = k => { for (const x of ST.ext.ui('chips')) if (x[k]) return T(x[k]); return k; };
  const LEG_N = trT({ faith: 'mandate of heaven', peoples: 'shared identity' }), COH_N = trT({ faith: 'shared faith', peoples: 'shared identity' });
  function chips(parts, mult, skip, names) {
    if (!parts) return '';
    return '<div class="chips">' + Object.entries(parts).filter(([k, v]) => !(skip && skip.includes(k)) && Math.abs(mult ? v - 1 : v) > (mult ? 0.04 : 0.005)).sort((a, b) => Math.abs(mult ? b[1] - 1 : b[1]) - Math.abs(mult ? a[1] - 1 : a[1])).slice(0, 6)
      .map(([k, v]) => { const up = mult ? v > 1 : v > 0; return `<span class="chip ${up ? 'up' : 'down'}">${up ? '▲' : '▼'} ${(names && names[k]) || CHIP_N[k] || xChip(k)} ${mult ? '×' + v.toFixed(2) : (v > 0 ? '+' : '') + Math.round(v * 100)}</span>`; }).join('') + '</div>';
  }
  const FAULT = { regional: 'distant provinces', ethnic: 'unassimilated subject peoples', religious: 'religious divisions', geographic: 'cut-off territories', overextension: 'overextension', succession: 'disputed succession' };
  const ORIGIN = trT(Object.assign({}, FAULT, { regional: 'a breakaway province', ethnic: 'a rising of subject peoples', religious: 'a religious schism', geographic: 'secession of cut-off lands', succession: 'division between heirs', collapse: 'the collapse of its parent', invasion: 'migrating tribes', mirror: 'a nomad confederation on a rich frontier', primary: 'a primary state', secondary: 'secondary state formation', city: 'a walled town', appanage: 'an appanage of a cadet branch' }));
  const POL = {
    frontier: { walls: ['🧱 Walls', 'Garrisons and walls: raids cut sharply, borders stay put, but walls cost revenue and expansion slows.'], tribute: ['🎁 Tribute & marriage', 'Buy peace with gifts and royal brides (the "outer frontier" bargain): raids stop, but your silk makes the nomads rich and cohesive.'], forward: ['🏹 Forward', 'Forts, settlers and punitive campaigns: the frontier advances and wars become likelier; captives flow in.'] },
    religion: { cult: ['☀ State cult', 'Kings rule by divine mandate: legitimacy rises, but subjects of other faiths chafe.'], tolerant: ['🕊 Tolerance', 'Let every temple stand: religious tension fades, trade flows, but the throne is less sacred.'], syncretic: ['🌀 Syncretism', 'Fold local gods into the state pantheon: a middle way.'] },
    subjects: { assimilate: ['🗣 Assimilate', 'Schools, scribes and settlers spread the rulers\' language and ways: subjects slowly become your people, genes and all.'], autonomy: ['🏘 Autonomy', 'Let subject peoples keep their chiefs and customs in return for tribute: less revenue, less resentment, slow integration.'], coerce: ['⛓ Coerce', 'Forced labour, deportation and slave raids: more revenue and captives, more flight, more hatred.'] },
    succession: { primo: ['👑 Primogeniture', 'The eldest son inherits: fewer crises, but no guarantee of ability.'], partible: ['⚖ Partible', 'The realm is shared between heirs, as among the Franks and Mongols: it may split on a king\'s death.'], elective: ['🗳 Elective / tanistry', 'The ablest kinsman is chosen: abler rulers, more contested successions.'] },
  };
  trT(POL);
  trT(FAULT);
  trT(CHIP_N);
  const BUD = { army: ['⚔ Army', 'soldiers and horses'], roads: ['🛣 Roads', 'reach of the capital, cheaper movement, legibility of distant provinces'], granary: ['🌾 Granaries', 'years of stored grain against drought and famine'], admin: ['📜 Scribes & census', 'bureaucracy: legibility, justifies higher taxes, speeds assimilation (capped by writing)'], temples: ['🛕 Temples', 'rites and monuments that make rule seem right'] };
  function realmSig(P) { return (P ? P.id + ':' + P.kind + ':' + P.government + ':' + P.name + ':' + P.css : 'none') + ':' + E.playerId + ':' + ui.sub + ':' + (ui.viewId || ''); }
  // set a block's HTML only when it changed, so buttons and hover states survive the periodic refresh
  function setHTML(el, h) { if (el._h === h) return false; el._h = h; el.innerHTML = h; return true; }
  const tp = () => ST.tpOf ? ST.tpOf() : 0;
  const sc = () => ST.statecraftOf ? ST.statecraftOf() : 0; // the led state's statecraft, which pays for acts of state
  // extension modules: tabs of their own (mod.ui.tabs) and sections in the built-in tabs (mod.ui.sections, by tab id:
  // ovr, pol, sub, for, exp, ann, sym or a module tab). html(P, own) returns English-keyed HTML; P is null in a global tab
  // opened from the pick screen. wire(P, own, el) runs after the HTML changed.
  const xTabs = () => ST.ext.ui('tabs');
  const art = path => `<img class="realm-art" src="${ICON_URL(`${path}@24.png`)}" alt="" draggable="false">`;
  const topic = (key, title, html) => `<section data-topic="${esc(key)}" data-title="${esc(T(title))}">${html}</section>`;
  const moduleTitles = { alliances: 'Allies', faiths: 'Religion', govern: 'Government', houses: 'Ruling house',
    identity: 'Identity', memory: 'History', modern: 'Modernity', recognition: 'Destinies', shocks: 'Resilience', trade: 'Trade', decolon: 'Colonies', satellites: 'Satellites' };
  const morePages = { sub: ['Subjects','realm/realm-subjects'], for: ['Relations','realm/realm-foreign'],
    exp: ['Expansion','ui/ui-expedition'], gov: ['Government','state/state-law-code'], ann: ['Annals','realm/realm-annals'],
    sym: ['Identity','realm/realm-flag'], wld: ['World','end/end-regions'] };
  function navigation(dip) { // dip: inspecting another state while you lead one: its Diplomacy page leads
    const extensions = xTabs();
    const pages = { ...morePages };
    for (const t of extensions) if (!pages[t.id]) pages[t.id] = [t.label, 'ui/tab-realm'];
    const options = Object.entries(pages).filter(([id]) => !['gov','wld'].includes(id) || extensions.some(t => t.id === id));
    const current = pages[ui.sub];
    const quick = (id, title, icon) => `<button data-s="${id}" aria-pressed="${ui.sub === id}">${art(icon)}${T(title)}</button>`;
    return `<div class="realm-nav${dip ? ' dip' : ''}">${dip ? quick('dip','Diplomacy','realm/realm-foreign') : ''}${quick('ovr','Overview','realm/realm-overview')}${quick('pol','Policies','realm/realm-policy')}<label class="realm-more" data-active="${!!current}">${art(current ? current[1] : 'realm/realm-sections')}<select id="stPage" aria-label="${esc(T('State sections'))}"><option value="" disabled ${current ? '' : 'selected'}>${T('Sections')}</option>${options.map(([id,[title]]) => `<option value="${id}" ${id === ui.sub ? 'selected' : ''}>${esc(T(title))}</option>`).join('')}</select></label></div>`;
  }
  function choosePage(id) {
    ui.sub = id;
    buildRealm(true);
    $('stBody').scrollTop = 0;
    ($('tabRealm').querySelector(`button[data-s="${id}"]`) || $('stPage')).focus({preventScroll:true});
  }
  // Overview and policies have short, named pages. Other views keep their original
  // document flow and offer a direct jump to each heading.
  function syncTopics(body) {
    const select = $('stTopic'), groups = [...body.querySelectorAll('[data-topic]')];
    const heads = groups.length ? [] : [...body.querySelectorAll('.lbl')];
    const entries = groups.length ? groups.map(g => [g.dataset.topic, g.dataset.title]) :
      heads.map((h,i) => [String(i), h.textContent.replace(/\s*ⓘ\s*$/, '').trim()]);
    const row = select.parentElement;
    row.hidden = entries.length < 2;
    if (!entries.length) return;
    if (!groups.length) entries.unshift(['', T('Jump to section')]);
    const changed = setHTML(select, entries.map(([key,name]) => `<option value="${esc(key)}">${esc(name)}</option>`).join(''));
    const apply = () => {
      if (groups.length) {
        for (const el of groups) el.hidden = el.dataset.topic !== select.value;
      }
    };
    if (groups.length) {
      ui.topics ||= {};
      select.value = groups.some(g => g.dataset.topic === ui.topics[ui.sub]) ? ui.topics[ui.sub] : entries[0][0];
      apply();
    } else if (changed) select.value = '';
    select.onchange = () => {
      if (groups.length) { ui.topics[ui.sub] = select.value; apply(); body.scrollTop = 0; }
      else if (select.value !== '') {
        body.scrollTop += heads[Number(select.value)].getBoundingClientRect().top - body.getBoundingClientRect().top;
        select.value = '';
      }
    };
  }
  const topicControl = () => `<label class="realm-topic" hidden><span>${T('Topic')}</span><select id="stTopic" aria-label="${esc(T('Section topic'))}"></select></label>`;
  function xSections(tab, P, own) {
    let h = '';
    for (const x of ST.ext.ui('sections')) { if (x.tab !== tab) continue; try {
      const s = x.html(P, own);
      if (s) h += tab === 'pol' || tab === 'ovr' ? topic(x.mod, tab === 'pol' && x.mod === 'trade' ? 'Navy' : moduleTitles[x.mod] || x.mod, s) : s;
    } catch (e) { console.error(e); } }
    return h;
  }
  function xTabHTML(XT, P, own) { let h = ''; try { h = XT.html(P, own) || ''; } catch (e) { console.error(e); h = '<div class="small bad">' + esc(String(e && e.message)) + '</div>'; } return h + xSections(XT.id, P, own); }
  function xWire(XT, P, own, el) { for (const x of [XT].concat(ST.ext.ui('sections').filter(s => s.tab === XT.id))) if (x.wire) try { x.wire(P, own, el); } catch (e) { console.error(e); } }
  function buildRealm(force) {
    const box = $('tabRealm'); if (!box || !ui.open) return;
    if (!force && ui.held && performance.now() - (ui.heldT || 0) < 1500) return; // a button is being pressed (a release lost outside the page does not freeze the window)
    { const el = $('stWinTP'); if (el) { const t = E.playerId && S.trackedId != null ? T('{n} statecraft', { n: sc().toFixed(1) }) : ''; if (el.textContent !== t) el.textContent = t; } }
    const me = ST.by(E.playerId), lead = me && me.died === null ? me : null;
    // selecting another state while you lead one opens your diplomacy with it; going back returns to the page you left
    if (ui.viewId !== (ui.lastView ?? null)) {
      if (ui.viewId && lead) { if (!ui.lastView) ui.homeSub = ui.sub; ui.sub = 'dip'; }
      else if (!ui.viewId && ui.sub === 'dip') ui.sub = ui.homeSub || 'for';
      ui.lastView = ui.viewId;
    }
    if (ui.sub === 'dip' && !(ui.viewId && lead)) ui.sub = ui.viewId ? 'ovr' : ui.homeSub || 'for';
    const P = ui.viewId ? ST.by(ui.viewId) : lead;
    const sig = realmSig(P);
    if (!force && sig === ui.sig && performance.now() - ui.lastBuild < 500) return;
    const rebuild = sig !== ui.sig;
    ui.sig = sig; ui.lastBuild = performance.now();
    if (!P) {
      const G = ui.gtab ? xTabs().find(t => t.id === ui.gtab && t.global) : null;
      box.classList.toggle('realm-pages', !!G);
      if (G) {
        setHTML(box, `<div class="stview"><button data-gtab="-">${T('◂ Back')}</button></div>${topicControl()}<div id="stBody"></div>`);
        const body = $('stBody');
        if (setHTML(body, xTabHTML(G, null, false))) { trDom(body); xWire(G, null, false, body); }
        syncTopics(body);
        return;
      }
      if (setHTML(box, pickHTML() + xTabs().filter(t => t.global).map(t => `<div class="stact"><button data-gtab="${t.id}">${esc(T(t.label))}</button></div>`).join(''))) { trDom(box); wirePick(box); }
      return;
    }
    box._h = null;
    box.classList.add('realm-pages');
    const own = P.id === E.playerId;
    if (rebuild) {
      box.innerHTML = `${ui.viewId ? `<div class="stview">${T('Inspecting another state')} <button id="stBack">${me ? T('◂ Back to {p}', { p: esc(me.name) }) : T('◂ Back')}</button></div>` : ''}
        <div class="sthead" id="stHead"></div>
        ${navigation(!!(ui.viewId && lead && P.id !== lead.id))}${topicControl()}
        <div id="stBody"></div>`;
      box.querySelectorAll('.realm-nav button').forEach(b => b.onclick = () => choosePage(b.dataset.s));
      $('stPage').onchange = e => choosePage(e.target.value);
      if ($('stBack')) $('stBack').onclick = () => { ui.viewId = null; buildRealm(true); };
      if (ui.sub === 'pol') $('stBody').innerHTML = policyHTML(P, own) + '<div id="stXPol"></div>', wirePolicy(P, own);
      if (ui.sub === 'for') { $('stBody').innerHTML = forControls(); trDom($('stBody')); wireForControls(); }
    }
    if (setHTML($('stHead'), headHTML(P, own))) {
      const spaceButton = $('tSpace'); if (spaceButton) spaceButton.onclick = () => ST.ext.get('space')?.openProgramme();
      const fb = $('stFly'); if (fb) fb.onclick = () => Render.flyTo(W.lat[P.cap], W.lon[P.cap]);
      const sb = $('stSwitch'); if (sb) sb.onclick = () => { E.playerId = null; ui.viewId = null; buildRealm(true); };
      const lb = $('stLead'); if (lb) lb.onclick = () => { if (ST.lead(P.id)) { ui.viewId = null; buildRealm(true); } };
      const rn = $('stRename'); if (rn) rn.onclick = () => { ui.sub = 'sym'; buildRealm(true); };
      trDom($('stHead'));
    }
    const body = $('stBody');
    if (rebuild) body._h = null;
    const XT = xTabs().find(t => t.id === ui.sub);
    if (XT) { if (setHTML(body, xTabHTML(XT, P, own))) { trDom(body); xWire(XT, P, own, body); } }
    else if (ui.sub === 'ovr') {
      if (setHTML(body, overviewHTML(P) + xSections('ovr', P, own))) {
        trDom(body);
        if (own) {
          const research = body.querySelector('[data-research]');
          if (research) research.onchange = () => { ST.setPolicy(P.id, { research: research.value }); buildRealm(true); };
          body.querySelectorAll('[data-inst]').forEach(el => el.onclick = () => { const id = el.dataset.inst; ST.setPolicy(P.id, { pursue: { [id]: (P.pursue || {})[id] === false } }); buildRealm(true); });
        }
      }
    }
    else if (ui.sub === 'pol') { syncPolicy(P, own); const xp = $('stXPol'); if (xp && setHTML(xp, xSections('pol', P, own))) trDom(xp); }
    else if (ui.sub === 'sub') { if (setHTML(body, subjectsHTML(P) + xSections('sub', P, own))) trDom(body); }
    else if (ui.sub === 'dip') { if (setHTML(body, dipPageHTML(lead, P))) trDom(body); }
    else if (ui.sub === 'for') {
      const list = $('stForList');
      if (list && setHTML(list, foreignHTML(P, own) + ((ui.forQ || '').trim() ? '' : xSections('for', P, own)))) { trDom(list); list.querySelectorAll('[data-pid]').forEach(el => {
        const go = () => { const Q = ST.by(+el.dataset.pid); if (Q) { Render.flyTo(W.lat[Q.cap], W.lon[Q.cap]); if (Q.died === null) { ui.viewId = Q.id === E.playerId ? null : Q.id; buildRealm(true); } } };
        el.onclick = e => { if (!e.target.closest('button, a, input, select')) go(); };
        el.onkeydown = e => { if ((e.key === 'Enter' || e.key === ' ') && e.target === el) { e.preventDefault(); go(); } };
        el.onmouseenter = () => ui.hl = +el.dataset.pid; el.onmouseleave = () => ui.hl = null; }); }
    }
    else if (ui.sub === 'exp') { if (setHTML(body, expansionHTML(P, own) + xSections('exp', P, own))) trDom(body); }
    else if (ui.sub === 'ann') { if (setHTML(body, P.histAnnals ? annalsHTML(P) + xSections('ann', P, own) : xSections('ann', P, own) + annalsHTML(P))) trDom(body); }
    else if (ui.sub === 'sym' && (rebuild || ui.symDirty)) { ui.symDirty = false; body.innerHTML = symbolsHTML(P, own); wireSymbols(P, own); trDom(body); }
    if (rebuild) trDom(box);
    syncTopics(body);
  }
  // a button that spends statecraft (an act of state), or with unit 'tp' the guided people's tradition points (an act taken without a
  // state: founding one, a rising, a national movement), with a way to save towards it when it cannot yet be afforded
  function tpButton(attrs, label, cost, key, reason, tip, unit) {
    const people = unit === 'tp', price = people ? T('{n} TP', { n: cost }) : T('{n} statecraft', { n: cost });
    const have = people ? tp() : sc(), d = S.deme(S.trackedId), short = have < cost, saving = !!(d && d.stGoal && d.stGoal.key === key);
    if (reason) return `<div class="stact"><button disabled ${tip ? `data-tip="${esc(tip)}"` : ''}>${DETAILS(label, price)}</button> <span class="m">⛔ ${esc(reason)}</span></div>`;
    return `<div class="stact"><button ${attrs} class="pri2" ${short ? 'disabled' : ''} ${tip ? `data-tip="${esc(tip)}"` : ''}>${DETAILS(label, price)}</button>`
      + (short ? ` <button data-goal="${key}" data-cost="${cost}" class="mini">${saving ? T('Stop saving') : T('Save towards it')}</button> <span class="m">${DETAILS(T('you have {m}', { m: have.toFixed(1) }), saving && T('saving'))}</span>` : '') + '</div>';
  }
  function headHTML(P, own) {
    const R = S.deme(P.deme), sh = P.shadow && SHADOW[P.shadow];
    const cand = !own && ST.canLead(P), other = cand && P.deme !== S.trackedId && P.founderDeme !== S.trackedId;
    return `<div class="ph">${flagOf(P, 36)}<div><div class="tname">${esc(P.name)}</div>
      <div class="tlin">${SEQ(KIND[P.kind], govOf(P) && `<span data-tip="${esc(govOf(P).tip)}">${govName(P)}</span>`, sh && `<span class="badge" data-tip="${esc(sh[1])}">${sh[0]}</span>`, P.overlord && ST.by(P.overlord) && T('vassal of {p}', { p: esc(ST.by(P.overlord).name) }))}</div></div>
      <button id="stFly" class="icon" title="Fly to the capital">◎</button>${own ? '<button id="stRename" class="icon" title="Rename, recolour or change the flag">✎</button><button id="stSwitch" class="icon" title="Choose another state">⇄</button>' : ''}</div>
      ${own && ST.ext.get('space')?.buttonReady(P) ? `<div class="stact"><button id="tSpace" type="button" aria-keyshortcuts="O" title="${esc(T('Space: launch missions, from the first satellite to the planets (O).'))}"><span data-icon="ui-space-reach"></span> ${T('Space programme')}</button></div>` : ''}
      ${P.era ? `<div class="stera" data-tip="${esc(T('For a few generations this state turns outward: stronger expansion drive, likelier wars, larger armies, more colonial ventures. It ends with a weak heir, a defeat, a crisis or time.'))}">🚩 ${T('Age of expansion since {t}', { t: when(P.era.from) })}</div>` : ''}
      ${own && S.deme(S.trackedId) && S.deme(S.trackedId).stGoal ? `<div class="stact"><span class="m">${T('Saving towards an act of state: {n} statecraft', { n: S.deme(S.trackedId).stGoal.cost })}</span> <button class="mini" data-goal="${esc(S.deme(S.trackedId).stGoal.key)}" data-cost="${S.deme(S.trackedId).stGoal.cost}">${T('Stop saving')}</button></div>` : ''}
      ${cand ? `<button id="stLead" class="pri wide" ${other ? `data-tip="${esc(T('Ruled by another of your groups, the {d}: leading it means you guide them from now on, with their tradition points ({n} TP).', { d: R ? R.name : '?', n: R ? R.CP.toFixed(1) : '0' }))}"` : ''}>${other ? T('🏛 Lead this state (guide the {d})', { d: esc(R ? R.name : '?') }) : T('🏛 Lead this state')}</button>` : ''}`;
  }
  function spark(P) {
    const h = P.hist; if (h.length < 2) return '';
    const W2 = 290, H2 = 46, t0 = h[0][0], t1 = Math.min(h[h.length - 1][0], S.t - 1);
    const mx = Math.max(...h.map(r => r[1])) || 1;
    const X = t => ((t0 - t) / Math.max(1, t0 - t1)) * W2;
    const pp = h.map(r => X(r[0]).toFixed(1) + ',' + (H2 - 2 - (r[1] / mx) * (H2 - 6)).toFixed(1)).join(' ');
    const lp = h.map(r => X(r[0]).toFixed(1) + ',' + (H2 - 2 - r[3] * (H2 - 6)).toFixed(1)).join(' ');
    return `<svg class="stspark" viewBox="0 0 ${W2} ${H2}" preserveAspectRatio="none"><polyline class="p" points="${pp}"/><polyline class="l" points="${lp}"/></svg><div class="small">${SEQ(`<span style="color:${P.css}">━</span> ${T('population (peak {x})', { x: fmtPop(mx) })}`, `<span style="color:#ffcd46">━</span> ${T('legitimacy')}`)}</div>`;
  }
  // asabiyya's drivers, in points per century: what forges it on the frontier and what wears it away
  const ASAB_N = trT({ frontier: 'foreign frontier', peace: 'peace and comfort', size: 'size of the realm', dynasty: 'dynastic age', rally: 'proclaimed age' });
  function asabHTML(P) {
    const AP = P.asabParts; if (!AP) return '';
    const per = {}; let net = 0; for (const k in AP) { per[k] = AP[k] * 100; net += AP[k] * 100; }
    const F = P.metaF || 0, sh = P.metaShare || 0;
    // the frontier: how much of it there is for the realm's size, and how foreign the peoples and states along it are
    const what = F > 0.6 ? T('▲ hard frontier') : F >= 0.25 ? T('mixed frontier')
      : !P.metaN ? T('▼ no frontier: sea or empty land all around')
      : P.cells <= 8 ? (sh < 0.45 ? T('▼ kindred neighbours: no foreign frontier') : T('▼ little peopled frontier'))
      : T('▼ safe interior');
    const tip = T('Frontier {f}: {s}% foreignness along the border (another lineage or a nomad state counts fully; a kindred people with its own speech a little, another faith or long separation more).', { f: F.toFixed(2), s: Math.round(sh * 100) });
    return `<div class="small" data-tip="${esc(tip)}">${DETAILS(what, T('net {x} points per century', { x: (net >= 0 ? '+' : '−') + Math.abs(net * 100).toFixed(1) }))}</div>` + chips(per, false, null, ASAB_N);
  }
  function meter(label, v, cls, tip, extra) { return `<div class="stm" ${tip ? `data-tip="${esc(tip)}"` : ''}><div class="stml"><span>${label}</span><b>${extra || pct(v)}</b></div>${bar(v, cls)}</div>`; }
  function overviewHTML(P) {
    const o = ST.outlook(P);
    const area = P.cl.reduce((a, c) => a + W.area[c], 0);
    const armyStr = fmtPop(P.army);
    const R = S.deme(P.deme), wars = E.wars.filter(w => ST.warHas(w, P.id));
    const metric = (icon, label, value) => `<div>${art(icon)}<span>${T(label)}</span><b>${value}</b></div>`;
    const rule = (icon, title, value, page, key) => `<button data-topic-page="${page}" data-topic-key="${key}">${art(icon)}<span>${T(title)}</span><b>${value}</b></button>`;
    const policyName = key => POL[key][P.policy[key]][0].replace(/^[^\p{L}\p{N}]+/u, '');
    const policies = '<div class="lbl">' + T('Policies') + '</div><div class="realm-rules">' + [
      rule('stat/stat-tax-rate', 'Tax rate', pct(P.policy.tax), 'pol', 'budget'),
      rule('state/state-frontier', 'Frontier stance', policyName('frontier'), 'pol', 'frontier'),
      rule('policy/policy-state-cult', 'Religion', P.policy.faithPolicy ? T(ST.faiths.arrangements[P.policy.faithPolicy][0]) : policyName('religion'), 'pol', 'religion'),
      rule('realm/realm-subjects', 'Subject peoples', policyName('subjects'), 'pol', 'subjects'),
      rule('place/place-capital', 'Succession law', ST.civic(P) ? T('Elective office') : policyName('succession'), 'pol', 'succession')
    ].join('') + '</div>';
    const summary = `<div class="realm-metrics">${[
      metric('ui/ui-populations','Population',fmtPop(P.pop)), metric('stat/stat-army','Army',armyStr),
      metric('stat/stat-legitimacy','Legitimacy',pct(P.legit)), metric('stat/stat-cohesion','Cohesion',pct(P.cohesion)),
      metric('realm/realm-treasury','Treasury',T('{n} yrs', {n:(P.treasury || 0).toFixed(1)})),
      metric('stat/stat-granaries','Granaries',T('{n} yrs', {n:P.granary.toFixed(1)}))].join('')}</div>
      <button class="realm-conflicts" data-open-relations data-war="${!!wars.length}">${art(wars.length ? 'relation/relation-war' : 'relation/relation-peace')}${wars.length ? T('Active wars ({n})', {n:wars.length}) : T('At peace')}<span>›</span></button>
      <div class="lbl">${T('Risk over the next century')}</div><div class="realm-rules">${rule('relation/relation-war', 'War risk', pct(o.war.v), 'ovr', 'outlook')}${rule('stat/stat-overextension', 'Secession risk', pct(o.secession.v), 'ovr', 'outlook')}</div>
      <div class="realm-facts">${capitalDate(P, '<b>' + esc(zhN(P.capName)) + '</b>')}<br>${P.histAnnals && HistoryAnnals.openingRuler(P) ? recordedRuler(P) : ST.civic(P) ? T('In office: {r}', { r: esc(zhR(P.ruler.name)) }) : P.dynasty ? T('{d} dynasty, {r} reigning', { d: '<b>' + esc(zhN(P.dynasty.name)) + '</b>', r: esc(zhR(P.ruler.name)) }) : ''}<br>${T('Ruled by {p}', {p:R ? esc(R.name) : T('a vanished people')})}</div>${spark(P)}`;
    let h = `<div class="stats">
      <div><span>Population</span><span>${fmtPop(P.pop)}</span></div><div><span>Territory</span><span>${T(P.cells === 1 ? '1 cell ({a} km²)' : '{n} cells ({a} km²)', { n: P.cells, a: fmtPop(area) })}</span></div>
      <div data-tip="Provincial seats: each governs the cells nearest to it."><span>Provinces</span><span>${P.seats.length}</span></div><div data-tip="Share of the taxable surplus (the harvest above subsistence and the industrial product) the state actually collects, after legibility and compliance."><span>Revenue</span><span>${(P.revenue / Math.max(1, P.taxBase / Math.max(0.01, P.legMean || 0.01) + (P.indBase || 0)) * 100).toFixed(1) + '%'} ${T('of output')}</span></div>
      <div data-tip="Your extraction rate, applied to what the state can see."><span>Tax rate</span><span>${pct(P.policy.tax)}</span></div><div data-tip="How much of the land and its people the state can see, count and tax: grain fields near the capital are legible; hills, forests and steppe are not."><span>Legibility</span><span>${pct(P.legMean)}</span></div>
      <div data-tip="${esc(T('Soldiers, and the multiplier from weapons, mounts, walls, institutions and the matériel the army budget buys beyond their pay.'))}"><span>Army</span><span>${DETAILS(armyStr, '×' + ((P.fx ? 1 + P.fx.str : 1) * (P.milMat || 1)).toFixed(2))}</span></div><div data-tip="Years of grain stored against drought, war and famine."><span>Granaries</span><span>${T('{n} yrs', { n: P.granary.toFixed(1) })}</span></div>
      <div data-tip="Roads shorten distances from the capital and extend its reach."><span>Roads</span><span>${pct(P.roads)}</span></div><div data-tip="Scribes, census and law. Capped by the ruling people's writing."><span>Bureaucracy</span><span>${pct(P.bureau)}</span></div>
      <div data-tip="How far the capital's authority carries (travel cost)."><span>Reach</span><span>${P.reach.toFixed(1)}</span></div><div data-tip="The ruler's ability. Elective and partible successions choose among several kinsmen; primogeniture takes the firstborn, sometimes a child."><span>Ruler</span><span>${P.ruler ? pct(P.ruler.able) + (P.ruler.minor ? ' ' + T('(regency)') : '') : '–'}</span></div>
      <div data-tip="How being governed changes what the land feeds: order, markets, roads, canals and granaries raise it; over-extraction and war scars lower it."><span>Land capacity</span><span>×${(() => { let s2 = 0, n = 0; for (const c of P.cl) { s2 += F.kmul[c] * F.pop[c]; n += F.pop[c]; } return (n ? s2 / n : 1).toFixed(2); })()}</span></div>
      <div data-tip="Population against what the land can feed. Near or above 100%, labour is cheap and elites multiply (Turchin's secular cycle)."><span>Pressure on land</span><span>${pct(Math.min(9.99, P.prs || 0))}</span></div>
      <div data-tip="${esc(T('Years of revenue saved. Thrift in peace fills it; wars and expeditions spend it. A full chest hires and feeds an army at war; an empty one sends levies home.'))}"><span>${T('Treasury')}</span><span>${T('{n} yrs', { n: (P.treasury || 0).toFixed(1) })}</span></div>
      <div data-tip="${esc(T('Share of the taxable surplus the state both sees and collects: legibility times compliance. See Policy & budget.'))}"><span>${T('State control')}</span><span>${pct(P.control || 0)}</span></div>
      <div data-tip="${esc(T('How advanced the state is: the institutions it runs, its scribes and its roads. An advanced state is felt further beyond its border, and the peoples there form states of their own sooner.'))}"><span>${T('Advancement')}</span><span>${pct(Math.min(1, (P.adv || 0) / 1.8))}</span></div>
      <div data-tip="Elite overproduction (Turchin's secular cycles): long peace and prosperity breed more aspirants than offices. They skim revenue and split into factions until a crisis thins them out."><span>Elite pressure</span><span>${pct(P.elite)}</span></div>${P.demo ? (() => { const st = S.DEMO_STAGES && S.DEMO_STAGES[P.demo.stage] || { n: 'Traditional', d: '' };
        return `<div data-tip="${esc(T(st.d))}"><span><span data-icon="stat-demographic-transition"></span> ${T('Demographic transition')}</span><span>${DETAILS(P.demo.stage + '/4', T(st.n))}</span></div><div data-tip="${esc(T('Births per woman who reaches adulthood, across the peoples of the realm.'))}"><span>${T('Births per woman')}</span><span>${P.demo.tfr.toFixed(1)}</span></div>`
          + `<div data-tip="${esc(T('Young adults, 15–29. A youth bulge (deaths have fallen, births not yet) fills armies and feeds unrest: +{s} stress.', { s: P.demo.bulge.toFixed(2) }))}"><span><span data-icon="stat-youth-bulge"></span> ${T('Aged 15–29')}</span><span>${pct(P.demo.youth)}</span></div>`
          + `<div data-tip="${esc(T('People over 65. An ageing realm raises fewer soldiers (army ×{a}) and pays less tax (×{w}).', { a: P.demo.army.toFixed(2), w: P.demo.work.toFixed(2) }))}"><span><span data-icon="stat-ageing"></span> ${T('Aged 65+')}</span><span>${pct(P.demo.old)}</span></div>`; })() : ''}
    </div>`;
    const facts = topic('summary','State summary',summary + policies) + topic('figures','Territory & economy',h);
    const inst = institutionsHTML(P);
    h = '';
    h += meter('Legitimacy', P.legit, 'leg', 'Do subjects accept the right to rule and tax? Low legitimacy means evasion, revolt and diversionary wars.') + chips(o.legit, false, ['base'], LEG_N);
    h += meter('Cohesion', P.cohesion, 'coh', 'How well the realm holds together: elite solidarity, shared language and faith, roads and scribes, against distance and fragmentation.') + chips(o.cohesion, false, ['base'], COH_N);
    h += meter('Asabiyya', P.asab, 'asa', 'Ibn Khaldun\'s group solidarity of the ruling elite. It is forged on frontiers facing very different peoples (Turchin\'s metaethnic frontiers) and decays in large, safe interiors and old dynasties. Expansion depends on it.') + asabHTML(P);
    const condition = topic('condition','Condition of the realm', h);
    h = '<div class="lbl">Outlook (likelihoods, not orders)</div>';
    h += meter('Expansion drive', o.expansion.v, 'trade', 'How hard the frontier pushes outwards into land worth taxing.') + chips(o.expansion.parts, true);
    h += meter('War risk', o.war.v, 'war', 'Chance of a war with the likeliest neighbour within a century.', DETAILS(pct(o.war.v), o.war.rival && esc(zhN(o.war.rival.base)))) + (o.war.rival ? `<div class="small">${T(o.war.dir === 'in' ? 'Threat from {p} (strength ×{x})' : 'Ambitions against {p} (strength ×{x})', { p: '<b>' + esc(o.war.rival.name) + '</b>', x: (ST.strength(P) / Math.max(1, ST.strength(o.war.rival))).toFixed(2) })}</div>` : '') + chips(o.war.parts, true);
    h += meter('Secession risk', o.secession.v, 'war', 'Chance per century that a province or people breaks away. Grows steeply once stress (low legitimacy and cohesion plus the strongest fault line) passes a threshold.', DETAILS(pct(o.secession.v), T('stress {x}', { x: o.secession.stress.toFixed(2) }))) + `<div class="small">${T('Weakest fault line: {f}', { f: '<b>' + (FAULT[o.secession.fault] || xChip(o.secession.fault)) + '</b>' })}</div>`;
    if (P.kind !== 'nomad') h += meter('Nomad threat', o.nomads.v, 'war', 'Raids and tribute demands from steppe confederations along your border.', o.nomads.v > 0.01 ? pct(o.nomads.v) : T('none'));
    h += meter('Flight from the fields', o.flight.v, 'war', 'Peasants slipping away from legible, heavily taxed land into hills, marshes and beyond the border (Scott, The Art of Not Being Governed).', T('{n} / century', { n: fmtPop(o.flight.rate * 100) }));
    h += meter('Famine buffer', o.famine.v, 'trade', 'Stored grain against droughts like the 4.2 ka event.', T('{n} yrs', { n: o.famine.years.toFixed(1) }));
    h += meter('Assimilation', o.assimilation.v, 'trade', 'Subjects adopting the rulers\' language and ways (moving into the ruling people, with their ancestry).', T('{n} / century', { n: fmtPop(o.assimilation.rate * 100) }));
    return facts + condition + topic('outlook','Outlook',h) + (inst ? topic('institutions','Institutions',inst) : '');
  }
  // the ruling people's state skills (js/states-techs.js): held ones lit, the rest dimmed with what they need
  const tr = (k, v) => T(k, v);
  function institutionNeed(P, project, requirement) {
    if (requirement === 'settled') return tr('A settled state');
    const [kind, id] = requirement.split(':');
    if (kind === 'duration') {
      const years = Math.max(0, ST.FUTURE_STRONG_YEARS - ((P.strongSince?.[id] ?? S.t) - S.t));
      return tr('{x} at 80% for {n} more years', { x: S.TECH[id].n, n: Math.ceil(years) });
    }
    if (kind === 'strong' || (ST.informationIds.includes(project) && ST.HEAD[requirement])) {
      const key = id || requirement;
      return tr('{x} at {now}% of {need}% required', { x: S.TECH[key].n, now: Math.floor(100 * ST.effectiveInst(P, key)), need: id ? 80 : 50 });
    }
    return S.TECH[requirement].n;
  }
  function researchHTML(P, R, own) {
    if (!own || !ST.canResearch(P, R)) return '';
    const id = P.policy.research, options = ST.informationIds.filter(k => (P.inst?.[k] || 0) < 1);
    if (!options.length) return '';
    const choices = options.map(k => '<option value="' + k + '"' + (k === id ? ' selected' : '') + '>' + esc(S.TECH[k].n) + '</option>').join('');
    let status = '';
    if (id) {
      const source = ST.researchSource(P, id, R), effort = ST.institutionEffort(P);
      if (!source) {
        const blocked = S.TECH[id].req(R), progress = P.researchWork?.[id] || 0;
        const threshold = (S.TECH[id].knowledge || 0) * S.KNOW_IND;
        if (ST.needsFoundations(R, id)) {
          status = tr('Foundational research (knowledge {p} of {goal}, about {y} funded years left)', { p: Math.floor(R.know), goal: threshold, y: Math.ceil((threshold - R.know) / ST.researchKnowledgeRate(P)) });
        } else status = blocked || tr('Research {p}% complete, about {y} funded years left', { p: Math.floor(100 * progress), y: Math.ceil((1 - progress) * ST.discoveryYears(id) / Math.max(0.4, effort)) });
      } else {
        const missing = ST.implementationNeeds(P, id, R);
        const years = Math.ceil((1 - (P.inst?.[id] || 0)) * ST.buildYears(id) / (2 * effort));
        const head = ST.HEAD[id];
        status = missing.length ? missing.map(k => institutionNeed(P, id, k)).join(', ')
          : head && (P.led?.eff?.[head] ?? 1) < 0.5 ? tr('Deployment needs at least 50% funding for {h}.', { h: HEAD_N[head] })
          : tr(source === 'import' ? 'Adopting from a neighbour, about {y} funded years to full deployment' : 'Deploying at home, about {y} funded years to full deployment', { y: years });
      }
      if (!(P.treasury > 0)) status = SEQ(status, tr('Treasury empty'));
    }
    return '<div class="policy"><label>' + tr('Research priority') + '<select data-research><option value="">' + tr('No funded project') + '</option>' + choices + '</select></label></div>'
      + '<div class="small">' + tr('One project can draw up to {n}% of annual revenue for research or faster deployment.', { n: Math.round(100 * ST.projectCost) }) + '</div>'
      + (status ? '<div class="small">' + esc(status) + '</div>' : '');
  }
  function institutionsHTML(P) {
    if (typeof STATE_TECHS === 'undefined') return '';
    const R = S.deme(P.deme), own = P.id === E.playerId, inst = P.inst || {}, pur = P.pursue || {};
    const items = STATE_TECHS.map(T => {
      const l = inst[T.id] || 0, culture = R && R.techs.level(T.id) >= 0.5, off = pur[T.id] === false;
      const st = l >= 0.5 ? 'on' : l > 0 ? 'build' : culture ? 'av' : 'lock';
      const missing = ST.implementationNeeds(P, T.id, R).map(id => institutionNeed(P, T.id, id));
      const automationGain = T.id === 'automation' ? ST.wealthProd(P, { ...P.fx, auto: 1 }) / ST.wealthProd(P, { ...P.fx, auto: 0 }) - 1 : 0;
      const tip = '<div class="h">' + DETAILS(T.ic + ' ' + T.n, l > 0.01 && Math.round(l * 100) + '%') + '</div><div>' + T.d + '</div>'
        + (automationGain ? '<div>' + tr('Full automation raises output per head here by {n}%.', { n: Math.round(automationGain * 100) }) + '</div>' : '')
        + (missing.length ? '<div class="m">' + LEAD(tr('To implement'), missing.join(', ')) + '</div>' : '')
        + '<div class="m">' + instCostText(T.id, P) + (l > 0 && l < 1 ? ' ' + tr('Being built.') : '') + (!culture && !l ? ' ' + tr('Unknown to your rulers: it can arrive from a trade partner or neighbour that runs it.') : '') + '</div>'
        + (own ? '<div class="m" style="color:#e8a33d">' + tr(off ? 'Abandoned — click to pursue it again' : 'Click to abandon it') + '</div>' : '');
      return '<span class="inst ' + st + (off ? ' off' : '') + '" data-inst="' + T.id + '" style="--lv:' + Math.round(l * 100) + '%" data-tip="' + esc(tip) + '">' + T.ic + '</span>';
    }).join('');
    const n = Object.values(inst).filter(v => v >= 0.5).length;
    return '<div class="lbl" data-tip="' + esc(tr('Salaried and garrisoned institutions draw on one budget head and make it dearer; customs, crafts and knowledge cost nothing to keep. An institution whose head is underfunded works at reduced effect, and decays below half.')) + '">' + tr('Institutions ({n} of {m} running) ⓘ', { n, m: STATE_TECHS.length }) + '</div><div class="insts">' + items + '</div>' + researchHTML(P, R, own);
  }
  const HEAD_N = trT({ army: 'the army budget', roads: 'the roads budget', granary: 'the granaries budget', admin: 'the administration budget', temples: 'the temples budget' });
  function instCostText(id, P) {
    const c = ST.instCost(id);
    if (!c.head) return tr('Costs nothing to keep: a custom, craft or body of knowledge.');
    const eff = P.led ? P.led.eff[c.head] : 1;
    return tr('Paid from {h}: makes it {x}% dearer when fully built.', { h: HEAD_N[c.head], x: Math.round(c.load * 100) }) + (eff < 0.99 && (P.inst || {})[id] ? ' ' + tr('Underfunded: working at {x}%.', { x: Math.round(eff * 100) }) : '');
  }
  const customHint = P => T('Customary dues: about {x} ⓘ', { x: '<b>' + pct(P.custom != null ? P.custom : P.policy.tax) + '</b>' });
  function policyHTML(P, own) {
    const pol = P.policy, dis = own ? '' : 'disabled';
    let h = own ? '' : '<div class="small">' + T('Set by its own rulers.') + '</div>';
    h += `<div class="lbl" data-tip="${esc(T('Policies set conditions; rulers, officials and subjects respond. Nothing here orders a war, a conquest or a migration.'))}">${T('Extraction ⓘ')}</div><div class="policy"><label data-tip="Share of the legible harvest, and of the industrial product, taken as tax, corvée and tribute.">Tax rate <input type="range" id="stTax" min="0.05" max="0.45" step="0.01" value="${pol.tax}" ${dis}><span id="stTaxV">${pct(pol.tax)}</span></label></div>
      <div class="small" id="stTaxHint" data-tip="${esc(T('People accept what they are used to. Demands above custom cost legitimacy and drive flight until custom slowly catches up. Only the surplus above subsistence can be taken.'))}">${customHint(P)}</div>`;
    h += '<div class="lbl">Budget (shares of revenue)</div><div class="policy">' + Object.entries(BUD).map(([k, [n, d]]) => `<label data-tip="${esc(d)}">${n} <input type="range" min="0" max="1" step="0.01" data-bud="${k}" value="${pol.budget[k].toFixed(2)}" ${dis}><span data-budv="${k}">${pct(pol.budget[k])}</span></label>`).join('') + '</div>';
    const budget = topic('budget', 'Tax & budget', h);
    h = '';
    for (const [k, opts] of Object.entries(POL)) {
      const label = { frontier: 'Frontier stance', religion: 'Religion', subjects: 'Subject peoples', succession: 'Succession law' }[k];
      if (k === 'religion' && S.scenario === '1950' && ST.faiths) {
        const buttons = Object.entries(ST.faiths.arrangements).map(([value,[label]]) =>
          `<button data-pk="faithPolicy" data-pv="${value}" class="${pol.faithPolicy === value ? 'on' : ''}" ${dis}>${T(label)}</button>`);
        h += topic(k, 'Religious policy', `<div class="stopts">${buttons.join('')}</div>`);
        continue;
      }
      if (k === 'succession' && ST.civic(P)) {
        h += topic(k, label, '<div class="small">' + T('Elective office') + '</div>');
        continue;
      }
      h += topic(k, label, `<div class="stopts">${Object.entries(opts).map(([v, [n, d]]) => `<button data-pk="${k}" data-pv="${v}" class="${pol[k] === v ? 'on' : ''}" data-tip="${esc(d)}" ${dis}>${n}</button>`).join('')}</div><div class="small" data-pd="${k}">${opts[pol[k]][1]}</div>`);
    }
    return budget + h + topic('ledger', 'Revenue ledger', '<div id="stLedger"></div>');
  }
  function wirePolicy(P, own) {
    if (!own) return;
    const tax = $('stTax');
    tax.oninput = () => { ST.setPolicy(P.id, { tax: +tax.value }); $('stTaxV').textContent = pct(+tax.value); };
    document.querySelectorAll('#stBody [data-bud]').forEach(s => s.oninput = () => { ST.setPolicy(P.id, { budget: { [s.dataset.bud]: +s.value } }); syncPolicy(P, own, s); });
    document.querySelectorAll('#stBody [data-pk]').forEach(b => b.onclick = () => { ST.setPolicy(P.id, { [b.dataset.pk]: b.dataset.pv }); syncPolicy(P, own); });
  }
  function syncPolicy(P, own, active) {
    const pol = P.policy;
    const tax = $('stTax'); if (!tax) return;
    if (document.activeElement !== tax) tax.value = pol.tax;
    $('stTaxV').textContent = pct(pol.tax);
    $('stTaxHint').innerHTML = customHint(P);
    { const lg = $('stLedger'); if (lg && setHTML(lg, ledgerHTML(P) || `<div class="small">${T('No accounts recorded yet.')}</div>`)) trDom(lg); }
    document.querySelectorAll('#stBody [data-bud]').forEach(s => { if (s !== active && document.activeElement !== s) s.value = pol.budget[s.dataset.bud].toFixed(2); });
    document.querySelectorAll('#stBody [data-budv]').forEach(s => s.textContent = pct(pol.budget[s.dataset.budv]));
    document.querySelectorAll('#stBody [data-pk]').forEach(b => {
      const selected = pol[b.dataset.pk] === b.dataset.pv;
      b.classList.toggle('on', selected); b.setAttribute('aria-pressed', String(selected));
    });
    document.querySelectorAll('#stBody [data-pd]').forEach(d => d.textContent = POL[d.dataset.pd][pol[d.dataset.pd]][1]);
  }
  // the budget as a ledger: where revenue comes from, what each budget head is given, what its institutions cost it, what it buys
  function ledgerHTML(P) {
    const I = P.income, L = P.led; if (!I || !L) return '';
    const rows = [['land', 'Land tax'], ['industry', 'Industry tax'], ['herds', 'Herd tax'], ['trade', 'Trade & tolls'], ['tribute', 'Tribute received'], ['raids', 'Plunder'], ['vassal', 'Tribute to the overlord'], ['paid', 'Gifts to the nomads'], ['raided', 'Lost to raiders'], ['walls', 'Frontier walls']];
    const gross = Math.max(1, I.land + (I.industry || 0) + I.herds + I.trade + I.tribute + I.raids);
    let h = '<div class="lbl" data-tip="' + esc(T('Revenue is split by the budget shares above. Each head is measured against a standard establishment (×1.0 = an ordinary state spending the usual share). Institutions paid from a head make it dearer, so the same money buys less of the basics; below 60% of what they need they work at reduced effect.')) + '">' + T('Ledger ⓘ') + '</div><table class="sttab led">';
    for (const [k, n] of rows) if (Math.abs(I[k]) > 0.004 * gross) h += `<tr><td>${T(n)}</td><td class="r">${I[k] < 0 ? '−' : ''}${Math.round(Math.abs(I[k]) / gross * 100)}%</td></tr>`;
    h += `<tr class="sum"><td>${T('Revenue to spend')}</td><td class="r">${Math.round(P.revenue / gross * 100)}%</td></tr></table>`;
    h += `<div class="small">${T('Fiscal strength ×{x}: revenue per head against an ordinary state.', { x: P.fc.toFixed(2) })} ${T('Treasury {n} yrs', { n: (P.treasury || 0).toFixed(1) })}</div>`;
    const BUY = {
      army: () => T('{n} soldiers', { n: fmtPop(P.army) }) + ((P.milMat || 1) > 1.01 ? ', ' + T('matériel ×{x}', { x: P.milMat.toFixed(2) }) : ''), roads: () => T('roads {x}', { x: pct(P.roads) }), granary: () => T('{n} yrs of grain', { n: P.granary.toFixed(1) }),
      admin: () => T('bureaucracy {x}, ~{n} officials', { x: pct(P.bureau), n: fmtPop(P.pop * 0.003 * P.bureau) }), temples: () => T('rites worth {x} legitimacy', { x: '+' + Math.round(((P.legParts || {}).temples || 0) * 100) }),
    };
    h += `<table class="sttab led"><tr><th>${T('Budget head')}</th><th class="r" data-tip="${esc(T('Funding against a standard establishment.'))}">${T('Funding')}</th><th class="r" data-tip="${esc(T('How much dearer its institutions make this head.'))}">${T('Cost')}</th><th class="r" data-tip="${esc(T('How well the institutions paid from this head are working.'))}">${T('Works at')}</th><th>${T('Buys')}</th></tr>`;
    for (const k of ['army', 'roads', 'granary', 'admin', 'temples']) {
      const names = typeof STATE_TECHS === 'undefined' ? [] : STATE_TECHS.filter(x => ST.HEAD[x.id] === k && (P.inst || {})[x.id] > 0.05).map(x => x.ic + ' ' + x.n + ' +' + Math.round(ST.INST_LOAD[x.id] * P.inst[x.id] * 100) + '%');
      h += `<tr><td>${BUD[k][0]}</td><td class="r ${L.F[k] < 0.6 ? 'bad' : ''}">×${L.F[k].toFixed(2)}</td><td class="r" ${names.length ? `data-tip="${esc(names.join('<br>'))}"` : ''}>${L.load[k] > 0.01 ? '×' + (1 + L.load[k]).toFixed(2) : '–'}</td><td class="r ${L.eff[k] < 0.6 ? 'bad' : ''}">${L.load[k] > 0.01 ? pct(L.eff[k]) : '–'}</td><td class="m">${BUY[k]()}</td></tr>`;
    }
    h += '</table>';
    { const drag = ST.milDrag ? ST.milDrag(P) : 1, dr = P.drafted || 0; // the military burden: men taken from work, and an army budget that starves growth
      if (dr > 0.004 || drag < 0.995) h += `<div class="small${drag < 0.9 ? ' bad' : ''}" data-tip="${esc(T('Soldiers are taken from work, so a large army costs output and living standards. An army budget above 30% also takes engineers, steel and capital from the civilian economy and slows the growth of productivity, as in the Soviet Union. In an industrial state the army share of the industry tax is lost to living standards: guns, not butter.'))}">${T('Military burden: {w} of the workforce under arms; productivity growth ×{g}', { w: (dr * 100).toFixed(1) + '%', g: drag.toFixed(2) })}</div>`; }
    h += meter(T('State control'), P.control || 0, 'coh', T('Share of the taxable surplus the state both sees (legibility) and collects (compliance). Scribes, census, roads and open grain land raise what it sees; coin, garrisons and legitimacy raise what it collects; elites, evasion and autonomy lower it.'), DETAILS(pct(P.control || 0), T('legibility {x}', { x: pct(P.legMean) }))) + chips(P.ctlParts, true);
    return h;
  }
  function subjectsHTML(P) {
    const R = S.deme(P.deme);
    const rows = Object.entries(P.comp).map(([k, v]) => ({ d: S.deme(+k), v })).filter(x => x.d && x.v > 0.005 * P.pop).sort((a, b) => b.v - a.v).slice(0, 8);
    const asmOf = id => { let s = 0, n = 0; for (const c of P.cl) if (F.dom[c] === id) { s += F.assim[c] * F.pop[c]; n += F.pop[c]; } return n ? s / n : 0; };
    let h = '<div class="lbl">Peoples of the realm</div><table class="sttab"><tr><th></th><th>People</th><th>Share</th><th>Faith</th><th data-tip="Integration into the rulers\' language, law and elite">Integr.</th></tr>';
    for (const { d, v } of rows) {
      const language = typeof HistoryIdentity !== 'undefined' && HistoryIdentity.languageOf(d, T);
      const B = d.belief && Bio.BELIEFS[d.belief];
      h += `<tr class="${d.id === P.deme ? 'ruling' : ''}"><td><span class="sw mini" style="background:${S.lin(d.lineage).color}"></span></td><td>${esc(d.name)}${language ? '<br><span class="m">' + esc(T(language)) + '</span>' : ''}${d.id === P.deme ? ' <span class="m">' + T('rulers') + '</span>' : d.lineage !== P.lineage ? ' <span class="m">' + T('other lineage') + '</span>' : ''}</td><td>${pct(v / P.pop)}</td><td title="${B ? esc(B.n) : 'none'}">${B ? B.ic : '·'}</td><td>${d.id === P.deme ? '—' : pct(asmOf(d.id))}</td></tr>`;
    }
    h += '</table>';
    const fz = Object.entries(P.faith || {}).filter(([k, v]) => v > 0.02 * P.pop).sort((a, b) => b[1] - a[1]);
    if (P.histLanguages?.length) h += '<div class="small">' + LEAD(T('Languages at the start'), P.histLanguages.map(n => esc(T(n))).join(', ')) + '</div>';
    if (fz.length) h += '<div class="small">' + T('Faiths:') + ' ' + SEQ(fz.map(([k, v]) => (Bio.BELIEFS[k] ? Bio.BELIEFS[k].ic + ' ' + Bio.BELIEFS[k].n : T('no organised faith')) + ' ' + pct(v / P.pop))) + '</div>';
    let legible = 0; for (const c of P.cl) if (F.leg[c] > 0.4) legible += F.pop[c];
    h += `<div class="lbl">Seeing like a state</div><div class="stats">
      <div data-tip="People living on land the state can see and tax well (legibility > 40%)"><span>In the legible core</span><span>${pct(legible / Math.max(1, P.pop))}</span></div>
      <div data-tip="Mean tax actually felt by subjects"><span>Burden felt</span><span>${pct(P.burdenMean)}</span></div>
      <div data-tip="People who slipped away to the hills, forests or beyond the borders (last century, decaying)"><span>Fled</span><span>${fmtPop(P.fled)}</span></div>
      <div data-tip="Captives and deportees brought in from the periphery"><span>Captives</span><span>${fmtPop(P.captives)}</span></div>
      <div data-tip="Subjects who adopted the rulers' identity"><span>Assimilated</span><span>${fmtPop(P.assimilated)}</span></div>
      <div><span>Rulers' share</span><span>${pct(P.rulerShare || 0)}</span></div></div>`;
    h += '<div class="lbl">Fault lines</div>';
    for (const [k, v] of Object.entries(P.tension || {}).sort((a, b) => b[1] - a[1])) h += `<div class="stm"><div class="stml"><span>${FAULT[k] || xChip(k)}</span><b>${v.toFixed(2)}</b></div>${bar(v, 'war')}</div>`;
    h += '<div class="lbl">Provinces</div><table class="sttab"><tr><th>Seat</th><th>Cells</th><th>People</th><th>Legib.</th><th>Reach</th></tr>';
    const pr = P.seats.map((s, i) => ({ s, i, n: 0, p: 0, l: 0, r: 0, dm: {} }));
    for (const c of P.cl) { const x = pr[F.prov[c]]; if (!x) continue; x.n++; x.p += F.pop[c]; x.l += F.leg[c] * F.pop[c]; x.r += ST.reachF(F.dist[c], P.reach) * F.pop[c]; x.dm[F.dom[c]] = (x.dm[F.dom[c]] || 0) + F.pop[c]; }
    for (const x of pr.filter(x => x.n).sort((a, b) => b.p - a.p).slice(0, 10)) {
      const top = Object.entries(x.dm).sort((a, b) => b[1] - a[1])[0], d = top && S.deme(+top[0]);
      h += `<tr><td>${x.i === 0 ? '♛ ' : ''}${esc(zhN(x.s.name))}</td><td>${x.n}</td><td title="${d ? esc(d.name) : ''}">${fmtPop(x.p)}${d && d.id !== P.deme ? ' <span class="m">' + esc(d.name.split(' ').slice(-2).join(' ')) + '</span>' : ''}</td><td>${pct(x.l / Math.max(1, x.p))}</td><td>${pct(x.r / Math.max(1, x.p))}</td></tr>`;
    }
    return h + '</table>';
  }
  // ---- Relations: wars, treaties, tribute, trade, and (for your own state) acts of diplomacy bought with tradition points ----
  const DIP = trT({
    war: ['⚔ Declare war', 'Order the army across the border. Cheap where war was coming anyway; dear against a trade partner, a kindred people or a sworn peace (which also costs legitimacy).'],
    peace: ['🕊 Make peace', 'End the war now on the present lines. Dear while you are losing or the enemy is stronger; cheap once both sides are exhausted. A truce follows.'],
    pact: ['🤝 Pact of peace', 'A sworn peace for some generations: war between you becomes very unlikely. Dear with a stronger neighbour who has designs on you, or one of another faith or lineage.'],
    denounce: ['📜 Denounce the pact', 'Tear up the pact of peace. Costs a little legitimacy.'],
    trade: ['🐫 Trade treaty', 'Open a trade route by treaty, even where merchants would not have made one. Dear with distant states, lands like your own, and closed peoples.'],
    embargo: ['🚫 Embargo', 'Close your markets and roads to them for 200 years. Dearer the more the route is worth: your merchants resist.'],
    lift: ['🐫 Lift the embargo', 'Let merchants return.'],
    vassal: ['⛓ Demand tribute', 'Make them a vassal without a war. Needs clearly greater strength (×1.3), and costs more the stronger, more legitimate and larger they are.'],
    release: ['🕊 Release the vassal', 'Give up the tribute; a pact of peace follows.'],
    revolt: ['✊ Throw off the overlord', 'Stop paying tribute. Dear against a strong and legitimate overlord, who may answer with war.'],
  });
  // labels of the modules' acts (mod.ui.acts: { act: [label, tip] })
  const xAct = act => { for (const x of ST.ext.ui('acts')) if (x[act]) return x[act].map(s => T(s)); return [act, '']; };
  const pactYears = (a, b, k) => { const x = ST.pactOf(a, b); return x && x[k] != null && S.t > x[k] ? Math.round(S.t - x[k]) : 0; };
  function relTags(P, Q) {
    const tags = [];
    if (ST.atWar(P.id, Q.id)) tags.push('<span class="tag war">' + T('war') + '</span>');
    if (P.trade.some(t => t.id === Q.id)) tags.push('<span class="tag trade">' + T('trade') + '</span>');
    const pp = pactYears(P.id, Q.id, 'peace'), tr2 = pactYears(P.id, Q.id, 'truce'), em = pactYears(P.id, Q.id, 'embargo'), tt = pactYears(P.id, Q.id, 'trade');
    if (pp) tags.push(`<span class="tag trade" data-tip="${esc(T('A sworn peace: war between them is very unlikely.'))}">${T('pact {n} yrs', { n: pp })}</span>`);
    else if (tr2) tags.push(`<span class="tag" data-tip="${esc(T('A truce follows every peace.'))}">${T('truce {n} yrs', { n: tr2 })}</span>`);
    if (tt) tags.push(`<span class="tag trade">${T('trade treaty {n} yrs', { n: tt })}</span>`);
    if (em) tags.push(`<span class="tag war">${T('embargo {n} yrs', { n: em })}</span>`);
    if (P.overlord === Q.id) tags.push('<span class="tag">' + T('overlord') + '</span>'); if (Q.overlord === P.id) tags.push('<span class="tag">' + T('vassal') + '</span>');
    for (const x of ST.ext.ui('relTags')) { try { const s = x.fn(P, Q); if (s) tags.push(s); } catch (e) { console.error(e); } }
    if (Q.kind === 'nomad' && P.kind !== 'nomad') tags.push(`<span class="tag ${P.policy.frontier === 'tribute' ? 'trade' : 'war'}">${T(P.policy.frontier === 'tribute' ? 'paid tribute' : 'raiders')}</span>`);
    return tags.join(' ');
  }
  // strength of one state against another, readable at any ratio (×1846.58 says no more than ×100+)
  const fmtX = x => x >= 100 ? '100+' : x >= 10 ? String(Math.round(x)) : x.toFixed(x >= 3 ? 1 : 2);
  // how long a war has run: in months while the game runs month by month and the war is young
  const warAge = w => { const months = Math.round((w.start - S.t) * 12);
    return S.monthlySince != null && months < 12 ? T(months === 1 ? '1 month' : '{n} months', { n: months }) : T('{n} yrs', { n: Math.round(w.start - S.t) }); };
  const pairOf = (P, Q) => E.pairs && E.pairs.get(P.id < Q.id ? P.id + ':' + Q.id : Q.id + ':' + P.id);
  const warLine = (P, w) => { const sc = ST.sideOf(w, P.id) === 'a' ? w.score : -w.score;
    return `<div class="warbar"><i style="left:${50 + Math.min(0, sc) * 50}%;width:${Math.abs(sc) * 50}%;background:${sc >= 0 ? '#7bd36a' : '#e8566b'}"></i></div>`; };
  // the acts of the Diplomacy page, by subject; acts of modules not named here fall under Influence
  const DIP_GROUPS = [['war', 'War & peace'], ['ally', 'Alliances'], ['trade', 'Trade'], ['rule', 'Overlords & subjects'], ['sway', 'Influence']];
  const DIP_OF = { war: 'war', peace: 'war', pact: 'war', denounce: 'war', 'memory.reconcile': 'war', 'alliances.partition': 'war', 'trade.blockade': 'war', 'trade.seize': 'war',
    trade: 'trade', embargo: 'trade', lift: 'trade',
    vassal: 'rule', release: 'rule', revolt: 'rule', 'alliances.integrate': 'rule', 'alliances.tighten': 'rule', 'alliances.loosen': 'rule', 'govern.impose': 'rule', 'satellites.unite': 'rule', 'houses.unite': 'rule', 'houses.claim': 'rule' };
  const dipGroup = act => DIP_OF[act] || (/^alliances\./.test(act) ? 'ally' : 'sway');
  // Diplomacy: the state you lead and the state you selected (on the map, in Relations or in the polity table): where you
  // stand, what drives war between you, and every act of state you could buy towards them, by subject
  function dipPageHTML(me, Q) {
    const pr = pairOf(me, Q), n = pr ? pr.n : 0, ratio = ST.strength(me) / Math.max(1, ST.strength(Q)), w = ST.atWar(me.id, Q.id);
    const tags = relTags(me, Q);
    let h = `<div class="lbl">${T('{p} and {q}', { p: esc(me.name), q: esc(Q.name) })}</div>`;
    h += `<div class="dipsum">${tags || `<span class="m">${T('No treaty, trade or war between you.')}</span>`}</div>`;
    h += `<div class="small">${SEQ(n ? T('a shared border') : T('{n}° apart, no shared border', { n: Math.round(ST.d2deg(me.cap, Q.cap)) }),
      ratio >= 1 ? T('you are ×{x} as strong', { x: fmtX(ratio) }) : T('they are ×{x} as strong', { x: fmtX(1 / ratio) }), KIND[Q.kind] + ' ' + fmtPop(Q.pop))}</div>`;
    if (w) { const sc = ST.sideOf(w, me.id) === 'a' ? w.score : -w.score;
      h += `<div class="small">⚔ ${DETAILS(T('At war'), warAge(w), T(sc > 0.15 ? 'winning' : sc < -0.15 ? 'losing' : 'stalemate'))}</div>` + warLine(me, w); }
    if (n) {
      const w1 = ST.warPressure(me, Q, n), w2 = ST.warPressure(Q, me, n);
      h += `<div class="m">${T('Your designs on them: {x} per century', { x: pct(1 - Math.exp(-w1.p * 10)) })}</div>` + chips(w1.parts, true);
      h += `<div class="m">${T('Their designs on you: {x} per century', { x: pct(1 - Math.exp(-w2.p * 10)) })}</div>` + chips(w2.parts, true);
    }
    // acts: ready ones as buttons, those waiting only for your envoys greyed under one notice, the rest folded away with their reasons
    const plans = ST.dipPlans(me, Q), away = me.dipT != null && me.dipT - S.t < 15;
    const cool = away ? T('your envoys set out {n} years ago; they need {m} more', { n: Math.round(me.dipT - S.t), m: Math.ceil(15 - (me.dipT - S.t)) }) : null;
    const have = sc(), dm = S.deme(S.trackedId), goal = dm && dm.stGoal ? dm.stGoal.key : null;
    h += `<div class="lbl" data-tip="${esc(T('Wars, trade and treaties follow from conditions: borders, strength, faith, trade ties, temperament. With statecraft you can also force or break a relation; the price rises the further the act runs against those conditions. Envoys need 15 years between acts.'))}">${T('Acts of state ⓘ')}</div>`
      + `<div class="small">${T('Your state has {m} statecraft.', { m: have.toFixed(1) })}</div>` + meansHTML();
    // one line per act; an act you cannot yet afford offers to save towards it (the cap on banked points rises meanwhile)
    const actBtn = (a, lb, wait) => `<div class="stact"><button ${wait ? 'disabled' : `data-dip="${a.act}" data-q="${Q.id}"`} class="pri2" ${have < a.cost ? 'disabled' : ''} data-tip="${esc(lb[1])}">${DETAILS(lb[0], T('{n} statecraft', { n: a.cost }))}</button>`
      + (have < a.cost ? ` <button data-goal="${a.key}" data-cost="${a.cost}" class="mini${goal === a.key ? ' on' : ''}" data-tip="${esc(T('Save towards it'))}">${goal === a.key ? T('Saving ✓') : T('Save up')}</button>` : '') + '</div>';
    if (cool) h += `<div class="small dipwait">⏳ ${esc(cool)}</div>`;
    const blocked = [];
    for (const [g, title] of DIP_GROUPS) {
      const here = plans.filter(a => dipGroup(a.act) === g); let b = '';
      for (const a of here) {
        const lb = DIP[a.act] || xAct(a.act);
        if (a.reason && a.reason !== cool) { blocked.push([lb[0], a.reason]); continue; }
        b += actBtn(a, lb, !!a.reason);
      }
      if (b) h += `<div class="dipgrp"><div class="diph">${T(title)}</div>${b}</div>`;
    }
    if (!plans.length) h += `<div class="small">${T('No act of state is possible towards them.')}</div>`;
    else if (blocked.length) h += `<details class="dipno"><summary>${T('Not possible now ({n})', { n: blocked.length })}</summary>${blocked.map(([l, r]) => `<div class="small"><b>${l}</b> <span class="m">⛔ ${esc(r)}</span></div>`).join('')}</details>`;
    return h;
  }
  const FOR_SORT = [['risk', 'War risk'], ['border', 'Border length'], ['strength', 'Strength'], ['pop', 'Population'], ['name', 'Name']];
  const FOR_LIM = 8;
  // search and order above the Relations list: built once per page, so typing survives the list's refresh
  function forControls() {
    return `<div class="forctl"><input id="stFind" type="search" autocomplete="off" placeholder="${esc(T('Find any state…'))}" aria-label="${esc(T('Find any state'))}" value="${esc(ui.forQ || '')}">
      <label>${T('Order')} <select id="stForSort">${FOR_SORT.map(([k, l]) => `<option value="${k}" ${k === (ui.forSort || 'risk') ? 'selected' : ''}>${T(l)}</option>`).join('')}</select></label></div><div id="stForList"></div>`;
  }
  function wireForControls() {
    const f = $('stFind'), so = $('stForSort');
    if (f) { f.oninput = () => { ui.forQ = f.value; buildRealm(true); }; f.onkeydown = e => { e.stopPropagation(); if (e.key === 'Escape') { f.value = ''; ui.forQ = ''; buildRealm(true); } }; }
    if (so) so.onchange = () => { ui.forSort = so.value; buildRealm(true); };
  }
  function foreignHTML(P, own) {
    const me = ST.by(E.playerId), lead = !!me && me.died === null;
    let h = '';
    if (own) h += `<div class="small">${T('Relations follow from conditions. Select a state, here or on the map, to see what drives them and to act with statecraft.')}</div>`;
    else if (lead) h += `<div class="small">${T('Relations of {p}. Select a state for your own diplomacy with it.', { p: esc(P.name) })}</div>`;
    const row = (Q, extra) => {
      const ratio = ST.strength(P) / Math.max(1, ST.strength(Q)), you = lead && Q.id === me.id;
      return `<div class="strow" data-pid="${Q.id}" tabindex="0" role="button">${flagOf(Q, 18)} <b>${esc(Q.name)}</b>${you ? ` <span class="tag">${T('yours')}</span>` : ''} ${relTags(P, Q)}${lead && !you ? '<span class="dgo" aria-hidden="true">›</span>' : ''}
        <div class="m">${SEQ(KIND[Q.kind], fmtPop(Q.pop), T('strength ×{x}', { x: fmtX(ratio) }), extra)}</div></div>`;
    };
    const more = (n, k) => n > FOR_LIM ? `<div class="stact"><button class="mini" data-forall="${k}">${ui.forAll === k ? T('Show fewer') : T('Show all {n}', { n })}</button></div>` : '';
    const cap = (list, k) => ui.forAll === k ? list : list.slice(0, FOR_LIM);
    // a search reaches every state in the world, near or far
    const q = (ui.forQ || '').trim().toLowerCase();
    if (q) {
      const hits = ST.alive().filter(Q => Q !== P && (Q.name.toLowerCase().includes(q))).sort((a, b) => b.pop - a.pop);
      h += `<div class="lbl">${T('States matching “{q}”', { q: esc(ui.forQ.trim()) })}</div>`;
      if (!hits.length) h += `<div class="small">${T('No living state by that name.')}</div>`;
      for (const Q of cap(hits, 'q')) { const pr = pairOf(P, Q); h += row(Q, pr ? T('neighbour') : T('{n}° away', { n: Math.round(ST.d2deg(P.cap, Q.cap)) })); }
      return h + more(hits.length, 'q');
    }
    const seen = new Set();
    const wars = ST.warsOf(P.id); // as a leader or a co-belligerent (w.sides)
    if (wars.length) {
      h += '<div class="lbl">Wars</div>';
      for (const w of wars) {
        const sa = ST.sideOf(w, P.id) === 'a', Q = ST.by(sa ? w.b : w.a); if (!Q || seen.has(Q.id)) continue; seen.add(Q.id); const sc = sa ? w.score : -w.score;
        h += row(Q, [warAge(w), T(sc > 0.15 ? 'winning' : sc < -0.15 ? 'losing' : 'stalemate')]) + warLine(P, w);
      }
    }
    const nbs = [];
    if (E.pairs) for (const { a, b, n } of E.pairs.values()) { if (a !== P.id && b !== P.id) continue; const Q = ST.by(a === P.id ? b : a); if (Q && Q.died === null && !seen.has(Q.id)) nbs.push({ Q, n, risk: 1 - Math.exp(-Math.max(ST.warPressure(P, Q, n).p, ST.warPressure(Q, P, n).p) * 10) }); }
    const by = { risk: (x, y) => y.risk - x.risk, border: (x, y) => y.n - x.n, strength: (x, y) => ST.strength(y.Q) - ST.strength(x.Q), pop: (x, y) => y.Q.pop - x.Q.pop, name: (x, y) => x.Q.name.localeCompare(y.Q.name) }[ui.forSort || 'risk'] || ((x, y) => y.risk - x.risk);
    h += `<div class="lbl">${nbs.length > FOR_LIM ? T('Neighbours ({n})', { n: nbs.length }) : T('Neighbours')}</div>`;
    if (!nbs.length && !wars.length) h += '<div class="small">No state shares a border with this one.</div>';
    nbs.sort((x, y) => by(x, y) || y.Q.pop - x.Q.pop);
    for (const x of nbs) seen.add(x.Q.id);
    for (const { Q, risk } of cap(nbs, 'nb')) h += row(Q, T('war risk {y}/century', { y: pct(risk) }));
    h += more(nbs.length, 'nb');
    const partners = P.trade.map(t => ({ t, Q: ST.by(t.id) })).filter(x => x.Q && !seen.has(x.Q.id)).sort((x, y) => y.t.v - x.t.v);
    if (partners.length) {
      h += `<div class="lbl">${T('Trading partners')}</div>`;
      for (const { t, Q } of cap(partners, 'tr')) { seen.add(Q.id); const parts = [t.res && T('supplies {r}', { r: T(t.res) }), T('intensity {x}', { x: pct(clamp(t.v * 2, 0, 1)) }), t.pact && T('by treaty')].filter(Boolean);
        parts[0] = (t.sea ? '⛵' : '🐫') + ' ' + parts[0]; h += row(Q, parts); }
      h += more(partners.length, 'tr');
    }
    // other states within sight: possible partners for a treaty
    const far = ST.alive().filter(Q => Q !== P && !seen.has(Q.id)).map(Q => ({ Q, d: ST.d2deg(P.cap, Q.cap) })).filter(x => x.d < 60).sort((x, y) => x.d - y.d).slice(0, own ? 6 : 0);
    if (far.length) { h += '<div class="lbl">Other states nearby</div>'; for (const { Q, d } of far) h += row(Q, T('{n}° away', { n: Math.round(d) })); }
    if ((P.imports && P.imports.length) || (P.lack && P.lack.length)) {
      h += '<div class="lbl">Imports</div>';
      const IC = { metal: '⛏ Metal', timber: '🪵 Timber', horses: '🐎 Horses' };
      for (const im of P.imports || []) h += `<div class="small">${T(im.pid ? '{r} from {p}' : '{r} from {p} — a resource frontier under your pressure', { r: T(IC[im.res]), p: esc(im.pid ? im.from : im.from) })}</div>`;
      for (const r of P.lack || []) h += `<div class="small bad">${T('{r}: none within reach', { r: T(IC[r]) })}</div>`;
    }
    return h;
  }
  // prices of acts of state scale with the led state's income of statecraft (ST.means)
  function meansHTML() {
    const m = ST.means ? ST.means() : 1; if (m <= 1.01) return '';
    return `<div class="small m" data-tip="${esc(T('A state whose subjects\' ideas come fast can raise more men, ships and envoys, so each act of state costs it more statecraft. Prices are ×1 up to {r} statecraft per 1,000 years.', { r: ST.MEANS_REF }))}">${T('Prices ×{x} for your state\'s means ({r} statecraft per 1,000 years) ⓘ', { x: m.toFixed(2), r: Math.round(ST.meansRate ? ST.meansRate() : 0).toLocaleString() })}</div>`;
  }
  // ---- Expansion: the drive, ages of expansion, colonial ventures and expeditions bought with tradition points ----
  // where a destination is, told apart from its neighbours: the nearest town, else its people; the region; and how far and
  // which way from your capital
  const COMPASS = trT(['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west']);
  function whereLabel(P, c) {
    let best = null, bd = 3.2;
    for (const p of S.places) { if (p.ruined || p.c == null || F.own[p.c] === P.id) continue; const dd = ST.d2deg(p.c, c); if (dd < bd) { bd = dd; best = p; } }
    const d = S.deme(F.dom[c]);
    const dl = W.lat[c] - W.lat[P.cap], dn = ((W.lon[c] - W.lon[P.cap] + 540) % 360 - 180) * Math.cos((W.lat[c] + W.lat[P.cap]) * Math.PI / 360);
    const dir = COMPASS[(Math.round(Math.atan2(dn, dl) / (Math.PI / 4)) + 8) % 8], km = Math.round(ST.d2deg(P.cap, c) * 111 / 10) * 10;
    return { name: best ? T('near {c}', { c: zhN(best.name) }) : d ? d.name : T(W.REGIONS[W.region[c]]), reg: T(W.REGIONS[W.region[c]]), far: T('{d} km {b} of your capital', { d: km.toLocaleString(), b: dir }) };
  }
  function expRow(P, pln, own, picked) {
    const c = pln.c, wl = whereLabel(P, c), reg = DETAILS(wl.name, wl.reg !== wl.name && wl.reg), d = S.deme(F.dom[c]);
    const how = pln.reason && !pln.cells.length ? '' : pln.blue ? T('{n}° of open ocean', { n: Math.round(pln.sea) }) : pln.sea > 0 ? T('{s} cells by sea, {l} overland', { s: Math.round(pln.sea), l: pln.land.toFixed(1) }) : T('{l} overland', { l: pln.land.toFixed(1) });
    let h = `<div class="strow exprow">${picked ? '🎯' : pln.sea > 0 ? '⛵' : '🚩'} <b>${esc(reg)}</b> <button class="mini" data-fly="${c}">◎</button>${picked ? ` <button class="mini" data-unpick="1">✕</button>` : ''}
      <div class="m">${SEQ(esc(wl.far), how, pln.cells.length && [T('{n} cells, {p} people', { n: pln.cells.length, p: fmtPop(pln.people) }), d && wl.name !== d.name && esc(d.name)])}</div>`;
    if (!pln.cells.length) return h + `<div class="m">⛔ ${esc(pln.reason || '')}</div></div>`;
    if (own) h += tpButton(`data-exp="${c}"`, T(pln.sea > 0 ? '⛵ Found a colony' : '🚩 Send an expedition'), pln.cost, pln.key, pln.reason, T('Statecraft outfits soldiers and settlers well enough that they arrive and hold the land. Left to itself a venture like this succeeds about {p}% of the time.', { p: Math.round(pln.chance * 100) }))
      + chips(pln.parts, true, ['distance']);
    return h + '</div>';
  }
  function expansionHTML(P, own) {
    const o = ST.outlook(P), nomad = P.kind === 'nomad';
    let h = meter('Expansion drive', o.expansion.v, 'trade', 'How hard the frontier pushes outwards into land worth taxing.') + chips(o.expansion.parts, true);
    // ages of expansion
    const ep = ST.eraPlan(P);
    h += '<div class="lbl" data-tip="' + esc(T('Now and then everything lines up (a solid elite, an able ruler, victories, a full treasury, crowded land) and a state turns outward for a few generations: stronger expansion, likelier wars, larger armies, more ventures. It ends with a weak heir, a defeat, a crisis or time, and what it took may not hold.')) + '">' + T('Ages of expansion ⓘ') + '</div>';
    if (P.era) h += `<div class="small">🚩 ${T('Under way since {t}; about {n} years left unless a crisis ends it.', { t: when(P.era.from), n: Math.max(0, Math.round(S.t - P.era.until)) })}</div>`;
    else h += `<div class="small">${T('Chance that one begins on its own: {x} per century.', { x: pct(ep.rate) })}</div>`;
    h += chips(ep.parts, false);
    if (!P.era && ep.effect) { const x = ep.effect;
      h += `<div class="small" data-tip="${esc(T('A proclamation rallies the elite for 40 years (asabiyya rises towards 60%) and multiplies the drive ×1.7. Land taken at the border follows the drive, the value of the land and the reach of your roads, as in ordinary expansion.'))}">${T('If proclaimed: about {g} provinces at the border over {y} years, against {b} without it (drive ×{a} → ×{e}, asabiyya {s} → ~{t}) ⓘ', { g: x.gain.toFixed(1), y: x.yrs, b: x.base.toFixed(1), a: x.eNow.toFixed(2), e: x.eEra.toFixed(2), s: pct(P.asab), t: pct(x.asab) })}</div>`;
      if (own) h += chips({ effect: ep.effF, means: ep.meansF }, true, null, trT({ effect: 'land it would win', means: 'your people\'s means' }));
    }
    if (own && !P.era) h += tpButton('data-era="1"', T('🚩 Proclaim an age of expansion'), ep.cost, ep.key, ep.reason, T('Rally the court and the army for 60–100 years of expansion. Cheap when conditions already favour it, dear when they do not; cheaper when it could win little land, dearer when it would win much.'));
    if ((P.eras || []).length) h += `<div class="small m">${T('Earlier ages: {l}', { l: P.eras.slice(-4).map(e => when(e[0]) + '–' + when(e[1])).join(', ') })}</div>`;
    if (nomad) return h;
    // ventures
    const sr = ST.seaRange(P), br = ST.blueRange(P), vr = P.ventureRate || 0;
    h += '<div class="lbl" data-tip="' + esc(T('Land next to the border is annexed by ordinary expansion. Expeditions go further: overland through stateless country or by sea to another shore. States send them on their own, the more so with settler colonies, harbours, ocean-going ships and chartered companies; some are lost.')) + '">' + T('Expeditions & colonies ⓘ') + '</div>';
    h += `<div class="small">${T('Ventures set out on their own: about {x} per century.', { x: pct(1 - Math.exp(-vr)) })} ${sr ? (br ? T('Ships carry settlers {n} cells from shore to shore, and across {m}° of open ocean.', { n: Math.round(sr), m: Math.round(br) }) : T('Ships carry settlers {n} cells from shore to shore.', { n: Math.round(sr) })) : T('Your rulers have no sea-going ships.')}${P.colonies ? ' ' + T('Colonies founded: {n}.', { n: P.colonies }) : ''}</div>`;
    if (own) h += `<div class="small">${T('Tradition points can send one that arrives. The price rises with distance and sea, with the people living there, with thin country, with a state that has little drive of its own and one already overextended, with the size of your realm and with every venture of the last 150 years.')} ${T('Recent ventures: {n}.', { n: ST.recentVentures(P) })}</div>` + meansHTML();
    // targets: one picked on the map, then the most promising
    const now = performance.now();
    if (!ui.expCache || ui.expCache.id !== P.id || now - ui.expCache.t > 2500) ui.expCache = { id: P.id, t: now, list: ST.expTargets(P, false).slice(0, 5).map(x => x.c) };
    if (own) h += `<div class="stact"><button data-pickexp="1" class="${ui.pickExp ? 'on' : ''}">🎯 ${T(ui.pickExp ? 'Click a place on the map… (cancel)' : 'Pick a place on the map')}</button></div>`;
    if (own && ui.expPick != null) h += expRow(P, ST.expeditionPlan(P, ui.expPick), own, true);
    if (!ui.expCache.list.length) h += `<div class="small">${T('No suitable unclaimed land within reach of your roads and ships.')}</div>`;
    for (const c of ui.expCache.list) if (c !== ui.expPick) h += expRow(P, ST.expeditionPlan(P, c), own, false);
    return h;
  }
  const SW = Object.values(ST.TINCT), MAPC = ['#c0392b', '#e67e22', '#e8b82e', '#9bc53d', '#2e8b57', '#1abc9c', '#3498db', '#2c5fa8', '#8e44ad', '#d35496', '#a0522d', '#7f8c8d'];
  function symbolsHTML(P, own) {
    const fl = P.flag, dis = own ? '' : 'disabled';
    const design = typeof HistoryIdentity !== 'undefined' && HistoryIdentity.designs[fl.div];
    const division = design ? T(design.label) : DIV_N[fl.div];
    let h = `<div class="flagbig">${flagSVG(fl, 150)}</div>`;
    if (!own) return h + `<div class="small">${fl.ch ? T('{d}, charged with a {c}.', { d: division, c: ZH() ? CH_N[fl.ch] : CH_N[fl.ch].toLowerCase() }) : esc(division) + (ZH() ? '' : '.')}</div>`;
    h = `<div class="lbl">${T('Name')}</div>
      <label class="edrow" data-tip="${esc(T('The short name. The title follows the kind of state: a kingdom, an empire, a confederation.'))}">${T('Name')} <input id="stNm" type="text" maxlength="28" value="${esc(P.base || '')}"></label>
      <label class="edrow" data-tip="${esc(T('Optional: a full style used exactly as written, whatever the state becomes. Leave empty to keep the title.'))}">${T('Full style')} <input id="stFull" type="text" maxlength="44" value="${esc(P.customName || '')}" placeholder="${esc(P.customName ? '' : P.name)}"></label>
      <div class="stact"><button id="stNmSave" class="pri2">${T('Rename')}</button> <span class="m">${T('Now: {p}', { p: esc(P.name) })}</span></div>
      <div class="lbl">${T('Flag')}</div>` + h;
    const sw = (k, cur) => `<div class="swrow">${SW.map(c => `<button class="swb ${c === cur ? 'on' : ''}" data-${k}="${c}" style="background:${c}" ${dis}></button>`).join('')}<input type="color" data-${k}c="1" value="${cur}" title="Any colour"></div>`;
    h += '<div class="lbl">Field colours</div>' + [0, 1, 2].map(i => `<div class="small">${['Main', 'Second', 'Third'][i]}</div>` + sw('f' + i, fl.f[i])).join('');
    h += '<div class="lbl">Division</div><div class="flaggrid">' + (design ? [fl.div, ...ST.DIVS] : ST.DIVS).map(dv => `<button data-div="${dv}" class="${fl.div === dv ? 'on' : ''}" data-tip="${esc(DIV_N[dv] || division)}">${flagSVG(Object.assign({}, fl, { div: dv, ch: '' }), 34)}</button>`).join('') + '</div>';
    const chargeInfo = ST.chargeOptions ? Object.fromEntries(ST.chargeOptions(P).map(o => [o.id, o])) : {};
    h += '<div class="lbl" data-tip="' + esc(T('New designs favour local habitats, lifeways and familiar technologies. Traditional and imported symbols remain available.')) + '">' + T('Emblem ⓘ') + '</div><div class="flaggrid">' + [''].concat(ST.CHARGES).map(c => {
      const info = chargeInfo[c], tip = c ? CH_N[c] + (info ? '. ' + (info.eligible ? info.reason : 'Not picked automatically here. ' + info.reason) : '') : 'No emblem';
      return `<button data-ch="${c}" class="${fl.ch === c ? 'on' : ''}" aria-label="${esc(c ? CH_N[c] : 'No emblem')}" data-tip="${esc(tip)}">${flagSVG(Object.assign({}, fl, { ch: c, div: 'plain' }), 34)}</button>`;
    }).join('') + '</div>';
    h += '<div class="lbl">Emblem colour</div>' + sw('cc', fl.cc);
    h += `<div class="lbl">Map colour</div><div class="swrow">${MAPC.map(c => `<button class="swb ${c === P.css ? 'on' : ''}" data-mc="${c}" style="background:${c}"></button>`).join('')}<input type="color" data-mcc="1" value="${P.css}" title="Any colour"></div>`;
    h += '<div class="stopts" style="grid-template-columns:1fr 1fr;margin-top:8px"><button id="flRand">🎲 New design</button><button id="flMatch">Field = map colour</button></div>';
    return h;
  }
  function wireSymbols(P, own) {
    if (!own) return;
    const body = $('stBody'), fl = () => P.flag, redo = () => { ui.symDirty = true; buildRealm(true); };
    { const sv = $('stNmSave'), go = () => { if (ST.rename(P.id, $('stNm').value, $('stFull').value)) { ui.labT = 0; redo(); } };
      if (sv) sv.onclick = go;
      for (const id of ['stNm', 'stFull']) { const el = $(id); if (el) el.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') go(); }; } }
    for (let i = 0; i < 3; i++) {
      body.querySelectorAll(`[data-f${i}]`).forEach(b => b.onclick = () => { const f = fl().f.slice(); f[i] = b.dataset['f' + i]; ST.setFlag(P.id, { f }); redo(); });
      const ci = body.querySelector(`[data-f${i}c]`); ci.onchange = () => { const f = fl().f.slice(); f[i] = ci.value; ST.setFlag(P.id, { f }); redo(); };
    }
    body.querySelectorAll('[data-div]').forEach(b => b.onclick = () => { ST.setFlag(P.id, { div: b.dataset.div }); redo(); });
    body.querySelectorAll('[data-ch]').forEach(b => b.onclick = () => { ST.setFlag(P.id, { ch: b.dataset.ch }); redo(); });
    body.querySelectorAll('[data-cc]').forEach(b => b.onclick = () => { ST.setFlag(P.id, { cc: b.dataset.cc }); redo(); });
    body.querySelector('[data-ccc]').onchange = e => { ST.setFlag(P.id, { cc: e.target.value }); redo(); };
    body.querySelectorAll('[data-mc]').forEach(b => b.onclick = () => { ST.setColor(P.id, b.dataset.mc); redo(); });
    body.querySelector('[data-mcc]').onchange = e => { ST.setColor(P.id, e.target.value); redo(); };
    $('flRand').onclick = () => { ST.setFlag(P.id, ST.genFlag(P, null)); redo(); };
    $('flMatch').onclick = () => { const f = fl().f.slice(); f[0] = P.css; ST.setFlag(P.id, { f }); redo(); };
  }
  function capitalDate(P, c) {
    if (!P.histAnnals) return T('Capital {c} (founded {t})', { c, t: when(P.born) });
    if (P.histId === 'United Kingdom') return T('Capital {c} (Great Britain formed in 1707, union with Ireland in 1801)', { c });
    return T('Capital {c} (simulation records from {t})', { c, t: when(P.histAnnals.t) });
  }
  function recordedRuler(P) {
    const r = P.histAnnals.ruler;
    if (!r) return T('Opening ruler unrecorded.');
    return T(r.since == null ? 'Opening officeholder: {r} (accession date unrecorded)' : 'Opening officeholder: {r} since {t}',
      { r: esc(zhR(r.name)), t: r.since == null ? '' : when(r.since) });
  }
  function annalsHTML(P) {
    let h = '<div class="lbl">' + T(ST.civic(P) ? 'Ruling houses and administrations' : 'Dynasties') + '</div>';
    for (const d of P.dynasties.slice().reverse()) {
      if (P.histAnnals && d === P.dynasties[0] && d.from >= P.histAnnals.t) {
        const a = P.histAnnals, house = a.dynasty;
        const label = house ? '<b>' + esc(zhN(house.name)) + '</b>' : T('Opening house or administration unrecorded');
        const date = house?.since == null ? T('records from {t}', { t: when(a.t) }) : T('since {t}', { t: when(house.since) });
        h += '<div class="small">' + DETAILS(label, date + (d.to != null ? ' – ' + when(d.to) : '')) + '</div>';
        continue;
      }
      h += `<div class="small"><b>${esc(zhN(d.name))}</b> ${when(d.from)} – ${d.to === null ? T('today') : when(d.to)} <span class="m">(${T(d.how)})</span></div>`;
    }
    if (P.histAnnals && HistoryAnnals.openingRuler(P)) h += '<div class="small">' + recordedRuler(P) + '</div>';
    else if (P.ruler) h += `<div class="small">${SEQ(T(ST.civic(P) ? 'In office: {r} since {t} ({n} officeholders)' : 'Reigning: {r} since {t} ({n} reigns so far)', { r: '<b>' + esc(zhR(P.ruler.name)) + '</b>', t: when(P.ruler.from), n: P.reigns }), P.ruler.age != null && ST.rulerAge && T(P.ruler.minor ? 'aged {a}, under a regency' : 'aged {a}', { a: Math.floor(ST.rulerAge(P.ruler)) }))}</div>`;
    if (P.parent) { const Q = ST.by(P.parent); if (Q) h += `<div class="small">${T('Born from {p}', { p: esc(Q.name) })}${P.why ? ' (' + (ORIGIN[P.why] || xChip(P.why)) + ')' : ''}</div>`; }
    h += '<div class="lbl">Annals</div><div class="stann">';
    for (const e of P.histAnnals ? HistoryAnnals.entries(P) : P.log.slice().reverse()) h += `<div class="ev"><span class="ic">${window.Icons?.eventSlot(e, '🏛') || ''}</span><span class="t">${e.period ? esc(T(e.period)) : when(e.t)}</span> ${esc(window.Icons?.eventText(e) ?? e.text)}</div>`;
    return h + '</div>';
  }
  function pickHTML() {
    const cand = ST.candidates(), d = S.deme(S.trackedId);
    let h = '<div class="lbl" data-tip="' + esc(T('Follow a state your people founded or rule. You shape its conditions (taxes, budget, frontier, faith, subjects, succession), never its wars.')) + '">' + T('Lead a state ⓘ') + '</div>';
    // states ruled by your other groups (split-offs, colonies, hybrids of the people you guide)
    const kin = d ? ST.kin().filter(P => !cand.includes(P)) : [];
    const kinHTML = () => {
      if (!kin.length) return '';
      let k = `<div class="lbl" data-tip="${esc(T('Your other groups rule these states. Leading one means you guide that group from now on, with its own tradition points.'))}">${T('States of your other groups ⓘ')}</div>`;
      for (const P of kin.slice(0, 12)) { const R = S.deme(P.deme);
        k += `<button class="stpick" data-id="${P.id}" data-tip="${esc(T('You would guide the {d} ({n} TP).', { d: R ? R.name : '?', n: R ? R.CP.toFixed(1) : '0' }))}">${flagOf(P, 24)}<span class="n">${esc(P.name)}<br><span class="m">${SEQ(KIND[P.kind], T('ruled by {d}', { d: esc(R ? R.name : '?') }))}</span></span><span class="p">${fmtPop(P.pop)}</span></button>`; }
      if (kin.length > 12) k += `<div class="small m">${T('…and {n} more.', { n: kin.length - 12 })}</div>`;
      return k;
    };
    if (!d) h += '<div class="small">' + T('Choose a population first.') + '</div>';
    else if (cand.length) {
      for (const P of cand) h += `<button class="stpick" data-id="${P.id}">${flagOf(P, 24)}<span class="n">${esc(P.name)}<br><span class="m">${SEQ(KIND[P.kind], P.histAnnals ? capitalDate(P, esc(zhN(P.capName))) : T('capital {c} (since {t})', { c: esc(zhN(P.capName)), t: when(P.born) }))}</span></span><span class="p">${fmtPop(P.pop)}</span></button>`;
      h += kinHTML();
    } else if (kin.length) {
      h += `<div class="small">${T('The group you guide, the {d}, rules no state, but {n} of your other groups do:', { d: esc(d.name), n: kin.length })}</div>` + kinHTML();
    } else {
      const lv = k => d.techs.level(k);
      h += `<div class="small" data-tip="${esc(T('Dense farming settlements form states more readily where a storable surplus, river routes and a productive hinterland support them. Nearby states spread institutions.'))}">${T('No state yet ⓘ')}</div>
        <div class="stats"><div><span>Towns</span><span>${pct(lv('protocities'))}</span></div><div><span>Writing</span><span>${pct(lv('writing'))}</span></div><div><span>Metallurgy</span><span>${pct(lv('metallurgy'))}</span></div><div><span>Statecraft</span><span>${pct(lv('states'))}</span></div></div>`;
      const fo = ST.formationOutlook ? ST.formationOutlook(d) : null;
      if (fo && fo.c >= 0) h += `<div class="small" data-tip="${esc(T('States breed states: a town near an existing state copies its kings, scribes and walls, and must, to resist it. The pull is strongest at its border and reaches further the more advanced it is.'))}">${DETAILS(fo.who && fo.near > 0.05
        ? T('{q} is near your best land: a state forms there ×{x} sooner ⓘ', { q: '<b>' + esc(fo.who.name) + '</b>', x: fo.f.toFixed(1) })
        : T('No state is near your best land: nothing hastens a first state there ⓘ'), T('local potential {p}', { p: pct(Math.min(1, fo.potential)) }))} <button class="mini" data-fly="${fo.c}">◎</button></div>`;
    }
    const big = ST.alive().slice().sort((a, b) => b.pop - a.pop).slice(0, 8);
    if (big.length) {
      h += '<div class="lbl">Great powers of the world</div>';
      for (const P of big) h += `<div class="strow" data-insp="${P.id}">${flagOf(P, 18)} <b>${esc(P.name)}</b> <span class="m">${BR(KIND[P.kind], fmtPop(P.pop))}</span></div>`;
    }
    h += xSections('pick', null, false); // modules: sections on the pick screen, for a player who leads no state (founding, risings, staying free)
    return h;
  }
  function wirePick(box) {
    box.querySelectorAll('.stpick').forEach(b => { b.onclick = () => { const P = ST.by(+b.dataset.id); if (!P || !ST.lead(P.id)) return; ui.viewId = null; ui.sig = ''; buildRealm(true); try { Render.flyTo(W.lat[P.cap], W.lon[P.cap]); } catch (e) { console.error(e); } }; b.onmouseenter = () => ui.hl = +b.dataset.id; b.onmouseleave = () => ui.hl = null; });
    box.querySelectorAll('[data-fly]').forEach(b => { b.onclick = () => Render.flyTo(W.lat[+b.dataset.fly], W.lon[+b.dataset.fly]); });
    box.querySelectorAll('[data-insp]').forEach(b => { b.onclick = () => { ui.viewId = +b.dataset.insp; const P = ST.by(ui.viewId); Render.flyTo(W.lat[P.cap], W.lon[P.cap]); buildRealm(true); }; b.onmouseenter = () => ui.hl = +b.dataset.insp; b.onmouseleave = () => ui.hl = null; });
  }

  // ================= the Polities drawer: polity tree & timeline =================
  function setupCv(cv) {
    const dpr = window.devicePixelRatio || 1, r = cv.getBoundingClientRect();
    if (cv.width !== Math.round(r.width * dpr) || cv.height !== Math.round(r.height * dpr)) { cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr); }
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); return { g, w: r.width, h: r.height };
  }
  let lanes = [], polGeo = null;
  const polityColumns = [
    ['name', 'Polity'], ['government', 'Government'], ['pop', 'Population'], ['area', 'Area (km²)'],
    ['output', 'Economy', 'Gross product a year, in model units before tax: what its people make, raised by industry and productivity, plus trade income. All realms are valued at the same prices.'],
    ['wealthPC', 'Wealth per capita', 'Estimated household stores and capital per resident, accumulated from surplus after tax and raid losses.'],
    ['army', 'Military size'], ['revenue', 'Revenue', 'Annual income available to the state after tribute and losses.'],
  ];
  let sortKey = 'pop', sortDirection = -1;
  function setupPolityTable() {
    const box = $('polTable');
    box.innerHTML = '<table><thead><tr>' + polityColumns.map(([key, title, help]) =>
      '<th scope="col"><button data-sort="' + key + '"' + (help ? ' title="' + esc(T(help)) + '"' : '') + '>' + T(title) + '<span></span></button></th>').join('') + '</tr></thead><tbody></tbody></table>';
    box.onclick = e => {
      const sort = e.target.closest('[data-sort]'), row = e.target.closest('[data-realm]');
      if (sort) {
        const key = sort.dataset.sort;
        sortDirection = key === sortKey ? -sortDirection : ['name','government'].includes(key) ? 1 : -1;
        sortKey = key; drawPolities(true);
      } else if (row) {
        const P = ST.by(+row.dataset.realm); if (!P || P.died !== null) return;
        ui.viewId = P.id === E.playerId ? null : P.id; ui.sig = ''; openRealm(); Render.flyTo(W.lat[P.cap], W.lon[P.cap]);
      }
    };
  }
  function drawPolityTable() {
    const area = P => P.area ?? P.cl.reduce((sum,c) => sum + W.area[c], 0);
    const box = $('polTable'), value = P => sortKey === 'government' ? govName(P) : sortKey === 'area' ? area(P) : P[sortKey] ?? 0;
    const rows = ST.alive().slice().sort((a,b) => {
      const x = value(a), y = value(b);
      return sortDirection * (typeof x === 'string' ? x.localeCompare(y) : x - y) || a.id - b.id;
    });
    for (const b of box.querySelectorAll('[data-sort]')) {
      const active = b.dataset.sort === sortKey;
      b.parentElement.setAttribute('aria-sort', active ? (sortDirection > 0 ? 'ascending' : 'descending') : 'none');
      b.lastElementChild.textContent = active ? (sortDirection > 0 ? ' ↑' : ' ↓') : '';
    }
    const num = v => Math.round(v || 0).toLocaleString();
    const focused = document.activeElement?.dataset.realm;
    const changed = setHTML(box.querySelector('tbody'), rows.map(P =>
      '<tr><td><button data-realm="' + P.id + '">' + esc(P.name) + '</button></td><td>' + esc(govName(P)) + '</td>' +
      [num(P.pop), num(area(P)), num(P.output), (P.wealthPC || 0).toFixed(2), num(P.army), num(P.revenue)].map(v => '<td>' + v + '</td>').join('') + '</tr>').join('') || '<tr><td colspan="8">' + T('No living polities') + '</td></tr>');
    if (changed && focused) box.querySelector('[data-realm="' + focused + '"]')?.focus({ preventScroll: true });
  }
  function drawPolities(force) {
    const cv = $('polCv'); if (!cv || !$('bPolities').offsetParent) return;
    if (!force && performance.now() - (ui.polT || 0) < 900) return;
    ui.polT = performance.now();
    const table = ui.polMode === 'table';
    cv.style.display = table ? 'none' : 'block';
    $('polTable').hidden = !table;
    $('polAll').parentElement.style.display = ui.polMode === 'tree' ? '' : 'none';
    if (table) return drawPolityTable();
    const { g, w: Wd, h: H } = setupCv(cv);
    g.clearRect(0, 0, Wd, H);
    g.font = '10px JetBrains Mono, monospace';
    if (E.firstT === null) { g.fillStyle = '#8b98ad'; g.textAlign = 'center'; g.fillText(T('No states yet.'), Wd / 2, H / 2); return; }
    const t0 = E.firstT + 100, t1 = S.t, x0 = 12, xw = Wd - 230, y0 = 30, yb = H - 16; // the top strip belongs to the toggles (.polbar)
    const X = t => x0 + (t0 - t) / Math.max(1, t0 - t1) * xw;
    // axis
    g.textAlign = 'center';
    const span = t0 - t1, step = [50, 100, 250, 500, 1000, 2000].find(s => span / s < 9) || 2000;
    let lastX = Infinity; // labels run right to left; one that would touch the last is left out
    for (let t = Math.ceil(t1 / step) * step; t <= t0; t += step) { const x = X(t), tw = g.measureText(when(t)).width; g.strokeStyle = 'rgba(140,170,220,0.09)'; g.beginPath(); g.moveTo(x, y0); g.lineTo(x, yb); g.stroke(); if (Math.abs(lastX - x) >= tw + 6) { g.fillStyle = '#8b98ad'; g.fillText(when(t), x, H - 3); lastX = x; } }
    if (ui.polMode === 'share') { drawShare(g, x0, xw, y0, yb, X); return; }
    const all = $('polAll') && $('polAll').checked;
    const keep = new Set();
    for (const P of E.list) { const life = P.born - (P.died === null ? S.t : P.died); if (all || P.id === E.playerId || P.peakCells >= 18 || (P.died === null && P.cells >= 6) || (life > 500 && P.peakCells >= 6)) keep.add(P.id); }
    for (const P of E.list) if (keep.has(P.id)) { let p = P.parent; while (p != null && ST.by(p) && !keep.has(p)) { keep.add(p); p = ST.by(p).parent; } }
    const kids = {}, roots = [];
    for (const P of E.list) { if (!keep.has(P.id)) continue; if (P.parent == null || !keep.has(P.parent)) roots.push(P); else (kids[P.parent] = kids[P.parent] || []).push(P); }
    const order = []; const dfs = P => { order.push(P); (kids[P.id] || []).sort((a, b) => b.born - a.born).forEach(dfs); };
    roots.sort((a, b) => b.born - a.born).forEach(dfs);
    const n = order.length, laneH = Math.max(3, Math.min(22, (yb - y0) / Math.max(1, n)));
    const ly = new Map(); order.forEach((P, i) => ly.set(P.id, y0 + laneH * (i + 0.5)));
    lanes = order.map(P => ({ P, y: ly.get(P.id) })); polGeo = { X, laneH, y0 };
    const maxPop = Math.max(1, ...E.list.map(P => P.peak || 0)), lmax = Math.log10(maxPop);
    // secession / succession connectors
    for (const P of order) {
      if (P.parent == null || !ly.has(P.parent)) continue;
      const x = X(P.born); g.strokeStyle = P.css + 'aa'; g.lineWidth = 1; g.setLineDash([2, 2]);
      g.beginPath(); g.moveTo(x, ly.get(P.parent)); g.lineTo(x, ly.get(P.id)); g.stroke(); g.setLineDash([]);
    }
    // conquests and absorption: arrows into the conqueror's lane
    for (const P of order) {
      if (P.died === null || P.endBy == null || !ly.has(P.endBy)) continue;
      const x = X(P.died), ya = ly.get(P.id), yb2 = ly.get(P.endBy);
      g.strokeStyle = '#ff6b5b55'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, ya); g.lineTo(x, yb2); g.stroke();
      g.fillStyle = '#ff6b5b99'; g.beginPath(); const d = yb2 > ya ? 1 : -1; g.moveTo(x, yb2); g.lineTo(x - 3, yb2 - 5 * d); g.lineTo(x + 3, yb2 - 5 * d); g.fill();
    }
    // bands: thickness follows population history
    ui.lastLab = -99;
    const xLane = ST.ext.ui('treeLane');
    for (const P of order) {
      const y = ly.get(P.id), h = P.hist, end = P.died === null ? S.t : P.died;
      const hh = v => Math.max(1.2, laneH * 0.92 * clamp((Math.log10(Math.max(10, v)) - 3) / Math.max(1, lmax - 3), 0.08, 1));
      g.fillStyle = P.css + (P.died === null ? 'dd' : '77');
      g.beginPath();
      const pts = h.length ? h.map(r => [X(r[0]), hh(r[1])]) : [[X(P.born), hh(P.pop)]];
      pts.unshift([X(P.born), pts[0][1]]); pts.push([X(end), pts[pts.length - 1][1]]);
      g.moveTo(pts[0][0], y - pts[0][1] / 2); for (const [x, hv] of pts) g.lineTo(x, y - hv / 2);
      for (let i = pts.length - 1; i >= 0; i--) g.lineTo(pts[i][0], y + pts[i][1] / 2);
      g.closePath(); g.fill();
      if (P.kind === 'nomad' || P.dynasties.some(d => d.how === 'conquest')) { g.strokeStyle = '#ffffff55'; g.setLineDash([2, 2]); g.beginPath(); g.moveTo(X(P.born), y); g.lineTo(X(end), y); g.stroke(); g.setLineDash([]); }
      // ages of expansion: a bright edge along the top of the lane
      g.fillStyle = '#ff9d66';
      for (const er of (P.eras || []).concat(P.era ? [[P.era.from, S.t]] : [])) g.fillRect(X(er[0]), y - laneH * 0.46, Math.max(1.5, X(er[1]) - X(er[0])), Math.max(1.5, laneH * 0.14));
      // dynasty changes as ticks
      g.fillStyle = '#ffffffaa';
      for (const d of P.dynasties.slice(1)) g.fillRect(X(d.from) - 0.5, y - laneH * 0.45, 1, laneH * 0.9);
      for (const x of xLane) try { x.fn(g, P, y, laneH, X, end, id => ly.get(id)); } catch (e) { console.error(e); } // modules draw on the lane (ui.treeLane)
      if (P.id === E.playerId || P.id === ui.hl) { g.strokeStyle = P.id === E.playerId ? '#ffcd46' : '#fff'; g.lineWidth = 1.5; g.strokeRect(X(P.born) - 1, y - laneH / 2, X(end) - X(P.born) + 2, laneH); }
      if (laneH >= 9 || ((P.kind === 'empire' || P.id === E.playerId || P.peakCells > 60) && y - (ui.lastLab || -99) > 10)) {
        ui.lastLab = y;
        g.textAlign = 'left'; g.fillStyle = P.died === null ? '#dfe7f3' : '#8b98ad'; g.font = (laneH >= 14 ? '11px' : '9.5px') + ' Inter, sans-serif';
        const lab = DETAILS(P.name, P.died === null ? fmtPop(P.pop) : `${when(P.born)}–${when(P.died)}`);
        g.fillText(lab.length > 38 ? lab.slice(0, 37) + '…' : lab, Math.min(X(end) + 4, x0 + xw + 6), y + 3.5);
      }
    }
    // now line
    const xn = X(S.t); g.strokeStyle = '#e8a33d'; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(xn, y0); g.lineTo(xn, yb); g.stroke(); g.setLineDash([]);
  }
  function drawShare(g, x0, xw, y0, yb, X) {
    const h = E.worldHist; if (h.length < 2) return;
    const Y = v => yb - v * (yb - y0 - 10);
    g.strokeStyle = 'rgba(140,170,220,0.12)'; g.textAlign = 'right';
    for (const v of [0, 0.25, 0.5, 0.75, 1]) { g.beginPath(); g.moveTo(x0, Y(v)); g.lineTo(x0 + xw, Y(v)); g.stroke(); g.fillStyle = '#8b98ad'; g.fillText(Math.round(v * 100) + '%', x0 + xw + 30, Y(v) + 3); }
    g.beginPath(); g.fillStyle = 'rgba(232,163,61,0.25)'; g.moveTo(X(h[0][0]), Y(0));
    for (const r of h) g.lineTo(X(r[0]), Y(r[1] / Math.max(1, r[2]))); g.lineTo(X(h[h.length - 1][0]), Y(0)); g.fill();
    g.strokeStyle = '#e8a33d'; g.lineWidth = 1.6; g.beginPath(); h.forEach((r, i) => i ? g.lineTo(X(r[0]), Y(r[1] / Math.max(1, r[2]))) : g.moveTo(X(r[0]), Y(r[1] / Math.max(1, r[2])))); g.stroke();
    const mx = Math.max(...h.map(r => r[3]));
    g.strokeStyle = '#4fb3e8'; g.lineWidth = 1.2; g.beginPath(); h.forEach((r, i) => { const y = Y(r[3] / Math.max(1, mx)); i ? g.lineTo(X(r[0]), y) : g.moveTo(X(r[0]), y); }); g.stroke();
    // the key sits in the top strip, to the right of the toggles, never under them
    g.textAlign = 'left'; g.font = '11px Inter, sans-serif';
    const pb = document.querySelector('#bPolities .polbar'), kx = Math.max(x0 + 6, (pb ? pb.offsetLeft + pb.offsetWidth : 0) + 14);
    const k1 = '━ ' + T('Share of humanity living under a state'), k2 = '━ ' + T('Number of polities (max {n})', { n: mx });
    g.fillStyle = '#e8a33d'; g.fillText(k1, kx, 17);
    const w1 = g.measureText(k1).width + 16, fits = kx + w1 + g.measureText(k2).width < x0 + xw + 200;
    g.fillStyle = '#4fb3e8'; g.fillText(k2, fits ? kx + w1 : kx, fits ? 17 : 29);
  }
  function polHover(e) {
    if (ui.polMode === 'share' || !polGeo) return;
    const r = e.target.getBoundingClientRect(), y = e.clientY - r.top;
    const L = lanes.find(l => Math.abs(l.y - y) <= polGeo.laneH / 2);
    ui.polHov = L ? L.P : null; ui.hl = L && L.P.died === null ? L.P.id : null;
    if (!L) { UI.hideTip(); return; }
    const P = L.P, par = P.parent && ST.by(P.parent), by = P.endBy && ST.by(P.endBy);
    UI.showTip(e.clientX, e.clientY, `<div class="h">${flagOf(P, 22)} ${esc(P.name)}</div><div class="m">${SEQ(KIND[P.kind], P.shadow && SHADOW[P.shadow][0], `${when(P.born)} – ${P.died === null ? T('today') : when(P.died)}`)}</div>
      <div>${T(P.dynasties.length > 1 ? 'Peak {p} people, {c} cells, {d} dynasties' : 'Peak {p} people, {c} cells, {d} dynasty', { p: fmtPop(P.peak), c: P.peakCells, d: P.dynasties.length })}</div>${par ? `<div class="m">${T('Born from {p}', { p: esc(par.name) })}${P.why ? ' (' + (ORIGIN[P.why] || xChip(P.why)) + ')' : ''}</div>` : P.why ? `<div class="m">${T('Origin: {o}', { o: ORIGIN[P.why] || xChip(P.why) })}</div>` : ''}${P.died !== null ? `<div class="m">${esc(P.endHow || T('ended'))}</div>` : ''}<div class="m" style="color:#e8a33d">${T(P.died === null ? 'Click to fly there and inspect' : 'Click to fly there')}</div>`);
  }

  // ================= per-frame UI =================
  const origFrame = UI.frame;
  UI.frame = function () {
    origFrame.apply(this, arguments);
    if (E.firstT !== null && !ui.started) unlock();
    if (!ui.started) return;
    if (ui.mineAsk) mineOffer();
    if (ui.open) buildRealm(false);
    if (UI.ui.btab === 'polities') drawPolities(false);
    const rb = $('tabRealmBtn'); if (rb) { const P = ST.by(E.playerId); rb.classList.toggle('alert', !!(P && (P.stress > 0.85 || E.wars.some(w => ST.warHas(w, P.id))))); rb.classList.toggle('avail', !P && (ST.candidates().length > 0 || ST.kin().length > 0)); }
  };
  trT(BUD);
  // building blocks for extension modules' UI (docs/states-ext-api.md)
  ST.uiKit = { SEQ, DETAILS, BR, LEAD, esc, pct, fmtPop, when, bar, meter, chips, tpButton, flagOf, flagSVG, line, ramp, blend, trDom, setHTML, KIND, DOT, rebuild: () => { ui.sig = ''; buildRealm(true); }, openRealm, state: ui, refreshLayers: () => { syncLayers(); } };
})();

