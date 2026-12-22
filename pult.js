// ◆ Пульт мастера (0.80) — один экран для всего, что меняет то, как пишет модель: Мир → Пульт, плитка «Пульт» в
// язычке. Сверху строка «сейчас в сцене», ниже ровно тот текст, что уйдёт модели, и «как держится» — оценки Летописца.
//  • Стиль: основа пресета GC («живой пост») всегда; сверху до двух надстроек (52 карточки: 42 автора по мотивам
//    Story Mode, 🎨 из пресета, «Без фильтра+», «Язык 40-х»), сила фон / заметно / ведёт, на всю сцену или на одного
//    персонажа (в группе — на его ход). Карточка: что это, ритм, 3–5 проверяемых приёмов, какое правило основы
//    заменяется, образец по-русски (pult-styles.js, pult-card.js).
//  • Проверка: Летописец после ответа ставит каждому приёму 0–2 (свой ключ в его же запросе). Просело — в следующий
//    ответ уходит не повтор инструкции, а разбор: какие приёмы пропали. Два промаха подряд — под постом «☆ образец»
//    (твой золотой пост в этом стиле) и «✎ в стиле» (новый свайп строго по карточке).
//  • Жанр (43, pult-genres.js): тема, тон, тропы, фаза из Сюжетки (или по ответам / вручную), «запоминающийся
//    элемент» как ружьё — подводки мимоходом, выстрел в своей фазе, можно повесить в Сюжетку.
//  • Тон — восемь ползунков (modes.js: режимы = ползунки на 70+), напряжение — цель/вид/«спокойно» поверх Драмы,
//    твисты «с кем», «Заказать сцену» из календаря, «куда ведём» (Сюжетка: темп, бит не раньше N, подзадачи,
//    бит-сюрприз), поведение персонажей, бросок d20, указания на 1/3/5 ходов, ИИ-мастер с замками, пресеты и
//    пресет эпохи по умолчанию. 0.98: заказов сцен — до четырёх на ответ (все сразу или очередью), у каждого
//    параметры (с кем, где, когда, объём, накал, оттенок, кто начинает, уточнение), своя сцена, магазин — 16 разделов.
//    0.99: параметры заказа — пять вкладок (тон · кто · где · подача · сюжет): 12 крутилок тона, персонажи по
//    отдельности (роль и поведение слегка / заметно / сильно), 🎲 — силу или исход решает кубик в момент ответа, наборы,
//    свои наборы, «наугад» (и «каждому заказу — наугад»). Поведение на сцену — 23 вместо 10, по группам, тоже с 🎲.
//    Пресет таверны не трогаем: строка стиля в ЗАМЕТКИ — только тумблером (выкл).
// Блок уходит модели в самый конец промпта (ключ режимов, глубина 0), первым в нём; порядок: стиль → жанр → тон → разовое.

import { postsText } from './reply.js';
import { STYLES, GROUPS, BASE, BASE_RULES, styleById } from './pult-styles.js';
import { lenText } from './len.js';
import { GENRES, PHASES, genreById } from './pult-genres.js';
import { TONES, toneById } from './pult-tones.js';
import { styleText, POWERS, powerWord, techLabel } from './pult-card.js';
import { toneGet, toneSet, toneAll, toneLeading, toneLine, MODE_ON, syncBody, armOnce, onceArmed, modesPrompt } from './modes.js';
import { dramaPult, dramaPultSet } from './drama.js';
import { arcPultInfo, arcPultSet, arcGunAdd } from './arcs.js';
import { twistsHtml } from './twists.js';
import { calSoon } from './cal.js';
import { goldList } from './taste.js';
import { storyYear, eraOf } from './era.js';
import { SHOP, shopText, shopAll, OO, ooShort, ordersText, OUT, outOf, LVL, lvlOfRoll, lvlNext, lvlMark, DIALS, BEH, BEH_G, ROLES, OG, OSETS,
    behPhrase, ooValid, ooMigrate, ooCount, ooApply, ooPlain, ooRandom, ooMerge } from './pult-shop.js';
import { d20, logAdd } from './luck.js';

let A = null;
/** Что в основе не трогать — с длиной из включённого пресета. */
const keepText = () => BASE.keep.replace('{длина}', lenText());

export function initPult(api) { A = api; }

const esc = (v) => A.esc(v);
const icon = (n, c) => A.icon(n, c);
const ctx = () => A.ctx();
const userName = () => A.canonName?.(ctx().name1) || ctx().name1 || 'игрок';
const U = () => A.shortName?.(userName()) || userName();
// 0.90: открытый раздел магазина сцен; 0.98: открыты ли параметры заказа; 0.99: вкладка параметров, раскрытый персонаж,
// «из Связей» — для параметров новых заказов (tab, pc, more), в листе заказа (stab, spc, smore) и в «Поведении» (gpc)
const shopUi = { sec: '', opts: false, tab: 'tone', pc: '', more: false, stab: 'tone', spc: '', smore: false, gpc: null };
const is40 = () => { try { return eraOf(storyYear()) === '40s'; } catch { return false; } };
const chat = () => A.chatArr();
const plural = (n, a, b, c) => (A.plural ? A.plural(n, a, b, c) : c);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const MAX = 2;   // надстроек на сцене
const MAX_ORD = 4;   // 0.98: заказов сцен, ещё не сыгранных

// 0.99: поведение (23, по группам), уровни и исходы d20 — в pult-shop.js (общие с заказом сцен)
export { BEH };

const DCS = [[8, 'легко'], [12, 'средне'], [16, 'трудно'], [20, 'почти невозможно']];
const dcWord = (dc) => (DCS.find(d => d[0] === dc) || [0, 'своя'])[1];

export const PRESETS = [
    { id: 'wedding', n: 'Свадьба — нежность', styles: [['austen', 'bg']], genre: 'wholesome_romance', tone: { tender: 80, humor: 30, life: 30 }, heat: { want: 'smolder', kind: 'romance' } },
    { id: 'hydra', n: 'Гидра — шпионаж', styles: [['ludlum', 'mid']], genre: 'spy_thriller', tone: { anxiety: 60, action: 30 }, heat: { want: 'burn', kind: 'dread' } },
    { id: 'front43', n: 'Фронт 1943', styles: [['lang40', 'lead'], ['cornwell', 'mid']], genre: 'historical_fiction', tone: { action: 40, life: 30, longing: 30, humor: 20 }, heat: { want: 'burn', kind: 'conflict' } },
    { id: 'noir', n: 'Расследование — нуар', styles: [['chandler', 'mid']], genre: 'noir_detective', tone: { anxiety: 40, longing: 30 }, heat: { want: 'smolder', kind: 'dread' } },
    { id: 'lab', n: 'Лаборатория', styles: [['stephenson', 'mid'], ['adams', 'bg']], genre: 'hard_sci_fi', tone: { humor: 50, life: 20 }, heat: { want: 'smolder', kind: '' } },
    { id: 'redroom', n: 'Красная комната — жуть', styles: [['king', 'mid']], genre: 'psychological_thriller', tone: { anxiety: 80, mystic: 30 }, heat: { want: 'blaze', kind: 'dread' } },
    { id: 'home', n: 'Бытовуха и ржака', styles: [['dovlatov', 'mid']], genre: 'slice_of_life', tone: { humor: 80, life: 60 }, heat: { want: 'smolder', kind: '' } },
    { id: 'mnemo', n: 'Мнемозина — космос', styles: [['lovecraft', 'mid'], ['pkdick', 'bg']], genre: 'isolation_survival_horror', tone: { anxiety: 80, mystic: 60 }, heat: { want: 'blaze', kind: 'dread' } },
];
const ERAS = [['40s', '1940-е'], ['hydra', '2013–2016'], ['now', 'остальные годы']];

function cfg() {
    const s = A.settings();
    if (!s.pult || typeof s.pult !== 'object') s.pult = {};
    const c = s.pult;
    if (c.on === undefined) c.on = true;
    if (c.check === undefined) c.check = true;
    if (c.notes === undefined) c.notes = false;
    if (!Array.isArray(c.presets)) c.presets = [];
    if (!Array.isArray(c.osets)) c.osets = [];   // 0.99: свои наборы параметров заказа
    if (!c.era || typeof c.era !== 'object') c.era = {};
    return c;
}
export const pultOn = () => !!A && A.settings().enabled !== false && cfg().on !== false;

function M() {
    const cm = A.chatMeta();
    if (!cm.pult || typeof cm.pult !== 'object') cm.pult = {};
    const p = cm.pult;
    if (!Array.isArray(p.styles)) p.styles = [];
    for (const k of ['lock', 'sent', 'marks', 'gold', 'beh']) if (!p[k] || typeof p[k] !== 'object' || Array.isArray(p[k])) p[k] = {};
    if (!Array.isArray(p.temp)) p.temp = [];
    // 0.98: заказы сцен — списком (до 0.98 был один p.order)
    if (!Array.isArray(p.orders)) p.orders = [];
    if (p.order) { if (p.order.text) p.orders.push({ id: oid(), kind: 'ext', title: String(p.order.title || ''), text: String(p.order.text), at: p.order.at ?? null, o: {}, note: '' }); delete p.order; }
    for (const o of p.orders) { if (!o.o || typeof o.o !== 'object') o.o = {}; if (!o.id) o.id = oid(); ooMigrate(o.o); }
    if (!p.oo || typeof p.oo !== 'object') p.oo = {};
    ooMigrate(p.oo);   // 0.99: «оттенок» → крутилка
    return p;
}
const oid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const save = () => { A.saveMeta(); A.updatePrompt(); };

// ───────────── кто, когда ─────────────

/** Какой ответ сейчас пишется (как в Драме). */
function targetOf(type) {
    const c = chat();
    const last = c[c.length - 1];
    return (type === 'swipe' || type === 'continue') && last && !last.is_user && !last.is_system ? c.length - 1 : c.length;
}
/** Ответов модели между from и to (оба не считаются). */
function aiBetween(from, to) {
    const c = chat();
    let n = 0;
    for (let i = Math.max(0, (Number.isFinite(from) ? from : -1) + 1); i < Math.min(to, c.length); i++) if (c[i] && !c[i].is_user && !c[i].is_system) n++;
    return n;
}
const userCount = () => chat().filter(m => m && m.is_user && !m.is_system).length;
/** В группе — чей сейчас ход ('' — не группа). */
function speakerNow() { const c = ctx(); return c.groupId ? A.canonName(String(c.name2 || '').trim()) : ''; }
/** Кто в сцене (без игрока): персонаж чата, участники группы, Horae. */
function cast() {
    const c = ctx();
    const me = userName();
    const out = [];
    const add = (n) => { n = A.canonName(String(n || '').trim()); if (n && !A.sameName(n, me) && !out.some(x => A.sameName(x, n))) out.push(n); };
    if (!c.groupId) add(c.name2);
    try { for (const n of A.groupMembers?.() || []) add(typeof n === 'string' ? n : n?.name); } catch { /* */ }
    try { for (const n of A.worldState()?.scene?.characters_present || []) add(n); } catch { /* */ }
    return out.slice(0, 10);
}

// ───────────── карточки на сцене ─────────────

function stylesLive() {
    const sp = speakerNow();
    return M().styles.map(x => ({ ...x, s: styleById(x.id) })).filter(x => x.s && (!x.who || !sp || A.sameName(x.who, sp)));
}
/** Карточка по ключу Летописца: id стиля или «t:ось». */
function cardByKey(k) {
    k = String(k || '');
    if (k.startsWith('t:')) { const t = toneById(k.slice(2)); return t ? { key: k, name: t.mn || t.n, tech: t.tech, tone: t } : null; }
    const s = styleById(k);
    return s ? { key: k, name: s.n, tech: s.tech, style: s } : null;
}
/** Что сейчас проверяется: надстройки «заметно»/«ведёт» и тон на 70+. */
function cardsLive() {
    const out = stylesLive().filter(x => x.power !== 'bg').map(x => cardByKey(x.id));
    for (const t of toneLeading()) out.push(cardByKey(`t:${t.id}`));
    return out.filter(Boolean);
}
/** Для соседей и золотых постов: id надстроек через запятую. */
export function pultTag() { return A?.hasChat?.() ? M().styles.map(x => x.id).join(',') : ''; }

// ───────────── оценки Летописца ─────────────

