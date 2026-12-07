import { expect, it } from 'vitest';
import { trialNote } from '../collector/trial-note.ts';

it('напоминание о бесплатных бойцах только при смене сезона', () => {
  expect(trialNote([1, 2, 3, 4, 5, 6], [1, 2, 3, 4, 5, 7])).toBeNull();
  expect(trialNote([1, 2, 3, 4, 5, 6], [7, 8, 9, 10, 11, 12])).toContain('Булл');
  expect(trialNote([], [5, 6, 7])).toContain('Спайк');
  expect(trialNote([1, 2, 3], [])).toBeNull();
});
