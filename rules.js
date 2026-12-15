// Правила сцены. Свои правила «когда в сцене вот такое → играй вот так» (идея — «Автозаметки» для ST; код свой).
// Правила общие на все чаты: у каждого — кого касается и в каких эпохах живёт (ядро «Священный таймлайн»).
// Перед ответом дешёвая модель сверяет условия с твоим постом — тем же запросом, что «Не пропусти»
// (ни лишнего вызова, ни лишнего ожидания; выключено «Не пропусти» — спросит отдельно) — и называет повод.
// Модели уходит твой текст подсказки как есть и повод, в самом конце промпта. Свайп и реролл — без нового запроса.
// Под твоим постом — чипы сработавших правил (тап — не в этот раз). «Собрать из лорбука» — стартовый набор.
// Это не «Твои правила» из «Вкуса»: те про то, как писать всегда, эти — про ситуацию.
// 1.3.2: у правила может быть 🎲 шанс (исход решает код: кубик бросается раз на твой пост, свайп — тот же) и режим
// «всегда — без сверки» (уходит к каждому ответу, если выпал кубик). Сюда же переехали «🌐 Общее» Будуара и общие
// промпты Character Chemistry — соседи добавляют правила через мост (rulesAdd).

import { inEra, eraId, legacyOf, defaultEra, erasText } from './scope.js';
import { loreFor, cardText } from './lore.js';
import { userIndexFor, wholePost } from './reply.js';

let A = null;
export function initRules(api) { A = api; }

const esc = (v) => A.esc(v);
const str = (v) => (typeof v === 'string' ? v.trim() : '');
const NARR = /рассказчик|narrator|мастер|game ?master|(^|[^a-z])gm([^a-z]|$)|мнемозина/i;
const SKIP = ['quiet', 'impersonate', 'continue'];
const PRIO = [[3, 'важное'], [2, 'обычное'], [1, 'фон']];
const TITLE = '✦ Правила сцены';
const userName = () => A.canonName(A.ctx().name1) || A.ctx().name1 || 'игрок';
const U = () => A.shortName(userName());
const short = (n) => A.shortName(A.canonName(n) || n);
const prioOf = (r) => ([1, 2, 3].includes(Number(r?.prio)) ? Number(r.prio) : 2);
// 1.3.2 — 🎲 шанс правила (100 — без кубика) и «всегда — без сверки»
const CHANCES = [100, 75, 50, 33, 25, 10];
const chanceOf = (r) => { const n = Math.round(Number(r?.chance)); return Number.isFinite(n) && n >= 1 && n < 100 ? n : 100; };
const SRC = { lore: 'из лорбука', buduar: 'из Будуара', ccm: 'из Character Chemistry' };

function cfg() {
    const s = A.settings();
    if (!s.rules || typeof s.rules !== 'object') s.rules = {};
    const c = s.rules;
    if (c.on === undefined) c.on = true;
    if (![1, 2, 3, 4].includes(c.max)) c.max = 2;
    if (!Array.isArray(c.list)) c.list = [];
    return c;
}
export const rulesOn = () => !!A && A.settings().enabled !== false && cfg().on !== false;

function M() {
    const cm = A.chatMeta();
    if (!cm.rules || typeof cm.rules !== 'object') cm.rules = {};
    if (!cm.rules.hits || typeof cm.rules.hits !== 'object') cm.rules.hits = {};
    return cm.rules;
}

/** Условие правила: «когда срабатывает», а если пусто — сама подсказка. */
const condOf = (r) => str(r?.when) || str(r?.hint);
const nameOf = (r) => str(r?.name) || A.cut(condOf(r), 42);
/** Что сейчас сверяется: включённые правила с подсказкой, видимые в эпохе этого чата (кроме «всегда» — их не сверяют). */
function active() { return cfg().list.filter(r => r && !r.off && !r.always && str(r.hint) && inEra(r)).slice(0, 60); }
/** 1.3.2: правила «всегда — без сверки», видимые в этой эпохе. */
function alwaysList() { return cfg().list.filter(r => r && !r.off && r.always && str(r.hint) && inEra(r)).slice(0, 30); }

/**
 * 1.3.2 — кубик правила к её посту key: { n, ch, ok, force } или null (шанса нет — 100%, или ещё не бросали и make=false).
 * Бросок один на пост: свайп и реролл получают тот же исход. Её тап под постом — force (всё-таки да) или off (не в этот раз).
 */
