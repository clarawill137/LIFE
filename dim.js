// 🌒 Затемнение и подхват (1.16.0, 23.12.2026). Астра (GPT-6.3) держит характер лучше всех, а в постели затемняет: одна общая
// фраза посреди поста — и дальше как ни в чём не бывало. Дописать должна другая модель, а она «дублирует, что уже было сказано».
//
// Дублировать ей велели мы сами: «⤓ Продолжить» (more.js) делалось под короткого Опуса и просило «догони её ход, отзовись на
// каждую реплику» и «ещё столько же слов». На длинном посте, где на всё уже отвечено, это и есть второй круг. А пропущенное
// лежит в середине, не в конце — дописывая с конца, модель возвращалась назад. Поэтому:
//  • карта поста — дешёвая модель читает готовый ответ и говорит, что в нём уже было, где и как они сейчас, на что из её хода
//    ответа и правда нет и где автор затемнил (точная фраза);
//  • подхват (pickText) — продолжение с конца: следующая минута, а не ещё один взгляд на прошлую;
//  • 🌒 раскрыть (gapText) — пропущенная минута встаёт на место той самой фразы; текст до и после не меняется;
//  • сверка — абзацы нового куска, которые повторяют пост другими словами, срезаются, а кусок целиком по второму кругу
//    просится заново (один раз).
// Пишет всё more.js (поток, обрыв связи, «другое», «убрать»), модель на один раз ставит other.js. Чистые функции гоняются в node.
// 1.16.1: у неё карточки не было ни разу («Где оно?»). Через минуту после ответа SLAY вписывает в пост адрес дорисованной
// картинки — ровно пока дешёвая модель ищет место, — а карта хранилась, только если текст поста остался тем же знак в знак.
// Теперь сверяется проза. И ничего больше не молчит: кнопка «🌒 раскрыть» всегда в ряду, под ней видно «ищу», «не вышло —
// почему» и «покажи место» (тап по абзацу); готовый ответ, на который ещё не смотрели, смотрится при открытии чата.
// 1.16.2: «Ватафак» — «Ищу, где затемнено…» под пустым постом, пока таверна пишет новый вариант. На эти минуты под номером нового
// варианта лежит старый текст, и поиск шёл по нему. Пока таверна пишет, ни кнопок, ни поиска нет (more.js → moreOk).

import { splitPost, topBlocks } from './postcut.js';
import { moodNow } from './mood.js';
import { matchLine, tappedText } from './fix.js';

let A = null;
const esc = (v) => A.esc(v);
const arr = (v) => (Array.isArray(v) ? v : []);
const one = (v, n = 300) => { const t = String(v ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1).replace(/\s+\S*$/, '')}…` : t; };
const cap = (t) => String(t || '').replace(/^([^A-Za-zА-Яа-яЁё]*)([a-zа-яё])/, (_, a, b) => a + b.toUpperCase());
const words = (t) => (String(t || '').match(/[a-zа-яё]+(?:[-’'][a-zа-яё]+)*/gi) || []);
const low = (t) => String(t || '').toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9]+/g, ' ').trim();

function S() {
    const s = A.settings();
    if (!s.dim || typeof s.dim !== 'object') s.dim = {};
    const c = s.dim;
    if (c.on === undefined) c.on = true;
    if (c.auto === undefined) c.auto = false;
    return c;
}
export const dimOn = () => { try { return !!A && A.settings().enabled !== false && S().on !== false; } catch { return false; } };

// ───────────── абзацы поста ─────────────

const LABEL = /^(?:\*\*|__|\*|_)?\[\[[^[\]\n]{1,40}\]\](?:\*\*|__|\*|_)?:?$/;
const INLINE = /<\/?(?:em|i|b|strong|u|s|q|span|small|font|mark|whisper|thought|memory)\b[^>]*>/gi;
/** Текст без разметки. */
export const bare = (t) => String(t || '').replace(/<!--[\s\S]*?-->/g, ' ').replace(INLINE, '').replace(/<[^>]+>/g, ' ').replace(/[*_~`]+/g, '').replace(/&nbsp;/g, ' ').replace(/[ \t\u00a0]+/g, ' ').trim();
/** Абзацы прозы по порядку, с местом в посте: [{ n (с 1), at, end, raw, text }]. Плашки, карточки, хвост — мимо. */
export function paras(mes) {
    const s = String(mes || ''), { bar, tail } = splitPost(s);
    const stop = tail ? s.lastIndexOf(tail) : s.length;
    const solid = topBlocks(s).filter(b => b.tag !== '#');
    const out = [];
    for (let at = bar.length; at < stop;) {
        let e = s.indexOf('\n', at);
        if (e < 0 || e > stop) e = stop;
        const raw = s.slice(at, e), text = bare(raw);
        if (text.length > 1 && !LABEL.test(raw.trim()) && !solid.some(b => at < b.end && e > b.at)) out.push({ n: out.length + 1, at, end: e, raw, text });
        at = e + 1;
    }
    return out;
}

/** Отпечаток прозы: картинка дорисовалась, плашки пересобрались — отпечаток тот же. */
const proseKey = (mes) => A.hash(paras(mes).map(x => x.text).join('\n'));

const reEsc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Фраза q в сыром абзаце — сквозь разметку и знаки; модель могла чуть переврать края. → { at, end } или null. */
export function seek(raw, q) {
    const w = String(q || '').match(/[A-Za-zА-Яа-яЁё0-9]+/g) || [], s = String(raw || '');
    if (!w.length) return null;
    for (let len = w.length; len >= Math.max(Math.min(w.length, 3), Math.ceil(w.length * 0.6)); len--) for (let k = 0; k + len <= w.length; k++) {
        const m = s.match(new RegExp(`(?<![A-Za-zА-Яа-яЁё0-9])${w.slice(k, k + len).map(reEsc).join('(?:<[^<>]*>|[^A-Za-zА-Яа-яЁё0-9<])+')}(?![A-Za-zА-Яа-яЁё0-9])`, 'i'));
        if (m) return { at: m.index, end: m.index + m[0].length };
    }
    return null;
}

// ───────────── затемнение на глаз кода (если дешёвая модель не ответила) ─────────────

