// Хронометр (0.78). Её слова 28.11: «Если персонаж упоминает что-то, он должен знать, что это было два дня назад,
// а не говорить наобум. Также не надо есть то, что уже поел час назад и забыл. По часам тоже неплохо отслеживать.
// Также желательно перепроверять, че там хуярит Хорае, и мб вести доп. трекер».
//
// Время считает код, модель получает готовые слова — внутри блока «Последние дни» (days.js):
//  · «Сейчас: пятница, 27 декабря 2024, 16:56 — вечер» — по Horae последнего поста;
//  · дни с днём недели и «вчера / позавчера / N дней назад»;
//  · «Сегодня по часам» — события Horae этого дня со временем поста и «N ч назад»;
//  · что и во сколько ели и пили — журнал; его ведёт Летописец тем же запросом (ключ "clock"), нового вызова нет.
// Летописец же прикидывает по тексту, сколько прошло от прошлого поста и спали ли; код сверяет это с Horae
// и ставит под постом чип «⚠ Время» — «так и надо» / «поправить». Глухие стены: на ход героя — только виденное им.

import { splitSummary } from './hsplit.js';
import { genderOf } from './qcolor.js';

let A = null;
let shiftDays = null;   // days.js: сдвинуть даты постов (с таймерами Life) — отдаёт index.js
export function initChrono(api, opt = {}) { A = api; shiftDays = opt.shiftDays || null; }

const esc = (v) => A.esc(v);
const pad = (n) => String(n).padStart(2, '0');
const MON = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const WD = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];
const WDS = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
const FRAME_OFF = ['flashback', 'dream', 'vision', 'memory'];
const isPost = (m) => (A.isPost ? A.isPost(m) : !!m && (!m.is_system || (!m.extra?.type && !m.extra?.life)));
const plural = (n, a, b, c) => (A?.plural ? A.plural(n, a, b, c) : (n % 10 === 1 && n % 100 !== 11 ? a : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? b : c));

function cfg() {
    const s = A.settings();
    if (!s.chrono || typeof s.chrono !== 'object') s.chrono = {};
    const c = s.chrono;
    if (c.on === undefined) c.on = true;        // время словами и «сегодня по часам» в блоке дней
    if (c.meals === undefined) c.meals = true;  // журнал еды (ключ "clock" у Летописца)
    if (c.check === undefined) c.check = true;  // сверка Horae: чип «⚠ Время» под постом
    return c;
}
export const chronoOn = () => !!A && cfg().on !== false;

function M() {
    const cm = A.chatMeta();
    if (!cm.chrono || typeof cm.chrono !== 'object') cm.chrono = {};
    const m = cm.chrono;
    if (!Array.isArray(m.meals)) m.meals = [];              // { i, who, what, kind: 'food'|'drink', key, min }
    if (!m.clock || typeof m.clock !== 'object') m.clock = {};  // номер поста → { passed (мин) | null, slept }
    if (!m.ok || typeof m.ok !== 'object') m.ok = {};          // номер поста → сигнатура «так и надо»
    return m;
}

// ───────────── время и даты ─────────────

/** «16:56», «4.56 вечера», «9:05 PM» → минуты от полуночи; не время — null. */
export function parseMin(t) {
    const s = String(t || '').trim().toLowerCase();
    const m = /(\d{1,2})\s*[:.]\s*(\d{2})(?:\s*(am|pm|a\.m\.|p\.m\.|утра|вечера|дня|ночи))?/.exec(s);
    if (!m) return null;
    let h = +m[1];
    const mi = +m[2];
    const suf = (m[3] || '').replace(/\./g, '');
    if ((suf === 'pm' || suf === 'вечера' || suf === 'дня') && h < 12) h += 12;
    if ((suf === 'am' || suf === 'ночи' || suf === 'утра') && h === 12) h = 0;
    if (h > 23 || mi > 59) return null;
    return h * 60 + mi;
}
export const hhmm = (min) => (Number.isFinite(min) ? `${pad(Math.floor((((min % 1440) + 1440) % 1440) / 60))}:${pad((((min % 1440) + 1440) % 1440) % 60)}` : '');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const keyDate = (k) => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(k || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; };
export function keyOf(raw) { const d = A.parseDate(raw); return d && !isNaN(d) ? ymd(d) : ''; }
export function addDays(k, n) { const d = keyDate(k); if (!d) return ''; d.setDate(d.getDate() + n); return ymd(d); }
/** b − a в днях; не даты — null. */
export function dayDiff(a, b) { const da = keyDate(a), db = keyDate(b); return da && db ? Math.round((db - da) / 864e5) : null; }

