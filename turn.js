// Карточка «ПОВОРОТ» (1.6) — по мотивам карточки поворота TavernOS HUD (alewwi), код свой; см. NOTICE-HUD.md.
// Её выбор 15.12 — п. 17. Летописец сам замечает НАСТОЯЩИЙ поворот в посте (тайна раскрылась, новость всё меняет,
// кто-то предал, ушёл, вернулся, решение без пути назад) и пишет, что повернулось и куда это может повести —
// 2–3 пути. Под постом — плашка «⤴ ПОВОРОТ»; путь — подсказка, не приказ: тап «→ в ответ» уходит модели один раз.

import { str, arr, mount } from './hudkit.js';

let A = null;
export function initTurn(api) { A = api; }
const esc = (v) => A.esc(v);

function cfg() {
    const s = A.settings();
    if (!s.turn || typeof s.turn !== 'object') s.turn = {};
    if (s.turn.on === undefined) s.turn.on = true;
    return s.turn;
}
const on = () => !!A && A.settings().enabled !== false && cfg().on !== false;
function M() {
    const cm = A.chatMeta();
    if (!Array.isArray(cm.turns)) cm.turns = [];   // { mes, what, ways }
    return cm.turns;
}
const opened = new Set();

const RULE = `
turn — был ли в этом посте НАСТОЯЩИЙ поворот сюжета (раскрылась тайна, пришла новость, меняющая всё, кто-то предал, ушёл, вернулся, умер; решение, после которого назад нельзя): {"what":"что повернулось, 5-12 слов","ways":["куда это может повести — 2-3 разных пути, по 5-12 слов"]} или null. Обычный ход сцены, флирт, мелкая ссора — null. Это редкость: чаще всего null.`;

export function turnChron() {
    if (!on() || !A.hasChat()) return null;
    return { key: '"turn": null', rule: RULE, tokens: 70, input: '' };
}

export function turnAfterPost(i, j) {
    if (!on()) return;
    const list = M();
    const k = list.findIndex(x => x.mes === i);
    if (k >= 0) list.splice(k, 1);
    const t = j?.turn;
    const what = str(t?.what, 140);
    if (what) {
        list.push({ mes: i, what, ways: arr(t?.ways).map(w => str(w, 120)).filter(Boolean).slice(0, 3) });
        if (list.length > 80) list.splice(0, list.length - 80);
    }
    A.saveMeta();
}

export const turnOf = (i) => M().find(x => x.mes === i) || null;

export function paintTurn(el, id) {
    const t = on() ? turnOf(id) : null;
    if (!t) { mount(el, 'lf-turn', '', A.hash); return; }
    const open = opened.has(id);
    mount(el, 'lf-turn', `<div class="lf-turn lf-own${open ? ' open' : ''}"><button class="lf-turn-h" data-act="turn-open" data-mes="${id}"><b>⤴ ПОВОРОТ</b> ${esc(t.what)}</button>
        ${open ? `<div class="lf-turn-w">${t.ways.map((w, n) => `<div class="lf-turn-r"><span>→ ${esc(w)}</span><button class="lf-chip" data-act="turn-go" data-mes="${id}" data-n="${n}">в ответ</button></div>`).join('')}<small>Это подсказка, не приказ: куда может повести. «В ответ» — модели один раз.</small></div>` : ''}</div>`, A.hash);
}

export function turnClick(act, el) {
    if (!act.startsWith('turn-')) return false;
    const id = Number(el.dataset.mes);
    if (act === 'turn-open') { if (opened.has(id)) opened.delete(id); else opened.add(id); }
    if (act === 'turn-go') {
        const t = turnOf(id);
        const w = t?.ways?.[Number(el.dataset.n)];
        if (w) { A.cueSet?.({ key: `turn:${id}:${el.dataset.n}`, text: `после поворота («${t.what}») — повести туда: ${w}`, once: true, src: 'Поворот' }); A.toast('info', 'Уйдёт модели один раз — со следующим ответом', '⤴ Поворот', { timeOut: 1800 }); }
    }
    const box = el.closest('.mes');
    if (box) paintTurn(box, id);
    return true;
}

export function turnRecs(i) {
    const t = turnOf(i);
    return t ? [{ id: `turn:${i}`, g: 'Сюжетка', icon: 'zap', t: `поворот: ${t.what}`, del: () => { const l = M(); const k = l.indexOf(t); if (k >= 0) l.splice(k, 1); } }] : [];
}

/** Сцена: последний поворот за 20 постов. */
export function turnSceneHtml() {
    if (!on()) return '';
    const L = A.chatArr().length;
    const t = [...M()].reverse().find(x => L - 1 - x.mes <= 20);
    if (!t) return '';
    return `<div class="lf-turn-scene"><b>⤴ Поворот</b> <span>${esc(t.what)}</span> <button class="lf-link" data-act="jump" data-mes="${t.mes}">#${t.mes}</button></div>`;
}
