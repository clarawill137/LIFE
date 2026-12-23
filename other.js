// ⇄ Другой моделью — на один раз (1.15). Её мысль: Астра ведёт сцену лучше всех, а постель не дописывает — «мб продолжить другой
// моделью?». Одна модель остаётся основной, а один ответ (или его продолжение) пишет другая; потом основная возвращается сама.
//   ⤓ дописать — «Продолжить» (more.js) другой моделью: текст поста остаётся, она пишет с его последней строки;
//   ↻ заново — свайп другой моделью.
// Подмена — в настройке таверны, только на время этого запроса: всё, что зависит от модели («Нутро», подгонка, своё для GPT), видит
// уже ту, что пишет. Вкладку закрыли посреди ответа — прежняя модель вернётся при загрузке (settings.modelBack). Список — модели, которые
// уже писали в этом чате, по частоте. Только OpenRouter: у прямых подключений модель другого вендора — это другой ключ.

import { modelNow } from './nutro.js';
import { moreTarget, moreOk, moreBusy, moreRun, serverWrites } from './more.js';
import { reroll } from './taste.js';

let A = null;
let held = null;             // { was, id } — чужая модель стоит прямо сейчас
let openAt = '';             // у какого поста раскрыт выбор
const esc = (v) => A.esc(v);

// ───────────── чистая часть ─────────────

const cap = (t) => t.replace(/(^|[\s-])([a-zа-яё])/g, (_, a, b) => a + b.toUpperCase());
/** «anthropic/claude-opus-5.6» → «Opus 5.6», «openai/gpt-6.3-astra» → «GPT-6.3 Astra», «google/gemini-4-neon» → «Gemini 4 Neon». */
export function modelName(id) {
    const s = String(id || '').split('/').pop().replace(/:.*$/, '');
    let m = s.match(/^claude-(?:([a-z]+)-)?([\d.-]+)(?:-([a-z]+))?$/i);
    if (m && (m[1] || m[3])) return `${cap(m[1] || m[3])} ${m[2].replace(/-/g, '.')}`;
    m = s.match(/^(?:chat)?gpt-([\d.]+[a-z]?)-?(.*)$/i);
    if (m) return `GPT-${m[1]}${m[2] ? ` ${cap(m[2].replace(/-/g, ' '))}` : ''}`;
    return cap(s.replace(/-/g, ' '));
}
/** Модели, которые писали в этом чате (последние n ответов со всеми вариантами), кроме now: частые первыми, при равенстве — свежие. */
export function modelsSeen(chat, now = '', max = 4, n = 40) {
    const seen = new Map();
    let k = 0, at = 0;
    for (let i = chat.length - 1; i >= 0 && k < n; i--) {
        const m = chat[i];
        if (!m || m.is_user || m.is_system) continue;
        k++;
        const ids = Array.isArray(m.swipe_info) && m.swipe_info.length ? m.swipe_info.map((x, j) => (String(m.swipes?.[j] || '').length > 200 ? x?.extra?.model : '')) : [m.extra?.model];
        for (const id of ids.reverse()) {
            if (typeof id !== 'string' || !id.includes('/') || id.toLowerCase() === String(now).toLowerCase()) continue;
            const r = seen.get(id) || { n: 0, at: at++ };
            r.n++; seen.set(id, r);
        }
    }
    return [...seen].sort((a, b) => b[1].n - a[1].n || a[1].at - b[1].at).slice(0, max).map(([id]) => id);
}

// ───────────── таверна ─────────────

const O = () => { try { return A.ctx().chatCompletionSettings || null; } catch { return null; } };
const router = () => { const o = O(); return !!o && o.chat_completion_source === 'openrouter'; };
/** Поставить другую модель. false — она и так стоит, или подключение не то. */
export function takeModel(id) {
    const o = O();
    if (!router() || !id || held || o.openrouter_model === id) return false;
    held = { was: String(o.openrouter_model || ''), id };
    A.settings().modelBack = { ...held };       // закроют вкладку посреди ответа — вернём при загрузке
    o.openrouter_model = id;
    try { A.updatePrompt?.(); } catch { /* */ }
    return true;
}
/** Вернуть прежнюю. Сменили модель руками, пока та писала, — их выбор главнее. */
export function giveBack() {
    const s = A.settings(), b = held || s.modelBack, o = O();
    held = null;
    if (!b) return false;
    delete s.modelBack;
    if (o && o.openrouter_model === b.id && b.was) o.openrouter_model = b.was;
    try { A.saveSettings(); A.updatePrompt?.(); A.paintSoon?.(); } catch { /* */ }
    return true;
}
export const otherNow = () => (held ? modelName(held.id) : '');

