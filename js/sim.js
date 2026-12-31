// =====================================================================
// Population simulation: demes on a 1° grid, logistic growth with
// competition, dispersal (incl. sea crossings), gene flow with
// divergence-dependent compatibility, admixture tracking, purging of
// introgressed load, adaptive introgression, speciation, assimilation,
// cultural evolution (with Tasmanian-effect loss) and historical events.
// =====================================================================
'use strict';

const Sim = (() => {
  const W = World, N = W.N, GW = W.GW, GH = W.GH, B = W.B;
  const RS = W.rowStart, LAT = W.lat, LON = W.lon, COAST = W.coast, NB = W.nb, REG = W.region;
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
  const rnd = () => Math.random();
  // the most peoples per cell that get pairwise (niche-aware) competition; states.js reads the same limit (S.CELL_SLOTS)
  const CELL_SLOTS = 8;
  const CONTACT_HALF = 200; // years for an abandoned contact zone (S.contact, feeding contact-zone violence) and shared-niche mark (S.niche) to fade by half
  const gauss = () => { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  // ---------------- localisation helpers (js/i18n.js) ----------------
  // English stays the key and the language of all logic; T() only shapes what the player reads.
  const isZh = () => typeof I18n !== 'undefined' && I18n.lang === 'zh';
  // generated proper names (places, figures, deme sub-names) stay romanised; in Chinese they are transliterated (js/lang.js)
  const PN = s => (s && isZh() && typeof Lang !== 'undefined' && Lang && Lang.zh) ? Lang.zh(s) : s;
  const TB = () => typeof Taboos !== 'undefined'; /*taboos*/ // taboos & Henrich-style cultural evolution (js/taboos.js)

  const SPLIT_D = 3.2;      // divergence at which demes count as separate lineages (~300+ kyr isolation)
  const MAX_DEMES = 50;
  const PL_RESERVE = 4;     // extra slots only the group you guide may use, so its splits never fail silently on the cap
  /* Only the group you guide (S.trackedId) gets the reserve and is spared the crowded-world merges below. Your daughter groups
     (d.pl) are AI peoples like any other: when they had these privileges too, every merge and every split tilted the count
     towards your people, and by ~250 ka most groups on Earth were "yours" even with no one guiding them
     (tools/test-player-dominance.cjs, mode 'ai'). */
  const isGuided = d => !!(d && d.id === S.trackedId);
  const foreign = d => !!d.clade && d.clade !== 'homo';
  const marine = d => d.clade === 'dolphin' || d.clade === 'whale';
  const sameClade = (a,b) => (a.clade || 'homo') === (b.clade || 'homo');
  const humanDemeCap = () => Math.max(MAX_DEMES, (SCENARIOS[S.scenario]?.hist ? SCENARIOS[S.scenario].lineages[0].seeds.length + 8 : 0));
  const demeCap = d => humanDemeCap() + (isGuided(d) ? PL_RESERVE : 0) + (S.mode?.manyKinds ? alive().filter(x => !sameClade(x,d)).length - (foreign(d) ? humanDemeCap() - ManyKinds.cap(d) : 0) : 0);
  const MERGE_CROWD = 30;   // from this many populations on, AI branches of one lineage also re-join across regional borders
  // share of a people that must live in a second macro-region before it branches there (0.2 at default policies).
  // Wide-ranging bands (Dispersal) bud off frontier branches sooner; open peoples (Openness) keep marrying across the
  // range and hold together longer. AI peoples keep the default policies, so this only moves with the player's choices.
  const regionSplitShare = d => clamp(0.2 * Math.pow(d.policy.openness || 1, 0.25) / Math.sqrt(d.policy.disperse || 1), 0.1, 0.4) * (S.mode && S.mode.thunderdome ? 0.6 : 1); /* Thunderdome (see paceMul): peoples branch sooner */
  const REGION_ADJ = ['Southern African','East African','Central African','North African','Arabian','Levantine',
    'European','Central Asian','Siberian','South Asian','East Asian','Sundaic','Wallacean','Sahulian','North American','South American','Oceanian','Antarctic'];
  const AFRICA = new Set([0, 1, 2, 3]);

  // ---------------- traits (see biology.js) ----------------
  const TRAITS = Bio.TRAITS, TRAIT_KEYS = Bio.TRAIT_KEYS, ALLELES = Bio.ALLELES, ALLELE_KEYS = Bio.ALLELE_KEYS, SOCIAL = Bio.SOCIAL;
  const ADAPTIVE = ['cold', 'altitude', 'skin', 'fur', 'tropImm', 'crowdImm', 'mhc'];
  // cheap to carry where they are not needed: introgression only ever adds them, and they are lost slowly (near-neutral drift)
  const GAIN_ONLY = new Set(['altitude', 'tropImm', 'crowdImm', 'mhc']);
  const ADAPTIVE_SET = new Set(ADAPTIVE);
  const HIGH_ALT = 2500; // m: where hypoxia starts to matter (capacity penalty, highland share, highland ecotypes)
  // ecotypes: a block of a deme's people living in a distinct habitat buds off; ecological isolation cuts gene flow
  // between ecotypes and they do not re-merge. Add entries here for other habitats (test: cell → lives in it).
  const ECOTYPES = {
    // adj and msg* are English i18n keys (translated where used; listed in lang-zh-ecotype.js)
    highland: { adj: 'Highland', ic: '⛰', test: c => W.hiFrac[c] >= 0.5 /* most of the cell lies above 2,500 m */, minShare: 0.1, minPop: 1500 /* 800 let ~170-person splinters bud off while a bug left the limits undefined; 3000 blocked real highlanders */, tagShare: 0.6, dropShare: 0.2, gf: 0.35,
      msgSplit: 'Highland ecotype: {child}, {n} people living above 2,500 m, become ecologically distinct from {parent}. Little gene flow now passes between heights and lowlands, so selection can adapt each to its own altitude.',
      msgTag: 'Your people have become highlanders: most of {name} now live above 2,500 m, and selection there favours altitude adaptation.' },
  };
  const BRANCH_WINDOW = 50000; // years during which the player may switch to a new branch of their people (was 20,000: passed unseen in under a minute)
  const INTRO_NAMES = { altitude:T('high-altitude'), cold:T('cold-climate (fat metabolism, skin/keratin)'), skin:T('pigmentation'), fur:T('hair-growth'),
    tropImm:T('tropical-disease resistance'), crowdImm:T('crowd-disease immune'), mhc:T('immune-diversity (HLA/OAS1-like)') };

  // ---------------- technologies ----------------
  const has = (d, k) => d.techs.has(k);
  const TECHS = [
    { id:'acheulean', n:T('Acheulean handaxes'), cost:3, d:T('Bifacial multipurpose tools. +foraging.'), req:d => null },
    { id:'fire', n:T('Control of fire'), cost:6, d:T('Cooking makes food softer and richer — perhaps, as Wrangham argues, what paid for big brains, though habitual fire is clear only after ~400 ka. Warmth extends cold tolerance by ~4 °C.'), req:d => d.traits.brain >= 820 ? null : T('Brain ≥ 820 cc') },
    { id:'raft', n:T('Rafts'), cost:7, d:T('Crossing narrow straits (≤ ~2 cells of sea).'), req:d => d.traits.brain >= 900 || techAge(d,'fishing') >= 2000 && d.env.coast >= 0.35 ? null : T('Brain ≥ 900 cc, or 2,000 years of fishing and 35% coastal range') },
    { id:'shelter', n:T('Shelters & structures'), cost:6, d:T('Windbreaks, hearths, huts (cf. Kalambo Falls 476 ka). +3 °C cold tolerance.'), req:d => has(d,'fire') ? null : T('Fire') },
    { id:'clothing', n:T('Hide clothing'), cost:7, d:T('Draped skins. +5 °C cold tolerance.'), req:d => has(d,'fire') ? null : T('Fire') },
    { id:'levallois', n:T('Prepared-core (Levallois)'), cost:10, d:T('Planned flake production. +foraging.'), req:d => !has(d,'acheulean') ? T('Acheulean') : d.traits.brain < 1150 ? T('Brain ≥ 1150 cc') : null, ne:300 },
    { id:'shore', n:T('Shore gathering'), ic:'🐚', cost:3, d:T('Gather shellfish and trap fish in the shallows. Feeds coastal and freshwater camps and opens a path to fishing.'), req:d => null },
    { id:'fishing', n:T('Shellfish & fishing'), cost:8, d:T('Raises fish and shellfish yields on coasts, rivers and lakeshores, with smaller catches in forest streams (Koobi Fora ~1.95 Ma, Trinil shells, Gesher Benot Ya’aqov fish ~780 ka).'), req:d => d.traits.brain >= 800 || has(d,'shore') ? null : T('Shore gathering or brain ≥ 800 cc'), ne:300 },
    { id:'hafting', n:T('Hafted spears'), cost:9, d:T('Composite tools glued with birch tar. Big-game hunting.'), req:d => !has(d,'levallois') ? T('Levallois') : d.traits.brain < 1200 ? T('Brain ≥ 1200 cc') : null, ne:300 },
    { id:'symbolism', n:T('Ochre, beads & art'), cost:9, d:T('Symbolic culture binds wider networks; techs are retained better.'), req:d => d.traits.language >= 0.55 ? null : T('Language ≥ 55%'), ne:600 },
    { id:'projectile', n:T('Projectile weapons'), cost:9, d:T('Spear-throwers and bows: safer, more efficient hunting.'), req:d => !has(d,'hafting') ? T('Hafted spears') : d.traits.language < 0.5 ? T('Language ≥ 50%') : null, ne:500 },
    { id:'tailored', n:T('Tailored clothing'), cost:9, d:T('Eyed needles, fitted garments: +9 °C cold tolerance.'), req:d => !has(d,'clothing') ? T('Hide clothing') : (has(d,'symbolism') || d.traits.brain >= 1350) ? null : T('Symbolism or brain ≥ 1350'), ne:700 },
    { id:'boats', n:T('Sea-going boats'), cost:10, d:T('Bark, reed or log craft paddled out of sight of land: open-water voyages of up to ~3 cells (Wallacea → Sahul, the Ryukyus). No Pleistocene boat survives (the oldest dugout, Pesse, is ~10 ka); the crossings themselves are the evidence.'), req:d => !has(d,'raft') ? T('Rafts') : !has(d,'symbolism') ? T('Symbolism') : null, ne:800 },
    { id:'exchange', n:T('Exchange networks'), cost:8, d:T('Long-distance ties: more gene flow, faster idea spread, resilience.'), req:d => has(d,'symbolism') ? null : T('Symbolism'), ne:1000 },
    { id:'dogs', n:T('Dog domestication'), cost:7, d:T('Wolves become hunting partners. +10% foraging.'), req:d => T('Tame wolves (Culture → Domesticates)'), dom:'a:dog', ne:400 },
    { id:'storage', n:T('Sedentism & storage'), cost:9, d:T('Villages, food storage, ground stone.'), req:d => !has(d,'exchange') ? T('Exchange networks') : !(has(d,'grinding') || has(d,'nets')) ? T('Grindstones or nets for a storable harvest') : d.traits.language < 0.58 ? T('Language ≥ 58%') : Sim.climate.Gt > 0.4 && sedentPressure(d) < 1 ? T('Milder climate (glacial index < 0.4), or a rich, storable wild larder (Ohalo II, ~23 ka)') : sedentPressure(d) < SEDENT_MIN ? T('Something worth staying for: wild stands that can be stored, or rich fishing grounds, and enough people to hold them') : null, ne:1200 },
    { id:'agriculture', n:T('Agriculture'), cost:16, d:T('Domestic plants: up to ×25 carrying capacity on fertile land.'), req:d => !(nbFarm(d) ? has(d,'storage') || has(d,'cultivation') : has(d,'storage') && has(d,'cultivation')) ? (nbFarm(d) ? T('Sedentism or cultivation') : T('Sedentism and cultivation')) : !nbFarm(d) && (d.runup || 0) < RUNUP ? T('{n} of {m} years tending wild stands in a mild climate', { n: Math.round(d.runup || 0).toLocaleString(), m: RUNUP.toLocaleString() }) : !Sim.stableClimate() ? T('Warm, stable climate for 2,000+ years (five readings 500 years apart)') : !hasDomKind(d, 'c:') && !((d.nbLv || {}).agriculture > 0.3) ? T('A domesticated crop (yours or a neighbour\'s)') : null, ne:3000 },
    { id:'pastoralism', n:T('Pastoralism & dairy'), cost:14, d:T('Herds supply food on suitable pasture, including steppe, tundra and highland grazing. Dairying selects for lactase persistence.'), req:d => has(d,'agriculture') || hasGrazers(d) ? null : T('Agriculture or a domesticated herd animal'), ne:2000 },
    { id:'metallurgy', n:T('Smelting & bronze'), cost:30, d:T('Smelting and alloying copper with arsenic or tin (Belovode ~7 ka; tin bronze ~5 ka); tin travels far, so bronze needs exchange networks. Better tools and weapons: ×1.4 capacity. Opens the Bronze Age (chariots, coinage, later iron).'), req:d => !has(d,'copper') ? T('Native copper working') : !has(d,'exchange') ? T('Exchange networks') : !has(d,'agriculture') ? T('Agriculture') : farmDens(d) < 0.5 ? T('Farming density ≥ 0.5 per km² (now {n})', { n: farmDens(d).toFixed(1) }) : d.total < 100000 ? T('Population ≥ 100k') : null, ne:5000 },
    { id:'states', n:T('City-states & kingdoms'), cost:45, d:T('Kings, taxes, scribes, armies. ×3 capacity; epidemics follow conquest. Needs a storable, taxable staple: grain works best (Scott 2017), but freeze-dried potatoes, taro and yams fed some states (Inca, Hawai‘i).'), req:d => !has(d,'protocities') ? T('Proto-cities') : !(has(d,'writing') || has(d,'metallurgy') || has(d,'religion')) ? T('Writing, bronze or organised religion') : !taxStaple(d) ? (hasDomKind(d, 'c:') ? T('A cereal, or root crops made storable and taxable (irrigation or organised religion)') : T('A storable, taxable staple crop')) : farmDens(d) < 0.75 ? T('Farming density ≥ 0.75 per km² (now {n})', { n: farmDens(d).toFixed(1) }) : d.total < 500000 ? T('Population ≥ 500k') : null, ne:20000 },
    { id:'empire', n:T('Empires, roads & law'), cost:60, d:T('Multi-ethnic empires: roads, law codes, standing armies. ×1.3 capacity, faster spread of people and ideas, stronger in conflict.'), req:d => !has(d,'states') ? T('City-states') : !(has(d,'horses') || has(d,'fortification')) ? T('Horses or fortifications') : d.total < 5e6 ? T('Population ≥ 5M') : null, ne:100000 },
    { id:'industry', n:T('Industrialisation'), cost:110, d:T('Coal, steam, factories and railways: fields on firmly governed land yield up to ×2.6, less beyond the reach of government. Fertiliser, plant breeding, pumps and vaccines follow as state institutions.'), req:d => !has(d,'states') ? T('Writing & states') : techAge(d,'states') < 3500 ? T('3,500 years of states') : !has(d,'steam') ? T('Steam power & factories') : (d.know || 0) < KNOW_IND ? T('Recorded knowledge {n} of {m}', { n: Math.round(100 * (d.know || 0) / KNOW_IND) + '%', m: '100%' }) : d.total < 5e6 ? T('Population ≥ 5M') : null, ne:100000,
      /* invention (condRate; states-modern invents it with the other modern skills): factories follow the engine, a generation
         of steam in mills and mines before coal, iron and machines remake a whole economy (Newcomen 1712, the factory age ~1770) */
      rate:d => techAge(d, 'steam') < 40 ? 0 : 1.5 * (1 + 1.5 * ((d.nbLv || {}).industry || 0)) },
  ];
  // Lower Palaeolithic choices (pacing v13): four ways to feed a small-brained, speechless hominin before controlled fire.
  // Each pays in some landscapes and shifts what selection favours, so they are bets, not a ladder.
  TECHS.splice(TECHS.findIndex(t => t.id === 'acheulean') + 1, 0,
    { id:'scavenge', ic:'🍖', n:T('Power scavenging & marrow'), cost:3, d:T('Driving big cats and hyenas off kills and smashing bones for marrow (Kanjera South, FLK Zinj ~2.0–1.8 Ma). More large-game food where big carnivores hunt, less time for fruit and nuts; selection leans towards meat and a bigger brain.'), req:d => null, ne:150 },
    { id:'persist', ic:'🦌', n:T('Persistence hunting'), cost:4, d:T('Running antelope to heat exhaustion in the midday sun, as San and Rarámuri hunters still can (Bramble & Lieberman 2004): +12% on open land, a little less in forests; selection favours endurance and a less hairy body.'), req:d => !(d.techs.level('scavenge') >= 0.5) ? T('Power scavenging') : d.traits.endurance < 0.6 ? T('Endurance ≥ 60%') : null, ne:150 },
    { id:'firewild', ic:'🍂', n:T('Foraging fire-swept land'), cost:3, d:T('Using wildfires without making them: roasted food after a burn, embers carried for a while (Fongoli chimpanzees; Wonderwerk ~1.0 Ma). Small gains in tubers, game and honey and fewer predator losses, in fire-prone open country only. No cooking revolution, but tending embers makes controlled fire 40% cheaper (it still needs a brain of 820 cc).'), req:d => null, ne:150 },
    { id:'digging', ic:'🥔', n:T('Digging sticks & tubers'), cost:3, d:T('Sharpened sticks and bone tools for roots and tubers (Swartkrans ~1.8–1.0 Ma): much more plant food on savannas and dry land. Raw roots are tough, so until fire, selection favours heavier jaws, which crowd the braincase.'), req:d => null, ne:150 });
  // more skills (see "culture" overhaul): appended after the core list
  TECHS.splice(TECHS.findIndex(t => t.id === 'symbolism'), 0,
    { id:'bone', n:T('Bone & antler tools'), cost:7, d:T('Awls, points, harpoons and knapped bone bifaces (Olduvai ~1.5 Ma). +foraging.'), req:d => has(d,'acheulean') ? null : T('Acheulean'), ne:300 },
    { id:'nets', n:T('Nets & cordage'), cost:7, d:T('Twisted fibre for nets, snares and lines: small game, birds, fish. +12% in forests and on coasts.'), req:d => d.traits.language >= 0.35 ? null : T('Language ≥ 35%'), ne:300 },
    { id:'burial', n:T('Burial & mortuary ritual'), cost:6, d:T('Shared ritual binds groups: +tradition points, calmer relations.'), req:d => d.traits.language >= 0.4 ? null : T('Language ≥ 40%'), ne:200 },
    { id:'stewardship', n:T('Sustainable hunting & taboos'), cost:8, d:T('Totems, seasonal bans and quotas: hunting pressure falls by two-thirds, and megafauna can survive your arrival.'), req:d => has(d,'symbolism') ? null : T('Symbolism'), ne:300 },
    { id:'caves', n:T('Cave dwellings & refuges'), cost:8, d:T('Deep caves as homes, stores and refuges: big gains in karst country and shelter from droughts and cold snaps (scaled by cave adaptation).'), req:d => !has(d,'shelter') ? T('Shelters') : d.traits.cave < 0.3 ? T('Cave life ≥ 30%') : null, ne:200 },
    { id:'mammoths', dom:'a:mammoth', n:T('Megafauna taming'), cost:14, d:T('Fantasy: mammoths, giant deer or woolly rhinos broken as mounts and beasts of burden. Needs living megafauna and cold open land.'), req:d => T('Tame mammoths (Culture → Domesticates)'), ne:1500 },
    { id:'firestick', n:T('Landscape burning'), cost:6, d:T('Deliberate fire ("fire-stick farming"): opens woodland, boosting game and tubers but reducing fruit and nuts.'), req:d => !has(d,'fire') ? T('Fire') : d.traits.language < 0.35 ? T('Language ≥ 35%') : null, ne:200 },
    { id:'labour', n:T('Sexual division of labour'), cost:6, d:T('Women gather and men hunt (Kuhn & Stiner 2006): broadens the diet towards plants and small game without giving up hunting, and spreads risk.'), req:d => d.traits.language >= 0.45 ? null : T('Language ≥ 45%'), ne:200 },
    { id:'grinding', n:T('Grindstones & plant processing'), cost:7, d:T('Seeds, nuts and tubers made edible: +10% in forests and grasslands; leads to storage.'), req:d => d.traits.language >= 0.45 ? null : T('Language ≥ 45%'), ne:400 });
  TECHS.splice(TECHS.findIndex(t => t.id === 'boats'), 0,
    { id:'music', n:T('Music & dance'), cost:6, d:T('Bone flutes, song, dance: cohesion keeps skills alive (+20% cultural network).'), req:d => has(d,'symbolism') ? null : T('Symbolism'), ne:300 },
    { id:'microliths', n:T('Microliths & composite tools'), cost:8, d:T('Tiny standardised blades set in hafts. +foraging.'), req:d => has(d,'hafting') && has(d,'symbolism') ? null : T('Hafted spears & symbolism'), ne:600 },
    { id:'medicine', n:T('Herbal medicine'), cost:8, d:T('Remedies and care: −30% losses to malaria and crowd disease, faster growth.'), req:d => has(d,'symbolism') ? null : T('Symbolism'), ne:500 },
    { id:'snowshoe', n:T('Snowshoes & sledges'), cost:8, d:T('Winter mobility: +25% where the mean temperature is below −2 °C.'), req:d => has(d,'tailored') ? null : T('Tailored clothing'), ne:400 },
    { id:'kayaks', n:T('Kayaks & sea-mammal hunting'), cost:10, d:T('Arctic marine hunting: +60% on cold coasts.'), req:d => !has(d,'raft') ? T('Rafts') : !has(d,'tailored') ? T('Tailored clothing') : null, ne:600 });
  TECHS.splice(TECHS.findIndex(t => t.id === 'boats') + 1, 0,
    { id:'seatrade', n:T('Maritime trade'), cost:14, d:T('Regular sea lanes for obsidian, shells, metals and wine: +15% on coasts and genes and ideas flow by sea (Minoans, Lapita, Phoenicians).'), req:d => !has(d,'boats') ? T('Sea-going boats') : !has(d,'exchange') ? T('Exchange networks') : !(has(d,'storage') || techAge(d,'fishing') >= 1000) ? T('Storage or 1,000 years of fishing') : null, ne:3000 });
  // low-level food production (Smith 2001): tending, burning, transplanting and small gardens on the seasonal round, without
  // villages — the road by which mobile foragers domesticated squash and maize (Guilá Naquitz), yams and taro (Kuk) and others
  TECHS.splice(TECHS.findIndex(t => t.id === 'agriculture'), 0,
    { id:'cultivation', ic:'🌱', n:T('Tending & cultivation'), cost:8, d:T('Low-level food production (Smith 2001): weeding, burning and replanting wild stands, small gardens on the seasonal round, no village needed (Ohalo II ~23 ka; squash and maize in Mexico ~10–9 ka). A little more from tubers, seeds and fruit, and mobile peoples can domesticate the plants they tend.'), req:d => !(has(d,'grinding') || has(d,'digging')) ? T('Grindstones or digging sticks') : d.traits.language < 0.5 ? T('Language ≥ 50%') : null, ne:500 },
    { id:'pottery', n:T('Pottery'), cost:9, d:T('Cooking and storing in clay: +10% plant foods (pottery predates farming: Xianrendong, China ~20 ka; Jōmon Japan ~16 ka).'), req:d => !has(d,'fire') ? T('Fire') : d.traits.language < 0.55 ? T('Language ≥ 55%') : null, ne:800 });
  TECHS.splice(TECHS.findIndex(t => t.id === 'agriculture') + 1, 0,
    { id:'monuments', n:T('Megaliths & monuments'), cost:12, d:T('Göbekli Tepe, Stonehenge, Newgrange: shared monumental projects bind large communities (+culture, calmer relations).'), req:d => has(d,'storage') && has(d,'symbolism') ? null : T('Sedentism & symbolism'), ne:3000 },
    { id:'protocities', n:T('Proto-cities & towns'), cost:16, d:T('Çatalhöyük, Vinča, Trypillia megasites: thousands living together. +25% capacity on farmland; craft specialists.'), req:d => !has(d,'agriculture') ? T('Agriculture') : farmYears(d) < PROTO_FARM ? T('{n} of {m} years of farming', { n: Math.round(farmYears(d)).toLocaleString(), m: PROTO_FARM.toLocaleString() }) : farmDens(d) < 0.35 ? T('Farming density ≥ 0.35 per km² (now {n})', { n: farmDens(d).toFixed(1) }) : d.total < 50000 ? T('Population ≥ 50k') : null, ne:10000 },
    { id:'religion', n:T('Organised religion'), cost:18, d:T('Temples, priesthoods and shared gods knit strangers into large societies: less internal violence, more cooperation. Whether moralising gods drove complexity or followed it is debated (Norenzayan 2013).'), req:d => !has(d,'monuments') ? T('Monuments') : d.total < 50000 ? T('Population ≥ 50k') : null, ne:10000 },
    { id:'writing', n:T('Writing & record-keeping'), cost:25, d:T('From tallies and seals (Vinča signs, Uruk tokens) to cuneiform, hieroglyphs and oracle bones: knowledge accumulates far faster.'), req:d => !has(d,'protocities') ? T('Proto-cities') : !(has(d,'religion') || has(d,'metallurgy')) ? T('Religion or bronze') : null, ne:20000 });
  // metals in three steps: native copper hammered cold (foragers and early farmers near copper sources), smelting and bronze
  // (furnaces, alloys and long-distance tin), and bloomery iron (js/states-techs.js; after long bronze working or from pottery kilns)
  TECHS.splice(TECHS.findIndex(t => t.id === 'metallurgy'), 0,
    { id:'copper', ic:'⛏', n:T('Native copper working'), cost:10, d:T('Native copper hammered cold and annealed into awls, beads and points (Çayönü ~10 ka; Great Lakes foragers ~7 ka). Prestige and trade goods: no extra capacity, but more culture and trade appeal. Leads to smelting.'), req:d => !has(d,'fire') ? T('Fire') : !has(d,'exchange') ? T('Exchange networks') : (d.env.ore || 0) < 0.05 && ((d.nbLv || {}).copper || 0) < 0.3 ? T('Copper sources in your range (rugged uplands, the Great Lakes) or neighbours who work copper') : null, ne:1500 },
    { id:'paddy', n:T('Wet-rice paddies'), cost:20, d:T('Bunded, flooded rice fields on warm, wet lowlands (the Yangtze ~6 ka, then Bengal, the Red River and Java): permanent fields that yield year after year, many times what dry farming gets from forest land.'), req:d => !has(d,'agriculture') ? T('Agriculture') : !(d.dom && d.dom.has('c:rice')) ? T('Domesticated rice') : techAge(d,'agriculture') < 1000 ? T('1,000 years of farming') : (d.env.paddy || 0) < 0.1 ? T('Warm, wet lowlands where your people live (now {n}%)', { n: Math.round(100 * (d.env.paddy || 0)) }) : null, ne:5000 },
    { id:'irrigation', n:T('Irrigation'), cost:18, d:T('Canals bring farming to deserts and dry scrub (×6 there).'), req:d => !has(d,'agriculture') ? T('Agriculture') : techAge(d,'agriculture') < 1500 ? T('1,500 years of farming') : null, ne:5000 },
    { id:'horses', n:T('Horse riding'), cost:14, d:T('Mounted herders: ×1.6 dispersal, +15% on open land, stronger in conflict.'), req:d => T('Domesticate wild horses (Culture → Domesticates)'), dom:'a:horse', ne:2000 },
    { id:'navigation', n:T('Ocean navigation'), cost:16, d:T('Outriggers and star paths: voyages of ~9 cells across open ocean (Oceania).'), req:d => !has(d,'boats') ? T('Sea-going boats') : has(d,'agriculture') || has(d,'seatrade') ? null : T('Agriculture or maritime trade'), ne:2000 });
  TECHS.splice(TECHS.findIndex(t => t.id === 'states'), 0,
    { id:'fortification', n:T('Walls & organised warfare'), cost:15, d:T('Walled settlements and organised war bands (Jericho’s wall and tower, ~10.5 ka, long before metal): stronger in conflict.'), req:d => !has(d,'storage') ? T('Sedentism & storage') : d.total < 20000 ? T('Population ≥ 20k') : null, ne:20000 });
  // how useful each skill is where a group lives now (0–1); unused skills fade
  const coldNeed = (d, t) => clamp((t - d.env.meanT) / 14, 0, 1);
  const waters = d => Math.max(d.env.coast || 0, d.env.fishWater || 0);
  const USE = {
    shore: d => waters(d),
    fishing: d => clamp(0.15 + 1.6 * waters(d), 0, 1), raft: d => clamp(0.2 + 2 * waters(d), 0, 1), boats: d => clamp(2 * d.env.coast, 0, 1),
    kayaks: d => clamp(2 * d.env.coast, 0, 1) * coldNeed(d, 4), navigation: d => clamp(2.5 * d.env.coast, 0, 1),
    // hide clothing answers winter, not the annual mean: away from the tropics and in the highlands winters stay cold even as
    // the mean warms, so it is kept there (it fades only where it is warm all year round)
    clothing: d => clamp(0.1 + coldNeed(d, 16) + clamp(((d.env.absLat || 0) - 20) / 25, 0, 0.4) + 0.5 * (d.env.highAlt || 0), 0, 1), tailored: d => coldNeed(d, 8), snowshoe: d => coldNeed(d, 2), shelter: d => clamp(0.4 + coldNeed(d, 14), 0, 1),
    hafting: d => 1 - 0.8 * d.traits.herbivory, projectile: d => 1 - 0.8 * d.traits.herbivory, dogs: d => 1 - 0.8 * d.traits.herbivory,
    pastoralism: d => clamp(0.2 + Math.max(d.env.open, d.env.grazing || 0), 0, 1), horses: d => clamp(d.env.open * 1.3, 0, 1), irrigation: d => clamp(0.3 + 2 * d.env.desert, 0, 1), paddy: d => clamp(0.2 + 3 * (d.env.paddy || 0), 0, 1) * (d.dom && d.dom.has('c:rice') ? 1 : 0.3),
    agriculture: d => stableClimate() && S.climate.Gt < 0.3 ? 1 : 0, nets: d => clamp(0.3 + waters(d) + d.env.forest, 0, 1),
    grinding: d => clamp(1.3 - (d.env.animal || 0.5), 0, 1), medicine: d => clamp(0.5 + (d.env.malaria || 0) + (has(d, 'agriculture') ? 0.5 : 0), 0, 1),
  };
  USE.mammoths = d => clamp((d.env.coldOpen || 0) * 2.5, 0, 1) * (S.mega[d.region] > 0.8 && !wildGone('a:mammoth', d.region) ? 1 : 0.2);
  USE.seatrade = d => clamp(2 * d.env.coast, 0, 1);
  USE.caves = d => clamp(0.3 + d.traits.cave, 0, 1);
  USE.firestick = d => clamp(0.3 + d.env.open + d.env.forest, 0, 1);
  // Lower Palaeolithic choices: carcasses where big carnivores hunt, running on open land, wildfires in fire-prone country, tubers on savannas
  USE.scavenge = d => clamp(0.2 + 0.5 * (d.env.carn !== undefined ? d.env.carn : 1) + 0.4 * d.env.open, 0, 1);
  USE.persist = d => clamp(1.6 * d.env.open, 0, 1);
  USE.firewild = d => clamp(0.15 + 1.3 * d.env.open, 0, 1);
  USE.digging = d => clamp(0.3 + d.env.open + 0.6 * (d.env.desert || 0), 0, 1);
  // settling down, towns, metal and writing only pay off where the land and numbers support them
  USE.storage = d => clamp(sedentPressure(d) * climSettle(), 0.03, 1); // glacial cold and flickering climates make villages short-lived (Ohalo II, Mezhyrich)
  USE.protocities = d => clamp(farmDens(d) / 0.4, 0.05, 1);
  // gathering places are kept up only by people who stay: when a glacial scatters the villages, the monument-building fades too
  USE.monuments = d => clamp(settledNow(d), 0.02, 1);
  // native copper: worth working near copper sources, and wherever exchange brings nuggets and ingots
  USE.copper = d => clamp(0.25 + 2 * (d.env.ore || 0) + 0.35 * d.techs.level('exchange') + 0.3 * Math.min(1, farmDens(d) / 0.5), 0.05, 1);
  // tending wild plants pays where there are plants worth tending (wild ancestors of crops, plant-rich land), little in the cold
  USE.cultivation = d => clamp(0.2 + 0.5 * Math.min(1, domPotential(d)) + 0.4 * (1 - (d.env.animal !== undefined ? d.env.animal : 0.5)), 0.05, 1) * (d.env.meanT < 0 ? 0.4 : 1);
  USE.metallurgy = d => clamp(0.1 + farmDens(d) / 0.5, 0.05, 1) * (d.techs.level('agriculture') >= 0.5 || d.techs.level('pastoralism') >= 0.5 ? 1 : 0.2);
  USE.writing = d => clamp(farmDens(d) / 0.8, 0.02, 1) * clamp(d.techs.level('protocities') * 1.5, 0.1, 1);
  const useOf = (d, id) => USE[id] ? USE[id](d) : 1;
  // people per km² on the group's farmed land (intensification)
  const farmDens = d => d.env.farmDens || 0;
  // wild ancestors worth domesticating in the group's homeland (Diamond): crops weighted by how hard they were to tame
  const DOM_EASE = { manioc: 0.5, wheat: 1, rice: 0.8, millet: 0.8, taro: 0.6, potato: 0.5, sorghum: 0.4, maize: 0.25 };
  function domPotential(d) {
    let r = 0;
    for (const k in Bio.CROPS) if (Bio.CROPS[k].origin.includes(d.region)) r += DOM_EASE[k] || 0.4;
    for (const k in Bio.ANIMALS) if (Bio.ANIMALS[k].origin.includes(d.region)) r += 0.15;
    return Math.max(0.03, r); // nowhere is entirely without slow local experimentation
  }
  // pressures that turn farming societies into cities, states and empires
  const SLOWDIFF = { copper: 0.3, cultivation: 0.5, metallurgy: 0.12, writing: 0.08, protocities: 0.15, religion: 0.5, monuments: 0.5, irrigation: 0.4, paddy: 0.4, industry: 0.3, storage: 0.3, agriculture: 0.6 };
  // writing was invented perhaps four times, metallurgy a few more: independent invention is rare, borrowing common
  const STAGE_RATE = { protocities: 0.3, metallurgy: 0.15, writing: 0.07, states: 0.22, empire: 0.1, religion: 0.4 }; // monuments: AI_RATE (worksSurplus)
  // sedentism: settling down needs dense, storable, predictable wild food (wild cereals and nuts, salmon runs, shellfish)
  // — the Natufians, the Jomon, the Pacific Northwest — not just a warmer climate
  /* Villages need a reason to stay. Even in a mild climate, people settle only where the larder is worth guarding: stands of wild
     cereals, pulses or tubers that can be stored, or rich fishing grounds, with enough people packed around them (the Natufian, Jōmon
     and Pacific north-west cases). A mild climate alone used to be enough, so in the 400 ka start every people settled, and then
     farmed, in the last interglacial. */
  const SEDENT_MIN = 0.5;
  const localStores = new Float32Array(N);
  let storesClimate = -1;
  function storableFood(c) {
    if (storesClimate !== W.climVersion) { localStores.fill(-1); storesClimate = W.climVersion; }
    if (localStores[c] >= 0) return localStores[c];
    const foods = Bio.SHARES[W.biome[c]];
    let stands = 0;
    for (const id in Bio.CROPS) stands = Math.max(stands, inWild('c:' + id, c, true));
    // Seeds and nuts provide a local larder even outside the native range of a domesticated crop.
    return localStores[c] = Math.min(1, 1.8 * (foods[3] + foods[4]) + 0.65 * stands);
  }
  function sedentPressure(d) {
    const wild = Math.max(d.env.storable || 0, hasDomKind(d, 'c:') ? 0.65 : 0);
    const aquatic = waters(d) * d.techs.level('fishing') * (0.4 + 0.6 * d.techs.level('nets'));
    const dens = clamp(Math.log10(d.total + 1) - 4, 0.2, 1.2);
    const stock = 0.25 * (d.env.grazing || 0) * d.techs.level('pastoralism');
    return (0.05 + wild + stock + 0.8 * aquatic) * dens;
  }
  // how far the global climate lets people settle: 1 in a warm, steady climate, ~0.25 at 40 ka, ~0.05 at the glacial maximum
  function climSettle() {
    const Gt = S.climate ? S.climate.Gt || 0 : 0, h = S.gHist;
    let flick = 1;
    if (h && h.length >= 5) { let mn = 9, mx = -9; for (let i = h.length - 5; i < h.length; i++) { mn = Math.min(mn, h[i]); mx = Math.max(mx, h[i]); } if (mx - mn > 0.2) flick = 0.6; }
    return clamp(1.15 - 1.4 * Gt, 0.05, 1) * flick;
  }
  function stagePressure(d) {
    const circ = 0.8 + 0.65 * (d.env.circ || 0) + 0.65 * (d.env.riverFarms || 0);                 // land constraints and river transport favour settlement networks
    const conn = 0.7 + 0.25 * Math.min(3, d.contacts || 0) + 0.3 * d.techs.level('exchange');
    const dens = clamp(farmDens(d) / 1.2, 0.2, 2.5);
    const rank = TB() ? Taboos.HIER_FX.stateBase + Taboos.hier(d) : 1; // chiefs and ranked lineages organise labour and tribute
    return circ * conn * dens * rank;
  }
  const hasCereal = d => d.dom && [...d.dom].some(x => x.startsWith('c:') && Bio.CROPS[x.slice(2)].cereal);
  // a staple a state can tax: any cereal; root crops (chuño, pondfield taro, yam stores) only where irrigation or temple
  // redistribution makes the harvest storable and countable — and such states form more slowly (STAGE_RATE below)
  const taxStaple = d => hasCereal(d) || (hasDomKind(d, 'c:') && (has(d, 'irrigation') || has(d, 'religion')));
  // skill-tree lines: PRE = skills all required by the req functions above; PRE_ANY = "any one of" alternatives (drawn
  // dashed). Keep both in step with the req functions (domesticates — dogs, horses, mammoths — come from Culture → Domesticates).
  const PRE = { stewardship:['symbolism'], caves:['shelter'], mammoths:[], seatrade:['boats','exchange'], firestick:['fire'], monuments:['storage','symbolism'], protocities:['agriculture'], religion:['monuments'], writing:['protocities'], empire:['states'], labour:[], scavenge:[], persist:['scavenge'], firewild:[], digging:[], bone:['acheulean'], nets:[], burial:[], grinding:[], music:['symbolism'], microliths:['hafting','symbolism'], medicine:['symbolism'], snowshoe:['tailored'],
    kayaks:['raft','tailored'], pottery:['fire'], irrigation:['agriculture'], paddy:['agriculture'], horses:[], navigation:['boats'], fortification:['storage'],
    fire:[], acheulean:[], raft:[], shore:[], shelter:['fire'], clothing:['fire'], levallois:['acheulean'], fishing:[], hafting:['levallois'],
    symbolism:[], projectile:['hafting'], tailored:['clothing'], boats:['raft','symbolism'], exchange:['symbolism'], dogs:[],
    storage:['exchange'], agriculture:[], cultivation:[], pastoralism:[], copper:['fire','exchange'], metallurgy:['copper','exchange','agriculture'], states:['protocities'], industry:['states','steam'] };
  const PRE_ANY = { storage:['grinding','nets'], raft:['fishing'], seatrade:['storage','fishing'], navigation:['agriculture','seatrade'], fishing:['shore'], states:['writing','metallurgy','religion'], writing:['religion','metallurgy'], empire:['horses','fortification'], pastoralism:['agriculture'], tailored:['symbolism'], agriculture:['storage','cultivation'], cultivation:['grinding','digging'] };
  if (typeof STATE_TECHS !== 'undefined') for (const T of STATE_TECHS) { // phase 2 skills (js/states-techs.js) /*states:techs*/
    if (TECHS.some(x => x.id === T.id)) continue;
    const { need, pre, rate, ...def } = T;
    const H = d => ({ has: k => has(d, k), lv: k => d.techs.level(k), techAge: k => techAge(d, k), farmDens: farmDens(d), t: S.t, dom: k => !!(d.dom && d.dom.has(k)), nb: k => (d.nbLv || {})[k] || 0 });
    TECHS.push(Object.assign(def, { req: d => need(d, H(d)) }, rate ? { rate: d => rate(d, H(d)) } : {})); // rate: invention under conditions (condRate)
    PRE[T.id] = pre.slice();
    if (T.any) PRE_ANY[T.id] = T.any.slice();
  }
  for (const def of TECHS) {
    const req = def.req;
    def.req = d => foreign(d) && !ManyKinds.fit(d,def.id) ? T('Unavailable with this body plan') : req(d);
  }
  const TECH = Object.fromEntries(TECHS.map(t => [t.id, t]));
  { const T = TECH.states, r0 = T.req; T.req = d => (typeof States !== 'undefined' && States.statesReq ? States.statesReq(d) : null) || r0(d); } /*states:statesreq*/ // statecraft is learned by living under a state
  // A group's culture: proficiency 0–1 in each skill. "Known" (for prerequisites) at ≥ 50%; benefits scale with proficiency.
  class Culture {
    constructor(src) { this.lv = {}; if (src instanceof Culture) Object.assign(this.lv, src.lv); else if (src) for (const k of src) this.lv[k] = 1; }
    has(k) { return (this.lv[k] || 0) >= 0.5; }
    level(k) { return this.lv[k] || 0; }
    add(k) { this.lv[k] = 1; }
    delete(k) { this.lv[k] = 0; }
    get size() { let n = 0; for (const k in this.lv) if (this.lv[k] >= 0.5) n++; return n; }
    *[Symbol.iterator]() { for (const k in this.lv) if (this.lv[k] >= 0.5) yield k; }
  }
  function inheritSkills(to, from, share) {
    for (const id in from.techs.lv) {
      const incoming = from.techs.level(id) * share;
      if (incoming >= 0.5 && !has(to, id)) to.techT[id] = from.techT?.[id] ?? S.t;
      to.techs.lv[id] = Math.max(to.techs.level(id), incoming);
    }
    if (from.know) to.know = Math.max(to.know || 0, from.know * share); // records travel with the people who keep them
  }
  /* Skills a people has lost, kept for the skill tree (ui.js, SkillFold.lostKnowledge): d.lost[id] = { t, why }, why one of
     idle (of little use where they live), small (too few people to pass it on), drift (fewer and fewer practised it), collapse
     (their states fell), climate (farming failed as glacial instability returned). The map is replaced, never edited in place (a
     daughter people starts with a copy); a record is dropped once the skill is held again. */
  function noteLoss(d, id, why) { d.lost = Object.assign({}, d.lost, { [id]: { t: S.t, why } }); }
  const lostCopy = d => d.lost ? Object.assign({}, d.lost) : undefined;
  function techAge(d, id) { return has(d, id) && Number.isFinite(d.techT?.[id]) ? Math.max(0, d.techT[id] - S.t) : 0; }
  /* Years of unbroken farming. techT resets when agriculture is lost and taken up again; saves without it count as long farmed.
     The Holocene ladder took generations: farming ~10.5 ka, towns ~9 ka, the first states ~5.5 ka, industry ~0.25 ka. Bought
     at once, the whole ladder fitted in ~5 kyr, so a ~10 kyr interglacial (the Eemian, 130–119.5 ka) ended with industry and over a
     billion people (interglacial playtest, 24 Nov 2026). Towns and state formation (states.js formation) wait for it; industry
     waits for recorded knowledge (d.know, see accrue). */
  const PROTO_FARM = 1500, STATE_FARM = 3000;
  function farmYears(d) { return has(d, 'agriculture') ? (Number.isFinite(d.techT?.agriculture) ? Math.max(0, d.techT.agriculture - S.t) : Infinity) : 0; }
  function addTech(d, id) { if (foreign(d) && !ManyKinds.fit(d,id)) return; d.techs.add(id); markKnown(d, id); }
  function markKnown(d, id) {
    (d.techT = d.techT || {})[id] = S.t; d.kDirty = true;
    if (id === 'agriculture' || id === 'pastoralism') domesticate(d, id === 'agriculture' ? 'crop' : 'animal');
  }

  // ---------------- state ----------------
  const S = {
    t: 1000000, tick: 0, climate: null,
    demes: [], lineages: [], events: [], intro: new Map(), D: new Map(), F: new Map(), rootSep: {},
    trackedId: null, EP: 0, CP: 0, nextDeme: 1, nextLin: 1, mode: { guided: false, thunderdome: false },
    Ssum: new Float32Array(N), cellCnt: new Uint8Array(N), cellSlot: new Int16Array(N * CELL_SLOTS), CELL_SLOTS,
    contact: new Float32Array(N), contactV: new Float32Array(N), scratch: new Float32Array(N), lab: new Int32Array(N), queue: new Int32Array(N),
    mega: new Float32Array(18).fill(1), megaArr: {}, gHist: [], carbon: null, bridges: {}, firstContact: new Set(), diseaseDone: new Set(),
    lastClimT: Infinity, lastGT: Infinity, lastStructT: Infinity, lastNameT: Infinity, lastAIT: Infinity, lastHistT: Infinity,
    firedEvents: new Set(), paused: false, ended: false, listeners: {},
    TRAITS, TRAIT_KEYS, TECHS, TECH, REGION_ADJ, SPLIT_D, ALLELES, ALLELE_KEYS, SOCIAL, capK: new Float32Array(N), alleleFirst: {}, archeFirst: {},
    pressure: new Float32Array(N * CELL_SLOTS), gameStock: new Float32Array(N).fill(1), clear: new Float32Array(N), pasture: new Float32Array(N), burn: new Float32Array(N),
    huntP: new Float32Array(N), places: [], scenario: '1ma', t0: 1000000,
  };

  S.niche = new Float32Array(N); // cells where differently specialised peoples share land (fades in step, like S.contact: CONTACT_HALF)
  function on(ev, fn) { (S.listeners[ev] = S.listeners[ev] || []).push(fn); }
  function emit(ev, data) { (S.listeners[ev] || []).forEach(f => f(data)); }

  const PING_ICON = { speciation:'🧬', extinction:'✝', contact:'🤝', disaster:'☠', ecology:'🦣', migration:'⛵', destiny:'★', genetic:'🧬', culture:'💡' };
  // who (optional): a deme the entry is about, or true when it concerns your people. e.mine / e.lin tag entries about
  // your people (the population you guide and its offshoots) and about your whole lineage, for chronicle filters and auto-pause.
  function log(type, text, lat, lon, important, icon, who) {
    const detail = icon && typeof icon === 'object' ? icon : null;
    const duplicateWindow = detail?.crisis ? 0 : 2000;
    for (let i = S.events.length - 1, n = 0; i >= 0 && n < 30; i--, n++) {
      const p = S.events[i];
      if (p.t - S.t > duplicateWindow) break;
      if (p.text === text) return;
    }
    const e = { t: S.t, type, text, lat, lon, important: !!important };
    if (detail) Object.assign(e, detail);
    else if (icon) e.icon = icon;
    const tr = S.trackedId != null ? deme(S.trackedId) : null;
    if (tr) {
      const ds = S.demes.filter(x => x.alive && x.name);
      e.mine = who === true || !!(who && who.pl) || text.startsWith('Your') || text.startsWith(T('Your')) || ds.some(x => x.pl && text.includes(x.name));
      e.lin = e.mine || !!(who && who.lineage === tr.lineage) || text.includes(linC(lin(tr.lineage))) || ds.some(x => x.lineage === tr.lineage && text.includes(x.name));
    }
    if (lat != null && (important || (!detail && icon) || detail?.ping)) emit('ping', { ...e, icon: e.icon || PING_ICON[type] || '•' });
    S.events.push(e);
    if (S.events.length > 600) S.events.shift();
    emit('event', e);
  }

  // ---------------- divergence matrix ----------------
  // pair keys ("lo,hi") index S.D, S.F and S.firstContact. They are looked up millions of times a game, so each pair's
  // string is built once and reused (ids are small integers; anything else falls back to building it)
  const KEYC = new Map();
  const key = (a, b) => {
    if (a > b) { const t = a; a = b; b = t; }
    if (!(a >= 0 && b < 4194304 && (a | 0) === a && (b | 0) === b)) return a < b ? a + ',' + b : b + ',' + a;
    const n = a * 4194304 + b;
    let k = KEYC.get(n);
    if (k === undefined) { if (KEYC.size > 400000) KEYC.clear(); k = a + ',' + b; KEYC.set(n, k); }
    return k;
  };
  // Two distances between every pair of demes:
  //  • D (S.D): accumulated genetic incompatibility (Dobzhansky–Muller), in units of 100 kyr of separation. It grows at the
  //    same rate whatever the population size (substitutions accumulate at the mutation rate, not faster in small groups),
  //    is pulled back by gene flow, and drives compatibility, Haldane's rule and speciation (SPLIT_D), so D·100 reads as kyr.
  //  • F (S.F): an Fst-like drift distance, 0–1. Grows by ~1/(2Ne) per generation in each population and saturates, so
  //    small isolates (Flores) drift apart fast without becoming incompatible any sooner. It drives how distinct two groups
  //    look in ancient DNA: group identity, merging, admixture-pulse and ghost detection, replacement waves (gdist).
  function getD(a, b) { return a === b ? 0 : (S.D.get(key(a, b)) || 0); }
  function setD(a, b, v) { if (a !== b) S.D.set(key(a, b), Math.max(0, v)); }
  function getF(a, b) { return a === b ? 0 : (S.F.get(key(a, b)) || 0); }
  function setF(a, b, v) { if (a !== b) S.F.set(key(a, b), clamp(v, 0, F_MAX)); }
  const F_MAX = 0.9, F_D = 2.5; // F_D: drift distance in D units (Fst 0.1 ≈ 25 kyr of separation between mid-sized populations)
  function gdist(a, b) { return getD(a, b) + F_D * getF(a, b); }
  // F for old saves and starting groups, which only have D: what drift between mid-sized populations gives over that time
  const fFromD = D => 0.3 * (1 - Math.exp(-D / 1.5));
  // a new deme `ch` taking over the divergence row of `src` (both distances), plus founder drift fAdd from everyone
  function copyRow(ch, src, dAdd, fAdd) {
    for (const x of S.demes) if (x.alive && sameClade(x,ch) && x !== ch && x !== src) { setD(ch.id, x.id, getD(src.id, x.id) + dAdd); setF(ch.id, x.id, 1 - (1 - getF(src.id, x.id)) * (1 - fAdd)); }
    setD(ch.id, src.id, dAdd); setF(ch.id, src.id, fAdd);
  }
  // A's row moves a share m of the way to B's (gene flow from B into A, mergers, hybrids)
  function blendRow(A, B, m, skip) {
    const D = S.D, F = S.F, ai = A.id, bi = B.id, u = 1 - m;
    for (const x of S.demes) {
      if (!sameClade(A,B) || !sameClade(A,x) || !x.alive || x === A || x === B || x === skip) continue;
      const xi = x.id;
      if (xi === ai || xi === bi) { setD(ai, xi, getD(ai, xi) * u + getD(bi, xi) * m); setF(ai, xi, getF(ai, xi) * u + getF(bi, xi) * m); continue; } // (two records sharing an id: keep the general path)
      const ka = key(ai, xi), kb = key(bi, xi);
      D.set(ka, Math.max(0, (D.get(ka) || 0) * u + (D.get(kb) || 0) * m));
      F.set(ka, clamp((F.get(ka) || 0) * u + (F.get(kb) || 0) * m, 0, F_MAX));
    }
  }

  // ---------------- lineages ----------------
  const LIN_COLORS = ['#38d9ff', '#ff5c8a', '#ffd23f', '#7cff6b', '#b18cff', '#ff8c42', '#3dffc5', '#ff4fd8', '#8fa8ff', '#e8ff4f', '#ff3b3b', '#4f7bff', '#c8ffb0', '#ffffff'];
  function newLineage(name, common, parent, region) {
    const L = { clade: parent?.clade || 'homo', id: S.nextLin++, name, common, parent: parent ? parent.id : null, born: S.t, died: null,
      color: LIN_COLORS[(S.nextLin - 2) % LIN_COLORS.length], region, rank: 1, hist: [], regions: new Set(), peak: 0,
      geneFlow: parent && parent.geneFlow !== undefined ? parent.geneFlow : 1,
      /* no lineage tendencies: a lineage's optima come only from its own traits and land (see optima). Daughter lineages used to
         draw random offsets to the brain, language, body, cold and childhood optima at each split, which then walked from split to
         split with no cause behind them; drift already moves the traits themselves (naturalSelection). Kept empty for old saves. */
      bias: {} };
    if (!parent) L.seedName = name; /* the name a starting lineage was founded with: evidence of its descent (descentLine) */
    S.lineages.push(L);
    return L;
  }
  const lin = id => S.lineages.find(l => l.id === id);
  // each people's own shade of its lineage colour, so sibling peoples of one lineage tell apart on the map and in lists
  // while the lineage stays recognisable. Shades stay near the lineage hue (±25°) and vary mostly in lightness and
  // saturation; each lineage's peoples take shades in the order they are first drawn (d.shade, kept in saves), and the
  // shade list is built farthest-point first (CIELAB), so the first dozen siblings are all clearly different.
  const SHADES = {};
  const toLab = ([r, g, b]) => {
    const f = c => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; r = f(r); g = f(g); b = f(b);
    const q = t => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
    const X = q((r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047), Y = q(r * 0.2126 + g * 0.7152 + b * 0.0722), Z = q((r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883);
    return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)];
  };
  function shadeList(base) {
    if (SHADES[base]) return SHADES[base];
    const n = parseInt(base.slice(1), 16), rgb0 = [n >> 16, (n >> 8) & 255, n & 255]; let [r, g, b] = rgb0.map(x => x / 255);
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l0 = (mx + mn) / 2, dd = mx - mn;
    let h = 0, sat = 0;
    if (dd) { sat = Math.min(1, dd / (1 - Math.abs(2 * l0 - 1))); h = mx === r ? ((g - b) / dd + 6) % 6 : mx === g ? (b - r) / dd + 2 : (r - g) / dd + 4; h /= 6; }
    const hsl = (h, s, l) => { const k = x => { const t = (x + h * 12) % 12, a = s * Math.min(l, 1 - l); return Math.round(255 * (l - a * Math.max(-1, Math.min(t - 3, 9 - t, 1)))); }; return [k(0), k(8), k(4)]; };
    const cand = [];
    for (const dh of dd ? [-0.07, -0.035, 0, 0.035, 0.07] : [0]) for (const l of [0.36, 0.46, 0.56, 0.66, 0.76]) for (const sf of [1, 0.6]) { const c = hsl((h + dh + 1) % 1, sat * sf, l); cand.push({ c, L: toLab(c) }); }
    const out = [{ c: rgb0, L: toLab(rgb0) }];
    while (out.length < 16) {
      let best = null, bd = -1;
      for (const c of cand) { let m = 1e9; for (const o of out) { const e = Math.hypot(o.L[0] - c.L[0], o.L[1] - c.L[1], o.L[2] - c.L[2]); if (e < m) m = e; } if (m > bd) { bd = m; best = c; } }
      out.push(best);
    }
    return (SHADES[base] = out.map(o => '#' + o.c.map(x => x.toString(16).padStart(2, '0')).join('')));
  }
  function demeColor(d) {
    if (d.customColor) return d.customColor;
    const L = lin(d.lineage); if (!L) return '#888888';
    if (d._col && d._col[0] === L.color + '/s') return d._col[1];
    if (d.shade == null || d.shadeLin !== L.id) { d.shade = L.shadeN = (L.shadeN || 0) + 1; d.shadeLin = L.id; }   // the first people drawn keeps the lineage's own colour
    const list = shadeList(L.color), hex = list[(d.shade - 1) % list.length];
    d._col = [L.color + '/s', hex];
    return hex;
  }
  const deme = id => S.demes.find(d => d.id === id);
  const alive = () => S.demes.filter(d => d.alive);

  // ---------------- demes ----------------
  function makeDeme(L, region, traits, techs, parent) {
    const d = {
      clade: L.clade || 'homo', id: S.nextDeme++, lineage: L.id, region, alive: true, born: S.t, died: null,
      dens: new Float32Array(N), K: new Float32Array(N), total: 0, cells: 0, r0: 0, r1: GH - 1, kr0: 0, kr1: -1,
      traits: Object.assign({}, traits), techs: new Culture(techs || []), anc: { [L.id]: 1 }, load: 0.02, introLoad: {}, introAnc: {},
      env: { meanT: 15, highAlt: 0, absLat: 10, open: 0.5, coast: 0, island: false, opt: {} },
      ai: Object.fromEntries(TRAIT_KEYS.map(k => [k, 0.5 + rnd()])), techBias: rnd(),
      EP: 0, CP: 0, policy: { disperse: 1, openness: 1 }, introTrait: {}, kDirty: true, lat: 0, lon: 0,
      lostTechs: 0, name: '', hue: rnd(), res: new Float32Array(N), techT: {},
      alleles: {}, alleleSrc: {}, social: 'promiscuous', socialT: S.t, arche: new Set(), archeEver: new Set(), seen: {}, maxElev: 0, m: null, dom: new Set(), domVer: 0, contacts: 0, nbLv: {},
    };
    if (parent?.kindTraits) ManyKinds.inherit(d,parent);
    fillTraits(d);
    S.demes.push(d);
    nameDeme(d);
    return d;
  }
  // the parts of the stature optimum set by other traits (shared with fillTraits, so a seed without a height starts near its own)
  const STAT_COLD = tr => -20 * Math.max(0, tr.cold - 0.12), STAT_ARB = tr => -20 * Math.max(0, tr.arboreal - 0.1), STAT_END = tr => 25 * Math.min(0, tr.endurance - 0.7);
  const statureOf = tr => Math.round(Bio.statureFor(tr.body) + STAT_COLD(tr) + STAT_ARB(tr) + STAT_END(tr));
  function fillTraits(d) { for (const k of TRAIT_KEYS) { if (d.traits[k] === undefined) d.traits[k] = k === 'stature' ? undefined : Bio.DEFAULTS[k]; /* older saves and seeds without a height: proportions from their own mass, cold physiology, climbing and endurance */ if (d.ai && d.ai[k] === undefined) d.ai[k] = 0.5 + rnd(); } if (d.traits.stature === undefined) d.traits.stature = statureOf(d.traits); }
  // Region centroids (for "Northern/Eastern…" sub-names)
  let REGION_C = null;
  function regionCentres() {
    const acc = Array.from({ length: 18 }, () => [0, 0, 0, 0]);
    for (let c = 0; c < N; c++) if (W.land0[c]) { const r = REG[c], lr = LON[c] * Math.PI / 180; acc[r][0] += LAT[c]; acc[r][1] += Math.cos(lr); acc[r][2] += Math.sin(lr); acc[r][3]++; }
    REGION_C = acc.map(x => x[3] ? [x[0] / x[3], Math.atan2(x[2], x[1]) * 180 / Math.PI] : [0, 0]);
  }
  function direction(d, isl) {
    if (!REGION_C) regionCentres();
    const [cl, co] = isl ? isl.c : REGION_C[d.region];
    let dl = d.lon - co; if (dl > 180) dl -= 360; if (dl < -180) dl += 360;
    const dy = d.lat - cl, dx = dl * Math.cos(d.lat * Math.PI / 180);
    if (Math.hypot(dx, dy) < (isl ? 0.8 : 3)) return 'Central';
    const ang = Math.atan2(dy, dx) * 180 / Math.PI;
    return ['Eastern', 'North-eastern', 'Northern', 'North-western', 'Western', 'South-western', 'Southern', 'South-eastern'][((Math.round(ang / 45) % 8) + 8) % 8];
  }
  // the player's people keep the regional part of their name once guided (d.nameFix: region and spot where it was fixed),
  // so it no longer drifts "East African → Southern → Central…" as the range centre moves; the live region is shown separately.
  // Lineage renames, ecotypes and the player's own name still apply. AI populations rename freely.
  function nameDeme(d) {
    if (foreign(d) && d.kindHome) { ManyKinds.name(d,lin(d.lineage).common); return; }
    const fx = d.nameFix;
    if (!fx) return nameDeme0(d);
    const r = d.region, la = d.lat, lo = d.lon;
    d.region = fx.r; d.lat = fx.lat; d.lon = fx.lon;
    try { nameDeme0(d); } finally { d.region = r; d.lat = la; d.lon = lo; }
  }
  function fixName(d) { if (d && !d.nameFix) d.nameFix = { r: d.region, lat: d.lat, lon: d.lon, isl: islandOf(d) }; }
  /* Named islands. A people most of whose members live on one of these, while it is an island, is named after it ("Sulawesi
     H. erectus", "H. erectus of northern Borneo") instead of its macro-region. The 1° grid's own landmasses cannot tell: diagonal
     cells bridge narrow straits, so on it Java, Britain, Sicily or Sri Lanka are part of Eurasia even at today's sea level. So each
     island is a set of boxes of cell centres [lat0, lat1, lon0, lon1] (inclusive; a cell two islands share goes to the one listed
     first, or is left out), with j: the sea level (m) below which a land bridge joins it to a continent and the regional name
     returns (none: never joined in the Pleistocene). Britain also stays joined while the Weald–Artois ridge stands (before ~450 ka).
     c: a point near the middle, for "northern …" directions. Joining depths are approximate sill depths. */
  const ISLANDS = [
    { n: 'Flores', c: [-8.6, 121.3], b: [[-9.9, -7.6, 120, 123.4]] }, /* east of the Sape Strait (isleCut) */
    { n: 'Sumbawa', c: [-8.6, 118], b: [[-9, -7.6, 116.8, 120]] }, /* not Sumba, to the south */
    { n: 'Lombok', c: [-8.6, 116.3], b: [[-9.9, -7.6, 116, 116.8]] },
    { n: 'Bali', c: [-8.4, 115.2], j: -40, b: [[-9.9, -7.6, 115, 116]] },
    { n: 'Java', c: [-7.3, 110], j: -40, b: [[-9, -6, 105, 115]] },
    { n: 'Sumatra', c: [-0.5, 101.5], j: -40, b: [[-6, -3, 101, 106], [-3, 1, 98, 105], [1, 6, 95, 99.9], [1, 2, 100, 103], [2, 3, 100, 101]] }, /* the Riau coast, not Johor */
    { n: 'Borneo', c: [0.5, 114], j: -40, b: [[-4.6, 4, 108.5, 119], [4, 7.6, 113, 119.6]] },
    { n: 'Sulawesi', c: [-2.2, 120.5], b: [[-6, 2, 119, 125.6]] },
    { n: 'Luzon', c: [16, 121], b: [[12, 19, 119, 124]] },
    { n: 'Mindanao', c: [7.6, 125], b: [[5, 9, 121, 127]] },
    { n: 'Timor', c: [-9.3, 125], b: [[-11, -8, 123, 127.6]] },
    { n: 'Seram', c: [-3.1, 129.5], b: [[-4, -2, 127.6, 131]] },
    { n: 'Halmahera', c: [1, 128], b: [[-1, 3, 127, 129]] },
    { n: 'New Guinea', c: [-5, 142], j: -12, b: [[-9, 0, 130.6, 148], [-11, -6, 146, 151]] }, /* Torres Strait */
    { n: 'Tasmania', c: [-42, 146.5], j: -50, b: [[-44, -40, 143.6, 149]] }, /* Bass Strait */
    { n: 'New Zealand', c: [-41, 174], b: [[-48, -34, 165, 179.6]] },
    { n: 'Sri Lanka', c: [7.8, 80.7], j: -10, b: [[5, 10, 80, 82.6]] }, /* Palk Strait */
    { n: 'Taiwan', c: [23.7, 121], j: -60, b: [[21.6, 25.6, 119.9, 122.6]] },
    { n: 'Hainan', c: [19.2, 109.7], j: -40, b: [[18, 20.2, 108, 111.6]] },
    { n: 'Kyushu', c: [32.5, 131], b: [[31, 34, 129, 132]] },
    { n: 'Shikoku', c: [33.7, 133.5], b: [[33, 34, 132, 135]] },
    { n: 'Honshu', c: [36.5, 138.5], b: [[34, 41, 130, 142.6], [33, 34, 135.2, 141]] }, /* with the Kii peninsula */ /* joined Kyushu and Shikoku at lowstands, never Korea */
    { n: 'Hokkaido', c: [43.5, 142.8], j: -50, b: [[41, 46, 139.6, 146]] }, /* La Pérouse Strait, to Sakhalin */
    { n: 'Sakhalin', c: [50, 142.8], j: -15, b: [[46, 54.6, 142, 145]] }, /* Tatar Strait */
    { n: 'Britain', adj: 'British', c: [53, -1.5], j: -40, b: [[55, 59, -8, 2], [51, 55, -5.6, 2], [49.8, 51, -6, 1]] }, /* Doggerland */
    { n: 'Ireland', adj: 'Irish', c: [53.3, -8], b: [[51, 55, -11, -5.4]] },
    { n: 'Iceland', adj: 'Icelandic', c: [64.8, -18.5], b: [[63, 67, -25, -13]] },
    { n: 'Sicily', adj: 'Sicilian', c: [37.5, 14], j: -80, b: [[36, 38.4, 12, 15.6]] }, /* the Catania cell, shared with the tip of Calabria */ /* Strait of Messina */
    { n: 'Sardinia', adj: 'Sardinian', c: [40, 9], b: [[38, 41, 8, 10]] },
    { n: 'Corsica', adj: 'Corsican', c: [42.1, 9.1], b: [[41, 43.2, 8.4, 10]] },
    { n: 'Majorca', c: [39.6, 3], b: [[39, 40, 2, 4]] },
    { n: 'Crete', adj: 'Cretan', c: [35.2, 24.9], b: [[34, 36, 23, 26.6]] },
    { n: 'Cyprus', adj: 'Cypriot', c: [35, 33.2], b: [[34, 36, 32, 34.6]] },
    { n: 'Madagascar', c: [-19, 46.7], b: [[-26, -12, 43, 51]] },
    { n: 'Cuba', adj: 'Cuban', c: [21.8, -79.5], b: [[20, 23.6, -85, -74], [19, 20, -78.6, -74.6]] },
    { n: 'Hispaniola', c: [19, -71], b: [[17.5, 20, -74.6, -68.3]] },
    { n: 'Newfoundland', c: [48.5, -56], j: -60, b: [[46.5, 51, -59.6, -52.5]] }, /* Strait of Belle Isle */
  ];
  let ISLE_CELL = null; // cell → index into ISLANDS, or -1
  function isleCells() {
    if (ISLE_CELL && ISLE_CELL.length === N) return ISLE_CELL;
    ISLE_CELL = new Int16Array(N).fill(-1);
    ISLANDS.forEach((isl, i) => {
      for (let c = 0; c < N; c++) if (ISLE_CELL[c] < 0 && isl.b.some(([a, b, x, y]) => LAT[c] >= a && LAT[c] <= b && LON[c] >= x && LON[c] <= y)) ISLE_CELL[c] = i;
    });
    return ISLE_CELL;
  }
  const isleJoined = isl => (isl.j !== undefined && (S.climate ? S.climate.sl : 0) < isl.j) || (isl.n === 'Britain' && W.doverRidge);
  // index into ISLANDS of the island most of a people lives on, or -1
  function islandOf(d) {
    if (!d || !d.total || !d.dens) return -1;
    const IC = isleCells(), pop = new Float64Array(ISLANDS.length);
    let n = 0;
    for (let q = RS[Math.max(0, d.r0)]; q < RS[Math.min(GH, d.r1 + 1)]; q++) {
      const c = W.landIdx[q], v = d.dens[c]; if (!(v > 0)) continue;
      n += v; if (IC[c] >= 0) pop[IC[c]] += v;
    }
    let best = -1, bp = 0;
    for (let i = 0; i < pop.length; i++) if (pop[i] > bp && !isleJoined(ISLANDS[i])) { bp = pop[i]; best = i; }
    return bp > 0.5 * n ? best : -1;
  }
  function islePhrase(dir, isl) { const dw = dir.toLowerCase(); return (dw === 'central' ? 'central' : dw) + ' ' + isl.n; }
  function nameDeme0(d) {
    const L = lin(d.lineage);
    const E = d.ecotype && ECOTYPES[d.ecotype];
    const ii = d.nameFix && 'isl' in d.nameFix ? d.nameFix.isl : islandOf(d), isl = ISLANDS[ii];
    const place = isl ? (isl.adj || isl.n) : REGION_ADJ[d.region];
    const common = (E ? E.adj + ' ' : '') + (L ? L.common : 'hominins'); // ecotypes: "Highland Denisovans of …"
    let base = E ? E.adj + ' ' + place + ' ' + (L ? L.common : 'hominins') : place + ' ' + common;
    if (isl && L && L.common.includes(isl.n)) base = common; // "Sulawesi hominins" on Sulawesi, not "Sulawesi Sulawesi hominins"
    if (d.hybridOf && !(L && L.hybrid)) { const A2 = lin(d.hybridOf[0]), B2 = lin(d.hybridOf[1]); if (A2 && B2) base = place + ' ' + A2.common.replace(/ (folk|people)$/, '') + '–' + B2.common.replace(/ (folk|people)$/, '') + ' hybrids'; }
    d.baseName = base;
    // the English name (d.nameEn) drives all comparisons; d.name is what the player reads (localised)
    const cur = d.nameEn || d.name;
    const others = S.demes.filter(x => x.alive && x !== d && (x.baseName === base || (x.nameFix && (x.nameEn || x.name) === base))); /* also avoid a fixed name */
    let form = 'base', dirW = null, dirName = null;
    if (others.length) {
      // siblings in the same region: distinguish by where they live, then by a local place name
      const used = new Set(others.map(x => x.nameEn || x.name));
      dirW = direction(d, isl);
      dirName = common + ' of ' + (isl ? islePhrase(dirW, isl) : regionPhrase(dirW, d.region));
      if (cur === dirName && !used.has(cur)) form = 'dir';
      else if (cur && d.tag && cur === base + ' of ' + d.tag && !used.has(cur)) form = 'tag'; // stable
      else if (!used.has(dirName)) form = 'dir';
      else { if (!d.tag) d.tag = uniquePlace(d.region, d); form = 'tag'; }
    }
    d.nameEn = form === 'base' ? base : form === 'dir' ? dirName : base + ' of ' + d.tag;
    d.name = isZh() ? zhDemeName(d, form, L, dirW, isl) : d.nameEn;
    // short map label: the regional adjective is dropped only where a place name already locates the group, and the
    // genus is abbreviated (H. erectus of southern Sunda, Dragon Men of southern Siberia, Neanderthals of Kaora)
    const abbr = n => n.replace(/\bHomo /g, 'H. ');
    if (isZh()) d.label = form === 'tag' ? T('{common} of {place}', { common: ecoC(d, L ? linC(L) : T('hominins')), place: PN(d.tag) }) : d.name;
    else d.label = abbr(form === 'tag' ? common + ' of ' + d.tag : d.nameEn);
    // every people but the one you guide also goes by a short name of its own, from its language (js/lang.js):
    // "Aruk (Highland East Asian Denisovans)", so chronicle entries about sibling groups can be told apart. The full
    // scientific-regional name stays in d.sci (tooltips). Your own people keep their ethnonym when you take them on (the
    // chronicle, state lists and kin already know them by it: "Ūkuhi" used to turn into "Neanderthals of south-eastern Europe"
    // in the panel only); its regional part is then fixed (nameFix). A people first guided before it had an ethnonym gets none.
    d.sci = d.name;
    if (!d.customName) {
      if (!d.ethno && d.total > 0 && d.id !== S.trackedId) d.ethno = ethnonym(d); /* once it has land (and so a place for its language) */
      if (d.ethno) {
        const sub = isZh() ? zhDemeName(d, 'base', L, dirW, isl) : base;
        d.name = T('{ethno} ({sci})', { ethno: PN(d.ethno), sci: sub });
        d.label = isZh() ? PN(d.ethno) + '·' + (L ? linC(L) : T('hominins')) : d.ethno + ' (' + abbr(L ? L.common : 'hominins') + ')';
      }
    }
    if (d.customName) { d.name = d.customName; d.label = d.customName; } // the player's own name for their people
  }
  // a short ethnonym, distinct from every living people's (generated by the group's own language when there is one)
  function ethnonym(d) {
    const plain = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    const others = S.demes.filter(x => x.alive && x !== d && x.ethno);
    const used = new Set(others.map(x => plain(x.ethno)));
    const kin = others.filter(x => x.lineage === d.lineage).map(x => plain(x.ethno));
    /* letters shared at the start and the end with the most similar sibling: kindred languages share their "people"
       affix (A-…-pa), so plain ethnonyms of one lineage tend to rhyme */
    const alike = p => { let m = 0; for (const q of kin) { let a = 0, b = 0; while (a < p.length && p[a] === q[a]) a++; while (b < p.length && p[p.length - 1 - b] === q[q.length - 1 - b]) b++; m = Math.max(m, a + b); } return m; };
    const KINDS = ['people', 'place', 'people', 'person', 'place', 'people', 'place', 'person', 'people', 'place', 'place', 'people'];
    let best = null, bs = -Infinity;
    for (const kind of KINDS) {
      let n = null;
      try { n = typeof Lang !== 'undefined' && Lang.name ? Lang.name(d, kind) : null; } catch (e) { n = null; }
      if (!n) n = Bio.placeName(d.region, rnd);
      if (!n) continue;
      const p = plain(n);
      if (used.has(p)) continue;
      /* short but not too short, and unlike its siblings' names, so kin are easy to tell apart */
      const sc = -Math.abs(p.length - 5.5) - (p.length < 4 ? 3 : 0) - 1.2 * alike(p);
      if (sc > bs) { bs = sc; best = n; }
      if (bs > -1.5) break;
    }
    return best;
  }
  // Chinese deme names: same structure as the English ones, in Chinese word order
  // ecotype prefix for localised names; the keys ('Highland {common}', …) are in lang-zh-ecotype.js
  const ecoC = (d, c) => d.ecotype && ECOTYPES[d.ecotype] ? T(ECOTYPES[d.ecotype].adj + ' {common}', { common: c }) : c;
  function zhDemeName(d, form, L, dirW, isl) {
    const region = isl ? T(isl.n) : T(REGION_ADJ[d.region]), c = ecoC(d, L ? linC(L) : T('hominins'));
    let base = isl && L && L.common.includes(isl.n) ? c : T('{region} {common}', { region, common: c });
    if (d.hybridOf && !(L && L.hybrid)) { const A2 = lin(d.hybridOf[0]), B2 = lin(d.hybridOf[1]); if (A2 && B2) base = T('{region} {a}–{b} hybrids', { region, a: linC(A2), b: linC(B2) }); }
    if (form === 'dir') return T('{common} of {place}', { common: c, place: isl ? T(dirW.toLowerCase() + ' {noun}', { noun: T(isl.n) }) : zhRegionPhrase(dirW, d.region) });
    if (form === 'tag') return T('{base} of {place}', { base, place: PN(d.tag) });
    return base;
  }
  function zhRegionPhrase(dir, r) {
    const nounEn = REGION_NOUN[r], noun = nounEn.replace(/^the /, ''), nounL = T(nounEn);
    const dw = dir.toLowerCase();
    if (dw === 'central') return noun.startsWith('Central') ? T('the heart of {noun}', { noun: nounL }) : T('central {noun}', { noun: nounL });
    const first = noun.split(' ')[0].toLowerCase().replace(/ern$/, '');
    const parts = dw.split('-').map(p => p.replace(/ern$/, ''));
    // dynamic keys ('the far south of {noun}', 'north-western {noun}'…) are all listed in lang-zh-sim.js
    const farKey = 'the far ' + dw.replace(/ern/g, '') + ' of {noun}', dirKey = dw + ' {noun}';
    if (noun.includes(' ') && parts.includes(first)) return T(farKey, { noun: T(noun.split(' ').slice(1).join(' ')) });
    return T(dirKey, { noun: nounL });
  }
  // localised lineage names for display. L.common / L.name stay English in the data (they are compared and saved).
  const GREEK_SUF = /^(.*) ([βγδεζηθικλμ])$/;
  function locCommon(c) {
    if (!c || !isZh()) return c;
    let m;
    if ((m = c.match(GREEK_SUF))) return locCommon(m[1]) + ' ' + m[2];
    if ((m = c.match(/^People of (.+)$/))) return T('People of {place}', { place: PN(m[1]) });
    return T(c);
  }
  function locSci(n) {
    if (!n || !isZh()) return n;
    if (n.includes(' × ')) return n.split(' × ').map(locSci).join(' × ');
    let m;
    if ((m = n.match(/^(.*) \((.*)\)$/))) { const p = (POOLS[m[1]] || []).find(x => x.replace(/ (folk|people|hominins)$/, '') === m[2]); return T('{name} ({sub})', { name: locSci(m[1]), sub: p ? locCommon(p) : PN(m[2]) }); }
    if ((m = n.match(GREEK_SUF))) return locSci(m[1]) + ' ' + m[2];
    return T(n); // Latin binomials (H. erectus…) have no entry and stay Latin
  }
  const linC = L => L ? locCommon(L.common) : T('another lineage');
  const linN = L => L ? locSci(L.name) : '';
  const REGION_NOUN = ['southern Africa', 'East Africa', 'Central Africa', 'North Africa', 'Arabia', 'the Levant', 'Europe', 'Central Asia', 'Siberia',
    'South Asia', 'East Asia', 'Sunda', 'Wallacea', 'Sahul', 'North America', 'South America', 'Oceania', 'Antarctica'];
  function regionPhrase(dir, r) {
    let noun = REGION_NOUN[r], the = '';
    if (noun.startsWith('the ')) { the = 'the '; noun = noun.slice(4); }
    const dw = dir.toLowerCase();
    if (dw === 'central') return noun.startsWith('Central') ? 'the heart of ' + noun : 'central ' + noun;
    const first = noun.split(' ')[0].toLowerCase().replace(/ern$/, '');
    const parts = dw.split('-').map(p => p.replace(/ern$/, ''));
    // "southern" + "southern Africa" → "the far south of Africa"
    if (noun.includes(' ') && parts.includes(first)) return 'the far ' + dw.replace(/ern/g, '') + ' of ' + noun.split(' ').slice(1).join(' ');
    return the + dw + ' ' + noun;
  }
  const usedPlaceNames = new Set();
  // names come from the evolving language of the people who live there (js/lang.js), or regional syllables without it
  const genName = (region, d) => (typeof Lang !== 'undefined' && Lang.placeName) ? Lang.placeName(region, rnd, d) : Bio.placeName(region, rnd);
  function uniquePlace(region, d) {
    for (let i = 0; i < 25; i++) { const n = genName(region, d); if (n && !usedPlaceNames.has(n)) { usedPlaceNames.add(n); return n; } }
    return genName(region, d) || Bio.placeName(region, rnd);
  }
  /* effective population size. Breeders this generation: census × the mating system's share of parents (neF); Ne is their
     harmonic mean over ~10 generations (d.neH, so a past crash keeps counting), times a metapopulation factor for a people
     spread thin in bands that often die out and are refounded from neighbours (Whitlock & Barton 1997; ~0.1–0.3: wider
     exchange networks and larger, settled societies keep more of it). That loss needs many demes: a people held in a
     compact range (full at ~3 cells, Flores; ~half at ~30, Luzon; none from ~300) is closer to one deme and keeps up to +0.15 more, so
     an island of ~1,000 foragers has Ne ~100–150, not the floor of 30 (Ne/N ~0.1–0.3; Frankham 1995) */
  function neInst(d) { return Math.max(10, d.total * SOCIAL[d.social].neF * (d.m ? d.m.neF : 1)); }
  function neMeta(d) {
    const lv = k => d.techs.level(k), compact = clamp((2.5 - Math.log10(Math.max(1, d.cells || 1000))) / 2, 0, 1);
    return clamp(0.1 + 0.15 * compact + 0.1 * lv('exchange') + 0.05 * lv('agriculture') + 0.05 * lv('states'), 0.1, 0.3);
  }
  function neTick(d, dt) {
    const ni = neInst(d), w = 1 - Math.exp(-dt / (10 * genTime(d)));
    d.neH = d.neH > 0 && isFinite(d.neH) ? 1 / (1 / d.neH + (1 / ni - 1 / d.neH) * w) : ni;
  }
  function Ne(d) { return Math.max(30, (d.neH > 0 ? d.neH : neInst(d)) * neMeta(d)); }
  function genTime(d) { const g = lifeCached(d).gen; return g > 5 && Number.isFinite(g) ? g : 25; } /* mean age of mothers at birth, from the life table */
  /* Immune (MHC/HLA) diversity and population history. HLA loci are the most polymorphic in the genome, kept so by balancing
     (heterozygote and rare-allele) selection, but a founding group carries only a sample of the alleles: allelic richness falls
     steeply below a few hundred founders while heterozygosity falls less (Nei, Maruyama & Chakraborty 1975). Native Americans
     and Polynesians carry far fewer HLA alleles than Africans or Eurasians (Black 1992, Science 258:1739; Parham & Ohta 1996), and
     long-isolated small populations lose more to drift. mhc_child = mhc_parent x (1 - K/(n + N0)) for n effective founders:
     ~150 lose ~25%, ~300 ~15%, ~1,000 ~5%, thousands almost nothing. Gene flow brings alleles back (mhcUnion); new ones also arise
     (gene conversion made many new HLA-B alleles in South America, Watkins et al. 1992), here through the optimum, slowly. */
  const MHC_K = 60, MHC_N0 = 90, MHC_MAXLOSS = 0.5, MHC_NE = 0.15;
  function mhcFounder(d, n) {
    const loss = Math.min(MHC_MAXLOSS, MHC_K / (Math.max(1, n) + MHC_N0));
    d.traits.mhc = clamp(d.traits.mhc * (1 - loss), 0, 1);
    if (loss > 0.03) d.mhcFnd = { n: Math.round(n), t: S.t, loss }; /* shown in the Ecology tab (optional field: absent in older saves) */
    return loss;
  }
  /* a small effective population loses alleles to drift faster than balancing selection restores them: up to -0.15 at Ne 10 or less */
  const mhcSmallNe = d => MHC_NE * clamp(Math.log10(1000 / Ne(d)) / 2, 0, 1) /* Ne is now a long-term, metapopulation-scaled value (demography rework): 1,000 ~ old 3,000 */;
  /* migrants bring new alleles: richness moves towards the richer side faster than blending (bounded at 2x the migrant share),
     and poorer migrants dilute frequencies without removing alleles (half the blending loss) */
  const mhcUnion = (ta, tb, m) => tb > ta ? ta + (tb - ta) * Math.min(1, 2 * m) : ta + (tb - ta) * m * 0.5;
  /* how far mhc falls this step towards its optimum o: relaxed selection (above the size-free optimum o0) is slow (SLOW_DOWN, x0.2),
     erosion by drift in a small population (between o0 and o) is not slowed */
  function mhcFall(o, v, eNe) { const o0 = o + eNe; return -(0.2 * Math.max(0, v - o0) + Math.max(0, Math.min(v, o0) - o)); }
  function intel(d) { return clamp((d.traits.brain - 500) / 1000, 0, 1); }
  // passive spread across water. Long ocean hops need outriggers and sail (navigation) plus regular sea lanes (maritime
  // trade); for AI peoples they are also held to the Lapita era (~3,200 BP on), which players can break
  const OCEAN_T = 3200, MADA_T = 1600;
  function seaRange(d) { const craft = boatRange(d); return foreign(d) ? Math.max(craft, ManyKinds.crossing(d)) : craft; }
  function boatRange(d) { return d.techs.level('navigation') >= 0.5 ? (d.id !== S.trackedId && (S.t > OCEAN_T || !has(d, 'seatrade')) ? 3.05 : 5.2) : has(d, 'boats') ? 3.05 : has(d, 'raft') ? 2.05 : 1.45; }
  // Sahul (the land joined at the lowest sea level) lay out of sight of Wallacea: drifting rafts never reached it, only
  // planned voyages in sea-going boats. Madagascar was settled by Austronesian sailors on the Indian Ocean trade routes
  // (~1,500–1,000 BP): AI peoples reach it only with navigation and maritime trade, and not before ~1,600 BP.
  let SAHUL = null, MADA = null;
  function seaMasks() {
    if (SAHUL) return;
    SAHUL = new Uint8Array(N); MADA = new Uint8Array(N);
    const S2 = W.SUB * W.SUB, k = Math.ceil(0.3 * S2) - 1, low = c => W.cellH[c * S2 + k] > -135;
    let s0 = -1, bd = 1e9;
    for (let c = 0; c < N; c++) if (low(c)) { const e = (LAT[c] + 25) * (LAT[c] + 25) + (LON[c] - 134) * (LON[c] - 134); if (e < bd) { bd = e; s0 = c; } }
    const q = [s0]; SAHUL[s0] = 1;
    while (q.length) {
      const c = q.pop(), cy = (c / GW) | 0, cx = c - cy * GW;
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
        const yy = cy + oy; if ((!ox && !oy) || yy < 0 || yy >= GH) continue;
        const j = yy * GW + (cx + ox + GW) % GW; if (!SAHUL[j] && low(j)) { SAHUL[j] = 1; q.push(j); }
      }
    }
    for (let c = 0; c < N; c++) if (LAT[c] < -11.5 && LAT[c] > -26 && LON[c] > 43 && LON[c] < 51) MADA[c] = 1;
  }
  // which of these crossings a people cannot make: 1 = into Sahul (needs boats), 2 = into Madagascar (AI calibration)
  function seaGate(d) {
    if (foreign(d) && ManyKinds.crossing(d) > 2) return 0;
    seaMasks();
    return (has(d, 'boats') ? 0 : 1) | (d.id !== S.trackedId && (S.t > MADA_T || !has(d, 'navigation') || !has(d, 'seatrade')) ? 2 : 0);
  }
  const seaBlocked = (g, c, j) => ((g & 1) && SAHUL[j] && !SAHUL[c]) || ((g & 2) && MADA[j] && !MADA[c]);

  // Initial Beringian dispersal needs a viable wintering party. Ordinary
  // diffusion otherwise sends fractions of people across at every low stand.
  // The late-glacial increase is a scenario calibration, not a dated event.
  // White Sands records people well south of the ice by 23–21 ka (USGS FS 2025-3046).
  const beringSide = new Uint8Array(N), beringCamps = [];
  function prepareBering() {
    if (beringCamps.length) return;
    for (let c = 0; c < N; c++) {
      const lat = LAT[c], lon = LON[c];
      if (lat < 48 || (lon > -125 && lon < 150)) continue;
      beringSide[c] = REG[c] === 14 ? 2 : 1;
      if (beringSide[c] === 1 && lat >= 53 && lat < 72 && (lon < 0 || lon > 170)) beringCamps.push(c);
    }
  }
  function beringOpen(d) {
    return S.t <= 11700 || S.bridgeLog.Beringia?.settled != null || S.t >= (d.beringUntil ?? Infinity);
  }
  function beringEquipped(d) {
    const winter = has(d, 'tailored') || d.traits.fur >= 0.65 || d.traits.torpor >= 0.6;
    const supplied = has(d, 'projectile') || has(d, 'storage') || has(d, 'kayaks');
    return winter && supplied;
  }
  function beringRouteMask(d) {
    prepareBering();
    return beringOpen(d) || beringEquipped(d) ? null : new Uint8Array(N);
  }
  function beringAccess(d, dt) {
    if (beringOpen(d)) return true;
    if (!beringEquipped(d) || d.r0 > 37 || d.r1 < 18) return false;
    let nearby = 0;
    for (const c of beringCamps) if (W.land[c]) nearby += d.dens[c];
    if (nearby < 25) return false;
    const late = clamp((35000 - S.t) / 12000, 0, 1);
    const perYear = 1 / 12000000 + late * late / 900;
    if (rnd() >= -Math.expm1(-dt * perYear * Math.min(1, nearby / 150))) return false;
    d.beringUntil = S.t - 2500; // enough time for a succession of small bands to cross
    return true;
  }

  // ---------------- carrying capacity ----------------
  const OPEN = new Set([B.SAVANNA, B.TGRASS, B.STEPPE, B.XERIC, B.MEDIT]);
  const OPENA = new Uint8Array(16); for (const b of OPEN) OPENA[b] = 1;
  const FORA = new Uint8Array(16), DESA = new Uint8Array(16); for (const b of Bio.FOREST) FORA[b] = 1; for (const b of Bio.DESERT) DESA[b] = 1; // Bio.FOREST / Bio.DESERT as lookup tables for the per-cell loops
  const SIG = new Float32Array(401); for (let i = 0; i <= 400; i++) SIG[i] = 1 / (1 + Math.exp(-((i - 200) / 10) / 2.2));
  // native copper sources (for 'copper'): rugged uplands above ~700 m, plus the Keweenaw–Lake Superior copper of the Old Copper Complex
  let ORE = null;
  const oreAt = c => { if (!ORE) { ORE = new Uint8Array(N); for (let i = 0; i < N; i++) ORE[i] = W.elev[i] > 700 || (LAT[i] >= 44 && LAT[i] <= 49 && LON[i] >= -93 && LON[i] <= -84) ? 1 : 0; } return ORE[c]; };
  const KX = new WeakMap(); /*legible:kx*/ // last computeK's per-people constants (never saved)
  // full = true: whole-globe capacity into S.capK (for the habitability map), no side effects
  /* foraging efficiency (0.12–1.15): the share of a Holocene forager's return rates that a people's kit and know-how
     achieve. Lower Palaeolithic toolmakers without fire or projectiles got far less from the same land than Mesolithic
     or recent foragers with nets, bows, grindstones, stores and exchange partners, so Pleistocene densities stay far
     below ethnographic ones (palaeodemographic estimates: ~0.3–1 million people at 200 ka, a few million by 10 ka). */
  const FE_TECH = { scavenge: 0.03, persist: 0.02, firewild: 0.02, digging: 0.04, acheulean: 0.03, fire: 0.1, levallois: 0.05, hafting: 0.06, bone: 0.03,
    fishing: 0.04, labour: 0.05, grinding: 0.06, nets: 0.07, projectile: 0.12, symbolism: 0.04, exchange: 0.07, microliths: 0.08, firestick: 0.03,
    storage: 0.06, dogs: 0.03, pottery: 0.03 };
  const ISLE_REL = 8, ISLE_A0 = 15000, ISLE_A1 = 200000; // ecological release: up to ×9 capacity on islands ≤ 15,000 km² without big carnivores, fading out by 200,000 km²
  const FE_BASE = 0.5, FE_SPAN = 0.5 / 1.06, FE_SCALE = 0.45, IND_K = 1.6, IND_SPILL = 0.4; // FE_SPAN: the full kit (weights summing to 1.06) reaches ~1; IND_K: industrial capacity gain on fields (×2.6 at full industry on firmly governed land; IND_SPILL of it beyond a state's grip). The rest of the modern gain comes from states' institutions (States.kfarm, kmed)
  /* Early-hominin densities (recalibrated): with a 0.3 no-tool floor and skill rising steeply with brain size, early Homo erectus lived at
     ~0.1 per 100 km², far below palaeodemographic estimates (~1 per 100 km² for Pleistocene foragers). The floor is now 0.5 (a full kit
     still doubles capacity), skill below the modern level sits 40% closer to it, and foragers get ×FOR_LIFT, fading out with farming, so
     farmers and states are unchanged. Each people keeps d.kLift (its capacity relative to the old calibration): cultural transmission
     (tradition points, the Tasmanian effect) divides it back out, so the pace of culture stays as tuned while numbers and genetic Ne rise. */
  const FOR_LIFT = 2, FE_BASE0 = 0.3, FE_SPAN0 = 0.7 / 1.06, SKILL_PULL = 0.4;
  function forageEff(d, old) {
    let e = 0; const lv = d.techs.lv;
    for (const k in FE_TECH) { const l = lv[k]; if (l > 0) e += FE_TECH[k] * Math.min(1, l); }
    return Math.max(Math.min(1.15, old ? FE_BASE0 + FE_SPAN0 * e : FE_BASE + FE_SPAN * e), d.techs.level('agriculture')); /* farmers have the full Holocene kit or do not need it */
  }
  function computeK(d, full, sub) { // sub: full mode over these land cells only (hover previews)
    if (marine(d)) return KindOcean.compute(d,W,full ? S.capK : null);
    const tr = d.traits, K = full ? S.capK : d.K;
    const it = intel(d);
    const m = d.m || (d.m = Bio.mods(d));
    const fire = has(d, 'fire');
    const L_ = k => d.techs.level(k);
    const coldLimit = 9 - 10 * tr.cold - 6 * tr.fur - 3 * tr.cave - 4 * L_('fire') - 5 * L_('clothing') - 9 * L_('tailored') - 3 * tr.fat - 1.5 * (d.alleles.edar || 0)
      - 3 * L_('shelter') - (tr.body - 55) * 0.12 - 5 * (Bio.build(tr) - Bio.BUILD_REF) - m.coldLim - 4 * tr.torpor; // stocky builds keep heat (Allen's rule) // torpor: sleep through the worst cold (fantasy)
    const c = tr.carnivory, h = tr.herbivory, oblC = c >= 0.75, oblH = h >= 0.75;
    const hunt = oblH ? 0.2 : 1; // obligate herbivores barely hunt
    const lv = k => d.techs.level(k);
    // general foraging skill (food-specific techniques live in foodAccess)
    const skill = 0.35 + 0.45 * it + 0.25 * tr.language + 0.05 * lv('acheulean') + 0.06 * lv('levallois') + 0.04 * lv('bone') + 0.05 * lv('microliths')
      + 0.06 * lv('symbolism') + 0.07 * lv('exchange') + 0.12 * lv('storage') * (hasCereal(d) ? 1.4 : 1); // cereals store well, tubers do not
    // energetics: people supported ∝ food energy ÷ daily need (body, brain, children, big males)
    const reference = Bio.demand(tr, d.social, d.social === 'cooperative');
    const dem = foreign(d) ? ManyKinds.demand(d, reference) : reference;
    d.demand = dem;
    const demF = Bio.DEMAND_REF / dem.total;
    // the expensive-tissue trade-off: big brains need a high-quality (cooked, meaty, honeyed) diet
    const Qd = d.env.q || 0.7;
    const brainLim = 300 + 1250 * Qd;
    const brainCost = tr.brain > brainLim ? clamp(1 - (tr.brain - brainLim) / 900, 0.3, 1) : 1;
    const acc = foodAccess(d);
    const monCells = monumentCells(d);
    const dietAcc = full ? null : (d.dietAcc = new Float64Array(Bio.FOODS.length));
    const fo = new Float64Array(Bio.FOODS.length);
    const soc = tr.sociality, agg = tr.aggression;
    const social = 1 - 0.12 * agg - 0.25 * Math.max(0, soc * agg - 0.25) - 0.06 * tr.longevity; // internal violence, crowding, elders to feed
    const skillC = skill < 1 ? skill + (1 - skill) * SKILL_PULL : skill, lift = 1 + (FOR_LIFT - 1) * (1 - lv('agriculture'));
    const feN = forageEff(d), kLift = feN / forageEff(d, true) * (skillC / skill) * lift;
    if (!full) d.kLift = kLift;
    const mult = FE_SCALE * feN * skillC * lift * demF * brainCost * social * m.k * (1 - clamp(d.load * 1.6, 0, 0.5));
    const ag = has(d, 'agriculture'), past = has(d, 'pastoralism');
    let civ = 1;
    if (has(d, 'metallurgy')) civ *= 1.4 * m.metal; // smelting & bronze (native copper adds no capacity)
    if (has(d, 'iron')) civ *= 1.15 * m.metal;      // bloomery iron: cheap ploughshares and sickles (bronze × iron ≈ the old ×1.6 for one metal node)
    if (has(d, 'states')) civ *= typeof States !== 'undefined' ? 1.6 : 3; /*states:kciv*/ // with polities, most of the gain comes from being governed (States.kmul)
    /* fossil energy and fertiliser, phased in over ~150 years. It multiplies the food from fields and herds only (in the farming block
       below), not wild food: an industrial people whose farming fails (a glacial onset) falls back to what foraging feeds */
    const indF = has(d, 'industry') ? 1 + IND_K * d.techs.level('industry') * clamp(techAge(d, 'industry') / 150, 0.15, 1) : 1;
    civ *= 1 + 0.3 * lv('empire');
    const protoF = 1 + 0.25 * lv('protocities');
    const endu = tr.endurance * (1 - 0.8 * tr.fur) * (1 - 0.2 * tr.fat); // fur blocks sweat cooling; fat costs efficiency in the heat (wide hips do not: Warrener et al. 2015)
    const persF = 1 + 0.12 * lv('persist') * clamp(endu / 0.57, 0.4, 1.4), forF = m.forest * (1 - 0.05 * lv('persist')); // persistence hunting: open country pays, forest time is lost
    const openM = (0.85 + 0.3 * endu) * (1 + 0.12 * soc) * (1 - 0.25 * tr.cave) * m.openLand * persF, hotM = 0.55 + 0.45 * endu, rainM = 0.45 + 0.55 * it;
    // anatomy & activity (v12), measured from the human defaults so the historical game barely changes:
    const noc = tr.nocturn, nvis = tr.nightVis, arbX = Math.max(0, tr.arboreal - 0.1), torp = tr.torpor, torpM = torpMass(tr);
    const nightF = 1 - 0.3 * Math.max(0, noc - nvis - 0.1); // night life without large eyes: foraging half-blind (speculative)
    const openA = 1 - 0.25 * arbX;                          // climbing anatomy walks and runs poorly (cf. australopith gait costs)
    const deskA = 1 + 0.3 * Math.max(0, noc - 0.05) * (1 - endu);               // night activity avoids midday desert heat, as in many desert mammals (speculative for hominins)
    const coastM = (1.1 + 0.6 * lv('fishing') + tr.diving * (1 + 0.6 * (d.alleles.pde10a || 0)) * (0.3 + 0.4 * lv('fishing'))) * m.coast * (1 + 0.12 * lv('nets'));
    const netsF = 1 + 0.12 * lv('nets'), grindF = 1 + 0.1 * lv('grinding'), snowF = 1 + 0.25 * lv('snowshoe'), kayakF = 1 + 0.6 * lv('kayaks'), potF = 1 + 0.1 * lv('pottery');
    const medF = 1 - 0.3 * lv('medicine'), irrF = lv('irrigation'), horseF = 1 + 0.15 * lv('horses');
    const crops = cropSuit(d), animals = animalSuit(d), ownsHerd = hasDomKind(d, 'a:');
    const altEff = Bio.altitudeTolerance(d), altP = 0.88 * (1 - altEff), skin = Bio.effSkin(d); // EPAS1 × EGLN1 reinforce each other; skin tone = polygenic background + pigmentation genes
    const skinW = 0.14 * (1 - 0.8 * tr.fur) * (1 - 0.6 * tr.cave), vdS = 0.5 * vitD(d); // dietary vitamin D lets darker skin do well under weak sun
    const pastM = 3.5 * (1 + 0.6 * (d.alleles.lct || 0));
    const pHbs = d.alleles.hbs || 0, pTh = d.alleles.athal || 0, pG6 = d.alleles.g6pd || 0;
    // malaria shields and their costs: sickle-cell disease and severe α-thalassaemia in homozygotes, favism where legumes are farmed
    const malRes0 = clamp(0.62 + 0.3 * tr.tropImm + Bio.malProt(d), 0, 1.05) - 0.45 * pHbs * pHbs - 0.12 * pTh * pTh - 0.04 * pG6 * (d.dom && d.dom.has('c:wheat') ? 1 : 0.4 * lv('agriculture'));
    const malRes = 1 - (1 - malRes0) * medF;
    const fa = d.alleles.fads || 0, cp1 = d.alleles.cpt1a || 0;
    const plantBoost = (1 + 0.2 * (d.alleles.amy1 || 0) * Math.max(h, ag ? 0.6 : 0)) * (1 + 0.12 * (tr.jaw - 0.5) * (1 - lv('fire') * 0.6)) * (1 + 0.05 * (tr.smell - 0.5)), fadsB = 1 + 0.15 * fa + 0.08 * cp1 + 0.06 * fa * cp1; // FADS × CPT1A reinforce
    const heatBody = clamp((tr.body - 60) / 120 + 0.1 * (tr.pelvis - 0.35) + 0.15 * (Bio.build(tr) - Bio.BUILD_REF), 0, 0.3); /* a slender, linear build sheds heat */ // big bodies and broad trunks (wide pelvis) shed heat less well (Ruff 1994)
    const nLive = d.dom ? [...d.dom].filter(x => x.startsWith('a:')).length : 0;
    const DZ = typeof Disease !== 'undefined' ? Disease.kHooks(d, tr, medF) : null; /*disease:k*/ // endemic pathogens, tsetse, herd plagues, parasites (js/disease.js)
    const crowdP = DZ ? DZ.crowdP : 0.25 * (1 - tr.crowdImm) * medF * (1 + 0.15 * nLive); // livestock are reservoirs of zoonoses (measles, flu, smallpox)
    const malF = DZ ? DZ.malF : 1, TSE = DZ ? DZ.tse : null, tsF = DZ ? DZ.tsF : 0, herdF = DZ ? DZ.herd : 1, dzK = DZ ? DZ.kF : 1;
    const poorP = 1 - 0.18 * soc;
    const megaE = 1 + c;
    const mega = S.mega, region = W.region, base = W.kBase, Tt = W.T, biome = W.biome, elev = W.elev, coast = W.coast, sOpt = W.skinOpt;
    const ANIMAL = Bio.ANIMAL, MAL = Bio.MALARIA;
    const r0 = full ? 0 : Math.max(0, d.r0 - 6), r1 = full ? GH - 1 : Math.min(GH - 1, d.r1 + 6);
    if (full) K.fill(0);
    else if (d.kr1 >= 0) for (let q = RS[d.kr0]; q < RS[d.kr1 + 1]; q++) K[W.landIdx[q]] = 0;
    let sWater = 0, sStores = 0, sGrazing = 0;
    let sMountain = 0, sHunted = 0, sOpenHunt = 0, sCanopyFood = 0, sDusk = 0;
    let sUV = 0; /* people-weighted UV skin optimum (W.skinOpt) */
    let sOre = 0, sDry = 0, sCarn = 0, sT = 0, sAlt = 0, sLat = 0, sOpen = 0, sCoast = 0, sw = 0, nc = 0, sFor = 0, sDes = 0, sMal = 0, sAni = 0, mxE = 0, sQ = 0, sCO = 0, sGS = 0, fP = 0, fA = 0, riverFarmers = 0, edgeHard = 0, edgeAll = 0, fCold = 0, fHigh = 0;
    const farming = !full && d.techs.level('agriculture') >= 0.5;
    let sKa = 0, sPad = 0; // people-weighted cave life in karst country (niche partitioning: cave refuges vs open-country foraging)
    const FQ = foodQuality(d); const LMk = landmasses();
    const famK = TB() ? Taboos.famK(d) : null; /*taboos:famK*/ // local know-how: unfamiliar biomes yield less until learned
    const dens = d.dens;
    KX.set(d, { coldLimit, altP, malRes, skin, skinW, vdS, hotM, rainM, heatBody, openM, openA, famK, DZ, malF, poorP }); /*legible:kx*/ // the per-cell factors, for S.capLimits
    const LI = full && sub ? sub : W.landIdx;
    // per-people constants and world fields used in every cell, looked up once
    const CX = { mgf: new Float64Array(18), fads: 1 + 0.15 * (d.alleles.fads || 0) + 0.08 * (d.alleles.cpt1a || 0) + 0.06 * (d.alleles.fads || 0) * (d.alleles.cpt1a || 0), kay: d.techs.level('kayaks') };
    for (let r = 0; r < 18; r++) { const mg = mega[r]; CX.mgf[r] = megaE === 1 ? mg : Math.pow(mg, megaE); }
    const lvPaddy = d.dom && d.dom.has('c:rice') ? lv('paddy') : 0, riceY = lvPaddy ? cropYield(cropLv(d, 'c:rice') || 1) : 0;
    const lvCaves = lv('caves'), lvSeatrade = lv('seatrade'), lvAg = L_('agriculture'), lvPast = L_('pastoralism');
    const hiFracA = W.hiFrac, hiElevA = W.hiElev, areaA = W.area, karstA = W.karst, kMulA = W.kMul, clearA = S.clear, pastureA = S.pasture, gameA = S.gameStock, SsumA = S.Ssum;
    const SKM = typeof States !== 'undefined' && States.kmul ? States.kmul : null; /*states:kmul*/
    const IMPS = typeof Impacts !== 'undefined' ? Impacts.scar : null;
    /* modern farming and medicine come with government: industry's field gain reaches a province as far as a state governs it
       (legibility), and the state's fertiliser, breeding, pumps (kfarm) and vaccines (kmed) act there; without the states module, all land counts as governed */
    /* human-made warming scorches the hottest farmland (heatW: °C of warming), and industry's smoke and soot cost dense industrial
       provinces some of their capacity (States.kpoll, from js/states-climate.js, less where clean industry runs) */
    const heatW = S.carbon && S.carbon.warm > 0 ? S.carbon.warm : 0, SKP = SKM && States.kpoll;
    const SKH = SKM && States.khab; // sealed habitats on the ice (states-space.js): people a km² a state's habitats keep alive where the land feeds nobody
    const SKC = SKM && States.kcea, SKF = SKM && States.kfarm, SKD = SKM && States.kmed, SOWN = SKM && States.fields ? States.fields.own : null, SLEG = SOWN && States.fields.leg;
    const LMid = LMk.id, LMarea = LMk.area, isleLog = Math.log(ISLE_A1 / ISLE_A0);
    /* oceanic islands (OCEANIC) have poor faunas, so foragers there meet ecological release on a larger island than elsewhere: their
       area counts a third (Luzon, Sulawesi ~×4 instead of ~×1.3; the same reasoning as the dwarfing tenth in insularity). Farmers live
       on their fields, not on the empty wild niche, so this fades out with agriculture */
    const isleDiv = 1 + 2 * (1 - lvAg);
    const mCoast = m.coast, mCold = m.cold, mDesert = m.desert, mDune = m.dune || 1, mMountain = m.mountain, mFarm = m.farm, mKarst = m.karst, mShelter = m.shelter;
    const caveT = tr.cave, furT = tr.fur, nFo = fo.length;
    for (let q = full && sub ? 0 : RS[r0], qe = full && sub ? sub.length : RS[r1 + 1]; q < qe; q++) {
      const cc = LI[q];
      const p = base[cc];
      if (p <= 0) { const hb = SKH ? SKH[cc] : 0; K[cc] = hb > 0 ? hb * areaA[cc] : 0; continue; }
      const T = Tt[cc], bi = biome[cc];
      let x = ((T - coldLimit) * 10 + 200) | 0; x = x < 0 ? 0 : x > 400 ? 400 : x;
      // what this land offers this group, food by food
      const dRel = full ? 0.5 : dens[cc] / (p + 1e-6);
      const ew = cellFoods(d, cc, acc, fo, dRel, megaE, T, CX);
      let k = ew * mult * SIG[x];
      if (famK) k *= famK[region[cc] * 16 + bi];
      const hk = TSE ? 1 - tsF * TSE[cc] : 1; // tsetse: nagana kills cattle and horses
      if (OPENA[bi]) k *= openM * (hk < 1 ? 1 + (horseF - 1) * hk : horseF);
      if (T > 23 && (bi === 9 || bi === 10)) k *= hotM;
      if (T > 20) { const hf = clamp((T - 18) / 10, 0, 1); k *= (1 - 0.35 * furT * hf) * (1 - heatBody * hf); }
      const el = elev[cc];
      // hypoxia from ~2,500 m, full effect by 4,500 m, applied to the part of the cell that lies that high (W.hiFrac): unadapted
      // people keep the valleys of a mixed cell, and only adapted ones can use its plateau
      const hf = hiFracA[cc]; let hiLive = 0;
      if (hf > 0) { let f = (hiElevA[cc] - HIGH_ALT) / 2000; f = f > 1 ? 1 : f < 0 ? 0 : f; const hp = 1 - f * altP; k *= 1 - hf + hf * hp; hiLive = hf * hp / Math.max(1e-6, 1 - hf + hf * hp); }
      if (bi === 13) k *= rainM;
      const mal = DZ ? DZ.fal[cc] * malF : MAL[bi] * (T > 20 ? 1 : 0); // malF: falciparum present among this people (absent from the Americas until carried there)
      const medS = SKD ? SKD[cc] : 0;
      if (mal > 0) k *= 1 - mal * (1 - malRes) * (1 - 0.85 * medS);
      const so = sOpt[cc], ds = skin - (so + vdS * (so < 0.65 ? 0.65 - so : 0));
      k *= 1 - skinW * (ds < 0 ? -ds : ds);
      if (p < 0.02 * areaA[cc]) k *= poorP; // big bands strain poor land
      // caves & karst: cave-adapted people thrive in limestone country, and shelter there from climate shocks
      const ka = karstA[cc];
      if (caveT > 0) k *= 1 + caveT * (0.15 + 1.1 * ka) * (1 + 0.7 * lvCaves) * (ka > 0.3 ? mKarst : 1);
      if (kMulA[cc] < 1) { const shel = clamp(mShelter + 0.6 * lvCaves * caveT * ka, 0, 0.95); k *= 1 + (1 / kMulA[cc] - 1) * shel; }
      // anatomy & activity (v12)
      if (noc > 0.3 && caveT > 0) k *= 1 + 0.3 * caveT * ka * nvis * noc;       // night-living cave folk (the Morlock route; fantasy)
      if (arbX > 0 && OPENA[bi]) k *= openA;
      if (noc > 0.05 && T > 23 && (bi === 9 || bi === 10)) k *= deskA;
      if (torp > 0) { const ln = leanAt(T, bi); if (ln > 0) k *= 1 + 0.7 * torp * torpM * ln; } // hibernators eat little in the lean season, winter or dry season (fantasy; cf. dwarf lemurs)
      k *= nightF;
      if (monCells && monCells.has(cc)) k *= 1.12; // pilgrimage & gathering at your monuments
      if (T < 0) k *= fadsB * mCold;
      if (T < -2) k *= snowF;
      if (FORA[bi]) k *= forF;
      if (coast[cc]) k *= mCoast * (1 + 0.15 * lvSeatrade);
      { const li = LMid[cc], ia = li >= 0 ? LMarea[li] / (OCEANIC.has(region[cc]) ? isleDiv : 1) : 1e9; if (ia < ISLE_A1) k *= 1 + ISLE_REL * (ia <= ISLE_A0 ? 1 : Math.log(ISLE_A1 / ia) / isleLog) * (1 - Math.min(1, carnAt(cc))); } /* ecological release: a small island without rival hominins or big carnivores leaves its whole niche to one people (density compensation, MacArthur, Diamond & Karr 1972) */
      if (DESA[bi]) k *= mDesert;
      /* Dune walkers: wild desert foods only (true desert in full, semi-desert scrub at half), so herds and fields are not doubled with them */
      const duneF = mDune === 1 ? 1 : bi === 9 ? mDune : bi === 10 ? 1 + 0.5 * (mDune - 1) : 1;
      if (el > 1500) k *= mMountain;
      // (the diet-quality and animal-food sums below read the wild foods only: taken before farming adds crops and herds)
      let ewq = 0, an = 0.5;
      const v = full ? 0 : dens[cc];
      if (v > 0) { for (let f = 0; f < nFo; f++) ewq += fo[f] * FQ[f]; if (ew > 0) an = (fo[0] + fo[1] + fo[2]) / ew; }
      if (ag || past && ownsHerd) {
        const soilC = soilAt(cc);
        let crop = ag ? Math.max(0, cropGain(crops, cc, irrF)) * clamp(soilC / 0.5, 0.2, 1) /* swidden on leached soils stays thin */ * (el > 3000 ? 0.65 : 1) * (oblC ? 0.15 : 1) * lvAg * (0.25 + 0.75 * clearA[cc]) * protoF * plantBoost : 0;
        // A cleared river valley can feed farmers even where the wild-food base is poor.
        // At this resolution only a fraction of a river cell is productive floodplain.
        const floodplain = W.river[cc] && el < 1200 && hiFracA[cc] < 0.4;
        if (crop > 0 && k > 0 && (bi === B.ALPINE || floodplain)) {
          const plots = bi === B.ALPINE ? 0.06 * crops[bi] : DESA[bi] ? 0.08 * irrF * Math.max(crops[bi], crops[B.TGRASS])
            : (0.08 + 0.10 * irrF) * crops[bi];
          const season = clamp((T + 4) / 12, 0, 1);
          const fields = areaA[cc] * 25 * plots * season * lvAg * clearA[cc] * (oblC ? 0.15 : 1)
            * SIG[x] * (1 - hf * altP) * kMulA[cc] * demF * protoF;
          crop = Math.max(crop, fields / k);
        }
        const field = S.histFields?.[cc];
        const rainfed = ag && field?.kind === 'rainfed' ? field.fraction : 0;
        if ((crop > 0 || rainfed > 0) && k > 0) {
          const arable = Math.max(crop > 0 ? soilC * Math.min(1.3, crops[bi]) : 0, rainfed * Math.min(1.3, crops[B.MEDIT]));
          const fieldsD = areaA[cc] * FIELD_DENS * arable * flatAt(cc) * seasonAt(cc) * lvAg * (0.25 + 0.75 * clearA[cc]) * SIG[x] * kMulA[cc] * demF * protoF * plantBoost * (oblC ? 0.15 : 1);
          crop = Math.max(crop, fieldsD / k);
        }
        if (ag && field?.kind && !rainfed && k > 0) {
          // The Nasca fields depend on irrigation; in the Titicaca basin
          // only crops suited to a cold plateau get the return from its plains.
          const barley = field.kind === 'barley';
          const suit = barley ? (d.dom?.has('c:wheat') ? cropYield(cropLv(d, 'c:wheat')) : 0)
            : field.kind === 'valley' ? crops[B.TGRASS] * irrF : crops[B.ALPINE];
          // The Tibetan river floors lie around 3,700 m, below the adjoining
          // ridges. Use a local lapse-rate correction for their growing season.
          const valleyT = barley ? T + 0.0065 * Math.max(0, el - 3700) : T;
          const season = clamp((valleyT + 4) / 12, 0, 1);
          const fields = areaA[cc] * 25 * field.fraction * suit * season * lvAg * clearA[cc] *
            SIG[x] * (1 - hf * altP) * kMulA[cc] * demF * protoF * plantBoost * (oblC ? 0.15 : 1);
          crop = Math.max(crop, fields / k);
        }
        if (crop > 0 && k > 0 && lvPaddy > 0) { const pw = paddyAt(cc); if (pw > 0) {
          const paddies = areaA[cc] * PADDY_DENS * pw * lvPaddy * riceY * (0.25 + 0.75 * clearA[cc]) * SIG[x] * kMulA[cc] * demF * protoF * (oblC ? 0.15 : 1);
          crop = Math.max(crop, paddies / k);
        } }
        let herd = past && ownsHerd ? (pastM - 1) * animals[bi] * lvPast * (0.3 + 0.7 * pastureA[cc]) * herdF * hk : 0;
        if (field?.grazing && past && ownsHerd && k > 0) {
          const graze = animals[bi] * lvPast * herdF * hk * (0.5 + 0.5 * pastureA[cc]);
          const forage = clamp((T + 14) / 14, 0, 1);
          herd = Math.max(herd, areaA[cc] * field.grazing * graze * forage * SIG[x] * demF / k);
        }
        // Fields and pasture compete for the same land. Apportion the gain between both foods.
        const cultivated = S.histFarmYield ? crop * S.histFarmYield[cc] : crop;
        const gain = Math.max(cultivated, herd) * mFarm;
        if (gain > 0) {
          fo[9] = ew * gain * cultivated / (cultivated + herd);
          fo[10] = ew * gain * herd / (cultivated + herd);
          const indC = indF === 1 ? 1 : 1 + (indF - 1) * (SOWN ? IND_SPILL + (1 - IND_SPILL) * (SOWN[cc] ? SLEG[cc] : 0) : 1);
          const heat = heatW && T > 20 ? 1 - Math.min(0.85, 0.07 * heatW * Math.min(1.5, (T - 20) / 8)) : 1; // major crops lose ~7% a °C (Zhao et al. 2017), towards failure in great heat
          k *= duneF + gain * indC * (SKF ? SKF[cc] : 1) * heat * climFarm[cc];
        } else k *= duneF;
      } else k *= duneF;
      k *= civ * (SKM ? SKM[cc] : 1) * (SKP ? 1 - SKP[cc] : 1) * climLive[cc];
      if (SKC && SKC[cc] > 0) k = Math.max(k, areaA[cc] * CEA_DENS * SKC[cc] * demF); // desalination & indoor farming (States.kcea)
      // dense farming populations need crowd-disease immunity
      if (civ > 1 || ag) { const dk = k / areaA[cc]; if (dk > 1) k *= 1 - crowdP * (1 - 0.85 * medS) * Math.min(1, Math.log10(dk) / 2); }
      const shipping = S.histFields?.[cc]?.shipping;
      if (shipping && SOWN) for (const route of shipping) {
        if (!SOWN[route.port] || SOWN[route.port] !== SOWN[route.from]) continue;
        const supplier = deme(States.fields.dom[route.from]);
        if (!supplier?.techs.has('industry') || !supplier.techs.has('seatrade')) continue;
        const cargo = route.spare * Math.min(1, supplier.dens[route.from] / Math.max(1, route.residents), climFarm[route.from]);
        k = Math.max(0, k + (cc === route.port ? cargo : -cargo));
      }
      K[cc] = k * dzK * (foreign(d) ? ManyKinds.habitat(d,W,cc) : 1 + (d.kindBenefit || 0)) * (IMPS ? 1 - IMPS[cc] : 1); /* land scarred by an impact (js/impacts.js) */
      if (full) continue;
      if (v > 0) {
        sw += v; sT += v * T; sAlt += v * hiLive; /* people living high, spread over the cell by where they can live */ sLat += v * Math.abs(LAT[cc]); sUV += v * sOpt[cc];
        sWater += v * fishHabitat(cc); sStores += v * storableFood(cc);
        if (ownsHerd) sGrazing += v * animals[bi];
        sOpen += OPENA[bi] ? v : 0; sCoast += v * coast[cc]; nc++;
        sCO += (bi === 3 || bi === 4 || bi === 5) ? v : 0; sGS += v * gameA[cc]; sCarn += v * carnAt(cc); sDry += v * dryLean(T, bi);
        sFor += FORA[bi] ? v : 0; sDes += DESA[bi] ? v : 0; sPad += v * paddyAt(cc); sMal += mal * v; sAni += an * v;
        let tot = 0; for (let f = 0; f < nFo; f++) tot += fo[f];
        if (el > 1500) sMountain += v;
        const dusk = duskHabitat(d, cc, T);
        sDusk += v * dusk;
        if (tot > 0) {
          for (let f = 0; f < nFo; f++) dietAcc[f] += v * fo[f] / tot;
          sQ += v * ewq / Math.max(1e-9, ew);
          const largeHunted = 1 - (1 - acc.huntedFraction) / (1 + acc.duskBonus * dusk * acc.huntedFraction);
          const fromHunting = v * (fo[0] * largeHunted + fo[1]) / tot;
          sHunted += fromHunting;
          if (OPENA[bi]) sOpenHunt += fromHunting;
          if (FORA[bi]) sCanopyFood += v * (fo[5] + fo[6] + fo[7] + fo[8]) / tot;
        }
        if (el > mxE) mxE = el;
        sOre += v * oreAt(cc);
        sKa += v * ka * caveT;
        if (farming && fo[9] > 0.3 * ew) { fP += v * v / areaA[cc]; fA += v; riverFarmers += v * W.river[cc]; } // people-weighted: the density of the farming heartland
        // circumscription: are the edges of the range hard (sea, desert, ice, mountains, other peoples) or open?
        if (v > 2) for (let mm = 0; mm < 8; mm++) { const j = NB[cc * 8 + mm]; if (j < 0) { edgeAll++; break; } if (dens[j] > 2) continue; edgeAll++; if (base[j] > 0 && Tt[j] < coldLimit + 1 && Tt[j] > coldLimit - 8) fCold++; if (hiFracA[j] > 0.4 && altP > 0.35) fHigh++; if (base[j] < 0.012 * areaA[j] || elev[j] > 2500) edgeHard++; else if (SsumA[j] > 2) edgeHard += 0.35; }
        else if (COAST[cc]) edgeAll++;
      }
    }
    if (full) return K;
    { let ks = 0; for (let q = RS[r0]; q < RS[r1 + 1]; q++) ks += K[W.landIdx[q]]; d.Ksum = ks; }
    d.kr0 = r0; d.kr1 = r1; d.kDirty = false;
    if (sw > 0) {
      const e = d.env;
      e.uvSkin = sUV / sw;
      e.fishWater = sWater / sw; e.storable = sStores / sw; e.grazing = sGrazing / sw;
      e.meanT = sT / sw; e.highAlt = sAlt / sw; e.absLat = sLat / sw; e.open = sOpen / sw; e.coast = sCoast / sw;
      e.forest = sFor / sw; e.desert = sDes / sw; e.malaria = sMal / sw; e.animal = sAni / sw; e.q = sQ / sw;
      e.coldOpen = sCO / sw; e.gameStock = sGS / sw; e.carn = sCarn / sw; e.leanDry = sDry / sw;
      e.farmDens = fA > 0 ? fP / fA : 0; e.riverFarms = fA ? riverFarmers / fA : 0; e.circ = edgeAll ? edgeHard / edgeAll : 0;
      e.frontCold = edgeAll ? fCold / edgeAll : 0; e.frontHigh = edgeAll ? fHigh / edgeAll : 0; // land next door too cold / too high for you now
      e.karstUse = sKa / sw; e.ore = sOre / sw; e.paddy = sPad / sw;
      d.diet = Array.from(dietAcc, x => x / sw);
      e.mountain = sMountain / sw;
      e.hunted = sHunted / sw;
      e.openHunt = sOpenHunt / sw;
      e.canopyFood = sCanopyFood / sw;
      e.duskHabitat = sDusk / sw;
      e.insular = seaCap(d) < 3 ? insularity(d) : 0; e.island = e.insular > 0; // seafarers keep exchanging genes, so no dwarfing
      // traits become visible / start evolving once they matter
      const sn = d.seen;
      if (mxE > 2000) sn.alt = true;
      if (e.malaria > 0.03) sn.trop = true;
      if (has(d, 'storage') || has(d, 'agriculture')) sn.crowd = true;
      if (has(d, 'shelter')) sn.cave = true;
      if (has(d, 'fishing') && e.coast > 0.15) sn.dive = true;
      if (tr.language >= 0.3) sn.longevity = true;
      // anatomy & activity (v12): long dark winters or cave life; forests; deep climbing; fat folk in hard winters
      if (e.absLat > 42 || tr.cave >= 0.3) sn.dark = true;
      if (tr.nightVis >= 0.45 || tr.cave >= 0.5 || tr.nocturn > 0.12) sn.noct = true;
      if (e.forest > 0.45 || tr.arboreal > 0.2) sn.arb = true;
      if (tr.arboreal >= 0.5 || tr.claws > 0.02) sn.claws = true;
      if ((tr.fat >= 0.5 && (e.meanT < 4 || e.leanDry > 0.4)) || tr.torpor > 0.02) sn.torpor = true;
    }
  }
  function capacityMap(d) { return computeK(d, true); }
  // ---------------- legibility (UI explanations; no side effects on the simulation) ----------------
  // capacity for a list of land cells only, into S.capK (other cells 0): fast enough for hover previews
  function capacityAt(d, cells) { return computeK(d, true, cells); }
  // the main multiplicative limits on a people's capacity, by category (factor 1 = no limit)
  const LIMITS = [
    { id: 'cold', n: T('Cold'), c: [90, 150, 255] }, { id: 'altitude', n: T('Thin air (hypoxia)'), c: [190, 110, 255] },
    { id: 'heat', n: T('Heat'), c: [255, 140, 40] }, { id: 'disease', n: T('Malaria'), c: [175, 205, 40] },
    { id: 'skin', n: T('Skin vs sunlight'), c: [255, 120, 190] }, { id: 'land', n: T('Poor land (little food)'), c: [205, 170, 110] },
    { id: 'forest', n: T('Dense rainforest'), c: [40, 150, 80] }, { id: 'unfamiliar', n: T('Unfamiliar country'), c: [110, 205, 205] },
    { id: 'open', n: T('Open country (anatomy)'), c: [230, 220, 120] },
  ];
  const LIMIT_IX = {}; LIMITS.forEach((L, i) => { LIMIT_IX[L.id] = i; });
  let landRef = 0, landRefT = -1e9;
  function landRefNow() { // a middling land's productivity (median of land cells), so "poor land" is relative to the world now
    if (landRef && Math.abs(landRefT - S.t) < 5000) return landRef;
    const v = []; for (let q = 0; q < W.landIdx.length; q += 5) { const c = W.landIdx[q]; if (W.kBase[c] > 0) v.push(W.kBase[c] / W.area[c]); }
    v.sort((a, b) => a - b); landRef = v.length ? v[Math.floor(v.length * 0.5)] : 1; landRefT = S.t;
    return landRef;
  }
  function limitsIn(d, X, c, out) { // fills out[i] with each LIMITS factor in cell c, from computeK's constants X
    const tr = d.traits, T_ = W.T[c], bi = W.biome[c], m = d.m || (d.m = Bio.mods(d));
    for (let i = 0; i < out.length; i++) out[i] = 1;
    let x = ((T_ - X.coldLimit) * 10 + 200) | 0; x = x < 0 ? 0 : x > 400 ? 400 : x;
    out[0] = SIG[x];
    const hf = W.hiFrac[c];
    if (hf > 0) { let f = (W.hiElev[c] - HIGH_ALT) / 2000; f = f > 1 ? 1 : f < 0 ? 0 : f; out[1] = 1 - hf + hf * (1 - f * X.altP); }
    let h = 1;
    if (T_ > 23 && (bi === 9 || bi === 10)) h *= X.hotM;
    if (T_ > 20) { const q = clamp((T_ - 18) / 10, 0, 1); h *= (1 - 0.35 * tr.fur * q) * (1 - X.heatBody * q); }
    out[2] = h;
    const mal = X.DZ ? X.DZ.fal[c] * X.malF : Bio.MALARIA[bi] * (T_ > 20 ? 1 : 0);
    if (mal > 0) out[3] = 1 - mal * (1 - X.malRes);
    const so = W.skinOpt[c], ds = X.skin - (so + (X.vdS || 0) * (so < 0.65 ? 0.65 - so : 0)); out[4] = 1 - X.skinW * (ds < 0 ? -ds : ds);
    out[5] = clamp(W.kBase[c] / W.area[c] / landRefNow(), 0, 1) * (Bio.DESERT.has(bi) ? Math.min(1, m.desert) : 1) * (W.elev[c] > 1500 ? Math.min(1, m.mountain) : 1);
    out[6] = (bi === 13 ? X.rainM : 1) * (Bio.FOREST.has(bi) ? Math.min(1, m.forest) : 1);
    if (X.famK) out[7] = Math.min(1, X.famK[W.region[c] * 16 + bi]);
    if (OPENA[bi]) out[8] = Math.min(1, X.openM) * X.openA;
    return out;
  }
  // why a people's capacity in one cell is what it is: capacity per km², the limits (strongest first) and other peoples' use
  function capLimits(d, c) {
    if (!d || marine(d) || !W.land[c]) return null;
    const K = computeK(d, true, [c])[c], X = KX.get(d), f = limitsIn(d, X, c, new Float64Array(LIMITS.length));
    const lim = LIMITS.map((L, i) => ({ id: L.id, n: L.n, f: f[i] })).filter(x => x.f < 0.97).sort((a, b) => a.f - b.f);
    const others = Math.max(0, (S.Ssum[c] || 0) - (d.dens[c] || 0));
    return { K, perKm: K / W.area[c], lim, top: lim[0] || null, coldLimit: X.coldLimit, coldBy: X.coldLimit - W.T[c], others, mine: d.dens[c] || 0, area: W.area[c], barren: W.kBase[c] <= 0 };
  }
  // the dominant limit in every land cell, for the "Limiting factor" map layer: cat = LIMITS index (255 = none), sev = 1 − factor
  function limitMap(d) {
    if(marine(d)) return {cat:new Uint8Array(N).fill(255),sev:new Float32Array(N)};
    computeK(d, true, []); // refreshes the per-people constants only
    const X = KX.get(d), f = new Float64Array(LIMITS.length), cat = new Uint8Array(N).fill(255), sev = new Float32Array(N);
    landRefNow();
    for (let q = 0; q < W.landIdx.length; q++) {
      const c = W.landIdx[q];
      if (W.kBase[c] <= 0) { cat[c] = LIMIT_IX.land; sev[c] = 1; continue; }
      limitsIn(d, X, c, f);
      let b = -1, bv = 0.8; for (let i = 0; i < f.length; i++) if (f[i] < bv) { bv = f[i]; b = i; }
      if (b >= 0) { cat[c] = b; sev[c] = 1 - bv; }
    }
    return { cat, sev };
  }
  // green corridors and land bridges near a people: open now, or about to open or close within ~4 kyr (advisor hints)
  const BRIDGE_TO = { 'Beringia': T('the Americas'), 'Sunda (Sumatra–Borneo–Java)': T('Sumatra, Borneo and Java'), 'Torres Strait (New Guinea–Australia)': T('Australia and New Guinea'),
    'Bass Strait (Tasmania)': T('Tasmania'), 'Doggerland (Britain–Europe)': T('Britain'), 'Palk Strait (Sri Lanka)': T('Sri Lanka'), 'Taiwan Strait': T('Taiwan'), 'Persian Gulf basin': T('the Gulf lowlands between Arabia and Iran') };
  let corrMemo = null;
  function corridors(d) {
    const key = d.id + '|' + S.t;
    if (corrMemo && corrMemo.key === key) return corrMemo.out;
    const out = [], H = 4000, fut = Climate.state(Math.max(0, S.t - H)), now = S.climate || Climate.state(S.t);
    const reg = new Float64Array(18), occ = []; let tot = 0;
    for (let q = RS[d.r0]; q < RS[d.r1 + 1]; q++) { const c = W.landIdx[q], v = d.dens[c]; if (v > 2) { reg[W.region[c]] += v; tot += v; occ.push(c); } }
    corrMemo = { key, out };
    if (!tot) return out;
    const africa = (reg[0] + reg[1] + reg[2] + reg[3]) / tot, near = (reg[4] + reg[5]) / tot, rim = (reg[1] + reg[3] + reg[4] + reg[5] + reg[9]) / tot;
    if (rim > 0.02 || africa > 0.5) {
      const g0 = now.green > 0.5, g1 = fut.green > 0.5;
      const to = africa > 0.6 && near < 0.15 ? T('out of Africa into Arabia and the Levant') : near > 0.3 && africa < 0.3 ? T('back into Africa, and across Arabia') : T('between Africa, Arabia and the Levant');
      if (g0 || g1) out.push({ kind: 'green', n: T('Green Sahara & Arabia'), open: g0, closing: g0 && !g1, opening: !g0 && g1, to, H });
    }
    const S2 = W.SUB * W.SUB, kk = Math.ceil(0.3 * S2) - 1;
    for (const b of BRIDGES) {
      const c = cellAt(b.lat, b.lon), hb = W.cellH[c * S2 + kk], o0 = !!W.land[c], o1 = fut.sl < hb;
      if ((!o0 && !o1) || b.n === 'Persian Gulf basin') continue;
      const lg = (S.bridgeLog || {})[b.n]; if (o0 && o1 && !(lg && lg.tt !== undefined && lg.tt - S.t < 15000)) continue; // open for long: no longer news
      let close = false;
      for (let i = 0; i < occ.length; i += 3) { const j = occ[i]; if (Math.abs(LAT[j] - b.lat) < 22 && W.gcDist(LAT[j], LON[j], b.lat, b.lon) < 1800) { close = true; break; } }
      if (!close || d.dens[c] > 2) continue;
      out.push({ kind: 'bridge', n: T(b.n), open: o0, closing: o0 && !o1, opening: !o0 && o1, to: BRIDGE_TO[b.n] || '', H });
    }
    return out;
  }
  function monumentCells(d) {
    const mons = S.places.filter(p => p.type === 'monument' && p.deme === d.id && !p.ruined);
    if (!mons.length) return null;
    const set = new Set();
    for (const p of mons) { const py = (p.c / GW) | 0, px = p.c % GW; for (let oy = -2; oy <= 2; oy++) for (let ox = -3; ox <= 3; ox++) { const yy = py + oy; if (yy >= 0 && yy < GH) set.add(yy * GW + (px + ox + GW) % GW); } }
    return set;
  }
  // how well a group can exploit each food type (0 … ~1.5), from skills and anatomy
  /* the C4 grazer guild: as grasslands spread, grass-eating geladas (Theropithecus oswaldi, a dedicated C4 grazer by ~2–1.5 Ma),
     pigs (Metridiochoerus) and alcelaphine antelopes multiplied and turned to grass (Cerling et al. 2011, 2015: C4 grazing rose
     across Turkana mammal lineages from ~2.4 to ~1 Ma). They ate the grasses and sedges that only the robust australopiths'
     megadont teeth could open, so the megadont food bonus (foodAccess) shrinks in open country by GRAZE × this share. Not a
     death date: whether Paranthropus dies out still depends on its numbers, range, neighbours and climate. 0 before 2.3 Ma,
     full by 1.5 Ma (a fauna condition like the sea-level curve, not something the hominins change). */
  const GRAZE = 0.75;
  const MEGA_OPEN = 0.18, MEGA_WET = 0.3; // C4 grass and sedge supply for a full megadont, as a share of a cell's wild food (cellFoods)
  const grazerShare = t => clamp((2300000 - t) / 800000, 0, 1);
  function foodAccess(d) {
    const tr = d.traits, lv = k => d.techs.level(k), c = tr.carnivory, h = tr.herbivory;
    const hunt = h >= 0.75 ? 0.2 : 1, lab = lv('labour');
    const pos = x => x < 0 ? 0 : x;
    const a = new Float32Array(Bio.FOODS.length);
    // Lower Palaeolithic choices: carcasses taken from big carnivores, game run down in the heat, wildfire foraging, digging sticks
    const lsc = lv('scavenge'), lfw = lv('firewild'), ldg = lv('digging'), carnE = Math.min(1.2, d.env.carn !== undefined ? d.env.carn : 1);
    const scavenged = lsc * (0.05 + 0.25 * carnE * carnE), plantT = 1 - 0.06 * lsc;
    const gm = (d.m ? d.m.game : 1) * (1 + 0.25 * lv('mammoths'));
    const hunted = 0.3 + 0.25 * lv('hafting') + 0.35 * lv('projectile') * (1 + 0.5 * tr.throwing) + 0.1 * lv('dogs') + 0.15 * tr.sociality + 0.1 * tr.endurance + 0.08 * tr.throwing + 0.1 * lv('persist') * tr.endurance + 0.04 * lfw;
    a.huntedFraction = hunted / (hunted + scavenged);
    a.duskBonus = 0.4 * clamp((tr.nocturn - 0.15) / 0.35, 0, 1) * clamp((tr.nightVis - 0.25) / 0.40, 0, 1);
    a[0] = gm * pos((hunted + scavenged) * hunt * (1 + 0.5 * c - 0.6 * h));
    a[1] = pos((0.25 + 0.4 * lv('nets') + 0.15 * lv('projectile') + 0.1 * lv('dogs') + 0.12 * lab) * (1 + 0.3 * c - 0.4 * h));
    a[2] = pos((0.2 + 0.20 * lv('shore') + 0.6 * lv('fishing') + 0.2 * lv('nets') + 0.3 * tr.diving + 0.15 * lv('boats')) * (1 + 0.3 * c - 0.4 * h));
    a[3] = pos((0.25 + 0.55 * lv('fire') + 0.12 * lab + 0.22 * ldg + 0.12 * lfw) * (1 + 0.4 * h - 0.6 * c) * (1 + 0.15 * (d.alleles.amy1 || 0)));
    a[4] = pos((0.05 + 0.05 * ldg + 0.6 * lv('grinding') + 0.2 * lv('pottery') + 0.1 * lv('fire') + 0.08 * lab) * (1 + 0.5 * h - 0.8 * c) * (1 + 0.2 * (d.alleles.amy1 || 0)));
    a[5] = pos((0.3 + 0.3 * lv('grinding') + 0.1 * lv('fire')) * (1 + 0.3 * h - 0.6 * c)) * plantT;
    a[6] = pos(0.7 * (1 + 0.3 * h - 0.6 * c)) * plantT;
    a[7] = pos((0.15 + 0.45 * lv('fire') + 0.06 * lfw + 0.25 * tr.language) * (1 - 0.5 * c)); // smoke + cooperation with honeyguide birds
    a[8] = pos(0.4 * (1 + 1.2 * h - 0.8 * c));
    // anatomy & activity (v12), relative to the human defaults
    { const nv = Math.max(0, tr.nightVis - 0.2), noc = tr.nocturn, arb = Math.max(0, tr.arboreal - 0.1), cl = tr.claws;
      const dark = clamp(((d.env.absLat || 0) - 35) / 30, 0, 1);
      a[0] *= 1 + 0.15 * nv * (0.3 + 0.7 * Math.max(noc, dark));  // hunting at dusk and through winter darkness (orbits ↔ latitude, Pearce et al. 2013; size of gain speculative)
      a[6] *= (1 + 0.35 * arb * (1 + 0.5 * cl)) * (1 - 0.2 * Math.max(0, noc - 0.05)); // fruit: climbing; colour vision finds ripe fruit by day (Dominy & Lucas 2001)
      a[7] *= 1 + 0.3 * arb * (1 + 0.5 * cl) + 0.3 * cl;         // honey & grubs: climbing; claws grip trunks and rip open bee and termite nests (fantasy; marmosets' claw-like tegulae are for clinging, their gum-gouging is done with the lower incisors)
      a[8] *= 1 + 0.25 * arb; }                                  // young canopy leaves
    if (TB()) a[2] *= Taboos.fishMul(d); /*taboos:fish*/
    { const cu = lv('cultivation'); if (cu > 0) { a[3] *= 1 + 0.1 * cu; a[4] *= 1 + 0.1 * cu; a[6] *= 1 + 0.06 * cu; } } // tended tubers, seed stands and fruit trees
    /* megadont plant specialists (robust australopiths): huge molars and chewing muscles plus a plant-tuned gut open tough, abundant,
       low-quality food other hominins barely use: C4 grasses and sedges, with their seeds and tubers (P. boisei ~77% C4, Cerling et al.
       2011; sedge tubers, Macho 2014; P. robustus ~35–40% C4, Sponheimer et al. 2006). That supply grows only in open grassland and
       along lakes and rivers (acc.megadont → cellFoods), not in forest. Bulk chewing leaves little time for fruit (isotopes show little
       C3 fruit), and microwear does not show boisei cracking hard nuts (Ungar et al. 2008). Their tubers are sedge corms in wet ground
       (in the wetland supply); deep dry-land tubers need digging tools they lacked, so those count less (with +0.4 they became forest
       tuber diggers, 55% tubers, and spread into Asia again). Was a general ×4.5 on greens and boosts to
       seeds, nuts and tubers everywhere: boisei lived mostly on forest fruit, spread into South and East Asia and never died out.
       Only with both heavy jaws and plant specialisation (zero for Homo-like defaults) */
    { const mg = clamp((h - 0.45) / 0.35, 0, 1) * clamp((tr.jaw - 0.6) / 0.4, 0, 1); a.megadont = mg; if (mg > 0) { a[4] *= 1 + 0.4 * mg; a[5] *= 1 + 0.2 * mg; a[3] *= 1 - 0.3 * mg; a[6] *= 1 - 0.5 * mg; a[0] *= 1 - 0.6 * mg; } } // and they hardly hunt or scavenge big game
    if (foreign(d)) for (const [id,f] of Object.entries(ManyKinds.profile(d).diet)) a[Bio.FOOD_IDX[id]] *= f;
    return a;
  }
  function foodQuality(d) {
    const q = Bio.FOODS.map(f => f.q), lv = k => d.techs.level(k), h = d.traits.herbivory;
    q[3] = 0.55 + 0.3 * lv('fire');      // cooked tubers (Wrangham's cooking hypothesis)
    q[4] = 0.6 + 0.15 * lv('grinding') + 0.05 * lv('pottery');
    q[8] = 0.3 + 0.35 * h;               // a big fermenting gut gets more from leaves
    return q;
  }
  // energy available per food type in one cell (persons-supported units); returns wild total
  // X (optional): the per-people constants of this function, worked out once by computeK instead of once per cell
  // (megafauna term per region, the cold-diet gene factor, kayak skill). The values are the same either way.
  function fishHabitat(c) {
    if (W.coast[c]) return 1;
    return Math.max(0.8 * W.river[c], 0.8 * W.lakeShore[c], FORA[W.biome[c]] ? 0.20 : 0);
  }
  function fishSupply(c) {
    if (W.coast[c]) return W.area[c] * 0.035 * (W.T[c] < 12 ? 1.4 : 1);
    return W.area[c] * Math.max(0.021 * W.river[c], 0.023 * W.lakeShore[c], FORA[W.biome[c]] ? 0.003 : 0);
  }
  function duskHabitat(d, cell, temperature) {
    return Math.max(clamp((temperature - 20) / 8, 0, 1), d.traits.cave * W.karst[cell]);
  }
  function cellFoods(d, cc, acc, out, dRel, megaE, T, X) {
    const p = W.kBase[cc], bi = W.biome[cc], sh = Bio.SHARES[bi], wild = p * 1.6;
    let mgf;
    if (X) mgf = X.mgf[W.region[cc]]; else { const mg = S.mega[W.region[cc]]; mgf = megaE === 1 ? mg : Math.pow(mg, megaE); }
    const depl = 1 / (1 + 0.6 * dRel), press = clamp(0.25 + dRel, 0.25, 1); // game depletes; low-ranked foods enter the diet under pressure
    const fadsB = T < 0 ? (X ? X.fads : 1 + 0.15 * (d.alleles.fads || 0) + 0.08 * (d.alleles.cpt1a || 0) + 0.06 * (d.alleles.fads || 0) * (d.alleles.cpt1a || 0)) : 1;
    out[2] = 0; for (let f = 9; f < out.length; f++) out[f] = 0; // every other entry is set below
    const gs = S.gameStock[cc], cl = 1 - 0.7 * S.clear[cc], bu = S.burn[cc];
    out[0] = wild * sh[0] * acc[0] * mgf * depl * fadsB * gs * cl * (1 + 0.4 * bu);
    out[1] = wild * sh[1] * acc[1] * (0.5 + 0.5 * press) * fadsB * (0.5 + 0.5 * gs) * cl;
    if (acc.duskBonus) {
      const bonus = acc.duskBonus * duskHabitat(d, cc, T);
      out[0] *= 1 + bonus * acc.huntedFraction;
      out[1] *= 1 + bonus;
    }
    out[3] = wild * sh[2] * acc[3] * (1 + 0.4 * bu);
    out[4] = wild * sh[3] * acc[4] * press;
    out[5] = wild * sh[4] * acc[5] * cl * (1 - 0.3 * bu);
    out[6] = wild * sh[5] * acc[6] * cl * (1 - 0.3 * bu);
    out[7] = wild * sh[6] * acc[7] * cl;
    out[8] = wild * sh[7] * acc[8] * press;
    // Grass and woody browse feed specialist herbivores even when the supply
    // of tender, human-edible greens is small. Clearing removes woody forage.
    if (d.clade === 'elephant' || d.clade === 'gorilla' || d.clade === 'giganto') { // Gigantopithecus also ate bark, twigs and pith (Zhang et al. 2024)
      const browse = FORA[bi] ? cl : d.clade === 'elephant' && OPENA[bi] ? 1 : 0;
      out[8] += wild * browse * acc[8] * d.traits.herbivory;
    }
    // C4 grasses and sedges for megadont hominins (foodAccess): open grassland, and sedges along lakes and rivers even in woodland.
    // Grazers take a growing share (GRAZE, grazerShare), most of it on open grassland
    if (acc.megadont > 0) {
      const g = GRAZE * grazerShare(S.t), wet = Math.max(W.lakeShore[cc] || 0, W.river[cc] || 0);
      out[8] += wild * acc.megadont * (MEGA_OPEN * OPENA[bi] * (1 - g) + MEGA_WET * Math.min(1, wet) * (1 - 0.5 * g));
    }
    out[2] = fishSupply(cc) * acc[2];
    if (W.coast[cc]) out[2] *= (T < 4 ? 1 + 0.6 * (X ? X.kay : d.techs.level('kayaks')) : 1) * fadsB;
    let s2 = 0; for (let f = 0; f < 9; f++) s2 += out[f];
    return s2;
  }
  // per-food breakdown for one cell (tooltip): kcal per hour of effort and share of diet
  function foodReport(d, cc, accIn) {
    const p = W.kBase[cc]; if (p <= 0) return null;
    const acc = accIn || foodAccess(d), fo = new Float64Array(Bio.FOODS.length);
    const ew = cellFoods(d, cc, acc, fo, d.dens[cc] / (p + 1e-6), 1 + d.traits.carnivory, W.T[cc]);
    const sh = Bio.SHARES[W.biome[cc]], wild = p * 1.6, typ = wild * 0.15 + 1e-9;
    const raw = [wild * sh[0], wild * sh[1], fishSupply(cc), wild * sh[2], wild * sh[3], wild * sh[4], wild * sh[5], wild * sh[6], wild * sh[7]];
    // return rate falls as a resource becomes scarce (longer search), rises with skill
    const dusk = (acc.duskBonus || 0) * duskHabitat(d, cc, W.T[cc]);
    return Bio.FOODS.slice(0, 9).map((F, f) => ({ F, share: ew > 0 ? fo[f] / ew : 0, abund: raw[f] / typ, kcalh: Math.round(F.R * acc[f] * (f === 0 ? 1 + dusk * acc.huntedFraction : f === 1 ? 1 + dusk : 1) * Math.min(1.5, Math.sqrt(raw[f] / typ))) }));
  }
  /* diet-weighted food return (kcal per hour of foraging) on a people's most crowded land: Sahlins' "affluence" is short
     working hours (a few hours a day among the !Kung and Hadza), not numbers. Cached for 500 years */
  function forageReturn(d) {
    if (d._fr && Math.abs(d._fr.t - S.t) < 500) return d._fr.v;
    let v = 0; const c = densest(d, false);
    if (c >= 0) { const R = foodReport(d, c); if (R) for (const x of R) v += x.share * x.kcalh; }
    d._fr = { t: S.t, v };
    return v;
  }
  // connected landmasses at the current sea level (8-neighbour land links), recomputed when the coastline changes
  let LM = null;
  // straits too narrow for the 1° grid: the deep Sape Strait kept Flores apart from Sumbawa even at glacial lowstands
  const isleCut = (c, j) => LAT[c] < -7 && LAT[c] > -10 && (LON[c] < 120) !== (LON[j] < 120);
  function landmasses() {
    if (LM && LM.ver === W.landVersion && LM.n === N) return LM;
    const id = new Int32Array(N).fill(-1), area = [], li = W.landIdx, q = new Int32Array(li.length);
    for (let s0 = 0; s0 < li.length; s0++) {
      const c0 = li[s0]; if (id[c0] >= 0) continue;
      const k = area.length; let a = 0, h = 0, t = 0; id[c0] = k; q[t++] = c0;
      while (h < t) { const c = q[h++]; a += W.areaFull[c] * W.landFrac[c]; for (let m = 0; m < 8; m++) { const j = NB[c * 8 + m]; if (j < 0) break; if (id[j] < 0 && !isleCut(c, j)) { id[j] = k; q[t++] = j; } } }
      area.push(Math.max(a, 1));
    }
    return (LM = { ver: W.landVersion, n: N, id, area });
  }
  // insular dwarfing strength (0–1) from landmass size: none above ~30,000 km² (Java, Honshu, Britain, Sri Lanka and Luzon are too big),
  // growing on smaller islands to full strength at ≤ ~15,000 km² (Flores, ~12,000 km² on the grid); Sumbawa, Timor and Sicily get about half (Lomolino's island rule)
  const ISL_MAX = 30000, ISL_FULL = 15000;
  const isleF = a => a >= ISL_MAX ? 0 : a <= ISL_FULL ? 1 : Math.log(ISL_MAX / a) / Math.log(ISL_MAX / ISL_FULL);
  /* oceanic islands (Wallacea and the Philippines, remote Oceania), which no land bridge ever joined to a continent, keep poor faunas:
     few predators, few competitors and little large game (dwarf Stegodon on Luzon, Sulawesi and Flores). There the island rule acts on
     much larger islands (cf. dwarf hippos on Madagascar), so their area counts a tenth: Luzon (~184,000 km² on the grid) dwarfs at
     about 0.7 strength. Land-bridge islands (Java, Britain, Sri Lanka, Japan, Tasmania) shared their mainland's fauna and do not. */
  const OCEANIC = new Set([12, 16]);
  // people-weighted: a population counts as insular only if most of its people live on small islands
  function insularity(d) {
    const L = landmasses();
    let n = 0, sm = 0, f = 0;
    for (let q = RS[Math.max(0, d.r0)]; q < RS[Math.min(GH, d.r1 + 1)]; q++) {
      const c = W.landIdx[q], v = d.dens[c]; if (v <= 1) continue;
      const x = isleF((L.area[L.id[c]] || 1e9) / (OCEANIC.has(W.region[c]) ? 10 : 1)); n += v; if (x > 0) { sm += v; f += v * x; }
    }
    return n > 0 && sm / n > 0.5 ? f / n : 0;
  }
  function landmassArea(c) { const L = landmasses(); return L.id[c] >= 0 ? L.area[L.id[c]] : 0; }
  function isIsland(d) { return insularity(d) > 0; }
  // large carnivores (lions, leopards, hyenas, tigers, wolves, bears…) relative to the African savanna guild (~1.3): by biome, by the
  // richness of each region's carnivore guild (few on Wallacean islands, in Sahul and remote Oceania), by the surviving megafauna
  // that feeds them (lower after the Sahul and American collapses), and fewer still on small islands
  const CARN_B = [0, 0, 0.2, 0.5, 1, 0.7, 0.7, 0.9, 0.6, 0.3, 0.6, 1.2, 1, 0.8, 0.4, 0.6];
  const CARN_R = [1, 1.1, 0.9, 0.8, 0.7, 0.8, 0.85, 0.85, 0.8, 1, 0.9, 0.9, 0.3, 0.45, 0.9, 0.8, 0.03, 0];
  function carnAt(c) {
    const r = W.region[c], mg = clamp(S.mega[r], 0.3, 1.15);
    return (CARN_B[W.biome[c]] || 0.5) * (CARN_R[r] !== undefined ? CARN_R[r] : 0.8) * mg * Math.sqrt(mg) * (1 - 0.7 * isleF(landmassArea(c) || 1e9));
  }

  // ---------------- optima for natural selection ----------------
  /* What moves each optimum is recorded as it is computed: every term below passes through oT (a named addition), oM (a named
     multiplier) or oC (a limit), which are the formula itself and, while OREC is set (see optimaWhy), also write down the term.
     So the Biology tab's "what sets this" reads the numbers selection uses. Sources: 'base', 'e:…' the land and its people,
     't:…' a skill, 'r:…' another trait, 'a:…' a gene, 'x:…' a combination, 'soc' the social system, 'lin' the lineage's own
     tendency, 'nb' a competing neighbour, 'skills' the size of the toolkit. */
  let OREC = null;
  const oT = (k, src, v) => { if (OREC !== null && v) (OREC[k] || (OREC[k] = [])).push([src, v]); return v; };
  const oM = (k, x, src, f) => { const y = x * f; if (OREC !== null && y !== x) (OREC[k] || (OREC[k] = [])).push([src, y - x]); return y; };
  const oC = (k, x, lo, hi, capSrc) => { const y = clamp(x, lo, hi); if (OREC !== null && y !== x) (OREC[k] || (OREC[k] = [])).push(['clamp', y - x, y === hi && capSrc ? capSrc : y === hi ? 'max' : 'min']); return y; };
  function optima(d) {
    const e = d.env, tr = d.traits, o = e.opt, so = SOCIAL[d.social];
    const clothing = has(d, 'clothing') || has(d, 'tailored');
    const lv = k => d.techs.level(k), hs = (k, v) => has(d, k) ? v : 0;
    // warm country keeps a little: cool nights and highland seasons, and brown fat in every infant (max: unchanged below ~10 °C)
    o.cold = oC('cold', oT('cold', 'e:temp', Math.max((12 - e.meanT) / 22, 0.1 - (e.meanT - 12) / 150)), 0.03, 1);
    // fur: cold favours it from a 10 °C mean until clothing (×0.25) and fire or shelter (×0.7) take over keeping warm
    o.fur = oM('fur', oM('fur', oM('fur', oC('fur', oT('fur', 'base', 0.08) + oT('fur', 'e:temp', Math.max(0, (10 - e.meanT) / 25 - 0.08)), 0, 0.7), has(d, 'tailored') ? 't:tailored' : 't:clothing', clothing ? 0.25 : 1), has(d, 'fire') ? 't:fire' : 't:shelter', fireOrShelter(d) ? 0.7 : 1), 't:persist', 1 - 0.4 * lv('persist')); // runners shed heat by sweating
    o.altitude = oC('altitude', oT('altitude', 'e:high', e.highAlt * 1.6), 0, 1);
    // skin: the UV field where the people live (W.skinOpt: latitude, altitude, cloud), the folate–vitamin D balance
    // (Jablonski & Chaplin 2000). Vitamin D from fish, sea mammals and fresh meat (the Inuit) removes most of the pressure
    // to lighten, so the optimum stays near what UV protection alone would want; cereal farmers lack it (below and slc)
    const uvS = e.uvSkin !== undefined ? e.uvSkin : clamp(1.15 - e.absLat / 45, 0.05, 1);
    o.skin = oC('skin', oT('skin', 'e:uv', uvS) + oT('skin', 'e:vitd', 0.5 * vitD(d) * Math.max(0, 0.65 - uvS)), 0.05, 1);
    o.body = oT('body', 'base', 52) + oT('body', 'e:lat', clamp((e.absLat - 15) * 0.45, -4, 16)) + oT('body', 'e:insular', -26 * (e.insular || 0)) + oT('body', 'soc', so.body)
      /* diet quality: meat and marrow pay for a big body, poorer plant food for a small one (the jump in body size with H. erectus,
         Aiello & Wells 2002; Antón et al. 2014); climbing costs more the heavier the climber (habilis, the australopiths stay small) */
      + oT('body', 'r:carnivory', 30 * (tr.carnivory - 0.2)) + oT('body', 'r:arboreal', -25 * Math.max(0, tr.arboreal - 0.1));
    /* endurance: the long-legged running body is a scavenger's and hunter's (Bramble & Lieberman 2004), not a plant forager's,
       and a climber's long arms and short legs work against it */
    o.endurance = oC('endurance', oT('endurance', 'base', 0.25) + oT('endurance', 'e:open', 0.6 * e.open) + oT('endurance', 't:persist', 0.15 * lv('persist'))
      + oT('endurance', 'r:carnivory', 0.8 * (tr.carnivory - 0.2)) + oT('endurance', 'r:arboreal', -0.5 * Math.max(0, tr.arboreal - 0.1)), -Infinity, 1);
    const DB = typeof Disease !== 'undefined' ? Disease.burden(d) : null; /*disease:opt*/ // immune traits are selected by the diseases actually carried
    o.tropImm = oC('tropImm', oT('tropImm', 'base', 0.2) + oT('tropImm', 'e:trop', 0.8 * (DB ? DB.trop : (e.malaria || 0))), 0, 1);
    o.crowdImm = DB ? oC('crowdImm', oT('crowdImm', 'e:pop', 0.04 * Math.log10(d.total + 1)) + oT('crowdImm', 't:agriculture', 0.1 * lv('agriculture')) + oT('crowdImm', 'e:crowd', 0.65 * DB.crowd) + oT('crowdImm', 'e:epi', DB.epi), 0, 1)
      : oC('crowdImm', oT('crowdImm', 'base', 0.05) + oT('crowdImm', 'e:pop', 0.06 * Math.log10(d.total + 1)) + oT('crowdImm', 't:agriculture', hs('agriculture', 0.3)) + oT('crowdImm', 't:pastoralism', hs('pastoralism', 0.1)) + oT('crowdImm', 't:states', hs('states', 0.2)), 0, 1);
    o.mhc = oC('mhc', oT('mhc', 'base', 0.3) + oT('mhc', 'e:contacts', 0.08 * (d.contacts || 0)) + oT('mhc', 'e:dz', DB ? DB.mhc : 0), 0, 0.9) + oT('mhc', 'e:smallne', -mhcSmallNe(d)); /* drift in a small population (mhcSmallNe) */
    const an = e.animal !== undefined ? e.animal : 0.5;
    o.carnivory = oC('carnivory', oT('carnivory', 'base', 0.2) + oT('carnivory', 'e:game', 0.4 * (an - 0.5)) + oT('carnivory', 't:scavenge', 0.08 * lv('scavenge')), 0.05, 0.55);
    o.carnivory = oC('carnivory', o.carnivory + oT('carnivory', 'r:herbivory', -0.3 * Math.max(0, tr.herbivory - 0.3)), 0, 0.55); // a long plant-processing gut and grinding molars do meat poorly
    o.herbivory = oC('herbivory', oT('herbivory', 'base', 0.12) + oT('herbivory', 'e:game', 0.3 * (0.5 - an)) + oT('herbivory', 't:agriculture', hs('agriculture', 0.1)) + oT('herbivory', 't:digging', 0.04 * lv('digging')), 0, 0.45);
    /* megadont cheek teeth and huge chewing muscles (jaw near its maximum) open tough, abrasive plant food (C4 grasses, sedges, hard
       seeds: Cerling et al. 2011) that others cannot eat, so plants pay more; and plant specialists select a heavier jaw (below). The
       two hold each other up: the robust australopiths sit in that basin, while a jaw kept below ~0.95 (tools, meat, fire) never enters
       it. Climbers forage fruit and leaves in the trees. */
    o.herbivory = oC('herbivory', o.herbivory + oT('herbivory', 'r:jaw', 0.55 * clamp((tr.jaw - 0.95) / 0.05, 0, 1)) + oT('herbivory', 'r:arboreal', 0.3 * Math.max(0, tr.arboreal - 0.1)), 0, 0.95);
    o.cave = 0;
    o.diving = has(d, 'fishing') ? oC('diving', oT('diving', 'e:coast', 0.6 * e.coast), 0, 0.5) : 0;
    o.brain = oT('brain', 'base', 780) + oT('brain', 't:fire', hs('fire', 230)) + oT('brain', 'r:language', 280 * tr.language) + oT('brain', 'skills', 20 * Math.min(9, d.techs.size)) + oT('brain', 'e:insular', -200 * (e.insular || 0)) + oT('brain', 'soc', so.brain) + oT('brain', 'r:carnivory', 90 * tr.carnivory) + oT('brain', 'r:herbivory', -140 * tr.herbivory * (has(d, 'fire') ? 0.5 : 1))
      /* brain scales with body, here about as body^0.5 at 800 cc: between the slope within a species (~0.3) and across hominin
         species (~0.66, Pilbeam & Gould 1974). Small-bodied habilis and Paranthropus keep small brains, Neanderthals' big bodies
         carry big brains, and island dwarfs lose brain with body (the insular term above is what dwarfing takes beyond that) */
      + oT('brain', 'r:body', 400 * Math.log(Math.max(15, tr.body) / 55))
      /* cultural brain (Muthukrishna et al. 2018): a bigger brain pays where there is much know-how to learn, many people to
         learn it from and long enough to learn it in. Toolkit (beyond the 'skills' term's flat 20 cc per skill) × connected
         numbers (Henrich 2004: from ~1,000 to ~100,000 people) × childhood past an ape's 8 years. Raising the brain lengthens
         the childhood optimum, which raises this term again: the slow, self-feeding rise within H. erectus (Du et al. 2018).
         Fades out between 800 and 1,000 cc: it lifts erectus towards the fossil ~900–1,000 cc but stops short of where language
         takes off with brain size (above 950 cc, see o.language), which at 1,100 cc set off a full Upper Palaeolithic by 800 ka. */
      + oT('brain', 'x:culture', 200 * Math.min(1, d.techs.size / 6) * clamp((Math.log10(Math.max(1, d.total)) - 3) / 2, 0, 1)
        * clamp((tr.childhood - 8) / 4, 0, 1) * clamp((1000 - tr.brain) / 200, 0, 1));
    /* below 950 cc the brain term is gentler: small-brained toolmakers still gain from gesture, calls and teaching (cf. Acheulean
       knapping recruits language areas, Stout & Chaminade 2012), within the cap the brain sets. The group and teaching terms fade
       out between 800 and 1,100 cc (sw), so big-brained peoples keep the calibration that times cultivation, farming and states:
       applied to everyone they lifted Neanderthals and stem sapiens past 50% language early, and farming began ~240 ka */
    const sw = clamp((1100 - tr.brain) / 300, 0, 1);
    /* brain → language: gentle up to 1,100 cc, the range H. erectus filled for a million years (Zhoukoudian, Sangiran, Ngandong
       ~1,000–1,150 cc) without a cultural take-off; steep from 1,100 to 1,250, rejoining the old line (+0.46 at 1,250 cc, then
       1/650 per cc) so heidelbergensis-grade, Neanderthal and sapiens brains keep their calibration. The old line rose from 950 cc:
       once erectus brains reached their fossil sizes, 2 of 5 runs from 2 Ma took off to 1,450 cc, 60–80% language and tens of
       millions of people before 400 ka. */
    const langBrain = b => b < 950 ? (b - 950) / 2500 : b < 1100 ? (b - 950) / 2500 : b < 1250 ? 0.06 + (b - 1100) * 0.4 / 150 : 0.46 + (b - 1250) / 650;
    o.language = oC('language', oT('language', 'base', 0.08) + oT('language', 'r:brain', langBrain(tr.brain)) + oT('language', 'r:sociality', 0.1 * tr.sociality * sw) + oT('language', 't:acheulean', 0.04 * lv('acheulean') * sw) + oT('language', 't:symbolism', hs('symbolism', 0.1)) + oT('language', 't:exchange', hs('exchange', 0.05)), 0, 1);
    o.sociality = oC('sociality', oT('sociality', 'base', 0.2) + oT('sociality', 'r:language', 0.35 * tr.language) + oT('sociality', 'e:open', 0.15 * e.open) + oT('sociality', 'soc', d.social === 'cooperative' ? 0.15 : d.social === 'solitary' ? -0.18 : 0) + oT('sociality', 'x:pack', 0.36 * lv('dogs') * (e.openHunt || 0)) + oT('sociality', 't:agriculture', hs('agriculture', 0.2)), 0, Bio.maxSoc(tr.brain), 'cap');
    o.aggression = oC('aggression', oT('aggression', 'base', 0.48 + (modeOn('thunderdome') ? TD_AGGR : 0)) + oT('aggression', 'soc', so.aggr) + oT('aggression', 'x:langsoc', -0.4 * tr.language * tr.sociality) + oT('aggression', 'e:contacts', 0.03 * Math.min(3, d.contacts || 0)) + oT('aggression', 't:exchange', -0.08 * lv('exchange')) + oT('aggression', 't:burial', -0.05 * lv('burial')), 0, 1);
    o.longevity = oC('longevity', oT('longevity', 'base', 0.15) + oT('longevity', 'r:language', 0.45 * tr.language) + oT('longevity', 'soc', d.social === 'cooperative' || d.social === 'matrilineal' ? 0.15 : 0), 0, 1);
    // life history: bigger brains and more to learn favour slower childhoods (obstetric dilemma → secondary altriciality)
    // Recalibrated (was 7 + (brain − 600) / 90 + 2.5 × language, which made Neanderthals mature slower than sapiens): learning (language)
    // weighs more than brain size, and harsh, cold, high-mortality land favours faster growth (life-history theory; Neanderthal teeth
    // formed faster than ours, Smith et al. 2010). Gives H. erectus ~11, Neanderthals ~15–16 (less with their lineage tempo), African modern foragers ~17–18. The cold term is a
    // calibration (speculative as a cause). No lineage tempo: Neanderthals' shorter childhood than stem sapiens' comes from that cold term.
    /* The cold speeds growth but cannot cut childhood below the years the present brain takes to grow (Bio.maxBrain): uncapped, it
       ratcheted small-brained northern erectus down (shorter childhood → lower brain ceiling → smaller brain → shorter childhood)
       to the 6-year floor and ~570 cc. Neanderthal-sized brains have more slack than the cold takes, so their calibration holds. */
    /* selection for a bigger brain also selects for the slower growth it needs: the childhood optimum looks halfway (CH_LEAD) from
       the present brain to the brain selection favours (o.brain so far, plus the jaw term added below). Tracking only the present
       brain let a lineage whose childhood had settled at its brain's need (cold, or a small-brained founder) sit at its ceiling
       forever: northern erectus at ~730 cc for 400 kyr with a ~980 cc optimum (2 Ma start, seed 4). */
    const CH_LEAD = 0.5, brainAim = o.brain - 120 * (tr.jaw - 0.5), chSel = CH_LEAD * Math.max(0, brainAim - tr.brain) / 110;
    const chRest = 7 + (tr.brain - 600) / 110 + chSel + 4 * tr.language + (d.social === 'cooperative' ? 1 : 0) + (d.arche.has('elves') ? 10 : 0);
    const chCold = Math.min(0, Math.max(-2.5 * clamp((14 - e.meanT) / 16, 0, 1), (tr.brain + 150) / 120 - chRest));
    o.childhood = oC('childhood', oT('childhood', 'base', 7) + oT('childhood', 'r:brain', (tr.brain - 600) / 110) + oT('childhood', 'x:brainsel', chSel) + oT('childhood', 'r:language', 4 * tr.language) + oT('childhood', 'soc', d.social === 'cooperative' ? 1 : 0) + oT('childhood', 'e:temp', chCold) + oT('childhood', 'e:insular', -2.5 * (e.insular || 0)) + oT('childhood', 'elves', d.arche.has('elves') ? 10 : 0), 6, childhoodLimit(d));
    o.dimorph = oC('dimorph', oT('dimorph', 'soc', so.dim) + oT('dimorph', 'r:aggression', 0.15 * (tr.aggression - 0.5)), 1, 1.8); // selection never favours larger females here — but players may
    o.aggression = oC('aggression', o.aggression + oT('aggression', 'r:dimorph', 0.4 * (tr.dimorph - 1.15)) + oT('aggression', 'r:tame', -0.35 * tr.tame), 0, 1);
    // self-domestication: language plus big groups let coalitions punish bullies; settled, trading life adds to it
    o.tame = oC('tame', oT('tame', 'base', 0.08) + oT('tame', 'x:langsoc', 0.5 * tr.language * tr.sociality) + oT('tame', 'soc', d.social === 'bonobo' ? 0.14 : 0) + oT('tame', 't:exchange', 0.08 * lv('exchange')) + oT('tame', 't:agriculture', 0.08 * lv('agriculture')) + oT('tame', 'r:dimorph', -0.1 * (tr.dimorph - 1.15)), 0, 1);
    o.dimorph = oC('dimorph', o.dimorph + oT('dimorph', 'r:tame', -0.15 * tr.tame), 1, 1.8);
    // birth canal: widened by big-headed newborns, narrowed in hot climates, where a broad trunk overheats (Ruff 1994)
    o.pelvis = oC('pelvis', oT('pelvis', 'base', 0.2) + oT('pelvis', 'x:birth', 0.4 * Bio.birthTightness(tr)) + oT('pelvis', 'e:temp', -0.1 * clamp((e.meanT - 18) / 8, 0, 1)), 0.05, 0.9);
    /* fat never pays nothing: food is unreliable everywhere (the floor), dry seasons and winters are lean, and big-brained babies are born
       fat and fed from their mothers' hip and thigh stores (Kuzawa 1998; Lassek & Gaulin 2008). Heat in open country is the main cost */
    o.fat = oC('fat', oT('fat', 'base', 0.15) + oT('fat', 'e:temp', Math.max(-0.05, (8 - e.meanT) / 40)) + oT('fat', 'e:lean', 0.2 * (e.leanDry || 0)) + oT('fat', 'x:infbrain', 0.08 * clamp((tr.brain - 600) / 800, 0, 1))
      + oT('fat', 't:agriculture', hs('agriculture', 0.1)) + oT('fat', 'x:hotopen', -0.15 * e.open * clamp((e.meanT - 18) / 10, 0, 1)), 0.06, 0.85);
    o.throwing = oC('throwing', oT('throwing', 'base', 0.15) + oT('throwing', 'e:open', 0.35 * e.open) + oT('throwing', 't:projectile', 0.3 * lv('projectile')) + oT('throwing', 'r:carnivory', 0.15 * tr.carnivory), 0, 1);
    o.dexterity = oC('dexterity', oT('dexterity', 'base', 0.2) + oT('dexterity', 'r:language', 0.3 * tr.language) + oT('dexterity', 'skills', 0.02 * Math.min(15, d.techs.size)), 0, 1);
    /* digging: raw tubers chewed whole want big molars (Laden & Wrangham 2005, for australopiths); pounded and sliced with stone tools
       they do not (Zink & Lieberman 2016), so Acheulean toolmakers keep little of it. At the full +0.12 it lifted erectus jaws past
       0.95 into the megadont plant-food basin (herbivory, below) and held their brains ~150 cc down for a million years */
    o.jaw = oC('jaw', oT('jaw', 'base', 0.85) + oT('jaw', 't:digging', 0.12 * lv('digging') * (1 - 0.6 * lv('fire')) * (1 - 0.7 * lv('acheulean'))) + oT('jaw', 't:fire', -0.45 * lv('fire')) + oT('jaw', 't:grinding', -0.15 * lv('grinding')) + oT('jaw', 't:pottery', -0.1 * lv('pottery')) + oT('jaw', 'r:herbivory', 0.3 * tr.herbivory)
      + oT('jaw', 'r:dexterity', -0.4 * Math.max(0, tr.dexterity - 0.2)), 0.1, 1); // cutting and pounding food with tools leaves less to chew (Zink & Lieberman 2016)
    o.smell = oC('smell', oT('smell', 'base', 0.35) + oT('smell', 'e:forest', 0.3 * (e.forest || 0)) + oT('smell', 'r:herbivory', 0.15 * tr.herbivory), 0.1, 0.85);
    o.brain += oT('brain', 'r:jaw', -120 * (tr.jaw - 0.5)); // heavy chewing muscles crowd the braincase
    o.body += oT('body', 'a:pyg', -14 * (d.alleles.pyg || 0));
    /* stature follows mass (average proportions, Bio.statureFor), then climate shapes the build: Allen's rule (long limbs and a
       slender frame shed heat, short ones keep it: Ruff 1994), tall, linear herders of hot open country (the Nilotes), and small
       bodies in hot, humid rainforest, where sweat cannot evaporate (Perry & Dominy 2009). Proportions come from the people's own
       traits, not a lineage constant: cold physiology is a stocky, short-limbed body (Neanderthals ~165 cm at ~70 kg), and climbers
       keep long arms on short legs (habilis, the australopiths); long legs belong to the endurance-running body (Bramble & Lieberman
       2004); island dwarfs shorten their limbs even more than their mass (H. floresiensis). */
    o.stature = oC('stature', oT('stature', 'r:body', Bio.statureFor(tr.body)) + oT('stature', 'e:temp', clamp((e.meanT - 12) * 0.6, -8, 8))
      + oT('stature', 'x:hotopen', 6 * e.open * clamp((e.meanT - 18) / 10, 0, 1)) + oT('stature', 'x:humid', -8 * (e.forest || 0) * clamp((e.meanT - 20) / 6, 0, 1))
      + oT('stature', 'r:cold', STAT_COLD(tr)) + oT('stature', 'r:arboreal', STAT_ARB(tr)) + oT('stature', 'r:endurance', STAT_END(tr)) + oT('stature', 'e:insular', -15 * (e.insular || 0)), 95, 215);
    // ---- anatomy & activity (v12): defaults sit near these optima for historical peoples; fantasy extremes need EP ----
    { const L_ = lv, forest = e.forest || 0;
      const predP = clamp((1 - 0.3 * L_('fire') - 0.1 * L_('firewild') - 0.25 * L_('projectile') - 0.15 * L_('shelter') - 0.1 * L_('dogs')) * (e.carn !== undefined ? e.carn : 1), 0, 1.3); // ground-predator pressure: weapons and fire against the local carnivores
      // larger orbits with latitude in Neanderthals and recent humans (Pearce & Dunbar 2012; Pearce et al. 2013); caves and night life too
      o.nightVis = oC('nightVis', oT('nightVis', 'base', 0.15) + oT('nightVis', 'e:lat', 0.45 * clamp((e.absLat - 30) / 35, 0, 1)) + oT('nightVis', 'r:cave', 0.3 * tr.cave) + oT('nightVis', 'e:forest', 0.1 * forest) + oT('nightVis', 'r:nocturn', 0.3 * tr.nocturn) + oT('nightVis', 'x:dusk', 0.35 * tr.nocturn * (e.duskHabitat || 0)), 0, 0.95);
      // humans stay diurnal; only big eyes plus deep cave life pull activity towards dusk (crepuscular at most, without EP)
      o.nocturn = oC('nocturn', oT('nocturn', 'base', 0.03) + oT('nocturn', 'r:nightVis', 0.4 * Math.max(0, tr.nightVis - 0.45)) + oT('nocturn', 'r:cave', 0.35 * Math.max(0, tr.cave - 0.4)) + oT('nocturn', 't:fire', -0.03 * L_('fire')), 0, 0.55);
      // a visual brain competes with the social brain (Pearce et al. 2013, speculative): big eyes favour smaller groups
      o.sociality = oC('sociality', o.sociality + oT('sociality', 'r:nightVis', -0.12 * Math.max(0, tr.nightVis - 0.2)), 0, Infinity);
      // climbing pays in forests full of predators when weapons are few; striding, running and tool use select against it
      o.arboreal = oC('arboreal', oT('arboreal', 'base', 0.06) + oT('arboreal', 'x:canopy', 0.75 * (e.canopyFood || 0)) + oT('arboreal', 'x:forestpred', 0.32 * forest * predP * (1 - 0.5 * L_('hafting'))) + oT('arboreal', 'r:endurance', -0.15 * Math.max(0, tr.endurance - 0.5)) + oT('arboreal', 'r:dexterity', -0.15 * Math.max(0, tr.dexterity - 0.3)) + oT('arboreal', 'skills', -0.01 * Math.min(15, d.techs.size)) + oT('arboreal', 'r:claws', 0.15 * tr.claws)
        + oT('arboreal', 'r:body', 0.3 * clamp((40 - tr.body) / 15, 0, 1)), 0, 0.7); // climbing is cheap for a light body: curved fingers in habilis (OH 62), naledi and luzonensis
      // claws (fantasy; cf. callitrichid tegulae): only deep climbers in forest, and never alongside tool use
      o.claws = oC('claws', oT('claws', 'x:climb', 1.0 * (tr.arboreal - 0.5) * forest * (1 - tr.dexterity)) + oT('claws', 'skills', -0.01 * Math.min(15, d.techs.size)), 0, 0.6);
      o.dexterity = oC('dexterity', o.dexterity + oT('dexterity', 'r:arboreal', -0.2 * Math.max(0, tr.arboreal - 0.1)) + oT('dexterity', 'r:claws', -0.4 * tr.claws), 0, 1);
      // torpor (fantasy; cf. Cheirogaleus, which sleeps out the hot dry season): fat folk facing a long lean season, a hard winter
      // (unless warm clothing gets them through) or a long dry season, without food stores; it pays less the bigger the body
      const lean = Math.max(clamp(-e.meanT / 15, 0, 1) * (1 - 0.4 * L_('tailored')), e.leanDry || 0);
      o.torpor = oC('torpor', oT('torpor', 'x:lean', 1.2 * (tr.fat - 0.55) * lean * (1 - 0.5 * L_('storage')) * Math.min(1.3, torpMass(tr))) + oT('torpor', 't:agriculture', -0.1 * L_('agriculture')), 0, 0.45);
      o.fat = oC('fat', o.fat + oT('fat', 'r:torpor', 0.3 * tr.torpor), 0, 1);  // hibernators must fatten first
      o.brain += oT('brain', 'r:torpor', -120 * tr.torpor);                     // a brain that needs steady glucose sits badly with months of torpor (speculative)
    }
    /* no lineage tendencies ('lin'): what once was a fixed per-lineage pull (Paranthropus diet, jaw and brain; habilis climbing and
       small brain; Neanderthal and Denisovan developmental tempo; Luzon dwarfing) now comes from the people's own jaw, diet, body
       and climbing, and from the land (oceanic islands: insularity). Phylogenetic inertia shows as the slow trait time constants (TC). */
    // larger populations favour social cognition
    // character displacement (Brown & Wilson 1956): where another lineage shares the land and the food, diets diverge — the meat-or-plant
    // optimum is pushed away from that of the most-overlapping co-occurring people of a different lineage (d.dispNb, set in step)
    const nbD = d.dispNb;
    if (nbD && nbD.s > 0.02) {
      const push = 0.15 * nbD.s;
      o.herbivory = oC('herbivory', o.herbivory + oT('herbivory', 'nb', push * Math.tanh((tr.herbivory - nbD.h) / 0.08)), 0, 0.95);
      o.carnivory = oC('carnivory', o.carnivory + oT('carnivory', 'nb', push * Math.tanh((tr.carnivory - nbD.c) / 0.08)), 0, 0.8);
      // and the use of the canopy: climbers beside striding open-country folk keep to the trees (habilis beside erectus)
      if (nbD.a !== undefined) o.arboreal = oC('arboreal', o.arboreal + oT('arboreal', 'nb', push * Math.tanh((tr.arboreal - nbD.a) / 0.1)), 0, 0.7);
    }
    o.language = oC('language', o.language + oT('language', 'e:network', 0.04 * Math.log10(Math.max(1, neInst(d) / (d.kLift || 1) / 3000))), 0, langCap(d), 'cap'); /* network size in the old calibration (see FOR_LIFT) */
    if (foreign(d)) ManyKinds.anchor(d, o, oT); // other kinds: their own life history and social life (Many Kinds)
    return o;
  }
  // the optima with what moves each of them: { o, why: { trait: [[source, effect, limit?], …] } }. Effects are in the trait's
  // own units; a 'clamp' entry is what a limit took off or added, its third field 'cap' (a ceiling set by another trait,
  // see traitCap), 'max' or 'min' (the trait's own range).
  function optimaWhy(d) { OREC = {}; try { return { o: optima(d), why: OREC }; } finally { OREC = null; } }
  // ---------------- ceilings set by other traits ----------------
  // One place for every ceiling a trait can meet (enforceLinks and traitReq read these same functions). Returns null where only
  // the trait's own range limits it, or { cap, by: [[source, its value, what it gives]], more: [[source, change, gain]] }:
  // 'by' names what sets the ceiling now, 'more' what one step of each would add to it (worked out from the same function).
  const TCAP = {
    brain: tr => Bio.maxBrain(tr.childhood),
    sociality: tr => Bio.maxSoc(tr.brain),
    carnivory: tr => 1.1 - tr.herbivory,
    herbivory: tr => 1.1 - tr.carnivory,
    dexterity: tr => 1 - 0.6 * (tr.claws || 0),
  };
  const TCAP_NOTE = { brain: T('A brain can only grow as large as the years of childhood allow.'), language: T('Language can only go as far as the brain allows.'), sociality: T('Group size is limited by the social brain (Dunbar).'),
    carnivory: T('A gut cannot specialise in both meat and plants.'), herbivory: T('A gut cannot specialise in both meat and plants.'), dexterity: T('Claws get in the way of fine grips.') };
  const TCAP_BY = { brain: 'childhood', sociality: 'brain', carnivory: 'herbivory', herbivory: 'carnivory', dexterity: 'claws', language: 'brain' };
  const langCap = d => Math.min(1, Bio.maxLang(d.traits.brain) + 0.08 * (d.alleles.foxp || 0));
  function childhoodLimit(d) { return d.arche.has('elves') ? TRAITS.childhood.max : 20; }
  function traitCap(d, k) {
    if (k === 'childhood' && !d.arche.has('elves')) return { cap: 20, max: TRAITS.childhood.max, by: [], more: [], note: T('The Elves destiny allows childhood to extend beyond 20 years.') };
    const src = TCAP_BY[k]; if (!src) return null;
    const tr = d.traits, sd = TRAITS[src], capAt = k === 'language' ? t => Math.min(1, Bio.maxLang(t.brain) + 0.08 * (d.alleles.foxp || 0)) : TCAP[k];
    const cap = k === 'language' ? langCap(d) : capAt(tr);
    const by = [['r:' + src, tr[src], k === 'language' ? Bio.maxLang(tr.brain) : cap]], more = [];
    // one step of the trait behind the ceiling, in whichever direction lifts it
    for (const dir of [1, -1]) {
      const t2 = Object.assign({}, tr, { [src]: clamp(tr[src] + dir * sd.step, sd.min, sd.max) }), gain = capAt(t2) - cap;
      if (gain > 1e-9) { more.push(['r:' + src, t2[src] - tr[src], gain]); break; }
    }
    if (k === 'language') { const f = d.alleles.foxp || 0; if (f > 0.001) by.push(['a:foxp', f, 0.08 * f]); if (f < 0.999 && cap < 1) more.push(['a:foxp', 1 - f, Math.min(1, Bio.maxLang(tr.brain) + 0.08) - cap]); }
    const out = { cap, by, more, max: TRAITS[k].max, note: TCAP_NOTE[k] };
    // fuel, not growth: past 1,050 cc a bigger brain cannot be bought without cooking or a meat diet (selection is not held by it)
    if (k === 'brain' && !has(d, 'fire') && tr.carnivory < 0.5) out.gate = { at: 1050, carnivory: tr.carnivory };
    return out;
  }
  const fireOrShelter = d => has(d, 'fire') || has(d, 'shelter');
  // vitamin D in the diet (0–1): fish and sea mammals on the coast, plenty of fresh meat; cereal farming dilutes it
  function vitD(d) { return clamp(1.2 * (d.env.coast || 0) * d.techs.level('fishing') + 2 * Math.max(0, d.traits.carnivory - 0.3), 0, 1) * (1 - 0.7 * d.techs.level('agriculture')); }
  // lean seasons: cold winters, or a long dry season in seasonal tropics (savanna, dry forest, scrub; what Cheirogaleus medius sleeps through)
  const DRY_LEAN = { 8: 0.4, 9: 0.3, 10: 0.6, 11: 0.7, 12: 0.9 };
  function dryLean(T, bi) { const x = DRY_LEAN[bi]; return x ? x * clamp((T - 12) / 8, 0, 1) : 0; }
  function leanAt(T, bi) { return Math.max(clamp((5 - T) / 20, 0, 1), dryLean(T, bi)); }
  // torpor saves most in small bodies (high mass-specific metabolism, little room for fat): 1 at ~55 kg
  function torpMass(tr) { return clamp(Math.sqrt(55 / Math.max(10, tr.body)), 0.4, 1.6); }
  const TC = { cold:70000, fur:250000, altitude:40000, skin:50000, body:60000, endurance:80000, tropImm:40000, crowdImm:30000, mhc:60000,
    carnivory:200000, herbivory:200000, cave:100000, diving:50000, brain:190000, language:230000, sociality:100000, aggression:120000, longevity:150000, childhood:120000, dimorph:80000,
    tame:90000, pelvis:60000, stature:60000, fat:30000, throwing:70000, dexterity:120000, jaw:60000, smell:80000,
    nightVis:80000, nocturn:120000, arboreal:150000, claws:200000, torpor:200000 };
  /* How fast a trait falls back once it is above where selection wants it, as a share of the rate it is gained at (1 = as fast).
     Excess that costs little to carry is lost by relaxed selection and drift, slowly (olfactory receptor genes decay over millions
     of years); excess that costs every day (a big body or heavy fur in heat, a jaw that crowds the braincase) goes fast.
     costly to lose quickly: expensive tissue, knowledge, immune memory (brain, language, crowdImm, mhc, longevity).
     arboreal: phylogenetic inertia. Climbing anatomy (curved fingers, long arms, a mobile shoulder) lingered for millions of years after
     bipedalism (Lucy, habilis, naledi, floresiensis); this slow loss, not a lineage constant, keeps habilis in the trees */
  const KEEP = { brain: 0.2, language: 0.2, crowdImm: 0.2, mhc: 0.2, longevity: 0.2, altitude: 0.1,
    smell: 0.3, dexterity: 0.3, nightVis: 0.4, throwing: 0.5, endurance: 0.5, pelvis: 0.5, cold: 0.6, arboreal: 0.25, childhood: 0.6, sociality: 0.7 };
  const SLOW_DOWN = new Set(['brain', 'language', 'crowdImm', 'mhc', 'longevity']); // on islands these shrink at full pace (island dwarfing)
  const keepOf = (d, k) => KEEP[k] === undefined ? 1 : d.env.island && (SLOW_DOWN.has(k) || k === 'body') ? 1 : KEEP[k];
  // the time constant (years) with which selection removes a deviation of a trait: above the optimum (up) or below it
  function tcOf(d, k, up) {
    const tc = k === 'skin' && has(d, 'agriculture') ? 9000 : (k === 'body' || k === 'brain') && d.env.island ? 35000 : TC[k];
    return up ? tc / keepOf(d, k) : tc;
  }
  /* how firmly selection holds a trait at its optimum: the years over which a boost fades (e-folding), and a grade 1–3
     (1 firm: under ~60 kyr, 3 loose: over ~250 kyr). up: a boost upwards (the default when the trait sits at its optimum) */
  function selHold(d, k, up) { const y = tcOf(d, k, up); return { years: y, grade: y < 60000 ? 1 : y <= 250000 ? 2 : 3 }; }
  // where natural selection is pulling a trait now, and how fast (per 1,000 years), for the Biology tab
  function selPull(d, k, O) { /* O: optima already worked out for d, to save doing it again for every trait */
    const o = (O || optima(d))[k], v = d.traits[k];
    if (o === undefined) return null;
    const tc = tcOf(d, k, false);
    let rate = (o - v) * Math.min(1, 1000 / tc);
    const slowLoss = rate < 0 && keepOf(d, k) < 1;
    if (slowLoss && k === 'mhc') rate = mhcFall(o, v, mhcSmallNe(d)) * Math.min(1, 1000 / tc);
    else if (slowLoss) rate = (o - v) * Math.min(1, 1000 / tcOf(d, k, true));
    return { opt: o, rate, slowLoss, highAlt: d.env.highAlt || 0, hold: selHold(d, k, v >= o - TRAITS[k].step * 0.5) };
  }
  /* gene flow as a force on traits, beside selection: d.gf.m is the share of the gene pool that incomers replace per 1,000
     years and d.gf.t[k] × 1/m the mean trait value they bring (moving averages over ~GF_TAU years of contact, gene flow from
     contactPair, trade partners, sea lanes and absorbed captives alike). A people's own Openness sets how many outsiders
     marry in (contactPair), so it is the player's lever against this pull. */
  const GF_TAU = 3000;
  function flowTick(d, dt) {
    const G = d.gfAcc, F = d.gf || (d.gf = { m: 0, t: {} }), a = Math.min(1, dt / GF_TAU), sc = 1000 / Math.max(1, dt);
    const m = G ? G.m : 0;
    F.m += (m * sc - F.m) * a;
    for (const k of TRAIT_KEYS) { const x = G && G.t[k] !== undefined ? G.t[k] * sc : 0; F.t[k] = (F.t[k] || 0) + (x - (F.t[k] || 0)) * a; }
    if (G) { G.m = 0; G.t = {}; }
  }
  // where gene flow is pulling a trait now (per 1,000 years), for the Biology tab: towards the incomers' mean, at the rate they arrive
  function flowPull(d, k) {
    const F = d.gf; if (!F || !(F.m > 1e-4) || F.t[k] === undefined) return null;
    const to = clamp(F.t[k] / F.m, TRAITS[k].min, TRAITS[k].max), v = d.traits[k];
    return { to, m: F.m, rate: (to - v) * (1 - Math.exp(-F.m)) };
  }
  /* selection and gene flow together, as the Biology tab forecasts them: dv/dt = s·(opt − v) + g·(to − v), solved over yrs
     years (s from selPull, g the incomers' rate). Returns the value then and where the two forces balance */
  function traitForecast(d, k, yrs, O) {
    const p = selPull(d, k, O), f = flowPull(d, k), v = d.traits[k];
    const so = p ? p.opt : v, s = p && Math.abs(p.opt - v) > 1e-9 ? Math.max(0, p.rate / (p.opt - v)) : p ? Math.min(1, 1000 / tcOf(d, k, false)) : 0;
    const g = f ? f.m : 0, tot = s + g;
    if (!(tot > 1e-9)) return { v, eq: v, sel: p, flow: f };
    const eq = (s * so + g * (f ? f.to : v)) / tot, x = yrs / 1000;
    return { v: eq + (v - eq) * Math.exp(-tot * x), eq, sel: p, flow: f };
  }
  function naturalSelection(d, dt) {
    const o = optima(d), tr = d.traits;
    for (const k of TRAIT_KEYS) {
      if ((foreign(d) && !ManyKinds.traitOpen(d,k)) || !Bio.rel(d, k)) continue; // not yet relevant: no selection, no drift
      let delta = (o[k] - tr[k]), tc = tcOf(d, k, false);
      if (delta < 0 && k === 'mhc' && !d.env.island) delta = mhcFall(o.mhc, tr.mhc, mhcSmallNe(d));
      else if (delta < 0) tc = tcOf(d, k, true); // excess fades at the trait's own pace (KEEP); altitude: Tibetans and Andeans living low keep it
      const def = TRAITS[k], limit = k === 'childhood' ? childhoodLimit(d) : def.max;
      const ceiling = k === 'childhood' ? Math.max(limit, tr[k]) : limit; // inherited long childhoods can recede gradually
      tr[k] += delta * Math.min(1, dt / tc);
      tr[k] += gauss() * (limit - def.min) * 0.004 * Math.sqrt(dt / 1000) * Math.sqrt(300 / Ne(d));
      tr[k] = clamp(tr[k], def.min, ceiling);
    }
    enforceLinks(d);
  }
  // hard developmental constraints between traits
  function enforceLinks(d) {
    const tr = d.traits;
    tr.brain = Math.min(tr.brain, TCAP.brain(tr));
    tr.language = Math.min(tr.language, langCap(d));
    tr.sociality = Math.min(tr.sociality, TCAP.sociality(tr));
    if (tr.carnivory + tr.herbivory > 1.1) { const f = 1.1 / (tr.carnivory + tr.herbivory); tr.carnivory *= f; tr.herbivory *= f; }
    tr.dexterity = Math.min(tr.dexterity, dexCap(d)); // claws get in the way of precision grips
  }
  function dexCap(d) { return TCAP.dexterity(d.traits); }
  // anatomy & activity (v12): tradition-point and war-strength factors (fantasy routes; modest, zero at the human defaults)
  function anatCP(tr) { return (1 - 0.12 * Math.max(0, tr.arboreal - 0.1) - 0.2 * tr.claws) * (1 - 0.3 * tr.torpor); } // time in trees and months asleep are not spent learning
  function anatWar(tr) { return 0.25 * Math.max(0, tr.nocturn - 0.05) * tr.nightVis + 0.1 * tr.claws - 0.3 * tr.torpor; } // night raids (cf. dawn raids in ethnography); claws (fantasy); sleeping camps (fantasy)

  // ---------------- points ----------------
  /* Game modes (S.mode, chosen on the New Game screen, saved with the game; both off by default and in older saves).
     There used to be a deep-time pacing bonus here: the guided people earned EP and TP ×3 before 200 ka (easing to ×1 by 50 ka),
     which other peoples never got. With it a greedy guided people took over the world (playtest 23 Nov 2026;
     tools/test-player-dominance.cjs): every living person descended from them by ~650 ka in all 1 Ma runs, 77–100% by 150 ka
     from 400 ka, with pottery, copper and horses ~60 kyr before any unguided people. By default your people now earn what
     any people in their place would (the same rules for everyone). The deep past still moves quickly (a step is 250 years),
     and ~0.08 EP per kyr buys a trait step every 20–40 kyr (80–160 steps); players who want more can pick Guided from Above.
       guided ("Guided from Above"): the easy option, a declared ×2 on the guided people's EP and TP income only.
       thunderdome: world rules for every people, AI and yours alike: a higher aggression optimum, readier war, and peoples
         that branch more often (lower regional-split share, shorter cooldown, smaller isolates). No change to points. */
  const GUIDED_MUL = 2;
  const modeOn = k => !!(S.mode && S.mode[k]);
  function paceMul() { return modeOn('guided') ? GUIDED_MUL : 1; } // the guided people's point multiplier (name kept: taboos.js reads it)
  const TD_AGGR = 0.12, TD_WAR = 0.06; // Thunderdome: + aggression optimum, + base war pressure (regionSplitShare: × 0.6)
  const splitCool = () => modeOn('thunderdome') ? 15000 : 30000; // years after a split or merge before a people can branch again by region
  /* Tradition points come from people and how they are connected, not from the skills they already own. Each skill owned used to
     add 6% without limit and farming ×3, copper ×1.1, bronze ×1.45 and states ×2.5 on purchase, so every purchase raised the income
     that bought the next: a guided people paid for farming to empire in ~3 kyr of the last interglacial (24 Nov 2026). Farming and
     states pay through the numbers they feed instead: above CP_POP people income grows with √(people ÷ CP_POP), more innovators and
     denser exchange; the per-skill bonus counts at most CP_SKILLS skills (a full forager kit) */
  const CP_SKILLS = 25, CP_POP = 1e7;
  const cpPop = d => Math.sqrt(Math.max(1, d.total / CP_POP));
  const EP_CAP = 40, CP_SOFT = 0.25, CP_HARD = 2; // evolution points only: a quarter of excess income is banked, up to twice EP_CAP
  /* Recorded knowledge (d.know, in billions of literate person-years): what industry builds on. It grows with the number of people
     who live with writing, more under states (archives, schools, scribes), and spreads to literate neighbours (diffuse) and to
     daughter peoples. A big literate people gets there sooner than a small one, whenever it lives: no date and no fixed wait.
     KNOW_IND: in two no-player Holocenes (seed 1) the leading literate people held ~200 by 3.3 ka (140M people) and by 1 ka
     (75M), and 275–795 at the present, so 200 never holds the Holocene back; what times industry is the steam engine before it
     (js/states-techs.js: invented where chartered trade and printing are old, more readily the more is recorded). A guided
     people that grows large and literate early earns it sooner. */
  const KNOW_IND = 200;
  const knowRate = d => d.total * d.techs.level('writing') * (0.25 + 0.75 * d.techs.level('states')) * (1 + d.techs.level('computing')) / 1e9; // computers: knowledge twice as fast
  const knowSeed = d => knowRate(d) * techAge(d, 'writing') * 0.5; // saves from before d.know: about half the present rate since writing began
  function accrue(d, dt) {
    const m = d.m || Bio.mods(d), tr = d.traits, so = SOCIAL[d.social];
    const mine = d.id === S.trackedId, pace = mine ? paceMul(S.t) : 1;
    const ep0 = dt / 16000 * (1 + 0.12 * Math.log10(d.total + 1)) * (25 / genTime(d)) * m.ep, ep = ep0 * pace;
    // cumulative culture: needs brains, language and — above all — many connected people
    const it = intel(d), lg = d.traits.language;
    const pf = Math.pow(Math.max(0.5, Math.log10(d.total / (d.kLift || 1) + 10) - 3), 1.5); // headcount in the old calibration (see FOR_LIFT)
    /* There was also an "archaic tinkering" floor here for the people you guide only (+0.45 in the language term, fading out
       as language passed 40%): ×3–4 tradition points before language, on top of the ×3 pacing. Like the pacing it was a bonus
       no other people had, and it was what let a guided erectus people out-invent and replace every other group by ~650 ka
       (tools/test-player-dominance.cjs: 1 Ma European erectus, 99–100% of all people with it, 10–65% without). Removed for the
       same reason; giving it to everyone instead would move the whole Lower Palaeolithic calibration. */
    // Electrified schools and laboratories let an industrial people direct several projects within a lifetime.
    const researchCapacity = 1 + 12 * d.techs.level('electricity') * d.techs.level('schooling') * d.techs.level('industry');
    const cp = researchCapacity * (foreign(d) ? .28 + .9 * ManyKinds.val(d,'care') : 1) * (d.dependency && !['Pluralist','Tributary'].includes(d.dependency.regime) ? .75 : 1) * pace * dt / 1000 * 0.1 * (0.3 + 2 * it * it) * (0.15 + 2.5 * lg * lg) * pf * cpPop(d) * (1 + 0.06 * Math.min(CP_SKILLS, d.techs.size))
      * (has(d, 'symbolism') ? 1.2 : 1) * (has(d, 'exchange') ? 1.25 : 1)
      * so.cp * m.cp * (d.trade && d.trade.length ? 1 + 0.08 * Math.min(3, d.trade.length) : 1) * (0.6 + 0.8 * tr.sociality) * (1 + 0.6 * tr.longevity) * (1 - 0.35 * tr.aggression) * (0.55 + 0.045 * tr.childhood) * (1 + 0.1 * d.techs.level('labour')) * (1 + 0.25 * tr.dexterity) * (1 + 0.15 * tr.tame) * anatCP(tr);
    d.EP += ep; d.CP += cp;
    d.know = (d.know === undefined ? knowSeed(d) : d.know) + knowRate(d) * dt;
    if (mine && d.policy.auto) d.autoEP = Math.min(12, (d.autoEP || 0) + ep0); // "Let selection guide": what an unguided people would spend
    d.epRate = ep / dt * 1000; d.cpRate = cp / dt * 1000; // per 1,000 years (for the UI)
    // Tradition points accumulate without a storage cap or overflow conversion.
    delete d.cpCap;
    if (mine && d.expGoal) {
      if (d.dens[d.expGoal.c] > 2) delete d.expGoal;
      else { const sp = sponsorPlan(d, d.expGoal.c); if (sp && sp.cost) d.expGoal.cost = sp.cost; }
    }
    // evolution points retain their soft cap (EP_CAP): above it a quarter of new EP is banked, up to twice the cap; the rest is lost
    if (d.EP > EP_CAP) { const pe = d.EP - ep, hardE = EP_CAP * CP_HARD; d.EP = Math.min(hardE, pe <= EP_CAP ? EP_CAP + (d.EP - EP_CAP) * CP_SOFT : Math.min(pe, hardE) + ep * CP_SOFT); }
  }
  // deliberate bets (v13): a step that would open land your people cannot yet live in, just beyond their range, costs 40% less:
  // cold tolerance (cold, fur, fat) where the next land is too cold, altitude where it is too high. Selection pulls such traits
  // only towards the climate people already live in, so these are bets against the current optimum that can pay with new land.
  const FRONT = { cold: 'frontCold', fur: 'frontCold', fat: 'frontCold', altitude: 'frontHigh' };
  const frontier = (d, k, dir) => dir > 0 && FRONT[k] && d.env && (d.env[FRONT[k]] || 0) >= 0.2;
  function traitCost(d, k, dir) { const c = TRAITS[k].cost; return d && d.id === S.trackedId && frontier(d, k, dir === undefined ? 1 : dir) ? Math.round(c * 0.6 * 10) / 10 : c; }
  function traitReq(d, k, dir) {
    if (foreign(d) && !ManyKinds.traitOpen(d,k)) return T('Unavailable with this body plan');
    const tr = d.traits;
    if (dir > 0 && !Bio.rel(d, k)) { const w = Bio.relWhy(d, k); return w ? T('Latent: {why}', { why: w }) : T('Not yet relevant'); }
    if (k === 'language' && dir > 0 && tr.language + TRAITS.language.step > langCap(d) + 1e-9) return T('Needs a bigger brain (max {pct}% at {cc} cc)', { pct: Math.round(langCap(d) * 100), cc: Math.round(tr.brain) });
    if (k === 'sociality' && dir > 0 && tr.sociality + TRAITS.sociality.step > Bio.maxSoc(tr.brain) + 1e-9) return T('Dunbar limit: a bigger brain is needed for larger groups');
    if ((k === 'carnivory' || k === 'herbivory') && dir > 0 && tr.carnivory + tr.herbivory + TRAITS[k].step > 1.1 + 1e-9) return T('Cannot specialise in both meat and plants');
    if (k === 'brain' && dir > 0 && tr.brain + TRAITS.brain.step > Bio.maxBrain(tr.childhood)) return T('A bigger brain needs a longer childhood to grow (max {cc} cc at {yrs} yrs)', { cc: Math.round(Bio.maxBrain(tr.childhood)), yrs: tr.childhood.toFixed(1) });
    if (k === 'brain' && dir > 0 && tr.brain >= 1050 && !foreign(d) && !has(d, 'fire') && tr.carnivory < 0.5) return T('Cooking (fire) or a meat diet to fuel a bigger brain');
    if (k === 'dexterity' && dir > 0 && tr.dexterity + TRAITS.dexterity.step > dexCap(d) + 1e-9) return T('Claws get in the way of fine grips (max {pct}% with these claws)', { pct: Math.round(dexCap(d) * 100) });
    if (k === 'childhood' && dir > 0 && tr[k] >= childhoodLimit(d) && !d.arche.has('elves')) return T('The Elves destiny allows childhood to extend beyond 20 years.');
    const def = TRAITS[k], v = tr[k] + def.step * dir;
    if ((k === 'childhood' || k === 'longevity') && dir > 0 && tr[k] < def.max) return null; // allow the final fractional step
    if (v > def.max + 1e-9 || v < def.min - 1e-9) { const fv = x => def.unit ? Math.round(x) + ' ' + def.unit : Math.round(x * 100) + '%'; return dir > 0 ? T('Already at the maximum ({v})', { v: fv(def.max) }) : T('Already at the minimum ({v})', { v: fv(def.min) }); }
    return null;
  }
  function buyTrait(d, k, dir, free) {
    if (!d || !d.alive) return false; // a people that died out (its cell arrays are freed) buys nothing
    const c = traitCost(d, k, dir);
    if (traitReq(d, k, dir)) return false;
    if (!free && d.EP < c) return false;
    if (!free) d.EP -= c;
    if (!free && d.id === S.trackedId) { const b = d.bought || (d.bought = {}); b[k] = (b[k] || 0) + dir; } /* the player's investments (net steps per trait) */
    d.traits[k] = clamp(d.traits[k] + TRAITS[k].step * dir, TRAITS[k].min, k === 'childhood' && dir > 0 ? childhoodLimit(d) : TRAITS[k].max);
    enforceLinks(d);
    if (k === 'arboreal' && d.traits.arboreal >= 0.5) d.seen.claws = true;
    updateArche(d);
    d.kDirty = true;
    return true;
  }
  // learning what neighbours already practise is far cheaper; partial proficiency also counts
  function techCost(d, id) {
    const T = TECH[id], nb = (d.nbLv && d.nbLv[id]) || 0, own = d.techs.level(id);
    const ember = id === 'fire' ? 1 - 0.4 * d.techs.level('firewild') : 1; // embers carried from wildfires: half-way to keeping a hearth
    return Math.max(1, Math.round(T.cost / (foreign(d) ? Math.max(.01,ManyKinds.fit(d,id)) : 1) * (1 - 0.8 * nb) * (1 - 0.6 * own) * ember * techPremium(d, id))); // whole points: the price shown is the price checked
  }
  /* The rate (per kyr) at which an unguided people takes up a skill under its present conditions, for the skills whose timing
     conditions set (AI_RATE, STAGE_RATE, settling, farming without native crops); null for the rest. aiSpend rolls against it. */
  function condRate(d, id) {
    if (id === 'fire' && S.t > EARLY.fire) return 0.002; // rare independent invention per kyr; also sets the guided price
    if (id === 'agriculture') return hasDomKind(d, 'c:') ? null : 0.35 * cropReady(d).r * domPotential(d) * clamp(Math.log10(d.total + 1) - 3.5, 0.2, 1.5) * (0.5 + d.techs.level('storage')); // independent invention: native domesticates, numbers, settling
    if (id === 'storage') { const sp = sedentPressure(d); return 0.2 * sp * sp * climSettle() * (1 + 1.5 * ((d.nbLv || {}).storage || 0)); } // only rich wild larders in a settled climate support villages
    if (AI_RATE[id]) return AI_RATE[id](d);
    if (TECH[id].rate) return TECH[id].rate(d); // the later state-age skills (js/states-techs.js)
    if (STAGE_RATE[id]) return STAGE_RATE[id] * stagePressure(d) * (1 + 1.5 * ((d.nbLv || {})[id] || 0)) * (d.m ? d.m.stage : 1) * (id === 'states' && !hasCereal(d) ? 0.35 : 1); // secondary state formation near existing states; root-crop states are rarer
    return null;
  }
  /* The same conditions for the people you guide, as a price instead of a wait (playtest 23 Nov 2026: a greedy player bought
     pottery, copper, monuments and religion long before any unguided people could, and each added to capacity, growth and
     tradition points). Unguided peoples wait for conditions; you may buy ahead of them, at a premium that grows the less
     your conditions favour the skill: ×1 where an unguided people in your place would likely take it up within ~10 kyr
     (rate ≥ PREM_REF per kyr), √(PREM_REF / rate) below that, at most ×PREM_MAX. A paid push, scaled by how far it runs
     against the grain; never a ban. */
  const PREM_REF = 0.1, PREM_MAX = 4;
  function techPremium(d, id) {
    if (!isGuided(d)) return 1;
    const r = condRate(d, id);
    return r === null ? 1 : clamp(Math.sqrt(PREM_REF / Math.max(1e-6, r)), 1, PREM_MAX);
  }
  // a skill of too little use where a people lives fades from practice (see the forgetting in the culture step), so it is
  // not offered: bought, it would be lost again within a few thousand years and its points wasted
  const USE_MIN = 0.35;
  const techIdle = (d, id) => useOf(d, id) < USE_MIN;
  function buyTech(d, id) {
    if (!d || !d.alive) return false;
    const TK = TECH[id], cost = techCost(d, id);
    if (has(d, id) || TK.req(d) || d.CP < cost || techIdle(d, id)) return false;
    d.CP -= cost; addTech(d, id);
    const notable = ['fire', 'symbolism', 'cultivation', 'agriculture', 'copper', 'boats', 'projectile', 'tailored', 'metallurgy', 'states', 'industry', 'dogs', 'navigation', 'horses', 'pottery', 'irrigation'];
    if (d.id === S.trackedId || notable.includes(id)) {
      const first = !S.demes.some(x => x !== d && x.alive && x.techs.level(id) >= 0.5);
      if (first || d.id === S.trackedId) log('culture', first ? T('{name} invent {tech} — a world first.', { name: d.name, tech: TK.n.toLowerCase() }) : T('{name} adopt {tech}.', { name: d.name, tech: TK.n.toLowerCase() }), d.lat, d.lon, first && notable.includes(id), first ? '💡' : null);
    }
    return true;
  }
  // ---------------- social systems ----------------
  S.techIdle = techIdle; S.USE_MIN = USE_MIN;
  function socialReq(d, k) {
    const so = SOCIAL[k];
    if (d.social === k) return T('Current system');
    if (S.t > d.socialT - Bio.SOCIAL_COOLDOWN && d.socialT !== S.t0 && d.socialT !== 1000000 /* saves from before the start date was used */) return T('Social change takes time ({n} kyr)', { n: Math.round((Bio.SOCIAL_COOLDOWN - (d.socialT - S.t)) / 1000) });
    return so.req ? so.req(d) : null;
  }
  function buySocial(d, k, free) {
    if (socialReq(d, k)) return false;
    const F = Bio.socialFit(d, k);
    if (!free && (d.EP < F.ep || d.CP < F.cp)) return false;
    if (!free) { d.EP -= F.ep; d.CP -= F.cp; }
    d.social = k; d.socialT = S.t; d.kDirty = true; updateArche(d);
    if (d.id === S.trackedId) log('genetic', T('{name} shift to {system}.', { name: d.name, system: SOCIAL[k].n.toLowerCase() }), d.lat, d.lon, false);
    return true;
  }
  // ---------------- your people: the population you guide and every group descended from it ----------------
  // d.pl marks them (inherited by split-offs, colonies and hybrids); d.archeSt lists destinies they already held when
  // they became yours, which do not count as fulfilled. S.plStart: when and where you started (regions, milestones already met).
  const isPl = d => !!(d && d.pl);
  function markPl(d) {
    if (!d || d.pl) return;
    d.pl = true; d.archeSt = [...(d.arche || [])];
    const first = !S.plStart;
    const P = S.plStart || (S.plStart = { t: S.t, regions: [], had: {} });
    if (!P.regions.includes(d.region)) P.regions.push(d.region);
    if (first) { const ds = alive().filter(x => x.pl); for (const M of MILESTONES) if ((!S.milestones || S.milestones[M.id] === undefined) && (!M.scn || M.scn.includes(S.scenario)) && M.test(d, ds)) P.had[M.id] = true; }
  }
  function inheritPl(child, ...parents) {
    if (!parents.some(p => p && p.pl)) return;
    const st = new Set();
    for (const p of parents) if (p) { for (const id of (p.arche || [])) st.add(id); for (const id of (p.archeSt || [])) st.add(id); }
    child.pl = true; child.archeSt = [...st];
  }
  const newRegions = ds => { const home = (S.plStart && S.plStart.regions) || []; return new Set(ds.map(x => x.region).filter(r => !home.includes(r))).size; };
  const SITE_CELLS = {};
  function siteCells(k, lat, lon, km) {
    if (SITE_CELLS[k]) return SITE_CELLS[k];
    const out = [];
    for (let q = 0; q < W.landIdx.length; q++) { const c = W.landIdx[q]; if (Math.abs(LAT[c] - lat) * 111 < km && W.gcDist(LAT[c], LON[c], lat, lon) < km) out.push(c); }
    return (SITE_CELLS[k] = out);
  }
  const reached = (ds, cells) => ds.some(x => cells.some(c => x.dens[c] > 0));
  // ---------------- milestones (for the people you guide and their offshoots) ----------------
  // scn: only in these scenarios. Milestones your people already meet when you first pick them are not offered.
  const MILESTONES = [
    { id:'fire', d:T('Cooking, warmth and protection at night: more food from tubers and meat.'), n:T('Master fire'), pts:5, test:(d, ds) => ds.some(x => has(x, 'fire')) },
    { id:'reg3', d:T('Your lineage has spread across three regions of the world.'), n:T('Live in 3 regions'), pts:5, test:(d, ds) => newRegions(ds) >= 2 },
    { id:'symbol', d:T('Ochre, beads and art: shared symbols bind groups together.'), n:T('Symbolic culture (ochre, beads & art)'), pts:10, test:(d, ds) => ds.some(x => has(x, 'symbolism')) },
    { id:'contact', d:T('Your people have met a different human lineage.'), n:T('Meet another lineage'), pts:5, test:(d) => (d.contacts || 0) >= 1 },
    { id:'genes', d:T('At least 1% of your ancestry now comes from another lineage.'), n:T('Carry ≥1% DNA from another lineage'), pts:10, test:(d) => 1 - (d.anc[d.lineage] || 0) >= 0.01 },
    { id:'reg6', d:T('Your lineage lives across six regions of the world.'), n:T('Live in 6 regions'), pts:15, test:(d, ds) => newRegions(ds) >= 5 },
    { id:'sea', d:T('Your people crossed open water to settle new land.'), n:T('Settle land across open sea'), pts:15, test:(d, ds) => ds.some(x => (x.region === 13 || x.region === 16) && !S.plStart.regions.includes(x.region)) || !!S.colonised },
    { id:'americas', d:T('Your lineage has reached the New World.'), n:T('Reach the Americas'), pts:15, test:(d, ds) => ds.some(x => x.region === 14 || x.region === 15) },
    { id:'lgm', d:T('Your people came through the coldest point of the last ice age.'), n:T('Survive the Last Glacial Maximum'), pts:15, test:() => S.t < 19000 },
    { id:'million', d:T('Your lineage numbers over a million people.'), n:T('A million people'), pts:10, test:(d, ds) => ds.reduce((s, x) => s + x.total, 0) >= 1e6 },
    { id:'farm', d:T('Your people have taken up agriculture.'), n:T('Farm'), pts:10, test:(d, ds) => ds.some(x => has(x, 'agriculture')) },
    { id:'city', d:T('Your lineage has founded its first town.'), n:T('Found a town'), pts:10, test:(d, ds) => S.places.some(p => p.type !== 'monument' && isPl(deme(p.deme))) },
    { id:'state', d:T('Kings, taxes and scribes: your people have built a state.'), n:T('Build a state'), pts:15, test:(d, ds) => ds.some(x => has(x, 'states')) },
    { id:'destiny', d:T('Your people have fulfilled a destiny.'), n:T('Fulfil a destiny'), pts:15, test:() => !!(S.plArche && Object.keys(S.plArche).length) },
    { id:'afr', scn:['2ma', '1ma'], d:T('Your people have walked out of Africa, as Homo erectus did by 1.8 million years ago.'), n:T('Leave Africa'), pts:10, test:(d, ds) => ds.some(x => x.region >= 4) },
    { id:'dmanisi', scn:['2ma'], d:T('Your people have reached the southern Caucasus, where the Dmanisi hominins lived 1.8 million years ago.'), n:T('Reach the Caucasus (Dmanisi)'), pts:10, test:(d, ds) => reached(ds, siteCells('dmanisi', 41.3, 44.3, 450)) },
    { id:'easia', scn:['2ma', '1ma'], d:T('Your people have reached East Asia, home of the Lantian and Zhoukoudian Homo erectus.'), n:T('Reach East Asia'), pts:10, test:(d, ds) => ds.some(x => x.region === 10) },
    { id:'java', scn:['2ma', '1ma'], d:T('Your people have reached Java, where Homo erectus lived for over a million years (Sangiran, Trinil, Ngandong).'), n:T('Reach Java'), pts:10, test:(d, ds) => reached(ds, siteCells('java', -7.4, 110.5, 450)) },
    { id:'brain900', scn:['2ma', '1ma'], d:T("Your people's brains average 900 cc, as large as the Zhoukoudian skulls."), n:T('Brain of 900 cc'), pts:5, test:(d, ds) => ds.some(x => x.traits.brain >= 900) },
    { id:'brain1100', scn:['1ma'], d:T("Your people's brains average 1,100 cc, approaching those of Neanderthals and modern humans."), n:T('Brain of 1,100 cc'), pts:10, test:(d, ds) => ds.some(x => x.traits.brain >= 1100) },
    { id:'bneck', scn:['2ma', '1ma'], d:T('Your people came through the Early Pleistocene bottleneck (930–813 ka), when African populations may have crashed.'), n:T('Survive the Early Pleistocene bottleneck'), pts:10, test:() => S.t <= 813000 },
    { id:'present', d:T('Your lineage has survived to the present day.'), n:T('Survive to the present'), pts:30, test:() => S.t <= 0 },
  ];
  // the milestones open to you in this game (scenario, and not already met when you started)
  function milestoneList() { const had = (S.plStart && S.plStart.had) || {}; return MILESTONES.filter(M => S.milestones && S.milestones[M.id] !== undefined || (!M.scn || M.scn.includes(S.scenario)) && !had[M.id]); }
  function milestoneCheck() {
    const d = deme(S.trackedId); if (!d) return;
    S.milestones = S.milestones || {};
    markPl(d);
    const ds = alive().filter(x => x.pl);
    for (const M of milestoneList()) if (S.milestones[M.id] === undefined && M.test(d, ds)) {
      S.milestones[M.id] = S.t;
      log('record', T('Milestone: {name} (+{pts}). {desc}', { name: M.n, pts: M.pts, desc: M.d || '' }), null, null, true, '🏆', true);
      emit('ping', { lat: d.lat, lon: d.lon, icon: '🏆', type: 'milestone', title: T('Milestone: {name}', { name: M.n }), desc: M.d || '', text: M.n });
    }
  }
  function score() { let p = 0; for (const M of MILESTONES) if (S.milestones && S.milestones[M.id] !== undefined) p += M.pts; return p; }
  // ---------------- player & AI actions: migration, war, trade ----------------
  function neighbours(d) {
    const out = [];
    for (const x of alive()) {
      if (x === d) continue;
      if (touching(d, x)) { out.push({ d: x, sea: false }); continue; }
      if (seaCap(d) >= 2 || seaCap(x) >= 2) {
        let near = false;
        for (let q = RS[d.r0]; q < RS[d.r1 + 1] && !near; q++) {
          const c = W.landIdx[q]; if (d.dens[c] < 5 || !COAST[c]) continue;
          for (let s2 = W.seaStart[c]; s2 < W.seaStart[c + 1]; s2++) if (W.seaDist[s2] <= Math.max(seaRange(d), seaRange(x)) && x.dens[W.seaTo[s2]] > 5) { near = true; break; }
        }
        if (near) out.push({ d: x, sea: true });
      }
    }
    return out;
  }

  // ---- emergent relations: war and trade arise from conditions, for every people including yours ----
  // military strength: numbers, weapons, mounts, metal, walls, organisation, temperament and big fighters
  /* the force a people can field. A forager people is not an army: only a band or regional tribe acts together, plus allies
     its exchange and symbolic ties can call on (Upper Palaeolithic and recent forager alliance networks: hundreds to a couple of
     thousand people). Farming villages federate into larger tribes; chiefs and above all states command whole peoples.
     Strength used to grow with log10 of a people's whole size, so one continent-wide archaic people outfought many smaller
     peoples however they lived. */
  const FORCE0 = 2000;
  function fieldable(d) {
    const lv = k => d.techs.level(k);
    if (lv('states') >= 0.5) return d.total;
    const hier = TB() ? Taboos.hier(d) : 0;
    return Math.min(d.total, FORCE0 * (1 + lv('symbolism') + 2 * lv('exchange') + 4 * lv('agriculture') + 10 * hier));
  }
  function strength(d) {
    const lv = k => d.techs.level(k), tr = d.traits;
    return (d.kindTraits ? ManyKinds.alliedStrength(S,d) * clamp(Math.pow(ManyKinds.mass(d)/55,.3),.35,2.5) : 1) * (TB() ? Taboos.strengthMul(d) : 1) * Math.log10(fieldable(d) + 10) * (1 + 0.35 * lv('projectile') + 0.15 * lv('hafting') + 0.4 * lv('metallurgy') + 0.35 * lv('horses') + 0.3 * lv('fortification')
      + 0.6 * lv('states') + 0.4 * lv('empire') + 0.15 * tr.aggression + 0.35 * proactive(d) + 0.6 * Math.max(0, tr.dimorph - 1) + 0.15 * (tr.body - 55) / 20 + 0.15 * (Bio.build(tr) - Bio.BUILD_REF) + (d.m ? d.m.alpha : 0) + 0.15 * lv('mammoths') + 0.3 * tr.throwing * lv('projectile') + anatWar(tr));
  }
  /* Wrangham's goodness paradox (2019): two kinds of aggression. Reactive aggression (the trait: temper, fights over mates and
     insults) falls with self-domestication. Proactive, coalitionary aggression (planned raids and executions by allied men)
     needs language to plan and symbols to mark "us", and is not tamed by tameness: the gentlest bands can field the most
     deadly war parties. Military strength counts both; tameness no longer subtracts from it. */
  function proactive(d) {
    const org = clamp((d.traits.language - 0.15) / 0.35, 0, 1) * (has(d, 'symbolism') ? 1 : 0.5);
    const bond = clamp(0.5 + 4 * (SOCIAL[d.social].war || 0), 0.2, 1); // male-bonded coalitions patrol and raid; female-bonded groups mix
    return clamp(org * (0.4 + 0.3 * bond + 0.3 * d.traits.sociality), 0, 1);
  }
  /* ---------------- stances towards a neighbour: paid pushes, never orders ----------------
     Tradition points buy a stance towards one neighbouring people: raids and insults (provoke) or gifts, feasts and go-betweens
     (calm); marriage alliances and welcome for in-marrying partners (encourage mixing) or endogamy rules and avoidance
     (discourage). A stance is one more term in the pressures that already decide war, trade, competition and gene flow, and it
     fades (half-life STANCE_HALF) while the conditions keep acting. d.stance[x.id] = { v: violence −1…1, m: mixing −1…1, t, tm } */
  const STANCE_HALF = 3000, STANCE_STEP = 0.35, STANCE_COOL = 400;
  const stV = (a, b) => (a.stance && a.stance[b.id] ? a.stance[b.id].v : 0);
  const stM = (a, b) => (a.stance && a.stance[b.id] ? a.stance[b.id].m : 0);
  function stanceDecay(d, dt) {
    if (!d.stance) return;
    const f = Math.pow(0.5, dt / STANCE_HALF);
    for (const id in d.stance) { const s = d.stance[id], x = deme(+id); s.v *= f; s.m *= f; if ((Math.abs(s.v) < 0.02 && Math.abs(s.m) < 0.02) || !x || !x.alive) delete d.stance[id]; }
  }
  /* price and blockers for one push. kind 'v' (violence) or 'm' (mixing), dir +1 (provoke / encourage) or −1 (calm / discourage).
     Cheap where it goes with the grain (provoking quick-tempered rivals, encouraging close kin), dear against it, dearer again
     for each step already taken the same way, and for a big people */
  function stanceCost(d, x, kind, dir, nbs) { // nbs: d's neighbours, when the caller already has them (the panel prices 32 buttons)
    let reason = null;
    const cur = kind === 'v' ? stV(d, x) : stM(d, x), s = d.stance && d.stance[x.id], last = s ? (kind === 'v' ? s.t : s.tm) : undefined;
    const base0 = compat(d, x, true); // compatibility without any stance: can these two have children together at all?
    if (!x || !x.alive || !(nbs || neighbours(d)).some(n => n.d === x)) reason = T('{name} are no longer your neighbours', { name: x ? x.name : '?' });
    else if (kind === 'm' && base0 < 0.05) reason = T('{name} are too divergent to interbreed', { name: x.name });
    else if (dir * cur > 1 - STANCE_STEP * 0.5) reason = kind === 'v' ? (dir > 0 ? T('Relations are as hostile as customs can make them') : T('Relations are as peaceful as customs can make them')) : (dir > 0 ? T('Marriage ties are as open as customs can make them') : T('Avoidance is as strict as customs can make it'));
    else if (last !== undefined && last - S.t < STANCE_COOL) reason = T('Customs need time: {n} more years before this can be pushed again', { n: Math.ceil(STANCE_COOL - (last - S.t)) });
    const grain = kind === 'v' ? violence(d, x) - 0.5 : Math.min(1, base0) - 0.5; // how far the conditions already lean that way
    const fit = clamp(1 - 1.5 * dir * grain, 0.5, 2.2), stack = 1 + Math.max(0, dir * cur), size = 1 + 0.25 * Math.max(0, Math.log10((d.total || 0) + 1) - 4);
    return { cost: Math.max(2, Math.round(4 * fit * stack * size)), reason };
  }
  function stancePush(d, x, kind, dir) {
    if (!x) return false;
    const c = stanceCost(d, x, kind, dir);
    if (c.reason || d.CP < c.cost) return false;
    d.CP -= c.cost;
    const s = (d.stance = d.stance || {})[x.id] || (d.stance[x.id] = { v: 0, m: 0 });
    if (kind === 'v') { s.v = clamp(s.v + dir * STANCE_STEP, -1, 1); s.t = S.t; } else { s.m = clamp(s.m + dir * STANCE_STEP, -1, 1); s.tm = S.t; }
    const f = { a: d.name, b: x.name };
    log(kind === 'v' && dir > 0 ? 'conflict' : 'culture', kind === 'v' ? (dir > 0 ? T('{a} spend tradition points stoking hatred of {b}: raids, insults and old grudges retold. Conditions keep acting.', f) : T('{a} spend tradition points making peace with {b}: gifts, feasts and go-betweens. Conditions keep acting.', f))
      : (dir > 0 ? T('{a} spend tradition points on marriage ties with {b}: in-marrying partners are welcomed. Conditions keep acting.', f) : T('{a} spend tradition points on keeping apart from {b}: marriages outside the people are shunned. Conditions keep acting.', f)),
      (d.lat + x.lat) / 2, (d.lon + x.lon) / 2, false, kind === 'v' ? (dir > 0 ? '⚔' : '🕊') : '🧬');
    return true;
  }
  // likelihood (per century) that d starts fighting x — proactive, coalitionary violence (Wrangham's "goodness paradox") grows with
  // crowding, organisation, metal and warrior beliefs even as reactive aggression falls
  // 0–1: how strongly two peoples are still bound as close kin by a recent split (parent and daughter, or two daughters of one people)
  const KIN_YEARS = 2500;
  function kinTie(d, x) {
    const kt = y => y.kinT ?? y.splitT ?? -Infinity;   // splitT: saves from before kinT
    let w = 0, t = null;
    if (d.splitFrom === x.id) { w = 0.85; t = kt(d); }
    else if (x.splitFrom === d.id) { w = 0.85; t = kt(x); }
    else if (d.splitFrom != null && d.splitFrom === x.splitFrom) { w = 0.5; t = Math.max(kt(d), kt(x)); }   // sisters: from the older of the two splits
    if (!w || t == null || !isFinite(t)) return 0;
    return w * Math.exp(-Math.max(0, t - S.t) / KIN_YEARS);
  }
  function warPressure(d, x) {
    const agg = d.traits.aggression;
    const crowd = clamp(d.total / Math.max(1, d.Ksum || d.total) - 0.85, 0, 0.5);
    const parts = {
      temperament: Math.max(0, agg - 0.3) * (x.lineage !== d.lineage ? 1.5 : 0.8),
      bonds: SOCIAL[d.social].war || 0, // male-bonded coalitions patrol and raid; female-bonded groups mix
      crowding: crowd,
      states: 0.3 * d.techs.level('states') + 0.15 * d.techs.level('empire'),
      weapons: 0.12 * d.techs.level('fortification') + 0.08 * d.techs.level('metallurgy') + 0.06 * d.techs.level('horses'),
      belief: d.belief === 'warrior' ? 0.25 : d.belief === 'mystery' ? -0.05 : d.belief === 'animism' ? -0.03 : 0,
      advantage: clamp(0.15 * (strength(d) / Math.max(0.5, strength(x)) - 1), -0.1, 0.2), // stronger peoples attack weaker ones
      openness: -0.06 * (d.policy.openness - 1),
      taboos: TB() ? Taboos.warPart(d, x) : 0, /*taboos:war*/ // wife raids where daughters are killed; revenge on cannibals
      stance: 0.2 * stV(d, x) + 0.12 * stV(x, d), // your stance towards them, and theirs towards you: raided peoples raid back
    };
    let p = 0.04 + (modeOn('thunderdome') ? TD_WAR : 0); for (const k in parts) p += parts[k];
    // organised, population-scale war needs coordination: planning by language and an "us" marked by symbols.
    // Earlier hominins clash where they meet (contact-zone violence), but do not wage wars between whole peoples.
    const org = clamp((d.traits.language - 0.15) / 0.35, 0, 1) * (has(d, 'symbolism') ? 1 : 0.5);
    if (org < 1) parts.organisation = -(1 - org) * Math.max(0, p);
    p *= org;
    if (TB()) { const wm = Taboos.warMul(d); if (wm < 1) { parts.pacifism = -(1 - wm) * Math.max(0, p); p *= wm; } } /*taboos:pacifism*/
    // a people that has just split off still shares kin, marriages and memories with the one it left (and with its sister
    // offshoots): the feeling fades over a few thousand years, so a fresh daughter colony does not turn on its parent at once
    const kin = kinTie(d, x);
    if (kin > 0.01) { parts.kinship = -kin * Math.max(0, p); p *= 1 - kin; }
    if (!sameClade(d,x)) { parts.kindBias = .24 * (ManyKinds.val(d,'bias')-.4) - (d.kindRelations?.[x.id]?.allied ? .35 : 0); p += parts.kindBias; }
    return { p: clamp(p, 0, 0.9), parts };
  }
  // likelihood that d and x settle into regular exchange
  function tradePressure(d, x) {
    const lv = k => Math.max(d.techs.level(k), x.techs.level(k));
    const bd = biomeShares(d), bx = biomeShares(x); let dot = 0, nd = 0, nx = 0;
    for (let i = 0; i < 16; i++) { dot += bd[i] * bx[i]; nd += bd[i] * bd[i]; nx += bx[i] * bx[i]; }
    const complement = 1 - dot / Math.sqrt(Math.max(1e-9, nd * nx)); // different environments → goods worth swapping
    const parts = {
      networks: 0.25 * lv('exchange') + 0.1 * lv('symbolism'),
      seafaring: 0.2 * Math.max(d.techs.level('seatrade'), x.techs.level('seatrade')),
      surplus: 0.12 * lv('storage') + 0.06 * lv('copper') + 0.1 * lv('metallurgy'), // copper beads and awls were trade goods long before bronze
      complementarity: 0.2 * complement,
      peace: -0.35 * Math.max(0, (d.traits.aggression + x.traits.aggression) / 2 - 0.35) + 0.12 * Math.min(d.traits.tame, x.traits.tame),
      openness: 0.12 * (Math.min(d.policy.openness, x.policy.openness) - 1),
      language: 0.1 * Math.min(d.traits.language, x.traits.language),
      taboos: TB() ? Taboos.tradePart(d, x) : 0, /*taboos:trade*/
      stance: -0.12 * (stV(d, x) + stV(x, d)) / 2 + 0.06 * Math.max(0, (stM(d, x) + stM(x, d)) / 2), // gifts and marriage ties open exchange; raids close it
    };
    let p = 0; for (const k in parts) p += parts[k];
    // regular exchange needs shared symbols (tokens, gifts, obligations) on both sides
    const sym = y => has(y, 'symbolism') || has(y, 'exchange');
    const reason = !sym(d) ? T('needs symbolic culture or exchange networks') : !sym(x) ? T('{name} lack symbolic culture', { name: x.name }) : null;
    if (!sameClade(d,x)) { parts.kinds = .35 * (1 - nicheOverlap(d,x)) - .15 * ManyKinds.val(d,'bias'); p = (p + parts.kinds) * ManyKinds.channel(d,x); }
    return { p: reason ? 0 : clamp(p, 0, 0.8), parts, reason };
  }
  // feuds, raids and killings WITHIN a people: most violence among foragers and tribes is between neighbouring
  // bands of the same people. Rises with temper, crowding, inequality and polygyny; damped by religion, states and tameness
  function internalPressure(d) {
    const tr = d.traits, lv = k => d.techs.level(k);
    const crowd = clamp(d.total / Math.max(1, d.Ksum || d.total) - 0.8, 0, 0.5);
    const parts = {
      temperament: 0.45 * Math.max(0, tr.aggression - 0.3),
      crowding: 0.6 * crowd,
      inequality: TB() ? Taboos.HIER_FX.strife * Taboos.hier(d) : 0.12 * lv('agriculture') + 0.08 * lv('storage') + 0.08 * lv('metallurgy') + 0.05 * lv('pastoralism'), // rank and wealth to quarrel over (js/taboos.js hierarchy)
      polygyny: 0.25 * Math.max(0, tr.dimorph - 1.15), // big males: bodies built for fighting over mates
      mating: (Bio.SOCIAL[d.social] || {}).strife || 0, // the mating system itself (was a flat +0.08 for harems only)
      peacemakers: -(0.12 * lv('religion') + 0.18 * lv('states') + 0.15 * tr.tame + 0.05 * lv('exchange') + (d.belief === 'mystery' ? 0.04 : 0)),
      taboos: TB() ? Taboos.strifePart(d) : 0, /*taboos:strife*/
    };
    let p = 0.05; for (const k in parts) p += parts[k];
    return { p: clamp(p, 0, 0.9), parts };
  }
  function startWar(d, target) {
    if (atWar(d, target)) return;
    const sd = strength(d), st = strength(target);
    (d.wars = d.wars || []).push({ target: target.id, until: S.t - (250 + rnd() * 700), start: S.t, myPop: d.total, theirPop: target.total, name: target.name, ratio: sd / Math.max(0.5, st) });
    if (d.trade) d.trade = d.trade.filter(t => t.target !== target.id);
    if (target.trade) target.trade = target.trade.filter(t => t.target !== d.id);
    const why = warPressure(d, target).parts, top = Object.entries(why).sort((a, b) => b[1] - a[1])[0][0];
    const WHY = { temperament: T('old enmities and quick tempers'), crowding: T('land hunger'), states: T('the ambitions of rulers'), weapons: T('new weapons'), belief: T('a warrior creed'), advantage: T('the scent of a weaker neighbour'), openness: T('distrust of strangers'), taboos: T('raids for wives and revenge on man-eaters') };
    log('conflict', T('War: {a} turn on {b}, driven by {why}.', { a: d.name, b: target.name, why: WHY[top] }), (d.lat + target.lat) / 2, (d.lon + target.lon) / 2, d.id === S.trackedId || target.id === S.trackedId, '⚔');
  }
  function startTrade(d, target) {
    if (atWar(d, target) || (d.trade && d.trade.some(t => t.target === target.id))) return;
    const until = S.t - (800 + rnd() * 2500);
    (d.trade = d.trade || []).push({ target: target.id, until, name: target.name });
    (target.trade = target.trade || []).push({ target: d.id, until, name: d.name });
    log('culture', T('Trade: {a} and {b} begin exchanging goods, marriage partners and ideas.', { a: d.name, b: target.name }), (d.lat + target.lat) / 2, (d.lon + target.lon) / 2, d.id === S.trackedId || target.id === S.trackedId, '🤝');
  }
  /* fighting along the front. Where the two peoples live in the same or neighbouring cells, war parties kill on both sides at a
     rate set by the force each side brings: its military strength (numbers, weapons, organisation) × √(its people within reach;
     war parties gather from well behind the front). Forces trade losses by Lanchester's square law, so a stronger people bleeds
     the other far faster than itself. Among
     tribal peoples war killed ~0.3–0.6% of the population a year (Keeley 1996; Bowles 2009), concentrated on the frontier.
     Some of the losers are not killed but taken (mostly women and children: Keeley 1996, Bowles 2009) and live on among the
     victors in that cell. Where a side is losing, more of its people abandon the cell for safer land behind it (the buffer zones
     and abandoned frontiers of tribal war: Hickerson 1965, LeBlanc 1999), and the stronger side's settlers move into the land it clears:
     war can supplant a people, front by front. */
  const WAR_FRONT = 0.006, WAR_TAKEN = 0.3, WAR_FLEE = 1.5;
  let WF_A = null, WF_B = null; // scratch: each side's people within reach of a cell
  function flee(d, foe, c, f) {
    const n = d.dens, K = d.K, westernBank = beringSide[c] === 1 && !beringOpen(d);
    let bj = -1, bf = Infinity;
    for (let m = 0; m < 8; m++) {
      const j = NB[c * 8 + m]; if (j < 0) break;
      if (westernBank && beringSide[j] === 2) continue;
      if (K[j] > 0.5 && foe[j] < bf) { bf = foe[j]; bj = j; }
    }
    if (bj < 0 || bf >= foe[c]) return; // nowhere safer to go
    const v = n[c] * f; n[c] -= v; n[bj] += v;
  }
  function advance(d, c, f) { // and the winners move in from their nearest settlements
    const destinations = destinationPolicy(d);
    if (d.K[c] <= 0.5 || (destinations && !settlementPreference(destinations, c))) return;
    const n = d.dens, easternBank = beringSide[c] === 2 && !beringOpen(d);
    let bj = -1, bv = 0;
    for (let m = 0; m < 8; m++) {
      const j = NB[c * 8 + m]; if (j < 0) break;
      if (easternBank && beringSide[j] === 1) continue;
      if (n[j] > bv) { bv = n[j]; bj = j; }
    }
    if (bj < 0 || bv <= n[c]) return;
    const v = Math.min((bv - n[c]) * 0.5, bv * f * 0.5); n[bj] -= v; n[c] += v;
  }
  function warFront(a, b, dt) {
    const qa = strength(a), qb = strength(b), na = a.dens, nb = b.dens, li = W.landIdx;
    const r0 = Math.max(0, Math.max(a.r0, b.r0) - 2), r1 = Math.min(GH - 1, Math.min(a.r1, b.r1) + 2);
    if (r0 > r1) return [0, 0];
    let lostA = 0, lostB = 0;
    const hits = [], q0 = RS[r0], q1 = RS[r1 + 1], SA = WF_A || (WF_A = new Float32Array(N)), SB = WF_B || (WF_B = new Float32Array(N));
    for (let q = q0; q < q1; q++) { // people within a day or two of each cell (3×3)…
      const c = li[q]; let sa = na[c], sb = nb[c];
      for (let m = 0; m < 8; m++) { const j = NB[c * 8 + m]; if (j < 0) break; sa += na[j]; sb += nb[j]; }
      SA[c] = sa; SB[c] = sb;
    }
    for (let q = q0; q < q1; q++) {
      const c = li[q], va = na[c], vb = nb[c];
      if (va + vb < 1) continue;
      // …and the force each side can bring to bear here: war parties range two cells (~200 km), nearer people counting more
      let ea = SA[c], eb = SB[c];
      for (let m = 0; m < 8; m++) { const j = NB[c * 8 + m]; if (j < 0) break; ea += SA[j]; eb += SB[j]; }
      if (ea < 5 || eb < 5) continue;
      const fa = qa * Math.sqrt(ea), fb = qb * Math.sqrt(eb), s2 = fa * fa + fb * fb;
      hits.push(c, 2 * fb * fb / s2, 2 * fa * fa / s2); // loss rates (× WAR_FRONT) for a and b in this cell
    }
    for (let q = q0; q < q1; q++) { const c = li[q]; SA[c] = 0; SB[c] = 0; }
    for (let h = 0; h < hits.length; h += 3) {
      const c = hits[h], ka = 1 - Math.exp(-Math.min(3, WAR_FRONT * hits[h + 1] * dt)), kb = 1 - Math.exp(-Math.min(3, WAR_FRONT * hits[h + 2] * dt));
      const da = na[c] * ka, db = nb[c] * kb;
      const ta = hits[h + 2] > hits[h + 1] ? db * WAR_TAKEN : 0, tb = hits[h + 1] > hits[h + 2] ? da * WAR_TAKEN : 0; // the side losing more here also loses captives
      na[c] = Math.max(0, na[c] - da + ta); nb[c] = Math.max(0, nb[c] - db + tb);
      const fl = WAR_FLEE * (hits[h + 2] - hits[h + 1]); // flight from the side losing here, to its own safest neighbouring cell
      if (fl !== 0) { const g = 1 - Math.exp(-Math.min(3, WAR_FRONT * Math.abs(fl) * dt)); if (fl > 0) { flee(b, na, c, g); advance(a, c, g); } else { flee(a, nb, c, g); advance(b, c, g); } }
      if (ta > 0) a.res[c] = Math.max(a.res[c], b.res[c] * 0.5); else if (tb > 0) b.res[c] = Math.max(b.res[c], a.res[c] * 0.5); // captives teach the land they knew
      if (na[c] < 0.5) na[c] = 0; if (nb[c] < 0.5) nb[c] = 0;
      lostA += da - ta; lostB += db - tb;
    }
    a.total = Math.max(0, a.total - lostA); b.total = Math.max(0, b.total - lostB);
    return [lostA, lostB];
  }
  // wars end by exhaustion or rout; trade links carry ideas
  function relationsTick(dt) {
    for (const d of alive()) {
      stanceDecay(d, dt);
      if (d.wars) d.wars = d.wars.filter(w => {
        const foe = deme(w.target);
        if (w.until < S.t && foe && foe.alive) { const [la, lb] = warFront(d, foe, dt); w.lostA = (w.lostA || 0) + la; w.lostB = (w.lostB || 0) + lb; }
        const mine = d.total / Math.max(1, w.myPop), theirs = foe && foe.alive ? foe.total / Math.max(1, w.theirPop) : 0;
        const rout = theirs < 0.3 || mine < 0.6; // attackers give up once their own losses bite; the attacked fight on for their land until broken
        if (w.until < S.t && !rout && foe && foe.alive) return true;
        if (d.id === S.trackedId || (foe && foe.id === S.trackedId) || rnd() < 0.3) {
          const mp = Math.round((mine - 1) * 100), tp = Math.round((theirs - 1) * 100);
          const how = theirs <= 0.01 ? T('with their destruction') : rout ? (theirs < mine ? T('in their rout') : T('in defeat')) : T('in exhaustion');
          log('conflict', T('The war of {a} against {b} ends {how}: {a} {pa}%, {b} {pb}%.', { a: d.name, b: w.name, how, pa: (mp >= 0 ? '+' : '') + mp, pb: (tp >= 0 ? '+' : '') + tp }), d.lat, d.lon, d.id === S.trackedId || (foe && foe.id === S.trackedId), '🕊');
        }
        if (TB() && foe && foe.alive) Taboos.warEnd(mine >= theirs ? d : foe, mine >= theirs ? foe : d, Math.abs(mine - theirs)); /*taboos:groupsel*/ // the victors' norms spread to the defeated
        return false;
      });
      if (d.trade) {
        d.trade = d.trade.filter(t => t.until < S.t && deme(t.target) && deme(t.target).alive);
        for (const t of d.trade) { const P = deme(t.target); diffuse(P, d, 60, dt, P.lineage === d.lineage); if (TB()) Taboos.spread(P, d, 0.5, dt); }
      }
    }
  }
  // every people (yours too) periodically weighs its neighbours: rivalry may turn to war, complementarity to trade
  function relations(d) {
    if (rnd() > 0.07 * (S.lastAIgap || 1000) / 1000) return;
    // internal strife: occasional bouts of feuding cost lives
    const ip = internalPressure(d);
    d.strife = ip.p;
    if (rnd() < ip.p * 0.25) {
      const loss = 0.01 + 0.04 * ip.p;
      for (let q = RS[d.r0]; q < RS[d.r1 + 1]; q++) { const c = W.landIdx[q]; if (d.dens[c] > 0) d.dens[c] *= 1 - loss; }
      if (d.id === S.trackedId && ip.p > 0.3) { const top = Object.entries(ip.parts).sort((a, b) => b[1] - a[1])[0][0]; log('conflict', T('Feuds tear at {name}: {why} cost {pct}% of the people.', { name: d.name, why: ({ temperament: T('quick tempers and revenge killings'), crowding: T('quarrels over scarce land'), inequality: T('quarrels between rich and poor households'), polygyny: T('rivalry among men over wives') })[top] || T('old grudges'), pct: Math.round(loss * 100) }), d.lat, d.lon, true, '🗡'); }
    }
    const nb = neighbours(d); if (!nb.length) return;
    const x = nb[Math.floor(rnd() * nb.length)].d;
    if (rnd() < warPressure(d, x).p) startWar(d, x);
    else if (rnd() < tradePressure(d, x).p) startTrade(d, x);
  }
  // summary of the pressures on the group you guide (for the Society tab)
  function relationsOutlook(d) {
    const nb = neighbours(d);
    if (!nb.length) return null;
    let war = { p: 0, parts: {} }, trade = { p: 0, parts: {} }, wx = null, tx = null;
    for (const { d: x } of nb) { const w = warPressure(d, x), t = tradePressure(d, x); if (w.p > war.p) { war = w; wx = x; } if (t.p > trade.p) { trade = t; tx = x; } }
    const sym = has(d, 'symbolism') || has(d, 'exchange');
    if (!sym) trade.reason = T('needs symbolic culture or exchange networks'); else if (!(trade.p > 0)) trade.reason = T('no neighbour shares symbolic culture');
    return { war, trade, wx, tx, n: nb.length, strength: strength(d), internal: internalPressure(d) };
  }
  // ---------------- beliefs, player monuments, great figures ----------------
  // beliefs are a mix each people holds, pulled by its conditions (js/taboos.js); tradition points win one faith followers, a
  // seer's visions too (free), but nothing decrees a faith
  function chooseBelief(d, k, free) {
    if (!TB()) return false;
    return Taboos.belPush(d, k, free ? 'free' : d.id === S.trackedId ? 'player' : 'ai');
  }
  /* a settled life in use now (0–1): stored harvests or fields, where the climate lets villages last — not a skill remembered
     from a warmer age (a glacial scatters the villages and USE.storage drops to a few per cent) */
  const settledNow = d => Math.max(d.techs.level('storage'), d.techs.level('agriculture')) * USE.storage(d);
  /* surplus that can feed builders for seasons on end: settled life times the farmed land worked densely. Wild larders alone
     (FORAGE_WORKS) feed a great work only rarely: Göbekli Tepe (~11.6 ka) had no Pleistocene forerunners, though settled
     foragers on wild cereals, nuts and salmon lived in earlier interglacials too */
  const FORAGE_WORKS = 0.04;
  function worksSurplus(d) {
    const farmed = d.techs.level('agriculture') * clamp(farmDens(d) / 0.3, 0, 1.5);
    return settledNow(d) * (FORAGE_WORKS + farmed);
  }
  // monuments arise when a numerous, settled, symbolic people has surplus labour and a creed that calls for gathering places
  function monumentPressure(d) {
    const mine = S.places.filter(p => p.type === 'monument' && p.deme === d.id && !p.ruined).length;
    const room = Math.min(4, 1 + Math.floor(Math.max(0, Math.log10(d.total / 30000)) * 2));
    const parts = {
      numbers: clamp(Math.log10(d.total + 1) - 4, 0, 1.5) * 0.12,
      settled: 0.1 * d.techs.level('storage') + 0.12 * d.techs.level('agriculture') + 0.05 * d.techs.level('labour'),
      rank: TB() ? Taboos.HIER_FX.works * Taboos.hier(d) : 0, // chiefs and ranked lineages call out labour for great works
      belief: d.belief === 'ancestors' ? 0.12 : d.belief === 'mystery' ? 0.12 : d.belief === 'skygods' ? 0.15 : d.belief === 'earthmother' ? 0.06 : 0,
      rulers: 0.1 * d.techs.level('states') + 0.08 * d.techs.level('religion'),
      seer: d.figures && d.figures.some(fg => fg.role === 'shaman' || fg.role === 'lawgiver') ? 0.1 : 0,
    };
    let p = 0; for (const k in parts) p += parts[k];
    const surplus = clamp(worksSurplus(d) / 0.6, 0, 1); // the pull above is realised only as far as stored food can feed the builders
    p *= surplus;
    const reasonEn = !has(d, 'monuments') ? 'skill' : d.total < 20000 ? 'numbers' : mine >= room ? 'every' : null; // stable code for callers
    const reason = reasonEn === 'skill' ? T('needs the Megaliths & monuments skill') : reasonEn === 'numbers' ? T('needs at least 20,000 people') : reasonEn === 'every' ? T('every gathering place your numbers can support is built ({n})', { n: mine }) : null;
    return { p: reason ? 0 : clamp(p, 0, 0.8), parts, surplus, reason, reasonKey: reasonEn, mine, room };
  }
  function monumentTick(d) {
    const mp = monumentPressure(d);
    if (!mp.p || rnd() > 1 - Math.exp(-mp.p * (S.lastAIgap || 1000) / 1000)) return;
    if (S.places.filter(p => p.type === 'monument' && W.region[p.c] === d.region && !p.ruined).length >= 2 + mp.mine) return;
    const c = densest(d, true); if (c < 0) return;
    // the place name stays romanised (transliterated in Chinese); the kind of monument is translated
    const nm = T('{place} {kind}', { place: PN(uniquePlace(W.region[c], d)), kind: T(MON_TYPES[W.region[c]] || 'megalith') });
    const firstHere = !S.places.some(p => p.type === 'monument' && W.region[p.c] === W.region[c]);
    const top = Object.entries(mp.parts).sort((a, b) => b[1] - a[1])[0][0];
    const WHY = { numbers: T('the labour of thousands'), settled: T('stored surplus and settled life'), rank: T('chiefs who command labour'), belief: Bio.BELIEFS[d.belief] ? T('the demands of {belief}', { belief: Bio.BELIEFS[d.belief].n.toLowerCase() }) : T('shared rites'), rulers: T('the ambitions of rulers and priests'), seer: T('the vision of a great leader') };
    addPlace('monument', d, c, nm, (firstHere || d.id === S.trackedId) ? T('Monument raised: {name} build the {monument}, driven by {why}. It becomes a gathering place for thousands.', { name: d.name, monument: nm, why: WHY[top] }) : null);
    d.monument = true; d.kDirty = true;
  }
  const livesInState = d => has(d, 'states') || (typeof States !== 'undefined' && States.alive && States.alive().some(P => P.deme === d.id));
  function retireFigures(d) {
    if (!d.figures?.some(fg => fg.until >= S.t)) return;
    (d.formerFigures ||= []).push(...d.figures.filter(fg => fg.until >= S.t));
    d.figures = d.figures.filter(fg => fg.until < S.t);
    d.m = Bio.mods(d); d.kDirty = true;
  }
  function figureTick(d, dt) {
    /* great figures arise wherever stories carry names: shamans, war leaders and clan mothers live on in oral tradition and
       genealogies. Ranked lineages, chiefdoms and above all states with chronicles remember more of them */
    if (!has(d, 'symbolism')) return;
    if (d.techs.size < 3 || d.traits.language < 0.3) return;
    const memory = livesInState(d) ? 3 : clamp(0.25 + (TB() ? Taboos.hier(d) : 0), 0.25, 0.8); // chronicles and kings' lists (states: the old Holocene ×3)
    const p = dt / 1000 * 0.12 * d.traits.language * clamp(Math.log10(d.total + 1) - 3, 0.2, 2.5) * memory;
    if (rnd() > p) return;
    // who rises depends on the times: war breeds warlords, plague healers, crowded coasts wayfinders…
    const tr = d.traits, at = (d.wars || []).some(w => w.until < S.t) || alive().some(x => x.wars && x.wars.some(w => w.target === d.id && w.until < S.t));
    const mo = mortality(d), infect = mo.causes[Bio.DEATHS.findIndex(D => D.id === 'infect')] || 0;
    const crowd = clamp(d.total / Math.max(1, d.Ksum || d.total) - 0.7, 0, 0.6);
    const W8 = {
      innovator: 0.2 + 0.5 * tr.dexterity * tr.language + 0.02 * Math.min(20, d.techs.size),
      shaman: has(d, 'symbolism') ? 0.25 + (d.belief ? 0 : 0.3) + 0.2 * (d.strife || 0) : 0,
      warlord: (at ? 0.9 : 0) + 0.5 * crowd + 0.4 * Math.max(0, tr.aggression - 0.4),
      healer: 1.2 * infect + 0.5 * (d.env.malaria || 0),
      explorer: seaCap(d) >= 2 ? 0.15 + 0.6 * crowd * d.env.coast + 0.2 * tr.diving : 0,
      lawgiver: has(d, 'writing') || has(d, 'states') ? 0.4 + 0.6 * (d.strife || 0) : 0,
      matriarch: (d.social === 'cooperative' || d.social === 'matrilineal' ? 0.35 : 0.05) + 0.3 * tr.longevity + (tr.dimorph < 1.05 ? 0.4 : 0),
    };
    let tot = 0; for (const k in W8) tot += Math.max(0, W8[k]);
    let r = rnd() * tot, role = 'innovator';
    for (const k in W8) { r -= Math.max(0, W8[k]); if (r <= 0) { role = k; break; } }
    const R = Bio.FIGURES[role];
    const name = uniquePlace(d.region, d).replace(/(an|ur|ia|a)$/, '') + (rnd() < 0.5 ? 'a' : 'o');
    (d.figures = d.figures || []).push({ role, name, until: S.t - R.dur });
    if (role === 'shaman' && !d.belief && has(d, 'symbolism')) chooseBelief(d, rnd() < 0.5 ? 'animism' : 'ancestors', true);
    d.m = Bio.mods(d); d.kDirty = true;
    if (d.id === S.trackedId || rnd() < 0.05) log('culture', T('A great figure arises among {people}: {name} {role} {icon}, {text}.', { people: d.name, name: PN(name), role: R.n, icon: R.ic, text: R.text }), d.lat, d.lon, d.id === S.trackedId, R.ic);
  }
  // ---------------- hybrid zones & hybrid speciation ----------------
  const HYB_POOL = ['Lapedo folk', 'Oase folk', "Denny's kin", 'Mladeč folk', 'Xuchang folk', 'Manot folk', 'Tam Pa Ling folk', 'Peştera folk', 'Iwo Eleru folk', 'Obi-Rakhmat folk', 'Chimera folk', 'Twilight folk'];
  /* hybrid names come from fossil localities with mixed or ambiguous anatomy, so each fits only where that site is (regions):
     Lapedo (Portugal), Oase, Peştera and Mladeč (Romania, Czechia), Manot (the Levant), Obi-Rakhmat (Uzbekistan), Denisova
     ("Denny", Altai), Xuchang (China), Tam Pa Ling (Laos), Iwo Eleru (Nigeria). The last two names fit anywhere */
  const HYB_REG = { 'Lapedo folk': [6], 'Oase folk': [6], "Denny's kin": [8, 7], 'Mladeč folk': [6], 'Xuchang folk': [10], 'Manot folk': [5, 4],
    'Tam Pa Ling folk': [11, 10], 'Peştera folk': [6], 'Iwo Eleru folk': [2, 0, 1, 3], 'Obi-Rakhmat folk': [7, 9] };
  // Naming previews and repeated loads should agree without advancing the simulation's random stream.
  function lineagePlace(L, region, used) {
    let seed = Math.imul(L.id, 2654435761) >>> 0;
    const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
    let prefix = '';
    for (let attempt = 1; ; attempt++) {
      const place = prefix + Bio.placeName(region, random);
      if (!used.has('People of ' + place)) return place;
      if (attempt % 16 === 0) prefix = place + '-';
    }
  }
  function hybridCommon(L, used) {
    const local = HYB_POOL.find(p => !used.has(p) && (!HYB_REG[p] || HYB_REG[p].includes(L.region)));
    return local || 'People of ' + lineagePlace(L, L.region, used);
  }
  function repairNumberedLineages() {
    const numbered = S.lineages.filter(L => /^Hybrid folk \d+$/.test(L.common));
    if (!numbered.length) return;
    const used = new Set(S.lineages.map(L => L.common));
    const renamed = new Map();
    for (const L of numbered) {
      const old = L.common;
      L.common = hybridCommon(L, used);
      used.add(L.common);
      renamed.set(old, L.common);
    }
    for (const items of Object.values(S.frames)) {
      for (const item of items) if (renamed.has(item.common)) item.common = renamed.get(item.common);
    }
    const ids = new Set(numbered.map(L => L.id));
    for (const d of S.demes) if (ids.has(d.lineage) || d.hybridOf?.some(id => ids.has(id))) nameDeme(d);
  }
  // create a mixed population from two lineages' overlapping cells
  function makeHybrid(a, b, cells, why) {
    if (!sameClade(a,b)) return null;
    if (alive().length >= Math.max(demeCap(a), demeCap(b))) return null;
    let na = 0, nb = 0;
    for (const c of cells) { na += a.dens[c]; nb += b.dens[c]; }
    const w = na / Math.max(1, na + nb);
    const La = lin(a.lineage);
    const maj = w >= 0.5 ? a : b, mn = maj === a ? b : a;
    const H = makeDeme(lin(maj.lineage), W.region[cells[0]], maj.traits, [], maj);
    // traits: blend, with transgressive segregation (some traits beyond either parent)
    for (const k of TRAIT_KEYS) {
      const ta = a.traits[k], tb = b.traits[k], def = TRAITS[k];
      const limit = k === 'childhood' ? Math.max(childhoodLimit(a), childhoodLimit(b), ta, tb) : def.max;
      let v = ta * w + tb * (1 - w);
      if (rnd() < 0.25) { const lo = Math.min(ta, tb), hi = Math.max(ta, tb), sp = (hi - lo) * 0.35 + (limit - def.min) * 0.02; v = rnd() < 0.5 ? hi + sp : lo - sp; }
      H.traits[k] = clamp(v, def.min, limit);
    }
    H.traits.mhc = Math.min(1, Math.max(a.traits.mhc, b.traits.mhc) + 0.1 * Math.min(a.traits.mhc, b.traits.mhc)); /* a hybrid swarm pools both peoples' HLA alleles: no founder loss, a gain */
    H.techs = new Culture(maj.techs); H.runup = Math.max(maj.runup || 0, mn.runup || 0);
    H.techT = Object.assign({}, maj.techT); inheritSkills(H, mn, 0.8); H.lost = lostCopy(maj);
    if (typeof Disease !== 'undefined') H.dis = Disease.inherit(maj, mn); /*disease:hybrid*/
    H.anc = {}; for (const k in a.anc) H.anc[k] = (H.anc[k] || 0) + a.anc[k] * w; for (const k in b.anc) H.anc[k] = (H.anc[k] || 0) + b.anc[k] * (1 - w);
    // father and mother lines blend as the genome does; the mixing itself is a dated admixture pulse from the minority parent
    uniCopy(H, a); uniCopy(H, b, 1 - w); H.splitFrom = maj.id; if (why === 'player') inheritPl(H, a, b); else inheritPl(H, maj); /* a hybrid you paid for is yours; otherwise it counts as yours only when your people are its majority parent */
    { const sm = mn === a ? w : 1 - w; H.pulses.push({ src: mn.lineage, who: mn.id, nm: mn.name, reg: mn.region, t0: S.t, t1: S.t, amt: sm, w: sm, tw: sm * S.t, y: sm, mt: sm, D: gdist(a.id, b.id) }); }
    for (const k of ALLELE_KEYS) H.alleles[k] = (a.alleles[k] || 0) * w + (b.alleles[k] || 0) * (1 - w);
    H.load = Math.min(a.load, b.load) * 0.7; // heterosis masks recessive load in the first generations…
    introCopy(H, maj); introCopy(H, mn, maj === a ? 1 - w : w); /* …but the minority parent's excess load is purged from later generations */
    { const sm = maj === a ? 1 - w : w, dmi = dmiLoad(getD(a.id, b.id)) * 4 * w * (1 - w); /* incompatibility: heaviest in an even mix */
      H.load += dmi; const dL = Math.max(0, mn.load - maj.load) + dmi; if (dL > 0) { H.introLoad[mn.lineage] = (H.introLoad[mn.lineage] || 0) + sm * dL; H.introAnc[mn.lineage] = (H.introAnc[mn.lineage] || 0) + sm * Math.min(PURGE_MAX, dL / (dL + PURGE_HALF)); } }
    H.social = maj.social; H.seen = Object.assign({}, a.seen, b.seen); H.dom = new Set([...(a.dom || []), ...(b.dom || [])]); H.domLv = mergeLv(a.domLv, b.domLv);
    H.hybridOf = [a.lineage, b.lineage]; H.hybridT = S.t; H.splitT = S.t;
    H.policy = { disperse: 1, openness: 1 };
    if (TB()) Taboos.blend(H, a, b, w); /*taboos:blend*/
    let mr0 = GH, mr1 = 0, tot = 0;
    for (const c of cells) {
      const ta = a.dens[c] * 0.6, tb = b.dens[c] * 0.6;
      a.dens[c] -= ta; b.dens[c] -= tb; H.dens[c] = ta + tb; H.res[c] = Math.max(a.res[c], b.res[c]); tot += ta + tb;
      const r = (c / GW) | 0; mr0 = Math.min(mr0, r); mr1 = Math.max(mr1, r);
    }
    H.total = tot; H.r0 = Math.max(0, mr0 - 2); H.r1 = Math.min(GH - 1, mr1 + 2);
    const Dab = getD(a.id, b.id);
    // a mixed population is genetically between its parents: no extra distance from either, or from anyone else
    const Fab = getF(a.id, b.id);
    for (const x of S.demes) if (x.alive && x !== H && x !== a && x !== b) { setD(H.id, x.id, getD(a.id, x.id) * w + getD(b.id, x.id) * (1 - w)); setF(H.id, x.id, getF(a.id, x.id) * w + getF(b.id, x.id) * (1 - w)); }
    setD(H.id, a.id, (1 - w) * Dab); setD(H.id, b.id, w * Dab); setF(H.id, a.id, (1 - w) * Fab); setF(H.id, b.id, w * Fab);
    (S.hybridT = S.hybridT || {})[key(a.lineage, b.lineage)] = S.t; if (why !== 'player') S.lastHybT = S.t;
    nameDeme(H); updateArche(H); computeK(H);
    if (a.id === S.trackedId || b.id === S.trackedId) { setTimeout(() => emit('hybrid', H), 0); offerBranch(deme(S.trackedId), H, 'hybrid'); } // the choice stays open after the dialog
    const Lb = lin(b.lineage);
    const hv = { region: W.REGIONS[H.region], a: linC(La), b: linC(Lb), pct: Math.round(w * 100) };
    log('speciation', why === 'player' ? T('A hybrid community is founded: in {region}, {a} and {b} have merged into a distinct mixed population ({pct}% {a}). If it stays apart from both, it may become a lineage of its own.', hv) : T('Hybrid swarm: in {region}, {a} and {b} have merged into a distinct mixed population ({pct}% {a}). If it stays apart from both, it may become a lineage of its own.', hv), H.lat || W.lat[cells[0]], H.lon || W.lon[cells[0]], true, '🧬');
    return H;
  }
  function contactCells(a, b, minShare) {
    if (!sameClade(a,b)) return [];
    const r0 = Math.max(a.r0, b.r0), r1 = Math.min(a.r1, b.r1), out = [];
    if (r0 > r1) return out;
    for (let q = RS[r0]; q < RS[r1 + 1]; q++) {
      const c = W.landIdx[q], va = a.dens[c], vb = b.dens[c];
      if (va > 5 && vb > 5 && Math.min(va, vb) / (va + vb) >= minShare) out.push(c);
    }
    return out;
  }
  function hybridZones() {
    const A = alive();
    if (!S.mode.manyKinds && A.length >= humanDemeCap() - 2) return;
    for (let i = 0; i < A.length; i++) for (let j = i + 1; j < A.length; j++) {
      const a = A[i], b = A[j];
      if (a.lineage === b.lineage || !a.alive || !b.alive) continue;
      const D = getD(a.id, b.id);
      if (D < 2.5 || compat(a, b) < 0.05) continue; // too similar to matter, or too different to interbreed
      const k = key(a.lineage, b.lineage);
      if (S.hybridT && S.hybridT[k] && S.hybridT[k] - S.t < 80000) continue;
      if (S.lastHybT !== undefined && S.lastHybT - S.t < 25000) return; // hybrid swarms that persist are rare
      const cells = contactCells(a, b, 0.3);
      if (cells.length < 5) continue;
      let pop = 0; for (const c of cells) pop += a.dens[c] + b.dens[c];
      if (pop < 3000 || rnd() > 0.1 * Math.min(2, Math.sqrt(a.policy.openness * b.policy.openness) * (a.m ? a.m.open || 1 : 1))) continue; // openness to outsiders lets mixed communities hold together
      makeHybrid(a, b, cells, 'zone');
      return; // one per structure pass
    }
  }
  // what stands between your people and a hybrid swarm (for the Society tab)
  function hybridOutlook(d) {
    let best = null, bc = [];
    for (const x of alive()) if (x.lineage !== d.lineage) { const cs = contactCells(d, x, 0.3); if (cs.length > bc.length) { bc = cs; best = x; } }
    if (!best) {
      for (const x of alive()) if (x.lineage !== d.lineage) { const cs = contactCells(d, x, 0.05); if (cs.length > bc.length) { bc = cs; best = x; } }
      return { other: best, reason: best ? T('you border {name}, but neither side lives deep among the other', { name: best.name }) : T('you share no land with another lineage') };
    }
    const D = getD(d.id, best.id), cp = compat(d, best);
    let pop = 0; for (const c of bc) pop += d.dens[c] + best.dens[c];
    const k = key(d.lineage, best.lineage);
    const reason = D < 2.5 ? T('you and {name} are still too alike to form a distinct mix', { name: best.name })
      : cp < 0.05 ? T('{name} are too divergent to interbreed', { name: best.name })
      : bc.length < 5 ? T('the shared zone is too small ({n} of 5 cells)', { n: bc.length })
      : pop < 3000 ? T('too few people live in the shared zone')
      : S.hybridT && S.hybridT[k] && S.hybridT[k] - S.t < 80000 ? T('a mixed community of these two lineages formed recently')
      : S.lastHybT !== undefined && S.lastHybT - S.t < 25000 ? T('persistent hybrid swarms are rare: none can form for another {n} years', { n: Math.round(25000 - (S.lastHybT - S.t)).toLocaleString() })
      : null;
    // the chance per structure pass once nothing blocks it (same formula as hybridZones); shown even while blocked, so
    // the Openness slider visibly moves it
    const pot = 0.1 * Math.min(2, Math.sqrt(d.policy.openness * best.policy.openness) * (d.m ? d.m.open || 1 : 1));
    const parts = { openness: pot - 0.1 * Math.min(2, Math.sqrt(best.policy.openness) * (d.m ? d.m.open || 1 : 1)) };
    return { other: best, cells: bc.length, compat: cp, reason, chance: reason ? 0 : pot, pot, parts };
  }
  // how close the player's people are to branching (Society tab): the nearest of the three ways a split happens in
  // structure() — a regional branch, a highland ecotype, an isolate — as progress 0–1 towards its threshold.
  // The regional threshold moves with Dispersal and Openness (regionSplitShare), so the policies steer it.
  function splitOutlook(d) {
    const out = { p: 0, kind: null, share: regionSplitShare(d), parts: {}, reason: null };
    if (!d || !d.alive || d.total <= 0) return out;
    const { best, rc } = dominantRegion(d);
    let v2 = 0, r2 = -1; for (let r = 0; r < 18; r++) if (r !== best && rc[r] > v2) { v2 = rc[r]; r2 = r; }
    const need = Math.max(801, out.share * d.total);
    const pR = Math.min(1, v2 / need);
    out.region = r2 >= 0 ? r2 : null; out.regionShare = v2 / Math.max(1, d.total);
    out.parts.region = pR;
    out.parts.dispersal = 0.2 / out.share * Math.pow(d.policy.openness || 1, 0.25) - 1; /* > 0: the policies lower the threshold */
    let pE = 0;
    if (!d.ecotype) for (const key in ECOTYPES) { const E = ECOTYPES[key]; pE = Math.max(pE, Math.min(1, ecoPop(d, E) / Math.max(E.minPop, E.minShare * d.total))); }
    out.parts.ecotype = pE;
    out.p = Math.max(pR, pE); out.kind = pE > pR ? 'ecotype' : 'region';
    const cool = Math.max(d.splitT !== undefined ? splitCool() - (d.splitT - S.t) : 0, d.mergeT !== undefined ? splitCool() - (d.mergeT - S.t) : 0);
    if (cool > 0 && out.kind === 'region') out.reason = T('your people split or re-joined recently: no new regional branch for {n} years', { n: Math.round(cool).toLocaleString() });
    else if (alive().length >= demeCap(d)) out.reason = T('the world holds too many separate populations for now');
    return out;
  }
  // ---------------- alleles ----------------
  function favourAllele(d, k) {
    if (foreign(d)) return false;
    const p = d.alleles[k] || 0;
    if (p <= 0 || p >= 0.99 || d.EP < 2) return false;
    d.EP -= 2; d.alleles[k] = Math.min(1, p + 0.08 * (1 - p) + 0.02); d.kDirty = true;
    return true;
  }
  // a preference your people adopt for a look (mate choice, beauty ideals): extra selection on the gene behind it while it
  // lasts. Strong enough to overcome the "attractive only while rare" brake and drive a colour to fixation, but it cannot
  // conjure a mutation, and drift, gene flow and natural selection keep acting.
  const LOOK_COST = 3, LOOK_YEARS = 2000, LOOK_S = 0.05;
  const prefActive = (d, k) => !!(d.prefs && d.prefs[k] !== undefined && d.prefs[k] < S.t);
  function favourLook(d, k) {
    const p = d.alleles[k] || 0;
    if (!ALLELES[k] || p <= 0 || p >= 0.995 || d.EP < LOOK_COST || prefActive(d, k)) return false;
    d.EP -= LOOK_COST; (d.prefs = d.prefs || {})[k] = S.t - LOOK_YEARS;
    if (d.id === S.trackedId) log('genetic', T('{name} come to prize {look}: mate choice now favours it.', { name: d.name, look: ALLELES[k].n.toLowerCase() }), d.lat, d.lon, false);
    return true;
  }
  // a hefty price to make a mutation arise outright: it starts at about 5%, enough to escape loss by drift, but
  // whether it then spreads is up to selection, gene flow and drift
  // simple loss-of-function changes are cheap; regulatory, polygenic and novel colour variants dear
  const MUT_PRICE = { mc1r: 10, duffy: 10, athal: 10, g6pd: 10, hbs: 12, amy1: 12, adh1b: 12, aldh2: 12, herc2: 12, kitlg: 12, tyrp1: 12,
    lct: 14, fads: 14, slc: 14, oca2: 14, edar: 14, cpt1a: 14, mfsd12: 14, amber: 14, egln1: 16, pde10a: 16, apoe3: 16, epas1: 18, gold: 18, white: 18, redface: 18, silver: 18, foxp: 20, pyg: 20, prnp: 14 };
  const mutCost = k => MUT_PRICE[k] || 15;
  const MUT_COST = 15;
  function induceAllele(d, k) {
    if (foreign(d)) return false;
    const cost = mutCost(k);
    if (!ALLELES[k] || (d.alleles[k] || 0) > 0 || d.EP < cost) return false;
    d.EP -= cost;
    d.alleles[k] = 0.05; d.alleleSrc[k] = d.lineage; (d.geneSeen = d.geneSeen || {})[k] = 1;
    const first = !S.alleleFirst[k]; S.alleleFirst[k] = S.alleleFirst[k] || S.t;
    log('genetic', first ? T('New mutation: {gene} ({sym}) arises in {name}, the first time anywhere. {desc}', { gene: ALLELES[k].n, sym: ALLELES[k].gene, name: d.name, desc: ALLELES[k].d })
      : T('New mutation: {gene} ({sym}) arises in {name}. {desc}', { gene: ALLELES[k].n, sym: ALLELES[k].gene, name: d.name, desc: ALLELES[k].d }), d.lat, d.lon, true, '🧬');
    d.kDirty = true;
    return true;
  }
  function alleleStep(d, dt) {
    if (foreign(d)) return;
    const ne = Ne(d), nc = Math.max(ne, d.total), g = dt / genTime(d);
    for (const k of ALLELE_KEYS) {
      const A = ALLELES[k];
      let p = d.alleles[k] || 0, fresh = false;
      const sv = A.s(d) + ((d.alleles[k] || 0) > 0 && prefActive(d, k) ? LOOK_S : 0); // a preference only acts on a gene already present
      if (p <= 0) {
        // a new mutation must arise AND escape loss by drift. New copies arise in every person (2N·μ per generation, N =
        // census size), and each escapes loss with probability ≈ 2s·Ne/N (Kimura; Otto & Whitlock 1997): drift in a
        // population whose effective size is below its census size loses more of them. So the supply of established
        // mutations is ≈ 4·Ne·μ·s per generation. A recessive variant is hidden from selection while rare (h < 0.5).
        if (sv <= 0) continue;
        const rate = 2 * nc * A.mu * g * Math.min(1, 2 * sv * (A.h !== undefined ? Math.max(0.1, 2 * A.h) : 1) * ne / nc);
        if (rnd() < 1 - Math.exp(-rate)) {
          // an established allele has already survived the drift of its first generations: it starts at ~1/(2Ne·s), above
          // which selection outweighs drift, and is not exposed to loss again in this step (that would count the loss twice)
          p = clamp(1 / (2 * ne * Math.max(sv, 0.005)), 1e-4, 0.05); fresh = true;
          d.alleleSrc[k] = d.lineage;
          const first = !S.alleleFirst[k];
          S.alleleFirst[k] = S.alleleFirst[k] || S.t;
          /* world firsts are told only where the variant is clearly favoured (it may well be lost again otherwise), or among your people */
          if (first && (A.s(d) >= MUT_TELL_S || isPl(d)) || d.id === S.trackedId) log('genetic', first ? T('New mutation: {allele} ({gene}) arises in {name} — the first time anywhere. {desc}', { allele: A.n, gene: A.gene, name: d.name, desc: A.d }) : T('New mutation: {allele} ({gene}) arises in {name}. {desc}', { allele: A.n, gene: A.gene, name: d.name, desc: A.d }), d.lat, d.lon, first && isPl(d), '🧬', d);
        } else continue;
      }
      const q = 1 - p;
      // dominance h (ALLELES[k].h, default 0.5 = additive): Δp = 2s·p·q·[p + h(1−2p)], which is s·p·q when h = 0.5.
      // Recessive variants (h≈0) are hidden in carriers, so selection barely sees them while rare; dominant ones (h≈1)
      // are seen at once but are slow to fix.
      const hD = A.h !== undefined ? A.h : 0.5;
      let n = Math.max(1, Math.ceil(sv * g / (hD === 0.5 ? 0.15 : 0.075))), gg = g / n;
      for (let i = 0; i < n; i++) {
        const pp = p, qq = 1 - p;
        if (A.het) { const t = typeof A.homCost === 'function' ? A.homCost(d) : A.homCost !== undefined ? A.homCost : 0.8, w11 = 1 - t, w22 = 1 - sv, wb = pp * pp * w11 + 2 * pp * qq + qq * qq * w22; p += gg * pp * qq * (pp * (w11 - 1) + qq * (1 - w22)) / wb; }
        else if (hD === 0.5) p += gg * sv * pp * qq;
        else p += gg * 2 * sv * pp * qq * (pp + hD * (1 - 2 * pp));
        p = clamp(p, 0, 1);
      }
      if (!fresh) {
        p += gauss() * Math.sqrt(Math.max(0, p * (1 - p)) * g / (2 * ne));
        if (p < 1 / (4 * ne)) p = 0; else if (p > 1 - 1 / (4 * ne)) p = 1;
      }
      /* adaptive only if selection favours it here: a neutral variant (PRNP without kuru, AMY1 without starch) that drifts back in is not news */
      if (p > 0.25 && sv >= INTRO_MIN_S && d.alleleSrc[k] !== undefined && d.alleleSrc[k] !== d.lineage && !(d.alleleTold || (d.alleleTold = {}))[k]) {
        d.alleleTold[k] = true;
        const L = lin(d.alleleSrc[k]); /* the donor is known only as a lineage, so only receiving it makes this about your people */
        if (introNote(d, 'a:' + k, A.n, L, false))
          log('genetic', T('Adaptive introgression: the {allele} allele ({gene}), inherited from {from}, has spread to {pct}% of {name}.', { allele: A.n, gene: A.gene, from: L ? linC(L) : T('another lineage'), pct: Math.round(p * 100), name: d.name }), d.lat, d.lon, true, '🧬', d);
      }
      d.alleles[k] = p;
    }
  }
  // adaptive introgression in the chronicle: told in full when your people give or receive the variant, or when it is the
  // first time anywhere; otherwise gathered into one quiet line per receiving people every ~10 kyr
  const MUT_TELL_S = 0.003;
  const INTRO_MIN_S = 0.002; // an introgressed allele counts as adaptive introgression only under at least this selection in the receivers // world-first mutations are told where selection favours them at least this much
  function introNote(d, k, what, L, donorMine) {
    const F = S.introFirst = S.introFirst || {}, first = F[k] === undefined;
    if (first) F[k] = S.t;
    if (first || isPl(d) || donorMine) return true;
    const G = S.introAgg = S.introAgg || {};
    const g = G[d.id] || (G[d.id] = { t: S.t, list: [], from: [] });
    if (!g.list.includes(what)) g.list.push(what);
    const fn = linC(L); if (!g.from.includes(fn)) g.from.push(fn);
    g.name = d.name; g.lat = d.lat; g.lon = d.lon;
    return false;
  }
  function flushIntro(all) {
    const G = S.introAgg; if (!G) return;
    for (const id in G) {
      const g = G[id]; if (!all && g.t - S.t < 10000) continue;
      delete G[id];
      const from = g.from.join(T(', '));
      log('genetic', g.list.length > 1 ? T('Adaptive introgression: {name} took {n} variants from {from}: {list}.', { name: g.name, n: g.list.length, from, list: g.list.join(T(', ')) })
        : T('Adaptive introgression: {name} acquire {what} variants from {from}.', { name: g.name, what: g.list[0], from }), g.lat, g.lon, false);
    }
  }
  // ---------------- destinies (archetypes) ----------------
  /* Destinies hold while their conditions do. A held destiny is kept while every lapsed condition is within one trait step
     of holding again (hysteresis: drift of a step either way is not a loss). Losses of the people you guide are reported once;
     a destiny regained soon after (within ARCHE_QUIET years) comes back silently, so a trait hovering at a threshold does not
     fill the chronicle. d.archeRec[id]: { lostT, shown (the last announced change was a gain), quietT } */
  const ARCHE_QUIET = 20000;
  function updateArche(d) {
    const before = d.arche;
    const now = new Set(), why = {};
    { /* own-lineage share over the last ~1,500 years, for the hermit kingdom's "no recent admixture" (Bio.recentAdmix) */
      const own = d.anc[d.lineage] || 0, h = (d.ancHist || []).filter(x => x[0] - S.t <= 1500 && x[0] >= S.t);
      if (!h.length || h[h.length - 1][0] - S.t >= 100) h.push([S.t, own]);
      d.ancHist = h; /* a new array each time: split-offs may share the parent's */
    }
    for (const a of Bio.ARCHETYPES) {
      const pr = Bio.archeProgress(d, a);
      if (pr.all) { now.add(a.id); continue; }
      if (!before.has(a.id)) continue;
      const miss = pr.ok.map((x, i) => x[1] ? null : i).filter(i => i !== null);
      if (!S.seeding && miss.every(i => {
        const [, qualifies, need] = a.cond[i];
        if (!need) return !!Bio.condGap(d, qualifies, 1);
        if (need.kind === 'forest') return d.env.forest >= need.keep;
        return typeof need.keep === 'function' && need.keep(d);
      })) now.add(a.id);
      else why[a.id] = miss.map(i => a.cond[i][0]);
    }
    const rec = d.archeRec || (d.archeRec = {}), isTr = d.id === S.trackedId;
    for (const id of now) if (!before.has(id)) {
      const a = Bio.ARCH[id], first = !S.archeFirst[id], r = rec[id] || (rec[id] = {});
      S.archeFirst[id] = S.archeFirst[id] || S.t;
      const again = d.archeEver.has(id);
      d.archeEver.add(id);
      const plNew = d.pl && !(d.archeSt || []).includes(id) && !(S.plArche || {})[id];
      if (plNew) (S.plArche = S.plArche || {})[id] = S.t; /* fulfilled by your own people, after you took them on */
      if (S.seeding) { r.shown = true; continue; }
      const ev = { name: d.name, destiny: a.n, icon: a.ic, insp: a.insp, fx: a.fx };
      if (again && r.lostT !== undefined && r.lostT - S.t < ARCHE_QUIET) { /* back after a short lapse: quietly, at most once per lapse window */
        if (isTr && (r.quietT === undefined || r.quietT - S.t >= ARCHE_QUIET)) { r.quietT = S.t; log('destiny', T('{name} are {destiny} {icon} again.', ev), d.lat, d.lon, false, null, d); }
        continue;
      }
      if (isTr && again) { r.shown = true; log('destiny', T('Destiny regained: {name} have become {destiny} {icon} again. {fx}', ev), d.lat, d.lon, true, a.ic, d); }
      else if (isTr || (first && !d.pl)) { r.shown = true; log('destiny', T('Destiny fulfilled: {name} have become {destiny} {icon} ({insp}). {fx}', ev), d.lat, d.lon, true, a.ic, d); }
      else if (d.pl && (plNew || first)) { /* one of your other groups (an offshoot you do not guide): it counts, and the chronicle says who */
        r.shown = true;
        log('destiny', T('Destiny fulfilled by your kin: {name}, descended from your people, have become {destiny} {icon} ({insp}). {fx}', ev), d.lat, d.lon, true, a.ic, d);
      }
    }
    for (const id of before) if (!now.has(id)) {
      const a = Bio.ARCH[id], r = rec[id] || (rec[id] = {});
      r.lostT = S.t;
      if (S.seeding || !isTr || r.shown === false) continue;
      r.shown = false;
      const miss = why[id] || [];
      log('destiny', miss.length ? T('Destiny lost: {name} are no longer {destiny} {icon} — {cond} no longer holds.', { name: d.name, destiny: a.n, icon: a.ic, cond: miss.join(T(', ')) })
        : T('Destiny lost: {name} are no longer {destiny} {icon}.', { name: d.name, destiny: a.n, icon: a.ic }), d.lat, d.lon, true, a.ic, d);
    }
    d.arche = now; d.m = Bio.mods(d); d.kDirty = true;
  }
  // ---------------- domesticates & lifeways ----------------
  function biomeShares(d) {
    const acc = new Float64Array(16);
    for (let q = RS[d.r0]; q < RS[d.r1 + 1]; q++) { const c = W.landIdx[q]; if (d.dens && d.dens[c] > 0) acc[W.biome[c]] += d.dens[c]; }
    return acc;
  }
  function domesticate(d, kind) {
    if (!d.dom) d.dom = new Set();
    const pool = kind === 'crop' ? Bio.CROPS : Bio.ANIMALS;
    const pre = kind === 'crop' ? 'c:' : 'a:';
    if ([...d.dom].some(x => x.startsWith(pre))) return;
    const bs = biomeShares(d);
    const score = (x, local) => { let s2 = 0; for (const b in x.suit) s2 += x.suit[b] * bs[b]; return s2 * (local ? 1 : 0.4); };
    // only species whose wild ancestors actually live in the group's range; otherwise crops must come from neighbours
    const inRange = k => { const o = domOutlook(d, pre + k); return o && (o.done || (o.over || 0) >= 0.05); };
    const cand = Object.entries(pool).filter(([k, x]) => !x.companion && Bio.WILDDOM[pre + k] && inRange(k)).map(([k, x]) => [k, x, score(x, true)]).filter(z => z[2] > 0).sort((a2, b2) => b2[2] - a2[2]);
    const local = cand;
    const pick = cand.slice(0, 1);
    if (!pick.length && d.id === S.trackedId) log('culture', T('{name} find no wild animals here suitable for domestication — herders must acquire livestock from neighbours.', { name: d.name }), d.lat, d.lon, false);
    for (const [k] of pick) {
      d.dom.add(pre + k);
      if (hasLv(pre + k)) setCropLv(d, pre + k, Math.max(CROP_NEW, cropLv(d, pre + k)));
      learnAnimalSkill(d, pre + k);
    }
    d.domVer = (d.domVer || 0) + 1;
    if (pick.length && (d.id === S.trackedId || rnd() < 0.5)) {
      const what = pick.map(z => z[1].ic + ' ' + z[1].n.toLowerCase()).join(T(' and '));
      log('culture', local.length ? T('{name} domesticate {what}.', { name: d.name, what }) : T('{name} domesticate {what} from local wild relatives.', { name: d.name, what }), d.lat, d.lon, d.id === S.trackedId, kind === 'crop' ? '🌾' : '🐄');
    }
  }
  // ---- emergent domestication ----
  const hasDomKind = (d, pre) => !!d.dom && [...d.dom].some(x => x.startsWith(pre) && !((x.startsWith('a:') ? Bio.ANIMALS : Bio.CROPS)[x.slice(2)] || {}).companion);
  const hasGrazers = d => !!d.dom && [...d.dom].some(k => { const a = k.startsWith('a:') && Bio.ANIMALS[k.slice(2)]; return a && !a.companion && !a.barnyard; });
  const DOM_TECH = { 'a:dog': 'dogs', 'a:horse': 'horses', 'a:mammoth': 'mammoths' };
  function inWild(k, c, raw) {
    const w = Bio.WILDDOM[k]; if (!w.regions.includes(W.region[c])) return 0;
    if (!raw && wildGone(k, W.region[c])) return 0; // hunted (or frozen) out of this region for good
    if (w.lat && (Math.abs(W.lat[c]) < w.lat[0] || Math.abs(W.lat[c]) > w.lat[1])) return 0;
    return w.biomes[W.biome[c]] || 0;
  }
  S.mapsWild = (k, c) => {
    const w = Bio.WILDDOM[k];
    return !w.fantasy && (!w.game || S.mega[W.region[c]] >= 0.6) && inWild(k, c) >= 0.45;
  };
  // [people, people x inWild(k, c), people x inWild(k, c, true)] over a people's range (cells with > 1 person); the same sums as
  // calling inWild per cell, with its per-region tests done once per region
  const WA_OKR = new Uint8Array(256), WA_OUT = [0, 0, 0];
  // domTick asks about every wild species for one people in a row: WA_D marks that people, and its occupied cells (in range
  // order, so the sums come out the same) are listed once in WA_C instead of scanning its whole latitude band per species
  let WA_D = null, WA_N = -1; const WA_C = new Int32Array(N);
  function wildAmong(d, k) {
    const w = Bio.WILDDOM[k], okR = WA_OKR, nR = W.REGIONS.length;
    for (let r = 0; r < nR; r++) okR[r] = !w.regions.includes(r) ? 0 : wildGone(k, r) ? 2 : 1;
    const wl = w.lat, wb = w.biomes, game = w.game, li = W.landIdx, dn = d.dens, BIO = W.biome;
    let tot = 0, over = 0, overR = 0;
    if (WA_D === d) {
      if (WA_N < 0) { let n = 0; for (let q = RS[d.r0], qe = RS[d.r1 + 1]; q < qe; q++) { const c = li[q]; if (dn[c] > 1) WA_C[n++] = c; } WA_N = n; }
      for (let i = 0; i < WA_N; i++) {
        const c = WA_C[i], v = dn[c];
        tot += v;
        const ok = okR[REG[c]];
        if (!ok || (wl && (Math.abs(LAT[c]) < wl[0] || Math.abs(LAT[c]) > wl[1]))) continue;
        const b = wb[BIO[c]] || 0;
        if (ok === 1) over += v * b;
        if (game) overR += v * b;
      }
      WA_OUT[0] = tot; WA_OUT[1] = over; WA_OUT[2] = overR;
      return WA_OUT;
    }
    for (let q = RS[d.r0], qe = RS[d.r1 + 1]; q < qe; q++) {
      const c = li[q], v = dn[c]; if (!(v > 1)) continue;
      tot += v;
      const ok = okR[REG[c]];
      if (!ok || (wl && (Math.abs(LAT[c]) < wl[0] || Math.abs(LAT[c]) > wl[1]))) continue;
      const b = wb[BIO[c]] || 0;
      if (ok === 1) over += v * b;
      if (game) overR += v * b;
    }
    WA_OUT[0] = tot; WA_OUT[1] = over; WA_OUT[2] = overR;
    return WA_OUT;
  }
  // chance per 1,000 years that people living among a wild species domesticate it, and why
  function domOutlook(d, k) {
    const w = Bio.WILDDOM[k], lv = t => d.techs.level(t), crop = k.startsWith('c:');
    if (d.dom && d.dom.has(k)) return { done: true };
    let [tot, over, overR] = wildAmong(d, k);
    const feral = feralOf(d, k); // weedy stands or feral herds left from earlier farming and herding live where the people live
    if (feral >= 0.1) over = Math.max(over, d.total * Math.min(1, 4 * feral));
    const among = over; // people living among the wild species
    over = tot ? over / tot : 0;
    if (among < 300 && overR >= 300) return { p: 0, over: overR / tot, reason: T('hunted to extinction here') };
    if (among < 300) return { p: 0, over, reason: crop ? T('no wild stands where you live') : T('no wild herds where you live') };
    const parts = {};
    let reason = null;
    if (w.game && S.mega[d.region] < 0.6) reason = T('hunted almost to extinction here');
    if (k === 'a:dog' && (lv('projectile') < 0.5 || lv('symbolism') < 0.5)) reason = T('needs hunters with projectiles and symbolic culture');
    if (k !== 'a:dog' && !w.fantasy) {
      const grazingStock = !crop && !Bio.ANIMALS[k.slice(2)].barnyard;
      /* herders: people who already keep herds. (Hunters with projectiles, exchange and stewardship also counted; those are universal
         by ~225 ka, so sheep, camels and horses were tamed from 212 ka and herds fed ×4 more people through every glacial, 24 Nov 2026) */
      const herder = grazingStock && lv('pastoralism') >= 0.3;
      if (lv('storage') < 0.5 && lv('agriculture') < 0.3 && !herder && !(crop && lv('cultivation') >= 0.5)) reason = crop ? T('needs settled life (sedentism) or cultivation to tend wild stands') : T('needs settled life or herding to keep animals');
    }
    if (k === 'a:mammoth' && (!d.dom || !d.dom.has('a:dog') || d.traits.language < 0.6)) reason = T('needs dogs and language ≥ 60%');
    parts.range = clamp((Math.log10(among + 1) - 2.5) / 2, 0.05, 1); // what counts is how many people live among them, not what share of a large population
    // tending wild stands on the move rarely changes them: the harvest must be kept apart and resown, which takes people who stay put
    parts.settled = crop || w.settled ? 0.15 + lv('storage') + 0.4 * lv('grinding') * (crop ? 0.3 + 0.7 * lv('storage') : 0) + 0.3 * lv('agriculture') + (crop ? lv('cultivation') * (0.15 + 0.45 * lv('storage')) : 0) : 0.5 + 0.3 * lv('storage');
    parts.numbers = clamp(Math.log10(d.total + 1) - 3.3, 0.2, 1.5);
    parts.climate = stableClimate() || k === 'a:dog' ? 1 : crop ? 0.01 : 0.05; // wolves came to hunters' camps (the commensal pathway): no need of a stable climate for farming or herding
    parts.herds = w.game ? Math.pow(Math.min(1, S.mega[d.region]), 2) : 1;
    parts.care = d.manage && d.manage[k] && d.manage[k] < S.t ? 4 : 1;
    if (feral) parts.feral = 1 + 40 * feral; // half-domestic stands or feral herds: little selection left to do
    // planning depth and temper: keeping a herd through lean seasons without eating it asks as much as keeping seed corn (all but the dog, which came to us)
    if (!w.fantasy && k !== 'a:dog') { const r = cropReady(d); parts.plan = r.plan; parts.temper = r.temper; }
    const tendGate = false; // (was: before 13 ka only the guided people could domesticate a crop, and only by tending it; see cropReady)
    const runNeed = Math.round(RUNUP * (1 - Math.min(0.8, 2.5 * feral)));
    if (crop && !reason && !w.fantasy && (d.runup || 0) < runNeed && lv('agriculture') < 0.3) reason = T('needs {m} years of settled tending of wild stands in a mild climate (now {n})', { n: Math.round(d.runup || 0).toLocaleString(), m: runNeed.toLocaleString() });
    if (crop && d.traits.carnivory >= 0.75) reason = T('obligate carnivores do not tend plants');
    if (!crop && !w.fantasy && d.traits.herbivory >= 0.75 && k === 'a:dog') reason = T('obligate herbivores do not hunt with wolves');
    let p = 0.2 * w.ease; for (const x in parts) p *= parts[x];
    if (w.fantasy && d.id !== S.trackedId) p *= 0.05; // fantasy paths are for players (and rare AI quirks)
    /* was a calendar gate (AI × 0.02 before 13 ka); now condition-based: domestication already needs sedentism, cultivation, farming or
       herding (which unguided peoples rarely take up before ~15 ka) and, except for dogs, a warm, stable climate (× 0.01 for crops,
       × 0.05 for animals otherwise), so pre-Holocene domestication stays rare without a date */
    if (d.id !== S.trackedId && S.t > 35000 && k === 'a:dog') p *= 0.005; // (was 0.05: ~4 Middle Pleistocene dogs per world, the first at 209 ka) AI calibration: the first undisputed dogs are ~15–30 ka (Goyet-like early tries rarely took)
    return { p: reason ? 0 : Math.min(2, p), over, parts, reason, managed: parts.care > 1, tendGate, crop };
  }
  /* the run-up to farming: years in which a people both tends wild stands (cultivation) and lives settled on stores (storage)
     while the climate is mild. It counts down at the same pace when any of these lapses, so a cold snap undoes the work: the
     Younger Dryas set back the Natufians, and the short warm spells of a glacial never add up. Wild cereals took ~2,000 years
     of tending to show the domestication syndrome (Fuller 2007); crops, and so farming, need RUNUP years of it.
     (Tried and dropped: counting only peoples living on wild seeds. In the model, seed dependence differs more between worlds
     than between the last interglacial and the Holocene, so in some worlds no one ever farmed.) */
  const RUNUP = 2000;
  /* Why farming came in this interglacial and not the last one. A calendar gate used to say so (no unguided crops before 13 ka),
     because in the model the Eemian (~129–116 ka) is as farmable as the Holocene: long, mild and stable, with storage, grindstones
     and tending already known, and densities like those of late-glacial foragers. What does differ between the peoples who saw the
     two interglacials is the people themselves, so that is what now decides it (for everyone, guided or not):
     - plan: language & cognition, the planning depth a delayed-return economy needs (sowing for a harvest a season away, keeping
       seed corn through a hungry winter; Woodburn 1982, Wadley 2010). Peoples of the last interglacial sit near 0.65–0.68, those of
       the late glacial near 0.78 (it climbs through the glacial in the model as it did in the record of behavioural modernity).
     - temper: self-domestication. Villages of hundreds who cannot walk away from each other, and stores that others could take,
       need tolerance of crowding and of strangers and low reactive aggression (Wrangham 2019; Hare 2017; Bowles & Choi 2013 on
       property). Tameness ~0.26 and aggression ~0.31 at 125 ka, ~0.33 and ~0.22 by 13 ka.
     Both scale the chance of domesticating a crop (and of inventing farming without one); a people that has them farms in any warm,
     stable interglacial, and a guided people can breed or buy towards them. Farming learned from neighbours needs neither. */
  /* Each is full (1) at the late-glacial values (language 0.77; tameness 0.32 with aggression 0.23) and falls by e^-READY_K per
     unit of shortfall (0.05 of language; 0.11 of tameness gap plus aggression excess). Worlds differ in how far their peoples have
     come by 129 ka, so this was calibrated on repeated runs from four 140 ka saves of the 400 ka start: where peoples reach the
     Eemian at the usual ~0.67 / 0.26 / 0.32 the product is ~1/200,000 and they never farmed in 50 runs; where they arrive at the
     values most worlds reach only by ~60 ka (0.72 / 0.29 / 0.30; one save in four) it is ~1/1,000, and 8 Eemians in 30 saw farmers
     (READY_K 3.3: 5 in 9; 4: 1 in 20). Overall roughly one last interglacial in fifteen to twenty. */
  const READY_K = 3.6;
  function cropReady(d) {
    const tr = d.traits;
    const plan = Math.exp(-READY_K * Math.max(0, (0.77 - tr.language) / 0.05));
    const temper = Math.exp(-READY_K * Math.max(0, (0.32 - (tr.tame || 0) + (tr.aggression ?? 0.33) - 0.23) / 0.11));
    return { plan, temper, r: plan * temper };
  }
  const nbFarm = d => ((d.nbLv || {}).agriculture || 0) > 0.3; // farming next door: it is learned, not reinvented (no run-up)
  function runupTick(d, gap) {
    const on = d.techs.level('cultivation') >= 0.5 && d.techs.level('storage') >= 0.5 && climSettle() >= 0.5;
    d.runup = on ? Math.min(RUNUP * 3, (d.runup || 0) + gap) : Math.max(0, (d.runup || 0) - gap);
  }
  function domTick(d, gap) {
    runupTick(d, gap);
    if (!d.dom) d.dom = new Set();
    // keep animal skills and domesticates in step (skills also spread between neighbours)
    for (const k in DOM_TECH) if (d.techs.level(DOM_TECH[k]) >= 0.5 && !d.dom.has(k)) { d.dom.add(k); d.domVer = (d.domVer || 0) + 1; if (hasLv(k)) setCropLv(d, k, Math.max(CROP_NEW, cropLv(d, k))); }
    /* Crops and herds do not outlast the way of life that keeps them. Without herding, farming or settled life the herds scatter.
       (They used to be kept for ever, so peoples who farmed in one interglacial were still listed with a dozen domesticates deep
       into the next glacial.) Crops and herds have a domestication level instead (cropLevels, stockLevels): it rises while they are
       farmed or herded and falls when no one keeps them, and below CROP_FERAL they count as wild again. */
    { const lost = [];
      cropLevels(d, gap, lost);
      stockLevels(d, gap, lost);
      if (lost.length) { d.domVer = (d.domVer || 0) + 1; d.kDirty = true;
        if (d.id === S.trackedId) log('culture', T('{name} lose their domesticated {list}: with no one farming or herding, the crops run wild and the herds scatter.', { name: d.name, list: lost.join(', ') }), d.lat, d.lon, false); } }
    WA_D = d; WA_N = -1; // nothing below moves people, so wildAmong can reuse one list of this people's occupied cells
    try {
      for (const k in Bio.WILDDOM) {
        if (d.dom.has(k)) continue;
        const o = domOutlook(d, k);
        if (!o.p || rnd() > 1 - Math.exp(-o.p * gap / 1000)) continue;
        const top = Object.entries(o.parts).filter(([x]) => x !== 'range' && x !== 'herds').sort((a, b) => b[1] - a[1])[0];
        grantDom(d, k, o.managed ? T('after generations of deliberate tending') : top && top[0] === 'settled' ? T('as settled people tend them') : T('as people live among them'));
      }
    } finally { WA_D = null; }
  }
  /* Crop domestication levels (d.domLv: crop key → 0..1). The domestication syndrome (seeds that stay on the stalk, bigger grain,
     no dormancy) is selected by sowing and reaping, and took one to three thousand years after the first fields (Fuller 2007;
     teosinte to maize much longer). A crop starts at CROP_NEW when first taken into cultivation and rises towards 1 while it is
     farmed (CROP_RISE, faster under full farming); yields grow with it (cropYield). When no one sows it, the domestic form dies out or
     goes feral (weedy rice, feral rye): the level falls (CROP_FALL, faster in a harsh climate), and below CROP_FERAL the crop counts
     as wild again. What is left of it lingers as weedy stands by the old fields until it fades out (CROP_GONE); they make
     redomestication quicker and cheaper (feralOf), and taking the crop up again starts from where the level stands. */
  const CROP_NEW = 0.4, CROP_RISE = 1500, CROP_FALL = 1100, CROP_FERAL = 0.25, CROP_GONE = 0.03;
  const mergeLv = (a, b) => { const o = Object.assign({}, a); for (const k in b || {}) o[k] = Math.max(o[k] || 0, b[k]); return o; }; // the better-bred stock spreads
  const cropYield = L => L <= 1 ? 0.6 + 0.4 * clamp(L, 0, 1) : 1 + 0.5 * Math.min(1, L - 1); // above 1: genetically engineered crops (to 160%: ×1.3)
  const CROP_GE = 0.6, CROP_GE_RISE = 60; // how far genetic engineering lifts a crop past full domestication, and how fast (years)
  const cropsKeepable = d => (stableClimate() && S.climate.Gt <= 0.3) || (d.techs.level('cultivation') >= 0.5 && climSettle() >= 0.5);
  const cropLv = (d, k) => (d.domLv && d.domLv[k]) || 0;
  const feralOf = (d, k) => d.dom && d.dom.has(k) ? 0 : cropLv(d, k); // weedy stands of a crop no longer farmed, feral herds of stock no longer kept
  /* Herd animals have a level too (same map, same thresholds). Tameness, smaller horns and brains, docility and milk yield were bred
     over one to two thousand years after the first herds (Zeder 2008 on goats and sheep; cattle shrank for millennia after
     Neolithic capture); meat and milk grow with it, as crop yields do. Untended herds go feral, and feral stock loses its domestic
     traits within a few hundred generations (feral pigs regain the wild-boar coat and tusks; mustangs, brumbies and the feral
     camels of Australia keep some) but survives in the wild for thousands of years, so it can be taken up again from where it
     stands. Dogs and mammoths (companions) are kept for the hunt and the company and have no level. */
  const STOCK_RISE = 1200, STOCK_FALL = 1100;
  const hasLv = k => k.startsWith('c:') || (k.startsWith('a:') && !!Bio.ANIMALS[k.slice(2)] && !Bio.ANIMALS[k.slice(2)].companion);
  function stockLevels(d, gap, lost) {
    const m = d.domLv || (d.domLv = {}), lv = t => d.techs.level(t);
    for (const k of d.dom) if (k.startsWith('a:') && hasLv(k) && !(k in m)) m[k] = 1; // older saves: herds already kept are fully domestic
    // herded or kept beside the fields (a village alone does not keep a herd); horses also follow their own skill
    const keep = Math.max(lv('pastoralism'), lv('agriculture'));
    for (const k of Object.keys(m)) {
      if (!k.startsWith('a:')) continue;
      if (!hasLv(k)) { delete m[k]; continue; }
      const def = Bio.ANIMALS[k.slice(2)], L = m[k], on = d.dom.has(k);
      const tend = keep >= 0.25 ? clamp(keep, 0.3, 1) : DOM_TECH[k] && lv(DOM_TECH[k]) >= 0.5 ? 0.3 : 0;
      if (on && tend) setCropLv(d, k, L + (1 - L) * (1 - Math.exp(-gap * tend / STOCK_RISE)));
      else setCropLv(d, k, Math.min(L, 1) * Math.exp(-gap / STOCK_FALL));
      if (on && !tend && m[k] < CROP_FERAL) { d.dom.delete(k); lost.push(def.n.toLowerCase()); }
    }
  }
  function setCropLv(d, k, L) { // record a crop's level; the yields (cropSuit) are recomputed when it moves by a twentieth
    const m = d.domLv || (d.domLv = {}), old = m[k] || 0;
    if (L < CROP_GONE && !(d.dom && d.dom.has(k))) delete m[k]; else m[k] = L;
    if (Math.round(old * 20) !== Math.round(L * 20)) { d.domVer = (d.domVer || 0) + 1; d.kDirty = true; }
  }
  function editedCropLevels(d, years) {
    const exposure = d.demo?.gen || 0;
    if ((!d.domLv && !exposure) || !d.dom || d.techs.level('agriculture') < 0.25) return;
    for (const k of d.dom) {
      if (!k.startsWith('c:')) continue;
      const level = d.domLv?.[k] ?? 1;
      if (level < 0.95 || (!exposure && level <= 1)) continue;
      const target = 1 + CROP_GE * exposure;
      setCropLv(d, k, level + (target - level) * -Math.expm1(-years / CROP_GE_RISE));
    }
  }
  function cropLevels(d, gap, lost) {
    const m = d.domLv || (d.domLv = {}), lv = t => d.techs.level(t);
    for (const k of d.dom) if (k.startsWith('c:') && !(k in m)) m[k] = 1; // older saves: crops already farmed are fully domestic
    // crops are sown where people farm, or tend wild stands while the climate is mild enough to tend them
    const tend = lv('agriculture') >= 0.25 ? clamp(lv('agriculture'), 0.3, 1) : lv('cultivation') >= 0.5 && climSettle() >= 0.5 ? 0.3 : 0;
    const harsh = 1.5 - 0.5 * clamp(climSettle(), 0, 1);
    for (const k of Object.keys(m)) {
      if (k.startsWith('a:')) continue; // herds: stockLevels
      const def = Bio.CROPS[k.slice(2)]; if (!def) { delete m[k]; continue; }
      const L = m[k], on = d.dom.has(k);
      if (on && tend && L >= 1) continue; // edited lines spread and recede on the demographic clock
      if (on && tend) setCropLv(d, k, L + (1 - L) * (1 - Math.exp(-gap * tend / CROP_RISE)));
      else setCropLv(d, k, Math.min(L, 1) * Math.exp(-gap * harsh / CROP_FALL));
      if (on && !tend && m[k] < CROP_FERAL) { d.dom.delete(k); lost.push(def.n.toLowerCase()); }
    }
  }
  function learnAnimalSkill(d, k) {
    const id = DOM_TECH[k];
    if (!id || has(d, id)) return;
    d.techs.lv[id] = 0.6;
    markKnown(d, id);
  }
  function grantDom(d, k, why) {
    {
      if (!d.dom) d.dom = new Set();
      const crop = k.startsWith('c:'), def = (crop ? Bio.CROPS : Bio.ANIMALS)[k.slice(2)], feral = feralOf(d, k);
      d.dom.add(k); d.domVer = (d.domVer || 0) + 1; d.kDirty = true;
      if (hasLv(k)) setCropLv(d, k, Math.max(CROP_NEW, feral)); // a new crop or herd is only partly domestic; weedy stands and feral herds start further on
      if (feral >= 0.1) why = crop ? T('from the weedy stands by their forebears\' old fields') : T('from the feral herds descended from their forebears\' stock');
      // cultivation and herding know-how begin with the first domesticate
      if (crop) d.techs.lv.agriculture = Math.max(d.techs.level('agriculture'), 0.3);
      else if (!def.companion) d.techs.lv.pastoralism = Math.max(d.techs.level('pastoralism'), 0.3);
      learnAnimalSkill(d, k);
      const first = !S.demes.some(x => x !== d && x.alive && x.dom && x.dom.has(k));
      if (first || d.id === S.trackedId) log('culture', first ? T('{name} domesticate {icon} {what} {why} — the first time anywhere.', { name: d.name, icon: def.ic, what: def.n.toLowerCase(), why }) : T('{name} domesticate {icon} {what} {why}.', { name: d.name, icon: def.ic, what: def.n.toLowerCase(), why }), d.lat, d.lon, true, def.ic);
    }
  }
  // guaranteed domestication: once the right skills are in place, a people can commit to taming a species outright.
  // The price rises steeply with difficulty (rare for wheat, enormous for mammoths), so it serves deliberate fantasies.
  const DOM_UNLOCK = {
    crop:    { t: ['storage', 'grinding'], alt: ['cultivation'], n: T('Sedentism and grindstones, or cultivation') },
    stock:   { t: ['storage','agriculture'], alt: ['projectile','exchange','stewardship'], n: T('Settled farming or hunters with projectiles, exchange and stewardship') },
    settled: { t: ['storage', 'agriculture'], n: T('Sedentism and agriculture') },
    game:    { t: ['projectile', 'exchange', 'stewardship'], n: T('Projectiles, exchange networks and stewardship') },
    dog:     { t: ['projectile', 'symbolism'], n: T('Projectiles and symbolic culture') },
    mammoth: { t: ['stewardship', 'labour'], n: T('Stewardship, division of labour, tamed dogs and language ≥ 60%') },
  };
  function domGuarantee(d, k) {
    const w = Bio.WILDDOM[k], crop = k.startsWith('c:');
    if (d.dom && d.dom.has(k)) return { done: true };
    const kind = crop ? 'crop' : k === 'a:dog' ? 'dog' : k === 'a:mammoth' ? 'mammoth' : w.settled ? (Bio.ANIMALS[k.slice(2)].barnyard ? 'settled' : 'stock') : 'game';
    const U = DOM_UNLOCK[kind];
    /* a fixed price where chance-timing and effort differ (wolves came to us), times the conditions premium (see techPremium):
       the chance route (domOutlook) needs a warm, stable climate (×0.05 for herds, ×0.01 for crops otherwise) and unguided peoples
       rarely keep dogs before ~35 ka (×0.05); buying outright against those odds costs up to PREM_MAX times more. Fantasy
       domesticates are priced for players already (×3) and keep their price. */
    const odds = w.fantasy ? 1 : (stableClimate() || k === 'a:dog' ? 1 : crop ? 0.01 : 0.05) * (k === 'a:dog' && S.t > 35000 ? 0.05 : 1) * (k !== 'a:dog' ? cropReady(d).r : 1);
    const prem = clamp(Math.sqrt(1 / odds), 1, PREM_MAX);
    const feral = feralOf(d, k);
    const cost = Math.round((w.gcost || 8 / Math.pow(w.ease, 0.6) * (w.fantasy ? 3 : 1)) * prem * (1 - Math.min(0.6, 2 * feral)));
    let [tot, over, overR] = wildAmong(d, k);
    over = tot ? over / tot : 0; overR = tot ? overR / tot : 0;
    if (feral >= 0.1) over = Math.max(over, Math.min(1, 4 * feral));
    let need = null, needKey = null; // needCode: a stable code for callers that test which need it is ('huntedOut' = surviving wild herds)
    if (over < 0.02 && overR >= 0.02) { needKey = 'huntedOut'; need = T('surviving wild herds (hunted almost to extinction here)'); }
    else if (over < 0.02) { needKey = 'range'; need = crop ? T('wild stands in your range') : T('wild animals in your range'); }
    else if (w.game && S.mega[d.region] < 0.6) { needKey = 'huntedOut'; need = T('surviving wild herds (hunted almost to extinction here)'); }
    else if (U.t.some(t => d.techs.level(t) < 0.5) && !(U.alt && U.alt.every(t => d.techs.level(t) >= 0.5))) { needKey = 'skills'; need = U.n; }
    else if (kind === 'mammoth' && (!d.dom || !d.dom.has('a:dog') || d.traits.language < 0.6)) { needKey = 'skills'; need = U.n; }
    else if (crop && d.traits.carnivory >= 0.75) { needKey = 'diet'; need = T('a diet that includes plants'); }
    /* a crop bought where no one can keep it goes feral at once (cropLevels), and players re-bought it again and again through
       glacials (1 Ma playtests, 25 Nov 2026): farming needs a stable interglacial (the agricultural collapse in the culture step),
       tending wild stands a mild spell (climSettle) */
    else if (crop && !cropsKeepable(d)) { needKey = 'climate'; need = T('a climate in which crops can be kept (farming fails in glacial instability; tending needs a mild spell)'); }
    return { cost, prem, need, needCode: needKey, unlock: U.n, ok: !need };
  }
  function domesticateNow(d, k) {
    const g = domGuarantee(d, k);
    if (!g.ok || d.CP < g.cost) return false;
    d.CP -= g.cost;
    grantDom(d, k, T('through a deliberate, generations-long effort'));
    return true;
  }
  // spend tradition points to tend a wild species for 2,000 years: domestication becomes four times likelier, never certain
  function manageDom(d, k) {
    const o = domOutlook(d, k), cost = k.startsWith('c:') ? 6 : 8;
    if (o.done || !o.p && o.reason && !o.tendGate || d.CP < cost || (d.manage && d.manage[k] && d.manage[k] < S.t)) return false;
    d.CP -= cost; (d.manage = d.manage || {})[k] = S.t - 2000;
    return true;
  }
  /* Crops complement each other: a biome's value is its best crop plus CROP_MIX of the next best, which takes the soils, slopes and
     seasons the first cannot (potatoes on cold wet ground in wheat country, maize and sweet potato on hillsides above the paddies).
     For crops only: one herd animal does not graze another's pasture. */
  const CROP_MIX = 0.3;
  function suitArr(d, pre, pool, grazersOnly = false) {
    const out = new Float32Array(16), sec = pre === 'c:' ? new Float32Array(16) : null;
    if (d.dom) for (const x of d.dom) if (x.startsWith(pre)) { const def = pool[x.slice(2)]; if (!def || def.companion || grazersOnly && def.barnyard) continue; const L = d.domLv && x in d.domLv ? d.domLv[x] : 1, w = pre === 'a:' ? (TB() ? Taboos.animalUse(d, x.slice(2)) : 1) * cropYield(Math.min(1, L)) : cropYield(L); /*taboos:meat; crops and herds yield with their domestication level (no edited stock: herds stop at 1)*/ for (const b in def.suit) { const v = def.suit[b] * w; if (v > out[b]) { if (sec) sec[b] = out[b]; out[b] = v; } else if (sec && v > sec[b]) sec[b] = v; } }
    if (sec) for (let b = 0; b < 16; b++) out[b] += CROP_MIX * sec[b];
    return out;
  }
  /* Wet-rice paddies: bunded, flooded fields need warmth, water and flat ground. paddyAt(c) (0–1) is how much of a cell can be laid
     out as paddy: warm (annual mean from ~10 °C, full by 16 °C) lowland in the monsoon and rain-forest biomes, best on rivers, lake
     shores and deltas. Paddies feed people per km² whatever the wild-food base (rain forest is poor in wild food but terraced Java was
     among the densest farmland on earth): PADDY_DENS people per km² of full paddy land before the state's and metal's multipliers. */
  const PADDY_BI = new Float32Array(16); PADDY_BI[B.RAIN] = 0.2; PADDY_BI[B.TWOOD] = 0.25; PADDY_BI[B.TFOREST] = 0.2; PADDY_BI[B.SAVANNA] = 0.1; // rain-fed share of a cell; rivers, lake shores and coasts (deltas) much more
  const CEA_DENS = 250; // people a km² that desalination and indoor farming can feed on fully governed land, whatever the soil
  const PADDY_DENS = 22; // ~2–3× dry fields (FIELD_DENS) on the same land
  function paddyAt(c) {
    const bw = PADDY_BI[W.biome[c]]; if (!bw) return 0;
    const warm = clamp((W.T[c] - 10) / 6, 0, 1); if (!warm) return 0;
    const water = Math.max(bw, W.river[c] ? 1 : 0, W.lakeShore[c] || 0, W.coast[c] ? 0.6 : 0);
    return warm * flatAt(c) * water * Math.min(1, soilAt(c));
  }
  /* Farmland quality: a coarse soil map. Field farming feeds people per km² of good farmland (FIELD_DENS, before metal, states
     and industry), whatever the land's wild-food base: loess and brown earths (temperate forest, grassland) are rich; podzols
     (taiga) and the leached laterites of the rain forest poor; river alluvium is rich except in the nutrient-poor black-water
     basins of the Amazon and Congo; monsoon Asia's rain-forest lowlands are volcanic or alluvial (Java, the Mekong, Bengal) and
     farm far better than other rain forest. Densities calibrated on ~1800 (pre-industrial) and today: tools/test-modern-capacity.cjs. */
  const SOIL_BI = new Float32Array(16);
  // grassland and steppe soils are rich but dry: rain-fed fields there fail one year in several (their irrigated valleys count as river land)
  Object.assign(SOIL_BI, { [B.STEPPE]: 0.12, [B.TAIGA]: 0.1, [B.TFOREST]: 1, [B.TGRASS]: 0.55, [B.MEDIT]: 0.6, [B.DESERT]: 0.05, [B.XERIC]: 0.08,
    [B.SAVANNA]: 0.3, [B.TWOOD]: 0.45, [B.RAIN]: 0.1, [B.ALPINE]: 0.15 });
  const SOIL_ASIA = new Set([9, 10, 11, 12]); // South Asia, East Asia, Sunda, Wallacea & Philippines (W.REGIONS)
  const FIELD_DENS = 5;
  const seasonAt = c => clamp(W.T[c] / 10, 0.15, 1); // growing season: full from a mean of ~10 °C, short and frosty below
  function flatAt(c) { const el = W.elev[c]; return el < 600 ? 1 : el < 1500 ? 0.7 : el < 2500 ? 0.4 : 0.15; }
  function soilAt(c) {
    const bi = W.biome[c], asia = SOIL_ASIA.has(W.region[c]);
    let so = SOIL_BI[bi]; if (asia && (bi === B.RAIN || bi === B.TWOOD)) so = 0.75;
    if (W.river[c] && W.elev[c] < 1200) so = Math.max(so, bi === B.RAIN && !asia ? 0.3 : 1.8); // alluvium: the great river plains were the densest farmland on earth
    if (W.lakeShore[c]) so = Math.max(so, 0.8 * W.lakeShore[c]);
    return so;
  }
  // The dry floodplain can grow crops suited to nearby grassland once water is brought to it.
  // Only crops adapted to the plateau receive its highland return.
  function cropGain(suit, c, irrigation) {
    const bi = W.biome[c];
    let gain = (W.BIOMES[bi].ag - 1) * suit[bi];
    if (bi === B.ALPINE) gain = 13 * suit[bi];
    if (DESA[bi] && irrigation > 0) {
      const water = Math.max(W.river[c], W.lakeShore[c]);
      gain = Math.max(gain, (6 * irrigation - 1) * Math.max(suit[bi], water * suit[B.TGRASS]));
    }
    return gain;
  }
  const GE_BIOMES = [B.STEPPE, B.TAIGA, B.XERIC, B.ALPINE]; // edited for cold and drought: up to +0.25 suitability there
  function cropSuit(d) {
    const g = Math.round(((d.demo && d.demo.gen) || 0) * 10), c = d._crop; if (c && c.v === d.domVer && c.g === g) return c.a;
    const a = suitArr(d, 'c:', Bio.CROPS);
    if (g > 0) { let mx = 0; for (let b = 0; b < 16; b++) mx = Math.max(mx, a[b]); if (mx > 0) for (const b of GE_BIOMES) a[b] += 0.025 * g; }
    d._crop = { v: d.domVer, a, g }; return a;
  }
  function animalSuit(d) {
    const c = d._anim, grazersOnly = !has(d,'agriculture');
    if (c && c.v === d.domVer && c.grazersOnly === grazersOnly) return c.a;
    const a = suitArr(d, 'a:', Bio.ANIMALS, grazersOnly);
    d._anim = { v:d.domVer, grazersOnly, a };
    return a;
  }
  // which lifeway a cell's people follow
  function lifewayAt(d, c) {
    const bi = W.biome[c];
    if (d.techs.level('agriculture') >= 0.5) {
      if (cropGain(cropSuit(d), c, d.techs.level('irrigation')) >= 1) {
        if (has(d, 'states')) return 5;
        return (bi === 13 || bi === 12 || bi === 6) && !(has(d, 'paddy') || has(d, 'irrigation') && hasCereal(d)) ? 2 : 3; // forest farmers stay swiddeners, iron axes or not; wet-rice paddies make permanent fields
      }
    }
    if (d.techs.level('pastoralism') >= 0.5 && animalSuit(d)[bi] >= 0.5) return 4;
    if (fishHabitat(c) >= 0.35 && d.techs.level('fishing') >= 0.5) return 1;
    return 0;
  }
  function lifeMix(d) {
    const acc = [0, 0, 0, 0, 0, 0]; let tot = 0;
    const urb = has(d, 'industry') ? 0.55 : has(d, 'states') ? 0.12 : 0;
    for (let q = RS[d.r0]; q < RS[d.r1 + 1]; q++) {
      const c = W.landIdx[q], v = d.dens[c]; if (v <= 0) continue;
      const lw = lifewayAt(d, c);
      if (lw === 5) { acc[5] += v * urb; acc[3] += v * (1 - urb); } else acc[lw] += v;
      tot += v;
    }
    return acc.map(x => tot ? x / tot : 0);
  }
  // ---------------- expeditions & voyages ----------------
  // open-water cells a craft can cross: rafts ~2 (Flores), sea-going boats ~3 (Sahul, the Ryukyus, the Solomons; no
  // Pleistocene hull survives, the oldest dugout is ~10 ka), ocean navigation (outriggers, sail) far more. Madagascar,
  // across the Mozambique Channel, was settled by Austronesian sailors, not by the East Africans next door (seaGate).
  function seaCap(d) { return d.techs.level('navigation') >= 0.5 ? 9 : has(d, 'boats') ? 3 : has(d, 'raft') ? 2 : 1; }
  // a deliberate voyage reaches a little further for strong divers and sea-going peoples (sea-nomad or sea-trader
  // destinies, a living wayfinder)
  function effCap(d) { const c = seaCap(d); return c < 2 ? c : c + (d.traits.diving >= 0.6 ? 1 : 0) + ((d.m ? d.m.sea : 1) >= 1.5 ? 1 : 0); }
  function planExpedition(d, target) {
    const res = { ok: false, reason: '', gap: 0, over: 0, chance: 0, cost: 0, founders: 0 };
    if (!d || !d.alive) { res.reason = T('No population'); return res; }
    if (!W.land[target]) { res.reason = T('Choose a land destination'); return res; }
    if (W.biome[target] === B.ICE) { res.reason = T('That land is under ice'); return res; }
    const needsKit = beringRouteMask(d);
    // Dijkstra: minimise open-water cells first, then overland distance
    const INF = 1e9, dist = new Float64Array(N).fill(INF), heap = [];
    const push = (c, v) => { heap.push([v, c]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
    for (let q = RS[d.r0]; q < RS[d.r1 + 1]; q++) { const c = W.landIdx[q]; if (d.dens[c] > 2) { dist[c] = 0; push(c, 0); } }
    let found = -1, pops = 0;
    while (heap.length && pops < 120000) {
      const [v, c] = pop(); pops++;
      if (v > dist[c]) continue;
      if (c === target) { found = c; break; }
      const cy = (c / GW) | 0, cx = c - cy * GW;
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
        if (!ox && !oy) continue;
        const yy = cy + oy; if (yy < 1 || yy >= GH - 1) continue;
        const j = yy * GW + (cx + ox + GW) % GW;
        const sea = !W.land[j] || W.biome[j] === B.ICE;
        const step = sea ? 1000 : Math.hypot(ox * W.cosLat[c], oy);
        const nv = v + step;
        if (nv < dist[j] && nv < 20000) {
          if (needsKit) needsKit[j] = needsKit[c] || (beringSide[c] === 1 && beringSide[j] === 2);
          dist[j] = nv; push(j, nv);
        }
      }
    }
    if (found < 0) { res.reason = T('Too far — no route found'); return res; }
    if (needsKit && needsKit[target]) {
      res.reason = T('The first Beringian settlers need winter insulation and a reliable food supply from hunting, storage or kayaks.');
      return res;
    }
    res.gap = Math.floor(dist[target] / 1000);
    res.over = Math.round(dist[target] % 1000);
    const cap = effCap(d);
    res.chance = clamp(0.85 * Math.exp(-Math.max(0, res.gap - cap) / 1.3) * Math.exp(-res.over / 70) * (1 + 0.4 * d.traits.diving) * (d.m ? d.m.sea : 1), 0.01, 0.95);
    res.cost = 0;
    res.founders = Math.round(clamp(d.total * 0.08, 50, 400));
    if (res.gap > cap + 6) { res.reason = res.gap <= 3 ? T('Beyond any hope with your craft (needs boats)') : T('Beyond any hope with your craft (needs ocean navigation)'); return res; }
    const sg = res.gap ? seaGate(d) : 0;
    if (sg && (SAHUL[target] || MADA[target])) {
      let inS = false, inM = false; for (let q = RS[d.r0]; q < RS[d.r1 + 1]; q++) { const c = W.landIdx[q]; if (d.dens[c] > 2) { if (SAHUL[c]) inS = true; if (MADA[c]) inM = true; } }
      if ((sg & 1) && SAHUL[target] && !inS) { res.reason = T('An out-of-sight crossing: Sahul can only be reached by planned voyages in sea-going boats'); return res; }
      if ((sg & 2) && MADA[target] && !inM) { res.reason = T('Madagascar waits for ocean sailors on the Indian Ocean trade routes'); return res; }
    }
    res.ok = true;
    return res;
  }
  // open-water cells crossed (gap) and overland distance from the group's range to every cell
  function expeditionField(d) {
    const INF = 1e9, dist = new Float64Array(N).fill(INF), heap = [];
    const push = (c, v) => { heap.push([v, c]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
    for (let q = RS[d.r0]; q < RS[d.r1 + 1]; q++) { const c = W.landIdx[q]; if (d.dens[c] > 2) { dist[c] = 0; push(c, 0); } }
    const cap = effCap(d), maxGap = cap + 6, needsKit = beringRouteMask(d);
    while (heap.length) {
      const [v, c] = pop(); if (v > dist[c]) continue;
      const cy = (c / GW) | 0, cx = c - cy * GW;
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
        if (!ox && !oy) continue;
        const yy = cy + oy; if (yy < 1 || yy >= GH - 1) continue;
        const j = yy * GW + (cx + ox + GW) % GW;
        const sea = !W.land[j] || W.biome[j] === B.ICE;
        const nv = v + (sea ? 1000 : Math.hypot(ox * W.cosLat[c], oy));
        if (nv < dist[j] && nv < maxGap * 1000 + 400) {
          if (needsKit) needsKit[j] = needsKit[c] || (beringSide[c] === 1 && beringSide[j] === 2);
          dist[j] = nv; push(j, nv);
        }
      }
    }
    const chance = new Float32Array(N).fill(-1), gapA = new Int16Array(N).fill(-1);
    for (let c = 0; c < N; c++) {
      if (dist[c] >= INF) continue;
      const gap = Math.floor(dist[c] / 1000), over = dist[c] % 1000;
      gapA[c] = gap;
      if (W.land[c] && W.biome[c] !== B.ICE && !(needsKit && needsKit[c])) chance[c] = clamp(0.85 * Math.exp(-Math.max(0, gap - cap) / 1.3) * Math.exp(-over / 70) * (1 + 0.4 * d.traits.diving) * (d.m ? d.m.sea : 1), 0.01, 0.95);
    }
    return { chance, gap: gapA, cap };
  }
  function launchExpedition(d, target, plan, free, destinations) {
    plan = plan || planExpedition(d, target);
    if (!plan.ok && !free) return plan;
    d.expT = S.t;
    // founders leave from the most crowded cells
    let need = plan.founders;
    const cells = [];
    for (let q = RS[d.r0]; q < RS[d.r1 + 1]; q++) { const c = W.landIdx[q]; if (d.dens[c] > 2) cells.push(c); }
    cells.sort((a2, b2) => d.dens[b2] - d.dens[a2]);
    for (const c of cells) { if (need <= 0) break; const t = Math.min(need, d.dens[c] * 0.4); d.dens[c] -= t; need -= t; }
    const ll = [W.lat[target], W.lon[target]];
    const where = W.REGIONS[W.region[target]];
    if (rnd() > plan.chance) {
      log('migration', T('Lost at sea: {n} people from {name} set out for {where} and were never seen again.', { n: plan.founders, name: d.name, where }), ll[0], ll[1], d.id === S.trackedId, '🌊');
      return Object.assign(plan, { success: false });
    }
    // plant a founder colony around the landing cell
    const col = [target];
    const westernLanding = beringSide[target] === 1 && !beringOpen(d);
    for (let m = 0; m < 8; m++) {
      const j = NB[target * 8 + m]; if (j < 0) break;
      if (!W.ice[j] && !(westernLanding && beringSide[j] === 2) && (!destinations || settlementPreference(destinations, j))) col.push(j);
    }
    if (!(alive().length < demeCap(d))) { for (const c of col) d.dens[c] += plan.founders / col.length; d.r0 = Math.min(d.r0, (target / GW | 0) - 1); d.r1 = Math.max(d.r1, (target / GW | 0) + 1); }
    else {
      const L = lin(d.lineage);
      const ch = makeDeme(L, W.region[target], d.traits, [], d);
      ch.techs = new Culture(d.techs); ch.runup = d.runup || 0; ch.alleles = Object.assign({}, d.alleles); ch.alleleSrc = Object.assign({}, d.alleleSrc);
      ch.anc = Object.assign({}, d.anc); ch.load = d.load + 0.02; introCopy(ch, d); ch.social = d.social; ch.seen = Object.assign({}, d.seen);
      founderUni(ch, d, plan.founders); ch.splitFrom = d.id; ch.kinT = S.t; inheritPl(ch, d);
      ch.dom = new Set(d.dom); ch.domLv = Object.assign({}, d.domLv); ch.policy = { disperse: 1, openness: 1 }; ch.splitT = S.t; ch.techT = Object.assign({}, d.techT); ch.know = d.know || 0; ch.lost = lostCopy(d);
      if (typeof Disease !== 'undefined') ch.dis = Disease.inherit(d, null, true); /*disease:colony*/ // settlers carry their diseases; ships from home keep bringing more
      if (TB()) Taboos.inherit(ch, d); /*taboos:inherit*/ // colonists carry their customs, but no know-how of the new land
      for (const c of col) { ch.dens[c] = plan.founders / col.length; ch.res[c] = 0.3; }
      const row = (target / GW) | 0; ch.r0 = Math.max(0, row - 3); ch.r1 = Math.min(GH - 1, row + 3);
      ch.total = plan.founders;
      if (d.mhcFnd) ch.mhcFnd = Object.assign({}, d.mhcFnd);
      mhcFounder(ch, plan.founders); /* a boat crew carries only a sample of the home HLA alleles (Polynesia, Black 1992) */
      copyRow(ch, d, 0, clamp(2 / Math.max(1, plan.founders), 0.01, 0.15)); /* a boat crew is a bottleneck: founder drift, no incompatibility */
      updateArche(ch); computeK(ch);
      plan.colony = ch.id;
    }
    const firstHere = !S.demes.some(x => x.alive && x.id !== plan.colony && x.total > 50 && x.region === W.region[target]);
    if (d.id === S.trackedId) S.colonised = true;
    const cross = plan.gap ? (plan.gap > 1 ? T(' after crossing {n} cells of open sea', { n: plan.gap }) : T(' after crossing {n} cell of open sea', { n: plan.gap })) : '';
    log('migration', T('Colony founded: {n} settlers from {name} reach {where}{cross}{first}.', { n: plan.founders, name: d.name, where, cross, first: firstHere ? T(' — the first people ever to live there') : '' }), ll[0], ll[1], true, '⛵');
    return Object.assign(plan, { success: true });
  }
  /* The pause between voyages: a band on rafts musters a crossing once in many generations; peoples with sea-going boats,
     regular sea lanes, ocean navigation and the stores and organisation of states fit out the next one far sooner. */
  function voyageGap(d) {
    let y = 2500;
    if (has(d, 'boats')) y *= 0.4;        // 1,000 years
    if (has(d, 'seatrade')) y *= 0.3;     // 300
    if (has(d, 'navigation')) y *= 0.5;   // 150
    if (has(d, 'states')) y *= 0.5;       // 75
    if (has(d, 'industry')) y *= 0.3;     // ~25
    return Math.max(20, Math.round(y));
  }
  /* A sponsored expedition (the player's own people): tradition points outfit and provision a party well enough that it arrives.
     The price rises with the open sea to cross, steeply with every cell beyond the craft's range, with distance overland, with
     poor odds for an unaided voyage and with the size of the people. The reach rules of any voyage still apply (planExpedition),
     as does the pause between voyages. Like guaranteed domestication, it buys an outcome the conditions already allow. */
  function sponsorPlan(d, target) {
    const plan = planExpedition(d, target), out = { plan, cost: 0, reason: null };
    if (!plan.ok) { out.reason = plan.reason || T('Too far — no route found'); return out; }
    if (d.dens[target] > 2) { out.reason = T('Your people already live there'); return out; }
    const gapY = voyageGap(d);
    if (d.expT !== undefined && d.expT - S.t < gapY) out.reason = T('the last voyage left {n} years ago; the next can leave in {m}', { n: Math.round(d.expT - S.t), m: Math.ceil(gapY - (d.expT - S.t)) });
    const cap = effCap(d), beyond = Math.max(0, plan.gap - cap);
    let cost = 6 + 4 * plan.gap + 0.12 * plan.over;
    cost *= Math.pow(1 + 0.8 * beyond, 1.5);              // past what the craft can do
    if (plan.gap > 0 && cap < 2) cost *= 2;               // no craft at all: logs and luck
    cost *= 1.6 - plan.chance;                            // an unaided party would rarely arrive
    cost *= 1 + 0.25 * Math.max(0, Math.log10((d.total || 0) + 1) - 4);
    out.cost = Math.max(5, Math.round(cost));
    return out;
  }
  function sponsor(d, target) {
    const sp = sponsorPlan(d, target);
    if (sp.reason || d.CP < sp.cost) return false;
    d.CP -= sp.cost; if (d.id === S.trackedId) S.CP = d.CP;
    sp.plan.chance = 1; sp.plan.founders = Math.round(clamp(d.total * 0.04, 30, 300));
    delete d.expGoal;
    launchExpedition(d, target, sp.plan, true);
    return true;
  }
  // voyages: every people with craft may send settlers to empty coasts. Better craft, crowding, a restless temperament,
  // diving & swimming, sea-going beliefs and wayfinders make them more frequent
  function voyagePressure(d) {
    const base = seaCap(d), cap = effCap(d);
    const crowd = clamp(d.total / Math.max(1, d.Ksum || d.total) - 0.6, 0, 0.6);
    const coast = d.techs.level('fishing') + d.techs.level('kayaks');
    const parts = {
      craft: base >= 9 ? 0.35 : base >= 3 ? 0.14 : base >= 2 ? 0.05 : 0,
      crowding: crowd * 0.25,
      dispersal: 0.05 * (d.policy.disperse - 1),
      sealife: 0.03 * coast + 0.06 * d.traits.diving,
      calling: 0.05 * ((d.m ? d.m.sea : 1) - 1),
    };
    let p = 0; for (const k in parts) p += parts[k];
    const gapY = voyageGap(d), cool = d.expT !== undefined && d.expT - S.t < gapY ? Math.ceil(gapY - (d.expT - S.t)) : 0;
    const reason = cap < 2 ? T('no craft able to cross open water (needs Rafts)') : cool ? T('the last voyage left {n} years ago; the next can leave in {m}', { n: Math.round(d.expT - S.t), m: cool }) : null;
    return { p: reason ? 0 : clamp(p, 0, 0.9), parts, reason, cap };
  }
  function voyage(d) {
    const vp = voyagePressure(d);
    if (!vp.p || rnd() > 1 - Math.exp(-vp.p * (S.lastAIgap || 1000) / 1000)) return;
    const cap = vp.cap;
    const cs = [];
    for (let q = RS[d.r0]; q < RS[d.r1 + 1]; q++) { const c = W.landIdx[q]; if (d.dens[c] > 5 && COAST[c]) cs.push(c); }
    if (!cs.length) return;
    // scout several empty coasts within a ring beyond your own and head for the richest
    let best = -1, bv = 0;
    const R = Math.min(14, cap + 3), destinations = destinationPolicy(d);
    for (let tries = 0; tries < 40; tries++) {
      const from = cs[Math.floor(rnd() * cs.length)], fy = (from / GW) | 0, fx = from % GW;
      const yy = fy + Math.round((rnd() * 2 - 1) * R), xx = (fx + Math.round((rnd() * 2 - 1) * R / Math.max(0.3, W.cosLat[from])) + GW) % GW;
      if (yy < 1 || yy >= GH - 1) continue;
      const t = yy * GW + xx;
      if (!W.land[t] || !COAST[t] || W.prod[t] <= 0 || W.biome[t] === B.ICE) continue;
      if (beringSide[from] === 1 && beringSide[t] === 2 && !beringOpen(d)) continue;
      if (S.demes.some(x => x.alive && x.dens[t] > 2)) continue;
      const v = W.prod[t] * (0.5 + rnd()) * (destinations ? settlementPreference(destinations, t) : 1);
      if (v > bv) { bv = v; best = t; }
    }
    if (best < 0) return;
    const plan = planExpedition(d, best);
    if (plan.reason) return;
    if (plan.chance < 0.35 || plan.gap > cap) return; // nobody sails knowingly beyond their craft
    // Remote-Oceania-scale crossings (beyond paddled boats, ≥ 4 cells) need outriggers and sail plus regular sea lanes;
    // AI peoples are also held to the Lapita era (~3,200 BP on: Vanuatu ~3,000, Tonga ~2,840). Players can break both.
    if (d.id !== S.trackedId && plan.gap >= 4 && (!has(d, 'navigation') || !has(d, 'seatrade') || S.t > OCEAN_T) && rnd() > 0.003) return;
    plan.founders = Math.round(clamp(d.total * 0.04, 30, 300));
    launchExpedition(d, best, plan, true, destinations);
  }
  // spend evolution points where selection pulls hardest (unguided peoples, and yours under "Let selection guide"); budget
  // limits what may be spent (Infinity: all the bank). Returns EP spent.
  function selectionSpend(d, budget) {
    const o = optima(d); let spent = 0;
    for (let guard = 0; guard < 6 && d.EP > 1; guard++) {
      let best = null, bs = 0.15;
      for (const k of TRAIT_KEYS) {
        const def = TRAITS[k];
        if (!Bio.rel(d, k)) continue;
        let gap = (o[k] - d.traits[k]) / def.step;
        if (k === 'brain') gap = Math.max(gap, 0.15);
        const dir = gap > 0 ? 1 : -1;
        if (!def.both && dir < 0) continue;
        const sc = Math.abs(gap) * (d.ai ? d.ai[k] : 1) / def.cost;
        if (sc > bs && !traitReq(d, k, dir) && d.EP >= def.cost && budget - spent >= def.cost) { bs = sc; best = [k, dir]; }
      }
      if (!best) break;
      const e0 = d.EP;
      buyTrait(d, best[0], best[1]);
      spent += e0 - d.EP;
    }
    return spent;
  }
  // "Let selection guide" (policy, opt-in): your people drift with selection the way unguided peoples do, spending the share
  // of evolution points an unguided people would earn; the rest stays yours for deliberate bets
  function guideSpend(d) {
    if (!d.policy.auto || !(d.autoEP >= 1)) return;
    const sp = selectionSpend(d, d.autoEP);
    d.autoEP = Math.max(0, d.autoEP - sp);
    if (sp > 0) { d.autoLog = (d.autoLog || 0) + sp; d.autoLast = S.t; }
  }
  function aiSpend(d) {
    let saveEP = false;
    // social system: drift towards what suits the group (decided before spending on traits)
    if (!d.wantSocial || rnd() < 0.1) {
      let best = d.social, bf = -9;
      for (const k in SOCIAL) {
        if (k !== d.social && SOCIAL[k].req?.(d)) continue;
        const f = Bio.socialFit(d, k).fit + (rnd() - 0.5) * 0.2;
        if (f > bf) { bf = f; best = k; }
      }
      d.wantSocial = best;
    }
    // customs are sticky: a people leaves its mating system only when another clearly fits better, and slowly
    if (d.wantSocial !== d.social && !socialReq(d, d.wantSocial) && Bio.socialFit(d, d.wantSocial).fit - Bio.socialFit(d, d.social).fit > 0.35 && rnd() < 0.04) buySocial(d, d.wantSocial, true);
    // traits: adapt towards optimum, weighted by personality
    if (!saveEP) selectionSpend(d, Infinity);
    // techs: cheapest available with bias
    const skipped = new Set();
    for (let guard = 0; guard < 3; guard++) {
      const av = TECHS.filter(T => !skipped.has(T.id) && !has(d, T.id) && !T.req(d) && techCost(d, T.id) <= d.CP && useOf(d, T.id) > 0.4);
      if (!av.length) break;
      av.sort((a, b) => techCost(d, a.id) - techCost(d, b.id));
      const pick = av[Math.min(av.length - 1, Math.floor(d.techBias * 1.5 * rnd() * av.length))];
      const rate = condRate(d, pick.id); // conditions, not dates, set when unguided peoples take these up (condRate)
      if (rate !== null && rnd() > 1 - Math.exp(-rate * (S.lastAIgap || 200) / 1000)) { skipped.add(pick.id); continue; }
      /* no calendar gates for settling, farming, monuments or towns: the climate (climSettle, stableClimate), storable larders,
         numbers and prerequisites decide, for unguided peoples as for yours */
      if ((pick.id === 'mammoths' || pick.id === 'caves') && rnd() > 0.03) break; // fantasy paths are for players (and rare AI quirks)
      if (LOWER_P.has(pick.id) && rnd() > 0.01) break; // Lower Palaeolithic choices: unguided peoples take them up slowly, so the world's calibration barely moves
      // archaic groups only slowly "invent" — innovation scales with population size
      if (rnd() > clamp(Math.log10(d.total + 1) / 7 - 0.2, 0.1, 1)) break;
      buyTech(d, pick.id);
    }
    // beliefs: the mix drifts with conditions every AI step (Taboos.tick); AI peoples sometimes also fund a faith there
  }

  // ---------------- per-tick dynamics ----------------
  /* per year: how much crowding at capacity raises deaths at least. Tiny for foragers and farmers, whose numbers rise to what the land
     feeds however slowly they grow; a little larger once families choose their size (fe, the demographic transition below), which mostly
     settles numbers through births: see demoTick */
  const DD_MIN = 0.0005, DD_IND = 0.002;
  /* ---------------- the demographic transition ----------------
     Two lagged quantities per people (d.demo), moved by conditions in demoTick:
       h  modern health (0–1): sanitation and food security with industry, then public health and vaccines where a state runs
          them; it cuts child, maternal, infectious and old-age deaths (mortality, lifeTable). Follows its target over ~12 years.
       f  the fertility transition (0–1): families choose fewer children once children survive (child mortality to 15 below
          ~22%), and more so with schooling and towns and factories. Follows its target over ~50 years (norms about family
          size change over two or three generations), so deaths fall a generation or more before births: numbers boom, then level off.
     fe = f × how crowded the people is (fewer children where housing and land are dear, more where they are cheap). It
     lengthens the birth interval by up to TRANS_IBI years, which here stands for the family size couples choose: for modern
     humans ~2.3 births per woman at fe 0.75, ~1.8 at 1, ~1.5 at 1.25 (crowded). So births fall below replacement where a people
     is crowded and rise above it where it is not, and an industrial people settles at about 60–65% of what its land could
     feed instead of pressing on it (no famines of plenty). hl, h lagged ~20 years, marks the children who survived in the
     boom and are now young adults: hl − f is the youth bulge. Without the states module schooling and towns follow the
     industry skill. Old saves start at their targets. */
  const TRANS_IBI = 10.5, TRANS_CROWD0 = 0.05, TRANS_CROWD1 = 0.6, BULGE_YOUTH = 0.3;
  const FAM_FARM = 2.3, FAM_MODERN = 1.5; // children families want to see grow up (to 15): on a farm, and in towns and wealth (see demoTick)
  /* the rebound: a people whose own births have long been below replacement (D.sh, the log-decline they would have caused,
     fading over ~REBOUND_TAU years; migration, splits and conquest do not count) finds land, housing and work cheap for the
     young (Easterlin), and over generations the families who want more children leave more descendants (family size is partly
     inherited: Kolk et al. 2014; Collins & Page 2019). The small family of towns and wealth eases back towards the farm family,
     but only over generations: from when births alone would have cut the people to 40% (REBOUND_FROM; Japan, below replacement
     since ~1975, gets there ~2040) to fully at 20% (REBOUND_TO), so a shrinking modern people levels off instead of dwindling
     for ever. Without it a Holocene that industrialised by 200 CE fell from 1.1 billion to 15 million by 1100 at ~1.8
     births (seed 2, 27 Nov 2026). */
  const REBOUND_FROM = Math.log(2.5), REBOUND_TO = Math.log(5), REBOUND_TAU = 400, REPLACE = 2.05;
  const TRANS_WEALTH = 0.25, WEALTH_HALF = 4; // wealth per head in the fertility transition (richer families have fewer children): weight, and the wealth at which it counts half (a modern industrial realm ~8–12, a pre-industrial one ~1–2)
  const healthLv = d => d.demo && d.demo.h != null ? d.demo.h : d.techs.level('industry');
  const fertTrans = d => d.demo ? d.demo.fe || 0 : d.techs.level('industry');
  function demoTick(d, dt) {
    const D = d.demo || (d.demo = { h: null, f: null, fe: 0, acc: 0 });
    D.acc = (D.acc || 0) + dt; if (D.h != null && D.acc < 10) return;
    const span = D.acc; D.acc = 0;
    const SM = typeof States !== 'undefined' && States.kschool ? States : null, li = W.landIdx, n = d.dens, K = d.K;
    let tot = 0, kk = 0, med = 0, sch = 0, urb = 0, pub = 0, wea = 0, lon = 0, gen = 0, gov = 0;
    const own = SM && SM.fields ? SM.fields.own : null;
    for (let q = RS[d.r0]; q < RS[d.r1 + 1]; q++) {
      const c = li[q], v = n[c]; if (v <= 0) continue;
      tot += v; if (K) kk += K[c]; if (own && own[c]) gov += v;
      if (SM) { med += v * SM.kmed[c]; sch += v * SM.kschool[c]; urb += v * SM.kurb[c]; pub += v * SM.kpub[c]; if (SM.kwealth) wea += v * SM.kwealth[c]; if (SM.klong) { lon += v * SM.klong[c]; gen += v * SM.kgen[c]; } }
    }
    const ind = d.techs.level('industry'), w = tot > 0 ? 1 / tot : 0;
    const medS = SM ? med * w : 0, pubS = SM ? pub * w : 0.6 * ind;
    // an industrial people has some schooling and towns of its own; states that run schools and factories add the rest (and the
    // institutions that do are date-bound, so an early, Eemian industry still gets a transition through its own skill)
    // (only for those who live outside any state: under a state its schools and factories decide, or every 1950 people, all of whom
    // know industry, would count as 55% urban, India too, where 17% lived in towns)
    const free = tot > 0 ? 1 - gov * w : 1;
    const schS = Math.max(SM ? sch * w : 0, 0.5 * ind * free), urbS = Math.max(SM ? urb * w : 0, 0.55 * ind * free);
    // sanitation and food security come with the industry a people's state has actually built (its factories, kurb), not with the
    // skill alone, which every people of the 1950 start knows; peoples outside any state keep the skill's share
    const indS = Math.max(SM ? urb * w : 0, ind * free);
    // each way of health works on its own and they compound (a vaccinated, sanitised people without factories still gains most of
    // the years: India 36 → 58, Indonesia 40 → 62 by 1990 with little industry), saturating towards 1
    const hT = clamp(1 - (1 - 0.5 * indS) * (1 - 0.55 * pubS) * (1 - 0.7 * medS), 0, 1);
    D.h = D.h == null ? hT : D.h + (hT - D.h) * (1 - Math.exp(-span / 12));
    D.hl = D.hl == null ? D.h : D.hl + (D.h - D.hl) * (1 - Math.exp(-span / 20));
    // the realised growth rate (smoothed over ~30 years): it, not the growth with room to spare, shapes the age pyramid
    if (D.n0 > 0 && d.total > 0) { const g = clamp(Math.log(d.total / D.n0) / span, -0.03, 0.05); D.rr = D.rr == null ? g : D.rr + (g - D.rr) * (1 - Math.exp(-span / 30)); }
    D.n0 = d.total;
    const cs = clamp((0.22 - mortality(d).infant) / 0.14, 0, 1); // children who survive (deaths before 15 from ~22% down to ~8%): the first reason to have fewer
    const wealthS = SM ? wea * w : 0; // wealth per head where its people live (States.kwealth, from P.wealthPC)
    // clinics also offer contraception (the pill from the 1960s, family-planning programmes): pubS
    const fT = clamp(0.5 * cs + 0.35 * schS + 0.25 * urbS + 0.25 * pubS + TRANS_WEALTH * wealthS / (wealthS + WEALTH_HALF), 0, 1) * clamp(2 * Math.max(ind, schS, urbS), 0, 1);
    /* norms about family size change over two or three generations, but much faster where clinics and medicine reach people:
       the transitions of the late 20th century (family planning, schooling, radio) took 20–30 years, not 50 */
    const tauF = 50 - 35 * clamp(Math.max(pubS, medS), 0, 1);
    D.f = D.f == null ? fT : D.f + (fT - D.f) * (1 - Math.exp(-span / tauF));
    D.crowd = kk > 0 ? tot / kk : 0;
    // Observed family size is the baseline at census density, even in a country with abundant unoccupied land.
    const spacingCrowd = D.censusCrowd > 0 ? D.crowd * TRANS_CROWD1 / D.censusCrowd : D.crowd;
    /* town life and wealth set the family size modern couples choose on their own, however much land there is: children cost
       more in a flat in town and in a rich society (Japan, Germany and Russia went below replacement as their farmland's yield rose).
       Without this, rising capacity read as an empty land, and rich peoples kept having four children. */
    const rebound = clamp(((D.sh || 0) - REBOUND_FROM) / (REBOUND_TO - REBOUND_FROM), 0, 1), modernW = clamp(urbS + 0.8 * wealthS / (wealthS + WEALTH_HALF), 0, 1) * (1 - rebound);
    const modernSpacing = 0.75 + 0.5 * modernW; // 0.75 (a farming people) … 1.25 (towns and wealth: ~1.5 births at f = 1)
    let spacing = D.f * Math.max(clamp((spacingCrowd - TRANS_CROWD0) / (TRANS_CROWD1 - TRANS_CROWD0), 0, 1.25), modernSpacing);
    /* couples choose how many children grow up, not how many are born: where children still die, they have more (the
       replacement and insurance effects), so the spacing stops where the children who live to their mothers' age at birth (the
       generation, L.gen) fall to what families want: ~2.3 on a farm, ~1.5 in towns and wealth, but towns and wealth bring the
       small family only as far as children survive (cs). Births are 1/ibi times a sum the spacing does not touch (lifeTable), so
       the cap is exact for the current survival. Without it, schools, clinics and wealth in a realm without factories or vaccines
       (a 1 CE world by 1850) cut births to ~2 while a third of children died: literate peoples shrank, a world from ~530M to
       ~300M by 2026 (seed 4). Where survival is modern (1950 Europe, Japan) the cap lies above the spacing chosen. */
    const L = lifeCached(d), elv = L.elven ? 2 : 1;
    if (L.births > 0 && L.surviving > 0 && L.ibi / elv > 2.001 && Number.isFinite(L.fe)) {
      const want = FAM_FARM - (FAM_FARM - FAM_MODERN) * modernW * cs;
      const A = L.ages, lx = L.lx, at = x => { for (let i = 1; i < A.length; i++) if (x <= A[i]) return lx[i - 1] + (lx[i] - lx[i - 1]) * (x - A[i - 1]) / (A[i] - A[i - 1]); return 0; };
      const grown = L.surviving * Math.min(1, at(L.gen) / Math.max(1e-6, at(15))); // children per woman who live to bear their own
      D.sh = Math.max(0, (D.sh || 0) * Math.exp(-span / REBOUND_TAU) - Math.log(Math.max(1e-6, grown) / REPLACE) / Math.max(15, L.gen) * span);
      const base = L.ibi / elv - TRANS_IBI * L.fe; // the interval without the transition's spacing
      spacing = Math.min(spacing, Math.max(0, (grown * L.ibi / want / elv - base) / TRANS_IBI));
    }
    D.fe = D.censusCrowd == null ? spacing : D.fe + (spacing - D.fe) * (1 - Math.exp(-span / 50));
    D.hT = hT; D.fT = fT; D.school = schS; D.urban = urbS; D.wealth = wealthS; D.rebound = rebound;
    // biomedicine and life extension (States.klong) slow ageing over a generation; genetic engineering of crops (States.kgen)
    const lonT = SM ? clamp(lon * w, 0, 1) : 0, genT = SM ? clamp(gen * w, 0, 1) : 0;
    D.lon = D.lon == null ? lonT : D.lon + (lonT - D.lon) * (1 - Math.exp(-span / 25));
    D.gen = D.gen == null ? genT : D.gen + (genT - D.gen) * (1 - Math.exp(-span / 15));
  }
  // a people's demography for display and for states: stage, births per woman, and the shares of young adults (15–29, with the
  // bulge) and old (65+)
  // shares of children (<15), young adults (15–29) and old (65+) in a population growing at r with survival L.lx at L.ages
  function ageShares(L, r) {
    const A = L.ages, lx = L.lx, at = x => { for (let i = 1; i < A.length; i++) if (x <= A[i]) return lx[i - 1] + (lx[i] - lx[i - 1]) * (x - A[i - 1]) / (A[i] - A[i - 1]); return 0; };
    let c = 0, y = 0, o = 0, t = 0;
    for (let x = 0.5; x < A[A.length - 1]; x += 1) { const w = Math.exp(-r * x) * at(x); t += w; if (x < 15) c += w; else if (x < 30) y += w; else if (x >= 65) o += w; }
    return t > 0 ? { child: c / t, youth: y / t, old: o / t } : { child: 0, youth: 0, old: 0 };
  }
  function demography(d) {
    const L = lifeCached(d), D = d.demo || {};
    const bulge = Math.max(0, (D.hl != null ? D.hl : healthLv(d)) - (D.f || 0));
    const a = ageShares(L, D.rr != null ? D.rr : 0);
    return { stage: demoStage(d), tfr: L.births, e0: L.e0, child: a.child, youth: Math.min(0.45, a.youth + BULGE_YOUTH * bulge), old: a.old, bulge, growth: D.rr || 0,
      h: healthLv(d), f: D.f || 0, fe: fertTrans(d), crowd: D.crowd || 0, school: D.school || 0, urban: D.urban || 0 };
  }
  // where a people stands in the transition (for display): 1 traditional, 2 deaths falling, 3 births falling, 4 low and level
  const DEMO_STAGES = [null,
    { n: 'Traditional', d: 'Many births and many deaths: numbers rise to what the land feeds.' },
    { n: 'Deaths falling', d: 'Medicine, sanitation and steady food cut deaths, above all of children, while families stay large: numbers boom and the young multiply.' },
    { n: 'Births falling', d: 'Children survive, go to school and cost more; couples choose fewer of them, a generation or two after deaths fell.' },
    { n: 'Low and level', d: 'Few births and few deaths: numbers level off well below what the land could feed, or slowly shrink, and the people ages.' }];
  function demoStage(d) {
    const D = d.demo; if (!D || D.h == null) return 1;
    if (D.h < 0.15 && D.f < 0.1) return 1;
    if (D.f < 0.35 * D.h || D.f < 0.15) return 2;
    if (D.f < 0.8) return 3;
    return 4;
  }
  const ALLEE_NET = 15; // people in a whole people at which births are halved (too few partners, bands that fail to meet); births × N²/(N² + 15²)
  const NOISE_BAND = 25; // people per band: small peoples rise and fall by chance as whole bands thrive or fail together
  const HOME_NEW = 0.85, HOME_TAU = 3000; // newcomers get 85% of what long residents get from the land, learned over ~3,000 years
  function dtFor(t) {
    return t > 200000 ? 250 : t > 60000 ? 100 : t > 12000 ? 50 : t > 6000 ? 20 : t > 2500 ? 10 : t > 600 ? 5 : t > 250 ? 2 : 1;
  }
  /* The clock follows the world, not the calendar: farmers, towns and states need finer steps whenever they exist (the state
     layer's crises, wars and successions are tuned to steps of ~10 years). In the Holocene this changes nothing (dtFor is already
     as fine); in an earlier interglacial where someone farmed, time slows down with them and speeds up again if the ice returns. */
  function farmAge() { for (const d of S.demes) if (d.alive && d.techs.level('agriculture') >= 0.5) return true; return false; }
  function monthlyClock() {
    if (S.monthlySince == null && typeof States !== 'undefined' && States.alive().some(p => p.mInd >= 0.25)) S.monthlySince = S.t;
    return S.monthlySince != null;
  }
  function calendarMonth(y) {
    const index = Math.floor(y * 12 + 1e-8), year = Math.floor(index / 12);
    return { year, month: index - year * 12 + 1 };
  }
  function monthDate(y, clock = false) {
    const { year, month } = calendarMonth(y);
    const date = year > 0 ? year : T('{n} BCE', { n: 1 - year });
    return clock ? `${date}-${String(month).padStart(2, '0')}`
      : T('Month {m} of {y}', { m: month, y: date });
  }
  function clockFor(t) {
    let dt = dtFor(t);
    if (dt <= 10) return dt;
    if (typeof States !== 'undefined' && States.alive().length) return 10;
    if (dt <= 20) return dt;
    for (const d of S.demes) if (d.alive && d.techs.level('protocities') >= 0.5 && d.techs.level('agriculture') >= 0.5) return 20;
    return farmAge() ? Math.min(dt, 50) : dt;
  }
  const STABLE_G = 0.15;
  /* ---------------- human-made climate ----------------
     S.carbon: the carbon industry has put into the air (GtC), in a fast pool (oceans and forests take it back over centuries) and a
     slow one (a quarter that stays for tens of thousands of years until rock weathering removes it). Emissions come from the climate
     pillar (js/states-climate.js: industrial provinces, less where clean-industry institutions run), through addCarbon. Half of what
     is burnt stays airborne. Warming follows the carbon with a lag (sensitivity SENS °C per doubling over C0, plus any climate
     engineering, geo), sea level follows the warming far more slowly, and Climate.force lays both on the scripted record: a long
     carbon tail holds back the next glacial onset. Fossil fuel runs out: emissions per unit of industry fall as RESERVE is burnt.
     Calibration: ~700 GtC burnt by 2026 → ~1.3 °C; 1,000 GtC delays a glacial onset by tens of thousands of years (test-climate-forcing).
     RESERVE: the fossil carbon there is to burn, coal included (~10,000–20,000 GtC of resources; Winkelmann et al. 2015 burnt 10,000;
     Hansen et al. 2013: burning all of it could make most of the land too hot for people).

     Tipping points (C.tip; thresholds and timescales from Armstrong McKay et al. 2022, Science 377), each announced by the climate pillar:
       permafrost: thaw releases carbon, ~25 GtC per °C above 1 °C, and an abrupt boreal thaw of ~200 GtC more once warming passes 4 °C;
         carbon released never refreezes (it joins the air like burnt fuel).
       ice sheets: once warming crosses their threshold the loss is committed and runs on even if warming falls: West Antarctica
         (1.5 °C, 3.3 m, ~2,000 yr), Greenland (1.5 °C, 7 m, ~10,000 yr), the East Antarctic subglacial basins (3 °C, 2 m, ~2,000 yr)
         and the East Antarctic ice sheet itself (7.5 °C, 50 m, ~10,000 yr): C.slrTip.
       AMOC: the Atlantic overturning collapses within decades past 4 °C (recovering only below 1.5 °C): a colder, drier North Atlantic
         rim, and the tropical rain belt shifts south (the monsoons weaken).
       monsoons: fail under strong aerosol cooling (climate engineering, C.geo < 0) or a collapsed AMOC: much less rain in South and
         East Asia and the Sahel.
     Deliberate cooling (C.warm < 0: engineering beyond the carbon's warming) raises the glacial index at once, and ice sheets grow behind
     it over millennia (C.iceG), lowering the sea: an ice age made on purpose. Climate.force lays all of it on the record. */
  const CARB = { AIRBORNE: 0.5, FAST: 0.75, TAU_FAST: 300, TAU_SLOW: 25000, C0: 600, SENS: 3, LAG: 40, SLR_PER_C: 2.3, SLR_TAU: 1500, SLR_FALL: 4000, RESERVE: 15000 };
  const TIP = { PERMA_GRAD: 25, PERMA_ABRUPT: 200, PERMA_TRIG: 4, PERMA_TAU: 150, AMOC_TRIG: 4, AMOC_BACK: 1.5, AMOC_DOWN: 50, AMOC_UP: 300,
    MON_TAU: 15, ICE_GROW: 4000, ICE_MELT: 1500,
    SHEETS: [{ id: 'wais', trig: 1.5, m: 3.3, tau: 2000 }, { id: 'gis', trig: 1.5, m: 7, tau: 10000 }, { id: 'easb', trig: 3, m: 2, tau: 2000 }, { id: 'eais', trig: 7.5, m: 50, tau: 10000 }] };
  const tipFresh = () => ({ perma: { on: false, r: 0, t: null }, amoc: { on: false, a: 0, t: null }, mon: 0, sheets: Object.fromEntries(TIP.SHEETS.map(h => [h.id, { on: false, x: 0, t: null }])) });
  const carbonFresh = () => ({ c1: 0, c2: 0, warm: 0, slr: 0, geo: 0, emis: 0, burnt: 0, applied: 0, slrTip: 0, iceG: 0, tip: tipFresh() });
  const carbonOf = () => S.carbon || (S.carbon = carbonFresh());
  function addCarbon(gtc) { // GtC burnt (already times the years); half stays in the air
    if (!(gtc > 0)) return; const C = carbonOf(), air = gtc * CARB.AIRBORNE;
    C.burnt += gtc; C.c1 += air * CARB.FAST; C.c2 += air * (1 - CARB.FAST);
  }
  const fossilLeft = () => Math.max(0.05, 1 - carbonOf().burnt / CARB.RESERVE); // the cheap coal, oil and gas go first
  const carbonAir = () => { const C = carbonOf(); return C.c1 + C.c2; };
  function carbonStep(dt) {
    const C = carbonOf();
    if (!C.c1 && !C.c2 && !C.warm && !C.slr && !C.geo && !C.slrTip && !C.iceG) return;
    C.c1 *= Math.exp(-dt / CARB.TAU_FAST); C.c2 *= Math.exp(-dt / CARB.TAU_SLOW);
    const eq = CARB.SENS * Math.log2(1 + (C.c1 + C.c2) / CARB.C0) + (C.geo || 0);
    C.warm += (eq - C.warm) * (1 - Math.exp(-dt / CARB.LAG));
    const tgt = CARB.SLR_PER_C * Math.max(0, C.warm);
    C.slr += (tgt - C.slr) * (1 - Math.exp(-dt / (tgt > C.slr ? CARB.SLR_TAU : CARB.SLR_FALL)));
    tipStep(C, dt);
    if (C.c1 + C.c2 < 1e-3 && Math.abs(C.warm) < 1e-3 && C.slr < 1e-3 && !C.geo && !C.slrTip && !C.iceG) Object.assign(C, { c1: 0, c2: 0, warm: 0, slr: 0 });
  }
  function tipStep(C, dt) {
    const P = C.tip || (C.tip = tipFresh()), w = C.warm, k = h => 1 - Math.exp(-dt / h);
    if (!P.sheets) P.sheets = tipFresh().sheets;
    // permafrost: gradual thaw above 1 °C, abrupt thaw past 4 °C; what is released stays released
    if (!P.perma.on && w >= TIP.PERMA_TRIG) { P.perma.on = true; P.perma.t = S.t; }
    const pT = TIP.PERMA_GRAD * Math.max(0, w - 1) + (P.perma.on ? TIP.PERMA_ABRUPT : 0);
    if (pT > P.perma.r) { const dR = (pT - P.perma.r) * k(TIP.PERMA_TAU); P.perma.r += dR; const air = dR * CARB.AIRBORNE; C.c1 += air * CARB.FAST; C.c2 += air * (1 - CARB.FAST); }
    // ice sheets: committed once crossed
    let slrTip = 0;
    for (const h of TIP.SHEETS) {
      const X = P.sheets[h.id] || (P.sheets[h.id] = { on: false, x: 0, t: null });
      if (!X.on && w >= h.trig) { X.on = true; X.t = S.t; }
      if (X.on) X.x += (1 - X.x) * k(h.tau);
      slrTip += h.m * X.x;
    }
    C.slrTip = slrTip;
    // the Atlantic overturning: collapses past 4 °C, recovers only well below
    if (!P.amoc.on && w >= TIP.AMOC_TRIG) { P.amoc.on = true; P.amoc.t = S.t; } else if (P.amoc.on && w < TIP.AMOC_BACK) P.amoc.on = false;
    P.amoc.a += ((P.amoc.on ? 1 : 0) - P.amoc.a) * k(P.amoc.on ? TIP.AMOC_DOWN : TIP.AMOC_UP);
    // the monsoons: aerosol cooling (engineering) or a collapsed AMOC
    const monT = Math.max(0.4 * P.amoc.a, clamp((-(C.geo || 0) - 0.5) / 3, 0, 1));
    P.mon += (monT - P.mon) * k(TIP.MON_TAU);
    // deliberate cooling grows ice behind it, slowly; it melts back faster
    const iT = Math.max(0, -Climate.GT_PER_C * w), ig = C.iceG || 0;
    C.iceG = ig + (iT - ig) * k(iT > ig ? TIP.ICE_GROW : TIP.ICE_MELT);
  }
  /* What the changed climate does to each province: S.climFarm multiplies the farm gain (a collapsed AMOC: a colder, drier North
     Atlantic rim; failed monsoons: South and East Asia and the Sahel), S.climLive all capacity: past ~+6 °C the humid tropical lowlands
     reach wet-bulb temperatures no one can live through outdoors (~35 °C; Sherwood & Huber 2010: regionally from ~+7 °C, widely by
     +11–12 °C), first where it is already hottest and most humid. Recomputed when warming, the AMOC or the monsoons move. */
  const climFarm = new Float32Array(N).fill(1), climLive = new Float32Array(N).fill(1); let climKey = '';
  const HUMID = new Float32Array(16);
  Object.assign(HUMID, { [B.RAIN]: 1, [B.TWOOD]: 0.85, [B.SAVANNA]: 0.6, [B.TFOREST]: 0.65, [B.MEDIT]: 0.4, [B.DESERT]: 0.35, [B.XERIC]: 0.35, [B.TGRASS]: 0.4, [B.STEPPE]: 0.3, [B.ALPINE]: 0.1 });
  function climFields(force) {
    const C = carbonOf(), P = C.tip || tipFresh(), w = Math.max(0, C.warm || 0), a = P.amoc.a || 0, mon = P.mon || 0;
    const key = (w > 5 ? w.toFixed(1) : '') + '|' + a.toFixed(2) + '|' + mon.toFixed(2);
    if (!force && key === climKey) return false;
    climKey = key; const Ts = W.Tstat;
    for (let q = 0; q < W.landIdx.length; q++) {
      const c = W.landIdx[q], lat = W.lat[c], lon = W.lon[c]; let f = 1;
      if (a > 0.005 && lat > 35 && lat < 72 && lon > -80 && lon < 45) f *= 1 - 0.35 * a * clamp((lat - 35) / 15, 0.3, 1);
      if (mon > 0.005 && ((lat > 5 && lat < 32 && lon > 65 && lon < 125) || (lat > 5 && lat < 20 && lon > -18 && lon < 40))) f *= 1 - 0.6 * mon;
      climFarm[c] = f;
      let live = 1;
      if (w > 5) {
        const hum = Math.min(1, HUMID[W.biome[c]] + (W.coast[c] ? 0.2 : 0)), tb = Ts ? Ts[c] : W.T[c];
        const onset = 6 + Math.max(0, 27 - tb) / 1.5, lf = clamp((w - onset) / 4, 0, 1) * hum;
        live = 1 - 0.95 * lf;
      }
      climLive[c] = live;
    }
    return true;
  }
  // the climate now: the record (held at today's beyond the present day), with the human forcing laid on it
  const forcedClimate = t => Climate.force(Climate.state(Math.max(0, t)), carbonOf());
  S.climFarm = climFarm; S.climLive = climLive;
  function stableClimate() {
    const h = S.gHist; if (h.length < 7) return false;
    let mn = 9, mx = -9;
    for (let i = h.length - 5; i < h.length; i++) { mn = Math.min(mn, h[i]); mx = Math.max(mx, h[i]); }
    /* a full interglacial: the Holocene from ~9.5 ka, the Eemian (~128–117 ka), MIS 9 and MIS 11. The bar was 0.25, which also
       passed the mild interstadials of MIS 5c and 5a (~105 and ~85 ka), so farming kept starting in them and failing 5 kyr later */
    return mx < STABLE_G && mx - mn < 0.2;
  }

  function step() {
    if (S.ended) return;
    const monthly = monthlyClock();
    const previous = S.t;
    if (monthly) S.t = (Math.ceil(previous * 12 - 1e-8) - 1) / 12;
    else S.t -= S.beyond && previous <= 0 ? 1 : Math.min(clockFor(previous), previous);
    const elapsed = previous - S.t;
    const scenario = typeof HistoryStarts !== 'undefined' && HistoryStarts.START[S.scenario];
    if (monthly && !Number.isInteger(S.t)) {
      States.tick(elapsed, true);
      scenario?.updateTownNames?.(S, States);
      return;
    }
    // The population and ecology models keep their annual cadence.
    const dt = monthly ? Math.min(1, S.monthlySince - S.t) : elapsed;
    prepareBering();
    S.tick++;
    if (S.t <= 400000 && !(S.frames && S.frames['400ka'])) { if (!S.frames) framesInit(); frameSnap400(); emit('lineage'); } /* the 400 ka ancestry frame: the lineages alive as the game passes that date */
    carbonStep(dt);
    if (climFields()) for (const d of S.demes) d.kDirty = true;
    const st = forcedClimate(S.t); /* beyond the present the projection holds today's climate; human forcing on top (carbonStep) */
    S.climate = st;
    let landChanged = false;
    if (W.doverRidge && S.t <= 450000) { W.doverRidge = false; W.updateLand(st.sl); landChanged = true; log('climate', T('Megaflood: a glacial lake bursts through the chalk ridge joining Britain to France (Gupta et al. 2017), carving the Strait of Dover. Britain becomes an island whenever sea level is high.'), 51, 1.5, true, { iconId: 'event-megaflood', crisis: 'Megaflood' }); }
    if (Math.abs(st.sl - W.curSL) > 4) { W.updateLand(st.sl); landChanged = true; checkBridges(); }
    const evKey = st.events.map(e => e.id).join(',');
    if (landChanged || S.lastClimT - S.t >= 1500 || evKey !== S.lastEvKey || Math.abs(carbonOf().warm - carbonOf().applied) > 0.25) {
      W.updateClimate(st); S.lastClimT = S.t; S.lastEvKey = evKey; carbonOf().applied = carbonOf().warm;
      for (const d of S.demes) d.kDirty = true;
    }
    scriptedEvents(st);
    if (typeof Impacts !== 'undefined') Impacts.step(S, W); /* impacts and solar storms of the record, at their dates (js/impacts.js) */
    if (S.lastGT - S.t >= 500) { S.gHist.push(st.Gt + (st.events.some(e => e.id === 'yd') ? 0.3 : 0)); if (S.gHist.length > 40) S.gHist.shift(); S.lastGT = S.t; }

    const living = alive(), A = S.mode.manyKinds ? living.filter(d => !marine(d)) : living;
    for (const d of living) retireFigures(d);
    if (S.mode.manyKinds) {
      ManyKinds.tickPeople(S,dt);
      const pods = living.filter(marine);
      KindOcean.step(S,W,pods,dt,landChanged);
      for (const d of pods) {
        if (d.total < 6) { killDeme(d); continue; }
        accrue(d,dt);
      }
    }
    // capacity
    for (const d of A) {
      if (landChanged) { // clear population in cells that became sea
        for (let c = 0; c < N; c++) if (d.dens[c] > 0 && !W.land[c]) d.dens[c] = 0;
      }
      if (d.kDirty || (S.tick + d.id) % 10 === 0 || d.r0 < d.kr0 + 2 || d.r1 > d.kr1 - 2) computeK(d);
      // Only elapsed simulation time counts toward a sustained habitat or diet.
      d.highlandYears = d.env.mountain >= Bio.highlandShare ? Math.min(Bio.routeYears, (d.highlandYears || 0) + dt) : 0;
      d.huntingYears = d.env.hunted >= Bio.huntShare ? Math.min(Bio.routeYears, (d.huntingYears || 0) + dt) : 0;
    }
    // co-occurrence & total food demand. Ssum counts reference-person equivalents (heads × daily need ÷ Bio.DEMAND_REF):
    // a people needing half as much food per head crowds its neighbours half as much per head
    const Ssum = S.Ssum, cnt = S.cellCnt, slot = S.cellSlot, CS = CELL_SLOTS;
    const DW = new Float64Array(A.length);
    for (let i = 0; i < A.length; i++) DW[i] = A[i].demand ? A[i].demand.total / Bio.DEMAND_REF : 1;
    const li = W.landIdx;
    let gr0 = GH, gr1 = 0;
    for (const d of A) { gr0 = Math.min(gr0, d.r0); gr1 = Math.max(gr1, d.r1); }
    gr0 = Math.max(0, gr0 - 1); gr1 = Math.min(GH - 1, gr1 + 1);
    for (let q = RS[gr0]; q < RS[gr1 + 1]; q++) { const c = li[q]; Ssum[c] = 0; cnt[c] = 0; }
    /* Many Kinds: each kind's own crowding (KS), so that another kind weighs on a people only through the niche-aware pairs
       below. With one shared sum, every other-kind group too sparse for a pair slot (density ≤ 2, most of them on a hominin's
       land) and every rival at a range's thin fringe counted as a full competitor eating the very same food: hominins at
       1 Ma fell from ~240,000 to ~6,000 in 10 kyr while the same start without other kinds held ~215,000 */
    const KS = S.mode.manyKinds ? (S._ks || (S._ks = new Map())) : null;
    if (KS) for (const ks of KS.values()) for (let q = RS[gr0]; q < RS[gr1 + 1]; q++) ks[li[q]] = 0;
    const ksOf = cl => { let a = KS.get(cl); if (!a) KS.set(cl, a = new Float32Array(N)); return a; };
    const multi = [];
    let firstAmericanSettlement = S.t > 11700 && S.bridgeLog.Beringia?.settled == null;
    for (let i = 0; i < A.length; i++) {
      const d = A[i], n = d.dens, dw = DW[i], ks = KS ? ksOf(d.clade) : null;
      for (let q = RS[d.r0]; q < RS[d.r1 + 1]; q++) {
        const c = li[q], v = n[c];
        if (v > 0) {
          // Recognise existing populations on the mainland, including loaded
          // campaigns, without treating a few migrants on the shelf as settlement.
          // Only hominins cross: the resident kinds of a Many Kinds world do not count.
          if (firstAmericanSettlement && v >= 25 && !foreign(d) && W.land0[c] && LON[c] > -168.5 && LON[c] < -52 &&
              (REG[c] === 14 || REG[c] === 15) && LAT[c] < 72 && LAT[c] > -55) {
            (S.bridgeLog.Beringia ||= {}).settled = S.t;
            firstAmericanSettlement = false;
          }
          Ssum[c] += v * dw; if (ks) ks[c] += v * dw;
          if ((v > 2 || S.mode.manyKinds && v * dw > 2) && cnt[c] < CS) { slot[c * CS + cnt[c]] = i; cnt[c]++; if (cnt[c] === 2) multi.push(c); }
        }
      }
    }
    // overlaps
    const nd = A.length, O = new Float64Array(nd * nd);
    // niche overlap (Pianka diet overlap × habitat use) and interference strength per pair, computed only for pairs
    // that actually share cells (0 = not yet computed: overlap ≥ NICHE_FLOOR > 0, alpha ≥ 0.4)
    const OV = new Float32Array(nd * nd), OVm = new Float32Array(nd * nd), AL = new Float32Array(nd * nd), EL = W.elev;
    const ovOf = (i, j) => { let v = OV[i * nd + j]; if (v === 0) { v = nicheOverlap(A[i], A[j]); OV[i * nd + j] = OV[j * nd + i] = v; } return v; }; // range-wide
    const ovAt = (i, j, c) => { // in a given cell: mountain country (> 1,500 m) or lowland
      const M = EL[c] > 1500 ? OV : OVm;
      let v = M[i * nd + j]; if (v === 0) { v = nicheOverlap(A[i], A[j], EL[c]); M[i * nd + j] = M[j * nd + i] = v; } return v; };
    const alOf = (i, j) => { let v = AL[i * nd + j]; if (v === 0) { v = alpha(A[i], A[j]); if (KS && !sameClade(A[i], A[j])) v = 1 + (v - 1) * sizeSep(A[i], A[j]); AL[i * nd + j] = v; } return v; }; // i attacks j (other kinds: bullying fades with the gap in size, as niche overlap does)
    const VIO = new Float64Array(nd * nd).fill(NaN); // violence(A[i], A[j]) for this step, worked out once per pair
    const vioOf = (i, j) => { let v = VIO[i * nd + j]; if (v !== v) { v = violence(A[i], A[j]); VIO[i * nd + j] = v; } return v; };
    const NI = S.niche;
    { /* contact zones and shared niches fade where peoples stop mixing: a fixed half-life in years, whatever the frame rate or map layer */
      const f = Math.pow(0.5, dt / CONTACT_HALF), CT = S.contact;
      for (let c = 0; c < N; c++) { const v = CT[c], u = NI[c]; if (v > 0) CT[c] = v > 1e-4 ? v * f : 0; if (u > 0) NI[c] = u > 1e-4 ? u * f : 0; }
    }
    for (const c of multi) {
      const k = cnt[c];
      let mixed = false, viol = 0, part = false;
      for (let a = 0; a < k; a++) for (let b = a + 1; b < k; b++) {
        const i = slot[c * CS + a], j = slot[c * CS + b];
        const va = A[i].dens[c], vb = A[j].dens[c];
        const o = va * vb / (va + vb);
        O[i * nd + j] += o; O[j * nd + i] += o;
        if (Math.min(va, vb) > 0.1 * (va + vb) && va + vb > 20) {
          if (A[i].lineage !== A[j].lineage && sameClade(A[i], A[j])) { mixed = true; viol = Math.max(viol, vioOf(i, j)); } /* Many Kinds: kinds living side by side are not a mixing zone (that would hatch most of the map) */
          if (ovAt(i, j, c) < NICHE_LOW && sameClade(A[i], A[j])) part = true; // two differently specialised peoples living side by side (of one kind: other kinds always differ)
        }
      }
      if (mixed) { S.contact[c] = 1; S.contactV[c] = S.contactV[c] * 0.7 + viol * 0.3; }
      if (part) NI[c] = 1;
    }
    // the co-occurring neighbour each deme shares most people with, and how much their niches overlap (Society tab)
    for (let i = 0; i < nd; i++) {
      let bj = -1, bo = 0;
      for (let j = 0; j < nd; j++) if (j !== i && O[i * nd + j] > bo) { bo = O[i * nd + j]; bj = j; }
      A[i].nicheNb = bj >= 0 && bo > 5 ? { id: A[bj].id, ov: Math.round(ovOf(i, bj) * 100) / 100 } : null;
      // the co-occurring people of another lineage that competes hardest for this people's food (shared people × niche overlap):
      // character displacement in optima() pushes diets apart
      let xj = -1, xs = 0;
      for (let j = 0; j < nd; j++) if (j !== i && A[j].lineage !== A[i].lineage && O[i * nd + j] > 5) { const sc = Math.min(1, 2 * O[i * nd + j] / Math.max(1, A[i].total)) * ovOf(i, j); if (sc > xs) { xs = sc; xj = j; } }
      A[i].dispNb = xj >= 0 ? { s: Math.round(xs * 1000) / 1000, h: A[xj].traits.herbivory, c: A[xj].traits.carnivory, a: A[xj].traits.arboreal } : null;
    }
    // competition: aggressive, big-bodied groups suppress rivals sharing a cell (interference), and rivals compete for
    // the same food only as far as their niches overlap — differently specialised groups can coexist (niche partitioning)
    const P = S.pressure;
    for (const c of multi) {
      const k = cnt[c];
      for (let a = 0; a < k; a++) {
        const ia = slot[c * CS + a]; let ex = 0;
        // competitor weight = exploitation (niche overlap) + interference (alpha − 1, raids and bullying, which do not care what the victims eat);
        // in reference-person equivalents like Ssum, so a neighbour counts by how much food its people need
        for (let b = 0; b < k; b++) if (b !== a) { const ib = slot[c * CS + b];
          /* another kind is not in its KS sum: add it whole, but only half of it. Every capacity was calibrated on real
             landscapes, where the baboons, chimpanzees and monitors of a region already took their share; made explicit,
             a resident kind presses only with what it takes beyond that background (KIND_BG) */
          if (KS && !sameClade(A[ia], A[ib])) ex += KIND_BG * A[ib].dens[c] * DW[ib] * Math.max(0, ovAt(ia, ib, c) + alOf(ib, ia) - 1);
          else ex += A[ib].dens[c] * DW[ib] * (Math.max(0, ovAt(ia, ib, c) + alOf(ib, ia) - 1) - 1); }
        P[c * CS + a] = ex;
      }
    }

    // growth
    /* growth: births and deaths, cell by cell. At low density people are born and die at the life table's rates (vitals);
       crowding x = food demand ÷ food available (in this people's heads) raises deaths until growth stops at capacity
       (x = 1). Beyond it the shortfall s = 1 − 1/x brings famine: deaths rise steeply (≈ 4%/yr at a 20% shortfall,
       15%/yr at 50%; historical famines killed 8–12% in 2–5 years) and conceptions fall. Food stores (storage, granaries
       under a state, fat reserves, industry) buffer famine deaths but add no food. Sparse cells suffer an Allee effect
       (few partners, failing bands) and tiny ones die out by chance. Integrated in sub-steps of ≤ ~0.3 in log-growth. */
    const GRAN = typeof States !== 'undefined' && States.gran ? States.gran : null; /*states:gran*/
    for (const d of A) {
      const m = d.m || (d.m = Bio.mods(d));
      demoTick(d, dt);
      editedCropLevels(d, dt);
      const V = vitals(d), b0 = V.b * d.total * d.total / (d.total * d.total + ALLEE_NET * ALLEE_NET), mu0 = V.mu, r0 = V.r, gK = Math.max(r0, DD_MIN, DD_IND * fertTrans(d));
      const censusCrowd = d.demo?.censusCrowd || 0;
      // A classical harvest includes next year's seed. At a 4:1 return, a
      // quarter of the crop must be retained. Households feel crowding before
      // gross food capacity is exhausted; wild foods and herds need no seed.
      // Grain returns in Roman Italy: Columella, De re rustica 3.3.4.
      const seedReserve = S.scenario === '1ce' ? 0.25 * (d.diet?.[9] || 0) * (1 - d.techs.level('industry')) : 0;
      const crowdCost = gK / (1 - seedReserve);
      const ns = clamp(Math.ceil(dt * Math.max(Math.abs(r0), crowdCost) / 0.3), 1, 32), h = dt / ns;
      const tr = d.traits, lvS = d.techs.level('storage'), lvI = d.techs.level('industry');
      const fam0 = (1 - 0.4 * lvS) * (1 - 0.3 * clamp(tr.fat, 0, 1)) * (1 - 0.8 * lvI) * (1 - 0.4 * tr.torpor) * (1 - 0.25 * d.techs.level('exchange')); /* exchange partners share food in bad years (hxaro) */
      const di = A.indexOf(d), shared = m.shared, dw = DW[di], idw = 1 / dw; // crowding in this people's own heads: food demand ÷ its daily need per head
      const n = d.dens, K = d.K, res = d.res, fres = Math.min(1, dt / HOME_TAU);
      let tot = 0, cells = 0, mr0 = GH, mr1 = -1, sLat = 0, sx = 0, sy = 0, famD = 0, pre = 0;
      for (let q = RS[d.r0]; q < RS[d.r1 + 1]; q++) {
        const c = li[q]; let v = n[c];
        if (v <= 0) continue;
        const famineBefore = famD;
        pre += v;
        // home ground: newcomers know the land less well (landscape learning takes generations)
        const rs = res[c] + (1 - res[c]) * fres;
        res[c] = rs;
        let k = K[c] * (HOME_NEW + (1 - HOME_NEW) * rs), Sc = KS ? KS.get(d.clade)[c] : Ssum[c];
        if (cnt[c] >= 2) {
          for (let a = 0; a < cnt[c]; a++) if (slot[c * CS + a] === di) { Sc += P[c * CS + a]; break; }
          if (shared > 1 && Ssum[c] * idw > v * 1.05) k *= shared;
        }
        if (k <= 0.05) v *= Math.exp(-Math.min(6, dt * 0.25)); /* no food here: people leave or die */
        else {
          const So = Math.max(0, Sc - v * dw), ik = idw / k, fam = fam0 * (GRAN ? 1 - GRAN[c] : 1);
          for (let s = 0; s < ns; s++) {
            /* x: crowding by everyone sharing the food (rivals weighted by niche overlap and interference); xs: this people alone.
               Rivals squeeze a people out of their land slowly, through fewer births and more deaths (−gK·x, Lotka–Volterra);
               famine strikes when a people outnumbers what the land would feed even without rivals (after a drought, a cold
               snap, a lost harvest), and thins them back to that, not below */
            const x = (So + v * dw) * ik, xs = v * dw * ik;
            /* about the census density, both ways: a cell above it is crowded, one below it fills up (people move to the empty
               land and the towns). One-sided, the spread of densities alone braked a people at its census crowding (South Asia
               grew 1.6%/yr in the 1950s against the 2.8% its births and deaths gave) */
            const pressure = censusCrowd ? Math.max(-0.5, (x - censusCrowd) / (1 - censusCrowd)) : x;
            let st = (b0 - mu0 - crowdCost * pressure) * h;
            if (xs > 1) {
              const sh = 1 - 1 / xs, cr = (0.1 * sh + 0.4 * sh * sh) * fam, fl = Math.min(st, -Math.log(xs));
              famD += cr * v * h;
              st -= (cr + 0.6 * b0 * sh) * h;
              if (st < fl) st = fl;
            }
            if (st < -1.5) st = -1.5; else if (st > 0.35) st = 0.35;
            v *= Math.exp(st);
            if (v < 0.5 || (st < 1e-5 && st > -1e-5)) break;
          }
        }
        if (famD > famineBefore && GRAN && States.fields.own[c]) States.recordCrisisLoss(c, 'famine', famD - famineBefore);
        if (v < 0.5) { v = 0; res[c] = 0; }
        n[c] = v;
        if (v > 0) {
          tot += v; cells++;
          const row = (c / GW) | 0; if (row < mr0) mr0 = row; if (row > mr1) mr1 = row;
          sLat += v * LAT[c];
          const lr = LON[c] * Math.PI / 180; sx += v * Math.cos(lr); sy += v * Math.sin(lr);
        }
      }
      { /* demographic chance: bands thrive or fail together, so a people of N bands varies by ~1/√N per generation; harmless for
           large peoples, it can carry a few hundred over the edge (island hominins, relict groups) */
        const sg = Math.min(1, 0.3 * (foreign(d) ? Math.max(1,V.gen/15) : 1) * Math.sqrt((dt / Math.max(10, V.gen)) / (tot / NOISE_BAND + 1)));
        if (sg > 0.02 && tot > 0) {
          const f = Math.exp(sg * gauss() - 0.5 * sg * sg);
          for (let q = RS[d.r0]; q < RS[d.r1 + 1]; q++) { const c = li[q]; if (n[c] > 0) { const v = n[c] * f; n[c] = v < 0.5 ? 0 : v; } }
          tot *= f;
        }
      }
      d.total = tot; d.cells = cells;
      { /* famine deaths per person-year (mortality() reports them as starvation); a famine among your people is told */
        const fr = pre > 0 ? famD / (pre * dt) : 0;
        d.famine = (d.famine || 0) + (fr - (d.famine || 0)) * Math.min(1, dt / 50);
        const lost = pre > 0 ? famD / pre : 0;
        if (isPl(d) && lost > 0.06 && dt <= 50 && tot > 200 && !(d.famT !== undefined && d.famT - S.t < 1500)) {
          d.famT = S.t;
          log('disaster', T('Famine: {name} have outgrown their food. Hunger kills about {x}% of them within {n} years.', { name: d.name, x: Math.round(Math.min(0.9, lost) * 100), n: dt }), d.lat, d.lon, d.id === S.trackedId, { iconId: 'event-famine', crisis: 'Famine', ping: true });
        }
      }
      neTick(d, dt);
      if (tot > 0) { d.lat = sLat / tot; d.lon = Math.atan2(sy, sx) * 180 / Math.PI; }
      const margin = has(d, 'boats') || has(d, 'raft') ? 6 : 2;
      d.r0 = Math.max(0, mr0 - margin); d.r1 = Math.min(GH - 1, Math.max(mr0, mr1) + margin);
      if (mr1 < 0) { d.r0 = 0; d.r1 = 0; }
    }
    // dispersal
    for (const d of A) migrate(d, dt);
    landUse(A, dt, gr0, gr1);
    relationsTick(dt);
    // gene flow, culture flow, disease
    for (const d of A) d.nbLv = {};
    for (let i = 0; i < nd; i++) for (let j = i + 1; j < nd; j++) {
      const o = O[i * nd + j];
      if (o > 0) contactPair(A[i], A[j], o, dt);
    }
    if (typeof Disease !== 'undefined') Disease.tick(S.mode.manyKinds ? A.filter(d => !foreign(d)) : A, dt); /*disease:tick*/
    // divergence: incompatibilities accumulate at a steady rate (D, 1 per 100 kyr; new hybrids a little faster, from selection on
    // novel combinations); drift distance F grows by (1/2Ne_a + 1/2Ne_b) per generation towards saturation
    { const dD = dt / 100000, hy = d => d.hybridT !== undefined && d.hybridT - S.t < 40000, dr = new Float64Array(nd), hb = new Uint8Array(nd);
      for (let i = 0; i < nd; i++) { dr[i] = dt / genTime(A[i]) / (2 * Ne(A[i])); hb[i] = hy(A[i]) ? 1 : 0; }
      for (let i = 0; i < nd; i++) for (let j = i + 1; j < nd; j++) {
        if (!sameClade(A[i],A[j])) continue;
        const k = key(A[i].id, A[j].id);
        S.D.set(k, (S.D.get(k) || 0) + dD * (hb[i] || hb[j] ? 1.1 : 1));
        const f = S.F.get(k) || 0; S.F.set(k, Math.min(F_MAX, f + (1 - f) * Math.min(1, dr[i] + dr[j])));
      } }
    // load, selection, points, culture loss
    for (const d of A) {
      genetics(d, dt);
      naturalSelection(d, dt);
      flowTick(d, dt);
      accrue(d, dt);
      cultureLoss(d, dt);
    }
    if (S.lastAIT - S.t >= 1000 || (S.t < 12000 || farmAge()) && S.lastAIT - S.t >= 200) { // farmers' worlds change faster: decisions every 200 years
      { const ga = globalAncestry(); for (const d of A) { d._ancShare = ga.res[d.lineage] || 0; d._linRegions = new Set(A.filter(x => x.lineage === d.lineage && x.total > 300).map(x => x.region)).size; figureTick(d, S.lastAIgap || 1000); } }
      for (const d of A) { updateArche(d); d.contacts = S.lineages.filter(L => L.id !== d.lineage && S.firstContact.has(key(L.id, d.lineage))).length; }
      S.lastAIgap = Math.min(1000, S.lastAIT - S.t);
      for (const d of A) if (d.id !== S.trackedId) aiSpend(d); else guideSpend(d);
      for (const d of A) { relations(d); voyage(d); monumentTick(d); domTick(d, S.lastAIgap || 1000); if (TB()) Taboos.tick(d, S.lastAIgap || 1000); /*taboos:tick*/ }
      S.lastAIT = S.t;
    }
    megafauna(dt);
    if (S.lastStructT - S.t >= (S.t > 60000 ? 2000 : 800)) { structure(); S.lastStructT = S.t; }
    reichTick(); // epochs of people-level ancestry tags: population replacement waves
    if ((S.t < 20000 || farmAge() || S.places.some(p => !p.ruined && (p.type === 'city' || p.type === 'capital'))) &&!(S.lastCivT - S.t < 150)) { civTick(); S.lastCivT = S.t; } // towns, writing and ruins wherever farmers are (was: only after 20 ka)
    if (typeof States !== 'undefined') {
      scenario?.advance?.(S, W, States);
      States.tick(elapsed, monthly); /*states:tick*/
      scenario?.updateTownNames?.(S, States);
    }
    if (S.lastNameT - S.t >= 5000 || (S.t < 60000 && S.lastNameT - S.t >= 1500)) { renameLineages(); S.lastNameT = S.t; }
    if (S.lastHistT - S.t >= (S.t > 100000 ? 5000 : S.t > 12000 ? 1000 : 250)) { recordHistory(); S.lastHistT = S.t; }
    if (S.mode.manyKinds && (S.tick%8===0||S.t<=0)) ManyKinds.record(S,W);
    const tr = deme(S.trackedId);
    if (tr) { S.EP = tr.EP; S.CP = tr.CP; }
    /* the game ends at the date chosen at the start (S.mode.endDate: 2026, the default; 2100; or never): past 2026 it runs on as a
       projection (S.beyond, a year a step). S.endHit: the end has been reached once, so "Keep playing" never ends it again */
    if (S.t <= 0 && !S.beyond && !S.endHit) {
      if (endAt() < 0) { S.beyond = true; emit('beyond'); } else { S.ended = true; S.endHit = true; recordHistory(); emit('end'); }
    } else if (S.beyond && !S.endHit && S.t <= endAt()) { S.ended = true; S.endHit = true; recordHistory(); emit('end'); }
  }
  // play on past the present day: time runs again, below zero, as a projection (see step)
  const endAt = () => { const e = S.mode && S.mode.endDate; return e === '2100' ? -74 : e === 'none' ? -Infinity : 0; }; // on the game clock (years before 2026; 2026 = 0)
  function goBeyond() { if (!S.ended && !(S.t <= 0)) return false; S.beyond = true; S.ended = false; emit('beyond'); return true; }

  // persistent human impact on the land: hunting depletes game (recovering slowly), farmers clear land, herders make pasture, burning opens woodland
  function landUse(A, dt, r0, r1) {
    const hp = S.huntP, li = W.landIdx, KB = W.kBase, BIOc = W.biome, CL = S.clear, PA = S.pasture, BU = S.burn, GS = S.gameStock;
    for (let q = RS[r0]; q < RS[r1 + 1]; q++) hp[li[q]] = 0;
    for (const d of A) {
      const gameShare = d.diet ? d.diet[0] : 0.3, n = d.dens;
      const farm = d.techs.level('agriculture') >= 0.5, herd = d.techs.level('pastoralism') >= 0.5, burn = d.techs.level('firestick') >= 0.5;
      const cs = farm ? cropSuit(d) : null, as = herd ? animalSuit(d) : null;
      const grove = TB() ? Taboos.groveMul(d) : 1; /*taboos:grove*/ // sacred groves: no felling or burning
      const stew = 1 - 0.65 * d.techs.level('stewardship'), mStew = d.m ? d.m.steward : 1;
      for (let q = RS[d.r0], qe = RS[d.r1 + 1]; q < qe; q++) {
        const c = li[q], v = n[c]; if (v <= 1) continue;
        const p = KB[c] + 1e-6, dRel = Math.min(3, v / (p * 3));
        hp[c] += v * gameShare / p * stew * mStew;
        const bi = BIOc[c];
        if (farm && cropGain(cs, c, d.techs.level('irrigation')) >= 1) CL[c] = Math.min(1, CL[c] + (dt / 300 * dRel * (1 - CL[c]) + dt / 3000) * grove);
        if (herd && as[bi] >= 0.5) PA[c] = Math.min(1, PA[c] + dt / 400 * (1 - PA[c]));
        if (burn && (OPENA[bi] || FORA[bi]) && bi !== 13) BU[c] = Math.min(0.6, BU[c] + dt / 500 * (0.6 - BU[c]) * grove);
      }
    }
    const rg = 1 / GAME_TAU, eFree = Math.exp(-(rg + 0) * dt); // unhunted land (most of it): one exponential for all such cells
    for (let q = RS[r0], qe = RS[r1 + 1]; q < qe; q++) {
      const c = li[q];
      const g = GS[c], h = hp[c];
      // ungulate herds rebound within a few human generations once hunting eases (τ ≈ 200 yr; megafauna, S.mega, recover far more slowly
      // or not at all). Harvest is scaled to keep the same depleted equilibrium; integrated exactly so long steps stay stable
      if (h === 0) GS[c] = clamp(1 + (g - 1) * eFree, 0.05, 1);
      else { const hv = 0.0004 * (3000 / GAME_TAU) * Math.min(3, h), ge = rg / (rg + hv);
        GS[c] = clamp(ge + (g - ge) * Math.exp(-(rg + hv) * dt), 0.05, 1); }
      if (CL[c] > 0) CL[c] *= 1 - Math.min(1, dt / 4000) * (h > 0 ? 0.2 : 1);   // abandoned fields regrow
      if (PA[c] > 0) PA[c] *= 1 - Math.min(1, dt / 3000) * (h > 0 ? 0.2 : 1);
      if (BU[c] > 0) BU[c] *= 1 - Math.min(1, dt / 1500) * (h > 0 ? 0.3 : 1);
    }
  }
  const GAME_TAU = 200; // years for hunted-down game to recover
  function landUseAt(c) {
    if (S.clear[c] > 0.5) return 3; if (S.pasture[c] > 0.5) return 2; if (S.burn[c] > 0.3) return 1; return 0;
  }
  // ---------------- mortality: infant/maternal deaths and causes of adult death ----------------
  // Mortality before the transition in settled historical populations (Roman model life tables).
  // Health improvements remove the excess risk. Use the same life table for the panel and for births and deaths.
  function historicalMortality(d) {
    return S.SCENARIOS?.[S.scenario]?.hist ? d.techs.level('agriculture') * (1 - healthLv(d)) ** 2 : 0;
  }
  function mortality(d, c) {
    const tr = d.traits, lv = k => d.techs.level(k), e = d.env;
    const coop = d.social === 'cooperative' ? 1 : 0, ind = lv('industry'), hl = healthLv(d); // hl: modern health reaching this people (demoTick)
    const local = c !== undefined && c >= 0;
    const dens = local ? d.dens[c] / Math.max(1, W.area[c]) : d.total / Math.max(1, (d.cells || 1) * 9000);
    const crowd = local ? Math.min(2, d.dens[c] / Math.max(1, d.K[c])) : 0.8;
    const cv = local ? S.contactV[c] * Math.min(1, S.contact[c] * 2) : 0;
    const nLive = d.dom ? [...d.dom].filter(x => x.startsWith('a:')).length : 0;
    const DZ = typeof Disease !== 'undefined' ? Disease : null; /*disease:mort*/
    const mal = local ? (DZ ? DZ.F.fal[c] * DZ.malF(d) : Bio.MALARIA[W.biome[c]] * (W.T[c] > 20 ? 1 : 0)) : (e.malaria || 0);
    const malRes = clamp(0.3 * tr.tropImm + 1.4 * Bio.malProt(d) + 0.3 * lv('medicine'), 0, 0.9);
    // childbirth: big-brained babies through a bipedal pelvis (the obstetric dilemma); helpers and medicine reduce risk
    const maternal = clamp((0.003 + 0.015 * Bio.birthTightness(tr) * (1.3 - 0.8 * tr.pelvis)) * (1 - 0.35 * coop) * (1 - 0.4 * lv('medicine')) * (1 - 0.92 * hl), 0.0002, 0.03);
    const tm = TB() ? Taboos.mort(d) : null; /*taboos:mort*/
    const infant = clamp(0.18 * historicalMortality(d) + (tm ? tm.infant : 0) + 0.4 - 0.06 * tr.longevity + 0.15 * mal * (1 - malRes) + 0.08 * Math.min(2, Math.log10(1 + dens)) * (1 - tr.crowdImm) + 0.08 * Math.max(0, crowd - 0.9) + (DZ ? DZ.infant(d) : 0)
      - 0.05 * coop - 0.04 * tr.longevity - 0.05 * lv('medicine') + 0.04 * (d.alleles.cpt1a || 0) * (1 - tr.carnivory) - 0.03 * (tr.fat - 0.3), 0.004, 0.6)
      /* modern health (clean water, vaccines, antibiotics, oral rehydration, food security) removes most childhood deaths, not a
         fixed slice of them: deaths before 15 fell from ~45% to ~25–30% in mid-century India, ~4% in the 1950 US, ~1% today
         (UN WPP). A subtraction of 0.18 left ~14% even at full health, capping life expectancy near 72 */
      * Math.pow(1 - 0.95 * hl, 1.2);
    const h = {
      old: 0.15 + 0.7 * tr.longevity + 0.4 * ind + 0.12 * (d.alleles.apoe3 || 0),
      infect: (0.1 + 0.12 * Math.min(2.5, Math.log10(1 + dens * 10)) + (DZ ? DZ.infect(d) : 0.05 * nLive * lv('agriculture')) + 0.4 * mal * (1 - malRes)) * (1 - 0.5 * tr.crowdImm) * (1 - 0.3 * lv('medicine')) * (1 - 0.8 * hl) * (1 - 0.12 * tr.smell),
      pred: 0.25 * (0.3 + 0.7 * (local ? carnAt(c) : e.carn !== undefined ? e.carn : 1)) * (1 - 0.3 * lv('fire') - 0.1 * lv('firewild') - 0.15 * lv('shelter') - 0.2 * lv('projectile') - 0.1 * lv('dogs')) * (lv('protocities') ? 0.4 : 1) * (1 - 0.7 * ind) * (1 - 0.2 * tr.throwing),
      intra: 0.1 * (0.4 + 1.2 * internalPressure(d).p) * (1 + tr.sociality * 0.5) * (has(d, 'agriculture') && has(d, 'storage') ? 1.15 - 0.12 * ((d.alleles.adh1b || 0) + (d.alleles.aldh2 || 0)) : 1), // religion, states, tameness and polygyny act once, inside internalPressure
      inter: (0.04 + 0.25 * cv + 0.06 * lv('fortification') + 0.05 * lv('states')) * (0.4 + tr.aggression),
      starve: 0.08 * Math.max(0, crowd - 0.6) * (1 - 0.4 * lv('storage')) * (1 - 0.5 * tr.fat) * (1 - 0.8 * ind) + (S.climate.events.length ? 0.02 : 0) + 50 * (d.famine || 0), /* famine deaths from step(): people beyond what the land feeds */
    };
    // anatomy & activity (v12): climbers escape ground predators; lions attack people mostly after dark (Packer et al. 2011),
    // so night walkers without big eyes pay; hibernators ride out lean seasons (fantasy) but sleeping camps are easy to raid
    h.pred *= (1 - 0.35 * Math.max(0, tr.arboreal - 0.1) * (e.forest || 0) - 0.1 * tr.claws) * (1 + 0.5 * Math.max(0, tr.nocturn - 0.05) * (1 - tr.nightVis));
    h.starve *= 1 - 0.5 * tr.torpor * Math.min(1.3, torpMass(tr));
    h.inter *= 1 + 0.3 * tr.torpor;
    if (tm) { h.starve *= tm.starve; h.infect *= tm.infect; h.intra *= tm.intra; }
    let tot = 0; for (const k in h) { h[k] = Math.max(0, h[k]); tot += h[k]; }
    const causes = Bio.DEATHS.map(D => h[D.id] / tot);
    return { maternal, infant, causes };
  }
  // ---------------- life table: a Siler hazard model calibrated to the mortality model ----------------
  // h(x) = juvenile·e^(−b1·x) + background + senescence·e^(b3·x)
  const LT_B1 = 0.9, ELF_AGE_BINS = 1600, LT_X = new Float64Array(ELF_AGE_BINS), LT_G1 = new Float64Array(ELF_AGE_BINS), LT_SG = new Float64Array(ELF_AGE_BINS); // age-class mid-points, and the juvenile term's age factor at each
  // Cumulative late-life mortality, scaled to one unit at age 100.
  const humanOldAge = age => Math.pow(Math.max(0, (age - 80) / 20), 3);
  const LT_OLD = new Float64Array(ELF_AGE_BINS);
  for (let i = 0; i < LT_X.length; i++) { LT_X[i] = i * 0.5 + 0.25; LT_G1[i] = 1 - Math.exp(-LT_B1 * LT_X[i]); LT_OLD[i] = humanOldAge(LT_X[i]); }
  function lifeTable(d, growth) { // growth: leave out the mating-system and farming birth-interval terms, which the base growth rate already carries
    const tr = d.traits, mo = mortality(d), lv = k => d.techs.level(k), ind = lv('industry'), hl = healthLv(d);
    const ql = d.env.q !== undefined ? d.env.q : 0.6;
    const share = k => mo.causes[Bio.DEATHS.findIndex(D => D.id === k)] || 0;
    // adult background deaths (accidents, violence, infection): ~1.2%/yr in ethnographic foragers (Gurven & Kaplan 2007), higher for short-lived hominins
    const a2 = 0.011 * historicalMortality(d) + (0.010 + 0.014 * (1 - share('old'))) * (1.5 - 0.8 * tr.longevity) * (1 - 0.75 * hl);
    // senescence starts earlier and runs faster without the long post-reproductive lives (grandmothering) of H. sapiens
    // Elven senescence slows independently of the risks of accidents and infection.
    const elven = d.arche.has('elves'), ageing = elven ? 3.5 : 1;
    const bins = elven ? ELF_AGE_BINS : 300;
    const lateRisk = elven ? 0 : (3.8 - 2.9 * clamp((tr.longevity - 0.75) / 0.25, 0, 1)) * (1 - 0.6 * ((d.demo && d.demo.lon) || 0));
    const lon = (d.demo && d.demo.lon) || 0; // biomedicine and life extension: ageing later and slower (e0 to the nineties at full)
    const b3 = (0.09 - 0.02 * tr.longevity - 0.01 * hl - 0.012 * lon) / ageing;
    const a3 = 0.0005 * Math.exp(-3.5 * tr.longevity) * (1 - 0.5 * hl) * (1 - 0.55 * lon) / ageing;
    const b1 = LT_B1;
    const surv = (a1, x) => Math.exp(-(a1 / b1) * (1 - Math.exp(-b1 * x)) - a2 * x - (a3 / b3) * (Math.exp(b3 * x) - 1) - lateRisk * humanOldAge(x));
    // calibrate the juvenile term so that deaths before 15 match the mortality model (the terms of surv(m, 15) that do not depend on m, once)
    let lo = 0, hi = 3;
    { const k1 = 1 - Math.exp(-b1 * 15), k2 = a2 * 15, k3 = (a3 / b3) * (Math.exp(b3 * 15) - 1);
      for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (1 - Math.exp(-(m / b1) * k1 - k2 - k3) > mo.infant) hi = m; else lo = m; } }
    const a1 = (lo + hi) / 2;
    const ages = [0, 1, 5, 10, 15, 20, 30, 40, 50, 60, 70, 80];
    if (elven) ages.push(100, 150, 200, 250, 300, 350, 400);
    else ages.push(90, 100, 110, 120);
    const lx = ages.map(x => surv(a1, x));
    // survival at the mid-points of half-year age classes (0.25, 0.75 … 109.75): the same surv(a1, x) values, shared by e0, e15 and
    // the stable-population sum below instead of being worked out three times
    const sg = LT_SG;
    { const c1 = -(a1 / b1), c3 = a3 / b3; for (let i = 0; i < bins; i++) { const x = LT_X[i]; sg[i] = Math.exp(c1 * LT_G1[i] - a2 * x - c3 * (Math.exp(b3 * x) - 1) - lateRisk * LT_OLD[i]); } }
    let e0 = 0; for (let i = 0; i < bins; i++) e0 += 0.5 * sg[i];
    const l15 = surv(a1, 15); let e15 = 0; for (let i = 30; i < bins; i++) e15 += 0.5 * sg[i] / l15;
    // reproduction: menarche from the length of childhood, diet and parasites; menopause if grandmothering evolved.
    // Calibration: Hadza-like foragers (childhood ~18 yrs, diet quality ~0.8, some malaria) ~16; well-fed industrial
    // populations ~12.5 (the secular trend); H. erectus (childhood ~9.5) ~10.5.
    const para = parasiteLoad(d);
    const extraChildhood = Math.max(0, tr.childhood - 20);
    const menarche = extraChildhood + clamp(2.8 + 0.7 * Math.min(20, tr.childhood) + 4 * (0.9 - ql) + 1.2 * para - 3 * ind, 7, 19);
    /* birth interval: ~5.5 yrs for australopith-grade apes (chimpanzees ~5.5, Emery Thompson 2013), ~4.6 for early Homo, and
       3.2–4.1 in recent foragers (Hadza ~3.4, !Kung ~4.1; TFR 4.7–8): grandmothers (longevity), helpers (pair bonds, cooperative
       breeding) and weaning foods (farming) shorten it; long childhoods and the industrial transition (+3.5) lengthen it */
    const aus = clamp((650 - tr.brain) / 150, 0, 1);
    const ibi = (elven ? 2 : 1) * Math.max(2, 4.6 + 0.9 * aus - 1.5 * tr.longevity - (growth ? 0 : (d.social === 'cooperative' ? 1 : d.social === 'monogamy' || d.social === 'mixed' ? 0.5 : 0) + (has(d, 'agriculture') ? 1 : 0)) + 0.08 * (tr.childhood - 11) + TRANS_IBI * fertTrans(d) + (TB() ? Taboos.ibiAdd(d) : 0));
    // Longevity determines whether declining fertility reaches menopause.
    const meno = clamp((tr.longevity - 0.2) / 0.2, 0, 1);
    // Longer-lived elves have more widely spaced births and a gradual, later fertility decline.
    const taperAge = (elven ? 80 : 33) + extraChildhood;
    const lastFertileAge = (elven ? 120 : 46) + extraChildhood;
    const menopause = meno >= 1 ? lastFertileAge : null;
    const fecund = x => 1 - meno * clamp((x - taperAge) / (lastFertileAge - taperAge), 0, 1);
    const first = elven || extraChildhood > 0 ? Math.max(tr.childhood, menarche + 2.5) : menarche + 2.5;
    const lMen = surv(a1, menarche);
    const LM = [];
    let births = 0; for (let x = first; x < (menopause ?? (75 + extraChildhood)); x += 0.5) { const f = fecund(x + 0.25); if (f <= 0) break; const lxx = surv(a1, x + 0.25); births += 0.5 * f / ibi * lxx / lMen; LM.push(x + 0.25, 0.25 * f / ibi * lxx); } /* LM: age, daughters per woman-half-year × survival from birth */
    const surviving = births * l15;
    // intrinsic rate r from the Euler–Lotka equation Σ e^(−r·x) l(x) m(x) = 1, then the stable population's birth and death rates
    const EL = r => { let s = 0; for (let i = 0; i < LM.length; i += 2) s += Math.exp(-r * LM[i]) * LM[i + 1]; return s; };
    let rLo = -0.12, rHi = 0.08;
    if (EL(rLo) < 1) rHi = rLo; else for (let i = 0; i < 36; i++) { const m = (rLo + rHi) / 2; if (EL(m) > 1) rLo = m; else rHi = m; }
    const r = (rLo + rHi) / 2;
    let den = 0, gx = 0, gw = 0; for (let i = 0; i < bins; i++) den += 0.5 * Math.exp(-r * LT_X[i]) * sg[i];
    for (let i = 0; i < LM.length; i += 2) { const w = Math.exp(-r * LM[i]) * LM[i + 1]; gx += w * LM[i]; gw += w; }
    const cbr = 1 / Math.max(1, den), cdr = cbr - r;
    const gen = gw > 0 ? gx / gw : 25; // mean age of mothers at birth (the generation time)
    // age structure of the stable population at this growth rate: young when it grows fast (a youth bulge), old when it shrinks
    let aC = 0, aY = 0, aO = 0, aT = 0; for (let i = 0; i < bins; i++) { const x = LT_X[i], w = Math.exp(-r * x) * sg[i]; aT += w; if (x < 15) aC += w; else if (x < 30) aY += w; else if (x >= 65) aO += w; }
    const child = aC / aT, youth = aY / aT, old = aO / aT;
    // Conditional survival over a ruler's elapsed years, including when survival from birth is extremely small.
    function surviveInterval(from, years) {
      const to = from + years;
      const hazard = a1 / b1 * Math.exp(-b1 * from) * -Math.expm1(-b1 * years) + a2 * years
        + a3 / b3 * Math.exp(b3 * from) * Math.expm1(b3 * years) + lateRisk * (humanOldAge(to) - humanOldAge(from));
      return Math.exp(-hazard);
    }
    return { ages, lx, e0, e15, menarche, ibi, births, surviving, gen, elven, fe: fertTrans(d), para, firstBirth: first, menopause, taperAge, surviveInterval, infant: mo.infant, r, cbr, cdr, nrr: surviving / 2, child, youth, old };
  }
  // parasite and chronic-infection burden (0–1): delays growth and menarche. Uses the disease model when present.
  function parasiteLoad(d) {
    if (typeof Disease !== 'undefined' && Disease && typeof Disease.parasiteLoad === 'function') { const p = +Disease.parasiteLoad(d); if (isFinite(p)) return clamp(p, 0, 1); }
    return clamp(0.5 * ((d.env && d.env.malaria) || 0) * (1 - 0.3 * d.techs.level('medicine')) * (1 - 0.8 * d.techs.level('industry')), 0, 1);
  }
  // ---------------- life history drives growth ----------------
  // Births and deaths come from the life table: at low density a people grows at its intrinsic rate r (Euler–Lotka), which
  // can be negative (a life history that cannot replace itself dies out anywhere); crowding raises deaths until r = 0 at
  // carrying capacity, and a food shortfall beyond it brings famine mortality (see step()).
  const LH_EVERY = 300;
  function lhSig(d) {
    const t = d.traits, lv = k => Math.round(d.techs.level(k) * 10);
    // asked several times a step for every people: the string is rebuilt only when one of its inputs has changed (d._ls: the inputs, then the string)
    const e = d.env, L = d.techs.lv, c = d._ls;
    const i0 = t.childhood, i1 = t.longevity, i2 = t.brain, i3 = t.pelvis, i4 = t.crowdImm, i5 = t.tropImm, i6 = d.social, i7 = L.agriculture, i8 = L.industry, i9 = L.medicine, i10 = e && e.q, i11 = e && e.malaria, i12 = TB() && d.taboo ? Taboos.lhSig(d) : '';
    const i13 = d.demo ? Math.round(healthLv(d) * 20) * 100 + Math.round(fertTrans(d) * 20) + 10000 * Math.round((d.demo.lon || 0) * 20) : -1; // the demographic transition, in steps of 5%
    if (c && c[0] === i0 && c[1] === i1 && c[2] === i2 && c[3] === i3 && c[4] === i4 && c[5] === i5 && c[6] === i6 && c[7] === i7 && c[8] === i8 && c[9] === i9 && c[10] === i10 && c[11] === i11 && c[12] === i12 && c[14] === i13) return c[13];
    const s = [t.childhood.toFixed(1), t.longevity.toFixed(2), Math.round(t.brain / 50), (t.pelvis || 0).toFixed(1), (t.crowdImm || 0).toFixed(1), (t.tropImm || 0).toFixed(1), d.social,
      lv('agriculture'), lv('industry'), lv('medicine'), Math.round(((d.env && d.env.q) || 0) * 20), Math.round(((d.env && d.env.malaria) || 0) * 10), i12, i13].join(','); // taboos on infanticide, postpartum sex and reef fish shape child deaths and birth spacing
    d._ls = [i0, i1, i2, i3, i4, i5, i6, i7, i8, i9, i10, i11, i12, s, i13];
    return s;
  }
  // cached life table (recomputed every few hundred years or when the traits that shape it change)
  function lifeCached(d) {
    const c = d._lt;
    if (c && c.elven === d.arche.has('elves') && Math.abs(c.t - S.t) < LH_EVERY && c.sig === lhSig(d)) return c.L;
    const L = lifeTable(d);
    d._lt = { t: S.t, sig: lhSig(d), elven: d.arche.has('elves'), L };
    return L;
  }
  /* vital rates per person-year at low density: b births, mu deaths (b − mu = the intrinsic rate r). Belief and destiny
     modifiers (m.r) act on fertility; genetic load costs fertility too */
  function vitals(d) {
    if (foreign(d)) {
      const p=ManyKinds.profile(d), care=ManyKinds.val(d,'care'), effective=p.clutch*p.survival*(.65+.55*care);
      const mu=.55/p.generation, b=mu + Math.min(.13,.22*effective/p.generation);
      return {b,mu,r:b-mu,gen:p.generation};
    }
    const L = lifeCached(d), m = d.m || Bio.mods(d);
    let b = L.cbr * (m.r || 1) * (1 - clamp(d.load * 0.8, 0, 0.3));
    /* demographic momentum: the life table gives the births of a population already settled at today's rates, but a people whose
       numbers grew fast a generation ago has many young parents, and goes on growing for decades after fertility falls (Europe
       gained ~0.3%/yr through the 1990s below replacement; India and China grew for 30 years after their transitions). Births carry
       part of the gap between the realised growth of the last ~30 years (demo.rr) and the settled rate */
    const D = d.demo; if (D && D.rr != null && D.h != null && (D.f || 0) > 0.05 && isFinite(L.cdr)) b += 0.6 * Math.max(0, D.rr - (b - L.cdr)); // only after a fall in fertility: a rise reaches the age pyramid within a generation anyway
    if (!(b > 0) || !isFinite(b) || !isFinite(L.cdr)) { d._lt = null; return { b: 0.04, mu: 0.04, r: 0, gen: 25 }; } /* never let a broken life table empty the map */
    return { b, mu: L.cdr, r: b - L.cdr, gen: L.gen };
  }
  function lhFactor(d) { return vitals(d).r; } /* kept for old callers: now the intrinsic growth rate itself (per year) */
  // Settlement choices use current geography, so a warming forest or an exposed shelf takes effect immediately.
  function settlementPreference(policy, cell) {
    const biome = policy.biomes?.[W.biome[cell]] ?? 1;
    const region = policy.regions?.[W.region[cell]] ?? 1;
    return biome * region;
  }
  function setSettlementPreference(d, group, id, weight) {
    const valid = group === 'regions' ? id >= 0 && id < W.REGIONS.length :
      group === 'biomes' && id >= B.POLAR && id <= B.ALPINE;
    if (!d || d.id !== S.trackedId || !Number.isInteger(id) || !valid || ![0, 1, 3].includes(weight)) return false;
    // Replace the maps so following a branch never edits the policy of the people left behind.
    const next = { ...d.policy.destinations };
    const values = { ...next[group] };
    if (weight === 1) delete values[id]; else values[id] = weight;
    if (Object.keys(values).length) next[group] = values; else delete next[group];
    if (Object.keys(next).length) d.policy.destinations = next; else delete d.policy.destinations;
    return true;
  }
  const destinationPolicy = d => d.id === S.trackedId && d.policy?.destinations;
  function migrate(d, dt) {
    const n = d.dens, out = S.scratch, K = d.K;
    const li = W.landIdx;
    const q0 = RS[d.r0], q1 = RS[d.r1 + 1];
    for (let q = q0; q < q1; q++) out[li[q]] = n[li[q]];
    const mm = d.m || Bio.mods(d);
    const f0 = Math.min(0.22, 0.0009 * dt) * d.policy.disperse * (0.6 + 0.4 * d.traits.endurance) * mm.disperse * (1 + 0.6 * d.techs.level('horses'));
    const sr = seaRange(d), sg = seaGate(d), destinations = destinationPolicy(d);
    const firstCrossing = !beringAccess(d, dt);
    const seaRate = (foreign(d) && ManyKinds.crossing(d)>2 ? .12 : has(d, 'boats') ? 0.05 : has(d, 'raft') ? 0.02 : 0.0025) * (1 + d.traits.diving) * mm.sea;
    const nb = W.nb, nbw = W.nbw;
    const ws = [0, 0, 0, 0, 0, 0, 0, 0];
    // a migration led by the player: neighbours in the target's direction attract more settlers
    const mig = null; d.migTarget = null;
    const tLat = mig ? W.lat[mig.c] : 0, tLon = mig ? W.lon[mig.c] : 0;
    for (let q = q0; q < q1; q++) {
      const c = li[q], v = n[c];
      if (v < 1) continue;
      const westernBank = firstCrossing && beringSide[c] === 1;
      let dirX = 0, dirY = 0;
      if (mig) { let dl = tLon - LON[c]; if (dl > 180) dl -= 360; if (dl < -180) dl += 360; dirX = dl * W.cosLat[c]; dirY = tLat - LAT[c]; const L2 = Math.hypot(dirX, dirY) || 1; dirX /= L2; dirY /= L2; }
      const k = K[c];
      const crowd = k > 0 ? v / k : 3;
      const push = Math.min(0.45, f0 * (0.35 + Math.min(2.5, crowd)) * (mig ? 1.6 : 1));
      const home = destinations ? settlementPreference(destinations, c) : 1;
      let baseSum = 0, wsum = 0, m = 0;
      for (; m < 8; m++) {
        const j = nb[c * 8 + m]; if (j < 0) break;
        if (westernBank && beringSide[j] === 2) { ws[m] = 0; continue; }
        const freeJ = K[j] - n[j], freeC = Math.max(0, k - v);
        let w = nbw[c * 8 + m] * (K[j] > 0.5 ? 0.35 + 1.65 * clamp(freeJ / (freeJ + freeC + v * 0.5 + 1), 0, 1) : 0.12); // people drift towards land with room to spare
        if (mig) { let dl = LON[j] - LON[c]; if (dl > 180) dl -= 360; if (dl < -180) dl += 360; const ax = dl * W.cosLat[c], ay = LAT[j] - LAT[c], al = Math.hypot(ax, ay) || 1; w *= 1 + 3 * Math.max(0, (ax * dirX + ay * dirY) / al); }
        if (destinations) { baseSum += w; w *= settlementPreference(destinations, j); }
        ws[m] = w; wsum += w;
      }
      if (wsum > 0) {
        const amt = destinations ? v * push * (wsum / Math.max(wsum, home * baseSum)) : v * push;
        out[c] -= amt;
        for (let t = 0; t < m; t++) out[nb[c * 8 + t]] += amt * ws[t] / wsum;
      }
      if (COAST[c]) {
        const s0 = W.seaStart[c], s1 = W.seaStart[c + 1];
        if (s1 > s0) {
          let tot = 0, weights = 0;
          for (let s = s0; s < s1; s++) if (W.seaDist[s] <= sr && K[W.seaTo[s]] > 0.5 && !(sg && seaBlocked(sg, c, W.seaTo[s])) && !(westernBank && beringSide[W.seaTo[s]] === 2)) {
            tot++;
            weights += destinations ? settlementPreference(destinations, W.seaTo[s]) : 1;
          }
          if (weights) {
            const retention = destinations ? weights / Math.max(weights, home * tot) : 1;
            const amt = v * f0 * seaRate * (has(d, 'fishing') ? 1.5 : 1) * retention;
            out[c] -= amt;
            for (let s = s0; s < s1; s++) if (W.seaDist[s] <= sr && K[W.seaTo[s]] > 0.5 && !(sg && seaBlocked(sg, c, W.seaTo[s])) && !(westernBank && beringSide[W.seaTo[s]] === 2)) {
              const j = W.seaTo[s];
              const weight = destinations ? settlementPreference(destinations, j) : 1;
              if (!weight) continue;
              out[j] += amt * weight / weights;
              // ensure range rows cover the new cell next tick
              const row = (j / GW) | 0; if (row < d.r0) d.r0 = row; if (row > d.r1) d.r1 = row;
            }
          }
        }
      }
    }
    // copy back (include neighbours outside the band)
    const r0 = Math.max(0, d.r0 - 1), r1 = Math.min(GH - 1, d.r1 + 1);
    for (let q = RS[r0]; q < RS[r1 + 1]; q++) {
      const c = li[q];
      if (q >= q0 && q < q1) n[c] = out[c];
      else if (out[c] > 0 && (q < q0 || q >= q1)) { n[c] = out[c]; }
      out[c] = 0;
    }
    for (let q = q0; q < q1; q++) out[li[q]] = 0;
    d.r0 = r0; d.r1 = r1;
  }

  function compat(a, b, bare) {
    if (!sameClade(a,b)) return 0; // bare: without the stances either side has bought
    const D = getD(a.id, b.id);
    let c = Math.exp(-Math.pow(D / 4.5, 2));
    c *= 1 - 0.3 * clamp((D - 2.2) / 2.5, 0, 1); // Haldane's rule: hybrid males less fertile; the strong cut falls on the Y (uniBlend)
    const oa = a.policy.openness * SOCIAL[a.social].open * (a.m ? a.m.open : 1) * (1 - 0.5 * a.traits.aggression);
    const ob = b.policy.openness * SOCIAL[b.social].open * (b.m ? b.m.open : 1) * (1 - 0.5 * b.traits.aggression);
    return c * Math.sqrt(oa * ob) * 1.4 * (bare ? 1 : Math.exp(0.8 * (stM(a, b) + stM(b, a)))); // marriage ties or avoidance (stancePush)
  }

  const atWar = (a, b) => (a.wars && a.wars.some(w => w.target === b.id && w.until < S.t)) || (b.wars && b.wars.some(w => w.target === a.id && w.until < S.t));
  function alpha(attacker, victim) {
    const ma = attacker.m || Bio.mods(attacker), mv = victim.m || Bio.mods(victim);
    const war = atWar(attacker, victim) ? clamp(0.35 * (strength(attacker) / Math.max(0.5, strength(victim)) - 1) + 0.15, -0.2, 0.7) : 0; // open war magnifies differences in military strength
    /* size: competition is counted per unit of food (step), and the same food feeds more small people than big ones, so what
       counts is fighting power per unit of food demand: strength per head (∝ body^0.67) × heads per unit of food (∝ 1/need) */
      const pw = x => Math.pow(foreign(x) ? ManyKinds.mass(x) : Math.max(10, x.traits.body), 0.67) / (x.demand ? x.demand.total : Bio.DEMAND_REF);
    return clamp(1 + 0.9 * (attacker.traits.aggression - victim.traits.aggression) + 0.35 * Math.log(pw(attacker) / pw(victim))
      + 0.4 * (attacker.traits.dimorph - victim.traits.dimorph) + ma.alpha - mv.alpha * 0.5 - mv.elusive + 0.2 * (attacker.techs.level('fortification') - victim.techs.level('fortification')) + war + 0.25 * stV(attacker, victim), 0.4, 2.4);
  }
  // niche overlap of two demes (NICHE_FLOOR–1): Pianka's index on their diets × how alike their habitat use is (altitude,
  // forest, coast) × ecotype. Competition for food in shared cells scales with it (MacArthur–Levins).
  const KARST_NICHE = 0.45; // how far deep cave-and-karst life sets a people apart from open-country foragers (at a 0.4 gap in karstUse)
  const CANOPY_NICHE = 0.7; // calibrated habitat partitioning between climbing and terrestrial foragers, at a 0.4 gap in arboreal anatomy
  /* the least two peoples sharing a cell ever compete for food (shared water, firewood, game that crosses habitats). Was 0.2, which kept
     strong specialists from ever fully partitioning; in the standard starts it binds for < 0.3% of co-occurring pairs, so lowering it only
     matters for unusual diets and destinies. Must stay > 0: the pair caches in step() use 0 for 'not yet computed'. */
  const NICHE_FLOOR = 0.05;
  const KIND_BG = 0.5; // Many Kinds: the share of another kind's food use that competes beyond the background already in every capacity (step)
  const NICHE_LOW = 0.6; // below this, co-occurring peoples count as partitioning the land (map pattern, no merging)
  // el: elevation of the shared cell. Highland and lowland peoples only partition mountain country (valleys vs plateau);
  // in the lowlands a highland ecotype eats the same foods as everyone else. Without el: their range-wide overlap.
  function nicheOverlap(a, b, el) {
    const x = a.diet, y = b.diet;
    let p = 1;
    if (x && y) {
      let s = 0, sa = 0, sb = 0;
      for (let i = 0; i < x.length; i++) { s += x[i] * y[i]; sa += x[i] * x[i]; sb += y[i] * y[i]; }
      if (sa > 0 && sb > 0) p = s / Math.sqrt(sa * sb);
    }
    const ea = a.env, eb = b.env;
    let hab = (1 - 0.35 * Math.abs((ea.forest || 0) - (eb.forest || 0))) * (1 - 0.25 * Math.abs((ea.coast || 0) - (eb.coast || 0)));
    hab *= 1 - KARST_NICHE * Math.min(1, Math.abs((ea.karstUse || 0) - (eb.karstUse || 0)) / 0.4); /* cave-and-karst folk (naledi in the Rising Star caves) vs open-country foragers */
    hab *= 1 - CANOPY_NICHE * Math.min(1, Math.abs((a.traits.arboreal || 0) - (b.traits.arboreal || 0)) / 0.4); /* long-armed climbers (H. habilis, OH 62) beside striding open-country H. erectus */
    if (el === undefined || el > 1500) hab *= (1 - 0.6 * Math.abs((ea.highAlt || 0) - (eb.highAlt || 0))) * ((a.ecotype || '') !== (b.ecotype || '') ? 0.8 : 1);
    return sameClade(a,b) ? clamp(p * hab, NICHE_FLOOR, 1) : clamp(p*hab*(1-.8*Math.abs(a.traits.nocturn-b.traits.nocturn))*sizeSep(a,b),.015,1);
  }
  /* Many Kinds: animals of very different size share little food even within one of the broad food classes: they take
     different items, prey sizes and parts of a plant, and forage at different heights (size-structured niche partitioning;
     Hutchinson 1959, Woodward et al. 2005). 1 at equal mass, ½ at a 2.6× ratio (chimpanzee–baboon), ~0.3 at 5×
     (hominin–monitor), ~0.06 at 50× (hominin–raven, hominin–elephant) */
  /* and distant relatives forage differently even at one size (an ambush reptile and a ranging primate: niche conservatism,
     Wiens & Graham 2005): ×0.96 for chimpanzees beside hominins (6.5 Ma), ×0.8 for monkeys (29 Ma), ×0.5 for elephants
     (100 Ma), ×0.12 for monitors and birds (≥ 280 Ma) */
  function sizeSep(a, b) { return Math.exp(-Math.abs(Math.log(ManyKinds.mass(a) / ManyKinds.mass(b))) / 1.386 - ManyKinds.split(a.clade, b.clade) / 150); }
  function violence(a, b) {
    return clamp((a.traits.aggression + b.traits.aggression) / 2 + (a.arche.has('cannibals') || b.arche.has('cannibals') ? 0.3 : 0)
      + Math.abs(alpha(a, b) - 1) * 0.3 - (a.arche.has('bonobos') || b.arche.has('bonobos') ? 0.3 : 0) + 0.2 * (stV(a, b) + stV(b, a)), 0, 1);
  }
  // gene-flow multiplier between two ecotypes (1 = same ecotype)
  function ecoIsolation(a, b) {
    const ea = a.ecotype || '', eb = b.ecotype || '';
    if (ea === eb) return 1;
    const g = k => k && ECOTYPES[k] ? ECOTYPES[k].gf : 1;
    return Math.min(g(ea), g(eb));
  }
  // Extra reproductive isolation of the seeded taxa. This is an explicit scenario calibration, not an estimate from
  // early-Homo DNA (none is available). Missing values in older saves and the later starts retain the usual rate.
  function lineageFlow(a, b) {
    if (a.lineage === b.lineage) return 1;
    const f = d => { const L = lin(d.lineage); return L && L.geneFlow !== undefined ? L.geneFlow : 1; };
    return clamp(Math.min(f(a), f(b)), 0, 1);
  }
  const openIn = d => Math.sqrt(d.policy.openness || 1);
  /* isolation by distance. Each people is one gene pool in the model, so without this two peoples whose bulk lives 4,000 km
     apart mixed as fast as next-door neighbours wherever their ranges touched, and a chain of contacts kept a whole continent
     one lineage. Foragers marry within ~50–150 km a generation; genes cross a continent only step by step, so between peoples
     whose centres are far apart the exchange falls off with distance (MATE_L ≈ 1,200 km for archaic foragers: regional
     neighbours 2,000 km apart mix at ~2e-5 a generation, below the ~4e-5 at which D levels off under SPLIT_D). Skills
     stretch the reach of a mating network: symbolic culture and exchange (alliances and partners hundreds of km away:
     Sunghir, Sikora et al. 2017; shells and obsidian moved 100s of km), herding and above all riding (steppe herders spread
     genes across a continent within centuries). Farmers marry closer to home (often within 10–30 km). */
  const MATE_L = 1200;
  function mateReach(d) {
    const lv = k => d.techs.level(k);
    return (1 + 0.5 * lv('symbolism') + 1.5 * lv('exchange') + lv('pastoralism') + 4 * lv('horses')) * (1 - 0.5 * lv('agriculture') * (1 - lv('pastoralism')));
  }
  function mateKernel(a, b) {
    const km = W.gcDist(a.lat, a.lon, b.lat, b.lon);
    return km > 0 ? Math.exp(-km / (MATE_L * Math.sqrt(mateReach(a) * mateReach(b)))) : 1;
  }
  function contactPair(a, b, o, dt) {
    if (!sameClade(a,b)) {
      ManyKinds.contact(S,a,b,o,dt);
      if (!atWar(a,b)) { const reach=o*ManyKinds.channel(a,b); diffuse(a,b,reach,dt,false); diffuse(b,a,reach,dt,false); }
      S.firstContact.add(key(a.lineage,b.lineage));
      return;
    }
    const g = dt / 25;
    const sameL = a.lineage === b.lineage;
    // first contact between lineages
    if (!sameL) {
      const k = key(a.lineage, b.lineage);
      if (!S.firstContact.has(k) && o > 15) {
        S.firstContact.add(k);
        const La = lin(a.lineage), Lb = lin(b.lineage);
        if (typeof Disease !== 'undefined') Disease.firstContact(a, b); else { novelPathogens(a, b); novelPathogens(b, a); } /*disease:first*/
        const D = getD(a.id, b.id);
        const kyr = Math.round(D * 100);
        const fv = { a: linC(La), b: linC(Lb), region: W.REGIONS[a.region === b.region ? a.region : b.region], kyr };
      log('contact', D < 6.5 ? T('First contact: {a} meet {b} in {region}. Their lineages diverged roughly {kyr} kyr ago, so hybrid offspring are possible.', fv) : T('First contact: {a} meet {b} in {region}. Their lineages diverged roughly {kyr} kyr ago — they may be too divergent to interbreed.', fv), (a.lat + b.lat) / 2, (a.lon + b.lon) / 2, true);
      }
    }
    if (!sameL) { a.seen.mhc = b.seen.mhc = true; }
    const cp = compat(a, b);
    const kGF = 0.01 * (sameL ? 1 : 0.3) // mate choice / behavioural isolation between lineages
      * lineageFlow(a, b) * ecoIsolation(a, b) * (0.5 + 0.5 * nicheOverlap(a, b)) // ecological isolation: different habitats and ways of life meet less often
      * mateKernel(a, b); // isolation by distance: a people spread far from the contact zone takes in its migrants only slowly
    /* compat() already weighs both sides' openness (√(oa·ob)); on top of that the receivers decide whom they let marry in, so
       inflow also scales with their own Openness (openIn): a people that keeps to itself (0.05) takes in ~1/20 of the usual
       gene flow and keeps traits its neighbours lack; one that welcomes outsiders (2) ~2×. AI peoples keep the default (1) */
    let ma = Math.min(0.25, kGF * o / Math.max(1, a.total) * cp * g * openIn(a));
    let mb = Math.min(0.25, kGF * o / Math.max(1, b.total) * cp * g * openIn(b));
    // war: captives flow one way, towards the side waging it
    // who moves: the receiving people's residence rule sets the share of women among the incomers (patrilocal wives, matrilocal husbands)
    let fa = femBias(a), fb = femBias(b);
    if (atWar(a, b)) { const r = strength(a) / Math.max(0.5, strength(b)); if (r > 1) { ma *= 1 + 0.8 * Math.min(1, r - 1); mb *= 0.4; fa = WAR_FEM_WIN; fb = WAR_FEM_LOSE; } else { mb *= 1 + 0.8 * Math.min(1, 1 / r - 1); ma *= 0.4; fb = WAR_FEM_WIN; fa = WAR_FEM_LOSE; } } // captives are taken by the side winning the war — mostly women; the losers' children are fathered by the victors
    if (ma > 1e-7 || mb > 1e-7) {
      const sa = snap(a), sb = snapView(b);
      mixInto(a, sb, ma, b, fa);
      mixInto(b, sa, mb, a, fb);
      const dab = getD(a.id, b.id), fab = getF(a.id, b.id);
      setD(a.id, b.id, dab * (1 - ma) * (1 - mb)); setF(a.id, b.id, fab * (1 - ma) * (1 - mb));
    }
    // cultural transmission
    if (!atWar(a, b)) { diffuse(b, a, o, dt, sameL); diffuse(a, b, o, dt, sameL); copySocial(b, a, o, dt, sameL); copySocial(a, b, o, dt, sameL); }
    if (TB()) Taboos.contact(a, b, o, dt, atWar(a, b)); /*taboos:contact*/ // norms spread; natives teach newcomers the land
    if (rnd() < dt / 3000 * Math.min(1, o / 50)) { shareDomesticate(b, a); shareDomesticate(a, b); }
    // epidemics: pathogens cross wherever people mix (js/disease.js; the old one-off farmer→forager epidemic is the fallback)
    if (typeof Disease !== 'undefined') Disease.contact(a, b, o, dt); else { epidemic(a, b); epidemic(b, a); } /*disease:contact*/
  }
  /* mating systems spread between neighbours at peace: a people that lives beside one whose customs would suit it better
     (by more than 0.15 in fit; it takes 0.35 to change with no example to follow, see aiSpend) slowly takes them up, the
     faster the better they would suit it, the closer the contact and the more they can talk. ~1 change per 25–60 kyr of
     close contact between peoples of one lineage before language. The people you guide change only when you choose. */
  function copySocial(from, to, o, dt, sameL) {
    if (from.social === to.social || to.id === S.trackedId) return;
    const gain = Bio.socialFit(to, from.social).fit - Bio.socialFit(to, to.social).fit;
    if (gain <= 0.15 || socialReq(to, from.social)) return;
    const p = dt / 10000 * Math.min(1, o / 30) * (0.3 + 0.7 * to.traits.language) * (sameL ? 1 : 0.5) * Math.min(1, gain / 0.35);
    if (rnd() < p) buySocial(to, from.social, true);
  }
  // skills spread between neighbours in proportion to contact, language and peacefulness — but only if useful here
  /* Barriers to borrowing (400 ka playtests, 27 Nov 2026: Levallois, first made by stem sapiens at 399 ka, was in ten other
     peoples' hands within ~4 kyr, Neanderthals and Denisovans included; in the record it reaches Europe ~300 ka and East Asia
     late or not at all). Exposure: only the bands living in the contact zone see a skill (o ≈ people there; the median was ~3%
     of the learners), and it must then travel inland; writing (books, schools, scribes, merchants' letters) carries it there,
     so literate peoples learn as before. Divergence: across lineages the cultural gap grows with genetic distance (D, ~1 per
     100 kyr apart: ½ / (1 + D/3), ~0.19 for Neanderthals and sapiens) instead of a flat ½. Both also set what a people has
     seen of its neighbours' skills (nbLv), which makes them cheaper to take up (techCost): without that, slower copying was
     replaced by cheap 'invention' of the same skill a few thousand years later. Other kinds keep ManyKinds.channel. */
  function borrowVis(from, to, o, sameL) {
    const e = Math.sqrt(Math.min(1, o / Math.max(1, to.total) / 0.25)), lw = to.techs.level('writing');
    return (e + (1 - e) * lw) * (sameL || foreign(from) || foreign(to) ? 1 : 1 / (1 + getD(from.id, to.id) / 3));
  }
  function diffuse(from, to, o, dt, sameL) {
    const w = Math.min(1, o / 30), vis = borrowVis(from, to, o, sameL);
    const rate = dt / 2500 * w * vis * (0.3 + 0.7 * to.traits.language) * (1 - 0.5 * Math.max(from.traits.aggression, to.traits.aggression)) * (sameL ? 1 : 0.5)
      * Math.pow(to.policy.openness || 1, 0.3); // a people that keeps outsiders at arm's length borrows fewer of their skills (0.05: ×0.4)
    /* complex skills are learned by long apprenticeship, not from a glance at a neighbour's kit (×(4/cost)^…: Levallois ×0.4
       for archaic speakers); fuller language and above all writing ease it, so historical and modern peoples are unaffected */
    const cxE = 1.5 * Math.max(0, 1 - to.traits.language) * (1 - to.techs.level('writing'));
    const nb = to.nbLv || (to.nbLv = {});
    const lm = TB() ? Taboos.learnMul(from, to) : 1; /*taboos:prestige*/ // prestige-biased transmission
    if ((from.know || 0) > (to.know || 0) && to.techs.level('writing') >= 0.5) to.know = (to.know || 0) + (from.know - (to.know || 0)) * Math.min(1, rate * 0.3); // books, scholars and translators cross borders
    for (const id in from.techs.lv) {
      const lf = from.techs.lv[id]; if (lf <= 0.05) continue;
      const seen = lf * Math.max(w, 0.3) * vis;
      if ((nb[id] || 0) < seen) nb[id] = seen;
      const lt = to.techs.level(id);
      if (lf <= lt || foreign(to) && !ManyKinds.fit(to,id)) continue;
      const TK = TECH[id];
      if (TK.req(to) && lt < 0.5) continue; // cannot grasp it yet (cognitive / prerequisite gates)
      if (to.id !== S.trackedId && lt < 0.4 && EARLY[id] && S.t > EARLY[id]) continue; // historical calibration for AI groups (early habitual fire)
      let fit = 1;
      if (id === 'agriculture' || id === 'pastoralism') { fit = cropFit(from, to, id === 'agriculture' ? 'c:' : 'a:'); if (fit < 0.3) continue; fit *= fit * 0.3; } // farming spreads slowly, mostly by farmers moving (demic diffusion)
      if (id === 'states' || id === 'empire') continue; // states and empires are built, not copied (neighbours make it likelier: see aiSpend)
      if (SLOWDIFF[id]) fit *= SLOWDIFF[id];
      fit *= lm * (TB() ? Taboos.confMul(lt, lf, w, true, 0.5) : 1); // conformist: a skill most of the people you learn from use is taken up faster
      if (cxE > 0) fit *= Math.pow(Math.min(1, 4 / TK.cost), cxE);
      const nl = Math.min(foreign(to) ? .5+.5*ManyKinds.fit(to,id) : 1,lf, lt + (lf - lt) * Math.min(1, rate * useOf(to, id) * 3 * fit));
      to.techs.lv[id] = nl;
      if (lt < 0.5 && nl >= 0.5) {
        markKnown(to, id);
        if (to.id === S.trackedId || from.lineage !== to.lineage && ['projectile', 'symbolism', 'agriculture', 'tailored', 'boats', 'metallurgy', 'fishing', 'horses', 'pottery'].includes(id))
          log('culture', adoptText(to, from, TK), to.lat, to.lon, from.lineage !== to.lineage && (isPl(to) || isPl(from)), null, to);
      }
    }
  }
  // Older saves omitted neighbour knowledge. Rebuild just what the people can observe,
  // without advancing the clock, transmitting a skill or consuming random numbers.
  function restoreNeighbourLevels(to) {
    to.nbLv = {};
    for (const from of alive()) {
      if (from === to || atWar(from, to)) continue;
      let contact = (to.trade || []).some(t => t.target === from.id) ? 30 : 0;
      const start = RS[Math.max(from.r0, to.r0)], end = RS[Math.min(from.r1, to.r1) + 1];
      for (let q = start; q < end && contact < 30; q++) {
        const c = W.landIdx[q], a = from.dens[c], b = to.dens[c];
        if (a > 2 && b > 2) contact += a * b / (a + b);
      }
      if (!contact) continue;
      const visibility = clamp(contact / 30, 0.3, 1);
      for (const id in from.techs.lv) {
        const level = from.techs.level(id);
        if (level > 0.05) to.nbLv[id] = Math.max(to.nbLv[id] || 0, level * visibility);
      }
    }
  }
  function adoptText(to, from, TK) {
    const v = { name: to.name, tech: TK.n.toLowerCase(), from: from.name };
    return from.lineage !== to.lineage ? T('{name} adopt {tech} from {from} (cultural diffusion across a species boundary).', v) : T('{name} adopt {tech} from {from}.', v);
  }
  const LOWER_P = new Set(['shore', 'scavenge', 'persist', 'firewild', 'digging']);
  const EARLY = { fire: 500000 }; // calibration: habitual fire is widespread only after ~500–400 ka; earlier traces such as Wonderwerk stay rare
  /* per-kyr rates at which unguided peoples take up skills once available, set by conditions (they replaced earliest dates):
     pottery where people stay put and process aquatic or stored foods (Jōmon, Xianrendong: Craig et al. 2013); the sexual
     division of labour with projectile weapons and a broad diet (Kuhn & Stiner 2006); landscape burning on open, flammable land */
  const aquaticPull = d => waters(d) * d.techs.level('fishing') * (0.4 + 0.6 * d.techs.level('nets'));
  const AI_RATE = {
    pottery: d => 0.06 * clamp(d.techs.level('storage') + 1.5 * aquaticPull(d) + 0.3 * d.techs.level('grinding') * climSettle(), 0, 1.5),
    labour: d => has(d, 'projectile') ? 0.4 * clamp(0.5 + 0.5 * d.techs.level('nets') + 0.3 * d.techs.level('grinding'), 0, 1) : 0.004,
    /* the new skills from the metals split and cultivation: conditions, not dates (no AI calendar gates since the culture rework) */
    copper: d => 0.05 * clamp(d.techs.level('storage') + d.techs.level('cultivation') + d.techs.level('agriculture'), 0, 1.5),
    cultivation: d => 0.03 * climSettle() * clamp((d.traits.language - 0.5) / 0.3, 0, 1) * clamp(0.3 + sedentPressure(d), 0, 1.5),
    firestick: d => 0.12 * clamp((d.env.open || 0) * 1.5, 0.05, 1) * clamp((d.traits.language - 0.35) / 0.3, 0, 1),
    /* great works need builders fed for seasons on end (worksSurplus): farmers on densely worked land take them up within a few
       thousand years; settled foragers on wild larders only rarely (Göbekli Tepe), and peoples living by the season not at all */
    monuments: d => 0.5 * worksSurplus(d) ** 2 * (TB() ? Taboos.HIER_FX.stateBase + Taboos.hier(d) : 1) * (1 + 1.5 * ((d.nbLv || {}).monuments || 0)),
  };
  // how well the donor's domesticates suit the receiver's land (0–1)
  function cropFit(from, to, pre) {
    if (!from.dom) return 0;
    const bs = biomeShares(to); let tot = 0; for (const v of bs) tot += v; if (!tot) return 0;
    let best = 0;
    for (const x of from.dom) if (x.startsWith(pre)) {
      const def = (pre === 'c:' ? Bio.CROPS : Bio.ANIMALS)[x.slice(2)]; let sc = 0;
      for (const b in def.suit) sc += def.suit[b] * bs[b];
      best = Math.max(best, sc / tot);
    }
    return best;
  }
  function shareDomesticate(from, to, viaTrade = false) { // viaTrade: carried along a states' trade route (States, the Columbian exchange)
    if (!from.dom || !from.dom.size || (!has(to, 'agriculture') && !has(to, 'pastoralism') && !has(to, 'storage') && !has(to, 'cultivation'))) return;
    if (!viaTrade && !contactCells(from, to, 0.02).length && !(has(from, 'seatrade') || has(to, 'seatrade'))) return; // no shared land and no sea trade
    if (!to.dom) to.dom = new Set();
    const bs = biomeShares(to); let tot = 0; for (const v of bs) tot += v;
    const suits = x => { const def = (x.startsWith('c:') ? Bio.CROPS : Bio.ANIMALS)[x.slice(2)]; let sc = 0; for (const b in def.suit) sc += def.suit[b] * bs[b]; return tot ? sc / tot : 0; };
    const cand = [...from.dom].filter(x => !to.dom.has(x) && !DOM_TECH[x] && (x.startsWith('c:') ? has(to, 'agriculture') || has(to, 'storage') || has(to, 'cultivation') : has(to, 'pastoralism') || has(to, 'agriculture')) && suits(x) > 0.35);
    if (!cand.length) return;
    const x = cand[Math.floor(rnd() * cand.length)];
    to.dom.add(x); to.domVer = (to.domVer || 0) + 1; to.kDirty = true;
    if (hasLv(x)) setCropLv(to, x, Math.max(cropLv(to, x), from.domLv && x in from.domLv ? from.domLv[x] : 1)); // the seed (or the stock) carries its domestication
    if (to.id === S.trackedId) { const def = (x.startsWith('c:') ? Bio.CROPS : Bio.ANIMALS)[x.slice(2)]; log('culture', T('{name} acquire {icon} {what} from {from}.', { name: to.name, icon: def.ic, what: def.n.toLowerCase(), from: from.name }), to.lat, to.lon, false); }
  }
  function novelPathogens(src, tgt) {
    if (tgt.m && tgt.m.closed > 0) return; // sealed borders
    const sev = clamp(0.25 * (1 - tgt.traits.mhc) * (0.8 + 0.4 * tgt.traits.sociality), 0, 0.3);
    if (sev < 0.04) return;
    for (let c = 0; c < N; c++) if (tgt.dens[c] > 0) tgt.dens[c] *= 1 - sev;
    tgt.traits.mhc = Math.min(1, tgt.traits.mhc + 0.1);
    if (tgt.id === S.trackedId || sev > 0.15) log('disaster', T('Novel pathogens: contact with {src} brings unfamiliar diseases to {tgt} (−{pct}%). Immune diversity (MHC) protects.', { src: src.name, tgt: tgt.name, pct: Math.round(sev * 100) }), tgt.lat, tgt.lon, tgt.id === S.trackedId, { iconId: 'disease-novel', crisis: 'Novel pathogens' });
  }
  // the same fields as snap() without copying them: only for a donor that is read before anything changes it
  const NO_KEYS = Object.freeze({});
  function snapView(d) { uniInit(d); return { anc: d.anc || NO_KEYS, load: d.load, introLoad: d.introLoad || NO_KEYS, introAnc: d.introAnc || NO_KEYS, traits: d.traits || NO_KEYS, lineage: d.lineage, id: d.id, alleles: d.alleles || NO_KEYS, alleleSrc: d.alleleSrc || NO_KEYS,
    ancY: d.ancY || NO_KEYS, ancMt: d.ancMt || NO_KEYS, ancE: d.ancE || NO_KEYS, yDiv: d.yDiv, region: d.region, name: d.name }; }
  function snap(d) { uniInit(d); return { anc: Object.assign({}, d.anc), load: d.load, introLoad: Object.assign({}, d.introLoad), introAnc: Object.assign({}, d.introAnc), traits: Object.assign({}, d.traits), lineage: d.lineage, id: d.id, alleles: Object.assign({}, d.alleles), alleleSrc: Object.assign({}, d.alleleSrc),
    ancY: Object.assign({}, d.ancY), ancMt: Object.assign({}, d.ancMt), ancE: Object.assign({}, d.ancE), yDiv: d.yDiv, region: d.region, name: d.name }; }
  // ---- introgressed genetic load (Harris & Nielsen 2016; Juric et al. 2016) ----
  // Archaic donors with small Ne carry more weakly deleterious variants than their recipients. That excess arrives with the
  // introgressed segments, d.introLoad[k] = Σ m·anc_k·(L_donor − L_own), and selection purges the segments that carry it
  // within a few dozen generations (τ = PURGE_TAU), then stops: what survives is near neutral and stays roughly flat for
  // tens of thousands of years (Petr et al. 2019), however much the recipients grow later. d.introAnc[k] is the share of
  // ancestry linked to that load, the most purging can remove (about half of it when the donors' load is twice ~0.04).
  const PURGE_TAU = 500, PURGE_HALF = 0.04, PURGE_MAX = 0.6;
  /* hybrid incompatibility (Dobzhansky–Muller): genes from a lineage that has diverged for D·100 kyr work less well together with
     the recipients' own. Neanderthal–modern hybrids show it as reduced male fertility and long "deserts" of archaic DNA on the X and
     around genes expressed in the testes (Sankararaman et al. 2014, 2016); selection cut early archaic ancestry from ~10% to ~2–3%
     within a few thousand years (Petr et al. 2019). The cost counts as load linked to the donor's segments, so the purge that
     follows (genetics) removes that ancestry, not only the cost. Nothing below ~100 kyr apart; ~0.18 for a half-and-half mix of
     lineages ~560 kyr apart, before heterosis. Hybrids used to pay nothing, so mixed swarms out-bred both parents. */
  const DMI_K = 0.04;
  const dmiLoad = D => DMI_K * Math.max(0, D - 1);
  function introInto(A, Bs, m, D) {
    const IL = A.introLoad || (A.introLoad = {}), IA = A.introAnc || (A.introAnc = {});
    for (const k in IL) { IL[k] *= 1 - m; IA[k] = (IA[k] || 0) * (1 - m); }
    if (Bs.introLoad) for (const k in Bs.introLoad) if (+k !== A.lineage) { IL[k] = (IL[k] || 0) + Bs.introLoad[k] * m; IA[k] = (IA[k] || 0) + ((Bs.introAnc && Bs.introAnc[k]) || 0) * m; }
    const k = Bs.lineage, dL = Math.max(0, Bs.load - A.load) + (k !== A.lineage && D > 0 ? dmiLoad(D) : 0);
    if (k !== A.lineage && dL > 0) {
      const a = m * (Bs.anc[k] || 0);
      IL[k] = (IL[k] || 0) + a * dL; IA[k] = (IA[k] || 0) + a * Math.min(PURGE_MAX, dL / (dL + PURGE_HALF));
      if (D > 0) A.load += a * dmiLoad(D); // the incompatible segments' cost, on top of the blend of drift load below
    }
  }
  /* A sealed habitat on land that feeds nobody (the Antarctic ice): a daughter people of d planted in the given cells, as a sea
     colony is (founders, culture, crops, customs, a founder bottleneck); its capacity comes from the habitats a state funds there
     (States.khab, read in computeK), so it lives only while they are kept up. Returns the new people. */
  function foundHabitat(d, cells, founders) {
    if (!d || !cells || !cells.length || !(founders > 0)) return null;
    const ch = makeDeme(lin(d.lineage), W.region[cells[0]], d.traits, [], d);
    ch.techs = new Culture(d.techs); ch.runup = d.runup || 0; ch.alleles = Object.assign({}, d.alleles); ch.alleleSrc = Object.assign({}, d.alleleSrc);
    ch.anc = Object.assign({}, d.anc); ch.load = d.load + 0.02; introCopy(ch, d); ch.social = d.social; ch.seen = Object.assign({}, d.seen);
    founderUni(ch, d, founders); ch.splitFrom = d.id; ch.kinT = S.t; inheritPl(ch, d);
    ch.dom = new Set(d.dom); ch.domLv = Object.assign({}, d.domLv || {}); ch.policy = { disperse: 0, openness: 1 }; ch.splitT = S.t; ch.techT = Object.assign({}, d.techT); ch.know = d.know || 0; ch.lost = lostCopy(d);
    if (typeof Disease !== 'undefined') ch.dis = Disease.inherit(d, null, true);
    if (TB()) Taboos.inherit(ch, d);
    for (const c of cells) { ch.dens[c] = founders / cells.length; ch.res[c] = 0.3; }
    const rows = cells.map(c => (c / GW) | 0); ch.r0 = Math.max(0, Math.min(...rows) - 1); ch.r1 = Math.min(GH - 1, Math.max(...rows) + 1);
    ch.total = founders; ch.habitat = true;
    if (d.mhcFnd) ch.mhcFnd = Object.assign({}, d.mhcFnd);
    mhcFounder(ch, founders);
    updateArche(ch); computeK(ch);
    return ch;
  }
  function introCopy(to, from, w) { // a daughter group (w undefined) or a share w of another group
    if (w === undefined) { to.introLoad = Object.assign({}, from.introLoad || {}); to.introAnc = Object.assign({}, from.introAnc || {}); return; }
    const IL = to.introLoad || (to.introLoad = {}), IA = to.introAnc || (to.introAnc = {});
    for (const k in IL) { IL[k] *= 1 - w; IA[k] = (IA[k] || 0) * (1 - w); }
    for (const k in from.introLoad || {}) if (+k !== to.lineage) { IL[k] = (IL[k] || 0) + from.introLoad[k] * w; IA[k] = (IA[k] || 0) + (from.introAnc[k] || 0) * w; }
  }
  const AMP_K = 40, AMP_CAP = 0.15; // adaptive-introgression boost: steepness, and the most of a trait's gap it can close per tick
  function mixInto(A, Bs, m, Bd, fem) {
    if (Bd && !sameClade(A,Bd)) return;
    if (m <= 0) return;
    { /* what gene flow brings in, per trait (flowTick folds it into A.gf for the Biology tab's forecast) */
      const G = A.gfAcc || (A.gfAcc = { m: 0, t: {} }), bt = Bs.traits; G.m += m;
      for (const k of TRAIT_KEYS) { const tb = bt[k]; G.t[k] = (G.t[k] || 0) + m * (tb === undefined ? A.traits[k] : tb); } }
    // uniparental markers (Y, mtDNA), people-level tags and admixture pulses move with the sex of the migrants
    uniBlend(A, Bs, m, fem === undefined ? femBias(A) : fem, Bd);
    // ancestry
    for (const k in Bs.anc) if (!(k in A.anc)) A.anc[k] = 0;
    for (const k in A.anc) A.anc[k] = A.anc[k] * (1 - m) + (Bs.anc[k] || 0) * m;
    introInto(A, Bs, m, Bd && Bd.id !== A.id ? getD(A.id, Bd.id) : 0);
    A.load = A.load * (1 - m) + Bs.load * m;
    for (const k in Bs.alleles) { const pa = A.alleles[k] || 0, pb = Bs.alleles[k]; if (pb > pa) { if (pa === 0 && pb > 0) A.alleleSrc[k] = Bs.alleleSrc[k]; A.alleles[k] = pa + (pb - pa) * m; } else A.alleles[k] = pa + (pb - pa) * m; }
    for (const k in A.alleles) if (!(k in Bs.alleles)) A.alleles[k] *= 1 - m; // variants the donors lack are diluted too
    // traits
    const xL = Bs.lineage !== A.lineage;
    for (const k of TRAIT_KEYS) {
      const ta = A.traits[k], tb = Bs.traits[k];
      if (xL && ADAPTIVE_SET.has(k)) {
        const o = A.env.opt[k];
        // adaptive introgression = gaining a beneficial variant from another lineage, already tested by selection there.
        // A variant arriving at frequency ~m escapes loss and sweeps with a probability that grows with m and with how
        // far the receivers are from their optimum (the selection it meets): amp = 1 − exp(−k·m·gap), capped so a trait
        // moves at most AMP_CAP of its gap per structure tick. Within a lineage, gene flow is ordinary blending.
        // For traits that are cheap to carry (altitude, immunity) only gains are amplified: lowland neighbours do not
        // strip highlanders of their adaptation. Skin, cold and fur are selected both ways, so a donor closer to the
        // optimum helps in either direction.
        const gain = GAIN_ONLY.has(k);
        if (o !== undefined && (gain ? tb > ta && o > ta : Math.abs(tb - o) < Math.abs(ta - o))) {
          const def = TRAITS[k], gapN = Math.abs(o - ta) / Math.max(1e-6, def.max - def.min);
          const bud = A.ampT === S.t ? A.ampU : (A.ampT = S.t, A.ampU = {});
          const left = Math.max(0, AMP_CAP - (bud[k] || 0));
          const amp = Math.max(m, Math.min(left, 1 - Math.exp(-AMP_K * m * gapN)));
          bud[k] = (bud[k] || 0) + amp;
          const dlt = ((gain ? Math.min(tb, o) : tb) - ta) * amp + (gain && tb > o ? (tb - o) * m : 0);
          A.traits[k] = ta + dlt;
          if (Math.abs(dlt) > 0) {
            const rec = A.introTrait[k] || (A.introTrait[k] = { from: Bs.lineage, amt: 0, told: false });
            rec.amt += Math.abs(dlt); rec.from = Bs.lineage;
            if (!rec.told && rec.amt > 0.12) {
              rec.told = true;
              const Lb = lin(Bs.lineage);
              if (introNote(A, 't:' + k, INTRO_NAMES[k], Lb, isPl(Bs)))
                log('genetic', T('Adaptive introgression: {name} acquire {what} variants from {from}.', { name: A.name, what: INTRO_NAMES[k], from: linC(Lb) }), A.lat, A.lon, true, null, A);
            }
          }
          continue;
        }
      }
      A.traits[k] = k === 'mhc' ? mhcUnion(ta, tb, m) : ta + (tb - ta) * m;
    }
    // divergence rows
    blendRow(A, Bd, m);
    // introgression bookkeeping
    if (Bs.lineage !== A.lineage) {
      const k = Bs.lineage + '>' + A.lineage;
      let r = S.intro.get(k);
      if (!r) { r = { from: Bs.lineage, to: A.lineage, people: 0, first: S.t, last: S.t, frac: 0, peakT: S.t, peakRate: 0 }; S.intro.set(k, r); }
      const rate = m * A.total;
      r.people += rate; r.last = S.t;
      if (rate > r.peakRate) { r.peakRate = rate; r.peakT = S.t; }
    }
  }
  // one-way absorption of people from deme Y into deme R (captives, slaves, assimilated subjects; js/states.js):
  // the same genome, divergence, load and trait blend as gene flow at a frontier
  function blendDeme(R, Y, f, fem) {
    if (!(f > 0) || !R || !Y || R === Y || !sameClade(R,Y)) return;
    const D0 = getD(R.id, Y.id), F0 = getF(R.id, Y.id);
    mixInto(R, Y, f, Y, fem);
    setD(R.id, Y.id, D0 * (1 - f)); setF(R.id, Y.id, F0 * (1 - f));
  }
  function transferTech(from, to) {
    const cand = [...from.techs].filter(id => !to.techs.has(id) && !TECH[id].req(to));
    if (!cand.length) return;
    const id = cand[Math.floor(rnd() * cand.length)];
    if ((id === 'storage' && useOf(to, id) < 0.35 || id === 'agriculture' && !stableClimate()) && rnd() > 0.15) return; // captives and migrants bring skills the land may not yet support
    addTech(to, id);
    if (to.id === S.trackedId || from.lineage !== to.lineage && ['projectile', 'symbolism', 'agriculture', 'tailored', 'boats', 'metallurgy', 'fishing'].includes(id)) {
      log('culture', adoptText(to, from, TECH[id]), to.lat, to.lon, from.lineage !== to.lineage && (isPl(to) || isPl(from)), null, to);
    }
  }
  function epidemic(src, tgt) {
    if (!has(src, 'agriculture') || has(tgt, 'agriculture')) return;
    if (tgt.m && tgt.m.closed > 0) return;
    if (src.traits.crowdImm - tgt.traits.crowdImm < 0.22) return;
    const k = src.lineage + '/' + tgt.id;
    if (S.diseaseDone.has(k)) return;
    S.diseaseDone.add(k);
    const srcLive = src.dom ? [...src.dom].filter(x => x.startsWith('a:')).length : 0;
    const sev = clamp((0.25 + 0.05 * srcLive + (has(src, 'states') ? 0.35 : 0) + (src.traits.crowdImm - tgt.traits.crowdImm) * 0.5) * (1 - 0.4 * tgt.traits.mhc) * (1 - 0.3 * tgt.techs.level('medicine')) * (tgt.m ? tgt.m.plague : 1), 0.05, 0.92);
    for (let c = 0; c < N; c++) if (tgt.dens[c] > 0) tgt.dens[c] *= 1 - sev;
    tgt.traits.crowdImm = Math.min(1, tgt.traits.crowdImm + 0.15); tgt.seen.crowd = true;
    tgt.recentEpi = S.t;
    log('disaster', T('Epidemic: pathogens from dense farming populations sweep through {name}, killing ~{pct}%.', { name: tgt.name, pct: Math.round(sev * 100) }), tgt.lat, tgt.lon, true, { iconId: 'event-epidemic', crisis: 'Epidemic' });
  }

  function genetics(d, dt) {
    alleleStep(d, dt);
    dnaStep(d, dt);
    const ne = Ne(d);
    const eq = Math.max(0.001, 0.2 * 300 / (ne + 300) + (TB() ? Taboos.loadAdd(d) : 0)); /*taboos:load*/ // incest, cousin marriage, exogamy
    // drift load relaxes towards its mutation–selection–drift balance. A growing population (eq falls) carries less of it
    // over time, but that removes no ancestry: only load that arrived with introgressed segments does (below)
    if (d.load < eq) d.load += (eq - d.load) * Math.min(1, dt / 30000);
    else d.load -= (d.load - eq) * Math.min(1, dt / 4000);
    // purifying selection against introgressed load: fast, in proportion to what came in, and over once it is spent
    const IL = d.introLoad || (d.introLoad = {}), IA = d.introAnc || (d.introAnc = {}), own = d.lineage, pf = 1 - Math.exp(-dt / PURGE_TAU);
    let rem = 0;
    for (const k in IL) {
      if (+k === own || !(d.anc[k] > 0)) { delete IL[k]; delete IA[k]; continue; }
      const dl = IL[k] * pf, cut = Math.min(d.anc[k], (IA[k] || 0) * pf);
      IL[k] -= dl; IA[k] = (IA[k] || 0) - cut; d.anc[k] -= cut; rem += cut;
      if (d.load > eq) d.load = Math.max(eq, d.load - dl);
      if (IL[k] < 1e-7) { delete IL[k]; delete IA[k]; }
    }
    if (rem > 0) d.anc[own] = (d.anc[own] || 0) + rem;
    for (const k in d.anc) if (d.anc[k] < 1e-5) delete d.anc[k];
    uniStep(d, dt);
  }

  // =====================================================================
  // Ancient-DNA-style population genetics (Reich 2018, "Who We Are and How We Got Here")
  //  • uniparental ancestry: Y chromosome (father line, d.ancY) and mtDNA (mother line, d.ancMt) by lineage, alongside
  //    autosomal d.anc. Gene flow moves them by the sex of the migrants: residence rules, war captives (mostly women),
  //    conquering elites (men), slaving (js/states.js) and voyaging crews
  //  • Y diversity relative to mtDNA (d.yDiv, 1 = parity): collapses under patrilineal clan warfare in early farming and
  //    herding societies, recovers slowly under states (Zeng, Aw & Feldman 2018)
  //  • admixture pulses (d.pulses: time, source, amount, sex bias) — a pulse versus continuous gene flow
  //  • people-level tags (d.ancE, reset each epoch) that reveal population replacement waves within a region
  //  • ghost populations: vanished lineages or peoples whose DNA survives in several living populations
  // =====================================================================
  const FEM_SOCIAL = { promiscuous: 0.85, bonobo: 0.75, harem: 0.7, mixed: 0.72, monogamy: 0.62, cooperative: 0.42, solitary: 0.5, matrilineal: 0.25, display: 0.5 };
  const POLY_SOCIAL = { harem: 1, mixed: 0.6, promiscuous: 0.45, bonobo: 0.2, monogamy: 0.15, cooperative: 0.3, display: 0.75 };
  const WAR_FEM_WIN = 0.88, WAR_FEM_LOSE = 0.15, VOYAGE_FEM = 0.4, PULSE_D = 0.25;
  function reichState() { const R = S.reich || (S.reich = {}); R.ep = R.ep || []; R.last = R.last || {}; R.ghosts = R.ghosts || {}; R.waves = R.waves || []; return R; }
  // share of women among the people who join this group: patrilocal peoples take in wives, matrilocal ones husbands.
  // Herds, fields and metal wealth inherited between men tilt peoples towards patrilocality; women larger than men tilt
  // them towards matrilocality (fertility goddesses do not: Gimbutas' matriarchal Old Europe finds little support)
  function femBias(d) {
    const lv = k => d.techs.level(k);
    const f = (FEM_SOCIAL[d.social] !== undefined ? FEM_SOCIAL[d.social] : 0.65) + 0.1 * lv('pastoralism') + 0.05 * lv('agriculture') + 0.04 * lv('metallurgy')
      - 0.8 * Math.max(0, 1 - d.traits.dimorph);
    return clamp(f, 0.2, 0.92);
  }
  // old saves and demes made elsewhere: father and mother lines start equal to the genome
  function uniInit(d) {
    if (!d.ancY) d.ancY = Object.assign({}, d.anc);
    if (!d.ancMt) d.ancMt = Object.assign({}, d.anc);
    if (!(d.yDiv >= 0)) d.yDiv = 1;
    if (!d.pulses) d.pulses = [];
    if (!d.ancE) d.ancE = { [d.id]: 1 };
  }
  function mixVec(A, B, m) { if (!(m > 0) || !B) return; for (const k in B) if (!(k in A)) A[k] = 0; for (const k in A) A[k] = A[k] * (1 - m) + (B[k] || 0) * m; }
  function cleanVec(v, eps) { for (const k in v) if (!(v[k] >= eps)) delete v[k]; }
  const scalePulse = (p, f) => Object.assign({}, p, { amt: p.amt * f, y: p.y * f, mt: p.mt * f, w: p.w * f, tw: p.tw * f });
  // merge duplicate records (siblings carry copies of the same ancestral pulse), drop negligible finished ones, cap the list
  function prunePulses(list, max) {
    const by = new Map();
    for (const p of list) { const k = p.src + '|' + p.who + '|' + Math.round(p.t0); const o = by.get(k); if (o) { o.amt += p.amt; o.y += p.y; o.mt += p.mt; o.w += p.w; o.tw += p.tw; o.t1 = Math.min(o.t1, p.t1); } else by.set(k, Object.assign({}, p)); }
    let out = [...by.values()].filter(p => p.amt >= 0.001 || p.t1 - S.t < pulseGap());
    if (out.length > (max || 16)) out = out.sort((a, b) => b.amt - a.amt).slice(0, max || 16);
    return out.sort((a, b) => b.t0 - a.t0);
  }
  // copy a parent's uniparental record into a daughter group (w undefined), or blend in a share w of another group
  function uniCopy(to, from, w) {
    uniInit(from); uniInit(to);
    if (w === undefined) { to.ancY = Object.assign({}, from.ancY); to.ancMt = Object.assign({}, from.ancMt); to.ancE = Object.assign({}, from.ancE); to.yDiv = from.yDiv; to.pulses = from.pulses.map(p => Object.assign({}, p)); return; }
    mixVec(to.ancY, from.ancY, w); mixVec(to.ancMt, from.ancMt, w); mixVec(to.ancE, from.ancE, w);
    to.yDiv = clamp(to.yDiv * (1 - w) + from.yDiv * w, 0.01, 1);
    to.pulses = prunePulses(to.pulses.map(p => scalePulse(p, 1 - w)).concat(from.pulses.map(p => scalePulse(p, w))));
  }
  // gene flow of an autosomal share m from src into A, of which a share `fem` of the migrants are women.
  // mtDNA follows the women (2·fem·m), the Y the men (2·(1−fem)·m). `who` is the source deme, for the admixture record
  function uniBlend(A, src, m, fem, who) {
    if (!(m > 0) || !src || !sameClade(A,who || src)) return;
    uniInit(A);
    fem = clamp(fem === undefined ? 0.5 : fem, 0, 1);
    // Haldane's rule: hybrid sons (the heterogametic sex) are the sterile ones, so Y chromosomes cross between divergent
    // lineages far less than the rest of the genome; no archaic Y survives in living people (Mendez et al. 2016).
    // Mitochondria cross more easily but mito-nuclear mismatch cuts them at high divergence too.
    const Dw = who && who.id !== undefined && who.id !== A.id ? getD(A.id, who.id) : 0;
    const hY = Math.exp(-Math.max(0, Dw - 1) / 1.2), hMt = Math.exp(-Math.max(0, Dw - 3) / 2.5);
    const mY = Math.min(0.6, m * 2 * (1 - fem)) * hY, mMt = Math.min(0.6, m * 2 * fem) * hMt;
    mixVec(A.ancY, src.ancY || src.anc, mY); mixVec(A.ancMt, src.ancMt || src.anc, mMt); mixVec(A.ancE, src.ancE || { [src.id]: 1 }, m);
    const sy = src.yDiv >= 0 ? src.yDiv : 1;
    A.yDiv = clamp(A.yDiv * (1 - mY) + sy * mY + 0.5 * mY * (1 - mY), 0.01, 1); // men from another pool bring new patrilines
    cleanVec(A.ancY, 1e-5); cleanVec(A.ancMt, 1e-5); cleanVec(A.ancE, 1e-4);
    if (who && who.id !== undefined && who.id !== A.id && m > 2e-6) {
      const Gw = Dw + F_D * getF(A.id, who.id); /* how distinct the donors look in ancient DNA (drift + divergence) */
      if (src.lineage !== A.lineage || Gw > PULSE_D) recordPulse(A, src, who, m, mY, mMt, Gw);
    }
  }
  function pulseGap() { return S.t > 200000 ? 20000 : S.t > 60000 ? 6000 : S.t > 12000 ? 2500 : 800; }
  function recordPulse(A, src, who, m, mY, mMt, D) {
    const P = A.pulses, gap = pulseGap(), lid = src.lineage !== undefined ? src.lineage : who.lineage;
    let p = null;
    for (let i = P.length - 1; i >= 0; i--) { const q = P[i]; if (q.src === lid && q.who === who.id && q.t1 - S.t <= gap) { p = q; break; } }
    if (!p) { p = { src: lid, who: who.id, nm: who.name || src.name || '', reg: who.region !== undefined ? who.region : src.region, t0: S.t, t1: S.t, amt: 0, w: 0, tw: 0, y: 0, mt: 0, D: 0 }; P.push(p); }
    p.t1 = S.t; p.amt = 1 - (1 - p.amt) * (1 - m); p.y = 1 - (1 - p.y) * (1 - mY); p.mt = 1 - (1 - p.mt) * (1 - mMt);
    p.w += m; p.tw += m * S.t; p.D = Math.max(p.D || 0, D || 0);
    if (P.length > 24) A.pulses = prunePulses(P, 16);
  }
  // how an admixture record would read in ancient DNA: a dated pulse, continuous gene flow, or flow still going on
  function pulseInfo(p) {
    const date = p.w > 0 ? p.tw / p.w : (p.t0 + p.t1) / 2, dur = p.t0 - p.t1;
    const kind = p.t1 - S.t < pulseGap() / 2 && dur > pulseGap() ? 'ongoing' : dur <= Math.max(1500, 0.2 * date) ? 'pulse' : 'continuous';
    const sb = p.y + p.mt > 0 ? (p.y - p.mt) / (p.y + p.mt) : 0;
    return { date, dur, kind, sex: sb > 0.3 ? 'male' : sb < -0.3 ? 'female' : 'even', bias: sb };
  }
  // genetic drift of a haploid marker: x = generations / effective number of carriers
  function driftVec(v, x) {
    if (!(x > 0)) return;
    x = Math.min(1, x); let s = 0;
    for (const k in v) { const p = v[k]; if (p > 0 && p < 1) v[k] = clamp(p + gauss() * Math.sqrt(p * (1 - p) * x), 0, 1); s += v[k]; }
    if (s > 0) for (const k in v) { v[k] /= s; if (v[k] < 1e-5) delete v[k]; }
  }
  // patrilineal clans at war: whole patrilines win or die out together, so a few fathers' lines take over
  function yClan(d) {
    const lv = k => d.techs.level(k);
    const patrilocal = clamp((femBias(d) - 0.5) * 2.5, 0, 1);
    const clans = clamp(0.6 * lv('agriculture') + 0.8 * lv('pastoralism') + 0.3 * lv('storage') + 0.2 * lv('metallurgy'), 0, 1); // heritable wealth → descent groups
    const war = clamp(((d.wars || []).some(w => w.until < S.t) ? 0.5 : 0) + 1.2 * (d.strife || 0) + (d.belief === 'warrior' ? 0.25 : 0) + 0.3 * lv('fortification'), 0, 1.5);
    const polygyny = clamp((POLY_SOCIAL[d.social] !== undefined ? POLY_SOCIAL[d.social] : 0.4) + 0.6 * Math.max(0, d.traits.dimorph - 1.1), 0, 1.2);
    const states = 1 - 0.8 * Math.max(lv('states'), 0.6 * lv('empire'));
    return { p: patrilocal * clans * war * polygyny * states, parts: { patrilocal, clans, war, polygyny, states } };
  }
  function uniStep(d, dt) {
    uniInit(d);
    // drift: a haploid marker is carried by one sex only, so its effective size is the number of fathers (or mothers),
    // about half the autosomal Ne (N_f ≈ Ne/2); few fathers shrink the Y's further
    const ne = Ne(d), g = dt / genTime(d);
    driftVec(d.ancY, g / Math.max(8, 0.5 * ne * d.yDiv));
    driftVec(d.ancMt, g / Math.max(8, 0.5 * ne));
    if (!Object.keys(d.ancY).length) d.ancY = { [d.lineage]: 1 };
    if (!Object.keys(d.ancMt).length) d.ancMt = { [d.lineage]: 1 };
    const yc = yClan(d), target = 1 / (1 + 24 * yc.p);
    d.yDiv = clamp(d.yDiv + (target - d.yDiv) * Math.min(1, dt / (target < d.yDiv ? 700 : 6000)), 0.01, 1);
    const R = reichState();
    if (d.yDiv < 0.3 && !d.yBotT && d.total > 2000) {
      d.yBotT = S.t;
      const first = R.yFirst === undefined; if (first) R.yFirst = S.t;
      if (first || d.id === S.trackedId) log('genetic', T('Y-chromosome bottleneck: among {name}, a few patrilineal clans now father most children. Y diversity has fallen to ~{pct}% of the mtDNA level (cf. the Neolithic Y bottleneck, Zeng et al. 2018).', { name: d.name, pct: Math.round(d.yDiv * 100) }), d.lat, d.lon, d.id === S.trackedId, '🧬');
    } else if (d.yBotT && d.yDiv > 0.6) {
      d.yBotT = null;
      if (d.id === S.trackedId) log('genetic', T('Y diversity recovers among {name}: {why}, many more men again leave sons.', { name: d.name, why: d.techs.level('states') >= 0.5 ? T('under the order of a state') : T('with the end of clan warfare') }), d.lat, d.lon, true, '🧬');
    }
  }
  // founders of a colony: a crew of mostly men and some women samples the father and mother lines separately
  function founderUni(ch, parent, n) {
    uniCopy(ch, parent);
    driftVec(ch.ancY, 1 / Math.max(1, n * (1 - VOYAGE_FEM)));
    driftVec(ch.ancMt, 1 / Math.max(1, n * VOYAGE_FEM));
    if (!Object.keys(ch.ancY).length) ch.ancY = Object.assign({}, parent.ancY);
    if (!Object.keys(ch.ancMt).length) ch.ancMt = Object.assign({}, parent.ancMt);
  }
  // ---- population replacement waves: epochs of people-level tags ----
  function reichWin() { return S.t > 200000 ? 20000 : S.t > 60000 ? 8000 : S.t > 12000 ? 4000 : 2000; }
  function regionPops(d) { const rc = new Float64Array(18); for (let q = RS[d.r0]; q < RS[d.r1 + 1]; q++) { const c = W.landIdx[q]; if (d.dens[c] > 0) rc[REG[c]] += d.dens[c]; } return rc; }
  // a deme's tags (keys: demes alive at the latest epoch) expressed in the keys of epoch j, chaining each later epoch's map
  function tagsAt(vec, R, j) {
    for (let e = R.ep.length - 1; e > j; e--) {
      const map = R.ep[e].map, out = {};
      for (const k in vec) { const src = map[k]; if (src) { for (const k2 in src) out[k2] = (out[k2] || 0) + vec[k] * src[k2]; } else out[k] = (out[k] || 0) + vec[k]; }
      vec = out;
    }
    return vec;
  }
  function reichTick() {
    const R = reichState(), win = reichWin();
    const lastEp = R.ep.length ? R.ep[R.ep.length - 1] : null;
    if (lastEp && lastEp.t - S.t < win / 4) return;
    const A = alive().filter(d => d.total > 0 && d.dens);
    const rcs = new Map(); for (const d of A) { uniInit(d); rcs.set(d.id, regionPops(d)); }
    let j = -1; for (let i = R.ep.length - 1; i >= 0; i--) if (R.ep[i].t - S.t >= 0.75 * win) { j = i; break; }
    if (j >= 0 && R.ep[j].t - S.t <= 2 * win) replacementCheck(R, j, A, rcs, win);
    // a new epoch: every people's tags restart from itself
    const map = {}, names = {}, comp = [], tot = [];
    for (let r = 0; r < 18; r++) { comp.push({}); tot.push(0); }
    for (const d of A) {
      map[d.id] = d.ancE; d.ancE = { [d.id]: 1 };
      const rc = rcs.get(d.id); let best = 0;
      for (let r = 0; r < 18; r++) if (rc[r] > 0) { comp[r][d.id] = rc[r]; tot[r] += rc[r]; if (rc[r] > rc[best]) best = r; }
      names[d.id] = { n: d.name, l: d.lineage, r: best };
    }
    for (let r = 0; r < 18; r++) if (tot[r] > 0) for (const k in comp[r]) comp[r][k] /= tot[r];
    // genetic distances among this epoch's peoples, so a later swap between close relatives is not read as a replacement
    // (only the close pairs are kept: any pair missing counts as fully distinct)
    const close = {};
    for (let i = 0; i < A.length; i++) for (let k = i + 1; k < A.length; k++) { const g = gdist(A[i].id, A[k].id); if (g < REPL_D) close[key(A[i].id, A[k].id)] = Math.round(g * 1000) / 1000; }
    R.ep.push({ t: S.t, map, names, comp, tot, close });
    while (R.ep.length > 7) R.ep.shift();
  }
  const REPL_D = 0.25; // genetic distance (gdist) at which a swap of peoples counts in full as ancestry turnover
  function replacementCheck(R, j, A, rcs, win) {
    const E = R.ep[j], span = E.t - S.t, now = [], ntot = new Float64Array(18);
    for (let r = 0; r < 18; r++) now.push({});
    for (const d of A) {
      const rc = rcs.get(d.id); if (!rc.some(x => x > 0)) continue;
      const v = tagsAt(d.ancE, R, j);
      for (let r = 0; r < 18; r++) if (rc[r] > 0) { ntot[r] += rc[r]; for (const k in v) now[r][k] = (now[r][k] || 0) + rc[r] * v[k]; }
    }
    if (!REGION_C) regionCentres();
    for (let r = 0; r < 17; r++) {
      if (E.tot[r] < 2000 || ntot[r] < 2000) continue;
      if (R.last[r] !== undefined && R.last[r] - S.t < 2 * win) continue;
      const a = E.comp[r], b = now[r];
      for (const k in b) b[k] /= ntot[r];
      let gk = null, gv = 0, lk = null, lv = 0, G = 0;
      const gain = [], loss = [];
      for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const x = a[k] || 0, y = b[k] || 0; if (y > x) { gain.push([k, y - x]); G += y - x; } else if (x > y) loss.push([k, x - y]); if (y - x > gv) { gv = y - x; gk = k; } if (x - y > lv) { lv = x - y; lk = k; } }
      // turnover weighted by how different the newcomers are from those they replaced: Σ gain·loss·min(1, gdist/REPL_D) / Σ gain
      // (= Σ|Δcomp|/2 when everyone is distinct), so a reshuffle among close relatives does not count as a replacement
      let turn = 0;
      if (G > 0) { const cl = E.close || {}; for (const [k, g] of gain) for (const [l, x] of loss) { const dd = cl[key(+k, +l)]; turn += g * x * (dd === undefined ? 1 : Math.min(1, dd / REPL_D)); } turn /= G; }
      if (turn < (span >= 10000 ? 0.7 : 0.5) || gk === null) continue; // deep-time windows are long: ordinary gene flow alone turns over half the ancestry
      const gd = deme(+gk), inc = E.names[gk] || (gd ? { n: gd.name, l: gd.lineage, r: gd.region } : null), old = lk !== null ? E.names[lk] : null;
      if (!inc) continue;
      if (span >= 10000 && inc.r === r && (!old || old.l === inc.l)) continue; // a local reshuffle within one lineage is not a replacement wave
      R.last[r] = S.t;
      const v = { pct: Math.round(turn * 100), region: W.REGIONS[r], n: span >= 10000 ? Math.round(span / 1000) : Math.max(1, Math.round(span / 100)), people: inc.n, from: inc.r >= 0 ? W.REGIONS[inc.r] : '' };
      const who = inc.r === r ? T('{people}, who already lived there', v) : T('{people} from {from}', v);
      let text = span >= 10000 ? T('Ancient DNA would show: ~{pct}% of the ancestry in {region} was replaced within ~{n} kyr, by people descended from {who}.', Object.assign(v, { who })) : T('Ancient DNA would show: ~{pct}% of the ancestry in {region} was replaced within {n} centuries, by people descended from {who}.', Object.assign(v, { who }));
      if (old && inc.l !== old.l && lin(inc.l) && lin(old.l)) text += T(' The newcomers were {a}; the earlier {b} survive only as a minority of the ancestry.', { a: linC(lin(inc.l)), b: linC(lin(old.l)) });
      // plague and replacement (cf. Yersinia pestis in Late Neolithic and Bronze Age genomes)
      let plague = S.demes.some(d => d.recentEpi !== undefined && d.recentEpi <= E.t && d.recentEpi >= S.t && (d.region === r || (rcs.get(d.id) && rcs.get(d.id)[r] > 0)));
      if (!plague && typeof Disease !== 'undefined' && Disease && typeof Disease.epidemicIn === 'function') { try { plague = !!Disease.epidemicIn(r, E.t, S.t); } catch (e) { /* optional hook */ } }
      if (plague) text += T(' An epidemic struck the region in the same centuries, as plague may have eased the Bronze Age steppe migrations.');
      const mine = (rcs.get(S.trackedId) && rcs.get(S.trackedId)[r] > 0) || +gk === S.trackedId;
      R.waves.push({ t: S.t, r, pct: v.pct, n: v.n, kyr: span >= 10000, people: inc.n, from: inc.r, l: inc.l, plague });
      if (R.waves.length > 30) R.waves.shift();
      if (mine || (old && inc.l !== old.l) || turn >= 0.75) log('genetic', text, REGION_C[r][0], REGION_C[r][1], mine, '🧬'); // keep the chronicle for the striking cases
    }
  }
  // ---- ghost populations ----
  function linAncestors(L) { const out = []; let x = L, n = 0; while (x && n++ < 300) { out.push(x); x = x.parent !== null && x.parent !== undefined ? lin(x.parent) : null; } return out; }
  // when (years ago) two lineages diverged on the phylogeny; separate roots count as at least as old as either root
  function linSplitT(a, b) {
    if (!a || !b || a === b) return 0;
    const pa = linAncestors(a), pb = linAncestors(b), ib = new Map(pb.map((x, i) => [x.id, i]));
    const sep = x => x.sepT !== undefined ? x.sepT : x.born; // the estimated separation, not the date the split was recognised
    for (let i = 0; i < pa.length; i++) { const k = ib.get(pa[i].id); if (k !== undefined) return Math.max(i > 0 ? sep(pa[i - 1]) : 0, k > 0 ? sep(pb[k - 1]) : 0); }
    const ra = pa[pa.length - 1], rb = pb[pb.length - 1], rs = S.rootSep && S.rootSep[key(ra.id, rb.id)];
    return Math.max(rs || 0, sep(ra), sep(rb));
  }
  function ghostLabel(g) {
    if (!g) return '';
    if (g.sampled) return T('{name}, known from an ancient genome', { name: g.nm || '' });
    if (g.kind === 'deep') return T('a deep “super-archaic” ghost lineage');
    if (g.kind === 'basal') return T('a basal ghost lineage');
    if (g.kind === 'archaic') return T('a ghost archaic population of {region}', { region: W.REGIONS[g.reg] || '' });
    return T('an Ancient {adj}–like ghost population', { adj: T(REGION_ADJ[g.reg] || REGION_ADJ[0]) });
  }
  // a people that still exists as itself or through daughter groups split from it. One absorbed into another people (as
  // the Ancient North Eurasians were into later Siberians and Europeans) has vanished as a population, though its DNA
  // lives on in its absorbers, so it can be a ghost
  const ABSORB_D = 0.5; // gdist above which an absorbed people counts as vanished (a ghost candidate)
  function livesOn(id) {
    let x = deme(id), n = 0;
    /* absorption by a close relative is just a merger of branches: follow it; absorption of a distinct people is not */
    while (x && n++ < 50) { if (x.alive) return true; x = x.mergedInto !== undefined && (x.absorbD || 0) < ABSORB_D ? deme(x.mergedInto) : null; }
    for (const d of alive()) { let y = d, k = 0; while (y && k++ < 40) { if (y.id === id) return true; y = y.splitFrom !== undefined ? deme(y.splitFrom) : null; } }
    return false;
  }
  // ---- ancient-DNA preservation: is there a genome to sequence? ----
  // A "ghost" is a population known only from statistics on living genomes, with no sampled genome of its own. Whether
  // remains yield DNA depends on thermal age: cold ground and caves keep it, heat destroys it, and nothing older than
  // ~450 kyr has given nuclear DNA (Sima de los Huesos, ~430 ka, is the oldest). Each people and lineage accumulates a
  // sampling hazard while it lives under such conditions; when it vanishes, the chance it was sequenced is 1 − e^(−H).
  const DNA_AGE = 450000, DNA_TAU = 30000;
  function dnaPres(d) {
    const e = d.env || {}, thermal = clamp((18 - (e.meanT !== undefined ? e.meanT : 15)) / 14, 0, 1), cave = clamp(2 * (e.karstUse || 0) + (d.traits.cave || 0), 0, 1);
    return thermal * (0.3 + 0.7 * cave) * (0.3 + 0.7 * (1 - S.t / DNA_AGE));
  }
  function dnaStep(d, dt) {
    if (S.t > DNA_AGE || !(d.total > 0)) return;
    const h = dt / DNA_TAU * dnaPres(d) * Math.min(1, Math.sqrt(d.total / 5000));
    if (!(h > 0)) return;
    d.dnaH = (d.dnaH || 0) + h;
    const L = lin(d.lineage); if (L) L.dnaH = (L.dnaH || 0) + h;
  }
  const sampledRoll = H => rnd() < 1 - Math.exp(-(H || 0));
  function dnaHOf(id) { const x = deme(id); if (x && x.dnaH !== undefined) return x.dnaH; const R = reichState(); return (R.dnaH && R.dnaH[id]) || 0; }
  function ghostTick() {
    const A = alive().filter(d => d.total > 500); if (A.length < 2) return;
    const G = reichState().ghosts;
    // vanished lineages whose DNA survives in several living populations
    for (const L of S.lineages) {
      if (L.died === null || L.ghost || L.ancestryReference) continue;
      const rec = A.filter(d => d.lineage !== L.id && (d.anc[L.id] || 0) >= 0.02);
      if (rec.length < 2) continue;
      const recL = [...new Set(rec.map(d => d.lineage))].map(lin).filter(Boolean);
      const split = Math.max(...recL.map(R2 => linSplitT(L, R2)));
      let kind = split >= 700000 ? 'deep' : 'archaic';
      if (kind === 'archaic' && recL.length >= 2) { let inner = 0; for (let i = 0; i < recL.length; i++) for (let k = i + 1; k < recL.length; k++) inner = Math.max(inner, linSplitT(recL[i], recL[k])); if (split > inner) kind = 'basal'; }
      L.ghost = { t: S.t, kind, reg: L.lastRegion !== undefined ? L.lastRegion : L.region, kyr: Math.round(split / 1000), n: rec.length, nm: linC(L), sampled: sampledRoll(L.dnaH) };
      const top = rec.sort((x, y) => y.anc[L.id] - x.anc[L.id]).slice(0, 3);
      const gv = { label: ghostLabel(Object.assign({}, L.ghost, { sampled: false })), n: rec.length, carriers: top.map(c => c.name + ' ' + (c.anc[L.id] * 100).toFixed(1) + '%').join(T(', ')), name: linC(L) };
      if (L.ghost.sampled) log('genetic', T('Ancient genome: remains of the vanished {name}, preserved in cold ground or caves, could be sequenced, revealing their DNA in {n} living peoples ({carriers}), as with Neanderthals and Denisovans.', gv), top[0].lat, top[0].lon, rec.some(d => d.id === S.trackedId), '🧬');
      else log('genetic', T('Ghost population: ancient-DNA statistics would reveal {label} in {n} living peoples ({carriers}), with no genome of its own — the vanished {name}.', gv), top[0].lat, top[0].lon, rec.some(d => d.id === S.trackedId), '🧬');
    }
    // vanished peoples of living lineages (like the Ancient North Eurasians): their pulses survive in several living peoples
    const src = new Map();
    for (const d of A) { uniInit(d); for (const p of d.pulses) {
      if (p.amt < 0.02 || G[p.who]) continue;
      const Ls = lin(p.src); if (!Ls || Ls.died !== null) continue; // vanished lineages are labelled above
      let g = src.get(p.who); if (!g) src.set(p.who, g = { recs: new Set(), nm: p.nm, reg: p.reg, l: p.src, D: 0, n: 0 });
      g.recs.add(d.id); g.D += p.D || 0; g.n++;
    } }
    for (const [id, g] of src) {
      if (g.recs.size < 2 || livesOn(id)) continue;
      const recs = [...g.recs].map(deme);
      let inner = 0; for (let i = 0; i < recs.length; i++) for (let k = i + 1; k < recs.length; k++) inner = Math.max(inner, gdist(recs[i].id, recs[k].id));
      const gD = g.D / Math.max(1, g.n);
      G[id] = { t: S.t, kind: gD > 0.4 && gD > inner ? 'basal' : 'regional', reg: g.reg, nm: g.nm, l: g.l, n: recs.length, sampled: sampledRoll(dnaHOf(id)) };
      const gv = { label: ghostLabel(Object.assign({}, G[id], { sampled: false })), n: recs.length, carriers: recs.slice(0, 3).map(c => c.name).join(T(', ')), name: g.nm };
      if (recs.some(d => d.id === S.trackedId) || recs.length >= 3) {
        if (G[id].sampled) log('genetic', T('Ancient genome: remains of the vanished {name} would be sequenced, and their DNA traced in {n} living peoples ({carriers}), as the genome of the Mal\'ta boy revealed the Ancient North Eurasians.', gv), recs[0].lat, recs[0].lon, recs.some(d => d.id === S.trackedId), '🧬');
        else log('genetic', T('Ghost population: ancient-DNA statistics would reveal {label} in {n} living peoples ({carriers}), with no genome of its own — the vanished {name}.', gv), recs[0].lat, recs[0].lon, recs.some(d => d.id === S.trackedId), '🧬');
      }
    }
  }
  // ghost ancestry carried by a deme (for the Genes tab)
  function ghostsFor(d) {
    uniInit(d);
    const out = [], G = reichState().ghosts;
    for (const L of S.lineages) if (L.ghost && !L.ghost.sampled && (d.anc[L.id] || 0) > 0.002) out.push({ label: ghostLabel(L.ghost), name: linC(L), pct: d.anc[L.id], color: L.color });
    const seen = new Set();
    for (const p of d.pulses) if (G[p.who] && !G[p.who].sampled && !seen.has(p.who)) { seen.add(p.who); const amt = d.pulses.filter(q => q.who === p.who).reduce((s, q) => s + q.amt, 0); const L = lin(p.src); out.push({ label: ghostLabel(G[p.who]), name: G[p.who].nm, pct: amt, color: L ? L.color : '#888', intro: true }); }
    return out;
  }
  // ancestry clines among the peoples of a region: the lineage share that varies most, and along which axis
  function ancestryCline(region, kind) {
    const ds = alive().filter(d => d.region === region && d.total > 1000);
    if (ds.length < 2) return null;
    const vec = d => { uniInit(d); return kind === 'y' ? d.ancY : kind === 'mt' ? d.ancMt : d.anc; };
    const keys = new Set(); for (const d of ds) for (const k in vec(d)) keys.add(k);
    let best = null;
    for (const k of keys) {
      const vals = ds.map(d => vec(d)[k] || 0), lo = Math.min(...vals), hi = Math.max(...vals);
      if (hi - lo < 0.05 || (best && hi - lo <= best.hi - best.lo)) continue;
      const corr = xs => { const n = ds.length, mx = xs.reduce((s, x) => s + x, 0) / n, mv = vals.reduce((s, x) => s + x, 0) / n; let c = 0, vx = 0, vv = 0; for (let i = 0; i < n; i++) { c += (xs[i] - mx) * (vals[i] - mv); vx += (xs[i] - mx) ** 2; vv += (vals[i] - mv) ** 2; } return vx > 0 && vv > 0 ? c / Math.sqrt(vx * vv) : 0; };
      const cLat = corr(ds.map(d => d.lat)), cLon = corr(ds.map(d => d.lon));
      const ns = Math.abs(cLat) >= Math.abs(cLon);
      best = { k: +k, lo, hi, n: ds.length, axis: ns ? 'ns' : 'ew', up: ns ? cLat >= 0 : cLon >= 0 };
    }
    return best;
  }

  function cultureLoss(d, dt) {
    if (d.techs.level('states') >= 0.5 && typeof States === 'undefined') { /*states:nocollapse*/ // with polities, states fall as polities
      const ev = S.climate.events.some(e => (e.arid && e.arid < 0.9) || (e.dT && e.dT < -1)) ? 1 : 0;
      const crowd = clamp((d.total / Math.max(1, d.Ksum || d.total)) - 0.95, 0, 0.5) * 4;
      const p = dt * (1 / 30000 + ev / 2500 + crowd / 4000 + (d.recentEpi && d.recentEpi - S.t < 300 ? 1 / 1500 : 0));
      if (rnd() < p) {
        for (const id of ['empire', 'states', 'writing']) { if (d.techs.level(id) >= 0.5) noteLoss(d, id, 'collapse'); d.techs.lv[id] = Math.min(d.techs.level(id), id === 'writing' ? 0.45 : 0.35); }
        d.empireName = null; d.kDirty = true;
        for (const pl of S.places) if (pl.deme === d.id && pl.type === 'capital' && rnd() < 0.6) pl.ruined = true;
        log('civilization', T('Collapse: the states of {name} fall apart{cause} — cities empty, writing is half-forgotten, and a dark age begins.', { name: d.name, cause: ev ? T(' amid drought and crop failure') : crowd > 0.2 ? T(' under famine and unrest') : '' }), d.lat, d.lon, true, '🏚');
      }
    }
    // farming cannot survive the return of unstable glacial climates (Richerson, Boyd & Bettinger 2001)
    // (your own people's collapse is reported at once; the others are gathered into one entry per 2,000 years, not one each)
    { const F = S._agFall;
      if (F && F.names.length && F.t - S.t >= 2000) {
        const n = F.names.length;
        log('disaster', n === 1 ? T('Agricultural collapse: as glacial instability returns, {name} can no longer farm and revert to foraging — farming may have been impossible in Pleistocene climates (Richerson, Boyd & Bettinger 2001).', { name: F.names[0] })
          : T('Agricultural collapse: as glacial instability returns, farming fails among {n} peoples ({names}), who revert to foraging — farming may have been impossible in Pleistocene climates (Richerson, Boyd & Bettinger 2001).', { n, names: F.names.slice(0, 3).join(', ') + (n > 3 ? '…' : '') }), F.lat, F.lon, false, { iconId: 'event-agri-collapse', crisis: 'Agricultural collapse' });
        S._agFall = null;
      } }
    if (S._forgot) for (const id in S._forgot) { // skills other peoples have let go as the climate changed (gathered in the culture step below)
      const g = S._forgot[id];
      if (g.t - S.t < 2000) continue;
      const n = g.names.length, tech = TECH[id].n.toLowerCase();
      if (n) log('culture', n === 1 ? T('Forgotten: {name} no longer practise {tech} — it is of little use where they now live.', { name: g.names[0], tech })
        : T('Forgotten: {n} peoples ({names}) no longer practise {tech} — it is of little use where they now live.', { n, tech, names: g.names.slice(0, 3).join(', ') + (n > 3 ? '…' : '') }), g.lat, g.lon, false);
      delete S._forgot[id];
    }
    if (has(d, 'agriculture') && (S.climate.Gt > 0.3 || !stableClimate()) && rnd() < dt / 1500) {
      for (const id of ['industry', 'states', 'metallurgy', 'pastoralism', 'agriculture', 'irrigation']) { if (d.techs.level(id) >= 0.5) noteLoss(d, id, 'climate'); d.techs.lv[id] = Math.min(d.techs.level(id), 0.2); }
      d.kDirty = true;
      if (d.id === S.trackedId) log('disaster', T('Agricultural collapse: as glacial instability returns, {name} can no longer farm and revert to foraging — farming may have been impossible in Pleistocene climates (Richerson, Boyd & Bettinger 2001).', { name: d.name }), d.lat, d.lon, true, { iconId: 'event-agri-collapse', crisis: 'Agricultural collapse' });
      else { const F = S._agFall || (S._agFall = { t: S.t, names: [], lat: d.lat, lon: d.lon }); F.names.push(d.name); }
    }
    const neC = neInst(d) /* cultural transmission depends on how many breeders are connected now (collective brain), not the long-term genetic Ne */ * (1 + 1.2 * d.techs.level('exchange') + 0.4 * d.techs.level('symbolism') + 0.2 * d.techs.level('music')) * (0.5 + d.traits.language) * (0.6 + 0.8 * d.traits.sociality);
    const keep = TB() ? Taboos.keepMul(d) : 1; /*taboos:keep*/ // conformist transmission and long childhoods slow the fade
    for (const id in d.techs.lv) {
      let l0 = d.techs.lv[id]; if (l0 <= 0) continue;
      if (l0 >= 0.5 && d.lost && d.lost[id]) { const { [id]: _, ...rest } = d.lost; d.lost = rest; } // held again
      if (TB() && l0 > 0.02 && l0 < 0.98) { /* conformist: a skill most of the people use spreads to all, one few use fades */
        const l = clamp(l0 + Taboos.CONF * dt * Taboos.confTerm(l0), 0, 1);
        if ((l0 >= 0.5) !== (l >= 0.5)) { d.kDirty = true; if (l < 0.5) noteLoss(d, id, 'drift'); }
        d.techs.lv[id] = l0 = l;
      }
      const TK = TECH[id], use = useOf(d, id);
      // unused skills fade; skills too complex for the network size erode (the "Tasmanian effect")
      let decay = use < USE_MIN ? dt / 7000 * (1 - use / USE_MIN) : 0;
      const neK = neC / (d.kLift || 1); // network size in the old calibration (see FOR_LIFT)
      const small = TK.ne && neK < TK.ne ? dt / 6000 * (1 - neK / TK.ne) : 0;
      decay += small;
      decay *= (d.m ? d.m.decay : 1) * keep;
      const pcap = TB() ? Taboos.profCap(d, TK) : 1; // complex skills: the ceiling rises with years of childhood spent learning
      if (!decay) { if (l0 > pcap + 1e-3) d.techs.lv[id] = Math.max(pcap, l0 - (l0 - pcap) * Math.min(1, dt / 8000)); else if (use > 0.5 && l0 < pcap && l0 >= 0.5) d.techs.lv[id] = Math.min(pcap, l0 + dt / 4000); continue; } // practice makes perfect
      const l1 = Math.max(0, l0 - decay);
      d.techs.lv[id] = l1;
      if (l0 >= 0.5 && l1 < 0.5) {
        d.kDirty = true;
        const lk = (d.lossLog = d.lossLog || {});
        const idle = !(small > decay - small);
        noteLoss(d, id, idle ? 'idle' : 'small');
        if (idle && d.id !== S.trackedId && !isPl(d)) { // other peoples forgetting a skill as the climate shifts: one entry per skill per 2,000 years
          const FG = (S._forgot = S._forgot || {}), g = FG[id] || (FG[id] = { t: S.t, names: [], lat: d.lat, lon: d.lon });
          if (!g.names.includes(d.name)) g.names.push(d.name);
        } else if ((d.id === S.trackedId || rnd() < 0.2) && !(lk[id] !== undefined && lk[id] - S.t < 5000) && (lk[id] = S.t, true))
          log('culture', !idle ? T('Cultural loss: {name} lose {tech} — too few people to sustain it (the "Tasmanian effect").', { name: d.name, tech: TK.n.toLowerCase() }) : T('Forgotten: {name} no longer practise {tech} — it is of little use where they now live.', { name: d.name, tech: TK.n.toLowerCase() }), d.lat, d.lon, isPl(d), null, d);
      }
    }
    // cannibalism: kuru-like prion outbreaks
    if (d.arche.has('cannibals') && rnd() < dt / 20000 * (TB() ? Taboos.destinyKuru(d) : d.traits.language >= 0.3 ? 1 : 0)) { /*taboos:kuru*/ // kin are spared where the in-group taboo is strong; PRNP 129 heterozygotes resist
      for (let c = 0; c < N; c++) if (d.dens[c] > 0) d.dens[c] *= 0.88;
      log('disaster', T('Kuru: a prion disease spread by ritual cannibalism kills ~12% of {name}.', { name: d.name }), d.lat, d.lon, d.id === S.trackedId, { iconId: 'event-kuru', crisis: 'Kuru', ping: true });
    }
  }

  // ---------------- megafauna ----------------
  const NAIVE = [13, 14, 15, 16];
  // regional extinctions of wild ancestors (kept in S.megaArr.gone, so saves carry them): species key → regions where it is gone.
  // The megafaunal index S.mega never falls below ~0.7 (small game and surviving species remain), but individual species can vanish.
  const MEGA_LOSS = { 14: ['a:horse', 'a:camel', 'a:mammoth'] }; // North American horses, camels and mammoths died out ~13–11 ka
  const STEPPE_LOSS = [6, 7, 8, 14];                              // woolly mammoths of the mammoth steppe
  function goneMap() {
    const M = S.megaArr || (S.megaArr = {});
    if (!M.gone) { // older saves: rebuild from the collapses already logged
      M.gone = {};
      for (const r of NAIVE) { const st = M[r]; if (st && st.told && !st.saved) for (const k of MEGA_LOSS[r] || []) addGone(M.gone, k, r); }
      if (M.mammoth && S.mega[8] <= 0.81) for (const r of STEPPE_LOSS) addGone(M.gone, 'a:mammoth', r);
    }
    return M.gone;
  }
  function addGone(g, k, r) { const a = g[k] || (g[k] = []); if (!a.includes(r)) a.push(r); }
  function wildGone(k, r) { const a = goneMap()[k]; return !!a && a.includes(r); }
  function keepShare(regs, tech) {
    let hun = 0, keep = 0;
    for (const d of S.demes) if (d.alive && regs.includes(d.region)) { hun += d.total; keep += d.total * d.techs.level(tech); }
    return hun > 0 ? keep / hun : 0;
  }
  function megafauna(dt) {
    for (const r of NAIVE) {
      const st = S.megaArr[r];
      if (!st) {
        // arrival of skilled hunters
        for (const d of S.demes) {
          if (!d.alive || d.total < 300) continue;
          if (d.region === r && (has(d, 'projectile') || has(d, 'hafting'))) {
            S.megaArr[r] = { t: S.t, told: false };
            S.mega[r] = 1.5;
            log('ecology', T('Hunters reach {region}: naive megafauna (never before hunted by hominins) offer easy prey.', { region: W.REGIONS[r] }), d.lat, d.lon, true);
            break;
          }
        }
      } else {
        // stewardship: if the hunters here practise restraint, the megafauna can survive
        let hun = 0, stew = 0;
        for (const d of S.demes) if (d.alive && d.region === r) { hun += d.total; stew += d.total * Math.max(d.techs.level('stewardship'), 1 - (d.m ? d.m.steward : 1)); }
        const sh = hun > 0 ? stew / hun : 0;
        S.mega[r] = Math.max(sh > 0.7 ? 0.95 : 0.72, S.mega[r] - dt / 4000 * 0.78 * (1 - 0.85 * sh));
        if (sh > 0.7 && !st.saved && S.mega[r] >= 0.95 && S.t < st.t - 3000) { st.saved = true; st.told = true; log('ecology', T('The megafauna of {region} survive: hunters bound by taboo and restraint live alongside them.', { region: W.REGIONS[r] }), null, null, true, '🌳'); }
        if (!st.told && S.mega[r] < 0.9) {
          st.told = true;
          for (const k of MEGA_LOSS[r] || []) if (!(k === 'a:mammoth' && keepShare([r], 'mammoths') > 0.5)) addGone(goneMap(), k, r); // herded mammoths are spared
          const names = { 13:T('Diprotodon, giant kangaroos and Genyornis'), 14:T('mammoths, ground sloths and horses'), 15:T('giant sloths, glyptodonts and gomphotheres'), 16:T('moa-like flightless birds') };
          log('ecology', T('Megafauna collapse in {region}: {names} vanish under hunting pressure and climate change.', { region: W.REGIONS[r], names: names[r] }), null, null, true);
        }
      }
    }
    if (S.t < 13000 && !S.megaArr.mammoth) {
      S.megaArr.mammoth = true;
      let hun = 0, keep = 0;
      for (const d of S.demes) if (d.alive && [6, 7, 8].includes(d.region)) { hun += d.total; keep += d.total * Math.max(d.techs.level('stewardship'), d.techs.level('mammoths')); }
      if (hun > 0 && keep / hun > 0.5) log('ecology', T('The mammoth steppe shrinks as forests advance — but mammoths survive in the north, protected and herded by people who need them.'), 60, 80, true, '🦣');
      else { S.mega[6] = 0.85; S.mega[8] = 0.8; S.mega[7] = 0.9; for (const r2 of STEPPE_LOSS) addGone(goneMap(), 'a:mammoth', r2); log('ecology', T('The mammoth steppe collapses as forests advance: woolly rhinoceros, cave lions and (mostly) mammoths disappear.'), 60, 80, true); }
    }
  }

  // ---------------- land bridges ----------------
  const BRIDGES = [
    { n:'Beringia', lat:65.5, lon:-168.5 }, { n:'Sunda (Sumatra–Borneo–Java)', lat:-2.5, lon:107.5 },
    { n:'Torres Strait (New Guinea–Australia)', lat:-10.5, lon:142.5 }, { n:'Bass Strait (Tasmania)', lat:-39.5, lon:146.5 },
    { n:'Doggerland (Britain–Europe)', lat:54.5, lon:2.5 }, { n:'Palk Strait (Sri Lanka)', lat:9.5, lon:79.5 },
    { n:'Taiwan Strait', lat:24.5, lon:119.5 }, { n:'Persian Gulf basin', lat:27.5, lon:50.5 },
  ];
  function cellAt(lat, lon) { const r = clamp(Math.floor(90 - lat), 0, GH - 1), c = ((Math.floor(lon + 180) % GW) + GW) % GW; return r * GW + c; }
  function checkBridges(silent) {
    const em = [], dr = [];
    for (const b of BRIDGES) {
      const c = cellAt(b.lat, b.lon);
      const now = !!W.land[c];
      if (S.bridges[b.n] === undefined) { S.bridges[b.n] = now; continue; }
      if (now !== S.bridges[b.n]) {
        S.bridges[b.n] = now;
        if (silent) continue;
        // told when a bridge first emerges, or near your lineage (~3000 km); a bridge flickering with small sea-level
        // wobbles is told once, and bridges changing together share one line
        const BL = S.bridgeLog = S.bridgeLog || {}, r = BL[b.n] || (BL[b.n] = {}), dir = now ? 'e' : 'd';
        const flicker = r.tt !== undefined && r.tt - S.t < 8000;
        r.tt = S.t;
        if (flicker || !(now && !r.e || bridgeNear(b))) continue;
        r[dir] = S.t;
        (now ? em : dr).push(b);
        if (now && bridgeNear(b)) S.ffStop = S.ffStop || T('A land bridge opens near your people: {bridge}', { bridge: T(b.n) });
      }
    }
    const m = Math.round(W.curSL), names = L => L.map(b => T(b.n)).join(T(', '));
    if (em.length) log('climate', em.length > 1 ? T('Land bridges emerge as sea level falls to {m} m: {list}.', { m, list: names(em) }) : T('Land bridge emerges: {bridge} as sea level falls to {m} m.', { bridge: T(em[0].n), m }), em[0].lat, em[0].lon, false, { iconId: 'event-land-bridge' });
    if (dr.length) log('climate', dr.length > 1 ? T('Sea level rises to {m} m, drowning {list}.', { m, list: names(dr) }) : T('{bridge} drowns as sea level rises to {m} m.', { bridge: T(dr[0].n), m }), dr[0].lat, dr[0].lon, false, { iconId: 'event-sea-rise' });
  }
  // is any people of the lineage you guide within ~3000 km of a land bridge?
  function bridgeNear(b) {
    const tr = deme(S.trackedId); if (!tr) return false;
    for (const d of S.demes) {
      if (!d.alive || d.lineage !== tr.lineage) continue;
      for (let q = RS[d.r0]; q < RS[d.r1 + 1]; q++) { const c = W.landIdx[q]; if (d.dens[c] > 0 && Math.abs(LAT[c] - b.lat) < 27 && W.gcDist(LAT[c], LON[c], b.lat, b.lon) < 3000) return true; }
    }
    return false;
  }
  // the first people to walk out onto a land bridge that has emerged since the game began: told once per bridge
  function bridgeWalks() {
    const BL = S.bridgeLog; if (!BL) return;
    for (const b of BRIDGES) {
      const r = BL[b.n]; if (!r || r.w !== undefined || !S.bridges[b.n]) continue;
      const c = cellAt(b.lat, b.lon);
      const d = S.demes.find(x => x.alive && x.dens[c] > 0); if (!d) continue;
      r.w = S.t;
      log('migration', T('{name} walk out onto the {bridge} land bridge.', { name: d.name, bridge: T(b.n) }), b.lat, b.lon, isPl(d), null, d);
    }
  }

  // ---------------- scripted events ----------------
  function scriptedEvents(st) {
    for (const e of Climate.EVENTS) {
      if (S.firedEvents.has(e.id)) continue;
      if (S.t <= e.start) {
        S.firedEvents.add(e.id);
        const volcanic = e.id === 'toba' || e.id === 'ci';
      const iconId = volcanic ? 'event-volcano' : e.id === 'bottleneck' ? 'event-bottleneck' : e.dT < 0 || e.id === 'lgm' ? 'event-glacial' : e.dT > 0 || ['eemian','mis11','holo'].includes(e.id) ? 'event-warm' : e.arid ? 'event-climate-strain' : 'event-climate';
      if (S.t >= e.end - 20000 || e.start - S.t < 5000) log('climate', T('{name}. {text}', { name: e.name, text: e.text }), e.lat, e.lon, ['toba', 'bottleneck', 'yd', 'lgm', 'eemian', 'ci', 'holo'].includes(e.id), volcanic ? { iconId, crisis: 'Volcanic eruption' } : { iconId });
      }
    }
    const gs = st.green > 0.5;
    if (S.greenOn === undefined) S.greenOn = gs;
    if (gs !== S.greenOn) {
      S.greenOn = gs;
      log('climate', gs ? T('Green Sahara: a strong monsoon turns the Sahara and Arabia into grassland and lakes — corridors out of Africa open.') : T('The Sahara dries again, closing the green corridors.'), 22, 15, false, { iconId: gs ? 'event-green-sahara' : 'event-sahara-dries' });
    }
  }

  // ---------------- population structure ----------------
  function components(d) {
    const lab = S.lab, q = S.queue, n = d.dens;
    const q0 = RS[d.r0], q1 = RS[d.r1 + 1];
    for (let i = q0; i < q1; i++) lab[W.landIdx[i]] = -1;
    const comps = [];
    const sr = seaRange(d) * 0.75;
    for (let i = q0; i < q1; i++) {
      const s = W.landIdx[i];
      if (n[s] <= 2 || lab[s] !== -1) continue;
      const id = comps.length; let h = 0, t = 0, pop = 0;
      q[t++] = s; lab[s] = id;
      const cells = [];
      while (h < t) {
        const c = q[h++]; cells.push(c); pop += n[c];
        for (let m = 0; m < 8; m++) {
          const j = NB[c * 8 + m]; if (j < 0) break;
          if (n[j] > 2 && lab[j] === -1) { lab[j] = id; q[t++] = j; }
        }
        if (COAST[c]) for (let s2 = W.seaStart[c]; s2 < W.seaStart[c + 1]; s2++) {
          if (W.seaDist[s2] > sr) continue;
          const j = W.seaTo[s2];
          if (n[j] > 2 && lab[j] === -1) { lab[j] = id; q[t++] = j; }
        }
      }
      comps.push({ cells, pop });
    }
    for (let i = q0; i < q1; i++) { const c = W.landIdx[i]; if (lab[c] === -1) lab[c] = -2; }
    return comps;
  }
  // ---------------- ecotypes ----------------
  function ecoPop(d, E) {
    let p = 0;
    for (let q = RS[d.r0]; q < RS[d.r1 + 1]; q++) { const c = W.landIdx[q], v = d.dens[c]; if (v > 0 && E.test(c)) p += v; }
    return p;
  }
  // the largest contiguous block of the deme's cells in the ecotype's habitat
  function ecoBlock(d, E) {
    const lab = S.lab, q = S.queue, n = d.dens, q0 = RS[d.r0], q1 = RS[d.r1 + 1];
    for (let i = q0; i < q1; i++) lab[W.landIdx[i]] = -1;
    let best = { cells: [], pop: 0 }, id = 0;
    for (let i = q0; i < q1; i++) {
      const s = W.landIdx[i];
      if (n[s] <= 2 || lab[s] !== -1 || !E.test(s)) continue;
      let h = 0, t = 0, pop = 0; const cells = [];
      q[t++] = s; lab[s] = id;
      while (h < t) {
        const c = q[h++]; cells.push(c); pop += n[c];
        for (let m = 0; m < 8; m++) { const j = NB[c * 8 + m]; if (j < 0) break; if (n[j] > 2 && lab[j] === -1 && E.test(j)) { lab[j] = id; q[t++] = j; } }
      }
      if (pop > best.pop) best = { cells, pop };
      id++;
    }
    for (let i = q0; i < q1; i++) { const c = W.landIdx[i]; if (lab[c] === -1) lab[c] = -2; }
    return best;
  }
  // highlanders bud off as their own ecotype; a whole people living in the heights becomes one; an ecotype that has
  // mostly left its habitat blends back into the general population. Returns true when a split happened.
  function ecotypeSplit(d) {
    if (d.total < 1000) return false;
    const recent = d.ecoT !== undefined && d.ecoT - S.t < 30000;
    for (const key in ECOTYPES) {
      const E = ECOTYPES[key];
      if (d.ecotype === key) {
        if (!recent && ecoPop(d, E) < E.dropShare * d.total) { delete d.ecotype; d.ecoT = S.t; nameDeme(d); }
        return false;
      }
      if (d.ecotype || recent) continue;
      const pop = ecoPop(d, E);
      if (pop < E.minPop || pop < E.minShare * d.total) continue;
      if (pop >= E.tagShare * d.total) {
        d.ecotype = key; d.ecoT = S.t; nameDeme(d);
        if (d.id === S.trackedId) log('genetic', T(E.msgTag, { name: d.name }), d.lat, d.lon, false, E.ic);
        return false;
      }
      const blk = ecoBlock(d, E);
      if (blk.pop < E.minPop || blk.pop < E.minShare * d.total) continue;
      const ch = splitOff(d, blk.cells, 'ecotype');
      if (!ch) return false;
      ch.ecotype = key; ch.ecoT = d.ecoT = S.t; ch.splitT = d.splitT = S.t;
      nameDeme(ch); nameDeme(d);
      setD(ch.id, d.id, getD(ch.id, d.id) + 0.03); // divergent selection on the founders
      if (d.id === S.trackedId || rnd() < 0.2)
        log('genetic', T(E.msgSplit, { child: ch.name, parent: d.name, n: fmtN(ch.total) })
          + (d.id === S.trackedId ? ' ' + T('You can follow them instead (Overview) for {n} years.', { n: BRANCH_WINDOW.toLocaleString() }) : ''), ch.lat, ch.lon, d.id === S.trackedId, E.ic);
      offerBranch(d, ch, 'ecotype');
      return true;
    }
    return false;
  }
  // ---------------- choosing which branch to follow ----------------
  // a split or hybrid involving the player's people opens a window in which they may follow the new branch instead:
  // a choice of viewpoint, not an order
  // the traits the player bought (net, d.bought) whose selection now favours the new branch more than the old one: the
  // branch's land is where the investment pays (a highland split after buying altitude adaptation). Keys, strongest first.
  function investIn(parent, child) {
    const B = parent.bought; if (!B) return [];
    if (parent.kDirty) computeK(parent);
    if (child.kDirty) computeK(child);
    const op = Object.assign({}, optima(parent)), oc = optima(child), out = [];
    for (const k in B) {
      if (!B[k] || op[k] === undefined || oc[k] === undefined || !TRAITS[k]) continue;
      const g = Math.sign(B[k]) * (oc[k] - op[k]) / (TRAITS[k].max - TRAITS[k].min);
      if (g > 0.08) out.push([k, g]);
    }
    return out.sort((x, y) => y[1] - x[1]).map(x => x[0]);
  }
  function offerBranch(parent, child, why) {
    if (!parent || !child || !child.alive || parent.id !== S.trackedId) return;
    const o = { id: child.id, why, t: S.t };
    if (why === 'ecotype' || why === 'isolate' || why === 'region') {
      const inv = investIn(parent, child);
      if (inv.length) o.inv = inv;
      if (child.total > parent.total) o.big = true;
    }
    (parent.branches = parent.branches || []).push(o);
    S.ffStop = S.ffStop || T('A branch of your people can be followed');
    emit('branch', { parent, child, why });
    // a split that takes away what the player invested in, or most of their people: ask (ui.js), never switch silently
    if (o.inv || o.big) setTimeout(() => { if (child.alive && parent.alive && S.trackedId === parent.id) emit('branchAsk', { parent, child, why, inv: o.inv || [], big: !!o.big }); }, 0);
  }
  function branchOffers(d) {
    if (!d || !d.branches || !d.branches.length) return [];
    d.branches = d.branches.filter(o => { const x = deme(o.id); return x && x.alive && o.t - S.t < BRANCH_WINDOW; });
    return d.branches.map(o => ({ d: deme(o.id), why: o.why, left: BRANCH_WINDOW - (o.t - S.t), inv: o.inv || [], big: !!o.big }));
  }
  function followBranch(id) {
    const cur = deme(S.trackedId);
    if (!cur) return false;
    const o = branchOffers(cur).find(x => x.d.id === id);
    if (!o) return false;
    const nd = o.d, rec = cur.branches.find(x => x.id === id);
    cur.branches = cur.branches.filter(x => x !== rec);
    (nd.branches = nd.branches || []).push({ id: cur.id, why: 'back', t: rec.t }); // the way back stays open for the same window
    nd.EP += cur.EP; cur.EP = 0; // banked evolution points follow the player
    nd.policy = Object.assign({}, cur.policy);
    if (cur.bought) nd.bought = Object.assign({}, cur.bought);
    track(nd.id); nameDeme(cur); nameDeme(nd); /* the people you leave now go by their own name; the ones you join keep theirs */
    log('genetic', T('You now follow {name}. {old} go their own way.', { name: nd.name, old: cur.name }), nd.lat, nd.lon, false);
    return true;
  }
  function splitOff(parent, cells, why) {
    if (alive().length >= demeCap(parent)) return null;
    const L = lin(parent.lineage);
    let rc = new Array(18).fill(0);
    for (const c of cells) rc[REG[c]] += parent.dens[c];
    const region = rc.indexOf(Math.max(...rc));
    const child = makeDeme(L, region, parent.traits, [], parent);
    child.techs = new Culture(parent.techs); child.runup = parent.runup || 0; child.alleles = Object.assign({}, parent.alleles); child.alleleSrc = Object.assign({}, parent.alleleSrc);
    child.hist = (parent.hist || []).slice(); child.sHist = (parent.sHist || []).slice(); child.social = parent.social; child.seen = Object.assign({}, parent.seen); child.dom = new Set(parent.dom); child.domLv = Object.assign({}, parent.domLv); child.contacts = parent.contacts || 0;
    child.anc = Object.assign({}, parent.anc); child.load = parent.load; introCopy(child, parent);
    if (typeof Disease !== 'undefined') child.dis = Disease.inherit(parent); /*disease:split*/
    if (TB()) Taboos.inherit(child, parent); /*taboos:inherit*/
    uniCopy(child, parent); child.splitFrom = parent.id; child.kinT = S.t; inheritPl(child, parent);
    child.EP = 0; child.CP = parent.CP * 0.3; child.techT = Object.assign({}, parent.techT); child.know = parent.know || 0; child.lost = lostCopy(parent);
    if (parent.bought) child.bought = Object.assign({}, parent.bought); /* both branches carry what the player bought */
    if (S.structStats) S.structStats.splits++;
    child.policy = { disperse: 1, openness: 1 };
    child.ai = Object.assign({}, parent.ai);
    let pop = 0, mr0 = GH, mr1 = 0;
    for (const c of cells) {
      child.dens[c] = parent.dens[c]; child.res[c] = parent.res[c]; pop += parent.dens[c]; parent.dens[c] = 0;
      const r = (c / GW) | 0; mr0 = Math.min(mr0, r); mr1 = Math.max(mr1, r);
    }
    child.total = pop; parent.total -= pop;
    mhcFounder(child, Ne(child)); /* founder effect on HLA diversity, by the effective number of founders */
    if (!child.mhcFnd && parent.mhcFnd) child.mhcFnd = Object.assign({}, parent.mhcFnd); /* an older bottleneck is remembered */
    child.r0 = Math.max(0, mr0 - 2); child.r1 = Math.min(GH - 1, mr1 + 2);
    { let sl = 0, sx = 0, sy = 0; for (const c of cells) { const v = child.dens[c], lr = LON[c] * Math.PI / 180; sl += v * LAT[c]; sx += v * Math.cos(lr); sy += v * Math.sin(lr); }
      if (pop > 0) { child.lat = sl / pop; child.lon = Math.atan2(sy, sx) * 180 / Math.PI; } }
    nameDeme(child); /* named where it lives (and given its own short name) before the chronicle mentions it */
    const founder = why === 'isolate' ? 0.25 * 1000 / (pop + 1000) : 0.02; // founder-effect drift, in D units: it adds to F, not to incompatibility
    copyRow(child, parent, 0, founder / F_D);
    child.kDirty = true; parent.kDirty = true; child.splitT = S.t;
    if (why !== 'ecotype' && parent.ecotype) { child.ecotype = parent.ecotype; child.ecoT = parent.ecoT; nameDeme(child); } // highlanders' offshoots stay highlanders
    computeK(child);
    if (why === 'isolate' && pop > 1500 && (parent.id === S.trackedId || rnd() < 0.15))
      log('genetic', founder > 0.1 ? T('Founder population: {child} become isolated from {parent} (founder-effect drift).', { child: child.name, parent: parent.name }) : T('Founder population: {child} become isolated from {parent}.', { child: child.name, parent: parent.name }), child.lat, child.lon, false);
    if (why === 'region' && parent.id === S.trackedId && pop > 800)
      log('genetic', T('Your people branch: {child} in {region} now form a population of their own. You can follow them instead (Overview) for {n} years.', { child: child.name, region: W.REGIONS[child.region], n: BRANCH_WINDOW.toLocaleString() }), child.lat, child.lon, false);
    if (why !== 'ecotype') offerBranch(parent, child, why); // ecotype splits offer once the child is tagged (structure)
    return child;
  }
  function touching(a, b) {
    const r0 = Math.max(a.r0, b.r0), r1 = Math.min(a.r1, b.r1);
    if (r0 > r1) return false;
    for (let q = RS[r0]; q < RS[r1 + 1]; q++) {
      const c = W.landIdx[q];
      if (a.dens[c] > 2 && b.dens[c] > 2) return true;
      if (a.dens[c] > 2) for (let m = 0; m < 8; m++) { const j = NB[c * 8 + m]; if (j < 0) break; if (b.dens[j] > 2) return true; }
    }
    return false;
  }
  // Historical populations can merge when at least half their settlement distributions
  // overlap. Normalize each separately: a large diaspora can outnumber its hosts
  // while most of its own people still live in another homeland.
  function sharedSettlement(a, b) {
    if (!(a.total > 0 && b.total > 0)) return false;
    const fractionA = 1 / a.total, fractionB = 1 / b.total;
    const end = RS[Math.min(a.r1, b.r1) + 1];
    let shared = 0;
    for (let q = RS[Math.max(a.r0, b.r0)]; q < end; q++) {
      const c = W.landIdx[q];
      shared += Math.min(a.dens[c] * fractionA, b.dens[c] * fractionB);
      if (shared >= 0.5) return true;
    }
    return false;
  }
  /* a people that keeps to itself (Openness ≤ MERGE_OPEN) and whose traits stay clearly apart from a neighbour's (MERGE_GAP steps
     or more on any trait that matters to either) is a distinct people: the two live side by side and still exchange a few genes
     (contactPair), but are not folded into one group. Peoples at the default Openness (all AI peoples) merge as before */
  const MERGE_GAP = 3, MERGE_OPEN = 0.5;
  function traitsApart(a, b) {
    for (const k of TRAIT_KEYS) if (Math.abs(a.traits[k] - b.traits[k]) >= MERGE_GAP * TRAITS[k].step && (Bio.rel(a, k) || Bio.rel(b, k))) return true;
    return false;
  }
  /* when peoples merge, the absorber's mating system usually stays, but the absorbed people's wins if it suits the merged
     people (their blended traits) clearly better: by 0.35 in fit when the newcomers are few, by any margin at half and half.
     The people you guide keep the system you chose, and yours is not pressed on strangers who merge with you. */
  function mergeSocial(a, b, w) {
    if (a.social === b.social || a.id === S.trackedId || b.id === S.trackedId) return;
    const gain = Bio.socialFit(a, b.social).fit - Bio.socialFit(a, a.social).fit;
    if (gain <= 0.35 * Math.max(0, 1 - 2 * w)) return;
    a.social = b.social; a.socialT = S.t;
  }
  function mergeInto(a, b) {
    if (!sameClade(a,b)) return; // b absorbed into a
    b.absorbD = b.total >= 2000 ? gdist(a.id, b.id) : 0; // how distinct the absorbed people were (ghost detection, livesOn); a remnant band folded in is just a merger
    const ta = a.total, tb = b.total, w = tb / Math.max(1, ta + tb);
    for (let c = 0; c < N; c++) if (b.dens[c] > 0) { a.res[c] = Math.max(a.res[c], b.res[c]); a.dens[c] += b.dens[c]; b.dens[c] = 0; }
    for (const k of TRAIT_KEYS) a.traits[k] = k === 'mhc' ? mhcUnion(a.traits[k], b.traits[k], w) : a.traits[k] * (1 - w) + b.traits[k] * w;
    inheritSkills(a, b, Math.min(1, w * 2));
    for (const k in b.alleles) a.alleles[k] = (a.alleles[k] || 0) * (1 - w) + b.alleles[k] * w;
    for (const k of b.dom) a.dom.add(k);
    a.domLv = mergeLv(a.domLv, b.domLv);
    a.domVer = (a.domVer || 0) + 1;
    if (TB()) Taboos.absorb(a, b, w); /*taboos:absorb*/ // the more prosocial customs gain ground
    Object.assign(a.seen, b.seen);
    for (const k in b.anc) if (!(k in a.anc)) a.anc[k] = 0;
    for (const k in a.anc) a.anc[k] = a.anc[k] * (1 - w) + (b.anc[k] || 0) * w;
    uniCopy(a, b, w); introCopy(a, b, w);
    a.load = a.load * (1 - w) + b.load * w;
    blendRow(a, b, w);
    a.r0 = Math.min(a.r0, b.r0); a.r1 = Math.max(a.r1, b.r1);
    a.total = ta + tb; a.kDirty = true;
    mergeSocial(a, b, w);
    a.EP += b.id === S.trackedId ? b.EP : 0; a.CP = Math.max(a.CP, b.CP);
    b.alive = false; b.died = S.t; b.total = 0; b.mergedInto = a.id;
    const wasTracked = b.id === S.trackedId;
    if (a.pl && !b.pl) a.archeSt = [...new Set([...(a.archeSt || []), ...(b.arche || [])])]; /* destinies do not pass over from absorbed strangers */
    if (a.id === S.trackedId && tb > 0.1 * ta) log('genetic', T('{name} join your population; you still guide the combined group.', { name: b.name }), a.lat, a.lon, false);
    if (wasTracked) { markPl(a); S.trackedId = a.id; a.policy = b.policy; if (b.bought) a.bought = Object.assign({}, b.bought); if (b.nameFix) a.nameFix = b.nameFix; if (b.customName && !a.customName) { a.customName = b.customName; a.customColor = a.customColor || b.customColor; } nameDeme(a); a.branches = (a.branches || []).concat(b.branches || []).filter(o => o.id !== a.id); log('genetic', T('Your population merges with {name}; you now guide the combined group.', { name: a.name }), a.lat, a.lon, true); emit('tracked'); }
    retire(b);
  }
  function dominantRegion(d) {
    const rc = new Float64Array(18);
    for (let q = RS[d.r0]; q < RS[d.r1 + 1]; q++) { const c = W.landIdx[q]; if (d.dens[c] > 0) rc[REG[c]] += d.dens[c]; }
    let best = 0; for (let r = 1; r < 18; r++) if (rc[r] > rc[best]) best = r;
    return { best, rc };
  }

  function maritimeFlow(dt) {
    const A = alive();
    for (const a of A) {
      if (seaCap(a) < 2) continue;
      const near = new Map(), sr = seaRange(a), an = a.dens; // the range is fixed while a's coast is scanned
      for (let q = RS[a.r0]; q < RS[a.r1 + 1]; q++) {
        const c = W.landIdx[q]; if (an[c] < 5 || !COAST[c]) continue;
        for (let s2 = W.seaStart[c]; s2 < W.seaStart[c + 1]; s2++) {
          if (W.seaDist[s2] > sr) continue;
          const j = W.seaTo[s2]; if (!(an[j] < 1)) continue;
          for (const b of A) if (b !== a && b.dens[j] > 5) near.set(b, (near.get(b) || 0) + Math.min(an[c], b.dens[j]) * 0.02);
        }
      }
      const tradeF = 1 + 2 * a.techs.level('seatrade');
      for (const [b, o] of near) contactPair(a, b, Math.min(o * tradeF, 400), dt);
    }
  }
  // ---------------- cities, monuments & polities ----------------
  function addPlace(type, d, c, name, text) {
    const p = { type, name, lat: W.lat[c], lon: W.lon[c], c, t: S.t, deme: d.id, lineage: d.lineage, ruined: false };
    S.places.push(p);
    emit('place', p);
    if (text) log('civilization', text, p.lat, p.lon, true, type === 'monument' ? '🗿' : type === 'capital' ? '👑' : '🏛');
    return p;
  }
  // A town needs a surplus from the land around it: no towns on ice or in polar and tundra cold (mean annual
  // temperature below about -6 °C, the cold edge of pre-industrial farming and herding towns such as Yakutsk).
  // Hunting camps can still live there; they just never grow into towns.
  function townSite(d, c, residents = d.dens[c]) {
    if (!W.land[c] || W.ice[c] || W.T[c] <= -6 || residents < 1500) return false;
    const density = residents / W.area[c], way = lifewayAt(d, c);
    if (has(d, 'industry')) return density >= 1;
    if (way === 1) return density >= 3 && has(d, 'storage');
    return (way === 2 || way === 3 || way === 5) && density >= 1;
  }
  function densest(d, avoid) {
    let best = -1, bv = 0;
    for (let q = RS[d.r0]; q < RS[d.r1 + 1]; q++) {
      const c = W.landIdx[q], v = d.dens[c] / W.area[c];
      if (v <= bv) continue;
      if (avoid && !townSite(d, c)) continue;
      if (avoid && S.places.some(p => !p.ruined && Math.abs(W.lat[p.c] - W.lat[c]) < 3 && Math.abs(W.lon[p.c] - W.lon[c]) < 3 / Math.max(0.3, W.cosLat[c]))) continue;
      bv = v; best = c;
    }
    return best;
  }
  const MON_TYPES = { 6:'stone circle', 5:'temple mound', 3:'great tumulus', 1:'stone enclosure', 9:'great stupa-mound', 10:'ritual platform', 14:'stepped pyramid', 15:'platform mound', 4:'cairn field', 7:'kurgan field', 8:'megalith row' };
  function civTick() {
    for (const d of alive()) {
      const L = lin(d.lineage);
      const R = W.region[densest(d) >= 0 ? densest(d) : 0];
      if (d.techs.level('protocities') >= 0.5) {
        const mine = S.places.filter(p => p.deme === d.id && !p.ruined && (p.type === 'city' || p.type === 'capital')).length;
        const want = Math.min(10, 1 + Math.floor(d.total / (d.techs.has('states') ? 1.5e6 : 4e6)));
        if (mine < want) {
          const c = densest(d, true);
          if (c >= 0 && d.dens[c] / W.area[c] > 2) {
            const nm = uniquePlace(W.region[c], d);
            const firstCity = !S.places.some(p => p.type === 'city' || p.type === 'capital');
            const isCap = d.techs.has('states') && !S.places.some(p => p.deme === d.id && p.type === 'capital');
            const cv = { town: PN(nm), name: d.name };
            addPlace(isCap ? 'capital' : 'city', d, c, nm, isCap ? T('City-state: {town} becomes the seat of kings among {name}.', cv) : (firstCity || d.id === S.trackedId) ? (firstCity ? T('The first town in the world: {town} grows among {name}.', cv) : T('A new town: {town} grows among {name}.', cv)) : null);
          }
        }
      }
      if (d.techs.level('writing') >= 0.5 && !d.wrote) { d.wrote = true; const first = !S.demes.some(x => x !== d && x.wrote); if (first || d.id === S.trackedId) log('civilization', first ? T('Writing is invented by {name}: records, laws and literature begin.', { name: d.name }) : T('Writing reaches {name}: records, laws and literature begin.', { name: d.name }), d.lat, d.lon, first, '📜'); }
      if (d.techs.level('empire') >= 0.5 && !d.empireName && d.total > 2e6) {
        const cap = S.places.find(p => p.deme === d.id && p.type === 'capital');
        d.empireName = T('{name} Empire', { name: PN(cap ? cap.name : uniquePlace(d.region, d)) }); // display only (never compared)
        log('civilization', T('The {empire} unites {n} people across {region}.', { empire: d.empireName, n: fmtN(d.total), region: W.REGIONS[d.region] }), d.lat, d.lon, true, '🦅');
      }
    }
    // ruins: places whose surroundings emptied
    for (const p of S.places) if (!p.ruined) {
      let n = 0; for (const d of alive()) n += d.dens[p.c] || 0;
      const town = p.type === 'city' || p.type === 'capital', owner = town && deme(p.deme);
      const unfed = town && owner && owner.alive && owner.techs.level('agriculture') < 0.25 && !stableClimate(); // towns are fed by fields: when the ice returns and farming fails, they empty
      if (n < 30 * W.area[p.c] / 1e4 || unfed) { p.ruined = true; if (p.type !== 'monument') log('civilization', T('{place} is abandoned and falls into ruin.', { place: PN(p.name) }), p.lat, p.lon, false, '🏚'); }
    }
  }
  const fmtN = n => (isZh() && I18n.num) ? I18n.num(n) : n >= 1e6 ? T('{n} million', { n: (n / 1e6).toFixed(1) }) : n >= 1000 ? T('{n} thousand', { n: Math.round(n / 1000) }) : String(Math.round(n));
  function structure() {
    for (const d of alive()) if (d.trade) for (const t of d.trade) { const T = deme(t.target); if (T && T.alive && d.id < T.id) contactPair(d, T, 25, S.t > 60000 ? 2000 : 800); }
    hybridZones();
    maritimeFlow(S.t > 60000 ? 2000 : 800);
    // deaths
    for (const d of S.demes) {
      if (!d.alive) continue;
      if (d.total < (d.env.island ? 6 : 15)) killDeme(d);
    }
    // splits (AI peoples stop at MAX_DEMES; the player's people may use PL_RESERVE more slots)
    const SS = S.structStats || (S.structStats = { splits: 0, merges: 0, forced: 0, noMate: 0 });
    for (const d of alive()) {
      const nA = alive().length;
      if (marine(d)) continue;
      if (!S.mode.manyKinds && nA >= humanDemeCap() + PL_RESERVE) break;
      if (nA >= demeCap(d)) continue;
      const comps = components(d);
      if (comps.length > 1) {
        comps.sort((a, b) => b.pop - a.pop);
        for (let i = 1; i < comps.length; i++) {
          const cp = comps[i];
          if (cp.pop >= (modeOn('thunderdome') ? Math.max(250, 0.03 * d.total) : Math.max(400, 0.05 * d.total))) splitOff(d, cp.cells, 'isolate');
        }
      }
      // regional structure: split along macro-regions
      const { best, rc } = dominantRegion(d);
      d.region = best; nameDeme(d);
      if (ecotypeSplit(d)) continue;
      if (d.splitT !== undefined && d.splitT - S.t < splitCool()) continue;
      if (d.mergeT !== undefined && d.mergeT - S.t < splitCool()) continue; /* just re-joined across a regional border: no instant re-split */
      let r2 = -1, v2 = 0;
      for (let r = 0; r < 18; r++) if (r !== best && rc[r] > v2) { v2 = rc[r]; r2 = r; }
      if (r2 >= 0 && (v2 > regionSplitShare(d) * d.total || v2 > 2e6) && v2 > 800) {
        const cells = [];
        for (let q = RS[d.r0]; q < RS[d.r1 + 1]; q++) { const c = W.landIdx[q]; if (d.dens[c] > 0 && REG[c] === r2) cells.push(c); }
        const ch = splitOff(d, cells, 'region');
        if (ch) { ch.splitT = S.t; d.splitT = S.t; }
      }
    }
    // merges: same lineage, same region, genetically close. When the world gets crowded with populations, AI peoples
    // (not the player's) also re-join across a regional border they touch, a little more readily: regional branches
    // that never became distinct are folded back, so the chronicle is not full of near-identical groups.
    const A = alive();
    const crowded = A.length >= MERGE_CROWD;
    const historical = SCENARIOS[S.scenario]?.hist;
    for (let i = 0; i < A.length; i++) for (let j = i + 1; j < A.length; j++) {
      const a = A[i], b = A[j];
      if (!a.alive || !b.alive || a.lineage !== b.lineage) continue;
      const loose = crowded && !isGuided(a) && !isGuided(b);
      if (a.region !== b.region && !loose) continue;
      if (gdist(a.id, b.id) > (loose ? 0.9 : 0.6)) continue;
      if ((a.ecotype || '') !== (b.ecotype || '') || nicheOverlap(a, b) < NICHE_LOW) continue; // different ecotypes / partitioned niches stay apart
      const rs = loose ? 12000 : 20000;
      if ((a.splitT !== undefined && a.splitT - S.t < rs) || (b.splitT !== undefined && b.splitT - S.t < rs)) continue;
      if (Math.min(a.policy.openness, b.policy.openness) <= MERGE_OPEN && traitsApart(a, b)) continue;
      if (!(historical ? sharedSettlement(a, b) : touching(a, b))) continue;
      const cross = a.region !== b.region;
      /* the larger group absorbs the smaller, except that the people you guide always stays the group you guide (its name, policies
         and investments; the traits still blend by numbers) — but it is not merged with a larger stranger either way: folding into
         one would end it, and absorbing one would make a whole people yours at a stroke */
      const larger = b.total > a.total ? b : a, smaller = larger === a ? b : a;
      if (isGuided(smaller) && !larger.pl) continue;
      const big = a.id === S.trackedId ? a : b.id === S.trackedId ? b : larger;
      if (big === b) mergeInto(b, a); else mergeInto(a, b);
      if (cross) big.mergeT = S.t;
      SS.merges++;
    }
    // forced merges if too many demes: the smallest population (not the one you guide) that has a relative to join (a lone
    // people, such as the only naledi or the hobbits of Flores, has none: skip it and try the next, rather than stopping all
    // merging). The larger of the two absorbs the smaller, so the merged people keeps the majority's identity (d.pl included).
    // isolates (no relative closer than ISO_D, well on the way to becoming a lineage of their own) are spared while any
    // other people can be folded in: merging them would erase exactly the divergence that speciation needs
    let AA = alive();
    const noMate = new Set(), ISO_D = SPLIT_D / 2;
    for (let spare = true; AA.length > humanDemeCap() + (S.mode.manyKinds ? 65 : 0) - 4;) {
      const cand = AA.filter(x => !noMate.has(x.id) && !isGuided(x)).sort((x, y) => x.total - y.total);
      if (!cand.length) { if (spare) { spare = false; noMate.clear(); continue; } break; }
      const s = cand[0];
      const ecoD = x => (x.ecotype || '') !== (s.ecotype || '') ? 10 : 0; // same ecotype first
      const mate = AA.filter(x => x !== s && x.lineage === s.lineage && (!historical || sharedSettlement(s, x)))
        .sort((x, y) => ecoD(x) + gdist(s.id, x.id) - ecoD(y) - gdist(s.id, y.id))[0];
      if (!mate) { noMate.add(s.id); SS.noMate++; continue; }
      if (spare && getD(s.id, mate.id) > ISO_D && !AA.some(x => x !== s && x.lineage === s.lineage && getD(s.id, x.id) <= ISO_D)) { noMate.add(s.id); SS.spared = (SS.spared || 0) + 1; continue; }
      if (mate.total >= s.total || isGuided(mate)) mergeInto(mate, s); else mergeInto(s, mate);
      AA = alive(); SS.forced++;
    }
    lineageClusters();
    assimilation();
    lineageDeaths();
    ghostTick();
  }
  function killDeme(d) {
    d.alive = false; d.died = S.t; d.total = 0;
    if (d.id === S.trackedId) emit('trackedDied', d);
    retire(d);
  }
  // free the big per-cell arrays of a dead deme and its divergence entries
  function retire(d) {
    d.dens = d.K = d.res = null;
    if (d.dnaH > 0) { const R = reichState(), H = R.dnaH || (R.dnaH = {}); H[d.id] = Math.round(d.dnaH * 1000) / 1000; const ks = Object.keys(H); if (ks.length > 400) for (const k of ks.slice(0, ks.length - 400)) delete H[k]; } // the dead's remains can still be sampled
    const pre = d.id + ',', post = ',' + d.id;
    for (const M of [S.D, S.F]) for (const k of [...M.keys()]) if (k.startsWith(pre) || k.endsWith(post)) M.delete(k);
    // keep only a light record of recent dead demes
    if (S.demes.length > 160) S.demes = S.demes.filter(x => x.alive || (x.died !== null && x.died - S.t < 50000));
  }
  function lineageClusters() {
    for (const L of S.lineages) {
      if (L.died !== null) continue;
      const ds = alive().filter(d => d.lineage === L.id);
      if (ds.length < 2) continue;
      /* average-linkage clusters at SPLIT_D, weighted by headcount: groups are one lineage while their people are on average
         less than SPLIT_D apart. Single linkage let a chain of intermediate peoples hold a whole continent together however
         distinct its ends had become (a 1 Ma erectus range from Africa to Java never split), so only total isolation counted. */
      const wt = d => Math.max(1, d.total);
      let gl = ds.map(d => [d]);
      const meanD = (g, h) => { let s = 0, w = 0; for (const x of g) for (const y of h) { const v = wt(x) * wt(y); s += v * getD(x.id, y.id); w += v; } return w ? s / w : 0; };
      for (;;) {
        let bi = -1, bj = -1, bd = SPLIT_D;
        for (let i = 0; i < gl.length; i++) for (let j = i + 1; j < gl.length; j++) { const m = meanD(gl[i], gl[j]); if (m < bd) { bd = m; bi = i; bj = j; } }
        if (bi < 0) break;
        gl[bi] = gl[bi].concat(gl[bj]); gl.splice(bj, 1);
      }
      if (gl.length < 2) continue;
      gl.sort((a, b) => b.reduce((s, d) => s + d.total, 0) - a.reduce((s, d) => s + d.total, 0));
      for (let g = 1; g < gl.length; g++) {
        const grp = gl[g];
        const big = grp.reduce((a, b) => a.total > b.total ? a : b);
        const NL = newLineage(L.name, L.common, L, big.region);
        NL.rank = L.rank;
        // when the groups actually parted: on average the two sides have been diverging for D·100 kyr (D grows at a steady
        // rate), so the split is that much older than the moment it is recognised
        let dMin = meanD(grp, ds.filter(y => !grp.includes(y)));
        if (!(dMin > 0)) dMin = SPLIT_D;
        NL.sepT = S.t + dMin * 100000;
        if (big.hybridOf && big.hybridT !== undefined) NL.sepT = Math.max(S.t, big.hybridT); // a hybrid lineage dates from its founding mixture, not from its parents' split
        for (const d of grp) {
          d.lineage = NL.id;
          d.anc[NL.id] = (d.anc[NL.id] || 0) + (d.anc[L.id] || 0); delete d.anc[L.id];
          uniInit(d); for (const v of [d.ancY, d.ancMt]) if (v[L.id] !== undefined) { v[NL.id] = (v[NL.id] || 0) + v[L.id]; delete v[L.id]; }
        }
        // hybrid speciation: a split-off group with substantial ancestry from a second lineage has two parents
        let p2 = null, p2v = 0;
        for (const k in big.anc) if (+k !== NL.id && +k !== L.id && big.anc[k] > p2v) { p2v = big.anc[k]; p2 = +k; }
        if (big.hybridOf && p2v < 0.2) { const o = big.hybridOf.find(x => x !== L.id); if (o) { p2 = o; p2v = 0.2; } }
        if (p2 !== null && p2v >= 0.2 && lin(p2)) {
          const L2 = lin(p2);
          NL.parent2 = p2; NL.hybrid = true; NL.lockName = true;
          const used = new Set(S.lineages.map(l => l.common));
          NL.common = hybridCommon(NL, used);
          const baseNm = n => n.split(' × ')[0].replace(/ \(.*\)$/, '');
          NL.name = baseNm(L.name) + ' × ' + baseNm(L2.name).replace(/^H\. /, '');
          NL.rank = Math.max(L.rank, L2.rank);
        } else {
        const nm = suggestName(NL, true);
        NL.name = nm.name; NL.common = nm.common; NL.rank = Math.max(NL.rank, nm.rank);
        }
        for (const d of grp) nameDeme(d);
        const pn = suggestName(L);
        if (pn.name.replace(/ (.*)$/, '') !== L.name.replace(/ (.*)$/, '') && pn.rank >= L.rank && !/sapiens|neanderthal/.test(L.name)) { L.name = pn.name; L.common = pn.common; L.rank = pn.rank; for (const d of alive()) if (d.lineage === L.id) nameDeme(d); }
        if (NL.hybrid) log('speciation', T('Hybrid speciation: {common} ({sci}) — born of {a} and {b} — are now a lineage in their own right, distinct from both parents ({pct}% {b} ancestry).', { common: linC(NL), sci: linN(NL), a: linC(L), b: linC(lin(NL.parent2)), pct: Math.round(p2v * 100) }), big.lat, big.lon, true, '🧬');
        else log('speciation', T('Lineage split: {common} ({sci}) in {region} have become genetically distinct from {parent} after ~{kyr} kyr of separation.', { common: linC(NL), sci: linN(NL), region: W.REGIONS[big.region], parent: linC(L), kyr: Math.round(dMin * 100) }), big.lat, big.lon, true);
        { const me = grp.find(d => d.id === S.trackedId); if (me) { log('speciation', T('Your people {name} now belong to the new lineage {common}, no longer {parent}.', { name: me.name, common: linC(NL), parent: linC(L) }), me.lat, me.lon, true); emit('tracked'); } }
        emit('lineage');
      }
    }
  }
  function assimilation() {
    for (const d of alive()) {
      const own = d.anc[d.lineage] || 0;
      let best = null, bv = own;
      for (const k in d.anc) if (+k !== d.lineage && d.anc[k] > bv) { bv = d.anc[k]; best = +k; }
      if (d.hybridT !== undefined && d.hybridT - S.t < 40000) continue; // young hybrid populations are not absorbed
      if (lin(d.lineage).hybrid && bv < 0.8) continue;
      if (best !== null && bv > 0.62 && own < 0.38) {
        const Lo = lin(d.lineage), Ln = lin(best);
        if (!Ln || !sameClade(Lo,Ln) || Ln.died !== null) continue;
        const oldName = d.name;
        d.lineage = best;
        nameDeme(d);
        if (d.id !== S.trackedId) log('genetic', T('Assimilation: {region} {old} have absorbed so much {new} ancestry ({pct}%) that they are now part of that lineage — carrying {own}% {old} ancestry.', { region: T(REGION_ADJ[d.region]), old: linC(Lo), new: linC(Ln), pct: Math.round(bv * 100), own: Math.round(own * 100) }), d.lat, d.lon, true);
        if (d.id === S.trackedId) { /* never a silent switch: the player's own people have changed lineage */
          const left = alive().filter(x => x.lineage === Lo.id).sort((x, y) => y.total - x.total)[0];
          log('genetic', T('Your people have been absorbed: {name} now carry only {own}% {old} ancestry and count as {new}. You go on guiding them as part of that lineage.', { name: oldName, own: Math.round(own * 100), old: linC(Lo), new: linC(Ln) }), d.lat, d.lon, true, '🧬');
          emit('tracked');
          emit('trackedAssimilated', { d, oldName, old: Lo, now: Ln, own, pct: bv, left: left || null });
        }
      }
    }
  }
  function lineageDeaths() {
    for (const L of S.lineages) {
      if (L.died !== null) continue;
      const ds = alive().filter(d => d.lineage === L.id);
      if (ds.length) continue;
      L.died = S.t;
      // legacy in living populations
      let tot = 0, part = 0;
      for (const d of alive()) { tot += d.total; part += d.total * (d.anc[L.id] || 0); }
      const legacy = tot > 0 ? part / tot : 0;
      const lastD = S.demes.filter(d => d.lineage === L.id).sort((a, b) => (a.died || 0) - (b.died || 0))[0];
      L.lastRegion = lastD ? lastD.region : L.region;
      let carriers = alive().filter(d => (d.anc[L.id] || 0) > 0.003).sort((a, b) => b.anc[L.id] - a.anc[L.id]).slice(0, 3);
      const ev = { name: linC(L), region: lastD ? W.REGIONS[lastD.region] : '', pct: (legacy * 100).toFixed(2),
        carriers: carriers.map(c => c.name + ' ' + (c.anc[L.id] * 100).toFixed(1) + '%').join(T(', ')) };
      log('extinction', (lastD ? T('Extinction: the last {name} disappear in {region}.', ev) : T('Extinction: the last {name} disappear.', ev)) +
        (legacy > 0.0005 ? (carriers.length ? T(' Their DNA lives on as {pct}% of living hominin ancestry (highest in {carriers}) — a "ghost" lineage.', ev) : T(' Their DNA lives on as {pct}% of living hominin ancestry.', ev)) : T(' No trace of their DNA survives.')),
        lastD ? lastD.lat : null, lastD ? lastD.lon : null, true);
      emit('lineage');
    }
  }

  // ---------------- naming ----------------
  const COMMON = { 'H. erectus':'Homo erectus', 'H. heidelbergensis':'Heidelbergs', 'H. bodoensis':'Bodo people', 'H. longi':'Dragon Men',
    'Denisovans':'Denisovans', 'H. neanderthalensis':'Neanderthals', 'H. sapiens':'Modern humans', 'H. floresiensis':'Hobbits',
    'H. luzonensis':'Callao hominins', 'H. naledi':'Naledi folk', 'H. soloensis':'Solo people', 'H. narmadensis':'Narmada folk',
    'Nesher Ramla Homo':'Nesher Ramla folk', 'H. antecessor':'Antecessors', 'Archaic Homo':'Archaic hominins', 'Dwarf hominins':'Dwarf hominins',
    'H. habilis':'Homo habilis', 'P. boisei':'Nutcracker folk', 'P. robustus':'Swartkrans folk' };
  function linStats(L) {
    const ds = alive().filter(d => d.lineage === L.id);
    let tot = 0; const tr = Object.fromEntries(TRAIT_KEYS.map(k => [k, 0]));
    const rc = new Float64Array(18);
    for (const d of ds) { tot += d.total; for (const k of TRAIT_KEYS) tr[k] += d.traits[k] * d.total; rc[d.region] += d.total; }
    if (tot > 0) for (const k of TRAIT_KEYS) tr[k] /= tot;
    let reg = 0; for (let r = 1; r < 18; r++) if (rc[r] > rc[reg]) reg = r;
    return { tot, tr, reg, ds, root: tot > 0 ? rootRegion(L, rc, tot, reg) : reg };
  }
  /* where a lineage is rooted, for its name: the region it arose in (L.region; Africa counts as one homeland), not wherever it
     happens to be most numerous now. One interbreeding lineage that spread from East Africa across the Old World is still an
     African-rooted line however many live in East Asia; a regional name (Dragon Men, Denisovans, Neanderthals) needs a line
     that arose there. Only when the homeland is all but empty (< 2% of the lineage) does the root move to where most now live,
     and it stays moved (L.root) */
  function rootRegion(L, rc, tot, reg) {
    let r0 = L.root !== undefined ? L.root : L.region;
    if (r0 === undefined || r0 === null) return reg;
    const home = AFRICA.has(r0) ? [...AFRICA] : [r0];
    const share = home.reduce((s, r) => s + rc[r], 0) / tot;
    if (share < 0.02) { L.root = reg; return reg; }
    if (home.length > 1) { let b = home[0]; for (const r of home) if (rc[r] > rc[b]) b = r; return b; } /* the most populous African region */
    return r0;
  }
  // which great line a lineage descends from: the nearest ancestor (itself first) named sapiens / Neanderthal / Denisovan
  // decides; otherwise an African-centred lineage counts as the stem-sapiens line
  // A lineage's own current name is not evidence of its descent (it was given by this very function, and a wrong regional
  // grade name used to lock itself in: an African erectus line named "H. longi" for its East Asian majority then counted as
  // Denisovan for ever). The lineage itself counts only by the name it was founded with (L.seedName: a scenario's starting
  // Neanderthals or Denisovans); ancestors count by their names.
  function descentLine(L, reg) {
    for (let x = L, n = 0; x && n < 60; x = x.parent != null ? lin(x.parent) : null, n++) {
      const nm = x === L ? (L.seedName || '') : x.name;
      if (/^H\. sapiens/.test(nm)) return 'sapiens';
      if (/^H\. (neanderthalensis|heidelbergensis)/.test(nm)) return 'neanderthal';
      if (/^(Denisovans|H\. longi)/.test(nm)) return 'denisovan';
    }
    return AFRICA.has(reg) ? 'sapiens' : null;
  }
  // descended from a Paranthropus lineage (nearest named ancestor, itself first)
  function robustLine(L) {
    for (let x = L, n = 0; x && n < 60; x = x.parent != null ? lin(x.parent) : null, n++) { if (/^P\. /.test(x.name)) return true; if (/^H\. /.test(x.name)) return false; }
    return false;
  }
  function habilisLine(L) {
    for (let x = L, n = 0; x && n < 60; x = x.parent != null ? lin(x.parent) : null, n++) { if (/^H\. habilis/.test(x.name)) return true; if (/^[HP]\. /.test(x.name)) return false; }
    return false;
  }
  function suggestName(L, fresh) {
    if (foreign(L)) { const p=ManyKinds.profile(L); return {name:L.parent ? p.genus+' '+(L.id%2?'sapiens':'loquens') : L.seedName,common:p.label,rank:L.rank}; }
    const { tr, root: reg, tot, ds } = linStats(L); /* reg: the region the lineage is rooted in (rootRegion), not its largest now */
    if (!tot) return { name: L.name, common: L.common, rank: L.rank };
    let name, rank;
    if (tr.brain < 800 && robustLine(L)) { rank = 0.25; name = reg === 0 ? 'P. robustus' : 'P. boisei'; } /* robust australopiths: their own genus, below the habilis grade */
    else if (tr.brain < 760 && (habilisLine(L) || AFRICA.has(reg) && L.rank < 1)) { rank = 0.5; name = 'H. habilis'; } /* a dispersal does not change biological grade; descendants retain the small-brained habilis grade too */
    else if (tr.brain < 760 && tr.body < 44) {
      rank = 1.5;
      if (reg === 12) name = S.lineages.some(l => l !== L && l.died === null && l.name === 'H. floresiensis') ? 'H. luzonensis' : 'H. floresiensis';
      // small-brained African Homo: habilis-grade lineages (seeded at 2 Ma, before ~1.5 Ma; relicts keep the name) are caught above;
      // H. naledi only in southern Africa after ~500 ka (Rising Star, ~335–236 ka); any other dwarfed African branch is "Dwarf hominins"
      else if (reg === 0 && S.t < 500000) name = 'H. naledi';
      else name = 'Dwarf hominins';
    } else if (tr.brain < 1080) {
      rank = 1; name = (reg === 6 && tr.brain > 950) ? 'H. antecessor' : 'H. erectus';
    } else if (tr.brain < 1280 || tr.language < 0.42) {
      rank = 2;
      name = ({ 6:'H. heidelbergensis', 0:'H. bodoensis', 1:'H. bodoensis', 2:'H. bodoensis', 3:'H. bodoensis', 5:'Nesher Ramla Homo',
        8:'Denisovans', 10:'H. longi', 7:'H. longi', 9:'H. narmadensis', 11:'H. soloensis', 12:'H. luzonensis' })[reg] || 'Archaic Homo';
    } else {
      rank = 3;
      // descent, not cognition alone: H. sapiens is the African-rooted line with derived (chinned, small-jawed) anatomy or
      // modern language; Neanderthal and Denisovan lines keep their names however well they come to speak
      const line = descentLine(L, reg);
      let chin = 0;
      if (Bio.anatomy) { let w = 0; for (const d of ds) { chin += Bio.anatomy(d).chin * d.total; w += d.total; } chin = w ? chin / w : 0; }
      if (line === 'sapiens' && (tr.language >= 0.55 || chin >= 0.4)) name = 'H. sapiens';
      else if (line === 'neanderthal' || (line !== 'sapiens' && line !== 'denisovan' && tr.cold > 0.48 && [5, 6, 7].includes(reg))) name = 'H. neanderthalensis';
      else if (line === 'denisovan' || (line !== 'sapiens' && tr.cold > 0.42 && [8, 10].includes(reg))) name = 'Denisovans';
      else if (line === 'sapiens') name = 'Archaic Homo';
      else name = ({ 6:'H. neanderthalensis', 8:'Denisovans', 10:'H. longi' })[reg] || 'Archaic Homo';
    }
    let common = COMMON[name] || name;
    // uniqueness: name sister lineages after real fossil localities
    const taken = l => l !== L && l.died === null && l.common === common;
    if (S.lineages.some(taken) && L.name.startsWith(name) && L.common !== common && !S.lineages.some(l => l !== L && l.died === null && l.common === L.common)) return { name: L.name, common: L.common, rank };
    if (S.lineages.some(taken)) {
      const pool = POOLS[name] || [];
      const used = new Set(S.lineages.filter(l => l !== L).map(l => l.common));
      const pick = pool.find(p => !used.has(p) && (!POOL_REG[p] || POOL_REG[p].includes(reg))); /* a locality where the lineage is rooted */
      if (pick) { common = pick; name = name + ' (' + pick.replace(/ (folk|people|hominins)$/, '') + ')'; }
      else {
        const place = lineagePlace(L, reg, used);
        common = 'People of ' + place;
        name += ' (' + place + ')';
      }
    }
    return { name, common, rank };
  }
  const POOLS = {
    'H. erectus': ['Homo erectus', 'Sangiran people', 'Lantian people', 'Ngandong people', 'Turkana people', 'Dmanisi-like folk', 'Peking people', 'Hexian people'],
    'H. habilis': ['Homo habilis', 'Olduvai folk', 'Koobi Fora folk'],
    'P. boisei': ['Nutcracker folk', 'Konso folk', 'Peninj folk', 'Omo robusts'],
    'P. robustus': ['Swartkrans folk', 'Kromdraai folk', 'Drimolen folk'],
    'H. heidelbergensis': ['Heidelbergs', 'Petralona folk', 'Arago folk', 'Swanscombe folk', 'Ceprano folk', 'Mauer folk'],
    'H. bodoensis': ['Bodo people', 'Kabwe people', 'Ndutu folk', 'Elandsfontein folk', 'Ngaloba folk'],
    'H. longi': ['Dragon Men', 'Dali folk', 'Jinniushan folk', 'Hualongdong folk', 'Xujiayao folk'],
    'Denisovans': ['Denisovans', 'Baishiya folk', 'Penghu folk', 'Cobra Cave folk', 'Harbin folk'],
    'H. neanderthalensis': ['Neanderthals', 'Krapina folk', 'Shanidar folk', 'Chagyrskaya folk', 'Vindija folk', 'Altamura folk'],
    'H. sapiens': ['Modern humans', 'Omo people', 'Jebel Irhoud folk', 'Florisbad folk', 'Herto people', 'Skhul people'],
    'Nesher Ramla Homo': ['Nesher Ramla folk', 'Zuttiyeh folk', 'Qesem folk', 'Tabun folk'],
    'H. narmadensis': ['Narmada folk', 'Attirampakkam folk', 'Hathnora folk'],
    'H. soloensis': ['Solo people', 'Sambungmacan folk', 'Ngawi folk'],
    'H. naledi': ['Naledi folk', 'Rising Star folk'],
    'H. floresiensis': ['Hobbits', 'Mata Menge folk', 'Soa Basin folk'],
    'H. luzonensis': ['Callao hominins', 'Kalinga folk'],
    'H. antecessor': ['Antecessors', 'Gran Dolina folk', 'Happisburgh folk'],
    'Archaic Homo': ['Archaic hominins', 'Maba folk', 'Lake Ndutu folk', 'Ghost lineage X', 'Ghost lineage Y'],
    'Dwarf hominins': ['Dwarf hominins', 'Island dwarfs'],
  };
  /* the fossil localities in POOLS, by region (0 southern Africa … 13 Sahul), so a sister lineage is named after a site where it
     is rooted: no "Jebel Irhoud folk" in Wallacea or "Omo people" in Sahul. Names without an entry (each pool's first, the ghost
     lineages, island dwarfs) fit anywhere; when no local name is free, generate a regional place name */
  const POOL_REG = {
    'Sangiran people': [11], 'Lantian people': [10], 'Ngandong people': [11], 'Turkana people': [1], 'Dmanisi-like folk': [4, 5, 6, 7], 'Peking people': [10], 'Hexian people': [10],
    'Olduvai folk': [1], 'Koobi Fora folk': [1], 'Konso folk': [1], 'Peninj folk': [1], 'Omo robusts': [1], 'Kromdraai folk': [0], 'Drimolen folk': [0],
    'Petralona folk': [6], 'Arago folk': [6], 'Swanscombe folk': [6], 'Ceprano folk': [6], 'Mauer folk': [6],
    'Kabwe people': [0, 2], 'Ndutu folk': [1], 'Elandsfontein folk': [0], 'Ngaloba folk': [1],
    'Dali folk': [10], 'Jinniushan folk': [10], 'Hualongdong folk': [10], 'Xujiayao folk': [10],
    'Baishiya folk': [10, 7, 8], 'Penghu folk': [10], 'Cobra Cave folk': [11, 10], 'Harbin folk': [10, 8],
    'Krapina folk': [6], 'Shanidar folk': [5, 4, 7], 'Chagyrskaya folk': [8, 7], 'Vindija folk': [6], 'Altamura folk': [6],
    'Omo people': [1, 2], 'Jebel Irhoud folk': [3], 'Florisbad folk': [0], 'Herto people': [1], 'Skhul people': [5, 4],
    'Zuttiyeh folk': [5], 'Qesem folk': [5], 'Tabun folk': [5], 'Attirampakkam folk': [9], 'Hathnora folk': [9],
    'Sambungmacan folk': [11], 'Ngawi folk': [11], 'Rising Star folk': [0], 'Mata Menge folk': [12], 'Soa Basin folk': [12], 'Kalinga folk': [12],
    'Gran Dolina folk': [6], 'Happisburgh folk': [6], 'Maba folk': [10], 'Lake Ndutu folk': [1],
  };
  function renameLineages() {
    for (const L of S.lineages) {
      if (L.died !== null || L.lockName === true) continue;
      const s = suggestName(L);
      if (L.lockName && !(s.rank >= 1 && s.rank !== 1.5)) continue; /* 'grade': a seeded name kept until a real grade shift (e.g. habilis → erectus-sized brains) */
      if (s.name.replace(/ \(.*\)$/, '') === L.name.replace(/ \(.*\)$/, '')) continue;
      const toSapiens = s.name.startsWith('H. sapiens') && !L.name.startsWith('H. sapiens') && s.rank === 3 && !S.lineages.some(l => l !== L && l.died === null && l.name.startsWith('H. sapiens'));
      if (!(s.rank > L.rank) && !(s.rank === 1.5 && L.rank !== 1.5) && !toSapiens) continue;
      const old = linC(L);
      L.name = s.name; L.common = s.common; L.rank = s.rank;
      for (const d of alive()) if (d.lineage === L.id) nameDeme(d);
      const big = alive().filter(d => d.lineage === L.id).sort((a, b) => b.total - a.total)[0];
      log('speciation', T('Anagenesis: {old} have evolved into a new grade — palaeoanthropologists would call them {sci} ({common}).', { old, sci: linN(L), common: linC(L) }), big && big.lat, big && big.lon, true);
      emit('lineage');
    }
  }

  // ---------------- history ----------------
  function recordHistory(silent) {
    { const lp = {}; let tot = 0; for (const d of S.demes) if (d.alive) { tot += d.total; lp[d.lineage] = (lp[d.lineage] || 0) + d.total; }
      (S.worldHist = S.worldHist || []).push([S.t, tot, lp]); if (S.worldHist.length > 1500) S.worldHist.splice(0, S.worldHist.length - 1500); }
    for (const d of S.demes) if (d.alive) {
      (d.tHist = d.tHist || []).push([S.t, d.traits.brain, d.traits.language, d.traits.childhood, d.traits.body, d.techs.size]); if (d.tHist.length > 600) d.tHist.splice(0, d.tHist.length - 600);
      const row = [S.t, d.total, d.techs.size]; for (const k of TRAIT_KEYS) row.push(+d.traits[k].toFixed(3)); for (const k of ALLELE_KEYS) row.push(+(d.alleles[k] || 0).toFixed(3));
      (d.sHist = d.sHist || []).push(row); if (d.sHist.length > 400) d.sHist.splice(0, d.sHist.length - 400);
      // population genetics for the Statistics tab: [t, Y diversity vs mtDNA, own-lineage share of genome, of Y, of mtDNA]
      uniInit(d); (d.uHist = d.uHist || []).push([S.t, +d.yDiv.toFixed(3), +(d.anc[d.lineage] || 0).toFixed(4), +(d.ancY[d.lineage] || 0).toFixed(4), +(d.ancMt[d.lineage] || 0).toFixed(4)]); if (d.uHist.length > 400) d.uHist.splice(0, d.uHist.length - 400);
    }
    milestoneCheck(); flushIntro(); bridgeWalks();
    for (const L of S.lineages) {
      if (L.died !== null && L.hist.length && L.hist[L.hist.length - 1][1] === 0) continue;
      let p = 0; for (const d of S.demes) if (d.alive && d.lineage === L.id) p += d.total;
      L.hist.push([S.t, p]); L.peak = Math.max(L.peak, p);
      for (const d of S.demes) if (d.alive && d.lineage === L.id) { (d.hist = d.hist || []).push([S.t, d.total]); if (d.hist.length > 400) d.hist.splice(0, d.hist.length - 400); }
      for (const d of S.demes) if (d.alive && d.lineage === L.id && d.total > 300 && !L.regions.has(d.region)) {
        L.regions.add(d.region);
        if (!silent) {
          const firstEver = !S.lineages.some(l => l !== L && l.regions.has(d.region));
          if (firstEver || d.id === S.trackedId) log('migration', firstEver ? T('{name} become the first hominins to reach {region}.', { name: linC(L), region: W.REGIONS[d.region] }) : T('{name} reach {region}.', { name: linC(L), region: W.REGIONS[d.region] }), d.lat, d.lon, firstEver);
        }
      }
    }
  }

  // ---------------- initialisation ----------------
  // ---------------- start scenarios ----------------
  // lineage spec: { name, common, rank, seeds:[{ r, box, tr, techs, c, seed }] }; D: divergence between lineages (≈ 100 kyr units)
  const SCENARIOS = {
    '2ma': { t: 2000000, social: 'promiscuous', geneFlow: 1 / 30,
      intro: T('Two million years ago. Early Homo erectus has just appeared in Africa, from the Rift Valley to the caves of the south, beside the smaller-brained H. habilis and the robust, plant-eating Paranthropus. Toolmakers have already reached North Africa. Click a population to guide it.'),
      lineages: [
        { name: 'H. erectus', common: 'Homo erectus', rank: 1, seeds: [{ r: 1, box: [-6, 12, 32, 45], tr: { brain: 760, body: 55, childhood: 9.5, language: 0.08 }, techs: [], c: [3, 37] },
          /* early Homo beyond East Africa by 2 Ma: H. erectus at Drimolen (DNH 134, 2.04 Ma; Herries et al. 2020) and Oldowan tools at Ain Hanech /
             Ain Boucherit, Algeria (~1.9–2.4 Ma; Sahnouni et al. 2018). No population in China: the Shangchen tools (2.1 Ma) have no fossils, and
             their makers may not have been Homo. */
          { r: 0, box: [-30, -22, 24, 32], tr: { brain: 700, body: 50, childhood: 9.5, language: 0.07 }, techs: [], c: [-26, 27.8], seed: 0.4 },
          { r: 3, box: [28, 37, -8, 12], tr: { brain: 700, body: 50, childhood: 9.5, language: 0.07, skin: 0.9 }, techs: [], c: [36.2, 5.4], seed: 0.4 }] },
        /* H. habilis coexisted with erectus for hundreds of kyr (Spoor et al. 2007). A broad omnivorous diet, smaller body
           and climbing niche distinguish it from both erectus and the megadont plant specialists. No lineage tendency holds
           that anatomy: climbing keeps the body light (and the body the brain small), adds fruit to the diet and costs endurance;
           climbing in turn pays for a light body, is lost only slowly (KEEP: phylogenetic inertia) and is pushed up beside striding
           erectus (character displacement; see optima). */
        { name: 'H. habilis', common: 'Homo habilis', rank: 0.5, lock: 'grade',
          seeds: [{ r: 1, box: [-6, 4, 33, 38], tr: { brain: 610, body: 35, stature: 125, childhood: 8, language: 0.05, endurance: 0.25, carnivory: 0.15, herbivory: 0.35, arboreal: 0.45, jaw: 0.6 }, techs: [], c: [-3, 35], seed: 0.5 }] },
        /* Robust australopiths (Paranthropus, ~2.7–1.2 Ma), a separate hominin genus beside early Homo: megadont cheek teeth, sagittal
           crests and huge chewing muscles; P. boisei ate mostly C4 grasses and sedges (Cerling et al. 2011), P. robustus a broader
           plant diet. Brains ~500–550 cc, bodies ~35–50 kg with marked dimorphism. Diverged from Homo ~2.7+ Ma (D 27: no hybrids).
           No lineage tendency: their megadont jaw (1) makes tough plant food pay and plant food selects the jaw (the two hold
           each other up, see optima); the plant gut holds meat down, poor food and small bodies keep brains small, the jaw crowds the
           braincase. Childhood 7: their teeth formed fast, like australopiths' (Dean 1987). */
        { name: 'P. boisei', common: 'Nutcracker folk', rank: 0.25, lock: 'grade',
          seeds: [{ r: 1, box: [-12, 8, 33, 40], tr: { brain: 520, body: 40, stature: 134, childhood: 7, language: 0.02, herbivory: 0.8, carnivory: 0.03, jaw: 1, dexterity: 0.2, endurance: 0.35, arboreal: 0.15, dimorph: 1.4, sociality: 0.25, smell: 0.55 }, techs: [], c: [-2, 36], seed: 0.4 }] },
        { name: 'P. robustus', common: 'Swartkrans folk', rank: 0.25, lock: 'grade',
          seeds: [{ r: 0, box: [-30, -22, 24, 32], tr: { brain: 520, body: 36, stature: 124, childhood: 7, language: 0.02, herbivory: 0.72, carnivory: 0.05, jaw: 1, dexterity: 0.25, endurance: 0.35, arboreal: 0.15, dimorph: 1.35, sociality: 0.25, smell: 0.55, cave: 0.1 }, techs: [], c: [-26, 27.7], seed: 0.65 }] }, /* denser than the erectus there: P. robustus far outnumbers Homo in the Swartkrans, Kromdraai and Drimolen caves */
      ], D: [[0, 1, 4], [0, 2, 27], [1, 2, 27], [0, 3, 27], [1, 3, 27], [2, 3, 6]] },
    '1ma': { t: 1000000, legacy: true },
    '400ka': { t: 400000, social: 'mixed',
      intro: T('400,000 years ago. Neanderthal ancestors hold Europe, Denisovans the Altai and Tibet, archaic hominins the Levant; in Africa, a web of populations drifts towards H. sapiens alongside a local H. naledi refuge. H. erectus survives in China and Java, tiny hominins on Flores and Luzon; inferred populations of unidentified hominins inhabit Borneo and Sulawesi. Click a population to guide it.'),
      lineages: [
        /* Neanderthal teeth formed faster than ours (Smith et al. 2010): in the model the cold, harsh land shortens childhood
           (optima, childhood e:temp), with no lineage tempo */
        { name: 'H. neanderthalensis', common: 'Neanderthals', rank: 3, seeds: [
          /* tools: late Acheulean (Swanscombe, the Sima de los Huesos handaxe); Levallois only appears in Europe ~330–300 ka (Purfleet, Orgnac 3)
             and hafting later still, so both are left to be learned in play */
          /* avoid: their range spilled south into Arabia and the Levant/Near East. Neanderthals reach the Levant only after ~130 ka;
             the Near East belongs to the Nesher Ramla folk at the start */
          /* the box runs east to 50°E so that the two ranges overlap across the southern Urals and the Kazakh steppe: a mixing zone from the start */
          { r: 6, box: [36, 52, -10, 50], avoid: [4, 5], tr: { brain: 1250, body: 70, stature: 165, cold: 0.55, childhood: 14, language: 0.38, skin: 0.55, sociality: 0.42, dimorph: 1.15 }, techs: ['acheulean', 'fire', 'shelter', 'clothing'], c: [45, 10] }] },
        /* no Levallois at the start: the Middle Palaeolithic at Denisova Cave begins ~300 ka or later */
        { name: 'Denisovans', common: 'Denisovans', rank: 3, seeds: [
          { r: 8, box: [45, 58, 70, 110], tr: { brain: 1250, body: 75, cold: 0.5, altitude: 0.3, childhood: 14, language: 0.36, skin: 0.6, dimorph: 1.18 }, techs: ['acheulean', 'fire', 'shelter'], c: [51, 85] },
          /* Tibetan Plateau margin (Baishiya Karst Cave, Xiahe, ~160 ka mandible): the highland west of East Asia, not lowland China */
          { r: 10, box: [29, 38, 92, 104], margin: 4, tr: { brain: 1240, body: 74, cold: 0.35, altitude: 0.45, childhood: 14, language: 0.36, skin: 0.75, dimorph: 1.18 }, techs: ['acheulean', 'fire', 'shelter'], c: [35.4, 102.6] }] },
        /* Levallois/MSA at the start only where the record reaches back near 400 ka: East Africa (Kapthurin) and the south (Fauresmith,
           Kathu Pan ~500 ka). The Maghreb stays Acheulean until Jebel Irhoud (~315 ka). East Africans do not start in Arabia (avoid),
           whose Middle Pleistocene record is Acheulean (Saffaqah). The Maghreb people may reach the Levant but not Anatolia or the
           Caucasus (not), where their range used to spill */
        { name: 'H. bodoensis', common: 'Stem sapiens', rank: 2, seeds: [
          { r: 1, box: [-8, 15, 28, 52], avoid: [4], tr: { brain: 1260, body: 58, childhood: 15, language: 0.46, sociality: 0.45, longevity: 0.3, dimorph: 1.15 }, techs: ['acheulean', 'fire', 'shelter', 'levallois'], c: [5, 37] },
          { r: 0, box: [-35, -8, 10, 41], not: [-27, -25, 27, 29], tr: { brain: 1240, body: 56, childhood: 15, language: 0.44, sociality: 0.42, longevity: 0.3 }, techs: ['acheulean', 'fire', 'levallois'], c: [-28, 24] },
          { r: 3, box: [20, 36, -12, 30], not: [36.5, 46, 24, 50], tr: { brain: 1250, body: 58, childhood: 15, language: 0.45, skin: 0.85 }, techs: ['acheulean', 'fire'], c: [31, -6] },
          { r: 2, box: [-8, 15, -18, 28], tr: { brain: 1230, body: 55, childhood: 15, language: 0.43 }, techs: ['acheulean', 'fire'], c: [5, 10] }] },
        /* deep: the 2 Ma founders a starting lineage descends from (default: H. erectus). H. naledi's place in the tree is unresolved; its
           small brain and climbing hands put it near the base of Homo, read here as a relict of the habilis grade (a guess) */
        { name: 'H. naledi', common: 'Naledi folk', rank: 1.5, deep: { habilis: 1 }, seeds: [{ r: 0, box: [-27.5, -24.5, 26, 30], margin: 1, tr: { brain: 560, body: 40, childhood: 9, language: 0.08, sociality: 0.2, cave: 0.75, arboreal: 0.35 }, techs: [], c: [-26, 27.7], seed: 0.55 }] },
        /* H. naledi: record ~335–236 ka (Rising Star), seeded as a slightly early ancestor over the karst interior (Cradle of Humankind), which the
           southern stem-sapiens seed leaves to them (see 'not'); cave use (the Dinaledi chamber) and climbing hands (curved fingers) from the
           fossils; no fire (the Rising Star hearth claims are contested). The refuge is a model assumption, not a mapped fossil range;
           it leaves the Kathu Pan/Fauresmith interior to other archaic populations rather than assigning its toolmakers to naledi. */
        { name: 'H. erectus', common: 'Solo people', rank: 1, seeds: [{ r: 11, box: [-9, 21, 92, 116], tr: { brain: 1050, body: 60, childhood: 11, language: 0.2 }, techs: ['fire'], c: [2, 104], avoid: [12] }] }, /* avoid: the range fill would otherwise spill over the 1° land grid past the Wallace Line onto Flores and swamp the hobbits within ~2,000 years */ /* Sundaland and mainland Southeast Asia (cf. Tham Khuyen); core-and-flake, no handaxes (east of the Movius line, like the Peking people) */
        { name: 'H. floresiensis', common: 'Hobbits', rank: 1.5, seeds: [{ r: 12, box: [-9.5, -7.8, 118.5, 123.5], tr: { brain: 420, body: 28, stature: 106, childhood: 7, language: 0.05 }, techs: [], c: [-8.6, 121], seed: 0.9 }] }, /* no fire: none attested at Liang Bua before ~41 ka (and that may be sapiens) */
        /* H. luzonensis: brain, body and childhood are guesses (no cranium known; teeth and hand/foot bones only, ~50–67 ka).
           Stone tools: the Kalinga rhino butchery (709 ka) used simple cores and flakes, i.e. the default Oldowan-like kit every
           population already has, so no Acheulean or other skill is given. */
        /* Luzon (~184,000 km² on the 1° grid) is an oceanic island, never joined to the mainland, with a poor fauna: insular
           dwarfing acts on it at ~0.7 strength (see OCEANIC, insularity) and keeps these people small (~30–35 kg, ~450 cc);
           a light body favours climbing (their curved finger and toe bones, Détroit et al. 2019). */
        { name: 'H. luzonensis', common: 'Callao hominins', rank: 1.5, seeds: [{ r: 12, box: [15, 19, 119.5, 123], tr: { brain: 450, body: 32, childhood: 7.5, language: 0.06 }, techs: [], c: [17.6, 121.5], seed: 0.8 }] },
        /* 7: mainland East Asian H. erectus (Zhoukoudian Locality 1 ~770–400 ka, ~1,050 cc; Hexian ~412 ka): core-and-flake tools, no handaxes; burnt bone at Zhoukoudian is debated */
        { name: 'H. erectus', common: 'Peking people', rank: 1, seeds: [{ r: 10, box: [24, 41, 106, 122], tr: { brain: 1050, body: 58, cold: 0.3, childhood: 11, language: 0.2, skin: 0.75, cave: 0.65 }, techs: ['fire'], c: [39.7, 115.9] }] },
        /* cave: Zhoukoudian Locality 1 is a karst cave lived in, on and off, for some 300,000 years. In the model that sets these people apart
           from the open-country Denisovans (see nicheOverlap, KARST_NICHE), who otherwise have about a fifth more capacity on the same land
           and replaced them across China within 10,000 years of the start */
        /* 8: Levantine/Zagros archaics (cf. Qesem Cave fire and Acheulo-Yabrudian ~400–200 ka; Nesher Ramla Homo itself is ~130–120 ka). Levantine Neanderthals only arrive after ~130 ka */
        { name: 'Nesher Ramla Homo', common: 'Nesher Ramla folk', rank: 2, seeds: [{ r: 5, box: [30, 40, 33, 52], tr: { brain: 1200, body: 66, cold: 0.3, childhood: 14, language: 0.36, skin: 0.7, dimorph: 1.15 }, techs: ['acheulean', 'fire', 'shelter'], c: [32, 35] }] },
        /* India's Acheulean makers (Attirampakkam, the Narmada valley); the Hathnora (Narmada) cranium is an archaic Homo of uncertain kind */
        { name: 'Narmada Homo', common: 'Narmada folk', rank: 2, seeds: [{ r: 9, box: [8, 30, 68, 92], tr: { brain: 1150, body: 58, childhood: 13, language: 0.3, skin: 0.9 }, techs: ['acheulean', 'fire'], c: [22.5, 78] }] },
        /* Inferred island populations, appended to preserve the lineage indices above.
           Sulawesi: continuity between Calio (>=1.04 Ma) and Talepu (~194 ka) is assumed.
           Borneo: colonisation during earlier Sunda connections is inferred, not directly attested at 400 ka.
           Species, anatomy, density and genetic distances are model assumptions (docs/400ka-populations.md).
           Neither simple stone tools nor Sunda proximity establishes Acheulean technology or fire use. */
        { name: 'Homo sp. (Sulawesi)', common: 'Sulawesi hominins', rank: 1, lock: true,
          seeds: [{ r: 12, box: [-5.8, -2, 118.8, 121.5], margin: 1, tr: { brain: 820, body: 45 }, techs: [], c: [-4.3, 120], seed: 0.45 }] },
        { name: 'Homo sp. (Borneo)', common: 'Borneo hominins', rank: 1, lock: true,
          seeds: [{ r: 11, box: [-3, 6, 109, 118], margin: 1, tr: { brain: 1000, body: 55, skin: 0.95 }, techs: [], c: [0.5, 114], seed: 0.25 }] },
      ],
      /* admix: [into, from, share] of ancestry already in place at the start. Denisovans carried a few per cent from a "super-archaic"
         population that had been separate for over a million years (Prüfer et al. 2014; Rogers et al. 2020), stood for here by East Asian
         H. erectus. It is old: no dated pulse, no fresh load, and the father and mother lines stay Denisovan. */
      admix: [[1, 7, 0.04]],
      D: [[0, 1, 4.2], [0, 2, 5.6], [1, 2, 5.6], [0, 3, 8.5], [1, 3, 8.5], [2, 3, 8.2], [4, 0, 9], [4, 1, 8.5], [4, 2, 9], [4, 3, 9], [5, 4, 6.5], [6, 4, 6.5], [5, 6, 6],
        [7, 4, 5], [7, 0, 9], [7, 1, 8.5], [7, 2, 9], [7, 3, 9], [7, 5, 7], [7, 6, 7],
        [8, 0, 3.5], [8, 1, 4.5], [8, 2, 5], [8, 3, 8.5], [8, 4, 9], [8, 5, 9], [8, 6, 9], [8, 7, 9],
        [9, 0, 6], [9, 1, 5.5], [9, 2, 6], [9, 3, 8.5], [9, 4, 7], [9, 5, 7.5], [9, 6, 7.5], [9, 7, 7], [9, 8, 6],
        ...[8, 8, 8, 9, 6.5, 6, 6, 7, 8, 7.5].map((d, i) => [10, i, d]),
        ...[7, 7, 7, 9, 3, 6.5, 6.5, 5, 7, 6].map((d, i) => [11, i, d]), [11, 10, 6.5]] },
  };
  if (typeof HistoryStarts !== 'undefined') Object.assign(SCENARIOS, HistoryStarts.scenarios(W)); // the historical starts (1 CE, 1950): js/history-starts.js
  // old polymorphisms already present at the start, instead of waiting for a new mutation: PRNP 129M/V (balanced,
  // older than the human–Neanderthal split), AMY1 copy-number gains (duplications predate the split, Yilmaz et al. 2024)
  // and APOE ε3 beside the ancestral ε4. The EPAS1 high-altitude haplotype is rare standing variation in Denisovans
  // (Huerta-Sánchez et al. 2014); whether it rises depends on who lives high up.
  const STANDING = { prnp: 0.5, amy1: 0.3, apoe3: 0.15 }, STANDING_MAX_T = 600000;
  function seedStanding(SC, groups) {
    if (SC.t > STANDING_MAX_T) return;
    SC.lineages.forEach((spec, i) => {
      const den = /Denisov/.test(spec.name + ' ' + spec.common);
      for (const d of groups[i] || []) {
        const put = (k, p) => { if (!ALLELES[k]) return; d.alleles[k] = clamp(p * (0.8 + 0.4 * rnd()), 0.01, 0.95); d.alleleSrc[k] = d.lineage; S.alleleFirst[k] = S.alleleFirst[k] || S.t; };
        for (const k in STANDING) put(k, STANDING[k]);
        if (den) put('epas1', 0.15);
      }
    });
  }
  // Starting ranges. Each people grows outward over land from the core of its box (s.box, s.c), so ranges end in ragged,
  // thinning edges instead of the box and region lines. The peoples of one lineage share out the land between them along
  // irregular borders (whoever reaches a cell first, relative to its own range size); different lineages overlap freely.
  function seedDemes(L, specs, base, socialK) {
    const ds = specs.map(s => {
      const d = makeDeme(L, s.r, Object.assign({}, base, s.tr), s.techs);
      if (s.hist) d.histId = s.hist;
      if (foreign(d)) { ManyKinds.establish(d,s.kindTraits); d.kindHome=s.home; }
      if (socialK && !(SOCIAL[socialK].req && SOCIAL[socialK].req(d))) d.social = socialK;
      d.socialT = S.t0; /* the system a people starts with is not a change: no cooldown (see socialReq) */
      d.r0 = 0; d.r1 = GH - 1;
      computeK(d);
      return d;
    });
    seedRanges(ds, specs);
    return ds.map((d, i) => finishSeed(d, specs[i]));
  }
  function seedRanges(ds, specs) {
    const s0 = rnd() * 1000;
    const hash = (x, y) => { let h = Math.imul(x * 374761393 + y * 668265263 + Math.round(s0 * 7919), 1274126177); h ^= h >>> 13; h = Math.imul(h, 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
    const vn = (lat, lon, sc) => { const x = lon / sc, y = lat / sc, ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
      const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), e = hash(ix + 1, iy + 1); return a + (b - a) * sx + (c - a) * sy + (a - b - c + e) * sx * sy; };
    const noise = c => 0.6 * vn(LAT[c], LON[c], 6) + 0.4 * vn(LAT[c], LON[c], 2); // 0–1, smooth
    // each people's own terrain of ease (offset noise field), so two neighbours meet along a wandering line, not a box edge
    const easeOf = (c, i) => 0.65 * vn(LAT[c] + i * 37.1, LON[c] + i * 91.7, 9) + 0.35 * vn(LAT[c] + i * 11.3, LON[c] - i * 23.9, 3);
    // point seeds (the historical start of 1 CE) grow over a rougher, finer terrain of ease, so ranges grown from single centres
    // meet along seams that wander cell by cell rather than octagons
    const roughOf = (c, i) => { const e = 0.4 * vn(LAT[c] + i * 37.1, LON[c] + i * 91.7, 8) + 0.6 * vn(LAT[c] + i * 11.3, LON[c] - i * 23.9, 2.5); return 0.12 + 2.2 * e * e; };
    const MARGIN = 15; // degrees a range may spill past its box, on average (see marginOf)
    // the spill limit wanders between about half and one and a half times MARGIN, differently for each people, so a range that
    // runs out of margin ends in a wavering edge and not along a meridian or parallel
    const marginOf = (c, i) => (specs[i].margin || MARGIN) * (0.55 + 0.9 * vn(LAT[c] * 1.3 + i * 53.3 + 17, LON[c] - i * 29.1, 7));
    // a core (cost below 1, about the box) at full strength, then a thinning fringe that fills open land until it meets a neighbour,
    // unliveable land or its reach (LIM): no empty bands between peoples or between a people and the land it could live on
    const LIM = c => 3 + 0.8 * (noise(c) - 0.5); // ~3 box half-widths: known sites stand for a wider, thinly peopled range
    const P = specs.map(s => {
      const [la0, la1, lo0, lo1] = s.box, cl = s.c[0], co = s.c[1];
      const hh = Math.max(0.6, (la1 - la0) / 2), hw = Math.max(0.6, (lo1 - lo0) / 2 * Math.cos(cl * Math.PI / 180));
      return { s, la0, la1, lo0, lo1, cl, co, hh, hw };
    });
    const owner = new Int16Array(N).fill(-1), cost = new Float32Array(N).fill(Infinity);
    const inBox = (p, c, m) => LAT[c] >= p.la0 - m && LAT[c] <= p.la1 + m && LON[c] >= p.lo0 - m && LON[c] <= p.lo1 + m;
    /* s.not: a box left to another people. Its edge wanders up to NOT_R degrees either side of the box, so the people it is
       left to do not end up inside a drawn rectangle */
    const NOT_R = 2.5;
    const banned = (p, c) => {
      if (p.s.avoid && p.s.avoid.includes(REG[c])) return true; /* s.avoid: whole regions this people does not start in */
      const b = p.s.not; if (!b) return false;
      const la = LAT[c], lo = LON[c], k = Math.cos(la * Math.PI / 180);
      const inBan = (b, r, sc) => Math.min(la - b[0], b[1] - la, (lo - b[2]) * k, (b[3] - lo) * k) > r * (2 * vn(la + 71.3, lo - 13.7, sc) - 1); // degrees inside the box (negative outside)
      if (!Array.isArray(b[0])) return inBan(b, NOT_R, 4);
      /* several boxes (the historical starts: the homes of smaller peoples inside a larger one's box); the edge wanders by up to a
         third of the box's narrower side, so a small home is neither swallowed nor drawn as a rectangle */
      for (const x of b) if (inBan(x, Math.min(NOT_R, 0.45 * Math.min(x[1] - x[0], (x[3] - x[2]) * k)), 2)) return true;
      return false;
    };
    // binary min-heap of [cost, cell, people]
    const hc = [], hx = [], hp = [];
    const push = (k, c, i) => { let n = hc.length; hc.push(k); hx.push(c); hp.push(i); while (n > 0) { const u = (n - 1) >> 1; if (hc[u] <= hc[n]) break; [hc[u], hc[n]] = [hc[n], hc[u]]; [hx[u], hx[n]] = [hx[n], hx[u]]; [hp[u], hp[n]] = [hp[n], hp[u]]; n = u; } };
    const pop = () => { const r = [hc[0], hx[0], hp[0]], k = hc.pop(), c = hx.pop(), i = hp.pop(); if (hc.length) { hc[0] = k; hx[0] = c; hp[0] = i; let n = 0;
      for (;;) { const l = 2 * n + 1, rr = l + 1; let m = n; if (l < hc.length && hc[l] < hc[m]) m = l; if (rr < hc.length && hc[rr] < hc[m]) m = rr; if (m === n) break;
        [hc[m], hc[n]] = [hc[n], hc[m]]; [hx[m], hx[n]] = [hx[n], hx[m]]; [hp[m], hp[n]] = [hp[n], hp[m]]; n = m; } } return r; };
    // sources: the habitable cells of each people's core (its box drawn 60% in towards its centre), or the nearest one
    P.forEach((p, i) => {
      const d = ds[i], ok = c => d.K[c] > 0 && !banned(p, c) && (REG[c] === p.s.r || p.s.anyRegion);
      const core = { la0: p.cl - 0.4 * (p.cl - p.la0), la1: p.cl + 0.4 * (p.la1 - p.cl), lo0: p.co - 0.4 * (p.co - p.lo0), lo1: p.co + 0.4 * (p.lo1 - p.co) };
      let n = 0, best = -1, bd = Infinity;
      for (let q = 0; q < W.landIdx.length; q++) {
        const c = W.landIdx[q]; if (!inBox(p, c, 0) || !ok(c)) continue;
        if (!p.s.point && inBox(core, c, 0)) { push(0, c, i); n++; } /* s.point: grow from the centre alone, so neighbours meet along a seam the terrain bends, not a core's straight edge */
        const dd = (LAT[c] - p.cl) ** 2 + ((LON[c] - p.co) * Math.cos(p.cl * Math.PI / 180)) ** 2; if (dd < bd) { bd = dd; best = c; }
      }
      if ((!n || p.s.point) && best >= 0) push(0, best, i);
    });
    while (hc.length) {
      const [k, c, i] = pop();
      if (owner[c] >= 0) continue;
      owner[c] = i; cost[c] = k;
      const p = P[i], d = ds[i];
      for (let m = 0; m < 8; m++) {
        const j = NB[c * 8 + m]; if (j < 0) break;
        if (owner[j] >= 0 || !(d.K[j] > 0) || !inBox(p, j, marginOf(j, i)) || banned(p, j)) continue;
        const dl = (LAT[j] - LAT[c]) / p.hh, dn = (((LON[j] - LON[c] + 540) % 360) - 180) * Math.cos(LAT[c] * Math.PI / 180) / p.hw;
        // other regions are entered reluctantly, not forbidden. A band of up to 5° past the people's own box still counts as home,
        // so two peoples of one lineage meet along a wandering seam and not along the region line
        const off = REG[j] === p.s.r || p.s.anyRegion || inBox(p, j, 5 * vn(LAT[j] * 0.9 + i * 19.7, LON[j] + i * 41.3, 5)) ? 1 : 1.35;
        const nk = k + Math.sqrt(dl * dl + dn * dn) * off * (p.s.point ? roughOf(j, i) : 0.35 + 1.3 * easeOf(j, i));
        if (nk < LIM(j)) push(nk, j, i);
      }
    }
    for (let c = 0; c < N; c++) {
      const i = owner[c]; if (i < 0) continue;
      const k = cost[c], f = k < 1 ? 1 - 0.3 * k * k : 0.7 * Math.max(0.12, Math.pow(1 - (k - 1) / (LIM(c) - 1), 1.5));
      ds[i].dens[c] = ds[i].K[c] * (P[i].s.seed || 0.8) * f; // thinner towards the edge
    }
  }
  function finishSeed(d, s) {
    let mr0 = GH, mr1 = 0, tot = 0;
    for (let c = 0; c < N; c++) if (d.dens[c] > 0) { const r = (c / GW) | 0; mr0 = Math.min(mr0, r); mr1 = Math.max(mr1, r); tot += d.dens[c]; }
    d.total = tot; d.r0 = Math.max(0, mr0 - 2); d.r1 = Math.min(GH - 1, mr1 + 2);
    { let nc = 0; for (let c = 0; c < N; c++) if (d.dens[c] > 0.5) nc++; d.cells = nc; } /* before the first step, so range and density read true */
    for (let c = 0; c < N; c++) if (d.dens[c] > 0) d.res[c] = 1;
    for (const k in d.techs.lv) d.techT[k] = S.t + 50000;
    d.kDirty = true; d.c = s.c; d.lat = s.c[0]; d.lon = s.c[1]; d.CP = 2 + rnd() * 3; d.EP = 1; /* a position before the first step computes the centroid */
    return d;
  }
  function reset() {
    S.monthlySince = null;
    S.kindOutcomes={};S.kindIslands=[];S.kindWhaling=false;
    if (typeof States !== 'undefined') States.reset(); /*states:reset*/
    Object.assign(S, { tick: 0, demes: [], lineages: [], events: [], trackedId: null, EP: 0, CP: 0, nextDeme: 1, nextLin: 1, megaArr: {}, gHist: [], bridges: {},
      ended: false, beyond: false, endHit: false, alleleFirst: {}, archeFirst: {}, places: [], greenOn: undefined, lastEvKey: undefined });
    S.hybridT = {}; S.dzFirst = {}; S.lastHybT = undefined; S.milestones = {}; S.plStart = null; S.plArche = {}; S.introFirst = {}; S.introAgg = {}; S.bridgeLog = {}; S.worldHist = []; S.colonised = false; S.reich = null;
    S.intro = new Map(); S.D = new Map(); S.F = new Map(); S.rootSep = {}; S.firstContact = new Set(); S.diseaseDone = new Set(); S.firedEvents = new Set();
    S.pan = []; /* pandemic-class strains (js/disease.js) */
    S.histFarmYield = null;
    S.histFields = null;
    S.frames = {}; S._fc = null; /* ancestry reference frames (see framesInit) */
    S._agFall = null;
    S.viewId = null; S.lastAIgap = 0; S.lastCivT = undefined; S.ffStop = null;
    S.Ssum.fill(0); S.cellCnt.fill(0); S.huntP.fill(0); S.pressure.fill(0);
    S.mega.fill(1); S.contact.fill(0); S.contactV.fill(0); S.niche.fill(0); S.gameStock.fill(1); S.clear.fill(0); S.pasture.fill(0); S.burn.fill(0);
  }
  function init(scenario, mode) {
    reset();
    scenario = scenario || '1ma';
    const SC = SCENARIOS[scenario];
    S.scenario = scenario; S.t0 = SC.t; S.t = SC.t;
    S.mode = Object.assign({ guided: false, thunderdome: false, endDate: '2026' }, mode || {}); /* game modes (see paceMul); both off unless chosen */
    S.mode.manyKinds = !!S.mode.manyKinds && ['2ma','1ma','400ka'].includes(scenario);
    W.doverRidge = S.t > 450000;
    S.carbon = carbonFresh(); climFields(true);
    const st = Climate.state(S.t); S.climate = st;
    /* the climate before the start is known: fill the 500-year readings stableClimate() needs (seven), as the climate step records
       them (Gt, +0.3 in the Younger Dryas), so a game or test starting inside an interglacial does not count as unstable for 3,500 years */
    for (let i = 7; i >= 1; i--) { const s0 = Climate.state(S.t + 500 * i); S.gHist.push(s0.Gt + (s0.events.some(e => e.id === 'yd') ? 0.3 : 0)); }
    if (typeof Impacts !== 'undefined') Impacts.init(S, W); /* impacts before the start are history: their craters are there, nothing fires */
    W.updateLand(st.sl); W.updateClimate(st);
    checkBridges(true);
    for (const e of Climate.EVENTS) if (e.end > S.t) S.firedEvents.add(e.id);
    const base = Object.assign({}, Bio.DEFAULTS);
    if (SC.legacy) initLegacy(base);
    else {
      const groups = [];
      for (const spec of SC.lineages) {
        const L = newLineage(spec.name, spec.common, null, spec.seeds[0].r);
        L.rank = spec.rank; if (spec.lock) L.lockName = spec.lock;
        L.geneFlow = spec.geneFlow !== undefined ? spec.geneFlow : SC.geneFlow !== undefined ? SC.geneFlow : 1;
        const ds = seedDemes(L, spec.seeds, base, SC.social);
        groups.push(ds);
        for (let i = 0; i < ds.length; i++) for (let j = i + 1; j < ds.length; j++) setD(ds[i].id, ds[j].id, 0.2 + W.gcDist(ds[i].c[0], ds[i].c[1], ds[j].c[0], ds[j].c[1]) * 0.0001);
      }
      for (const [i, j, D] of SC.D) {
        for (const a of groups[i]) for (const b of groups[j]) setD(a.id, b.id, D + 0.2 * rnd());
        const La = groups[i][0] && lin(groups[i][0].lineage), Lb = groups[j][0] && lin(groups[j][0].lineage);
        if (La && Lb) S.rootSep[key(La.id, Lb.id)] = S.t + D * 100000; // the starting lineages' own separation, for split dates
      }
      for (const [into, from, f] of SC.admix || []) {
        const src = groups[from] && groups[from][0]; if (!src) continue;
        for (const d of groups[into] || []) d.anc = { [d.lineage]: 1 - f, [src.lineage]: f };
      }
      seedStanding(SC, groups);
      log('climate', SC.intro, SC.lineages[0].seeds[0].c[0], SC.lineages[0].seeds[0].c[1], true);
    }
    if (S.mode.manyKinds) {
      ManyKinds.seed(S,W,newLineage,makeDeme,seedDemes,finishSeed);
      /* the regional populations of a kind have been apart for a long time (chimpanzee subspecies ~0.2–0.5 Ma; ravens, macaques,
         monitors across continents longer): ~0.8–2.4 by distance (below SPLIT_D), so neighbours do not fold into one people
         at the first touch; gene flow can still close the gap */
      const ks = alive().filter(foreign);
      for (let i = 0; i < ks.length; i++) for (let j = i + 1; j < ks.length; j++) if (ks[i].lineage === ks[j].lineage) {
        const D = clamp(0.8 + W.gcDist(ks[i].lat, ks[i].lon, ks[j].lat, ks[j].lon) / 2500, 0.8, 2.4);
        setD(ks[i].id, ks[j].id, D); setF(ks[i].id, ks[j].id, fFromD(D));
      }
    }
    for (const [k, v] of S.D) S.F.set(k, fFromD(v)); // starting drift distances
    for (const d of S.demes) if (d.total < 8 && !d.histId) killDeme(d);
    for (const d of alive()) if (!foreign(d) && islandOf(d) >= 0) nameDeme(d); /* island peoples go by their island from the start, not after the first structure pass */
    S.seeding = true; for (const d of alive()) { updateArche(d); computeK(d); } S.seeding = false; /* destinies the starting peoples already have are not news */
    { /* contact zones where starting ranges of different lineages overlap, marked as the first step would mark them, so they show before the game is unpaused */
      const A = alive();
      for (let i = 0; i < A.length; i++) for (let j = i + 1; j < A.length; j++) {
        const a = A[i], b = A[j]; if (a.lineage === b.lineage) continue;
        const r0 = Math.max(a.r0, b.r0), r1 = Math.min(a.r1, b.r1); if (r0 > r1) continue;
        let v = -1;
        for (let q = W.rowStart[r0]; q < W.rowStart[r1 + 1]; q++) {
          const c = W.landIdx[q], va = a.dens[c], vb = b.dens[c];
          if (va > 0 && vb > 0 && Math.min(va, vb) > 0.1 * (va + vb) && va + vb > 20) { if (v < 0) v = violence(a, b); S.contact[c] = 1; if (v > S.contactV[c]) S.contactV[c] = v; }
        }
      }
    }
    S.lastClimT = S.lastStructT = S.lastNameT = S.lastAIT = S.lastHistT = S.lastGT = S.t;
    framesInit();
    if (SC.hist && typeof HistoryStarts !== 'undefined') {
      const references = HistoryAncestry.references(S, newLineage);
      HistoryStarts.apply(SC.hist, S, W, Bio, references);
    } // peoples, states and the world of the date
    recordHistory(true);
  }
  function initLegacy(base) {
    const L0 = newLineage('H. erectus', 'Homo erectus', null, 1);
    const seeds = [
      { r: 1, box: [-8, 15, 28, 52], tr: {}, techs: ['acheulean'], c: [5, 37] },
      { r: 0, box: [-35, -8, 10, 41], tr: { brain: 880 }, techs: ['acheulean'], c: [-25, 27] },
      { r: 2, box: [-8, 15, -18, 28], tr: { brain: 880 }, techs: ['acheulean'], c: [5, 10] },
      { r: 5, box: [29, 38, 33, 48], tr: { brain: 920, cold: 0.2, skin: 0.8 }, techs: ['acheulean'], c: [33, 36] },
      { r: 6, box: [36, 45, -10, 16], tr: { brain: 1000, cold: 0.3, skin: 0.7, body: 60 }, techs: [], c: [42, -3.5] },
      { r: 9, box: [8, 30, 68, 92], tr: { brain: 920, skin: 0.9 }, techs: ['acheulean'], c: [20, 78] },
      { r: 10, box: [22, 41, 100, 122], tr: { brain: 950, cold: 0.25, skin: 0.75 }, techs: [], c: [34, 109] },
      { r: 11, box: [-9, 21, 92, 116], tr: { brain: 880, skin: 0.95 }, techs: [], c: [2, 104] }, /* Sundaland and mainland Southeast Asia */
      { r: 12, box: [-9.5, -7.8, 118.5, 123.5], tr: { brain: 820, body: 45 }, techs: [], c: [-8.6, 121], seed: 0.9 },
      { r: 3, box: [27, 37, -10, 12], tr: { brain: 900, skin: 0.85 }, techs: ['acheulean'], c: [35.4, 0.3] }, /* the Maghreb: Tighenif (Ternifine), ~1 Ma */
      { r: 7, box: [35, 44, 55, 80], tr: { brain: 900, cold: 0.2, skin: 0.8 }, techs: [], c: [38.3, 69.6], seed: 0.6 }, /* Central Asia: Kuldara, Tajikistan, ~0.9 Ma */
      /* Sulawesi: Calio tools >=1.04 Ma, possibly 1.48 Ma (Hakim et al. 2025, doi:10.1038/s41586-025-09348-6). No hominin
         fossils identify the makers; like Flores (Wolo Sege ~1.02 Ma), they are placed in H. erectus s.l. as the only plausible
         Sundaic source, newly arrived. Isolation and the island rule are left to set them apart. Anatomy and density are assumptions */
      { r: 12, box: [-5.8, -2, 118.8, 121.5], margin: 1, tr: { brain: 820, body: 45 }, techs: [], c: [-4.3, 120], seed: 0.45 },
    ];
    const made = seedDemes(L0, seeds, base);
    for (let i = 0; i < made.length; i++) for (let j = i + 1; j < made.length; j++) {
      const a = made[i], b = made[j];
      setD(a.id, b.id, 0.2 + W.gcDist(a.c[0], a.c[1], b.c[0], b.c[1]) * 0.00013);
    }
    log('climate', T('One million years ago. Homo erectus sensu lato ranges from southern Africa to Java; a separate group (cf. H. antecessor) has reached Iberia, and toolmakers, presumably H. erectus, have crossed the sea to Flores and Sulawesi. Click a population to guide it.'), 5, 37, true);
  }

  // ---------------- queries for UI ----------------
  function cellInfo(c) {
    const out = [];
    for (const d of S.demes) if (d.alive && d.dens[c] > 0.5) out.push({ d, n: d.dens[c] });
    out.sort((a, b) => b.n - a.n);
    return out;
  }
  function globalAncestry(frame) {
    const res = {}; let tot = 0;
    for (const d of alive()) { tot += d.total; const v = frame ? ancIn(d, frame) : d.anc; for (const k in v) res[k] = (res[k] || 0) + v[k] * d.total; }
    for (const k in res) res[k] /= Math.max(1, tot);
    return { res, tot };
  }
  // ---------------- ancestry reference frames ----------------
  // d.anc (and the father and mother lines) are keyed by lineage id, and a split re-labels a people's own share with the
  // daughter lineage's id: a share always names its source lineage as that lineage is known today. A reference frame folds
  // those labels back to the lineages of a fixed date, so ancestry can be read as it would be measured against them:
  //   '2ma'   the founders two million years ago (DEEP), whatever the start
  //   '400ka' the lineages alive 400,000 years ago ("3% Denisovan"). It exists from 400 ka on: the 400 ka start has it at
  //           once, the earlier starts take a snapshot of their lineages as the game passes that date (frameSnap400)
  // A frame is a list of items { k, name, common, color }, the names as they were at that date. The starting lineages
  // carry L.deep ({ founder: share }); a lineage alive at 400 ka carries L.f4 (its item); every later lineage reads through
  // its parent (linFrame). Nothing is tracked per people: the shares follow from d.anc, so saves need nothing new per deme.
  const DEEP = [
    { k: 'erectus', name: 'H. erectus', common: 'Homo erectus', color: '#38d9ff' },
    { k: 'habilis', name: 'H. habilis', common: 'Homo habilis', color: '#ff5c8a' },
    { k: 'boisei', name: 'P. boisei', common: 'Nutcracker folk', color: '#ffd23f' },
    { k: 'robustus', name: 'P. robustus', common: 'Swartkrans folk', color: '#7cff6b' }];
  const FRAME_T = { '2ma': 2000000, '400ka': 400000 }, FRAME_IDS = ['400ka', '2ma'];
  const frameCache = () => S._fc || (S._fc = { '2ma': new Map(), '400ka': new Map() });
  // the founders a starting lineage descends from: the 2 Ma start's own lineages are the founders, in order
  function deepOf(scenario, i) {
    if (scenario === '2ma') return { [DEEP[Math.min(i, DEEP.length - 1)].k]: 1 };
    const sp = SCENARIOS[scenario] && SCENARIOS[scenario].lineages && SCENARIOS[scenario].lineages[i];
    return Object.assign({}, (sp && sp.deep) || { erectus: 1 });
  }
  function frameItem400(L, name, common) {
    const F = S.frames['400ka'] || (S.frames['400ka'] = []);
    L.f4 = 'L' + L.id;
    if (!F.some(x => x.k === L.f4)) F.push({ k: L.f4, name: name || L.name, common: common || L.common, color: L.color, lin: L.id, gone: L.died !== null && L.died >= FRAME_T['400ka'] });
    return L.f4;
  }
  // the lineages alive at 400 ka, and vanished ones whose DNA living peoples still carry then, become the frame's items
  function frameSnap400() {
    const A = alive();
    S.frames['400ka'] = [];
    for (const L of S.lineages) {
      const carried = L.died !== null && A.some(d => (d.anc[L.id] || 0) > 1e-4 || (d.ancY && d.ancY[L.id] > 1e-4) || (d.ancMt && d.ancMt[L.id] > 1e-4));
      if (L.died === null || carried) frameItem400(L);
    }
    frameCache()['400ka'].clear();
  }
  // frames for a new game, or for a save from before they existed (o: the save object)
  function framesInit(o) {
    S._fc = null; S.frames = (o && o.frames) || {};
    const roots = S.lineages.filter(L => L.parent == null);
    if (!S.frames['2ma']) S.frames['2ma'] = DEEP.map(x => Object.assign({}, x));
    roots.filter(L => !L.clade || L.clade === 'homo').forEach((L, i) => { if (!L.deep) L.deep = deepOf(S.scenario, i); });
    /* Many Kinds: each other kind is its own founder in the 2 Ma frame (older saves gave them H. erectus, or in a 2 Ma start a
       robust australopith, by their place in the list of founding lineages) */
    for (const L of roots) {
      if (!L.clade || L.clade === 'homo') continue;
      const k = 'kind:' + L.clade, P = ManyKinds.CLADES[L.clade];
      L.deep = { [k]: 1 };
      if (P && !S.frames['2ma'].some(x => x.k === k)) S.frames['2ma'].push({ k, name: P.genus, common: P.label, color: L.color });
    }
    if (!S.frames['400ka'] && S.t <= FRAME_T['400ka']) {
      if (!o) frameSnap400();
      else { /* older saves: what can be told from the lineage records (names as they are now, the 400 ka start's from its scenario) */
        const SC = SCENARIOS[S.scenario], own = S.t0 <= FRAME_T['400ka'];
        S.frames['400ka'] = [];
        (own ? roots : S.lineages.filter(L => L.born >= FRAME_T['400ka'] && (L.died === null || L.died < FRAME_T['400ka'])))
          .forEach((L, i) => { const sp = own && SC && SC.lineages && SC.lineages[i]; frameItem400(L, sp && sp.name, sp && sp.common); });
      }
    }
  }
  // what a lineage label stands for in a frame: { item: share }
  function linFrame(id, f) {
    const C = frameCache()[f]; let v = C.get(id); if (v) return v;
    const top = lin(id); let L = top, n = 0;
    while (L && n++ < 500) {
      if (f === '2ma' ? L.deep : L.f4 != null) break;
      L = L.parent != null ? lin(L.parent) : null;
    }
    if (f === '2ma') v = (L && L.deep) || { erectus: 1 };
    else v = top ? { [L && L.f4 != null ? L.f4 : frameItem400(top)]: 1 } : {}; /* a label older than the snapshot knows: it joins the frame under its own name */
    C.set(id, v);
    return v;
  }
  const frameOn = f => !!(S.frames && S.frames[f]);
  function foldAnc(vec, f) {
    const out = {};
    for (const k in vec) { const x = vec[k]; if (!(x > 0)) continue; const c = linFrame(+k, f); for (const q in c) out[q] = (out[q] || 0) + x * c[q]; }
    return out;
  }
  const ancVec = (d, kind) => { uniInit(d); return kind === 'y' ? d.ancY : kind === 'mt' ? d.ancMt : d.anc; };
  // a people's ancestry by DNA kind ('auto' the genome, 'y', 'mt') in a frame; without a frame, by lineage as known today
  function ancIn(d, frame, kind) { const v = ancVec(d, kind); return frame && frameOn(frame) ? foldAnc(v, frame) : v; }
  // the share of one frame item (or, without a frame, one lineage) in a people: for the map
  function ancShare(d, frame, kind, key) {
    const v = ancVec(d, kind);
    if (!frame || !frameOn(frame)) return v[key] || 0;
    let s = 0; for (const k in v) { const x = v[k]; if (x > 0) s += x * (linFrame(+k, frame)[key] || 0); }
    return s;
  }
  // the frames that exist now, newest first: [{ id, t, items }]
  const frameList = () => FRAME_IDS.filter(frameOn).map(id => ({ id, t: FRAME_T[id], items: S.frames[id] }));
  const frameItem = (f, k) => (frameOn(f) && S.frames[f].find(x => x.k === k)) || null;
  const frameName = it => it ? locCommon(it.common) : '';
  // ---------------- save / load ----------------
  const SKIP = new Set(['K', 'm', '_crop', '_anim', '_lt', '_ls', 'dens', 'res']);
  // ---------------- save format ----------------
  // SAVE_V is the current format. Each MIGRATE[v] upgrades a save object from version v to v + 1 in place, so an old
  // save is brought forward step by step (v2 → v3 → …) before it is loaded. A format change bumps SAVE_V and adds a step.
  const SAVE_V = 7;
  // a deme's per-cell arrays only for the rows it lives in (people never live outside rows r0..r1, see step); home-ground
  // familiarity (0–1) to 1/255
  function packCells(d) {
    let r0 = d.r0 >= 0 && d.r0 < GH ? d.r0 : 0, r1 = d.r1 >= r0 && d.r1 < GH ? d.r1 : GH - 1;
    for (let c = 0; c < N; c++) if (d.dens[c] > 0 || d.res[c] > 0) { const r = (c / GW) | 0; if (r < r0) r0 = r; if (r > r1) r1 = r; } /* never drop anyone outside the band */
    const a = r0 * GW, b = (r1 + 1) * GW, res = new Uint8Array(b - a);
    for (let c = a; c < b; c++) res[c - a] = Math.round(clamp(d.res[c], 0, 1) * 255);
    return { a, dens: d.dens.slice(a, b), res };
  }
  function unpackCells(x) {
    const dens = new Float32Array(N), res = new Float32Array(N), z = x.cells;
    if (z) { dens.set(z.dens, z.a); for (let i = 0; i < z.res.length; i++) res[z.a + i] = z.res[i] / 255; }
    x.dens = dens; x.res = res; delete x.cells;
  }
  const MIGRATE = {
    // v6 → v7: every people and lineage gains a clade (Many Kinds); the skill and crop catalogues gain shore gathering and manioc.
    // Legacy snapshot fields are rebuilt on load.
    6: o => { for (const d of [...o.demes,...(o.lineages || [])]) d.clade='homo'; },
    // v2 (all saves before 22 Nov 2026, including those from before that day's features; missing newer fields get defaults
    // in deserialize): full-grid density and familiarity arrays → row-band packing
    2: o => { for (const x of o.demes) { x.cells = packCells({ r0: x.r0, r1: x.r1, dens: x.dens || new Float32Array(N), res: x.res || new Float32Array(N) }); delete x.dens; delete x.res; } },
    /* v3 → v4 (culture model): a held belief becomes a mix in which it keeps a 75% share (the rest follows conditions on
       the next AI step); know-how per biome is spread to region × biome on the first tick (Taboos.famTick) */
    3: o => { const ks = Object.keys(Bio.BELIEFS); for (const x of o.demes) if (x.belief && Bio.BELIEFS[x.belief] && !x.bel) { x.bel = {}; for (const k of ks) x.bel[k] = k === x.belief ? 0.75 : 0.25 / (ks.length - 1); } },
    // v4 → v5 (genetics rework): divergence split into incompatibility D and drift distance F (estimated from D); introgressed
    // load per source starts empty (old admixture counts as already purged); lineage split dates fall back to birth dates
    4: o => { o.F = (o.D || []).map(([k, v]) => [k, fFromD(v)]); o.rootSep = o.rootSep || {}; for (const x of o.demes) { x.introLoad = x.introLoad || {}; x.introAnc = x.introAnc || {}; } },
    // v5 → v6: metallurgy split. 'metallurgy' now means smelting & bronze and needs the new 'copper' (native copper working):
    // anyone who knew metallurgy already worked copper, at least as well and from at least as early
    5: o => { for (const x of o.demes) { const lv = x.techs && x.techs.lv; if (!lv || !(lv.metallurgy > 0)) continue; lv.copper = Math.max(lv.copper || 0, lv.metallurgy);
      if (x.techT && x.techT.metallurgy !== undefined && x.techT.copper === undefined) x.techT.copper = x.techT.metallurgy + 1000; } },
  };
  // returns null when the save can be loaded (upgrading it in place), or the reason it cannot
  function migrateSave(o) {
    if (!o || !Array.isArray(o.demes)) return T('This save is damaged.');
    let v = o.v || 2; /* unversioned saves never existed, but treat them as the oldest format */
    if (v > SAVE_V) return T('This save was made by a newer version of Hominins.');
    while (v < SAVE_V) { if (!MIGRATE[v]) return T('This save is too old to load.'); MIGRATE[v](o); v++; o.v = v; }
    return null;
  }
  function serialize() {
    const demes = S.demes.filter(d => d.alive).map(d => {
      const o = {};
      for (const k in d) if (!SKIP.has(k)) o[k] = d[k];
      o.techs = { lv: Object.assign({}, d.techs.lv) };
      o.cells = packCells(d);
      return o;
    });
    return { v: SAVE_V, kindOutcomes:S.kindOutcomes,kindIslands:S.kindIslands,kindWhaling:S.kindWhaling,t: S.t, tick: S.tick, demes, lineages: S.lineages, events: S.events.slice(-300), intro: [...S.intro], D: [...S.D], F: [...S.F], rootSep: S.rootSep || {},
      trackedId: S.trackedId, nextDeme: S.nextDeme, nextLin: S.nextLin, mega: Array.from(S.mega), megaArr: S.megaArr, gHist: S.gHist,
      bridges: S.bridges, firstContact: [...S.firstContact], diseaseDone: [...S.diseaseDone], firedEvents: [...S.firedEvents],
      alleleFirst: S.alleleFirst, archeFirst: S.archeFirst, greenOn: S.greenOn, ended: S.ended, beyond: !!S.beyond, monthlySince: S.monthlySince, endHit: !!S.endHit, impacts: typeof Impacts !== 'undefined' ? Impacts.serialize(S) : null, carbon: S.carbon, contact: S.contact, contactV: S.contactV,
      hybridT: S.hybridT || {}, dzFirst: S.dzFirst || {}, milestones: S.milestones || {}, plStart: S.plStart || null, plArche: S.plArche || {}, introFirst: S.introFirst || {}, bridgeLog: S.bridgeLog || {}, worldHist: S.worldHist || [], colonised: !!S.colonised, gameStock: S.gameStock, clear: S.clear, pasture: S.pasture, burn: S.burn, places: S.places, scenario: S.scenario, t0: S.t0, mode: S.mode || { guided: false, thunderdome: false },
      sHistCols: [...TRAIT_KEYS, ...ALLELE_KEYS], // column names of d.sHist rows, so charts survive new traits/genes
      states: typeof States !== 'undefined' ? States.serialize() : null, /*states:ser*/
      histFarmYield: S.histFarmYield ? Array.from(S.histFarmYield) : undefined,
      histFields: S.histFields || undefined,
      reich: S.reich || null, // ancient-DNA bookkeeping: tag epochs, replacement waves, ghost populations
      pan: S.pan || [], // pandemic-class strains (js/disease.js): origin, time, severity, peoples reached
      frames: S.frames || {}, // ancestry reference frames: the items of the 2 Ma and 400 ka frames (lineages carry deep / f4)
      timers: { lastClimT: S.lastClimT, lastGT: S.lastGT, lastStructT: S.lastStructT, lastNameT: S.lastNameT, lastAIT: S.lastAIT, lastHistT: S.lastHistT } };
  }
  function deserialize(o) {
    const why = migrateSave(o); /* before anything is touched: a save that cannot be loaded leaves the running game as it is */
    if (why) { log('record', T('Could not load the save: {why}', { why }), null, null, false); return false; }
    // Historical builds also produced v7 saves before clades were introduced.
    for (const lineage of o.lineages) lineage.clade ??= 'homo';
    const clades = new Map(o.lineages.map(l => [l.id,l.clade]));
    for (const d of o.demes) d.clade ??= clades.get(d.lineage) || 'homo';
    S.kindOutcomes=o.kindOutcomes||{};S.kindIslands=o.kindIslands||[];S.kindWhaling=!!o.kindWhaling;
    S.t = o.t; S.tick = o.tick; S.lineages = o.lineages; S.events = o.events; S.intro = new Map(o.intro); S.D = new Map(o.D); S.F = new Map(o.F || []); S.rootSep = o.rootSep || {};
    S.trackedId = o.trackedId; S.nextDeme = o.nextDeme; S.nextLin = o.nextLin; S.mega.set(o.mega); S.megaArr = o.megaArr; S.gHist = o.gHist;
    S.bridges = o.bridges; S.firstContact = new Set(o.firstContact); S.diseaseDone = new Set(o.diseaseDone); S.firedEvents = new Set(o.firedEvents);
    S.alleleFirst = o.alleleFirst; S.archeFirst = o.archeFirst; S.greenOn = o.greenOn; if (typeof Impacts !== 'undefined') Impacts.deserialize(S, W, o.impacts); S.ended = o.ended; S.beyond = !!o.beyond; S.monthlySince = o.monthlySince ?? null; S.endHit = o.endHit != null ? !!o.endHit : !!(o.ended || o.beyond); /* older saves: an ended or projected game has reached its end */
    S.contact.set(o.contact); S.contactV.set(o.contactV);
    S.hybridT = o.hybridT || {}; S.dzFirst = o.dzFirst || {}; S.milestones = o.milestones || {}; S.plStart = o.plStart || null; S.plArche = o.plArche || {}; S.introFirst = o.introFirst || {}; S.bridgeLog = o.bridgeLog || {}; S.introAgg = {}; S.worldHist = o.worldHist || []; S.colonised = !!o.colonised;
    S.histFarmYield = o.histFarmYield?.length === N ? Float32Array.from(o.histFarmYield) : null;
    S.histFields = o.histFields || null;
    S.reich = o.reich || null; // older saves: rebuilt from scratch (father/mother lines start equal to the genome, see uniInit)
    S.pan = Array.isArray(o.pan) ? o.pan : []; // older saves: no pandemic-class strain under way
    if (o.gameStock) { S.gameStock.set(o.gameStock); S.clear.set(o.clear); S.pasture.set(o.pasture); S.burn.set(o.burn); S.places = o.places || []; }
    S.scenario = o.scenario || '1ma'; S.t0 = o.t0 || 1000000; S.mode = Object.assign({ guided: false, thunderdome: false, endDate: '2026' }, o.mode || {}); /* older saves: both modes off */ W.doverRidge = S.t > 450000;
    framesInit(o); // older saves: the frames are rebuilt from the lineage records
    Object.assign(S, o.timers);
    S.demes = o.demes.map(x => {
      const c = new Culture(); c.lv = x.techs.lv; x.techs = c;
      unpackCells(x);
      { let nc = 0; for (let c = 0; c < N; c++) if (x.dens[c] > 0) nc++; x.cells = nc; } /* the occupied-cell count shares its name with the packed cells and is lost in packing: without it the life table went NaN on load and the next step emptied the world */
      x.K = new Float32Array(N); x.kr1 = -1; x.kDirty = true; x.m = null;
      x.techT ||= {};
      for (const id of x.techs) x.techT[id] ??= S.t; // oldest verifiable date for undated traditions in legacy saves
      fillTraits(x);
      return x;
    });
    if (S.mode.manyKinds) for (const d of S.demes) {
      if (d.kindTraits) continue;
      const parent = deme(d.splitFrom);
      if (parent?.kindTraits && sameClade(parent,d)) ManyKinds.inherit(d,parent);
      else ManyKinds.establish(d);
    }
    repairNumberedLineages();
    { // Statistics rows are positional: remap them by column name when traits or genes were added since the save (older saves: start afresh)
      const cur = [...TRAIT_KEYS, ...ALLELE_KEYS], old = o.sHistCols;
      if (!old) { for (const d of S.demes) d.sHist = []; }
      else if (old.join() !== cur.join()) { const ix = cur.map(k => old.indexOf(k)); for (const d of S.demes) if (d.sHist) d.sHist = d.sHist.map(r => [r[0], r[1], r[2], ...ix.map(i => i >= 0 ? r[3 + i] : 0)]); }
    }
    S.carbon = Object.assign(carbonFresh(), o.carbon || {}); // older saves: no human forcing yet
    if (!S.carbon.tip || !S.carbon.tip.sheets) S.carbon.tip = Object.assign(tipFresh(), S.carbon.tip || {});
    climFields(true);
    const st = forcedClimate(S.t); S.climate = st;
    W.updateLand(st.sl); W.updateClimate(st); S.lastEvKey = st.events.map(e => e.id).join(',');
    for (const d of S.demes) {
      if (!d.nbLv) restoreNeighbourLevels(d);
      retireFigures(d);
      if (d.arche.has('dwarves') && d.env.mountain === undefined) computeK(d); // assess an older save's highland homeland before checking retention
      updateArche(d); computeK(d);
    }
    if (typeof States !== 'undefined') {
      States.deserialize(o.states); /*states:deser*/
      if (typeof HistoryStarts !== 'undefined') HistoryStarts.START[S.scenario]?.updateTownNames?.(S, States);
    }
    if (o.states && typeof HistoryAnnals !== 'undefined' && typeof States !== 'undefined') HistoryAnnals.backfill(S, States);
    const tr = deme(S.trackedId); if (tr) { S.EP = tr.EP; S.CP = tr.CP; fixName(tr); } /* older saves: fix the guided people's name from now on */
    if (tr && !S.plStart) { /* older saves: your people are the group you guide and its living offshoots; milestones they already meet are not offered */
      for (const d of S.demes) { let y = d, k = 0; while (y && k++ < 40) { if (y.id === tr.id) { if (d !== tr) { d.pl = true; d.archeSt = [...d.arche]; } break; } y = y.splitFrom !== undefined ? deme(y.splitFrom) : null; } }
      markPl(tr); for (const d of S.demes) if (d.pl && !S.plStart.regions.includes(d.region)) S.plStart.regions.push(d.region);
    }
    emit('loaded');
    return true;
  }
  const START_EP = 7, START_CP = 5;
  function track(id) { const prev = deme(S.trackedId); if (prev) prev.wantSocial = null; S.trackedId = id; S.viewId = null; const d = deme(id); if (d) { S.milestones = S.milestones || {}; if (!S.plStart) { d.EP = Math.max(d.EP, START_EP); d.CP = Math.max(d.CP, START_CP); } /* a new game: a small starting bank, so the first minute has a choice */ markPl(d); S.EP = d.EP; S.CP = d.CP; fixName(d); nameDeme(d); } if (prev && prev !== d && prev.alive) nameDeme(prev); emit('tracked'); }

  Object.assign(S,{sameClade,seaRange});
  Object.assign(S, { sponsorPlan, sponsor, voyageGap, goBeyond, setSettlementPreference, settlementPreference });
  Object.assign(S, { monthlyClock, calendarMonth, monthDate, demeColor, paceMul, frontier, selectionSpend, MILESTONES, milestoneList, isMine: isPl, score, milestoneCheck, neighbours, strength, proactive, climSettle, forageReturn, warPressure, tradePressure, internalPressure, relationsOutlook, atWar, chooseBelief, monumentPressure, hybridOutlook, voyagePressure, expeditionField, domPotential, stagePressure, farmDens, reset, SCENARIOS, mortality, lifeTable, lifeCached, landUseAt, hasCereal, serialize, deserialize, foodReport, foodAccess, Culture, techCost, useOf, socialReq, buySocial, favourAllele, renameDeme: d => { if (d.nameFix) { d.nameFix = null; if (d.id === S.trackedId) fixName(d); } nameDeme(d); }, livesInState, induceAllele, MUT_COST, mutCost, favourLook, prefActive, LOOK_COST, LOOK_YEARS, sedentPressure, TECH_PRE: PRE, domOutlook, manageDom, domGuarantee, domesticateNow, cropLv, feralOf, CROP_FERAL, shareDomesticate, paddyAt, soilAt, seasonAt, foundHabitat, addCarbon, fossilLeft, carbonAir, carbonStep, forcedClimate, climFields, TIP, CARB, CARB, seasonAt, inWild, hasDomKind, planExpedition, lifewayAt, lifeMix, cropSuit, cropGain, animalSuit, capacityMap, seaCap, alpha, violence, updateArche, techAge, init, step, on, emit, log, getD, lin, deme, alive, buyTrait, buyTech, traitReq, traitCost, optima, optimaWhy, traitCap, wildGone, landmassArea, insularity, carnAt, TECH_PRE_ANY: PRE_ANY, SAVE_V, migrateSave,
    cellInfo, globalAncestry, track, Ne, intel, seaRange, effCap, stableClimate, computeK, dtFor, cellAt, compat, suggestName,
    lifeCached, lhFactor, parasiteLoad, demoTick, demoStage, demography, DEMO_STAGES, healthLv, fertTrans, TRANS_IBI, femBias, yClan, uniInit, uniBlend, blendDeme, pulseInfo, ghostsFor, ghostLabel, ancestryCline, reichState, getF, gdist, linSplitT, genetics, dnaPres, vitals, forageEff, neInst, // life history & ancient-DNA genetics
    ancOf: (d, kind) => { uniInit(d); return kind === 'y' ? d.ancY : kind === 'mt' ? d.ancMt : d.anc; },
    ancIn, ancShare, frameList, frameItem, frameName, frameOn, FRAME_T, // ancestry in the reference frames of 2 Ma and 400 ka
    linCommon: linC, linName: linN, locCommon, locSci, PN }); // display helpers: localised lineage names and transliterated proper names
  Object.assign(S, { townSite, capacityAt, capLimits, limitMap, LIMITS, corridors, landmassId: c => landmasses().id[c] }); /*legible:api*/
  Object.assign(S, { stanceCost, stancePush, stV, stM, alpha, selPull, selHold, flowPull, traitForecast, nicheOverlap, lineageFlow, NICHE_LOW, NICHE_FLOOR, ECOTYPES, HIGH_ALT, branchOffers, followBranch, BRANCH_WINDOW }); // ecotypes, niches & branches
  Object.assign(S, { EP_CAP, CP_SOFT, CP_HARD, splitOutlook, regionSplitShare, investIn, MAX_DEMES, PL_RESERVE, splitOff }); // population structure & branching (splitOff: states-identity.js ethnogenesis)
  Object.defineProperty(S, 'farmAge', { get: farmAge, configurable: true }); // does anyone farm? (wakes the state layer; see clockFor)
  Object.assign(S, { farmYears, PROTO_FARM, STATE_FARM, KNOW_IND, knowRate, CP_SKILLS, CP_POP }); // the farming-age ladder (see farmYears), recorded knowledge and tradition-point income (see accrue)
  Object.assign(S, { condRate, techPremium, PREM_REF, PREM_MAX, GUIDED_MUL }); // game modes and the conditions premium on skills (see techPremium)
  Object.assign(S, { mhcFounder, mhcSmallNe, mhcUnion, mhcFall, MHC_K, MHC_N0 }); /*mhc:api*/ // immune diversity & population history
  return S;
})();
