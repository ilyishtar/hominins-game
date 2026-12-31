// =====================================================================
// End screens: a review of the run when your lineage dies out or the
// game reaches the present day. Prehistoric peoples are judged by what
// future scientists could find (genome, bones, tools, ghost ancestry);
// peoples who reached the age of states by what history remembers.
// Every verdict follows from the run: how many lived, for how long,
// where, how their remains were kept, and who carries their genes.
// =====================================================================
'use strict';

const EndScreen = (() => {
  const S = Sim, W = World;
  const T = window.T || ((s, v) => v ? s.replace(/\{(\w+)\}/g, (m, k) => v[k] != null ? v[k] : m) : s);
  const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
  const fmtPop = p => { const z = window.I18n ? I18n.num(p) : null; return z != null ? z : Tree.fmtPop(p); };
  const SEP = () => window.I18n && I18n.lang === 'zh' ? '、' : ', ';
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
  const when = t => UI.fmtShort(t);
  // an icon slot: js/icons.js swaps in assets/icons/<cat>/<id>.png once it exists; the emoji stays until then
  const ico = (id, e, ctx) => `<span data-icon="${id}"${ctx ? ` data-ictx="${ctx}"` : ''}>${e}</span>`;
  const span = y => y >= 10000 ? T('{n} kyr', { n: Math.round(y / 1000).toLocaleString() }) : T('{n} years', { n: Math.round(y).toLocaleString() });

  // a fixed roll per lineage, so reopening the screen or reloading gives the same verdict
  function rng(L) {
    let a = (L.id * 2654435761 ^ Math.round(L.born) ^ Math.round((L.died || 0) * 7)) >>> 0;
    return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  // how hard palaeoanthropologists search each region, and how well bones survive there (acid rainforest soils keep almost nothing)
  const EFFORT = [1.0, 1.2, 0.15, 0.5, 0.3, 1.0, 1.3, 0.4, 0.45, 0.25, 0.7, 0.4, 0.3, 0.5, 0.6, 0.4, 0.3, 0];

  function demesOf(L) { return S.demes.filter(x => x.lineage === L.id); }
  const hasAny = (ds, k) => ds.some(x => x.techs && x.techs.has(k));

  function lifeStats(L) {
    const h = L.hist || [];
    let py = 0, tw = 0, pk = 0, pkT = L.born;
    for (let i = 1; i < h.length; i++) {
      const dt = Math.abs(h[i - 1][0] - h[i][0]), p = 0.5 * (h[i - 1][1] + h[i][1]);
      py += p * dt; tw += p * dt * h[i][0];
    }
    for (const [t, p] of h) if (p > pk) { pk = p; pkT = t; }
    return { py, tMid: py > 0 ? tw / py : L.born, peak: Math.max(pk, L.peak || 0), peakT: pkT };
  }

  // ---------------- what future scientists find ----------------
  function discovery(L, legacy, carriers) {
    const r = rng(L), ds = demesOf(L), st = lifeStats(L);
    const regs = new Set([L.region, L.lastRegion, ...(L.regions ? [...L.regions] : [])].filter(x => x !== undefined && x !== null));
    let eff = 0; for (const g of regs) eff += EFFORT[g] || 0; eff = regs.size ? eff / regs.size : 0.5;
    const cave = ds.length ? ds.reduce((s, x) => s + clamp((x.traits.cave || 0) + 2 * ((x.env && x.env.karstUse) || 0), 0, 1), 0) / ds.length : 0;
    const burial = hasAny(ds, 'burial');
    const age = 0.35 + 0.65 * Math.exp(-st.tMid / 1.5e6);
    // expected number of individuals that fossilise and are found
    const lam = st.py / 5e9 * age * (burial ? 4 : 1) * (1 + 2 * cave) * eff;
    const bones = r() < 1 - Math.exp(-lam) ? Math.max(1, Math.round(lam * (0.5 + r()))) : 0;
    const pGen = L.ghost ? (L.ghost.sampled ? 1 : 0) : (S.t < 450000 || (L.died !== null && L.died < 450000)) ? 1 - Math.exp(-(L.dnaH || 0)) : 0;
    const genome = r() < pGen;
    const ghost = carriers.some(c => c.anc[L.id] >= 0.02) || legacy >= 0.0005;
    const tier = ds.length ? Math.max(...ds.map(x => Bio.toolTier(x))) : 0;
    const symbolic = hasAny(ds, 'symbolism'), monuments = hasAny(ds, 'monuments');
    // stone outlasts bone, but a small, short-lived people leaves few sites to find
    const lamA = st.py / 3e8 * (1 + tier) * (symbolic ? 2 : 1) * Math.max(0.15, eff);
    const tools = r() < 1 - Math.exp(-lamA);
    return { bones, lam, genome, pGen, ghost, tier, tools, symbolic, monuments, burial, eff, cave, st };
  }

  function verdict(f) {
    if (f.genome && f.bones >= 4) return { ic: ico('end-textbook-species', '🦴🧬', 'ping'), h: T('Known from bones and genomes'), p: T('Like the Neanderthals: a fossil record, sequenced genomes and a place in every textbook.') };
    if (f.genome) return { ic: ico('end-genome-only', '🧬', 'ping'), h: T('Known from a genome'), p: T('Like the Denisovans: a genome from a scrap of bone, and a name, but hardly a face.') };
    if (f.bones && f.ghost) return { ic: ico('end-bones-and-ghost', '🦴👻', 'ping'), h: T('Bones and a ghost'), p: T('Fossils in the ground and their ancestry in living people, but no genome to prove the two are the same people.') };
    if (f.bones) return { ic: f.bones >= 4 ? ico('end-fossil-species', '🦴', 'ping') : ico('end-few-bones', '🦴', 'ping'), h: f.bones >= 4 ? T('Known from fossils') : T('A few bones'), p: T('Like Homo naledi or H. floresiensis: known from bones alone, with no trace in living genomes.') };
    if (f.ghost) return { ic: ico('end-ghost-population', '👻', 'ping'), h: T('A ghost population'), p: T('No bones, no genome: only a statistical signal in living genomes shows they existed.') };
    if (f.tools) return { ic: ico('end-tools-only', '🪨', 'ping'), h: T('Tools without makers'), p: T('Their stone tools survive, credited to other peoples or to no one.') };
    return { ic: ico('end-lost-to-time', '🌫', 'ping'), h: T('Lost to time'), p: T('Nothing they left behind will ever be found. Only the game remembers them.') };
  }

  function evidenceRows(L, f, legacy, carriers) {
    const R = [];
    const g = f.genome ? T('Sequenced. Remains kept in cold ground or caves yield a genome.')
      : f.pGen > 0.02 ? T('Not found ({p}% chance): the remains were too few or too warm.', { p: Math.round(f.pGen * 100) })
      : T('None: their remains lay in places too warm, or are too old, for DNA to survive.');
    R.push([ico('end-genome', '🧬'), T('Genome'), g]);
    const b = f.bones >= 30 ? (f.burial ? T('Hundreds of individuals, whole skeletons from burials.') : T('Hundreds of individuals.'))
      : f.bones >= 4 ? T('About {n} individuals.', { n: f.bones })
      : f.bones ? T('{n} fragments: enough to name a species, not to know it well.', { n: f.bones })
      : f.eff < 0.3 ? T('None found: few excavate where they lived, and the soil there destroys bone.') : T('None found.');
    R.push([ico('end-fossils', '🦴'), T('Fossils'), b]);
    const tools = [Bio.TOOL_TIERS[f.tier].n, f.symbolic ? T('ochre, beads and art') : '', f.monuments ? T('monuments') : ''].filter(Boolean);
    R.push([ico('end-archaeology', '🪨'), T('Archaeology'), f.tools || f.monuments ? tools.join(SEP()) : T('No site found: too few people, for too short a time.')]);
    const top = carriers.slice(0, 3).map(c => `${esc(c.name)} ${(c.anc[L.id] * 100).toFixed(1)}%`).join(SEP());
    const gh = legacy < 0.0001 ? T('None: no living people carries their genes.')
      : !f.ghost ? T('{pct}% of living ancestry, too little to detect.', { pct: (legacy * 100).toFixed(2) })
      : f.genome ? T('{pct}% of living ancestry, matched to their genome{top}.', { pct: (legacy * 100).toFixed(2), top: top ? ' (' + top + ')' : '' })
      : T('{pct}% of living ancestry, detected only statistically{top}.', { pct: (legacy * 100).toFixed(2), top: top ? ' (' + top + ')' : '' });
    R.push([ico('end-living-genomes', '👻'), T('In living genomes'), gh]);
    return R;
  }

  // ---------------- the age of states ----------------
  function civ(L) {
    const ST = typeof States !== 'undefined' ? States : null; if (!ST || !ST.E) return null;
    const list = ST.E.list.filter(P => P.lineage === L.id && P.kind !== 'nomad');
    if (!list.length) return null;
    const big = list.reduce((a, P) => (P.peakCells || 0) > (a.peakCells || 0) ? P : a, list[0]);
    const long = list.reduce((a, P) => yrs(P) > yrs(a) ? P : a, list[0]);
    const places = S.places.filter(p => p.lineage === L.id);
    const ds = demesOf(L);
    return {
      list, alive: list.filter(P => P.died === null), big, long,
      empires: list.filter(P => P.firstEmpire || P.kind === 'empire').length,
      dynasties: list.reduce((s, P) => s + (P.dynasties ? P.dynasties.length : 0), 0),
      rulers: list.reduce((s, P) => s + (P.reigns || 0), 0),
      cities: places.filter(p => p.type === 'city' || p.type === 'capital').length,
      monuments: places.filter(p => p.type === 'monument').length,
      ruins: places.filter(p => p.ruined).length,
      writing: hasAny(ds, 'writing'),
    };
  }
  const yrs = P => (P.born - (P.died !== null ? P.died : S.t));
  function civRows(C) {
    const R = [];
    R.push([ico('state-state', '🏛'), T('States'), C.alive.length ? T('{n} founded, {k} still standing.', { n: C.list.length, k: C.alive.length }) : T('{n} founded, none still standing.', { n: C.list.length })]);
    R.push([ico('place-capital', '👑'), T('Greatest'), T('{p} ({from}–{to}): {pop} people across {c} provinces at its height.', { p: '<b>' + esc(C.big.name) + '</b>', from: when(C.big.born), to: C.big.died !== null ? when(C.big.died) : T('today'), pop: fmtPop(C.big.peak || C.big.pop || 0), c: C.big.peakCells || C.big.cells || 0 })]);
    if (C.long !== C.big) R.push([ico('end-longest-lived', '⏳'), T('Longest-lived'), T('{p}, {y}.', { p: esc(C.long.name), y: span(yrs(C.long)) })]);
    R.push([ico('end-dynasties', '📜'), T('Rulers'), T('{e} empires, {d} dynasties, {r} reigns', { e: C.empires, d: C.dynasties.toLocaleString(), r: C.rulers.toLocaleString() })]);
    R.push([ico('end-cities', '🏙'), T('Cities'), T('{c} towns and capitals, {m} monuments, {r} in ruins.', { c: C.cities, m: C.monuments, r: C.ruins })]);
    return R;
  }
  function civVerdict(L, C, f) {
    if (L.died === null) return C.alive.length
      ? { ic: ico('end-living-history', '🏛', 'ping'), h: T('Living history'), p: T('Your states still stand: their own chroniclers keep the record.') }
      : { ic: ico('end-remembered', '📜', 'ping'), h: T('Remembered in history'), p: T('Your states have fallen, but your people live on and keep their past.') };
    if (!C.writing) return { ic: ico('end-ruins-without-texts', '🏚', 'ping'), h: T('Ruins without texts'), p: T('Archaeologists map their cities and graves, but no word of theirs survives; their name is the one others gave them.') };
    // a bilingual inscription or a living daughter tongue lets the script be read; a larger realm leaves more texts to try
    const r = rng(L); r(); r(); r();
    const pRead = clamp(0.25 + 0.5 * Math.min(1, (C.big.peakCells || 0) / 60), 0, 0.9);
    return r() < pRead
      ? { ic: ico('end-deciphered', '📜', 'ping'), h: T('Deciphered'), p: T('Their script is read: kings, laws and wars come back from the clay and stone.') }
      : { ic: ico('end-undeciphered', '🔣', 'ping'), h: T('An undeciphered script'), p: T('Thousands of inscriptions no one can read, like Linear A or the Indus script.') };
  }

  // ---------------- layout ----------------
  function rows(R) { return '<div class="er-rows">' + R.map(([ic, k, v]) => `<div class="er-ic">${ic}</div><div class="er-k">${k}</div><div class="er-v">${v}</div>`).join('') + '</div>'; }
  function head(V) { return `<div class="er-verdict"><div class="er-vic">${V.ic}</div><div><div class="er-vh">${V.h}</div><div class="er-vp">${V.p}</div></div></div>`; }

  // population of the lineage over time (log scale), with your milestones
  function chart(L) {
    const h = (L.hist || []).filter(x => x[1] > 0); if (h.length < 2) return '';
    const W0 = 560, H0 = 96, pad = 4, t0 = h[0][0], t1 = Math.min(...h.map(x => x[0])), ts = Math.max(1, t0 - t1);
    const lmax = Math.log10(Math.max(...h.map(x => x[1]))), lmin = Math.max(0, Math.min(...h.map(x => Math.log10(x[1]))) - 0.2), ls = Math.max(0.5, lmax - lmin);
    const X = t => pad + (t0 - t) / ts * (W0 - 2 * pad), Y = p => H0 - pad - (Math.log10(Math.max(1, p)) - lmin) / ls * (H0 - 2 * pad);
    const pts = h.map(([t, p]) => `${X(t).toFixed(1)},${Y(p).toFixed(1)}`).join(' ');
    const ms = Object.entries(S.milestones || {}).filter(([id, t]) => t <= t0 && t >= t1).map(([id, t]) => {
      const M = S.MILESTONES.find(m => m.id === id); return M ? `<g><circle cx="${X(t).toFixed(1)}" cy="${H0 - 3}" r="3" fill="#f0b45a"/><title>${DETAILS(esc(M.n), when(t))}</title></g>` : '';
    }).join('');
    return `<div class="er-chart"><svg viewBox="0 0 ${W0} ${H0}" preserveAspectRatio="none" role="img" aria-label="${T('Population over time')}">
      <polyline points="${X(t0)},${H0 - pad} ${pts} ${X(t1)},${H0 - pad}" fill="${L.color}33" stroke="none"/>
      <polyline points="${pts}" fill="none" stroke="${L.color}" stroke-width="1.6" vector-effect="non-scaling-stroke"/>${ms}</svg>
      <div class="er-axis"><span>${when(t0)}</span><span>${SEQ(T('peak {p}', { p: fmtPop(lifeStats(L).peak) }), `<span style="color:#f0b45a">●</span> ${T('milestones')}`)}</span><span>${when(t1)}</span></div></div>`;
  }

  function runRows(L) {
    const st = lifeStats(L), R = [];
    const P0 = S.plStart;
    if (P0) R.push([ico('end-guided', '🧭'), T('Guided'), T('{from} to {to} ({y})', { from: when(P0.t), to: L.died !== null ? when(L.died) : T('today'), y: span(P0.t - (L.died !== null ? L.died : S.t)) })]);
    R.push([ico('end-peak', '👥'), T('Peak'), T('{p} people, {t}', { p: fmtPop(st.peak), t: when(st.peakT) })]);
    const regs = L.regions ? [...L.regions] : [];
    if (regs.length) R.push([ico('end-regions', '🗺'), T('Regions'), regs.map(g => W.REGIONS[g]).join(SEP())]);
    const kids = S.lineages.filter(X => X.parent === L.id || X.parent2 === L.id);
    if (kids.length) R.push([ico('event-speciation', '🌿'), T('Daughter lineages'), kids.map(X => esc(S.linCommon(X)) + (X.died !== null ? T(' (extinct)') : '')).join(SEP())]);
    R.push([ico('ui-milestone-done', '🏆'), T('Score'), T('{score} ({n} of {total} milestones)', { score: S.score(), n: Object.keys(S.milestones || {}).length, total: S.milestoneList().length })]);
    { const M = S.mode || {}, on = [M.guided && T('Guided from Above'), M.thunderdome && T('Thunderdome')].filter(Boolean); if (on.length) R.push([ico('ui-milestone-done', '🏆'), T('Game modes'), on.join(SEP())]); } /* the modes this game was played with (Sim.mode) */
    return R;
  }

  // ---------------- the two endings ----------------
  function extinct(L) {
    // the screen opens as the last group dies, a moment before the lineage itself is marked extinct
    if (L.died === null) L = Object.assign(Object.create(L), { died: S.t });
    const { res } = S.globalAncestry(), legacy = res[L.id] || 0;
    const carriers = S.alive().filter(x => (x.anc[L.id] || 0) > 0.001).sort((a, b) => b.anc[L.id] - a.anc[L.id]);
    const f = discovery(L, legacy, carriers), C = civ(L);
    const V = C ? civVerdict(L, C, f) : verdict(f);
    return `<div class="endrep"><h2>${T('The last {name}', { name: esc(S.linCommon(L)) })}</h2>
      <p class="er-sub">${T('Your lineage {name} is extinct, {date}.', { name: esc(S.linName(L)), date: UI.fmtDate(S.t) })}</p>
      ${head(V)}
      ${C ? `<h3>${T('How history remembers them')}</h3>${rows(civRows(C))}` : ''}
      <h3>${C ? T('What else survives') : T('What future scientists find')}</h3>${rows(evidenceRows(L, f, legacy, carriers))}
      <h3>${T('Your run')}</h3>${chart(L)}${rows(runRows(L))}
      <p class="small">${T('Choose another population to continue.')}</p></div>`;
  }

  // the present day: the world, then your people's story
  function present(d, L, world) {
    const C = L ? civ(L) : null;
    let h = `<div class="endrep"><h2>${C ? T('The present day: your civilisation') : T('The present day')}</h2>`;
    if (L && C) h += head(civVerdict(L, C, null)) + `<h3>${T('How history remembers you')}</h3>` + rows(civRows(C));
    if (L) h += `<h3>${T('Your run')}</h3>` + chart(L) + rows(runRows(L));
    return h + `<h3>${T('The world')}</h3>${world}</div>`;
  }

  return { extinct, present, discovery, civ };
})();
