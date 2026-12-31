// Иконки рангов Dota 2 — графика Valve. В репозитории их нет: программа один раз скачивает их
// из открытого проекта OpenDota и хранит в папке ranks рядом с базой. Файлы 1.png … 8.png можно заменить своими.
const { net } = require('electron');
const fs = require('fs');
const path = require('path');

const FROM = process.env.DOSSIER_RANKS || 'https://raw.githubusercontent.com/odota/web/ad3d5c346e760351012d35956858859435a6327a/public/assets/images/dota2/rank_icons/rank_icon_';
const isPng = b => b.length > 100 && b.length < 2e6 && b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));

async function one(dir, n) {
  const file = path.join(dir, n + '.png');
  try { const b = fs.readFileSync(file); if (isPng(b)) return b; } catch (e) { /* ещё не скачана */ }
  try {
    const r = await net.fetch(`${FROM}${n}.png`, { signal: AbortSignal.timeout(20000) });
    const b = r.ok ? Buffer.from(await r.arrayBuffer()) : Buffer.alloc(0);
    if (!isPng(b)) return null;
    fs.writeFileSync(file + '.tmp', b); fs.renameSync(file + '.tmp', file);
    return b;
  } catch (e) { return null; }
}
// Возвращает { 1: 'data:image/png;base64,…', … }. Чего нет, вместо того интерфейс покажет номер ранга.
async function icons(base) {
  const dir = path.join(base, 'ranks'); fs.mkdirSync(dir, { recursive: true });
  const all = await Promise.all([1, 2, 3, 4, 5, 6, 7, 8].map(n => one(dir, n)));
  return Object.fromEntries(all.map((b, i) => [i + 1, b && 'data:image/png;base64,' + b.toString('base64')]).filter(x => x[1]));
}
module.exports = { icons };
