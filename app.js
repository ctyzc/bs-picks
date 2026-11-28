// Анализатор пиков BS. Оценки бойцов — в data/ratings.js, здесь только логика.

// ---------- Настройки ----------
// BrawlAPI: бойцы, карты, режимы, иконки. Без ключа, CORS открыт.
const API = "https://api.brawlapi.com/v1";
// Ротация: файл, который GitHub обновляет каждый час (формат официального API).
const ROTATION_FILE = "data/rotation.json";
const R = window.RATINGS || {};

const MODE_RU = {
  "Gem Grab": "Захват кристаллов", "Brawl Ball": "Броулбол", "Heist": "Ограбление",
  "Bounty": "Награда за поимку", "Knockout": "Нокаут", "Hot Zone": "Горячая зона",
  "Brawl Hockey": "Хоккей", "Wipeout": "Зачистка",
};
const CLASS_RU = {
  "Damage Dealer": "Урон", "Tank": "Танки", "Marksman": "Снайперы", "Artillery": "Метатели",
  "Controller": "Контроль", "Assassin": "Убийцы", "Support": "Поддержка",
};
const TIER_PTS = { S: 10, A: 8, B: 6, C: 4, D: 2 };

// ---------- Общее ----------
const diag = [];
const log = (s) => { diag.push(s); document.getElementById("diag").textContent = diag.join("\n"); };
// Сравнение имён без учёта регистра, апострофов и лишних пробелов ("Belle's Rock" = "Belles Rock").
const key = (s) => String(s ?? "").toLowerCase().replace(/['’`]/g, "").replace(/\s+/g, " ").trim();
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};

let brawlers = [];        // [{id, key, name, img, cls, starPowers, gadgets}]
let brById = {};
let brByKey = {};
let mapsById = {};
let mapsByName = {};
let modeInfo = {};        // имя режима -> {name, imageUrl}
let events = { active: [], upcoming: [] };
let rotationLoaded = false;
let rotationTime = null;
let tab = store.get("tab", "draft");

async function getJSON(url) {
  const r = await fetch(url, { cache: "no-cache" });
  if (!r.ok) throw new Error(url + " → HTTP " + r.status);
  return r.json();
}

async function load() {
  try {
    const b = await getJSON(API + "/brawlers");
    brawlers = (b.list || []).filter(x => x.released !== false).map(x => ({
      id: x.id, key: key(x.name), name: x.name, img: x.imageUrl2 || x.imageUrl,
      cls: (x.class && x.class.name) || "Unknown",
      starPowers: x.starPowers || [], gadgets: x.gadgets || [],
    })).sort((a, b) => a.name.localeCompare(b.name));
    for (const x of brawlers) { brById[x.id] = x; brByKey[x.key] = x; }
    log("brawlers: " + brawlers.length);
  } catch (e) { log("brawlers ERROR: " + e.message); }

  try {
    const m = await getJSON(API + "/maps");
    for (const x of m.list || []) {
      mapsById[x.id] = x;
      const k = key(x.name), old = mapsByName[k];
      if (!old || better(x, old)) mapsByName[k] = x;
      if (x.gameMode && !modeInfo[x.gameMode.name]) modeInfo[x.gameMode.name] = x.gameMode;
    }
    log("maps: " + Object.keys(mapsById).length);
  } catch (e) { log("maps ERROR: " + e.message); }

  try {
    const r = await fetch(ROTATION_FILE, { cache: "no-cache" });
    if (!r.ok) throw new Error("HTTP " + r.status);
    const lm = r.headers.get("Last-Modified");
    if (lm) rotationTime = new Date(lm);
    const rot = await r.json();
    const now = Date.now();
    const list = (Array.isArray(rot) ? rot : rot.items || []).map(normEvent);
    events.active = list.filter(e => e.start <= now && (!e.end || e.end > now));
    events.upcoming = list.filter(e => e.start > now);
    rotationLoaded = true;
    log("rotation: active=" + events.active.length + " upcoming=" + events.upcoming.length);
  } catch (e) { log("rotation: нет файла (" + e.message + ")"); }

  buildIndex();

  document.getElementById("status").textContent = brawlers.length
    ? "Бойцов: " + brawlers.length +
      (rotationTime ? " · ротация от " + rotationTime.toLocaleString("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "")
    : "Не удалось загрузить данные";
  if (!brawlers.length) {
    document.getElementById("warn").innerHTML =
      '<div class="warn">Не загрузились бойцы. Откройте «Диагностику» внизу и пришлите текст Claude.</div>';
  }
  render();
}

// Официальный формат времени: "20261128T080000.000Z"
function parseTime(s) {
  if (!s) return 0;
  const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})/.exec(s);
  return m ? Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]) : Date.parse(s) || 0;
}
function normEvent(e) {
  const ev = e.event || e;
  return { id: ev.id, map: ev.map, mode: ev.mode, start: parseTime(e.startTime), end: parseTime(e.endTime) };
}
// Какая из одноимённых карт лучше: включённая, потом новее (больше номер).
function better(a, b) { return a.disabled !== b.disabled ? !a.disabled : a.id > b.id; }

