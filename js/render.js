// =====================================================================
// Three.js globe renderer, overlay layers, picking, site markers and
// the main loop. Classic script using dynamic import (works from file://).
// =====================================================================
'use strict';

window.__renderLoaded = true;
window.Render = { flyTo() {}, onRestart() {} };

(async () => {
  const $ = id => document.getElementById(id);
  const T = window.T || (s => s);
  if (window.I18n && I18n.translateStatic) I18n.translateStatic(document.body); // static page text (index.html) in the active language
  const loadLog = window.Render.loadLog = []; // [stage, ms since navigation] for each loading stage (Render.loadLog in the console)
  const progress = (msg, f) => { loadLog.push([msg, Math.round(performance.now())]); $('loadMsg').textContent = T(msg); $('loadBar').style.width = (f * 100) + '%'; };
  let THREE, OrbitControls;
  try {
    progress(T('Loading 3D engine…'), 0.02);
    THREE = await import('three');
    ({ OrbitControls } = await import('three/addons/controls/OrbitControls.js'));
    await World.load(progress);
  } catch (err) {
    console.error(err);
    $('loadMsg').innerHTML = T('Could not load required resources (three.js and Earth imagery).<br>For offline play, start the game with <code>Launch Hominins.bat</code>; opened directly from disk it needs an internet connection.') + '<br><code>' + String(err.message || err) + '</code>';
    return;
  }
  progress(T('Seeding hominin populations…'), 0.92);
  await new Promise(r => setTimeout(r, 0));
  Sim.init();
  loadLog.push(['sim.init done', Math.round(performance.now())]);
  UI.init();
  loadLog.push(['ui.init done', Math.round(performance.now())]);

  const W = World, S = Sim, GW = W.GW, GH = W.GH;

  // ---------------- three setup ----------------
  const canvas = $('globe');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.01, 100);
  scene.add(camera);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true; controls.dampingFactor = 0.08;
  controls.enablePan = false; controls.minDistance = 1.18; controls.maxDistance = 7;
  controls.rotateSpeed = 0.45; controls.zoomSpeed = 0.8;

  function ll2v(lat, lon, r = 1) {
    const phi = (lon + 180) / 360 * Math.PI * 2, th = (90 - lat) * Math.PI / 180;
    return new THREE.Vector3(-Math.cos(phi) * Math.sin(th) * r, Math.cos(th) * r, Math.sin(phi) * Math.sin(th) * r);
  }
  function v2ll(v) {
    const n = v.clone().normalize();
    const th = Math.acos(Math.max(-1, Math.min(1, n.y)));
    let phi = Math.atan2(n.z, -n.x); if (phi < 0) phi += Math.PI * 2;
    return [90 - th * 180 / Math.PI, phi / (Math.PI * 2) * 360 - 180];
  }
  camera.position.copy(ll2v(8, 30, 3.3));
  camera.lookAt(0, 0, 0);

  // base texture
  const baseCv = document.createElement('canvas'); baseCv.width = W.TW; baseCv.height = W.TH;
  const bctx = baseCv.getContext('2d');
  const baseImg = bctx.createImageData(W.TW, W.TH);
  for (let y = 0; y < W.TH; y++) W.paintRow(baseImg.data, y);
  bctx.putImageData(baseImg, 0, 0);
  const baseTex = new THREE.CanvasTexture(baseCv);
  baseTex.colorSpace = THREE.SRGBColorSpace;
  baseTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  let paintedVer = W.climVersion + ':' + W.landVersion, paintY = -1, paintTarget = null;

  const globe = new THREE.Mesh(new THREE.SphereGeometry(1, 192, 96),
    new THREE.MeshStandardMaterial({ map: baseTex, roughness: 0.92, metalness: 0 }));
  scene.add(globe);

  const OS = 4; // overlay pixels per cell
  const ovCv = document.createElement('canvas'); ovCv.width = GW * OS; ovCv.height = GH * OS;
  const cellImg = new Uint8ClampedArray(W.N * 4);
  const octx = ovCv.getContext('2d');
  const ovImg = octx.createImageData(GW * OS, GH * OS);
  const ovTex = new THREE.CanvasTexture(ovCv);
  ovTex.colorSpace = THREE.SRGBColorSpace;
  ovTex.magFilter = THREE.LinearFilter; ovTex.minFilter = THREE.LinearFilter;
  // Land mask at the base texture's resolution. The overlay is cut to it in the shader, so fills and borders end at the drawn
  // coastline: a 1° cell counts as land from 30% land, which used to paint colour over the sea along every coast.
  const maskData = new Uint8Array(W.TW * W.TH);
  const maskTex = new THREE.DataTexture(maskData, W.TW, W.TH, THREE.RedFormat, THREE.UnsignedByteType);
  maskTex.magFilter = maskTex.minFilter = THREE.LinearFilter; maskTex.unpackAlignment = 1;
  function buildMask() {
    const h = W.pxH, sl = W.curSL, TW = W.TW, TH = W.TH, SUB = W.SUB;
    for (let y = 0; y < TH; y++) { const src = y * TW, dst = (TH - 1 - y) * TW; for (let x = 0; x < TW; x++) maskData[dst + x] = h[src + x] > sl ? 255 : 0; } // rows bottom-up, as a data texture is read
    // land cells with next to no land pixel of their own (Flores, the Dover ridge) are shown whole, or their people would vanish
    for (let q = 0; q < W.landIdx.length; q++) {
      const c = W.landIdx[q], cx = c % GW, cy = (c / GW) | 0; let n = 0;
      for (let py = 0; py < SUB; py++) { const r = (TH - 1 - (cy * SUB + py)) * TW + cx * SUB; for (let px = 0; px < SUB; px++) if (maskData[r + px]) n++; }
      if (n === 0) for (let py = 0; py < SUB; py++) { const r = (TH - 1 - (cy * SUB + py)) * TW + cx * SUB; maskData.fill(255, r, r + SUB); }
    }
    maskTex.needsUpdate = true;
  }
  buildMask();
  const contours = globeContours(THREE,W,S,OS,()=>{paintSig='';glDirty=true;});
  window.Render.contours = contours;
  const ovClip = { value: 1 }; // 0 for the voyage reach map, which paints the sea
  const ovMat = new THREE.MeshBasicMaterial({ map: ovTex, transparent: true, depthWrite: false });
  ovMat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms,contours.uniforms,{landMask:{value:maskTex},clipSea:ovClip});
    sh.fragmentShader = 'uniform sampler2D landMask;\nuniform float clipSea;\n' + globeContourShader + sh.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      float shoreMask=smoothstep(.3,.7,texture2D(landMask,vMapUv).r);
      if (drawPop>.5) diffuseColor=populationFrontier(diffuseColor,vMapUv);
      if (contourMode>.5) diffuseColor=composeContours(diffuseColor,vMapUv,shoreMask);
      else diffuseColor.a*=mix(1.,shoreMask,clipSea);
    `);

  };
  const overlay = new THREE.Mesh(new THREE.SphereGeometry(1.0022, 192, 96), ovMat);
  scene.add(overlay);

  // atmosphere
  const atm = new THREE.Mesh(new THREE.SphereGeometry(1.09, 96, 48), new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    vertexShader: 'varying vec3 vN; void main(){ vN = normalize(normalMatrix*normal); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: 'varying vec3 vN; void main(){ float i = pow(max(0.0, 0.72 - dot(vN, vec3(0,0,1.0))), 3.2); gl_FragColor = vec4(0.58,0.58,0.56,1.0)*i*0.85; }',
  }));
  scene.add(atm);
  // stars (a backdrop far beyond the Moon, which stands at its true ~60 Earth radii)
  {
    const g = new THREE.BufferGeometry(), n = 2500, p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const v = new THREE.Vector3().randomDirection().multiplyScalar(120 + Math.random() * 80); p.set([v.x, v.y, v.z], i * 3); }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0x656560, size: 0.24, sizeAttenuation: true })));
  }
  camera.far = 400; camera.updateProjectionMatrix();
  /* ---------------- the sky: the Moon and the planets where they stood (js/ephemeris.js) ----------------
     The game's clock moves in years, so the sky shows one fixed moment of the game year: 21 June, 12:00 UT, with the Earth turned
     as it was then. Directions are true (each body over the point on Earth where it stood overhead); the Moon is a sphere of its
     true size (0.2727 Earth radii) at its true distance (~60 Earth radii), lit by the Sun, so it shows its real phase. The planets
     are points, as they are to the eye, sized and tinted by their brightness and true colour. The Earth itself is not lit: a
     day-night terminator would be meaningless when a step spans years. Textures: assets/sky/<body>.jpg if present (docs/sky-textures.md). */
  const SKY = new THREE.Group(); scene.add(SKY);
  // photographic textures: only those listed in assets/sky/textures.json (installed files; docs/sky-textures.md), so no missing file is ever requested
  const skyTex = (file, fallback) => { const tex = fallback(); fetch('assets/sky/textures.json').then(r => r.ok ? r.json() : []).then(list => { if (Array.isArray(list) && list.includes(file)) new THREE.TextureLoader().load('assets/sky/' + file, t => { t.colorSpace = THREE.SRGBColorSpace; moonMat.uniforms.map.value = t; glDirty = true; }, undefined, () => {}); }).catch(() => {}); return tex; };
  function moonFallback() { // the near side's maria at their selenographic positions on a pale grey, while no photograph is installed
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256; const x = cv.getContext('2d');
    x.fillStyle = '#a3a19b'; x.fillRect(0, 0, 512, 256);
    let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(${rnd() < 0.5 ? '70,70,68' : '200,198,190'},${0.08 + 0.12 * rnd()})`; x.beginPath(); x.arc(rnd() * 512, rnd() * 256, 0.6 + 2.6 * rnd() * rnd(), 0, 7); x.fill(); }
    const P = (lon, lat) => [(lon + 180) / 360 * 512, (90 - lat) / 180 * 256];
    // [lon, lat, rx°, ry°]: Procellarum, Imbrium, Frigoris, Serenitatis, Tranquillitatis, Crisium, Fecunditatis, Nectaris, Nubium, Humorum, Vaporum, Insularum
    for (const [lo, la, rx, ry] of [[-57, 18, 22, 28], [-16, 33, 16, 12], [1, 56, 38, 5], [17, 28, 10, 9], [31, 8.5, 12, 10], [59, 17, 8, 6], [51, -8, 9, 11], [35, -15, 5, 5], [-17, -21, 11, 9], [-39, -24, 6, 6], [4, 13, 5, 4], [-31, 7, 8, 6]]) {
      const [cx, cy] = P(lo, la); x.fillStyle = 'rgba(78,78,74,0.72)'; x.beginPath(); x.ellipse(cx, cy, rx / 360 * 512, ry / 180 * 256, 0, 0, 7); x.fill();
    }
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  const moonMat = new THREE.ShaderMaterial({
    uniforms: { map: { value: null }, sunDir: { value: new THREE.Vector3(1, 0, 0) } },
    vertexShader: 'varying vec2 vUv; varying vec3 vN; void main(){ vUv = uv; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    // Lambert with a faint earthshine on the night side (the ashen light), in linear light
    fragmentShader: 'uniform sampler2D map; uniform vec3 sunDir; varying vec2 vUv; varying vec3 vN; void main(){ vec3 c = texture2D(map, vUv).rgb; float l = max(dot(normalize(vN), sunDir), 0.0); gl_FragColor = vec4(c * (0.012 + 1.15 * l), 1.0);\n#include <colorspace_fragment>\n}',
  });
  moonMat.uniforms.map.value = skyTex('moon.jpg', moonFallback);
  const moon = new THREE.Mesh(new THREE.SphereGeometry(0.2727, 64, 32), moonMat); SKY.add(moon); // 1,737.4 km / 6,371 km
  // planets: points on a shell between the Moon and the stars, at their true directions
  const PL = Ephemeris.PLANETS, plPos = new Float32Array(PL.length * 3), plCol = new Float32Array(PL.length * 3), plSize = new Float32Array(PL.length);
  const plGeo = new THREE.BufferGeometry();
  plGeo.setAttribute('position', new THREE.BufferAttribute(plPos, 3)); plGeo.setAttribute('color', new THREE.BufferAttribute(plCol, 3)); plGeo.setAttribute('size', new THREE.BufferAttribute(plSize, 1));
  /* Points of light a pixel or two across. Each is drawn as an antialiased disc of at least 0.8 pixel radius inside a padded
     sprite, its brightness cut by area so a small star keeps its total light (in display light: the cut is raised to 1/2.2, as
     the sky is blended in sRGB). A disc sampled only at pixel centres made small stars vanish whenever their centre fell near
     a pixel corner, so they flickered and popped as the globe turned. The disc's radius (0.36 × size) gives about the same
     average light per star as the old soft-edged sprite. */
  const plMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { pr: { value: renderer.getPixelRatio() } },
    vertexShader: 'attribute float size; attribute vec3 color; varying vec3 vC; varying float vR; varying float vPS; uniform float pr; void main(){ vC = color; vR = 0.36 * size * pr; vPS = 2.0 * max(vR, 0.8) + 3.0; gl_PointSize = vPS; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec3 vC; varying float vR; varying float vPS; void main(){ float r = max(vR, 0.8); float d = length(gl_PointCoord - 0.5) * vPS; float a = clamp(r + 0.5 - d, 0.0, 1.0) * pow((vR * vR) / (r * r), 0.4545); if (a <= 0.0) discard; gl_FragColor = vec4(vC, a);\n#include <colorspace_fragment>\n}' });
  SKY.add(new THREE.Points(plGeo, plMat));
  let sky = null, skyT = null;
  const SKY_R = 110; // scene units: the planets' shell (Moon ~60, stars 120–200)
  /* the stars of the epoch: the Yale Bright Star Catalogue (assets/sky/stars.json, tools/build-stars.cjs) moved along straight
     lines in space to the game's date and seen in the frame of that date (Ephemeris.starsAt); until it loads, or without it, the
     random backdrop above stays. Brightness follows the moved distance, colour the B−V index. */
  const STAR_R = 160; let starRows = null, starPts = null, starYear = null, starNow = null;
  const STAR_NAMES = { 2491: 'Sirius', 2326: 'Canopus', 5459: 'Alpha Centauri', 5340: 'Arcturus', 7001: 'Vega', 1708: 'Capella', 1713: 'Rigel', 2943: 'Procyon', 472: 'Achernar', 2061: 'Betelgeuse',
    5267: 'Hadar', 7557: 'Altair', 4730: 'Acrux', 1457: 'Aldebaran', 6134: 'Antares', 5056: 'Spica', 2990: 'Pollux', 8728: 'Fomalhaut', 7924: 'Deneb', 4853: 'Mimosa', 3982: 'Regulus', 424: 'Polaris', 2618: 'Adhara', 2891: 'Castor', 6527: 'Shaula', 1790: 'Bellatrix', 1791: 'Elnath', 3685: 'Miaplacidus', 1903: 'Alnilam', 8425: 'Alnair', 4905: 'Alioth', 5191: 'Alkaid', 7790: 'Peacock', 4301: 'Dubhe', 1017: 'Mirfak', 2421: 'Alhena', 6879: 'Kaus Australis', 3307: 'Avior', 2088: 'Menkalinan', 5953: 'Alphecca', 15: 'Alpheratz' };
  const bvRGB = bv => { const P = [[-0.3, [0.62, 0.72, 1]], [0, [0.82, 0.88, 1]], [0.4, [0.98, 0.98, 0.95]], [0.8, [1, 0.92, 0.78]], [1.3, [1, 0.8, 0.58]], [2, [1, 0.66, 0.42]]];
    for (let i = 1; i < P.length; i++) if (bv <= P[i][0]) { const [a, ca] = P[i - 1], [b, cb] = P[i], f = Math.max(0, (bv - a) / (b - a)); return ca.map((x, k) => x + (cb[k] - x) * f); } return P[P.length - 1][1]; };
  fetch('assets/sky/stars.json').then(r => r.ok ? r.json() : null).then(j => {
    if (!j || !j.rows) return;
    starRows = j.rows; const n = starRows.length, g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('size', new THREE.BufferAttribute(new Float32Array(n), 1));
    starPts = new THREE.Points(g, plMat); SKY.add(starPts);
    for (const o of scene.children) if (o.isPoints && o !== starPts && o.material && o.material.isPointsMaterial) o.visible = false; // the random backdrop gives way
    starYear = null; skyT = null;
  }).catch(() => {});
  function updateStars(jd, year) {
    if (!starRows || (starYear != null && Math.abs(year - starYear) < 5)) return; // stars move slowly: once per ~5 game years at most
    starYear = year;
    const s = starNow = Ephemeris.starsAt(starRows, jd), pos = starPts.geometry.attributes.position.array, col = starPts.geometry.attributes.color.array, siz = starPts.geometry.attributes.size.array;
    for (let i = 0; i < starRows.length; i++) {
      const v = ll2v(s.lat[i], s.lon[i], STAR_R); pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z;
      const m = s.mag[i], b = Math.pow(10, -0.4 * (m - 1)), f = Math.max(0.12, Math.min(1, 0.5 + 0.22 * Math.log10(b + 1e-4))), c = bvRGB(starRows[i][7] / 100);
      col[i * 3] = c[0] * f; col[i * 3 + 1] = c[1] * f; col[i * 3 + 2] = c[2] * f;
      siz[i] = Math.max(1.1, Math.min(4.2, 2.2 * Math.pow(b, 0.22)));
    }
    for (const k of ['position', 'color', 'size']) starPts.geometry.attributes[k].needsUpdate = true;
    starPts.geometry.computeBoundingSphere();
  }
  // supernovae (js/sky-events.js): a point of light at the remnant's place while a step falls in its visible window, or in the step
  // that leapt over it; each is chronicled once ("real record"), with who could have seen it
  const SN_MAX = 12, snPos = new Float32Array(SN_MAX * 3), snCol = new Float32Array(SN_MAX * 3), snSize = new Float32Array(SN_MAX), snGeo = new THREE.BufferGeometry();
  snGeo.setAttribute('position', new THREE.BufferAttribute(snPos, 3)); snGeo.setAttribute('color', new THREE.BufferAttribute(snCol, 3)); snGeo.setAttribute('size', new THREE.BufferAttribute(snSize, 1)); snGeo.setDrawRange(0, 0);
  SKY.add(new THREE.Points(snGeo, plMat));
  let snNow = [], skyYear = null;
  function updateSupernovae(y0, y1) {
    snNow = typeof SkyEvents !== 'undefined' ? SkyEvents.active(y0, y1).filter(a => a.mag < 6.5) : [];
    snNow.forEach((a, i) => {
      if (i >= SN_MAX) return;
      const p = SkyEvents.placeOf(a.ev); a.p = p; const v = ll2v(p.lat, p.lon, SKY_R * 0.98); snPos.set([v.x, v.y, v.z], i * 3);
      const b = Math.pow(10, -0.4 * (a.mag - 1)); snSize[i] = Math.max(2, Math.min(9, 2.6 * Math.pow(b, 0.25))); snCol.set([0.92, 0.95, 1], i * 3);
      chronicleSupernova(a.ev);
    });
    snGeo.setDrawRange(0, Math.min(SN_MAX, snNow.length));
    snGeo.attributes.position.needsUpdate = snGeo.attributes.color.needsUpdate = snGeo.attributes.size.needsUpdate = true; snGeo.computeBoundingSphere();
  }
  function chronicleSupernova(ev) {
    if (!S.events || S.events.some(e => e.sky === ev.id) || ev.unseen) return;
    const w = SkyEvents.windowOf(ev), band = SkyEvents.seenFrom(ev), lat = l => Math.abs(Math.round(l)) + (l >= 0 ? '°N' : '°S');
    const zh = window.I18n && I18n.lang === 'zh', sep = zh ? '' : ' ';
    const can = S.alive().filter(d => d.total > 0 && d.lat >= band.south && d.lat <= band.north).sort((a, b) => b.total - a.total).slice(0, 4).map(d => d.name);
    const v = { n: T(ev.n), c: T(ev.cons), m: ev.peak.toFixed(1), day: Math.round(w.dayDays), night: Math.round(w.days), s: lat(band.south), N: lat(band.north), who: ev.seen ? T(ev.seen) : '', list: can.join(zh ? '、' : ', ') };
    const text = (w.dayDays > 0 ? T('{n}: a new star blazes in {c}, magnitude {m} at its brightest, seen by day for {day} days and at night for {night}.', v) : T('{n}: a new star shines in {c}, magnitude {m} at its brightest, seen at night for {night} days.', v))
      + sep + (ev.seen ? T('Recorded by {who}.', v) : T('No one wrote it down.', v))
      + sep + T('It rose above the horizon from {s} to {N}', v) + (can.length ? T(': {list} could have seen it.', v) : '.');
    S.log('record', text, undefined, undefined, true, { sky: ev.id, icon: '✸' });
  }
  function updateSky() {
    // the years since the last sky: a step (up to 250 years, several per frame when fast-forwarding); a jump back or of more than
    // 20,000 years (a loaded game, a new start) is not a passage of time, so nothing in it is shown or chronicled
    const y1 = Ephemeris.yearOfGameT(S.t), y0 = skyYear != null && skyYear < y1 && y1 - skyYear < 20000 ? skyYear : y1 - 1; skyYear = y1;
    skyT = S.t; sky = Ephemeris.skyOfGameT(S.t);
    updateStars(sky.jd, y1); updateSupernovae(y0, y1);
    const m = sky.moon, d = m.km / 6371;
    moon.position.copy(ll2v(m.lat, m.lon, d));
    // tidally locked: the near side (selenographic 0°, the texture's centre, the mesh's local +x) faces the Earth, north up
    const X = moon.position.clone().negate().normalize(), Y = new THREE.Vector3(0, 1, 0).addScaledVector(X, -X.y).normalize(), Z = new THREE.Vector3().crossVectors(X, Y);
    moon.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
    moonMat.uniforms.sunDir.value.copy(ll2v(sky.sun.lat, sky.sun.lon, 1)).normalize();
    sky.planets.forEach((p, i) => {
      const v = ll2v(p.lat, p.lon, SKY_R); plPos.set([v.x, v.y, v.z], i * 3);
      const b = Math.pow(10, -0.4 * (p.mag - 1)); // brightness relative to a first-magnitude star
      plSize[i] = Math.max(1.6, Math.min(6.5, 2.6 * Math.pow(b, 0.25)));
      const f = Math.max(0.35, Math.min(1, 0.55 + 0.25 * Math.log10(b + 1e-3))); plCol.set([p.col[0] * f, p.col[1] * f, p.col[2] * f], i * 3);
    });
    plGeo.attributes.position.needsUpdate = plGeo.attributes.color.needsUpdate = plGeo.attributes.size.needsUpdate = true;
    plGeo.computeBoundingSphere();
    glDirty = true;
  }
  window.Render.sky = () => sky; // the sky now shown (Ephemeris.skyOfGameT), for debugging and screenshots
  window.Render.skyScreen = () => { const r = canvas.getBoundingClientRect(), pj = v => { const q = v.clone().project(camera); return { x: r.left + (q.x + 1) / 2 * r.width, y: r.top + (1 - q.y) / 2 * r.height, front: q.z < 1 }; };
    return sky && { moon: pj(moon.position), planets: sky.planets.map((p, i) => Object.assign({ id: p.id }, pj(new THREE.Vector3(plPos[i * 3], plPos[i * 3 + 1], plPos[i * 3 + 2])))) }; };
  window.Render.camTo = (lat, lon, dist = 3.3) => { fly = null; camera.position.copy(ll2v(lat, lon, Math.max(1.18, Math.min(7, dist)))); camera.lookAt(0, 0, 0); glDirty = true; };
  // the body under the pointer (screen distance ≤ 10 px), for its tooltip
  function skyAtPointer(e) {
    if (!sky || !SKY.visible) return null;
    const r = canvas.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top, w = r.width, h = r.height;
    const scr = v => { const q = v.clone().project(camera); return q.z < 1 ? [(q.x + 1) / 2 * w, (1 - q.y) / 2 * h] : null; };
    let best = null, bd = 10;
    const ms = scr(moon.position); if (ms) { const R = 0.2727 / moon.position.distanceTo(camera.position) / Math.tan(camera.fov * Math.PI / 360) * h / 2; const dd = Math.hypot(ms[0] - px, ms[1] - py); if (dd <= Math.max(R, 10)) { best = 'moon'; bd = 0; } }
    sky.planets.forEach((p, i) => { const q = scr(new THREE.Vector3(plPos[i * 3], plPos[i * 3 + 1], plPos[i * 3 + 2])); if (!q) return; const dd = Math.hypot(q[0] - px, q[1] - py); if (dd < bd) { bd = dd; best = p; } });
    if (starNow && starPts) { const P = starPts.geometry.attributes.position.array; for (let i = 0; i < starRows.length && starNow.mag[i] < 3.5; i++) { const q = scr(new THREE.Vector3(P[i * 3], P[i * 3 + 1], P[i * 3 + 2])); if (!q) continue; const dd = Math.hypot(q[0] - px, q[1] - py); if (dd < bd) { bd = dd; best = { star: i }; } } } // rows are sorted brightest first
    snNow.forEach((a, i) => { if (i >= SN_MAX) return; const q = scr(new THREE.Vector3(snPos[i * 3], snPos[i * 3 + 1], snPos[i * 3 + 2])); if (!q) return; const dd = Math.hypot(q[0] - px, q[1] - py); if (dd <= bd) { bd = dd; best = { sn: a }; } });
    return best;
  }
  function skyTip(e, b) {
    const yr = Ephemeris.yearOfGameT(S.t), when = T('21 June {y}, 12:00 UT', { y: yr > 0 ? Math.round(yr) + ' CE' : Math.round(1 - yr).toLocaleString() + ' BCE' });
    if (b.star != null) {
      const r = starRows[b.star], v = { hr: r[8], m: starNow.mag[b.star].toFixed(1), m0: (r[6] / 100).toFixed(1) };
      UI.showTip(e.clientX, e.clientY, `<div class="h">${STAR_NAMES[r[8]] ? DETAILS(T(STAR_NAMES[r[8]]), 'HR ' + r[8]) : 'HR ' + r[8]}</div><div>${T('Magnitude {m} in this epoch ({m0} today)', v)}</div><div class="m">${T('Moved along its straight-line path in space from its catalogue place (Yale Bright Star Catalogue): good to about a million years, an estimate beyond, where the Galaxy’s rotation bends the paths. The sky turns with the precession of Earth’s axis.', v)}</div>`);
      return;
    }
    if (b.sn) {
      const a = b.sn, ev = a.ev, w = a.w, v = { m: a.mag.toFixed(1), pk: ev.peak.toFixed(1), d: ev.dist.toLocaleString(), day: Math.round(w.dayDays), night: Math.round(w.days) };
      UI.showTip(e.clientX, e.clientY, `<div class="h">✸ ${T(ev.n)}</div><div>${a.leapt ? T('Peak magnitude {pk}: it flared and faded within this step.', v) + ' ' + SEQ(T('{d} pc away', v), ev.type === 'Ia' ? T('thermonuclear (type Ia)') : T('core collapse')) : SEQ(T('Magnitude {m} now (peak {pk})', v), T('{d} pc away', v), ev.type === 'Ia' ? T('thermonuclear (type Ia)') : T('core collapse'))}</div><div>${T(ev.note)}</div><div class="m">${T('Seen by day for {day} days and at night for {night}. Remnant position, light curve and sources: js/sky-events.js.', v)}</div>`);
      return;
    }
    if (b === 'moon') {
      const m = sky.moon, pct = Math.round(100 * m.illum);
      const ph = pct < 3 ? T('New moon') : pct > 97 ? T('Full moon') : m.waxing ? (pct < 50 ? T('Waxing crescent') : T('Waxing gibbous')) : (pct < 50 ? T('Waning crescent') : T('Waning gibbous'));
      UI.showTip(e.clientX, e.clientY, `<div class="h">${T('The Moon')}</div><div>${SEQ(ph, T('{n}% lit', { n: pct }), T('{km} km away', { km: Math.round(m.km).toLocaleString() }))}</div><div class="m">${T('Where it stood on {when}. Drawn at its true size and distance from the Earth, lit by the Sun.', { when })}</div>`);
    } else {
      UI.showTip(e.clientX, e.clientY, `<div class="h">${T(b.name)}</div><div>${SEQ(T('Magnitude {m}', { m: b.mag.toFixed(1) }), T('{au} AU away', { au: b.au.toFixed(2) }), T('{n}% lit', { n: Math.round(100 * b.illum) }))}</div><div class="m">${T('Where it stood on {when}. To the eye a planet is a point of light, brighter or fainter by its distance and phase; its disc needs a telescope.', { when })}</div>`);
    }
  }
  scene.add(new THREE.AmbientLight(0xffffff, 1.25));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(-1.5, 1.2, 2);
  camera.add(sun);

  let glDirty = true; // the WebGL frame needs redrawing (textures changed, window resized, camera moved)
  // OrbitControls moves the camera inside its own wheel / pointer handlers, so the loop's controls.update() reports no
  // change for those moves (a wheel zoom is finished before the next frame). Its 'change' event catches every move;
  // without it the DOM labels followed the camera at once while the globe waited for the next periodic redraw.
  controls.addEventListener('change', () => { glDirty = true; });
  addEventListener('resize', () => {
    glDirty = true;
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  });

  // ---------------- fly to ----------------
  let fly = null;
  window.Render.flyTo = (lat, lon) => {
    if (lat == null || isNaN(lat)) return;
    const dist = Math.min(camera.position.length(), 2.6);
    fly = { from: camera.position.clone(), to: ll2v(lat, lon, Math.max(dist, 1.9)), t: 0 };
  };

  // ---------------- overlay painting ----------------
  const accN = new Float32Array(W.N), accR = new Float32Array(W.N), accG = new Float32Array(W.N), accB = new Float32Array(W.N), accX = new Float32Array(W.N), accT = new Float32Array(W.N); // accT: your people's share
  const hexRGB = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  function ramp(stops, t) {
    t = Math.max(0, Math.min(1, t)) * (stops.length - 1);
    const i = Math.min(stops.length - 2, Math.floor(t)), f = t - i;
    return [0, 1, 2].map(k => stops[i][k] + (stops[i + 1][k] - stops[i][k]) * f);
  }
  const R_ANC = [[26,20,64],[90,42,138],[210,80,122],[255,209,102]];
  const R_T = [[47,75,216],[88,192,232],[243,240,208],[240,160,64],[216,48,48]];
  const R_K = [[48,0,0],[170,51,51],[238,170,68],[255,255,136]];
  let frameN = 0;
  const R_D = [[11,26,58],[42,111,176],[111,208,192],[242,240,122],[255,106,58]];
  const R_TR = [[38,17,90],[58,111,216],[79,224,192],[232,240,90]];
  const R_V = [[61,255,197],[232,224,79],[255,59,59]];
  const SOC_KEYS = Object.keys(S.SOCIAL), SOC_COL = [[255,120,200],[230,70,60],[240,200,80],[90,200,255],[120,230,130],[190,140,255],[150,150,150],[60,200,180],[255,160,60]];
  let capCache = null, capFor = null, capT = 0;
  const R_AN = [[58,154,58],[200,208,96],[224,144,80],[192,48,48]];
  // main food of a cell for a deme (from the deme's whole-range diet logic, evaluated in this cell)
  let accMemo = new Map();
  function foodCache(d, c) {
    let acc = accMemo.get(d); if (!acc) { acc = S.foodAccess(d); accMemo.set(d, acc); }
    const rp = S.foodReport(d, c, acc);
    if (!rp) return { top: Bio.FOODS[0], animal: 0.5 };
    let best = rp[0]; for (const r of rp) if (r.share > best.share) best = r;
    let top = best.F;
    const lw = S.lifewayAt(d, c);
    if (lw === 3 || lw === 2 || lw === 5) top = Bio.FOODS[9]; else if (lw === 4) top = Bio.FOODS[10];
    const animal = lw === 4 ? 0.7 : lw >= 2 && lw !== 4 ? 0.15 : rp[0].share + rp[1].share + rp[2].share;
    return { top, animal };
  }
  window.Render.foodAt = foodCache;
  // Each cell: colour + alpha; 'mode' says how to expand to the 4×4 texture (stipple, smooth, hatch)
  let expCache = null, expFor = null;
  function paintExpedition(data) {
    const trk = S.deme(S.trackedId); if (!trk) return;
    if (!expCache || expFor !== trk.id + ':' + Math.round(S.t)) { expCache = S.expeditionField(trk); expFor = trk.id + ':' + Math.round(S.t); }
    const { chance, gap, cap } = expCache;
    for (let c = 0; c < W.N; c++) {
      const g = gap[c]; if (g < 0) continue;
      const j = c * 4;
      if (!W.land[c] || W.biome[c] === World.B.ICE) {
        if (g <= cap) { data[j] = 80; data[j + 1] = 170; data[j + 2] = 255; data[j + 3] = 95; }            // within your craft's range
        else { const k = (g - cap) / 6; data[j] = 255; data[j + 1] = 150 - 90 * k; data[j + 2] = 40; data[j + 3] = 90 - 50 * k; } // risky open water
      } else if (chance[c] >= 0) {
        if (trk.dens[c] > 2) continue;
        const col = ramp([[200, 40, 40], [240, 200, 60], [80, 230, 120]], (chance[c] - 0.05) / 0.8);
        data[j] = col[0]; data[j + 1] = col[1]; data[j + 2] = col[2]; data[j + 3] = 150;
      }
    }
  }
  function paintOverlay() {
    accMemo = new Map();
    const data = cellImg;
    nicheP.fill(0);
    const showSea=S.mode?.manyKinds && ['pop','density','anc','trait','contact','cap'].includes(UI.ui.layer);
    if (showSea) KindOcean.grid(W);
    contours.begin(UI.ui.exp ? '' : UI.ui.layer, typeof States==='undefined' ? null : States, renderer.getPixelRatio());
    ovClip.value = UI.ui.exp || showSea ? 0 : 1;
    if (UI.ui.exp) {
      data.fill(0); paintExpedition(data);
      const edge = new Uint8Array(W.N), trk = S.deme(S.trackedId);
      if (trk) for (let q = W.rowStart[trk.r0]; q < W.rowStart[trk.r1 + 1]; q++) { const c = W.landIdx[q]; if (trk.dens[c] <= 2) continue; for (let m = 0; m < 8; m++) { const k = W.nb[c * 8 + m]; if (k < 0) break; if (trk.dens[k] <= 2) { edge[c] = 1; break; } } }
      expand(data, 'block', new Uint8Array(W.N), edge);
      octx.putImageData(ovImg, 0, 0); ovTex.needsUpdate = true;
      return;
    }
    data.fill(0);
    const layer = UI.ui.layer;
    if (typeof States !== 'undefined' && States.isLayer(layer)) { States.paintCells(data, layer); expand(data, States.mode(layer), States.zero, noEdge); States.paintPixels(ovImg.data, GW * OS, OS, layer); octx.putImageData(ovImg, 0, 0); ovTex.needsUpdate = true; return; } /*states:layer*/
    const A = S.alive();
    const trk = S.deme(S.trackedId);
    let mode = 'smooth';
    const dom = domBuf.fill(-1), domN = domNBuf.fill(0); /* reused buffers */
    const DZL = typeof Disease !== 'undefined' && Disease.isLayer(layer); /*disease:layer*/
    const populationLayer = layer !== 'settlement' && layer !== 'temp' && layer !== 'none' && layer !== 'cap' && layer !== 'limit' && layer !== 'landuse' && layer !== 'karst' && layer !== 'wild' && !DZL;
    if (populationLayer) {
      accN.fill(0); accR.fill(0); accG.fill(0); accB.fill(0); accX.fill(0); accT.fill(0);
      const ancP = layer === 'anc' ? UI.ancPick() : null, tk = UI.ui.traitKey || 'brain'; /* reference frame and lineage of the Ancestry map */
      const isA = tk.startsWith('a:'), def = !isA && S.TRAITS[tk];
      A.forEach((d, di) => {
        const L = S.lin(d.lineage);
        const [r_, g_, b_] = hexRGB(S.demeColor(d));
        const av = layer === 'anc' ? S.ancShare(d, ancP.frame, UI.ui.ancKind, ancP.key) : layer === 'trait' ? (isA ? (d.alleles[tk.slice(2)] || 0) : (d.traits[tk] - def.min) / (def.max - def.min)) : 0;
        const ocean = showSea && ManyKinds.marine(d);
        const rows = ocean ? KindOcean.rows : W.rowStart, cells = ocean ? KindOcean.cells : W.landIdx;
        const w = foodWeight(d), wc = layer === 'density' ? 1 : w; // the density map stays a head count
        for (let q = rows[d.r0]; q < rows[d.r1 + 1]; q++) {
          const c = cells[q], v = d.dens[c];
          if (v <= 0.5) continue;
          const u = v * wc;
          accN[c] += u; accR[c] += r_ * u; accG[c] += g_ * u; accB[c] += b_ * u; accX[c] += av * u; if (d === trk) accT[c] += u;
          if (v * w > domN[c]) { domN[c] = v * w; dom[c] = di; }
        }
      });
      for (let q = 0, count = showSea ? W.N : W.landIdx.length; q < count; q++) {
        const c = showSea ? q : W.landIdx[q], n = accN[c];
        if (n <= 0) continue;
        const j = c * 4;
        const dens = n / (W.land[c] ? W.area[c] : W.areaFull[c]);
        const al = Math.max(layer === 'pop' ? 0.5 : 0.28, Math.min(0.88, (layer === 'pop' ? 0.42 : 0.25) + 0.2 * Math.log10(1 + dens * 1000))); // the soft population fill needs more body than the old stipple
        let col = null, a2 = 215;
        if (layer === 'pop' || layer === 'contact') { col = [accR[c] / n, accG[c] / n, accB[c] / n]; a2 = al * 255; if (layer === 'contact') { col = [130, 130, 140]; a2 = 60; }
          else if (trk) { // your people stand out: brighter and lighter where they live, the others a little dimmer
            const sh = accT[c] / n; a2 = Math.min(245, a2 * (0.68 + 0.5 * sh)); const w = 0.22 * sh; col = [col[0] + (255 - col[0]) * w, col[1] + (255 - col[1]) * w, col[2] + (255 - col[2]) * w]; } }
        else if (layer === 'anc') col = ramp(R_ANC, Math.sqrt(accX[c] / n));
        else if (layer === 'trait') col = ramp(R_TR, accX[c] / n);
        else if (layer === 'density') col = ramp(R_D, (Math.log10(dens + 1e-6) + 3) / 5);
        else if (layer === 'tools') col = Bio.TOOL_TIERS[Bio.toolTier(A[dom[c]])].c;
        else if (layer === 'life') col = Bio.LIFEWAYS[S.lifewayAt(A[dom[c]], c)].c;
        else if (layer === 'social') col = SOC_COL[SOC_KEYS.indexOf(A[dom[c]].social)];
        else if (layer === 'death') { const mo = S.mortality(A[dom[c]], c); let bi2 = 0; mo.causes.forEach((v, i) => { if (v > mo.causes[bi2]) bi2 = i; }); col = Bio.DEATHS[bi2].c; }
        else if (layer === 'food' || layer === 'animal') {
          const rp = foodCache(A[dom[c]], c);
          if (layer === 'food') col = rp.top.c; else col = ramp(R_AN, rp.animal);
        }
        data[j] = col[0]; data[j + 1] = col[1]; data[j + 2] = col[2]; data[j + 3] = a2;
      }
      if (layer === 'pop') mode = 'soft';
      if (layer === 'tools' || layer === 'life' || layer === 'social' || layer === 'food' || layer === 'death') mode = 'block';
    } else if (layer === 'settlement') {
      const prefs = trk?.policy.destinations;
      if (prefs) {
        const avoid = [231, 99, 108, 195], favour = [114, 202, 125, 172], both = [114, 202, 125, 220];
        for (const c of W.landIdx) {
          const weight = S.settlementPreference(prefs, c);
          if (weight !== 1) data.set(weight === 0 ? avoid : weight === 9 ? both : favour, c * 4);
        }
      }
      mode = 'block';
    } else if (DZL) {
      Disease.paintCells(data, layer); mode = Disease.mode(layer);
    } else if (layer === 'karst') {
      for (let q = 0; q < W.landIdx.length; q++) {
        const c = W.landIdx[q], v = W.karst[c], j = c * 4;
        if (v < 0.08) continue;
        const col = ramp([[42, 42, 53], [122, 106, 154], [230, 216, 255]], v);
        data[j] = col[0]; data[j + 1] = col[1]; data[j + 2] = col[2]; data[j + 3] = 60 + 170 * v;
      }
    } else if (layer === 'wild') {
      // each cell shows the rarest-to-find wild ancestor living there; hunted-out herds disappear
      const keys = Object.keys(Bio.WILDDOM).filter(k => !Bio.WILDDOM[k].fantasy).sort((a,b) => Bio.WILDDOM[a].ease - Bio.WILDDOM[b].ease);
      for (let q = 0; q < W.landIdx.length; q++) {
        const c = W.landIdx[q], j = c * 4;
        const best = keys.find(k => S.mapsWild(k, c));
        if (!best) continue;
        const col = WILD_COL[best] || [200, 200, 200];
        data[j] = col[0]; data[j + 1] = col[1]; data[j + 2] = col[2]; data[j + 3] = 175;
      }
      mode = 'block';
    } else if (layer === 'landuse') {
      for (let q = 0; q < W.landIdx.length; q++) {
        const c = W.landIdx[q], lu = S.landUseAt(c), j = c * 4;
        const gs = S.gameStock[c];
        if (lu) { const col = Bio.LANDUSE[lu].c; data[j] = col[0]; data[j + 1] = col[1]; data[j + 2] = col[2]; data[j + 3] = 200; }
        else if (gs < 0.85) { data[j] = 120; data[j + 1] = 40; data[j + 2] = 40; data[j + 3] = (1 - gs) * 300; } // overhunted
      }
      mode = 'block';
    } else if (layer === 'temp') {
      for (let q = 0; q < W.landIdx.length; q++) {
        const c = W.landIdx[q], j = c * 4;
        const [r_, g_, b_] = ramp(R_T, (W.T[c] + 30) / 60);
        data[j] = r_; data[j + 1] = g_; data[j + 2] = b_; data[j + 3] = 175;
      }
    } else if (layer === 'cap' && trk) {
      // whole-globe habitability for your group (recomputed every couple of seconds)
      if (!capCache || capFor !== trk || performance.now() - capT > 2000) { capCache = Float32Array.from(S.capacityMap(trk)); capFor = trk; capT = performance.now(); }
      const ocean = showSea && ManyKinds.marine(trk);
      const cells = ocean ? KindOcean.cells : W.landIdx;
      for (const c of cells) {
        const k = capCache[c] / (ocean ? W.areaFull[c] : W.area[c]), j = c * 4;
        if (k <= 0.0005) { data[j] = 30; data[j + 1] = 0; data[j + 2] = 0; data[j + 3] = 140; continue; }
        const [r_, g_, b_] = ramp(R_K, (Math.log10(k) + 3) / 4);
        data[j] = r_; data[j + 1] = g_; data[j + 2] = b_; data[j + 3] = 190;
      }
    }
    else if (layer === 'limit' && trk) { /*legible:limit*/
      // the strongest limit on your people's capacity in each place (Sim.limitMap), recomputed every few seconds
      if (!limCache || limFor !== trk.id || performance.now() - limT > 3000) { limCache = S.limitMap(trk); limFor = trk.id; limT = performance.now(); }
      const LC = S.LIMITS;
      for (let q = 0; q < W.landIdx.length; q++) {
        const c = W.landIdx[q], k = limCache.cat[c], j = c * 4;
        if (k === 255) continue;
        const col = LC[k].c, sv = limCache.sev[c];
        data[j] = col[0]; data[j + 1] = col[1]; data[j + 2] = col[2]; data[j + 3] = 40 + 170 * Math.min(1, (sv - 0.2) / 0.75);
      }
      mode = 'block';
    }
    // purchase preview (hovering a trait's +/−): cells that would open (cyan) or close (red) for your people
    { const G = UI.ui.pvGhost; /*legible:ghost*/
      if (G) { for (const c of G.open) { const j = c * 4; data[j] = 60; data[j + 1] = 240; data[j + 2] = 255; data[j + 3] = 235; } for (const c of G.lost) { const j = c * 4; data[j] = 255; data[j + 1] = 60; data[j + 2] = 60; data[j + 3] = 235; } } }
    // contact zones: hatched, coloured from peaceful (teal) to violent (red); faint on the population map too
    const hatch = hatchBuf.fill(0);
    if (layer === 'contact' || layer === 'pop') {
      for (let c = 0; c < W.N; c++) {
        const v = S.contact[c];
        if (v > 0.02) {
          hatch[c] = Math.min(255, (layer === 'contact' ? 110 : 70) + v * (layer === 'contact' ? 145 : 110));
          hatchV[c] = Math.round(Math.max(0, Math.min(1, (S.contactV[c] - 0.3) / 0.45)) * 255);
          const col = ramp(R_V, (S.contactV[c] - 0.3) / 0.45);
          if (layer === 'contact') { const j = c * 4; data[j] = col[0]; data[j + 1] = col[1]; data[j + 2] = col[2]; data[j + 3] = 0; }
          hatchCol[c * 3] = col[0]; hatchCol[c * 3 + 1] = col[1]; hatchCol[c * 3 + 2] = col[2];
        }
      }
    }
    // partitioned niches: differently specialised peoples sharing land without excluding each other (pale vertical ticks)
    if ((layer === 'contact' || layer === 'pop') && S.niche) {
      const NI = S.niche;
      for (let c = 0; c < W.N; c++) { const v = NI[c]; if (v > 0.02) nicheP[c] = Math.min(255, (layer === 'contact' ? 120 : 80) + v * 130); } /* S.contact and S.niche fade in Sim.step */
    }
    // ownership: the dominant population in each cell (sea = -2, empty land = -1)
    if (dom[0] === -1 && domN[0] === 0 && !populationLayer) {
      A.forEach((d, di) => { const w = foodWeight(d); for (let q = W.rowStart[d.r0]; q < W.rowStart[d.r1 + 1]; q++) { const c = W.landIdx[q], v = d.dens[c] * w; if (v > domN[c]) { domN[c] = v; dom[c] = di; } } });
    }
    for (let c = 0; c < W.N; c++) cellOwn[c] = domN[c] > 2 ? A[dom[c]].id : W.land[c] ? -1 : -2;
    // carry each coastal cell's colour into the sea cells beside it. The land mask cuts the result to the drawn coastline, so
    // strips of coast that fall in a "sea" cell are filled as well, and the fill meets the shore instead of stopping short of it.
    if (rimVer !== W.landVersion) { // the sea cells that touch land, with their land neighbours (W.nb lists neighbours of land cells only)
      rimVer = W.landVersion; const rc = [], rn = [];
      for (let cy = 0; cy < GH; cy++) for (let cx = 0; cx < GW; cx++) {
        const c = cy * GW + cx; if (W.land[c]) continue;
        const at = rn.length;
        for (let dy = -1; dy <= 1; dy++) { const yy = cy + dy; if (yy < 0 || yy >= GH) continue; for (let dx = -1; dx <= 1; dx++) { const k = yy * GW + (cx + dx + GW) % GW; if (k !== c && W.land[k]) rn.push(k); } }
        if (rn.length > at) { rc.push(c, at, rn.length); }
      }
      rimCells = Int32Array.from(rc); rimNb = Int32Array.from(rn);
    }
    for (let i = 0; !showSea && i < rimCells.length; i += 3) {
      const j = rimCells[i] * 4; let bj = -1, ba = 0;
      for (let q = rimCells[i + 1]; q < rimCells[i + 2]; q++) { const kj = rimNb[q] * 4; if (data[kj + 3] > ba) { ba = data[kj + 3]; bj = kj; } }
      if (bj >= 0) { data[j] = data[bj]; data[j + 1] = data[bj + 1]; data[j + 2] = data[bj + 2]; data[j + 3] = ba; }
    }
    expand(data, mode, hatch, noEdge, showSea);
    const hl = UI.ui.highlight != null ? S.deme(UI.ui.highlight) : null;
    const tB = performance.now(); drawBorders(A, trk ? trk.id : -1, hl && hl.alive ? hl.id : -1, layer === 'pop' || layer === 'contact'); window.Render.borderMs = performance.now() - tB;
    if (typeof States !== 'undefined') States.paintPixels(ovImg.data, GW * OS, OS, layer); /*states:borders*/
    octx.putImageData(ovImg, 0, 0);
    ovTex.needsUpdate = true;
  }
  let limCache = null, limFor = -1, limT = 0; /*legible:limit*/
  let rimVer = -1, rimCells = new Int32Array(0), rimNb = new Int32Array(0);
  const domBuf = new Int16Array(W.N), domNBuf = new Float32Array(W.N), hatchBuf = new Uint8Array(W.N);
  /* Many Kinds: a cell's colour and owner follow the food each people eats there (heads × daily need, in hominin-equivalents),
     not its head count, or a kilogram parrot at fifty times a forager's density would paint over everyone who shares its land */
  const foodWeight = d => S.mode?.manyKinds && d.demand ? d.demand.total / Bio.DEMAND_REF : 1;
  const cellOwn = new Int32Array(W.N), prevOwn = new Int32Array(W.N).fill(-9), cellNU = new Uint8Array(W.N), noEdge = new Uint8Array(W.N), hatchV = new Uint8Array(W.N);
  let pixOwn = null, bxT = null, borderAnim = false;
  // Borders are traced on a smoothed ownership field at texture resolution, so they follow rounded contours instead of
  // the 1° grid. Each border pixel is classified by what lies across it:
  //   another population → contact line coloured by hostility (teal = peaceful mixing … red = war; violent ones are dashed and pulse)
  //   empty but habitable land → open frontier (soft, in the population's colour)
  //   land the population cannot live on → habitability barrier (dotted, ochre)
  //   sea → nothing: the land mask already ends the fill at the coastline
  // The border of your own (and the highlighted) people is a thin antialiased line: pixMar holds how clearly each pixel belongs
  // to its owner, which grows steadily with distance from the border, so the line can be placed and feathered to a fraction of
  // a pixel. (It was two solid white pixels with a dark casing, which showed as a heavy staircase when zoomed in.)
  let pixMar = null, lastPopulationField = false;
  const MAR_PX = 1 / (255 * 0.32); // margin (0–255) → pixels inside the border: the vote's margin rises ~0.32 per pixel across an edge
  function drawBorders(A, ti, hi, all) {
    const out = ovImg.data, OW = GW * OS, OH = GH * OS;
    const popField = UI.ui.layer==='pop' && !S.mode?.manyKinds ? contours.population(A) : null;
    if (popField && (!lastPopulationField || popField.reset)) prevOwn.fill(-9);
    lastPopulationField=!!popField;
    let votesChanged=false;
    if (!pixOwn) { pixOwn = new Int32Array(OW * OH); pixMar = new Uint8Array(OW * OH); }
    const byId = new Map(); for (const d of A) byId.set(d.id, d);
    if (!bxT) {
      bxT = new Float32Array(OS * OS * 9);
      const sg = 0.62;
      for (let py = 0; py < OS; py++) for (let px = 0; px < OS; px++) {
        const ux = (px + 0.5) / OS - 0.5, uy = (py + 0.5) / OS - 0.5; let sum = 0;
        for (let k = 0; k < 9; k++) { const dx = (k % 3) - 1 - ux, dy = ((k / 3) | 0) - 1 - uy; const w = Math.exp(-(dx * dx + dy * dy) / (2 * sg * sg)); bxT[(py * OS + px) * 9 + k] = w; sum += w; }
        for (let k = 0; k < 9; k++) bxT[(py * OS + px) * 9 + k] /= sum;
      }
    }
    // 1. smoothed ownership: a Gaussian vote over the 3×3 surrounding cells, redone only where ownership changed nearby
    const ow9 = new Int32Array(9);
    for (let cy = 0; cy < GH; cy++) {
      const ym = Math.max(0, cy - 1) * GW, yc = cy * GW, yp = Math.min(GH - 1, cy + 1) * GW;
      for (let cx = 0; cx < GW; cx++) {
        const xm = (cx + GW - 1) % GW, xp = (cx + 1) % GW;
        ow9[0] = cellOwn[ym + xm]; ow9[1] = cellOwn[ym + cx]; ow9[2] = cellOwn[ym + xp];
        ow9[3] = cellOwn[yc + xm]; ow9[4] = cellOwn[yc + cx]; ow9[5] = cellOwn[yc + xp];
        ow9[6] = cellOwn[yp + xm]; ow9[7] = cellOwn[yp + cx]; ow9[8] = cellOwn[yp + xp];
        const c = yc + cx;
        if (prevOwn[ym + xm] === ow9[0] && prevOwn[ym + cx] === ow9[1] && prevOwn[ym + xp] === ow9[2] && prevOwn[yc + xm] === ow9[3] && prevOwn[c] === ow9[4]
          && prevOwn[yc + xp] === ow9[5] && prevOwn[yp + xm] === ow9[6] && prevOwn[yp + cx] === ow9[7] && prevOwn[yp + xp] === ow9[8]) continue;
        votesChanged=true;
        const o0 = ow9[4]; let uni = true;
        for (let k = 0; k < 9; k++) if (ow9[k] !== o0) { uni = false; break; }
        cellNU[c] = uni ? 0 : 1;
        const baseP = cy * OS * OW + cx * OS;
        if (uni) {
          const id=popField?.ids.get(o0) || 0;
          for (let py=0;py<OS;py++) {
            const start=baseP+py*OW;
            pixOwn.fill(o0,start,start+OS); pixMar.fill(255,start,start+OS);
            if (popField) popField.words.fill(0xffff0000 | (id<<8) | id,start,start+OS);
          }
          continue;
        }
        for (let py = 0; py < OS; py++) for (let px = 0; px < OS; px++) {
          const wo = (py * OS + px) * 9;
          let best = o0, second = o0, bw = -1, bw2 = 0;
          for (let k = 0; k < 9; k++) {
            const o = ow9[k]; let seen = false;
            for (let j = 0; j < k; j++) if (ow9[j] === o) { seen = true; break; }
            if (seen) continue;
            let w = o >= 0 ? 0.02 : 0; // populations win near-ties against empty land and sea
            for (let j = k; j < 9; j++) if (ow9[j] === o) w += bxT[wo + j];
            if (w > bw) { bw2 = bw; second = best; bw = w; best = o; }
            else if (w > bw2) { bw2 = w; second = o; }
          }
          const pixel=baseP+py*OW+px;
          pixOwn[pixel]=best; pixMar[pixel]=Math.min(255,(bw-bw2)*255);
          if (popField) {
            const dist=Math.round(pixMar[pixel]*MAR_PX*32);
            popField.words[pixel]=0xff000000 | (dist<<16) | (popField.ids.get(second)<<8) | popField.ids.get(best);
          }
        }
      }
    }
    if (popField && votesChanged) popField.texture.needsUpdate=true;
    prevOwn.set(cellOwn);
    // rows to trace: everything when all borders are shown, otherwise only the tracked / highlighted ranges
    let cy0 = 0, cy1 = GH - 1;
    if (!all) {
      const ds = [ti, hi].map(i => byId.get(i)).filter(Boolean);
      if (!ds.length) return;
      cy0 = Math.max(0, Math.min(...ds.map(d => d.r0)) - 2); cy1 = Math.min(GH - 1, Math.max(...ds.map(d => d.r1)) + 2);
    }
    const ph = performance.now();
    const pulse = 0.65 + 0.35 * Math.sin(ph / 260);
    borderAnim = false;
    const hostC = new Map();
    const host = (i, j) => {
      const k = i < j ? i * 65536 + j : j * 65536 + i;
      let h = hostC.get(k);
      if (h === undefined) {
        const a = byId.get(i), b = byId.get(j);
        if (!a || !b) return 0;
        h = S.atWar(a, b) ? 1 : a.lineage === b.lineage ? -1 : Math.max(0, Math.min(1, (S.violence(a, b) - 0.3) / 0.45));
        hostC.set(k, h);
      }
      return h;
    };
    // colours per pair / per people for this paint (were rebuilt for every border pixel)
    const hostCol = new Map(), seamCol = new Map(), frontCol = new Map();
    const hcol = (a, b, h) => { const k = a < b ? a * 65536 + b : b * 65536 + a; let v = hostCol.get(k); if (!v) { v = ramp(R_V, h); hostCol.set(k, v); } return v; };
    const lcol = (M, a, n) => { let v = M.get(a); if (!v) { const L = S.lin(byId.get(a).lineage); const q = hexRGB(L.color); v = [(q[0] + 255 * n) / (n + 1), (q[1] + 255 * n) / (n + 1), (q[2] + 255 * n) / (n + 1)]; M.set(a, v); } return v; };
    const DX = [1, -1, 0, 0, 2, -2, 0, 0, 3, -3, 0, 0], DY = [0, 0, 1, -1, 0, 0, 2, -2, 0, 0, 3, -3];
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = 0; cx < GW; cx++) {
      const c = cy * GW + cx;
      if (!cellNU[c] && !cellNU[cy * GW + (cx + 1) % GW] && !cellNU[cy * GW + (cx + GW - 1) % GW] && !(cy > 0 && cellNU[c - GW]) && !(cy < GH - 1 && cellNU[c + GW])) continue;
      for (let y = cy * OS; y < cy * OS + OS; y++) for (let x = cx * OS; x < cx * OS + OS; x++) {
        const p = y * OW + x, a = pixOwn[p];
        if (a < 0) continue;
        const isT = a === ti, isH = a === hi;
        if (!all && !isT && !isH) continue;
        const mine = isT || isH, tIn = mine ? pixMar[p] * MAR_PX : 0; // pixels inside the border (your people and the highlighted one)
        if (mine && tIn > 3.6) continue;
        const reach = mine ? 12 : 8;
        let b = a, dist = 0, bx = x, by = y;
        for (let k = 0; k < reach; k++) {
          const yy = y + DY[k]; if (yy < 0 || yy >= OH) continue;
          const xx = (x + DX[k] + OW) % OW, o = pixOwn[yy * OW + xx];
          if (o !== a && (b === a || o >= 0 && b < 0)) { b = o; dist = k < 4 ? 1 : k < 8 ? 2 : 3; bx = xx; by = yy; }
        }
        if (b === a) continue;
        let r, g, bl, al;
        if (b >= 0) {
          const h = host(a, b);
          if (h < 0) { // two groups of the same lineage: a faint seam
            if (!popField && !isT && !isH && dist > 1) continue;
            if (isT) { r = 250; g = 250; bl = 244; al = 215; } else { const q = lcol(seamCol, a, 1); r = q[0]; g = q[1]; bl = q[2]; al = 90; }
          } else {
            { const q = hcol(a, b, h); r = q[0]; g = q[1]; bl = q[2]; }
            al = isT || isH ? 255 : 210;
            if (h > 0.6) { // hostile: dashed, pulsing
              borderAnim = true;
              const dash = ((x + y) >> 2) & 1;
              if (dash) { r *= 0.35; g *= 0.25; bl *= 0.25; }
              al *= pulse;
            }
          }
        } else if (b === -2) {
          continue;
        } else {
          const cB = ((by / OS) | 0) * GW + ((bx / OS) | 0);
          const d = byId.get(a), rB = (cB / GW) | 0, K = W.biome[cB] === World.B.ICE ? 0 : d.K && rB >= d.kr0 && rB <= d.kr1 ? d.K[cB] : 2;
          if (!(K > 1)) { // uninhabitable for them: ochre dotted barrier
            if (((x >> 2) + (y >> 2)) & 1) continue;
            r = 225; g = 185; bl = 110; al = isT || isH ? 235 : 150;
          } else { // open frontier
            if (isT) { r = 250; g = 250; bl = 244; al = 225; }
            else { const q = lcol(frontCol, a, 2); r = q[0]; g = q[1]; bl = q[2]; al = 120; }
          }
        }
        if (isH) { r = 255; g = 220; bl = 40; al = 255; }
        if (popField) {
          const ink=contours.ink.image.data, pos=p*4;
          ink[pos]=r; ink[pos+1]=g; ink[pos+2]=bl; ink[pos+3]=al;
          continue;
        }
        if (mine) { // a line about 1.5 px wide centred 1.2 px inside the border, feathered on both sides, over a faint dark shade
          const core = 1.25 - Math.abs(tIn - 1.2);
          if (core > 0) al *= core < 1 ? core : 1;
          else { const sh = 1 - Math.abs(tIn - 2.7); if (sh <= 0) continue; r = 10; g = 12; bl = 18; al = 95 * sh; }
        } else if (dist === 2) { r = 10; g = 12; bl = 18; al = 110; } // dark casing gives lines a crisp edge on any terrain
        const o4 = p * 4, t = al / 255, u = 1 - t;
        out[o4] = r * t + out[o4] * u; out[o4 + 1] = g * t + out[o4 + 1] * u; out[o4 + 2] = bl * t + out[o4 + 2] * u; out[o4 + 3] = Math.max(out[o4 + 3], al);
      }
    }
  }
  const hatchCol = new Uint8Array(W.N * 3);
  const nicheP = new Uint8Array(W.N); // alpha of the partitioned-niche pattern per cell (0 = none)
  const WILD_COL = { 'c:wheat':[240,200,80], 'c:rice':[160,230,160], 'c:millet':[210,230,120], 'c:sorghum':[220,150,80], 'c:maize':[250,230,60], 'c:potato':[190,140,100], 'c:taro':[120,200,120],
    'a:sheep':[235,235,220], 'a:cattle':[170,110,70], 'a:pig':[240,160,170], 'a:chicken':[255,120,90], 'a:horse':[200,150,90], 'a:camel':[230,190,120], 'a:llama':[250,220,200], 'a:yak':[120,100,90], 'a:reindeer':[150,170,200], 'a:dog':[160,160,175] };
  window.Render.WILD_COL = WILD_COL;
  // expand 1° cells to the 4× overlay texture. The expanded image is kept (expBase) and only the 4×4 blocks whose own or
  // neighbouring cells changed are redone; violent cross-hatching drifts, so those blocks are redone when its phase moves.
  // The result is copied to the overlay before borders are drawn over it.
  const expBase = new Uint8ClampedArray(GW * OS * GH * OS * 4), expPrev = new Uint8ClampedArray(W.N * 4), expPrevH = new Uint8Array(W.N * 7), expChg = new Uint8Array(W.N);
  let expMode = null, expPh = -1, expAnim = false;
  /* static texture noise for the overlay, one byte per pixel, made once: .r a blotchy field (~6 px) that breaks range edges
     away from the 1° cell grid, .g a field stretched east–west (long low swells) that gives ranges at sea a texture of their own.
     Two lookups per redrawn pixel; nothing animates, so the incremental redraw in expand stays as cheap as before */
  let texNoise = null;
  function makeTexNoise() {
    const OW = GW * OS, OH = GH * OS, r = new Uint8Array(OW * OH), g = new Uint8Array(OW * OH);
    const h = (x, y) => { let v = Math.imul(x * 374761393 + y * 668265263, 1274126177); v ^= v >>> 13; v = Math.imul(v, 1103515245); return ((v ^ (v >>> 16)) >>> 0) / 4294967296; };
    const vn = (x, y, wrap) => { const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy), x1 = (ix + 1) % wrap;
      const a = h(ix, iy), b = h(x1, iy), c = h(ix, iy + 1), e = h(x1, iy + 1); return a + (b - a) * sx + (c - a) * sy + (a - b - c + e) * sx * sy; };
    for (let y = 0; y < OH; y++) for (let x = 0; x < OW; x++) {
      const i = y * OW + x;
      r[i] = 255 * (0.62 * vn(x / 6, y / 6, OW / 6) + 0.38 * vn(x / 2.5, y / 2.5, Math.round(OW / 2.5)));
      g[i] = 255 * (0.7 * vn(x / 14, y / 2.2, Math.round(OW / 14)) + 0.3 * vn(x / 5, y / 1.4, OW / 5));
    }
    return { r, g };
  }
  let expSeaPrev = false;
  // sea: true when ranges at sea are drawn (Many Kinds), so each medium fades into its own empty cells and pods do not tint the land
  function expand(data, mode, hatch, edge, sea) {
    const out = expBase, OW = GW * OS;
    const smooth = mode === 'smooth' || mode === 'soft', soft = mode === 'soft';
    if (soft && !texNoise) texNoise = makeTexNoise();
    // bilinear blend of up to four cells: colour from the peopled ones; in 'soft' mode empty land counts towards alpha (a fade at the
    // edge of a range) while sea is ignored, so coasts stay crisp. With ranges at sea, empty sea fades the pods the same way
    let bR = 0, bG = 0, bB = 0, bA = 0, bW = 0, bS = 0, mid = 1;
    const take = (cc, w) => { if (w <= 0) return; const j = cc * 4, ld = W.land[cc];
      if (data[j + 3] > 0) { if (sea && mid && !ld) return; bR += data[j] * w; bG += data[j + 1] * w; bB += data[j + 2] * w; bA += data[j + 3] * w; bW += w; bS += w; }
      else if (soft && (ld || (sea && !mid))) bS += w; };
    const ph = (performance.now() / 160) | 0; // violent cross-hatching drifts slowly
    const full = mode !== expMode || !!sea !== expSeaPrev; expMode = mode; expSeaPrev = !!sea;
    const phMoved = ph !== expPh; expPh = ph;
    // 1. cells whose inputs changed since the last call
    const N = W.N, P = expPrev, PH = expPrevH, chg = expChg;
    for (let c = 0; c < N; c++) {
      const j = c * 4, k = c * 7, h = hatch[c], hv = h ? hatchV[c] : 0, h0 = h ? hatchCol[c * 3] : 0, h1 = h ? hatchCol[c * 3 + 1] : 0, h2 = h ? hatchCol[c * 3 + 2] : 0;
      if (data[j] !== P[j] || data[j + 1] !== P[j + 1] || data[j + 2] !== P[j + 2] || data[j + 3] !== P[j + 3]
        || h !== PH[k] || hv !== PH[k + 1] || h0 !== PH[k + 2] || h1 !== PH[k + 3] || h2 !== PH[k + 4] || nicheP[c] !== PH[k + 5] || edge[c] !== PH[k + 6]) {
        chg[c] = 1;
        P[j] = data[j]; P[j + 1] = data[j + 1]; P[j + 2] = data[j + 2]; P[j + 3] = data[j + 3];
        PH[k] = h; PH[k + 1] = hv; PH[k + 2] = h0; PH[k + 3] = h1; PH[k + 4] = h2; PH[k + 5] = nicheP[c]; PH[k + 6] = edge[c];
      } else chg[c] = 0;
    }
    // 2. redo the affected blocks
    let anim = false;
    for (let cy = 0; cy < GH; cy++) {
      const ym = cy > 0 ? cy - 1 : 0, yp = cy < GH - 1 ? cy + 1 : GH - 1;
      for (let cx = 0; cx < GW; cx++) {
        const cN = cy * GW + cx, jN = cN * 4;
        const violent = hatch[cN] && hatchV[cN] >= 170;
        if (violent) anim = true;
        if (!full && !(violent && phMoved)) {
          const xm = (cx + GW - 1) % GW, xp = (cx + 1) % GW, r0 = ym * GW, r1 = cy * GW, r2 = yp * GW;
          if (!(chg[cN] | chg[r1 + xm] | chg[r1 + xp] | chg[r0 + xm] | chg[r0 + cx] | chg[r0 + xp] | chg[r2 + xm] | chg[r2 + cx] | chg[r2 + xp])) continue;
        }
        for (let py = 0; py < OS; py++) {
          const y = cy * OS + py;
          const fy = (y + 0.5) / OS - 0.5;
          let cy0 = Math.floor(fy); const ty = fy - cy0; let cy1 = cy0 + 1; if (cy0 < 0) cy0 = 0; if (cy1 >= GH) cy1 = GH - 1;
          for (let px = 0; px < OS; px++) {
            const x = cx * OS + px;
            const o = (y * OW + x) * 4;
            let r_, g_, b_, a_;
            if (smooth && (data[jN + 3] > 0 || (soft && (W.land[cN] || sea)))) { // soft: empty land beside a range takes the fading edge too
              // bilinear between neighbouring cells, ignoring empty ones (no bleeding into the sea)
              const fx = (x + 0.5) / OS - 0.5; let cx0 = Math.floor(fx); const tx = fx - cx0; const cx1 = (cx0 + 1 + GW) % GW; cx0 = (cx0 + GW) % GW;
              bR = bG = bB = bA = bW = bS = 0; mid = W.land[cN];
              take(cy0 * GW + cx0, (1 - tx) * (1 - ty)); take(cy0 * GW + cx1, tx * (1 - ty)); take(cy1 * GW + cx0, (1 - tx) * ty); take(cy1 * GW + cx1, tx * ty);
              if (bW > 0) { r_ = bR / bW; g_ = bG / bW; b_ = bB / bW; a_ = bA / bS;
                if (soft) {
                  const ni = y * OW + x;
                  if (bW < bS) { // the edge of a range: a wandering contour instead of a straight fade along the cell grid
                    const e = bW / bS + 0.85 * (texNoise.r[ni] / 255 - 0.5), t = e <= 0.18 ? 0 : e >= 0.55 ? 1 : (e - 0.18) / 0.37;
                    a_ = bA / bW * t * t * (3 - 2 * t);
                  }
                  if (sea && !mid) { const sw = texNoise.g[ni] / 255; a_ *= 0.7 + 0.42 * sw; r_ += (255 - r_) * 0.16 * sw; g_ += (255 - g_) * 0.16 * sw; b_ += (255 - b_) * 0.16 * sw; } // swells on a pod's waters
                }
              } else { r_ = data[jN]; g_ = data[jN + 1]; b_ = data[jN + 2]; a_ = data[jN + 3]; }
            } else {
              r_ = data[jN]; g_ = data[jN + 1]; b_ = data[jN + 2]; a_ = data[jN + 3];
              if (mode === 'stipple' && a_ && a_ < 235 && !((px === 1 || px === 2) && (py === 1 || py === 2))) a_ *= 0.45;
            }
            if (hatch[cN]) {
              const hv = hatchV[cN];
              const on = hv < 100 ? ((x & 3) === 1 && (y & 3) === 1) || ((x & 3) === 3 && (y & 3) === 3) // peaceful: a gentle weave of dots
                : hv < 170 ? (x + y) % 6 < 2                                                         // tense: thin diagonal stripes
                : ((x + y + ph) % 5 < 2) || ((x - y + 4000 - ph) % 5 < 1);                          // violent: bold, moving cross-hatch
              if (on) { r_ = hatchCol[cN * 3]; g_ = hatchCol[cN * 3 + 1]; b_ = hatchCol[cN * 3 + 2]; a_ = Math.max(a_, hatch[cN]); }
            }
            if (nicheP[cN] && (x & 3) === 2 && (y % 6) < 3) { r_ = 196; g_ = 240; b_ = 120; a_ = Math.max(a_, nicheP[cN]); } // partitioned niches: short vertical ticks
            if (edge[cN] === 1) { r_ = 255; g_ = 255; b_ = 255; a_ = 235; } else if (edge[cN] === 2) { r_ = 255; g_ = 220; b_ = 40; a_ = 255; } else if (edge[cN] === 3) { r_ = 80; g_ = 255; b_ = 255; a_ = 255; }
            out[o] = r_; out[o + 1] = g_; out[o + 2] = b_; out[o + 3] = a_;
          }
        }
      }
    }
    expAnim = anim;
    ovImg.data.set(out);
  }

  // ---------------- pings: flashing notifications on the globe ----------------
  const pings = [];
  S.on('ping', p => {
    if (pings.length > 7) { const old = pings.shift(); old.el.remove(); }
    const el = document.createElement('div');
    el.className = 'ping';
    el.innerHTML = `<div class="ring"></div><div class="ic">${window.Icons?.eventSlot(p, p.icon, 'ping') || ''}</div><div class="tx"></div>`;
    el.querySelector('.tx').textContent = (p.title || p.text.split(/[.:—]/)[0]).slice(0, 70);
    if (p.desc) { const dd = document.createElement('div'); dd.className = 'txd'; dd.textContent = p.desc; el.querySelector('.tx').appendChild(dd); el.classList.add('hasdesc'); }
    // hover for the full story behind the alert
    { const esc2 = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
      const head = p.title || p.text.split(/[.:：。—]/)[0];
      el.dataset.tip = '<div class="h">' + esc2(head) + '</div><div>' + esc2(p.title && p.desc ? p.desc : p.text) + '</div>'; }
    $('pings').appendChild(el);
    pings.push({ el, v: ll2v(p.lat, p.lon, 1.004), born: performance.now() });
  });
  function updatePings() {
    const now = performance.now(), cp = camera.position;
    for (let i = pings.length - 1; i >= 0; i--) {
      const p = pings[i];
      if (now - p.born > 5500) { p.el.remove(); pings.splice(i, 1); continue; }
      if (p.v.dot(cp) <= 1.02) { p.el.style.display = 'none'; continue; }
      tmpV2.copy(p.v).project(camera);
      p.el.style.display = 'block';
      p.el.style.left = ((tmpV2.x + 1) / 2 * innerWidth) + 'px';
      p.el.style.top = ((1 - tmpV2.y) / 2 * innerHeight) + 'px';
      p.el.style.opacity = Math.min(1, (5500 - (now - p.born)) / 800);
    }
  }
  const tmpV2 = new THREE.Vector3();

  window.Render.onRestart = () => {
    skyYear = null; skyT = null; starYear = null;
    for (const m of siteEls) { m.shown = false; m.off = false; m.el.classList.remove('new'); }
    rebuildPlaceMarkers();
    W.climVersion++;
  };
  // ---------------- site markers ----------------
  const siteEls = UI.SITES.map(s => {
    const el = document.createElement('div');
    el.className = 'site'; el.style.display = 'none';
    el.innerHTML = `<span>${s.n}</span>`;
    el.addEventListener('mouseenter', e => UI.showTip(e.clientX, e.clientY, `<div class="h">${s.n}</div><div class="m">${s.te === 0 ? T('{from} to today - real record', { from: UI.fmtShort(s.t) }) : s.te < s.t ? T('{from} to {to} - real record', { from: UI.fmtShort(s.t), to: UI.fmtShort(s.te) }) : T('{when} - real record', { when: UI.fmtShort(s.t) })}</div><div>${s.d}</div>`));
    el.addEventListener('mouseleave', () => UI.hideTip());
    el.addEventListener('click', () => Render.flyTo(s.lat, s.lon));
    $('markers').appendChild(el);
    return { s, el, v: ll2v(s.lat, s.lon, 1.003), shown: false };
  });
  // a site enters the chronicle as the simulation passes its date. This is checked after every step (S.step is wrapped
  // below), not only when a frame draws, so steps taken while no frame runs (a hidden tab, a scripted fast-forward) do
  // not pile every record of the span into one moment.
  function reachSites() {
    for (const m of siteEls) {
      if (m.shown || S.t > m.s.t) continue;
      m.shown = true; m.el.classList.add('new');
      /* a record older than the start date is shown only where hominins live at the start: no 2.1 Ma China site in a game whose people are all still in Africa */
      if (m.s.t > S.t0 && !peopleNear(m.s.lat, m.s.lon)) m.off = true;
      else if (m.s.t <= S.t0) S.log('record', T('Real record — {name}: {desc}', { name: m.s.n, desc: m.s.d }), m.s.lat, m.s.lon, false);
    }
  }
  { const step0 = S.step; S.step = function () { step0.apply(this, arguments); reachSites(); }; }
  // a loaded game already has its records in the chronicle: sites it has passed are marked, not logged again
  S.on('loaded', () => { for (const m of siteEls) { m.shown = S.t <= m.s.t; m.off = m.shown && m.s.t > S.t0 && !peopleNear(m.s.lat, m.s.lon); m.el.classList.toggle('new', m.shown); } });
  function peopleNear(lat, lon) { // any living people within ~1,500 km of a place
    for (const d of S.alive()) for (let q = W.rowStart[d.r0]; q < W.rowStart[d.r1 + 1]; q++) {
      const c = W.landIdx[q]; if (!(d.dens[c] > 0.5) || Math.abs(W.lat[c] - lat) > 14) continue;
      if (W.gcDist(lat, lon, W.lat[c], W.lon[c]) < 1500) return true;
    }
    return false;
  }
  // generated cities, capitals and monuments
  const placeEls = [];
  const PLACE_IC = { city: '■', capital: '♛', monument: '▲' };
  function placeIcon(p) {
    if (p.type !== 'capital' || !window.Icons) return PLACE_IC[p.type];
    const id = Icons.capitalId(p);
    return `<img class="capital-icon" src="${ICON_URL(`place/${id}@24.png`)}" srcset="${ICON_URL(`place/${id}@24.png`)} 24w, ${ICON_URL(`place/${id}@32.png`)} 32w, ${ICON_URL(`place/${id}.png`)} 128w" sizes="24px" alt="${T('Capital')}" draggable="false">`;
  }
  function syncPlaceIcon(x) {
    const id = x.p.type === 'capital' && window.Icons ? Icons.capitalId(x.p) : x.p.type;
    if (x.iconId === id) return;
    x.iconId = id;
    x.el.classList.toggle('capital', x.p.type === 'capital');
    x.el.classList.toggle('city', x.p.type === 'city');
    x.el.querySelector('i').innerHTML = placeIcon(x.p);
  }
  function addPlaceEl(p) {
    const el = document.createElement('div');
    el.className = 'place ' + p.type;
    el.style.display = 'none'; // the next projection applies the camera and marker options
    const malta = p.historical && p.lat===35.9 && p.lon===14.51;
    const region = p.historical && S.scenario==='1950' && HistoryStarts.START['1950'].regionLabelAt(p.lat,p.lon);
    if (malta) el.classList.add('island-seat');
    el.innerHTML = `<i>${placeIcon(p)}</i><span></span>`;
    const label=el.querySelector('span');
    label.textContent=p.name;
    el.addEventListener('mouseenter', e => { const d = S.deme(p.deme); UI.showTip(e.clientX, e.clientY, `<div class="h">${placeIcon(p)} ${label.innerHTML}</div>${region || malta ? '<div>'+T(region || 'Malta')+'</div>' : ''}<div class="m">${SEQ(p.historicalSeat ? T('Seat of {p}', { p: p.historicalSeat }) : p.type === 'monument' ? T('Monument') : p.type === 'capital' ? T('Capital') : T('Town'), p.historical && p.preStart ? T('already standing in {when}', { when: (y => y > 0 ? T('{n} CE', { n: y }) : T('{n} BCE', { n: 1 - y }))(Math.floor(2026 - p.t)) }) : T(p.historical && p.founded == null ? 'settled by {when}' : 'founded {when}', { when: UI.fmtShort(p.t) }), p.ruined && T('in ruins'))}</div><div>${d ? d.name : T('a vanished people')}</div>`); });
    // A town marker sits above the canvas. Route its click to the same inspector
    // as the surrounding land, including the tracked-people and expedition modes.
    el.addEventListener('click', e => {
      UI.hideTip();
      selectCell(p.c ?? S.cellAt(p.lat, p.lon), e);
    });
    el.addEventListener('mouseleave', () => UI.hideTip());
    $('markers').appendChild(el);
    placeEls.push({ p, el, _sp:label, displayedName:p.name, v: ll2v(p.lat, p.lon, 1.003) });
  }
  S.on('place', addPlaceEl);
  function rebuildPlaceMarkers() {
    for (const x of placeEls) x.el.remove();
    placeEls.length = 0;
    for (const p of S.places) addPlaceEl(p);
  }
  S.on('loaded', rebuildPlaceMarkers);
  // impact craters (js/impacts.js): shown once the impact has happened (craters older than the start from the beginning)
  const craterEls = typeof Impacts === 'undefined' ? [] : Impacts.EVENTS.filter(e => !e.air).map(e => {
    const el = document.createElement('div'); el.className = 'place crater'; el.style.display = 'none';
    el.innerHTML = `<i data-icon="place-crater">◎</i><span>${T(e.n)}</span>`;
    el.addEventListener('mouseenter', ev => UI.showTip(ev.clientX, ev.clientY, `<div class="h">☄ ${T(e.n)}</div><div class="m">${T('Impact crater, {d} km across, {t} years ago', { d: e.D >= 1 ? e.D.toFixed(1) : e.D.toFixed(2), t: Math.round(e.t - Math.max(0, S.t)).toLocaleString() })}</div><div class="small">${e.src}</div>`));
    el.addEventListener('mouseleave', () => UI.hideTip());
    el.addEventListener('click', () => Render.flyTo(e.lat, e.lon));
    $('markers').appendChild(el);
    return { e, el, v: ll2v(e.lat, e.lon, 1.003) };
  });
  // name labels for the larger populations
  const labelEls = new Map();
  let labelT = 0;
  function updateLabels() {
    const now = performance.now();
    const show = UI.ui.labels;
    if (now - labelT > 1000) {
      labelT = now;
      const want = show ? S.alive().filter(d => d.total > 2000).sort((a, b) => b.total - a.total).slice(0, 18) : [];
      const ids = new Set(want.map(d => d.id));
      for (const [id, x] of labelEls) if (!ids.has(id)) { x.el.remove(); labelEls.delete(id); }
      for (const d of want) {
        let x = labelEls.get(d.id);
        if (!x) { const el = document.createElement('div'); el.className = 'plabel'; $('markers').appendChild(el); x = { el }; labelEls.set(d.id, x); }
        x.d = d; x.v = ll2v(d.lat, d.lon, 1.01);
        x.el.textContent = d.label || d.name; x.el.style.setProperty('--lc', S.demeColor(d));
        x.el.classList.toggle('me', d.id === S.trackedId);
      }
    }
    const dist = camera.position.length();
    const placed = []; // screen-space boxes: bigger populations claim space first, overlapping smaller labels are hidden
    for (const x of labelEls.values()) {
      if (!x.v || x.v.dot(camera.position) <= 1.05 || dist > 3.6) { x.el.style.display = 'none'; continue; }
      tmpV.copy(x.v).project(camera);
      const sx = (tmpV.x + 1) / 2 * innerWidth, sy = (1 - tmpV.y) / 2 * innerHeight;
      const wdt = x.el.textContent.length * 6.2 + 18, hgt = 18;
      if (placed.some(b => Math.abs(b.x - sx) < (b.w + wdt) / 2 && Math.abs(b.y - sy) < hgt)) { x.el.style.display = 'none'; continue; }
      if (realmHit(sx - wdt / 2, sy - 27, sx + wdt / 2, sy - 9)) { x.el.style.display = 'none'; continue; } // under a realm's name
      placed.push({ x: sx, y: sy, w: wdt });
      if (!stLayer) markBoxes.push(sx - wdt / 2, sy - 27, sx + wdt / 2, sy - 9, 1);
      x.el.style.display = 'block';
      x.el.style.left = sx + 'px'; x.el.style.top = sy + 'px';
    }
  }
  const tmpV = new THREE.Vector3();
  // marker DOM writes only when a value changes (they ran for every place and site every frame)
  const mSet = (x, disp, l, t, spanDisp) => {
    if (x._d !== disp) { x.el.style.display = disp; x._d = disp; }
    if (disp === 'none') return;
    if (x._l !== l) { x.el.style.left = l; x._l = l; }
    if (x._t !== t) { x.el.style.top = t; x._t = t; }
    if (x._s !== spanDisp) { (x._sp || (x._sp = x.el.querySelector('span'))).style.display = spanDisp; x._s = spanDisp; }
  };
  /* Realm names (js/states-ui.js) and the markers share the screen. Each frame the markers list the boxes they cover here
     (flat: x0, y0, x1, y1, weight; icons weigh more than names), which the realm names use to pick clear positions; a
     town's or site's name that a realm's name still covers (placed the frame before) is hidden, its icon stays. */
  const markBoxes = window.Render.markBoxes = [], nameBoxes = []; // nameBoxes: the town and site names shown so far this frame
  let realmBoxes = [], stLayer = false;
  const realmHit = (x0, y0, x1, y1) => { for (const b of realmBoxes) if (x0 < b.x1 && x1 > b.x0 && y0 < b.y1 && y1 > b.y0) return true; return false; };
  let nameCtx = null;
  const nameW = x => { const n = (x._sp || (x._sp = x.el.querySelector('span'))).textContent; if (x._wn !== n) { if (!nameCtx) { nameCtx = document.createElement('canvas').getContext('2d'); nameCtx.font = '10.5px Inter, system-ui, sans-serif'; } x._wn = n; x._w = nameCtx.measureText(n).width + 2; } return x._w; };
  // per marker kind: icon half-width, half-height, and the offset of its name from the marker's centre (style.css .place / .site)
  const MARK_BOX = { city: [4.5, 7.5, 7.5, -10], monument: [4.5, 7.5, 7.5, -10], capital: [12, 20, 13, -10], crater: [5, 8.5, 7, -10.5], site: [5.5, 5.5, 9, -7.5] };
  function markerBox(x, sx, sy, g, named) { // records the marker's boxes; returns the name's display ('' or 'none')
    if (sx < -60 || sy < -30 || sx > innerWidth + 10 || sy > innerHeight + 30) return named ? '' : 'none';
    markBoxes.push(sx - g[0], sy - g[1], sx + g[0], sy + g[1], 3);
    if (!named) return 'none';
    const x0 = sx + g[2], y0 = sy + g[3], x1 = x0 + nameW(x), y1 = y0 + 15;
    markBoxes.push(x0, y0, x1, y1, 1);
    if (realmBoxes.length && realmHit(x0, y0, x1, y1)) return 'none';
    for (let k = 0; k < nameBoxes.length; k += 4) if (x0 < nameBoxes[k + 2] && x1 > nameBoxes[k] && y0 + 2 < nameBoxes[k + 3] && y1 - 2 > nameBoxes[k + 1]) return 'none'; // names do not overprint each other: the first one listed keeps its place
    nameBoxes.push(x0, y0, x1, y1);
    return '';
  }
  function updateMarkers() {
    markBoxes.length = 0; nameBoxes.length = 0;
    realmBoxes = (typeof States !== 'undefined' && States.ui && States.ui.labelBoxes) || [];
    stLayer = document.body.classList.contains('stlayer');
    updateLabels();
    const cl = camera.position.length();
    for (const x of placeEls) {
      syncPlaceIcon(x);
      if (x.displayedName!==x.p.name) { x.displayedName=x.p.name; x._sp.textContent=x.p.name; }
      if (UI.ui.settlementMarkers === false || x.v.dot(camera.position) <= 1.02) { mSet(x, 'none'); continue; }
      tmpV.copy(x.v).project(camera);
      const sx = (tmpV.x + 1) / 2 * innerWidth, sy = (1 - tmpV.y) / 2 * innerHeight;
      mSet(x, 'block', sx + 'px', sy + 'px', markerBox(x, sx, sy, MARK_BOX[x.p.type] || MARK_BOX.city, cl < 2.2));
      if (x._r !== !!x.p.ruined) { x._r = !!x.p.ruined; x.el.classList.toggle('ruined', x._r); }
    }
    for (const x of craterEls) {
      if (UI.ui.impactMarkers === false || S.t > x.e.t || x.v.dot(camera.position) <= 1.02) { mSet(x, 'none'); continue; }
      tmpV.copy(x.v).project(camera);
      const sx = (tmpV.x + 1) / 2 * innerWidth, sy = (1 - tmpV.y) / 2 * innerHeight;
      mSet(x, 'block', sx + 'px', sy + 'px', markerBox(x, sx, sy, MARK_BOX.crater, cl < 2.2));
    }
    const cp = camera.position, dist = cp.length();
    reachSites();
    for (const m of siteEls) {
      /* shown from its start until the chosen time after its end (Options: Real archaeological sites); -1 keeps every past site */
      const win = UI.ui.siteWindow === undefined ? 50000 : UI.ui.siteWindow, te = m.s.te === undefined ? m.s.t : m.s.te;
      const active = UI.ui.sites && S.t <= m.s.t && (win < 0 || S.t >= te - win) && !m.off;
      if (!active || m.v.dot(cp) <= 1.02) { mSet(m, 'none'); continue; }
      tmpV.copy(m.v).project(camera);
      const sx = (tmpV.x + 1) / 2 * innerWidth, sy = (1 - tmpV.y) / 2 * innerHeight;
      mSet(m, 'block', sx + 'px', sy + 'px', markerBox(m, sx, sy, MARK_BOX.site, dist < 2.1));
    }
  }


  // ---------------- picking ----------------
  const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
  let downAt = null;
  function pick(e) {
    mouse.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    ray.setFromCamera(mouse, camera);
    const hit = ray.intersectObject(globe)[0];
    if (!hit) return null;
    const [lat, lon] = v2ll(hit.point);
    const c = S.cellAt(lat,lon);
    return {lat,lon,c:contours.pick(lat,lon,c,States)};
  }
  canvas.addEventListener('pointermove', e => {
    if (e.buttons) { UI.hideTip(); return; }
    const p = pick(e);
    UI.ui.hoverCell = p ? p.c : -1;
    if (p && UI.ui.exp) { expHover(e, p); return; }
    if (p) UI.cellTip(e.clientX, e.clientY, p.c, p.lat, p.lon);
    else { const b = skyAtPointer(e); if (b) skyTip(e, b); else UI.hideTip(); }
  });
  let expLast = -1, expPlan = null;
  function expHover(e, p) {
    const d = S.deme(S.trackedId);
    if (!d) { $('expInfo').textContent = T('Choose a population first.'); return; }
    if (p.c !== expLast) { expLast = p.c; expPlan = S.planExpedition(d, p.c); }
    const R = UI.reachInfo ? UI.reachInfo(d, p.c, expPlan) : null;
    if (!R) return;
    $('expInfo').textContent = R.line;
    UI.showTip(e.clientX, e.clientY, '<div class="h">' + R.head + '</div><div>' + R.body + '</div><div class="m">' + T('Click for details') + '</div>');
  }
  canvas.addEventListener('pointerleave', () => UI.hideTip());
  canvas.addEventListener('pointerdown', e => { downAt = [e.clientX, e.clientY]; fly = null; });
  function selectCell(c, e) {
    const info = S.cellInfo(c);
    if (UI.ui.exp && UI.reachCard) { UI.reachCard(c); return; } // reach map: explain this destination
    if (typeof States !== 'undefined' && States.pick && States.pick(c, e)) return; /*states:pick*/
    if (info.length && (!S.trackedId || e.shiftKey)) { const d = info[0].d; S.track(d.id); Render.flyTo(d.lat, d.lon); }   // choosing a people: the camera goes to it
    else if (info.length && UI.inspect) UI.inspect(info[0].d.id); // look at another people without taking control (your own returns to it)
  }
  window.Render.selectCell = selectCell;
  canvas.addEventListener('pointerup', e => {
    if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 5) return;
    const p = pick(e); if (!p) return;
    selectCell(p.c, e);
  });

  // ---------------- main loop ----------------
  const TPS = [0, 2, 8, 30, 120, 2000]; // simulation ticks per second; speeds 1–4 rise roughly fourfold (5: fast-forward to the next opportunity, see UI.ffCheck)
  let tickAcc = 0, lastSpeed = null, lastFrameT = performance.now();
  loadLog.push(['scene built', Math.round(performance.now())]);
  progress(T('Ready'), 1);
  $('loading').classList.add('hide');
  setTimeout(() => { $('loading').style.display = 'none'; }, 800);
  UI.legend(); UI.fillAncLin();
  if (window.Menu) Menu.ready(); else UI.intro(); /* the start screen (js/menu.js) takes over once the world is built */
  let paintedDestinations = null;
  let lastSimT = S.t, lastPaintT = 0, paintMs = 0, paintSig = '', paintGhost = null;
  window.Render.repaint = () => { const t = performance.now(); paintOverlay(); const t2 = performance.now(); renderer.render(scene, camera); return [Math.round(t2 - t), Math.round(performance.now() - t2)]; }; window.Render.cvs = { ovCv, baseCv }; window.Render.expandFull = () => { expMode = null; }; // for testing in a background tab (expandFull: next paint redoes every block)
  const statesProject = (lat, lon) => { const v = ll2v(lat, lon, 1.004); if (v.dot(camera.position) <= 1.02) return null; const dd = camera.position.length(); v.project(camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight, dd]; }; /*states:proj*/
  function loop() {
    requestAnimationFrame(loop);
    frameN++;
    const sp = UI.ui.speed;
    const nowT = performance.now(), elapsed = (nowT - lastFrameT) / 1000;
    lastFrameT = nowT;
    if (lastSpeed !== sp) { tickAcc = 0; lastSpeed = sp; }
    if (sp && !S.ended) {
      const monthly = S.monthlyClock();
      const rate = monthly && sp < 5 ? TPS[sp] / 4 : TPS[sp];
      tickAcc = Math.min(tickAcc + rate * Math.min(monthly && sp === 1 ? 2 : 0.1, elapsed), 60);
      const t0 = performance.now();
      const budget = sp === 5 ? 70 : 24; // fast-forward trades frame rate for simulation speed
      while (tickAcc >= 1 && UI.ui.speed === sp) { S.step(); tickAcc -= 1; if (performance.now() - t0 > budget || S.ended) { tickAcc = Math.min(tickAcc, 2); break; } }
    } else tickAcc = 0;
    // progressive repaint of base texture when climate / coastlines change
    const ver = W.climVersion + ':' + W.landVersion;
    if (ver !== paintedVer && paintY < 0) { paintY = 0; paintTarget = ver; }
    if (paintY >= 0) {
      const rows = 120;
      for (let k = 0; k < rows && paintY < W.TH; k++, paintY++) W.paintRow(baseImg.data, paintY);
      if (paintY >= W.TH) { bctx.putImageData(baseImg, 0, 0); baseTex.needsUpdate = true; buildMask(); paintedVer = paintTarget; paintY = -1; glDirty = true; }
    }
    // overlay: repainted when the simulation moved (no more often than twice its own cost), at once when a map setting changes,
    // every 15 frames while something on it moves (pulsing war borders, drifting hatching, state borders), otherwise once a second
    if (frameN % 3 === 0) {
      const u = UI.ui, sig = u.layer + '|' + u.ancLin + '|' + u.ancFrame + '|' + u.ancKey + '|' + u.ancKind + '|' + u.traitKey + '|' + u.highlight + '|' + S.trackedId + '|' + S.viewId + '|' + u.exp + '|' + u.labels + '|' + W.climVersion + ':' + W.landVersion;
      const anim = borderAnim || expAnim || (typeof States !== 'undefined' && States.ui && States.ui.started);
      const since = nowT - lastPaintT;
      const destinations = u.layer === 'settlement' ? S.deme(S.trackedId)?.policy.destinations : null;
      if (destinations !== paintedDestinations || sig !== paintSig || u.pvGhost !== paintGhost || (S.t !== lastSimT && since >= Math.min(200, 2 * paintMs)) || (anim && frameN % 15 === 0) || since > 1000) {
        const pt = performance.now();
        paintedDestinations = destinations;
        paintOverlay(); lastSimT = S.t; paintSig = sig; paintGhost = u.pvGhost; glDirty = true;
        const done = performance.now(); paintMs = 0.7 * paintMs + 0.3 * (done - pt); lastPaintT = done;
      }
    }
    if (fly) {
      fly.t = Math.min(1, fly.t + 0.025);
      const e = fly.t * fly.t * (3 - 2 * fly.t);
      const a = fly.from.clone().normalize(), b = fly.to.clone().normalize();
      const len = fly.from.length() + (fly.to.length() - fly.from.length()) * e;
      const q = new THREE.Quaternion().setFromUnitVectors(a, b);
      const qi = new THREE.Quaternion().slerp(q, e);
      camera.position.copy(a.applyQuaternion(qi).multiplyScalar(len));
      if (fly.t >= 1) fly = null;
    }
    { const on = UI.ui.sky !== false; if (SKY.visible !== on) { SKY.visible = on; glDirty = true; } if (on && S.t !== skyT) updateSky(); } // the sky moves once per game tick
    const camMoved = controls.update();
    if (camMoved || glDirty || frameN % 60 === 0) { renderer.render(scene, camera); glDirty = false; } // an unchanged globe is not redrawn
    updateMarkers();
    updatePings();
    if (typeof States !== 'undefined' && States.frame) States.frame(statesProject); /*states:frame*/
    UI.frame();
  }
  loop();
  loadLog.push(['first frame', Math.round(performance.now())]);
})();
