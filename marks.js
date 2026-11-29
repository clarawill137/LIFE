// Закладки и плавающая ✎ (0.82, по мотивам LiteBranch — код свой).
//  • 🔖 Закладка на любом посте: в меню ⋯ под постом и в «✎ править». Держится за сам пост (метка lf_uid в посте),
//    поэтому не съезжает, когда выше удаляют посты; пост удалили — закладка остаётся с цитатой, «пост удалён», пока её
//    не снимешь сама (ничего значимого не стирать по счёту). У закладки — подпись (своя или начало поста) и день истории.
//  • Полоса над чатом: «🔖 подпись · 2/5», ‹ › — к соседней, тап — к посту (старые посты таверна догрузит сама),
//    ☰ — все закладки. Там же «⤺ к исходнику», если этот чат — ветка (у ветки таверна помнит родителя).
//  • Плавающая ✎ (перетаскивается, место помнится): тап — правка последнего ответа в один тап, ещё — предыдущий ответ,
//    свой последний пост, закладка на последний ответ.
//  • В «Днях» — список всех закладок, рядом с днями под булавкой.

let A = null;
export function initMarks(api) {
    A = api;
    try { window.addEventListener('resize', () => placePen(), { passive: true }); } catch { /* без окна (тесты) */ }
}

const esc = (v) => A.esc(v);

function cfg() {
    const s = A.settings();
    if (!s.marks || typeof s.marks !== 'object') s.marks = {};
    const c = s.marks;
    if (c.on === undefined) c.on = true;
    if (c.bar === undefined) c.bar = true;
    if (c.pen === undefined) c.pen = true;
    return c;
}
export const marksOn = () => A?.settings?.().enabled && cfg().on !== false;

function M() {
    const cm = A.chatMeta();
    if (!Array.isArray(cm.marks)) cm.marks = [];
    return cm.marks;
}

// ───────────── чистая логика (проверяется тестами) ─────────────

const plain = (t) => String(t || '').replace(/<div\b[^>]*data-gc\s*=\s*["']top["'][^>]*>[\s\S]*?<\/div>/i, ' ').replace(/<(details|style|script|think|thinking)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/[*_~`]+/g, '').replace(/\s+/g, ' ').trim();
/** Начало поста — подпись по умолчанию и проверка, что это тот же пост. */
export const snipOf = (m) => plain(m?.mes).slice(0, 90);
const newUid = () => `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

/** Где сейчас пост закладки: по метке в посте, иначе по старому номеру, если начало совпадает. -1 — поста нет. */
export function markIndex(chat, mk) {
    if (!mk || !Array.isArray(chat)) return -1;
    if (mk.uid) { const k = chat.findIndex(m => m && m.lf_uid === mk.uid); if (k >= 0) return k; }
    if (Number.isFinite(mk.mes) && chat[mk.mes] && !chat[mk.mes].lf_uid && snipOf(chat[mk.mes]) === mk.snip) return mk.mes;
    return -1;
}

/** Закладки по порядку постов; без поста — в конце (их не теряем). */
export function marksSorted(chat, list) {
    return list.map(mk => ({ mk, i: markIndex(chat, mk) })).sort((a, b) => (a.i < 0) - (b.i < 0) || a.i - b.i || (a.mk.at || 0) - (b.mk.at || 0));
}

/** Есть ли закладка на посте i. */
export function markOn(chat, list, i) { return list.find(mk => markIndex(chat, mk) === i) || null; }

// ───────────── правка ─────────────

/** День истории у поста: шапка GC в самом посте (дата · время · место), иначе — ничего (не гадаем). */
function dayOf(i) {
    try {
        const raw = String(A.chatArr()[i]?.mes || '');
        const top = raw.match(/<div\b[^>]*data-gc\s*=\s*["']top["'][^>]*>([\s\S]*?)<\/div>\s*(?:<\/div>)?/i);
        return top ? A.cut(plain(top[1]).replace(/\s*[|·]\s*/g, ' · '), 56) : '';
    } catch { return ''; }
}

export function markToggle(i, label = '') {
    const chat = A.chatArr();
    const m = chat[i];
    if (!m) return null;
    const list = M();
    const cur = markOn(chat, list, i);
    if (cur) { list.splice(list.indexOf(cur), 1); A.saveMeta(); return false; }
    if (!m.lf_uid) { m.lf_uid = newUid(); try { A.ctx().saveChat?.(); } catch { /* */ } }
    list.push({ id: newUid(), uid: m.lf_uid, mes: i, snip: snipOf(m), t: String(label || '').trim().slice(0, 80), who: m.is_user ? '' : (m.name || ''), day: dayOf(i), at: Date.now() });
    A.saveMeta();
    return true;
}

function markById(id) { return M().find(x => x.id === id) || null; }

let cur = 0;   // какая закладка в полосе

async function go(i) {
    if (i < 0) { A.toast('info', 'Этого поста в чате больше нет — закладка хранит цитату', '🔖 Закладки', { timeOut: 2600 }); return; }
    try { A.closeHub?.(); } catch { /* */ }
    await A.jumpTo?.(i);
    setTimeout(() => {
        const el = document.querySelector(`#chat .mes[mesid="${i}"]`);
        if (!el) return;
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.classList.remove('lf-mark-hl'); void el.offsetWidth; el.classList.add('lf-mark-hl');
        setTimeout(() => el.classList.remove('lf-mark-hl'), 1900);
    }, 260);
}

