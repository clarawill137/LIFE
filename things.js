// 🎒 Вещи Хорая в запросе — только те, что при деле (1.13, её выбор 22.12.2026).
// Хорай шлёт с каждым ответом все вещи с первого дня истории. К восьмисотому посту их сотня: билеты, коробки от переезда,
// съеденный завтрак — и несколько записей об одной и той же коробке, потому что «(9 штук)» и «(8 штук)» для него разные вещи
// (в скобках он понимает только голое число или латиницу). Это восемь тысяч токенов у Claude, и модель читает их сразу после поста.
// В запрос идут: подробно — что трогали только что, что в этой комнате и ключевое; строкой — что в этом доме, что на тех, кто
// в сцене, и о чём сейчас речь; остальное — одной строкой «ещё столько-то не показано». Дойдёт до вещи сцена — вернётся сама.
// Сам Хорай не меняется. Одно исключение — двойники: старую запись той же вещи закрывает новый ответ (sameOps); смахнёшь
// ответ — закрытие откатится вместе с ним.
// Чистые функции: гоняются в node.

const HEAD = /^\[(?:Item List|物品清单|物品清單|アイテムリスト|아이템 목록|Список предметов)\]\s*$/;
const LINE = /^#(\d+)\s+(\S.*)$/;
const low = (t) => String(t || '').toLowerCase().replace(/ё/g, 'е').replace(/[«»"“”„'`]/g, '').replace(/\s+/g, ' ').trim();
/** Основы слов: по пять букв — «кольцо» и «кольца», «костюм» и «костюмы» сходятся. */
const roots = (t) => [...new Set((low(t).match(/[а-яa-z]{4,}/g) || []).map(w => w.slice(0, 5)))];
/** Имя без значка впереди: в списке «🍺Эль», в самих записях «Эль». */
export const plainName = (n) => String(n || '').replace(/^[^\p{L}\p{N}«"(]+/u, '').trim();

// ───────────── одна вещь или две ─────────────

// «Печенье(8 штук)» — сколько; «Сок (вскрыт, осталось полпакета)» — в каком виде. «Снимок (7 нед. 2 дня)», «Фото (1943)» — это уже другая вещь
const COUNT = /\s*[(（]\s*(?:ещё\s+|еще\s+|около\s+|~\s*)?\d[^)）]*[)）]\s*$/i;
const WHEN = /\d\s*(?:-?\s*[а-яё]{0,2}\s*)?(?:нед|дн(?:я|ей|и)|день|мес|год|лет(?![а-яё])|час|мин|век|января|феврал|март|апрел|ма[йя](?![а-яё])|июн|июл|август|сентябр|октябр|ноябр|декабр)|(?:1[6-9]|20)\d{2}|\d{1,2}[.:]\d{2}/i;
const STATE = /\s*[(（](?=[^)）]*(?:вскрыт|открыт|использован|начат|съеден|недоеден|допит|выпит|полупуст|пуст|полон|полн|остал|прокол|остыл))[^)）]*[)）]\s*$/i;
const cutTail = (name, res) => {
    let n = String(name || '').trim();
    for (let k = 0; k < 2; k++) {
        const m = res.map(r => r.exec(n)).find(Boolean);
        if (!m || WHEN.test(m[0]) || m.index < 3) break;
        n = n.slice(0, m.index).trim();
    }
    return low(n);
};
/** Имя вещи без «сколько» и «в каком виде» — для показа. */
export const thingBase = (name) => cutTail(name, [COUNT, STATE]);
const num = (id) => { const n = parseInt(String(id || '').replace(/\D/g, ''), 10); return Number.isFinite(n) ? n : 0; };

/**
 * Старые записи той же вещи: items — вещи Хорая { имя: { _id, holder, _locked } }, fresh — имена, записанные этим постом.
 * Живой остаётся записанная сейчас, иначе — с большим номером. Закреплённое не трогаем. Различие только в виде («вскрыта»,
 * «осталась половина») — двойник, лишь если лежит у тех же: удаление всерьёз, гадать тут нельзя.
 */
export function oldTwins(items, fresh = []) {
    const by = new Map(), now = new Set(fresh);
    for (const [name, v] of Object.entries(items || {})) {
        const pure = plainName(name), key = thingBase(pure);
        if (key.length < 3) continue;
        if (!by.has(key)) by.set(key, []);
        by.get(key).push({ name, id: num(v?._id), lock: !!v?._locked, holder: low(v?.holder), look: cutTail(pure, [COUNT]) !== key });
    }
    const out = [];
    for (const g of by.values()) {
        if (g.length < 2) continue;
        const top = g.reduce((a, x) => { const p = now.has(a.name), q = now.has(x.name); return p !== q ? (q ? x : a) : x.id >= a.id ? x : a; });
        // записаны одним постом — значит, их две: «вино — ей», «вино — ему»
        for (const x of g) if (x !== top && !x.lock && !now.has(x.name) && (!(x.look || top.look) || x.holder === top.holder)) out.push(x.name);
    }
    return out;
}
/** Правки для Летописца: закрыть двойников строками этого ответа — откатятся вместе с ним. */
export const sameOps = (items, fresh) => oldTwins(items, fresh).map(name => ({ op: 'drop', name, twin: true }));

// ───────────── что при деле ─────────────

/** «#012 🍺Эль(25L)[important] | кислый = Хозяйка@погреб» → по частям. */
export function parseThing(line) {
    const m = LINE.exec(String(line || ''));
    if (!m) return null;
    const k = m[2].lastIndexOf(' = ');
    const left = k >= 0 ? m[2].slice(0, k) : m[2], right = k >= 0 ? m[2].slice(k + 3) : '';
    const d = left.indexOf(' | ');
    let name = (d >= 0 ? left.slice(0, d) : left).trim();
    const tag = name.match(/\[([^\]]{2,12})\]$/);
    if (tag) name = name.slice(0, -tag[0].length).trim();
    const at = right.indexOf('@');
    return { id: m[1], n: num(m[1]), name, tag: tag?.[1] || '', desc: d >= 0 ? left.slice(d + 3).trim() : '', holder: (at >= 0 ? right.slice(0, at) : right).trim(), loc: (at >= 0 ? right.slice(at + 1) : '').trim(), raw: String(line) };
}
const KEY = /critical|关键|關鍵|キー|핵심|критич|ключев/i;
// при себе: на теле, в руках, в карманах и сумке
const ON = /(?<![а-яё])(?:на (?:[а-яё-]+ )?(?:н[её]м|ней|теле|себе|ше[ея]|пальц|запяст|рук[еу]|голов|уш|ног|ступн|плеч)|в (?:[а-яё-]+ ){0,2}(?:рук|карман|волос|ух|сумк|рюкзак)|надет|при себе|с собой|под рубаш|пал(?:ец|ьце)|запясть|карман)|on (?:his|her) |in (?:his|her) (?:hand|pocket|bag)|worn/i;
// еда живёт недолго: позавчерашний омлет на кухне — уже не вещь
const FOOD = /[🍎-🍿🥐-🥯🥗-🥚🥛🥞-🥫🥭🧀-🧃🧆🧇☕🍵🥃🥤🧋]|(?<![а-яё])(?:бутерброд|омлет|каш[аиу](?![а-яё])|круассан|шаурм|кофе(?!вар|мол|маш)|какао|суп(?![а-яё])|стейк|завтрак|обед|ужин|выпечк|пирож|сок(?![а-яё])|чай(?![а-яё])|салат|фрукт|чиабатт|хлеб|багет|торт|пицц|перекус|доставка (?:еды|из))/iu;