// Карта по названию внутри режима ("Shooting Star" есть и в Bounty, и в Wipeout).
function findMapInMode(name, mode) {
  let best = null;
  for (const m of Object.values(mapsById))
    if (key(m.name) === key(name) && (!mode || key(m.gameMode && m.gameMode.name) === key(mode)) && (!best || better(m, best))) best = m;
  return best;
}

// Ранговые карты из ratings.js: строка "Название" или { mode: "...", map: "..." }.
function rankedEntries() {
  return (R.rankedMaps || []).map(r => typeof r === "string" ? { map: r } : r)
    .map(r => ({ ...r, m: findMapInMode(r.map, r.mode) }));
}

function findMap(idOrName) { return mapsById[idOrName] || mapsByName[key(idOrName)] || null; }

// Карты нет в базе (новая): "brawlBall" -> "Brawl Ball" и иконка режима от любой другой карты.
function modeFromCode(code) {
  if (!code) return {};
  const name = String(code).replace(/([a-z])([A-Z0-9])/g, "$1 $2").replace(/^./, c => c.toUpperCase());
  const found = Object.keys(modeInfo).find(n => key(n) === key(name));
  return found ? modeInfo[found] : { name };
}

// ---------- Оценки ----------
let tierIdx = {};   // карта/режим -> {бoец: очки}
let goodVs = {};    // боец -> Set(враги, против которых он хорош)
let synergy = {};   // боец -> Set(союзники)
let meta = {};      // боец -> число
let beats = {};     // класс -> Set(классы)
let classByMode = {};
let pickOrderIdx = {}; // карта -> {early: Set, late: Set}

function buildIndex() {
  const unknown = new Set();
  const bk = (name) => { const k = key(name); if (brawlers.length && !brByKey[k]) unknown.add(name); return k; };

  for (const [where, tiers] of Object.entries(R.tiers || {})) {
    if (brawlers.length && !mapsByName[key(where)] && !(R.classByMode || {})[where] && !modeInfo[where])
      unknown.add("карта/режим: " + where);
    const t = tierIdx[key(where)] = {};
    for (const [letter, names] of Object.entries(tiers || {}))
      for (const n of names || []) t[bk(n)] = TIER_PTS[letter.toUpperCase()] ?? 5;
  }
  for (const [b, list] of Object.entries(R.goodVs || {})) {
    const s = goodVs[bk(b)] ||= new Set();
    for (const e of list || []) s.add(bk(e));
  }
  for (const [a, b] of R.synergy || []) {
    (synergy[bk(a)] ||= new Set()).add(bk(b));
    (synergy[bk(b)] ||= new Set()).add(bk(a));
  }
  for (const [b, v] of Object.entries(R.meta || {})) meta[bk(b)] = Number(v) || 0;
  for (const [c, list] of Object.entries(R.classBeats || {})) beats[c] = new Set(list);
  for (const [m, v] of Object.entries(R.classByMode || {})) classByMode[key(m)] = v;
  for (const [mp, v] of Object.entries(R.pickOrder || {}))
    pickOrderIdx[key(mp)] = { early: new Set((v.early || []).map(bk)), late: new Set((v.late || []).map(bk)) };
  if (brawlers.length) for (const r of rankedEntries()) if (!r.m) unknown.add("ранговая карта: " + r.map);

  if (unknown.size) {
    log("ratings.js — не найдены имена: " + [...unknown].join(", "));
    document.getElementById("warn").innerHTML =
      `<div class="warn">В файле оценок есть неизвестные имена: ${esc([...unknown].join(", "))}</div>`;
  }
}