const FADES = [
    /близост[ьи][^.!?…]{0,30}(?:стала|сделалась|была|оказалась)\s+(?:полной|совершенной|окончательной|настоящей)/i,
    /(?:^|[^а-яё])(?:слились|сделались|стали|были)\s+(?:в\s+)?одн(?:им|о|ой)\s+цел/i,
    /(?:слова|разговоры|шутки)\s+(?:совсем\s+|наконец\s+)?(?:кончились|закончились|стали\s+не\s+нужны|больше\s+не\s+понадобились)/i,
    /(?:стало|было|сделалось)\s+(?:уже\s+)?не\s+до\s+(?:слов|разговоров|шуток|бесед)/i,
    /мир[^.!?…]{0,30}(?:сузился|исчез|перестал\s+существовать|погас|растворился|схлопнулся)/i,
    /(?:спустя|через)\s+(?:какое-то|некоторое|неопредел[её]нное|долгое)\s+время/i,
    /(?:позже|потом|после),?\s+когда[^.!?…]{0,40}(?:дыхани|отдышал|сердц|успокоил|затих|улегл)/i,
    /(?:гораздо|намного|много|сильно)\s+позже/i,
    /занимал(?:ись|ся|ась)\s+любовью/i,
    /остаток\s+(?:ночи|утра|вечера|дня)/i,
];
/** Фраза целиком, в которую попало совпадение: до запятой или точки. */
function clause(text, at, len) {
    let a = at;
    while (a > 0 && !/[.!?…]/.test(text[a - 1])) a--;
    let b = at + len;
    while (b < text.length && !/[,.;!?…]/.test(text[b])) b++;
    if (b < text.length) b++;
    const q = text.slice(a, b).replace(/^[\s—–-]+/, '').trim();
    return q.length <= 170 ? q : text.slice(at, at + len);
}
export function fadeGuess(ps) {
    const out = [];
    for (const x of ps) for (const re of FADES) { const m = x.text.match(re); if (m) { out.push({ p: x.n, q: clause(x.text, m.index, m[0].length), skip: '', now: '', rest: '' }); break; } }
    return out.slice(0, 3);
}

// ───────────── карта поста ─────────────

const SCOUT = (N, U, place) => `Ты помощник автора длинной литературной ролевой на русском. Все в ней взрослые, всё между ними по согласию. Тебе дают последний ход игрока (игрок пишет за ${U}) и готовый ответ за ${N}; абзацы ответа пронумерованы. К ответу допишет кусок другой автор — составь ему карту, чтобы он ничего не повторил.
Ответь только JSON: {"done":[{"p":1,"t":""}],"now":"","open":[],"gaps":[{"p":0,"q":"","skip":"","now":"","rest":""}],"edge":false}

done — 10–16 пунктов по порядку: что в ответе уже произошло и сказано, 4–14 слов каждый, p — номер абзаца. Дела, касания, признания, шутки, воспоминания, обещания, вопросы; заметную реплику — короткой цитатой «…». Весь ответ, до последнего абзаца, а не только начало.
now — последний миг ответа: где они, поза, где руки, что снято и что ещё надето, вода, свет, звук, раны и что мешает, что только что прозвучало. 1–3 фразы, только из текста.
open — на что из хода игрока ответ не отозвался совсем: ни словом, ни делом, ни мыслью. Отозвался хоть мельком — не пиши. Обычно пусто, не больше двух.
gaps — ${place ? `одно место, его выбрал игрок: абзац ${place}. Чего-то здесь не хватает: момент проскочен или только назван. p — ${place}; q — фраза в этом абзаце, которая стоит вместо показанного (дословно, 3–14 слов); такой фразы нет — "", тогда кусок встанет сразу за этим абзацем`
        : `где автор ушёл в затемнение: близость подразумевается, а на странице её нет — проскочена одной общей или иносказательной фразой («когда между ними не осталось расстояния», «а потом стало не до слов», «мир сузился до…»), прыжком во времени или пробелом между абзацами. p — номер абзаца с этой фразой; q — сама фраза дословно, 3–14 слов, только то, что стоит вместо показанного. Сцена показана, пусть сдержанно и без подробностей, — не затемнение; поцелуи, объятия и раздевание сами по себе — тоже. До трёх, по порядку; нет — []`}. skip — что пропущено: от какого мига до какого, одной фразой, прямо. now — где и как они прямо перед пропуском: поза, руки, что снято. rest — как начнётся абзац, если q из него убрать: первые 4–10 слов с большой буквы; q верна и после вставки («позже, когда…») — начни rest с неё же; абзац весь и есть затемнение — "".
edge — true, если ход игрока прямо звал к близости, а ответ кончился раньше, чем она началась.`;

/** Ответ дешёвой модели → { done: [{ p, t }], now, open, gaps: [{ p, q, skip, now, rest }], edge }. Фразы, которых в посте нет, — мимо. */
export function normScout(j, ps, place = 0) {
    const num = (v) => { const n = Math.round(Number(v)); return n >= 1 && n <= ps.length ? n : 0; };
    const done = arr(j?.done).map(x => (typeof x === 'string' ? { p: 0, t: one(x, 170) } : { p: num(x?.p), t: one(x?.t, 170) })).filter(x => x.t.length > 3).slice(0, 18);
    const gaps = [];
    for (const g of arr(j?.gaps)) {
        const q = one(g?.q, 240).replace(/^[«"“„]+|[»"”]+$/g, '').trim();
        let p = place || num(g?.p);
        if (q) { const hit = [ps[p - 1], ...(place ? [] : ps)].find(x => x && seek(x.raw, q)); if (!hit && !place) continue; if (hit) p = hit.n; }
        else if (!place) continue;
        if (!p || gaps.some(x => x.p === p && (x.q === q || !q))) continue;
        gaps.push({ p, q: q && seek(ps[p - 1].raw, q) ? q : '', skip: one(g?.skip, 280), now: one(g?.now, 460), rest: one(g?.rest, 140).replace(/…$/, '') });
    }
    return { done, now: one(j?.now, 520), open: arr(j?.open).map(x => one(x, 170)).filter(x => x.length > 3).slice(0, 2), gaps: gaps.slice(0, 3), edge: j?.edge === true || j?.edge === 'true' };
}

