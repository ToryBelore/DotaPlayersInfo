// Обновления: программа сама скачивает новую версию из релизов GitHub и ставит её при перезапуске или закрытии.
// Адрес репозитория подставляет сборка (файл app-update.yml рядом с программой).
const { app } = require('electron');
const fs = require('fs');
const path = require('path');

let tell = () => {}, updater = null, now = { status: 'off' };
const set = s => { now = s; tell(s); };
const ready = () => now.status === 'ready' || now.status === 'loading';

function start(fn) {
  tell = fn;
  const dev = process.env.DOSSIER_UPDATE_CONFIG;
  if (!dev && !(app.isPackaged && fs.existsSync(path.join(process.resourcesPath, 'app-update.yml')))) return;
  updater = require('electron-updater').autoUpdater;
  if (dev) { updater.forceDevUpdateConfig = true; updater.updateConfigPath = dev; }
  updater.autoDownload = true;
  updater.autoInstallOnAppQuit = true;
  updater.on('checking-for-update', () => { if (!ready()) set({ status: 'checking' }); });
  updater.on('update-not-available', () => set({ status: 'none' }));
  updater.on('update-available', i => set({ status: 'loading', version: i.version, percent: 0 }));
  updater.on('download-progress', p => set({ status: 'loading', version: now.version, percent: Math.floor(p.percent) }));
  updater.on('update-downloaded', i => set({ status: 'ready', version: i.version }));
  updater.on('error', () => { if (now.status !== 'ready') set({ status: 'error' }); });
  setTimeout(check, 3000);
  setInterval(check, 4 * 3600 * 1000);
}
async function check() {
  if (updater && !ready() && now.status !== 'checking') try { await updater.checkForUpdates(); } catch (e) { /* причина уже пришла событием error */ }
  return now;
}
module.exports = { start, check, state: () => now, install: () => { if (now.status === 'ready') updater.quitAndInstall(true, true); } };