// Сила бойца на карте. src: "map" | "mode" | "class"
function mapScore(b, mapName, modeName) {
  let t = tierIdx[key(mapName)];
  if (t && t[b.key] != null) return { pts: t[b.key], src: "map" };
  const tm = tierIdx[key(modeName)];
  // На карте есть тир-лист (в нём всегда 12 лучших), а бойца там нет — на этой
  // карте он максимум средний, поэтому тир режима не выше B.
  if (tm && tm[b.key] != null) return { pts: t ? Math.min(tm[b.key], TIER_PTS.B) : tm[b.key], src: "mode" };
  // Тир-лист есть, а бойца в нём нет — его редко берут сильные игроки.
  if (t || tm) return { pts: R.unlistedPts ?? 4, src: "unlisted" };
  const c = (classByMode[key(modeName)] || {})[b.cls];
  return { pts: c ?? 5, src: c == null ? "none" : "class" };
}
const letterOf = (pts) => Object.keys(TIER_PTS).find(l => TIER_PTS[l] === pts) || pts;

function classEdge(a, b) {
  return (beats[a.cls]?.has(b.cls) ? 1 : 0) - (beats[b.cls]?.has(a.cls) ? 1 : 0);
}

// Полная оценка кандидата для НАШЕЙ команды.
function scoreFor(b, ctx) {
  const reasons = [];
  const ms = mapScore(b, ctx.mapName, ctx.modeName);
  let total = ms.pts;
  if (ms.src === "map") reasons.push("тир " + letterOf(ms.pts) + " на карте");
  else if (ms.src === "mode") reasons.push("тир " + letterOf(ms.pts) + " в режиме");
  else if (ms.src === "unlisted") reasons.push("редко берут в ранговых");
  else if (ms.pts >= 8) reasons.push(CLASS_RU[b.cls] + " сильны в режиме");
  else if (ms.pts <= 4) reasons.push(CLASS_RU[b.cls] + " слабы в режиме");

  const po = pickOrderIdx[key(ctx.mapName)];
  if (po && ctx.enemies.length === 0) {
    if (po.early.has(b.key)) { total += 1; reasons.push("безопасен первым пиком"); }
    if (po.late.has(b.key)) { total -= 1.5; reasons.push("легко законтрить — лучше позже"); }
  } else if (po && ctx.enemies.length >= 2 && po.late.has(b.key)) {
    total += 0.5; reasons.push("хорош последним пиком");
  }

  const m = meta[b.key] || 0;
  if (m) { total += m * 1.5; reasons.push(m > 0 ? "бафф" : "нерф"); }

  const cp = R.counterPts ?? 3;
  for (const e of ctx.enemies) {
    const win = goodVs[b.key]?.has(e.key), lose = goodVs[e.key]?.has(b.key);
    if (win && !lose) { total += cp; reasons.push("контрит " + e.name); }
    else if (lose && !win) { total -= cp; reasons.push(e.name + " его контрит"); }
    else if (!win && !lose) {           // о паре данных нет — прикидка по классам
      const ce = classEdge(b, e);
      total += ce;
      if (ce > 0) reasons.push("удобен против " + e.name);
      if (ce < 0) reasons.push("неудобен против " + e.name);
    }
  }
  for (const a of ctx.allies) {
    if (synergy[b.key]?.has(a.key)) { total += 2; reasons.push("пара с " + a.name); }
    if (a.cls === b.cls) { total -= 1; }
  }
  if (ctx.allies.some(a => a.cls === b.cls)) reasons.push("класс уже есть");
  return { total, reasons, src: ms.src };
}

