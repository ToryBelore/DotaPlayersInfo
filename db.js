// Хранилище: база SQLite в одном файле. Наружу отдаёт и принимает тот же вид данных,
// с которым работает интерфейс: { version, groups: [...], players: [...] }.
const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

const ROLES = ['Керри', 'Мид', 'Оффлейн', 'Саппорт 4', 'Саппорт 5'];
const FIELDS = ['name', 'rank', 'mmr', 'title', 'heroes', 'bans', 'style', 'facts', 'real_rank', 'real_mmr'];
const FLAGS = ['troll', 'beer', 'fun', 'smurf'];
const COLS = [...FIELDS, ...FLAGS];
const KEEP = 30;

// Готовые шаблоны по ролям: важные для роли метрики начинаются с 7, остальные с 5.
const READY = [
  { id: 't0', name: 'Керри', roles: [0], strong: 'm00 m03 m20 m23 m32' },
  { id: 't1', name: 'Мид', roles: [1], strong: 'm00 m01 m02 m10 m31' },
  { id: 't2', name: 'Оффлейн', roles: [2], strong: 'm02 m03 m11 m21 m30' },
  { id: 't3', name: 'Саппорт 4', roles: [3], strong: 'm02 m21 m22 m30 m50' },
  { id: 't4', name: 'Саппорт 5', roles: [4], strong: 'm11 m21 m22 m33 m50' }
].map(({ strong, ...t }) => ({ ...t, heroes: '', bans: '', style: 'Сильнее всего: \nСлабее всего: \nКак играть против: ',
  m: Object.fromEntries([0, 1, 2, 3, 4, 5].flatMap(g => [0, 1, 2, 3].map(i => `m${g}${i}`)).map(k => [k, strong.split(' ').includes(k) ? 7 : 5])) }));

// Каждый элемент переводит базу на следующую версию. Старые элементы не менять, новые дописывать в конец.
const MIGRATIONS = [`
CREATE TABLE metric_group (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', sort_order INTEGER NOT NULL);
CREATE TABLE metric (
  id TEXT PRIMARY KEY, group_id TEXT NOT NULL REFERENCES metric_group(id) ON DELETE CASCADE,
  name TEXT NOT NULL, sort_order INTEGER NOT NULL);
CREATE TABLE player (
  id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE, rank TEXT, mmr INTEGER CHECK (mmr >= 0),
  title TEXT, heroes TEXT, bans TEXT, style TEXT, facts TEXT);
CREATE TABLE role (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE);
CREATE TABLE player_role (
  player_id TEXT NOT NULL REFERENCES player(id) ON DELETE CASCADE,
  role_id INTEGER NOT NULL REFERENCES role(id), PRIMARY KEY (player_id, role_id));
CREATE TABLE score (
  player_id TEXT NOT NULL REFERENCES player(id) ON DELETE CASCADE,
  metric_id TEXT NOT NULL REFERENCES metric(id) ON DELETE CASCADE,
  value INTEGER NOT NULL CHECK (value BETWEEN 1 AND 10), PRIMARY KEY (player_id, metric_id));
CREATE TABLE score_history (
  id INTEGER PRIMARY KEY, player_id TEXT NOT NULL REFERENCES player(id) ON DELETE CASCADE,
  metric_id TEXT NOT NULL REFERENCES metric(id) ON DELETE CASCADE,
  old_value INTEGER, new_value INTEGER, changed_at TEXT NOT NULL);
CREATE INDEX score_history_player ON score_history (player_id, metric_id, changed_at);
${ROLES.map((r, i) => `INSERT INTO role VALUES (${i}, '${r}');`).join('\n')}
`, `
ALTER TABLE player ADD COLUMN real_rank TEXT;
ALTER TABLE player ADD COLUMN real_mmr INTEGER CHECK (real_mmr >= 0);
${FLAGS.map(f => `ALTER TABLE player ADD COLUMN ${f} INTEGER NOT NULL DEFAULT 0 CHECK (${f} IN (0, 1));`).join('\n')}
CREATE TABLE template (id TEXT PRIMARY KEY, name TEXT NOT NULL, sort_order INTEGER NOT NULL, data TEXT NOT NULL);
${READY.map(({ id, name, ...d }, i) => `INSERT INTO template VALUES ('${id}', '${name}', ${i}, '${JSON.stringify(d)}');`).join('\n')}
`];

const today = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-'); };

