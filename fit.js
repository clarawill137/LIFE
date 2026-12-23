// 🧵 Подгонка запроса (1.10, 22.12.2026) — чтобы модель видела пост и прошлые ответы, а не один сухой пересказ.
// Разобрала настоящий запрос её чата. У Claude русский текст весит почти вдвое больше, чем у Gemini, и из всей переписки в
// лимит влезал один прошлый ответ — манеру держать не по чему. Зато сразу после её поста стояла летопись Хорая со всех
// дней истории: 146 тысяч знаков сухих строк-пересказов, хотя старые дни уже лежат в записях памяти (STMB) того же запроса.
// Последнее, что модель читала перед ответом, — сводка, и отвечала она в том же тоне. Поэтому, когда запрос уже собран:
//  · летопись переезжает выше переписки; остаётся последнее — подробно, свежие дни — строкой, а раньше — костяк «зачем и что»
//    (решения, обещания, причины), то, чего нет в записях памяти ЭТОГО запроса, и то, что перекликается с нынешней сценой;
//  · записи памяти этого чата доезжают все (1.14, memPick): лимит лорбуков резал их первыми — у них самый низкий порядок;
//  · вещи Хорая — только при деле (1.13, things.js): что под рукой, в этом доме и о чём речь, а не все с первого дня;
//  · на освободившееся место возвращаются прошлые ответы — чистой прозой, без вёрстки карточек;
//  · у Claude и GPT на время запроса поднимается лимит контекста — чтобы её пост и прошлый ответ влезли всегда (с OpenRouter
//    таверна считает GPT старым словарём gpt-3.5: русский и там весит почти как у Claude).
// Итог не дороже прежнего: возвращаем не больше, чем убрали. С 1.13 — у всех моделей: у Gemini прошлые ответы влезали и так, но
// пятьдесят тысяч токенов летописи сразу после её поста он читал с каждым ответом тоже.
// Чистые функции (fitCore, splitTimeline, trimTimeline, estTok) гоняются в node.

import { innerProse, dropLists, isClaude, isGpt } from './nutro.js';
import { trimThings, plainName } from './things.js';

let A = null;
let pend = null;      // посты этого хода, как их увидит модель (после глухих стен), — ждут готового запроса
let covers = [];      // какие посты покрыты записями памяти, попавшими в этот запрос: [[от, до], …]
let memAll = 0;       // сколько записей памяти у этого чата всего
let last = null;      // что сделано в прошлый раз — для чипа и Пульта
let held = null;      // прежний лимит контекста, пока поднят

const ROOM = 40000;       // на сколько поднимаем лимит на время запроса
const ROOM_MAX = 240000;  // выше этого не поднимаем: места и так хватает
const BEST = 12;          // сколько старых строк летописи оставить по перекличке с нынешней сценой
const MEM_HEAVY = 150000, MEM_LIGHT = 300000;   // знаков записей памяти, что доезжают наверняка (у Claude и GPT, у остальных)
const PAST = ['auto', 2, 3, 5, 0];   // сколько прошлых ответов видно: само, столько-то, как влезет

function S() {
    const s = A.settings();
    if (!s.fit || typeof s.fit !== 'object') s.fit = {};
    const c = s.fit;
    if (!['auto', 'off'].includes(c.mode)) c.mode = 'auto';
    if (c.v !== 2) { if (c.past === 2) c.past = 'auto'; c.v = 2; }   // 1.13: двойка стояла у всех сама — теперь «само»
    if (!PAST.includes(c.past)) c.past = 'auto';
    if (c.things === undefined) c.things = true;
    if (c.mem === undefined) c.mem = true;
    if (!['short', 'more', 'full'].includes(c.tl)) c.tl = 'more';
    return c;
}
const mineNow = () => { try { return !!A && A.settings().enabled !== false; } catch { return false; } };
/** У кого русский текст в счёте таверны тяжёлый: им на время запроса поднимаем лимит, иначе не влез бы и сам её пост. */
const heavy = () => { try { return isClaude() || isGpt(); } catch { return false; } };
/** Счёт токенов этой модели на глаз: у Claude — его словарь, у GPT таверна считает словарём gpt-3.5 (около 0,83 от Claude на её
 *  запросе), у остальных — как у Gemini: русское слово там втрое легче. */
const estNow = () => { try { return isClaude() ? estTok : isGpt() ? (t) => Math.round(estTok(t) * 0.83) : estLight; } catch { return estTok; } };
export const fitOn = () => { try { return mineNow() && S().mode !== 'off'; } catch { return false; } };

export function initFit(api) {
    A = api;
    healLimit();
    const { eventSource, eventTypes: E } = A.ctx();
    if (!eventSource || !E?.CHAT_COMPLETION_PROMPT_READY) return;
    eventSource.on(E.CHAT_COMPLETION_PROMPT_READY, fitReady);
    // Хорай вставляет свой блок этим же событием — мы после него
    if (E.GENERATION_STARTED) eventSource.on(E.GENERATION_STARTED, (_t, _o, dry) => { if (!dry) { try { eventSource.makeLast?.(E.CHAT_COMPLETION_PROMPT_READY, fitReady); } catch { /* */ } } });
    if (E.WORLDINFO_ENTRIES_LOADED) eventSource.on(E.WORLDINFO_ENTRIES_LOADED, memLoad);
    if (E.WORLD_INFO_ACTIVATED) eventSource.on(E.WORLD_INFO_ACTIVATED, (list) => { try { covers = coversOf(list, A.ctx().chatMetadata?.world_info); } catch { covers = []; } });
    for (const k of ['GENERATION_ENDED', 'GENERATION_STOPPED', 'CHAT_CHANGED']) if (E[k]) eventSource.on(E[k], () => { restore(); if (k !== 'GENERATION_ENDED') pend = null; });
}

