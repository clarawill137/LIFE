// Что записал пост. Всё, что Life и Летописец взяли из одного поста, — строкой на запись, по разделам:
// тон, отношения, тайны, вещи, лица, деталь, мизансцена, звонок, календарь, споры, своё, прожитое, память,
// триггеры, раны, вкусы, инициатива, следы, на уме; у твоего поста — «не пропусти» и решение со ставками.
// ✕ у строки — записи будто и не было: связи, тайны, тон, вещи пересчитываются сами, модель её больше не видит.

import { diff, revert } from './vfx.js';
import { similar } from './hudkit.js';

let A = null;
const providers = [];
export function initRecs(api) { A = api; }

// 1.6: корзина — последние 30 удалений с возвратом; «и похожие» — та же запись в других постах другими словами.
// По мотивам удаления плашек TavernOS HUD (alewwi), код свой; см. NOTICE-HUD.md.
const TRASH_MAX = 30;
const clone = (v) => JSON.parse(JSON.stringify(v ?? null));
function trash() {
    const cm = A.chatMeta();
    if (!cm.trash || typeof cm.trash !== 'object') cm.trash = {};
    if (!Array.isArray(cm.trash.list)) cm.trash.list = [];
    if (!Number.isFinite(cm.trash.seq)) cm.trash.seq = 0;
    return cm.trash;
}
/** Удалить записи, запомнив разницу для «↶ вернуть». rows: [{ i, r }]. */
async function delWithTrash(rows, label) {
    const before = clone(A.chatMeta());
    for (const { r } of rows) { try { await r.del(); } catch (e) { console.warn('[Life] что записал пост', e); } }
    const after = A.chatMeta();
    const ops = diff(before, after).filter(op => op[1]?.[0] !== 'trash');
    if (!ops.length) return 0;
    const t = trash();
    t.list.push({ id: `tr${++t.seq}`, t: label, n: rows.length, mes: rows.map(x => x.i), ops, at: Date.now() });
    if (t.list.length > TRASH_MAX) t.list.splice(0, t.list.length - TRASH_MAX);
    return rows.length;
}
/** Та же запись в других постах: тот же раздел и похожая формулировка (последние 600 постов). */
function similarRows(i, r) {
    const out = [];
    const L = A.chatArr().length;
    for (let j = Math.max(0, L - 600); j < L; j++) {
        if (j === i) continue;
        for (const x of recsOf(j)) if (x.del && x.g === r.g && x.t !== '' && similar(A, x.t, r.t, 0.7)) out.push({ i: j, r: x });
    }
    return out;
}
export function trashHtml() {
    const l = [...trash().list].reverse();
    return `<div class="lf-hint">Последние ${TRASH_MAX} удалений из «Что записал пост». «↶ Вернуть» ставит записи обратно — если с тех пор их не поменяли.</div>
    ${l.length ? `<div class="lf-list lf-recs">${l.map(x => `<div class="lf-row lf-rec">${A.icon('trash')}<span>${A.esc(x.t)}${x.n > 1 ? ` <small>и похожие: ${x.n}</small>` : ''}<small> · #${x.mes.slice(0, 3).join(', #')}</small></span><button class="lf-btn small" data-act="rec-undo" data-id="${x.id}">↶ Вернуть</button></div>`).join('')}</div>` : '<div class="lf-empty small">Корзина пуста.</div>'}`;
}
export function trashSheet() { A.openSheet(`${A.icon('trash')} Корзина · что убрано`, trashHtml()); }

/** Модуль сообщает, что он записал из поста i: fn(i) → [{ id, g, icon, t, del }]. */
export function addRecs(...fns) { for (const f of fns) if (typeof f === 'function') providers.push(f); }

const ORDER = ['Тон', 'Отношения', 'Тайны', 'Вещи', 'Лица', 'Деталь', 'Мизансцена', 'Звонок', 'Ляпы', 'Календарь', 'Споры', 'Своё', 'Прожитое', 'Память', 'Триггеры', 'Раны', 'Герои', 'Вкусы', 'Инициатива', 'Следы', 'На уме', 'Хочет сам', 'Не пропусти', 'Эхо решений'];

