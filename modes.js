// Режимы и тон сцены. С 0.80 режимы — это ползунки тона Пульта мастера (pult-tones.js): 💗 нежнятинка = нежность,
// 🫦 огонь = страсть, 😂 ржака = юмор, ⚔️ боевка = экшен; режим «включён», когда его ползунок на 70+. Тап по режиму
// ставит ползунок на 85, выключение — на 0; ещё четыре оси без режима: тревога, быт, тоска, мистика.
// Текст уходит модели в самый конец промпта (глубина 0, свой ключ сортируется последним), по-русски, карточкой:
// что это → приёмы (их проверяет Летописец, pult.js) → какое правило основы заменяется → образец. Пресет не трогаем.
// 🌙 без событий — на один ответ; 🎲 событие теперь в твистах (twists.js), старое оставлено для совместимости.

import { TONES, toneById, toneOfMode } from './pult-tones.js';
import { toneText } from './pult-card.js';

let A = null;
export function initModes(api) { A = api; }

export const MODES_KEY = 'zzz_life_modes';
export const MODE_ON = 70;    // с этого уровня ползунок — «режим»
const MODE_SET = 85;          // куда ставит тап по режиму

const ctx = () => SillyTavern.getContext();
const userName = () => ctx().name1 || 'игрок';

// [id, эмодзи, ярлык, цвет полоски у поля ввода, текст для модели] — как раньше, для соседей и вкуса
export const MODES = TONES.filter(t => t.mode).map(t => [t.mode, t.e, t.mn, t.c, () => toneText(t, 100)]);

export const ONCE = [
    ['event', '🎲', 'Событие', '[ТОЛЬКО в этом ответе: внеси ОДНО неожиданное, но правдоподобное событие из внешнего мира или от NPC, по масштабу сцены — звонок, приход, новость, мелкая авария, всплывшая тайна. У него должна быть причина, которая вяжется с уже установленным, и последствие. Дальше сцена идёт от него.]'],
    ['calm', '🌙', 'Без событий', '[ТОЛЬКО в этом ответе: никаких новых событий, приходов, звонков и поворотов сюжета. Оставайся внутри момента между персонажами — чувства, тела, разговор, комната. Глубина, а не движение.]'],
];

const modeById = (id) => MODES.find(m => m[0] === id) || null;
const onceById = (id) => ONCE.find(m => m[0] === id) || null;

// «на один ответ» живёт до следующей генерации, только в этой вкладке (как было в скрипте)
let armed = { chat: '', id: '' };
const chatKey = () => { const c = ctx(); return String(c.chatId || c.getCurrentChatId?.() || ''); };

function M() {
    const cm = A.chatMeta();
    if (!cm.modes || typeof cm.modes !== 'object') cm.modes = { on: [] };
    if (!Array.isArray(cm.modes.on)) cm.modes.on = [];
    if (!cm.modes.tone || typeof cm.modes.tone !== 'object') cm.modes.tone = {};
    // перенос нежнятинки из скрипта Tavern Helper: он хранил её в браузере, мы — в самом чате
    if (!cm.modes.migrated) {
        cm.modes.migrated = 1;
        try {
            if (localStorage.getItem(`gc_tender_${chatKey()}`) === '1' && !cm.modes.on.includes('tender')) cm.modes.on.push('tender');
        } catch { /* */ }
        A.saveMeta();
    }
    return cm.modes;
}

export function modesOn() { return A?.hasChat?.() ? M().on.filter(id => modeById(id)) : []; }

/** 0.68.5 — для соседей (Реплики): какие режимы пульта держатся — [{ id, emo, label }]. */
export function modesBrief() {
    return modesOn().map(id => { const m = modeById(id); return { id, emo: m[1], label: m[2] }; });
}
export function onceArmed() { return armed.chat === chatKey() ? armed.id : ''; }

// ───────────── тон: восемь ползунков ─────────────

/** Уровень оси 0–100. Чаты до 0.80: режим включён, а ползунка ещё нет — 85. */
export function toneGet(axis) {
    if (!A?.hasChat?.()) return 0;
    const t = toneById(axis);
    if (!t) return 0;
    const m = M();
    const v = m.tone[axis];
    if (Number.isFinite(v)) return Math.max(0, Math.min(100, v));
    return t.mode && m.on.includes(t.mode) ? MODE_SET : 0;
}
/** Все оси с уровнем > 0: [{ t, v }]. */
export function toneAll() { return TONES.map(t => ({ t, v: toneGet(t.id) })).filter(x => x.v > 0); }

function syncMode(t, v) {
    if (!t.mode) return;
    const m = M();
    const has = m.on.includes(t.mode);
    if (v >= MODE_ON && !has) m.on.push(t.mode);
    if (v < MODE_ON && has) m.on = m.on.filter(x => x !== t.mode);
}