function diceOf(key, make) {
    const m = M();
    if (!m.dice || typeof m.dice !== 'object' || Array.isArray(m.dice)) m.dice = {};
    let d = m.dice[key];
    if (!d && make) {
        d = m.dice[key] = { roll: {}, force: {}, off: {} };
        const keys = Object.keys(m.dice).sort((a, b) => parseInt(a) - parseInt(b));
        for (const k of keys.slice(0, Math.max(0, keys.length - 40))) delete m.dice[k];
    }
    if (d) for (const f of ['roll', 'force', 'off']) if (!d[f] || typeof d[f] !== 'object') d[f] = {};
    return d || null;
}
function rollOf(key, r, make = false) {
    const ch = chanceOf(r);
    if (ch >= 100 || !key) return null;
    const d = diceOf(key, make);
    if (!d) return null;
    if (d.roll[r.id] == null) {
        if (!make) return null;
        d.roll[r.id] = Math.floor(Math.random() * 100) + 1;
        A.saveMeta();
    }
    const n = Number(d.roll[r.id]);
    return { n, ch, ok: n <= ch || !!d.force[r.id], force: !!d.force[r.id] && n > ch };
}
const diceMark = (z) => (z ? `🎲 ${z.n}/${z.ch}${z.force ? ' — всё-таки да' : z.ok ? '' : ' — мимо'}` : '');
const sigOf = (act) => A.hash(act.map(r => `${r.id}:${condOf(r)}`).join('|'));
const keyOf = (i) => { const m = A.chatArr()[i]; return m ? `${i}:${A.hash(m.mes || '')}` : ''; };
const tail = (t, n) => { t = String(t ?? ''); return t.length > n ? `…${t.slice(t.length - n + 1).trimStart()}` : t; };

function lastUserIndex() {
    const chat = A.chatArr();
    for (let i = chat.length - 1; i >= 0; i--) { const m = chat[i]; if (m && m.is_user && !m.is_system) return i; }
    return -1;
}

function eraLabel() {
    try { const e = globalThis.SacredTimeline?.context?.()?.era; return str(e?.name) || str(e?.title) || str(e?.label) || String(e?.id || ''); } catch { return ''; }
}

// ───────────── сверка с постом ─────────────

const HOW = 'Отметь правила, для которых в ЭТОМ посте игрока (с учётом конца предыдущего поста) есть конкретный повод прямо сейчас — по смыслу, а не по совпадению слов. Похожая тема без самого повода не считается; сомневаешься — не бери. Пометки в /…/, ((…)), [OOC] поводом не считаются.';
const ITEM = '{"n":номер правила,"why":"что именно в посте стало поводом, 4–12 слов"}';
const SYS_JOIN = `\nЕщё rules. В конце дан список «Правила сцены»: у каждого номер и условие — когда оно к месту. ${HOW} Каждое — ${ITEM}; ничего не подошло — []. Поле rules добавь в тот же JSON: {"items":[…],"choice":null,"rules":[]}`;
const SYS_ALONE = `Ты помощник рассказчика в литературной ролевой на русском. Тебе дают пост игрока, для контекста конец предыдущего поста, и список «Правила сцены»: у каждого номер и условие — когда оно к месту.
${HOW}
Ответь только JSON: {"rules":[${ITEM}]}. Ничего не подошло — {"rules":[]}.`;

const listText = (act) => `Правила сцены:\n${act.map((r, k) => `${k + 1}) ${A.cut(condOf(r), 260)}`).join('\n')}`;
const tokensFor = (act) => 60 + 90 * Math.min(act.length, 4);

function postInput(u) {
    const chat = A.chatArr();
    const text = A.plainText(chat[u]?.mes || '').trim();
    let prev = '';
    for (let j = u - 1; j >= 0 && !prev; j--) if (chat[j] && !chat[j].is_system && !chat[j].is_user) prev = tail(A.plainText(chat[j].mes).trim(), 700);
    return [`Игрок пишет за: ${userName()}`, prev ? `Конец предыдущего поста:\n${prev}` : '', `Пост игрока:\n${wholePost(text)}`].filter(Boolean).join('\n\n');
}

const waiting = new Map(); // ключ поста → { p, at, joined }: сверка идёт (joined — общим запросом с «Не пропусти»)
let lastErr = '';

function claim(key, joined = false) {
    let done = () => {};
    const p = new Promise(r => { done = r; });
    waiting.set(key, { p, at: Date.now(), joined });
    return () => { if (waiting.get(key)?.p === p) waiting.delete(key); done(); };
}

/** Записать, что подошло к посту. raw — [{ n, why }] из ответа модели (n — номер в списке act). */
function store(key, sig, act, raw) {
    const m = M();
    const old = m.hits[key];
    const list = [];
    for (const x of Array.isArray(raw) ? raw : []) {
        const n = Number(x && typeof x === 'object' ? (x.n ?? x.id) : x);
        const r = Number.isInteger(n) ? act[n - 1] : null;
        if (!r || list.some(h => h.id === r.id)) continue;
        list.push({ id: r.id, why: str(x?.why).slice(0, 140) });
    }
    // счёт срабатываний — раз на пост: пересверка того же поста его не накручивает
    const counted = new Set(Array.isArray(old?.cnt) ? old.cnt : []);
    let touched = false;
    for (const h of list) {
        if (counted.has(h.id)) continue;
        counted.add(h.id);
        const r = cfg().list.find(x => x.id === h.id);
        if (r) { r.n = (Number(r.n) || 0) + 1; r.last = Date.now(); touched = true; }
    }
    m.hits[key] = { sig, list, off: old?.off && typeof old.off === 'object' ? old.off : {}, cnt: [...counted], at: Date.now() };
    // держать только последние 40 сверок
    const keys = Object.keys(m.hits).sort((a, b) => parseInt(a) - parseInt(b));
    for (const k of keys.slice(0, Math.max(0, keys.length - 40))) delete m.hits[k];
    lastErr = '';
    A.saveMeta();
    if (touched) A.saveSettings();
    A.paintSoon?.();
}

