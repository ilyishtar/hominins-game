// Opening autosomal estimates, expressed as percentages of a population's
// genome. Broad regional proxies are used where there is no local ancient
// sample. These values participate in ordinary descent, mixing and drift.
// Bergström et al., Science 2020 (doi:10.1126/science.aay5012);
// Sankararaman et al., Current Biology 2016 (doi:10.1016/j.cub.2016.03.037);
// Harris et al., Current Biology 2023 (doi:10.1016/j.cub.2023.09.066).
'use strict';
const HistoryAncestry = (() => {
  const profiles = {
    west: [2.1, 0.02], east: [2.4, 0.08], south: [2.0, 0.10],
    steppe: [2.2, 0.06], america: [2.2, 0.06], islandSE: [2.2, 0.25],
    sahul: [2.4, 2.8], pacific: [2.3, 0.8], northAfrica: [1.3, 0.01],
    horn: [0.7, 0], africa: [0.1, 0], caribbean: [1.0, 0.03],
    modernLatin: [1.8, 0.04], malagasy: [1.1, 0.12],
    // Approximate intermediate proxy for the diverse southern African, European
    // and Asian origins documented in PMID 20346436. These are game estimates.
    cape: [0.9, 0.03]
  };
  const groups = {};
  const group = (key, ids) => ids.split(' ').forEach(id => { groups[id] = key; });
  group('west', 'latins gauls iberians britons germani norse greeks thracians anatolians syrians mesop armenians persians balts arabs sabaeans hibernians cyrenaicans westeu nordic easteu russians turks iranians northam aus polynesia');
  group('northAfrica','egyptians berbers garamantes nafr egypt');
  group('steppe','saka sarmatians siberians bactrians sibeu');
  group('east','han yue koreans yayoi emishi xiongnu xianbei buyeo samhan mongols tibetans zhangzhung chinese japanese tibet arctic viet mon pyu sahuynh mekongdelta mainsea');
  group('south','indus dravida southasia gandhara gangetic bengal kalingans tamils lankans');
  group('west','afghans israelis');
  group('america','meso aridam woodland subarctic andes amazon southam carib arcam lowmaya highmaya zapotec viru nasca highandes titicaca');
  group('sahul','papuans australians tasmanians');
  group('pacific','lapita westpolynesians oceania maori hawaiians');
  group('islandSE','austro philippines islsea filipinos');
  group('africa','sahel bantu khoisan inlandniger westafr centafr southafr');
  group('horn','aksumites nubians eastafr');
  group('modernLatin','northernsa chileans rioplata pacificsa centralam mexicans brazil');
  group('america','andeans'); group('caribbean','haitians'); group('malagasy','madagascar');

  // Calibrations for the game's simplified recessive/complexion model, not
  // measured allele frequencies for each historical population. Pigmentation
  // varies within and across European populations (Katsara & Nothnagel 2019;
  // Martiniano et al., Nature Communications 2016, doi:10.1038/ncomms10326).
  const pigment = {};
  function colours(ids, herc2, kitlg, mc1r) {
    for (const id of ids.split(' ')) pigment[id] = { herc2, kitlg, mc1r };
  }
  colours('norse nordic', 0.79, 0.54, 0.14);
  colours('germani balts estonians latvians lithuanians russians easteu', 0.65, 0.32, 0.11);
  colours('westeu euroSA', 0.62, 0.30, 0.16);
  colours('britons gauls hibernians', 0.52, 0.24, 0.16);
  colours('latins iberians greeks thracians cyrenaicans', 0.32, 0.12, 0.08);
  colours('northam polynesia aus', 0.53, 0.25, 0.13);
  colours('turks iranians anatolians armenians persians bactrians georgians azeris', 0.29, 0.07, 0.05);
  colours('rioplata chileans brazil', 0.31, 0.09, 0.06);
  function references(S, newLineage) {
    const source = (name, common, region) => {
      const L = newLineage(name, common, null, region);
      // No living population or dated extinction event in the playable era.
      L.ancestryReference = true; L.died = L.born = S.t0 + 1;
      return L.id;
    };
    return [source('H. neanderthalensis', 'Neanderthals', 7), source('Denisovans', 'Denisovans', 8)];
  }
  function seed(d, p, id, S, sources) {
    if (!sources) return;
    const key = p.ancestryProfile ?? (p.id === 'carib' && id === '1950' ? 'caribbean' : (groups[p.id] || groups[p.demoLike] || groups[p.parent])); // a people split from a regional record shares its proxy
    if (key) {
      const [n, den] = profiles[key];
      d.anc = { [d.lineage]: 1 - (n + den) / 100 };
      if (n) d.anc[sources[0]] = n / 100;
      if (den) d.anc[sources[1]] = den / 100;
      // Surviving autosomal DNA does not imply surviving archaic Y or mtDNA.
      d.ancY = { [d.lineage]: 1 }; d.ancMt = { [d.lineage]: 1 };
    }
    Object.assign(d.alleles, pigment[p.id] || pigment[p.parent] || {});
    if (p.id === 'arcam') d.alleles.fads = 0.7;
    if (['tibet','tibetans','zhangzhung'].includes(p.id)) d.alleles.egln1 = 0.55;
    // Approximate the broad cline mapped by Howes et al. (2011,
    // doi:10.1038/ncomms1265). The two Sahel records extend north of the core.
    const kin = p.parent || p.id;
    if (['bantu','westafr','centafr'].includes(kin)) d.alleles.duffy = 0.88;
    if (kin === 'sahel') d.alleles.duffy = 0.55;
  }
  return { references, seed };
})();
