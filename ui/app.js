'use strict';
const $ = i => document.getElementById(i);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const copy = x => JSON.parse(JSON.stringify(x));

const ROLES = ['Керри', 'Мид', 'Оффлейн', 'Саппорт 4', 'Саппорт 5'];
const RANKS = ['Рекрут', 'Страж', 'Рыцарь', 'Герой', 'Легенда', 'Властелин', 'Божество', 'Титан'];
const FROM_MMR = [0, 770, 1540, 2310, 3080, 3850, 4620, 5420]; // нижняя граница MMR каждого ранга, примерно
const FLAGS = [['troll', 'Тролль'], ['beer', 'Пиво'], ['fun', 'Фанится'], ['smurf', 'Играет не на свой рейтинг']];
const DEF = [
  ['Лайн', 'Первые десять минут: добивание, размены, волна', 'Ластхит', 'Денаи', 'Размены', 'Контроль волны'],
  ['Механика', 'Руки: скорость, точность, управление героем', 'Реакция', 'Позиционка', 'Микроконтроль', 'Тайминг скиллов'],
  ['Макро', 'Карта, деньги и решения вне драк', 'Фарм', 'Чтение карты', 'Варды и смоки', 'Игра в лейте'],
  ['Драки', 'Что игрок делает, когда сошлись пять на пять', 'Инициация', 'Выбор целей', 'Выживаемость', 'Сейв союзников'],
  ['Драфт', 'Насколько удобен капитану на стадии выбора', 'Пул героев', 'Гибкость ролей', 'Понимание меты', 'Контрпики'],
  ['Команда', 'Общение, лидерство и нервы', 'Коммуникация', 'Шотколлинг', 'Стойкость к тильту', 'Дисциплина']
].map(([name, desc, ...it], g) => ({ id: 'g' + g, name, desc, items: it.map((n, i) => ({ id: 'm' + g + i, name: n })) }));
const demo = (id, name, rank, mmr, roles, heroes, bans, style, title, facts, v) =>
  ({ id, name, rank, mmr, roles, heroes, bans, style, title, facts, m: Object.fromEntries([...v].map((x, i) => ['m' + (i >> 2) + (i % 4), x === 'X' ? 10 : +x])) });
const DEMO = [
  demo('demo1', 'КотБаюн', 'Божество', 5200, [0, 1], 'Juggernaut, Terrorblade, Slark', 'Terrorblade, Slark', 'Жадный керри: забирает лес соперника и не дерётся до второго предмета. Ломается, если давить с пятой минуты.', 'Байбек на фонтане', 'Однажды продал рапиру, чтобы купить варды.', '876886599739486354766457'),
  demo('demo2', 'Филин77', 'Титан', 6900, [4, 3], 'Oracle, Shadow Demon, Rubick', 'Oracle', 'Капитан. Рано ставит глубокие варды и ведёт команду голосом.', 'Глаз Саурона', 'Помнит кулдауны всех ультимейтов на карте.', '587678476697865986879X58'),
  demo('demo3', 'Тазик', 'Легенда', 3700, [2], 'Mars, Tidehunter, Axe', 'Mars', 'Первым заходит в драку, иногда один. Хорош с командой, которая идёт следом.', 'Блинк в пятерых', 'Рекорд: четыре смерти за шесть минут, игра выиграна.', '656655675546967643657486')
];
Object.assign(DEMO[0], { fun: true });
Object.assign(DEMO[2], { beer: true, smurf: true, real_mmr: 5000 });

const S = { mode: 'own', author: false, hasOwn: false, shared: null, sstat: 'wait', templates: [], icons: {}, players: [], groups: DEF, at: { n: 'home' }, past: [], q: '', role: '', sort: 's', a: null, b: null, draft: null, clean: '', err: '' };

// Расчёты
const own = () => S.mode === 'own';
const isDemo = () => !S.players.length;
const all = () => isDemo() ? DEMO : S.players;
const byId = id => all().find(p => p.id === id);
const items = () => S.groups.flatMap(g => g.items);
const val = (p, id) => { const v = +p?.m?.[id]; return v >= 1 && v <= 10 ? Math.round(v) : 0; };
const avg = a => { a = a.filter(Boolean); return a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0; };
const gscore = (p, g) => avg(g.items.map(i => val(p, i.id)));
const total = p => avg(S.groups.map(g => gscore(p, g)));
const grade = v => ['—', 'E', 'E', 'E', 'E', 'D', 'C', 'B', 'A', 'S', 'S+'][Math.round(v)];
const pts = v => v ? Math.round(v * 10) : '—';
const cls = v => v >= 7.5 ? 'hi' : v >= 4.5 ? 'mid' : 'lo';
const fc = v => v ? 'f' + cls(v) : 'fno';
const byName = (a, b) => String(a.name).localeCompare(b.name, 'ru');
const byScore = (a, b) => total(b) - total(a) || byName(a, b);

// Кусочки разметки
const gr = (v, x = '') => `<span class="gr ${fc(v)} ${x}">${grade(v)}</span>`;
const chip = t => `<span class="chip">${esc(t)}</span>`;
const cut = t => String(t ?? '').split(/[,;\n]+/).map(x => x.trim()).filter(Boolean);
const roles = p => (p.roles || []).map(r => ROLES[r]).filter(Boolean);
// Ранг берётся выбранный, а если он не указан, определяется по MMR.
const rankNo = (r, mmr) => RANKS.indexOf(r) + 1 || (mmr ? FROM_MMR.filter(x => mmr >= x).length : 0);
const icon = n => !n ? '' : S.icons[n] ? `<img class="ri" src="${S.icons[n]}" alt="">` : `<span class="ri no" aria-hidden="true">${n}</span>`;
const rating = (r, mmr) => { const n = rankNo(r, +mmr || 0); return n ? `<span class="rt">${icon(n)}${RANKS[n - 1]}${+mmr ? `, ${+mmr} MMR` : ''}</span>` : ''; };
const rank = p => rating(p.rank, p.mmr);
const real = p => p.smurf ? rating(p.real_rank, p.real_mmr) : '';
const trueMmr = p => (p.smurf && +p.real_mmr) || +p.mmr || 0;
const line = p => [esc(roles(p).join(', ')), rank(p)].filter(Boolean).join('<span class="dot">·</span>') || 'Роль не указана';
const flags = (p, short) => FLAGS.filter(([k]) => p[k]).map(([k, t]) => `<span class="chip flag">${k === 'smurf' && real(p) ? `${short ? 'На деле' : 'Настоящий рейтинг'}: ${real(p)}` : t}</span>`).join('');
// Герой показывается портретом. Текст, в котором герой не узнан, остаётся текстом.
const pic = h => `<img src="hero://${h.slug}/" alt="${esc(h.name)}" loading="lazy">`;
const heroPic = t => { const h = heroOf(t); return h ? `<span class="hero" title="${esc(h.name)}">${pic(h)}</span>` : chip(t); };
const heroPics = t => cut(t).map(heroPic).join('');
const seg = (v, x = '') => `<span class="seg ${x}" aria-hidden="true">${Array.from({ length: 10 }, (_, k) => `<i${k < v ? ` style="background:var(--${cls(v)})"` : ''}></i>`).join('')}</span>`;
const demoNote = () => !isDemo() ? '' : !own() ? `<p class="note">${S.sstat === 'error' ? 'Не удалось загрузить общие карточки, возможно, нет интернета.' : 'Общие карточки ещё не опубликованы.'} Пока показаны три вымышленных игрока для примера.</p>` : '<p class="note">Показаны три вымышленных игрока для примера. Они исчезнут, когда вы добавите первого своего.</p>';
const plural = (n, a, b, c) => n % 10 === 1 && n % 100 !== 11 ? a : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? b : c;

