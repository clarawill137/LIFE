// 🧵 Подгонка запроса (1.10, 22.12.2026) — чтобы модель видела пост и прошлые ответы, а не один сухой пересказ.
// Разобрала настоящий запрос её чата. У Claude русский текст весит почти вдвое больше, чем у Gemini, и из всей переписки в
// лимит влезал один прошлый ответ — манеру держать не по чему. Зато сразу после её поста стояла летопись Хорая со всех
// дней истории: 146 тысяч знаков сухих строк-пересказов, хотя старые дни уже лежат в записях памяти (STMB) того же запроса.
// Последнее, что модель читала перед ответом, — сводка, и отвечала она в том же тоне. Поэтому, когда запрос уже собран:
//  · летопись переезжает выше переписки; дни, которые покрыты записями памяти ЭТОГО запроса, из неё уходят — остаются
//    последние дни, всё непокрытое и старые строки, которые перекликаются с нынешней сценой;
//  · на освободившееся место возвращаются прошлые ответы (по умолчанию видно два) — чистой прозой, без вёрстки карточек;
//  · на время запроса поднимается лимит контекста — чтобы её пост и прошлый ответ влезли всегда.
// Итог не дороже прежнего: возвращаем не больше, чем убрали. Само — у Claude и (с 1.10.1) у GPT: с OpenRouter таверна считает его
// старым словарём gpt-3.5, русский и там весит почти как у Claude, и с книгой голосов из переписки оставался один прошлый ответ.
// Gemini не трогаем: у него влезает три-четыре, и летопись ему не мешает.
// Чистые функции (fitCore, splitTimeline, trimTimeline, estTok) гоняются в node.

import { innerProse, isClaude, isGpt } from './nutro.js';

let A = null;
let pend = null;      // посты этого хода, как их увидит модель (после глухих стен), — ждут готового запроса
let covers = [];      // какие посты покрыты записями памяти, попавшими в этот запрос: [[от, до], …]
let last = null;      // что сделано в прошлый раз — для чипа и Пульта
let held = null;      // прежний лимит контекста, пока поднят

const ROOM = 40000;       // на сколько поднимаем лимит на время запроса
const ROOM_MAX = 240000;  // выше этого не поднимаем: места и так хватает
const BEST = 12;          // сколько старых строк летописи оставить по перекличке с нынешней сценой

function S() {
    const s = A.settings();
    if (!s.fit || typeof s.fit !== 'object') s.fit = {};
    const c = s.fit;
    if (!['auto', 'off'].includes(c.mode)) c.mode = 'auto';
    if (![0, 2, 3, 5].includes(c.past)) c.past = 2;
    return c;
}
/** Кому подгоняем: тем, у кого русский текст в счёте таверны тяжёлый. */
const mineNow = () => { try { return !!A && A.settings().enabled !== false && (isClaude() || isGpt()); } catch { return false; } };
/** Во сколько раз счёт таверны у этой модели легче, чем у Claude (у GPT — словарь gpt-3.5: около 0,83 на её запросе). */
const weight = () => { try { return isClaude() ? 1 : 0.83; } catch { return 1; } };
export const fitOn = () => { try { return mineNow() && S().mode !== 'off'; } catch { return false; } };

