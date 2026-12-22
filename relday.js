// 1.11: слова «завтра», «сегодня», «вчера» живут один день. Споры, повестки, «держит в уме» и дневник хранят их так, как
// сказано в посте, а модель читает через день-два: «поедем завтра в девять утра» из вчерашней записи — это уже сегодня, и
// девять утра прошли. Здесь такие слова пересчитываются от сегодняшнего дня истории.

import { dateAt, today, parseTime } from './cal.js';

let A = null;
export function initRelday(api) { A = api; }

const DAY = 864e5;
const MON = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const WORD = { 'позавчера': -2, 'вчера': -1, 'сегодня': 0, 'завтра': 1, 'послезавтра': 2 };
const NAME = { '-2': 'позавчера', '-1': 'вчера', 0: 'сегодня', 1: 'завтра', 2: 'послезавтра' };
const ADJ = { 'вчерашн': -1, 'сегодняшн': 0, 'завтрашн': 1 };
const ADJ_OF = { '-1': 'вчерашн', 0: 'сегодняшн', 1: 'завтрашн' };
const like = (src, w) => (src[0] !== src[0].toLowerCase() ? w[0].toUpperCase() + w.slice(1) : w);

/** Который час в истории: минуты от полуночи или null. */
function nowMin() {
    try { const m = String(A?.worldState?.()?.timestamp?.story_time || '').match(/(\d{1,2})[:.](\d{2})/); return m && +m[1] < 24 ? +m[1] * 60 + +m[2] : null; } catch { return null; }
}

/** Те же слова от дня now: said — день, когда записано (Date, полночь). Тот же день или день неизвестен — как есть. */
export function redate(text, said, now = null) {
    const t = String(text ?? '');
    const n0 = now || (() => { try { return today(); } catch { return null; } })();
    if (!t || !said || !n0) return t;
    const off = Math.round((said - n0) / DAY);
    if (!off || off > 0) return t;
    let hit = false;
    const out = t.replace(/(?<![а-яё])(позавчера|вчера|сегодня|завтра|послезавтра)(?![а-яё])/gi, (w) => {
        const k = WORD[w.toLowerCase()] + off;
        hit ||= k === 0;
        const d = new Date(n0); d.setDate(d.getDate() + k);
        return like(w, NAME[k] || `${d.getDate()} ${MON[d.getMonth()]}`);
    }).replace(/(?<![а-яё])(вчерашн|сегодняшн|завтрашн)([а-яё]+)/gi, (w, a, b) => {
        const k = ADJ[a.toLowerCase()] + off;
        hit ||= k === 0;
        return like(w, `${ADJ_OF[k] || (k > 0 ? 'намеченн' : 'тогдашн')}${ADJ_OF[k] || k <= 0 ? b : b.replace(/^яя$/, 'ая').replace(/^ий$/, 'ый').replace(/^ее$/, 'ое').replace(/^ие$/, 'ые').replace(/^его$/, 'ого').replace(/^ему$/, 'ому').replace(/^ем$/, 'ом').replace(/^ей$/, 'ой').replace(/^юю$/, 'ую').replace(/^им/, 'ым').replace(/^их$/, 'ых')}`);
    });
    // «завтра в девять утра» стало «сегодня в девять утра», а на часах полдень
    const nm = hit ? nowMin() : null;
    const tm = nm == null ? '' : parseTime(out);
    return tm && +tm.slice(0, 2) * 60 + +tm.slice(3, 5) + 30 <= nm ? `${out.replace(/[.\s]+$/, '')} (это время уже прошло)` : out;
}

/** День поста i и сколько дней истории с тех пор прошло. */
export function saidAt(i) {
    try {
        if (!Number.isInteger(i)) return { d: null, days: 0 };
        const d = dateAt(i), n = today();
        return { d, days: d && n ? Math.max(0, Math.round((n - d) / DAY)) : 0 };
    } catch { return { d: null, days: 0 }; }
}
/** Записанное в посте i — словами сегодняшнего дня. */
export const redateAt = (text, i) => { const { d, days } = saidAt(i); return days ? redate(text, d) : String(text ?? ''); };
export const dm = (d) => (d ? `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}` : '');

/** Заметки собираются из записей Летописца с точками на конце — на стыках выходит «..», «.;», «!.». Модели — чисто. */
export const neatNote = (t) => String(t || '')
    .replace(/(?<!\.)\.\.(?!\.)/g, '.')
    .replace(/(?<=[а-яёa-z0-9»)%]{2})\.(\s*;|\s+\|\s)/gi, '$1')
    .replace(/;\s*\.(?!\.)/g, '.')
    .replace(/([…!?])\.(?![.\wа-яё])/gi, '$1')
    .replace(/,\s*\.(?!\.)/g, '.');
