// =====================================================================
// UI: top bar, tracked-population panel, chronicle, tables, tooltips,
// modals, and the real archaeological / genetic record for comparison.
// =====================================================================
'use strict';

const UI = (() => {
  const $ = id => document.getElementById(id);
  const S = Sim, W = World;
  const fmtPop = p => { const z = window.I18n ? I18n.num(p) : null; return z != null ? z : Tree.fmtPop(p); };
  // people per km², in a unit that keeps the number readable: per km², per 100 km² or per 10,000 km²
  const fmtDens = v => { const sig = x => x >= 100 ? Math.round(x).toLocaleString() : x >= 10 ? x.toFixed(0) : x.toFixed(1);
    return v >= 1 ? sig(v) + ' /km²' : v >= 0.01 ? sig(v * 100) + ' /100 km²' : sig(v * 10000) + ' /10,000 km²'; };
  const esc = s => String(s).replace(/[&<>]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;' })[c]);
  const SEP = window.I18n && I18n.lang === 'zh' ? '、' : ', '; // list separator for names

  const hasMonth = t => S.monthlySince != null && t <= S.monthlySince;
  function fmtDate(t, monthly = hasMonth(t)) {
    if (monthly) return S.monthDate(2026 - t);
    t = Math.round(t);
    if (t > 12000) return T('{n} years ago', { n: t.toLocaleString('en-US') });
    const y = 2026 - t;
    if (y <= 0) return DETAILS(T('{n} BCE', { n: (1 - y).toLocaleString('en-US') }), T('{n} years ago', { n: t.toLocaleString('en-US') }));
    return T('{y} CE', { y });
  }
  const fmtShort = t => hasMonth(t) ? S.monthDate(2026 - t) : (t >= 12000 && I18n.ago(t)) || (t >= 1e6 ? T('{n} Ma', { n: (t / 1e6).toFixed(t % 1e6 ? 1 : 0) }) : t >= 12000 ? T('{n} ka', { n: (t / 1000).toFixed(t >= 100000 ? 0 : 1) }) : (Math.round(2026 - t) <= 0 ? T('{n} BCE', { n: 1 - Math.round(2026 - t) }) : T('{n} CE', { n: Math.round(2026 - t) }))); // whole years: monthly dates carry fractions

  // Real-world record for comparison (appears on the globe when its date is reached)
  const SITES = [
    { n:'Olduvai Gorge', lat:-2.99, lon:35.35, t:1850000, te:1200000, d:'H. habilis and early H. erectus side by side; Oldowan tools.' },
    { n:'Dmanisi', lat:41.34, lon:44.34, t:1800000, te:1770000, d:'Five small-brained early Homo skulls in Georgia (~1.8 Ma) — out of Africa before the handaxe.' },
    { n:'Kokiselei', lat:4.0, lon:35.8, t:1760000, te:1700000, d:'The oldest Acheulean handaxes (~1.76 Ma), West Turkana.' },
    { n:'Nariokotome (Turkana Boy)', lat:4.1, lon:35.9, t:1500000, te:1500000, d:'A nearly complete H. erectus youth; his teeth show faster growth than ours.' },
    { n:'Ubeidiya', lat:32.7, lon:35.55, t:1400000, te:1200000, d:'Acheulean in the Levant (~1.4 Ma): the corridor out of Africa.' },
    { n:'Sangiran', lat:-7.4, lon:110.8, t:1300000, te:790000, d:'Javan H. erectus from ≤1.3 Ma (older ~1.5–1.6 Ma estimates have been revised downwards).' },
    { n:'Wonderwerk Cave', lat:-27.85, lon:23.55, t:1000000, te:900000, d:'Burnt bone & ash in a cave: among the earliest evidence of fire use (~1.0 Ma).' },
    { n:'Calio, Sulawesi', lat:-4.3, lon:119.95, t:1040000, te:1000000, d:'Stone tools ≥1.04 Ma: hominins had crossed to Sulawesi, beyond the Wallace Line, as early as Flores.' },
    { n:'Wolo Sege, Flores', lat:-8.6, lon:121.1, t:1000000, te:1000000, d:'Stone tools ~1.02 Ma: hominins crossed the sea to Flores, east of the Wallace Line.' },
    { n:'Gran Dolina, Atapuerca', lat:42.35, lon:-3.52, t:850000, te:780000, d:'Homo antecessor (~850 ka), whose dental proteins place it as a sister to the sapiens–Neanderthal–Denisovan clade.' },
    { n:'Gesher Benot Ya\'aqov', lat:33.0, lon:35.63, t:780000, te:750000, d:'Repeated controlled fire and Acheulean tools at a Levantine lakeshore (~780 ka).' },
    { n:'Zhoukoudian', lat:39.7, lon:115.9, t:770000, te:400000, d:'"Peking Man" Homo erectus (~770–400 ka).' },
    { n:'Mata Menge, Flores', lat:-8.7, lon:121.1, t:700000, te:650000, d:'Tiny jaw and teeth (~700 ka): insular dwarfing had already produced the ancestors of H. floresiensis.' },
    { n:'Kalinga, Luzon', lat:17.6, lon:121.4, t:709000, te:709000, d:'Butchered rhinoceros (~709 ka): hominins on Luzon, the lineage later known as H. luzonensis.' },
    { n:'Kalambo Falls', lat:-8.6, lon:31.2, t:476000, te:390000, d:'Interlocking logs (~476 ka): the oldest known wooden structure.' },
    { n:'Sima de los Huesos', lat:42.35, lon:-3.5, t:430000, te:430000, d:'~28 early Neanderthals (~430 ka). Their nuclear DNA is Neanderthal-like but their mtDNA is Denisovan-like; one hypothesis is that later Neanderthals had their mtDNA replaced via gene flow from an early sapiens-related lineage.' },
    { n:'Rising Star (H. naledi)', lat:-26.02, lon:27.73, t:335000, te:236000, d:'Small-brained H. naledi survived until ~236 ka alongside larger-brained hominins.' },
    { n:'Jebel Irhoud', lat:31.85, lon:-8.87, t:315000, te:300000, d:'Earliest fossils on the H. sapiens lineage (~315 ka) — in North Africa, supporting a pan-African origin.' },
    { n:'Florisbad', lat:-28.77, lon:26.07, t:260000, te:260000, d:'Early sapiens-like cranium (~260 ka).' },
    { n:'Omo Kibish', lat:5.4, lon:35.9, t:233000, te:196000, d:'Omo I, an early modern human (≥233 ka).' },
    { n:'Schöningen', lat:52.1, lon:10.9, t:200000, te:200000, d:'Finely made wooden throwing spears, long dated ~300 ka and now redated to ~200 ka (Leder et al. 2025).' },
    { n:'Apidima Cave', lat:36.6, lon:22.4, t:210000, te:170000, d:'Possible early sapiens in Greece (~210 ka) — an early, failed dispersal.' },
    { n:'Misliya Cave', lat:32.7, lon:34.97, t:185000, te:177000, d:'Modern human jaw in the Levant (~185 ka).' },
    { n:'Pinnacle Point', lat:-34.2, lon:22.09, t:164000, te:50000, d:'Shellfish, ochre and bladelets (~164 ka) in a coastal cave: sea foods sustained people through a glacial stage.' },
    { n:'Baishiya Karst Cave', lat:35.45, lon:102.57, t:160000, te:48000, d:'Xiahe Denisovan mandible on the Tibetan Plateau (≥160 ka) — Denisovans adapted to altitude; Tibetans later inherited their EPAS1 variant.' },
    { n:'Harbin', lat:45.75, lon:126.6, t:146000, te:146000, d:'"Dragon Man" (H. longi, ~146 ka) — identified as Denisovan from proteins and mtDNA in 2025.' },
    { n:'Penghu Channel', lat:23.5, lon:119.6, t:130000, te:10000, d:'Jaw dredged from the drowned Taiwan land bridge; proteins identify a male Denisovan (2025).' },
    { n:'Nesher Ramla', lat:31.7, lon:34.9, t:130000, te:120000, d:'Archaic Homo with Neanderthal-like features (~130 ka), in a Levantine contact zone.' },
    { n:'Skhul & Qafzeh', lat:32.67, lon:34.97, t:120000, te:90000, d:'Early modern humans in the Levant (~120–90 ka); Neanderthals later reoccupy the region.' },
    { n:'Denisova Cave', lat:51.4, lon:84.68, t:100000, te:20000, d:'Denisovans, Neanderthals and later modern humans. "Denny" (~90 ka) had a Neanderthal mother and a Denisovan father.' },
    { n:'Blombos Cave', lat:-34.41, lon:21.22, t:100000, te:70000, d:'Engraved ochre and shell beads (~100–75 ka): symbolic culture.' },
    { n:'Callao Cave', lat:17.7, lon:121.8, t:67000, te:50000, d:'Homo luzonensis (~67–50 ka).' },
    { n:'Madjedbebe', lat:-12.5, lon:132.9, t:65000, te:50000, d:'Possibly the earliest occupation of Sahul (~65 ka, debated; ≥50 ka is secure).' },
    { n:'Shanidar Cave', lat:36.8, lon:44.2, t:60000, te:45000, d:'Neanderthal burials; care for the injured.' },
    { n:'Liang Bua', lat:-8.53, lon:120.45, t:60000, te:50000, d:'H. floresiensis ("hobbit", ~1 m tall, ~420 cc brain), present until ~50 ka.' },
    { n:'Leang Karampuang', lat:-4.9, lon:119.6, t:51200, te:51200, d:'Oldest known figurative cave art (≥51 ka), Sulawesi.' },
    { n:'Grotte Mandrin', lat:44.4, lon:4.75, t:54000, te:42000, d:'Early modern humans briefly in France (~54 ka), then Neanderthals again.' },
    { n:'Bacho Kiro', lat:42.95, lon:25.43, t:46000, te:42000, d:'Early Upper Palaeolithic modern humans with recent Neanderthal ancestors.' },
    { n:'Ranis & Zlatý kůň', lat:50.66, lon:11.56, t:45000, te:43000, d:'Genomes of the earliest Europeans (~45 ka): a small, interrelated group whose Neanderthal admixture dates to ~1,800 years earlier. They left no descendants.' },
    { n:'Ust\'-Ishim', lat:57.7, lon:71.2, t:45000, te:45000, d:'Siberian man (~45 ka) carrying long Neanderthal segments; dates the main admixture pulse to ~50–43 ka.' },
    { n:'Peştera cu Oase', lat:45.1, lon:21.9, t:40000, te:37000, d:'Oase 1 had a Neanderthal ancestor only 4–6 generations back.' },
    { n:'Tianyuan Cave', lat:39.65, lon:115.85, t:40000, te:39000, d:'Early East Asian with ancestry linked to some South Americans.' },
    { n:'Vindija Cave', lat:46.3, lon:16.1, t:45000, te:40000, d:'High-quality Neanderthal genome; closest to the population that admixed with sapiens.' },
    { n:'Lake Mungo', lat:-33.7, lon:143.1, t:42000, te:40000, d:'Ritual burial and cremation in Australia (~42 ka).' },
    { n:'Chauvet Cave', lat:44.39, lon:4.42, t:36000, te:28000, d:'Masterful paintings of lions, rhinos and horses.' },
    { n:'Mal\'ta', lat:52.9, lon:103.5, t:24000, te:24000, d:'"Ancient North Eurasian" boy — ancestry shared by Native Americans and Europeans.' },
    { n:'White Sands', lat:32.8, lon:-106.3, t:23000, te:21000, d:'Human footprints (~23–21 ka) in North America during the LGM.' },
    { n:'Ohalo II', lat:32.72, lon:35.57, t:23000, te:23000, d:'Brush huts of fisher-gatherers on the Sea of Galilee (~23 ka): ground wild barley and the first small trials at cultivation.' },
    { n:'Cooper\'s Ferry', lat:45.6, lon:-116.4, t:16000, te:15000, d:'Stemmed points, pits and hearths (~16 ka) on the Salmon River, Idaho: people south of the ice sheets early, perhaps by the Pacific coast.' },
    { n:'Paisley Caves', lat:42.7, lon:-120.5, t:14300, te:12000, d:'Human coprolites with human DNA (~14.3 ka), Oregon: pre-Clovis Americans.' },
    { n:'Mezhyrich', lat:49.9, lon:31.4, t:15000, te:14000, d:'Dwellings built from mammoth bones.' },
    { n:'Monte Verde', lat:-41.5, lon:-73.2, t:14500, te:14500, d:'Settlement in southern Chile (~14.5 ka).' },
    { n:'Göbekli Tepe', lat:37.22, lon:38.92, t:11600, te:10000, d:'Monumental enclosures built by hunter-gatherers.' },
    { n:'Jericho', lat:31.87, lon:35.44, t:10500, te:8500, d:'A Pre-Pottery Neolithic town with a stone wall and tower (~10.5 ka): walls before metal, and before full farming.' },
    { n:'Kuk Swamp', lat:-5.78, lon:144.3, t:10000, te:4000, d:'Independent agriculture in New Guinea.' },
    { n:'Guilá Naquitz', lat:16.9, lon:-96.3, t:10000, te:6000, d:'Oaxaca rock shelter with the earliest domesticated squash (~10 ka) and, later, some of the oldest maize cobs (~6.2 ka).' },
    { n:'Mehrgarh', lat:29.4, lon:67.6, t:9000, te:4600, d:'Early farming village in Baluchistan (~9 ka): wheat, barley and zebu cattle at the edge of the Indus plain.' },
    { n:'Jiahu', lat:33.6, lon:113.7, t:9000, te:7700, d:'Early rice cultivation, fermented drinks, bone flutes.' },
    { n:'Çatalhöyük', lat:37.67, lon:32.83, t:9100, te:7950, d:'Dense Neolithic town of mudbrick houses.' },
    { n:'Vinča', lat:44.76, lon:20.62, t:7400, te:6500, d:'Large Balkan Neolithic tells; incised "Vinča signs" (proto-writing?) and early copper smelting.' },
    { n:'Trypillia megasites', lat:48.7, lon:30.5, t:6000, te:5400, d:'Settlements of 10,000+ people in Ukraine (Maidanetske, Talianki) — and then deliberate abandonment.' },
    { n:'Newgrange', lat:53.69, lon:-6.48, t:5200, te:4500, d:'Passage tomb aligned to the winter solstice sunrise.' },
    { n:'Uruk', lat:31.32, lon:45.64, t:5300, te:1700, d:'One of the first cities (~40,000 people); cuneiform writing begins ~5,200 years ago.' },
    { n:'Abydos', lat:26.18, lon:31.92, t:5200, te:4600, d:'Early Egyptian hieroglyphic labels and royal tombs.' },
    { n:'Caral', lat:-10.89, lon:-77.52, t:4800, te:3800, d:'Pyramids and plazas: the oldest city in the Americas.' },
    { n:'Stonehenge', lat:51.18, lon:-1.83, t:4500, te:3500, d:'Sarsen circle raised ~4,500 years ago by Neolithic farmers.' },
    { n:'Mohenjo-daro', lat:27.33, lon:68.14, t:4500, te:3800, d:'Planned brick city of the Indus civilisation, with drains and an undeciphered script.' },
    { n:'Erlitou', lat:34.69, lon:112.69, t:3800, te:3500, d:'Palatial capital, often linked to the Xia dynasty; bronze casting.' },
    { n:'Anyang', lat:36.12, lon:114.32, t:3250, te:3050, d:'Shang capital: oracle-bone inscriptions, the earliest Chinese writing.' },
    { n:'San Lorenzo (Olmec)', lat:17.75, lon:-94.75, t:3200, te:2900, d:'Colossal stone heads; the Olmec "mother culture" of Mesoamerica.' },
    { n:'Teouma (Lapita)', lat:-17.75, lon:168.4, t:3000, te:2800, d:'Lapita cemetery on Efate, Vanuatu (~3,000 BP): the first people of Remote Oceania, with dentate-stamped pottery; Tonga follows by ~2,840 BP.' },
    { n:'Madagascar', lat:-19.5, lon:47, t:1500, te:0, d:'Settled ~1,500–1,000 BP by Austronesian sailors from Borneo, who later mixed with East Africans (earlier traces are debated).' },
    { n:'Wairau Bar, Aotearoa', lat:-41.5, lon:174.05, t:746, te:626, d:'Among the first settlements of New Zealand (~1280 CE), the last large habitable land to be reached by people.' },
  ];
  if (window.I18n) I18n.data(SITES, ['n', 'd']); // site names and descriptions (English kept in n_en / d_en)

  const ui = { speed: 2, layer: 'pop', ancLin: null, evFilter: 'all', tab: 'ovr', btab: 'tree', sites: true, built: null, techSig: '', lastPop: 0 };

  function init() {
    // speed
    $('speed').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setSpeed(+b.dataset.s); });
    document.addEventListener('keydown', e => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
      if (e.code === 'Space') { e.preventDefault(); setSpeed(ui.speed ? 0 : (ui.prevSpeed || 2)); }
      if (/^Digit[1-5]$/.test(e.code)) setSpeed(+e.code.slice(5));
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyS') { e.preventDefault(); saveMenu(); return; } /* the Save screen of the game menu (js/menu.js) */
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'KeyF') { const d = tracked(); if (d) Render.flyTo(d.lat, d.lon); }
      if (e.code === 'KeyE') $('tExped').click();
      if (e.code === 'Escape') { if (S.viewId != null) { S.viewId = null; ui.built = null; refreshTracked(); } if (ui.exp) $('expCancel').click(); $('modal').classList.remove('show'); }
      if (e.code === 'KeyM') { const sel = $('layer'), n = sel.options.length; sel.selectedIndex = (sel.selectedIndex + (e.shiftKey ? n - 1 : 1)) % n; sel.dispatchEvent(new Event('change')); }
      if (e.code === 'KeyT' && ui.hoverCell >= 0) { const info = S.cellInfo(ui.hoverCell); if (info.length) { S.track(info[0].d.id); Render.flyTo(info[0].d.lat, info[0].d.lon); } }
      if (e.key === '?') helpModal();
    });
    $('layer').addEventListener('change', e => {
      if (e.target.value === 'settlement' && ui.layer !== 'settlement') ui.beforeSettlement = ui.layer;
      ui.layer = e.target.value;
      if (ui.layer === 'settlement' && ui.exp) $('expCancel').click();
      if (ui.layer === 'anc' && !ui.ancPicked) { const dd = tracked(); if (dd) { ui.ancLin = dd.lineage; ui.ancKey = null; } } for (const id of ['ancFrame', 'ancLin', 'ancKind']) if ($(id)) $(id).style.display = ui.layer === 'anc' ? '' : 'none'; $('traitSel').style.display = ui.layer === 'trait' ? '' : 'none'; fillAncLin(); legend(); });
    $('traitSel').innerHTML = '<optgroup label="' + T('Traits') + '">' + S.TRAIT_KEYS.map(k => `<option value="${k}">${S.TRAITS[k].n}</option>`).join('') + '</optgroup><optgroup label="' + T('Alleles (frequency)') + '">' + S.ALLELE_KEYS.map(k => `<option value="a:${k}">${S.ALLELES[k].n} (${S.ALLELES[k].gene})</option>`).join('') + '</optgroup>';
    ui.traitKey = 'brain';
    $('traitSel').addEventListener('change', e => { ui.traitKey = e.target.value; legend(); });
    $('tExped').addEventListener('click', () => { ui.exp = !ui.exp; document.body.classList.toggle('exp', ui.exp); $('expBar').style.display = ui.exp ? '' : 'none'; $('expInfo').textContent = T('Where your people could go. Migration and voyages happen on their own: hover a place to see what will happen, click for what you can do.'); legend(); });
    // rename / recolour your people: click the name or the swatch
    for (const id of ['tName', 'tSwatch']) { const el = $(id); el.style.cursor = 'pointer'; el.dataset.tip = T('Click to rename your people or change their colour'); el.addEventListener('click', () => { if (S.viewId == null) editPeople(); }); }
    $('statKey').innerHTML = '<optgroup label="' + T('Population') + '"><option value="pop:">' + T('Population') + '</option><option value="skills:">' + T('Skills') + '</option></optgroup><optgroup label="' + T('Traits') + '">' + S.TRAIT_KEYS.map(k => `<option value="trait:${k}">${S.TRAITS[k].n}</option>`).join('') + '</optgroup><optgroup label="' + T('Genes') + '">' + S.ALLELE_KEYS.map(k => `<option value="gene:${k}">${S.ALLELES[k].n}</option>`).join('') + '</optgroup><optgroup label="' + T('Population genetics') + '"><option value="uni:ydiv">' + T('Y diversity') + '</option><option value="uni:auto">' + T('Own-lineage share of the genome') + '</option><option value="uni:y">' + T('Own-lineage share of Y chromosomes') + '</option><option value="uni:mt">' + T('Own-lineage share of mtDNA') + '</option></optgroup>';
    $('statKey').value = 'trait:brain'; ui.statKey = 'trait:brain'; ui.statCmp = 'lineages';
    $('statKey').addEventListener('change', e => { ui.statKey = e.target.value; drawBottom(true); });
    $('statCmp').addEventListener('change', e => { ui.statCmp = e.target.value; drawBottom(true); });
    try { ui.legCol = !!localStorage.getItem('he.legCol'); ui.realmLegCol = localStorage.getItem('he.realmLegCol') !== '0'; ui.pickCol = !!localStorage.getItem('he.pickCol'); } catch (e) {}
    { // the legend starts folded on a small window (it would cover the globe) until the player opens or folds it themselves
      const small = window.matchMedia && matchMedia('(max-width: 1000px), (max-height: 600px)'); let own = false;
      try { own = localStorage.getItem('he.legCol') !== null; } catch (e) {}
      if (small && !own) { ui.legCol = small.matches; small.addEventListener('change', () => { let o = false; try { o = localStorage.getItem('he.legCol') !== null; } catch (e) {} if (!o) { ui.legCol = small.matches; legend(); } }); }
    }
    const pickCol = () => { const on = !!ui.pickCol && $('noTrack').style.display !== 'none'; $('left').classList.toggle('pickmini', on); $('ntMin').textContent = ui.pickCol ? '▾' : '▴'; };
    $('ntMin').addEventListener('click', () => { ui.pickCol = !ui.pickCol; try { localStorage.setItem('he.pickCol', ui.pickCol ? '1' : ''); } catch (e) {} pickCol(); });
    ui.pickColFn = pickCol; pickCol();
    S.on('hybrid', H => { const dd = tracked(); if (!dd || !H || !H.alive) return; modal('<h2>🧬 ' + T('A hybrid people') + '</h2><p>' + T('Where your people and their neighbours live side by side, a mixed community has formed: <b>{name}</b>. If it stays apart from both parents, it may become a lineage of its own.', { name: esc(H.name) }) + '</p>', [{ label: T('Keep guiding {name}', { name: dd.name }) }, { label: T('Guide the hybrids'), pri: true, fn: () => { if (!(S.followBranch && S.followBranch(H.id))) S.track(H.id); Render.flyTo(H.lat, H.lon); } }]); });
    // a split that carries what you invested in, or most of your people: ask which branch to follow (a viewpoint choice;
    // nothing switches unless you choose). Pauses like other events about your people when auto-pause is on.
    S.on('branchAsk', o => { const P = o && o.parent, C = o && o.child; if (!P || !C || !P.alive || !C.alive || S.trackedId !== P.id) return;
      if ($('modal').classList.contains('show')) return; /* another dialog is open: the offer stays in the Overview panel */
      if (ui.autoPause && ui.speed) setSpeed(0);
      const inv = (o.inv || []).map(k => (S.TRAITS[k] && S.TRAITS[k].n) || k).join(SEP);
      // where each half lives: its regions holding at least a tenth of it, largest first (at most three)
      const where = dd => { const r = new Float64Array(W.REGIONS.length); let tot = 0;
        for (let c = 0; c < dd.dens.length; c++) { const v = dd.dens[c]; if (v > 0) { r[W.region[c]] += v; tot += v; } }
        if (!tot) return esc(W.REGIONS[dd.region] || '');
        const top = [...r.keys()].filter(k => r[k] >= 0.1 * tot).sort((a, b) => r[b] - r[a]).slice(0, 3);
        return top.map(k => esc(W.REGIONS[k]) + ' ' + Math.round(100 * r[k] / tot) + '%').join(SEP); };
      modal('<h2>🌿 ' + T('Your people have split') + '</h2><p>' + T('<b>{child}</b> ({n}) now live apart from <b>{parent}</b> ({m}).', { child: esc(C.name), n: fmtPop(C.total), parent: esc(P.name), m: fmtPop(P.total) }) + '</p>'
        + '<p class="small">' + T('{name} live in: {where}', { name: '<b>' + esc(P.name) + '</b>', where: where(P) }) + '<br>' + T('{name} live in: {where}', { name: '<b>' + esc(C.name) + '</b>', where: where(C) }) + '</p>'
        + (inv ? '<p>' + T('Selection favours what you invested in ({traits}) more among {child} than among those you guide: it pays in their land, so they are likelier to keep it.', { traits: esc(inv), child: esc(C.name) }) + '</p>' : '')
        + (o.big ? '<p>' + T('They are now the larger part of your people.') + '</p>' : '')
        + '<p class="small">' + T('Follow either branch for {n} years (Overview panel), taking your saved evolution points and policies; the other goes on without you.', { n: S.BRANCH_WINDOW.toLocaleString() }) + '</p>',
        [{ label: T('Stay with {name}', { name: P.name }) }, { label: T('Follow {name}', { name: C.name }), pri: true, fn: () => { if (S.followBranch(C.id)) { const t = tracked(); if (t) Render.flyTo(t.lat, t.lon); ui.built = null; refreshTracked(); } } }]); });
    // the player's people absorbed into another lineage (assimilation): say so, and offer the last of the old lineage, if any
    S.on('trackedAssimilated', o => { const dd = o && o.d; if (!dd || !dd.alive) return;
      const left = o.left && o.left.alive && o.left.lineage === o.old.id ? o.left : null;
      modal('<h2>🧬 ' + T('Your people have been absorbed') + '</h2><p>' + T('After generations of intermarriage only <b>{own}%</b> of the ancestry of {name} is still {old}. They now count among the <b>{new}</b> and evolve, and are named, as part of that lineage.', { own: Math.round(o.own * 100), name: esc(o.oldName || dd.name), old: esc(S.linCommon(o.old)), new: esc(S.linCommon(o.now)) }) + '</p>'
        + (left ? '<p>' + T('Other {old} survive: {list}.', { old: esc(S.linCommon(o.old)), list: esc(left.name) }) + '</p>' : '<p>' + T('No other {old} population remains.', { old: esc(S.linCommon(o.old)) }) + '</p>'),
        [...(left ? [{ label: T('Guide {name}', { name: left.name }), fn: () => { S.track(left.id); Render.flyTo(left.lat, left.lon); } }] : []), { label: T('Keep guiding {name}', { name: dd.name }), pri: true }]); });
    S.on('loaded', () => { ui.toastSeen = null; ui.built = null; ui.pickSig = null; ui.ancKey = null; ui.ancPicked = false; ui.ancSig = null; rebuildEvents(); fillAncLin(); refreshTracked(); drawBottom(true); });
    $('expCancel').addEventListener('click', () => { ui.exp = false; document.body.classList.remove('exp'); $('expBar').style.display = 'none'; legend(); });
    $('ancLin').addEventListener('change', e => { if (ancFrame()) ui.ancKey = e.target.value; else ui.ancLin = +e.target.value; ui.ancPicked = true; legend(); });
    if ($('ancFrame')) $('ancFrame').addEventListener('change', e => { ui.ancFrame = e.target.value; if (!ui.ancPicked) ui.ancKey = null; fillAncLin(); legend(); }); // reference frame: lineages today, of 400 ka or of 2 Ma
    if ($('ancKind')) $('ancKind').addEventListener('change', e => { ui.ancKind = e.target.value; legend(); }); // genome, Y chromosome or mtDNA
    ui.labels = true; /* sites, labels, auto-pause, language and autosave are set from Options in the game menu (js/menu.js) */
    $('evFilter').addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      ui.evFilter = b.dataset.f;
      [...$('evFilter').children].forEach(x => x.classList.toggle('on', x === b));
      rebuildEvents();
    });
    { // filter by category (culture, conflict, climate…), on top of All / Key / Mine / My lineage
      const sel = document.createElement('select'); sel.id = 'evCat'; sel.title = T('Show only one kind of entry');
      sel.innerHTML = `<option value="">${T('All categories')}</option>` + EV_CATS.map(([k, n]) => `<option value="${k}">${n}</option>`).join('');
      $('evFilter').after(sel);
      sel.addEventListener('change', () => { ui.evCat = sel.value || null; rebuildEvents(); });
    }
    $('tabDes').addEventListener('click', e => { const g = e.target.closest && e.target.closest('.goTrait'); if (g) goTrait(g.dataset.trait); }); /* a destiny's trait condition → its Biology/Society row */
    document.querySelectorAll('.tab').forEach(b => b.addEventListener('click', () => {
      if (ui.tab !== b.dataset.tab) window.GameAudio?.cueEffect('panelOpen');
      ui.tab = b.dataset.tab;
      document.querySelectorAll('.tab').forEach(x => x.classList.toggle('on', x === b));
      for (const [t, id] of [['ovr', 'tabOvr'], ['bio', 'tabBio'], ['gen', 'tabGen'], ['eco', 'tabEco'], ['soc', 'tabSoc'], ['cul', 'tabCul'], ['des', 'tabDes']]) $(id).style.display = ui.tab === t ? '' : 'none';
      document.querySelector('.tabwrap').scrollTop = 0;
      ui.techSig = ''; ui.desSig = '';
      setTimeout(autoFold, 80); // after the tab has filled
    }));
    /* on small screens the population panel sits above the bottom bar: a tab longer than the panel folds the bar away, and a
       short one brings it back. Once you reopen the bar yourself it is left alone */
    function autoFold() {
      if (ui.noAutoFold || matchMedia('(min-width: 901px) and (min-height: 621px)').matches) return;
      const tw = document.querySelector('.tabwrap'), B = $('bottom'), long = tw && tw.scrollHeight > tw.clientHeight + 40, folded = B.classList.contains('collapsed');
      if (long && !folded) { ui.autoFolded = true; $('collapse').click(); ui.autoFolded = true; }
      else if (!long && folded && ui.autoFolded) { ui.autoFolded = false; $('collapse').click(); }
    }
    document.querySelectorAll('.btab[data-b]').forEach(b => b.addEventListener('click', () => {
      if (ui.btab !== b.dataset.b || $('bottom').classList.contains('collapsed')) window.GameAudio?.cueEffect('panelOpen');
      ui.btab = b.dataset.b;
      document.querySelectorAll('.btab[data-b]').forEach(x => x.classList.toggle('on', x === b));
      $('bTree').style.display = ui.btab === 'tree' ? '' : 'none';
      $('bClim').style.display = ui.btab === 'clim' ? '' : 'none';
      $('bPops').style.display = ui.btab === 'pops' ? '' : 'none';
      $('bStats').style.display = ui.btab === 'stats' ? '' : 'none';
      $('bottom').classList.remove('collapsed'); document.body.classList.remove('bc');
      drawBottom(true);
    }));
    $('collapse').addEventListener('click', () => {
      if (ui.autoFolded && $('bottom').classList.contains('collapsed')) ui.noAutoFold = true; /* you reopened it: no more folding */
      ui.autoFolded = false;
      const c = $('bottom').classList.toggle('collapsed');
      document.body.classList.toggle('bc', c);
      $('collapse').textContent = c ? '▴' : '▾';
    });
    $('pAuto').addEventListener('change', e => { const d = tracked(); if (d) d.policy.auto = e.target.checked; });
    $('tFocus').addEventListener('click', () => { const d = tracked(); if (d) Render.flyTo(d.lat, d.lon); });
    $('tSwitch').addEventListener('click', () => { S.trackedId = null; ui.built = null; ui.pickSig = null; refreshTracked(); });
    $('tMini').addEventListener('click', () => { const m = $('left').classList.toggle('mini'); $('tMini').textContent = m ? '▾' : '▴'; window.dispatchEvent(new Event('resize')); });
    // the side panels' inner edges can be dragged to resize them (css: --lw, --rw); the bottom bar starts beside the left one
    const panelGrip = (P, id, cssVar, store, side) => { const grip = document.createElement('div'); grip.id = id; grip.className = 'pgrip ' + side; grip.title = T('Drag to resize the panel, or double-click to reset'); P.appendChild(grip);
      const setW = (w, save) => { if (w == null) document.documentElement.style.removeProperty(cssVar); else document.documentElement.style.setProperty(cssVar, Math.round(Math.max(260, Math.min(w, innerWidth * 0.55, 760))) + 'px');
        if (save) try { localStorage.setItem(store, w == null ? '' : String(Math.round(w))); } catch (e) {} fitName(); };
      try { const w = +localStorage.getItem(store); if (w) setW(w); } catch (e) {}
      let raf = 0;
      grip.addEventListener('pointerdown', e => { e.preventDefault(); grip.setPointerCapture(e.pointerId); document.body.classList.add('lresize');
        const x0 = e.clientX, w0 = P.getBoundingClientRect().width, sg = side === 'r' ? 1 : -1;
        const mv = ev => { const w = w0 + sg * (ev.clientX - x0); cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { setW(w); window.dispatchEvent(new Event('resize')); }); };
        const up = ev => { grip.removeEventListener('pointermove', mv); grip.removeEventListener('pointerup', up); document.body.classList.remove('lresize'); setW(w0 + sg * (ev.clientX - x0), true); window.dispatchEvent(new Event('resize')); };
        grip.addEventListener('pointermove', mv); grip.addEventListener('pointerup', up); });
      grip.addEventListener('dblclick', () => { setW(null, true); window.dispatchEvent(new Event('resize')); }); };
    panelGrip($('left'), 'lGrip', '--lw', 'he.lw', 'r');
    panelGrip($('right'), 'rGrip', '--rw', 'he.rw', 'l');
    if (innerHeight < 620 || innerWidth < 760) { $('bottom').classList.add('collapsed'); document.body.classList.add('bc'); $('collapse').textContent = '▴'; }
    const bottom = $('bottom'), grip = $('bottomGrip');
    let drag = null;
    const setHeight = height => {
      bottom.dataset.resized = '1';
      document.documentElement.style.setProperty('--drawer-height', Math.round(Math.max(96, Math.min(innerHeight * 0.72, height))) + 'px');
      grip.setAttribute('aria-valuenow', Math.round(bottom.getBoundingClientRect().height));
      drawBottom(true);
    };
    const saveHeight = () => { try { localStorage.setItem('he.bottomHeight', String(Math.round(bottom.getBoundingClientRect().height))); } catch (e) {} };
    try { const h = Number(localStorage.getItem('he.bottomHeight')); if (h > 0) setHeight(h); } catch (e) {}
    grip.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      drag = { y: e.clientY, h: bottom.getBoundingClientRect().height, id: e.pointerId, moved: false };
      grip.setPointerCapture(e.pointerId); e.preventDefault();
    });
    grip.addEventListener('pointermove', e => {
      if (!drag || e.pointerId !== drag.id) return;
      const delta = drag.y - e.clientY;
      if (!drag.moved && Math.abs(delta) < 4) return;
      if (bottom.classList.contains('collapsed')) { if (delta <= 0) return; $('collapse').click(); }
      drag.moved = true; setHeight(drag.h + delta);
    });
    grip.addEventListener('lostpointercapture', () => { if (drag?.moved) saveHeight(); drag = null; });
    grip.addEventListener('keydown', e => {
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
      e.preventDefault();
      if (bottom.classList.contains('collapsed')) { if (e.key === 'ArrowDown') return; $('collapse').click(); }
      setHeight(bottom.getBoundingClientRect().height + (e.key === 'ArrowUp' ? 24 : -24)); saveHeight();
    });
    // tree hover
    const tcv = $('treeCv');
    tcv.addEventListener('mousemove', e => {
      const r = tcv.getBoundingClientRect();
      const l = Tree.laneAt(e.clientY - r.top);
      Tree.setHover(l);
      if (l && l.D) { showTip(e.clientX, e.clientY, peopleTip(l.D)); return; }
      if (l) {
        const L = l.L;
        const ds = S.alive().filter(d => d.lineage === L.id);
        const pop = ds.reduce((s, d) => s + d.total, 0);
        const anc = {}; for (const d of ds) for (const k in d.anc) anc[k] = (anc[k] || 0) + d.anc[k] * d.total / Math.max(1, pop);
        const ancS = SEQ(Object.entries(anc).filter(([k, v]) => v > 0.0005).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${esc(S.linCommon(S.lin(+k)))} ${(v * 100).toFixed(v < 0.01 ? 2 : 1)}%`));
        const par = L.parent ? S.lin(L.parent) : null;
        showTip(e.clientX, e.clientY, `<div class="h" style="color:${L.color}">${esc(S.linCommon(L))} <span class="m">${esc(S.linName(L))}</span></div>
          <div class="m">${SEQ(T('Arose {when}', { when: fmtShort(L.born) }) + (par ? T(' from {parent}', { parent: esc(S.linCommon(par)) }) : '') + (L.parent2 ? T(' × {other} (hybrid speciation)', { other: esc(S.linCommon(S.lin(L.parent2))) }) : ''), L.died !== null && T('extinct {when}', { when: fmtShort(L.died) }))}</div>
          ${L.died === null ? `<div>${ds.length > 1 ? T('Population {pop} in {n} demes', { pop: fmtPop(pop), n: ds.length }) : T('Population {pop} in {n} deme', { pop: fmtPop(pop), n: ds.length })}</div><div class="m">${ancS}</div>` : ''}
          <div class="m">${T('Regions reached: {list}', { list: [...L.regions].map(r => W.REGIONS[r]).join(SEP) })}</div>${L.died === null ? `<div class="m">${T('Click to view this lineage.')}</div>` : ''}`);
      } else hideTip();
    });
    tcv.addEventListener('mouseleave', () => { Tree.setHover(null); hideTip(); });
    // a people in the peoples view: where it came from, how many, its ancestry and the admixture it took in
    function peopleTip(d) {
      const L = S.lin(d.lineage), par = d.splitFrom != null ? S.deme(d.splitFrom) : null, into = d.mergedInto != null ? S.deme(d.mergedInto) : null;
      const anc = SEQ(Object.entries(d.anc || {}).filter(([k, v]) => v > 0.0005).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${esc(S.linCommon(S.lin(+k)))} ${(v * 100).toFixed(v < 0.01 ? 2 : 1)}%`));
      const ps = (d.pulses || []).filter(p => p.amt >= 0.002).map(p => Object.assign({ p }, S.pulseInfo(p))).filter(x => x.date <= d.born + 1).sort((a, b) => b.p.amt - a.p.amt).slice(0, 6);
      const pl = ps.map(x => { const Ls = S.lin(x.p.src), src = S.deme(x.p.who), c = src ? S.demeColor(src) : Ls ? Ls.color : '#888';
        const who = x.p.src !== d.lineage && Ls ? esc(S.linCommon(Ls)) + (x.p.nm ? ` (${esc(x.p.nm)})` : '') : esc(x.p.nm || (src && src.name) || '?');
        return `<span style="color:${c}">■</span> ${who}: ${DETAILS((x.p.amt * 100).toFixed(x.p.amt < 0.01 ? 2 : 1) + '%', x.kind === 'pulse' ? T('~{t}', { t: fmtShort(Math.round(x.date / 100) * 100) }) : T('{a}–{b}', { a: fmtShort(Math.round(x.p.t0 / 100) * 100), b: fmtShort(Math.round(x.p.t1 / 100) * 100) }))}`; }).join('<br>');
      return `<div class="h" style="color:${S.demeColor(d)}">${esc(d.label || d.name)}${L && !(d.label || d.name || '').includes(S.linCommon(L)) ? ` <span class="m">${esc(S.linCommon(L))}</span>` : ''}</div>
        <div class="m">${SEQ(T('Arose {when}', { when: fmtShort(d.born) }) + (par ? T(' from {parent}', { parent: esc(par.name) }) : ''), d.hybridOf ? T('hybrid population') : '', !d.alive && (into ? T('absorbed by {name} {when}', { name: esc(into.name), when: fmtShort(d.died) }) : T('died out {when}', { when: fmtShort(d.died) })))}</div>
        ${d.alive ? `<div>${SEQ(T('Population {pop}', { pop: fmtPop(d.total) }), W.REGIONS[d.region])}</div>` : ''}
        ${anc ? `<div class="m">${anc}</div>` : ''}${pl ? `<div class="m" style="margin-top:3px">${T('Gene flow received (cumulative, before later dilution):')}<br>${pl}</div>` : ''}${d.alive ? `<div class="m">${T('Click to view this people.')}</div>` : ''}`;
    }
    // phylogeny toolbar: which lineages, what time span, a taller chart. The wheel scrolls the rows; a click views the lineage.
    { const SEGS = [['treeShow', 'show'], ['treeSpan', 'span']];
      const sync = () => { for (const [id, k] of SEGS) $(id).querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === Tree.view[k])); };
      for (const [id, k] of SEGS) $(id).querySelectorAll('button').forEach(b => b.onclick = () => { Tree.setView(k, b.dataset.v); sync(); Tree.draw(tcv); });
      // lineages ⇄ peoples: the button, or a double-click on a lineage's row
      const lvBtn = $('treeLevel');
      const syncLevel = () => { const pe = Tree.view.level === 'peoples';
        lvBtn.textContent = pe ? '◂ ' + T('Lineages') : T('Peoples') + ' ▸'; lvBtn.classList.toggle('on', pe); };
      lvBtn.onclick = () => { Tree.setLevel(Tree.view.level === 'peoples' ? 'lineage' : 'peoples'); syncLevel(); Tree.draw(tcv); };
      tcv.addEventListener('dblclick', e => {
        if (Tree.view.level === 'peoples') return;
        const r = tcv.getBoundingClientRect(), l = Tree.laneAt(e.clientY - r.top); if (!l) return;
        Tree.setLevel('peoples', l.L.id); syncLevel(); hideTip(); Tree.draw(tcv);
      });
      sync(); syncLevel();
      tcv.addEventListener('wheel', e => { if (Tree.scrollBy(e.deltaY)) { e.preventDefault(); Tree.draw(tcv); } }, { passive: false });
      tcv.addEventListener('click', e => {
        const r = tcv.getBoundingClientRect(), l = Tree.laneAt(e.clientY - r.top);
        if (l && l.D) { if (l.D.alive) { Render.flyTo(l.D.lat, l.D.lon); if (l.D.id !== S.trackedId) inspect(l.D.id); } return; }
        if (!l || l.L.died !== null) return;
        const ds = S.alive().filter(d => d.lineage === l.L.id).sort((a, b) => b.total - a.total); if (!ds.length) return;
        const t = tracked(), x = t && t.lineage === l.L.id ? t : ds[0];
        Render.flyTo(x.lat, x.lon); if (t && x.id !== t.id) inspect(x.id);
      }); }
    S.on('event', e => {
      addEvent(e, true);
      const d = tracked();
      if ((ui.autoPause || ui.speed === 5) && d && e.important && ui.speed && (e.mine !== undefined ? e.mine : e.text.includes(d.name) || isYours(e.text))) { /* only events about your own people */
        const ff = ui.speed === 5; setSpeed(0); if (ff) ui.ffMsg = e.text.length > 90 ? e.text.slice(0, 88) + '…' : e.text; $('date').classList.add('flash'); setTimeout(() => $('date').classList.remove('flash'), 1500);
      }
    });
    ui.autoPause = !!ui.autoPause;
    S.on('tracked', () => { ui.built = null; refreshTracked(); });
    S.on('trackedDied', d => onTrackedDied(d));
    S.on('end', () => setTimeout(showEnd, 300));
    S.on('lineage', () => fillAncLin());
    window.addEventListener('resize', () => { drawBottom(true); fitName(); });
  }
  // event texts addressed to the player start with "Your" (or its translation)
  const isYours = txt => txt.startsWith('Your') || txt.startsWith(T('Your'));
  function setSpeed(s) { if (s) { ui.prevSpeed = s; ui.ffMsg = null; } ui.speed = s; ui.ff = null; [...$('speed').children].forEach(b => b.classList.toggle('on', +b.dataset.s === s)); }
  function tracked() { return S.deme(S.trackedId); }

  // ---- ancestry reference frames: the lineages of today, of 400 ka and of 2 Ma (see Sim.ancIn) ----
  const FRAME_N = { now: T('Lineages today'), '400ka': T('Lineages of 400 ka'), '2ma': T('Founders of 2 Ma') };
  const FRAME_TIP = { now: T('Ancestry by lineage as the lineages are known today: a lineage that has split off since carries its own name.'),
    '400ka': T('Ancestry measured against the lineages alive 400,000 years ago: every later lineage counts as the one it descends from.'),
    '2ma': T('Ancestry measured against the founders of two million years ago: every later lineage counts as the founder it descends from.') };
  // the frame of the Ancestry map: the player's choice while it exists, else the lineages of 400 ka once there are any, else today's. null = today's lineages
  function ancFrame() { const f = ui.ancFrame; if (f === 'now') return null; if (f && S.frameOn(f)) return f; return f ? null : S.frameOn('400ka') ? '400ka' : null; }
  // what the Ancestry map shows: { frame, key } (key: a frame item, or a lineage id when frame is null)
  function ancPick() { const f = ancFrame(); return { frame: f, key: f ? ui.ancKey : ui.ancLin }; }
  // a people's shares in a frame, largest first: [{ k, v, name, color }]
  function ancRows(d, frame, kind) {
    const v = S.ancIn(d, frame, kind);
    return Object.entries(v).map(([k, x]) => { const it = frame ? S.frameItem(frame, k) : S.lin(+k); return it ? { k, v: x, name: frame ? S.frameName(it) : S.linCommon(it), color: it.color } : null; }).filter(Boolean).sort((a, b) => b.v - a.v);
  }
  function fillAncLin() {
    const sel = $('ancLin'), fs = $('ancFrame'), A = S.alive(), f = ancFrame();
    if (fs) {
      fs.innerHTML = ['now', '400ka', '2ma'].map(k => `<option value="${k}"${k !== 'now' && !S.frameOn(k) ? ' disabled' : ''}>${FRAME_N[k]}${k !== 'now' && !S.frameOn(k) ? T(' (from 400 ka on)') : ''}</option>`).join('');
      fs.value = f || 'now';
    }
    if (f) { /* the frame's lineages that living peoples still descend from */
      const tot = {}; for (const d of A) { const v = S.ancIn(d, f); for (const k in v) if (v[k] > 0.0005) tot[k] = Math.max(tot[k] || 0, v[k]); }
      const its = S.frameList().find(x => x.id === f).items.filter(it => tot[it.k]);
      sel.innerHTML = its.map(it => `<option value="${it.k}">${esc(S.frameName(it))}${it.gone ? T(' (extinct)') : ''}</option>`).join('');
      if (!its.some(it => it.k === ui.ancKey)) { const dd = tracked(), top = dd && ancRows(dd, f)[0]; ui.ancKey = top && its.some(it => it.k === top.k) ? top.k : its.length ? its[0].k : null; }
      if (ui.ancKey != null) sel.value = ui.ancKey;
      return;
    }
    const cur = ui.ancLin;
    const ls = S.lineages.filter(L => L.died === null || A.some(d => (d.anc[L.id] || 0) > 0.0005));
    sel.innerHTML = ls.map(L => `<option value="${L.id}">${esc(S.linCommon(L))}${L.died !== null ? T(' (extinct)') : ''}</option>`).join('');
    if (cur && ls.some(L => L.id === cur)) sel.value = cur; else if (ls.length) { ui.ancLin = ls[ls.length - 1].id; sel.value = ui.ancLin; }
  }
  // Overview: the ancestry of your people against each frame, under the bar for today's lineages
  function ancFramesHTML(d) {
    if (S.SCENARIOS[S.scenario] && S.SCENARIOS[S.scenario].hist) return ''; // a historical start (1 CE, 1950) has no deep frames: every people descends from the same modern humans
    const row = (id, rows) => `<div class="ancrow" data-tip="${esc(FRAME_TIP[id])}"><div class="ancl">${FRAME_N[id]}</div><div class="ancbar">${rows.map(x => `<div style="width:${x.v * 100}%;background:${x.color}"></div>`).join('')}</div>`
      + `<div class="small">${rows.filter(x => x.v > 0.0002).map(x => `<span style="color:${x.color}">■</span> ${esc(x.name)} ${(x.v * 100).toFixed(x.v < 0.01 ? 2 : 1)}%`).join(' &nbsp; ')}</div></div>`;
    const fr = S.frameList();
    let h = fr.map(F => row(F.id, ancRows(d, F.id))).join('');
    if (!S.frameOn('400ka')) h = `<div class="ancrow" data-tip="${esc(FRAME_TIP['400ka'])}"><div class="ancl">${FRAME_N['400ka']}</div><div class="small">${T('Recorded when the game reaches 400,000 years ago.')}</div></div>` + h;
    return h;
  }
  // today's lineages say nothing more than the newest frame while no lineage has split, merged or been renamed since
  function ancSameAsFrame(d) {
    const F = S.frameList()[0]; if (!F) return false;
    const now = ancRows(d, null).filter(x => x.v > 0.0002), fr = ancRows(d, F.id).filter(x => x.v > 0.0002);
    return now.length === fr.length && now.every((x, i) => x.name === fr[i].name && Math.abs(x.v - fr[i].v) < 1e-6);
  }
  function legend() {
    const el = $('legend');
    if ($('settlementPreview')) $('settlementPreview').checked = ui.layer === 'settlement' && !ui.exp;
    if (ui.exp) {
      el.style.display = 'block';
      el.classList.remove('col'); el.innerHTML = '<div>⛵ ' + T('Voyage reach') + '</div><div class="cat"><span class="sw" style="background:rgb(80,170,255)"></span>' + T('Sea within your craft\'s range') + '</div><div class="cat"><span class="sw" style="background:rgb(255,120,40)"></span>' + T('Open water beyond it (risky)') + '</div><div class="grad" style="background:linear-gradient(90deg,#c82828,#f0c83c,#50e678)"></div><div class="ends"><span>' + T('landing unlikely') + '</span><span>' + T('likely') + '</span></div>';
      return;
    }
    const cats = list => list.map(x => `<div class="cat"><span class="sw" style="background:rgb(${x.c.join(',')})"></span>${x.n}</div>`).join('');
    let html = null;
    if (ui.layer === 'settlement') html = '<div>' + T('Settlement preferences') + '</div>' + cats([{ n: T('Favour'), c: [114, 202, 125] }, { n: T('Avoid'), c: [231, 99, 108] }]) + '<div class="small">' + T('Neutral areas show the terrain.') + '</div>';
    else if (ui.layer === 'tools') html = '<div>' + T('Most advanced tool culture') + '</div>' + cats(Bio.TOOL_TIERS);
    else if (ui.layer === 'life') html = '<div>' + T('Main way of life') + '</div>' + cats(Bio.LIFEWAYS);
    else if (ui.layer === 'karst') html = '<div>' + T('Caves & karst') + '</div><div class="grad" style="background:linear-gradient(90deg,#2a2a35,#7a6a9a,#e6d8ff)"></div><div class="ends"><span>' + T('none') + '</span><span>' + T('cave country') + '</span></div>';
    else if (ui.layer === 'death') html = '<div>' + T('Leading cause of adult death') + '</div>' + cats(Bio.DEATHS);
    else if (typeof Disease !== 'undefined' && Disease.isLayer(ui.layer)) html = Disease.legendHTML(ui.layer); /*disease:legend*/
    else if (ui.layer === 'landuse') html = '<div>' + T('Human impact on the land') + '</div>' + cats(Bio.LANDUSE.slice(1, 4)) + '<div class="cat"><span class="sw" style="background:rgb(120,40,40)"></span>' + T('Overhunted (game depleted)') + '</div>';
    else if (ui.layer === 'food') html = '<div>' + T('Largest source of calories') + '</div>' + cats(Bio.FOODS.map(f => ({ n: f.ic + ' ' + f.n, c: f.c })));
    else if (ui.layer === 'wild') html = '<div>' + T('Wild ancestors of domesticates') + '</div>' + Object.keys(Bio.WILDDOM).filter(k => !Bio.WILDDOM[k].fantasy).map(k => { const def = (k.startsWith('c:') ? Bio.CROPS : Bio.ANIMALS)[k.slice(2)]; const c = (Render.WILD_COL || {})[k] || [200, 200, 200]; return `<div class="cat"><span class="sw" style="background:rgb(${c.join(',')})"></span>${def.ic} ${def.n}</div>`; }).join('') + '<div class="small">' + T('Each place shows its hardest-to-tame species. Hunted-out herds vanish.') + '</div>';
    else if (ui.layer === 'limit') html = '<div>' + T('What limits your people most') + '</div>' + cats(S.LIMITS || []) + '<div class="small">' + T('Strongest of the main limits in each place (faint = mild). Competition from other peoples is not shown; hover a place for the details.') + '</div>';
    else if (ui.layer === 'social') html = '<div>' + T('Social / mating system') + '</div>' + cats(Object.values(S.SOCIAL).map((s, i) => ({ n: s.ic + ' ' + s.n, c: SOC_COL[i], k: s })).filter(x => !x.k.kinds || S.mode.manyKinds));
    else {
      const tk = ui.traitKey || 'brain';
      const tn = tk.startsWith('a:') ? T('{allele} allele frequency', { allele: S.ALLELES[tk.slice(2)].n }) : S.TRAITS[tk].n;
      const td = !tk.startsWith('a:') && S.TRAITS[tk];
      const ap = ancPick(), apIt = ap.frame ? S.frameItem(ap.frame, ap.key) : ap.key != null && S.lin(ap.key);
      const m = { anc:[T(ui.ancKind === 'y' ? 'Share of Y chromosomes (father lines) from {name}' : ui.ancKind === 'mt' ? 'Share of mtDNA (mother lines) from {name}' : 'Share of ancestry from {name}', { name: apIt ? (ap.frame ? S.frameName(apIt) : S.linCommon(apIt)) : T('selected lineage') }) + '<div class="small">' + FRAME_N[ap.frame || 'now'] + '</div>','linear-gradient(90deg,#1a1440,#5a2a8a,#d2507a,#ffd166)','0%','100%'],
        temp:[T('Mean annual temperature'),'linear-gradient(90deg,#2f4bd8,#58c0e8,#f3f0d0,#f0a040,#d83030)','−30 °C','+30 °C'],
        cap:[T('Carrying capacity for your group (whole globe)'),'linear-gradient(90deg,#300,#a33,#ea4,#ff8)','0.001','10+ /km²'],
        animal:[T('Share of calories from animal foods'),'linear-gradient(90deg,#3a9a3a,#c8d060,#e09050,#c03030)',T('0% (plants)'),T('100% (meat & fish)')],
        density:[T('People per km²'),'linear-gradient(90deg,#0b1a3a,#2a6fb0,#6fd0c0,#f2f07a,#ff6a3a)','0.001','100+'],
        trait:[tn,'linear-gradient(90deg,#26115a,#3a6fd8,#4fe0c0,#e8f05a)', td ? (td.unit ? td.min + ' ' + td.unit : '0%') : '0%', td ? (td.unit ? td.max + ' ' + td.unit : '100%') : '100%'],
        contact:[T('Contact zones between lineages'),'linear-gradient(90deg,#3dffc5,#e8e04f,#ff3b3b)',T('peaceful mixing'),T('violent')] }[ui.layer];
      if (m) html = `<div>${m[0]}</div><div class="grad" style="background:${m[1]}"></div><div class="ends"><span>${m[2]}</span><span>${m[3]}</span></div>`;
    }
    if (ui.layer === 'pop' || ui.layer === 'contact') html = (html || '') + BORDER_KEY;
    if (!html) { el.style.display = 'none'; return; }
    renderLegend(html);
  }
  function renderLegend(html) {
    const el = $('legend'), realm = $('left').classList.contains('realm-active');
    const folded = realm ? ui.realmLegCol !== false : !!ui.legCol;
    el.style.display = 'block';
    el.innerHTML = `<button class="lgt" aria-expanded="${!folded}" title="${T('Show / hide the legend')}">${T('Legend')} <span>${folded ? '▸' : '▾'}</span></button><div class="lgb">${html}</div>`;
    el.classList.toggle('col', folded);
    el.querySelector('.lgt').onclick = () => {
      if (realm) ui.realmLegCol = !folded; else ui.legCol = !folded;
      try { localStorage.setItem(realm ? 'he.realmLegCol' : 'he.legCol', folded ? (realm ? '0' : '') : '1'); } catch (e) {}
      UI.legend();
    };
  }
  const bline = (css, label) => `<div class="cat"><span class="bl" style="${css}"></span>${label}</div>`;
  const BORDER_KEY = '<div class="bkey"><div>' + T('Borders') + '</div>'
    + bline('background:linear-gradient(90deg,#3dffc5,#e8e04f)', T('Neighbours: peaceful → tense'))
    + bline('background:repeating-linear-gradient(90deg,#ff3b3b 0 6px,#3a0e0e 6px 10px)', T('Hostile or at war (pulses)'))
    + bline('background:#fff', T('Your open frontier'))
    + bline('background:repeating-linear-gradient(90deg,#e1b96e 0 5px,transparent 5px 10px)', T('Barrier: land they cannot live on'))
    + '<div>' + T('Mixing zones') + '</div>'
    + bline('background:radial-gradient(circle,#3dffc5 1.5px,transparent 2px) 0 0/6px 6px', T('Peaceful: dotted'))
    + bline('background:repeating-linear-gradient(45deg,#e8e04f 0 2px,transparent 2px 6px)', T('Tense: stripes'))
    + bline('background:repeating-linear-gradient(45deg,#ff3b3b 0 3px,transparent 3px 6px),repeating-linear-gradient(-45deg,#ff3b3b 0 1px,transparent 1px 6px)', T('Violent: cross-hatch'))
    + bline('background:repeating-linear-gradient(90deg,transparent 0 3px,#c4f078 3px 4px)', T('Partitioned niches: different ways of life side by side (ticks)'))
    + '</div>';
  const SOC_COL = [[255,120,200],[230,70,60],[240,200,80],[90,200,255],[120,230,130],[190,140,255],[150,150,150],[60,200,180],[255,160,60]];

  // ---------------- top bar ----------------
  function updateTop() {
    const st = S.climate; if (!st) return;
    const monthly = S.monthlyClock(), date = $('date');
    date.textContent = monthly ? S.monthDate(2026 - S.t, true) : fmtDate(S.t);
    date.classList.toggle('monthly', monthly);
    if (monthly) date.style.setProperty('--month', S.calendarMonth(2026 - S.t).month);
    $('date').dataset.tip = T('The simulation date, with years ago counted backwards from 2026 CE.');
    beyondCue();
    const now = performance.now();
    if (ui.lastClock) { const dy = ui.lastClock.t - S.t, dtm = (now - ui.lastClock.ms) / 1000; if (dtm > 0.2) { ui.yps = ui.yps === undefined ? dy / dtm : ui.yps * 0.6 + 0.4 * dy / dtm; ui.lastClock = { t: S.t, ms: now }; } } else ui.lastClock = { t: S.t, ms: now };
    // compared by message, not text: js/icons.js replaces the ⏭ with an icon, which would otherwise rewrite the line every frame
    const pace = $('yps');
    if (!ui.speed && ui.ffMsg) {
      if (pace.dataset.ff !== ui.ffMsg) {
        pace.dataset.ff = ui.ffMsg;
        pace.textContent = '⏭ ' + ui.ffMsg;
        pace.title = ui.ffMsg;
      }
    } else {
      delete pace.dataset.ff;
      pace.title = '';
      if (monthly && ui.speed === 1) pace.textContent = T('2 s/month');
      else if (!ui.speed || !(ui.yps > 0)) pace.textContent = '';
      else if (monthly && ui.yps < 1) pace.textContent = T('{n} months/s', { n: (12 * ui.yps).toFixed(1) });
      else pace.textContent = T('{n} yr/s', { n: ui.yps >= 1000 ? (ui.yps / 1000).toFixed(1) + 'k' : Math.round(ui.yps) });
    }
    const topDatum = (html, tip) => `<span data-tip="${esc(tip).replace(/"/g, '&quot;')}">${html}</span>`;
    /* the human-made part of the warming and of the sea's change (Climate.force: st.forced) glows, faintly at first and redder and
       brighter as it grows (full at `full`), pulsing when large; human-made cooling (climate engineering) glows icy blue instead */
    const hT = st.forced ? st.forced.warm || 0 : 0, hSea = st.forced ? (st.forced.slr || 0) + 125 * (st.forced.dG || 0) : 0;
    const humanGlow = (v, full) => {
      const a = Math.abs(v); if (a < 0.05) return '';
      const k = Math.min(1, a / full), warm = v > 0, rgb = warm ? [255, Math.round(150 - 110 * k), Math.round(90 - 70 * k)] : [120, 200, 255];
      const glow = `0 0 ${(2 + 10 * k).toFixed(1)}px rgba(${rgb.join(',')},${(0.35 + 0.6 * k).toFixed(2)})`;
      return ` class="humanGlow${k > 0.6 ? ' hot' : ''}" style="color:rgb(${rgb.join(',')});text-shadow:${glow}"`;
    };
    const evs = st.events.filter(e => e.start - e.end < 30000).map(e => topDatum(esc(e.name), T('This named climate or geological event is currently active in the simulation.')));
    const g = st.G;
    const phase = st.sl > -15 ? T('Interglacial') : g > 0.75 ? T('Glacial maximum') : g > 0.45 ? T('Glacial') : T('Interstadial');
    const phaseTip = st.sl > -15 ? T('An interglacial is a warm interval between ice ages, when ice sheets retreat and sea level rises.')
      : g > 0.75 ? T('A glacial maximum is the coldest part of an ice age, when ice sheets are most extensive and sea level is especially low.')
      : g > 0.45 ? T('A glacial is a cold interval when ice sheets expand and sea level falls.')
      : T('An interstadial is a relatively mild interval within a glacial cycle, with less extensive ice than during colder phases.');
    $('climateLine').innerHTML = [
      topDatum(T('MIS <b>{mis}</b>', { mis: st.mis }), T('Marine Isotope Stage (MIS) identifies a past climate interval from oxygen isotopes in marine sediments, with odd numbers generally warmer and even numbers colder.')),
      topDatum(phase, phaseTip),
      topDatum(T('sea level <b>{sl} m</b>', { sl: Math.round(st.sl) }).replace('<b>', '<b' + humanGlow(hSea, 3) + '>'), T('Sea level is measured relative to today, so negative values expose continental shelves and may open land bridges.') + (Math.abs(hSea) >= 0.05 ? ' ' + T('Of this, {x} m is human-made (warming, melting ice or engineered cooling).', { x: (hSea > 0 ? '+' : '') + hSea.toFixed(2) }) : '')),
      topDatum(T('ΔT <b>{dt} °C</b>', { dt: (st.dT + st.dTnh * 0.5).toFixed(1) }).replace('<b>', '<b' + humanGlow(hT, 4) + '>'), T('ΔT is the modelled temperature difference from today in degrees Celsius, with negative values indicating a colder world.') + (Math.abs(hT) >= 0.05 ? ' ' + T('Of this, {x} °C is human-made (carbon, or climate engineering).', { x: (hT > 0 ? '+' : '') + hT.toFixed(2) }) : '')),
      ...(st.green > 0.3 ? [topDatum('<b style="color:#7bd36a">' + T('Green Sahara') + '</b>', T('Stronger African monsoons make parts of the Sahara wetter and more habitable than the present desert.'))] : []),
      ...(evs.length ? ['<b style="color:#e8a33d">' + evs.join(SEP) + '</b>'] : []),
      S.mode.manyKinds ? topDatum(...kindsDatum())
      : topDatum(T('world hominins <b>{pop}</b>', { pop: fmtPop(S.alive().reduce((s, d) => s + d.total, 0)) }), T('The total living population of all hominin groups in the simulation, with k meaning thousand and M meaning million.')),
    ].map((h, i) => `<span class="cld">${i ? (I18n.lang === 'zh' ? '&nbsp;· ' : ', ') : ''}${h}</span>`).join(''); // whole items: one that does not fit drops out with its separator
  }

  // Many Kinds: hominins first, then every kind together. Head counts flatter small kinds (a parrot eats a fiftieth of a
  // forager's food), so the tooltip ranks the kinds by the food they eat, in hominin-equivalents, beside their numbers
  function kindsDatum() {
    const by = new Map(); let all = 0;
    for (const d of S.alive()) {
      const k = d.clade || 'homo', o = by.get(k) || { n: 0, f: 0 };
      o.n += d.total; o.f += d.total * (d.demand ? d.demand.total / Bio.DEMAND_REF : 1); by.set(k, o); all += d.total;
    }
    const h = by.get('homo') || { n: 0, f: 0 }, fAll = [...by.values()].reduce((s, o) => s + o.f, 0) || 1;
    const rows = [...by.entries()].sort((a, b) => b[1].n - a[1].n).map(([k, o]) => '<tr' + (k === 'homo' ? ' style="color:#fff;font-weight:600"' : '') + '><td>' + esc(T(ManyKinds.CLADES[k].label)) + '</td><td style="text-align:right">' + fmtPop(o.n) + '</td><td style="text-align:right">' + Math.round(100 * o.f / fAll) + '%</td></tr>').join('');
    return [T('hominins <b>{h}</b> of {pop} sapients', { h: fmtPop(h.n), pop: fmtPop(all) }),
      '<div>' + T('Every thinking being alive, of every kind, with k meaning thousand and M meaning million. Small kinds live at far higher densities than large ones, so beside their numbers is the share of all food eaten by each kind.') + '</div><table><tr><td></td><td style="text-align:right">' + T('living') + '</td><td style="text-align:right">' + T('food') + '</td></tr>' + rows + '</table>'];
  }

  // the line above the date: a cue that the game is a projection once it runs on past the present day (S.beyond),
  // and, at the present-day end, the way to play on after the end screen was closed
  function beyondCue() {
    const c = $('clock'); if (!c) return;
    let el = $('beyondCue');
    if (!el) { el = document.createElement('div'); el.id = 'beyondCue'; el.style.display = 'none'; el.dataset.mode = ''; c.insertBefore(el, c.firstChild); }
    const mode = S.beyond ? 'on' : S.ended ? 'end' : '';
    if (el.dataset.mode === mode) return;
    el.dataset.mode = mode; el.style.display = mode ? '' : 'none'; c.classList.toggle('hasCue', !!mode);
    if (mode === 'on') { el.textContent = T('Projection: beyond the present day'); el.dataset.tip = T('The simulation is now extrapolating past 2026. Today\'s climate and sea level are held constant, and there is no real record left to compare with.'); }
    else if (mode === 'end') {
      el.innerHTML = `${S.t < -1 ? T('The year {y} reached', { y: Math.round(2026 - S.t) }) : T('Present day reached')} - <button type="button">${T('Keep playing')}</button>`;
      el.dataset.tip = T('Keep playing lets time run on past the present day, as a projection.');
      el.querySelector('button').onclick = keepPlaying;
    } else { el.textContent = ''; delete el.dataset.tip; }
  }
  // time runs again at the speed it had before the end screen paused the game
  function keepPlaying() { if (!S.goBeyond()) return; beyondCue(); setSpeed(ui.prevSpeed || 2); }

  // ---------------- tracked panel ----------------
  // the population shown in the left panel: one you are inspecting, or your own
  function shown() { if (S.viewId != null) { const v = S.deme(S.viewId); if (v && v.alive && v.id !== S.trackedId) return v; S.viewId = null; } return tracked(); }
  function refreshTracked() {
    const d = shown();
    const viewing = !!d && d.id !== S.trackedId;
    $('left').classList.toggle('viewing', viewing);
    viewBar(viewing ? d : null);
    viewStance(viewing ? d : null);
    $('noTrack').style.display = d ? 'none' : ''; if (ui.pickColFn) ui.pickColFn();
    $('trackView').style.display = d ? '' : 'none';
    if (!d) { buildPickList(); return; }
    if (ui.built !== d.id) buildTracked(d);
    updateTracked(d);
    if (viewing) $('tips').style.display = 'none';
  }
  // banner above a viewed population: whose panel this is, and the way back
  function viewBar(d) {
    let bar = $('viewBar');
    if (!d) { if (bar) bar.style.display = 'none'; return; }
    if (!bar) { bar = document.createElement('div'); bar.id = 'viewBar'; $('trackView').prepend(bar); }
    const me = tracked();
    const pols = typeof States === 'undefined' ? [] : States.alive().filter(P => P.deme === d.id)
      .sort((a, b) => a.name.localeCompare(b.name) || a.id - b.id);
    let rel = '';
    if (me) rel = S.atWar(me, d) ? T('At war with your people') : (me.trade || []).some(t => t.target === d.id) ? T('Trading with your people') : d.lineage === me.lineage ? T('Your own lineage') : T('Another lineage');
    const sig = JSON.stringify([d.id, S.trackedId, rel, pols.map(P => [P.id, P.name])]);
    bar.style.display = '';
    if (bar.dataset.sig === sig) return;
    bar.dataset.sig = sig;
    const pickerLabel = T('States they rule');
    const picker = pols.length ? `<select class="viewStatePicker" aria-label="${esc(pickerLabel)}"><option value="">${esc(pickerLabel)} (${pols.length})</option>${pols.map(P => `<option value="${P.id}">${esc(P.name)}</option>`).join('')}</select>` : '';
    bar.innerHTML = `<div class="vb1">👁 ${DETAILS(T('Viewing another people'), rel)}</div>
      <div class="vb2">${me ? `<button id="vbBack">${T('Back to my people')}</button>` : ''}<button id="vbGuide">${T('Guide this population')}</button>${picker}</div>
      <div id="vbStance"></div>`;
    const back = $('vbBack'); if (back) back.onclick = () => { S.viewId = null; ui.built = null; const t = tracked(); if (t) Render.flyTo(t.lat, t.lon); refreshTracked(); };
    $('vbGuide').onclick = () => { const x = S.deme(S.viewId); if (x) { S.track(x.id); Render.flyTo(x.lat, x.lon); } ui.built = null; refreshTracked(); };
    const select = bar.querySelector('.viewStatePicker');
    if (select) select.onchange = () => {
      const P = States.by(Number(select.value));
      select.value = '';
      if (!P || P.died !== null) return;
      States.ui.viewId = P.id === States.playerId ? null : P.id;
      States.ui.sig = '';
      Render.flyTo(W.lat[P.cap], W.lon[P.cap]);
      $('tabRealmBtn')?.click();
    };
  }
  const policyValue = value => Number(value.toFixed(2)) + '×';
  const settlementUndo = new WeakMap();
  function buildSettlementControls(d) {
    const box = $('settlementControls'), prefs = d.policy.destinations || {};
    const B = W.B;
    const presets = [
      ['neutral', T('Neutral'), []],
      ['forest', T('Forests'), [...Bio.FOREST]],
      ['grassland', T('Grasslands'), [B.STEPPE, B.TGRASS, B.SAVANNA]],
      ['dry', T('Drylands'), [B.DESERT, B.XERIC]],
      ['cold', T('Cold country'), [B.POLAR, B.TUNDRA, B.STEPPE, B.TAIGA]],
      ['highland', T('Highlands'), [B.ALPINE]],
    ];
    const groupHTML = (group, names, title, icon) => {
      const rows = names.map((name, id) => {
        const biome = group === 'biomes' ? W.BIOMES[id] : null;
        const picture = biome ? `<span class="biomeIcon" data-icon="${biome.icon}" aria-hidden="true"></span>` : '';
        const caption = `<span class="destinationName">${picture}<span>${esc(name)} <span class="residentCount" data-census="${group}" data-id="${id}"></span></span></span>`;
        if (biome && (id < B.POLAR || id > B.ALPINE)) return `<div class="habitatOnly" hidden>${caption}</div>`;
        const weight = prefs[group]?.[id] ?? 1;
        const options = [[1, T('Neutral')], [3, T('Favour')], [0, T('Avoid')]].map(([v, label]) =>
          `<option value="${v}" ${v === weight ? 'selected' : ''}>${label}</option>`).join('');
        return `<label>${caption}<select data-group="${group}" data-id="${id}">${options}</select></label>`;
      }).join('');
      return `<details class="hidgrp"><summary><span data-icon="${icon}"></span> ${title} <span data-pref-summary="${group}"></span></summary><div class="destinationRows" data-group="${group}">${rows}</div></details>`;
    };
    box.disabled = d.id !== S.trackedId;
    const toolbar = $('settlementView');
    toolbar.innerHTML = `<label><input type="checkbox" id="occupiedFirst"> ${T('Occupied first')}</label>
      <label><input type="checkbox" id="settlementPreview"> ${T('Preview on map')}</label>`;
    $('occupiedFirst').checked = !!ui.occupiedFirst;
    $('occupiedFirst').onchange = e => { ui.occupiedFirst = e.target.checked; updateSettlementResidents(d); };
    const preview = $('settlementPreview');
    preview.checked = ui.layer === 'settlement' && !ui.exp;
    preview.disabled = box.disabled;
    preview.onchange = () => {
      $('layer').value = preview.checked ? 'settlement' : ui.beforeSettlement || 'pop';
      $('layer').dispatchEvent(new Event('change'));
    };
    const slider = (id, key, label, min) => `<label>${label}<input id="${id}" data-policy="${key}" type="range" min="${min}" max="2" step="0.05" value="${d.policy[key]}"><output id="${id}V" for="${id}">${policyValue(d.policy[key])}</output></label>`;
    box.innerHTML = `<div class="policy">${slider('pDisp', 'disperse', T('Dispersal'), 0.3)}${slider('pOpen', 'openness', T('Openness'), 0.05)}</div>
      <div class="lbl" data-tip="${T('Favour encourages settlers to come and stay. Avoid blocks voluntary arrivals. Residents can stay, and refugees and sponsored expeditions can enter.')}">${T('Settlement preferences')} ⓘ</div>
      <label class="presetRow">${T('Biome preset')}<select id="biomePreset"><option value="custom" disabled>${T('Custom')}</option>${presets.map(([key, label]) => `<option value="${key}">${label}</option>`).join('')}</select></label>`
      + groupHTML('biomes', W.BIOMES.map(b => b.n), T('Biomes'), 'tab-ecology') + groupHTML('regions', W.REGIONS, T('Regions'), 'milestone-regions')
      + `<button type="button" data-action="reset">${T('Reset preferences')}</button><button type="button" data-action="undo" hidden></button>`;
    $('pDisp').parentElement.dataset.tip = '<div class="h">' + T('Dispersal') + '</div><div>' + T('How readily your people move into new land.') + '</div><div class="m">' + T('Higher: faster spread into empty land and more colonists, but thinner frontiers, and far-flung groups drift apart into separate populations and eventually new lineages. Lower: a dense, connected homeland that spreads slowly.') + '</div><div class="m">' + T('Society tab, Branching: higher Dispersal lowers the share of your people that must live in a second region before they branch.') + '</div>';
    $('pOpen').parentElement.dataset.tip = '<div class="h">' + T('Openness') + '</div><div>' + T('How willingly your people mate with, trade with and absorb outsiders.') + '</div><div class="m">' + T('Higher: more gene flow, trade and borrowed skills, less war from distrust, but more imported disease. Lower: isolation, which lets your people diverge into their own lineage and allows a hermit kingdom.') + '</div><div class="m">' + T('Society tab: higher Openness raises the Hybrids chance and makes your people branch a little later.') + '</div><div class="m">' + T("Openness sets how many outsiders marry in, and so how hard gene flow pulls your people's traits back towards their neighbours' (⇄ in each trait's tooltip, Biology tab). At 0.5 or below, your people also stay a people of their own: they do not merge into a neighbouring group whose traits differ from theirs by 3 steps or more on any trait.") + '</div>';
    const biomeRows = [...box.querySelectorAll('select[data-group="biomes"]')];
    const undo = box.querySelector('[data-action="undo"]');
    const syncPreferences = () => {
      const change = settlementUndo.get(d);
      undo.hidden = !change;
      if (change) undo.textContent = T(change.action === 'reset' ? 'Undo reset' : 'Undo preset');
      const match = presets.find(([, , ids]) => biomeRows.every(el => +el.value === (ids.includes(+el.dataset.id) ? 3 : 1)));
      $('biomePreset').value = match ? match[0] : 'custom';
      for (const summary of box.querySelectorAll('[data-pref-summary]')) {
        const choices = Object.values(d.policy.destinations?.[summary.dataset.prefSummary] || {});
        const favoured = T('{n} favoured', { n: choices.filter(v => v === 3).length });
        const avoided = T('{n} avoided', { n: choices.filter(v => v === 0).length });
        summary.innerHTML = `(<span class="favoured">${favoured}</span>${SEP}<span class="avoided">${avoided}</span>)`;
      }
    };
    const applyBatch = (rows, nextValue, action) => {
      const before = d.policy.destinations || {};
      let changed = false;
      for (const row of rows) {
        const group = row.dataset.group, id = +row.dataset.id, weight = nextValue(group, id);
        if (+row.value === weight) continue;
        S.setSettlementPreference(d, group, id, weight);
        row.value = weight;
        changed = true;
      }
      if (changed && action) settlementUndo.set(d, { before, action });
      syncPreferences();
    };
    syncPreferences();
    box.oninput = e => {
      const el = e.target;
      if (!el.dataset.policy || d.id !== S.trackedId) return;
      d.policy[el.dataset.policy] = +el.value;
      $(el.id + 'V').textContent = policyValue(+el.value);
    };
    box.onchange = e => {
      const el = e.target;
      if (d.id !== S.trackedId) return;
      if (el.id === 'biomePreset') {
        const preset = presets.find(([key]) => key === el.value);
        if (!preset) return;
        applyBatch(biomeRows, (_, id) => preset[2].includes(id) ? 3 : 1, 'preset');
        return;
      } else if (el.matches('select[data-group]')) {
        settlementUndo.delete(d);
        S.setSettlementPreference(d, el.dataset.group, +el.dataset.id, +el.value);
      } else return;
      syncPreferences();
    };
    box.onclick = e => {
      if (d.id !== S.trackedId) return;
      const action = e.target.dataset.action;
      if (action !== 'reset' && action !== 'undo') return;
      const rows = box.querySelectorAll('select[data-group]');
      if (action === 'reset') applyBatch(rows, () => 1, 'reset');
      else {
        const change = settlementUndo.get(d);
        if (!change) return;
        settlementUndo.delete(d);
        applyBatch(rows, (group, id) => change.before[group]?.[id] ?? 1);
      }
    };
  }
  const residentFormat = new Intl.NumberFormat(window.I18n?.lang === 'zh' ? 'zh-CN' : 'en-GB', { maximumFractionDigits: 0 });
  function updateSettlementResidents(d) {
    const counts = { biomes: new Float64Array(W.BIOMES.length), regions: new Float64Array(W.REGIONS.length) };
    for (let c = 0; c < d.dens.length; c++) {
      const n = d.dens[c];
      if (n <= 0) continue;
      counts.biomes[W.biome[c]] += n;
      counts.regions[W.region[c]] += n;
    }
    const box = $('settlementControls');
    for (const el of box.querySelectorAll('[data-census]')) {
      const residents = Math.round(counts[el.dataset.census][+el.dataset.id]);
      const text = '(' + residentFormat.format(residents) + ')';
      if (el.textContent !== text) el.textContent = text;
      const habitat = el.closest('.habitatOnly');
      if (habitat) habitat.hidden = residents === 0;
    }
    for (const list of box.querySelectorAll('.destinationRows')) {
      const residents = counts[list.dataset.group];
      const occupied = ui.occupiedFirst ? Array.from(residents, n => Math.round(n) > 0 ? '1' : '0').join('') : '';
      if ((list.dataset.occupied || '') === occupied) continue;
      list.dataset.occupied = occupied;
      const rank = id => +id + (occupied[id] === '0' ? residents.length : 0);
      const rows = [...list.children].map(row => ({ row, rank: rank(row.querySelector('[data-id]').dataset.id) }));
      rows.sort((a, b) => a.rank - b.rank).forEach(({ row }, i) => {
        if (list.children[i] === row) return;
        if (list.moveBefore) list.moveBefore(row, list.children[i]);
        else list.insertBefore(row, list.children[i]);
      });
    }
  }
  function renderFigures(d) {
    const row = (fg, active) => {
      const role = Bio.FIGURES[fg.role];
      const date = active ? T('({n} yrs left)', { n: Math.max(0, Math.round(S.t - fg.until)) })
        : T('Influence ended {date}', { date: fmtDate(fg.until) });
      return `<div class="figureRow">${role.ic} <b>${esc(fg.name)} ${role.n}</b>${active ? ' — ' + role.text : ''}<span class="figureDate">${date}</span></div>`;
    };
    const active = $('activeFigures'), former = $('formerFigures');
    const living = d.figures || [];
    const activeHTML = living.length ? living.map(fg => row(fg, true)).join('')
      : has(d, 'symbolism') ? T('None living.') : T('Great figures arise once your people have symbolic culture; chiefdoms and states remember more of them.');
    if (active.dataset.content !== activeHTML) {
      active.innerHTML = activeHTML;
      active.dataset.content = activeHTML;
    }
    const history = d.formerFigures || [];
    if (former.dataset.count !== String(history.length)) {
      former.innerHTML = history.length ? [...history].sort((a, b) => a.until - b.until).map(fg => row(fg, false)).join('') : T('No former figures recorded.');
      former.dataset.count = history.length;
    }
  }
  function buildPickList() {
    const living = S.alive();
    const filter = $('pickKind');
    filter.hidden = !S.mode.manyKinds;
    if (S.mode.manyKinds) {
      const kinds = [...new Set(living.map(d => d.clade))].sort();
      if (filter.dataset.kinds !== kinds.join('|')) {
        const previous = filter.value;
        filter.replaceChildren(new Option(T('All kinds'),''));
        for (const k of kinds) filter.add(new Option(T(ManyKinds.CLADES[k].label),k));
        filter.value = kinds.includes(previous) ? previous : '';
        filter.dataset.kinds = kinds.join('|');
        filter.setAttribute('aria-label',T('Choose a kind'));
        filter.onchange = buildPickList;
      }
    } else filter.value = '';
    const ds = S.mode.manyKinds ? living.filter(d => !filter.value || d.clade === filter.value) : living; // every living people (the fantasy routes list them all)
    // sort: by lineage (the default), name or population; choosing the active key again reverses it
    if (!ui.pickSort) { ui.pickSort = { k: 'lineage', dir: 1 }; try { const v = JSON.parse(localStorage.getItem('he.pickSort') || 'null'); if (v && ['lineage','name','pop'].includes(v.k)) ui.pickSort = { k: v.k, dir: v.dir === -1 ? -1 : 1 }; } catch (e) {} }
    const sortBox = $('pickSort');
    if (sortBox && !sortBox.dataset.wired) {
      sortBox.dataset.wired = '1';
      sortBox.setAttribute('aria-label', T('Sort populations'));
      sortBox.querySelector('.lbl').textContent = T('Sort');
      sortBox.querySelectorAll('button').forEach(b => {
        b.dataset.label = T({ lineage: 'Lineage', name: 'Name', pop: 'Population' }[b.dataset.sort]);
        b.onclick = () => {
          const k = b.dataset.sort, s = ui.pickSort;
          ui.pickSort = s.k === k ? { k, dir: -s.dir } : { k, dir: k === 'pop' ? -1 : 1 }; // largest first, A to Z first
          try { localStorage.setItem('he.pickSort', JSON.stringify(ui.pickSort)); } catch (e) {}
          ui.pickSig = null; buildPickList();
        };
      });
    }
    if (sortBox) sortBox.querySelectorAll('button').forEach(b => {
      const on = b.dataset.sort === ui.pickSort.k;
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      const label = (b.dataset.label || b.textContent) + (on && b.dataset.sort !== 'lineage' ? (ui.pickSort.dir > 0 ? ' ↑' : ' ↓') : on && ui.pickSort.dir < 0 ? ' ↓' : '');
      if (b.textContent !== label) b.textContent = label;
    });
    const { k: sortKey, dir } = ui.pickSort;
    const byLineage = (a, b) => a.lineage - b.lineage || a.region - b.region || a.id - b.id;
    const collator = ui.pickCollator || (ui.pickCollator = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true }));
    ds.sort(sortKey === 'name' ? (a, b) => dir * collator.compare(a.name || '', b.name || '') || byLineage(a, b)
      : sortKey === 'pop' ? (a, b) => dir * (a.total - b.total) || byLineage(a, b)
      : (a, b) => dir * byLineage(a, b));
    const sig = sortKey + dir + ':' + ds.map(d => d.id + d.name).join('|');
    const box = $('pickList');
    if (sig === ui.pickSig) { // update numbers in place so clicks are never lost
      ds.forEach((d, i) => { const p = box.children[i] && box.children[i].querySelector('.p'); if (p) p.textContent = fmtPop(d.total); });
      return;
    }
    ui.pickSig = sig;
    box.innerHTML = ds.map(d => { const L = S.lin(d.lineage); return `<button data-id="${d.id}"><span class="sw" style="background:${S.demeColor(d)}"></span><span class="n">${esc(d.name)}</span><span class="p">${fmtPop(d.total)}</span></button>`; }).join('');
    box.querySelectorAll('button').forEach(b => { b.onclick = () => { const d = S.deme(+b.dataset.id); if (!d || !d.alive) return; S.track(d.id); Render.flyTo(d.lat, d.lon); }; b.onmouseenter = () => ui.highlight = +b.dataset.id; b.onmouseleave = () => ui.highlight = null; });
  }
  function buildTracked(d) {
    if (typeof KindPanels !== 'undefined') KindPanels.clear();
    ui.built = d.id; ui.techSig = ''; ui.desSig = ''; ui.socSig = ''; ui.actSig = ''; ui.belSig = ''; ui.tabooSig = ''; ui.hierSig = ''; ui.uniSig = ''; ui.looksSig = ''; /* every box below is emptied by this rebuild, so none may be skipped as unchanged */
    $('pAuto').checked = !!d.policy.auto;
    ui.traitEls = {};
    const mk = (box, k) => {
      const def = S.TRAITS[k];
      const row = document.createElement('div');
      row.className = 'trait';
      row.innerHTML = `<div class="tn">${def.n} <span class="tv"></span> <span class="sel"></span></div>
        <div class="btns">${def.both ? '<button class="m">−</button>' : ''}<button class="p">+</button></div>
        <div class="bar"><i></i><s></s><b></b></div>`;
      row.dataset.tip = `<div class="h">${def.n}</div><div>${def.d}</div>${def.link ? `<div class="m">↔ ${def.link}</div>` : ''}<div class="m">${T('{cost} EP per step; white tick = where selection pulls it here; hatching = ceiling set by another trait (hover either to see what sets it)', { cost: def.cost })}</div>`;
      box.appendChild(row);
      const p = row.querySelector('.p'), m = row.querySelector('.m');
      p.dataset.pv = k + ':1'; if (m) m.dataset.pv = k + ':-1';
      const invest = dir => { const dd = tracked(); if (!dd) return; const ok = S.buyTrait(dd,k,dir); window.GameAudio?.cueEffect(ok ? 'select' : 'unavailable'); if (ok) updateTracked(dd); };
      p.onclick = () => invest(1);
      if (m) m.onclick = () => invest(-1);
      row.dataset.tipBase = row.dataset.tip;
      ui.traitEls[k] = { row, tv: row.querySelector('.tv'), sel: row.querySelector('.sel'), bar: row.querySelector('.bar i'), cap: row.querySelector('.bar s'), opt: row.querySelector('.bar b'), p, m };
    };
    const tb = $('tabBio');
    tb.innerHTML = !d.clade || d.clade === 'homo' ? '<div class="lbl" data-tip="' + T('How your people look, from their pigmentation background and colour genes. Shares are of the population.') + '">' + T('Appearance') + ' ⓘ</div><div id="looks" class="looks"></div>' : '';
    for (const k of S.TRAIT_KEYS) if (S.TRAITS[k].g === 'bio') mk(tb, k);
    tb.insertAdjacentHTML('beforeend', '<details class="hidgrp" id="hidBio"><summary></summary><div class="hidbox"></div></details>');
    // genes
    const tg = $('tabGen'); tg.innerHTML = '<details class="sect" id="ancSect"' + (ui.ancClosed ? '' : ' open') + '><summary class="lbl" data-tip="' + T('Your genome comes from all your ancestors; the Y chromosome only from fathers, mtDNA only from mothers. When men and women move between peoples differently, the three tell different stories (Reich 2018).') + '">' + T('Ancestry: genome, father & mother lines') + ' ⓘ</summary><div id="uniBox"></div></details><div class="lbl">' + T('Genes of large effect') + '</div>';
    $('ancSect').ontoggle = e => { ui.ancClosed = !e.target.open; };
    $('uniBox').addEventListener('toggle', e => { if (e.target.id === 'clineSect') ui.clineClosed = !e.target.open; }, true); /* the box is refilled every century: remember the fold */
    ui.geneEls = {};
    for (const k of S.ALLELE_KEYS) {
      const A = S.ALLELES[k];
      const row = document.createElement('div'); row.className = 'gene';
      row.innerHTML = `<div><span class="gn">${A.n}</span> <span class="gg">${A.gene}</span> <span class="gg fq"></span></div><button>${T('Favour')}</button><div class="bar"><i></i></div><div class="st"></div>`;
      row.dataset.tip = `<div class="h">${A.n} <span class="m">${A.gene}</span></div><div>${A.d}</div><div class="m">${T('Arises only by mutation, then spreads if selection favours it. Favour: 2 EP.')}</div>`;
      row.querySelector('button').onclick = () => { const dd = tracked(); if (!dd) return; if ((dd.alleles[k] || 0) > 0 ? S.favourAllele(dd, k) : S.induceAllele(dd, k)) updateTracked(dd); };
      tg.appendChild(row);
      ui.geneEls[k] = { row, fq: row.querySelector('.fq'), bar: row.querySelector('.bar i'), st: row.querySelector('.st'), b: row.querySelector('button') };
    }
    tg.insertAdjacentHTML('beforeend', '<details class="hidgrp" id="genHid"><summary></summary><div class="hidbox"></div></details>');
    // search for the trait and gene lists (name, gene symbol, key or description), folded behind a button at the top right of
    // the tab so it takes no room until it is wanted; the query survives switching people
    const addFilter = (tab, qk, ph, items, hidId) => {
      const wrap = document.createElement('div'); wrap.className = 'lsearch';
      wrap.innerHTML = `<button type="button" class="lsbtn" title="${ph}" aria-label="${ph}"><span data-icon="ui-search"></span></button><input type="search" class="lfilter" placeholder="${ph}">`;
      const inp = wrap.querySelector('input'), btn = wrap.querySelector('button'); inp.value = ui[qk] || '';
      const open = on => { wrap.classList.toggle('open', on); btn.innerHTML = on ? '<span data-icon="ui-close"></span>' : '<span data-icon="ui-search"></span>'; btn.title = on ? T('Close') : ph; btn.setAttribute('aria-label', btn.title); if (on) inp.focus(); };
      const run = () => {
        const q = (ui[qk] = inp.value.trim().toLowerCase());
        for (const [row, text] of items()) row.classList.toggle('flt-hide', !!q && !text.includes(q));
        const h = $(hidId); if (h) { if (q) { if (h.dataset.was === undefined) h.dataset.was = h.open ? '1' : ''; h.open = true; } else if (h.dataset.was !== undefined) { h.open = h.dataset.was === '1'; delete h.dataset.was; } }
      };
      inp.oninput = run;
      btn.onmousedown = e => e.preventDefault(); // keep the focus in the box, so its blur does not close it just before this click
      btn.onclick = () => { const on = !wrap.classList.contains('open'); if (!on) { inp.value = ''; run(); inp.blur(); } open(on); };
      inp.onkeydown = e => { if (e.key === 'Escape') { e.stopPropagation(); inp.value = ''; run(); open(false); inp.blur(); } };
      inp.onblur = () => { if (!inp.value) open(false); };
      tab.prepend(wrap); if (inp.value) { open(true); inp.blur(); run(); }
    };
    addFilter(tb, 'bioQ', T('Search traits'), () => S.TRAIT_KEYS.filter(k => S.TRAITS[k].g === 'bio' && ui.traitEls[k]).map(k => [ui.traitEls[k].row, (S.TRAITS[k].n + ' ' + k + ' ' + (S.TRAITS[k].d || '')).toLowerCase()]), 'hidBio');
    addFilter(tg, 'genQ', T('Search genes'), () => S.ALLELE_KEYS.filter(k => ui.geneEls[k]).map(k => [ui.geneEls[k].row, (S.ALLELES[k].n + ' ' + S.ALLELES[k].gene + ' ' + k + ' ' + (S.ALLELES[k].d || '')).toLowerCase()]), 'genHid');
    // society
    // sub-tabs, so the Society tab fits without long scrolling; every box stays in the DOM and keeps updating
    /* Family & group first: the mating system and social traits are the core of Society and were buried under Way of life, which
       (hierarchy and lifeways, paid in tradition points) is now a Culture sub-tab */
    const SOC_SUBS = [['mate', T('Family & group')], ['rel', T('Neighbours')], ['bel', T('Beliefs')], ['fig', T('Great figures')]];
    const ts = $('tabSoc'); ts.innerHTML = '<div class="subtabs" id="socSubs">' + SOC_SUBS.map(([k, l]) => `<button data-ss="${k}">${l}</button>`).join('') + '</div>'
      + '<div class="socpane" data-p="rel"><div class="lbl" data-tip="' + T('Wars and trade break out on their own when these pressures build. Shape them through aggression, dimorphism, weapons, states, beliefs and your openness to outsiders.') + ' ' + T('The number on each factor is the percentage points it adds or removes.') + '">' + T('Relations with neighbours') + ' ⓘ</div><div id="relBox"></div>'
      + '<div class="lbl" data-tip="' + T('Tradition points buy a stance towards one neighbouring people: stoke hatred (raids, insults) or make peace (gifts, feasts, go-betweens); open marriage ties or shun their partners. Each push adds to the pressures that already decide war, trade, competition and interbreeding, and fades over a few thousand years. It is cheap where conditions already lean that way, dear against them.') + '">' + T('Your stance towards neighbours') + ' ⓘ</div><div id="stanceBox"></div>'
      + '<div class="lbl" data-tip="' + T('These happen on their own. Voyages go to empty coasts within reach of your craft (see the ⛵ Reach map). Mixed communities form where lineages live side by side. Monuments rise where many settled people share a creed.') + '">' + T('Voyages, mixing &amp; monuments') + ' ⓘ</div><div id="socActs"></div></div>'
      + '<div class="socpane" data-p="bel"><div class="lbl">' + T('Beliefs') + '</div><div id="belBox"></div></div>'
      + '<div class="socpane" data-p="fig"><div class="lbl" data-tip="' + T('Named innovators, seers, warlords, healers and lawgivers arise among symbolic peoples; chiefdoms and states with chronicles remember more. The times shape them: war breeds warlords, plague healers, crowded coasts wayfinders.') + '">' + T('Great figures') + ' ⓘ</div><div id="figBox"><div class="lbl">' + T('Active') + '</div><div id="activeFigures" class="small"></div><div class="lbl">' + T('Former') + '</div><div id="formerFigures" class="small"></div></div>'
      + '</div><div class="socpane" data-p="mate"><button type="button" class="lbl" id="socDisclosure" aria-controls="socCards" aria-expanded="' + !!ui.allSocial + '" data-tip="' + T('How your people pair up and raise children. It sets the pull on sexual dimorphism, aggression, brain and body size, and how many fathers a generation has. Changing it costs evolution points and needs the right traits.') + '">' + T('Social & mating system') + ' ⓘ</button><div id="socCards"></div><div class="lbl">' + T('Social traits') + '</div><div id="socTraits"></div></div>';
    // Way of life (Culture tab): built once and kept, so its boxes go on updating while another sub-tab is shown
    ui.culLife = document.createElement('div'); ui.culLife.className = 'culLife';
    ui.culLife.innerHTML = (typeof Taboos !== 'undefined' && Taboos.hierPanel ? '<div id="hierBox"></div>' : '') + '<div class="lbl" data-tip="' + T('How your people make a living, by share of the population. It follows from your skills, domesticates and land.') + '">' + T('Lifeways') + ' ⓘ</div><div id="lifeBox"></div>';
    $('socDisclosure').onkeydown = e => { if (e.code === 'Space') e.stopPropagation(); };
    $('socDisclosure').onclick = e => {
      ui.allSocial = !ui.allSocial;
      e.currentTarget.setAttribute('aria-expanded', String(ui.allSocial));
    };
    const socShow = k => { ui.socSub = k; ts.querySelectorAll('#socSubs button').forEach(b => b.classList.toggle('on', b.dataset.ss === k)); ts.querySelectorAll('.socpane').forEach(p => p.style.display = p.dataset.p === k ? '' : 'none'); if (k === 'fig') renderFigures(d); };
    ts.querySelectorAll('#socSubs button').forEach(b => b.onclick = () => socShow(b.dataset.ss));
    socShow(SOC_SUBS.some(x => x[0] === ui.socSub) ? ui.socSub : 'mate');
    for (const k of S.TRAIT_KEYS) if (S.TRAITS[k].g === 'soc') mk($('socTraits'), k);
    $('socTraits').insertAdjacentHTML('beforeend', '<details class="hidgrp" id="hidSoc"><summary></summary><div class="hidbox"></div></details>');
    for (const k of S.TRAIT_KEYS) ui.traitEls[k].home = ui.traitEls[k].row.parentElement;
  }
  function historicalOrigin(d) {
    return d.historicalAncestry ? esc(T('Historical ancestry (1950): {origin}', { origin: T(d.historicalAncestry) })) : '';
  }
  function updateTracked(d) {
    const L = S.lin(d.lineage);
    $('tSwatch').style.background = S.demeColor(d);
    if ($('tName').textContent !== d.name) { $('tName').textContent = d.name; $('tName').title = d.name; fitName(); }
    $('tLin').innerHTML = SEQ(esc(S.linName(L)), L.hybrid ? T('hybrid lineage') : d.hybridOf ? T('hybrid population') : '', W.REGIONS[d.region], `${S.SOCIAL[d.social].ic}${d.belief ? ' ' + Bio.BELIEFS[d.belief].ic : ''}${[...d.arche].map(id => ' <span title="' + Bio.ARCH[id].n + '">' + Bio.ARCH[id].ic + '</span>').join('')}`);
    let near = null, nd = 1e9;
    /* divergence (D, ~100 kyr per unit) is only kept within a kind; between kinds the split comes from the tree of life (ManyKinds.split) */
    for (const x of S.alive()) if (x.lineage !== d.lineage) { const v = S.sameClade(d, x) ? S.getD(d.id, x.id) : ManyKinds.split(d.clade, x.clade) * 10; if (v < nd) { nd = v; near = x; } }
    const ocean=S.mode.manyKinds && ManyKinds.marine(d), rangeRows=ocean?KindOcean.rows:W.rowStart, rangeIdx=ocean?KindOcean.cells:W.landIdx;
    let range = 0; for (let q = rangeRows[d.r0]; q < rangeRows[d.r1 + 1]; q++) { const c = rangeIdx[q]; if (d.dens[c] > 0.5) range += ocean?W.areaFull[c]:W.area[c]; } // land actually lived on
    const TRL = trouble(d), TR = {}; for (const w of TRL) TR[w.k] = w;
    { const el = $('trouble'); if (el) { const viewing = S.viewId != null;
        el.innerHTML = TRL.length ? TRL.sort((a, b) => (b.lvl === 'red') - (a.lvl === 'red')).map(w => `<div class="tw ${w.lvl}" data-tip="${esc(w.tip)}">${w.lvl === 'red' ? '⛔' : '⚠'} ${w.text}</div>`).join('') : '';
        el.style.display = TRL.length && !viewing ? '' : 'none'; } }
    $('tStats').innerHTML = [
      ...(d.historicalAncestry ? [[T('Historical ancestry (1950)'), esc(T(d.historicalAncestry))]] : []),
      [T('Population'), warnV(TR.pop, fmtPop(d.total))], [T('Effective size'), warnV(TR.ne, fmtPop(S.Ne(d)))],
      [T('Range'), fmtPop(range) + ' km²'], [T('Density'), fmtDens(d.total / Math.max(1, range))],
      [T('Main habitat'), topBiome(d)], [T('Mean temp.'), d.env.meanT.toFixed(1) + ' °C'],
      [T('Band size'), T('{n} people', { n: Bio.bandSize(d.traits.sociality) })], [T('Genetic load'), warnV(TR.load, (d.load * 100).toFixed(1) + '%')],
      [T('Nearest lineage'), near ? esc(S.linCommon(S.lin(near.lineage))) : '—'], [T('Split'), near ? (nd >= 10 ? T('~{n} Ma ago', { n: +(nd / 10).toFixed(nd < 100 ? 1 : 0) }) : T('~{n} kyr ago', { n: Math.round(nd * 100) })) : '—'],
    ].map(([a, b]) => `<div><span>${a}</span><span>${b}</span></div>`).join('');
    linSample();
    { let lo = $('linOut'); if (!lo) { $('tStats').insertAdjacentHTML('afterend', '<div id="linOut" class="linout"></div>'); lo = $('linOut'); }
      const nowL = performance.now(); if (!ui.loT || nowL - ui.loT > 700 || ui.loId !== d.id) { ui.loT = nowL; ui.loId = d.id; try { lo.innerHTML = linOutHTML(d); } catch (e) { lo.innerHTML = ''; } } }
    const anc = Object.entries(d.anc).sort((a, b) => b[1] - a[1]);
    { /* ancestry: today's lineages, then the same people measured against the lineages of 400 ka and the founders of 2 Ma */
      const sig = d.id + '|' + S.frameList().map(F => F.id + F.items.length).join() + '|' + anc.map(([k, v]) => k + ':' + v.toFixed(4) + S.lin(+k).common).join();
      if (sig !== ui.ancSig) {
        ui.ancSig = sig;
        $('tAnc').innerHTML = anc.map(([k, v]) => `<div style="width:${v * 100}%;background:${S.lin(+k).color}" title="${esc(S.linCommon(S.lin(+k)))} ${(v * 100).toFixed(2)}%"></div>`).join('');
        $('tAncTxt').innerHTML = anc.filter(([k, v]) => v > 0.0002).map(([k, v]) => `<span style="color:${S.lin(+k).color}">■</span> ${esc(S.linCommon(S.lin(+k)))} ${(v * 100).toFixed(v < 0.01 ? 2 : 1)}%`).join(' &nbsp; ');
        let fb = $('tAncFr'), nl = $('tAncNow');
        if (!fb) { $('tAncTxt').insertAdjacentHTML('afterend', '<div id="tAncFr"></div>'); $('tAnc').insertAdjacentHTML('beforebegin', `<div id="tAncNow" class="ancl" data-tip="${esc(FRAME_TIP.now)}">${FRAME_N.now}</div>`); fb = $('tAncFr'); nl = $('tAncNow'); }
        const same = ancSameAsFrame(d);
        for (const el of [nl, $('tAnc'), $('tAncTxt')]) el.style.display = same ? 'none' : '';
        fb.innerHTML = ancFramesHTML(d);
      }
    }
    $('epV').textContent = pts(d.EP);
    $('cpV').textContent = pts(d.CP);
    $('epR').textContent = d.epRate ? '+' + d.epRate.toFixed(2) + '/kyr' : '';
    $('cpR').textContent = d.cpRate ? '+' + (d.cpRate < 10 ? d.cpRate.toFixed(2) : Math.round(d.cpRate)) + '/kyr' : '';
    { // the soft cap on evolution points
      const cap = S.EP_CAP || 40, over = d.EP > cap + 0.05, full = d.EP >= cap * (S.CP_HARD || 2) - 0.05;
      let mk = $('epCap'); if (!mk) { mk = document.createElement('small'); mk.id = 'epCap'; ($('epV').nextElementSibling || $('epV')).insertAdjacentElement('afterend', mk); }
      mk.textContent = over ? (full ? T('full') : T('slowed')) : ''; mk.className = over ? 'cpcap' + (full ? ' full' : '') : '';
      $('epV').parentElement.title = T('Evolution points: spent on biology, genes and social systems. Income {n} per 1,000 years.', { n: d.epRate ? d.epRate.toFixed(2) : '0' })
        + ' ' + T('Saving slows above {cap} EP: beyond it only a quarter of new points are kept, up to {hard} EP.', { cap, hard: cap * (S.CP_HARD || 2) });
    }
    $('cpCap')?.remove(); // remove stale markers left by the former TP storage cap
    $('cpV').parentElement.title = T('Tradition points: spent on skills. Grow with population, brain size and especially language. Income {n} per 1,000 years.', { n: d.cpRate ? d.cpRate.toFixed(1) : '0' })
      + ' ' + T('Tradition points accumulate without a storage cap.');
    sparkline(d);
    // traits
    const OW = S.optimaWhy(d), o = OW.o; /* the optima and what moves each of them, for the tooltips on the tick and the hatching */
    let hidden = [];
    for (const k of S.TRAIT_KEYS) {
      const def = S.TRAITS[k], el = ui.traitEls[k], v = d.traits[k];
      if (d.clade && d.clade!=='homo' && !ManyKinds.traitOpen(d,k)) {el.row.hidden=true; continue;}
      const rel = Bio.rel(d, k);
      // not yet relevant: kept in a collapsible group at the foot of the list, bars still visible
      const box = rel ? el.home : (def.g === 'soc' ? $('hidSoc') : $('hidBio')).querySelector('.hidbox');
      if (el.row.parentElement !== box) { if (rel) el.home.insertBefore(el.row, el.home.querySelector('.hidgrp')); else box.appendChild(el.row); }
      el.row.classList.toggle('dormant', !rel);
      if (!rel) hidden.push(def.g);
      const f = (v - def.min) / (def.max - def.min), fo = clamp01((o[k] - def.min) / (def.max - def.min));
      el.bar.style.width = (f * 100) + '%';
      el.opt.style.left = `calc(${fo * 100}% - 1px)`;
      { const H = S.selHold && rel ? S.selHold(d, k, v >= o[k] - def.step * 0.5) : null, hc = H ? 'h' + H.grade : ''; if (el.opt.className !== hc) el.opt.className = hc; } /* the tick is drawn firmer where selection holds harder */
      const TC = S.traitCap(d, k), capV = TC ? clamp01((TC.cap - def.min) / (def.max - def.min)) : 1; /* the ceiling another trait sets, from the simulation's own function */
      el.cap.style.left = (capV * 100) + '%'; el.cap.style.right = '0'; el.cap.style.display = capV < 0.999 ? '' : 'none';
      { const te = eqTip(d, k, def, OW), tc = TC ? capTip(d, k, def, TC) : '';
        if (el.opt.dataset.tip !== te) el.opt.dataset.tip = te;
        if (el.cap.dataset.tip !== tc) el.cap.dataset.tip = tc; }
      let tv = k === 'dimorph' ? v.toFixed(2) + '×' : k === 'childhood' ? T('{n} yrs', { n: v.toFixed(1) }) : def.unit ? Math.round(v) + ' ' + def.unit : def.band ? T('{n} people', { n: Bio.bandSize(v) }) : Math.round(v * 100) + '%';
      if (d.clade && d.clade!=='homo' && k==='brain') tv=Math.round(v)+' '+T('human-equivalent units');
      if (d.clade && d.clade!=='homo' && k==='body') tv=ManyKinds.mass(d).toFixed(1)+' kg';
      el.tv.textContent = DETAILS(tv,
        k === 'dimorph' && v < 0.97 && T('women larger'),
        (k === 'carnivory' || k === 'herbivory') && v >= 0.75 && T('obligate'),
        k === 'nocturn' && ACT_N[Bio.anatomy(d).act],
        k === 'stature' && Bio.buildName(Bio.build(d.traits)));
      const gap = (o[k] - v) / def.step;
      el.sel.innerHTML = gap > 0.7 ? '<span style="color:#7bd36a">▲ ' + T('favoured') + '</span>' : (gap < -1.5 && k === 'altitude') ? '<span style="color:#9aa3b5">▽ ' + T('not needed here') + '</span>' : (gap < -1.5 && (def.both || k === 'cold')) ? '<span style="color:#e8566b">▼ ' + T('costly here') + '</span>' : '';
      el.p.classList.toggle('with', rel && gap > 0.5); el.p.classList.toggle('against', rel && gap < -0.5);
      if (el.m) { el.m.classList.toggle('with', rel && gap < -0.5); el.m.classList.toggle('against', rel && gap > 0.5); }
      const rp = S.traitReq(d, k, 1);
      const cP = S.traitCost(d, k, 1), cM = S.traitCost(d, k, -1), fr = cP < def.cost && T('cheaper: opens land just beyond your range');
      el.p.disabled = !!rp || d.EP < cP; el.p.title = rp || DETAILS(T('+{step} for {cost} EP', { step: def.step + (def.unit ? ' ' + def.unit : ''), cost: cP }), fr);
      if (el.m) { const rm = S.traitReq(d, k, -1); el.m.disabled = !!rm || d.EP < cM; el.m.title = rm || T('−{step} for {cost} EP', { step: def.step, cost: cM }); }
      { const rP = rp || needEP(d, cP), rM = el.m ? (S.traitReq(d, k, -1) || needEP(d, cM)) : null;
        const tip = el.row.dataset.tipBase + selLine(d, k, def, o) + (rP ? whyNot('+ ' + rP) : '') + (el.m && rM && rM !== rP ? whyNot('− ' + rM) : '');
        if (el.row.dataset.tip !== tip) el.row.dataset.tip = tip; }
    }
    for (const [id, g] of [['hidBio', 'bio'], ['hidSoc', 'soc']]) { const n = hidden.filter(x => x === g).length, el = $(id); if (!el) continue; el.style.display = n ? '' : 'none'; el.querySelector('summary').textContent = T('Latent ({n})', { n }); el.title = T('Traits that do not matter where your people live yet. They become active when your people need them.'); }
    // appearance
    if ($('looks')) { const A = Bio.appearance(d), sig = [A.skin, ...Object.values(A.hair), ...Object.values(A.eyes), A.face, A.silver].map(v => Math.round(v * 50)).join(',');
      const sig2 = sig + '|' + Math.floor(d.EP / S.LOOK_COST) + '|' + Object.keys(d.prefs || {}).filter(k => S.prefActive(d, k)).join(',') + '|' + Math.floor(S.t / 200) + '|' + Math.round(d.traits.stature) + ',' + Math.round(d.traits.body);
      if (sig2 !== ui.looksSig && $('looks')) { ui.looksSig = sig2; $('looks').innerHTML = looksHTML(A, d); $('looks').querySelectorAll('button[data-fav]').forEach(b => b.onclick = () => { const dd = tracked(); if (dd && S.favourLook(dd, b.dataset.fav)) { ui.looksSig = ''; updateTracked(dd); } }); } }
    // genes
    const hidG = [];
    for (const k of S.ALLELE_KEYS) {
      const A = S.ALLELES[k], el = ui.geneEls[k], p = d.alleles[k] || 0, sv = A.s(d);
      el.bar.style.width = (p * 100) + '%';
      el.fq.textContent = p > 0 ? (p * 100).toFixed(p < 0.01 ? 2 : 0) + '%' : '';
      const src = d.alleleSrc[k] !== undefined && d.alleleSrc[k] !== d.lineage ? T('inherited from {lineage}', { lineage: esc(S.linCommon(S.lin(d.alleleSrc[k]))) }) : '';
      const status = p > 0 ? SEQ(sv > 0 ? T('Favoured here (s ≈ {s} per generation)', { s: sv.toFixed(3) }) : T('Present but not useful here, drifting'), src)
        : sv > 0 ? T('Absent. Selection would favour it: waiting for a lucky mutation or a neighbour who carries it.') : T('Absent. Useful with: {need}', { need: A.need });
      el.st.style.display = 'none';
      el.row.dataset.tip = `<div class="h">${A.n} <span class="m">${A.gene}</span></div><div>${A.d}</div><div class="m">${status}</div>${whyNot(p >= 0.99 ? T('Already fixed in your people.') : needEP(d, p > 0 ? 2 : S.mutCost(k)))}<div class="m">${p > 0 ? T('Favour: 2 EP') : T('Mutate: {n} EP. The mutation arises at about 5%; selection, gene flow and drift decide whether it spreads.', { n: S.mutCost(k) })}</div>`;
      el.row.classList.toggle('fav', p > 0 && sv > 0);
      // absent genes can be induced for a hefty price; present ones favoured
      if (p > 0) { el.b.textContent = T('Favour'); el.b.disabled = p >= 0.99 || d.EP < 2; el.b.classList.remove('mut'); }
      else { el.b.textContent = T('Mutate {n} EP', { n: S.mutCost(k) }); el.b.disabled = d.EP < S.mutCost(k); el.b.classList.add('mut'); }
      const show = p > 0 || sv > 0 || (d.geneSeen && d.geneSeen[k]);
      if (show) (d.geneSeen = d.geneSeen || {})[k] = 1;
      const gbox = show ? $('tabGen') : $('genHid').querySelector('.hidbox');
      if (el.row.parentElement !== gbox) { if (show) $('tabGen').insertBefore(el.row, $('genHid')); else gbox.appendChild(el.row); }
      el.row.classList.toggle('dormant', !show);
      if (!show) hidG.push(A.n);
    }
    if ($('genHid')) { $('genHid').style.display = hidG.length ? '' : 'none'; $('genHid').querySelector('summary').textContent = T('Latent ({n})', { n: hidG.length }); }
    if (ui.tab === 'gen') updateUni(d);
    // society
    const socSig = d.social + '|' + Object.keys(S.SOCIAL).map(k => (S.socialReq(d, k) || '') + Bio.socialFit(d, k).cost).join('|') + Math.floor(d.EP) + '|' + Math.floor(d.CP);
    if (socSig !== ui.socSig) {
      ui.socSig = socSig;
      $('socCards').innerHTML = Object.entries(S.SOCIAL).map(([k, so]) => {
        const req = S.socialReq(d, k), on = d.social === k, F = Bio.socialFit(d, k);
        const unavailable = !!req || d.EP < F.ep || d.CP < F.cp || d.id !== S.trackedId;
        const FN = { gatherings: T('Exchange networks'), childhood: T('Length of childhood'), performance: T('Music & dance'), dimorphism: T('male–female size difference'), aggression: T('aggression'), language: T('language'), groups: T('group size'), grandmothers: T('long-lived grandmothers'), tameness: T('tameness'), provisioning: T('feeding big-brained children'), nature: T('the way their kind has always lived'), hunting: T('hunting and scavenging with allied men') };
        const why = Object.entries(F.parts).filter(([, v]) => Math.abs(v) > 0.05).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).map(([x, v]) => `<span class='chip ${v > 0 ? 'up' : 'down'}'>${v > 0 ? '▲' : '▼'} ${FN[x] || x}</span>`).join(' ');
        const tip = `<div class='h'>${so.ic} ${so.n}</div><div>${so.d}</div><div class='m'>${T('Effective population ×{ne}, growth {g}, culture ×{cp}', { ne: so.neF, g: so.r ? '+' + Math.round(so.r / 0.012 * 100) + '%' : '±0', cp: so.cp })}</div><div class='m'>${F.fit > 0.15 ? T('Suits your people') : F.fit < -0.15 ? T('Goes against your people\'s nature') : T('A neutral fit')}: ${SEQ(F.ep + ' EP', F.cp + ' TP')}</div><div class='m'>${T('A change needs both evolved dispositions (EP) and new customs (TP).')}</div><div>${why}</div>${on ? '' : (req ? `<div class='why'>⛔ ${req}</div>` : (d.EP < F.ep || d.CP < F.cp) ? `<div class='why'>⛔ ${[needEP(d, F.ep), needCP(d, F.cp)].filter(Boolean).join(' ')}</div>` : '')}`;
        return `<div class="socCard ${!on && unavailable ? 'unavailable' : ''} ${on ? 'on' : ''} ${F.fit > 0.15 ? 'fit' : F.fit < -0.15 ? 'unfit' : ''}" data-tip="${tip.replace(/"/g, '&quot;')}"><span class="ic">${so.ic}</span><span class="sn">${so.n}</span>${on ? '<span class="small">' + T('current') + '</span>' : `<button data-s="${k}" ${unavailable ? 'disabled' : ''}>${req ? '🔒' : SEQ(F.ep + ' EP', F.cp + ' TP')}</button>`}</div>`;
      }).join('');
      $('socCards').querySelectorAll('button[data-s]').forEach(b => b.onclick = () => { const dd = tracked(); if (dd === d && S.buySocial(dd, b.dataset.s)) updateTracked(dd); });
    }
    // relations: what is pushing your people towards war or trade (they arise from these conditions, not from orders)
    const nowMs = performance.now();
    if (!ui.relT || nowMs - ui.relT > 1000) {
      ui.relT = nowMs;
      const o = S.relationsOutlook(d);
      const LBL = { stance: T('your stances'), temperament: T('temperament'), crowding: T('land hunger'), states: T('rulers & states'), weapons: T('weapons & walls'), belief: T('beliefs'), advantage: T('relative strength'), openness: T('openness'),
        networks: T('exchange networks'), seafaring: T('sea trade'), organisation: T('organisation (language & symbols)'), bonds: T('male or female bonds'), inequality: T('inequality'), polygyny: T('big males (dimorphism)'), mating: T('mating system'), peacemakers: T('religion, states & tameness'), surplus: T('surplus to trade'), complementarity: T('different lands'), peace: T('peacefulness'), language: T('language'), taboos: T('customs & taboos'), pacifism: T('taboo on killing'), kinship: T('recent kinship') };
      const bars = parts => Object.entries(parts).filter(([k, v]) => Math.abs(v) >= 0.005).sort((x, y) => Math.abs(y[1]) - Math.abs(x[1])).slice(0, 6).map(([k, v]) => fxChip(v, LBL[k] || k)).join('');
      const meter = (p, cls) => `<span class="meter ${cls}"><i style="width:${Math.round(Math.min(1, p / 0.6) * 100)}%"></i></span>`;
      const wars = (d.wars || []).filter(w => w.until < S.t), trades = d.trade || [];
      const foes = new Set(wars.map(w => w.target));
      for (const x of S.alive()) if (x.wars && x.wars.some(w => w.target === d.id && w.until < S.t)) foes.add(x.id);
      stanceBox(d);
      viewStance(d.id !== S.trackedId ? d : null);
      $('relBox').innerHTML = !o ? '<div class="small">' + T('No neighbours within reach.') + '</div>' : `
        <div class="relline"><span>⚔ ${T('War risk')}</span>${meter(o.war.p, 'war')}<span class="m">${T('{n}%/c', { n: Math.round(o.war.p * 100) })}</span></div><div class="chips">${bars(o.war.parts)}</div>
        <div class="relline"><span>🤝 ${T('Trade appeal')}</span>${meter(o.trade.p, 'trade')}<span class="m">${o.trade.reason ? '—' : T('{n}%/c', { n: Math.round(o.trade.p * 100) })}</span></div>${o.trade.reason ? '<div class="small">' + T('Blocked: {reason}.', { reason: esc(o.trade.reason) }) + '</div>' : '<div class="chips">' + bars(o.trade.parts) + '</div>'}
        <div class="relline" data-tip="${T('Feuds, raids and killings within your own people. Among foragers and tribes most violence is between neighbouring bands of the same people, not between peoples.')}"><span>🗡 ${T('Internal strife')}</span>${meter(o.internal.p, 'war')}<span class="m">${Math.round(o.internal.p * 100)}%</span></div><div class="chips">${bars(o.internal.parts)}</div>
        <div class="small">${SEQ(T('Military strength {s}', { s: o.strength.toFixed(1) }), o.wx && T('most likely rival: {name} ({s})', { name: esc(o.wx.name), s: S.strength(o.wx).toFixed(1) }))}</div>
        ${nicheHTML(d, meter)}
        ${[...foes].map(id => { const x = S.deme(id); return x ? `<div class="relitem war">⚔ ${T('At war with {name}', { name: esc(x.name) })}</div>` : ''; }).join('')}
        ${trades.map(t => `<div class="relitem trade">🤝 ${T('Trading with {name}', { name: esc(t.name) })}</div>`).join('')}`;
      const PL = { craft: T('seaworthy craft'), crowding: T('crowding'), dispersal: T('dispersal policy'), sealife: T('fishing & diving'), calling: T('wayfinders & sea lore'),
        numbers: T('numbers'), settled: T('settled surplus'), belief: T('beliefs'), rulers: T('rulers & priests'), seer: T('great leader') };
      const pbars = parts => Object.entries(parts).filter(([k, v]) => Math.abs(v) >= 0.01).sort((x, y) => Math.abs(y[1]) - Math.abs(x[1])).slice(0, 4)
        .map(([k, v]) => fxChip(v, PL[k] || k)).join('');
      const vp = S.voyagePressure(d), mp = S.monumentPressure(d), ho = S.hybridOutlook(d);
      const pct = p => T('{n}%/ka', { n: Math.round(p * 100) });
      // "every gathering place … is built" (sim: has monuments, ≥ 20,000 people, still blocked) is shown without "Blocked:"
      const mFull = mp.reason && (mp.reason.startsWith('every') || (has(d, 'monuments') && d.total >= 20000));
      $('socActs').innerHTML = `
        <div class="relline"><span>⛵ ${T('Voyages')}</span>${meter(vp.p, 'trade')}<span class="m">${vp.reason ? '—' : pct(vp.p)}</span></div>
        ${vp.reason ? `<div class="small">${T('Blocked: {reason}.', { reason: vp.reason })}</div>` : `<div class="chips">${pbars(vp.parts)}</div>`}
        <div class="relline" data-tip="${T('Where your people live deep among another lineage, a mixed community can form and may become a lineage of its own. The bar shows its chance per 2,000-year check; Openness on both sides moves it.')}"><span>🧬 ${T('Hybrids')}</span>${meter(ho.reason ? (ho.pot || 0) * 0.35 : (ho.chance || 0), 'trade')}<span class="m">${ho.reason ? (ho.pot ? T('{n}% if unblocked', { n: Math.round(ho.pot * 100) }) : '—') : T('{n}%/check', { n: Math.round(ho.chance * 100) })}</span></div>
        ${ho.parts && Math.abs(ho.parts.openness) >= 0.005 ? `<div class="chips"><span class="chip ${ho.parts.openness > 0 ? 'up' : 'down'}" data-tip="${T('Openness to outsiders: mixed families are accepted and a hybrid community holds together.')}">${ho.parts.openness > 0 ? '▲' : '▼'} ${T('openness policy')}</span></div>` : ''}
        <div class="small">${ho.reason ? T('Not yet: {reason}.', { reason: esc(ho.reason) }) : T('You live deep among {name} ({n} shared cells): a mixed community may form and become a lineage of its own. Openness on both sides makes it likelier.', { name: esc(ho.other.name), n: ho.cells })}</div>
        ${S.splitOutlook ? splitHTML(d, meter) : ''}
        <div class="relline"><span>🗿 ${T('Monuments')}</span>${meter(mp.p, 'trade')}<span class="m">${mp.reason ? '—' : pct(mp.p)}</span></div>
        ${mp.reason ? `<div class="small">${mp.mine && mFull ? T('{reason}.', { reason: mp.reason }) : T('Blocked: {reason}.', { reason: mp.reason })}</div>` : `<div class="chips">${pbars(mp.parts)}</div>`}`;
    }
    // great figures
    if (ui.tab === 'soc' && ui.socSub === 'fig') renderFigures(d);
    // beliefs: the mix of faiths, what pulls each, and a tradition-point push for one (js/taboos.js)
    if (typeof Taboos !== 'undefined') {
      const belSig = Taboos.belSig(d) + (S.viewId != null ? 'v' : '');
      if (belSig !== ui.belSig) {
        ui.belSig = belSig;
        $('belBox').innerHTML = Taboos.belPanel(d, { needCP, whyNot });
        $('belBox').querySelectorAll('button[data-b]').forEach(b => b.onclick = () => { const dd = tracked(); if (dd && S.viewId == null && S.chooseBelief(dd, b.dataset.b)) { ui.belSig = ''; updateTracked(dd); } });
      }
    }
    // taboos (js/taboos.js): tier pips, conditions and ▲/▼ pushes (local know-how of the land is under Ecology → Diet)
    const fillTaboos = () => { if (typeof Taboos === 'undefined' || !$('tabooBox')) return; /*taboos:panel*/
      const sg = Taboos.sig(d) + (S.viewId != null ? 'v' : '');
      if (sg !== ui.tabooSig) {
        ui.tabooSig = sg;
        const hd = $('tbHid');
        $('tabooBox').innerHTML = Taboos.panel(d, { needCP, whyNot, open: !!(hd && hd.open) });
        $('tabooBox').querySelectorAll('button[data-tb]').forEach(b => b.onclick = () => { const dd = tracked(); if (dd && S.viewId == null && Taboos.shift(dd, b.dataset.tb, +b.dataset.dir)) { ui.tabooSig = ''; updateTracked(dd); } });
      }
    };
    fillTaboos();
    // hierarchy (js/taboos.js): level, drivers, effects and the two customs tradition points can strengthen
    if (typeof Taboos !== 'undefined' && Taboos.hierPanel && culBox('hierBox')) {
      const hs = Taboos.hierSig(d) + (S.viewId != null ? 'v' : '');
      if (hs !== ui.hierSig) {
        ui.hierSig = hs;
        culBox('hierBox').innerHTML = Taboos.hierPanel(d, { needCP, whyNot, view: S.viewId != null });
        culBox('hierBox').querySelectorAll('button[data-hp]').forEach(b => b.onclick = () => { const dd = tracked(); if (dd && S.viewId == null && Taboos.hierPush(dd, +b.dataset.hp)) { ui.hierSig = ''; updateTracked(dd); } });
      }
    }
    const mix = S.lifeMix(d);
    culBox('lifeBox').innerHTML = `<div class="lifebar">${mix.map((v, i) => v > 0.002 ? `<div style="width:${v * 100}%;background:rgb(${Bio.LIFEWAYS[i].c.join(',')})" title="${Bio.LIFEWAYS[i].n} ${Math.round(v * 100)}%"></div>` : '').join('')}</div><div class="lifeleg">${mix.map((v, i) => v > 0.002 ? `<span><span style="color:rgb(${Bio.LIFEWAYS[i].c.join(',')})">■</span> ${Bio.LIFEWAYS[i].n} ${Math.round(v * 100)}%</span>` : '').join('')}</div>`;
    if (false) $('domBox').innerHTML = doms.length ? doms.join(DOT) : '<span class="small">' + T('None yet — domestication follows farming and herding, using local wild species or ones acquired from neighbours.') + '</span>';
    // ecology
    if (ui.tab === 'eco' && d.demand && d.diet) {
      if (ui.ecoSub === 'diet' && d.kDirty) S.computeK(d);
      const dm = d.demand, F = Bio.FOODS;
      const order = F.map((f, i) => [f, d.diet[i] || 0]).filter(x => x[1] > 0.003).sort((a, b) => b[1] - a[1]);
      const animal = (d.diet[0] || 0) + (d.diet[1] || 0) + (d.diet[2] || 0) + (d.diet[10] || 0) * 0.7;
      const ql = d.env.q || 0.7, bl = Math.round(300 + 1250 * ql);
      const tr = d.traits, M = tr.body;
      const eq = tr.brain / (0.0589 * Math.pow(M * 1000, 0.76));            // Martin (1981) primate scaling
      const fem = M * 2 / (1 + tr.dimorph), mal = fem * tr.dimorph;
      const stature = Math.sqrt(M / 21.5);                                   // BMI ≈ 21.5
      const molar = tr.jaw;
      const LT = S.lifeTable(d), ibi = LT.ibi; // the same life table that drives growth
      // three sub-tabs, so the tab fits without long scrolling; the bar is built once and only the open pane is redrawn
      if (!$('ecoSubs')) {
        $('tabEco').innerHTML = '<div class="subtabs" id="ecoSubs">' + [['body', T('Body & energy')], ['life', T('Life & death')], ['diet', T('Diet')]].map(([k, l]) => `<button data-es="${k}">${l}</button>`).join('') + '</div><div id="ecoBody"></div>';
        $('ecoSubs').querySelectorAll('button').forEach(b => b.onclick = () => { ui.ecoSub = b.dataset.es; const dd = shown(); if (dd) updateTracked(dd); });
      }
      const es = ui.ecoSub || 'body';
      $('ecoSubs').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.es === es));
      $('ecoBody').innerHTML = es === 'body' ? `<div class="lbl" data-tip="${T('For comparison: EQ ≈ 2 in chimpanzees, 3–4 in H. erectus, 5–7 in us. Apes space births 5–6 years apart; foragers who share childcare manage about 3 (Hrdy, Kaplan). Cooking shrank our teeth (Organ et al. 2011).')} ${T('Birth interval, age at first birth and generation time now set how fast your people grow.')}">${T('Anatomy & life history')} ⓘ</div>
        <div class="stats">
          <div><span>${T('Encephalization (EQ)')}</span><span>${eq.toFixed(1)}</span></div><div><span>${T('Stature')}</span><span>~${stature.toFixed(2)} m</span></div>
          <div><span>${T('Female / Male')}</span><span>${Math.round(fem)} / ${Math.round(mal)} kg</span></div><div><span>${T('Molar size')}</span><span>${molar > 0.75 ? T('large') : molar > 0.5 ? T('medium') : T('small')}</span></div>
          <div><span>${T('Gut length')}</span><span>~${(3.16 * Bio.anatomy(d).gut * Math.cbrt(M)).toFixed(1)} m</span></div><div><span>${T('Activity')}</span><span>${ACT_N[Bio.anatomy(d).act]}</span></div>
          <div><span>${T('Birth interval')}</span><span>~${T('{n} yrs', { n: ibi.toFixed(1) })}</span></div><div><span>${T('Generation')}</span><span>~${T('{n} yrs', { n: Math.round(LT.gen) })}</span></div>
        </div>
        <div class="lbl" data-tip="${T('More calories per person means fewer people the land can support. A big brain needs a high-quality diet (expensive-tissue hypothesis).')}">${T('Daily energy need per person')} ⓘ</div>
        <div class="calrow"><span>${T('Basal metabolism ({kg} kg body)', { kg: Math.round(d.traits.body) })}</span><span>${Math.round(dm.bmr)} kcal</span></div>
        <div class="calrow"><span>${T('Brain tissue ({cc} cc)', { cc: Math.round(d.traits.brain) })}</span><span>${Math.round(dm.brain)} kcal</span></div>
        <div class="calrow"><span>${T('Activity (foraging, walking, carrying)')}</span><span>${Math.round(dm.act)} kcal</span></div>
        <div class="calrow"><span>${d.traits.longevity > 0.3 ? T('Children ({n} yrs of dependence, helped by grandmothers)', { n: d.traits.childhood.toFixed(1) }) : T('Children ({n} yrs of dependence)', { n: d.traits.childhood.toFixed(1) })}</span><span>${dm.kids >= 0 ? '+' : ''}${Math.round(dm.kids)} kcal</span></div>
        <div class="calrow"><span>${d.traits.dimorph < 1 ? T('Larger women (dimorphism ×{x})', { x: d.traits.dimorph.toFixed(2) }) : T('Larger men (dimorphism ×{x})', { x: d.traits.dimorph.toFixed(2) })}</span><span>+${Math.round(dm.dim)} kcal</span></div>
        <div class="calrow"><b>${T('Total')}</b><b>${T('{n} kcal/day', { n: Math.round(dm.total) })}</b></div>
        <p class="small">${T('Your diet supports a brain of about <b>{cc} cc</b> (diet quality {q}%).', { cc: bl, q: Math.round(ql * 100) })} ${d.traits.brain > bl ? '<span style="color:#e8566b">' + T('Your brain is outgrowing your diet — cook, hunt or find honey.') + '</span>' : ''}</p>`
        : es === 'life' ? `<div class="lbl" data-tip="${T('Causes of adult death. Big-brained babies make birth dangerous; density, livestock and malaria drive infection; aggression drives violence; crowding drives famine. Foragers: ~40% die before 15, mostly of infection (Gurven &amp; Kaplan 2007).')}">${T('Life & death')} ⓘ</div>
        ${(() => { const mo = S.mortality(d); return `<div class="stats"><div><span>${T('Infant & child deaths')}</span><span>${Math.round(mo.infant * 100)}%</span></div><div><span>${T('Maternal deaths / birth')}</span><span>${(mo.maternal * 100).toFixed(2)}%</span></div></div>
          ${lifeHTML(d)}
          <div class="lifebar">${mo.causes.map((v, i) => `<div style="width:${v * 100}%;background:rgb(${Bio.DEATHS[i].c.join(',')})" title="${Bio.DEATHS[i].n} ${Math.round(v * 100)}%"></div>`).join('')}</div>
          <div class="lifeleg">${mo.causes.map((v, i) => v > 0.01 ? `<span><span style="color:rgb(${Bio.DEATHS[i].c.join(',')})">■</span> ${Bio.DEATHS[i].n} ${Math.round(v * 100)}%</span>` : '').join('')}</div>`; })()}
        ${typeof Disease !== 'undefined' ? Disease.panelHTML(d) : ''}`
        : `<div class="lbl" data-tip="${T('Foods are taken roughly in order of calories per hour. Large game runs out as people multiply, and seeds and leaves enter the diet (the broad-spectrum revolution). Fire opens tubers and honey, nets small game, grindstones seeds. Hover the globe to see each place\'s foods.')}">${T('Diet — share of calories ({n}% animal)', { n: Math.round(animal * 100) })} ⓘ</div>
        ${d.arche.has('leafeaters') ? `<p class="small">${T('Leaf-eaters (plant foods {plants}% of calories, hunted game {hunt}%)', {
          plants: Math.round(100 * ['tubers','seeds','nuts','fruit','greens','crops'].reduce((sum, id) => sum + (d.diet[Bio.FOOD_IDX[id]] || 0), 0)),
          hunt: ((d.env.hunted || 0) * 100).toFixed(1) })}</p>` : ''}
        ${order.map(([f, v]) => `<div class="foodrow"><span>${f.ic}</span><span>${f.n}</span><div class="fb"><i style="width:${v * 100}%;background:rgb(${f.c.join(',')})"></i></div><span class="n2">${(v * 100).toFixed(v < 0.1 ? 1 : 0)}%</span></div>`).join('')}
        ${typeof Taboos !== 'undefined' && Taboos.famPanel ? Taboos.famPanel(d) : ''}`;
    }
    // culture: skill tree + domesticates
    const foldRec = eraFoldTick(d); // every update, so a fall back below the Stone Age thresholds is noticed with the tab shut
    if (ui.tab === 'cul') {
      const sub = ui.culSub === 'taboo' && typeof Taboos === 'undefined' ? 'tree' : ui.culSub || 'tree';
      if (sub === 'dispersal' && ui.techSig !== 'dispersal|' + d.id) {
        ui.techSig = 'dispersal|' + d.id;
        const tc = $('tabCul');
        tc.innerHTML = cultureSubTabs(sub) + '<div id="settlementView"></div><fieldset id="settlementControls"></fieldset>';
        buildSettlementControls(d);
        wireSubTabs(tc);
      }
      if (sub === 'dispersal') updateSettlementResidents(d);
      if (sub === 'life') { // Way of life: the kept pane is put back under the sub-tabs
        if (ui.techSig !== 'life|' + d.id || !ui.culLife.isConnected) {
          ui.techSig = 'life|' + d.id; const tc = $('tabCul');
          tc.innerHTML = cultureSubTabs('life'); tc.appendChild(ui.culLife); wireSubTabs(tc); ui.hierSig = '';
        }
      }
      if (sub === 'taboo') { // the shell is static; the box inside refills itself
        if (ui.techSig !== 'taboo|' + d.id || !$('tabooBox')) {
          ui.techSig = 'taboo|' + d.id; const tc = $('tabCul');
          tc.innerHTML = cultureSubTabs('taboo') + '<div class="lbl" data-tip="' + T('Taboos arise where they matter, spread with neighbours and faiths, and fade slowly once they stop paying. Tradition points push one a tier up or down, priced by fit; conditions keep acting afterwards.') + '">' + T('Taboos') + ' ⓘ</div><div id="tabooBox"></div>';
          wireSubTabs(tc); ui.tabooSig = '';
        }
        fillTaboos();
      }
      const sig = sub === 'taboo' || sub === 'life' || sub === 'dispersal' ? ui.techSig : sub + '|' + S.TECHS.map(T => { const l = d.techs.level(T.id); return (l >= 0.5 ? 'o' : T.req(d) ? 'l' : d.CP >= S.techCost(d, T.id) ? 'a' : 'c') + Math.round(l * 10) + Math.round(((d.nbLv || {})[T.id] || 0) * 5) + (S.useOf(d, T.id) < 0.35 ? 'f' : ''); }).join('') + Math.floor(d.CP)
        + (sub === 'tree' ? '|' + foldRec.fold.map(k => k + (eraFolded(foldRec, k) ? 'f' : 'o')).join(',') + (foldRec.notice ? '|n' : '') + '|' + Object.entries(d.lost || {}).map(([k, v]) => k + v.t).join(',') : '')
        + (sub === 'dom' ? '|' + [...(d.dom || [])].join(',') + '|' + Object.entries(d.domLv || {}).map(([k, v]) => k + Math.round(v * 20)).join(',') + '|' + Object.keys(Bio.WILDDOM).map(k => { const o = S.domOutlook(d, k); return o.done ? 'd' : Math.round((o.p || 0) * 200) + (o.reason ? 'r' : '') + (o.managed ? 'm' : ''); }).join('') : '');
      if (sig !== ui.techSig) { ui.techSig = sig; sub === 'tree' ? renderTree(d) : renderDoms(d); }
    }
    // advisor tips
    // two at a time; each can be dismissed, and stays away until its condition has ended and come back
    { const all0 = advise(d), all = all0.filter(t => !TOAST_CUE.test(t.id)), pre = d.id + '|', live = new Set(all.map(t => pre + t.id)), off = ui.tipOff = ui.tipOff || new Set();
      toastCues(all0.filter(t => TOAST_CUE.test(t.id)));
      for (const k of off) if (k.startsWith(pre) && !live.has(k)) off.delete(k);
      const tips = all.filter(t => !off.has(pre + t.id)).slice(0, 2), tb = $('tips'), tsig = tips.map(t => t.id + '=' + t.t).join('|');
      if (tb.dataset.sig !== tsig) {
        tb.dataset.sig = tsig;
        tb.innerHTML = tips.map(t => `<div class="tip"${t.cap ? ` data-capk="${t.cap}" data-tip=""` : t.eq ? ` data-eqk="${t.eq}" data-tip=""` : ''}><span>💡 ${t.t}</span><button type="button" class="tipx" data-tipx="${esc(t.id)}" title="${T('Dismiss')}">×</button></div>`).join('');
        tb.querySelectorAll('button[data-tipx]').forEach(b => b.onclick = () => { const dd = shown(); if (!dd) return; ui.tipOff.add(dd.id + '|' + b.dataset.tipx); updateTracked(dd); });
      }
      tb.querySelectorAll('.tip[data-capk]').forEach(x => { const ck = x.dataset.capk, C = S.traitCap(d, ck), tx = C ? capTip(d, ck, S.TRAITS[ck], C) : ''; if (x.dataset.tip !== tx) x.dataset.tip = tx; }); /* what sets that ceiling, kept current */
      { const eqs = tb.querySelectorAll('.tip[data-eqk]'); if (eqs.length) { const OW2 = S.optimaWhy(d); eqs.forEach(x => { const ek = x.dataset.eqk, tx = S.TRAITS[ek] ? eqTip(d, ek, S.TRAITS[ek], OW2) : ''; if (x.dataset.tip !== tx) x.dataset.tip = tx; }); } } /* and what pulls a favoured trait */
      tb.style.display = tips.length ? '' : 'none'; }
    // tabs glow while something can be bought there (read from the buttons the panels already enable and disable)
    { const nowC = performance.now();
      if (!ui.canT || nowC - ui.canT > 400) {
        ui.canT = nowC;
        const view = S.viewId != null, any = (id, sel) => !view && !!($(id) && $(id).querySelector(sel));
        const can = { bio: any('tabBio', '.trait:not(.dormant) .btns button:not(:disabled)'), gen: any('tabGen', '.gene:not(.dormant) > button:not(:disabled)'),
          soc: any('tabSoc', '.trait:not(.dormant) .btns button:not(:disabled), #socCards button:not(:disabled), #belBox button[data-b]:not(:disabled)'),
          cul: !view && !!(ui.culLife && ui.culLife.querySelector('#hierBox button[data-hp]:not(:disabled)')) || !view && S.TECHS.some(K => d.techs.level(K.id) < 0.5 && !K.req(d) && !S.techIdle(d, K.id) && d.CP >= S.techCost(d, K.id)) };
        document.querySelectorAll('.tabs .tab').forEach(b => { const on = !!can[b.dataset.tab]; if (b.classList.contains('can') !== on) b.classList.toggle('can', on); });
      } }
    branchBox(d);
    // destinies
    if (ui.tab === 'des') { const nT = performance.now(); if (!ui.thrT || nT - ui.thrT > 1000 || ui.thrId !== d.id) { ui.thrT = nT; ui.thrId = d.id; try { ui.thrHTML = thresholdsHTML(d); } catch (e) { ui.thrHTML = ''; } try { ui.archHTML = destiniesHTML(d); } catch (e) { ui.archHTML = ''; } } }
    const desSig = (ui.tab === 'des' ? ui.thrHTML + ui.archHTML : '') + '|' + Bio.ARCHETYPES.map(a => Bio.archeProgress(d, a).ok.map(x => +x[1]).join('')).join('|') + '|' + Object.keys(S.milestones || {}).length;
    if (desSig !== ui.desSig && ui.tab === 'des') {
      ui.desSig = desSig;
      $('tabDes').innerHTML = (ui.thrHTML || '') + milestonesHTML() + '<div class="lbl" data-tip="' + T('Fantasy destinies you can steer towards. Each unlocks while all its conditions hold; other groups can stumble into them too.') + '">' + T('Destinies') + ' ⓘ</div>' + (ui.archHTML || '');
    }
    if (S.mode.manyKinds) KindPanels.draw(d,ui.tab,updateTracked);
  }
  /* ---- destinies: each condition with what it would take. A trait condition shows how many steps of which trait (and the EP),
     and which way selection pulls that trait where your people live, as the skill thresholds do; click it to see the trait's row.
     Other conditions say what they hang on (a skill, a social system, your land...). Below: which of your groups hold it. */
  function condHTML(d, l, ok, gap, need) {
    const row = text => `<li class="${ok ? 'ok' : ''}">${text}</li>`;
    if (need?.kind === 'highland') return row(T('Highland homeland: {share}% live above 1,500 m (need {min}%), {years}/{total} consecutive years', {
      share: Math.round(100 * (d.env.mountain || 0)), min: Bio.highlandShare * 100, years: d.highlandYears || 0, total: Bio.routeYears }));
    if (need?.kind === 'adaptations') {
      const levels = [Bio.altitudeTolerance(d), d.traits.cold, d.traits.cave];
      const labels = [T('Altitude adaptation'), T('Cold physiology'), T('Low-light & cave life')];
      const marks = Bio.dwarfAdaptations(d);
      return row(DETAILS(l, levels.map((v, i) => `<span class="goTrait" data-trait="${['altitude','cold','cave'][i]}">${marks[i] ? '✓ ' : ''}${labels[i]} ${Math.round(100 * v)}% / ${[60,50,40][i]}%</span>`)));
    }
    if (need?.kind === 'hunting') return row(`<span class="goTrait" data-trait="carnivory">${T('Meat specialisation {n}% / 50%', { n: Math.round(d.traits.carnivory * 100) })}</span> ${T('or hunted game {share}% / {min}% of calories, {years}/{total} consecutive years', {
      share: Math.round(100 * (d.env.hunted || 0)), min: Bio.huntShare * 100, years: d.huntingYears || 0, total: Bio.routeYears })}`);
    if (need?.kind === 'forest') {
      const current = (100 * d.env.forest).toFixed(1);
      return `<li class="${ok ? 'ok' : ''}">${T('Forest residence {n}% (enter at {enter}%, retain at {keep}%)', { n: current, enter: 100 * need.enter, keep: 100 * need.keep })}</li>`;
    }
    if (ok) return `<li class="ok">${l}</li>`;
    let s = l;
    if (gap) {
      const def = S.TRAITS[gap.k], sp = S.selPull && Bio.rel(d, gap.k) ? S.selPull(d, gap.k) : null, c = S.traitCost ? S.traitCost(d, gap.k, gap.dir) : def.cost;
      s = `<span class="goTrait" data-trait="${gap.k}" data-tip="${esc(T('Show {trait} in its tab', { trait: def.n }))}">${T('{req} — {n} steps of {trait} ({ep} EP)', { req: l, trait: (gap.dir > 0 ? '▲ ' : '▼ ') + def.n.toLowerCase(), n: gap.steps, ep: Math.round(gap.steps * c * 10) / 10 })}</span>`;
      if (sp) { const g = (sp.opt - d.traits[gap.k]) / def.step * gap.dir; /* > 0: selection pulls the way this condition needs */
        s = SEQ(s, Math.abs(g) <= 0.5 ? `<span class="m">${T('selection holds it')}</span>` : `<span class="${g > 0 ? 'pvUp' : 'pvDn'}">${sp.opt > d.traits[gap.k] ? T('selection pulls ▲') : T('selection pulls ▼')}</span>`, T('local target {v}', { v: fmtTrait(gap.k, def, sp.opt) })); }
      const blk = S.traitReq(d, gap.k, gap.dir); if (blk) s += ` <span class="why">⛔ ${esc(blk)}</span>`;
    } else if (need) {
      let w;
      if (need.kind === 'skill' && S.TECH[need.id]) {
        const Tc = S.TECH[need.id], req = Tc.req(d);
        const cost = S.techCost(d, need.id);
        if (req) w = T('skill: needs {req}', { req: esc(req) });
        else if (S.techIdle(d, need.id)) w = T('Of little use where your people live: it would soon be forgotten again. It can be learned where it pays off.');
        else if (d.CP < cost) w = T('Costs {cost} TP ({bank} TP available)', { cost, bank: Math.floor(d.CP) });
        else w = T('skill: can be learned now ({n} TP)', { n: cost });
      } else if (need.kind === 'noskill') w = T('only while your people do without this skill');
      else if (need.kind === 'social') {
        const why = S.socialReq(d, need.id), price = Bio.socialFit(d, need.id);
        const missing = [needEP(d, price.ep), needCP(d, price.cp)].filter(Boolean).join(' ');
        w = SEQ(T('social system: {name}', { name: S.SOCIAL[need.id].n.toLowerCase() }), SEQ(price.ep + ' EP', price.cp + ' TP'),
          why && esc(why), missing, !why && !missing && T('you can switch to it now'));
      }
      else if (need.kind === 'gene') w = d.alleles[need.id] > 0 ? T('Genes: {n}% present (Favour costs 2 EP)', { n: (100 * d.alleles[need.id]).toFixed(1) }) : T('Genes: absent (Mutate costs {n} EP)', { n: S.mutCost(need.id) });
      else if (need.kind === 'land') w = T('set by where your people live');
      else if (need.kind === 'state') w = T('needs a state of your own');
      else if (need.kind === 'policy') w = T('set by your policies and relations');
      else if (need.kind === 'anc') w = T('set by who your people mix with');
      else w = T('set by the wider world');
      if (w) s += ` <span class="m">◇ ${w}</span>`;
    } else s += ` <span class="m">◇ ${T('more than one trait must change')}</span>`;
    return `<li>${s}</li>`;
  }
  function destiniesHTML(d) {
    const mine = S.alive().filter(x => x.pl), pa = S.plArche || {};
    return Bio.ARCHETYPES.map(a => {
      const cs = Bio.archeGaps(d, a), n = cs.filter(x => x[1]).length, all = n === cs.length, held = d.arche.has(a.id);
      const hold = mine.filter(x => x.arche.has(a.id));
      let who = '';
      if (pa[a.id] !== undefined || hold.length) {
        const nm = x => (x.id === d.id ? T('you') : esc(x.name)) + ((x.archeSt || []).includes(a.id) ? '*' : '');
        const list = hold.slice(0, 4).map(nm).join(T(', ')) + (hold.length > 4 ? ' ' + T('+{n} more', { n: hold.length - 4 }) : '');
        who = `<div class="small m">${SEQ(pa[a.id] !== undefined && '🏆 ' + T('Fulfilled by your people {date}', { date: fmtShort(pa[a.id]) }), hold.length > 0 && T('Held now by: {list}', { list }))}${hold.some(x => (x.archeSt || []).includes(a.id)) ? ' <span data-tip="' + esc(T('* held it already when they became your people: it does not count as fulfilled by you.')) + '">ⓘ</span>' : ''}</div>`;
      }
      const note = held && !all ? `<div class="small m">≈ ${T('Still held within the retention margin.')}</div>` : '';
      return `<div class="arch ${all || held ? 'on' : ''}"><div class="ah">${a.ic} ${a.n} <small>${DETAILS(a.insp, n + '/' + cs.length)}</small></div><ul>${cs.map(([l, ok, gap, need]) => condHTML(d, l, ok, gap, need)).join('')}</ul>${note}${who}<div class="fx">${a.fx}</div></div>`;
    }).join('');
  }
  /* clicking a trait condition opens the trait's tab and points at its row */
  function goTrait(k) {
    const def = S.TRAITS[k], el = ui.traitEls && ui.traitEls[k]; if (!def || !el) return;
    const tb = document.querySelector(`.tab[data-tab="${def.g === 'soc' ? 'soc' : 'bio'}"]`); if (tb) tb.click();
    if (def.g === 'soc') document.querySelector('#socSubs [data-ss="mate"]')?.click();
    const row = el.row;
    if (row.classList.contains('flt-hide')) {
      const input = $('tabBio').querySelector('.lfilter');
      if (input) { input.value = ''; input.dispatchEvent(new Event('input')); }
    }
    for (let p = row.parentElement; p; p = p.parentElement) if (p.tagName === 'DETAILS') p.open = true;
    setTimeout(() => { row.scrollIntoView({ block: 'center' }); row.classList.remove('pointAt'); void row.offsetWidth; row.classList.add('pointAt'); setTimeout(() => row.classList.remove('pointAt'), 2400); }, 100);
  }
  const clamp01 = x => Math.max(0, Math.min(1, x));
  const has = (d, k) => d.techs.has(k);
  function topBiome(d) {
    const acc = new Float64Array(16);
    for (let q = W.rowStart[d.r0]; q < W.rowStart[d.r1 + 1]; q++) { const c = W.landIdx[q]; if (d.dens[c] > 0) acc[W.biome[c]] += d.dens[c]; }
    let b = 0; for (let i = 1; i < 16; i++) if (acc[i] > acc[b]) b = i;
    return W.BIOMES[b].n;
  }

  // ---------------- events ----------------
  function evPass(e) {
    if (ui.evCat && !(EV_GROUP[ui.evCat] || [ui.evCat]).includes(e.type)) return false;
    if (ui.evFilter === 'key') return e.important;
    if (ui.evFilter === 'mine') { const d = tracked(); return !!d && (e.mine !== undefined ? e.mine : e.text.includes(d.name) || isYours(e.text)); }
    if (ui.evFilter === 'lin') { const d = tracked(); return !!d && (e.lin !== undefined ? e.lin : e.text.includes(d.name) || e.text.includes(S.linCommon(S.lin(d.lineage))) || isYours(e.text)); }
    return true;
  }
  function addEvent(e, live) {
    if (!evPass(e)) return;
    const box = $('events');
    const div = document.createElement('div');
    div.className = 'ev ' + e.type + (e.important ? ' important' : '') + (e.lat != null ? ' loc' : '');
    const IC = { climate: '🌡', speciation: '🧬', extinction: '✝', contact: '🤝', genetic: '🧬', culture: '💡', migration: '🧭', ecology: '🦣', disaster: '☠', record: '📍', conflict: '⚔', civilization: '🏛', destiny: '★' };
    const pathogen = e.pathogen && typeof Disease !== 'undefined' && Disease.PI[e.pathogen];
    const category = e.crisis ? T(e.crisis) : EV_TYPE[e.type] || e.type;
    const label = pathogen ? (e.crisis === 'Epidemic' ? pathogen.n : DETAILS(pathogen.n, category)) : category;
    div.innerHTML = `<div class="et"><span>${window.Icons?.eventSlot(e, IC[e.type]) || ''} ${fmtShort(e.t)}</span><span>${esc(label)}</span></div>${esc(stripRecord(window.Icons?.eventText(e) ?? e.text))}`;
    if (e.lat != null) div.onclick = () => Render.flyTo(e.lat, e.lon);
    box.prepend(div);
    while (box.children.length > 250) box.lastChild.remove();
  }
  const EV_TYPE = { record: T('real record'), climate: T('climate'), speciation: T('speciation'), extinction: T('extinction'), contact: T('contact'), genetic: T('genetic'), culture: T('culture'),
    migration: T('migration'), ecology: T('ecology'), disaster: T('disaster'), conflict: T('conflict'), civilization: T('civilization'), destiny: T('destiny') };
  // categories offered in the chronicle's filter (some group two entry types that read as one subject)
  const EV_GROUP = { genetic: ['genetic', 'speciation', 'extinction'], conflict: ['conflict', 'contact'], disaster: ['disaster', 'ecology'] };
  const EV_CATS = [['culture', T('Cultural innovations')], ['civilization', T('States & cities')], ['conflict', T('Conflict & contact')], ['migration', T('Migration')], ['genetic', T('Lineages & genes')], ['climate', T('Climate')], ['disaster', T('Disasters & ecology')], ['record', T('Real record')], ['destiny', T('Destinies')]];
  // render.js logs sites as 'Real record — {n}: {d}'; drop that prefix (English or translated) in the chronicle
  const REC_PRE = T('Real record — {n}: {d}').split('{')[0];
  const stripRecord = txt => { txt = txt.replace(/^Real record — /, ''); return REC_PRE && txt.startsWith(REC_PRE) ? txt.slice(REC_PRE.length) : txt; };
  function rebuildEvents() { $('events').innerHTML = ''; for (const e of S.events) addEvent(e); }

  // ---------------- bottom ----------------
  let lastBottom = 0;
  function drawBottom(force) {
    const now = performance.now();
    if (!force && now - lastBottom < 500) return;
    lastBottom = now;
    if ($('bottom').classList.contains('collapsed')) return;
    if (ui.btab === 'tree') Tree.draw($('treeCv'));
    else if (ui.btab === 'clim') Tree.drawClimate($('climCv'));
    else if (ui.btab === 'stats') Tree.drawStats($('statsCv'));
    else popTable();
  }
  let lastTable = 0;
  function popTable() {
    const now = performance.now();
    if ($('popTable').matches(':hover') && now - lastTable < 4000) return; // don't swap rows under the cursor
    lastTable = now;
    // columns: label, full title, sort key (click a heading to sort; again to reverse)
    const topAnc = d => { let b = 0; for (const k in d.anc) b = Math.max(b, d.anc[k]); return b; };
    const COLS = [[T('Population'), null, d => d.name], [T('Lineage'), null, d => S.linName(S.lin(d.lineage))], [T('Individuals'), null, d => d.total], [T('Brain'), T('Brain size (cc)'), d => d.traits.brain], [T('Body'), T('Body mass (kg)'), d => d.traits.body], [T('Height'), T('Stature (cm)'), d => d.traits.stature],
      [T('Cold'), T('Cold physiology'), d => d.traits.cold], [T('Fur'), T('Body hair'), d => d.traits.fur], [T('Lang.'), T('Language'), d => d.traits.language], [T('Band'), T('Band size'), d => d.traits.sociality], [T('Child.'), T('Childhood (years)'), d => d.traits.childhood],
      [T('Dimor.'), T('Sexual dimorphism'), d => d.traits.dimorph], [T('Aggr.'), T('Aggression'), d => d.traits.aggression], [T('Social'), T('Mating system'), d => S.SOCIAL[d.social].n], [T('Skills'), T('Skills known'), d => d.techs.size], [T('Top ancestry'), T('Top ancestry: the three largest shares of the genome'), topAnc]];
    const srt = ui.popSort || (ui.popSort = { c: 2, dir: -1 }), key = COLS[srt.c][2];
    const ds = S.alive().sort((a, b) => { const x = key(a), y = key(b); return (typeof x === 'string' ? x.localeCompare(y) : x - y) * srt.dir || b.total - a.total; });
    const me = S.trackedId;
    const originNote = ds.some(d => d.historicalAncestry)
      ? `<p class="small">${T('Historical ancestry labels describe communities in 1950. DNA percentages, including archaic ancestry, are calculated separately for each population.')}</p>` : '';
    $('popTable').innerHTML = originNote + '<table><tr>' + COLS.map(([h, f], i) => `<th data-c="${i}" class="srt${i === srt.c ? ' on' : ''}" title="${esc(DETAILS(f || h, T('click to sort')))}">${h}${i === srt.c ? (srt.dir > 0 ? ' ▴' : ' ▾') : ''}</th>`).join('') + '<th></th></tr>' +
      ds.map(d => {
        const L = S.lin(d.lineage);
        const ancAll = Object.entries(d.anc).sort((a, b) => b[1] - a[1]), ancPct = v => (v * 100).toFixed(v < 0.01 ? 2 : v < 0.1 ? 1 : 0) + '%';
        const an = ancAll.slice(0, 3).map(([k, v]) => `<span style="color:${S.lin(+k).color}">${S.lin(+k).ancestryReference ? esc(S.linCommon(S.lin(+k))) + ' ≈' : ''}${ancPct(v)}</span>`).join(' ');
        const ancestryLines = ancAll.filter(([, v]) => v >= 0.00005)
          .map(([k, v]) => S.linCommon(S.lin(+k)) + ' ' + ancPct(v));
        if (ancAll.some(([k]) => S.lin(+k).ancestryReference))
          ancestryLines.push(T('Opening archaic ancestry shares are regional estimates.'));
        const anTip = esc(ancestryLines.join('\n'));
        return `<tr data-id="${d.id}" class="${d.id === me ? 'me' : ''}"><td class="nm go"${d.sci && d.sci !== d.name ? ` title="${esc(d.sci)}"` : ''}><span class="sw" style="background:${S.demeColor(d)}"></span> ${esc(d.name)}${d.historicalAncestry ? `<div class="small">${historicalOrigin(d)}</div>` : ''}</td><td class="nm">${esc(S.linName(L))}</td><td>${fmtPop(d.total)}</td><td>${Math.round(d.traits.brain)}</td><td>${Math.round(d.traits.body)}</td><td title="${esc(Bio.buildName(Bio.build(d.traits)))}">${Math.round(d.traits.stature)}</td><td>${pct(d.traits.cold)}</td><td>${pct(d.traits.fur)}</td><td>${pct(d.traits.language)}</td><td>${Bio.bandSize(d.traits.sociality)}</td><td>${d.traits.childhood.toFixed(1)}</td><td>${d.traits.dimorph.toFixed(2)}</td><td>${pct(d.traits.aggression)}</td><td title="${S.SOCIAL[d.social].n}">${S.SOCIAL[d.social].ic}</td><td>${d.techs.size}</td><td title="${anTip}">${an}</td><td><button data-f="${d.id}">◎</button> ${d.id === me ? '' : `<button data-t="${d.id}">${T('Track')}</button>`}</td></tr>`;
      }).join('') + '</table>';
    $('popTable').querySelectorAll('th[data-c]').forEach(th => th.onclick = () => { const c = +th.dataset.c; ui.popSort = { c, dir: ui.popSort.c === c ? -ui.popSort.dir : c < 2 || c === 13 ? 1 : -1 }; lastTable = 0; popTable(); });
    $('popTable').querySelectorAll('button[data-f]').forEach(b => b.onclick = () => { const d = S.deme(+b.dataset.f); Render.flyTo(d.lat, d.lon); });
    $('popTable').querySelectorAll('tr[data-id] td.go').forEach(td => td.onclick = () => { const d = S.deme(+td.parentNode.dataset.id); if (d && d.alive) Render.flyTo(d.lat, d.lon); }); /* click a name: the map flies there */
    $('popTable').querySelectorAll('button[data-t]').forEach(b => b.onclick = () => { const d = S.deme(+b.dataset.t); if (!d) return; S.track(d.id); Render.flyTo(d.lat, d.lon); });
    $('popTable').querySelectorAll('tr[data-id]').forEach(r => { r.onmouseenter = () => ui.highlight = +r.dataset.id; r.onmouseleave = () => ui.highlight = null; });
  }
  const pct = v => Math.round(v * 100);
  /* where d stands with neighbour x, read off the same terms the sim uses (Sim.step competition, warPressure, strength):
     war risk each way, niche overlap, how hard each side's people press on the other's food (per head, in food units:
     max(0, overlap + alpha − 1) × daily need), military strength and how much of d lives on land x also holds */
  function standing(d, x) {
    const same = (d.clade || 'homo') === (x.clade || 'homo');
    const ov = S.nicheOverlap(d, x);
    const DREF = Bio.DEMAND_REF || 2863, need = y => (y.demand ? y.demand.total : DREF) / DREF;
    const press = (a, b) => (same ? 1 : 0.5) * need(a) * Math.max(0, ov + S.alpha(a, b) - 1); // a's people on b's food
    const onYou = press(x, d), onThem = press(d, x);
    const wy = S.warPressure(d, x).p, wt = S.warPressure(x, d).p, war = S.atWar(d, x);
    const sy = S.strength(d), sx = S.strength(x);
    let shared = 0;
    if (d.total > 0 && d.dens && x.dens) { const li = W.landIdx; for (let q = 0; q < li.length; q++) { const c = li[q]; if (d.dens[c] > 0 && x.dens[c] > 0.5) shared += d.dens[c]; } shared /= d.total; }
    /* pressure ratio: >1 means each of their people takes more of your food than each of yours takes of theirs; with 0 on
       both sides the two do not compete at all */
    const ratio = onThem > 0.01 ? onYou / onThem : onYou > 0.01 ? Infinity : 1;
    const bad = ratio > 1.15, good = ratio < 0.87, none = onYou < 0.01 && onThem < 0.01;
    const cls = (b, g) => b ? 'down' : g ? 'up' : '';
    const pressure = none ? T('None') : !isFinite(ratio) ? T('Them only') : Math.abs(ratio - 1) < 0.05 ? T('Even')
      : ratio >= 1 ? T('Them ×{n}', { n: ratio.toFixed(1) }) : T('You ×{n}', { n: (1 / ratio).toFixed(1) });
    const pair = (yours, theirs) => yours + ' / ' + theirs;
    const metric = (id, label, value, tone, tip) =>
      '<span class="stMetric ' + tone + '" tabindex="0" aria-label="' + esc(label + ': ' + value + '. ' + tip).replace(/"/g, '&quot;') +
      '" data-tip="' + esc(tip).replace(/"/g, '&quot;') + '">' +
      '<span class="stMetricHead"><span aria-hidden="true" data-icon="neighbour-' + id + '"></span>' + esc(label) + '</span>' +
      '<b>' + esc(value) + '</b></span>';
    const html = '<div class="stStats">' +
      metric('war-risk', T('War risk'), pair(pct(wy) + '%', pct(wt) + '%'), cls(wt > wy + 0.05 || wt > 0.3, false), T('Chance per century that a war breaks out: started by you, and started by them. Their side counts their temperament, strength advantage over you and stance towards you.')) +
      metric('overlap', T('Overlap'), pct(ov) + '%', cls(ov >= 0.85 && shared > 0.2, ov < (S.NICHE_LOW || 0.6)), T('Niche overlap with them: how far you eat the same foods in the same country. Competition for food scales with it.')) +
      metric('pressure', T('Pressure'), pressure, cls(bad && shared > 0.05, good), T('Where you share land, each of their people takes {a} of a person\'s food from yours, and each of yours takes {b} from theirs (niche overlap plus interference: aggression, dimorphism, size per food, destinies, walls, war and stances). The side that presses harder slowly squeezes the other out.', { a: onYou.toFixed(2), b: onThem.toFixed(2) })) +
      metric('strength', T('Strength'), pair(sy.toFixed(1), sx.toFixed(1)), cls(sx > sy * 1.1, sy > sx * 1.1), T('Military strength: yours against theirs.')) +
      metric('shared-land', T('Shared land'), pct(shared) + '%', cls(bad && shared > 0.2, false), T('Share of your people living in places they also hold: where the competition happens.')) + '</div>';
    return { html, war, sig: [pct(wy), pct(wt), pct(ov), onYou.toFixed(2), onThem.toFixed(2), pressure, sy.toFixed(1), sx.toFixed(1), pct(shared), war].join('|') };
  }
  // stance towards a neighbour: what it is now, and four priced pushes (Sim.stancePush)
  const stanceKinds = () => [['v', 1, 'provoke', T('Provoke')], ['v', -1, 'calm', T('Calm')], ['m', 1, 'mix', T('Mix')], ['m', -1, 'avoid', T('Avoid')]];
  const stanceRowData = (d, x, nbs) => ({ x, c: stanceKinds().map(([k, dir]) => S.stanceCost(d, x, k, dir, nbs)), f: standing(d, x) });
  const stanceSig = (d, rows) => rows.map(r => r.x.id + ':' + r.x.name + ':' + r.x.lineage + ':' + Math.round(S.stV(r.x, d) * 100) + ':' + Math.round(S.stV(d, r.x) * 100) + ',' + Math.round(S.stM(d, r.x) * 100) + ',' + r.c.map(c => c.cost + (c.reason ? 'r' : '')).join('.') + ',' + r.f.sig).join(';');
  // one neighbour's row: d's standing with x and the pushes d can buy (locked: shown but not for sale, in another people's
  // panel). mine: the row sits in the bar over a people you are viewing, so it is headed by your own people
  function stanceRowHTML(d, { x, c, f }, locked, mine) {
    const KINDS = stanceKinds(), L = S.lin(x.lineage), v = S.stV(d, x), m = S.stM(d, x), theirs = S.stV(x, d), whys = [];
    const lvl = (v, up, down) => Math.abs(v) < 0.05 ? '' : `<span class="chip ${v > 0 ? 'up' : 'down'}">${v > 0 ? up : down} ${Math.round(Math.abs(v) * 100)}%</span>`;
    const btn = (i) => { const [k, dir, ic, nm] = KINDS[i], cc = c[i], why = cc.reason || (d.CP < cc.cost ? T('Needs {n} TP (you have {m}).', { n: cc.cost, m: pts(d.CP) }) : '');
      if (why) whys.push(nm + ': ' + why);
      const action = SEQ(DETAILS(nm, !cc.reason && cc.cost + ' TP'), why);
      const description = esc(action).replace(/"/g, '&quot;');
      return `<button data-sx="${x.id}" data-sk="${k}" data-sd="${dir}" aria-label="${description}" title="${description}" ${why || locked ? 'disabled' : ''}><span data-icon="neighbour-${ic}" aria-hidden="true"></span><span>${nm}</span><b>${cc.reason ? '—' : cc.cost}</b></button>`; };
    const btns = [0, 1, 2, 3].map(btn).join(''); /* disabled buttons cannot be hovered: the reasons go on the row */
    const tip = `<div class="h">${esc(x.name)}</div><div class="m">${T('Provoke and Calm move war risk, trade and how hard you compete for the same land; Mix and Avoid move interbreeding. Each push fades by half every {n} years.', { n: '3,000' })}</div>` + whys.map(w => whyNot(esc(w))).join('');
    const short = y => esc(y.name.replace(/\s+\([^()]+\)$/, '') || y.name);
    const head = mine ? `<span class="stN" title="${short(d)}">${T('Your people towards them')}</span><span class="small">${pts(d.CP)} TP</span><button type="button" class="vbFig" aria-expanded="${!!ui.vbMore}">${ui.vbMore ? '▾' : '▸'} ${T('Standing')}</button>`
      : `<button type="button" class="stN stView" data-view="${x.id}" title="${esc(T('View {name}', { name: x.name })).replace(/"/g, '&quot;')}">${short(x)}</button><span class="small">${esc(S.linName(L))}</span>`;
    const stances = `<div class="stStances">${lvl(v, T('hostile'), T('peaceful'))}${lvl(m, T('marriage ties'), T('avoidance'))}${lvl(theirs, T('they are hostile'), T('they seek peace'))}</div>`;
    // in the view bar the figures fold away, so the bar stays short and the viewed people's panel stays in sight
    if (mine) return `<div class="stRow" data-tip="${esc(tip).replace(/"/g, '&quot;')}"><div class="stHead"><span class="sw" style="background:${S.demeColor(d)}"></span>${head}${f.war ? '<span class="stWar">' + T('at war') + '</span>' : ''}</div>
        <div class="stBtns">${btns}</div><div class="vbMore"${ui.vbMore ? '' : ' hidden'}>${f.html}${stances}</div></div>`;
    return `<div class="stRow" data-tip="${esc(tip).replace(/"/g, '&quot;')}"><div class="stHead"><span class="sw" style="background:${S.demeColor(x)}"></span>${head}${f.war ? '<span class="stWar">' + T('at war') + '</span>' : ''}</div>
        ${f.html}${stances}
        <div class="stBtns">${btns}</div></div>`;
  }
  function stanceFocusTips(box) {
    box.onfocusin = e => {
      const metric = e.target.closest('.stMetric');
      if (metric) { const rect = metric.getBoundingClientRect(); showTip(rect.left, rect.bottom, metric.dataset.tip); }
    };
    box.onfocusout = e => { if (e.target.closest('.stMetric')) hideTip(); };
  }
  // Society → Neighbours: the shown people's neighbours. Another people's panel shows theirs locked; your own pushes towards
  // the people you view are in the bar over their panel (viewStance). A neighbour's name opens their panel.
  function stanceBox(d) {
    const box = $('stanceBox'); if (!box) return;
    const nbs = S.neighbours(d); // one scan of the map, shared by all 32 prices below
    const nb = nbs.map(n => n.d).filter(x => x.alive).sort((a, b) => b.total - a.total).slice(0, 8), view = S.viewId != null;
    const rows = nb.map(x => stanceRowData(d, x, nbs));
    const sig = d.id + '|' + Math.floor(d.CP) + '|' + (view ? 'v' : '') + stanceSig(d, rows);
    if (box.dataset.sig === sig) return; box.dataset.sig = sig;
    if (!nb.length) { box.innerHTML = '<div class="small">' + T('No neighbours within reach.') + '</div>'; return; }
    box.innerHTML = rows.map(r => stanceRowHTML(d, r, view, false)).join('');
    stanceFocusTips(box);
    box.querySelectorAll('button[data-view]').forEach(b => b.onclick = () => { const x = S.deme(+b.dataset.view); if (x) { inspect(x.id); Render.flyTo(x.lat, x.lon); } });
    box.querySelectorAll('button[data-sx]').forEach(b => b.onclick = () => { const dd = tracked(), x = S.deme(+b.dataset.sx); if (dd && S.viewId == null && S.stancePush(dd, x, b.dataset.sk, +b.dataset.sd)) { box.dataset.sig = ''; ui.relT = 0; updateTracked(dd); } });
  }
  // viewing another people: your own people's standing with them and the same four pushes, paid from your tradition points
  function viewStance(x) {
    const box = $('vbStance'); if (!box) return;
    const d = tracked();
    if (!d || !x || x.id === d.id || !x.alive) { if (box.dataset.sig !== '-') { box.dataset.sig = '-'; box.innerHTML = ''; } return; }
    const nbs = S.neighbours(d);
    if (!nbs.some(n => n.d === x)) {
      const sig = 'far:' + x.id + ':' + d.id;
      if (box.dataset.sig !== sig) { box.dataset.sig = sig; box.innerHTML = `<div class="small m">${T('Not a neighbour of your people: Provoke, Calm, Mix and Avoid need land that touches or overlaps theirs.')}</div>`; }
      return;
    }
    const row = stanceRowData(d, x, nbs), sig = d.id + '|' + Math.floor(d.CP) + '|' + stanceSig(d, [row]);
    if (box.dataset.sig === sig) return; box.dataset.sig = sig;
    box.innerHTML = stanceRowHTML(d, row, false, true);
    stanceFocusTips(box);
    { const fb = box.querySelector('.vbFig'); if (fb) fb.onclick = () => { ui.vbMore = !ui.vbMore; box.dataset.sig = ''; viewStance(x); }; }
    box.querySelectorAll('button[data-sx]').forEach(b => b.onclick = () => { const dd = tracked(), y = S.deme(+b.dataset.sx); if (dd && y && S.stancePush(dd, y, b.dataset.sk, +b.dataset.sd)) { window.GameAudio?.cueEffect('select'); box.dataset.sig = ''; ui.relT = 0; viewStance(y); } });
  }
  // a box of the Way of life pane, found whether or not that pane is on screen
  const culBox = id => (ui.culLife && ui.culLife.querySelector('#' + id)) || $(id);
  // long names shrink to fit the header, and wrap onto two lines only as a last resort
  function fitName() {
    const el = $('tName'); if (!el || !el.offsetWidth) return;
    el.style.fontSize = ''; el.classList.remove('wrap');
    let fs = parseFloat(getComputedStyle(el).fontSize);
    while (el.scrollWidth > el.clientWidth + 1 && fs > 14) { fs -= 1; el.style.fontSize = fs + 'px'; }
    if (el.scrollWidth > el.clientWidth + 1) el.classList.add('wrap');
  }

  // why an action is unavailable, as a tooltip line (shown on the row: disabled buttons cannot be hovered)
  const whyNot = r => r ? `<div class="why">⛔ ${r}</div>` : '';
  // a factor behind a pressure meter: direction, name and its size in percentage points; bigger effects are drawn stronger
  const fxChip = (v, label) => { const a = Math.abs(v), n = Math.round(a * 100); return `<span class="chip ${v > 0 ? 'up' : 'down'} w${a >= 0.08 ? 3 : a >= 0.03 ? 2 : 1}">${v > 0 ? '▲' : '▼'} ${label} <b>${v > 0 ? '+' : '−'}${n < 1 ? '&lt;1' : n}</b></span>`; };
  // new branches of your people (splits, highland ecotypes, hybrids) you may follow instead, for a while: a choice of viewpoint
  function branchBox(d) {
    let el = $('branchBox');
    if (!el) { el = document.createElement('div'); el.id = 'branchBox'; el.className = 'tips'; $('tips').after(el); }
    const offers = d.id === S.trackedId && S.branchOffers ? S.branchOffers(d) : [];
    // the cards are rebuilt only when the offers themselves change; head-count and time left are refreshed in place, so a click
    // is never lost to a rebuild while the game runs. The count leads the signature, so "no offers" never equals a cleared one.
    const left = o => DETAILS(fmtPop(o.d.total), T('{n} kyr left', { n: Math.ceil(o.left / 1000) }));
    const sig = offers.length + '|' + offers.map(o => o.d.id + ':' + o.d.name + ':' + o.why + ':' + (o.inv || []).join(',') + (o.big ? 'b' : '')).join('|');
    if (sig === el.dataset.sig) { el.querySelectorAll('.bleft').forEach((x, i) => { const tx = offers[i] && left(offers[i]); if (tx && x.textContent !== tx) x.textContent = tx; }); return; }
    el.dataset.sig = sig;
    el.style.display = offers.length ? '' : 'none';
    const WHY = { region: T('A new regional branch:'), isolate: T('An isolated branch:'), ecotype: T('A new ecotype:'), hybrid: T('A hybrid people:'), back: T('Your former people:') };
    const keyLine = o => SEQ(o.inv && o.inv.length ? T('carries your investment: {traits}', { traits: o.inv.map(k => (S.TRAITS[k] && S.TRAITS[k].n) || k).join(SEP) }) : '', o.big ? T('the larger part of your people') : '');
    el.innerHTML = offers.map(o => `<div class="branch${keyLine(o) ? ' key' : ''}" data-tip="${T('Your people have split. Follow either branch, taking your saved points and policies; the other goes on without you. The offer lasts {n} years, or until the branch merges or dies out.', { n: S.BRANCH_WINDOW.toLocaleString() })}${o.d.sci && o.d.sci !== o.d.name ? ' — ' + esc(o.d.sci) : ''}">🌿 ${WHY[o.why] || WHY.region} <b>${esc(o.d.name)}</b> <span class="m bleft">${left(o)}</span>${keyLine(o) ? `<div class="m">★ ${esc(keyLine(o))}</div>` : ''}
      <div><button data-br="${o.d.id}">${o.why === 'back' ? T('Return to them') : T('Follow this branch')}</button> <button data-fly="${o.d.id}" title="${T('Fly to')}">◎</button> <button data-x="${o.d.id}" title="${T('Dismiss')}">×</button></div></div>`).join('');
    el.querySelectorAll('button[data-br]').forEach(b => b.onclick = () => { if (S.followBranch(+b.dataset.br)) { const t = tracked(); if (t) Render.flyTo(t.lat, t.lon); ui.built = null; refreshTracked(); } });
    el.querySelectorAll('button[data-fly]').forEach(b => b.onclick = () => { const x = S.deme(+b.dataset.fly); if (x) Render.flyTo(x.lat, x.lon); });
    el.querySelectorAll('button[data-x]').forEach(b => b.onclick = () => { const t = tracked(); if (t && t.branches) { t.branches = t.branches.filter(x => x.id !== +b.dataset.x); el.dataset.sig = ''; branchBox(t); } });
  }
  // how close your people are to branching (Society tab): regional branch or highland ecotype, and how the policies move it
  function splitHTML(d, meter) {
    const so = S.splitOutlook(d);
    const sh = Math.round(so.share * 100);
    const tip = T('Your people split when at least {n}% of them live in a second macro-region, or a block of them lives in the high mountains. Dispersal makes branches bud off sooner; Openness holds them together longer. You can follow either branch.', { n: sh });
    const what = so.kind === 'ecotype' ? T('highland ecotype') : so.region != null ? T('branch in {region}', { region: W.REGIONS[so.region] }) : T('regional branch');
    const disp = so.parts.dispersal;
    return `<div class="relline" data-tip="${tip}"><span>🌿 ${T('Branching')}</span>${meter(so.p * 0.6, 'trade')}<span class="m">${so.reason ? '—' : Math.round(so.p * 100) + '%'}</span></div>
      <div class="chips"><span class="chip" data-tip="${T('Share of your people now living outside their main region, against the share needed for a regional branch.')}">${T('{a}% abroad of {b}% needed', { a: Math.round((so.regionShare || 0) * 100), b: sh })}</span>${Math.abs(disp) >= 0.02 ? `<span class="chip ${disp > 0 ? 'up' : 'down'}" data-tip="${T('Dispersal and Openness policies set how readily your people branch.')}">${disp > 0 ? '▲' : '▼'} ${T('dispersal & openness')}</span>` : ''}</div>
      <div class="small">${so.reason ? T('Not yet: {reason}.', { reason: esc(so.reason) }) : so.p >= 1 ? T('A split is due: {what}.', { what: esc(what) }) : T('Nearest split: {what} ({n}% of the way).', { what: esc(what), n: Math.round(so.p * 100) })}</div>`;
  }
  // niche overlap with the neighbour your people share most land with (Society tab, Relations)
  function nicheHTML(d, meter) {
    const nb = d.nicheNb, x = nb && S.deme(nb.id);
    if (!x || !x.alive) return '';
    const ov = nb.ov, low = S.NICHE_LOW || 0.6;
    const desc = ov < low ? T('different ways of life: you share land but compete little (niche partitioning), and you do not merge')
      : ov < 0.85 ? T('partly different foods or habitats: competition is eased') : T('the same foods on the same land: full competition');
    return `<div class="relline" data-tip="${T('How much your people and your closest neighbour eat the same foods in the same country (altitude, forest and coast use). Competition scales with it, so differently specialised groups can live side by side. Shift it through diet, altitude adaptation and new skills.')}"><span>🌿 ${T('Niche overlap')}</span>${meter(ov * 0.6, 'trade')}<span class="m">${Math.round(ov * 100)}%</span></div>
      <div class="small">${T('With {name}: {desc}.', { name: esc(x.name), desc })}</div>`;
  }
  // where natural selection is pulling a trait right now, and how fast: shows why a boost lasts or fades
  function selLine(d, k, def, O) {
    const p = S.selPull && Bio.rel(d, k) ? S.selPull(d, k, O) : null;
    if (!p) return '';
    const fv = x => fmtTrait(k, def, x);
    const v = d.traits[k], opt = fv(p.opt), r = Math.abs(p.rate), kyr = r > 1e-9 ? def.step / r : Infinity;
    const pace = kyr > 999 ? T('very slowly') : T('about one step per {n} kyr', { n: kyr < 10 ? kyr.toFixed(1) : Math.round(kyr) });
    let s;
    if (Math.abs(p.opt - v) < def.step * 0.5) s = T('Selection holds it near {opt} here.', { opt });
    else if (p.opt > v) s = T('Selection pulls it up towards {opt} here ({pace}).', { opt, pace });
    else if (p.slowLoss) s = T('Selection lets it slip towards {opt} here, but slowly ({pace}): it costs little to carry, so a boost lasts.', { opt, pace });
    else s = T('Selection pulls it down towards {opt} here ({pace}): a boost beyond that will fade.', { opt, pace });
    if (k === 'altitude') s += ' ' + T('{n}% of your people live above 2,500 m; highlanders who bud off as their own ecotype are pulled up.', { n: Math.round(p.highAlt * 100) });
    const hy = p.hold.years / 1000, hk = hy < 10 ? hy.toFixed(1) : Math.round(hy);
    const hold = [T('Firm hold: selection acts on this trait every day, so a boost fades within ~{n} kyr.', { n: hk }), T('Moderate hold: a boost fades over ~{n} kyr.', { n: hk }), T('Loose hold: excess costs little to carry, so a boost lingers for ~{n} kyr.', { n: hk })][p.hold.grade - 1];
    return `<div class="m">⚖ ${s}</div><div class="m">${hold}</div>` + flowLine(d, k, def, O, p);
  }
  // gene flow beside selection: incomers from neighbouring groups pull a trait towards their own mean (Sim.flowPull), and the
  // two together set where it is heading (Sim.traitForecast), so a boost that drains away is never unexplained
  function flowLine(d, k, def, O, p) {
    const f = S.flowPull ? S.flowPull(d, k) : null;
    if (!f || !(f.m >= 0.002)) return '';
    const fv = x => fmtTrait(k, def, x), v = d.traits[k], r = Math.abs(f.rate), kyr = r > 1e-9 ? def.step / r : Infinity;
    const pace = kyr > 999 ? T('very slowly') : T('about one step per {n} kyr', { n: kyr < 10 ? kyr.toFixed(1) : Math.round(kyr) });
    const pct = f.m * 100, share = pct >= 10 ? Math.round(pct) : pct >= 1 ? pct.toFixed(1) : pct.toFixed(2);
    const fa = { to: fv(f.to), pace, pct: share };
    let s = Math.abs(f.to - v) < def.step * 0.5 || kyr > 999 ? T('Gene flow from neighbours holds it near {to} (incomers bring {pct}% of your genes every 1,000 years).', fa)
      : f.to > v ? T('Gene flow from neighbours pulls it up towards {to} ({pace}): incomers bring {pct}% of your genes every 1,000 years.', fa)
      : T('Gene flow from neighbours pulls it down towards {to} ({pace}): incomers bring {pct}% of your genes every 1,000 years.', fa);
    const fc = S.traitForecast(d, k, 10000, O), sel10 = fc.sel ? fc.sel.rate * 10 : 0, fl10 = f.rate * 10, range = def.max - def.min;
    const chip = (x, label) => Math.abs(x) / range >= 0.004 ? eqChip(x, label, k, def) : '';
    const chips = chip(sel10, T('selection')) + chip(fl10, T('gene flow'));
    let h = `<div class="m">⇄ ${s}</div>`;
    if (chips) h += `<div class="m">${T('Per 10 kyr at today\'s pace:')}</div><div class="chips">${chips}</div>`;
    if (Math.abs(fc.v - v) >= def.step * 0.25) h += `<div class="m">${T('Together they take it to about {v} within 10 kyr (settling near {eq}).', { v: fv(fc.v), eq: fv(fc.eq) })}</div>`;
    if (Math.abs(fl10) >= def.step * 0.5 && d.id === S.trackedId) h += `<div class="m">${T('Lower Openness (Policies) to let fewer outsiders marry in: the pull weakens roughly in step with it, at the price of trade, borrowed skills and peace with neighbours.')}</div>`;
    return h;
  }
  // ---- what sets a trait's equilibrium and its ceiling: the tooltips on the white tick and on the hatching ----
  // The numbers come from the simulation (Sim.optimaWhy: every term of the optimum as selection computes it; Sim.traitCap:
  // the ceiling and what would lift it), so these never restate a rule that the model could contradict.
  const fmtTrait = (k, def, x) => k === 'dimorph' ? x.toFixed(2) + '×' : k === 'childhood' ? T('{n} yrs', { n: x.toFixed(1) }) : def.unit ? Math.round(x) + ' ' + def.unit : def.band ? T('{n} people', { n: Bio.bandSize(x) }) : Math.round(x * 100) + '%';
  // a value on the trait's own scale (group size stays on its 0–100 scale: head-counts do not add up)
  const fmtRaw = (k, def, x) => def.band ? Math.round(x * 100) + '%' : fmtTrait(k, def, x);
  // the size of a change: cc, kg, years, or percentage points for the 0–100% traits
  const fmtAmt = (k, def, v, pt) => { const a = Math.abs(v); return k === 'dimorph' ? a.toFixed(2) + '×' : k === 'childhood' ? T('{n} yrs', { n: a.toFixed(1) }) : def.unit ? (Math.round(a) || '&lt;1') + ' ' + def.unit : (Math.round(a * 100) || '&lt;1') + (pt ? '%' : ''); };
  const WHY_N = { 'e:uv': T('sunlight (UV)'), 'e:vitd': T('vitamin D in the diet'), 'e:insular': T('island life'), 'e:open': T('open country'), 'e:trop': T('tropical diseases'), 'e:pop': T('numbers'),
    'e:crowd': T('crowd diseases'), 'e:epi': T('epidemics'), 'e:contacts': T('contact with other lineages'), 'e:dz': T('diseases carried'), 'e:smallne': T('small population (drift)'), 'e:game': T('game animals'),
    'e:coast': T('coast'), 'e:forest': T('forest'), 'e:network': T('size of the network'), 'x:langsoc': T('language in large groups'), 'x:birth': T('big-headed newborns'), 'x:hotopen': T('hot open country'),
    'x:pack': T('hunting with dogs on open land'), 'x:canopy': T('forest nuts, fruit, honey and greens'), 'x:dusk': T('dusk foraging in heat or caves'),
    'x:forestpred': T('forest full of predators'), 'x:climb': T('life in the trees'), 'x:lean': T('fat reserves and lean seasons'), 'e:lean': T('lean dry seasons'), 'x:humid': T('hot, humid forest'), 'x:infbrain': T('fat babies for big brains'), nb: T('a competing neighbour'), skills: T('size of the toolkit'), 'x:culture': T('know-how to learn, many teachers, long childhood'), 'x:brainsel': T('selection for a bigger brain') };
  // the name of a driver, with its present value where it has one
  function whyLabel(d, src, bare) {
    const i = src.indexOf(':'), t = i < 0 ? src : src.slice(0, i), id = src.slice(i + 1);
    if (t === 't') return S.TECH[id] ? S.TECH[id].n : id;
    if (t === 'r') { const df = S.TRAITS[id]; return df ? df.n + (bare ? '' : ' ' + fmtTrait(id, df, d.traits[id])) : id; }
    if (t === 'a') { const A = S.ALLELES[id]; return A ? A.n + (bare ? '' : ' ' + Math.round((d.alleles[id] || 0) * 100) + '%') : id; }
    if (src === 'elves') return T('Elves');
    if (src === 'soc') return S.SOCIAL[d.social].n;
    if (src === 'kind') return T('{kind}: their own body plan and life history', { kind: T(ManyKinds.profile(d).label) });
    if (src === 'lin') return T('{lineage} tendency', { lineage: esc(S.linCommon(S.lin(d.lineage))) });
    if (src === 'e:temp') return T('mean temperature {n} °C', { n: d.env.meanT.toFixed(1) });
    if (src === 'e:lat') return T('latitude {n}°', { n: Math.round(d.env.absLat) });
    if (src === 'e:high') return T('{n}% living above 2,500 m', { n: Math.round((d.env.highAlt || 0) * 100) });
    return WHY_N[src] || src;
  }
  // a driver of an optimum, in the factor-chip style: its effect in the trait's own units, drawn stronger the larger it is against the trait's range
  const eqChip = (v, label, k, def) => { const a = Math.abs(v) / (def.max - def.min); return `<span class="chip ${v > 0 ? 'up' : 'down'} w${a >= 0.08 ? 3 : a >= 0.03 ? 2 : 1}">${v > 0 ? '▲' : '▼'} ${label} <b>${v > 0 ? '+' : '−'}${fmtAmt(k, def, v)}</b></span>`; };
  function eqTip(d, k, def, OW) {
    let h = `<div class="h">${T('{trait}: where selection pulls it', { trait: def.n })}</div>`;
    if (!Bio.rel(d, k)) return h + `<div class="m">${T('Latent: selection does not act on this trait until your people need it. It {why}.', { why: Bio.relWhy(d, k) || T('becomes relevant when conditions call for it') })}</div>`;
    h += selLine(d, k, def, OW.o);
    const parts = OW.why[k] || [], range = def.max - def.min, agg = {}; let base = 0, cut = 0, capped = false;
    for (const [src, v, lim] of parts) { if (src === 'base') base += v; else if (src === 'clamp') { cut += v; capped = lim === 'cap'; } else agg[src] = (agg[src] || 0) + v; }
    const chips = Object.entries(agg).filter(([, v]) => Math.abs(v) / range >= 0.004).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 8).map(([src, v]) => eqChip(v, whyLabel(d, src), k, def)).join('');
    if (chips || base) h += `<div class="m">${T('What sets it here:')}</div><div class="chips">${base ? `<span class="chip">${T('baseline {v}', { v: fmtRaw(k, def, base) })}</span>` : ''}${chips}</div>`;
    else h += `<div class="m">${T('Nothing here pulls on it.')}</div>`;
    if (Math.abs(cut) / range >= 0.004) h += `<div class="m">${capped ? T('The pull stops at the ceiling another trait sets ({lim}): see the hatching.', { lim: fmtRaw(k, def, OW.o[k]) }) : T('Selection alone takes it no further than {lim} here.', { lim: fmtRaw(k, def, OW.o[k]) })}</div>`;
    return h;
  }
  function capTip(d, k, def, C) {
    const v = d.traits[k], room = C.cap - v, pt = !def.unit && k !== 'dimorph' && k !== 'childhood';
    let h = `<div class="h">${T('Ceiling on {trait}: {cap}', { trait: def.n, cap: fmtRaw(k, def, C.cap) })}</div><div>${C.note || ''}</div>`;
    if (C.by.length) h += `<div class="m">${T('What sets it now:')}</div><div class="chips">${C.by.map(([src, , gives], i) => `<span class="chip${i ? ' up' : ''}">${whyLabel(d, src)} → <b>${i ? '+' : ''}${i ? fmtAmt(k, def, gives, pt) : fmtRaw(k, def, gives)}</b></span>`).join('')}</div>`;
    for (const [src, chg, gain] of C.more) { const df = src.startsWith('r:') && S.TRAITS[src.slice(2)];
      h += `<div class="m">▲ ${df ? T('One step of {what} ({chg}) would raise it by {gain}.', { what: df.n, chg: (chg > 0 ? '+' : '−') + fmtAmt(src.slice(2), df, chg, !df.unit && src !== 'r:childhood'), gain: fmtAmt(k, def, gain, pt) }) : T('{what} in all of your people would raise it by {gain}.', { what: whyLabel(d, src, true), gain: fmtAmt(k, def, gain, pt) })}</div>`; }
    if (!C.more.length && C.by.length) h += `<div class="m">${T('Nothing can raise it further.')}</div>`;
    h += `<div class="m">${room > def.step * 0.5 ? T('Now {v}: room for {room} more.', { v: fmtRaw(k, def, v), room: fmtAmt(k, def, room, pt) }) : T('Now {v}: at the ceiling.', { v: fmtRaw(k, def, v) })}</div>`;
    if (C.gate) h += `<div class="why">${T('Past {at} cc a bigger brain cannot be bought without fire or a meat diet (carnivory at 50%, now {c}%). Selection is not held by this.', { at: C.gate.at.toLocaleString(), c: Math.round(C.gate.carnivory * 100) })}</div>`;
    return h;
  }
  // points are shown rounded down, so a balance shown as 5.0 really affords a cost of 5 (4.96 is shown as 4.9, not 5.0)
  const pts = v => (Math.floor(v * 10 + 1e-6) / 10).toFixed(1);
  const needEP = (d, n) => d.EP < n ? T('Needs {n} EP (you have {m}).', { n: Math.ceil(n * 10 - 1e-6) / 10, m: pts(d.EP) }) : null;
  const needCP = (d, n) => d.CP < n ? T('Needs {n} TP (you have {m}).', { n: Math.ceil(n * 10 - 1e-6) / 10, m: pts(d.CP) }) : null;
  // ---------------- tooltip ----------------
  // keyed by the label as displayed (translated), so statTip() can look it up from the DOM text in any language
  const STAT_TIPS = {
    [T('Population')]: T('Number of people in this population across its whole range.'),
    [T('Effective size')]: T('Effective population size (Ne): the size of an idealised population that would lose genetic diversity at the same rate. Usually far below the census, because not everyone breeds and numbers swing. Small Ne means more drift and inbreeding.'),
    [T('Range')]: T('Area of land where this population lives at meaningful density.'),
    [T('Density')]: T('People per 100 km². Ethnographic foragers: roughly 1–40; early farmers far more.'),
    [T('Main habitat')]: T('The biome holding most of your people.'),
    [T('Mean temp.')]: T('Average annual temperature across your range, weighted by where people live.'),
    [T('Band size')]: T('Typical foraging group, set by sociality. Hunter-gatherer bands are usually 25–50 people within networks of a few hundred.'),
    [T('Genetic load')]: T('Share of fitness lost to harmful recessive mutations. It builds up in small, isolated or inbred populations and lowers growth; outsiders mask it and large populations slowly purge it.'),
    [T('Nearest lineage')]: T('The most closely related population outside your own lineage.'),
    [T('Split')]: T('Approximate time since your lineages diverged, from accumulated genetic distance.'),
    [T('Encephalization (EQ)')]: T('Brain size relative to what is expected for a primate of this body mass. Chimpanzees ≈ 2, H. erectus 3–4, modern humans 5–7.'),
    [T('Stature')]: T('Average adult height, estimated from body mass.'),
    [T('Female / Male')]: T('Average body mass of each sex, from body size and dimorphism.'),
    [T('Molar size')]: T('Big molars mean tough, raw food. Cooking, grinding and pottery let teeth shrink.'),
    [T('Gut length')]: T('Approximate length of the intestines, scaled from gut size relative to a primate of the same body mass (humans: about 60% of the primate expectation, some 7.5 m). Meat, cooking and grinding let the gut shrink, freeing energy for the brain (Aiello & Wheeler 1995). Plant specialists need long guts.'),
    [T('Activity')]: T('When your people are awake: diurnal (by day, like all living humans), crepuscular (dawn and dusk) or nocturnal. Set by the activity-cycle trait.'),
    [T('Birth interval')]: T('Years between births. Apes: 5–6. Foragers who share childcare (grandmothers, fathers, alloparents): about 3. Farming shortens it further. Longer intervals now slow growth.'),
    [T('Generation')]: T('Average age of parents at birth. Longer childhoods and lifespans lengthen it, which slows evolution per year.'),
    [T('Infant & child deaths')]: T('Share of children who die before adulthood. Ethnographic foragers: about 40% before age 15.'),
    [T('Maternal deaths / birth')]: T('Risk of a mother dying in childbirth, raised by big-brained babies and narrow pelvises (the obstetric dilemma).'),
    [T('First period (menarche)')]: T('Age at first menstruation. Later with long childhoods, poor diets and heavy parasite loads: ~16 in Hadza foragers, ~12.5 in well-fed industrial societies, earlier in H. erectus. A later start means fewer births and slower growth.'),
    [T('Parasite burden')]: T('Worms, malaria and other chronic infections. They divert energy from growth, delay menarche and so slow population growth.'),
    [T('Menopause')]: T('Women stop reproducing long before they die only if long post-reproductive lives (grandmothering) have evolved.'),
    [T('Births per woman')]: T('Expected births for a woman who reaches adulthood: the reproductive span divided by the birth interval, allowing for deaths along the way. Foragers: about 5–6.'),
    [T('Children reaching 15')]: T('Births per woman × the chance a child survives to 15. About 2 means a stable population.'),
    [T('Life expectancy at birth')]: T('Average lifespan, pulled down by child deaths. Foragers: ~30–35 years, though most who survive childhood live to 60+.'),
    [T('… at 15')]: T('Further years a 15-year-old can expect to live.'),
  };
  function statTip(el) {
    const a = el.firstElementChild, b = el.lastElementChild; if (!a || a === b) return null;
    const k = a.textContent.trim(), v = b.textContent.trim();
    const tipK = STAT_TIPS[k] || STAT_TIPS[T(k)]; // displayed (translated) label, or an English label from another panel
    return `<div class="h">${esc(k)}: ${esc(v)}</div>${tipK ? '<div class="m">' + tipK + '</div>' : ''}`;
  }
  document.addEventListener('mousemove', e => {
    const pv = e.target && e.target.closest ? e.target.closest('[data-pv]') : null;
    if (pv && !pv.disabled) { const ph = pvTip(pv); if (ph) { showTip(e.clientX, e.clientY, ph); ui.ownTip = true; return; } }
    if (ui.pvGhost) ui.pvGhost = null;
    const t = e.target && e.target.closest ? e.target.closest('[data-tip], .stats > div') : null;
    const html = t ? (t.dataset.tip || statTip(t)) : null;
    if (html) { showTip(e.clientX, e.clientY, html); ui.ownTip = true; }
    else if (ui.ownTip) { ui.ownTip = false; hideTip(); }
  });
  function showTip(x, y, html) {
    const t = $('tip');
    t.innerHTML = html; t.style.display = 'block';
    const w = t.offsetWidth, h = t.offsetHeight;
    t.style.left = Math.max(4, Math.min(innerWidth - w - 8, x + 14)) + 'px';
    t.style.top = Math.max(4, Math.min(innerHeight - h - 8, y + 14)) + 'px';
  }
  function hideTip() { $('tip').style.display = 'none'; }
  function layerTip(c, info) {
    const layer = ui.layer, d = info[0]?.d, tracked = S.deme(S.trackedId);
    const line = (label, value) => '<div class="map-readout">' + DETAILS('<b>' + esc(T(label)) + '</b>', esc(String(value))) + '</div>';
    const percent = v => Math.round(100 * v) + '%';
    const total = info.reduce((sum, row) => sum + row.n, 0);
    if (layer === 'settlement') {
      if (!tracked) return line('Settlement preferences', T('Choose a population first.'));
      const prefs = tracked.policy.destinations || {};
      const biome = prefs.biomes?.[W.biome[c]] ?? 1, region = prefs.regions?.[W.region[c]] ?? 1;
      const label = value => T(value === 0 ? 'Avoid' : value === 3 ? 'Favour' : 'Neutral');
      const weight = S.settlementPreference(prefs, c);
      return line(W.BIOMES[W.biome[c]].n, label(biome)) + line(W.REGIONS[W.region[c]], label(region))
        + line('Combined rule', weight === 0 && (biome === 3 || region === 3) ? T('Avoid takes priority') :
          weight > 1 ? T('{n}× settlement weight', { n: weight }) : label(weight));
    }
    if (layer === 'wild') {
      const species = Object.keys(Bio.WILDDOM).filter(k => S.mapsWild(k, c)).sort((a,b) => Bio.WILDDOM[a].ease - Bio.WILDDOM[b].ease);
      return line('Wild ancestors of domesticates', species.map(k => (k.startsWith('c:') ? Bio.CROPS : Bio.ANIMALS)[k.slice(2)].n).join(', ') || T('None here'));
    }
    if (layer === 'temp') return line('Mean annual temperature', W.T[c].toFixed(1) + ' °C');
    if (layer === 'karst') return line('Caves & karst', percent(W.karst[c]));
    if (layer === 'density') return line('People per km²', (total / W.area[c]).toLocaleString(undefined, { maximumFractionDigits: 3 }));
    if (layer === 'landuse') return line('Land use & overhunting', SEQ(Bio.LANDUSE[S.landUseAt(c)].n, T('game stock {n}%', { n: Math.round(S.gameStock[c] * 100) })));
    if (layer === 'contact') return line('Contact zones', S.contact[c] <= 0.05 ? T('No recent contact') : T(S.contactV[c] < 0.42 ? 'peaceful mixing' : S.contactV[c] < 0.6 ? 'tense' : 'violent'));
    if (layer === 'cap' || layer === 'limit') return tracked ? capTipHTML(tracked, c) : line('Habitability', T('Choose a population first.'));
    if (typeof Disease !== 'undefined' && Disease.isLayer(layer)) return line(Disease.LAYERS[layer], Disease.layerValue(layer, c, info[0]?.n > 2 ? d : null));
    if (!d) return ['life','tools','social','death','food','animal','anc','trait','pop'].includes(layer) ? line('Population', T('None here')) : '';
    if (layer === 'tools') return line('Tool cultures', Bio.TOOL_TIERS[Bio.toolTier(d)].n);
    if (layer === 'life') return line('Lifeways', Bio.LIFEWAYS[S.lifewayAt(d, c)].n);
    if (layer === 'social') return line('Social systems', S.SOCIAL[d.social].n);
    if (layer === 'food' || layer === 'animal') {
      const food = Render.foodAt(d, c);
      return layer === 'food' ? line('Main food source', food.top.n) : line('Share of calories from animal foods', percent(food.animal));
    }
    if (layer === 'death') {
      const { causes } = S.mortality(d, c), i = causes.indexOf(Math.max(...causes));
      return line('Main cause of death', Bio.DEATHS[i].n + ' (' + percent(causes[i]) + ')');
    }
    const mean = get => info.reduce((sum, row) => sum + row.n * get(row.d), 0) / total;
    if (layer === 'anc') {
      const a = ancPick(), item = a.frame ? S.frameItem(a.frame, a.key) : S.lin(a.key);
      return line(item ? (a.frame ? S.frameName(item) : S.linCommon(item)) : 'Ancestry', percent(mean(p => S.ancShare(p, a.frame, ui.ancKind, a.key))));
    }
    if (layer === 'trait') {
      const k = ui.traitKey || 'brain';
      if (k.startsWith('a:')) return line(S.ALLELES[k.slice(2)].n, percent(mean(p => p.alleles[k.slice(2)] || 0)));
      const def = S.TRAITS[k], v = mean(p => p.traits[k]);
      return line(def.n, def.unit ? v.toFixed(1) + ' ' + def.unit : percent(v));
    }
    return '';
  }
  function cellTip(x, y, c, lat, lon) {
    const land = W.land[c];
    if (!land && S.mode.manyKinds) { const pods=S.cellInfo(c); return showTip(x,y,'<div class="h">'+esc(T(KindOcean.info(W,c)))+'</div>'+pods.map(({d,n})=>'<div>'+DETAILS(esc(d.name),fmtPop(n))+'</div>').join('')); }
    const bi = W.BIOMES[W.biome[c]].n;
    let h = `<div class="h">${land ? bi : T('Sea')} <span class="m">${lat.toFixed(1)}°, ${lon.toFixed(1)}°</span></div>`;
    if (S.scenario==='1950') {
      const region=HistoryStarts.START['1950'].regionLabelAt(lat,lon);
      if (region) h += '<div>'+esc(T(region))+'</div>';
    }
    h += `<div class="m">${DETAILS(W.REGIONS[W.region[c]], land && [Math.round(W.elev[c]) + ' m', W.T[c].toFixed(1) + ' °C', T('moisture {n}%', { n: Math.round(W.M[c] * 100) })])}</div>`;
    const info = S.cellInfo(c);
    if (land) h += layerTip(c, info);
    if (land && ui.layer === 'settlement' && !ui.exp) return showTip(x, y, h);
    for (const { d, n } of info.slice(0, 4)) {
      const L = S.lin(d.lineage);
      h += `<div class="r"><span class="sw" style="background:${S.demeColor(d)}"></span>${esc(d.name)} <span class="m">${T('{n} people', { n: Math.round(n).toLocaleString() })}</span></div>`;
    }
    if (info.length) { const d0 = info[0].d; h += `<div class="m">${SEQ(Bio.LIFEWAYS[S.lifewayAt(d0, c)].n, Bio.TOOL_TIERS[Bio.toolTier(d0)].n, S.SOCIAL[d0.social].ic + ' ' + S.SOCIAL[d0.social].n)}</div>`; }
    const fd = S.deme(S.trackedId) || (info[0] && info[0].d);
    if (land) { const lu = S.landUseAt(c); const gs = S.gameStock[c]; if (lu || gs < 0.85) h += `<div class="m">${SEQ(lu ? Bio.LANDUSE[lu].n : '', T('game stock {n}%', { n: Math.round(gs * 100) }))}</div>`; }
    if (info.length) { const mo = S.mortality(info[0].d, c); let bi2 = 0; mo.causes.forEach((v, i) => { if (v > mo.causes[bi2]) bi2 = i; }); h += `<div class="m">${T('Deaths here: mostly {cause} ({n}%), child mortality {child}%', { cause: Bio.DEATHS[bi2].n.toLowerCase(), n: Math.round(mo.causes[bi2] * 100), child: Math.round(mo.infant * 100) })}</div>`; }
    if (land && fd) {
      const rep2 = S.foodReport(fd, c);
      if (rep2) {
        // most-used first (diet share); untouched foods fall back to what the land offers
        const rows = rep2.filter(r => r.abund > 0.02).sort((a, b) => b.share - a.share || b.kcalh * Math.min(1, b.abund) - a.kcalh * Math.min(1, a.abund)).slice(0, 7);
        const ruled = typeof States !== 'undefined' && States.fields && States.fields.own && States.fields.own[c]; // a state's land: the realm lines lead, food shrinks to one line
        const used = rows.filter(r => r.share >= 0.005).slice(0, 3);
        if (ruled) { if (used.length) h += `<div class="m">${T('Main foods of {name}: {list}', { name: esc(fd.name.split(' ').slice(-2).join(' ')), list: SEQ(used.map(r => `${r.F.ic} ${r.F.n} ${Math.round(r.share * 100)}%`)) })}</div>`; }
        else h += `<table><tr><td></td><td class="m">${T('food here for {name}', { name: esc(fd.name.split(' ').slice(-2).join(' ')) })}</td><td class="r">${T('kcal/h')}</td><td class="r">${T('diet')}</td></tr>${rows.map(r => `<tr><td>${r.F.ic}</td><td>${r.F.n}</td><td class="r">${r.kcalh.toLocaleString()}</td><td class="r">${Math.round(r.share * 100)}%</td></tr>`).join('')}</table>`;
      }
    }
    if (land && ui.layer !== 'cap' && ui.layer !== 'limit') { const pd = shown() || fd; if (pd) { try { h += capTipHTML(pd, c); } catch (e) { /* explanation is optional */ } } }
    if (S.contact[c] > 0.05) { const v = S.contactV[c]; h += `<div style="margin-top:3px">⚔ ${T('Contact zone:')} <b style="color:${v < 0.42 ? '#3dffc5' : v < 0.6 ? '#e8e04f' : '#ff5b5b'}">${v < 0.42 ? T('peaceful mixing') : v < 0.6 ? T('tense') : T('violent')}</b> <span class="m">(${Math.round(v * 100)}%)</span></div>`; }
    const sites = SITES.filter(s => Math.abs(s.lat - lat) < 1.2 && Math.abs(s.lon - lon) < 1.2 && S.t <= s.t);
    for (const s of sites) h += `<div style="margin-top:4px"><b>${esc(s.n)}</b> <span class="m">${fmtShort(s.t)}</span><br><span class="m">${esc(s.d)}</span></div>`;
    if (!S.trackedId && info.length) h += '<div class="m" style="margin-top:4px;color:#e8a33d">' + T('Click to guide this population') + '</div>';
    showTip(x, y, h);
  }

  // ---------------- legibility: what limits capacity, purchase previews, thresholds, lineage outlook ----------------
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
  const fmtK = v => v <= 0 ? '0' : v < 0.001 ? '<0.001' : v < 0.1 ? v.toPrecision(1) : v < 10 ? v.toFixed(v < 1 ? 2 : 1) : String(Math.round(v));
  const cut = f => Math.min(99, Math.round((1 - f) * 100)) || 1; // % lost to a factor
  const LIM_HINT = {
    cold: T('Cold tolerance, fur, fat, fire, clothing and shelters lower your cold limit.'),
    altitude: T('Altitude adaptation (or the EPAS1 gene from a highland people) lets you use the heights.'),
    heat: T('Endurance (sweat cooling), less fur and a smaller body help in the heat.'),
    disease: T('Tropical disease resistance, malaria-shield genes and medicine help.'),
    skin: T('Skin pigmentation suited to this sunlight helps; selection adjusts it over time.'),
    land: T('There is little food here for anyone: new foods (fishing, grinding, farming) help more than biology.'),
    forest: T('Rainforest foraging is skilled work: a bigger brain helps.'),
    unfamiliar: T('Local know-how comes with time spent living in this kind of country.'),
    open: T('Climbing anatomy and cave life cost you in open country; endurance helps.'),
  };
  function limTxt(r, x) {
    if (x.id === 'cold') return r.coldBy > 0.5 ? T('cold: {t} °C colder than your cold limit ({lim} °C), −{n}%', { t: r.coldBy.toFixed(0), lim: r.coldLimit.toFixed(0), n: cut(x.f) })
      : T('cold: close to your cold limit ({lim} °C), −{n}%', { lim: r.coldLimit.toFixed(0), n: cut(x.f) });
    return T('{what} −{n}%', { what: x.n, n: cut(x.f) });
  }
  function capTipHTML(d, c) {
    const r = S.capLimits ? S.capLimits(d, c) : null; if (!r) return '';
    const who = d.id === S.trackedId ? T('For your people') : T('For {name}', { name: esc(d.name) });
    let s = `<div class="caplim"><b>${who}:</b> ${T('capacity {k} per km²', { k: fmtK(r.perKm) })}`;
    if (r.barren) s += ' — ' + T('nothing to live on (ice or bare ground)');
    else if (r.top && r.top.f < 0.8) s += ' — ' + T('limited by {what}', { what: `<b>${limTxt(r, r.top)}</b>` });
    else s += ' — ' + T('no strong limit here');
    const rest = r.lim.slice(1).filter(x => x.f < 0.9).slice(0, 3).map(x => limTxt(r, x));
    if (rest.length) s += `<div class="m">${T('Also: {list}', { list: SEQ(rest) })}</div>`;
    if (!r.barren && r.top && r.top.f < 0.8 && LIM_HINT[r.top.id]) s += `<div class="m">↳ ${LIM_HINT[r.top.id]}</div>`;
    if (r.K > 0 && r.others > 1 && r.others / r.K > 0.15) s += `<div class="m">⚔ ${T('Other peoples here ({n} people) already use about {p}% of what this land could feed yours.', { n: fmtPop(r.others), p: Math.min(999, Math.round(r.others / r.K * 100)) })}</div>`;
    return s + '</div>';
  }
  // ---- purchase preview: what one step of a trait would do to capacity near the range, and whether selection keeps it ----
  const HAB = 0.002; // people per km²: "habitable" for the preview
  const PV = { subKey: '', sub: null, stride: 1, baseKey: '', base: null, memo: new Map() };
  function pvSubset(d) {
    const key = d.id + '|' + d.r0 + '|' + d.r1 + '|' + d.cells;
    if (PV.subKey === key) return PV.sub;
    const R = 6, GW = W.GW, GH = W.GH, mask = new Uint8Array(W.N);
    for (let q = W.rowStart[d.r0]; q < W.rowStart[d.r1 + 1]; q++) {
      const c = W.landIdx[q]; if (d.dens[c] <= 2) continue;
      const y = (c / GW) | 0, x = c - y * GW;
      for (let yy = Math.max(0, y - R); yy <= Math.min(GH - 1, y + R); yy++) for (let dx = -R; dx <= R; dx++) mask[yy * GW + (x + dx + GW) % GW] = 1;
    }
    const all = [], y0 = Math.max(0, d.r0 - R), y1 = Math.min(GH - 1, d.r1 + R);
    for (let q = W.rowStart[y0]; q < W.rowStart[y1 + 1]; q++) { const c = W.landIdx[q]; if (mask[c]) all.push(c); }
    const stride = Math.max(1, Math.ceil(all.length / 1200));
    PV.sub = Int32Array.from(all.filter((c, i) => i % stride === 0)); PV.stride = stride; PV.subKey = key; PV.baseKey = '';
    return PV.sub;
  }
  function traitSig(d) { let s = ''; for (const k of S.TRAIT_KEYS) s += Math.round(d.traits[k] * 1000) + ','; return s; }
  function pvCompute(d, k, dir) {
    const def = S.TRAITS[k], v0 = d.traits[k], v1 = clamp(v0 + def.step * dir, def.min, def.max);
    if (Math.abs(v1 - v0) < 1e-9) return null;
    const sub = pvSubset(d), bk = d.id + '|' + PV.subKey + '|' + traitSig(d) + '|' + S.t;
    if (PV.baseKey !== bk) { const K = S.capacityAt(d, sub); PV.base = Float32Array.from(sub, c => K[c]); PV.baseKey = bk; }
    const dem = d.demand; let after, sp;
    try { d.traits[k] = v1; const K = S.capacityAt(d, sub); after = Float32Array.from(sub, c => K[c]); sp = S.selPull && Bio.rel(d, k) ? S.selPull(d, k) : null; }
    finally { d.traits[k] = v0; d.demand = dem; }
    let b = 0, a = 0; const open = [], lost = [];
    for (let i = 0; i < sub.length; i++) {
      const c = sub[i], A0 = W.area[c]; b += PV.base[i]; a += after[i];
      const h0 = PV.base[i] / A0 >= HAB, h1 = after[i] / A0 >= HAB;
      if (h1 && !h0) open.push(c); else if (h0 && !h1) lost.push(c);
    }
    return { k, dir, v1, b: b * PV.stride, a: a * PV.stride, open, lost, stride: PV.stride, sp };
  }
  function pvTip(btn) {
    const d = shown(); if (!d || !btn.dataset.pv) return null;
    const [k, ds] = btn.dataset.pv.split(':'), dir = +ds, def = S.TRAITS[k];
    const key = d.id + '|' + k + '|' + dir + '|' + Math.round(d.traits[k] * 1000) + '|' + S.t, now = performance.now();
    let m = PV.memo.get(d.id + '|' + k + '|' + dir);
    if (!m || (m.key !== key && now - m.at > 1500)) {
      let r = null; try { r = pvCompute(d, k, dir); } catch (e) { r = null; }
      m = { key, at: now, r }; PV.memo.set(d.id + '|' + k + '|' + dir, m);
    }
    const r = m.r; if (!r) return null;
    const fv = x => k === 'dimorph' ? x.toFixed(2) + '×' : k === 'childhood' ? T('{n} yrs', { n: x.toFixed(1) }) : def.unit ? Math.round(x) + ' ' + def.unit : def.band ? T('{n} people', { n: Bio.bandSize(x) }) : Math.round(x * 100) + '%';
    const dp = r.b > 0 ? (r.a - r.b) / r.b * 100 : 0, sgn = v => (v > 0 ? '+' : v < 0 ? '−' : '±') + Math.abs(v).toFixed(Math.abs(v) < 1 ? 1 : 0);
    let h = `<div class="h">${dir > 0 ? '▲' : '▼'} ${def.n} → ${fv(r.v1)} <span class="m">${T('{cost} EP', { cost: def.cost })}</span></div>`;
    h += Math.abs(dp) < 0.05 ? `<div>${T('No direct effect on carrying capacity in and around your range.')}</div>`
      : `<div>${T('Carrying capacity in and around your range: <b class="{cls}">{p}%</b> (≈ {n} people)', { cls: dp > 0 ? 'pvUp' : 'pvDn', p: sgn(dp), n: (r.a >= r.b ? '+' : '−') + fmtPop(Math.abs(r.a - r.b)) })}</div>`;
    const ap = n => r.stride > 1 ? '~' + n * r.stride : String(n);
    if (r.open.length) h += `<div>🟦 ${T('{n} cells nearby become habitable (cyan on the map)', { n: ap(r.open.length) })}</div>`;
    if (r.lost.length) h += `<div>🟥 ${T('{n} cells nearby become uninhabitable (red on the map)', { n: ap(r.lost.length) })}</div>`;
    const sp = r.sp;
    if (sp) {
      const gap = sp.opt - r.v1, rate = Math.abs(sp.rate), half = rate > 1e-12 ? 0.69 * Math.abs(gap) / rate : Infinity;
      const hk = half > 999 ? T('more than 1,000 kyr') : T('{n} kyr', { n: half < 10 ? half.toFixed(1) : Math.round(half) });
      if (dir * gap > def.step * 0.5) h += `<div class="pvUp">⚖ ${T('With selection here: it would keep moving this way on its own.')}</div>`;
      else if (Math.abs(gap) <= def.step * 0.5) h += `<div class="m">⚖ ${T('Selection here holds it about there.')}</div>`;
      else if (sp.slowLoss) h += `<div class="pvAm">⚖ ${T('Against selection here, but it fades slowly: half of the step is gone in ~{t}.', { t: hk })}</div>`;
      else h += `<div class="pvDn">⚖ ${T('Against selection here: half of the step fades in ~{t}.', { t: hk })}</div>`;
    }
    h += `<div class="m">${T('Capacity only: effects on culture, war, health and growth are not counted.')}</div>`;
    ui.pvGhost = { open: r.open, lost: r.lost, id: d.id };
    return h;
  }
  // ---- next thresholds: skills your people cannot learn yet, and what is missing ----
  const GATE_TRAITS = ['brain', 'language', 'cave'];
  function thresholds(d) {
    const out = [], ready = [];
    for (const Tc of S.TECHS) {
      if (Tc.dom || d.techs.level(Tc.id) >= 0.5) continue;
      const req = Tc.req(d);
      if (!req) { if (!S.techIdle(d, Tc.id)) ready.push(Tc); continue; }
      let thr = null;
      for (const k of GATE_TRAITS) {
        const def = S.TRAITS[k], v0 = d.traits[k];
        try { for (let s = 1; s <= 40; s++) { const v = v0 + s * def.step; if (v > def.max + 1e-9) break; d.traits[k] = v; const r2 = Tc.req(d); if (r2 !== req) { thr = { k, steps: s, v, next: r2 }; break; } } }
        finally { d.traits[k] = v0; }
        if (thr) break;
      }
      const pid = !thr ? ((S.TECH_PRE || {})[Tc.id] || []).concat((S.TECH_PRE_ANY || {})[Tc.id] || []).find(p => S.TECH[p] && !S.TECH[p].dom && d.techs.level(p) < 0.5) : null, preT = pid ? S.TECH[pid] : null;
      if (thr) thr.blk = S.traitReq(d, thr.k, 1);
      out.push({ Tc, req, thr, pre: preT || null, preReady: preT ? !preT.req(d) && !S.techIdle(d, preT.id) : false });
    }
    const score = x => x.thr ? x.thr.steps + (x.thr.next ? 6 : 0) + (x.thr.blk ? 12 : 0) : x.pre ? (x.preReady ? 8 : 20) : 30; // a trait step blocked by another trait (e.g. language capped by brain) is further away
    out.sort((a, b) => score(a) - score(b));
    return { list: out, ready };
  }
  function thresholdsHTML(d) {
    const { list, ready } = thresholds(d);
    const rows = list.slice(0, 8).map(x => {
      let s = `<div class="thr"><span class="ti">${skillIcon(x.Tc.id)}</span><b>${esc(x.Tc.n)}</b>: `;
      if (x.thr) {
        const def = S.TRAITS[x.thr.k], sp = S.selPull && Bio.rel(d, x.thr.k) ? S.selPull(d, x.thr.k) : null;
        let need = T('{req} — {n} steps of {trait} ({ep} EP)', { req: esc(x.req), trait: def.n.toLowerCase(), n: x.thr.steps, ep: x.thr.steps * def.cost });
        if (sp) { const g = (sp.opt - d.traits[x.thr.k]) / def.step; need = SEQ(need, g > 0.5 ? `<span class="pvUp">${T('selection pulls ▲')}</span>` : g < -0.5 ? `<span class="pvDn">${T('selection pulls ▼')}</span>` : `<span class="m">${T('selection holds it')}</span>`); }
        s += need;
        const blk = S.traitReq(d, x.thr.k, 1); if (blk) s += ` <span class="why">⛔ ${esc(blk)}</span>`;
        if (x.thr.next) s += ` <span class="m">${T('then: {req}', { req: esc(x.thr.next) })}</span>`;
      } else s += `<span class="m">${SEQ(T('needs {req}', { req: esc(x.req) }), x.pre && x.preReady ? T('{skill} can be learned now', { skill: esc(x.pre.n) }) : '')}</span>`;
      return s + '</div>';
    }).join('');
    const rd = SEQ(ready.slice().sort((a, b) => S.techCost(d, a.id) - S.techCost(d, b.id)).slice(0, 5).map(Tc => `${skillIcon(Tc.id)} ${esc(Tc.n)} <span class="m">${Math.round(S.techCost(d, Tc.id))} TP</span>`));
    return `<div class="lbl" data-tip="${T('Locked skills, nearest first, with what is missing. Trait thresholds show how many steps away each is and which way selection pulls that trait where your people live.')}">${T('Next thresholds')} ⓘ</div>`
      + (rd ? `<div class="small thrReady">✓ ${T('Ready to learn: {list}', { list: rd })}</div>` : '') + (rows || `<div class="small">${T('Nothing locked: every skill is open to your people.')}</div>`);
  }
  // ---- lineage outlook: share of the world's hominins, its trend, and the most threatening rival lineage ----
  const LH = { hist: new Map(), lastT: null, memo: null };
  function linSample() {
    if (LH.demes !== S.demes) { LH.hist.clear(); LH.lastT = null; LH.demes = S.demes; } // a new start or a loaded game
    if (LH.lastT === S.t) return;
    const gap = clamp(S.t * 0.002, 20, 2000);
    if (LH.lastT !== null && LH.lastT > S.t && LH.lastT - S.t < gap) return;
    if (LH.lastT !== null && LH.lastT < S.t) LH.hist.clear(); // time ran backwards: a loaded save
    LH.lastT = S.t;
    const by = new Map(); let tot = 0;
    for (const x of S.alive()) { by.set(x.lineage, (by.get(x.lineage) || 0) + x.total); tot += x.total; }
    if (!tot) return;
    for (const [L, v] of by) { let h = LH.hist.get(L); if (!h) LH.hist.set(L, h = []); h.push([S.t, v / tot]); if (h.length > 300) h.shift(); }
    for (const [L, h] of LH.hist) if (!by.has(L)) { h.push([S.t, 0]); if (h.length > 300) h.shift(); }
  }
  function linTrend(L, cur) { // cur: the share now (samples are taken every so often)
    const h = LH.hist.get(L); if (!h || h.length < 3) return null;
    const win = clamp(S.t * 0.05, 300, 50000);
    let then = h[0]; for (const e of h) { if (e[0] - S.t <= win) { then = e; break; } }
    let peak = cur; for (const e of h) if (e[0] - S.t <= win && e[1] > peak) peak = e[1];
    return { now: cur, then: then[1], span: then[0] - S.t, peak };
  }
  // Many Kinds: the kind a people's shares are counted within, in lower case (null for hominins, who keep the old wording)
  const kindOf = d => S.mode.manyKinds && d.clade && d.clade !== 'homo' ? T(ManyKinds.CLADES[d.clade].label).toLowerCase() : null;
  // Many Kinds: overlap is counted in the food eaten (hominin-equivalents) and, between kinds, in how far their niches overlap
  // (diet, body size, descent: Sim nicheOverlap), so a dense, tiny kind or a huge grazer is not everyone's main rival
  const foodW = x => S.mode.manyKinds && x.demand ? x.demand.total / Bio.DEMAND_REF : 1;
  function linOutlook(d) {
    const k = d.id + '|' + S.t; if (LH.memo && LH.memo.k === k) return LH.memo.v;
    const A = S.alive(); let tot = 0, mine = 0;
    const my = new Float32Array(W.N), kt = new Map(); // kt: living numbers of each kind (Many Kinds: shares are of one's own kind)
    for (const x of A) { kt.set(x.clade, (kt.get(x.clade) || 0) + x.total); if (S.sameClade(x, d)) tot += x.total; if (x.lineage !== d.lineage) continue; mine += x.total; for (let q = W.rowStart[x.r0]; q < W.rowStart[x.r1 + 1]; q++) { const c = W.landIdx[q]; my[c] += x.dens[c] * foodW(x); } }
    const ov = new Map(), lt = new Map();
    for (const x of A) {
      lt.set(x.lineage, (lt.get(x.lineage) || 0) + x.total);
      if (x.lineage === d.lineage) continue;
      const wx = foodW(x); let s = 0; for (let q = W.rowStart[x.r0]; q < W.rowStart[x.r1 + 1]; q++) { const c = W.landIdx[q], v = x.dens[c] * wx; if (v > 0 && my[c] > 0) s += v < my[c] ? v : my[c]; }
      if (s > 0) ov.set(x.lineage, (ov.get(x.lineage) || 0) + s * (1 + 0.5 * (x.traits.aggression || 0)) * (S.mode.manyKinds && !S.sameClade(d, x) ? S.nicheOverlap(d, x) : 1));
    }
    let rival = null, rv = 0; for (const [L, v] of ov) if (v > rv) { rv = v; rival = L; }
    if (rival === null) { const o = S.relationsOutlook ? S.relationsOutlook(d) : null; if (o && o.wx && o.wx.lineage !== d.lineage) rival = o.wx.lineage; }
    const rk = rival !== null && S.lin(rival) ? kt.get(S.lin(rival).clade || 'homo') || 0 : 0;
    const share = tot ? mine / tot : 0, rivalShare = rk ? (lt.get(rival) || 0) / rk : 0;
    const v = { share, tot, mine, tr: linTrend(d.lineage, share), rival, rivalShare, rivalTr: rival !== null ? linTrend(rival, rivalShare) : null, overlap: rv };
    LH.memo = { k, v };
    return v;
  }
  const trendTxt = tr => {
    if (!tr || tr.span <= 0 || tr.then <= 0) return '';
    const r = tr.now / tr.then;
    return r > 1.15 ? `<span class="pvUp">▲ ${T('growing')}</span>` : r < 0.87 ? `<span class="pvDn">▼ ${T('shrinking')}</span>` : `<span class="m">${T('steady')}</span>`;
  };
  function linOutHTML(d) {
    const o = linOutlook(d), L = S.lin(d.lineage); if (!L) return '';
    const kin = kindOf(d);
    let s = `<div data-tip="${kin ? T('Your whole lineage as a share of all living {kind}, and its recent trend. The rival is the lineage that shares the most land and people with yours.', { kind: kin }) : T('Your whole lineage as a share of all living hominins, and its recent trend. The rival is the lineage that shares the most land and people with yours.')}"><span class="sw" style="background:${L.color}"></span> ${kin ? T('{lin}: {p} of all {kind}', { lin: esc(S.linCommon(L)), p: pctS(o.share), kind: kin }) : T('{lin}: {p} of all hominins', { lin: esc(S.linCommon(L)), p: pctS(o.share) })} ${trendTxt(o.tr)}`;
    if (o.tr && o.tr.span > 0 && o.tr.then > 0 && Math.abs(o.tr.now / o.tr.then - 1) > 0.13) s += ` <span class="m">${T('(was {p} {t} ago)', { p: pctS(o.tr.then), t: fmtSpan(o.tr.span) })}</span>`;
    s += '</div>';
    if (o.rival !== null && S.lin(o.rival)) { const R = S.lin(o.rival); s += `<div class="m">${SEQ(T(S.mode.manyKinds && (R.clade || 'homo') !== (d.clade || 'homo') ? 'Main rival: {lin}, {p} of their kind' : 'Main rival: {lin}, {p} of hominins', { lin: `<span style="color:${R.color}">${esc(S.linCommon(R))}</span>`, p: pctS(o.rivalShare) }) + ' ' + trendTxt(o.rivalTr), o.overlap > 0 && T('sharing land with you'))}</div>`; }
    return s;
  }
  // ---- corridor hints for the advisor ----
  function corridorTips(d) {
    if (!S.corridors) return [];
    // each cue is { id, t }: the id is what a dismissal remembers, so it must not change with the numbers in the text
    const out = [], add = (id, t) => out.push({ id, t }), kyr = c => Math.round(c.H / 1000);
    for (const c of S.corridors(d)) {
      if (c.kind === 'green') {
        if (c.closing) add('green:closing', T('The Sahara and Arabia turn to desert again within ~{n} kyr, closing the green corridors.', { n: kyr(c) }));
        else if (c.open) add('green:open', T('Green Sahara: a corridor is open {to}.', { to: c.to }));
        else if (c.opening) add('green:opening', T('The Sahara and Arabia turn green within ~{n} kyr, opening a corridor {to}.', { n: kyr(c), to: c.to }));
      } else {
        if (c.closing) add('bridge:closing:' + c.n, T('Rising seas drown the {bridge} land bridge to {to} within ~{n} kyr.', { bridge: c.n, n: kyr(c), to: c.to }));
        else if (c.open) add('bridge:open:' + c.n, T('The {bridge} land bridge to {to} is open.', { bridge: c.n, to: c.to }));
        else if (c.opening) add('bridge:opening:' + c.n, T('Falling seas open the {bridge} land bridge to {to} within ~{n} kyr.', { bridge: c.n, to: c.to, n: kyr(c) }));
      }
    }
    return out;
  }

  // ---------------- modals ----------------
  function modal(html, actions) {
    $('modalCard').innerHTML = html + '<div class="acts"></div>';
    const acts = $('modalCard').querySelector('.acts');
    for (const a of actions) {
      const b = document.createElement('button'); b.textContent = a.label; if (a.pri) b.className = 'pri';
      b.onclick = () => { $('modal').classList.remove('show'); a.fn && a.fn(); };
      acts.appendChild(b);
    }
    $('modal').classList.add('show');
  }
  // fromMenu: chosen via "New game…", so every start (including 1 Ma) fully restarts
  function intro(fromMenu) {
    setSpeed(0);
    modal(`<h2>${T('Hominins')}</h2>
      <div class="starts"><div>${T('<b>2 Ma</b> — early Homo erectus and the smaller-brained H. habilis in East Africa, beside the big-jawed, plant-eating robust australopiths (Paranthropus). Take the first steps out of Africa, or keep the old ways alive.')}</div><div>${T('<b>1 Ma</b> — Homo erectus from southern Africa to Java. Pick one branch of a species spread across the Old World.')}</div><div>${T('<b>400 ka</b> — Neanderthals, Denisovans, stem sapiens, the last erectus, hobbits and H. naledi. A crowded world: who will still be here at the end?')}</div></div>`,
      [{ label: T('Start 2 Ma'), fn: () => restart('2ma') }, { label: T('Start 400 ka'), fn: () => restart('400ka') }, { label: T('Start 1 Ma'), pri: true, fn: () => fromMenu === true ? restart('1ma') : setSpeed(0) }]);
  }
  function restart(scn, mode) {
    S.init(scn, mode);
    window.GameAudio?.resetContext();
    ui.toastSeen = null; ui.built = null; ui.pickSig = null; ui.ancKey = null; ui.ancPicked = false; ui.ancSig = null; $('events').innerHTML = ''; rebuildEvents(); fillAncLin(); refreshTracked(); drawBottom(true);
    if (window.Render && Render.onRestart) Render.onRestart();
    const L0 = S.alive()[0]; if (L0 && window.Render) Render.flyTo(L0.lat, L0.lon);
    setSpeed(0); // a new game starts paused: look around, then press Space
  }
  function onTrackedDied(d) {
    const L = S.lin(d.lineage);
    const sib = S.alive().filter(x => x.lineage === d.lineage).sort((a, b) => b.total - a.total)[0];
    if (sib) {
      S.log('genetic', T('Your group {name} has died out. Guidance passes to {sib}, the largest surviving group of your lineage.', { name: d.name, sib: sib.name }), sib.lat, sib.lon, true);
      S.track(sib.id);
      return;
    }
    setSpeed(0);
    S.trackedId = null; ui.built = null; ui.endLin = L.id; refreshTracked();
    modal(EndScreen.extinct(L), [{ label: T('Choose'), pri: true, fn: () => setSpeed(2) }]);
  }
  function showEnd() {
    setSpeed(0);
    const { res, tot } = S.globalAncestry();
    const anc = Object.entries(res).filter(([k, v]) => v > 0.0001).sort((a, b) => b[1] - a[1]);
    const living = S.lineages.filter(L => L.died === null);
    const extinct = S.lineages.filter(L => L.died !== null && !L.ancestryReference);
    const d = tracked();
    const isSap = L => /sapiens|智人/.test(L.name); // lineage names may be translated
    const L = d ? S.lin(d.lineage) : ui.endLin != null ? S.lin(ui.endLin) : null;
    modal(EndScreen.present(d, L, `
      <p>${(() => { const v = { pop: fmtPop(tot), n: S.alive().length, k: living.length, list: living.map(L => `<b style="color:${L.color}">${esc(S.linCommon(L))}</b>`).join(SEP) };
        return living.length > 1 ? T('{pop} hominins are alive in {n} populations, belonging to {k} lineages: {list}.', v) : T('{pop} hominins are alive in {n} populations, belonging to {k} lineage: {list}.', v); })()}</p>
      ${d ? `<p>${T('Your people, <b>{name}</b>, number {pop}, with ancestry {anc}.', { name: esc(d.name), pop: fmtPop(d.total), anc: Object.entries(d.anc).sort((a, b) => b[1] - a[1]).filter(([k, v]) => v > 0.0005).map(([k, v]) => `${esc(S.linCommon(S.lin(+k)))} ${(v * 100).toFixed(1)}%`).join(SEP) })}</p>` : ''}
      ${S.lineages.some(L => L.hybrid && L.died === null) ? '<p>🧬 ' + T('<b>Hybrid lineages alive today:</b> {list}.', { list: S.lineages.filter(L => L.hybrid && L.died === null).map(L => esc(S.linCommon(L)) + ' (' + esc(S.linName(L)) + ')').join(SEP) }) + '</p>' : ''}
      <p>${T('<b>Global ancestry:</b> {list}', { list: SEQ(anc.map(([k, v]) => `${esc(S.linCommon(S.lin(+k)))} ${(v * 100).toFixed(2)}%`)) })}</p>
      ${S.frameList().map(F => { const g = S.globalAncestry(F.id).res, line = v => SEQ(F.items.filter(it => v[it.k] > 0.0001).sort((a, b) => v[b.k] - v[a.k]).map(it => `${esc(S.frameName(it))} ${(v[it.k] * 100).toFixed(2)}%`));
        return `<p><b>${T(F.id === '2ma' ? 'Against the founders of 2 Ma:' : 'Against the lineages of 400 ka:')}</b> ${T('the world {list}', { list: line(g) })}${d ? '<br>' + T('your people {list}', { list: line(S.ancIn(d, F.id)) }) : ''}</p>`; }).join('')}
      ${living.some(L => !isSap(L)) ? '<p>🦕 ' + T('<b>Living fossils:</b> archaic lineages survived to the present: {list}.', { list: living.filter(L => !isSap(L)).map(L => esc(S.linCommon(L))).join(SEP) }) + '</p>' : ''}
      <p>${T('<b>Extinct lineages:</b> {list}.', { list: extinct.length ? extinct.map(L => `${esc(S.linCommon(L))} (${fmtShort(L.died)})`).join(SEP) : T('none') })}</p>
      <p class="small">${T('In our world all living people are H. sapiens. Non-Africans carry ~2% Neanderthal DNA, Papuans and Aboriginal Australians ~3–5% more from Denisovans, and some Africans traces of "ghost" archaic lineages.')}</p>`),
      [{ label: T('Keep playing'), fn: keepPlaying }, { label: T('Close'), pri: true }]);
  }

  // ---------------- save / load (IndexedDB) ----------------
  function db() {
    return new Promise((res, rej) => {
      const r = indexedDB.open('hominin-earth', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('saves');
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
  }
  async function dbOp(mode, fn) { const d = await db(); return new Promise((res, rej) => { const tx = d.transaction('saves', mode); const st = tx.objectStore('saves'); const q = fn(st); tx.oncomplete = () => res(q && q.result); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error || new Error(T('Save transaction aborted.'))); }); }
  async function saveTo(slot, quiet) {
    try {
      const tr = tracked();
      const meta = { when: Date.now(), t: S.t, monthly: S.monthlyClock(), who: tr ? tr.name : '—', pop: S.alive().reduce((s, d) => s + d.total, 0) };
      await dbOp('readwrite', st => st.put({ meta, state: S.serialize() }, slot));
      if (slot !== 'auto') window.GameAudio?.cueEffect('saveSuccess');
      if (!quiet) S.log('record', slot === 'auto' ? T('Game saved (autosave).') : T('Game saved (slot {n}).', { n: slot }), null, null, false);
      return true;
    } catch (e) { window.GameAudio?.cueEffect('saveFailed'); if (!quiet) alert(T('Save failed: {msg}', { msg: e.message })); return false; }
  }
  const SLOTS = Object.freeze(['auto', '1', '2', '3', '4', '5', '6']);
  async function saveMetas() { const m = {}; try { for (const k of SLOTS) { const v = await dbOp('readonly', st => st.get(k)); if (v) m[k] = v.meta; } } catch (e) {} return m; }
  async function loadFrom(slot) {
    const v = await dbOp('readonly', st => st.get(slot));
    if (!v || S.deserialize(v.state) === false) return false; /* false: the save could not be loaded (deserialize logs why) */
    S.log('record', T('Game loaded.'), null, null, false);
    setSpeed(0);
    return true;
  }
  async function deleteSave(slot) { try { await dbOp('readwrite', st => st.delete(slot)); } catch (e) {} }
  function saveMenu() { if (window.Menu) Menu.open('save'); }

  function milestonesHTML() {
    const ms = S.milestones || {};
    return `<div class="lbl">${T('Milestones — score {n}', { n: S.score() })}</div><div class="mlist">${S.milestoneList().map(M => `<div class="${ms[M.id] !== undefined ? 'ok' : ''}">${ms[M.id] !== undefined ? '🏆' : '○'} ${M.n} <span class="m">${DETAILS('+' + M.pts, ms[M.id] !== undefined && fmtShort(ms[M.id]))}</span></div>`).join('')}</div>`;
  }
  // context-sensitive hints for the population you guide
  // ---------------- "your people are in trouble" warnings: amber = watch this, red = act now ----------------
  const warnV = (w, v) => w ? `<b class="w${w.lvl === 'red' ? 'R' : 'A'}" data-tip="${esc(w.tip)}">${v}</b>` : v;
  function trouble(d) {
    const sig = d.id + '|' + S.t; if (ui.trSig === sig) return ui.trOut.slice(); // once per sim step
    const out = ui.trOut = []; ui.trSig = sig;
    const add = (k, lvl, text, tip) => out.push({ k, lvl, text, tip });
    // effective size (harmonic mean over ~10 generations × a metapopulation factor, see Sim.Ne): below ~1,000 drift starts to bite; below ~200 load and skill loss snowball
    const ne = S.Ne(d);
    if (ne < 1000) add('ne', ne < 200 ? 'red' : 'amber', ne < 200 ? T('Effective population critically small') : T('Effective population is getting small'),
      T('Effective size {n}. Below ~1,000 harmful mutations build up; below ~200 inbreeding and skill loss feed on each other. Openness, growth and pair bonds raise it.', { n: fmtPop(ne) }));
    // headcount falling fast
    const h = d.hist || [];
    if (h.length > 4) { const now = h[h.length - 1], i0 = Math.max(0, h.length - 9), then = h[i0], fall = 1 - now[1] / Math.max(1, then[1]);
      if (fall > 0.25) add('pop', fall > 0.5 ? 'red' : 'amber', T('Population down {n}% in {kyr}', { n: Math.round(fall * 100), kyr: fmtSpan(then[0] - now[0]) }),
        T('Your people have shrunk from {a} to {b}. Check the causes of death (Ecology tab), wars, climate events and rivals taking your land.', { a: fmtPop(then[1]), b: fmtPop(now[1]) })); }
    if (d.total < 2000) add('pop', d.total < 500 ? 'red' : 'amber', T('Very few people left ({n})', { n: fmtPop(d.total) }), T('A population this small can be wiped out by one bad century: a drought, an epidemic or a lost war.'));
    // genetic load
    if (d.load > 0.1) add('load', d.load > 0.2 ? 'red' : 'amber', T('Genetic load is high ({n}%)', { n: (d.load * 100).toFixed(0) }),
      T('Harmful mutations accumulate in small, isolated populations and cut fertility and capacity. Mixing with other groups masks and purges them; hybrid populations carry little load.'));
    /* immune diversity very low while neighbours carry diseases your people have never met (mhc: founder bottlenecks, small Ne) */
    if ((d.traits.mhc || 0) < 0.28 && typeof Disease !== 'undefined' && Disease.threats) { let th = []; try { th = Disease.threats(d); } catch (e) { /* optional */ }
      if (th.length) add('mhc', 'amber', T('Low immune diversity ({n}%), new diseases next door', { n: Math.round(d.traits.mhc * 100) }),
        T('Your people carry few immune (HLA) variants after a small founding group or long isolation, and neighbours carry diseases they have never met. Each case is more likely to be fatal. Gene flow from other peoples brings new variants.')); }
    // starvation
    try { const mo = S.mortality(d), si = Bio.DEATHS.findIndex(D => D.id === 'starve'), st = si >= 0 ? mo.causes[si] : 0;
      if (st > 0.15) add('starve', st > 0.3 ? 'red' : 'amber', T('Starvation causes {n}% of adult deaths', { n: Math.round(st * 100) }),
        T('Your people are pressing on their food supply. Storage, new food skills (nets, grindstones, fishing), dispersal into empty land or fat reserves would ease it.')); } catch (e) { /* mortality is optional here */ }
    // losing a war against a stronger enemy
    let worst = null, wr = 0;
    for (const x of S.alive()) { if (x === d) continue;
      const war = (d.wars && d.wars.some(w => w.target === x.id && w.until < S.t)) || (x.wars && x.wars.some(w => w.target === d.id && w.until < S.t));
      if (war) { const r = S.strength(x) / Math.max(0.01, S.strength(d)); if (r > wr) { wr = r; worst = x; } } }
    if (worst && wr > 1.1) add('war', wr > 1.5 ? 'red' : 'amber', T('At war with a stronger people: {name}', { name: esc(worst.name) }),
      T('{name} are about {r}× as strong. Wars end in exhaustion or rout; the loser loses land and people, and its women are taken. Weapons, walls, numbers and allies tip the balance.', { name: esc(worst.name), r: wr.toFixed(1) }));
    // skills fading: compare with a snapshot taken a few thousand years ago
    const sn = ui.lvSnap;
    if (!sn || sn.id !== d.id || sn.t - S.t < 0 || sn.t - S.t > 3000) {
      if (sn && sn.id === d.id && sn.t - S.t > 3000) ui.fading = S.TECHS.filter(K => (sn.lv[K.id] || 0) >= 0.3 && d.techs.level(K.id) < (sn.lv[K.id] || 0) - 0.08).map(K => K.n.toLowerCase());
      else if (!sn || sn.id !== d.id) ui.fading = [];
      ui.lvSnap = { id: d.id, t: S.t, lv: Object.assign({}, d.techs.lv) };
    }
    try { linSample(); const lo = linOutlook(d), tl = lo.tr;
      if (tl && tl.peak > 0 && lo.share < 0.1 && lo.share < 0.5 * tl.peak) add('lin', lo.share < 0.03 ? 'red' : 'amber', (kindOf(d) ? T('Your lineage is collapsing: {p} of all {kind}, down from {q}', { p: pctS(lo.share), q: pctS(tl.peak), kind: kindOf(d) }) : T('Your lineage is collapsing: {p} of all hominins, down from {q}', { p: pctS(lo.share), q: pctS(tl.peak) })),
        T('Counting every people of your lineage, your branch of the family tree has lost more than half its share of the world\'s hominins recently.{rival} Lineages die out when they lose ground everywhere at once: look at where you are losing land, and at what the winners have that you lack.', { rival: lo.rival !== null && S.lin(lo.rival) ? ' ' + T('The main rival is {lin} ({p}).', { lin: esc(S.linCommon(S.lin(lo.rival))), p: pctS(lo.rivalShare) }) : '' })); } catch (e) { /* outlook is optional */ }
    if (ui.fading && ui.fading.length) add('skills', ui.fading.length >= 3 ? 'red' : 'amber', T('Skills fading: {list}', { list: esc(ui.fading.slice(0, 3).join(', ')) + (ui.fading.length > 3 ? '…' : '') }),
      T('Skills fade when they are useless where you live, or too complex for a small, poorly connected network to keep alive. More people, trade and contact keep them.'));
    return out.slice();
  }
  const fmtSpan = y => y >= 1000 ? T('{n} kyr', { n: Math.round(y / 1000) }) : T('{n} yrs', { n: Math.round(y) });
  /* news about the world rather than about your people (land bridges, green corridors, neighbours' skills, farming within reach):
     a toast under the top bar when it first applies, instead of a standing cue that pushes the panel down. It can come back once
     its condition has ended and returned */
  const TOAST_CUE = /^(green:|bridge:|beringia|agri|nb:)/;
  function toastCues(cues) {
    const seen = ui.toastSeen = ui.toastSeen || new Set(), live = new Set(cues.map(t => t.id));
    for (const k of seen) if (!live.has(k)) seen.delete(k);
    const fresh = cues.filter(t => !seen.has(t.id)); fresh.forEach(t => seen.add(t.id));
    if (S.viewId != null) return;
    for (const t of fresh.slice(-3)) toast(t.t, t.id.startsWith('nb:') ? () => { document.querySelector('.tab[data-tab="cul"]').click(); ui.culSub = 'tree'; ui.techSig = ''; } : null);
  }
  function toast(html, go) {
    let box = $('toasts'); if (!box) { box = document.createElement('div'); box.id = 'toasts'; document.body.appendChild(box); }
    const el = document.createElement('div'); el.className = 'toast' + (go ? ' go' : '');
    el.innerHTML = `<span>💡 ${html}</span><button type="button" class="tipx" title="${T('Dismiss')}">×</button>`;
    const bye = () => { el.classList.add('out'); setTimeout(() => el.remove(), 300); };
    el.querySelector('.tipx').onclick = e => { e.stopPropagation(); bye(); };
    if (go) el.onclick = () => { go(); bye(); };
    box.appendChild(el); while (box.children.length > 4) box.firstChild.remove();
    let left = 9000, t0 = performance.now(); /* about nine seconds on screen, paused while the pointer is over it */
    const tick = () => { if (!el.isConnected) return; if (!el.matches(':hover')) left -= performance.now() - t0; t0 = performance.now(); if (left <= 0) bye(); else setTimeout(tick, 250); };
    setTimeout(tick, 250);
  }
  function advise(d) {
    // cues state the condition and leave the remedy to the player; each is { id, t } so it can be dismissed (see the tips box)
    const out = [], add = (id, t) => out.push({ id, t }), tr = d.traits, o = S.optima(d);
    try { out.push(...corridorTips(d)); } catch (e) { /* hints are optional */ }
    /* ceilings: the simulation's own (Sim.traitCap); cap: the trait whose ceiling the cue's tooltip explains */
    if (tr.brain + 25 > S.traitCap(d, 'brain').cap) out.push({ id: 'brainCap', t: T('Brain size has reached the ceiling set by childhood length.'), cap: 'brain' });
    if (tr.language + 0.05 > S.traitCap(d, 'language').cap && tr.language < 0.95) out.push({ id: 'langCap', t: T('Language is capped by brain size.'), cap: 'language' });
    if (d.env.q && tr.brain > 300 + 1250 * d.env.q) add('brainDiet', T('Your brain is outgrowing your diet quality.'));
    const cheap = S.TECHS.filter(T => !d.techs.has(T.id) && !T.req(d) && !S.techIdle(d, T.id) && ((d.nbLv || {})[T.id] || 0) > 0.4).sort((a, b) => S.techCost(d, a.id) - S.techCost(d, b.id))[0];
    if (cheap) add('nb:' + cheap.id, T('Neighbours already practise <b>{skill}</b>: {cost} TP to learn.', { skill: esc(cheap.n.toLowerCase()), cost: Math.round(S.techCost(d, cheap.id)) }));
    const fav = S.TRAIT_KEYS.filter(k => Bio.rel(d, k) && (o[k] - tr[k]) / S.TRAITS[k].step > 2.5).sort((a, b) => (o[b] - tr[b]) / S.TRAITS[b].step - (o[a] - tr[a]) / S.TRAITS[a].step)[0];
    if (fav) out.push({ id: 'fav:' + fav, t: T('The local environment strongly favours <b>{trait}</b> here.', { trait: S.TRAITS[fav].n.toLowerCase() }), eq: fav }); /* eq: the trait whose pull the cue's tooltip explains */
    const mal = (d.env.malaria || 0) > 0.2 && tr.tropImm < 0.5; if (mal) add('malaria', T('Malaria is killing many of your people.'));
    if (typeof Disease !== 'undefined') for (const t of Disease.tips(d)) add('dz:' + String(t).replace(/<[^>]*>/g, '').replace(/[\d.,]+/g, '#').slice(0, 60), t); /*disease:tips*/
    const cold = d.env.meanT < 0 && !d.techs.has('tailored'); if (cold) add('cold', T('Your people live in deep cold without tailored clothing.'));
    if (d.techs.has('storage') && !d.techs.has('agriculture') && S.stableClimate()) add('agri', T('The climate is warm and stable and you are settled: agriculture is within reach.'));
    else if (d.techs.has('cultivation') && !d.techs.has('agriculture') && S.stableClimate()) add('agri', T('The climate is warm and stable and you tend wild plants: agriculture is within reach once one is domesticated.'));
    if (!out.some(x => x.t.indexOf(T('Beringia')) >= 0) && S.climate && S.climate.sl < -80 && !S.alive().some(x => x.lineage === d.lineage && (x.region === 14 || x.region === 15))) add('beringia', T('Sea level is low: Beringia is open towards the Americas.'));
    // (spare evolution and tradition points are no longer a cue here: the tabs glow while something can be bought in them)
    return out;
  }
  // ---------------- appearance ----------------
  const SKIN_RAMP = [[247, 221, 200], [226, 182, 146], [190, 135, 95], [139, 90, 60], [92, 58, 38], [58, 36, 24]];
  function skinCol(v) { const x = clamp01(v) * (SKIN_RAMP.length - 1), i = Math.min(SKIN_RAMP.length - 2, Math.floor(x)), f = x - i; return 'rgb(' + SKIN_RAMP[i].map((c, j) => Math.round(c + (SKIN_RAMP[i + 1][j] - c) * f)).join(',') + ')'; }
  const HAIR = { dark: [T('Black'), '#1d1714'], brown: [T('Brown'), '#5a3a24'], red: [T('Red'), '#b2482a'], blond: [T('Blond'), '#d9b45e'], golden: [T('Golden coat'), '#e39b2e'], white: [T('White coat'), '#ecebe4'] };
  const EYES = { brown: [T('Brown'), '#4b2e1c'], green: [T('Green / hazel'), '#6d8a3e'], blue: [T('Blue'), '#5d8fc9'], amber: [T('Amber'), '#d79a1f'] };
  // which gene a visible phenotype rests on, so players can favour it
  const LOOK_GENE = { hair: { red: 'mc1r', blond: d => (d.alleles.kitlg || 0) >= (d.alleles.tyrp1 || 0) ? 'kitlg' : 'tyrp1', golden: 'gold', white: 'white' }, eyes: { blue: 'herc2', green: 'herc2', amber: 'amber' } };
  function favBtn(d, g) {
    if (!d || !g) return '';
    const p = d.alleles[g] || 0; if (p <= 0) return '';
    if (S.prefActive(d, g)) return `<span class="favon" data-tip="${T('Your people prize this look: extra selection for {gene} for another {n} years.', { gene: S.ALLELES[g].n, n: Math.round(S.LOOK_YEARS - (d.prefs[g] - S.t)) })}">♥</span>`;
    if (p >= 0.995) return '';
    { const tip = T('Favour this look ({cost} EP): for {n} years mate choice favours {gene}, pushing it towards fixation. Drift, gene flow and natural selection still act.', { cost: S.LOOK_COST, n: S.LOOK_YEARS, gene: S.ALLELES[g].n }) + (d.EP < S.LOOK_COST ? '<br>⛔ ' + needEP(d, S.LOOK_COST) : '');
      return `<span class="favwrap" data-tip="${tip.replace(/"/g, '&quot;')}"><button class="lookfav" data-fav="${g}" ${d.EP < S.LOOK_COST ? 'disabled' : ''}>♡</button></span>`; }
  }
  // light skin rests on two independent routes (SLC24A5 in the west, OCA2-type in East Asia): "lighter" favours whichever is
  // commoner among your people, as blond hair picks KITLG or TYRP1
  // (a fixed one has nothing left to gain, so the other is offered while it can still spread)
  const lightGene = d => { const ok = k => S.prefActive(d, k) || ((d.alleles[k] || 0) > 0 && d.alleles[k] < 0.995), p = k => d.alleles[k] || 0;
    if (ok('slc') !== ok('oca2')) return ok('slc') ? 'slc' : 'oca2';
    return p('oca2') > p('slc') ? 'oca2' : 'slc'; };
  function looksHTML(A, d) {
    const gene = (grp, k) => { const g = (LOOK_GENE[grp] || {})[k]; return typeof g === 'function' ? g(d) : g; };
    const bar = (fr, P) => '<div class="lookbar">' + Object.entries(fr).filter(([, v]) => v > 0.004).map(([k, v]) => `<i style="width:${v * 100}%;background:${P[k][1]}" data-tip="${P[k][0]} ${Math.round(v * 100)}%"></i>`).join('') + '</div>';
    const leg = (fr, P, grp) => Object.entries(fr).filter(([, v]) => v > 0.01).map(([k, v]) => `<span><b style="background:${P[k][1]}"></b>${P[k][0]} ${Math.round(v * 100)}%${favBtn(d, gene(grp, k))}</span>`).join('');
    return `<div class="lookrow"><span class="lk">${T('Skin')}</span><span class="skinsw" style="background:${skinCol(A.skin)}" data-tip="${T('Effective skin tone {n}%', { n: Math.round(A.skin * 100) })}"></span><span class="small skintone">${A.skin > 0.75 ? T('very dark') : A.skin > 0.55 ? T('dark') : A.skin > 0.35 ? T('medium') : A.skin > 0.18 ? T('light') : T('very light')}${favBtn(d, lightGene(d)) ? '<span class="skinfav">' + T('lighter') + favBtn(d, lightGene(d)) + '</span>' : ''}${favBtn(d, 'mfsd12') ? '<span class="skinfav">' + T('darker') + favBtn(d, 'mfsd12') + '</span>' : ''}</span></div>
      <div class="lookrow"><span class="lk">${T('Hair')}</span>${bar(A.hair, HAIR)}</div><div class="lookleg">${leg(A.hair, HAIR, 'hair')}</div>
      <div class="lookrow"><span class="lk">${T('Eyes')}</span>${bar(A.eyes, EYES)}</div><div class="lookleg">${leg(A.eyes, EYES, 'eyes')}</div>
      ${A.anat ? anatHTML(A.anat, d) : ''}
      ${A.face > 0.02 ? `<div class="lookleg"><span><b style="background:#d8342c"></b>${T('Bright red faces {n}%', { n: Math.round(A.face * 100) })}${favBtn(d, 'redface')}</span></div>` : ''}${A.silver > 0.02 ? `<div class="lookleg"><span><b style="background:#b9bcc4"></b>${T('Silverback males {n}%', { n: Math.round(A.silver * 100) })}${favBtn(d, 'silver')}</span></div>` : ''}`;
  }
  // derived anatomy (v12): face and body features computed from traits and genes (no sliders)
  const ACT_N = { diurnal: T('diurnal'), crepuscular: T('crepuscular'), nocturnal: T('nocturnal') };
  function anatHTML(N, d) {
    const tag = (txt, tip) => `<span data-tip="${tip.replace(/"/g, '&quot;')}">${txt}</span>`;
    const face = [
      tag(N.nose > 0.6 ? T('narrow, projecting nose') : N.nose > 0.35 ? T('medium nose') : T('broad, low nose'), T('Narrow, projecting noses warm and moisten cold, dry air; nostril width tracks temperature and absolute humidity (Zaidi et al. 2017). Follows cold physiology and dry country.')),
      tag(N.flat > 0.6 ? T('flat mid-face') : N.flat > 0.35 ? T('moderate mid-face') : T('projecting mid-face'), T('The mid-face shrinks with smaller jaws and teeth, which need less bone to anchor chewing muscles, and with self-domestication (Cieri et al. 2014).')),
      tag(N.chin > 0.5 ? T('prominent chin') : N.chin > 0.15 ? T('slight chin') : T('no chin'), T('Only H. sapiens has a true chin. It appears as the jaw shrinks and with self-domestication; archaic hominins had none.')),
      tag(N.sclera > 0.6 ? T('white sclera') : N.sclera > 0.35 ? T('pale sclera') : T('dark sclera'), T('White, visible eye-whites make gaze easy to follow: the cooperative-eye hypothesis links them to language, tameness and cooperation (Tomasello et al. 2007). Debated: many chimpanzees have pale sclera too.')),
      tag(N.beard > 0.65 ? T('heavy beards') : N.beard > 0.35 ? T('moderate beards') : T('sparse beards'), T('Facial hair follows body hair and male hormones (fur, dimorphism); sparser where the EDAR thick-hair variant is common (a speculative link).')),
    ];
    const body = [
      tag(DETAILS(ACT_N[N.act], N.eyes > 0.55 && T('large eyes')), T('Activity cycle and eye size: diurnal, crepuscular (dawn and dusk) or nocturnal. Larger eyes and orbits gather more light, as in high-latitude Neanderthals (Pearce et al. 2013).')),
    ];
    if (N.arboreal > 0.35) body.push(tag(T('climbers'), T('Long arms, curved fingers and mobile ankles for life in the trees.')));
    if (N.claws > 0.2) body.push(tag(T('claw-like nails'), T('Re-evolved claws, as in marmosets and tamarins (fantasy).')));
    if (N.torpor > 0.2) body.push(tag(T('winter torpor'), T('They sleep through the winter on stored fat, like dwarf lemurs (fantasy).')));
    let buildRow = '';
    if (d && d.traits.stature) { const tr = d.traits, h = tr.stature, b = Bio.build(tr), m = d.traits.dimorph, f = 2 / (1 + m); /* the sexes either side of the mean: women 2/(1+m), men 2m/(1+m) of it */
      const fem = Math.round(h * Math.pow(f, 0.33)), mal = Math.round(h * Math.pow(f * m, 0.33));
      buildRow = `<div class="lookrow"><span class="lk">${T('Build')}</span><span class="small">${SEQ(tag((h >= 178 ? T('tall') : h >= 160 ? T('medium height') : h >= 135 ? T('short') : T('very short')) + ` (${T('women ~{f} cm, men ~{m} cm', { f: fem, m: mal })})`, T('Average height, and the two sexes as sexual dimorphism splits them.')), tag(Bio.buildName(b), T('Body mass for height (BMI {n}): robust bodies keep heat and hit harder, gracile ones shed heat.', { n: Bio.bmiOf(tr).toFixed(1) })))}</span></div>`; }
    return `<div class="lookrow"><span class="lk">${T('Face')}</span><span class="small">${SEQ(face)}</span></div>${buildRow}<div class="lookrow"><span class="lk">${T('Habits')}</span><span class="small">${SEQ(body)}</span></div>`;
  }
  // ---------------- culture tree ----------------
  function skillIcon(id, context = 'inline') {
    const icon = id === 'shore' ? 'food-fish' : 'skill-' + id;
    const fallback = S.TECH[id]?.ic || '';
    return '<span data-icon="' + icon + '" data-ictx="' + context + '">' + esc(fallback) + '</span>';
  }
  const ERAS = [T('Foundations'), T('Middle Stone Age'), T('Upper Palaeolithic'), T('Late Palaeolithic'), T('Neolithic'), T('Bronze Age'), T('Iron Age'), T('States & empires'), T('Early modern'), T('Industrial age'), T('Modern'), T('Great acceleration'), T('Information age'), T('Near future')]; // tiers 9-10: js/states-techs.js (states-modern.js)
  const techTiers = () => SkillFold.tiers(S);
  /* Eras fold once the people is past them (js/skill-fold.js decides when; the record, d.eraFold, is saved with the game). An era
     the player opens stays open (kept in localStorage by era id) until they fold it again; an era that unfolds on its own (the
     people fell back) says so */
  const eraLabel = id => ERAS[Math.min(ERAS.length - 1, SkillFold.ERA_IDS.indexOf(id))];
  const eraPick = (() => { try { const o = JSON.parse(localStorage.getItem('he.eraFold') || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } })();
  function setEraPick(id, v) { if (v == null) delete eraPick[id]; else eraPick[id] = v; try { localStorage.setItem('he.eraFold', JSON.stringify(eraPick)); } catch (e) { /* no storage */ } }
  function eraFoldTick(d) {
    const { rec, opened } = SkillFold.assess(d, S, d.eraFold);
    d.eraFold = rec;
    if (opened.length) {
      rec.notice = { t: S.t, eras: opened.slice() };
      if (S.viewId == null) toast(T('{eras} unfolded in the skill tree: {name} lost most of their later skills.', { eras: opened.map(eraLabel).join(', '), name: esc(d.name) }), () => { document.querySelector('.tab[data-tab="cul"]')?.click(); ui.culSub = 'tree'; ui.techSig = ''; });
    }
    if (rec.notice && (rec.notice.t - S.t > 500 || rec.notice.eras.every(id => rec.fold.includes(id)))) rec.notice = null; // a notice stays ~500 years
    return rec;
  }
  // folded: the people is past it and the player has not opened it
  const eraFolded = (rec, id) => !!rec && rec.fold.includes(id) && eraPick[id] !== 'open';
  // "Iron Age (9 skills, 9 held)": details in brackets, not dot separators
  const withDetails = (name, parts) => DETAILS(name, parts);
  /* Lost knowledge (SkillFold.lostKnowledge): skills a people lost in play, with when and why (the sim's d.lost), and skills it
     left behind (it holds a skill built on them but not the skill itself). Marked on their nodes and listed above the tree. */
  const LOST_WHY = {
    idle: T('it was of little use where they live and fell out of practice.'),
    small: T('too few people were left to pass it on (the "Tasmanian effect").'),
    drift: T('fewer and fewer practised it, until it faded.'),
    collapse: T('their states fell apart.'),
    climate: T('farming failed as the climate grew unstable.'),
  };
  function lostAgo(t) {
    const y = Math.max(0, t - S.t);
    if (y < 1) return T('this year');
    if (y < 1.5) return T('a year ago');
    const r = y < 100 ? Math.round(y) : y < 1000 ? Math.round(y / 10) * 10 : y < 10000 ? Math.round(y / 100) * 100 : Math.round(y / 1000) * 1000;
    return T('{n} years ago', { n: r.toLocaleString('en-US') });
  }
  const lostLine = x => x.by ? T('Left behind: the skills built on it ({by}) are still practised, but it is not.', { by: x.by.map(id => esc(S.TECH[id].n)).join(SEP) })
    : T('Lost {ago}: {why}', { ago: lostAgo(x.t), why: LOST_WHY[x.why] || '' });
  let lostOpen = (() => { try { return localStorage.getItem('he.lostOpen') === '1'; } catch (e) { return false; } })();
  function setLostOpen(v) { lostOpen = v; try { localStorage.setItem('he.lostOpen', v ? '1' : '0'); } catch (e) { /* no storage */ } }
  function cultureSubTabs(sub) {
    return `<div class="subtabs"><button data-s="tree" class="${sub === 'tree' ? 'on' : ''}">🌳 ${T('Skill tree')}</button>${typeof Taboos !== 'undefined' ? `<button data-s="taboo" class="${sub === 'taboo' ? 'on' : ''}">🚫 ${T('Taboos')}</button>` : ''}<button data-s="life" class="${sub === 'life' ? 'on' : ''}">🏕 ${T('Way of life')}</button><button data-s="dom" class="${sub === 'dom' ? 'on' : ''}">🐾 ${T('Domesticates')}</button><button data-s="dispersal" class="${sub === 'dispersal' ? 'on' : ''}"><span data-icon="event-colony" data-ictx="button"></span>${T('Dispersal')}</button></div>`;
  }
  function wireSubTabs(tc) { tc.querySelectorAll('.subtabs button').forEach(b => b.onclick = () => { if (ui.culSub !== b.dataset.s) window.GameAudio?.cueEffect('panelOpen'); ui.culSub = b.dataset.s; ui.techSig = ''; const dd = shown(); if (dd) updateTracked(dd); }); }
  function renderTree(d) {
    const tc = $('tabCul'), pre0 = { ...S.TECH_PRE }, any = { ...S.TECH_PRE_ANY };
    if ((d.nbLv?.agriculture || 0) <= 0.3) { pre0.agriculture = ['storage', 'cultivation']; any.agriculture = []; }
    const pre = {}; for (const k of new Set([...Object.keys(pre0), ...Object.keys(any)])) pre[k] = (pre0[k] || []).concat(any[k] || []); /* all lines; "any of" ones dashed */
    tc.innerHTML = cultureSubTabs('tree') + '<div class="ctree"><svg class="clines"></svg></div>';
    wireSubTabs(tc);
    const box = tc.querySelector('.ctree'), nodes = {};
    const rec = d.eraFold && Array.isArray(d.eraFold.fold) ? d.eraFold : eraFoldTick(d), foldRows = {}, eraOf = {};
    const refold = () => { ui.techSig = ''; const dd = shown(); if (dd) updateTracked(dd); };
    const state = Tc => {
      const l = d.techs.level(Tc.id), own = l >= 0.5, req = Tc.req(d), cost = S.techCost(d, Tc.id);
      const idle = !own && !req && S.techIdle(d, Tc.id); // of too little use here: it would be forgotten again, so it is not offered
      return { l, own, req, cost, idle, can: !own && !req && !idle && d.CP >= cost };
    };
    if (rec.notice) {
      const note = document.createElement('div'); note.className = 'cfoldnote';
      note.innerHTML = `<span>↺ ${T('{eras} unfolded: {name} lost most of their later skills.', { eras: rec.notice.eras.map(eraLabel).join(', '), name: esc(d.name) })}</span><button type="button" class="tipx" title="${T('Dismiss')}">×</button>`;
      note.querySelector('button').onclick = () => { rec.notice = null; refold(); };
      box.appendChild(note);
    }
    techTiers().forEach((tier, i) => { for (const Tc of tier) eraOf[Tc.id] = SkillFold.eraId(i); });
    const LK = SkillFold.lostKnowledge(d, S), lostOf = {};
    for (const x of LK.lost) lostOf[x.id] = x;
    for (const x of LK.behind) lostOf[x.id] = x;
    const jumpTo = id => { // a node, or the folded row that holds it
      const el = nodes[id] || foldRows[eraOf[id]]; if (!el) return;
      el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
    };
    if (LK.lost.length || LK.behind.length) {
      const det = document.createElement('details'); det.className = 'clost'; det.open = lostOpen;
      const counts = [LK.lost.length ? T('{n} lost', { n: LK.lost.length }) : '', LK.behind.length ? T('{n} left behind', { n: LK.behind.length }) : ''];
      det.innerHTML = `<summary>↓ ${withDetails(T('Lost knowledge'), counts)}</summary><div class="clostl">`
        + [...LK.lost, ...LK.behind].map(x => `<button type="button" class="clostr${x.by ? ' behind' : ''}" data-id="${x.id}"><span class="cli">${skillIcon(x.id)}</span><span class="cln">${esc(S.TECH[x.id].n)} <small>${eraLabel(eraOf[x.id])}</small></span><span class="clw">${x.by ? T('left behind') : lostAgo(x.t)}</span></button>`).join('')
        + '</div>';
      det.querySelector('summary').dataset.tip = T('Skills your people have lost, newest first, and older skills they have left behind as later ones replaced them. Click one to find it in the tree.');
      det.addEventListener('toggle', () => setLostOpen(det.open));
      det.querySelectorAll('.clostr').forEach(b => { const x = lostOf[b.dataset.id]; b.dataset.tip = `<div class="h">${skillIcon(x.id)} ${esc(S.TECH[x.id].n)}</div><div>${lostLine(x)}</div>`; b.onclick = () => jumpTo(x.id); });
      box.appendChild(det);
    }
    techTiers().forEach((tier, i) => {
      const row = document.createElement('div'); row.className = 'ctier';
      const eid = SkillFold.eraId(i), name = eraLabel(eid);
      for (const Tc of tier) eraOf[Tc.id] = eid;
      if (eraFolded(rec, eid)) { // one compact row; anything the player could still learn here shows as a badge
        const st = tier.map(Tc => [Tc, state(Tc)]), held = st.filter(([, s]) => s.own).length, act = st.filter(([, s]) => !s.own && !s.req && !s.idle), now = act.filter(([, s]) => s.can).length;
        const gone = tier.filter(Tc => lostOf[Tc.id]);
        const sum = withDetails(name, [T('{n} skills', { n: tier.length }), T('{n} held', { n: held }), gone.length ? T('{n} lost', { n: gone.length }) : '']);
        row.className = 'ctier folded';
        row.innerHTML = `<button type="button" class="ctl cfold" aria-expanded="false">▸ ${sum}</button>`
          + (act.length ? `<span class="cfoldbadge${now ? ' now' : ''}">⚑ ${act.length}</span>` : '');
        const fb = row.querySelector('.cfold');
        fb.dataset.tip = `<div class="h">${sum}</div><div>${T('Your people are long past this era. Click to show its skills.')}</div>`
          + (gone.length ? `<div class="lostw">↓ ${T('Lost or left behind: {list}', { list: gone.map(Tc => esc(Tc.n)).join(SEP) })}</div>` : '');
        fb.onclick = () => { window.GameAudio?.cueEffect('panelOpen'); setEraPick(eid, 'open'); refold(); };
        if (act.length) row.querySelector('.cfoldbadge').dataset.tip = `<div class="h">${now ? T('{n} you can learn now', { n: now }) : T('{n} still to learn', { n: act.length })}</div><div>${act.map(([Tc, s]) => esc(Tc.n) + (s.l > 0.05 ? ' (' + Math.round(s.l * 100) + '%)' : '')).join(', ')}</div>`;
        box.appendChild(row); foldRows[eid] = row;
        return;
      }
      const past = rec.fold.includes(eid); // opened by the player: it can be folded again
      row.innerHTML = `<div class="ctl">${past ? `<button type="button" class="cfold" aria-expanded="true">▾ ${withDetails(name, [T('fold')])}</button>` : name}</div><div class="ctn"></div>`;
      if (past) { const fb = row.querySelector('.cfold'); fb.dataset.tip = T('Fold this era away again.'); fb.onclick = () => { setEraPick(eid, null); refold(); }; }
      const holder = row.querySelector('.ctn');
      for (const Tc of tier) {
        const { l, own, req, cost, idle, can } = state(Tc), nb = (d.nbLv || {})[Tc.id] || 0, use = S.useOf(d, Tc.id);
        const n = document.createElement('div');
        const lk = lostOf[Tc.id];
        n.className = 'cnode' + (own ? ' own' : req || idle ? ' lock' : can ? ' can' : ' avail') + ((l > 0.05 || idle) && use < 0.35 ? ' fade' : '') + (lk ? lk.by ? ' behind' : ' lost' : '');
        n.style.setProperty('--own', (l * 100).toFixed(0) + '%'); n.style.setProperty('--nb', (Math.max(l, nb) * 100).toFixed(0) + '%');
        n.innerHTML = `<div class="ci">${skillIcon(Tc.id, 'tree')}</div><div class="cn">${esc(Tc.n)}</div>${own ? '' : req ? '<div class="cc">🔒</div>' : idle ? '<div class="cc">—</div>' : `<div class="cc">${Math.round(cost)}</div>`}${lk ? '<div class="cx">↓</div>' : ''}`;
        n.dataset.tip = `<div class="h">${DETAILS(skillIcon(Tc.id) + ' ' + Tc.n, l > 0.01 && Math.round(l * 100) + '%')}</div><div>${Tc.d}</div>`
          + (lk ? `<div class="lostw">↓ ${lostLine(lk)}</div>` : '')
          + (req && !own ? `<div class="m">🔒 ${T('Needs {req}', { req: esc(req) })}</div>` : own ? '<div class="m">✓ ' + T('Established') + '</div>' : idle ? `<div class="why">⛔ ${T('Of little use where your people live: it would soon be forgotten again. It can be learned where it pays off.')}</div>` : `<div class="m">${DETAILS(Math.round(cost) + ' TP', can && T('click to learn'))}</div>`)
          + (!own && !req && !idle && S.techPremium(d, Tc.id) > 1.01 ? '<div class="m">' + T('Conditions premium ×{n}', { n: S.techPremium(d, Tc.id).toFixed(1) }) + '</div>' : '')
          + (!own && !req && !idle && d.CP < cost ? whyNot(needCP(d, cost)) : '')
          + (nb > 0.05 ? `<div class="m">${T('Neighbours: {n}%', { n: Math.round(nb * 100) })}</div>` : '') + (l > 0.05 && use < 0.35 && !idle ? '<div class="m">' + T('Fading: of little use where you live') + '</div>' : '')
          + (Tc.ne ? `<div class="m">${T('Needs a cultural network of ~{n} people to persist.', { n: Tc.ne.toLocaleString() })}</div>` : '');
        n.dataset.id = Tc.id;
        if (!own && S.viewId == null) n.onclick = () => { const dd = tracked(); if (!dd) return; const ok = S.buyTech(dd,Tc.id); window.GameAudio?.cueEffect(ok ? 'learn' : 'unavailable'); if (ok) { ui.techSig = ''; updateTracked(dd); } };
        n.onmouseenter = () => box.classList.add('hl') || markChain(Tc.id, true);
        n.onmouseleave = () => { box.classList.remove('hl'); markChain(Tc.id, false); };
        holder.appendChild(n); nodes[Tc.id] = n;
      }
      box.appendChild(row);
    });
    // prerequisite lines
    const svg = box.querySelector('svg.clines'), br = box.getBoundingClientRect();
    svg.setAttribute('width', br.width); svg.setAttribute('height', box.scrollHeight);
    let paths = '';
    const curve = (x1, y1, x2, y2) => `M${x1.toFixed(1)},${y1.toFixed(1)} C${x1.toFixed(1)},${((y1 + y2) / 2).toFixed(1)} ${x2.toFixed(1)},${((y1 + y2) / 2).toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}`;
    for (const id in nodes) {
      const fromFold = new Set(); // prerequisites inside a folded era: one line from that era's row, so chains do not stop short
      for (const p of (pre[id] || [])) if (!nodes[p] && foldRows[eraOf[p]]) fromFold.add(eraOf[p]);
      for (const e of fromFold) {
        const a = foldRows[e].getBoundingClientRect(), b = nodes[id].getBoundingClientRect(), x2 = b.left + b.width / 2 - br.left;
        const x1 = Math.max(a.left - br.left + 12, Math.min(a.right - br.left - 12, x2)), y1 = a.bottom - br.top, y2 = b.top - br.top + 6;
        const own = (pre[id] || []).some(p => eraOf[p] === e && d.techs.level(p) >= 0.5);
        paths += `<path data-a="@${e}" data-b="${id}" class="fromfold${own ? ' on' : ''}" d="${curve(x1, y1, x2, y2)}"/>`;
      }
    }
    for (const id in nodes) for (const p of (pre[id] || [])) {
      if (!nodes[p]) continue;
      const a = nodes[p].getBoundingClientRect(), b = nodes[id].getBoundingClientRect();
      const x1 = a.left + a.width / 2 - br.left, y1 = a.bottom - br.top - 14, x2 = b.left + b.width / 2 - br.left, y2 = b.top - br.top + 6;
      const own = d.techs.level(p) >= 0.5;
      paths += `<path data-a="${p}" data-b="${id}" class="${own ? 'on' : ''}${(any[id] || []).includes(p) ? ' any' : ''}" d="${curve(x1, y1, x2, y2)}"/>`;
    }
    svg.innerHTML = paths;
    function markChain(id, on) {
      const seen = new Set(), walk = x => { if (seen.has(x)) return; seen.add(x); for (const p of (pre[x] || [])) walk(p); };
      walk(id);
      for (const k of seen) if (nodes[k]) nodes[k].classList.toggle('chain', on);
      const hit = new Set([...seen].filter(k => !nodes[k] && foldRows[eraOf[k]]).map(k => eraOf[k])); // folded eras the chain runs through
      for (const e in foldRows) foldRows[e].classList.toggle('chain', on && hit.has(e));
      svg.querySelectorAll('path').forEach(p => p.classList.toggle('chain', on && seen.has(p.dataset.b) && (p.dataset.a[0] === '@' ? hit.has(p.dataset.a.slice(1)) : seen.has(p.dataset.a))));
    }
  }
  function renderDoms(d) {
    const tc = $('tabCul');
    const keys = Object.keys(Bio.WILDDOM);
    const def = k => (k.startsWith('c:') ? Bio.CROPS : Bio.ANIMALS)[k.slice(2)];
    const have = keys.filter(k => d.dom && d.dom.has(k));
    const outs = keys.filter(k => !have.includes(k)).map(k => [k, S.domOutlook(d, k)]);
    const near = outs.filter(([k, o]) => o.over >= 0.02 && !(Bio.WILDDOM[k].fantasy && o.reason && (() => { const g = S.domGuarantee(d, k); return g.needCode === 'huntedOut' || g.need === 'surviving wild herds (hunted almost to extinction here)'; })())).sort((a, b) => (b[1].p || 0) - (a[1].p || 0));
    const LBL = { range: T('wild range'), settled: T('settled life'), numbers: T('numbers'), climate: T('stable climate'), herds: T('herds survive'), care: T('tending'), plan: T('planning ahead (language)'), temper: T('village temper (tameness)'), feral: T('weedy stands from old fields'), feralH: T('feral herds') };
    const chips = o => Object.entries(o.parts || {}).filter(([k]) => k !== 'care').map(([k, v]) => `<span class="chip ${v >= 0.8 ? 'up' : 'down'}">${v >= 0.8 ? '▲' : '▼'} ${(k === 'feral' && !o.crop ? LBL.feralH : LBL[k]) || k}</span>`).join('');
    tc.innerHTML = cultureSubTabs('dom') + `
      <div class="lbl" data-tip="${T('Plants and animals your people have domesticated, or acquired from neighbours. Crops and herd animals raise carrying capacity where they suit the land; dogs help hunting; horses carry riders.')}">${T('Your domesticates')} ⓘ</div>
      <div class="domgrid">${have.length ? have.map(k => { const L = Math.min(k.startsWith('c:') ? 9 : 1, S.cropLv(d, k)), tip = L ? esc(def(k).n) + '<br>' + (k.startsWith('c:') ? T('Domestication {n}%: sowing and reaping breed a better crop over a few thousand years; yields {y}% of a fully domestic one. Left unsown it goes feral, and below {f}% it is wild again.', { n: Math.round(L * 100), y: Math.round((0.6 + 0.4 * L) * 100), f: Math.round(S.CROP_FERAL * 100) }) : T('Domestication {n}%: generations of herding breed tamer, smaller, more productive stock over a thousand years or two; meat and milk {y}% of a fully domestic herd. Left untended it goes feral, and below {f}% it is wild again.', { n: Math.round(L * 100), y: Math.round((0.6 + 0.4 * L) * 100), f: Math.round(S.CROP_FERAL * 100) })) : esc(def(k).n); return `<div class="domc own" data-tip="${tip}"><span>${def(k).ic}</span>${esc(def(k).n)}${L && L < 0.95 ? ` <span class="small">${Math.round(L * 100)}%</span>` : ''}</div>`; }).join('') : '<span class="small">' + T('None yet.') + '</span>'}</div>
      <div class="lbl" data-tip="${T('Wild species in your range. Domestication happens on its own after long coexistence: settled life, numbers and a stable climate help; overhunted herds cannot be tamed. Tending one (tradition points) makes it four times likelier for 2,000 years. See the Wild ancestors map layer.')}">${T('Wild species in your range')} ⓘ</div>
      ${near.length ? near.map(([k, o]) => `<div class="domrow" data-tip="${(() => { const g = S.domGuarantee(d, k), tc = k.startsWith('c:') ? 6 : 8; const lines = [];
        if (o.reason) lines.push(T('Domestication by chance is blocked: {r}.', { r: o.reason })); else if (o.managed) lines.push(T('Already being tended.')); else if (d.CP < tc) lines.push(T('Tend: {r}', { r: needCP(d, tc) }));
        if (!g.done) { if (g.need) lines.push(T('Domesticate outright: still needs {r}.', { r: g.need })); else if (d.CP < g.cost) lines.push(T('Domesticate outright: {r}', { r: needCP(d, g.cost) })); }
        return lines.map(x => '⛔ ' + x).join('<br>').replace(/"/g, '&quot;'); })()}">
        <div class="dn"><span>${def(k).ic}</span> ${esc(def(k).n)}${Bio.WILDDOM[k].fantasy ? ' <span class="small">' + T('(fantasy)') + '</span>' : ''}${S.feralOf(d, k) >= 0.03 ? ` <span class="small" data-tip="${(k.startsWith('c:') ? T('Weedy, half-domestic stands survive by the old fields: taking this crop up again is quicker and cheaper, and starts at {n}% domestication.', { n: Math.round(Math.max(40, S.feralOf(d, k) * 100)) }) : T('Feral herds descended from the stock of your forebears still roam here: taming them again is quicker and cheaper, and starts at {n}% domestication.', { n: Math.round(Math.max(40, S.feralOf(d, k) * 100)) }))}">${T('feral {n}%', { n: Math.round(S.feralOf(d, k) * 100) })}</span>` : ''}</div>
        <div class="dm">${o.reason ? '<span class="small">' + esc(o.reason) + '</span>' : `<span class="meter trade"><i style="width:${Math.min(100, o.p / 0.6 * 100)}%"></i></span><span class="m">${T('{n}%/c', { n: Math.round((1 - Math.exp(-o.p / 10)) * 1000) / 10 })}</span>`}</div>
        <div class="dbtns">${o.reason && !o.tendGate ? '' : `<button data-k="${k}" ${o.managed || d.CP < (k.startsWith('c:') ? 6 : 8) ? 'disabled' : ''} data-tip="${T('Tend wild {name} for 2,000 years: domestication becomes four times likelier, never certain.', { name: esc(def(k).n.toLowerCase()) })}">${o.managed ? T('Tending…') : T('Tend {n} TP', { n: k.startsWith('c:') ? 6 : 8 })}</button>`}${(() => { const g = S.domGuarantee(d, k); return g.done ? '' : `<button class="dnow" data-g="${k}" ${!g.ok || d.CP < g.cost ? 'disabled' : ''} data-tip="<div class='h'>${T('Domesticate {name} outright', { name: esc(def(k).n.toLowerCase()) })}</div><div>${T('A deliberate effort over generations that cannot fail.')}</div><div class='m'>${T('Unlocked by: {what}', { what: esc(g.unlock) })}${g.need ? '<br>🔒 ' + T('Still needs {what}', { what: esc(g.need) }) : ''}</div><div class='m'>${T('{n} TP. Harder species cost far more. You can save tradition points towards it.', { n: g.cost })}</div>">${g.ok ? '' : '🔒 '}${T('Domesticate {n} TP', { n: g.cost })}</button>`; })()}</div>
        <div class="chips">${o.reason ? '' : chips(o)}</div></div>`).join('') : '<p class="small">' + T('None in your range.') + '</p>'}`;
    wireSubTabs(tc);
    tc.querySelectorAll('button[data-k]').forEach(b => b.onclick = () => { const dd = tracked(); if (dd && S.viewId == null && S.manageDom(dd, b.dataset.k)) { ui.techSig = ''; updateTracked(dd); } });
    tc.querySelectorAll('button[data-g]').forEach(b => b.onclick = () => { const dd = tracked(); if (dd && S.viewId == null && S.domesticateNow(dd, b.dataset.g)) { ui.techSig = ''; updateTracked(dd); } });
  }
  // ---- ancient-DNA view of your people: genome vs Y vs mtDNA, Y diversity, admixture pulses, ghosts, clines ----
  const fmtAgo = t => t < 0 ? T('{n} CE', { n: 2026 - Math.round(t) }) : I18n.ago(t) || (t >= 1e6 ? T('{n} Ma', { n: (t / 1e6).toFixed(2) }) : t >= 1000 ? T('{n} ka', { n: t >= 10000 ? Math.round(t / 1000) : (t / 1000).toFixed(1) }) : T('{n} y', { n: Math.round(t) }));
  const pctS = x => (x * 100).toFixed(x < 0.01 ? 2 : x < 0.1 ? 1 : 0) + '%';
  function updateUni(d) {
    const box = $('uniBox'); if (!box) return;
    const sig = d.id + '|' + Math.floor(S.t / 100) + '|' + d.lineage;
    if (sig === ui.uniSig) return;
    ui.uniSig = sig; box.innerHTML = uniHTML(d);
  }
  function uniHTML(d) {
    const linSpan = (k, x) => { const L = S.lin(+k); return L ? `<span style="color:${L.color}">${esc(S.linCommon(L))} ${pctS(x)}</span>` : ''; };
    const bar = v => `<div class="ancbar" style="height:9px">${Object.entries(v).sort((a, b) => b[1] - a[1]).map(([k, x]) => { const L = S.lin(+k); return L ? `<div style="width:${x * 100}%;background:${L.color}" title="${esc(S.linCommon(L))} ${pctS(x)}"></div>` : ''; }).join('')}</div>`;
    const kinds = [['auto', T('Genome'), T('Autosomal DNA: inherited from all of your ancestors.')], ['y', T('Y chromosome'), T('The father line, passed only from fathers to sons.')], ['mt', T('mtDNA'), T('The mother line, passed only from mothers to their children.')]];
    let h = kinds.map(([k, n, tip]) => { const v = S.ancOf(d, k); return `<div data-tip="${tip}" style="margin:3px 0"><div class="small" style="display:flex;justify-content:space-between;gap:6px"><span>${n}</span><span>${SEQ(Object.entries(v).sort((a, b) => b[1] - a[1]).filter(([, x]) => x > 0.001).slice(0, 3).map(([kk, x]) => linSpan(kk, x)))}</span></div>${bar(v)}</div>`; }).join('');
    // sex-biased admixture: a lineage's share of father lines differs from its share of mother lines
    const notes = [], Y = S.ancOf(d, 'y'), M = S.ancOf(d, 'mt');
    for (const k of new Set([...Object.keys(Y), ...Object.keys(M)])) {
      if (+k === d.lineage) continue;
      const y = Y[k] || 0, mt = M[k] || 0, L = S.lin(+k); if (!L || Math.max(y, mt) < 0.03) continue;
      const v = { lin: esc(S.linCommon(L)), y: pctS(y), mt: pctS(mt) };
      if (y - mt > 0.05 && y > 1.6 * mt) notes.push('♂ ' + T('Male-biased admixture: fathers from {lin}, local mothers. {lin} carry {y} of the Y chromosomes but {mt} of the mtDNA, like the steppe-related father lines of Bronze Age Europe.', v));
      else if (mt - y > 0.05 && mt > 1.6 * y) notes.push('♀ ' + T('Female-biased admixture: mothers from {lin}. {lin} carry {mt} of the mtDNA but {y} of the Y chromosomes: wives who married in, or captive women.', v));
    }
    if (notes.length) h += `<p class="small">${notes.join('<br>')}</p>`;
    // Y diversity
    const yc = S.yClan(d), P = yc.parts, yd = d.yDiv === undefined ? 1 : d.yDiv;
    const ytip = T('Effective father lines compared with mother lines. When patrilineal clans fight, whole father lines win or die out together and Y diversity collapses, as across Eurasia 7–5 ka (Zeng et al. 2018). States end clan warfare and it slowly recovers.')
      + '<br>' + T('Men among the people who marry in: {m}%; patrilineal clans: {c}%; warfare: {w}%; polygyny: {p}%; freedom from state order: {s}%', { m: Math.round((1 - S.femBias(d)) * 100), c: Math.round(P.clans * 100), w: Math.round(P.war / 1.5 * 100), p: Math.round(P.polygyny * 100), s: Math.round(P.states * 100) });
    h += `<div data-tip="${ytip}" style="margin:5px 0 2px"><div class="small" style="display:flex;justify-content:space-between"><span>${T('Y diversity (father lines vs mother lines)')} ⓘ</span><span>${DETAILS(Math.round(yd * 100) + '%', yd < 0.3 && T('bottleneck'))}</span></div><span class="meter trade"><i style="width:${Math.round(yd * 100)}%"></i></span></div>`;
    // admixture pulses: a compact timeline
    const ps = (d.pulses || []).filter(p => p.amt >= 0.003).map(p => Object.assign({ p }, S.pulseInfo(p))).sort((a, b) => b.date - a.date).slice(0, 8);
    if (ps.length) {
      const tMax = Math.max(...ps.map(x => x.p.t0)) * 1.1 + 100, W2 = 300, H2 = 30, x0 = 4, w = W2 - 8;
      const X = t => x0 + (1 - Math.sqrt(Math.max(0, t) / tMax)) * w;
      const rects = ps.map((x, i) => { const L = S.lin(x.p.src), a = X(x.p.t0), b = Math.max(a + 2.5, X(x.p.t1)); return `<rect x="${a.toFixed(1)}" y="${3 + (i % 3) * 6}" width="${(b - a).toFixed(1)}" height="5" rx="1.5" fill="${L ? L.color : '#888'}" opacity="${(0.45 + 0.55 * Math.min(1, Math.sqrt(x.p.amt / 0.2))).toFixed(2)}"><title>${esc(x.p.nm || '')}</title></rect>`; }).join('');
      const ticks = [tMax / 1.1, tMax / 4, tMax / 16, 0].map(t => `<text x="${Math.min(W2 - 14, Math.max(14, X(t))).toFixed(1)}" y="${H2 - 1}" text-anchor="middle" font-size="7.5" fill="#8b98ad">${esc(t ? fmtAgo(Math.round(t / 100) * 100) : T('now'))}</text>`).join('');
      h += `<div class="small" data-tip="${T('When genes from other peoples entered your ancestry, dated from the length of foreign DNA stretches: brief mixing reads as a dated pulse, long mixing as continuous gene flow. ♂/♀: brought mostly by men or by women.')}" style="margin-top:5px">${T('Admixture timeline')} ⓘ</div><svg viewBox="0 0 ${W2} ${H2}" style="width:100%;height:auto;display:block">${rects}<line x1="${x0}" x2="${x0 + w}" y1="21.5" y2="21.5" stroke="#8b98ad55"/>${ticks}</svg>`;
      h += '<div class="small">' + ps.map(x => {
        const L = S.lin(x.p.src), who = x.p.nm && L && x.p.nm !== S.linCommon(L) ? `${esc(S.linCommon(L))} (${esc(x.p.nm)})` : esc(L ? S.linCommon(L) : x.p.nm || '?');
        const span = x.dur >= 10000 ? T('~{n} kyr', { n: Math.round(x.dur / 1000) }) : T('~{n} centuries', { n: Math.max(1, Math.round(x.dur / 100)) });
        const how = x.kind === 'pulse' ? T('a pulse ~{t} (over {span})', { t: fmtAgo(Math.round(x.date / 100) * 100), span }) : x.kind === 'ongoing' ? T('gene flow since ~{t}, still going on', { t: fmtAgo(Math.round(x.p.t0 / 100) * 100) }) : T('continuous gene flow ~{a}–{b}', { a: fmtAgo(Math.round(x.p.t0 / 100) * 100), b: fmtAgo(Math.round(x.p.t1 / 100) * 100) });
        const sex = x.sex === 'male' ? '♂ ' + T('male-biased') : x.sex === 'female' ? '♀ ' + T('female-biased') : '';
        return `<span style="color:${L ? L.color : '#888'}">■</span> ${who}: ${SEQ(how, T('{n} introduced', { n: pctS(x.p.amt) }), sex)}`;
      }).join('<br>') + '</div>';
    }
    // ghost populations
    const gh = S.ghostsFor(d);
    if (gh.length) h += `<p class="small" data-tip="${T('Geneticists found ghost populations in the statistics of living genomes before any of their bones were sequenced, such as the Ancient North Eurasians later found at Mal\'ta. They are named after the region and kind of people they must have been.')}">👻 ${gh.map(g => T('{pct} from {label} (the vanished {name})', { pct: g.intro ? T('{n} introduced', { n: pctS(g.pct) }) : pctS(g.pct), label: esc(g.label), name: esc(g.name) })).join('<br>👻 ')}</p>`;
    // clines across the region
    const cl = [['auto', T('the genome')], ['y', T('Y chromosomes')], ['mt', T('mtDNA')]].map(([k, n]) => { const c = S.ancestryCline(d.region, k); if (!c || !S.lin(c.k)) return ''; const lo = c.axis === 'ns' ? (c.up ? T('south') : T('north')) : (c.up ? T('west') : T('east')), hi = c.axis === 'ns' ? (c.up ? T('north') : T('south')) : (c.up ? T('east') : T('west'));
      return T('Share of {what} from {lin} runs from {lo} in the {dlo} to {hi} in the {dhi} ({n} peoples)', { lin: esc(S.linCommon(S.lin(c.k))), what: n, lo: pctS(c.lo), hi: pctS(c.hi), dlo: lo, dhi: hi, n: c.n }); }).filter(Boolean);
    if (cl.length) h += `<details class="sect small" id="clineSect"${ui.clineClosed ? '' : ' open'}><summary data-tip="${T('Ancestry gradients among the peoples of your region, as ancient DNA traces the spread of farmers or herders. The Ancestry map layer can show the genome, Y chromosomes or mtDNA.')}">↗ ${T('Clines across {region}:', { region: W.REGIONS[d.region] })}</summary>${cl.join('<br>')}</details>`;
    // replacement waves in this region
    const wv = S.reichState().waves.filter(x => x.r === d.region).slice(-3);
    if (wv.length) h += `<p class="small">${wv.map(x => '⟳ ' + T('~{t}: ~{pct}% of the ancestry here replaced by people descended from {people}{plague}', { t: fmtAgo(Math.round(x.t / 100) * 100), pct: x.pct, people: esc(x.people), plague: x.plague ? T(', amid an epidemic') : '' })).join('<br>')}</p>`;
    return h;
  }
  // survival curve and reproduction (life table)
  function lifeHTML(d) {
    const L = S.lifeTable(d), W2 = 300, H2 = 92, x0 = 26, y0 = 6, w = W2 - x0 - 8, h = H2 - 22;
    const maxAge = L.ages[L.ages.length - 1];
    const X = a => x0 + a / maxAge * w, Y = v => y0 + (1 - v) * h;
    const pts = L.ages.map((a, i) => X(a).toFixed(1) + ',' + Y(L.lx[i]).toFixed(1)).join(' ');
    const survivalPct = v => v < 0.001 ? '&lt;0.1%' : (100 * v).toFixed(v < 0.1 ? 1 : 0) + '%';
    const lab = (maxAge >= 200 ? [15, 100, 200, 300] : [15, 50, 80, 100]).map(a => { const i = L.ages.indexOf(a); return `<g><circle cx="${X(a)}" cy="${Y(L.lx[i])}" r="2.2"/><text x="${X(a)}" y="${Y(L.lx[i]) - 5}">${survivalPct(L.lx[i])}</text></g>`; }).join('');
    const ax = [0, 1, 2, 3, 4].map(tick => tick * maxAge / 4).map(a => `<text class="ax" x="${X(a)}" y="${H2 - 4}">${a}</text>`).join('') + [0, 0.5, 1].map(v => `<line x1="${x0}" x2="${x0 + w}" y1="${Y(v)}" y2="${Y(v)}"/><text class="ay" x="${x0 - 4}" y="${Y(v) + 3}">${v * 100}</text>`).join('');
    return `<div class="stats">
        <div><span>${T('First period (menarche)')}</span><span>~${T('{n} yrs', { n: L.menarche.toFixed(1) })}</span></div><div><span>${T('Menopause')}</span><span>${L.menopause ? '~' + T('{n} yrs', { n: L.menopause }) : T('none')}</span></div>
        <div><span>${T('Chance of reaching 100')}</span><span>${survivalPct(L.lx[L.ages.indexOf(100)])}</span></div>${L.menopause ? `<div><span>${T('Fertility starts declining')}</span><span>~${T('{n} yrs', { n: Math.round(L.taperAge) })}</span></div>` : ''}
        <div><span>${T('Earliest first birth')}</span><span>~${T('{n} yrs', { n: L.firstBirth.toFixed(1) })}</span></div><div><span>${T('Interval between births')}</span><span>~${T('{n} yrs', { n: L.ibi.toFixed(1) })}</span></div>
        <div><span>${T('Births per woman')}</span><span>${L.births.toFixed(1)}</span></div><div><span>${T('Children reaching 15')}</span><span>${L.surviving.toFixed(1)}</span></div>
        <div><span>${T('Life expectancy at birth')}</span><span>${T('{n} yrs', { n: L.e0.toFixed(0) })}</span></div><div><span>${T('… at 15')}</span><span>+${T('{n} yrs', { n: L.e15.toFixed(0) })}</span></div>
        <div data-tip="${T('Yearly growth with room to spare, from births, survival and generation length; below zero a people cannot replace itself. Crowding slows it to nothing at carrying capacity; beyond that, hunger kills.')}"><span>${T('Growth with room to spare')} ⓘ</span><span>${(S.vitals(d).r * 100 >= 0 ? '+' : '') + (S.vitals(d).r * 100).toFixed(2)}%/${T('yr')}</span></div><div><span>${T('Parasite burden')}</span><span>${Math.round(L.para * 100)}%</span></div>${demoRows(d)}
      </div>
      <div class="lbl" style="margin-top:4px" data-tip="${T('Share of people born who are still alive at each age (a Siler hazard model fitted to the mortality model). Hadza and !Kung foragers: ~60% reach 15, and those who do live on average to their 60s.')}">${T('Survival by age')} ⓘ</div>
      <svg class="lifecurve" viewBox="0 0 ${W2} ${H2}">${ax}<polyline points="${pts}"/>${lab}</svg>`;
  }
  // the demographic transition: stage, and the shares of young adults and of the old (S.demography)
  function demoRows(d) {
    const G = S.demography ? S.demography(d) : null; if (!G) return '';
    const st = S.DEMO_STAGES[G.stage] || S.DEMO_STAGES[1], pc = v => Math.round(v * 100) + '%';
    return `<div data-tip="${T(st.d)} ${T('Health reaching this people {h}, family-size transition {f}.', { h: pc(G.h), f: pc(G.f) })}"><span><span data-icon="stat-demographic-transition"></span> ${T('Demographic transition')} ⓘ</span><span>${DETAILS(T(st.n), G.stage + '/4')}</span></div>`
      + `<div data-tip="${T('Young adults, 15–29. A youth bulge (deaths have fallen, births not yet) fills armies and feeds unrest.')}"><span><span data-icon="stat-youth-bulge"></span> ${T('Aged 15–29')} ⓘ</span><span>${pc(G.youth)}</span></div>`
      + `<div data-tip="${T('People over 65. An ageing people raises fewer soldiers and pays less tax.')}"><span><span data-icon="stat-ageing"></span> ${T('Aged 65+')} ⓘ</span><span>${pc(G.old)}</span></div>`;
  }
  function sparkline(d) {
    const h = d.hist || [];
    const el = $('spark'); if (!el) return;
    if (h.length < 3) { el.innerHTML = ''; return; }
    const pts = h.slice(-120), t0 = pts[0][0], t1 = pts[pts.length - 1][0];
    const mx = Math.max(...pts.map(p => Math.log10(p[1] + 10))), mn = Math.min(...pts.map(p => Math.log10(p[1] + 10)));
    const path = pts.map((p, i) => ((t0 - p[0]) / Math.max(1, t0 - t1) * 300).toFixed(1) + ',' + (28 - (Math.log10(p[1] + 10) - mn) / Math.max(0.01, mx - mn) * 24).toFixed(1)).join(' ');
    el.innerHTML = `<div class="lbl">${T('Population ({from} → now)', { from: fmtShort(Math.round(t0)) })}</div><svg viewBox="0 0 300 30" preserveAspectRatio="none"><polyline points="${path}" fill="none" stroke="#4fb3e8" stroke-width="1.5" vector-effect="non-scaling-stroke"/></svg>`;
  }
  function helpModal() {
    const was = ui.speed; setSpeed(0);
    modal(`<h2>${T('Controls')}</h2><ul>
      <li>${T('<b>Drag</b> rotate, <b>scroll</b> zoom, <b>click</b> a population to guide it, <b>Shift+click</b> or <b>T</b> (while hovering) to switch to another')}</li>
      <li>${T('<b>Space</b> pause, <b>1–4</b> speed, <b>5</b> fast-forward to the next opportunity, <b>F</b> fly to your people, <b>E</b> voyage reach map, <b>M</b> / <b>Shift+M</b> next / previous map layer')}</li>
      <li>${T('<b>Ctrl+S</b> save / load, <b>Esc</b> close the reach map or dialogs, <b>?</b> this help')}</li>
      <li>${T('Wars, trade and migrations happen on their own. The Society tab shows the pressures behind them: shape them through your people\'s traits, skills, beliefs and openness.')}</li>
      <li>${T('Tick <b>“Pause on my events”</b> to stop automatically when something important happens to your people.')}</li></ul>`, [{ label: T('Close'), pri: true, fn: () => setSpeed(was) }]);
  }

  // ---------------- per-frame ----------------
  let lastPanel = 0;
  // fast-forward to the next opportunity (speed 5): full speed until your people can do something they could not before —
  // a skill comes within reach or becomes affordable, enough EP for any trait step (or the bank nearly full), a trait starts
  // to matter, a warning turns red, a land bridge opens nearby or a branch can be followed (S.ffStop) — then pause and say why
  function ffSig(d) {
    const avail = new Set(), afford = new Set(), red = new Set(), rel = new Set();
    for (const Tc of S.TECHS) { if (Tc.dom || d.techs.level(Tc.id) >= 0.5 || Tc.req(d) || S.techIdle(d, Tc.id)) continue; avail.add(Tc.id); if (d.CP >= S.techCost(d, Tc.id)) afford.add(Tc.id); }
    let need = 0; for (const k of S.TRAIT_KEYS) { if (!Bio.rel(d, k)) continue; rel.add(k); if (!S.traitReq(d, k, 1)) need = Math.max(need, S.traitCost(d, k, 1)); }
    for (const w of trouble(d)) if (w.lvl === 'red') red.add(w.k + '|' + w.text);
    return { id: d.id, avail, afford, red, rel, epAll: need > 0 && d.EP >= need, epFull: d.EP >= 36 };
  }
  function ffCheck() {
    if (ui.speed !== 5) return;
    const d = tracked(); if (!d || S.viewId != null) return;
    const sg = ffSig(d), b = ui.ff;
    if (!b || b.id !== d.id) { ui.ff = sg; S.ffStop = null; return; }
    const fresh = (A, B) => { for (const x of A) if (!B.has(x)) return x; return null; };
    let why = S.ffStop || null, x;
    if (!why && (x = fresh(sg.avail, b.avail))) why = T('New skill within reach: {skill}', { skill: S.TECH[x].n });
    if (!why && (x = fresh(sg.afford, b.afford))) why = T('Enough tradition points for {skill}', { skill: S.TECH[x].n });
    if (!why && (x = fresh(sg.rel, b.rel))) why = T('A trait now matters: {trait}', { trait: S.TRAITS[x].n });
    if (!why && (x = fresh(sg.red, b.red))) why = T('Warning: {w}', { w: x.split('|')[1] });
    if (!why && sg.epFull && !b.epFull) why = T('Evolution points nearly full');
    else if (!why && sg.epAll && !b.epAll) why = T('Enough evolution points for any trait step');
    for (const k of ['avail', 'rel', 'red']) for (const v of b[k]) sg[k].add(v); /* once seen in this run, a flickering option does not stop it again */
    ui.ff = sg;
    if (!why) return;
    S.ffStop = null; setSpeed(0); ui.ffMsg = why;
    $('date').classList.add('flash'); setTimeout(() => $('date').classList.remove('flash'), 1500);
  }
  function frame() {
    const now = performance.now();
    if (now - lastPanel > 250) {
      lastPanel = now;
      ffCheck();
      updateTop();
      refreshTracked();
    }
    drawBottom();
  }

  // ---------------- naming and colouring your people ----------------
  function editPeople() {
    const d = tracked(); if (!d) return;
    const L = S.lin(d.lineage), col = d.customColor || L.color;
    const gen = d.customName ? null : d.name;
    modal(`<h2>${T('Your people')}</h2>
      <label class="edrow">${T('Name')}<input id="edName" type="text" maxlength="40" value="${esc(d.customName || d.name)}"></label>
      <label class="edrow">${T('Colour on the map')}<input id="edCol" type="color" value="${/^#[0-9a-f]{6}$/i.test(col) ? col : '#38d9ff'}"></label>
      <p class="small">${T('Only your people are renamed; their lineage keeps its name. Reset restores the generated name and lineage colour.')}</p>`,
      [{ label: T('Reset'), fn: () => { d.customName = null; d.customColor = null; S.renameDeme && S.renameDeme(d); ui.built = null; refreshTracked(); } },
       { label: T('Cancel') },
       { label: T('Save'), pri: true, fn: () => {
         const nm = ($('edName').value || '').trim(), c = $('edCol').value;
         const before = d.name;
         d.customName = nm && nm !== (gen || '') ? nm.slice(0, 40) : (nm ? d.customName : null);
         if (nm && nm !== before) d.customName = nm.slice(0, 40);
         d.customColor = c && c.toLowerCase() !== String(L.color).toLowerCase() ? c : null;
         if (d.customName) { d.name = d.customName; d.label = d.customName; }
         if (d.customName && d.customName !== before) S.log('record', T('{old} now call themselves {name}.', { old: before, name: d.customName }), d.lat, d.lon, false);
         ui.built = null; refreshTracked();
       } }]);
    setTimeout(() => { const i = $('edName'); if (i) { i.focus(); i.select(); } }, 30);
  }
  // ---------------- reach map: what will happen at a destination, and why ----------------
  function reachInfo(d, c, pl) {
    pl = pl || S.planExpedition(d, c);
    const where = W.REGIONS[W.region[c]];
    if (!W.land[c]) return { head: '⛵ ' + T('Open sea'), body: T('Blue: within your craft\'s range. Orange: beyond it.'), line: T('Open sea') };
    if (d.dens[c] > 2) return { head: '⛵ ' + where, body: T('Your people already live here.'), line: where };
    if (d.id === S.trackedId && d.policy.destinations && !S.settlementPreference(d.policy.destinations, c))
      return { head: where, line: DETAILS(where, T('Avoid')), body: T('Your settlement preferences exclude this destination from automatic migration. You can still sponsor an expedition here.') };
    const vp = S.voyagePressure(d), cap = S.effCap(d);
    if (pl.gap === undefined || (!pl.gap && pl.reason)) return { head: '⛵ ' + where, body: esc(pl.reason || T('Too far: no route found.')), line: DETAILS(where, pl.reason) };
    if (!pl.gap) return { head: '🚶 ' + where, line: DETAILS(where, T('reachable overland')),
      body: T('Reachable overland ({n} cells). Your people spread here on their own as they grow, if they can live there; Dispersal speeds it up.', { n: pl.over }) };
    if (pl.gap > cap) return { head: '⛵ ' + where, line: DETAILS(where, T('beyond your craft')),
      body: T('{n} cells of open sea: beyond your craft (reach {c}).', { n: pl.gap, c: cap }) + ' ' + (pl.gap <= 3 ? T('Dugout boats would reach it.') : pl.gap <= cap + 2 ? T('Strong divers or a sea-going people could stretch a voyage this far.') : T('Only ocean navigation (outriggers and sail) reaches this far.')) };
    const rate = vp.reason ? null : Math.round((1 - Math.exp(-vp.p / 10)) * 1000) / 10;
    return { head: '⛵ ' + where, line: DETAILS(where, T('a voyage would land ≈ {p}% of the time', { p: Math.round(pl.chance * 100) })),
      body: T('{n} cells of open sea, within your craft\'s range. A voyage would land ≈ {p}% of the time.', { n: pl.gap, p: Math.round(pl.chance * 100) }) + ' '
        + (rate === null ? T('No voyages now: {r}.', { r: vp.reason }) : T('Voyages set out on their own (now {r}% per century) and head for empty coasts like this one.', { r: rate })) };
  }
  function reachCard(c) {
    const d = tracked(); if (!d) return;
    const R = reachInfo(d, c), vp = S.voyagePressure(d);
    const PL = { craft: T('seaworthy craft'), crowding: T('crowding'), dispersal: T('dispersal policy'), sealife: T('fishing & diving'), calling: T('wayfinders & sea lore') };
    const chips = Object.entries(vp.parts || {}).filter(([, v]) => Math.abs(v) >= 0.005).map(([k, v]) => fxChip(v, PL[k] || k)).join(' ');
    const sp = S.sponsorPlan && S.viewId == null ? S.sponsorPlan(d, c) : null, saving = !!(d.expGoal && d.expGoal.c === c);
    const spHtml = !sp ? '' : `<div class="lbl">${T('Sponsored expedition')}</div><p class="small">${T('Tradition points can outfit and provision a party well enough that it arrives. The price rises with the open sea to cross, steeply with every cell beyond your craft, with distance overland, with poor odds for an unaided voyage and with the size of your people.')}</p>`
      + (sp.reason ? `<p class="small">⛔ ${esc(sp.reason)}</p>` : `<p><button id="rcGo" class="pri" ${d.CP < sp.cost ? 'disabled' : ''}>⛵ ${T('Send settlers: {n} TP', { n: sp.cost })}</button>${d.CP < sp.cost ? ` <button id="rcSave">${saving ? T('Stop saving') : T('Save towards it')}</button> <span class="small">${needCP(d, sp.cost)}${saving ? ' ' + T('Your people are saving towards this.') : ''}</span>` : ''}</p>`);
    // a state you rule sends its own expeditions: its own pause between them, its own price, apart from your people's voyages
    const SP = typeof States !== 'undefined' && S.viewId == null && States.playerId != null ? States.by(States.playerId) : null;
    const stPl = SP && SP.died === null && States.expeditionPlan ? States.expeditionPlan(SP, c) : null;
    const stHtml = !stPl ? '' : `<div class="lbl">${T('Expedition from {p}', { p: esc(SP.name) })}</div><p class="small">${T('Your state fits out its own ships and soldiers, apart from your people\'s voyages.')}</p>`
      + (stPl.reason || !stPl.cells.length ? `<p class="small">⛔ ${esc(stPl.reason || T('Beyond the reach of your roads and ships'))}</p>`
        : `<p><button id="rcState" class="pri" ${(States.statecraftOf ? States.statecraftOf() : 0) < stPl.cost ? 'disabled' : ''}>${stPl.sea > 0 ? T('⛵ Found a colony') : T('🚩 Send an expedition')}: ${T('{n} statecraft', { n: stPl.cost })}</button> <span class="small">${T('Left to itself a venture like this succeeds about {p}% of the time.', { p: Math.round(stPl.chance * 100) })}</span></p>`);
    const lev = [T('Dispersal: how readily your people move into new land and send out settlers.'), T('Boats (skill): sea-going boats reach 3 cells of open sea and are needed to cross out of sight of land (Sahul); ocean navigation far more.'),
      T('Diving ≥ 60% or a sea-going destiny: a voyage reaches one cell further each.'), T('Fishing and kayaks: more sea-going life, more voyages.')];
    modal(`<h2>${R.head}</h2><p>${R.body}</p>
      <div class="lbl">${T('Voyages from your people')}</div>
      <p class="small">${vp.reason ? '⛔ ' + esc(vp.reason) : T('About {r}% chance per century that settlers set out for an empty coast.', { r: Math.round((1 - Math.exp(-vp.p / 10)) * 1000) / 10 })} ${T('Craft reach: {c} cells of open sea.', { c: S.effCap(d) })}</p><p>${chips}</p>
      <div class="lbl">${T('What you can do')}</div><ul class="small">${lev.map(x => '<li>' + x + '</li>').join('')}</ul>
      <label class="reachdisp">${T('Dispersal')} <input type="range" id="rcDisp" min="0.3" max="2" step="0.05" value="${d.policy.disperse}"><span id="rcDispV">${policyValue(d.policy.disperse)}</span></label>
      ${stHtml}${spHtml}
      <p class="small">${T('Otherwise migration and voyages set out on their own: they follow from your people\'s numbers, craft and skills.')}</p>`, [{ label: T('Close') }]);
    { const sb = $('rcState'); if (sb) sb.onclick = () => { if (States.expedition(SP, c, true)) { $('modal').classList.remove('show'); if (States.ui) { States.ui.expCache = null; States.ui.sig = ''; } } }; }
    { const go = $('rcGo'), sv = $('rcSave');
      if (go) go.onclick = () => { const dd = tracked(); if (dd && S.sponsor(dd, c)) { $('modal').classList.remove('show'); updateTracked(dd); } };
      if (sv) sv.onclick = () => { const dd = tracked(); if (!dd) return; if (dd.expGoal && dd.expGoal.c === c) delete dd.expGoal; else dd.expGoal = { c, cost: sp.cost }; reachCard(c); }; }
    const sl = $('rcDisp'); if (sl) sl.oninput = () => { const dd = tracked(); if (!dd) return; dd.policy.disperse = +sl.value; $('rcDispV').textContent = policyValue(+sl.value); if ($('pDisp') && S.viewId == null) { $('pDisp').value = sl.value; $('pDispV').textContent = policyValue(+sl.value); } };
  }
  // ---------------- inspecting other populations ----------------
  function inspect(id) {
    const x0 = S.deme(id); if (!x0 || !x0.alive) return;
    if (id !== (S.viewId ?? S.trackedId)) window.GameAudio?.cueEffect('select');
    if (id === S.trackedId) { S.viewId = null; ui.built = null; refreshTracked(); return; }
    S.viewId = id; ui.built = null; refreshTracked();
    return;
    // (older modal card kept below for reference; unreachable)
    const x = x0;
    const me = tracked(), L = S.lin(x.lineage), tr = x.traits, so = S.SOCIAL[x.social];
    const pct = v => Math.round(v * 100) + '%';
    const row = (k, v) => `<div><span>${k}</span><span>${v}</span></div>`;
    const bar = (k, f) => `<div class="insbar"><span>${S.TRAITS[k].n}</span><i><b style="width:${Math.round(clamp01(f) * 100)}%"></b></i></div>`;
    const tf = k => { const def = S.TRAITS[k]; return (tr[k] - def.min) / (def.max - def.min); };
    const skills = S.TECHS.filter(Tc => x.techs.level(Tc.id) >= 0.5);
    const doms = [...(x.dom || [])].map(k => (k.startsWith('c:') ? Bio.CROPS : Bio.ANIMALS)[k.slice(2)]).filter(Boolean);
    const arch = [...x.arche].map(a => Bio.ARCH[a]).filter(Boolean);
    const polities = (typeof States !== 'undefined' && States.alive) ? States.alive().filter(P => P.deme === x.id) : [];
    // relations with your people
    let rel = [];
    if (me && me !== x) {
      const war = S.atWar(me, x), trade = (me.trade || []).some(t => t.target === x.id);
      const shared = S.getD ? Math.round(S.getD(me.id, x.id) * 100) : null;
      rel = [war ? T('At war with your people') : trade ? T('Trading with your people') : x.lineage === me.lineage ? T('Your own lineage') : T('Another lineage'),
        shared !== null ? T('~{n} kyr of separation from your people', { n: shared }) : ''];
    }
    const html = `<h2><span class="sw" style="background:${L.color};display:inline-block;width:12px;height:12px;border-radius:3px;margin-right:6px"></span>${esc(x.name)}</h2>
      <p class="small">${DETAILS(SEQ(esc(S.linName(L)), W.REGIONS[x.region]), rel)}</p>
      <div class="stats">${row(T('Population'), fmtPop(x.total))}${row(T('Mating system'), esc(so.n))}${row(T('Belief'), x.belief ? Bio.BELIEFS[x.belief].ic + ' ' + Bio.BELIEFS[x.belief].n : T('none'))}${row(T('Skills'), skills.length)}</div>
      ${arch.length ? `<div class="lbl">${T('Destinies')}</div><p>${SEQ(arch.map(a => a.ic + ' ' + esc(a.n)))}</p>` : ''}
      <div class="lbl">${T('Traits')}</div>${['brain', 'language', 'body', 'aggression', 'tame', 'longevity', 'sociality', 'dimorph'].filter(k => S.TRAITS[k]).map(k => bar(k, tf(k))).join('')}
      <div class="lbl">${T('Appearance')}</div>${looksHTML(Bio.appearance(x), null)}
      <div class="lbl">${T('Skills')}</div><p class="insskills">${skills.length ? skills.map(Tc => `<span data-tip="${esc(Tc.n)}">${skillIcon(Tc.id)}</span>`).join('') : T('none')}</p>
      ${doms.length ? `<div class="lbl">${T('Domesticates')}</div><p>${SEQ(doms.map(def => def.ic + ' ' + esc(def.n)))}</p>` : ''}
      ${polities.length ? `<div class="lbl">${T('States they rule')}</div><p>${polities.map(P => `<button data-pol="${P.id}">🏛 ${esc(P.name)}</button>`).join(' ')}</p>` : ''}`;
    modal(html, [{ label: T('Close') }, { label: T('Guide this population'), fn: () => { S.track(x.id); Render.flyTo(x.lat, x.lon); } }]);
    $('modalCard').classList.add('inspect');
    $('modalCard').querySelectorAll('button[data-pol]').forEach(b => b.onclick = () => {
      const ST = States; $('modal').classList.remove('show');
      if (ST.ui) { ST.ui.viewId = +b.dataset.pol === (ST.playerId || null) ? null : +b.dataset.pol; ST.ui.sig = ''; }
      const P = ST.by ? ST.by(+b.dataset.pol) : null; if (P) Render.flyTo(W.lat[P.cap], W.lon[P.cap]);
      const tb = $('tabRealmBtn'); if (tb) tb.click();
    });
  }
  return { helpModal, init, frame, intro, restart, saveSlots: SLOTS, saveTo, saveMetas, loadFrom, deleteSave, cellTip, showTip, hideTip, ui, SITES, fmtDate, fmtShort, legend, renderLegend, fillAncLin, ancPick, setSpeed, inspect, reachInfo, reachCard };
})();
