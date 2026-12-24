// 🎂 Возраст по дате рождения и знак зодиака (1.6) — по мотивам проверки возраста и знака по дате рождения
// TavernOS HUD (alewwi), код свой; см. NOTICE-HUD.md. Её выбор 15.12 — пп. 13–14.
// Даты рождения — общие на мир (настройки): вписать руками или «Найти по лорбукам» (умная модель). Возраст Life считает
// на дату истории сама — в 1943-м и в 2024-м он разный. Летописец замечает, когда в посте назван чей-то возраст;
// не сходится с датой — под постом «⚠ возраст»: «по дате» (поправить фразу), «как в посте» (сдвинуть год), «не трогать».
// 1.17.2: дни рождения людей чата сами встают в Календарь (оттуда их берут Праздники и Дом), и бывает дата-тайна — см. ниже.

import { str, arr, mount } from './hudkit.js';
import { push } from './push.js';

let A = null;
export function initBorn(api) { A = api; }
const esc = (v) => A.esc(v);

function cfg() {
    const s = A.settings();
    if (!s.born || typeof s.born !== 'object') s.born = {};
    const c = s.born;
    if (!c.list || typeof c.list !== 'object') c.list = {};   // имя → «ДД.ММ.ГГГГ» | «ДД.ММ»
    if (!c.hush || typeof c.hush !== 'object') c.hush = {};   // 1.17.2: имя → { why, first } — дата, которой в истории ещё никто не знает
    if (c.on === undefined) c.on = true;
    if (c.feed === undefined) c.feed = true;
    if (c.cal === undefined) c.cal = true;
    return c;
}
const on = () => !!A && A.settings().enabled !== false && cfg().on !== false;
function M() {
    const cm = A.chatMeta();
    if (!cm.born || typeof cm.born !== 'object') cm.born = {};
    if (!cm.born.flags || typeof cm.born.flags !== 'object') cm.born.flags = {};   // пост → [{ who, said, real, q }]
    if (!cm.born.known || typeof cm.born.known !== 'object') cm.born.known = {};   // тайна открылась в этом чате: имя → { mes | me, d, told }
    return cm.born;
}

/** «ДД.ММ.ГГГГ», «ГГГГ-ММ-ДД», «ДД.ММ» → { d, m, y|null }. */
export function parseDob(t) {
    t = String(t || '').trim();
    let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (m) return { d: +m[3], m: +m[2], y: +m[1] };
    m = t.match(/^(\d{1,2})[.\/](\d{1,2})(?:[.\/](\d{4}))?$/);
    if (m) return { d: +m[1], m: +m[2], y: m[3] ? +m[3] : null };
    return null;
}
export function ageAt(dob, date) {
    if (!dob?.y || !date || isNaN(date)) return null;
    let a = date.getFullYear() - dob.y;
    if (date.getMonth() + 1 < dob.m || (date.getMonth() + 1 === dob.m && date.getDate() < dob.d)) a--;
    return a >= 0 && a < 200 ? a : null;
}
const SIGNS = [['Козерог', '♑', 1, 19], ['Водолей', '♒', 2, 18], ['Рыбы', '♓', 3, 20], ['Овен', '♈', 4, 19], ['Телец', '♉', 5, 20], ['Близнецы', '♊', 6, 20],
    ['Рак', '♋', 7, 22], ['Лев', '♌', 8, 22], ['Дева', '♍', 9, 22], ['Весы', '♎', 10, 22], ['Скорпион', '♏', 11, 21], ['Стрелец', '♐', 12, 21], ['Козерог', '♑', 12, 31]];