// ───────────── под постом: лента и кнопка в меню ⋯ ─────────────

export function paintMarks(el, id) {
    const chat = A.chatArr();
    const m = chat[id];
    const flag = el.querySelector(':scope .lf-mark-flag');
    const btnHost = el.querySelector('.extraMesButtons') || el.querySelector('.mes_buttons');
    if (!m || m.is_system || !marksOn() || !A.hasChat()) { flag?.remove(); el.querySelector('.lf-mark-wrap')?.remove(); return; }
    const mk = markOn(chat, M(), id);
    // кнопка в меню ⋯
    if (btnHost) {
        let w = btnHost.querySelector(':scope > .lf-mark-wrap');
        if (!w) {
            w = document.createElement('div');
            w.className = 'lf-own lf-mark-wrap';
            w.innerHTML = `<div class="mes_button lf-mark-btn interactable" data-act="mk-tog" data-mes="${id}" tabindex="0"></div>`;
            btnHost.prepend(w);
        }
        const b = w.firstElementChild;
        b.dataset.mes = String(id);
        b.classList.toggle('on', !!mk);
        b.textContent = mk ? '🔖' : '🏷';
        b.title = mk ? 'Убрать закладку' : 'Закладка на этот пост';
    }
    // лента на самом посте
    if (!mk) { flag?.remove(); return; }
    const html = `<div class="lf-own lf-mark-flag" data-sig="${esc(A.hash(`${mk.id}${mk.t}`))}"><button data-act="mk-edit" data-id="${esc(mk.id)}" title="закладка — подпись или снять">🔖 ${esc(A.cut(mk.t || 'закладка', 40))}</button></div>`;
    if (flag && flag.dataset.sig === A.hash(`${mk.id}${mk.t}`)) return;
    flag?.remove();
    const host = el.querySelector('.mes_block') || el;
    host.insertAdjacentHTML('afterbegin', html);
}

// ───────────── полоса над чатом ─────────────

function branchParent() {
    try { const mc = A.ctx().chatMetadata?.main_chat; return typeof mc === 'string' && mc.trim() ? mc.trim() : ''; } catch { return ''; }
}