/** Как давно день k от сегодняшнего today: «вчера», «позавчера», «4 дня назад», «завтра», «через 3 дня». */
export function relDay(k, today) {
    const n = dayDiff(k, today);
    if (n === null) return '';
    if (n === 0) return 'сегодня';
    if (n === 1) return 'вчера';
    if (n === 2) return 'позавчера';
    if (n === -1) return 'завтра';
    if (n === -2) return 'послезавтра';
    if (n < 0) return `через ${-n} ${plural(-n, 'день', 'дня', 'дней')}`;
    if (n <= 30) return `${n} ${plural(n, 'день', 'дня', 'дней')} назад`;
    if (n < 60) return 'больше месяца назад';
    if (n < 365) { const mo = Math.round(n / 30); return `${mo} ${plural(mo, 'месяц', 'месяца', 'месяцев')} назад`; }
    const y = Math.round(n / 365);
    return `${y} ${plural(y, 'год', 'года', 'лет')} назад`;
}
export function wdOf(k, long = false) { const d = keyDate(k); return d ? (long ? WD : WDS)[d.getDay()] : ''; }
/** «чт, 26 декабря (вчера)»; сегодняшний — без скобки. */
export function dayWords(k, today, withYear = false) {
    const d = keyDate(k);
    if (!d) return String(k || '');
    const rel = today ? relDay(k, today) : '';
    return `${WDS[d.getDay()]}, ${d.getDate()} ${MON[d.getMonth()]}${withYear ? ` ${d.getFullYear()}` : ''}${rel && rel !== 'сегодня' ? ` (${rel})` : ''}`;
}
/** Минуты → «только что», «40 мин назад», «1,5 ч назад», «11 ч назад». */
export function agoWord(d) {
    if (!Number.isFinite(d) || d < 0) return '';
    if (d < 5) return 'только что';
    if (d < 55) return `${Math.max(5, Math.round(d / 5) * 5)} мин назад`;
    const h = d / 60;
    if (h < 10) return `${String(Math.round(h * 2) / 2).replace('.', ',')} ч назад`;
    return `${Math.round(h)} ч назад`;
}
export function partOfDay(min) {
    if (!Number.isFinite(min)) return '';
    const h = Math.floor(min / 60);
    if (h < 5) return 'ночь';
    if (h < 12) return 'утро';
    if (h < 17) return 'день';
    if (h < 23) return 'вечер';
    return 'ночь';
}
/** Сколько минут от стампа a до b (оба { key, min }); нет времени — null. */
export function minutesBetween(a, b) {
    if (!a?.key || !b?.key || !Number.isFinite(a.min) || !Number.isFinite(b.min)) return null;
    const dd = dayDiff(a.key, b.key);
    return dd === null ? null : dd * 1440 + (b.min - a.min);
}

// ───────────── время у каждого поста ─────────────

