'use strict';
// Герои: название, имя файла портрета, как их ещё пишут. По прозвищам работает поиск,
// и по ним же узнаются герои, вписанные текстом в прошлых версиях.
const HEROES = `
Abaddon|abaddon|абаддон, аба, абадон
Alchemist|alchemist|алхимик, алх, alch
Ancient Apparition|ancient_apparition|аппарат, апарат, аа, aa, эншент аппаришен
Anti-Mage|antimage|антимаг, ам, am, магина
Arc Warden|arc_warden|арк варден, арк, варден, зет, zet
Axe|axe|акс, топор
Bane|bane|бейн, бэйн, бане
Batrider|batrider|батрайдер, бэтрайдер, бат, бэт, бетрайдер
Beastmaster|beastmaster|бистмастер, бист, бм, bm
Bex|bex|бекс
Bloodseeker|bloodseeker|бладсикер, сикер, бс, bs, seeker
Bounty Hunter|bounty_hunter|баунти хантер, баунти, бх, bh, гондар
Brewmaster|brewmaster|брюмастер, брю, брюва, панда, brew
Bristleback|bristleback|бристлбек, бристлбэк, бристл, брист, ежик, бб, bb
Broodmother|broodmother|брудмазер, бруда, паучиха, brood
Centaur Warrunner|centaur|кентавр, цент, центавр, кентаур
Chaos Knight|chaos_knight|хаос найт, хаос, цк, ck
Chen|chen|чен
Clinkz|clinkz|клинкз, клинкс, бонник
Clockwerk|rattletrap|клокверк, клок, clock
Crystal Maiden|crystal_maiden|кристалка, цмка, цм, cm, кристал мейден, рылай
Dark Seer|dark_seer|дарк сир, дс, ds
Dark Willow|dark_willow|дарк виллоу, вилка, виллоу, willow, dw
Dawnbreaker|dawnbreaker|даунбрейкер, доунбрейкер, донбрейкер, дава, dawn, валора
Dazzle|dazzle|дазл, даззл, дазз
Death Prophet|death_prophet|дес профет, баньша, дп, dp, кробелус, банши
Disruptor|disruptor|дизраптор, дизруптор, диз
Doom|doom_bringer|дум, doom bringer, люцифер
Dragon Knight|dragon_knight|драгон найт, дк, dk, дракон
Drow Ranger|drow_ranger|дров рейнджер, дровка, траксa, тракса, drow
Earth Spirit|earth_spirit|земеля, ерс спирит, эрс спирит, каолин
Earthshaker|earthshaker|шейкер, эртшейкер, ершейкер, shaker, es
Elder Titan|elder_titan|элдер титан, титан, ет, et
Ember Spirit|ember_spirit|эмбер, эмбер спирит, ember, син
Enchantress|enchantress|энчантресс, энча, енча, бэмби, ench
Enigma|enigma|энигма, енигма
Faceless Void|faceless_void|войд, фейслес войд, void, fv
Grimstroke|grimstroke|гримстрок, грим, grim
Gyrocopter|gyrocopter|гирокоптер, гиро, gyro
Hoodwink|hoodwink|худвинк, белка
Huskar|huskar|хускар, хуск
Invoker|invoker|инвокер, инвок, карл
Io|wisp|ио, висп, айо, шар
Jakiro|jakiro|джакиро, жакиро, жак, двухголовый
Juggernaut|juggernaut|джаггернаут, джагернаут, джаггер, джагер, джага, джаг, жагер, юрнеро, jugg
Keeper of the Light|keeper_of_the_light|котл, кипер, kotl, кол
Kez|kez|кез
Kunkka|kunkka|кункка, кунка, адмирал
Largo|largo|ларго
Legion Commander|legion_commander|легион коммандер, легион командер, легион, легионка, лк, lc, legion, лега
Leshrac|leshrac|лешрак, леша
Lich|lich|лич
Lifestealer|life_stealer|лайфстилер, гуля, найкс, naix, ls
Lina|lina|лина
Lion|lion|лион
Lone Druid|lone_druid|лон друид, друид, медведь, лд, ld, силла
Luna|luna|луна
Lycan|lycan|ликан, волк, lycanthrope
Magnus|magnataur|магнус, магнатавр, магнатаур, маг, mag
Marci|marci|марси, марcи
Mars|mars|марс
Medusa|medusa|медуза, дуза, dusa, горгона
Meepo|meepo|мипо, геомансер
Mirana|mirana|мирана, пома, potm
Monkey King|monkey_king|манки кинг, обезьяна, манки, мк, mk, monkey
Morphling|morphling|морфлинг, морф, morph
Muerta|muerta|муэрта, муерта
Naga Siren|naga_siren|нага сирен, нага, naga, сирена
Nature's Prophet|furion|фурион, фура, нп, np, пророк, натурес профет, nature prophet
Necrophos|necrolyte|некрофос, некр, некролит, некра, necro
Night Stalker|night_stalker|найт сталкер, баланар, нс, ns, сталкер
Nyx Assassin|nyx_assassin|никс ассасин, никс, nyx, жук
Ogre Magi|ogre_magi|огр маг, огр, огре, ogre
Omniknight|omniknight|омнинайт, омник, омни, omni
Oracle|oracle|оракл, оракул, нерф
Outworld Devourer|obsidian_destroyer|од, od, аутворлд девоурер, аутворлд, outworld destroyer, дестроер
Pangolier|pangolier|пангольер, панго, панголин, pango
Phantom Assassin|phantom_assassin|фантомка, фантом ассасин, па, pa, мортра, морта
Phantom Lancer|phantom_lancer|фантом лансер, лансер, пл, pl, lancer
Phoenix|phoenix|феникс, птица, фенікс
Primal Beast|primal_beast|праймал бист, праймал, зверь, пб, pb, primal
Puck|puck|пак, пук
Pudge|pudge|пудж, пудге, бучер, мясник
Pugna|pugna|пугна
Queen of Pain|queenofpain|квопа, квоп, qop, акаша, королева боли, квин оф пейн
Razor|razor|рейзор, разор
Riki|riki|рики, рикимару
Ring Master|ringmaster|рингмастер, ринг мастер, ринг, клоун, ringmaster
Rubick|rubick|рубик
Sand King|sand_king|санд кинг, ск, sk, песочник, скорпион
Shadow Demon|shadow_demon|шадоу демон, шд, sd, демон, сд
Shadow Fiend|nevermore|шадоу финд, сф, sf, невермор, шадоуфинд, зф, коллектор
Shadow Shaman|shadow_shaman|шадоу шаман, шаман, раста, расста, rhasta
Silencer|silencer|сайленсер, саленсер, сайленс, сало
Skywrath Mage|skywrath_mage|скайрат маг, скай, скаймаг, sky, скайврат
Slardar|slardar|слардар, слард, рыба, селедка
Slark|slark|сларк
Snapfire|snapfire|снапфаер, снепфаер, снэпфаер, бабка, снап
Sniper|sniper|снайпер, снапер, снайп, кардел
Spectre|spectre|спектра, спектр, спека, spec
Spirit Breaker|spirit_breaker|спирит брейкер, бара, баратрум, бык, sb
Storm Spirit|storm_spirit|шторм, шторм спирит, storm
Sven|sven|свен
Techies|techies|течис, техис, минер, минёр, инженеры, течиз
Templar Assassin|templar_assassin|темпларка, темплар ассасин, та, ta, ланая
Terrorblade|terrorblade|террорблейд, терорблейд, тб, tb, террор
Tidehunter|tidehunter|тайдхантер, тайд, арбуз, tide
Timbersaw|shredder|тимберсо, тимбер, пила, timber, тимберсоу
Tinker|tinker|тинкер, тинк
Tiny|tiny|тини, тайни, камень
Treant Protector|treant|трент, треант, дерево, treant
Troll Warlord|troll_warlord|тролль варлорд, тролль, троль, troll
Tusk|tusk|туск, тускар, таск
Underlord|abyssal_underlord|андерлорд, питлорд, abyssal underlord
Undying|undying|андаинг, андаин, зомби, андайинг
Ursa|ursa|урса, мишка
Vengeful Spirit|vengefulspirit|венга, венджфул спирит, вс, vs, venge
Venomancer|venomancer|веномансер, веник, веном, вено, veno
Viper|viper|вайпер, випер
Visage|visage|визаж, висаж, визажист
Void Spirit|void_spirit|войд спирит, воид спирит, войдспирит
Warlock|warlock|варлок, вл
Weaver|weaver|вивер, виверн жук, ткач
Windranger|windrunner|виндрейнджер, врка, вр, wr, виндра, виндранер, windrunner, алерия
Winter Wyvern|winter_wyvern|винтер виверна, виверна, вв, ww
Witch Doctor|witch_doctor|вич доктор, витч доктор, вд, wd, доктор
Wraith King|skeleton_king|врейс кинг, леорик, вк, wk, скелет, король скелетов, skeleton king, папич
Zeus|zuus|зевс, зеус, зус`.trim().split('\n').map(l => { const [name, slug, also] = l.split('|'); return { name, slug, keys: [name, slug, ...also.split(',')].map(heroKey) }; });

function heroKey(t) { return String(t).toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-яіїє0-9]/g, ''); }
const HERO_BY = new Map(HEROES.flatMap(h => h.keys.map(k => [k, h])));
const heroOf = t => HERO_BY.get(heroKey(t));
// Подходящие под набранное: сначала те, чьё название или прозвище с этого начинается.
function heroFind(t) {
  const q = heroKey(t); if (!q) return HEROES;
  const rank = h => h.keys.includes(q) ? 0 : h.keys.some(k => k.startsWith(q)) ? 1 : h.name.toLowerCase().split(/[\s-]+/).some(w => w.startsWith(q)) ? 2 : q.length > 3 && h.keys.some(k => k.includes(q)) ? 3 : 9;
  return HEROES.map(h => [rank(h), h]).filter(x => x[0] < 9).sort((a, b) => a[0] - b[0]).map(x => x[1]);
}
