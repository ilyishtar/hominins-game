'use strict';
const KindOcean = (() => {
  let version=-1, sea, row, zone, yieldAt, basin, nb, shore, cosLon, sinLon, demand;
  const upwell=[[-17,-77],[-24,13],[35,-123],[23,-18],[13,52]];
  const zones=['','Littoral waters','Continental shelf','Open ocean'];
  const food=['Reef and shellfish','Shelf fish','Deep squid','Krill and plankton','Marine mammals'];
  function grid(W) {
    if(version===W.landVersion) return;
    version=W.landVersion;
    const cells=[], shores=[];
    row=new Int32Array(W.GH+1);zone=new Uint8Array(W.N);yieldAt=new Float32Array(W.N);basin=new Uint8Array(W.N);
    demand=new Float32Array(W.N);
    cosLon=Float64Array.from(W.lon,lon=>Math.cos(lon*Math.PI/180));
    sinLon=Float64Array.from(W.lon,lon=>Math.sin(lon*Math.PI/180));
    nb=new Int32Array(W.N*4).fill(-1);
    for(let y=0;y<W.GH;y++){
      row[y]=cells.length;
      for(let x=0;x<W.GW;x++){
        const c=y*W.GW+x;if(W.land[c])continue;
        const lat=W.lat[c],lon=W.lon[c];
        const near=[y*W.GW+(x+1)%W.GW,y*W.GW+(x+W.GW-1)%W.GW,c-W.GW,c+W.GW];
        let coast=false;
        for(let i=0;i<4;i++){
          const j=near[i];if(j<0||j>=W.N)continue;
          if(W.land[j]){coast=true;shores.push(c,j);}else nb[c*4+i]=j;
        }
        const s=W.SUB*W.SUB,depth=W.curSL-W.cellH[c*s+(s>>1)];
        zone[c]=coast?1:depth<200?2:3;
        basin[c]=lat>66?4:lat< -57?5:lon>20&&lon<115?2:lon< -68||lon>=115?3:1;
        const plume=upwell.some(([la,lo])=>Math.abs(lat-la)<14&&Math.abs(lon-lo)<9);
        yieldAt[c]=(zone[c]===1?1.1:zone[c]===2?1.35:.19)+(plume?.9:0)+.55*Math.pow(Math.sin(lat*Math.PI/180),2);
        cells.push(c);
      }
    }
    row[W.GH]=cells.length;sea=Int32Array.from(cells);shore=Int32Array.from(shores);
  }
  function prey(d) {
    const p=ManyKinds.val(d,'prey');
    return d.clade==='whale'?(p<.4?3:p<.82?2:4):p>.77?4:p>.53?2:p<.2?0:1;
  }
  function compute(d,W,out) {
    grid(W);const K=out||d.K;K.fill(0);let sum=0;
    const f=prey(d), l=d.kindSkills;
    const intake=(.75+.45*ManyKinds.val(d,'echo'))*(1+.35*(l.pod||0)+.3*(f===3?l.bubble||0:f===0?l.sponge||0:0));
    const headsPerUnit=(d.clade==='whale'?.0025:.022)*Math.pow(ManyKinds.profile(d).mass/ManyKinds.mass(d),.75);
    const scale=intake*headsPerUnit*(1+(d.kindBenefit||0)), coldLimit=46+30*d.traits.cold;
    for(let q=row[out?0:Math.max(0,d.r0-3)];q<row[out?W.GH:Math.min(W.GH,d.r1+4)];q++){
      const c=sea[q], z=zone[c], lat=Math.abs(W.lat[c]);
      const foodFit=f===0?(z===1?1.8:.04):f===1?(z<=2?1.6:.07):f===2?(z===3?1.5:.24):f===3?.7+lat/75:.55;
      K[c]=W.areaFull[c]*yieldAt[c]*foodFit*Math.max(.12,1-Math.max(0,lat-coldLimit)/24)*scale;
      if(d.dens[c]>.05)sum+=K[c];
    }
    if(!out){
      d.Ksum=sum;d.kr0=d.r0;d.kr1=d.r1;d.kDirty=false;
      d.diet=new Float64Array(Bio.FOODS.length);d.diet[2]=1;
      d.demand=ManyKinds.demand(d,Bio.demand(d.traits,d.social,false));
      Object.assign(d.env,{q:.92,coast:d.clade==='dolphin'?.8:.15,highAlt:0,forest:0,open:1,meanT:18-.19*Math.abs(d.lat),island:false});
    }
    return K;
  }
  // a pod's starting waters: an ellipse (len degrees of latitude by wid of longitude) whose edge wanders with smooth
  // noise, so ranges start as irregular patches that follow the food rather than as clean ovals
  function seed(d,W,lat,lon,len,wid) {
    grid(W);compute(d,W);let best=-1,min=Infinity;
    const length=len||(d.clade==='whale'?11:6),width=wid||(d.clade==='whale'?14:7),k=Math.cos(lat*Math.PI/180);
    const h=(x,y)=>{let v=Math.imul(x*374761393+y*668265263+d.id*1013,1274126177);v^=v>>>13;v=Math.imul(v,1103515245);return((v^v>>>16)>>>0)/4294967296;};
    const vn=(y,x)=>{const ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy,sx=fx*fx*(3-2*fx),sy=fy*fy*(3-2*fy),a=h(ix,iy),b=h(ix+1,iy),c=h(ix,iy+1),e=h(ix+1,iy+1);return a+(b-a)*sx+(c-a)*sy+(a-b-c+e)*sx*sy;};
    for(const c of sea){
      let dl=W.lon[c]-lon;if(dl>180)dl-=360;if(dl<-180)dl+=360;
      const dx=dl*k,dy=W.lat[c]-lat,dist=dx*dx+dy*dy;
      if(dist<min&&d.K[c]>1){best=c;min=dist;}
      const r=Math.sqrt((dy/length)**2+(dx/width)**2), edge=.62+.75*(.65*vn(W.lat[c]/5,W.lon[c]/5)+.35*vn(W.lat[c]/2,W.lon[c]/2));
      if(r<edge&&d.K[c]>1)d.dens[c]=d.K[c]*.65*Math.min(1,1.6*(1-r/edge)+.25);
    }
    if(best>=0)d.dens[best]=Math.max(1,d.K[best]*.8);
  }
  function step(S,W,pods,dt,changed) {
    if(!pods.length)return;
    grid(W);
    demand.fill(0);
    for(const d of pods){
      if(changed){for(let c=0;c<W.N;c++)if(W.land[c])d.dens[c]=0;d.kDirty=true;}
      if(d.kDirty||S.tick%8===0||d.r0<d.kr0||d.r1>d.kr1)compute(d,W);
      const weight=Math.pow(ManyKinds.mass(d)/230,.75);
      for(let q=row[d.r0];q<row[d.r1+1];q++){const c=sea[q];demand[c]+=d.dens[c]*weight;}
    }
    // Stock and coastal contact use adjacent land only. Record an encounter
    // once per pair per tick, regardless of coastline length.
    const lands=S.alive().filter(d=>!ManyKinds.marine(d)&&(d.techs.has('fishing')||d.clade==='monitor'));
    for(const d of pods){
      let hunted=0;const contacts=new Map(), coastEffect=new Map();
      const access=ManyKinds.val(d,'coast');
      for(let i=0;i<shore.length;i+=2){
        const c=shore[i],j=shore[i+1];if(d.dens[c]<1)continue;
        for(const x of lands){
          if(x.dens[j]<2)continue;
          contacts.set(x,(contacts.get(x)||0)+Math.min(x.dens[j],d.dens[c])*access);
          const pact=(x.kindRelations?.[d.id]?.trust||0)>.55;
          const take=(x.kindSkills?.whaling||0)*(x.kindTaboo?0:1);
          hunted+=take*d.dens[c]*.01;
          // A shoreline can touch several land cells. Apply the net effect
          // once for this tick without altering the cached habitat capacity.
          const bonus=pact?.05*(1+(d.kindSkills.partnership||0)):-.09*access;
          coastEffect.set(c,Math.max(-.2,Math.min(.2,(coastEffect.get(c)||0)+bonus)));
        }
      }
      for(const [x,o] of contacts)ManyKinds.contact(S,d,x,o,dt);
      const loss=Math.min(.24,hunted/Math.max(1,d.total)*dt/25);if(hunted)d.wasHunted=true;
      const delta=S.scratch;delta.fill(0);const bset={}, weight=Math.pow(ManyKinds.mass(d)/230,.75);
      const growth=1-Math.exp(-dt/ManyKinds.profile(d).generation);
      const migration=Math.min(.17,dt/1200)*(.35+ManyKinds.val(d,'range')+.35*(d.kindSkills.wayfinding||0));
      let ymin=W.GH,ymax=-1,total=0,n=0,sl=0,sx=0,sy=0;
      for(let q=row[d.r0];q<row[d.r1+1];q++){
        const c=sea[q],v=d.dens[c];if(v<=0)continue;
        const k=d.K[c]*(1+(zone[c]===1?(coastEffect.get(c)||0):0)),other=Math.max(0,demand[c]/weight-v);
        let grown=k>.1?v+(Math.max(0,k-.35*other)-v)*growth*(v/(v+8)):v*.1;
        grown*=1-loss;if(grown<.15){d.dens[c]=0;continue;}
        const send=grown*migration;let count=0;
        for(let i=0;i<4;i++){const j=nb[c*4+i];if(j>=0&&d.K[j]>.6)count++;}
        if(count)for(let i=0;i<4;i++){const j=nb[c*4+i];if(j>=0&&d.K[j]>.6)delta[j]+=send/count;}
        d.dens[c]=grown-(count?send:0);
      }
      for(let q=row[Math.max(0,d.r0-1)];q<row[Math.min(W.GH,d.r1+2)];q++){
        const c=sea[q];const v=d.dens[c]+delta[c];d.dens[c]=v>.2?v:0;if(v<=.2)continue;
        const y=Math.floor(c/W.GW);ymin=Math.min(ymin,y);ymax=Math.max(ymax,y);total+=v;n++;sl+=W.lat[c]*v;
        sx+=v*cosLon[c];sy+=v*sinLon[c];bset[basin[c]]=true;
      }
      d.total=total;d.cells=n;d.r0=n?ymin:0;d.r1=n?ymax:0;d.basins=Object.keys(bset);
      if(n){d.lat=sl/total;d.lon=Math.atan2(sy,sx)*180/Math.PI;}
    }
    for(let i=0;i<pods.length;i++)for(let j=i+1;j<pods.length;j++){
      const a=pods[i],b=pods[j];if(!a.basins.some(x=>b.basins.includes(x)))continue;
      if(a.clade==='whale'&&b.clade==='whale'){
        const hi=Math.max(a.kindSkills.song||0,b.kindSkills.song||0);
        for(const d of [a,b]) d.kindSkills.song+=(hi-d.kindSkills.song)*Math.min(1,dt/1000)*(1-.7*ManyKinds.val(d,'dialect'));
      } else if(a.clade!==b.clade) {
        const orca=a.clade==='dolphin'?a:b,whale=orca===a?b:a;
        if(prey(orca)!==4||orca.kindTaboo)continue;
        let amount=0;
        const whalers=Object.keys(orca.kindRelations).some(id=>(S.deme(+id)?.kindSkills?.whaling||0)>.2);
        for(let q=row[Math.max(orca.r0,whale.r0)];q<row[Math.min(orca.r1,whale.r1)+1];q++){
          const c=sea[q];if(orca.dens[c]<1)continue;
          const take=Math.min(whale.dens[c]*.12,orca.dens[c]*.012*(whalers?2:1)*Math.min(1,dt/30));whale.dens[c]-=take;amount+=take;
        }
        whale.total-=amount;if(amount>0)orca.kindBenefit=.08;
      }
    }
  }
  function info(W,c){grid(W);return zones[zone[c]];}
  function marineFood(d){return food[prey(d)];}
  return {grid,compute,seed,step,info,food:marineFood,get cells(){return sea;},get rows(){return row;}};
})();