let memo = { sig: '', list: [] };
/** Время у каждого поста: { key, min, ownKey, ownMin } — Horae пишет его не в каждом, тянется от прошлого. */
export function stamps() {
    const chat = A.chatArr();
    const last = chat[chat.length - 1];
    const ts = last?.horae_meta?.timestamp;
    const sig = `${A.ctx().chatId || A.ctx().groupId}|${chat.length}|${String(last?.mes || '').length}|${A.chatMeta().ver || 0}|${ts?.story_date || ''}|${ts?.story_time || ''}`;
    if (memo.sig === sig) return memo.list;
    const out = new Array(chat.length);
    let key = '', min = null;
    for (let i = 0; i < chat.length; i++) {
        const meta = chat[i]?.horae_meta;
        const t = meta && !meta._skipHorae ? meta.timestamp : null;
        let ownKey = false, ownMin = false;
        if (t?.story_date) { const k = keyOf(t.story_date); if (k) { if (k !== key) min = null; key = k; ownKey = true; } }
        if (t?.story_time) { const mm = parseMin(t.story_time); if (mm !== null) { min = mm; ownMin = true; } }
        out[i] = { key, min, ownKey, ownMin };
    }
    memo = { sig, list: out };
    return out;
}
const frameOff = (i) => { const k = A.chronOf?.(i)?.frame?.kind; return !!k && FRAME_OFF.includes(k); };

/** «Сейчас» — время последнего поста с датой (флешбеки и сны не в счёт). */
export function nowStamp() {
    const st = stamps();
    for (let i = st.length - 1; i >= 0; i--) if (st[i]?.key && !frameOff(i)) return { ...st[i], i };
    return null;
}

/** «Сейчас: пятница, 27 декабря 2024, 16:56 — вечер». */
export function nowLine() {
    const n = nowStamp();
    if (!n?.key) return '';
    const d = keyDate(n.key);
    return `Сейчас: ${WD[d.getDay()]}, ${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}${Number.isFinite(n.min) ? `, ${hhmm(n.min)} — ${partOfDay(n.min)}` : ''}.`;
}

// ───────────── сегодня по часам ─────────────

/** События Horae за сегодня со временем поста: [{ i, min, t }]. sees(i) — глухие стены. */
export function todayRows(opt = {}) {
    const now = nowStamp();
    if (!now?.key) return [];
    const chat = A.chatArr();
    const st = stamps();
    const sees = typeof opt.sees === 'function' ? opt.sees : null;
    const rows = [];
    let strays = 0;
    for (let i = chat.length - 1; i >= 0; i--) {
        const s = st[i];
        if (!s?.key || frameOff(i)) continue;
        const dd = dayDiff(s.key, now.key);
        if (dd === null || dd < 0) continue;
        if (dd > 0) { if (++strays > 3) break; continue; }     // день кончился (пара «чужих» постов подряд — ещё не конец)
        strays = 0;
        const m = chat[i];
        if (!isPost(m) || m.is_user || (sees && !sees(i))) continue;
        const seen = new Set();
        for (const ev of m.horae_meta?.events || []) {
            for (const p of splitSummary(ev?.summary, ev?.level || '')) {
                const t = String(p.t || '').trim();
                if (!t || seen.has(t)) continue;
                seen.add(t);
                rows.push({ i, min: s.min, t });
            }
        }
    }
    return rows.reverse();
}

/** Строка модели: «Сегодня по часам: 09:20 (7,5 ч назад) — …; 13:10 (3,5 ч назад) — …». */
export function todayLine(opt = {}) {
    const now = nowStamp();
    const rows = todayRows(opt);
    if (!rows.length) return '';
    const max = opt.max || 10;
    const cut = rows.length > max ? rows.slice(-max) : rows;
    const parts = cut.map(r => {
        const ago = Number.isFinite(r.min) && Number.isFinite(now?.min) ? agoWord(now.min - r.min) : '';
        return `${Number.isFinite(r.min) ? hhmm(r.min) : '—'}${ago ? ` (${ago})` : ''} — ${r.t.replace(/[.\s]+$/, '')}`;
    });
    return `Сегодня по часам${rows.length > max ? ' (последнее)' : ''}: ${parts.join('; ')}.`;
}

// ───────────── что и во сколько ели ─────────────

const DRINK = /^(drink|питьё|питье|напиток)$/i;

function mealStamp(x) {
    const st = stamps()[x.i];
    return st?.key ? { key: st.key, min: st.min } : { key: x.key || '', min: Number.isFinite(x.min) ? x.min : null };
}

