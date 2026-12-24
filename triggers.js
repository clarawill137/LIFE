// Триггеры. У Баки — русские кодовые слова, холод и крио, фиксация рук; у Хеди — Красная комната (и своё — руками).
// Сработало в посте (слово в тексте или Летописец увидел) — реакция по-настоящему, по силе ступени:
// 3 — эпизод (диссоциация, бой или бегство), 2 — сильная реакция, но держится, 1 — вздрагивает и переводит дух.
// Эпизоды пишутся; со временем и с поддержкой триггер слабеет — ступенька вниз (как «Прожитое»).
// 1.0: эпохи. Список — свой у каждой эпохи (ключ облика, как у «Жизни»): записанное в основной ролке — её.
// В чате прошлой эпохи список заводится сам из того, что к этим годам уже случилось (from — год, с которого
// триггер есть: у Баки — с Гидры, 1945; у Хеди — после Красной комнаты, по её личному времени), дальше — руками.

import { trigLuck } from './luck.js';
import { hurtLevel } from './hurt.js';
import { lifeKey } from './sim.js';
import { lifeYear } from './era.js';
import { pastEra } from './scope.js';
import { coreReady } from './lore.js';
import { moodNow } from './mood.js';
import { hereNow } from './hudkit.js';
let A = null;
export function initTriggers(api) { A = api; }

const esc = (v) => A.esc(v);
const DAY = 864e5;
const WILLING = /фиксац|наручник|связ|ремн/i;
export const LVL = ['отпустило', 'вздрагивает, переводит дух', 'сильная реакция, но держится', 'эпизод: диссоциация, бой или бегство'];

// 1.11: слова — с начала слова и с любым окончанием; «!» в конце — только целиком; * — любое окончание посередине.
// need — сколько РАЗНЫХ слов должно прозвучать подряд: кодовые слова действуют цепочкой. Раньше хватало одного, и в русском
// тексте «девять», «рассвет», «желание» или «печь» включали эпизод посреди завтрака.
const SEED = {
    bucky: [
        { from: 1945, t: 'Русские кодовые слова', need: 3, words: 'желание!|ржав|семнадцат|рассвет|печь!|девят|добросердечн|возвращени* на родину|грузов* вагон|longing|rusted|seventeen|daybreak|furnace|nine|benign|homecoming|freight car', lvl: 3, how: 'голос из головы, тело вспоминает раньше разума: застывает, взгляд пустеет — или бросается' },
        { from: 1945, t: 'Холод и крио', words: 'крио|капсул* заморозк|морозильн* камер|ледян* вод|обледен|cryo', lvl: 2, how: 'дыхание сбивается, мерещится стекло капсулы, тянет уйти в тепло' },
        { from: 1945, t: 'Фиксация рук', words: 'наручник|связа* рук|фиксатор|ремн* на запясть|пристегн* к кресл|кресл* для обнулен|обнулен', lvl: 3, how: 'рвёт фиксацию любой ценой, металлическая рука ломает всё' },
    ],
    hedy: [
        { from: 2003, t: 'Красная комната', words: 'красн* комнат|red room|дрейков|мадам б|выпускн* церемон|балетн* класс', lvl: 2, how: 'холодеет, лицо становится маской, тело встаёт в стойку' },
    ],
};
// «слово|слово*» ⇄ регулярка. \\w и \\b в JS кириллицы не видят: «красн\\w* комнат» не ловила «Красная комната» никогда.
const L = '[а-яёa-z0-9]';
export const wordsToRe = (words) => String(words || '').split('|').map(w => w.trim()).filter(Boolean).map(w => {
    const exact = w.endsWith('!');
    const body = (exact ? w.slice(0, -1) : w).replace(/[.+?^${}()[\]\\]/g, '\\$&').replace(/\*/g, `${L}*`);
    return `(?<!${L})${body}${exact ? `(?!${L})` : ''}`;
}).join('|');
export const reToWords = (re) => String(re || '').split('|').map(r => {
    const x = fixCyr(r), exact = x.endsWith(`(?!${L})`);
    return (exact ? x.slice(0, -(L.length + 4)) : x).replace(`(?<!${L})`, '').split(`${L}*`).join('*').replace(/\\([.+?^${}()[\]\\])/g, '$1') + (exact ? '!' : '');
}).join('|');
/** Старые записи: \\w* и \\b — так, чтобы видели кириллицу. */
const fixCyr = (r) => String(r || '').replace(/\\w\*/g, `${L}*`).replace(/^\\b|(?<=\|)\\b/g, `(?<!${L})`).replace(/\\b/g, `(?!${L})`);
for (const x of [...SEED.bucky, ...SEED.hedy]) { x.re = wordsToRe(x.words); delete x.words; }
// посев до 1.11 уже лежит в настройках — узнаём его по точному тексту и читаем по-новому
const OLD_SEED = new Map([
    ['желание|ржав|семнадцат|рассвет|(?<![а-яёa-z0-9])печь(?![а-яёa-z0-9])|девять|добросердечн|возвращение на родину|грузов\\w* вагон|longing|rusted|furnace|daybreak|benign|homecoming|freight car', SEED.bucky[0]],
    ['крио|криокамер|капсул\\w* заморозк|морозильн|ледян\\w* вод|обледен|cryo', SEED.bucky[1]],
    ['наручник|связа\\w* рук|фиксатор|ремн\\w* на запясть|пристегн\\w* к кресл|кресл\\w* для обнулен|обнулен', SEED.bucky[2]],
    ['красн\\w* комнат|red room|дрейков|мадам б|выпускн\\w* церемон|балетн\\w* класс', SEED.hedy[0]],
]);
const NEAR = 140;   // цепочка — в пределах фразы-двух
/** Как триггер читать сейчас: { re, need }. */
function spec(tr) {
    const seed = OLD_SEED.get(tr.re);
    return { re: seed ? seed.re : fixCyr(tr.re), need: Math.max(1, Number(tr.need) || seed?.need || 1) };
}