/** Знак по дню и месяцу: [имя, значок]. */
export function zodiac(d, m) {
    for (const [n, g, mm, last] of SIGNS) if (m === mm && d <= last) return [n, g];
    const nxt = SIGNS.find(x => x[2] === m + 1) || SIGNS[0];
    return [nxt[0], nxt[1]];
}
const storyDate = () => { const d = A.parseDate?.(A.worldState()?.timestamp?.story_date); return d && !isNaN(d) ? d : null; };
const keyIn = (o, who) => Object.keys(o || {}).find(n => A.sameName(n, who)) || '';
const dobOf = (who) => { const c = cfg(); const k = keyIn(c.list, who); return k ? parseDob(c.list[k]) : null; };

const DAY = 864e5;
const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const day0 = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const plural = (n, a, b, c) => (A.plural ? A.plural(n, a, b, c) : c);
/** Ближайший день рождения с этого дня: { date, days, age — сколько исполнится }. */
function nextBday(dob, from) {
    const t = day0(from);
    let b = new Date(t.getFullYear(), dob.m - 1, dob.d);
    if (b < t) b = new Date(t.getFullYear() + 1, dob.m - 1, dob.d);
    return { date: b, days: Math.round((b - t) / DAY), age: dob.y ? b.getFullYear() - dob.y : null };
}
const dayWord = (n) => (n === 0 ? 'сегодня' : n === 1 ? 'завтра' : n === 2 ? 'послезавтра' : `через ${n} ${plural(n, 'день', 'дня', 'дней')}`);

// ───────────── 1.17.2: дата-тайна ─────────────
// Её канон 24.12.2026: настоящей даты рождения Хеди в истории не знает никто — в документах мать записала другую. Такую дату Life
// держит при себе: ни возраста, ни «через три дня день рождения», ни строки в Календаре модель не получает. Прозвучала в посте —
// её или чужом — в этом чате она открыта: дни считаются, день встаёт в Календарь, модель узнаёт, почему дата была другая. Пост
// свайпнули, удалили или поправили — снова тайна. Руками — «Уже знают» и «Снова тайна». Тексты приезжают посевом, в коде их нет.

const MON_RU = ['январ', 'феврал', 'март', 'апрел', 'ма[йя]', 'июн', 'июл', 'август', 'сентябр', 'октябр', 'ноябр', 'декабр'];
const MON_EN = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
const ORD = ['', 'перв', 'втор', 'трет', 'четв[её]рт', 'пят', 'шест', 'седьм', 'восьм', 'девят', 'десят', 'одиннадцат', 'двенадцат', 'тринадцат',
    'четырнадцат', 'пятнадцат', 'шестнадцат', 'семнадцат', 'восемнадцат', 'девятнадцат', 'двадцат'];