// Сила бойца для врага (для банов и чтобы угадать их пики).
function threatFor(b, ctx) {
  const ms = mapScore(b, ctx.mapName, ctx.modeName);
  let total = ms.pts + (meta[b.key] || 0) * 1.5;
  const cp = R.counterPts ?? 3;
  for (const e of ctx.allies) {          // наши бойцы
    const win = goodVs[b.key]?.has(e.key), lose = goodVs[e.key]?.has(b.key);
    if (win && !lose) total += cp;
    else if (lose && !win) total -= cp;
    else if (!win && !lose) total += classEdge(b, e);
  }
  return total;
}

function topForMap(mapName, modeName, n) {
  return brawlers
    .map(b => ({ b, ms: mapScore(b, mapName, modeName), m: meta[b.key] || 0 }))
    .sort((x, y) => (y.ms.pts + y.m * 1.5) - (x.ms.pts + x.m * 1.5) || x.b.name.localeCompare(y.b.name))
    .slice(0, n);
}

// ---------- Вкладки «Сейчас», «Скоро», «Рейтинг» ----------
function pickHTML(b) {
  return `<div class="pick"><img src="${esc(b.img)}" alt="" loading="lazy">${esc(b.name)}</div>`;
}

function mapCard(m, fallbackName, fallbackMode, end) {
  const gm = (m && m.gameMode) || modeFromCode(fallbackMode);
  const name = (m && m.name) || fallbackName || "?";
  const mode = gm.name || fallbackMode || "";
  const top = brawlers.length ? topForMap(name, mode, 6) : [];
  const fromTiers = top.some(x => x.ms.src === "map" || x.ms.src === "mode");
  const noData = top.every(x => x.ms.src === "none");
  return `<div class="card">
    <div class="mode">${gm.imageUrl ? `<img src="${esc(gm.imageUrl)}" alt="">` : ""}${esc(MODE_RU[mode] || mode)}</div>
    <h3>${esc(name)}</h3>
    ${m && m.imageUrl ? `<img class="mapimg" src="${esc(m.imageUrl)}" alt="" loading="lazy">` : ""}
    ${noData ? `<div class="note">Для этого режима оценок нет</div>` : ""}
    ${top.length && !noData ? `<div class="picks">${top.map(x => pickHTML(x.b)).join("")}</div>
      <div class="note">${fromTiers ? "По тир-листу" : "Черновая оценка по классам: заполните тир-лист в ratings.js"}</div>` : ""}
    ${end ? `<div class="note">До ${new Date(end).toLocaleString("ru-RU", { weekday: "short", hour: "2-digit", minute: "2-digit" })}</div>` : ""}
  </div>`;
}

function renderEvents(el) {
  if (tab === "ranked") {
    const list = rankedEntries();
    el.innerHTML = `<div class="grid">${list.length
      ? list.map(r => mapCard(r.m, r.map, r.mode)).join("")
      : `<div class="card">Список карт рангового сезона пока пустой. Его нужно вписать в data/ratings.js (Claude поможет).</div>`}</div>`;
    return;
  }
  if (!rotationLoaded) {
    el.innerHTML = `<div class="card">Ротация карт ещё не скачана. Она появится после первого запуска задания «Обновить ротацию карт» на GitHub.</div>`;
    return;
  }
  const list = events[tab] || [];
  el.innerHTML = `<div class="grid">${list.length
    ? list.map(e => mapCard(findMap(e.id) || findMap(e.map), e.map, e.mode, tab === "active" ? e.end : e.start)).join("")
    : `<div class="card">${tab === "upcoming"
        ? "Официальный API показывает только карты, которые идут сейчас. Новые карты появятся во вкладке «Сейчас», как только начнутся."
        : "Нет событий"}</div>`}</div>`;
}