function cfg() {
    const s = A.settings();
    if (!s.trig || typeof s.trig !== 'object') s.trig = {};
    const c = s.trig;
    if (c.on === undefined) c.on = true;
    if (!c.list || typeof c.list !== 'object') c.list = {};      // имя → [{ id, t, re, lvl, how }]
    if (!c.seeded) seed(c);
    return c;
}
export const trigOn = () => cfg().on !== false;

function seed(c) {
    let names = [];
    try { names = [A.ctx().name1, ...A.groupMembers()].map(A.canonName).filter(Boolean); } catch { /* */ }
    if (!names.length) return;
    c.seeded = 1;
    const bucky = names.find(n => /баки|bucky|барнс|barnes/i.test(n));
    const hedy = names.find(n => /^(хеди|hedy|ядвига)/i.test(n));
    let k = 0;
    if (bucky && !c.list[bucky]) c.list[bucky] = SEED.bucky.map(x => ({ id: `t${++k}`, ...x }));
    if (hedy && !c.list[hedy]) c.list[hedy] = SEED.hedy.map(x => ({ id: `t${++k}`, ...x }));
    A.saveSettings();
}

/** Состояние триггеров в этом чате: id → { lvl, work, eps: [{ mes, at, t, coped }] } */
function M() {
    const cm = A.chatMeta();
    if (!cm.trig || typeof cm.trig !== 'object') cm.trig = {};
    const m = cm.trig;
    if (!m.st || typeof m.st !== 'object') m.st = {};
    return m;
}
function stOf(who, tr) {
    const k = `${A.canonName(who)}|${tr.id}`;
    const m = M();
    if (!m.st[k]) m.st[k] = { lvl: tr.lvl, work: 0, eps: [], steps: [] };
    return m.st[k];
}

const tKey = (who) => { try { return String(lifeKey(who)); } catch { return A.canonName(who) || who; } };