const TEN_O = { 3: 'тридцат', 4: 'сороков', 5: 'пятидесят', 6: 'шестидесят', 7: 'семидесят', 8: 'восьмидесят', 9: 'девяност' };
const TEN_W = { 2: 'двадцать', 3: 'тридцать', 4: 'сорок', 5: 'пятьдесят', 6: 'шестьдесят', 7: 'семьдесят', 8: 'восемьдесят', 9: 'девяносто' };
/** «тридцать первого», «восемьдесят восьмом» — порядковое словами, в любом падеже. */
const ordRe = (n) => `${n <= 20 ? ORD[n] : n % 10 ? `${TEN_W[Math.floor(n / 10)]}[\\s-]+${ORD[n % 10]}` : TEN_O[n / 10]}[а-яё]{0,4}`;
const BIRTH = /родил(?:ас|ся|а(?![а-яё])|и(?![а-яё]))|рожд[её]н|именин|(?<![а-яё])др(?![а-яё])|birth|(?<![a-z])born(?![a-z])/iu;
const reMemo = new Map();
/** Дата словами и цифрами: full — с годом (её одной довольно), day — без года (нужно ещё «родилась» или «день рождения» в той же фразе). */
function dobRe({ d, m, y }) {
    const k = `${d}.${m}.${y || ''}`;
    if (reMemo.has(k)) return reMemo.get(k);
    const rom = ROMAN[m - 1].replace(/X/g, '[XХ]').replace(/I/g, '[IІ]');
    const dd = `(?<!\\d)0?${d}`, sep = '\\s?[./\\-–]\\s?', mon = `(?:0?${m}|${rom})`;
    const word = `(?:${dd}(?:\\s?-?(?:го|е|ое|ого))?|(?<![а-яё])${d < 10 ? '(?<!(?:двадцать|тридцать)[\\s-]+)' : ''}${ordRe(d)})\\s+(?:${MON_RU[m - 1]})[а-яё]{0,3}`;
    const en = `${MON_EN[m - 1]}[a-z]*\\.?`;
    const day = [`${dd}${sep}${mon}(?!\\s?[./\\-–]?\\d)`, `${dd}\\s+${rom}(?![\\s./\\-–]*\\d)`, word, `(?<![a-z])${en}\\s+${d}(?:st|nd|rd|th)?(?!\\d)`, `${dd}(?:st|nd|rd|th)?\\s+(?:of\\s+)?${en}`];
    let full = null;
    if (y) {
        const yy = pad(y % 100), num = `(?:${Math.floor(y / 100)}|['’])?${yy}(?!\\d)`;
        const year = y % 100 ? `(?:${num}|${ordRe(y % 100)})` : `(?:${y}(?!\\d)|двухтысячн)`;
        full = [`${dd}${sep}${mon}${sep}${num}`, `${dd}\\s+${rom}\\s+${num}`, `(?<!\\d)${y}[./-]0?${m}[./-]${dd}(?!\\d)`, `(?<!\\d)0?${m}/0?${d}/${num}`,
            `${word}[^.!?…\\n]{0,45}?${year}`, `(?<![a-z])${en}\\s+${d}(?:st|nd|rd|th)?,?\\s+${y}`, `${dd}(?:st|nd|rd|th)?\\s+(?:of\\s+)?${en},?\\s+${y}`];
    }
    const out = { full: full && new RegExp(full.join('|'), 'iu'), day: new RegExp(day.join('|'), 'giu') };
    reMemo.set(k, out);
    return out;
}
/** Звучит ли в тексте эта дата рождения. «31 декабря» само по себе — ещё не она: Новый год на носу. */
export function saysDob(text, dob) {
    const t = String(text || ''), re = dobRe(dob);
    if (re.full?.test(t)) return true;
    for (const x of t.matchAll(re.day)) {
        const L = t.slice(Math.max(0, x.index - 160), x.index), R = t.slice(x.index + x[0].length, x.index + x[0].length + 120);
        const ends = [...L.matchAll(/[.!?…]+(?=\s|$)|\n/g)];
        // «Когда ты родилась? — Тридцать первого декабря»: вопрос — та же фраза
        while (ends.length && /\?/.test(ends[ends.length - 1][0])) ends.pop();
        const last = ends[ends.length - 1], stop = R.search(/[.!?…](?=\s|$)|\n/);
        if (BIRTH.test(`${last ? L.slice(last.index + last[0].length) : L} ${stop < 0 ? R : R.slice(0, stop)}`)) return true;
    }
    return false;
}
const saidMemo = new WeakMap();
function saidIn(m, dob) {
    if (!m || typeof m !== 'object') return false;
    let c = saidMemo.get(m);
    if (!c || c.mes !== m.mes) saidMemo.set(m, c = { mes: m.mes, by: {} });
    return c.by[`${dob.d}.${dob.m}.${dob.y}`] ??= saysDob(A.plainText ? A.plainText(m.mes) : m.mes, dob);
}