/** 1.6 — для Клиники (калории): всё съеденное и выпитое за последние days дней истории: [{ who, key, min, what, kind, i }]. */
export function mealsAll(days = 7) {
    const now = nowStamp();
    if (!now?.key) return [];
    const len = A.chatArr().length;
    const out = [];
    for (const x of M().meals) {
        if (x.i >= len) continue;
        const s = mealStamp(x);
        const dd = dayDiff(s.key, now.key);
        if (dd === null || dd < 0 || dd >= days) continue;
        out.push({ who: A.canonName(x.who) || x.who, key: s.key, min: s.min, what: x.what, kind: DRINK.test(x.kind) ? 'drink' : 'food', i: x.i });
    }
    return out;
}

/** Журнал за сегодня и последнее до сегодня — по людям: [{ who, today: [{min, what, kind}], last }]. */
export function mealsBook(opt = {}) {
    const now = nowStamp();
    if (!now?.key) return [];
    const sees = typeof opt.sees === 'function' ? opt.sees : null;
    const len = A.chatArr().length;
    const by = new Map();
    for (const x of M().meals) {
        if (x.i >= len || (sees && !sees(x.i))) continue;
        const s = mealStamp(x);
        const dd = dayDiff(s.key, now.key);
        if (dd === null || dd < 0 || dd > 2) continue;
        const who = A.canonName(x.who) || x.who;
        if (!by.has(who)) by.set(who, { who, today: [], last: null });
        const p = by.get(who);
        const row = { i: x.i, min: s.min, key: s.key, what: x.what, kind: DRINK.test(x.kind) ? 'drink' : 'food' };
        if (dd === 0) p.today.push(row);
        else if (!p.last || dayDiff(p.last.key, s.key) > 0 || (p.last.key === s.key && (s.min ?? 0) >= (p.last.min ?? 0))) p.last = row;
    }
    for (const p of by.values()) p.today.sort((a, b) => (a.min ?? 0) - (b.min ?? 0) || a.i - b.i);
    return [...by.values()];
}

/** Строка модели: «Ели и пили сегодня: Баки — 08:40 омлет (8 ч назад), 13:10 стейк (3,5 ч назад); Хеди — …». */
export function mealsLine(opt = {}) {
    if (!cfg().meals) return '';
    const now = nowStamp();
    const book = mealsBook(opt);
    if (!book.length) return '';
    const ago = (r) => (r.key === now.key && Number.isFinite(r.min) && Number.isFinite(now.min) ? agoWord(now.min - r.min) : relDay(r.key, now.key));
    const people = book.map(p => {
        const name = A.shortName ? A.shortName(p.who) : p.who;
        if (p.today.length) return `${name} — ${p.today.map(r => `${Number.isFinite(r.min) ? `${hhmm(r.min)} ` : ''}${r.what} (${ago(r)})`).join(', ')}`;
        if (p.last) return `${name} — сегодня ещё не ${genderOf(p.who) === 'f' ? 'ела' : 'ел'}; последнее: ${relDay(p.last.key, now.key)}${Number.isFinite(p.last.min) ? ` в ${hhmm(p.last.min)}` : ''}, ${p.last.what}`;
        return '';
    }).filter(Boolean);
    if (!people.length) return '';
    return `Ели и пили (уже съеденное не съедается заново; голод — по тому, сколько прошло): ${people.join('; ')}.`;
}

// ───────────── Летописец: ключ "clock" ─────────────

const CLOCK_RULE = `
clock — время В ЭТОМ ПОСТЕ, по ТЕКСТУ, а не по тегам: {"passed": сколько минут прошло от конца прошлого поста до конца этого (разговор — минуты, еда — полчаса, «через час» — 60, ночь сна — 420–540; не понять — null), "slept": true, если кто-то из главных за этот пост проспал ночь или несколько часов, иначе false, "meals": [{"who": "имя", "what": "что именно, 1–6 слов", "kind": "еда" или "питьё"}]}. В meals — только то, что едят или пьют ПРЯМО В ЭТОМ ПОСТЕ: не вспоминают, не обещают, не готовят на потом и не съели раньше. Вода глотком, жвачка, «пригубил» — не нужно. Ничего не ели — "meals": [].`;