/** Посев для прошлой эпохи: что из канона к этим годам уже было (from ≤ год его жизни). */
function eraSeed(who) {
    const kind = /баки|bucky|барнс|barnes/i.test(who) ? 'bucky' : /^(хеди|hedy|ядвига)/i.test(A.canonName(who)) ? 'hedy' : '';
    if (!kind) return [];
    const y = lifeYear(who);
    let k = 0;
    return SEED[kind].filter(x => !y || !x.from || y >= x.from).map(x => ({ id: `t${++k}`, ...x }));
}

/** Список триггеров человека в этой эпохе; make — завести пустой, если его нет. */
function listFor(who, make = false) {
    const c = cfg();
    const k = tKey(who);
    if (k.includes('@')) {
        if (!Array.isArray(c.list[k])) {
            // Реестр эпохи ещё не прочитан (личное время персоны неизвестно) — показать посев, но не записывать
            if (!coreReady() && !make) return eraSeed(who);
            c.list[k] = eraSeed(who);
            try { A.saveSettings(); } catch { /* */ }
        }
        return c.list[k];
    }
    const kk = Object.keys(c.list).find(n => !n.includes('@') && A.sameName(n, who));
    if (kk) return c.list[kk];
    if (!make) return [];
    c.list[A.canonName(who) || who] = [];
    return c.list[A.canonName(who) || who];
}
export function listOf(who) { return listFor(who); }

/** Все триггеры чата: [кто, триггер]. В основной ролке — как было (все записи без эпохи), в прошлой — свои у тех, кто в чате. */
function allPairs() {
    const out = [];
    if (!pastEra()) {
        for (const [who, list] of Object.entries(cfg().list)) if (!who.includes('@')) for (const tr of list || []) out.push([who, tr]);
        return out;
    }
    const cast = [];
    const add = (n) => { n = A.canonName(n); if (n && !cast.some(x => A.sameName(x, n))) cast.push(n); };
    try { add(A.ctx().name1); } catch { /* */ }
    try { for (const n of A.groupMembers()) add(n); } catch { /* */ }
    for (const n of cast) for (const tr of listFor(n)) out.push([n, tr]);
    return out;
}

const reMemo = new Map();
const rx = (src, f = 'i') => { const k = `${f}:${src}`; if (!reMemo.has(k)) { if (reMemo.size > 400) reMemo.clear(); let r = null; try { r = src ? new RegExp(src, f) : null; } catch { /* битая запись */ } reMemo.set(k, r); } return reMemo.get(k); };
/** Что сказано вслух: реплики с тире, «…», "…". */
export function aloud(t) {
    const out = [];
    for (const line of String(t || '').split(/\n+/)) {
        if (/^\s*[—–-]\s/.test(line)) { out.push(line); continue; }
        for (const m of line.matchAll(/«([^«»]{2,600})»|"([^"]{2,600})"|“([^“”]{2,600})”/g)) out.push(m[1] || m[2] || m[3]);
    }
    return out.join('\n');
}
/** Нашлось ли в тексте: слово — или цепочка из need разных слов, по порядку и рядом. → что прозвучало или ''. */
export function trigHit(tr, text) {
    const { re, need } = spec(tr);
    // слово показываем целиком, а не до конца основы: «Ржавый», а не «Ржав»
    const whole = (at, w) => w + (/^[а-яёa-z0-9]+/i.exec(text.slice(at + w.length)) || [''])[0];
    if (need < 2) { const r = rx(re), m = r ? text.match(r) : null; return m ? whole(m.index, m[0]) : ''; }
    const hits = [];
    re.split('|').forEach((alt, k) => { const r = rx(alt, 'gi'); if (r) for (const m of text.matchAll(r)) hits.push({ at: m.index, k, w: whole(m.index, m[0]) }); });
    hits.sort((a, b) => a.at - b.at);
    for (let i = 0; i < hits.length; i++) {
        const run = [hits[i]];
        for (let j = i + 1; j < hits.length && hits[j].at - hits[i].at <= NEAR; j++) if (hits[j].k > run[run.length - 1].k) run.push(hits[j]);
        if (run.length >= need) return run.map(x => x.w).join('… ');
    }
    return '';
}

