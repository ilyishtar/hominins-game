// Political fills and strokes share one contour. RGB samples carry the two
// owner indices and the distance to the frontier in texture pixels (1/32 px).
// The shader recovers its sign before interpolating and sizes the pen on screen.
'use strict';
function globeContours(THREE,W,S,OS,redraw) {
  const H = HistoryStarts.START['1950'], GW = W.GW, GH = W.GH;
  const width = GW*OS, height = GH*OS;
  function dataTexture(w,h) {
    const texture = new THREE.DataTexture(new Uint8Array(w*h*4),w,h);
    texture.flipY = true;
    texture.wrapS = THREE.RepeatWrapping;
    texture.magFilter = texture.minFilter = THREE.NearestFilter;
    texture.needsUpdate = true;
    return texture;
  }
  const live = dataTexture(width,height), validity = dataTexture(GW,GH);
  validity.magFilter = validity.minFilter = THREE.LinearFilter;
  const words = new Uint32Array(live.image.data.buffer);
  const palette = dataTexture(256,1), wars = dataTexture(256,256);
  palette.colorSpace = THREE.SRGBColorSpace;
  const ink = dataTexture(width,height);
  ink.colorSpace = THREE.SRGBColorSpace;
  ink.magFilter = ink.minFilter = THREE.LinearFilter;
  const ids = new Map(), realms = new Map(), historic = new Map();
  for (const [i,n] of H.mapNames.entries()) historic.set(n,i+1);
  const openingPalette = new Uint8Array(256*4);
  for (const s of H.states) {
    const index=historic.get(s.n);
    if (!index) continue;
    const rgb=[1,3,5].map(k=>parseInt(s.color.slice(k,k+2),16));
    openingPalette.set([...rgb,1],index*4);
  }
  const expected = new Uint8Array(W.N), changed = new Uint8Array(W.N);
  let expectedLand = -1, loading = false, ready = false;
  const uniforms = {
    popField:{value:live}, drawPop:{value:0},
    liveField:{value:live}, atlasField:{value:live}, atlasValid:{value:validity},
    mapPalette:{value:palette}, warPairs:{value:wars}, routeInk:{value:ink},
    contourMode:{value:0}, useAtlas:{value:0}, drawFrontiers:{value:1},
    paperDpr:{value:1}, liveSize:{value:new THREE.Vector2(width,height)},
    gridSize:{value:new THREE.Vector2(GW,GH)}
  };
  function begin(layer,ST,dpr) {
    uniforms.contourMode.value = 0;
    uniforms.drawPop.value = 0;
    uniforms.paperDpr.value = dpr;
    if (!ST || !ST.ui.started || !['states','pop'].includes(layer) || S.mode?.manyKinds) return false;
    const modern = S.scenario === '1950' && Math.abs(W.curSL) <= 4;
    if (modern && !loading) {
      loading = true;
      new THREE.TextureLoader().load('assets/map/administrations-1950.png', t=>{
        t.colorSpace = THREE.NoColorSpace;
        t.wrapS = THREE.RepeatWrapping;
        t.generateMipmaps = false;
        t.magFilter = t.minFilter = THREE.NearestFilter;
        uniforms.atlasField.value = t; ready = true; redraw();
      });
    }
    const polities = ST.alive();
    let next = modern ? H.mapNames.length+1 : 1;
    ids.clear(); realms.clear();
    const colors = palette.image.data;
    if (modern) colors.set(openingPalette); else colors.fill(0);
    for (const p of polities) {
      const i = (modern && historic.get(p.histId)) || next++;
      if (i>255) return false;
      ids.set(p.id,i); realms.set(i,p);
      const tag = p.id === (ST.ui.hl || ST.ui.viewId) ? 3 : p.id === ST.E.playerId ? 2 : 1;
      colors.set(p.color,i*4);
      colors[i*4+3]=tag + (p.kind==='nomad' ? 4 : 0);
    }
    palette.needsUpdate = true;
    const war = wars.image.data;
    war.fill(0);
    for (const w of ST.E.wars) {
      for (const a of (w.sides?.a || [w.a])) for (const b of (w.sides?.b || [w.b])) {
        const i=ids.get(a), j=ids.get(b);
        if (i && j) { war[((255-i)*256+j)*4]=255; war[((255-j)*256+i)*4]=255; }
      }
    }
    wars.needsUpdate = true;
    const exact = modern && ready;
    if (exact) {
      if (expectedLand !== W.landVersion) {
        expectedLand = W.landVersion;
        expected.fill(0);
        for (const c of W.landIdx) expected[c] = historic.get(H.ownerAt(W.lat[c],W.lon[c])) || 0;
      }
      const data = validity.image.data;
      changed.fill(0);
      for (const c of W.landIdx) {
        const current = ids.get(ST.fields.own[c]) || 0;
        if (current === expected[c]) continue;
        const row=(c/GW)|0, col=c%GW;
        for (let y=Math.max(0,row-1); y<=Math.min(GH-1,row+1); y++)
          for (let dx=-1; dx<=1; dx++) changed[y*GW+(col+dx+GW)%GW]=1;
      }
      for (let c=0;c<W.N;c++) {
        data[c*4] = changed[c] ? 0 : 255;
        data[c*4+2] = W.lake[c]>0 ? 255 : 0;
        data[c*4+1] = ST.fields.own[c] ? 100+125*Math.min(1,ST.fields.leg[c]/.6) : 210;
      }
      validity.needsUpdate = true;
    }
    words.fill(0xffff0000);
    uniforms.contourMode.value = layer==='states' ? 1 : 2;
    uniforms.useAtlas.value = exact ? 1 : 0;
    uniforms.drawFrontiers.value = layer==='states' || ST.ui.borders ? 1 : 0;
    return true;
  }
  function pick(lat,lon,c,ST) {
    if (!uniforms.useAtlas.value || !uniforms.contourMode.value || changed[c] || lat < -60 || (W.lake[c] && !W.land[c])) return c;
    const name=H.mapOwnerAt(lat,lon), p=realms.get(historic.get(name));
    if (!name && W.land[c]) {
      let sea=c, best=Infinity;
      const row=Math.floor(c/GW), col=c%GW;
      for (let y=Math.max(0,row-2); y<=Math.min(GH-1,row+2); y++) {
        for (let dx=-2; dx<=2; dx++) {
          const j=y*GW+(col+dx+GW)%GW;
          if (W.land[j]) continue;
          const d=W.gcDist(lat,lon,W.lat[j],W.lon[j]);
          if (d<best) { best=d; sea=j; }
        }
      }
      return sea;
    }
    if (!p || ST.fields.own[c]===p.id) return c;
    let best=c, distance=200;
    for (const j of p.cl) {
      if (Math.abs(W.lat[j]-lat)>2) continue;
      const d=W.gcDist(lat,lon,W.lat[j],W.lon[j]);
      if (d<distance) { distance=d; best=j; }
    }
    return best;
  }
  let popWords, popIds, popKey;
  function population(A) {
    if (A.length>254) return null;
    if (!popWords) {
      const texture=dataTexture(width,height);
      uniforms.popField.value=texture;
      popWords=new Uint32Array(texture.image.data.buffer);
    }
    const key=A.map(d=>d.id).join(',');
    const reset=key!==popKey;
    if (reset) {
      popKey=key; popIds=new Map([[-2,0],[-1,1]]);
      A.forEach((d,i)=>popIds.set(d.id,i+2));
    }
    uniforms.drawPop.value=1;
    ink.image.data.fill(0);
    ink.needsUpdate=true;
    return {words:popWords,ids:popIds,reset,texture:uniforms.popField.value};
  }
  return {uniforms,begin,pick,words,ids,ink,population,
    finish(){live.needsUpdate=true;},
    active(){return uniforms.contourMode.value!==0;}
  };
}

