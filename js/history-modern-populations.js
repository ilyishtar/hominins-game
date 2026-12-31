// Cultural populations for the 1950 start. State censuses supply the totals.
// Shares within cells are estimates; the island-wide Hawaiian counts come from
// US Census 1950, Population II, Hawaii, table 9. NZ Official Year-Book 1954
// records 115,676 Māori among 1,939,472 people in the 1951 census.
'use strict';
const HistoryModernPopulations = (() => {
  // Approximate settlement regions on the one-degree grid. The PRC ownership
  // check below clips the outer edges to the opening international boundary.
  // Inner Mongolia includes the Mongol settlement belt in then-separate Suiyuan.
  const xinjiang = [[36,73],[35,77],[35.5,81],[36.5,89],[36,91],[39,93],[40,96.5],
    [42.8,96.5],[44.8,94],[49.5,89],[49.5,74]];
  const innerMongolia = [[42,97],[40,99],[39,104],[37.5,106],[39,107],[38,109],
    [39.5,111],[40.5,112],[41.5,115],[42.5,116.5],[41.3,119],[42.4,122],
    [43.4,123.6],[46,122.5],[47.5,124],[49.5,124],[50.2,121],[53.5,121],
    [53.5,115],[48,115],[44.5,110],[44,97]];
  function inside(lat, lon, ring) {
    let hit = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [a,x] = ring[i], [b,y] = ring[j];
      if ((a > lat) !== (b > lat) && lon < x + (lat-a)*(y-x)/(b-a)) hit = !hit;
    }
    return hit;
  }

  // Union Statistics for Fifty Years, provincial counts for 1951
  // (table 1 in https://www2.dti.ufv.br/noticia/files/anexos/phpbDvOER_4262.pdf).
  // Weights in thousands. Approximate province extents within the Union proper.
  const provinces = [
    { southafr:2492, euroSA:935, capeColoured:982, indianSA:18 }, // Cape
    { southafr:1810, euroSA:274, capeColoured:18, indianSA:299 }, // Natal
    { southafr:3484, euroSA:1205, capeColoured:75, indianSA:49 }, // Transvaal
    { southafr:774, euroSA:228, capeColoured:15, indianSA:13 }   // Free State
  ];
  function province(lat, lon) {
    if (lat < -26.8 && lat > -31.2 && lon > 28.8) return 1;
    if (lat > -27 && lon > 24.5) return 2;
    if (lat > -30.6 && lon > 24.3 && lon < 29.6) return 3;
    return 0;
  }
  function chinaRegion(lat, lon) {
    if (lon < 97 && lat >= 35 && inside(lat, lon, xinjiang)) return 1;
    if (lon >= 97 && lat >= 37.5 && inside(lat, lon, innerMongolia)) return 2;
    return 0;
  }

  // Overlapping settlement belts of central Tibet, Amdo and Kham, tapering
  // across the mountain front into the eastern valleys on the one-degree grid.
  function tibetanShare(lat, lon) {
    if (lon < 73 || lon > 106 || lat < 26 || lat > 40) return 0;
    let share = 0;
    for (const [y,x,dy,dx] of [[32,85,7,16],[30.3,91.5,5.8,10],[32.3,96,4.7,6.7],
      [35.1,98.8,3.6,5.2],[34.4,101.5,2.3,2.8],[30.6,99.7,4.2,3.6],
      [28.4,99.2,1.8,1.8]]) {
      const radius = Math.hypot((lat-y)/dy, (lon-x)/dx);
      share = Math.max(share, Math.min(0.98, (1.15-radius)*1.65));
    }
    // The Xining valley opens eastward into the more densely settled lowlands.
    const valley = Math.exp(-(((lat-36.6)/0.8)**2 + ((lon-102)/2.1)**2));
    return share * (1-0.8*valley);
  }

  // Smooth footprints in degrees at the resolution of the opening map.
  function footprint(lat, lon, y, x, dy, dx) {
    const radius = Math.hypot((lat-y)/dy, (lon-x)/dx);
    const t = Math.max(0, 1-radius);
    return t*t*(3-2*t);
  }
  const saharaDistricts = new Set('SAH RIF MAR DZA FEZZAN LIBUK CYRENAICA IFNI TUN MRT SEN GMB MLI BFA GIN CIV GHA BEN TGO NER NGA CAMFR CAMUK TCD'.split(' '));
  function saharaMix(lat, lon, area) {
    // Sahel follows the Senegal valley, Niger bend, Hausa plains and Lake Chad.
    // Interpolate between them so the demographic belt crosses census borders.
    const belt = [[-18,15],[-13,15.4],[-8,14.4],[-3,15.1],[0,14.2],
      [5,13.2],[9,12.4],[14,13],[18,12.6],[25,13.8]];
    const i = belt.findIndex(([x]) => x >= lon);
    if (i < 1) return null;
    const [x,y] = belt[i-1], [u,v] = belt[i];
    const offset = lat - (y+(v-y)*(lon-x)/(u-x));
    const sahel = 0.96*Math.exp(-0.5*(offset/2.45)**2);
    // Hassaniya-speaking western Sahara and Mauritania; Tuareg settlement
    // centres around the Adrar des Ifoghas, Aïr, Ahaggar and Ghat massifs.
    const western = Math.max(footprint(lat,lon,24,-13,8,9), footprint(lat,lon,19.8,-11,7,8),
      footprint(lat,lon,26,-10,5,6));
    const tuareg = Math.max(footprint(lat,lon,18,1,5.6,6.5), footprint(lat,lon,18.5,8,6,6),
      footprint(lat,lon,22.8,5.5,6,7), footprint(lat,lon,25,10.5,4,4));
    const south = ['TCD','CAMFR','CAMUK'].includes(area) ? 'centafr' : 'westafr';
    const north = Math.max(0, Math.min(1, 0.5 + offset/3))*(1-sahel);
    return { sahelians:sahel*(1-tuareg), tuaregs:tuareg,
      westernSaharan:western*north*(1-tuareg), nafr:(1-western)*north*(1-tuareg),
      [south]:(1-sahel-north)*(1-tuareg) };
  }

  function configure(H) {
    const byId = new Map(H.peoples.map(p => [p.id, p]));
    function derive(from, id, n, box, c, pop, languages, extra = {}) {
      const base = byId.get(from);
      const p = { ...base, id, n, box, c, pop, languages, demoLike: from, ...extra };
      H.peoples.push(p); byId.set(id, p);
      return p;
    }
    const tune = (id, changes) => Object.assign(byId.get(id), changes);
    tune('mainsea', { n: 'Mainland Southeast Asians' });
    tune('easteu', { pop:byId.get('easteu').pop + 4.13,
      languages:['Polish', 'Czech', 'Hungarian', 'Romanian', 'Estonian', 'Latvian', 'Lithuanian', 'other regional languages'] });
    derive('sibeu', 'caucasus', 'Caucasus peoples', [37,45,38,51], [42,44], 6.7,
      ['Georgian', 'Mingrelian', 'Svan', 'Armenian', 'Azerbaijani', 'Chechen', 'Ingush', 'Avar', 'Dargwa', 'other Caucasus languages'],
      { d:byId.get('easteu').d, ancestryProfile:'west' });
    // Oasis agriculture and the northern pastoral belt share the local markets.
    // Retain wheat, millet, irrigated rice, sheep, horses and camels in Xinjiang.
    const xinjiangDom = [...byId.get('chinese').d.filter(k => k !== 'a:pig'), 'a:camel'];
    derive('sibeu', 'uyghurs', 'Uyghurs', [36,46,74,95], [39.5,76], 3.6, ['Uyghur'], { d: xinjiangDom });
    derive('sibeu', 'kazakhs', 'Xinjiang Kazakhs', [42,50,79,92], [44,82], 0.5, ['Kazakh'], { d: xinjiangDom });

    derive('sibeu', 'centralAsia', 'Central Asians', [36,55,50,88], [42,68], 18,
      ['Kazakh', 'Kyrgyz', 'Uzbek', 'Turkmen', 'Tajik']);
    tune('sibeu', { n:'Siberian peoples', box:[50,72,60,179], c:[61,108], pop:32,
      languages:['Sakha', 'Evenki', 'other Siberian languages'] });
    derive('chinese', 'formosans', 'Indigenous Taiwanese', [22,25,120,122], [23.6,121], 0.176,
      ['Amis', 'Atayal', 'Bunun', 'Paiwan', 'other Formosan languages']);
    byId.get('chinese').pop -= 0.176;
    derive('southafr', 'euroSA', 'European Africans', [-35,-22,16,33], [-26,28], 2.64,
      ['Afrikaans', 'English', 'German'], { tr: byId.get('westeu').tr, al: byId.get('westeu').al, ancestryProfile: 'west' });
    derive('southafr', 'capeColoured', 'Cape Coloureds', [-35,-28,17,28], [-33.9,18.5], 1.1,
      ['Afrikaans', 'English'], { ancestryProfile: 'cape' });
    derive('southafr', 'indianSA', 'Indian South Africans', [-31,-26,28,33], [-29.8,31], 0.36,
      ['Tamil', 'Hindi', 'Gujarati', 'English'], { tr: byId.get('southasia').tr, al: byId.get('southasia').al, ancestryProfile: 'south' });
    tune('southafr', { pop: 33.9 }); // remainder of the 38M southern African seed
    derive('eastafr', 'ethhigh', 'Ethiopian Highlanders', [7,16,35,42], [12,38], 9,
      ['Amharic', 'Tigrinya', 'Gurage languages'], { tr: { ...byId.get('eastafr').tr, altitude: 0.35 } });
    derive('eastafr', 'oromo', 'Oromo', [3,11,34,43], [7.5,39], 6, ['Oromo']);
    derive('eastafr', 'somalis', 'Somalis', [-2,12,40,52], [6,45], 3.8, ['Somali']);
    derive('eastafr', 'afar', 'Afar', [9,15,39,44], [11.5,41], 0.5, ['Afar']);
    derive('eastafr', 'nilotic', 'Nilotic Peoples', [-3,13,25,37], [7,31], 4,
      ['Dinka', 'Nuer', 'Luo', 'other Nilotic languages'], { ancestryProfile: 'africa' });
    tune('eastafr', { n: 'East Africans', box: [-12,5,29,42], c: [-2,35], pop: 36.7,
      languages: ['Swahili', 'Kikuyu', 'Ganda', 'other East African languages'], ancestryProfile: 'africa' });
    derive('eastafr', 'northSudanese', 'Northern Sudanese', [10,22,22,38], [15.6,32.5], 6.2,
      ['Sudanese Arabic', 'Nubian languages', 'Beja', 'Fur'], { ancestryProfile: 'horn' });
    derive('eastafr', 'southSudanese', 'Southern Sudanese', [4,10,24,36], [5,29], 0.5,
      ['Zande', 'Moru', 'other southern Sudanese languages'], { ancestryProfile: 'africa' });
    byId.get('eastafr').pop -= 6.7;
    derive('westafr', 'tuaregs', 'Tuaregs', [14,28,-5,13], [18,7], 0.6, ['Tamasheq', 'Tamajaq', 'Tamahaq']);
    derive('westafr', 'sahelians', 'Sahelian peoples', [10,18,-17,22], [14,-4], 16,
      ['Fula varieties', 'Hausa', 'Songhay languages', 'Kanuri', 'other Sahelian languages']);
    derive('nafr', 'westernSaharan', 'Sahrawis and Mauritanian Moors', [16,29,-17,-5], [22,-13], 0.6,
      ['Hassaniya Arabic', 'Zenaga']);
    byId.get('nafr').pop -= 0.6;
    byId.get('westafr').pop -= 16.6;
    tune('russians', { n: 'Eastern Slavs', languages: ['Russian', 'Ukrainian', 'Belarusian'] });
    derive('turks', 'iranians', 'Iranian peoples', [25,40,44,63], [32,53], 16.5, ['Persian', 'Kurdish', 'other Iranian languages']);
    derive('turks', 'arabs', 'Arabs', [12,37,34,59], [31.5,39], 23, ['Arabic']);
    derive('turks', 'afghans', 'Afghans', [29,39,60,75], [34.5,69.1], 7.8, ['Pashto', 'Dari', 'other regional languages']);
    derive('turks', 'israelis', 'Jewish Israelis', [29,34,34,36], [32.1,34.8], 1.1, ['Hebrew', 'Yiddish', 'Arabic', 'other community languages']);
    tune('turks', { n: 'Turks', box: [36,42,26,45], c: [39,35], pop: 21, languages: ['Turkish'] });
    derive('tibet', 'mongols', 'Mongolic peoples', [41,52,87,120], [47.9,106.9], 2.3, ['Mongolian', 'Buryat'], { al: { edar: 0.6 } });
    tune('tibet', { n: 'Tibetans', box: [27.5,36.5,78,102], c: [30,91], pop: 3.6, tr: { ...byId.get('tibet').tr, altitude: 0.45 }, languages: ['Tibetan varieties'] });
    derive('islsea', 'filipinos', 'Filipinos', [5,20,117,127], [13,122], 18.85, ['Tagalog', 'Cebuano', 'Ilocano', 'other Philippine languages']);
    tune('islsea', { n: 'Malays and Indonesians', box: [-11,7,95,134], pop: 75, languages: ['Malay', 'Javanese', 'Sundanese', 'other regional languages'] });
    derive('polynesia', 'maori', 'Māori', [-47,-34,166,179], [-38.1,176.1], 0.115, ['Māori', 'English'], { tr: { ...byId.get('oceania').tr }, al: {} });
    tune('polynesia', { n: 'New Zealanders', pop: 1.80, languages: ['English'] });
    derive('oceania', 'papuans', 'Papuans', [-10,0,130,151], [-6,145], 2,
      ['Enga', 'Dani', 'Huli', 'other Papuan languages'], { ancestryProfile: 'sahul' });
    tune('oceania', { n: 'Pacific Islanders', box: [-21,-5,156,180], c: [-9.5,160], pop: 1,
      languages: ['Fijian', 'Samoan', 'Oceanic and other Pacific languages'] });
    derive('oceania', 'hawaiians', 'Native Hawaiians', [18.8,22.5,-160.5,-154.5], [20.8,-156.3], 0.086, ['English', 'Hawaiian'], { t: byId.get('northam').t, d: byId.get('northam').d, demoLike: 'northam' });

    derive('mexicans', 'centralam', 'Central Americans', [7,18,-93,-77], [14.6,-90.5], 9, ['Spanish', 'Mayan varieties', 'other regional languages']);
    tune('mexicans', { n: 'Mexicans', box: [14.5,32.5,-118,-86.5], pop: 27.6, languages: ['Spanish', 'Nahuatl', 'other regional languages'] });
    derive('andeans', 'northernsa', 'Colombians & Venezuelans', [-4,13,-79,-59.7], [6,-73], 17.25, ['Spanish', 'other regional languages']);
    derive('andeans', 'pacificsa', 'Andean Lowlanders', [-22,2,-82,-58], [-8,-79], 7, ['Spanish', 'other regional languages']);
    derive('brazil', 'guianaNative', 'Indigenous Guianans', [1,9,-62,-51], [4,-59], 0.025,
      ['Lokono', 'Kaliña', 'Wapishana', 'Wayana'], { ancestryProfile: 'america' });
    derive('carib', 'guianaCreole', 'Guianese Creoles', [3,9,-61,-51], [6,-56], 0.31,
      ['Guyanese Creole', 'Sranan Tongo', 'French Guianese Creole'], { ancestryProfile: 'caribbean' });
    derive('carib', 'maroons', 'Guianese Maroons', [2,6,-57,-52], [4.5,-55], 0.023,
      ['Saamaka', 'Ndyuka'], { ancestryProfile: 'africa' });
    derive('southasia', 'indoGuianese', 'Indo-Guianese', [4,9,-60,-54], [6.6,-58], 0.24,
      ['Guyanese Hindustani', 'Sarnami', 'English', 'Dutch'], { demoLike: 'carib', ancestryProfile: 'south' });
    derive('islsea', 'javaneseSur', 'Javanese Surinamese', [4,6,-57,-54], [5.7,-55], 0.036,
      ['Surinamese Javanese', 'Dutch'], { demoLike: 'carib', ancestryProfile: 'islandSE' });
    tune('andeans', { n: 'Andean highlanders', box: [-22,1,-80,-65], c: [-13.5,-72], pop: 7.4, languages: ['Quechua varieties', 'Aymara', 'Spanish'], tr: { ...byId.get('andeans').tr, altitude: 0.6 } });
    derive('rioplata', 'chileans', 'Chileans', [-55,-17.5,-76,-66], [-34,-71], 6.6, ['Spanish', 'Mapudungun']);
    tune('rioplata', { n: 'La Plata Peoples', box: [-55,-19,-73,-53], pop: 20.75, languages: ['Spanish', 'Guaraní'] });
    derive('carib', 'haitians', 'Haitians', [18,20,-74.6,-71.5], [18.6,-72.3], 3.27, ['Haitian Creole', 'French']);
    tune('carib', { n: 'Caribbean islanders', pop: 13.7, languages: ['English', 'Spanish', 'Caribbean creoles'] });
    const britishIslands = new Set('JAM TTO BRB BHS CYM TCA AIA VGB MSR LCA KNA VCT GRD DMA ATG'.split(' '));
    const centralAsia = new Set(['KAZ','KGZ','UZB','TKM','TJK']);
    // The US census categories describe residents and include mixed ancestry.
    // The broad North American group takes the residual demographic categories.
    const hawaii = { hawaiians: 86091, japanese: 154611, filipinos: 91071, chinese: 32376, northam: 135645 };
    const route = [[60,56.8],[73.4,55],[82.9,55],[93,56],[104.3,52.3],[113.5,52],[123,54],[127.5,50.4],[135,48.5]];
    const central = new Set(['Guatemala', 'El Salvador', 'Honduras', 'Nicaragua', 'Costa Rica', 'Panama']);
    const arab = new Set(['Syria','Lebanon','Iraq','Jordan','Saudi Arabia','Yemen','Muscat and Oman']);
    // Identify existing census polygons by an interior point. This uses the
    // atlas's island/coast resolution and survives reordering its district list.
    const districts = new Map();
    const atlasDistrict = H.districtAt;
    function district(state, lat, lon, weights) {
      const index = atlasDistrict?.(lat, lon, state);
      if (index == null) return;
      if (!districts.has(state)) districts.set(state, new Map());
      districts.get(state).set(index, weights);
    }
    district('Union of South Africa', -26, 28, (lat, lon) => provinces[province(lat, lon)]);

    // Allocate each subregion from its existing census district. Namibia and
    // Tibet keep their separate budgets; all original district indices stay valid.
    const subdivisions = new Map();
    function subdivide(state, point, select, allocations) {
      const home = atlasDistrict?.(...point, state);
      if (home == null) return;
      const s = H.states.find(s => s.n === state);
      const [box, total] = s.parts[home];
      const indexes = [home];
      let residual = total;
      for (const millions of allocations(total)) {
        indexes.push(s.parts.length);
        s.parts.push([box, millions]);
        residual -= millions;
      }
      s.parts[home] = [box, residual];
      delete s.pop;
      subdivisions.set(state, { home, select, indexes });
    }
    subdivide('Union of South Africa', [-26,28], province, total =>
      [2.414, 4.813, 1.030].map(millions => total * millions / (4.427 + 2.414 + 4.813 + 1.030)));
    // Rounded 1950 settlement-belt totals: Xinjiang between the 1949 estimate
    // of 4.33M and 1953 census; historical Inner Mongolia (Bulag 2010, ch. 11).
    subdivide("People's Republic of China", [39.9,116.4], chinaRegion, () => [4.45, 6.1]);
    if (subdivisions.size) H.districtAt = (lat, lon, state) => {
      const original = atlasDistrict(lat, lon, state), split = subdivisions.get(state);
      return split && original === split.home ? split.indexes[split.select(lat, lon)] : original;
    };

    // USSR: first postwar census (1959), national composition by republic.
    // Round to broad 1950 proxies; neighbouring Caucasus groups share polygons.
    district('Soviet Union', 58.7,25.5, { easteu:80, russians:20 });
    district('Soviet Union', 56.8,25, { easteu:70, russians:30 });
    district('Soviet Union', 55.3,24, { easteu:89, russians:11 });
    district('Soviet Union', 42,44, { caucasus:86, russians:14 });
    district('Soviet Union', 40.2,44.5, { caucasus:96, russians:4 });
    district('Soviet Union', 40.3,48.5, { caucasus:85, russians:15 });

    // British Guiana: 1946 census (UN A/1824/Add.1 p.93); African and mixed
    // categories share the local Creole proxy. Suriname ABS, Mozaïek van het
    // Surinaamse volk, table 4 (1950). French Guiana: qualitative estimates
    // from the 1946 enumeration discussed in Démographie de la Guyane française.
    district('United Kingdom', 6,-59, { indoGuianese:163434, guianaCreole:181070,
      guianaNative:16322, westeu:11023, chinese:3567 });
    // Normalize the enumerated groups against the existing atlas district total.
    district('Netherlands', 4,-56, { indoGuianese:63770, javaneseSur:35949, guianaCreole:74918,
      maroons:19180, guianaNative:3546, chinese:2468, westeu:2626 });
    district('France', 4,-53, { guianaCreole:77, maroons:10, guianaNative:8, westeu:4, chinese:1 });

    // Papuan languages dominate the mainland interior. Austronesian speakers
    // also live on the coast and predominate on much of the Bismarck archipelago
    // (ANU, Language Distribution in the New Guinea Area). Shares are estimates.
    function newGuinea(lat, lon, W, c) {
      if (lon > 150 && lat > -7) return { papuans:15, oceania:85 };
      return W.coast[c] ? { papuans:75, oceania:25 } : { papuans:100 };
    }
    district('Australia', -6,145, newGuinea);
    district('Netherlands', -4,138, newGuinea);
    // Fiji's 1946 and 1956 censuses bracket parity between the two largest groups.
    district('United Kingdom', -18.14,178.44, { oceania:51, southasia:47, westeu:2 });

    // Library of Congress, Ethiopia: A Country Study, "Ethnic Groups and
    // Languages". Settlement belts cross the Ethiopian and colonial borders.
    function horn(lat, lon) {
      if (lon >= 41 && lat >= 10.5) return { afar:75, ethhigh:15, somalis:10 };
      if (lon >= 42 || (lon >= 40 && lat < 6)) return { somalis:85, oromo:15 };
      if (lat < 9) return { oromo:70, ethhigh:25, nilotic:5 };
      return { ethhigh:85, oromo:15 };
    }
    district('Ethiopia', 9,39, horn);
    district('United Kingdom', 15.3,38.9, (lat, lon) => lon > 40 ? { afar:80, ethhigh:20 } : { ethhigh:90, afar:10 });
    district('France', 11.59,43.15, { somalis:55, afar:45 });
    district('United Kingdom', 9.5,44, { somalis:100 });
    district('Italy', 4,45, { somalis:95, eastafr:5 });
    district('United Kingdom', 15.6,32.5, { northSudanese:100 });
    district('United Kingdom', 7,31, (lat, lon) => lat < 6 && lon < 30
      ? { southSudanese:75, nilotic:25 } : { nilotic:85, southSudanese:15 });
    district('United Kingdom', 1,32, lat => lat > 2 ? { nilotic:75, eastafr:25 } : { eastafr:85, nilotic:15 });
    district('United Kingdom', 0,37, (lat, lon) => lon >= 40 && lat >= 0 ? { somalis:80, eastafr:20 }
      : { eastafr:75, nilotic:25 });
    const old = H.peopleAt;
    H.peopleAt = (lat, lon, state) => {
      if (state === 'Soviet Union' && centralAsia.has(H.areaAt?.(lat,lon))) return 'centralAsia';
      if (state === 'Turkey') return 'turks';
      if (state === 'Iran') return 'iranians';
      if (state === 'Afghanistan') return 'afghans';
      if (arab.has(state) || (lat >= 12 && lat < 30 && lon >= 44 && lon < 59)) return 'arabs';
      if (state === 'Mongolia') return 'mongols';
      if (state === 'Tibet') return 'tibet';
      if (state === 'Philippines') return 'filipinos';
      if (state === 'Indonesia' || (lat > -1 && lat < 7 && lon > 99 && lon < 120 && state === 'United Kingdom')) return 'islsea';
      if (state === 'United Kingdom' && britishIslands.has(H.areaAt?.(lat,lon))) return 'carib';
      if (central.has(state) || (lat > 7 && lat < 19 && lon > -89.5 && lon < -77 && state === 'United Kingdom')) return 'centralam';
      if (state === 'Mexico') return 'mexicans';
      if (state === 'Colombia' || state === 'Venezuela') return 'northernsa';
      if (state === 'Chile') return 'chileans';
      if (['Argentina','Uruguay','Paraguay'].includes(state)) return 'rioplata';
      if (state === 'Brazil') return 'brazil';
      if (state === 'Haiti') return 'haitians';
      if (state === 'Dominican Republic' || state === 'Cuba') return 'carib';
      const baseline = old?.(lat, lon, state);
      if (baseline === 'polynesia' && lat > -33) return 'oceania';
      // The earlier combined record also covered Cyprus and the Levant.
      if (baseline === 'turks' && state !== 'Turkey') return 'arabs';
      return baseline;
    };
    H.mixAt = (W, c, state) => {
      const lat = W.lat[c], lon = W.lon[c];
      const records = districts.get(state);
      const mix = records?.get(atlasDistrict(lat, lon, state));
      if (mix) return typeof mix === 'function' ? mix(lat, lon, W, c) : mix;
      if (state === "People's Republic of China") {
        // 1953 census: roughly 75% Uyghur, 10% Kazakh and 6% Han in Xinjiang.
        // The Kazakh share increases around Ili and the Altai. The residual
        // Central Asian and Sinitic communities use the existing regional IDs.
        const region = chinaRegion(lat, lon);
        if (region === 1) return lat >= 43 && lon <= 90
          ? { uyghurs:60, kazakhs:20, chinese:10, centralAsia:10 }
          : { uyghurs:85, kazakhs:5, chinese:5, centralAsia:5 };
        // Inner Mongolia: Han:Mongol roughly 6:1 in 1953 (Côté 2014, table 4.3.1).
        if (region === 2) return lat < 42
          ? { chinese:90, mongols:10 } : { chinese:72, mongols:28 };
      }
      if (state === 'Tibet' || state === "People's Republic of China") {
        const share = tibetanShare(lat, lon);
        if (share > 0) return { tibet:share, chinese:1-share };
      }
      const area = H.areaAt?.(lat, lon);
      if (area === 'SGP') return { chinese:76, islsea:15, southasia:9 };
      if (area === 'MYS' && lat < 6.5 && lon < 104.5) return { islsea:52, chinese:36, southasia:12 };
      if (area === 'TTO') return { carib:62, southasia:36, chinese:1, westeu:1 };
      if (saharaDistricts.has(area)) {
        const mix = saharaMix(lat,lon,area);
        if (mix) return mix;
      }
      if (area === 'TWN') {
        // Shared Formosan record for the Central Range and eastern valleys.
        const ridgeLon = 120.85 + (lat-22.5)*0.31;
        // Rounded midpoint of 167,561 (1945) and 185,264 (1955), Sun
        // Te-hsiung, Taiwan shandi zhi renkou. Shares fit the occupied grid.
        const share = 0.0014 + 0.059*footprint(lat,lon,23.65,ridgeLon,2.1,0.8);
        return { formosans:share, chinese:1-share };
      }
      if (area === 'IRN') {
        // Iranian Azerbaijan: connected settlement around Tabriz, Ardabil and Zanjan.
        const share = .92*Math.max(footprint(lat,lon,38.1,46.3,3,3.2),
          footprint(lat,lon,38.3,48.1,2.1,2), footprint(lat,lon,36.7,48.4,1.8,2));
        if (share > 0) return { caucasus:share, iranians:1-share };
      }
      if (area === 'RUS' && lat < 46 && lon < 50) {
        // Dagestan and the western mountain valleys. Chechen and Ingush
        // deportees were still in Central Asia in 1950.
        const share = .88*Math.max(footprint(lat,lon,42.6,47.3,2.4,2.2),
          footprint(lat,lon,43.4,43.1,1.8,3));
        if (share > 0) return { caucasus:share, russians:1-share };
      }
      if (area === 'KAZ' || area === 'KGZ') {
        const share = .10*Math.max(footprint(lat,lon,42.9,71.4,2.5,4),
          footprint(lat,lon,43,75,2.5,3), footprint(lat,lon,49.8,73.1,2,3));
        if (share > 0) return { caucasus:share, centralAsia:1-share };
      }
      if (state === 'Turkey' || state === 'Iraq' || state === 'Syria') {
        const share = 0.88*Math.max(footprint(lat,lon,38.3,40.7,3.3,5.5),
          footprint(lat,lon,36.3,44.3,2.7,3.7), footprint(lat,lon,37.5,43,2.4,3.4));
        if (share > 0) return { iranians:share, [state === 'Turkey' ? 'turks' : 'arabs']:1-share };
      }
      if (lat > 18 && lat < 23 && lon > -161 && lon < -154) return hawaii;
      if (state === 'Israel') return { israelis: 0.87, arabs: 0.13 };
      if (lat > 34 && lat < 36 && lon > 32 && lon < 35 && state === 'United Kingdom')
        return { easteu: 0.80, turks: 0.20 };
      if (state === 'New Zealand' && lat < -33 && lon > 165) {
        const share = lat < -40 ? 0.015 : 0.10;
        return { maori: share, polynesia: 1 - share };
      }
      if (state === 'Soviet Union' && lon >= 60 && lat >= 42) {
        // Approximate the southern railway and Amur/Ussuri settlement corridor.
        // Local Siberian and Central Asian populations share these cells.
        let share = 0;
        for (let i = 1; i < route.length; i++) {
          const [x, y] = route[i - 1], [u, v] = route[i];
          if (lon < x || lon > u) continue;
          const distance = Math.abs(lat - (y + (v - y) * (lon - x) / (u - x)));
          share = 0.84 * Math.exp(-0.5 * (distance / 2.25) ** 2);
        }
        if (lon >= 130 && lon < 139 && lat < 50) share = Math.max(share, 0.78);
        if (lon >= 140 && lon < 144 && lat >= 46 && lat <= 52) share = Math.max(share, 0.64);
        const local = centralAsia.has(area) ? 'centralAsia' : 'sibeu';
        const buryat = area === 'RUS' ? Math.max(footprint(lat,lon,51.6,106.8,4,6),
          footprint(lat,lon,53.5,109.5,3.5,4), footprint(lat,lon,51,114.5,2.5,3.5)) : 0;
        if (buryat > 0 || share > 0.02)
          return { russians:share, mongols:buryat*(1-share), [local]:(1-buryat)*(1-share) };
      }
      if (state === 'Peru' || state === 'Bolivia' || state === 'Ecuador') {
        const high = Math.max(0.02, Math.min(0.96, W.hiFrac[c]));
        return { andeans: high, pacificsa: 1 - high };
      }
      return null;
    };
  }
  return { configure, chinaRegion, tibetanShare };
})();