// ---------- Драфт ----------
const emptyDraft = () => ({ mapId: null, weFirst: true, bans: Array(6).fill(null),
                            us: Array(3).fill(null), them: Array(3).fill(null),
                            active: ["bans", 0], cls: "all" });
let D = Object.assign(emptyDraft(), store.get("draft", {}));
let pickerMode = null;
const saveDraft = () => store.set("draft", D);

function pickOrder() {
  return D.weFirst
    ? [["us", 0], ["them", 0], ["them", 1], ["us", 1], ["us", 2], ["them", 2]]
    : [["them", 0], ["us", 0], ["us", 1], ["them", 1], ["them", 2], ["us", 2]];
}
function allSlots() { return [...D.bans.map((_, i) => ["bans", i]), ...pickOrder()]; }
const sameSlot = (a, b) => a && b && a[0] === b[0] && a[1] === b[1];

function nextEmpty(after) {
  const slots = allSlots();
  // После бана — следующий пустой бан; после пика — по очереди драфта.
  const start = after ? slots.findIndex(s => sameSlot(s, after)) : -1;
  for (let k = 1; k <= slots.length; k++) {
    const s = slots[(start + k + slots.length) % slots.length];
    if (s[0] === "bans" && after && after[0] !== "bans") continue;   // баны пропускаем, если уже на пиках
    if (!D[s[0]][s[1]]) return s;
  }
  return null;
}

function draftCtx() {
  const m = mapsById[D.mapId];
  return {
    map: m, mapName: m ? m.name : "", modeName: m && m.gameMode ? m.gameMode.name : "",
    allies: D.us.filter(Boolean).map(id => brById[id]).filter(Boolean),
    enemies: D.them.filter(Boolean).map(id => brById[id]).filter(Boolean),
  };
}
function usedIds() { return new Set([...D.bans, ...D.us, ...D.them].filter(Boolean)); }

function slotHTML(g, i, order) {
  const id = D[g][i];
  const b = id && brById[id];
  const cls = ["slot", g === "bans" ? "ban" : g, b ? "full" : "", sameSlot(D.active, [g, i]) ? "active" : ""].join(" ");
  const n = order != null ? `<span class="n">${order}</span>` : "";
  return `<button class="${cls}" data-act="slot" data-g="${g}" data-i="${i}">
    ${b ? `<img src="${esc(b.img)}" alt="">` : ""}${n}${b && g === "bans" ? '<span class="x">✕</span>' : ""}</button>`;
}