// ───────────── чистая часть ─────────────

/** Токены Claude на глаз (подогнано по словарю таверны на её запросе, ошибка ~3%). */
export function estTok(t) {
    t = String(t || '');
    let cyr = 0, lat = 0;
    for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); if (c >= 0x400 && c <= 0x4FF) cyr++; else if ((c > 64 && c < 91) || (c > 96 && c < 123)) lat++; }
    return Math.round(cyr * 0.558 + lat * 0.158 + (t.length - cyr - lat) * 0.524);
}
/** То же для Gemini и прочих с современным словарём (ошибка ~3%). */
export function estLight(t) {
    t = String(t || '');
    let cyr = 0, lat = 0;
    for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); if (c >= 0x400 && c <= 0x4FF) cyr++; else if ((c > 64 && c < 91) || (c > 96 && c < 123)) lat++; }
    return Math.round(cyr * 0.181 + lat * 0.058 + (t.length - cyr - lat) * 0.835);
}
const textOf = (m) => (typeof m?.content === 'string' ? m.content : Array.isArray(m?.content) ? m.content.map(p => (typeof p === 'string' ? p : p?.text || '')).join('\n') : '');

/** Запись памяти (STMB) книги этого чата: у неё есть номера постов, о которых она. */
const isMem = (e, book) => !!e && e.world === book && e.STMB_start !== null && e.STMB_end !== null && Number.isInteger(Number(e.STMB_start)) && Number.isInteger(Number(e.STMB_end)) && Number(e.STMB_end) >= Number(e.STMB_start) && String(e.content || '').length > 300;
/** Записи памяти книги этого чата → [[от, до], …] номеров постов. */
export function coversOf(list, book) {
    if (!book || !Array.isArray(list)) return [];
    return list.filter(e => isMem(e, book)).map(e => [Number(e.STMB_start), Number(e.STMB_end)]);
}
/**
 * Записи памяти, которые обязаны доехать: этого чата (limit — по какой пост память точно его), от новых к старым, пока
 * хватает места (room, знаков). Порядок у них самый низкий, и лимит лорбуков резал их первыми, а без слова-ключа в последних
 * постах запись не поднималась вовсе: в живом ответе Опуса не хватало одной из семнадцати, на стенде — четырёх.
 */
export function memPick(entries, { book, limit = -1, room = MEM_LIGHT } = {}) {
    const l = book ? (entries || []).filter(e => isMem(e, book) && !e.disable && Number(e.STMB_end) <= limit).sort((a, b) => Number(b.STMB_end) - Number(a.STMB_end)) : [];
    const out = [];
    for (const e of l) { room -= String(e.content).length; if (room < 0) break; out.push(e); }
    return { all: l.length, pick: out };
}

const ROW = /^\S{1,3}\s+#(\d+)\s+(\d{4})\/(\d{1,2})\/(\d{1,2})/;
const HEAD = /^\[[^\]\n]{2,120}\]/;
/** Раздел летописи в блоке Хорая: { before, head, rows: [{ t, n, day }], after } или null. day — номер дня. */
export function splitTimeline(text) {
    const L = String(text || '').split('\n');
    const first = L.findIndex(l => ROW.test(l));
    if (first < 0) return null;
    let h = first - 1;
    while (h >= 0 && !L[h].trim()) h--;
    const hasHead = h >= 0 && HEAD.test(L[h].trim());
    let end = first;
    while (end < L.length && !(HEAD.test(L[end].trim()) && !ROW.test(L[end]))) end++;
    const rows = [];
    for (let i = first; i < end; i++) {
        const m = ROW.exec(L[i]);
        if (m) rows.push({ t: L[i], n: Number(m[1]), day: Math.round(Date.UTC(+m[2], +m[3] - 1, +m[4]) / 864e5), date: `${m[2]}/${m[3]}/${m[4]}` });
        else if (rows.length && L[i].trim()) rows[rows.length - 1].t += `\n${L[i]}`;
    }
    const a = hasHead ? h : first;
    return { before: L.slice(0, a).join('\n').replace(/\s+$/, ''), head: hasHead ? L[h].trim() : '', rows, after: L.slice(end).join('\n').replace(/^\s+/, '') };
}

const stems = (t) => new Set((String(t || '').toLowerCase().replace(/ё/g, 'е').match(/[а-яa-z]{5,}/g) || []).map(w => w.slice(0, 6)));
/** Старые строки, которые перекликаются с нынешней сценой редкими словами (имена есть везде — почти ничего не весят). */
export function pickKin(rows, query, k = BEST) {
    const Q = stems(query);
    if (!Q.size || !rows.length || k <= 0) return [];
    const W = rows.map(r => stems(r.t));
    const df = new Map();
    for (const w of W) for (const x of w) df.set(x, (df.get(x) || 0) + 1);
    const N = rows.length;
    return rows.map((r, i) => {
        let s = 0, hit = 0;
        for (const x of W[i]) if (Q.has(x)) { const v = Math.log((N + 1) / df.get(x)); if (v > 1.6) { s += v; hit++; } }
        return { r, s: s / Math.sqrt(12 + W[i].size), hit };
    }).filter(x => x.hit >= 3).sort((a, b) => b.s - a.s).slice(0, k).map(x => x.r);
}