function storyT(i) {
    const chat = A.chatArr();
    for (let j = Math.min(i, chat.length - 1); j >= 0; j--) {
        const ts = chat[j]?.horae_meta?.timestamp;
        if (ts?.story_date) { const d = A.parseDate(ts.story_date); if (d && !isNaN(d)) return d.getTime(); }
    }
    return null;
}

/** Время лечит: каждые 45 дней истории без эпизодов — немного «работы». */
function timeHeal(st, now) {
    if (now == null || !st.eps.length) return;
    const last = st.eps[st.eps.length - 1].at;
    if (last == null) return;
    const quiet = Math.floor((now - last) / (45 * DAY));
    if (quiet > (st.quiet || 0)) { st.work += quiet - (st.quiet || 0); st.quiet = quiet; stepDown(st); }
}
function stepDown(st) {
    while (st.lvl > 0 && st.work >= 3) {
        st.work -= 3;
        st.lvl -= 1;
        st.steps.push({ lvl: st.lvl, at: Date.now() });
    }
}

// ───────────── что сработало в тексте ─────────────

function hitsIn(text, onlyWho = null) {
    const t = A.plainText ? A.plainText(text) : String(text || '');
    const out = [];
    let said = null;
    for (const [who, tr] of allPairs()) {
        if (onlyWho && !A.sameName(who, onlyWho)) continue;
        // своё у игрока — только сказанное вслух: о чём она думает, персонажи не слышат, а реакцию пишет она сама
        const word = trigHit(tr, A.sameName(who, A.canonName(A.ctx().name1)) ? (said ??= aloud(t)) : t);
        if (word) out.push({ who, tr, word });
    }
    return out;
}

const hitMemo = new Map();
/** 1.17.1, кубикам: какие триггеры звучат в посте u по нынешнему списку — старый бросок мог остаться от слова, которое им уже не считается. */
export function trigHits(u) {
    if (!A?.hasChat?.() || !trigOn()) return [];
    const mes = A.chatArr()[u]?.mes || '';
    const k = `${u}:${A.hash(mes)}`;
    const hit = hitMemo.get(k);
    if (hit && Date.now() - hit.at < 15000) return hit.v;
    const v = hitsIn(mes).map(h => ({ who: h.who, word: h.word }));
    if (hitMemo.size > 60) hitMemo.clear();
    hitMemo.set(k, { at: Date.now(), v });
    return v;
}

function userIndexFor(type) {
    const chat = A.chatArr();
    let end = chat.length - 1;
    if (type === 'swipe') end = chat.length - 2;
    for (let i = end; i >= 0; i--) { const m = chat[i]; if (!m || m.is_system) continue; return m.is_user ? i : -1; }
    return -1;
}

// ───────────── заметка модели ─────────────