/**
 * «Не пропусти» собирает свой запрос по посту u — дописать в него правила. Возвращает { system, input, tokens, take(j) }
 * или null (правил нет, пост уже сверён, сверка уже идёт). take зовётся всегда: с разобранным JSON или с null.
 */
export function rulesJoin(u) {
    try {
        if (!rulesOn() || !A.hasChat()) return null;
        const act = active();
        const key = keyOf(u);
        if (!act.length || !key) return null;
        const sig = sigOf(act);
        if (M().hits[key]?.sig === sig || waiting.has(key)) return null;
        const release = claim(key, true);
        const cm = A.chatMeta();
        let taken = false;
        return {
            system: SYS_JOIN,
            input: listText(act),
            tokens: tokensFor(act),
            take: (j) => {
                if (taken) return;
                taken = true;
                // модель пропустила поле — не записываем: rulesReady спросит отдельно
                try { if (Array.isArray(j?.rules) && A.chatMeta() === cm) store(key, sig, act, j.rules); } catch (e) { console.warn('[Life] правила сцены', e); }
                release();
            },
        };
    } catch (e) { console.warn('[Life] правила сцены', e); return null; }
}

/** Отдельный запрос (когда «Не пропусти» выключено, пост у него уже разобран или он вернулся без правил). */
function ask(u, key, sig, act) {
    const release = claim(key);
    const p = waiting.get(key).p;
    const cm = A.chatMeta();
    (async () => {
        try {
            const out = await A.askModel([{ role: 'system', content: SYS_ALONE }, { role: 'user', content: `${postInput(u)}\n\n${listText(act)}` }], 400 + tokensFor(act));
            const j = A.extractJson(out);
            if (A.chatMeta() === cm) store(key, sig, act, Array.isArray(j?.rules) ? j.rules : []);
        } catch (e) { console.warn('[Life] правила сцены', e); lastErr = String(e?.message || e); }
        release();
    })();
    return p;
}

/** Начать сверку поста u, если ещё не сверен. Промис сверки или null (нечего сверять / уже сверен). */
export function rulesWarm(u, force = false) {
    if (!rulesOn() || !A.hasChat() || !(u >= 0)) return null;
    const m = A.chatArr()[u];
    if (!m?.is_user || m.is_system) return null;
    const act = active();
    const key = keyOf(u);
    if (!act.length || !key) return null;
    const sig = sigOf(act);
    if (waiting.has(key)) return waiting.get(key).p;
    if (!force && M().hits[key]?.sig === sig) return null;
    if (!A.plainText(m.mes || '').trim()) return null;
    return ask(u, key, sig, act);
}

/** Перед генерацией: дождаться сверки (не дольше, чем ждёт «Не пропусти»). */
export async function rulesReady(type) {
    if (!rulesOn() || !A.hasChat() || SKIP.includes(type)) return;
    const u = userIndexFor(type);
    if (u < 0) return;
    const key = keyOf(u);
    const had = waiting.get(key);
    const p = rulesWarm(u);
    if (!p) return;
    const wait = Math.max(0, Math.min(20, Number(A.settings().reply?.wait) || 8)) * 1000;
    const sleep = (ms) => new Promise(r => setTimeout(r, ms));
    // общий с «Не пропусти» запрос уже ждали в replyReady — добираем только остаток
    await Promise.race([p, sleep(had ? Math.max(1000, wait - (Date.now() - had.at)) : wait)]);
    // общий запрос вернулся без правил — один раз спросить отдельно
    if (had?.joined && !waiting.has(key)) { const p2 = rulesWarm(u); if (p2) await Promise.race([p2, sleep(wait)]); }
}

// ───────────── что уходит модели ─────────────

function speaker() {
    const S = str(A.ctx().name2);
    return S && !NARR.test(S) ? (A.canonName(S) || S) : '';
}

/**
 * Что подходит к её посту key: сработавшие по сверке + «всегда»; у каждого — кубик (z), если есть шанс.
 * make — бросить, кого ещё не бросали (перед ответом); без него — только показать.
 */
function candidates(key, make = false) {
    const c = cfg();
    const rec = M().hits[key] || null;
    const d = M().dice?.[key] || null;
    const out = [];
    for (const h of rec?.list || []) {
        const r = c.list.find(x => x.id === h.id);
        if (!r || r.always || out.some(x => x.r === r)) continue;
        out.push({ r, why: h.why, off: !!rec.off?.[r.id], z: rollOf(key, r, make && !rec.off?.[r.id] && !r.off) });
    }
    for (const r of alwaysList()) out.push({ r, why: '', always: true, off: !!d?.off?.[r.id], z: rollOf(key, r, make && !d?.off?.[r.id]) });
    return out;
}

