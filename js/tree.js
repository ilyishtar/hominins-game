// =====================================================================
// Phylogeny view: lineages as branches over time (sqrt time axis),
// branch width ~ log population, curved arrows for introgression;
// filters, a fit-to-now time span and scrolling rows keep it readable.
// Also the climate-record chart.
// =====================================================================
'use strict';

const Tree = (() => {
  const T0f = () => (typeof Sim !== 'undefined' && Sim.t0) || 1000000;
  const tx = (t, x0, w) => x0 + (1 - Math.sqrt(Math.max(0, Math.min(t, T0f())) / T0f())) * w;
  const ALLT = [2000000, 1500000, 1000000, 800000, 600000, 400000, 300000, 200000, 100000, 50000, 20000, 10000, 2000, 0];
  const past0 = () => typeof Sim !== 'undefined' && !!Sim.beyond; // the game runs on past the present day: "now" is no longer year 0
  const fmtT = t => t < 0 || (t === 0 && past0()) ? T('{n} CE', { n: 2026 - Math.round(t) }) : I18n.ago(t) || (t === 0 ? T('now') : t >= 1000000 ? T('{n} Ma', { n: t / 1e6 }) : t >= 1000 ? T('{n} ka', { n: t / 1000 }) : T('{n} y', { n: t }));
  // Chinese short numbers (万/亿) for axis ticks, without a trailing '.0'; null in English
  const zhN = v => { const s = window.I18n && I18n.num(v); return s ? s.replace(/\.0(?=[万亿])/, '') : null; };
  let hover = null, lanesCache = [];

  function setup(cv) {
    const dpr = window.devicePixelRatio || 1;
    const r = cv.getBoundingClientRect();
    if (cv.width !== Math.round(r.width * dpr) || cv.height !== Math.round(r.height * dpr)) {
      cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
    }
    const g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { g, w: r.width, h: r.height };
  }

  // Date labels along the bottom of a chart, drawn in order of importance: each is kept inside the chart, and one that would
  // touch a label already there is left out (narrow windows; Chinese dates are wider). items: [x, text, colour]
  function axisLabels(g, items, y, x0, x1) {
    const placed = []; g.textAlign = 'left';
    for (const [x, txt, col] of items) {
      const tw = g.measureText(txt).width, a = Math.max(x0, Math.min(x1 - tw, x - tw / 2));
      if (placed.some(([p, q]) => a < q + 6 && a + tw > p - 6)) continue;
      placed.push([a, a + tw]); g.fillStyle = col || '#8b98ad'; g.fillText(txt, a, y);
    }
    g.textAlign = 'center';
  }
  // the two ends first, then the dates between them
  const endsFirst = a => a.length > 2 ? [a[0], a[a.length - 1], ...a.slice(1, -1)] : a;
  function axis(g, x0, w, h, y0) {
    g.font = '10px JetBrains Mono, monospace';
    g.textAlign = 'center';
    const T0 = T0f(), TICKS = ALLT.filter(v => v <= T0 && (v === T0 || v < T0 * 0.9));
    for (const t of TICKS) {
      const x = tx(t, x0, w);
      g.strokeStyle = 'rgba(140,170,220,0.09)'; g.beginPath(); g.moveTo(x, y0); g.lineTo(x, h - 14); g.stroke();
    }
    axisLabels(g, endsFirst(TICKS).map(t => [tx(t, x0, w), fmtT(t)]), h - 3, 2, x0 + w + 8);
  }

  // ---- phylogeny view: what to show and over what span (toolbar in #bTree, wired in ui.js) ----
  // show: 'living' (living lineages and their ancestors), 'all' (also extinct ones that mattered), 'mine' (your lineage, its
  // ancestors and descendants, and everyone it exchanged genes with). span: 'sofar' (start → now, so the chart uses its whole
  // width) or 'full' (start → present day). scroll: pixels scrolled when there are more lineages than rows fit.
  const view = { show: 'living', span: 'sofar', scroll: 0 };
  try { const v = JSON.parse(localStorage.getItem('he.tree') || '{}'); if (v.show) view.show = v.show; if (v.span) view.span = v.span; } catch (e) { /* no storage */ }
  let maxScroll = 0;
  function setView(k, v) { view[k] = v; view.scroll = 0; try { localStorage.setItem('he.tree', JSON.stringify({ show: view.show, span: view.span })); } catch (e) { /* no storage */ } }
  function scrollBy(dy) { if (maxScroll <= 0) return false; const v = Math.max(0, Math.min(maxScroll, view.scroll + dy)), moved = v !== view.scroll; view.scroll = v; return moved; }
  const MIN_LANE = 17; // rows never get thinner than this: beyond it the chart scrolls

  // level: 'lineage' (the species tree) or 'peoples' (the populations of one lineage, view.lin). Not saved: a game starts on lineages.
  view.level = 'lineage'; view.lin = null;
  function setLevel(lv, linId) { view.level = lv; view.scroll = 0; if (lv === 'peoples') view.lin = linId != null ? linId : defaultLin(); }
  function defaultLin() { // your lineage, or else the most populous living one
    const S = Sim, t = S.deme(S.trackedId); if (t) return t.lineage;
    let best = null, bp = -1; for (const L of S.lineages) if (L.died === null) { const p = L.hist.length ? L.hist[L.hist.length - 1][1] : 0; if (p > bp) { bp = p; best = L.id; } }
    return best;
  }

  function draw(cv) {
    if (!cv.offsetParent) return;
    if (view.level === 'peoples') { if (view.lin == null || !Sim.lin(view.lin)) view.lin = defaultLin(); if (view.lin != null) return drawPeoples(cv); }
    const { g, w: W, h: H } = setup(cv);
    g.clearRect(0, 0, W, H);
    const S = Sim, T0 = T0f(), now = S.t;
    const GUT = Math.min(200, Math.max(120, W * 0.24)); // label gutter on the right
    const x0 = 14, w = W - GUT - x0, y0 = 30, yB = H - 16, availH = Math.max(20, yB - y0);
    // time scale: square-root, so recent time gets more room; from the start to now, or to the present day
    const sofar = view.span === 'sofar' && T0 - now > 2000, tEnd = sofar ? now : Math.min(0, now), spanT = Math.max(1, T0 - tEnd);
    const X = t => x0 + (1 - Math.sqrt(Math.max(0, Math.min(t, T0) - tEnd) / spanT)) * w;
    // ---- which lineages
    const tracked = S.deme(S.trackedId), me = tracked ? tracked.lineage : null;
    const { res } = S.globalAncestry();
    let keep = new Set();
    if (view.show === 'mine' && me != null) {
      keep.add(me);
      for (const L of S.lineages) { let p = L.parent; while (p != null) { if (p === me) { keep.add(L.id); break; } p = S.lin(p).parent; } } // descendants
      for (const r of S.intro.values()) { if (r.to === me) keep.add(r.from); if (r.from === me) keep.add(r.to); }                    // gene-flow partners
    } else if (view.show === 'all') {
      // extinct branches that were short-lived, small and left no trace stay hidden even here
      for (const L of S.lineages) { if (L.ancestryReference) continue; const life = L.born - (L.died === null ? now : L.died); if (L.died === null || L.hybrid || life > 60000 || L.peak > 150000 || (res[L.id] || 0) > 0.001) keep.add(L.id); }
    } else for (const L of S.lineages) if (L.died === null) keep.add(L.id);
    for (const L of S.lineages) if (keep.has(L.id)) { for (let p of [L.parent, L.parent2]) while (p != null && !keep.has(p)) { keep.add(p); p = S.lin(p).parent; } } // ancestors, for the branching
    const chooser=document.getElementById('kindTree');
    if (chooser) {
      chooser.hidden=!S.mode?.manyKinds;
      if (!chooser.hidden) {
        chooser.setAttribute('aria-label',T('Kind'));
        if (!chooser.options.length) { for(const p of Object.values(ManyKinds.CLADES)) chooser.add(new Option(T(p.label),p.id)); chooser.onchange=()=>{view.scroll=0;draw(cv);}; }
        chooser.disabled = view.show === 'mine' && tracked != null;
        if (chooser.disabled) chooser.value = tracked.clade;
        for(const L of S.lineages) if (L.clade!==chooser.value) keep.delete(L.id);
      }
    }
    const kids = {}, roots = [];
    for (const L of S.lineages) { if (!keep.has(L.id)) continue; if (L.parent == null) roots.push(L); else (kids[L.parent] = kids[L.parent] || []).push(L); }
    const order = [];
    const dfs = L => { order.push(L); (kids[L.id] || []).sort((a, b) => b.born - a.born).forEach(dfs); };
    roots.forEach(dfs);
    const n = order.length;
    // ---- rows: as tall as fits, never below MIN_LANE; beyond that the rows scroll
    const laneH = Math.max(MIN_LANE, Math.min(30, availH / Math.max(1, n))), twoLine = laneH >= 24;
    maxScroll = Math.max(0, Math.round(n * laneH - availH)); if (view.scroll > maxScroll) view.scroll = maxScroll;
    const ly = {};
    order.forEach((L, i) => ly[L.id] = y0 + laneH * (i + 0.5) - view.scroll);
    lanesCache = order.map(L => ({ L, y: ly[L.id], h: laneH })).filter(l => l.y > y0 - 2 && l.y < yB + 2);
    const hv = hover && ly[hover.L.id] !== undefined ? hover.L.id : null;
    // ---- time grid and labels
    let ticks;
    if (!sofar) ticks = ALLT.filter(v => v <= T0 && (v === T0 || v < T0 * 0.9));
    else { // round dates, coarse ones first, each at least 52 px from the ones already placed
      ticks = []; const xs = [X(tEnd)];
      for (const step of [1e6, 5e5, 2e5, 1e5, 5e4, 2e4, 1e4, 5e3, 2e3, 1e3]) for (let t = Math.ceil((tEnd + 1) / step) * step; t <= T0; t += step) { const x = X(t); if (xs.every(q => Math.abs(q - x) >= 52)) { xs.push(x); ticks.push(t); } }
    }
    g.font = '10px JetBrains Mono, monospace'; g.textAlign = 'center';
    for (const t of ticks) { const x = X(t); g.strokeStyle = 'rgba(140,170,220,0.09)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y0 - 4); g.lineTo(x, yB); g.stroke(); }
    const xn = X(now);
    if (!sofar) { g.fillStyle = 'rgba(232,163,61,0.07)'; g.fillRect(xn, y0 - 4, x0 + w - xn, yB - y0 + 4); }
    g.strokeStyle = '#e8a33d'; g.lineWidth = 1; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(xn, y0 - 4); g.lineTo(xn, yB); g.stroke(); g.setLineDash([]);
    axisLabels(g, [...(sofar ? [[xn - 2 - g.measureText(T('now')).width / 2, T('now'), '#e8a33d']] : []), ...(sofar ? ticks : endsFirst(ticks)).map(t => [X(t), fmtT(t)])], H - 4, 2, x0 + w + 8);
    // ---- everything below is clipped to the rows
    g.save(); g.beginPath(); g.rect(0, y0 - 4, W, yB - y0 + 4); g.clip();
    if (me != null && ly[me] !== undefined) { g.fillStyle = 'rgba(232,163,61,0.07)'; g.fillRect(0, ly[me] - laneH / 2, W, laneH); }
    if (hv != null) { g.fillStyle = '#ffffff12'; g.fillRect(0, ly[hv] - laneH / 2, W, laneH); }
    // hybrid junctions: dashed line from the second parent, with a ×
    for (const L of order) {
      if (L.parent2 == null || ly[L.parent2] === undefined) continue;
      const x = X(L.born), P2 = S.lin(L.parent2);
      g.strokeStyle = P2.color; g.lineWidth = 1.4; g.setLineDash([3, 2]);
      g.beginPath(); g.moveTo(x, ly[L.parent2]); g.lineTo(x, ly[L.id]); g.stroke(); g.setLineDash([]);
      g.fillStyle = '#fff'; g.font = '700 11px Inter'; g.textAlign = 'center'; g.fillText('×', x - 6, ly[L.id] + 4);
    }
    // connectors
    for (const L of order) {
      if (L.parent == null) continue;
      const x = X(L.born);
      g.strokeStyle = L.color + '99'; g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(x, ly[L.parent]); g.lineTo(x, ly[L.id]); g.stroke();
    }
    // ---- gene flow: every arc is drawn, faint and thin; percentages are written only for the lineage under the pointer, or
    // else for the few largest, and never on top of one another
    const recips = {};
    for (const d of S.demes) if (d.alive) { const r = recips[d.lineage] || (recips[d.lineage] = { tot: 0, anc: {} }); r.tot += d.total; for (const k in d.anc) r.anc[k] = (r.anc[k] || 0) + d.anc[k] * d.total; }
    const arcs = [];
    for (const r of S.intro.values()) {
      if (ly[r.from] === undefined || ly[r.to] === undefined) continue;
      const rc = recips[r.to];
      let frac = rc && rc.tot ? rc.anc[r.from] / rc.tot : null;
      if (frac === null || frac === undefined || frac !== frac) frac = Math.min(0.5, r.people / 1e5);
      if (frac < 0.0005 && r.people < 50) continue;
      arcs.push({ r, frac, on: hv != null && (r.from === hv || r.to === hv) });
    }
    arcs.sort((a, b) => a.frac - b.frac); // the largest last, on top
    for (const a of arcs) {
      const { r, frac } = a, x = X(r.peakT), ya = ly[r.from], yb = ly[r.to], Lf = S.lin(r.from);
      const al = hv != null ? (a.on ? 0.95 : 0.1) : Math.min(0.85, 0.22 + frac * 5);
      g.strokeStyle = hexA(Lf.color, al); g.lineWidth = a.on ? 1.5 + Math.min(3, frac * 30) : 0.8 + Math.min(2.6, frac * 22);
      g.setLineDash([4, 3]);
      const bend = Math.min(26, 10 + Math.abs(yb - ya) * 0.15);
      g.beginPath(); g.moveTo(x, ya); g.bezierCurveTo(x + bend, ya, x + bend, yb, x + 2, yb); g.stroke();
      g.setLineDash([]);
      g.fillStyle = hexA(Lf.color, al);
      const dir = yb > ya ? 1 : -1;
      g.beginPath(); g.moveTo(x + 2, yb); g.lineTo(x + 8, yb - 3.5 * dir); g.lineTo(x + 8, yb + 2.5 * dir); g.fill();
      a.x = x + bend * 0.75 + 3; a.y = (ya + yb) / 2 + 3;
    }
    // ---- branches
    const wMax = Math.max(2, laneH - 7);
    for (const L of order) {
      const y = ly[L.id]; if (y < y0 - laneH || y > yB + laneH) continue;
      const end = L.died !== null ? L.died : now, hs = L.hist;
      g.strokeStyle = L.color; g.lineCap = 'round';
      let prevT = L.born, prevP = hs.length ? hs[0][1] : 100;
      g.globalAlpha = L.died !== null ? 0.5 : 1;
      for (let i = 0; i <= hs.length; i++) {
        const t = i < hs.length ? Math.max(end, hs[i][0]) : end;
        const p = i < hs.length ? hs[i][1] : prevP;
        if (t > prevT) continue;
        g.lineWidth = Math.min(wMax, Math.max(1.5, Math.log10(Math.max(10, (p + prevP) / 2)) * 1.6 - 1.5));
        g.beginPath(); g.moveTo(X(prevT), y); g.lineTo(X(t), y); g.stroke();
        prevT = t; prevP = p;
      }
      g.globalAlpha = 1; g.lineCap = 'butt';
      if (L.died !== null) { g.fillStyle = '#e8566b'; g.font = '10px Inter'; g.textAlign = 'center'; g.fillText('✕', X(L.died) + 6, y + 3.5); }
    }
    // ---- gene-flow percentages, over the branches, on a dark plate
    { const placed = [], list = arcs.filter(a => a.frac >= 0.001 && (hv != null ? a.on : a.frac >= 0.02)).sort((a, b) => b.frac - a.frac).slice(0, hv != null ? 14 : 6);
      g.font = '9.5px JetBrains Mono, monospace'; g.textAlign = 'left';
      for (const a of list) {
        const txt = (a.frac * 100).toFixed(a.frac < 0.01 ? 2 : a.frac < 0.1 ? 1 : 0) + '%', tw = g.measureText(txt).width + 6, bx = Math.min(a.x, x0 + w - tw), by = a.y - 9;
        if (placed.some(q => bx < q[0] + q[2] && bx + tw > q[0] && by < q[1] + 13 && by + 13 > q[1])) continue;
        placed.push([bx, by, tw]);
        g.fillStyle = 'rgba(10,10,10,0.82)'; g.fillRect(bx, by, tw, 13);
        g.fillStyle = '#eef2f8'; g.fillText(txt, bx + 3, a.y + 1);
      } }
    // ---- labels in the gutter: name, then head-count (or the scientific name on a second line when rows are tall)
    const gx = x0 + w + 12, gw = W - gx - 10;
    const fit = (txt, max) => { if (g.measureText(txt).width <= max) return txt; let t = txt; while (t.length > 3 && g.measureText(t + '…').width > max) t = t.slice(0, -1); return t + '…'; };
    for (const L of order) {
      const y = ly[L.id]; if (y < y0 - laneH || y > yB + laneH) continue;
      const mine = me === L.id, dead = L.died !== null;
      const pop = L.hist.length ? L.hist[L.hist.length - 1][1] : 0;
      const right = dead ? '✕ ' + fmtT(Math.round(L.died / 1000) * 1000) : fmtPop(pop);
      g.font = '9.5px JetBrains Mono, monospace'; const rw = twoLine ? 0 : g.measureText(right).width + 8;
      g.textAlign = 'left'; g.font = (mine || hv === L.id ? '600 ' : '') + '11.5px Inter';
      g.fillStyle = dead ? '#8b98ad' : L.color;
      g.fillText(fit((mine ? '★ ' : '') + S.linCommon(L), gw - rw), gx, y + (twoLine ? -1 : 4));
      g.font = '9.5px JetBrains Mono, monospace'; g.fillStyle = '#8b98ad';
      if (twoLine) g.fillText(fit(DETAILS(S.linName(L), right), gw), gx, y + 10);
      else { g.textAlign = 'right'; g.fillText(right, W - 10, y + 4); }
    }
    g.restore();
    // scroll bar, when not every row fits
    if (maxScroll > 0) { const th = availH * availH / (n * laneH), ty = y0 + (availH - th) * view.scroll / maxScroll; g.fillStyle = '#ffffff14'; g.fillRect(W - 4, y0, 3, availH); g.fillStyle = '#ffffff55'; g.fillRect(W - 4, ty, 3, th); }
  }
  /* ---- peoples view: the populations (demes) of one lineage as a tree of their own. Rows are peoples; a branch forks where
     a people split from its parent (d.splitFrom) and ends with ✕ where it died out, or with an arrow into the people that
     absorbed it (d.mergedInto). Dashed arcs are admixture between peoples that had drifted apart, the dated pulses the sim
     records (d.pulses, only when the donors were genetically distinct), placed at their mean date: dashes for a brief pulse, dots
     for long gene flow between neighbours. Neighbouring peoples trade genes all the time, so only the strongest flows between the
     most distinct peoples are drawn unless a row is hovered; the cumulative p.amt overstates what is kept (later flow dilutes it),
     so a share is written only where it is exact, on a hybrid people's founding mix. Pulses a people inherited
     from its parent at the split are drawn once, on the parent. Small triangles on a branch mark genes from other lineages
     (archaic admixture). Peoples long dead may already be forgotten by the sim (it keeps the dead for ~50 kyr). */
  function peoplesOf(linId) {
    const S = Sim, now = S.t, byId = new Map(S.demes.map(d => [d.id, d]));
    const tr = S.deme(S.trackedId), mine = tr && tr.lineage === linId ? tr : null;
    const own = S.demes.filter(d => d.lineage === linId);
    const peak = d => { let p = d.total || 0; for (const r of d.hist || []) if (r[0] <= d.born && r[1] > p) p = r[1]; return p; };
    const keep = new Set();
    if (view.show === 'mine' && mine) {
      keep.add(mine.id);
      for (const d of own) { let y = d, k = 0; while (y && k++ < 60) { if (y.id === mine.id) { keep.add(d.id); break; } y = y.splitFrom != null ? byId.get(y.splitFrom) : null; } } // descendants
      for (const p of mine.pulses || []) if (byId.has(p.who)) keep.add(p.who);
      for (const d of own) for (const p of d.pulses || []) if (p.who === mine.id) keep.add(d.id);
      if (mine.mergedInto != null) keep.add(mine.mergedInto);
      for (const d of own) if (d.mergedInto === mine.id) keep.add(d.id);
    } else if (view.show === 'all') {
      for (const d of own) if (d.alive || (d.born - d.died) > 3000 || peak(d) > 2000 || d.mergedInto != null) keep.add(d.id);
    } else for (const d of own) if (d.alive) keep.add(d.id);
    for (const id of [...keep]) { let y = byId.get(id), k = 0; while (y && y.splitFrom != null && k++ < 60) { const p = byId.get(y.splitFrom); if (!p) break; keep.add(p.id); y = p; } } // ancestors
    return { list: S.demes.filter(d => keep.has(d.id)), mine, now };
  }
  function drawPeoples(cv) {
    const { g, w: W, h: H } = setup(cv);
    g.clearRect(0, 0, W, H);
    const S = Sim, Lv = S.lin(view.lin), { list, mine, now } = peoplesOf(view.lin);
    const GUT = Math.min(220, Math.max(130, W * 0.26));
    const x0 = 14, w = W - GUT - x0, y0 = 30, yB = H - 16, availH = Math.max(20, yB - y0);
    // ---- rows: depth-first by parent, older splits first
    const ids = new Set(list.map(d => d.id)), kids = {}, roots = [];
    for (const d of list) { if (d.splitFrom != null && ids.has(d.splitFrom) && d.splitFrom !== d.id) (kids[d.splitFrom] = kids[d.splitFrom] || []).push(d); else roots.push(d); }
    const order = [], seen = new Set();
    const dfs = d => { if (seen.has(d.id)) return; seen.add(d.id); order.push(d); (kids[d.id] || []).sort((a, b) => b.born - a.born).forEach(dfs); };
    roots.sort((a, b) => b.born - a.born).forEach(dfs);
    const n = order.length;
    // ---- time: from the oldest people shown to now (or to the present day)
    let tStart = Math.max(...order.map(d => d.born), Lv ? Math.min(Lv.born, now + 1) : now + 1);
    const sofar = view.span === 'sofar' || now <= 0, tEnd = sofar ? now : 0;
    tStart = Math.max(tStart, tEnd + 1); tStart += (tStart - tEnd) * 0.03;
    const spanT = Math.max(1, tStart - tEnd);
    const X = t => x0 + (1 - Math.sqrt(Math.max(0, Math.min(t, tStart) - tEnd) / spanT)) * w;
    const laneH = Math.max(MIN_LANE, Math.min(30, availH / Math.max(1, n))), twoLine = laneH >= 24;
    maxScroll = Math.max(0, Math.round(n * laneH - availH)); if (view.scroll > maxScroll) view.scroll = maxScroll;
    const ly = {};
    order.forEach((d, i) => ly[d.id] = y0 + laneH * (i + 0.5) - view.scroll);
    lanesCache = order.map(d => ({ D: d, L: S.lin(d.lineage), y: ly[d.id], h: laneH })).filter(l => l.y > y0 - 2 && l.y < yB + 2);
    const hv = hover && hover.D && ly[hover.D.id] !== undefined ? hover.D.id : null;
    // ---- time grid
    const ticks = [], xs = [X(tEnd)];
    for (const step of [1e6, 5e5, 2e5, 1e5, 5e4, 2e4, 1e4, 5e3, 2e3, 1e3, 500, 200, 100, 50, 20, 10]) for (let t = Math.ceil((tEnd + 1) / step) * step; t <= tStart; t += step) { const x = X(t); if (xs.every(q => Math.abs(q - x) >= 56)) { xs.push(x); ticks.push(t); } }
    g.font = '10px JetBrains Mono, monospace'; g.textAlign = 'center';
    for (const t of ticks) { const x = X(t); g.strokeStyle = 'rgba(140,170,220,0.09)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y0 - 4); g.lineTo(x, yB); g.stroke(); }
    const xn = X(now);
    if (!sofar) { g.fillStyle = 'rgba(232,163,61,0.07)'; g.fillRect(xn, y0 - 4, x0 + w - xn, yB - y0 + 4); }
    g.strokeStyle = '#e8a33d'; g.lineWidth = 1; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(xn, y0 - 4); g.lineTo(xn, yB); g.stroke(); g.setLineDash([]);
    axisLabels(g, [...(sofar ? [[xn - 2 - g.measureText(T('now')).width / 2, T('now'), '#e8a33d']] : []), ...(sofar ? ticks : endsFirst(ticks)).map(t => [X(t), fmtT(t)])], H - 4, 2, x0 + w + 8);
    if (!n) { g.fillStyle = '#8b98ad'; g.font = '11px Inter'; g.textAlign = 'left'; g.fillText(T('No peoples of this lineage to show.'), x0 + 6, y0 + 16); return; }
    g.save(); g.beginPath(); g.rect(0, y0 - 4, W, yB - y0 + 4); g.clip();
    if (mine && ly[mine.id] !== undefined) { g.fillStyle = 'rgba(232,163,61,0.07)'; g.fillRect(0, ly[mine.id] - laneH / 2, W, laneH); }
    if (hv != null) { g.fillStyle = '#ffffff12'; g.fillRect(0, ly[hv] - laneH / 2, W, laneH); }
    const col = d => S.demeColor(d);
    // splits
    for (const d of order) {
      if (d.splitFrom == null || ly[d.splitFrom] === undefined || d.splitFrom === d.id) continue;
      const x = X(d.born); g.strokeStyle = hexA(col(d), 0.6); g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(x, ly[d.splitFrom]); g.lineTo(x, ly[d.id]); g.stroke();
    }
    // mergers: the absorbed people's branch runs into the absorber's
    for (const d of order) {
      if (d.mergedInto == null || ly[d.mergedInto] === undefined || d.died == null) continue;
      const x = X(d.died), ya = ly[d.id], yb = ly[d.mergedInto], dir = yb > ya ? 1 : -1;
      g.strokeStyle = hexA(col(d), 0.7); g.lineWidth = 1.2; g.beginPath(); g.moveTo(x, ya); g.lineTo(x, yb - 3 * dir); g.stroke();
      g.fillStyle = hexA(col(d), 0.8); g.beginPath(); g.moveTo(x, yb); g.lineTo(x - 3, yb - 5 * dir); g.lineTo(x + 3, yb - 5 * dir); g.fill();
    }
    // ---- admixture between peoples (arcs) and from other lineages (triangles)
    const arcs = [], archaic = [];
    for (const d of order) for (const p of d.pulses || []) {
      if (!(p.amt >= 0.002)) continue;
      const date = p.w > 0 ? p.tw / p.w : (p.t0 + p.t1) / 2;
      if (date > d.born + 1) continue; // inherited at the split: drawn on the parent
      if (p.src !== d.lineage) { if (ly[d.id] !== undefined) archaic.push({ d, p, date }); continue; }
      if (p.who === d.id || ly[p.who] === undefined) continue;
      /* a dated pulse (brief mixing) or continuous gene flow between neighbours; for the latter p.amt is what flowed in over the
         whole span, later diluted, so it is drawn faint at its mean date and only the strongest few unless a row is hovered */
      const pulse = p.t0 - p.t1 <= Math.max(1500, 0.1 * date), hyb = !!d.hybridOf && p.t0 === p.t1 && Math.abs(p.t0 - d.born) < 1;
      arcs.push({ d, p, date, pulse, hyb, score: (hyb ? 10 : 1) * (p.w || p.amt) * Math.max(0.5, p.D || 1), on: hv != null && (p.who === hv || d.id === hv) });
    }
    { const top = new Set(arcs.slice().sort((a, b) => b.score - a.score).slice(0, Math.max(6, Math.round(n / 4)))); for (const a of arcs) a.minor = !a.hyb && !top.has(a); }
    const drawn = arcs.filter(a => hv != null ? a.on : !a.minor);
    drawn.sort((a, b) => a.score - b.score);
    for (const a of drawn) {
      const src = S.deme(a.p.who), x = X(a.date), ya = ly[a.p.who], yb = ly[a.d.id], c = src ? col(src) : '#8b98ad';
      const al = a.on ? 0.95 : a.hyb || a.pulse ? 0.8 : 0.5;
      g.strokeStyle = hexA(c, al); g.lineWidth = a.hyb ? 1.4 + Math.min(3, a.p.amt * 8) : a.pulse ? 1.4 : 1; g.setLineDash(a.hyb || a.pulse ? [4, 3] : [1.5, 3]);
      const bend = Math.min(26, 10 + Math.abs(yb - ya) * 0.15);
      g.beginPath(); g.moveTo(x, ya); g.bezierCurveTo(x + bend, ya, x + bend, yb, x + 2, yb); g.stroke(); g.setLineDash([]);
      const dir = yb > ya ? 1 : -1; g.fillStyle = hexA(c, al);
      g.beginPath(); g.moveTo(x + 2, yb); g.lineTo(x + 8, yb - 3.5 * dir); g.lineTo(x + 8, yb + 2.5 * dir); g.fill();
      a.x = x + bend * 0.75 + 3; a.y = (ya + yb) / 2 + 3;
    }
    // ---- branches, width ~ log population
    const wMax = Math.max(2, laneH - 7);
    for (const d of order) {
      const y = ly[d.id]; if (y < y0 - laneH || y > yB + laneH) continue;
      const end = d.died != null ? d.died : now, hs = (d.hist || []).filter(r => r[0] <= d.born);
      g.strokeStyle = col(d); g.lineCap = 'round'; g.globalAlpha = d.alive ? 1 : 0.5;
      let prevT = d.born, prevP = hs.length ? hs[0][1] : d.total || 100;
      for (let i = 0; i <= hs.length; i++) {
        const t = i < hs.length ? Math.max(end, hs[i][0]) : end, p = i < hs.length ? hs[i][1] : (d.alive ? d.total : prevP);
        if (t > prevT) continue;
        g.lineWidth = Math.min(wMax, Math.max(1.5, Math.log10(Math.max(10, (p + prevP) / 2)) * 1.6 - 1.5));
        g.beginPath(); g.moveTo(X(prevT), y); g.lineTo(X(t), y); g.stroke();
        prevT = t; prevP = p;
      }
      if (prevT > end) { g.lineWidth = 1.5; g.beginPath(); g.moveTo(X(prevT), y); g.lineTo(X(end), y); g.stroke(); }
      g.globalAlpha = 1; g.lineCap = 'butt';
      if (!d.alive && d.mergedInto == null && d.died != null) { g.fillStyle = '#e8566b'; g.font = '10px Inter'; g.textAlign = 'center'; g.fillText('✕', X(d.died) + 6, y + 3.5); }
    }
    for (const a of archaic) { // genes from another lineage: a triangle in the donor's colour, pointing down onto the branch
      const L = S.lin(a.p.src); if (!L) continue;
      const x = X(a.date), y = ly[a.d.id] - Math.min(6, laneH / 2 - 2), s = 2.5 + Math.min(3, Math.sqrt(a.p.amt) * 10);
      g.fillStyle = hexA(L.color, hv != null && hv !== a.d.id ? 0.25 : 0.95); g.beginPath(); g.moveTo(x, y + s); g.lineTo(x - s, y - s * 0.6); g.lineTo(x + s, y - s * 0.6); g.fill();
    }
    // ---- percentages for the arcs of the people under the pointer, or the few largest
    { const placed = [], show = drawn.filter(a => a.hyb && a.p.amt >= 0.002).sort((a, b) => b.p.amt - a.p.amt).slice(0, hv != null ? 14 : 6);
      g.font = '9.5px JetBrains Mono, monospace'; g.textAlign = 'left';
      for (const a of show) {
        const f = a.p.amt, txt = (f * 100).toFixed(f < 0.01 ? 2 : f < 0.1 ? 1 : 0) + '%', tw = g.measureText(txt).width + 6, bx = Math.min(a.x, x0 + w - tw), by = a.y - 9;
        if (placed.some(q => bx < q[0] + q[2] && bx + tw > q[0] && by < q[1] + 13 && by + 13 > q[1])) continue;
        placed.push([bx, by, tw]); g.fillStyle = 'rgba(10,10,10,0.82)'; g.fillRect(bx, by, tw, 13); g.fillStyle = '#eef2f8'; g.fillText(txt, bx + 3, a.y + 1);
      } }
    // ---- labels
    const gx = x0 + w + 12, gw = W - gx - 10;
    const fit = (txt, max) => { if (g.measureText(txt).width <= max) return txt; let t = txt; while (t.length > 3 && g.measureText(t + '…').width > max) t = t.slice(0, -1); return t + '…'; };
    for (const d of order) {
      const y = ly[d.id]; if (y < y0 - laneH || y > yB + laneH) continue;
      const me = mine && mine.id === d.id, dead = !d.alive;
      const right = dead ? (d.mergedInto != null ? '→ ' : '✕ ') + fmtT(d.died >= 2000 ? Math.round(d.died / 100) * 100 : Math.round(d.died)) : fmtPop(d.total);
      g.font = '9.5px JetBrains Mono, monospace'; const rw = twoLine ? 0 : g.measureText(right).width + 8;
      g.textAlign = 'left'; g.font = (me || hv === d.id ? '600 ' : '') + '11.5px Inter'; g.fillStyle = dead ? '#8b98ad' : col(d);
      g.fillText(fit((me ? '★ ' : '') + (d.label || d.name || '?'), gw - rw), gx, y + (twoLine ? -1 : 4));
      g.font = '9.5px JetBrains Mono, monospace'; g.fillStyle = '#8b98ad';
      if (twoLine) { const L = S.lin(d.lineage); g.fillText(fit(DETAILS(d.lineage !== view.lin && L ? S.linCommon(L) : '', right), gw), gx, y + 10); }
      else { g.textAlign = 'right'; g.fillText(right, W - 10, y + 4); }
    }
    g.restore();
    if (maxScroll > 0) { const th = availH * availH / (n * laneH), ty = y0 + (availH - th) * view.scroll / maxScroll; g.fillStyle = '#ffffff14'; g.fillRect(W - 4, y0, 3, availH); g.fillStyle = '#ffffff55'; g.fillRect(W - 4, ty, 3, th); }
  }
  function hexA(hex, a) { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; }
  function fmtPop(p) { const z = window.I18n && I18n.num(p); if (z) return z; return p >= 1e9 ? (p / 1e9).toFixed(2) + 'B' : p >= 1e6 ? (p / 1e6).toFixed(1) + 'M' : p >= 1e3 ? (p / 1e3).toFixed(1) + 'k' : Math.round(p) + ''; }
  function laneAt(y) { let best = null, bd = 1e9; for (const l of lanesCache) { const d = Math.abs(l.y - y); if (d < bd) { bd = d; best = l; } } return best && bd <= best.h / 2 + 1 ? best : null; }
  function setHover(h) { hover = h; }

  // ---------------- climate chart ----------------
  function drawClimate(cv) {
    if (!cv.offsetParent) return;
    const { g, w: W, h: H } = setup(cv);
    g.clearRect(0, 0, W, H);
    const x0 = 44, w = W - 60, y0 = 10, h = H - 30;
    axis(g, x0, w, H, y0);
    // sea level
    const ys = sl => y0 + (1 - (sl + 135) / 145) * h * 0.62;
    g.fillStyle = '#8b98ad'; g.font = '10px JetBrains Mono'; g.textAlign = 'right';
    for (const v of [0, -60, -120]) { g.fillText(T('{v} m', { v }), x0 - 4, ys(v) + 3); g.strokeStyle = 'rgba(140,170,220,.08)'; g.beginPath(); g.moveTo(x0, ys(v)); g.lineTo(x0 + w, ys(v)); g.stroke(); }
    g.beginPath();
    for (let i = 0; i <= 600; i++) {
      const x = x0 + i / 600 * w;
      const s = 1 - i / 600, t = s * s * T0f();
      const y = ys(Climate.seaLevel(t));
      i ? g.lineTo(x, y) : g.moveTo(x, y);
    }
    g.strokeStyle = '#4fb3e8'; g.lineWidth = 1.4; g.stroke();
    g.lineTo(x0 + w, ys(-135)); g.lineTo(x0, ys(-135)); g.closePath();
    g.fillStyle = 'rgba(79,179,232,0.08)'; g.fill();
    // green sahara band
    const yb = y0 + h * 0.7, bh = 10;
    for (let i = 0; i < 600; i++) {
      const s = 1 - i / 600, t = s * s * T0f();
      const st = Climate.state(t);
      if (st.green > 0.05) { g.fillStyle = `rgba(123,211,106,${st.green * 0.9})`; g.fillRect(x0 + i / 600 * w, yb, w / 600 + 0.6, bh); }
    }
    g.textAlign = 'right'; g.fillStyle = '#8b98ad'; g.fillText(T('Green Sahara'), x0 - 4, yb + 9);
    // events
    const ye = y0 + h * 0.7 + 18;
    g.textAlign = 'left'; g.font = '9.5px Inter';
    for (const e of Climate.EVENTS) {
      if (!['toba', 'bottleneck', 'eemian', 'lgm', 'yd', 'mis11', 'ci', 'bmr', 'holo'].includes(e.id)) continue;
      const xa = tx(e.start, x0, w), xb = tx(e.end, x0, w);
      g.fillStyle = 'rgba(232,163,61,.5)'; g.fillRect(xa, ye, Math.max(2, xb - xa), 4);
    }
    g.fillStyle = '#8b98ad'; g.textAlign = 'right'; g.fillText(T('Events'), x0 - 4, ye + 5);
    // now
    const xn = tx(Sim.t, x0, w);
    g.strokeStyle = '#e8a33d'; g.beginPath(); g.moveTo(xn, y0); g.lineTo(xn, H - 14); g.stroke();
    g.fillStyle = '#e8a33d'; g.beginPath(); g.arc(xn, ys(Climate.seaLevel(Sim.t)), 3.5, 0, 7); g.fill();
    // label
    g.textAlign = 'left'; g.fillStyle = '#dfe7f3'; g.font = '11px Inter';
    g.fillText(T('Sea level (LR04-shaped reconstruction) — glacial cycles shift from 41 kyr to 100 kyr rhythm'), x0 + 6, y0 + 10);
  }

  // statistics: world population by lineage (log), and your group's traits over time
  function drawStats(cv) {
    if (!cv.offsetParent) return;
    const { g, w: W, h: H } = setup(cv);
    g.clearRect(0, 0, W, H);
    const S = Sim, hist = S.worldHist || [];
    const half = W / 2 - 10;
    // left: population by lineage
    const x0 = 46, w = half - 56, y0 = 14, h = H - 34;
    g.fillStyle = '#dfe7f3'; g.font = '11px Inter'; g.textAlign = 'left'; g.fillText(T('Hominin population by lineage (log scale)'), x0, 11);
    if (hist.length > 1) {
      const tMax = hist[0][0], tMin = Math.min(hist[hist.length - 1][0], 0);
      const xs = t => x0 + (1 - Math.sqrt(Math.max(0, t - tMin) / Math.max(1, tMax - tMin))) * w; // tMin < 0 once the game runs past the present day
      const ly = v => y0 + h - (Math.log10(Math.max(1, v)) - 3) / 7 * h; // 1e3 … 1e10
      g.strokeStyle = 'rgba(140,170,220,.12)'; g.fillStyle = '#8b98ad'; g.font = '9.5px JetBrains Mono'; g.textAlign = 'right';
      for (let e = 3; e <= 10; e++) { const y = ly(Math.pow(10, e)); g.beginPath(); g.moveTo(x0, y); g.lineTo(x0 + w, y); g.stroke(); g.fillText(zhN(Math.pow(10, e)) || (e >= 9 ? Math.pow(10, e - 9) + 'B' : e >= 6 ? Math.pow(10, e - 6) + 'M' : Math.pow(10, e - 3) + 'k'), x0 - 3, y + 3); }
      const lids = new Set(); for (const r of hist) for (const k in r[2]) lids.add(+k);
      for (const id of lids) {
        const L = S.lin(id); if (!L) continue;
        g.strokeStyle = L.color; g.lineWidth = 1.4; g.beginPath(); let on = false;
        for (const r of hist) { const v = r[2][id]; if (!v) { on = false; continue; } const X = xs(r[0]), Y = ly(v); on ? g.lineTo(X, Y) : g.moveTo(X, Y); on = true; }
        g.stroke();
      }
      g.strokeStyle = '#ffffff'; g.lineWidth = 1.8; g.setLineDash([4, 3]); g.beginPath(); hist.forEach((r, i) => { const X = xs(r[0]), Y = ly(r[1]); i ? g.lineTo(X, Y) : g.moveTo(X, Y); }); g.stroke(); g.setLineDash([]);
      g.textAlign = 'center'; g.fillStyle = '#8b98ad';
      axisLabels(g, endsFirst([tMax, tMax / 4, tMax / 16, tMax / 100, 0].filter((v, i, a) => a.indexOf(v) === i)).map(tt => [xs(tt), fmtT(Math.round(tt / 1000) * 1000)]), H - 4, 2, x0 + w + 8);
    }
    // right: any metric over time for your people, compared with others
    const d = S.deme(S.trackedId);
    const X0 = half + 40, Wd = W - X0 - 14;
    const key = (UI.ui.statKey) || 'trait:brain', cmp = UI.ui.statCmp || 'lineages';
    const M = statMetric(key);
    // the metric is named by the selector above the chart
    const sets = [];
    if (d) sets.push({ d, main: true });
    const alive = S.alive().filter(x => x !== d && x.sHist && x.sHist.length > 1);
    if (cmp === 'mine' && d) for (const x of alive.filter(x => x.lineage === d.lineage).sort((p, q) => q.total - p.total).slice(0, 6)) sets.push({ d: x });
    else if (cmp === 'lineages') { const best = {}; for (const x of alive) if (!d || x.lineage !== d.lineage) if (!best[x.lineage] || x.total > best[x.lineage].total) best[x.lineage] = x; for (const x of Object.values(best)) sets.push({ d: x }); }
    else if (cmp === 'all') for (const x of alive.sort((p, q) => q.total - p.total).slice(0, 14)) sets.push({ d: x });
    const histOf = x => (M.hist ? M.hist(x) : x.sHist) || []; // population-genetics metrics keep their own rows (d.uHist)
    let tMax = -Infinity; for (const s of sets) if (histOf(s.d).length) tMax = Math.max(tMax, histOf(s.d)[0][0]);
    if (!sets.length || tMax <= Math.min(0, S.t)) { g.fillStyle = '#8b98ad'; g.fillText(T('Not enough history yet'), X0, 30); }
    else {
      const tMin = Math.min(0, S.t), xs = tt => X0 + (1 - Math.sqrt(Math.max(0, tt - tMin) / Math.max(1, tMax - tMin))) * Wd;
      const ys = v => y0 + h - M.norm(v) * h;
      g.strokeStyle = 'rgba(140,170,220,.12)'; g.fillStyle = '#8b98ad'; g.font = '9.5px JetBrains Mono'; g.textAlign = 'right';
      for (const f of [0, 0.25, 0.5, 0.75, 1]) { const y = y0 + h - f * h; g.beginPath(); g.moveTo(X0, y); g.lineTo(X0 + Wd, y); g.stroke(); g.fillText(M.tick(f), X0 - 4, y + 3); }
      const labels = [];
      for (const s of sets.slice().reverse()) {
        const hs = histOf(s.d); if (hs.length < 2) continue;
        const L = S.lin(s.d.lineage);
        g.strokeStyle = s.main ? '#ffffff' : L.color; g.globalAlpha = s.main ? 1 : 0.75; g.lineWidth = s.main ? 2.2 : 1.2; g.beginPath();
        hs.forEach((r, i) => { const v = M.get(r); const X = xs(r[0]), Y = ys(v); i ? g.lineTo(X, Y) : g.moveTo(X, Y); }); g.stroke(); g.globalAlpha = 1;
        const last = hs[hs.length - 1]; labels.push({ y: ys(M.get(last)), txt: (s.main ? '★ ' : '') + (s.d.label || s.d.name).replace(/^(.{24}).+$/, '$1…') + ' ' + M.fmt(M.get(last)), col: s.main ? '#fff' : L.color });
      }
      labels.sort((p, q) => p.y - q.y); let lastY = -99;
      g.textAlign = 'right'; g.font = '9.5px Inter';
      for (const l of labels) { const y = Math.max(l.y, lastY + 11); lastY = y; if (y > y0 + h + 4) break; g.fillStyle = l.col; g.fillText(l.txt, X0 + Wd, y + 3); }
      g.textAlign = 'center'; g.fillStyle = '#8b98ad'; g.font = '9.5px JetBrains Mono';
      g.fillText(fmtT(Math.round(tMax / 1000) * 1000), X0 + 20, H - 4); g.fillText(T('now'), X0 + Wd - 10, H - 4);
    }
  }
  // metrics stored in d.sHist rows: [t, population, skills, ...traits, ...alleles]
  function statMetric(key) {
    const S = Sim, [kind, k] = key.split(':');
    if (kind === 'pop') return { label: T('Population (log scale)'), get: r => r[1], norm: v => Math.max(0, Math.min(1, (Math.log10(Math.max(1, v)) - 2) / 8)), tick: f => { const e = 2 + f * 8; const z = zhN(Math.round(Math.pow(10, e))); if (z) return z; return e >= 9 ? Math.round(Math.pow(10, e - 9)) + 'B' : e >= 6 ? Math.round(Math.pow(10, e - 6)) + 'M' : e >= 3 ? Math.round(Math.pow(10, e - 3)) + 'k' : Math.round(Math.pow(10, e)); }, fmt: v => fmtPop(v) };
    if (kind === 'skills') return { label: T('Number of established skills'), get: r => r[2], norm: v => v / 50, tick: f => Math.round(f * 50), fmt: v => Math.round(v) };
    if (kind === 'uni') { const i = { ydiv: 1, auto: 2, y: 3, mt: 4 }[k] || 1; return { label: k === 'ydiv' ? T('Y diversity: father lines vs mother lines') : k === 'y' ? T('Own-lineage share of Y chromosomes') : k === 'mt' ? T('Own-lineage share of mtDNA') : T('Own-lineage share of the genome'), hist: x => x.uHist, get: r => r[i], norm: v => v, tick: f => Math.round(f * 100) + '%', fmt: v => Math.round(v * 100) + '%' }; }
    if (kind === 'trait') { const i = 3 + S.TRAIT_KEYS.indexOf(k), def = S.TRAITS[k]; const pct = !def.unit; return { label: T('{name} — your people (white) vs others', { name: def.n }), get: r => r[i], norm: v => (v - def.min) / (def.max - def.min), tick: f => { const v = def.min + f * (def.max - def.min); return pct ? Math.round(v * 100) + '%' : (def.max > 30 ? Math.round(v) : v.toFixed(1)); }, fmt: v => pct ? Math.round(v * 100) + '%' : (def.unit === 'yrs' ? T('{n} y', { n: def.max > 30 ? Math.round(v) : v.toFixed(1) }) : (def.max > 30 ? Math.round(v) : v.toFixed(1)) + (def.unit === 'cc' ? ' cc' : def.unit === 'kg' ? ' kg' : '×')) }; }
    const i = 3 + S.TRAIT_KEYS.length + S.ALLELE_KEYS.indexOf(k), A = S.ALLELES[k];
    return { label: T('{name} ({gene}) — allele frequency', { name: A.n, gene: A.gene }), get: r => r[i] || 0, norm: v => v, tick: f => Math.round(f * 100) + '%', fmt: v => Math.round(v * 100) + '%' };
  }
  return { drawStats, draw, drawClimate, laneAt, setHover, fmtPop, tx, view, setView, setLevel, scrollBy };
})();
