// Ecological preferences for newly chosen emblems. Heritage and manual designs
// remain valid even after borders, climate or rulers change.
'use strict';
const FlagSymbols = (() => {
  const groups = {
    original: 'sun star star8 crescent disc ring cross tower crown tree horns eye wheel labrys lotus mountain wave bird bow spears',
    heraldic: 'lion griffin stag horse wolf bear boar serpent scorpion bee fish turtle crane crab octopus hand flame key anchor thunderbolt',
    palaeolithic: 'bison mammoth aurochs woolly-rhino ibex saiga reindeer owl salmon seal ostrich crocodile handaxe harpoon antler-baton shell-beads hand-stencil footprints moon-phases ochre-dots',
    neolithic: 'grain-sheaf seedling sickle polished-axe adze quern storage-jar woven-basket spindle loom ram goat domestic-cattle pig dog longhouse roundhouse dolmen pottery-spiral fertility-figurine',
    counterfactual: 'winged-bull sun-boat eye-hand twin-crescents double-serpent lion-fish winged-fish moon-crab rooted-star antlered-sun river-labyrinth triple-hearth spiral-tower lotus-throne mountain-gate seed-crown volcano-wings pearl-rays horned-moon serpent-wheel',
    nomadic: 'horse-tail-standard felt-tent horse-head galloping-horse mounted-archer recurved-bow arrow-bundle saddle stirrup lasso camel bactrian-camel yak eagle-head falcon-wing felt-knot tent-wheel tamga-fork tamga-loop horizon-sun',
    regional: 'jaguar condor maize hummingbird giraffe african-elephant baobab guineafowl rhinoceros-hornbill komodo-dragon clove-sprig rice-terraces kangaroo emu platypus boomerang frigatebird nautilus outrigger-canoe breadfruit',
  };
  const rules = {};
  for (const [group, names] of Object.entries(groups)) for (const id of names.split(' ')) rules[id] = { id, group, label: id.replace(/-/g, ' ').replace(/^./, c => c.toUpperCase()), baseWeight: 1, requiresAny: [], prefers: {}, regions: null, note: 'Broadly available.' };
  function mark(names, patch) { for (const id of names.split(' ')) Object.assign(rules[id], patch, { prefers: { ...rules[id].prefers, ...(patch.prefers || {}) } }); }
  mark('lion', { prefers: { open: 1.6, warm: 0.6 }, note: 'Broadly available; favours open country. No narrow modern-range restriction.' });
  mark('anchor crab octopus turtle', { requiresAny: ['coast'], prefers: { coast: 3 }, note: 'New automatic designs require territory on a coast.' });
  mark('fish salmon harpoon', { requiresAny: ['water'], prefers: { water: 2 }, note: 'Favours a coast, lake or river corridor.' });
  mark('seal', { requiresAny: ['coast'], prefers: { cold: 3, coast: 1 }, note: 'Coastal; favours cooler coasts.' });
  mark('shell-beads', { prefers: { coast: 3 }, note: 'Coastal preference; exchange makes shell ornaments possible inland.' });
  mark('crocodile', { requiresAny: ['crocodilian'], prefers: { 'warm-water': 4 }, note: 'Requires a warm lowland water habitat in a broadly plausible crocodilian macro-region.' });
  mark('bison', { requiresAny: ['open'], regions: [6,7,8,10,14], prefers: { open: 2 }, note: 'Open country in Eurasia or North America; a coarse historical range.' });
  mark('mammoth woolly-rhino', { requiresAny: ['cold-open'], regions: [6,7,8,10,14], prefers: { 'cold-open': 3 }, note: 'Cold open habitat in the broad Ice Age range; not an extinction simulation.' });
  mark('reindeer', { requiresAny: ['cold'], regions: [6,7,8,10,14], prefers: { cold: 3 }, note: 'Cold Eurasian or North American habitat.' });
  mark('saiga', { requiresAny: ['open'], regions: [6,7,8,10], prefers: { dry: 1, open: 2 }, note: 'Eurasian open country; the broad historical range, not modern political borders.' });
  mark('aurochs', { regions: [0,1,2,3,4,5,6,7,8,9,10,11], prefers: { open: 2, forest: 0.5 }, note: 'Broad Afro-Eurasian association; no domestic-cattle restriction.' });
  mark('ostrich', { requiresAny: ['open'], regions: [0,1,2,3,4,5,7,9], prefers: { dry: 1.5, warm: 1 }, note: 'Open African and wider historical Asian habitats.' });
  mark('ibex goat mountain mountain-gate volcano-wings', { prefers: { mountain: 3 } });
  mark('scorpion', { prefers: { dry: 2.5, warm: 1 } });
  mark('stag bear boar owl tree longhouse adze', { prefers: { forest: 2 } });
  mark('horse wolf bow spears horns ram', { prefers: { open: 1.5, pastoral: 1.5 } });
  mark('bee seedling grain-sheaf sickle quern storage-jar woven-basket loom spindle domestic-cattle pig pottery-spiral fertility-figurine', { prefers: { farming: 2 } });
  mark('wave crane lotus river-labyrinth lotus-throne sun-boat', { prefers: { water: 2.5 } });
  mark('lion-fish winged-fish moon-crab pearl-rays', { prefers: { coast: 3 }, note: 'A mythic coastal association, not a biological restriction.' });
  mark('winged-bull seed-crown rooted-star', { prefers: { farming: 1.5 } });
  mark(groups.nomadic, { baseWeight: 0.75, prefers: { pastoral: 1.2, nomadic: 2.6 }, note: 'Favoured by pastoral and nomadic lifeways; also available through cultural exchange.' });
  mark('horse-head galloping-horse mounted-archer horse-tail-standard arrow-bundle recurved-bow', { prefers: { open: 1.4 } });
  mark('eagle-head falcon-wing', { prefers: { mountain: 1.5, open: 0.7 } });
  mark('camel', { requiresAny: ['dry'], regions: [0,1,2,3,4,5,7,9], prefers: { dry: 2.5 }, note: 'Dry Afro-Eurasian habitats; pastoral and nomadic preference.' });
  mark('bactrian-camel', { requiresAny: ['dry'], regions: [5,7,8,10], prefers: { dry: 2.5, cold: 0.8 }, note: 'Dry inland Asian habitats; pastoral and nomadic preference.' });
  mark('yak', { requiresAny: ['cold-mountain'], regions: [7,8,9,10], prefers: { mountain: 2.5 }, note: 'Cool highlands in the broad Asian range; pastoral and nomadic preference.' });
  mark('jaguar condor maize hummingbird', { regionalSet: 'americas' });
  mark('giraffe african-elephant baobab guineafowl', { regionalSet: 'africa' });
  mark('rhinoceros-hornbill komodo-dragon clove-sprig rice-terraces', { regionalSet: 'indonesia' });
  mark('kangaroo emu platypus boomerang', { regionalSet: 'australia' });
  mark('frigatebird nautilus outrigger-canoe breadfruit', { regionalSet: 'oceania' });
  mark('jaguar hummingbird', { regions: [14,15], prefers: { forest: 1.6, warm: 0.6 }, note: 'American animal motif; broad habitat preferences rather than a modern national range.' });
  mark('condor', { regions: [14,15], prefers: { mountain: 2.2, coast: 0.8 }, note: 'American condor motif; favours highlands and coastal ranges.' });
  mark('maize', { regionWeights: {14:3,15:3}, prefers: { farming: 1.5 }, note: 'Strong American association, but cultivation and exchange permit use elsewhere.' });
  mark('giraffe guineafowl', { regions: [0,1,2,3], requiresAny: ['open'], prefers: { warm: 1.5 }, note: 'African open-country motif; broad historical habitat proxy.' });
  mark('african-elephant', { regions: [0,1,2,3], requiresAny: ['warm'], prefers: { forest: 1.2, open: 0.8 }, note: 'Warm African habitat; specifically the large-eared African elephant design.' });
  mark('baobab', { regions: [0,1,2,3,13], requiresAny: ['warm'], regionWeights: {0:2,1:2,2:2,3:1,13:1}, prefers: { dry: 1, open: 0.7 }, note: 'Broad baobab/boab association includes Africa, Madagascar and Australia.' });
  mark('rhinoceros-hornbill', { regions: [11], requiresAny: ['forest'], prefers: { warm: 1 }, note: 'A Sunda rainforest association for the rhinoceros hornbill.' });
  mark('komodo-dragon', { regions: [12], bounds: [-12,-5,118,123], requiresAny: ['warm'], prefers: { open: 1 }, note: 'A coarse Lesser Sunda island box, not an exact species distribution map.' });
  mark('clove-sprig', { requiresAny: ['warm'], regionWeights: {11:4,12:4,16:1}, prefers: { forest: 1.5 }, note: 'Strong Maluku/Indonesian association; exchange and suitable cultivation allow use elsewhere.' });
  mark('rice-terraces', { regionWeights: {9:1,10:2,11:3,12:3}, prefers: { farming: 1.5, mountain: 1.5, water: 0.7 }, note: 'An Asian/Indonesian farming association, not an exclusive cultural marker.' });
  mark('kangaroo', { regions: [13], prefers: { open: 2 }, note: 'A Sahul/Australian marsupial association; broad habitat model.' });
  mark('emu', { regions: [13], bounds: [-44,-10,112,155], prefers: { open: 2 }, note: 'An Australian geographic box, including historical island populations.' });
  mark('platypus', { regions: [13], bounds: [-44,-13,137,155], requiresAny: ['fresh-water'], note: 'A broad eastern Australian and Tasmanian freshwater association.' });
  mark('boomerang', { regionWeights: {13:4}, prefers: { open: 0.7 }, note: 'Strong Australian association; throwing sticks also developed in other regions.' });
  mark('frigatebird', { requiresAny: ['warm-coast'], regionWeights: {16:3,13:1.5,11:1,12:1}, note: 'A warm-ocean seabird motif with a stronger Oceanian association.' });
  mark('nautilus', { regions: [11,12,13,16], requiresAny: ['warm-coast'], note: 'A broad Indo-Pacific coastal association.' });
  mark('outrigger-canoe', { requiresAny: ['coast'], regionWeights: {16:4,13:2,11:2,12:2,1:0.8}, note: 'Favours Oceania and the Indo-Pacific, with independent invention or exchange possible elsewhere.' });
  mark('breadfruit', { requiresAny: ['warm'], regionWeights: {16:3,11:2,12:2,13:1}, prefers: { farming: 1, forest: 0.7 }, note: 'Strong Pacific/Indo-Pacific association; tropical cultivation is not geographically locked.' });
  // Technology affects fresh selections, not the validity of inherited arms.
  // Low pre-familiarity weights allow imported or imagined objects without
  // treating each motif family as a chronological era that must expire.
  function technology(names, skills, before = 0.15, after = 2.6, mode = 'any') {
    mark(names, { tech: { skills: skills.split(' '), mode, before, after } });
  }
  technology('handaxe', 'acheulean', 0.3, 1.8);
  technology('harpoon antler-baton', 'bone', 0.15, 2.2);
  technology('hand-stencil ochre-dots shell-beads', 'symbolism', 0.4, 1.8);
  technology('flame triple-hearth', 'fire', 0.3, 1.5);
  technology('bow arrow-bundle', 'projectile', 0.12, 2.4);
  technology('lasso felt-knot', 'nets', 0.15, 2.2);
  technology('grain-sheaf seedling sickle seed-crown', 'agriculture', 0.1, 2.8);
  technology('quern', 'grinding', 0.12, 2.4);
  technology('polished-axe adze', 'agriculture storage', 0.25, 2.2);
  technology('storage-jar pottery-spiral', 'pottery', 0.08, 2.5);
  technology('woven-basket', 'nets storage', 0.3, 2);
  technology('loom', 'nets agriculture', 0.15, 2.6, 'all');
  technology('spindle', 'nets pastoralism', 0.2, 2.4, 'all');
  technology('ram goat domestic-cattle pig', 'pastoralism', 0.6, 2.2);
  technology('dog', 'dogs', 0.7, 2.2);
  technology('longhouse', 'storage', 0.2, 2.5);
  technology('roundhouse felt-tent tent-wheel', 'shelter', 0.4, 2.2);
  technology('dolmen', 'monuments', 0.1, 2.8);
  technology('fertility-figurine', 'symbolism pottery', 0.3, 2.2);
  technology('anchor sun-boat', 'boats seatrade', 0.1, 2.4);
  technology('tower mountain-gate', 'fortification protocities', 0.15, 2.7);
  technology('crown', 'states', 0.6, 1.8);
  technology('spiral-tower lotus-throne', 'religion monuments', 0.2, 2.5);
  technology('wheel serpent-wheel', 'chariots', 0.18, 2.8);
  technology('horse-tail-standard saddle', 'horses', 0.1, 2.8);
  technology('mounted-archer', 'horses projectile', 0.04, 3, 'all');
  technology('recurved-bow', 'compbow', 0.06, 3.4);
  technology('stirrup', 'stirrups', 0.04, 4);
  technology('tamga-fork tamga-loop', 'pastoralism', 0.5, 2.4);
  technology('maize breadfruit', 'agriculture', 0.4, 2.6);
  technology('clove-sprig', 'agriculture exchange', 0.6, 2.2);
  technology('rice-terraces', 'agriculture irrigation', 0.12, 2.8, 'all');
  technology('boomerang', 'projectile', 0.4, 2.3);
  technology('outrigger-canoe', 'boats navigation', 0.08, 2.8);
  const ids = Object.keys(rules);
  const techIds = [...new Set(Object.values(rules).flatMap(r => r.tech ? r.tech.skills : []))];

  // These are deliberately coarse river-corridor hints: the world grid does not
  // contain a river network. They keep dry Nile/Indus capitals from being treated
  // as wholly waterless. They are not asserted species-distribution polygons.
  const riverHints = [
    [2,31,29,34], [5,18,-11,15], [22,33,67,74], [21,30,76,91],
    [8,25,99,107], [21,33,109,122], [-13,5,-74,-47], [26,35,-96,-77],
  ];
  const crocodilianRegions = new Set([0,1,2,3,4,5,9,10,11,12,13,14,15,16]);
  function context(W, P, options = {}) {
    const supplied = options.cells || P.cl || [];
    const cells = [...new Set(supplied)].filter(c => Number.isInteger(c) && c >= 0 && c < W.N && W.land[c] && (!options.owns || options.owns(c)));
    if (!cells.length && Number.isInteger(P.cap) && W.land[P.cap]) cells.push(P.cap);
    const tags = {}, regions = new Set(), regionShares = {}, habitats = [];
    const add = (tag, yes) => { if (yes) tags[tag] = (tags[tag] || 0) + 1; };
    for (const c of cells) {
      const lat = W.lat[c], lon = W.lon[c], bi = W.biome[c], elev = W.elev[c] || 0;
      const temp = Number.isFinite(W.T && W.T[c]) ? W.T[c] : 27 - Math.abs(lat) * 0.45 - elev * 0.005;
      const moist = Number.isFinite(W.M && W.M[c]) ? W.M[c] : 0;
      const coast = !!W.coast[c], region = W.region[c];
      const river = !!(W.river && W.river[c]) || (elev < 1600 && riverHints.some(([a,b,l,r]) => lat >= a && lat <= b && lon >= l && lon <= r));
      let lake = bi === 15;
      if (W.nb) for (let i = 0; i < 8; i++) { const j = W.nb[c * 8 + i]; if (j < 0) break; if (W.biome[j] === 15) lake = true; }
      const open = [4,7,8,10,11].includes(bi), forest = [5,6,12,13].includes(bi);
      const cold = temp < 9 || [2,3,5].includes(bi), wet = moist >= 0.52 || bi === 13;
      const warmWater = temp >= 14 && elev < 1800 && (wet || river || lake || coast && moist >= 0.35);
      regions.add(region);
      regionShares[region] = (regionShares[region] || 0) + 1;
      const cellTags = { coast, river, water: coast || river || lake, 'fresh-water': river || lake || wet, 'warm-coast': coast && temp >= 16, open, forest, cold, warm: temp >= 16, dry: [9,10].includes(bi), mountain: elev >= 1200 || bi === 14, 'cold-mountain': (elev >= 1200 || bi === 14) && temp < 12, 'cold-open': open && temp < 12 || bi === 3, 'warm-water': warmWater, crocodilian: warmWater && crocodilianRegions.has(region) };
      for (const [tag, yes] of Object.entries(cellTags)) add(tag, yes);
      habitats.push({ region, lat, lon, tags: Object.keys(cellTags).filter(tag => cellTags[tag]) });
    }
    for (const tag in tags) tags[tag] /= Math.max(1, cells.length);
    for (const region in regionShares) regionShares[region] /= Math.max(1, cells.length);
    const level = name => { const n = options.techLevel ? options.techLevel(name) : 0; return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0; };
    const techLevels = Object.fromEntries(techIds.map(id => [id, level(id)]));
    tags.farming = level('agriculture') >= 0.5 ? 1 : 0;
    tags.pastoral = P.kind === 'nomad' || level('pastoralism') >= 0.5 ? 1 : 0;
    tags.nomadic = P.kind === 'nomad' ? 1 : 0;
    return { tags, regions, regionShares, habitats, techLevels, cells: cells.length, kind: P.kind, belief: options.belief || 'none' };
  }
  function evaluate(id, ctx, cultural = []) {
    const r = rules[id];
    if (!r) return { id, weight: 0, eligible: false, reason: 'Unknown emblem.' };
    const t = ctx.tags;
    if (r.requiresAny.length && !r.requiresAny.some(tag => t[tag] > 0)) return { id, weight: 0, eligible: false, reason: r.note };
    if (r.regions && !r.regions.some(region => ctx.regions.has(region))) return { id, weight: 0, eligible: false, reason: r.note };
    if (r.regions && r.requiresAny.length && !ctx.habitats.some(cell => r.regions.includes(cell.region) && r.requiresAny.some(tag => cell.tags.includes(tag)))) return { id, weight: 0, eligible: false, reason: r.note };
    if (r.bounds && !ctx.habitats.some(cell => cell.lat >= r.bounds[0] && cell.lat <= r.bounds[1] && cell.lon >= r.bounds[2] && cell.lon <= r.bounds[3] && (!r.regions || r.regions.includes(cell.region)) && (!r.requiresAny.length || r.requiresAny.some(tag => cell.tags.includes(tag))))) return { id, weight: 0, eligible: false, reason: r.note };
    let weight = r.baseWeight;
    for (const [tag, bonus] of Object.entries(r.prefers)) weight *= 1 + (t[tag] || 0) * bonus;
    const regionalBonus = Object.entries(r.regionWeights || {}).reduce((sum, [region, bonus]) => sum + (ctx.regionShares[region] || 0) * bonus, 0);
    weight *= 1 + regionalBonus;
    if (cultural.includes(id)) weight *= 3;
    let techFamiliarity = null, techMultiplier = 1;
    if (r.tech) {
      const levels = r.tech.skills.map(skill => ctx.techLevels[skill] || 0);
      techFamiliarity = r.tech.mode === 'all' ? Math.min(...levels) : Math.max(...levels);
      techMultiplier = r.tech.before + (r.tech.after - r.tech.before) * techFamiliarity;
      weight *= techMultiplier;
    }
    const local = Object.keys(r.prefers).some(tag => t[tag] > 0);
    const reason = (local ? 'Favoured by local habitat or lifeways.' : r.note) + (regionalBonus ? ' Favoured by a regional association.' : '') + (r.tech ? techMultiplier < 0.75 ? ' Related practices are not established here; rarely chosen automatically.' : techMultiplier > 1 ? ' Related technology makes this emblem more likely.' : ' Related practices are spreading here.' : '');
    return { id, weight, eligible: true, reason, techFamiliarity, techMultiplier, regionalMultiplier: 1 + regionalBonus };
  }
  function choose(ctx, random = Math.random, cultural = []) {
    const candidates = ids.map(id => evaluate(id, ctx, cultural)).filter(x => x.weight > 0);
    let total = candidates.reduce((sum, x) => sum + x.weight, 0);
    if (!total) return 'sun'; // neutral fallback; never bypass a habitat gate
    let roll = Math.min(0.999999999999, Math.max(0, random())) * total;
    for (const c of candidates) { roll -= c.weight; if (roll < 0) return c.id; }
    return candidates[candidates.length - 1].id;
  }
  return { ids, rules, context, evaluate, choose, riverHints };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = FlagSymbols;
