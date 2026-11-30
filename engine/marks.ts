// Ручные отметки бойцов: сильнее любой статистики и работают без единого матча.
export type Mark = 'my' | 'no';
export type Marks = Readonly<Record<number, Mark>>;
/** Насколько отметка «мой боец» поднимает совет, в логитах: около 2,5 п.п. */
export const MY = 0.1;
/** Отметки поверх доступности и поправок. Действуют только на слот самого игрока. */
export function applyMarks(ids: number[], m: Marks, allowed: boolean[] | null, bonus: number[] | null): { allowed: boolean[] | null; bonus: number[] | null } {
  if (!ids.some((id) => m[id])) return { allowed, bonus };
  return { allowed: ids.map((id, i) => (allowed?.[i] ?? true) && m[id] !== 'no'), bonus: ids.map((id, i) => (bonus?.[i] ?? 0) + (m[id] === 'my' ? MY : 0)) };
}
/** Нажатие на бойца в списке: обычный, мой, не предлагать, снова обычный. */
export const nextMark = (m: Mark | undefined): Mark | undefined => (!m ? 'my' : m === 'my' ? 'no' : undefined);
export function withMark(m: Marks, id: number, v: Mark | undefined): Marks { const n: Record<number, Mark> = { ...m }; if (v) n[id] = v; else delete n[id]; return n; }
/** Что прочитано из браузера: чужое и испорченное отбрасываем. */
export function cleanMarks(x: unknown): Marks {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return {};
  return Object.fromEntries(Object.entries(x).filter(([k, v]) => /^\d{1,4}$/.test(k) && (v === 'my' || v === 'no'))) as Marks;
}
