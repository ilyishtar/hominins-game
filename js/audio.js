// Quiet, local-file compatible audio. HTML media keeps long scores out of JS memory.
'use strict';
window.GameAudio = (() => {
  const catalog = window.HomininsAudioCatalog;
  const labels = { menu:'Main menu', deep:'Deep time', ice:'Ice age', neolithic:'Neolithic', famine:'Famine', war:'War', civilisation:'Dawn of civilisation', modern:'Rise of modernity' };
  const defaults = { masterVolume:80, musicVolume:45, effectsVolume:55, audioMuted:false };
  let settings = { ...defaults }, unlocked = false, current = null, preview = null;
  let requested = 'menu', candidate = 'menu', candidateSince = 0, switched = 0, fading = null;
  let generation = 0, retryAfter = 0, lastEffect = 0, lastEffectName = '', lastEvent = 0, lastHover = null;
  const lastTrack = {}, voices = new Set(), failed = new Set();
  const cues = {
    select:{file:'select',gain:.46}, layer:{file:'layer',gain:.28},
    panelOpen:{file:'panel-open',gain:.24,priority:0}, panelClose:{file:'panel-close',gain:.3,priority:0},
    unavailable:{file:'unavailable',gain:.86,gap:350},
    saveSuccess:{file:'save-success',gain:1,priority:2}, saveFailed:{file:'save-failed',gain:.92,priority:4},
    learn:{file:'learn',gain:1,priority:2,noteCount:2,notes:[[0,1]]},
    milestone:{file:'milestone',gain:.66,priority:3,gap:8000,noteCount:2,notes:[[0,1]]},
    extinction:{file:'extinction',gain:.7,priority:4,gap:15000,notes:[[0,.85],[240,.7]]},
    discover:{file:'discover',gain:.57}, warning:{file:'warning',gain:.9},
  };
  const scheduled = new Map(), cueTimes = new Map(), threatened = new Set();
  let semanticAt = -Infinity, semanticPriority = -1, bound = false, lastTracked = null, lastEra = null;
  function later(fn, ms, priority = -1) {
    const id = setTimeout(() => { scheduled.delete(id); fn(); }, ms);
    scheduled.set(id, priority); return id;
  }
  function cancelScheduled(priority = Infinity) {
    for (const [id,p] of scheduled) if (p <= priority) { clearTimeout(id); scheduled.delete(id); }
  }
  const clamp = v => Math.max(0, Math.min(100, Number.isFinite(+v) ? +v : 0));
  const level = kind => settings.audioMuted ? 0 : settings.masterVolume / 100 * settings[kind + 'Volume'] / 100;
  function configure(s) {
    settings = { ...defaults, ...s };
    for (const k of ['masterVolume','musicVolume','effectsVolume']) settings[k] = clamp(settings[k]);
    for (const v of voices) v.volume = level('effects') * (v._gain || 1);
    if (!level('effects')) { cancelScheduled(); for (const v of voices) v.pause(); voices.clear(); }
    if (!level('music')) stopMusic(); else { updateVolumes(); tick(); }
  }
  function updateVolumes() {
    const now = performance.now();
    if (fading) {
      const p = Math.min(1, (now - fading.start) / 4000);
      if (current) current.audio.volume = level('music') * p;
      if (fading.old) fading.old.audio.volume = level('music') * (1 - p);
      if (p >= 1) { dispose(fading.old); fading = null; }
    } else if (current) current.audio.volume = level('music');
  }
  function dispose(item) { if (item) { item.audio.pause(); item.audio.removeAttribute('src'); item.audio.load(); } }
  function stopMusic() { generation++; dispose(current); if (fading) dispose(fading.old); current = fading = null; announce(); }
  function announce() { window.dispatchEvent(new Event('hominins-audio')); }
  // Pure selection: development belongs to the guided people, crises override it.
  function classify(s) {
    if (s.menu) return 'menu';
    if (s.famine >= 0.0012) return 'famine'; // sustained excess mortality of ~6% per 50 years
    if (s.war) return 'war';
    if (s.industry >= 0.15) return 'modern';
    if (s.states >= 0.15 || s.writing >= 0.35) return 'civilisation';
    if (s.agriculture >= 0.15) return 'neolithic';
    return s.glacial >= 0.60 ? 'ice' : 'deep';
  }
  function snapshot() {
    const menu = typeof Menu === 'undefined' || !Menu.inGame || document.getElementById('startScreen')?.classList.contains('show');
    if (menu || typeof Sim === 'undefined') return { menu:true };
    const d = Sim.deme(Sim.trackedId), lv = k => d?.techs?.level(k) || 0;
    let war = !!d?.wars?.some(w => w.until < Sim.t && Sim.deme(w.target)?.alive);
    if (typeof States !== 'undefined' && States.playerId != null) war ||= States.E.wars.some(w => w.a === States.playerId || w.b === States.playerId);
    return { menu:false, famine:d?.famine || 0, war, industry:lv('industry'), states:lv('states'), writing:lv('writing'), agriculture:lv('agriculture'), glacial:Sim.climate?.G || 0 };
  }
  async function startCue(cue) {
    const token = ++generation;
    let tracks = catalog[cue].filter(t => !failed.has(t[1]));
    if (!tracks.length) { retryAfter = performance.now() + 30000; return; }
    if (tracks.length > 1) tracks = tracks.filter(t => t[1] !== lastTrack[cue]);
    const track = tracks[Math.floor(Math.random() * tracks.length)];
    const audio = new Audio('assets/audio/music/' + track[1] + '.mp3');
    audio.preload = 'auto'; audio.volume = 0;
    const item = { audio, cue, track };
    audio.addEventListener('ended', () => { if (current === item) { dispose(current); current = null; tick(); } });
    const fail = () => { failed.add(track[1]); if (current === item) { stopMusic(); retryAfter = performance.now() + 1500; } announce(); };
    audio.addEventListener('error', fail, { once:true });
    let timeout;
    try { await Promise.race([audio.play(), new Promise((_, reject) => { timeout = setTimeout(() => reject(new Error('Audio load timed out')), 15000); })]); }
    catch (err) { dispose(item); if (token === generation) { if (err.name === 'NotAllowedError') unlocked = false; else { failed.add(track[1]); retryAfter = performance.now() + 1500; } announce(); } return; }
    finally { clearTimeout(timeout); }
    if (token !== generation || document.hidden || !level('music')) { dispose(item); return; }
    if (fading) dispose(fading.old);
    const old = current;
    current = item; fading = { old, start:performance.now() };
    lastTrack[cue] = track[1]; switched = performance.now(); announce();
  }
  let pending = false;
  function tick() {
    checkPopulation();
    if (!unlocked || document.hidden || !level('music') || pending) return;
    const now = performance.now(), cue = preview || classify(snapshot());
    if (cue !== candidate) { candidate = cue; candidateSince = now; }
    const immediate = preview || cue === 'menu' || current?.cue === 'menu';
    if (current && current.cue !== cue && !immediate && (now - candidateSince < 12000 || now - switched < 55000)) return;
    requested = cue;
    if (now < retryAfter || current?.cue === cue) return;
    pending = true; startCue(cue).finally(() => { pending = false; });
  }
  function unlock() { unlocked = true; tick(); }
  function effect(name, gain = ({click:.5,hover:.14,back:.42,confirm:1})[name] ?? 1, priority = -1, rate = 1) {
    const now = performance.now();
    if (!unlocked || document.hidden || !level('effects') || (priority < 0 && now - semanticAt < 180) || (priority < 0 && now - lastEffect < 65 && !(lastEffectName === 'hover' && name !== 'hover'))) return;
    if (voices.size >= 4) { const low = [...voices].find(v => v._priority < priority); if (!low) return; low.pause(); voices.delete(low); }
    lastEffect = now; lastEffectName = name;
    const a = new Audio('assets/audio/ui/' + name + '.ogg');
    a._gain = gain; a._priority = priority; a.playbackRate = rate; a.preservesPitch = false;
    a.volume = level('effects') * gain; voices.add(a);
    const release = () => { a.pause(); voices.delete(a); };
    a.addEventListener('ended', release, { once:true }); a.addEventListener('error', release, { once:true });
    a.play().catch(release);
  }
  function cue(name) {
    const c = cues[name], now = performance.now(); if (!c || !unlocked || document.hidden || !level('effects')) return;
    const priority = c.priority ?? 1;
    if (now - (cueTimes.get(name) ?? -Infinity) < (c.gap || 100) || (now - semanticAt < 500 && priority < semanticPriority)) return false;
    cancelScheduled(priority); cueTimes.set(name, now); semanticAt = now; semanticPriority = priority;
    for (const v of voices) if (v._priority < priority) { v.pause(); voices.delete(v); }
    for (const [delay,rate] of c.notes || [[0,1]]) {
      if (!delay) effect(c.file,c.gain,priority,rate);
      else later(() => effect(c.file,c.gain,priority,rate),delay,priority);
    }
    return true;
  }
  function resetContext() { cancelScheduled(); cueTimes.clear(); threatened.clear(); semanticAt = -Infinity; semanticPriority = -1; lastEra = null; lastTracked = typeof Sim !== 'undefined' ? Sim.trackedId : null; }
  function checkPopulation() {
    if (!bound || typeof Sim === 'undefined' || snapshot().menu) return;
    const d = Sim.deme(Sim.trackedId); if (!d?.alive || !Number.isFinite(d.total)) return;
    if (d.total >= 300) threatened.delete(d.id);
    if (d.total > 0 && d.total < 150 && !threatened.has(d.id) && unlocked && !document.hidden && level('effects')) {
      if (cue('extinction')) threatened.add(d.id);
    }
    const s = snapshot(), era = s.industry >= .15 ? 'modern' : s.states >= .15 || s.writing >= .35 ? 'civilisation' : s.agriculture >= .15 ? 'neolithic' : 'deep';
    const rank = {deep:0,neolithic:1,civilisation:2,modern:3};
    if (lastEra && rank[era] > rank[lastEra]) cue('milestone');
    lastEra = era;
  }
  function bind(sim) {
    if (bound) return; bound = true; lastTracked = sim.trackedId;
    sim.on('event', onEvent);
    sim.on('tracked', () => { if (sim.trackedId !== lastTracked) { lastTracked = sim.trackedId; lastEra = null; cue('select'); } });
    sim.on('trackedDied', () => cue('extinction'));
    sim.on('ping', e => { if (e.type === 'milestone' && !snapshot().menu) cue('milestone'); });
    sim.on('loaded', resetContext); sim.on('reset', resetContext);
    if (typeof MutationObserver !== 'undefined') {
      for (const [id,cls,inverted] of [['modal','show',false],['pauseMenu','show',false],['bottom','collapsed',true],['left','mini',true],['legend','col',true]]) {
        const el = document.getElementById(id); if (!el) continue;
        let open = el.classList.contains(cls) !== inverted;
        new MutationObserver(() => { const next = el.classList.contains(cls) !== inverted; if (next !== open) { open = next; cue(next ? 'panelOpen' : 'panelClose'); } }).observe(el,{attributes:true,attributeFilter:['class']});
      }
    }
    let layer = document.getElementById('layer')?.value;
    document.addEventListener('change', e => { if (e.target.id === 'layer' && e.target.value !== layer) { layer = e.target.value; cue('layer'); } });
  }
  function setPreview(cue) { preview = catalog[cue] ? cue : null; retryAfter = 0; tick(); announce(); }
  function status() {
    if (settings.audioMuted || !level('music')) return T('Music muted');
    if (!unlocked) return '';
    if (current) return T(labels[current.cue]) + ': ' + current.track[0] + ' — Kevin MacLeod';
    return failed.size ? T('Some audio files could not be played') : T('Loading music…');
  }
  document.addEventListener('pointerdown', unlock, true);
  document.addEventListener('keydown', e => { if (!e.ctrlKey && !e.metaKey && !e.altKey) unlock(); }, true);
  document.addEventListener('click', e => {
    const b = e.target.closest('button, input[type="checkbox"], select, a[href]');
    if (!b || b.disabled || b.dataset.act === 'audio-test') return;
    if (b.getAttribute('aria-disabled') === 'true') { cue('unavailable'); return; }
    // Let the successful action/DOM change replace this routine click in the same turn.
    later(() => effect(b.dataset.del || b.dataset.act === 'back' ? 'back' : 'click'),0);
  }, true);
  document.addEventListener('pointerdown', e => { if (e.target.closest('button:disabled, [aria-disabled="true"], .cnode.lock, .cnode.avail')) cue('unavailable'); }, true);
  document.addEventListener('pointerover', e => {
    const b = e.target.closest('button');
    if (b && b !== lastHover && !b.disabled) { lastHover = b; effect('hover'); }
  });
  document.addEventListener('focusin', e => { if (e.target.matches('button, select') && e.target !== lastHover) { lastHover = e.target; effect('hover'); } });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { cancelScheduled(); stopMusic(); for (const v of voices) v.pause(); voices.clear(); }
    else tick();
  });
  setInterval(updateVolumes, 50); setInterval(tick, 1000);
  function onEvent(e) {
    if (e.type === 'record' || !e.mine || !e.important || typeof Sim === 'undefined' || !Sim.tick || snapshot().menu || performance.now() - lastEvent < 8000) return;
    lastEvent = performance.now();
    later(() => cue(['disaster','extinction'].includes(e.type) ? 'warning' : 'discover'),0,1);
  }
  return { configure, classify, effect, cueEffect:cue, bind, resetContext, tick, setPreview, status, labels, catalog, onEvent, get preview() { return preview; }, get cue() { return current?.cue || requested; } };
})();
