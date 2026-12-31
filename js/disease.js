// =====================================================================
// Disease ecology: a catalogue of real pathogens, each with its vector or
// reservoir, climate envelope, critical community size, lethality and the
// immunity it meets. Vector-borne fevers live where their insects and snails
// live; acute crowd diseases jump from livestock to dense, settled people,
// persist only in large connected populations, and travel along contacts,
// wars and sea lanes; immunity is acquired while a disease is endemic and
// fades over generations once it is gone, so populations that never met it
// suffer virgin-soil epidemics. An epidemic is attack rate × case fatality,
// place by place: the susceptible share (those born since the last outbreak,
// plus waning), how densely people live and mix, and how many of the sick die
// (hunger, worms and malaria, everyone ill at once, inherited defences,
// medicine). It spreads outward from where it arrived over a few years
// (stepWaves). Herds get their own plagues (tsetse-borne
// nagana, rinderpest), and worms and flukes add a chronic parasite load.
//
// Sim hooks (all guarded by typeof Disease): computeK (kHooks), mortality
// (infect, infant, malF), optima (burden), contactPair (contact, firstContact),
// step (tick), colonies and splits (inherit); render.js / ui.js call the map
// layer, legend and panel functions.
//
// Parasite-stress theories of culture (that pathogen load shapes
// collectivism, xenophobia or mating systems; Fincher & Thornhill) are
// contested and deliberately NOT modelled: parasites here act only on
// bodies, numbers and herds.
// =====================================================================
'use strict';

