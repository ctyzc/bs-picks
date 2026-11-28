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
  // Кого нет ни в тире карты, ни в тире режима — получает unlistedPts
  // (если для режима тиров нет совсем — оценка по классу, см. classByMode).
  //
  // Источник: винрейты топ-игроков в ранговых боях за 21 день, brawlbetter.com,
  // данные от 28.11.2026 (мета November 11 Balance Update). Винрейт сглажен по
  // числу матчей, затем: S ≥ 55%, A ≥ 52.5%, B ≥ 50%, C ≥ 47%, D ниже.
  // Обновлять раз в сезон или после крупного баланса (попросите Claude).
  tiers: {
    // --- Gem Grab ---
    "Gem Grab":
      { S: ["Ash","Bo"],
      A: ["El Primo","Mr. P","Surge","Starr Nova","Bolt","Lou","Janet"],
      B: ["Mortis","Edgar","Colt","Emz","Bull","Kit","Chester","Melodie","Mina","Crow","Lily","Vince"],
      C: ["Sirius","Tara","Stu","Meeple","Spike","Amber","Gus","Gale","Carl","Otis","Pearl","Max","Lumi","Rico","Griff","Colette","Nori"],
      D: ["Alli","Buzz","Brock","Shade"] },
    "Undermine":
      { S: ["Ash","Bo"],
      A: ["Mortis","Sirius","Chester"],
      B: ["Colt","Pearl","Bolt","Lou","Tara","Surge","Starr Nova","Otis","Alli","Rico","Gale","El Primo"],
      C: ["Stu","Amber","Spike","Mina","Nori","Mr. P","Bull","Max"],
      D: ["Vince","Brock"] },
    "Double Swoosh":
      { S: ["Starr Nova","Mr. P"],
      A: ["El Primo","Surge"],
      B: ["Gale","Chester","Carl","Melodie","Crow","Meeple","Ash","Nori","Sirius","Spike","Lou"],
      C: ["Amber","Emz","Mina","Gus","Pearl"],
      D: ["Buzz","Janet","Edgar","Rico"] },
    "Hard Rock Mine":
      { S: ["Surge","Emz","Janet"],
      A: ["Mr. P","Edgar","Ash","Vince","El Primo","Lou"],
      B: ["Stu","Kit","Starr Nova","Bo","Mortis","Rico"],
      C: ["Chester","Spike","Otis"],
      D: ["Amber","Carl","Shade","Tara","Pearl","Lumi","Griff"] },
    "Gem Fort":
      { S: ["Bo","Lou"],
      A: ["Janet","Ash","Mina","Lily","Mr. P","Tara"],
      B: ["El Primo","Gus","Griff","Pearl","Edgar","Lumi","Amber","Surge","Brock"],
      C: ["Mortis","Starr Nova","Chester","Spike","Emz","Gale"],
      D: ["Sirius","Colette","Rico","Stu","Nori","Alli"] },
    // --- Brawl Ball ---
    "Brawl Ball":
      { S: ["Hank","Lou","Ash"],
      A: ["Melodie","Spike","Vince","Edgar","Dynamike","Willow","Rico"],
      B: ["Bibi","Chester","Bo","Rosa","Mina","Alli","Sirius","El Primo","Starr Nova","Surge","Amber","Larry & Lawrie","Mr. P","Barley","Trunk","Carl"],
      C: ["Otis","Gale","Moe","Nori","Brock","Gigi","Mortis","Colette","Emz","Shade","Berry","Griff"],
      D: ["Bull","Stu","Frank","Max","Colt","Gus","Lumi","Squeak","Buzz","Meeple"] },
    "Pinball Dreams":
      { S: ["Hank","Lou","Ash"],
      A: ["Starr Nova","Willow","Otis","El Primo","Bo","Nori","Vince","Moe"],
      B: ["Amber","Rico","Mortis","Berry","Lumi","Spike","Chester"],
      C: ["Surge","Stu","Gigi"],
      D: ["Mina","Griff","Shade","Buzz","Colette","Meeple","Max","Squeak"] },
    "Triple Dribble":
      { S: ["Lou","Melodie","Vince"],
      A: ["Mina","Moe","Hank","Gigi","Colette","Willow","Rico","Bibi"],
      B: ["Barley","Dynamike","Spike","Edgar","Larry & Lawrie","Chester"],
      C: ["Surge","Buzz","Meeple","Stu"],
      D: ["Amber","Emz","Gale","Gus","Mortis","Frank","Griff"] },
    "Sneaky Fields":
      { S: ["Sirius","Lou"],
      A: ["Spike","Vince","Mr. P","Rico","Alli","Rosa","Colette"],
      B: ["Edgar","Ash","Max","Amber","Gale","Surge","Chester"],
      C: ["Emz","Frank","Griff","Carl"],
      D: ["Trunk","Colt","Moe","Starr Nova","Buzz","Lumi"] },
    "Center Stage":
      { S: ["Lou","Ash","Spike"],
      A: ["Melodie","Edgar","Carl","Gale","Chester","Bo"],
      B: ["Surge","Brock","Mortis","Rico","Starr Nova","Amber","Emz","Bull"],
      C: ["Mina","Alli","Vince","Sirius"],
      D: ["Rosa","Colette","Gus","Nori","Squeak","Meeple","Stu"] },
    // --- Heist ---
    "Heist":
      { S: ["Melodie","Nori","Angelo","Sirius"],
      A: ["Colette","Emz","Bibi","Barley","Alli","Rico","Max","Chuck"],
      B: ["Finx","8-Bit","Edgar","Colt","Cordelius","Mr. P","Belle","Lumi","Bo","Kaze"],
      C: ["Bull","Mico","Piper","Carl","Griff","Spike","Eve","Gigi","Lou"],
      D: ["Amber","Jessie","Byron","Vince","Pearl","Penny","Pierce","Lola","Brock","Squeak","Najia","Buzz","Mandy"] },
    "Hot Potato":
      { S: ["Melodie","Nori","Sirius","Bibi","Rico"],
      A: ["Emz","Cordelius","Lumi","Barley","Gigi"],
      B: ["Colette","Griff","Jessie"],
      C: ["8-Bit","Brock","Edgar","Amber","Kaze"],
      D: ["Squeak","Carl","Mandy","Colt","Buzz","Penny"] },
    "Bridge Too Far":
      { S: ["Colt"],
      A: ["Colette","Max","Mico","Angelo","Nori","Chuck","8-Bit"],
      B: ["Edgar","Kaze","Piper","Byron","Lola","Alli"],
      C: ["Melodie","Amber","Belle"],
      D: ["Squeak","Brock","Rico","Najia","Mandy","Mr. P"] },
    "Safe Zone":
      { S: ["Melodie","Colette","Angelo","Edgar"],
      A: ["Nori","Mr. P","Piper","Belle","Carl"],
      B: ["Vince","8-Bit","Bo","Rico","Spike"],
      C: ["Eve"],
      D: ["Penny","Amber","Colt","Squeak","Brock","Griff","Lou","Mandy"] },
    "Kaboom Canyon":
      { S: ["Nori","Melodie","Angelo","Alli","Mr. P"],
      A: ["Colette","Chuck","8-Bit","Colt"],
      B: ["Kaze","Finx","Rico","Penny","Bull","Lou"],
      C: ["Pearl","Bo"],
      D: ["Amber","Lola","Byron","Pierce","Gigi","Vince","Mandy","Piper","Brock"] },
    // --- Bounty ---
    "Bounty":
      { S: ["Mr. P"],
      A: ["Vince","Mortis","Surge","Kaze","Carl","Leon","Doug"],
      B: ["Berry","Lily","Mandy","Belle","Brock","Stu","Sprout","Mina","Pearl","Melodie","Piper","Tick","Nani","Starr Nova"],
      C: ["Angelo","Penny","Gale","Squeak","Lou","Najia","Amber","Gray","R-T","Gus","Byron","Rico","Glowy","Max","Colette","Colt","Spike"],
      D: ["Bea","Edgar","Bonnie","Pierce","Nori","Mico","Gene","Meeple","Gigi"] },
    "Shooting Star":
      { S: ["Mr. P","Mina"],
      A: ["Najia","Tick","Leon","Sprout"],
      B: ["Brock","Nani","Angelo","Kaze","R-T","Piper","Bonnie"],
      C: ["Bea","Mortis","Byron","Lou","Squeak","Mandy"],
      D: ["Colette","Max","Amber","Gray","Gene"] },
    "Hideout":
      { S: ["Vince"],
      A: ["Kaze","Mortis","Mr. P","Mandy","Melodie","Pearl"],
      B: ["Leon","Max","Amber","Piper","Sprout","Colette"],
      C: ["Najia","Byron","Glowy","Nani","Brock","Colt","Pierce"],
      D: ["Gene","Edgar","Squeak"] },
    "Layer Cake":
      { S: ["Surge"],
      A: ["Mortis","Penny","Squeak","Pearl","Doug","Mr. P","Brock"],
      B: ["Vince","Mandy","Berry","Lily","Starr Nova","Gale","Gus","Rico","Gray"],
      C: ["Mico","Najia","Piper","Tick","Byron"],
      D: ["Pierce","Nori","Edgar","Meeple","Gigi","Max","Gene"] },
    "Dry Season":
      { S: [],
      A: ["Belle","Mandy","Mortis","Carl","Kaze","Byron"],
      B: ["Brock","Mr. P","Tick","Vince","Edgar","Gray","Colt","Najia"],
      C: ["Piper","Stu","Squeak","Mina","Nani","Penny","Surge","Spike"],
      D: ["Nori","Gus","Angelo","Pierce","Gigi"] },
    // --- Knockout ---
    "Knockout":
      { S: ["Ollie","Angelo"],
      A: ["Sprout","Pearl","Brock","Edgar","Mr. P","Carl"],
      B: ["Vince","Bolt","Najia","Tick","Lou","Juju","Mandy","Squeak","Gale","Gray","Bonnie","Gigi"],
      C: ["Piper","Melodie","Darryl","Leon","Gus","Spike","Doug","Gene","Colt","Buster","Dynamike","R-T"],
      D: ["Mina","Amber","Belle","Rico","Mico","Nori","Nani","Max","Eve","Mortis","Byron","Meeple","Pierce"] },
    "New Horizons":
      { S: ["Pearl","Gus"],
      A: ["Sprout","Lou","Mr. P","Ollie","Bolt","Najia","Vince","Brock","Spike"],
      B: ["Colt","Bonnie","Piper","Squeak","Nani"],
      C: ["Mandy","Mina","Gray","Angelo","Gigi"],
      D: ["Doug","Leon","Max","Meeple","Pierce","Byron","Mortis"] },
    "Flaring Phoenix":
      { S: ["Brock","Darryl","Edgar","Ollie"],
      A: ["Amber","Mandy","Gale","Juju","Sprout"],
      B: ["Angelo","Mr. P","Gigi","Buster","Najia"],
      C: ["Squeak","Gene","Tick"],
      D: ["Mortis","Piper","Byron","Nori","Gray","Max","Belle"] },
    "Out in the Open":
      { S: ["Angelo"],
      A: ["Pearl","Gray","Vince","Mandy"],
      B: ["Edgar","Brock","Bonnie","Gigi","Mr. P","Piper","Mortis"],
      C: ["Squeak","Najia","Colt","Gus","Lou"],
      D: ["Melodie","Pierce","Byron","Mina","Amber","Nani","Eve"] },
    "Belle's Rock":
      { S: ["Tick"],
      A: ["Brock","Carl","Vince","Najia","Gray","Mr. P","Piper"],
      B: ["Pearl","Sprout","Mandy","Mico","Belle","Nori","Dynamike"],
      C: ["Ollie"],
      D: ["Gus","R-T","Darryl","Rico","Angelo","Amber","Pierce"] },
    // --- Hot Zone ---
    "Hot Zone":
      { S: ["Chuck","Sirius","Lou","Barley"],
      A: ["R-T","Amber","Edgar","Mr. P","Juju","Draco","Emz"],
      B: ["Bull","Hank","Bibi","Surge","Kenji","Alli","Bo","Starr Nova","8-Bit","Melodie","Spike","Gale","Mortis","Stu","Griff"],
      C: ["Chester","Max","Carl","Ash","El Primo","Gray","Nori","Gus","Mina","Fang"],
      D: ["Lumi","Colette","Poco","Berry","Doug","Shade","Pierce","Gigi","Mico","Penny","Pearl","Willow","Byron","Brock","Squeak"] },
    "Dueling Beetles":
      { S: ["Mortis","Emz","Chuck","Barley"],
      A: ["Surge","Amber","Edgar"],
      B: ["Carl","Pierce","Draco","Lou","Max","Gale"],
      C: ["Stu","Chester","Sirius","Squeak","Bo","Mr. P","Kenji","Griff","Spike","Mina","Berry"],
      D: ["Melodie","Poco","Colette","Gray","Penny"] },
    "Ring of Fire":
      { S: ["Lou","Draco","Amber"],
      A: ["Bo","Mr. P","Surge","Edgar","Chester","8-Bit","Gray","Griff","Spike"],
      B: ["Alli","Melodie","Berry","Chuck","Gale"],
      C: ["Juju"],
      D: ["Nori","Max","Fang","Pearl","Mortis","Pierce","Byron","Squeak","Brock"] },
    "Parallel Plays":
      { S: ["Chuck","Sirius"],
      A: ["Barley","R-T","Juju","Melodie","Bibi"],
      B: ["Hank","El Primo","Bull","Gale","Edgar","Mico","Spike","Stu"],
      C: ["Shade","Surge","Ash","Chester","Starr Nova","Amber","Carl","Mina"],
      D: ["Doug","Squeak","Willow","Colette","Griff"] },
    "Open Business":
      { S: ["Sirius","Amber","Mr. P"],
      A: ["Kenji","Lou","Ash"],
      B: ["Nori","Griff","Gray","Mortis","Emz","Colette","Max","Spike","Stu","Poco","Surge"],
      C: ["Gale","Bibi","Draco","Chester"],
      D: ["Gus","Lumi","Shade","Pierce","Berry","Gigi","Squeak"] },
  },

  // Сколько очков у бойца, которого нет в тир-листе (редко берут топ-игроки).
  unlistedPts: 4,

  // Порядок пика (оттуда же): early — безопасно брать первым, late — силён,
  // но легко законтрить, лучше брать последним.
  pickOrder: {
    "Undermine": {"early": ["Bo", "Chester", "Lou"], "late": ["Ash", "Mortis"]},
    "Double Swoosh": {"early": ["Mr. P", "Surge", "Chester"], "late": []},
    "Hard Rock Mine": {"early": ["Surge", "Emz", "Mr. P", "Lou", "Stu", "Bo"], "late": ["Edgar"]},
    "Gem Fort": {"early": ["Bo", "Lou", "Mr. P", "Gus"], "late": ["Ash", "Edgar"]},
    "Pinball Dreams": {"early": ["Lou", "Rico"], "late": ["Mortis"]},
    "Triple Dribble": {"early": ["Lou", "Rico", "Barley", "Dynamike", "Spike", "Larry & Lawrie"], "late": ["Edgar"]},
    "Sneaky Fields": {"early": ["Lou", "Spike", "Mr. P", "Rico"], "late": ["Edgar", "Ash"]},
    "Center Stage": {"early": ["Lou", "Spike", "Carl", "Chester", "Surge"], "late": ["Edgar", "Mortis"]},
    "Hot Potato": {"early": ["Rico", "Emz"], "late": []},
    "Bridge Too Far": {"early": ["Colette"], "late": ["8-Bit"]},
    "Safe Zone": {"early": ["Colette", "Carl", "Rico"], "late": ["Edgar", "Piper", "8-Bit"]},
    "Kaboom Canyon": {"early": ["Colette", "Lou"], "late": ["8-Bit"]},
    "Shooting Star": {"early": ["Mr. P", "Sprout"], "late": ["Nani"]},
    "Hideout": {"early": ["Mr. P"], "late": ["Mortis"]},
    "Layer Cake": {"early": ["Surge", "Squeak", "Mr. P", "Gus"], "late": ["Mortis"]},
    "Dry Season": {"early": ["Byron", "Mr. P", "Gray"], "late": ["Mortis", "Edgar"]},
    "New Horizons": {"early": ["Gus", "Sprout", "Lou", "Mr. P", "Spike"], "late": []},
    "Flaring Phoenix": {"early": ["Sprout", "Mr. P"], "late": ["Edgar"]},
    "Out in the Open": {"early": ["Gray", "Mr. P"], "late": []},
    "Belle's Rock": {"early": ["Tick", "Mr. P", "Gray", "Sprout"], "late": ["Piper"]},
    "Dueling Beetles": {"early": ["Emz", "Barley", "Surge", "Lou"], "late": ["Mortis", "Edgar"]},
    "Ring of Fire": {"early": ["Lou", "Bo", "Mr. P", "Surge", "Chester", "Spike"], "late": ["Edgar", "8-Bit"]},
    "Parallel Plays": {"early": ["Juju", "Bibi"], "late": ["Edgar"]},
    "Open Business": {"early": ["Mr. P", "Lou", "Gray", "Colette"], "late": ["Mortis"]}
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