/** Дописать пост i другой моделью (его текст остаётся). redo — «↻ другое» вместо прошлого продолжения той же моделью. */
export async function moreBy(i, id, { hint = '', redo = false } = {}) {
    if (moreBusy()) return false;
    if (O()?.openrouter_model === id) return moreRun(i, { hint, redo });      // она уже основная
    if (!takeModel(id)) return false;
    try { return await moreRun(i, { hint, redo, by: id }); } finally { giveBack(); }
}
/** Свайп другой моделью: держим её, пока таверна не закончит ровно этот ответ. */
export function swipeBy(id) {
    if (A.genActive?.() || moreBusy() || serverWrites() || !takeModel(id)) return false;
    const { eventSource: es, eventTypes: E } = A.ctx();
    let began = false, over = false;
    const names = ['GENERATION_ENDED', 'GENERATION_STOPPED'].map(k => E?.[k]).filter(Boolean);
    const done = () => {
        if (over) return;
        over = true;
        try { es.removeListener?.(E.GENERATION_STARTED, start); names.forEach(k => es.removeListener?.(k, end)); if (E.CHAT_CHANGED) es.removeListener?.(E.CHAT_CHANGED, done); } catch { /* */ }
        giveBack();
    };
    const start = (type, _o, dry) => { if (!dry && type !== 'quiet') began = true; };
    // «кончилось» таверна говорит и про чужие тихие запросы — верим, когда главный ответ и правда не идёт
    const end = () => { if (began) setTimeout(() => { if (!A.genActive?.()) done(); }, 500); };
    es.on(E.GENERATION_STARTED, start); names.forEach(k => es.on(k, end)); if (E.CHAT_CHANGED) es.on(E.CHAT_CHANGED, done);
    if (!reroll()) { done(); return false; }
    setTimeout(() => { if (!began) done(); }, 25000);      // тап так и не приняли — чужую модель не держим
    return true;
}

// ───────────── под постом ─────────────

const key = (i) => `${A.ctx().chatId ?? ''}:${i}`;
const list = () => (router() ? modelsSeen(A.chatArr(), held?.was || modelNow()) : []);
export function otherBtn(id) {
    if (held || id !== moreTarget() || !moreOk(id) || !list().length) return '';
    return `<button class="lf-fix-btn lf-oth-btn" data-act="ot-open" data-mes="${id}" title="Один раз — другой моделью: дописать этот ответ или написать заново. Потом основная вернётся сама">⇄ <span>другой моделью</span></button>`;
}
export function paintOther(el, id) {
    const old = el.querySelector(':scope .lf-oth');
    const row = el.querySelector(':scope .lf-fix');
    const m = A.chatArr()[id];
    const show = m && !m.is_user && row && (held ? id === moreTarget() && !moreBusy() : openAt === key(id) && id === moreTarget() && moreOk(id));
    if (!show) { old?.remove(); return; }
    const chips = (act) => list().map(x => `<button data-act="${act}" data-mes="${id}" data-m="${esc(x)}">${esc(modelName(x))}</button>`).join('');
    const html = held ? `<div class="lf-oth lf-own"><small>Пишет ${esc(modelName(held.id))}. Потом вернётся ${esc(modelName(held.was))}.</small></div>`
        : `<div class="lf-oth lf-own"><div class="lf-oth-r"><small>⤓ дописать</small><div>${chips('ot-more')}</div></div><div class="lf-oth-r"><small>↻ заново</small><div>${chips('ot-swipe')}</div></div><small>Один раз. Потом снова ${esc(modelName(modelNow()))}.</small></div>`;
    const sig = A.hash(html);
    if (old?.dataset.sig === sig) { if (row.nextElementSibling !== old) row.after(old); return; }
    const tmp = document.createElement('div');
    tmp.innerHTML = html;
    tmp.firstElementChild.dataset.sig = sig;
    old?.remove();
    row.after(tmp.firstElementChild);
}
export async function otherClick(act, el) {
    if (!act.startsWith('ot-')) return false;
    const i = Number(el.dataset.mes), id = el.dataset.m;
    if (act === 'ot-open') { openAt = openAt === key(i) ? '' : key(i); A.paintSoon?.(); return true; }
    openAt = '';
    if (act === 'ot-more') { moreBy(i, id).catch(e => console.warn('[Life] другой моделью', e)); A.paintSoon?.(); return true; }
    if (act === 'ot-swipe') { if (!swipeBy(id)) A.toast('info', 'Таверна занята — попробуй ещё раз через пару секунд.', '⇄ Другой моделью', { timeOut: 2500 }); A.paintSoon?.(); return true; }
    return false;
}

export function initOther(api) {
    A = api;
    if (A.settings().modelBack) { giveBack(); console.info('[Life] другой моделью: вкладку закрыли посреди ответа — основная модель возвращена'); }
}