export function trigPrompt(type) {
    if (!A?.hasChat?.() || !trigOn() || type === 'quiet' || type === 'impersonate') return '';
    const here = hereNow(A);
    const user = A.canonName(A.ctx().name1);
    const live = allPairs().filter(([who]) => !here.length || here.some(h => A.sameName(h, who)));
    if (!live.length) return '';
    const now = storyT(A.chatArr().length - 1);
    for (const [who, tr] of live) timeHeal(stOf(who, tr), now);
    // что сработало прямо сейчас — в посте игрока, на который отвечают
    const ui = userIndexFor(type || 'normal');
    const hot = ui >= 0 ? hitsIn(A.chatArr()[ui]?.mes || '').filter(h => !here.length || here.some(x => A.sameName(x, h.who))) : [];
    // 1.11: нежность и близость — список больных мест не напоминаем: модель тут же начинала его отыгрывать
    let soft = false, warm = false;
    try { const md = moodNow(), v = md?.manual || md?.auto || ''; soft = !!md?.intimOn || v === 'intim'; warm = soft || !!md?.bondOn || ['tender', 'comfort'].includes(v); } catch { /* */ }
    const parts = [];
    for (const h of hot) {
        const st = stOf(h.who, h.tr);
        if (!st.lvl) continue;
        const mine = A.sameName(h.who, user);
        if (soft && WILLING.test(`${h.tr.t} ${h.word}`)) continue;   // 1.11: в близости фиксация — по уговору, это не триггер
        // код-мозг: нервы сырые (недосып, боль, накопилось) — то же слово бьёт на ступень сильнее
        let raw = false;
        try { raw = !mine && !!globalThis.LifeBrain?.raw?.(h.who); } catch { /* */ }
        // 0.93: сила реакции — кубиком вокруг ступени (рядом свой человек — легче, сырые нервы и раны — тяжелее)
        let hurtNow = 0;
        try { hurtNow = hurtLevel(h.who); } catch { /* */ }
        const dice = trigLuck(ui, h.who, h.word, st.lvl, { support: here.filter(x => !A.sameName(x, h.who)).length > 0, raw, hurt: hurtNow >= 2 });
        const lvl = dice.lvl;
        parts.push(mine
            ? `в посте прозвучало «${h.word}» — триггер ${A.shortName(h.who)} (${h.tr.t})${dice.why ? ` (${dice.why}: ${LVL[lvl]})` : ''}; её реакцию пишет она сама — персонажи замечают внешнее и реагируют`
            : `в посте прозвучало «${h.word}» — триггер ${A.shortName(h.who)} (${h.tr.t}), сила сейчас: ${LVL[lvl]}${dice.why ? ` (${dice.why})` : ''}${lvl > st.lvl && raw ? ' — нервы сейчас сырые, бьёт сильнее обычного' : ''}. ${h.tr.how ? `Как это у него: ${h.tr.how}.` : ''} Сыграй реакцию по-настоящему, без мелодрамы и без мгновенного «всё в порядке»`);
    }
    const quiet = warm && !parts.length ? [] : live.filter(([who, tr]) => stOf(who, tr).lvl > 0 && !A.sameName(who, user)).map(([who, tr]) => `${A.shortName(who)} — ${tr.t.toLowerCase()} (${LVL[stOf(who, tr).lvl]}${spec(tr).need > 1 ? '; только цепочкой, подряд — одно такое слово в обычной речи ничего не значит' : ''})`);
    if (!parts.length && !quiet.length) return '';
    return `[Триггеры${parts.length ? ` — СРАБОТАЛО: ${parts.join('; ')}.` : '.'}${quiet.length ? ` ${parts.length ? 'Всё, ' : ''}что задевает в этой сцене: ${quiet.join('; ')} — не дёргай без нужды, но если задело — реакция настоящая, по силе.` : ''}]`;
}

// ───────────── Летописец: эпизоды ─────────────

const RULE = `
trig — эпизоды триггеров в ЭТОМ посте (по списку «Триггеры»): [{"id":"t2","who":"имя","t":"что случилось, 5–14 слов","coped":true}]. coped — справился (сам или с поддержкой, проговорили, успокоили), false — эпизод накрыл. Только если в посте триггер правда сработал. Кодовые слова — эпизод, только когда звучала сама цепочка; одно «девять», «рассвет» или «печь» в обычной речи — не эпизод. Нечего — [].`;

export function trigChron() {
    if (!A?.hasChat?.() || !trigOn()) return null;
    const rows = allPairs().map(([who, tr]) => `[${tr.id}] ${who} — ${tr.t}`);
    if (!rows.length) return null;
    return { key: '"trig": []', rule: RULE, tokens: 80, input: `Триггеры: ${rows.join('; ')}` };
}

