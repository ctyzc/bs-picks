import { describe, expect, it } from 'vitest';
import { exportData, importData, KEYS } from '../engine/transfer.ts';
const full: Record<string, string> = { 'bs-acc': '{"mine":{"tag":"#2PP","brawlers":[]},"mates":[null,null]}', 'bs-key': `"${'a'.repeat(32)}"`, 'bs-hist': '{"tag":"2PP","owner":true,"battles":[]}', 'bs-results': '[]', 'bs-marks': '{"1":"no"}', 'bs-scan': '[]', 'bs-trial': '[1]', 'bs-lang': '"ru"', 'bs-auto': 'true' };
const get = (o: Record<string, string>) => (k: string) => o[k] ?? null;
describe('перенос данных', () => {
  it('туда и обратно без потерь', () => { expect(importData(exportData(get(full)))).toEqual(full); expect(Object.keys(full).sort()).toEqual([...KEYS].sort()); });
  it('лишнее не уносит и не принимает', () => { const t = exportData(get({ ...full, other: '"x"', 'bs-draft': '"x"' })); expect(t).not.toContain('other'); expect(t).not.toContain('bs-draft'); expect(importData('{"app":"bs-picks","v":1,"data":{"evil":"1","bs-lang":"\\"en\\""}}')).toEqual({ 'bs-lang': '"en"' }); });
  it('чужой, битый и пустой файл отвергает', () => { for (const x of ['', '{', 'null', '[]', '{"app":"x","v":1,"data":{}}', '{"app":"bs-picks","v":2,"data":{}}', '{"app":"bs-picks","v":1,"data":{}}', '{"app":"bs-picks","v":1,"data":{"bs-lang":"{"}}', ' '.repeat(8_000_001)]) expect(importData(x)).toBe(null); });
  it('значения не той формы пропускает', () => { const bad = { 'bs-acc': '{"mine":{"tag":5},"mates":[]}', 'bs-key': '"zz"', 'bs-hist': '[]', 'bs-results': '{}', 'bs-marks': '[]', 'bs-lang': '"de"', 'bs-auto': '1' }; expect(importData(exportData(get({ ...bad, 'bs-trial': '[]' })))).toEqual({ 'bs-trial': '[]' }); });
});