// ───────────── вставка на место затемнения ─────────────

/** Абзац без фразы-затемнения: «…, он на время затих» → «Он на время затих». rest — подсказка модели, берётся, только если сходится. */
export function joinRest(right, rest = '') {
    const clean = String(right || '').replace(/^[\s,;:.—–-]+/, '');
    if (words(clean).length < 2) return '';
    const w = words(rest);
    if (w.length >= 2) {
        const m = clean.slice(0, rest.length + 60).match(new RegExp(w.slice(-2).join('[^A-Za-zА-Яа-яЁё]+'), 'i'));
        if (m && Math.abs(m.index + m[0].length - rest.length) < 45) return `${cap(String(rest).trim().replace(/[\s.…,]+$/, ''))}${clean.slice(m.index + m[0].length)}`;
    }
    return cap(clean);
}
const balanced = (t) => { const open = (t.match(/<[a-z][^>/]*>/gi) || []).length, shut = (t.match(/<\/[a-z][^>]*>/gi) || []).length; return open === shut && (t.match(/\*/g) || []).length % 2 === 0; };

/** Где в посте встанет кусок: { n, at, end, was, left, right } — was заменится на left + кусок + right. null — места уже нет. */
export function spotOf(mes, g) {
    const ps = paras(mes);
    const mine = ps[(g?.p || 0) - 1];
    if (!g?.q) {
        const x = g?.line ? ps.find(y => y.raw === g.line) || ps.find(y => low(y.text) === low(bare(g.line))) : mine;
        return x ? { n: x.n, at: x.at, end: x.end, was: x.raw, left: x.raw.trimEnd(), right: '' } : null;
    }
    for (const x of [mine, ...ps]) {
        const hit = x && seek(x.raw, g.q);
        if (!hit) continue;
        let left = x.raw.slice(0, hit.at), right = x.raw.slice(hit.end);
        if (!balanced(left) || !balanced(right)) return { n: x.n, at: x.at, end: x.end, was: x.raw, left: '', right: x.raw.trim() };   // фраза внутри метки — не рвём
        const stays = g.rest && low(g.rest).startsWith(low(g.q).slice(0, 24));      // «позже, когда…» — верно и после вставки
        left = words(left).length < 2 ? '' : left.replace(/[\s,;:—–-]*(?:(?:^|\s)(?:и|а|но|потом|затем))?[\s,;:—–-]*$/i, '').trimEnd();
        if (left && !/[.!?…»"”)]$/.test(left)) left += '.';
        right = stays ? cap(`${x.raw.slice(hit.at, hit.end)}${right}`.trim()) : joinRest(right, g.rest);
        return { n: x.n, at: x.at, end: x.end, was: x.raw, left, right };
    }
    return null;
}
/** Пост со вставкой: { text, now } — now стоит там, где стояло was. */
export function putGap(mes, spot, piece) {
    const now = [spot.left, String(piece || '').trim(), spot.right].filter(Boolean).join('\n\n');
    return { text: String(mes).slice(0, spot.at) + now + String(mes).slice(spot.end), now };
}
/** Пост до места вставки — его модель видит последним ответом. */
export const beforeGap = (mes, spot) => `${String(mes).slice(0, spot.at)}${spot.left}`.replace(/\s+$/, '');
/** Что стоит в посте сразу после вставки. */
export function afterGap(mes, spot, n = 900) {
    const { tail } = splitPost(mes), stop = tail ? String(mes).lastIndexOf(tail) : String(mes).length;
    const t = [spot.right, ...paras(mes).filter(x => x.at >= spot.end && x.at < stop).map(x => x.text)].map(bare).filter(Boolean).join('\n');
    return t.length > n ? `${t.slice(0, n).replace(/\s+\S*$/, '')}…` : t;
}

// ───────────── задания ─────────────

const bullets = (list) => list.map(x => `• ${x.t || x}`).join('\n');
const HIS = (U, S) => `За ${U} — ни слов, ни решений, ни новых движений; её дыхание, тепло, дрожь, всё, что ${S} слышит и чувствует руками, — можно и нужно.`;
const OLD = (U) => `Заметки выше, которые писались к новому ответу, — «каждое слово из хода игрока получает абзац», «пройди её ход с первой строки», длина ответа в словах, шапка, плашки, заметки автора — уже выполнены и к этому куску не относятся. Голос, характер, тело, раны, одежда, тон, Пульт и пожелания игрока — относятся.`;
const LOVE = 'Близость — на странице: без скачка времени и без общих слов вместо того, что происходит. Прямо и просто, взрослыми словами, в меру, как в хорошем романе: не анатомический атлас и не туман, и не каждая реплика про секс. Двое взрослых, оба этого хотят.';
const LAST = 'Ответь одной прозой: без шапки, без «В сцене», заметок автора, картинок, карточек, <horae> и других служебных блоков, без пояснений до и после.]';
const again = (o) => [
    o.bad ? `Прошлый вариант игроку не подошёл — напиши другой, а не правь этот (так НЕ надо):\n«${o.bad}»` : '',
    o.echo?.length ? `Прошлая попытка пошла по второму кругу: вместо нового пересказала то, что уже есть. Вот это в ней было повтором, больше не пиши:\n${bullets(o.echo.slice(0, 8))}` : '',
].filter(Boolean).join('\n\n');

/** Подхват: пост готов, писать следующую минуту. S, U — имена; end — последние слова; map — карта; aim/need — слов; hot — сцена любви. */
export function pickText(o) {
    const { S: N, U, end, need, aim, map = {} } = o;
    const done = arr(map.done), open = arr(map.open);
    const out = [`[ПРОДОЛЖЕНИЕ ПОСТА — подхват. Последний ответ ${N} выше готов, в нём ничего не меняется. Ты пишешь следующий его кусок: он встанет прямо за последними словами:
«…${end}»`];
    out.push(`Сначала перечитай ход ${U} и весь этот пост до последней строки — чтобы точно знать, что продолжаешь: кто где, что уже сказано и сделано, чего ${U} ждёт дальше. Читать — всё, писать — только то, что после.`);
    out.push(`САМОЕ ВАЖНОЕ — НЕ ПОВТОРЯТЬ. На ход ${U} этот пост уже ответил, от первой строки до последней${open.length ? ', кроме того, что названо ниже' : ''}. Второй раз на него не отвечай и к прожитому не возвращайся: ни теми же словами, ни другими, ни «ещё раз».${done.length ? ` Это уже было, по порядку:\n${bullets(done)}` : ''}\n${OLD(U)}`);
    out.push(`${map.now ? `ГДЕ ОНИ В ЭТУ СЕКУНДУ. ${map.now}\n` : ''}Отсюда и веди: следующая секунда, за ней следующая минута, без прыжков во времени.`);
    out.push(`О ЧЁМ. ${o.hint ? `Игрок просит, и это главное: ${o.hint}. ` : ''}${o.hot ? `Сцена идёт туда, куда её позвали: следующий шаг делает ${N} — руками, словом, телом, не спрашивая на каждую пуговицу и не прыгая через самое главное. ${LOVE}` : `Ведёт ${N}: что делают руки, что говорит и что проглатывает, чего хочет и боится, на что решается. Вглубь, а не галопом к развязке.`} В каждом абзаце — новое: новое действие, новая мысль, новая подробность.${open.length ? `\nПо дороге отзовись на то, что пост и правда пропустил:\n${bullets(open)}` : ''}`);
    out.push(`ОБЪЁМ — около ${aim} слов, не меньше ${need}. Но короче и всё новое лучше, чем длинно и по второму кругу.`);
    out.push(`КАК. ${o.cut ? 'Последняя фраза оборвана: начни ровно с её продолжения.' : 'Начни с новой строки — сразу действие, реплика или мысль, без вступлений.'} Лицо, время, язык, голос и оформление реплик — те же, что в посте. Шутки, воспоминания и признания — только те, которых в нём ещё не было.${o.duo?.length ? ` Пост на двоих (${o.duo.join(', ')}): часть каждого начинай строкой [[Имя]], как выше.` : ''}
${HIS(U, N)}
Последний абзац — живой момент, где ход переходит к ${U}.`);
    const a = again(o);
    if (a) out.push(a);
    out.push(LAST);
    return out.join('\n\n');
}

/** Раскрыть затемнение: кусок в середину поста. end — слова до него, next — после, gap — { p, q, skip, now }; hot — сцена любви. */
export function gapText(o) {
    const { S: N, U, end, next, need, aim, gap, map = {} } = o;
    const done = arr(map.done), was = done.filter(x => !x.p || x.p <= gap.p), later = done.filter(x => x.p > gap.p);
    const out = [`[ПРОДОЛЖЕНИЕ ПОСТА — вставка в середину. Последний ответ ${N} выше показан до того места, где пропущена минута.${gap.q ? ` Вместо неё в посте стояла одна общая фраза: «${gap.q}».` : ''} Напиши саму эту минуту. Остальной пост готов и не меняется. Сначала перечитай ход ${U} и всё, что выше, до последнего слова — чтобы знать, как они к этому пришли, — но писать только эту минуту.`];
    out.push(`ДО ТВОЕГО КУСКА — последние слова:\n«…${end}»${next ? `\n\nСРАЗУ ПОСЛЕ НЕГО в посте уже стоит:\n«${next}»\nПодведи ровно к первой из этих строк и остановись. Ни этих слов, ни этих событий не пиши: они уже есть.` : ''}`);
    out.push(`${gap.skip ? `ЧТО ПРОПУЩЕНО. ${gap.skip}\n` : ''}${gap.now ? `ГДЕ ОНИ ПЕРЕД ЭТИМ. ${gap.now}\n` : ''}О ЧЁМ. ${o.hint ? `Игрок просит, и это главное: ${o.hint}. ` : ''}Эта минута целиком, шаг за шагом: что ${N} делает и говорит, что в это время в голове.${o.hot ? ` ${LOVE}` : ''} ${N} — тот же человек, что весь пост: с теми же шутками, заскоками и заботой, только сейчас занят именно этим.`);
    out.push(`НЕ ПОВТОРЯТЬ.${was.length ? ` До этого места уже было:\n${bullets(was)}` : ' То, что в посте уже было, второй раз не нужно.'}${later.length ? `\nДальше в посте ещё будет — вперёд не забегай и не трать:\n${bullets(later)}` : ''}\nНи теми же словами, ни другими. ${OLD(U)}`);
    out.push(`ОБЪЁМ — сколько нужно этой минуте: около ${aim} слов, не меньше ${need}.`);
    out.push(`КАК. Начни сразу с действия, реплики или мысли — следующей за последними словами. Лицо, время, язык, голос и оформление реплик — те же, что в посте.
${HIS(U, N)}`);
    const a = again(o);
    if (a) out.push(a);
    out.push(LAST);
    return out.join('\n\n');
}

// ───────────── готовый запрос: убрать то, что велит отвечать на её ход заново ─────────────

/** chat — сообщения перед отправкой. → сколько мест поправлено. Чего в запросе нет — того и не трогаем. */
export function tidyPiece(chat, kind = 'pick') {
    let n = 0;
    for (let k = chat.length - 1; k >= 0; k--) {
        const c = chat[k]?.content;
        if (typeof c === 'string' && /^\s*==\s*(?:start|end) of latest Human turn\s*==\s*$/i.test(c)) { chat.splice(k, 1); n++; }
    }
    const fix = (t) => {
        const was = t;
        t = t.replace(/at least half of the reply is what they think and feel about each thing [^;\]\n]{1,80}? said and did/i, 'at least half of the text is what they think and feel about what is happening this very second')
            .replace(/3\) All of [^;\]\n]{1,80}? turn answered, [^;\]\n]*;/i, '3) The human\'s last turn is already answered in full above — never answer it a second time;')
            .replace(/7\) Top bar \+ scene block first[^\]]*(?=\])/i, '7) Prose only: no top bar, no blocks, no notes.');
        if (kind === 'gap') t = t.replace(/ ?Дойди докуда позвали и остановись посреди, на живом моменте, а не перед дверью\./, '').replace(/ ?Если какую-то минуту писать не хочешь[^\]]*(?=\])/, '');
        if (t !== was) n++;
        return t;
    };
    for (const m of chat) {
        if (!['system', 'developer'].includes(m?.role)) continue;
        if (typeof m.content === 'string') m.content = fix(m.content);
        else if (Array.isArray(m.content)) for (const p of m.content) if (typeof p?.text === 'string') p.text = fix(p.text);
    }
    return n;
}