export function chronoChron(i) {
    if (!A?.hasChat?.() || !chronoOn()) return null;
    const st = stamps();
    const cur = st[i];
    let p = i - 1;
    const chat = A.chatArr();
    while (p >= 0 && (!st[p]?.key || chat[p]?.is_user || !isPost(chat[p]))) p--;
    const tag = (s) => (s?.key ? `${dayWords(s.key, '', false)}${Number.isFinite(s.min) ? ` ${hhmm(s.min)}` : ''}` : '—');
    const input = `Время по тегу Horae: у прошлого поста — ${p >= 0 ? tag(st[p]) : '—'}, у этого — ${tag(cur)}.`;
    return { key: '"clock": {"passed": null, "slept": false, "meals": []}', rule: CLOCK_RULE, tokens: 110, input };
}

export function chronoAfterPost(i, j) {
    if (!chronoOn() || !A?.hasChat?.()) return;
    const c = j?.clock;
    if (!c || typeof c !== 'object') return;
    const m = M();
    const len = A.chatArr().length;
    // перерол этого же поста — его старые записи прочь; удалённые посты — тоже
    m.meals = m.meals.filter(x => x.i !== i && x.i < len);
    const pv = c.passed === null || c.passed === '' || c.passed === undefined ? NaN : Number(c.passed);
    m.clock[i] = { passed: Number.isFinite(pv) ? Math.max(0, Math.min(60 * 24 * 60, Math.round(pv))) : null, slept: c.slept === true || c.slept === 'true' };
    if (cfg().meals) {
        const st = stamps()[i] || {};
        const seen = new Set();
        for (const x of (Array.isArray(c.meals) ? c.meals : []).slice(0, 8)) {
            const who = A.canonName(String(x?.who || '').trim()) || String(x?.who || '').trim();
            const what = String(x?.what || '').replace(/\s+/g, ' ').trim().slice(0, 60);
            if (!who || what.length < 2) continue;
            const k = `${who}|${what.toLowerCase()}`;
            if (seen.has(k)) continue;
            seen.add(k);
            // то же самое тем же человеком за последние полчаса истории — это одна и та же еда
            const dup = m.meals.some(y => y.who === who && y.what.toLowerCase() === what.toLowerCase() && y.key === st.key
                && Number.isFinite(y.min) && Number.isFinite(st.min) && Math.abs(st.min - y.min) <= 30);
            if (dup) continue;
            m.meals.push({ i, who, what, kind: DRINK.test(String(x?.kind || '')) ? 'drink' : 'food', key: st.key || '', min: Number.isFinite(st.min) ? st.min : null });
        }
        if (m.meals.length > 400) m.meals.splice(0, m.meals.length - 400);
    }
    // часы храним только у свежих постов
    for (const k of Object.keys(m.clock)) if (+k < len - 300) delete m.clock[k];
    A.saveMeta();
    A.paintSoon?.();
}

// ───────────── сверка Horae ─────────────

const flagSig = (f) => `${f.kind}|${f.from}|${f.to}`;

/** Что не так со временем у поста i: { kind, text, fixKey, fixMin } или null. Если сбит уже прошлый пост — молчим:
 *  его поправят первым, а этот (Horae часто сам выправляется) после этого обычно в порядке. */
export function clockFlag(i) {
    if (!A?.hasChat?.() || !chronoOn() || cfg().check === false) return null;
    const f = rawFlag(i);
    if (!f) return null;
    const pf = rawFlag(f.p);
    if (pf && M().ok[f.p] !== flagSig(pf)) return null;
    return M().ok[i] === flagSig(f) ? null : f;
}

