// Year numbers here use the historical convention (-1 = 1 BCE). A period label
// overrides the year in the UI; the numeric boundary only orders the rows.
'use strict';
const HistoryAnnals = (() => {
  const start = { '1ce': 2025, '1950': 907 / 12 }; // the starts' game clock (history-starts.js): 1 CE and June 1950
  const bp = year => 2026 - year - (year < 0 ? 1 : 0);
  const records = { '1ce': new Map(), '1950': new Map() };
  function add(id, names, key, year, text, period) {
    for (const name of names.split('|')) {
      const book = records[id];
      if (!book.has(name)) book.set(name, []);
      book.get(name).push({ key, t: bp(year), text, ...(period && { period }) });
    }
  }
  const ancient = (...args) => add('1ce', ...args);
  const modern = (...args) => add('1950', ...args);

  // UN Commissioner's report A/1340, paras. 62–66 and annexes XV–XVII.
  // https://digitallibrary.un.org/record/704712/files/A_1340-EN.pdf
  modern('Cyrenaica', 'emirate', 1949, 'On 1 June Idris announces a Cyrenaican government with an elected parliament. Britain retains external responsibilities.');
  modern('Cyrenaica|United Kingdom|France', 'libyan-mandate', 1949, 'On 21 November the UN General Assembly calls for Cyrenaica, Tripolitania and Fezzan to form an independent Libya by 1 January 1952.');
  modern('Cyrenaica', 'cyrenaican-assembly', 1950, 'Cyrenaicans elect fifty representatives on 5 June. On 12 June Emir Idris opens the assembly, joined by ten members he appointed.', '5–12 June 1950');
  modern('Cyrenaica|United Kingdom|France', 'libyan-preparations', 1950, 'The UN Council for Libya advises Commissioner Adrian Pelt to assemble seven delegates from each territory to plan a national assembly. Idris will nominate the Cyrenaican delegation.', '14 June 1950');

  // The game advances a year at a time. These dated entries appear only
  // when the three territories actually reach the federal settlement.
  // https://cdn.un.org/unyearbook/yun/pdf/1950/1950_358.pdf
  // https://digitallibrary.un.org/record/860917/files/1951-E.pdf
  const federalSettlement = [
    ['committee',1950,'27 July 1950','The Committee of Twenty-One meets for the first time to plan representation in a Libyan national assembly.'],
    ['assembly',1950,'25 November 1950','The National Assembly meets in Tripoli with twenty delegates each from Cyrenaica, Tripolitania and Fezzan.'],
    ['government',1951,'29 March 1951','The National Assembly establishes a provisional Libyan government under Mahmud al-Muntasir.'],
    ['constitution',1951,'7 October 1951','The National Assembly promulgates a constitution for a federal monarchy with three provinces.']
  ];
  function recordLibyanSettlement(P) {
    const events = P.histAnnals?.events;
    if (!events) return;
    for (const [id,year,period,text] of federalSettlement) {
      const key = 'libyan-' + id;
      if (!events.some(e => e.key === key)) events.push({key,t:bp(year),period,text});
    }
  }

  // UK Parliament, Articles of Union art. I; Parliamentary Union; Commons Library CBP-8884.
  // https://www.parliament.uk/about/living-heritage/evolutionofparliament/legislativescrutiny/act-of-union-1707/key-dates/
  // https://researchbriefings.files.parliament.uk/documents/CBP-8884/CBP-8884.pdf
  // https://www.legislation.gov.uk/ukpga/1927/4/pdfs/ukpga_19270004_en.pdf
  // https://www.legislation.gov.uk/ukpga/Geo6/12-13-14/41/section/1/enacted
  const uk = 'United Kingdom', islands = 'United Kingdom|Ireland';
  modern(uk, 'crowns', 1603, 'James VI of Scotland inherits the English crown. England and Scotland keep their own parliaments.');
  modern(uk, 'great-britain', 1707, 'On 1 May the Acts of Union unite England and Scotland as the Kingdom of Great Britain, with one Parliament.');
  modern(islands, 'uk-union', 1801, 'The Acts of Union passed in 1800 take effect on 1 January. Great Britain and Ireland form the United Kingdom of Great Britain and Ireland.');
  modern(uk, 'windsor', 1917, 'George V adopts Windsor as the name of the royal house.');
  modern(islands, 'northern-parliament', 1921, 'George V opens the Parliament of Northern Ireland in Belfast.');
  modern(islands, 'free-state', 1922, 'The Irish Free State comes into being on 6 December. On 7 December the Parliament of Northern Ireland opts to remain in the UK.');
  modern(uk, 'titles', 1927, 'The Royal and Parliamentary Titles Act gives Parliament the title “Parliament of the United Kingdom of Great Britain and Northern Ireland”.');
  modern(uk, 'westminster', 1931, 'The Statute of Westminster extends the legislative independence of the Dominions.');
  // https://www.royal.uk/house-windsor and https://www.royal.uk/royal-archives-coronation
  modern(uk, 'george-vi', 1936, 'On 11 December George VI succeeds his brother Edward VIII following the abdication.');
  modern('Ireland', 'constitution', 1937, 'A new constitution names the state Éire, or Ireland in English, and establishes the office of president.');
  modern(uk, 'attlee', 1945, 'Clement Attlee takes office as prime minister. George VI remains head of state.');
  modern(islands, 'ireland-act', 1949, 'Ireland becomes a republic in April. The UK’s Ireland Act affirms that Northern Ireland remains in the UK while its parliament consents.');

  // UN membership chronology preserves the contemporary seat (China was represented by the ROC).
  // https://www.un.org/en/about-us/growth-in-un-membership
  modern('Argentina|Australia|Belgium|Bolivia|Brazil|Canada|Chile|Republic of China|Colombia|Costa Rica|Cuba|Czechoslovakia|Denmark|Dominican Republic|Ecuador|Egypt|El Salvador|Ethiopia|France|Greece|Guatemala|Haiti|Honduras|India|Iran|Iraq|Lebanon|Liberia|Luxembourg|Mexico|Netherlands|New Zealand|Nicaragua|Norway|Panama|Paraguay|Peru|Philippines|Poland|Saudi Arabia|Syria|Turkey|Union of South Africa|Soviet Union|United Kingdom|United States|Uruguay|Venezuela|Yugoslavia',
    'un-charter', 1945, 'An original member of the United Nations when the organization begins work.');
  for (const [year, members] of [[1946, 'Afghanistan|Iceland|Thailand|Sweden'], [1947, 'Pakistan|Yemen'], [1948, 'Burma'], [1949, 'Israel']]) {
    modern(members, 'un-admission', year, 'Admitted to the United Nations by the General Assembly.');
  }
  // https://www.nato.int/en/about-us/organization/nato-member-countries
  modern('Belgium|Canada|Denmark|France|Iceland|Italy|Luxembourg|Netherlands|Norway|Portugal|United Kingdom|United States',
    'washington', 1949, 'Signs the North Atlantic Treaty in Washington on 4 April as one of its twelve founding parties.');
  // https://www.legislation.gov.uk/ukpga/1947/23/pdfs/ukpga_19470023_en.pdf
  modern('Italy|Romania|Bulgaria|Hungary|Finland', 'paris-peace', 1947, 'Signs a peace treaty with the Allies in Paris on 10 February.');

  // Political milestones, not a uniform national birthday. Sources: Office of the Historian,
  // Guide to Country Recognition (https://history.state.gov/countries/all); CIA World Factbook,
  // Independence field (https://start.csail.mit.edu/mirror/cia.gov/library/publications/the-world-factbook/fields/2088.html).
  modern('United States', 'declaration', 1776, 'Congress adopts the Declaration of Independence on 4 July.');
  modern('Canada', 'confederation', 1867, 'Ontario, Quebec, Nova Scotia and New Brunswick enter Confederation.');
  modern('Mexico', 'independence', 1821, 'Mexican independence is secured after the war with Spain.');
  modern('Guatemala|Honduras|El Salvador|Nicaragua|Costa Rica', 'central-america', 1821, 'The Central American independence movement breaks with Spanish rule.');
  modern('Cuba', 'republic', 1902, 'The Republic of Cuba is inaugurated as the US military occupation ends.');
  modern('Haiti', 'independence', 1804, 'Haiti declares independence from France.');
  modern('Dominican Republic', 'independence', 1844, 'The Dominican Republic declares independence from Haiti.');
  modern('Panama', 'separation', 1903, 'Panama separates from Colombia.');
  modern('Argentina', 'tucuman', 1816, 'The congress at Tucumán declares the independence of the United Provinces.');
  modern('Bolivia', 'independence', 1825, 'An assembly in Upper Peru declares independence.');
  modern('Brazil', 'independence', 1822, 'Pedro declares Brazil independent of Portugal.');
  modern('Venezuela', 'declaration', 1811, 'Congress declares Venezuelan independence from Spain.');
  modern('Peru', 'declaration', 1821, 'José de San Martín proclaims Peruvian independence in Lima.');
  modern('Chile', 'declaration', 1818, 'Chile formally proclaims independence from Spain.');
  modern('Ecuador', 'separation', 1830, 'Ecuador separates from Gran Colombia.');
  modern('Paraguay', 'independence', 1811, 'A revolution in Asunción ends Spanish colonial rule.');
  modern('Uruguay', 'settlement', 1828, 'Brazil and the United Provinces agree to an independent state in the Banda Oriental.');
  modern('Albania', 'declaration', 1912, 'Albanian delegates at Vlorë declare independence from the Ottoman Empire.');
  modern('Austria', 'republic', 1918, 'A republic is proclaimed in Vienna after the collapse of the Habsburg monarchy.');
  modern('Belgium', 'declaration', 1830, 'The provisional government declares independence from the Netherlands.');
  modern('Belgium', 'leopold', 1831, 'Leopold I takes the constitutional oath as king.');
  modern('Bulgaria', 'independence', 1908, 'Bulgaria declares full independence from the Ottoman Empire.');
  modern('Czechoslovakia', 'independence', 1918, 'An independent Czechoslovak state is proclaimed in Prague.');
  modern('Denmark', 'constitution', 1849, 'The June Constitution establishes a constitutional monarchy.');
  modern('East Germany', 'republic', 1949, 'The German Democratic Republic is proclaimed on 7 October.');
  modern('West Germany', 'basic-law', 1949, 'The Basic Law is promulgated on 23 May, establishing the Federal Republic of Germany.');
  modern('Finland', 'declaration', 1917, 'Parliament approves the declaration of Finnish independence.');
  modern('France', 'fourth-republic', 1946, 'France adopts the constitution of the Fourth Republic.');
  modern('Italy', 'republic', 1946, 'Voters choose a republic in the June institutional referendum.');
  modern('Netherlands', 'munster', 1648, 'Spain recognizes the independence of the Dutch Republic at Münster.');
  modern('Norway', 'separation', 1905, 'The union with Sweden is dissolved.');
  modern('Portugal', 'republic', 1910, 'The Portuguese monarchy falls and a republic is proclaimed.');
  modern('Spain', 'civil-war', 1939, 'The Spanish Civil War ends with victory for Franco’s forces.');
  modern('Switzerland', 'federal-state', 1848, 'The federal constitution takes effect, creating a federal state.');
  modern('Iceland', 'republic', 1944, 'Iceland ends its union with the Danish crown and becomes a republic.');
  modern('Soviet Union', 'union', 1922, 'Four Soviet republics form the Union of Soviet Socialist Republics.');
  modern('Turkey', 'republic', 1923, 'The Grand National Assembly proclaims the Republic of Turkey.');
  modern('Liberia', 'declaration', 1847, 'Liberia issues its declaration of independence.');
  modern('Egypt', 'protectorate', 1922, 'Britain ends its protectorate and recognizes Egyptian independence with reserved powers.');
  modern('Union of South Africa', 'union', 1910, 'Cape Colony, Natal, Transvaal and the Orange River Colony form the Union of South Africa.');
  modern('Saudi Arabia', 'kingdom', 1932, 'Ibn Saud proclaims the Kingdom of Saudi Arabia.');
  modern('Jordan', 'independence', 1946, 'Independent Transjordan is proclaimed a kingdom under Abdullah.');
  modern('Israel', 'declaration', 1948, 'The declaration establishing the State of Israel is proclaimed on 14 May.');
  modern('Iraq', 'league', 1932, 'The British mandate ends and Iraq enters the League of Nations.');
  modern('Syria', 'evacuation', 1946, 'The last French troops leave Syria.');
  modern('Afghanistan', 'foreign-affairs', 1919, 'Afghanistan regains control of its foreign relations.');
  modern('Nepal', 'kathmandu', 1768, 'Prithvi Narayan Shah captures Kathmandu during the unification of Nepal.');
  modern('India|Pakistan', 'partition', 1947, 'Partition of British India creates the independent dominions of India and Pakistan.');
  modern('India', 'republic', 1950, 'The constitution takes effect on 26 January. India becomes a republic.');
  modern('Ceylon', 'independence', 1948, 'Ceylon becomes an independent Dominion on 4 February.');
  modern('Burma', 'independence', 1948, 'The Union of Burma becomes independent on 4 January.');
  modern('Republic of China', 'republic', 1912, 'The Republic of China is proclaimed at Nanjing.');
  modern('Republic of China', 'taiwan', 1949, 'The government of the Republic of China withdraws to Taiwan.');
  modern("People's Republic of China", 'proclamation', 1949, 'Mao Zedong proclaims the People’s Republic of China on 1 October.');
  modern('North Korea', 'republic', 1948, 'The Democratic People’s Republic of Korea is proclaimed in September.');
  modern('South Korea', 'republic', 1948, 'The government of the Republic of Korea is inaugurated in August.');
  modern('Mongolia', 'republic', 1924, 'The Mongolian People’s Republic is proclaimed.');
  modern('Japan', 'constitution', 1947, 'The postwar constitution comes into force on 3 May.');
  modern('Philippines', 'independence', 1946, 'The United States recognizes the independence of the Philippines on 4 July.');
  modern('Indonesia', 'declaration', 1945, 'Sukarno and Mohammad Hatta proclaim Indonesian independence.');
  modern('Indonesia', 'transfer', 1949, 'The Netherlands transfers sovereignty to the federal United States of Indonesia.');
  modern('New Zealand', 'dominion', 1907, 'New Zealand takes the title of Dominion.');
  modern('Australia', 'federation', 1901, 'Six colonies federate as the Commonwealth of Australia.');
  modern('Bhutan', 'monarchy', 1907, 'Ugyen Wangchuck becomes Bhutan’s first hereditary king.');

  // Ancient political and material evidence. Century labels and traditional dates are intentionally retained.
  // Met, The Year One, and Heilbrunn essays on Mauryan India, Monte Albán and Nubia;
  // Encyclopaedia Iranica, “Xiongnu”, “Tigran II”, “Carrhae”; Josephus, Jewish War II.
  ancient('Roman Empire', 'actium', -31, 'Octavian’s forces defeat Antony and Cleopatra at Actium.');
  ancient('Roman Empire', 'principate', -27, 'The Senate grants Octavian the title Augustus in the first settlement of the Principate.');
  ancient('Han dynasty', 'accession-gaozu', -202, 'Liu Bang takes the imperial title after defeating his rivals.');
  ancient('Parthian Empire', 'arsacid-era', -247, 'The Arsacid dynastic era is reckoned from this year.');
  ancient('Parthian Empire', 'carrhae', -53, 'Parthian forces defeat the Roman army of Crassus at Carrhae.');
  ancient('Xiongnu|Yuezhi', 'gansu', -176, 'The Xiongnu under Maodun defeat the Yuezhi in Gansu.');
  ancient('Judaea', 'ethnarchy', -4, 'After Herod’s death, Augustus entrusts Judaea, Samaria and Idumaea to Archelaus as ethnarch.');
  ancient('Nabataean Kingdom', 'aretas', -9, 'Aretas IV begins his reign as king of the Nabataeans.');
  ancient('Mauretania', 'juba', -25, 'Augustus places Juba II on the throne of Mauretania.');
  ancient('Armenia', 'tigranes', -55, 'The reign of Tigranes II, the Artaxiad king who expanded Armenian rule into Syria, ends.');
  ancient('Dacia', 'burebista', -44, 'Burebista dies. His kingdom breaks up into smaller territories.');
  ancient('Kush', 'rome', -25, 'Meroitic forces clash with Roman troops on the Nubian frontier.');
  ancient('Goguryeo', 'tradition', -37, 'Later Korean tradition places the beginning of Goguryeo in this year.', '37 BCE (traditional)');
  ancient('Baekje', 'tradition', -18, 'Later Korean tradition dates the beginnings of Baekje to this year.', '18 BCE (traditional)');
  ancient('Magadha', 'capital', -401, 'Pataliputra succeeds Rajagriha as the capital of Magadha.', '5th century BCE');
  ancient('Chola|Pandya|Chera', 'asoka', -201, 'Ashoka’s second rock edict names the Cholas, Pandyas and Keralaputras among his southern neighbours.', '3rd century BCE');
  ancient('Anuradhapura', 'bodhi', -201, 'Buddhist tradition records Sanghamitta bringing a cutting of the Bodhi tree to Anuradhapura.', '3rd century BCE');
  ancient('Satavahana dynasty', 'naneghat', -1, 'The Naneghat inscription commemorates royal sacrifices and names members of the Satavahana family.', '1st century BCE');
  ancient('Garamantes', 'herodotus', -401, 'Herodotus describes the Garamantes living inland in North Africa.', '5th century BCE');
  ancient('Monte Albán', 'hilltop', -500, 'A Zapotec settlement takes shape on the hilltop above the Valley of Oaxaca.', 'c. 500 BCE');

  // The base start can run without either expansion atlas. Keep these opening
  // attestations independent of the generated names in ST.found.
  const basePeople = {
    'United Kingdom': [['Windsor', 1917], ['George VI', 1936]],
    'Roman Empire': [['Julio-Claudian', -27], ['Augustus', -27]],
    'Han dynasty': [['Liu', -202], ['Emperor Ping', -1]],
    'Parthian Empire': [['Arsacid', -247], ['Phraates V', -2]],
    'United States': [['Truman administration', 1945], ['Harry S. Truman', 1945]],
    'Japan': [['Yamato'], ['Hirohito', 1926]],
    'India': [null, ['Rajendra Prasad', 1950]],
    'Republic of China': [null, ['Chiang Kai-shek', 1950]],
    "People's Republic of China": [['Communist Party of China', 1949], ['Mao Zedong', 1949]],
    'Mauretania': [null, ['Juba II', -25]],
    'Judaea': [['Herodian'], ['Herod Archelaus', -4]],
    'Nabataean Kingdom': [null, ['Aretas IV', -9]]
  };
  function person(value, fallback) {
    const name = typeof value === 'string' ? value : value?.name;
    if (value === null || (!name && !fallback)) return null;
    const since = value?.since ?? ((!name || name === fallback?.[0]) ? fallback?.[1] : null);
    return { name: name || fallback[0], since: Number.isInteger(since) && since !== 0 ? bp(since) : null };
  }
  function seed(P, s, id, S, ST) {
    if (!Object.hasOwn(start, id) || !P.histId) return;
    const defaults = basePeople[s.n] || [];
    const resolved = typeof HistoryIdentity !== 'undefined' && HistoryIdentity.opening?.(s, id);
    const people = resolved || s;
    const dynasty = person(people.dynasty, defaults[0]), ruler = person(people.ruler, defaults[1]);
    const a = P.histAnnals ||= { events: [] };
    a.t = start[id];
    a.dynasty = dynasty;
    a.ruler = ruler;
    // Separate archive shares the Annals renderer with P.log. ST.chron rolls its
    // live log at 80 entries and also sends news and events to the simulation.
    const events = new Map(a.events.map(e => [e.key, e]));
    for (const row of records[id].get(s.n) || []) events.set(row.key, { ...row });
    if (s.note || (s.representation && s.representation !== 'polity')) {
      const description = s.representation && s.representation !== 'polity'
        ? T('Map reconstruction ({type}).', { type: s.representation }) : '';
      events.set('atlas-note', { key: 'atlas-note', t: a.t, text: [description, s.note].filter(Boolean).join(' ') });
    }
    events.set('opening', { key: 'opening', t: a.t, text: T('Start of simulation records for {p}.', { p: T(s.n) }) });
    a.events = [...events.values()].sort((x, y) => y.t - x.t);
  }

  // Legacy UK saves have the RNG-generated first name in the founding name pool
  // and its usage ledger. Check both, the dynasty history and the accession time.
  // A union can copy another realm's ruler without increasing the reign count.
  function repairUK(P, ST, t0) { // t0: the save's start (76 for every save made before the June 1950 start)
    const D = P.dynasty, r = P.ruler, first = P.dynasties?.[0];
    if (!D || !r || !first || P.died !== null || P.parent || P.unionWith || P.reigns !== 1 ||
        P.dynasties.length !== 1 || P.hsReigns?.length || P.why !== 'history' ||
        D.from !== t0 || r.from !== t0 || first.from !== t0 || first.to !== null ||
        first.how !== 'founded' || first.name !== D.name || D.name === 'Windsor') return;
    const oldName = r.name.replace(/ I$/, '');
    if (!D.pool?.includes(oldName) || D.used?.[oldName] !== 1 || Object.keys(D.used).length !== 1) return;
    const H = ST.houses?.houseOf(P);
    if (H && (H.name !== D.name || H.founder !== P.id || H.par || H.from !== t0 ||
        H.ever.some(pid => pid !== P.id) || Object.values(ST.houses.houses).some(other => other.par === H.id))) return;
    if (P.hsRk && (P.hsRk[0] !== r.name || P.hsRk[1] !== t0)) return;
    if (P.hsHeir && (P.hsHeir.rn !== r.name || P.hsHeir.rf !== t0)) return;
    // George VI was born in December 1895 and was 40 at accession.
    Object.assign(r, { name: 'George VI', from: bp(1936), age: 40, minor: false });
    Object.assign(D, { name: 'Windsor', from: bp(1917) });
    D.pool[D.pool.indexOf(oldName)] = 'George';
    D.used = { George: 6 };
    Object.assign(first, { name: D.name, from: D.from });
    ST.E.names.add(D.name);
    if (H) Object.assign(H, { name: D.name, from: D.from });
    const house = H || ST.houses?.ensureHouse(P);
    const tenure = P.hsHist?.[P.hsHist.length - 1];
    if (house && tenure?.[0] === house.id) tenure[1] = D.from;
    if (P.hsRk) { P.hsRk[0] = r.name; P.hsRk[1] = r.from; }
    if (P.hsHeir) Object.assign(P.hsHeir, { rn: r.name, rf: r.from });
  }
  function backfill(S, ST) {
    const id = S.scenario;
    if (!Object.hasOwn(start, id) || typeof HistoryStarts === 'undefined') return;
    const roster = new Map(HistoryStarts.START[id].states.map(s => [s.n, s]));
    for (const P of ST.E.list) {
      if (!P.histId || P.parent || P.why !== 'history') continue;
      if (!P.histAnnals && id === '1950' && P.histId === 'United Kingdom') repairUK(P, ST, S.t0);
      seed(P, roster.get(P.histId) || { n: P.histId }, id, S, ST);
    }
  }
  // Use saved opening evidence only while displaying that opening office/line.
  // After succession the normal UI reports the new name and simulation date.
  const openingRuler = P => P.histAnnals && P.ruler && P.reigns === 1 && !P.unionWith && P.ruler.from >= P.histAnnals.t;
  const openingHouse = P => P.histAnnals && P.dynasty && P.dynasties.length === 1 && P.dynasty.from >= P.histAnnals.t;
  const entries = P => (P.histAnnals?.events || []).concat(P.log).sort((a, b) => b.t - a.t).reverse();
  return { seed, backfill, openingRuler, openingHouse, entries, recordLibyanSettlement };
})();
if (typeof window !== 'undefined') window.HistoryAnnals = HistoryAnnals;