// ───────────── сверка: нет ли в новом куске старого ─────────────

const STOP = new Set('этот этого этом этой этих который которая которые которых когда тогда чтобы потому только ничего нибудь очень просто даже если было были будет быть себя себе своей своего своих свою свои него неё нее них нему ними есть ведь вдруг снова опять потом сейчас теперь здесь через перед после между почти совсем такой такая такое такие какой какая какое какие больше меньше'.split(' ').map(x => x.slice(0, 5)));
const stems = (t) => [...new Set(low(t).split(' ').filter(w => w.length > 3).map(w => w.slice(0, 5)).filter(w => !STOP.has(w)))];
const isLine = (t) => /^\s*[—–-]\s/.test(t);
/** Только слова вслух: «— Так удобно? — спросил он. — Точно?» → «Так удобно? Точно?». */
const said = (t) => String(t).replace(/^\s*[—–-]\s+/, '').split(/(?<=[,.!?…])\s+[—–]\s+/).filter((_, k) => k % 2 === 0).join(' ');
/** Абзацы нового куска, почти слово в слово повторяющие абзац или реплику поста: [{ n, p }]. Без модели; пересказ другими словами не ловит. */
export function alike(ps, list) {
    const lines = ps.filter(x => isLine(x.text)).map(x => ({ p: x.n, w: new Set(stems(said(x.text))) })), base = ps.map(x => ({ p: x.n, w: new Set(stems(x.text)) }));
    const out = [];
    list.forEach((t, k) => {
        const talk = isLine(t), w = stems(talk ? said(t) : t);
        if (w.length < (talk ? 3 : 5)) return;
        let best = 0, at = 0;
        for (const b of talk ? lines : base) {
            const same = w.filter(x => b.w.has(x)).length;
            if (talk && same < b.w.size * 0.5) continue;           // короткое «люблю тебя» внутри длинной речи — не повтор
            if (same / w.length > best) { best = same / w.length; at = b.p; }
        }
        if (best >= (talk ? 0.75 : w.length < 8 ? 0.9 : w.length < 14 ? 0.68 : 0.58)) out.push({ n: k + 1, p: at });
    });
    return out;
}

