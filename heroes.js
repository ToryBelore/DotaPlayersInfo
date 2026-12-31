// Портреты героев — графика Valve. В репозитории их нет: программа берёт каждый портрет с сервера игры,
// когда он впервые понадобился, и дальше показывает сохранённый в папке heroes рядом с базой.
const { net, protocol } = require('electron');
const fs = require('fs');
const path = require('path');

const FROM = process.env.DOSSIER_HEROES ? [process.env.DOSSIER_HEROES] : ['cdn.cloudflare', 'cdn.akamai', 'cdn'].map(h => `https://${h}.steamstatic.com/apps/dota2/images/dota_react/heroes/`);
// Сервер может отдать PNG, JPEG или WebP, всё остальное не картинка.
const type = b => b.length < 100 || b.length > 2e6 ? '' : b.toString('latin1', 1, 4) === 'PNG' ? 'image/png' : b[0] === 0xff && b[1] === 0xd8 ? 'image/jpeg' : b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP' ? 'image/webp' : '';
const loading = new Map();

async function load(dir, slug) {
  const file = path.join(dir, slug + '.png');
  try { const b = await fs.promises.readFile(file); if (type(b)) return b; } catch (e) { /* ещё не скачан */ }
  for (const from of FROM) {
    try {
      const r = await net.fetch(from + slug + '.png', { signal: AbortSignal.timeout(15000) });
      const b = r.ok ? Buffer.from(await r.arrayBuffer()) : Buffer.alloc(0);
      if (!type(b)) continue;
      await fs.promises.writeFile(file + '.tmp', b); await fs.promises.rename(file + '.tmp', file);
      return b;
    } catch (e) { /* пробуем следующий сервер */ }
  }
  return null;
}
// Вызвать до готовности приложения.
const register = () => protocol.registerSchemesAsPrivileged([{ scheme: 'hero', privileges: { standard: true, secure: true } }]);
function serve(base) {
  const dir = path.join(base, 'heroes'); fs.mkdirSync(dir, { recursive: true });
  protocol.handle('hero', async req => {
    const slug = new URL(req.url).hostname;
    if (!/^[a-z_]{2,40}$/.test(slug)) return new Response(null, { status: 404 });
    if (!loading.has(slug)) loading.set(slug, load(dir, slug).finally(() => loading.delete(slug)));
    const b = await loading.get(slug);
    return b ? new Response(b, { headers: { 'Content-Type': type(b) } }) : new Response(null, { status: 404 });
  });
}
module.exports = { register, serve };