/** Сработавшие правила для того, кто сейчас пишет: по приоритету, не больше max; кубик против — мимо. */
function pick(key, make = true) {
    const c = cfg();
    const S = speaker();
    return candidates(key, make)
        .filter(({ r, off, z }) => !off && !r.off && str(r.hint) && inEra(r) && (!str(r.who) || !S || A.sameName(r.who, S)) && (chanceOf(r) >= 100 || z?.ok))
        .sort((a, b) => prioOf(b.r) - prioOf(a.r) || c.list.indexOf(a.r) - c.list.indexOf(b.r))
        .slice(0, c.max);
}

/** Заметка в самый конец промпта: правила, для которых в посте игрока нашёлся повод, и «всегда», если выпал кубик. */
export function rulesPrompt(type) {
    if (!rulesOn() || !A.hasChat() || SKIP.includes(type)) return '';
    const u = userIndexFor(type);
    if (u < 0) return '';
    const key = keyOf(u);
    if (!M().hits[key]?.list?.length && !alwaysList().length) return '';
    const got = pick(key);
    if (!got.length) return '';
    const S = speaker();
    const macro = (t) => { try { return String(A.ctx().substituteParams?.(t) ?? t); } catch { return t; } };
    const rows = got.map(({ r, why }) => `• ${str(r.who) && !S ? `${short(r.who)}: ` : ''}${macro(str(r.hint))}${why ? ` (повод: ${why})` : ''}`);
    return `[Правила сцены — сейчас к месту${got.some(x => x.why) ? ` (в скобках — повод из поста ${U()})` : ''}. Сыграй это в ответе по-своему и в характере, не списком; сами правила не цитируй и не упоминай:\n${rows.join('\n')}]`;
}

// ───────────── чипы под постом игрока ─────────────

/** Чип под постом: что сработало, что снято, что решил кубик. */
function chipOf(key, x) {
    const { r, why, off, z } = x;
    const miss = !!z && !z.ok;
    const dim = off || r.off || miss;
    const title = off ? 'вернуть' : miss ? 'кубик против — тап: всё-таки да' : z?.force ? 'как решил кубик' : 'не в этот раз';
    const note = [x.always ? 'всегда' : '', why ? A.cut(why, 70) : '', diceMark(z)].filter(Boolean).join(' · ');
    return `<button class="lf-rules-i${dim ? ' off' : ''}${miss && !off ? ' miss' : ''}" data-act="rl-tog" data-key="${esc(key)}" data-id="${esc(r.id)}" title="${title}">${esc(nameOf(r))}${note ? ` <i>· ${esc(note)}</i>` : ''}</button>`;
}

export function paintRules(el, id) {
    const old = el.querySelector(':scope .lf-rules');
    const m = A.chatArr()[id];
    const key = keyOf(id);
    // «всегда» без кубика под каждым постом не показываю — только то, что сверка нашла, бросок и её «не в этот раз»
    const rows = rulesOn() && m?.is_user ? candidates(key).filter(x => !x.always || x.z || x.off) : [];
    if (!rows.length) { old?.remove(); return; }
    const html = `<div class="lf-rules lf-own">${A.icon('target')}${rows.map(x => chipOf(key, x)).join('')}</div>`;
    const sig = A.hash(html);
    if (old && old.dataset.sig === sig) return;
    old?.remove();
    const host = el.querySelector('.mes_block') || el;
    const tmp = document.createElement('div');
    tmp.innerHTML = html;
    const node = tmp.firstElementChild;
    node.dataset.sig = sig;
    const anchor = host.querySelector(':scope > .lf-reply') || host.querySelector(':scope > .mes_text');
    if (anchor) anchor.after(node); else host.append(node);
}

/** Что записал твой пост i: какие правила сработали (и что решил кубик). */
export function rulesRecs(i) {
    if (!rulesOn()) return [];
    const key = keyOf(i);
    return candidates(key).filter(x => !x.off && (!x.always || x.z) && (!x.z || x.z.ok)).map(x => ({
        id: `rl:${x.r.id}`, g: 'Правила сцены', icon: 'target', t: `${nameOf(x.r)}${x.why ? ` — ${x.why}` : ''}${x.z ? ` (${diceMark(x.z)})` : ''}`,
        del: () => {
            if (x.always) { const d = diceOf(key, true); d.off[x.r.id] = true; return; }
            const rec = M().hits[key];
            if (rec) { if (!rec.off || typeof rec.off !== 'object') rec.off = {}; rec.off[x.r.id] = true; }
        },
    }));
}

/**
 * 1.3.2 — для соседей (Будуар, перенос Character Chemistry): добавить правило.
 * x: { name, when, hint, who, prio 1–3, chance 1–100, always, off, src }. → id нового или '' (пусто или такое уже есть).
 */
