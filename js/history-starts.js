// =====================================================================
// Historical starts: 1 CE (t = 2025) and June 1950 (t = 75 7/12; the game clock counts years before 2026). Peoples, their skills, crops and herds, and the states of the time,
// placed on the 1° grid using the period atlases. The population fit runs inside the resulting political boundaries.
// Sources:
//  - populations: C. McEvedy & R. Jones, Atlas of World Population History (1978); A. Maddison, The World Economy: Historical
//    Statistics (2003); the Han census of 2 CE (57.7M); UN World Population Prospects 2022 (1950 estimates by country)
//  - extents: the Barrington Atlas (Talbert 2000) and Tan Qixiang's Historical Atlas of China for 1 CE; national borders of 1950
//  - uninhabited at 1 CE: New Zealand (settled ~1280 CE), Hawai'i and eastern Polynesia (~1000 CE), Madagascar (lasting
//    settlement ~500 CE), Iceland (~870 CE), the Azores and Mascarenes: no people is placed there and none can spread there by land
//  - 1950: regimes, NATO (April 1949), the Soviet bloc (Cominform 1947, Sino-Soviet treaty February 1950), arsenals in June 1950
//    (US ~235, USSR ~3 warheads: midway between the year-end stockpiles of 1949, 170 and 1, and 1950, 299 and 5; Norris &
//    Kristensen, Bulletin of the Atomic Scientists 2010), fossil carbon burnt by 1950 ~60–65 GtC
//    (Global Carbon Project), industrial shares after Bairoch (1982)
// Applied by Sim.init through HistoryStarts.apply (the end of a scenario's set-up): see sim.js. Boxes: [lat0, lat1, lon0, lon1].
// =====================================================================
'use strict';
const HistoryStarts = (() => {
  // ---------------- skill sets ----------------
  const FORAGE = ['fire', 'shelter', 'clothing', 'symbolism', 'projectile', 'hafting', 'nets', 'fishing', 'storage', 'exchange', 'grinding', 'microliths', 'bone', 'music', 'burial', 'medicine', 'dogs', 'boats', 'labour', 'digging', 'firestick'];
  const FARM = [...FORAGE, 'cultivation', 'agriculture', 'pastoralism', 'pottery', 'protocities', 'copper', 'metallurgy', 'religion', 'monuments', 'fortification', 'irrigation', 'seatrade', 'navigation'];
  // the states of 1 CE: writing, coinage, roads and law (state institutions are also skills a people knows: states-techs.js)
  const CIV = [...FARM, 'writing', 'states', 'empire', 'horses', 'iron', 'census', 'granaries', 'canals', 'lawcode', 'chariots', 'compbow', 'coinage', 'roads', 'standing', 'frontier', 'cavalry', 'taxfarm', 'harbours', 'tributary', 'embassies'];
  // 1950: the industrial world's skills (tier 9–10); tier 11 only in part (antibiotics and early fertiliser in the West)
  const MOD = [...CIV, 'salvation', 'bureaucracy', 'governors', 'stirrups', 'colonies', 'cadastre', 'printing', 'oceanships', 'companies', 'viceroys', 'conscription', 'banking', 'gunpowder', 'industry',
    'steam', 'railways', 'telegraph', 'schooling', 'nationalism', 'publichealth', 'electricity', 'totalwar', 'massmedia', 'intlorder', 'tailored'];
  const with_ = (base, ...x) => [...new Set([...base, ...x])];
  // modern traits (H. sapiens of the Holocene); regional skin tone (0 light … 1 dark) and cold adaptation
  const TR = (o) => Object.assign({ brain: 1340, language: 0.8, body: 62, cold: 0.2, fur: 0, endurance: 0.72, tropImm: 0.4, crowdImm: 0.55, mhc: 0.6, carnivory: 0.3, herbivory: 0.25,
    sociality: 0.62, aggression: 0.25, longevity: 0.8, childhood: 17, dimorph: 1.12, tame: 0.4, pelvis: 0.4, fat: 0.3, throwing: 0.6, dexterity: 0.75, jaw: 0.35, skin: 0.6 }, o);
  const EU = TR({ skin: 0.22, cold: 0.3 }), ME = TR({ skin: 0.45 }), SA = TR({ skin: 0.72, tropImm: 0.5 }), EA = TR({ skin: 0.42, cold: 0.3 }), SEA = TR({ skin: 0.6, tropImm: 0.55 }),
    AF = TR({ skin: 0.92, tropImm: 0.7 }), AM = TR({ skin: 0.52, crowdImm: 0.25 }), ARC = TR({ skin: 0.45, cold: 0.6, body: 66, fat: 0.45 }), OC = TR({ skin: 0.85, tropImm: 0.5, crowdImm: 0.3 });
  // alleles by region (frequencies): lactase persistence, EDAR, sickle cell, α-thalassaemia, EPAS1 (high altitude)
  const AL = { EU: { lct: 0.6 }, ME: { lct: 0.25 }, SA: { lct: 0.3, athal: 0.1 }, EA: { edar: 0.85 }, SEA: { athal: 0.2, edar: 0.6 }, AF: { hbs: 0.1, athal: 0.1 }, AFP: { hbs: 0.08, lct: 0.3 },
    TIB: { epas1: 0.6, edar: 0.6 }, AM: { edar: 0.6 } };
  const OW = ['c:wheat', 'a:sheep', 'a:cattle', 'a:pig', 'a:dog'];

  // ---------------- 1 CE ----------------
  // peoples: id, name, box, c (centre), pop (millions, McEvedy & Jones / Maddison), techs, dom, tr, al, belief
  const P1 = [
    { id: 'latins', n: 'Latins', box: [37, 46.5, 7, 18.5], c: [42, 12.5], pop: 7.4, t: CIV, d: [...OW, 'a:horse', 'a:chicken'], tr: EU, al: AL.EU, b: 'skygods' },
    { id: 'gauls', n: 'Gauls', box: [43, 51, -4.5, 7.5], c: [47, 2.5], pop: 5.8, t: CIV, d: [...OW, 'a:horse', 'c:millet'], tr: EU, al: AL.EU, b: 'skygods' },
    { id: 'iberians', n: 'Hispani', box: [36, 43.5, -9.3, 3], c: [40, -4], pop: 4.3, t: CIV, d: [...OW, 'a:horse'], tr: EU, al: AL.EU, b: 'skygods' },
    { id: 'britons', n: 'Britons', box: [50, 58.5, -6, 1.5], c: [53, -1.5], pop: 1, t: with_(FARM, 'iron', 'horses', 'coinage'), d: [...OW, 'a:horse'], tr: EU, al: AL.EU, b: 'skygods' },
    { id: 'germani', n: 'Germani', box: [48, 56, 6.5, 19], c: [52, 11], pop: 3.5, t: with_(FARM, 'iron', 'horses'), d: [...OW, 'a:horse'], tr: EU, al: AL.EU, b: 'warrior' },
    { id: 'norse', n: 'Northern Germani', box: [55, 66, 5, 20], c: [59, 13], pop: 0.6, t: with_(FARM, 'iron', 'horses'), d: [...OW, 'a:horse'], tr: EU, al: AL.EU, b: 'warrior' },
    { id: 'greeks', n: 'Greeks', box: [36, 41.5, 19.5, 27], c: [38.5, 23], pop: 4.6, t: CIV, d: [...OW, 'a:horse'], tr: EU, al: AL.EU, b: 'skygods' },
    { id: 'thracians', n: 'Thracians', box: [41, 44.5, 21, 29.5], c: [42.5, 25], pop: 4, t: with_(FARM, 'iron', 'horses', 'coinage', 'writing'), d: [...OW, 'a:horse'], tr: EU, al: AL.EU, b: 'warrior' },
    { id: 'anatolians', n: 'Anatolians', box: [36, 42, 26, 41], c: [39, 32], pop: 7, t: CIV, d: [...OW, 'a:horse'], tr: ME, al: AL.ME, b: 'skygods' },
    { id: 'syrians', n: 'Syrians', box: [30, 37, 34, 40], c: [34, 36.5], pop: 4.5, t: CIV, d: [...OW, 'a:camel'], tr: ME, al: AL.ME, b: 'skygods' },
    { id: 'egyptians', n: 'Egyptians', box: [22, 31.6, 29, 33.5], c: [27, 31], pop: 4.2, t: CIV, d: [...OW, 'a:camel'], tr: ME, al: AL.ME, b: 'skygods' },
    { id: 'berbers', n: 'Berbers', box: [29, 37.3, -10, 15], c: [34, 5], pop: 4, t: with_(CIV), d: [...OW, 'a:camel', 'a:horse'], tr: ME, al: AL.ME, b: 'skygods' },
    { id: 'mesop', n: 'Mesopotamians', box: [29, 37, 40, 48.5], c: [33, 44.5], pop: 4, t: CIV, d: [...OW, 'a:camel', 'a:horse'], tr: ME, al: AL.ME, b: 'skygods' },
    { id: 'armenians', n: 'Armenians', box: [38, 43.5, 39, 50], c: [40.5, 44.5], pop: 1.5, t: CIV, d: [...OW, 'a:horse'], tr: ME, al: AL.ME, b: 'skygods' },
    { id: 'persians', n: 'Persians', box: [25.5, 38, 48.5, 62], c: [32, 54], pop: 4, t: CIV, d: [...OW, 'a:camel', 'a:horse'], tr: ME, al: AL.ME, b: 'skygods' },
    { id: 'bactrians', n: 'Bactrians', box: [34, 43, 60, 72], c: [36.7, 67], pop: 3, t: CIV, d: [...OW, 'a:horse', 'a:camel'], tr: ME, al: AL.ME, b: 'mystery' },
    { id: 'sarmatians', n: 'Sarmatians', box: [44, 52, 30, 60], c: [48, 45], pop: 1.5, t: with_(FARM, 'horses', 'iron', 'compbow', 'cavalry'), d: ['a:horse', 'a:sheep', 'a:cattle', 'a:dog'], tr: EU, al: AL.EU, b: 'warrior' },
    { id: 'saka', n: 'Saka', box: [36, 41, 71, 82], c: [38.5, 76], pop: 1, t: with_(FARM, 'horses', 'iron', 'compbow', 'cavalry'), d: ['a:horse', 'a:sheep', 'a:camel', 'a:dog'], tr: ME, al: AL.ME, b: 'warrior' },
    { id: 'balts', n: 'Balts', box: [53, 58.5, 20, 32], c: [55.5, 25], pop: 1.3, t: with_(FARM, 'iron'), d: OW, tr: EU, al: AL.EU, b: 'animism' },
    { id: 'siberians', n: 'Taiga peoples', box: [50, 70, 55, 140], c: [58, 95], pop: 0.4, t: with_(FORAGE, 'tailored', 'snowshoe', 'pastoralism'), d: ['a:reindeer', 'a:dog'], tr: ARC, al: AL.EA, b: 'animism' },
    { id: 'arctic', n: 'Arctic hunters', box: [60, 75, 140, 180], c: [66, 165], pop: 0.05, t: with_(FORAGE, 'tailored', 'snowshoe', 'kayaks'), d: ['a:dog', 'a:reindeer'], tr: ARC, al: AL.EA, b: 'animism' },
    { id: 'xiongnu', n: 'Xiongnu', box: [41, 50, 88, 117], c: [46.5, 103], pop: 1.25, t: with_(FARM, 'horses', 'iron', 'compbow', 'cavalry'), d: ['a:horse', 'a:sheep', 'a:cattle', 'a:camel', 'a:dog'], tr: EA, al: AL.EA, b: 'skygods' },
    { id: 'tibetans', n: 'Tibetans', box: [28, 36, 78, 97], c: [31, 90], pop: 1.1, t: with_(FARM, 'horses'), d: ['a:yak', 'a:sheep', 'c:wheat', 'a:dog'], tr: EA, al: AL.TIB, b: 'animism' },
    { id: 'han', n: 'Han Chinese', box: [22, 41.5, 102, 122.5], c: [33, 112], pop: 58, t: with_(CIV, 'bureaucracy', 'governors', 'cadastre', 'colonies', 'paddy'), d: ['c:millet', 'c:rice', 'c:wheat', 'a:pig', 'a:chicken', 'a:cattle', 'a:horse', 'a:sheep', 'a:dog'], tr: EA, al: AL.EA, b: 'ancestors' },
    { id: 'yue', n: 'Yue', box: [20.5, 27, 104, 120], c: [24, 110], pop: 3.2, t: with_(FARM, 'iron', 'paddy'), d: ['c:rice', 'a:pig', 'a:chicken', 'a:cattle', 'a:dog'], tr: SEA, al: AL.SEA, b: 'ancestors' },
    { id: 'koreans', n: 'Yemaek', box: [33.5, 43, 124, 130], c: [40.5, 126], pop: 2, t: with_(FARM, 'iron', 'writing', 'states', 'paddy'), d: ['c:rice', 'c:millet', 'a:pig', 'a:cattle', 'a:horse', 'a:dog'], tr: EA, al: AL.EA, b: 'skygods' },
    { id: 'yayoi', n: 'Yayoi', box: [31, 41.5, 129.5, 142], c: [35, 135], pop: 1, t: with_(FARM, 'iron', 'paddy'), d: ['c:rice', 'a:pig', 'a:dog'], tr: EA, al: AL.EA, b: 'ancestors' },
    { id: 'emishi', n: 'Emishi', box: [38.5, 46, 139, 146], c: [42, 142.5], pop: 0.1, t: with_(FORAGE, 'pottery'), d: ['a:dog'], tr: EA, al: AL.EA, b: 'animism' },
    { id: 'indus', n: 'Northern Indians', box: [20.5, 34.5, 66, 92], c: [27, 76], pop: 32, t: with_(CIV, 'salvation', 'paddy'), d: ['c:wheat', 'c:rice', 'c:sorghum', 'a:cattle', 'a:sheep', 'a:chicken', 'a:horse', 'a:dog'], tr: SA, al: AL.SA, b: 'mystery' },
    { id: 'dravida', n: 'Deccan peoples', box: [6, 20.5, 72.5, 88], c: [14, 78], pop: 16, t: with_(CIV, 'salvation', 'paddy'), d: ['c:rice', 'c:sorghum', 'a:cattle', 'a:sheep', 'a:chicken', 'a:dog'], tr: SA, al: AL.SA, b: 'mystery' },
    { id: 'mon', n: 'Mon', box: [8, 24, 92, 106], c: [16, 100], pop: 3, t: with_(FARM, 'iron', 'paddy'), d: ['c:rice', 'c:taro', 'a:pig', 'a:chicken', 'a:cattle', 'a:dog'], tr: SEA, al: AL.SEA, b: 'ancestors' },
    { id: 'viet', n: 'Lac Viet', box: [16, 23, 103.5, 109], c: [21, 106], pop: 1, t: with_(FARM, 'iron', 'paddy'), d: ['c:rice', 'a:pig', 'a:chicken', 'a:cattle', 'a:dog'], tr: SEA, al: AL.SEA, b: 'ancestors' },
    { id: 'austro', n: 'Malayo-Polynesians', box: [-10, 8, 95, 131], c: [-3, 110], pop: 3, t: with_(FARM, 'iron', 'paddy', 'kayaks'), d: ['c:rice', 'c:taro', 'a:pig', 'a:chicken', 'a:dog'], tr: SEA, al: AL.SEA, b: 'ancestors' },
    { id: 'philippines', n: 'Philippine Austronesians', box: [5, 19, 117, 127], c: [12, 122], pop: 0.6, t: with_(FARM, 'paddy'), d: ['c:rice', 'c:taro', 'a:pig', 'a:chicken', 'a:dog'], tr: SEA, al: AL.SEA, b: 'ancestors' },
    { id: 'papuans', n: 'Papuans', box: [-10.5, -1, 131, 151], c: [-6, 143], pop: 1, t: with_(FORAGE, 'cultivation', 'agriculture'), d: ['c:taro', 'a:pig', 'a:dog'], tr: OC, al: {}, b: 'ancestors' },
    { id: 'lapita', n: 'Island Melanesians', box: [-22, -5, 155, 180], c: [-17, 178], pop: 0.1, t: with_(FORAGE, 'cultivation', 'agriculture', 'pottery', 'navigation', 'seatrade'), d: ['c:taro', 'a:pig', 'a:chicken', 'a:dog'], tr: OC, al: {}, b: 'ancestors' },
    { id: 'australians', n: 'Aboriginal Australians', box: [-39, -11, 114, 153], c: [-25, 134], pop: 0.3, t: with_(FORAGE, 'stewardship'), d: ['a:dog'], tr: OC, al: {}, b: 'ancestors' },
    { id: 'arabs', n: 'Arabs', box: [17, 30, 35, 58], c: [24, 45], pop: 2, t: with_(FARM, 'iron', 'writing', 'horses'), d: ['a:camel', 'a:sheep', 'a:horse', 'a:dog'], tr: ME, al: AL.ME, b: 'skygods' },
    { id: 'sabaeans', n: 'Himyarites', box: [12.5, 17.5, 42.5, 47], c: [15, 44.5], pop: 2, t: CIV, d: [...OW, 'c:sorghum', 'a:camel'], tr: ME, al: AL.ME, b: 'skygods' },
    { id: 'aksumites', n: 'Aksumites', box: [12.5, 16.5, 36, 40.5], c: [14.2, 38.8], pop: 2, t: with_(CIV), d: ['c:wheat', 'c:sorghum', 'a:cattle', 'a:sheep', 'a:dog'], tr: AF, al: AL.AFP, b: 'skygods' },
    { id: 'nubians', n: 'Kushites', box: [12, 22, 29, 36], c: [17, 33], pop: 1, t: CIV, d: ['c:sorghum', 'c:wheat', 'a:cattle', 'a:sheep', 'a:camel', 'a:dog'], tr: AF, al: AL.AFP, b: 'skygods' },
    { id: 'sahel', n: 'Sahelians', box: [10, 17, -17, 15], c: [12.5, 1], pop: 6.6, t: with_(FARM, 'iron'), d: ['c:sorghum', 'c:taro', 'a:cattle', 'a:sheep', 'a:dog'], tr: AF, al: AL.AF, b: 'ancestors' },
    { id: 'bantu', n: 'Western Bantu', box: [-12, 5, 8, 28], c: [-6, 16], pop: 4.6, t: with_(FARM, 'iron'), d: ['c:sorghum', 'c:taro', 'a:cattle', 'a:sheep', 'a:dog'], tr: AF, al: AL.AF, b: 'ancestors' },
    { id: 'eastafr', n: 'Cushites', box: [-6, 11, 34, 51], c: [4, 40], pop: 2, t: with_(FARM, 'iron'), d: ['c:sorghum', 'a:cattle', 'a:sheep', 'a:dog'], tr: AF, al: AL.AFP, b: 'ancestors' },
    { id: 'khoisan', n: 'San', box: [-35, -12, 12, 41], c: [-23, 26], pop: 0.45, t: FORAGE, d: ['a:dog'], tr: AF, al: AL.AF, b: 'animism' },
    { id: 'meso', n: 'Central Mexicans', box: [17, 23, -106, -96], c: [19.5, -99], pop: 2.5, t: with_(FARM, 'writing', 'states'), d: ['c:maize', 'a:dog'], tr: AM, al: AL.AM, b: 'skygods' },
    { id: 'aridam', n: 'Western foragers', box: [30, 50, -125, -103], c: [40, -117], pop: 0.4, t: FORAGE, d: ['a:dog'], tr: AM, al: AL.AM, b: 'animism' },
    { id: 'woodland', n: 'Woodland peoples', box: [28, 50, -100, -66], c: [39, -85], pop: 0.6, t: with_(FORAGE, 'cultivation', 'pottery', 'monuments'), d: ['a:dog'], tr: AM, al: AL.AM, b: 'ancestors' },
    { id: 'subarctic', n: 'Subarctic peoples', box: [50, 72, -168, -55], c: [60, -110], pop: 0.1, t: with_(FORAGE, 'tailored', 'snowshoe', 'kayaks'), d: ['a:dog'], tr: ARC, al: AL.AM, b: 'animism' },
    { id: 'andes', n: 'Central Andeans', box: [-20, 0, -81, -65], c: [-10, -76], pop: 2, t: with_(FARM, 'irrigation'), d: ['c:potato', 'c:maize', 'a:llama', 'a:dog'], tr: AM, al: AL.AM, b: 'skygods' },
    { id: 'amazon', n: 'Amazonians', box: [-15, 10, -75, -48], c: [-4, -62], pop: 1.45, t: with_(FORAGE, 'cultivation', 'agriculture', 'pottery'), d: ['c:manioc', 'a:dog'], tr: AM, al: AL.AM, b: 'animism' },
    { id: 'southam', n: 'Patagonians', box: [-55, -38, -75, -62], c: [-45, -69], pop: 0.3, t: FORAGE, d: ['a:dog'], tr: AM, al: AL.AM, b: 'animism' },
    { id: 'carib', n: 'Saladoid', box: [10, 19, -68, -60], c: [16, -62], pop: 0.1, t: with_(FORAGE, 'cultivation', 'pottery'), d: ['c:manioc', 'a:dog'], tr: AM, al: AL.AM, b: 'ancestors' },
  ];
  // states of 1 CE: name, kind, capital (lat, lon, name), people at the capital, parts (boxes, with an optional population target),
  // government form, institutions run (level 1 unless given), client of
  const S1 = [
    { n: 'Judaea', base: 'Judaea', k: 'kingdom', cap: [31.78, 35.23, 'Jerusalem'], gov: 'monarchy', parts: [[30.8, 33.2, 34.3, 35.9]], inst: ['coinage', 'iron', 'lawcode', 'granaries'], pop: 1, client: 'Roman Empire' },
    { n: 'Roman Empire', base: 'Rome', k: 'empire', cap: [41.9, 12.5, 'Roma'], gov: 'monarchy', parts: [[37, 47, 6.5, 19], [42.3, 51.5, -5, 8.3], [36, 44, -9.5, 3.5], [36, 45.3, 13, 29], [36, 42, 26, 36], [29.5, 37.5, 34, 39.3], [22, 31.6, 25, 34.2], [33, 37.5, 5, 15]],
      inst: ['census', 'granaries', 'canals', 'lawcode', 'coinage', 'roads', 'standing', 'frontier', 'taxfarm', 'harbours', 'tributary', 'embassies', 'colonies', 'governors', 'iron'], pop: 46 },
    { n: 'Parthian Empire', base: 'Parthia', k: 'empire', cap: [33.1, 44.6, 'Ctesiphon'], gov: 'monarchy', parts: [[29, 37.5, 39.5, 48.5], [25.5, 39.5, 44, 62]], inst: ['coinage', 'cavalry', 'compbow', 'iron', 'lawcode', 'roads', 'tributary', 'standing'], pop: 9 },
    { n: 'Han dynasty', base: 'Han', k: 'empire', cap: [34.3, 108.9, "Chang'an"], gov: 'monarchy', parts: [[22, 42, 100, 123], [36, 41, 93, 104], [38.3, 41.5, 124, 127.5], [18, 23, 104, 108.5]],
      inst: ['census', 'granaries', 'canals', 'lawcode', 'coinage', 'roads', 'standing', 'frontier', 'bureaucracy', 'governors', 'cadastre', 'iron', 'cavalry', 'compbow', 'tributary', 'embassies', 'colonies', 'taxfarm'], pop: 58 },
    { n: 'Xiongnu', base: 'Xiongnu', k: 'nomad', cap: [47.5, 102.5, 'Longcheng'], gov: 'confederacy', parts: [[42, 52, 90, 120]], inst: ['compbow', 'cavalry', 'iron'], pop: 1 },
    { n: 'Yuezhi', base: 'Yuezhi', k: 'kingdom', cap: [36.7, 66.9, 'Bactra'], gov: 'monarchy', parts: [[34, 40, 63, 72]], inst: ['coinage', 'cavalry', 'compbow', 'iron'], pop: 2 },
    { n: 'Indo-Scythia', base: 'Saka', k: 'kingdom', cap: [33.7, 72.8, 'Taxila'], gov: 'monarchy', parts: [[24, 35, 66, 76.5]], inst: ['coinage', 'cavalry', 'iron', 'lawcode'], pop: 6 },
    { n: 'Magadha', base: 'Magadha', k: 'kingdom', cap: [25.6, 85.1, 'Pataliputra'], gov: 'monarchy', parts: [[22, 28.5, 81, 89]], inst: ['coinage', 'lawcode', 'granaries', 'roads', 'iron', 'standing'], pop: 8 },
    { n: 'Satavahana dynasty', base: 'Satavahana', k: 'kingdom', cap: [19.5, 75.4, 'Pratishthana'], gov: 'monarchy', parts: [[15, 22.5, 72.8, 82]], inst: ['coinage', 'lawcode', 'roads', 'iron', 'harbours', 'standing'], pop: 8 },
    { n: 'Chola', base: 'Chola', k: 'kingdom', cap: [10.8, 78.7, 'Uraiyur'], gov: 'monarchy', parts: [[10, 13.5, 77.5, 80.5]], inst: ['coinage', 'harbours', 'iron'], pop: 2 },
    { n: 'Pandya', base: 'Pandya', k: 'kingdom', cap: [9.9, 78.1, 'Madurai'], gov: 'monarchy', parts: [[8, 10, 76.8, 79.5]], inst: ['coinage', 'harbours', 'iron'], pop: 1.5 },
    { n: 'Anuradhapura', base: 'Anuradhapura', k: 'kingdom', cap: [8.35, 80.4, 'Anuradhapura'], gov: 'monarchy', parts: [[5.9, 10, 79.5, 82]], inst: ['canals', 'granaries', 'iron'], pop: 1 },
    { n: 'Armenia', base: 'Armenia', k: 'kingdom', cap: [39.9, 44.6, 'Artaxata'], gov: 'monarchy', parts: [[38.3, 42, 40, 47]], inst: ['coinage', 'cavalry', 'iron'], pop: 1 },
    { n: 'Bosporan Kingdom', base: 'Bosporus', k: 'kingdom', cap: [45.3, 36.5, 'Panticapaeum'], gov: 'monarchy', parts: [[44.3, 46.5, 33, 39]], inst: ['coinage', 'harbours', 'iron'], pop: 0.3, client: 'Roman Empire' },
    { n: 'Nabataean Kingdom', base: 'Nabataea', k: 'kingdom', cap: [30.3, 35.4, 'Petra'], gov: 'monarchy', parts: [[26, 32, 34.5, 38]], inst: ['coinage', 'canals', 'iron'], pop: 0.3, client: 'Roman Empire' },
    { n: 'Mauretania', base: 'Mauretania', k: 'kingdom', cap: [36.6, 2.2, 'Iol Caesarea'], gov: 'monarchy', parts: [[31, 36.8, -9.5, 5]], inst: ['coinage', 'iron'], pop: 1.2, client: 'Roman Empire' },
    { n: 'Kush', base: 'Kush', k: 'kingdom', cap: [16.9, 33.7, 'Meroë'], gov: 'monarchy', parts: [[12, 22, 30, 36]], inst: ['iron', 'granaries', 'lawcode'], pop: 1 },
    { n: 'Aksum', base: 'Aksum', k: 'kingdom', cap: [14.1, 38.7, 'Aksum'], gov: 'monarchy', parts: [[12, 17, 36, 40.5]], inst: ['iron', 'harbours', 'coinage'], pop: 0.8 },
    { n: 'Himyar', base: 'Himyar', k: 'kingdom', cap: [14.2, 44.4, 'Zafar'], gov: 'monarchy', parts: [[12.5, 17, 43, 49]], inst: ['canals', 'iron', 'harbours'], pop: 1 },
    { n: 'Goguryeo', base: 'Goguryeo', k: 'kingdom', cap: [41.1, 126.2, 'Jolbon'], gov: 'monarchy', parts: [[40.5, 43, 124.5, 129]], inst: ['iron', 'cavalry'], pop: 0.4 },
    { n: 'Dacia', base: 'Dacia', k: 'kingdom', cap: [45.6, 23.3, 'Sarmizegetusa'], gov: 'monarchy', parts: [[44.6, 48, 21, 27]], inst: ['iron', 'frontier'], pop: 1 },
    { n: 'Teotihuacan', base: 'Teotihuacan', k: 'city', cap: [19.7, -98.8, 'Teotihuacan'], gov: 'oligarchy', parts: [[19, 20.5, -99.6, -97.8]], inst: ['granaries'], pop: 0.3 },
    { n: 'Monte Albán', base: 'Monte Albán', k: 'city', cap: [17.05, -96.8, 'Monte Albán'], gov: 'monarchy', parts: [[16.4, 17.6, -97.6, -96]], inst: ['granaries'], pop: 0.2 },
    { n: 'El Mirador', base: 'El Mirador', k: 'city', cap: [17.75, -89.9, 'El Mirador'], gov: 'monarchy', parts: [[17, 18.6, -90.8, -89.2]], inst: ['granaries'], pop: 0.2 },
  ];
  // the Silk Road and the Indian Ocean trade at 1 CE (Strabo; the Periplus of the Erythraean Sea): trade pacts between these
  const TRADE1 = [['Roman Empire', 'Parthian Empire'], ['Parthian Empire', 'Han dynasty'], ['Roman Empire', 'Satavahana dynasty'], ['Roman Empire', 'Chola'], ['Roman Empire', 'Pandya'], ['Han dynasty', 'Yuezhi'],
    ['Yuezhi', 'Parthian Empire'], ['Roman Empire', 'Aksum'], ['Roman Empire', 'Himyar'], ['Roman Empire', 'Nabataean Kingdom'], ['Indo-Scythia', 'Parthian Empire']];
  // Anchors and overlapping local participation. Shares are simulation parameters, not ancient census figures.
  // English Heritage, Religion in Roman Britain; Met, Eastern Religions in the Roman World;
  // Goodman, Mission and Conversion; British Library, Buddhism on the Silk Roads.
  const FAITH1 = [
    { n: 'Roman imperial cult', st: 'Roman Empire', mode: 'civic', holy: [41.9,12.5], hn: 'Rome',
      home: 0.33, patrons: ['Roman Empire'], sites: [[45.76,4.84,0.68],[39.12,27.18,0.62]] },
    { n: 'Roman civic gods', st: 'Roman Empire', mode: 'civic', holy: [41.9,12.5], hn: 'Capitoline Hill',
      sites: [[41.9,12.5,0.78],[40.75,14.49,0.67],[45.44,10.99,0.63]] },
    { n: 'Greek civic cults', st: 'Roman Empire', mode: 'civic', holy: [37.98,23.73], hn: 'Athens',
      sites: [[37.98,23.73,0.72],[37.94,22.93,0.64],[37.94,27.34,0.69]] },
    { n: 'Cult of Isis', st: 'Roman Empire', mode: 'devotional', holy: [31.2,29.92], hn: 'Alexandria',
      sites: [[31.2,29.92,0.42],[24.02,32.88,0.50],[40.75,14.49,0.12],[41.9,12.5,0.06]] },
    { n: 'Brittonic local cults', st: 'Catuvellauni', mode: 'civic', holy: [51.38,-2.36], hn: 'Bath',
      peoples: ['britons'], home: 0.72, patrons: ['Catuvellauni','Trinovantes','Atrebates'] },
    { n: 'Buddhism', st: 'Magadha', mode: 'monastic', holy: [24.7,85], hn: 'Bodh Gaya', home: 0.30,
      patrons: ['Magadha','Anuradhapura'], sites: [[8.35,80.4,0.44],[33.74,72.8,0.27],[23.48,77.74,0.31]] },
    { n: 'Zoroastrianism', st: 'Parthian Empire', mode: 'regional', holy: [35.6,51.4], hn: 'Rhagae',
      home: 0.39, patrons: ['Parthian Empire'] },
    { n: 'Vedic religion', st: 'Satavahana dynasty', mode: 'civic', holy: [25.3,83], hn: 'Kashi',
      home: 0.46, patrons: ['Satavahana dynasty'], sites: [[25.6,85.1,0.36]] },
    { n: 'Judaism', st: 'Judaea', mode: 'diaspora', holy: [31.78,35.23], hn: 'Jerusalem', home: 0.78,
      patrons: ['Judaea'], sites: [[31.2,29.92,0.12],[36.2,36.16,0.06],[41.9,12.5,0.025],[32.54,44.42,0.09]] },
  ];

  // ---------------- 1950 ----------------
  const MODW = with_(MOD, 'paddy'), DEV = with_(CIV, 'salvation', 'bureaucracy', 'governors', 'printing', 'gunpowder', 'conscription', 'banking', 'oceanships', 'nationalism', 'railways', 'telegraph', 'schooling', 'publichealth', 'industry', 'paddy', 'tailored', 'stirrups', 'cadastre');
  const NW = ['c:wheat', 'c:maize', 'c:potato', 'a:cattle', 'a:pig', 'a:sheep', 'a:chicken', 'a:horse', 'a:dog'];   // the Columbian exchange is done
  const P5 = [
    { id: 'westeu', n: 'Western Europeans', box: [36, 59, -10, 16], c: [48, 4], pop: 260, t: MODW, d: NW, tr: EU, al: AL.EU, b: 'mystery' },
    { id: 'nordic', n: 'Nordic peoples', box: [55, 71, 5, 31], c: [61, 16], pop: 20, t: MODW, d: NW, tr: EU, al: AL.EU, b: 'mystery' },
    { id: 'easteu', n: 'Central & Eastern Europeans', box: [40, 55, 12, 30], c: [48, 20], pop: 110, t: MODW, d: NW, tr: EU, al: AL.EU, b: 'mystery' },
    { id: 'russians', n: 'Russians & Slavs of the East', box: [44, 70, 27, 60], c: [56, 40], pop: 120, t: MODW, d: NW, tr: EU, al: AL.EU, b: 'mystery' },
    { id: 'sibeu', n: 'Siberians & Central Asians', box: [36, 70, 50, 180], c: [52, 80], pop: 50, t: MODW, d: [...NW, 'a:camel', 'a:reindeer'], tr: ME, al: AL.ME, b: 'mystery' },
    { id: 'turks', n: 'Turks, Iranians & Arabs', box: [12, 42, 26, 63], c: [33, 45], pop: 95, t: DEV, d: [...NW, 'a:camel', 'c:sorghum'], tr: ME, al: AL.ME, b: 'mystery' },
    { id: 'nafr', n: 'North Africans', box: [20, 37.5, -17, 25], c: [32, 3], pop: 25, t: DEV, d: [...NW, 'a:camel'], tr: ME, al: AL.ME, b: 'mystery' },
    { id: 'egypt', n: 'Egyptians', box: [22, 31.7, 25, 35], c: [27, 31], pop: 21, t: DEV, d: [...NW, 'c:rice', 'a:camel'], tr: ME, al: AL.ME, b: 'mystery' },
    { id: 'southasia', n: 'South Asians', box: [6, 36, 61, 97.5], c: [22, 80], pop: 440, t: DEV, d: [...NW, 'c:rice', 'c:sorghum'], tr: SA, al: AL.SA, b: 'mystery' },
    { id: 'chinese', n: 'Chinese', box: [18, 45, 98, 125], c: [32, 112], pop: 540, t: with_(DEV, 'electricity'), d: [...NW, 'c:rice', 'c:millet'], tr: EA, al: AL.EA, b: 'ancestors' },
    { id: 'tibet', n: 'Tibetans & Mongols', box: [28, 52, 73, 120], c: [40, 95], pop: 6, t: with_(FARM, 'horses', 'writing', 'states', 'salvation'), d: ['a:yak', 'a:sheep', 'a:horse', 'c:wheat', 'a:dog'], tr: EA, al: AL.TIB, b: 'mystery' },
    { id: 'koreans', n: 'Koreans', box: [33, 43, 124, 130.7], c: [37.5, 127.5], pop: 29, t: with_(DEV, 'electricity'), d: [...NW, 'c:rice'], tr: EA, al: AL.EA, b: 'ancestors' },
    { id: 'japanese', n: 'Japanese', box: [30, 46, 129, 146], c: [36, 138], pop: 83, t: MODW, d: [...NW, 'c:rice'], tr: EA, al: AL.EA, b: 'ancestors' },
    { id: 'mainsea', n: 'Peoples of mainland Southeast Asia', box: [5, 28.5, 92, 110], c: [16, 102], pop: 85, t: DEV, d: [...NW, 'c:rice', 'c:taro'], tr: SEA, al: AL.SEA, b: 'mystery' },
    { id: 'islsea', n: 'Indonesians, Malays & Filipinos', box: [-11, 19, 95, 141], c: [-3, 112], pop: 105, t: DEV, d: [...NW, 'c:rice', 'c:taro', 'c:manioc'], tr: SEA, al: AL.SEA, b: 'mystery' },
    { id: 'oceania', n: 'Pacific Islanders & Papuans', box: [-25, -1, 131, 180], c: [-6, 145], pop: 3, t: with_(FARM, 'writing'), d: ['c:taro', 'c:manioc', 'a:pig', 'a:chicken', 'a:dog'], tr: OC, al: {}, b: 'mystery' },
    { id: 'polynesia', n: 'Polynesians', box: [-47.5, -34, 166, 179], c: [-41, 174], pop: 2, t: MODW, d: NW, tr: EU, al: AL.EU, b: 'mystery' },
    { id: 'aus', n: 'Australians', box: [-44, -10, 113, 154], c: [-30, 145], pop: 8.2, t: MODW, d: NW, tr: EU, al: AL.EU, b: 'mystery' },
    { id: 'westafr', n: 'West Africans', box: [4, 25, -17.5, 16], c: [11, -2], pop: 75, t: with_(FARM, 'iron', 'writing', 'states', 'schooling', 'publichealth', 'railways'), d: ['c:sorghum', 'c:maize', 'c:manioc', 'c:taro', 'a:cattle', 'a:sheep', 'a:chicken', 'a:dog'], tr: AF, al: AL.AF, b: 'mystery' },
    { id: 'centafr', n: 'Central Africans', box: [-13.5, 10, 8.5, 31.3], c: [-2, 20], pop: 30, t: with_(FARM, 'iron', 'writing', 'publichealth', 'railways'), d: ['c:manioc', 'c:maize', 'c:sorghum', 'a:cattle', 'a:chicken', 'a:dog'], tr: AF, al: AL.AF, b: 'mystery' },
    { id: 'eastafr', n: 'East Africans & Ethiopians', box: [-12, 18, 29, 51.5], c: [5, 38], pop: 60, t: with_(FARM, 'iron', 'writing', 'states', 'publichealth', 'railways'), d: ['c:maize', 'c:sorghum', 'c:wheat', 'a:cattle', 'a:sheep', 'a:camel', 'a:dog'], tr: AF, al: AL.AFP, b: 'mystery' },
    { id: 'southafr', n: 'Southern Africans', box: [-35, -10, 11.5, 41], c: [-22, 28], pop: 38, t: with_(DEV, 'electricity'), d: [...NW, 'c:sorghum', 'c:manioc'], tr: AF, al: AL.AF, b: 'mystery' },
    { id: 'madagascar', n: 'Malagasy', box: [-25.6, -11.9, 43.2, 50.5], c: [-19, 46.7], pop: 4.2, t: with_(FARM, 'iron', 'paddy', 'writing'), d: ['c:rice', 'c:manioc', 'a:cattle', 'a:chicken', 'a:dog'], tr: SEA, al: AL.SEA, b: 'mystery' },
    { id: 'northam', n: 'North Americans', box: [25, 62, -125, -55], c: [40, -90], pop: 172, t: MODW, d: NW, tr: EU, al: AL.EU, b: 'mystery' },
    { id: 'arcam', n: 'Inuit & Northern peoples', box: [55, 75, -168, -60], c: [65, -110], pop: 0.3, t: with_(FORAGE, 'tailored', 'snowshoe', 'kayaks', 'industry'), d: ['a:dog'], tr: ARC, al: AL.AM, b: 'mystery' },
    { id: 'mexicans', n: 'Mexicans & Central Americans', box: [7, 32.5, -117, -77], c: [19, -99], pop: 37, t: DEV, d: [...NW, 'c:maize'], tr: AM, al: AL.AM, b: 'mystery' },
    { id: 'carib', n: 'Caribbean peoples', box: [10, 27, -85, -59], c: [19, -72], pop: 17, t: DEV, d: [...NW, 'c:manioc'], tr: AF, al: AL.AF, b: 'mystery' },
    { id: 'andeans', n: 'Andean peoples', box: [-25, 12, -81, -60], c: [-8, -75], pop: 40, t: DEV, d: [...NW, 'a:llama'], tr: AM, al: AL.AM, b: 'mystery' },
    { id: 'brazil', n: 'Brazilians', box: [-34, 6, -74, -34.5], c: [-15, -47], pop: 54, t: DEV, d: [...NW, 'c:manioc', 'c:rice'], tr: AM, al: AL.AM, b: 'mystery' },
    { id: 'rioplata', n: 'Peoples of the Río de la Plata & Chile', box: [-56, -18, -76, -53], c: [-34, -62], pop: 30, t: with_(DEV, 'electricity'), d: NW, tr: EU, al: AL.EU, b: 'mystery' },
  ];
  // The base roster holds government, mobilisation and industrial institutions.
  // HistoryModernAtlas supplies the administrative map and its census districts.
  const S5 = [
    // the Americas
    { n: 'Guatemala', cap: [14.6, -90.5, 'Guatemala City'], reg: 'liberal', ind: 0.05, dev: 0.3, parts: [[[13.7, 17.8, -92.2, -88.2], 3]] },
    { n: 'Cuba', cap: [23.1, -82.4, 'Havana'], reg: 'liberal', ind: 0.15, dev: 0.5, parts: [[[19.8, 23.3, -85, -74.1], 5.9]] },
    { n: 'Ecuador', cap: [-0.2, -78.5, 'Quito'], reg: 'liberal', ind: 0.05, dev: 0.3, parts: [[[-5, 1.5, -81, -75.2], 3.4]] },
    { n: 'Bolivia', cap: [-16.5, -68.1, 'La Paz'], reg: 'liberal', ind: 0.05, dev: 0.3, parts: [[[-22.9, -9.7, -69.6, -57.5], 3]] },   // Urriolagoitía, a civilian president under the constitution with a literate-only franchise (liberal here by its institutions, a judgement call); the military junta came in May 1951
    { n: 'Paraguay', cap: [-25.3, -57.6, 'Asunción'], reg: 'oneparty', ind: 0.03, dev: 0.3, parts: [[[-27.6, -19.3, -62.6, -54.3], 1.5]] },
    { n: 'Uruguay', cap: [-34.9, -56.2, 'Montevideo'], reg: 'liberal', ind: 0.25, dev: 0.7, parts: [[[-35, -30.1, -58.4, -53.1], 2.2]] },
    { n: 'Colombia', cap: [4.7, -74.1, 'Bogotá'], reg: 'liberal', ind: 0.1, dev: 0.4, parts: [[[[-4.2, 12.5, -79, -72.3], [-4.2, 6.3, -72.3, -67]], 12]] },
    { n: 'Venezuela', cap: [10.5, -66.9, 'Caracas'], reg: 'junta', ind: 0.15, dev: 0.4, parts: [[[0.7, 12.2, -73.3, -59.8], 5]] },
    { n: 'Peru', cap: [-12.0, -77.0, 'Lima'], reg: 'junta', ind: 0.1, dev: 0.4, parts: [[[-18.4, -0.1, -81.3, -68.7], 7.6]] },
    { n: 'Chile', cap: [-33.4, -70.6, 'Santiago'], reg: 'liberal', ind: 0.25, dev: 0.65, parts: [[[[-33, -17.5, -71.8, -68.3], [-44, -33, -74, -70.3], [-55.5, -44, -75.6, -71.5]], 6]] },
    { n: 'Argentina', cap: [-34.6, -58.4, 'Buenos Aires'], reg: 'liberal', ind: 0.35, dev: 0.7, parts: [[[-55, -21.8, -73.5, -53.6], 17]] },   // Perón: elected, populist and repressive (liberal here by its institutions, a judgement call)
    { n: 'Brazil', cap: [-22.9, -43.2, 'Rio de Janeiro'], reg: 'liberal', ind: 0.2, dev: 0.5, parts: [[[-33.8, 5.3, -74, -34.8], 54]] },
    { n: 'Mexico', cap: [19.4, -99.1, 'Mexico City'], reg: 'oneparty', ind: 0.2, dev: 0.5, parts: [[[[14.5, 25.9, -117.2, -86.7], [25.9, 29, -117.2, -100.5], [29, 31.4, -116, -106.5], [31.4, 32.7, -117.2, -114.8]], 28]] },
    { n: 'Canada', cap: [45.4, -75.7, 'Ottawa'], reg: 'liberal', ind: 0.7, dev: 0.95, war: 1, parts: [[[[49, 70, -141, -52.6], [44.6, 49, -80, -64.5], [42, 46, -83.2, -79.5]], 13.7]] },
    { n: 'United States', cap: [38.9, -77.0, 'Washington'], reg: 'liberal', ind: 0.95, dev: 1, war: 1, nukes: 235, nukeYr: 1945, parts: [[[24.5, 49, -125, -66.9], 155], [[54, 71.5, -168, -130], 0.13]] },
    // Africa and the Middle East before the colonial powers
    { n: 'Liberia', cap: [6.3, -10.8, 'Monrovia'], reg: 'oneparty', ind: 0.01, dev: 0.2, parts: [[[4.3, 8.6, -11.5, -7.4], 0.9]] },
    { n: 'Ethiopia', cap: [9.0, 38.75, 'Addis Ababa'], gov: 'monarchy', ind: 0.01, dev: 0.15, parts: [[[3.4, 14.5, 35, 48], 18]] },
    { n: 'Egypt', cap: [30.05, 31.25, 'Cairo'], reg: 'constitutional', ind: 0.08, dev: 0.5, parts: [[[22, 31.7, 25, 35], 21]] },
    { n: 'Union of South Africa', cap: [-25.75, 28.2, 'Pretoria'], reg: 'constitutional', ind: 0.35, dev: 0.7, parts: [[[-35, -22.1, 16.4, 33], 13.6], [[-29, -17, 11.7, 20], 0.4]] },   // and South West Africa, which it administered
    { n: 'Israel', cap: [31.8, 35.2, 'Jerusalem'], reg: 'liberal', ind: 0.3, dev: 0.9, parts: [[[29.5, 33.3, 34.2, 35.6], 1.3]] },
    { n: 'Jordan', cap: [31.95, 35.9, 'Amman'], reg: 'constitutional', ind: 0.02, dev: 0.4, parts: [[[29.2, 33.4, 35.6, 39.3], 0.5]] },
    { n: 'Syria', cap: [33.5, 36.3, 'Damascus'], reg: 'junta', ind: 0.05, dev: 0.5, parts: [[[32.3, 37.3, 35.7, 42.4], 3.5]] },
    { n: 'Iraq', cap: [33.3, 44.4, 'Baghdad'], reg: 'constitutional', ind: 0.05, dev: 0.4, parts: [[[29.1, 37.4, 38.8, 48.6], 5.7]] },
    { n: 'Yemen', cap: [15.35, 44.2, 'Sanaa'], gov: 'monarchy', ind: 0, dev: 0.1, parts: [[[12.6, 18, 42.6, 46.5], 4.8]] },
    { n: 'Saudi Arabia', cap: [24.6, 46.7, 'Riyadh'], gov: 'monarchy', ind: 0.03, dev: 0.2, parts: [[[16.4, 32.1, 36.6, 55.7], 4]] },
    // Europe
    { n: 'Ireland', cap: [53.3, -6.3, 'Dublin'], reg: 'liberal', ind: 0.3, dev: 0.85, parts: [[[51.4, 55.4, -10.5, -6], 3]] },
    { n: 'Switzerland', cap: [46.9, 7.45, 'Bern'], reg: 'liberal', ind: 0.75, dev: 1, parts: [[[45.8, 47.8, 6, 10.5], 4.7]] },
    { n: 'Austria', cap: [48.2, 16.4, 'Vienna'], reg: 'liberal', ind: 0.55, dev: 1, parts: [[[46.4, 49, 9.5, 17.2], 6.9]] },
    { n: 'Denmark', cap: [55.7, 12.6, 'Copenhagen'], reg: 'constitutional', ind: 0.6, dev: 1, parts: [[[54.5, 57.8, 8, 12.7], 4.3]] },
    { n: 'Belgium', cap: [50.85, 4.35, 'Brussels'], reg: 'constitutional', ind: 0.8, dev: 1, colonial: 1, parts: [[[49.5, 51.5, 2.5, 6.4], 8.6], [[-13.5, 5.4, 12.2, 31.3], 12]] },   // the Belgian Congo
    { n: 'Netherlands', cap: [52.37, 4.9, 'Amsterdam'], reg: 'constitutional', ind: 0.7, dev: 1, colonial: 1, parts: [[[50.8, 53.6, 3.4, 7.2], 10], [[-9.1, -0.3, 131, 141], 0.3]] },   // Netherlands New Guinea
    { n: 'Portugal', cap: [38.7, -9.1, 'Lisbon'], reg: 'oneparty', ind: 0.2, dev: 0.6, colonial: 1, parts: [[[37, 42.2, -9.5, -6.2], 8.4], [[[-18, -8, 11.7, 24.1], [-8, -5.8, 11.7, 19.5]], 4.1], [[-26.9, -10.5, 30.2, 40.9], 6.3]] },   // Angola, Mozambique
    { n: 'Albania', cap: [41.3, 19.8, 'Tirana'], reg: 'oneparty', ind: 0.03, dev: 0.5, parts: [[[39.6, 42.7, 19.2, 21.1], 1.2]] },
    { n: 'Greece', cap: [37.98, 23.7, 'Athens'], reg: 'constitutional', ind: 0.15, dev: 0.8, parts: [[[34.8, 41.8, 19.4, 28.3], 7.6]] },
    { n: 'Bulgaria', cap: [42.7, 23.3, 'Sofia'], reg: 'oneparty', ind: 0.15, dev: 0.8, parts: [[[41.2, 44.2, 22.3, 28.6], 7.3]] },
    { n: 'Hungary', cap: [47.5, 19.05, 'Budapest'], reg: 'oneparty', ind: 0.4, dev: 0.9, parts: [[[45.7, 48.6, 16.1, 22.9], 9.3]] },
    { n: 'Czechoslovakia', cap: [50.1, 14.4, 'Prague'], reg: 'oneparty', ind: 0.6, dev: 1, parts: [[[47.7, 51.1, 12.1, 22.6], 12.4]] },
    { n: 'Romania', cap: [44.4, 26.1, 'Bucharest'], reg: 'oneparty', ind: 0.25, dev: 0.8, parts: [[[43.6, 48.3, 20.2, 29.7], 16]] },
    { n: 'Yugoslavia', cap: [44.8, 20.5, 'Belgrade'], reg: 'oneparty', ind: 0.2, dev: 0.8, parts: [[[40.8, 46.9, 13.4, 23], 16]] },
    { n: 'Finland', cap: [60.2, 24.9, 'Helsinki'], reg: 'liberal', ind: 0.45, dev: 1, parts: [[[59.8, 70.1, 20.5, 31.6], 4]] },
    { n: 'Norway', cap: [59.9, 10.75, 'Oslo'], reg: 'constitutional', ind: 0.55, dev: 1, parts: [[[57.9, 71.2, 4.5, 31.2], 3.3]] },
    { n: 'Sweden', cap: [59.3, 18.1, 'Stockholm'], reg: 'constitutional', ind: 0.75, dev: 1, parts: [[[55.3, 69.1, 11, 24.2], 7]] },
    { n: 'Poland', cap: [52.2, 21.0, 'Warsaw'], reg: 'oneparty', ind: 0.4, dev: 0.9, war: 1, parts: [[[49, 54.8, 14.1, 24.1], 25]] },
    { n: 'East Germany', cap: [52.5, 13.4, 'East Berlin'], reg: 'oneparty', ind: 0.6, dev: 1, war: 1, parts: [[[50.2, 54.7, 10.8, 15], 18]] },
    { n: 'West Germany', cap: [50.7, 7.1, 'Bonn'], reg: 'liberal', ind: 0.7, dev: 1, war: 1, parts: [[[47.3, 55, 6, 10.8], 50]] },
    { n: 'Italy', cap: [41.9, 12.5, 'Rome'], reg: 'liberal', ind: 0.5, dev: 0.9, war: 1, parts: [[[36.6, 47.1, 6.6, 18.5], 47], [[-1.7, 12, 41, 51.4], 2.3]] },   // Somalia: Italian trust territory from 1950
    { n: 'Spain', cap: [40.4, -3.7, 'Madrid'], reg: 'junta', ind: 0.3, dev: 0.7, parts: [[[36, 43.8, -9.3, 3.3], 28]] },
    { n: 'United Kingdom', cap: [51.5, -0.1, 'London'], reg: 'constitutional', ind: 0.85, dev: 1, war: 1, colonial: 1, parts: [[[49.9, 59, -8.2, 1.8], 50],
      [[4.2, 13.9, 2.7, 14.7], 37], [[4.7, 11.2, -3.3, 1.2], 5], [[-4.7, 5, 33.9, 41.9], 6.1], [[-11.7, -1, 29.3, 40.4], 7.6], [[-1.5, 4.2, 29.6, 35], 5.2], [[-22.4, -8.2, 22, 33.7], 4.5],
      [[3.5, 22, 21.8, 38.6], 8], [[1.2, 6.7, 99.6, 104.5], 6.1], [[19.5, 33.2, 9.4, 25.2], 1], [[14.5, 18, 36.4, 43.1], 1]] },   // Nigeria, Gold Coast, Kenya, Tanganyika, Uganda, the Rhodesias, Sudan, Malaya, Libya (administered), Eritrea (administered)
    { n: 'France', cap: [48.9, 2.35, 'Paris'], reg: 'liberal', ind: 0.7, dev: 1, war: 1, colonial: 1, parts: [[[42.3, 51.1, -4.8, 8.2], 42],
      [[4.3, 25, -17.5, 16], 18], [[-5, 23.5, 8.7, 24], 4.5], [[19, 37.1, -8.7, 12], 8.9], [[27.7, 35.9, -13.2, -1], 9], [[30.2, 37.5, 7.5, 11.6], 3.5], [[-25.6, -11.9, 43.2, 50.5], 4.2], [[8.4, 23.4, 102.1, 109.5], 30]] },   // French West and Equatorial Africa, Algeria, Morocco, Tunisia, Madagascar, Indochina
    { n: 'Turkey', cap: [39.9, 32.85, 'Ankara'], reg: 'liberal', ind: 0.12, dev: 0.7, parts: [[[35.8, 42.1, 26, 44.8], 21]] },
    // Asia and Oceania
    { n: 'Afghanistan', cap: [34.5, 69.2, 'Kabul'], gov: 'monarchy', ind: 0.01, dev: 0.15, parts: [[[[29.4, 37.3, 60.5, 71.5], [35, 37.3, 71.5, 74.9]], 7.5]] },
    { n: 'Pakistan', cap: [24.9, 67.0, 'Karachi'], reg: 'constitutional', ind: 0.05, dev: 0.4, parts: [[[[23.7, 28, 60.9, 71], [28, 32.5, 60.9, 74.6], [32.5, 37, 69, 75.4]], 34], [[20.7, 26.6, 88, 92.7], 42]] },   // West and East Pakistan (a dominion until 1956)
    { n: 'Iran', cap: [35.7, 51.4, 'Tehran'], reg: 'constitutional', ind: 0.08, dev: 0.5, parts: [[[25.1, 39.8, 44, 63.3], 17]] },
    { n: 'Nepal', cap: [27.7, 85.3, 'Kathmandu'], gov: 'monarchy', ind: 0, dev: 0.1, parts: [[[26.4, 30.4, 80.1, 88.2], 8.5]] },
    { n: 'Ceylon', cap: [6.9, 79.85, 'Colombo'], reg: 'constitutional', ind: 0.05, dev: 0.6, parts: [[[5.9, 9.9, 79.6, 82], 7.5]] },
    { n: 'Burma', cap: [16.8, 96.15, 'Rangoon'], reg: 'liberal', ind: 0.03, dev: 0.35, parts: [[[[9.8, 20, 92.2, 99.5], [20, 28.5, 94.5, 98.7]], 19]] },
    { n: 'Thailand', cap: [13.75, 100.5, 'Bangkok'], reg: 'junta', ind: 0.05, dev: 0.4, parts: [[[5.6, 20.5, 97.3, 105.7], 20]] },
    { n: 'Republic of China', cap: [25.05, 121.5, 'Taipei'], reg: 'oneparty', ind: 0.1, dev: 0.6, parts: [[[21.9, 25.3, 120, 122], 7.6]] },
    { n: 'North Korea', cap: [39.0, 125.75, 'Pyongyang'], reg: 'oneparty', ind: 0.2, dev: 0.6, parts: [[[37.7, 43, 124.2, 130.7], 9.5]] },
    { n: 'South Korea', cap: [37.55, 127.0, 'Seoul'], reg: 'liberal', ind: 0.08, dev: 0.6, parts: [[[33.1, 38.6, 125, 129.6], 19]] },
    { n: 'Mongolia', cap: [47.9, 106.9, 'Ulaanbaatar'], reg: 'oneparty', ind: 0.03, dev: 0.4, parts: [[[41.6, 52.1, 87.8, 119.9], 0.8]] },
    { n: 'Japan', cap: [35.7, 139.7, 'Tokyo'], reg: 'constitutional', ind: 0.5, dev: 1, war: 1, parts: [[[30, 45.6, 129.4, 146], 83]] },
    { n: 'Philippines', cap: [14.6, 121.0, 'Manila'], reg: 'liberal', ind: 0.05, dev: 0.5, parts: [[[4.6, 19.6, 116.9, 126.7], 18.6]] },
    { n: 'Indonesia', cap: [-6.2, 106.8, 'Jakarta'], reg: 'liberal', ind: 0.03, dev: 0.4, parts: [[[-11, 6, 95, 131], 77]] },
    { n: 'New Zealand', cap: [-41.3, 174.8, 'Wellington'], reg: 'liberal', ind: 0.5, dev: 1, parts: [[[-47.3, -34.4, 166.4, 178.6], 1.9]] },
    { n: 'Australia', cap: [-35.3, 149.1, 'Canberra'], reg: 'liberal', ind: 0.6, dev: 1, war: 1, parts: [[[-43.7, -10.6, 113, 153.7], 8.2], [[-11, -1, 140.9, 151], 1.3]] },   // and Papua and New Guinea (administered)
    { n: 'India', cap: [28.6, 77.2, 'New Delhi'], reg: 'liberal', ind: 0.1, dev: 0.5, parts: [[[[8, 24, 68.1, 89], [24, 30.5, 68.1, 88.5], [30.5, 35.5, 73, 79.5], [21.5, 29.5, 89.5, 97.4]], 357]] },
    { n: "People's Republic of China", cap: [39.9, 116.4, 'Beijing'], reg: 'oneparty', ind: 0.08, dev: 0.5, war: 1, parts: [[[[18.2, 41, 97.5, 125], [41, 45, 97, 119.9], [41, 53.5, 119, 131], [27.8, 36.5, 78.5, 99], [35, 40.5, 73.5, 97.5], [40.5, 45, 79.5, 97], [45, 49, 82.5, 91]], 544]] },   // with Tibet, incorporated 1950–51
    { n: 'Soviet Union', cap: [55.75, 37.6, 'Moscow'], reg: 'oneparty', ind: 0.6, dev: 0.95, war: 1, nukes: 3, nukeYr: 1949, parts: [[[[44.5, 70, 20, 60], [38.8, 44.5, 39.7, 50], [49, 78, 60, 180], [42.3, 49, 130.5, 142]], 146], [[35.1, 55, 46, 87.5], 32]] },   // the Union and the Baltic republics; Soviet Central Asia and Kazakhstan
  ];
  // blocs of 1950: NATO (April 1949) and the Soviet bloc with China (Cominform; the Sino-Soviet treaty of 14 February 1950)
  const BLOCS5 = [{ n: 'North Atlantic Treaty Organization', lead: 'United States', mem: ['United Kingdom', 'France', 'Canada', 'Italy', 'Belgium', 'Netherlands', 'Norway', 'Denmark', 'Portugal', 'Iceland', 'Luxembourg'] },
    { n: 'Soviet bloc', lead: 'Soviet Union', mem: ['Poland', 'Czechoslovakia', 'Hungary', 'Romania', 'Bulgaria', 'Albania', 'East Germany', 'Mongolia', 'North Korea', "People's Republic of China"] }];
  // not UN members in 1950 (founded 1945): the Germanies, Italy (1955), Japan (1956), Austria, Finland, Ireland, Portugal, Spain, Hungary, Romania, Bulgaria, Albania (1955), Ceylon (1955), Nepal (1955), Mongolia (1961), the Koreas, Jordan (1955), Libya (1955); the PRC (the ROC held the seat until 1971)
  const NON_UN = new Set(['West Germany', 'East Germany', 'Italy', 'Japan', 'Austria', 'Finland', 'Ireland', 'Portugal', 'Spain', 'Hungary', 'Romania', 'Bulgaria', 'Albania', 'Ceylon', 'Nepal', 'Mongolia', 'North Korea', 'South Korea', 'Jordan', "People's Republic of China", 'Switzerland']);
  const FAITH5 = [{ n: 'Catholic Church', st: 'Italy', kind: 'universal', holy: [41.9, 12.45], hn: 'Rome' }, { n: 'Islam', st: 'Saudi Arabia', kind: 'universal', holy: [21.4, 39.8], hn: 'Mecca' },
    { n: 'Hinduism', st: 'India', kind: 'cult', holy: [25.3, 83.0], hn: 'Varanasi' }, { n: 'Buddhism', st: 'Ceylon', kind: 'universal', holy: [24.7, 85.0], hn: 'Bodh Gaya' },
    { n: 'Orthodox Church', st: 'Greece', kind: 'universal', holy: [41.01, 28.98], hn: 'Constantinople' }, { n: 'Protestant churches', st: 'United Kingdom', kind: 'universal', holy: [51.87, 12.65], hn: 'Wittenberg' },
    { n: 'Judaism', st: 'Israel', kind: 'cult', holy: [31.78, 35.23], hn: 'Jerusalem' }, { n: 'Shinto', st: 'Japan', kind: 'cult', holy: [34.45, 136.72], hn: 'Ise' },
    { n: 'Confucian tradition', st: 'Republic of China', kind: 'cult', holy: [35.6, 116.99], hn: 'Qufu' }];
  FAITH5.push({ n:'Ethiopian Orthodox Tewahedo Church', st:'Ethiopia', kind:'universal', holy:[14.13,38.72], hn:'Aksum' });

  // Broad local participation estimates, not legal establishments. Districts
  // belong to the opening atlas, so an imperial capital cannot convert its colonies.
  const worship1950 = [
    ['Catholic Church', .82, 'ITA VAT PHL FRA BEL IRL ESP PRT AUT LUX MCO SMR MEX GTM SLV HND NIC CRI PANAMA COL VEN ECU PER BOL BRA PRY CHL ARG URY CUB DOM HTI PRI POL SVK LTU'],
    ['Protestant churches', .88, 'GBR DNK SWE NOR FIN ISL FRO GRL NZL'],
    ['Protestant churches', .58, 'US48 ALASKA NLD FRG DDR CAN CHE AUS'],
    ['Catholic Church', .34, 'FRG NLD CAN CHE'], ['Catholic Church', .24, 'US48 AUS'],
    ['Catholic Church', .78, 'HUN HRV SVN'],
    ['Orthodox Church', .62, 'SRB MKD BLR UKR'], ['Protestant churches', .65, 'EST LVA'],
    ['Islam', .9, 'SAU OMN IRQ IRN TUR AFG PAK EGY JOR WEB GAZ SYR NORTHY ADEN KWT BHR QAT ARE DZA MAR TUN LIBUK FEZZAN CYRENAICA SOMUK SOMIT'],
    ['Islam', .81, 'BGD EASTINDIES'], ['Hinduism', .16, 'BGD'],
    ['Buddhism', .84, 'THA MMR KHM LAO TIBET MNG'], ['Buddhism', .63, 'LKA'],
    ['Hinduism', .82, 'INDIA NPL'], ['Islam', .10, 'INDIA'],
    ['Orthodox Church', .89, 'GRC'], ['Orthodox Church', .68, 'ROU BGR'],
    ['Judaism', .85, 'ISR'], ['Shinto', .46, 'JAPAN'], ['Buddhism', .42, 'JAPAN'],
  ];
  // Rounded opening participation scenarios, not census percentages or legal
  // establishments. A named customary tradition represents overlapping local rites.
  const catholic = 'Catholic Church', protestant = 'Protestant churches', orthodox = 'Orthodox Church';
  const islam = 'Islam', buddhism = 'Buddhism', hindu = 'Hinduism', jewish = 'Judaism';
  const african = 'African local traditions', chineseRites = 'Chinese popular religion';
  const pacificRites = 'Pacific local traditions', siberian = 'Siberian local traditions';
  const vietnameseRites = 'Vietnamese local traditions';
  const koreanRites = 'Korean local traditions', armenian = 'Armenian Apostolic Church';
  const islandRites = 'Island Southeast Asian traditions', ryukyuan = 'Ryukyuan traditions';
  const coptic = 'Coptic Orthodox Church';
  FAITH5.push({ n:'Daoism', st:"People's Republic of China", kind:'cult', holy:[30.9,103.57], hn:'Mount Qingcheng' },
    { n:'Sikhism', st:'India', kind:'universal', holy:[31.62,74.88], hn:'Amritsar' });
  FAITH5.push({ n:coptic, st:'Egypt', kind:'cult', holy:[30.0,31.23], hn:'Old Cairo' });
  FAITH5.push({ n:armenian, st:'Soviet Union', kind:'cult', holy:[40.16,44.29], hn:'Etchmiadzin' });
  for (const n of [african,chineseRites,pacificRites,siberian,koreanRites,islandRites,ryukyuan,vietnameseRites])
    FAITH5.push({ n, kind:'cult', mode:'customary' });

  const districtWorship1950 = [
    ['ARM',{[armenian]:.68,[orthodox]:.04}], ['GEO',{[orthodox]:.58,[armenian]:.08,[islam]:.08}],
    ['AZE',{[islam]:.62,[armenian]:.09,[orthodox]:.08}], ['MDA',{[orthodox]:.60,[jewish]:.02}],
    ['UZB TJK TKM KGZ',{[islam]:.66,[orthodox]:.08}], ['KAZ',{[islam]:.42,[orthodox]:.25}],
    ['CZE',{[catholic]:.64,[protestant]:.14}], ['SAAR TRIESTE AND',{[catholic]:.8}],
    ['WBERLIN',{[protestant]:.62,[catholic]:.10}], ['MNE',{[orthodox]:.65,[islam]:.14}],
    ['BIH',{[orthodox]:.39,[islam]:.32,[catholic]:.23}], ['ALB',{[islam]:.66,[orthodox]:.2,[catholic]:.1}],
    ['XKX',{[islam]:.73,[orthodox]:.22}], ['CYP',{[orthodox]:.77,[islam]:.18}],
    ['LBN',{[catholic]:.35,[orthodox]:.13,[islam]:.43}], ['BTN SIKKIM',{[buddhism]:.69,[hindu]:.23}],
    ['KASHMIR',{[islam]:.72,[hindu]:.21,[buddhism]:.04}],
    ['PRK KOR',{[koreanRites]:.50,[buddhism]:.18,[protestant]:.06,[catholic]:.025}],
    ['VNM',{[vietnameseRites]:.55,[buddhism]:.40,'Confucian tradition':.20,[catholic]:.08}],
    ['HKG MAC SGP',{[chineseRites]:.54,[buddhism]:.21,[catholic]:.05}],
    ['MYS',{[islam]:.48,[chineseRites]:.27,[buddhism]:.08,[hindu]:.09}],
    ['BRN',{[islam]:.64,[chineseRites]:.15}], ['TWN',{[chineseRites]:.58,[buddhism]:.22,Daoism:.13,'Confucian tradition':.12}],
    ['POND GOA',{[hindu]:.63,[catholic]:.29,[islam]:.05}], ['MDV CCK',{[islam]:.94}],
    ['RYUKYU',{[ryukyuan]:.62,[buddhism]:.25}], ['TLS',{[islandRites]:.65,[catholic]:.23}],
    ['JAM BHS BRB BMU CYM TCA AIA VGB MSR KNA VCT ATG VIR',{[protestant]:.77,[catholic]:.08}],
    ['LCA DMA GRD GLP MTQ GUF MAF BLM ABW CUW SXM BLZ',{[catholic]:.72,[protestant]:.18}],
    ['TTO',{[catholic]:.32,[protestant]:.32,[hindu]:.25,[islam]:.06}],
    ['GUY',{[protestant]:.44,[hindu]:.32,[catholic]:.09,[islam]:.07}],
    ['SUR',{[protestant]:.28,[hindu]:.21,[catholic]:.17,[islam]:.18}],
    ['MUS',{[hindu]:.48,[catholic]:.30,[islam]:.16}], ['SYC REU CPV STP',{[catholic]:.83}],
    ['FJI',{[protestant]:.45,[hindu]:.37,[catholic]:.08,[islam]:.07}],
    ['WSM ASM TON TUV COK NIU TKL NRU NFK PCN',{[protestant]:.81,[catholic]:.12}],
    ['GUM MNP WLF SPM GIB MLT',{[catholic]:.88}], ['FSM KIR PLW PYF',{[catholic]:.43,[protestant]:.44}],
    ['MHL FLK SHN IMN JEY GGY',{[protestant]:.82}],
    ['NSV',{[protestant]:.27,[orthodox]:.09}], ['IOT',{[catholic]:.78}],
    ['CXR',{[chineseRites]:.50,[buddhism]:.17,[islam]:.16}], ['NLY',{[catholic]:.73,[protestant]:.19}], ['NCL',{[catholic]:.58,[protestant]:.26}],
    ['SLB VUT',{[protestant]:.48,[pacificRites]:.31,[catholic]:.16}],
    ['PNG WESTPAPUA',{[pacificRites]:.66,[protestant]:.18,[catholic]:.13}],
    ['HAWAII',{[buddhism]:.26,[protestant]:.27,[catholic]:.30}], ['CANAL',{[protestant]:.46,[catholic]:.36}],
    ['SAH RIF IFNI MRT COM MYT DJI',{[islam]:.91}], ['GMB SEN GIN NER MLI',{[islam]:.77,[african]:.19}],
    ['GNB',{[african]:.58,[islam]:.35,[catholic]:.04}], ['SLE',{[islam]:.43,[african]:.47,[protestant]:.06}],
    ['BFA CIV BEN TGO',{[african]:.60,[islam]:.24,[catholic]:.10,[protestant]:.04}],
    ['GHA',{[african]:.50,[protestant]:.27,[catholic]:.10,[islam]:.12}],
    ['LBR',{[african]:.60,[islam]:.18,[protestant]:.17}],
    ['CAF GAB COG CAMFR CAMUK',{[african]:.49,[catholic]:.30,[protestant]:.15}],
    ['COD AGO',{[african]:.50,[catholic]:.34,[protestant]:.12}],
    ['GNQ',{[catholic]:.74,[african]:.19}], ['RWA BDI',{[catholic]:.43,[african]:.45,[protestant]:.08}],
    ['TZA KEN',{[african]:.50,[protestant]:.19,[catholic]:.15,[islam]:.12}],
    ['UGA',{[protestant]:.33,[catholic]:.33,[african]:.25,[islam]:.06}],
    ['MWI ZMB ZWE SWZ BWA',{[african]:.52,[protestant]:.29,[catholic]:.13}],
    ['LSO',{[catholic]:.42,[protestant]:.39,[african]:.17}], ['NAM ZAF',{[protestant]:.58,[african]:.26,[catholic]:.07}],
    ['MOZ',{[african]:.61,[islam]:.16,[catholic]:.16,[protestant]:.05}],
    ['MDG',{[african]:.57,[protestant]:.22,[catholic]:.18}], ['SSD',{[african]:.77,[catholic]:.10,[protestant]:.06}],
    ['SDN',{[islam]:.85,[african]:.10}], ['ERI',{[islam]:.48,'Ethiopian Orthodox Tewahedo Church':.44}],
    ['TCD',{[african]:.62,[islam]:.21,[catholic]:.10,[protestant]:.05}]
  ];
  // The Nigerian regional mix is anchored to the 1952–53 census. Other local
  // weights are estimates. On Chinese participation see Columbia's Living in the
  // Chinese Cosmos, "What is Popular Religion?"; on Soviet repression and worship
  // see the Library of Congress, Revelations from the Russian Archives.
  // Local variation within large census polygons. Use settlement geography,
  // independent of political policy and of an individual population's ancestry.
  function regionalWorship1950(key,lat,lon) {
    if (key === 'MAINCHINA') {
      const region = typeof HistoryModernPopulations !== 'undefined' ? HistoryModernPopulations.chinaRegion(lat,lon) : 0;
      if (region === 1) return {[islam]:.81,[chineseRites]:.06,[buddhism]:.04};
      const plateau = typeof HistoryModernPopulations !== 'undefined' ? HistoryModernPopulations.tibetanShare(lat,lon) : 0;
      const hui = .55*Math.exp(-(((lat-36.4)/2.2)**2 + ((lon-105.8)/2.2)**2));
      return {[chineseRites]:(.62-.49*plateau)*(1-hui),[buddhism]:.19+.57*plateau+(region === 2 ? .13 : 0),
        'Confucian tradition':.10*(1-plateau), Daoism:.08*(1-plateau),[islam]:.012+hui,[catholic]:.012,[protestant]:.006};
    }
    if (key === 'INDIA' && lat > 29 && lat < 32.5 && lon > 73.5 && lon < 77) {
      const sikh = .68*Math.exp(-(((lat-31.2)/1.65)**2 + ((lon-75.4)/1.8)**2));
      return {Sikhism:sikh,[hindu]:.92-sikh,[islam]:.05};
    }
    if (key === 'LKA' && lat > 8.8) return {[hindu]:.74,[catholic]:.13,[islam]:.07,[buddhism]:.04};
    if (key === 'EGY') return lat < 29 && lat > 26 ? {[islam]:.79,[coptic]:.17} : {[islam]:.89,[coptic]:.07};
    if (key === 'PRK' && lat > 38 && lat < 41 && lon < 127) return {[koreanRites]:.46,[protestant]:.15,[buddhism]:.12,[catholic]:.03};
    if (key === 'RUS') {
      const near = (y,x,dy,dx) => Math.exp(-(((lat-y)/dy)**2 + ((lon-x)/dx)**2));
      const muslim = Math.max(near(55,51,2.8,6),near(43,47,2,3));
      const buddhist = Math.max(near(51.8,107.5,2.4,5),near(51.5,94.5,1.8,3.5));
      const local = lon > 65 ? .35*Math.min(1,Math.max(0,(lat-52)/10)) : 0;
      return {[orthodox]:.38*(1-.8*Math.max(muslim,buddhist))*(1-2*local),
        [islam]:.65*muslim,[buddhism]:.56*buddhist,[siberian]:local};
    }
    if (key === 'EST' || key === 'LVA') {
      if (key === 'LVA' && lon > 26 && lat < 57) return {[catholic]:.49,[orthodox]:.16,[protestant]:.16};
      return {[protestant]:.60,[orthodox]:.14,[catholic]:key === 'LVA' ? .10 : .015};
    }
    if (key === 'LTU') return {[catholic]:.76,[orthodox]:.06,[jewish]:.01};
    if (key === 'KAZ' && lat > 50) return {[orthodox]:.40,[islam]:.26};
    if (key === 'GEO' && lat < 42 && lon < 42.5) return {[islam]:.53,[orthodox]:.29};
    if (key === 'MYS' && lon > 109) return {[islandRites]:.41,[islam]:.30,[protestant]:.15,[catholic]:.12,[chineseRites]:.10};
    if (key === 'EASTINDIES') {
      if (lat < -8 && lon > 119.8 && lon < 123.2) return {[catholic]:.57,[islandRites]:.26,[islam]:.12}; // Flores
      if (lat > 0.5 && lon > 123 && lon < 126) return {[protestant]:.68,[islam]:.19}; // Minahasa
      if (lat > 1.6 && lat < 3.1 && lon > 98.2 && lon < 99.6) return {[protestant]:.50,[islam]:.22,[islandRites]:.19}; // Toba
      if (lat > -3 && lat < 3 && lon > 111 && lon < 116) return {[islandRites]:.59,[islam]:.23,[catholic]:.09};
    }
    if (key === 'NGA') { // Nigeria 1952–53 regional census; denominational split estimated.
      if (lat >= 9) return {[islam]:.73,[african]:.24,[protestant]:.02,[catholic]:.01};
      return lon < 6.5 ? {[islam]:.33,[protestant]:.27,[catholic]:.10,[african]:.30}
        : {[african]:.49,[catholic]:.28,[protestant]:.22,[islam]:.01};
    }
    if ((key === 'TCD' && lat > 12) || (['CAMFR','CAMUK'].includes(key) && lat > 9))
      return {[islam]:.74,[african]:.23};
    if ((key === 'KEN' || key === 'TZA') && lon > (key === 'KEN' ? 39 : 38.5))
      return {[islam]:.62,[african]:.23,[protestant]:.07,[catholic]:.06};
    if (key === 'ERI' && lat > 14 && lon > 38 && lon < 39.5) return {'Ethiopian Orthodox Tewahedo Church':.72,[islam]:.20};
    return null;
  }
  // June 1950. These are government arrangements; worship is seeded district by district.
  // PRC Common Program (1949), art. 5; GDR constitution (1949), art. 41;
  // Polish government–Episcopate agreement (14 April 1950); Czechoslovak Act 218/1949.
  const establishedFaith1950 = {
    'Protestant churches':'Denmark|Sweden|Norway|Iceland|United Kingdom',
    'Catholic Church':'Italy|Spain|Vatican City|Costa Rica|Paraguay|Bolivia|Monaco|Andorra|Liechtenstein',
    'Orthodox Church':'Greece',
    'Ethiopian Orthodox Tewahedo Church':'Ethiopia',
    'Islam':'Saudi Arabia|Muscat and Oman|Iran|Afghanistan|Egypt|Jordan|Yemen|Iraq|Cyrenaica',
    'Hinduism':'Nepal',
    'Buddhism':'Tibet|Bhutan|Sikkim'
  };
  const religionPolicy1950 = {
    pluralist:'Burma|Thailand|Indonesia|Pakistan|Ceylon|Canada|Netherlands|Belgium|Israel|Republic of China|Ireland|Argentina|Peru|Colombia|Venezuela|Syria|Switzerland|Austria|Finland|West Germany|Luxembourg|Lebanon|Haiti|Dominican Republic|Panama|Saar Protectorate|West Berlin|New Hebrides|San Marino',
    secular:"Philippines|India|United States|France|Turkey|Japan|Mexico|Brazil|Uruguay|Australia|New Zealand|Guatemala|Cuba|Ecuador|Chile|Liberia|Union of South Africa|Portugal|East Germany|Yugoslavia|South Korea|People's Republic of China|Honduras|El Salvador|Nicaragua|Free Territory of Trieste",
    supervised:'Poland|Albania|Bulgaria|Hungary|Czechoslovakia|Romania|North Korea',
    atheist:'Soviet Union|Mongolia'
  };
  const historicalPolicyNotes = {
    "People's Republic of China": "The Communist Party governed under the 1949 Common Program, which guaranteed freedom of religious belief.",
    "Soviet Union": "The state promoted atheism and permitted worship through registered religious bodies.",
    "Poland": "The April 1950 agreement retained religious instruction in schools and required the bishops to respect state authority.",
    "East Germany": "The 1949 constitution guaranteed religious practice and ruled out a state church.",
    "Czechoslovakia": "Under the 1949 law, clergy needed government consent to serve.",
    "Yugoslavia": "The 1946 constitution separated church and state. Clergy faced persecution in practice.",
    "Albania": "Religious communities operated under a 1949 decree requiring state approval of their statutes."
  };
  function seedModernFaiths(ST, W, H, st) {
    const faiths = new Map();
    for (const spec of H.faiths) {
      const home = st(spec.st);
      if (home || spec.mode === 'customary') faiths.set(spec.n, ST.faiths.historicalCommunity(home,spec,spec.holy ? cellAt(W,...spec.holy) : -1));
    }
    const areas = new Map();
    for (const [name,share,keys] of worship1950) for (const key of keys.split(' ')) {
      if (!areas.has(key)) areas.set(key,[]);
      areas.get(key).push([name,share]);
    }
    for (const [keys,shares] of districtWorship1950) for (const key of keys.split(' '))
      areas.set(key,Object.entries(shares));
    for (const c of W.landIdx) {
      const lat = W.lat[c], lon = W.lon[c], key = H.areaAt?.(lat,lon);
      const regional = regionalWorship1950(key,lat,lon);
      let row = regional ? Object.entries(regional) : areas.get(key);
      if (key === 'DZA' && lat > 34) row = [['Islam',.85],['Catholic Church',.10],['Judaism',.015]];
      if (key === 'ETH') row = lon > 42 || (lat < 9 && lon > 39)
        ? [['Islam',.76],['Ethiopian Orthodox Tewahedo Church',.09]]
        : [['Ethiopian Orthodox Tewahedo Church',lat > 8 ? .78 : .32],['Islam',.16]];
      if (key === 'PHL' && lat < 8 && lon < 125) row = [['Islam',.65],['Catholic Church',.28]];
      if (key === 'THA' && lat < 7 && lon > 100) row = [['Islam',.72],['Buddhism',.22]];
      if (key === 'EASTINDIES' && lat < -8 && lon >= 114.5 && lon < 116) row = [['Hinduism',.88],['Islam',.08]];
      for (const [name,share] of row || []) {
        const f = faiths.get(name);
        if (f && share >= .005) ST.faiths.addPresence(c,f,share);
      }
    }
    for (const [faith,names] of Object.entries(establishedFaith1950)) for (const name of names.split('|')) {
      const P = st(name);
      if (P) ST.faiths.setReligiousPolicy(P,'established',faiths.get(faith).id);
    }
    for (const [policy,names] of Object.entries(religionPolicy1950)) for (const name of names.split('|')) {
      const P = st(name);
      if (P) {
        ST.faiths.setReligiousPolicy(P,policy);
        if (historicalPolicyNotes[name]) P.policy.faithPolicyNote = historicalPolicyNotes[name];
      }
    }
  }

  // 1950 demography by people (UN World Population Prospects 2022, 1950–55: births per woman, life expectancy at birth), population-
  // weighted where a people spans several countries
  const DEMO5 = { westeu: [2.4, 67], nordic: [2.4, 71], easteu: [3.0, 62], russians: [2.9, 58], sibeu: [4.5, 52], turks: [6.4, 42], nafr: [6.8, 42], egypt: [6.6, 42],
    southasia: [5.9, 36], chinese: [5.8, 44], tibet: [5.5, 40], koreans: [5.6, 37], japanese: [3.6, 60], mainsea: [6.0, 41], islsea: [5.7, 40], oceania: [6.0, 40],
    polynesia: [3.6, 69], aus: [3.2, 69], westafr: [6.4, 35], centafr: [6.0, 37], eastafr: [6.8, 37], southafr: [6.2, 43], madagascar: [6.5, 38], northam: [3.1, 68],
    arcam: [6.0, 45], mexicans: [6.7, 47], carib: [5.5, 50], andeans: [6.5, 45], brazil: [6.1, 48], rioplata: [3.4, 61] };
  // a state's 1950 public health and farming, partly built (level 0–1): antibiotics, DDT and mass vaccination (vaccines), Haber–
  // Bosch nitrogen (fertiliser), hybrid maize (breeding, the US Corn Belt from the 1930s), pumped irrigation (pumps)
  const INST5 = { 'United States': { vaccines: 0.65, fertiliser: 0.65, breeding: 0.35, pumps: 0.3 }, 'Soviet Union': { vaccines: 0.5, fertiliser: 0.2, pumps: 0.15 }, 'Japan': { vaccines: 0.5, fertiliser: 0.5 },
    'United Kingdom': { vaccines: 0.6, fertiliser: 0.4 }, 'West Germany': { vaccines: 0.55, fertiliser: 0.45 }, 'France': { vaccines: 0.5, fertiliser: 0.3 }, 'Netherlands': { vaccines: 0.6, fertiliser: 0.5 },
    'India': { vaccines: 0.15, pumps: 0.1 }, "People's Republic of China": { vaccines: 0.1 }, 'Ceylon': { vaccines: 0.4 }, 'Egypt': { vaccines: 0.2, pumps: 0.2 }, 'Mexico': { vaccines: 0.25 }, 'Brazil': { vaccines: 0.2 } };
  // founding years (CE; negative BCE): a state's age counts from its real founding, not from the start
  const FOUNDED = { 'Judaea': -37, 'Roman Empire': -27, 'Parthian Empire': -247, 'Han dynasty': -202, 'Xiongnu': -209, 'Yuezhi': -130, 'Indo-Scythia': -85, 'Magadha': -600, 'Satavahana dynasty': -230,
    'Chola': -300, 'Pandya': -300, 'Anuradhapura': -377, 'Armenia': -190, 'Bosporan Kingdom': -438, 'Nabataean Kingdom': -168, 'Mauretania': -25, 'Kush': -1070, 'Aksum': -100,
    'Himyar': -110, 'Goguryeo': -37, 'Dacia': -82, 'Teotihuacan': -100, 'Monte Albán': -500, 'El Mirador': -600,
    'United States': 1776, 'Canada': 1867, 'Mexico': 1821, 'Guatemala': 1821, 'Cuba': 1902, 'Colombia': 1810, 'Venezuela': 1811, 'Peru': 1821, 'Ecuador': 1830, 'Bolivia': 1825, 'Brazil': 1822,
    'Paraguay': 1811, 'Uruguay': 1825, 'Argentina': 1816, 'Chile': 1818, 'United Kingdom': 1707, 'Ireland': 1922, 'France': 987, 'Spain': 1479, 'Portugal': 1139, 'Belgium': 1830, 'Netherlands': 1581,
    'West Germany': 1949, 'East Germany': 1949, 'Switzerland': 1291, 'Austria': 1945, 'Italy': 1861, 'Denmark': 936, 'Norway': 1905, 'Sweden': 1523, 'Finland': 1917, 'Poland': 1918, 'Czechoslovakia': 1918,
    'Hungary': 1000, 'Romania': 1859, 'Bulgaria': 1878, 'Yugoslavia': 1918, 'Albania': 1912, 'Greece': 1830, 'Soviet Union': 1922, 'Turkey': 1923, 'Syria': 1946, 'Israel': 1948, 'Jordan': 1946, 'Iraq': 1932,
    'Iran': 1501, 'Saudi Arabia': 1932, 'Yemen': 1918, 'Egypt': 1922, 'Ethiopia': 1270, 'Liberia': 1847, 'Union of South Africa': 1910, 'Afghanistan': 1747, 'Pakistan': 1947, 'India': 1947, 'Ceylon': 1948,
    'Nepal': 1768, 'Burma': 1948, 'Thailand': 1782, "People's Republic of China": 1949, 'Republic of China': 1912, 'Mongolia': 1921, 'North Korea': 1948, 'South Korea': 1948, 'Japan': 1868,
    'Philippines': 1946, 'Indonesia': 1945, 'Australia': 1901, 'New Zealand': 1907 };

  const START = {
    '1ce': { t: 2025, peoples: P1, states: S1, trade: TRADE1, faiths: FAITH1, clear: 0.85, intro: 'The year 1 CE. Augustus rules Rome, the Han census counts 58 million subjects, and Parthia holds the road between them. Some {pop} people live on Earth; New Zealand, Hawaiʻi and Iceland have yet to see a human footprint, and Madagascar has yet to be settled.' },
    /* the 1950 world is the one of 25 June 1950, the outbreak of the Korean War (history-modern-atlas.js), so the clock opens in
       June: 2026 − (1950 + 5/12). The monthly clock reaches the first whole year, 1951 (t = 75), after seven months. */
    '1950': { t: 907 / 12, peoples: P5, states: S5, blocs: BLOCS5, faiths: FAITH5, clear: 0.95, carbon: { burnt: 63, c1: 24, c2: 8, warm: 0.3, slr: 0.05 }, intro: 'The year 1950. {pop} people; the United States and the Soviet Union hold the bomb, NATO faces the Soviet bloc, and Britain, France, Belgium and Portugal still rule much of Africa and Asia.' },
  };

  if (typeof HistoryAncientAtlas !== 'undefined') HistoryAncientAtlas.configure(START['1ce']);
  if (typeof HistoryModernAtlas !== 'undefined') HistoryModernAtlas.configure(START['1950']);

  if (typeof HistoryModernPopulations !== 'undefined') HistoryModernPopulations.configure(START['1950']);
  if (typeof HistoryDiaspora !== 'undefined') HistoryDiaspora.configure(START['1950'], DEMO5);

  // ---------------- scenarios for Sim (registered into SCENARIOS) ----------------
  function scenarios(W) {
    const out = {};
    for (const id in START) {
      const H = START[id];
      const tr = typeof T !== 'undefined' ? T : (x => x);
      /* 1 CE: every people's range grows out from its own core until it meets its neighbours, so homelands end in wandering seams,
         not along the boxes' meridians and parallels, and no habitable land between two boxes is left empty. A people split from a
         larger one (js/history-ancient-atlas.js) keeps its home against its parent and any broad people whose box holds its centre
         (s.not, with a wandering edge). 1950 keeps its tight country boxes. */
      const overlap = (a, b) => Math.max(0, Math.min(a[1], b[1]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[2], b[2]));
      const holds = (b, [lat, lon]) => lat >= b[0] && lat <= b[1] && lon >= b[2] && lon <= b[3];
      const homes = p => id !== '1ce' ? undefined : H.peoples.filter(q => q.parent && q !== p && overlap(p.box, q.box) > 0 && (q.parent === p.id || holds(p.box, q.c))).map(q => q.box);
      out[id] = { t: H.t, social: 'monogamy', hist: id, intro: tr(H.intro), D: [],
        lineages: [{ name: 'H. sapiens', common: 'Modern humans', rank: 4, seeds: H.peoples.map(p => {
          const not = homes(p);
          return { r: W.regionOf(p.c[0], p.c[1]), box: p.box, c: p.c, margin: id === '1ce' ? p.margin ?? 7 : 2, point: id === '1ce' || undefined, anyRegion: id === '1ce' || undefined, not: not && not.length ? not : undefined, tr: p.tr, techs: p.t, hist: p.id };
        }) }] };
    }
    return out;
  }

  // ---------------- applying a start after Sim.init has seeded the peoples ----------------
  const inBox = (W, c, b) => W.lat[c] >= b[0] && W.lat[c] <= b[1] && W.lon[c] >= b[2] && W.lon[c] <= b[3];
  const boxesOf = b => Array.isArray(b[0]) ? b : [b]; // a part is one box or several
  function nearestCell(W, lat, lon, cells, accept) {
    let best = -1, distance = Infinity;
    const k = Math.cos(lat * Math.PI / 180);
    for (const c of cells) {
      const dx = ((W.lon[c] - lon + 540) % 360) - 180;
      const d = (W.lat[c] - lat) ** 2 + (dx * k) ** 2;
      if (d < distance && (!accept || accept(c))) { distance = d; best = c; }
    }
    return best;
  }
  const cellAt = (W, lat, lon) => nearestCell(W, lat, lon, W.landIdx);
  function seedClassicalFaiths(ST, W, legacy = false) {
    const realms = new Map(ST.alive().map(P => [P.histId, P]));
    for (const spec of FAITH1) {
      const P = realms.get(spec.st);
      if (!P) continue;
      const holy = spec.n === 'Judaism' && !legacy ? P.cap : cellAt(W, ...spec.holy);
      const sites = (spec.sites || []).map(([lat, lon, share]) => [cellAt(W, lat, lon), share]);
      const home = spec.peoples ? Array.from(W.landIdx).filter(c => spec.peoples.includes(Sim.deme(ST.fields.dom[c])?.histId)) : P.cl;
      ST.faiths.seedWorship(P, spec, holy, sites, home, (spec.patrons || []).map(n => realms.get(n)).filter(Boolean), legacy);
    }
  }
  function inRing(lat, lon, ring) {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [y, x] = ring[i], [py, px] = ring[j];
      if ((y > lat) !== (py > lat) && lon < (px - x) * (lat - y) / (py - y) + x) inside = !inside;
    }
    return inside;
  }
  // Rasterise territory once. Census districts sit inside these borders and never draw them.
  function territories(H, id, W) {
    const names = new Array(W.N), land = new Map(H.states.map(s => [s.n, []]));
    for (const c of W.landIdx) {
      const lat = W.lat[c], lon = W.lon[c];
      const name = H.ownerAt ? H.ownerAt(lat, lon) : H.states.find(s =>
        s.rings ? s.rings.some((r, i) => (!s.parts[i] || inBox(W, c, s.parts[i])) && inRing(lat, lon, r)) : id === '1ce'
          ? s.parts.some(b => inBox(W, c, b))
          : s.parts.some(([b]) => boxesOf(b).some(box => inBox(W, c, box))))?.n;
      if (land.has(name)) { names[c] = name; land.get(name).push(c); }
    }
    if (id === '1ce') {
      // A sub-degree capital district can fall between four cell centres. Reserve
      // the nearest habitable seat for each represented realm before assigning
      // small neighbours, so no capital can erase another one at this scale.
      const reserved = new Set();
      for (const s of H.states) {
        const c = nearestCell(W, ...s.cap.slice(0, 2), land.get(s.n), c => W.kBase[c] > 0);
        if (c >= 0) reserved.add(c);
      }
      for (const s of H.states) {
        if (land.get(s.n).some(c => W.kBase[c] > 0)) continue;
        const [lat, lon] = s.cap;
        const c = nearestCell(W, lat, lon, W.landIdx, c => !reserved.has(c) && W.kBase[c] > 0);
        if (c < 0 || W.gcDist(lat, lon, W.lat[c], W.lon[c]) > 130) continue;
        const prior = land.get(names[c]);
        if (prior) prior.splice(prior.indexOf(c), 1);
        names[c] = s.n; land.get(s.n).push(c); reserved.add(c);
      }
    }
    return { names, land };
  }
  function districtFor(W, c, parts) {
    if (parts.length === 1) return 0;
    let which = 0, distance = Infinity;
    for (let i = 0; i < parts.length; i++) for (const [s, n, w, e] of boxesOf(parts[i].b)) {
      const dy = Math.max(0, s - W.lat[c], W.lat[c] - n);
      const dx = Math.max(0, w - W.lon[c], W.lon[c] - e) * W.cosLat[c];
      const d = dy * dy + dx * dx;
      if (d === 0) return i;
      if (d < distance) { distance = d; which = i; }
    }
    return which;
  }
  function historicalPlace(S, d, c, place, type, P, T) {
    const [lat, lon, name] = place;
    const p = { type, name: T(name), lat, lon, c, t: S.t, historical: true, deme: d.id, lineage: d.lineage, ruined: false };
    // its own history: the year it was founded (js/history-town-founding.js), or, where none is known, a town already standing
    const yr = typeof HistoryTownFounding !== 'undefined' ? HistoryTownFounding[name] : undefined;
    if (Number.isFinite(yr) && 2026 - yr - (yr < 0 ? 1 : 0) >= S.t) { p.t = 2026 - yr - (yr < 0 ? 1 : 0); p.founded = yr; } else p.preStart = true;
    if (place[4] != null) p.rank = place[4];
    if (P) p.polity = P.id;
    S.places.push(p); S.emit('place', p);
    return p;
  }
  // Set the observed opening life expectancy and fertility in the same life table used during play.
  function seedDemo(S, d, tfr, e0) {
    S.demoTick(d, 10); const D = d.demo; if (!D) return;
    // Survival does not depend on birth spacing. Fit it first, then fit the birth interval to observed family size.
    const fit = (field, target, max, increasing, read) => {
      let lo = 0, hi = max;
      for (let i = 0; i < 14; i++) {
        D[field] = (lo + hi) / 2;
        d._lt = null;
        if ((read(S.lifeCached(d)) < target) === increasing) lo = D[field]; else hi = D[field];
      }
    };
    fit('h', e0, 1, true, life => life.e0);
    D.hl = D.h;
    fit('fe', tfr, 1.25, false, life => life.births);
    D.f = Math.min(1, D.fe);
    // The fitted life table already includes mortality under the starting density and living conditions.
    D.censusCrowd = Math.min(0.85, D.crowd);
    D.rr = Math.max(-0.005, Math.min(0.03, (tfr - 2.1) * 0.006));
    D.n0 = d.total; D.acc = 0; d.kDirty = true;
  }
  function apply(id, S, W, Bio, ancestrySources) {
    const H = START[id], ST = typeof States !== 'undefined' ? States : null; if (!H) return;
    const T = (typeof window !== 'undefined' && window.T) || (s => s);
    const byId = new Map(H.peoples.map(p => [p.id, p]));
    const A = S.alive().filter(d => byId.has(d.histId));
    const demes = new Map(A.map(d => [d.histId, d]));
    const atlas = territories(H, id, W);
    const mixed = new Map();
    // The ordinary settlement pass spreads overland. Add historically occupied islands and
    // provincial populations, including speakers whose rulers come from another language area.
    for (const c of W.landIdx) {
      if (!(W.kBase[c] > 0)) continue;
      // the people the seeding settled here, and the one the atlas places here ('*' in a mix: the people of the place, beside settlers)
      let seeded = null;
      for (const d of A) if (d.dens[c] > (seeded ? seeded.dens[c] : 0)) seeded = d;
      const local = () => (H.peopleAt && demes.get(H.peopleAt(W.lat[c], W.lon[c], atlas.names[c], seeded?.histId))) || seeded;
      const mix = H.mixAt?.(W, c, atlas.names[c]);
      if (mix) {
        if (mix['*'] != null) {
          const here = local(), share = mix['*'];
          delete mix['*'];
          if (here) mix[here.histId] = (mix[here.histId] || 0) + share;
        }
        const entries = Object.entries(mix).filter(([id, v]) => demes.has(id) && v > 0);
        const weight = entries.reduce((sum, [, v]) => sum + v, 0);
        if (weight) {
          for (const d of A) { d.dens[c] = 0; d.res[c] = 0; }
          const shares = entries.map(([id, v]) => [demes.get(id), v / weight]);
          for (const [d, share] of shares) { d.dens[c] = share; d.res[c] = 1; }
          mixed.set(c, shares);
          continue;
        }
      }
      const preferred = H.peopleAt && demes.get(H.peopleAt(W.lat[c], W.lon[c], atlas.names[c], seeded?.histId));
      if (preferred) {
        for (const d of A) if (d !== preferred) { d.dens[c] = 0; d.res[c] = 0; }
        preferred.dens[c] = Math.max(1, preferred.dens[c]); preferred.res[c] = 1;
      } else if (!seeded && id !== '1ce') {
        const p = H.peoples.find(p => inBox(W, c, p.box));
        const d = p && demes.get(p.id);
        if (d) { d.dens[c] = 1; d.res[c] = 1; }
      }
    }
    if (id === '1ce') {
      // Habitable land the ranges did not reach goes to the nearest people overland (never across the sea, so the islands no one
      // had reached stay empty). Distance is walked over a rough terrain of smooth noise, so two peoples filling the same gap
      // meet along a wandering seam, not a straight line.
      const who = new Map(), hk = [], hc = [];
      const push = (k, c) => { let n = hk.length; hk.push(k); hc.push(c); while (n > 0) { const u = (n - 1) >> 1; if (hk[u] <= hk[n]) break; [hk[u], hk[n]] = [hk[n], hk[u]]; [hc[u], hc[n]] = [hc[n], hc[u]]; n = u; } };
      const pop = () => { const r = [hk[0], hc[0]], k = hk.pop(), c = hc.pop(); if (hk.length) { hk[0] = k; hc[0] = c; let n = 0;
        for (;;) { const l = 2 * n + 1, rr = l + 1; let m = n; if (l < hk.length && hk[l] < hk[m]) m = l; if (rr < hk.length && hk[rr] < hk[m]) m = rr; if (m === n) break;
          [hk[m], hk[n]] = [hk[n], hk[m]]; [hc[m], hc[n]] = [hc[n], hc[m]]; n = m; } } return r; };
      const hash = (x, y) => { let h = Math.imul(x * 374761393 + y * 668265263, 1274126177); h ^= h >>> 13; h = Math.imul(h, 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
      const vn = (lat, lon, sc) => { const x = lon / sc, y = lat / sc, ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
        const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), e = hash(ix + 1, iy + 1); return a + (b - a) * sx + (c - a) * sy + (a - b - c + e) * sx * sy; };
      // each people walks its own terrain (offset by its index), so where two meet the seam bends both ways
      const rough = (lat, lon, i) => { const e = 0.45 * vn(lat + i * 37.1, lon + i * 91.7, 6) + 0.55 * vn(lat + i * 11.3, lon - i * 23.9, 2); return 0.1 + 2.4 * e * e; };
      const index = new Map(A.map((d, i) => [d, i]));
      const cost = new Map(), settled = new Set();
      for (const c of W.landIdx) {
        if (!(W.kBase[c] > 0)) continue;
        let best = null;
        for (const d of A) if (d.dens[c] > (best ? best.dens[c] : 0)) best = d;
        if (best) { who.set(c, best); cost.set(c, 0); settled.add(c); push(0, c); }
      }
      while (hk.length) {
        const [k, c] = pop();
        if (k > cost.get(c)) continue;
        const d = who.get(c);
        for (let m = 0; m < 8; m++) {
          const j = W.nb[c * 8 + m]; if (j < 0) break;
          if (!(W.kBase[j] > 0) || !(d.K[j] > 0)) continue;
          if (settled.has(j)) continue; // settled land keeps its people
          const step = Math.hypot(W.lat[j] - W.lat[c], (((W.lon[j] - W.lon[c] + 540) % 360) - 180) * W.cosLat[c]) * rough(W.lat[j], W.lon[j], index.get(d));
          if (k + step >= (cost.get(j) ?? Infinity)) continue;
          cost.set(j, k + step); who.set(j, d); push(k + step, j);
        }
      }
      for (const [c, d] of who) if (!(d.dens[c] > 0)) { d.dens[c] = 1; d.res[c] = 1; }
    }
    // 1. peoples: names, skills and their ages, crops and herds, alleles, beliefs, knowledge
    A.forEach(d => {
      const p = byId.get(d.histId);
      let first = W.GH, last = -1;
      for (const c of W.landIdx) if (d.dens[c] > 0) {
        const row = Math.floor(c / W.GW);
        first = Math.min(first, row); last = Math.max(last, row);
      }
      if (last >= 0) { d.r0 = Math.max(0, first - 2); d.r1 = Math.min(W.GH - 1, last + 2); }
      if (p.historicalAncestry) d.historicalAncestry = p.historicalAncestry;
      if (typeof HistoryIdentity !== 'undefined') HistoryIdentity.people(d, p, id);
      d.customName = T(p.n); d.name = d.label = d.customName;
      d.techs = new S.Culture(p.t); d.techT = {};
      const age = k => k === 'industry' ? (id === '1950' ? 120 : 0) : k === 'iron' && id === '1ce' ? 1000 /* ~1100 BCE in the Levant, ~600 BCE in China: gunpowder waits on it */ : ['agriculture', 'cultivation', 'pastoralism'].includes(k) ? 6000 : ['states', 'writing', 'protocities', 'religion', 'metallurgy'].includes(k) ? 3000 : 1500;
      for (const k of p.t) d.techT[k] = S.t + age(k);
      d.dom = new Set(p.d); d.domLv = {}; for (const k of p.d) if (k.startsWith('c:')) d.domLv[k] = 1; d.domVer = (d.domVer || 0) + 1;
      for (const k in p.al || {}) d.alleles[k] = p.al[k];
      if (typeof HistoryAncestry !== 'undefined') HistoryAncestry.seed(d, p, id, S, ancestrySources);
      if (p.b) d.belief = p.b;
      d.know = id === '1950' ? (p.t.includes('electricity') ? 700 : p.t.includes('industry') ? 300 : 60) : (p.t.includes('writing') ? 70 : 10); // 1 CE literate peoples: raised in step 10
      d.m = null; d.kDirty = true; S.computeK(d);
    });
    // 2. fields cleared and pastured where peoples farm (old farmland is open, not forest)
    {
      // Sub-cell farmland missed by the climate and river raster. Bounds and
      // farmable fractions approximate the local landscape, independent of ownership.
      // Cyrenaica Coastal Survey (10.1007/s11457-022-09336-1), Nazca River
      // alluvium (Geosciences 14, 323), Formative Titicaca farming (10.1111/aman.12066).
      const farmland = id === '1ce' ? [
        ['rainfed', 32, 32.9, 20.25, 22.75, 0.5],             // Jebel Akhdar and al-Marj
        ['valley', -14.85, -14.45, -75.55, -74.9, 0.20],     // irrigable Nasca valley floors
        ['plateau', -15.65, -14.75, -70.75, -70.05, 0.35],   // northern Titicaca basin plains
      ] : [];
      // Barley-growing valley floors below the raster's mean elevation.
      // Upper Sutlej archaeobotany (Tang et al. 2025); the central Tibetan
      // three-river farming belt (ACIAR LPS/2006/119). Fractions are estimates.
      farmland.push(
        ['barley', 31.05, 31.9, 79.15, 81.15, 0.07],
        ['barley', 29.0, 29.65, 86.4, 94.4, 0.065],
        ['barley', 29.65, 30.05, 90.8, 92.0, 0.09],
        ['barley', 28.8, 29.0, 89.0, 89.8, 0.08],
      );
      const height = 180 / W.GH, width = 360 / W.GW;
      S.histFields = {};
      for (const [kind, south, north, west, east, fraction] of farmland) for (const c of W.landIdx) {
        const dy = Math.min(W.lat[c] + height / 2, north) - Math.max(W.lat[c] - height / 2, south);
        const dx = Math.min(W.lon[c] + width / 2, east) - Math.max(W.lon[c] - width / 2, west);
        if (dx > 0 && dy > 0) S.histFields[c] = { kind, fraction: fraction * dx * dy / (width * height) };
      }
      // Seasonal yak and sheep range on the Tibetan plateau; horse and
      // ruminant pasture in the Hailar basin. Densities are people per km²
      // of usable grazing, before climate, herd suitability and husbandry.
      for (const c of W.landIdx) {
        const lat = W.lat[c], lon = W.lon[c], el = W.elev[c];
        const tibet = lat >= 29 && lat < 35.5 && lon >= 78.5 && lon < 95 && el >= 3600 && el < 5500;
        const hailar = id === '1ce' && lat >= 47 && lat < 51 && lon >= 118 && lon < 123.5 && el < 1700;
        if (tibet || hailar) (S.histFields[c] ||= {}).grazing = tibet ? 0.65 : 2;
      }
    }
    for (const d of A) {
      if (d.techs.level('agriculture') < 0.5) continue;
      for (const c of W.landIdx) if (d.dens[c] > 0) {
        S.clear[c] = Math.max(S.clear[c], H.clear);
        S.pasture[c] = Math.max(S.pasture[c], 0.5);
      }
    }
    for (const d of A) { d.kDirty = true; S.computeK(d); }
    // 3. densities fitted to each people's population (capped below capacity)
    const classical = id === '1ce';
    const sharedCapacity = ([c, shares]) => 1 / shares.reduce((sum, [d, w]) => sum + w / d.K[c], 0);
    for (const d of A) {
      const cells = W.landIdx.filter(c => d.dens[c] > 0);
      const k = cells.reduce((sum, c) => sum + d.K[c], 0);
      const fill = k > 0 ? Math.min(0.95, byId.get(d.histId).pop * 1e6 / k) : 0;
      for (const c of cells) d.dens[c] = fill * d.K[c];
    }
    if (classical) {
      for (const entry of mixed) {
        const [c, shares] = entry;
        const n = Math.min(0.95 * sharedCapacity(entry), shares.reduce((sum, [d]) => sum + d.dens[c], 0));
        for (const [d, w] of shares) d.dens[c] = w * n;
      }
      // A settlement box includes thin frontiers as well as old fields. Size its cleared land to the people already there.
      for (const c of W.landIdx) {
        let use = 0;
        for (const d of A) if (d.dens[c] > 0 && d.K[c] > 0) use += d.dens[c] / d.K[c];
        S.clear[c] *= Math.min(1, use / 0.8);
        S.pasture[c] *= Math.min(1, use / 0.8);
      }
    }
    for (const d of A) d.total = d.dens.reduce((a, v) => a + v, 0);
    if (!ST) return;
    // 4. states (the age of states began long before: the first states of Mesopotamia and Egypt, ~3100 BCE)
    ST.E.firstT = 5126;
    ST.census();
    const F = ST.fields, owner = c => { let b = null, bv = 0; for (const d of A) if (d.dens[c] > bv) { bv = d.dens[c]; b = d; } return b; };
    const made = new Map();
    for (const s of H.states) {
      const cells = atlas.land.get(s.n);
      // Both a capital and its simulation cell must belong to the same realm. Nearby
      // capitals and coastal ports retain their individual surveyed marker positions.
      const cap = nearestCell(W, s.cap[0], s.cap[1], cells, c => F.dom[c] > 0);
      if (cap < 0) continue;
      const R = S.deme(F.dom[cap]);
      const kind = s.k || (s.colonial ? 'empire' : 'kingdom');
      const P = ST.found({ cap, capName: T(s.cap[2]), deme: R.id, kind, base: T(s.base || s.n),
        pred: () => false, addPlace: false, why: 'history' });
      if (!P) continue;
      P.customName = T(s.n); P.name = P.customName; P.histId = s.n;
      if (s.color) {
        P.css = s.color;
        P.color = [1, 3, 5].map(i => parseInt(s.color.slice(i, i + 2), 16));
      }
      P.capName = T(s.cap[2]); P.seats[0].name = P.capName;
      historicalPlace(S, R, cap, s.cap, 'capital', P, T);
      const year = s.founded ?? FOUNDED[s.n];
      if (year != null) P.born = 2026 - year - (year < 0 ? 1 : 0); // the game clock of that year (no year 0)
      for (const c of cells) if (c !== cap) ST.claim(P, c);
      P.cl = cells; P.cells = cells.length;
      // found() initially sees only the reserved capital. The roster describes the full realm.
      P.kind = kind;
      const parts = id === '1950' && s.pop == null ? s.parts.map(([b, pop]) => ({ b, pop, cells: [] })) : [{ pop: s.pop, cells: [] }];
      for (const c of cells) {
        const district = H.districtAt?.(W.lat[c], W.lon[c], s.n) ?? districtFor(W, c, parts);
        (parts[district] || parts[0]).cells.push(c);
      }
      made.set(s.n, { P, s, parts });
    }
    // Enclaves below a cell's area (e.g. Vatican City inside Rome) still
    // have a visible seat at its real location, without transferring the tile.
    for (const s of H.states) if (!made.has(s.n)) {
      const [lat, lon] = s.cap;
      const c = nearestCell(W, lat, lon, W.landIdx, c => F.dom[c] > 0);
      if (c < 0 || W.gcDist(lat, lon, W.lat[c], W.lon[c]) > 150) continue;
      const place = historicalPlace(S, S.deme(F.dom[c]), c, s.cap, 'city', null, T);
      place.historicalSeat = T(s.n);
    }
    for (const town of H.towns || []) {
      const [lat, lon, name, state] = town;
      const P = made.get(state)?.P;
      if (P?.capName === T(name) || S.places.some(p => p.name === T(name) && p.lat === lat && p.lon === lon)) continue;
      // A small island or concession may share a simulation cell with another
      // administration. Keep the site at its surveyed coordinates on the map.
      let c = P && nearestCell(W, lat, lon, P.cl, c => F.dom[c] > 0);
      if (c == null || c < 0 || W.gcDist(lat, lon, W.lat[c], W.lon[c]) > 120)
        c = nearestCell(W, lat, lon, W.landIdx, c => F.dom[c] > 0);
      if (c >= 0 && W.gcDist(lat, lon, W.lat[c], W.lon[c]) < 200)
        historicalPlace(S, S.deme(F.dom[c]), c, town, 'city', P || ST.by(F.own[c]), T);
    }
    // 5. institutions, government, industry, arsenals
    const T9 = ['steam', 'railways', 'telegraph', 'schooling', 'nationalism', 'publichealth'], T10 = ['electricity', 'massmedia'];
    const CLASSIC = ['census', 'granaries', 'canals', 'lawcode', 'coinage', 'roads', 'standing', 'frontier', 'bureaucracy', 'governors', 'cadastre', 'printing', 'conscription', 'banking', 'gunpowder', 'harbours', 'embassies', 'iron'];
    for (const { P, s } of made.values()) {
      P.inst = {}; P.pursue = {};
      if (id === '1ce') { for (const k of s.inst || []) P.inst[k] = 1; P.legit = 0.65; P.bureau = s.inst && s.inst.includes('bureaucracy') ? 0.6 : 0.3; P.roads = s.inst && s.inst.includes('roads') ? 0.6 : 0.2; P.granary = 1.5; P.treasury = 1; }
      else {
        const dev = s.dev || 0;
        // productivity (states.js productivity()): the 1950 frontier (the US) at 1, the rest by development, so living standards
        // open ~12–15× apart between the US and India or China, as Maddison has them, rather than the ~7× industry alone gave
        P.ecA = (0.45 + 0.55 * dev * dev) * (s.reg === 'oneparty' && dev >= 0.6 ? 0.7 : 1); // planned industrial economies: heavy industry, less output per head (the Soviet Union ~0.3 of the US)
        for (const k of CLASSIC) P.inst[k] = Math.min(1, 0.5 + dev);
        for (const k of T9) if (dev >= 0.3) P.inst[k] = Math.min(1, 0.3 + dev);
        for (const k of T10) if (dev >= 0.6) P.inst[k] = Math.min(1, dev);
        if (s.war) P.inst.totalwar = 1;
        if (s.colonial) { P.inst.oceanships = 1; P.inst.companies = 0.8; P.inst.viceroys = 1; P.inst.colonies = 1; }
        if (dev >= 0.9 && (s.ind || 0) >= 0.5) { P.inst.vaccines = 0.4; P.inst.fertiliser = 0.3; }   // antibiotics and Haber–Bosch nitrogen in the industrial West
        else if (dev >= 0.4) P.inst.vaccines = 0.15;                                                   // penicillin and DDT campaigns (Ceylon 1946, WHO 1948)
        Object.assign(P.inst, INST5[s.n] || {});
        // what the world already knew in 1950, whatever its states yet ran: synthetic nitrogen and antibiotics (the Green Revolution
        // and the mass campaigns of the 1950s–70s are then built by each state as its conditions allow)
        if (dev >= 0.3) {
          const rulers = S.deme(P.deme);
          const known = ['fertiliser', 'vaccines', 'pumps'];
          if (dev >= 0.6) known.push('breeding');
          for (const k of known) if (rulers && rulers.techs.level(k) < 0.5) {
            rulers.techs.lv[k] = 1;
            rulers.techT[k] = S.t + (k === 'fertiliser' ? 37 : 20);
          }
        }
        if (s.unMember !== false && !NON_UN.has(s.n)) P.inst.intlorder = 0.6;
        P.mInd = s.ind || 0; P.legit = 0.6; P.bureau = 0.4 + 0.5 * dev; P.roads = 0.3 + 0.6 * dev; P.granary = 1.5; P.treasury = 1.5;
        if (s.reg) { if (ST && ST.leanArmy) ST.leanArmy(P, null, s.reg); P.mReg = s.reg; P.mRegT = S.t + 10; P.government = s.reg; P.govSince = S.t + 10; P.inst.nationalism = Math.max(P.inst.nationalism || 0, 0.8); }
        if (s.nukes) { P.inst.nuclear = 1; P.mNuke = 2026 - s.nukeYr; P.nukes = s.nukes; }
      }
      if (s.gov && !s.reg) { P.government = s.gov; P.govSince = S.t + 200; }
      if (typeof HistoryIdentity !== 'undefined') HistoryIdentity.state(P, s, id);
      if (typeof HistoryAnnals !== 'undefined') HistoryAnnals.seed(P, s, id, S, ST);
      const R = S.deme(P.deme); if (R) for (const k in P.inst) if (R.techs.level(k) < 0.5) { R.techs.lv[k] = 1; R.techT[k] = S.t + 50; } // the rulers know what their state runs
    }
    // 6. a first pass so legibility, capacity under government and the state fields settle; then each state's land fitted to its population
    // long-established states: their provinces are surveyed and taxed (legibility), and they are stable at the start
    for (const { P, s } of made.values()) {
      const lg = id === '1950' ? 0.35 + 0.55 * (s.dev || 0) : (P.kind === 'empire' ? 0.55 : P.kind === 'nomad' ? 0.15 : 0.45);
      for (const c of P.cl) F.leg[c] = lg;
      P.legit = Math.max(P.legit, 0.7); P.cohesion = 0.8; P.asab = 0.55; P.shock = 0; P.stress = 0;
    }
    for (let i = 0; i < 3; i++) ST.settle(10);
    for (const d of A) { d.kDirty = true; S.computeK(d); }
    const districts = [];
    // A one-degree grid averages floodplains and irrigated cropland with the surrounding hills or desert.
    // Infer the missing cultivated yield from each district's census. Apply it to farming alone, in place,
    // so changes of government, climate, technology and land use still affect the harvest.
    const groupCapacity = () => {
      const totals = new Map(A.map(d => [d, 0]));
      for (const entry of mixed) {
        const k = sharedCapacity(entry);
        for (const [d, w] of entry[1]) totals.set(d, totals.get(d) + k * w);
      }
      return totals;
    };
    S.histFarmYield = new Float32Array(W.N).fill(1);
    if (classical) {
      // A populated grid cell need not be a whole cell of arable land. Estimate
      // its productive fraction from the people's census before fitting the
      // overlapping political totals. Heads sharing a field share its capacity.
      for (const c of W.landIdx) {
        if (mixed.has(c)) continue;
        const people = A.filter(d => d.dens[c] > 0);
        if (!people.length) continue;
        const n = people.reduce((sum, d) => sum + d.dens[c], 0);
        mixed.set(c, people.map(d => [d, d.dens[c] / n]));
      }
      const totals = groupCapacity();
      const intensity = new Map();
      for (const d of A) {
        const target = byId.get(d.histId).pop * 1e6;
        intensity.set(d, Math.max(0.15, Math.min(3, target / Math.max(1, 0.85 * totals.get(d)))));
      }
      for (const [c, shares] of mixed) S.histFarmYield[c] = shares.reduce((sum, [d, w]) => sum + w * intensity.get(d), 0);
      for (const d of A) { d.kDirty = true; S.computeK(d); }
    }
    for (const { P, parts } of made.values()) for (const pt of parts) {
      const cells = pt.cells; if (!cells.length || !pt.pop) continue;
      const residents = cells.map(c => [c, mixed.get(c) || [[owner(c), 1]]])
        .filter(([, shares]) => shares[0][0]);
      // One shared carrying capacity and one census total per cell, including
      // districts with several resident populations (e.g. the Hawaiian Islands).
      const capacityOf = classical ? sharedCapacity : ([c, shares]) => shares.reduce((sum, [d, w]) => sum + d.K[c] * w, 0);
      const capacity = () => residents.reduce((sum, entry) => sum + capacityOf(entry), 0);
      districts.push({ P, pt, residents, capacity, capacityOf });
      const filling = classical ? 0.85 : 0.4;
      const intensity = Math.max(1, pt.pop * 1e6 / Math.max(1, filling * capacity()));
      for (const [c, shares] of residents) if (shares.some(([d]) => d.techs.has('agriculture')))
        S.histFarmYield[c] = classical ? Math.min(3, intensity * S.histFarmYield[c]) : Math.min(6, intensity);
    }
    for (const d of A) { d.kDirty = true; S.computeK(d); }
    if (id === '1950') {
      // Guam's postwar census included households supplied through Apra Harbour.
      // UN A/4088/Add.6 records mainland food imports and the 1950 commercial
      // docks. Use a bounded shipping estimate (50 tonnes/day, 0.7 kg/head/day).
      const usa = made.get('United States');
      const port = cellAt(W, 13.45, 144.66);
      if (usa && F.own[port] === usa.P.id) {
        const supply = [];
        for (const c of usa.parts[0].cells) {
          if (!inBox(W, c, [35, 41, -123, -118]) || W.elev[c] > 800) continue;
          const d = owner(c);
          if (!d?.techs.has('industry') || !d.techs.has('agriculture')) continue;
          // Limit exports to one tenth of available capacity and half the
          // opening surplus. The supplying fields give up the food they ship.
          const spare = Math.min(d.K[c] * 0.1, (d.K[c] - d.dens[c]) * 0.5);
          if (spare > 0) supply.push({ from: c, port, spare, residents: d.dens[c] });
        }
        const available = supply.reduce((sum, route) => sum + route.spare, 0);
        const share = Math.min(1, (50000 / 0.7) / Math.max(1, available));
        for (const route of supply) {
          route.spare *= share;
          (S.histFields[route.from] ||= {}).shipping = [route];
        }
        (S.histFields[port] ||= {}).shipping = supply;
        for (const d of A) { d.kDirty = true; S.computeK(d); }
      }
    }
    const opening = new Map();
    if (classical) {
      const totals = groupCapacity();
      for (const entry of mixed) {
        const [c, shares] = entry, k = sharedCapacity(entry);
        let fill = 0, weight = 0;
        for (const [d, w] of shares) {
          const millions = byId.get(d.histId).pop;
          fill += w * Math.min(0.95, millions * 1e6 / Math.max(1, totals.get(d)));
          weight += w * millions;
        }
        const n = fill * k;
        opening.set(c, { n, weight: k * weight });
        for (const [d, w] of shares) d.dens[c] = n * w;
      }
    }
    for (const { P, pt, residents, capacity, capacityOf } of districts) {
      const k = capacity();
      const f = Math.min(0.95, k > 0 ? pt.pop * 1e6 / k : 0);
      // Reconcile overlapping classical ledgers. Give a broader regional estimate
      // more of the residual than a small local population. Bound each adjustment
      // by its spare food capacity, then redistribute the remainder.
      let shift = 0;
      if (classical && k > 0) {
        const rows = residents.map(entry => ({ ...opening.get(entry[0]), cap: 0.95 * capacityOf(entry) }));
        let lo = 0, hi = 0;
        for (const row of rows) if (row.weight > 0) {
          lo = Math.min(lo, -row.n / row.weight);
          hi = Math.max(hi, (row.cap - row.n) / row.weight);
        }
        for (let i = 0; i < 40; i++) {
          shift = (lo + hi) / 2;
          const n = rows.reduce((sum, row) => sum + Math.max(0, Math.min(row.cap, row.n + row.weight * shift)), 0);
          if (n < f * k) lo = shift; else hi = shift;
        }
      }
      for (const entry of residents) {
        const [c, shares] = entry, base = opening.get(c);
        const population = classical ? Math.max(0, Math.min(0.95 * capacityOf(entry), base.n + base.weight * shift)) : f * capacityOf(entry);
        for (const [d, w] of shares) d.dens[c] = population * w;
      }
      P.histTarget = (P.histTarget || 0) + pt.pop * 1e6; P.histK = (P.histK || 0) + k; // what the land could feed against the historical figure
    }
    H.settleDiaspora?.(W, atlas.names, demes);
    for (const d of A) d.total = d.dens.reduce((a, v) => a + v, 0);
    // The census sees established institutions on opening day. Overseas dependencies have a thinner civil service.
    for (const { P, s, parts } of made.values()) {
      const continuity = Math.min(1, Math.sqrt(Math.max(0, P.born - S.t) / 200));
      const admin = id === '1950' ? 0.32 + 0.52 * (s.dev || 0) : 0.2 + 0.22 * (P.inst.census || 0);
      const home = s.colonial && new Set(parts[0].cells);
      for (const c of P.cl) {
        const overseas = home && !home.has(c);
        const established = (admin + 0.1 * continuity) * (overseas ? 0.55 : 1);
        if (P.kind !== 'nomad') F.leg[c] = Math.max(F.leg[c], established * (0.75 + 0.25 * F.terr[c]));
      }
    }
    ST.settle(0);
    for (const d of A) {
      d.cells = d.dens.reduce((n, v) => n + (v > 0.5), 0);
      d.kDirty = true;
      S.computeK(d);
    }
    // 7. clients, trade pacts, blocs, faiths
    const st = n => { const m = made.get(n); return m && m.P.died === null ? m.P : null; };
    for (const s of H.states) if (s.client) { const P = st(s.n), O = st(s.client); if (P && O) { if (ST.alliances && ST.alliances.subjugate) ST.alliances.subjugate(P, O, 'client', 'history'); else P.overlord = O.id; } }
    for (const [a, b] of H.trade || []) { const P = st(a), Q = st(b); if (!P || !Q) continue; ST.setPact(P.id, Q.id, 'trade', 400); if (!P.trade.some(t => t.id === Q.id)) P.trade.push({ id: Q.id, v: 0.4, pact: true }); if (!Q.trade.some(t => t.id === P.id)) Q.trade.push({ id: P.id, v: 0.4, pact: true }); }
    // The two Koreas are already fighting when play begins. Establish this before today's blocs can issue calls to arms.
    if (id === '1950') {
      const north = st('North Korea'), south = st('South Korea');
      if (north && south) ST.startWar(north, south, 'a war to reunify a divided nation');
    }
    if (ST.alliances && ST.alliances.form) for (const bl of H.blocs || []) { const L = st(bl.lead); if (!L) continue; ST.alliances.form(L, bl.mem.map(st).filter(Boolean), bl.n); }
    // faiths that already exist: founded quietly (no "a religion takes shape" news), under their own names and holy cities
    if (id === '1ce' && ST.faiths) seedClassicalFaiths(ST, W);
    else if (id === '1950' && ST.faiths) seedModernFaiths(ST,W,H,st);
    // 8. the carbon already burnt (1950), and the climate it has already warmed (the header's ΔT, the forced record)
    if (H.carbon && S.carbon) {
      Object.assign(S.carbon, H.carbon);
      if (typeof Climate !== 'undefined' && Climate.force) { S.climate = Climate.force(Climate.state(Math.max(0, S.t)), S.carbon); W.updateClimate(S.climate); }
    }
    // 9. traits fitted to each people's diet: a brain its food supports and a language its brain allows, so a historical people
    //    starts without the "outgrowing your diet" and "capped by brain size" warnings of an evolving one
    for (const d of S.alive()) {
      if (!d.env || !d.env.q) continue;
      const bl = 300 + 1250 * d.env.q; if (d.traits.brain > bl - 5) d.traits.brain = Math.max(1150, Math.round(bl - 5));
      const cap = S.traitCap(d, 'language').cap; if (d.traits.language + 0.05 > cap) d.traits.language = Math.max(0.6, +(cap - 0.06).toFixed(3));
      d.m = null; d.kDirty = true;
    }
    // 10. demography of 1950: each people where the UN figures put it (births per woman, life expectancy), with the transition
    //     carrying on from there by conditions (sim.js demoTick: health h and family size f, with their lags)
    if (id === '1950') for (const d of A) {
      const target = DEMO5[d.histId] || DEMO5[byId.get(d.histId)?.demoLike];
      if (target) seedDemo(S, d, ...target);
    }
    if (id === '1ce') for (const d of A) {
      /* what three thousand years of writing left a literate people: the level the leading literate people of a no-player Holocene
         holds by 2 ka (KNOW_IND, industry's threshold). That calibration comes from a world where one literate civilisation is one
         large people; at 1 CE the same written traditions (Latin and Greek, Chinese, Sanskrit, Aramaic) are shared by many smaller
         peoples, each of which would otherwise accrue on its own headcount. A flat 70 left the leader at 170–190 by 2026, so no 1 CE
         world industrialised; knowledge scaled by headcount let only the Han reach it, and with unguided choices every ~200 years
         one people near the threshold industrialised in two seeds of four (headless runs, seeds 1–4, 26 Nov 2026). The bank of
         tradition points is what a literate people of its size has saved, scaled as its income is (sim.js cpPop): with 2–5 points,
         printing, banking, gunpowder and ocean-going ships (80–100 each) waited a thousand years behind cheaper skills, and no
         company or ocean fleet ever sailed. An unguided Holocene people at 3 ka holds 900–2,300. */
      if (d.techs.has('writing')) {
        d.know = Math.max(d.know || 0, S.KNOW_IND);
        d.CP += 300 * Math.sqrt(Math.max(1, d.total / S.CP_POP));
      }
      S.demoTick(d, 10);
      Object.assign(d.demo, { h: 0, hl: 0, f: 0, fe: 0, rr: 0, n0: d.total, acc: 0 });
      d._lt = null;
    }
    if (ST.realmDemo) for (const { P } of made.values()) if (P.died === null && P.comp) P.demo = ST.realmDemo(P.comp); // the realms' summaries from the first frame
    if (ST.seedStatecraft) for (const { P } of made.values()) if (P.died === null) ST.seedStatecraft(P); // a literate realm's statecraft, as its people's tradition points (step 7)
    // 11. Diplomatic memory, official doctrine, territorial claims and pre-game spaceflights.
    if (id === '1ce' && ST.memory) {
      const teotihuacan = st('Teotihuacan'), cuicuilco = st('Cuicuilco');
      if (teotihuacan && cuicuilco) ST.memory.addRivalry(teotihuacan.id, cuicuilco.id, 0.5);
    }
    if (id === '1950') {
      const mainland = st("People's Republic of China"), taiwan = st('Republic of China');
      if (mainland && taiwan && ST.memory) {
        ST.memory.addRivalry(mainland.id, taiwan.id, 1);
        ST.memory.addGrievance(mainland.id, taiwan.id, 1, 'civil war');
        ST.memory.addGrievance(taiwan.id, mainland.id, 1, 'civil war');
      }
      for (const n of ['United Kingdom', 'Argentina', 'Chile', 'Australia', 'France', 'New Zealand', 'Norway']) {
        const P = st(n);
        if (P) P.spIceClaim = true;
      }
      const space = ST.ext.get('space');
      for (const [n, y] of [['United States', 1946 + 4 / 12], ['Soviet Union', 1949]]) { // a captured V-2 to 112 km from White Sands, May 1946; the R-1, 1949
        const P = st(n);
        if (P && space) space.recordSounding(P, y);
      }
    }
    // 12. the Pleistocene megafauna are long gone (the late-glacial collapses and the arrival extinctions in Sahul, the Americas and
    //     Oceania): their one-time events are marked as past, with the state they left, so none of them fires at the start
    if (S.megaArr && S.mega) {
      delete S.megaArr.gone; // rebuild extinct wild ranges from the seeded regional events
      S.megaArr.mammoth = true; S.mega[6] = Math.min(S.mega[6], 0.85); S.mega[7] = Math.min(S.mega[7], 0.9); S.mega[8] = Math.min(S.mega[8], 0.8);
      for (const r of [13, 14, 15, 16]) { S.megaArr[r] = { t: S.t + 40000, told: true }; S.mega[r] = Math.min(S.mega[r], 0.72); }
    }
    // Use the fitted population in the opening chronicle.
    const total = S.alive().reduce((sum, d) => sum + d.total, 0);
    const popTxt = typeof I18n !== 'undefined' && I18n.lang === 'zh'
      ? +(total / 1e8).toFixed(1) + '亿'
      : total >= 1e9 ? +(total / 1e9).toFixed(2) + ' billion' : Math.round(total / 1e6) + ' million';
    const intro = S.events.find(e => e.text === S.SCENARIOS[id].intro);
    if (intro) intro.text = intro.text.replace('{pop}', popTxt);

    if (ST.emit) ST.emit('loaded'); // the states interface opens as for a game loaded in the age of states
  }
  return { START, scenarios, apply, seedClassicalFaiths };
})();
if (typeof window !== 'undefined') window.HistoryStarts = HistoryStarts;