const avg = (a) => a.reduce((s, x) => s + x, 0) / Math.max(1, a.length);
const missed = (a) => Array.isArray(a) && a.length > 0 && (a.includes(0) || avg(a) < 1.25);
/** Последние n ответов до t, которые Летописец оценил. */
function markedBefore(t, n = 2) {
    const res = [];
    const c = chat();
    const mk = M().marks;
    for (let i = Math.min(t, c.length) - 1; i >= 0 && i >= t - 16 && res.length < n; i--) {
        const m = c[i];
        if (!m || m.is_user || m.is_system) continue;
        if (mk[i]) res.push({ i, mk: mk[i] });
    }
    return res;
}
/** Ключи, что просели и в ответе i, и в прошлом оценённом. */
function twiceAt(i) {
    const mk = M().marks[i];
    if (!mk) return [];
    const prev = markedBefore(i, 1)[0];
    const live = new Set(cardsLive().map(c => c.key));
    return Object.keys(mk).filter(k => live.has(k) && missed(mk[k]) && prev && missed(prev.mk[k]));
}
function feedback(t, cards) {
    const [p, q] = markedBefore(t, 2);
    if (!p) return { text: '', twice: [] };
    const parts = [];
    const twice = [];
    for (const c of cards) {
        const a = p.mk[c.key];
        if (!missed(a)) continue;
        const weak = c.tech.map(([, tx], k) => ({ k, tx, v: a[k] })).filter(x => x.v != null && x.v < 2).sort((x, y) => x.v - y.v).slice(0, 3);
        if (!weak.length) continue;
        parts.push(`«${c.name}» — ${weak.map(w => `${w.k + 1}) ${techLabel(w.tx)}: ${w.v === 0 ? 'нет' : 'местами'}`).join('; ')}`);
        if (q && missed(q.mk[c.key])) twice.push(c.key);
    }
    return { text: parts.length ? `Как держалось в прошлом ответе (проверил Летописец): ${parts.join('. ')}. В этом ответе верни именно это — по всему посту, а не одной фразой в конце.` : '', twice };
}
function goldFor(key) {
    const own = M().gold[key];
    if (own) return own;
    const g = goldList().find(x => String(x.style || '').split(',').includes(key) || (key.startsWith('t:') && x.tag && cardByKey(key)?.tone?.mode === x.tag));
    return g ? A.cut(g.text, 900) : '';
}
function goldText(key) {
    const t = goldFor(key);
    const c = cardByKey(key);
    return t && c ? `Твой ☆-пост — так манера «${c.name}» звучит в этой истории; слова не повторяй, держи ритм и приёмы:\n«${t}»` : '';
}

export function pultChron(i) {
    if (!pultOn() || !cfg().check || !A?.hasChat?.()) return null;
    const keys = M().sent[i]?.cards;
    const cards = keys ? keys.map(cardByKey).filter(Boolean) : cardsLive();
    if (!cards.length) return null;
    return {
        key: `"pult": {${cards.map(c => `"${c.key}": [${c.tech.map(() => 0).join(', ')}]`).join(', ')}}`,
        rule: `\n\npult — как держится манера, которую заказал игрок (Пульт мастера). Каждому приёму — оценка по тексту ЭТОГО поста: 0 — приёма нет, 1 — есть местами, 2 — держится по всему посту. Массив — по порядку приёмов. Честно по тексту, не по намерению.\n${cards.map(c => `"${c.key}" — ${c.name}: ${c.tech.map(([, tx], k) => `${k + 1}) ${tx.length <= 160 ? tx : `${techLabel(tx).replace(/…$/, '')}…`}`).join(' ')}`).join('\n')}`,
        tokens: 16 + cards.length * 16,
    };
}
export function pultAfterPost(i, j) {
    const r = j?.pult;
    if (!r || typeof r !== 'object' || Array.isArray(r)) return;
    const out = {};
    for (const [k, v] of Object.entries(r)) {
        if (!Array.isArray(v) || !cardByKey(k)) continue;
        out[k] = v.slice(0, 6).map(x => clamp(Math.round(Number(x) || 0), 0, 2));
    }
    if (!Object.keys(out).length) return;
    const p = M();
    p.marks[i] = out;
    const ks = Object.keys(p.marks).map(Number).sort((a, b) => a - b);
    for (const k of ks.slice(0, Math.max(0, ks.length - 40))) delete p.marks[k];
    A.saveMeta();
    try { A.paintSoon?.(); } catch { /* */ }
}

// ───────────── текст для модели ─────────────

function genreNow() { const g = M().genre; return g && genreById(g.id) ? g : null; }
function phaseOf(g, t = chat().length) {
    const k0 = PHASES.findIndex(p => p[0] === g.phase);
    if (k0 >= 0) return { k: k0, src: 'вручную' };
    const a = arcPultInfo();
    if (a && a.total) { const q = a.done / a.total; return { k: q < 1 / 3 ? 0 : q < 2 / 3 ? 1 : 2, src: `по Сюжетке ${a.hid ? '(сюрприз)' : `«${a.title}»`}: ${a.done} из ${a.total}` }; }
    const n = aiBetween(g.at, t);
    const L = g.len || 24;
    return { k: n < L / 3 ? 0 : n < (2 * L) / 3 ? 1 : 2, src: `ответ ${n + 1} из ~${L}` };
}
function genreText(g, t) {
    const G = genreById(g.id);
    const ph = phaseOf(g, t);
    const lines = [`◆ Жанр сцены «${G.n}» — фаза «${PHASES[ph.k][1].toLowerCase()}» (${ph.src}). Тема: ${G.hook} Тон жанра: ${G.tone}. Тропы под рукой, не все сразу: ${G.tropes}.`, `В этой фазе: ${G.ph[ph.k]}`];
    if (g.el !== false && !g.gun) {
        const E = G.el;
        const n = aiBetween(g.at, t);
        if (ph.k < E.at) { if (n % 3 === 0) lines.push(`Ружьё жанра «${E.n}» пока не стреляет. Мимоходом, одной фразой, без нажима и только если к месту — подводка: ${E.hooks[Math.floor(n / 3) % E.hooks.length]}.`); }
        else lines.push(`Ружьё жанра «${E.n}»: ${E.d} Эта фаза — для него: не форсируй, но когда сцена готова — пусть выстрелит.`);
    }
    return lines.join('\n');
}
/** Поведение на сцену. 0.99: 🎲 — силу решает кубик заново к каждому ответу t (свайп и «продолжить» — та же). */
function behText(t, consume = false) {
    const p = M();
    const lines = [];
    const dice = Object.values(p.beh).some(m => Object.values(m || {}).includes(4));
    if (dice && consume && p.behR?.t !== t) p.behR = { t, m: {} };
    const R = p.behR?.t === t ? p.behR.m : {};
    let rolled = false;
    for (const [who, map] of Object.entries(p.beh)) {
        const got = {};
        for (const [id, l] of Object.entries(map || {})) {
            if (l !== 4) continue;
            const key = `${who}|${id}`;
            if (R[key] == null && consume && p.behR) {
                const r = d20();
                R[key] = lvlOfRoll(r);
                rolled = true;
                try { logAdd(t, 'поведение', `${A.shortName?.(who) || who} — ${BEH.find(b => b[0] === id)?.[1] || id}: ${r} — ${LVL[R[key]]}`); } catch { /* */ }
            }
            if (R[key]) got[id] = R[key];
        }
        const line = behPhrase(map, got);
        if (line) lines.push(`${who} — ${line}`);
    }
    if (rolled || (dice && consume)) A.saveMeta();
    return lines.length ? `Поведение на эту сцену — держать, показывать делом и мыслями, не объявлять: ${lines.join('. ')}.` : '';
}
function tempLeft(x, uc = userCount()) { return x.turns > 0 ? x.turns - (x.u0 == null ? 0 : uc - x.u0) : Infinity; }
function tempText(consume) {
    const p = M();
    const uc = userCount();
    const n0 = p.temp.length;
    p.temp = p.temp.filter(x => tempLeft(x, uc) > 0);
    if (!p.temp.length) { if (n0 && consume) A.saveMeta(); return ''; }
    if (consume) { for (const x of p.temp) if (x.u0 == null) x.u0 = uc; A.saveMeta(); }
    return `Указания ${U()} на ходы — держать, не объявляя: ${p.temp.map(x => { const l = tempLeft(x, uc); return `«${x.text}»${Number.isFinite(l) ? ` (ещё ${l} ${plural(l, 'ход', 'хода', 'ходов')})` : ' (пока не снимет)'}`; }).join('; ')}.`;
}

/** Эра чата: у неё может быть свой пресет — встаёт сам в чате, где пульт ещё не трогали. */
function eraKey() { try { return eraOf(storyYear()) || 'now'; } catch { return 'now'; } }
function initEra(p) {
    if (p.init) return;
    p.init = 1;
    const pid = cfg().era[eraKey()];
    const pr = pid ? presetById(pid) : null;
    if (pr && !p.styles.length && !p.genre) applyPreset(pr, true);
    A.saveMeta();
}

/** Голова блока: стиль, жанр, поведение, указания, разбор просадки. Первым в ключе режимов. */
export function pultPrompt(type, consume = false) {
    if (!pultOn() || !A?.hasChat?.() || type === 'quiet' || type === 'impersonate') return '';
    const p = M();
    initEra(p);
    const t = targetOf(type);
    const st = stylesLive();
    const g = genreNow();
    const blocks = st.map(x => styleText(x.s, { power: x.power, who: x.who }));
    if (g) blocks.push(genreText(g, t));
    const beh = behText(t, consume);
    if (beh) blocks.push(beh);
    const temp = tempText(consume);
    if (temp) blocks.push(temp);
    const cards = cardsLive();
    const fb = cfg().check ? feedback(t, cards) : { text: '', twice: [] };
    if (fb.text) blocks.push(fb.text);
    for (const key of fb.twice) { const gt = goldText(key); if (gt) blocks.push(gt); }
    if (cfg().notes && st.length) blocks.push(`В ЗАМЕТКАХ автора — отдельной строкой перед «Не отпустило»: «Стиль: ${st.map(x => `${x.s.n} — ${x.s.short}`).join('; ')}», и пиши ответ по этой строке.`);
    if (consume) {
        p.sent[t] = { cards: cards.map(c => c.key), at: Date.now() };
        const ks = Object.keys(p.sent).map(Number).sort((a, b) => a - b);
        for (const k of ks.slice(0, Math.max(0, ks.length - 30))) delete p.sent[k];
        A.saveMeta();
    }
    if (!blocks.length) return '';
    return `[Пульт мастера — задала ${U()}; держится всю сцену, и на свайпе тоже. Основа пресета («живой пост») остаётся: ${keepText()}. Надстройка меняет только то, что в её карточке; где пульт и основа спорят, на эту сцену прав пульт. Порядок важности: стиль → жанр → тон → разовое.\n${blocks.join('\n')}]`;
}

/** Разовое: бросок d20, заказ сцены, «✎ в стиле». Идёт после тона. */
/** 1.10 — для «Нутра»: что заказано на этот ответ и какие указания в силе, одними названиями (сюрприз не называю). */
export function pultAsk(type) {
    if (!pultOn() || !A?.hasChat?.() || ['quiet', 'impersonate', 'continue'].includes(type)) return { orders: [], temp: [] };
    const name = (o) => (o.hid ? 'сюрприз' : A.cut(String(o.title || '').replace(/^[^\p{L}\d«]+/u, '').trim() || 'своя сцена', 60));
    let orders = [];
    try { orders = ordersFor(targetOf(type), false).map(name); } catch { /* */ }
    const uc = userCount();
    return { orders, temp: M().temp.filter(x => tempLeft(x, uc) > 0).map(x => A.cut(x.text, 90)) };
}

export function pultOnce(type, consume = false, mask = false) {
    if (!pultOn() || !A?.hasChat?.() || type === 'quiet' || type === 'impersonate' || type === 'continue') return '';
    const p = M();
    const t = targetOf(type);
    const out = [];
    for (const k of ['roll']) {
        const x = p[k];
        if (!x) continue;
        // сыграно в ответе x.at: свайп/реген того же ответа — повторить; после нового поста игрока — снять
        if (x.at != null && t > x.at + 1) { if (consume) { p[k] = null; A.saveMeta(); } continue; }
        if (x.at != null && t !== x.at) continue;
        if (consume && x.at == null) { x.at = t; A.saveMeta(); }
        if (k === 'roll') { const o = OUT[x.out]; out.push(`[Бросок d20 — заказала ${U()}: ${U()} пробует «${x.what}». Сложность ${x.dc} (${dcWord(x.dc)}), выпало ${x.r} — ${o[0]}: ${o[1]}. Сыграй ровно этот исход в этом ответе: что именно и как — реши из сцены, результат не меняй, за ${U()} не решай и не говори.]`); }
        else out.push(x.text);
    }
    // 0.98: заказы сцен — все сразу или очередью; mask — для «Что уйдёт модели», сюрпризы не показывать
    const ord = ordersFor(t, consume);
    if (ord.length) {
        const shown = mask ? ord.map(o => (o.hid && o.at == null ? { ...o, kind: 'shop', title: '🙈 сюрприз', body: 'что выпало — узнаешь в ответе', o: {}, note: '' }
            : o.ohid && o.at == null ? { ...o, xmask: true } : o)) : ord;
        out.push(ordersText(shown, U(), !!p.oseq && p.omode !== 'queue', { cast: cast() }));
    }
    const sx = p.strict;
    if (sx) {
        const c = cardByKey(sx.key);
        if (!c || sx.used || t > sx.at + 1) { if (consume) { p.strict = null; A.saveMeta(); } }
        else if (type === 'swipe' && t === sx.at) {
            out.push(`[✎ Этот вариант — строго в манере «${c.name}»: прошлый держал её слабо. Тот же ход сцены — те же события и смысл реплик, — но каждый приём карточки виден по всему посту:\n${c.tech.map(([, tx], k) => `${k + 1}) ${tx}`).join('\n')}]`);
            if (consume) { sx.used = true; A.saveMeta(); }
        }
    }
    return out.join('\n');
}

/** 0.98: какие заказы идут в ответ t. Сыгранные (at) повторяются на свайпе этого ответа; после нового поста игрока —
 *  снимаются. Очередь — по одному, первый несыгранный. consume — отметить at и снять отыгранное. */