const Disease = (() => {
  const W = World, S = Sim, N = W.N, B = W.B, RS = W.rowStart;
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
  const rnd = () => Math.random();
  const lv = (d, k) => d.techs.level(k);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const isZh = () => typeof I18n !== 'undefined' && I18n.lang === 'zh';
  const fmtN = n => { const z = typeof I18n !== 'undefined' && I18n.num ? I18n.num(n) : null; if (z) return z; return n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + 'M' : n >= 1e3 ? Math.round(n / 1e3) + 'k' : String(Math.round(n)); };
  const list = a => isZh() ? a.join('、') : a.length < 3 ? a.join(T(' and ')) : a.slice(0, -1).join(', ') + T(', and ') + a[a.length - 1];

  // regions (sim.js REGION_ADJ): 0–3 Africa, 4–13 rest of the Old World incl. Sahul, 14–15 Americas, 16 Oceania, 17 Antarctica
  const OLD = new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
  const AFR = new Set([0, 1, 2, 3]);
  const NO_ANOPH = new Set([16, 17]);          // no Anopheles east of Vanuatu: remote Oceania stayed malaria-free
  const MAX_EPI = 0.65;                        // cap on deaths in any one place from one tick's epidemics (all pathogens together)
  const TURN = 33;                             // years: cohort turnover (≈ 1 / crude birth rate). The immune share falls as people born since the last epidemic replace the immune
  const MIX_D = 0.8;                           // people per km² (game scale) at which a place is fully mixed: towns and dense farm villages
  const IMM_REF = 0.9;                         // pathogens with imm ≥ this give lifelong immunity to survivors (immune share rises by the share infected)
  const MAX_EPI_TINY = 0.7;                    // the cap in a tiny, isolated settlement where nearly everyone falls ill at once (Okak, Brevig Mission 1918)
  const TINY_N = 4000, TINY_FULL = 1000;       // people: below TINY_N a people starts to mix as one community; fully at TINY_FULL
  const PAN_INF = 8;                           // years a people passes on a pandemic strain after it arrives (longer while its own epidemic still spreads)
  const PAN_GEN = 1;                           // hops by plain contact (shared land) a pandemic strain survives without a trade, sea-lane or polity link

  // ---------------- the catalogue ----------------
  // kind: vector (insect/snail-borne, needs its environment), crowd (acute, immunising, needs a critical community size),
  //       chronic (long infectious period, no CCS), zoon (wild-rodent reservoir), herd (disease of livestock), env (always present where the climate allows)
  // Epidemics are attack rate × case fatality, place by place:
  //   att: share of susceptibles infected where people are fully mixed (scaled down in sparse country; vectors use the local vector field instead);
  //   attN: attack rate in a population that has never met the pathogen at all (influenza: no cross-reactive immunity);
  //   cfr: deaths per case for well-fed people with no inherited protection; col: extra fatality when most adults fall ill at once and nobody is
  //   left to nurse, fetch water or harvest (virgin soil; Fiji 1875); vsd: spread of strain virulence (log-sd; influenza strains vary hugely);
  //   wane: years for acquired immunity to fade beyond cohort turnover (antigenic drift, short-lived immunity); imm: immune share a population reaches.
  // leth (herd only): share of naive herds killed. gen: which inherited trait protects; sel: weight in selection for crowd immunity;
  // kw: endemic cost on dense carrying capacity; inf / child: adult infection deaths / child deaths while endemic; res: reservoirs for emergence
  const P = [
    { id:'fal', n:T('Falciparum malaria'), ic:'🦟', kind:'vector', env:'fal', origin:OLD, cfr:0.2, imm:0.5, wane:20, gen:'trop', inf:0, child:0.02,
      d:T('The deadliest malaria, spread by Anopheles mosquitoes in hot, wet lowlands. Shielded by sickle-cell, thalassaemia and G6PD variants; adults in endemic areas carry partial immunity. Absent from the Americas until carried there.') },
    { id:'viv', n:T('Vivax malaria'), ic:'🦟', kind:'vector', env:'viv', origin:OLD, cfr:0.06, imm:0.5, wane:20, gen:'duffy', inf:0.05, child:0.015,
      d:T('A milder, relapsing malaria whose dormant liver stages survive temperate winters (it reached England and Russia). Duffy-null red cells shut it out.') },
    { id:'yf', n:T('Yellow fever & dengue'), ic:'🦟', kind:'vector', env:'aed', origin:new Set([0, 1, 2, 9, 11]), cfr:0.25, col:0.4, imm:0.95, gen:'trop', inf:0.05, child:0.01,
      d:T('Viruses of forest monkeys spread by Aedes mosquitoes in hot, humid lowlands. Survivors are immune for life; newcomers die in droves.') },
    { id:'tryp', n:T('Sleeping sickness'), ic:'🪰', kind:'vector', env:'tse', origin:AFR, cfr:0.1, imm:0.2, wane:20, gen:'trop', inf:0.06, child:0.005,
      d:T('Trypanosomes carried by tsetse flies across humid African savanna and forest. They also kill cattle and horses (nagana), keeping herders out of the tsetse belt.') },
    { id:'schi', n:T('Schistosomiasis'), ic:'🐌', kind:'vector', env:'schi', origin:new Set([0, 1, 2, 3, 5, 9, 10, 11]), cfr:0.02, imm:0.2, wane:20, gen:'none', inf:0.03, child:0.005, para:true,
      d:T('Blood flukes from freshwater snails in warm water. Irrigation canals and paddy fields spread them; a chronic drain rather than a killer.') },
    { id:'hook', n:T('Hookworm & roundworm'), ic:'🪱', kind:'env', env:'worm', para:true,
      d:T('Soil-transmitted worms of warm, moist ground, worse in crowded farming villages. They cause anaemia and stunt children.') },
    // plague: 30–60% of the infected die (bubonic ~50% untreated), but rats and fleas reach only part of the people, mostly in towns
    { id:'plague', n:T('Plague'), ic:'🐀', kind:'zoon', res:[[['plag', 'grain'], 1], [['plag', 'herd'], 0.7]], rate:1 / 2500, att:0.45, cfr:0.45, col:0.3, imm:0.3, wane:10, gen:'crowd', sel:0.2, kw:0.04, inf:0.06, child:0.005,
      from:T('steppe rodents'),
      d:T('Yersinia pestis lives in marmots and gerbils of the Central Asian steppe. Stored grain and rats carry it into towns; immunity is weak, so it returns in great pandemics.') },
    // measles: ~95% of susceptibles infected; deaths per case ~1–3% among the well fed (Faroes 1846), 5–25% where people are malnourished,
    // carry other infections or all fall ill at once
    { id:'measles', n:T('Measles'), ic:'🔴', kind:'crowd', ccs:250000, res:[[['a:cattle'], 1], [['a:yak'], 0.4]], rate:1 / 4000, att:0.93, cfr:0.03, col:1.5, imm:0.95, gen:'crowd', sel:0.25, kw:0.05, inf:0.02, child:0.03,
      from:T('cattle'),
      d:T('Descended from rinderpest of cattle. It needs about 250,000 well-mixed town and village people to keep finding new children; smaller populations see it burn out and lose their immunity.') },
    // variola major: ~30% of cases die; higher where nobody is immune and everyone falls ill together
    { id:'smallpox', n:T('Smallpox'), ic:'💀', kind:'crowd', ccs:200000, res:[[['a:camel'], 1], [['grain'], 0.45]], rate:1 / 3500, att:0.8, cfr:0.2, col:0.8, vsd:0.15, imm:0.95, gen:'crowd', sel:0.35, kw:0.06, inf:0.04, child:0.03,
      from:T('camels and gerbils'),
      d:T('Closest kin to camelpox and the taterapox of gerbils that raid grain stores. The great killer of virgin-soil epidemics.') },
    // influenza: attack rate 25–50% (more where it has never been), ~2% of cases die. Ordinary strains vary modestly (vsd); the rare
    // pandemic-class strains (1918) are separate events that emerge among pig-and-poultry farmers (see Pandemic-class strains below)
    { id:'flu', n:T('Influenza'), ic:'🐖', kind:'crowd', ccs:100000, keepRes:true, res:[[['a:pig', 'a:chicken'], 1], [['a:pig'], 0.3], [['a:chicken'], 0.25]], rate:1 / 2500, att:0.5, attN:0.85, cfr:0.02, col:1.5, vsd:0.3, imm:0.5, wane:8, gen:'crowd', sel:0.12, kw:0.03, inf:0.04, child:0.01,
      from:T('pigs and fowl'),
      d:T('Bird viruses that reassort in pigs. Immunity is short-lived because the virus keeps changing, and herds of pigs and poultry keep reseeding it.') },
    // ancestral: Mycobacterium tuberculosis is an old human pathogen, endemic among African peoples from ~70 ka (in the game) and carried out
    // of Africa by emigrants and contacts (Comas et al. 2013); M. bovis of cattle is a later offshoot that people passed to their herds,
    // and herds pass back. Long latency lets it smoulder in small bands (minN); deaths rise with crowding (densInf).
    { id:'tb', n:T('Tuberculosis'), ic:'🫁', kind:'chronic', ancestral:70000, minN:300, densInf:true, res:[[['dens'], 1], [['a:cattle'], 0.3]], rate:1 / 3000, att:0.3, cfr:0.15, imm:0.2, gen:'crowd', sel:0.15, kw:0.03, inf:0.12, child:0.005,
      from:T('crowded villages'),
      d:T('An ancient human disease that left Africa with the first emigrants. Its long latency lets it smoulder in small bands; crowded, smoky houses make it a great killer. Cattle caught it from people and pass it back to herders. No critical community size.') },
    { id:'leprosy', n:T('Leprosy'), ic:'🩹', kind:'chronic', res:[[['dens'], 1]], rate:1 / 6000, att:0.1, cfr:0.1, imm:0.3, gen:'crowd', sel:0.05, kw:0.01, inf:0.02, child:0,
      from:T('crowded villages'),
      d:T('A very slow bacterial disease of close, long contact; disfiguring more than deadly.') },
    { id:'rinder', n:T('Rinderpest'), ic:'🐄', kind:'herd', ccs:100000, hosts:['a:cattle', 'a:yak'], res:[[['a:cattle', 'herd'], 1], [['a:yak', 'herd'], 0.5]], rate:1 / 3000, leth:0.6, imm:0.9,
      from:T('cattle'),
      d:T('Cattle plague. When it reaches herds that have never met it, most of the cattle die and their herders starve.') },
  ];
  const PI = {}; for (const p of P) PI[p.id] = p;
  const DIS_ICON = { fal: 'disease-malaria', viv: 'disease-malaria', yf: 'disease-yellow-fever', tryp: 'disease-sleeping-sickness', schi: 'disease-schistosomiasis',
    hook: 'disease-worms', plague: 'disease-plague', measles: 'disease-measles', smallpox: 'disease-smallpox', flu: 'disease-influenza', tb: 'disease-tuberculosis',
    leprosy: 'disease-leprosy', rinder: 'disease-rinderpest' };
  function diseaseEvent(id, crisis = 'Epidemic') {
    return { iconId: DIS_ICON[id] || 'disease-novel', pathogen: id, crisis };
  }
  const ORIG = P.filter(p => p.origin);
  const ORIG_RG = []; for (let r = 0; r < 18; r++) ORIG_RG[r] = ORIG.filter(p => p.origin.has(r)); // per-region lookup keeps scan() cheap
  const ORIG_RGI = ORIG_RG.map(a => Int32Array.from(a, p => ORIG.indexOf(p))), ORG_ACC = new Float64Array(ORIG.length); // the same, as indices into ORIG (scan sums into a typed array)

  // ---------------- environmental fields (recomputed when climate or sea level changes) ----------------
  const F = { fal: new Float32Array(N), viv: new Float32Array(N), aed: new Float32Array(N), tse: new Float32Array(N), worm: new Float32Array(N), schi: new Float32Array(N), warm: new Float32Array(N), plag: new Float32Array(N) };
  let envSig = '', envGen = 0;
  function ensureEnv() {
    const sg = W.climVersion + ':' + W.landVersion;
    if (sg === envSig) return false;
    envSig = sg; envGen++;
    for (const k in F) F[k].fill(0);
    const li = W.landIdx, MAL = Bio.MALARIA;
    for (let q = 0; q < li.length; q++) {
      const c = li[q], T_ = W.T[c], M = W.M[c], bi = W.biome[c], rg = W.region[c], el = W.elev[c];
      if (bi === B.ICE || bi === B.POLAR) continue;
      const cold = bi === B.TUNDRA ? 0 : 1, des = (bi === B.DESERT || bi === B.XERIC) ? 0.25 : 1, anoph = NO_ANOPH.has(rg) ? 0 : 1;
      F.fal[c] = MAL[bi] * (T_ > 20 ? 1 : 0) * anoph;
      F.viv[c] = Math.max(F.fal[c], clamp((T_ - 9) / 11, 0, 1) * clamp((M - 0.2) / 0.4, 0, 1) * des * cold * anoph);
      F.aed[c] = clamp((T_ - 21) / 5, 0, 1) * clamp((M - 0.4) / 0.35, 0, 1) * (el > 1800 ? 0.3 : 1);
      if (AFR.has(rg) && T_ > 20) F.tse[c] = (bi === B.RAIN ? 1 : bi === B.TWOOD ? 0.9 : bi === B.SAVANNA ? 0.8 * clamp((M - 0.32) / 0.22, 0, 1) : 0) * (el > 1600 ? 0.3 : 1);
      F.worm[c] = clamp((T_ - 4) / 20, 0, 1) * clamp((M - 0.15) / 0.45, 0, 1) * cold;
      F.warm[c] = clamp((T_ - 16) / 8, 0, 1);
      F.schi[c] = F.warm[c] * clamp((M - 0.15) / 0.4, 0, 1);
      const pr = rg === 7 || rg === 8 || rg === 10 ? 1 : rg === 4 || rg === 5 ? 0.4 : 0;
      if (pr && T_ > -6) F.plag[c] = pr * (bi === B.STEPPE || bi === B.TGRASS || bi === B.XERIC || bi === B.ALPINE ? 1 : bi === B.DESERT ? 0.3 : 0);
    }
    return true;
  }

  // ---------------- per-deme state (d.dis; plain data, saved with the deme) ----------------
  function st(d) {
    let ds = d.dis;
    if (!ds) ds = d.dis = { e: {}, im: {}, env: {}, org: {}, nb: {}, cAcc: 0, conn: 0, herdLoss: 0, tol: 0, pl: 0, init: false, scanT: null };
    /* fields added with the attack-rate model; older saves lack them */
    if (!ds.last) ds.last = {};                // S.t of the last epidemic of each pathogen
    if (!ds.waves) ds.waves = [];              // epidemics still spreading outward through the people's land
    if (ds.mixOwn === undefined) { ds.mixOwn = 0; ds.cMix = 0; ds.mix = 0; ds.mixM = 0.5; }
    return ds;
  }
  // a split, colony or hybrid people starts with its parents' diseases and immunity; a colony stays linked to its homeland by shipping
  function inherit(src, other, colony) {
    const s = st(src), o = other ? st(other) : null;
    const ds = { e: Object.assign({}, s.e), im: Object.assign({}, s.im), env: Object.assign({}, s.env), org: {}, nb: {}, cAcc: 0, conn: 0,
      herdLoss: s.herdLoss || 0, tol: s.tol || 0, pl: s.pl || 0, init: s.init, scanT: null,
      last: Object.assign({}, s.last), waves: [], mixOwn: 0, cMix: 0, mix: s.mix || 0, mixM: s.mixM || 0.5 };
    if (s.flea || (o && o.flea)) ds.flea = true; /* their plague is the flea-borne strain */
    if (colony) { ds.home = src.id; ds.homeT = S.t; }
    else if (!o) ds.waves = s.waves.map(w => Object.assign({}, w)); // a split: epidemics already spreading carry on in both halves
    if (o) {
      for (const k in o.e) ds.e[k] = Math.max(ds.e[k] || 0, o.e[k]); for (const k in o.im) ds.im[k] = Math.max(ds.im[k] || 0, o.im[k]);
      for (const k in o.last || {}) ds.last[k] = Math.min(ds.last[k] === undefined ? Infinity : ds.last[k], o.last[k]);
    }
    return ds;
  }
  const envP = (ds, p) => ds.env[p.env] || 0;
  function scan(d) {
    const ds = st(d), li = W.landIdx, n = d.dens;
    let sw = 0, fal = 0, viv = 0, aed = 0, tse = 0, worm = 0, schi = 0, warm = 0, plag = 0, dk = 0, mx = 0, mm = 0;
    const org = ORG_ACC.fill(0), oEnv = ORIG.map(p => F[p.env]), REGc = W.region, AREA = W.area;
    const Ffal = F.fal, Fviv = F.viv, Faed = F.aed, Ftse = F.tse, Fworm = F.worm, Fschi = F.schi, Fwarm = F.warm, Fplag = F.plag;
    for (let q = RS[d.r0], qe = RS[d.r1 + 1]; q < qe; q++) {
      const c = li[q], v = n[c]; if (v <= 1) continue;
      sw += v; fal += v * Ffal[c]; viv += v * Fviv[c]; aed += v * Faed[c]; tse += v * Ftse[c]; worm += v * Fworm[c]; schi += v * Fschi[c]; warm += v * Fwarm[c]; plag += v * Fplag[c];
      const dc = v / Math.max(1, AREA[c]);
      dk += v * dc; mx += v * Math.min(1, dc / MIX_D); mm += v * mixAt(dc);
      const og = ORIG_RGI[REGc[c]];
      for (let i = 0; i < og.length; i++) { const oi = og[i]; org[oi] += v * oEnv[oi][c]; }
    }
    ds.scanT = S.t; ds.gen = envGen;
    if (sw <= 0) return;
    const e = ds.env;
    e.fal = fal / sw; e.viv = viv / sw; e.aed = aed / sw; e.tse = tse / sw; e.worm = worm / sw; e.schi = schi / sw; e.warm = warm / sw; e.plag = plag / sw; e.dens = dk / sw;
    ds.org = {}; for (let i = 0; i < ORIG.length; i++) ds.org[ORIG[i].id] = (org[i] || 0) / sw;
    ds.pl = parasite(d);
    // critical community size counts only people who mix like townsfolk: those living densely, in villages and towns (Bartlett's
    // ~250,000 for measles is a well-mixed urban figure; scattered bands and farmsteads do not pass it on fast enough)
    ds.mixOwn = mx * townF(d); ds.mixM = mm / sw;
  }
  // how far a place mixes like a town (0.12–1), from its density: sparse country passes an acute infection on slowly and many bands escape
  function mixAt(dens) { return clamp(Math.sqrt(dens / MIX_D), 0.12, 1); }
  // settled life: farming villages count partly, proto-cities and states fully
  function townF(d) { return clamp(0.3 * lv(d, 'agriculture') + 0.7 * Math.max(lv(d, 'protocities'), lv(d, 'states')), 0, 1); }
  // how much of a people mixes like townsfolk (0.25–1): border bands catch the diseases of the towns next door, but cannot carry them far
  function mixShare(d) { const ds = st(d); return 0.25 + 0.75 * clamp((ds.mixOwn || 0) / Math.max(1, d.total), 0, 1); }

  // ---------------- conditions ----------------
  const hosts = (d, p) => !!(d.dom && p.hosts.some(h => d.dom.has(h)));
  function resKey(d, k) {
    if (k.startsWith('a:')) return d.dom && d.dom.has(k) ? 1 : 0;
    if (k === 'grain') return d.techs.has('storage') && S.hasCereal(d) ? 1 : 0;
    if (k === 'dens') return clamp((d.env.farmDens || 0) / 1.5, 0, 1);
    if (k === 'plag') return clamp((st(d).env.plag || 0) / 0.15, 0, 1);
    if (k === 'herd') return lv(d, 'pastoralism');
    return 0;
  }
  function resW(d, p) {
    if (!p.res) return 0;
    let best = 0;
    for (const [keys, w] of p.res) { let x = w; for (const k of keys) { x *= resKey(d, k); if (!x) break; } if (x > best) best = x; }
    return best;
  }
  // how settled and crowded: villages and towns let new crowd diseases take hold
  function settle(d) {
    const town = Math.max(lv(d, 'protocities'), lv(d, 'states'));
    return clamp(0.25 * lv(d, 'agriculture') + 0.75 * town, 0, 1) * clamp((d.env.farmDens || 0) / 1.0, 0.15, 1);
  }
  function susceptible(d, p) {
    if (p.kind === 'env') return false;
    if (p.kind === 'herd') return hosts(d, p);
    if (p.kind === 'vector') { const ds = st(d); if (ds.scanT == null) scan(d); return envP(ds, p) > 0.01; }
    return true;
  }
  // ---------------- epidemics: attack rate × case fatality, spreading place by place ----------------
  // Deaths are never a fixed share of a whole people. Who can catch it: the susceptible share (1 − immune share; the immune share falls as
  // people born since the last outbreak replace the immune, plus waning). How many of them catch it: the attack rate, high where people live
  // densely and mix, low in scattered bands. How many of the sick die: the case fatality, raised by hunger, worms and malaria, and by everyone
  // falling ill at once (virgin soil), lowered by inherited defences, medicine and industry.
  /* Inbreeding (0-1): more people carry two copies of the same HLA types, and a homozygous immune system presents fewer pathogen
     peptides. Evidence: HLA class I homozygosity speeds progression to AIDS (Carrington et al. 1999, Science 283:1748) and lowers
     hepatitis B clearance (Thursz et al. 1997); the extremes are wild species with almost no MHC variation, such as the cheetah
     (O'Brien et al. 1985: feline infectious peritonitis swept a captive colony) and the Tasmanian devil, whose facial tumour
     spreads as a transmissible cancer because hosts do not recognise it as foreign (Siddle et al. 2007). In people the effect
     is modest: it adds at most ~15% to case fatality, on top of what MHC diversity itself does; the social causes of virgin-soil
     mortality (several diseases at once, war, famine, nobody left to nurse; Jones 2003) stay far larger.
     From a small effective population, the absence of marrying-out rules (exogamy, a cousin-marriage ban; cross-cousin
     prescription adds a little) and genetic load. */
  function inbreed(d) {
    const ne = S.Ne ? S.Ne(d) : Math.max(30, d.total * 0.33);
    const small = clamp(Math.log10(1000 / ne) / 2, 0, 1);
    const tv = k => typeof Taboos !== 'undefined' && Taboos.val ? Taboos.val(d, k) / 4 : 0;
    const cust = clamp(1 - 0.4 * tv('exogamy') - 0.3 * tv('cousin') + 0.15 * tv('xcousin'), 0.3, 1.15);
    return clamp(0.5 * small * cust + 2 * Math.max(0, (d.load || 0) - 0.02), 0, 1);
  }
  const INB_CFR = 0.15; /* case fatality x(1 + INB_CFR x inbreeding) */
  function cfrMod(d, p) {
    const tr = d.traits, ds = st(d);
    let m = (1 - 0.4 * (tr.mhc || 0)) * (1 + INB_CFR * inbreed(d)) * (1 - 0.3 * lv(d, 'medicine')) * (1 - 0.85 * lv(d, 'industry')) * (d.m ? d.m.plague : 1);
    if (p.gen === 'crowd') m *= 1 - 0.6 * (tr.crowdImm || 0);
    else if (p.gen === 'trop') m *= 1 - 0.6 * (tr.tropImm || 0);
    if (p.id === 'fal') m *= 1 - Bio.malProt(d);
    if (p.id === 'viv') m *= (1 - 0.95 * (d.alleles.duffy || 0)) * (1 - 0.3 * (tr.tropImm || 0));
    if (p.kind !== 'vector') {
      // hungry people die of measles and smallpox far more often; worms and malaria weaken them further
      const hunger = d.Ksum > 0 ? clamp((d.total / d.Ksum - 1) / 0.5, 0, 1) : 0;
      m *= (1 + 1.2 * hunger) * (1 + 0.6 * (ds.pl || 0) + 0.5 * clamp((d.env.malaria || 0) * (1 - Bio.malProt(d)), 0, 1));
    }
    return m;
  }
  // strain virulence: lognormal with mean 1 (influenza strains vary far more than measles)
  function strain(p) {
    const s = p.vsd || 0.2, g = Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
    return clamp(Math.exp(s * g - s * s / 2), 0.3, 6);
  }
  // a small people meets as one community (camps, gatherings, one village in winter): an acute infection reaches nearly everyone
  // however thinly its land is spread on the map (0 above TINY_N people, 1 below TINY_FULL)
  function smallF(d) { return clamp((TINY_N - d.total) / (TINY_N - TINY_FULL), 0, 1); }
  // isolated: few peoples in recent touch, so nobody comes from outside to nurse, feed or bury
  function isoF(d) {
    const ds = st(d); let k = 0;
    for (const id in ds.nb) if (ds.nb[id] - S.t < 100) k++;
    return k <= 1 ? 1 : k === 2 ? 0.6 : k === 3 ? 0.3 : 0;
  }
  // the parameters of one epidemic in people d (fixed: expected strain, for previews; pn: a pandemic-class strain)
  function waveFor(d, p, how, fixed, pn) {
    const ds = st(d), im = ds.im[p.id] || 0;
    // a pandemic influenza is a new subtype: earlier influenza gives only a little cross-protection
    const sus = clamp(1 - (pn && p.id === 'flu' ? 0.3 * im : im), 0, 1);
    const naive = im < 0.01 && ds.last[p.id] === undefined && !((ds.e[p.id] || 0) > 0);
    let att = p.kind === 'vector' ? 1 : naive && p.attN ? p.attN : p.att || 0;
    if (how === 'emerge') att *= 0.6; // the first spill-over from animals spreads less well than an adapted strain
    if (how === 'spill') att *= 0.1;  // bird influenza caught from wild waterfowl: it hardly passes from person to person
    // plague before flea adaptation (Late Neolithic and Bronze Age Yersinia lacked the ymt gene): passed person to person, patchier;
    // a flea-adapted strain rides the rats of granaries and towns; its pandemic waves reach further still
    if (p.id === 'plague') att *= pn ? 1.35 : ds.flea ? 1 : 0.55;
    /* with an ordinary strain the few bedridden are nursed; a pandemic-class strain puts a whole tiny, isolated settlement to bed at once */
    const sm = p.kind === 'vector' ? 0 : smallF(d), tiny = pn && sm > 0 ? sm * isoF(d) : 0;
    const w = { id: p.id, how, sus, att, env: p.kind === 'vector' ? p.env : null, col: p.col || 0,
      cfr: clamp((p.cfr || 0) * cfrMod(d, p) * (pn ? pn.sev : fixed ? 1 : strain(p)), 0, 0.9),
      ad: clamp((sus - 0.45) / 0.55, 0, 1), // share of adults among the susceptible: all ages after a lifetime's absence, only children soon after an outbreak
      sm, tiny };
    if (pn) w.pan = pn.id;
    if (tiny > 0.3) w.cap = MAX_EPI + (MAX_EPI_TINY - MAX_EPI) * tiny;
    return w;
  }
  // deaths per case at attack rate a: strain × condition (cfr) × virgin-soil collapse of care when most adults are ill at once,
  // compounded in a tiny isolated settlement where nearly everyone is ill together and no help comes from outside
  function cfrAt(w, a) {
    const f = clamp((a - 0.5) / 0.4, 0, 1);
    return Math.min(0.9, w.cfr * (1 + w.col * w.ad * f) * (1 + 1.2 * (w.tiny || 0) * f));
  }
  // infected (hI) and dead (hD) shares in cell c of people d
  let hI = 0, hD = 0;
  function hitAt(w, d, c) {
    let a;
    if (w.env) a = clamp(F[w.env][c] * 1.5, 0, 1); // vector-borne: only people living among the mosquitoes, flies or snails
    else { const m = Math.max(mixAt(d.dens[c] / Math.max(1, W.area[c])), w.sm || 0); a = w.att * (w.id === 'novel' ? 0.5 + 0.5 * m : m); }
    hI = w.sus * a;
    hD = hI * cfrAt(w, a);
  }
  // expected shares ill and dead over the whole people (before the per-place cap)
  function project(d, w) {
    const li = W.landIdx, n = d.dens; let s = 0, si = 0, sd = 0;
    for (let q = RS[d.r0], qe = RS[d.r1 + 1]; q < qe; q++) { const c = li[q], v = n[c]; if (v <= 1) continue; hitAt(w, d, c); s += v; si += v * hI; sd += v * hD; }
    return s > 0 ? { ill: si / s, die: sd / s } : { ill: 0, die: 0 };
  }
  // quick preview from the people's average mixing (UI: threats, tips)
  function expect(d, p) {
    if (p.kind === 'herd') return { ill: 0, die: clamp(p.leth * (1 - (st(d).im[p.id] || 0)), 0, 0.8) };
    const ds = st(d), w = waveFor(d, p, 'contact', true);
    const a = w.env ? clamp(envP(ds, p) * 1.5, 0, 1) : w.att * Math.max(ds.mixM || 0.5, w.sm || 0), ill = w.sus * a;
    return { ill, die: ill * cfrAt(w, a) };
  }
  function sevFor(d, p) { return expect(d, p).die; } // kept for callers of the old API
  // degrees between a point and a cell (flat approximation, fine at these scales)
  function gap(la, lo, c) {
    let dl = Math.abs(W.lon[c] - lo); if (dl > 180) dl = 360 - dl;
    const dy = W.lat[c] - la, dx = dl * Math.cos((W.lat[c] + la) * Math.PI / 360);
    return Math.sqrt(dx * dx + dy * dy);
  }
  // where an epidemic starts: the ground shared with the people who brought it (else the nearest place to them), the fever country, or the densest place
  function originCell(d, src, env) {
    const li = W.landIdx, n = d.dens, sn = src && src.dens && !env ? src.dens : null;
    let best = -1, bv = 0, dense = -1, dv = 0, near = -1, nd = Infinity;
    for (let q = RS[d.r0], qe = RS[d.r1 + 1]; q < qe; q++) {
      const c = li[q], v = n[c]; if (v <= 1) continue;
      const x = env ? v * F[env][c] : sn ? v * sn[c] : 0;
      if (x > bv) { bv = x; best = c; }
      const dc = v / Math.max(1, W.area[c]); if (dc > dv) { dv = dc; dense = c; }
      if (src && !env) { const g = gap(src.lat, src.lon, c); if (g < nd) { nd = g; near = c; } }
    }
    return best >= 0 ? best : near >= 0 ? near : dense;
  }
  // an epidemic spreads outward from where it arrived over a few years, faster among settled and seafaring peoples (degrees per year)
  function launch(d, w, c0, src) {
    if (c0 < 0) return;
    w.la = W.lat[c0]; w.lo = W.lon[c0]; w.r = -1; w.t0 = S.t; w.kd = 0; w.src = src ? src.name : null;
    w.sp = 2 + 6 * Math.max(settle(d), 0.6 * lv(d, 'seatrade'));
    const li = W.landIdx, n = d.dens; let R = 0;
    for (let q = RS[d.r0], qe = RS[d.r1 + 1]; q < qe; q++) { const c = li[q]; if (n[c] > 1) R = Math.max(R, gap(w.la, w.lo, c)); }
    w.R = R;
    st(d).waves.push(w);
  }
  function herdHit(d, p) {
    const ds = st(d), im = ds.im[p.id] || 0;
    const loss = clamp(p.leth * (1 - im) * (1 - 0.6 * lv(d, 'industry')), 0, 0.8);
    ds.herdLoss = Math.max(ds.herdLoss || 0, loss); ds.hlK = ds.herdLoss; d.kDirty = true;
    const share = d.diet ? (d.diet[10] || 0) : 0; // calories from herds
    return clamp(0.4 * loss * share, 0, 0.2);
  }

  // ---------------- arrival, emergence, epidemics ----------------
  function arrive(d, p, src, how) {
    const ds = st(d);
    if ((ds.e[p.id] || 0) > 0) return;
    let ill = 0, die = 0, w = null;
    if (p.id === 'plague' && src && src.dis && src.dis.flea) ds.flea = true; /* the strain they bring is the flea-borne one */
    if (p.kind === 'herd') die = herdHit(d, p);
    else if (how !== 'ancestral') { w = waveFor(d, p, how); const pr = project(d, w); ill = pr.ill; die = pr.die; }
    ds.e[p.id] = 1;
    const im = ds.im[p.id] || 0;
    // survivors are immune: the immune share rises by the share infected (partly, for diseases that give weak immunity)
    ds.im[p.id] = !w ? Math.max(im, p.imm * 0.8) : Math.min(p.imm, Math.max(im, im + ill * (p.imm >= IMM_REF ? 1 : p.imm)));
    if (w) ds.last[p.id] = S.t;
    if (w && die > 0.0003) launch(d, w, originCell(d, src, w.env || (how === 'local' ? p.env : null)), src);
    (ds.pend || (ds.pend = [])).push({ id: p.id, ill, die, sus: w ? w.sus : 1, src: src ? src.name : null, how });
    d.kDirty = true;
  }
  function spread(src, tgt, w, dt) {
    if (tgt.m && tgt.m.closed > 0) return; // sealed borders
    const se = st(src).e, ts = st(tgt);
    for (const id in se) {
      const p = PI[id]; if (!p || se[id] < 0.2 || (ts.e[id] || 0) > 0) continue;
      if (!susceptible(tgt, p)) continue;
      if (rnd() < 1 - Math.exp(-dt * w * se[id] / 40)) arrive(tgt, p, src, 'contact');
    }
  }
  // called from contactPair for every pair sharing cells: migration, trade and war all mix people and their germs
  function contact(a, b, o, dt) {
    const A = st(a), B_ = st(b), f = Math.min(1, o / 300);
    A.cAcc += b.total * f; B_.cAcc += a.total * f;
    A.cMix += (B_.mixOwn || 0) * f * mixShare(a); B_.cMix += (A.mixOwn || 0) * f * mixShare(b); // townsfolk next door count fully only for a people who mix like townsfolk themselves
    A.nb[b.id] = S.t; B_.nb[a.id] = S.t;
    const w = Math.min(1, o / 200) * (S.atWar(a, b) ? 1.6 : 1); // armies and captives spread disease
    spread(a, b, w, dt); spread(b, a, w, dt);
  }
  // sea lanes: maritime traders and ocean navigators carry diseases between coasts that do not touch
  // degrees between population centres that regular shipping links: coastal sea lanes plus the open-sea hop their craft can make
  function reach(d) { return lv(d, 'industry') >= 0.5 ? 150 : lv(d, 'navigation') >= 0.5 || lv(d, 'seatrade') >= 0.5 ? 10 + 3 * S.effCap(d) : 0; }
  function angDeg(a, b) {
    const r = Math.PI / 180, x = Math.sin(a.lat * r) * Math.sin(b.lat * r) + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.cos((a.lon - b.lon) * r);
    return Math.acos(clamp(x, -1, 1)) / r;
  }
  function maritime(A, dt) {
    // colonies keep receiving ships from home for a few centuries, if the homeland trades by sea (how the Columbian epidemics kept coming)
    for (const d of A) {
      const ds = st(d); if (ds.home == null) continue;
      const h = ds.homeT - S.t < 500 ? S.deme(ds.home) : null;
      if (!h || !h.alive || !reach(h)) { if (ds.homeT - S.t >= 500 || !h || !h.alive) delete ds.home; continue; }
      const hs = st(h);
      hs.cAcc += 0.1 * d.total; ds.cAcc += 0.2 * h.total; hs.cMix += 0.1 * (ds.mixOwn || 0); ds.cMix += 0.2 * (hs.mixOwn || 0); ds.nb[h.id] = S.t;
      spread(h, d, 0.3, dt); spread(d, h, 0.1, dt);
    }
    for (let i = 0; i < A.length; i++) {
      const a = A[i], ra = reach(a); if ((a.env.coast || 0) < 0.03) continue;
      for (let j = i + 1; j < A.length; j++) {
        const b = A[j], R = Math.max(ra, reach(b)); if (!R || (b.env.coast || 0) < 0.03) continue;
        const ang = angDeg(a, b); if (ang > R) continue;
        const f = 1 - ang / R, sa = st(a), sb = st(b);
        sa.cAcc += 0.2 * b.total * f; sb.cAcc += 0.2 * a.total * f;
        sa.cMix += 0.2 * (sb.mixOwn || 0) * f; sb.cMix += 0.2 * (sa.mixOwn || 0) * f;
        sa.nb[b.id] = S.t; sb.nb[a.id] = S.t;
        spread(a, b, 0.25 * f, dt); spread(b, a, 0.25 * f, dt);
      }
    }
  }
  // first contact between lineages: each has its own long-coevolved pathogens; immune diversity (MHC) protects
  function firstContact(a, b) { novel(a, b); novel(b, a); }
  // The same attack-rate × fatality model with a generic pathogen pool: sparse, mobile bands cannot sustain acute epidemics (few bands are
  // reached), so first contact between foraging peoples costs ~1–3%; settled, crowded peoples are reached widely and can lose up to ~20%.
  function novel(src, tgt) {
    if (tgt.m && tgt.m.closed > 0) return;
    const sv = Math.max(settle(src), settle(tgt)), cap = 0.03 + 0.17 * sv;
    const w = { id: 'novel', how: 'novel', sus: 1, att: 0.1 + 0.7 * sv, env: null, col: 0, ad: 1,
      cfr: clamp(0.25 * (1 - tgt.traits.mhc) * (0.8 + 0.4 * tgt.traits.sociality), 0, 0.3) };
    tgt.traits.mhc = Math.min(1, tgt.traits.mhc + 0.1);
    st(tgt).novT = S.t;
    const pr = project(tgt, w);
    if (pr.die > cap) { w.cfr *= cap / pr.die; pr.die = cap; }
    if (pr.die < 0.005) return;
    launch(tgt, w, originCell(tgt, src, null), src);
    const ds = st(tgt); (ds.pend || (ds.pend = [])).push({ id: 'novel', ill: pr.ill, die: pr.die, sus: 1, src: src.name, how: 'novel' });
  }
  // the same share everywhere: famine after cattle plague
  function kill(d, f) {
    if (!(f > 0)) return;
    const k = 1 - f, n = d.dens;
    for (let c = 0; c < N; c++) if (n[c] > 0) {
      if (typeof States !== 'undefined') States.recordCrisisLoss(c, 'rinder', n[c] * f);
      n[c] *= k;
    }
    d.total *= k;
  }
  // epidemics move outward one band per tick; each place is struck once, with its own attack rate and fatality. One tick's epidemics
  // together kill at most MAX_EPI of any one place.
  const KEEP = new Float64Array(N).fill(1), MARK = new Uint8Array(N), TOUCH = new Int32Array(N), CAPC = new Float32Array(N);
  function stepWaves(d, dt) {
    const ds = st(d), ws = ds.waves; if (!ws.length) return;
    const li = W.landIdx, n = d.dens, tot0 = d.total;
    let nt = 0, crowdK = 0;
    for (const w of ws) {
      const pn = w.pan ? panBy(w.pan) : null, cap = w.cap || MAX_EPI;
      const p = PI[w.id], lo = w.r, hi = Math.max(3, (lo < 0 ? 0 : lo) + w.sp * dt), end = hi >= w.R || w.t0 - S.t > 150;
      for (let q = RS[d.r0], qe = RS[d.r1 + 1]; q < qe; q++) {
        const c = li[q], v = n[c]; if (v <= 1) continue;
        const g = gap(w.la, w.lo, c); if (g <= lo || (g > hi && !end)) continue;
        hitAt(w, d, c); if (!(hD > 0)) continue;
        if (!MARK[c]) { MARK[c] = 1; TOUCH[nt++] = c; }
        const previousLoss = Math.min(CAPC[c], 1 - KEEP[c]);
        if (cap > CAPC[c]) CAPC[c] = cap;
        KEEP[c] *= 1 - hD;
        if (typeof States !== 'undefined') States.recordCrisisLoss(c, w.id, v * (Math.min(CAPC[c], 1 - KEEP[c]) - previousLoss));
        w.kd += v * Math.min(cap, hD); if (pn) pn.kd += v * Math.min(cap, hD);
        if (p && p.gen === 'crowd') crowdK += v * hD;
      }
      w.r = hi; if (end) w.done = true;
    }
    let killed = 0;
    for (let i = 0; i < nt; i++) { const c = TOUCH[i], f = Math.min(CAPC[c] || MAX_EPI, 1 - KEEP[c]); killed += n[c] * f; n[c] *= 1 - f; KEEP[c] = 1; MARK[c] = 0; CAPC[c] = 0; }
    d.total = Math.max(0, d.total - killed);
    ds.waves = ws.filter(w => !w.done);
    if (tot0 > 0 && killed > 0) {
      // epidemics select for survivors' genes
      if (crowdK > 0) { d.traits.crowdImm = Math.min(1, d.traits.crowdImm + 0.2 * Math.min(0.6, crowdK / tot0)); d.seen.crowd = true; }
      d.traits.mhc = Math.min(1, d.traits.mhc + 0.1 * killed / tot0);
    }
  }
  // the chronicle reports each epidemic as it starts, with its expected toll; deaths then follow place by place in stepWaves
  function applyPend(d) {
    const ds = st(d);
    if (!ds.pend || !ds.pend.length) return;
    const pend = ds.pend; ds.pend = [];
    const mine = d.id === S.trackedId;
    const herd = pend.filter(x => PI[x.id] && PI[x.id].kind === 'herd'), hum = pend.filter(x => !(PI[x.id] && PI[x.id].kind === 'herd'));
    let hk = 1; for (const x of herd) hk *= 1 - x.die;
    kill(d, Math.min(MAX_EPI, 1 - hk));
    let keep = 1; for (const x of hum) keep *= 1 - x.die;
    if (1 - keep * hk > 0.08) d.recentEpi = S.t;
    if (hum.some(x => x.die > 0)) ds.epiT = S.t;
    // Repeated modest introductions from the same neighbours form one local episode.
    // The waves, immunity, losses and ecology panel still update on every arrival.
    const seen = ds.outbreakNotices || (ds.outbreakNotices = {});
    const reportable = pend.filter(x => {
      if (x.how === 'pandemic' || x.how === 'novel') return true;
      const last = seen[x.id];
      seen[x.id] = S.t;
      return last == null || last - S.t >= 250 || x.die >= 0.05 || (x.how === 'emerge' && S.dzFirst?.[x.id] == null);
    });
    S.dzFirst = S.dzFirst || {};
    for (const x of reportable.filter(y => y.how === 'emerge')) {
      const p = PI[x.id], first = S.dzFirst[p.id] == null;
      if (first) S.dzFirst[p.id] = S.t;
      if (!(first || mine)) continue;
      const v = { dis: p.n, from: p.from, name: d.name, pct: Math.round(x.die * 100) };
      S.log('disaster', p.kind === 'herd' ? T('{dis} emerges among the herds of {name}.', v)
        : x.die >= 0.01 ? T('{dis} crosses from {from} to people among {name} (−{pct}%).', v) : T('{dis} crosses from {from} to people among {name}.', v), d.lat, d.lon, true, diseaseEvent(p.id, p.kind === 'herd' ? 'Livestock epidemic' : 'Disease emergence'));
    }
    for (const x of hum.filter(y => y.how === 'pandemic')) {
      const pn = panBy(x.pan); if (!pn) continue;
      const v = { pan: panName(pn), origin: pn.oName, name: d.name, src: x.src, ill: Math.round(x.ill * 100), pct: Math.round(x.die * 100) };
      if (mine && pn.o !== d.id) S.log('disaster', x.src ? T('{pan} from {origin} reaches {name}, brought by {src}: ~{ill}% fall ill and ~{pct}% die as it spreads.', v)
        : T('{pan} spreads among {name}: ~{ill}% fall ill and ~{pct}% die.', v), d.lat, d.lon, mine, diseaseEvent(x.id, 'Pandemic'));
    }
    for (const x of hum.filter(y => y.how === 'novel')) {
      const pct = Math.round(x.die * 100);
      if (mine || pct >= 8) S.log('disaster', T('Novel pathogens: contact with {src} brings unfamiliar diseases to {tgt} (−{pct}%). Immune diversity (MHC) protects.', { src: x.src, tgt: d.name, pct }), d.lat, d.lon, mine, diseaseEvent('novel', 'Novel pathogens'));
    }
    const arr = reportable.filter(x => PI[x.id]?.kind !== 'herd' && !['emerge', 'novel', 'pandemic'].includes(x.how));
    if (arr.length) {
      let k2 = 1, k3 = 1, top = arr[0];
      for (const x of arr) { k2 *= 1 - x.die; k3 *= 1 - x.ill; if (x.die > top.die) top = x; }
      const pct = Math.round((1 - k2) * 100), names = list(arr.map(x => PI[x.id].n)), src = (arr.find(x => x.src) || {}).src;
      if (mine || pct >= 8) {
        const v = { list: names, src, name: d.name, pct, ill: Math.max(pct, Math.round((1 - k3) * 100)), sus: Math.round(top.sus * 100) };
        let s = pct < 1 ? T('Newly endemic among {name}: {list}.', v)
          : src ? T('Epidemic among {name}: {list} brought by {src}. ~{ill}% fall ill and ~{pct}% die as it spreads out from where it arrived.', v)
          : T('Epidemic among {name}, newcomers with no immunity to the local fevers: {list}; ~{ill}% fall ill and ~{pct}% die.', v);
        if (pct >= 1 && src && !(PI[top.id] && PI[top.id].kind === 'vector')) s += ' ' + (top.sus >= 0.97 ? T('Nobody alive had met it before.') : T('Only about {sus}% could catch it; the rest were immune from earlier outbreaks.', v));
        S.log('disaster', s, d.lat, d.lon, mine || pct >= 15, diseaseEvent(top.id));
      }
    }
    for (const x of reportable.filter(y => PI[y.id]?.kind === 'herd' && y.how !== 'emerge')) {
      if (!(mine || x.die >= 0.05)) continue;
      S.log('disaster', T('{dis} sweeps through the herds of {name}: cattle die in their thousands and famine follows (−{pct}%).', { dis: PI[x.id].n, name: d.name, pct: Math.round(x.die * 100) }), d.lat, d.lon, true, diseaseEvent(x.id, 'Livestock epidemic'));
    }
  }
  // ---------------- pandemic-class strains (world events, kept in S.pan) ----------------
  // Emergence and reach are separate. A pandemic-class strain is rare and emerges only where its conditions meet: influenza where human
  // flu is already endemic (a well-mixed population above its critical community size) and pigs and poultry are kept densely by
  // farmers (bird and human viruses reassort in pigs, the "mixing vessels"; rice paddies with ducks and pigs are the classic setting);
  // flea-borne plague where stored grain with its rats, the steppe-rodent foci and long-distance trade coexist. How far it then spreads
  // follows connectivity: contact neighbours always, trade partners, sea lanes between seafaring peoples, and the polities a people
  // belongs to (faster with roads, across an empire's whole extent, and to the polities it trades with). Without such links it stays with
  // a people and its neighbours (PAN_GEN hops of plain contact) and burns out when they are exhausted.
  // S.pan: [{ id, dis, sev, t0, o, oName, c, lat, lon, reach: { demeId: [t, gen, region] }, n, kd, done, tEnd }]
  const pans = () => S.pan || (S.pan = []);
  function panBy(id) { const L = pans(); for (let i = L.length - 1; i >= 0; i--) if (L[i].id === id) return L[i]; return null; }
  const panActive = dis => pans().some(x => !x.done && x.dis === dis);
  const panName = pn => pn.dis === 'flu' ? T('Pandemic influenza') : T('Flea-borne plague pandemic');
  function lnorm(med, sd, lo, hi) { const g = Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd()); return clamp(med * Math.exp(sd * g), lo, hi); }
  // peoples by polity (from the states map), rebuilt at most once a tick and only while something needs it
  let polT = null, polD = null, polMem = null;
  function polOf(d) {
    if (typeof States === 'undefined' || !States.fields || !States.E || !States.E.list || !States.E.list.length) return null;
    if (polT !== S.tick || !polD) {
      polT = S.tick; polD = new Map(); polMem = new Map();
      const own = States.fields.own, dom = States.fields.dom, li = W.landIdx;
      for (let q = 0; q < li.length; q++) {
        const c = li[q], o = own[c], di = dom[c]; if (!o || !di) continue;
        let m = polMem.get(o);
        if (!m) { const P = States.by(o); if (!P || P.died !== null) continue; polMem.set(o, m = new Set()); m.P = P; }
        if (m.has(di)) continue;
        m.add(di); let a = polD.get(di); if (!a) polD.set(di, a = []); a.push(m.P);
      }
    }
    return polD.get(d.id) || null;
  }
  // reassortment pressure (0–1): pigs and poultry kept densely by farmers among whom human influenza is endemic
  function fluMixing(d, ds) {
    if (!resKey(d, 'a:pig') || !resKey(d, 'a:chicken')) return 0;
    const f = PI.flu; if (!((ds.e.flu || 0) > 0.5) || (ds.mix || 0) < f.ccs) return 0;
    const fd = clamp((d.env.farmDens || 0) / 1.5, 0, 1) * lv(d, 'agriculture');
    const rice = d.dom.has('c:rice') ? 1 : 0.7;              // ducks on the paddies, pigs beside them
    const many = clamp((ds.mix || 0) / (10 * f.ccs), 0.2, 1); // many hosts: many strains meet
    return fd * rice * many;
  }
  // long-distance trade that carries rats, fleas and the sick: trade partners, sea trade, a polity's roads
  function longTrade(d) {
    const pi = polOf(d); let r = 0; if (pi) for (const P of pi) r = Math.max(r, P.roads || 0);
    return clamp(0.3 * Math.min(3, (d.trade || []).length) + 0.6 * lv(d, 'seatrade') + r, 0, 1);
  }
  // flea-borne plague: granaries and their rats, plague foci of steppe marmots and gerbils (own land or herders next door), long-distance trade
  function fleaCond(d) {
    if (!(d.techs.has('storage') && S.hasCereal(d))) return 0;
    const rats = Math.max(lv(d, 'protocities'), lv(d, 'states')); if (!rats) return 0;
    let foci = resKey(d, 'plag');
    if (foci < 1) for (const k in st(d).nb) { const x = S.deme(+k); if (x && x.alive && x.dis) foci = Math.max(foci, 0.6 * clamp((x.dis.env.plag || 0) / 0.15, 0, 1)); }
    return foci ? rats * foci * longTrade(d) : 0;
  }
  function panEmerge(d, ds, dt) {
    if (lv(d, 'agriculture') < 0.3) {
      // foragers keep no pigs or poultry: wild waterfowl now and then pass a bird influenza to a few camps, and it goes no further
      if (rnd() < 1 - Math.exp(-dt / 20000 * clamp(0.3 + 3 * (d.env.coast || 0), 0, 1))) spill(d);
      return;
    }
    if (!panActive('flu')) { const x = fluMixing(d, ds); if (x > 0 && rnd() < 1 - Math.exp(-1e-4 * x * dt)) panStart(d, 'flu'); } /* ~1% a century at full pressure */
  }
  // One world roll per tick. Ten fully connected host populations saturate the
  // emergence rate. Splitting a crowded world into more peoples cannot multiply it forever.
  function plagueEmergence(A, dt) {
    if (panActive('plague')) return;
    const hosts = [];
    let total = 0;
    for (const d of A) {
      if (lv(d, 'agriculture') < 0.3) continue;
      const weight = fleaCond(d);
      if (weight > 0) { total += weight; hosts.push([d, total]); }
    }
    if (!total || rnd() >= -Math.expm1(-Math.min(10, total) * dt / 25000)) return;
    const draw = rnd() * total;
    panStart(hosts.find(([, limit]) => limit > draw)[0], 'plague');
  }
  function spill(d) {
    const p = PI.flu, w = waveFor(d, p, 'spill');
    w.sus = 1; w.cfr = clamp(p.cfr * cfrMod(d, p) * 5, 0, 0.9); // bird strains kill many of the few they reach
    const pr = project(d, w); if (pr.die < 0.0003) return;
    launch(d, w, originCell(d, null, null), null); w.R = Math.min(w.R, 3);
    if (d.id === S.trackedId) S.log('disaster', T('A few camps of {name} fall sick with a bird influenza caught from wild waterfowl; it does not pass on far.', { name: d.name }), d.lat, d.lon, false, diseaseEvent('flu', 'Local outbreak'));
  }
  function panStart(d, dis) {
    const L = pans(), c = originCell(d, null, null);
    const pn = { id: (L.length ? L[L.length - 1].id : 0) + 1, dis, sev: dis === 'flu' ? lnorm(6, 0.25, 4, 10) : lnorm(1.4, 0.12, 1.1, 1.8),
      t0: S.t, o: d.id, oName: d.name, c, lat: c >= 0 ? W.lat[c] : d.lat, lon: c >= 0 ? W.lon[c] : d.lon, reach: {}, n: 0, kd: 0, done: false, tEnd: null };
    L.push(pn);
    while (L.length > 40) { const i = L.findIndex(x => x.done); if (i < 0) break; L.splice(i, 1); }
    S.log('disaster', dis === 'flu' ? (d.dom && d.dom.has('c:rice') ? T('A new and deadly influenza strain emerges among the pig-and-duck farmers of {name}.', { name: d.name }) : T('A new and deadly influenza strain emerges among the pig-and-poultry farmers of {name}.', { name: d.name }))
      : T('A flea-borne plague emerges among {name}: rats in the granaries and fleas in the trade goods can now carry it far.', { name: d.name }), pn.lat, pn.lon, true, diseaseEvent(dis, 'Pandemic'));
    panArrive(d, pn, null, 0);
    return pn;
  }
  function panArrive(d, pn, src, gen) {
    const ds = st(d), p = PI[pn.dis];
    pn.reach[d.id] = [S.t, gen, d.region]; pn.n++;
    if (pn.dis === 'plague') ds.flea = true;
    const w = waveFor(d, p, 'pandemic', false, pn), pr = project(d, w), im = ds.im[p.id] || 0;
    ds.last[p.id] = S.t;
    ds.im[p.id] = Math.min(p.imm, im + pr.ill * p.imm);
    if (pr.die > 0.0003) launch(d, w, src ? originCell(d, src, null) : pn.c, src);
    (ds.pend || (ds.pend = [])).push({ id: p.id, ill: pr.ill, die: pr.die, sus: w.sus, src: src ? src.name : null, how: 'pandemic', pan: pn.id });
    d.kDirty = true;
  }
  // each tick, every people the strain reached recently passes it along its links
  function stepPan(dt) {
    const L = pans(); if (!L.some(x => !x.done)) return;
    const DM = new Map(); for (const x of S.demes) DM.set(x.id, x);
    for (const pn of L) {
      if (pn.done) continue;
      let live = 0;
      const hop = (tid, rate, g, src) => {
        if (pn.reach[tid] || g > PAN_GEN) return;
        const t = DM.get(tid); if (!t || !t.alive || (t.m && t.m.closed > 0)) return;
        if (rnd() < 1 - Math.exp(-rate * dt)) panArrive(t, pn, src, g);
      };
      for (const k of Object.keys(pn.reach)) {
        const r = pn.reach[k], el = r[0] - S.t; if (el > Math.max(150, dt)) continue;
        const sd = DM.get(+k); if (!sd || !sd.alive) continue;
        const sds = st(sd);
        if (el > Math.max(PAN_INF, dt) && !sds.waves.some(w => w.pan === pn.id)) continue; /* passes it on while its own epidemic spreads (coarse deep-time ticks: for that tick) */
        live++;
        const sea = lv(sd, 'seatrade') >= 0.5 || lv(sd, 'navigation') >= 0.5;
        for (const nk in sds.nb) {
          if (sds.nb[nk] - S.t > 60) continue;
          const t = DM.get(+nk), lane = sea && t && (lv(t, 'seatrade') >= 0.5 || lv(t, 'navigation') >= 0.5); // ships between seafaring peoples are a network, not a frontier
          hop(+nk, 0.35, lane ? 0 : r[1] + 1, sd);
        }
        if (sd.trade) for (const tr of sd.trade) hop(tr.target, 0.3, 0, sd);
        const pi = polOf(sd);
        if (pi) for (const P of pi) {
          const rate = 0.1 + 0.6 * (P.roads || 0) + (P.kind === 'empire' ? 0.15 : 0); // couriers, armies, tax grain along the roads
          for (const mid of polMem.get(P.id) || []) hop(mid, rate, 0, sd);
          if (P.trade) for (const tp of P.trade) for (const mid of polMem.get(tp.id) || []) hop(mid, tp.sea ? 0.25 : 0.15, 0, sd);
        }
      }
      if (!live) {
        pn.done = true; pn.tEnd = S.t;
        const v = { pan: panName(pn).toLowerCase(), origin: pn.oName, n: pn.n, k: fmtN(pn.kd) };
        S.log('disaster', pn.n > 1 ? T('The {pan} that began among {origin} has run its course: it reached {n} peoples and killed about {k}.', v)
          : T('The {pan} that began among {origin} has run its course without spreading beyond them; about {k} died.', v), pn.lat, pn.lon, !!pn.reach[S.trackedId], diseaseEvent(pn.dis, 'Pandemic ended'));
      }
    }
  }
  // how far a strain has travelled from where it began (degrees)
  function panDist(pn) { let m = 0; for (const k in pn.reach) { const x = S.deme(+k); if (x) m = Math.max(m, angDeg(pn, x)); } return m; }
  // did a pandemic strike region r between t0 (earlier) and t1? (the ancient-DNA replacement report asks)
  function epidemicIn(r, t0, t1) { return pans().some(pn => Object.values(pn.reach).some(x => x[2] === r && x[0] <= t0 && x[0] >= t1)); }

  // ---------------- per-tick update ----------------
  function update(d, ds, dt) {
    const conn = ds.conn, mix = ds.mix || 0; // conn: everyone in touch (chronic diseases, herds); mix: the well-mixed town and village people (crowd diseases)
    // a people's own diseases on first sight: the fevers of their homeland, with the immunity of natives
    if (!ds.init) {
      ds.init = true;
      for (const p of ORIG) if ((ds.org[p.id] || 0) > 0.003) { ds.e[p.id] = 1; ds.im[p.id] = p.imm * 0.9; }
    }
    const mine = d.id === S.trackedId;
    for (const p of P) {
      if (p.kind === 'env') continue;
      const id = p.id, e = ds.e[id] || 0;
      if (e > 0) {
        let fade = 0;
        if (p.kind === 'vector') { if (envP(ds, p) < 0.0015) fade = dt / 30; }
        else if (p.kind === 'crowd') { if (mix < p.ccs && !(p.keepRes && resW(d, p) >= 0.2)) fade = dt / 25 * (1 - mix / p.ccs) * 2; }
        else if (p.kind === 'chronic') { if (conn < (p.minN || 3000)) fade = dt / 300; }
        else if (p.kind === 'zoon') { if (!((ds.env.plag || 0) > 0.02) && !(d.techs.has('storage') && lv(d, 'protocities') >= 0.5 && conn > 50000)) fade = dt / 120; }
        else if (p.kind === 'herd') { if (!hosts(d, p)) fade = 1; else if (conn < p.ccs) fade = dt / 25 * (1 - conn / p.ccs) * 2; }
        if (fade) {
          const ne = e - fade;
          if (ne <= 0) {
            delete ds.e[id];
            if (mine && p.kind === 'herd') S.log('disaster', T('{dis} burns out among {name}: too few people (under ~{ccs}) to keep it going. Immunity will fade.', { dis: p.n, name: d.name, ccs: fmtN(p.ccs) }), d.lat, d.lon, false, diseaseEvent(id, 'Outbreak ended'));
            else if (mine && p.kind === 'crowd') S.log('disaster', T('{dis} burns out among {name}: too few people living close together in towns and villages (under ~{ccs}) to keep it going. Children born from now on will not be immune.', { dis: p.n, name: d.name, ccs: fmtN(p.ccs) }), d.lat, d.lon, false, diseaseEvent(id, 'Outbreak ended'));
          } else ds.e[id] = ne;
        } else ds.e[id] = Math.min(1, e + dt / 20);
        const tgt = p.imm * (ds.e[id] || 0), im = ds.im[id] || 0;
        if (tgt > im) ds.im[id] = im + (tgt - im) * Math.min(1, dt / 25);
      } else {
        // the immune die and the newborn are susceptible (cohort turnover), and some immunity wanes as the pathogen changes
        if (ds.im[id]) { ds.im[id] *= Math.exp(-dt * (p.kind === 'herd' ? 1 / 25 : 1 / TURN + (p.wane ? 1 / p.wane : 0))); if (ds.im[id] < 0.01) delete ds.im[id]; }
        if (p.origin) { if ((ds.org[id] || 0) > 0.003) arrive(d, p, null, 'local'); continue; } // settling the fever lands: newcomers meet the local fevers
        if (p.ancestral && S.t <= p.ancestral && AFR.has(d.region) && conn >= p.minN && rnd() < 1 - Math.exp(-dt / 2000)) { arrive(d, p, null, 'ancestral'); continue; }
        const R = resW(d, p); if (R <= 0) continue;
        if (p.ccs && (p.kind === 'herd' ? conn < 0.3 * p.ccs : mix < 0.5 * p.ccs)) continue;
        const sf = p.kind === 'herd' ? lv(d, 'pastoralism') : p.kind === 'zoon' ? Math.max(settle(d), 0.5 * lv(d, 'pastoralism')) : settle(d);
        const lam = p.rate * R * sf;
        if (lam > 0 && rnd() < 1 - Math.exp(-lam * dt)) arrive(d, p, null, 'emerge');
      }
    }
    // herds recover; cattle in the tsetse belt slowly become trypanotolerant (N'Dama, West African shorthorn)
    if (ds.herdLoss > 0.005) { ds.herdLoss *= Math.exp(-dt / 40); if (Math.abs((ds.hlK || 0) - ds.herdLoss) > 0.05) { ds.hlK = ds.herdLoss; d.kDirty = true; } }
    else ds.herdLoss = 0;
    if (d.dom && d.dom.has('a:cattle') && lv(d, 'pastoralism') > 0.3 && (ds.env.tse || 0) > 0.02) ds.tol = Math.min(0.8, (ds.tol || 0) + dt / 5000 * Math.min(1, ds.env.tse * 3));
    for (const k in ds.nb) if (ds.nb[k] - S.t > 500) delete ds.nb[k];
  }
  function tick(A, dt) {
    ensureEnv();
    maritime(A, dt);
    for (const d of A) {
      const ds = st(d);
      if (ds.scanT == null || ds.gen !== envGen || (S.tick + d.id) % 6 === 0) scan(d);
      ds.conn = d.total + ds.cAcc; ds.cAcc = 0;
      ds.mix = (ds.mixOwn || 0) + (ds.cMix || 0); ds.cMix = 0;
      update(d, ds, dt);
    }
    for (const d of A) panEmerge(d, st(d), dt);
    plagueEmergence(A, dt);
    stepPan(dt);
    for (const d of A) { applyPend(d); stepWaves(d, dt); }
    for (const d of A) st(d).b = computeBurden(d);
  }

  // ---------------- burdens & effects ----------------
  // chronic parasite load (0–1): worms of warm wet soil, worse with farming villages and crowding; flukes where snails and canals meet
  function parasite(d) {
    const ds = st(d), en = ds.env, ag = lv(d, 'agriculture');
    const densF = clamp(Math.log10(1 + (en.dens || 0)) / 1.5, 0, 1);
    let pl = (en.worm || 0) * (0.5 + 0.25 * ag + 0.25 * densF);
    if (ds.e.schi) pl += 0.6 * ((en.schi || 0) + 0.8 * lv(d, 'irrigation') * (en.warm || 0)) * (0.4 + 0.6 * ag);
    return clamp(pl * (1 - 0.75 * lv(d, 'industry')) * (1 - 0.15 * lv(d, 'medicine')), 0, 1);
  }
  function parasiteAt(d, c) {
    const ag = lv(d, 'agriculture'), densF = clamp(Math.log10(1 + d.dens[c] / Math.max(1, W.area[c])) / 1.5, 0, 1);
    let pl = F.worm[c] * (0.5 + 0.25 * ag + 0.25 * densF);
    if (st(d).e.schi) pl += 0.6 * (F.schi[c] + 0.8 * lv(d, 'irrigation') * F.warm[c]) * (0.4 + 0.6 * ag);
    return clamp(pl * (1 - 0.75 * lv(d, 'industry')) * (1 - 0.15 * lv(d, 'medicine')), 0, 1);
  }
  function computeBurden(d) {
    const ds = st(d), e = ds.e, en = ds.env;
    let crowd = 0, n = 0;
    for (const p of P) { const v = e[p.id] || 0; if (!v || p.kind === 'herd' || p.kind === 'env') continue; n++; if (p.gen === 'crowd') crowd += v * p.sel * (p.densInf ? 0.3 + 0.7 * resKey(d, 'dens') : 1); }
    const vivB = (en.viv || 0) * (e.viv || 0) * (1 - (d.alleles.duffy || 0)), yfB = (en.aed || 0) * (e.yf || 0), trB = (en.tse || 0) * (e.tryp || 0);
    const epi = ds.epiT !== undefined && ds.epiT - S.t < 300 ? 0.15 : 0;
    const nov = ds.novT !== undefined && ds.novT - S.t < 2000 ? 1 : 0;
    return { crowd, epi, n, trop: clamp((d.env.malaria || 0) + 0.35 * vivB + 0.4 * yfB + 0.3 * trB, 0, 1), mhc: 0.025 * n + 0.05 * nov, pl: ds.pl || 0, vivB, yfB, trB };
  }
  // what selection on crowdImm / tropImm / mhc sees (used by Sim.optima)
  function burden(d) { const ds = st(d); return ds.b || (ds.b = computeBurden(d)); }
  function parasiteLoad(d) { return st(d).pl || 0; }
  function malF(d) { const ds = st(d); return ds.init ? (ds.e.fal || 0) : (OLD.has(d.region) ? 1 : 0); }
  function vivax(d) { const ds = st(d); return (ds.env.viv || 0) * (ds.init ? (ds.e.viv || 0) : (OLD.has(d.region) ? 1 : 0)); }
  // child growth: worms and repeated fevers stunt children (cm of adult height lost; others may use it, e.g. for menarche)
  function growthPenalty(d) { return 4 * parasiteLoad(d) + 1.5 * clamp((d.env.malaria || 0) * (1 - Bio.malProt(d)), 0, 1); }
  // computeK factors, precomputed once per call (the per-cell loop only reads arrays)
  function kHooks(d, tr, medF) {
    ensureEnv();
    const ds = st(d), e = ds.e, b = ds.b || computeBurden(d);
    let cw = 0; for (const p of P) if (p.kw && e[p.id]) cw += e[p.id] * p.kw;
    return {
      fal: F.fal, tse: F.tse, malF: malF(d),
      // dense towns: a base of generic filth diseases (dysentery, typhoid) plus the endemic crowd diseases actually present
      crowdP: clamp(medF * (0.15 * (1 - tr.crowdImm) + (1 - 0.7 * tr.crowdImm) * cw), 0, 0.4),
      herd: 1 - (ds.herdLoss || 0), tsF: 0.85 * (1 - 0.6 * (ds.tol || 0)),
      kF: (1 - 0.08 * (ds.pl || 0)) * (1 - 0.06 * b.vivB) * (1 - 0.05 * b.yfB) * (1 - 0.04 * b.trB),
    };
  }
  // adult infection deaths from endemic diseases other than falciparum (which mortality() handles itself)
  function infect(d) {
    const ds = st(d), e = ds.e, en = ds.env; let s = 0;
    for (const p of P) {
      const v = e[p.id]; if (!v || !p.inf) continue;
      let x = v * p.inf * (1 - 0.5 * (ds.im[p.id] || 0));
      if (p.kind === 'vector') x *= clamp((en[p.env] || 0) * 1.5, 0, 1);
      if (p.id === 'viv') x *= 1 - 0.9 * (d.alleles.duffy || 0);
      if (p.densInf) x *= 0.3 + 0.7 * resKey(d, 'dens'); // density-driven: mild in mobile bands, heavy in crowded villages
      s += x;
    }
    return clamp(s + 0.12 * (ds.pl || 0), 0, 0.5);
  }
  // extra deaths before 15: endemic crowd diseases become childhood diseases; worms weaken children
  function infant(d) {
    const ds = st(d), e = ds.e, en = ds.env; let s = 0;
    for (const p of P) { const v = e[p.id]; if (!v || !p.child) continue; s += v * p.child * (p.kind === 'vector' ? clamp((en[p.env] || 0) * 1.5, 0, 1) : 1 - 0.5 * (d.traits.crowdImm || 0)); }
    return clamp((s + 0.04 * (ds.pl || 0)) * (1 - 0.8 * lv(d, 'industry')), 0, 0.1);
  }

  // ---------------- threats: diseases next door that you have no defence against ----------------
  /* why immune diversity is low, if it is: a founder bottleneck, a small isolated population, inbreeding (Ecology tab) */
  function mhcNote(d) {
    const out = [], f = d.mhcFnd, ne = S.Ne ? S.Ne(d) : d.total * 0.33, ib = inbreed(d);
    if (f && f.loss > 0.05 && f.t - S.t < 60000)
      out.push(T('Your people descend from a small founding group (about {n} breeding people, {k} thousand years ago) that carried only part of their ancestors\' immune (HLA) variants, as the first Americans and Polynesians did. Gene flow and slow selection bring them back.', { n: fmtN(f.n), k: Math.max(1, Math.round((f.t - S.t) / 1000)) }));
    if (ne < 1000) out.push(T('A small, isolated population loses immune variants to drift; contact and marrying out bring new ones.'));
    if (ib > 0.15) out.push(T('Inbreeding: the sick die about {n}% more often (more people carry two copies of the same HLA types).', { n: Math.round(100 * INB_CFR * ib) }));
    return out.join(' ');
  }
  function threats(d) {
    const ds = st(d), out = {};
    for (const k in ds.nb) {
      if (ds.nb[k] - S.t > 300) continue;
      const x = S.deme(+k); if (!x || !x.alive || !x.dis) continue;
      for (const id in x.dis.e) {
        const p = PI[id]; if (!p || x.dis.e[id] < 0.2 || (ds.e[id] || 0) > 0 || !susceptible(d, p)) continue;
        const ex = expect(d, p);
        if (!out[id] || ex.die > out[id].sev) out[id] = { p, sev: ex.die, ill: ex.ill, by: x };
      }
    }
    return Object.values(out).sort((a, b) => b.sev - a.sev);
  }
  function tips(d) {
    const th = threats(d).filter(x => x.p.kind !== 'herd' && x.sev >= 0.08);
    const out = [];
    if (th.length) { let k = 1; for (const x of th) k *= 1 - x.sev; out.push(T('{who} carry {list} — your people have no immunity. Contact could kill ~{pct}%.', { who: esc(th[0].by.name), list: list(th.slice(0, 3).map(x => x.p.n.toLowerCase())), pct: Math.round(Math.min(MAX_EPI, 1 - k) * 100) })); }
    return out;
  }

  // ---------------- ecology-tab panel ----------------
  function bar(v, col) { return `<div class="fb"><i style="width:${Math.round(clamp(v, 0, 1) * 100)}%;background:${col}"></i></div>`; }
  function panelHTML(d) {
    const ds = st(d), b = burden(d), tr = d.traits;
    const dIco = p => `<span data-icon="${DIS_ICON[p.id] || 'disease-novel'}">${p.ic}</span>`; // icon slot for js/icons.js
    let h = `<div class="lbl" data-tip="${esc(T('Each disease has its own vector, climate, attack rate and fatality. Crowd diseases jump from livestock and persist only in large, settled populations. Survivors are immune, so an epidemic returns once enough children have been born since the last. Deaths rise with density, hunger, worms, malaria and everyone falling ill at once.'))}">${T('Disease')} ⓘ</div>`;
    const rows = [];
    for (const p of P) {
      if (p.kind === 'env') continue;
      const e = ds.e[p.id] || 0, im = ds.im[p.id] || 0, la = ds.last[p.id];
      if (!e && im < 0.05) continue;
      const tag = !e ? (la !== undefined && p.kind !== 'vector' ? T('gone; last epidemic {n} years ago, {s}% could catch it', { n: Math.round(la - S.t), s: Math.round((1 - im) * 100) }) : T('gone — immunity fading'))
        : p.kind === 'crowd' && (ds.mix || 0) < p.ccs && !(p.keepRes && resW(d, p) >= 0.2) ? T('burning out') : p.kind === 'herd' ? T('in the herds') : T('endemic');
      rows.push(`<div class="foodrow" data-tip="${esc(p.d)}"><span>${dIco(p)}</span><span>${p.n} <small style="opacity:.7">${tag}</small></span>${bar(im, e ? '#6fc0e0' : '#8a8a96')}<span class="n2">${Math.round(im * 100)}%</span></div>`);
    }
    h += rows.length ? `<div class="small" style="opacity:.8">${T('Diseases you live with, and the share immune')}</div>` + rows.join('') : `<div class="small">${T('No endemic diseases yet.')}</div>`;
    for (const w of ds.waves) {
      const p = PI[w.id], pn = w.pan ? panBy(w.pan) : null, nm = pn ? dIco(p) + ' ' + panName(pn) : p ? dIco(p) + ' ' + p.n : '<span data-icon="disease-novel">🦠</span> ' + T('Novel pathogens');
      h += `<div class="small" style="color:#e8a056">${nm}: ${T('epidemic spreading, {pct}% of the way across your land; about {k} dead so far.', { pct: Math.round(100 * clamp(w.r / Math.max(1, w.R), 0, 1)), k: fmtN(w.kd) })}</div>`;
    }
    for (const pn of pans()) {
      if (pn.done) continue;
      const v = { pan: panName(pn), origin: esc(pn.oName), n: Math.max(0, Math.round(pn.t0 - S.t)), k: pn.n, km: fmtN(Math.round(panDist(pn) * 111 / 100) * 100), dead: fmtN(pn.kd) };
      h += `<div class="small" style="color:#e07a6a;margin-top:3px" data-tip="${esc(T('A pandemic-class strain, far deadlier than ordinary ones. It travels as far as people are connected: neighbours, trade partners, sea lanes, roads and empires. Without such links it burns out locally.'))}"><span data-icon="disease-pandemic">⚠</span> ${dIco(PI[pn.dis])} ${T('{pan} from {origin} ({n} years ago): reached {k} peoples, up to {km} km from where it began; about {dead} dead.', v)} ${pn.reach[d.id] ? T('It has reached your people.') : T('It has not reached your people.')} ⓘ</div>`;
    }
    const stats = [];
    if (d.techs.has('storage') || d.techs.has('agriculture') || Object.keys(ds.e).some(id => PI[id] && PI[id].kind === 'crowd'))
      stats.push(`<div data-tip="${esc(T('Town and village dwellers among your people and those you are in contact with. Acute crowd diseases need a large, well-mixed population to keep finding new children (~250,000 for measles, 200,000 for smallpox) or they burn out. Scattered bands hardly count.'))}"><span>${T('Well-mixed population')}</span><span>${fmtN(ds.mix || 0)}</span></div>`,
        `<div data-tip="${esc(T('Everyone you are in touch with: your people plus neighbours, trade partners and sea lanes. Tuberculosis, leprosy and cattle plague need only this.'))}"><span>${T('Connected population')}</span><span>${fmtN(ds.conn || d.total)}</span></div>`);
    stats.push(`<div data-tip="${esc(T('Worms and flukes of warm, wet ground, worse with farming villages, crowding and irrigation. They lower capacity slightly, add to infection deaths and stunt children.'))}"><span>${T('Parasite load')}</span><span>${Math.round(b.pl * 100)}%</span></div>`);
    const gp = growthPenalty(d); if (gp > 0.3) stats.push(`<div><span>${T('Child growth lost')}</span><span>~${gp.toFixed(1)} cm</span></div>`);
    if ((ds.env.tse || 0) > 0.02) stats.push(`<div data-tip="${esc(T('Tsetse flies carry trypanosomes that kill cattle and horses (nagana). Herding and horses pay poorly in the tsetse belt; cattle kept there for millennia become partly trypanotolerant.'))}"><span>${T('Land in the tsetse belt')}</span><span>${DETAILS(Math.round(ds.env.tse * 100) + '%', ds.tol > 0.05 && T('tolerant herds {n}%', { n: Math.round(ds.tol * 100) }))}</span></div>`);
    if (ds.herdLoss > 0.03) stats.push(`<div><span>${T('Herds lost to cattle plague')}</span><span>−${Math.round(ds.herdLoss * 100)}%</span></div>`);
    h += `<div class="stats">${stats.join('')}</div>`;
    h += `<div class="small" data-tip="${esc(T('Inherited defences are selected by the diseases you carry: crowd immunity by crowd diseases, tropical resistance by malaria and other fevers, immune diversity by the number of pathogens and contacts.'))}">${T('Inherited defences: crowd-disease immunity {a}%, tropical resistance {b}%, immune diversity (MHC) {c}%.', { a: Math.round(tr.crowdImm * 100), b: Math.round(tr.tropImm * 100), c: Math.round(tr.mhc * 100) })} ⓘ</div>`;
    { const mn = mhcNote(d); if (mn) h += `<div class="small" style="opacity:.85">${mn}</div>`; } /*mhc:note*/
    const th = threats(d);
    if (th.length) h += `<div class="small" style="color:#e8a056;margin-top:3px"><span data-icon="disease-naive">⚠</span> ${T('Neighbours carry diseases you have no immunity to:')} ${SEQ(th.slice(0, 5).map(x => `${dIco(x.p)} ${x.p.n} <span style="opacity:.75">(${esc(x.by.name)}, ${x.p.kind === 'herd' ? T('~{n}% of herds', { n: Math.round(x.sev * 100) }) : T('~{ill}% would fall ill, ~{die}% die', { ill: Math.round(x.ill * 100), die: Math.round(x.sev * 100) })})</span>`))}</div>`;
    return h;
  }

  // ---------------- map layers ----------------
  const LAYERS = { dz_mal: T('Malaria risk'), dz_end: T('Endemic diseases'), dz_tse: T('Tsetse belt (sleeping sickness, nagana)'), dz_par: T('Parasite load') };
  const isLayer = l => !!LAYERS[l];
  const mode = l => l === 'dz_end' ? 'block' : 'smooth';
  const R_MAL = [[255, 236, 150], [240, 140, 40], [190, 20, 30]], R_END = [[70, 110, 90], [190, 200, 80], [240, 120, 50], [220, 40, 90]],
    R_TSE = [[90, 70, 30], [180, 140, 40], [240, 210, 70]], R_PAR = [[60, 100, 80], [170, 180, 60], [225, 110, 50]];
  function ramp(stops, t) {
    t = clamp(t, 0, 1) * (stops.length - 1); const i = Math.min(stops.length - 2, Math.floor(t)), f = t - i, a = stops[i], b = stops[i + 1];
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
  }
  const domN = new Float32Array(N), domI = new Int16Array(N);
  function nEndemic(d) { const e = st(d).e; let n = 0; for (const id in e) if (PI[id] && PI[id].kind !== 'herd') n++; return n; }
  function paintCells(data, layer) {
    ensureEnv();
    const A = S.alive(), li = W.landIdx;
    domN.fill(0); domI.fill(-1);
    A.forEach((d, i) => { for (let q = RS[d.r0]; q < RS[d.r1 + 1]; q++) { const c = li[q], v = d.dens[c]; if (v > 2 && v > domN[c]) { domN[c] = v; domI[c] = i; } } });
    const cnt = layer === 'dz_end' ? A.map(nEndemic) : null;
    const set = (j, col, a) => { data[j] = col[0]; data[j + 1] = col[1]; data[j + 2] = col[2]; data[j + 3] = a; };
    for (let q = 0; q < li.length; q++) {
      const c = li[q], j = c * 4, di = domI[c];
      if (layer === 'dz_mal') {
        const f = F.fal[c], vv = 0.45 * F.viv[c], pot = Math.max(f, vv);
        if (pot < 0.02) continue;
        const e = di >= 0 ? st(A[di]).e : null;
        const r = e ? Math.max(e.fal ? f : 0, e.viv ? vv : 0) : 0;
        if (r > 0.02) set(j, ramp(R_MAL, r), 110 + 130 * r);
        else set(j, [150, 155, 175], 35 + 90 * pot); // mosquitoes, but no malaria among the people here (or nobody here)
      } else if (layer === 'dz_tse') {
        const v = F.tse[c]; if (v < 0.03) continue;
        set(j, ramp(R_TSE, v), 60 + 170 * v);
      } else if (di >= 0) {
        if (layer === 'dz_end') { const n = cnt[di]; set(j, n ? ramp(R_END, n / 9) : [55, 70, 80], n ? 215 : 120); }
        else if (layer === 'dz_par') set(j, ramp(R_PAR, parasiteAt(A[di], c)), 205);
      }
    }
  }
  function layerValue(layer, c, d) {
    ensureEnv();
    const pct = v => Math.round(v * 100) + '%';
    if (layer === 'dz_tse') return pct(F.tse[c]);
    if (layer === 'dz_mal') {
      const e = d && st(d).e;
      const risk = Math.max(e?.fal ? F.fal[c] : 0, e?.viv ? 0.45 * F.viv[c] : 0);
      return risk > 0.02 ? pct(risk) : Math.max(F.fal[c], 0.45 * F.viv[c]) >= 0.02 ? T('Mosquitoes, but no malaria among the people here') : T('Low risk');
    }
    if (!d) return T('No local population');
    return layer === 'dz_end' ? nEndemic(d) : pct(parasiteAt(d, c));
  }
  function legendHTML(layer) {
    const g = (stops, a, b) => `<div class="grad" style="background:linear-gradient(90deg,${stops.map(s => 'rgb(' + s.map(Math.round).join(',') + ')').join(',')})"></div><div class="ends"><span>${a}</span><span>${b}</span></div>`;
    const cat = (c, n) => `<div class="cat"><span class="sw" style="background:rgb(${c.join(',')})"></span>${n}</div>`;
    if (layer === 'dz_mal') return `<div>${T('Malaria risk (falciparum, plus vivax)')}</div>` + g(R_MAL, T('low risk'), T('intense transmission')) + cat([150, 155, 175], T('Mosquitoes, but no malaria among the people here'));
    if (layer === 'dz_end') return `<div>${T('Endemic human diseases of the main people in each place')}</div>` + g(R_END, '1', '9+') + cat([55, 70, 80], T('No endemic disease'));
    if (layer === 'dz_tse') return `<div>${T('Tsetse belt: sleeping sickness and nagana')}</div>` + g(R_TSE, T('patchy'), T('dense fly country')) + `<div class="small">${T('Cattle and horses sicken here; herding pays poorly.')}</div>`;
    if (layer === 'dz_par') return `<div>${T('Chronic parasite load (worms & flukes)')}</div>` + g(R_PAR, T('light load'), T('heavy load'));
    return null;
  }
  // map layer options sit after "Main cause of death"
  (function addLayers() {
    if (typeof document === 'undefined') return;
    const sel = document.getElementById('layer'); if (!sel || sel.querySelector('option[value="dz_mal"]')) return;
    const at = sel.querySelector('option[value="death"]'), ref = at ? at.nextSibling : null;
    for (const k in LAYERS) { const o = document.createElement('option'); o.value = k; o.textContent = LAYERS[k]; sel.insertBefore(o, ref); }
  })();

  return { inbreed, mhcNote, P, PI, F, LAYERS, tick, contact, firstContact, inherit, kHooks, infect, infant, malF, vivax, burden, parasiteLoad, parasiteAt, growthPenalty,
    threats, tips, panelHTML, isLayer, mode, paintCells, legendHTML, layerValue, sevFor, expect, waveFor, project, ensureEnv, state: st, scan, applyPend, stepWaves,
    epidemicIn, diseaseEvent, pandemics: pans, panStart, panArrive, stepPan, fluMixing, fleaCond };
})();