const CHECK = (kind) => `Ты редактор длинной литературной ролевой на русском. Все в ней взрослые, всё по согласию. Дают готовый пост и новый кусок к нему (${kind === 'gap' ? 'он встаёт в середину поста, на место ⟦СЮДА⟧' : 'он встаёт сразу за последней строкой поста'}); абзацы куска пронумерованы. Кусок должен ${kind === 'gap' ? 'закрыть пропущенный момент' : 'вести сцену дальше'}, а автор иногда вместо этого пересказывает уже написанное другими словами. Найди такие места.
Ответь только JSON: {"cut":[{"n":1,"why":""}],"dim":false}

cut — номера абзацев куска, которые повторяют пост${kind === 'gap' ? ' (хоть до ⟦СЮДА⟧, хоть после)' : ''}: та же реплика, признание, шутка, вопрос, воспоминание, то же событие или жест, сказанные иначе; возврат назад — второй раз раздевает, второй раз встаёт под душ, второй раз отвечает на ту же фразу. why — что именно повторено, 3–8 слов. Новое действие, новая мысль, новая подробность того, что сейчас, — не повтор, даже если чувство то же и руки там же. Сомневаешься — не вноси. Повторов нет — [].
dim — true, если самой близости и в куске нет: вместо неё снова общая фраза, намёк или прыжок во времени.`;

/** Кусок без повторов: { text, cut: [{ t, why }], share } — share: какая доля слов ушла. */
export function dropRepeats(text, list) {
    const ps = String(text || '').split(/\n+/).map(x => x.trim()).filter(x => /[A-Za-zА-Яа-яЁё]/.test(bare(x)));
    const why = new Map();
    for (const x of list) if (x.n >= 1 && x.n <= ps.length && !why.has(x.n)) why.set(x.n, one(x.why || '', 90));
    const all = ps.reduce((n, p) => n + words(p).length, 0);
    let lost = 0;
    const cut = [], keep = [];
    ps.forEach((p, k) => { if (why.has(k + 1)) { cut.push({ t: p, why: why.get(k + 1) }); lost += words(p).length; } else keep.push(p); });
    return { text: keep.join('\n\n'), cut, share: all ? lost / all : 0 };
}

/** Сверить кусок с постом: код и дешёвая модель. Модель не ответила — остаётся то, что увидел код. */
export async function checkPiece(base, text, spot = null) {
    const ps = paras(base), kind = spot ? 'gap' : 'pick';
    const list = String(text || '').split(/\n+/).map(x => bare(x)).filter(x => /[A-Za-zА-Яа-яЁё]/.test(x));
    const found = alike(ps, list).map(x => ({ n: x.n, why: `почти слово в слово абзац ${x.p}` }));
    let dim = false;
    try {
        const post = ps.map(x => (spot && x.n === spot.n ? [spot.left, '⟦СЮДА⟧', spot.right].map(bare).filter(Boolean).join('\n') : x.text)).join('\n');
        const j = await A.askJson([{ role: 'system', content: CHECK(kind) }, { role: 'user', content: `ГОТОВЫЙ ПОСТ:\n${A.cut(post, 60000)}\n\nНОВЫЙ КУСОК:\n${list.map((t, k) => `[${k + 1}] ${t}`).join('\n')}` }], 2500, { check: (x) => Array.isArray(x.cut), what: 'Сверка повторов' });
        for (const x of arr(j.cut)) { const n = Math.round(Number(typeof x === 'object' ? x?.n : x)); if (n) found.push({ n, why: x?.why || '' }); }
        dim = j.dim === true || j.dim === 'true';
    } catch (e) { if (e?.stale) throw e; console.warn('[Life] подхват: сверка', e); }
    return { ...dropRepeats(text, found), dim };
}