function renderDraft(el) {
  const ctx = draftCtx();
  const m = ctx.map;
  const order = pickOrder();
  const num = (g, i) => order.findIndex(s => s[0] === g && s[1] === i) + 1;
  const act = D.active;
  const actType = !act ? null : act[0] === "bans" ? "ban" : act[0];

  const mapBtn = m
    ? `<button class="mapchip" data-act="picker"><img class="m" src="${esc(m.imageUrl)}" alt="">
         <div><b>${esc(m.name)}</b><span>${esc(MODE_RU[ctx.modeName] || ctx.modeName)} · сменить</span></div></button>`
    : `<button class="mapchip empty" data-act="picker">Выбрать карту</button>`;

  const turnText = !act ? "Драфт заполнен"
    : actType === "ban" ? "Сейчас: <b>бан</b>"
    : actType === "us" ? `Сейчас: <b>наш пик ${num(...act)}</b>`
    : `Сейчас: <b>пик врага ${num(...act)}</b> — нажмите, кого взяли`;

  // Список бойцов, отсортированный под текущий ход.
  const used = usedIds();
  let scored = brawlers.map(b => {
    if (!m) return { b, v: 0, info: null };
    if (actType === "us" || actType === null) { const s = scoreFor(b, ctx); return { b, v: s.total, info: s }; }
    const v = threatFor(b, { ...ctx, allies: ctx.allies });
    return { b, v, info: null };
  });
  if (m) scored.sort((x, y) => y.v - x.v || x.b.name.localeCompare(y.b.name));

  const advTitle = actType === "ban" ? "Советую забанить" : actType === "them" ? "Скорее всего возьмут" : "Советую взять";
  const adv = m ? scored.filter(x => !used.has(x.b.id)).slice(0, 6) : [];
  const advHTML = adv.map(x => {
    const reasons = x.info ? x.info.reasons.slice(0, 3) : [];
    return `<button class="adv" data-act="pick" data-id="${x.b.id}">
      <div class="top"><img src="${esc(x.b.img)}" alt=""><div><b>${esc(x.b.name)}</b>
      <span class="pts">${x.v.toFixed(1).replace(".0", "")}</span></div></div>
      ${reasons.length ? `<ul>${reasons.map(r => `<li>${esc(r)}</li>`).join("")}</ul>` : ""}
      ${buildHTML(x.b)}</button>`;
  }).join("");

  const classes = [...new Set(brawlers.map(b => b.cls))].filter(c => CLASS_RU[c]);
  const chips = [["all", "Все"], ...classes.map(c => [c, CLASS_RU[c]])]
    .map(([c, t]) => `<button class="chip ${D.cls === c ? "on" : ""}" data-act="cls" data-c="${esc(c)}">${t}</button>`).join("");

  const shown = scored.filter(x => D.cls === "all" || x.b.cls === D.cls);
  const grid = shown.map(x => {
    const s = m ? `<span class="s ${x.v < 0 ? "neg" : ""}">${Math.round(x.v)}</span>` : "";
    return `<button class="bb ${used.has(x.b.id) ? "used" : ""}" data-act="pick" data-id="${x.b.id}">
      <img src="${esc(x.b.img)}" alt="" loading="lazy">${s}${esc(x.b.name)}</button>`;
  }).join("");

  el.innerHTML = `
    <div class="dbar">
      ${mapBtn}
      <div class="seg">
        <button class="${D.weFirst ? "on us" : ""}" data-act="first" data-v="1">Мы первые</button>
        <button class="${!D.weFirst ? "on them" : ""}" data-act="first" data-v="0">Они первые</button>
      </div>
      <button class="reset" data-act="reset">Сброс</button>
    </div>
    <div class="board">
      <div class="row"><span class="lbl">Баны</span>${D.bans.map((_, i) => slotHTML("bans", i)).join("")}</div>
      <div class="teams">
        <div class="row"><span class="lbl" style="color:var(--us)">Мы</span>${D.us.map((_, i) => slotHTML("us", i, num("us", i))).join("")}</div>
        <div class="row"><span class="lbl" style="color:var(--them)">Они</span>${D.them.map((_, i) => slotHTML("them", i, num("them", i))).join("")}</div>
      </div>
      <div class="turn">${turnText}</div>
    </div>
    ${m ? `<div class="note" style="margin:0 0 6px">${advTitle}:</div><div class="advice">${advHTML}</div>`
        : `<div class="card" style="margin-bottom:10px">Сначала выберите карту — тогда появятся советы и очки.</div>`}
    <div class="chips">${chips}</div>
    <div class="bgrid">${grid}</div>`;
}

function buildHTML(b) {
  const bd = Object.entries(R.builds || {}).find(([n]) => key(n) === b.key)?.[1];
  if (!bd) return "";
  const icon = (list, name) => {
    const it = list.find(x => key(x.name) === key(name));
    return it ? `<img src="${esc(it.imageUrl)}" alt="" title="${esc(it.name)}">` : "";
  };
  return `<div class="build">${bd.starPower ? icon(b.starPowers, bd.starPower) : ""}${bd.gadget ? icon(b.gadgets, bd.gadget) : ""}
    ${bd.hyper ? '<span class="tag r">гипер</span>' : ""}</div>`;
}