let tt;
function toast(t) { $('toast').textContent = t; clearTimeout(tt); tt = setTimeout(() => { $('toast').textContent = ''; }, 4500); }
function ask(title, text, buttons) {
  return new Promise(done => {
    $('dt').textContent = title; $('dp').textContent = text;
    $('db').innerHTML = buttons.map((b, i) => `<button data-i="${i}" class="${b[1] || ''}">${esc(b[0])}</button>`).join('');
    const d = $('dlg'); let r = -1;
    $('db').onclick = e => { const b = e.target.closest('button'); if (b) { r = +b.dataset.i; d.close(); } };
    d.onclose = () => done(r);
    d.showModal(); $('db').firstElementChild.focus();
  });
}
async function save(players, groups) {
  await window.api.save({ version: 1, groups, players });
  S.players = players; S.groups = groups;
}

async function saveTemplates(list) { await window.api.saveTemplates(list); S.templates = list; }

// Общие карточки: что изменилось между опубликованным и своей базой
const rateText = (r, mmr) => { const n = rankNo(r, +mmr || 0); return n ? RANKS[n - 1] + (+mmr ? `, ${+mmr} MMR` : '') : ''; };
const WATCH = [['Ник', p => p.name], ['Рейтинг', p => rateText(p.rank, p.mmr)], ['Настоящий рейтинг', p => p.smurf ? rateText(p.real_rank, p.real_mmr) || 'не указан' : ''], ['Роли', p => roles(p).join(', ')], ['Особенности', p => FLAGS.slice(0, 3).filter(([k]) => p[k]).map(f => f[1]).join(', ')], ['Титул', p => p.title], ['Лучшие герои', p => cut(p.heroes).join(', ')], ['Банить против него', p => cut(p.bans).join(', ')], ['Стиль игры', p => p.style], ['Награды и факты', p => p.facts]];
function diff(a, b) {
  if (!a) return b.players.length ? [{ k: 'first', count: b.players.length }] : [];
  const was = new Map(a.players.map(p => [p.id, p])), is = new Set(b.players.map(p => p.id)), out = [];
  for (const p of b.players) {
    const q = was.get(p.id);
    if (!q) { out.push({ k: 'new', id: p.id, name: p.name }); continue; }
    const s = b.groups.flatMap(g => g.items).map(i => [i.name, val(q, i.id), val(p, i.id)]).filter(x => x[1] !== x[2]);
    const f = WATCH.map(([t, get]) => [t, String(get(q) ?? ''), String(get(p) ?? '')]).filter(x => x[1] !== x[2]);
    if (s.length || f.length) out.push({ k: 'edit', id: p.id, name: p.name, s, f });
  }
  for (const p of a.players) if (!is.has(p.id)) out.push({ k: 'del', id: p.id, name: p.name });
  if (JSON.stringify(a.groups) !== JSON.stringify(b.groups)) out.push({ k: 'metrics' });
  return out;
}
const pending = () => own() && S.author ? diff(S.sstat === 'none' ? null : S.shared, S) : [];
function sum(items) {
  const c = k => new Set(items.filter(i => i.k === k).map(i => i.id)).size, first = items.find(i => i.k === 'first');
  return [first && `первая публикация, игроков: ${first.count}`, c('edit') && `изменено: ${c('edit')}`, c('new') && `добавлено: ${c('new')}`, c('del') && `удалено: ${c('del')}`, items.some(i => i.k === 'metrics') && 'обновлён набор метрик'].filter(Boolean).join(', ');
}
const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
const when = t => { const d = new Date(t); return isNaN(d) ? '' : d.toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }); };
// Файл приходит из интернета, поэтому журнал разбирается так же осторожно, как карточки.
function setShared(raw) {
  try {
    const t = v => String(v ?? '').slice(0, 2000), l = v => Array.isArray(v) ? v : [];
    S.shared = raw ? { ...clean(raw), n: +raw.n || 0, at: t(raw.at), log: l(raw.log).filter(e => e && Array.isArray(e.items)).map(e => ({ n: +e.n || 0, at: t(e.at), items: e.items.filter(Boolean).map(i => ({ k: t(i.k), id: t(i.id), name: t(i.name), count: +i.count || 0, s: l(i.s).filter(Array.isArray).map(x => [t(x[0]), val({ m: { v: x[1] } }, 'v'), val({ m: { v: x[2] } }, 'v')]), f: l(i.f).filter(Array.isArray).map(x => x.slice(0, 3).map(t)) })) })) } : null;
  } catch (e) { S.shared = null; S.sstat = 'error'; }
}
function fromShared() { S.players = S.shared?.players ?? []; S.groups = S.shared?.groups ?? copy(DEF); }
function onShared(s) {
  S.sstat = s.status; setShared(s.data);
  if (!own()) {
    fromShared();
    const items = (S.shared?.log ?? []).filter(e => e.n > s.was).flatMap(e => e.items);
    if (s.was && items.length) { $('news').firstElementChild.textContent = `Карточки обновились. ${cap(sum(items))}`; $('news').hidden = false; }
  }
  if (S.draft || asking()) return;
  if (S.at.id && !byId(S.at.id)) S.at = { n: 'players' };
  const f = document.activeElement?.id, pos = f === 'q' ? $('q').selectionStart : 0;
  if (S.at.n === 'data' && $('key')?.value) return;
  draw(S.at.n === 'home');
  if (f && $(f)) { $(f).focus({ preventScroll: true }); if (f === 'q') $('q').setSelectionRange(pos, pos); }
}

// Навигация
const menu = () => [['players', 'Игроки'], ['compare', 'Сравнение'], ...(own() ? [['metrics', 'Метрики']] : []), ['changes', 'Изменения'], ['data', 'Данные']];
const EDITING = ['edit', 'new', 'template', 'metrics'];
const SECTION = { player: 'players', edit: 'players', new: 'players', template: 'players' };
const dirty = () => !!S.draft && JSON.stringify(S.draft) !== S.clean;
const mark = () => window.api.dirty(dirty());
const asking = () => $('dlg').open;
async function leave() {
  if (dirty()) {
    const r = await ask('Выйти без сохранения?', 'Вы изменили данные, но не сохранили их.', [['Остаться', 'main'], ['Выйти без сохранения', 'bad']]);
    if (r !== 1) return false;
  }
  S.draft = null; S.err = ''; mark(); return true;
}
async function go(n, id, how, t) {
  if (asking() || (!own() && EDITING.includes(n)) || !await leave()) return;
  if (how !== 'replace' && how !== 'back') S.past.push(S.at);
  if (n === 'home') S.past = [];
  S.at = { n, id, t }; draw(true);
}
async function back() {
  if (S.at.n === 'home' || asking()) return;
  if (!await leave()) return;
  let to = S.past.pop() || { n: 'home' };
  while (to.id && to.n !== 'template' && !byId(to.id)) to = S.past.pop() || { n: 'home' };
  S.at = to; draw(true);
}
async function quit() { if (!asking() && await leave()) window.api.quit(); }