export function rulesAdd(x) {
    if (!A) return '';
    const c = cfg();
    const hint = str(x?.hint).slice(0, 500);
    if (hint.length < 4) return '';
    const norm = (t) => A.norm(t).replace(/[^a-zа-я0-9 ]/gi, '');
    if (c.list.some(r => norm(r.hint) === norm(hint))) return '';
    const r = { id: `r${A.uid()}`, name: str(x?.name).slice(0, 60), when: str(x?.when).slice(0, 300), hint, prio: [1, 2, 3].includes(Number(x?.prio)) ? Number(x.prio) : 2, who: str(x?.who), src: str(x?.src).slice(0, 20) || 'ext', at: Date.now() };
    if (x?.always) r.always = true;
    const ch = chanceOf({ chance: x?.chance });
    if (ch < 100) r.chance = ch;
    if (x?.off) r.off = true;
    c.list.push(r);
    A.saveSettings();
    try { A.updatePrompt(); } catch { /* */ }
    return r.id;
}

// ───────────── из лорбука ─────────────

const SYS_LORE = (u) => `По записям лорбука и карточке персонажа литературной ролевой составь ПРАВИЛА СЦЕНЫ для него — пары «когда → как он себя ведёт». Их будут подсказывать модели, которая пишет за него, только в тот момент, когда в сцене случился повод.
when — конкретный повод, который видно по посту игрока: что делает, говорит или переживает ${u} либо что происходит вокруг («${u} плачет и отворачивается», «его благодарят или хвалят», «${u} рискует собой у него на глазах», «речь заходит о его прошлом»). Одна ситуация на правило, 6–20 слов.
hint — как он ведёт себя в этот момент: что делает, чего НЕ делает, как говорит; 1–2 предложения, 12–40 слов, конкретно и в его духе, без «может быть».
name — ярлык в 2–4 слова.
Бери только то, что есть в записях: реакции, защиты, манеру заботы и близости, поведение в ссоре, в опасности, при чужих. Не бери: черты без повода, микро-привычки и жесты, кодовые слова и травматические триггеры (их ведут отдельно), факты биографии. Ничего не выдумывай.
6–10 правил, самые характерные и про разные ситуации. Ответь только JSON: {"rules":[{"name":"…","when":"…","hint":"…"}]}`;

async function collect(who) {
    const lore = await loreFor(who, { max: 14000 });
    const card = cardText(who, 4000);
    if (!lore && !card) throw new Error('в лорбуках и карточке о нём ничего не нашлось');
    const input = [`Персонаж: ${A.canonName(who) || who}`, `Игрок пишет за: ${userName()}`, lore ? `Лорбук:\n${lore}` : '', card ? `Карточка:\n${card}` : ''].filter(Boolean).join('\n\n');
    const j = await A.askJson([{ role: 'system', content: SYS_LORE(U()) }, { role: 'user', content: input }], 1800, { check: (x) => Array.isArray(x?.rules), what: 'правила из лорбука' });
    const c = cfg();
    const norm = (t) => A.norm(t).replace(/[^a-zа-я0-9 ]/gi, '');
    const era = eraId();
    let n = 0;
    for (const x of j.rules.slice(0, 12)) {
        const when = str(x?.when).slice(0, 300);
        const hint = str(x?.hint).slice(0, 500);
        if (when.length < 8 || hint.length < 8 || c.list.some(r => norm(condOf(r)) === norm(when))) continue;
        c.list.push({ id: `r${A.uid()}`, name: str(x?.name).slice(0, 60), when, hint, prio: 2, who: A.canonName(who) || who, ...(era ? { eras: [era] } : {}), src: 'lore', at: Date.now() });
        n++;
    }
    A.saveSettings();
    return n;
}

// ───────────── вид ─────────────

function castList() {
    const me = A.ctx().name1;
    return (A.castNames?.() || []).filter(n => n && !A.sameName(n, me) && !NARR.test(n));
}