function rawFlag(i) {
    const chat = A.chatArr();
    const st = stamps();
    const cur = st[i];
    if (!cur?.key || !chat[i] || chat[i].is_user || !isPost(chat[i]) || frameOff(i)) return null;
    if (!cur.ownKey && !cur.ownMin) return null;              // Horae в этом посте время не писал — сверять нечего
    let p = i - 1;
    while (p >= 0 && (!st[p]?.key || chat[p]?.is_user || !isPost(chat[p]))) p--;
    if (p < 0 || frameOff(p) || chat[i]?.extra?.life) return null;   // отметка Life (перемотка) верна по определению
    const prev = st[p];
    const dd = dayDiff(prev.key, cur.key);
    if (dd === null || dd < 0 || dd > 3) return null;          // назад и больше 3 дней ловит Страж дат
    const clk = M().clock[i] || {};
    const est = Number.isFinite(clk.passed) ? clk.passed : null;
    const both = Number.isFinite(prev.min) && Number.isFinite(cur.min);
    const from = `${dayWords(prev.key, '')}${Number.isFinite(prev.min) ? ` ${hhmm(prev.min)}` : ''}`;
    const to = `${dayWords(cur.key, '')}${Number.isFinite(cur.min) ? ` ${hhmm(cur.min)}` : ''}`;
    const exp = (base) => (est !== null && Number.isFinite(prev.min) ? base + est : null);
    let f = null;
    if (dd === 0 && both && cur.min < prev.min - 20) {
        // часы пошли назад в тот же день: либо прошли полночь, а дату не перелистнули, либо просто сбились
        const e = exp(prev.min);
        const night = (e !== null && e >= 1440) || clk.slept || (est === null && prev.min >= 18 * 60 && cur.min <= 12 * 60);
        f = night
            ? { kind: 'night', text: `часы перешли за полночь (${hhmm(prev.min)} → ${hhmm(cur.min)}), а дата осталась ${dayWords(cur.key, '')}`, fixKey: addDays(cur.key, 1), fixMin: null }
            : { kind: 'back', text: `время пошло назад: ${hhmm(prev.min)} → ${hhmm(cur.min)}`, fixKey: '', fixMin: e !== null && e < 1440 ? e : null };
    } else if (dd === 0 && both && clk.slept && est !== null && est >= 300 && cur.min - prev.min < est - 180) {
        // проспали: за полночь — новая дата; нет — та же дата, но часы должны были уйти вперёд
        const e = prev.min + est;
        f = e >= 1440
            ? { kind: 'night', text: `по тексту проспали ~${Math.round(est / 60)} ч, а у Horae тот же день`, fixKey: addDays(cur.key, 1), fixMin: e % 1440 }
            : { kind: 'run', text: `по тексту проспали ~${Math.round(est / 60)} ч, а часы Horae сдвинулись на ${Math.max(0, Math.round((cur.min - prev.min) / 6) / 10).toString().replace('.', ',')} ч`, fixKey: '', fixMin: e };
    } else if (dd >= 1 && est !== null && est < 300 && !clk.slept) {
        const e = exp(prev.min);
        const span = both ? dd * 1440 + (cur.min - prev.min) : null;
        if (e === null ? est < 120 : e < 1440 && (span === null || span > est + 360)) {
            f = { kind: 'day', text: `дата перелистнулась (${from} → ${to}), а по тексту прошло ~${est < 60 ? `${est} мин` : `${Math.round(est / 30) / 2} ч`.replace('.', ',')}`, fixKey: prev.key, fixMin: e };
        }
    } else if (dd === 0 && both && est !== null && est < 90 && cur.min - prev.min >= est + 360) {
        f = { kind: 'run', text: `по тексту прошло ~${est} мин, а часы Horae ушли на ${Math.round((cur.min - prev.min) / 60)} ч (${hhmm(prev.min)} → ${hhmm(cur.min)})`, fixKey: '', fixMin: prev.min + est };
    }
    if (!f) return null;
    f.from = from;
    f.to = to;
    f.p = p;
    return f;
}