export function paintMarksBar() {
    if (!A) return;
    const chatEl = document.getElementById('chat');
    let bar = document.getElementById('lf-marks');
    const c = cfg();
    const list = marksOn() && A.hasChat() ? marksSorted(A.chatArr(), M()) : [];
    const parent = marksOn() && A.hasChat() ? branchParent() : '';
    // 0.96: справа — 📞 и 🔍 (moon.js); без закладок полоса остаётся ради них, слева тогда — глава
    let extra = '';
    try { extra = A.hasChat() ? A.barExtra?.() || '' : ''; } catch (e) { console.warn('[Life] полоса: кнопки', e); }
    const marksPart = !!c.bar && (list.length > 0 || !!parent);
    if (!chatEl?.parentElement || (!marksPart && !extra)) { bar?.remove(); paintPen(); return; }
    if (!bar) {
        bar = document.createElement('div');
        bar.id = 'lf-marks';
        bar.addEventListener('click', onBarClick);
        chatEl.parentElement.insertBefore(bar, chatEl);
    }
    if (cur >= list.length) cur = Math.max(0, list.length - 1);
    const x = marksPart ? list[cur] : null;
    const label = x ? (x.mk.t || x.mk.snip || 'закладка') : '';
    let title = '';
    if (!marksPart) { try { title = A.barTitle?.() || ''; } catch { /* */ } }
    const html = `${title}${marksPart && parent ? `<button class="lf-mk-src" data-mk="src" title="Ветка: вернуться в исходный чат «${esc(parent)}»">⤺ <span>к исходнику</span></button>` : ''}
        ${x ? `<button class="lf-mk-main" data-mk="go" title="к посту${x.i >= 0 ? ` #${x.i}` : ''}">🔖 <b>${esc(A.cut(label, 60))}</b>${x.i < 0 ? ' <i>пост удалён</i>' : ''}${list.length > 1 ? ` <small>${cur + 1}/${list.length}</small>` : ''}</button>
        ${list.length > 1 ? '<button data-mk="prev" title="предыдущая">‹</button><button data-mk="next" title="следующая">›</button>' : ''}
        <button data-mk="all" title="все закладки">☰</button>` : ''}${extra ? `<span class="lf-mk-sp"></span>${extra}` : ''}`;
    const sig = A.hash(html);
    if (bar.dataset.sig !== sig) { bar.innerHTML = html; bar.dataset.sig = sig; }
    paintPen();
}

async function onBarClick(ev) {
    const b = ev.target.closest('[data-mk]');
    if (!b) return;
    ev.preventDefault();
    ev.stopPropagation();
    const list = marksSorted(A.chatArr(), M());
    switch (b.dataset.mk) {
        case 'src': {
            const p = branchParent();
            try { await A.ctx().executeSlashCommandsWithOptions?.('/checkpoint-exit'); } catch (e) { A.toast('warning', `Не открылся «${esc(p)}»: ${esc(String(e?.message || e))}`, '⤺ Исходник'); }
            return;
        }
        case 'go': if (list[cur]) await go(list[cur].i); return;
        case 'prev': cur = (cur - 1 + list.length) % list.length; paintMarksBar(); if (list[cur]) await go(list[cur].i); return;
        case 'next': cur = (cur + 1) % list.length; paintMarksBar(); if (list[cur]) await go(list[cur].i); return;
        case 'all': A.openDays?.(); setTimeout(() => document.querySelector('#lf-dialog .lf-marks-list')?.scrollIntoView({ block: 'start' }), 350); return;
        default: try { await A.barClick?.(b.dataset.mk, b); } catch (e) { console.warn('[Life] полоса', e); }
    }
}

// ───────────── плавающая ✎ ─────────────

let pen = null;
let penMenu = false;

function placePen() {
    if (!pen) return;
    const p = cfg().penPos;
    const w = window.innerWidth, h = window.innerHeight;
    const x = p && Number.isFinite(p.x) ? p.x * w : w - 82;
    const y = p && Number.isFinite(p.y) ? p.y * h : h - 268;
    pen.style.left = `${Math.round(Math.min(Math.max(6, x), w - 48))}px`;
    pen.style.top = `${Math.round(Math.min(Math.max(60, y), h - 96))}px`;
}