function editSheet(r) {
    const isNew = !r;
    const x = r || { name: '', when: '', hint: '', prio: 2, who: '' };
    const names = castList();
    if (str(x.who) && !names.some(n => A.sameName(n, x.who))) names.push(x.who);
    const era = eraId();
    const own = Array.isArray(x.eras) ? x.eras.filter(Boolean) : [];
    // старое правило без эпох — основной ролки (2024), «*» и новое без эпох — везде
    const eras = own.includes('*') ? [] : own.length ? own : (!isNew && legacyOf(x) && defaultEra() ? [defaultEra()] : []);
    const onlyHere = eras.length === 1 && eras[0] === era;
    const other = eras.length && !onlyHere;
    A.openSheet(`${A.icon('target')} ${isNew ? 'Новое правило' : 'Правило'}`, `
        <div class="lf-field"><label>Название</label><input type="text" data-in="rl-name" value="${esc(str(x.name))}" placeholder="коротко — для чипа под постом"></div>
        <div class="lf-field"><label>Когда срабатывает</label><textarea data-in="rl-when" rows="3" placeholder="${esc(U())} отшучивается, когда речь заходит о её самочувствии">${esc(str(x.when))}</textarea></div>
        <div class="lf-field"><label>Что подсказать модели</label><textarea data-in="rl-hint" rows="4" placeholder="Он не подыгрывает шутке и не давит вопросами: делает что-то заботливое руками и оставляет ей место договорить самой">${esc(str(x.hint))}</textarea></div>
        <div class="lf-field two">
            <div><label>Как срабатывает</label><select data-in="rl-mode"><option value="check" ${x.always ? '' : 'selected'}>по сверке</option><option value="always" ${x.always ? 'selected' : ''}>всегда</option></select></div>
            <div><label>🎲 Шанс</label><select data-in="rl-chance">${CHANCES.map(v => `<option value="${v}" ${chanceOf(x) === v ? 'selected' : ''}>${v === 100 ? '100% — без кубика' : `${v}%`}</option>`).join('')}${CHANCES.includes(chanceOf(x)) ? '' : `<option value="${chanceOf(x)}" selected>${chanceOf(x)}%</option>`}</select></div>
        </div>
        <div class="lf-field two">
            <div><label>Кого касается</label><select data-in="rl-who"><option value="">любого, кто отвечает</option>${names.map(n => `<option value="${esc(n)}" ${A.sameName(n, x.who) ? 'selected' : ''}>${esc(short(n))}</option>`).join('')}</select></div>
            <div><label>Приоритет</label><select data-in="rl-prio">${PRIO.map(([v, l]) => `<option value="${v}" ${prioOf(x) === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        </div>
        ${era ? `<div class="lf-field"><label>Эпоха</label><select data-in="rl-era">
            <option value="all" ${!eras.length ? 'selected' : ''}>везде</option>
            <option value="here" ${onlyHere ? 'selected' : ''}>только эта — ${esc(eraLabel())}</option>
            ${other ? `<option value="keep" selected>как было: ${esc(erasText(x) || eras.join(', '))}</option>` : ''}
        </select></div>` : ''}
        <button class="lf-btn primary full" data-act="rl-save" data-id="${esc(x.id || '')}">${A.icon('check')} Записать</button>
        <div class="lf-hint">«Когда» — ситуация своими словами, чем конкретнее, тем точнее отбор. Пусто — сверяться будет по самой подсказке. Подсказка уходит модели как есть. «Всегда» — к каждому ответу без сверки, «когда» не нужно. 🎲 — кубик бросает код раз на твой пост (свайп — тот же исход); под постом видно, что выпало, тап — всё-таки да.</div>`);
}

function loreSheet() {
    const names = castList();
    if (!names.length) { A.toast('info', 'В этом чате нет персонажей', TITLE, { timeOut: 2500 }); return; }
    A.openSheet(`${A.icon('book')} Правила из лорбука`, `
        <div class="lf-hint">Летописец прочитает лорбуки и карточку персонажа и предложит 6–10 правил про его реакции. Они сразу включены — лишнее убери ✕, остальное поправь тапом.${eraId() ? ` Привяжутся к этой эпохе — ${esc(eraLabel())}.` : ''}</div>
        <div class="lf-chips wrap">${names.map(n => `<button class="lf-chip" data-act="rl-lore-go" data-name="${esc(n)}">${esc(short(n))}</button>`).join('')}</div>`);
}

function ruleCard(r) {
    const away = !inEra(r);
    const meta = [
        str(r.who) ? short(r.who) : '',
        erasText(r) ? `эпоха: ${erasText(r)}` : '',
        SRC[r.src] || '',
        Number(r.n) ? `сработало ×${Number(r.n)}` : '',
        away ? 'не в этой эпохе' : '',
        !str(r.hint) ? 'нет подсказки — не работает' : '',
    ].filter(Boolean).join(' · ');
    const ch = chanceOf(r);
    return `<div class="lf-rule${r.off ? ' off' : ''}${away ? ' away' : ''}">
        <button class="lf-rule-main" data-act="rl-edit" data-id="${esc(r.id)}">
            <b>${esc(nameOf(r))}<i class="lf-rule-p">${'●'.repeat(prioOf(r))}</i>${ch < 100 ? `<i class="lf-rule-ch">🎲 ${ch}%</i>` : ''}</b>
            ${r.always ? '<span><em>всегда</em>к каждому ответу, без сверки</span>' : str(r.when) ? `<span><em>когда</em>${esc(A.cut(str(r.when), 180))}</span>` : ''}
            <span><em>→</em>${esc(A.cut(str(r.hint), 220))}</span>
            ${meta ? `<small>${esc(meta)}</small>` : ''}
        </button>
        <div class="lf-rule-side"><button data-act="rl-off" data-id="${esc(r.id)}">${r.off ? 'вкл' : 'выкл'}</button><button data-act="rl-del" data-id="${esc(r.id)}">✕</button></div>
    </div>`;
}

// 1.7: фильтр списка (её выбор из сверки с Character Chemistry: «все / включённые / выключенные», «удалить все»)
let filt = 'all';
const FILTERS = [['all', 'Все'], ['on', 'Включённые'], ['off', 'Выключенные']];
const byFilt = (r, f = filt) => f === 'all' || (f === 'on' ? !r.off : !!r.off);

/** Страница: Мир → Правила. */
export function rulesHtml() {
    const c = cfg();
    const act = active();
    const alw = alwaysList();
    const chat = A.hasChat();
    const u = chat ? lastUserIndex() : -1;
    const key = u >= 0 ? keyOf(u) : '';
    const rec = key ? M().hits[key] : null;
    const fired = key ? candidates(key).filter(x => !x.always || x.z || x.off) : [];
    const row = (x) => `<div class="lf-row${x.off || (x.z && !x.z.ok) ? ' off' : ''}">${A.icon('target')}<span><b>${esc(nameOf(x.r))}</b>${x.why ? ` — ${esc(x.why)}` : x.always ? ' — всегда' : ''}${x.z ? ` <i>${esc(diceMark(x.z))}</i>` : ''}${x.off ? ' <i>(снято)</i>' : ''}</span></div>`;
    const last = !chat || u < 0 ? ''
        : !rec && !fired.length ? `<div class="lf-hint">${act.length ? 'Твой последний пост ещё не сверялся.' : 'Сверять нечего: правил по ситуации нет.'}</div>`
            : fired.length ? `<div class="lf-list">${fired.map(row).join('')}</div>`
                : '<div class="lf-hint">К твоему последнему посту ни одно правило не подошло.</div>';
    const state = c.list.length ? [`сверяется сейчас: ${act.length} из ${c.list.length}`, alw.length ? `всегда: ${alw.length}` : ''].filter(Boolean).join(' · ') : 'пока ни одного';
    return `<div class="lf-rules-page">
        <div class="lf-hint">Свои правила «когда в сцене вот такое → играй вот так». Перед ответом Летописец сверяет их с твоим постом (тем же запросом, что «Не пропусти») и подошедшие отдаёт модели вместе с поводом — в самом конце промпта. Правило может быть «всегда — без сверки» и с 🎲 шансом: кубик бросает код. Правила общие на все чаты. «Твои правила» во «Вкусе» — про то, как писать всегда; эти — про ситуацию.</div>
        <button class="lf-row${c.on !== false ? ' on' : ''}" data-act="rl-on"><span><b>${c.on !== false ? '◉' : '○'} Правила сцены</b><small>${state}</small></span></button>
        <div class="lf-field"><label>Сколько правил за один ответ</label><div class="lf-chips wrap">${[1, 2, 3, 4].map(n => `<button class="lf-chip${c.max === n ? ' on' : ''}" data-act="rl-max" data-v="${n}">${n}</button>`).join('')}</div></div>
        ${A.sec('Правила', c.list.length ? String(c.list.length) : '')}
        ${c.list.length ? `<div class="lf-chips wrap lf-rules-filt">${FILTERS.map(([k, l]) => `<button class="lf-chip${filt === k ? ' on' : ''}" data-act="rl-filt" data-v="${k}">${l} <small>${c.list.filter(r => byFilt(r, k)).length}</small></button>`).join('')}</div>` : ''}
        ${c.list.length && !c.list.some(r => byFilt(r)) ? `<div class="lf-hint">${filt === 'on' ? 'Включённых нет.' : 'Выключенных нет.'}</div>` : ''}
        ${c.list.length ? c.list.filter(r => byFilt(r)).map(ruleCard).join('') : '<div class="lf-hint">Собери стартовый набор из психо-лорбука или впиши своё: «когда она врёт, что всё в порядке → он не разоблачает вслух, а…».</div>'}
        <div class="lf-actions"><button class="lf-btn" data-act="rl-new">${A.icon('plus')} Правило</button><button class="lf-btn" data-act="rl-lore">${A.icon('book')} Собрать из лорбука</button></div>
        ${c.list.length ? `<button class="lf-btn ghost full" data-act="rl-delall">${A.icon('trash')} Удалить все${filt !== 'all' ? ` (${FILTERS.find(f => f[0] === filt)[1].toLowerCase()})` : ''}</button>` : ''}
        ${Array.isArray(c.gone) && c.gone.length ? `<button class="lf-btn ghost full" data-act="rl-undel">${A.icon('undo')} Вернуть удалённые (${c.gone.length})</button>` : ''}
        ${chat && u >= 0 ? `${A.sec('Последняя сверка', rec || fired.length ? 'твой последний пост' : '')}${last}
        ${lastErr ? `<div class="lf-hint">Летописец не ответил: ${esc(lastErr)}</div>` : ''}
        ${act.length ? `<button class="lf-btn ghost full" data-act="rl-test">${A.icon('refresh')} Сверить последний пост сейчас</button>` : ''}` : ''}
    </div>`;
}

export async function rulesClick(act, el) {
    if (!act.startsWith('rl-')) return false;
    const c = cfg();
    const r = c.list.find(x => x.id === el.dataset.id) || null;
    const done = () => { A.saveSettings(); A.updatePrompt(); A.render?.(); A.paintSoon?.(); return true; };
    switch (act) {
        // чип под постом: не в этот раз / вернуть
        case 'rl-tog': {
            // 1.3.2: кубик против — тап «всё-таки да», ещё тап — как решил кубик; иначе — не в этот раз / вернуть
            const key = el.dataset.key;
            const id = el.dataset.id;
            if (!key || !id) return true;
            const z = r ? rollOf(key, r, false) : null;
            const d = M().dice?.[key];
            if (z && d && (!z.ok || z.force) && !(r.always ? d.off?.[id] : M().hits[key]?.off?.[id])) {
                if (d.force[id]) delete d.force[id]; else d.force[id] = true;
            } else if (r?.always) {
                const dd = diceOf(key, true);
                if (dd.off[id]) delete dd.off[id]; else dd.off[id] = true;
            } else {
                const rec = M().hits[key];
                if (!rec) return true;
                if (!rec.off || typeof rec.off !== 'object') rec.off = {};
                if (rec.off[id]) delete rec.off[id]; else rec.off[id] = true;
            }
            A.saveMeta();
            A.updatePrompt();
            A.paintSoon?.();
            return true;
        }
        case 'rl-on': c.on = c.on === false; return done();
        case 'rl-filt': filt = FILTERS.some(f => f[0] === el.dataset.v) ? el.dataset.v : 'all'; A.render?.(); return true;
        // «удалить все» (по фильтру) — с возвратом: удалённые лежат до следующего «удалить все»
        case 'rl-delall': {
            const gone = c.list.filter(x => byFilt(x));
            if (!gone.length || !confirm(`Удалить ${gone.length} ${filt === 'all' ? 'правил — все' : filt === 'on' ? 'включённых правил' : 'выключенных правил'}? Вернуть можно кнопкой «Вернуть удалённые».`)) return true;
            c.gone = gone;
            c.list = c.list.filter(x => !gone.includes(x));
            return done();
        }
        case 'rl-undel': {
            const back = Array.isArray(c.gone) ? c.gone.filter(x => x && !c.list.some(y => y.id === x.id)) : [];
            c.list.push(...back);
            delete c.gone;
            return done();
        }
        case 'rl-max': c.max = [1, 2, 3, 4].includes(Number(el.dataset.v)) ? Number(el.dataset.v) : 2; return done();
        case 'rl-off': if (r) r.off = !r.off; return done();
        case 'rl-del': {
            if (!r || !confirm(`Удалить правило «${nameOf(r)}»?`)) return true;
            c.list.splice(c.list.indexOf(r), 1);
            return done();
        }
        case 'rl-new': editSheet(null); return true;
        case 'rl-edit': if (r) editSheet(r); return true;
        case 'rl-save': {
            const box = el.closest('.lf-sheet') || document;
            const val = (k) => str(box.querySelector(`[data-in="${k}"]`)?.value);
            const when = val('rl-when').slice(0, 300);
            const hint = val('rl-hint').slice(0, 500);
            if (hint.length < 4) { A.toast('warning', 'Впиши, что подсказать модели', TITLE, { timeOut: 2200 }); return true; }
            const x = r || { id: `r${A.uid()}`, src: 'me', at: Date.now() };
            x.name = val('rl-name').slice(0, 60);
            x.when = when;
            x.hint = hint;
            x.who = val('rl-who');
            x.prio = [1, 2, 3].includes(Number(val('rl-prio'))) ? Number(val('rl-prio')) : 2;
            if (val('rl-mode') === 'always') x.always = true; else delete x.always;
            const ch = chanceOf({ chance: val('rl-chance') });
            if (ch < 100) x.chance = ch; else delete x.chance;
            const era = val('rl-era');
            if (era === 'all') x.eras = ['*'];
            else if (era === 'here' && eraId()) x.eras = [eraId()];
            if (!r) c.list.push(x);
            A.closeSheet();
            return done();
        }
        case 'rl-lore': loreSheet(); return true;
        case 'rl-lore-go': {
            const who = el.dataset.name;
            let n = -1;
            await A.withBusy(el, async () => {
                try { n = await collect(who); } catch (e) { A.toast('warning', esc(String(e?.message || e)), TITLE, { timeOut: 5000 }); }
            }, 'Читаю…');
            if (n < 0) return true;
            A.closeSheet();
            A.toast(n ? 'success' : 'info', n ? `Новых правил: ${n} — ${esc(short(who))}` : 'Новых правил не нашлось', TITLE, { timeOut: 2600 });
            return done();
        }
        case 'rl-test': {
            const u = A.hasChat() ? lastUserIndex() : -1;
            if (u < 0) { A.toast('info', 'В чате нет твоего поста', TITLE, { timeOut: 2200 }); return true; }
            if (!rulesOn()) { A.toast('info', 'Правила сцены выключены', TITLE, { timeOut: 2200 }); return true; }
            if (!active().length) { A.toast('info', 'Нет включённых правил для этой эпохи', TITLE, { timeOut: 2500 }); return true; }
            await A.withBusy(el, async () => { await rulesWarm(u, true); }, 'Сверяю…');
            A.updatePrompt();
            A.render?.();
            A.paintSoon?.();
            return true;
        }
    }
    return true;
}