export function trigAfterPost(i, j, m) {
    if (!trigOn()) return;
    const at = storyT(i);
    // свайп — откатить эпизоды этого поста
    for (const st of Object.values(M().st)) {
        const had = st.eps.filter(e => e.mes === i);
        if (!had.length) continue;
        st.eps = st.eps.filter(e => e.mes !== i);
        for (const e of had) {
            if (e.stepped) { st.lvl = Math.min(3, st.lvl + e.stepped); st.steps.splice(-e.stepped); st.work += 3 * e.stepped; }
            st.work = Math.max(0, st.work - (e.coped ? 1 : 0.5));
        }
    }
    const seen = new Set();
    const add = (who, tr, t, coped) => {
        const st = stOf(who, tr);
        const k = `${A.canonName(who)}|${tr.id}`;
        if (seen.has(k)) return;
        seen.add(k);
        const e = { mes: i, at, t: String(t || '').slice(0, 120), coped: !!coped };
        st.eps.push(e);
        if (st.eps.length > 40) st.eps.splice(0, st.eps.length - 40);
        st.work += coped ? 1 : 0.5;
        st.quiet = 0;
        const before = st.lvl;
        stepDown(st);
        if (st.lvl < before) e.stepped = before - st.lvl;
    };
    for (const r of Array.isArray(j?.trig) ? j.trig : []) {
        const pair = allPairs().find(([w, tr]) => tr.id === String(r?.id || '') && (!r.who || A.sameName(w, r.who)));
        if (pair) add(pair[0], pair[1], r.t, r.coped === true || r.coped === 'true');
    }
    A.saveMeta();
}

/** Мост: что сработало в посте i — [{ who, t, coped, lvl }]; lvl — сила реакции на тот момент (1–3). */
export function trigAt(i) {
    const out = [];
    try {
        if (!A?.hasChat?.() || !trigOn()) return out;
        for (const [who, tr] of allPairs()) {
            const st = M().st[`${A.canonName(who)}|${tr.id}`];
            const e = st?.eps?.find(x => x.mes === i);
            if (!e) continue;
            const later = st.eps.filter(x => x.mes >= i).reduce((a, x) => a + (x.stepped || 0), 0);
            out.push({ who: A.canonName(who), t: e.t || tr.t, coped: !!e.coped, lvl: Math.max(1, Math.min(3, (st.lvl || 0) + later)) });
        }
    } catch { /* */ }
    return out;
}

// ───────────── вид: Персонаж → Жизнь → Психика ─────────────

export function trigHtml(who) {
    if (!A?.hasChat?.()) return '';
    const list = listOf(who);
    const N = esc(who);
    const dots = (l) => `<i class="lf-tr-l">${[1, 2, 3].map(k => `<b class="${k <= l ? 'on' : ''}"></b>`).join('')}</i>`;
    return `${A.sec('Триггеры', list.length ? `${list.length}` : '')}
    ${list.length ? `<div class="lf-tr">${list.map(tr => {
        const st = stOf(who, tr);
        const last = st.eps[st.eps.length - 1];
        return `<div class="lf-tr-r">
            <div class="lf-tr-h"><b>${esc(tr.t)}</b>${dots(st.lvl)}<button data-act="trg-edit" data-name="${N}" data-id="${tr.id}">${A.icon('pencil')}</button></div>
            <small>${esc(LVL[st.lvl])}${st.eps.length ? ` · эпизодов: ${st.eps.length}` : ''}${st.steps.length ? ` · ступенек вниз: ${st.steps.length}` : ''}</small>
            ${last ? `<em>${esc(last.t || 'эпизод')}${last.coped ? ' — справился' : ''}</em>` : ''}
            <div class="lf-tr-b"><button data-act="trg-down" data-name="${N}" data-id="${tr.id}">ступенька вниз</button><button data-act="trg-up" data-name="${N}" data-id="${tr.id}">сильнее</button></div>
        </div>`;
    }).join('')}</div>` : '<div class="lf-hint">Триггеров нет.</div>'}
    <button class="lf-btn ghost full" data-act="trg-edit" data-name="${N}" data-id="">${A.icon('plus')} Триггер</button>`;
}