function ordersFor(t, consume) {
    const p = M();
    let changed = false;
    const gone = (o) => o.at != null && t > o.at + 1;
    if (consume && p.orders.some(gone)) { p.orders = p.orders.filter(o => !gone(o)); changed = true; }
    const live = p.orders.filter(o => !gone(o));
    const here = live.filter(o => o.at === t);
    const list = p.omode === 'queue' ? (here.length ? here : live.filter(o => o.at == null).slice(0, 1)) : live.filter(o => o.at == null || o.at === t);
    if (consume) for (const o of list) { if (o.at == null) { o.at = t; changed = true; } if (orderDice(o, t)) changed = true; }
    if (changed) A.saveMeta();
    return list;
}
/** 0.99: кубик заказа — исход (odds 🎲) и 🎲 у крутилок и поведения. Бросок держится за заказом: свайп — тот же. */
function orderDice(o, t) {
    const q = o.o || {};
    const name = A.cut(String(o.title || '').replace(/^\p{Extended_Pictographic}\uFE0F?\s*/u, ''), 40) || 'сцена';
    const log = (x) => { try { logAdd(t, 'заказ', `«${name}» · ${x}`); } catch { /* */ } };
    let ch = false;
    if (q.odds === 'dice' && !o.roll) { const r = d20(); o.roll = { r, out: outOf(r) }; ch = true; log(`исход: ${r} — ${OUT[o.roll.out][0]}`); }
    const need = [];
    for (const [k, l] of Object.entries(q.d || {})) if (l === 4) need.push([k, DIALS.find(x => x[0] === k)?.[2] || k]);
    for (const [w, map] of Object.entries(q.beh || {})) for (const [id, l] of Object.entries(map || {})) if (l === 4) need.push([`b:${w}:${id}`, `${A.shortName?.(w) || w} — ${BEH.find(b => b[0] === id)?.[1] || id}`]);
    for (const [key, label] of need) {
        if (!o.dr || typeof o.dr !== 'object') o.dr = {};
        if (o.dr[key]) continue;
        const r = d20();
        o.dr[key] = lvlOfRoll(r);
        ch = true;
        log(`${label}: ${r} — ${LVL[o.dr[key]]}`);
    }
    return ch;
}
/** Ответ на заказ уже есть (тогда кубик заказа можно показывать). */
function orderSeen(o) { if (o.at == null) return false; const m = chat()[o.at]; return !!m && !m.is_user && !m.is_system; }
/** Что выпало заказу — строкой для экрана. */
function orderGot(o) {
    const bits = [];
    if (o.roll && OUT[o.roll.out]) bits.push(`исход ${o.roll.r} — ${OUT[o.roll.out][0]}`);
    for (const [k, v] of Object.entries(o.dr || {})) {
        if (k.startsWith('b:')) { const [, w, id] = k.match(/^b:(.*):([^:]+)$/) || []; const b = BEH.find(x => x[0] === id); if (w && b) bits.push(`${A.shortName?.(w) || w}: ${b[1]} — ${LVL[v]}`); }
        else { const d = DIALS.find(x => x[0] === k); if (d) bits.push(`${d[1]} ${d[2]} — ${LVL[v]}`); }
    }
    return bits.length ? `🎲 Выпало: ${bits.join(' · ')}` : '';
}
const pending = () => M().orders.filter(o => o.at == null);
/** Добавить заказ; сверх MAX_ORD — нет (кроме соседей: звонок важнее). */
function orderAdd(o, force = false) {
    const p = M();
    if (!force && pending().length >= MAX_ORD) { A.toast?.('info', `Больше ${MAX_ORD} заказов на ответ не беру — убери один или включи «очередью»`, '🎬 Заказ сцен', { timeOut: 3200 }); return null; }
    const src = o.o || {};
    const { hid: _h, rnd, ...own } = JSON.parse(JSON.stringify(src));
    // 0.99: «каждому заказу — наугад» — случайное под заданным руками; с 🙈 — сюрпризом до ответа
    const params = rnd ? ooMerge(ooRandom(), own) : own;
    const x = { id: oid(), kind: o.kind || 'shop', title: String(o.title || ''), body: String(o.body || ''), text: o.text ? String(o.text) : undefined, at: null, o: params, note: String(o.note || ''), hid: !!o.hid, ohid: !!(rnd && src.hid) };
    p.orders.push(x);
    return x;
}

/** 0.96: заказ сцены от соседей (📞 звонок со страницы героя и из полосы над чатом). 0.98 — в список заказов. */
export function pultOrderSet(title, text) {
    if (!A?.hasChat?.() || !text) return false;
    orderAdd({ kind: 'ext', title, text }, true);
    save();
    return true;
}

/** Для соседей (Реплики, язычок): что держит пульт. */
/**
 * 1.3.2 — для соседей (Будуар): «Поведение на сцену» одного персонажа — { id: уровень 1–3 }.
 * 🎲 — уровень, который выпал к этому ответу, а пока не бросали — 4. Ничего не создаёт и не пишет.
 */
export function pultBehOf(who) {
    try {
        if (!A?.hasChat?.() || !pultOn()) return {};
        const p = A.chatMeta()?.pult;
        const beh = p?.beh && typeof p.beh === 'object' && !Array.isArray(p.beh) ? p.beh : {};
        const k = Object.keys(beh).find(n => A.sameName(n, who));
        const map = k ? beh[k] : null;
        if (!map || typeof map !== 'object') return {};
        const R = p.behR?.m && typeof p.behR.m === 'object' ? p.behR.m : {};
        const out = {};
        for (const [id, l] of Object.entries(map)) {
            const v = Number(l);
            if (!(v > 0) || v > 4 || !BEH.some(b => b[0] === id)) continue;
            out[id] = v === 4 ? (Number(R[`${k}|${id}`]) || 4) : v;
        }
        return out;
    } catch { return {}; }
}

export function pultBrief() {
    if (!A?.hasChat?.()) return null;
    const p = M();
    const g = genreNow();
    return {
        styles: p.styles.map(x => { const s = styleById(x.id); return s ? { id: s.id, name: s.n, tag: s.tag, short: s.short, power: x.power, who: x.who } : null; }).filter(Boolean),
        genre: g ? { id: g.id, name: genreById(g.id).n, phase: PHASES[phaseOf(g).k][1] } : null,
        tone: toneLine(),
    };
}

// ───────────── действия ─────────────

function presetById(id) { return PRESETS.find(x => x.id === id) || cfg().presets.find(x => x.id === id) || null; }
function applyPreset(pr, quiet = false) {
    const p = M();
    p.styles = (pr.styles || []).map(([id, power, who]) => ({ id, power: power || 'mid', who: who || '' })).filter(x => styleById(x.id)).slice(0, MAX);
    p.genre = pr.genre && genreById(pr.genre) ? { id: pr.genre, phase: '', at: A.lastAiIndex(), len: 24 } : null;
    for (const t of TONES) toneSet(t.id, pr.tone?.[t.id] || 0, true);
    if (pr.heat) { dramaPultSet('want', pr.heat.want || '', true); dramaPultSet('kind', pr.heat.kind || '', true); }
    p.preset = pr.id;
    A.saveMeta();
    try { syncBody(); } catch { /* */ }
    if (!quiet) A.updatePrompt();
}
function snapshot(n) {
    const p = M();
    const d = dramaPult();
    const tone = {};
    for (const t of TONES) { const v = toneGet(t.id); if (v) tone[t.id] = v; }
    return { id: `c${Date.now().toString(36)}`, n: String(n || 'Мой пресет').slice(0, 40), styles: p.styles.map(x => [x.id, x.power, x.who]), genre: p.genre?.id || '', tone, heat: d?.own || d?.kind ? { want: d.own ? d.want : '', kind: d.kind } : null };
}
function rollNow(what, dc) {
    const r = 1 + Math.floor(Math.random() * 20);
    const out = outOf(r, dc);
    M().roll = { what: String(what || '').trim().slice(0, 200), dc, r, out, at: null };
    save();
    return M().roll;
}
function swipeLast(id) {
    const el = document.querySelector(`#chat .mes[mesid="${id}"] .swipe_right`) || document.querySelector('#chat .mes.last_mes .swipe_right');
    if (el) { el.click(); return true; }
    return false;
}

// ───────────── ИИ-мастер ─────────────

const MASTER_SYS = () => `Ты мастер сцены длинной литературной ролевой истории на русском (God Complex, MCU AU). У игрока есть Пульт мастера: надстройки стиля поверх основы пресета, жанр сцены, тон (ползунки 0–100), напряжение, поведение персонажей, указания на ходы. Предложи правки пульта под текущую сцену или под просьбу игрока — только то, что правда поможет сцене; блок, который и так хорош, — null. Надстроек стиля не больше двух. Блоки под замком не трогай вообще (null).
Стили (id — имя · суть): ${STYLES.map(s => `${s.id} — ${s.n} · ${s.tag}`).join('; ')}.
Жанры (id — имя): ${GENRES.map(g => `${g.id} — ${g.n}`).join('; ')}.
Тон — оси 0–100 (70+ — ведёт сцену): ${TONES.map(t => `${t.id} (${t.n.toLowerCase()})`).join(', ')}.
Напряжение: want — smolder (тлеет) | burn (горит) | blaze (пожар); kind — romance | conflict | dread.
Поведение: ${BEH.map(b => `${b[0]} (${b[1]})`).join(', ')}; lvl 1–3.
Ответь только JSON: {"style":[{"id":"…","power":"bg|mid|lead","who":""}] или null,"genre":{"id":"…"} или null,"tone":{"ось":0} или null,"heat":{"want":"…","kind":"…"} или null,"beh":[{"who":"имя","id":"…","lvl":2}] или null,"temp":[{"text":"указание 5–15 слов","turns":3}] или null,"why":"2–3 предложения по-русски, почему так"}`;

const styleLine = (list) => (list.length ? list.map(x => { const s = styleById(x.id); return s ? `${s.n} (${powerWord(x.power)}${x.who ? `, ${x.who}` : ''})` : ''; }).filter(Boolean).join(' + ') : '—');
const toneMapLine = (map) => TONES.filter(t => map[t.id] > 0).map(t => `${t.n.toLowerCase()} ${map[t.id]}`).join(' · ') || 'всё в ноль';
function stateLine() {
    const p = M();
    const d = dramaPult();
    const g = genreNow();
    return [`Стиль: основа GC${p.styles.length ? ` + ${styleLine(p.styles)}` : ''}`, `Жанр: ${g ? genreById(g.id).n : '—'}`, `Тон: ${toneLine() || 'как идёт'}`,
        d ? `Напряжение: ${d.level || 'не размечено'}, цель ${d.want}${d.kind ? `, ${d.kind}` : ''}${d.pause ? ', спокойно' : ''}` : ''].filter(Boolean).join('\n');
}
async function askMaster(req) {
    const c = chat();
    const last = [];
    for (let i = c.length - 1; i >= 0 && last.length < 2; i--) { const m = c[i]; if (m && !m.is_system) last.unshift({ n: m.is_user ? `Игрок (${U()})` : m.name || 'Персонаж', t: A.plainText(m.mes) }); }
    const st = A.worldState();
    const lock = Object.keys(M().lock).filter(k => M().lock[k]);
    const usr = [`Сейчас на пульте:\n${stateLine()}`, `Под замком (не трогать): ${lock.join(', ') || 'ничего'}`,
        [st?.scene?.location ? `Место: ${st.scene.location}` : '', st?.timestamp?.story_date ? `Время: ${st.timestamp.story_date} ${st.timestamp.story_time || ''}` : '', `В сцене: ${cast().join(', ') || '—'}`].filter(Boolean).join('\n'),
        `Последние посты:\n${postsText(last, 24000)}`, `Просьба игрока: ${req || 'подстрой пульт под эту сцену'}`].join('\n\n');
    const ask = A.askDeepJson || A.askJson;
    const j = await ask([{ role: 'system', content: MASTER_SYS() }, { role: 'user', content: usr }], 1800, { what: 'Мастер' });
    if (!j || typeof j !== 'object') throw new Error('мастер не прислал правок — попробуй ещё раз');
    return proposals(j);
}
function proposals(j) {
    const p = M();
    const L = p.lock;
    const out = [];
    const arr = (v) => (Array.isArray(v) ? v : v ? [v] : []);
    if (j.style != null && !L.style) {
        const list = arr(j.style).map(x => ({ id: String(x?.id || ''), power: POWERS.some(q => q[0] === x?.power) ? x.power : 'mid', who: String(x?.who || '').slice(0, 60) })).filter(x => styleById(x.id)).slice(0, MAX);
        const from = styleLine(p.styles); const to = styleLine(list);
        if (from !== to) out.push({ k: 'style', label: 'Стиль', from, to, v: list });
    }
    if (j.genre?.id && !L.genre && genreById(String(j.genre.id)) && String(j.genre.id) !== p.genre?.id) out.push({ k: 'genre', label: 'Жанр', from: genreNow() ? genreById(p.genre.id).n : '—', to: genreById(String(j.genre.id)).n, v: String(j.genre.id) });
    if (j.tone && typeof j.tone === 'object' && !L.tone) {
        const map = {};
        for (const t of TONES) map[t.id] = Number.isFinite(Number(j.tone[t.id])) ? clamp(Math.round(Number(j.tone[t.id]) / 5) * 5, 0, 100) : toneGet(t.id);
        const cur = {}; for (const t of TONES) cur[t.id] = toneGet(t.id);
        if (toneMapLine(map) !== toneMapLine(cur)) out.push({ k: 'tone', label: 'Тон', from: toneMapLine(cur), to: toneMapLine(map), v: map });
    }
    if (j.heat && typeof j.heat === 'object' && !L.heat) {
        const d = dramaPult();
        const want = ['smolder', 'burn', 'blaze'].includes(j.heat.want) ? j.heat.want : d?.want;
        const kind = ['romance', 'conflict', 'dread'].includes(j.heat.kind) ? j.heat.kind : d?.kind || '';
        const W = { smolder: 'тлеет', burn: 'горит', blaze: 'пожар' }; const K = { romance: 'романтическое', conflict: 'конфликт', dread: 'тревога', '': '' };
        if (want !== d?.want || kind !== (d?.kind || '')) out.push({ k: 'heat', label: 'Напряжение', from: [W[d?.want], K[d?.kind || '']].filter(Boolean).join(', '), to: [W[want], K[kind]].filter(Boolean).join(', '), v: { want, kind } });
    }
    if (Array.isArray(j.beh) && j.beh.length && !L.beh) {
        const list = j.beh.map(x => ({ who: A.canonName(String(x?.who || '').trim()), id: String(x?.id || ''), lvl: clamp(Math.round(Number(x?.lvl) || 2), 1, 3) })).filter(x => x.who && BEH.some(b => b[0] === x.id)).slice(0, 4);
        if (list.length) out.push({ k: 'beh', label: 'Поведение', from: '', to: list.map(x => `${x.who}: ${BEH.find(b => b[0] === x.id)[1]} (${LVL[x.lvl]})`).join('; '), v: list });
    }
    if (Array.isArray(j.temp) && j.temp.length) {
        const list = j.temp.map(x => ({ text: String(x?.text || '').trim().slice(0, 200), turns: [1, 3, 5].includes(Number(x?.turns)) ? Number(x.turns) : 3 })).filter(x => x.text).slice(0, 2);
        if (list.length) out.push({ k: 'temp', label: 'Указание', from: '', to: list.map(x => `«${x.text}» на ${x.turns} ${plural(x.turns, 'ход', 'хода', 'ходов')}`).join('; '), v: list });
    }
    return { list: out, why: String(j.why || '').trim().slice(0, 500) };
}
function applyProposal(x) {
    const p = M();
    if (x.k === 'style') p.styles = x.v.map(s => ({ ...s }));
    if (x.k === 'genre') p.genre = { id: x.v, phase: '', at: A.lastAiIndex(), len: 24 };
    if (x.k === 'tone') { for (const t of TONES) toneSet(t.id, x.v[t.id] || 0, true); try { syncBody(); } catch { /* */ } }
    if (x.k === 'heat') { dramaPultSet('want', x.v.want, true); dramaPultSet('kind', x.v.kind, true); }
    if (x.k === 'beh') for (const b of x.v) { p.beh[b.who] = p.beh[b.who] || {}; p.beh[b.who][b.id] = b.lvl; }
    if (x.k === 'temp') for (const t of x.v) p.temp.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), text: t.text, turns: t.turns, u0: null });
}