const hushOf = (who) => { const c = cfg(); const k = keyIn(c.hush, who); return k ? { ...c.hush[k], k } : null; };
const OPEN = { free: true };
/** Знают ли дату в этом чате: OPEN — она не тайна; запись { mes | me, d } — открылась; null — пока нет. swipe — последний ответ переписывают: его как будто нет. */
function openOf(who, swipe = false) {
    const h = hushOf(who);
    if (!h) return OPEN;
    const dob = dobOf(h.k);
    if (!dob) return null;
    const K = M().known, rec = K[h.k], chat = A.chatArr() || [], last = chat.length - 1;
    if (rec?.me || (rec?.mes != null && last < 0)) return rec;   // чат ещё грузится — судить рано
    const hit = (i) => i >= 0 && i <= last && !(swipe && i === last) && i > (rec?.no ?? -1) && saidIn(chat[i], dob);
    if (Number.isInteger(rec?.mes)) for (let n = 0; n <= 8; n++) for (const i of n ? [rec.mes - n, rec.mes + n] : [rec.mes]) if (hit(i)) { rec.mes = i; return rec; }
    // открытой была, а на прежнем месте её нет — ищем по всему чату (удалили много постов разом); иначе — среди свежих
    for (let i = last; i >= 0 && (rec?.mes != null || i > last - 14); i--) if (hit(i)) {
        const d = storyDate();
        K[h.k] = { mes: i, d: rec?.d || (d ? ymd(d) : ''), ...(rec?.told ? { told: true } : {}), ...(rec?.no != null ? { no: rec.no } : {}) };
        A.saveMeta();
        return K[h.k];
    }
    if (rec && rec.mes != null && !swipe) { if (rec.no != null) K[h.k] = { no: rec.no }; else delete K[h.k]; A.saveMeta(); }
    return null;
}
/** Первый день рождения после того, как дата открылась. */
function firstBday(dob, rec) {
    const m = String(rec?.d || '').match(/^(\d{4})-(\d{2})-(\d{2})$/), d = m ? new Date(+m[1], +m[2] - 1, +m[3]) : storyDate();
    return d ? nextBday(dob, d) : null;
}
/** Событие Календаря выдаёт тайну: день рождения того, о чьей дате в истории ещё не знают. Ей оно видно, модели и Праздникам — нет. */
export function bornLeak(e) {
    if (e?.kind !== 'birthday' || !on() || !A.hasChat()) return false;
    return Object.keys(cfg().hush).some(k => {
        const dob = dobOf(k), who = arr(e.who).filter(Boolean);
        return !!dob && String(e.d).slice(5) === `${pad(dob.m)}-${pad(dob.d)}` && (!who.length || who.some(n => A.sameName(n, k))) && !openOf(k);
    });
}

/** Дни рождения людей этого чата — в Календарь Life (мост calEvents); отсюда их берут Праздники и Дом. */
export function bornCalEvents(from, to) {
    if (!on() || cfg().cal === false || !A.hasChat()) return [];
    const ppl = [];
    for (const n of [A.ctx().name1, ...A.groupMembers()].map(A.canonName)) if (n && !ppl.some(x => A.sameName(x, n))) ppl.push(n);
    const y0 = +String(from).slice(0, 4), y1 = +String(to).slice(0, 4), out = [];
    for (const who of ppl) {
        const dob = dobOf(who);
        if (!dob) continue;
        const rec = openOf(who), h = rec?.free ? null : hushOf(who), first = h && rec ? ymd(firstBday(dob, rec)?.date || new Date(0)) : '';
        for (let y = y0; y <= y1 && y - y0 < 3; y++) {
            const d = ymd(new Date(y, dob.m - 1, dob.d));
            if (d < from || d > to || (dob.y && y <= dob.y)) continue;
            const age = dob.y ? y - dob.y : 0, is = d === first;
            const id = `born:${keyIn(cfg().list, who)}`;
            out.push({ key: `${id}:${y}`, id, d, title: is && h.first ? h.first : `День рождения: ${A.shortName(who)}`, kind: 'birthday', who: [who], turns: age,
                note: [age ? `исполняется ${age}` : '', is && h.why ? `${h.why}; знают об этом только те, кому рассказали` : ''].filter(Boolean).join('; '), ...(rec ? {} : { hush: true }) });   // hush — видно ей, модели и соседям нет
        }
    }
    return out;
}