// Выбор карты для драфта
function renderPicker() {
  const ov = document.getElementById("overlay");
  if (!pickerMode) { ov.innerHTML = ""; document.body.style.overflow = ""; return; }
  document.body.style.overflow = "hidden";
  const modes = R.draftModes || Object.keys(MODE_RU);
  const ranked = new Set(rankedEntries().filter(r => r.m).map(r => r.m.id));
  const nowIds = new Set(events.active.map(e => e.id));
  const maps = Object.values(mapsById)
    .filter(m => m.gameMode && m.gameMode.name === pickerMode && (!m.disabled || ranked.has(m.id)) && findMapInMode(m.name, pickerMode) === m)
    .sort((a, b) => (ranked.has(b.id) - ranked.has(a.id)) || (nowIds.has(b.id) - nowIds.has(a.id)) || a.name.localeCompare(b.name));
  ov.innerHTML = `<div class="overlay">
    <div class="ohead"><h2>Карта для драфта</h2><button class="close" data-act="pclose">Закрыть</button></div>
    <div class="modes">${modes.map(mn => {
      const gi = modeInfo[mn] || {};
      return `<button class="${mn === pickerMode ? "on" : ""}" data-act="pmode" data-m="${esc(mn)}">
        ${gi.imageUrl ? `<img src="${esc(gi.imageUrl)}" alt="">` : ""}${esc(MODE_RU[mn] || mn)}</button>`;
    }).join("")}</div>
    <div class="mgrid">${maps.map(m => `<button class="mb" data-act="pmap" data-id="${m.id}">
      <img src="${esc(m.imageUrl)}" alt="" loading="lazy">${esc(m.name)}<br>
      ${ranked.has(m.id) ? '<span class="tag r">ранговая</span>' : ""}${nowIds.has(m.id) ? '<span class="tag now">сейчас</span>' : ""}
    </button>`).join("") || '<div class="note">Нет карт этого режима</div>'}</div>
  </div>`;
}

// Нажатия
function onDraftClick(t) {
  const a = t.dataset.act;
  if (a === "slot") {
    const s = [t.dataset.g, +t.dataset.i];
    if (D[s[0]][s[1]]) D[s[0]][s[1]] = null;      // нажали на заполненный — очистить
    D.active = s;
  } else if (a === "pick") {
    if (!D.active) return;
    const id = +t.dataset.id;
    if (usedIds().has(id)) return;
    D[D.active[0]][D.active[1]] = id;
    D.active = nextEmpty(D.active);
  } else if (a === "first") {
    D.weFirst = t.dataset.v === "1";
    if (D.active && D.active[0] !== "bans" && !D[D.active[0]][D.active[1]]) D.active = firstEmptyPick();
  } else if (a === "reset") {
    const keep = { mapId: D.mapId, weFirst: D.weFirst };
    D = Object.assign(emptyDraft(), keep);
  } else if (a === "cls") {
    D.cls = t.dataset.c;
  } else if (a === "picker") {
    const m = mapsById[D.mapId];
    pickerMode = (m && m.gameMode && m.gameMode.name) || (R.draftModes || [])[0] || "Gem Grab";
    renderPicker(); return;
  } else return;
  saveDraft(); render();
}
function firstEmptyPick() { return pickOrder().find(s => !D[s[0]][s[1]]) || null; }

function onPickerClick(t) {
  const a = t.dataset.act;
  if (a === "pclose") pickerMode = null;
  else if (a === "pmode") pickerMode = t.dataset.m;
  else if (a === "pmap") { D.mapId = +t.dataset.id; pickerMode = null; saveDraft(); render(); }
  renderPicker();
}

// ---------- Рендер и вкладки ----------
function render() {
  document.querySelectorAll("nav button").forEach(x => x.classList.toggle("on", x.dataset.tab === tab));
  const el = document.getElementById("list");
  if (tab === "draft") renderDraft(el); else renderEvents(el);
}

document.querySelectorAll("nav button").forEach(b => b.onclick = () => {
  tab = b.dataset.tab; store.set("tab", tab); render();
});
document.getElementById("list").addEventListener("click", e => {
  const t = e.target.closest("[data-act]"); if (t && tab === "draft") onDraftClick(t);
});
document.getElementById("overlay").addEventListener("click", e => {
  const t = e.target.closest("[data-act]"); if (t) onPickerClick(t);
});

log("page loaded: " + location.href);
render();
load();