function draw(fresh) {
  const { n } = S.at, home = n === 'home';
  $('home').hidden = !home; $('shell').hidden = home;
  if (home) { $('home').innerHTML = screenHome(); if (fresh) $('home').querySelector('nav button').focus(); return; }
  if (fresh && n === 'edit') { S.draft = { ...blank(), ...copy(byId(S.at.id) || { ...S.templates.find(t => t.id === S.at.t), id: null, name: '' }) }; S.clean = JSON.stringify(S.draft); }
  if (fresh && n === 'template') {
    const src = S.templates.find(t => t.id === S.at.id) || { ...byId(S.at.t), id: null, name: '' };
    S.draft = copy(Object.fromEntries(['id', 'name', 'roles', 'heroes', 'bans', 'style', 'm'].map(k => [k, src[k] ?? blank()[k]]))); S.clean = JSON.stringify(S.draft);
  }
  if (fresh && n === 'metrics') { S.draft = copy(S.groups); S.clean = JSON.stringify(S.draft); }
  const on = SECTION[n] || n, wait = pending().length;
  $('side').innerHTML = '<h1>DotaPlayersInfo</h1><button data-go="home">Главное меню<kbd>Esc</kbd></button>' +
    menu().map(([k, t], i) => `<button data-go="${k}"${k === on ? ' aria-current="page"' : ''}>${t}${k === 'changes' && wait ? `<b class="cnt">${wait}</b>` : ''}<kbd>Ctrl+${i + 1}</kbd></button>`).join('') +
    '<button data-act="quit" style="margin-top:auto">Выход</button>';
  const p = byId(S.at.id), up = '<button data-go="players">Игроки</button> / ';
  const where = { players: '<b>Игроки</b>', compare: '<b>Сравнение</b>', metrics: '<b>Метрики</b>', changes: '<b>Изменения</b>', data: '<b>Данные</b>', player: up + `<b>${esc(p?.name)}</b>`, edit: up + `<b>${p ? 'Правка: ' + esc(p.name) : 'Новый игрок'}</b>`, new: up + '<b>Новый игрок: выбор шаблона</b>', template: up + `<b>${S.at.id ? 'Шаблон: ' + esc(S.draft?.name) : 'Новый шаблон'}</b>` }[n];
  const act = own() ? {
    players: '<button class="main" data-go="new">Добавить игрока</button>',
    new: '<button data-go="template">Создать шаблон</button>',
    player: `<button data-act="prev" aria-label="Предыдущий игрок">←</button><button data-act="next" aria-label="Следующий игрок">→</button><button data-act="cmp">Сравнить</button><button data-act="totpl">Сделать шаблон</button>${isDemo() ? '' : '<button class="main" data-act="edit">Редактировать</button>'}`,
    changes: wait ? `<button class="main" id="pub" data-act="publish">Опубликовать</button>` : ''
  }[n] || '' : n === 'player' ? '<button data-act="prev" aria-label="Предыдущий игрок">←</button><button data-act="next" aria-label="Следующий игрок">→</button><button class="main" data-act="cmp">Сравнить</button>' : '';
  $('bar').innerHTML = `<button data-act="back">Назад</button><div class="where">${where}</div>${act}`;
  const y = $('view').scrollTop;
  $('view').innerHTML = { players: screenPlayers, player: () => screenPlayer(p), edit: screenEdit, new: screenNew, template: screenTemplate, compare: screenCompare, metrics: screenMetrics, changes: screenChanges, data: screenData }[n]();
  $('view').scrollTop = fresh ? 0 : y;
  if (n === 'players') tiles();
  if (n === 'data') { fillInfo(); showUpdate(); }
  if (fresh) ((n === 'edit' && !p) || (n === 'template' && !S.at.id) ? $('f-name') : $('view')).focus({ preventScroll: true });
}

