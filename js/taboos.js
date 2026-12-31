// =====================================================================
// Taboos and Henrich-style cultural evolution (The Secret of Our Success; The WEIRDest People in the World).
//
// Taboos: each people holds every taboo at a strength 0–4 (tiers: unknown, selective, medium, strong, cemented).
// Conditions pull each one towards a target; higher tiers are sticky, so maladaptive taboos can persist, and strong
// shared taboos bind a people (cohesion, prosocial norms), which is why they persist. Taboos spread by contact and
// shared faith, and with conquest. Players spend tradition points to push a taboo one tier, priced by how well it fits
// (never an order: conditions keep acting afterwards).
//
// Henrich mechanics: prestige-biased and conformist transmission of skills, local know-how of biomes (familiarity),
// cultural group selection (prosocial norms win wars and spread to the defeated), and long childhoods that raise the
// proficiency ceiling of complex skills and slow their fade.
//
// Also: hierarchy (egalitarian → stratified), the mix of beliefs each people holds, and the rare church that bans cousin marriage.
//
// Deme fields: taboo {id: 0–4}, tabooT {id: year last pushed}, tbHold {id: [year, tau, dir]}, fam {region·16+biome: 0–1}, kuruT, _tbTg, _tbContactT,
// _tbNbAgg, _tbWarT, _bshare, hier (0–1), bel {belief: share}, belT (year last promoted), church (year founded), _belTg.
// All default when missing (old saves: biomeFam [16] becomes fam; d.belief becomes a 75% share of bel).
// =====================================================================
'use strict';

