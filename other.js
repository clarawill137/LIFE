// ⇄ Другой моделью — на один раз (1.15). Её мысль: Астра ведёт сцену лучше всех, а постель не дописывает — «мб продолжить другой
// моделью?». Одна модель остаётся основной, а один ответ (или его продолжение) пишет другая; потом основная возвращается сама.
//   ⤓ дописать — «Продолжить» (more.js) другой моделью: текст поста остаётся, она пишет с его последней строки;
//   ↻ заново — свайп другой моделью.
// Подмена — в настройке таверны, только на время этого запроса: всё, что зависит от модели («Нутро», подгонка, своё для GPT), видит
// уже ту, что пишет. Вкладку закрыли посреди ответа — прежняя модель вернётся при загрузке (settings.modelBack). Список — модели, которые
// уже писали в этом чате, по частоте. Только OpenRouter: у прямых подключений модель другого вендора — это другой ключ.
// 1.16: сперва выбираешь модель, потом — что ей делать: 🌒 раскрыть затемнение (dim.js), ⤓ дописать, ↻ заново. Поле «что дописать»;
// «+» — любая модель из списка таверны, она запоминается; если ответ писала не та, что стоит сейчас, нынешняя тоже может его дописать.

import { modelNow } from './nutro.js';
import { moreTarget, moreOk, moreBusy, moreRun, modelOf, serverWrites } from './more.js';
import { dimAuto, dimOn, gapsOf, openGap, scout } from './dim.js';
import { reroll } from './taste.js';

let A = null;
let held = null;             // { was, id } — чужая модель стоит прямо сейчас
let openAt = '';             // у какого поста раскрыт выбор
let finding = false;         // открыт поиск модели
let looking = '';            // у какого поста ищем затемнение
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