// Экраны
function screenHome() {
  const l = [...all()].sort(byScore), n = S.players.length;
  const best = S.groups.map(g => ({ g, p: [...all()].filter(p => gscore(p, g)).sort((a, b) => gscore(b, g) - gscore(a, g))[0] })).filter(x => x.p);
  const wait = pending();
  const hint = { changes: own() && S.author ? (wait.length ? `не опубликовано: ${wait.length}` : 'всё опубликовано') : S.shared ? 'публикация ' + S.shared.n : 'пока нет', players: n ? `${n} ${plural(n, 'игрок', 'игрока', 'игроков')}` : 'пока пусто', compare: 'кто в чём сильнее', metrics: `${items().length} в ${S.groups.length} ${plural(S.groups.length, 'разделе', 'разделах', 'разделах')}`, data: own() ? 'копия и перенос' : 'обновления' };
  return `<section class="menu"><h1>Dota<wbr>Players<wbr>Info</h1><p>Кто на чём играет, в чём силён и что против него банить.</p>
<nav aria-label="Главное меню">${menu().map(([k, t]) => `<button data-go="${k}">${t}<span>${hint[k]}</span></button>`).join('')}${own() ? '<button data-go="new">Добавить игрока<span>Ctrl+N</span></button>' : ''}<button data-act="quit">Выход</button></nav>
<div class="foot">Стрелки выбирают пункт, Enter открывает, F11 разворачивает на весь экран</div></section>
<section class="now">${demoNote()}<div><h2>Рейтинг сервера</h2><div class="rank">${l.slice(0, 5).map((p, i) => `<button data-p="${esc(p.id)}"><span class="num">${i + 1}</span><span><b>${esc(p.name)}</b><small>${line(p)}</small></span><span class="num s ${fc(total(p))}">${pts(total(p))}</span></button>`).join('')}</div></div>
${best.length ? `<div><h2>Лучшие по разделам</h2><div class="best">${best.map(({ g, p }) => `<button data-p="${esc(p.id)}"><small>${esc(g.name)}, ${pts(gscore(p, g))}</small>${esc(p.name)}</button>`).join('')}</div></div>` : ''}</section>`;
}
function screenPlayers() {
  const o = (v, t, c) => `<option value="${v}"${String(c) === String(v) ? ' selected' : ''}>${t}</option>`;
  return `${demoNote()}<div class="tools"><input id="q" type="search" placeholder="Найти по нику или герою" aria-label="Найти игрока" value="${esc(S.q)}"><select id="role" aria-label="Роль">${o('', 'Все роли', S.role)}${ROLES.map((r, i) => o(i, r, S.role)).join('')}</select><select id="sort" aria-label="Порядок">${o('s', 'По баллу', S.sort)}${o('n', 'По имени', S.sort)}${o('m', 'По MMR', S.sort)}</select></div><div class="tiles" id="tiles"></div>`;
}
function tiles() {
  const q = S.q.trim().toLowerCase();
  const h = heroKey(q), plays = p => cut(p.heroes).some(t => t.toLowerCase().includes(q) || (h && (heroOf(t)?.keys ?? []).some(k => k.startsWith(h))));
  const l = all().filter(p => (!q || p.name.toLowerCase().includes(q) || plays(p)) && (S.role === '' || (p.roles || []).includes(+S.role)))
    .sort(S.sort === 'n' ? byName : S.sort === 'm' ? (a, b) => trueMmr(b) - trueMmr(a) || byName(a, b) : byScore);
  $('tiles').innerHTML = l.map(p => `<button class="tile" data-p="${esc(p.id)}"><div class="hd"><h3>${esc(p.name)}</h3><small>${esc(roles(p).join(', ')) || 'Роль не указана'}</small><small>${rank(p) || 'Рейтинг не указан'}</small><span class="num ${fc(total(p))}">${pts(total(p))}</span></div>
<div class="mini">${S.groups.map(g => { const v = gscore(p, g); return `<div><span>${esc(g.name)}</span><i><s style="width:${v * 10}%;background:var(--${cls(v)})"></s></i><b>${pts(v)}</b></div>`; }).join('')}</div>${flags(p) ? `<div class="chips fl">${flags(p, true)}</div>` : ''}</button>`).join('') || '<p class="dim">Никого не нашлось. Измените поиск или роль.</p>';
}
function screenPlayer(p) {
  const it = items().map(i => ({ ...i, v: val(p, i.id) })).filter(i => i.v).sort((a, b) => b.v - a.v);
  const names = (h, a) => a.length ? `<div><h3>${h}</h3><div class="chips">${a.map(i => `<span class="chip">${esc(i.name)} <b class="${fc(i.v)}">${i.v}</b></span>`).join('')}</div></div>` : '';
  const tags = (h, t) => cut(t).length ? `<div><h3>${h}</h3><div class="chips">${heroPics(t)}</div></div>` : '';
  const box = (h, t) => t ? `<div><h3>${h}</h3><p>${esc(t)}</p></div>` : '';
  const t = total(p), body = names('Сильные стороны', it.filter(i => i.v >= 7).slice(0, 3)) + names('Слабые места', it.filter(i => i.v <= 5).slice(-3).reverse()) + tags('Лучшие герои', p.heroes) + tags('Банить против него', p.bans) + box('Стиль игры', String(p.style ?? '').split('\n').filter(x => !/^[^:]+:\s*$/.test(x)).join('\n').trim()) + box('Награды и факты', p.facts);
  return `<section class="top"><div><h2>${esc(p.name)}</h2><div class="chips">${roles(p).map(chip).join('')}${rank(p) ? `<span class="chip">${rank(p)}</span>` : ''}${flags(p)}${p.title ? `<span class="chip ttl">«${esc(p.title)}»</span>` : ''}</div></div><div class="score"><span class="num">${pts(t)}</span>${gr(t)}<p>общий балл из 100</p></div></section>
<section class="sum">${body || '<p class="dim">Подробностей пока нет.</p>'}</section>
<div class="bar h"><div><h2>Оценки по разделам</h2><p class="lead">Раздел считается из 100, каждая метрика из 10</p></div><div class="bar scale"><span>${gr(9)} 8–10, сильно</span><span>${gr(6)} 5–7, нормально</span><span>${gr(3)} 1–4, слабо</span></div></div>
<section class="gs">${S.groups.map(g => { const a = gscore(p, g); return `<div class="g"><div class="gh"><h3>${esc(g.name)}</h3><span class="num">${pts(a)}</span>${gr(a)}${g.desc ? `<p class="lead">${esc(g.desc)}</p>` : ''}</div>${g.items.map(i => { const v = val(p, i.id); return `<div class="r"><span>${esc(i.name)}</span>${seg(v)}<span class="v">${v || '—'}</span>${gr(v)}</div>`; }).join('')}</div>`; }).join('')}</section>`;
}
function screenCompare() {
  const l = [...all()].sort(byName);
  if (l.length < 2) return '<p class="note">Для сравнения нужны хотя бы два игрока.</p>' + (own() ? '<button class="main" data-go="new">Добавить игрока</button>' : '');
  const top = [...all()].sort(byScore);
  if (!byId(S.a)) S.a = top.find(p => p.id !== S.b).id;
  if (!byId(S.b) || S.b === S.a) S.b = top.find(p => p.id !== S.a).id;
  const a = byId(S.a), b = byId(S.b);
  const pick = (k, p, other) => `<div class="side"><select id="c-${k}" aria-label="Игрок">${l.map(x => `<option value="${esc(x.id)}"${x.id === p.id ? ' selected' : ''}${x.id === other.id ? ' disabled' : ''}>${esc(x.name)}</option>`).join('')}</select><div class="bar"><span class="num">${pts(total(p))}</span>${gr(total(p))}<span>${line(p)}</span></div>${flags(p) ? `<div class="chips">${flags(p)}</div>` : ''}${cut(p.bans).length ? `<div class="chips"><span class="dim">Банить:</span>${heroPics(p.bans)}</div>` : ''}</div>`;
  return `${demoNote()}<div class="vs">${pick('a', a, b)}<button data-act="swap" aria-label="Поменять местами">⇄</button>${pick('b', b, a)}</div>
${S.groups.map(g => { const x = gscore(a, g), y = gscore(b, g); return `<section class="g cg"><div class="c t"><span class="num">${pts(x)}</span><h3>${esc(g.name)}</h3><span class="num">${pts(y)}</span></div>${g.items.map(i => { const v = val(a, i.id), w = val(b, i.id), n = (q, win) => `<span class="gr ${fc(q)}${win ? ' win' : ''}">${q || '—'}</span>`; return `<div class="c">${n(v, w && v > w)}${seg(v, 'rev')}<span>${esc(i.name)}</span>${seg(w)}${n(w, v && w > v)}</div>`; }).join('')}</section>`; }).join('')}<p class="dim">Белая рамка отмечает, кто сильнее в метрике.</p>`;
}
const blank = () => ({ id: null, name: '', rank: '', mmr: '', real_rank: '', real_mmr: '', troll: false, beer: false, fun: false, smurf: false, title: '', heroes: '', bans: '', style: '', facts: '', roles: [], m: {} });
function screenNew() {
  const tile = (attr, name, small, extra = '', pics = '') => `<div class="tp"><button class="pick" ${attr}><h3>${esc(name)}</h3><small>${esc(small)}</small>${pics ? `<span class="chips">${pics}</span>` : ''}</button>${extra}</div>`;
  return `<p class="note">Шаблон заполняет роль, стартовые баллы и заготовку описания. Дальше поправьте всё под игрока. Любой шаблон можно изменить или сделать свой, в том числе из готового досье.</p><div class="tiles">${tile('data-t=""', 'Пустая карточка', 'Без роли и оценок')}${S.templates.map(t => tile(`data-t="${esc(t.id)}"`, t.name, [roles(t).join(', ') === t.name ? '' : roles(t).join(', '), `оценок: ${items().filter(i => val(t, i.id)).length}`].filter(Boolean).join(' · '), `<button data-tedit="${esc(t.id)}" aria-label="Изменить шаблон ${esc(t.name)}">Изменить</button>`, heroPics(t.heroes))).join('')}</div>`;
}
const screenTemplate = () => screenEdit(true);
const rankPick = (k, d) => `<label>Ранг<span class="rp"><span id="ri-${k}">${icon(rankNo(d[k], +d[k.replace('rank', 'mmr')] || 0))}</span><select id="f-${k}" data-k="${k}"><option value="">Определить по MMR</option>${RANKS.map(r => `<option${r === d[k] ? ' selected' : ''}>${r}</option>`).join('')}</select></span></label>`;
// Выбор героев: выбранные портретами, поиск и список с картинками под полем
const heroSel = k => cut(S.draft[k]).map((t, i) => { const h = heroOf(t), n = esc(h?.name ?? t); return `<button type="button" class="${h ? 'hero' : 'chip'}" data-hx="${k}" data-i="${i}" title="Убрать: ${n}" aria-label="Убрать: ${n}">${h ? pic(h) : n}<b aria-hidden="true">×</b></button>`; }).join('');
const heroGrid = k => { const has = new Set(cut(S.draft[k]).map(t => heroOf(t)?.slug)); return heroFind($('hi-' + k)?.value ?? '').map(h => `<button type="button" tabindex="-1" data-hs="${k}" data-slug="${h.slug}" aria-pressed="${has.has(h.slug)}">${pic(h)}<span>${esc(h.name)}</span></button>`).join('') || '<p class="dim">Такого героя нет. Попробуйте английское название.</p>'; };
const heroField = (k, label) => `<div class="hf"><label for="hi-${k}">${label}</label><div class="hbox"><span class="hs" id="hs-${k}">${heroSel(k)}</span><input id="hi-${k}" data-hq="${k}" placeholder="Найти героя" autocomplete="off" spellcheck="false" aria-expanded="false" aria-controls="hd-${k}"></div><div class="hlist" id="hd-${k}" hidden></div></div>`;
function heroOpen(k) { for (const x of ['heroes', 'bans']) { const d = $('hd-' + x); if (!d) continue; const on = x === k; if (on && d.hidden) d.innerHTML = heroGrid(x); d.hidden = !on; $('hi-' + x).setAttribute('aria-expanded', on); } }
function heroSet(k, list) { S.draft[k] = list.join(', '); $('hs-' + k).innerHTML = heroSel(k); if (!$('hd-' + k).hidden) for (const b of $('hd-' + k).querySelectorAll('[data-slug]')) b.setAttribute('aria-pressed', list.some(t => heroOf(t)?.slug === b.dataset.slug)); mark(); }
function heroPick(k, slug) {
  const h = HEROES.find(x => x.slug === slug), l = cut(S.draft[k]), i = l.findIndex(t => heroOf(t) === h), inp = $('hi-' + k);
  if (i < 0) l.push(h.name); else l.splice(i, 1);
  if (inp.value) { inp.value = ''; heroSet(k, l); $('hd-' + k).innerHTML = heroGrid(k); $('hd-' + k).scrollTop = 0; } else heroSet(k, l);
  inp.focus({ preventScroll: true });
}
function screenEdit(tpl) {
  const d = S.draft;
  const f = (k, l, x = '') => `<label>${l}<input id="f-${k}" data-k="${k}" value="${esc(d[k])}" ${x}></label>`;
  const ta = (k, l) => `<label>${l}<textarea id="f-${k}" data-k="${k}">${esc(d[k])}</textarea></label>`;
  return `<form class="form"><section class="pnl"><h2>${tpl ? 'Шаблон' : 'Профиль'}</h2><div class="two">${f('name', tpl ? 'Название шаблона' : 'Ник', 'maxlength="40"')}${tpl ? '' : `${f('mmr', 'MMR', 'inputmode="numeric" maxlength="6"')}${rankPick('rank', d)}${f('title', 'Титул', 'maxlength="60"')}`}</div><div class="two hrow">${heroField('heroes', 'Лучшие герои')}${heroField('bans', 'Банить против него')}</div>
<fieldset><legend>Роли</legend>${ROLES.map((r, i) => `<label class="ck"><input type="checkbox" id="f-r${i}" data-r="${i}"${d.roles.includes(i) ? ' checked' : ''}>${r}</label>`).join('')}</fieldset>${tpl ? '' : `<fieldset><legend>Особенности</legend>${FLAGS.map(([k, t]) => `<label class="ck"><input type="checkbox" id="f-${k}" data-f="${k}"${d[k] ? ' checked' : ''}>${t}</label>`).join('')}<div class="two" id="real"${d.smurf ? '' : ' hidden'}>${f('real_mmr', 'Настоящий MMR', 'inputmode="numeric" maxlength="6"')}${rankPick('real_rank', d)}</div></fieldset>`}<div class="two">${ta('style', 'Стиль игры')}${tpl ? '' : ta('facts', 'Награды и факты')}</div></section>
<div><h2 style="font-size:26px">Оценки</h2><p class="lead">Крайнее левое положение означает «нет оценки»: в средний балл она не входит</p></div>
<div class="gs">${S.groups.map(g => `<div class="g"><div class="gh"><h3>${esc(g.name)}</h3>${g.desc ? `<p class="lead">${esc(g.desc)}</p>` : ''}</div>${g.items.map(i => { const v = val(d, i.id); return `<label class="sl"><span>${esc(i.name)}</span><input type="range" min="0" max="10" step="1" id="s-${esc(i.id)}" data-m="${esc(i.id)}" value="${v}"><span class="gr ${fc(v)}">${v || '—'}</span></label>`; }).join('')}</div>`).join('')}</div>
<div class="bar do"><button class="main">${tpl ? 'Сохранить шаблон' : 'Сохранить'}</button><button type="button" data-act="back">Отмена</button><p class="err" id="err" aria-live="polite">${esc(S.err)}</p>${d.id ? `<button type="button" class="bad push" data-act="${tpl ? 'tdel' : 'del'}">Удалить ${tpl ? 'шаблон' : 'игрока'}</button>` : ''}</div></form>`;
}
function screenMetrics() {
  return `<form class="form"><p class="note" style="margin:0">При переименовании поставленные баллы сохраняются. Удалённая метрика исчезает у всех игроков.</p>
${S.draft.map((g, a) => `<section class="pnl mg"><div class="mi"><input id="g-${esc(g.id)}" data-g="${a}" value="${esc(g.name)}" aria-label="Название раздела" placeholder="Название раздела" style="font-weight:600"><button type="button" data-act="gdel" data-g="${a}">Удалить раздел</button></div><input id="d-${esc(g.id)}" data-g="${a}" data-d="1" value="${esc(g.desc)}" aria-label="Подводка к разделу" placeholder="Короткая подводка к разделу" maxlength="90">
${g.items.map((i, b) => `<div class="mi s"><input id="i-${esc(i.id)}" data-g="${a}" data-i="${b}" value="${esc(i.name)}" aria-label="Название метрики" placeholder="Название метрики"><button type="button" data-act="idel" data-g="${a}" data-i="${b}" aria-label="Удалить метрику ${esc(i.name)}">Удалить</button></div>`).join('')}<div style="padding-left:22px"><button type="button" data-act="iadd" data-g="${a}">Добавить метрику</button></div></section>`).join('')}
<div><button type="button" data-act="gadd">Добавить раздел</button></div>
<div class="bar do"><button class="main">Сохранить метрики</button><button type="button" data-act="back">Отмена</button><p class="err" id="err" aria-live="polite">${esc(S.err)}</p></div></form>`;
}
// Журнал изменений
function changeRow(i) {
  if (i.k === 'first') return `<div class="ch"><b>Первая публикация</b><span>игроков: ${i.count}</span></div>`;
  if (i.k === 'metrics') return '<div class="ch"><b>Метрики</b><span>изменился набор разделов или метрик</span></div>';
  const name = byId(i.id) ? `<button data-p="${esc(i.id)}">${esc(i.name)}</button>` : `<b>${esc(i.name)}</b>`;
  if (i.k === 'new') return `<div class="ch">${name}<span class="chip fhi">Новый игрок</span></div>`;
  if (i.k === 'del') return `<div class="ch">${name}<span class="chip flo">Удалён</span></div>`;
  const s = i.s.map(([t, a, b]) => `<span class="chip">${esc(t)} <b class="${b > a ? 'fhi' : 'flo'}">${a || '—'} → ${b || '—'}</b></span>`).join('');
  const f = i.f.map(([t, a, b]) => {
    if (t === 'Лучшие герои' || t === 'Банить против него') { const x = cut(a), y = cut(b), add = y.filter(h => !x.includes(h)), del = x.filter(h => !y.includes(h)); return `<div class="fl2"><span class="dim">${esc(t)}:</span>${add.length ? '<span>добавлены</span>' + heroPics(add.join(',')) : ''}${del.length ? '<span>убраны</span>' + heroPics(del.join(',')) : ''}${add.length || del.length ? '' : '<span>другой порядок</span>'}</div>`; }
    if (t === 'Стиль игры' || t === 'Награды и факты') return `<div class="fl2"><span class="dim">${esc(t)}:</span><span>${b ? 'текст изменён' : 'текст убран'}</span></div>`;
    return `<div class="fl2"><span class="dim">${esc(t)}:</span><span>${esc(a || '—')} → ${esc(b || '—')}</span></div>`;
  }).join('');
  return `<div class="ch">${name}<div>${s ? `<div class="chips">${s}</div>` : ''}${f}</div></div>`;
}
function screenChanges() {
  const w = pending(), log = S.shared?.log ?? [];
  const top = !own() ? '' : !S.author ? '<section class="pnl"><h2>Карточки видите только вы</h2><p class="lead">Чтобы их увидели остальные, подключите публикацию в разделе «Данные».</p><p><button data-go="data">Открыть «Данные»</button></p></section>'
    : w.length ? `<section class="pnl"><h2>Ещё не опубликовано</h2><p class="lead">Остальные увидят это после кнопки «Опубликовать».</p>${w.map(changeRow).join('')}</section>` : '<p class="note">Все изменения опубликованы.</p>';
  return `<div class="log">${top}${log.map(e => `<section class="pnl"><h2>${esc(when(e.at))}</h2><p class="lead">Публикация ${e.n}${e.items.some(i => i.k === 'first') ? '' : ': ' + sum(e.items)}</p>${e.items.map(changeRow).join('')}</section>`).join('') || (own() ? '' : '<p class="note">Публикаций пока не было.</p>')}</div>`;
}
const keyForm = () => `<form class="keyf"><ol><li>Создайте на GitHub пустой публичный репозиторий <b>DotaPlayersInfo-cards</b>. <button type="button" data-link="repo">Создать репозиторий</button></li><li>Создайте ключ. Repository access: «Only select repositories» и только DotaPlayersInfo-cards. Permissions: Contents, «Read and write». <button type="button" data-link="key">Создать ключ</button></li><li>Вставьте ключ сюда. Он хранится зашифрованным на этом компьютере. Никому его не показывайте.<div class="bar"><input id="key" type="password" autocomplete="off" placeholder="github_pat_…" aria-label="Ключ GitHub"><button class="main">Подключить</button></div></li></ol><p class="err" id="err" aria-live="polite"></p></form>`;
function sharePanels() {
  const s = S.shared ? `Публикация ${S.shared.n}, ${esc(when(S.shared.at))}.` : 'Публикаций пока не было.';
  const st = { error: ' Проверить обновления не удалось, показано загруженное раньше.', key: ' Ключ не подходит или истёк: отключите его и подключите новый.' }[S.sstat] ?? '';
  if (!own()) return `<section class="pnl"><h2>Общие карточки</h2><p class="dim">${s}${st} Новые карточки загружаются сами, программа проверяет их каждые 10 минут.</p><button data-act="scheck">Проверить</button></section>${S.hasOwn ? '<section class="pnl"><h2>Своя база</h2><p class="dim">На этом компьютере есть ваши собственные карточки. Их видите только вы.</p><button data-act="toown">Открыть свою базу</button></section>' : ''}<details class="pnl"><summary>Вход для автора карточек</summary>${keyForm()}</details>`;
  if (S.author) return `<section class="pnl"><h2>Публикация подключена</h2><p class="dim">${s}${st} Изменения видят остальные только после кнопки «Опубликовать» в разделе «Изменения».</p><button data-go="changes">Открыть «Изменения»</button></section><section class="pnl"><h2>Ключ публикации</h2><p class="dim">После отключения публиковать с этого компьютера нельзя. Карточки и база останутся.</p><button data-act="unkey">Отключить ключ</button></section>`;
  return `<section class="pnl keyp"><h2>Показать карточки остальным</h2><p class="lead">Карточки будут открыты всем в интернете, а менять их сможете только вы.</p>${keyForm()}</section><section class="pnl"><h2>Общие карточки</h2><p class="dim">${s}${st} При просмотре ваша база не меняется.</p><button data-act="toview">Смотреть общие</button></section>`;
}
function screenData() {
  return `<div class="data">${sharePanels()}${own() ? `<section class="pnl"><h2>Сохранить копию</h2><p class="dim">Все игроки, оценки, метрики и шаблоны в одном файле. Его можно передать другому человеку с этой программой.</p><button data-act="export">Сохранить в файл</button></section>
<section class="pnl"><h2>Загрузить из файла</h2><p class="dim">Программа спросит, заменить текущих игроков или добавить к ним.</p><button data-act="import">Выбрать файл</button></section>` : ''}
<section class="pnl"><h2>Где лежат данные</h2><p class="path dim" id="info">…</p><button data-act="folder">Открыть папку</button></section>
<section class="pnl"><h2 id="uv">Версия</h2><p class="dim" id="ut" aria-live="polite"></p><button id="ub" data-act="check">Проверить</button></section>
<section class="pnl keys"><h2>Горячие клавиши</h2>${[['Esc', 'назад, а затем в главное меню'], [`Ctrl+1 … Ctrl+${menu().length}`, 'разделы'], ...(own() ? [['Ctrl+N', 'новый игрок'], ['Ctrl+S', 'сохранить правку']] : []), ['Ctrl+F', 'поиск игрока'], ['← и →', 'соседний игрок в досье'], ['F11', 'на весь экран']].map(([k, t]) => `<kbd>${k}</kbd><span>${t}</span>`).join('')}</section></div>`;
}
// Обновления программы
let upd = { status: 'off' }, updLater = false;
const updText = () => ({ off: 'Обновления работают только в установленной программе.', checking: 'Проверяю…', none: 'У вас последняя версия.', loading: `Скачиваю версию ${upd.version}: ${upd.percent}%`, ready: `Версия ${upd.version} скачана. Она встанет при перезапуске или закрытии программы.`, error: 'Не удалось проверить обновления. Возможно, нет интернета. Программа работает как обычно.' }[upd.status]);
function showUpdate(s) {
  if (s) upd = s;
  $('upd').hidden = upd.status !== 'ready' || updLater;
  $('upd').firstElementChild.textContent = `Готова новая версия ${upd.version}`;
  if ($('ut')) { $('ut').textContent = updText(); $('ub').textContent = upd.status === 'ready' ? 'Перезапустить' : 'Проверить'; $('ub').dataset.act = upd.status === 'ready' ? 'install' : 'check'; $('ub').hidden = upd.status === 'off'; }
}
async function fillInfo() {
  try { const i = await window.api.info(); if ($('info')) $('info').textContent = `База данных: ${i.file}. Копия за каждый день правок хранится рядом, в папке backups (сейчас ${i.backups}).`; if ($('uv')) $('uv').textContent = 'Версия ' + i.version; } catch (e) { /* строка останется пустой */ }
}

