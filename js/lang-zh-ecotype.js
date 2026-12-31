// Simplified Chinese dictionary (ecotypes, niche partitioning, altitude selection, following a branch): English template → 简体中文
window.I18N_DICT = window.I18N_DICT || {};
window.I18N_DICT.zh = Object.assign(window.I18N_DICT.zh || {}, {
  // ---- sim.js: ecotypes ----
  "Highland {common}": "高原{common}",
  "Highland ecotype: {child}, {n} people living above 2,500 m, become ecologically distinct from {parent}. Little gene flow now passes between heights and lowlands, so selection can adapt each to its own altitude.": "高原生态型：{child}（{n}人，生活在海拔2500米以上）在生态上与{parent}分化。高地与低地之间的基因流从此稀少，自然选择得以让双方各自适应自己的海拔。",
  "Your people have become highlanders: most of {name} now live above 2,500 m, and selection there favours altitude adaptation.": "你的族群成了高原居民：{name}的大多数人如今生活在海拔2500米以上，那里的自然选择有利于高海拔适应。",
  "You can follow them instead (Overview) for {n} years.": "在{n}年内，你可以改为追随他们（概览）。",
  "Your people branch: {child} in {region} now form a population of their own. You can follow them instead (Overview) for {n} years.": "你的族群分出一支：{region}的{child}如今自成一个种群。在{n}年内，你可以改为追随他们（概览）。",
  "You now follow {name}. {old} go their own way.": "你现在追随{name}。{old}将自行其道。",
  // ---- ui.js: Biology tab, where selection pulls a trait ----
  "not needed here": "此地无需",
  "very slowly": "非常缓慢",
  "about one step per {n} kyr": "约每{n}千年一级",
  "Selection holds it near {opt} here.": "此地的自然选择使其保持在{opt}附近。",
  "Selection pulls it up towards {opt} here ({pace}).": "此地的自然选择将其向上拉向{opt}（{pace}）。",
  "Selection lets it slip towards {opt} here, but slowly ({pace}): it costs little to carry, so a boost lasts.": "此地的自然选择任其缓慢回落至{opt}（{pace}）：携带它几乎没有代价，所以提升会持久。",
  "Selection pulls it down towards {opt} here ({pace}): a boost beyond that will fade.": "此地的自然选择将其向下拉向{opt}（{pace}）：超出部分的提升会逐渐消退。",
  "{n}% of your people live above 2,500 m; highlanders who bud off as their own ecotype are pulled up.": "你的族群中有{n}%生活在海拔2500米以上；分化为独立生态型的高原居民会被选择向上拉升。",
  // ---- ui.js: map legend, Society tab niche overlap ----
  "Partitioned niches: different ways of life side by side (ticks)": "生态位分化：不同生活方式比邻共存（短竖线）",
  "Niche overlap": "生态位重叠",
  "How much your people and your closest neighbour eat the same foods in the same country (altitude, forest and coast use). Competition scales with it, so differently specialised groups can live side by side. Shift it through diet, altitude adaptation and new skills.": "你的族群与最近的邻族在同类地域中食用相同食物的程度（海拔、森林和海岸利用）。竞争随之增强，因此专长不同的群体可以比邻而居。可通过饮食、海拔适应和新技能来改变它。",
  "different ways of life: you share land but compete little (niche partitioning), and you do not merge": "生活方式不同：你们共享土地却很少竞争（生态位分化），也不会融合",
  "partly different foods or habitats: competition is eased": "食物或栖息地部分不同：竞争有所缓和",
  "the same foods on the same land: full competition": "同一片土地上的同样食物：全面竞争",
  "With {name}: {desc}.": "与{name}：{desc}。",
  // ---- ui.js: following a branch ----
  "A new regional branch:": "新的地区分支：",
  "An isolated branch:": "隔离的分支：",
  "A new ecotype:": "新的生态型：",
  "A hybrid people:": "混血族群：",
  "Your former people:": "你从前的族群：",
  "Your people have split. Follow either branch, taking your saved points and policies; the other goes on without you. The offer lasts {n} years, or until the branch merges or dies out.": "你的族群已经分裂。可追随任一分支，并带走已存的点数和政策；另一分支将在没有你的情况下继续。此选择持续 {n} 年，或直到该分支合并或消亡。",
  "{n} kyr left": "剩余{n}千年",
  "Return to them": "回到他们",
  "Follow this branch": "追随这一支",
  "Fly to": "飞往",
  "Dismiss": "忽略",
});
