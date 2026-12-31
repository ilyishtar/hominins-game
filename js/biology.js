// =====================================================================
// Biology: quantitative (polygenic) traits and how they constrain each
// other, discrete alleles that must arise by mutation, social / mating
// systems, and "destinies" — fantasy archetypes reachable through
// combinations of traits, culture and habitat.
// =====================================================================
'use strict';

const Bio = (() => {
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
  const has = (d, k) => d.techs.has(k);
  const pct = v => Math.round(v * 100) + '%';

  // Animal share of edible biomass by biome (rest is plant food). Index = World.B
  //            ocean ice  polar tund steppe taiga tfor tgras medit desert xeric sav  twood rain alpine lake
  const ANIMAL = [0.9, 0.9, 0.9, 0.85, 0.8, 0.7, 0.45, 0.6, 0.4, 0.5, 0.5, 0.6, 0.35, 0.22, 0.6, 0.6];
  const FOREST = new Set([5, 6, 12, 13]), DESERT = new Set([9, 10]);
  const MALARIA = [0, 0, 0, 0, 0, 0, 0, 0, 0.1, 0, 0.15, 0.6, 1, 1, 0, 0];

  // Brain size limits what other cognitive traits can reach
  const maxLang = brain => clamp((brain - 700) / 800, 0.05, 1);   // 900cc → 25%, 1300cc → 75%
  const maxSoc = brain => clamp((brain - 450) / 1000, 0.15, 1);   // Dunbar's social-brain limit
  const bandSize = s => Math.round(8 + s * 142);                   // 8 … 150 people

  // ---------------- quantitative traits ----------------
  // group: which panel tab; rel: shown & evolving only once relevant (sticky via d.seen)
  const TRAITS = {
    brain:     { g:'bio', n:T('Brain size'), min:400, max:1750, step:25, cost:3, unit:'cc',
      d:T('Cranial capacity: foraging skill and innovation. Expensive tissue — needs cooked food or meat above ~1,050 cc.'),
      link:T('Caps language and group size. Meat-rich diets make it cheaper, plant diets costlier.') },
    language:  { g:'bio', n:T('Language & cognition'), min:0, max:1, step:0.05, cost:4,
      d:T('Syntax, vocal anatomy (FOXP2-like): speeds cultural transmission and retention.'),
      link:T('Capped by brain size (≈ (brain − 700) / 800). Larger brains are in turn favoured by language.') },
    body:      { g:'bio', n:T('Body mass'), min:22, max:110, step:3, cost:1, unit:'kg', both:true,
      d:T('Bigger bodies lose less heat (Bergmann\'s rule: low surface-to-volume) and win fights, but need more food and overheat in hot deserts.'),
      link:T('−0.12 °C cold limit per kg above 55; heat penalty above 60 kg; competition strength.') },
    stature:   { g:'bio', n:T('Stature'), min:95, max:215, step:3, cost:1, unit:'cm', both:true,
      d:T('Height. With body mass it sets the build: heavy for one’s height is robust (Neanderthals, Inuit), light is gracile (Nilotic herders, the Turkana Boy). Hot, open country favours tall, slender people who shed heat; cold favours short, stocky ones (Allen’s rule); hot, humid rainforest favours small ones (Perry & Dominy 2009).'),
      link:T('Follows body mass unless pushed. Robust builds keep heat (lower cold limit) and fight harder; gracile builds shed heat. Mountain dwarves need short, robust bodies; elves tall, gracile ones.') },
    cold:      { g:'bio', n:T('Cold physiology'), min:0, max:1, step:0.06, cost:1.5, both:true,
      d:T('Stocky build, short limbs (Allen\'s rule), brown fat, large noses: tolerance of glacial climates.') },
    fur:       { g:'bio', n:T('Body hair / fur'), min:0, max:1, step:0.08, cost:1.5, both:true,
      d:T('Re-evolved fur: warmth without clothing (−6 °C at full fur) — but blocks sweating.'),
      link:T('Reduces the benefit of endurance (sweat cooling), hurts in hot places, shields skin from UV.') },
    skin:      { g:'bio', n:T('Pigmentation background'), min:0, max:1, step:0.08, cost:1, both:true,
      d:T('The many small-effect genes behind skin colour; the large-effect pigmentation genes add to it (see Appearance). Dark skin protects folate under strong UV; light skin makes vitamin D under weak sun.'),
      link:T('Matters less under fur or in caves.') },
    endurance: { g:'bio', n:T('Endurance & heat'), min:0, max:1, step:0.06, cost:1.5,
      d:T('Sweat glands, long legs, persistence hunting on open, hot landscapes.') },
    altitude:  { g:'bio', n:T('Altitude adaptation'), min:0, max:1, step:0.08, cost:2,
      d:T('Polygenic hypoxia tolerance (larger chests, blood-flow changes). The EPAS1 allele adds more.'),
      rel:d => d.seen.alt },
    tropImm:   { g:'bio', n:T('Tropical disease resistance'), min:0, max:1, step:0.08, cost:1.5,
      d:T('Polygenic resistance to malaria, sleeping sickness and parasites of warm wet forests. HbS and Duffy-null alleles add more.'),
      rel:d => d.seen.trop },
    crowdImm:  { g:'bio', n:T('Crowd-disease immunity'), min:0, max:1, step:0.08, cost:2,
      d:T('Resistance to density-dependent infections from livestock and towns (measles, smallpox, plague). Dense populations without it suffer.'),
      rel:d => d.seen.crowd },
    mhc:       { g:'bio', n:T('Immune diversity (MHC/HLA)'), min:0, max:1, step:0.08, cost:1.5,
      d:T('Diverse immune-recognition genes: protection against novel pathogens at first contact. Often gained by introgression (cf. Neanderthal HLA and OAS1 alleles).'),
      rel:d => d.seen.mhc },
    carnivory: { g:'bio', n:T('Meat specialisation'), min:0, max:1, step:0.08, cost:1.5, both:true,
      d:T('Teeth and gut tuned for meat. ≥75% makes an obligate carnivore: rich on steppe and tundra, starving in rainforests, unable to farm crops.'),
      link:T('Lowers the cost of big brains. Meat plus plant specialisation ≤ 110%. Hit harder by megafauna collapse.') },
    herbivory: { g:'bio', n:T('Plant specialisation'), min:0, max:1, step:0.08, cost:1.5, both:true,
      d:T('Big molars, long fibre-fermenting gut. ≥75% makes an obligate herbivore: thrives in forests, can barely hunt.'),
      link:T('Raises the cost of big brains (partly offset by cooking). Synergy with farming and the AMY1 allele.') },
    cave:      { g:'bio', n:T('Low-light & cave life'), min:0, max:1, step:0.08, cost:1.5, both:true,
      d:T('Night vision, light sensitivity, cave dwelling: buffers heat and cold in rugged country, but open sunlit plains become hard.'),
      rel:d => d.seen.cave },
    diving:    { g:'bio', n:T('Diving & breath-hold'), min:0, max:1, step:0.08, cost:1.5, both:true,
      d:T('Enlarged spleen and diving reflex (cf. the Bajau sea nomads): rich coastal harvests and bolder sea crossings.'),
      rel:d => d.seen.dive },
    sociality: { g:'soc', n:T('Group size'), min:0, max:1, step:0.06, cost:2, both:true, band:true,
      d:T('Typical band size. Bigger bands pool knowledge, hunt and defend better — but strain foraging in poor land and spread disease.'),
      link:T('Capped by brain size (Dunbar\'s number). High aggression in big groups causes internal conflict.') },
    aggression:{ g:'soc', n:T('Reactive aggression'), min:0, max:1, step:0.08, cost:1.5, both:true,
      d:T('Violence towards rivals and outsiders. High: displaces competitors. Low ("self-domestication"): cooperation, trade, gene flow and faster culture.'),
      link:T('Lowers tradition points, idea exchange and interbreeding. Polygyny pushes it up; big cooperative groups push it down.') },
    longevity: { g:'soc', n:T('Longevity & menopause'), min:0, max:1, step:0.06, cost:2,
      d:T('Long post-reproductive lives. Grandmothers past menopause gather food for grandchildren (the Hawkes grandmother hypothesis) and carry decades of knowledge.'),
      link:T('More tradition points; offsets the cost of long childhoods (provisioning). Longer generations slow evolution points.'),
      rel:d => d.seen.longevity },
    childhood: { g:'soc', n:T('Length of childhood'), min:6, max:40, step:0.5, cost:1.5, unit:'yrs', both:true,
      d:T('Years to adulthood. A long, slow childhood leaves time to grow a big brain and learn complex skills (Kaplan: "embodied capital"); H. erectus matured faster than Neanderthals, and both faster than us.'),
      link:T('Sets the brain-size ceiling (≈ 120 cc per year, less 150: ~1,530 cc at 14 years). More tradition points; slower reproduction, longer generations, more mouths to feed.') },
    dimorph:   { g:'soc', n:T('Sexual dimorphism'), min:0.7, max:1.8, step:0.05, cost:1, unit:'×', both:true,
      d:T('Male-to-female body-mass ratio: ~2.0 in gorillas, 1.3 in chimpanzees, 1.15 in humans. Below 1.0 the women are the larger sex (as in spotted hyenas and many raptors) — never favoured by selection here, but you can push for it.'),
      link:T('Pulled towards the level your mating system favours. Raises aggression and fighting power; big males cost more food.') },
    tame:      { g:'soc', n:T('Tameness (self-domestication)'), min:0, max:1, step:0.06, cost:2, both:true,
      d:T('The "domestication syndrome" in humans (Wrangham, Hare): flatter faces, smaller teeth and brow ridges, lower reactive aggression, more tolerance of strangers.'),
      link:T('Pulls reactive aggression and dimorphism down; more trade, culture and gene flow. It does not weaken war bands: planned, coalitionary violence needs language and allies, not temper (Wrangham\'s goodness paradox). Favoured by language plus big groups (coalitions punish bullies).'),
      rel:d => d.traits.language > 0.25 },
    pelvis:    { g:'bio', n:T('Birth-canal width'), min:0, max:1, step:0.06, cost:1.5, both:true,
      d:T('A wider pelvis lets big-headed newborns through (the obstetric dilemma). Wide hips cost little in walking or running (Warrener et al. 2015), but they come with a broader trunk that sheds heat less well (Ruff 1994).'),
      link:T('Cuts deaths in childbirth from big-headed newborns; a broader body copes slightly worse with heat.'),
      rel:d => d.traits.brain > 950 },
    fat:       { g:'bio', n:T('Fat reserves'), min:0, max:1, step:0.08, cost:1, both:true,
      d:T('Stored body fat (humans are the fattest primates, babies especially): a buffer against lean seasons, famine and cold.'),
      link:T('Fewer famine deaths, a lower cold limit (−3 °C at full); a burden in hot, open country.') },
    throwing:  { g:'bio', n:T('Throwing shoulder'), min:0, max:1, step:0.08, cost:1.5,
      d:T('A low, outward-facing shoulder and elastic tendons store energy for fast, accurate throws (Roach et al. 2013).'),
      link:T('Better hunting, defence against predators and fighting power, especially with projectile weapons.') },
    dexterity: { g:'bio', n:T('Hand dexterity'), min:0, max:1, step:0.06, cost:2,
      d:T('A long thumb, broad fingertips and fine motor control: precision grips for knapping, sewing and carving.'),
      link:T('More tradition points; works with brain size and language.') },
    jaw:       { g:'bio', n:T('Jaw & tooth robusticity'), min:0, max:1, step:0.08, cost:1, both:true,
      d:T('Big jaws, chewing muscles and molars for tough, raw food. Cooking, grinding and pottery let them shrink.'),
      link:T('More calories from tough plants; heavy chewing muscles crowd the braincase (pulls brain size down).') },
    smell:     { g:'bio', n:T('Sense of smell'), min:0, max:1, step:0.08, cost:1, both:true,
      d:T('Olfactory acuity: finding ripe fruit, tubers and honey, and avoiding spoiled food and the sick.'),
      link:T('Helps forest foraging and avoiding infection.') },
    // ---- anatomy & activity (v12): hidden until relevant; effects are measured from the human defaults ----
    nightVis:  { g:'bio', n:T('Low-light vision'), min:0, max:1, step:0.08, cost:1.5, both:true,
      d:T('Large eyes and orbits and a rod-rich retina for dim light. Neanderthals and high-latitude modern humans have larger orbits, probably for long, dark winters (Pearce, Stringer & Dunbar 2013).'),
      link:T('Better hunting at dusk and in winter darkness. More of the brain goes to vision, leaving less for the social brain (smaller groups favoured). Large eyes come before any shift to night life.'),
      rel:d => d.seen.dark },
    nocturn:   { g:'bio', n:T('Activity cycle'), min:0, max:1, step:0.08, cost:2, both:true,
      d:T('When your people are awake: 0% diurnal (all living humans and most apes), ~50% crepuscular, 100% nocturnal (owl monkeys, tarsiers). Selection keeps humans diurnal; night life is a fantasy you can push for.'),
      link:T('Night foragers escape desert heat, hunt at dusk, raid by night and suit cave life. Without large eyes they forage half-blind, night-hunting big cats take more of them, and colour vision for spotting ripe fruit is wasted.'),
    },
    arboreal:  { g:'bio', n:T('Climbing & arboreality'), min:0, max:1, step:0.08, cost:1.5, both:true,
      d:T('Long arms, curved fingers, mobile shoulders and ankles for climbing. Australopiths kept many of these; some forest foragers today climb for honey on unusually flexible ankles (Venkataraman et al. 2013).'),
      link:T('More fruit, honey and leaves in forests, and an escape from ground predators. Favoured in forests where predators are many and weapons few; costs walking and running on open land, and fine hand control.'),
      rel:d => d.seen.arb },
    claws:     { g:'bio', n:T('Claw-like nails'), min:0, max:1, step:0.08, cost:2, both:true,
      d:T('Re-evolved claws, like the claw-like tegulae marmosets and tamarins use to cling to broad trunks. Unknown in any hominin: a fantasy route.'),
      link:T('Surer climbing, more honey and insects torn from nests in trees and termite mounds, sharper in a fight. Caps hand dexterity and slows culture; tool use selects against it.'),
      rel:d => d.seen.claws },
    torpor:    { g:'bio', n:T('Hibernation & torpor'), min:0, max:1, step:0.08, cost:2.5, both:true,
      d:T('Seasonal torpor: living off stored fat through a lean season with a lowered body temperature and metabolism, as dwarf and mouse lemurs do (Dausmann et al. 2004). The bigger the body, the less it saves. Unknown in humans: a fantasy route.'),
      link:T('Needs high fat reserves and a long lean season. Far less food is needed in lean months (more people, fewer famine deaths; less so for big bodies), but months asleep cost learning time and leave camps defenceless.'),
      rel:d => d.seen.torpor },
  };
  const TRAIT_KEYS = Object.keys(TRAITS);
  /* latent traits: what makes each one matter (the d.seen flags in Sim's computeK, and the rel tests above), with where your
     people stand now. Shown in the tooltip, and as the reason a latent trait cannot yet be bought */
  const pc = x => Math.round((x || 0) * 100);
  const REL_WHY = {
    altitude: d => T('becomes relevant once your people live on land above 2,000 m'),
    tropImm: d => T('becomes relevant where malaria is endemic (now {n}% of your range; needs 3%)', { n: pc(d.env.malaria) }),
    crowdImm: d => T('becomes relevant with food storage or farming, or when crowd diseases reach your people'),
    mhc: d => T('becomes relevant on first contact with another lineage and its diseases'),
    cave: d => T('becomes relevant once your people build shelters (Shelter skill)'),
    diving: d => { /* name only what is missing: a coast that is already wide enough is not the blocker */
      const fish = d.techs.level('fishing') >= 0.5, coast = (d.env.coast || 0) > 0.15, n = pc(d.env.coast);
      return fish ? T('becomes relevant with a coastal range (coast now {n}%; needs 15%)', { n })
        : coast ? T('becomes relevant once your people learn Shellfish & fishing (their coast, {n}% of the range, is enough)', { n })
        : T('becomes relevant with Shellfish & fishing and a coastal range (coast now {n}%; needs 15%)', { n }); },
    longevity: d => T('becomes relevant once language reaches 30% (now {n}%)', { n: pc(d.traits.language) }),
    nightVis: d => T('becomes relevant beyond 42° latitude, with long dark winters (now {n}°), or with cave life at 30% (now {c}%)', { n: Math.round(d.env.absLat || 0), c: pc(d.traits.cave) }),
    arboreal: d => T('becomes relevant in a mostly forested range (forest now {n}%; needs 45%)', { n: pc(d.env.forest) }),
    claws: d => T('becomes relevant once climbing reaches 50% (now {n}%)', { n: pc(d.traits.arboreal) }),
    torpor: d => T('becomes relevant with fat reserves of 50% (now {n}%) and hard winters (mean below 4 °C, now {t} °C) or long dry seasons', { n: pc(d.traits.fat), t: (d.env.meanT || 0).toFixed(1) }),
    tame: d => T('becomes relevant once language passes 25% (now {n}%)', { n: pc(d.traits.language) }),
    pelvis: d => T('becomes relevant once brains pass 950 cc and births get tight (now {n} cc)', { n: Math.round(d.traits.brain) }),
  };
  const relWhy = (d, k) => REL_WHY[k] ? REL_WHY[k](d) : '';
  const DEFAULTS = { brain: 900, language: 0.12, body: 57, cold: 0.12, fur: 0.1, skin: 0.92, endurance: 0.7, altitude: 0.1,
    tropImm: 0.3, crowdImm: 0.1, mhc: 0.3, carnivory: 0.25, herbivory: 0.15, cave: 0, diving: 0, sociality: 0.3, aggression: 0.55, longevity: 0.15, childhood: 11, dimorph: 1.25,
    tame: 0.15, pelvis: 0.35, fat: 0.3, throwing: 0.3, dexterity: 0.3, jaw: 0.75, smell: 0.5,
    nightVis: 0.2, nocturn: 0.05, arboreal: 0.1, claws: 0, torpor: 0 };
  const rel = (d, k) => !TRAITS[k].rel || TRAITS[k].rel(d);
  // the height a body of this mass has with average proportions (allometry: ~163 cm at 57 kg, ~144 cm at 40 kg as in Mbuti foragers)
  const statureFor = body => 163 * Math.pow(Math.max(15, body) / 57, 0.4);
  // build from mass for height (a BMI, kg/m²): 0 very gracile (~15), ~0.46 average (57 kg at 163 cm), 1 very robust (~29)
  const bmiOf = tr => tr.body / Math.pow((tr.stature || statureFor(tr.body)) / 100, 2);
  const build = tr => Math.max(0, Math.min(1, (bmiOf(tr) - 15) / 14));
  const BUILD_REF = build({ body: 57, stature: 163 });
  const buildName = b => b < 0.2 ? T('very gracile') : b < 0.36 ? T('gracile') : b <= 0.58 ? T('medium build') : b <= 0.75 ? T('robust') : T('very robust');

  // ---------------- discrete alleles (must arise by mutation) ----------------
  // mu: effective rate per gene copy per generation (summed over all variants that do the job; scaled for game pace)
  // s(d, env): selection coefficient; het: heterozygote-advantage model (HbS)
  // fresh milk on hand (0–1): herds that are milked (cattle best; sheep, goats, camels, yaks, mares). Herders of pigs,
  // chickens or llamas, which are not milked, gain nothing; with no herd recorded, a little for other milking herds.
  const MILKERS = { 'a:cattle': 1, 'a:sheep': 0.8, 'a:camel': 0.8, 'a:yak': 0.8, 'a:horse': 0.6, 'a:reindeer': 0.4 };
  function milkF(d) {
    if (!d.dom || !d.dom.size) return 0.3;
    let f = 0; for (const k of d.dom) if (MILKERS[k] > f) f = MILKERS[k];
    return f;
  }
  // h: dominance of the variant (0 recessive, 0.5 additive (default), 1 dominant); see Sim alleleStep
  const ALLELES = {
    lct:   { n:T('Lactase persistence'), gene:'LCT/MCM6', mu:2e-7, h:1,
      d:T('Keeps digesting fresh milk into adulthood. Dominant: one copy is enough. Useless without milked herds (cattle, sheep, goats, camels); with them it sweeps (it arose independently in Europe, East Africa and Arabia).'),
      s:d => has(d, 'pastoralism') ? (0.05 + 0.02 * (d.alleles.slc || 0) * clamp((d.env.absLat - 40) / 15, 0, 1)) * milkF(d) : 0, need:T('Pastoralism with milked herds') },
    hbs:   { n:T('Sickle-cell'), gene:'HBB (HbS)', mu:5e-8, het:true,
      d:T('One copy protects against malaria; two copies cause sickle-cell disease, so it settles at a balanced frequency where malaria is intense.'),
      s:d => 0.18 * d.env.malaria * (has(d, 'agriculture') ? 1.4 : 1), need:T('Malarial forests (worse with farming)') },
    duffy: { n:T('Duffy-null'), gene:'ACKR1 (FY*O)', mu:5e-8,
      d:T('Blocks vivax malaria from entering red cells; nearly fixed in sub-Saharan Africa.'),
      s:d => 0.04 * (typeof Disease !== 'undefined' ? Disease.vivax(d) : d.env.malaria) * Math.min(1, Math.max(0.15, ((d.env.meanT || 0) - 10) / 12)), need:T('Vivax malaria') }, /*disease:duffy*/ // selected by vivax exposure (js/disease.js); temperate, seasonal vivax is far milder than tropical vivax, so selection is weak there
    // a rare haplotype that almost never arises anew: Denisovans carried it as old standing variation (seeded at start),
    // and others get it by gene flow; it sweeps only where hypoxia selects for it (Huerta-Sánchez et al. 2014)
    epas1: { n:T('High-altitude haplotype'), gene:'EPAS1', mu:2e-10,
      d:T('Limits dangerous over-production of red blood cells at altitude. A rare Denisovan haplotype: Tibetans inherited theirs from Denisovans, and it spread only where thin air selected for it.'),
      s:d => 0.025 * clamp((d.env.highAlt - 0.1) / 0.4, 0, 1), need:T('Living above ~2,500 m') }, // neutral unless a real share of the people live high up
    amy1:  { n:T('Extra salivary amylase'), gene:T('AMY1 copies'), mu:4e-7,
      d:T('More copies of the starch-digesting gene: better use of tubers, seeds and grain.'),
      s:d => 0.025 * clamp(d.traits.herbivory + (has(d, 'agriculture') ? 0.8 : 0) + (has(d, 'fire') ? 0.2 : 0) - 0.3, 0, 1.2), need:T('Starchy plant diets (cooking, farming)') },
    fads:  { n:T('Arctic fatty-acid variant'), gene:'FADS1/2', mu:1e-7,
      d:T("Adapts metabolism to diets rich in marine fats and meat in the cold (cf. the Inuit). Away from such diets it carries a small cost: in Greenlanders it goes with shorter stature."),
      s:d => { const f = clamp((d.traits.carnivory + d.env.coast) * clamp(-d.env.meanT / 10, 0, 1), 0, 1); return 0.04 * f - 0.004 * (1 - Math.min(1, f * 3)); }, need:T('Cold climates with meat or seafood diets') },
    athal: { n:T('α-thalassaemia'), gene:T('HBA1/2 deletion'), mu:3e-9, het:true, homCost:0.15,
      d:T("Another malaria shield, but those with the full deletion suffer severe anaemia, so it settles where malaria is common. Inherited with sickle-cell, each cancels the other's protection (Williams et al. 2005)."),
      s:d => 0.05 * d.env.malaria * (1 - 1.6 * hetS(d)), need:T('Malarial forests (but clashes with sickle-cell)') },
    g6pd:  { n:T('G6PD deficiency'), gene:'G6PD A−', mu:3e-9, het:true, homCost:0.1, // carriers protected; deficient males and homozygous females pay (favism, jaundice)
      d:T("Protects against severe malaria, at the cost of favism after eating fava beans and jaundice in newborns, mostly in males (it is X-linked). Farming legumes raises the cost. Several malaria shields together give diminishing returns."),
      s:d => 0.03 * d.env.malaria * (1 - malProt(d)) - 0.003 - 0.008 * (d.dom && d.dom.has('c:wheat') ? 1 : 0.4 * d.techs.level('agriculture')), need:T('Malarial forests') },
    slc:   { n:T('Light-skin variants'), gene:'SLC24A5 / SLC45A2', mu:1.5e-9,
      d:T('Lighter skin makes more vitamin D under weak sunlight. Swept with farming, whose cereal diets lack vitamin D. Reinforces lactase persistence at high latitudes.'),
      s:d => 0.05 * lightNeed(d, 'slc') * (has(d, 'agriculture') ? 1.6 : 0.6), need:T('Weak sunlight on skin darker than it favours (strongest with farming)') },
    // a second, independent route to light skin (East Asians lightened with OCA2 His615Arg and other variants, not with
    // SLC24A5). Both are favoured only while skin is darker than the sunlight favours, so whichever arises or arrives first
    // in a region takes most of the pressure off the other: convergent lightening by different genes in different places
    oca2:  { n:T('Light-skin variants (OCA2-type)'), gene:'OCA2 His615Arg / DCT', mu:1.5e-9,
      d:T('Another set of variants that lighten skin, through melanin synthesis rather than the SLC24A5 route. East Asians became lighter-skinned mainly through these.'),
      s:d => 0.04 * lightNeed(d, 'oca2') * (has(d, 'agriculture') ? 1.6 : 0.6), need:T('Weak sunlight on skin darker than it favours (strongest with farming)') },
    edar:  { n:T('Thick-hair variant'), gene:'EDAR V370A', mu:1e-9,
      d:T('Thicker hair, more sweat glands, shovel-shaped incisors. Arose in East Asia during the last ice age, perhaps for cold, dry air.'),
      s:d => 0.03 * clamp((8 - d.env.meanT) / 18, 0, 1) * (1 - (d.env.forest || 0)), need:T('Cold, open, dry country') },
    egln1: { n:T('Hypoxia variant'), gene:'EGLN1', mu:1.5e-8,
      d:T('Works with EPAS1: Tibetans carry both, and together they protect better than either alone.'),
      s:d => 0.06 * clamp((d.env.highAlt - 0.1) / 0.4, 0, 1), need:T('Living above ~2,500 m') }, // gated like EPAS1: neutral unless ≥10% of the people live high up
    adh1b: { n:T('Fast alcohol metabolism'), gene:'ADH1B*2', mu:5e-9,
      d:T('Breaks down alcohol fast, making heavy drinking unpleasant. Spread where cereals were brewed. Adds to ALDH2*2.'),
      s:d => has(d, 'agriculture') && has(d, 'storage') ? 0.03 * (typeof Taboos !== 'undefined' ? Taboos.alcoholSel(d) : 1) : 0, need:T('Brewing (farming with storage)') },
    aldh2: { n:T('Alcohol flush'), gene:'ALDH2*2', mu:3e-9,
      d:T("The \"Asian flush\": toxic acetaldehyde builds up after drinking. Protects against alcoholism, more so with ADH1B*2, but carriers who drink anyway face a much higher risk of oesophageal cancer."),
      s:d => has(d, 'agriculture') && has(d, 'storage') ? (0.012 + 0.015 * (d.alleles.adh1b || 0) - 0.004) * (typeof Taboos !== 'undefined' ? Taboos.alcoholSel(d) : 1) : 0, need:T('Brewing (farming with storage)') }, // −0.004: oesophageal cancer in carriers who drink anyway (Brooks et al. 2009); both scale with how much people drink
    cpt1a: { n:T('Arctic ketosis variant'), gene:'CPT1A P479L', mu:3e-9,
      d:T('Tunes fat metabolism to all-meat Arctic diets and reinforces the FADS variant. Raises infant hypoglycaemia off such diets.'),
      s:d => 0.05 * d.traits.carnivory * clamp(-d.env.meanT / 10, 0, 1), need:T('Cold climates with meat diets') },
    pde10a:{ n:T('Large-spleen variant'), gene:'PDE10A', mu:5e-9,
      d:T('A bigger spleen stores oxygenated blood for long dives (the Bajau sea nomads). Multiplies the benefit of diving.'),
      s:d => 0.05 * d.traits.diving * d.env.coast, need:T('Diving for food') },
    apoe3: { n:T('APOE ε3'), gene:'APOE', mu:2e-9,
      d:T('Derived from the ancestral ε4. Better with fatty meat and slows ageing, favoured once grandparents matter (Finch).'),
      s:d => 0.01 * d.traits.longevity + 0.005 * d.traits.carnivory, need:T('Long lives (grandmothering), meat')  },
    foxp:  { n:T('Language regulatory variants'), gene:'FOXP2 / NOVA1-like', mu:1e-9,
      d:T('Regulatory changes in speech and neural-development genes. Raises the ceiling on language that brain size allows.'),
      s:d => 0.015 * d.traits.language * (has(d, 'symbolism') ? 1 : 0.3), need:T('Language in use (strongest with symbolic culture)') },
    pyg:   { n:T('Rainforest short stature'), gene:T('polygenic (GH/IGF axis)'), mu:3e-9,
      d:T("Small adult size in hot, humid forests (Batwa, Baka, Andamanese): less heat to shed and less food needed. Pulls body size down, which costs warmth in the cold and strength in fights."),
      s:d => (has(d, 'agriculture') ? 0 : 0.05 * (d.env.forest || 0) * clamp((d.env.meanT - 20) / 6, 0, 1)) - 0.012 * clamp((14 - d.env.meanT) / 20, 0, 1) - 0.006 * (d.env.open || 0), need:T('Hot rainforest foraging') },
  };
  // ---- pigmentation, hair, eye and ornament colours ----
  // Human variants first; then colours unknown in living humans but found in other primates. Colour genes spread by
  // sunlight (vitamin D vs folate) and by sexual selection, which favours rare, striking colours (negative frequency
  // dependence; Frost 2006) and is stronger where males compete for mates.
  const uvLow = d => clamp((d.env.absLat - 40) / 15, 0, 1), uvHigh = d => clamp((20 - d.env.absLat) / 20, 0, 1);
  const rare = (d, k) => 1 - (d.alleles[k] || 0);
  const toward = (d, k, eq) => eq - (d.alleles[k] || 0); // negative frequency dependence: positive below eq, negative above
  const ornament = d => (d.social === 'harem' ? 1.6 : d.social === 'promiscuous' ? 1.2 : d.social === 'bonobo' ? 1.1 : d.social === 'mixed' ? 1 : 0.6) * (0.6 + Math.max(0, d.traits.dimorph - 1));
  Object.assign(ALLELES, {
    mc1r:  { n:T('Red hair'), gene:T('MC1R loss-of-function'), mu:5e-8, col:true, h:0,
      d:T('Red hair, pale freckled skin. Makes vitamin D under weak sun but burns easily. Recessive: two copies needed. Neanderthals carried their own MC1R variant.'),
      s:d => 0.03 * uvLow(d) * toward(d, 'mc1r', 0.3) - 0.025 * uvHigh(d), need:T('Weak sunlight') },
    herc2: { n:T('Blue eyes'), gene:'OCA2/HERC2', mu:2e-8, col:true, h:0,
      d:T('Blue (and with other variants, green or hazel) eyes. Recessive. A rare, striking colour that sexual selection may have favoured at high latitudes.'),
      s:d => 0.02 * uvLow(d) * toward(d, 'herc2', 0.75) * ornament(d), need:T('Weak sunlight; mate choice') },
    kitlg: { n:T('Blond hair (Europe)'), gene:'KITLG', mu:2e-8, col:true,
      d:T('Light hair and slightly lighter skin, common around the Baltic.'),
      s:d => 0.02 * uvLow(d) * toward(d, 'kitlg', 0.3) * ornament(d), need:T('Weak sunlight; mate choice') },
    tyrp1: { n:T('Blond hair (Melanesia)'), gene:'TYRP1', mu:2e-8, col:true,
      d:T('Golden-blond hair on dark skin, from a different gene than European blondness. Common in the Solomon Islands, probably through drift on islands.'),
      s:d => d.env.island ? 0.01 * toward(d, 'tyrp1', 0.3) : -0.002, need:T('Small island populations (drift)') },
    mfsd12:{ n:T('Deep pigmentation'), gene:'MFSD12 / DDB1', mu:3e-8, col:true,
      d:T('Variants that darken skin further, found in East Africa and Melanesia.'),
      s:d => 0.02 * uvHigh(d), need:T('Intense sunlight') },
    gold:  { n:T('Golden coat'), gene:T('novel (cf. golden snub-nosed monkey)'), mu:2e-8, col:true, novel:true,
      d:T('A golden-orange pelt, as in golden snub-nosed monkeys and golden langurs. Unknown in humans. Only possible in peoples who have re-evolved fur.'),
      s:d => d.traits.fur < 0.3 ? -0.003 : 0.02 * d.traits.fur * toward(d, 'gold', 0.6) * ornament(d), need:T('Fur (≥ 30%); mate choice') },
    // fantasy: snow camouflage selects white coats in arctic mammals (arctic fox and hare, ermine, polar bear); here it
    // also works as a rare, striking colour in mate choice. Away from snow a white pelt is conspicuous (small cost).
    white: { n:T('White coat'), gene:T('novel (cf. arctic fox, polar bear)'), mu:2e-8, col:true, novel:true,
      d:T('A white pelt that blends into snow, as in arctic foxes, arctic hares and polar bears. Unknown in humans or any other primate. Only possible in peoples who have re-evolved fur.'),
      s:d => d.traits.fur < 0.3 ? -0.003 : d.traits.fur * (0.03 * clamp((2 - d.env.meanT) / 12, 0, 1) + 0.006 * toward(d, 'white', 0.4) * ornament(d) - 0.01 * clamp((d.env.meanT - 6) / 12, 0, 1)), need:T('Fur (≥ 30%) in snowy country') },
    redface:{ n:T('Bright facial skin'), gene:T('novel (cf. uakari, mandrill)'), mu:2e-8, col:true, novel:true,
      d:T('A vivid red face, as in bald uakaris, whose red faces signal freedom from malaria, and mandrills. Unknown in humans. Favoured where males compete hard for mates.'),
      s:d => d.social === 'display' ? 0.012 * toward(d, 'redface', 0.7) :
        d.traits.dimorph < 1.2 ? -0.003 : 0.03 * (d.traits.dimorph - 1.2) * ornament(d) * toward(d, 'redface', 0.7), need:T('Courtship displays or strong male size competition') },
    silver:{ n:T('Silverback saddle'), gene:T('novel (cf. gorilla)'), mu:2e-8, col:true, novel:true,
      d:T('Mature males grey across the back, as in silverback gorillas: an honest badge of age and rank. Unknown in humans.'),
      s:d => d.traits.dimorph < 1.35 ? -0.003 : 0.015 * (d.traits.dimorph - 1.35) * (d.social === 'harem' ? 2 : 0.5), need:T('Harems and big males')  },
    amber: { n:T('Amber eyes'), gene:T('novel (cf. gibbons, lemurs)'), mu:2e-8, col:true, novel:true,
      d:T('Yellow-amber irises, as in many gibbons and lemurs. Rare in humans, and never this vivid. Nearly neutral: it spreads mostly by drift.'),
      s:d => 0.01 * toward(d, 'amber', 0.08 + 0.3 * d.traits.cave), need:T('(mostly drift)') },
  });
  // ---- prion resistance (taboos.js): eating the dead spreads kuru; heterozygotes at PRNP codon 129 resist, both
  // homozygotes are susceptible, so it is balanced (homozygote cost = the kuru selection) and settles near half ----
  Object.assign(ALLELES, {
    prnp:  { n:T('Kuru resistance'), gene:'PRNP 129M/V', mu:2e-8, het:true,
      d:T('Heterozygotes at codon 129 of the prion gene resist kuru; where the dead are eaten it settles near half, a balanced polymorphism. Its worldwide spread hints that eating the dead was once common (Mead et al. 2003).'),
      s:d => typeof Taboos !== 'undefined' ? Taboos.prnpSel(d) : (d.arche && d.arche.has('cannibals') ? 0.04 : 0),
      homCost:d => typeof Taboos !== 'undefined' ? Taboos.prnpSel(d) : (d.arche && d.arche.has('cannibals') ? 0.04 : 0), need:T('Eating the dead (a weak taboo on in-group cannibalism)') },
  });
  // effective skin tone: the polygenic background plus the large-effect genes
  function effSkin(d) { const a = d.alleles; return clamp(d.traits.skin - 0.35 * (a.slc || 0) - 0.25 * (a.oca2 || 0) - 0.18 * Math.pow(a.mc1r || 0, 2) - 0.06 * (a.kitlg || 0) + 0.15 * (a.mfsd12 || 0), 0, 1); }
  // how much lighter the skin would need to be (0–1) to suit the sunlight and diet (d.env.opt.skin, sim.js optima), not
  // counting allele k's own effect, so a light-skin variant is favoured while there is still lightening to do
  const LIGHT_FX = { slc: 0.35, oca2: 0.25 };
  function lightNeed(d, k) {
    const e = d.env, o = e.opt && e.opt.skin !== undefined ? e.opt.skin : clamp(1.15 - (e.absLat || 0) / 45, 0.05, 1);
    return clamp((effSkin(d) + (LIGHT_FX[k] || 0) * (d.alleles[k] || 0) - o) / 0.25, 0, 1);
  }
  // phenotype frequencies from allele frequencies (recessive red hair and blue eyes)
  function appearance(d) {
    const a = k => d.alleles[k] || 0, fur = d.traits.fur;
    const red = a('mc1r') ** 2, blond = Math.min(1 - red, 0.55 * a('kitlg') + a('tyrp1') ** 2), golden = fur >= 0.3 ? Math.min(1 - red - blond, a('gold') * (2 - a('gold'))) : 0;
    const white = fur >= 0.3 ? Math.max(0, Math.min(1 - red - blond - golden, a('white') * (2 - a('white')))) : 0;
    const light = 1 - effSkin(d), brown = Math.max(0, 1 - red - blond - golden - white) * clamp(light * 1.2, 0, 1), dark = Math.max(0, 1 - red - blond - golden - white - brown);
    const blue = a('herc2') ** 2, amb = Math.min(1 - blue, a('amber') * (2 - a('amber')) * 0.8), green = Math.min(1 - blue - amb, 2 * a('herc2') * (1 - a('herc2')) * 0.35 * light);
    return { skin: effSkin(d), hair: { dark, brown, red, blond, golden, white }, eyes: { brown: Math.max(0, 1 - blue - amb - green), green, blue, amber: amb }, face: a('redface') * (2 - a('redface')), silver: a('silver') * (2 - a('silver')), anat: anatomy(d) };
  }
  // ---- derived anatomy (v12): computed from traits, genes and skills — no sliders of its own ----
  // Shown under Appearance and in the Ecology tab. Each score is 0–1.
  function anatomy(d) {
    const t = d.traits, a = k => d.alleles[k] || 0, e = d.env || {}, lv = k => (d.techs && d.techs.level ? d.techs.level(k) : 0);
    const meanT = e.meanT !== undefined ? e.meanT : 15;
    // nose: narrow, projecting noses warm and moisten cold, dry air; nostril width tracks temperature and absolute
    // humidity (Zaidi et al. 2017). Follows cold physiology, plus dry country; humid tropical forest favours broad noses.
    const nose = clamp(0.2 + 0.6 * t.cold + 0.15 * (e.desert || 0) - 0.15 * (e.forest || 0) * clamp((meanT - 20) / 6, 0, 1), 0, 1);
    // mid-face: shrinks with smaller jaws and teeth (less chewing force to anchor) and with self-domestication
    // (craniofacial "feminisation", Cieri et al. 2014). Function and diet, not any population label, drive it here.
    const flat = clamp(0.1 + 0.35 * (1 - t.jaw) + 0.3 * t.tame, 0, 1);
    // chin: unique to H. sapiens; appears as the jaw shrinks (a by-product, Pampush & Schwartz 2016) and with self-domestication.
    // Archaic jaws (robust, untamed) have none.
    const chin = clamp(1.8 * (0.62 - t.jaw) + 0.5 * (t.tame - 0.15), 0, 1);
    // white, visible sclera: the cooperative-eye hypothesis (Kobayashi & Kohshima 1997; Tomasello et al. 2007) ties it to
    // gaze-following and cooperation. Many chimpanzees also have pale sclera (Perea-García et al. 2019), so this is debated.
    // Very large night eyes leave little visible sclera (speculative).
    const sclera = clamp(0.1 + 0.45 * t.language + 0.3 * t.tame + 0.15 * t.sociality - 0.3 * Math.max(0, t.nightVis - 0.3), 0, 1);
    // beards: facial hair grows from the same follicle programme as body hair and is androgen-driven, so it follows fur and
    // sex differences (dimorphism as an androgen proxy). EDAR V370A changes hair-follicle development (thicker scalp hair);
    // that it also thins beards is a speculative link, kept small.
    const beard = clamp(0.25 + 0.6 * t.fur + 0.6 * Math.max(0, t.dimorph - 1) - 0.25 * a('edar'), 0, 1);
    // gut size relative to a typical primate of the same body mass: humans have ~60% (Aiello & Wheeler 1995, the expensive-tissue
    // hypothesis). Plant diets need long fermenting guts; meat, cooking and grinding let it shrink.
    const gut = clamp(0.85 + 0.6 * t.herbivory - 0.35 * t.carnivory - 0.2 * lv('fire') - 0.08 * lv('grinding') - 0.05 * lv('pottery') + 0.1 * (t.jaw - 0.5), 0.35, 1.8);
    const act = t.nocturn < 0.3 ? 'diurnal' : t.nocturn < 0.65 ? 'crepuscular' : 'nocturnal';
    return { nose, flat, chin, sclera, beard, gut, act, eyes: t.nightVis, claws: t.claws, arboreal: t.arboreal, torpor: t.torpor };
  }
  // malaria genes: sickle-cell heterozygotes, and a combined shield with diminishing returns and HbS × α-thalassaemia cancellation
  function hetS(d) { const h = d.alleles.hbs || 0; return 2 * h * (1 - h); }
  function malProt(d) {
    const a = d.alleles, het = hetS(d), th = a.athal || 0;
    const parts = [0.35 * het, Math.max(0, 0.15 * th * (1 - 1.6 * het)), 0.12 * (a.g6pd || 0), 0.12 * (a.duffy || 0)];
    let keep = 1; for (const x of parts) keep *= 1 - x;
    return 1 - keep;
  }
  const ALLELE_KEYS = Object.keys(ALLELES);

  // ---------------- social / mating systems ----------------
  // strife: what the mating system itself adds to feuds and killings within a people (Sim.internalPressure): rivalry
  // between males over mates is fiercest in harems and male coalitions, least where pairs bond or females hold the peace
  const homininRequirement = check => d => d.clade && d.clade !== 'homo' ? null : check(d);
  const SOCIAL = {
    promiscuous: { n:T('Male-bonded multi-male groups'), ic:'⚭',
      d:T('Chimpanzee-like communities: several males and females mate freely, with sperm competition. Males stay in their birth group and form coalitions that dominate females and patrol and raid neighbours; females move between groups, spreading genes.'),
      neF:0.36, r:0, aggr:0.15, body:2, open:1.2, cp:1, brain:0, dim:1.3, war:0.06, strife:0.05 },
    bonobo: { n:T('Female-bonded multi-male groups'), ic:'❦',
      d:T('Bonobo-like communities: both sexes mate freely, sex defuses tension, and females form coalitions that keep males in check. Neighbouring groups often meet and mix peacefully.'),
      neF:0.4, r:0.0005, aggr:-0.2, body:0, open:1.7, cp:1.05, brain:10, dim:1.3, war:-0.06, strife:-0.06 }, // bonobo males are ~1.3–1.36× female mass: female coalitions, not size, keep them in check
    harem: { n:T('Polygynous harems'), ic:'♛',
      d:T('Gorilla-like one-male units: fierce male rivalry selects for big, dimorphic males; few fathers per generation shrink the effective population.'),
      neF:0.18, r:0, aggr:0.25, body:9, open:0.7, cp:0.9, brain:-20, dim:1.65, strife:0.08 },
    mixed: { n:T('Mixed monogamy & polygyny'), ic:'⚯',
      d:T('The commonest human pattern: mostly pair bonds, with some polygynous marriages for high-status men.'),
      neF:0.33, r:0.0015, aggr:0, body:1, open:1, cp:1.1, brain:30, dim:1.15, strife:0.02 },
    monogamy: { n:T('Social monogamy'), ic:'♡',
      d:T('Pair bonds inside larger groups: high paternal investment, little male–male competition, low dimorphism.'),
      neF:0.45, r:0.0022, aggr:-0.15, body:-3, open:0.9, cp:1.1, brain:50, dim:1.05, strife:-0.03 },
    cooperative: { n:T('Cooperative breeding'), ic:'⚘',
      d:T('Grandmothers, siblings and other "alloparents" help raise children: fuels big brains and fast reproduction (Hrdy\'s "Mothers and Others").'),
      neF:0.3, r:0.003, aggr:-0.2, body:0, open:1.1, cp:1.25, brain:80, dim:1.1, strife:-0.05 },
    solitary: { n:T('Solitary ranging'), ic:'◌',
      req: homininRequirement(d => bandSize(d.traits.sociality) <= 25 ? null :
        T('Needs bands of 25 or fewer (now {band}).', { band: bandSize(d.traits.sociality) })),
      d:T('Adults forage alone over their own ranges and meet mainly to mate; mothers raise the young alone (monitor lizards, raccoons, orangutans). Little cooperation, and little culture passes between generations.'),
      neF:0.4, r:0, aggr:0.05, body:0, open:0.6, cp:0.7, brain:-30, dim:1.2, war:-0.04, strife:-0.02 },
    matrilineal: { n:T('Matrilineal families'), ic:'♁',
      req: homininRequirement(d => d.traits.longevity >= 0.5 && d.traits.aggression <= 0.4 ? null :
        T('Needs longevity of at least 50% and reactive aggression of 40% or less (now {life}% and {aggr}%).', { life: pc(d.traits.longevity), aggr: pc(d.traits.aggression) })),
      d:T('Mothers, daughters and grandmothers stay together for life and are led by the oldest; males leave or live apart (elephants, orcas, sperm whales). Old matriarchs carry what the family knows.'),
      neF:0.32, r:0.001, aggr:-0.15, body:2, open:0.9, cp:1.2, brain:40, dim:1.3, war:-0.03, strife:-0.04 },
    display: { n:T('Display mating'), ic:'♫',
      d:T('At courtship gatherings, females compare calls, movements or ornaments. Conspicuous facial colouring can attract mates. A few males father many offspring, reducing effective population size. Fathers provide little direct care, so mothers and other carers bear more of the cost.'),
      neF:0.25, r:0, aggr:0.05, body:1, open:1.1, cp:0.95, brain:0, dim:1.15, war:0, strife:0.02 },
  };
  const SOCIAL_COST = 4, SOCIAL_COOLDOWN = 10000;
  // how well each mating system fits a people's bodies and minds: a good fit is cheap, a poor fit costly (never forbidden).
  // Big, dimorphic, aggressive males push towards harems; pair bonds need language and small size differences; cooperative
  // breeding needs big groups and long-lived grandmothers.
  // provisioning: a big brain growing slowly costs a mother more than she can forage alone (Aiello & Key 2002; Hrdy 2009),
  // so the bigger the brain, the worse systems in which mothers feed their young unaided fit, and the better those in which
  // fathers or other helpers bring food. 0 at habilis grade (≤ 600 cc), 1 at ~1,200 cc: early H. erectus (~760 cc) starts in
  // chimpanzee-like groups at a near-neutral fit; once brains near 1,000 cc pair bonds clearly suit them better. Every system
  // with helpers gets the same bonus, so this only separates lone mothers from helped ones and leaves the order among
  // pair bonds and cooperative breeding to the other terms. Harem males guard their young (less infanticide) but do not feed
  // them (gorillas), so harems fare almost as badly as chimpanzee-like groups (at −0.4 they became the easy way out of them for
  // big-brained erectus). Bonobo females share some food with each other.
  const SOCIAL_PROV = { promiscuous: -0.8, bonobo: -0.6, harem: -0.7, mixed: 0.6, monogamy: 0.6, cooperative: 0.6, solitary: -0.9, matrilineal: 0.4, display: -0.8 };
  function socialFit(d, k) {
    const t = d.traits, dim = t.dimorph, P = {};
    const load = clamp((t.brain - 600) / 600, 0, 1);
    const kind = d.clade && d.clade !== 'homo'; // Many Kinds: brain is a cognitive equivalent there, not tissue a mother must feed
    if (load > 0 && SOCIAL_PROV[k] && !kind) P.provisioning = SOCIAL_PROV[k] * load;
    const nat = kind ? d.kindSocial || (typeof ManyKinds !== 'undefined' && ManyKinds.BIO[d.clade] ? ManyKinds.BIO[d.clade].social : null) : null;
    if (nat) P.nature = k === nat ? 0.8 : 0; // the system the kind's body and life history evolved with (older saves: the kind's own)
    /* hunting: one-male units suit folivores whose females feed in one patch (gorillas); meat-eaters who drive carnivores off
       carcasses and run down big game need allied men (Domínguez-Rodrigo 2002; Bunn 2007), and harem males are rivals. Without
       it, harems spread through meat-eating erectus from ~1.2 Ma in 2 of 5 runs (a harem raises dimorphism and aggression, gene
       flow carries them to neighbours, who then copy the harem); plant-eating Paranthropus is untouched */
    if (k === 'harem') { P.dimorphism = 1.6 * (dim - 1.3); P.aggression = 0.8 * (t.aggression - 0.5); P.language = -0.5 * Math.max(0, t.language - 0.4); P.hunting = -1.5 * Math.max(0, (t.carnivory || 0) - 0.15); }
    else if (k === 'promiscuous') { P.dimorphism = -1.2 * Math.abs(dim - 1.3) + 0.15; P.language = -0.9 * Math.max(0, t.language - 0.3); P.aggression = 0.6 * (t.aggression - 0.4); }
    else if (k === 'bonobo') { P.aggression = -1.6 * (t.aggression - 0.35); P.tameness = 1.2 * ((t.tame || 0) - 0.3); P.language = -0.6 * Math.max(0, t.language - 0.45); }
    else if (k === 'mixed') { P.language = 1.4 * (t.language - 0.25); P.dimorphism = -1.2 * Math.max(0, Math.abs(dim - 1.2) - 0.1); }
    else if (k === 'monogamy') { P.dimorphism = -2.2 * Math.max(0, dim - 1.1); P.language = 1.6 * (t.language - 0.3); P.aggression = -0.6 * Math.max(0, t.aggression - 0.45); }
    else if (k === 'cooperative') { P.groups = 1.6 * (t.sociality - 0.4); P.grandmothers = 1.6 * (t.longevity - 0.3); P.language = 0.6 * (t.language - 0.4); }
    else if (k === 'solitary') { P.groups = -2.4 * (t.sociality - 0.08); P.aggression = 0.4 * (t.aggression - 0.4); }
    else if (k === 'matrilineal') { P.grandmothers = 1.6 * (t.longevity - 0.4); P.dimorphism = 0.6 * Math.min(0.4, dim - 1.1); P.aggression = -0.6 * Math.max(0, t.aggression - 0.45); }
    else if (k === 'display' && kind) { P.groups = -1.6 * (t.sociality - 0.1); P.dimorphism = -0.8 * Math.max(0, dim - 1.3); }
    if (!kind) {
      if (k === 'solitary') P.childhood = clamp((11 - t.childhood) * 0.12, -0.6, 0.6);
      if (k === 'matrilineal') P.tameness = 0.8 * (t.tame - 0.25);
      if (k === 'display') {
        // Periodic gatherings give choosers access to several displaying partners.
        P.gatherings = has(d, 'exchange') ? 0.3 : 0;
        P.performance = has(d, 'music') ? 0.45 : 0;
      }
    }
    let s = 0; for (const x in P) s += P[x];
    s = clamp(s, -1.5, 1.2);
    const cost = Math.max(1, Math.min(24, Math.round(SOCIAL_COST * Math.pow(2, -1.4 * s))));
    // a mating system is both evolved disposition (EP) and custom: marriage rules, who helps raise children (TP)
    return { cost, ep: Math.max(1, Math.ceil(cost / 2)), cp: Math.max(1, cost), parts: P, fit: s };
  }

  // ---------------- tool cultures (map mode) ----------------
  const TOOL_TIERS = [
    { n:T('Oldowan-like core tools'), c:[150,150,150] }, { n:T('Acheulean handaxes'), c:[205,170,110] },
    { n:T('Middle Palaeolithic / MSA (Levallois)'), c:[235,130,60] }, { n:T('Late Pleistocene symbolic (late MSA, Upper Palaeolithic, LSA)'), c:[230,60,80] },
    { n:T('Neolithic farming'), c:[110,210,90] }, { n:T('Metal ages'), c:[240,210,70] },
    { n:T('States & writing'), c:[80,200,240] }, { n:T('Industrial'), c:[245,245,255] }];
  function toolTier(d) {
    if (has(d, 'industry')) return 7; if (has(d, 'states')) return 6; if (has(d, 'metallurgy')) return 5;
    if (has(d, 'agriculture')) return 4; if (has(d, 'projectile') || has(d, 'symbolism')) return 3;
    if (has(d, 'levallois')) return 2; if (has(d, 'acheulean')) return 1; return 0;
  }

  // ---------------- destinies: fantasy archetypes ----------------
  // cond: list of [label, test(d)]. mods multiply carrying capacity in matching cells, or modify other systems.
  const TR = d => d.traits, A = (d, k) => d.alleles[k] || 0;
  // ---- helpers for destiny conditions ----
  const ST = () => (typeof States !== 'undefined' && States.alive) ? States : null;
  const ownStates = d => { const X = ST(); return X ? X.alive().filter(P => P.deme === d.id) : []; };
  // a hermit realm: no trade partners, no wars, no overlord or vassals, and no trade or war at the level of the people
  const isolated = d => {
    const X = ST(), own = ownStates(d); if (!X || !own.length) return false;
    const ids = new Set(own.map(P => P.id));
    for (const P of own) {
      if ((P.trade && P.trade.length) || P.overlord) return false;
      for (const Q of X.alive()) if (!ids.has(Q.id) && (X.atWar(P.id, Q.id) || Q.overlord === P.id)) return false;
    }
    return !(d.trade && d.trade.length) && !(d.wars || []).some(w => typeof Sim !== 'undefined' && w.until < Sim.t);
  };
  // lineages that have left at least a trace (≥ 0.5%) in your genome
  const foreignLineages = d => Object.entries(d.anc).filter(([k, v]) => +k !== d.lineage && v >= 0.005).length;
  /* foreign ancestry gained recently: the drop in your own lineage's share since the oldest sample of the last 1,000 years
     (d.ancHist: [t, own share], kept by Sim.updateArche). Admixture a people was born with, or took in long ago, is history,
     not an open border; an unknown past (too young a record) counts as open */
  const recentAdmix = d => {
    const h = d.ancHist, now = typeof Sim !== 'undefined' ? Sim.t : 0, own = d.anc[d.lineage] || 0;
    if (!h || !h.length) return 1;
    let ref = null; for (const [t, v] of h) if (t - now <= 1000 + 1e-6 && (!ref || t > ref[0])) ref = [t, v];
    if (!ref || ref[0] - now < 800) return 1;
    return Math.max(0, ref[1] - own);
  };
  const deathShare = (d, id) => { if (typeof Sim === 'undefined' || !Sim.mortality) return 0; const mo = Sim.mortality(d); const i = DEATHS.findIndex(D => D.id === id); return i >= 0 ? mo.causes[i] : 0; };
  /* what a condition that is not a trait threshold depends on (3rd element; shown in the Goals tab, and such conditions are never
     "within a step"): a skill (or its absence), a social system, a gene variant, where your people live, your policy and relations,
     recent ancestry, or the wider world */
  const SK = id => ({ kind: 'skill', id }), NOSK = id => ({ kind: 'noskill', id }), SOC = id => ({ kind: 'social', id }), GENE = id => ({ kind: 'gene', id }),
    LAND = { kind: 'land' }, STATE = { kind: 'state' }, POL = { kind: 'policy' }, ANC = { kind: 'anc' }, WORLD = { kind: 'world' };
  const routeYears = 2000, highlandShare = 0.30, huntShare = 0.40;
  const canopyForest = { kind: 'forest', enter: 0.50, keep: 0.40 };
  function altitudeTolerance(d) {
    const ep = A(d, 'epas1'), eg = A(d, 'egln1');
    return Math.min(1, TR(d).altitude + 0.45 * ep + 0.2 * eg + 0.15 * ep * eg);
  }
  function dwarfAdaptations(d, margin = 0) {
    return [altitudeTolerance(d) >= 0.6 - margin * TRAITS.altitude.step, TR(d).cold >= 0.5 - margin * TRAITS.cold.step,
      TR(d).cave >= 0.4 - margin * TRAITS.cave.step];
  }
  const elfForest = { kind: 'forest', enter: 0.40, keep: 0.33 };
  const ARCHETYPES = [
    { id:'halflings', n:T('Halflings'), ic:'🍄', insp:T('Hobbits — cf. H. floresiensis & H. luzonensis'),
      cond:[[T('Body mass ≤ 35 kg'), d => TR(d).body <= 35]], mods:{ k:1.15, forest:1.15 }, fx:T('Small bodies need little food: +15% capacity, +15% more in forests.') },
    { id:'dwarves', n:T('Mountain dwarves'), ic:'⛏', insp:T('Dwarves'),
      cond:[[T('Highland homeland'), d => d.highlandYears >= routeYears && d.env.mountain >= highlandShare, { kind:'highland', keep:d => d.env.mountain >= highlandShare }], [T('Two mountain adaptations'), d => dwarfAdaptations(d).filter(Boolean).length >= 2, { kind:'adaptations', keep:d => dwarfAdaptations(d, 1).filter(Boolean).length >= 2 }], [T('Stature ≤ 155 cm'), d => TR(d).stature <= 155], [T('Robust build (≥ 65%)'), d => build(TR(d)) >= 0.65]],
      mods:{ mountain:1.4, coldLim:3, metal:1.4 }, fx:T('Halls under the mountains: +40% in highlands, −3 °C cold limit, metallurgy ×1.4.') },
    { id:'elves', n:T('Elves'), ic:'🌿', insp:T('Long-lived, peaceful forest folk'),
      cond:[[T('Longevity ≥ 80%'), d => TR(d).longevity >= 0.8], [T('Aggression ≤ 25%'), d => TR(d).aggression <= 0.25], [T('Symbolic culture'), d => has(d, 'symbolism'), SK('symbolism')], [T('Mostly forest-dwelling'), d => d.env.forest >= elfForest.enter, elfForest], [T('Tall and gracile (≥ 175 cm, build ≤ 35%)'), d => TR(d).stature >= 175 && build(TR(d)) <= 0.35]],
      mods:{ forest:1.25, cp:1.3, decay:0.3, game:1.1 }, fx:T('+25% in forests, +30% tradition points; elders who live for centuries keep skills from fading (skill loss ×0.3); forests stay rich in game.') + ' ' + T('Elves can extend childhood to 40 years. Their fertility declines from 80 and ends at 120, both later if childhood exceeds 20 years.') },
    { id:'morlocks', n:T('Morlocks'), ic:'🌑', insp:T('H. G. Wells\'s underground people'),
      cond:[[T('Cave life ≥ 70%'), d => TR(d).cave >= 0.7], [T('Pale skin ≤ 25%'), d => effSkin(d) <= 0.25]],
      mods:{ mountain:1.2, desert:1.2, alpha:0.3, karst:1.6, shelter:0.7, elusive:0.15 }, fx:T('Masters of the underdark: +60% from caves and karst, 70% sheltered from droughts, eruptions and cold snaps, night raids make them fearsome, and they are hard to root out.') },
    { id:'superhumans', n:T('Superhumans'), ic:'✦', insp:T('Übermenschen'),
      cond:[[T('Brain ≥ 1,600 cc'), d => TR(d).brain >= 1600], [T('Language ≥ 95%'), d => TR(d).language >= 0.95], [T('Longevity ≥ 70%'), d => TR(d).longevity >= 0.7], [T('Crowd immunity ≥ 70%'), d => TR(d).crowdImm >= 0.7]],
      mods:{ k:1.1, cp:1.5, ep:1.3, plague:0.3, decay:0.5, stage:1.5 }, fx:T('+50% tradition points, +30% evolution points, +10% capacity, near-immune to epidemics (−70%), skills rarely lost, and states form faster.') },
    { id:'cannibals', n:T('Cannibals'), ic:'🦴', insp:T('Gran Dolina\'s H. antecessor, Gough\'s Cave'),
      cond:[[T('Meat specialisation ≥ 60%'), d => TR(d).carnivory >= 0.6], [T('Aggression ≥ 70%'), d => TR(d).aggression >= 0.7]],
      mods:{ shared:1.15, alpha:0.2, kuru:true }, fx:T('Rivals become food: +15% capacity where they share land with others. Beware kuru-like prion outbreaks.') }, /* was +35% and +0.3: an easy bar (meat, aggression) for the strongest squeeze on neighbours */
    { id:'giants', n:T('Giants'), ic:'⛰', insp:T('Nephilim, Gigantopithecus legends'),
      cond:[[T('Body mass ≥ 85 kg'), d => TR(d).body >= 85], [T('Stature ≥ 185 cm'), d => TR(d).stature >= 185]], mods:{ alpha:0.25, coldLim:3 }, fx:T('Overpower rivals; −3 °C cold limit.') },
    { id:'wildmen', n:T('Wildmen'), ic:'❄', insp:T('Yeti, almas, sasquatch'),
      cond:[[T('Fur ≥ 70%'), d => TR(d).fur >= 0.7], [T('Cold physiology ≥ 60%'), d => TR(d).cold >= 0.6], [T('Altitude ≥ 40%'), d => TR(d).altitude >= 0.4]],
      mods:{ cold:1.25, mountain:1.25, elusive:0.2 }, fx:T('+25% in cold and mountains; elusive — hard for others to displace.') },
    { id:'merfolk', n:T('Sea nomads'), ic:'🌊', insp:T('Merfolk — cf. the Bajau'),
      cond:[[T('Diving ≥ 70%'), d => TR(d).diving >= 0.7], [T('Shellfish & fishing'), d => has(d, 'fishing'), SK('fishing')], [T('Large-spleen variant (PDE10A) ≥ 30%'), d => A(d, 'pde10a') >= 0.3, GENE('pde10a')]],
      mods:{ coast:1.5, sea:2 }, fx:T('+50% on coasts; sea crossings twice as frequent.') },
    { id:'orcs', n:T('Brutes'), ic:'⚔', insp:T('Orcs'),
      cond:[[T('Aggression ≥ 80%'), d => TR(d).aggression >= 0.8], [T('Body mass ≥ 70 kg'), d => TR(d).body >= 70], [T('Language ≤ 50%'), d => TR(d).language <= 0.5]],
      mods:{ alpha:0.35, cp:0.8 }, fx:T('Terrifying in conflict (+0.35 competition), but −20% tradition points.') },
    { id:'bonobos', n:T('Peace folk'), ic:'☮', insp:T('The bonobo way: make love, not war'), // bonobos: promiscuous, female coalitions, self-domesticated (Hare & Wrangham)
      cond:[[T('Female-bonded multi-male groups'), d => d.social === 'bonobo', SOC('bonobo')], [T('Aggression ≤ 20%'), d => TR(d).aggression <= 0.2], [T('Tameness ≥ 50%'), d => TR(d).tame >= 0.5]],
      mods:{ open:2, k:1.08, cp:1.1 }, fx:T('Twice the gene flow with neighbours, +8% capacity, +10% tradition points.') + ' ' + T('Female-bonded groups favour tameness over generations.') },
    { id:'wolfkin', n:T('Wolf-kin'), ic:'🐺', insp:T('Werewolf packs'),
      cond:[[T('Meat specialisation or sustained game hunting'), d => TR(d).carnivory >= 0.5 || (d.huntingYears >= routeYears && d.env.hunted >= huntShare), { kind:'hunting', keep:d => TR(d).carnivory >= 0.5 - TRAITS.carnivory.step }], [T('Group size ≥ {n}', { n: bandSize(0.6) }), d => TR(d).sociality >= 0.6], [T('Dogs'), d => has(d, 'dogs'), SK('dogs')]],
      mods:{ open:1.0, openLand:1.3 }, fx:T('Pack hunting: +30% on open land.') + ' ' + T('Hunting with dogs on open land favours larger groups.') },
    { id:'horselords', n:T('Steppe horse-lords'), ic:'🐎', insp:T('Scythians, Mongols'),
      cond:[[T('Pastoralism'), d => has(d, 'pastoralism'), SK('pastoralism')], [T('Horse riding'), d => has(d, 'horses'), SK('horses')], [T('Lactase persistence ≥ 50%'), d => A(d, 'lct') >= 0.5, GENE('lct')], [T('Aggression ≥ 50%'), d => TR(d).aggression >= 0.5]],
      mods:{ openLand:1.3, disperse:1.5, alpha:0.15 }, fx:T('+30% on grasslands, ×1.5 dispersal, stronger in conflict.') },
    { id:'leafeaters', n:T('Leaf-eaters'), ic:'🍃', insp:T('Ent-like, gentle browsers'),
      cond:[[T('Plant specialisation ≥ 75% (obligate)'), d => TR(d).herbivory >= 0.75]], mods:{ forest:1.3 }, fx:T('+30% in forests.') },
    { id:'hive', n:T('Hive folk'), ic:'⬡', insp:T('Eusocial collectives'),
      cond:[[T('Cooperative breeding'), d => d.social === 'cooperative', SOC('cooperative')], [T('Group size ≥ {n}', { n: bandSize(0.9) }), d => TR(d).sociality >= 0.9], [T('Aggression ≤ 30%'), d => TR(d).aggression <= 0.3]],
      mods:{ cp:1.4, k:1.15, neF:0.4, r:0.85, alpha:0.25, decay:0.6 }, fx:T('Castes of workers and a few breeding pairs: +40% culture, +15% capacity, a disciplined defence (+0.25 in conflict) and stable skills — but slower growth and a tiny effective population.') },
    { id:'frost', n:T('Frost giants'), ic:'🧊', insp:T('Jötnar'),
      cond:[[T('Cold physiology ≥ 85%'), d => TR(d).cold >= 0.85], [T('Fur ≥ 50%'), d => TR(d).fur >= 0.5], [T('Body mass ≥ 70 kg'), d => TR(d).body >= 70]],
      mods:{ coldLim:8 }, fx:T('Live at the ice margin: −8 °C cold limit.') },
    { id:'dune', n:T('Dune walkers'), ic:'☀', insp:T('Desert wanderers (Fremen)'),
      cond:[[T('Endurance ≥ 85%'), d => TR(d).endurance >= 0.85], [T('Fur ≤ 20%'), d => TR(d).fur <= 0.2], [T('≥ 30% of range in deserts'), d => d.env.desert >= 0.3, LAND]],
      mods:{ dune:1.25 }, fx:T('+25% from wild foods in deserts, +12% in semi-desert scrub.') }, /* was ×2 on both, stacking with open-land and herding gains: one arid people outgrew a continent */
    { id:'amazons', n:T('Amazons'), ic:'🏹', insp:T('Female-led warrior societies of Greek legend; spotted-hyena matriarchies'),
      cond:[[T('Women the larger sex (dimorphism ≤ 0.85×)'), d => TR(d).dimorph <= 0.85], [T('Aggression ≥ 50%'), d => TR(d).aggression >= 0.5], [T('Projectile weapons'), d => has(d, 'projectile'), SK('projectile')]],
      mods:{ alpha:0.15, cp:1.05, openLand:1.1 }, fx:T('Formidable mounted or foot archers: stronger in conflict, +10% on open land.') },
    { id:'chimera', n:T('Chimera folk'), ic:'🧬', insp:T('Hybrid species — cf. the Lapedo child, Oase 1 and "Denny"'),
      cond:[[T('Your lineage arose by hybridisation'), d => { const L = typeof Sim !== 'undefined' && Sim.lin(d.lineage); return !!(L && L.hybrid); }, WORLD]],
      mods:{ k:1.08, open:1.3, decay:0.9 }, fx:T('Hybrid vigour and a mixed heritage: +8% capacity, freer gene flow, and the best of both parent cultures.') },
    { id:'mammoth', n:T('Mammoth riders'), ic:'🦣', insp:T('Fantasy mounted megafauna — no real people ever did this'),
      cond:[[T('Megafauna taming'), d => has(d, 'mammoths'), SK('mammoths')], [T('≥ 30% of range in steppe, tundra or taiga'), d => (d.env.coldOpen || 0) >= 0.3, LAND]],
      mods:{ openLand:1.25, cold:1.25, disperse:1.4, alpha:0.2 }, fx:T('Living tanks and pack animals: +25% on open and cold land, ×1.4 dispersal, stronger in conflict.') },
    { id:'stewards', n:T('Guardians of the wild'), ic:'🌳', insp:T('Totemic hunting taboos and conservation'),
      cond:[[T('Sustainable hunting'), d => has(d, 'stewardship'), SK('stewardship')], [T('Megafauna thriving at home (≥ 95%)'), d => typeof Sim !== 'undefined' && Sim.mega[d.region] >= 0.95, LAND], [T('Game stock ≥ 80% in your range'), d => (d.env.gameStock || 0) >= 0.8, LAND]],
      mods:{ game:1.2, forest:1.1, steward:0.5 }, fx:T('Herds that never run out: +20% from game, gentler still on the land.') },
    { id:'hermits', n:T('Hermit kingdom'), ic:'🏯', insp:T('Edo Japan, Joseon Korea'),
      cond:[[T('Your people rule a state'), d => ownStates(d).length > 0, STATE], [T('At least 8 other states in the world'), d => { const X = ST(); return !!X && X.alive().filter(P => P.deme !== d.id).length >= 8; }, WORLD],
        [T('No trade, wars, overlords or vassals'), d => isolated(d), POL], [T('Openness to outsiders ≤ 0.3'), d => d.policy.openness <= 0.3, POL], [T('Sealed for a millennium: foreign ancestry up by ≤ 1% over the last 1,000 years (old admixture does not count)'), d => recentAdmix(d) <= 0.01, ANC]],
      mods:{ closed:1, elusive:0.3, k:1.05 }, fx:T('Sealed borders: immune to imported epidemics and novel pathogens, very hard to displace, +5% capacity — but little gene flow or borrowed ideas.') },
    { id:'ancestor', n:T('Ancestor of all'), ic:'🌍', insp:T('The real story of H. sapiens'),
      cond:[[T('Your lineage ≥ 50% of all living hominin ancestry'), d => (d._ancShare || 0) >= 0.5, WORLD], [T('Your lineage lives in ≥ 6 regions'), d => (d._linRegions || 0) >= 6, WORLD],
        [T('Carries DNA (≥ 0.5%) from at least 2 other lineages'), d => foreignLineages(d) >= 2, ANC]],
      mods:{ cp:1.05 }, fx:T('Most people alive descend from you. A goal in itself.') },
    { id:'thalasso', n:T('Sea traders'), ic:'⚓', insp:T('Minoans, Phoenicians, Austronesian voyagers'),
      cond:[[T('Maritime trade'), d => has(d, 'seatrade'), SK('seatrade')], [T('≥ 35% of people on coasts'), d => (d.env.coast || 0) >= 0.35, LAND], [T('Aggression ≤ 50%'), d => TR(d).aggression <= 0.5]],
      mods:{ coast:1.3, sea:2, cp:1.2, open:1.3 }, fx:T('A thalassocracy: +30% on coasts, twice the voyages, +20% culture, and ideas and genes flow along the sea lanes.') },
    { id:'affluent', n:T('Original affluent society'), ic:'🪶', insp:T('Sahlins (1966): foragers who meet their needs in a few hours\' work a day'),
      cond:[[T('No farming'), d => !has(d, 'agriculture'), NOSK('agriculture')], [T('After 10,000 years ago'), d => typeof Sim !== 'undefined' && Sim.t < 10000, WORLD], [T('Food return ≥ 9,000 kcal per hour of foraging (a few hours\' work a day)'), d => typeof Sim !== 'undefined' && Sim.forageReturn && Sim.forageReturn(d) >= 9000, LAND], [T('Sustainable hunting or landscape burning'), d => has(d, 'stewardship') || has(d, 'firestick'), SK('stewardship')],
        [T('Diet quality ≥ 60%'), d => (d.env.q || 0) >= 0.6, LAND], [T('Famine ≤ 5% of adult deaths'), d => typeof Sim !== 'undefined' && Sim.t < 10000 && !has(d, 'agriculture') && deathShare(d, 'starve') <= 0.05, LAND]],
      mods:{ k:1.25, alpha:0.25, cp:1.1, plague:0.5 }, fx:T('Foragers who never needed farming: +25% capacity, fierce defence of home ground against farmers, half the disease.') },
    { id:'sages', n:T('Methuselahs'), ic:'⌛', insp:T('Patriarchs of legend'),
      cond:[[T('Longevity ≥ 95%'), d => TR(d).longevity >= 0.95]], mods:{ cp:1.4, r:0.85 }, fx:T('+40% tradition points; slower growth.') },
    // ---- anatomy & activity (v12): fantasy routes ----
    { id:'nightfolk', n:T('Night folk'), ic:'🦉', insp:T('Nocturnal peoples of myth — cf. tarsiers and owl monkeys'),
      cond:[[T('Nocturnal (activity cycle ≥ 75%)'), d => TR(d).nocturn >= 0.75], [T('Low-light vision ≥ 70%'), d => TR(d).nightVis >= 0.7]],
      mods:{ desert:1.2, alpha:0.15, elusive:0.1 }, fx:T('Masters of the dark: +20% in deserts and scrub (no midday heat), feared night raiders, hard to pin down. With deep caves and pale skin they make true Morlocks.') + ' ' + T('Before full night life, good low-light vision improves dusk hunting in hot country and caves.') },
    { id:'canopy', n:T('Canopy folk'), ic:'🐒', insp:T('Tree-dwelling peoples of fable — cf. marmosets and orangutans'),
      cond:[[T('Climbing ≥ 70%'), d => TR(d).arboreal >= 0.7], [T('Claw-like nails ≥ 50%'), d => TR(d).claws >= 0.5], [T('Mostly forest-dwelling'), d => d.env.forest >= canopyForest.enter, canopyForest]],
      mods:{ forest:1.25, elusive:0.15 }, fx:T('A life in the trees: +25% in forests, and hard for ground-dwellers to drive out.') + ' ' + T('Forest foods favour climbing. At 50% climbing you can develop claw-like nails.') },
    { id:'sleepers', n:T('Winter sleepers'), ic:'💤', insp:T('Hibernating folk — cf. the fat-tailed dwarf lemur'),
      cond:[[T('Hibernation ≥ 70%'), d => TR(d).torpor >= 0.7], [T('Fat reserves ≥ 70%'), d => TR(d).fat >= 0.7], [T('Mean temperature below 0 °C'), d => d.env.meanT < 0, LAND]],
      mods:{ cold:1.25, coldLim:3, cp:0.9, alpha:-0.15 }, fx:T('They sleep out the winter: +25% on frozen land and a −3 °C cold limit, but −10% tradition points, and raiders find whole camps asleep (−0.15 in conflict).') },
  ];
  const ARCH = Object.fromEntries(ARCHETYPES.map(a => [a.id, a]));
  function archeProgress(d, a) { const ok = a.cond.map(([l, f]) => [l, !!f(d)]); return { ok, all: ok.every(x => x[1]) }; }
  /* how far a condition is from holding in trait steps: the single trait, and direction, that makes test f true in the fewest
     steps (at most maxS), or null when no one trait can (skills, social systems, land, ancestry…). Traits are moved in place and
     always restored */
  function condGap(d, f, maxS) {
    maxS = maxS || 40; let best = null; const tr = d.traits;
    for (const k of TRAIT_KEYS) {
      const def = TRAITS[k], v0 = tr[k]; if (typeof v0 !== 'number' || !def.step) continue;
      for (const dir of [1, -1]) {
        const lim = dir > 0 ? def.max : def.min; if ((lim - v0) * dir <= 1e-9) continue;
        let found = 0;
        try {
          tr[k] = lim;
          if (f(d)) {
            const smax = best ? Math.min(maxS, best.steps - 1) : maxS;
            for (let s = 1; s <= smax; s++) { let v = v0 + dir * s * def.step; if ((v - lim) * dir > 0) v = lim; tr[k] = v; if (f(d)) { found = s; break; } if (v === lim) break; }
          }
        } catch (e) { found = 0; } finally { tr[k] = v0; }
        if (found && (!best || found < best.steps)) best = { k, dir, steps: found };
      }
    }
    return best;
  }
  // per condition: [label, ok, gap, need] (gap: condGap for a failing trait condition, else null; need: the condition's kind tag)
  function archeGaps(d, a) { return a.cond.map(([l, f, need]) => { const ok = !!f(d); return [l, ok, ok || need ? null : condGap(d, f), need || null]; }); }
  const ADD = new Set(['coldLim', 'alpha', 'elusive', 'shelter', 'closed']);
  const COAST_CAP = 1.6, SEA_CAP = 2.5;
  function mods(d) {
    const m = { k:1, forest:1, desert:1, mountain:1, coast:1, cold:1, openLand:1, shared:1, coldLim:0, alpha:0, elusive:0,
      cp:1, ep:1, dune:1, sea:1, r:1, disperse:1, open:1, neF:1, metal:1, decay:1, plague:1, karst:1, shelter:0, closed:0, stage:1, game:1, steward:1, farm:1 };
    const apply = x => { for (const k in x) if (typeof x[k] === 'number') { if (ADD.has(k)) m[k] += x[k]; else m[k] *= x[k]; } };
    const applyW = (x, w) => { for (const k in x) if (typeof x[k] === 'number') { if (ADD.has(k)) m[k] += x[k] * w; else m[k] *= Math.pow(x[k], w); } };
    for (const id of d.arche) apply(ARCH[id].mods);
    /* beliefs are a mix (d.bel shares, js/taboos.js): a faith held by two thirds or more acts in full, smaller ones in part */
    if (d.bel) { for (const k in d.bel) if (BELIEFS[k] && d.bel[k] > 0.02) applyW(BELIEFS[k].mods, Math.min(1, 1.5 * d.bel[k])); }
    else if (d.belief && BELIEFS[d.belief]) apply(BELIEFS[d.belief].mods);
    if (d.figures) for (const fg of d.figures) if (FIGURES[fg.role]) apply(FIGURES[fg.role].mods);
    if (typeof Taboos !== 'undefined') Taboos.mods(d, m); /*taboos:mods*/
    /* coast and sea bonuses from several destinies, beliefs and figures (sea nomads ×1.5, thalassocracy ×1.3; ×2 sea crossings each)
       multiplied to ×1.95 on every coast and ×4 crossings: capped so that stacking them adds little beyond the best one */
    if (m.coast > COAST_CAP) m.coast = COAST_CAP;
    if (m.sea > SEA_CAP) m.sea = SEA_CAP;
    return m;
  }
  // belief systems: each symbolic people holds a mix of them, pulled by its conditions (js/taboos.js)
  const BELIEFS = {
    ancestors:   { n:T('Ancestor veneration'), ic:'🕯', d:T('The dead are honoured and elders heard: knowledge is handed down with care.'), mods:{ decay:0.6, cp:1.08 } },
    animism:     { n:T('Animism & hunting taboos'), ic:'🦌', d:T('Every animal and place has a spirit; hunting is bound by taboo and restraint.'), mods:{ game:1.15, steward:0.5 } },
    earthmother: { n:T('Earth mother & fertility'), ic:'🌾', d:T('Rites of birth, rain and harvest.'), mods:{ r:1.06, farm:1.1 } },
    skygods:     { n:T('Sky gods & divine kings'), ic:'☀', d:T('Rulers claim heaven\'s mandate; temples store grain and command labour.'), mods:{ stage:1.6, alpha:0.1 } },
    warrior:     { n:T('Warrior cult'), ic:'⚔', d:T('Glory, revenge and the honoured dead: raiding is sacred.'), mods:{ alpha:0.25, cp:0.95 } },
    mystery:     { n:T('Mystery cult & pilgrimage'), ic:'🌀', d:T('Initiation, ecstatic rites and pilgrimage draw strangers together.'), mods:{ open:1.4, cp:1.06 } },
  };
  // great figures: rare named individuals with temporary effects
  const FIGURES = {
    innovator: { n:T('the Innovator'), ic:'💡', dur:400, mods:{ cp:1.6 }, text:T('whose inventions spread from camp to camp') },
    shaman:    { n:T('the Seer'), ic:'🔮', dur:500, mods:{ cp:1.15, open:1.2, decay:0.7 }, text:T('who binds the people with visions and song') },
    warlord:   { n:T('the Warlord'), ic:'⚔', dur:300, mods:{ alpha:0.35, disperse:1.2 }, text:T('who leads raids against every neighbour') },
    healer:    { n:T('the Healer'), ic:'🌿', dur:400, mods:{ plague:0.5, r:1.05 }, text:T('whose remedies save many lives') },
    explorer:  { n:T('the Wayfinder'), ic:'🧭', dur:300, mods:{ sea:2, disperse:1.3 }, text:T('who leads the people beyond the horizon (voyages become far more likely)') },
    lawgiver:  { n:T('the Lawgiver'), ic:'📜', dur:500, mods:{ stage:2.5, cp:1.1 }, text:T('whose laws and courts outlive them') },
    matriarch: { n:T('the Clan Mother'), ic:'👑', dur:500, mods:{ r:1.08, k:1.05 }, text:T('an elder whose counsel settles feuds, arranges marriages and keeps the children fed') }, // a senior woman of influence (cf. Haudenosaunee clan mothers), not a matriarchy
  };


  // ---------------- foods & energetics ----------------
  // R: typical post-encounter return (kcal per hour of effort; cf. Kelly 2013, Hill et al. 1987, Kraft et al. 2021)
  // q: diet quality (digestible energy & protein density; raw tubers and leaves are poor without cooking or a big gut)
  const FOODS = [
    { id:'game',   n:T('Large game'),          ic:'🦌', R:15000, q:0.9,  animal:1, c:[200,70,60] },
    { id:'small',  n:T('Small game & birds'),  ic:'🐇', R:1800,  q:0.85, animal:1, c:[230,140,90] },
    { id:'fish',   n:T('Fish & shellfish'),    ic:'🐟', R:2500,  q:0.9,  animal:1, c:[70,160,230] },
    { id:'tubers', n:T('Tubers & roots'),      ic:'🥔', R:1500,  q:0.55, c:[170,120,70] },
    { id:'seeds',  n:T('Seeds & wild grains'), ic:'🌾', R:700,   q:0.65, c:[230,210,110] },
    { id:'nuts',   n:T('Nuts'),                ic:'🌰', R:2500,  q:0.8,  c:[150,100,60] },
    { id:'fruit',  n:T('Fruit & berries'),     ic:'🍒', R:2000,  q:0.75, c:[220,70,140] },
    { id:'honey',  n:T('Honey & insects'),     ic:'🍯', R:5000,  q:0.95, c:[250,190,40] },
    { id:'greens', n:T('Leaves & greens'),     ic:'🥬', R:300,   q:0.3,  c:[90,180,80] },
    { id:'crops',  n:T('Cultivated crops'),    ic:'🌽', R:2500,  q:0.8,  c:[240,230,150] },
    { id:'herds',  n:T('Livestock & dairy'),   ic:'🐄', R:3000,  q:0.85, animal:1, c:[180,90,200] },
  ];
  const FOOD_IDX = Object.fromEntries(FOODS.map((f, i) => [f.id, i]));
  // share of wild terrestrial food energy by biome: [game, small, tubers, seeds, nuts, fruit, honey, greens]
  const SHARES = [
    [0.7,0.25,0,0,0,0.02,0,0.03], [0.7,0.25,0,0,0,0.02,0,0.03], [0.7,0.25,0,0,0,0.02,0,0.03], // ocean, ice, polar
    [0.55,0.25,0.02,0.02,0,0.08,0.02,0.06],  // tundra
    [0.7,0.12,0.04,0.06,0,0.02,0.02,0.04],   // mammoth steppe
    [0.4,0.25,0.05,0.02,0.08,0.12,0.03,0.05],// taiga
    [0.25,0.15,0.12,0.06,0.2,0.12,0.05,0.05],// temperate forest
    [0.4,0.12,0.1,0.25,0.02,0.04,0.03,0.04], // temperate grassland
    [0.2,0.12,0.15,0.2,0.15,0.1,0.04,0.04],  // mediterranean
    [0.25,0.25,0.2,0.15,0,0.05,0.05,0.05],   // desert
    [0.25,0.18,0.25,0.15,0.03,0.06,0.05,0.03],// scrub
    [0.35,0.1,0.2,0.12,0.05,0.08,0.07,0.03], // savanna
    [0.18,0.12,0.25,0.05,0.1,0.18,0.08,0.04],// tropical dry forest
    [0.12,0.15,0.25,0,0.1,0.22,0.1,0.06],    // rainforest
    [0.45,0.25,0.1,0.05,0,0.05,0.02,0.08],   // alpine
    [0.5,0.2,0.05,0.05,0,0.1,0,0.1],         // lake
  ];
  const WILD = ['game', 'small', 'tubers', 'seeds', 'nuts', 'fruit', 'honey', 'greens'].map(k => FOOD_IDX[k]);
  // daily energy need (kcal/person): Kleiber BMR × activity, plus brain tissue, dependent children and big males
  function demand(tr, social, coop) {
    const M = tr.body;
    const bmr = 70 * Math.pow(M, 0.75);
    const brain = 0.21 * tr.brain;                                 // brain tissue ~0.21 kcal/cc/day: ~20% of BMR at 1,350 cc (Aiello & Wheeler 1995), ~9% of BMR at chimpanzee size
    const act = 0.75 * (bmr + brain) * (1 + 0.1 * tr.endurance);   // physical activity level ≈ 1.75–1.85
    const kids = (bmr + brain) * 0.012 * (tr.childhood - 11) * (1 - 0.4 * tr.longevity) - (coop ? 0.03 * bmr : 0);
    const dim = (bmr + brain) * 0.12 * Math.abs(tr.dimorph - 1); // whichever sex is bigger costs food
    return { bmr, brain, act, kids, dim, total: Math.max(800, bmr + brain + act + kids + dim) };
  }
  // erectus-like reference (57 kg, 900 cc, default traits). Was 2730 with the old brain term 0.25 × (cc − 450); re-normalised
  // (× 1.049) when brain tissue became 0.21 × cc, so a default person still needs 1 reference unit and only relative costs moved
  const DEMAND_REF = 2863;
  // brain-size ceiling from the years of growth: ~120 cc per year of childhood less 150 (570 cc at 6 yrs, 990 at 9.5, 1,530 at 14,
  // 1,650 at 15). Childhood length is only a ceiling, not a recipe: chimpanzees take ~12 years to grow a 380 cc brain. Was
  // 400 + 70 × childhood, which capped a 14-year Neanderthal childhood at 1,380 cc, below late Neanderthals (~1,450–1,500 cc).
  const maxBrain = childhood => 120 * childhood - 150;
  // newborn brain from adult brain (allometry through chimpanzee ~150/380 cc and human ~380/1,350 cc; DeSilva & Lesnik 2008):
  // ~280 cc for H. erectus (900 cc), ~400 cc for Neanderthals (1,450 cc)
  const neonatalBrain = brain => 150 * Math.pow(Math.max(200, brain) / 380, 0.733);
  // how tight birth is (0 = easy): the newborn's head against the size of the mother (a bigger mother has a bigger birth canal);
  // ~0.8 for modern humans and Neanderthals, 0 for H. erectus-sized and smaller brains
  const birthTightness = tr => Math.max(0, (neonatalBrain(tr.brain) - 265 * Math.pow(Math.max(20, tr.body) / 55, 0.4)) / 140);

  // ---------------- domesticates & lifeways ----------------
  // suit: biome index → suitability (0–1). origin: macro-regions where wild ancestors were domesticated.
  // biomes: 2 polar 3 tundra 4 steppe 5 taiga 6 temp.forest 7 temp.grass 8 medit 9 desert 10 scrub 11 savanna 12 trop.dry 13 rainforest 14 alpine
  const CROPS = {
    wheat:   { n:T('Wheat & barley'), ic:'🌾', cereal:true, origin:[5], suit:{ 6:0.9, 7:1, 8:1, 4:0.5, 10:0.5, 5:0.3, 11:0.4 } },
    rice:    { n:T('Rice'), ic:'🍚', cereal:true, origin:[10, 11, 9], suit:{ 12:1, 13:0.8, 6:0.7, 11:0.6 } },
    millet:  { n:T('Foxtail & broomcorn millet'), ic:'🌿', cereal:true, origin:[10], suit:{ 7:1, 4:0.8, 6:0.7, 10:0.6, 5:0.3 } },
    sorghum: { n:T('Sorghum & pearl millet'), ic:'🌱', cereal:true, origin:[1, 2, 3], suit:{ 11:1, 10:0.8, 12:0.6, 9:0.3 } },
    maize:   { n:T('Maize, beans & squash'), ic:'🌽', cereal:true, origin:[14], suit:{ 12:1, 11:0.9, 7:0.8, 6:0.8, 8:0.7, 13:0.5 } },
    manioc:   { n:T('Manioc'), ic:'🫚', origin:[15], suit:{ 13:1, 12:1, 11:0.7, 10:0.3 } },
    potato:  { n:T('Potato & quinoa'), ic:'🥔', origin:[15], suit:{ 14:1, 7:0.7, 6:0.8, 5:0.45, 4:0.5 } }, // cool, wet northern soils: the potato fed northern Europe's growth (Nunn & Qian 2011)
    taro:    { n:T('Taro, yam & banana'), ic:'🍌', origin:[13, 12, 11], suit:{ 13:1, 12:0.9, 11:0.4 } },
  };
  const ANIMALS = {
    sheep:    { n:T('Sheep & goats'), ic:'🐐', origin:[5, 4], suit:{ 7:1, 8:1, 10:0.9, 4:0.9, 14:0.7, 11:0.6 } },
    cattle:   { n:T('Cattle'), ic:'🐄', origin:[5, 9, 3], suit:{ 7:1, 11:1, 6:0.8, 8:0.8, 4:0.8, 10:0.5 } },
    pig:      { barnyard:true, n:T('Pigs'), ic:'🐖', origin:[5, 10], suit:{ 6:1, 13:0.8, 12:0.8, 8:0.6 } },
    chicken:  { barnyard:true, n:T('Chickens'), ic:'🐓', origin:[11, 10], suit:{ 12:0.6, 13:0.6, 6:0.5, 11:0.5, 7:0.4 } },
    horse:    { n:T('Horses'), ic:'🐎', origin:[7, 8], suit:{ 4:1, 7:1, 10:0.6 } },
    camel:    { n:T('Camels'), ic:'🐪', origin:[4, 7], suit:{ 9:1, 10:1 } },
    llama:    { n:T('Llamas & alpacas'), ic:'🦙', origin:[15], suit:{ 14:1, 7:0.5 } },
    yak:      { n:T('Yaks'), ic:'🐂', origin:[10, 7], suit:{ 14:1, 3:0.5 } },
    reindeer: { n:T('Reindeer'), ic:'🦌', origin:[8], suit:{ 3:1, 5:0.8, 2:0.4 } },
    dog:      { n:T('Dogs (from wolves)'), ic:'🐕', origin:[], suit:{}, companion:true },
    mammoth:  { n:T('Mammoths (fantasy)'), ic:'🦣', origin:[], suit:{}, companion:true },
  };
  // where the wild ancestors live (regions, biomes and how well each biome suits them), how hard they are to tame,
  // and whether they are big game that overhunting can wipe out. Horses and camels once ranged across North America too.
  const WILDDOM = {
    'c:wheat':   { regions:[5, 7], biomes:{ 8:1, 7:0.8, 10:0.6, 6:0.4 }, ease:1 },
    'c:rice':    { regions:[10, 11, 9], biomes:{ 12:1, 13:0.7, 6:0.6 }, ease:0.8 },
    'c:millet':  { regions:[10], biomes:{ 7:1, 6:0.7, 10:0.5 }, ease:0.8 },
    'c:sorghum': { regions:[1, 2, 3], biomes:{ 11:1, 10:0.7, 12:0.5 }, ease:0.4 },
    'c:maize':   { regions:[14], biomes:{ 12:1, 11:0.8, 7:0.5, 13:0.4, 14:0.4 }, lat:[5, 30], ease:0.25 }, // the hardest crop: teosinte was tamed by ~9 ka, but its hard-cased ears took millennia to become a staple
    'c:manioc':  { regions:[15], lat:[0, 23], biomes:{ 13:0.8, 12:1, 11:0.5 }, ease:0.5 },
    'c:potato':  { regions:[15], biomes:{ 14:1, 7:0.5 }, ease:0.5 },
    'c:taro':    { regions:[13, 12, 11], biomes:{ 13:1, 12:0.7 }, ease:0.6 },
    'a:sheep':   { regions:[5, 7], biomes:{ 10:1, 14:0.8, 8:0.7, 7:0.6 }, ease:0.5, settled:true },
    'a:cattle':  { regions:[5, 6, 9, 3], biomes:{ 7:1, 6:0.7, 11:0.7, 8:0.6 }, ease:0.35, settled:true, game:true },
    'a:pig':     { regions:[5, 6, 10, 11, 3, 9, 7], biomes:{ 6:1, 8:0.7, 12:0.7, 13:0.5, 10:0.3 }, ease:0.4, settled:true },
    'a:chicken': { regions:[11, 10, 9], biomes:{ 12:1, 13:0.8 }, ease:0.3, settled:true },
    'a:horse':   { regions:[6, 7, 8, 14], biomes:{ 4:1, 7:1, 10:0.5 }, ease:0.25, game:true },
    'a:camel':   { regions:[4, 7, 10, 14], biomes:{ 9:0.8, 10:1, 7:0.4 }, ease:0.2, game:true },
    'a:llama':   { regions:[15], biomes:{ 14:1, 10:0.5 }, ease:0.3, game:true },
    'a:yak':     { regions:[10, 7], biomes:{ 14:1 }, ease:0.2, game:true },
    'a:reindeer':{ regions:[8, 6, 14], biomes:{ 3:1, 5:0.8 }, ease:0.06, game:true }, // herded only in the last ~2–3 kyr
    'a:dog':     { regions:[6, 7, 8, 5, 10, 14, 4], biomes:{ 4:1, 3:0.9, 5:0.8, 7:0.8, 6:0.6, 10:0.4, 14:0.5 }, ease:0.06, gcost:10 }, // the first domesticate: wolves scavenging around hunters' camps largely tamed themselves
    'a:mammoth': { regions:[6, 7, 8, 14], biomes:{ 4:1, 3:0.8 }, ease:0.03, game:true, fantasy:true },
  };
  const LIFEWAYS = [
    { id:'forager', n:T('Hunter-gatherers'), c:[150,170,110] }, { id:'fisher', n:T('Fisher-foragers'), c:[70,170,230] },
    { id:'horti', n:T('Horticulture / slash-and-burn'), c:[60,190,110] }, { id:'farmer', n:T('Field farmers'), c:[230,200,70] },
    { id:'pastoral', n:T('Pastoralists'), c:[220,120,60] }, { id:'urban', n:T('Urban & specialists'), c:[230,90,230] }];
  // causes of death (map mode & panel)
  const DEATHS = [
    { id:'old', n:T('Old age'), c:[160,170,190] }, { id:'infect', n:T('Infectious disease'), c:[120,200,90] },
    { id:'pred', n:T('Predators & accidents'), c:[230,170,60] }, { id:'intra', n:T('Violence within the group'), c:[230,90,120] },
    { id:'inter', n:T('Raiding & warfare'), c:[200,40,40] }, { id:'starve', n:T('Starvation'), c:[140,100,200] }];
  const LANDUSE = [
    { n:T('Wild'), c:[0,0,0] }, { n:T('Burned / fire-managed'), c:[230,130,40] }, { n:T('Pasture'), c:[200,190,90] },
    { n:T('Cleared farmland'), c:[120,210,80] }, { n:T('Towns & cities'), c:[240,80,220] }];
  // place-name syllables for generated cities, monuments and polities, loosely by macro-region
  const SYL = {
    0:['ka','zi','mbo','tu','lu','nga','we','so'], 1:['ak','sum','me','ro','ha','ti','ba','ne'], 2:['ko','ya','ni','be','do','fa','li','ga'],
    3:['ta','mar','ush','ka','ne','ar','ib','sa'], 4:['dil','qa','ma','sab','ur','ha','ra','yam'], 5:['ur','ki','lag','esh','an','ni','bab','ash'],
    6:['bal','dun','or','vin','tor','ka','leth','mir'], 7:['tur','ak','sar','khan','ul','bek','ar','ta'], 8:['yak','ur','tun','ka','ol','ger','tai','sib'],
    9:['har','pa','mo','jo','dra','ka','lo','vi'], 10:['shang','an','yi','lu','zhou','er','li','tou'], 11:['ja','wa','ma','ta','kar','su','ri','ban'],
    12:['ma','lu','zon','ta','bo','su','li','an'], 13:['wa','rri','ngu','ka','mu','yi','ba','la'], 14:['to','ma','tla','co','ca','hu','te','pan'],
    15:['ca','ral','ku','tiwa','na','pu','qu','chan'], 16:['ha','wai','to','nga','ra','pa','ki','mo'] };
  // endings give each region a recognisable flavour
  const END = { 0:['ane','we','ga'], 1:['ia','ari','u'], 2:['o','ba','ye'], 3:['a','et','ush'], 4:['an','ah','ar'], 5:['ur','esh','ash'], 6:['a','or','en','um'],
    7:['and','ar','eh'], 8:['ar','ugan','ai'], 9:['pur','a','ar'], 10:['an','ou','ing'], 11:['a','ang','ur'], 12:['an','a','ao'], 13:['a','urra','ini'], 14:['an','co','tlan'], 15:['ca','pa','ay'], 16:['a','iki','ua'] };
  function placeName(region, rnd) {
    const sy = SYL[region] || SYL[6], en = END[region] || END[6];
    const n = rnd() < 0.55 ? 1 : 2;
    let w = '', last = '';
    for (let i = 0; i < n; i++) { let x, g = 0; do { x = sy[Math.floor(rnd() * sy.length)]; } while ((x === last || w.includes(x)) && g++ < 10); w += x; last = x; }
    if (rnd() < 0.7) { const e = en[Math.floor(rnd() * en.length)]; w = /[aeiou]$/.test(w) && /^[aeiou]/.test(e) ? w + e.slice(1) : w + e; }
    while (w.length < 4) w += sy[Math.floor(rnd() * sy.length)];
    w = w.replace(/(.)\1\1+/g, '$1$1').replace(/([aeiou])\1/g, '$1').slice(0, 11);
    return w[0].toUpperCase() + w.slice(1);
  }


  return { routeYears, highlandShare, huntShare, altitudeTolerance, dwarfAdaptations, relWhy, statureFor, bmiOf, build, BUILD_REF, buildName, effSkin, appearance, anatomy, WILDDOM, malProt, hetS, BELIEFS, FIGURES, DEATHS, LANDUSE, placeName, FOODS, FOOD_IDX, SHARES, WILD, demand, DEMAND_REF, maxBrain, neonatalBrain, birthTightness, CROPS, ANIMALS, LIFEWAYS, TRAITS, TRAIT_KEYS, DEFAULTS, rel, ALLELES, ALLELE_KEYS, SOCIAL, SOCIAL_COST, SOCIAL_COOLDOWN, socialFit, ARCHETYPES, ARCH,
    archeProgress, condGap, archeGaps, mods, ANIMAL, FOREST, DESERT, MALARIA, maxLang, maxSoc, bandSize, TOOL_TIERS, toolTier, pct };
})();