// «● #212 2024/12/20 07:44– 08:18 item!:🎁 …=…@…(last Fri): текст» — голова до «(когда):», вещи строки остаются в ней
const ROW_HEAD = /^(\S{1,3}\s+#\d+\s+\d{4}\/\d{1,2}\/\d{1,2}[^\n]{0,400}?\([^()\n]{1,40}\)\s*:\s*)([\s\S]*)$/;
const ROW_HEAD0 = /^(\S{1,3}\s+#\d+\s+\d{4}\/\d{1,2}\/\d{1,2}(?:\s+\d{1,2}:\d{2}(?:\s*[–—-]\s*\d{1,2}:\d{2})?)?\s*:\s*)([\s\S]*)$/;
const headOf = (t) => { const s = String(t || ''); return ROW_HEAD.exec(s) || ROW_HEAD0.exec(s); };
/** Старый день, чья запись памяти в этот раз не поднялась: одна главная мысль строки вместо пересказа на полстраницы. */
export function shortRow(t, n = 170) {
    const m = headOf(t);
    if (!m || m[2].length <= n + 20) return t;
    // «текст event:Important|… event:Key|…» — главное то, что помечено Key; иначе — где больше про «зачем», потом начало
    const parts = m[2].split(/\s*\bevent:/i);
    const pick = parts.slice(1).find(x => /^key\|/i.test(x)) || parts.reduce((a, x) => (plot1(x) > plot1(a) ? x : a));
    const body = pick.replace(/^[a-zа-я]{2,14}\|/i, '').replace(/\s+/g, ' ').trim();
    if (body.length <= n) return m[1] + body;
    const s = body.slice(0, n);
    const k = Math.max(s.lastIndexOf('. '), s.lastIndexOf('; '), s.lastIndexOf(', '), s.lastIndexOf(' — '));
    return `${m[1]}${shut(`${s.slice(0, k > n * 0.45 ? k : s.lastIndexOf(' ')).replace(/[\s,;:—–-]+$/, '')}…`)}`;
}
/** Обрезали посреди «цитаты» или (скобки) — закрыть. */
const shut = (t) => { const n = (c) => t.split(c).length - 1; return t + (n('«') > n('»') ? '»' : '') + (n('(') > n(')') ? ')' : ''); };

// 1.14, её слова: «терпеть не могу, когда забывает зачем и что». Из старого оставляем в первую очередь строки, где решают,
// обещают, договариваются, узнают, признаются, дарят, отказывают и почему, — а не самые длинные и не ход близости по шагам
const WHY = /(?<![а-яё])(?:чтобы|потому что|из-за|ради(?![а-яё])|зачем|причин|реш(?:ил|ает|ени|или|ают)|выбра[лт]|обеща|поклял|клятв|договор|услови|план(?![а-яё]*шет)|узна(?:ёт|ет|л)|выясн|призна(?:ёт|ет|л)|рассказ|объясн|раскры|скрыва|скрыл|тайн|секрет|соврал|подозр|угро[жз]|напад|напал|ранен|убит|погиб|умер|спас|предл[оа][гж]|соглас|соглаш|отказ|требу|просит|попросил|ссор|помир|прост(?:ил|ит)(?![а-яё])|ревн|беремен|реб[её]н|свадьб|кольц|подар|врач|операци|мисси|задани|цель|приказ|контракт|письм|звон|сообщ|архив|взлом|протокол|впервые|больше не|никогда|назнач|перен[её]с|возвращ|уезж|вылет|алтар|фамили|купч|подпис|спланир|понял|догад|вспомн|переда[лё]|береги|предупре|разреш|запре[тщ]|довер|страх|боится)[а-яё]*/gi;
const STEPS = /(?<![а-яё])(?:оргазм|кончил|член|клитор|проник|толч|соск|трусик|бюстгальт|раздева|верхом|ритм|возбужд|стон|разрядк)[а-яё]*/gi;
const plot1 = (b) => Math.min(6, new Set((b.match(WHY) || []).map(x => x.toLowerCase().slice(0, 5))).size) - Math.min(3, (b.match(STEPS) || []).length);
/** Сколько в строке про «зачем и что»: разные слова решений, обещаний и причин, до шести. Склеенных событий несколько — по лучшему: его и покажем. */
export const plot = (t) => Math.max(...(headOf(t)?.[2] ?? String(t || '')).split(/\s*\bevent:/i).map(plot1));
/** Насколько строка летописи важна: ключевое — всегда выше; дальше — «зачем», потом значок и пометка события. */
const heft = (t) => (/^★/.test(t) || /\bevent:key\|/i.test(t) ? 100 : plot(t) * 2 + (/^●/.test(t) || /\bevent:important\|/i.test(t) ? 1 : 0));

/** Главное за день: ключевые строки, а остальные места — поровну на весь день (одна долгая сцена не должна занять его целиком). */
function dayMain(l, per, min = -9) {
    const ok = new Set(l.filter(r => heft(r.t) >= 100).slice(-per));
    // треть мест — самому важному за день, где бы оно ни стояло
    for (const r of l.filter(x => !ok.has(x) && plot(x.t) >= Math.max(3, min)).sort((a, b) => heft(b.t) - heft(a.t)).slice(0, Math.floor((per - ok.size) / 3))) ok.add(r);
    const rest = l.filter(r => !ok.has(r)), n = Math.min(per - ok.size, rest.length);
    for (let k = 0; k < n; k++) {
        const part = rest.slice(Math.round(k * rest.length / n), Math.round((k + 1) * rest.length / n));
        const top = part.length ? part.reduce((a, r) => (heft(r.t) - heft(a.t) || r.t.length - a.t.length) > 0 ? r : a) : null;
        if (top && plot(top.t) >= min) ok.add(top);
    }
    return ok;
}

/** Сколько летописи: tail — последних постов целиком; day — сегодня и вчера, до стольких знаков; prev — позавчера (0 — как раньше);
 *  old — старое; per — строк за день, чья запись памяти не поднялась; spine — строк «зачем и что» за день, который в памяти есть. */
export const TL_SIZE = {
    short: { tail: 24, day: 170, today: 260, prev: 0, old: 170, per: 6, spine: 0, kin: 12 },
    more: { tail: 40, day: 300, today: 300, prev: 220, old: 240, per: 12, spine: 6, kin: 16 },
};

/**
 * Летопись без того, что уже есть в записях памяти этого запроса.
 *  o: { covers, limit (по какой пост память точно этого чата), query, size ('short' | 'more' | 'full'), свои числа из TL_SIZE }
 *  · последние посты (tail) и всё, чего память ещё не знает, — целиком;
 *  · сегодня и вчера — строкой: часы и порядок, которых в записи нет;
 *  · раньше: покрыто записью — остаётся костяк «зачем и что» (spine строк за день); запись не поднялась — главное за день,
 *    не больше per строк (а нет в запросе ни одной записи — все строки, только короче: другой памяти у модели нет);
 *  · старое, что перекликается с этой минутой, — остаётся, где бы ни стояло.
 */
export function trimTimeline(rows, o = {}) {
    if (o.size === 'full') return { rows, cut: [], kin: [], brief: 0 };
    const z = { ...(TL_SIZE[o.size] || TL_SIZE.more), ...Object.fromEntries(['tail', 'day', 'today', 'prev', 'old', 'per', 'spine', 'kin'].filter(k => Number.isFinite(o[k])).map(k => [k, o[k]])) };
    const lim = Number.isFinite(o.limit) ? o.limit : -1, per = o.covers?.length ? z.per : Infinity;
    const days = [...new Set(rows.map(r => r.day))].sort((a, b) => b - a);   // «вчера» — предыдущий день истории, а не календаря
    const lastN = rows.reduce((a, r) => Math.max(a, r.n), 0), today = days[0] || 0, yest = days[1] ?? today, prev = days[2] ?? yest;
    const inMem = (n) => n <= lim && (o.covers || []).some(([a, b]) => n >= a && n <= b);
    const live = (r) => r.n > lim || r.n > lastN - z.tail || (r.day >= today && !inMem(r.n));
    const near = (r) => r.day >= yest || (z.prev > 0 && r.day >= prev);
    const aged = rows.filter(r => !live(r));
    if (aged.length < 5) return { rows, cut: [], kin: [], brief: 0 };
    const kin = new Set(pickKin(aged, o.query, z.kin));
    const drop = new Set(), by = new Map();
    for (const r of aged) if (!near(r) && !kin.has(r)) { const k = `${r.day}|${inMem(r.n) ? 1 : 0}`; if (!by.has(k)) by.set(k, []); by.get(k).push(r); }
    // день за днём: в памяти есть — костяк «зачем и что»; нет — главное, а не пятьдесят строк подряд
    for (const [k, l] of by) {
        const mem = k.endsWith('1'), n = mem ? z.spine : per;
        if (!mem && l.length <= n) continue;
        const ok = n > 0 ? dayMain(l, n, mem ? 2 : -9) : new Set();
        for (const r of l) if (!ok.has(r)) drop.add(r);
    }
    let brief = 0;
    const left = rows.filter(r => !drop.has(r)).map(r => {
        if (live(r)) return r;
        const t = shortRow(r.t, kin.has(r) ? 420 : r.day >= today ? z.today : r.day >= yest ? z.day : near(r) ? z.prev : z.old);
        if (t !== r.t) brief++;
        return t === r.t ? r : { ...r, t };
    });
    return { rows: left, cut: [...drop], kin: [...kin], brief };
}

/** Кусок из середины самого длинного абзаца — по нему ищем пост в готовом запросе. */
function probe(mes) {
    const p = String(mes || '').split('\n').reduce((a, b) => (b.length > a.length ? b : a), '').trim();
    if (p.length < 8) return '';
    if (p.length <= 90) return p;
    const at = Math.floor((p.length - 80) / 2);
    return p.slice(at, at + 80);
}
const isAi = (x) => !x.user && !x.sys;

/**
 * Подогнать готовый запрос на месте. msgs — [{ role, content }]; o: { items: [{ user, sys, name, mes }] от старых к новым,
 *   covers, limit, size (сколько летописи: 'short', 'more', 'full'), past (сколько прошлых ответов видно; 0 — не добавлять; 'auto' — до auto штук, но не больше, чем на
 *   часть освобождённого), clean (проза поста), tl (false — летопись не трогать), things (что нужно trimThings; нет — вещи не
 *   трогать), budget (прежний лимит промпта: выше него история не растёт — кроме того, что освободилось), est (счёт токенов
 *   модели: лимит и отчёт — в них), share (какую часть освобождённого «само» тратит на ответы сверх двух) }.
 * → отчёт или null, если это не тот запрос.
 */
export function fitCore(msgs, o = {}) {
    const items = o.items || [];
    const clean = o.clean || ((t) => t);
    const auto = o.past === 'auto';
    const want = auto ? Number(o.auto) || 4 : Number(o.past) || 0;
    const est = o.est || estTok;
    // какие посты уже в запросе: от новых к старым, номера только убывают
    const at = new Map();
    let top = msgs.length, miss = 0;
    for (let k = items.length - 1; k >= 0; k--) {
        const x = items[k];
        const q = x.sys ? '' : probe(x.mes);
        if (!q) continue;
        let hit = -1;
        for (let i = top - 1; i >= 0; i--) { const m = msgs[i]; if (m && (m.role === 'user' || m.role === 'assistant') && textOf(m).includes(q)) { hit = i; break; } }
        if (hit < 0) { if (at.size && ++miss > 2) break; continue; }   // дальше — посты, что в запрос не влезли
        at.set(k, msgs[hit]);
        top = hit;
    }
    const lastUser = items.reduce((a, x, k) => (x.user && !x.sys ? k : a), -1);
    if (!at.size || (lastUser >= 0 && !at.has(lastUser))) return null;
    const total0 = msgs.reduce((a, m) => a + est(textOf(m)), 0);
    const outside = msgs.filter(m => /\[Horae Memory System\]/.test(textOf(m)) || splitTimeline(textOf(m))?.rows.length >= 12).reduce((a, m) => a + est(textOf(m)), 0);   // Хорай вставляет себя мимо лимита
    const rep = { cut: 0, cutTok: 0, kin: 0, kept: 0, moved: false, cleaned: 0, added: 0, trimmed: 0, seen: 0, things: null, was: total0, now: 0 };
    const firstMsg = () => { let b = null, bi = Infinity; for (const m of at.values()) { const i = msgs.indexOf(m); if (i >= 0 && i < bi) { bi = i; b = m; } } return b; };
    let saved = 0;

    // ── вещи: только при деле
    if (o.things) {
        const own = new Set(at.values());
        for (const m of msgs) {
            if (!m || typeof m.content !== 'string' || own.has(m)) continue;
            const r = trimThings(m.content, o.things);
            if (!r) continue;
            const was = est(m.content);
            m.content = r.text;
            rep.things = { was: r.was, left: r.full + r.brief, twins: r.twins, tok: Math.max(0, was - est(m.content)) };
            saved += rep.things.tok;
            break;
        }
    }

    // ── летопись
    const newest = items.length ? items.slice(-4).map(x => clean(x.mes)).join('\n') : '';
    for (let i = 0; o.tl !== false && i < msgs.length; i++) {
        const m = msgs[i];
        if (!m || typeof m.content !== 'string' || [...at.values()].includes(m)) continue;
        const tl = splitTimeline(m.content);
        if (!tl || tl.rows.length < 12) continue;
        const r = trimTimeline(tl.rows, { covers: o.covers, limit: o.limit, size: o.size, query: newest });
        const more = o.size !== 'short';
        const hint = r.cut.length || r.brief ? `(Последние посты — подробно, свежие дни — коротко; ${more ? 'из более ранних — решения, обещания и причины' : 'из более ранних — то, что перекликается с этой минутой'}, а целиком эти дни — в записях памяти выше. Это сводка фактов, а не образец прозы.)` : '';
        const text = [tl.head, hint, ...r.rows.map(x => x.t)].filter(Boolean).join('\n');
        const was = est(m.content);
        const fm = firstMsg();
        const late = i > msgs.indexOf(fm);
        if (!r.cut.length && !r.brief && !late) { rep.kept = r.rows.length; break; }
        const rest = [tl.before, tl.after].filter(x => x.trim()).join('\n\n');
        if (late) {
            if (rest) m.content = rest; else msgs.splice(i, 1);
            msgs.splice(msgs.indexOf(fm), 0, { role: 'system', content: text });
            rep.moved = true;
        } else m.content = [tl.before, text, tl.after].filter(x => x.trim()).join('\n\n');
        rep.cut = r.cut.length; rep.kin = r.kin.length; rep.kept = r.rows.length; rep.rows = tl.rows.length;
        rep.cutTok = Math.max(0, was - est(text) - (rest ? est(rest) : 0));
        saved += rep.cutTok;
        break;
    }

    // ── прошлые ответы: последний — как есть (он же образец формата), остальные — прозой
    let ks = [...at.keys()].sort((a, b) => a - b);
    let ai = ks.filter(k => isAi(items[k]));
    const prose = new Map();
    const pr = (k) => { if (!prose.has(k)) prose.set(k, clean(items[k].mes)); return prose.get(k); };
    for (const k of ai.slice(0, -1)) {
        const m = at.get(k);
        if (typeof m.content !== 'string') continue;
        // список «В сцене: …» из старых ответов «Вкус» к этому времени уже вырезал — в запросе стоит и такой вид
        const p = pr(k), mes = [String(items[k].mes || ''), dropLists(items[k].mes)].find(t => t && m.content.includes(t)) || '';
        const j = mes ? m.content.indexOf(mes) : -1;
        if (p.length < 200 || p.length > mes.length * 0.9 || j < 0) continue;
        const was = est(m.content);
        m.content = m.content.slice(0, j) + p + m.content.slice(j + mes.length);
        saved += Math.max(0, was - est(m.content));
        rep.cleaned++;
    }
    // ── лимит подняли, а убрать было нечего (чат без записей памяти) — лишнюю историю отдать назад: дороже прежнего не будет
    if (o.budget > 0) {
        let over = total0 - outside - o.budget - saved;
        while (over > 1500 && ks.length > 2) {
            const k0 = ks[0];
            if (k0 >= lastUser || (isAi(items[k0]) && ai.length <= Math.max(1, auto ? 2 : want))) break;
            const m = at.get(k0);
            over -= est(textOf(m));
            msgs.splice(msgs.indexOf(m), 1);
            at.delete(k0); ks = ks.slice(1); ai = ai.filter(k => k !== k0); rep.trimmed++;
        }
    }
    rep.seen = ai.length;
    if (want > rep.seen && ks.length) {
        // имя перед постом — так же, как таверна поставила его у тех, что уже в запросе
        const pre = (k) => { const m = at.get(k); const j = textOf(m).indexOf(String(items[k].mes || '').slice(0, 40)); return j > 0 && j < 80 && textOf(m).slice(0, j).includes(items[k].name) ? true : false; };
        const nameAi = ai.length ? pre(ai[ai.length - 1]) : false;
        const us = ks.filter(k => items[k].user);
        const nameUser = us.length ? pre(us[us.length - 1]) : false;
        // два ответа — нижняя граница: без них манеру держать не по чему, на них место есть всегда (у кого поднимали лимит).
        // «само» дальше двух тратит только часть освобождённого: ответов больше, а запрос всё равно легче, чем был
        const floor = o.budget > 0 || !auto ? Math.max(16000, saved + 4000) : saved;
        const add = [];
        let spent = 0, extra = 0, seen = rep.seen;
        for (let k = ks[0] - 1; k >= 0; k--) {
            const x = items[k];
            if (x.sys || !String(x.mes || '').trim()) continue;
            if (seen >= want && isAi(x)) break;
            const t = isAi(x) ? pr(k) : String(x.mes);
            if (t.trim().length < 2) continue;
            const c = `${(isAi(x) ? nameAi : nameUser) ? `${x.name}: ` : ''}${t}`;
            const n = est(c);
            const more = auto && seen >= 2;
            if (more ? extra + n > saved * (o.share || 0.4) : spent + n > floor) break;
            if (more) extra += n; else spent += n;
            add.unshift({ role: isAi(x) ? 'assistant' : 'user', content: c });
            if (isAi(x)) seen++;
        }
        // начинаем с её поста или с ответа — как вышло; одиночный её пост в начале без ответа не нужен
        while (add.length && add[0].role === 'user' && !add.some(x => x.role === 'assistant')) add.shift();
        if (add.length) {
            const i = msgs.indexOf(firstMsg());
            msgs.splice(i, 0, ...add);
            rep.added = seen - rep.seen; rep.seen = seen; rep.firstAdded = add[0];
        }
    }
    if (rep.added || rep.cleaned) {
        const anchor = rep.firstAdded || firstMsg();
        msgs.splice(msgs.indexOf(anchor), 0, { role: 'system', content: '[Ниже — последние посты истории. У ранних ответов шапка, карточки и служебные блоки убраны для экономии места; в новом ответе формат прежний, как в самом последнем.]' });
    }
    delete rep.firstAdded;
    rep.now = msgs.reduce((a, m) => a + est(textOf(m)), 0);
    return rep;
}

// ───────────── таверна ─────────────

/** Сводка таверны (Summarize), в которую вместо пересказа однажды лёг JSON трекера RPG Companion: состояние полугодовой
 *  давности уходило в каждый запрос как нынешнее — пять тысяч токенов. Настоящую сводку текстом не трогаем. */
export function dropStale() {
    try {
        const p = A.ctx().extensionPrompts?.['1_memory'];
        if (!p || !/"userStats"\s*:\s*\{/.test(String(p.value || ''))) return false;
        p.value = '';
        return true;
    } catch { return false; }
}

/** Его же JSON прямо в постах («```json { "userStats": …»): расширения давно нет, а модель читала блок в пять тысяч знаков как
 *  образец формата. Стоит оно и работает — не трогаем: ему эти блоки нужны. */
const TRACK = /```(?:json)?\s*\{\s*"userStats"\s*:[\s\S]*?\n```\s*/g;
export function trackerStrip(chat) {
    let n = 0;
    try {
        const ex = A.ctx().extensionSettings || {};
        if (Object.keys(ex).some(k => /^rpg-companion/i.test(k) && ex[k] && ex[k].enabled !== false)) return 0;
        for (const m of Array.isArray(chat) ? chat : []) {
            if (typeof m?.mes !== 'string' || !m.mes.includes('"userStats"')) continue;
            const t = m.mes.replace(TRACK, '');
            if (t !== m.mes && t.trim().length > 20) { m.mes = t; n++; }
        }
    } catch { /* как есть */ }
    return n;
}

/** Конец перехвата Life: запомнить посты этого хода и дать место. */
export function fitStash(chat, type) {
    restore();
    healLimit();
    pend = null;
    dropStale();
    if (!mineNow() || !Array.isArray(chat) || !A.hasChat?.()) return;
    trackerStrip(chat);
    // место — всегда, даже если подгонка выключена: с книгой голосов обязательная часть запроса почти равна старому лимиту,
    // и без запаса выпал бы сам её пост. Лишнюю историю fitCore потом отдаёт назад. У лёгких моделей места хватает и так
    if (heavy()) raise();
    pend = { at: Date.now(), type, items: chat.slice(-400).map(x => ({ user: !!x?.is_user, sys: !!x?.extra?.type || !x?.mes, name: String(x?.name || ''), mes: String(x?.mes || '') })) };
}
function raise() {
    try {
        const o = A.ctx().chatCompletionSettings;
        const cur = Number(o?.openai_max_context);
        if (!(cur > 0) || cur >= ROOM_MAX) return;
        held = { o, cur };
        S().held = cur;       // настройки сохранятся посреди запроса, а страница перезагрузится — метка уедет в тот же файл
        o.openai_max_context = Math.min(ROOM_MAX, cur + ROOM);
    } catch (e) { console.warn('[Life] подгонка: лимит', e); }
}
/** 1.11: таверна сохранила настройки, пока лимит был поднят, и страницу перезагрузили — без метки он так и остался бы поднятым:
 *  дальше поднимать некуда, и каждый запрос шёл бы на сорок тысяч токенов дороже. Вернуть прежний. */
export function healLimit() {
    try {
        const c = S(), was = Number(c.held), o = A.ctx().chatCompletionSettings;
        if (held || !(was > 0)) return false;
        delete c.held;
        if (!o || o.openai_max_context !== Math.min(ROOM_MAX, was + ROOM)) return false;
        o.openai_max_context = was;
        for (const id of ['openai_max_context', 'openai_max_context_counter']) { const el = globalThis.document?.getElementById?.(id); if (el) el.value = String(was); }
        A.saveSettings?.();
        return true;
    } catch { return false; }
}
function restore() {
    if (!held) return;
    try { if (held.o.openai_max_context === Math.min(ROOM_MAX, held.cur + ROOM)) held.o.openai_max_context = held.cur; } catch { /* */ }
    try { delete S().held; } catch { /* */ }
    held = null;
}

/** Таверна загрузила лорбуки к ответу: записям памяти этого чата — «всегда» и «мимо лимита». Это копии: сами книги не меняются. */
function memLoad(d) {
    memAll = 0;
    try {
        if (!fitOn() || !A.hasChat?.()) return;
        const all = ['chatLore', 'personaLore', 'characterLore', 'globalLore'].flatMap(k => (Array.isArray(d?.[k]) ? d[k] : []));
        const r = memPick(all, { book: A.ctx().chatMetadata?.world_info, limit: memLimit(), room: heavy() ? MEM_HEAVY : MEM_LIGHT });
        memAll = r.all;
        if (S().mem) for (const e of r.pick) { e.constant = true; e.ignoreBudget = true; }
    } catch (e) { console.warn('[Life] записи памяти', e); }
}

/** По какой пост память точно про этот чат: STMB пишет это в сам чат. */
function memLimit() {
    try {
        const m = A.ctx().chatMetadata?.STMemoryBooks || {};
        const v = [m.highestMemoryProcessed, m.sceneEnd].map(Number).filter(Number.isFinite);
        return v.length ? Math.max(...v) : -1;
    } catch { return -1; }
}

/** Что при деле прямо сейчас — для списка вещей (things.js). Свайп: вещи смахнутого ответа — не «только что трогали». */
function sceneThings(type) {
    const chat = A.chatArr?.() || [], st = A.worldState?.() || {};
    let end = chat.length;
    if (/swipe|regenerate/.test(String(type || '')) && end && !chat[end - 1]?.is_user) end--;
    const last = new Map(), talk = [];
    let ask = '';
    for (let i = end - 1; i >= 0; i--) {
        const m = chat[i];
        for (const n of Object.keys(m?.horae_meta?.items || {})) { const p = plainName(n); if (!last.has(p)) last.set(p, end - i); }
        if (!m?.mes || m.is_system || m.extra?.type) continue;
        if (talk.length < 4) talk.push(innerProse(m.mes));
        if (!ask && m.is_user) ask = String(m.mes);
    }
    // надетое сюда не считаем: наряды и украшения модель видит в заметке Гардероба
    return { loc: st.scene?.location || '', here: A.hereNow?.() || [], same: (a, b) => A.sameName(a, b), ago: (n) => last.get(n) ?? Infinity, ask, talk: talk.join('\n'), names: [...(A.castNames?.(st) || []), ...Object.keys(st.npcs || {})] };
}

export function fitReady(data) {
    if (!data || data.dryRun || !Array.isArray(data.chat)) return;
    if (!pend) return;
    if (Date.now() - pend.at > 10 * 60e3) { pend = null; restore(); return; }
    try {
        const budget = held ? held.cur - (Number(held.o.openai_max_tokens) || 0) : 0;
        const c = S(), base = { items: pend.items, budget, est: estNow() };
        if (c.things) { try { const f = () => sceneThings(pend.type); base.things = A.unswiped ? A.unswiped(pend.type, f) : f(); } catch (e) { console.warn('[Life] вещи в запросе', e); } }
        // «само»: у Claude и GPT — до четырёх прошлых ответов, у лёгких моделей — до пяти, и на них не жалко больше
        const rep = fitCore(data.chat, fitOn() ? { ...base, covers, limit: memLimit(), size: c.tl, past: c.past, auto: heavy() ? 4 : 5, share: heavy() ? 0.4 : 0.6, clean: innerProse } : { ...base, tl: false });
        if (!rep) return;            // чужой запрос (картинка, разбор) — ждём свой
        pend = null;
        restore();
        last = { ...rep, mem: memAll ? [Math.min(memAll, covers.length), memAll] : null, at: Date.now() };
        console.info(`[Life] запрос: ${fitLine()}`);
        A.paintSoon?.();
    } catch (e) { console.warn('[Life] подгонка запроса', e); pend = null; restore(); }
}

// ───────────── вид ─────────────

const k = (n) => (n >= 1000 ? `${Math.round(n / 1000)}k` : String(n));
/** «прошлых ответов видно: 4 · летопись: 160 строк из 410 · записей памяти: 17 из 17 · вещей: 23 из 99 · всего ≈ 231k токенов» */
export function fitLine() {
    if (!last) return '';
    const out = [`прошлых ответов видно: ${last.seen}`];
    if (last.rows) out.push(`летопись: ${last.kept} ${A.plural(last.kept, 'строка', 'строки', 'строк')} из ${last.rows}`);
    if (last.mem) out.push(`записей памяти: ${last.mem[0]} из ${last.mem[1]}`);
    if (last.things) out.push(`вещей: ${last.things.left} из ${last.things.was}`);
    out.push(`всего ≈ ${k(last.now)} токенов${last.was !== last.now ? ` (было бы ${k(last.was)})` : ''}`);
    return out.join(' · ');
}
export function fitHtml() {
    const c = S();
    const on = c.mode !== 'off';
    const chip = (v, act, l) => `<button class="lf-chip${v ? ' on' : ''}" data-act="${act}">${l}</button>`;
    const seg = (act, cur, opt, cols = '') => `<div class="lf-seg"${cols ? ` style="grid-template-columns:${cols}"` : ''}>${opt.map(([v, l]) => `<button class="${cur === v ? 'on' : ''}" data-act="${act}" data-v="${v}">${l}</button>`).join('')}</div>`;
    const size = { short: 'Только свежие дни и то старое, что к месту.', more: 'Три последних дня, а из старых — что решили, пообещали и почему.', full: 'Каждая строка с первого дня: у Опуса это ещё тысяч пятьдесят токенов.' }[c.tl];
    const notes = [
        on && c.mem ? 'Память — записи STMB этого чата: доезжают все, даже когда лорбукам тесно.' : '',
        c.things ? 'Вещи — что под рукой, в этом доме и о чём речь; остальные вернутся, когда до них дойдёт сцена.' : '',
        on ? 'В самом Хорае всё на месте.' : 'Выключено: модель читает всю летопись Хорая сразу после твоего поста, прошлых ответов — сколько влезет.',
    ].filter(Boolean).join(' ');
    return `<div class="lf-pu-sub">Запрос к модели</div>
        <div class="lf-chips wrap">${chip(on, 'nu-fit', 'без повторов, с прошлыми ответами')}${chip(c.things, 'nu-things', 'вещи — только при деле')}${on ? chip(c.mem, 'nu-mem', 'память — вся') : ''}</div>
        ${on ? `<div class="lf-hint">Летопись Хорая</div>${seg('nu-tl', c.tl, [['short', 'коротко'], ['more', 'побольше'], ['full', 'вся']])}<div class="lf-hint">${size}</div>
        <div class="lf-hint">Сколько прошлых ответов видно</div>${seg('nu-past', c.past, [['auto', 'само'], [2, '2'], [3, '3'], [5, '5'], [0, 'как влезет']], '1.2fr .8fr .8fr .8fr 1.9fr')}${c.past === 'auto' ? '<div class="lf-hint">До четырёх у Claude и GPT, до пяти у остальных.</div>' : ''}` : ''}
        <div class="lf-hint">${notes}${last ? `<br>В прошлый раз: ${A.esc(fitLine())}.` : ''}</div>`;
}
export function fitClick(act, el) {
    const c = S();
    if (act === 'nu-fit') c.mode = c.mode === 'off' ? 'auto' : 'off';
    else if (act === 'nu-things') c.things = !c.things;
    else if (act === 'nu-mem') c.mem = !c.mem;
    else if (act === 'nu-tl') { if (['short', 'more', 'full'].includes(el.dataset.v)) c.tl = el.dataset.v; }
    else if (act === 'nu-past') { const v = el.dataset.v === 'auto' ? 'auto' : Number(el.dataset.v); if (PAST.includes(v)) c.past = v; }
    else return false;
    A.saveSettings(); A.render?.();
    return true;
}
export const fitLast = () => last;
/** Метка «лимит поднят» (для проверок): прочитать или поставить. */
export const fitHeld = (v) => { const c = S(); if (v !== undefined) c.held = v; return c.held ?? null; };
