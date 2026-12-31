// The 1 CE scenario. Load before history-starts.js and call configure(START['1ce']).
// Coordinates are geographic [latitude, longitude]. Every ring is a separate filled
// exterior; the engine clips to land. Overlaps at uncertain frontiers are intentional.
// Parts are bounding boxes for the census API. ownerAt combines geographic rings
// with the explicit one-degree raster exceptions in H.gridAssignments.
// Populations are in millions. People targets and state targets describe overlapping
// populations, so never sum the two ledgers. A local target is an allocation for
// gameplay unless a census or a published reconstruction is explicitly identified.
// Empty language lists and null ruler/house values mean insufficient evidence.
// Colours are editorial swatches inspired by ancient pigments, not attested flags.
'use strict';
var HistoryAncientAtlas = (() => {
  const sources = {
    earlyCities: ['M. L. Smith, The Archaeology of South Asian Cities', 'https://anthro.ucla.edu/wp-content/uploads/2025/11/2006SmithJARSouthAsianCities.pdf'],
    gangesCoins: ['University of Lucknow, Pre-Gupta Indigenous Powers: Ayodhya and Kausambi', 'https://udrc.lkouniv.ac.in/Content/DepartmentContent/SM_3c2bfde7-bcf3-4ca3-9033-825b46e32069_1.pdf'],
    civicCoins: ['University of Lucknow, City States in Ancient India', 'https://www.lkouniv.ac.in/site/writereaddata/siteContent/202004021930364067prashant_sriv_AIH_City_states.pdf'],
    sibi: ['IGNCA, coins of the Sibi community at Madhyamika', 'https://ignca.gov.in/Asi_data/47211.pdf'],
    deltaCities: ['H. P. Ray, Beyond National Boundaries: The Sea, Identity and History', 'https://iks.iitgn.ac.in/wp-content/uploads/2017/01/Beyond-National-Boundaries-Introduction-to-The-Sea-Identity-and-History-HP-Ray.pdf'],
    deccanCities: ['IGNOU, Early Historic Cities: the Andhra delta settlements', 'https://egyankosh.ac.in/bitstream/123456789/44410/1/Unit-11.pdf'],
    banavasi: ['U. Suvrathan, Complexity on the Periphery: A Study of Regional Organization at Banavasi', 'https://deepblue.lib.umich.edu/bitstream/2027.42/97865/1/uthara_1.pdf'],
    deltaSurvey: ['M. Stark, Pre-Angkorian Settlement Trends in the Mekong Delta', 'https://journals.lib.washington.edu/index.php/BIPPA/article/view/11998'],
    colchis: ['Strabo, Geography 11.2.17-18, Phasis and the succession in Colchis', 'https://penelope.uchicago.edu/Thayer/E/Roman/Texts/Strabo/11B*.html'],
    pontus: ['Strabo, Geography 12.3.29-31, Trapezus and the royal residence at Kabeira', 'https://penelope.uchicago.edu/Thayer/E/Roman/Texts/Strabo/12C*.html'],
    ponticSites: ['Barrington Atlas, Map 87 directory, Pontus-Phasis', 'https://assets.press.princeton.edu/B_ATLAS/BATL087_.pdf'],
    mtskheta: ['A Rich Burial from Mtskheta (Caucasian Iberia), Phasis 7', 'https://ghss.ug.edu.ge/storage/themes/August2025/y73oM57nXi8lA66Tzl1X.pdf'],
    albania: ['Encyclopaedia Iranica, Albania, including Pliny on Cabalaca', 'https://www.iranicaonline.org/articles/albania-iranian-aran-arm/'],
    qabala: ['Ancient Gabala City, archaeological areas in the UNESCO tentative listing', 'https://whc.unesco.org/en/tentativelists/6778/'],
    iceni: ['British Numismatic Journal, Wickham Market hoard and the middle-phase East Anglian coinage', 'https://www.britnumsoc.org/publications/Digital%20BNJ/pdfs/2010_BNJ_80.pdf'],
    corieltavi: ['British Numismatic Journal, Coins in Context: Iron Age South-East Leicestershire', 'https://www.britnumsoc.org/publications/Digital%20BNJ/pdfs/2007_BNJ_77_4.pdf'],
    leicester: ['Cooper, Johnson and Sterry, the Soar oppidum and the later civitas capital', 'https://intarch.ac.uk/journal/issue50/10/1.html'],
    marcomanni: ['Velleius Paterculus 2.108-109, Maroboduus and the Marcomanni', 'https://penelope.uchicago.edu/Thayer/E/Roman/Texts/Velleius_Paterculus/2D*.html'],
    bohemia: ['Archeologicke rozhledy 58 (2006), the campaign of AD 6 and the Bohemian Basin', 'https://www.arup.cas.cz/wp-content/uploads/2010/11/2006_3.pdf'],
    cherusci: ['Gieseke, on Cheruscan relations with Rome under Augustus and his successors', 'https://journals.ub.uni-heidelberg.de/index.php/deimos/article/download/112743/108412'],
    mexicoBasin: ['INAH, Preclásico in the Central Highlands', 'https://lugares.inah.gob.mx/es/taxonomy/term/56111?page=2'],
    cholula: ['INAH, the Preclassic in central Mexico', 'https://lugares.inah.gob.mx/es/museos-inah/exposiciones.html?collection=sala_archivos&file=sala_archivo&id=9920&task=download&xi=0'],
    mayaLowlands: ['Gunn et al., The Political Geography of Long-Distance Exchange in the Elevated Interior Region', 'https://libres.uncg.edu/ir/uncg/f/J_Gunn_Political_2020.pdf'],
    xulnal: ['Mejía et al., Exploraciones arqueológicas en Xulnal', 'https://miradorbasin.com/wp-content/uploads/2017/06/Mejia-etal-2005.-Exploraciones-arqueologicas-Xulnal.pdf'],
    lamanai: ['York University, excavations at Lamanai', 'https://www.yorku.ca/anthro/belize/what-we-know.html'],
    izapa: ['Rosenswig et al., Izapa and the Soconusco Region in the First Millennium A.D.', 'https://www.cambridge.org/core/journals/latin-american-antiquity/article/abs/izapa-and-the-soconusco-region-mexico-in-the-first-millennium-ad/7118623894F607EA1EFA93314F7CA65E'],
    takalik: ["UNESCO, National Archaeological Park Tak’alik Ab’aj", 'https://whc.unesco.org/en/list/1663/'],
    year: ["The Met, The Year One","https://www.metmuseum.org/exhibitions/listings/2000/year-one"],
    rome: ["USF Maps ETC, Roman Empire at the death of Augustus, AD 14 (comparative boundary map)","https://etc.usf.edu/maps/pages/3600/3619/3619.htm"],
    cyrene: ["University of Bologna, Inscriptions of Greek Cyrenaica","https://igcyr.unibo.it/about"],
    gazetteer: ["NYU, Pleiades ancient-place gazetteer","https://isaw.nyu.edu/exhibitions/space/pleiades.html"],
    herod: ["Oxford Classical Dictionary, Herod Antipas","https://academic.oup.com/edited-volume/61673/chapter-abstract/548933893"],
    iran: ["Encyclopaedia Iranica, Phraates V","https://www.iranicaonline.org/articles/phraates-v/?generate_pdf=1"],
    garama: ["Daniels, excavations in the Fezzan","https://www.cambridge.org/core/journals/antiquaries-journal/article/abs/garamantes-of-fezzan-excavations-on-zinchecra-19657/333B25FF671330EBCF809EFBBDC23260"],
    aksum: ["Phillipson, Aksumite coinage","https://www.cambridge.org/core/books/abs/foundations-of-an-african-civilisation/aksumite-coinage/0D2270D6EF931063D9D1A983D826293D"],
    arabia: ["Epigraphic evidence for the kingdoms of South Arabia","https://academic.oup.com/book/12636/chapter/162564846"],
    britain: ["University of Warwick, Catuvellauni before Rome","https://warwick.ac.uk/fac/arts/classics/warwickclassicsnetwork/romancoventry/resources/interactions/rebellion/caratacus/"],
    calleva: ["University of Reading, Silchester excavations","https://research.reading.ac.uk/silchester/about/history-of-the-site/"],
    india: ["University of North Georgia, Ancient and Early Medieval India","https://web.ung.edu/media/university-press/World%20History%20Textbook-082817.pdf"],
    northIndianCoins: ["New History of the Indian People, Kuṇindas and Arjunāyanas, p. 31 (IGNCA)","https://ignca.gov.in/Asi_data/34835.pdf"],
    rohitaka: ["Archaeological Survey of India, Ancient India 9, Khokrā Koṭ and the Yaudheyas","https://nmma.nic.in/nmma/NAS1/nmma_doc/AI/Ancient%20India%209.pdf"],
    vidisha: ["Julia Shaw, Buddhist Landscapes in Central India, section on local polities and city coinage","https://www.routledge.com/Buddhist-Landscapes-in-Central-India-Sanchi-Hill-and-Archaeologies-of-Religious-and-Social-Change-c-Third-Century-BC-to-Fifth-Century-AD/Shaw/p/book/9781611323443"],
    mathura: ["The Numismatic Chronology of Mathura and its bearing on Art","https://ora.ox.ac.uk/objects/uuid%3A1b163a70-9b70-4886-8d0e-ed8fda0244e8/files/rcf95jb441"],
    kalinga: ["Smith and Mohanty, settlement at Sisupalgarh","https://doi.org/10.1080/00438243.2025.2604285"],
    tamil: ["Tamilakam, early historic sites and ports","https://www.iima.ac.in/sites/default/files/2024-03/Siddharth%20Premkumar%20IITK%20-%20God%20Gold%20Governance%20%281%29.pdf"],
    periplus: ["Periplus of the Erythraean Sea, mid-first-century sailing account","https://ignca.gov.in/Asi_data/35008.pdf"],
    lanka: ["A Comprehensive History of Sri Lanka","https://noolaham.net/project/999/99863/99863.pdf"],
    han: ["Li Feng, state and society under the Han","https://www.cambridge.org/core/books/abs/early-china/state-and-society-bureaucracy-and-social-orders-under-the-han-empire/6BF443CABC9FD0151F46F221A4FED99E"],
    steppe: ["Encyclopaedia Iranica, Kushan dynastic history","https://www.iranicaonline.org/articles/kushan-dynasty-i-history/"],
    silk: ["University of Washington, annotated Han Histories","https://depts.washington.edu/silkroad/texts/hhshu/hou_han_shu.html"],
    xianbei: ["J. Daniel Rogers, Inner Asian States and Empires: Theories and Synthesis, section on the Xianbei","https://repository.si.edu/bitstream/handle/10088/18890/anth_rogers_J_archaeol_res_2012.pdf"],
    upperTibet: ["John Vincent Bellezza, Antiquities of Zhang Zhung I, chronology of the archaic archaeological sites","https://texts.mandala.library.virginia.edu/text/volume-i-archaic-residential-monuments-antiquities-zhang-zhung"],
    sutlej: ["Mark Aldenderfer, Variation in mortuary practice on the early Tibetan plateau, upper Sutlej evidence","https://himalaya.socanth.cam.ac.uk/collections/journals/jiabr/pdf/JIABR_01_14.pdf"],
    korea: ["National Institute of Korean History, A History of Korea","https://contents.history.go.kr/resources/common/pdf/A%20History%20of%20Korea_The%20Understanding%20Korea%20Series.pdf"],
    pyu: ["UNESCO, Pyu Ancient Cities","https://whc.unesco.org/en/list/1444/"],
    mekong: ["The Met, Lost Kingdoms, glossary of sites","https://resources.metmuseum.org/resources/metpublications/pdf/Lost_Kingdoms_Hindu_Buddhist_Sculpture_of_Early_Southeast_Asia.pdf"],
    sahuynh: ["Lâm Thị Mỹ Dung, first-millennium settlements","https://his.ussh.vnu.edu.vn/uploads/his/puplication/2019_11/et31_lam-thi-my-dung.pdf"],
    yayoi: ["Yoshinogari Historical Park, site chronology","https://www.yoshinogari.jp/en/introduction/history/"],
    maya: ["The Met, Maya Area, 1–500 AD","https://www.metmuseum.org/ko/toah/ht/05/caa.html"],
    andes: ["The Met, Central and Southern Andes, 1–500 AD","https://www.metmuseum.org/toah/ht/05/sac.html"],
    viru: ["Spencer, Territorial expansion and primary state formation","https://pmc.ncbi.nlm.nih.gov/articles/PMC2867764/"],
    nasca: ["Vaughn and Van Gijseghem, origins of the Nasca cult at Cahuachi","https://www.sciencedirect.com/science/article/pii/S0305440306001737"],
    pukara: ["Museo Nacional de Arqueología, Pukará","https://mnaahp.cultura.pe/exposiciones/salas-permanentes/pukara"],
    niger: ["McIntosh and McIntosh, Jenne-jeno excavations","https://anthropology.rice.edu/sites/g/files/bxs3341/files/inline-files/djennemuseumsite.pdf"],
    woodland: ["UNESCO, Hopewell Ceremonial Earthworks","https://whc.unesco.org/en/list/1689"],
    pacific: ["Kirch, Demographic Expansion and Polynesian colonisation","https://escholarship.org/uc/item/0h58x5p2"],
    tacitus: ['Tacitus, Germania 40-46: the Suebi, Venethi, Aestii and Fenni', 'https://penelope.uchicago.edu/Thayer/E/Roman/Texts/Tacitus/Germania*.html'],
    foragers: ['Skoglund et al., Reconstructing Prehistoric African Population Structure (Cell 2017)', 'https://doi.org/10.1016/j.cell.2017.08.049'],
    pigments: ["Royal Society of Chemistry, ancient pigments","https://edu.rsc.org/resources/egyptian-materials-and-pigments/1621.article"],
    population: ["United Nations, The Determinants and Consequences of Population Trends, ch. II (1953)","https://digitallibrary.un.org/record/3926522/files/un_1953_determinantsandconsequencesofpopulationtrends.pdf"],
    limits: ["Guinnane, We Do Not Know the Population of Every Country in the World for the Past Two Thousand Years","https://doi.org/10.1017/S0022050723000293"],
    altitude: ["Beall, Two routes to functional adaptation: Tibetan and Andean high-altitude natives","https://pubmed.ncbi.nlm.nih.gov/17494744/"],
  };


  // Where state ownership gives little guidance, distinguish people separately.
  // A split transfers part of the parent's existing regional budget to each new
  // group. Added sites must therefore never create a second regional population.
  function configurePeoples(H) {
    const people = new Map(H.peoples.map(p => [p.id, p]));
    // o: optional replacements (t, d, b, tr) and additions (addT) for a people whose way of life differs from its parent's
    function split(parent, id, n, box, c, pop, languages, refs, o = {}) {
      const p = people.get(parent);
      const child = { ...p, id, n, box, c, pop, languages, refs, parent,
        t: o.t ? [...o.t] : [...new Set([...p.t, ...(o.addT || [])])], d: [...(o.d || p.d)], tr: { ...p.tr, ...(o.tr || {}) }, al: { ...p.al } };
      if (o.b) child.b = o.b;
      p.pop -= pop;
      H.peoples.push(child);
      people.set(id, child);
      return child;
    }
    const FARMS = ['cultivation', 'agriculture', 'pottery'];
    // Names: one to three words, the people's own or classical name where there is one, never "X of Y" or two peoples joined by
    // "and"; nothing that ages ("Early ..."), since the same people carry the name through the centuries of play.
    // Europe
    split('britons', 'hibernians', 'Irish', [51.3,55.6,-10.7,-5.3], [53.5,-8], 0.22, ['Early Celtic varieties'], ['britain']);
    split('thracians', 'dacians', 'Dacians', [44,48.5,20.5,29], [46,24.5], 1.3, ['Dacian'], ['rome']);
    split('thracians', 'illyrians', 'Illyrians', [41.8,46.5,15.5,21.5], [44,19], 1.0, ['Illyrian varieties','Latin','Greek'], ['rome','tacitus']);
    split('balts', 'finnougric', 'Finno-Ugric peoples', [57.5,66,23,60], [61,40], 0.5, ['Uralic varieties'], ['tacitus']);
    split('balts', 'venedi', 'Venedi', [48.5,53.3,18.5,32], [51,26], 0.35, [], ['tacitus'], { d: ['c:millet','c:wheat','a:cattle','a:pig','a:sheep','a:dog'] });
    split('siberians', 'sami', 'Sámi', [65,71,13,42], [68.5,25], 0.02, ['Uralic varieties'], ['tacitus']);
    split('berbers', 'punics', 'Punic Africans', [33.5,37.3,8.5,11.5], [36,10], 0.8, ['Punic','Latin','Libyco-Berber varieties'], ['rome']);
    // Caucasus, the Near East and Iran
    split('armenians', 'colchians', 'Colchians', [41.5,43.1,40.9,43.2], [42.15,42.3], 0.15, ['Kartvelian varieties','Greek'], ['colchis']);
    split('armenians', 'caucasianIberians', 'Caucasian Iberians', [41.3,42.6,43,46.1], [41.84,44.72], 0.17, ['Kartvelian varieties'], ['mtskheta']);
    split('armenians', 'caucasianAlbanians', 'Caucasian Albanians', [40,41.9,46,49.7], [40.87,47.71], 0.16, [], ['albania','qabala']);
    for (const id of ['colchians','caucasianIberians','caucasianAlbanians']) people.get(id).demoLike = 'armenians';
    split('syrians', 'judaeans', 'Judaeans', [30.8,33.3,34.2,36], [31.8,35.2], 1.2, ['Aramaic','Hebrew','Greek'], ['herod']);
    split('persians', 'parthians', 'Parthians', [35,39.5,53,62], [37.5,58], 1.0, ['Parthian'], ['iran']);
    split('bactrians', 'sogdians', 'Sogdians', [38.5,41.5,62.5,70.5], [39.7,66.9], 0.8, ['Sogdian'], ['silk']);
    split('bactrians', 'tocharians', 'Tocharians', [39.5,43.5,80,93], [41.7,83], 0.25, ['Tocharian'], ['silk']);
    split('saka', 'wusun', 'Wusun', [41.5,46.5,73,84], [43,78], 0.45, [], ['silk']);
    split('saka', 'kangju', 'Kangju', [41.5,46,61,71], [43,67.5], 0.35, ['Iranian varieties (probable)'], ['silk']);
    split('berbers', 'garamantes', 'Garamantes', [24.5,28.8,10,16], [26.55,13.05], 0.06, [], ['garama']);
    split('berbers', 'cyrenaicans', 'Libyans', [29.5,33,19,29], [31.5,22.5], 0.25, ['Libyco-Berber varieties','Greek'], ['cyrene']);
    split('sabaeans', 'hadramis', 'Hadramis', [14,17.5,46.5,52.5], [15.4,48.5], 0.5, ['Hadramitic'], ['arabia','periplus']);
    // South Asia
    split('indus', 'gandhara', 'Gandharans', [31.4,35.4,69.8,75.4], [33.75,72.82], 2.3, ['Gandhari'], ['india','mathura']);
    split('indus', 'gangetic', 'Magadhans', [23.3,28.5,80,87.8], [25.62,85.14], 8, ['Middle Indo-Aryan varieties'], ['india']);
    split('indus', 'bengal', 'Vangas', [21.5,26.6,87.1,93], [24.96,89.34], 4, ['Middle Indo-Aryan varieties'], ['india']);
    split('indus', 'kalingans', 'Kalingans', [17.8,21.7,83,87.4], [20.23,85.85], 1.8, ['Middle Indo-Aryan varieties'], ['kalinga']);
    split('dravida', 'tamils', 'Tamils', [8,13.6,75,80.5], [10.86,78.7], 5, ['Old Tamil'], ['tamil']);
    split('dravida', 'lankans', 'Sinhalese', [5.8,9.9,79.5,82], [8.35,80.4], 1, ['Early Sinhala Prakrit','Old Tamil'], ['lanka']);
    // East and Inner Asia
    split('koreans', 'samhan', 'Samhan', [34,38.4,125.6,129.8], [36.3,127.1], 0.9, ['Samhan varieties (poorly attested)'], ['korea']);
    split('koreans', 'buyeo', 'Buyeo', [42.8,46,124,128.7], [43.84,126.55], 0.23, ['Buyeo (poorly attested)'], ['korea']);
    split('xiongnu', 'xianbei', 'Xianbei', [44,51,117,127], [47.5,121.5], 0.25, [], ['xianbei']);
    split('xiongnu', 'wuhuan', 'Wuhuan', [40.5,44.5,114,121], [42.3,118], 0.15, [], ['xianbei','han']);
    split('xiongnu', 'dingling', 'Dingling', [49.5,55,96,112], [52,104], 0.12, [], ['silk']);
    split('xiongnu', 'gekun', 'Gekun', [50,55,86,96], [52.5,91.5], 0.06, [], ['silk']);
    split('siberians', 'yilou', 'Yilou', [42.5,50,128,140], [45.5,133], 0.1, [], ['han'], { addT: [...FARMS, 'iron'], d: ['c:millet','a:pig','a:dog'] });
    split('tibetans', 'zhangzhung', 'Zhangzhung', [30.5,33.4,78.6,83.1], [31.13,80.68], 0.06, [], ['upperTibet','sutlej']);
    split('tibetans', 'qiang', 'Qiang', [31,37.5,97,104.5], [34.5,102.5], 0.4, ['Qiangic varieties'], ['han']);
    for (const id of ['xianbei','wuhuan','dingling','gekun']) people.get(id).demoLike = 'xiongnu';
    for (const id of ['zhangzhung','qiang']) people.get(id).demoLike = 'tibetans';
    split('yue', 'dian', 'Dian', [23,27.5,99,104.5], [25,102.7], 0.6, [], ['han']);
    split('yue', 'hlai', 'Hlai', [18,20.2,108.5,111.2], [19.2,109.7], 0.1, ['Hlai varieties'], ['han']);
    split('mon', 'pyu', 'Pyu', [18.4,23.8,94.1,96.6], [20.02,95.38], 0.45, ['Pyu (later attested)'], ['pyu']);
    split('mon', 'mekongdelta', 'Khmer', [9.3,15.5,102,107.5], [12,104.8], 0.8, [], ['mekong']);
    split('philippines', 'formosans', 'Formosans', [21.8,25.4,119.9,122.1], [23.7,121], 0.1, ['Formosan varieties'], ['pacific']);
    split('viet', 'sahuynh', 'Sa Huỳnh', [12,16.3,107,109.5], [14.67,109.05], 0.18, [], ['sahuynh']);
    // Africa
    split('aksumites', 'agaw', 'Agaw', [8,12.5,35,40], [11,37.5], 0.9, ['Cushitic varieties'], ['aksum']);
    split('eastafr', 'nilotes', 'Nilotes', [3.5,12,26,35], [7.5,31], 0.6, ['Nilotic varieties'], ['population']);
    split('khoisan', 'eafforagers', 'East African foragers', [-6,-1.5,33,37.5], [-3.6,35.2], 0.05, [], ['foragers']);
    split('khoisan', 'forestforagers', 'Forest foragers', [-3,4,14,27], [0.5,21], 0.12, [], ['foragers']);
    split('khoisan', 'khoe', 'Khoe', [-34.5,-22,14,24], [-30,19], 0.12, ['Khoe varieties'], ['foragers'],
      { addT: ['pastoralism'], d: ['a:sheep','a:cattle','a:dog'] });
    split('bantu', 'eastbantu', 'Eastern Bantu', [-8,2,28,40], [-2,32], 1.2, ['Bantu varieties'], ['population']);
    split('sahel', 'guinea', 'Guinea Coast peoples', [4.5,10,-15,9], [7,-2], 2.4, [], ['population']);
    split('sahel', 'chadic', 'Chadic peoples', [9,14.5,10,20], [12,15], 0.5, ['Chadic varieties'], ['population']);
    split('sahel', 'inlandniger', 'Middle Niger peoples', [12.3,16.6,-6.7,-2], [13.89,-4.53], 0.2, [], ['niger']);
    // The Americas
    split('meso', 'lowmaya', 'Maya', [14,21.8,-93.2,-87], [17.75,-89.92], 1.22, ['Mayan varieties'], ['maya']);
    split('meso', 'zapotec', 'Zapotecs', [16,18.4,-97.9,-95], [17.05,-96.77], 0.22, ['Zapotecan varieties'], ['viru']);
    split('andes', 'titicaca', 'Altiplano peoples', [-17.3,-14,-70.9,-68.1], [-15.04,-70.37], 0.25, [], ['pukara','andes']);
    split('aridam', 'basketmakers', 'Basketmakers', [31,38,-114,-105], [35.5,-109], 0.06, [], ['woodland'], { addT: FARMS, d: ['c:maize','a:dog'] });
    split('subarctic', 'dorset', 'Dorset', [60,75,-95,-60], [65,-78], 0.006, [], ['population']);
    split('amazon', 'je', 'Jê peoples', [-24,-4,-52,-36], [-14,-45], 0.25, ['Macro-Jê varieties'], ['population']);
    split('southam', 'pampas', 'Pampas peoples', [-38,-25,-66,-52], [-33,-60], 0.12, [], ['population']);
    split('amazon', 'chibchans', 'Chibchans', [7,15.5,-88,-77], [10,-84], 0.2, ['Chibchan varieties'], ['population'], { d: ['c:maize','c:manioc','a:dog'] });
    split('carib', 'antilleans', 'Antillean foragers', [18,23.5,-85,-68], [21,-77], 0.02, [], ['population'], { d: ['a:dog'] });
    // Oceania
    split('australians', 'tasmanians', 'Tasmanians', [-43.7,-40.3,144,149], [-42,146.7], 0.006, ['Tasmanian languages'], ['population']);
    split('lapita', 'westpolynesians', 'Polynesians', [-22.5,-13,-176.5,-169.3], [-13.9,-171.8], 0.022, ['Early Polynesian varieties'], ['pacific']);
    // Broad speech communities for the unsplit population records. Enumerations
    // are partial where a seed covers many peoples. An empty list leaves the
    // language of an archaeological culture undetermined.
    const languages = {
      latins: ['Latin','Italic varieties'], gauls: ['Gaulish','Latin'], iberians: ['Latin','Celtiberian','Iberian'],
      britons: ['Brittonic'], germani: ['Early Germanic'], norse: ['Early Germanic'],
      greeks: ['Greek'], thracians: ['Thracian','Greek'], anatolians: ['Greek','Phrygian','Galatian'],
      syrians: ['Aramaic','Greek'], egyptians: ['Egyptian','Greek'], berbers: ['Libyco-Berber varieties','Punic','Latin'],
      mesop: ['Aramaic','Greek','Akkadian (learned use)'], armenians: ['Armenian'],
      persians: ['Middle Iranian varieties'], bactrians: ['Bactrian'], sarmatians: ['Eastern Iranian varieties'],
      saka: ['Eastern Iranian varieties'], balts: ['Baltic varieties'], siberians: [], arctic: [],
      xiongnu: [], tibetans: ['Early Tibetic varieties'], han: ['Old Chinese'],
      yue: [], koreans: ['Goguryeo and neighbouring varieties (poorly attested)'], yayoi: ['Early Japonic (probable)'], emishi: [],
      indus: ['Middle Indo-Aryan varieties'], dravida: ['Prakrit','Dravidian varieties'], mon: [], viet: [],
      austro: ['Malayo-Polynesian varieties'], philippines: ['Malayo-Polynesian varieties'], papuans: [],
      lapita: ['Oceanic varieties'], australians: ['Australian Aboriginal languages'],
      arabs: ['Old Arabic','Ancient North Arabian varieties'], sabaeans: ['Sabaic','Himyaritic'],
      aksumites: ['Early Ethiosemitic varieties'], nubians: ['Meroitic'], sahel: [], bantu: ['Bantu varieties'],
      eastafr: ['Cushitic varieties'], khoisan: [], meso: [], aridam: [], woodland: [], subarctic: [],
      andes: [], amazon: [], southam: [], carib: ['Arawakan varieties']
    };
    for (const [id, varieties] of Object.entries(languages)) people.get(id).languages = varieties;
    // The numerical values calibrate the game's dimensionless tolerance scale.
    // The existing Tibetan EPAS1 frequency supplies part of its effective value.
    // The Central Andeans mix highland valleys with the coast; the Altiplano is the high plateau itself.
    for (const [id, altitude] of [['tibetans',0.45],['zhangzhung',0.45],['qiang',0.3],['titicaca',0.72],['andes',0.5]]) {
      const p = people.get(id);
      p.tr = { ...p.tr, altitude };
    }
    return people;
  }

  function configure(H) {
    const people = configurePeoples(H);
    const baseline = new Map(H.states.map(s => [s.n, s]));
    const states = [];
    const towns = [];
    const byOwner = new Map();
    // A ring is open in the data. The renderer supplies its last-to-first edge.
    function add(s) {
      const old = baseline.get(s.n);
      const state = Object.assign({ k: 'kingdom', gov: 'monarchy', inst: [],
        dynasty: null, ruler: null, languages: [], representation: 'polity',
        populationBasis: 'Regional scenario allocation; low confidence' }, old, s);
      state.parts = s.rings.map(r => {
        const lat = r.map(v => v[0]), lon = r.map(v => v[1]);
        return [Math.min(...lat), Math.max(...lat), Math.min(...lon), Math.max(...lon)];
      });
      states.push(state);
      if (s.people) byOwner.set(s.n, s.people);
    }

    // Britain before the Claudian invasion. Mint distributions locate cores;
    // later civitas boundaries would give spurious detail in Wales and the north.
    add({ n: 'Catuvellauni', cap: [51.75,-0.36,'Verlamion'], pop: 0.13, people: 'britons',
      color: '#907645', dynasty: null, ruler: 'Tasciovanus', languages: ['Brittonic'], refs: ['britain'],
      rings: [[[51.45,-0.9],[51.62,-1.53],[52.46,-1.13],[52.51,-0.1],[51.95,0.39],[51.53,0.08]]] });
    add({ n: 'Trinovantes', cap: [51.86,0.86,'Camulodunon'], pop: 0.09, people: 'britons',
      color: '#507e70', languages: ['Brittonic'], refs: ['britain'], note: 'Eastern mint territory; political independence at the turn of the era is uncertain.',
      rings: [[[51.49,0.11],[51.98,0.33],[52.23,0.55],[52.24,1.69],[51.57,1.13]]] });
    add({ n: 'Atrebates', cap: [51.36,-1.09,'Calleva'], pop: 0.11, people: 'britons',
      color: '#ab6752', dynasty: 'House of Commius', ruler: 'Tincomarus', languages: ['Brittonic'], refs: ['calleva','britain'],
      rings: [[[50.69,-1.93],[51.17,-2.15],[51.67,-1.63],[51.48,-0.72],[51.17,-0.12],[50.77,-0.03]]] });

    add({ n: 'Iceni', cap: [52.62,0.95,'Central Norfolk (regional anchor)'], pop: 0.08, people: 'britons',
      color: '#768649', representation: 'coin-issuing communities', gov: null, inst: ['coinage'], languages: ['Brittonic'], refs: ['iceni'],
      note: 'East Anglian coin finds locate a regional core. The seat marks central Norfolk. The ruler and capital in 1 CE are unknown.',
      rings: [[[52.2,0.6],[52.54,0.27],[52.91,0.4],[53,1.16],[52.74,1.8],[52.26,1.7]]] });
    add({ n: 'Corieltavi', cap: [52.63,-1.14,'Soar crossing (Leicester)'], pop: 0.1, people: 'britons',
      color: '#977855', representation: 'coin-issuing communities', gov: null, inst: ['coinage'], languages: ['Brittonic'], refs: ['corieltavi','leicester'],
      note: 'The Soar crossing was a Late Iron Age settlement. Coinage links several East Midlands communities. A common capital in 1 CE is uncertain.',
      rings: [[[52.44,-1.21],[52.78,-1.64],[53.41,-1.13],[53.65,-0.56],[53.42,0.22],[52.84,-0.02],[52.5,-0.65]]] });
    add({ n: 'Marcomanni', cap: [50.1,14.6,'Central Bohemian basin'], pop: 0.14, people: 'germani',
      color: '#836551', ruler: 'Maroboduus', languages: ['Early Germanic'], refs: ['marcomanni','bohemia'],
      note: 'Maroboduus ruled a coalition centred in Bohemia. The seat marks its settlement basin. The royal residence and the reach of the coalition in 1 CE are uncertain.',
      rings: [[[49.1,14.15],[49.65,13.19],[50.37,13.34],[50.77,14.29],[50.42,15.83],[49.91,16.13],[49.3,15.37]]] });
    add({ n: 'Cherusci', cap: [52.15,9.1,'Middle Weser valley'], pop: 0.08, people: 'germani',
      color: '#708668', representation: 'regional communities', gov: null, languages: ['Early Germanic'], refs: ['cherusci'],
      note: 'The marker locates communities along the Weser. Roman campaigns and alliances affected this region. A single ruler, permanent capital and precise frontier in 1 CE are unknown.',
      rings: [[[51.65,9.1],[52.03,8.61],[52.65,8.9],[52.64,9.77],[52.23,10.2],[51.72,9.84]]] });

    // Other Late Iron Age peoples of Britain. The southern ones issued coins (Cantiaci, Durotriges, Dobunni); the west and north
    // are communities without a known capital. Outlines follow the later civitates loosely; seats mark oppida or regional anchors.
    const britons = [
      ['Cantiaci', [51.28,1.08,'Durovernon (Canterbury)'], 0.07, '#8c6f8f', 'coin-issuing communities',
        [[51.0,0.15],[51.45,0.1],[51.52,0.65],[51.38,1.45],[51.12,1.42],[50.92,0.9]]],
      ['Durotriges', [50.69,-2.47,'Maiden Castle'], 0.06, '#5f7f66', 'coin-issuing communities',
        [[50.58,-3.0],[51.0,-3.12],[51.22,-2.4],[51.08,-1.98],[50.7,-1.97],[50.6,-2.45]]],
      ['Dobunni', [51.77,-1.98,'Bagendon'], 0.07, '#9a8a56', 'coin-issuing communities',
        [[51.3,-2.65],[51.9,-2.75],[52.25,-2.2],[52.2,-1.6],[51.68,-1.62],[51.32,-2.2]]],
      ['Brigantes', [54.5,-1.73,'Stanwick'], 0.12, '#6f7aa0', 'regional confederation',
        [[53.35,-2.9],[54.0,-3.3],[54.9,-3.4],[55.05,-2.4],[54.9,-1.5],[54.2,-1.15],[53.7,-1.2],[53.4,-1.9]]],
      ['Dumnonii', [50.72,-3.53,'Exe estuary (regional anchor)'], 0.06, '#a0745e', 'regional communities',
        [[50.0,-5.7],[50.6,-4.6],[51.22,-4.2],[51.05,-3.2],[50.6,-3.05],[50.3,-3.9]]],
      ['Silures', [51.63,-2.81,'Llanmelin'], 0.04, '#7c8e8a', 'regional communities',
        [[51.42,-3.7],[51.85,-3.85],[52.1,-3.0],[51.88,-2.68],[51.55,-2.72]]],
    ];
    for (const [n, cap, pop, color, representation, ring] of britons) add({ n, cap, pop, people: 'britons', color, representation,
      gov: null, inst: representation === 'coin-issuing communities' ? ['coinage'] : [], languages: ['Brittonic'], refs: ['britain'],
      note: 'Named by later Roman sources. The ruler and the extent of the polity in 1 CE are uncertain.', rings: [ring] });
    // Germanic peoples between the Rhine and the Vistula named by Strabo, Velleius and Tacitus. The Frisii paid tribute to Rome
    // from 12 BCE; the Semnones and Langobardi belonged for a time to the following of Maroboduus.
    const germani = [
      ['Chatti', [51.18,9.27,'Mattium'], 0.08, '#7d6a8e', null, [[50.3,8.6],[50.9,8.25],[51.5,8.8],[51.55,9.6],[51.0,10.1],[50.4,9.6]]],
      ['Frisii', [53.2,5.8,'Frisian terp district'], 0.05, '#5d8590', 'Roman Empire', [[52.6,4.7],[53.45,4.9],[53.5,6.4],[53.3,7.1],[52.8,6.6],[52.5,5.6]]],
      ['Chauci', [53.45,8.4,'Lower Weser (regional anchor)'], 0.05, '#8f8a5c', null, [[53.1,7.15],[53.65,7.3],[53.9,8.6],[53.85,9.3],[53.3,9.2],[52.95,8.3]]],
      ['Semnones', [52.5,13.2,'Havel and Spree basin'], 0.06, '#a06b5a', null, [[51.8,12.2],[52.6,11.8],[53.2,12.6],[53.0,14.2],[52.2,14.5],[51.7,13.5]]],
      ['Hermunduri', [50.95,11.0,'Thuringian basin'], 0.06, '#6c8a5c', null, [[50.3,10.2],[51.2,10.1],[51.5,11.4],[51.1,12.3],[50.4,12.0]]],
      ['Langobardi', [53.2,10.6,'Lower Elbe'], 0.03, '#9b7d4e', null, [[52.85,10.0],[53.5,9.8],[53.7,11.0],[53.2,11.6],[52.8,11.1]]],
      ['Quadi', [49.2,17.2,'Morava valley'], 0.06, '#87667c', null, [[48.6,16.4],[49.5,16.2],[50.0,17.3],[49.3,18.3],[48.5,17.6]]],
    ];
    for (const [n, cap, pop, color, client, ring] of germani) add({ n, cap, pop, people: 'germani', color, client: client || undefined,
      representation: 'regional communities', gov: null, languages: ['Early Germanic'], refs: ['tacitus','marcomanni'],
      note: 'The seat marks the people\'s settlement area; no capital, single ruler or precise frontier in 1 CE is known.', rings: [ring] });

    // Roman clients precede the imperial mainland. Judaea is the ethnarchy
    // of Archelaus. Galilee/Peraea and Philip's tetrarchy were separately ruled.
    add({ n: 'Judaea', people: 'judaeans', color: '#ae8547', ruler: 'Herod Archelaus', dynasty: 'Herodian',
      languages: ['Aramaic','Hebrew','Greek'], refs: ['herod','rome'], pop: 0.65,
      rings: [[[31.05,34.35],[31.82,34.56],[32.57,34.89],[32.55,35.42],[31.77,35.55],[31.27,35.37]]] });
    add({ n: 'Galilee', cap: [32.75,35.28,'Sepphoris'], pop: 0.23, client: 'Roman Empire', people: 'judaeans',
      color: '#81864b', ruler: 'Herod Antipas', dynasty: 'Herodian', languages: ['Aramaic','Greek','Hebrew'], refs: ['herod'],
      rings: [[[32.53,35.05],[33.12,35.22],[33.14,35.62],[32.66,35.62]],[[31.45,35.57],[32.29,35.55],[32.34,35.86],[31.67,35.94]]] });
    add({ n: 'Batanaea', cap: [33.25,35.69,'Paneas'], pop: 0.09, client: 'Roman Empire', people: 'syrians',
      color: '#79999c', ruler: 'Philip the Tetrarch', dynasty: 'Herodian', languages: ['Aramaic','Greek'], refs: ['herod','rome'],
      rings: [[[32.6,35.63],[33.3,35.58],[33.57,36.06],[33.32,36.62],[32.42,36.61]]] });
    add({ n: 'Nabataean Kingdom', people: 'arabs', color: '#bf7860', ruler: 'Aretas IV', dynasty: 'Nabataean',
      languages: ['Nabataean Aramaic','Old Arabic','Greek'], refs: ['year','gazetteer'],
      rings: [[[30.46,34.39],[31.23,34.53],[31.67,35.91],[32.46,36.35],[32.57,36.91],[30.4,37.58],[26.71,38.48],[26.52,37.63],[29.5,34.98]]] });
    add({ n: 'Mauretania', people: 'berbers', color: '#976245', dynasty: 'House of Juba', ruler: 'Juba II',
      languages: ['Libyco-Berber varieties','Punic','Greek','Latin'], refs: ['year','rome'],
      rings: [[[31.2,-9.8],[36,-6.5],[36.23,-1.1],[37.1,3.3],[36.84,5.78],[35.53,5.25],[34.88,2.79],[34.22,-1.2],[33.91,-5.1],[31.28,-7.4]]] });
    add({ n: 'Cappadocia', cap: [38.73,35.48,'Mazaca'], pop: 1.1, client: 'Roman Empire', people: 'anatolians',
      color: '#987caa', dynasty: null, ruler: 'Archelaus of Cappadocia', languages: ['Greek','Cappadocian'], refs: ['rome','gazetteer'],
      rings: [[[37.53,34.52],[38.48,33.86],[39.81,34.51],[40.09,36.47],[39.67,38.72],[38.28,38.67],[37.55,36.69]]] });
    add({ n: 'Pontus', cap: [40.59,36.96,'Sebaste (Kabeira)'], pop: 0.4, client: 'Roman Empire', people: 'anatolians',
      color: '#437f82', ruler: 'Pythodoris', languages: ['Greek','Kartvelian varieties'], refs: ['colchis','pontus','ponticSites'],
      note: 'Strabo assigns Trapezus and Colchis to Pythodoris and locates her residence at Sebaste. The Colchian outline follows the coast and lower Phasis valley. Control in the adjoining mountains is uncertain.',
      rings: [[[40.26,36.85],[40.76,36.68],[41.21,37.42],[41.14,39.08],[41.21,40.35],[41.62,41.55],[41.36,41.83],[40.88,40.87],[40.58,39.87],[40.36,38.44]],
        [[41.37,41.61],[42.13,41.44],[43.09,40.87],[43.12,41.26],[42.59,41.99],[42.49,42.8],[42.19,43.05],[41.94,42.57],[41.79,42.03]]] });
    add({ n: 'Caucasian Iberia', cap: [41.84,44.72,'Mtskheta (Armaztsikhe)'], pop: 0.17, people: 'caucasianIberians',
      color: '#a06d60', languages: ['Kartvelian varieties'], refs: ['mtskheta'],
      note: 'Middle Kura valley kingdom with its royal centre at Mtskheta. The outline approximates the lowland core.',
      rings: [[[41.57,43.15],[42.14,43.16],[42.45,43.82],[42.34,44.85],[41.98,45.8],[41.5,45.64],[41.33,44.73]]] });
    add({ n: 'Caucasian Albania', cap: [40.87,47.71,'Cabalaca (ancient Gabala)'], pop: 0.16, people: 'caucasianAlbanians',
      color: '#798e9c', languages: [], refs: ['albania','qabala'],
      note: 'The outline follows the lowlands north of the Kura. The marker locates the early Gullutala settlement. Pliny identifies Cabalaca as the chief city later in the first century. Its status in 1 CE is inferred.',
      rings: [[[41.23,46.06],[41.67,46.52],[41.85,47.79],[41.67,48.64],[41.26,49.27],[40.47,49.55],[40.14,48.51],[40.41,47.61],[40.78,46.76]]] });
    add({ n: 'Commagene', cap: [37.55,38.48,'Samosata'], pop: 0.15, client: 'Roman Empire', people: 'syrians',
      color: '#c39257', dynasty: 'Orontid', ruler: 'Mithridates III', languages: ['Greek','Aramaic'], refs: ['rome','gazetteer'],
      rings: [[[37.02,37.45],[37.74,37.23],[38.28,38.08],[38.22,38.76],[37.58,38.91],[36.87,38.01]]] });
    add({ n: 'Thracian kingdom', cap: [41.57,27.77,'Bizye'], pop: 0.65, client: 'Roman Empire', people: 'thracians',
      color: '#697f9a', dynasty: 'Sapaean', ruler: 'Rhoemetalces I', languages: ['Thracian','Greek'], refs: ['rome','gazetteer'],
      rings: [[[40.81,25.84],[41.33,24.08],[42.18,23.91],[42.98,25.22],[43.14,28.17],[41.59,28.45],[41.12,27.77]]] });
    add({ n: 'Bosporan Kingdom', people: 'greeks', color: '#5d8c98', languages: ['Greek','Iranian varieties'], refs: ['rome'],
      note: 'Succession between Dynamis, Polemon and Aspurgus is chronologically disputed.',
      rings: [[[44.72,33.39],[45.34,33.12],[45.49,34.64],[45.56,36.73],[46.1,37.71],[45.35,38.06],[44.79,37.23],[45.02,36.33]]] });
    add({ n: 'Dacia', people: 'dacians', color: '#848956', languages: ['Dacian'], refs: ['rome'],
      representation: 'regional core', note: 'Orăștie highland strongholds; the extent of any one successor to Burebista is uncertain.',
      rings: [[[44.63,22.17],[45.37,21.35],[46.44,22.19],[47.24,23.15],[47.39,25.2],[46.31,26.14],[45.36,25.91],[44.76,24.02]]] });
    add({ n: 'Armenia', people: 'armenians', color: '#ac574c', dynasty: 'Artaxiad', ruler: 'Tigranes IV and Erato',
      languages: ['Armenian','Aramaic','Greek'], refs: ['iran'], note: 'Joint reign ends around 1 CE; snapshot uses the earlier succession.',
      rings: [[[38.08,39.48],[39.14,38.71],[40.48,40.31],[41.54,43.29],[41.1,45.58],[40.24,47.4],[38.8,46.11],[37.61,43.82],[37.8,41.19]]] });

    add({ n: 'Roman Empire', color: '#b22222', dynasty: 'Julio-Claudian', ruler: 'Augustus',
      languages: ['Latin','Greek','Egyptian','Aramaic','Punic','Gaulish'], refs: ['rome','year','cyrene','population'],
      populationBasis: '46 million; inherited imperial reconstruction near the Augustan period, uncertain by millions.',
      note: 'Rhine frontier depicts durable administration. Campaigns east to the Elbe and client territories have separate status.',
      rings: [
        // Hispania, Gaul, Italy, Alpine/Danubian provinces, Macedonia and Greece.
        [[36,-9.6],[43.9,-9.6],[44.45,-1.72],[47.95,-5.7],[49.96,-2.11],[49.52,0.02],[51.17,1.78],[52.33,4.28],[51.91,6.14],[50.49,7.54],[49.98,8.19],[48.09,7.73],[47.6,8.29],[47.65,9.55],[48.48,10],[49.01,12.05],[48.28,14.6],[48.15,16.35],[47.77,17.8],[45.79,18.88],[44.9,20.5],[44.64,22.55],[43.94,23.07],[43.44,25.07],[43.1,27.97],[42.8,27.9],[42.35,24.12],[41.5,23.78],[40.84,26.3],[39.62,24.77],[37.66,24.39],[36.01,23.65],[36.48,21.1],[39.46,19.04],[40.56,18.89],[39.02,18.32],[37.83,16.16],[39.79,14.72],[40.58,13.2],[42.26,11.12],[43.73,9.79],[43.66,7.48],[42.79,3.57],[40.03,0.94],[37.4,-0.42],[35.83,-5.65]],
        [[36.46,12.2],[38.45,12.16],[38.54,16.08],[36.45,15.31]], // Sicily
        [[38.72,8.1],[41.43,7.91],[43.16,8.39],[43.14,9.87],[40.58,10.04],[38.74,9.79]], // Sardinia and Corsica
        [[38.51,1.03],[39.28,0.91],[40.38,3.87],[39.85,4.75]], // Balearics
        [[34.76,23.24],[35.81,23.27],[35.76,26.51],[34.74,26.33]], // Crete
        [[34.37,32.05],[35.28,31.96],[35.81,34.71],[34.76,34.25]], // Cyprus
        // Asia, Bithynia, Galatia and the Aegean. The Black Sea client coast
        // east of the old province of Pontus is outside this ring.
        [[35.04,26.33],[36.27,24.13],[38.99,24.12],[40.57,25.31],[41.28,28.88],[41.65,31.29],[42.24,34.91],[41.53,36.36],[40.12,36.64],[39.66,34.33],[38.34,34.1],[37.45,34.75],[36.89,35.86],[36.21,33.99],[36.08,30.88],[36.61,30.32],[36.96,29.82],[36.63,28.43]],
        // Syria down to the Phoenician ports, and Roman Cilicia.
        [[31.18,34.12],[32.53,34.32],[35.78,35.47],[36.5,34.4],[37.22,34.81],[37.47,36.66],[36.85,38.1],[35.94,39.13],[34.72,38.56],[33.56,37.0],[32.49,36.46],[33.2,35.8],[33.17,35.19],[32.49,34.93],[31.47,34.61]],
        // Africa Proconsularis and the Tripolitanian ports.
        [[36.97,5.52],[37.65,9.63],[37.03,11.45],[34.63,11.49],[33.05,13.16],[32.91,14.71],[31.72,16.0],[31.13,18.55],[30.56,18.44],[30.81,15.78],[31.9,13.24],[32.32,10.56],[34.12,8.09],[35.31,5.34]],
        // Cyrenaica and Marmarica; omit the interior oases of the Garamantes.
        [[30.24,18.51],[32.4,19.42],[33.18,21.56],[32.63,23.84],[31.83,25.3],[31.69,28.82],[30.83,29.32],[30.24,24.74],[31.05,21.83],[29.97,19.31]],
        // Delta, Nile valley to the Dodekaschoinos, Eastern Desert ports.
        [[30.65,28.43],[31.45,28.47],[31.85,32.32],[31.36,34.14],[29.96,32.58],[27.02,34.14],[23.91,35.78],[23.55,35.52],[23.99,32.9],[22.57,32.21],[22.91,31.45],[25.05,32.12],[26.32,31.6],[28.81,30.18]]
      ] });
    add({ n: 'Kush', people: 'nubians', color: '#a16a43', languages: ['Meroitic','Egyptian'], refs: ['year','population'],
      rings: [[[22.73,31.28],[22.69,32.29],[20.07,30.96],[18.95,33.49],[17.02,34.54],[14.93,34.42],[13.37,33.83],[14.52,32.07],[17.03,32.32],[17.94,31.05],[18.29,29.93],[19.64,29.72]]] });
    add({ n: 'Garamantes', cap: [26.55,13.06,'Garama'], pop: 0.06, color: '#bd9154', people: 'garamantes',
      languages: [], refs: ['garama'], note: 'Fezzan oasis corridors; trans-Saharan caravan routes do not confer intervening territory.',
      rings: [[[25.86,10.03],[27.32,10.42],[27.75,12.93],[27.28,15.42],[26.29,15.55],[25.59,13.18]]] });
    add({ n: 'Aksum', people: 'aksumites', color: '#9b644b', inst: ['iron','harbours'], languages: ['Early Ethiosemitic varieties'],
      refs: ['aksum','periplus'], note: 'Early highland core and Red Sea contact zone. Royal coinage begins centuries later.',
      rings: [[[13.07,38.17],[14.36,37.55],[15.92,38.47],[16.05,39.5],[15.21,39.91],[14.19,39.64],[13.2,39.76]]] });
    add({ n: 'Himyar', people: 'sabaeans', color: '#c37e4c', dynasty: 'Himyarite', languages: ['Sabaic','Himyaritic'], refs: ['arabia'],
      note: 'Highland core. Alliances and competing claims to the kingship of Saba changed repeatedly.',
      rings: [[[12.65,43.23],[14.95,43.05],[15.64,43.8],[15.53,44.62],[14.52,45.23],[13.39,45.62],[12.51,45.12]]] });
    add({ n: 'Hadramawt', cap: [15.37,47.02,'Shabwa'], pop: 0.3, color: '#978758', people: 'hadramis',
      languages: ['Hadramitic'], refs: ['arabia','periplus'],
      rings: [[[13.88,47.13],[15.47,46.55],[16.52,48.44],[16.43,51.18],[15.33,51.46],[14.47,49.37],[13.89,48.43]]] });

    add({ n: 'Parthian Empire', color: '#6b3082', dynasty: 'Arsacid', ruler: 'Phraates V', languages: ['Parthian','Aramaic','Greek','Middle Iranian varieties'],
      refs: ['iran','year','population'], note: 'Includes subordinate Iranian and Mesopotamian kingdoms at imperial scale. Musa shared royal representation.',
      rings: [[[29.06,47.78],[30.12,45.43],[32.34,42.98],[34.35,40.48],[35.85,39.39],[37.09,39.42],[37.63,42.52],[37.58,44.35],[38.9,46.18],[39.74,47.52],[38.79,49.05],[37.31,49.55],[36.64,52.22],[37.65,54.05],[38.62,56.02],[39.29,61.99],[37.85,63.14],[35.85,61.93],[34.69,62.93],[32.37,61.43],[30.37,60.93],[28.51,60.09],[25.48,58.79],[25.23,56.84],[27.05,55.64],[28.77,51.08],[30.21,49.92]]] });
    add({ n: 'Yuezhi', people: 'bactrians', color: '#a88056', representation: 'confederation', gov: 'confederacy',
      languages: ['Bactrian','Greek'], refs: ['steppe','silk'], note: 'Five chiefly territories in Bactria. Bactra anchors the settlement basin.',
      rings: [[[34.52,66.9],[35.54,63.83],[37.03,63.71],[38.33,66.51],[38.64,69.22],[38.14,71.11],[36.44,71.57],[35.21,69.42]]] });
    add({ n: 'Wusun', k: 'nomad', gov: 'confederacy', cap: [42.54,77.91,'Chigu region'], pop: 0.32, people: 'wusun',
      color: '#a58f60', languages: [], refs: ['silk'], note: 'Ili and Issyk-Kul pastoral core. The royal seat Chigu has competing locations.',
      rings: [[[42.04,74.62],[43.62,73.51],[45.51,76.32],[45.76,80.63],[44.62,83.42],[43.08,83.36],[42.22,80.68]]] });
    add({ n: 'Kangju', k: 'nomad', gov: 'confederacy', cap: [42.25,69.15,'Middle Syr Darya'], pop: 0.45, people: 'kangju',
      color: '#788964', languages: ['Iranian varieties (probable)'], refs: ['silk'], note: 'Riverine and pastoral core; the royal winter seat is unlocated.',
      rings: [[[40.68,66.63],[42.37,64.68],[44.99,61.77],[45.84,63.39],[44.49,67.48],[43.17,70.35],[41.08,70.29]]] });
    add({ n: 'Xiongnu', people: 'xiongnu', color: '#867149', ruler: 'Wuzhuliu Chanyu', languages: [], refs: ['han','silk'],
      note: 'Pastoral core, with seasonal and tributary frontiers. The Longcheng coordinate is an approximate seat.',
      rings: [[[42.09,91.07],[44.57,87.52],[48.71,88.06],[51.34,94.65],[51.9,102.0],[51.31,110.73],[49.35,117.5],[47.45,118.3],[44.71,117.9],[42.43,112.44],[41.67,108.38],[42.92,102.91],[42.26,97.36]]] });

    add({ n: 'Xianbei', people: 'xianbei', cap: [49.15,120.1,'Upper Hailar basin'], pop: 0.25,
      k: 'nomad', gov: 'confederacy', color: '#567e8a', representation: 'regional communities',
      languages: [], refs: ['xianbei'],
      note: 'Early communities in the northeastern steppe and Greater Khingan foothills. The seat marks a basin. The sources do not identify a year-one capital, common ruler or language; the wider federation of Tanshihuai belongs to the second century CE.',
      rings: [[[44.3,119.6],[45.6,118.4],[47.51,118.6],[48.82,118.3],[49.83,118.6],[50.6,119.9],[50.8,122.2],[49.9,124.6],[48.2,125.4],[46.4,124.6],[44.9,122.4]]] });
    add({ n: 'Zhangzhung', people: 'zhangzhung', cap: [31.13,80.68,'Upper Sutlej valley'], pop: 0.06,
      color: '#926e53', representation: 'archaeological region', gov: null, languages: [],
      refs: ['upperTibet','sutlej'], note: 'The later name Zhangzhung labels an Iron Age settlement region in western Tibet. The seat marks the upper Sutlej near Khyunglung. Its status as a royal capital, the extent of a united kingdom and the local language are unverified for 1 CE.',
      rings: [[[30.64,80.29],[31.43,79.16],[32.06,79.02],[32.67,79.71],[32.87,81.03],[32.28,82.04],[31.32,82.42],[30.63,81.55]]] });

    // South Asia. The lower-confidence rings of the middle Ganges and the east
    // denote populated regions around documented centres. District allocations
    // do not imply continuous sovereignty between them.
    const indianCentres = [
      ['Madhyamika', [24.99,74.65,'Madhyamika (Nagari)'], 'indus', 0.32, '#a18171', 'sibi',
        'Coinage at Nagari names the Sibi community. The Banas and Berach valleys approximate its local catchment.',
        [[24.24,73.85],[25.06,73.34],[26.27,74.1],[26.52,75.23],[25.73,75.78],[24.90,75.47],[24.31,74.94]]],
      ['Tripuri', [23.13,79.86,'Tripuri (Tewar)'], 'indus', 0.4, '#9b9b62', 'civicCoins',
        'Civic coinage and excavation attest the upper Narmada centre at Tewar. Its borders and ruler at the turn of the era are unknown.',
        [[22.52,78.60],[22.94,77.9],[23.61,78.35],[23.85,79.22],[23.75,80.67],[23.17,81.01],[22.59,80.42],[22.43,79.52]]],
      ['Kosala', [26.80,82.20,'Saketa (Ayodhya)'], 'gangetic', 1.4, '#ae764c', 'gangesCoins',
        'Coins and the Ayodhya inscription attest local rulers. The foothill boundary and the reigning king in 1 CE are uncertain.',
        [[26.1,79.7],[27.5,79.5],[28.6,80.5],[28.3,81.7],[27.6,83.75],[26.7,84.3],[26.0,83.3],[25.95,81.5]]],
      ['Kaushambi', [25.34,81.39,'Kaushambi'], 'gangetic', 0.85, '#b3956a', 'gangesCoins',
        'Coin-issuing centre on the Yamuna. The mapped reach approximates the river plain around the fortified city.',
        [[24.3,80.05],[24.98,78.56],[26.5,78.2],[27.0,79.0],[26.1,79.7],[25.95,81.5],[26,83.3],[25.28,82.8],[24.65,82.14]]],
      ['Pundravardhana', [24.96,89.34,'Mahasthangarh'], 'bengal', 1.4, '#58966b', 'deltaCities',
        'Pundranagara was the fortified urban centre of northern Bengal. The political relationship with the lower delta is unknown.',
        [[24.03,87.25],[25.3,86.9],[26.54,87.32],[26.7,88.85],[26.28,90.7],[25.38,90.9],[24.1,90.18],[23.85,88.76]]],
      ['Vanga', [22.70,88.69,'Chandraketugarh'], 'bengal', 1.6, '#637eaa', 'deltaCities',
        'Lower Ganges port communities are grouped around Chandraketugarh. The coastline and distributaries have moved since antiquity.',
        [[21.55,87.3],[22.37,86.61],[23.53,86.97],[24.03,87.25],[23.85,88.76],[24.1,90.18],[24.51,91.17],[23.65,91.48],[22.43,91.22],[21.72,89.6]]],
      ['Avanti', [23.18,75.78,'Ujjayini'], 'indus', 1.0, '#947948', 'earlyCities',
        'Ujjayini anchors the western Malwa plateau. Political control changed during the early historic period.',
        [[22.14,74.48],[22.84,73.98],[24.36,74.46],[25.15,75.51],[24.83,76.91],[24.1,77.53],[23.53,76.96],[22.89,77.25],[22.11,76.48]]],
      ['Bharukachchha', [21.70,72.99,'Barygaza'], 'indus', 0.62, '#5b99a1', 'periplus',
        'Lower Narmada port and hinterland. The mid-first-century Periplus describes its inland trade routes. Which authority held the port in 1 CE is uncertain.',
        [[20.49,72.8],[21.56,72.41],[22.62,72.24],[23.19,72.73],[23.22,73.54],[22.59,74.38],[21.77,75.12],[21.09,74.26]]],
      ['Saurashtra', [21.53,70.5,'Girinagara (Girnar)'], 'indus', 0.72, '#8a9265', 'periplus',
        'The Kathiawar peninsula is represented as a region centred on Girnar. Its satrapal affiliations at this date are uncertain.',
        [[20.65,70.3],[21.62,68.87],[22.58,68.81],[22.98,70.21],[23.17,71.29],[23.05,72.3],[21.71,72.4],[20.72,71.59]]],
      ['Andhra delta', [16.58,80.36,'Dhanyakataka'], 'dravida', 1.05, '#ac7c64', 'deccanCities',
        'Lower Krishna and Godavari settlements shared an agricultural and trading hinterland. The date of lasting Satavahana control here is disputed.',
        [[15.2,79.4],[16.13,78.91],[17.18,79.73],[18.15,81.54],[18.17,82.90],[17.55,83.12],[16.41,82.52],[15.64,81.16],[15.18,80.17]]],
      ['Banavasi', [14.53,75.02,'Banavasi'], 'dravida', 0.48, '#77965a', 'banavasi',
        'Settlement zone on the Varada and the western Karnataka plateau. The later Kadamba kingdom belongs to a different period.',
        [[13.03,74.72],[14.17,74.36],[15.25,74.19],[15.72,75.17],[15.62,76.53],[14.91,77.12],[13.74,76.92],[12.92,76.05]]]
    ];
    for (const [n, cap, people, pop, color, ref, note, ring] of indianCentres) {
      add({ n, cap, people, pop, color, k: 'city', gov: null, inst: ['granaries','roads'],
        languages: people === 'dravida' ? ['Prakrit','Dravidian varieties'] : ['Middle Indo-Aryan varieties'],
        refs: [ref,'earlyCities'], representation: 'regional centre and hinterland', note, rings: [ring] });
    }
    add({ n: 'Indo-Scythia', people: 'gandhara', color: '#9b8471', languages: ['Gandhari','Greek','Iranian varieties'],
      representation: 'regional kingdoms', refs: ['india','mathura','steppe'], note: 'Separate Saka ruling houses; the Taxila region anchors the northwest grouping.',
      rings: [[[24.02,67.01],[26.56,66.73],[29.68,68.31],[31.18,69.63],[33.88,70.34],[35.01,71.73],[35.32,73.83],[33.58,75.53],[31.58,76.48],[29.51,74.89],[27.82,71.94],[25.25,70.05],[23.7,68.65]]] });
    add({ n: 'Mathura satrapy', cap: [27.5,77.67,'Mathura'], pop: 1.8, people: 'indus', color: '#ad695e',
      languages: ['Middle Indo-Aryan varieties','Gandhari'], refs: ['mathura'], note: 'Northern Satrap horizon; exact succession around 1 CE is disputed.',
      rings: [[[26.48,76.57],[28.12,76.39],[29.34,77.05],[28.83,78.18],[27.73,78.64],[26.52,78.23]]] });
    add({ n: 'Panchala', cap: [28.37,79.13,'Ahichchhatra'], pop: 1.7, people: 'indus', color: '#8f915e',
      dynasty: 'Mitra rulers of Panchala', languages: ['Middle Indo-Aryan varieties'], refs: ['india','mathura'],
      rings: [[[27.22,78.54],[28.87,78.11],[29.31,79.13],[28.83,80.24],[27.84,80.23],[26.98,79.5]]] });
    add({ n: 'Yaudheya', cap: [28.92,76.58,'Rohitaka (Khokhra Kot)'], pop: 0.55, people: 'indus',
      color: '#997239', gov: 'confederacy', inst: ['coinage','iron'], representation: 'coin-issuing community',
      languages: ['Middle Indo-Aryan varieties'], refs: ['rohitaka','northIndianCoins'],
      note: 'Khokhra Kot preserves a Yaudheya minting tradition. The ring follows the Haryana core; coin circulation and overlapping satrapal claims make the limits uncertain.',
      rings: [[[28.57,75.5],[29.27,75.1],[30.33,75.87],[30.52,76.69],[29.71,77.29],[29.08,76.98],[28.69,76.66]]] });
    add({ n: 'Kuninda', cap: [31.46,76.8,'Beas–Sutlej foothills'], pop: 0.26, people: 'indus',
      color: '#627e58', gov: null, inst: ['coinage','iron'], representation: 'coin-issuing community',
      languages: ['Middle Indo-Aryan varieties'], refs: ['northIndianCoins'],
      note: 'The foothills between the upper Beas and Sutlej provide a geographic anchor. Coins name Amoghabhuti, but neither his tenure in 1 CE nor a capital at this coordinate is established.',
      rings: [[[30.89,76.34],[31.47,76.14],[32.02,76.42],[32.2,77.1],[31.83,77.64],[31.2,77.44],[30.86,76.88]]] });
    add({ n: 'Arjunayana', cap: [27.44,76.34,'Northeastern Rajasthan'], pop: 0.35, people: 'indus',
      color: '#906077', gov: 'confederacy', inst: ['coinage','iron'], representation: 'coin-issuing community',
      languages: ['Middle Indo-Aryan varieties'], refs: ['northIndianCoins'],
      note: 'The distribution of coins places the community between Jaipur and Agra. The seat marks the western part of that zone; ruler, capital and boundary with Mathura are unknown.',
      rings: [[[26.6,75.61],[27.54,75.48],[28.09,76.15],[27.88,76.48],[27.38,76.94],[26.84,77.29],[26.49,76.49]]] });
    add({ n: 'Vidisha', cap: [23.55,77.8,'Besnagar (Vidisha)'], pop: 0.45, people: 'indus',
      color: '#487f79', k: 'city', gov: null, inst: ['coinage','iron'], representation: 'city and hinterland',
      languages: ['Middle Indo-Aryan varieties'], refs: ['vidisha'],
      note: 'Besnagar and the Betwa–Bes basin anchor this local polity. Civic issues attest local authorities, while their relationship to larger dynasties at the turn of the era is uncertain.',
      rings: [[[22.96,77.15],[23.71,76.97],[24.23,77.57],[24.24,78.19],[23.68,78.56],[23.09,78.27]]] });
    add({ n: 'Magadha', people: 'gangetic', color: '#ae8354', representation: 'regional core', languages: ['Eastern Middle Indo-Aryan varieties'],
      refs: ['india'], note: 'Pataliputra and its middle Ganges hinterland; the ruling succession after the Kanvas is unclear.',
      rings: [[[24.55,82.85],[25.51,82.11],[26.41,83.16],[26.92,85.2],[26.61,86.89],[25.57,87.57],[24.67,86.98],[24.2,85.03]]] });
    add({ n: 'Kalinga', cap: [20.23,85.85,'Sisupalgarh'], pop: 1.8, people: 'kalingans', color: '#748b73',
      representation: 'regional core', languages: ['Middle Indo-Aryan varieties'], refs: ['kalinga','india'],
      note: 'Coastal core around excavated Sisupalgarh; its ancient name and the chronology of Kharavela remain disputed.',
      rings: [[[18.1,83.34],[18.9,82.83],[20.23,83.88],[21.47,85.29],[21.67,87.03],[20.47,87.26],[19.33,85.23]]] });
    add({ n: 'Satavahana dynasty', people: 'dravida', color: '#af6850', dynasty: 'Satavahana', languages: ['Prakrit','Dravidian varieties'],
      refs: ['india','periplus'], note: 'Western and central Deccan core. The eastern limit and regnal sequence differ across chronologies.',
      rings: [[[15.14,73.73],[17.6,72.82],[20.33,72.67],[21.33,74.29],[21.72,76.1],[21.80,78.71],[21.28,80.05],[20.42,80.79],[19.23,80.83],[18.48,80.61],[17.6,80.16],[16.42,79.37],[15.20,78.87],[14.88,77.6],[15.26,76.26]]] });
    add({ n: 'Chera', cap: [10.96,78.08,'Karur'], pop: 1.15, people: 'tamils', color: '#68845b', dynasty: 'Chera',
      languages: ['Old Tamil'], refs: ['tamil','periplus'], note: 'Karur anchors the inland core. The identification of Vanji and the site of Muziris is disputed.',
      rings: [[[9.27,76.18],[10.36,75.73],[12.12,74.98],[12.28,75.94],[11.68,76.95],[11.45,78.14],[10.84,78.24],[10.45,77.62],[10.03,77.06],[9.28,76.74]]] });
    add({ n: 'Chola', people: 'tamils', color: '#bd8350', dynasty: 'Chola', languages: ['Old Tamil'], refs: ['tamil','periplus'],
      rings: [[[10.38,78.45],[10.97,78.23],[11.61,78.12],[12.38,79.05],[12.53,80.24],[11.32,80.03],[10.25,79.91]]] });
    add({ n: 'Pandya', people: 'tamils', color: '#578e9b', dynasty: 'Pandya', languages: ['Old Tamil'], refs: ['tamil','periplus'],
      rings: [[[8.02,77.38],[8.67,77.18],[9.42,77.19],[10.24,77.57],[10.49,78.44],[10.16,79.31],[9.14,79.22],[8.17,78.19]]] });
    add({ n: 'Anuradhapura', people: 'lankans', color: '#9e7855', ruler: 'Bhatika Abhaya', dynasty: 'House of Vijaya (chronicle tradition)',
      languages: ['Early Sinhala Prakrit','Old Tamil'], refs: ['lanka'], note: 'Northern dry-zone core; regnal dates follow a later chronicle tradition.',
      rings: [[[7.38,79.71],[8.65,79.62],[9.6,79.97],[9.63,80.59],[8.63,81.49],[7.81,81.63],[7.46,80.83]]] });

    // Northeast Asia. Lelang is an imperial commandery. The three southern
    // Samhan groupings pool small polities; Gyeongju and Gimhae are site anchors.
    add({ n: 'Goguryeo', cap: [41.31,125.42,'Jolbon (Huanren basin)'], people: 'koreans', color: '#865a75',
      dynasty: 'Go (traditional genealogy)', ruler: 'Yuri (chronicle tradition)', languages: ['Goguryeo (poorly attested)'],
      refs: ['korea'], rings: [[[40.61,124.47],[41.53,124.22],[42.33,125.36],[42.44,126.95],[41.68,127.75],[40.98,126.97]]] });
    add({ n: 'Buyeo', cap: [43.85,126.55,'Songhua basin'], people: 'buyeo', pop: 0.23, color: '#9d8562',
      languages: ['Buyeo (poorly attested)'], refs: ['korea'], note: 'Approximate central Songhua basin. No securely identified year-one court site.',
      rings: [[[42.64,125.2],[43.36,124.08],[44.86,124.43],[45.52,126.78],[44.77,128.02],[43.14,127.7]]] });
    add({ n: 'Mahan', cap: [36.86,127.16,'Cheonan basin'], pop: 0.49, people: 'samhan', color: '#7b8d57',
      representation: 'regional chiefdoms', gov: 'confederacy', languages: ['Mahan varieties (poorly attested)'], refs: ['korea'],
      rings: [[[34.21,126.02],[35.49,125.76],[36.94,126.11],[37.75,126.47],[37.66,127.59],[36.77,127.96],[35.59,127.62],[34.56,127.57]]] });
    add({ n: 'Jinhan', cap: [35.84,129.21,'Saro (Gyeongju basin)'], pop: 0.23, people: 'samhan', color: '#a46c52',
      representation: 'regional chiefdoms', gov: 'confederacy', languages: ['Jinhan varieties (poorly attested)'], refs: ['korea'],
      rings: [[[35.48,128.49],[36.16,128.07],[36.88,128.49],[36.86,129.51],[35.63,129.57],[35.33,129.06]]] });
    add({ n: 'Byeonhan', cap: [35.23,128.88,'Gimhae basin'], pop: 0.18, people: 'samhan', color: '#638e94',
      representation: 'regional chiefdoms', gov: 'confederacy', languages: ['Byeonhan varieties (poorly attested)'], refs: ['korea'],
      rings: [[[34.63,127.66],[35.58,127.55],[36.14,128.06],[35.7,128.48],[35.41,128.87],[35.22,129.12],[34.69,128.64]]] });
    add({ n: 'Han dynasty', color: '#b48a24', dynasty: 'Liu', ruler: 'Emperor Ping', languages: ['Old Chinese','Regional languages of the southern and western commanderies'],
      refs: ['han','korea','silk','population'], populationBasis: '58 million scenario benchmark. Reconstructions of the year 2 register differ; the UN historical survey reports 59.5 million.',
      note: 'Hexi and Liaodong corridors, Lelang and Jiaozhi are included. Tarim protectorate client oases retain local government.',
      rings: [
        [[20.72,109.72],[22.18,107.02],[22.42,105.02],[22.88,103.49],[23.47,102.24],[24.67,101.13],[26.41,100.34],[28.22,101.29],[30.62,102.07],[32.65,103.6],[33.89,104.21],[35.68,102.61],[36.95,102.14],[37.49,103.58],[37.72,105.35],[39.42,106.71],[40.93,107.36],[41.11,109.96],[40.84,112.57],[41.46,115.31],[41.31,117.98],[42.22,120.12],[42.62,122.43],[42.12,124.28],[41.64,125.01],[40.3,124.68],[38.59,121.19],[39.89,121.45],[40.44,121.8],[39.41,119.68],[38.03,118.14],[37.43,120.51],[37.75,122.71],[36.68,122.75],[35.09,120],[31.97,122.32],[30.58,122.3],[28.09,121.98],[25.18,119.99],[23.02,117.09],[21.81,114.23],[21.14,110.94]],
        [[36.1,102.08],[37.34,101.87],[38.24,100.03],[39.36,98.13],[39.74,94.14],[40.07,93.21],[40.92,94.02],[40.68,97.33],[40.16,99.12],[38.8,101.41],[37.42,104.04]], // Hexi/Dunhuang
        [[37.78,125.03],[39.21,124.54],[40.29,124.49],[40.43,125.55],[39.59,126.45],[38.38,126.82],[37.74,126.47]], // Lelang, centred on the Taedong
        [[17.62,106.04],[18.71,105.11],[20.47,104.65],[21.71,104.54],[22.55,105.43],[22.54,107.55],[21.23,108.29],[20.38,106.92],[18.81,106.31]]
      ] });
    add({ n: 'Beikthano', cap: [20.01,95.38,'Beikthano'], pop: 0.08, k: 'city', people: 'pyu', color: '#a57f55',
      representation: 'settlement hinterland', languages: ['Pyu (later attested)'], refs: ['pyu'],
      note: 'Early dry-zone settlement. Later Pyu walled cities did not form one year-one empire.',
      rings: [[[19.28,94.84],[19.64,94.53],[20.55,94.42],[20.92,94.81],[20.86,95.48],[20.52,95.82],[19.58,95.83],[19.25,95.38]]] });
    add({ n: 'Angkor Borei', cap: [10.99,104.98,'Angkor Borei'], pop: 0.07, k: 'city', people: 'mekongdelta', color: '#62866c',
      representation: 'settlement hinterland', languages: [], refs: ['mekong','deltaSurvey'],
      note: 'Occupied lower Mekong centre. The larger Funan of later records cannot be securely mapped in 1 CE.',
      rings: [[[10.10,104.85],[10.35,104.44],[10.91,104.36],[11.57,104.46],[11.67,104.99],[11.39,105.38],[10.57,105.65],[10.18,105.37]]] });

    // American archaeological centres. Model a valley/catchment at game scale;
    // government, ethnic affiliation and single-year census are rarely recoverable.
    add({ n: 'Teotihuacan', people: 'meso', color: '#b65f4a', pop: 0.1, representation: 'settlement hinterland',
      languages: [], refs: ['year','viru'], note: 'Early urban centre in the northeastern Basin of Mexico; language and ruling house unknown.',
      rings: [[[19.29,-99.12],[19.56,-99.23],[20.06,-99.01],[20.04,-98.62],[19.65,-98.52],[19.28,-98.81]]] });
    add({ n: 'Monte Albán', people: 'zapotec', color: '#a58a54', pop: 0.15, languages: ['Zapotecan varieties'], refs: ['viru'],
      rings: [[[16.48,-96.95],[16.83,-97.25],[17.39,-97.08],[17.51,-96.69],[17.11,-96.2],[16.67,-96.42]]] });
    add({ n: 'El Mirador', people: 'lowmaya', color: '#678663', pop: 0.12, representation: 'settlement hinterland',
      languages: ['Mayan varieties'], refs: ['maya'], note: 'Mirador basin centre and connected settlements. Preclassic territorial reach is uncertain.',
      rings: [[[17.38,-90.39],[17.97,-90.46],[18.25,-89.97],[18.1,-89.59],[17.71,-89.42],[17.36,-89.78]]] });
    // Opening populations are rough catchment allocations. The Classic-era Maya royal
    // houses and territorial reconstructions would be anachronistic at this date.
    const regionalCentres = [
      ['Cuicuilco',19.30,-99.18,'meso',0.022,'#a17c4a','mexicoBasin','Southern Basin of Mexico centre. Its decline and the timing of competition with Teotihuacan remain debated.',
        [[19.10,-99.29],[19.41,-99.34],[19.47,-99.13],[19.31,-98.98],[19.12,-99.04]]],
      ['Cholula',19.06,-98.30,'meso',0.031,'#a7506f','cholula','Urban centre on the Puebla–Tlaxcala plain during the Late Preclassic.',
        [[18.83,-98.57],[19.20,-98.53],[19.34,-98.26],[19.12,-98.05],[18.88,-98.13]]],
      ['Calakmul',18.10,-89.81,'lowmaya',0.025,'#838e4e','mayaLowlands','Late Preclassic settlement in the northern Mirador basin. Its later Snake dynasty belongs to the Classic period.',
        [[17.98,-90.02],[18.34,-90.12],[18.51,-89.79],[18.27,-89.45],[18.03,-89.52]]],
      ['Tikal',17.22,-89.62,'lowmaya',0.035,'#549e86','mayaLowlands','Late Preclassic ceremonial centre in the central Petén. Its named royal sequence begins later.',
        [[16.91,-89.78],[17.24,-89.89],[17.40,-89.64],[17.32,-89.43],[17.01,-89.42]]],
      ['Lamanai',17.75,-88.65,'lowmaya',0.018,'#508887','lamanai','Late Preclassic centre on the New River Lagoon, with access to the Caribbean coastal exchange network.',
        [[17.48,-88.72],[17.76,-88.86],[18.03,-88.72],[17.92,-88.49],[17.56,-88.48]]],
      ['Izapa',14.92,-92.18,'lowmaya',0.022,'#a87455','izapa','Occupied Soconusco piedmont centre after its Late Formative peak. The language of its inhabitants is uncertain.',
        [[14.65,-92.38],[15.04,-92.42],[15.18,-92.20],[14.99,-91.99],[14.75,-92.02]]],
      ['Takalik Abaj',14.64,-91.73,'lowmaya',0.018,'#967b4c','takalik','Pacific piedmont centre on the long-distance exchange route through southern Guatemala.',
        [[14.42,-91.87],[14.72,-91.95],[14.85,-91.70],[14.65,-91.51],[14.48,-91.55]]]
    ];
    for (const [n, lat, lon, people, pop, color, ref, note, ring] of regionalCentres) {
      add({ n, cap: [lat, lon, n], k: 'city', people, pop, color, refs: [ref], note,
        representation: 'settlement hinterland', languages: people === 'lowmaya' && lat > 16 ? ['Mayan varieties'] : [], rings: [ring] }); // the Pacific piedmont's language is uncertain
    }
    add({ n: 'Kaminaljuyú', cap: [14.63,-90.55,'Kaminaljuyú'], k: 'city', pop: 0.07, people: 'lowmaya', color: '#89729b',
      representation: 'settlement hinterland', languages: [], refs: ['maya'], note: 'Guatemala Valley centre; the language of its Preclassic inhabitants is uncertain.',
      rings: [[[14.27,-90.78],[14.79,-90.94],[14.97,-90.53],[14.74,-90.22],[14.34,-90.25]]] });
    add({ n: 'Virú', cap: [-8.42,-78.75,'Gallinazo Group'], k: 'city', pop: 0.025, people: 'andes', color: '#b48555',
      representation: 'valley polity', languages: [], refs: ['viru'], note: 'Lower Virú valley settlement hierarchy. Moche expansion is later.',
      rings: [[[-8.62,-78.85],[-8.37,-78.97],[-8.24,-78.75],[-8.29,-78.47],[-8.55,-78.61]]] });
    add({ n: 'Cahuachi', cap: [-14.82,-75.12,'Cahuachi'], k: 'city', pop: 0.03, people: 'andes', color: '#b96252',
      representation: 'ceremonial catchment', languages: [], refs: ['nasca','andes'], note: 'Early Nasca ceremonial centre. Target includes farming households in the valleys.',
      rings: [[[-15.16,-75.3],[-14.72,-75.54],[-14.4,-75.33],[-14.49,-74.94],[-14.89,-74.77]]] });
    add({ n: 'Pukará', cap: [-15.04,-70.37,'Pukará'], k: 'city', pop: 0.06, people: 'titicaca', color: '#967b96',
      representation: 'settlement hinterland', languages: [], refs: ['pukara','andes'], note: 'Northern Titicaca basin centre during the Late Formative.',
      rings: [[[-15.62,-70.43],[-15.27,-70.78],[-14.61,-70.67],[-14.59,-70.18],[-15.08,-69.88],[-15.52,-70.03]]] });

    // Capitals are always kept at their historical coordinates in s.cap; site
    // names in parentheses identify archaeological locations or disputed matches.
    // Rank measures display priority: 3 major city, 2 regional centre, 1 smaller site.
    // null owner is an inhabited site outside an assigned state. The rendering
    // cell is disposable; the coordinate and distinct site record are not.
    function sites(owner, rows) {
      for (const [lat, lon, name, rank] of rows) towns.push([lat, lon, name, owner, rank]);
    }
    sites('Roman Empire', [
      [31.2,29.91,'Alexandria',3],[30.15,31.31,'Heliopolis in Egypt',2],[29.85,31.25,'Memphis',2],[25.7,32.64,'Thebes',2],
      [24.09,32.9,'Syene',2],[23.91,35.47,'Berenike',2],[26.16,34.24,'Myos Hormos',2],
      [32.82,21.86,'Cyrene',3],[32.7,20.95,'Ptolemais in Cyrenaica',2],[32.9,21.97,'Apollonia of Cyrene',2],
      [32.12,20.07,'Berenike in Cyrenaica',2],[32.64,14.29,'Lepcis Magna',2],[32.79,12.49,'Sabratha',2],[36.85,10.32,'Carthage',3],
      [36.2,36.16,'Antioch on the Orontes',3],[34.12,35.65,'Byblos',2],[33.27,35.2,'Tyre',2],[33.89,35.5,'Berytus',2],
      [37.94,27.34,'Ephesus',3],[37.53,27.28,'Miletus',2],[39.13,27.18,'Pergamon',2],[40.43,29.72,'Nicaea',2],
      [37.97,23.73,'Athens',3],[37.91,22.88,'Corinth',2],[40.64,22.94,'Thessalonica',2],[35.06,24.95,'Gortyn',2],
      [40.85,14.25,'Neapolis',2],[40.75,14.49,'Pompeii',1],[41.75,12.29,'Ostia',2],[45.46,9.19,'Mediolanum',2],
      [45.77,4.82,'Lugdunum',2],[43.3,5.37,'Massalia',2],[49.76,6.64,'Augusta Treverorum',2],
      [41.12,1.25,'Tarraco',2],[37.88,-4.78,'Corduba',2],[38.92,-6.34,'Augusta Emerita',2],[36.53,-6.3,'Gades',2]
    ]);
    sites('Judaea', [[32.5,34.89,'Caesarea Maritima',2],[32.28,35.19,'Sebaste',1],[31.85,35.45,'Jericho',1]]);
    sites('Nabataean Kingdom', [[26.8,37.96,'Hegra',2],[30.79,34.77,'Oboda',1]]);
    sites('Mauretania', [[34.07,-5.55,'Volubilis',2],[35.78,-5.81,'Tingis',2]]);
    sites('Kush', [[18.54,31.83,'Napata',2],[16.27,32.66,'Naqa',1]]);
    sites('Aksum', [[15.26,39.66,'Adulis',2],[14.28,39.02,'Yeha',1]]);
    sites('Hadramawt', [[14.01,48.34,'Qana',2]]);
    sites('Parthian Empire', [[33.1,44.52,'Seleucia on the Tigris',3],[32.54,44.42,'Babylon',2],[32.19,48.25,'Susa',2],
      [34.8,48.52,'Ecbatana',2],[37.95,58.21,'Nisa',2],[37.66,62.19,'Margiana (Merv)',2]]);
    sites('Armenia', [[40.16,44.29,'Armavir',1]]);
    sites('Pontus', [[41.00,39.72,'Trapezus (Trabzon)',2],[40.92,38.39,'Pharnacia',2],
      [42.15,41.68,'Phasis (Rioni estuary)',2],[43.00,41.02,'Dioscurias',2]]);
    sites('Indo-Scythia', [[34.17,71.74,'Pushkalavati',2]]);
    sites('Magadha', [[25.01,85.42,'Rajagriha',2],[25.99,85.12,'Vaishali',2]]);
    sites('Satavahana dynasty', [[19.22,73.05,'Kalyan',2],[19.98,73.78,'Nasik',2],[18.3,76.13,'Tagara',2]]);
    sites('Chola', [[11.14,79.85,'Kaveripattinam',2]]);
    sites('Chera', [[10.16,76.21,'Muziris (Periyar estuary)',2],[11.08,77.54,'Kodumanal',1]]);
    sites('Pandya', [[8.67,78.08,'Korkai',2]]);
    sites('Anuradhapura', [[8.98,79.96,'Mahatittha',2]]);
    sites('Han dynasty', [[34.73,112.6,'Luoyang',3],[30.67,104.06,'Chengdu',3],[36.82,118.31,'Linzi',2],
      [32.39,119.43,'Guangling',2],[30.35,112.18,'Jiangling',2],[23.13,113.26,'Panyu',3],[26.08,119.3,'Dongye',2],
      [36.06,103.78,'Jincheng region',2],[40.14,94.66,'Dunhuang',2],[40.0,116.33,'Ji',2],[41.27,123.18,'Xiangping',2],
      [38.99,125.74,'Lelang (Wangxian)',2],[21.05,106.04,'Luy Lâu',2]]);
    sites('El Mirador', [[17.68,-89.83,'Nakbé',2],[17.57,-89.90,'El Tintal',2],[17.571,-90.073,'Xulnal',1]]);
    sites(null, [[17.39,-89.63,'Uaxactún',2],[17.28,-89.34,'Cival',2],[16.51,-90.06,'Ceibal',2],
      [-16.55,-68.67,'Early Tiwanaku',2],[13.89,-4.53,'Jenné-jeno',2],[33.32,130.39,'Yoshinogari',2],
      [24.96,89.34,'Mahasthangarh',2],[22.48,87.92,'Tamralipti',2],[25.34,83.01,'Varanasi',2],
      [25.34,81.39,'Kaushambi',2],[21.7,72.99,'Barygaza',2],[16.58,80.36,'Dhanyakataka',2],
      [14.67,109.05,'Sa Huynh',1],[39.36,-83.09,'Hopewell Mound Group',1]]);
    H.states = states;
    H.towns = towns;
    // Surveyed seats and outlines stay at full precision. These assignments
    // resolve inhabited footprints too narrow for the simulation's 1° centres.
    // Give Gimhae the western cell and Saro the eastern one; the Gyeongju and
    // Gimhae centres would otherwise both snap to the lower Nakdong valley.
    H.gridAssignments = [
      // Trabzon's coastline and the Soar crossing fall between land-cell centres.
      [40.5,39.5,'Pontus'], [52.5,-1.5,'Corieltavi'],
      [51.5,0.5,'Trinovantes'], [32.5,35.5,'Galilee'],
      [31.5,35.5,'Judaea'], [35.5,128.5,'Byeonhan'], [35.5,129.5,'Jinhan'],
      [10.5,105.5,'Angkor Borei'], [19.5,-98.5,'Teotihuacan'],
      [19.5,-99.5,'Cuicuilco'], [18.5,-98.5,'Cholula'], [18.5,-89.5,'Calakmul'],
      [16.5,-89.5,'Tikal'], [17.5,-88.5,'Lamanai'], [15.5,-92.5,'Izapa'], [14.5,-91.5,'Takalik Abaj'],
      [17.5,-96.5,'Monte Albán'], [17.5,-89.5,'El Mirador'],
      [-8.5,-78.5,'Virú'], [-14.5,-75.5,'Cahuachi']
    ];
    const cellKey = (lat, lon) => (lat + 89.5) * 360 + lon + 179.5;
    const assignments = new Map(H.gridAssignments.map(([lat, lon, name]) => [cellKey(lat, lon), name]));
    // Bucket the geographic rings once. Both the precise site queries and the
    // rasterisation use the same small, ordered list in each 5° square.
    const tiles = new Map();
    const tile = (row, col) => row * 72 + col;
    const rowOf = lat => Math.floor((lat + 90) / 5);
    const colOf = lon => Math.floor((lon + 180) / 5);
    for (const s of states) for (const [i, ring] of s.rings.entries()) {
      const [south, north, west, east] = s.parts[i];
      const entry = { ring, name: s.n };
      for (let row = rowOf(south); row <= rowOf(north); row++) {
        for (let col = colOf(west); col <= colOf(east); col++) {
          const key = tile(row, col);
          if (!tiles.has(key)) tiles.set(key, []);
          tiles.get(key).push(entry);
        }
      }
    }
    function contains(ring, lat, lon) {
      let hit = false;
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [a, b] = ring[i], [c, d] = ring[j];
        if ((a > lat) !== (c > lat) && lon < b + (d - b) * (lat - a) / (c - a)) hit = !hit;
      }
      return hit;
    }
    H.ownerAt = (lat, lon) => {
      if (Number.isInteger(lat + 0.5) && Number.isInteger(lon + 0.5)) {
        const proxy = assignments.get(cellKey(lat, lon));
        if (proxy) return proxy;
      }
      const entries = tiles.get(tile(rowOf(lat), colOf(lon)));
      if (entries) for (const e of entries) if (contains(e.ring, lat, lon)) return e.name;
      return null;
    };

    const inside = (lat, lon, b) => lat >= b[0] && lat <= b[1] && lon >= b[2] && lon <= b[3];
    // A box whose edges wander by up to a degree and a half (less for a small box), so an assignment by box never draws a rectangle.
    const hash = (x, y) => { let h = Math.imul(x * 374761393 + y * 668265263, 1274126177); h ^= h >>> 13; h = Math.imul(h, 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
    const smooth = (lat, lon) => { const x = lon / 3, y = lat / 3, ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
      const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), e = hash(ix + 1, iy + 1); return a + (b - a) * sx + (c - a) * sy + (a - b - c + e) * sx * sy; };
    const ragged = (lat, lon, b) => {
      const k = Math.cos(lat * Math.PI / 180), r = Math.min(1.5, 0.3 * Math.min(b[1] - b[0], (b[3] - b[2]) * k));
      return Math.min(lat - b[0], b[1] - lat, (lon - b[2]) * k, (b[3] - lon) * k) > r * (2 * smooth(lat + 17.3, lon - 41.9) - 1);
    };
    const area = b => (b[1] - b[0]) * (b[3] - b[2]);
    // Peoples placed where the seeding reaches no land of theirs: small islands within their boxes.
    const islanders = ['hibernians','lankans','tasmanians','westpolynesians','hlai','sahuynh','lapita','formosans','philippines','austro','carib','antilleans','yayoi','emishi','papuans','norse','iberians','subarctic','aridam'];
    H.peopleAt = (lat, lon, owner, seeded) => {
      if (owner === 'Pontus' && ragged(lat, lon, people.get('colchians').box)) return 'colchians';
      // The baseline Greek seed begins at 36°N. Crete's coastal land cells
      // otherwise receive no inhabitants, even though Gortyn was a provincial seat.
      if (owner === 'Roman Empire' && inside(lat, lon, [34.76,35.81,23.24,26.51])) return 'greeks';
      if (owner === 'Han dynasty') {
        if (inside(lat, lon, [17.5,22,103.5,108.5])) return 'viet';
        if (inside(lat, lon, [37.7,40.5,124.5,127])) return 'koreans';
      }
      // A realm's own people hold its land within their home, unless a more specific people has its own home there
      // (the Dingling inside the Xiongnu ring, the Thracians beside the Dacians).
      const id = byOwner.get(owner);
      if (id && ragged(lat, lon, people.get(id).box)) {
        const s = seeded && people.get(seeded);
        if (!s || s.id === id || !inside(lat, lon, s.box) || area(s.box) >= area(people.get(id).box)) return id;
      }
      if (!seeded) for (const p of islanders.map(id => people.get(id))) if (inside(lat, lon, p.box)) return p.id;
      return null;
    };
    // Settlers beside the people of the place ('*'): shares of a cell's inhabitants, not separate census totals. Greek cities from
    // the colonies of the Archaic age and the Hellenistic foundations; Roman colonies and veteran settlements of Caesar and
    // Augustus; Han garrisons and migrants in the commanderies of Lelang, Lingnan, Jiaozhi and Yizhou.
    const settlers = [
      // Greeks
      [[30.5,31.6,29.4,31], 'greeks', 0.3],       // Alexandria and the western Delta
      [[28.9,30.2,30.4,31.6], 'greeks', 0.12],    // Memphis and the Fayum
      [[32,33.2,19.8,22.8], 'greeks', 0.5],       // the Cyrenaican Pentapolis
      [[40.3,41.2,13.8,15.2], 'greeks', 0.2],     // Neapolis and Cumae
      [[37.8,40.7,15.5,18.6], 'greeks', 0.3],     // Taras, Rhegion, Kroton
      [[36.5,38.4,14.4,15.8], 'greeks', 0.35],    // Syracuse, Catana, Messana
      [[36.5,40.3,25.5,28.6], 'greeks', 0.6],     // Ionia, Aeolis and Caria
      [[40.2,41.3,26.5,30.5], 'greeks', 0.4],     // the Propontis
      [[40.8,42.2,33,40], 'greeks', 0.3],         // Sinope, Amisos, Trapezus
      [[41,44.5,27.4,29.2], 'greeks', 0.35],      // Byzantion, Apollonia, Odessos, Tomis
      [[46,47,30.5,32.6], 'greeks', 0.4],         // Olbia and Tyras
      [[35.2,36.7,35.6,36.9], 'greeks', 0.35],    // Antioch, Seleucia Pieria, Laodicea
      [[31.9,33.1,35.6,36.5], 'greeks', 0.25],    // the Decapolis
      [[34.4,35.8,32,34.7], 'greeks', 0.85],      // Cyprus
      [[43,43.7,4.6,7.6], 'greeks', 0.3],         // Massalia, Antipolis, Nikaia
      [[32.6,33.5,44,44.9], 'greeks', 0.2],       // Seleucia on the Tigris
      // Latin colonists
      [[42.8,44.4,1.8,7.2], 'latins', 0.12],      // Narbo, Baeterrae, Arelate, Forum Julii
      [[45.4,46.2,4.4,5.4], 'latins', 0.1],       // Lugdunum
      [[36.7,38.4,-7,-3.4], 'latins', 0.25],      // Baetica: Corduba, Hispalis, Italica
      [[37.4,41.6,-1.6,1.6], 'latins', 0.2],      // Tarraco, Valentia, Carthago Nova
      [[38.4,39.4,-7,-5.8], 'latins', 0.15],      // Augusta Emerita
      [[36.4,37.4,9.4,10.6], 'latins', 0.2],      // Colonia Julia Carthago
      [[42.9,44.6,15,17.8], 'latins', 0.2],       // Salona, Iader, Narona
      [[37.5,38.3,22.4,23.3], 'latins', 0.2],     // Laus Julia Corinthus
      [[33.6,34.2,35.3,35.8], 'latins', 0.15],    // Berytus
      [[49.5,51.3,6,8.5], 'latins', 0.05],        // the Rhine legions and their camp towns
      // Han settlers
      [[37.7,40.5,124.5,127], 'han', 0.3],        // Lelang
      [[20.2,21.6,105.2,106.9], 'han', 0.12],     // Jiaozhi, the Red River delta
      [[22,24.2,112,114.8], 'han', 0.3],          // Panyu and the Pearl River
      [[21.5,24.6,108,112], 'han', 0.15],         // Cangwu and Yulin
      [[25,27.2,118.4,120.2], 'han', 0.15],       // Dongye, the Min valley
      [[24.4,25.6,102.2,103.4], 'han', 0.1],      // Yizhou, by Lake Dian
    ];
    H.mixAt = (W, c) => {
      const lat = W.lat[c], lon = W.lon[c];
      let mix = null;
      for (const [b, id, share] of settlers) if (inside(lat, lon, b)) (mix ||= {})[id] = Math.max(mix[id] || 0, share);
      if (!mix) return null;
      const settled = Object.values(mix).reduce((a, v) => a + v, 0);
      mix['*'] = Math.max(0.1, 1 - settled);
      return mix;
    };
  }
  return { configure, sources };
})();