const Taboos = (() => {
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
  const rnd = () => Math.random();
  const gauss = () => { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const lv = (d, k) => d.techs.level(k);
  const has = (d, k) => d.techs.has(k);
  const domHas = (d, k) => !!(d.dom && d.dom.has(k));
  const brew = d => has(d, 'agriculture') && has(d, 'storage');
  const PN = s => (typeof Sim !== 'undefined' && Sim.PN) ? Sim.PN(s) : s;

  // ---------------- tiers ----------------
  const TIER_N = [T('unknown'), T('selective'), T('medium'), T('strong'), T('cemented')];
  const tierOf = v => v < 0.5 ? 0 : v < 1.5 ? 1 : v < 2.5 ? 2 : v < 3.5 ? 3 : 4;
  // a per-tier table read at a continuous strength (tiers sit at 0, 1, 2, 3, 4)
  const lerp = (a, v) => { v = clamp(v, 0, 4); const i = Math.min(3, Math.floor(v)), f = v - i; return a[i] + (a[i + 1] - a[i]) * f; };
  const UP = [1, 0.8, 0.6, 0.4, 0];        // how readily a taboo strengthens from each tier
  const DOWN = [0, 0.7, 0.4, 0.15, 0.03];  // ...and weakens: cemented taboos barely move
  const DRIFT = 0.3 / 1000;                // per year, towards the target
  const UP_COST = [0, 3, 5, 8, 14];        // TP to push into a tier
  const DOWN_COST = [0, 3, 5, 9, 18];      // TP to push out of a tier
  const COOL = 1000;                       // years between pushes of the same taboo
  /* how steeply a push's price rises with how far it goes against the conditions (default 1.6). The cousin-marriage ban's
     conditions sit near zero for almost every people without a church, so at the default slope each tier cost about double
     (4 / 9 / 18 / 36 TP); a gentler slope keeps it dearer than a fitting taboo without putting it out of reach (4 / 7 / 12 / 24). */
  const MIS_K = { cousin: 0.7 };
  const FAM_PEN = 0.25;                    // capacity lost in a wholly unfamiliar biome
  /* A paid push carries momentum: the people who paid for it (teachers, elders, sanctions) keep enforcing it, so for a while
     conditions only erode it slowly. tbHold {id: [year pushed, tau years, dir]}; the momentum r = exp(−(elapsed / tau)²) is a
     plateau that then falls away, and damps any drift against the push by (1 − r). tau grows with what was paid and is longer
     in the fast-moving deep past, where a step is 100–250 years (deepHold: ×3 before 200 ka, easing to ×1 by 50 ka; it once
     shared that curve with a points bonus for the guided people, since removed): ≈ 7,300 years for 6 TP late on, 22,000 at 1 Ma.
     (Raised 1.5× from 2000 / 2500 / 30000: paid pushes wore off too fast to be worth their price.) */
  const HOLD_K = 3000, HOLD_MIN = 4000, HOLD_MAX = 45000;
  const deepHold = t => t >= 200000 ? 3 : t <= 50000 ? 1 : 1 + 2 * Math.log(t / 50000) / Math.log(4);
  const holdTau = (cost, t) => clamp(HOLD_K * Math.sqrt(cost) * deepHold(t), HOLD_MIN, HOLD_MAX);
  function holdOf(d, k) {
    const h = d.tbHold && d.tbHold[k]; if (!h) return null;
    const el = Math.max(0, h[0] - Sim.t), x = el / h[1], r = Math.exp(-x * x);
    if (r < 0.02) { delete d.tbHold[k]; return null; }
    return { r, dir: h[2], left: Math.round(h[1] * Math.sqrt(Math.log(10)) - el) }; // years until the momentum is down to a tenth
  }

  const val = (d, k) => { const t = d.taboo; if (!t) return k === 'incest' ? 4 : 0; const v = t[k]; return v === undefined ? (k === 'incest' ? 4 : 0) : v; };
  const sv = (d, k) => val(d, k) / 4;
  function ensure(d) { if (!d.taboo) d.taboo = { incest: 4 }; return d.taboo; }
  // natural uptake of new norms needs language to teach and enforce them
  const gateOf = d => clamp((d.traits.language - 0.15) / 0.35, 0, 1);
  /* conformist transmission (Boyd & Richerson 1985): learners copy the commoner variant more often than its frequency, so a
     custom held by most spreads to all and one held by few dies out, Δp ∝ p(1−p)(2p−1). It depends on frequency, not on group
     size: size already enters through the effective and cultural population sizes (Ne, neC) */
  const confTerm = p => p * (1 - p) * (2 * p - 1);
  const CONF = 0.25 / 1000;                // per year, within a people
  // the frequency among the cultural models a learner sees (own people plus a neighbour weighted by contact) tilts adoption
  const confMul = (pOwn, pOther, w, up, k = 0.8) => { const pm = (pOwn + w * pOther) / (1 + w); return clamp(1 + k * (2 * pm - 1) * (up ? 1 : -1), 1 - k, 1 + k); };
  /* prestige: peoples copy the successful, judged by what they know, own and trade (Henrich & Gil-White 2001), not by armies */
  function prestige(d) {
    const L = k => d.techs.level(k);
    const skills = Math.min(1, (d.techs.size || 0) / 35);
    const wealth = (L('storage') + L('agriculture') + L('metallurgy') + L('protocities') + L('states') + L('writing')) / 6;
    const trade = Math.min(1, ((d.trade && d.trade.length) || 0) / 3);
    return 0.15 + 0.4 * skills + 0.3 * wealth + 0.15 * trade;
  }

  // ---------------- per-taboo effect tables (shared by the hooks and the tooltips) ----------------
  const FISH = [1, 0.97, 0.6, 0.25, 0.05];
  const PIG = [1, 0.8, 0.5, 0.15, 0], CATTLE = [1, 0.92, 0.8, 0.65, 0.55], HORSE = [1, 0.9, 0.7, 0.5, 0.4];
  const WAR_P = [1, 0.8, 0.45, 0.12, 0.02], WAR_S = [1, 0.92, 0.7, 0.4, 0.15];
  const PP_R = [1, 0.985, 0.96, 0.93, 0.9], PP_INF = [0, 0.01, 0.025, 0.04, 0.05], PP_IBI = [0, 0.3, 0.8, 1.3, 1.8];
  const GROVE = [1, 0.9, 0.7, 0.45, 0.3];
  const COH = [0, 0.005, 0.02, 0.04, 0.06];

  const reefTox = d => clamp((d.env.coast || 0) * 2, 0, 1) * clamp((d.env.meanT - 22) / 4, 0, 1);
  /* sons valued over daughters: patrilocal residence (wives marry in, sons stay and inherit) and constant war, which makes
     warriors the people's defence (Divale & Harris 1976) */
  function sonPref(d) {
    const fb = typeof Sim !== 'undefined' && Sim.femBias ? Sim.femBias(d) : 0.65;
    const war = Math.max(d._tbNbAgg || 0, d._tbWarT !== undefined && d._tbWarT - Sim.t < 1500 ? 0.8 : 0);
    return clamp(0.6 * clamp((fb - 0.6) * 3, 0, 1) + 0.4 * clamp(war, 0, 1), 0, 1);
  }
  // how far infanticide falls on daughters: how much infanticide there is × son preference
  const skewAt = (d, v) => (1 - clamp(v, 0, 4) / 4) * 0.6 * sonPref(d);
  const skew = d => skewAt(d, val(d, 'infant'));
  /* a church that claims authority over marriage (the Western Church's ban on cousin marriage, Goody 1983; Henrich 2020):
     a rare institution, not a property of every salvation religion */
  const church = d => d.church !== undefined;
  // eating enemies and other hominins: allowed by a weak taboo, wanted by meat hunger and enmity
  const cannibalMotive = d => clamp((d.traits.carnivory - 0.3) * 1.2 + (d.traits.aggression - 0.45) * 1.2 + (d.arche && d.arche.has('cannibals') ? 0.5 : 0), 0, 1);
  const pOut = d => (1 - sv(d, 'canOut')) * cannibalMotive(d);
  // eating one's own dead (mortuary or famine cannibalism) spreads prions: kuru among the Fore
  // prions pass only where the dead are handled and eaten as custom (mortuary feasts): burial rites, or the language to carry such a rite
  const mortuary = d => lv(d, 'burial') >= 0.3 || d.traits.language >= 0.3;
  function kuruExposure(d) {
    if (!mortuary(d)) return 0;
    const p = 1 - sv(d, 'canIn');
    return clamp(p * p * (0.15 + 0.85 * lv(d, 'burial')) * (d.belief === 'ancestors' ? 1.25 : 1) + (d.arche && d.arche.has('cannibals') ? 0.3 * p : 0), 0, 1);
  }
  const prnpHet = d => { const p = (d.alleles && d.alleles.prnp) || 0; return 2 * p * (1 - p); };

  // ---------------- the taboos ----------------
  // parts(d, x): conditions pulling the taboo up (+) or down (−); target tier = 4 × clamp(sum, 0, 1).
  // fx(d, v): what the taboo does at strength v. rel(d, x): whether it matters to this people now.
  const pct = v => Math.round(v * 100);
  const sgn = v => (v >= 0 ? '+' : '−') + Math.abs(Math.round(v * 100));
  const sgn1 = v => (v >= 0 ? '+' : '−') + Math.abs(v * 100).toFixed(1); // genetic load, in tenths of a point
  const DEFS = {
    incest: { ic: '🚫', n: T('Close-kin incest'),
      d: T('Sex and marriage between parents, children and siblings. Near-universal: children raised together grow averse to each other (the Westermarck effect), and the offspring of close kin suffer inbreeding depression. Some divine kings married their sisters to keep the royal blood apart (Egypt, the Inca, Hawaiʻi).'),
      rel: () => true,
      parts: d => ({ base: 1 }),
      fx: (d, v) => [T('genetic load {n} points', { n: sgn1(0.12 * Math.pow(1 - v / 4, 1.5)) })] },
    cousin: { ic: '💍', n: T('Cousin marriage'),
      d: T('Banning marriage between cousins breaks up intensive kinship. In Henrich\'s account (The WEIRDest People in the World), the medieval Church\'s marriage rules dissolved Europe\'s clans: people grew more open, trusting of strangers and individualistic, impersonal markets and institutions grew, and clans lost their grip on rulers. A strong ban needs such a church; salvation religions alone rarely enforce one (Islam permits cousin marriage).'),
      rel: d => d.traits.language >= 0.3,
      parts: (d, x) => ({ base: 0.05, church: church(d) ? 0.75 : 0, salvation: 0.08 * lv(d, 'salvation'), religion: 0.04 * lv(d, 'religion'),
        smallgroups: 0.2 * clamp((3.5 - x.lnNe) / 1.3, 0, 1), herds: -0.25 * lv(d, 'pastoralism'), clanland: -0.15 * lv(d, 'agriculture') * (church(d) ? 0.2 : 1),
        prescribed: -0.35 * sv(d, 'xcousin'), warrior: d.belief === 'warrior' ? -0.1 : 0 }),
      fx: (d, v) => { const s = v / 4; return [T('openness to outsiders {n}%', { n: sgn(0.25 * s) }), T('tradition points {n}%', { n: sgn(0.08 * s) }), T('trade {n}', { n: sgn(0.1 * s) }), T('clan feuds {n}', { n: sgn(-0.08 * s) }), T('clan war bands weaker'), T('in states: legitimacy {a}, elite factions {b}%', { a: sgn(0.06 * s), b: sgn(-0.3 * s) }), T('genetic load {n} points', { n: sgn1(-0.01 * s) })].slice(0, s > 0.05 ? 7 : 0); } },
    canIn: { ic: '🦴', n: T('In-group cannibalism'),
      d: T('Eating one\'s own dead, as funeral rite or in famine. Common in the deep past (Gran Dolina, Moula-Guercy, Gough\'s Cave) and among the Fore and the Wari\'. It buffers famine, but brains carry prions: kuru killed up to a tenth of Fore women a year, and selected for the protective PRNP 129 heterozygote (Mead et al. 2003).'),
      rel: () => true,
      parts: (d, x) => ({ base: 0.5, kuru: 0.5 * x.kuru, pollution: 0.3 * sv(d, 'pollution'), religion: 0.3 * lv(d, 'religion') + 0.2 * lv(d, 'salvation'),
        famine: -0.5 * x.famine, mortuary: d.belief === 'ancestors' && !has(d, 'religion') ? -0.2 * lv(d, 'burial') : 0, meat: -0.6 * Math.max(0, d.traits.carnivory - 0.5) }),
      fx: (d, v) => { const p = 1 - v / 4, ex = p * p * (0.15 + 0.85 * lv(d, 'burial')); return [T('famine deaths {n}%', { n: sgn(0.35 * v / 4) }), T('kuru exposure {n}%', { n: pct(ex) })]; } },
    canOut: { ic: '💀', n: T('Eating enemies & other hominins'),
      d: T('Distinct from eating one\'s own: the bodies of enemies, strangers and other kinds of human as meat or trophies. Feeds raiders and terrifies neighbours, who answer with revenge and shun trade.'),
      rel: (d, x) => d.traits.language >= 0.3 || cannibalMotive(d) > 0.2,
      parts: d => ({ base: 0.45, humanity: 0.25 * lv(d, 'religion') + 0.2 * lv(d, 'salvation'), trade: d.trade && d.trade.length ? 0.15 : 0, tame: 0.3 * d.traits.tame,
        raids: -0.6 * Math.max(0, d.traits.aggression - 0.4), warrior: d.belief === 'warrior' ? -0.25 : 0, meat: -0.4 * Math.max(0, d.traits.carnivory - 0.4), strangers: -0.15 * Math.min(1, d.contacts || 0) }),
      fx: (d, v) => { const p = (1 - v / 4) * cannibalMotive(d); return [T('capacity where land is shared {n}%', { n: sgn(0.2 * p) }), T('neighbours\' war risk {n}', { n: sgn(0.08 * p) }), T('trade {n}', { n: sgn(-0.12 * p) })]; } },
    infant: { ic: '👶', n: T('Infanticide'),
      d: T('Foragers who must carry every child, and peoples in hard seasons, have often let newborns die. A taboo lets the people grow but removes a famine buffer. Where sons are valued, the infants left to die are mostly girls, and men short of wives raid for women (Divale & Harris 1976).'),
      rel: d => d.traits.language >= 0.25,
      parts: (d, x) => ({ base: 0.25, religion: 0.35 * lv(d, 'religion') + 0.3 * lv(d, 'salvation'), plenty: 0.2 * lv(d, 'storage') * (1 - x.famine),
        harsh: -0.4 * x.famine - 0.2 * clamp((5 - d.env.meanT) / 15, 0, 1), mobility: -0.15 * (1 - lv(d, 'storage')), sons: -0.12 * sonPref(d) }),
      fx: (d, v) => { const s = v / 4, k = skewAt(d, v); return [T('growth {n}%', { n: sgn(0.06 * s) }), T('child deaths {n} points', { n: sgn(-0.06 * s) }), T('famine deaths {n}%', { n: sgn(0.4 * s) })].concat(k > 0.02 ? [T('daughters killed: wife raids and feuds {n}', { n: sgn(0.15 * k) })] : []); } },
    fish: { ic: '🐟', n: T('Fish'),
      d: T('Some peoples shun fish: the Tasmanians gave up scale fish ~3,500 years ago. The "selective" tier is like Fiji, where pregnant and nursing women avoid reef fish carrying ciguatera toxin (Henrich & Henrich 2010).'),
      rel: (d, x) => (d.env.coast || 0) > 0.05 || x.fish > 0.02,
      parts: (d, x) => ({ reef: 0.3 * x.reef, totem: d.belief === 'animism' ? 0.1 : 0, herders: 0.35 * lv(d, 'pastoralism') * (1 - clamp((d.env.coast || 0) * 2, 0, 1)),
        nofish: d.techT && d.techT.fishing !== undefined && lv(d, 'fishing') < 0.5 ? 0.3 * clamp((d.env.coast || 0) * 3, 0, 1) : 0, fishfood: -1.2 * x.fish }),
      fx: (d, v) => [T('fish & shellfish eaten {n}%', { n: pct(lerp(FISH, v)) })].concat(v >= 0.5 && reefTox(d) > 0.05 ? [T('pregnant women spared reef toxins: child deaths {n} points', { n: sgn(-0.04 * reefTox(d) * Math.min(1, v)) })] : []) },
    pork: { ic: '🐖', n: T('Pork'),
      d: T('In arid lands pigs compete with people for water, shade and grain and cannot be herded, so keeping them is a poor bargain (Harris 1974). The ban became a marker of identity in Israelite and Islamic law.'),
      rel: (d, x) => domHas(d, 'a:pig') || (has(d, 'pastoralism') && (d.env.desert || 0) > 0.2),
      parts: d => ({ base: -0.05, arid: 0.6 * clamp((d.env.desert || 0) * 1.5 + (d.env.meanT > 22 ? 0.2 * (d.env.open || 0) : 0), 0, 1), herders: 0.25 * lv(d, 'pastoralism') * (1 - (d.env.forest || 0)),
        religion: 0.1 * lv(d, 'religion'), pigs: domHas(d, 'a:pig') ? -0.5 * clamp((d.env.forest || 0) * 2, 0, 1) : 0 }),
      fx: (d, v) => [T('pigs kept {n}%', { n: pct(lerp(PIG, v)) }), T('infections {n}%', { n: sgn(-0.03 * v / 4) })] },
    beef: { ic: '🐄', n: T('Beef'),
      d: T('Where plough oxen and milk cows are worth more alive than eaten, as in monsoon India, cattle become sacred (Harris 1966): herds survive droughts and farms keep their draught teams, but herders lose their meat.'),
      rel: d => domHas(d, 'a:cattle'),
      parts: d => ({ base: -0.05, oxen: has(d, 'agriculture') ? 0.55 * clamp((d.env.farmDens || 0) / 0.4, 0, 1) * clamp((d.env.meanT - 18) / 6, 0, 1) : 0,
        religion: 0.15 * lv(d, 'religion'), beefherd: -0.5 * lv(d, 'pastoralism') * (1 - lv(d, 'agriculture')) }),
      fx: (d, v) => { const s = v / 4; return [T('cattle herding value {n}%', { n: pct(lerp(CATTLE, v)) }), T('farming with oxen {n}%', { n: sgn(0.08 * s) }), T('famine deaths {n}%', { n: sgn(-0.12 * s) })]; } },
    horse: { ic: '🐎', n: T('Horse meat'),
      d: T('Settled horsemen who keep horses as war mounts and status animals stop eating them (the Church banned it in 732); steppe herders live on horse meat and mare\'s milk.'),
      rel: d => domHas(d, 'a:horse'),
      parts: d => ({ mounts: 0.35 * lv(d, 'horses') * lv(d, 'agriculture') * (1 - (d.env.open || 0)), salvation: 0.3 * lv(d, 'salvation'),
        steppe: -0.6 * lv(d, 'pastoralism') * (d.env.open || 0) * (1 - 0.5 * lv(d, 'agriculture')) }),
      fx: (d, v) => [T('horse herding value {n}%', { n: pct(lerp(HORSE, v)) }), T('cavalry strength {n}%', { n: sgn(0.06 * v / 4 * lv(d, 'horses')) })] },
    war: { ic: '🕊', n: T('Killing & war'),
      d: T('A ban on killing people. The Moriori of the Chatham Islands, isolated for centuries, lived by Nunuku\'s law and settled quarrels by ritual duels that stopped at first blood. When armed Māori landed in 1835 they would not fight, and were killed or enslaved. Strong where no one can reach you; ruinous next to warlike neighbours, and slow to unlearn.'),
      rel: d => d.traits.language >= 0.3,
      parts: (d, x) => ({ base: -0.05, isolated: x.isolated ? 0.45 * (d.env.island ? 1 : 0.4) : 0, island: d.env.island ? 0.15 : 0, tame: 0.35 * d.traits.tame,
        warlike: -0.8 * x.nbAgg, attacked: x.warRecent ? -0.6 : 0, warrior: d.belief === 'warrior' ? -0.4 : 0, temper: -0.4 * Math.max(0, d.traits.aggression - 0.3), states: -0.4 * lv(d, 'states') }),
      fx: (d, v) => { const s = v / 4; return [T('war risk ×{n}', { n: lerp(WAR_P, v).toFixed(2) }), T('military strength ×{n}', { n: lerp(WAR_S, v).toFixed(2) }), T('internal strife {n}', { n: sgn(-0.15 * s) }), T('trade {n}', { n: sgn(0.1 * s) })]; } },
    postpartum: { ic: '🤱', n: T('Postpartum sex'),
      d: T('Abstinence while a mother nurses, for months or years, often alongside polygyny. Commonest in the tropics, where weaning on protein-poor staples brings kwashiorkor (Whiting 1964): fewer children die, but the people grow more slowly.'),
      rel: d => d.traits.language >= 0.3,
      parts: (d, x) => ({ base: 0.1, protein: 0.6 * clamp((0.75 - (d.env.q || 0.7)) / 0.25, 0, 1) * clamp((d.env.meanT - 18) / 6, 0, 1), polygyny: d.social === 'harem' || d.social === 'mixed' ? 0.2 : 0,
        empty: -0.25 * clamp((0.8 - x.crowd) / 0.5, 0, 1), farming: -0.1 * lv(d, 'agriculture') }),
      fx: (d, v) => [T('growth ×{n}', { n: lerp(PP_R, v).toFixed(3) }), T('child deaths {n} points', { n: sgn(-lerp(PP_INF, v)) }), T('birth interval +{n} yrs', { n: lerp(PP_IBI, v).toFixed(1) })] },
    exogamy: { ic: '🔀', n: T('Marrying within the clan'),
      d: T('Clan or moiety exogamy: you must marry out. Wives and husbands move between bands, binding them as allies and keeping small groups from inbreeding.'),
      rel: d => d.traits.language >= 0.3,
      parts: (d, x) => ({ base: 0.05, smallgroups: 0.45 * clamp((3.8 - x.lnNe) / 1.3, 0, 1), alliance: 0.2 * lv(d, 'exchange') + 0.1 * lv(d, 'symbolism'),
        closed: -0.25 * Math.max(0, 1 - d.policy.openness) }),
      fx: (d, v) => { const s = v / 4; return [T('gene flow with outsiders {n}%', { n: sgn(0.3 * s) }), T('genetic load {n} points', { n: sgn1(-0.012 * s) }), T('trade {n}', { n: sgn(0.05 * s) }), T('internal strife {n}', { n: sgn(-0.04 * s) })]; } },
    xcousin: { ic: '🔁', n: T('Parallel-cousin marriage'),
      d: T('Parallel cousins (children of your father\'s brother or your mother\'s sister) count as brothers and sisters, so marrying them is incest; spouses come instead from cross-cousins, the children of your mother\'s brother or your father\'s sister. Lévi-Strauss saw this as the exchange of spouses between lineages, renewed each generation; it binds clans and bands into lasting alliances, and is common among Dravidian, Aboriginal Australian and Amazonian peoples. A church ban on all cousin marriage ends it.'),
      rel: d => d.traits.language >= 0.3,
      parts: (d, x) => ({ base: 0.05, alliance: 0.2 * lv(d, 'exchange') + 0.08 * lv(d, 'symbolism'), lineages: 0.2 * Math.max(lv(d, 'agriculture'), lv(d, 'pastoralism'), lv(d, 'storage')),
        moieties: 0.15 * sv(d, 'exogamy'), church: church(d) ? -0.8 : 0, cousinban: -0.5 * sv(d, 'cousin'), states: -0.1 * lv(d, 'states') }),
      fx: (d, v) => { const s = v / 4; return [T('trade {n}', { n: sgn(0.06 * s) }), T('war risk with neighbours {n}', { n: sgn(-0.04 * s) }), T('internal strife {n}', { n: sgn(-0.04 * s) }), T('genetic load {n} points', { n: sgn1(0.006 * s) })].slice(0, s > 0.05 ? 4 : 0); } },
    grove: { ic: '🌳', n: T('Sacred groves'),
      d: T('Woods and springs where no tree may be felled and no fire set: the sacred groves of West Africa, India and pagan Europe. They keep refuges of game, fruit and water amid the fields, at the price of farmland.'),
      rel: d => has(d, 'agriculture') || has(d, 'firestick'),
      parts: (d, x) => ({ forestfarm: 0.6 * lv(d, 'agriculture') * clamp((d.env.forest || 0) * 1.5, 0, 1), spirits: d.belief === 'animism' || d.belief === 'earthmother' ? 0.2 : 0,
        landhunger: -clamp((x.crowd - 0.7) * 1.5, 0, 0.5), towns: -0.2 * lv(d, 'protocities') }),
      fx: (d, v) => { const s = v / 4; return [T('forest clearance & burning ×{n}', { n: lerp(GROVE, v).toFixed(2) }), T('forest capacity {n}%', { n: sgn(0.06 * s) }), T('hunting pressure {n}%', { n: sgn(-0.15 * s) })]; } },
    pollution: { ic: '⚱', n: T('Handling corpses'),
      d: T('Corpses defile: the dead are handled only by specialists, washed, buried or burned, and mourners purify themselves. Less infection and a weightier funeral rite; it also turns people against eating their dead.'),
      rel: (d, x) => has(d, 'burial') || x.infect > 0.15,
      parts: (d, x) => ({ disease: 0.6 * clamp((x.infect - 0.15) * 3, 0, 1), burial: 0.2 * lv(d, 'burial'), settled: 0.15 * lv(d, 'storage'),
        mortuary: -0.25 * (1 - sv(d, 'canIn')) * lv(d, 'burial') }),
      fx: (d, v) => { const s = v / 4; return [T('infections {n}%', { n: sgn(-0.12 * s) }), T('epidemics {n}%', { n: sgn(-0.12 * s) }), T('tradition points {n}%', { n: sgn(0.04 * s * lv(d, 'burial')) })]; } },
    alcohol: { ic: '🍺', n: T('Alcohol'),
      d: T('Where cereals are brewed, drink fuels brawls and feuds. A ban calms quarrels but costs the calories of beer and feasting, and makes the alcohol-flushing genes (ALDH2*2, ADH1B*2) less useful.'),
      rel: d => brew(d),
      parts: d => ({ base: -0.15, brawls: 0.6 * Math.max(0, (d.strife || 0) - 0.15), salvation: 0.35 * lv(d, 'salvation'), desertfaith: 0.25 * (d.env.desert || 0) * lv(d, 'religion') }),
      fx: (d, v) => { const s = v / 4; return [T('violence within the group {n}%', { n: sgn(-0.12 * s) }), T('selection for alcohol genes ×{n}', { n: (1 - 0.8 * s).toFixed(2) }), T('farming {n}%', { n: sgn(-0.03 * s) })]; } },
  };
  const KEYS = Object.keys(DEFS);
  const PART_N = {
    custom: T('custom & identity'), church: T('a church that rules on marriage'), prescribed: T('cousins prescribed as spouses'), lineages: T('lineages that hold land, herds or stores'),
    moieties: T('marrying out of the clan'), cousinban: T('ban on cousin marriage'), salvation: T('salvation religion'), religion: T('organised religion'), states: T('states & rulers'),
    smallgroups: T('small, inbred groups'), herds: T('herds kept in the lineage'), clanland: T('clan land & inheritance'), warrior: T('warrior creed'), kuru: T('memory of kuru'),
    pollution: T('fear of corpse pollution'), famine: T('hunger'), mortuary: T('feasting on the dead'), meat: T('meat hunger'), humanity: T('shared humanity'), trade: T('trade partners'),
    tame: T('gentleness'), raids: T('raiding & revenge'), strangers: T('strangers seen as prey'), plenty: T('stored surplus'), mobility: T('mobile camps'), harsh: T('harsh seasons'),
    sons: T('sons valued over daughters'), reef: T('toxic reef fish'), totem: T('sacred animals & waters'), herders: T('herders\' pride'), nofish: T('fishing skills lost'),
    fishfood: T('fish feed us'), arid: T('arid land (pigs compete for water)'), pigs: T('pigs thrive here'), oxen: T('plough oxen worth more alive'), beefherd: T('herders eat their cattle'),
    mounts: T('horses kept as war mounts'), steppe: T('steppe herders eat horses'), isolated: T('no rivals within reach'), island: T('small island'), warlike: T('warlike neighbours'),
    attacked: T('recent wars'), temper: T('quick tempers'), protein: T('protein-poor diet'), polygyny: T('polygyny'), empty: T('empty land to fill'), farming: T('farming'),
    alliance: T('marriage alliances'), closed: T('closed borders'), forestfarm: T('farmers in the forest'), spirits: T('spirits of place'), landhunger: T('land hunger'),
    towns: T('towns & cities'), disease: T('infectious disease'), burial: T('burial rites'), settled: T('settled villages'), brawls: T('drunken brawls'), desertfaith: T('desert faith'),
  };

  // before language there is no rule to teach: the same row is inbreeding avoidance (Westermarck effect, natal dispersal)
  const preLang = (d, k) => k === 'incest' && d.traits.language < 0.3;
  const nameOf = (d, k) => preLang(d, k) ? T('Inbreeding avoidance') : DEFS[k].n;
  const descOf = (d, k) => preLang(d, k) ? T('Before language there are no rules to teach. Like other apes, these hominins avoid close kin because children raised together grow averse (the Westermarck effect) and one sex leaves the group. The tiers measure how consistently kin are avoided.') : DEFS[k].d;
  // ---------------- conditions ----------------
  function ctx(d) {
    const t = Sim.t;
    let starve = 0, infect = 0;
    try { const mo = Sim.mortality(d); starve = mo.causes[Bio.DEATHS.findIndex(D => D.id === 'starve')] || 0; infect = mo.causes[Bio.DEATHS.findIndex(D => D.id === 'infect')] || 0; } catch (e) {}
    const atWarNow = (d.wars || []).some(w => w.until < t) || Sim.alive().some(x => x.wars && x.wars.some(w => w.target === d.id && w.until < t));
    if (atWarNow) d._tbWarT = t;
    return {
      starve, infect, famine: clamp((starve - 0.015) * 10, 0, 1), crowd: clamp((d.total || 0) / Math.max(1, d.Ksum || d.total || 1), 0, 1.5),
      isolated: (d._tbContactT === undefined || d._tbContactT - t > 3000) && !atWarNow,
      warRecent: d._tbWarT !== undefined && d._tbWarT - t < 1500, nbAgg: d._tbNbAgg || 0,
      fish: d.diet ? d.diet[2] || 0 : 0, reef: reefTox(d), kuru: d.kuruT !== undefined && d.kuruT - t < 6000 ? 1 : 0, lnNe: Math.log10((Sim.neInst ? Sim.neInst(d) : Sim.Ne(d)) + 1), /* breeding numbers (the old Ne scale), not the long-term genetic Ne */
    };
  }
  function partsOf(d, k, x) {
    const D = DEFS[k], P = D.parts(d, x), v = val(d, k);
    if (k !== 'incest' && v >= 2) P.custom = 0.08 + 0.06 * (v - 2); // held long and strongly, a taboo becomes who we are
    return P;
  }
  function targetOf(d, k, x) { const P = partsOf(d, k, x); let f = 0; for (const p in P) f += P[p]; return { tg: 4 * clamp(f, 0, 1), parts: P }; }

  // ---------------- dynamics ----------------
  function onChange(d, k, oldTier, why) {
    const nt = tierOf(val(d, k));
    if (nt === oldTier) return;
    d.domVer = (d.domVer || 0) + 1; d.kDirty = true; d.m = Bio.mods(d);
    if (why === 'player' || d.id !== Sim.trackedId) {
      if (k === 'war' && nt === 4 && why !== 'player' && rnd() < 0.3) Sim.log('culture', T('{name} renounce killing: a cemented taboo on war, like the Moriori\'s law of Nunuku.', { name: d.name }), d.lat, d.lon, false, '🕊');
      return;
    }
  }
  // The chronicle of your own people reports a change of tier only once the strength is clearly inside the new tier (SETTLE
  // past the boundary). A taboo that hovers at a boundary used to be reported growing and weakening every couple of thousand years.
  const SETTLE = 0.2;
  function noteTier(d, k) {
    if (d.id !== Sim.trackedId) return;
    const v = val(d, k), lg = d._tbLog = d._tbLog || {}, prev = lg[k];
    if (!prev) { lg[k] = [tierOf(v), Sim.t]; return; }
    const was = prev[0], nt = v > was + 0.5 + SETTLE ? tierOf(v - SETTLE) : v < was - 0.5 - SETTLE ? tierOf(v + SETTLE) : was;
    if (nt === was) return;
    lg[k] = [nt, Sim.t];
    Sim.log('culture', nt > was ? T('{name}: the taboo on {taboo} grows {tier}.', { name: d.name, taboo: nameOf(d, k).toLowerCase(), tier: TIER_N[nt] }) : T('{name}: the taboo on {taboo} weakens to {tier}.', { name: d.name, taboo: nameOf(d, k).toLowerCase(), tier: TIER_N[nt] }), d.lat, d.lon, false, DEFS[k].ic);
  }
  function setVal(d, k, nv, why) {
    const t = ensure(d), old = tierOf(val(d, k));
    t[k] = clamp(nv, 0, 4);
    if (tierOf(t[k]) !== old) onChange(d, k, old, why);
  }
  /* local know-how is kept per region × biome (key = region·16 + biome): the plants, game and water of one forest are not
     those of another. Knowing a biome elsewhere carries half over (FAM_CARRY). Learning takes a few generations (e-fold
     ~150–300 years, faster with language), and lore of lands left behind fades within a few thousand years */
  const FAM_CARRY = 0.5, FAM_LEARN = 1 / 200, FAM_FORGET = 1 / 2000;
  const NREG = () => (World.REGIONS && World.REGIONS.length) || 32;
  // old saves: one familiarity per biome (d.biomeFam) → per region × biome, for the regions the people now live in
  function famInit(d, sh) {
    const f = {}, old = d.biomeFam;
    for (const key in sh) f[key] = old ? old[key % 16] || 0 : 1; // founding peoples know the land they live on
    d.fam = f; delete d.biomeFam;
  }
  function famShares(d) {
    const acc = {}; let tot = 0;
    const RS = World.rowStart, LI = World.landIdx, BI = World.biome, RG = World.region;
    for (let q = RS[d.r0]; q < RS[d.r1 + 1]; q++) { const c = LI[q], v = d.dens[c]; if (v > 0) { const key = RG[c] * 16 + BI[c]; acc[key] = (acc[key] || 0) + v; tot += v; } }
    if (!tot) return null;
    for (const key in acc) acc[key] /= tot;
    return acc;
  }
  function famTick(d, gap) {
    const sh = famShares(d); if (!sh) return;
    d._bshare = sh;
    if (!d.fam) { famInit(d, sh); return; }
    const f = d.fam, lang = d.traits.language;
    for (const key in sh) if (sh[key] > 0.002) {
      const rate = FAM_LEARN * clamp(0.25 + 6 * sh[key], 0, 1) * (0.6 + 0.8 * lang), v = f[key] || 0;
      f[key] = v + (1 - v) * (1 - Math.exp(-rate * gap));
    }
    for (const key in f) if (!(sh[key] > 0.002)) { f[key] -= f[key] * (1 - Math.exp(-gap * FAM_FORGET)); if (f[key] < 0.01) delete f[key]; }
  }
  // what a people knows of biome b in region r: its own lore there, or half of what it knows of that biome elsewhere
  function famOf(d, r, b) {
    const f = d.fam; if (!f) return 1;
    let best = 0; for (const key in f) if (key % 16 === b && f[key] > best) best = f[key];
    return Math.max(f[r * 16 + b] || 0, FAM_CARRY * best);
  }
  function kuruTick(d, gap) {
    const ex = kuruExposure(d);
    if (ex < 0.01) return;
    if (rnd() >= 1 - Math.exp(-gap * ex / 7000)) return;
    const het = prnpHet(d), sev = (0.02 + 0.06 * ex) * (1 - 0.85 * het);
    for (let q = World.rowStart[d.r0]; q < World.rowStart[d.r1 + 1]; q++) { const c = World.landIdx[q]; if (d.dens[c] > 0) d.dens[c] *= 1 - sev; }
    d.kuruT = Sim.t;
    if (d.id === Sim.trackedId || sev >= 0.05 && rnd() < 0.25) Sim.log('disaster', het > 0.3 ? T('Kuru: a prion disease spread by eating the dead kills ~{pct}% of {name}; many carry the protective PRNP 129 variant.', { pct: Math.max(1, Math.round(sev * 100)), name: d.name }) : T('Kuru: a prion disease spread by eating the dead kills ~{pct}% of {name}.', { pct: Math.max(1, Math.round(sev * 100)), name: d.name }), d.lat, d.lon, d.id === Sim.trackedId, '☠');
  }
  // every people, yours included, once per AI step: conditions pull each taboo; know-how of the land grows
  function tick(d, gap) {
    if (!d.alive) return;
    ensure(d);
    famTick(d, gap);
    if (d._tbNbAgg) d._tbNbAgg *= Math.exp(-gap / 3000);
    const x = ctx(d), gate = gateOf(d), tg = d._tbTg = {};
    for (const k of KEYS) {
      const v = val(d, k), D = DEFS[k];
      const { tg: target } = targetOf(d, k, x); tg[k] = Math.round(target * 100) / 100;
      const rel = D.rel(d, x);
      if (!rel && v < 0.05) continue; // not a question for this people (yet)
      const t = tierOf(v), up = target > v;
      const rate = DRIFT * (up ? UP[t] * (k === 'incest' ? 1 : gate) : DOWN[t]);
      let nv = v + (target - v) * (1 - Math.exp(-rate * gap));
      if (rel && k !== 'incest') nv += 4 * CONF * gate * confTerm(v / 4) * gap; // conformist: the commoner practice wins converts
      if (rel && k !== 'incest') nv += gauss() * 0.03 * Math.sqrt(gap / 1000) * gate * (t >= 4 ? 0.1 : 1);
      const hd = holdOf(d, k);
      if (hd && (nv - v) * hd.dir < 0) nv = v + (nv - v) * (1 - hd.r); // a paid push resists conditions for a while
      if (Math.abs(nv - v) > 1e-5) setVal(d, k, nv, 'drift');
    }
    if (d.id === Sim.trackedId) for (const k of KEYS) noteTier(d, k);
    hierTick(d, gap, x);
    belTick(d, gap, x);
    churchTick(d, gap);
    kuruTick(d, gap);
    // AI peoples sometimes invest tradition points in customs that suit them (players decide for their own people)
    if (d.id !== Sim.trackedId && d.CP > 25 && rnd() < 0.03 * gap / 1000) {
      let best = null, bg = 1.5;
      for (const k of KEYS) { const g = Math.abs(tg[k] - val(d, k)); if (g > bg && DEFS[k].rel(d, x)) { bg = g; best = k; } }
      if (best) { const dir = tg[best] > val(d, best) ? 1 : -1, c = shiftCost(d, best, dir); if (!c.reason && c.cost <= d.CP * 0.3) shift(d, best, dir, true); }
    }
    // ...in levelling customs where quarrels between rich and poor run high
    if (d.id !== Sim.trackedId && d.CP > 25 && hier(d) > 0.3 && rnd() < 0.02 * gap / 1000 && typeof Sim.internalPressure === 'function' && Sim.internalPressure(d).p > 0.4) {
      const c = hierCost(d, -1); if (!c.reason && c.cost <= d.CP * 0.3) hierPush(d, -1, true);
    }
    // ...and in the faith that suits their conditions best, if it lags behind them
    if (d.id !== Sim.trackedId && d.bel && d.CP > 20 && rnd() < 0.03 * gap / 1000) {
      const bt = d._belTg || {}; let best = null, bg = 0.15;
      for (const k in bt) { const g = bt[k] - (d.bel[k] || 0); if (g > bg) { bg = g; best = k; } }
      if (best) { const c = belCost(d, best); if (!c.reason && c.cost <= d.CP * 0.3) belPush(d, best, 'ai'); }
    }
  }

  // ---------------- hierarchy: egalitarian bands to ranked chiefdoms and stratified states ----------------
  /* Delayed-return economies (stores, boats, weirs, herds, fields: Woodburn 1982) give people something to guard, owe and
     inherit; heritable wealth (herds, land) entrenches rank (Borgerhoff Mulder et al. 2009); rich, defensible patches
     (salmon rivers, shellfish beds) let families claim them. Small mobile bands of immediate-return foragers level would-be
     big men by ridicule, desertion and, at last, execution (Boehm's "reverse dominance hierarchy", 1999). */
  function hierParts(d, x) {
    const L = k => lv(d, k);
    const mobile = (1 - L('storage')) * (1 - L('agriculture')) * (1 - L('pastoralism'));
    const small = clamp((4.5 - Math.log10((d.total || 0) + 1)) / 1.5, 0, 1);
    return {
      base: 0.08, stores: 0.22 * L('storage'), patches: 0.15 * clamp((d.env.coast || 0) * 2, 0, 1) * L('fishing') * (0.4 + 0.6 * L('nets')),
      herds: 0.2 * L('pastoralism'), land: 0.15 * L('agriculture'), metal: 0.08 * L('metallurgy'), towns: 0.1 * L('protocities'), states: 0.2 * L('states'),
      levelling: -0.2 * mobile * (0.5 + 0.5 * small) * gateOf(d), mobility: -0.08 * mobile,
      customs: d.hierC || 0, // customs of rank (+) or of levelling (−) the people have invested in: see hierPush
    };
  }
  function hierTarget(d, x) { const P = hierParts(d, x); let f = 0; for (const p in P) f += P[p]; return { tg: clamp(f, 0, 1), parts: P }; }
  const hier = d => d.hier !== undefined ? d.hier : hierTarget(d, null).tg;
  function hierTick(d, gap, x) {
    if (d.hierC) { d.hierC *= Math.exp(-gap / HC_FADE); if (Math.abs(d.hierC) < 0.005) delete d.hierC; } // customs wear off unless renewed
    const tg = hierTarget(d, x).tg, v = hier(d);
    // rank is quick to claim where there is wealth to claim, and slow to give up: elites defend it
    d.hier = v + (tg - v) * (1 - Math.exp(-gap / (tg > v ? 1500 : 4000)));
    noteHier(d);
  }
  const HIER_NAMES = [T('egalitarian'), T('big men & ranked lineages'), T('chiefs & commoners'), T('stratified'), T('nobles, commoners & the unfree')];
  const hierStage = v => v < 0.2 ? 0 : v < 0.4 ? 1 : v < 0.6 ? 2 : v < 0.8 ? 3 : 4;
  const HIER_N = v => HIER_NAMES[hierStage(v)];
  // what rank does elsewhere, read by sim.js (internal strife, monuments, state formation) and shown in the panel
  const HIER_FX = { strife: 0.3, works: 0.1, stateBase: 0.5 };
  // the chronicle of your own people notes a change of stage once it is clearly past the threshold (as noteTier does for taboos)
  function noteHier(d) {
    if (d.id !== Sim.trackedId) return;
    const v = hier(d), was = d._hierLog;
    if (was === undefined) { d._hierLog = hierStage(v); return; }
    const up = hierStage(v - 0.03), dn = hierStage(v + 0.03), st = up > was ? up : dn < was ? dn : was;
    if (st === was) return;
    d._hierLog = st;
    Sim.log('culture', st > was ? T('{name}: rank hardens ({stage}).', { name: d.name, stage: HIER_NAMES[st] }) : T('{name}: rank loosens ({stage}).', { name: d.name, stage: HIER_NAMES[st] }), d.lat, d.lon, false, '⚖');
  }
  /* Customs of rank and of levelling. Tradition points can strengthen the customs that keep would-be bosses down (sharing,
     mockery, desertion: Boehm) or those that entrench rank (inherited titles, bride-wealth, sumptuary rules). Either is a
     standing pull on hierarchy, one more condition among the others (hierParts.customs), that wears off over HC_FADE years
     unless renewed. Pushing against the conditions costs more, as for taboos; nothing sets the level directly. */
  const HC_STEP = 0.1, HC_MAX = 0.2, HC_FADE = 6000;
  function hierCost(d, dir) {
    const c = d.hierC || 0, base = hierTarget(d, null).tg - c; // base: where the conditions alone would put it
    let reason = null;
    if (dir > 0 ? c > HC_MAX - 0.05 : c < -HC_MAX + 0.05) reason = dir > 0 ? T('Custom has entrenched rank as far as it can') : T('Levelling customs are as strong as they can be');
    else if (dir < 0 && base + c < 0.02 && hier(d) < 0.02) reason = T('There is no rank to level');
    else if (d.traits.language < 0.2) reason = T('Customs need language (≥ 20%) to be taught and enforced');
    else if (d.hierT !== undefined && d.hierT - Sim.t < COOL) reason = T('Customs need time: {n} more years before they can be pushed again', { n: Math.ceil(COOL - (d.hierT - Sim.t)) });
    const mis = dir > 0 ? 0.35 - base : base - 0.25; // rank is hard to invent with nothing to hoard; levelling is hard where wealth is inherited
    const size = 1 + 0.25 * Math.max(0, Math.log10((d.total || 0) + 1) - 4); // big peoples are harder to move
    return { cost: Math.max(2, Math.round(8 * clamp(1 + 2.2 * mis, 0.5, 2.6) * size)), reason };
  }
  function hierPush(d, dir, ai) {
    const c = hierCost(d, dir);
    if (c.reason || d.CP < c.cost) return false;
    d.CP -= c.cost; if (d.id === Sim.trackedId) Sim.CP = d.CP;
    d.hierC = clamp((d.hierC || 0) + dir * HC_STEP, -HC_MAX, HC_MAX); d.hierT = Sim.t;
    if (!ai) Sim.log('culture', dir > 0 ? T('{name} spend tradition points on customs of rank: titles, wealth and standing pass down in families. Conditions keep acting.', { name: d.name })
      : T('{name} spend tradition points on levelling customs: sharing is expected and would-be bosses are mocked. Conditions keep acting.', { name: d.name }), d.lat, d.lon, false, '⚖');
    return true;
  }

  // ---------------- beliefs: a mix of worldviews in every people, pulled by its conditions ----------------
  /* Each symbolic people holds a mix of the six worldviews (shares summing to 1). Conditions set a target mix: moralizing
     high gods with large, anonymous societies, herding and states (Norenzayan 2013, Big Gods; Peoples & Marlowe 2012),
     ancestor cults where lineages hold land, herds or stores, animism among mobile foragers, fertility rites with farming,
     warrior cults with war. Shares drift towards it, the commoner faith wins converts (conformism), neighbours and trade
     partners spread theirs, and tradition points can push one faith, never decree it. The largest share is "the" belief. */
  const BKEYS = () => Object.keys(Bio.BELIEFS);
  function belParts(d, x) {
    const L = k => lv(d, k), ag = L('agriculture'), past = L('pastoralism'), forager = 1 - Math.max(ag, past, L('storage'));
    const big = clamp((Math.log10((d.total || 0) + 1) - 4.5) / 1.5, 0, 1);
    const warRecent = x ? (x.warRecent ? 1 : 0) : 0, nbAgg = x ? x.nbAgg : (d._tbNbAgg || 0);
    return {
      ancestors: { base: 0.5, lineages: 0.5 * Math.max(L('storage'), ag) + 0.3 * past, burial: 0.25 * L('burial') },
      animism: { base: 0.25, foragers: 1.2 * forager, hunting: 0.2 * L('stewardship') },
      earthmother: { base: 0.1, farming: 1.2 * ag },
      skygods: { base: 0.03, states: 1.0 * L('states'), herders: 0.45 * past, scale: 0.6 * big, rank: 0.4 * hier(d), religion: 0.35 * L('religion') },
      warrior: { base: 0.12, temper: 0.8 * Math.max(0, d.traits.aggression - 0.3), wars: 0.45 * warRecent, warlike: 0.4 * nbAgg },
      mystery: { base: 0.2, strangers: 0.1 * Math.min(4, d.contacts || 0) + 0.1 * Math.min(3, (d.trade && d.trade.length) || 0), towns: 0.2 * L('protocities') },
    };
  }
  function belTarget(d, x) {
    const P = belParts(d, x), w = {}; let tot = 0;
    for (const k of BKEYS()) { let f = 0; for (const p in P[k] || {}) f += P[k][p]; w[k] = Math.max(0.01, f); tot += w[k]; }
    for (const k in w) w[k] /= tot;
    return { tg: w, parts: P };
  }
  function belNorm(b) { let s = 0; for (const k in b) { b[k] = Math.max(0, b[k]); s += b[k]; } if (s > 0) for (const k in b) b[k] /= s; return b; }
  // the faith with the largest share; a new one takes over only when clearly ahead
  function belDominant(d, why) {
    const b = d.bel; if (!b) return;
    let top = null, tv = 0; for (const k in b) if (b[k] > tv) { tv = b[k]; top = k; }
    const cur = d.belief && b[d.belief] !== undefined ? b[d.belief] : 0;
    if (top && top !== d.belief && (!d.belief || tv > cur + 0.05)) {
      const old = d.belief; d.belief = top; d.m = Bio.mods(d); d.kDirty = true;
      const B = Bio.BELIEFS[top];
      if (d.id === Sim.trackedId || rnd() < 0.1) Sim.log('culture', old ? T('{name}: {icon} {belief} now has more followers than any other faith.', { name: d.name, icon: B.ic, belief: B.n.toLowerCase() }) : T('{name} embrace {icon} {belief}.', { name: d.name, icon: B.ic, belief: B.n.toLowerCase() }), d.lat, d.lon, d.id === Sim.trackedId && why === 'player');
    }
  }
  function belInit(d, x) {
    const b = {}, tg = belTarget(d, x).tg;
    if (d.belief && Bio.BELIEFS[d.belief]) { for (const k in tg) b[k] = 0.25 * tg[k]; b[d.belief] += 0.75; } // old saves: the held faith keeps a large majority
    else for (const k in tg) b[k] = tg[k];
    d.bel = belNorm(b);
  }
  const BEL_DRIFT = 1 / 3000; // per year
  function belTick(d, gap, x) {
    if (!has(d, 'symbolism')) return;
    if (!d.bel) belInit(d, x);
    const { tg } = belTarget(d, x), b = d.bel, g = clamp((d.traits.language - 0.2) / 0.4, 0.2, 1);
    d._belTg = tg;
    let q = 0; for (const k in b) q += b[k] * b[k]; // replicator form of the conformist bias: shares above the mean frequency grow
    const kd = 1 - Math.exp(-BEL_DRIFT * g * gap);
    for (const k of BKEYS()) { const v = b[k] || 0; b[k] = v + (tg[k] - v) * kd + 1.5 * CONF * g * gap * v * (v - q); }
    belNorm(b);
    belDominant(d, 'drift');
    d.m = Bio.mods(d); // the faiths act in proportion to their shares
  }
  // contact and trade: neighbours' faiths win converts, the more so from prestigious peoples
  function belSpread(from, to, w, dt) {
    if (!from.bel || !to.bel) return;
    const f = Math.min(0.3, dt / 25000 * w * clamp(prestige(from) / prestige(to), 0.6, 1.6));
    if (f < 1e-5) return;
    for (const k in from.bel) to.bel[k] = (to.bel[k] || 0) + (from.bel[k] - (to.bel[k] || 0)) * f;
    belNorm(to.bel); belDominant(to, 'drift');
  }
  /* tradition points fund missionaries, shrines and feasts for one faith: +20 points of share. Cheap where conditions favour
     it, dear where they work against it; conditions keep acting afterwards */
  const BEL_COOL = 500, BEL_STEP = 0.2;
  function belCost(d, k) {
    let reason = null;
    if (!has(d, 'symbolism')) reason = T('Beliefs need symbolic culture (ochre, beads & art).');
    else if (d.belT !== undefined && d.belT - Sim.t < BEL_COOL) reason = T('Faiths need time: {n} more years before you can promote one again', { n: Math.ceil(BEL_COOL - (d.belT - Sim.t)) });
    else if (d.bel && d.bel[k] > 0.97) reason = T('Nearly everyone already follows it');
    const tg = (d._belTg || {})[k] !== undefined ? d._belTg[k] : 0.17, cur = d.bel ? d.bel[k] || 0 : 0;
    const mis = clamp(cur + BEL_STEP - tg, 0, 1); // pushing beyond what the conditions support
    const size = 1 + 0.25 * Math.max(0, Math.log10((d.total || 0) + 1) - 4);
    return { cost: Math.max(2, Math.round((4 + 14 * mis) * size)), reason, mis };
  }
  // why: 'player' (pays), 'ai' (pays), 'free' (a seer's visions, event-driven)
  function belPush(d, k, why) {
    if (!Bio.BELIEFS[k] || !has(d, 'symbolism')) return false;
    if (!d.bel) belInit(d, null);
    if (why !== 'free') { const c = belCost(d, k); if (c.reason || d.CP < c.cost) return false; d.CP -= c.cost; if (d.id === Sim.trackedId) Sim.CP = d.CP; d.belT = Sim.t; }
    d.bel[k] = (d.bel[k] || 0) + (why === 'free' ? 0.12 : BEL_STEP); belNorm(d.bel);
    if (why === 'player') Sim.log('culture', T('{name} spend tradition points on {icon} {belief}: shrines, feasts and teachers win it followers ({n}%). Conditions keep acting on it.', { name: d.name, icon: Bio.BELIEFS[k].ic, belief: Bio.BELIEFS[k].n.toLowerCase(), n: Math.round(d.bel[k] * 100) }), d.lat, d.lon, false, Bio.BELIEFS[k].ic);
    belDominant(d, why);
    d.m = Bio.mods(d); d.kDirty = true;
    return true;
  }
  // the church path (rare): a salvation religion with scripture and a state may build a church that rules on marriage
  function churchTick(d, gap) {
    if (church(d) || lv(d, 'salvation') < 0.5 || lv(d, 'writing') < 0.5 || lv(d, 'states') < 0.5) return;
    const p = 0.025 * lv(d, 'salvation') * (0.5 + lv(d, 'religion')) * (0.5 + 0.5 * hier(d)) * gap / 1000;
    if (rnd() >= p) return;
    d.church = Sim.t;
    Sim.log('culture', T('The clergy of {name} claim authority over marriage: their church forbids cousins to marry and inheritance by kin outside the household (cf. the Western Church, Goody 1983). Clans begin to loosen.', { name: d.name }), d.lat, d.lon, d.id === Sim.trackedId, '⛪');
  }
  // neighbours in contact: norms spread (faster with a shared faith and from stronger peoples), natives teach the land
  function warlikeness(b) { return clamp(b.traits.aggression * 1.2 - 0.2 + (b.belief === 'warrior' ? 0.3 : 0), 0, 1) * lerp(WAR_P, val(b, 'war')); }
  function contact(a, b, o, dt, war) {
    if (o > 2) {
      a._tbContactT = b._tbContactT = Sim.t;
      a._tbNbAgg = Math.max(a._tbNbAgg || 0, warlikeness(b)); b._tbNbAgg = Math.max(b._tbNbAgg || 0, warlikeness(a));
    }
    const w = Math.min(1, o / 30);
    if (!war) { spread(b, a, w, dt); spread(a, b, w, dt); }
    learnLand(a, b, w * (war ? 0.2 : 1), dt); learnLand(b, a, w * (war ? 0.2 : 1), dt);
  }
  // natives in contact teach the land within a generation or two
  function learnLand(to, from, w, dt) {
    const ft = to.fam, ff = from.fam, sh = to._bshare;
    if (!ft || !ff || !sh) return;
    const k = Math.min(1, dt / 60 * w);
    for (const key in sh) if (sh[key] > 0.002 && (ff[key] || 0) > (ft[key] || 0)) ft[key] = (ft[key] || 0) + (ff[key] - (ft[key] || 0)) * k;
  }
  function spread(from, to, w, dt) {
    belSpread(from, to, w, dt);
    if (!from.taboo && !to.taboo) return;
    const faith = from.belief && from.belief === to.belief ? 2 : 1;
    const pres = clamp(prestige(from) / prestige(to), 0.6, 1.6);
    const gate = gateOf(to);
    for (const k of KEYS) {
      const vf = val(from, k), vt = val(to, k);
      if (Math.abs(vf - vt) < 0.05) continue;
      const t = tierOf(vt), up = vf > vt;
      const stick = (up ? UP[t] * gate : DOWN[t]) * confMul(vt / 4, vf / 4, w, up); // conformist: what most around you do
      let f = Math.min(0.5, dt / 20000 * w * faith * pres * stick);
      const hd = to.tbHold && holdOf(to, k);
      if (hd && (vf - vt) * hd.dir < 0) f *= 1 - hd.r; // a people that paid for a custom resists its neighbours' ways too, for a while
      if (f > 1e-6) setVal(to, k, vt + (vf - vt) * f, 'drift');
    }
  }
  /* cultural group selection: the winners' norms spread to the defeated. But conquerors who are fewer and less complex than
     the conquered take up the customs of their subjects (the Mongols and Manchus in China, the Normans in England) */
  function warEnd(win, lose, margin) {
    if (!win || !lose || !win.alive || !lose.alive) return;
    const pw = prosocial(win), pl = prosocial(lose);
    const pr = prestige(lose) / prestige(win), sz = (lose.total || 0) / Math.max(1, win.total || 0);
    const back = clamp(0.5 * (pr - 1), 0, 0.45) * clamp(Math.log10(Math.max(1, sz)) * 1.5, 0, 1);
    const f = clamp(0.15 + 0.5 * (pw - pl), 0.05, 0.5) * clamp(margin * 2, 0.3, 1) * (1 - back);
    let moved = false, movedBack = false;
    for (const k of KEYS) {
      const vw = val(win, k), vl = val(lose, k); if (Math.abs(vw - vl) < 0.3) continue;
      const t = tierOf(vl), stick = vw > vl ? UP[t] : DOWN[t], before = tierOf(vl);
      setVal(lose, k, vl + (vw - vl) * f * (0.5 + 0.5 * stick), 'conquest');
      if (tierOf(val(lose, k)) !== before) moved = true;
      if (back > 0.02) {
        const tw = tierOf(vw), sb = vl > vw ? UP[tw] : DOWN[tw];
        setVal(win, k, vw + (vl - vw) * back * (0.5 + 0.5 * sb), 'conquest');
        if (tierOf(val(win, k)) !== tw) movedBack = true;
      }
    }
    if (win.bel && lose.bel) for (const k in win.bel) { const a = win.bel[k], b = lose.bel[k] || 0; lose.bel[k] = b + (a - b) * f * 0.5; win.bel[k] = a + (b - a) * back * 0.5; }
    if (win.bel && lose.bel) { belNorm(win.bel); belNorm(lose.bel); belDominant(win, 'drift'); belDominant(lose, 'drift'); }
    const mine = lose.id === Sim.trackedId || win.id === Sim.trackedId;
    if (movedBack && mine) Sim.log('culture', T('{winner} defeat {loser}, but the conquerors take up the customs of the more numerous, more accomplished conquered (as the Manchus did in China).', { loser: lose.name, winner: win.name }), win.lat, win.lon, false, '⚖');
    else if (moved && mine) Sim.log('culture', T('Defeated, {loser} take up customs of {winner}: the norms of the victors spread (cultural group selection).', { loser: lose.name, winner: win.name }), lose.lat, lose.lon, false, '⚖');
  }
  const famMerge = (a, b) => { const o = Object.assign({}, a || {}); if (b) for (const k in b) o[k] = Math.max(o[k] || 0, b[k]); return o; };
  // one people absorbs another: customs and faiths blend by numbers, tilted towards the more prosocial; know-how is pooled
  function absorb(a, b, w) {
    if (a.bel && b.bel) { for (const k in a.bel) a.bel[k] = a.bel[k] * (1 - w) + (b.bel[k] || 0) * w; belNorm(a.bel); belDominant(a, 'drift'); }
    else if (!a.bel && b.bel) a.bel = Object.assign({}, b.bel);
    if (a.fam || b.fam) a.fam = famMerge(a.fam, b.fam);
    if (b.church !== undefined && a.church === undefined && w > 0.3) a.church = b.church;
    a.hier = hier(a) * (1 - w) + hier(b) * w;
    if (!b.taboo && !a.taboo) return;
    const wb = clamp(w * clamp(1 + (prosocial(b) - prosocial(a)), 0.5, 1.5), 0, 0.9);
    for (const k of KEYS) setVal(a, k, val(a, k) * (1 - wb) + val(b, k) * wb, 'merge');
  }
  function inherit(child, parent) {
    child.taboo = Object.assign({ incest: 4 }, parent.taboo || {});
    child.fam = parent.fam ? Object.assign({}, parent.fam) : null; delete child.biomeFam;
    if (parent.biomeFam && !parent.fam) child.biomeFam = parent.biomeFam.slice();
    if (parent.bel) child.bel = Object.assign({}, parent.bel);
    if (parent.hier !== undefined) child.hier = parent.hier;
    if (parent.hierC) child.hierC = parent.hierC;
    if (parent.church !== undefined) child.church = parent.church;
    if (parent.kuruT !== undefined) child.kuruT = parent.kuruT;
  }
  function blend(H, a, b, w) {
    H.taboo = {}; for (const k of KEYS) H.taboo[k] = val(a, k) * w + val(b, k) * (1 - w);
    H.fam = a.fam || b.fam ? famMerge(a.fam, b.fam) : null; delete H.biomeFam;
    if (a.bel || b.bel) { H.bel = {}; for (const k of BKEYS()) H.bel[k] = (a.bel ? a.bel[k] || 0 : 0) * w + (b.bel ? b.bel[k] || 0 : 0) * (1 - w); belNorm(H.bel); belDominant(H, 'merge'); }
    H.hier = hier(a) * w + hier(b) * (1 - w);
  }

  // ---------------- player (and occasional AI) investment ----------------
  function shiftCost(d, k, dir) {
    const v = val(d, k), t = tierOf(v), nt = t + dir;
    let reason = null;
    if (nt > 4) reason = T('Already cemented');
    else if (nt < 0) reason = T('There is no taboo to weaken');
    else if (k !== 'incest' && dir > 0 && d.traits.language < 0.2) reason = T('Taboos need language (≥ 20%) to be taught and enforced');
    else if (d.tabooT && d.tabooT[k] !== undefined && d.tabooT[k] - Sim.t < COOL) reason = T('Customs need time: {n} more years before this taboo can be pushed again', { n: Math.ceil(COOL - (d.tabooT[k] - Sim.t)) });
    const tg = d._tbTg && d._tbTg[k] !== undefined ? d._tbTg[k] : v;
    const n2 = clamp(nt, 0, 4), base = dir > 0 ? UP_COST[n2] : DOWN_COST[t];
    const mis = dir > 0 ? (n2 - tg) / 4 : (tg - n2) / 4; // pushing against the conditions costs more
    const size = 1 + 0.25 * Math.max(0, Math.log10((d.total || 0) + 1) - 4); // big peoples are harder to move
    const k1 = MIS_K[k] !== undefined ? MIS_K[k] : 1.6;
    return { cost: Math.max(1, Math.round(base * clamp(1 + k1 * mis, 0.5, 2.6) * size)), reason, mis };
  }
  function shift(d, k, dir, ai) {
    if (!DEFS[k]) return false;
    const c = shiftCost(d, k, dir);
    if (c.reason || d.CP < c.cost) return false;
    d.CP -= c.cost; if (d.id === Sim.trackedId) Sim.CP = d.CP;
    const old = tierOf(val(d, k));
    (d.tabooT = d.tabooT || {})[k] = Sim.t;
    (d.tbHold = d.tbHold || {})[k] = [Sim.t, holdTau(c.cost, Sim.t), dir];
    setVal(d, k, old + dir, ai ? 'ai' : 'player');
    if (!ai) (d._tbLog = d._tbLog || {})[k] = [old + dir, Sim.t]; // the push is reported below, not again by noteTier
    if (!ai) Sim.log('culture', T('{name} spend tradition points on custom: the taboo on {taboo} is now {tier}. Conditions keep acting on it.', { name: d.name, taboo: DEFS[k].n.toLowerCase(), tier: TIER_N[old + dir] }), d.lat, d.lon, false, DEFS[k].ic);
    return true;
  }
  // tradition points can be saved towards a taboo shift (see Sim accrue's cap)
  function cpCap(d) {
    let cap = 0;
    for (const k of KEYS) for (const dir of [1, -1]) { const c = shiftCost(d, k, dir); if (!c.reason && c.cost <= 40) cap = Math.max(cap, c.cost * 1.05); }
    return cap;
  }

  // ---------------- cohesion & prosociality ----------------
  function cohesion(d) { let c = 0; for (const k of KEYS) if (k !== 'incest') c += lerp(COH, val(d, k)); return Math.min(0.3, c); }
  function prosocial(d) {
    return clamp(1.2 * cohesion(d) + 0.12 * lv(d, 'burial') + 0.12 * lv(d, 'exchange') + 0.15 * lv(d, 'religion') + 0.06 * lv(d, 'music') + (d.belief ? 0.05 : 0) - 0.5 * (d.strife || 0), 0, 1);
  }
  function similarity(a, b) {
    let s = 0, n = 0;
    for (const k of KEYS) { if (k === 'incest') continue; const va = val(a, k), vb = val(b, k); if (va < 0.5 && vb < 0.5) continue; s += Math.abs(va - vb); n++; }
    return n ? 1 - s / (4 * n) : 1;
  }

  // ---------------- hooks used by sim.js, biology.js and states.js ----------------
  // Bio.mods: growth, openness, tradition points, competition, land use
  function mods(d, m) {
    if (!d.techs || !d.traits) return;
    const sC = sv(d, 'cousin'), sW = sv(d, 'war'), sX = sv(d, 'exogamy'), sI = sv(d, 'infant'), sG = sv(d, 'grove'), sP = sv(d, 'pollution'), sA = sv(d, 'alcohol'), sB = sv(d, 'beef');
    /* infanticide and postpartum taboos act on growth only through the life table (child deaths, birth spacing: see mort and
       ibiAdd), which sets the growth rate; multiplying m.r here as well counted them twice */
    m.open *= (1 + 0.25 * sC) * (1 + 0.3 * sX);
    m.cp *= (1 + 0.08 * sC) * (1 + 0.04 * sP * lv(d, 'burial'));
    const po = pOut(d);
    m.shared *= 1 + 0.2 * po;
    m.alpha += -0.06 * sC - 0.4 * sW + 0.12 * po + 0.12 * (prosocial(d) - 0.25);
    m.forest *= 1 + 0.06 * sG; m.steward *= 1 - 0.15 * sG; m.plague *= 1 - 0.12 * sP;
    if (domHas(d, 'a:cattle') && has(d, 'agriculture')) m.farm *= 1 + 0.08 * sB;
    if (brew(d)) m.farm *= 1 - 0.03 * sA;
  }
  const fishMul = d => lerp(FISH, val(d, 'fish'));
  function animalUse(d, name) { return name === 'pig' ? lerp(PIG, val(d, 'pork')) : name === 'cattle' ? lerp(CATTLE, val(d, 'beef')) : name === 'horse' ? lerp(HORSE, val(d, 'horse')) : 1; }
  const groveMul = d => lerp(GROVE, val(d, 'grove'));
  const ibiAdd = d => lerp(PP_IBI, val(d, 'postpartum'));
  const alcoholSel = d => 1 - 0.8 * sv(d, 'alcohol');
  function loadAdd(d) { return 0.12 * Math.pow(1 - sv(d, 'incest'), 1.5) - 0.01 * sv(d, 'cousin') - 0.012 * sv(d, 'exogamy') + 0.006 * sv(d, 'xcousin'); }
  // the taboos that shape the life table, for its cache signature (Sim.lhSig)
  const lhSig = d => [val(d, 'infant'), val(d, 'postpartum'), val(d, 'fish')].map(v => Math.round(v * 2)).join('') + (reefTox(d) > 0.05 ? 'r' : '');
  function mort(d) {
    const sI = sv(d, 'infant'), sIn = sv(d, 'canIn'), cattleAg = domHas(d, 'a:cattle') && has(d, 'agriculture');
    return {
      infant: -0.06 * sI - lerp(PP_INF, val(d, 'postpartum')) - 0.04 * reefTox(d) * Math.min(1, val(d, 'fish')),
      starve: (1 + 0.4 * sI) * (1 + 0.35 * sIn) * (cattleAg ? 1 - 0.12 * sv(d, 'beef') : 1),
      infect: (1 - 0.12 * sv(d, 'pollution')) * (domHas(d, 'a:pig') ? 1 - 0.03 * sv(d, 'pork') : 1),
      intra: 1, // the alcohol taboo calms brawls through internal strife (strifePart), which already sets violence within the group
    };
  }
  const warMul = d => lerp(WAR_P, val(d, 'war'));
  const warPart = (d, x) => 0.12 * skew(d) + 0.08 * pOut(x) - 0.04 * Math.min(sv(d, 'xcousin'), sv(x, 'xcousin')); // marriage alliances keep the peace
  const tradePart = (d, x) => 0.05 * (sv(d, 'cousin') + sv(x, 'cousin')) + 0.1 * sv(d, 'war') + 0.04 * sv(d, 'exogamy') + 0.06 * Math.min(sv(d, 'xcousin'), sv(x, 'xcousin')) - 0.12 * Math.max(pOut(d), pOut(x)) + 0.05 * (similarity(d, x) - 1);
  const strifePart = d => 0.15 * skew(d) - 0.08 * sv(d, 'cousin') - 0.15 * sv(d, 'war') - (brew(d) ? 0.06 * sv(d, 'alcohol') : 0) - 0.04 * sv(d, 'exogamy') - 0.04 * sv(d, 'xcousin') - 0.2 * cohesion(d);
  // military strength: pacifists barely fight back; prosocial peoples fight together (cultural group selection)
  const strengthMul = d => lerp(WAR_S, val(d, 'war')) * (1 + 0.2 * (prosocial(d) - 0.25)) * (1 + 0.06 * sv(d, 'horse') * lv(d, 'horses'));
  // the existing Cannibals destiny: a strong in-group taboo means rivals, not kin, are eaten; PRNP heterozygotes resist
  const destinyKuru = d => !mortuary(d) ? 0 : (0.25 + 0.75 * (1 - sv(d, 'canIn'))) * (1 - 0.85 * prnpHet(d));
  const prnpSel = d => 0.1 * kuruExposure(d);
  /* states: weak clans give rulers legitimacy and fewer elite factions; shared taboos bind subjects, divergent ones divide.
     Divine kings (Egypt, the Inca, Hawaii) married their sisters to keep the royal line apart: a claim to legitimacy confined
     to the dynasty, which leaves the people's incest taboo untouched */
  function stateLegit(R) { return 0.06 * sv(R, 'cousin') + (R.belief === 'skygods' ? 0.04 * clamp(((R.bel && R.bel.skygods) || 0.5) * 1.5, 0, 1) : 0); }
  function eliteMul(R) { return 1 - 0.3 * sv(R, 'cousin'); }
  function stateCohesion(R, comp, tot, get) {
    if (!R || !tot) return 0;
    let sim = 0;
    for (const k in comp) { const D = get(+k); sim += (comp[k] / tot) * (D ? (D === R ? 1 : similarity(R, D)) : 0.7); }
    const c = cohesion(R);
    return 0.25 * c * sim - 0.06 * (1 - sim) * Math.min(1, c * 5);
  }

  // ---------------- Henrich: transmission biases, local know-how, long childhood ----------------
  /* prestige-biased learning: copy the successful (peoples rich in skills, goods and trade partners, great innovators).
     Conformist transmission is frequency-dependent and lives in Sim's skill diffusion and fade (confMul, confTerm) */
  function learnMul(from, to) {
    let m = 1;
    if (from.figures) for (const fg of from.figures) m *= fg.role === 'innovator' ? 1.4 : fg.role === 'lawgiver' || fg.role === 'shaman' ? 1.12 : 1;
    const r = prestige(from) / prestige(to);
    m *= clamp(1 + 0.6 * (r - 1), 0.75, 1.5);
    if (r > 1 && to.trade && to.trade.some(t => t.target === from.id)) m *= 1.2;
    return m;
  }
  // skill fade: long childhoods (more years of learning) keep skills alive
  const keepMul = d => clamp(1 - 0.03 * (d.traits.childhood - 11), 0.75, 1.2);
  // the proficiency a people can sustain in a complex skill rises with the years of childhood spent learning it
  function profCap(d, TK) {
    if (!TK || !TK.ne) return 1;
    const c = clamp(Math.log10(TK.ne / 300) / 2, 0, 1);
    return 1 - 0.35 * c * clamp((16 - d.traits.childhood) / 10, 0, 1);
  }
  // local know-how: capacity multiplier per region × biome, index region·16 + biome (lost explorers starve where natives thrive)
  function famK(d) {
    const f = d.fam; if (!f) return null;
    const nr = NREG(), out = new Float32Array(nr * 16), best = new Float32Array(16);
    for (const key in f) { const b = key % 16; if (f[key] > best[b]) best[b] = f[key]; }
    for (let r = 0; r < nr; r++) for (let b = 0; b < 16; b++) out[r * 16 + b] = 1 - FAM_PEN * (1 - Math.max(f[r * 16 + b] || 0, FAM_CARRY * best[b]));
    return out;
  }

  // ---------------- UI (Society tab) ----------------
  const style = document.createElement('style');
  style.textContent = `.tbRow{display:grid;grid-template-columns:22px minmax(0,1fr) auto;gap:3px 8px;align-items:center;padding:6px 8px 6px 6px;border-bottom:1px solid var(--line);border-left:2px solid transparent;cursor:help}
.tbRow:hover{background:#ffffff08}
.tbRow.t1{border-left-color:#e8a33d59}.tbRow.t2{border-left-color:#e8a33d99}.tbRow.t3{border-left-color:#e8a33dd0}.tbRow.t4{border-left-color:#ffd23f}
.tbRow .ic{grid-row:1/3;text-align:center}.tbRow .tn{font-size:12px;font-weight:600;line-height:1.25}.tbRow.t0 .tn{font-weight:500;color:var(--dim)}
.tbRow .ts{grid-column:2;display:flex;align-items:center;flex-wrap:wrap;gap:3px 7px;font-size:10px;color:var(--dim)}
.tbM{display:inline-flex;gap:2px}.tbM i{width:15px;height:5px;background:#ffffff17}.tbM i.on{background:#e8a33d}.tbM i.fade{background:#e8a33d66}.tbM i.tg{background:transparent;box-shadow:inset 0 0 0 1px #e8a33db0}
.tbRow .tt{font-family:var(--mono);text-transform:uppercase;letter-spacing:.06em}.tbRow.held .tt{color:#ffcf8a}
.tbRow .dr.up{color:#ffcf8a}.tbRow .dr.down{color:#8fd8ff}.tbRow .dr.hold{color:#c9b98f}
.tbRow .bb{grid-row:1/3;grid-column:3;display:flex;gap:4px}
.tbRow .bb button{font-family:var(--mono);font-size:10.5px;padding:2px 4px;width:46px;min-height:22px;text-align:center}.tbRow .bb button:disabled{opacity:.38}.tbRow .bb button.no{opacity:.12;pointer-events:none}
.tbSum{padding:0 0 6px;border-bottom:1px solid var(--line)}
.tbFam{display:flex;flex-wrap:wrap;gap:3px;margin:3px 0}`;
  if (typeof document !== 'undefined' && document.head) document.head.appendChild(style);
  // icon slots for js/icons.js (assets/icons/taboo/); the emoji shows until the drawing loads
  const TB_ICON = { incest: 'taboo-incest', cousin: 'taboo-cousin', canIn: 'taboo-cannibalism-in', canOut: 'taboo-cannibalism-out', infant: 'taboo-infanticide',
    fish: 'taboo-fish', pork: 'taboo-pork', beef: 'taboo-beef', horse: 'taboo-horse', war: 'taboo-killing', postpartum: 'taboo-postpartum', exogamy: 'taboo-exogamy',
    xcousin: 'taboo-cross-cousin', grove: 'taboo-sacred-grove', pollution: 'taboo-pollution', alcohol: 'taboo-alcohol' };
  const tbIco = (k, D) => TB_ICON[k] ? `<span data-icon='${TB_ICON[k]}'>${D.ic}</span>` : D.ic;
  function sig(d) {
    const t = Sim.t; let s = d.id + '|' + Math.floor(t / 500) + '|' + d.traits.language.toFixed(1) + '|';
    for (const k of KEYS) {
      const u = shiftCost(d, k, 1), w = shiftCost(d, k, -1); // costs and affordability, not the raw TP count (no rebuild every frame)
      s += tierOf(val(d, k)) + (d.tabooT && d.tabooT[k] !== undefined && d.tabooT[k] - t < COOL ? 'c' : '') + u.cost + (d.CP >= u.cost ? 'u' : '') + w.cost + (d.CP >= w.cost ? 'w' : '') + ',';
    }
    return s;
  }
  function panel(d, h) {
    ensure(d);
    const x = ctx(d), rows = [], hid = [], q = s => String(s).replace(/"/g, '&quot;');
    for (const k of KEYS) {
      const D = DEFS[k], v = val(d, k), t = tierOf(v), { tg, parts } = targetOf(d, k, x), rel = D.rel(d, x);
      (d._tbTg = d._tbTg || {})[k] = Math.round(tg * 100) / 100; // price by the conditions shown
      const chips = Object.entries(parts).filter(([p, w]) => p !== 'base' && Math.abs(w) >= 0.03).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 5)
        .map(([p, w]) => `<span class='chip ${w > 0 ? 'up' : 'down'}'>${w > 0 ? '▲' : '▼'} ${PART_N[p] || p}</span>`).join(' ');
      const tgT = tierOf(tg), dr = tg > v + 0.3 ? '↑' : tg < v - 0.3 ? '↓' : '';
      const hd = holdOf(d, k), held = hd && dr && (dr === '↑' ? -1 : 1) === hd.dir && hd.left > 0 ? hd : null;
      const cu = shiftCost(d, k, 1), cd = shiftCost(d, k, -1);
      const why = [cu.reason ? '▲ ' + cu.reason : d.CP < cu.cost ? '▲ ' + h.needCP(d, cu.cost) : null, cd.reason ? '▼ ' + cd.reason : d.CP < cd.cost ? '▼ ' + h.needCP(d, cd.cost) : null].filter(Boolean);
      const fxl = vv => SEQ(D.fx(d, vv));
      const tip = `<div class='h'>${tbIco(k, D)} ${nameOf(d, k)} — ${TIER_N[t]}</div><div>${descOf(d, k)}</div>`
        + `<div class='m'>${T('Now: {fx}', { fx: fxl(v) || T('no effect') })}</div>`
        + (t < 4 ? `<div class='m'>▲ ${T('{tier}: {fx}', { tier: TIER_N[t + 1], fx: fxl(t + 1) })}</div>` : '') + (t > 0 ? `<div class='m'>▼ ${T('{tier}: {fx}', { tier: TIER_N[t - 1], fx: fxl(t - 1) || T('no effect') })}</div>` : '')
        + `<div class='m'>${tgT === t ? T('Conditions hold it at {tier}.', { tier: TIER_N[t] }) : T('Conditions pull it towards {tier}{slow}.', { tier: TIER_N[tgT], slow: tgT < t && t >= 3 ? T(' (slowly: strong taboos are sticky)') : '' })}</div><div>${chips}</div>`
        + (held ? `<div class='m'>${T('Your push holds it: conditions act at {p}% strength for now and wear it down over roughly {n} years.', { p: Math.round((1 - held.r) * 100), n: Math.round(held.left / 100) * 100 })}</div>` : '')
        + `<div class='m'>${T('Push it one tier: ▲ {u} TP, ▼ {d} TP. Priced by tier, by how well it fits your conditions, and by the size of your people. Conditions keep acting afterwards.', { u: cu.cost, d: cd.cost })}</div>`
        + why.map(r => h.whyNot(r)).join('');
      // strength: four segments, filled to the tier it holds; hollow ones are where conditions are pulling it up to, pale ones what it stands to lose
      let meter = ''; for (let s = 1; s <= 4; s++) meter += `<i class="${s <= t ? (s > tgT && dr === '↓' ? 'fade' : 'on') : s <= tgT && dr === '↑' ? 'tg' : ''}"></i>`;
      const html = `<div class="tbRow t${t} ${t > 0 ? 'held' : ''}" data-tip="${q(tip)}"><span class="ic">${tbIco(k, D)}</span><span class="tn">${nameOf(d, k)}</span>`
        + `<span class="bb"><button data-tb="${k}" data-dir="-1" class="${t === 0 ? 'no' : ''}" ${t === 0 || cd.reason || d.CP < cd.cost ? 'disabled' : ''}>▼${t === 0 ? '' : ' ' + cd.cost}</button><button data-tb="${k}" data-dir="1" class="${t === 4 ? 'no' : ''}" ${t === 4 || cu.reason || d.CP < cu.cost ? 'disabled' : ''}>▲${t === 4 ? '' : ' ' + cu.cost}</button></span>`
        + `<span class="ts"><span class="tbM">${meter}</span><span class="tt">${TIER_N[t]}</span>${held ? `<span class="dr hold">${dr} ${T('held')}</span>` : dr ? `<span class="dr ${dr === '↑' ? 'up' : 'down'}">${dr} ${dr === '↑' ? T('growing') : T('fading')}</span>` : ''}</span></div>`;
      (rel || t > 0 ? rows : hid).push(html);
    }
    const coh = cohesion(d), pro = prosocial(d);
    let out = `<div class="small tbSum" data-tip="${q(T('Strong shared taboos bind a people: less strife, more cohesive states, and prosocial norms that win wars and spread to the defeated. So taboos persist even when they no longer pay. Customs most people keep spread; those few keep die out.'))}">${T('Shared taboos: cohesion +{c}, prosocial norms {p}%', { c: Math.round(coh * 100), p: Math.round(pro * 100) })} ⓘ</div>`
      + rows.join('')
      + (hid.length ? `<details class="hidgrp" id="tbHid"${h.open ? ' open' : ''}><summary>${T('Latent ({n})', { n: hid.length })}</summary><div class="hidbox">${hid.join('')}</div></details>` : '');
    return out;
  }
  // local know-how, per region and biome (Ecology tab, Diet)
  function famPanel(d) {
    const f = d.fam, sh = d._bshare, q = s => String(s).replace(/"/g, '&quot;');
    let out = '';
    if (f && sh) {
      const items = [];
      for (const key in sh) if (sh[key] >= 0.03) { const r = Math.floor(key / 16), b = key % 16; items.push([r, b, sh[key], famOf(d, r, b)]); }
      items.sort((a, b) => b[2] - a[2]);
      out += `<div class="lbl" data-tip="${q(T('How well your people know each land they live in. Newcomers lose up to a quarter of its capacity until they learn it, as European explorers starved where Inuit and Aboriginal people thrived (Henrich); knowing similar land elsewhere halves the loss. Living there teaches it within a few generations, natives in contact within one; lore of lands left behind fades over millennia.'))}">${T('Local know-how')} ⓘ</div><div class="tbFam">`
        + items.map(([r, b, s, fam]) => `<span class="chip ${fam < 0.9 ? 'down' : ''}" title="${q(T('{n}% of your people, capacity {k}%', { n: Math.round(s * 100), k: sgn(-FAM_PEN * (1 - fam)) }))}">${SEQ(World.BIOMES[b].n, World.REGIONS[r] || '')} ${Math.round(fam * 100)}%</span>`).join('') + '</div>';
    }
    return out;
  }
  // hierarchy panel (Society tab, Way of life): the level and where conditions pull it, what feeds it, what it brings, and the
  // two customs tradition points can strengthen
  const HFX_CHIP = (v, label) => { const a = Math.abs(v), n = Math.round(a * 100); return `<span class='chip ${v > 0 ? 'up' : 'down'} w${a >= 0.08 ? 3 : a >= 0.03 ? 2 : 1}'>${v > 0 ? '▲' : '▼'} ${label} <b>${v > 0 ? '+' : '−'}${n < 1 ? '&lt;1' : n}</b></span>`; };
  function hierSig(d) {
    const u = hierCost(d, 1), w = hierCost(d, -1);
    return d.id + '|' + Math.round(hier(d) * 100) + '|' + Math.round(hierTarget(d, null).tg * 100) + '|' + Math.round((d.hierC || 0) * 100) + '|' + Math.floor(Sim.t / 250)
      + '|' + u.cost + (u.reason ? 'r' : '') + (d.CP >= u.cost ? 'u' : '') + w.cost + (w.reason ? 'r' : '') + (d.CP >= w.cost ? 'w' : '');
  }
  function hierPanel(d, h) {
    const q = s => String(s).replace(/"/g, '&quot;');
    const { tg, parts } = hierTarget(d, null), v = hier(d), st = hierStage(v), c = d.hierC || 0, pc = x => Math.round(x * 100);
    const chips = Object.entries(parts).filter(([p, w]) => p !== 'base' && Math.abs(w) >= 0.01).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 6).map(([p, w]) => HFX_CHIP(w, HPART_N[p] || p)).join('');
    const trend = tg > v + 0.03 ? T('rising towards {p}%', { p: pc(tg) }) : tg < v - 0.03 ? T('easing towards {p}% (slowly: elites defend their rank)', { p: pc(tg) }) : T('steady');
    const tip = `<div class='h'>${T('Hierarchy')} — ${HIER_N(v)} (${Math.round(v * 100)}%)</div><div>${T('How far some families stand above others. Stores, boats, herds and fields give people wealth to guard and to pass on (Woodburn\'s delayed-return economies; Borgerhoff Mulder et al. 2009), and rich, defensible fishing spots can be claimed. In small mobile bands that share what they hunt, the others mock, desert or at last kill a would-be boss (Boehm\'s reverse dominance hierarchy). Rank feeds quarrels between rich and poor, the building of monuments and the rise of chiefdoms and states.')}</div>`
      + `<div class='m'>${T('Stages: {list}.', { list: HIER_NAMES.map((n, i) => (i === st ? '<b>' + n + '</b>' : n) + ' ' + (i * 20) + '%+').join(', ') })}</div>`;
    const fx = `<span class='chip up'>${T('strife')} <b>+${pc(HIER_FX.strife * v)}</b></span><span class='chip'>${T('state formation')} <b>×${(HIER_FX.stateBase + v).toFixed(2)}</b></span><span class='chip'>${T('great works')} <b>+${pc(HIER_FX.works * v)}</b></span>`;
    const cu = hierCost(d, 1), cd = hierCost(d, -1);
    const btn = (dir, cst, label, what) => {
      const off = cst.reason || d.CP < cst.cost;
      const bt = `<div class='h'>${label}</div><div>${what}</div><div class='m'>${T('{n} CP: one step of {s} points. It wears off over a few thousand years unless renewed, and costs more against the conditions.', { n: cst.cost, s: pc(HC_STEP) })}</div>` + (cst.reason ? h.whyNot(cst.reason) : d.CP < cst.cost ? h.whyNot(h.needCP(d, cst.cost)) : '');
      return `<span class="hierB" data-tip="${q(bt)}"><button data-hp="${dir}" ${off || h.view ? 'disabled' : ''}>${dir > 0 ? '▲' : '▼'} ${label} <span class="m">${cst.cost} TP</span></button></span>`;
    };
    return `<div class="lbl" data-tip="${q(tip)}">${T('Hierarchy')} ⓘ</div>`
      + `<div class="hierHead"><b>${HIER_NAMES[st]}</b><span class="m">${SEQ(pc(v) + '%', trend)}</span></div>`
      + `<div class="hierBar" data-tip="${q(T('The bar is the level now; the tick is where conditions pull it. Each fifth is a stage.'))}"><i style="width:${pc(v)}%"></i><b style="left:${pc(tg)}%"></b><s style="left:20%"></s><s style="left:40%"></s><s style="left:60%"></s><s style="left:80%"></s></div>`
      + (chips ? `<div class="chips">${chips}</div>` : '')
      + `<div class="hierFx" data-tip="${q(T('What rank adds elsewhere: quarrels between rich and poor (internal strife, in points), chiefs who organise labour and tribute (the pace of state formation), and labour called out for monuments (in points).'))}"><span class="m">${T('It brings')}</span> ${fx}</div>`
      + `<div class="hierBtns">${btn(-1, cd, T('Levelling customs'), T('Sharing is expected, boasters are mocked and a would-be boss can be deserted. Pulls hierarchy down: fewer quarrels, slower states, fewer great works.'))}${btn(1, cu, T('Customs of rank'), T('Titles, wealth and standing pass down in families. Pulls hierarchy up: chiefs, monuments and states come sooner, and so do quarrels between rich and poor.'))}</div>`
      + (Math.abs(c) >= 0.01 ? `<div class="small">${c < 0 ? T('Levelling customs hold it {n} points lower, wearing off.', { n: pc(-c) }) : T('Customs of rank hold it {n} points higher, wearing off.', { n: pc(c) })}</div>` : '');
  }
  const HPART_N = { stores: T('stored food to guard and inherit'), patches: T('rich fishing spots to claim'), herds: T('herds inherited'), land: T('fields inherited'), metal: T('metal wealth'),
    towns: T('towns & craft specialists'), states: T('states & rulers'), levelling: T('levelling in small bands (reverse dominance)'), mobility: T('mobile camps, shared kills'), customs: T('customs your people keep') };
  // beliefs panel (Society tab): the mix, what pulls each faith, and the push
  const BPART_N = { lineages: T('lineages that hold land, herds or stores'), burial: T('burial rites'), foragers: T('foraging life'), hunting: T('sustainable hunting'), farming: T('farming'),
    states: T('states & rulers'), herders: T('herding (Peoples & Marlowe 2012)'), scale: T('large societies of strangers (Norenzayan)'), rank: T('hierarchy'), religion: T('organised religion'),
    temper: T('quick tempers'), wars: T('recent wars'), warlike: T('warlike neighbours'), strangers: T('contacts & trade partners'), towns: T('towns & cities') };
  function belSig(d) {
    if (!has(d, 'symbolism')) return 'n';
    let s = (d.belief || '') + '|' + Math.floor(Sim.t / 500) + '|';
    for (const k of BKEYS()) { const c = belCost(d, k); s += Math.round(((d.bel && d.bel[k]) || 0) * 50) + (c.reason ? 'x' : '') + c.cost + (d.CP >= c.cost ? 'a' : '') + ','; }
    return s;
  }
  function belPanel(d, h) {
    if (!has(d, 'symbolism')) return '<div class="small">' + T('Beliefs need symbolic culture (ochre, beads & art).') + '</div>';
    const x = ctx(d);
    if (!d.bel) belInit(d, x);
    const { tg, parts } = belTarget(d, x), q = s => String(s).replace(/"/g, '&quot;');
    d._belTg = tg;
    const head = `<div class="small" data-tip="${q(T('Every people holds a mix of faiths, drifting towards what conditions favour: high gods with large states and herding (Norenzayan 2013), ancestor cults where lineages hold property, animism among mobile foragers, fertility rites with farming, warrior cults with war. Neighbours and trade spread faiths; tradition points win followers but cannot decree one. The largest faith counts in full, smaller ones in part.'))}">${T('Faiths of your people')} ⓘ</div>`;
    return head + BKEYS().map(k => {
      const B = Bio.BELIEFS[k], v = d.bel[k] || 0, c = belCost(d, k), on = d.belief === k;
      const chips = Object.entries(parts[k] || {}).filter(([p, w]) => p !== 'base' && w >= 0.03).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([p]) => `<span class='chip up'>▲ ${BPART_N[p] || p}</span>`).join(' ');
      const tip = `<div class='h'>${B.ic} ${B.n} — ${Math.round(v * 100)}%</div><div>${B.d}</div><div class='m'>${T('Conditions pull it towards {p}%.', { p: Math.round(tg[k] * 100) })}</div><div>${chips}</div>`
        + `<div class='m'>${T('Promote it: {c} TP for +{n} points of share. Cheaper where your conditions favour it. Conditions keep acting afterwards.', { c: c.cost, n: Math.round(BEL_STEP * 100) })}</div>`
        + (c.reason ? h.whyNot(c.reason) : d.CP < c.cost ? h.whyNot(h.needCP(d, c.cost)) : '');
      const dr = tg[k] > v + 0.05 ? '↑' : tg[k] < v - 0.05 ? '↓' : '';
      return `<div class="socCard ${on ? 'on' : ''}" data-tip="${q(tip)}"><span class="ic">${B.ic}</span><span class="sn">${B.n} <span class="small">${Math.round(v * 100)}% ${dr}</span></span>`
        + `<button data-b="${k}" ${c.reason || d.CP < c.cost ? 'disabled' : ''}>▲ ${c.cost} TP</button><span class="sd">${DETAILS(B.d, on && T('most followers'))}</span></div>`;
    }).join('');
  }

  return { TB_ICON, DEFS, KEYS, TIER_N, tierOf, val, ensure, tick, contact, spread, warEnd, absorb, inherit, blend, shift, shiftCost, cpCap, targetOf, ctx,
    cohesion, prosocial, similarity, mods, fishMul, animalUse, groveMul, ibiAdd, alcoholSel, loadAdd, mort, warMul, warPart, tradePart, strifePart, strengthMul,
    kuruExposure, destinyKuru, prnpSel, stateLegit, eliteMul, stateCohesion, learnMul, keepMul, profCap, famK, confTerm, confMul, CONF, prestige, sig, panel, famPanel,
    hier, hierTarget, HIER_N, HIER_FX, hierCost, hierPush, hierSig, hierPanel, belTarget, belPush, belCost, belTick, belSig, belPanel, belDominant, belInit, famOf, nameOf, lhSig, sonPref, church };
})();
