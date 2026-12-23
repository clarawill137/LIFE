// ↻ Свайп — другой ответ, а не тот же другими словами (1.11).
// На свайпе таверна шлёт модели тот же запрос, и она раз за разом начинает с той же детали и приходит к тому же кадру: у одного
// ответа из одиннадцати вариантов семь начинались одинаково. Смахнутые варианты лежат в чате, и код видит, с чего они начинались и чем
// кончались. Модели — коротко: начни и закончи не так. (Повторяющиеся вещи не перечисляем: это почти всегда обстановка места.)
// Молчит, когда у реролла есть причина («↻ не то», «толще», контролёр): там своё задание.

import { innerProse } from './nutro.js';
import { stemRu } from './fresh.js';

let A = null;
export function initAgain(api) { A = api; }

const FULL = 400;   // короче — обрыв или пустой вариант: его она не читала
const MAX = 10;     // сколько последних вариантов сверять
const STOP = new Set('и в на с со не что как а но по к у о об из за от до для то это этот эта эти его ее он она они был была было были бы же ли уже еще так там тут где когда чтобы если или ни да нет все всё вся весь свой своя свои своего своей под над при без через после перед между только даже потом вот ну очень сам сама себя себе ему ей им их меня мне тебя тебе ты я мы вы который которая которые которое чем чего кто будто словно где-то сих пор раз раза минут минуту назад секунд секунду секунды два три пять десять один одна одной одну одним правой левой'.split(' '));
const list = (t) => (String(t || '').toLowerCase().replace(/ё/g, 'е').match(/[а-яa-z]+(?:-[а-яa-z]+)*/g) || []);
const stems = (t) => new Set(list(t).filter(w => w.length > 2 && !STOP.has(w)).map(stemRu));
const flat = (t) => String(t || '').replace(/\s+/g, ' ').trim();
/** Насколько похожи два куска: доля общих основ от меньшего. */
function alike(a, b) { if (!a.size || !b.size) return 0; let n = 0; for (const x of a) if (b.has(x)) n++; return n / Math.min(a.size, b.size); }
const clip = (t, n) => { const s = flat(t); if (s.length <= n) return s; const h = s.slice(0, n), k = h.lastIndexOf(' '); return `${h.slice(0, k > n * 0.6 ? k : n).replace(/[\s,;:—–-]+$/, '')}…`; };
const headOf = (t) => clip(flat(t).slice(0, 400), 110);
function tailOf(t) {
    const s = flat(t), parts = s.slice(-420).split(/(?<=[.!?…])\s+/).filter(Boolean);
    let out = parts.pop() || '';
    while (out.length < 40 && parts.length) out = `${parts.pop()} ${out}`;
    return out.length > 120 ? `…${out.slice(out.indexOf(' ', out.length - 118) + 1)}` : out;
}

/** Похожие — вместе: [{ t — как звучит последний из них, n }], частые первыми. */
function groups(texts, cut, show, min) {
    const g = [];
    texts.forEach((t, k) => {
        const s = stems(cut(t));
        const hit = g.find(x => x.s.some(y => alike(y, s) >= min));
        if (hit) { hit.n++; hit.k = k; hit.s.push(s); } else g.push({ n: 1, k, s: [s] });
    });
    return g.sort((a, b) => b.n - a.n || b.k - a.k).map(x => ({ t: show(texts[x.k]), n: x.n }));
}

/** variants — проза смахнутых вариантов по порядку. → заметка или ''. */
export function againText(variants, { fem = false, total = 0 } = {}) {
    const all = variants.map(flat).filter(t => t.length >= FULL);
    if (!all.length) return '';
    const v = all.slice(-MAX), n = Math.max(total, all.length);
    const heads = groups(v, t => t.slice(0, 260), headOf, 0.4).slice(0, 4);
    const tails = groups(v, tailOf, tailOf, 0.45).slice(0, 3);
    const say = (l) => l.map(x => `«${x.t}»${x.n > 1 ? ` (так — ${x.n} из ${v.length})` : ''}`).join('; ');
    const word = n % 10 === 1 && n % 100 !== 11 ? 'вариант' : n % 10 > 1 && n % 10 < 5 && (n % 100 < 10 || n % 100 > 20) ? 'варианта' : 'вариантов';
    return [
        `[↻ Свайп: на этот ход уже ${n === 1 ? 'был вариант, и игрок его смахнул' : `было ${n} ${word}, и игрок ${n < 3 ? 'оба' : 'все'} смахнул`}. Нужен другой ответ на тот же ход, а не тот же другими словами. В истории из ${n === 1 ? 'него' : 'них'} ничего не было.`,
        `Начинал${n === 1 ? 'ся' : 'ись'} так: ${say(heads)}. Начни не так: первым — другой предмет, звук, мысль или реплика (сама тема не под запретом — только вход).`,
        `Кончал${n === 1 ? 'ся' : 'ись'} так: ${say(tails)}. Приди к другому последнему кадру.`,
        `Факты, место, слова игрока и всё, что заказано на этот ответ, — прежние. И человек тот же: ${fem ? 'её' : 'его'} любопытство, заскоки, любимые темы, манера шутить остаются, даже если в смахнутом они были, — просто приходят в другом месте и с другого бока. Другие — угол, порядок, повод для воспоминания и то, что ${fem ? 'героиня' : 'герой'} делает сам${fem ? 'а' : ''}.]`,
    ].join('\n');
}

let memo = { k: '', t: '' };
/** Заметка на свайп последнего ответа; '' — не свайп, вариантов нет или у реролла своя причина. */
export function againPrompt(type, fem = false) {
    if (type !== 'swipe' || !A?.hasChat?.()) return '';
    const c = A.chatArr(), i = c.length - 1, m = c[i];
    if (!m || m.is_user || m.is_system || !Array.isArray(m.swipes)) return '';
    const sw = m.swipes.map(x => String(x || '')), k = `${i}:${sw.length}:${sw.reduce((s, x) => s + x.length, 0)}:${fem}`;
    if (memo.k === k) return memo.t;
    memo = { k, t: againText(sw.slice(-MAX - 4).map(innerProse), { fem, total: sw.filter(x => x.length > 2 * FULL).length }) };
    return memo.t;
}