// ───────────── экран ─────────────

const lockBtn = (k) => { const on = !!M().lock[k]; return `<button class="lf-pu-lock${on ? ' on' : ''}" data-act="pu-lock" data-k="${k}" title="${on ? 'мастер не трогает' : 'мастер может менять'}">${on ? '🔒' : '🔓'}</button>`; };
const head = (t, sub = '', lock = '') => `<div class="lf-pu-h"><b>${t}</b>${sub ? `<small>${sub}</small>` : ''}${lock ? lockBtn(lock) : ''}</div>`;
const chipBtn = (act, label, on = false, extra = '') => `<button class="lf-chip${on ? ' on' : ''}" data-act="${act}"${extra}>${label}</button>`;
const dots = (a) => (Array.isArray(a) ? a.map(v => `<i class="v${v}"></i>`).join('') : '');

function nowRow() {
    const p = M();
    const g = genreNow();
    const d = dramaPult();
    const chips = [];
    chips.push(`<span class="lf-pu-now base">✒ основа GC</span>`);
    for (const x of p.styles) { const s = styleById(x.id); if (s) chips.push(`<span class="lf-pu-now">${s.e} ${esc(s.n)} · ${powerWord(x.power)}${x.who ? ` · ${esc(A.shortName?.(x.who) || x.who)}` : ''}</span>`); }
    if (g) chips.push(`<span class="lf-pu-now">${genreById(g.id).e} ${esc(genreById(g.id).n)} · ${esc(PHASES[phaseOf(g).k][1].toLowerCase())}</span>`);
    for (const { t, v } of toneAll()) chips.push(`<span class="lf-pu-now tone" style="--c:${t.c}">${t.e} ${esc(t.n.toLowerCase())} ${v}</span>`);
    if (d) chips.push(`<span class="lf-pu-now">🔥 ${esc(d.pause ? 'спокойно' : d.level || 'накал')}${d.own ? ` → ${esc({ smolder: 'тлеет', burn: 'горит', blaze: 'пожар' }[d.want])}` : ''}</span>`);
    if (p.temp.length) chips.push(`<span class="lf-pu-now">⏳ ${p.temp.length} ${plural(p.temp.length, 'указание', 'указания', 'указаний')}</span>`);
    if (p.roll) chips.push(`<span class="lf-pu-now">🎲 ${p.roll.r} — ${esc(OUT[p.roll.out][0])}</span>`);
    const po = pending().length;
    if (po) chips.push(`<span class="lf-pu-now">🎬 ${po} ${plural(po, 'заказ', 'заказа', 'заказов')}${p.omode === 'queue' && po > 1 ? ' · очередью' : ''}</span>`);
    return `<div class="lf-pu-nowrow">${chips.join('')}</div>`;
}
function holdHtml() {
    const cards = cardsLive();
    if (!cards.length) return '';
    const mk = M().marks;
    const c = chat();
    const rows = cards.map(cd => {
        const hist = [];
        for (let i = c.length - 1; i >= 0 && hist.length < 5; i--) if (mk[i]?.[cd.key]) hist.unshift({ i, a: mk[i][cd.key] });
        const last = hist[hist.length - 1];
        return `<div class="lf-pu-hold"><b>${esc(cd.name)}</b>${hist.length ? `<span class="lf-pu-hist">${hist.map(h => `<span class="${missed(h.a) ? 'miss' : 'ok'}" title="#${h.i}">${dots(h.a)}</span>`).join('')}</span>` : '<small>ещё не оценено — после следующего ответа</small>'}
            ${last ? `<small>${cd.tech.map(([, tx], k) => `<i class="v${last.a[k] ?? 0}">${k + 1}</i> ${esc(techLabel(tx))}`).join(' · ')}</small>` : ''}</div>`;
    }).join('');
    return `<details class="lf-pu-fold"><summary>Как держится ${cfg().check ? '' : '(проверка выключена)'}</summary>${rows}<div class="lf-hint">Летописец после каждого ответа ставит приёму 0–2. Просело — следующий ответ получает разбор: что именно пропало. Два раза подряд — под постом «☆ образец» и «✎ в стиле».</div></details>`;
}
function sentHtml() {
    let text = '';
    try { text = [pultPrompt('normal'), modesPrompt('normal'), pultOnce('normal', false, true)].filter(Boolean).join('\n'); } catch (e) { text = String(e?.message || e); }
    return `<details class="lf-pu-fold"><summary>Что уйдёт модели${text ? ` · ${Math.round(text.length / 4)} ток.` : ''}</summary>${text ? `<pre class="lf-pre lf-pu-pre">${esc(text)}</pre>` : '<div class="lf-empty small">Пульт пуст — модель пишет по основе пресета.</div>'}<div class="lf-hint">Всё, что Life шлёт модели, по блокам — Мир → ⚙ → Обслуживание → «Что уходит модели».</div></details>`;
}

