// Напоминание проверить бесплатных бойцов сезона: если сборщик увидел новый список, печатает текст задачи для GitHub.
// Ничего не печатает, если список почти не изменился (обычное дрожание между сборами).
import { existsSync, readFileSync } from 'node:fs';
import { NAMES } from '../knowledge/names.ts';

/** Новый сезон: сменилось хотя бы 3 бойца и в новом списке их не меньше 3. */
export function trialNote(before: number[], after: number[]): string | null {
  const a = new Set(before), b = new Set(after);
  const gone = before.filter((x) => !b.has(x)), came = after.filter((x) => !a.has(x));
  if (gone.length + came.length < 3 || after.length < 3) return null;
  const nm = (id: number) => NAMES[id]?.[0] ?? `№${id}`;
  return [
    'Сборщик видит новый список бесплатных бойцов сезона. Проверь его по экрану игры.',
    '',
    `Сейчас: ${after.map(nm).join(', ')}`,
    `Было: ${before.length ? before.map(nm).join(', ') : 'пусто'}`,
    '',
    'Если список неверный: открой сайт с #dev в конце адреса, «Настройки» → «Бесплатные бойцы сезона» → «Изменить». Выключить режим: #nodev.',
  ].join('\n');
}
const trialOf = (f: string): number[] => { try { return existsSync(f) ? (JSON.parse(readFileSync(f, 'utf8')).trial ?? []) : []; } catch { return []; } };
if (process.argv[1]?.endsWith('trial-note.ts')) {
  const [, , before, after] = process.argv;
  const note = before && after ? trialNote(trialOf(before), trialOf(after)) : null;
  if (note) process.stdout.write(note);
}
