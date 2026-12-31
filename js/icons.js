// Custom icon set (assets/icons, see docs/icon-requests*.md) swapped in for the emoji the game's code still writes.
// Works as a DOM post-processor: every emoji in the interface is replaced by the matching icon, chosen by context
// (a ⚔ is a war in the chronicle, a warrior cult among beliefs, a warlord among great figures…). Canvas text,
// <select> options and attributes are left alone. Emoji without an icon yet stay as emoji.
(function () {
  const D = window.ICON_DATA || { cat: {}, alias: {} };
  const BASE = '';
  const resolve = id => Object.hasOwn(D.cat, id) ? id : Object.hasOwn(D.alias, id) && Object.hasOwn(D.cat, D.alias[id]) ? D.alias[id] : null;
  const has = id => !!resolve(id);
  // language-aware text matching: an English fragment also matches its translation (a dictionary key in lang-zh-*.js)
  const TR = s => (typeof window.T === 'function' ? window.T(s) : s);
  const inc = (txt, s) => txt.includes(s) || (TR(s) !== s && txt.includes(TR(s)));
  const starts = (txt, s) => txt.startsWith(s) || (TR(s) !== s && txt.startsWith(TR(s)));

  // ---- default meaning of each emoji ----
  const DEF = {
    '💻': 'skill-computing', '⚙': 'skill-automation', '🔗': 'skill-supply', '🧫': 'skill-biomed',
    '🌻': 'skill-gecrops', '🏢': 'skill-cea', '⚛': 'skill-fusion', '🏳': 'skill-govern', '🧓': 'skill-lifeext',
    '♻': 'skill-cleanfuel', '🌬': 'skill-renewables', '🧲': 'skill-ccs', '🛰': 'skill-geoeng',
    '🌏': 'state-climate-accord', '💨': 'state-pollution', '🏔': 'event-ice-sheet-collapse',
    '🟫': 'event-permafrost-thaw', '⛈': 'event-amoc-collapse', '🚱': 'event-monsoon-failure',
    '🫠': 'event-deadly-heat', '🥵': 'event-termination-shock', '🥶': 'policy-cool-world',
    '♨': 'policy-warm-world', '🛢': 'policy-burn-everything', '🕵': 'policy-sabotage-accord',
    '🪐': 'ui-space-reach', '☄': 'event-impact', '🌞': 'event-solar-storm',
    // Carrying capacity (docs/icon-requests-12.md)
    '⚗': 'skill-fertiliser',
    '🔬': 'skill-breeding',
    '🏗': 'skill-pumps',
    '💊': 'skill-vaccines',
    '💾': 'ui-save', '🔒': 'ui-locked', '🏆': 'ui-milestone-done', '🦕': 'ui-living-fossil', 'ⓘ': 'ui-info',
    '🧬': 'event-genetic', '💡': 'event-culture', '⛵': 'relation-voyage', '🧠': 'trait-brain', '🍖': 'tab-ecology', '👥': 'tab-society',
    '★': 'event-destiny', '🌡': 'event-climate', '✝': 'event-extinction', '🤝': 'relation-trade', '🧭': 'event-migration', '🦣': 'skill-mammoths',
    '☠': 'event-disaster', '📍': 'event-record', '⚔': 'relation-war', '🏛': 'event-civilization', '🌾': 'crop-wheat', '🐄': 'animal-cattle',
    '🌊': 'event-lost-at-sea', '🌳': 'destiny-guardians', '🍄': 'destiny-halflings', '⛏': 'destiny-dwarves', '🌿': 'figure-healer', '🌑': 'destiny-morlocks',
    '🦴': 'skill-bone', '⛰': 'destiny-giants', '❄': 'skill-snowshoe', '☮': 'destiny-peace-folk', '🐺': 'destiny-wolf-kin', '🐎': 'animal-horse',
    '🍃': 'destiny-leaf-eaters', '🧊': 'destiny-frost-giants', '☀': 'belief-sky-gods', '🏹': 'skill-projectile', '🏯': 'destiny-hermit-kingdom',
    '🌍': 'destiny-ancestor-of-all', '⚓': 'skill-seatrade', '🪶': 'destiny-affluent', '⌛': 'destiny-methuselahs', '🕯': 'belief-ancestors',
    '🦌': 'food-large-game', '🌀': 'belief-mystery-cult', '🔮': 'figure-seer', '📜': 'skill-writing', '👑': 'place-capital', '🐇': 'food-small-game',
    '🐟': 'food-fish', '🥔': 'crop-potato', '🌰': 'food-nuts', '🍒': 'food-fruit', '🍯': 'food-honey', '🥬': 'food-greens', '🌽': 'crop-maize',
    '♛': 'social-harem', '⚭': 'social-promiscuous', '⚯': 'social-mixed', '♡': 'social-monogamy', '⚘': 'social-cooperative',
    '◌': 'social-solitary', '♁': 'social-matrilineal', '♫': 'social-display',
    '🐕': 'animal-dog', '🗿': 'skill-monuments', '🦅': 'state-empire', '🍚': 'crop-rice', '🌱': 'crop-sorghum', '🍌': 'crop-taro', '🐐': 'animal-sheep-goat',
    '🐖': 'animal-pig', '🐓': 'animal-chicken', '🐪': 'animal-camel', '🐫': 'animal-camel', '🦙': 'animal-llama', '🐂': 'animal-yak', '🕊': 'relation-peace',
    '🏚': 'place-ruin', '🔥': 'skill-fire', '🪨': 'skill-acheulean', '🪵': 'skill-raft', '⛺': 'skill-shelter', '🧥': 'skill-clothing', '🪓': 'skill-hafting',
    '🐚': 'skill-symbolism', '🪡': 'skill-tailored', '🛶': 'skill-boats', '🔁': 'skill-exchange', '🧺': 'skill-storage', '🐑': 'skill-pastoralism',
    '⚒': 'skill-metallurgy', '🏭': 'skill-industry', '🕸': 'skill-nets', '⚱': 'skill-burial', '🕳': 'skill-caves', '🍂': 'skill-firestick', '👐': 'skill-labour',
    '🥣': 'skill-grinding', '🎵': 'skill-music', '🔪': 'skill-microliths', '🚣': 'skill-kayaks', '🏺': 'skill-pottery', '🏘': 'skill-protocities',
    '🛕': 'state-temple-economy', '💧': 'skill-irrigation', '🏰': 'skill-fortification', '🧾': 'state-census', '⚖': 'state-law-code', '🪙': 'state-coinage',
    '🛣': 'state-road', '🛡': 'state-standing-army', '🧱': 'state-frontier', '💰': 'state-tax', '🎓': 'state-bureaucracy', '💍': 'state-marriage-alliance',
    '⛓': 'state-vassal', '🎁': 'state-tribute', '🦢': 'charge-bird',
    // batch 9 (docs/icon-requests-9.md)
    '⚠': 'ui-warning', '⛔': 'ui-blocked', '👁': 'ui-viewing', '⏭': 'ui-next-opportunity', '🟦': 'ui-habitable-gain', '🟥': 'ui-habitable-loss',
    '🚶': 'ui-overland', '↗': 'ui-cline', '⟳': 'ui-turnover', '♥': 'ui-look-favoured', '✓': 'ui-ready-to-learn', '⛪': 'event-church-marriage',
    '👻': 'gene-ghost-ancestry', '🦠': 'disease-novel', '🦟': 'disease-malaria', '🪰': 'disease-sleeping-sickness', '🐌': 'disease-schistosomiasis',
    '🪱': 'disease-worms', '🐀': 'disease-plague', '🫁': 'disease-tuberculosis', '🩹': 'disease-leprosy',
    '🦉': 'destiny-night-folk', '🐒': 'destiny-canopy-folk', '💤': 'destiny-winter-sleepers', '✦': 'destiny-superhumans', '⬡': 'destiny-hive',
    '🗡': 'relation-internal-strife', '🗣': 'policy-assimilate', '✊': 'state-rebellion', '🚫': 'state-embargo',
    '🚩': 'ui-expedition', '🎯': 'ui-pick-target',
    '✒': 'event-renamed', '▶': 'ui-speed-1', '⏩': 'ui-speed-4', '⏸': 'ui-pause',
    '💀': 'disease-smallpox', '🔴': 'disease-measles', '👶': 'taboo-infanticide', '🤱': 'taboo-postpartum', '🔀': 'taboo-exogamy', '🍺': 'taboo-alcohol',
    '🏕': 'lifeway-forager', '🐾': 'ui-domesticates', '🔺': 'skill-levallois',
    '❦': 'social-female-bonded', '🫚': 'crop-manioc', '⏳': 'state-emergency-rule', '🏙': 'end-cities',
    '🌫': 'end-lost-to-time', '🔣': 'end-undeciphered', '🗺': 'end-regions', '🚪': 'state-withdrawal',
    '🌐': 'skill-intlorder', '📯': 'state-call-to-arms', '🙈': 'ui-blocked', '♟': 'state-proxy-war',
    '🕍': 'skill-salvation', '✨': 'figure-seer', '🕌': 'skill-religion', '🙏': 'policy-state-cult',
    '📿': 'state-missionary', '🎖': 'state-general', '🩸': 'state-descent', '💞': 'social-harem',
    '🗳': 'state-election', '🧩': 'state-dynastic-union', '🧒': 'state-regency', '🗝': 'charge-key',
    '🌎': 'event-colony', '✋': 'ui-blocked', '😠': 'state-grievance', '☢': 'skill-nuclear',
    '⭐': 'state-superpower', '💣': 'skill-totalwar', '😩': 'state-war-weariness', '🐉': 'state-empire',
    '🏠': 'charge-roundhouse', '🤲': 'state-asylum', '🌵': 'event-sahara-dries', '💔': 'trade-broken-route',
    '⚡': 'skill-electricity', '🛞': 'skill-chariots', '☸': 'skill-salvation', '🏇': 'skill-stirrups',
    '✉': 'skill-embassies', '📰': 'skill-printing', '🏦': 'skill-companies', '🪖': 'skill-conscription',
    '💱': 'skill-banking', '💥': 'skill-gunpowder', '🚂': 'skill-railways', '📟': 'skill-telegraph',
    '🏫': 'skill-schooling', '💉': 'skill-publichealth', '📻': 'skill-massmedia', '🌶': 'charge-clove-sprig',
    '🧵': 'trade-silk', '🏬': 'state-market', '🚢': 'skill-oceanships', '🎲': 'ui-random-design',
  };
  // context-specific meanings
  const EVENT = { '🧬': 'event-genetic', '💡': 'event-culture', '⛵': 'event-colony', '🌊': 'event-lost-at-sea', '🐄': 'event-domestication-animal', '🌾': 'event-domestication-crop',
    '☠': 'event-disaster', '🦣': 'event-ecology', '★': 'event-destiny', '🏛': 'event-civilization', '⚔': 'event-conflict', '🤝': 'event-contact', '🧭': 'event-migration',
    '🏚': 'state-collapse', '👑': 'state-state', '🦅': 'state-empire', '🐎': 'state-nomad-confederation', '🔥': 'state-rebellion', '💔': 'state-collapse', '🗡': 'death-violence-within' };
  const BELIEF = { '🕯': 'belief-ancestors', '🦌': 'belief-animism', '🌾': 'belief-earth-mother', '☀': 'belief-sky-gods', '⚔': 'belief-warrior-cult', '🌀': 'belief-mystery-cult' };
  const FIGURE = { '💡': 'figure-innovator', '🔮': 'figure-seer', '⚔': 'figure-warlord', '🌿': 'figure-healer', '🧭': 'figure-wayfinder', '📜': 'figure-lawgiver', '👑': 'figure-great-mother' };
  const DESTINY = { '🍄': 'destiny-halflings', '⛏': 'destiny-dwarves', '🌿': 'destiny-elves', '🌑': 'destiny-morlocks', '🦴': 'destiny-cannibals', '⛰': 'destiny-giants', '❄': 'destiny-wildmen',
    '🌊': 'destiny-sea-nomads', '⚔': 'destiny-brutes', '☮': 'destiny-peace-folk', '🐺': 'destiny-wolf-kin', '🐎': 'destiny-horse-lords', '🍃': 'destiny-leaf-eaters', '🧊': 'destiny-frost-giants',
    '☀': 'destiny-dune-walkers', '🏹': 'destiny-amazons', '🧬': 'destiny-chimera', '🦣': 'destiny-mammoth-riders', '🌳': 'destiny-guardians', '🏯': 'destiny-hermit-kingdom',
    '🌍': 'destiny-ancestor-of-all', '⚓': 'destiny-sea-traders', '🪶': 'destiny-affluent', '⌛': 'destiny-methuselahs', '🧠': 'destiny-superhumans',
    '✦': 'destiny-superhumans', '⬡': 'destiny-hive', '🦉': 'destiny-night-folk', '🐒': 'destiny-canopy-folk', '💤': 'destiny-winter-sleepers' };
  const FOOD = { '🦌': 'food-large-game', '🐇': 'food-small-game', '🐟': 'food-fish', '🥔': 'food-tubers', '🌾': 'food-seeds', '🌰': 'food-nuts', '🍒': 'food-fruit', '🍯': 'food-honey',
    '🥬': 'food-greens', '🌽': 'food-crops', '🐄': 'food-herds' };
  const DOM = { '🫚': 'food-tubers', '🌾': 'crop-wheat', '🍚': 'crop-rice', '🌿': 'crop-millet', '🌱': 'crop-sorghum', '🌽': 'crop-maize', '🥔': 'crop-potato', '🍌': 'crop-taro', '🐐': 'animal-sheep-goat',
    '🐄': 'animal-cattle', '🐖': 'animal-pig', '🐓': 'animal-chicken', '🐎': 'animal-horse', '🐪': 'animal-camel', '🦙': 'animal-llama', '🐂': 'animal-yak', '🦌': 'animal-reindeer', '🐕': 'animal-dog' };
  const POINTS = { '🧬': 'ui-evolution-points', '💡': 'ui-culture-points', '⛵': 'ui-voyage-reach' };
  const RELATION = { '⚔': 'relation-war', '🤝': 'relation-trade', '⛵': 'relation-voyage', '🧬': 'relation-hybrid', '🗿': 'skill-monuments' };
  // institutions from the states phase that reuse existing state drawings
  const SKILL_ALIAS = { shore: 'food-fish', empire: 'state-empire', census: 'state-census', granaries: 'state-granary', canals: 'state-canal', lawcode: 'state-law-code', coinage: 'state-coinage',
    roads: 'state-road', standing: 'state-standing-army', frontier: 'state-frontier', bureaucracy: 'state-bureaucracy', governors: 'state-province',
    }; /* Skills with dedicated artwork resolve by their own id. */

  // phase 2 (states) contexts
  const STATE_UI = { '🐫': 'trade-caravan', '⛵': 'trade-sea', '⛏': 'resource-metal', '🪵': 'resource-timber', '🐎': 'resource-horses', '🎲': 'ui-random-design' };
  const POLICY = { walls: 'policy-walls', tribute: 'policy-tribute', forward: 'policy-forward', cult: 'policy-state-cult', tolerant: 'policy-tolerance', syncretic: 'policy-syncretism',
    assimilate: 'policy-assimilate', autonomy: 'policy-autonomy', coerce: 'policy-coerce', primo: 'policy-primogeniture', partible: 'policy-partible', elective: 'policy-elective' };
  // chronicle entries that share an emoji are told apart by their wording
  function stateEvent(txt, e) {
    const T = s => inc(txt, s);
    if (e === '👑') return T('The first state') ? 'event-first-state' : T('moves its capital') ? 'event-capital-moved' : T('You now guide') ? 'tab-realm' : 'event-state-born';
    if (e === '🦅') return T('carcass') ? 'shadow-vulture' : 'event-first-empire';
    if (e === '🐎') return T('Shadow empire') || T('confederate') ? 'shadow-mirror' : T('Conquest dynasty') ? 'event-conquest-dynasty' : null;
    if (e === '🏚') return T('dissolves into its tribes') ? 'event-dissolution' : T('Collapse') || T('is no more') ? 'event-collapse' : null;
    if (e === '🔥') return T('Civil war') ? 'event-civil-war' : null;
    if (e === '💔') return T('relig') ? 'fault-religious' : T('heirs') || T('succession') ? 'fault-succession' : T('subject peoples') || T('rising') ? 'fault-ethnic' : T('cut off') || T('across the') ? 'fault-geographic' : T('overextended') || T('overextension') ? 'fault-overextension' : 'event-secession';
    if (e === '🌾') return T('strains') ? 'event-climate-strain' : null;
    if (e === '⛓') return T('absorbs') || T('annex') ? 'event-annexation' : 'event-vassal';
    if (e === '⛵') return T('grows rich') || T('sea lanes') ? 'shadow-maritime' : null;
    if (e === '🐫') return 'event-trade-link';
    if (e === '💍') return 'event-reunion';
    if (e === '🏺') return T('ruins') || T('revive') || T('heir to') ? 'event-revival' : null;
    if (e === '🗡') return 'event-feud';
    if (e === '🦣' && T('domesticate')) return 'animal-mammoth';
    if (T('settle') && (e === '🏘' || e === '🏛')) return 'event-sedentarised';
    return null;
  }
  // the chronicle shows one icon per event type, so specific events are recognised from their wording
  const TEXT_EV = [
    ['The first state', 'event-first-state'], ['The first empire', 'event-first-empire'], ['City-state:', 'event-city-state'], ['Secondary state', 'event-state-born'],
    ['A state is born', 'event-state-born'], ['moves its capital', 'event-capital-moved'], ['Conquest dynasty', 'event-conquest-dynasty'], ['as a vassal', 'event-vassal'],
    ['becomes a vassal', 'event-vassal'], ['absorbs', 'event-annexation'], ['strains', 'event-climate-strain'], ['Shadow empire', 'shadow-mirror'], ['carcass', 'shadow-vulture'],
    ['grows rich o', 'shadow-maritime'], ['Civil war', 'event-civil-war'], ['dissolves into its tribes', 'event-dissolution'], ['Collapse:', 'event-collapse'], ['is no more', 'event-collapse'],
    ['Trade: caravans', 'event-trade-link'], ['Trade: ships', 'event-trade-link'], ['break away', 'event-secession'], ['breaks away', 'event-secession'], ['secede', 'event-secession'],
    ['You now guide', 'tab-realm'], ['Feuds tear', 'event-feud'], ['reunite', 'event-reunion'], ['becomes the', 'event-first-empire'],
    ['Monument raised', 'skill-monuments'], ['Colony founded', 'event-colony'], ['Lost at sea', 'event-lost-at-sea'], ['domesticate', null],
  ];
  /* an emoji in a chronicle entry or map ping stands for whatever the entry names: the taboo on infanticide (👶), a destiny, a faith,
     a great figure. Matched on the item's name in the text, so one emoji can mean different things in different entries */
  function namedIcon(txt, e) {
    const low = txt.toLowerCase(), named = n => n && low.includes(String(n).toLowerCase());
    if (typeof Taboos !== 'undefined' && Taboos.DEFS && Taboos.TB_ICON) for (const k in Taboos.DEFS) {
      const D = Taboos.DEFS[k]; if (D.ic === e && Taboos.TB_ICON[k] && (named(D.n) || (k === 'incest' && named(TR('Inbreeding avoidance'))))) return Taboos.TB_ICON[k]; }
    if (typeof Bio === 'undefined') return null;
    if (Bio.ARCHETYPES && DESTINY[e]) for (const a of Bio.ARCHETYPES) if (a.ic === e && named(a.n)) return DESTINY[e];
    if (Bio.BELIEFS && BELIEF[e]) for (const k in Bio.BELIEFS) if (Bio.BELIEFS[k].ic === e && named(Bio.BELIEFS[k].n)) return BELIEF[e];
    if (Bio.FIGURES && FIGURE[e]) for (const k in Bio.FIGURES) if (Bio.FIGURES[k].ic === e && named(Bio.FIGURES[k].n)) return FIGURE[e];
    return null;
  }
  function textEvent(txt) { for (const [k, id] of TEXT_EV) if (inc(txt, k)) return id; return null; }
  function pick(el, e) {
    const at = s => el.closest(s);
    let n;
    if ((n = at('#ntMin, #tMini')) && (e === '▴' || e === '▾')) return ['ui-collapse-panel', e === '▾' ? 'button flip' : 'button'];
    if (e === '▴' || e === '▾') return [null];
    if (at('.lookfav') && e === '♡') return ['ui-look-favour', 'inline'];
    if ((n = at('.subtabs button[data-s]'))) return [{ tree: 'ui-skill-tree', dom: 'ui-domesticates', taboo: 'ui-taboos', life: 'ui-way-of-life' }[n.dataset.s] || DEF[e], 'button'];
    if ((n = at('button[data-pk][data-pv]')) && POLICY[n.dataset.pv]) return [POLICY[n.dataset.pv], 'button'];
    if ((n = at('label')) && n.querySelector('input[data-bud]')) return ['budget-' + n.querySelector('input[data-bud]').dataset.bud, 'inline'];
    if (at('#stBody, .strow, .stopts') && STATE_UI[e]) return [STATE_UI[e], 'inline'];
    if (e === '⚡' && at('#stBody .bad')) return ['ui-warning', 'inline'];
    if (at('.relline') && e === '🗡') return ['relation-internal-strife', 'inline'];
    if (at('.domc, .domrow') && e === '🦣') return ['animal-mammoth', 'inline'];
    if ((n = at('.ev, .ping'))) { const nid = namedIcon(n.textContent + ' ' + (n.dataset.tip || ''), e); if (nid && has(nid)) return [nid, at('.ping') ? 'ping' : 'inline']; }
    if ((n = at('.ev, .ping'))) { const txt = n.textContent; const id = textEvent(txt) || stateEvent(txt, e); if (id && has(id)) return [id, at('.ping') ? 'ping' : 'inline']; }
    if ((n = at('.cnode .ci')) && (n = n.closest('.cnode')) && n.dataset.id) { const sid = has('skill-' + n.dataset.id) ? 'skill-' + n.dataset.id : SKILL_ALIAS[n.dataset.id]; if (sid && has(sid)) return [sid, 'tree']; }
    if ((n = at('.tab')) && n.dataset.tab && has('tab-' + n.dataset.tab)) return ['tab-' + n.dataset.tab, 'tab'];
    if (at('.pointsRow') && POINTS[e]) return [POINTS[e], 'inline'];
    if (at('#tips, .toast') && e === '💡') return ['ui-advisor-tip', 'inline'];
    if (at('.domc, .domrow, .doms') && DOM[e]) return [DOM[e], 'inline'];
    if (at('.foodrow, .food') && FOOD[e]) return [FOOD[e], 'inline'];
    if (at('#belBox') && BELIEF[e]) return [BELIEF[e], 'inline'];
    if (at('#figBox') && FIGURE[e]) return [FIGURE[e], 'inline'];
    if (at('#tLin, #tabDes, .arche, .destiny') && DESTINY[e]) return [DESTINY[e], 'inline'];
    if (at('.relline') && RELATION[e]) return [RELATION[e], 'inline'];
    if (at('.ping')) return [EVENT[e] || DEF[e], 'ping'];
    if (at('.ev, #events') && EVENT[e]) return [EVENT[e], 'inline'];
    if (at('#tip') && at('.cnode')) return [DEF[e], 'inline'];
    return [DEF[e], 'inline'];
  }
  // Appearance follows local adoption, rather than imposing a global calendar.
  function capitalId(place) {
    const P = typeof States !== 'undefined' && States.by(place.polity ?? place.polityWas);
    const d = typeof Sim !== 'undefined' && Sim.deme(P ? P.deme : place.deme);
    const level = id => P && P.inst ? P.inst[id] || 0 : d && d.techs ? d.techs.level(id) : 0;
    if ((level('computing') >= 0.5 && level('automation') >= 0.5) || level('fusion') >= 0.5) return 'place-capital-future';
    if (level('steam') >= 0.5 || level('electricity') >= 0.5) return 'place-capital';
    if (level('stirrups') >= 0.5 || level('gunpowder') >= 0.5 || level('printing') >= 0.5) return 'place-capital-medieval';
    return 'place-capital-ancient';
  }
  const PX = { inline: 16, tree: 22, tab: 22, ping: 26, button: 18 };
  function img(id, ctx, alt) {
    const r = resolve(id); if (!r) return null;
    const c = D.cat[r], p = BASE + c + '/' + r;
    const im = document.createElement('img');
    im.className = 'ico ' + ctx.split(' ').map(x => x === 'flip' ? 'ico-flip' : 'ico-' + x).join(' '); im.alt = alt; im.draggable = false; ctx = ctx.split(' ')[0];
    im.src = ICON_URL(p + (PX[ctx] > 20 ? '@24.png' : '@16.png'));
    im.srcset = `${ICON_URL(p + '@16.png')} 16w, ${ICON_URL(p + '@24.png')} 24w, ${ICON_URL(p + '@32.png')} 32w, ${ICON_URL(p + '.png')} 128w`;
    im.sizes = PX[ctx] + 'px';
    return im;
  }
  const RE = /(\p{Extended_Pictographic}|[❦ⓘ★♛⚭⚯♡⚘◌♁♫▴▾✦⬡⟳✓])️?/gu; /* ▲ ▼ stay text: their chips colour them green and red */
  const SKIP = 'select, option, textarea, input, script, style, svg, canvas, .noico, #modalCard .noico, [data-icon]'; /* [data-icon] slots name their icon (decorate) */
  function processText(t) {
    const s = t.nodeValue; RE.lastIndex = 0; if (!s || !RE.test(s)) return; RE.lastIndex = 0;
    const el = t.parentElement; if (!el || el.closest(SKIP)) return;
    const frag = document.createDocumentFragment(); let last = 0, changed = false, m;
    while ((m = RE.exec(s))) {
      const e = m[1], [id, ctx] = pick(el, e), im = id && img(id, ctx, e);
      if (!im) continue;
      if (m.index > last) frag.appendChild(document.createTextNode(s.slice(last, m.index)));
      frag.appendChild(im); last = m.index + m[0].length; changed = true;
    }
    if (!changed) return;
    if (last < s.length) frag.appendChild(document.createTextNode(s.slice(last)));
    t.parentNode.replaceChild(frag, t);
  }
  function walk(root) {
    if (root.nodeType === 3) { processText(root); return; }
    if (root.nodeType !== 1 || root.closest && root.closest(SKIP)) return;
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), list = [];
    while (tw.nextNode()) list.push(tw.currentNode);
    for (const t of list) processText(t);
  }
  // fixed controls whose glyphs are not emoji
  function controls() {
    const set = (sel, id, ctx) => { const el = document.querySelector(sel); if (!el || el.querySelector('img.ico')) return; const im = img(id, ctx || 'button', el.textContent.trim()); if (im) { el.textContent = ''; el.appendChild(im); } };
    document.querySelectorAll('#speed button').forEach(b => { if (b.querySelector('img.ico')) return; const id = { 0: 'ui-pause', 1: 'ui-speed-1', 2: 'ui-speed-2', 3: 'ui-speed-3', 4: 'ui-speed-4' }[b.dataset.s]; const im = id && img(id, 'button', b.textContent); if (im) { b.textContent = ''; b.appendChild(im); } });
    set('#saveBtn', 'ui-save'); set('#tFocus', 'ui-fly-to'); set('#tSwitch', 'ui-switch');
    const logo = document.querySelectorAll('.logo'); logo.forEach(l => { if (l.querySelector('img.ico')) return; const im = img('ui-logo', l.classList.contains('big') ? 'ping' : 'button', '◐'); if (im) { l.textContent = ''; l.appendChild(im); if (l.classList.contains('big')) { im.sizes = '64px'; im.classList.add('ico-big'); } } });
    const bt = { tree: 'ui-phylogeny', clim: 'ui-climate-record', pops: 'ui-populations', stats: 'ui-statistics' };
    document.querySelectorAll('.btab[data-b]').forEach(b => { const id = bt[b.dataset.b]; if (!id || b.querySelector('img.ico')) return; const im = img(id, 'inline', ''); if (im) b.prepend(im); });
  }
  // icons added in front of text-only labels and buttons
  const STAT_LABEL = { 'Legitimacy': 'stat-legitimacy', 'Cohesion': 'stat-cohesion', 'Asabiyya': 'stat-asabiyya', 'Revenue': 'stat-revenue', 'Tax rate': 'stat-tax-rate',
    'Legibility': 'stat-legibility', 'Reach': 'stat-reach', 'Elite pressure': 'stat-elite', 'Overextension': 'stat-overextension', 'Army': 'stat-army', 'Granaries': 'stat-granaries', 'Roads': 'stat-roads' };
  const LAYER_HEAD = [['Wild ancestors', 'layer-wild-ancestors'], ['Legibility', 'layer-legibility'], ['State pressure', 'layer-state-pressure'], ['States', 'layer-states']];
  let statTr = null; // translated label → icon id, built once the dictionaries are loaded
  const statId = s => STAT_LABEL[s] || (statTr || (statTr = Object.fromEntries(Object.keys(STAT_LABEL).map(k => [TR(k), STAT_LABEL[k]]))))[s];
  const REALM_SUB = { ovr: 'realm-overview', pol: 'realm-policy', sub: 'realm-subjects', for: 'realm-foreign', ann: 'realm-annals', sym: 'realm-flag' };
  const SOCIETY_SUB = { mate: 'ui-family-group', rel: 'ui-neighbours', bel: 'ui-beliefs', fig: 'ui-great-figures' };
  function prepend(el, id, ctx) { if (!el || el.querySelector(':scope > img.ico')) return; const im = img(id, ctx || 'inline', ''); if (im) el.prepend(im); }
  function decorate(root) {
    const q = s => (root.querySelectorAll ? root.querySelectorAll(s) : []);
    // explicit slots (<span data-icon="id" data-ictx="ping">emoji</span>): the named icon, or the emoji until it exists
    q('[data-icon]').forEach(el => { if (el.querySelector('img.ico')) return; const im = img(el.dataset.icon, el.dataset.ictx || 'inline', el.textContent); if (im) { el.textContent = ''; el.appendChild(im); } });
    q('.sttabs button[data-s]').forEach(b => REALM_SUB[b.dataset.s] && prepend(b, REALM_SUB[b.dataset.s], 'button'));
    q('#socSubs button[data-ss]').forEach(b => SOCIETY_SUB[b.dataset.ss] && prepend(b, SOCIETY_SUB[b.dataset.ss], 'button'));
    q('.stm .stml > span:first-child, .stats > div > span:first-child').forEach(s => { const id = statId(s.textContent.trim()); if (id && s.closest('#tabRealm, .realm, #stBody, [id^="tabRealm"]')) prepend(s, id); });
    q('button[data-k]').forEach(b => b.closest('.domrow') && prepend(b, 'ui-tend', 'button'));
    q('button.dnow').forEach(b => prepend(b, 'ui-domesticate', 'button'));
    q('#legend .lgt').forEach(b => prepend(b, 'ui-legend'));
    q('#legend .lgb > div:first-child').forEach(dv => { const h = LAYER_HEAD.find(([t]) => starts(dv.textContent, t)); if (h) prepend(dv, h[1]); });
    q('#flMatch').forEach(b => prepend(b, 'ui-match-colour', 'button'));
    q('.lbl').forEach(l => { if (starts(l.textContent, 'Survival by age')) prepend(l, 'stat-life-table'); });
  }
  function start() {
    controls(); walk(document.body); decorate(document.body);
    let queued = new Set(), pending = false;
    const flush = () => { pending = false; const q = [...queued]; queued.clear(); for (const n of q) if (n.isConnected) { walk(n); if (n.nodeType === 1) decorate(n.parentElement || n); } };
    new MutationObserver(ms => {
      for (const m of ms) {
        if (m.type === 'characterData') queued.add(m.target);
        else for (const n of m.addedNodes) if (!(n.nodeType === 1 && n.tagName === 'IMG')) queued.add(n);
      }
      if (!pending && queued.size) { pending = true; flush(); }
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
    setInterval(controls, 3000);
  }
  // Localised prose is all the earliest save format kept for crises.
  function eventText(e) {
    if (e.crisis || !e.text) return e.text;
    const m = /^Plague or famine strike (.+): the population falls by (\d+)%\.$/.exec(e.text)
      || /^瘟疫或饥荒侵袭(.+)：人口减少(\d+)%。$/.exec(e.text);
    if (!m) return e.text;
    const template = TR('An earlier census of {p} recorded a {x}% fall in average population density. The cause is unknown.');
    return template.replace(/\{(p|x)\}/g, (_, k) => m[k === 'p' ? 1 : 2]);
  }
  function eventSlot(e, fallback, ctx = 'inline') {
    let id = resolve(e.iconId);
    if (!id && (e.type === 'disaster' || e.icon === '☠')) {
      const txt = e.text || '';
      if (/^Plague or famine strike |^瘟疫或饥荒侵袭/.test(txt)) id = 'event-population-decline';
      else if (/^Famine[ :]|^饥荒/.test(txt)) id = 'event-famine';
      else if (/^War and devastation strike |^战争与破坏/.test(txt)) id = 'death-warfare';
      else if (/^Kuru:|库鲁病/.test(txt)) id = 'event-kuru';
      else if (/^Agricultural collapse:|^农业崩溃/.test(txt)) id = 'event-agri-collapse';
      else if (typeof Disease !== 'undefined') {
        const p = Disease.P.find(p => txt.toLowerCase().includes(p.n.toLowerCase()));
        if (p) id = Disease.diseaseEvent(p.id).iconId;
      }
    }
    if (id) return '<span data-icon="' + id + '" data-ictx="' + ctx + '"></span>';
    const token = e.icon || fallback;
    return typeof token === 'string' && !/[<>&"']/.test(token) ? token : '';
  }
  window.Icons = { img, resolve, pick, walk, eventSlot, eventText, capitalId };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