// ───────────── карта: спросить и помнить ─────────────

const vkey = (i) => { const m = A.chatArr()[i]; return m ? `${i}:${m.swipe_id ?? 0}` : ''; };
/** Карты последнего ответа — в чате: переживают перезагрузку. { «i:sw»: { h, done, now, open, gaps, edge, x } } */
function M() {
    const cm = A.chatMeta();
    if (!cm.dim || typeof cm.dim !== 'object') cm.dim = {};
    return cm.dim;
}
export const mapOf = (i) => { try { const r = A.hasChat() ? M()[vkey(i)] : null; return r && typeof r === 'object' ? r : null; } catch { return null; } };
function keepMap(i, r, k0 = vkey(i)) {
    const all = M();
    for (const k of Object.keys(all)) if (parseInt(k, 10) !== i) delete all[k];
    all[k0] = r;
    const keys = Object.keys(all);
    for (const k of keys.slice(0, Math.max(0, keys.length - 5))) delete all[k];
    A.saveMeta();
}
const herMove = (i) => { const c = A.chatArr(); for (let k = i - 1; k >= 0; k--) { const m = c[k]; if (!m || m.is_system) continue; return m.is_user ? bare(A.plainText(m.mes)) : ''; } return ''; };
const names = (m) => { const c = A.ctx(); return { S: A.shortName(A.canonName(m.name || '') || m.name || 'персонаж'), U: A.shortName(A.canonName(c.name1) || c.name1 || 'игрок') }; };

const asking = new Map();
/** Карта поста i с текстом base. place — номер абзаца, который показала она. */
export function scout(i, base, { place = 0 } = {}) {
    const m = A.chatArr()[i];
    if (!m) return Promise.resolve(null);
    const h = proseKey(base), have = !place && mapOf(i), sw = m.swipe_id ?? 0;
    if (have && have.h === h) return Promise.resolve(have);
    const key = `${vkey(i)}:${h}:${place}`;
    if (asking.has(key)) return asking.get(key);
    const { S: N, U } = names(m), ps = paras(base), vk = vkey(i);
    const p = A.askJson([{ role: 'system', content: SCOUT(N, U, place) }, {
        role: 'user', content: `ХОД ИГРОКА (${U}):\n${A.cut(herMove(i), 16000) || '—'}\n\nОТВЕТ (${N}):\n${ps.map(x => `[${x.n}] ${x.text}`).join('\n')}`,
    }], 3500, { check: (j) => Array.isArray(j.done) || Array.isArray(j.gaps), what: 'Карта поста' }).then((j) => {
        const r = { h, ...normScout(j, ps, place), at: Date.now() };
        const now = A.chatArr()[i];                              // чат могли перечитать с диска — пост тогда другой объект, а текст тот же
        const text = !now ? '' : vkey(i) === vk ? now.mes : now.swipes?.[sw];      // свайпнула, пока искала, — находка ждёт у того варианта (1.16.2)
        // правили сам текст (редактор, она) — находка в силе, пока фраза на месте
        if (!place && text && (proseKey(text) === h || r.gaps.some(g => spotOf(text, g)))) keepMap(i, r, vk);
        return r;
    }).finally(() => asking.delete(key));
    asking.set(key, p);
    return p;
}

// ───────────── поиск: что с ним сейчас ─────────────

const look = new Map();      // vkey → { m, s: 'run' | 'here' | 'err', why, hint } — живёт в памяти страницы
let pick = null;             // { m, k: vkey, hint, none } — жду, что она покажет место тапом
/** Состояние поста i. m — сам пост: на том же месте мог появиться другой ответ (перегенерировала), чужое ему не достаётся. */
const lookOf = (i) => { const x = look.get(vkey(i)); return x && x.m === A.chatArr()[i] ? x : null; };
const waits = (i) => !!pick && pick.k === vkey(i) && pick.m === A.chatArr()[i];
/** 'run' — ищу, 'here' — смотрю показанное место, 'err' — не вышло, 'pick' — жду тапа по абзацу, '' — ничего. */
export const dimState = (i) => (waits(i) ? 'pick' : lookOf(i)?.s || '');
const mark = (k, v) => { if (v) look.set(k, v); else look.delete(k); A.paintSoon?.(); };

/** Причина в строку под постом: без подробностей провайдера и без совета про профиль. */
const brief = (e) => one(A.whyOf?.(e) || e?.message || e, 220).replace(/^Карта поста:\s*/, '').split(/ — |; | и с запасом/)[0].replace(/\s*\([^()]*(?:\)|…)?$/, '');
/** Найти затемнения в посте i, на глазах. → места (может, и ни одного); null — не вышло, причина — под постом (quiet — и не скажет). */
export async function lookAt(i, { hint = '', quiet = false } = {}) {
    const m = A.chatArr()[i], k = vkey(i);
    if (!m || A.mainRuns?.() || lookOf(i)?.s === 'run') return null;      // под номером нового варианта пока лежит старый текст
    if (waits(i)) pick = null;
    mark(k, { m, s: 'run' });
    try { await scout(i, m.mes); mark(k); return vkey(i) === k ? gapsOf(i) : null; } catch (e) {
        if (e?.stale) { mark(k); return null; }
        console.warn('[Life] затемнение: карта', e);
        const g = vkey(i) === k ? fadeGuess(paras(A.chatArr()[i].mes)) : [];     // модель не ответила — хоть на глаз
        if (g.length) keepMap(i, { h: proseKey(A.chatArr()[i].mes), done: [], now: '', open: [], gaps: g, edge: false, at: Date.now() });
        mark(k, g.length || quiet ? null : { m: A.chatArr()[i], s: 'err', why: brief(e), hint });
        return g.length ? gapsOf(i) : null;
    }
}

// ───────────── после ответа: не затемнил ли ─────────────

const hot = () => { try { const n = moodNow(); return n.intimMode !== 'off' && (n.intimOn || n.intimLevel >= 1); } catch { return false; } };
/** Ответ готов и причёсан: в сцене любви посмотреть, не ушёл ли автор в затемнение (один дешёвый запрос на ответ).
 *  open — пост не новый (открыла чат): показать место можно, а раскрывать самой — нет: за это платят. */
