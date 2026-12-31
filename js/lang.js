// =====================================================================
// Lang: a small simulator of language descent, used for names.
//
// Every lineage starts with a proto-language. Languages descend with
// their peoples: a new deme inherits its nearest kin's language and
// drifts; hybrids mix two parents; rulers lend words and, over time,
// their language. Each language has a phoneme inventory, syllable
// templates, optional tones and a lexicon of name-forming roots and
// affixes. Regular sound changes (lenition, palatalisation, loss of
// final consonants, vowel shifts, tonogenesis…) apply over time, so
// sister languages stay recognisably related, while names coined long
// ago keep their old forms.
//
// Biology and environment shape what a language can sound like:
//  - the `language` trait: low capacity → small inventory, simple CV syllables;
//  - founder effects: small or island colonies lose phonemes (Atkinson 2011; contested);
//  - climate: warm, humid homes favour tones and open syllables, cold dry ones allow
//    clusters (Everett, Blasi & Roberts 2015; Maddieson & Coupé 2015) — speculative and contested;
//  - archaic vocal tracts (small brains, as a crude proxy) have fewer vowels — speculative.
// Loaded after biology.js and before sim.js; reads Sim and World only at run time.
// =====================================================================
'use strict';

const Lang = (() => {
  const rnd = Math.random;
  const pick = (a, r = rnd) => a[Math.floor(r() * a.length)];
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
  // consonants with rough cross-linguistic frequency (how often a language has them)
  const CONS = { p: 0.85, t: 0.95, k: 0.95, m: 0.95, n: 0.97, s: 0.85, l: 0.75, r: 0.7, w: 0.8, y: 0.85, h: 0.6, b: 0.65, d: 0.6, g: 0.55,
    ng: 0.45, sh: 0.4, ch: 0.35, j: 0.3, z: 0.3, f: 0.4, v: 0.25, kh: 0.25, q: 0.15, ts: 0.2, th: 0.15, gh: 0.15, ny: 0.3, tl: 0.05, x: 0.05 };
  const VOWS = { a: 1, i: 0.95, u: 0.9, e: 0.75, o: 0.75, aa: 0.2, ii: 0.15, uu: 0.15, ai: 0.25, au: 0.2 };
  const CORE_V = ['a', 'i', 'u'];
  const SEMS = ['people', 'land', 'river', 'mountain', 'city', 'king', 'sun', 'horse', 'water', 'stone', 'fire', 'sky', 'forest', 'grain', 'great', 'old', 'new', 'red', 'white', 'black', 'gold', 'god', 'lion', 'wolf'];
  const AFF = ['people', 'land', 'city', 'dyn', 'person'];
  // habitat words: each language names things from its own world (a subset chosen from its speakers' env, see pickHab);
  // their roots live in lang.roots beside SEMS, so they share sound change but not SEMS-based similarity or relex
  const HAB = {
    cold: ['ice', 'snow', 'bear', 'elk', 'salmon', 'pine', 'birch', 'reindeer', 'seal', 'fox', 'fjord'],
    warm: ['palm', 'jaguar', 'rice', 'bamboo', 'reed', 'crocodile', 'parrot', 'yam', 'monkey', 'swamp'],
    dry: ['sand', 'camel', 'steppe', 'millet', 'cattle', 'eagle', 'oasis', 'date', 'salt', 'dune'],
    mild: ['oak', 'deer', 'cedar', 'boar', 'olive', 'vine', 'maize', 'hawk', 'hill', 'meadow'],
    water: ['island', 'lake', 'sea', 'coast', 'shell', 'whale', 'fish', 'reef', 'bay'],
  };
  const HAB_GEO = ['ice', 'snow', 'fjord', 'swamp', 'reed', 'steppe', 'oasis', 'sand', 'dune', 'salt', 'hill', 'meadow', 'island', 'lake', 'sea', 'coast', 'reef', 'bay'];
  const HAB_BEAST = ['bear', 'elk', 'salmon', 'reindeer', 'seal', 'fox', 'jaguar', 'crocodile', 'parrot', 'monkey', 'camel', 'cattle', 'eagle', 'deer', 'boar', 'hawk', 'whale'];
  const L = { langs: {}, deme: {}, lin: {}, fam: {}, hist: {}, next: 1, lastT: null, cogN: 0 }; // fam: family id → its root language (see newFam); hist: real language → its standard (see seedHistorical)
  // cognate classes: lang.cog[meaning] names the ancestral word a root descends from, so two languages can share a word
  // after sound change has made the forms differ (Latin aqua, Spanish agua). Relexification and loans change the class.
  const newCog = () => 'c' + (L.cogN = (L.cogN || 0) + 1);

  // ---------------- building a language ----------------
  function env(d) {
    // biology and climate of the speakers (0..1 factors)
    if (!d || typeof World === 'undefined') return { cap: 0.7, warmWet: 0.5, coldDry: 0.3, small: false, archaic: false };
    const c = typeof Sim !== 'undefined' && Sim.cellAt ? Sim.cellAt(d.lat, d.lon) : -1;
    const T = c >= 0 && World.T ? World.T[c] : 15, M = c >= 0 && World.M ? World.M[c] : 0.5;
    return { cap: clamp(d.traits ? d.traits.language : 0.7, 0, 1), warmWet: clamp((T - 14) / 12, 0, 1) * clamp((M - 0.35) / 0.4, 0, 1),
      coldDry: clamp((6 - T) / 16, 0, 1) * clamp((0.55 - M) / 0.35, 0, 1), small: (d.total || 1e9) < 4000 || (d.env && d.env.island), archaic: d.traits ? d.traits.brain < 1150 : false };
  }
  function makeProto(e) {
    const nC = Math.round(6 + 16 * e.cap), nV = e.archaic ? 3 : Math.round(3 + 3 * e.cap + rnd() * 1.5);
    const C = Object.keys(CONS).filter(k => rnd() < CONS[k]).sort((a, b) => CONS[b] - CONS[a] + (rnd() - 0.5) * 0.4).slice(0, nC);
    for (const k of ['t', 'k', 'm', 'n']) if (!C.includes(k)) C.push(k);
    let V = CORE_V.slice(); for (const k of Object.keys(VOWS).filter(v => !CORE_V.includes(v) && VOWS[v] > 0).sort((a, b) => VOWS[b] - VOWS[a] + (rnd() - 0.5) * 0.5)) if (V.length < nV) V.push(k);
    const tpl = ['CV', 'CV', 'CV', 'V'];
    if (e.cap > 0.35) tpl.push('CVC', 'CV');
    if (e.cap > 0.55 && rnd() < 0.3 + 0.6 * e.coldDry) tpl.push('CCV', 'CVCC');
    if (e.warmWet > 0.4) tpl.push('CV', 'V', 'CVN');
    const tones = e.cap > 0.5 && rnd() < 0.15 + 0.6 * e.warmWet;
    const lang = { id: L.next++, parent: null, born: now(), C, V, tpl, tones, roots: {}, aff: {}, cog: {}, changes: 0, env: e };
    typOf(lang);
    for (const s of SEMS) { lang.roots[s] = word(lang, rnd() < 0.55 ? 1 : 2); lang.cog[s] = newCog(); }
    for (const a of AFF) lang.aff[a] = { pos: rnd() < 0.7 ? 'suf' : 'pre', w: word(lang, 1, true) };
    return lang;
  }
  // a word is a list of syllables; a syllable is a list of phoneme tokens, ending with a tone number (1–4) in tonal languages
  function syllable(lang, light) {
    const t = light ? pick(['CV', 'V', 'CV']) : pick(lang.tpl);
    const s = [], afterV = () => s.some(isV);
    const of = set => { const a = lang.C.filter(c => set.includes(c)); return a.length ? pick(a) : null; };
    for (let i = 0; i < t.length; i++) {
      const ch = t[i];
      if (ch === 'V') s.push(pick(lang.V));
      else if (ch === 'N') s.push(lang.C.includes('ng') && rnd() < 0.5 ? 'ng' : 'n');
      else if (!afterV()) s.push(t[i + 1] === 'C' ? pick(lang.C.filter(c => ['p', 'b', 't', 'd', 'k', 'g', 'f', 's'].includes(c))) || 't' : s.length ? (of(['r', 'l', 'w', 'y']) || '') : pick(lang.C)); // onset: a stop or fricative may take a liquid or glide
      else s.push(t[i + 1] === 'C' ? (of(['n', 'm', 'r', 'l', 's']) || 'n') : s.length && !isV(s[s.length - 1]) ? (of(['t', 'k', 's']) || 't') : (of(['n', 'm', 'ng', 'r', 'l', 's', 't', 'k', 'p']) || 'n')); // coda: sonorants, s and plain stops
    }
    for (let i = s.length - 1; i >= 0; i--) if (s[i] === '') s.splice(i, 1);
    if (lang.tones) s.push(1 + Math.floor(rnd() * 4));
    return s;
  }
  function word(lang, n, light) { let w = [syllable(lang, light)]; for (let i = 1; i < n; i++) w = join(w, [syllable(lang, light)]); return w; }
  // at a join, vowel meeting vowel takes a consonant; a consonant meeting a cluster loses one (keeps names pronounceable)
  // KEEP: while an attested language names (see name), compounds keep their clusters (Goldfield, not Golfield) and a vowel
  // meeting a vowel elides the first (Monte + azul → Montazul) instead of taking a random consonant
  let KEEP = false;
  function join(a, b) {
    const w = cloneWord(a).concat(cloneWord(b));
    if (KEEP) {
      const i = a.length, q = w[i - 1], s = w[i];
      if (q && s) { const segs = q.filter(x => !isT(x)), last = segs[segs.length - 1]; if (isV(last) && isV(s[0]) && segs.length > 1) q.splice(q.lastIndexOf(last), 1); }
      return w;
    }
    for (let i = 1; i < w.length; i++) {
      const p = w[i - 1].filter(x => !isT(x)), s = w[i], last = p[p.length - 1];
      if (isV(last) && isV(s[0])) s.unshift(pick(['n', 'r', 'l', 'm', 'k', 't'].filter(c => a.length && true)));
      else if (!isV(last) && !isV(s[0]) && s[1] !== undefined && !isT(s[1]) && !isV(s[1])) s.shift();
      else if (!isV(last) && !isV(s[0]) && p.length >= 2 && !isV(p[p.length - 2])) { const q = w[i - 1]; q.splice(q.lastIndexOf(last), 1); }
    }
    return w;
  }
  const cloneWord = w => w.map(s => s.slice());
  // ---------------- typology profile ----------------
  // Each language carries lang.typ, a family profile its daughters inherit with small changes, so sister languages keep
  // diverging the same way rather than all drifting to one end state. Three independent slots:
  //   typ.snd   sound-change tendencies   (makeSnd / mutateSnd, sound change section)
  //   typ.orth  spelling conventions      (makeOrth / mutateOrth, romanised names section)
  //   typ.morph word building & lexicon   (makeMorph / mutateMorph, romanised names section)
  // Saves from before this have no typ: typOf fills any missing slot on first use.
  function typOf(lang) {
    const t = lang.typ || (lang.typ = {});
    if (!t.snd) t.snd = makeSnd(lang);
    if (!t.orth) t.orth = makeOrth(lang);
    if (!t.morph) t.morph = makeMorph(lang);
    return t;
  }
  function inheritTyp(l, src) {
    const t = typOf(src);
    l.typ = JSON.parse(JSON.stringify(t));
    mutateSnd(l.typ.snd, l); if (!(src.std >= 0.5)) mutateOrth(l.typ.orth, l); mutateMorph(l.typ.morph, l); // a written standard keeps its spelling
  }
  function cloneLang(src) {
    const l = Object.assign({}, src, { id: L.next++, parent: src.id, born: now(), C: src.C.slice(), V: src.V.slice(), tpl: src.tpl.slice(), roots: {}, aff: {}, cog: Object.assign({}, src.cog || {}), changes: 0 });
    inheritTyp(l, src);
    for (const k in src.roots) l.roots[k] = cloneWord(src.roots[k]);
    for (const k in src.aff) l.aff[k] = { pos: src.aff[k].pos, w: cloneWord(src.aff[k].w) };
    return l;
  }
  const now = () => typeof Sim !== 'undefined' ? Sim.t : 0;

  // ---------------- sound change ----------------
  // vowels that (almost) only sound change creates: front rounded (umlaut, harmony), nasal (a vowel absorbing its coda
  // nasal), long mid and rising diphthongs (open-syllable lengthening, Romance breaking). Rare in protos.
  Object.assign(VOWS, { 'ü': 0.06, 'ö': 0.05, 'ã': 0.04, 'ẽ': 0.03, 'õ': 0.03, ee: 0.08, oo: 0.08, ie: 0.04, uo: 0.03 });
  // Historical languages are written in their own spelling (js/lang-data.js), so any letter whose base is a vowel counts
  // as one (é, ø, å, ı, ơ…). The glides y and w stay consonants.
  const VCACHE = new Map();
  const isV = p => {
    if (VOWS[p] !== undefined) return true;
    if (typeof p !== 'string' || !p || p === 'y' || p === 'w') return false;
    let v = VCACHE.get(p);
    if (v === undefined) { v = /^[aeiouyæøœəɛɔıåäöü]+$/i.test(p.normalize('NFD').replace(/[̀-ͯ]/g, '')); VCACHE.set(p, v); }
    return v;
  };
  const isT = p => typeof p === 'number';
  const FRONT = new Set(['i', 'e', 'ii', 'ee', 'ie', 'ü', 'ö', 'ẽ']), BACKLOW = new Set(['a', 'o', 'aa', 'oo', 'ã', 'õ', 'uo']);
  const SHORT = new Set(['a', 'e', 'i', 'o', 'u']), LIQ = new Set(['r', 'l', 'w', 'y']), GLIDE = new Set(['w', 'y', 'h']);
  const OBS = new Set(['p', 'b', 't', 'd', 'k', 'g', 'f', 'v', 's', 'z', 'sh', 'th', 'kh', 'gh', 'x', 'q']);
  const LAB = new Set(['p', 'b', 'f', 'v', 'm', 'w']), VEL = new Set(['k', 'g', 'kh', 'gh', 'x', 'q', 'ng']);
  const RULES = [
    // reductive changes: they merge or delete sounds
    { n: 'lenition', f: { p: 'f', t: 's', k: 'h', b: 'v', d: 'z', g: 'gh' }, ctx: 'intervocalic' },
    { n: 'palatalisation', f: { k: 'ch', g: 'j', t: 'ts', s: 'sh' }, ctx: 'beforeFront' },
    { n: 'devoicing', f: { b: 'p', d: 't', g: 'k', z: 's', v: 'f', j: 'ch' }, ctx: 'any' },
    { n: 'final loss', ctx: 'finalC', tpl: '-' },
    { n: 'vowel raising', f: { e: 'i', o: 'u', aa: 'a', ii: 'i', uu: 'u' }, ctx: 'vowel' },
    { n: 'vowel lowering', f: { i: 'e', u: 'o' }, ctx: 'vowelSome' },
    { n: 'monophthongisation', f: { ai: 'e', au: 'o' }, ctx: 'vowel' },
    { n: 'velar fronting', f: { kh: 'h', gh: 'g', q: 'k', x: 'h' }, ctx: 'any' },
    { n: 'nasal merger', f: { ng: 'n', ny: 'n' }, ctx: 'any' },
    { n: 'rhotacism', f: { s: 'r', z: 'r' }, ctx: 'intervocalic' },
    { n: 'cluster simplification', ctx: 'cluster', tpl: '-' },
    { n: 'fortition', f: { w: 'b', y: 'j', h: 'k' }, ctx: 'initial' },
    // structure-building changes: they make new clusters, closed syllables, vowels and consonants
    { n: 'syncope', fn: syncope, tpl: 'CCV' },
    { n: 'apocope', fn: apocope, tpl: 'CVC' },
    { n: 'epenthesis', fn: epenthesis, tpl: '-' },
    { n: 'prothesis', fn: prothesis },
    { n: 'intervocalic voicing', f: { p: 'b', t: 'd', k: 'g', s: 'z', f: 'v', ch: 'j' }, ctx: 'intervocalic' }, // Western Romance: lupum → lobo
    { n: 'gemination', fn: geminate, tpl: 'CVC' },
    { n: 'vowel harmony', fn: harmony },
    { n: 'umlaut', fn: umlaut },
    { n: 'metathesis', fn: metathesis, tpl: 'CCV' },
    { n: 'nasalisation', fn: nasalise },
    { n: 'diphthongisation', f: { e: 'ie', o: 'uo' }, ctx: 'stressed' }, // Romance breaking: petra → piedra, bonum → buono
    { n: 'lengthening', f: { a: 'aa', e: 'ee', i: 'ii', o: 'oo', u: 'uu' }, ctx: 'openStressed' }, // Middle English open-syllable lengthening
    { n: 'great vowel shift', f: { ii: 'ai', uu: 'au', ee: 'ii', oo: 'uu', aa: 'ee' }, ctx: 'vowel' }, // a chain shift: long vowels rise, the highest break
    { n: 'uvularisation', f: { k: 'q', kh: 'x', g: 'gh' }, ctx: 'beforeBack' }, // velars retract next to low/back vowels (Inuit, Quechua)
    { n: 'nasal assimilation', ctx: 'assim' }, // nasals take the place of the next consonant: n+p → mp, n+k → ngk
    // family-defining shifts
    { n: 'grimm', fam: true, f: { p: 'f', t: 'th', k: 'kh', b: 'p', d: 't', g: 'k' }, ctx: 'any' }, // Grimm's law (Proto-Germanic): *pəter → *fadēr, *kmtom → hund
    { n: 'p-loss', fam: true, fn: plose }, // Proto-Celtic loses *p: *pḷtus → Old Irish lethan; before t or s it becomes ch (*septm → secht)
    { n: 'h-loss', fam: true, fn: hlose }, // h falls silent (Latin habere → Italian avere; Greek psilosis; Cockney)
  ];
  // the building rules work on a word as a list of { p: segments, t: tone } so tones stay at syllable ends.
  // Stress is word-initial throughout (as in Proto-Germanic, Finnish, Old Irish).
  const lastP = x => x.p[x.p.length - 1];
  const isCV = x => x.p.length === 2 && !isV(x.p[0]) && isV(x.p[1]);
  // syncope: an unstressed medial vowel drops (Latin calidus → caldo); pretonic too, before a liquid (ka.ra → kra)
  function syncope(S) {
    if (S.length >= 3 && isCV(S[1]) && isV(lastP(S[0])) && !isV(S[2].p[0])) { S[0].p.push(S[1].p[0]); S.splice(1, 1); }
    else if (S.length === 2 && isCV(S[0]) && OBS.has(S[0].p[0]) && LIQ.has(S[1].p[0]) && isV(S[1].p[1]) && rnd() < 0.5) { S[1].p.unshift(S[0].p[0]); S.splice(0, 1); }
  }
  // apocope: a final unstressed vowel drops (Old French, Middle English final -e): ka.ra → kar
  function apocope(S) { const a = S[S.length - 2], b = S[S.length - 1]; if (a && isCV(b) && isV(lastP(a))) { a.p.push(b.p[0]); S.pop(); } }
  // epenthesis (anaptyxis): a vowel breaks up a cluster: a copy vowel in onsets (Sanskrit svarabhakti, Japanese
  // loanwords: kra → kara), the family's own epenthetic vowel after a coda cluster (kart → kar.ti)
  function epenthesis(S, lang, snd) {
    for (let si = 0; si < S.length; si++) {
      const x = S[si], v = x.p.findIndex(isV); if (v < 0) continue;
      if (v >= 2) { S.splice(si, 0, { p: [x.p.shift(), x.p[v - 1]], t: x.t }); si++; }
      if (x.p.length - 1 - x.p.findIndex(isV) >= 2) { S.splice(si + 1, 0, { p: [x.p.pop(), snd.ep], t: x.t }); si++; }
    }
  }
  // prothesis: a vowel goes before a word-initial cluster (Latin scola → Spanish escuela, Persian estād)
  function prothesis(S, lang, snd) { const p = S[0].p; if (p.length > 2 && !isV(p[0]) && !isV(p[1])) S.unshift({ p: [snd.pro, p.shift()], t: S[0].t }); }
  // gemination: a consonant after a short stressed vowel doubles (Italian, Finnish; Latin littera): ka.ta → kat.ta
  function geminate(S) { if (S.length > 1 && SHORT.has(lastP(S[0])) && S[1].p.length > 1 && !isV(S[1].p[0]) && S[1].p[0].length === 1 && !GLIDE.has(S[1].p[0]) && isV(S[1].p[1])) S[0].p.push(S[1].p[0]); } // single-letter consonants only, so names never spell tsts
  // vowel harmony: vowels agree in backness with the root's first (Turkic, Uralic; i stays neutral, as in Finnish)
  const TO_FRONT = { a: 'e', o: 'ö', u: 'ü', aa: 'ee', 'ã': 'ẽ', uo: 'ie' }, TO_BACK = { e: 'a', 'ö': 'o', 'ü': 'u', ee: 'aa', 'ẽ': 'ã', ie: 'uo' };
  function harmony(S) {
    let m = null; for (const x of S) { for (const p of x.p) if (isV(p) && p !== 'i' && p !== 'ii' && p !== 'ai' && p !== 'au') { m = FRONT.has(p) ? TO_FRONT : TO_BACK; break; } if (m) break; }
    if (m) for (const x of S) x.p = x.p.map(p => m[p] || p);
  }
  // umlaut (i-mutation): an i in the next syllable fronts the vowel before it (Germanic *mūsiz → mice, Gast → Gäste)
  const UML = { a: 'e', o: 'ö', u: 'ü', aa: 'ee', oo: 'ö', uu: 'ü' };
  function umlaut(S) { for (let si = 0; si < S.length - 1; si++) if (S[si + 1].p.some(p => p === 'i' || p === 'ii' || p === 'ie')) S[si].p = S[si].p.map(p => UML[p] || p); }
  // liquid metathesis: CVr.C → CrV.C (Slavic *gordъ → grad, *melko → mleko)
  function metathesis(S) { for (let si = 0; si < S.length - 1; si++) { const p = S[si].p; if (p.length === 3 && OBS.has(p[0]) && isV(p[1]) && (p[2] === 'r' || p[2] === 'l') && !isV(S[si + 1].p[0])) S[si].p = [p[0], p[2], p[1]]; } }
  // vowel nasalisation: a vowel absorbs a coda nasal (French vin, bon; Portuguese mão), but not one before a vowel
  const NAS = { a: 'ã', e: 'ẽ', o: 'õ', i: 'ẽ', u: 'õ', aa: 'ã' };
  function nasalise(S) {
    S.forEach((x, si) => { const p = x.p, n = p.length, nx = S[si + 1];
      if (n > 1 && (p[n - 1] === 'n' || p[n - 1] === 'm' || p[n - 1] === 'ng') && NAS[p[n - 2]] && !(nx && isV(nx.p[0]))) { p[n - 2] = NAS[p[n - 2]]; p.pop(); } });
  }
  function plose(S) {
    for (let si = 0; si < S.length; si++) {
      const x = S[si], q = [];
      for (let i = 0; i < x.p.length; i++) {
        const p = x.p[i]; if (p !== 'p') { q.push(p); continue; }
        const nx = i + 1 < x.p.length ? x.p[i + 1] : S[si + 1] && S[si + 1].p[0];
        if (nx === 't' || nx === 's') q.push('kh');
      }
      x.p = q;
    }
  }
  function hlose(S) { for (const x of S) if (x.p.length > 1 || !x.p.includes('h')) x.p = x.p.filter(p => p !== 'h'); }
  // a syllable left without a vowel gives its consonants to a neighbour; an emptied word becomes a bare vowel
  function repair(w, lang) {
    for (let si = 0; si < w.length; si++) {
      const s = w[si]; if (s.some(isV)) continue;
      const cs = s.filter(x => !isT(x)); w.splice(si, 1);
      if (cs.length && si > 0) { const q = w[si - 1]; q.splice(isT(q[q.length - 1]) ? q.length - 1 : q.length, 0, ...cs); }
      else if (cs.length && w[si]) w[si].unshift(...cs);
      si--;
    }
    if (!w.length) w.push(lang.tones ? ['a', 1] : ['a']);
  }
  // returns how many sounds the change touched (0 when nothing in the lexicon met its conditions)
  function applyRule(lang, R) {
    const words = Object.values(lang.roots).concat(Object.values(lang.aff).map(a => a.w)).filter(w => w.length); // an empty affix ('' in LangData) stays empty
    const snd = typOf(lang).snd;
    let lostFinal = false, hits = 0;
    if (R.fn) for (const w of words) {
      const before = String(w), S = w.map(s => isT(s[s.length - 1]) ? { p: s.slice(0, -1), t: s[s.length - 1] } : { p: s.slice(), t: 0 });
      R.fn(S, lang, snd);
      w.splice(0, w.length, ...S.filter(x => x.p.length).map(x => x.t ? x.p.concat([x.t]) : x.p));
      if (String(w) !== before) hits++;
    }
    else for (const w of words) for (let si = 0; si < w.length; si++) {
      const s = w[si];
      for (let i = 0; i < s.length; i++) {
        const p = s[i]; if (isT(p)) continue;
        const prev = s[i - 1], nx = s[i + 1], next = nx !== undefined && !isT(nx) ? nx : (w[si + 1] ? w[si + 1][0] : undefined);
        const lastSeg = isT(s[s.length - 1]) ? s.length - 2 : s.length - 1;
        if (R.ctx === 'finalC') { if (si === w.length - 1 && i === lastSeg && !isV(p) && lastSeg > 0) { s.splice(i, 1); lostFinal = true; hits++; } continue; }
        if (R.ctx === 'cluster') { if (!isV(p) && prev !== undefined && !isT(prev) && !isV(prev)) { s.splice(i, 1); i--; hits++; } continue; }
        if (R.ctx === 'assim') { if ((p === 'n' || p === 'm' || p === 'ng') && next !== undefined && !isV(next)) { const to = LAB.has(next) ? 'm' : VEL.has(next) ? 'ng' : 'n'; if (to !== p) { s[i] = to; hits++; } } continue; }
        const to = R.f && R.f[p]; if (!to) continue;
        const ok = R.ctx === 'any' || (R.ctx === 'vowel' && isV(p)) || (R.ctx === 'vowelSome' && isV(p) && rnd() < 0.5)
          || (R.ctx === 'intervocalic' && !isV(p) && (prev === undefined ? (si > 0 && w[si - 1].some(isV)) : isV(prev)) && next !== undefined && isV(next))
          || (R.ctx === 'beforeFront' && FRONT.has(next))
          || (R.ctx === 'beforeBack' && BACKLOW.has(next))
          || (R.ctx === 'stressed' && si === 0)
          || (R.ctx === 'openStressed' && si === 0 && w.length > 1 && i === lastSeg)
          || (R.ctx === 'initial' && si === 0 && i === 0);
        if (ok) { s[i] = to; hits++; }
      }
      if (!s.some(x => !isT(x))) { w.splice(si, 1); si--; }
    }
    for (const w of words) repair(w, lang);
    // tonogenesis: losing final stops often leaves pitch contrasts behind (as in Chinese and Vietnamese)
    if (lostFinal && !lang.tones && rnd() < 0.35) { lang.tones = true; for (const w of words) for (const s of w) if (!isT(s[s.length - 1])) s.push(1 + Math.floor(rnd() * 4)); }
    // new coinages follow the new syllable shapes: building rules add a template, reductive ones turn a heavy one into CV
    if (hits && R.tpl === '-') { const i = lang.tpl.findIndex(t => /C.*[CN]/.test(t)); if (i >= 0) lang.tpl[i] = 'CV'; }
    else if (hits && R.tpl && lang.tpl.length < 14) lang.tpl.push(R.tpl);
    // the inventory follows the words; the core vowels and t k m n are only a floor for a nearly empty inventory
    const C = new Set(), V = new Set();
    for (const w of words) for (const s of w) for (const p of s) if (!isT(p)) (isV(p) ? V : C).add(p);
    lang.C = [...C]; lang.V = [...V];
    if (lang.V.length < 2) for (const v of CORE_V) if (!lang.V.includes(v)) lang.V.push(v);
    if (lang.C.length < 4) for (const c of ['t', 'k', 'm', 'n']) if (!lang.C.includes(c)) lang.C.push(c);
    lang.changes++;
    return hits;
  }
  // typ.snd: how strongly this family favours each change. Weights are log-normal with a few strong habits and a few
  // aversions on top (heavy-tailed, so families have personalities), nudged by the speakers' environment, and drift a
  // little in each daughter. ep/pro are the family's epenthetic and prothetic vowels; hot is the last change that took.
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
  const BUILD = ['syncope', 'apocope', 'epenthesis', 'prothesis', 'intervocalic voicing', 'gemination', 'vowel harmony', 'umlaut', 'metathesis', 'nasalisation', 'diphthongisation', 'lengthening', 'great vowel shift', 'uvularisation', 'nasal assimilation'];
  function makeSnd(lang) {
    const e = lang.env || {}, ww = e.warmWet || 0, cd = e.coldDry || 0, cap = e.cap != null ? e.cap : 0.7, w = {};
    const rules = rulesOf(lang);
    for (const R of rules) w[R.n] = Math.exp(0.9 * gauss());
    for (let i = 0; i < 3; i++) w[pick(rules).n] *= 3 + 4 * rnd();
    for (let i = 0; i < 3; i++) w[pick(rules).n] *= 0.05 + 0.15 * rnd();
    const mul = (names, k) => { for (const n of names) w[n] *= k; };
    // warm, humid homes favour open syllables, cold dry ones tolerate clusters (Maddieson & Coupé 2015; contested)
    mul(['final loss', 'epenthesis', 'cluster simplification', 'nasalisation'], 1 + 1.5 * ww);
    mul(['syncope', 'apocope', 'metathesis'], (1 + 2 * cd) * (1 - 0.5 * ww));
    if (e.small) mul(['devoicing', 'nasal merger', 'velar fronting'], 1.6); // founder populations lose contrasts
    if (e.archaic) mul(['umlaut', 'vowel harmony', 'diphthongisation', 'great vowel shift', 'lengthening', 'nasalisation'], 0.5);
    for (const R of rules) w[R.n] *= BUILD.includes(R.n) ? 0.6 + 0.8 * cap : 1.4 - 0.8 * cap;
    return { w, hot: null, ep: pick(['i', 'u', 'e', 'a', 'i']), pro: pick(['e', 'i', 'a', 'e']) };
  }
  function mutateSnd(snd, lang) {
    if (!snd.w) return; // rebuilt on first use
    for (const n in snd.w) snd.w[n] *= Math.exp(0.2 * gauss());
    if (rnd() < 0.2) { const n = pick(rulesOf(lang)).n; snd.w[n] = (snd.w[n] || 1) * Math.exp(1.2 * gauss()); } // a daughter picks up or drops a habit
    if (rnd() < 0.05) snd.ep = pick(['i', 'u', 'e', 'a']);
  }
  const BASE_RULES = RULES.filter(R => !R.fam);
  const rulesOf = lang => lang && lang.hk ? RULES : BASE_RULES; // a real language (or its dialect) can take the family shifts
  const HOT = 2.5;
  // crowded vowel spaces tend to merge, sparse ones to split (dispersion: Liljencrants & Lindblom 1972)
  const V_SPLIT = new Set(['vowel harmony', 'umlaut', 'nasalisation', 'diphthongisation', 'lengthening', 'great vowel shift']), V_MERGE = new Set(['vowel raising', 'vowel lowering', 'monophthongisation']);
  function pickRule(lang) {
    const snd = typOf(lang).snd; if (!snd.w) Object.assign(snd, makeSnd(lang));
    const crowd = lang.V.length / 8;
    let tot = 0; const ws = RULES.map(R => { const x = (snd.w[R.n] != null ? snd.w[R.n] : R.fam ? 0 : 1) * (R.n === snd.hot ? HOT : 1) * (V_SPLIT.has(R.n) ? Math.min(1, 1 / (crowd * crowd)) : V_MERGE.has(R.n) ? Math.max(1, crowd * crowd) : 1); tot += x; return x; });
    let r = rnd() * tot, i = 0; while (i < RULES.length - 1 && (r -= ws[i]) > 0) i++;
    return RULES[i];
  }
  // one sound change, weighted by the family's tendencies. Sapir's drift: a change that took hold stays more likely
  // for a while (until another takes hold), and the habit strengthens a little for good
  function change(lang) {
    const R = pickRule(lang), snd = lang.typ.snd;
    if (applyRule(lang, R)) { snd.hot = R.n; snd.w[R.n] = Math.min(20, (snd.w[R.n] || 1) * 1.04); }
  }
  function drift(lang, n) { for (let i = 0; i < n; i++) change(lang); }
  function relex(lang, n) { for (let i = 0; i < n; i++) { const k = pick(SEMS); lang.roots[k] = word(lang, rnd() < 0.55 ? 1 : 2); if (lang.cog) lang.cog[k] = newCog(); } }
  // founder effect: a small band carries only part of the inventory (Atkinson 2011)
  function founder(lang) {
    const rare = lang.C.filter(c => (CONS[c] || 0.2) < 0.5);
    if (rare.length && rnd() < 0.7) { const lost = pick(rare), sub = pick(lang.C.filter(c => c !== lost && CONS[c] > 0.7)) || 't'; replaceAll(lang, lost, sub); }
  }
  function replaceAll(lang, a, b) {
    const words = Object.values(lang.roots).concat(Object.values(lang.aff).map(x => x.w));
    for (const w of words) for (const s of w) for (let i = 0; i < s.length; i++) if (s[i] === a) s[i] = b;
    lang.C = lang.C.filter(c => c !== a); if (!lang.C.includes(b) && !isV(b)) lang.C.push(b);
  }

  // ---------------- who speaks what ----------------
  // Atlas rows describe speakers. Separate demes may share a family, but each has
  // its own living language so that contact and sound changes stay local.
  // A people of a historical start speaks a dialect of a real language: its standard is built once from the attested
  // words, spelling and word building in js/lang-data.js (LangData) and kept in L.hist, so states can name in it too.
  // Without a profile (an undetermined or unlisted language) the people gets a fresh language as before, grouped by
  // its first listed language so that a multilingual record does not become a family of its own.
  function seedHistorical(d, identity) {
    const D = DATA(), labels = identity.languages && identity.languages.length ? identity.languages : [identity.language];
    const era = identity.era;
    const key = D && (labels.map(n => D.resolve(n, era)).find(Boolean) || (d.histId && D.areal(d.histId, era)));
    const std = key && hist(key, d, era);
    if (std) {
      const lang = cloneLang(std), pools = std.history.names, names = Object.assign({}, identity.names || {});
      for (const k in pools) if (!names[k] || !names[k].length) names[k] = pools[k].slice();
      if (names.city && !names.place) names.place = names.city;
      lang.history = Object.assign({}, identity, { names, key });
      L.langs[lang.id] = lang; L.deme[d.id] = lang.id;
      return;
    }
    const family = identity.family || labels.filter(Boolean)[0] || '';
    const root = family && Object.values(L.fam).map(id => L.langs[id]).find(l => l && l.histFamily === family);
    const lang = root ? cloneLang(root) : newFam(d, null);
    lang.histFamily = family;
    lang.history = identity;
    L.langs[lang.id] = lang;
    L.deme[d.id] = lang.id;
  }
  // a state's language of government: the first of its listed languages that has a profile (P.speech, a LangData key)
  function seedState(P, languages, d, era) {
    const D = DATA(); if (!D || !P) return null;
    for (const n of languages || []) { const k = D.resolve(n, era); if (k && !D.get(k).areal && hist(k, d, era)) { P.speech = k; return k; } }
    return null;
  }
  // what a state names in: its rulers' own dialect when they speak its language, else that language's standard
  function speechOf(P) {
    if (!P) return null;
    const d = typeof Sim !== 'undefined' && Sim.deme ? Sim.deme(P.deme) : null, own = d ? of(d) : null;
    // a state founded later under a known name (decolonisation: Ghana, Vietnam) takes that country's language
    if (!P.speech && DATA() && Object.keys(L.hist).length) { const ls = DATA().stateLanguages(P.customName || P.base || P.name, '1950'); if (ls) seedState(P, ls, d, '1950'); }
    const std = P.speech && L.langs[L.hist[P.speech]];
    return std && !(own && own.history && own.history.key === P.speech) ? std : own;
  }
  // shared basic words: the same form counts fully, a cognate changed by sound change half (Latin aqua ~ Spanish agua)
  function similarity(a, b) {
    if (!a || !b) return 0; if (a === b) return 1;
    let n = 0;
    for (const s of SEMS) {
      const x = a.roots[s], y = b.roots[s];
      if (x && y && JSON.stringify(x) === JSON.stringify(y)) n++;
      else if (a.cog && b.cog && a.cog[s] && a.cog[s] === b.cog[s]) n += 0.5;
    }
    return n / SEMS.length;
  }

  // ---------------- real languages (js/lang-data.js) ----------------
  const DATA = () => typeof LangData !== 'undefined' ? LangData : null;
  let TOK = null; // multi-letter sounds, longest first, so ng, sh, aa stay whole
  const tokens = () => TOK || (TOK = [...new Set(Object.keys(CONS).concat(Object.keys(VOWS)))].filter(t => [...t].length > 1).sort((a, b) => [...b].length - [...a].length));
  function tokenise(str) {
    const s = [...String(str).normalize('NFC').toLowerCase()], out = [];
    for (let i = 0; i < s.length;) {
      const rest = s.slice(i, i + 4).join('');
      const t = tokens().find(k => rest.startsWith(k));
      if (t) { out.push(t); i += [...t].length; } else { let c = s[i++]; while (i < s.length && /\p{M}/u.test(s[i])) c += s[i++]; out.push(c); }
    }
    return out.filter(t => t !== ' ' && t !== '-');
  }
  // a written form to syllables: '.' and tone digits mark boundaries; otherwise maximal onset (a stop or fricative
  // keeps a following liquid or glide: a.kwa, ma.tra)
  function parseForm(str) {
    const groups = []; let g = [];
    for (const t of tokenise(str)) {
      if (t === '.') { if (g.length) groups.push(g); g = []; }
      else if (/^[1-4]$/.test(t)) { g.push(+t); groups.push(g); g = []; }
      else g.push(t);
    }
    if (g.length) groups.push(g);
    const syl = [];
    for (const gr of groups) {
      const tone = isT(gr[gr.length - 1]) ? gr.pop() : 0;
      const nuc = []; gr.forEach((p, i) => { if (isV(p) && !(i > 0 && isV(gr[i - 1]))) nuc.push(i); });
      let start = 0;
      for (let k = 1; k < nuc.length; k++) {
        let e = nuc[k - 1]; while (e + 1 < gr.length && isV(gr[e + 1])) e++;
        const cs = nuc[k] - e - 1, a = gr[nuc[k] - 2], b = gr[nuc[k] - 1];
        const cut = cs >= 2 && (OBS.has(a) || /^[cçčćśšžźż]$/.test(a)) && LIQ.has(b) ? nuc[k] - 2 : cs >= 1 ? nuc[k] - 1 : nuc[k];
        syl.push(gr.slice(start, cut)); start = cut;
      }
      const last = gr.slice(start); if (tone) last.push(tone);
      syl.push(last);
    }
    return syl.filter(x => x.some(p => !isT(p)));
  }
  function inventory(lang) {
    const C = new Set(), V = new Set();
    const words = Object.values(lang.roots).concat(Object.values(lang.aff).map(a => a.w));
    for (const w of words) for (const s of w) for (const p of s) if (!isT(p)) (isV(p) ? V : C).add(p);
    lang.C = [...C]; lang.V = [...V];
    if (lang.V.length < 2) for (const v of CORE_V) if (!lang.V.includes(v)) lang.V.push(v);
    if (lang.C.length < 4) for (const c of ['t', 'k', 'm', 'n']) if (!lang.C.includes(c)) lang.C.push(c);
  }
  // the standard of a real language, from its profile
  function buildHist(key, e, era) {
    const D = DATA(), P = D && D.get(key, era); if (!P) return null;
    const lang = { id: L.next++, parent: null, born: now(), C: [], V: [], tpl: [], tones: !!P.tones, roots: {}, aff: {}, cog: {}, changes: 0, env: e, std: P.std || 0, hk: key };
    const tone = s => { const t = isT(s[s.length - 1]); if (lang.tones && !t) s.push(1); else if (!lang.tones && t) s.pop(); return s; };
    const form = f => parseForm(f).map(tone);
    SEMS.forEach((s, i) => {
      const f = P.roots[i]; if (!f || f === '_') return;
      lang.roots[s] = form(f.replace(/^!/, ''));
      lang.cog[s] = f[0] === '!' ? newCog() : 'h:' + ((P.deep || []).includes(s) ? P.family : P.branch) + ':' + s;
    });
    for (const k in P.x || {}) lang.roots[k] = form(P.x[k]);
    for (const k in P.aff || {}) if (P.aff[k] != null) P.aff[k].split('|').forEach((f, i) => { lang.aff[i ? k + (i + 1) : k] = { pos: /-$/.test(f) && !/^-/.test(f) ? 'pre' : 'suf', w: form(f.replace(/^-|-$/g, '')) }; });
    if (P.sample) { lang.roots._s = parseForm(P.sample).map(tone); } // an areal profile: sample syllables shape the sounds
    inventory(lang);
    const sample = lang.roots._s; delete lang.roots._s;
    for (const w of Object.values(lang.roots).concat(sample ? [sample] : []).concat(Object.values(lang.aff).map(a => a.w))) for (const s of w) {
      const sh = s.filter(p => !isT(p)).map(p => isV(p) ? 'V' : 'C').join('').replace(/V+/g, 'V');
      if (/^C{0,2}VC{0,2}$/.test(sh) && lang.tpl.length < 14) lang.tpl.push(sh);
    }
    if (!lang.tpl.length) lang.tpl = ['CV', 'CVC'];
    const o = P.orth || {};
    const orth = { style: key, m: Object.assign({}, o.m || {}), sep: o.sep || '', tone: o.tone || 'none', dbl: o.dbl !== false, ck: !!o.ck, re: o.re || null, syl: o.syl || '', ambi: o.ambi };
    if (o.long && LONG[o.long]) { LONG[o.long].forEach((v, i) => { orth.m[['aa', 'ii', 'uu'][i]] = v; }); if (o.long === 'mac') Object.assign(orth.m, { ee: 'ē', oo: 'ō' }); }
    lang.typ = { snd: makeSnd(lang), orth, morph: null };
    for (const n in P.snd || {}) if (lang.typ.snd.w[n] != null) lang.typ.snd.w[n] *= P.snd[n];
    const m = makeMorph(Object.assign({}, lang, { roots: null }));
    Object.assign(m, P.morph || {});
    if (P.hab) m.hab = P.hab.slice();
    lang.typ.morph = m;
    // meanings with no attested word get one in the language's own sound pattern
    for (const s of SEMS) if (!lang.roots[s]) { lang.roots[s] = word(lang, rnd() < 0.55 ? 1 : 2); lang.cog[s] = newCog(); }
    // an affix or particle the language does not use stays empty, so no article or class prefix is invented for it
    for (const a of AFF.concat(['cls', 'art', 'link', 'pat', 'son'])) if (!lang.aff[a]) lang.aff[a] = { pos: 'suf', w: [] };
    m.fit = m.pos; // the attested affixes keep their side
    morphOf(lang, m);
    lang.history = { language: P.label || key, languages: [P.label || key], names: P.names || {}, key };
    return lang;
  }
  // the living standard of a real language (built on first use); the first of a family founds the family
  function hist(key, d, era) {
    const id = L.hist[key]; if (id && L.langs[id]) return L.langs[id];
    const P = DATA() && DATA().get(key, era); if (!P) return null;
    const l = buildHist(key, env(d), era); if (!l) return null;
    const kin = Object.values(L.hist).map(i => L.langs[i]).find(x => x && x.histFamily === P.family && x.fam != null && L.langs[L.fam[x.fam]]);
    if (kin) l.fam = kin.fam; else famRoot(l, d);
    l.histFamily = P.family;
    L.langs[l.id] = l; L.hist[key] = l.id;
    return l;
  }
  function of(d) {
    if (!d) return null;
    const id = L.deme[d.id]; if (id && L.langs[id]) return L.langs[id];
    let lang = null;
    const S = typeof Sim !== 'undefined' ? Sim : null;
    // a deme is named in makeDeme before it has a place or a parent: lend it the lineage proto for now, decide once placed
    if (S && !placed(d)) return protoOf(d.lineage, d);
    // hybrid peoples: a mixed language from their two main ancestries
    const anc = Object.entries(d.anc || {}).sort((a, b) => b[1] - a[1]);
    const parentSpeech = L.langs[L.deme[d.splitFrom]];
    if (parentSpeech && parentSpeech.history) {
      lang = cloneLang(parentSpeech);
      drift(lang, 1);
    } else if (anc.length > 1 && anc[1][1] >= 0.25) {
      const a = protoOf(+anc[0][0], d), b = protoOf(+anc[1][0], d);
      lang = cloneLang(a); for (const k of SEMS) if (rnd() < anc[1][1]) { lang.roots[k] = cloneWord(b.roots[k]); if (b.cog && b.cog[k]) lang.cog[k] = b.cog[k]; }
      drift(lang, 1);
    } else if (S) {
      // kin of the same lineage that already speaks: the parent people first, else the nearest living one, else the nearest at all
      let best = null, bd = Infinity;
      for (const e of S.demes) {
        if (e === d || e.lineage !== d.lineage || !L.langs[L.deme[e.id]]) continue;
        if (e.id === d.splitFrom) { best = e; break; }
        const dd = km(e, d) + (e.alive ? 0 : 1e5); if (dd < bd) { bd = dd; best = e; }
      }
      if (best) {
        const kl = L.langs[L.deme[best.id]];
        if (rnd() < deepOdds(d, kl, best)) lang = cloneLang(newFam(d, kl));
        else { lang = cloneLang(kl); drift(lang, 1 + Math.floor(rnd() * 2)); relex(lang, 2 + Math.floor(rnd() * 3)); if (env(d).small) founder(lang); }
      }
    }
    if (!lang) { const p = protoOf(d.lineage, d); if (p.home && p.home.lat == null) famRoot(p, d, p.home.t); lang = cloneLang(p); }
    L.langs[lang.id] = lang; L.deme[d.id] = lang.id;
    return lang;
  }
  function protoOf(linId, d) {
    const id = L.lin[linId]; if (id && L.langs[id]) return L.langs[id];
    const p = makeProto(env(d)); famRoot(p, d); L.langs[p.id] = p; L.lin[linId] = p.id; return p;
  }
  // Deep families. Comparison recovers cognates only to ~8–10 kyr (Nichols 1992; Pagel et al. 2013 claim a little more), so
  // after long separation far from its homeland a frontier people's speech counts as the root of a new family: Khoisan,
  // Pama-Nyungan or Amerind-scale groups look unrelated though all descend from one African speech community.
  // Every language carries fam (its family root's id); a root carries home {lat, lon, g (macro-region), t (founded)}.
  const GRP = [0, 0, 0, 0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 3, 4, 4, 5, 6]; // Africa · W/C/N Eurasia · S/E Asia & islands · Sahul · Americas · Oceania · Antarctica
  const grp = d => GRP[d.region] !== undefined ? GRP[d.region] : (typeof World !== 'undefined' && World.regionOf ? GRP[World.regionOf(d.lat, d.lon)] : -1);
  function km(a, b) {
    const r = Math.PI / 180, s = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lon - a.lon) * r / 2) ** 2;
    return 12742 * Math.asin(Math.sqrt(Math.min(1, s)));
  }
  const placed = d => d.lat == null || d.lat !== 0 || d.lon !== 0; // makeDeme starts every deme at 0,0 (open sea)
  // home of a family root; lat stays null while its first speakers have no place yet
  function famRoot(p, d, t) { const at = d && placed(d); p.fam = p.id; p.home = { lat: at ? d.lat : null, lon: at ? d.lon : null, g: at ? grp(d) : -1, t: t != null ? t : now() }; L.fam[p.id] = p.id; }
  // chance that a new people founds a family: grows with the family's age past ~8 kyr and with distance from its homeland
  function deepOdds(d, kl, kin) {
    const rt = kl.fam != null && L.langs[L.fam[kl.fam]], h = rt && rt.home && rt.home.lat != null ? rt.home
      : { lat: kin.lat, lon: kin.lon, g: grp(kin), t: rt && rt.home ? rt.home.t : kl.born != null ? kl.born : now() }; // homeless or pre-family saves: the kin stands in
    const age = clamp((h.t - now() - 8000) / 12000, 0, 1);
    const far = h.g !== grp(d) && h.g >= 0 ? 0.85 : clamp((km(h, d) - 1200) / 3000, 0, 0.6);
    return age * far;
  }
  // the new root: a fresh proto shaped by the founders' biology and home, with a few residual cognates and a fresh typology
  function newFam(d, kl) {
    const p = makeProto(env(d));
    if (kl && !!kl.tones === !!p.tones) for (const k in kl.roots) if (p.roots[k] && rnd() < 0.12) { p.roots[k] = cloneWord(kl.roots[k]); if (kl.cog && kl.cog[k]) p.cog[k] = kl.cog[k]; }
    p.from = kl ? kl.id : null; famRoot(p, d); L.langs[p.id] = p; return p;
  }
  // contact: rulers lend words to the peoples they rule; long rule shifts the language
  function contact(donor, recip, w) {
    const a = of(donor), b = of(recip); if (!a || !b || a === b) return;
    if (rnd() < w) { const k = pick(SEMS); b.roots[k] = cloneWord(a.roots[k]); if (b.cog) b.cog[k] = a.cog && a.cog[k] || newCog(); }
  }
  function shift(recip, donor) { const a = of(donor); if (!a || !recip) return; const l = cloneLang(a); drift(l, 1); L.langs[l.id] = l; L.deme[recip.id] = l.id; }

  // ---------------- time ----------------
  function tick() {
    const t = now(); if (L.lastT === null) { L.lastT = t; return; }
    const dt = L.lastT - t; if (dt < 100) return;
    L.lastT = t;
    if (typeof Sim !== 'undefined') for (const d of Sim.demes) if (d.alive && !L.deme[d.id]) of(d); // languages branch when peoples do
    const used = new Set(Object.values(L.deme)); for (const id of Object.values(L.hist || {})) used.add(id);
    // writing and print slow sound change: a written standard and literate speakers hold the old forms (Latin, Arabic, Chinese)
    const lit = new Map();
    if (typeof Sim !== 'undefined') for (const d of Sim.demes) if (d.alive && L.deme[d.id] && d.techs && d.techs.level) {
      const v = 0.35 * d.techs.level('writing') + 0.45 * d.techs.level('printing'), id = L.deme[d.id];
      if (v > (lit.get(id) || 0)) lit.set(id, v);
    }
    for (const id of used) { const l = L.langs[id]; if (!l) continue; const slow = 1 - 0.85 * clamp(Math.max(l.std || 0, lit.get(id) || 0), 0, 1); let n = dt / 1000 * 0.6 * slow; while (n > 0) { if (rnd() < Math.min(1, n)) change(l); n -= 1; } let m = dt / 1000 * 0.4 * slow; while (m > 0) { if (rnd() < Math.min(1, m)) relex(l, 1); m -= 1; } }
    // forget languages nobody speaks any more (lineage protos are kept as ancestors)
    const keep = new Set([...used, ...Object.values(L.lin), ...Object.values(L.fam)]);
    for (const id in L.langs) if (!keep.has(+id)) delete L.langs[id];
  }

  // ---------------- romanised names ----------------
  // Spelling conventions (typ.orth): how a family romanises the same sounds, so unrelated families look different.
  //   m: token → spelling (only non-default ones), sep: '' | "'" | '-' between vowels (and, for "'", between letters
  //   that would misread as a digraph, as in pinyin Xi'an), tone: 'dia' | 'hi' (acute on high only) | 'none',
  //   dbl: write a doubled consonant at a syllable join, ck: final k after a short vowel is written ck.
  const ORTH_OPT = { sh: ['sh', 'š', 'x', 'sch', 'ş', 'sj'], ch: ['ch', 'č', 'c', 'tx', 'tch', 'ç'], j: ['j', 'dj', 'dž', 'zh'], kh: ['kh', 'x', 'ḫ', 'ch'],
    gh: ['gh', 'ğ', 'ǧ', 'ġ'], ng: ['ng', 'ŋ', 'ñ'], ny: ['ny', 'ñ', 'nh', 'gn', 'nj'], ts: ['ts', 'c', 'tz', 'z'], th: ['th', 'þ', 'θ'], y: ['y', 'j', 'i'],
    w: ['w', 'u', 'v', 'ou'], k: ['k', 'c'], f: ['f', 'ph'], x: ['x', 'kh', 'ch'], ai: ['ai', 'ay', 'ei', 'ae'], au: ['au', 'aw', 'ao', 'ou'],
    'ə': ['ə', 'ë', 'e'], 'ü': ['ü', 'ue', 'y'], 'ö': ['ö', 'oe', 'ø', 'eu'], 'ã': ['ã', 'an', 'â'] };
  const LONG = { dbl: ['aa', 'ii', 'uu'], mac: ['ā', 'ī', 'ū'], acu: ['á', 'í', 'ú'], circ: ['â', 'î', 'û'], h: ['ah', 'ih', 'uh'] };
  // coherent family styles (weight, name, settings); every profile then gets a few random tweaks
  const STYLES = [
    [4, 'plain', {}],
    [1, 'slavic', { sh: 'š', ch: 'č', j: 'dž', kh: 'ch', ts: 'c', y: 'j', ny: 'nj', w: 'v', long: 'acu', dbl: false }],
    [1, 'turkic', { sh: 'ş', ch: 'ç', j: 'c', gh: 'ğ', kh: 'x', ng: 'ñ', ai: 'ay', au: 'aw', long: 'circ' }],
    [1, 'basque', { sh: 'x', ch: 'tx', ts: 'tz', ny: 'ñ', long: 'acu' }],
    [1, 'iberian', { sh: 'x', ny: 'ñ', k: 'c', ai: 'ay', long: 'acu', dbl: false }],
    [1, 'polynesian', { ng: 'g', sep: "'", long: 'mac', dbl: false }],
    [1, 'germanic', { sh: 'sch', ch: 'tsch', j: 'dsch', ts: 'z', y: 'j', kh: 'ch', ai: 'ei', long: 'h', dbl: true, ck: true }],
    [1, 'french', { sh: 'ch', ch: 'tch', j: 'dj', ny: 'gn', w: 'ou', long: 'circ' }],
    [1, 'semitic', { sh: 'š', kh: 'ḫ', gh: 'ġ', th: 'ṯ', long: 'mac', sep: "'" }],
    [1, 'nordic', { th: 'þ', y: 'j', w: 'v', sh: 'sj', ch: 'tj', j: 'dj', ai: 'ei', long: 'acu' }],
    [1, 'classical', { kh: 'ch', f: 'ph', k: 'c', ai: 'ae', long: 'mac' }],
    [1, 'pinyin', { ts: 'c', sep: "'", long: 'dbl', tone: 'dia' }],
    [1, 'africanist', { ng: 'ŋ', tone: 'hi', long: 'dbl', sep: '' }],
    [0.5, 'magyar', { s: 'sz', sh: 's', ch: 'cs', j: 'dzs', ts: 'c', y: 'j', long: 'acu' }],
    [0.5, 'viet', { ny: 'nh', j: 'gi', k: 'c', tone: 'dia' }],
  ];
  function makeOrth(lang) {
    let r = rnd() * STYLES.reduce((a, s) => a + s[0], 0), st = STYLES[0];
    for (const s of STYLES) if ((r -= s[0]) < 0) { st = s; break; }
    const o = { style: st[1], m: {}, sep: rnd() < 0.75 ? '' : rnd() < 0.7 ? "'" : '-', tone: rnd() < 0.6 ? 'dia' : rnd() < 0.5 ? 'hi' : 'none', dbl: rnd() < 0.8, ck: false };
    let long = pick(Object.keys(LONG));
    for (const k in st[2]) { const v = st[2][k]; if (k === 'long') long = v; else if (['sep', 'tone', 'dbl', 'ck'].includes(k)) o[k] = v; else o.m[k] = v; }
    LONG[long].forEach((v, i) => { o.m[['aa', 'ii', 'uu'][i]] = v; });
    for (let n = st[1] === 'plain' ? 1 + Math.floor(rnd() * 3) : Math.floor(rnd() * 2); n > 0; n--) { const k = pick(Object.keys(ORTH_OPT)); o.m[k] = pick(ORTH_OPT[k]); }
    return fixOrth(o, lang);
  }
  // no two sounds of the language may share a spelling: a clash reverts the custom spelling to the plain token
  function fixOrth(o, lang) {
    for (const k in o.m) if (o.m[k] === k) delete o.m[k];
    const inv = (lang.C || []).concat(lang.V || []);
    for (let guard = 0; guard < 40; guard++) {
      const seen = {}; let clash = null;
      for (const t of inv) { const sp = o.m[t] !== undefined ? o.m[t] : t; if (seen[sp] !== undefined) { clash = o.m[t] !== undefined ? t : seen[sp]; break; } seen[sp] = t; }
      if (!clash) break; delete o.m[clash];
    }
    return o;
  }
  // spelling reforms are rare: a daughter now and then changes one convention
  function mutateOrth(orth, lang) {
    if (!orth.m) Object.assign(orth, makeOrth(lang));
    if (rnd() > 0.06) return;
    const x = rnd();
    if (x < 0.6) { const k = pick(Object.keys(ORTH_OPT)); orth.m[k] = pick(ORTH_OPT[k]); }
    else if (x < 0.75) { const v = LONG[pick(Object.keys(LONG))]; ['aa', 'ii', 'uu'].forEach((t, i) => { orth.m[t] = v[i]; }); }
    else if (x < 0.85) orth.sep = pick(['', "'", '-']);
    else if (x < 0.95) orth.tone = pick(['dia', 'hi', 'none']);
    else orth.dbl = !orth.dbl;
    fixOrth(orth, lang);
  }
  // Word building (typ.morph): how a family puts names together, so unrelated families build differently shaped names.
  //   pos: 'suf' | 'pre' | 'mix' affix tendency (prefixing families also take noun-class prefixes, aff.cls: Ba-, Ka-),
  //   head: 'mh' modifier-head ("Redriver") | 'hm' head-modifier ("Riverred"), link: linking element between compound parts (aff.link),
  //   redup: chance of reduplication (full "Kalakala" if rfull, else partial "Kakala"), len: typical roots per name (1–3),
  //   affP: how often names take an affix, art: chance of a separate article (aff.art, "Tal Kaya"), sep: ' ' | '-' after it,
  //   pat: patronymic 'suf' (aff.pat, "Kayasen") | 'pre' ("son of" particle aff.son, "Ben Kaya") | 'none', hab: habitat meanings.
  // Extra affix words live in lang.aff (and habitat roots in lang.roots), so they undergo sound change; morphOf adds any missing.
  function makeMorph(lang) {
    const iso = !!lang.tones, x = rnd();
    const m = { v: 1, pos: x < 0.45 ? 'suf' : x < 0.75 ? 'pre' : 'mix', head: rnd() < 0.55 ? 'mh' : 'hm', link: rnd() < 0.35,
      redup: rnd() < 0.3 ? 0.1 + rnd() * 0.25 : 0, rfull: rnd() < 0.5, len: iso ? 1.6 + rnd() * 0.8 : 1 + rnd() * 1.3,
      affP: iso ? 0.15 + rnd() * 0.25 : 0.4 + rnd() * 0.5, art: rnd() < 0.3 ? 0.25 + rnd() * 0.35 : 0, sep: rnd() < 0.6 ? ' ' : '-',
      pat: pick(['suf', 'suf', 'pre', 'pre', 'none']), hab: pickHab(lang.env) };
    if (lang.roots) morphOf(lang, m);
    return m;
  }
  // habitat meanings, weighted by the speakers' climate (random when env is unknown)
  function pickHab(e) {
    e = e || { warmWet: rnd(), coldDry: rnd() * 0.6, small: rnd() < 0.2 };
    const w = { cold: 0.04 + 3 * e.coldDry, warm: 0.04 + 3 * e.warmWet, dry: 0.05 + 1.2 * (1 - e.warmWet) * (1 - e.coldDry) * rnd(),
      mild: 0.1 + (1 - e.warmWet) * (1 - e.coldDry), water: e.small ? 1.2 : 0.3 };
    const tot = Object.values(w).reduce((a, b) => a + b, 0), out = [];
    for (let guard = 0; out.length < 8 && guard < 60; guard++) {
      let q = rnd() * tot, pool = 'mild'; for (const k in w) if ((q -= w[k]) < 0) { pool = k; break; }
      const s = pick(HAB[pool]); if (!out.includes(s)) out.push(s);
    }
    return out;
  }
  // a short CV(C) particle word in the language's own sounds
  function particle(lang, coda) {
    const on = lang.C.filter(c => (CONS[c] || 0) > 0.5), cd = lang.C.filter(c => ['n', 'l', 'r', 'm', 's'].includes(c));
    const s = [pick(on.length ? on : lang.C), pick(lang.V.filter(v => v.length === 1)) || 'a'];
    if (coda) s.push(pick(cd.length ? cd : ['n']));
    if (lang.tones) s.push(1 + Math.floor(rnd() * 4));
    return [s];
  }
  // the morph profile, filled in for old saves, with the affix words it needs and roots for its habitat words
  function morphOf(lang, m) {
    m = m || typOf(lang).morph;
    if (!m.v) Object.assign(m, makeMorph(Object.assign({}, lang, { roots: null })));
    const a = lang.aff, need = { cls: m.pos !== 'suf', art: m.art > 0, link: m.link, pat: m.pat === 'suf', son: m.pat === 'pre' };
    for (const k in need) if (need[k] && !a[k]) a[k] = { pos: k === 'pat' ? 'suf' : 'pre',
      w: k === 'link' ? [[rnd() < 0.7 ? pick(lang.V.filter(v => v.length === 1)) || 'a' : pick(['n', 's', 'r'])]] : k === 'art' || k === 'son' ? particle(lang, true) : word(lang, 1, true) };
    for (const k of m.hab) if (!lang.roots[k]) lang.roots[k] = word(lang, rnd() < 0.6 ? 1 : 2);
    // affixes follow the family's position tendency (a mixed family keeps whatever each affix has)
    if (m.fit !== m.pos && a.people) { if (m.pos !== 'mix') for (const k of AFF) if (a[k] && rnd() < 0.85) a[k].pos = m.pos; m.fit = m.pos; }
    return m;
  }
  // typology changes slowly: a daughter rarely shifts one habit, and a move may bring a new habitat word
  function mutateMorph(m, lang) {
    if (!m.v) return; // filled by morphOf on first use
    const p = q => rnd() < q;
    if (p(0.025)) m.pos = m.pos === 'mix' ? pick(['suf', 'pre']) : 'mix';
    if (p(0.02)) m.head = m.head === 'mh' ? 'hm' : 'mh';
    if (p(0.05)) m.link = !m.link;
    if (p(0.08)) m.redup = m.redup ? (p(0.3) ? 0 : clamp(m.redup + (rnd() - 0.5) * 0.1, 0.05, 0.4)) : 0.1;
    if (p(0.08)) m.len = clamp(m.len + (rnd() - 0.5) * 0.5, 1, 2.6);
    if (p(0.06)) m.affP = clamp(m.affP + (rnd() - 0.5) * 0.2, 0.1, 0.95);
    if (p(0.04)) m.art = m.art ? 0 : 0.3;
    if (p(0.03)) m.sep = m.sep === ' ' ? '-' : ' ';
    if (p(0.03)) m.pat = pick(['suf', 'pre', 'none']);
    if (p(0.15)) { const pool = HAB[pick(Object.keys(HAB))], s = pick(pool); if (!m.hab.includes(s)) m.hab[Math.floor(rnd() * m.hab.length)] = s; }
  }
  const TONE = { a: ['ā', 'á', 'ǎ', 'à'], e: ['ē', 'é', 'ě', 'è'], i: ['ī', 'í', 'ǐ', 'ì'], o: ['ō', 'ó', 'ǒ', 'ò'], u: ['ū', 'ú', 'ǔ', 'ù'] };
  function spell(w, lang) {
    const o = typOf(lang).orth, m = o.m || {}, tones = lang.tones;
    w = w.map(s => s.filter(p => p !== '' && p != null));
    // a word may not start with three consonants: drop the first (by phoneme, so long spellings like 'sch' survive)
    if (w[0] && w[0].length >= 3 && !w[0].slice(0, 3).some(p => isT(p) || isV(p))) w[0] = w[0].slice(1);
    // letter pairs that would misread as a digraph get the separator when it is an apostrophe (Xi'an)
    const amb = o.sep === "'" && o.ambi !== false ? new Set(Object.keys(CONS).map(t => m[t] !== undefined ? m[t] : t).filter(x => x.length >= 2).map(x => x.slice(0, 2))) : null;
    let out = '', oneMark = false, prevV = false;
    for (let si = 0; si < w.length; si++) {
      const s = w[si], tone = isT(s[s.length - 1]) ? s[s.length - 1] : 0, ph = s.filter(p => !isT(p));
      let sy = '', marked = !tones || !tone || oneMark || o.tone === 'none' || (o.tone === 'hi' && tone !== 2); // at most one tone mark per name, for readability
      for (let i = 0; i < ph.length; i++) {
        const p = ph[i]; let r = m[p] !== undefined ? m[p] : String(p);
        if (o.ck && p === 'k' && r === 'k' && si === w.length - 1 && i === ph.length - 1 && 'aeiou'.includes(ph[i - 1] || '-')) r = 'ck';
        if (!marked && isV(p)) { const c = [...r], b = c[0].normalize('NFD')[0]; if (TONE[b]) { c[0] = TONE[b][tone - 1]; r = c.join(''); marked = oneMark = true; } }
        sy += r;
      }
      if (out && sy && o.syl) out += o.syl;
      else if (out && sy) {
        const a = out.slice(-1), b = sy[0];
        if (o.sep && prevV && isV(ph[0])) out += o.sep;
        else if (amb && amb.has(a + b)) out += o.sep;
        else if (!o.dbl && a === b && !isVch(a)) sy = sy.slice(1);
      }
      out += sy; if (ph.length) prevV = isV(ph[ph.length - 1]);
    }
    if (o.syl) out = out.split(o.syl).map(x => x ? x[0].toUpperCase() + x.slice(1) : x).join(o.syl);
    if (o.re) for (const [a, b] of o.re) out = out.replace(new RegExp(a, 'g'), b); // a real language's spelling rules (Latin cv → qu)
    return out.normalize('NFC');
  }
  // a vowel letter, whatever its diacritics
  const isVch = c => !!c && /[aeiouæøœəɛɔ]/i.test(c.normalize('NFD')[0]);
  function tidy(str) {
    let a = [...str.replace(/(.)\1\1+/gu, '$1$1').replace(/(['-])['-]+/g, '$1').replace(/^['-]+|['-]+$/g, '')];
    if (a.length > 12) { const b = a.slice(0, 12); while (b.length && !isVch(b[b.length - 1])) b.pop(); a = b.length ? b : a.slice(0, 12); }
    if (a.length < 3) a.push(...('a' + (a.length < 2 ? 'n' : '')));
    return capFirst(a.join(''));
  }
  // the first letter that has a capital (Hawaiian ʻĀina keeps its ʻokina in front)
  function capFirst(str) { const a = [...str]; const i = a.findIndex(c => /\p{L}/u.test(c) && c.toUpperCase() !== c.toLowerCase()); if (i >= 0) a[i] = a[i].toUpperCase(); return a.join(''); }
  function affix(lang, a, base) { let x = lang.aff[a]; if (!x) return base; if (lang.aff[a + '2']) { const alt = [a, a + '2', a + '3', a + '4'].filter(k => lang.aff[k]); x = lang.aff[pick(alt)]; } return x.pos === 'suf' ? join(base, x.w) : join(x.w, base); }
  // place-name meanings: modifiers and heads (a compound is modifier + head, in the family's order)
  const PLACE_MOD = ['red', 'white', 'black', 'gold', 'great', 'old', 'new', 'sun', 'sky', 'god', 'fire'];
  const PLACE_HEAD = ['land', 'river', 'mountain', 'water', 'stone', 'forest', 'grain', 'horse', 'lion', 'wolf'];
  const PLACE_SEMS = PLACE_MOD.concat(PLACE_HEAD);
  // name meanings per kind: [modifiers, heads, affix, habitat words mixed into modifiers, into heads]
  const KIND = {
    people: [['great', 'old', 'red', 'white', 'black'], ['people', 'land', 'river', 'mountain', 'sun'], 'people', 'any', 'geo'],
    place: [PLACE_MOD, PLACE_HEAD, 'land', 'any', 'geo'],
    city: [PLACE_MOD, ['city', 'stone', 'river', 'water', 'mountain', 'king'], 'city', 'any', 'geo'],
    state: [['great', 'gold', 'sun', 'old', 'red', 'white', 'black'], ['land', 'king', 'people', 'river', 'mountain'], 'land', 'beast', 'geo'],
    person: [['great', 'gold', 'fire', 'old', 'new', 'red', 'white', 'black'], ['sun', 'lion', 'wolf', 'god', 'sky', 'king', 'horse', 'fire'], 'person', null, 'beast'],
  };
  // kind: people | place | state | city | person | dynasty (or { w } internally: a ready word, e.g. an article)
  function name(d, kind, r) {
    r = r || rnd;
    const lang = d && d.dynasties ? speechOf(d) : d && d.techs ? of(d) : d && d.C ? d : null; // a polity names in its language of government
    if (!lang) return null;
    KEEP = !!lang.hk;
    try { return coin(lang, kind, r); } finally { KEEP = false; }
  }
  function coin(lang, kind, r) {
    const pool = typeof kind === 'string' && lang.history && lang.history.names[kind];
    if (pool?.length) {
      // Founders reserve their names. Once a short atlas list is exhausted,
      // let the ordinary generator coin a name instead of retrying duplicates.
      if (kind === 'person' || typeof States === 'undefined') return pick(pool, r);
      const available = pool.filter(n => !States.E.names.has(n));
      if (available.length) return pick(available, r);
    }
    let w;
    if (kind && kind.w) w = kind.w;
    else {
      const m = morphOf(lang), a = lang.aff, hab = { any: m.hab, geo: m.hab.filter(s => HAB_GEO.includes(s)), beast: m.hab.filter(s => HAB_BEAST.includes(s)) };
      const R = k => r() < (m.fresh != null ? m.fresh : 0.2) ? word(lang, 1) : lang.roots[k] || word(lang, 1); // a fifth of name parts are fresh coinages (fewer in an attested language)
      const P = (list, h) => h && hab[h].length && r() < 0.4 ? pick(hab[h], r) : pick(list, r);
      const cmp = (x, y) => { const [p, q] = m.head === 'mh' ? [x, y] : [y, x]; return m.link && a.link ? join(join(p, a.link.w), q) : join(p, q); };
      const redup = x => { if (x.length > 2) return x; if (m.rfull) return join(x, x); const s = x[0].filter(p => !isT(p)), v = s.findIndex(isV); return v < 0 ? x : join([s.slice(0, v + 1)], x); };
      const K = KIND[kind] || KIND[kind === 'dynasty' ? 'person' : 'place'];
      // particle: an article for places and peoples, a "son of" word for persons and dynasties
      let pre = null, n = clamp(Math.round(m.len + (r() - 0.5) * 1.2), 1, 3);
      if (kind === 'person' || kind === 'dynasty') { if (m.pat === 'pre' && a.son && r() < (kind === 'dynasty' ? 0.6 : 0.2)) { pre = a.son.w; n = 1; } }
      else if (m.art && a.art && r() < m.art) { pre = a.art.w; n = Math.min(n, 2); }
      if (kind === 'dynasty') n = Math.min(n, 2);
      const hk = P(K[1], K[4]); w = R(hk);
      // not the same word twice (Fuegofuego): the next modifier instead, without drawing again (keeps seeded runs' streams)
      const mod = () => { const k = P(K[0], K[3]); return R(k === hk && lang.hk ? K[0][(K[0].indexOf(k) + 1) % K[0].length] : k); };
      if (n >= 2) w = cmp(mod(), w);
      if (n >= 3 && w.length <= 3) w = cmp(mod(), w);
      if (n === 1 && m.redup && kind !== 'state' && r() < m.redup * 2) w = redup(w);
      if (kind === 'dynasty') { if (!pre) w = affix(lang, m.pat === 'suf' && a.pat && r() < 0.6 ? 'pat' : 'dyn', w); }
      else if (kind === 'person' && !pre && m.pat === 'suf' && a.pat && r() < 0.2) w = affix(lang, 'pat', w);
      else if (r() < (kind === 'people' ? Math.max(0.75, m.affP) : m.affP * (n === 1 ? 1.2 : 0.6))) w = affix(lang, K[2], w);
      else if (a.cls && m.pos !== 'suf' && kind !== 'person' && r() < (m.pos === 'pre' ? 0.4 : 0.15)) w = affix(lang, 'cls', w);
      if (pre && !lang.hk) return coin(lang, { w: pre }, r) + m.sep + coin(lang, { w }, r);
      if (pre) { const pt = spell(cloneWord(pre), lang).replace(/^['-]+|['-]+$/g, ''); if (pt) return capFirst(pt) + m.sep + coin(lang, { w }, r); } // a real language's particle is written as it is (al-, el, Ibn), not padded
    }
    return tidy(spell(cloneWord(w), lang));
  }
  // drop-in for Bio.placeName(region, rnd): uses the deme's language when one is given (or the dominant one there)
  function placeName(region, r, d) {
    if (!d && typeof Sim !== 'undefined' && typeof World !== 'undefined') {
      // the most populous living people of that region
      let best = null; for (const e of Sim.demes) if (e.alive && e.region === region && (!best || e.total > best.total)) best = e; d = best;
    }
    const n = d ? name(d, 'place', r) : null;
    return n || Bio.placeName(region, r || rnd);
  }

  // ---------------- Chinese transliteration ----------------
  // conventional characters for transliterating foreign names (音译用字)
  const ZH = {
    a: { '': '阿', b: '巴', p: '帕', m: '马', f: '法', d: '达', t: '塔', n: '纳', l: '拉', g: '加', k: '卡', h: '哈', j: '贾', q: '恰', x: '夏', zh: '扎', ch: '查', sh: '沙', r: '拉', z: '扎', c: '察', s: '萨', y: '亚', w: '瓦', v: '瓦' },
    e: { '': '埃', b: '贝', p: '佩', m: '梅', f: '费', d: '德', t: '特', n: '内', l: '莱', g: '格', k: '克', h: '赫', j: '杰', q: '切', x: '谢', zh: '哲', ch: '切', sh: '舍', r: '雷', z: '泽', c: '策', s: '塞', y: '耶', w: '韦', v: '维' },
    i: { '': '伊', b: '比', p: '皮', m: '米', f: '菲', d: '迪', t: '蒂', n: '尼', l: '利', g: '吉', k: '基', h: '希', j: '吉', q: '奇', x: '西', zh: '之', ch: '奇', sh: '希', r: '里', z: '齐', c: '茨', s: '西', y: '伊', w: '维', v: '维' },
    o: { '': '奥', b: '博', p: '波', m: '莫', f: '福', d: '多', t: '托', n: '诺', l: '洛', g: '戈', k: '科', h: '霍', j: '乔', q: '乔', x: '肖', zh: '卓', ch: '乔', sh: '肖', r: '罗', z: '佐', c: '措', s: '索', y: '约', w: '沃', v: '沃' },
    u: { '': '乌', b: '布', p: '普', m: '穆', f: '富', d: '杜', t: '图', n: '努', l: '卢', g: '古', k: '库', h: '胡', j: '朱', q: '丘', x: '许', zh: '朱', ch: '楚', sh: '舒', r: '鲁', z: '祖', c: '楚', s: '苏', y: '尤', w: '武', v: '武' },
  };
  const ZH_AN = { '': '安', b: '班', p: '潘', m: '曼', f: '凡', d: '丹', t: '坦', n: '南', l: '兰', g: '甘', k: '坎', h: '汉', s: '桑', sh: '山', z: '赞', w: '万', y: '彦', r: '兰', j: '詹', ch: '昌', c: '灿' };
  const ZH_C = { b: '布', p: '普', m: '姆', f: '夫', d: '德', t: '特', n: '恩', l: '尔', r: '尔', g: '格', k: '克', h: '赫', j: '季', q: '克', x: '克斯', z: '兹', c: '茨', s: '斯', sh: '什', ch: '奇', zh: '日', y: '伊', w: '乌', v: '夫' };
  const ZH_DI = { ai: '艾', au: '奥', ao: '奥', ei: '埃', ou: '欧' };
  const MAPI = { kh: 'h', gh: 'g', th: 's', ts: 'c', ny: 'n', tl: 't', hw: 'h', ng: 'n' };
  // family spellings back to the plain romanisation (longest first), before diacritics are stripped
  const ZH_PRE = [['tsch', 'ch'], ['dsch', 'j'], ['sch', 'sh'], ['tch', 'ch'], ['dzs', 'j'], ['dzh', 'j'], ['dž', 'j'], ['dj', 'j'], ['tx', 'ch'], ['tz', 'ts'], ['ck', 'k'], ['ph', 'f'],
    ['sj', 'sh'], ['tj', 'ch'], ['nj', 'ny'], ['cs', 'ch'], ['sz', 's'], ['š', 'sh'], ['ş', 'sh'], ['č', 'ch'], ['ç', 'ch'], ['ž', 'zh'], ['ŋ', 'ng'], ['ñ', 'ny'],
    ['þ', 'th'], ['θ', 'th'], ['ṯ', 'th'], ['ð', 'th'], ['ḫ', 'kh'], ['ğ', 'gh'], ['ǧ', 'gh'], ['ġ', 'gh'], ['ø', 'o'], ['ö', 'o'], ['œ', 'o'], ['ü', 'u'],
    ['æ', 'e'], ['ə', 'e'], ['ë', 'e'], ['ã', 'an'], ['ł', 'l'], ['ß', 'ss'], ['ı', 'i'], ['đ', 'd'], ['ʻ', ''], ['ʿ', ''], ['ʾ', '']];
  function zh(nm) {
    const dictionary = typeof window !== 'undefined' && window.I18N_DICT?.zh;
    if (dictionary && Object.hasOwn(dictionary, nm)) return dictionary[nm];
    let s = String(nm).normalize('NFC').toLowerCase();
    for (const [a, b] of ZH_PRE) s = s.split(a).join(b);
    s = s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z]/g, '');
    let out = '', i = 0;
    const V = 'aeiou';
    while (i < s.length && out.length < 6) {
      let ini = '';
      for (const d of ['zh', 'ch', 'sh', 'kh', 'gh', 'th', 'ts', 'ny', 'tl', 'hw']) if (s.startsWith(d, i)) { ini = d; break; }
      if (!ini && !V.includes(s[i])) ini = s[i];
      const j = i + ini.length;
      const mi = MAPI[ini] !== undefined ? MAPI[ini] : ini;
      if (j < s.length && V.includes(s[j])) {
        const di = s.slice(j, j + 2);
        if (!ini && ZH_DI[di]) { out += ZH_DI[di]; i = j + 2; continue; }
        const v = s[j];
        const nas = s[j + 1] === 'n' && !(V.includes(s[j + 2] || '')) ;
        if (nas && v === 'a' && ZH_AN[mi] !== undefined) { out += ZH_AN[mi]; i = j + 2 + (s[j + 2] === 'g' ? 1 : 0); continue; }
        out += (ZH[v][mi] !== undefined ? ZH[v][mi] : ZH[v]['']); i = j + 1;
        if (nas) { out += '恩'; i++; if (s[i] === 'g') i++; }
      } else if (ini) { out += ZH_C[mi] || ''; i = j; }
      else i++;
    }
    return out || nm;
  }

  // ---------------- save / load ----------------
  function serialize() { return { langs: L.langs, deme: L.deme, lin: L.lin, fam: L.fam, hist: L.hist, cogN: L.cogN, next: L.next, lastT: L.lastT }; }
  function deserialize(o) { L.langs = {}; L.deme = {}; L.lin = {}; L.fam = {}; L.hist = {}; L.cogN = 0; L.next = 1; L.lastT = null; if (!o) return; Object.assign(L, { langs: o.langs || {}, deme: o.deme || {}, lin: o.lin || {}, fam: o.fam || {}, hist: o.hist || {}, cogN: o.cogN || 0, next: o.next || 1, lastT: o.lastT != null ? o.lastT : null }); }
  function reset() { deserialize(null); }

  return { of, seedHistorical, seedState, speechOf, similarity, name, placeName, zh, tick, contact, shift, serialize, deserialize, reset, L, SEMS };
})();