export function trigClick(act, el) {
    if (!act.startsWith('trg-')) return false;
    const c = cfg();
    const who = el.dataset.name;
    const list = listFor(who, true);
    const tr = list.find(x => x.id === el.dataset.id);
    const done = () => { A.saveSettings(); A.saveMeta(); A.updatePrompt(); A.render(); return true; };
    switch (act) {
        case 'trg-down': if (tr) { const st = stOf(who, tr); if (st.lvl > 0) { st.lvl--; st.steps.push({ lvl: st.lvl, at: Date.now(), me: true }); } } return done();
        case 'trg-up': if (tr) { const st = stOf(who, tr); st.lvl = Math.min(3, st.lvl + 1); } return done();
        case 'trg-edit': {
            const x = tr || { t: '', re: '', lvl: 2, how: '' };
            A.openSheet(`${A.icon('zap')} Триггер · ${esc(A.shortName(who))}`, `
                <div class="lf-field"><label>Что</label><input type="text" data-in="trg-t" value="${esc(x.t)}" placeholder="Холод и крио"></div>
                <div class="lf-field"><label>Слова в тексте (через |)</label><input type="text" data-in="trg-re" value="${esc(reToWords(spec(x).re))}" placeholder="крио|ледян* вод|печь!"></div>
                <div class="lf-hint">Ловится с начала слова, окончание любое: «крио» — и «криокамера». * — любое окончание посередине, ! в конце — слово целиком. Чужое слово вслух или вокруг считается; своё у тебя — только сказанное вслух.</div>
                <div class="lf-field"><label>Сколько разных слов подряд, чтобы сработало</label><input type="number" min="1" max="8" inputmode="numeric" data-in="trg-need" value="${spec(x).need}"></div>
                <div class="lf-field"><label>Как это у него</label><input type="text" data-in="trg-how" value="${esc(x.how || '')}" placeholder="дыхание сбивается, тянет уйти в тепло"></div>
                <div class="lf-actions tight"><button class="lf-btn primary" data-act="trg-save" data-name="${esc(who)}" data-id="${esc(x.id || '')}">${A.icon('check')} Сохранить</button>${x.id ? `<button class="lf-btn ghost" data-act="trg-del" data-name="${esc(who)}" data-id="${esc(x.id)}">${A.icon('trash')} Убрать</button>` : ''}</div>`);
            return true;
        }
        case 'trg-save': {
            const box = el.closest('.lf-sheet') || document;
            const v = (k) => box.querySelector(`[data-in="${k}"]`)?.value?.trim() || '';
            const t = v('trg-t');
            if (!t) return true;
            const rec = tr || { id: `t${Date.now().toString(36)}`, lvl: 2 };
            Object.assign(rec, { t: t.slice(0, 60), re: wordsToRe(v('trg-re')), need: Math.max(1, Math.min(8, Number(v('trg-need')) || 1)), how: v('trg-how').slice(0, 160) });
            if (!tr) list.push(rec);
            A.closeSheet();
            return done();
        }
        case 'trg-del': { const k = list.findIndex(x => x.id === el.dataset.id); if (k >= 0) list.splice(k, 1); A.closeSheet(); return done(); }
    }
    return false;
}

/** Что записал пост i: эпизоды триггеров (✕ — эпизода не было: ступенька, если сдвинулась, — назад). */
export function trigRecs(i) {
    const out = [];
    for (const [k, st] of Object.entries(M().st)) {
        for (const e of st.eps) {
            if (e.mes !== i) continue;
            const [who, id] = k.split('|');
            const tr = allPairs().find(([w, t]) => A.sameName(w, who) && t.id === id)?.[1];
            out.push({
                id: `trg:${k}:${e.at}`, g: 'Триггеры', icon: 'zap', t: `${A.shortName(who)}: ${tr?.t || id}${e.t ? ` — ${e.t}` : ''}${e.coped ? ' (справился)' : ''}`,
                del: () => {
                    st.eps = st.eps.filter(y => y !== e);
                    if (e.stepped) { st.lvl = Math.min(3, st.lvl + e.stepped); st.steps.splice(-e.stepped); st.work += 3 * e.stepped; }
                    st.work = Math.max(0, st.work - (e.coped ? 1 : 0.5));
                },
            });
        }
    }
    return out;
}