export function paintPen() {
    if (!A) return;
    const want = marksOn() && cfg().pen && A.hasChat() && A.chatArr().some(m => m && !m.is_user && !m.is_system);
    if (!want) { pen?.remove(); pen = null; penMenu = false; return; }
    if (pen && pen.isConnected) return;
    pen = document.createElement('div');
    pen.id = 'lf-pen';
    pen.title = '✎ Правка последнего ответа · потяни — переставить';
    pen.innerHTML = '<span class="lf-pen-b">✎</span><div class="lf-pen-menu" hidden></div>';
    document.body.append(pen);
    placePen();
    let drag = null;
    const btn = pen.querySelector('.lf-pen-b');
    btn.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, l: pen.offsetLeft, t: pen.offsetTop, moved: false }; try { btn.setPointerCapture(e.pointerId); } catch { /* */ } });
    btn.addEventListener('pointermove', (e) => {
        if (!drag) return;
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (!drag.moved && Math.hypot(dx, dy) < 7) return;
        drag.moved = true;
        pen.classList.add('drag');
        pen.style.left = `${Math.min(Math.max(6, drag.l + dx), window.innerWidth - 48)}px`;
        pen.style.top = `${Math.min(Math.max(60, drag.t + dy), window.innerHeight - 96)}px`;
    });
    const up = () => {
        if (!drag) return;
        const moved = drag.moved;
        drag = null;
        pen.classList.remove('drag');
        if (moved) { cfg().penPos = { x: pen.offsetLeft / window.innerWidth, y: pen.offsetTop / window.innerHeight }; A.saveSettings(); return; }
        toggleMenu();
    };
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointercancel', () => { drag = null; pen?.classList.remove('drag'); });
    // таверна закрывает свои шторки на любой тап мимо — наш тап ей не нужен
    for (const t of ['mousedown', 'touchstart']) pen.addEventListener(t, (e) => e.stopPropagation(), { passive: true });
    pen.querySelector('.lf-pen-menu').addEventListener('click', onPenMenu);
    document.addEventListener('pointerdown', (e) => { if (penMenu && pen && !pen.contains(e.target)) toggleMenu(false); }, true);
}

function aiIdx(skip = 0) {
    const chat = A.chatArr();
    for (let i = chat.length - 1, n = 0; i >= 0; i--) if (chat[i] && !chat[i].is_user && !chat[i].is_system) { if (n === skip) return i; n++; }
    return -1;
}
function userIdx() { const chat = A.chatArr(); for (let i = chat.length - 1; i >= 0; i--) if (chat[i]?.is_user) return i; return -1; }

function toggleMenu(want) {
    if (!pen) return;
    penMenu = want ?? !penMenu;
    const box = pen.querySelector('.lf-pen-menu');
    if (!penMenu) { box.hidden = true; return; }
    const last = aiIdx(0), prev = aiIdx(1), mine = userIdx();
    const mk = last >= 0 ? markOn(A.chatArr(), M(), last) : null;
    box.innerHTML = `<button data-pen="last">✎ <b>Последний ответ</b><small>${last >= 0 ? `#${last}` : ''}</small></button>
        ${prev >= 0 ? `<button data-pen="prev">✎ Предыдущий ответ<small>#${prev}</small></button>` : ''}
        ${mine >= 0 ? `<button data-pen="mine">✎ Свой последний пост<small>#${mine}</small></button>` : ''}
        ${last >= 0 ? `<button data-pen="mark">${mk ? '🔖 Снять закладку' : '🏷 Закладка на ответ'}</button>` : ''}`;
    box.hidden = false;
    // меню — в сторону экрана, где больше места
    box.classList.toggle('left', pen.offsetLeft > window.innerWidth / 2);
    box.classList.toggle('up', pen.offsetTop > window.innerHeight / 2);
}

async function onPenMenu(ev) {
    const b = ev.target.closest('[data-pen]');
    if (!b) return;
    ev.preventDefault();
    ev.stopPropagation();
    toggleMenu(false);
    const k = b.dataset.pen;
    if (k === 'mark') { const i = aiIdx(0); const on = markToggle(i); A.toast('success', on ? 'Закладка поставлена' : 'Закладка снята', '🔖', { timeOut: 1400 }); A.paintSoon?.(); paintMarksBar(); return; }
    if (k === 'mine') {
        const i = userIdx();
        await A.jumpTo?.(i);
        setTimeout(() => { const el = document.querySelector(`#chat .mes[mesid="${i}"]`); el?.scrollIntoView({ block: 'center' }); el?.querySelector('.mes_edit')?.click(); }, 300);
        return;
    }
    const i = aiIdx(k === 'prev' ? 1 : 0);
    if (i < 0) return;
    A.fixOpen?.(i);
    await A.jumpTo?.(i);
    setTimeout(() => {
        const el = document.querySelector(`#chat .mes[mesid="${i}"]`);
        (el?.querySelector('.lf-fix') || el)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 380);
}

// ───────────── клики: пост, «Дни» ─────────────