/** Посев «от Claude»: { имя: "ДД.ММ.ГГГГ" | { date, secret, why, first } }. Дата из посева важнее старой: её правят, когда канон уточнился. */
export function bornSeed(map) {
    const c = cfg();
    let n = 0;
    for (const [name, v] of Object.entries(map && typeof map === 'object' ? map : {})) {
        const who = A.canonName(name), o = v && typeof v === 'object' ? v : { date: v }, date = str(o.date, 12);
        if (!who || !parseDob(date)) continue;
        for (const L of [c.list, c.hush]) for (const k of Object.keys(L)) if (A.sameName(k, who)) delete L[k];
        c.list[who] = date;
        if (o.secret) c.hush[who] = { why: str(o.why, 900), first: str(o.first, 80) };
        n++;
    }
    return n;
}

/** Строка о человеке: «31 год · ♓ Рыбы · ДР 14.03». */
export function bornLine(who) {
    const dob = dobOf(who);
    if (!dob) return '';
    const age = ageAt(dob, storyDate());
    const [sign, g] = zodiac(dob.d, dob.m);
    return [age !== null ? `${age} ${A.plural ? A.plural(age, 'год', 'года', 'лет') : 'лет'}` : '', `${g} ${sign}`, `ДР ${String(dob.d).padStart(2, '0')}.${String(dob.m).padStart(2, '0')}${dob.y ? `.${dob.y}` : ''}`].filter(Boolean).join(' · ');
}

// ───────────── Летописец ─────────────

const RULE = `
ages — если в посте ПРЯМО назван чей-то возраст (числом или словами: «мне двадцать пять», «ей уже тридцать»): [{"who":"чей","age":число,"q":"фраза из поста дословно, 3-10 слов"}]. Иначе [].`;

export function bornChron() {
    if (!on() || !A.hasChat() || !Object.keys(cfg().list).length) return null;
    return { key: '"ages": []', rule: RULE, tokens: 40, input: '' };
}

export function bornAfterPost(i, j) {
    if (!on()) return;
    const f = M().flags;
    delete f[i];
    const d = storyDate();
    const out = [];
    for (const r of arr(j?.ages).slice(0, 4)) {
        const who = A.canonName(str(r?.who, 50));
        const said = Math.round(Number(r?.age));
        if (!who || !Number.isFinite(said)) continue;
        const real = openOf(who) ? ageAt(dobOf(who), d) : null;   // о тайне спорить нечем: в истории возраст пока по документам
        if (real !== null && Math.abs(real - said) >= 1) out.push({ who, said, real, q: str(r?.q, 140) });
    }
    if (out.length) f[i] = out;
    for (const k of Object.keys(cfg().hush)) {
        const rec = openOf(k), b = rec && !rec.free && !rec.told ? firstBday(dobOf(k), rec) : null;
        if (!b) continue;
        rec.told = true;
        push({ app: 'Возраст', icon: 'gift', tint: '#e7c77a', title: `${A.shortName(k)}: дата рождения прозвучала`, text: `${cfg().list[k] || ''} — теперь её знают. День рождения ${dayWord(b.days)}, он в Календаре` });
    }
    A.saveMeta();
}

export function paintBorn(el, id) {
    const l = on() ? (M().flags[id] || []).filter(x => !x.off) : [];
    if (!l.length) { mount(el, 'lf-born', '', A.hash); return; }
    mount(el, 'lf-born', `<div class="lf-born lf-own">${l.map((x, n) => `<div class="lf-born-r">⚠ <b>возраст ${esc(A.shortName(x.who))}</b>: в посте ${x.said}, по дате рождения ${x.real}
        <button class="lf-chip" data-act="born-fix" data-mes="${id}" data-n="${n}">по дате</button><button class="lf-chip" data-act="born-keep" data-mes="${id}" data-n="${n}">как в посте</button><button class="lf-link" data-act="born-no" data-mes="${id}" data-n="${n}">не трогать</button></div>`).join('')}</div>`, A.hash);
}

