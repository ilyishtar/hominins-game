// Opening political geography at the outbreak of the Korean War, 25 June 1950.
// Colonial dependencies are represented by the administering polity. A map colour
// is an editorial choice; the historical flag and government are separate fields.
// Sources and decisions about divided territories are documented beside the data.
'use strict';
var HistoryModernAtlas = (() => {
  const sources = {
    boundaries: 'https://www.naturalearthdata.com/downloads/50m-cultural-vectors/50m-admin-0-map-units/',
    atlas: 'https://unstats.un.org/unsd/demographic-social/products/dyb/dybsets/1949-50%20DYB.pdf',
    population: 'https://population.un.org/wpp/',
    extract: 'https://nationsinquiry.com/datasets/population/1950',
    usCensus: 'https://www2.census.gov/library/publications/decennial/1950/population-volume-1/vol-01-04.pdf',
    census: 'https://unstats.un.org/unsd/demographic-social/products/dyb/dybsets/1953%20DYB.pdf',
    rulers: 'https://www.rulers.org/',
    flags: 'https://flaglog.com/1950',
    cities: 'https://population.un.org/wup/downloads?tab=Archive'
  };
  // UN DESA, World Population Prospects 2024, mid-year persons on modern
  // statistical boundaries. Match these to 1950 administrations below. CC BY 3.0 IGO.
  const population = {
    ABW:42738, AFG:7776176, AGO:4551869, AIA:5002, ALB:1247851, AND:5996, ARE:74512, ARG:17018036,
    ARM:1382895, ASM:19043, ATG:45444, AUS:8176750, AUT:6936449, AZE:3131972, BDI:2254938, BEL:8617441,
    BEN:2250476, BFA:4213152, BGD:41206856, BGR:7248511, BHR:117263, BHS:83487, BIH:2690410, BLR:7127595,
    BLZ:69073, BMU:37214, BOL:3089969, BRA:53408551, BRB:209917, BRN:48297, BTN:169982, BWA:413697,
    CAF:1438057, CAN:13741747, CHE:4692641, CHL:6628577, CHN:544044358, CIV:2735180, CMR:4330084, COD:12294287,
    COG:835261, COK:14693, COL:11766988, COM:161938, CPV:184972, CRI:926758, CUB:5924511, CUW:101770,
    CYM:7002, CYP:493871, CZE:8916711, DEU:69847782, DJI:62331, DMA:50196, DNK:4268404, DOM:2379894,
    DZA:9018426, ECU:3516791, EGY:21148164, ERI:814866, ESP:28077049, EST:1102042, ETH:17670412, FIN:4008407,
    FJI:309514, FRA:41883119, FRO:31664, FSM:32106, GAB:472842, GBR:50121017, GEO:3497441, GHA:5080664,
    GIB:21656, GIN:3013177, GMB:306736, GNB:543627, GNQ:226563, GRC:7651079, GRD:77261, GRL:23209,
    GTM:3097198, GUM:60776, GUY:418038, HKG:1978342, HND:1558938, HRV:3864990, HTI:3265707, HUN:9337880,
    IDN:68799025, IMN:55089, IND:346278821, IRL:2912654, IRN:16510553, IRQ:5653350, ISL:142667, ISR:1289236,
    ITA:46391673, JAM:1407206, JOR:438802, JPN:86443277, KAZ:6787149, KEN:5769185, KGZ:1751139, KHM:4375257,
    KIR:37846, KNA:47232, KOR:19757321, KWT:153958, LAO:1684550, LBN:1349350, LBR:918902, LBY:1131460,
    LCA:92991, LIE:13764, LKA:7811047, LSO:579551, LTU:2432995, LUX:296570, LVA:1918720, MAC:196654,
    MAF:2984, MAR:8935450, MCO:19666, MDA:2528360, MDG:3956073, MDV:74448, MEX:27587939, MHL:12996,
    MKD:1248683, MLI:4696911, MLT:294680, MMR:17737117, MNE:402512, MNG:781688, MNP:7111, MOZ:5910225,
    MRT:657715, MSR:12944, MUS:525558, MWI:2950300, MYS:6098283, NAM:514591, NCL:63790, NER:2597810,
    NGA:37283010, NIC:1331439, NIU:4497, NLD:10113757, NOR:3265191, NPL:8396603, NRU:3407, NZL:1911263,
    OMN:456988, PAK:35849260, PAN:860850, PER:7677414, PHL:18849528, PLW:7474, PNG:1543429, POL:24780161,
    PRI:2229089, PRK:11116736, PRT:8418877, PRY:1504344, PSE:944624, PYF:64343, QAT:24283, ROU:16397279,
    RUS:103392360, RWA:2157097, SAU:1703271, SDN:6189910, SEN:2555369, SGP:1013313, SLB:108634, SLE:1999623,
    SLV:2183506, SMR:12947, SOM:2213131, SRB:6009201, SSD:2493283, STP:60874, SUR:195565, SVK:3465747,
    SVN:1446358, SWE:7016565, SWZ:271655, SXM:1450, SYC:38284, SYR:3612081, TCA:5038, TCD:2525454,
    TGO:1399600, THA:20428402, TJK:1528308, TKM:1269180, TLS:414762, TON:49660, TTO:648774, TUN:3608985,
    TUR:21021140, TUV:4765, TWN:7596530, TZA:7625155, UGA:5750913, UKR:37310887, URY:2234412, USA:154202680,
    UZB:6239904, VAT:880, VCT:61663, VEN:5488850, VGB:7372, VIR:27081, VNM:25100738, VUT:51541,
    WSM:88281, XKX:778481, YEM:4616780, ZAF:13038491, ZMB:2321302, ZWE:2790905,
  };

  // Each map unit belongs to one census district. Units with a common WPP
  // estimate share a key; this prevents double-counting metropolitan France,
  // the UK, Belgian regions, the Yugoslav republics, or Baltic islands.
  const aliases = {
    WLS:'GBR', SCT:'GBR', NIR:'GBR', ENG:'GBR', FXX:'FRA', BFR:'BEL', BWR:'BEL', BCR:'BEL',
    PAZ:'PRT', PMD:'PRT', PRX:'PRT', PNX:'PNG', PNB:'PNG', BHF:'BIH', BIS:'BIH',
    SRS:'SRB', SRV:'SRB', KOS:'XKX', GEG:'GEO', TZZ:'TZA', ALD:'FIN', SDS:'SSD',
    CYN:'CYP', ACA:'ATG', ACB:'ATG', KAS:'KASHMIR'
  };

  // The keys here are 1950 census districts, not present-day sovereign states.
  const roster = {
    Guatemala:'GTM', Cuba:'CUB', Ecuador:'ECU', Bolivia:'BOL', Paraguay:'PRY', Uruguay:'URY',
    Colombia:'COL', Venezuela:'VEN', Peru:'PER', Chile:'CHL', Argentina:'ARG', Brazil:'BRA',
    Mexico:'MEX', Canada:'CAN', 'United States':'US48 ALASKA HAWAII PRI VIR GUM ASM FSM MHL MNP PLW RYUKYU CANAL',
    Liberia:'LBR', Ethiopia:'ETH', Egypt:'EGY GAZ', 'Union of South Africa':'ZAF NAM',
    Israel:'ISR', Jordan:'JOR WEB', Syria:'SYR', Iraq:'IRQ', Yemen:'NORTHY', 'Saudi Arabia':'SAU',
    Ireland:'IRL', Switzerland:'CHE', Austria:'AUT', Denmark:'DNK GRL FRO',
    Belgium:'BEL COD RWA BDI', Netherlands:'NLD SUR ABW CUW SXM NLY WESTPAPUA',
    Portugal:'PRT AGO MOZ GNB CPV STP TLS MAC GOA',
    Albania:'ALB', Greece:'GRC', Bulgaria:'BGR', Hungary:'HUN', Czechoslovakia:'CZE SVK',
    Romania:'ROU', Yugoslavia:'SRB BIH HRV MNE SVN MKD XKX', Finland:'FIN', Norway:'NOR NSV NJM',
    Sweden:'SWE', Poland:'POL', 'East Germany':'DDR', 'West Germany':'FRG',
    Italy:'ITA SOMIT', Spain:'ESP SAH GNQ RIF IFNI', Cyrenaica:'CYRENAICA',
    'United Kingdom':'GBR JAM TTO BRB BHS BLZ GUY BMU CYM TCA AIA VGB MSR LCA KNA VCT GRD DMA ATG FLK SHN PCN IMN JEY GGY GIB MLT CYP NGA GHA GMB SLE KEN UGA TZA MWI ZMB ZWE LSO BWA SWZ SDN SSD ERI SOMUK LIBUK MYS SGP HKG BRN BHR KWT QAT ARE ADEN MUS SYC MDV FJI SLB KIR TUV TON CXR CCK IOT CAMUK',
    France:'FRA DZA MAR TUN SEN MRT MLI GIN CIV BFA BEN NER TGO TCD CAF COG GAB CAMFR DJI MDG COM MYT REU VNM LAO KHM POND FEZZAN GUF GLP MTQ MAF BLM SPM PYF NCL WLF ATF',
    Turkey:'TUR', Afghanistan:'AFG', Pakistan:'PAK BGD', Iran:'IRN', Nepal:'NPL', Ceylon:'LKA',
    Burma:'MMR', Thailand:'THA', 'Republic of China':'TWN', 'North Korea':'PRK', 'South Korea':'KOR',
    Mongolia:'MNG', Japan:'JAPAN', Philippines:'PHL', Indonesia:'EASTINDIES',
    'New Zealand':'NZL WSM COK NIU TKL', Australia:'AUS PNG NRU NFK HMD ATC', India:'INDIA KASHMIR',
    "People's Republic of China":'MAINCHINA',
    'Soviet Union':'RUS UKR BLR MDA EST LVA LTU ARM AZE GEO KAZ UZB TKM KGZ TJK',
    Iceland:'ISL', Luxembourg:'LUX', Lebanon:'LBN', Bhutan:'BTN', Sikkim:'SIKKIM', Tibet:'TIBET',
    'Muscat and Oman':'OMN', Haiti:'HTI', 'Dominican Republic':'DOM', Panama:'PANAMA',
    Honduras:'HND', 'El Salvador':'SLV', Nicaragua:'NIC', 'Costa Rica':'CRI',
    'Saar Protectorate':'SAAR', 'West Berlin':'WBERLIN', 'Free Territory of Trieste':'TRIESTE',
    'New Hebrides':'VUT', Monaco:'MCO', Andorra:'AND', Liechtenstein:'LIE', 'San Marino':'SMR', 'Vatican City':'VAT'
  };
  // New states follow the same regime/industry/development fields as S5.
  const additions = [
    ['Cyrenaica',32.12,20.07,'Benghazi','constitutional',.02,.2],
    ['Iceland',64.146,-21.94,'Reykjavík','liberal',.28,.85],
    ['Luxembourg',49.61,6.13,'Luxembourg','constitutional',.75,.95],
    ['Lebanon',33.89,35.50,'Beirut','liberal',.12,.55],
    ['Bhutan',27.59,89.88,'Punakha','monarchy',.01,.15],
    ['Sikkim',27.33,88.61,'Gangtok','monarchy',.01,.15],
    ['Tibet',29.65,91.12,'Lhasa','theocracy',.01,.15],
    ['Muscat and Oman',23.62,58.59,'Muscat','monarchy',.02,.18],
    ['Haiti',18.54,-72.34,'Port-au-Prince','junta',.02,.22],
    ['Dominican Republic',18.48,-69.90,'Ciudad Trujillo','oneparty',.05,.35],
    ['Panama',8.98,-79.52,'Panama City','liberal',.12,.45],
    ['Honduras',14.07,-87.19,'Tegucigalpa','oneparty',.03,.30],
    ['El Salvador',13.70,-89.19,'San Salvador','junta',.06,.35],
    ['Nicaragua',12.14,-86.25,'Managua','oneparty',.03,.30],
    ['Costa Rica',9.93,-84.08,'San José','liberal',.07,.5],
    ['Saar Protectorate',49.23,7.00,'Saarbrücken','liberal',.65,.95],
    ['West Berlin',52.49,13.34,'West Berlin','liberal',.6,.95],
    ['Free Territory of Trieste',45.65,13.77,'Trieste','junta',.45,.8],
    ['New Hebrides',-17.74,168.32,'Port Vila','colonial',.01,.2],
    ['Monaco',43.74,7.42,'Monaco','monarchy',.25,.85],
    ['Andorra',42.51,1.52,'Andorra la Vella','monarchy',.03,.6],
    ['Liechtenstein',47.14,9.52,'Vaduz','constitutional',.3,.8],
    ['San Marino',43.94,12.45,'San Marino','liberal',.1,.65],
    ['Vatican City',41.90,12.45,'Vatican City','theocracy',.1,.85]
  ];

  // Local allocations of WPP areas split by a 1950 administrative boundary.
  // Rounded allocations are estimates. The complementary district is always a
  // subtraction so the opening world total is conserved through each partition.
  const estimates = {...population};
  function split(code, allocations, remainder) {
    let balance = population[code];
    for (const [district, count] of Object.entries(allocations)) {
      estimates[district] = count;
      balance -= count;
    }
    estimates[remainder] = balance;
  }
  split('USA', {ALASKA:128643, HAWAII:499794}, 'US48');
  split('DEU', {DDR:18388000, WBERLIN:2146952, SAAR:948716}, 'FRG');
  split('IND', {GOA:637000, POND:310000, SIKKIM:138000}, 'INDIA');
  split('CHN', {TIBET:1150000}, 'MAINCHINA');
  split('IDN', {WESTPAPUA:650000}, 'EASTINDIES');
  split('JPN', {RYUKYU:915000}, 'JAPAN');
  split('YEM', {ADEN:850000}, 'NORTHY');
  split('CMR', {CAMUK:800000}, 'CAMFR');
  // UN Yearbook 1950, p. 345, puts Cyrenaica at roughly 300,000.
  split('LBY', {CYRENAICA:300000, FEZZAN:59000}, 'LIBUK');
  split('MAR', {RIF:900000, IFNI:40000}, 'MAR');
  split('PSE', {GAZ:247000}, 'WEB');
  split('SOM', {SOMUK:625000}, 'SOMIT');
  split('PAN', {CANAL:51827}, 'PANAMA');
  // Approximate Zone A's contribution to the statistical Italy total. Zone
  // B's smaller Slovenian/Croatian population is still in the Yugoslav ledger.
  split('ITA', {TRIESTE:290000}, 'ITA');
  Object.assign(estimates, {SAH:16000, JEY:57000, GGY:45000, FLK:2239,
    SHN:4700, WLF:8900, MYT:23000, REU:248000, GLP:210000, MTQ:222000,
    GUF:25000, SPM:4600, BLM:2300, NLY:8600, TKL:1700, NSV:3100,
    IOT:1100, CXR:2000, CCK:1800, NFK:1000, PCN:160, NJM:0, ATC:0, HMD:0, ATF:0, KASHMIR:0});
  // National borders enclose the historical overlays. Coordinates follow the
  // yearbook maps to roughly one simulation cell. No rectangle claims its
  // neighbour across an international frontier.
  function inside(lat, lon, ring) {
    let hit = false;
    for (let i=0,j=ring.length-1; i<ring.length; j=i++) {
      const [a,x] = ring[i], [b,y] = ring[j];
      if ((a>lat) !== (b>lat) && lon < x + (lat-a)*(y-x)/(b-a)) hit = !hit;
    }
    return hit;
  }
  const eastGermany = [[55,10.85],[53.84,10.75],[53.35,10.75],[53.15,11.58],
    [52.91,11.41],[52.88,10.82],[52.52,10.98],[52.20,11.09],[52.00,10.56],
    [51.64,10.66],[51.58,10.37],[51.36,9.93],[51.16,10.19],[50.99,10.24],
    [50.82,9.94],[50.63,10.03],[50.55,10.22],[50.40,10.39],[50.37,10.70],
    [50.22,10.72],[50.38,11.11],[50.25,11.25],[50.42,11.51],[50.39,11.99],
    [50.23,12.10],[50.17,12.23],[49.95,12.45],[50,16],[55,16]];
  const tibet = [[27.5,87],[29.5,80],[33,78.4],[35.1,79.5],[35.8,83],
    [35.8,89],[34.2,91],[33.7,92.3],[32.7,93.5],[32.55,96.1],[32,97.0],
    [31.8,98.7],[29,98.7],[28,97.4],[27.3,93],[27.3,89]];
  const aden = [[12,42],[12.75,43.45],[13.0,43.80],[13.33,44.30],[13.86,44.49],
    [14.05,44.88],[13.83,45.14],[14.34,45.50],[14.52,46.07],[14.87,45.99],
    [15.16,45.55],[15.65,46.5],[16.96,47.0],[19.1,49],[20,55],[11,55]];
  const sikkim = [[27.08,88.05],[27.24,88.01],[27.9,88.12],[28.14,88.62],
    [27.87,88.89],[27.29,88.88],[27.04,88.61]];
  const southernCameroons = [[4.05,8.49],[4.10,9.25],[4.65,9.63],[5.07,9.75],
    [5.69,10.17],[5.83,10.58],[6.27,10.80],[6.99,11.24],[7.15,10.9],[7.15,8.3]];
  // Approximate provincial boundaries at one-degree resolution. Ghadames
  // belonged to the French administration, and Kufra to Cyrenaica.
  // UN Geospatial, May 1950: https://digitallibrary.un.org/record/705676
  const cyrenaica = [[35,18.83],[30.4,18.83],[30,19.08],[29.67,18.5],[18,18.5],[18,26],[35,26]];
  const fezzan = [[31,8],[31,12.25],[28,12.25],[28,18.5],[18,18.5],[18,8]];
  // 1912 convention, art. II: Cape Juby lay between the lower Draa and
  // 27°40' N, west of 8°40' W. The census groups both protectorate zones.
  // https://www.cia.gov/readingroom/docs/CIA-RDP61-00391R000200240015-7.pdf
  const capeJuby = [[27+2/3,-14],[28.7,-14],[28.68,-11.12],[28.49,-10.99],
    [28.57,-10.67],[28.51,-10.3],[28.59,-9.87],[28.58,-9.55],[28.72,-9.15],
    [28.83,-8-2/3],[27+2/3,-8-2/3]];
  const goa = [[15.81,73.80],[15.62,74.25],[15.00,74.34],[14.88,74.06],[15.34,73.71]];
  const saar = [[49.05,6.66],[49.41,6.36],[49.63,6.55],[49.60,7.20],[49.35,7.40],[49.13,7.18]];
  function historicalDistrict(unit, lat, lon) {
    switch (unit) {
      case 'USA': return lat > 50 ? 'ALASKA' : lat < 24 && lon < -150 ? 'HAWAII' : 'US48';
      case 'DEU':
        if (lat>52.36 && lat<52.63 && lon>13.09 && lon<13.39) return 'WBERLIN';
        if (inside(lat,lon,saar)) return 'SAAR';
        return inside(lat,lon,eastGermany) ? 'DDR' : 'FRG';
      case 'CHN': return inside(lat,lon,tibet) ? 'TIBET' : 'MAINCHINA';
      case 'PRK': case 'KOR': return lat >= 38 ? 'PRK' : 'KOR';
      case 'IND':
        if (inside(lat,lon,sikkim)) return 'SIKKIM';
        if (inside(lat,lon,goa) || (Math.abs(lat-20.41)<.04 && Math.abs(lon-72.84)<.04)
          || (Math.abs(lat-20.71)<.025 && Math.abs(lon-70.98)<.055)
          || (Math.abs(lat-20.18)<.08 && Math.abs(lon-73.04)<.09)) return 'GOA';
        if ([[11.93,79.81],[10.93,79.83],[11.70,75.54],[16.73,82.21]].some(([y,x]) =>
          Math.abs(lat-y)<.065 && Math.abs(lon-x)<.06)) return 'POND';
        return 'INDIA';
      case 'IDN': return lon>=129.25 && lat>-9.5 && lat<1 && (lon>=131 || lat>-2.5 && lat<-0.0) ? 'WESTPAPUA' : 'EASTINDIES';
      case 'JPN': return lat<30 || (lon>140 && lat<32) ? 'RYUKYU' : 'JAPAN';
      case 'YEM': return inside(lat,lon,aden) || lon>49 ? 'ADEN' : 'NORTHY';
      case 'SOM': return 'SOMIT';
      case 'SOL': return 'SOMUK';
      case 'LBY':
        if (inside(lat,lon,cyrenaica)) return 'CYRENAICA';
        return inside(lat,lon,fezzan) ? 'FEZZAN' : 'LIBUK';
      case 'CMR': return inside(lat,lon,southernCameroons) ? 'CAMUK' : 'CAMFR';
      case 'MAR':
        // Natural Earth divides Western Sahara at the modern berm. Both
        // sides south of the parallel were Spanish in 1950. Testing only
        // MAR/SAH retains the coastline and the Mauritanian/Algerian edges.
        if (lat<27+2/3 && lon<=-8-2/3) return 'SAH';
        if (lat>34.89 && lon<-2 || inside(lat,lon,capeJuby)) return 'RIF';
        if (lat>29.05 && lat<29.58 && lon<-9.91) return 'IFNI';
        return 'MAR';
      case 'PAN': return inside(lat,lon,[[8.88,-79.63],[9.29,-80.02],[9.40,-79.96],
        [9.35,-79.84],[9.18,-79.69],[8.98,-79.55]]) ? 'CANAL' : 'PANAMA';
      case 'ITA': return lat>45.56 && lat<45.81 && lon>13.58 && lon<13.91 ? 'TRIESTE' : 'ITA';
      case 'ISR': return lat>32.73 && lon>35.70 ? 'SYR' : 'ISR'; // Golan, Syrian in 1950
      case 'SGS': return 'FLK';
      default: return aliases[unit] || unit;
    }
  }

  // Create scan-line intersections for one latitude at a time. Shells and
  // holes share even/odd parity within each polygon. Longitude lookup is a
  // binary search; repeated cells at the same latitude reuse the intervals.
  function indexGeography(polygons) {
    const bands = Array.from({length:180}, () => []);
    const bounds = new Map();
    for (const [unit, ...rings] of polygons) {
      if (unit==='ATA') continue;
      const box = bounds.get(unit) || [90,-90,180,-180];
      bounds.set(unit,box);
      const byBand = new Map();
      for (const ring of rings) for (let i=2; i<ring.length; i+=2) {
        const x=ring[i-2]/1000, y=ring[i-1]/1000, u=ring[i]/1000, v=ring[i+1]/1000;
        box[0]=Math.min(box[0],y); box[1]=Math.max(box[1],y);
        box[2]=Math.min(box[2],x); box[3]=Math.max(box[3],x);
        if (v===y) continue;
        const lo=Math.min(v,y), hi=Math.max(v,y);
        const edge=[lo,hi,x,y,(u-x)/(v-y)];
        for (let b=Math.floor(lo)+90; b<Math.ceil(hi)+90; b++) {
          if (!byBand.has(b)) byBand.set(b,[]);
          byBand.get(b).push(edge);
        }
      }
      for (const [b,edges] of byBand) bands[b].push([unit,edges]);
    }
    const cache = new Map();
    function row(lat) {
      if (cache.has(lat)) return cache.get(lat);
      const spans=[];
      for (const [unit,edges] of bands[Math.floor(lat)+90] || []) {
        const xs=[];
        for (const [lo,hi,x,y,slope] of edges) if (lat>=lo && lat<hi) xs.push(x+(lat-y)*slope);
        xs.sort((a,b)=>a-b);
        for (let i=1;i<xs.length;i+=2) spans.push([xs[i-1],xs[i],unit]);
      }
      spans.sort((a,b)=>a[0]-b[0]);
      if (cache.size>=1024) cache.delete(cache.keys().next().value);
      cache.set(lat,spans);
      return spans;
    }
    function unitAt(lat,lon) {
      const spans=row(lat);
      let lo=0,hi=spans.length;
      while (lo<hi) {
        const mid=(lo+hi)>>>1;
        if (spans[mid][0]<=lon) lo=mid+1;
        else hi=mid;
      }
      const span=spans[lo-1];
      return span && lon<span[1] ? span[2] : null;
    }
    return {bounds,unitAt};
  }

  const extraBounds = {
    US48:[24,50,-125,-66], ALASKA:[51,72,-180,-129], HAWAII:[18.9,22.3,-160.4,-154.7],
    DDR:[50.1,54.7,9.9,15.1], FRG:[47.2,55.1,5.8,13.9], SAAR:[49,49.7,6.3,7.5],
    WBERLIN:[52.36,52.64,13.09,13.40], TRIESTE:[45.55,45.81,13.58,13.91],
    MAINCHINA:[18.1,53.6,73.5,135.1], TIBET:[27.4,35.8,78.3,98.8],
    INDIA:[8,36,68,97.5], SIKKIM:[27,28.2,88,89], POND:[10.85,16.8,75.5,82.3],
    GOA:[14.8,20.8,70.9,74.4], JAPAN:[30,45.6,129,146], RYUKYU:[24,29.9,122,131.5],
    EASTINDIES:[-11,6,95,130], WESTPAPUA:[-9.5,1,129,141],
    NORTHY:[12.7,18,42,47.5], ADEN:[12,19.1,43,54.6], SOMIT:[-1.7,12,40.9,51.5],
    SOMUK:[8,11.5,42.5,49.2], CAMUK:[4,7.2,8.4,11.2], CAMFR:[1.6,13.1,8.6,16.3],
    LIBUK:[28,33.2,9.2,19.1], FEZZAN:[21,31,9,18.5], CYRENAICA:[19,33.2,18.5,25.2],
    SAH:[20.75,27+2/3,-17.2,-8.66], RIF:[27+2/3,35.96,-13.2,-2.1],
    IFNI:[29,29.6,-10.3,-9.9], CANAL:[8.9,9.4,-80.1,-79.5], PANAMA:[7.1,9.7,-83.1,-77.1],
    GIB:[36.10,36.16,-5.36,-5.33]
  };
  // In the simulation a land cell represents a whole degree. Sample inside its
  // footprint when the physical coastline falls between its centre and land.
  // Other coordinates (towns and probes) use the original polygons.
  const shoreOffsets = [];
  for (const d of [.18,.36,.48]) for (const [dy,dx] of [[0,-1],[0,1],[-1,0],[1,0],[-1,-1],[-1,1],[1,-1],[1,1]]) {
    shoreOffsets.push([dy*d,dx*d]);
  }
  const peopleByArea = {
    westeu:'GBR IRL FRA BEL NLD PRT ESP ITA CHE AUT FRG WBERLIN SAAR TRIESTE LUX LIE MCO VAT SMR AND IMN JEY GGY MLT GIB',
    nordic:'ISL DNK NOR FIN SWE FRO NSV', easteu:'DDR POL CZE SVK ROU HUN BGR ALB GRC HRV SVN SRB BIH XKX MKD MNE',
    russians:'UKR BLR MDA RUS EST LVA LTU', sibeu:'KAZ ARM AZE GEO UZB TKM TJK KGZ',
    turks:'TUR IRQ IRN OMN NORTHY ADEN SAU AFG ARE QAT KWT BHR SYR LBN ISR WEB GAZ JOR CYP',
    nafr:'DZA TUN MAR LIBUK CYRENAICA FEZZAN RIF IFNI SAH', egypt:'EGY',
    westafr:'NGA GHA GMB SLE LBR GIN GNB SEN MLI MRT CIV BFA BEN NER TGO CPV',
    centafr:'COD COG CAF GAB TCD CAMUK CAMFR GNQ STP', eastafr:'ETH ERI SOMUK SOMIT DJI TZA KEN UGA BDI RWA SSD SDN',
    southafr:'ZAF NAM ZWE ZMB LSO BWA SWZ MWI MOZ AGO', madagascar:'MDG',
    southasia:'INDIA PAK BGD NPL LKA MDV GOA POND', chinese:'MAINCHINA TWN HKG MAC',
    tibet:'TIBET MNG SIKKIM BTN', koreans:'PRK KOR', japanese:'JAPAN RYUKYU',
    mainsea:'MMR THA KHM LAO VNM', islsea:'EASTINDIES PHL MYS BRN SGP TLS',
    oceania:'WESTPAPUA PNG SLB VUT FJI NCL WSM TON TUV KIR FSM MHL PLW GUM MNP NRU',
    polynesia:'NZL COK NIU TKL WLF PYF ASM', aus:'AUS NFK',
    northam:'US48 ALASKA CAN BMU', arcam:'GRL',
    mexicans:'MEX GTM SLV HND NIC CRI PANAMA CANAL BLZ', carib:'PRI JAM CUB HTI DOM TTO BRB BHS ABW CUW SXM VGB VIR DMA LCA ATG GRD VCT KNA TCA CYM AIA MSR GLP MTQ MAF BLM',
    andeans:'PER ECU BOL COL VEN', brazil:'BRA', rioplata:'ARG CHL URY PRY'
  };

  function configure(H) {
    H.atlasDate='1950-06-25';
    const geo=indexGeography(HistoryModernGeography);
    const owner=new Map(), districtIndex=new Map(), peoples=new Map();
    const boxes=new Map(Object.entries(extraBounds));
    for (const [unit,b] of geo.bounds) {
      const key=aliases[unit] || unit;
      if (extraBounds[key]) continue;
      const old=boxes.get(key);
      boxes.set(key,old ? [Math.min(old[0],b[0]), Math.max(old[1],b[1]),
        Math.min(old[2],b[2]), Math.max(old[3],b[3])] : b);
    }
    for (const [id,keys] of Object.entries(peopleByArea)) for (const key of keys.split(' ')) peoples.set(key,id);
    const states=new Map(H.states.map(s=>[s.n,s]));
    for (const [n,lat,lon,city,form,ind,dev] of additions) {
      if (states.has(n)) continue;
      const s={n,cap:[lat,lon,city],ind,dev};
      if (['monarchy','theocracy'].includes(form)) s.gov=form;
      else if (form!=='colonial') s.reg=form;
      H.states.push(s);
      states.set(n,s);
    }
    for (const [name,keys] of Object.entries(roster)) {
      const s=states.get(name);
      if (!s) throw new Error('Missing modern atlas state: '+name);
      s.parts=keys.split(' ').map((key,i)=>{
        if (owner.has(key) || estimates[key] == null || !boxes.has(key)) throw new Error('Invalid census district: '+key);
        owner.set(key,name);
        districtIndex.set(key,i);
        return [boxes.get(key),estimates[key]/1e6];
      });
      if (s.parts.length===1) s.pop=s.parts[0][1];
      else delete s.pop;
    }
    states.get('Yemen').cap=[13.58,44.02,'Taiz'];
    Object.assign(states.get('Cyrenaica'), {
      founded:1949, client:'United Kingdom', dynasty:{name:'Senussi',since:1949},
      ruler:{age:61}, unMember:false, languages:['Arabic']
    });
    // The earlier rounded longitude puts the Israeli government in the
    // Jordanian sector. Keep the West Jerusalem seat and the eastern city distinct.
    states.get('Israel').cap=[31.78,35.20,'Jerusalem'];
    // These notes travel with the roster into the historical annals.
    const administration = {
      Cyrenaica:'Emir Idris governs from Benghazi. Britain retains responsibility for defence and foreign affairs. Tripolitania is under British administration and France administers Fezzan and Ghadames.',
      Spain:'Spanish Sahara comprises Saguia el Hamra and Río de Oro. North of it, Spain administers the southern Moroccan protectorate at Cape Juby and the separate enclave of Ifni.',
      'United States':'Alaska and Hawaii were territories. The United States also administered Guam, Puerto Rico, the Canal Zone and the Ryukyu Islands.',
      Denmark:'Greenland was a Danish colony. The Faroe Islands had home rule.',
      Tibet:'The Lhasa government still administered central Tibet in June 1950. The eastern extent shown is approximate.',
      Japan:'Under Allied occupation. The main islands retain the Japanese civil government and the Ryukyus have a separate US administration.',
      Pakistan:'The two wings are West Pakistan and East Bengal. The eastern provincial capital was Dacca.',
      France:'French Union totals include the associated states of Vietnam, Laos and Cambodia. The map represents their administrative affiliation during the Indochina War.',
      'West Berlin':'The western Allied sectors had a separate city administration. West Berlin was under Allied authority.',
      'East Germany':'East Berlin was the seat of the GDR government and remained under four-power occupation arrangements.',
      'Free Territory of Trieste':'Trieste city and Zone A were under British–American military administration. Yugoslavia administered Zone B.',
      'New Hebrides':'The islands were an Anglo-French condominium.',
      Jordan:'In Palestine, Jordan administered the West Bank, including East Jerusalem, following its April 1950 annexation.',
      Egypt:'In Palestine, the Gaza Strip was under Egyptian administration. The All-Palestine Government claimed authority, while Egypt exercised control. Anglo-Egyptian Sudan is grouped with its British administration in the census.',
      Indonesia:'The federal Republic of the United States of Indonesia lasted until August 1950. Western New Guinea remained under Dutch administration.'
    };
    for (const [name,note] of Object.entries(administration)) states.get(name).note=note;
    const nato=H.blocs?.find(b=>b.lead==='United States');
    if (nato) for (const n of ['Iceland','Luxembourg']) if (!nato.mem.includes(n)) nato.mem.push(n);

    // A one-cell cache also shares a coordinate across all three callbacks.
    let lastLat, lastLon, lastDistrict;
    // Exact municipal reference points on quays and reclaimed land can fall
    // seaward of a generalized shore. They identify places, not surrounding cells.
    const portDistricts = new Map();
    const port = (lat,lon,key) => portDistricts.set(lat+','+lon,key);
    for (const [key,points] of Object.entries({
      SAH:[[23.72,-15.96]], // Villa Cisneros, on the Río de Oro peninsula
      US48:[[40.71,-74.01],[25.775,-80.194]], PRI:[[18.47,-66.11]], ALASKA:[[58.30,-134.42]],
      CAN:[[46.81,-71.21],[44.65,-63.57]], BRA:[[-1.46,-48.50],[-12.97,-38.51],[-22.9,-43.2]],
      BRB:[[13.10,-59.62]], BLZ:[[17.50,-88.19]], MYS:[[5.42,100.33],[5.982,116.077]], NGA:[[6.45,3.39]],
      ADEN:[[12.79,45.03]], FJI:[[-18.14,178.44]], DJI:[[11.59,43.15]], MAC:[[22.20,113.54]],
      GOA:[[15.50,73.83]], GRL:[[64.18,-51.72]], SOMIT:[[2.04,45.34]], TUR:[[41.01,28.98],[42.03,35.15]],
      ARE:[[25.27,55.31]], ITA:[[45.44,12.33]], HRV:[[43.51,16.44]], PHL:[[7.07,125.61]], AUS:[[-42.88,147.33],[-12.463,130.842]],
      ISR:[[32.79,34.99],[31.78,35.20]], INDIA:[[18.94,72.84]], MAINCHINA:[[20.04,110.34],[36.067,120.32]],
      KOR:[[35.10,129.04]], EASTINDIES:[[-7.25,112.75],[-5.135,119.414]], WSM:[[-13.83,-171.75]],
      MCO:[[43.74,7.42]], VAT:[[41.90,12.45]], LBR:[[6.3,-10.8]], DNK:[[55.7,12.6]],
      GNB:[[11.859,-15.585]], JAPAN:[[37.918,139.044]],
      PRT:[[38.7,-9.1]], LKA:[[6.9,79.85]], LBN:[[33.89,35.50]]
    })) for (const [lat,lon] of points) port(lat,lon,key);
    function locate(lat,lon) {
      if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat)>=90) return null;
      if (lon<-180 || lon>=180) lon=((lon+180)%360+360)%360-180;
      if (lat===lastLat && lon===lastLon) return lastDistrict;
      let unit=geo.unitAt(lat,lon), y=lat, x=lon;
      // Surveyed land fractions in world.js put these islands in cells whose
      // centres can lie offshore. Match precisely those grid centres.
      if ((lat===35.5 || lat===36.5) && lon===14.5) unit='MLT';
      if (lat===13.5 && lon===144.5) unit='GUM';
      if (lat===26.5 && lon===127.5) unit='JPN';
      if (lat===-17.5 && lon===168.5) unit='VUT'; // Efate, New Hebrides
      if (!unit && lat%1!==0 && Math.abs(lat%1)===.5 && Math.abs(lon%1)===.5) {
        for (const [dy,dx] of shoreOffsets) {
          y=lat+dy; x=lon+dx;
          unit=geo.unitAt(y,x);
          if (unit) break;
        }
      }
      lastLat=lat; lastLon=lon;
      lastDistrict=portDistricts.get(lat+','+lon) ?? (unit ? historicalDistrict(unit,y,x) : null);
      return lastDistrict;
    }
    // Display samples use the actual shore. Only simulation cells and town probes
    // need locate()'s offshore allowances.
    H.mapOwnerAt = (lat,lon) => {
      const unit = geo.unitAt(lat,lon);
      return unit ? owner.get(historicalDistrict(unit,lat,lon)) : null;
    };
    H.regionLabelAt = (lat,lon) => {
      if (lat<31 || lat>33 || lon<34 || lon>36) return '';
      const unit=geo.unitAt(lat,lon);
      return unit==='GAZ' ? 'Gaza Strip, Palestine' : unit==='WEB' ? 'West Bank, Palestine' : '';
    };
    H.mapNames = Object.keys(roster).sort();
    H.areaAt=locate;
    H.ownerAt=(lat,lon)=>owner.get(locate(lat,lon)) || null;
    H.advance = (S,W,ST) => {
      if (S.t === 75) libyanIndependence(S,W,ST,locate);
    };
    H.districtAt=(lat,lon,name)=>{
      const key=locate(lat,lon);
      return owner.get(key)===name ? districtIndex.get(key) : undefined;
    };
    H.peopleAt=(lat,lon)=>{
      const key=locate(lat,lon);
      if ((key==='CAN' || key==='ALASKA') && lat>62) return 'arcam';
      if (key==='RUS' && lon>=60) return 'sibeu';
      return peoples.get(key) || null;
    };
    H.updateTownNames=updateTownNames;
    H.towns=atlasTowns(states);
    applyIdentity(states);
  }

  // An annual step covers the Committee of Twenty-One (27 July 1950), the
  // National Assembly, the provisional government and the December declaration.
  // https://cdn.un.org/unyearbook/yun/pdf/1951/1951_280.pdf
  // https://digitallibrary.un.org/record/860917/files/1951-E.pdf
  function libyanIndependence(S,W,ST,locate) {
    const starters = new Map(ST.alive().map(p => [p.histId,p]));
    const emirate = starters.get('Cyrenaica'), uk = starters.get('United Kingdom'), france = starters.get('France');
    if (!emirate || !uk || !france || emirate.libyanUnion || (emirate.overlord && emirate.overlord !== uk.id) ||
        emirate.ruler?.name !== 'Idris al-Senussi' || ST.atWar(emirate.id,uk.id) ||
        ST.atWar(emirate.id,france.id) || ST.atWar(uk.id,france.id)) return;

    const own = ST.fields.own;
    const heldSeat = (lat,lon,id) => S.places.some(p => p.historical && !p.ruined &&
      p.lat === lat && p.lon === lon && own[p.c] === id);
    if (!heldSeat(32.12,20.07,emirate.id) || !heldSeat(32.89,13.19,uk.id) ||
        !heldSeat(27.04,14.43,france.id)) return;
    const transfer = new Set();
    for (const [admin,district] of [[uk,'LIBUK'],[france,'FEZZAN']]) {
      for (const c of admin.cl) {
        if (own[c] === admin.id && locate(W.lat[c],W.lon[c]) === district) transfer.add(c);
      }
    }
    if (transfer.has(uk.cap) || transfer.has(france.cap)) return;
    for (const p of S.places) {
      if (transfer.has(p.c) && p.polity === own[p.c]) p.polity = emirate.id;
    }
    for (const c of transfer) ST.claim(emirate,c);
    if (emirate.overlord === uk.id) {
      emirate.overlord = null;
      ST.ext.event('vassalEnd',{P:emirate,O:uk,how:'released'});
    }
    emirate.libyanUnion = true; // histId continues to identify the opening polity in saves and annals.
    if (!emirate.baseCustom) emirate.base = T('Libya');
    if (emirate.customName === T('Cyrenaica')) emirate.customName = T('United Kingdom of Libya');
    emirate.name = ST.nameOf(emirate);
    emirate.government = emirate.mReg = 'constitutional';
    emirate.govSince = emirate.mRegT = S.t;
    if (!emirate.flagCustom && typeof History1950Flags !== 'undefined') {
      const div = History1950Flags.byName['United Kingdom of Libya'];
      if (div) emirate.flag = {...emirate.flag,div,f:History1950Flags.designs[div].f.slice(),ch:''};
    }
    ST.settle(0);
    if (typeof HistoryAnnals !== 'undefined') HistoryAnnals.recordLibyanSettlement(emirate);
    ST.chron(emirate,T('On 24 December 1951 in Benghazi, King Idris proclaims the independence of the United Kingdom of Libya. Cyrenaica, Tripolitania and Fezzan form its three provinces.'),{big:true});
    ST.E.ver++;
    ST.emit('flag',emirate);
  }

  // Surveyed coordinates identify the town even when neighbouring towns share a game cell.
  const townNames = new Map([
    [37.80, {lat:48.00, opening:'Stalino', successor:'Donetsk'}],
    [35.04, {lat:48.46, opening:'Dnepropetrovsk', successor:'Dnipro'}],
    [19.26, {lat:42.44, opening:'Titograd', successor:'Podgorica'}],
    [27.91, {lat:43.21, opening:'Stalin', successor:'Varna'}],
    [-51.72, {lat:64.18, opening:'Godthåb', oldAlias:'Nuuk'}]
  ]);
  function updateTownNames(S,ST) {
    const zh=typeof window !== 'undefined' && window.I18N_DICT?.zh;
    for (const p of S.places) {
      const rule=townNames.get(p.lon);
      if (!p.historical || !rule || p.lat!==rule.lat) continue;
      const {opening,successor,oldAlias}=rule;
      const legacy=opening+' ('+(successor || oldAlias)+')';
      const prior=p.name;
      if (prior!==opening && prior!==T(opening) && prior!==zh?.[opening] &&
          prior!==legacy && prior!==T(legacy) && prior!==zh?.[legacy]) continue;
      const owner=ST.by(ST.fields.own[p.c]);
      const regime=owner && (ST.ext.get('govern') ? owner.government : ST.ext.get('modern')?.regimeOf(owner));
      const name=T(successor && !p.ruined && regime && regime!=='oneparty' ? successor : opening);
      if (prior===name) continue;
      p.name=name;
      if (!owner) continue;
      if (owner.cap===p.c && owner.capName===prior) owner.capName=name;
      for (const seat of owner.seats) if (seat.c===p.c && seat.name===prior) seat.name=name;
    }
  }

  function atlasTowns(states) {
    const towns=[];
    for (const [name, rows] of Object.entries(cityTable)) {
      for (const [lat,lon,city,rank] of rows) towns.push([lat,lon,city,name,rank || 1]);
    }
    for (const name of ['Monaco','Andorra','Liechtenstein','San Marino','Vatican City',
      'Luxembourg','West Berlin','Free Territory of Trieste','Sikkim','New Hebrides']) {
      towns.push([...states.get(name).cap,name,1]);
    }
    return towns;
  }
  // Period city names; optional rank is a relative seeding priority (1–4).
  const cityTable = {
    "Thailand": [
      [14.975,102.1,"Khorat"], [18.788,98.985,"Chiang Mai"],
      [9.14,99.326,"Surat Thani"]
    ],
    "Ethiopia": [
      [12.6,37.47,"Gondar"]
    ],
    "Switzerland": [
      [47.38,8.54,"Zurich"]
    ],
    "Finland": [
      [65.01,25.47,"Oulu"]
    ],
    "Romania": [
      [47.16,27.59,"Iași"]
    ],
    "Bulgaria": [
      [43.21,27.91,"Stalin"]
    ],
    "Austria": [
      [47.8,13.04,"Salzburg"], [47.07,15.44,"Graz"]
    ],
    "Norway": [
      [63.43,10.4,"Trondheim"], [60.39,5.32,"Bergen"]
    ],
    "Greece": [
      [40.64,22.94,"Thessaloniki"]
    ],
    "Ireland": [
      [51.9,-8.47,"Cork"]
    ],
    "Sweden": [
      [57.71,11.97,"Gothenburg"], [55.605,13.004,"Malmö",2]
    ],
    "United States": [
      [33.448,-112.074,"Phoenix"], [32.778,-96.797,"Dallas"],
      [39.1,-94.578,"Kansas City"], [40.761,-111.891,"Salt Lake City"],
      [39.103,-84.512,"Cincinnati"], [28.542,-81.379,"Orlando"],
      [32.777,-79.931,"Charleston"],
      [45.52,-122.68,"Portland"], [44.98,-93.27,"Minneapolis"], [32.72,-117.16,"San Diego"],
      [33.749,-84.388,"Atlanta",2], [25.775,-80.194,"Miami",2],
      [38.627,-90.199,"St. Louis",3], [39.739,-104.990,"Denver",2],
      [40.71,-74.01,"New York",4], [41.88,-87.63,"Chicago",3], [34.05,-118.24,"Los Angeles",3],
      [39.95,-75.16,"Philadelphia",3], [42.33,-83.05,"Detroit",3], [42.36,-71.06,"Boston",2],
      [37.77,-122.42,"San Francisco",2], [29.95,-90.07,"New Orleans",2], [47.61,-122.33,"Seattle",2],
      [29.76,-95.37,"Houston",2], [21.31,-157.86,"Honolulu",2], [18.47,-66.11,"San Juan",2],
      [61.22,-149.9,"Anchorage"], [58.3,-134.42,"Juneau"], [13.48,144.75,"Agana"],
      [26.21,127.68,"Naha"]
    ],
    "Canada": [
      [51.05,-114.07,"Calgary"], [53.55,-113.49,"Edmonton"],
      [45.5,-73.57,"Montreal",3], [43.65,-79.38,"Toronto",3], [49.28,-123.12,"Vancouver",2],
      [49.9,-97.14,"Winnipeg"], [46.81,-71.21,"Quebec City"], [47.56,-52.71,"St. John's"],
      [44.65,-63.57,"Halifax"]
    ],
    "Mexico": [
      [19.04,-98.2,"Puebla"], [20.97,-89.62,"Mérida"],
      [20.67,-103.35,"Guadalajara",2], [25.69,-100.32,"Monterrey",2]
    ],
    "Brazil": [
      [-1.46,-48.5,"Belém"], [-30.03,-51.23,"Porto Alegre"],
      [-23.55,-46.63,"São Paulo",3], [-12.97,-38.51,"Salvador",2], [-8.05,-34.88,"Recife",2],
      [-3.12,-60.02,"Manaus"]
    ],
    "Argentina": [
      [-32.89,-68.84,"Mendoza"],
      [-32.95,-60.65,"Rosario",2], [-31.42,-64.18,"Córdoba",2]
    ],
    "Colombia": [
      [3.45,-76.53,"Cali"],
      [6.25,-75.56,"Medellín",2]
    ],
    "Chile": [
      [-33.05,-71.62,"Valparaíso"]
    ],
    "Peru": [
      [-16.4,-71.54,"Arequipa"],
      [-13.52,-71.97,"Cuzco"]
    ],
    "Bolivia": [
      [-19.05,-65.26,"Sucre"]
    ],
    "Cuba": [
      [20.02,-75.83,"Santiago de Cuba"]
    ],
    "United Kingdom": [
      [5.982,116.077,"Jesselton"], [1.558,110.348,"Kuching"],
      [51.75,-1.26,"Oxford"], [52.21,0.12,"Cambridge"], [51.45,-2.59,"Bristol"],
      [50.91,-1.4,"Southampton"], [54.98,-1.61,"Newcastle upon Tyne"], [57.15,-2.09,"Aberdeen"],
      [25.27,55.31,"Dubai"], [6.69,-1.62,"Kumasi"], [10.52,7.44,"Kaduna"],
      [-0.1,34.76,"Kisumu"],
      [53.48,-2.24,"Manchester",3], [52.48,-1.9,"Birmingham",3], [55.86,-4.25,"Glasgow",3],
      [53.41,-2.98,"Liverpool",2], [55.95,-3.19,"Edinburgh"], [51.48,-3.18,"Cardiff"],
      [54.6,-5.93,"Belfast"], [18,-76.79,"Kingston",2], [13.1,-59.62,"Bridgetown"],
      [10.66,-61.52,"Port of Spain"], [6.8,-58.16,"Georgetown"], [17.5,-88.19,"Belize City"],
      [25.08,-77.34,"Nassau"], [22.28,114.16,"Hong Kong",3], [1.29,103.85,"Singapore",3],
      [3.15,101.7,"Kuala Lumpur"], [5.42,100.33,"George Town"], [6.45,3.39,"Lagos",2],
      [7.38,3.9,"Ibadan",2], [12,8.52,"Kano"], [5.56,-0.2,"Accra"],
      [8.48,-13.23,"Freetown"], [-1.29,36.82,"Nairobi",2], [-4.05,39.67,"Mombasa"],
      [0.32,32.58,"Kampala"], [-6.82,39.28,"Dar es Salaam"], [-6.16,39.19,"Zanzibar"],
      [-17.83,31.05,"Salisbury"], [-15.42,28.28,"Lusaka"], [15.6,32.53,"Khartoum"],
      [15.34,38.93,"Asmara"], [9.56,44.06,"Hargeisa"], [32.89,13.19,"Tripoli"],
      [12.79,45.03,"Aden"], [35.18,33.38,"Nicosia"],
      [35.9,14.51,"Valletta"], [-18.14,178.44,"Suva"]
    ],
    "France": [
      [16.067,108.221,"Đà Nẵng"], [6.497,2.605,"Porto-Novo"],
      [50.63,3.06,"Lille"], [43.6,1.44,"Toulouse"], [47.22,-1.55,"Nantes"],
      [31.63,-7.99,"Marrakesh"], [16.77,-3.01,"Timbuktu"], [30.42,-9.6,"Agadir"],
      [35.83,10.64,"Sousse"], [10.37,105.43,"Long Xuyên"],
      [48.390,-4.486,"Brest",2], [44.838,-0.579,"Bordeaux",2],
      [27.04,14.43,"Sebha"],
      [45.76,4.84,"Lyon",2], [43.3,5.37,"Marseille",2], [36.75,3.06,"Algiers",2],
      [35.7,-0.64,"Oran"], [33.57,-7.59,"Casablanca",2], [34.02,-6.84,"Rabat"],
      [36.81,10.18,"Tunis",2], [14.69,-17.45,"Dakar"], [5.33,-4.03,"Abidjan"],
      [12.64,-8,"Bamako"], [-4.27,15.28,"Brazzaville"], [3.87,11.52,"Yaoundé"],
      [-18.91,47.52,"Tananarive"], [11.59,43.15,"Djibouti"], [21.03,105.85,"Hanoi",2],
      [10.78,106.7,"Saigon",2], [11.56,104.93,"Phnom Penh"], [17.97,102.61,"Vientiane"],
      [11.93,79.83,"Pondicherry"], [4.94,-52.33,"Cayenne"]
    ],
    "Belgium": [
      [-4.33,15.31,"Léopoldville",2], [-11.67,27.48,"Élisabethville"], [51.22,4.4,"Antwerp"]
    ],
    "Portugal": [
      [11.859,-15.585,"Bissau"],
      [41.15,-8.61,"Porto"],
      [-8.84,13.23,"Luanda"], [-25.97,32.58,"Lourenço Marques"], [22.2,113.54,"Macao"],
      [15.5,73.83,"Panjim"], [-8.56,125.58,"Dili"]
    ],
    "Netherlands": [
      [51.92,4.48,"Rotterdam",2], [52.08,4.31,"The Hague"], [5.85,-55.2,"Paramaribo"],
      [-2.53,140.72,"Hollandia"], [12.11,-68.93,"Willemstad"]
    ],
    "Denmark": [
      [56.16,10.21,"Aarhus"],
      [64.18,-51.72,"Godthåb"], [62.01,-6.77,"Tórshavn"]
    ],
    "Iceland": [
      [65.68,-18.09,"Akureyri"]
    ],
    "Italy": [
      [45.44,12.33,"Venice"], [44.41,8.93,"Genoa"], [43.77,11.25,"Florence"],
      [43.72,10.4,"Pisa"], [41.12,16.87,"Bari"], [37.5,15.09,"Catania"],
      [44.49,11.34,"Bologna"], [39.22,9.12,"Cagliari"],
      [45.46,9.19,"Milan",3], [40.85,14.27,"Naples",2], [45.07,7.69,"Turin",2],
      [38.12,13.36,"Palermo"], [2.04,45.34,"Mogadishu"]
    ],
    "West Germany": [
      [53.08,8.81,"Bremen"], [48.78,9.18,"Stuttgart"], [52.37,9.74,"Hanover"],
      [51.46,7.01,"Essen"],
      [53.55,9.99,"Hamburg",3], [48.14,11.58,"Munich",2], [50.94,6.96,"Cologne",2],
      [50.11,8.68,"Frankfurt am Main",2]
    ],
    "East Germany": [
      [51.34,12.37,"Leipzig",2], [51.05,13.74,"Dresden",2]
    ],
    "Poland": [
      [54.35,18.65,"Gdańsk"],
      [50.06,19.94,"Kraków"], [51.76,19.46,"Łódź",2]
    ],
    "Czechoslovakia": [
      [49.2,16.61,"Brno"],
      [48.15,17.11,"Bratislava"]
    ],
    "Yugoslavia": [
      [42.0,21.43,"Skopje"], [43.51,16.44,"Split"], [42.44,19.26,"Titograd"],
      [45.81,15.98,"Zagreb"], [43.86,18.41,"Sarajevo"], [46.06,14.51,"Ljubljana"]
    ],
    "Spain": [
      [37.39,-5.99,"Seville"], [43.37,-8.4,"La Coruña"], [43.26,-2.93,"Bilbao"],
      [27.15,-13.2,"El Aaiún"], [23.72,-15.96,"Villa Cisneros"],
      [41.39,2.17,"Barcelona",3], [39.47,-0.38,"Valencia"], [35.57,-5.37,"Tétouan"]
    ],
    "Turkey": [
      [40.19,29.06,"Bursa"], [42.03,35.15,"Sinop"], [41.0,39.72,"Trabzon"],
      [37.0,35.32,"Adana"], [36.89,30.7,"Antalya"],
      [41.01,28.98,"Istanbul",3], [38.42,27.14,"İzmir"]
    ],
    "Egypt": [
      [25.7,32.64,"Luxor"],
      [31.2,29.92,"Alexandria",2], [31.5,34.47,"Gaza"]
    ],
    "Jordan": [
      [31.78,35.23,"East Jerusalem"], [32.22,35.26,"Nablus"]
    ],
    "Israel": [
      [32.08,34.78,"Tel Aviv",2], [32.79,34.99,"Haifa"]
    ],
    "Union of South Africa": [
      [-26.2,28.05,"Johannesburg",2], [-33.93,18.42,"Cape Town",2], [-29.86,31.02,"Durban"],
      [-22.57,17.08,"Windhoek"]
    ],
    "Soviet Union": [
      [48.0,37.8,"Stalino"], [48.46,35.04,"Dnepropetrovsk"], [68.97,33.08,"Murmansk"],
      [64.54,40.54,"Arkhangelsk"],
      [59.93,30.34,"Leningrad",3], [50.45,30.52,"Kiev",2], [49.99,36.23,"Kharkov",2],
      [46.48,30.73,"Odessa"], [53.9,27.56,"Minsk"], [56.95,24.11,"Riga"],
      [59.44,24.75,"Tallinn"], [54.69,25.28,"Vilnius"], [48.71,44.51,"Stalingrad",2],
      [56.84,60.61,"Sverdlovsk"], [55.03,82.92,"Novosibirsk"], [43.12,131.89,"Vladivostok"],
      [41.3,69.24,"Tashkent",2], [43.24,76.89,"Alma-Ata"], [40.41,49.87,"Baku",2],
      [41.72,44.79,"Tbilisi"], [40.18,44.51,"Yerevan"], [47.02,28.84,"Kishinev"]
    ],
    "India": [
      [26.92,75.82,"Jaipur"], [26.85,80.95,"Lucknow"],
      [22.57,88.36,"Calcutta",3], [18.94,72.84,"Bombay",3], [13.08,80.27,"Madras",3],
      [17.39,78.49,"Hyderabad",2], [12.97,77.59,"Bangalore",2], [23.02,72.57,"Ahmedabad"],
      [25.32,83.01,"Benares"], [34.08,74.8,"Srinagar"]
    ],
    "Pakistan": [
      [23.71,90.41,"Dacca",2], [22.36,91.78,"Chittagong"], [31.55,74.35,"Lahore",2],
      [34.01,71.58,"Peshawar"]
    ],
    "People's Republic of China": [
      [38.919,121.642,"Dalian"], [36.067,120.32,"Qingdao"],
      [26.075,119.297,"Fuzhou"], [29.875,121.551,"Ningbo"],
      [22.817,108.321,"Nanning"], [26.899,112.598,"Hengyang"],
      [36.058,103.823,"Lanzhou"],
      [25.04,102.71,"Kunming"],
      [31.23,121.47,"Shanghai",4], [39.13,117.2,"Tianjin",3], [32.06,118.8,"Nanjing",2],
      [23.13,113.26,"Guangzhou",3], [30.59,114.31,"Wuhan",3], [29.56,106.55,"Chongqing",2],
      [30.67,104.07,"Chengdu"], [34.26,108.94,"Xi'an"], [41.8,123.43,"Shenyang",2],
      [45.75,126.64,"Harbin"], [43.8,87.6,"Dihua"], [20.04,110.34,"Haikou"]
    ],
    "Republic of China": [
      [22.63,120.3,"Kaohsiung"], [22.99,120.2,"Tainan"]
    ],
    "Japan": [
      [37.918,139.044,"Niigata"], [31.596,130.557,"Kagoshima"],
      [38.27,140.87,"Sendai"], [33.59,130.4,"Fukuoka"],
      [34.69,135.5,"Osaka",3], [35.18,136.91,"Nagoya",2], [35.44,139.64,"Yokohama",2],
      [35.01,135.77,"Kyoto",2], [43.06,141.35,"Sapporo"], [34.39,132.46,"Hiroshima"]
    ],
    "South Korea": [
      [35.871,128.601,"Taegu"],
      [35.1,129.04,"Pusan",2], [37.97,126.55,"Kaesong"]
    ],
    "North Korea": [
      [39.15,127.45,"Wonsan"], [39.92,127.54,"Hamhung"]
    ],
    "Burma": [
      [21.98,96.08,"Mandalay"]
    ],
    "Indonesia": [
      [3.589,98.673,"Medan"], [-2.989,104.757,"Palembang"],
      [-5.135,119.414,"Makassar"], [-0.026,109.342,"Pontianak"],
      [-6.99,110.42,"Semarang"],
      [-7.25,112.75,"Surabaya",2], [-6.92,107.61,"Bandung"], [-7.8,110.37,"Yogyakarta"]
    ],
    "Philippines": [
      [7.07,125.61,"Davao"],
      [10.3,123.89,"Cebu"]
    ],
    "Australia": [
      [-16.923,145.776,"Cairns"], [-12.463,130.842,"Darwin"],
      [-34.93,138.6,"Adelaide"], [-42.88,147.33,"Hobart"],
      [-33.87,151.21,"Sydney",3], [-37.81,144.96,"Melbourne",3], [-27.47,153.03,"Brisbane"],
      [-31.95,115.86,"Perth"], [-9.48,147.15,"Port Moresby"]
    ],
    "New Zealand": [
      [-45.87,170.5,"Dunedin"],
      [-36.85,174.76,"Auckland",2], [-43.53,172.64,"Christchurch"], [-13.83,-171.75,"Apia"]
    ],
    "Iran": [
      [29.59,52.58,"Shiraz"],
      [32.65,51.67,"Isfahan"], [38.08,46.29,"Tabriz"]
    ],
    "Iraq": [
      [36.34,43.13,"Mosul"],
      [30.51,47.78,"Basra"]
    ],
    "Saudi Arabia": [
      [21.42,39.83,"Mecca"], [21.49,39.19,"Jeddah"]
    ],
    "Syria": [
      [36.2,37.16,"Aleppo"]
    ],
    "Tibet": [
      [29.27,88.88,"Shigatse"]
    ]
  };
  // 25 June officeholders. A regent or military council chair is recorded
  // where that office actually exercised the head of state's functions.
  const leaders = {
    Cyrenaica:['Idris al-Senussi',1949],
    'United States':['Harry S. Truman',1945], 'Soviet Union':['Joseph Stalin',1941],
    'United Kingdom':['George VI',1936], France:['Vincent Auriol',1947],
    "People's Republic of China":['Mao Zedong',1949], 'Republic of China':['Chiang Kai-shek',1950],
    India:['Rajendra Prasad',1950], Japan:['Hirohito',1926],
    Canada:['George VI',1936], Australia:['George VI',1936], 'New Zealand':['George VI',1936],
    'Union of South Africa':['George VI',1936], Pakistan:['George VI',1947], Ceylon:['George VI',1948],
    Iceland:['Sveinn Björnsson',1944], Denmark:['Frederik IX',1947], Norway:['Haakon VII',1905],
    Sweden:['Gustaf V',1907], Finland:['Juho Kusti Paasikivi',1946], Ireland:['Seán T. O’Kelly',1945],
    Netherlands:['Juliana',1948], Belgium:['Prince Charles, Regent',1944], Luxembourg:['Charlotte',1919],
    'East Germany':['Wilhelm Pieck',1949], 'West Germany':['Theodor Heuss',1949], Italy:['Luigi Einaudi',1948],
    Austria:['Karl Renner',1945], Switzerland:['Max Petitpierre',1950], Poland:['Bolesław Bierut',1947],
    Spain:['Francisco Franco',1936], Portugal:['António Óscar Carmona',1926], Greece:['Paul',1947],
    Yugoslavia:['Josip Broz Tito',1945], Czechoslovakia:['Klement Gottwald',1948],
    Hungary:['Sándor Rónai',1950], Romania:['Constantin Ion Parhon',1947],
    Bulgaria:['Georgi Damyanov',1950], Albania:['Enver Hoxha',1944],
    Guatemala:['Juan José Arévalo',1945], Cuba:['Carlos Prío Socarrás',1948],
    Ecuador:['Galo Plaza',1948], Bolivia:['Mamerto Urriolagoitía',1949],
    Paraguay:['Federico Chávez',1949], Uruguay:['Luis Batlle Berres',1947],
    Colombia:['Mariano Ospina Pérez',1946], Venezuela:['Carlos Delgado Chalbaud',1948],
    Peru:['Zenón Noriega',1950], Chile:['Gabriel González Videla',1946],
    Argentina:['Juan Domingo Perón',1946], Brazil:['Eurico Gaspar Dutra',1946],
    Mexico:['Miguel Alemán Valdés',1946], Liberia:['William V. S. Tubman',1944],
    Ethiopia:['Haile Selassie',1930], Egypt:['Farouk I',1936], Israel:['Chaim Weizmann',1949],
    Jordan:['Abdullah I',1946], Syria:['Hashim al-Atassi',1949], Iraq:['Abd al-Ilah, Regent',1939],
    Yemen:['Ahmad bin Yahya',1948], 'Saudi Arabia':['Abdulaziz ibn Saud',1932],
    Turkey:['Celâl Bayar',1950], Afghanistan:['Mohammed Zahir Shah',1933],
    Iran:['Mohammad Reza Pahlavi',1941], Nepal:['Tribhuvan',1911],
    Burma:['Sao Shwe Thaik',1948], Thailand:['Bhumibol Adulyadej',1946],
    'North Korea':['Kim Il Sung',1948], 'South Korea':['Syngman Rhee',1948],
    Mongolia:['Khorloogiin Choibalsan',1939], Philippines:['Elpidio Quirino',1948],
    Indonesia:['Sukarno',1949], Lebanon:['Bechara El Khoury',1943],
    Bhutan:['Jigme Wangchuck',1926], Sikkim:['Tashi Namgyal',1914],
    Tibet:['Taktra Rinpoche, Regent',1941], 'Muscat and Oman':['Said bin Taimur',1932],
    Haiti:['Franck Lavaud',1950], 'Dominican Republic':['Rafael Trujillo',1942],
    Panama:['Arnulfo Arias',1949], Honduras:['Juan Manuel Gálvez',1949],
    'El Salvador':['Revolutionary Council of Government',1948], Nicaragua:['Anastasio Somoza García',1950],
    'Costa Rica':['Otilio Ulate Blanco',1949], 'Saar Protectorate':['Johannes Hoffmann',1947],
    'West Berlin':['Ernst Reuter',1948], Monaco:['Rainier III',1949],
    Liechtenstein:['Franz Joseph II',1938], 'Vatican City':['Pius XII',1939],
    'San Marino':['Giuseppe Forcellini and Primo Taddei',1950],
    Andorra:['Ramon Iglesias i Navarri and Vincent Auriol',1947],
    'Free Territory of Trieste':['Terence Airey (Zone A)',1947],
    'New Hebrides':['British and French resident commissioners',1906]
  };
  // Editorial map colours, chosen to distinguish neighbours and to keep each
  // administering state's dependencies in the same colour as its metropole.
  const mapColours = {
    Cyrenaica:'#688e79',
    Guatemala:'#579aa1', Cuba:'#4787ac', Ecuador:'#cbac43', Bolivia:'#8eac60',
    Paraguay:'#ac7370', Uruguay:'#70a5bd', Colombia:'#d6af49', Venezuela:'#9a858f',
    Peru:'#c77363', Chile:'#7482af', Argentina:'#85b7c9', Brazil:'#699857',
    Mexico:'#74a887', Canada:'#c77769', 'United States':'#487bb6', Liberia:'#a98292',
    Ethiopia:'#8da255', Egypt:'#70a281', 'Union of South Africa':'#cd9659',
    Israel:'#719dc8', Jordan:'#bc8f6b', Syria:'#87aa7e', Iraq:'#b98b93',
    Yemen:'#b27b66', 'Saudi Arabia':'#5d9c72', Ireland:'#66a484', Switzerland:'#b46c64',
    Austria:'#c88a81', Denmark:'#b76d78', Belgium:'#b5a15d', Netherlands:'#d99553',
    Portugal:'#398151', Albania:'#a85559', Greece:'#71a6bd', Bulgaria:'#a98286',
    Hungary:'#c08d72', Czechoslovakia:'#af827d', Romania:'#be956b', Yugoslavia:'#8395b8',
    Finland:'#9ebdd0', Norway:'#b98da5', Sweden:'#749cb4', Poland:'#c897a3',
    'East Germany':'#b38395', 'West Germany':'#aeaa83', Italy:'#93ae77', Spain:'#c2a054',
    'United Kingdom':'#d08ca1', France:'#7095c0', Turkey:'#c77465', Afghanistan:'#a0a37b',
    Pakistan:'#639584', Iran:'#9eb878', Nepal:'#a76a72', Ceylon:'#bd9b52',
    Burma:'#bfa36b', Thailand:'#8a8ca9', 'Republic of China':'#668bc0', 'North Korea':'#b7707a',
    'South Korea':'#8aa5bd', Mongolia:'#bb8785', Japan:'#d3939a', Philippines:'#86a6ce',
    Indonesia:'#c58b77', 'New Zealand':'#7097b2', Australia:'#538b63', India:'#dbab67',
    "People's Republic of China":'#c76457', 'Soviet Union':'#941f30', Iceland:'#889fc2',
    Luxembourg:'#83b7bc', Lebanon:'#b68678', Bhutan:'#d4a05c', Sikkim:'#c29d75', Tibet:'#bead77',
    'Muscat and Oman':'#b48076', Haiti:'#95779f', 'Dominican Republic':'#779bad',
    Panama:'#b88386', Honduras:'#82b4b7', 'El Salvador':'#819cc0', Nicaragua:'#91b38e',
    'Costa Rica':'#a58caa', 'Saar Protectorate':'#82a9bb', 'West Berlin':'#9eabc4',
    'Free Territory of Trieste':'#ba707a', 'New Hebrides':'#ac99b6', Monaco:'#c87e84',
    Andorra:'#b39871', Liechtenstein:'#8992ac', 'San Marino':'#86b7c2', 'Vatican City':'#cfb765'
  };
  function applyIdentity(states) {
    for (const [name,color] of Object.entries(mapColours)) states.get(name).color=color;
    for (const [name,[person,since]] of Object.entries(leaders)) {
      const state=states.get(name);
      state.ruler={...state.ruler,name:person,since};
    }
    for (const name of ['Bhutan','Sikkim','Tibet','Muscat and Oman','West Berlin','Saar Protectorate',
      'Free Territory of Trieste','New Hebrides','Monaco','Andorra','Liechtenstein','San Marino','Vatican City',
      'Indonesia']) states.get(name).unMember=false;
  }
  return {configure,sources};
})();
if (typeof window !== 'undefined') window.HistoryModernAtlas=HistoryModernAtlas;
