// =====================================================================
//  ОЦЕНКИ БОЙЦОВ — главный файл, который правится руками (или через Claude).
//  Имена бойцов, карт и режимов — по-английски, как в базе Brawlify.
//  Регистр букв не важен. Ошибки в именах видны в «Диагностике» внизу сайта.
// =====================================================================
window.RATINGS = {

  // Карты текущего рангового сезона (раз в сезон). Показываются во вкладке
  // «Рейтинг» и первыми в выборе карты для драфта. Режим нужен, потому что
  // одно название бывает в разных режимах.
  // Источник: brawlbetter.com/ranked-maps (по реальным ранговым боям), 28.11.2026.
  rankedMaps: [
    { mode: "Gem Grab",   map: "Undermine" },
    { mode: "Gem Grab",   map: "Double Swoosh" },
    { mode: "Gem Grab",   map: "Hard Rock Mine" },
    { mode: "Gem Grab",   map: "Gem Fort" },
    { mode: "Brawl Ball", map: "Pinball Dreams" },
    { mode: "Brawl Ball", map: "Triple Dribble" },
    { mode: "Brawl Ball", map: "Sneaky Fields" },
    { mode: "Brawl Ball", map: "Center Stage" },
    { mode: "Heist",      map: "Hot Potato" },
    { mode: "Heist",      map: "Bridge Too Far" },
    { mode: "Heist",      map: "Safe Zone" },
    { mode: "Heist",      map: "Kaboom Canyon" },
    { mode: "Bounty",     map: "Shooting Star" },
    { mode: "Bounty",     map: "Hideout" },
    { mode: "Bounty",     map: "Layer Cake" },
    { mode: "Bounty",     map: "Dry Season" },
    { mode: "Knockout",   map: "New Horizons" },
    { mode: "Knockout",   map: "Flaring Phoenix" },
    { mode: "Knockout",   map: "Out in the Open" },
    { mode: "Knockout",   map: "Belle's Rock" },
    { mode: "Hot Zone",   map: "Dueling Beetles" },
    { mode: "Hot Zone",   map: "Ring of Fire" },
    { mode: "Hot Zone",   map: "Parallel Plays" },
    { mode: "Hot Zone",   map: "Open Business" },
  ],

  // Режимы, которые можно выбрать в драфте.
  draftModes: ["Gem Grab", "Brawl Ball", "Heist", "Bounty", "Knockout", "Hot Zone",
               "Brawl Hockey", "Wipeout"],

  // Тир-листы. Ключ — название КАРТЫ или РЕЖИМА.
  // Тир карты важнее тира режима. S=10, A=8, B=6, C=4, D=2 очков.
  // Кого нет в списке — оценивается по классу (см. classByMode ниже).
  tiers: {
    // "Gem Grab":       { S: ["Gene", "Tara"], A: ["Pam"], B: [], C: [], D: [] },
    // "Hard Rock Mine": { S: ["Gene"], A: [] },
  },

  // Кто против кого хорош. "Shelly": ["Edgar"] = Шелли сильна против Эдгара.
  // Даёт +3 за каждого такого врага (и −3, если враг сильнее против нас).
  // Черновик Claude из давно известных связок — проверьте и поправьте.
  goodVs: {
    "Shelly":  ["Edgar", "Mortis", "Darryl", "El Primo", "Rosa", "Fang", "Buzz", "Bibi", "Frank"],
    "Bull":    ["El Primo", "Rosa", "Edgar", "Darryl"],
    "Colette": ["Frank", "El Primo", "Rosa", "Bull", "Darryl", "Hank"],
    "Spike":   ["El Primo", "Rosa", "Darryl"],
    "Gale":    ["Edgar", "Mortis", "Buzz", "Fang", "Bibi"],
    "Emz":     ["Edgar", "Mortis", "Darryl", "El Primo", "Rosa"],
    "Lou":     ["Edgar", "Mortis", "Fang"],
    "Bea":     ["Frank", "El Primo", "Hank"],
    "Mortis":  ["Barley", "Dynamike", "Tick", "Sprout", "Piper", "Brock", "Grom", "Larry & Lawrie"],
    "Edgar":   ["Piper", "Brock", "Barley", "Tick", "Dynamike", "Sprout", "Byron"],
    "Crow":    ["Poco", "Byron", "Pam"],
    "Buster":  ["Piper", "Brock", "Belle", "Mandy"],
  },

  // Хорошие пары в одной команде: +2 очка.
  synergy: [
    ["Poco", "Rosa"],
    ["Poco", "El Primo"],
    ["Max", "Edgar"],
    ["Max", "Bull"],
    ["Ruffs", "Colt"],
  ],

  // Баффы и нерфы последнего обновления: от −3 (сильно понерфили) до +3 (сильно апнули).
  // Каждая единица = 1.5 очка. Пример: "Kenji": 2, "Juju": -1
  meta: {
  },

  // Сборки (необязательно). Названия пассивки и гаджета как в базе, гиперзаряд — да/нет.
  // Пример: "Shelly": { starPower: "Shell Shock", gadget: "Clay Pigeons", hyper: true }
  builds: {
  },

  // ---------- Черновая прикидка по классам (когда тир-листа нет) ----------
  // Сила класса в режиме, 0–10.
  classByMode: {
    "Gem Grab":     { "Damage Dealer": 6, "Tank": 5, "Marksman": 5, "Artillery": 6, "Controller": 8, "Assassin": 4, "Support": 7 },
    "Brawl Ball":   { "Damage Dealer": 7, "Tank": 8, "Marksman": 4, "Artillery": 5, "Controller": 6, "Assassin": 6, "Support": 6 },
    "Heist":        { "Damage Dealer": 8, "Tank": 6, "Marksman": 6, "Artillery": 6, "Controller": 5, "Assassin": 6, "Support": 4 },
    "Bounty":       { "Damage Dealer": 5, "Tank": 3, "Marksman": 9, "Artillery": 6, "Controller": 6, "Assassin": 4, "Support": 5 },
    "Knockout":     { "Damage Dealer": 5, "Tank": 3, "Marksman": 9, "Artillery": 7, "Controller": 7, "Assassin": 5, "Support": 6 },
    "Hot Zone":     { "Damage Dealer": 6, "Tank": 7, "Marksman": 4, "Artillery": 7, "Controller": 8, "Assassin": 4, "Support": 6 },
    "Brawl Hockey": { "Damage Dealer": 7, "Tank": 7, "Marksman": 4, "Artillery": 5, "Controller": 6, "Assassin": 7, "Support": 6 },
    "Wipeout":      { "Damage Dealer": 6, "Tank": 4, "Marksman": 7, "Artillery": 7, "Controller": 7, "Assassin": 5, "Support": 6 },
  },

  // Какой класс обычно сильнее какого: ±1 очко.
  classBeats: {
    "Tank":          ["Artillery", "Support", "Assassin"],
    "Damage Dealer": ["Tank", "Assassin"],
    "Controller":    ["Tank", "Assassin"],
    "Assassin":      ["Marksman", "Artillery", "Support"],
    "Marksman":      ["Tank"],
    "Artillery":     ["Damage Dealer"],
  },
};