function styleBlock() {
    const p = M();
    const c = cast();
    const rows = p.styles.map((x, n) => {
        const s = styleById(x.id);
        if (!s) return '';
        const g = goldFor(x.id);
        return `<div class="lf-pu-card">
            <div class="lf-pu-card-h"><span class="lf-pu-e">${s.e}</span><div><b>${esc(s.n)}</b><small>${esc(s.tag)} · ${esc(s.short)}</small></div><button class="lf-iconbtn sm" data-act="pu-st-del" data-n="${n}" title="убрать">${icon('x')}</button></div>
            <div class="lf-seg sm">${POWERS.map(([k, l, d]) => `<button class="${x.power === k ? 'on' : ''}" data-act="pu-st-pow" data-n="${n}" data-v="${k}" title="${esc(d)}">${esc(l)}</button>`).join('')}</div>
            <div class="lf-chips wrap sm">${chipBtn('pu-st-who', 'вся сцена', !x.who, ` data-n="${n}" data-v=""`)}${c.map(w => chipBtn('pu-st-who', esc(A.shortName?.(w) || w), A.sameName(x.who, w), ` data-n="${n}" data-v="${esc(w)}"`)).join('')}</div>
            <div class="lf-pu-row"><button class="lf-chip" data-act="pu-st-info" data-v="${s.id}">карточка</button><button class="lf-chip${g ? ' on' : ''}" data-act="pu-gold" data-k="${s.id}">${g ? '☆ образец есть' : '☆ образец'}</button>${p.gold[s.id] ? `<button class="lf-chip" data-act="pu-gold-x" data-k="${s.id}">× образец</button>` : ''}</div>
        </div>`;
    }).join('');
    const y = (() => { try { return eraOf(storyYear()); } catch { return ''; } })();
    const hint40 = y === '40s' && !p.styles.some(x => x.id === 'lang40') && p.styles.length < MAX ? `<button class="lf-btn ghost full" data-act="pu-st-add" data-v="lang40">📻 1940-е — добавить «Язык 40-х»?</button>` : '';
    return `<section class="lf-pu-sec">${head('Стиль письма', `основа + ${p.styles.length}/${MAX}`, 'style')}
        <details class="lf-pu-base"><summary>✒ <b>${esc(BASE.n)}</b> <small>${esc(BASE.tag)} · всегда</small></summary><div class="lf-hint">${esc(BASE.what)}</div><div class="lf-hint">Надстройка не трогает: ${esc(keepText())}.</div></details>
        ${rows}
        ${hint40}
        ${p.styles.length < MAX ? `<button class="lf-btn full" data-act="pu-st-pick">${icon('plus')} Надстройка — ${STYLES.length} стилей</button>` : ''}
        <label class="lf-switch"><input type="checkbox" data-in="pu-notes" ${cfg().notes ? 'checked' : ''}><span></span>Строка стиля в ЗАМЕТКИ автора <small>(меняет формат заметок пресета — включи, если согласна)</small></label>
        <label class="lf-switch"><input type="checkbox" data-in="pu-check" ${cfg().check ? 'checked' : ''}><span></span>Летописец проверяет приёмы</label>
    </section>`;
}
function genreBlock() {
    const g = genreNow();
    if (!g) return `<section class="lf-pu-sec">${head('Жанр сцены', 'не задан', 'genre')}<button class="lf-btn full" data-act="pu-gn-pick">${icon('plus')} Жанр — ${GENRES.length}</button></section>`;
    const G = genreById(g.id);
    const ph = phaseOf(g);
    const arc = arcPultInfo();
    return `<section class="lf-pu-sec">${head('Жанр сцены', esc(ph.src), 'genre')}
        <div class="lf-pu-card"><div class="lf-pu-card-h"><span class="lf-pu-e">${G.e}</span><div><b>${esc(G.n)}</b><small>${esc(G.tone)}</small></div><button class="lf-iconbtn sm" data-act="pu-gn-del" title="убрать">${icon('x')}</button></div>
            <div class="lf-seg sm">${chipSeg('pu-gn-ph', [['', 'авто'], ...PHASES.map(([k, l]) => [k, l])], g.phase || '')}</div>
            <div class="lf-hint">${esc(G.ph[ph.k])}</div>
            <div class="lf-pu-row"><label class="lf-switch"><input type="checkbox" data-in="pu-gn-el" ${g.el !== false ? 'checked' : ''}><span></span>Ружьё жанра: <b>${esc(G.el.n)}</b> <small>(${G.el.at === 1 ? 'разгон' : 'развязка'})</small></label></div>
            ${arc && !g.gun && g.el !== false ? `<button class="lf-chip" data-act="pu-gn-gun">🔫 повесить в Сюжетку ${arc.hid ? '(сюрприз)' : `«${esc(arc.title)}»`}</button>` : g.gun ? '<small>🔫 ружьё в Сюжетке — ведёт она</small>' : ''}
            <button class="lf-chip" data-act="pu-gn-info" data-v="${G.id}">карточка жанра</button>
        </div>
        <button class="lf-btn ghost full" data-act="pu-gn-pick">Другой жанр</button>
    </section>`;
}
const chipSeg = (act, list, cur) => list.map(([k, l]) => `<button class="${cur === k ? 'on' : ''}" data-act="${act}" data-v="${esc(k)}">${esc(l)}</button>`).join('');
function toneBlock() {
    return `<section class="lf-pu-sec">${head('Тон', 'режимы — это ползунки на 70+', 'tone')}
        ${TONES.map(t => { const v = toneGet(t.id); return `<div class="lf-pu-slider${v >= MODE_ON ? ' lead' : ''}" style="--c:${t.c}"><span>${t.e} ${esc(t.n)}${t.mn ? ` <small>${esc(t.mn)}</small>` : ''}</span><input type="range" min="0" max="100" step="5" value="${v}" data-in="pu-tone" data-k="${t.id}"><b>${v}</b></div>`; }).join('')}
        <div class="lf-pu-row">${chipBtn('pu-tone-zero', 'всё в ноль')}${chipBtn('pu-tone-info', 'что делает каждый')}</div>
    </section>`;
}
function heatBlock() {
    const d = dramaPult();
    if (!d) return '';
    const W = [['', 'как в общих'], ['smolder', 'тлеет'], ['burn', 'горит'], ['blaze', 'пожар']];
    return `<section class="lf-pu-sec">${head('Напряжение и драма', esc(d.level ? `сейчас: ${d.level} · ${d.status}` : d.status), 'heat')}
        <div class="lf-seg sm">${chipSeg('pu-hw', W, d.own ? d.want : '')}</div>
        <div class="lf-chips wrap sm">${chipBtn('pu-hk', 'вид: как пойдёт', !d.kind, ' data-v=""')}${d.KINDS.map(([k, l]) => chipBtn('pu-hk', esc(l), d.kind === k, ` data-v="${k}"`)).join('')}</div>
        <div class="lf-chips wrap sm">${chipBtn('pu-hp', '🔥 драма', !d.pause, ' data-v="0"')}${chipBtn('pu-hp', '🫖 спокойно', d.pause, ' data-v="1"')}${chipBtn('pu-calm', '🌙 без событий — в следующем', onceArmed() === 'calm')}</div>
        <div class="lf-hint">Драма работает только вверх (гасить не умеет — это решение за тобой). «Спокойно» — в этом чате не подкидывать искры и не держать накал.</div>
        <div class="lf-pu-sub">Твист — на следующий ответ</div>
        ${(() => { try { return twistsHtml(); } catch (e) { return ''; } })()}
        ${orderHtml()}
    </section>`;
}
function orderHtml() {
    const p = M();
    let soon = [];
    try { soon = calSoon(21).slice(0, 3); } catch { /* */ }
    const pend = pending();
    const q = p.omode === 'queue';
    const short = (n) => A.shortName?.(n) || n;
    const rows = p.orders.map(o => {
        const hid = o.hid && o.at == null;
        const k = pend.indexOf(o);
        const st = o.at != null ? `сыграно в #${o.at}` : q && k > 0 ? `в очереди · ${k + 1}-й` : 'в следующем ответе';
        const sh = o.ohid && o.at == null ? '🎲 параметры — сюрприз' : ooShort(o.o, short, orderSeen(o) ? { roll: o.roll, dr: o.dr } : {});
        const ico = /^\p{Extended_Pictographic}/u.test(o.title || '') ? '' : o.kind === 'cal' || o.kind === 'cal3' ? '📅 ' : '';
        return `<div class="lf-pu-ord${o.at != null ? ' done' : ''}"><button class="lf-pu-ord-t" data-act="pu-ord-ed" data-id="${esc(o.id)}"><b>${hid ? '🙈 сюрприз' : `${ico}${esc(A.cut(o.title || '', 80))}`}</b><small>${esc(st)}${sh ? ` · ${esc(A.cut(sh, 150))}` : ''}${o.note ? ' · ✎ уточнение' : ''}</small></button><button class="lf-iconbtn sm" data-act="pu-ord-x" data-id="${esc(o.id)}" title="убрать">${icon('x')}</button></div>`;
    }).join('');
    const mode = p.orders.length > 1 ? `<div class="lf-chips wrap sm">${chipBtn('pu-omode', 'все сразу', !q, ' data-v="all"')}${chipBtn('pu-omode', 'по одной в ответ', q, ' data-v="queue"')}${!q ? chipBtn('pu-oseq', 'по порядку', !!p.oseq) : ''}</div>` : '';
    const dsh = ooShort(p.oo, short);
    const own = cfg().osets;
    return `<div class="lf-pu-sub">Заказать сцены — до ${MAX_ORD} на ответ${pend.length ? ` · заказано ${pend.length}` : ''}</div>
        ${rows ? `<div class="lf-pu-ords">${rows}</div>${mode}` : ''}
        <div class="lf-chips wrap sm">${chipBtn('pu-oo-open', `⚙ параметры${dsh ? `: ${esc(A.cut(dsh, 90))}` : ' — как пойдёт'}${p.oo.rnd ? ' · 🎲' : ''}${p.oo.hid ? ' · 🙈' : ''}`, shopUi.opts, ' data-wide="1"')}${p.orders.length ? chipBtn('pu-ord-clear', '× все заказы') : ''}</div>
        ${shopUi.opts ? `<div class="lf-pu-oobox">${ooBox(p.oo)}
            <div class="lf-chips wrap sm">${chipBtn('pu-oo-hid', '🙈 случайное — сюрпризом', !!p.oo.hid)}${chipBtn('pu-oo-auto', '🎲 каждому заказу — наугад', !!p.oo.rnd)}${dsh ? chipBtn('pu-oo-zero', 'всё — как пойдёт') : ''}</div>
            <div class="lf-cue-own"><input type="text" data-in="pu-oo-name" placeholder="сохранить как набор: «Наш вечер»…"><button class="lf-btn" data-act="pu-oo-save">${icon('check')}</button></div>
            ${own.length ? `<div class="lf-chips wrap sm">${own.map(x => chipBtn('pu-oo-setx', `× ${esc(x.n)}`, false, ` data-v="${esc(x.id)}"`)).join('')}</div>` : ''}
            <div class="lf-hint">Для новых заказов. У заказанного — тап по нему: свои параметры и уточнение. 🎲 у крутилки, поведения или исхода — решит кубик в момент ответа. «Каждому заказу — наугад» — свои случайные параметры каждому (с 🙈 — сюрпризом до ответа).</div></div>` : ''}
        <div class="lf-pu-sub">…из календаря</div>
        ${soon.length ? `<div class="lf-chips wrap sm">${soon.map((e, n) => chipBtn('pu-order', `📅 ${esc(A.cut(`${e.title}${e.d ? ` · ${e.d.slice(8, 10)}.${e.d.slice(5, 7)}` : ''}`, 40))}`, false, ` data-n="${n}"`)).join('')}${chipBtn('pu-order3', 'одно из трёх — выберет модель')}</div>` : '<div class="lf-hint">В календаре на три недели вперёд пусто — события туда кладёт Летописец и ты (Мир → Календарь).</div>'}
        <div class="lf-pu-sub">…своя</div>
        <div class="lf-cue-own"><input type="text" data-in="pu-ord-own" placeholder="что должно случиться: Сэм зовёт на рыбалку…"><button class="lf-btn" data-act="pu-ord-own">${icon('plus')}</button></div>
        ${shopHtml()}`;
}

// ───────────── 0.99: параметры заказа — вкладки, крутилки, персонажи ─────────────