export function initFit(api) {
    A = api;
    healLimit();
    const { eventSource, eventTypes: E } = A.ctx();
    if (!eventSource || !E?.CHAT_COMPLETION_PROMPT_READY) return;
    eventSource.on(E.CHAT_COMPLETION_PROMPT_READY, fitReady);
    // Хорай вставляет свой блок этим же событием — мы после него
    if (E.GENERATION_STARTED) eventSource.on(E.GENERATION_STARTED, (_t, _o, dry) => { if (!dry) { try { eventSource.makeLast?.(E.CHAT_COMPLETION_PROMPT_READY, fitReady); } catch { /* */ } } });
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
const textOf = (m) => (typeof m?.content === 'string' ? m.content : Array.isArray(m?.content) ? m.content.map(p => (typeof p === 'string' ? p : p?.text || '')).join('\n') : '');

/** Записи памяти книги этого чата → [[от, до], …] номеров постов. */
export function coversOf(list, book) {
    if (!book || !Array.isArray(list)) return [];
    return list.filter(e => e && e.world === book && Number.isInteger(Number(e.STMB_start)) && Number.isInteger(Number(e.STMB_end)) && e.STMB_start !== null && e.STMB_end !== null && Number(e.STMB_end) >= Number(e.STMB_start) && String(e.content || '').length > 300)
        .map(e => [Number(e.STMB_start), Number(e.STMB_end)]);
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

const ROW_HEAD = /^(\S{1,3}\s+#\d+\s+\d{4}\/\d{1,2}\/\d{1,2}(?:\s+\d{1,2}:\d{2})?(?:\([^)\n]*\))?\s*:\s*)([\s\S]*)$/;
/** Старый день, чья запись памяти в этот раз не поднялась: одна главная мысль строки вместо пересказа на полстраницы. */
export function shortRow(t, n = 170) {
    const m = ROW_HEAD.exec(String(t || ''));
    if (!m || m[2].length <= n + 20) return t;
    // «текст event:Important|… event:Key|…» — главное то, что помечено Key, потом Important, потом начало
    const parts = m[2].split(/\s*\bevent:/i);
    const pick = parts.slice(1).find(x => /^key\|/i.test(x)) || parts.slice(1).find(x => /^important\|/i.test(x)) || parts[0];
    const body = pick.replace(/^[a-zа-я]{2,14}\|/i, '').replace(/\s+/g, ' ').trim();
    if (body.length <= n) return m[1] + body;
    const s = body.slice(0, n);
    const k = Math.max(s.lastIndexOf('. '), s.lastIndexOf('; '), s.lastIndexOf(', '), s.lastIndexOf(' — '));
    return `${m[1]}${s.slice(0, k > n * 0.45 ? k : s.lastIndexOf(' ')).replace(/[\s,;:—–-]+$/, '')}…`;
}

/** Летопись без дней, которые уже есть в записях памяти этого запроса; старые дни, чья запись не поднялась, — короткой строкой.
 *  o: { covers, limit (по какой пост память точно этого чата), days, query } */
export function trimTimeline(rows, o = {}) {
    const lim = Number.isFinite(o.limit) ? o.limit : -1;
    const lastDay = rows.reduce((a, r) => Math.max(a, r.day), 0);
    const from = lastDay - Math.max(1, o.days || 3) + 1;
    const inMem = (n) => n <= lim && (o.covers || []).some(([a, b]) => n >= a && n <= b);
    const aged = rows.filter(r => r.day < from && r.n <= lim);
    if (aged.length < 5) return { rows, cut: [], kin: [], brief: 0 };
    const kin = new Set(pickKin(aged, o.query));
    const drop = new Set(aged.filter(r => !kin.has(r) && inMem(r.n)));
    let brief = 0;
    const left = rows.filter(r => !drop.has(r)).map(r => {
        if (kin.has(r) || r.day >= from || r.n > lim) return r;
        const t = shortRow(r.t);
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
 *   covers, limit, days, past (сколько прошлых ответов видно; 0 — не добавлять), clean (проза поста), tl (false — летопись
 *   не трогать), budget (прежний лимит промпта: выше него история не растёт — кроме того, что освободилось),
 *   k (во сколько раз счёт таверны у этой модели легче, чем у Claude: лимит и отчёт — в её токенах) }.
 * → отчёт или null, если это не тот запрос.
 */
export function fitCore(msgs, o = {}) {
    const items = o.items || [];
    const clean = o.clean || ((t) => t);
    const want = Number(o.past) || 0;
    const kf = Number(o.k) > 0 ? Number(o.k) : 1;
    const est = kf === 1 ? estTok : (t) => Math.round(estTok(t) * kf);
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
    const rep = { cut: 0, cutTok: 0, kin: 0, kept: 0, moved: false, cleaned: 0, added: 0, trimmed: 0, seen: 0, was: total0, now: 0 };
    const firstMsg = () => { let b = null, bi = Infinity; for (const m of at.values()) { const i = msgs.indexOf(m); if (i >= 0 && i < bi) { bi = i; b = m; } } return b; };
    let saved = 0;

    // ── летопись
    const newest = items.length ? items.slice(-4).map(x => clean(x.mes)).join('\n') : '';
    for (let i = 0; o.tl !== false && i < msgs.length; i++) {
        const m = msgs[i];
        if (!m || typeof m.content !== 'string' || [...at.values()].includes(m)) continue;
        const tl = splitTimeline(m.content);
        if (!tl || tl.rows.length < 12) continue;
        const r = trimTimeline(tl.rows, { covers: o.covers, limit: o.limit, days: o.days || 3, query: newest });
        const hint = r.cut.length || r.brief ? `(Более ранние дни — в записях памяти выше или коротко. Подробно — последние дни${r.kin.length ? ' и то старое, что перекликается с этой минутой' : ''}. Это сводка фактов, а не образец прозы.)` : '';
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
        rep.cut = r.cut.length; rep.kin = r.kin.length; rep.kept = r.rows.length;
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
        const p = pr(k), mes = String(items[k].mes || '');
        const j = m.content.indexOf(mes);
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
            if (k0 >= lastUser || (isAi(items[k0]) && ai.length <= Math.max(1, want))) break;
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
        const room = Math.max(16000, saved + 4000);
        const add = [];
        let spent = 0, seen = rep.seen;
        for (let k = ks[0] - 1; k >= 0; k--) {
            const x = items[k];
            if (x.sys || !String(x.mes || '').trim()) continue;
            if (seen >= want && isAi(x)) break;
            const t = isAi(x) ? pr(k) : String(x.mes);
            if (t.trim().length < 2) continue;
            const c = `${(isAi(x) ? nameAi : nameUser) ? `${x.name}: ` : ''}${t}`;
            const n = est(c);
            if (spent + n > room) break;
            spent += n;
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

/** Конец перехвата Life: запомнить посты этого хода и дать место. */
export function fitStash(chat, type) {
    restore();
    healLimit();
    pend = null;
    dropStale();
    if (!mineNow() || !Array.isArray(chat) || !A.hasChat?.()) return;
    // место — всегда, даже если подгонка выключена: с книгой голосов обязательная часть запроса почти равна старому лимиту,
    // и без запаса выпал бы сам её пост. Лишнюю историю fitCore потом отдаёт назад
    raise();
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

/** По какой пост память точно про этот чат: STMB пишет это в сам чат. */
function memLimit() {
    try {
        const m = A.ctx().chatMetadata?.STMemoryBooks || {};
        const v = [m.highestMemoryProcessed, m.sceneEnd].map(Number).filter(Number.isFinite);
        return v.length ? Math.max(...v) : -1;
    } catch { return -1; }
}

export function fitReady(data) {
    if (!data || data.dryRun || !Array.isArray(data.chat)) return;
    if (!pend) return;
    if (Date.now() - pend.at > 10 * 60e3) { pend = null; restore(); return; }
    try {
        const budget = held ? held.cur - (Number(held.o.openai_max_tokens) || 0) : 0;
        const k = weight();
        const rep = fitCore(data.chat, fitOn() ? { items: pend.items, budget, covers, limit: memLimit(), days: 3, past: S().past, clean: innerProse, k } : { items: pend.items, budget, tl: false, k });
        if (!rep) return;            // чужой запрос (картинка, разбор) — ждём свой
        pend = null;
        restore();
        last = { ...rep, at: Date.now() };
        console.info(`[Life] запрос: ${fitLine()}`);
        A.paintSoon?.();
    } catch (e) { console.warn('[Life] подгонка запроса', e); pend = null; restore(); }
}

// ───────────── вид ─────────────

const k = (n) => (n >= 1000 ? `${Math.round(n / 1000)}k` : String(n));
/** «видно прошлых ответов: 3 · летопись −61k повторов · всего ≈ 241k» */
export function fitLine() {
    if (!last) return '';
    const out = [`прошлых ответов видно: ${last.seen}`];
    if (last.cut) out.push(`летопись Хорая: −${k(last.cutTok)} повторов${last.kin ? `, ${last.kin} старых к месту` : ''}`);
    out.push(`всего ≈ ${k(last.now)} токенов${last.was !== last.now ? ` (было бы ${k(last.was)})` : ''}`);
    return out.join(' · ');
}
export function fitHtml() {
    const c = S();
    const on = c.mode !== 'off';
    const opt = [[0, 'как влезет'], [2, '2'], [3, '3'], [5, '5']];
    return `<div class="lf-pu-sub">Запрос для Claude и GPT</div>
        <div class="lf-chips wrap"><button class="lf-chip${on ? ' on' : ''}" data-act="nu-fit">без повторов, с прошлыми ответами</button></div>
        ${on ? `<div class="lf-hint">Сколько прошлых ответов видно</div><div class="lf-seg">${opt.map(([v, l]) => `<button class="${c.past === v ? 'on' : ''}" data-act="nu-past" data-v="${v}">${l}</button>`).join('')}</div>` : ''}
        <div class="lf-hint">${on ? 'Дни, которые уже есть в записях памяти, из летописи Хорая на время запроса уходят; вместо них — прошлые ответы, чтобы модель держала манеру. Gemini это не нужно: у него ответы влезают и так. Сам Хорай не меняется.' : 'Выключено: Claude читает всю летопись сразу после твоего поста, прошлых ответов — сколько влезет.'}${last ? `<br>В прошлый раз: ${A.esc(fitLine())}.` : ''}</div>`;
}
export function fitClick(act, el) {
    const c = S();
    if (act === 'nu-fit') { c.mode = c.mode === 'off' ? 'auto' : 'off'; } else if (act === 'nu-past') { const v = Number(el.dataset.v); if ([0, 2, 3, 5].includes(v)) c.past = v; } else return false;
    A.saveSettings(); A.render?.();
    return true;
}
export const fitLast = () => last;
/** Метка «лимит поднят» (для проверок): прочитать или поставить. */
export const fitHeld = (v) => { const c = S(); if (v !== undefined) c.held = v; return c.held ?? null; };