/** Чип под постом (последние 80). */
export function paintClock(el, id) {
    const old = el.querySelector(':scope .lf-clock');
    const chat = A.chatArr();
    const f = id >= chat.length - 80 ? clockFlag(id) : null;
    if (!f) { old?.remove(); return; }
    const fix = f.fixKey || Number.isFinite(f.fixMin);
    const want = [f.fixKey ? dayWords(f.fixKey, '') : '', Number.isFinite(f.fixMin) ? hhmm(f.fixMin) : ''].filter(Boolean).join(' ');
    const html = `<div class="lf-clock lf-slip lf-own"><span class="lf-slip-chip">⚠ <b>Время:</b> ${esc(f.text)}
        <button data-act="clk-ok" data-mes="${id}">так и надо</button>${fix ? `<button class="main" data-act="clk-fix" data-mes="${id}">${esc(`→ ${want}`)}</button>` : ''}<button data-act="clk-set" data-mes="${id}">руками</button></span></div>`;
    const sig = A.hash ? A.hash(html) : html.length;
    if (old && old.dataset.sig === String(sig)) return;
    old?.remove();
    const host = el.querySelector('.mes_block') || el;
    const tmp = document.createElement('div');
    tmp.innerHTML = html;
    const node = tmp.firstElementChild;
    node.dataset.sig = String(sig);
    const anchor = host.querySelector(':scope > .mes_text');
    if (anchor) anchor.after(node); else host.append(node);
}

function setStamp(m, { date, min } = {}) {
    if (!m.horae_meta || typeof m.horae_meta !== 'object') m.horae_meta = A.emptyMeta ? A.emptyMeta() : { timestamp: {} };
    if (!m.horae_meta.timestamp || typeof m.horae_meta.timestamp !== 'object') m.horae_meta.timestamp = { story_date: '', story_time: '', absolute: '' };
    if (date) m.horae_meta.timestamp.story_date = date;
    if (Number.isFinite(min)) m.horae_meta.timestamp.story_time = hhmm(min);
}

/** Поставить посту i дату (ключ ГГГГ-ММ-ДД) и/или время. Дата сдвигает и посты после него (они тянут её от этого). */
async function applyFix(i, key, min) {
    const chat = A.chatArr();
    const m = chat[i];
    if (!m) return;
    const st = stamps();
    const was = st[i]?.key;
    if (key && was && key !== was) {
        const delta = dayDiff(was, key);
        if (shiftDays && delta) await shiftDays(i, delta);
        else { const d = keyDate(key); setStamp(m, { date: `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}` }); }
    }
    if (Number.isFinite(min)) setStamp(m, { min });
    memo.sig = '';
    const cm = A.chatMeta();
    cm.ver = (cm.ver || 0) + 1;
    try { await A.ctx().saveChat?.(); } catch (e) { console.warn('[Life] хронометр: сохранить чат', e); }
    A.saveMeta();
    A.paintSoon?.();
}

