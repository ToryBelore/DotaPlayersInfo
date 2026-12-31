// Общие карточки. Автор публикует их в отдельный репозиторий GitHub, остальные программы только читают.
// Право на запись даёт личный ключ автора: он хранится зашифрованным на его компьютере и в код не попадает.
const { net, safeStorage } = require('electron');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const REPO = 'ToryBelore/DotaPlayersInfo-cards', NAME = 'cards.json';
const RAW = process.env.DOSSIER_SHARE_RAW || `https://raw.githubusercontent.com/${REPO}/HEAD/${NAME}`;
const API = process.env.DOSSIER_SHARE_API || `https://api.github.com/repos/${REPO}`;
// Подпись публикаций: служебный адрес GitHub вместо личной почты автора.
const SIGN = { name: 'ToryBelore', email: '183818361+ToryBelore@users.noreply.github.com' };
const EVERY = 10 * 60 * 1000, MAX = 20e6;

let dir, tell = () => {}, now = null, status = 'wait', key = '', busy = null, set = {};
const at = f => path.join(dir, f);
const put = (f, s) => { fs.writeFileSync(at(f + '.tmp'), s); fs.renameSync(at(f + '.tmp'), at(f)); };
// Тот же отпечаток, каким GitHub обозначает содержимое файла.
const sha = t => { const b = Buffer.from(t, 'utf8'); return crypto.createHash('sha1').update(`blob ${b.length}\0`).update(b).digest('hex'); };
function parse(text) {
  if (text.length > MAX) throw new Error('файл карточек слишком большой');
  const d = JSON.parse(text);
  if (!d || !Array.isArray(d.players) || !Array.isArray(d.groups) || !Number.isInteger(d.n)) throw new Error('файл карточек повреждён');
  return d;
}
const say = () => ({ status, data: now?.data ?? null });
const option = (k, v) => { set = { ...set, [k]: v }; put('settings.json', JSON.stringify(set)); };

function open(base) {
  dir = base;
  try { set = JSON.parse(fs.readFileSync(at('settings.json'), 'utf8')) || {}; } catch (e) { set = {}; }
  try { const c = JSON.parse(fs.readFileSync(at('shared.json'), 'utf8')); now = { ...c, data: parse(c.text) }; } catch (e) { now = null; }
  try { key = safeStorage.decryptString(fs.readFileSync(at('publish.key'))); } catch (e) { key = ''; }
}
function start(fn) { tell = fn; setTimeout(check, 1500); setInterval(check, EVERY); }

const ask = (url, o = {}) => net.fetch(url, { cache: 'no-store', ...o, signal: AbortSignal.timeout(20000) });
const auth = k => ({ Authorization: 'Bearer ' + k, 'X-GitHub-Api-Version': '2022-11-28' });
function keep(text, etag) {
  const data = parse(text);
  // Серверы раздачи обновляются не одновременно: более старую публикацию не принимаем.
  if (now && data.n < now.data.n) return false;
  const fresh = !now || sha(now.text) !== sha(text);
  now = { text, etag, data };
  put('shared.json', JSON.stringify({ text, etag }));
  return fresh;
}
function check() {
  return busy ||= (async () => {
    const was = now?.data.n ?? 0;
    try {
      const tag = now?.etag ? { 'If-None-Match': now.etag } : {};
      const r = key ? await ask(`${API}/contents/${NAME}`, { headers: { ...auth(key), Accept: 'application/vnd.github.raw+json' } }) : await ask(RAW, { headers: tag });
      if (r.status === 304) status = 'ok';
      // Автор видит, что репозиторий пуст, и может опубликовать всё заново; у зрителей остаётся загруженное раньше.
      else if (r.status === 404) status = now && !key ? 'ok' : 'none';
      else if (r.status === 401) status = 'key';
      else if (!r.ok) status = 'error';
      else { const fresh = keep(await r.text(), key ? '' : r.headers.get('etag') || ''); status = 'ok'; if (fresh) tell({ ...say(), was }); }
    } catch (e) { status = 'error'; }
    return say();
  })().finally(() => { busy = null; });
}

async function connect(k) {
  k = String(k || '').trim();
  if (!/^[\w-]{20,255}$/.test(k)) throw new Error('это не похоже на ключ GitHub');
  let r;
  try { r = await ask(API, { headers: auth(k) }); } catch (e) { throw new Error('нет связи с GitHub'); }
  if (r.status === 401) throw new Error('ключ не подходит или истёк');
  if (r.status === 404) throw new Error(`репозиторий ${REPO} не найден. Создайте его и откройте к нему доступ ключу`);
  if (!r.ok) throw new Error('GitHub ответил ошибкой ' + r.status);
  if ((await r.json()).permissions?.push === false) throw new Error('у этого аккаунта нет права менять репозиторий');
  key = k;
  if (safeStorage.isEncryptionAvailable()) put('publish.key', safeStorage.encryptString(k));
  return check();
}
function disconnect() { key = ''; fs.rmSync(at('publish.key'), { force: true }); }

// body: { groups, players, items } — items описывает, что изменилось с прошлой публикации.
async function publish(body, force) {
  if (!key) throw new Error('не подключён ключ');
  const no = s => s === 401 ? 'ключ не подходит или истёк' : s === 403 || s === 404 ? 'у ключа нет права записи. Нужно разрешение Contents: Read and write' : 'GitHub ответил ошибкой ' + s;
  let old = null;
  const g = await ask(`${API}/contents/${NAME}`, { headers: { ...auth(key), Accept: 'application/vnd.github.raw+json' } }).catch(() => { throw new Error('нет связи с GitHub'); });
  if (g.ok) old = await g.text(); else if (g.status !== 404) throw new Error(no(g.status));
  if (old !== null && !force && set.base !== sha(old)) return { conflict: true };
  const prev = old === null ? now?.data : parse(old), n = (prev?.n ?? 0) + 1, time = new Date().toISOString();
  const text = JSON.stringify({ version: 1, n, at: time, groups: body.groups, players: body.players, log: [{ n, at: time, items: body.items }, ...(old === null ? [] : prev?.log ?? [])].slice(0, 30) });
  const r = await ask(`${API}/contents/${NAME}`, { method: 'PUT', headers: { ...auth(key), 'Content-Type': 'application/json' }, body: JSON.stringify({ message: `Карточки: публикация ${n}`, author: SIGN, committer: SIGN, content: Buffer.from(text, 'utf8').toString('base64'), ...(old === null ? {} : { sha: sha(old) }) }) }).catch(() => { throw new Error('нет связи с GitHub'); });
  if (r.status === 409 || (r.status === 422 && old !== null)) return { conflict: true };
  if (!r.ok) throw new Error(no(r.status));
  keep(text, ''); status = 'ok'; option('base', sha(text));
  return say();
}
// Опубликованные карточки взяты в базу этого компьютера: дальше публикуем поверх них.
const adopt = () => { if (now) option('base', sha(now.text)); };

module.exports = { REPO, open, start, check, connect, disconnect, publish, adopt, option, state: () => ({ ...say(), author: !!key, mode: set.mode, repo: REPO }) };