// ───────────── модели ─────────────

export function bornPrompt(type) {
    if (!on() || !cfg().feed || !A.hasChat() || type === 'quiet' || type === 'impersonate') return '';
    const d = storyDate();
    if (!d) return '';
    const here = [A.ctx().name1, ...(A.worldState().scene?.characters_present || [])].map(A.canonName).filter(Boolean);
    const rows = [], out = [];
    let soon = false;
    for (const [n, raw] of Object.entries(cfg().list)) {
        if (!here.some(h => A.sameName(h, n))) continue;
        const dob = parseDob(raw), rec = dob ? openOf(n, type === 'swipe') : null;
        if (!rec) continue;   // тайна — ни слова: возраст модель берёт из карточки
        const name = A.shortName(n), age = ageAt(dob, d), b = nextBday(dob, d), now = rec.free ? '' : `род. ${raw}, в документах другая дата`;
        // сам день — в Календаре (или в Праздниках), здесь — сколько исполнится
        const near = b.days > 3 ? '' : b.age === null ? `${dayWord(b.days)} день рождения` : b.days ? `${dayWord(b.days)} исполнится ${b.age}` : 'исполнилось сегодня';
        if (near) soon = true;
        if (age !== null || near) rows.push(`${name}${age !== null ? ` — ${age}` : ''}${near || now ? ` (${near || now})` : ''}`);
        const h = rec.free ? null : hushOf(n), f = h?.why ? firstBday(dob, rec) : null;
        if (!f) continue;
        const k = Math.round((f.date - day0(d)) / DAY), is = `первый настоящий день рождения${f.age ? `, ${k > 0 ? 'исполнится' : 'исполнилось'} ${f.age}` : ''}`;
        if (k >= -1) out.push(`[Открылось в истории: ${h.why}. ${k > 0 ? `${A.cap ? A.cap(dayWord(k)) : dayWord(k)}, ${pad(dob.d)}.${pad(dob.m)}, — ${is}` : k === 0 ? `Сегодня — ${is}` : `Вчера был ${is}`}. Знают те, при ком это прозвучало или кому рассказали.]`);
    }
    if (rows.length && (soon || A.chatArr().length % 8 === 0)) out.push(`[Возраст на дату истории (по датам рождения): ${rows.join(', ')}. Не путай возраст.]`);
    return out.join('\n');
}

// ───────────── вид и правка ─────────────

export function bornHtml(who) {
    if (!on()) return '';
    const name = A.canonName(who);
    const c = cfg();
    const k = Object.keys(c.list).find(n => A.sameName(n, name));
    const line = bornLine(name);
    const h = hushOf(name), rec = h && A.hasChat() ? openOf(name) : null;
    const hush = !h || !line ? '' : `<div class="lf-born-h">${rec ? `✓ ${rec.me ? 'В этой истории дату уже знают' : `Дата прозвучала в посте #${rec.mes}`}: день рождения в Календаре, модель о нём помнит` : '🤫 В этой истории настоящей даты пока не знает никто: модель о ней молчит. Прозвучит в посте — Life заметит сам'}
        <button class="lf-chip" data-act="${rec ? 'born-shut' : 'born-open'}" data-who="${esc(name)}">${rec ? 'Снова тайна' : 'Уже знают'}</button></div>`;
    return `${A.sec('Возраст и знак', line ? '' : 'дата рождения не вписана')}<div class="lf-born-p">${line ? `<b>🎂 ${esc(line)}</b>` : ''}${hush}
        <div class="lf-inline"><input type="text" data-in="born-d" data-who="${esc(name)}" value="${esc(k ? c.list[k] : '')}" placeholder="ДД.ММ.ГГГГ"><button class="lf-btn small" data-act="born-set" data-who="${esc(name)}">${A.icon('check')}</button><button class="lf-btn small ghost" data-act="born-find">${A.icon('sparkles')} Найти по лорбукам</button></div></div>`;
}

