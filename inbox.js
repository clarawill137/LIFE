// 🔔 Колокольчик (1.6) — по мотивам значка ответа и колокольчика TavernOS HUD (alewwi), код свой; см. NOTICE-HUD.md.
// Её выбор 15.12 — п. 19. Всё, что ждёт её решения, — в одном месте: ступени доверия «разрешить?», кубик маски,
// приглашения без ответа, «Назревает», стук в сцену, возраст не сходится с датой рождения. В шапке хаба — 🔔 с числом;
// тап — следующий вопрос (лист с ним), ещё тап — следующий; внизу листа — все разом.

import { knocks } from './knock.js';

let A = null;
const sources = [];
let pos = 0;
export function initInbox(api) { A = api; }
const esc = (v) => A.esc(v);
const on = () => !!A && A.settings().enabled !== false && A.settings().inbox?.on !== false;

/** Источник: fn() → [{ id, ico, t, html?() , open?() }]. */
export function inboxAdd(fn) { if (typeof fn === 'function') sources.push(fn); }

export function inboxList() {
    if (!on() || !A.hasChat?.()) return [];
    const out = [];
    for (const f of sources) { try { for (const x of f() || []) if (x?.t) out.push(x); } catch (e) { console.warn('[Life] колокольчик', e); } }
    return out;
}

// встроенные источники: приглашения, назревает, стук
export function inboxCore() {
    const cm = A.chatMeta();
    const out = [];
    for (const x of (cm.inv?.list || []).filter(y => y.st === 'open').slice(-3)) out.push({ id: `inv:${x.id}`, ico: '✉', t: `${A.shortName(x.from)} зовёт: ${x.what}${x.when ? ` (${x.when})` : ''} — принять?`, open: () => A.openTracker?.('inv') });
    for (const x of (cm.brew?.list || []).filter(y => y.st === 'new').slice(-3)) out.push({ id: `brew:${x.id}`, ico: '⏳', t: `Назревает: ${x.what}`, open: () => A.openTracker?.('brew') });
    try { for (const k of knocks().slice(0, 2)) out.push({ id: `kn:${k.id}`, ico: '🚪', t: `${A.shortName(k.who)} хочет ${k.how === 'call' ? 'позвонить' : k.how === 'text' ? 'написать' : 'войти'}${k.why ? ` — ${k.why}` : ''}`, open: () => { A.closeHub?.(); } }); } catch { /* стук выключен */ }
    return out;
}

function itemHtml(x, cur = false) {
    return `<div class="lf-inb-r${cur ? ' cur' : ''}"><span>${x.ico || '•'}</span><b>${esc(x.t)}</b>${x.mes !== undefined ? `<button class="lf-link" data-act="jump" data-mes="${x.mes}">#${x.mes}</button>` : ''}${x.open ? `<button class="lf-chip" data-act="inb-open" data-id="${esc(x.id)}">открыть</button>` : ''}</div>`;
}

export function inboxSheet() {
    const l = inboxList();
    if (!l.length) { A.toast('info', 'Ничего не ждёт твоего решения', '🔔', { timeOut: 1600 }); return; }
    pos = pos % l.length;
    const x = l[pos];
    const body = x.html ? (() => { try { return x.html(); } catch { return ''; } })() : '';
    A.openSheet(`🔔 Ждёт решения · ${pos + 1} из ${l.length}`, `${itemHtml(x, true)}${body ? `<div class="lf-inb-body">${body}</div>` : ''}
        ${l.length > 1 ? `<div class="lf-actions"><button class="lf-btn" data-act="inb-next">Следующее →</button></div>${A.sec('Все', String(l.length))}<div class="lf-inb">${l.map(y => itemHtml(y)).join('')}</div>` : ''}`);
    pos++;
}

/** 🔔 в шапке хаба с числом. */
export function inboxHead(app) {
    const r = app.querySelector('.lf-top-r');
    if (!r) return;
    let b = r.querySelector('.lf-inb-b');
    if (!on()) { b?.remove(); return; }
    if (!b) {
        b = document.createElement('button');
        b.className = 'lf-inb-b lf-star-keep';
        b.title = 'Что ждёт твоего решения';
        b.addEventListener('click', (ev) => { ev.preventDefault(); ev.stopPropagation(); inboxSheet(); });
        r.prepend(b);
    }
    const n = inboxList().length;
    const html = `🔔${n ? `<i>${n}</i>` : ''}`;
    if (b.innerHTML !== html) b.innerHTML = html;
    b.classList.toggle('has', n > 0);
}

export function inboxClick(act, el) {
    if (!act.startsWith('inb-')) return false;
    if (act === 'inb-next') { inboxSheet(); return true; }
    if (act === 'inb-open') {
        const x = inboxList().find(y => y.id === el.dataset.id);
        A.closeSheet?.();
        if (x?.open) setTimeout(() => { try { x.open(); } catch (e) { console.warn('[Life] колокольчик', e); } }, 200);
        return true;
    }
    return false;
}
