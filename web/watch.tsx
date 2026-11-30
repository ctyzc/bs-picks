import { useEffect } from 'preact/hooks';
import { L } from '../engine/i18n.ts';
import type { Kind } from '../engine/scan.ts';
import type { Model } from '../engine/model.ts';
import { nm, seasonMaps } from './data.ts';
import { Face } from './parts.tsx';
import type { Act, DraftState, Slot } from './state.ts';
import { AUTO } from './auto.ts';
import { big, sound, unlock } from './sound.ts';
import { answer, answerMap, canWatch, forget, given, start, stop, useWatch } from './capture.ts';

const slotOf = (k: Kind, i: number): Slot => (k === 'us' || k === 'them' ? { kind: k, i } : { kind: 'ban', i: k === 'banUs' ? i : 3 + i });
const where = (k: Kind, i: number) => ({ us: L('Наш пик', 'Our pick'), them: L('Пик соперника', 'Enemy pick'), banUs: L('Наш бан', 'Our ban'), banThem: L('Бан соперника', 'Enemy ban') })[k] + ' ' + (i + 1);
let autoDone = false;
/** Полоса чтения экрана над драфтом. */
export function Watch({ model, s, act }: { model: Model; s: DraftState; act: (a: Act) => void }) {
  const w = useWatch(), loud = sound.use(), large = big.use();
  useEffect(() => { if (w.seen?.epoch && w.seen !== given.seen) { const was = given.seen; given.seen = w.seen; if (!was || JSON.stringify(was) !== JSON.stringify(w.seen)) act({ t: 'seen', was, now: w.seen }); } }, [w.seen]);
  useEffect(() => { const e = w.seen?.epoch ?? 0; if (w.map !== null && e && given.map !== e) { given.map = e;
    // на экране другая карта: остатки прошлого драфта убираем и заполняем заново по экрану
    if (s.map !== null && s.map !== w.map && w.seen) { act({ t: 'newMap' }); act({ t: 'seen', was: null, now: w.seen }); }
    act({ t: 'map', id: w.map }); } }, [w.map, w.seen?.epoch]);
  // карту, которую выбрали руками, запоминаем по надписи
  useEffect(() => { const e = w.seen?.epoch ?? 0; if (s.map !== null && w.mapUnsure && e && given.map !== e && given.picked !== s.map) { given.map = e; answerMap(s.map); } given.picked = s.map ?? 0; }, [s.map, w.mapUnsure]);
  useEffect(() => { if (AUTO && !autoDone && canWatch()) { autoDone = true; void start(model.ids, seasonMaps(model)); } }, []);
  if (!canWatch()) return null;
  const link = AUTO && w.on !== 'off' && w.link !== 'ok' ? { ask: L('Браузер спрашивает про доступ к приложениям на этом устройстве. Нажми «Разрешить» и отметь «Запомнить».', 'The browser asks about access to apps on this device. Click Allow and tick Remember.'), app: L('Нет связи с «Драфтом». Запусти его или разреши сайту доступ к приложениям на этом устройстве.', 'No connection to Draft. Start it or allow this site to access apps on this device.'), ipad: L('«Драфт» ждёт iPad: включи «Повтор экрана» и выбери Draft Mac.', 'Draft is waiting for the iPad: turn on Screen Mirroring and choose Draft Mac.') }[w.link] : null;
  if (w.on === 'off') return <aside class="watch"><button class="act ghost" onClick={() => start(model.ids, seasonMaps(model))}>{L('Читать с экрана', 'Read the screen')}</button>
    <details><summary>{L('Как это работает', 'How it works')}</summary><ol><li>{L('Подключи iPad к Mac кабелем.', 'Connect the iPad to the Mac with a cable.')}</li><li>{L('Открой QuickTime Player: «Файл», «Новая видеозапись». В меню рядом с кнопкой записи выбери свой iPad. Записывать не надо.', 'Open QuickTime Player: File, New Movie Recording. In the menu next to the record button choose your iPad. You do not need to record.')}</li><li>{L('Сделай окно пошире, нажми «Читать с экрана» и выбери окно QuickTime.', 'Make the window wide, press “Read the screen” and choose the QuickTime window.')}</li></ol><p>{L('Кадры разбираются в этом браузере и никуда не отправляются.', 'Frames are processed in this browser and are not sent anywhere.')}</p></details>
    {w.error === 'fail' && <p role="alert">{L('Не получилось загрузить портреты или открыть захват. Проверь интернет и попробуй ещё раз.', 'Could not load portraits or open the capture. Check your connection and try again.')}</p>}</aside>;
  const live = w.seen?.live;
  return <aside class={'watch on' + (live ? ' live' : '')}>
    <span class="st" role="status">{link ?? (w.on === 'loading' ? L('Готовлю чтение экрана…', 'Preparing screen reading…') : live ? L('Вижу драфт', 'Draft in view') : w.seen?.epoch ? L('Драфт сейчас не виден, прочитанное сохранено', 'Draft is out of view, readings are kept') : L('Жду экран драфта', 'Waiting for the draft screen'))}</span>
    {w.mapUnsure && s.map === null && <span class="st">{L('Карту не узнал, выбери её сам. В следующий раз узнаю.', 'Map not recognized. Choose it and I will know it next time.')}</span>}
    {w.miss > 0 && <span class="st">{L(`Не загрузились портреты: ${w.miss}. Проверяй пики.`, `Portraits not loaded: ${w.miss}. Double-check the picks.`)}</span>}
    <span class="btns"><button aria-pressed={large} onClick={() => big.set(!large)}>{large ? L('Обычный вид', 'Normal view') : L('Крупный вид', 'Large view')}</button><button aria-pressed={loud} onClick={() => { unlock(); sound.set(!loud); }}>{loud ? L('Звук включён', 'Sound on') : L('Звук выключен', 'Sound off')}</button>{w.learned > 0 && <button onClick={forget}>{L(`Забыть ответы (${w.learned})`, `Forget answers (${w.learned})`)}</button>}<button onClick={stop}>{L('Остановить', 'Stop')}</button></span>
    {w.unsure.filter((u) => { const k = slotOf(u.kind, u.i); return (k.kind === 'ban' ? s.bans : s[k.kind])[k.i] === null; }).map((u) => <div key={u.kind + u.i} class="ask"><b>{where(u.kind, u.i)}: {L('кто это?', 'who is this?')}</b>{u.top.map((h) => <button key={h.id} onClick={() => { answer(u, h.id); act({ t: 'fill', s: slotOf(u.kind, u.i), id: h.id }); }}><Face id={h.id} />{nm(h.id)}</button>)}</div>)}
  </aside>;
}