const globeContourShader = `
uniform sampler2D liveField, atlasField, atlasValid, mapPalette, warPairs, routeInk, popField;
uniform vec2 liveSize, gridSize;
uniform float drawPop, contourMode, useAtlas, drawFrontiers, paperDpr;

vec4 sampleFrontier(sampler2D field, vec2 size, vec2 uv) {
  vec2 grid=uv*size-.5, base=(floor(grid)+.5)/size, f=fract(grid);
  vec2 stepUV=1./size;
  vec3 a=texture2D(field,base).rgb, b=texture2D(field,base+vec2(stepUV.x,0.)).rgb;
  vec3 c=texture2D(field,base+vec2(0.,stepUV.y)).rgb, d=texture2D(field,base+stepUV).rgb;
  vec3 nearest=f.y<.5 ? (f.x<.5?a:b) : (f.x<.5?c:d);
  float first=min(nearest.r,nearest.g), second=max(nearest.r,nearest.g);
  vec4 owner=vec4(a.r,b.r,c.r,d.r), dist=vec4(a.b,b.b,c.b,d.b)*(255./32.);
  vec4 signedDist=mix(dist,-dist,step(vec4(.001),abs(owner-vec4(first))));
  float sd=mix(mix(signedDist.x,signedDist.y,f.x),mix(signedDist.z,signedDist.w,f.x),f.y);
  // Adjacent fragments can use different owner pairs on a medial axis.
  // Differentiate this pair's interpolant, never the pair switch itself.
  vec2 slope=vec2(mix(signedDist.y-signedDist.x,signedDist.w-signedDist.z,f.y),
                  mix(signedDist.z-signedDist.x,signedDist.w-signedDist.y,f.x));
  float grad=max(length(vec2(dot(slope,dFdx(grid)),dot(slope,dFdy(grid)))),.25*length(fwidth(grid)));
  float pixels=sd/max(.0001,grad);
  return vec4(first,second,pixels,abs(sd));
}
vec4 populationFrontier(vec4 fill, vec2 uv) {
  vec4 edge=sampleFrontier(popField,liveSize,uv);
  if (edge.x<.001 || edge.x==edge.y) return fill;
  vec4 ink=texture2D(routeInk,uv);
  float rim=abs(edge.z)/paperDpr, aa=.55/paperDpr;
  float alpha=ink.a*(1.-smoothstep(.8-aa,.8+aa,rim));
  fill.rgb=mix(fill.rgb,ink.rgb,alpha);
  fill.a=max(fill.a,alpha);
  return fill;
}
vec4 realmColor(float id) { return texture2D(mapPalette,vec2((id*255.+.5)/256.,.5)); }
vec4 composeContours(vec4 original, vec2 uv, float mask) {
  vec2 cellCenter=(floor(uv*gridSize)+.5)/gridSize;
  vec4 cell=texture2D(atlasValid,cellCenter);
  bool exact=useAtlas>.5 && cell.r>.5 && uv.y>.167 && !(cell.b>.5 && mask<.9);
  vec4 edge;
  if (exact) edge=sampleFrontier(atlasField,vec2(4096.,2048.),uv);
  else edge=sampleFrontier(liveField,liveSize,uv);
  vec4 a=realmColor(edge.x), b=realmColor(edge.y);
  float side=smoothstep(-.6,.6,edge.z);
  bool split=abs(edge.x-edge.y)>.001;
  float rim=split ? abs(edge.z)/paperDpr : 100.;
  vec4 result=original;
  bool coast=exact && edge.x<.001;
  float land=coast ? (split ? 1.-side : 0.) : 1.;
  if (contourMode<1.5 && (exact || (split && rim<16. && edge.x>.001))) {
    result.rgb=mix(b.rgb,a.rgb,side);
    if (exact) result.a=mix(1.,texture2D(atlasValid,uv).g,mask);
  }
  if (coast && contourMode<1.5) result.rgb=b.rgb;
  if (exact) {
    // Both sides of the shore use the same contour. Showing the coarser
    // terrain through the sea leaves rectangular shadows around small islands.
    vec3 sea=mix(vec3(.009,.018,.035),vec3(.027,.080,.099),exp(-.72*edge.w));
    float polarIce=smoothstep(58.,72.,abs(180.*uv.y-90.))*(1.-mask);
    float water=(1.-land)*(1.-polarIce), dry=result.a*land;
    result.a=dry+water;
    result.rgb=(result.rgb*dry+sea*water)/max(.0001,result.a);
  } else result.a*=mask;
  if (split && drawFrontiers>.5 && !coast) {
    vec2 tags=floor(vec2(a.a,b.a)*255.+.5);
    float tag=max(mod(tags.x,4.),mod(tags.y,4.));
    float war=texture2D(warPairs,(edge.xy*255.+.5)/256.).r;
    vec3 pen=contourMode<1.5 ? vec3(.76,.73,.60) : vec3(.14,.19,.23);
    if (tag>2.5) pen=vec3(1.,.83,.19);
    else if (war>.5) pen=vec3(.97,.13,.085);
    else if (tag>1.5) pen=vec3(1.,.63,.13);
    float w=contourMode<1.5 ? .65 : .52;
    float aa=.55/paperDpr;
    float core=1.-smoothstep(w-aa,w+aa,rim);
    float casing=(1.-smoothstep(w+.45-aa,w+.45+aa,rim))*(contourMode<1.5?.53:.18);
    if (war>.5) core*=.45+.55*step(.32,fract((uv.x+uv.y)*920.));
    if (edge.x<.001 && max(tags.x,tags.y)>4.) core*=step(.45,fract((uv.x+uv.y)*840.));
    result.rgb=mix(mix(result.rgb,vec3(.045,.052,.062),casing),pen,core*.87);
    result.a=max(result.a,core*.85*(exact?1.:mask));
  }
  if (contourMode<1.5) {
    vec4 ink=texture2D(routeInk,uv);
    result.rgb=mix(result.rgb,ink.rgb,ink.a);
    result.a=max(result.a,ink.a*(exact?land:mask));
  }
  return result;
}
`;
