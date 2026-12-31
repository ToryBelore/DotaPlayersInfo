const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path');
const { DatabaseSync } = require('node:sqlite');
const { open } = require('../db.js');
const dir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'dossier-'));
const P = (id, name, m = {}, x = {}) => ({ id, name, rank: '', mmr: '', title: '', heroes: '', bans: '', style: '', facts: '', real_rank: '', real_mmr: '', troll: false, beer: false, fun: false, smurf: false, roles: [], m, ...x });
const G = [{ id: 'g0', name: 'Лайн', desc: 'о', items: [{ id: 'a', name: 'А' }, { id: 'b', name: 'Б' }] }, { id: 'g1', name: 'Макро', desc: '', items: [{ id: 'c', name: 'В' }] }];
const rows = (d, q) => { const x = new DatabaseSync(path.join(d, 'dossier.db')); try { return x.prepare(q).all().map(r => ({ ...r })); } finally { x.close(); } };

test('данные возвращаются такими же после закрытия', () => {
  const d = dir(), players = [P('1', "О'Нил <b>", { a: 9, c: 1 }, { mmr: 4100, smurf: true, beer: true, real_mmr: 6000, real_rank: 'Титан', roles: [0, 4], rank: 'Титан', style: 'строка\nвторая' }), P('2', 'Второй')];
  let s = open(d); assert.equal(s.load().data, null); s.save({ groups: G, players }); s.close();
  s = open(d); assert.deepEqual(s.load().data, { version: 1, groups: G, players }); s.close();
});
test('история пишет только изменения, удалённая метрика убирает баллы', () => {
  const d = dir(), s = open(d);
  s.save({ groups: G, players: [P('1', 'А', { a: 5, b: 6 })] });
  s.save({ groups: G, players: [P('1', 'А', { a: 7, b: 6 })] });
  s.save({ groups: G, players: [P('1', 'А', { b: 6 })] });
  assert.deepEqual(rows(d, "SELECT old_value o, new_value n FROM score_history WHERE metric_id = 'a' ORDER BY id"), [{ o: null, n: 5 }, { o: 5, n: 7 }, { o: 7, n: null }]);
  assert.equal(rows(d, "SELECT 1 FROM score_history WHERE metric_id = 'b'").length, 1);
  const g = [{ ...G[0], items: [G[0].items[0]] }]; s.save({ groups: g, players: [P('1', 'А', { b: 6 })] });
  assert.deepEqual(s.load().data.players[0].m, {}); s.close();
});
test('метрику можно перенести в другой раздел, ники можно поменять местами', () => {
  const d = dir(), s = open(d);
  s.save({ groups: G, players: [P('1', 'А', { a: 5 }), P('2', 'Б')] });
  const g = [{ ...G[1], items: [...G[1].items, G[0].items[0]] }];
  s.save({ groups: g, players: [P('1', 'Б', { a: 5 }), P('2', 'А')] });
  const x = s.load().data; assert.deepEqual(x.players.map(p => p.name), ['Б', 'А']); assert.equal(x.players[0].m.a, 5); assert.deepEqual(x.groups, g); s.close();
});
test('ошибка при записи ничего не меняет', () => {
  const d = dir(), s = open(d); s.save({ groups: G, players: [P('1', 'А', { a: 5 })] });
  assert.throws(() => s.save({ groups: G, players: [P('1', 'А', { a: 6 }), P('2', 'Б', { a: 99 })] }));
  assert.throws(() => s.save({ groups: G, players: [P('1', 'А', { a: 6 }), P('2', 'А')] }));
  assert.deepEqual(s.load().data.players, [P('1', 'А', { a: 5 })]); s.close();
});
test('повреждённая база восстанавливается из копии', () => {
  const d = dir(); let s = open(d); s.save({ groups: G, players: [P('1', 'А', { a: 5 })] }); s.close();
  fs.writeFileSync(path.join(d, 'dossier.db'), 'мусор'.repeat(500));
  s = open(d); const r = s.load(); assert.match(r.note, /последнего закрытия/); assert.equal(r.data.players[0].m.a, 5); s.close();
  assert.ok(fs.readdirSync(d).some(f => f.startsWith('dossier-broken-')));
});
test('старый players.json отдаётся на перенос и остаётся на месте', () => {
  const d = dir(), old = { version: 1, groups: G, players: [P('1', 'А', { a: 5 })] };
  fs.writeFileSync(path.join(d, 'players.json'), JSON.stringify(old));
  let s = open(d), r = s.load(); assert.ok(r.legacy); assert.deepEqual(r.data, old); s.save(r.data); assert.ok(!s.load().legacy); s.close();
  assert.ok(fs.existsSync(path.join(d, 'players.json')));
});
test('данные версии 1.0 забираются из старой папки и там остаются', () => {
  const d = dir(), old = dir(), data = { version: 1, groups: G, players: [P('1', 'А', { a: 5 })] };
  fs.writeFileSync(path.join(old, 'players.json'), JSON.stringify(data));
  const s = open(d, old), r = s.load(); assert.ok(r.legacy); s.save(r.data); assert.deepEqual(s.load().data, data); s.close();
  assert.deepEqual(fs.readdirSync(old), ['players.json']);
});
test('база версии 1.1 переходит на новую без потерь, копия прежней откладывается', () => {
  const d = dir(); let s = open(d); s.save({ groups: G, players: [P('1', 'А', { a: 5 })] }); s.close();
  const x = new DatabaseSync(path.join(d, 'dossier.db'));
  x.exec('DROP TABLE template; ' + ['real_rank', 'real_mmr', 'troll', 'beer', 'fun', 'smurf'].map(c => `ALTER TABLE player DROP COLUMN ${c};`).join(' ') + ' PRAGMA user_version = 1'); x.close();
  s = open(d); assert.deepEqual(s.load().data.players, [P('1', 'А', { a: 5 })]); assert.equal(s.templates().length, 5); s.close();
  assert.ok(fs.existsSync(path.join(d, 'backups', 'before-v2.db')));
});
test('шаблоны: пять готовых, свои сохраняются, удалённые не возвращаются', () => {
  const d = dir(); let s = open(d); const t = s.templates();
  assert.deepEqual(t.map(x => x.name), ['Керри', 'Мид', 'Оффлейн', 'Саппорт 4', 'Саппорт 5']); assert.equal(t[0].m.m20, 7); assert.equal(t[0].m.m22, 5); assert.equal(Object.keys(t[0].m).length, 24);
  const own = [t[1], { id: 'z', name: "Мой 'шаблон'", roles: [2], heroes: 'Axe', bans: '', style: '', m: { a: 9 } }];
  s.saveTemplates(own); s.close(); s = open(d); assert.deepEqual(s.templates(), own); s.close();
});
test('базу из более новой версии программа не трогает', () => {
  const d = dir(); let s = open(d); s.save({ groups: G, players: [] }); s.close();
  const x = new DatabaseSync(path.join(d, 'dossier.db')); x.exec('PRAGMA user_version = 99'); x.close();
  assert.throws(() => open(d), /более новой/); assert.ok(!fs.readdirSync(d).some(f => f.includes('broken')));
});