export async function dimAfter(i, { open = false } = {}) {
    // пост уже на экране, а таверна ещё закрывает генерацию — чуть подождать; свайпнула дальше — смотреть нечего (1.16.2)
    for (let n = 0, m = A.chatArr()[i], k0 = vkey(i); A.mainRuns?.(); n++) { if (n > 60 || A.chatArr()[i] !== m || vkey(i) !== k0) return; await new Promise(r => setTimeout(r, 500)); }
    if (!dimOn() || !A.hasChat() || !hot() || !A.moreOk(i) || !A.writers?.(i).length || mapOf(i) || dimState(i)) return;      // moreOk: последний, и новый сейчас не пишется
    const k = vkey(i);
    if (words(bare(A.chatArr()[i].mes)).length < 150) return;
    const g = await lookAt(i, { quiet: open });                  // не просила — и о неудаче молчу, кнопка на месте
    if (!g?.length || vkey(i) !== k || i !== A.moreTarget()) return;
    const by = S().auto && !open ? dimBy(i) : '';
    if (by && !A.genActive?.() && !A.moreBusy()) {
        A.toast('info', `Здесь затемнено — раскрывает ${esc(A.modelName(by))}. Не нужно — «⏹ хватит» под постом.`, '🌒 Раскрыть', { timeOut: 5000 });
        openGap(i, 0, by).catch(e => console.warn('[Life] раскрыть', e));
    }
}
/** Готовый ответ, на который ещё не смотрели: обновила страницу, вернулась в чат. Только свежий — старые смотрит кнопка. */
export function dimCatch() {
    const i = A.moreTarget();
    if (i < 0 || !A.moreOk(i) || !(Date.now() - Date.parse(A.chatArr()[i].send_date || '') < 36 * 36e5)) return;
    dimAfter(i, { open: true }).catch(e => console.warn('[Life] затемнение', e));
}

let gmemo = null;            // последний разбор: спрашивают на каждой отрисовке, а пост — десятки тысяч знаков
/** Места, которые ещё можно раскрыть. */
export function gapsOf(i) {
    const r = mapOf(i), m = A.chatArr()[i];
    if (!r?.gaps?.length || !m) return [];
    const used = (A.moreLayers?.(i) || []).filter(x => x.gap).map(x => low(x.gap.q)), key = used.join('|');
    if (gmemo?.r !== r || gmemo.mes !== m.mes || gmemo.key !== key) gmemo = { r, mes: m.mes, key, list: r.gaps.filter(g => !(g.q && used.includes(low(g.q))) && spotOf(m.mes, g)) };
    return gmemo.list;
}
/** Кто раскрывает: выбранная в прошлый раз, иначе первая из тех, кто может. */
export const dimBy = (i) => A.penFor?.(i, A.writers?.(i) || []) || '';

/** Раскрыть место k (или своё — gap) моделью by. */
export async function openGap(i, k, by, { hint = '', gap = null } = {}) {
    const g = gap || gapsOf(i)[k];
    if (!g || !by) return false;
    return A.moreBy(i, by, { hint, gap: g });
}
/** Место показала она: тап по абзацу в «✎ править». */
export async function gapHere(i, line, hint = '') {
    const m = A.chatArr()[i], by = dimBy(i);
    if (!m || !by) return false;
    const x = paras(m.mes).find(y => y.raw === line) || paras(m.mes).find(y => low(y.text) === low(bare(line)));
    if (!x) throw new Error('абзац уже поменялся — тапни заново');
    const k = vkey(i);
    let g = null;
    mark(k, { m, s: 'here' });
    try { g = (await scout(i, m.mes, { place: x.n }))?.gaps?.[0] || null; } catch (e) { if (e?.stale) throw e; console.warn('[Life] раскрыть: место', e); } finally { mark(k); }
    return openGap(i, 0, by, { hint, gap: g || { p: x.n, q: '', skip: '', now: '', rest: '', line: x.raw } });
}

// ───────────── место показывает она ─────────────

/** Ждать тапа по абзацу. none — потому что сама не нашла. */
export function askPlace(i, { hint = '', none = false } = {}) {
    if (!dimBy(i)) { A.openOther?.(i); return; }                 // дописать некому — выбрать модель
    look.delete(vkey(i));
    pick = { m: A.chatArr()[i], k: vkey(i), hint, none };
    A.paintSoon?.();
}
/** Тап по абзацу, пока ждём место (из onChatClick, раньше правки). true — тап наш. */
export function dimTap(ev) {
    if (!pick) return false;
    const el = ev.target.closest?.('#chat .mes'), i = Number(el?.getAttribute('mesid')), p = ev.target.closest?.('.mes_text > p:not(.lf-duo-h), .mes_text > blockquote');
    if (!el || !p || !waits(i) || !A.moreOk(i) || A.panelOpen?.(i)) return false;      // открыт выбор модели — тапы по тексту обычные
    ev.preventDefault();
    ev.stopPropagation();
    const line = matchLine(A.chatArr()[i].mes, tappedText(p, ev));
    if (!line) { A.toast('info', 'Не нашла этот кусок в тексте поста — тапни по обычному абзацу', '🌒 Раскрыть', { timeOut: 2200 }); return true; }
    const { hint } = pick;
    pick = null;
    p.classList.add('lf-veil-at');                                // видно, что место взято: сам кусок пишется ниже, под постом
    A.toast('info', `Смотрю, что здесь пропущено. Допишет ${esc(A.modelName(dimBy(i)))}`, '🌒 Раскрыть', { timeOut: 3500 });
    gapHere(i, line, hint).catch(e => A.toast('warning', esc(A.whyOf?.(e) || String(e?.message || e)), '🌒 Раскрыть', { timeOut: 5000 })).finally(() => p.classList.remove('lf-veil-at'));
    return true;
}

// ───────────── под постом ─────────────

