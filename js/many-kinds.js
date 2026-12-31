// Many Kinds uses the ordinary lineage/deme records. The common trait axes for
// cognition and build are human equivalents. Physical mass and energy are
// converted at the body-plan boundary, before food or fighting is calculated.
'use strict';
const ManyKinds = (() => {
  const clamp = (v, lo=0, hi=1) => Math.max(lo, Math.min(hi, v));
  // details on one line: English "head (a, b)" and "a, b", Chinese middle dots (window.DETAILS / window.SEQ, js/i18n.js); headless runs have neither
  const parts = a => a.flat(Infinity).filter(x => x != null && x !== false && x !== '');
  const SEQm = (...a) => (typeof window !== 'undefined' && window.SEQ) ? window.SEQ(...a) : parts(a).join(', ');
  const DETm = (h, ...a) => { if (typeof window !== 'undefined' && window.DETAILS) return window.DETAILS(h, ...a); const p = parts(a); return p.length ? h + ' (' + p.join(', ') + ')' : h; };
  const isZh = () => typeof I18n !== 'undefined' && I18n.lang === 'zh';
  const CLADES = {};
  function kind(id, label, genus, mass, organ, hand, generation, clutch, survival, traits, diet, seeds) {
    CLADES[id] = {id, label, genus, mass, organ, hand, generation, clutch, survival, traits, diet, seeds};
  }
  // Each seed is a regional people, with its own heritable ecotype.
  kind('homo','Hominins','Homo',55,900,'hands',25,1,.8,{}, {}, []);
  // traits: the build a kind starts with; BIO (below) adds the life history and social life selection holds it near.
  // A seed's extra entries are kind axes or trait values; keys starting with _ shape the seed itself:
  // _box [half-height, half-width] of its core in degrees, _social its mating system, _len/_wid the sea range of a pod.
  kind('chimp','Chimpanzees','Pan',45,400,'hands',24,1,.75,{},{fruit:1.7,nuts:1.4},[['Guinea',2,8,-10],['Cameroon highlands',2,6,11],['Congo forest',2,3,19],['Great Lakes',1,-2,30.5,{_box:[3,2.5]}]]);
  kind('bonobo','Bonobos','Pan',37,350,'hands',24,1,.78,{},{fruit:2,greens:1.3},[['Southern Congo',2,-2.5,21.5,{_box:[2,4]}],['Lomami',2,-1.5,25,{_box:[2,1.5]}]]);
  kind('gorilla','Gorillas','Gorilla',135,480,'hands',26,1,.72,{},{greens:3,fruit:1.5},[['Virunga',1,-1,29],['Gabon',2,-1,12]]);
  // Ponginae: orangutans, with the Pleistocene mainland Pongo weidenreichi of South China, and Gigantopithecus blacki, the
  // largest ape, in the karst forests of Guangxi until ~295–215 ka (Zhang et al. 2024). Its brain is unknown: gorilla scaling.
  kind('orangutan','Orangutans','Pongo',52,380,'hands',25,1,.8,{},{fruit:2.4,greens:1.3,seeds:1.2},[['Borneo',11,.5,114,{_box:[2.5,3]}],['Sumatra',11,3,98,{_box:[2,1.5]}],['South China',10,23.5,107,{size:.6,_box:[2,3]}]]);
  kind('giganto','Gigantopithecus','Gigantopithecus',250,600,'hands',26,1,.7,{},{greens:3,fruit:2},[['Guangxi karst',10,23.5,108.5,{_box:[2,3]}]]);
  kind('baboon','Baboons','Papio',25,175,'hands',12,1,.72,{},{tubers:2,seeds:2},[['African savanna',1,0,36],['Arabian highlands',4,16,43,{_social:'harem'}]]);
  kind('macaque','Macaques','Macaca',10,95,'hands',11,1,.72,{cold:.6},{seeds:2,nuts:1.8},[['Atlas',3,33,-5],['Ganges',9,25,84],['Honshu',10,36,138,{fur:.85}]]);
  kind('monitor','Monitors','Varanus',12,8,'paws',8,12,.12,{claws:.8},{game:1.6,small:3,fish:2},[['Sunda coast',11,1,103,{aquatic:.95}],['Mekong',11,14,104,{aquatic:.78,size:.62,_box:[7,6]}],['Deccan forest',9,17,77,{arboreal:.45}],['Arabian desert',4,23,46,{arid:.94}],['New Guinea canopy',13,-5,144,{arboreal:.95,size:.25}],['Komodo',12,-8.6,119.5,{size:.92,aquatic:.58}],['Australian interior',13,-23,132,{arid:.91}],['Nile',3,25,32,{aquatic:.8}]]);
  kind('redpanda','Red pandas','Ailurus',5,38,'paws',6,2,.5,{cold:.7},{greens:3,fruit:1.3},[['Eastern Himalaya',9,27.5,89,{_box:[1.5,3]}],['Hengduan mountains',10,27.5,101.5,{_box:[2.5,2]}]]);
  kind('raccoon','Raccoons','Procyon',8,40,'paws',4,4,.48,{nightVis:.8},{nuts:1.7,small:1.6,fish:1.6},[['Mississippi',14,36,-91]]);
  kind('corvid','Ravens','Corvus',1.25,14,'beak and feet',7,4,.42,{cold:.94},{game:1.6,small:2,nuts:1.6},[['Beringia',8,62,159],['Scandinavia',6,60,15],['Yukon',14,63,-139],['Volga',8,56,47,{_box:[3,6]}],['Yenisei taiga',8,61,92,{_box:[4,8]}],['Amur',8,50,132]]);
  kind('crow','New Caledonian crows','Corvus',.28,7,'beak and feet',6,3,.5,{},{nuts:2,small:3,fruit:1.4},[['New Caledonia',16,-21.4,165.4,{_box:[1.5,2.5]}]]);
  kind('parrot','Parrots','Psittacus',.9,12,'beak and feet',12,3,.55,{language:.4},{nuts:2,seeds:2,fruit:1.5},[['Amazon',15,-5,-61],['Queensland',13,-17,145],['Aotearoa',16,-43,171,{cold:.74}]]);
  // bats: common vampire bats (blood of large mammals, shared with roost-mates: Wilkinson 1984) and flying foxes (fruit and nectar)
  kind('vampire','Vampire bats','Desmodus',.035,.4,'thumbs and feet',5,1,.6,{nightVis:.6},{game:2.2},[['Yucatán',14,20,-89,{_box:[1.5,2]}],['Pantanal',15,-17,-57]]);
  kind('flyingfox','Flying foxes','Pteropus',1,7,'thumbs and feet',8,1,.7,{nightVis:.5},{fruit:3,honey:1.5,greens:1.2},[['Sunda forests',11,1,110,{_box:[2.5,3]}],['Bengal',9,23,88,{_box:[2,2.5]}]]);
  kind('lemur','Ring-tailed lemurs','Lemur',2.2,23,'hands',8,1,.6,{},{fruit:2,greens:1.6,seeds:1.2},[['South-west Madagascar',1,-23.2,44.6,{_box:[2.5,2]}]]);
  kind('indri','Indris','Indri',6.5,38,'hands',12,1,.7,{},{greens:3,fruit:1.4,seeds:1.4},[['Eastern rainforest',1,-17.5,48.6,{_box:[3.5,1.4]}]]);
  kind('elephant','Elephants','Elephas',3700,4800,'trunk',30,1,.66,{},{greens:4,tubers:2},[['African savanna',1,-5,34],['South Asia',9,13,78],['European woodland',6,47,7],['Mammoth steppe',8,60,103,{cold:.98,fur:.9}]]);
  kind('dolphin','Dolphins','Tursiops',230,1500,'none',15,1,.75,{language:.35,diving:.95},{fish:3},[['Bottlenose pods',9,17,71],['Fish-eating orcas',14,49,-127,{cold:.85,size:.92,_social:'matrilineal',sociality:.16,childhood:14,longevity:.8,dimorph:1.45}],['Mammal-eating orcas',13,-36,151,{prey:.96,size:.92,_social:'matrilineal',sociality:.08,childhood:14,longevity:.8,dimorph:1.45}],
    ['Indo-Pacific humpback dolphins',11,14,111,{prey:.12,coast:.7,size:.45,_len:9,_wid:6}],['Spinner dolphins',16,19,-158,{prey:.62,range:.6,sociality:.65,_len:5,_wid:9}],['Dusky dolphins',16,-43,176,{prey:.4,cold:.6,_len:6,_wid:9}],
    ['Antarctic orcas',17,-64,-62,{prey:.9,cold:.98,size:.92,_social:'matrilineal',sociality:.1,childhood:14,longevity:.8,dimorph:1.45,_len:4,_wid:12}],['Pilot whales',6,55,-25,{prey:.62,cold:.7,size:.7,_social:'matrilineal',sociality:.2,childhood:12,longevity:.75,dimorph:1.3,_len:6,_wid:10}]]);
  kind('whale','Great whales','Physeter',32000,7000,'none',32,1,.65,{language:.44,diving:1},{fish:3},[['Pacific humpbacks',14,31,-139,{prey:.05}],['Atlantic humpbacks',6,35,-35,{prey:.05}],['Indian Ocean sperm whales',9,-18,75,{prey:.68,_social:'matrilineal',dimorph:1.6,sociality:.06}],
    ['North Pacific sperm whales',10,38,165,{prey:.7,_social:'matrilineal',dimorph:1.6,sociality:.06,_len:9,_wid:18}],['Southern Ocean blue whales',17,-58,40,{prey:.02,cold:.9,size:.62,_len:5,_wid:24}],['Bowheads',8,73,-165,{prey:.04,cold:.99,fur:0,_len:4,_wid:16}]]);
  // Life history and social life by kind, on the common trait scales (group size: Bio.bandSize, 0 ≈ 8, 0.3 ≈ 50, 1 ≈ 150).
  // These are the seed values and the points selection holds each kind near; climate and diet still move them a quarter
  // as far as they move a hominin (see anchor). Sources: community sizes and life histories in Mitani et al. (2012) The
  // Evolution of Primate Societies; Sukumar (2003) for elephants; Connor (2007) and Whitehead (2003) for cetaceans;
  // Heinrich (1999) for ravens; van Schaik et al. (2003) for orangutans; Wilkinson (1984) for vampire bats; Hunt & Gray (2004) for New Caledonian crows; Jolly (1966) and Pollock (1977) for lemurs.
  const BIO = {
    chimp:   {social:'promiscuous',sociality:.3,aggression:.72,longevity:.2,childhood:12,dimorph:1.3,tame:.1,arboreal:.62,dexterity:.45,throwing:.25,endurance:.3,carnivory:.15,herbivory:.3,fur:.7,smell:.35},
    bonobo:  {social:'bonobo',sociality:.32,aggression:.18,longevity:.2,childhood:12,dimorph:1.3,tame:.72,arboreal:.68,dexterity:.4,throwing:.1,endurance:.25,carnivory:.07,herbivory:.4,fur:.7,smell:.35},
    gorilla: {social:'harem',sociality:.04,aggression:.32,longevity:.15,childhood:10,dimorph:1.7,tame:.3,arboreal:.22,dexterity:.35,endurance:.15,carnivory:.02,herbivory:.85,fur:.75,smell:.35},
    baboon:  {social:'promiscuous',sociality:.45,aggression:.62,longevity:.1,childhood:6.5,dimorph:1.7,tame:.1,arboreal:.1,dexterity:.3,endurance:.75,carnivory:.15,herbivory:.45,fur:.6,smell:.45},
    macaque: {social:'promiscuous',sociality:.25,aggression:.6,longevity:.15,childhood:6,dimorph:1.4,tame:.15,arboreal:.4,dexterity:.35,endurance:.4,carnivory:.1,herbivory:.35,fur:.6,smell:.4},
    orangutan:{social:'solitary',sociality:.02,aggression:.3,longevity:.35,childhood:14,dimorph:1.9,tame:.4,arboreal:.95,dexterity:.6,endurance:.15,carnivory:.02,herbivory:.6,fur:.75,smell:.35},
    giganto: {social:'harem',sociality:.04,aggression:.35,longevity:.2,childhood:11,dimorph:1.6,tame:.3,arboreal:.05,dexterity:.35,endurance:.15,carnivory:0,herbivory:.9,fur:.75,smell:.35},
    redpanda:{social:'solitary',sociality:.01,aggression:.3,longevity:.1,childhood:6,dimorph:1,tame:.3,arboreal:.85,dexterity:.4,endurance:.25,carnivory:.05,herbivory:.9,fur:.95,smell:.75,nocturn:.5},
    vampire: {social:'matrilineal',sociality:.2,aggression:.3,longevity:.45,childhood:6,dimorph:1.05,tame:.3,arboreal:.5,dexterity:.2,endurance:.5,carnivory:.95,herbivory:0,fur:.7,smell:.7,nocturn:.95},
    flyingfox:{social:'harem',sociality:.4,aggression:.3,longevity:.45,childhood:6,dimorph:1.2,tame:.4,arboreal:.9,dexterity:.3,endurance:.6,carnivory:.02,herbivory:.85,fur:.8,smell:.8,nocturn:.85},
    monitor: {social:'solitary',sociality:0,aggression:.55,longevity:.2,childhood:6,dimorph:1.15,tame:.05,arboreal:.2,dexterity:.15,endurance:.55,carnivory:.84,herbivory:0,smell:.9,nocturn:.02},
    raccoon: {social:'solitary',sociality:.03,aggression:.35,longevity:.05,childhood:6,dimorph:1.2,tame:.25,arboreal:.5,dexterity:.82,endurance:.4,carnivory:.35,herbivory:.3,fur:.8,smell:.7,nocturn:.86},
    corvid:  {social:'monogamy',sociality:.12,aggression:.4,longevity:.4,childhood:6,dimorph:1.1,tame:.3,arboreal:.3,dexterity:.55,endurance:.5,carnivory:.45,herbivory:.2,smell:.15},
    crow:    {social:'monogamy',sociality:.02,aggression:.3,longevity:.3,childhood:6,dimorph:1.05,tame:.3,arboreal:.6,dexterity:.8,endurance:.3,carnivory:.4,herbivory:.3,smell:.15},
    parrot:  {social:'monogamy',sociality:.25,aggression:.25,longevity:.55,childhood:6,dimorph:1,tame:.45,arboreal:.8,dexterity:.6,endurance:.4,carnivory:.02,herbivory:.8,smell:.15},
    lemur:   {social:'bonobo',sociality:.07,aggression:.4,longevity:.15,childhood:6,dimorph:1,tame:.3,arboreal:.6,dexterity:.3,endurance:.35,carnivory:.05,herbivory:.6,fur:.8,smell:.8,nocturn:.25},
    indri:   {social:'monogamy',sociality:0,aggression:.25,longevity:.2,childhood:7,dimorph:1,tame:.35,arboreal:.95,dexterity:.25,endurance:.15,carnivory:0,herbivory:.9,fur:.8,smell:.6},
    elephant:{social:'matrilineal',sociality:.08,aggression:.3,longevity:.7,childhood:14,dimorph:1.6,tame:.45,arboreal:0,dexterity:.5,endurance:.6,carnivory:0,herbivory:.94,fur:.1,smell:.9},
    dolphin: {social:'promiscuous',sociality:.55,aggression:.45,longevity:.45,childhood:8,dimorph:1.1,tame:.45,carnivory:.9,herbivory:0},
    whale:   {social:'display',sociality:.04,aggression:.2,longevity:.8,childhood:10,dimorph:1.1,tame:.5,carnivory:.9,herbivory:0},
  };
  // the tree of life, as far as the kinds need it: each kind's line of descent as [branch point, millions of years ago].
  // Two kinds split at the youngest branch point their lines share. Dates: Kumar et al. (2017) TimeTree 5; Pan–Homo
  // ~6.5, chimpanzee–bonobo ~1.8 (Prado-Martinez et al. 2013), papionins ~9, ravens–New Caledonian crows ~10 Ma (Jønsson et al. 2016).
  // Ponginae–Homininae ~16 Ma, Gigantopithecus–Pongo ~12 Ma (Welker et al. 2019), red panda–raccoon ~39 Ma, the two bat suborders ~62 Ma
  const TREE={amniote:320,saurian:280,bird:65,corvus:10,eutheria:100,boreo:90,laurasia:80,ceta:34,musteloid:39,chiro:62,primate:70,strep:35,catarrhine:29,papionin:9,great:16,pongine:12,hominid:9,panhomo:6.5,pan:1.8};
  const LINE={monitor:['amniote','saurian'],parrot:['amniote','saurian','bird'],corvid:['amniote','saurian','bird','corvus'],crow:['amniote','saurian','bird','corvus'],
    elephant:['amniote','eutheria'],raccoon:['amniote','eutheria','boreo','laurasia','musteloid'],redpanda:['amniote','eutheria','boreo','laurasia','musteloid'],
    vampire:['amniote','eutheria','boreo','laurasia','chiro'],flyingfox:['amniote','eutheria','boreo','laurasia','chiro'],
    orangutan:['amniote','eutheria','boreo','primate','catarrhine','great','pongine'],giganto:['amniote','eutheria','boreo','primate','catarrhine','great','pongine'],dolphin:['amniote','eutheria','boreo','laurasia','ceta'],whale:['amniote','eutheria','boreo','laurasia','ceta'],
    lemur:['amniote','eutheria','boreo','primate','strep'],indri:['amniote','eutheria','boreo','primate','strep'],baboon:['amniote','eutheria','boreo','primate','catarrhine','papionin'],
    macaque:['amniote','eutheria','boreo','primate','catarrhine','papionin'],gorilla:['amniote','eutheria','boreo','primate','catarrhine','great','hominid'],
    chimp:['amniote','eutheria','boreo','primate','catarrhine','great','hominid','panhomo','pan'],bonobo:['amniote','eutheria','boreo','primate','catarrhine','great','hominid','panhomo','pan'],
    homo:['amniote','eutheria','boreo','primate','catarrhine','great','hominid','panhomo']};
  // millions of years since kinds a and b shared an ancestor (0 within one kind)
  function split(a,b) {
    a=a||'homo';b=b||'homo';if(a===b)return 0;
    const x=LINE[a]||LINE.homo,y=LINE[b]||LINE.homo;let i=0;
    while(i<x.length&&i<y.length&&x[i]===y[i])i++;
    return TREE[x[Math.max(0,i-1)]];
  }
  // the most peoples one kind may hold at once: 8, or room for two colonies beyond its starting peoples (Sim demeCap)
  const cap = d => Math.max(8, (CLADES[d.clade]?.seeds.length || 0) + 2);
  const bioOf = d => d.kindBio || BIO[d.clade] || {};
  // the kind's anchor beside a hominin's optimum: selection holds the kind near its own life history and social life
  function anchor(d,o,oT) {
    const a=bioOf(d);
    for(const k in a){
      if(k==='social'||o[k]===undefined)continue;
      const v=a[k]+.25*(o[k]-a[k]);
      o[k]+=oT(k,'kind',v-o[k]);
    }
    const v=55+.25*(o.body-55); o.body+=oT('body','kind',v-o.body); // body is relative to the kind's own mass (see mass)
  }
  const bird = d => d.clade==='corvid'||d.clade==='parrot'||d.clade==='crow';
  const bat = d => d.clade==='vampire'||d.clade==='flyingfox';
  const flier = d => bird(d)||bat(d); // the kinds the 'Birds and bats' start option adds (Sim mode.flyers)
  const marine = d => d.clade==='dolphin'||d.clade==='whale';
  const profile = d => CLADES[d.clade] || CLADES.homo;
  const other = d => !!d.clade && d.clade!=='homo';
  const axes = {bias:'Kind bias',care:'Parental care',arid:'Water economy',aquatic:'Aquatic foraging',warm:'Internal heat production',flight:'Powered flight',size:'Relative body size',prey:'Prey specialisation',range:'Ranging distance',coast:'Coastal contact',dialect:'Clan dialect',echo:'Acoustic navigation',trunk:'Trunk precision',mimic:'Vocal mimicry'};
  // monitors start partly warm-blooded (warm .3): every big-brained animal keeps its body warm, varanids have the highest
  // aerobic capacity of any lizard (Bennett 1972) and tegus warm themselves through the breeding season (Tattersall et al. 2016)
  const defaults = d => Object.assign({bias:.4},other(d)?{care:d.clade==='monitor'?.08:.78,size:.5}:{},
    d.clade==='monitor'?{arid:.4,aquatic:.25,warm:.3}:{},bird(d)?{flight:.95,mimic:d.clade==='parrot'?.85:.45}:bat(d)?{flight:.95}:{},
    marine(d)?{prey:.38,range:.52,coast:.42,dialect:.48,echo:.72}:{},d.clade==='elephant'?{trunk:.7}:{});
  function establish(d, overrides={}) {
    const initial=defaults(d);
    for(const k in initial) if(k in overrides) initial[k]=overrides[k];
    d.kindOrigin={...initial}; d.kindTraits={...initial}; d.kindSkills={}; d.kindRelations={};
  }
  const val=(d,k)=>d.kindTraits?.[k]??defaults(d)[k]??0;
  function mass(d) {
    if(!other(d)) return d.traits.body;
    const scale = d.clade==='monitor'?4.5: d.clade==='dolphin'?8:flier(d)?6:4;
    const kg=profile(d).mass * Math.exp((d.traits.body-55)/45 + (val(d,'size')-.5)*scale);
    return flier(d)&&val(d,'flight')>.2?Math.min(kg,12):kg;
  }
  // Body upkeep scales with the kind's own mass (Kleiber) and, for a reptile, its body heat. The brain does not: the brain
  // trait is in human-equivalent units, and a neuron costs about the same energy in any species (Herculano-Houzel 2011),
  // so a raven or monitor thinking like a 600 cc hominin pays a 600 cc hominin's brain bill, kept warm whatever the body does.
  function demand(d,base) {
    const heat=d.clade==='monitor'?.14+.86*val(d,'warm'):1;
    const scale=Math.pow(mass(d)/d.traits.body,.75)*heat;
    const out=Object.fromEntries(Object.entries(base).map(([k,v])=>[k,v*scale]));
    out.brain=base.brain; out.total=base.total*scale+base.brain*(1-scale);
    return out;
  }
  function habitat(d,W,c) {
    const w=d.kindTraits;
    let fit=1;
    if(d.clade==='monitor') {
      // an ectotherm forages only while warm enough to move: living monitors reach ~45° N only in hot-summer deserts
      // (Varanus griseus), so capacity falls by ~30% a degree below a 16 °C annual mean (14% at 10 °C, 3% at 5 °C) unless
      // the people has evolved its own heat (warm)
      const deficit=Math.max(0,16-W.T[c])*(1-w.warm);
      fit=Math.exp(-.35*deficit)*(1+w.arid*Math.max(0,.55-W.M[c])*2+(W.coast[c]?w.aquatic:0));
    }
    if(flier(d)) fit*=1+.25*w.flight;
    if(bat(d)) fit*=Math.exp(-.15*Math.max(0,15-W.T[c])); // tropical bats lose heat fast and cannot ride out a cold winter
    // red pandas live on bamboo in cool, wet mountain forest (~2,200–4,800 m) and suffer heat stress above ~25 °C
    if(d.clade==='redpanda') {
      const B=W.B, b=W.biome[c], forest=b===B.TFOREST||b===B.TAIGA||b===B.TWOOD||b===B.RAIN||b===B.ALPINE;
      fit*=(forest?1:.15)*Math.exp(-.3*Math.max(0,W.T[c]-14))*(.25+.75*clamp(W.elev[c]/2200));
    }
    return fit * (1+(d.kindBenefit||0)) * (d.dependency && !['Tributary','Pluralist'].includes(d.dependency.regime) ? .88 : 1);
  }
  const skillLabels={speech:'Inter-kind speech',pod:'Pod hunting',bubble:'Bubble nets',sponge:'Sponge tools',song:'Song lineages',wayfinding:'Ocean wayfinding',partnership:'Cooperative fishing',whaling:'Whaling'};
  function skills(d) {
    const out=['speech'];
    if(marine(d)) out.push('pod','wayfinding','partnership',...(d.clade==='whale'?['song','bubble']:['sponge']));
    else if(d.techs.has('boats')&&d.techs.has('fishing')) out.push('whaling');
    return out;
  }
  function price(d,k,dir) {
    if(k in axes) return Math.ceil(1+4*Math.abs(val(d,k)+dir*.1-(d.kindOrigin?.[k]??.4)));
    return 2+Math.round(6*(d.kindSkills?.[k]||0));
  }
  function invest(d,k,dir=1) {
    if(!d.kindTraits || ![-1,1].includes(dir)) return false;
    const cost=price(d,k,dir);
    if(k in d.kindTraits) {
      const current=val(d,k), v=clamp(current+.1*dir);
      if(d.EP<cost||v===current) return false;
      d.EP-=cost; d.kindTraits[k]=v;
    } else {
      if(dir!==1||!skills(d).includes(k)||d.CP<cost||(d.kindSkills[k]||0)>=1) return false;
      d.CP-=cost; d.kindSkills[k]=clamp((d.kindSkills[k]||0)+.25);
    }
    d.kDirty=true; return true;
  }
  function fit(d,id) {
    if(!other(d)) return 1;
    if(marine(d)) return ['fishing','music','exchange','labour','medicine','symbolism','religion','seatrade'].includes(id)?1:0;
    if(id==='mammoths'&&d.clade==='elephant') return 0;
    if(/acheulean|levallois|pottery|hafting|projectile|metallurgy|microlith|writing/.test(id)) return d.clade==='crow'?.72:bird(d)?.48:bat(d)?.4: profile(d).hand==='paws'?.7:d.clade==='elephant'?.65+.3*val(d,'trunk'):1;
    return 1;
  }
  function traitOpen(d,k) {
    if(!other(d)) return true;
    if(['pelvis','stature','skin','throwing','mhc'].includes(k)) return false;
    if((bird(d)||d.clade==='monitor'||marine(d))&&k==='fur') return false;
    return !(marine(d)&&['claws','arboreal','dexterity','cave','endurance'].includes(k));
  }
  function crossing(d) {
    if(flier(d)) return val(d,'flight')>.2?1+5*val(d,'flight'):0;
    if(d.clade==='monitor') return 1+4*val(d,'aquatic')*(.75+.25*val(d,'care'))*clamp((d.env.meanT+5)/25);
    return 0;
  }
  function inherit(child,parent) {
    if(!parent.kindTraits) return;
    for(const k of ['kindTraits','kindOrigin','kindSkills']) child[k]={...parent[k]};
    if(parent.kindBio) child.kindBio={...parent.kindBio};
    if(parent.kindSocial) child.kindSocial=parent.kindSocial;
    child.kindRelations={};child.kindHome=parent.kindHome;child.kindForm=parent.kindForm;
  }
  function seed(S,W,newLineage,make,seedDemes,finish) {
    for(const d of S.alive()) {
      establish(d);
      if(S.mode.parity) { d.traits.brain=1100; d.traits.language=.35; d.kDirty=true; }
    }
    for(const p of Object.values(CLADES).slice(1)) {
      if(!S.mode.flyers&&flier({clade:p.id})) continue; // birds and bats only when the start option asks for them
      const L=newLineage(p.genus+' sp.',p.label,null,p.seeds[0][1]); L.clade=p.id;
      for(const [home,r,lat,lon,extra={}] of p.seeds) {
        const traitExtra=Object.fromEntries(Object.entries(extra).filter(([k])=>k in Bio.DEFAULTS));
        const {social,...bio}=BIO[p.id]||{}, kindBio={...bio,...traitExtra}, axes=Object.fromEntries(Object.entries(extra).filter(([k])=>k[0]!=='_'));
        const tr={...Bio.DEFAULTS,body:55,brain:850,language:.2,...p.traits,...kindBio};
        if(S.mode.parity){tr.brain=1100;tr.language=.35;}
        // a small core with a wide, wandering spill (seedRanges): the range ends where the land stops suiting the kind
        const [hh,hw]=extra._box||[2,2.5];
        const s={r,c:[lat,lon],box:[lat-hh,lat+hh,lon-hw,lon+hw],anyRegion:true,margin:2+1.2*Math.max(hh,hw),techs:[],tr,kindTraits:axes,home};
        const sys=extra._social||social||'promiscuous';
        let d;
        if(p.hand==='none'){
          d=make(L,r,tr,[]);establish(d,axes);d.kindHome=home;d.social=sys;d.kindSocial=sys;d.kindBio=kindBio;
          KindOcean.seed(d,W,lat,lon,extra._len,extra._wid);finish(d,s);
        } else { [d]=seedDemes(L,[s],tr,sys); d.kindBio=kindBio; d.kindSocial=sys; }
        d.kindHome=home;
        name(d,p.label);
        if(marine(d)) d.kindSkills[p.id==='whale'?'song':'pod']=.25;
      }
    }
  }
  function name(d,label) {
    d.nameEn=label+' ('+d.kindHome+')';
    d.name=DETm(T(label),T(d.kindHome));
  }
  function cognition(d){return d.traits.brain;}
  function capability(d){return cognition(d)/1000+d.traits.language+.13*Math.sqrt(d.techs.size)+.08*Math.log10(1+d.total);}
  const skill=(d,k)=>d.kindSkills?.[k]||0;
  const channel=(a,b)=>clamp(.12+.36*(skill(a,'speech')+skill(b,'speech'))+.16*(val(a,'mimic')+val(b,'mimic')));
  function mutualism(a,b) {
    const ids=[a.clade,b.clade];
    const partner=id=>a.clade===id?b:a;
    if(ids.includes('corvid')&&partner('corvid').traits.carnivory>.18) return 'Raven scouts';
    if(ids.includes('dolphin')&&partner('dolphin').techs.has('fishing')&&Math.max(a.traits.aggression,b.traits.aggression)<.6) return 'Cooperative fishing';
    if(ids.includes('monitor')&&partner('monitor').techs.has('fishing')) return 'Coastal food sharing';
    if(ids.includes('elephant')&&partner('elephant').techs.has('labour')) return 'Haulage';
    if(ids.some(id=>id==='parrot'||id==='macaque')&&(a.techs.has('storage')||b.techs.has('storage'))) return 'Settlement commensals';
    return '';
  }
  function contact(S,a,b,overlap,dt) {
    if(!(overlap>0)||!a.kindTraits||!b.kindTraits) return;
    const w=clamp(overlap/35), hostile=S.atWar(a,b), m=hostile?'':mutualism(a,b);
    for(const [d,x] of [[a,b],[b,a]]) {
      const rel=d.kindRelations[x.id]||={years:0,trust:.25};
      rel.last=S.t;rel.years+=dt*w;rel.partner=m;
      const openness=1-val(d,'bias')+.16*(d.bel?.animism||0)+(d.kindFaith==='covenant'?.2:d.kindFaith==='chosen'?-.2:0);
      const rival=(d.wars||[]).some(war=>war.until<S.t&&(x.wars||[]).some(v=>v.target===war.target&&v.until<S.t));
      rel.trust+= (clamp(.08+.44*openness+.24*channel(d,x)+(m?.24:0)+(rival?.15:0)-(hostile?.8:0))-rel.trust)*(1-Math.exp(-dt*w/1300));
      rel.allied=!hostile&&rel.trust>.69;
      if(m) d.kindBenefit=Math.max(d.kindBenefit||0,.13*rel.trust);
      d.kindSkills.speech=clamp(skill(d,'speech')+.000018*dt*w*(1-skill(d,'speech')));
      if(rel.years>2500&&rel.trust>.58) d.kindTaboo=true;
      const gap=capability(x)-capability(d);
      if(!d.dependency&&gap>.55&&(x.techs.has('pastoralism')||x.techs.has('agriculture'))&&(x.dom?.size||0)>0&&val(x,'bias')>.48&&rel.years>750&&(!d.freedAt||d.freedAt-S.t>3000)) {
        d.dependency={master:x.id,regime:'Dependency',since:S.t};report(S,d,x,'Dependency');
      }
    }
  }
  function report(S,d,x,status) {
    S.log('culture',SEQm(d.name,T(status),x.name),d.lat,d.lon,true);
    if(!S.mode.factsOnly && (status==='Freed Kinds'||status==='Enslavement')) S.log('culture',T(status==='Freed Kinds'?'{name} have broken the authority of their keepers.':'Families of {name} have been driven into servitude.',{name:d.name}),d.lat,d.lon,false);
  }
  function subjects(S,P,r,d,dt,c) {
    if(r.clade===d.clade) return;
    const old=d.dependency, rel=d.kindRelations?.[r.id], gap=capability(r)-capability(d);
    if(old&&old.master!==r.id||d.freedAt!==undefined&&d.freedAt-S.t<2000) return;
    const bias=val(r,'bias'),policy=(P.subPol&&P.subPol[d.id])||P.policy.subjects; // per-people policy from the identity module (States.subPolOf)
    let regime=policy==='autonomy'?'Tributary':'Caste';
    if(bias>.72&&S.nicheOverlap(r,d)>.53) regime='Exclusion';
    else if((rel?.trust||0)>.55&&bias<.52&&channel(r,d)>.36) regime='Pluralist';
    else if(policy==='coerce'&&gap>.15) regime='Enslavement';
    if(regime==='Exclusion') {
      for(let i=0;i<8;i++){const j=World.nb[c*8+i];if(j<0) break;if(d.K[j]>1&&!P.cl.includes(j)){const n=d.dens[c]*Math.min(.12,dt/1000);d.dens[c]-=n;d.dens[j]+=n;break;}}
    }
    if(!old||old.regime!==regime) {d.dependency={master:r.id,polity:P.id,regime,since:S.t};report(S,d,r,regime);}
    else old.present=S.t;
  }
  function dependence(S,d,dt) {
    const dep=d.dependency;if(!dep)return;
    const x=S.deme(dep.master);if(!x?.alive){delete d.dependency;return;}
    const years=dep.since-S.t;
    if(dep.polity && years>1000 && (dep.present??dep.since)-S.t>1000){delete d.dependency;return;}
    if(!dep.polity && (d.kindRelations[x.id]?.last??dep.since)-S.t>2000){delete d.dependency;return;}
    if(['Pluralist','Tributary'].includes(dep.regime)){x.kindBenefit=.07;return;}
    const risk=clamp(years/7000+.24*(capability(d)-capability(x))+(d.famine||0)*4);
    dep.revolt=risk; dep.abolition=clamp((x.kindFaith==='covenant'?.35:0)+.24*x.techs.level('metallurgy')+.5*x.techs.level('industry')+skill(x,'speech')*.2);
    x.kindBenefit=.14-.24*risk;
    d.traits.tame=clamp(d.traits.tame+.000012*dt);d.traits.aggression=clamp(d.traits.aggression-.000009*dt);
    if(Math.random()<1-Math.exp(-dt*(risk*risk+dep.abolition)/2200)){
      const freed=Math.random()*(risk+dep.abolition)<risk;
      delete d.dependency;d.freedAt=S.t;if(freed)d.kindFreed=true;report(S,d,x,freed?'Freed Kinds':'Abolition');
    }
  }
  function tickPeople(S,dt) {
    for(const d of S.alive()){
      d.kindBenefit=(d.kindBenefit||0)*Math.exp(-dt/700); dependence(S,d,dt);
      if(d.id!==S.trackedId && (S.tick+d.id)%5===0) {
        const keys=Object.keys(d.kindTraits||{});if(keys.length){const k=keys[Math.floor(Math.random()*keys.length)];invest(d,k,Math.random()<.56?1:-1);}
        const sk=skills(d); invest(d,sk[Math.floor(Math.random()*sk.length)]);
        if(d.techs.has('symbolism') && !d.kindFaith && Object.keys(d.kindRelations).length)d.kindFaith=val(d,'bias')>.58?'chosen':'covenant';
      }
    }
  }
  const outcomes={
    'Concord of Kinds':'Three kinds share peaceful institutions in one polity.',
    'Sole Dominion':'Only one kind holds states in its sphere.',
    'The Lonely Ape':'Hominins are the last surviving kind.',
    'Ravenspeakers':'Ravens and hominins sustain a scouting partnership.',
    'Matriarch Kingdoms':'An elephant people founds a state.',
    'Sea Pact':'Dolphins and coastal fishers sustain a partnership.',
    'Songs of the Deep':'A whale song tradition spans two ocean basins.',
    'The Ocean Unhunted':'Great whales survive the industrial era without whaling.',
    'Dragon Kings':'Giant monitors hold territory in Sahul.',
    'Island Dragons':'Monitors are first across the island chains of Wallacea and the Philippines.',
    'Masked Cities':'Raccoons build urban settlements.',
    'Grounded Giants':'A flightless raven lineage exceeds the flying mass ceiling.',
    'Freed Kinds':'A subject people wins its revolt.'
  };
  const islandChains=[[5,21,119,127],[-9,-5,114,124],[-6,2,119,125],[-9,-1,125,132]];
  function record(S,W) {
    const ds=S.alive(), found=S.kindOutcomes||(S.kindOutcomes={}), first=S.kindIslands||(S.kindIslands=[]);
    const mark=(k,d)=>{if(found[k]!==undefined)return;found[k]=S.t;S.log('record',T(k)+(isZh()?' · ':': ')+T(outcomes[k]),d?.lat??null,d?.lon??null,true);};
    for(let n=0;n<islandChains.length;n++){
      if(first[n])continue;const [south,north,west,east]=islandChains[n],arrivals=new Set();
      for(let y=Math.max(0,Math.floor(90-north));y<Math.min(W.GH,Math.ceil(91-south));y++){
        for(let x=Math.floor(180+west);x<Math.ceil(180+east);x++){const c=y*W.GW+x;if(!W.land[c])continue;for(const d of ds)if(d.dens[c]>2)arrivals.add(d.clade);}
      }
      if(arrivals.size)first[n]=arrivals.size===1?[...arrivals][0]:'shared';
    }
    if(first.length===4&&[0,1,2,3].every(i=>first[i]==='monitor'))mark('Island Dragons');
    if(ds.length&&ds.every(d=>d.clade==='homo'))mark('The Lonely Ape');
    const polities=typeof States==='undefined'?[]:States.alive();
    for(const P of polities){
      const r=S.deme(P.deme);if(!r)continue;
      if(r.clade==='elephant')mark('Matriarch Kingdoms',r);
      const groups=Object.keys(P.comp||{}).map(id=>S.deme(+id)).filter(Boolean);
      if(new Set(groups.filter(x=>x===r||x.dependency?.regime==='Pluralist'&&x.dependency.master===r.id).map(x=>x.clade)).size>=3)mark('Concord of Kinds',r);
      const rivals=polities.filter(Q=>Q!==P&&S.deme(Q.deme)?.region===r.region);
      if(rivals.length&&rivals.every(Q=>S.deme(Q.deme)?.clade===r.clade))mark('Sole Dominion',r);
    }
    for(const d of ds){
      if(d.kindFreed)mark('Freed Kinds',d);
      if(d.clade==='monitor'&&d.region===13&&mass(d)>85&&polities.some(p=>p.deme===d.id))mark('Dragon Kings',d);
      if(d.clade==='raccoon'&&d.techs.has('protocities'))mark('Masked Cities',d);
      if(d.clade==='corvid'&&val(d,'flight')<=.2&&mass(d)>12)mark('Grounded Giants',d);
      if(d.clade==='whale'&&d.basins?.length>=2&&skill(d,'song')>=.75)mark('Songs of the Deep',d);
      if(d.wasHunted)S.kindWhaling=true;
      for(const [id,r] of Object.entries(d.kindRelations||{})){
        if(r.years<1500||r.last-S.t>500||r.trust<.52)continue;
        if(r.partner==='Raven scouts'&&d.clade==='homo')mark('Ravenspeakers',d);
        if(r.partner==='Cooperative fishing'&&d.clade==='dolphin'&&S.deme(+id)?.clade==='homo')mark('Sea Pact',d);
      }
    }
    if(S.t<=0&&!S.kindWhaling&&ds.some(d=>d.clade==='whale')&&ds.some(d=>d.techs.has('industry')))mark('The Ocean Unhunted');
  }
  const alliedStrength=(S,d)=>1+Math.min(.48,Object.entries(d.kindRelations||{}).reduce((n,[id,r])=>n+(r.allied&&r.last-S.t<1000&&S.deme(+id)?.alive? .12:0),0));
  return {CLADES, BIO, flier, anchor, split, cap, outcomes, record, axes, skillLabels, skills, price, invest, val, other, marine, bird, profile, mass, demand, habitat, traitOpen, crossing, inherit, establish, seed, name, fit, channel, contact, subjects, tickPeople, alliedStrength, capability};
})();
