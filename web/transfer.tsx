import { useState } from 'preact/hooks';
import { L } from '../engine/i18n.ts';
import { exportData, importData } from '../engine/transfer.ts';
/** Перенести тег, отметки и выученные портреты в другое окно или браузер. */
export function Transfer() {
  const [bad, setBad] = useState(false);
  const save = () => { const a = document.createElement('a'), u = URL.createObjectURL(new Blob([exportData((k) => localStorage.getItem(k))], { type: 'application/json' })); a.href = u; a.download = 'draft-transfer.json'; a.click(); setTimeout(() => URL.revokeObjectURL(u), 10_000); };
  const open = async (f: File | undefined) => {
    if (!f) return; const d = f.size < 32_000_000 ? importData(await f.text()) : null; if (!d) return setBad(true);
    try { for (const [k, v] of Object.entries(d)) localStorage.setItem(k, v); } catch { return setBad(true); }
    location.reload();
  };
  return <section class="plist"><h2>{L('Перенос в другой браузер', 'Move to another browser')}</h2><p class="sub">{L('Файл хранит твой тег, историю, отметки, выученные портреты и ключ, которым можно удалить историю. Никому его не отправляй, после переноса удали. Загрузка заменит данные в этом браузере.', 'The file holds your tag, history, marks, learned portraits and the key that can delete your history. Do not send it to anyone and delete it afterwards. Loading replaces the data in this browser.')}</p>
    <div class="chips"><button class="act ghost" onClick={save}>{L('Сохранить в файл', 'Save to a file')}</button><label class="act ghost file">{L('Загрузить из файла', 'Load from a file')}<input type="file" accept=".json,application/json" onChange={(e) => void open(e.currentTarget.files?.[0])} /></label></div>
    {bad && <p class="err" role="alert">{L('Это не файл переноса или он повреждён. Ничего не изменилось.', 'This is not a transfer file or it is damaged. Nothing was changed.')}</p>}</section>;
}