export function recsOf(i) {
    const out = [];
    for (const f of providers) {
        try { for (const r of f(i) || []) if (r?.t) out.push(r); } catch (e) { console.warn('[Life] что записал пост', e); }
    }
    const rank = (g) => { const k = ORDER.indexOf(g); return k < 0 ? ORDER.length : k; };
    return out.sort((a, b) => rank(a.g) - rank(b.g));
}

export function recsSheet(i) {
    const esc = (v) => A.esc(v);
    const m = A.chatArr()[i];
    if (!m) return;
    const list = recsOf(i);
    const groups = [];
    for (const r of list) { let g = groups.find(x => x.g === r.g); if (!g) groups.push(g = { g: r.g, rows: [] }); g.rows.push(r); }
    const html = `<div class="lf-hint">${m.is_user ? 'Что Life взяла из твоего поста' : 'Что Life и Летописец взяли из этого ответа'}. ✕ — записи будто и не было: модель её больше не видит, всё, что на ней держится, пересчитается.</div>
        ${groups.length ? groups.map(g => `${A.sec(esc(g.g), String(g.rows.length))}<div class="lf-list lf-recs">${g.rows.map(r => `<div class="lf-row lf-rec">${A.icon(r.icon || 'spark')}<span>${esc(r.t)}</span>${r.del ? `<button class="lf-iconbtn sm" data-act="rec-xs" data-mes="${i}" data-id="${esc(r.id)}" title="Убрать и похожие по всему чату">✕✕</button><button class="lf-iconbtn sm" data-act="rec-x" data-mes="${i}" data-id="${esc(r.id)}" title="Убрать">${A.icon('x')}</button>` : ''}</div>`).join('')}</div>`).join('')
            : '<div class="lf-empty small">Из этого поста ничего не записано.</div>'}
        <div class="lf-actions">${!m.is_user ? `<button class="lf-btn ghost" data-act="chron-rerun" data-mes="${i}">${A.icon('refresh')} Перечитать пост заново</button>` : ''}<button class="lf-btn ghost" data-act="rec-trash">${A.icon('trash')} Корзина${trash().list.length ? ` · ${trash().list.length}` : ''}</button></div>`;
    const show = () => A.openSheet(`${A.icon('spark')} Что записал пост · #${i}`, html);
    if (A.ui?.open) show();
    else { A.openHub?.('scene'); setTimeout(show, 260); }
}

export async function recsClick(act, el) {
    if (act === 'rec-trash') { trashSheet(); return true; }
    if (act === 'rec-undo') {
        const t = trash();
        const x = t.list.find(y => y.id === el.dataset.id);
        if (!x) return true;
        const back = revert(x.ops, A.chatMeta());
        t.list = t.list.filter(y => y !== x);
        A.saveMeta(); A.saveSettings?.();
        try { A.invalidate?.(); } catch { /* */ }
        try { A.updatePrompt?.(); } catch { /* */ }
        A.paintSoon?.();
        A.toast(back.length ? 'success' : 'warning', back.length ? 'Вернула' : 'Не вышло: эти записи с тех пор поменялись', '🗑 Корзина', { timeOut: 2200 });
        trashSheet();
        return true;
    }
    if (act !== 'rec-x' && act !== 'rec-xs') return false;
    const i = Number(el.dataset.mes);
    const r = recsOf(i).find(x => x.id === el.dataset.id);
    if (!r?.del) return true;
    // 1.6: «✕ и похожие» — та же запись в других постах; всё одной строкой в корзину
    let rows = [{ i, r }];
    if (act === 'rec-xs') {
        const more = similarRows(i, r);
        if (more.length && !confirm(`Убрать и похожие по всему чату: ещё ${more.length}? Вернуть можно в «🗑 Корзине».`)) return true;
        rows = rows.concat(more);
    }
    try { await delWithTrash(rows, r.t); } catch (e) { console.warn('[Life] что записал пост', e); A.toast('warning', A.esc(String(e?.message || e)), '✦ Что записал пост'); return true; }
    A.saveMeta();
    A.saveSettings?.();
    try { A.invalidate?.(); } catch { /* */ }
    try { A.updatePrompt?.(); } catch { /* */ }
    A.paintSoon?.();
    recsSheet(i);
    return true;
}
