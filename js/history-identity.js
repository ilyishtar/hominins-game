// Atlas adapters. Roster values override the small set of defaults for the original starts.
// Names and dates stay in the save; loading never reapplies opening-day data to later rulers.
'use strict';
const HistoryIdentity = (() => {
  const kinds = ['people', 'place', 'city', 'state', 'person', 'dynasty'];
  const list = value => Array.isArray(value) ? [...new Set(value.filter(n => typeof n === 'string' && n.trim()).map(n => n.trim()))] : [];
  // Group names in the classical sources are often exonyms. These are pools for
  // possible future states, not assignments of a particular tribe to a map cell.
  const germanic = {
    language: 'Early Germanic', family: 'Germanic',
    names: { people: ['Cherusci', 'Chatti', 'Chauci', 'Bructeri', 'Semnones', 'Marcomanni', 'Langobardi', 'Quadi'],
      state: ['Cherusci', 'Suebi', 'Chatti', 'Marcomanni', 'Quadi', 'Semnones', 'Bructeri'],
      person: ['Arminius', 'Segestes', 'Segimer', 'Maroboduus', 'Inguiomer', 'Flavus'] }
  };
  const ancient = {
    germani: germanic,
    norse: { language: 'Early Germanic', family: 'Germanic', names: { people: ['Suiones', 'Cimbri', 'Teutones'], state: ['Suiones', 'Cimbri', 'Teutones'] } },
    latins: { language: 'Latin', names: { person: ['Gaius', 'Lucius', 'Marcus', 'Tiberius', 'Claudius', 'Titus'],
      dynasty: ['Julia', 'Claudia', 'Flavia', 'Cornelia', 'Valeria', 'Aemilia'], city: ['Alba', 'Concordia', 'Augusta', 'Florentia', 'Valentia'] } },
    gauls: { language: 'Gaulish', family: 'Celtic', names: { people: ['Aedui', 'Arverni', 'Remi', 'Bituriges', 'Sequani', 'Treveri'],
      state: ['Arverni', 'Aedui', 'Remi', 'Bituriges', 'Sequani', 'Treveri'], city: ['Bibracte', 'Gergovia', 'Avaricum', 'Vesontio'],
      person: ['Diviciacus', 'Dumnorix', 'Cingetorix', 'Vercingetorix'] } },
    britons: { language: 'Brittonic', family: 'Celtic', names: { people: ['Iceni', 'Trinovantes', 'Catuvellauni', 'Brigantes'],
      state: ['Iceni', 'Trinovantes', 'Catuvellauni', 'Brigantes'], person: ['Cunobelinus', 'Tasciovanus', 'Caratacus', 'Verica'] } },
    greeks: { language: 'Greek', names: { state: ['Achaea', 'Ionia', 'Epirus', 'Thessaly'], city: ['Neapolis', 'Herakleia', 'Apollonia'],
      person: ['Alexandros', 'Demetrios', 'Philippos', 'Nikias'], dynasty: ['Antigonid', 'Attalid', 'Seleucid'] } },
    egyptians: { language: 'Egyptian', names: { state: ['Thebais', 'Memphis', 'Sais'], city: ['Akhmim', 'Edfu', 'Sais', 'Dendera'] } },
    iberians: { languages: ['Latin', 'Celtiberian', 'Iberian', 'other local languages'], names: {
      people: ['Arevaci', 'Lusitani', 'Vettones', 'Cantabri', 'Astures'], state: ['Lusitania', 'Cantabria', 'Asturia', 'Celtiberia'] } },
    syrians: { languages: ['Aramaic', 'Greek'], names: {
      state: ['Ituraea', 'Emesa', 'Palmyra', 'Chalcis'], person: ['Sampsigeramus', 'Iamblichus', 'Zenobios', 'Malichus'] } },
    judaeans: { languages: ['Aramaic', 'Hebrew', 'Greek'], names: {
      state: ['Judaea', 'Galilee', 'Samaria', 'Idumaea'], person: ['Yohanan', 'Yehuda', 'Shimon', 'Yosef'] } },
    berbers: { languages: ['Libyco-Berber varieties', 'Punic', 'Latin'], names: {
      state: ['Numidia', 'Mauretania', 'Musulamii', 'Gaetuli'], person: ['Juba', 'Massinissa', 'Micipsa', 'Adherbal'] } },
    han: { language: 'Old Chinese', names: { state: ['Qi', 'Chu', 'Zhao', 'Yan', 'Wei', 'Liang'], dynasty: ['Liu', 'Li', 'Wang', 'Zhao', 'Chen'] } },
    yue: { names: { state: ['Yue', 'Dian', 'Minyue', 'Nanyue'], people: ['Dian', 'Minyue', 'Nanyue'] } },
    viet: { names: { state: ['Âu Lạc', 'Lạc Việt'], people: ['Lạc Việt', 'Âu Việt'] } }
  };
  const modernPeoples = {
    maori: { languages: ['Māori', 'English'], names: { people: ['Ngāpuhi', 'Ngāti Porou', 'Ngāi Tahu', 'Waikato'],
      state: ['Aotearoa', 'Ngāpuhi', 'Ngāti Porou', 'Ngāi Tahu'], city: ['Waitangi', 'Ngaruawahia', 'Ōtaki', 'Ruatōria'] } },
    hawaiians: { languages: ['Hawaiian', 'English'], names: { state: ['Hawaiʻi', 'Maui', 'Oʻahu', 'Kauaʻi'],
      city: ['Lāhainā', 'Hilo', 'Waimea', 'Kailua'], dynasty: ['Kamehameha', 'Kalākaua'] } },
    japanese: { language: 'Japanese', names: { city: ['Yamato', 'Sakai', 'Aoba', 'Izumi'], person: ['Akira', 'Haruo', 'Kazuo', 'Hajime'], dynasty: ['Satō', 'Suzuki', 'Takahashi', 'Tanaka'] } },
    koreans: { language: 'Korean', names: { state: ['Joseon', 'Goryeo', 'Hanguk'], city: ['Jinju', 'Gongju', 'Gyeongju'], dynasty: ['Kim', 'Yi', 'Pak', 'Choe'] } },
    russians: { languages: ['Russian', 'other East Slavic languages'], names: { person: ['Aleksei', 'Ivan', 'Mikhail', 'Nikolai', 'Pyotr'], dynasty: ['Volkov', 'Petrov', 'Ivanov', 'Orlov'] } },
    chinese: { languages: ['Sinitic languages'], names: { state: ['Wu', 'Yue', 'Shu', 'Min'], dynasty: ['Li', 'Wang', 'Chen', 'Zhang'] } },
    northam: { languages: ['English', 'French', 'Indigenous languages'], names: { city: ['Fairview', 'Riverside', 'Bellevue', 'Clearwater'], person: ['William', 'Joseph', 'James', 'Louis', 'Marie'] } }
  };
  function people(d, p, id) {
    const base = (id === '1ce' ? ancient : modernPeoples)[p.id] || {};
    const names = {};
    for (const k of kinds) {
      const pool = list(p.names?.[k] ?? base.names?.[k]);
      if (pool.length) names[k] = pool;
    }
    // Towns also supply place names in the absence of a separate toponym list.
    if (names.city && !names.place) names.place = names.city;
    if (names.place && !names.city) names.city = names.place;
    let languages = list(p.languages ?? (p.language ? [p.language] : base.languages ?? [base.language]));
    if (p.language && !languages.includes(p.language)) languages.unshift(p.language);
    // 1950 population records without languages: the main languages of the region (js/lang-data.js)
    if (!languages.length && typeof LangData !== 'undefined') languages = list(LangData.peopleLanguages(p.id, id) || []);
    const language = languages.join(', ');
    const family = p.languageFamily ?? (language === base.language ? base.family : null);
    Lang.seedHistorical(d, { language, languages, family, names, era: id });
  }

  const classical = {
    'Roman Empire': { flag: 'rome', dynasty: { name: 'Julio-Claudian', since: -27 }, ruler: { name: 'Augustus', since: -27, age: 63 } },
    'Han dynasty': { flag: 'han', dynasty: { name: 'Liu', since: -202 }, ruler: { name: 'Emperor Ping', since: -1, age: 9 } },
    'Parthian Empire': { flag: 'arsacid', dynasty: { name: 'Arsacid', since: -247 }, ruler: { name: 'Phraates V', since: -2 } },
    'Satavahana dynasty': { flag: 'satavahana' },
    Judaea: { dynasty: { name: 'Herodian', since: -37 }, ruler: { name: 'Herod Archelaus', since: -4 } },
    Mauretania: { ruler: { name: 'Juba II', since: -25 } },
    'Nabataean Kingdom': { ruler: { name: 'Aretas IV', since: -9 } }
  };
  const modern = {
    'United States': { flag: 'us48', dynasty: { name: 'United States presidency', since: 1789 }, ruler: { name: 'Harry S. Truman', since: 1945, age: 66 } },
    'United Kingdom': { flag: 'uk', dynasty: { name: 'Windsor', since: 1917 }, ruler: { name: 'George VI', since: 1936, age: 54 } },
    'Soviet Union': { flag: 'ussr', dynasty: { name: 'Communist Party', since: 1917 }, ruler: { name: 'Joseph Stalin', since: 1941, age: 71 } },
    "People's Republic of China": { flag: 'prc', dynasty: { name: 'Communist Party of China', since: 1949 }, ruler: { name: 'Mao Zedong', since: 1949, age: 56 } },
    'Republic of China': { flag: 'roc', ruler: { name: 'Chiang Kai-shek', since: 1950, age: 62 } },
    India: { flag: 'india', ruler: { name: 'Rajendra Prasad', since: 1950, age: 65 } },
    Japan: { flag: 'japan', dynasty: 'Yamato', ruler: { name: 'Hirohito', since: 1926, age: 49 } }
  };

  // Each design is a field in the existing flag editor. Its palette, charges
  // and subsequent heraldic changes use the same code path as generated flags.
  const rect = (x, y, w, h, color) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${color}"/>`;
  const circle = (x, y, r, color) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`;
  const path = (d, color) => `<path d="${d}" fill="${color}"/>`;
  const field = c => rect(0, 0, 30, 20, c);
  const repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('');
  function star(x, y, radius, color, rotation = 0, points = 5, inner = 0.382) {
    const vertices = Array.from({ length: points * 2 }, (_, i) => {
      const a = rotation - Math.PI / 2 + i * Math.PI / points, r = i % 2 ? radius * inner : radius;
      return (x + r * Math.cos(a)).toFixed(3) + ',' + (y + r * Math.sin(a)).toFixed(3);
    });
    return `<polygon points="${vertices.join(' ')}" fill="${color}"/>`;
  }
  const designs = {
    ...(typeof History1950Flags !== 'undefined' ? History1950Flags.designs : {}),
    swatch: { label: 'Atlas colour (standard unknown)', f: ['#887755', '#ffffff', '#000000'], draw: ([a]) => field(a) },
    rome: { label: 'Roman eagle standard (reconstruction)', f: ['#92252c', '#e4b652', '#ffffff'],
      draw: ([a, b]) => field(a) + path('M15 8l-1-2 1.5-1 2 .8-1.2 1 .2 1.2 3-1.4 4-3-1.1 3-2.4 2.1 2.1-.8-1.7 2.1-3.9 1.5-.6 2.5 1.5 1.5-2.5-.9-2.6.9 1.6-1.6-.6-2.4-3.9-1.5L7.7 8l2.1.8-2.4-2.1-1.1-3 4 3z', b)  + `<text x="15" y="18.5" font-family="serif" font-weight="bold" font-size="4.6" letter-spacing=".5" text-anchor="middle" fill="${b}">SPQR</text>` },
    // Atlas emblems adapted from coins, not claims about surviving flags:
    // Met 322351 (seated Arsacid archer) and Indian Institute of Research in
    // Numismatic Studies (Satakarni, cross and four orbs).
    arsacid: { label: 'Arsacid archer (coin emblem)', f: ['#612e80', '#f0cc77', '#ffffff'],
      draw: ([a,b]) => field(a) + circle(12.1,5.2,2,b)
        + path('M10.3 7.4q1.4-1.1 3.3-.3l3 2.5 3-1 .6 1-4 2-3-1.5-.2 2.2 3.5.7.9 3.8 2 .8v.8h-3.5l-1.5-4-5.2-.5-1.5 3.2h-2l2.3-4.4z',b)
        + `<path d="M17 6.5q3 3 7-.8l-7 .8" stroke="${b}" stroke-width=".7" fill="none"/>` },
    satavahana: { label: 'Satavahana four-orb emblem (coin motif)', f: ['#78494b', '#ebcf88', '#ffffff'],
      draw: ([a,b]) => field(a) + rect(14.35,4,1.3,12,b) + rect(9,9.35,12,1.3,b)
        + [[15,4.7],[20.3,10],[15,15.3],[9.7,10]].map(([x,y]) => circle(x,y,2.55,b) + circle(x,y,1.45,a)).join('') },
    han: { label: 'Han dynastic banner (reconstruction)', f: ['#985333', '#d5a938', '#332a1a'],
      draw: ([a,b,c]) => field(a) + rect(7,1,16,18,b) + `<text x="15" y="15" font-family="serif" font-size="14" text-anchor="middle" fill="${c}">漢</text>` },
    us48: { label: 'United States (48 stars)', f: ['#b31942', '#ffffff', '#0a3161'],
      draw: ([a,b,c]) => field(b) + repeat(7,i => rect(0,i*40/13,30,20/13,a)) + rect(0,0,12,140/13,c)
        + repeat(48,i => star((i%8+.5)*1.5,(Math.floor(i/8)+.5)*140/78,.68,b)) },
    ussr: { label: 'Soviet Union', f: ['#cc0000', '#ffd700', '#ffffff'],
      draw: ([a,b]) => field(a) + star(6,3,1.8,b) + star(6,3,1.05,a)
        + path('M3.4 7l2.2-2.1 1.5.9-1.1 1 3.3 3.6-.8.7-3.4-3.6-.8.7z M7.5 4.9C13 9.1 7.8 13.8 4.6 10.7l-1.2 1.6-.8-.7 1.6-2c3.2 2.5 6.6-.9 3.3-4.7z',b) },
    uk: { label: 'Union Flag', f: ['#012169', '#ffffff', '#c8102e'],
      draw: ([a,b,c]) => field(a) + path('M0 0h3.4L30 17.7V20h-3.4L0 2.3z M30 0h-3.4L0 17.7V20h3.4L30 2.3z',b)
        + path('M0 0l15 10h-2.2L0 1.5z M30 20L15 10h2.2L30 18.5z M30 0L15 10V8.5L27.8 0z M0 20l15-10v1.5L2.2 20z',c)
        + rect(12,0,6,20,b) + rect(0,7,30,6,b) + rect(13.2,0,3.6,20,c) + rect(0,8.2,30,3.6,c) },
    prc: { label: "People's Republic of China", f: ['#de2910', '#ffde00', '#ffffff'],
      draw: ([a,b]) => field(a) + star(5,5,3,b) + [[10,2],[12,4],[12,7],[10,9]].map(([x,y]) =>
        star(x,y,1,b,Math.atan2(5-y,5-x)+Math.PI/2)).join('') },
    roc: { label: 'Republic of China', f: ['#fe0000', '#000095', '#ffffff'],
      draw: ([a,b,c]) => field(a) + rect(0,0,15,10,b) + star(7.5,5,3.75,c,0,12,.53) + circle(7.5,5,2.18,b) + circle(7.5,5,1.88,c) },
    india: { label: 'India', f: ['#ff9933', '#ffffff', '#138808'],
      draw: ([a,b,c]) => field(b) + rect(0,0,30,20/3,a) + rect(0,40/3,30,20/3,c) + circle(15,10,3,'#000080') + circle(15,10,2.7,b)
        + repeat(24,i => `<path transform="rotate(${15*i} 15 10)" d="M14.9 10L15 7.3l.1 2.7z" fill="#000080"/>`) + circle(15,10,.5,'#000080') },
    japan: { label: 'Japan', f: ['#ffffff', '#bc002d', '#ffffff'], draw: ([a,b]) => field(a) + circle(15,10,6,b) }
  };
  const tricolors = {
    France: ['triV', '#002395','#ffffff','#ed2939'], Italy: ['triV','#009246','#ffffff','#ce2b37'],
    Belgium: ['triV','#000000','#fdda24','#ef3340'], Ireland: ['triV','#169b62','#ffffff','#ff883e'],
    Netherlands: ['triH','#ae1c28','#ffffff','#21468b'], 'East Germany': ['triH','#000000','#dd0000','#ffcc00'],
    'West Germany': ['triH','#000000','#dd0000','#ffcc00'], Austria: ['triH','#ed2939','#ffffff','#ed2939'],
    Poland: ['fess','#ffffff','#dc143c','#ffffff'], Indonesia: ['fess','#ce1126','#ffffff','#ffffff']
  };
  function flag(spec) {
    if (typeof spec === 'string' && Object.hasOwn(designs, spec)) return { div: spec, f: designs[spec].f.slice(), ch: '', cc: '#ffffff' };
    if (!spec || !Array.isArray(spec.f) || !spec.f.length || !spec.f.every(c => /^#[0-9a-f]{6}$/i.test(c))) return null;
    if (!States.DIVS.includes(spec.div) && !Object.hasOwn(designs,spec.div)) return null;
    return { div: spec.div, f: [spec.f[0], spec.f[1] || '#ffffff', spec.f[2] || '#000000'],
      ch: States.CHARGES.includes(spec.ch) ? spec.ch : '', cc: /^#[0-9a-f]{6}$/i.test(spec.cc) ? spec.cc : '#ffffff' };
  }
  function record(value, fallback) {
    const selected = value === undefined ? fallback : value;
    const row = typeof selected === 'string' ? { name: selected } : selected;
    return row && row.name === fallback?.name ? { ...fallback, ...row } : row;
  }
  // Negative years are BCE. 1 BCE and 1 CE are consecutive simulation years.
  const since = (year, fallback) => Number.isInteger(year) && year !== 0 ? Math.max(Sim.t, 2026 - year - (year < 0 ? 1 : 0)) : fallback;
  // The Annals read the same evidence without changing the live incumbents.
  function opening(s, id) {
    const base = (id === '1ce' ? classical : modern)[s.n] || {};
    const periodFlag = id === '1950' && typeof History1950Flags !== 'undefined' ? History1950Flags.byName[s.n] : undefined;
    return { dynasty: record(s.dynasty, base.dynasty), ruler: record(s.ruler, base.ruler), flag: s.flag ?? base.flag ?? periodFlag };
  }
  function state(P, s, id) {
    const { dynasty: house, ruler, flag: design } = opening(s, id);
    P.histLanguages = list(s.languages ?? [s.language]);
    if (!P.histLanguages.length && typeof LangData !== 'undefined') P.histLanguages = list(LangData.stateLanguages(s.n, id) || []);
    // the language of government names the state's rulers, dynasties and new towns, whoever its ruling people are
    if (typeof Lang !== 'undefined' && Lang.seedState && Lang.seedState(P, P.histLanguages, typeof Sim !== 'undefined' && Sim.deme ? Sim.deme(P.deme) : null, id) && P.dynasty?.pool) {
      const pool = [0, 1, 2, 3].map(() => Lang.name(P, 'person')).filter(Boolean); // regnal names in that language
      if (pool.length) P.dynasty.pool = pool;
    }
    const colors = id === '1950' && Object.hasOwn(tricolors, s.n) && tricolors[s.n];
    const swatch = id === '1ce' && s.color && { div: 'swatch', f: [s.color] };
    const fl = flag(design ?? (colors ? { div: colors[0], f: colors.slice(1) } : swatch));
    if (fl) P.flag = fl;
    else if (id === '1950' && typeof History1950Flags !== 'undefined') P.flag = flag('1950-unidentified');
    if (house?.name) {
      const entry = { name: house.name, from: since(house.since, since(ruler?.since, P.dynasty.from)) };
      Object.assign(P.dynasty, entry);
      Object.assign(P.dynasties[P.dynasties.length - 1], entry);
      States.E.names.add(house.name);
      if (States.houses) {
        const h = States.houses.ensureHouse(P);
        h.from = Math.max(h.from, entry.from);
        P.hsHist[P.hsHist.length - 1][1] = entry.from;
      }
    }
    if (ruler?.name) {
      const r = P.ruler, from = since(ruler.since, Sim.t);
      const age = Number.isFinite(ruler.age) ? Math.max(0, ruler.age - (from - Sim.t)) : r.age;
      Object.assign(r, { name: ruler.name, from, age, minor: age + from - Sim.t < 16 });
      r.able = r.minor ? Math.min(r.able0, .3) : r.able0;
      // Continue a regnal number when the same name appears in the succession pool.
      const m = /^(.*) ([IVX]+)$/.exec(r.name);
      const regnal = m ? m[1] : r.name;
      const numbers = 'I II III IV V VI VII VIII IX X XI XII XIII XIV XV XVI XVII XVIII XIX XX'.split(' ');
      P.dynasty.used = { [regnal]: m ? Math.max(1, numbers.indexOf(m[2]) + 1) : 1 };
      if (m && !P.dynasty.pool.includes(regnal)) P.dynasty.pool[0] = regnal;
    }
  }
  // A breakaway province keeps its capital, but its new polity may use a
  // name of the local people even if the previous rulers founded the town.
  function successor(P, parent) {
    if (parent?.speech && !P.speech && parent.deme === P.deme) P.speech = parent.speech; // a breakaway of the same people keeps the court language
    if (P.why === 'history' || P.neo || (parent ? parent.deme === P.deme : P.kind !== 'kingdom')) return;
    const speech = Lang.L.langs[Lang.L.deme[P.deme]]?.history;
    const pool = speech?.names.state || speech?.names.people;
    if (!pool) return;
    const available = pool.filter(n => !States.alive().some(Q => Q !== P && (Q.base === n || Q.name === n || Q.capName === n)));
    if (!available.length) return;
    P.base = available[Math.floor(Math.random() * available.length)];
    States.E.names.add(P.base);
    P.name = States.nameOf(P);
  }
  function languageOf(d, translate) {
    const profile = Lang.L.langs[Lang.L.deme[d.id]]?.history;
    if (profile?.languages && translate) return profile.languages.map(n => translate(n)).join(', ');
    return profile?.language || '';
  }
  return { people, state, opening, successor, languageOf, designs };
})();
if (typeof window !== 'undefined') window.HistoryIdentity = HistoryIdentity;