export async function chronoClick(act, el) {
    if (!act?.startsWith?.('clk-')) return false;
    const i = Number(el?.dataset?.mes);
    switch (act) {
        case 'clk-ok': {
            const f = clockFlag(i);
            if (f) { M().ok[i] = flagSig(f); A.saveMeta(); }
            A.paintSoon?.();
            return true;
        }
        case 'clk-fix': {
            const f = clockFlag(i);
            if (!f) return true;
            await applyFix(i, f.fixKey, f.fixMin);
            A.toast?.('success', 'Время поправлено — Horae дальше пойдёт от него.', '✦ Хронометр');
            return true;
        }
        case 'clk-set': {
            const st = stamps()[i] || {};
            const d = keyDate(st.key) || new Date();
            A.openSheet(`${A.icon ? A.icon('clock') : ''} Время поста #${i}`, `<div class="lf-hint">Сейчас у Horae: ${esc(st.key ? dayWords(st.key, '', true) : '—')}${Number.isFinite(st.min) ? `, ${hhmm(st.min)}` : ''}. Поставь как было на самом деле — посты после него сдвинутся на столько же дней.</div>
                <div class="lf-field"><label>Дата</label><input type="date" data-in="clk-date" value="${ymd(d)}"></div>
                <div class="lf-field"><label>Время</label><input type="time" data-in="clk-time" value="${Number.isFinite(st.min) ? hhmm(st.min) : ''}"></div>
                <div class="lf-actions"><button class="lf-btn primary" data-act="clk-save" data-mes="${i}">Сохранить</button></div>`);
            return true;
        }
        case 'clk-save': {
            const box = el.closest('.lf-sheet') || document;
            const key = String(box.querySelector('[data-in="clk-date"]')?.value || '').trim();
            const min = parseMin(box.querySelector('[data-in="clk-time"]')?.value || '');
            await applyFix(i, /^\d{4}-\d\d-\d\d$/.test(key) ? key : '', min);
            A.closeSheet?.();
            A.toast?.('success', 'Время поста поправлено.', '✦ Хронометр');
            return true;
        }
        case 'clk-meal-del': {
            const m = M();
            const k = Number(el.dataset.k);
            if (Number.isFinite(k) && m.meals[k]) { m.meals.splice(k, 1); A.saveMeta(); A.render?.(); }
            return true;
        }
        case 'clk-opt': {
            const c = cfg();
            const k = el.dataset.k;
            if (['on', 'meals', 'check'].includes(k)) { c[k] = !(c[k] !== false); A.saveSettings?.(); A.render?.(); A.paintSoon?.(); }
            return true;
        }
        default: return false;
    }
}

// ───────────── экран: Мир → Дни, сверху ─────────────

export function chronoHtml() {
    if (!A?.hasChat?.()) return '';
    const c = cfg();
    const now = nowStamp();
    const opt = (k, label) => `<button class="lf-chip${c[k] !== false ? ' on' : ''}" data-act="clk-opt" data-k="${k}">${label}</button>`;
    const head = `<div class="lf-field"><label>⏱ Хронометр</label><div class="lf-chips">${opt('on', 'время словами модели')}${opt('meals', 'журнал еды')}${opt('check', 'сверка Horae')}</div></div>`;
    if (!now?.key) return `${head}<div class="lf-empty small">Horae ещё не записал дату — Хронометр начнёт с первой.</div>`;
    const rows = todayRows();
    const book = mealsBook();
    const all = M().meals;
    const idx = (r) => all.findIndex(x => x.i === r.i && x.what === r.what);
    const mealRow = (p) => {
        const name = A.shortName ? A.shortName(p.who) : p.who;
        const today = p.today.map(r => `<span class="lf-chip">${Number.isFinite(r.min) ? `${hhmm(r.min)} · ` : ''}${esc(r.what)}${r.kind === 'drink' ? ' 🥤' : ''}<button data-act="clk-meal-del" data-k="${idx(r)}" title="убрать">×</button></span>`).join('');
        const last = !p.today.length && p.last ? `<small class="lf-dim">сегодня не ел(а) · последнее — ${esc(relDay(p.last.key, now.key))}${Number.isFinite(p.last.min) ? ` в ${hhmm(p.last.min)}` : ''}: ${esc(p.last.what)}</small>` : '';
        return `<div class="lf-clock-meal"><b>${esc(name)}</b> ${today}${last}</div>`;
    };
    return `${head}
    <article class="lf-day today lf-clock-now">
        <header><b>${esc(nowLine().replace(/^Сейчас: /, '').replace(/\.$/, ''))}</b><small>сейчас · по Horae, пост #${now.i}</small></header>
        ${rows.length ? `<ol class="lf-clock-rows">${rows.slice(-14).map(r => `<li><b>${Number.isFinite(r.min) ? hhmm(r.min) : '—'}</b> ${esc(r.t)}</li>`).join('')}</ol>` : '<p class="lf-dim">Сегодня Horae событий ещё не записал.</p>'}
        ${c.meals ? (book.length ? book.map(mealRow).join('') : '<p class="lf-dim">Еды за сегодня в журнале нет — Летописец запишет, как только кто-то поест в посте.</p>') : ''}
    </article>`;
}