/** Модели таверны под набранное: «sol», «gem neon». pool — id из её списка. Набран целый id — он сам. */
export function findModels(pool, text, max = 6) {
    const w = String(text || '').toLowerCase().trim().split(/[\s/]+/).filter(Boolean);
    if (!w.length) return [];
    const hit = [...new Set(pool)].filter(id => { const t = `${id} ${modelName(id)}`.toLowerCase(); return w.every(x => t.includes(x)); });
    const big = (id) => (/^(?:openai|google|anthropic|x-ai|deepseek)\//.test(id) ? 0 : 1);
    hit.sort((a, b) => big(a) - big(b));
    const own = String(text).trim();
    if (!hit.length && /^[\w.-]+\/[\w.:-]+$/.test(own)) hit.push(own);
    return hit.slice(0, max);
}

// ───────────── таверна ─────────────

function mine() { const s = A.settings(); if (!s.other || typeof s.other !== 'object') s.other = {}; if (!Array.isArray(s.other.mine)) s.other.mine = []; return s.other.mine; }
/** Запомнить модель: выбрала руками или ею уже дописывали. */
export function keepModel(id) { const m = mine(), k = m.indexOf(id); if (k === 0) return; if (k > 0) m.splice(k, 1); m.unshift(id); m.length = Math.min(m.length, 5); A.saveSettings(); }
const pool = () => { try { return [...document.querySelectorAll('#model_openrouter_select option')].map(x => x.value).filter(x => x.includes('/')); } catch { return []; } };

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
export async function moreBy(i, id, { hint = '', redo = false, gap = null } = {}) {
    if (moreBusy()) return false;
    keepModel(id);
    A.settings().other.by = id;
    if (O()?.openrouter_model === id) return moreRun(i, { hint, redo, gap, by: id });      // она уже основная
    if (!takeModel(id)) return false;
    try { return await moreRun(i, { hint, redo, gap, by: id }); } finally { giveBack(); }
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

const key = (i) => `${A.ctx().chatId ?? ''}:${i}:${A.chatArr()[i]?.swipe_id ?? 0}`;       // новый вариант — панель закрыта
const uniq = (l) => [...new Map(l.filter(Boolean).map(x => [String(x).toLowerCase(), x])).values()];
const same = (a, b) => String(a || '').toLowerCase() === String(b || '').toLowerCase();
/** Кого можно позвать к посту i: выбранных руками, тех, кто уже писал в чате, и нынешнюю, если этот пост писала не она. */
export function pens(i) {
    if (!router()) return [];
    const by = modelOf(A.chatArr()[i]), now = held?.was || modelNow();
    return uniq([by && now && !same(by, now) ? now : '', ...mine(), ...modelsSeen(A.chatArr(), now)]).filter(x => !same(x, now) || !same(by, now)).filter(x => by || !same(x, now)).slice(0, 6);
}
/** Кто может дописать пост i — все, кроме того, кто его написал. */
export const writers = (i) => { const by = modelOf(A.chatArr()[i]); return pens(i).filter(x => !same(x, by)); };
/** Выбранная модель: та, что была в прошлый раз, иначе первая из тех, кто может. */
export function penFor(i, list = pens(i)) { mine(); const by = A.settings().other.by; return list.find(x => same(x, by)) || list[0] || ''; }
export const panelOpen = (i) => !held && openAt === key(i);
export function otherBtn(id) {
    if (held || !router() || id !== moreTarget() || !moreOk(id)) return '';
    return `<button class="lf-fix-btn lf-oth-btn" data-act="ot-open" data-mes="${id}" title="Один раз — другой моделью: раскрыть затемнение, дописать этот ответ или написать заново. Потом основная вернётся сама">⇄ <span>другой моделью</span></button>`;
}
const short = (t, n) => (t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t);
export function paintOther(el, id) {
    const old = el.querySelector(':scope .lf-oth');
    const row = el.querySelector(':scope .lf-fix');
    const m = A.chatArr()[id];
    const show = m && !m.is_user && row && (held ? id === moreTarget() && !moreBusy() : openAt === key(id) && id === moreTarget() && moreOk(id));
    if (!show) { old?.remove(); return; }
    if (old?.contains(document.activeElement) && document.activeElement.matches?.('input')) return;      // печатает — не сбивать
    const l = held ? [] : pens(id), pen = held ? '' : penFor(id, l), g = held || !pen ? [] : gapsOf(id), now = modelNow();
    const act = (a, t, main = false) => `<button data-act="${a}" data-mes="${id}" data-m="${esc(pen)}"${main ? ' class="main"' : ''}>${t}</button>`;
    const html = held ? `<div class="lf-oth lf-own"><small>Пишет ${esc(modelName(held.id))}. Потом вернётся ${esc(modelName(held.was))}.</small></div>`
        : `<div class="lf-oth lf-own">
            <div class="lf-oth-r">${l.map(x => `<button data-act="ot-pen" data-mes="${id}" data-m="${esc(x)}" class="${x === pen ? 'on' : ''}">${esc(modelName(x))}</button>`).join('')}<button data-act="ot-find" data-mes="${id}" class="${finding ? 'on' : ''}" title="другая модель из списка таверны">+ модель</button></div>
            ${finding ? `<div class="lf-oth-find"><input type="text" class="lf-oth-q" data-mes="${id}" placeholder="название: sol, neon, opus…" autocomplete="off" autocapitalize="off"><div class="lf-oth-hits"></div></div>` : ''}
            ${pen ? `<input type="text" class="lf-oth-in" placeholder="что дописать — своими словами, можно пусто" autocomplete="off" enterkeyhint="done">
            ${dimOn() && (g.length || looking === key(id)) ? `<div class="lf-oth-g">🌒 ${looking === key(id) ? 'ищу, где затемнено…' : `<q>${esc(short(g[0].q || g[0].skip, 90))}</q>`}</div>` : ''}
            <div class="lf-oth-r go">${dimOn() ? act('ot-gap', '🌒 раскрыть', g.length > 0) : ''}${act('ot-more', '⤓ дописать', !g.length)}${same(pen, now) ? '' : act('ot-swipe', '↻ заново')}</div>
            ${dimOn() ? `<button data-act="dm-auto" data-mes="${id}" class="lf-oth-auto${dimAuto() ? ' on' : ''}">${dimAuto() ? '◉' : '○'} затемнения раскрывать самой</button>` : ''}` : '<small>Моделей, кроме нынешней, в этом чате ещё не было — добавь через «+ модель».</small>'}
            ${pen && !same(pen, now) ? `<small>Один раз. Потом снова ${esc(modelName(now))}.</small>` : ''}</div>`;
    const sig = A.hash(html);
    if (old?.dataset.sig === sig) { if (row.nextElementSibling !== old) row.after(old); return; }
    const typed = old?.querySelector('.lf-oth-in')?.value || '';
    const tmp = document.createElement('div');
    tmp.innerHTML = html;
    const node = tmp.firstElementChild;
    node.dataset.sig = sig;
    if (typed && node.querySelector('.lf-oth-in')) node.querySelector('.lf-oth-in').value = typed;
    old?.remove();
    row.after(node);
    const q = node.querySelector('.lf-oth-q');
    if (q) q.addEventListener('input', () => { node.querySelector('.lf-oth-hits').innerHTML = findModels(pool(), q.value).map(x => `<button data-act="ot-add" data-mes="${id}" data-m="${esc(x)}">${esc(modelName(x))}</button>`).join('') || (q.value.trim() ? '<i>в списке таверны такой нет — можно вписать целиком: openai/gpt-…</i>' : ''); });
}

/** «🌒 раскрыть» из панели: место уже найдено — сразу, иначе сперва найти. */
async function openWith(i, id, hint) {
    if (!gapsOf(i).length) {
        const m = A.chatArr()[i];
        looking = key(i);
        A.paintSoon?.();
        try { await scout(i, m.mes); } catch (e) { console.warn('[Life] раскрыть: искать', e); } finally { looking = ''; }
        if (A.chatArr()[i] !== m) return;
        if (!gapsOf(i).length) { A.toast('info', 'Затемнения не нашла. Если оно есть — «✎ править», тапни абзац и «🌒 Раскрыть здесь».', '🌒 Раскрыть', { timeOut: 7000 }); A.paintSoon?.(); return; }
    }
    openAt = '';
    const run = openGap(i, 0, id, { hint });
    A.paintSoon?.();
    await run;
}
export async function otherClick(act, el) {
    if (!act.startsWith('ot-')) return false;
    const i = Number(el.dataset.mes), id = el.dataset.m;
    if (act === 'ot-open') { openAt = openAt === key(i) ? '' : key(i); finding = false; A.paintSoon?.(); return true; }
    if (act === 'ot-find') { finding = !finding; A.paintSoon?.(); if (finding) setTimeout(() => document.querySelector('.lf-oth-q')?.focus(), 350); return true; }
    if (act === 'ot-pen') { try { document.activeElement?.blur?.(); } catch { /* из поля — иначе панель не перерисуется */ } mine(); A.settings().other.by = id; A.saveSettings(); A.paintSoon?.(); return true; }
    if (act === 'ot-add') { keepModel(id); A.settings().other.by = id; A.saveSettings(); finding = false; try { document.activeElement?.blur?.(); } catch { /* */ } A.paintSoon?.(); return true; }
    const hint = el.closest?.('.lf-oth')?.querySelector?.('.lf-oth-in')?.value?.trim() || '';
    try { document.activeElement?.blur?.(); } catch { /* */ }
    if (act === 'ot-gap') { openWith(i, id, hint).catch(e => console.warn('[Life] раскрыть', e)); return true; }
    openAt = '';
    if (act === 'ot-more') { moreBy(i, id, { hint }).catch(e => console.warn('[Life] другой моделью', e)); A.paintSoon?.(); return true; }
    if (act === 'ot-swipe') { if (!swipeBy(id)) A.toast('info', 'Таверна занята — попробуй ещё раз через пару секунд.', '⇄ Другой моделью', { timeOut: 2500 }); A.paintSoon?.(); return true; }
    return false;
}

export function initOther(api) {
    A = api;
    if (A.settings().modelBack) { giveBack(); console.info('[Life] другой моделью: вкладку закрыли посреди ответа — основная модель возвращена'); }
}
