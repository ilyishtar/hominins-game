// =====================================================================
// Climate model: Pleistocene–Holocene sea level, glacial index, monsoon
// (Green Sahara), ice sheets and dated climate events.
// Sea-level keypoints are an approximate reconstruction following the
// shape of the LR04 benthic δ18O stack and Spratt & Lisiecki (2016).
// Times are in "years ago" (before 2026 CE).
// =====================================================================
'use strict';

const Climate = (() => {
  // [ka, sea level m relative to present]
  const SL = [
    [0,0],[2,0],[6,-2],[8,-15],[10,-40],[11.7,-55],[12.9,-60],[14.5,-80],[16,-100],[19,-125],
    [22,-130],[26,-125],[30,-95],[35,-80],[40,-75],[45,-80],[50,-70],[55,-70],[60,-75],[65,-90],
    [71,-80],[76,-60],[82,-20],[87,-50],[92,-55],[100,-20],[110,-45],[116,-20],[120,0],[125,6],
    [128,2],[130,-40],[135,-110],[140,-125],[150,-110],[160,-100],[170,-90],[180,-80],[190,-50],[200,-20],
    [210,-15],[220,-60],[230,-80],[240,-10],[250,-50],[260,-80],[270,-85],[280,-60],[290,-50],[300,-70],
    [310,-50],[320,-10],[330,-5],[340,-60],[350,-100],[360,-110],[370,-80],[380,-40],[390,-10],[400,5],
    [410,3],[420,-20],[430,-80],[440,-115],[450,-130],[460,-100],[470,-80],[480,-60],[490,-30],[500,-15],
    [510,-20],[520,-60],[530,-70],[540,-80],[550,-60],[560,-50],[570,-10],[580,-20],[590,-50],[600,-15],
    [610,-25],[620,-60],[630,-110],[640,-120],[650,-110],[660,-80],[670,-60],[680,-30],[690,-10],[700,-15],
    [710,-40],[720,-70],[730,-80],[740,-90],[750,-85],[760,-70],[770,-40],[780,-5],[790,-15],[800,-60],
    [810,-80],[820,-40],[830,-50],[840,-30],[850,-50],[860,-80],[870,-100],[880,-90],[890,-40],[900,-25],
    [910,-45],[920,-70],[930,-60],[940,-30],[950,-55],[960,-75],[970,-40],[980,-20],[990,-40],[1000,-60],
    [1010,-30],[1100,-30]
  ];

  // Marine Isotope Stage boundaries (Lisiecki & Raymo 2005), ka
  const MIS = [[0,14,1],[14,29,2],[29,57,3],[57,71,4],[71,130,5],[130,191,6],[191,243,7],[243,300,8],
    [300,337,9],[337,374,10],[374,424,11],[424,478,12],[478,533,13],[533,563,14],[563,621,15],[621,676,16],
    [676,712,17],[712,761,18],[761,790,19],[790,814,20],[814,866,21],[866,900,22],[900,917,23],[917,936,24],
    [936,959,25],[959,970,26],[970,982,27],[982,1014,28],[1014,1031,29],[1031,1100,30]];

  // Dated climate / geological events. dT: regional or global cooling (°C);
  // arid: moisture multiplier; kMul: carrying-capacity multiplier in region box.
  const EVENTS = [
    { id:'bottleneck', name:T('Early Pleistocene bottleneck (debated)'), start:930000, end:813000, kMul:0.22,
      box:{lat0:-36,lat1:20,lon0:-20,lon1:52}, lat:2, lon:34,
      text:T('Genomic inference (Hu et al. 2023, FitCoal) suggests the ancestral African population crashed to ~1,300 breeding individuals for ~117,000 years. The finding is debated, but here African carrying capacity is cut sharply.') },
    { id:'bmr', name:T('Brunhes–Matuyama geomagnetic reversal'), start:781000, end:780000, lat:0, lon:0,
      text:T('Earth\'s magnetic field flips to its present polarity — a key dating horizon for Middle Pleistocene sites.') },
    { id:'mpt', name:T('Mid-Pleistocene Transition complete'), start:800000, end:799000, lat:60, lon:-90,
      text:T('Glacial cycles have shifted from 41,000-year to ~100,000-year rhythms, with deeper, longer ice ages.') },
    { id:'mis11', name:T('MIS 11 super-interglacial'), start:420000, end:395000, lat:60, lon:0,
      text:T('An exceptionally long, warm interglacial. Sea level rises above today\'s.') },
    { id:'eemian', name:T('Eemian interglacial (MIS 5e)'), start:129000, end:116000, lat:50, lon:10,
      text:T('Warmer than today. Hippos in the Thames, forests deep into the Arctic, sea level ~6 m higher.') },
    { id:'toba', name:T('Toba supereruption'), start:74000, end:73000, dT:-3.5, kMul:0.7, /* soft: Jwalapuram shows continuity */
      box:{lat0:-12,lat1:35,lon0:65,lon1:120}, lat:2.6, lon:98.8,
      text:T('The largest eruption of the Quaternary blankets South Asia in ash and may cause a volcanic winter. Its effect on humans is debated — sites like Jwalapuram and Pinnacle Point show continuity.') },
    { id:'h6', name:T('Heinrich Event 6'), start:60000, end:59000, dT:-2.5, nh:true, arid:0.85, lat:55, lon:-30,
      text:T('Armadas of icebergs surge into the North Atlantic, chilling and drying the northern hemisphere.') },
    { id:'h5', name:T('Heinrich Event 5'), start:45500, end:44500, dT:-2.5, nh:true, arid:0.85, lat:55, lon:-30,
      text:T('Iceberg discharge; cold, dry stadial across Eurasia.') },
    { id:'laschamp', name:T('Laschamp geomagnetic excursion'), start:41500, end:41000, lat:45.7, lon:2.9,
      text:T('The magnetic field weakens to ~10%. Increased UV may have favoured ochre "sunscreen", tailored clothing and cave use (Mitchell et al. 2024).') },
    { id:'ci', name:T('Campanian Ignimbrite eruption'), start:39900, end:39400, dT:-2, kMul:0.55,
      box:{lat0:35,lat1:55,lon0:5,lon1:45}, lat:40.8, lon:14.1,
      text:T('A massive eruption near Naples spreads ash across eastern Europe during Heinrich Event 4.') },
    { id:'h4', name:T('Heinrich Event 4'), start:39900, end:38500, dT:-2.5, nh:true, arid:0.8, lat:55, lon:-30,
      text:T('Severe cold; coincides with the final disappearance of Neanderthals in the real record.') },
    { id:'h3', name:T('Heinrich Event 3'), start:31000, end:30000, dT:-2, nh:true, arid:0.85, lat:55, lon:-30, text:T('Cold, dry stadial.') },
    { id:'h2', name:T('Heinrich Event 2'), start:24500, end:23500, dT:-2, nh:true, arid:0.85, lat:55, lon:-30, text:T('Cold, dry stadial before the Last Glacial Maximum.') },
    { id:'lgm', name:T('Last Glacial Maximum'), start:26000, end:19000, lat:60, lon:-80,
      text:T('Ice sheets reach their greatest extent; sea level ~125 m lower. Beringia, Sunda and Sahul are vast plains.') },
    { id:'h1', name:T('Heinrich Event 1'), start:17000, end:15500, dT:-2, nh:true, arid:0.8, lat:55, lon:-30, text:T('The "Mystery Interval": cold and arid.') },
    { id:'ba', name:T('Bølling–Allerød warming'), start:14700, end:12900, dT:1.5, nh:true, lat:55, lon:10,
      text:T('Abrupt warming; deglaciation accelerates and the African Humid Period begins.') },
    { id:'yd', name:T('Younger Dryas'), start:12900, end:11700, dT:-4, nh:true, arid:0.75, lat:55, lon:0,
      text:T('A sudden return to near-glacial cold for ~1,200 years — a possible trigger for experiments with cultivation in the Levant.') },
    { id:'holo', name:T('Holocene begins'), start:11700, end:11600, lat:0, lon:0,
      text:T('A stable, warm climate. In the real record, agriculture arises independently in at least eleven centres.') },
    { id:'e82', name:T('8.2 kiloyear event'), start:8250, end:8050, dT:-2, nh:true, arid:0.85, lat:58, lon:-60,
      text:T('Glacial Lake Agassiz drains into the Atlantic, triggering a ~160-year cold snap.') },
    { id:'e42', name:T('4.2 kiloyear aridification'), start:4250, end:3950, arid:0.7, box:{lat0:15,lat1:45,lon0:-10,lon1:120}, lat:33, lon:44,
      text:T('Multi-century drought; collapse of the Akkadian Empire and Egypt\'s Old Kingdom.') },
    { id:'lia', name:T('Little Ice Age'), start:676, end:176, dT:-0.6, nh:true, lat:60, lon:10, text:T('Modest northern cooling.') },
  ];

  const smooth = t => t * t * (3 - 2 * t);

  function seaLevel(ty) {
    const ka = ty / 1000;
    if (ka <= 0) return 0;
    // before 1.1 Ma: smaller, regular 41-kyr obliquity cycles (pre-Mid-Pleistocene Transition)
    if (ka > 1100) return -32 - 27 * Math.cos(2 * Math.PI * (ka - 1100) / 41) - 6 * Math.cos(2 * Math.PI * ka / 23);
    let i = 1;
    while (i < SL.length - 1 && SL[i][0] < ka) i++;
    const a = SL[i - 1], b = SL[i];
    const f = smooth(Math.min(1, Math.max(0, (ka - a[0]) / (b[0] - a[0]))));
    return a[1] + (b[1] - a[1]) * f;
  }

  function mis(ty) {
    const ka = ty / 1000;
    for (const m of MIS) if (ka >= m[0] && ka < m[1]) return m[2];
    return 31 + Math.floor((ka - 1100) / 20.5);
  }

  // Orbital precession monsoon index: peaks at ~10 ka and ~125 ka (23 kyr cycle)
  function monsoon(ty) {
    const p = Math.cos(2 * Math.PI * (ty - 10000) / 23000);
    const ecc = 0.6 + 0.4 * Math.cos(2 * Math.PI * (ty - 125000) / 100000);
    return p * ecc; // -1..1
  }

  // Green Sahara / Arabia strength 0..1
  function greenSahara(ty, G) {
    // Holocene African Humid Period (14.5–5.5 ka) with abrupt-ish end
    if (ty < 14800 && ty > 4800) {
      let v = 1;
      if (ty > 12900 && ty < 14600) v = 0.8;
      if (ty > 11700 && ty <= 12900) v = 0.35; // Younger Dryas dry
      if (ty < 6000) v = (ty - 4800) / 1200;
      return Math.max(0, Math.min(1, v));
    }
    const m = monsoon(ty);
    const v = (m - 0.35) / 0.45 * (1 - Math.max(0, G - 0.45) * 1.6);
    return Math.max(0, Math.min(1, v));
  }

  function activeEvents(ty) {
    return EVENTS.filter(e => ty <= e.start && ty >= e.end);
  }

  function state(ty) {
    const sl = seaLevel(ty);
    const G = Math.max(0, Math.min(1, -sl / 125));
    // temperature leads ice volume by ~3 kyr
    const Gt = Math.max(0, Math.min(1, -seaLevel(Math.max(0, ty - 3000)) / 125));
    let dT = -6.2 * Math.pow(Gt, 1.1) + (sl > 0 ? sl * 0.3 : 0);
    let dTnh = 0;
    const evs = activeEvents(ty);
    let arid = 1;
    for (const e of evs) {
      if (e.dT && !e.box) { if (e.nh) dTnh += e.dT; else dT += e.dT; }
      if (e.arid && !e.box) arid *= e.arid;
    }
    // Toba gets global component too
    for (const e of evs) if (e.id === 'toba') dT += -1.5;
    const green = greenSahara(ty, Gt);
    return { t: ty, sl, G, Gt, dT, dTnh, arid, green, monsoon: monsoon(ty), mis: mis(ty), events: evs };
  }

  // Ice sheet centres: [lat, lon, maxRadiusKm, threshold G]
  const ICE = [
    { n:'Laurentide', lat:60, lon:-86, r:2350, g0:0.3 },
    { n:'Cordilleran', lat:56, lon:-126, r:1050, g0:0.35 },
    { n:'Innuitian', lat:78, lon:-85, r:900, g0:0.2 },
    { n:'Fennoscandian', lat:64, lon:18, r:1350, g0:0.35 },
    { n:'British–Irish', lat:56.5, lon:-5, r:480, g0:0.5 },
    { n:'Barents–Kara', lat:76, lon:55, r:950, g0:0.4 },
    { n:'Alpine', lat:46.4, lon:10, r:260, g0:0.45 },
    { n:'Patagonian', lat:-47, lon:-72.5, r:520, g0:0.4, lonMax:-69 },
    { n:'Iceland', lat:65, lon:-18, r:300, g0:0.2 },
    { n:'Pyrenees', lat:42.7, lon:0.5, r:110, g0:0.6 },
    { n:'Caucasus', lat:43, lon:43, r:150, g0:0.6 },
    { n:'Tibetan glaciers', lat:31, lon:87, r:380, g0:0.65 },
  ];

  /* Human forcing on top of the record (Sim.carbon, js/sim.js carbonStep): warm (°C, after any climate engineering) and slr (m of
     sea-level rise from melting ice and warming water, lagging the warming). Warming holds back ice: each °C lowers the ice volume
     (G) and the glacial index (Gt) by GT_PER_C, so a long carbon tail postpones the next glacial onset (Archer & Ganopolski 2005:
     tens of thousands of years for 1,000 GtC, more for 5,000); ice that never grows leaves the sea where it was. Pure: returns a copy. */
  const GT_PER_C = 0.25, SL_MAX = 70;
  /* Cooling below the record (w < 0, climate engineering beyond the carbon's warming) raises the glacial index at once, but ice grows
     only slowly behind it (f.iceG, lagging by millennia), so the sea falls slowly; f.slrTip: committed ice-sheet loss (tipping points). */
  function force(st, f) {
    if (!f || (!f.warm && !f.slr && !f.slrTip && !f.iceG)) return st;
    const w = f.warm || 0, Gt = Math.max(0, Math.min(1, st.Gt - GT_PER_C * w));
    const G = Math.max(0, Math.min(1, w >= 0 ? st.G - GT_PER_C * w : st.G + (f.iceG || 0)));
    const sl = Math.min(SL_MAX, st.sl + 125 * (st.G - G) + (f.slr || 0) + (f.slrTip || 0));
    return Object.assign({}, st, { G, Gt, sl, dT: st.dT + w, forced: { warm: w, slr: (f.slr || 0) + (f.slrTip || 0), dG: st.G - G, dGt: st.Gt - Gt } });
  }

  return { seaLevel, mis, monsoon, greenSahara, state, force, GT_PER_C, activeEvents, EVENTS, ICE, SL };
})();