/**
 * Список вещей в блоке Хорая → только при деле.
 *  o: { loc (место сцены), here (кто в сцене), same(a, b), ago(имя) — сколько постов назад вещь трогали, ask (её последний
 *  пост), talk (проза последних постов), names (имена людей — не повод), max, min }.
 * → { text, was, full, brief, gone, twins } или null: списка нет, он и так короткий или убирать нечего.
 */
export function trimThings(text, o = {}) {
    const L = String(text || '').split('\n');
    const a = L.findIndex(l => HEAD.test(l.trim()));
    if (a < 0) return null;
    const list = [];
    let b = a + 1;
    for (; b < L.length; b++) {
        const t = parseThing(L[b]);
        if (t) { list.push(t); continue; }
        if (!L[b].trim() || /^\s*(?:\[|═)/.test(L[b])) break;
        if (list.length) list[list.length - 1].raw += `\n${L[b]}`;
    }
    if (list.length < (o.min || 15)) return null;
    const agoOf = o.ago || (() => Infinity);
    // двойники — остаётся та запись, которую трогали позже
    const by = new Map();
    for (const t of list) {
        t.ago = agoOf(plainName(t.name));
        t.base = thingBase(plainName(t.name));
        const p = by.get(t.base);
        if (!p || (t.ago !== p.ago ? t.ago < p.ago : t.n >= p.n)) by.set(t.base, t);
    }
    const live = list.filter(t => by.get(t.base) === t);
    const same = o.same || ((x, y) => low(x) === low(y));
    const here = (o.here || []).filter(Boolean);
    // «Город·Дом·Комната»: дом — предпоследнее, комната — последнее
    const parts = String(o.loc || '').split(/\s*[·・›>]\s*/).map(low).filter(Boolean);
    const home = parts.length > 2 ? parts[parts.length - 2] : parts[0] || '', room = parts.length > 1 ? parts[parts.length - 1] : '';
    const nameRoots = new Set((o.names || []).flatMap(roots));
    const df = new Map();
    for (const t of live) { const all = roots(plainName(t.name)); t.of = all.filter(x => nameRoots.has(x)); t.w = all.filter(x => !nameRoots.has(x)); for (const x of t.w) df.set(x, (df.get(x) || 0) + 1); }
    const Qa = new Set(roots(o.ask)), Qt = new Set(roots(o.talk));
    // названа в тексте: редкими словами, а не одним общим («телефон» — у каждого свой: чужой — только если назван и хозяин)
    const said = (t, Q) => { const hit = t.w.filter(x => Q.has(x) && df.get(x) <= 3).length; return hit > 0 && hit >= Math.min(2, t.w.length) && (!t.of.length || t.of.some(x => Q.has(x))); };
    const level = (t) => {
        if (t.ago <= 10 || KEY.test(t.tag)) return 2;
        if (!home) return 1;   // где сцена, Хорай не знает — и судить не по чему: только короче
        const food = FOOD.test(t.name);
        if (food && t.ago > 120) return 0;
        if (said(t, Qa)) return 1;
        if (food && !t.tag && t.ago > 40) return 0;
        const loc = low(t.loc), inHome = !!home && loc.includes(home);
        if (inHome && room && loc.includes(room)) return 2;
        const talked = said(t, Qt);
        if (inHome) return t.ago <= 80 || t.tag || talked ? 1 : 0;
        const who = t.holder.split(/→|->/).pop().split(/\s*(?:&|,|\/|(?<![а-яё])и(?![а-яё])|\band\b)\s*/i).map(x => x.replace(/\([^)]*\)/g, '').trim()).filter(Boolean);
        const mine = who.some(n => here.some(h => same(n, h)));
        if (mine && (ON.test(t.loc) || !t.loc)) return t.ago <= 40 || (talked && t.ago <= 150) ? 1 : 0;
        return talked && t.ago <= 60 ? 1 : 0;
    };
    let kept = live.map(t => ({ t, r: level(t) })).filter(x => x.r > 0);
    const max = o.max || 36;
    if (kept.length > max) { const ok = new Set([...kept].sort((x, y) => y.r - x.r || x.t.ago - y.t.ago || y.t.n - x.t.n).slice(0, max)); kept = kept.filter(x => ok.has(x)); }
    const gone = live.length - kept.length, twins = list.length - live.length;
    if (!gone && !twins && kept.every(x => x.r > 1 || !x.t.desc)) return null;
    const lines = kept.map(({ t, r }) => (r > 1 ? t.raw : `#${t.id} ${t.name}${t.tag ? `[${t.tag}]` : ''} = ${t.holder}${t.loc ? `@${t.loc}` : ''}`));
    lines.push(`(${gone ? `Не показано вещей: ${gone} — они в других местах или давно не при деле. ` : ''}Количество — голым числом при том же названии: «Печенье(8)»; со словом внутри скобок выйдет вторая вещь.)`);
    return { text: [...L.slice(0, a + 1), ...lines, ...L.slice(b)].join('\n'), was: list.length, full: kept.filter(x => x.r > 1).length, brief: kept.filter(x => x.r === 1).length, gone, twins };
}
