import { expect, it } from 'vitest';
import { genitive } from '../web/data.ts';

it('имена бойцов в родительном падеже', () => {
  const cases: [string, string][] = [['Булл', 'Булла'], ['Тара', 'Тары'], ['Пэм', 'Пэм'], ['Мистер П', 'Мистера П'], ['Наджия', 'Наджии'], ['Рэй', 'Рэя'], ['Шелли', 'Шелли'], ['Старр Нова', 'Старр Новы'], ['8-Бит', '8-Бита'], ['R-T', 'R-T'], ['Bull', 'Bull']];
  for (const [a, b] of cases) expect(genitive(a)).toBe(b);
});
