// =====================================================================
// Start screen, in-game menu and options.
//
// One menu box is used in two places: on the start screen (beside the
// globe of js/menu-globe.js) and over the paused game (Esc or the Menu
// button). Its views: main, new game, load, save, options.
//
// Loaded early, before the simulation scripts, so the start screen is up
// while the world loads; js/render.js calls Menu.ready() once it is built.
// Settings live in localStorage under 'kin.settings'.
// =====================================================================
'use strict';

window.Menu = (() => {
  const T = window.T || (s => s);
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const isApp = location.protocol === 'app:' || /Electron/i.test(navigator.userAgent);   // the desktop build can close its own window
  // UI, Sim and States are script-level consts (not window properties) and are defined after this file runs
  const has = name => name === 'UI' ? typeof UI !== 'undefined' : name === 'Sim' ? typeof Sim !== 'undefined' : typeof States !== 'undefined';

  // ------------------------------------------------------------------ settings
  const DEF = { masterVolume:80, musicVolume:45, effectsVolume:55, audioMuted:false, textSize: 100, solidPanels: false, reduceMotion: false, autoPause: false, pauseOnBlur: false, autosave: 5, sites: true, impactMarkers: false, settlementMarkers: true, siteWindow: 50000, labels: true, borders: true, sky: true };
  const TEXT_SIZES = [90, 100, 115, 130, 150];
  const AUTOSAVES = [0, 2, 5, 10, 20];
  const SITE_WINDOWS = [0, 10000, 50000, 200000, -1]; // how long after its end a site stays on the globe (-1: always)
  const sysReduce = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const set = (() => {
    let o = {};
    try { o = JSON.parse(localStorage.getItem('kin.settings') || '{}') || {}; } catch (e) {}
    const s = Object.assign({}, DEF, o);
    // carried over from the old top-bar menu, and from the system's own motion setting
    try { if (!('autoPause' in o)) s.autoPause = localStorage.getItem('hominin.autopause') === '1'; } catch (e) {}
    try { if (!('borders' in o)) s.borders = localStorage.getItem('he.stBorders') !== '0'; } catch (e) {}
    // craters are now off unless asked for; every setting is stored together, so an older stored 'on' was only the old default
    if (!o.cratersOptIn) { s.impactMarkers = false; s.cratersOptIn = true; }
    if (!('reduceMotion' in o)) s.reduceMotion = sysReduce();
    if (!TEXT_SIZES.includes(s.textSize)) s.textSize = 100;
    if (!AUTOSAVES.includes(s.autosave)) s.autosave = 5;
    return s;
  })();
  const store = () => { try { localStorage.setItem('kin.settings', JSON.stringify(set)); } catch (e) {} };

  // Text size. The game's style sheets give sizes in px, so once, at start-up, every px font-size in them is rewritten to
  // calc(Npx * var(--ts)); the side panels widen with --pw so longer lines still fit. Rules added later are left as they are.
  let rulesDone = false, rulesBlocked = false;
  function scaleRules() {
    if (rulesDone) return; rulesDone = true;
    const px = v => { const m = /^([\d.]+)px$/.exec(v || ''); return m ? +m[1] : null; };
    const put = (st, prop, val) => st.setProperty(prop, val, st.getPropertyPriority(prop));
    const walk = rules => {
      for (const r of rules) {
        if (r.cssRules && r.cssRules.length) walk(r.cssRules);
        const st = r.style; if (!st) continue;
        const f = px(st.fontSize); if (f !== null) put(st, 'font-size', `calc(${f}px * var(--ts, 1))`);
        const sel = r.selectorText || '';
        if (sel === '#left' || sel === '#right') { const w = px(st.width); if (w !== null) put(st, 'width', `calc(${w}px * var(--pw, 1))`); }
        if (sel === '#legend') { const l = px(st.left); if (l !== null && l > 100) put(st, 'left', `calc(${l}px + 352px * (var(--pw, 1) - 1))`); }   // sits beside the left panel
      }
    };
    for (const sh of document.styleSheets) { try { walk(sh.cssRules); } catch (e) { rulesBlocked = true; } }
  }

  function apply() {
    const R = document.documentElement, ts = set.textSize / 100;
    scaleRules();
    R.style.setProperty('--ts', ts); R.style.setProperty('--pw', 1 + (ts - 1) * .55);
    R.classList.toggle('ts-fallback', rulesBlocked && ts !== 1);
    R.classList.toggle('solid-panels', !!set.solidPanels);
    R.classList.toggle('reduce-motion', !!set.reduceMotion);
    if (has('UI') && UI.ui) { UI.ui.autoPause = !!set.autoPause; UI.ui.sites = !!set.sites; UI.ui.impactMarkers = set.impactMarkers; UI.ui.settlementMarkers = set.settlementMarkers; UI.ui.siteWindow = set.siteWindow === undefined ? 50000 : set.siteWindow; UI.ui.labels = !!set.labels; UI.ui.sky = set.sky !== false; }
    if (has('States') && States.ui && States.ui.borders !== !!set.borders) {
      States.ui.borders = !!set.borders;
      try { localStorage.setItem('he.stBorders', set.borders ? '1' : '0'); } catch (e) {}
      if (ready) UI.legend();
    }
    MenuGlobe.setReduced(!!set.reduceMotion);
    if (window.GameAudio) window.GameAudio?.configure(set);
    window.dispatchEvent(new Event('resize'));   // the charts and both globes measure again
  }

  // ------------------------------------------------------------------ state
  let ready = false;        // the world is built (Menu.ready was called)
  let inGame = false;       // a game has been started or loaded in this session
  let where = 'start';      // which menu is up: 'start', 'pause' or null
  let view = 'main';        // main | new | load | save | options
  let was = 0;              // game speed before the in-game menu paused it
  let metas = {};           // save slot → { when, t, who, pop }
  let note = '', noteErr = false, noteTimer = 0;
  let load = { text: T('Loading…'), frac: 0, failed: '' };
  let lastAuto = Date.now(), lastAutoTick = 0;   // autosave: wall-clock time and simulation step of the last one
  let queued = null;        // a start chosen from New Game before the world was ready
  const box = () => where === 'start' ? $('ssMenu') : where === 'pause' ? $('pmMenu') : null;

  const fmtPop = p => (window.I18n && I18n.num(p)) || (p >= 1e9 ? (p / 1e9).toFixed(1) + 'B' : p >= 1e6 ? (p / 1e6).toFixed(1) + 'M' : p >= 1e4 ? Math.round(p / 1e3) + 'k' : String(Math.round(p)));
  const fmtDate = (t, monthly) => has('UI') ? UI.fmtDate(t, monthly) : '';
  const slotName = k => k === 'auto' ? T('Autosave') : T('Slot {n}', { n: k });
  const latest = () => has('UI') ? UI.saveSlots.filter(k => metas[k]).sort((a, b) => metas[b].when - metas[a].when)[0] : undefined;
  async function refreshSaves() {
    if (!has('UI')) return;
    const next = await UI.saveMetas();
    if (JSON.stringify(next) === JSON.stringify(metas)) return;
    metas = next;
    if (box() && view !== 'options') render();
  }
  function say(text, err) { note = text; noteErr = !!err; clearTimeout(noteTimer); const el = box() && box().querySelector('.knote'); if (el) { el.textContent = text; el.classList.toggle('err', noteErr); } if (text && !err) noteTimer = setTimeout(() => say(''), 3500); }

  // ------------------------------------------------------------------ views
  const mi = (id, label, o = {}) => `<li${o.sep ? ' class="sep"' : ''}><button type="button" class="mi${o.pri ? ' pri' : ''}" data-act="${id}"${o.dis ? ' disabled' : ''}><span class="ml">${esc(label)}</span><kbd>↵</kbd>${o.sub ? `<span class="ms">${o.sub}</span>` : ''}</button></li>`;

  function mainView() {
    const out = [];
    if (where === 'start') {
      const k = latest(), m = k && metas[k], cur = inGame && has('Sim') ? Sim.deme(Sim.trackedId) : null;
      const sub = inGame ? esc(SEQ(cur && cur.name, fmtDate(Sim.t))) : m ? esc(SEQ(m.who, fmtDate(m.t, !!m.monthly))) : esc(T('No saved game yet'));
      out.push(mi('continue', T('Continue'), { sub, pri: true, dis: !ready || (!inGame && !m) }));
      out.push(mi('new', T('New Game')));   // usable while the world loads: a start picked then begins once it is ready
      out.push(mi('load', T('Load'), { dis: !ready || !latest() }));
      out.push(mi('options', T('Options')));
      if (isApp) out.push(mi('quit', T('Quit'), { sep: true }));
    } else {
      out.push(mi('resume', T('Resume'), { pri: true }));
      out.push(mi('save', T('Save Game')));
      out.push(mi('load', T('Load Game'), { dis: !latest() }));
      out.push(mi('options', T('Options')));
      out.push(mi('help', T('Controls')));
      out.push(mi('new', T('New Game'), { sep: true }));
      out.push(mi('exit', T('Exit to Main Menu')));
      if (isApp) out.push(mi('quit', T('Quit')));
    }
    return `<ul class="klist">${out.join('')}</ul>`;
  }

  // the three starts; their descriptions are the ones the old start dialog used
  const STARTS = [
    ['2ma', '<b>2 Ma</b> — early Homo erectus and the smaller-brained H. habilis in East Africa, beside the big-jawed, plant-eating robust australopiths (Paranthropus). Take the first steps out of Africa, or keep the old ways alive.'],
    ['1ma', '<b>1 Ma</b> — Homo erectus from southern Africa to Java. Pick one branch of a species spread across the Old World.'],
    ['400ka', '<b>400 ka</b> — Neanderthals, Denisovans, stem sapiens, the last erectus, hobbits and H. naledi. A crowded world: who will still be here at the end?'],
    ['1ce', "<b>1 CE</b> — Augustus's Rome, Han China and Parthia between them, and the Silk Road joining them. Lead a people of the classical world, or one of those beyond it."],
    ['1950', '<b>1950</b> — the Cold War begins, colonial empires still span Africa and Asia, and Korea goes to war. Lead a people into the nuclear age.'],
  ];
  // game modes for the next new game (Sim.mode; see paceMul in sim.js), two independent switches, both off by default
  const mode = { guided: false, thunderdome: false, manyKinds: false, flyers: false, parity: false, factsOnly: false, endDate: '2026' };
  const END_DATES = [['2026', '2026'], ['2100', '2100'], ['none', 'Never']]; // when the game ends: the present day, 2100 (a projection), or never
  const MODES = [
    ['guided', 'Guided from Above', 'Easier: the people you guide earn evolution and tradition points twice as fast.'],
    ['thunderdome', 'Thunderdome', 'A harsher world for every people, yours included: tempers run hotter, wars break out more readily and peoples split apart more often.'],
  ];
  function newView() {
    const choice = (key,label,description) => '<label class="orow"><span>'+esc(T(label))+'</span><span class="od">'+esc(T(description))+'</span><span class="oc"><input type="checkbox" class="ksw kmode" data-mode="'+key+'" '+(mode[key]?'checked':'')+'></span></label>';
    const kinds=choice('manyKinds','Many Kinds','At 2 Ma, 1 Ma or 400 ka, guide a hominin or one of fifteen other kinds on land and at sea.') + (mode.manyKinds ? choice('flyers','Birds and bats','Add ravens, New Caledonian crows, parrots, vampire bats and flying foxes. Small and winged, they cross seas and live far more densely than the other kinds.')+choice('parity','Cognitive parity','All peoples begin with the same cognitive capacity and language.')+choice('factsOnly','Chronicle facts only','Use brief factual entries for coercion and revolt.') : '');
    return STARTS.filter(([id]) => !["1ce","1950"].includes(id)).map(([id, d]) => `<button type="button" class="kstart mi2" data-scn="${id}">${T(d).replace(/<\/b>\s*[—–-]+\s*/, '</b>')}</button>`).join('')   /* the date becomes a heading, so the dash after it goes */
      + `<div class="kopt">${MODES.map(([k, n, d]) => `<label class="orow"><span>${esc(T(n))}</span><span class="od">${esc(T(d))}</span><span class="oc"><input type="checkbox" class="ksw kmode" data-mode="${k}"${mode[k] ? ' checked' : ''}></span></label>`).join('')}</div>`
      + `<div class="kopt"><label class="orow"><span>${esc(T('Game ends'))}</span><span class="od">${esc(T('At the present day (2026), in 2100, or never. Past 2026 the world runs on as a projection.'))}</span><span class="oc"><span class="seg">${END_DATES.map(([v, l]) => `<button type="button" data-end="${v}" class="${mode.endDate === v ? 'on' : ''}">${esc(T(l))}</button>`).join('')}</span></span></label></div>`
      + (inGame ? `<div class="ksmall">${esc(T('The game in progress is autosaved first.'))}</div>` : '');
  }

  function slotsView(saving) {
    const row = k => {
      const m = metas[k];
      const info = m ? esc(T('{date}; {who}; {pop} hominins; saved {when}', { date: fmtDate(m.t, !!m.monthly), who: m.who, pop: fmtPop(m.pop), when: new Date(m.when).toLocaleString() })) : esc(T('empty'));
      const main = saving ? (k === 'auto' ? '<span></span>' : `<button type="button" class="pri" data-save="${k}">${esc(T('Save here'))}</button>`)
        : `<button type="button" class="pri" data-load="${k}"${m ? '' : ' disabled'}>${esc(T('Load'))}</button>`;
      const del = !saving && m && k !== 'auto' ? `<button type="button" class="del" data-del="${k}">${esc(T('Delete'))}</button>` : '<span></span>';
      return `<div class="kslot"><div><b>${esc(slotName(k))}</b><div class="sm">${info}</div></div>${del}${main}</div>`;
    };
    return UI.saveSlots.map(row).join('') + `<div class="ksmall">${esc(set.autosave ? T('The game autosaves every {n} minutes while it runs.', { n: set.autosave }) : T('Autosave is off (Options).'))}</div>`;
  }

  function optionsView() {
    const volume = (k, label) => `<label class="orow"><span>${esc(T(label))}</span><span class="oc audio-volume"><input type="range" min="0" max="100" step="1" data-volume="${k}" aria-label="${esc(T(label))}" value="${set[k]}"><output>${set[k]}%</output></span></label>`;
    const sw = (k, label) => `<label class="orow"><span>${esc(label)}</span><span class="oc"><input type="checkbox" class="ksw" data-set="${k}"${set[k] ? ' checked' : ''}></span></label>`;
    const seg = (k, opts) => `<span class="seg">${opts.map(([v, l, cls]) => `<button type="button" data-set="${k}" data-val="${v}" class="${set[k] === v ? 'on' : ''}${cls ? ' ' + cls : ''}">${esc(l)}</button>`).join('')}</span>`;
    const langs = window.I18n ? Object.entries(I18n.LANGS) : [];
    return `<div class="kopt">
      <h3>${esc(T('Audio'))}</h3>
      ${sw('audioMuted', T('Mute all audio'))}
      ${volume('masterVolume', 'Master volume')}${volume('musicVolume', 'Music volume')}${volume('effectsVolume', 'UI sound volume')}
      <p class="ksmall" id="audioStatus" role="status">${esc(window.GameAudio ? window.GameAudio?.status() : '')}</p>
      <label class="orow"><span>${esc(T('Soundtrack'))}</span><span class="oc"><select data-act="audio-preview" aria-label="${esc(T('Soundtrack'))}"><option value="">${esc(T('Automatic'))}</option>${window.GameAudio ? Object.entries(GameAudio.labels).map(([k,v]) => `<option value="${k}"${GameAudio.preview === k ? ' selected' : ''}>${esc(T(v))}</option>`).join('') : ''}</select></span></label>
      <div class="ksmall"><button type="button" data-act="audio-test">${esc(T('Test UI sound'))}</button></div>
      <details class="ksmall audio-credits"><summary>${esc(T('Music and sound credits'))}</summary><p>Music: Kevin MacLeod (<a href="https://incompetech.com/" target="_blank" rel="noopener">incompetech.com</a>). Licensed under <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">Creative Commons: By Attribution 4.0</a>. Recordings re-encoded at a lower bitrate; filenames changed.</p>${window.GameAudio ? Object.entries(GameAudio.catalog).map(([cue,tracks]) => `<p><b>${esc(T(GameAudio.labels[cue]))}</b>: ${tracks.map(([title,id])=>`<a href="https://incompetech.com/music/royalty-free/index.html?isrc=${id}" target="_blank" rel="noopener">${esc(title)}</a>`).join(', ')}</p>`).join('') : ''}<p>Interface Sounds by <a href="https://kenney.nl/assets/interface-sounds" target="_blank" rel="noopener">Kenney</a> — <a href="https://creativecommons.org/publicdomain/zero/1.0/" target="_blank" rel="noopener">CC0</a>. The earlier extinction cue uses Interface Sounds. The selected natural interface palette uses <a href="https://kenney.nl/assets/impact-sounds" target="_blank" rel="noopener">Kenney Impact Sounds</a> wood, plank, grass and damped impacts; milestone uses <a href="https://opengameart.org/content/kalimba-two-notes" target="_blank" rel="noopener">Kalimba Two-Notes by railkill</a>. Discovery uses <a href="https://bigsoundbank.com/gong-strong-1-s1483.html" target="_blank" rel="noopener">Gong, strong #1 by Joseph SARDIN / BigSoundBank</a>. All CC0. Natural cues are combined or converted to Ogg Vorbis at original pitch.</p><p>1950 population data: United Nations, DESA, World Population Prospects 2024, <a href="https://creativecommons.org/licenses/by/3.0/igo/" target="_blank" rel="noopener">CC BY 3.0 IGO</a>.</p></details>
      <h3>${esc(T('Display'))}</h3>
      <div class="orow"><span>${esc(T('Text size'))}</span>
        <span class="oc">${seg('textSize', TEXT_SIZES.map(v => [v, v + '%']))}</span></div>
      ${sw('solidPanels', T('Solid panels'))}
      ${sw('reduceMotion', T('Reduce motion'))}
      <div class="orow"><span>${esc(T('Full screen'))}</span>
        <span class="oc"><button type="button" data-act="fullscreen">${esc(document.fullscreenElement ? T('Leave full screen') : T('Enter full screen'))}</button></span></div>
      ${langs.length ? `<div class="orow"><span>Language / 语言</span>
        <span class="oc"><select data-act="lang">${langs.map(([k, v]) => `<option value="${k}"${k === I18n.lang ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select></span></div>` : ''}
      <h3>${esc(T('Game'))}</h3>
      <div class="orow"><span>${esc(T('Autosave'))}</span>
        <span class="oc">${seg('autosave', AUTOSAVES.map(v => [v, v ? T('{n} min', { n: v }) : T('Off')]))}</span></div>
      ${sw('autoPause', T('Pause on my events'))}
      ${sw('pauseOnBlur', T('Pause in the background'))}
      <h3>${esc(T('Map'))}</h3>
      ${sw('sites', T('Real archaeological sites'))}
      <div class="orow"><span>${esc(T('Site time window'))}</span>
        <span class="oc">${seg('siteWindow', SITE_WINDOWS.map(v => [v, v < 0 ? T('Always') : v ? T('{n} kyr', { n: v / 1000 }) : T('In use')]))}</span></div>
      ${sw('impactMarkers', T('Impact craters'))}
      ${sw('settlementMarkers', T('Towns and monuments'))}
      ${sw('labels', T('Population labels'))}
      ${sw('sky', T('Moon and planets'))}
      ${sw('borders', T('State borders on all maps'))}
      <button type="button" class="kreset" data-act="reset">${esc(T('Reset to defaults'))}</button>
    </div>`;
  }

  const TITLES = { new: 'New Game', load: 'Load', save: 'Save Game', options: 'Options' };
  function render() {
    const el = box(); if (!el) return;
    const sc = el.querySelector('.kbody'), top = sc ? sc.scrollTop : 0, sameView = el.dataset.view === view;
    let head;
    if (view !== 'main') head = `<div class="khead2"><button type="button" class="kback" data-act="back">‹ ${esc(T('Back'))}</button><h2>${esc(T(TITLES[view]))}</h2></div>`;
    else if (where === 'start') head = `<header class="khead"><img class="klogo" src="assets/icons/ui/ui-logo.png" alt=""><div><h1>${esc(T('HOMININS'))}</h1></div></header>`;
    else { const d = has('Sim') ? Sim.deme(Sim.trackedId) : null; head = `<header class="khead"><div><h1 class="kplain">${esc(T('Paused'))}</h1><p>${esc(SEQ(d && d.name, fmtDate(Sim.t)))}</p></div></header>`; }
    const body = view === 'main' ? mainView() : view === 'new' ? newView() : view === 'load' ? slotsView(false) : view === 'save' ? slotsView(true) : optionsView();
    const foot = where === 'start'   // the footer only carries the loading bar; once loaded it stays as a blank, so the entries do not move
      ? `<footer class="kfoot${ready ? ' done' : ''}"><div class="kload"><div class="kbar"><i style="width:${load.frac}%"></i></div><span class="kloadmsg">${esc(load.text)}</span></div></footer>` : '';
    // the language switch on the start screen names each language in itself, for a player who landed in the wrong one
    const lang = where === 'start' && view === 'main' && window.I18n ? `<div class="klang" role="group" aria-label="Language / 语言">${Object.entries(I18n.LANGS).map(([k, v]) => `<button type="button" data-lang="${k}" lang="${k}" aria-pressed="${k === I18n.lang}">${esc(v)}</button>`).join('')}</div>` : '';
    el.classList.toggle('wide', view === 'options' || view === 'new' || view === 'load' || view === 'save');
    el.dataset.view = view;
    el.innerHTML = head + `<div class="kbody">${body}</div><div class="knote${noteErr ? ' err' : ''}">${load.failed && where === 'start' ? load.failed : esc(note)}</div>${lang}${foot}`;
    if (sameView) el.querySelector('.kbody').scrollTop = top;
    wire(el);
  }

  // entries the arrow keys move between
  const entries = el => [...el.querySelectorAll('.mi:not(:disabled), .mi2')];
  function select(el, b, focus) { entries(el).forEach(x => x.classList.toggle('on', x === b)); if (focus && b) b.focus({ preventScroll: true }); }
  function wire(el) {
    const list = entries(el);
    list.forEach(b => { b.addEventListener('pointerenter', () => select(el, b)); b.addEventListener('focus', () => select(el, b)); });
    if (list.length && (view === 'main' || view === 'new')) select(el, list[0], where === 'pause' || document.activeElement === document.body || el.contains(document.activeElement));
  }

  // ------------------------------------------------------------------ actions
  function closePause(resume) { window.GameAudio?.setPreview(null); $('pauseMenu').classList.remove('show'); where = null; if (resume && was) UI.setSpeed(was); }
  function hideStart(now) {
    window.GameAudio?.setPreview(null);
    const ss = $('startScreen'); where = null;
    if (now) { ss.classList.remove('show', 'out'); MenuGlobe.stop(); return; }
    ss.classList.add('out');
    setTimeout(() => { if (where !== 'start') { ss.classList.remove('show'); MenuGlobe.stop(); } ss.classList.remove('out'); }, 500);
  }
  function showStart() { where = 'start'; view = 'main'; note = ''; $('startScreen').classList.remove('out'); $('startScreen').classList.add('show'); MenuGlobe.start(); render(); refreshSaves(); }
  function enterGame() { inGame = true; lastAuto = Date.now(); lastAutoTick = Sim.tick; if (where === 'pause') closePause(false); else if (where === 'start') hideStart(); }

  async function loadSlot(k) {
    let ok = false;
    try { ok = await UI.loadFrom(k); } catch (e) { ok = false; }
    if (!ok) { window.GameAudio?.cueEffect('unavailable'); say(T('That save could not be loaded.'), true); return; }
    window.GameAudio?.effect('confirm');
    enterGame();
  }
  async function startNew(scn) {
    if (!ready) { queued = scn; note = T('Starting as soon as the world has loaded…'); noteErr = false; clearTimeout(noteTimer); render(); return; }
    if (inGame && !Sim.ended) await UI.saveTo('auto', true);
    UI.restart(scn, { ...mode });   // the new game is paused, so setting the modes after its start is in time
    enterGame();
  }
  async function act(a, b) {
    if (a === 'audio-test') { window.GameAudio?.effect('discover'); return; }
    if (a === 'back') { window.GameAudio?.cueEffect('panelClose'); window.GameAudio?.setPreview(null); view = 'main'; note = ''; render(); }
    else if (a === 'new' || a === 'options' || a === 'save' || a === 'load') { if (view !== a) window.GameAudio?.cueEffect('panelOpen'); view = a; note = ''; render(); if (a !== 'options' && a !== 'new') refreshSaves(); }
    else if (a === 'continue') { if (inGame) { hideStart(); if (was) UI.setSpeed(was); } else { const k = latest(); if (k) await loadSlot(k); } }
    else if (a === 'resume') closePause(true);
    else if (a === 'help') { closePause(true); UI.helpModal(); }
    else if (a === 'exit') { if (!Sim.ended) await UI.saveTo('auto', true); $('pauseMenu').classList.remove('show'); showStart(); }
    else if (a === 'quit') { if (inGame && has('Sim') && !Sim.ended) await UI.saveTo('auto', true); window.close(); }
    else if (a === 'fullscreen') { try { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen(); } catch (e) { say(T('Full screen is not available here.'), true); } render(); }
    else if (a === 'reset') { Object.assign(set, DEF, { reduceMotion: sysReduce() }); store(); apply(); render(); }
  }
  async function setLang(l) {
    if (!window.I18n || l === I18n.lang) return;
    if (inGame && has('Sim') && !Sim.ended) { await UI.saveTo('auto', true); try { sessionStorage.setItem('kin.resume', '1'); } catch (e) {} }
    I18n.setLang(l);
  }

  function onClick(e) {
    const el = box(); if (!el) return;
    if (e.target === $('pauseMenu')) { if (view === 'main') closePause(true); return; }   // a click outside the box resumes
    const b = e.target.closest('button, input.ksw'); if (!b || !el.contains(b)) return;
    if (b.dataset.lang) { setLang(b.dataset.lang); return; }
    if (b.dataset.act && b.tagName === 'BUTTON') act(b.dataset.act, b);
    else if (b.dataset.scn) startNew(b.dataset.scn);
    else if (b.dataset.end) { mode.endDate = b.dataset.end; render(); }
    else if (b.dataset.load) loadSlot(b.dataset.load);
    else if (b.dataset.save) UI.saveTo(b.dataset.save, true).then(async ok => { if (!ok) { say(T('Save failed.'), true); return; } await refreshSaves(); say(T('Saved to {slot}.', { slot: slotName(b.dataset.save) })); });
    else if (b.dataset.del) { if (!b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = T('Delete?'); } else UI.deleteSave(b.dataset.del).then(refreshSaves); }
    else if (b.dataset.set && b.tagName === 'BUTTON') { set[b.dataset.set] = +b.dataset.val; store(); apply(); render(); if (b.dataset.set === 'autosave') lastAuto = Date.now(); }
  }
  function onChange(e) {
    const t = e.target, el = box(); if (!el || !el.contains(t)) return;
    if (t.matches('input.kmode')) { mode[t.dataset.mode] = t.checked; if(t.dataset.mode==='manyKinds') render(); }
    else if (t.matches('input.ksw')) { set[t.dataset.set] = t.checked; store(); apply(); }
    else if (t.matches('select[data-act="lang"]')) setLang(t.value);
    else if (t.matches('select[data-act="audio-preview"]')) window.GameAudio?.setPreview(t.value);
  }

  // Keys. While a menu is up nothing reaches the game's own shortcuts. In the game, Esc opens the menu unless the game has
  // something of its own to close first (a dialog, the reach map, a people being inspected).
  function onKey(e) {
    const el = box();
    if (!el) {
      if (e.code !== 'Escape' || !ready || e.ctrlKey || e.metaKey || e.altKey) return;
      if ($('modal').classList.contains('show') || (has('UI') && UI.ui.exp) || (has('Sim') && Sim.viewId != null)) return;
      e.stopPropagation(); open('main');
      return;
    }
    e.stopPropagation();
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const list = entries(el), i = list.findIndex(x => x.classList.contains('on'));
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!list.length || /^(SELECT|INPUT)$/.test(e.target.tagName)) return;
      select(el, list[(i + (e.key === 'ArrowDown' ? 1 : list.length - 1) + list.length) % list.length] || list[0], true); e.preventDefault();
    } else if (e.key === 'Enter') {
      if (i >= 0 && !el.contains(document.activeElement)) { list[i].click(); e.preventDefault(); }
    } else if (e.key === 'Escape') {
      if (view !== 'main') act('back'); else if (where === 'pause') closePause(true);
      e.preventDefault();
    }
  }

  // open the in-game menu at a view ('main', 'save', 'load', 'options')
  function open(v) {
    if (!ready || where === 'start') return;
    if (where !== 'pause') { was = UI.ui.speed; UI.setSpeed(0); }
    where = 'pause'; view = v || 'main'; note = '';
    $('pauseMenu').classList.add('show');
    render(); refreshSaves();
  }

  // ------------------------------------------------------------------ start-up
  function watchLoading() {
    const msg = $('loadMsg'), bar = $('loadBar'); if (!msg || !bar) return;
    const upd = () => {
      load.text = msg.textContent; load.frac = parseFloat(bar.style.width) || 0;
      if (msg.querySelector('code')) { load.failed = msg.innerHTML; if (where === 'start') render(); return; }   // the engine could not be loaded: show why
      const el = $('ssMenu'), b = el && el.querySelector('.kbar i'), m = el && el.querySelector('.kloadmsg');
      if (b) b.style.width = load.frac + '%'; if (m) m.textContent = load.text;
    };
    new MutationObserver(upd).observe($('loading'), { subtree: true, childList: true, characterData: true, attributes: true });
  }

  function build() {
    const ss = $('startScreen'), pm = $('pauseMenu'); if (!ss || !pm) return;
    ss.innerHTML = '<nav class="kmenu" id="ssMenu" aria-label="' + esc(T('Main menu')) + '"></nav>';
    pm.innerHTML = '<nav class="kmenu" id="pmMenu" aria-label="' + esc(T('Game menu')) + '"></nav>';
    for (const root of [ss, pm]) { root.addEventListener('click', onClick); root.addEventListener('change', onChange); root.addEventListener('input', e => {
      const t = e.target; if (!t.dataset.volume) return;
      set[t.dataset.volume] = +t.value; store(); window.GameAudio?.configure(set);
      t.nextElementSibling.textContent = t.value + '%';
    }); }
    window.addEventListener('hominins-audio', () => { const s = $('audioStatus'); if (s) s.textContent = window.GameAudio?.status(); });
    document.addEventListener('keydown', onKey, true);
    apply();
    MenuGlobe.mount(ss, { left: () => { const r = $('ssMenu').getBoundingClientRect(); return r.right; }, ts: () => set.textSize / 100 });
    MenuGlobe.setReduced(!!set.reduceMotion);
    ss.classList.add('show');
    render();
    MenuGlobe.start();
    watchLoading();
    const mb = $('menuBtn'); if (mb) { mb.textContent = T('Menu'); mb.title = T('Menu: save, load, options (Esc)'); mb.addEventListener('click', () => open('main')); }
    document.addEventListener('fullscreenchange', () => { if (box() && view === 'options') render(); });
    // pause when the window goes to the background, if asked to
    const away = () => { if (set.pauseOnBlur && ready && inGame && !where && UI.ui.speed) UI.setSpeed(0); };
    window.addEventListener('blur', away); document.addEventListener('visibilitychange', () => { if (document.hidden) away(); });
    // autosave while the game runs: every few minutes, and sooner when a lot of simulated time has gone by (a long
    // fast-forward), so a crashed or closed tab loses little of the run. Also when the tab goes to the background.
    const AUTO_STEPS = 400;   // simulation steps (~100 kyr early on, ~4–20 kyr in the Holocene) that bring an autosave forward
    const autosave = () => { lastAuto = Date.now(); lastAutoTick = Sim.tick; UI.saveTo('auto', true); };
    const canAuto = () => ready && inGame && set.autosave && !where && !Sim.ended;
    setInterval(() => {
      if (!canAuto() || Sim.tick === lastAutoTick) return;
      const since = Date.now() - lastAuto;
      if ((UI.ui.speed && since >= set.autosave * 60000) || (Sim.tick - lastAutoTick >= AUTO_STEPS && since >= 45000)) autosave();
    }, 15000);
    document.addEventListener('visibilitychange', () => { if (document.hidden && canAuto() && Sim.tick !== lastAutoTick && Date.now() - lastAuto >= 20000) autosave(); });
  }

  // called by js/render.js when the world is built and the first frame is about to draw
  async function ready_() {
    ready = true;
    UI.setSpeed(0);
    apply();
    metas = await UI.saveMetas();
    let resume = false;
    try { resume = sessionStorage.getItem('kin.resume') === '1'; sessionStorage.removeItem('kin.resume'); } catch (e) {}
    if (resume && metas.auto) { let ok = false; try { ok = await UI.loadFrom('auto'); } catch (e) {} if (ok) { inGame = true; lastAuto = Date.now(); lastAutoTick = Sim.tick; hideStart(true); return; } }   // back from a language change
    if (queued && where === 'start') { const q = queued; queued = null; note = ''; startNew(q); return; }   // New Game was chosen while loading
    if (where === 'start') render();
  }

  build();   // the elements it needs are above the scripts in index.html, so the start screen is up before the game's own scripts run
  document.addEventListener('DOMContentLoaded', () => { refreshSaves(); });   // the save list does not need the world

  return { ready: ready_, open, settings: set, get inGame() { return inGame; } };
})();
