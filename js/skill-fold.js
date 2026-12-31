// =====================================================================
// Skill tree: eras fold away once a people is clearly past them.
// The skill tree (ui.js renderTree) lays skills out in eras (tiers). For a farming, writing or industrial people the early eras
// are history; each folds into one header row, and opens again on its own when the people falls back (state collapse, a
// dark age).
//
// "Past an era" k: the people holds most skills (≥ ENTER.share of them) in at least LATER later eras: two for the Stone Age
// eras (before the era that holds agriculture), three for any later era, so an industrial people keeps the eras it lives in.
// A Stone Age era is also past once the people has agriculture and writing or city-states. It has to hold for SUSTAIN years
// before the era folds; it stays folded until the people falls below the lower STAY thresholds (hysteresis, so it never
// flickers). The first look at a people folds at once, so a 1 CE or 1950 start opens folded and an early start (2 Ma, 1 Ma,
// 400 ka) shows everything.
// The record lives on the people (d.eraFold), so saves keep its timers; eras are named by id, not position, so a record
// outlives new skills that reshuffle the tiers. Pure logic, no DOM: ui.js draws the rows and keeps the player's own choices.
// lostKnowledge lists what a people has lost or left behind, for the same tree.
// =====================================================================
'use strict';

const SkillFold = (() => {
  const ENTER = { share: 0.6, lv: 0.5 }, STAY = { share: 0.4, lv: 0.3 }, SUSTAIN = 100, LATER = { stone: 2, later: 3 };
  // era ids in tier order, matching ui.js ERAS (the labels); tiers past the end share the last id
  const ERA_IDS = ['foundations', 'msa', 'upperpal', 'latepal', 'neolithic', 'bronze', 'iron', 'states', 'earlymodern', 'industrial', 'modern', 'acceleration', 'information', 'future'];
  const eraId = k => ERA_IDS[Math.min(ERA_IDS.length - 1, k)];

  // the skill tree's eras: a skill sits at its own `tier` or one below its deepest prerequisite (domesticates aside)
  let cache = null, cacheKey = null;
  function tiers(S) {
    if (cache && cacheKey === S.TECHS) return cache;
    const pre = S.TECH_PRE || {}, any = S.TECH_PRE_ANY || {}, memo = {};
    const depth = id => { if (memo[id] !== undefined) return memo[id]; memo[id] = 0; const Tc = S.TECH[id]; if (Tc && Tc.tier !== undefined) return memo[id] = Tc.tier; const ps = (pre[id] || []).concat(any[id] || []).filter(p => S.TECH[p] && !S.TECH[p].dom); return memo[id] = ps.length ? 1 + Math.max(...ps.map(depth)) : 0; };
    const out = [];
    for (const Tc of S.TECHS) { if (Tc.dom) continue; const k = depth(Tc.id); (out[k] = out[k] || []).push(Tc); }
    cacheKey = S.TECHS;
    return cache = out.filter(Boolean);
  }
  // eras before the one that holds agriculture are the Stone Age
  function stoneAge(S) { const t = tiers(S), i = t.findIndex(r => r.some(Tc => Tc.id === 'agriculture')); return i > 0 ? i : 0; }
  // share of each era's skills the people holds (level ≥ 0.5)
  function shares(d, S) { return tiers(S).map(r => r.reduce((a, Tc) => a + (d.techs.level(Tc.id) >= 0.5 ? 1 : 0), 0) / Math.max(1, r.length)); }
  function civ(d, lv) { const L = id => d.techs.level(id); return L('agriculture') >= lv && Math.max(L('writing'), L('states')) >= lv; }
  // is the people past era k? th: ENTER to fold, STAY to remain folded
  function past(k, sh, stone, civOk, th) {
    if (stone && civOk) return true;
    let n = 0; for (let j = k + 1; j < sh.length; j++) if (sh[j] >= th.share) n++;
    return n >= (stone ? LATER.stone : LATER.later);
  }
  /* One reading for people d at time S.t, from its last record (d.eraFold, absent at first): the eras folded (ids) and when
     each first qualified. Returns a new record (never edits the old one, which a split may share with a daughter people) and the
     eras that just unfolded, for a notice. Time counts down. */
  function assess(d, S, old) {
    const first = !old || !Array.isArray(old.fold), now = S.t, n = stoneAge(S), T = tiers(S);
    const rec = Object.assign({}, first ? {} : old, { fold: [], since: first ? {} : Object.assign({}, old.since), t: now });
    const sh = shares(d, S), civIn = civ(d, ENTER.lv), civStay = civ(d, STAY.lv), was = new Set(first ? [] : old.fold), fold = new Set(), opened = [];
    for (let k = 0; k < T.length; k++) {
      const id = eraId(k), stone = k < n;
      if (was.has(id)) {
        if (past(k, sh, stone, civStay, STAY)) fold.add(id); else { delete rec.since[id]; opened.push(id); }
      } else if (past(k, sh, stone, civIn, ENTER)) {
        if (rec.since[id] === undefined) rec.since[id] = now;
        if (first || rec.since[id] - now >= SUSTAIN) fold.add(id);
      } else delete rec.since[id];
    }
    rec.fold = ERA_IDS.filter(id => fold.has(id));
    return { rec, opened };
  }
  /* What a people has lost (newest first), for the tree's "Lost knowledge" list and node marks:
     lost: skills it held and lost in play, from the sim's record (d.lost[id] = { t, why }), while it lacks them;
     behind: skills it does not hold although it holds a skill built on them (a direct prerequisite), and has no record of losing,
     such as handaxes under prepared-core tools in a 1950 start. by: the held skills that build on it. */
  function lostKnowledge(d, S) {
    const pre = S.TECH_PRE || {}, lost = [], behind = [], rec = d.lost || {};
    for (const Tc of S.TECHS) {
      if (Tc.dom) continue;
      const l = d.techs.level(Tc.id);
      if (l >= 0.5) continue;
      const r = rec[Tc.id];
      if (r) { lost.push({ id: Tc.id, t: r.t, why: r.why, l }); continue; }
      const by = S.TECHS.filter(X => !X.dom && (pre[X.id] || []).includes(Tc.id) && d.techs.level(X.id) >= 0.5).map(X => X.id);
      if (by.length) behind.push({ id: Tc.id, by, l });
    }
    lost.sort((a, b) => a.t - b.t); // time counts down: the smallest t is the newest
    return { lost, behind };
  }
  return { tiers, stoneAge, shares, assess, lostKnowledge, eraId, ERA_IDS, ENTER, STAY, SUSTAIN, LATER };
})();
if (typeof module !== 'undefined') module.exports = SkillFold;