/** Ряд одного параметра. ida — « data-id=…» у заказа из списка. */
const ooRow = (o, k, ida) => {
    const r = OO.find(x => x[0] === k);
    return r ? `<div class="lf-pu-oo"><small>${esc(r[1])}</small><div class="lf-chips wrap sm">${r[2].map(([v, l]) => chipBtn('pu-oo', esc(l), String(o?.[k] || '') === v, ` data-k="${k}" data-v="${esc(v)}"${ida}`)).join('')}</div></div>` : '';
};
/** Крутилка: кольцо с уровнем, тап — сильнее, после «сильно» — 🎲, потом снять. */
function knob(o, [k, e, n], ida) {
    const l = Number(o?.d?.[k]) || 0;
    return `<button class="lf-pu-knob l${l}" data-act="pu-oo-d" data-k="${k}"${ida}><span class="lf-pu-ring"><i>${e}</i></span><b>${esc(n)}</b><small>${l === 4 ? '🎲 кубик' : LVL[l] || '—'}</small></button>`;
}
/** «С кем»: любой, она, кто в сцене, все — и «＋ из Связей» (люди этой эпохи). */
function whoRow(o, ida, sheet) {
    const me = userName();
    const c = cast().slice(0, 6);
    const cur = String(o?.who || '');
    const list = [['', 'любой'], ['user', A.shortName?.(me) || me], ...c.map(n => [n, A.shortName?.(n) || n])];
    if (cur && !['user', 'all'].includes(cur) && !c.some(n => A.sameName(n, cur))) list.push([cur, A.shortName?.(cur) || cur]);
    list.push(['all', 'все']);
    const more = sheet ? shopUi.smore : shopUi.more;
    let ppl = [];
    try { ppl = (A.peopleList?.() || []).map(x => (typeof x === 'string' ? x : x?.name)).filter(n => n && !A.sameName(n, me) && !list.some(([v]) => A.sameName(v, n))).slice(0, 40); } catch { /* */ }
    return `<div class="lf-pu-oo"><small>с кем</small><div class="lf-chips wrap sm">${list.map(([v, l]) => chipBtn('pu-oo', esc(l), cur === v, ` data-k="who" data-v="${esc(v)}"${ida}`)).join('')}${ppl.length ? chipBtn('pu-oo-more', more ? '− Связи' : '＋ из Связей', !!more, ida) : ''}</div>
        ${more && ppl.length ? `<div class="lf-chips wrap sm lf-pu-ppl">${ppl.map(n => chipBtn('pu-oo', esc(A.shortName?.(n) || n), false, ` data-k="who" data-v="${esc(n)}"${ida}`)).join('')}</div>` : ''}</div>`;
}
/** Поведение по группам: тап — слегка → заметно → сильно → 🎲 → снять. */
function behPick(map, act, who, ida = '') {
    return BEH_G.map(([g, gl]) => `<div class="lf-pu-bg"><small>${esc(gl)}</small><div class="lf-chips wrap sm">${BEH.filter(b => b[3] === g).map(([id, l]) => { const v = map?.[id] || 0; return chipBtn(act, `${esc(l)}${v ? ` <i class="lf-pu-lv">${lvlMark(v)}</i>` : ''}`, !!v, ` data-who="${esc(who)}" data-v="${id}"${ida}`); }).join('')}</div></div>`).join('');
}
/** Персонаж строкой: имя, что задано; раскрыт — роль (у заказа) и поведение. */
function pcRow(w, map, role, open, ida, acts) {
    const sum = [role ? ROLES.find(r => r[0] === role)?.[1] : '', ...Object.entries(map || {}).filter(([, l]) => l > 0).map(([id, l]) => `${BEH.find(b => b[0] === id)?.[1] || id} ${lvlMark(l)}`)].filter(Boolean).join(' · ');
    return `<div class="lf-pu-pc${open ? ' open' : ''}"><button class="lf-pu-pc-h" data-act="${acts.pc}" data-who="${esc(w)}"${ida}><b>${esc(A.shortName?.(w) || w)}</b><small>${esc(sum || 'как обычно')}</small><i>${open ? '▾' : '▸'}</i></button>
        ${open ? `${acts.r ? `<div class="lf-chips wrap sm">${ROLES.map(([k, l]) => chipBtn(acts.r, esc(l), role === k, ` data-who="${esc(w)}" data-v="${k}"${ida}`)).join('')}</div>` : ''}${behPick(map, acts.b, w, ida)}` : ''}</div>`;
}
/** Кого можно настроить в заказе: кто в сцене, «с кем» и те, у кого уже что-то задано. */
function castFor(o) {
    const out = [];
    const add = (n) => { if (n && !['user', 'all'].includes(n) && !out.some(x => A.sameName(x, n))) out.push(n); };
    cast().forEach(add);
    add(String(o?.who || ''));
    for (const n of [...Object.keys(o?.role || {}), ...Object.keys(o?.beh || {})]) add(n);
    return out.slice(0, 8);
}
/** Параметры заказа: наборы, «наугад», вкладки. id — заказ из списка ('' — для новых заказов). */
function ooBox(o, id = '') {
    const sheet = !!id;
    const ida = id ? ` data-id="${esc(id)}"` : '';
    const t0 = sheet ? shopUi.stab : shopUi.tab;
    const tab = OG.some(g => g[0] === t0) ? t0 : 'tone';
    const sets = `<div class="lf-chips sm lf-pu-osets">${chipBtn('pu-oo-rnd', '🎲 наугад', false, ida)}${[...OSETS, ...cfg().osets].map(x => chipBtn('pu-oo-set', esc(x.n), false, ` data-v="${esc(x.id)}"${ida}`)).join('')}</div>`;
    const tabs = `<div class="lf-seg sm lf-pu-ootabs">${OG.map(([k, e, l]) => { const n = ooCount(o, k); return `<button class="${tab === k ? 'on' : ''}" data-act="pu-oo-tab" data-v="${k}"${ida}><span>${e}</span>${esc(l)}${n ? `<i>${n}</i>` : ''}</button>`; }).join('')}</div>`;
    const rows = (ks) => ks.map(k => ooRow(o, k, ida)).join('');
    let body = '';
    if (tab === 'tone') body = `<div class="lf-pu-knobs">${DIALS.map(d => knob(o, d, ida)).join('')}</div><div class="lf-hint">Тап — крутить: слегка → заметно → сильно → 🎲 кубик → снять.</div>${rows(['lens', 'heat'])}`;
    else if (tab === 'who') {
        const names = castFor(o);
        const open = sheet ? shopUi.spc : shopUi.pc;
        body = `${whoRow(o, ida, sheet)}${rows(['init', 'eyes'])}${names.length ? `<div class="lf-pu-oo"><small>персонажи — каждый по отдельности</small>${names.map(w => pcRow(w, o?.beh?.[w], o?.role?.[w], open === w, ida, { pc: 'pu-oo-pc', r: 'pu-oo-r', b: 'pu-oo-b' })).join('')}</div>` : ''}`;
    } else if (tab === 'wh') body = rows(['where', 'when', 'tod', 'wx']);
    else if (tab === 'how') body = rows(['size', 'pace', 'focus']);
    else body = `${rows(['twist', 'odds', 'end', 'mark'])}<div class="lf-hint">Исход — главного в сцене: затеи, попытки, риска. 🎲 — бросок d20 в момент ответа (как «Бросок d20» ниже); беременность и жизнь главных героев исход не решает.</div>`;
    return `<div class="lf-pu-oog">${sets}${tabs}<div class="lf-pu-ootab">${body}</div></div>`;
}
/** 0.90: магазин сцен — разделы, в разделе — завязки (под эпоху). 0.98: 16 разделов, «🎲 из всего магазина». */
function shopHtml() {
    const sec = SHOP.find(x => x.id === shopUi.sec);
    const e40 = is40();
    return `<div class="lf-pu-sub">…или из магазина сцен${e40 ? ' · 1940-е' : ''} <small>${shopAll().length}</small></div>
        <div class="lf-chips wrap sm">${SHOP.map(x => chipBtn('pu-shop', `${x.ico} ${x.name}`, x.id === shopUi.sec, ` data-v="${x.id}"`)).join('')}${chipBtn('pu-shop-go', '🎲 из всего магазина', false, ' data-v="*" data-n="-1"')}</div>
        ${sec ? `<div class="lf-pu-shop">${sec.items.map((x, n) => `<button class="lf-pu-shopit" data-act="pu-shop-go" data-v="${sec.id}" data-n="${n}"><b>${esc(x.title)}</b><small>${esc(shopText(x, e40))}</small></button>`).join('')}
            <button class="lf-chip" data-act="pu-shop-go" data-v="${sec.id}" data-n="-1">🎲 любую из раздела</button></div>` : ''}`;
}
/** 0.98: лист заказа — что, параметры, уточнение, порядок. 0.99: keep — обновить на месте, не сбрасывая прокрутку. */
function orderSheet(id, keep = false) {
    const p = M();
    const o = p.orders.find(x => x.id === id);
    if (!o) { A.closeSheet?.(); return; }
    const hid = o.hid && o.at == null;
    const ohid = o.ohid && o.at == null;
    const k = p.orders.indexOf(o);
    const ida = ` data-id="${esc(o.id)}"`;
    const what = o.kind === 'shop' || o.kind === 'own'
        ? `<div class="lf-field"><label>Что должно случиться</label><textarea data-in="pu-ord-body" rows="3">${esc(o.body)}</textarea></div>`
        : `<div class="lf-hint">${esc(o.kind === 'ext' ? String(o.text || '').replace(/^\[|\]$/g, '') : o.body)}</div>`;
    const got = orderSeen(o) ? orderGot(o) : '';
    const title = `🎬 ${hid ? '🙈 сюрприз' : esc(A.cut(o.title || 'Заказ', 60))}`;
    const html = `<div class="lf-pu-sheet">
        <div class="lf-hint">${o.at != null ? `Сыграно в #${o.at} — на свайпе этого ответа повторится, после твоего поста уйдёт.` : 'В следующем ответе (или в свою очередь).'}</div>
        ${hid ? `<div class="lf-hint">Что выпало — узнаешь в ответе.</div><button class="lf-chip" data-act="pu-ord-peek"${ida}>👁 подсмотреть</button>` : what}
        <div class="lf-field"><label>Уточнение</label><input type="text" data-in="pu-ord-note" value="${esc(o.note || '')}" placeholder="пусть начнёт Баки; без драки; в машине…"></div>
        ${ohid ? `<div class="lf-pu-armed">🎲 Параметры выпали наугад — сюрприз до ответа <button class="lf-chip" data-act="pu-ord-peek"${ida}>👁 подсмотреть</button></div>` : ooBox(o.o, o.id)}
        ${got ? `<div class="lf-pu-armed">${esc(got)} <button class="lf-chip" data-act="pu-ord-reroll"${ida}>🎲 перебросить</button></div>` : ''}
        <button class="lf-btn primary full" data-act="pu-ord-save"${ida}>${icon('check')} Готово</button>
        <div class="lf-pu-row">${k > 0 ? `<button class="lf-chip" data-act="pu-ord-up"${ida}>↑ раньше</button>` : ''}${ohid ? '' : `<button class="lf-chip" data-act="pu-oo-zero"${ida}>всё — как пойдёт</button>`}<button class="lf-chip" data-act="pu-ord-x"${ida}>× убрать</button></div>
    </div>`;
    if (keep && sheetSwap(title, html)) return;
    A.openSheet(title, html);
}
/** Переписать открытый лист на месте: прокрутка остаётся, где была. */
function sheetSwap(title, html) {
    try {
        const host = document.querySelector('#lf-app .lf-sheet-host.on');
        const body = host?.querySelector('.lf-sheet-body');
        if (!body) return false;
        const top = body.scrollTop;
        body.innerHTML = html;
        body.scrollTop = top;
        const t = host.querySelector('.lf-sheet-title');
        if (t) t.innerHTML = title;
        return true;
    } catch { return false; }
}
/** Набранное в листе (что и уточнение) — сначала в заказ. */
function sheetGrab(o, el) {
    const sh = el?.closest?.('.lf-sheet');
    const body = sh?.querySelector('[data-in="pu-ord-body"]');
    const note = sh?.querySelector('[data-in="pu-ord-note"]');
    if (body && body.value.trim()) o.body = body.value.trim();
    if (note) o.note = note.value.trim().slice(0, 300);
}
function leadBlock() {
    const a = arcPultInfo();
    if (!a) return `<section class="lf-pu-sec">${head('Куда ведём', 'сюжетки нет')}<div class="lf-hint">Сюжетка — в Сцене: «Своя сюжетка», Летописец разложит на биты и ружья. Здесь потом — темп, «не раньше», подзадачи и бит-сюрприз.</div><button class="lf-btn full" data-act="pu-arc-go">${icon('flag')} В Сцену — к Сюжетке</button></section>`;
    // 0.88: сюжетка-сюрприз — ни названия, ни следующего бита
    return `<section class="lf-pu-sec">${head('Куда ведём', `${a.hid ? '🙈 сюрприз' : `«${esc(a.title)}»`} · ${a.done} из ${a.total}`)}
        ${a.next ? `<div class="lf-pu-armed">→ следующий бит: <b>${a.hid ? '???' : esc(a.next)}</b></div>` : ''}
        <div class="lf-seg sm">${chipSeg('pu-arc-pace', [['slow', 'медленно'], ['', 'как идёт'], ['fast', 'быстрее']], a.pace)}</div>
        <div class="lf-chips wrap sm"><small>бит не раньше чем через</small>${[0, 2, 4, 6].map(n => chipBtn('pu-arc-hold', n ? `${n}` : 'сразу', n ? a.hold > 0 && a.hold <= n && a.hold > n - 2 : !a.hold, ` data-v="${n}"`)).join('')}${a.hold ? `<small>осталось ${a.hold}</small>` : ''}</div>
        <div class="lf-chips wrap sm">${chipBtn('pu-arc-sur', a.surprise ? '⚡ бит-сюрприз взведён — снять' : '⚡ бит-сюрприз в следующем ответе', a.surprise)}</div>
        <div class="lf-pu-subs">${a.subs.map((x, n) => `<div class="${x.done ? 'done' : ''}"><button data-act="pu-arc-sd" data-v="${n}">${x.done ? '☑' : '☐'}</button><span>${esc(x.t)}</span><button data-act="pu-arc-sx" data-v="${n}">${icon('x')}</button></div>`).join('')}</div>
        <div class="lf-cue-own"><input type="text" data-in="pu-arc-sub" placeholder="подзадача к биту"><button class="lf-btn" data-act="pu-arc-sa">+</button></div>
    </section>`;
}
function behBlock() {
    const c = cast();
    if (!c.length) return '';
    const b = M().beh;
    const open = shopUi.gpc ?? (c.length === 1 ? c[0] : '');
    return `<section class="lf-pu-sec">${head('Поведение на сцену', 'слегка → заметно → сильно → 🎲 → снять', 'beh')}
        ${c.map(w => pcRow(w, b[w], '', open === w, '', { pc: 'pu-beh-pc', r: '', b: 'pu-beh' })).join('')}
        <div class="lf-hint">🎲 — силу решает кубик, заново к каждому ответу (свайп — та же). Тропы пары — в карточке персонажа (Связи → Общее); правила мира — Мир → Правила.</div>
    </section>`;
}
function rollBlock() {
    const r = M().roll;
    return `<section class="lf-pu-sec">${head('Бросок d20', 'что пробуешь → модель играет исход')}
        ${r ? `<div class="lf-pu-armed">🎲 <b>${r.r}</b> из 20 · сложность ${r.dc} — <b>${esc(OUT[r.out][0])}</b>: «${esc(r.what)}»${r.at != null ? ` · сыграно в #${r.at}` : ' · в следующем ответе'} <button class="lf-iconbtn sm" data-act="pu-roll-x">${icon('x')}</button></div>` : ''}
        <div class="lf-field"><input type="text" data-in="pu-roll-what" placeholder="например: вскрыть замок, пока охрана за углом"></div>
        <div class="lf-chips wrap sm">${DCS.map(([dc, w]) => `<button class="lf-chip" data-act="pu-roll" data-v="${dc}">🎲 ${dc} · ${esc(w)}</button>`).join('')}</div>
    </section>`;
}
function tempBlock() {
    const p = M();
    const uc = userCount();
    return `<section class="lf-pu-sec">${head('Указание на ходы', 'ход — по твоим постам, свайпы не тратят')}
        ${p.temp.map(x => { const l = tempLeft(x, uc); return `<div class="lf-pu-armed">⏳ «${esc(x.text)}» · ${Number.isFinite(l) ? `ещё ${l} ${plural(l, 'ход', 'хода', 'ходов')}` : 'пока не снимешь'} <button class="lf-iconbtn sm" data-act="pu-temp-x" data-v="${esc(x.id)}">${icon('x')}</button></div>`; }).join('')}
        <div class="lf-field"><input type="text" data-in="pu-temp" placeholder="своими словами: он молчит о письме; Сэм шутит не к месту…"></div>
        <div class="lf-chips wrap sm">${[[1, '1 ход'], [3, '3 хода'], [5, '5 ходов'], [0, 'пока не сниму']].map(([n, l]) => `<button class="lf-chip" data-act="pu-temp" data-v="${n}">${l}</button>`).join('')}</div>
    </section>`;
}
function masterBlock() {
    const m = M().master;
    return `<section class="lf-pu-sec">${head('Мастер', 'умная модель предложит — ты отметишь')}
        <div class="lf-field"><input type="text" data-in="pu-m-req" value="${esc(m?.req || '')}" placeholder="«хочу больше нуара», «сделай теплее», пусто — подстрой под сцену"></div>
        <button class="lf-btn primary full" data-act="pu-m-ask">${icon('sparkles')} Подстрой пульт</button>
        ${m?.list ? (m.list.length ? `<div class="lf-pu-props">${m.list.map((x, n) => `<button class="lf-pu-prop${x.off ? ' off' : ''}" data-act="pu-m-pick" data-n="${n}"><i>${x.off ? '☐' : '☑'}</i><b>${esc(x.label)}</b><span>${x.from ? `${esc(x.from)} → ` : '+ '}${esc(x.to)}</span></button>`).join('')}</div>
            ${m.why ? `<div class="lf-hint">${esc(m.why)}</div>` : ''}<button class="lf-btn full" data-act="pu-m-apply">${icon('check')} Применить отмеченное</button>` : '<div class="lf-hint">Мастер считает, что пульт и так держит сцену.</div>') : ''}
        <div class="lf-hint">🔒 у блока — мастер его не трогает. Умная модель — Мир → ⚙ (без неё — Летописец).</div>
    </section>`;
}
function presetBlock() {
    const c = cfg();
    const all = [...PRESETS, ...c.presets];
    const cur = M().preset;
    return `<section class="lf-pu-sec">${head('Пресеты', 'стиль + жанр + тон + напряжение одним тапом')}
        <div class="lf-chips wrap">${all.map(x => chipBtn('pu-pr', esc(x.n), cur === x.id, ` data-v="${esc(x.id)}"`)).join('')}</div>
        <div class="lf-cue-own"><input type="text" data-in="pu-pr-name" placeholder="название — сохранить текущее"><button class="lf-btn" data-act="pu-pr-save">${icon('check')}</button></div>
        ${c.presets.length ? `<div class="lf-chips wrap sm">${c.presets.map(x => chipBtn('pu-pr-del', `× ${esc(x.n)}`, false, ` data-v="${esc(x.id)}"`)).join('')}</div>` : ''}
        <div class="lf-pu-sub">Свой по умолчанию для эпохи — встаёт сам в новом чате этой эпохи</div>
        ${ERAS.map(([k, l]) => `<div class="lf-field"><label>${esc(l)}${eraKey() === k ? ' <small>(этот чат)</small>' : ''}</label><select data-in="pu-era" data-k="${k}"><option value="">— нет —</option>${all.map(x => `<option value="${esc(x.id)}"${c.era[k] === x.id ? ' selected' : ''}>${esc(x.n)}</option>`).join('')}</select></div>`).join('')}
    </section>`;
}

export function pultHtml() {
    if (!A?.hasChat?.()) return '<div class="lf-empty small">Открой чат.</div>';
    if (!pultOn()) return `<div class="lf-empty small">Пульт мастера выключен.<br><button class="lf-btn" data-act="pu-on">Включить</button></div>`;
    return `<div class="lf-pu">
        ${nowRow()}
        ${sentHtml()}
        ${holdHtml()}
        ${(() => { try { return A.nutroHtml?.() || ''; } catch (e) { console.warn('[Life] нутро: блок', e); return ''; } })()}
        ${styleBlock()}
        ${genreBlock()}
        ${toneBlock()}
        ${heatBlock()}
        ${leadBlock()}
        ${behBlock()}
        ${rollBlock()}
        ${tempBlock()}
        ${masterBlock()}
        ${presetBlock()}
        <button class="lf-btn ghost full" data-act="pu-reset">Очистить пульт в этом чате</button>
    </div>`;
}

// ───────────── листы ─────────────

function styleCardHtml(s, take = true) {
    const p = M();
    const have = p.styles.some(x => x.id === s.id);
    return `<div class="lf-pu-sheet">
        <div class="lf-hint"><b>${esc(s.tag)}</b> — ${esc(s.what)}</div>
        <div class="lf-pu-sub">Ритм и словарь</div><div class="lf-hint">${esc(s.rhythm)}</div>
        <div class="lf-pu-sub">Приёмы — их проверяет Летописец</div><ol class="lf-pu-tech">${s.tech.map(([, t]) => `<li>${esc(t)}</li>`).join('')}</ol>
        <div class="lf-pu-sub">Как строится сцена (сила «ведёт»)</div><div class="lf-hint">${esc(s.build)}</div>
        <div class="lf-pu-sub">Что заменяет в основе</div><div class="lf-hint">${s.swap.length ? s.swap.map(([r, t]) => `вместо «${esc(BASE_RULES[r])}» — ${esc(t)}`).join('<br>') : 'ничего — только добавляет'}</div>
        <div class="lf-pu-sub">Где лучше всего</div><div class="lf-hint">${esc(s.best)}</div>
        <div class="lf-pu-sub">Образец</div><blockquote class="lf-pu-sample">${esc(s.sample).replace(/\n/g, '<br>')}</blockquote>
        ${take ? (have ? '<div class="lf-hint">Уже на пульте.</div>' : p.styles.length >= MAX ? '<div class="lf-hint">На пульте уже две надстройки — убери одну.</div>'
            : `<div class="lf-seg">${POWERS.map(([k, l, d]) => `<button data-act="pu-st-add" data-v="${s.id}" data-p="${k}" title="${esc(d)}">Взять — ${esc(l)}</button>`).join('')}</div>`) : ''}
    </div>`;
}
function stylePickSheet() {
    A.openSheet(`${icon('feather')} Надстройка стиля`, `<div class="lf-hint">Основа GC остаётся всегда; надстройка меняет только то, что в её карточке. Тап — карточка с образцом.</div>
        ${GROUPS.map(([g, t, d]) => `<div class="lf-pu-sub">${esc(t)} <small>${esc(d)}</small></div><div class="lf-pu-grid">${STYLES.filter(s => s.g === g).map(s => `<button class="lf-pu-tile" data-act="pu-st-info" data-v="${s.id}"><span>${s.e}</span><b>${esc(s.n)}</b><small>${esc(s.tag)}</small></button>`).join('')}</div>`).join('')}`);
}
function genreCardHtml(G) {
    return `<div class="lf-pu-sheet"><div class="lf-hint">${esc(G.hook)}</div>
        <div class="lf-hint"><b>Тон:</b> ${esc(G.tone)}<br><b>Тропы:</b> ${esc(G.tropes)}</div>
        ${PHASES.map(([, l], k) => `<div class="lf-pu-sub">${esc(l)}</div><div class="lf-hint">${esc(G.ph[k])}</div>`).join('')}
        <div class="lf-pu-sub">Ружьё жанра — ${esc(G.el.n)} (${G.el.at === 1 ? 'разгон' : 'развязка'})</div><div class="lf-hint">${esc(G.el.d)}<br>Подводки: ${G.el.hooks.map(esc).join('; ')}.</div>
        <button class="lf-btn primary full" data-act="pu-gn-set" data-v="${G.id}">${icon('check')} Этот жанр</button></div>`;
}
function genrePickSheet() {
    const tile = (G) => `<button class="lf-pu-tile" data-act="pu-gn-info" data-v="${G.id}"><span>${G.e}</span><b>${esc(G.n)}</b></button>`;
    A.openSheet(`${icon('book')} Жанр сцены`, `<div class="lf-pu-sub">Для God Complex</div><div class="lf-pu-grid">${GENRES.filter(g => g.gc).map(tile).join('')}</div>
        <div class="lf-pu-sub">Остальные</div><div class="lf-pu-grid">${GENRES.filter(g => !g.gc).map(tile).join('')}</div>`);
}
function goldSheet(key) {
    const c = cardByKey(key);
    const list = goldList().slice().reverse().slice(0, 20);
    A.openSheet(`☆ Образец — ${esc(c?.name || '')}`, list.length ? `<div class="lf-hint">Твой отмеченный пост, по которому модель будет держать манеру, когда она просядет. Отмечать — ☆ под постом.</div>
        ${list.map(g => `<button class="lf-pu-gold" data-act="pu-gold-set" data-k="${esc(key)}" data-id="${esc(g.id)}"><small>${esc(g.who || '')}${g.style ? ` · ${esc(g.style)}` : ''}</small>${esc(A.cut(g.text, 240))}</button>`).join('')}`
        : '<div class="lf-empty small">Золотых постов пока нет — отметь ☆ под удачным постом (Вкус), и он появится здесь.</div>');
}
function toneInfoSheet() {
    A.openSheet('Тон — что делает каждый ползунок', TONES.map(t => `<div class="lf-pu-sub">${t.e} ${esc(t.n)}${t.mn ? ` — режим «${esc(t.mn)}»` : ''}</div><div class="lf-hint">${esc(t.what)}<br><small>15–39 — оттенок, 40–69 — заметно, 70+ — ведёт: вся карточка и проверка Летописцем.</small></div>`).join(''));
}

// ───────────── клики ─────────────

/** 0.99: параметры — для новых заказов (без data-id) или заказа из списка (data-id: лист обновится на месте). */
const OO_ACTS = new Set(['pu-oo', 'pu-ord-o', 'pu-oo-d', 'pu-oo-b', 'pu-oo-r', 'pu-oo-set', 'pu-oo-rnd', 'pu-oo-zero', 'pu-oo-tab', 'pu-oo-pc', 'pu-oo-more']);
function ooClick(act, el) {
    const p = M();
    const ds = el?.dataset || {};
    const id = ds.id || '';
    const ord = id ? p.orders.find(x => x.id === id) : null;
    if (id && !ord) return true;
    if (ord) sheetGrab(ord, el);
    const o = ord ? ord.o : p.oo;
    const sheet = !!ord;
    const v = ds.v ?? '';
    const w = ds.who || '';
    const fresh = () => { if (ord) { delete ord.roll; delete ord.dr; } };
    let ui = false;
    switch (act) {
        case 'pu-oo': case 'pu-ord-o': {
            const k = ds.k;
            if (k !== 'who' && !ooValid(k, v)) return true;
            if (v) o[k] = v; else delete o[k];
            if (k === 'who') { if (sheet) shopUi.smore = false; else shopUi.more = false; }
            if (k === 'odds' && ord) delete ord.roll;
            break;
        }
        case 'pu-oo-d': {
            if (!DIALS.some(x => x[0] === ds.k)) return true;
            if (!o.d || typeof o.d !== 'object') o.d = {};
            const nv = lvlNext(o.d[ds.k]);
            if (nv) o.d[ds.k] = nv; else delete o.d[ds.k];
            if (!Object.keys(o.d).length) delete o.d;
            if (ord?.dr) delete ord.dr[ds.k];
            break;
        }
        case 'pu-oo-b': {
            if (!w || !BEH.some(b => b[0] === v)) return true;
            if (!o.beh || typeof o.beh !== 'object') o.beh = {};
            const m = o.beh[w] || (o.beh[w] = {});
            const nv = lvlNext(m[v]);
            if (nv) m[v] = nv; else delete m[v];
            if (!Object.keys(m).length) delete o.beh[w];
            if (!Object.keys(o.beh).length) delete o.beh;
            if (ord?.dr) delete ord.dr[`b:${w}:${v}`];
            break;
        }
        case 'pu-oo-r': {
            if (!w || !ROLES.some(r => r[0] === v)) return true;
            if (!o.role || typeof o.role !== 'object') o.role = {};
            if (o.role[w] === v) delete o.role[w]; else o.role[w] = v;
            if (!Object.keys(o.role).length) delete o.role;
            break;
        }
        case 'pu-oo-set': {
            const x = OSETS.find(z => z.id === v) || cfg().osets.find(z => z.id === v);
            if (!x) return true;
            ooApply(o, x.o);
            fresh();
            A.toast?.('info', `Набор «${esc(x.n)}»${sheet ? '' : ' — для новых заказов'}`, '🎬 Заказ сцен', { timeOut: 1500 });
            break;
        }
        case 'pu-oo-rnd': ooApply(o, ooRandom()); fresh(); break;
        case 'pu-oo-zero': for (const k of Object.keys(o)) if (k !== 'hid' && k !== 'rnd') delete o[k]; fresh(); break;
        case 'pu-oo-tab': if (sheet) shopUi.stab = v; else shopUi.tab = v; ui = true; break;
        case 'pu-oo-pc': if (sheet) shopUi.spc = shopUi.spc === w ? '' : w; else shopUi.pc = shopUi.pc === w ? '' : w; ui = true; break;
        case 'pu-oo-more': if (sheet) shopUi.smore = !shopUi.smore; else shopUi.more = !shopUi.more; ui = true; break;
    }
    if (!ui || ord) save();
    if (ord) orderSheet(ord.id, true);
    A.render();
    return true;
}

export async function pultClick(act, el) {
    if (!act.startsWith('pu-')) return false;
    if (OO_ACTS.has(act)) return ooClick(act, el);
    const p = M();
    const v = el?.dataset?.v ?? '';
    const n = Number(el?.dataset?.n);
    const box = el?.closest?.('.lf-pu-sec, .lf-sheet') || document;
    const val = (k) => box.querySelector(`[data-in="${k}"]`)?.value?.trim() || '';
    const done = () => { save(); A.render(); return true; };
    switch (act) {
        case 'pu-on': cfg().on = true; A.saveSettings(); return done();
        case 'pu-lock': p.lock[el.dataset.k] = !p.lock[el.dataset.k]; return done();
        case 'pu-st-pick': stylePickSheet(); return true;
        case 'pu-st-info': { const s = styleById(v); if (s) A.openSheet(`${s.e} ${esc(s.n)}`, styleCardHtml(s)); return true; }
        case 'pu-st-add': {
            if (!styleById(v) || p.styles.some(x => x.id === v)) return true;
            if (p.styles.length >= MAX) { A.toast('info', 'Две надстройки — максимум: убери одну', '◆ Пульт'); return true; }
            p.styles.push({ id: v, power: el.dataset.p || 'mid', who: '' });
            A.closeSheet();
            A.toast('success', `${esc(styleById(v).n)} — держу всю сцену`, '◆ Пульт', { timeOut: 1600 });
            return done();
        }
        case 'pu-st-del': p.styles.splice(n, 1); return done();
        case 'pu-st-pow': if (p.styles[n]) p.styles[n].power = POWERS.some(x => x[0] === v) ? v : 'mid'; return done();
        case 'pu-st-who': if (p.styles[n]) p.styles[n].who = v; return done();
        case 'pu-gold': if (A.openPult && !document.getElementById('lf-dialog')?.open) A.openPult(() => goldSheet(el.dataset.k)); else goldSheet(el.dataset.k); return true;
        case 'pu-gold-set': { const g = goldList().find(x => x.id === el.dataset.id); if (g) p.gold[el.dataset.k] = A.cut(g.text, 900); A.closeSheet(); A.toast('success', 'Образец задан — уйдёт модели, когда манера просядет', '◆ Пульт', { timeOut: 1800 }); return done(); }
        case 'pu-gold-x': delete p.gold[el.dataset.k]; return done();
        case 'pu-gn-pick': genrePickSheet(); return true;
        case 'pu-gn-info': { const G = genreById(v); if (G) A.openSheet(`${G.e} ${esc(G.n)}`, genreCardHtml(G)); return true; }
        case 'pu-gn-set': p.genre = { id: v, phase: '', at: A.lastAiIndex(), len: 24 }; A.closeSheet(); return done();
        case 'pu-gn-del': p.genre = null; return done();
        case 'pu-gn-ph': if (p.genre) p.genre.phase = v; return done();
        case 'pu-gn-gun': {
            const g = genreNow();
            if (!g) return true;
            const G = genreById(g.id);
            const gun = arcGunAdd(G.el.hooks[0], G.el.d.slice(0, 140));
            if (gun) { g.gun = true; A.toast('success', `🔫 «${esc(G.el.n)}» — в Сюжетке`, '◆ Пульт', { timeOut: 1800 }); }
            return done();
        }
        case 'pu-tone-zero': for (const t of TONES) toneSet(t.id, 0, true); try { syncBody(); } catch { /* */ } return done();
        case 'pu-tone-info': toneInfoSheet(); return true;
        case 'pu-hw': dramaPultSet('want', v, true); return done();
        case 'pu-hk': dramaPultSet('kind', v, true); return done();
        case 'pu-hp': dramaPultSet('pause', v === '1', true); return done();
        case 'pu-calm': armOnce('calm'); A.render(); return true;
        case 'pu-order': case 'pu-order3': {
            let soon = [];
            try { soon = calSoon(21).slice(0, 3); } catch { /* */ }
            if (!soon.length) return true;
            const when = (e) => `${e.title}${e.d ? ` (${e.d.slice(8, 10)}.${e.d.slice(5, 7)}${e.time ? `, ${e.time}` : ''})` : ''}`;
            if (act === 'pu-order') { const e = soon[n]; if (!e) return true; orderAdd({ kind: 'cal', title: e.title, body: when(e), o: p.oo }); }
            else orderAdd({ kind: 'cal3', title: 'одно из трёх ближайших', body: soon.map((e, k) => `${k + 1}) ${when(e)}`).join('; '), o: p.oo });
            return done();
        }
        case 'pu-order-x': case 'pu-ord-x': {
            const id = el?.dataset?.id;
            p.orders = id ? p.orders.filter(o => o.id !== id) : [];
            if (act === 'pu-ord-x' && el?.closest?.('.lf-sheet')) A.closeSheet?.();
            return done();
        }
        case 'pu-ord-clear': p.orders = []; return done();
        case 'pu-omode': p.omode = v === 'queue' ? 'queue' : 'all'; return done();
        case 'pu-oseq': p.oseq = !p.oseq; return done();
        case 'pu-oo-open': shopUi.opts = !shopUi.opts; A.render(); return true;
        case 'pu-oo-hid': p.oo.hid = !p.oo.hid; return done();
        case 'pu-oo-auto': p.oo.rnd = !p.oo.rnd; return done();
        case 'pu-oo-save': {
            const name = val('pu-oo-name');
            if (!name) { A.toast?.('warning', 'Назови набор', '🎬 Заказ сцен'); return true; }
            const o = ooPlain(p.oo);
            if (!Object.keys(o).length) { A.toast?.('info', 'Набор пуст — сначала покрути параметры', '🎬 Заказ сцен', { timeOut: 2200 }); return true; }
            cfg().osets.push({ id: `s${Date.now().toString(36)}`, n: `★ ${name.slice(0, 30)}`, o });
            if (cfg().osets.length > 16) cfg().osets.shift();
            A.saveSettings();
            A.toast?.('success', `Набор «${esc(name.slice(0, 30))}» — в наборах`, '🎬 Заказ сцен', { timeOut: 1800 });
            A.render();
            return true;
        }
        case 'pu-oo-setx': cfg().osets = cfg().osets.filter(x => x.id !== v); A.saveSettings(); A.render(); return true;
        case 'pu-ord-own': {
            const t = val('pu-ord-own');
            if (!t) { A.toast?.('info', 'Напиши, что должно случиться', '🎬 Заказ сцен', { timeOut: 2000 }); return true; }
            if (!orderAdd({ kind: 'own', title: `✍ ${A.cut(t, 60)}`, body: t, o: p.oo })) return true;
            A.toast?.('info', 'Своя сцена — в следующем ответе', '🎬 Заказ сцен', { timeOut: 2400 });
            return done();
        }
        case 'pu-ord-ed': shopUi.spc = ''; shopUi.smore = false; orderSheet(el.dataset.id); return true;
        case 'pu-ord-save': case 'pu-ord-peek': case 'pu-ord-up': case 'pu-ord-reroll': {
            const o = p.orders.find(x => x.id === el.dataset.id);
            if (!o) return true;
            sheetGrab(o, el);   // всё, что уже набрано в листе, — сначала в заказ
            if (act === 'pu-ord-peek') { o.hid = false; o.ohid = false; }
            if (act === 'pu-ord-up') { const i = p.orders.indexOf(o); if (i > 0) { p.orders.splice(i, 1); p.orders.splice(i - 1, 0, o); } }
            if (act === 'pu-ord-reroll') { delete o.roll; delete o.dr; A.toast?.('info', 'Кубик бросится заново — на свайпе этого ответа', '🎲 Заказ сцен', { timeOut: 2400 }); }
            save();
            if (act === 'pu-ord-save') { A.closeSheet?.(); A.render(); } else { orderSheet(o.id, true); A.render(); }
            return true;
        }
        case 'pu-shop': shopUi.sec = shopUi.sec === v ? '' : v; A.render(); return true;
        case 'pu-shop-go': {
            const all = v === '*';
            const sec = all ? null : SHOP.find(x => x.id === v);
            if (!all && !sec) return true;
            let pick = null;
            if (all) pick = shopAll()[Math.floor(Math.random() * shopAll().length)];
            else { const x = n >= 0 ? sec.items[n] : sec.items[Math.floor(Math.random() * sec.items.length)]; if (x) pick = { sec, x }; }
            if (!pick) return true;
            const rnd = n < 0;
            const hid = rnd && !!p.oo.hid;
            if (!orderAdd({ kind: 'shop', title: `${pick.sec.ico} ${pick.x.title}`, body: shopText(pick.x, is40()), o: p.oo, hid })) return true;
            shopUi.sec = '';
            A.toast?.('info', hid ? 'Сюрприз из магазина — в следующем ответе' : `«${pick.x.title}» — ${pending().length > 1 && p.omode === 'queue' ? 'в очередь' : 'в следующем ответе'}`, '🎬 Заказ сцен', { timeOut: 3000 });
            return done();
        }
        case 'pu-arc-go': A.openHub?.('scene'); return true;
        case 'pu-arc-pace': arcPultSet('pace', v); A.render(); return true;
        case 'pu-arc-hold': arcPultSet('hold', Number(v)); A.render(); return true;
        case 'pu-arc-sur': arcPultSet('surprise', !arcPultInfo()?.surprise); A.render(); return true;
        case 'pu-arc-sa': { const t = val('pu-arc-sub'); if (t) arcPultSet('sub-add', t); A.render(); return true; }
        case 'pu-arc-sd': arcPultSet('sub-done', v); A.render(); return true;
        case 'pu-arc-sx': arcPultSet('sub-del', v); A.render(); return true;
        case 'pu-beh': {
            const who = el.dataset.who;
            if (!who || !BEH.some(b => b[0] === v)) return true;
            p.beh[who] = p.beh[who] || {};
            const nv = lvlNext(p.beh[who][v]);   // 0.99: … → сильно → 🎲 → снять
            if (nv) p.beh[who][v] = nv; else delete p.beh[who][v];
            if (!Object.keys(p.beh[who]).length) delete p.beh[who];
            if (p.behR?.m) delete p.behR.m[`${who}|${v}`];
            return done();
        }
        case 'pu-beh-pc': { const who = el.dataset.who; const c = cast(); const cur = shopUi.gpc ?? (c.length === 1 ? c[0] : ''); shopUi.gpc = cur === who ? '' : who; A.render(); return true; }
        case 'pu-roll': {
            const what = val('pu-roll-what');
            if (!what) { A.toast('warning', 'Напиши, что пробуешь', '🎲 d20'); return true; }
            const r = rollNow(what, Number(v) || 12);
            A.toast(r.out === 'crit' || r.out === 'ok' ? 'success' : r.out === 'part' ? 'info' : 'warning', `Выпало <b>${r.r}</b> — ${esc(OUT[r.out][0])}. Модель сыграет это в следующем ответе.`, '🎲 d20', { timeOut: 3500, escapeHtml: false });
            A.render();
            return true;
        }
        case 'pu-roll-x': p.roll = null; return done();
        case 'pu-temp': {
            const text = val('pu-temp');
            if (!text) { A.toast('warning', 'Напиши указание своими словами', '◆ Пульт'); return true; }
            p.temp.push({ id: Date.now().toString(36), text: text.slice(0, 240), turns: Number(v) || 0, u0: null });
            if (p.temp.length > 6) p.temp.splice(0, p.temp.length - 6);
            return done();
        }
        case 'pu-temp-x': p.temp = p.temp.filter(x => x.id !== v); return done();
        case 'pu-m-ask': {
            const req = val('pu-m-req');
            await A.withBusy(el, async () => { const r = await askMaster(req); p.master = { req, ...r, at: Date.now() }; }, 'Мастер думает…');
            A.saveMeta(); A.render();
            return true;
        }
        case 'pu-m-pick': { const x = p.master?.list?.[n]; if (x) x.off = !x.off; A.saveMeta(); A.render(); return true; }
        case 'pu-m-apply': {
            const list = (p.master?.list || []).filter(x => !x.off);
            for (const x of list) { try { applyProposal(x); } catch (e) { console.warn('[Life] мастер', e); } }
            p.master = null;
            A.toast('success', list.length ? `Применила: ${list.map(x => x.label.toLowerCase()).join(', ')}` : 'Ничего не отмечено', '◆ Мастер', { timeOut: 2000 });
            return done();
        }
        case 'pu-pr': { const pr = presetById(v); if (pr) { applyPreset(pr); A.toast('success', `«${esc(pr.n)}» на пульте`, '◆ Пульт', { timeOut: 1600 }); } A.render(); return true; }
        case 'pu-pr-save': { const name = val('pu-pr-name'); if (!name) { A.toast('warning', 'Назови пресет', '◆ Пульт'); return true; } cfg().presets.push(snapshot(name)); if (cfg().presets.length > 24) cfg().presets.shift(); A.saveSettings(); A.render(); return true; }
        case 'pu-pr-del': cfg().presets = cfg().presets.filter(x => x.id !== v); for (const k of Object.keys(cfg().era)) if (cfg().era[k] === v) delete cfg().era[k]; A.saveSettings(); A.render(); return true;
        case 'pu-reset': {
            p.styles = []; p.genre = null; p.beh = {}; p.temp = []; p.roll = null; p.orders = []; p.strict = null; p.master = null; p.preset = '';
            for (const t of TONES) toneSet(t.id, 0, true);
            dramaPultSet('want', '', true); dramaPultSet('kind', '', true); dramaPultSet('pause', false, true);
            try { syncBody(); } catch { /* */ }
            return done();
        }
    }
    return false;
}

/** Поля пульта (change): ползунки тона, тумблеры, пресет эпохи. true — обработано. */
export function pultInput(el) {
    const k = el?.dataset?.in || '';
    if (!k.startsWith('pu-')) return false;
    if (k === 'pu-tone') { toneSet(el.dataset.k, Number(el.value)); A.render(); return true; }
    if (k === 'pu-notes') { cfg().notes = !!el.checked; A.saveSettings(); A.updatePrompt(); return true; }
    if (k === 'pu-check') { cfg().check = !!el.checked; A.saveSettings(); A.updatePrompt(); A.render(); return true; }
    if (k === 'pu-gn-el') { const g = genreNow(); if (g) { g.el = !!el.checked; save(); } A.render(); return true; }
    if (k === 'pu-era') { if (el.value) cfg().era[el.dataset.k] = el.value; else delete cfg().era[el.dataset.k]; A.saveSettings(); return true; }
    return false;
}

// ───────────── под постом: манера просела два раза ─────────────

export function paintPult(el, id) {
    const old = el.querySelector(':scope .lf-pult-miss');
    if (!A?.hasChat?.() || !pultOn() || !cfg().check || id !== A.lastAiIndex()) { old?.remove(); return; }
    const p = M();
    const tw = p.missX === id ? [] : twiceAt(id);
    if (!tw.length) { old?.remove(); return; }
    const names = tw.map(k => cardByKey(k)?.name).filter(Boolean);
    const html = `<div class="lf-pult-miss lf-slip lf-own"><span class="lf-slip-chip">◆ <b>Манера просела два ответа подряд:</b> ${esc(names.join(', '))}
        <button data-act="pu-gold" data-k="${esc(tw[0])}">☆ образец</button><button class="main" data-act="pu-strict" data-k="${esc(tw[0])}" data-mes="${id}">✎ в стиле</button><button data-act="pu-miss-x" data-mes="${id}">×</button></span></div>`;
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

/** Клики в чате (под постом). */
export async function pultChatClick(act, el) {
    if (!['pu-strict', 'pu-miss-x', 'pu-gold'].includes(act)) return false;
    const p = M();
    const id = Number(el.dataset.mes);
    if (act === 'pu-miss-x') { p.missX = id; A.saveMeta(); A.paintSoon?.(); return true; }
    if (act === 'pu-gold') { if (A.openPult) A.openPult(() => goldSheet(el.dataset.k)); return true; }
    p.strict = { key: el.dataset.k, at: id, used: false };
    A.saveMeta();
    if (!swipeLast(id)) A.toast('info', 'Свайпни этот пост — новый вариант пойдёт строго по карточке', '◆ Пульт', { timeOut: 3000 });
    return true;
}

/** Строка для язычка: что держит пульт, тап — открыть. */
export function pultNowHtml() {
    if (!A?.hasChat?.() || !pultOn()) return '';
    const p = M();
    const g = genreNow();
    const parts = p.styles.map(x => { const s = styleById(x.id); return s ? `${s.e} ${esc(s.n)} · ${powerWord(x.power)}` : ''; }).filter(Boolean);
    if (g) parts.push(`${genreById(g.id).e} ${esc(genreById(g.id).n)}`);
    return `<button class="cc-chip lf-pult-now" data-cc="pult">◆ ${parts.length ? parts.join(' · ') : 'Пульт мастера — стиль, жанр, тон, d20, мастер'}</button>`;
}
