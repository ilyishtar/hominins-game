// =====================================================================
// Phase 2 skills: cultural innovations that support the state
// mechanics in js/states.js. Loaded before sim.js, which appends them
// to TECHS (with icon `ic`, era `tier` = index into UI ERAS, and
// prerequisites `pre` merged into PRE). `need(d, H)` returns the
// missing requirement or null; H = { has, lv, techAge, farmDens, t, dom, nb }
// (dom(k): holds domesticate k, e.g. 'a:horse'; nb(k): neighbours' level in skill k). Optional `any`: "any one of"
// alternatives, drawn dashed in the skill tree. Optional `implement` lists different requirements for a polity running the institution.
// `fx` is what the skill does for any polity its people rule
// (read by States.techFx); `d` is the player-facing description.
// =====================================================================
'use strict';
// requirement messages use T() from js/i18n.js (loaded first); names and descriptions are translated in place below

// conditions of the world for the information age and the near future (read at run time, when Sim and States exist)
const FUTURE_GATES = {
  know: (d, k) => (d.know || 0) >= k * Sim.KNOW_IND,
  knowText: (d, k) => T('Recorded knowledge {n} of {m}', { n: Math.floor(d.know || 0), m: k * Sim.KNOW_IND }),
  strongIn: id => typeof States === 'undefined' || !States.alive ? 0 : States.alive().filter(P => States.effectiveInst(P, id) >= 0.8).length,
  intlShare: () => {
    if (typeof States === 'undefined') return 0;
    const population = Sim.alive().reduce((n, d) => n + d.total, 0);
    const members = States.alive().reduce((n, P) => n + (States.effectiveInst(P, 'intlorder') >= 0.8 ? P.pop : 0), 0);
    return population > 0 ? Math.min(1, members / population) : 0;
  },
};
const STATE_TECHS = [
  // ---- Bronze Age (tier 5) ----
  { id:'census', n:'Census & records', ic:'🧾', tier:5, cost:38, pre:['writing','states'], ne:20000,
    d:'Counting households, fields and herds: the state sees more of its land (+25% legibility) and taxes it better. Seeing like a state begins with a list.',
    need:(d, H) => !H.has('writing') ? T('Writing') : !H.has('states') ? T('City-states & kingdoms') : H.techAge('states') < 300 ? T('300 years of statehood') : null },
  { id:'granaries', n:'Royal granaries', ic:'🏺', tier:5, cost:34, pre:['states'], implement:['storage','states'], ne:20000,
    d:'Palace and temple storehouses: granaries fill 60% faster and hold two years more grain against drought and famine.',
    need:(d, H) => !H.has('states') ? T('City-states & kingdoms') : H.techAge('states') < 200 ? T('200 years of statehood') : null },
  { id:'canals', n:'Canals & corvée', ic:'🌊', tier:5, cost:40, pre:['irrigation','states'], ne:30000,
    d:'State-dug canals and conscripted labour: +25% grain from dry land, and irrigated plains become highly legible — but corvée is a burden people flee.',
    need:(d, H) => !H.has('irrigation') ? T('Irrigation') : !H.has('states') ? T('City-states & kingdoms') : H.techAge('states') < 300 ? T('300 years of statehood') : null },
  { id:'lawcode', n:'Law codes', ic:'⚖', tier:5, cost:40, pre:['writing','states'], ne:20000,
    d:'Ur-Nammu, Hammurabi: written law makes rule seem just (+legitimacy, +cohesion) and successions more orderly.',
    need:(d, H) => !H.has('writing') ? T('Writing') : !H.has('states') ? T('City-states & kingdoms') : H.techAge('writing') < 600 ? T('600 years of writing') : null },
  { id:'chariots', n:'War chariots', ic:'🛞', tier:5, cost:36, pre:['metallurgy'], ne:20000,
    d:'Spoked wheels, bronze and harnessed horses: elite chariot warfare makes armies much stronger on open ground. Chariots came before true cavalry (Sintashta, ~4,000 BP).',
    need:(d, H) => !(H.dom('a:horse') || H.has('horses')) ? T('Domesticated horses') : !H.has('metallurgy') ? T('Smelting & bronze') : H.techAge('metallurgy') < 800 ? T('800 years of bronze working') : null },
  { id:'compbow', n:'Composite bow', ic:'🏹', tier:5, cost:30, pre:['projectile','horses'], ne:5000,
    d:'Horn, wood and sinew: the mounted archer. Herders become formidable raiders (nomad armies ×1.3).',
    need:(d, H) => !H.has('projectile') ? T('Projectile weapons') : !H.has('horses') ? T('Horse riding') : H.techAge('horses') < 600 ? T('600 years of riding') : null },
  // ---- Iron Age (tier 6) ----
  { id:'iron', n:'Iron working', ic:'⚒', tier:6, cost:50, pre:[], any:['metallurgy','pottery'], ne:30000,
    d:'Bloomery iron: cheap iron for ploughs and blades (×1.15 capacity; +10% grain where a state rules), larger and better-armed armies. Reached after long bronze working (Anatolia, the Levant) — or straight from the kiln and the forced-draught furnace, with no Bronze Age at all (Nok, the Great Lakes, ~2,800–2,500 BP).',
    need:(d, H) => {
      if (H.has('metallurgy') && H.techAge('metallurgy') >= 1500) return null;
      const k = !H.has('agriculture') ? T('Agriculture') : !H.has('pottery') ? T('Bronze, or pottery kilns') : !H.has('exchange') ? T('Exchange networks') : H.farmDens < 0.3 ? T('Farming density ≥ 0.3 per km² (now {n})', { n: H.farmDens.toFixed(1) })
        : Math.max(H.nb('metallurgy'), H.nb('iron')) < 0.3 ? T('Word of smelting from neighbours (bronze or iron nearby)') : null;
      return k && H.has('metallurgy') ? T('1,500 years of bronze working, or kilns and word of smelting') : k;
    } },
  { id:'coinage', n:'Coinage', ic:'🪙', tier:6, cost:52, pre:['metallurgy','exchange','states'], ne:50000,
    d:'Stamped money (Lydian electrum, ~2,600 BP), after centuries of silver weighed by the shekel: taxes and soldiers paid in coin, markets everywhere. Trade income ×1.6, better tax compliance.',
    need:(d, H) => !H.has('states') ? T('City-states & kingdoms') : !H.has('exchange') ? T('Exchange networks') : !H.has('metallurgy') ? T('Smelting & bronze') : H.techAge('states') < 1500 ? T('1,500 years of statehood (weighed silver comes first)') : null },
  { id:'roads', n:'Roads & post relays', ic:'🛣', tier:6, cost:54, pre:['states'], implement:['states','writing'], ne:50000,
    d:'Royal roads, relay stations and couriers (the Persian angarium, Roman cursus publicus): roads build 50% faster and the capital reaches further.',
    need:(d, H) => !H.has('states') ? T('City-states & kingdoms') : H.techAge('states') < 800 ? T('800 years of statehood') : null },
  { id:'standing', n:'Standing armies', ic:'🛡', tier:6, cost:58, pre:['states','fortification'], ne:50000,
    d:'Paid, drilled, permanent troops: larger, steadier armies that do not depend on the elite\'s solidarity.',
    need:(d, H) => !H.has('fortification') ? T('Walls & organised warfare') : !H.has('states') ? T('City-states & kingdoms') : H.techAge('states') < 1000 ? T('1,000 years of statehood') : null },
  { id:'frontier', n:'Fortified frontiers', ic:'🧱', tier:6, cost:50, pre:['fortification','states'], ne:50000,
    d:'Long walls, forts and garrisons along the marches: a walled frontier stops far more raiders.',
    need:(d, H) => !H.has('fortification') ? T('Walls & organised warfare') : !H.has('states') ? T('City-states & kingdoms') : H.techAge('fortification') < 600 ? T('600 years of fortification') : null },
  { id:'cavalry', n:'Cavalry', ic:'🐎', tier:6, cost:46, pre:['horses','iron'], ne:20000,
    d:'Ridden warhorses replace chariots: mobile, cheaper and deadly on the steppe and plain.',
    need:(d, H) => !H.has('horses') ? T('Horse riding') : !H.has('iron') ? T('Iron working') : null },
  { id:'taxfarm', n:'Tax farming', ic:'💰', tier:6, cost:40, pre:['coinage'], ne:50000,
    d:'Selling the right to collect taxes: revenue arrives up front (+15%), but collectors squeeze peasants harder and grow rich — more flight, more elite pressure.',
    need:(d, H) => !H.has('coinage') ? T('Coinage') : H.techAge('coinage') < 200 ? T('200 years of coinage') : null },
  { id:'salvation', n:'Salvation religions', ic:'☸', tier:6, cost:56, pre:['religion','writing'], ne:50000,
    d:'The Axial Age: universal faiths that welcome anyone. Subject peoples matter less to cohesion, religious rifts heal, rulers gain moral authority.',
    need:(d, H) => !H.has('religion') ? T('Organised religion') : !H.has('writing') ? T('Writing') : H.techAge('writing') < 1500 ? T('1,500 years of writing') : H.techAge('religion') < 2000 ? T('2,000 years of organised religion') : null },
  // ---- States & empires (tier 7) ----
  { id:'bureaucracy', n:'Bureaucracy & examinations', ic:'🎓', tier:7, cost:75, pre:['census','lawcode'], ne:100000,
    d:'Salaried officials recruited by merit (the Chinese examinations): a deeper, faster-growing bureaucracy that also soaks up ambitious elites.',
    need:(d, H) => !H.has('census') ? T('Census & records') : !H.has('lawcode') ? T('Law codes') : H.techAge('census') < 800 ? T('800 years of census') : null },
  { id:'governors', n:'Provinces & governors', ic:'🏛', tier:7, cost:68, pre:['roads','lawcode'], ne:100000,
    d:'Satrapies and prefectures under appointed governors: distant provinces hold together far better.',
    need:(d, H) => !H.has('roads') ? T('Roads & post relays') : !H.has('lawcode') ? T('Law codes') : H.techAge('roads') < 300 ? T('300 years of roads') : null },
  { id:'stirrups', n:'Stirrups & heavy cavalry', ic:'🏇', tier:7, cost:48, pre:['cavalry'], ne:20000,
    d:'Stirrups and saddles: armoured lancers and steadier horse archers.',
    need:(d, H) => !H.has('cavalry') ? T('Cavalry') : H.techAge('cavalry') < 600 ? T('600 years of cavalry') : null },
  // ---- expansion, the sea and diplomacy (tier 7) ----
  { id:'colonies', n:'Settler colonies', ic:'🏘', tier:7, cost:60, pre:['roads','standing'], ne:100000,
    d:'Veterans and landless families planted on new land (Roman coloniae, Han tuntian): the frontier advances 40% faster and expeditions cost a quarter less.',
    need:(d, H) => !H.has('roads') ? T('Roads & post relays') : !H.has('standing') ? T('Standing armies') : H.techAge('roads') < 200 ? T('200 years of roads') : null },
  { id:'harbours', n:'Harbours & war fleets', ic:'⚓', tier:7, cost:62, pre:['seatrade','standing'], ne:100000,
    d:'State dockyards, breakwaters and oared fleets: provinces across the water lie a third closer to the capital, settlers sail 6 cells further, and lands cut off by sea strain the realm less.',
    need:(d, H) => !H.has('seatrade') ? T('Maritime trade') : !H.has('standing') ? T('Standing armies') : H.techAge('seatrade') < 1000 ? T('1,000 years of maritime trade') : null },
  { id:'tributary', n:'Client kings & tribute', ic:'🎁', tier:7, cost:58, pre:['lawcode','roads'], ne:100000,
    d:'Titles, seals and gifts for lesser kings: vassals pay half as much again and are cheaper to bind, the state is felt further beyond its border, and the peoples there form kingdoms of their own sooner.',
    need:(d, H) => !H.has('lawcode') ? T('Law codes') : !H.has('roads') ? T('Roads & post relays') : H.techAge('states') < 1500 ? T('1,500 years of statehood') : null },
  { id:'embassies', n:'Envoys & treaties', ic:'✉', tier:7, cost:50, pre:['lawcode'], implement:['lawcode','writing'], ne:100000,
    d:'Resident envoys, hostages and sworn treaties: acts of diplomacy cost 30% less statecraft, pacts last half as long again, and neighbours make peace more readily.',
    need:(d, H) => !H.has('lawcode') ? T('Law codes') : H.techAge('lawcode') < 500 ? T('500 years of law codes') : null },
  { id:'cadastre', n:'Land survey & cadastre', ic:'🗺', tier:7, cost:70, pre:['census','bureaucracy'], ne:100000,
    d:'Every field measured and registered: +20% legibility, and hills and forests hide a little less from the tax-collector.',
    need:(d, H) => !H.has('census') ? T('Census & records') : !H.has('bureaucracy') ? T('Bureaucracy & examinations') : H.techAge('census') < 1200 ? T('1,200 years of census') : null },
  // ---- the early modern state (tier 8) ----
  { id:'printing', n:'Paper & printing', ic:'📰', tier:8, cost:80, pre:['bureaucracy','writing'], ne:200000,
    d:'Cheap paper, then print: clerks cost a fifth less, institutions are built 40% faster, and a state copies its neighbours\' methods sooner.',
    need:(d, H) => !H.has('bureaucracy') ? T('Bureaucracy & examinations') : H.techAge('writing') < 3000 ? T('3,000 years of writing') : null },
  { id:'oceanships', n:'Ocean-going ships', ic:'⛵', tier:8, cost:90, pre:['harbours','iron'], ne:200000,
    d:'Sternpost rudder, compass and deep hulls (junks, carracks): fleets cross open ocean. Sea reach +30 cells, shores within about 55° can be colonised, and provinces overseas count as distant rather than cut off.',
    need:(d, H) => !H.has('harbours') ? T('Harbours & war fleets') : !H.has('iron') ? T('Iron working') : H.techAge('harbours') < 400 ? T('400 years of state harbours') : null,
    /* compass and deep, gun-carrying hulls come late in long seafaring: seas sailed for thousands of years, and centuries of
       gunpowder before fleets carry cannon (gunpowder ~850, Zheng He's fleets and the carracks ~1400–1450) */
    rate:(d, H) => H.techAge('seatrade') < 2000 || H.techAge('gunpowder') < 300 ? 0 : 0.6 * Math.min(1.5, H.lv('seatrade') + 0.5 * H.lv('navigation')) * (1 + 1.5 * H.nb('oceanships')) },
  { id:'companies', n:'Chartered companies', ic:'🏦', tier:8, cost:95, pre:['coinage','oceanships'], ne:200000,
    d:'Merchants licensed to trade, settle and govern overseas at their own cost: expeditions cost 35% less, colonial ventures set out far more often, trade income +30%, ocean reach +25°.',
    need:(d, H) => !H.has('coinage') ? T('Coinage') : !H.has('oceanships') ? T('Ocean-going ships') : H.techAge('coinage') < 1000 ? T('1,000 years of coinage') : null,
    // merchants charter companies once ocean fleets have run long routes for centuries (compass-steered junks ~1100, carracks
    // ~1450; the companies ~1600)
    rate:(d, H) => H.techAge('oceanships') < 350 ? 0 : 0.8 * (1 + 1.5 * H.nb('companies')) },
  { id:'viceroys', n:'Viceroys & colonial councils', ic:'🗝', tier:8, cost:85, pre:['governors','oceanships'], ne:200000,
    d:'Viceroys with their own courts and treasuries: lands across the sea strain the realm 60% less, overseas provinces lie closer to the capital, and distant provinces hold a fifth better.',
    need:(d, H) => !H.has('governors') ? T('Provinces & governors') : !H.has('oceanships') ? T('Ocean-going ships') : null },
  { id:'conscription', n:'Mass conscription', ic:'🪖', tier:8, cost:90, pre:['standing','census','gunpowder'], ne:200000,
    d:'Every household owes a soldier, found through the census: armies 40% larger.',
    need:(d, H) => !H.has('standing') ? T('Standing armies') : !H.has('census') ? T('Census & records') : !H.has('gunpowder') ? T('Gunpowder') : H.techAge('gunpowder') < 200 ? T('200 years of gunpowder') : null },
  { id:'banking', n:'State debt & banking', ic:'💱', tier:8, cost:85, pre:['coinage','lawcode'], ne:200000,
    d:'Loans against future taxes: the treasury holds three more years of revenue, and wars drain it half as fast.',
    need:(d, H) => !H.has('coinage') ? T('Coinage') : !H.has('lawcode') ? T('Law codes') : H.techAge('coinage') < 1200 ? T('1,200 years of coinage') : null },
  { id:'gunpowder', n:'Gunpowder', ic:'💥', tier:8, cost:100, pre:['iron'], any:['bureaucracy','standing'], implement:['iron','writing'], ne:200000,
    d:'Cannon and muskets: the gunpowder empires. Walls fall, and for the first time farmers outgun the horse archers of the steppe.',
    need:(d, H) => !H.has('iron') ? T('Iron working') : !H.has('bureaucracy') && !H.has('standing') ? T('Bureaucracy or standing armies') : null,
    // saltpetre chemistry: alchemists and herbalists at a court that funds them, long after iron (Tang China)
    rate:(d, H) => H.techAge('iron') < 1800 ? 0 : 0.5 * (0.3 + H.lv('medicine')) * (H.has('bureaucracy') ? 1 : 0.5) * (1 + 1.5 * H.nb('gunpowder')) },
  // ---- the industrial age (tier 9) and the modern age (tier 10): js/states-modern.js (P14) ----
  // `fx` is added by States.techFx at the institution's level (keys of techFx, or new keys a module reads, e.g. `ind` =
  // industrial base); `head`/`load` put an institution on a budget head, like INST_LOAD in states.js.
  // No dates: `need` holds what a people must have to take a skill up at all, from anyone; `rate(d, H)` is how often (per kyr)
  // an unguided people *invents* it on its own, and it waits on conditions, mostly the years since what it grows from
  // (Sim.condRate; a guided people pays a premium instead, Sim.techPremium). Copying from neighbours needs only `need`.
  // The years are the historical gaps between the steps (steam 1712, railways 1825, telegraph 1837, electricity 1880…), a
  // little shorter because states-modern's invent() takes decades more once a skill is ripe. From a 1 CE start, steam came
  // in 1692–1712 and industry in 1742–1762 (seeds 1–4, 27 Nov 2026); a world that runs ahead gets there sooner.
  { id:'steam', n:'Steam power & factories', ic:'🏭', tier:9, cost:120, pre:['banking','printing','iron'], ne:500000, fx:{ ind:0.5, str:0.3, trade:0.25 },
    d:'Coal, iron and the steam engine; mills and foundries. Industry grows over decades towards half its full strength, armies are far better armed (+30%), trade income +25%. The great divergence begins.',
    need:(d, H) => !H.has('banking') ? T('State debt & banking') : !H.has('printing') ? T('Paper & printing') : !H.has('iron') ? T('Iron working') : null,
    /* the engine comes where overseas trade has made labour dear and markets wide (chartered companies for two centuries:
       Allen's high-wage economy, Pomeranz's ghost acres; the companies ~1600, Newcomen 1712, Watt 1769) and printed science has
       had generations to build (Mokyr's industrial enlightenment); the more a people has recorded, the likelier. Neighbours'
       engines are copied (diffuse), not reinvented */
    rate:(d, H) => H.techAge('companies') < 200 || H.techAge('printing') < 250 ? 0
      : 0.8 * H.lv('companies') * Math.min(1.5, (d.know || 0) / (2 * Sim.KNOW_IND)) * (1 + 1.5 * H.nb('steam')) },
  { id:'railways', n:'Railways', ic:'🚂', tier:9, cost:125, pre:['steam','roads'], ne:500000, head:'roads', load:0.3, fx:{ reach:5, roads:0.5, ind:0.2, regional:-0.15, str:0.1 },
    d:'Iron rails across the realm: the capital reaches 5 cells further and distant provinces strain it less, road-building +50%, armies move by train, and industry spreads inland. Paid from the works budget.',
    need:(d, H) => !H.has('steam') ? T('Steam power & factories') : !H.has('roads') ? T('Roads & post relays') : null,
    rate:(d, H) => H.techAge('steam') < 90 ? 0 : 1 + 1.5 * H.nb('railways') },
  { id:'telegraph', n:'Telegraph', ic:'📟', tier:9, cost:105, pre:['steam','bureaucracy'], ne:500000, head:'admin', load:0.1, fx:{ reach:3, regional:-0.15, detached:-0.1, succ:-0.1, ind:0.05 },
    d:'Orders cross a continent in minutes: the capital reaches 3 cells further, and distant and overseas provinces strain the realm less.',
    need:(d, H) => !H.has('steam') ? T('Steam power & factories') : !H.has('bureaucracy') ? T('Bureaucracy & examinations') : null,
    rate:(d, H) => H.techAge('steam') < 110 ? 0 : 1 + 1.5 * H.nb('telegraph') },
  { id:'schooling', n:'Mass schooling', ic:'🏫', tier:9, cost:110, pre:['printing','bureaucracy'], ne:500000, head:'admin', load:0.25, fx:{ bureauG:0.3, bureauCap:0.1, ind:0.15, coh:0.03 },
    d:'Compulsory primary schools and a teaching profession: a literate people staffs the bureaucracy (+30% growth) and the factories, and learns one national language. Paid from the administration budget.',
    need:(d, H) => !H.has('printing') ? T('Paper & printing') : !H.has('bureaucracy') ? T('Bureaucracy & examinations') : null,
    rate:(d, H) => H.techAge('steam') < 40 ? 0 : 1 + 1.5 * H.nb('schooling') },
  { id:'nationalism', n:'Nationalism & mass politics', ic:'🗳', tier:9, cost:100, pre:['printing','conscription'], ne:500000, fx:{ coh:0.04, army:0.15, ethnic:0.25 },
    d:'The nation in arms and the politics of the street: citizens fight for their own (+15% army), and a government now rules by an ideology — but subject peoples awaken too (+25% ethnic tension).',
    need:(d, H) => !H.has('printing') ? T('Paper & printing') : !H.has('conscription') ? T('Mass conscription') : null,
    rate:(d, H) => H.techAge('schooling') < 15 ? 0 : 1 + 1.5 * H.nb('nationalism') },
  { id:'publichealth', n:'Public health & sanitation', ic:'💉', tier:9, cost:100, pre:['bureaucracy','granaries'], ne:500000, head:'admin', load:0.15, fx:{ legit:0.01, granCap:1 },
    d:'Sewers, clean water, vaccination and statistics: famine and plague strike less hard, and a healthier people starts its demographic transition. Paid from the administration budget.',
    need:(d, H) => !H.has('bureaucracy') ? T('Bureaucracy & examinations') : !H.has('granaries') ? T('Royal granaries') : null,
    rate:(d, H) => H.techAge('industry') < 60 ? 0 : 1 + 1.5 * H.nb('publichealth') },
  { id:'electricity', n:'Electricity & oil', ic:'⚡', tier:10, cost:140, pre:['steam','telegraph'], ne:1000000, fx:{ ind:0.5, str:0.3, trade:0.15 },
    d:'The second industrial revolution: dynamos, chemistry, steel and the combustion engine. Industry can reach its full strength; armies +30%, trade income +15%.',
    need:(d, H) => !H.has('steam') ? T('Steam power & factories') : !H.has('telegraph') ? T('Telegraph') : null,
    rate:(d, H) => H.techAge('telegraph') < 40 ? 0 : 1 + 1.5 * H.nb('electricity') },
  { id:'totalwar', n:'Total war mobilisation', ic:'💣', tier:10, cost:130, pre:['conscription','railways','nationalism'], ne:1000000, head:'army', load:0.3, fx:{ army:0.5, str:0.2, bank:0.3 },
    d:'The whole nation and its industry harnessed for war: armies half as large again and a war economy that keeps the treasury afloat — but wars between such states are short, bloody and exhausting.',
    need:(d, H) => !H.has('nationalism') ? T('Nationalism & mass politics') : !H.has('railways') ? T('Railways') : null,
    rate:(d, H) => H.techAge('railways') < 75 ? 0 : 1 + 1.5 * H.nb('totalwar') },
  { id:'massmedia', n:'Mass media & propaganda', ic:'📻', tier:10, cost:120, pre:['electricity','schooling'], ne:1000000, fx:{ legit:0.03, coh:0.04 },
    d:'Newspapers for millions, then radio and film: governments speak to every household (+legitimacy, +cohesion), and ideology binds or divides whole nations.',
    need:(d, H) => !H.has('electricity') ? T('Electricity & oil') : !H.has('schooling') ? T('Mass schooling') : null,
    rate:(d, H) => H.techAge('electricity') < 35 ? 0 : 1 + 1.5 * H.nb('massmedia') },
  { id:'nuclear', n:'Nuclear weapons', ic:'☢', tier:10, cost:180, pre:['electricity','totalwar','schooling'], ne:1000000, head:'army', load:0.4, fx:{ str:0.2 },
    d:'The bomb. A nuclear power can no longer be attacked outright by anyone in their right mind, and two nuclear powers fight only through proxies (deterrence). Dear to keep.',
    need:(d, H) => !H.has('totalwar') ? T('Total war mobilisation') : !H.has('electricity') ? T('Electricity & oil') : !H.has('schooling') ? T('Mass schooling') : null,
    rate:(d, H) => H.techAge('electricity') < 60 ? 0 : 1 + 1.5 * H.nb('nuclear') },
  { id:'intlorder', n:'International institutions', ic:'🌐', tier:10, cost:110, pre:['embassies','telegraph'], ne:1000000, head:'admin', load:0.05, fx:{ dip:-0.2, pactYrs:0.5 },
    d:'Leagues, conventions and standing conferences of states: acts of diplomacy cost a fifth less, pacts last half as long again, peace is made more readily — and colonial rule loses its legitimacy.',
    need:(d, H) => !H.has('embassies') ? T('Envoys & treaties') : !H.has('telegraph') ? T('Telegraph') : null,
    rate:(d, H) => H.techAge('telegraph') < 75 ? 0 : 1 + 1.5 * H.nb('intlorder') },
  // ---- the great acceleration (tier 11): what lets a modern state feed billions ----
  // Each raises the carrying capacity of the land the state governs (States.kfarm / kmed, read by sim.js computeK), in proportion to
  // how firmly it governs each province (legibility). No dates: they need industry and older institutions running strongly
  // (`strong`: level ≥ 0.8), so a world that industrialises early can reach them early.
  { id:'fertiliser', n:'Synthetic fertiliser', ic:'⚗', tier:11, cost:130, pre:['industry','canals'], strong:['canals','cadastre'], ne:1000000, head:'granary', load:0.15, fx:{ fert:1 },
    d:'Nitrogen fixed from the air and phosphate mined by the shipload: fields on governed land yield about twice what industrial farming did before, and most on poor soils (×2.5), least on rich river alluvium (×1.5). Needs canals and a land survey running strongly. Paid from the granary budget.',
    need:(d, H) => !H.has('industry') ? T('Industrialisation') : H.techAge('industry') < 100 ? T('100 years of industry') : !H.has('canals') ? T('Canals & corvée') : !H.has('cadastre') ? T('Land survey & cadastre') : null },
  { id:'breeding', n:'Scientific plant breeding', ic:'🔬', tier:11, cost:120, pre:['fertiliser','printing'], strong:['printing','census'], ne:1000000, head:'admin', load:0.1, fx:{ breed:1 },
    d:'Experiment stations, hybrid seed and extension agents in every district (the Green Revolution): crops bred to take the fertiliser, +50% yields on governed land, and up to double where summers are short. Needs print and a census running strongly. Paid from the administration budget.',
    need:(d, H) => !H.has('fertiliser') ? T('Synthetic fertiliser') : H.techAge('fertiliser') < 40 ? T('40 years of synthetic fertiliser') : !H.has('printing') ? T('Paper & printing') : null },
  { id:'pumps', n:'Pumps & great dams', ic:'🏗', tier:11, cost:110, pre:['industry','canals'], strong:['canals','roads'], ne:1000000, head:'roads', load:0.2, fx:{ pumps:1 },
    d:'Engine-driven wells, concrete dams and lift irrigation: deserts and dry scrub on governed land farm like river valleys (×2.5 there), dry grassland and savanna +40%. Needs canals and roads running strongly. Paid from the works budget.',
    need:(d, H) => !H.has('industry') ? T('Industrialisation') : H.techAge('industry') < 60 ? T('60 years of industry') : !H.has('canals') ? T('Canals & corvée') : null },
  { id:'vaccines', n:'Vaccines & antibiotics', ic:'💊', tier:11, cost:115, pre:['industry','medicine','granaries'], implement:['industry','medicine','granaries'], strong:['granaries','bureaucracy'], ne:1000000, head:'admin', load:0.2, fx:{ med:1 },
    d:'Mass vaccination, antibiotics and insecticide: crowd diseases and malaria lose most of their hold on governed land, so dense farmland and the tropics can carry far more people. Needs granaries and a bureaucracy running strongly. Paid from the administration budget.',
    need:(d, H) => !H.has('industry') ? T('Industrialisation') : H.techAge('industry') < 80 ? T('80 years of industry') : !H.has('medicine') ? T('Herbal medicine') : !H.has('bureaucracy') ? T('Bureaucracy & examinations') : null },
  // ---- clean industry and climate engineering (tiers 11–12, js/states-climate.js) ----
  // fx keys read by the climate pillar: clean (share of a state's industrial emissions avoided, summed, at most 0.95), pollCut (share
  // of its local smoke avoided), geo (it can run climate engineering, which acts only while a climate accord covers half the world's industry)
  { id:'cleanfuel', n:'Efficiency & cleaner fuels', ic:'♻', tier:11, cost:110, pre:['industry','bureaucracy'], strong:['bureaucracy'], ne:1000000, head:'roads', load:0.12, fx:{ clean:0.3, pollCut:0.5 },
    d:'Smoke abatement, gas instead of coal, efficient engines and furnaces: industry burns a third less fuel per unit and its cities breathe again (local pollution halved). Needs a bureaucracy running strongly. Paid from the works budget.',
    need:(d, H) => !H.has('industry') ? T('Industrialisation') : H.techAge('industry') < 60 ? T('60 years of industry') : !H.has('bureaucracy') ? T('Bureaucracy & examinations') : null },
  { id:'renewables', n:'Renewables & electrification', ic:'🌬', tier:11, cost:130, pre:['cleanfuel','printing'], strong:['cleanfuel','printing'], ne:1000000, head:'roads', load:0.25, fx:{ clean:0.4, pollCut:0.3 },
    d:'Hydro, wind and sun feeding an electric grid, engines and homes run on it: another 40% of the realm’s emissions avoided. Dear to build. Needs cleaner fuels and print running strongly. Paid from the works budget.',
    need:(d, H) => !H.has('cleanfuel') ? T('Efficiency & cleaner fuels') : H.techAge('cleanfuel') < 40 ? T('40 years of cleaner fuels') : !H.has('printing') ? T('Paper & printing') : null },
  { id:'ccs', n:'Carbon capture', ic:'🧲', tier:12, cost:140, pre:['renewables','cadastre'], strong:['renewables'], ne:1000000, head:'roads', load:0.2, fx:{ clean:0.25 },
    d:'Carbon caught at the chimney and pumped into old wells and saline rock: a further quarter of the realm’s emissions avoided. Needs renewables running strongly. Paid from the works budget.',
    need:(d, H) => !H.has('renewables') ? T('Renewables & electrification') : H.techAge('renewables') < 30 ? T('30 years of renewables') : !H.has('cadastre') ? T('Land survey & cadastre') : null },
  { id:'geoeng', n:'Climate engineering', ic:'🛰', tier:12, cost:180, pre:['industry','printing'], strong:['bureaucracy'], ne:1000000, head:'admin', load:0.4, fx:{ geo:1 },
    d:'Aerosols in the stratosphere to cool, or greenhouse gases made on purpose to warm. Run through a climate accord that covers half the world’s industry, it holds the climate near today’s, against warming or the next ice age. A realm can also run it alone, at a target of its own choosing: cheap enough for one great power, and nothing stops it cooling the world into failed monsoons or a new ice age. If it stops suddenly, the warming it masked returns within decades. Needs industry for 150 years and a bureaucracy running strongly. Very dear to keep.',
    need:(d, H) => !H.has('industry') ? T('Industrialisation') : H.techAge('industry') < 150 ? T('150 years of industry') : !H.has('bureaucracy') ? T('Bureaucracy & examinations') : null },
];
const FUTURE_TECHS = [
  // ---- the information age (tier 12) and the near future (tier 13) ----
  // Gates come from conditions only: years of the institutions beneath, recorded knowledge (Sim.KNOW_IND, the knowledge industry
  // needs), older institutions running strongly, and for the last few the state of the world (how many states run an institution
  // strongly, the share of humanity under international institutions). Effects: js/states.js (land, wealthProd, warPressure,
  // econ), js/sim.js (computeK, lifeTable, cropLevels, knowRate), js/states-climate.js, js/states-nuclear.js, js/states-space.js.
  { id:'computing', knowledge:2, n:'Computers & networks', ic:'💻', tier:12, cost:150, pre:['industry','printing','bureaucracy'], strong:['printing','bureaucracy'], ne:2000000, head:'admin', load:0.15,
    fx:{ reach:4, leg:0.15, trade:0.1, bureauG:0.3, ind:0.15 },
    d:'Machines that count, store and send records: provinces are seen and governed further from the capital, clerks multiply, trade is cheaper, and the realm’s people add to recorded knowledge twice as fast.',
    need:(d, H) => !H.has('industry') ? T('Industrialisation') : H.techAge('industry') < 100 ? T('100 years of industry') : null },
  { id:'automation', n:'Automation & robotics', ic:'⚙', tier:12, cost:150, pre:['computing','industry'], strong:['computing'], ne:2000000, head:'roads', load:0.15, fx:{ auto:1, ind:0.2 },
    d:'Robotics raises output per worker and reduces the effect of an ageing workforce on taxes and recruitment. Fully industrialised economies gain about 33–38% in output per head at full automation.',
    need:(d, H) => !H.has('computing') ? T('Computers & networks') : H.techAge('computing') < 30 ? T('30 years of computers') : null },
  { id:'supply', n:'Global supply chains', ic:'🔗', tier:12, cost:130, pre:['computing','coinage'], strong:['computing','banking'], ne:2000000, head:'roads', load:0.1, fx:{ trade:0.35, chains:1 },
    d:'Containers and just-in-time trade with every partner: trade income +35% and crops travel three times as fast between trading peoples — but a broken route now hurts far more.',
    need:(d, H) => !H.has('computing') ? T('Computers & networks') : H.techAge('computing') < 20 ? T('20 years of computers') : !H.has('banking') ? T('State debt & banking') : null },
  { id:'biomed', n:'Modern biomedicine', ic:'🧫', tier:12, cost:140, pre:['vaccines','computing'], strong:['vaccines','bureaucracy'], ne:2000000, head:'admin', load:0.25, fx:{ long:0.5, med:0.15 },
    d:'Surgery, chronic care, cancer and heart medicine: old age comes later and kills more slowly. Life expectancy rises by several years, and the people ages.',
    need:(d, H) => !H.has('vaccines') ? T('Vaccines & antibiotics') : H.techAge('vaccines') < 40 ? T('40 years of vaccines') : !H.has('computing') ? T('Computers & networks') : null },
  { id:'gecrops', n:'Genetic engineering of crops', ic:'🌻', tier:12, cost:130, pre:['breeding','computing'], strong:['breeding'], ne:2000000, head:'admin', load:0.1, fx:{ gen:1, breed:0.3 },
    d:'Crops edited for yield, drought, cold and pests: domestication climbs past what breeding reached (up to 160%), and crops take to colder and drier land.',
    need:(d, H) => !H.has('breeding') ? T('Scientific plant breeding') : H.techAge('breeding') < 40 ? T('40 years of plant breeding') : !H.has('computing') ? T('Computers & networks') : null },
  { id:'cea', knowledge:4, n:'Desalination & indoor farming', ic:'🏢', tier:13, cost:180, pre:['pumps','renewables','automation'], strong:['pumps','renewables','automation'], ne:3000000, head:'roads', load:0.3, fx:{ cea:1 },
    d:'Seawater made fresh and crops grown under lights in stacked halls: governed land feeds people whatever its soil or climate (up to 250 a km² even in desert), at a heavy cost in energy.',
    need:(d, H) => !H.has('automation') ? T('Automation & robotics') : H.techAge('automation') < 30 ? T('30 years of automation') : !H.has('renewables') ? T('Renewables & electrification') : null },
  { id:'fusion', knowledge:6, n:'Fusion & abundant clean energy', ic:'⚛', tier:13, cost:220, pre:['renewables','computing','automation'], strong:['renewables','computing','automation','cadastre'], ne:3000000, head:'roads', load:0.3,
    fx:{ clean:0.9, fusion:1, ind:0.2 },
    d:'Power from fusing hydrogen, cheap and clean: industry needs almost no fossil carbon, and energy-hungry work becomes cheap (wealth per head +50%). Needs a world where several states run computers strongly.',
    need:(d, H) => !H.has('computing') ? T('Computers & networks') : H.techAge('computing') < 60 ? T('60 years of computers')
      : FUTURE_GATES.strongIn('computing') < 3 ? T('Three states running computers strongly (now {n})', { n: FUTURE_GATES.strongIn('computing') }) : null },
  { id:'govern', n:'Global governance', ic:'🏳', tier:13, cost:160, pre:['intlorder','computing','embassies'], strong:['intlorder','embassies'], ne:3000000, head:'admin', load:0.15, fx:{ gov:1, dip:-0.2, pactYrs:0.5 },
    d:'Binding treaties, courts and arbitration among states: members go to war far less with each other, arsenals shrink, and a climate accord engineers the climate more strongly.',
    need:(d, H) => !H.has('intlorder') ? T('International institutions') : H.techAge('intlorder') < 50 ? T('50 years of international institutions') : !H.has('computing') ? T('Computers & networks')
      : FUTURE_GATES.intlShare() < 1 / 3 ? T('A third of humanity under states running international institutions strongly (now {n}%)', { n: Math.round(100 * FUTURE_GATES.intlShare()) }) : null },
  { id:'lifeext', knowledge:5, n:'Life extension', ic:'🧓', tier:13, cost:200, pre:['biomed','computing'], strong:['biomed'], ne:3000000, head:'admin', load:0.3, fx:{ long:0.5 },
    d:'Medicine that slows ageing itself: people live into their nineties and beyond, and the realm grows older still.',
    need:(d, H) => !H.has('biomed') ? T('Modern biomedicine') : H.techAge('biomed') < 50 ? T('50 years of modern biomedicine') : null },
];
for (const tech of FUTURE_TECHS) {
  const conditions = tech.need;
  STATE_TECHS.push({ ...tech, need(d, H) {
    const missing = tech.pre.find(id => !H.has(id));
    if (missing) return Sim.TECH[missing].n;
    return conditions(d, H) || (tech.knowledge && !FUTURE_GATES.know(d, tech.knowledge) ? FUTURE_GATES.knowText(d, tech.knowledge) : null);
  } });
}
if (window.I18n) I18n.data(STATE_TECHS, ['n', 'd']);