async function findAll() {
    const cast = [A.canonName(A.ctx().name1), ...A.groupMembers().map(A.canonName)].filter(Boolean);
    const sys = 'Найди даты рождения персонажей по лорбукам, карточкам и канону мира. Только то, что прямо сказано или однозначно следует (год из «родился в 1917-м» + день, если есть). Не выдумывай. JSON: {"born":[{"who":"имя","date":"ДД.ММ.ГГГГ или ДД.ММ","src":"откуда"}]}';
    const j = await (A.askFillJson || A.askJson)([{ role: 'system', content: sys }, { role: 'user', content: `Персонажи: ${cast.join(', ')}` }], 1200, { check: (x) => Array.isArray(x?.born), what: 'Даты рождения' }, { world: true });
    let n = 0;
    for (const r of arr(j.born)) {
        const who = A.canonName(str(r?.who, 50));
        const d = str(r?.date, 12);
        if (!who || !parseDob(d)) continue;
        const c = cfg();
        const k = Object.keys(c.list).find(x => A.sameName(x, who));
        if (k && c.list[k]) continue;
        c.list[k || who] = d; n++;
    }
    A.saveSettings();
    return n;
}

export async function bornClick(act, el) {
    if (!act.startsWith('born-')) return false;
    const c = cfg();
    const f = M().flags;
    const i = Number(el.dataset.mes), n = Number(el.dataset.n);
    const x = f[i]?.[n];
    switch (act) {
        case 'born-set': {
            const who = el.dataset.who;
            const v = el.parentElement?.querySelector('[data-in="born-d"]')?.value?.trim() || '';
            const k = Object.keys(c.list).find(nm => A.sameName(nm, who)) || who;
            if (!v) delete c.list[k]; else if (parseDob(v)) c.list[k] = v; else { A.toast('warning', 'Дата — ДД.ММ.ГГГГ или ДД.ММ', '🎂'); return true; }
            A.saveSettings(); break;
        }
        case 'born-open': case 'born-shut': {
            const h = hushOf(el.dataset.who), d = storyDate();
            if (!h) return true;
            if (act === 'born-open') M().known[h.k] = { me: true, d: d ? ymd(d) : '', told: true };
            else M().known[h.k] = { no: (A.chatArr() || []).length - 1 };   // и то, что уже прозвучало, не в счёт
            break;
        }
        case 'born-find': { const k = await A.withBusy(el, () => findAll(), 'Ищу…'); A.toast(k ? 'success' : 'info', k ? `Нашла дат: ${k}` : 'Новых дат не нашлось', '🎂'); break; }
        case 'born-fix': if (x) { try { await A.withBusy(el, () => A.rewriteFor(i, x.q, x.who, `возраст ${A.shortName(x.who)} — ${x.real} (по дате рождения), а не ${x.said}`), 'Правлю…'); x.off = true; } catch (e) { A.toast('warning', esc(String(e?.message || e)), '🎂 Возраст'); } } break;
        case 'born-keep': if (x) { const k = Object.keys(c.list).find(nm => A.sameName(nm, x.who)); const dob = k ? parseDob(c.list[k]) : null; if (dob?.y) { dob.y += x.real - x.said; c.list[k] = `${String(dob.d).padStart(2, '0')}.${String(dob.m).padStart(2, '0')}.${dob.y}`; A.saveSettings(); } x.off = true; } break;
        case 'born-no': if (x) x.off = true; break;
        default: return false;
    }
    A.saveMeta(); A.updatePrompt?.(); A.paintSoon?.(); A.render?.();
    return true;
}

export function bornInbox() {
    if (!on()) return [];
    const out = [];
    for (const [i, l] of Object.entries(M().flags)) for (const x of l) if (!x.off) out.push({ id: `born:${i}:${x.who}`, ico: '🎂', t: `Возраст ${A.shortName(x.who)}: в посте ${x.said}, по дате ${x.real}`, mes: Number(i) });
    return out.slice(-4);
}