/** Поставить ось. quiet — без перерисовки промпта (пакетом). */
export function toneSet(axis, v, quiet = false) {
    const t = toneById(axis);
    if (!t || !A?.hasChat?.()) return 0;
    v = Math.max(0, Math.min(100, Math.round((Number(v) || 0) / 5) * 5));
    M().tone[axis] = v;
    syncMode(t, v);
    if (!quiet) { A.saveMeta(); syncBody(); A.updatePrompt(); }
    return v;
}
/** Весь набор сразу (пресет, мастер): { axis: v }; остальные — в 0, если reset. */
export function toneSetAll(map, reset = true) {
    for (const t of TONES) {
        const v = map && Object.prototype.hasOwnProperty.call(map, t.id) ? map[t.id] : (reset ? 0 : null);
        if (v != null) toneSet(t.id, v, true);
    }
    A.saveMeta(); syncBody(); A.updatePrompt();
}

export function toggleMode(id) {
    const t = toneOfMode(id);
    if (!t) return false;
    const on = toneGet(t.id) >= MODE_ON;
    toneSet(t.id, on ? 0 : Math.max(MODE_SET, toneGet(t.id)));
    return !on;
}

/** Снять «на один ответ» (твист взвели — «без событий» уже не к месту). */
export function disarmOnce() {
    if (!armed.id) return;
    armed = { chat: '', id: '' };
}

export function armOnce(id) {
    const cur = onceArmed();
    armed = cur === id || !onceById(id) ? { chat: '', id: '' } : { chat: chatKey(), id };
    A.updatePrompt();
    return onceArmed();
}

/** Короткая строка тона: «нежность 85 · юмор 30». */
export function toneLine() { return toneAll().map(({ t, v }) => `${t.n.toLowerCase()} ${v}`).join(' · '); }

/** Тон-карточки, которые сейчас «ведут» (70+) — их проверяет Летописец (pult.js). */
export function toneLeading() { return toneAll().filter(x => x.v >= MODE_ON).map(x => x.t); }

/** Текст для модели. consume — генерация пошла: «на один ответ» отработал. */
export function modesPrompt(type, consume = false) {
    if (!A?.hasChat?.() || type === 'quiet') return '';
    const U = userName();
    const tone = type === 'impersonate' ? [] : toneAll().sort((a, b) => b.v - a.v).map(({ t, v }) => toneText(t, v)).filter(Boolean);
    const parts = [];
    if (tone.length) parts.push(`[Тон сцены — задала ${U}, держится, пока не сменит (и на свайпе этого ответа). Язык, длина, формат и плашки — по пресету; тон меняет то, что ниже, и там, где спорит с общими правилами стиля, на эту сцену важнее их. Чем выше процент, тем сильнее.\n${tone.join('\n')}]`);
    const once = type === 'impersonate' ? '' : onceArmed();
    if (once) {
        parts.push(onceById(once)[3]);
        if (consume) armed = { chat: '', id: '' };
    }
    return parts.join('\n');
}

export function syncBody() {
    const on = modesOn();
    const b = document.body;
    if (!b) return;
    MODES.forEach(([id]) => b.classList.toggle(`lf-mode-${id}`, on.includes(id)));
    b.classList.toggle('lf-modes-on', on.length > 0);
    const color = on.length ? modeById(on[on.length - 1])[3] : '';
    if (color) b.style.setProperty('--lf-mode-color', color); else b.style.removeProperty('--lf-mode-color');
}

/** Ряд для пульта (язычок). ttScript — найден ли старый скрипт «Режимы» среди кнопок над вводом. */
export function modesHtml(esc, ttScript = false) {
    if (!A?.hasChat?.()) return '';
    const on = modesOn();
    const once = onceArmed();
    const chip = (act, id, isOn, emo, label) => `<button class="cc-chip lf-mode-chip${isOn ? ' on' : ''}" data-cc="${act}" data-v="${id}"><span class="lf-mode-emo">${emo}</span>${esc(label)}</button>`;
    const rest = toneAll().filter(({ t, v }) => !(t.mode && v >= MODE_ON));
    return `<div class="cc-chips wrap lf-modes">
        ${MODES.map(([id, emo, label]) => chip('mode', id, on.includes(id), emo, label)).join('')}
    </div>
    ${rest.length ? `<button class="cc-chip lf-tone-more" data-cc="pult">${rest.map(({ t, v }) => `${t.e} ${esc(t.n.toLowerCase())} ${v}`).join(' · ')}</button>` : ''}
    <div class="cc-chips wrap lf-modes lf-once">
        ${ONCE.filter(([id]) => id !== 'event' || once === 'event').map(([id, emo, label]) => chip('once', id, once === id, emo, `${label}${once === id ? ' · в следующем' : ''}`)).join('')}
    </div>
    ${ttScript ? '<div class="lf-modes-warn">В Tavern Helper ещё включён скрипт «🎛 Режимы» — выключи его, режимы теперь здесь, иначе нежнятинка придёт модели дважды.</div>' : ''}`;
}