// Действия
const fail = (t, el) => { S.err = t; $('err').textContent = t; if (el) $(el).focus(); };
async function connect() {
  const k = $('key').value.trim(), b = $('key').nextElementSibling;
  if (!k) return fail('Вставьте ключ.', 'key');
  b.textContent = 'Проверяю…'; b.disabled = true;
  try { const st = await window.api.shareConnect(k); setShared(st.data); } catch (e) { b.textContent = 'Подключить'; b.disabled = false; return fail('Не подключено: ' + e.message + '.', 'key'); }
  await window.api.shareMode('own'); await loadAll();
  // Новый компьютер автора: своей базы ещё нет, берём опубликованные карточки.
  if (!S.players.length && S.shared?.players.length) { await save(S.shared.players, S.shared.groups); await window.api.shareAdopt(); }
  toast('Публикация подключена'); draw(true);
}
async function submit() {
  if (S.at.n === 'data') return $('key') && connect();
  if (S.at.n === 'edit') {
    const d = copy(S.draft); d.name = d.name.trim();
    if (!d.name) return fail('Впишите ник игрока.', 'f-name');
    if (!d.smurf) d.real_mmr = d.real_rank = '';
    for (const k of ['mmr', 'real_mmr']) {
      const v = String(d[k]).replace(/\s/g, '');
      if (v && !/^\d+$/.test(v)) return fail('MMR нужно записать числом.', 'f-' + k);
      d[k] = v ? +v : '';
    }
    if (S.players.some(p => p.id !== d.id && p.name.toLowerCase() === d.name.toLowerCase())) return fail('Игрок с таким ником уже есть.', 'f-name');
    const old = d.id; d.id = d.id || uid();
    try { await save(old ? S.players.map(p => p.id === old ? d : p) : [...S.players, d], S.groups); } catch (e) { return fail('Не сохранилось: ' + e.message); }
    S.draft = null; S.err = ''; mark(); toast('Сохранено');
    while (S.past.at(-1)?.n === 'new' || (S.past.at(-1)?.n === 'player' && S.past.at(-1).id === d.id)) S.past.pop();
    S.at = { n: 'player', id: d.id }; draw(true);
  } else if (S.at.n === 'template') {
    const d = copy(S.draft); d.name = d.name.trim();
    if (!d.name) return fail('Впишите название шаблона.', 'f-name');
    if (S.templates.some(t => t.id !== d.id && t.name.toLowerCase() === d.name.toLowerCase())) return fail('Шаблон с таким названием уже есть.', 'f-name');
    const old = d.id; d.id = d.id || uid();
    try { await saveTemplates(old ? S.templates.map(t => t.id === old ? d : t) : [...S.templates, d]); } catch (e) { return fail('Не сохранилось: ' + e.message); }
    S.draft = null; S.err = ''; mark(); toast('Шаблон сохранён'); S.at = S.past.pop() || { n: 'new' }; draw(true);
  } else if (S.at.n === 'metrics') {
    const c = S.draft.map(g => ({ ...g, name: g.name.trim(), desc: (g.desc || '').trim(), items: g.items.map(i => ({ ...i, name: i.name.trim() })).filter(i => i.name) })).filter(g => g.name || g.items.length);
    if (c.some(g => !g.name)) return fail('У одного из разделов нет названия.');
    if (!c.some(g => g.items.length)) return fail('Нужна хотя бы одна метрика.');
    try { await save(S.players, c); } catch (e) { return fail('Не сохранилось: ' + e.message); }
    S.err = ''; toast('Метрики сохранены'); draw(true); mark();
  }
}
// Файл мог быть изменён руками, поэтому берём только то, что понимаем.
function clean(x) {
  const t = v => typeof v === 'string' || typeof v === 'number' ? String(v) : '';
  if (!x || !Array.isArray(x.players)) throw new Error('это не файл досье');
  const groups = (Array.isArray(x.groups) ? x.groups : []).filter(g => g && Array.isArray(g.items)).map(g => ({ id: t(g.id) || uid(), name: t(g.name) || 'Раздел', desc: t(g.desc ?? DEF.find(d => d.id === g.id)?.desc), items: g.items.filter(i => i && t(i.name)).map(i => ({ id: t(i.id) || uid(), name: t(i.name) })) }));
  const players = x.players.filter(p => p && t(p.name).trim()).map(p => ({ ...blank(), ...Object.fromEntries(['name', 'rank', 'title', 'heroes', 'bans', 'style', 'facts', 'real_rank'].map(k => [k, t(p[k])])), ...Object.fromEntries(FLAGS.map(([k]) => [k, p[k] === true])), real_mmr: +p.real_mmr > 0 ? Math.round(+p.real_mmr) : '', id: t(p.id) || uid(), mmr: +p.mmr > 0 ? Math.round(+p.mmr) : '', roles: (Array.isArray(p.roles) ? p.roles : []).filter(r => ROLES[r]), m: Object.fromEntries(Object.entries(p.m && typeof p.m === 'object' ? p.m : {}).filter(([, v]) => +v >= 1 && +v <= 10).map(([k, v]) => [k, Math.round(+v)])) }));
  const templates = (Array.isArray(x.templates) ? x.templates : []).filter(q => q && t(q.name).trim()).map(q => ({ id: t(q.id) || uid(), name: t(q.name).trim(), roles: (Array.isArray(q.roles) ? q.roles : []).filter(r => ROLES[r]), heroes: t(q.heroes), bans: t(q.bans), style: t(q.style), m: Object.fromEntries(Object.entries(q.m && typeof q.m === 'object' ? q.m : {}).filter(([, v]) => +v >= 1 && +v <= 10).map(([k, v]) => [k, Math.round(+v)])) }));
  // Повторы ключей и ников база не примет: второму игроку с тем же ником дописываем номер.
  const seen = new Set(), names = new Set();
  const own = o => { if (seen.has(o.id)) o.id = uid(); seen.add(o.id); };
  for (const g of groups) { own(g); g.items = g.items.filter(i => !seen.has('m:' + i.id) && seen.add('m:' + i.id)); }
  for (const p of players) {
    if (seen.has('p:' + p.id)) p.id = uid(); seen.add('p:' + p.id);
    const base = p.name.trim(); p.name = base;
    for (let k = 2; names.has(p.name.toLowerCase()); k++) p.name = `${base} (${k})`;
    names.add(p.name.toLowerCase());
  }
  return { groups: groups.length ? groups : copy(DEF), players, templates };
}
async function bringIn() {
  const raw = await window.api.importFile(); if (!raw) return;
  const x = clean(raw), n = x.players.length;
  if (!n) throw new Error('в файле нет игроков');
  let r = 0;
  if (S.players.length) r = await ask('Как загрузить?', `В файле ${n} ${plural(n, 'игрок', 'игрока', 'игроков')}, у вас ${S.players.length}. При замене текущие игроки и метрики пропадут. При добавлении игроки с тем же ником обновятся, а недостающие метрики появятся.`, [['Добавить', 'main'], ['Заменить всё', 'bad'], ['Отмена']]);
  if (r === 2 || r === -1) return;
  const fresh = x.templates.filter(q => !S.templates.some(z => z.id === q.id || z.name.toLowerCase() === q.name.toLowerCase()));
  if (fresh.length) await saveTemplates([...S.templates, ...fresh]);
  if (!S.players.length || r === 1) await save(x.players, x.groups);
  else {
    const same = (a, b) => a.id === b.id || a.name.toLowerCase() === b.name.toLowerCase();
    const groups = copy(S.groups), have = new Set(items().map(i => i.id));
    for (const g of x.groups) {
      const add = g.items.filter(i => !have.has(i.id)); if (!add.length) continue;
      const to = groups.find(q => q.id === g.id); if (to) to.items.push(...add); else groups.push({ ...g, items: add });
    }
    const players = S.players.map(p => { const q = x.players.find(z => same(z, p)); if (!q) return p; const full = Object.fromEntries(Object.entries(q).filter(([, v]) => v !== '' && v !== false && v?.length !== 0)); return { ...p, ...full, id: p.id, m: { ...p.m, ...q.m } }; });
    await save([...players, ...x.players.filter(z => !S.players.some(p => same(z, p)))], groups);
  }
  toast(`Загружено игроков: ${n}`); draw(true);
}
async function loadAll() {
  const st = await window.api.shareState();
  Object.assign(S, { mode: st.mode, author: st.author, hasOwn: st.own, sstat: st.status }); setShared(st.data);
  S.templates = await window.api.templates();
  const { data, legacy, note } = await window.api.load();
  if (note) toast(note);
  if (own()) {
    const x = data ? clean(data) : { players: [], groups: copy(DEF) };
    if (legacy) { await save(x.players, x.groups); toast('Данные из прошлой версии перенесены в базу'); }
    S.players = x.players; S.groups = x.groups;
  } else {
    if (!S.shared) { const r = await Promise.race([window.api.shareCheck(), new Promise(ok => setTimeout(ok, 5000))]); if (r) { S.sstat = r.status; setShared(r.data); } }
    fromShared();
  }
}
async function publish() {
  const b = $('pub'), idle = () => { if ($('pub')) { $('pub').disabled = false; $('pub').textContent = 'Опубликовать'; } };
  b.disabled = true; b.textContent = 'Проверяю…';
  try {
    if (!S.players.length) throw new Error('в базе нет игроков');
    const st = await window.api.shareCheck(); S.sstat = st.status; setShared(st.data);
    if (st.status === 'key') throw new Error('ключ не подходит или истёк. Подключите новый в разделе «Данные»');
    if (st.status === 'error') throw new Error('нет связи с GitHub');
    const list = pending(); if (!list.length) { toast('Всё уже опубликовано'); return draw(true); }
    if (await ask('Опубликовать карточки?', `${cap(sum(list))}. Карточки будут открыты всем в интернете.`, [['Опубликовать', 'main'], ['Отмена']]) !== 0) return idle();
    $('pub').textContent = 'Публикую…';
    const body = { groups: S.groups, players: S.players, items: list };
    let r = await window.api.sharePublish(body);
    if (r.conflict) {
      if (await ask('Опубликовано не с этого компьютера', 'На GitHub лежат карточки, которые вы отправили не отсюда. Если продолжить, они заменятся карточками с этого компьютера.', [['Отмена', 'main'], ['Заменить', 'bad']]) !== 1) return idle();
      r = await window.api.sharePublish(body, true);
      if (r.conflict) throw new Error('карточки прямо сейчас меняются с другого компьютера. Попробуйте ещё раз');
    }
    S.sstat = r.status; setShared(r.data); toast('Опубликовано. Остальные увидят это в течение 10–15 минут'); draw(true);
  } catch (e) { idle(); throw e; }
}
const step = d => { const l = [...all()].sort(byScore), i = l.findIndex(p => p.id === S.at.id); if (l.length > 1) go('player', l[(i + d + l.length) % l.length].id, 'replace'); };
const ACT = {
  back, quit, prev: () => step(-1), next: () => step(1),
  edit: () => go('edit', S.at.id),
  cmp: () => { S.a = S.at.id; if (S.b === S.a) S.b = null; go('compare'); },
  swap: () => { [S.a, S.b] = [S.b, S.a]; draw(); },
  del: async () => {
    const p = byId(S.draft.id);
    if (await ask(`Удалить игрока ${p.name}?`, 'Карточка и все оценки пропадут.', [['Оставить', 'main'], ['Удалить', 'bad']]) !== 1) return;
    try { await save(S.players.filter(x => x.id !== p.id), S.groups); } catch (e) { return fail('Не удалилось: ' + e.message); }
    S.draft = null; mark(); S.past = [{ n: 'home' }]; S.at = { n: 'players' }; toast('Игрок удалён'); draw(true);
  },
  totpl: () => go('template', null, '', S.at.id),
  tdel: async () => {
    const d = S.templates.find(t => t.id === S.draft.id);
    if (await ask(`Удалить шаблон «${d.name}»?`, 'Игроки, созданные по нему, останутся.', [['Оставить', 'main'], ['Удалить', 'bad']]) !== 1) return;
    try { await saveTemplates(S.templates.filter(t => t.id !== d.id)); } catch (e) { return fail('Не удалилось: ' + e.message); }
    S.draft = null; mark(); S.at = S.past.pop() || { n: 'new' }; toast('Шаблон удалён'); draw(true);
  },
  gdel: b => { S.draft.splice(+b.dataset.g, 1); draw(); mark(); },
  idel: b => { S.draft[+b.dataset.g].items.splice(+b.dataset.i, 1); draw(); mark(); },
  iadd: b => { const id = uid(); S.draft[+b.dataset.g].items.push({ id, name: '' }); draw(); $('i-' + id).focus(); mark(); },
  gadd: () => { const id = uid(); S.draft.push({ id, name: '', desc: '', items: [] }); draw(); $('g-' + id).focus(); mark(); },
  export: async () => { if (isDemo()) return toast('Сначала добавьте хотя бы одного игрока'); const f = await window.api.exportFile({ version: 1, groups: S.groups, players: S.players, templates: S.templates }); if (f) toast('Копия сохранена: ' + f); },
  import: bringIn,
  folder: () => window.api.folder(),
  publish,
  scheck: async b => { b.textContent = 'Проверяю…'; const st = await window.api.shareCheck(); S.sstat = st.status; setShared(st.data); fromShared(); toast(st.status === 'ok' ? 'Карточки свежие' : st.status === 'none' ? 'Карточки ещё не опубликованы' : 'Не удалось проверить, возможно, нет интернета'); draw(); },
  toview: async () => { await window.api.shareMode('view'); await loadAll(); S.past = []; S.at = { n: 'players' }; draw(true); },
  toown: async () => { await window.api.shareMode('own'); await loadAll(); S.past = []; S.at = { n: 'players' }; draw(true); },
  unkey: async () => {
    if (await ask('Отключить ключ?', 'Чтобы снова публиковать, понадобится вставить ключ ещё раз. Удалить сам ключ можно в настройках GitHub.', [['Оставить', 'main'], ['Отключить', 'bad']]) !== 1) return;
    await window.api.shareDisconnect(); S.author = false; draw(true);
  },
  news: () => { $('news').hidden = true; return go('changes'); },
  nonews: () => { $('news').hidden = true; },
  check: () => window.api.updateCheck(),
  later: () => { updLater = true; showUpdate(); },
  install: async () => { if (await leave()) window.api.updateInstall(); }
};
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-go],[data-act],[data-p],[data-t],[data-tedit],[data-hx],[data-hs],[data-link]'); if (!b || asking()) return;
  try {
    if (b.dataset.go) await go(b.dataset.go);
    else if (b.dataset.p) await go('player', b.dataset.p);
    else if (b.dataset.t !== undefined) await go('edit', null, '', b.dataset.t);
    else if (b.dataset.link) await window.api.link(b.dataset.link);
    else if (b.dataset.hs) heroPick(b.dataset.hs, b.dataset.slug);
    else if (b.dataset.hx) { const k = b.dataset.hx, l = cut(S.draft[k]); l.splice(+b.dataset.i, 1); heroSet(k, l); }
    else if (b.dataset.tedit) await go('template', b.dataset.tedit);
    else await ACT[b.dataset.act](b);
  } catch (err) { toast('Не получилось: ' + err.message); }
});
document.addEventListener('submit', e => { e.preventDefault(); submit(); });
$('view').addEventListener('input', e => {
  const t = e.target, d = t.dataset;
  if ($('err')?.textContent) { S.err = ''; $('err').textContent = ''; }
  if (d.hq) { heroOpen(d.hq); $('hd-' + d.hq).innerHTML = heroGrid(d.hq); $('hd-' + d.hq).scrollTop = 0; return; }
  if (t.id === 'q') { S.q = t.value; tiles(); }
  else if (t.id === 'role') { S.role = t.value; tiles(); }
  else if (t.id === 'sort') { S.sort = t.value; tiles(); }
  else if (t.id === 'c-a' || t.id === 'c-b') { S[t.id.slice(2)] = t.value; draw(); $(t.id).focus(); }
  else if (S.at.n === 'edit' || S.at.n === 'template') {
    if (d.k) {
      S.draft[d.k] = t.value;
      for (const k of ['rank', 'real_rank']) if ($('ri-' + k)) $('ri-' + k).innerHTML = icon(rankNo(S.draft[k], parseInt(String(S.draft[k.replace('rank', 'mmr')]).replace(/\s/g, ''), 10) || 0));
    }
    else if (d.f) { S.draft[d.f] = t.checked; $('real').hidden = !S.draft.smurf; }
    else if (d.r) S.draft.roles = ROLES.map((_, i) => i).filter(i => $('f-r' + i).checked);
    else if (d.m) { if (+t.value) S.draft.m[d.m] = +t.value; else delete S.draft.m[d.m]; const n = t.nextElementSibling; n.textContent = +t.value || '—'; n.className = 'gr ' + fc(+t.value); }
    mark();
  } else if (S.at.n === 'metrics' && d.g !== undefined) {
    const g = S.draft[+d.g]; if (d.d) g.desc = t.value; else (d.i !== undefined ? g.items[+d.i] : g).name = t.value; mark();
  }
});
// Список героев открывается при входе в поле и закрывается, когда из него ушли.
$('view').addEventListener('focusin', e => { if (e.target.dataset.hq) heroOpen(e.target.dataset.hq); else if (!e.target.closest('.hf')) heroOpen(null); });
document.addEventListener('pointerdown', e => { if (!e.target.closest('.hf')) heroOpen(null); else if (e.target.dataset?.hq) heroOpen(e.target.dataset.hq); });
// Портрет не загрузился: показываем название.
document.addEventListener('error', e => { const i = e.target; if (i.tagName !== 'IMG' || !i.src.startsWith('hero:')) return; const box = i.closest('.hero'); if (box) box.classList.add('txt'); i.replaceWith(Object.assign(document.createElement('span'), { className: 'nopic', textContent: i.alt })); }, true);
document.addEventListener('keydown', e => {
  if (asking()) return;
  const hk = e.target.dataset?.hq;
  if (hk) {
    if (e.key === 'Enter' && !e.ctrlKey) { e.preventDefault(); const h = e.target.value.trim() && heroFind(e.target.value)[0]; if (h) heroPick(hk, h.slug); return; }
    if (e.key === 'Backspace' && !e.target.value) { const l = cut(S.draft[hk]); if (l.pop()) heroSet(hk, l); return; }
    if (e.key === 'Escape' && !$('hd-' + hk).hidden) { e.preventDefault(); heroOpen(null); return; }
  }
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName), c = e.ctrlKey && !e.altKey, k = e.code;
  const stop = f => { e.preventDefault(); f(); };
  if (e.key === 'Escape') return stop(back);
  if (e.altKey && e.key === 'ArrowLeft') return stop(back);
  if (c && /^Digit[1-9]$/.test(k) && menu()[+k[5] - 1]) return stop(() => go(menu()[+k[5] - 1][0]));
  if (c && k === 'KeyN') return stop(() => go('new'));
  if (c && k === 'KeyS') return stop(submit);
  if (c && k === 'KeyF') return stop(async () => { if (S.at.n !== 'players') await go('players'); $('q')?.select(); });
  if (typing || c || e.altKey) return;
  if (S.at.n === 'player' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) return stop(() => step(e.key === 'ArrowLeft' ? -1 : 1));
  if (S.at.n === 'home' && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
    const l = [...$('home').querySelectorAll('nav button')], i = l.indexOf(document.activeElement);
    return stop(() => l[(i + (e.key === 'ArrowDown' ? 1 : i < 0 ? 0 : -1) + l.length) % l.length].focus());
  }
});
window.api.onClosing(quit);
window.api.onBack(back);
window.api.onUpdate(showUpdate);
window.api.onShared(onShared);
window.api.updateState().then(showUpdate).catch(() => {});

(async () => {
  try { await loadAll(); } catch (e) { toast('Не удалось прочитать данные: ' + e.message); }
  draw(true);
  // Иконки могут скачиваться при первом запуске, поэтому экран их не ждёт.
  window.api.ranks().then(x => { S.icons = x; if (!S.draft) draw(S.at.n === 'home'); else for (const k of ['rank', 'real_rank']) if ($('ri-' + k)) $('ri-' + k).innerHTML = icon(rankNo(S.draft[k], +S.draft[k.replace('rank', 'mmr')] || 0)); }).catch(() => {});
})();