export async function marksClick(act, el) {
    if (!act.startsWith('mk-')) return false;
    const done = () => { A.saveMeta(); A.paintSoon?.(); paintMarksBar(); A.render?.(); return true; };
    switch (act) {
        case 'mk-tog': {
            const i = Number(el.dataset.mes);
            const on = markToggle(i);
            if (on === null) return true;
            A.toast('success', on ? 'Закладка поставлена — она в полосе над чатом и в «Днях»' : 'Закладка снята', '🔖', { timeOut: 1800 });
            return done();
        }
        case 'mk-go': { const mk = markById(el.dataset.id); if (mk) await go(markIndex(A.chatArr(), mk)); return true; }
        case 'mk-edit': {
            const mk = markById(el.dataset.id);
            if (!mk) return true;
            const i = markIndex(A.chatArr(), mk);
            A.openSheet(`🔖 Закладка${i >= 0 ? ` · #${i}` : ''}`, `
                <div class="lf-field"><label>Подпись</label><input type="text" data-in="mk-t" value="${esc(mk.t || '')}" placeholder="${esc(A.cut(mk.snip || '', 60))}"></div>
                <div class="lf-hint">«${esc(A.cut(mk.snip || '', 160))}»${mk.day ? ` · ${esc(mk.day)}` : ''}${i < 0 ? ' · пост удалён' : ''}</div>
                <div class="lf-actions"><button class="lf-btn primary" data-act="mk-save" data-id="${esc(mk.id)}">Сохранить</button>${i >= 0 ? `<button class="lf-btn" data-act="mk-go" data-id="${esc(mk.id)}">К посту</button>` : ''}<button class="lf-btn ghost" data-act="mk-del" data-id="${esc(mk.id)}">Снять</button></div>`);
            return true;
        }
        case 'mk-save': {
            const mk = markById(el.dataset.id);
            const box = el.closest('.lf-sheet') || document;
            if (mk) mk.t = String(box.querySelector('[data-in="mk-t"]')?.value || '').trim().slice(0, 80);
            A.closeSheet?.();
            return done();
        }
        case 'mk-del': {
            const list = M();
            const k = list.findIndex(x => x.id === el.dataset.id);
            if (k >= 0) list.splice(k, 1);
            A.closeSheet?.();
            return done();
        }
        case 'mk-set': { const c = cfg(); c[el.dataset.k] = !c[el.dataset.k]; A.saveSettings(); paintMarksBar(); paintPen(); A.render?.(); return true; }
        case 'mk-pen-reset': delete cfg().penPos; A.saveSettings(); placePen(); return true;
    }
    return false;
}

/** «Дни»: все закладки — рядом с днями под булавкой. */
export function marksHtml() {
    if (!A?.hasChat?.() || cfg().on === false) return '';
    const chat = A.chatArr();
    const list = marksSorted(chat, M());
    const c = cfg();
    const sw = (k, label) => `<button class="lf-chip${c[k] ? ' on' : ''}" data-act="mk-set" data-k="${k}">${label}</button>`;
    return `${A.sec('Закладки', list.length ? `${list.length}` : '🏷 в меню ⋯ под постом')}
    <div class="lf-marks-list">${list.map(({ mk, i }) => `<div class="lf-mark-row${i < 0 ? ' gone' : ''}">
        <button class="lf-mark-go" data-act="mk-go" data-id="${esc(mk.id)}"><b>🔖 ${esc(A.cut(mk.t || mk.snip || 'закладка', 70))}</b><small>${i >= 0 ? `#${i}` : 'пост удалён'}${mk.day ? ` · ${esc(mk.day)}` : ''}${mk.t ? ` · «${esc(A.cut(mk.snip, 60))}»` : ''}</small></button>
        <button class="lf-chip" data-act="mk-edit" data-id="${esc(mk.id)}" title="подпись или снять">${A.icon('pencil')}</button></div>`).join('') || '<div class="lf-empty small">Закладок нет. Поставить — 🏷 в меню ⋯ под любым постом, в «✎ править» или с плавающей ✎.</div>'}</div>
    <div class="lf-chips wrap">${sw('bar', 'полоса над чатом')}${sw('pen', 'плавающая ✎')}${c.penPos ? '<button class="lf-chip" data-act="mk-pen-reset">✎ — на место</button>' : ''}</div>
    <div class="lf-hint">Закладка держится за сам пост: выше удалят посты — не съедет. Пост удалили — закладка останется с цитатой, пока не снимешь.</div>`;
}
