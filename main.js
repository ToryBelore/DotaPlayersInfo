const { app, BrowserWindow, Menu, ipcMain, dialog, shell } = require('electron');
const fs = require('fs');
const path = require('path');
const { open } = require('./db');
const updates = require('./updates');
const ranks = require('./ranks');
const heroes = require('./heroes');
const share = require('./share');

heroes.register();

app.setPath('userData', process.env.DOSSIER_DATA || path.join(app.getPath('appData'), 'DotaPlayersInfo'));
const DIR = app.getPath('userData');
// Папка версии 1.0: оттуда один раз забираем players.json.
const OLD = process.env.DOSSIER_OLD || path.join(app.getPath('appData'), 'DossierKlozov');
let win = null, store = null, dirty = false;

const safe = fn => async (e, ...a) => {
  try { return { ok: true, value: await fn(...a) }; } catch (err) { return { ok: false, error: err.message }; }
};
ipcMain.handle('load', safe(() => store.load()));
ipcMain.handle('save', safe(data => store.save(data)));
ipcMain.handle('templates', safe(() => store.templates()));
ipcMain.handle('templates-save', safe(list => store.saveTemplates(list)));
ipcMain.handle('ranks', safe(() => ranks.icons(DIR)));
ipcMain.handle('info', safe(() => ({ ...store.info(), version: app.getVersion() })));
ipcMain.handle('folder', safe(() => shell.openPath(DIR)));
ipcMain.handle('export', safe(async data => {
  const r = await dialog.showSaveDialog(win, { title: 'Сохранить копию', defaultPath: 'DotaPlayersInfo.json', filters: [{ name: 'Данные досье', extensions: ['json'] }] });
  if (r.canceled) return null;
  fs.writeFileSync(r.filePath, JSON.stringify(data, null, 1), 'utf8');
  return r.filePath;
}));
ipcMain.handle('import', safe(async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Открыть файл с игроками', properties: ['openFile'], filters: [{ name: 'Данные досье', extensions: ['json'] }] });
  if (r.canceled) return null;
  try { return JSON.parse(fs.readFileSync(r.filePaths[0], 'utf8').replace(/^\uFEFF/, '')); } catch (e) { throw new Error('это не файл досье'); }
}));
// Режим 'own' — своя база с правкой, 'view' — просмотр общих карточек. Пока режим не выбран, решает наличие своих игроков.
ipcMain.handle('share-state', safe(() => { const own = !!store.load().data?.players?.length, s = share.state(); return { ...s, own, mode: s.mode || (own || s.author ? 'own' : 'view') }; }));
ipcMain.handle('share-mode', safe(m => share.option('mode', m === 'own' ? 'own' : 'view')));
ipcMain.handle('share-check', safe(() => share.check()));
ipcMain.handle('share-connect', safe(k => share.connect(k)));
ipcMain.handle('share-disconnect', safe(() => share.disconnect()));
ipcMain.handle('share-publish', safe((body, force) => share.publish(body, force)));
ipcMain.handle('share-adopt', safe(() => share.adopt()));
const LINKS = {
  repo: 'https://github.com/new?name=' + share.REPO.split('/')[1] + '&visibility=public',
  key: 'https://github.com/settings/personal-access-tokens/new?name=DotaPlayersInfo&target_name=' + share.REPO.split('/')[0] + '&contents=write',
  releases: 'https://github.com/ToryBelore/DotaPlayersInfo/releases/latest'
};
ipcMain.handle('link', safe(k => LINKS[k] && shell.openExternal(LINKS[k])));
ipcMain.handle('update-state', safe(() => updates.state()));
ipcMain.handle('update-check', safe(() => updates.check()));
ipcMain.on('update-install', () => { dirty = false; updates.install(); });
ipcMain.on('dirty', (e, v) => { dirty = !!v; });
ipcMain.on('quit', () => { dirty = false; app.quit(); });

function create() {
  win = new BrowserWindow({
    width: 1280, height: 820, minWidth: 940, minHeight: 620, show: false,
    backgroundColor: '#0e1012', title: 'DotaPlayersInfo',
    // В Windows значок берётся из самого exe, отдельный файл нужен только в Linux.
    ...(process.platform === 'linux' ? { icon: path.join(__dirname, 'build', 'icon.png') } : {}),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false }
  });
  win.loadFile(path.join(__dirname, 'ui', 'index.html'));
  win.once('ready-to-show', () => win.show());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.webContents.on('before-input-event', (e, i) => {
    if (i.type === 'keyDown' && i.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
  });
  win.on('app-command', (e, c) => { if (c === 'browser-backward') win.webContents.send('back'); });
  win.on('close', e => { if (dirty) { e.preventDefault(); win.webContents.send('closing'); } });
  win.on('closed', () => { win = null; });
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(async () => {
    Menu.setApplicationMenu(null);
    try { fs.mkdirSync(DIR, { recursive: true }); store = open(DIR, OLD); } catch (e) {
      const r = await dialog.showMessageBox({ type: 'error', title: 'DotaPlayersInfo', message: e.newer ? 'Запущена старая версия программы' : 'Не удалось открыть базу данных',
        detail: (e.newer ? 'Ваши игроки на месте, но для них нужна новая версия. Скачайте её и установите поверх этой.' : e.message) + '\n\nПапка с данными: ' + DIR, buttons: ['Скачать новую версию', 'Закрыть'], cancelId: 1, noLink: true });
      if (r.response === 0) await shell.openExternal(LINKS.releases);
      return app.exit(1);
    }
    share.open(DIR); heroes.serve(DIR);
    create();
    share.start(s => win?.webContents.send('shared', s));
    updates.start(s => win?.webContents.send('update', s));
  });
  app.on('window-all-closed', () => app.quit());
  app.on('will-quit', () => { try { store?.close(); } catch (e) { /* данные уже записаны */ } });
}
