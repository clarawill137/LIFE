// ✦ Кодекс мира (0.81) — энциклопедия God Complex поверх лорбуков: читаешь как книгу, правишь как текст.
// Правда остаётся в лорбуках: сохраняем туда же и тем же безопасным путём, что окно «Лорбуки» (books.js commitEntry:
// свежая книга с сервера → правка только изменённого → запись; при споре — «взять с сервера / моё поверх»).
//  • Разделы: Люди · Места · Организации · События и хронология · Вещи и техника · Способности и Камни · Обычаи и
//    ритуалы · Тайны · Термины; что код не узнал — «Разобрать». Раздел — по названию, ключам, меткам (★, «(СЕКРЕТ)»,
//    «(NPC)», «(арка)»), метке ядра; твоя пометка главнее. Люди собираются по именам: всё о человеке — одной страницей.
//  • Статья: картинка, «кто / что это», текст абзацами, «связано с» (тапом), эпохи и даты ядра, кто знает
//    («Кто что знает»), когда запись срабатывала (📚), откуда: лорбук, канон Marvel, пост №.
//  • Правка по-человечески: текст, ключи чипами, «всегда / по словам / по смыслу / выкл», «рядом с действием / в
//    начале», эпохи и тайна; сырые поля — «как это видит таверна» (окно «Лорбуки»).
//  • Новое из истории: Летописец в своём же запросе замечает новые имена и факты → «Разобрать» и «Новое» у статьи;
//    «Дописать» — умная модель пишет «было → станет», принимаешь / правишь / отклоняешь; ручная правка не перетирается.
//  • На полях: под постом — чипы статей, что в нём звучат; тап — справка, «статья» — сюда.
//  • Голоса мира: документ изнутри мира по статье (досье Щ.И.Т., рапорт С.Н.Р., перехват Гидры…); модели — только
//    по «пустить в историю». Споры: «проверить» — умная модель сверяет с Каноном и связанными статьями.
//  • Пары: всё из «Связей» одной страницей. Спойлеры: по умолчанию видно только то, что ядро пускает в эту эпоху.
// Чтение и правка — без запросов к модели; Летописец — в его обычном запросе; умная модель — только по кнопке.

import { activeBooks, eraVisible } from './lore.js';
import { commitEntry, entrySig, parseKeys, openBooks, freshBook, wiModule, bookCover } from './books.js';
import { knowStore } from './know.js';
import { peopleList, npcImg } from './people.js';
import { canonText } from './canon.js';

let A = null;
export function initKodeks(api) { A = api; }