function connect(file, back) {
  const db = new DatabaseSync(file);
  try {
    db.exec('PRAGMA foreign_keys = ON');
    if (db.prepare('PRAGMA quick_check').get().quick_check !== 'ok') throw new Error('файл повреждён');
    const from = db.prepare('PRAGMA user_version').get().user_version;
    if (from > MIGRATIONS.length) { const e = new Error('База создана более новой версией программы. Обновите программу.'); e.newer = true; throw e; }
    // Перед изменением устройства базы откладываем копию прежней.
    if (from > 0 && from < MIGRATIONS.length) {
      const copy = path.join(back, `before-v${MIGRATIONS.length}.db`);
      if (!fs.existsSync(copy)) db.prepare('VACUUM INTO ?').run(copy);
    }
    for (let v = from; v < MIGRATIONS.length; v++) {
      db.exec('BEGIN');
      try { db.exec(MIGRATIONS[v]); db.exec(`PRAGMA user_version = ${v + 1}`); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; }
    }
    return db;
  } catch (e) { db.close(); throw e; }
}

function open(dir, oldDir = dir) {
  const file = path.join(dir, 'dossier.db'), legacy = path.join(oldDir, 'players.json'), back = path.join(dir, 'backups');
  fs.mkdirSync(back, { recursive: true });
  const daily = () => fs.readdirSync(back).filter(f => /^\d{4}-\d\d-\d\d\.db$/.test(f)).sort();
  let db, note = '', changed = false;

  try { db = connect(file, back); } catch (e) {
    // Занятый файл или база из новой версии целы: трогать их нельзя.
    if (e.newer || !/malformed|not a database|повреждён|corrupt/i.test(e.message)) throw e;
    const broken = `dossier-broken-${Date.now()}.db`;
    fs.renameSync(file, path.join(dir, broken));
    fs.rmSync(file + '-journal', { force: true });
    for (const f of ['last.db', ...daily().reverse()]) {
      try {
        fs.copyFileSync(path.join(back, f), file); db = connect(file, back);
        note = `База была повреждена. Восстановлена копия: ${f === 'last.db' ? 'с последнего закрытия программы' : 'от ' + f.slice(0, 10)}.`;
        break;
      } catch (e2) { fs.rmSync(file, { force: true }); }
    }
    if (!db) { db = connect(file, back); note = `База повреждена, целых копий нет. Она сохранена рядом под именем ${broken}.`; }
  }

  function copyTo(name) {
    const to = path.join(back, name), tmp = to + '.tmp';
    fs.rmSync(tmp, { force: true });
    db.prepare('VACUUM INTO ?').run(tmp);
    fs.renameSync(tmp, to);
  }
  const empty = () => !db.prepare('SELECT 1 FROM metric_group LIMIT 1').get();

  function read() {
    const groups = db.prepare('SELECT id, name, description AS desc FROM metric_group ORDER BY sort_order').all().map(g => ({ ...g, items: [] }));
    const byId = new Map(groups.map(g => [g.id, g]));
    for (const m of db.prepare('SELECT id, group_id, name FROM metric ORDER BY sort_order').all()) byId.get(m.group_id).items.push({ id: m.id, name: m.name });
    const players = db.prepare('SELECT * FROM player ORDER BY rowid').all().map(p => ({ id: p.id, ...Object.fromEntries(FIELDS.map(f => [f, p[f] ?? ''])), ...Object.fromEntries(FLAGS.map(f => [f, !!p[f]])), roles: [], m: {} }));
    const who = new Map(players.map(p => [p.id, p]));
    for (const r of db.prepare('SELECT player_id, role_id FROM player_role ORDER BY role_id').all()) who.get(r.player_id).roles.push(r.role_id);
    for (const s of db.prepare('SELECT player_id, metric_id, value FROM score').all()) who.get(s.player_id).m[s.metric_id] = s.value;
    return { version: 1, groups, players };
  }

  function load() {
    if (!empty()) return { data: read(), note };
    // Первый запуск после перехода с версии 1.0: интерфейс проверит старый файл и сохранит его в базу.
    if (fs.existsSync(legacy)) {
      for (const f of [legacy, path.join(oldDir, 'players-prev.json')]) {
        try { return { data: JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, '')), legacy: true, note }; } catch (e) { /* пробуем предыдущую версию */ }
      }
      return { data: null, note: 'Старый файл players.json не читается. Он остался на месте, база начата с нуля.' };
    }
    return { data: null, note };
  }

  // Меняются только отличающиеся строки, всё одной транзакцией: либо записано целиком, либо ничего.
  function save({ groups, players }) {
    if (!empty() && !fs.existsSync(path.join(back, today() + '.db'))) {
      copyTo(today() + '.db');
      for (const f of daily().slice(0, -KEEP)) fs.rmSync(path.join(back, f), { force: true });
    }
    const drop = (table, ids) => {
      const keep = new Set(ids), del = db.prepare(`DELETE FROM ${table} WHERE id = ?`);
      for (const { id } of db.prepare(`SELECT id FROM ${table}`).all()) if (!keep.has(id)) del.run(id);
    };
    const now = new Date().toISOString();
    db.exec('BEGIN IMMEDIATE');
    try {
      const upG = db.prepare('INSERT INTO metric_group VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET name = excluded.name, description = excluded.description, sort_order = excluded.sort_order');
      const upM = db.prepare('INSERT INTO metric VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET group_id = excluded.group_id, name = excluded.name, sort_order = excluded.sort_order');
      let n = 0;
      groups.forEach((g, i) => { upG.run(g.id, g.name, g.desc || '', i); for (const m of g.items) upM.run(m.id, g.id, m.name, n++); });
      const metrics = new Set(groups.flatMap(g => g.items.map(m => m.id)));
      drop('metric', metrics); drop('metric_group', groups.map(g => g.id));
      drop('player', players.map(p => p.id));
      // Временные имена позволяют двум игрокам обменяться никами, не нарушая уникальность.
      const names = new Map(db.prepare('SELECT id, name FROM player').all().map(p => [p.id, p.name]));
      const free = db.prepare('UPDATE player SET name = ? WHERE id = ?');
      for (const p of players) if (names.has(p.id) && names.get(p.id) !== p.name) free.run('\u0000' + p.id, p.id);
      const upP = db.prepare(`INSERT INTO player (id, ${COLS.join(', ')}) VALUES (?${', ?'.repeat(COLS.length)}) ON CONFLICT(id) DO UPDATE SET ${COLS.map(f => `${f} = excluded.${f}`).join(', ')}`);
      const roles = db.prepare('INSERT INTO player_role VALUES (?, ?)'), noRoles = db.prepare('DELETE FROM player_role WHERE player_id = ?');
      const had = db.prepare('SELECT metric_id, value FROM score WHERE player_id = ?');
      const put = db.prepare('INSERT INTO score VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET value = excluded.value'), del = db.prepare('DELETE FROM score WHERE player_id = ? AND metric_id = ?');
      const log = db.prepare('INSERT INTO score_history (player_id, metric_id, old_value, new_value, changed_at) VALUES (?, ?, ?, ?, ?)');
      for (const p of players) {
        upP.run(p.id, ...FIELDS.map(f => f === 'name' ? p.name : p[f] === '' || p[f] === undefined ? null : p[f]), ...FLAGS.map(f => p[f] ? 1 : 0));
        noRoles.run(p.id); for (const r of new Set(p.roles)) roles.run(p.id, r);
        const old = new Map(had.all(p.id).map(s => [s.metric_id, s.value]));
        for (const id of metrics) {
          const a = old.get(id) ?? null, b = p.m[id] ?? null;
          if (a === b) continue;
          if (b === null) del.run(p.id, id); else put.run(p.id, id, b);
          log.run(p.id, id, a, b, now);
        }
      }
      db.exec('COMMIT'); changed = true;
    } catch (e) { db.exec('ROLLBACK'); throw e; }
  }

  const templates = () => db.prepare('SELECT id, name, data FROM template ORDER BY sort_order').all().map(t => ({ ...JSON.parse(t.data), id: t.id, name: t.name }));
  function saveTemplates(list) {
    db.exec('BEGIN IMMEDIATE');
    try {
      db.exec('DELETE FROM template');
      const put = db.prepare('INSERT INTO template VALUES (?, ?, ?, ?)');
      list.forEach(({ id, name, ...d }, i) => put.run(id, name, i, JSON.stringify(d)));
      db.exec('COMMIT'); changed = true;
    } catch (e) { db.exec('ROLLBACK'); throw e; }
  }

  function close() {
    if (!db) return;
    if (changed) try { copyTo('last.db'); } catch (e) { /* копия необязательна, база уже сохранена */ }
    db.close(); db = null;
  }
  return { load, save, templates, saveTemplates, close, file, info: () => ({ file, backups: daily().length }) };
}

module.exports = { open };
