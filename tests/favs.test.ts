import { describe, expect, it } from 'vitest';
import { cleanFavs, favsOn, MAX_FAVS, toggleFav } from '../engine/favs.ts';

describe('избранное на карте', () => {
  it('добавляет и убирает только на своей карте', () => {
    let f = toggleFav({}, 15000011, 5);
    expect(favsOn(f, 15000011)).toEqual([5]); expect(favsOn(f, 15000005)).toEqual([]);
    f = toggleFav(f, 15000005, 5); expect(favsOn(f, 15000005)).toEqual([5]);
    f = toggleFav(f, 15000011, 5); expect(favsOn(f, 15000011)).toEqual([]); expect(Object.keys(f)).toEqual(['15000005']);
  });
  it('больше предела не добавляет', () => {
    let f = {}; for (let i = 1; i <= MAX_FAVS + 3; i++) f = toggleFav(f, 1, i);
    expect(favsOn(f, 1)).toHaveLength(MAX_FAVS);
  });
  it('испорченное из браузера отбрасывается', () => {
    expect(cleanFavs(null)).toEqual({}); expect(cleanFavs([1])).toEqual({});
    expect(cleanFavs({ 15000011: [5, 5, 'x', -1, 1.5, 7], abc: [1], 15000005: 'no', 15000010: [] })).toEqual({ 15000011: [5, 7] });
  });
});