const esc = (v) => A.esc(v);
const icon = (n, c) => A.icon(n, c);
const str = (v, n = 200) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
const arr = (v) => (Array.isArray(v) ? v : []);
const norm = (s) => String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/[«»"“”„'’`]/g, '').replace(/\s+/g, ' ').trim();
const uid8 = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

export const SECS = [
    ['people', 'Люди', 'users'], ['places', 'Места', 'pin'], ['orgs', 'Организации', 'flag'], ['events', 'События и хронология', 'calendar'],
    ['items', 'Вещи и техника', 'box'], ['powers', 'Способности и Камни', 'gem'], ['customs', 'Обычаи и ритуалы', 'spark'],
    ['secrets', 'Тайны', 'lock'], ['terms', 'Термины', 'book'], ['sort', 'Разобрать', 'layers'],
];
const secName = (id) => (SECS.find(s => s[0] === id) || SECS[SECS.length - 1])[1];
const KIND2SEC = { person: 'people', place: 'places', org: 'orgs', event: 'events', item: 'items', power: 'powers', custom: 'customs', term: 'terms', secret: 'secrets' };

const RX = {
    secrets: /(секрет|тайн[аыу]?\b|\bsecret\b)/i,
    orgs: /(организац|а\.?\s?и\.?\s?м(?![а-яёa-z0-9])|(?<![а-яёa-z0-9])аим(?![а-яёa-z0-9])|\baim\b|щ\.?\s?и\.?\s?т|s\.?h\.?i\.?e\.?l\.?d|гидр|hydra|красн[а-яё]*\s+комнат|red room|мстител|avengers|с\.?\s?н\.?\s?р(?![а-яёa-z0-9])|\bssr\b|старк индастриз|stark industries|ревущ|коммандос|агентств|бюро|корпорац|фракци|банд[аы]|клан(?![а-яёa-z0-9])|орден(?![а-яёa-z0-9])|правительств|сенат|совет(?![а-яёa-z0-9]))/i,
    places: /(город|улиц|квартир|апартамент|(?<![а-яёa-z0-9])дом(?![а-яёa-z0-9])|(?<![а-яёa-z0-9])баз[аы](?![а-яёa-z0-9])|бункер|маяк|остров|стран[аы](?![а-яёa-z0-9])|район|(?<![а-яёa-z0-9])бар(?![а-яёa-z0-9])|кафе|ресторан|клиник|больниц|лаборатор|штаб|бруклин|манхэттен|нью-йорк|бухарест|будапешт|мадрипур|ваканд|вормир|асгард|титан(?![а-яёa-z0-9])|башн|tower|apartment|wakanda|madripoor|vormir|место(?![а-яёa-z0-9])|локац)/i,
    events: /(событи|битв|(?<![а-яёa-z0-9])бой(?![а-яёa-z0-9])|войн[аы]|операци|мисси|свадьб|похорон|хронолог|timeline|таймлайн|\(арка\)|(?<![а-яёa-z0-9])арк[аи](?![а-яёa-z0-9])|щелч|блип|\bsnap\b|\bblip\b|эндгейм|endgame|\b(19|20)\d\d\b|(?<![а-яёa-z0-9])дни(?![а-яёa-z0-9])|(?<![а-яёa-z0-9])день(?![а-яёa-z0-9]))/i,
    items: /(оружи|костюм|брон[яи]|(?<![а-яёa-z0-9])щит(?![а-яёa-z0-9])|протез|артефакт|предмет|устройств|прибор|машин[аы](?![а-яёa-z0-9])|мотоцикл|квинджет|техник[аи](?![а-яёa-z0-9])|гаджет|кольц|браслет|вибраниум|сыворотк|(?<![а-яёa-z0-9])шарик(?![а-яёa-z0-9])|артур)/i,
    powers: /(камн[яеи]|камень|\bstone|способност|мутаци|магия|\bpower|телекинез|регенерац|(?<![а-яёa-z0-9])сил[аы](?![а-яёa-z0-9]))/i,
    customs: /(обыча|ритуал|традици|(?<![а-яёa-z0-9])правил|привычк|праздник|двигатель|распоряд|кодекс(?![а-яёa-z0-9]))/i,
    terms: /(термин|понятие|словар|жаргон|сленг|аббревиатур|позывн|глоссар|код[а-яё]*\s+слов)/i,
    people: /(\(npc\)|персонаж|\bnpc\b|досье|анкета|характер|psyche|психик|внешност|биограф|◇|внутренний голос|main characters)/i,
};

// ───────────── настройки ─────────────

function cfg() {
    const s = A.settings();
    if (!s.kodeks || typeof s.kodeks !== 'object') s.kodeks = {};
    const c = s.kodeks;
    if (c.on === undefined) c.on = true;
    if (c.margins === undefined) c.margins = true;
    if (c.spoil === undefined) c.spoil = true;        // только то, что ядро пускает в эту эпоху
    if (c.chron === undefined) c.chron = true;        // Летописец замечает новое
    for (const k of ['sec', 'manual', 'src', 'flags', 'voices']) if (!c[k] || typeof c[k] !== 'object' || Array.isArray(c[k])) c[k] = {};
    for (const k of ['inbox', 'facts']) if (!Array.isArray(c[k])) c[k] = [];
    return c;
}
export const kodeksOn = () => !!A && A.settings().enabled !== false && cfg().on !== false;

// ───────────── указатель: все записи подключённых книг ─────────────

let IDX = { at: 0, sig: '', list: [], books: [], err: '', tried: 0 };
let loading = null;
const ctxSig = () => { try { const c = A.ctx(); const cx = globalThis.SacredTimeline?.context?.(); return `${c.getCurrentChatId?.() || c.chatId || ''}|${cx?.era?.id || ''}|${cfg().spoil ? 1 : 0}`; } catch { return ''; } };
const isMemory = (e) => !!e?.stmemorybooks || /^\s*\d{1,4}\s*[-–—.:]\s*\S/.test(e?.comment || '');
const isRegex = (k) => /^\/.+\/[a-z]*$/i.test(String(k || ''));
const skipEntry = (e) => !e || (e.gc && typeof e.gc === 'object' && e.gc.type) || /^\s*⚙/.test(e.comment || '') || !String(e.content || '').trim();

/** Имена людей: реестр Люди, карточки чата, игрок; ключ — нормализованная форма, значение — каноническое имя. */
function nameIndex() {
    const out = new Map();
    const add = (n, canon) => { n = String(n || '').trim(); if (n.length < 3) return; const k = norm(n); if (!out.has(k)) out.set(k, canon || n); };
    try { for (const p of peopleList()) { add(p.name); for (const a of arr(p.aliases)) add(a, p.name); const f = String(p.name || '').split(/\s+/)[0]; if (f.length >= 4) add(f, p.name); } } catch { /* */ }
    try { for (const c of A.chatCards?.() || []) { add(c?.name); const f = String(c?.name || '').split(/\s+/)[0]; if (f.length >= 4) add(f, c.name); } } catch { /* */ }
    try { const u = A.ctx().name1; add(u); } catch { /* */ }
    return out;
}
function personOf(title, keys, names) {
    const head = norm(String(title).replace(/^[★☆◇◆\s]+/, '').split(/\s[—–-]\s|[:(/|,]/)[0]);
    if (names.has(head)) return names.get(head);
    const w = head.split(' ');
    for (const n of [w.slice(0, 2).join(' '), w[0]]) if (n && names.has(n)) return names.get(n);
    for (const k of keys) { const kk = norm(k); if (names.has(kk) && kk.length >= 4) return names.get(kk); }
    return '';
}
function secOf(e, title, keys, who) {
    const t = norm(title);
    if (e.gc?.secret || /\(секрет\)|\(тайна\)/i.test(title)) return 'secrets';
    if (/\(npc\)/i.test(title)) return 'people';
    if (/\((арка|сюжет)(?![а-яёa-z0-9])/i.test(title)) return 'events';
    if (who) return 'people';
    if (/^\s*\d{4}(\s*[–-]\s*\d{2,4})?\s*[:.]/.test(title)) return 'events';   // «2014: …» — хронология
    const hay = `${t} ${keys.slice(0, 6).map(norm).join(' ')}`;
    for (const k of ['secrets', 'orgs', 'places', 'events', 'items', 'powers', 'customs', 'terms', 'people']) if (RX[k].test(hay)) return k;
    if (/^[а-яёa-z][^\s]*(\s+[а-яёa-z«"][^\s]*){1,3}$/i.test(t) && String(title).replace(/^[★◇\s]+/, '').split(/\s+/).every(x => /^[«"]?[А-ЯЁA-Z]/.test(x))) return 'people';
    if (isMemory(e)) return 'events';
    return 'sort';
}
function mk(book, e, vis, names) {
    const keys = arr(e.key).map(k => String(k || '').trim()).filter(Boolean);
    const title = str(e.comment, 140) || keys[0] || `#${e.uid}`;
    const who = personOf(title, keys, names);
    const key = `${book}#${e.uid}`;
    const sec = cfg().sec[key] || secOf(e, title, keys, who);
    return {
        key, book, uid: e.uid, title, keys, text: String(e.content || ''), on: !e.disable, constant: !!e.constant, vectorized: !!e.vectorized,
        position: e.position ?? 0, depth: e.depth, gc: e.gc && typeof e.gc === 'object' ? e.gc : null, vis, sec, who, star: /^\s*★/.test(String(e.comment || '')),
        canon: e.gc?.src === 'mcu-canon', sig: entrySig(e),
    };
}

/** Указатель: книги чата (как видит таверна) + метка «видно в эпохе». */
export async function kodeksLoad(force = false) {
    if (loading) return loading;
    const sig = ctxSig();
    if (!force && IDX.list.length && IDX.sig === sig && Date.now() - IDX.at < 180000) return IDX;
    loading = (async () => {
        IDX.tried = Date.now();
        const { W, books } = await activeBooks();
        if (!W) { IDX = { ...IDX, err: 'Эта версия таверны не отдаёт лорбуки расширениям.', list: [], at: Date.now() }; return IDX; }
        const names = nameIndex();
        const out = [];
        for (const b of books) {
            let data = null;
            try { data = await W.loadWorldInfo(b); } catch (e) { console.warn('[Life] кодекс: книга', b, e); }
            if (!data?.entries) continue;
            const all = Object.values(data.entries).filter(e => !skipEntry(e));
            let vis = all;
            try { vis = await eraVisible(all, b); } catch { /* */ }
            const vs = new Set(vis.map(e => e.uid));
            for (const e of all) out.push(mk(b, e, vs.has(e.uid), names));
        }
        IDX = { at: Date.now(), sig, list: out, books, err: '', tried: Date.now() };
        return IDX;
    })();
    try { return await loading; } catch (e) { IDX.err = String(e?.message || e); return IDX; } finally { loading = null; }
}
const shown = () => IDX.list.filter(x => x.vis || !cfg().spoil);
const byKey = (k) => IDX.list.find(x => x.key === k) || null;
function findTitle(t) {
    const n = norm(t);
    if (!n) return null;
    return shown().find(x => norm(x.title) === n) || shown().find(x => x.keys.some(k => norm(k) === n)) || shown().find(x => norm(x.title).startsWith(n)) || null;
}
/** Слова, по которым статья узнаётся в тексте (без регулярок и коротких). */
const handles = (x) => [x.title.replace(/^[★◇\s]+/, '').split(/\s[—–-]\s|[:(/|]/)[0], ...x.keys].map(k => String(k || '').trim()).filter(k => k.length >= 4 && !isRegex(k)).slice(0, 8);
/** Известно ли такое имя Кодексу (для «Новое из истории»). */
function known(name) {
    const n = norm(name);
    if (!n) return true;
    return IDX.list.some(x => norm(x.title).includes(n) || x.keys.some(k => norm(k) === n));
}

// ───────────── вычисляемое у статьи ─────────────

const firstSent = (t, n = 220) => { const s = String(t || '').replace(/\s+/g, ' ').trim(); const m = s.match(/^.{20,}?[.!?…](\s|$)/); return A.cut(m ? m[0] : s, n); };
function relatedOf(x, max = 12) {
    const t = norm(x.text);
    const out = [];
    const order = ['people', 'places', 'orgs', 'events', 'items', 'powers', 'customs', 'terms', 'secrets', 'sort'];
    for (const y of shown()) {
        if (y.key === x.key || out.some(o => o.key === y.key)) continue;
        if (handles(y).some(h => t.includes(norm(h)))) out.push(y);
    }
    return out.sort((a, b) => order.indexOf(a.sec) - order.indexOf(b.sec)).slice(0, max);
}
function whoKnows(x) {
    let facts = [];
    try { facts = knowStore().facts || []; } catch { return []; }
    const hs = handles(x).map(norm);
    return facts.filter(f => !f.off && hs.some(h => norm(f.t).includes(h))).slice(-4).map(f => ({ t: f.t, who: f.pub ? ['все'] : Object.keys(f.who || {}).map(n => A.shortName(n)) }));
}
function lastFired(x) {
    const tr = A.chatMeta().trace || {};
    let best = -1;
    for (const [k, list] of Object.entries(tr)) {
        const i = Number(k.split(':')[0]);
        if (i > best && arr(list).some(e => e.w === x.book && (e.c === x.title || e.c === String(x.keys.slice(0, 3).join(', '))))) best = i;
    }
    return best;
}
function imgOf(x) {
    if (x.sec === 'people' || x.who) { const n = x.who || x.title; try { return npcImg(n) || A.avatarUrl?.(n) || ''; } catch { return ''; } }
    if (x.sec === 'places') { try { const p = [...(A.knownLocations?.() || [])].find(l => norm(l).includes(norm(handles(x)[0] || x.title))); return p ? A.placeCover?.(p) || '' : ''; } catch { return ''; } }
    return '';
}
const eraBits = (x) => { const g = x.gc || {}; return [...arr(g.eras), g.from ? `с ${g.from}` : '', g.to ? `до ${g.to}` : ''].filter(Boolean); };
const srcLine = (x) => [`лорбук «${x.book}»`, x.canon ? 'канон Marvel' : '', ...arr(cfg().src[x.key]).slice(-3).map(s => `пост №${s.mes}`)].filter(Boolean).join(' · ');

// ───────────── экран ─────────────

const ui = { view: 'home', sec: '', key: '', q: '', who: '', pair: null, edit: null, diff: null, conflict: null };
/** 0.96: поиск 🔍 по статьям Кодекса (книги чата; спойлеры — как настроено). Сначала совпало в названии. */
export async function kodeksFind(q, n = 8) {
    const k = norm(q);
    if (k.length < 2) return [];
    try { await kodeksLoad(); } catch { return []; }
    const hit = [];
    for (const x of shown()) {
        const inTitle = norm(x.title).includes(k) || x.keys.some(y => norm(y).includes(k));
        const at = inTitle ? -1 : norm(x.text).indexOf(k);
        if (!inTitle && at < 0) continue;
        hit.push({ key: x.key, title: x.title, sec: secName(x.sec), text: x.text, w: inTitle ? 0 : 1 });
    }
    return hit.sort((a, b) => a.w - b.w).slice(0, n);
}
export function openKodeksTo(key) { ui.view = key ? 'art' : 'home'; ui.key = key || ''; }

function badge(x) {
    return [x.star ? '★' : '', !x.on ? 'выкл' : x.constant ? 'всегда' : x.vectorized ? 'по смыслу' : '', x.vis ? '' : 'не в этой эпохе', cfg().flags[x.key]?.list?.length && cfg().flags[x.key].sig === A.hash(x.text) ? '⚠ спор' : '', cfg().facts.some(f => f.key === x.key) ? 'новое' : ''].filter(Boolean);
}
const row = (x) => `<button class="lf-kx-row" data-act="kx-art" data-k="${esc(x.key)}"><b>${esc(x.title)}</b><small>${esc(firstSent(x.text, 120))}</small>${badge(x).length ? `<i>${badge(x).map(esc).join(' · ')}</i>` : ''}</button>`;

function homeHtml() {
    const list = shown();
    const n = (s) => list.filter(x => x.sec === s).length;
    const people = peopleGroups();
    const inbox = cfg().inbox.length;
    let pairs = [];
    try { pairs = pairList(); } catch { /* */ }
    return `<div class="lf-kx-grid">${SECS.map(([id, t, ic]) => `<button class="lf-kx-tile" data-act="kx-sec" data-v="${id}">${icon(ic)}<b>${esc(t)}</b><small>${id === 'people' ? `${people.length} · ${n(id)} зап.` : id === 'sort' ? `${n(id)}${inbox ? ` + ${inbox} новых` : ''}` : n(id)}</small></button>`).join('')}
        <button class="lf-kx-tile" data-act="kx-pairs">${icon('rings')}<b>Пары</b><small>${pairs.length}</small></button></div>
        ${(() => { const al = list.filter(x => x.on && x.constant); const t = al.reduce((a, x) => a + Math.ceil(String(x.text || '').length / 3.2), 0); return al.length ? `<div class="lf-hint">Всегда в памяти: ${al.length} ${A.plural(al.length, 'статья', 'статьи', 'статей')} ≈ ${t >= 10000 ? `${Math.round(t / 1000)} тыс.` : t} токенов в каждом ответе${t > 20000 ? ' — много, история может не влезть' : ''}.</div>` : ''; })()}
        ${cfg().facts.length ? `<div class="lf-pu-sub">Новое из истории — у статей</div><div class="lf-kx-list">${[...new Set(cfg().facts.map(f => f.key))].slice(0, 8).map(k => byKey(k)).filter(Boolean).map(row).join('')}</div>` : ''}`;
}

/** Люди: по человеку — его записи. */
function peopleGroups() {
    const by = new Map();
    for (const x of shown().filter(y => y.sec === 'people')) {
        const n = x.who || x.title.replace(/^[★◇\s]+/, '').split(/\s[—–-]\s|[:(/|,]/)[0].trim();
        const k = norm(n);
        if (!by.has(k)) by.set(k, { name: n, list: [] });
        by.get(k).list.push(x);
    }
    try { for (const p of peopleList()) { const k = norm(p.name); if (!by.has(k)) by.set(k, { name: p.name, list: [], card: p }); else by.get(k).card = p; } } catch { /* */ }
    return [...by.values()].sort((a, b) => b.list.length - a.list.length || a.name.localeCompare(b.name, 'ru'));
}

function secHtml() {
    if (ui.sec === 'people') {
        const gs = peopleGroups().filter(g => !ui.q || norm(g.name).includes(norm(ui.q)) || g.list.some(x => norm(x.title + ' ' + x.text).includes(norm(ui.q))));
        return `<div class="lf-kx-people">${gs.map(g => { const img = (() => { try { return npcImg(g.name) || A.avatarUrl?.(g.name) || ''; } catch { return ''; } })(); return `<button class="lf-kx-person" data-act="kx-who" data-v="${esc(g.name)}">${img ? `<i style="background-image:url('${esc(img)}')"></i>` : `<i class="none">${icon('user')}</i>`}<b>${esc(A.shortName?.(g.name) || g.name)}</b><small>${g.list.length ? `${g.list.length} зап.` : esc(g.card?.role || 'в «Людях»')}</small></button>`; }).join('') || '<div class="lf-empty small">Никого.</div>'}</div>`;
    }
    const list = shown().filter(x => x.sec === ui.sec && (!ui.q || norm(`${x.title} ${x.keys.join(' ')} ${x.text}`).includes(norm(ui.q))));
    const inbox = ui.sec === 'sort' ? inboxHtml() : '';
    return `${inbox}<div class="lf-kx-list">${list.map(row).join('') || '<div class="lf-empty small">Пусто.</div>'}</div>`;
}

function personHtml() {
    const g = peopleGroups().find(x => norm(x.name) === norm(ui.who));
    if (!g) return '<div class="lf-empty small">Не нашла.</div>';
    const img = (() => { try { return npcImg(g.name) || A.avatarUrl?.(g.name) || ''; } catch { return ''; } })();
    const also = shown().filter(x => x.sec !== 'people' && norm(x.title).includes(norm(g.name.split(' ')[0]))).slice(0, 8);
    let pairs = [];
    try { pairs = pairList().filter(p => p.some(n => A.sameName(n, g.name))); } catch { /* */ }
    return `<section class="lf-kx-hero">${img ? `<i style="background-image:url('${esc(img)}')"></i>` : ''}<h2>${esc(g.name)}</h2>${g.card?.role ? `<small>${esc(g.card.role)}</small>` : ''}</section>
        ${g.card?.note || g.card?.about ? `<div class="lf-hint">${esc(A.cut(g.card.note || g.card.about, 400))}</div>` : ''}
        ${g.list.length ? `${A.sec('Записи о нём', String(g.list.length))}<div class="lf-kx-list">${g.list.map(row).join('')}</div>` : '<div class="lf-hint">В лорбуках отдельной записи нет — карточка в «Людях».</div>'}
        ${also.length ? `${A.sec('Где ещё упоминается')}<div class="lf-kx-list">${also.map(row).join('')}</div>` : ''}
        ${pairs.length ? `${A.sec('Пары')}<div class="lf-chips wrap">${pairs.map(p => `<button class="lf-chip" data-act="kx-pair" data-a="${esc(p[0])}" data-b="${esc(p[1])}">${esc(p.map(n => A.shortName(n)).join(' × '))}</button>`).join('')}</div>` : ''}`;
}

function artHtml() {
    const x = byKey(ui.key);
    if (!x) return '<div class="lf-empty small">Этой записи нет — обнови Кодекс.</div>';
    const img = imgOf(x);
    const lead = firstSent(x.text, 400);
    const rest = x.text.trim().startsWith(lead.replace(/…$/, '')) ? x.text.trim().slice(lead.replace(/…$/, '').length) : x.text;
    const paras = rest.split(/\n\s*\n|\n(?=\S)/).map(p => p.trim()).filter(Boolean);
    const rel = relatedOf(x);
    const kn = whoKnows(x);
    const fired = lastFired(x);
    const flags = cfg().flags[x.key];
    const fl = flags && flags.sig === A.hash(x.text) ? flags.list : [];
    const facts = cfg().facts.filter(f => f.key === x.key);
    const voices = arr(cfg().voices[x.key]);
    return `<section class="lf-kx-hero${img ? '' : ' noimg'}">${img ? `<i style="background-image:url('${esc(img)}')"></i>` : `<span>${icon((SECS.find(s => s[0] === x.sec) || SECS[9])[2], 'xl')}</span>`}<h2>${esc(x.title.replace(/^[★◇\s]+/, ''))}</h2><small>${esc(secName(x.sec))}${x.star ? ' · ★' : ''}</small></section>
        <div class="lf-kx-what">${esc(lead)}</div>
        ${fl.length ? `<div class="lf-kx-flags">${fl.map(f => `<div>⚠ <b>${esc(f.what)}</b> — спорит с ${esc(f.with)}: ${esc(f.note)}</div>`).join('')}</div>` : ''}
        <div class="lf-kx-text">${paras.map(p => `<p>${esc(p)}</p>`).join('')}</div>
        <div class="lf-kx-meta">
            ${eraBits(x).length || x.gc?.secret ? `<div>${icon('clock')} ${esc([...eraBits(x), x.gc?.secret ? 'тайна' : ''].filter(Boolean).join(' · '))}</div>` : ''}
            ${kn.length ? `<div>${icon('eye')} ${kn.map(k => `${esc(A.cut(k.t, 70))} — знают: ${esc(k.who.join(', ') || 'никто')}`).join('<br>')}</div>` : ''}
            <div>${icon('book')} ${fired >= 0 ? `срабатывала в посте <button class="lf-link" data-act="jump" data-mes="${fired}">#${fired}</button>` : 'в последних постах не срабатывала'} · ${esc(!x.on ? 'выключена' : x.constant ? 'всегда в памяти' : x.vectorized ? 'по смыслу' : 'когда звучат слова')}</div>
            <div>${bookCover(x.book) ? `<img class="lf-kx-bk" src="${esc(bookCover(x.book))}" alt="" onerror="this.remove()">` : icon('file')} ${esc(srcLine(x))} · ≈ ${Math.ceil(String(x.text || '').length / 3.2)} ток.${x.on && x.constant ? ' в каждом ответе' : ''}</div>
        </div>
        ${rel.length ? `${A.sec('Связано с')}<div class="lf-chips wrap">${rel.map(y => `<button class="lf-chip" data-act="kx-art" data-k="${esc(y.key)}">${icon((SECS.find(s => s[0] === y.sec) || SECS[9])[2])} ${esc(A.cut(y.title.replace(/^[★◇\s]+/, ''), 40))}</button>`).join('')}</div>` : ''}
        ${facts.length ? `${A.sec('Новое из истории', String(facts.length))}<div class="lf-kx-facts">${facts.map(f => `<div><span>${esc(f.fact)}</span><button class="lf-link" data-act="jump" data-mes="${f.mes}">#${f.mes}</button><button class="lf-iconbtn sm" data-act="kx-fact-x" data-v="${esc(f.id)}">${icon('x')}</button></div>`).join('')}</div>
            <button class="lf-btn primary full" data-act="kx-merge" data-k="${esc(x.key)}">${icon('sparkles')} Дописать в статью</button>` : ''}
        ${ui.diff?.key === x.key ? diffHtml() : ''}
        ${voices.length ? `${A.sec('Голоса мира')}${voices.map(v => voiceHtml(x, v)).join('')}` : ''}
        <div class="lf-kx-acts">
            <button class="lf-btn" data-act="kx-edit" data-k="${esc(x.key)}">${icon('pencil')} Править</button>
            <button class="lf-btn" data-act="kx-voice-pick" data-k="${esc(x.key)}">${icon('news')} Голоса мира</button>
            <button class="lf-btn" data-act="kx-check" data-k="${esc(x.key)}">${icon('search')} Проверить на споры</button>
            <button class="lf-btn" data-act="kx-move" data-k="${esc(x.key)}">${icon('folder')} Раздел</button>
            <button class="lf-btn ghost" data-act="kx-raw" data-k="${esc(x.key)}">${icon('sliders')} Поля таверны</button>
        </div>`;
}

function pairList() {
    const st = A.relationsState?.() || {};
    return Object.values(st).filter(p => p?.a && p?.b).sort((a, b) => arr(b.moments).length - arr(a.moments).length).slice(0, 24).map(p => [p.a, p.b]);
}
function pairsHtml() {
    const ps = pairList();
    return ps.length ? `<div class="lf-kx-list">${ps.map(p => `<button class="lf-kx-row" data-act="kx-pair" data-a="${esc(p[0])}" data-b="${esc(p[1])}"><b>${esc(p.map(n => A.shortName(n)).join(' × '))}</b></button>`).join('')}</div>` : '<div class="lf-empty small">Пар пока нет — их собирает Летописец в «Связях».</div>';
}

export function kodeksHtml() {
    if (!A?.hasChat?.()) return '<div class="lf-empty small">Открой чат.</div>';
    if (!kodeksOn()) return '<div class="lf-empty small">Кодекс выключен. <button class="lf-btn" data-act="kx-on">Включить</button></div>';
    if (!IDX.list.length && !IDX.err) {
        if (!loading) kodeksLoad().then(() => A.render?.()).catch(() => null);
        return '<div class="lf-empty small">Читаю лорбуки чата…</div>';
    }
    const era = (() => { try { return globalThis.SacredTimeline?.context?.()?.era; } catch { return null; } })();
    const crumbs = ui.view === 'home' ? '' : `<button class="lf-chip" data-act="kx-home">${icon('chevL')} Кодекс</button>${ui.view === 'art' ? (() => { const x = byKey(ui.key); return x ? `<button class="lf-chip" data-act="kx-sec" data-v="${x.sec}">${esc(secName(x.sec))}</button>` : ''; })() : ''}`;
    const body = ui.view === 'sec' ? secHtml() : ui.view === 'who' ? personHtml() : ui.view === 'art' ? artHtml() : ui.view === 'pairs' ? pairsHtml() : ui.view === 'pair' ? (A.pairPage?.(ui.pair[0], ui.pair[1]) || '') : homeHtml();
    return `<div class="lf-pagehead"><h1>Кодекс мира</h1><span class="lf-subtitle">${icon('book')} ${shown().length} статей${era?.name ? ` · ${esc(era.name)}` : ''}${IDX.err ? ` · ${esc(IDX.err)}` : ''}</span></div>
    <div class="lf-kx-bar">
        <input type="search" data-in="kx-q" value="${esc(ui.q)}" placeholder="поиск по Кодексу">
        <button class="lf-chip${cfg().spoil ? ' on' : ''}" data-act="kx-spoil" title="без спойлеров: только то, что известно в эпохе чата">${cfg().spoil ? 'эпоха' : 'всё'}</button>
        <button class="lf-iconbtn sm" data-act="kx-reload" title="перечитать лорбуки">${icon('refresh')}</button>
    </div>
    ${ui.q && ui.view === 'home' ? `<div class="lf-kx-list">${shown().filter(x => norm(`${x.title} ${x.keys.join(' ')} ${x.text}`).includes(norm(ui.q))).slice(0, 40).map(row).join('') || '<div class="lf-empty small">Ничего.</div>'}</div>` : ''}
    ${crumbs ? `<div class="lf-chips">${crumbs}</div>` : ''}
    ${ui.view === 'sec' ? A.sec(secName(ui.sec)) : ui.view === 'pairs' ? A.sec('Пары') : ''}
    ${body}
    <div class="lf-kx-foot"><label class="lf-switch"><input type="checkbox" data-in="kx-margins" ${cfg().margins ? 'checked' : ''}><span></span>На полях — чипы статей под постами</label>
    <label class="lf-switch"><input type="checkbox" data-in="kx-chron" ${cfg().chron ? 'checked' : ''}><span></span>Летописец замечает новое для Кодекса</label></div>`;
}

// ───────────── «Разобрать»: новое из истории ─────────────

function inboxHtml() {
    const list = cfg().inbox;
    if (!list.length) return '';
    return `${A.sec('Новое из истории', String(list.length))}<div class="lf-kx-facts">${list.map(n => `<div><span><b>${esc(n.name)}</b> · ${esc(secName(KIND2SEC[n.kind] || 'sort'))} — ${esc(n.fact)}</span><button class="lf-link" data-act="jump" data-mes="${n.mes}">#${n.mes}</button><button class="lf-chip" data-act="kx-new" data-v="${esc(n.id)}">статья</button><button class="lf-iconbtn sm" data-act="kx-inbox-x" data-v="${esc(n.id)}">${icon('x')}</button></div>`).join('')}</div>`;
}
function newSheet(n) {
    const books = IDX.books.filter(b => !/реестр|registry/i.test(b));
    const def = cfg().book && books.includes(cfg().book) ? cfg().book : (A.ctx().chatMetadata?.world_info || books[0] || '');
    A.openSheet(`${icon('plus')} Статья — ${esc(n.name)}`, `
        <div class="lf-field"><label>Название</label><input type="text" data-in="kx-n-title" value="${esc(n.name)}"></div>
        <div class="lf-field"><label>Слова, по которым вспоминать</label><input type="text" data-in="kx-n-keys" value="${esc(n.name)}"></div>
        <div class="lf-field"><label>Текст</label><textarea data-in="kx-n-text" rows="5">${esc(n.fact)}</textarea></div>
        <div class="lf-field"><label>Раздел</label><select data-in="kx-n-sec">${SECS.map(([id, t]) => `<option value="${id}"${(KIND2SEC[n.kind] || 'sort') === id ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></div>
        <div class="lf-field"><label>В какой лорбук</label><select data-in="kx-n-book">${books.map(b => `<option${b === def ? ' selected' : ''}>${esc(b)}</option>`).join('')}</select></div>
        <button class="lf-btn primary full" data-act="kx-new-save" data-v="${esc(n.id)}">${icon('check')} Создать запись</button>
        <div class="lf-hint">Запись ляжет в лорбук на сервере (свежая книга → новая запись → сохранить), «когда звучат слова». Летописец увидит её со следующего поста.</div>`);
}
async function createEntry({ book, title, keys, text, sec, from }) {
    const W = await wiModule();
    if (!W?.createWorldInfoEntry) throw new Error('таверна не даёт создать запись');
    const data = await freshBook(book);
    const e = W.createWorldInfoEntry(book, data);
    if (!e) throw new Error('таверна не выдала номер новой записи');
    e.comment = title; e.key = keys; e.content = text;
    await W.saveWorldInfo(book, data, true);
    try { W.reloadEditor?.(book); } catch { /* */ }
    const k = `${book}#${e.uid}`;
    if (sec) cfg().sec[k] = sec;
    if (Number.isFinite(from)) cfg().src[k] = [{ mes: from, at: Date.now() }];
    cfg().book = book;
    A.saveSettings();
    return k;
}

// ───────────── правка ─────────────

const STRAT = [['const', 'всегда'], ['keys', 'по словам'], ['vec', 'по смыслу'], ['off', 'выкл']];
const strategy = (x) => (!x.on ? 'off' : x.constant ? 'const' : x.vectorized ? 'vec' : 'keys');
const placeOf = (x) => (x.position === 4 ? 'near' : x.position === 0 || x.position === 1 ? 'top' : 'own');
function editSheet(x, draft = null) {
    const d = draft || { title: x.title, text: x.text, keys: [...x.keys], st: strategy(x), pl: placeOf(x), eras: arr(x.gc?.eras).join(', '), secret: !!x.gc?.secret };
    ui.edit = { key: x.key, d };
    A.openSheet(`${icon('pencil')} ${esc(A.cut(x.title, 40))}`, editInner());
}
function editInner() {
    const d = ui.edit.d;
    const x = byKey(ui.edit.key);
    return `<div class="lf-kx-edit">
        <div class="lf-field"><label>Название</label><input type="text" data-in="kx-e-title" value="${esc(d.title)}"></div>
        <div class="lf-field"><label>Текст статьи</label><textarea data-in="kx-e-text" rows="12">${esc(d.text)}</textarea></div>
        <div class="lf-field"><label>Слова, по которым вспоминать</label><div class="lf-chips wrap">${d.keys.map((k, n) => `<button class="lf-chip on" data-act="kx-e-kdel" data-n="${n}">${esc(k)} ×</button>`).join('')}</div>
            <div class="lf-cue-own"><input type="text" data-in="kx-e-kadd" placeholder="ещё слово или «Имя, Прозвище»"><button class="lf-btn" data-act="kx-e-kadd">+</button></div></div>
        <div class="lf-field"><label>Когда модель её видит</label><div class="lf-seg">${STRAT.map(([k, l]) => `<button class="${d.st === k ? 'on' : ''}" data-act="kx-e-st" data-v="${k}">${esc(l)}</button>`).join('')}</div>
            <div class="lf-hint">${esc({ const: 'Всегда в памяти модели — для главного.', keys: 'Когда в последних постах звучит одно из слов выше.', vec: 'По смыслу — если включены векторы в таверне.', off: 'Выключена — модель её не видит.' }[d.st] || '')}</div></div>
        <div class="lf-field"><label>Где в промпте</label><div class="lf-seg">${[['near', 'рядом с действием'], ['top', 'в начале']].map(([k, l]) => `<button class="${d.pl === k ? 'on' : ''}" data-act="kx-e-pl" data-v="${k}">${esc(l)}</button>`).join('')}${d.pl === 'own' ? `<button class="on" data-act="kx-e-pl" data-v="own">своё (${x?.position ?? '?'})</button>` : ''}</div></div>
        <div class="lf-field"><label>Эпохи <small>(через запятую; пусто — во всех)</small></label><input type="text" data-in="kx-e-eras" value="${esc(d.eras)}"></div>
        <label class="lf-switch"><input type="checkbox" data-in="kx-e-secret" ${d.secret ? 'checked' : ''}><span></span>Тайна — видят только те, кто знает (по ядру)</label>
        ${ui.conflict ? `<div class="lf-kx-flags"><div>Запись на сервере успела измениться с тех пор, как Кодекс её прочёл.</div><div class="lf-actions tight"><button class="lf-btn" data-act="kx-e-theirs">Взять с сервера</button><button class="lf-btn primary" data-act="kx-e-mine">Моё поверх</button></div></div>` : ''}
        <button class="lf-btn primary full" data-act="kx-e-save">${icon('check')} Сохранить в лорбук</button>
        <div class="lf-hint">Сохраняю как окно «Лорбуки»: беру книгу с сервера заново, меняю только то, что ты правила. Метки ядра и остальные поля — как были. Тонкая настройка — «Как это видит таверна».</div>
    </div>`;
}
function readEdit(box) {
    const d = ui.edit.d;
    const v = (k) => box.querySelector(`[data-in="${k}"]`);
    if (v('kx-e-title')) d.title = v('kx-e-title').value.trim();
    if (v('kx-e-text')) d.text = v('kx-e-text').value;
    if (v('kx-e-eras')) d.eras = v('kx-e-eras').value;
    if (v('kx-e-secret')) d.secret = !!v('kx-e-secret').checked;
    return d;
}
async function saveEdit(force = false) {
    const x = byKey(ui.edit.key);
    if (!x) throw new Error('запись пропала — обнови Кодекс');
    const d = ui.edit.d;
    const patch = {};
    if (d.title !== x.title) patch.comment = d.title;
    if (d.text !== x.text) patch.content = d.text;
    if (JSON.stringify(d.keys) !== JSON.stringify(x.keys)) patch.key = d.keys;
    if (d.st !== strategy(x)) Object.assign(patch, { disable: d.st === 'off', constant: d.st === 'const', vectorized: d.st === 'vec' });
    if (d.pl !== placeOf(x) && d.pl !== 'own') Object.assign(patch, d.pl === 'near' ? { position: 4, depth: Number.isFinite(x.depth) ? x.depth : 4 } : { position: 0 });
    const eras = String(d.eras || '').split(',').map(s => s.trim()).filter(Boolean);
    if (JSON.stringify(eras) !== JSON.stringify(arr(x.gc?.eras)) || d.secret !== !!x.gc?.secret) {
        const g = x.gc ? { ...x.gc } : {};
        if (eras.length) g.eras = eras; else delete g.eras;
        if (d.secret) g.secret = true; else delete g.secret;
        patch.gc = Object.keys(g).length ? g : undefined;
    }
    if (!Object.keys(patch).length) return 'same';
    const { W } = await activeBooks();
    const res = await commitEntry(W, x.book, x.uid, patch, { baseSig: x.sig, force });
    if (res.conflict) { ui.conflict = res.conflict; return 'conflict'; }
    ui.conflict = null;
    cfg().manual[x.key] = Date.now();
    A.saveSettings();
    await kodeksLoad(true);
    return 'ok';
}

// ───────────── умная модель: дописать, голоса, споры ─────────────

const ask = (msgs, tokens, what) => (A.askDeep || A.askModel)(msgs, tokens, what);
const eraName = () => { try { const cx = globalThis.SacredTimeline?.context?.(); return cx?.era?.name || cx?.era?.id || ''; } catch { return ''; } };

async function mergeFacts(key) {
    const x = byKey(key);
    const fs = cfg().facts.filter(f => f.key === key);
    if (!x || !fs.length) return;
    const manual = !!cfg().manual[key];
    const sys = `Ты редактор энциклопедии мира длинной литературной ролевой истории на русском. Есть статья лорбука и новые факты из истории (с номерами постов). Впиши факты в текст статьи: коротко, в манере статьи, каждый на своё место, ничего не теряя из старого.${manual ? ' Статью правила игрок руками — существующие фразы не переписывай вообще, только добавляй.' : ''} Если факт спорит со статьёй — старое не стирай, допиши «позже: …». Ответ — только новый полный текст статьи, без пояснений и без кавычек вокруг.`;
    const out = await ask([{ role: 'system', content: sys }, { role: 'user', content: `Статья «${x.title}»:\n${x.text}\n\nНовые факты:\n${fs.map(f => `— ${f.fact} (пост №${f.mes})`).join('\n')}` }], 3500, 'Кодекс: дописать');
    const after = String(out || '').replace(/^```\w*\n?|```$/g, '').trim();
    if (after.length < Math.min(40, x.text.length / 2)) throw new Error('модель вернула слишком мало — статью не трогаю');
    ui.diff = { key, after, ids: fs.map(f => f.id), mes: fs.map(f => f.mes) };
}
/** Разница по фразам: [{ t, k: 'same' | 'del' | 'add' }]. */
export function diffSentences(a, b) {
    const sp = (s) => String(s || '').split(/(?<=[.!?…])\s+|\n+/).map(x => x.trim()).filter(Boolean);
    const A1 = sp(a), B1 = sp(b);
    const n = A1.length, m = B1.length;
    const L = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = A1[i] === B1[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    const out = [];
    let i = 0, j = 0;
    while (i < n && j < m) {
        if (A1[i] === B1[j]) { out.push({ t: A1[i], k: 'same' }); i++; j++; }
        else if (L[i + 1][j] >= L[i][j + 1]) out.push({ t: A1[i++], k: 'del' });
        else out.push({ t: B1[j++], k: 'add' });
    }
    while (i < n) out.push({ t: A1[i++], k: 'del' });
    while (j < m) out.push({ t: B1[j++], k: 'add' });
    return out;
}
function diffHtml() {
    const x = byKey(ui.diff.key);
    if (!x) return '';
    const d = diffSentences(x.text, ui.diff.after);
    const ch = d.filter(p => p.k !== 'same').length;
    return `<div class="lf-kx-diff">${A.sec('Было → станет', ch ? `${ch} ${A.plural(ch, 'изменение', 'изменения', 'изменений')}` : 'без изменений')}
        <div class="lf-kx-difftext">${d.map(p => (p.k === 'same' ? `<span>${esc(p.t)}</span>` : p.k === 'add' ? `<ins>${esc(p.t)}</ins>` : `<del>${esc(p.t)}</del>`)).join(' ')}</div>
        <div class="lf-actions tight"><button class="lf-btn primary" data-act="kx-diff-ok">${icon('check')} Принять</button><button class="lf-btn" data-act="kx-diff-edit">${icon('pencil')} Поправить</button><button class="lf-btn ghost" data-act="kx-diff-no">Отклонить</button></div></div>`;
}

export const VOICES = [
    ['shield', 'Досье Щ.И.Т.', 'служебное досье Щ.И.Т.: гриф допуска, номер дела, сухие пункты, одна-две пометки аналитика от руки'],
    ['ssr', 'Рапорт С.Н.Р. 1943', 'рапорт Стратегического научного резерва 1943 года: машинопись, военный язык эпохи, без современных слов, подпись и звание'],
    ['news', 'Газетная вырезка', 'газетная заметка того времени, когда это было: заголовок, подзаголовок, колонка, тон издания'],
    ['hydra', 'Перехват Гидры', 'перехваченная шифровка Гидры: протокол, позывные, сухие приказы, пометка дешифровщика'],
    ['diary', 'Дневник', 'страница личного дневника одного из героев: дата, рваные мысли, зачёркнутое'],
    ['legend', 'Легенда', 'легенда или байка, как её пересказывают люди этого мира: слухи, искажения, преувеличения'],
    ['chronicle', 'Хроника', 'запись хрониста: даты, события, торжественно и сухо'],
    ['book', 'Отрывок книги', 'отрывок книги, написанной об этом в мире позже: историк, мемуарист или журналист'],
];
async function makeVoice(key, type) {
    const x = byKey(key);
    const v = VOICES.find(q => q[0] === type);
    if (!x || !v) return;
    const sys = `Ты пишешь документ изнутри мира длинной ролевой истории God Complex (MCU AU) на русском. Формат: ${v[2]}. Опирайся только на статью и то, что известно в эпохе${eraName() ? ` «${eraName()}»` : ''}; ничего из будущего этой эпохи. 600–1400 знаков, сам документ без пояснений, без markdown.`;
    const out = await ask([{ role: 'system', content: sys }, { role: 'user', content: `Статья «${x.title}»:\n${A.cut(x.text, 4000)}${canonText() ? `\n\nКанон истории (для дат):\n${A.cut(canonText(), 1500)}` : ''}` }], 1800, 'Кодекс: голоса мира');
    const text = String(out || '').trim();
    if (text.length < 80) throw new Error('модель вернула пустой документ');
    const list = arr(cfg().voices[key]);
    list.unshift({ id: uid8(), type, text: text.slice(0, 2400), at: Date.now(), era: eraName() });
    cfg().voices[key] = list.slice(0, 4);
    A.saveSettings();
}
function voiceHtml(x, v) {
    const t = VOICES.find(q => q[0] === v.type);
    const live = A.chatMeta().kodPush?.id === v.id;
    return `<div class="lf-kx-doc ${esc(v.type)}"><small>${esc(t ? t[1] : '')}${v.era ? ` · ${esc(v.era)}` : ''}</small><div>${esc(v.text).replace(/\n/g, '<br>')}</div>
        <div class="lf-actions tight"><button class="lf-btn${live ? ' on' : ''}" data-act="kx-push" data-k="${esc(x.key)}" data-v="${esc(v.id)}">${live ? '✓ в истории — снять' : 'Пустить в историю'}</button><button class="lf-iconbtn sm" data-act="kx-voice-x" data-k="${esc(x.key)}" data-v="${esc(v.id)}">${icon('trash')}</button></div></div>`;
}
async function checkFlags(key) {
    const x = byKey(key);
    if (!x) return;
    const rel = relatedOf(x, 6);
    const sys = 'Ты сверяешь энциклопедию мира длинной ролевой истории (MCU AU). Найди места, где статья спорит с каноном истории или с другими статьями: даты, кто жив, кто где, кто что знает, факты биографии. Только настоящие противоречия, не разница в подробностях. Ответ — только JSON: {"flags":[{"what":"что в статье, 5–15 слов","with":"канон | статья «…»","note":"в чём спор, 8–20 слов"}]}; нет споров — {"flags":[]}.';
    const usr = `Статья «${x.title}»:\n${A.cut(x.text, 3500)}\n\nКанон истории:\n${A.cut(canonText() || '—', 2400)}\n\nСвязанные статьи:\n${rel.map(r => `«${r.title}»: ${A.cut(r.text, 1200)}`).join('\n\n') || '—'}`;
    const j = await (A.askDeepJson || A.askJson)([{ role: 'system', content: sys }, { role: 'user', content: usr }], 1500, { what: 'Кодекс: споры' });
    cfg().flags[key] = { list: arr(j?.flags).map(f => ({ what: str(f?.what, 120), with: str(f?.with, 80), note: str(f?.note, 200) })).filter(f => f.what).slice(0, 6), sig: A.hash(x.text), at: Date.now() };
    A.saveSettings();
}

// ───────────── Летописец: новое из истории ─────────────

export function kodeksChron(i) {
    if (!kodeksOn() || !cfg().chron || !A?.hasChat?.()) return null;
    if (!IDX.list.length) { if (!loading && Date.now() - IDX.tried > 60000) kodeksLoad().catch(() => null); return null; }
    const m = A.chatArr()[i];
    if (!m || m.is_user) return null;
    const t = norm(A.plainText(m.mes));
    const hits = shown().filter(x => handles(x).some(h => t.includes(norm(h)))).slice(0, 10);
    return {
        key: '"kodex": {"new": [], "facts": []}',
        rule: '\n\nkodex — Кодекс мира (энциклопедия истории по лорбукам). new — новые имена людей, места, организации, вещи, способности, обычаи, термины, которые в этом посте получили хоть какое-то описание (известное Кодексу я отсею сам): [{"name":"как назвали","kind":"person|place|org|event|item|power|custom|term","fact":"что о нём известно из поста, 8–20 слов"}]. facts — новый факт о статье из «Упомянуты статьи Кодекса», которого в её описании нет (событие, решение, перемена): [{"title":"название статьи как в списке","fact":"8–20 слов"}]. Ничего нового — пустые списки. Не выдумывай и не повторяй известное.',
        tokens: 140,
        input: hits.length ? `Упомянуты статьи Кодекса: ${hits.map(x => `«${x.title}» — ${firstSent(x.text, 140)}`).join('; ')}` : '',
    };
}
export function kodeksAfterPost(i, j) {
    const r = j?.kodex;
    if (!r || typeof r !== 'object') return;
    const c = cfg();
    // свайп/реген этого поста — его прежние находки уходят
    c.inbox = c.inbox.filter(n => n.mes !== i);
    c.facts = c.facts.filter(f => f.mes !== i);
    for (const x of arr(r.new).slice(0, 4)) {
        const name = str(x?.name, 60);
        const fact = str(x?.fact, 200);
        if (!name || !fact || known(name)) continue;
        const kind = KIND2SEC[x?.kind] ? x.kind : 'term';
        const old = c.inbox.find(n => norm(n.name) === norm(name));
        if (old) { old.fact = fact; old.mes = i; } else c.inbox.push({ id: uid8(), name, kind, fact, mes: i, at: Date.now() });
    }
    for (const x of arr(r.facts).slice(0, 4)) {
        const it = findTitle(x?.title);
        const fact = str(x?.fact, 200);
        if (!it || !fact || norm(it.text).includes(norm(fact).slice(0, 40))) continue;
        c.facts.push({ id: uid8(), key: it.key, title: it.title, fact, mes: i, at: Date.now() });
    }
    if (c.inbox.length > 60) c.inbox = c.inbox.slice(-60);
    if (c.facts.length > 120) c.facts = c.facts.slice(-120);
    A.saveSettings();
}
/** Документ, пущенный в историю, — модели 12 ответов, как выпуск СМИ. */
export function kodeksPrompt(type) {
    if (!kodeksOn() || !A?.hasChat?.() || type === 'quiet' || type === 'impersonate') return '';
    const p = A.chatMeta().kodPush;
    if (!p) return '';
    if (A.lastAiIndex() - p.at > 12) { A.chatMeta().kodPush = null; A.saveMeta(); return ''; }
    return `[В мире есть документ — ${p.label} о «${p.title}»: ${p.text} — Он существует в этом мире: кто-то из персонажей может его найти, прочесть, процитировать или услышать о нём, если это к месту. Не пересказывай целиком и не тащи силой.]`;
}

// ───────────── на полях: чипы статей под постом ─────────────

const marginMemo = new Map();
const opened = new Map();   // пост → ключ открытой справки
function marginHits(m) {
    const h = A.hash(m.mes || '');
    const memo = marginMemo.get(m);
    if (memo && memo.h === h && memo.n === IDX.at) return memo.list;
    const t = norm(A.plainText(m.mes));
    const list = shown().filter(x => x.sec !== 'sort' && handles(x).some(k => t.includes(norm(k)))).sort((a, b) => Number(b.star) - Number(a.star)).slice(0, 6);
    marginMemo.set(m, { h, n: IDX.at, list });
    return list;
}
export function paintKodeks(el, id) {
    const old = el.querySelector(':scope .lf-kx-m');
    const chat = A.chatArr();
    const m = chat[id];
    if (!kodeksOn() || !cfg().margins || !m || m.is_user || m.is_system || id < chat.length - 30) { old?.remove(); return; }
    if (!IDX.list.length && !loading && Date.now() - IDX.tried > 60000) kodeksLoad().then(() => A.paintSoon?.()).catch(() => null);
    const hits = IDX.list.length ? marginHits(m) : [];
    // 0.84: места в той же полоске (карта Life: название и другие имена места)
    let ph = [];
    try { ph = A.placeHits?.(m) || []; } catch { /* */ }
    const pkeys = new Set(hits.map(h => A.norm(h.title.replace(/^[★◇\s]+/, '').split(/\s[—–-]\s|[:(/|]/)[0])));
    ph = ph.filter(p => !pkeys.has(A.norm(A.cut(String(p.name).split('·').pop().trim(), 40))));
    if (!hits.length && !ph.length) { old?.remove(); return; }
    const open = opened.get(id);
    const x = open ? hits.find(h => h.key === open) : null;
    const pl = open && String(open).startsWith('pl:') ? (() => { try { return A.placePop?.(String(open).slice(3)); } catch { return null; } })() : null;
    const html = `<div class="lf-kx-m lf-own">${hits.map(h => `<button class="${h.key === open ? 'on' : ''}" data-act="kx-m" data-k="${esc(h.key)}" data-mes="${id}">${icon((SECS.find(s => s[0] === h.sec) || SECS[9])[2])}${esc(A.cut(h.title.replace(/^[★◇\s]+/, '').split(/\s[—–-]\s|[:(/|]/)[0], 28))}</button>`).join('')}${ph.map(p => `<button class="${`pl:${p.key}` === open ? 'on' : ''}" data-act="kx-m" data-k="pl:${esc(p.key)}" data-mes="${id}">${icon('pin')}${esc(A.cut(String(p.name).split('·').pop().trim(), 28))}</button>`).join('')}
        ${x ? `<div class="lf-kx-pop"><b>${esc(x.title.replace(/^[★◇\s]+/, ''))}</b><span>${esc(firstSent(x.text, 260))}</span><button data-act="kx-go" data-k="${esc(x.key)}">статья →</button></div>` : ''}
        ${pl ? `<div class="lf-kx-pop"><b>${esc(pl.title)}</b><span>${esc(pl.line)}</span><button data-act="kx-plgo" data-loc="${esc(pl.raw)}">на карте →</button></div>` : ''}</div>`;
    const sig = String(A.hash(html));
    if (old && old.dataset.sig === sig) return;
    old?.remove();
    const host = el.querySelector('.mes_block') || el;
    const tmp = document.createElement('div');
    tmp.innerHTML = html;
    const node = tmp.firstElementChild;
    node.dataset.sig = sig;
    const anchor = host.querySelector(':scope > .mes_text');
    if (anchor) anchor.after(node); else host.append(node);
}
export function kodeksChatClick(act, el) {
    if (act !== 'kx-m' && act !== 'kx-go' && act !== 'kx-plgo') return false;
    if (act === 'kx-go') { A.openKodeks?.(el.dataset.k); return true; }
    if (act === 'kx-plgo') { A.openPlace?.(el.dataset.loc); return true; }
    const id = Number(el.dataset.mes);
    if (opened.get(id) === el.dataset.k) opened.delete(id); else opened.set(id, el.dataset.k);
    const box = el.closest('.mes');
    if (box) paintKodeks(box, id);
    return true;
}

// ───────────── клики и поля хаба ─────────────

export async function kodeksClick(act, el) {
    if (!act.startsWith('kx-')) return false;
    const c = cfg();
    const k = el?.dataset?.k || '';
    const v = el?.dataset?.v || '';
    const rerender = () => { A.render(); return true; };
    switch (act) {
        case 'kx-on': c.on = true; A.saveSettings(); return rerender();
        case 'kx-home': ui.view = 'home'; ui.diff = null; return rerender();
        case 'kx-sec': ui.view = 'sec'; ui.sec = v; return rerender();
        case 'kx-who': ui.view = 'who'; ui.who = v; return rerender();
        case 'kx-art': case 'kx-go': ui.view = 'art'; ui.key = k; ui.diff = null; return rerender();
        case 'kx-pairs': ui.view = 'pairs'; return rerender();
        case 'kx-pair': ui.view = 'pair'; ui.pair = [el.dataset.a, el.dataset.b]; return rerender();
        case 'kx-spoil': c.spoil = !c.spoil; A.saveSettings(); await kodeksLoad(true); return rerender();
        case 'kx-reload': await A.withBusy(el, () => kodeksLoad(true), 'Читаю…'); return rerender();
        case 'kx-edit': { const x = byKey(k); if (x) { ui.conflict = null; editSheet(x); } return true; }
        case 'kx-raw': { const x = byKey(k); if (x) openBooks({ book: x.book, uid: x.uid }); return true; }
        case 'kx-move': {
            const x = byKey(k);
            if (!x) return true;
            A.openSheet(`${icon('folder')} Раздел — ${esc(A.cut(x.title, 30))}`, `<div class="lf-chips wrap">${SECS.map(([id, t, ic]) => `<button class="lf-chip${x.sec === id ? ' on' : ''}" data-act="kx-move-set" data-k="${esc(k)}" data-v="${id}">${icon(ic)} ${esc(t)}</button>`).join('')}</div><div class="lf-hint">Пометка живёт в настройках Life, лорбук не трогаю.</div>`);
            return true;
        }
        case 'kx-move-set': { c.sec[k] = v; A.saveSettings(); const x = byKey(k); if (x) x.sec = v; A.closeSheet(); return rerender(); }
        case 'kx-e-kadd': {
            const inp = el.closest('.lf-sheet, .lf-kx-edit')?.querySelector('[data-in="kx-e-kadd"]');
            readEdit(el.closest('.lf-sheet') || document);
            for (const w of parseKeys(inp?.value || '')) if (!ui.edit.d.keys.includes(w)) ui.edit.d.keys.push(w);
            A.openSheet(`${icon('pencil')} ${esc(A.cut(ui.edit.d.title, 40))}`, editInner());
            return true;
        }
        case 'kx-e-kdel': readEdit(el.closest('.lf-sheet') || document); ui.edit.d.keys.splice(Number(el.dataset.n), 1); A.openSheet(`${icon('pencil')} ${esc(A.cut(ui.edit.d.title, 40))}`, editInner()); return true;
        case 'kx-e-st': readEdit(el.closest('.lf-sheet') || document); ui.edit.d.st = v; A.openSheet(`${icon('pencil')} ${esc(A.cut(ui.edit.d.title, 40))}`, editInner()); return true;
        case 'kx-e-pl': readEdit(el.closest('.lf-sheet') || document); ui.edit.d.pl = v; A.openSheet(`${icon('pencil')} ${esc(A.cut(ui.edit.d.title, 40))}`, editInner()); return true;
        case 'kx-e-save': case 'kx-e-mine': {
            readEdit(el.closest('.lf-sheet') || document);
            let r = '';
            await A.withBusy(el, async () => { r = await saveEdit(act === 'kx-e-mine'); }, 'Сохраняю…');
            if (r === 'conflict') { A.openSheet(`${icon('pencil')} ${esc(A.cut(ui.edit.d.title, 40))}`, editInner()); return true; }
            A.closeSheet();
            A.toast(r === 'same' ? 'info' : 'success', r === 'same' ? 'Ничего не поменялось' : 'Сохранено в лорбук', '✦ Кодекс', { timeOut: 1600 });
            return rerender();
        }
        case 'kx-e-theirs': { ui.conflict = null; await kodeksLoad(true); const x = byKey(ui.edit.key); if (x) editSheet(x); return true; }
        case 'kx-fact-x': c.facts = c.facts.filter(f => f.id !== v); A.saveSettings(); return rerender();
        case 'kx-inbox-x': c.inbox = c.inbox.filter(n => n.id !== v); A.saveSettings(); return rerender();
        case 'kx-new': { const n = c.inbox.find(x => x.id === v); if (n) newSheet(n); return true; }
        case 'kx-new-save': {
            const box = el.closest('.lf-sheet') || document;
            const val = (q) => box.querySelector(`[data-in="${q}"]`)?.value || '';
            const n = c.inbox.find(x => x.id === v);
            let key = '';
            await A.withBusy(el, async () => {
                key = await createEntry({ book: val('kx-n-book'), title: val('kx-n-title').trim() || n?.name || 'Новая запись', keys: parseKeys(val('kx-n-keys')), text: val('kx-n-text').trim(), sec: val('kx-n-sec'), from: n?.mes });
                c.inbox = c.inbox.filter(x => x.id !== v);
                A.saveSettings();
                await kodeksLoad(true);
            }, 'Создаю…');
            A.closeSheet();
            ui.view = 'art'; ui.key = key;
            return rerender();
        }
        case 'kx-merge': await A.withBusy(el, () => mergeFacts(k), 'Дописываю…'); return rerender();
        case 'kx-diff-no': { if (ui.diff) c.facts = c.facts.filter(f => !ui.diff.ids.includes(f.id)); ui.diff = null; A.saveSettings(); return rerender(); }
        case 'kx-diff-edit': { const x = byKey(ui.diff?.key); if (x) { editSheet(x, { title: x.title, text: ui.diff.after, keys: [...x.keys], st: strategy(x), pl: placeOf(x), eras: arr(x.gc?.eras).join(', '), secret: !!x.gc?.secret }); } return true; }
        case 'kx-diff-ok': {
            const x = byKey(ui.diff?.key);
            if (!x) return true;
            const d = ui.diff;
            let res = null;
            await A.withBusy(el, async () => {
                const { W } = await activeBooks();
                res = await commitEntry(W, x.book, x.uid, { content: d.after }, { baseSig: x.sig });
            }, 'Сохраняю…');
            if (res?.conflict) { A.toast('warning', 'Запись на сервере успела измениться — открой «Править» и реши, чью версию оставить', '✦ Кодекс', { timeOut: 4000 }); return true; }
            c.src[x.key] = [...arr(c.src[x.key]), ...d.mes.map(mes => ({ mes, at: Date.now() }))].slice(-8);
            c.facts = c.facts.filter(f => !d.ids.includes(f.id));
            ui.diff = null;
            A.saveSettings();
            await kodeksLoad(true);
            A.toast('success', 'Статья дописана', '✦ Кодекс', { timeOut: 1600 });
            return rerender();
        }
        case 'kx-voice-pick': {
            A.openSheet(`${icon('news')} Голоса мира`, `<div class="lf-hint">Документ изнутри мира по этой статье — по эпохе чата. Модели не уходит, пока не нажмёшь «пустить в историю».</div><div class="lf-pu-grid">${VOICES.map(([id, t]) => `<button class="lf-pu-tile" data-act="kx-voice" data-k="${esc(k)}" data-v="${id}"><b>${esc(t)}</b></button>`).join('')}</div>`);
            return true;
        }
        case 'kx-voice': { A.closeSheet(); await A.withBusy(document.querySelector(`[data-act="kx-voice-pick"][data-k="${CSS.escape(k)}"]`) || el, () => makeVoice(k, v), 'Пишу документ…'); return rerender(); }
        case 'kx-voice-x': { c.voices[k] = arr(c.voices[k]).filter(x => x.id !== v); A.saveSettings(); return rerender(); }
        case 'kx-push': {
            const x = byKey(k);
            const doc = arr(c.voices[k]).find(q => q.id === v);
            const cm = A.chatMeta();
            if (cm.kodPush?.id === v) cm.kodPush = null;
            else if (x && doc) cm.kodPush = { id: v, title: x.title.replace(/^[★◇\s]+/, ''), label: (VOICES.find(q => q[0] === doc.type) || ['', 'документ'])[1], text: A.cut(doc.text, 900), at: A.lastAiIndex() };
            A.saveMeta(); A.updatePrompt();
            return rerender();
        }
        case 'kx-check': await A.withBusy(el, () => checkFlags(k), 'Сверяю…'); { const f = c.flags[k]; A.toast(f?.list?.length ? 'warning' : 'success', f?.list?.length ? `Споров: ${f.list.length}` : 'Споров не нашла', '✦ Кодекс', { timeOut: 2000 }); } return rerender();
    }
    return false;
}
export function kodeksInput(el) {
    const k = el?.dataset?.in || '';
    if (!k.startsWith('kx-')) return false;
    if (k === 'kx-q') { ui.q = el.value || ''; if (ui.view === 'art' || ui.view === 'who' || ui.view === 'pair' || ui.view === 'pairs') ui.view = 'home'; A.render(); return true; }
    if (k === 'kx-margins') { cfg().margins = !!el.checked; A.saveSettings(); A.paintSoon?.(); return true; }
    if (k === 'kx-chron') { cfg().chron = !!el.checked; A.saveSettings(); return true; }
    return false;
}