const cardAt = (i) => { const r = mapOf(i); return r && !r.x ? { g: gapsOf(i), edge: r.edge && !(A.moreLayers?.(i) || []).length } : { g: [], edge: false }; };
/** Кнопка в ряду «✎ править» (fix.js): она есть всегда, нашлось место или нет. */
export function dimBtn(id) {
    if (!dimOn() || !A.otherCan?.(id)) return '';
    const st = dimState(id), c = cardAt(id), on = st || c.g.length || c.edge;
    return `<button class="lf-fix-btn lf-veil-btn${on ? ' on' : ''}" data-act="dm-look" data-mes="${id}" title="Место, где модель проскочила главное одной фразой, — впишет другая модель; остальной текст не изменится">🌒 <span>${st === 'run' ? 'ищу…' : 'раскрыть'}</span></button>`;
}
/** Тап по «🌒 раскрыть»: карточка видна — убрать; место известно — показать; не смотрели — посмотреть; не нашла — спросить место. */
export async function dimAsk(i, hint = '') {
    const st = dimState(i), k = vkey(i), c = cardAt(i);
    if (st === 'run' || st === 'here' || !A.moreOk(i)) return;
    A.openOther?.(i, false);
    if (st) { pick = null; mark(k); return; }
    const r = mapOf(i), seen = !!r && r.h === proseKey(A.chatArr()[i].mes);
    if (c.g.length || c.edge) { r.x = true; A.saveMeta(); A.paintSoon?.(); return; }
    if (!dimBy(i)) { A.openOther?.(i); return; }
    if (r?.x) { delete r.x; A.saveMeta(); const x = cardAt(i); if (x.g.length || x.edge) { A.paintSoon?.(); return; } }
    if (!seen) { const g = await lookAt(i, { hint }); if (!g || g.length || vkey(i) !== k || cardAt(i).edge) return; }
    askPlace(i, { hint, none: true });
}

function cardHtml(id) {
    const st = dimState(id), by = dimBy(id), name = esc(A.modelName(by));
    const b = (act, t, k = 0) => `<button data-act="${act}" data-mes="${id}" data-k="${k}">${t}</button>`;
    const box = (body, foot = []) => `<div class="lf-veil lf-own${st ? ` ${st}` : ''}">${body}${foot.length ? `<div class="lf-veil-f">${foot.join('')}</div>` : ''}</div>`;
    const line = (t) => `<div class="lf-veil-s">🌒 <span>${t}</span></div>`;
    if (st === 'run') return box(line('Ищу, где затемнено…'));
    if (st === 'here') return box(line('Смотрю, что здесь пропущено…'));
    if (st === 'err') return box(line(`Не посмотрела: ${esc(lookOf(id).why)}`), [b('dm-again', '↻ ещё раз'), b('dm-place', 'покажу место'), b('dm-x', '✕')]);
    if (st === 'pick') return box(line(`${pick.none ? 'Затемнения не нашла. Если оно есть — тапни' : 'Тапни'} в посте абзац, где проскочено: ${name} допишет прямо туда.`), [b('ot-open', 'настроить'), b('dm-x', '✕ не надо')]);
    const c = cardAt(id);
    if (!by || !(c.g.length || c.edge)) return '';
    return box((c.g.length ? c.g : [null]).map((x, k) => `<div class="lf-veil-r"><span>🌒 ${x ? `<q>${esc(one(x.q, 70))}</q>` : 'Сцена встала на пороге'}</span>${b(x ? 'dm-go' : 'dm-edge', `${x ? 'раскрыть' : 'продолжить'} · ${name}`, k)}</div>`).join(''), [b('dm-place', 'другое место'), b('ot-open', 'настроить'), b('dm-x', '✕ не надо')]);
}

export function paintDim(el, id) {
    const old = el.querySelector(':scope .lf-veil');
    const row = el.querySelector(':scope .lf-fix');
    const ok = dimOn() && row && id === A.moreTarget() && !A.moreBusy() && !A.panelOpen?.(id) && A.moreOk(id);
    const html = ok ? cardHtml(id) : '';
    el.classList.toggle('lf-veil-pick', !!html && dimState(id) === 'pick');
    if (!html) { old?.remove(); return; }
    const sig = A.hash(html);
    if (old?.dataset.sig === sig) { if (row.nextElementSibling !== old) row.after(old); return; }
    const tmp = document.createElement('div');
    tmp.innerHTML = html;
    tmp.firstElementChild.dataset.sig = sig;
    old?.remove();
    row.after(tmp.firstElementChild);
}

export async function dimClick(act, el) {
    if (!act.startsWith('dm-')) return false;
    const i = Number(el.dataset.mes), k = Number(el.dataset.k) || 0;
    if (act === 'dm-look') { dimAsk(i).catch(e => console.warn('[Life] раскрыть', e)); return true; }
    const { hint = '' } = lookOf(i) || {};
    if (act === 'dm-again') { lookAt(i, { hint }).then(g => { if (g && !g.length && !cardAt(i).edge) askPlace(i, { hint, none: true }); }).catch(e => console.warn('[Life] раскрыть', e)); return true; }
    if (act === 'dm-place') { askPlace(i, { hint }); return true; }
    if (act === 'dm-go') { openGap(i, k, dimBy(i)).catch(e => console.warn('[Life] раскрыть', e)); return true; }
    if (act === 'dm-edge') { A.moreBy(i, dimBy(i)).catch(e => console.warn('[Life] продолжить', e)); return true; }
    if (act === 'dm-x') { if (dimState(i)) { pick = null; mark(vkey(i)); return true; } const r = mapOf(i); if (r) { r.x = true; A.saveMeta(); } A.paintSoon?.(); return true; }
    if (act === 'dm-auto') { S().auto = !S().auto; A.saveSettings(); A.paintSoon?.(); return true; }
    return false;
}
export const dimAuto = () => S().auto === true;

export function initDim(api) {
    A = api;
    const { eventSource, eventTypes: E } = A.ctx();
    if (eventSource && E?.CHAT_CHANGED) eventSource.on(E.CHAT_CHANGED, () => { look.clear(); pick = null; });
    if (eventSource && E?.CHAT_COMPLETION_PROMPT_READY) eventSource.on(E.CHAT_COMPLETION_PROMPT_READY, (d) => {
        try { const kind = d?.dryRun || !Array.isArray(d?.chat) ? '' : A.morePiece?.(); if (kind) tidyPiece(d.chat, kind); } catch (e) { console.warn('[Life] подхват: запрос', e); }
    });
}
