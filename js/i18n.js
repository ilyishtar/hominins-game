// Localisation. English text is the key: T('{name} domesticate {what}.', { name, what }) looks the template up in the
// active language's dictionary (window.I18N_DICT[lang]) and fills in the placeholders. Missing entries fall back to
// English, so untranslated text never breaks the game. Data tables (traits, skills, genes…) are translated in place
// at start-up with I18n.data(). Language: ?lang=zh in the URL, the in-game switch, or the browser's language.
(function () {
  const DICTS = window.I18N_DICT = window.I18N_DICT || {};
  let lang = 'en';
  try {
    const q = new URLSearchParams(location.search).get('lang');
    lang = q || localStorage.getItem('kin.lang') || ((navigator.language || '').toLowerCase().startsWith('zh') ? 'zh' : 'en');
  } catch (e) {}
  const DOT = lang === 'zh' ? ' · ' : ' - '; // separator between items on one line (window.DOT), for text that is joined in code
  const fill = (s, v) => v ? s.replace(/\{(\w+)\}/g, (m, k) => (v[k] !== undefined && v[k] !== null ? v[k] : m)) : s;
  function T(s, v) {
    if (s === undefined || s === null) return '';
    const d = DICTS[lang];
    let tr = d && Object.prototype.hasOwnProperty.call(d, s) ? d[s] : s;
    if (lang !== 'zh' && tr.indexOf('·') >= 0) tr = tr.replace(/ +· +/g, DOT); // the middle dot between items stays in Chinese; English reads better with a hyphen
    return fill(tr, v);
  }
  // translate selected string fields of a table of records in place (keeps the English in field + '_en')
  function data(table, fields) {
    if (lang === 'en' || !table) return table;
    const each = (rec) => { for (const f of fields) if (typeof rec[f] === 'string') { rec[f + '_en'] = rec[f]; rec[f] = T(rec[f]); } };
    if (Array.isArray(table)) table.forEach(each); else for (const k in table) if (table[k] && typeof table[k] === 'object') each(table[k]);
    return table;
  }
  // number formatting that respects the language (万/亿 in Chinese)
  function num(n) {
    if (lang === 'zh') { if (n >= 1e8) return (n / 1e8).toFixed(n >= 1e9 ? 0 : 1) + '亿'; if (n >= 1e4) return (n / 1e4).toFixed(n >= 1e5 ? 0 : 1) + '万'; return String(Math.round(n)); }
    return null; // callers keep their own English formatting
  }
  // translate the static page in place: text nodes, title/placeholder attributes and <option> text, matched on their
  // trimmed English text; anything without a dictionary entry is left exactly as it is
  function translateStatic(root) {
    const d = DICTS[lang];
    if (lang === 'en' || !d) return;
    const has = s => !!s && Object.prototype.hasOwnProperty.call(d, s);
    root = root || document.body;
    if (!root) return;
    if (root === document.body || root === document.documentElement) { const t = document.title.trim(); if (has(t)) document.title = T(t); }
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), list = [];
    while (tw.nextNode()) list.push(tw.currentNode);
    for (const n of list) {
      const p = n.parentElement; if (p && p.closest('script, style, textarea')) continue;
      const s = n.nodeValue, k = s.trim();
      if (has(k)) n.nodeValue = s.replace(k, () => T(k));
    }
    const els = root.querySelectorAll ? [root, ...root.querySelectorAll('[title], [placeholder], [aria-label]')] : [];
    for (const el of els) for (const a of ['title', 'placeholder', 'aria-label']) {
      const v = el.getAttribute && el.getAttribute(a), k = v && v.trim();
      if (has(k)) el.setAttribute(a, T(k));
    }
  }
  // years-ago in natural Chinese: 180万年前, 4.5万年前, 8000年前 (null in English: callers keep their own format)
  function ago(t) {
    if (lang !== 'zh') return null;
    if (t <= 0) return '现在';
    if (t >= 1e4) { const w = t / 1e4; return (w >= 100 ? Math.round(w) : +w.toFixed(w >= 10 ? 0 : 1)) + '万年前'; }
    return Math.round(t) + '年前';
  }
  function setLang(l) { try { localStorage.setItem('kin.lang', l); } catch (e) {} const u = new URL(location.href); u.searchParams.set('lang', l); location.href = u.toString(); }
  /* Details joined in code. English puts them in brackets after the head, "Iron Age (9 skills, 9 held)", and runs items
     with commas, "a, b, c" (semicolons when an item has a comma of its own); Chinese keeps the middle dot. Empty parts
     (null, undefined, false, '') are dropped, so callers can pass conditional ones inline. Prefer these to DOT. */
  const parts = a => a.flat(Infinity).filter(p => p !== null && p !== undefined && p !== false && p !== '');
  // an item "has a comma" only in its visible text outside brackets: tags and "(a, b)" asides do not count
  const ownComma = x => String(x).replace(/<[^>]*>/g, '').replace(/\([^()]*\)/g, '').includes(', ');
  const commas = p => p.join(p.some(ownComma) ? '; ' : ', ');
  function details(head, ...rest) {
    const p = parts(rest);
    if (!p.length) return head;
    if (head === null || head === undefined || head === '') return seq(p);
    return lang === 'zh' ? [head, ...p].join(' · ') : head + ' (' + commas(p) + ')';
  }
  function seq(...rest) { const p = parts(rest); return lang === 'zh' ? p.join(' · ') : commas(p); }
  window.T = T; window.DOT = DOT; window.DETAILS = details; window.SEQ = seq;
  window.I18n = { T, data, num, ago, details, seq, translateStatic, setLang, get lang() { return lang; }, dicts: DICTS, LANGS: { en: 'English', zh: '简体中文' } };
  document.documentElement.lang = lang === 'zh' ? 'zh-Hans' : 'en';
})();
