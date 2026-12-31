// Residents of selected 1950 census districts. A mix describes people
// sharing land. Genetic ancestry and population identity have separate models.
'use strict';
const HistoryDiaspora = (() => {
  function configure(H, demography) {
    const people = new Map(H.peoples.map(p => [p.id, p]));
    people.get('westeu').languages ??= ['English', 'French', 'German', 'Italian', 'Spanish', 'other European languages'];
    people.get('aus').languages ??= ['English', 'other community languages'];
    people.get('northam').languages ??= ['English', 'French', 'other community languages'];
    function community(region, id, n, box, c, pop, languages, traits, ancestryProfile) {
      const p = people.get(region);
      H.peoples.push({ ...p, id, n, box, c, pop, languages, tr: traits.tr, al: traits.al,
        ancestryProfile, demoLike: region });
      p.pop -= pop;
    }
    community('northam', 'blackAmericans', 'Black Americans', [30,35,-91,-82], [33,-90],
      15.042, ['English'], people.get('westafr'), 'africa');
    community('northam', 'firstNations', 'First Nations in Canada', [49,59,-110,-86], [53,-106],
      0.156, ['Cree', 'Ojibwe', 'Dene languages', 'other First Nations languages', 'English', 'French'],
      people.get('arcam'), 'america');
    community('aus', 'indigenousAus', 'Aboriginal and Torres Strait Islander peoples', [-24,-12,129,138], [-14,134],
      0.093, ['Aboriginal Australian languages', 'Torres Strait Islander languages', 'English'], people.get('oceania'), 'sahul');
    for (const id of ['westeu', 'northam', 'aus', 'polynesia'])
      people.get(id).historicalAncestry = 'European origin';

    // US NCHS life tables (1950); the 1950 nonwhite TFR is a period proxy
    // (National Academies, America Becoming, vol. I, ch. 3). For Indigenous
    // Australia use Bathurst Island's 1952–56 TFR (CAEPR DP 31) and the
    // NT 1958–60 survival estimate (Jones, A Blanket a Year).
    demography.blackAmericans = [3.6, 60.8];
    demography.firstNations = demography.arcam;
    demography.indigenousAus = [4.6, 50];

    const originalDistrict = H.districtAt;
    const originalMix = H.mixAt;
    if (!originalDistrict) return;
    const regions = new Map();
    // Split an existing domestic census budget, keeping every other district's
    // index. The first region receives the residual after subdivision.
    function partition(state, point, rows, select) {
      const s = H.states.find(s => s.n === state);
      const home = originalDistrict(...point, state);
      const [box, millions] = s.parts[home];
      const indexes = [home];
      let remainder = millions;
      for (const row of rows.slice(1)) {
        indexes.push(s.parts.length);
        s.parts.push([box, row.count / 1e6]);
        remainder -= row.count / 1e6;
      }
      s.parts[home] = [box, remainder];
      delete s.pop; // the scenario fitter now uses its component districts
      regions.set(state, { home, rows, indexes, select });
    }

    // US Census Bureau, historical census statistics, table A-9 (1950).
    // https://www2.census.gov/library/working-papers/2002/demo/pop-twps0056/tableA-09.pdf
    // Fit the four regions proportionally to the atlas's contiguous-US total.
    // Boundaries below approximate their outlines at one-degree resolution.
    const us = 'United States';
    const us48 = H.states.find(s => s.n === us).parts[originalDistrict(39,-98,us)][1] * 1e6;
    const usRegions = [[19561525,570821], [39477986,2018182], [44460762,2227876],
      [47197088 - 2178914,10225407 - 986494], [2178914,986494]];
    partition(us, [39,-98], usRegions.map(([total, black]) => ({
      count: us48 * total / 150697361, mix: { blackAmericans: black, northam: total - black }
    })), (lat, lon) => {
      if (lat >= 30.2 && lat < 35 && lon >= -91 && lon < -88.3) return 4; // Mississippi interior
      const westEdge = lat < 32 ? -106.5 : lat < 37 ? -103 : lat < 41 ? -102 : -104;
      if (lon < westEdge) return 0;
      if (lat >= 39.7 && lon > -80.5) return 1; // Northeast
      return lat < 36.5 || (lat < 39.7 && lon > -82) || (lat < 37 && lon < -94.6) ? 3 : 2;
    });

    // Canadian census 1951, reproduced in Royal Commission Z1-1955-2-3,
    // and Indian Affairs R5-385-1983, appendix A. CS98-1956-1, table 6,
    // gives 10,279 in Mackenzie and 5,725 in Keewatin and Franklin. Approximate
    // the split using the Mackenzie basin count (A51-135-1953, appendix A).
    const canada = H.states.find(s => s.n === 'Canada').parts[0][1] * 1e6;
    // R5-360-1985, table 1.1: 1,932 Inuit (43%) in northern Quebec and 769
    // (10%) in Labrador. Use those rounded shares for the local budgets.
    const quebecNorth = Math.round(1932 / 0.43), labrador = 7690;
    const southFirst = 155874 - 1533 - 3838;
    partition('Canada', [52,-106], [
      { mix: { firstNations: southFirst, northam: canada - 9096 - 16004 - quebecNorth - labrador - southFirst } },
      { count: 9096, mix: { firstNations: 1533, arcam: 30, northam: 7533 } },
      { count: 10279, mix: { firstNations: 3838, arcam: 1263, northam: 5178 } },
      { count: 5725, mix: { arcam: 5559, northam: 166 } },
      { count: quebecNorth, mix: { arcam: 1932, northam: quebecNorth - 1932 } },
      { count: labrador, mix: { arcam: 769, northam: labrador - 769 } }
    ], (lat, lon) => {
      if (lat >= 55 && lat < 62.8 && lon > -79 && lon <= -64) return 4;
      if (lat >= 52 && lat < 61 && lon > -64 && lon < -55) return 5;
      if (lat < 60 || (lon > -79 && lat < 62.5)) return 0;
      if (lat < 70 && lon < -123 - (lat - 60) * 1.45) return 1;
      return lon < -102 && lat < 70 ? 2 : 3;
    });

    // CAEPR 2016 Census Paper 1, table 1: revised national estimates of
    // 87,000 (1947) and 100,048 (1954). NT estimates in Condon, table 3.1:
    // 15,147 and 17,163. Use rounded 1950 interpolations, including residents
    // missed by enumeration. The NT district total is also a rounded estimate.
    const australia = H.states.find(s => s.n === 'Australia').parts[originalDistrict(-30,145,'Australia')][1] * 1e6;
    partition('Australia', [-30,145], [
      { mix: { indigenousAus: 77000, aus: australia - 28000 - 77000 } },
      { count: 28000, mix: { indigenousAus: 16000, aus: 12000 } }
    ], (lat, lon) => lat >= -26 && lon >= 129 && lon < 138 ? 1 : 0);

    // Transfer a fraction of existing residents after the local census fit.
    // These broad settlement belts and city shares are one-degree estimates.
    // The 1950 US Spanish-surname tables include several regional identities.
    H.settleDiaspora = (W, names, demes) => {
      function transfer(c, from, to, fraction) {
        const donor = demes.get(from), resident = demes.get(to);
        if (!resident || !donor?.dens[c] || fraction <= 0) return;
        const n = donor.dens[c] * fraction;
        donor.dens[c] -= n;
        resident.dens[c] += n;
        resident.res[c] = 1;
        const row = Math.floor(c / W.GW);
        resident.r0 = Math.min(resident.r0, Math.max(0, row - 2));
        resident.r1 = Math.max(resident.r1, Math.min(W.GH - 1, row + 2));
      }
      // Mid-1951 estimates, FRUS 1952–54 XI/1, document 27, appendix B.
      // Approximate 1950 counts; weight the highlands and rail towns more heavily.
      const settlements = {
        NAM:[['southafr','euroSA',49000,[[-22.6,17.1],[-22.7,14.5]]]],
        KEN:[['eastafr','euroSA',30000,[[-1.3,36.8],[-0.3,36.1],[0.5,35.3]]],
          ['eastafr','southasia',98000,[[-4.05,39.67],[-1.3,36.8],[-0.1,34.75]]]],
        UGA:[['eastafr','southasia',35000,[[0.31,32.58],[0.43,33.2],[0.7,34.18]]]],
        ZWE:[['southafr','euroSA',152000,[[-17.8,31],[-19.5,29.8],[-20.2,28.6]]]],
        // Rounded settler estimate. Colonial non-Muslim counts also included
        // long-established Algerian Jewish communities (Despois, 1956).
        DZA:[['nafr','westeu',850000,[[35.7,-0.64],[36.75,3.06],[36.36,6.61],[36.9,7.76]]]],
        // US Census, 1950. Postwar resettlement in coastal cities and farm valleys.
        California:[['northam','japanese',84956,[[34.05,-118.24],[37.77,-122.42],[38.58,-121.49],[36.74,-119.78]]]]
      };
      const cellsByRegion = new Map();
      const japan = [];
      let weightedJapan = 0;
      for (const c of W.landIdx) {
        const lat = W.lat[c], lon = W.lon[c];
        const near = (y,x) => Math.abs(lat-y) < 1 && Math.abs(lon-x) < 1;
        const area = H.areaAt(lat,lon);
        const california = area === 'US48' && lon < -114 && lat < 42 && (lon < -120 || lat < 35-(lon+114));
        const region = california ? 'California' : area;
        if (Object.hasOwn(settlements,region) && (region !== 'DZA' || lat > 32)) {
          if (!cellsByRegion.has(region)) cellsByRegion.set(region,[]);
          cellsByRegion.get(region).push(c);
        }
        if (names[c] === us && area === 'US48') {
          const southwest = lat < 37 && lon >= -115 && lon < -103;
          const texas = lat < 36.5 && lon >= -106.5 && lon < -94 && (lat < 34 || lon < -100);
          const mex = california ? 0.07 : southwest || texas ? (lat < 32 ? 0.18 : 0.08) :
            near(41.9,-87.6) || near(42.3,-83.1) ? 0.012 : 0;
          const chinese = near(37.8,-122.4) ? 0.025 :
            near(34,-118.2) || near(40.7,-74) || near(47.6,-122.3) ? 0.008 : california ? 0.002 : 0;
          transfer(c, 'northam', 'mexicans', mex);
          transfer(c, 'northam', 'chinese', chinese / (1-mex));
        } else if (names[c] === 'Canada' && lat < 55 && lon < -116) {
          transfer(c, 'northam', 'chinese', near(49.3,-123.1) || near(48.4,-123.4) ? 0.025 : 0.004);
        } else if (names[c] === 'Japan') {
          const weight = near(34.7,135.3) ? 8 : near(35.7,139.7) ? 4 : 1;
          japan.push([c,weight]);
          weightedJapan += weight * (demes.get('japanese')?.dens[c] || 0);
        }
      }
      for (const [region,cells] of cellsByRegion) {
        for (const [from,to,target,towns] of settlements[region]) {
          const weights = cells.map(c => {
            const distance = Math.min(...towns.map(([y,x]) => Math.hypot(W.lat[c]-y,(W.lon[c]-x)*0.9)));
            return 0.25 + Math.exp(-0.5*(distance/1.4)**2);
          });
          // Recompute after each transfer when two communities use the same donor.
          const base = demes.get(from);
          const weighted = cells.reduce((sum,c,i) => sum + weights[i]*(base?.dens[c] || 0),0);
          if (weighted > 0) cells.forEach((c,i) => transfer(c,from,to,Math.min(1,target*weights[i]/weighted)));
        }
      }
      // Japanese 1950 census, 464,147 Korean residents (doi:10.3861/jshhe.37.131).
      for (const [c,weight] of japan)
        transfer(c, 'japanese', 'koreans', Math.min(1, 464147 * weight / weightedJapan));
    };

    H.districtAt = (lat, lon, state) => {
      const base = originalDistrict(lat, lon, state), region = regions.get(state);
      return region && base === region.home ? region.indexes[region.select(lat, lon)] : base;
    };
    H.mixAt = (W, c, state) => {
      const lat = W.lat[c], lon = W.lon[c], region = regions.get(state);
      if (region && originalDistrict(lat, lon, state) === region.home) {
        const i = region.select(lat, lon);
        return region.rows[i].mix;
      }
      return originalMix?.(W, c, state);
    };
  }
  return { configure };
})();
