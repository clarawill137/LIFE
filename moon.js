// Life 0.96 — в духе MoonThemes (её «На все — да», 29.11.2026):
//  • подряд от одного — второй пост без аватарки и имени, тонкая полоска его цвета: читается как одна речь;
//  • меню поста снизу — по ⋯ и по долгому тапу на аватарку (долгий тап по тексту занят выделением и «пилюлей»
//    голоса — его не трогаю); «все кнопки таверны» — стоковый ряд, как был;
//  • страница героя — тап по имени или аватарке: где он, во что одет, раны, планы, что на уме; позвонить;
//  • над чатом 📞 и 🔍: звонок — заказ сцены через Пульт (Звонок как FaceTime покажет его сплитом), поиск — сразу
//    по постам, дням, Календарю и Кодексу.
// Всё выключается по отдельности в настройках (moon.group / sheet / profile / bar).

import { whereAll } from './whois.js';
import { storyNow } from './hudkit.js';
import { calList, calSoon } from './cal.js';
import { dayLabel } from './days.js';
import { hurtList } from './hurt.js';
import { innerThought } from './inner.js';
import { heroesNow } from './heroes.js';
import { dreamChip } from './dream.js';
import { kodeksFind } from './kodeks.js';
import { pultOrderSet } from './pult.js';
import { qcolorName } from './qcolor.js';
import { shoot } from './shots.js';
import { markToggle } from './marks.js';

let A = null;
const esc = (v) => A.esc(v);
const icon = (n, c = '') => A.icon(n, c);

export function moonCfg() {
    const s = A.settings();
    if (!s.moon || typeof s.moon !== 'object') s.moon = { group: true, sheet: true, profile: true, bar: true };
    return s.moon;
}
const on = (k) => !!A && A.settings().enabled !== false && moonCfg()[k] !== false;

export function initMoon(api) {
    A = api;
    if (initMoon.done) return;
    initMoon.done = true;
    document.addEventListener('click', onClick, true);
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('pointerup', cancelLong, true);
    document.addEventListener('pointercancel', cancelLong, true);
    document.addEventListener('pointermove', onMove, true);
    document.addEventListener('contextmenu', onContext, true);
    applyMoon();
}

/** Классы на body: стоковый ⋯ и аватарки без «сохранить картинку» — только когда меню включено. */
export function applyMoon() {
    if (!A) return;
    document.body.classList.toggle('lf-moon-sheet', on('sheet'));
    document.body.classList.toggle('lf-moon-prof', on('profile'));
    if (!on('group')) document.querySelectorAll('#chat .mes.lf-grp').forEach(el => { el.classList.remove('lf-grp'); el.style.removeProperty('--lf-grp-c'); });
}

// ───────────── подряд от одного ─────────────

/** Кто говорит в посте — ключ для «подряд»; '' — не склеивать (система, рассказчик, пост на двоих). */
function authorKey(el) {
    if (!el?.classList?.contains('mes') || !el.hasAttribute('mesid')) return '';
    if (el.getAttribute('is_system') === 'true' || el.classList.contains('smallSysMes') || el.classList.contains('lf-duo')) return '';
    const m = A.chatArr()[Number(el.getAttribute('mesid'))];
    if (!m || m.is_system || m.extra?.type === 'narrator' || m.extra?.type === 'comment' || m.extra?.isSmallSys) return '';
    if (typeof m.mes === 'string' && m.mes.includes('[[')) return '';   // «[[Баки]] … [[Наташа]]» — пост на двоих
    const ava = m.is_user ? (m.force_avatar || '') : (m.original_avatar || m.force_avatar || '');
    return `${m.is_user ? 'u' : 'c'}|${String(m.name || '').trim().toLowerCase()}|${ava}`;
}

export function paintMoon(el, id) {
    const k = on('group') ? authorKey(el) : '';
    const prev = el.previousElementSibling;
    const want = !!k && !!prev && k === authorKey(prev);
    el.classList.toggle('lf-grp', want);
    if (!want) { el.style.removeProperty('--lf-grp-c'); return; }
    const m = A.chatArr()[id];
    const who = m?.is_user ? A.ctx().name1 : (A.canonName(m?.name || '') || m?.name || '');
    const c = qcolorName(who, el.querySelector('.mes_text'));
    if (c) el.style.setProperty('--lf-grp-c', c); else el.style.removeProperty('--lf-grp-c');
}

// ───────────── тапы по чату ─────────────

let pass = false;         // «все кнопки таверны»: этот клик по ⋯ — таверне
let longAt = 0;           // когда сработал долгий тап (следующий клик по аватарке — не страница героя)
let longT = null;
let downXY = null;

const mesOf = (t) => t?.closest?.('#chat .mes[mesid]') || null;
const idOf = (el) => Number(el?.getAttribute('mesid'));

/** Кто на аватарке или в имени: у поста на двоих вторая половинка — второй. */
function whoAt(t, el) {
    const m = A.chatArr()[idOf(el)];
    if (!m || m.is_system) return '';
    const half = t.closest('.lf-duo-ava');
    if (half?.title) return half.title;
    const nm = t.closest('.lf-duo-nm');
    if (nm) { const n = nm.textContent.replace(/^&\s*/, '').split(',')[0].trim(); if (n) return n; }
    return m.is_user ? (m.name || A.ctx().name1) : (m.name || '');
}

function onClick(ev) {
    if (pass || !A || A.settings().enabled === false) return;
    const t = ev.target;
    if (!(t instanceof Element)) return;
    const el = mesOf(t);
    if (!el) return;
    if (on('sheet') && t.closest('.extraMesButtonsHint')) {
        ev.preventDefault(); ev.stopPropagation(); ev.stopImmediatePropagation();
        openActions(idOf(el));
        return;
    }
    if (!on('profile') && !on('sheet')) return;
    const avaHit = t.closest('.mesAvatarWrapper .avatar, .mesAvatarWrapper');
    if (avaHit && Date.now() - longAt < 900) { ev.preventDefault(); ev.stopPropagation(); ev.stopImmediatePropagation(); return; }
    if (!on('profile')) return;
    const nameHit = t.closest('.ch_name .name_text, .ch_name .lf-duo-nm');
    if ((avaHit && t.closest('.avatar')) || nameHit) {
        const who = whoAt(t, el);
        if (!who) return;
        ev.preventDefault(); ev.stopPropagation(); ev.stopImmediatePropagation();
        openProfile(who, el);
    }
}

function onDown(ev) {
    cancelLong();
    if (!A || !on('sheet') || (ev.pointerType === 'mouse' && ev.button !== 0)) return;
    const t = ev.target;
    if (!(t instanceof Element) || !t.closest('#chat .mes .mesAvatarWrapper .avatar')) return;
    const el = mesOf(t);
    if (!el) return;
    downXY = [ev.clientX, ev.clientY];
    longT = setTimeout(() => {
        longT = null;
        longAt = Date.now();
        try { navigator.vibrate?.(12); } catch { /* */ }
        openActions(idOf(el));
    }, 480);
}
function onMove(ev) {
    if (!longT || !downXY) return;
    if (Math.abs(ev.clientX - downXY[0]) + Math.abs(ev.clientY - downXY[1]) > 12) cancelLong();
}
function cancelLong() { if (longT) { clearTimeout(longT); longT = null; } downXY = null; }

function onContext(ev) {
    if (!A || !on('sheet')) return;
    const t = ev.target;
    if (!(t instanceof Element) || !t.closest('#chat .mes .mesAvatarWrapper .avatar')) return;
    ev.preventDefault();
    if (Date.now() - longAt < 900) return;   // долгий тап уже открыл
    const el = mesOf(t);
    if (el) { longAt = Date.now(); openActions(idOf(el)); }
}

// ───────────── окна (в верхнем слое — над темой и над чатом) ─────────────

function dlg(id, cls) {
    let d = document.getElementById(id);
    if (!d) {
        d = document.createElement('dialog');
        d.id = id;
        d.className = `lf-mdlg ${cls}`;
        d.addEventListener('click', (ev) => { if (ev.target === d) close(d); });
        d.addEventListener('cancel', (ev) => { ev.preventDefault(); close(d); });
        document.body.append(d);
    }
    return d;
}
function show(d) {
    try { if (!d.open) d.showModal(); } catch { d.setAttribute('open', ''); }
    // фокус — на само окно, а не на первую кнопку (иначе у неё рамка, будто выбрана)
    const box = d.firstElementChild;
    try { if (box) { box.setAttribute('tabindex', '-1'); box.focus({ preventScroll: true }); } } catch { /* */ }
    requestAnimationFrame(() => d.classList.add('in'));
}
function close(d) {
    if (!d) return;
    d.classList.remove('in');
    setTimeout(() => { try { d.close(); } catch { d.removeAttribute('open'); } }, 180);
}
const closeAll = () => ['lf-mact', 'lf-mprof', 'lf-mcall', 'lf-mfind'].forEach(id => { const d = document.getElementById(id); if (d?.open) close(d); });

// ───────────── меню поста ─────────────

const snipOf = (m) => A.cut(String(A.plainText?.(m?.mes || '') || m?.mes || '').replace(/\s+/g, ' ').trim(), 90);

export function openActions(i) {
    const m = A.chatArr()[i];
    const el = document.querySelector(`#chat .mes[mesid="${i}"]`);
    if (!m || !el) return;
    const last = i === A.chatArr().length - 1;
    const name = m.is_user ? (m.name || A.ctx().name1) : (m.name || '');
    const marked = (() => { try { return !!A.markHas?.(i); } catch { return false; } })();
    const row = (act, ic, t, cls = '') => `<button class="lf-ma-it${cls}" data-ma="${act}">${icon(ic)}<span>${t}</span></button>`;
    const d = dlg('lf-mact', 'lf-msheet');
    d.dataset.mes = String(i);
    d.innerHTML = `<div class="lf-ma">
        <div class="lf-ma-grab"></div>
        <div class="lf-ma-head">${A.ava(A.canonName(name) || name, 'sm')}<span><b>${esc(A.shortName(A.canonName(name) || name) || name)}</b> <small>#${i}</small><em>${esc(snipOf(m))}</em></span></div>
        ${el.querySelector('.mes_edit') ? row('edit', 'pencil', 'Править') : ''}
        ${last && !m.is_user && el.querySelector('.swipe_right') ? row('swipe', 'refresh', 'Ещё вариант') : ''}
        ${row('copy', 'layers', 'Копировать')}
        ${A.markHas ? row('mark', 'flag', marked ? 'Убрать из закладок' : 'В закладки') : ''}
        ${!m.is_system ? row('shot', 'film', 'Кадр из этого места') : ''}
        ${row('del', 'trash', 'Удалить', ' red')}
        ${el.querySelector('.extraMesButtonsHint') ? row('stock', 'more', 'Все кнопки таверны', ' dim') : ''}
    </div>`;
    d.onclick = (ev) => {
        if (ev.target === d) { close(d); return; }
        const b = ev.target.closest('[data-ma]');
        if (b) doAction(b.dataset.ma, i, b);
    };
    show(d);
}

async function doAction(act, i, b) {
    const d = document.getElementById('lf-mact');
    const el = document.querySelector(`#chat .mes[mesid="${i}"]`);
    const click = (sel) => { const x = el?.querySelector(sel); if (x) { pass = true; try { x.click(); } finally { pass = false; } return true; } return false; };
    switch (act) {
        case 'edit': close(d); setTimeout(() => click('.mes_edit'), 190); return;
        case 'swipe': close(d); setTimeout(() => click('.swipe_right'), 190); return;
        case 'copy': {
            // таверна копирует по pointerup (не по click); окно закрыть сразу — пока оно модальное, чат «инертен»
            try { d.classList.remove('in'); d.close(); } catch { /* */ }
            const x = el?.querySelector('.mes_copy');
            if (x) { pass = true; try { x.dispatchEvent(new PointerEvent('pointerup', { bubbles: true })); } finally { pass = false; } return; }
            try { await navigator.clipboard.writeText(String(A.chatArr()[i]?.mes || '')); A.toast('success', 'Скопировано', '✦ Life', { timeOut: 1400 }); } catch { /* */ }
            return;
        }
        case 'mark': {
            let r = null;
            try { r = markToggle(i); } catch (e) { console.warn('[Life] меню: закладка', e); }
            close(d);
            A.toast('info', r ? 'Пост — в закладках' : 'Закладка снята', '🔖 Закладки', { timeOut: 1600 });
            try { A.paintSoon?.(); A.marksBar?.(); } catch { /* */ }
            return;
        }
        case 'shot': {
            close(d);
            A.toast('info', 'Снимаю кадр — появится в посте', '🎞 Кадр', { timeOut: 2200 });
            try { await shoot(i, { kind: 'frame' }); } catch (e) { A.toast('warning', esc(String(e?.message || e)), '🎞 Кадр'); }
            return;
        }
        case 'del': {
            close(d);
            setTimeout(async () => {
                try { await A.ctx().deleteMessage?.(i, undefined, true); } catch (e) { A.toast('warning', esc(String(e?.message || e)), '✦ Life'); }
            }, 190);
            return;
        }
        case 'stock': {
            close(d);
            setTimeout(() => click('.extraMesButtonsHint'), 190);
            return;
        }
    }
}

// ───────────── страница героя ─────────────

const fmtWhen = () => {
    try {
        const t = storyNow(A);
        if (!t) return '';
        const x = new Date(t);
        const p = (n) => String(n).padStart(2, '0');
        return `${p(x.getDate())}.${p(x.getMonth() + 1)}, ${p(x.getHours())}:${p(x.getMinutes())}`;
    } catch { return ''; }
};
const ddmm = (d) => { const m = String(d || '').match(/^\d{4}-(\d\d)-(\d\d)/); return m ? `${m[2]}.${m[1]}` : ''; };

/** Всё, что Life знает о человеке сейчас — коротко, для страницы. Каждый кусок — сам по себе: упал один — остальное есть. */
export function profileOf(name) {
    const who = A.canonName(name) || name;
    const U = A.canonName(A.ctx().name1) || A.ctx().name1;
    const st = A.worldState();
    const p = { who, short: A.shortName(who) || who, me: A.sameName(who, U), u: A.shortName(U) || U, chips: [] };
    const tryDo = (f) => { try { f(); } catch (e) { console.warn('[Life] страница героя', e); } };
    p.here = (st.scene?.characters_present || []).some(n => A.sameName(n, who));
    tryDo(() => { p.ava = A.avatarUrl(who, true) || ''; });
    tryDo(() => { p.mood = A.moodOf?.(who, st) || ''; });
    tryDo(() => { const w = whereAll().find(x => A.sameName(x.who, who)); if (w) { p.where = w.loc ? (A.placeName?.(w.loc) || w.loc) : ''; p.doing = w.doing || ''; } });
    p.when = fmtWhen();
    tryDo(() => { p.color = qcolorName(who); });
    if (!p.me) tryDo(() => {
        const r = A.relOf?.(who, U);
        const v = r ? (Number.isFinite(r.love) && r.love > 0 ? r.love : r.closeness) : null;
        if (Number.isFinite(v)) p.chips.push(['heart', `${p.u} · ${Math.round(v)}`, 'rel']);
    });
    tryDo(() => { for (const w of hurtList(who).slice(0, 2)) p.chips.push(['bandage', `${w.t}${w.part ? ` (${w.part})` : ''}${w.old ? ' · давнее' : ''}`, 'hurt']); });
    tryDo(() => { const worn = (A.wardrobeWorn?.(who) || []).map(e => e?.name).filter(Boolean); if (worn.length) p.chips.push(['shirt', A.cut(worn.slice(0, 3).join(', '), 60), 'wear']); });
    tryDo(() => { for (const e of calSoon(14).filter(e => (e.who || []).some(n => A.sameName(n, who))).slice(0, 2)) p.chips.push(['calendar', `${A.cut(e.title, 40)}${ddmm(e.d) ? ` · ${ddmm(e.d)}` : ''}`, 'plan']); });
    tryDo(() => {
        const list = globalThis.Angar?.carried?.(who);
        if (Array.isArray(list) && list.length) {
            const guns = list.filter(x => x?.gun).length;
            p.chips.push(['target', guns ? `при себе: ${guns} ${A.plural(guns, 'ствол', 'ствола', 'стволов')}${list.length > guns ? ` + ${list.length - guns}` : ''}` : `при себе: ${A.cut(list.map(x => x.name).join(', '), 40)}`, 'arms']);
        }
    });
    tryDo(() => { const t = innerThought(who); if (t) p.chips.push(['brain', `«${A.cut(t, 60)}»`, 'mind']); });
    // 1.1: мечта всей жизни — и сколько этапов пройдено
    if (!p.me) tryDo(() => { const t = dreamChip(who); if (t) p.chips.push(['star', t, 'dream']); });
    tryDo(() => { const h = heroesNow().find(x => A.sameName(x.name, who)); if (h) p.hero = String(h.h?.alias || '').trim() || 'герой'; });
    return p;
}

export function openProfile(name, el = null) {
    if (!A?.hasChat?.()) return;
    const p = profileOf(name);
    if (!p.ava && el) p.ava = el.querySelector('.mesAvatarWrapper .avatar img')?.getAttribute('src') || '';
    const d = dlg('lf-mprof', 'lf-msheet lf-mprof');
    const tint = p.color || 'var(--lf-rose2, #d98aa5)';
    const loc = [p.where, p.when].filter(Boolean).join(' · ');
    const canCall = !p.me;
    d.innerHTML = `<div class="lf-mp" style="--lf-mp-c:${esc(tint)}">
        <div class="lf-mp-cover">${p.ava ? `<img src="${esc(p.ava)}" alt="">` : ''}<span></span><button class="lf-mp-x" data-mp="x" title="Закрыть">${icon('x')}</button></div>
        <button class="lf-mp-ava" data-mp="zoom">${p.ava ? `<img src="${esc(p.ava)}" alt="">` : `<i>${esc(p.short.charAt(0).toUpperCase())}</i>`}</button>
        <div class="lf-mp-name">${esc(p.who)}</div>
        ${p.mood ? `<div class="lf-mp-sub">${esc(A.cut(p.mood, 120))}</div>` : ''}
        ${loc ? `<div class="lf-mp-sub">${icon('pin')} ${esc(loc)}${p.here ? ' <b>· рядом</b>' : ''}</div>` : ''}
        ${p.doing && !p.here ? `<div class="lf-mp-sub dim">${esc(A.cut(p.doing, 120))}</div>` : ''}
        ${p.chips.length ? `<div class="lf-mp-chips">${p.chips.map(([ic, t, k]) => `<span class="lf-mp-chip c-${k}">${icon(ic)}${esc(t)}</span>`).join('')}</div>` : '<div class="lf-mp-sub dim">Life о нём пока почти ничего не записал.</div>'}
        <div class="lf-mp-btns">
            ${canCall ? `<button data-mp="call"${p.here ? ' disabled title="Он рядом — зачем звонить"' : ''}>${icon('phone')}<span>Позвонить</span></button>` : ''}
            ${p.hero ? `<button data-mp="hero">${icon('shield')}<span>${esc(A.cut(p.hero, 16))}</span></button>` : ''}
            <button data-mp="all">${icon('book')}<span>Всё о ${p.me ? 'тебе' : esc(A.cut(p.short, 12))}</span></button>
        </div>
    </div>`;
    d.onclick = (ev) => {
        if (ev.target === d) { close(d); return; }
        const b = ev.target.closest('[data-mp]');
        if (!b) return;
        switch (b.dataset.mp) {
            case 'x': close(d); return;
            case 'zoom': if (p.ava) { try { A.lightbox?.(p.ava, p.who); } catch { /* */ } } return;
            case 'call': close(d); setTimeout(() => callSheet(p.who), 190); return;
            case 'hero': close(d); A.openWorld?.('heroes'); return;
            case 'all': close(d); A.openPerson?.(p.who); return;
        }
    };
    show(d);
}

// ───────────── 📞 звонок — заказ сцены через Пульт ─────────────

function callText(who, video) {
    const U = A.shortName(A.canonName(A.ctx().name1) || A.ctx().name1) || 'она';
    const W = A.shortName(who) || who;
    return `[Заказ сцены от ${U} — «звонок ${W}»: ${U} звонит ${W}${video ? ' по видео' : ''}. Звонок — живая сцена: голос ${W} и фон вокруг — где ${W} сейчас и чем ${W} был(а) занят(а) до звонка, по дню и делам; возьмёт ли трубку и как ответит — по характеру и обстоятельствам. Сведи к этому в этом ответе естественно, из того, что уже есть в сцене; за ${U} не решай и не говори.]`;
}

function placeCall(who, video) {
    const W = A.shortName(who) || who;
    if (!pultOrderSet(`${video ? '🎥' : '📞'} звонок — ${W}`, callText(who, video))) { A.toast('warning', 'Нет открытого чата', '📞 Звонок'); return; }
    A.toast('info', `${video ? 'Видеозвонок' : 'Звонок'} ${W} — в следующем ответе. Отменить — в Пульте`, '📞 Звонок', { timeOut: 3200 });
}

function callSheet(only = '') {
    const st = A.worldState();
    const U = A.canonName(A.ctx().name1) || A.ctx().name1;
    const here = (st.scene?.characters_present || []).map(n => A.canonName(n) || n);
    let names = only ? [A.canonName(only) || only] : [...new Set([...(A.groupMembers?.() || []).map(n => A.canonName(n) || n), ...(A.castNames?.(st) || [])])];
    names = names.filter(n => n && !A.sameName(n, U));
    let wl = [];
    try { wl = whereAll(); } catch { /* */ }
    const d = dlg('lf-mcall', 'lf-msheet');
    d.innerHTML = `<div class="lf-ma">
        <div class="lf-ma-grab"></div>
        <div class="lf-ma-title">${icon('phone')} Кому позвонить</div>
        <div class="lf-ma-hint">Звонок уйдёт заказом сцены в следующий ответ (как «Заказать сцену» в Пульте); Звонок как FaceTime покажет его сплитом.</div>
        ${names.length ? names.map(n => {
            const isHere = here.some(h => A.sameName(h, n));
            const w = wl.find(x => A.sameName(x.who, n));
            const where = isHere ? 'рядом, в этой сцене' : w?.loc ? (A.placeName?.(w.loc) || w.loc) : '';
            return `<div class="lf-mc-row${isHere ? ' here' : ''}">${A.ava(n, 'sm')}<span><b>${esc(A.shortName(n) || n)}</b>${where ? `<small>${esc(A.cut(where, 50))}</small>` : ''}</span>
                <button data-mc="call" data-who="${esc(n)}" title="Позвонить"${isHere ? ' disabled' : ''}>${icon('phone')}</button>
                <button data-mc="video" data-who="${esc(n)}" title="По видео"${isHere ? ' disabled' : ''}>${icon('video')}</button></div>`;
        }).join('') : '<div class="lf-ma-hint">В этом чате звонить некому.</div>'}
    </div>`;
    d.onclick = (ev) => {
        if (ev.target === d) { close(d); return; }
        const b = ev.target.closest('[data-mc]');
        if (!b || b.disabled) return;
        placeCall(b.dataset.who, b.dataset.mc === 'video');
        close(d);
    };
    show(d);
}

// ───────────── 🔍 поиск ─────────────

const nz = (s) => String(s ?? '').toLowerCase().replace(/ё/g, 'е').replace(/\s/g, ' ');
const flatMemo = new WeakMap();
function flatOf(m) {
    const src = String(m?.mes ?? '');
    const c = flatMemo.get(m);
    if (c && c.src === src) return c;
    let text = '';
    try { text = String(A.plainText?.(src) ?? src); } catch { text = src; }
    text = text.replace(/<[^>]*>/g, ' ').replace(/[ \t]+/g, ' ');
    const out = { src, text, low: nz(text) };
    flatMemo.set(m, out);
    return out;
}
/** Кусок вокруг совпадения, совпадение — <mark>. */
function snip(text, low, at, len, w = 46) {
    const a = Math.max(0, at - w), b = Math.min(text.length, at + len + w);
    return `${a > 0 ? '…' : ''}${esc(text.slice(a, at))}<mark>${esc(text.slice(at, at + len))}</mark>${esc(text.slice(at + len, b))}${b < text.length ? '…' : ''}`;
}

const find = { q: '', t: null, seq: 0 };

function findSheet() {
    const d = dlg('lf-mfind', 'lf-msheet lf-mfind');
    d.innerHTML = `<div class="lf-ma">
        <div class="lf-ma-grab"></div>
        <label class="lf-mf-in">${icon('search')}<input type="search" placeholder="Найти: посты, дни, Календарь, Кодекс" value="${esc(find.q)}" autocomplete="off"></label>
        <div class="lf-mf-res"></div>
    </div>`;
    const inp = d.querySelector('input');
    inp.addEventListener('input', () => { find.q = inp.value; clearTimeout(find.t); find.t = setTimeout(runFind, 220); });
    d.onclick = (ev) => {
        if (ev.target === d) { close(d); return; }
        const b = ev.target.closest('[data-mf]');
        if (!b) return;
        const k = b.dataset.mf, v = b.dataset.v;
        close(d);
        setTimeout(async () => {
            if (k === 'post' || k === 'day') {
                const i = Number(v);
                if (!Number.isFinite(i)) return;
                try { await A.jumpTo?.(i); } catch { /* */ }
                setTimeout(() => {
                    const el = document.querySelector(`#chat .mes[mesid="${i}"]`);
                    if (!el) return;
                    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    el.classList.remove('lf-mark-hl'); void el.offsetWidth; el.classList.add('lf-mark-hl');
                    setTimeout(() => el.classList.remove('lf-mark-hl'), 1900);
                }, 260);
            } else if (k === 'cal') A.openWorld?.('cal');
            else if (k === 'kx') A.openKodeks?.(v);
        }, 190);
    };
    show(d);
    setTimeout(() => { try { inp.focus(); } catch { /* */ } }, 60);
    if (find.q.trim().length >= 2) runFind();
}

/** Сам поиск: всё по подстроке без регистра (ё = е). Возвращает данные — проверяется тестом без окна. */
export async function searchAll(qRaw, { posts = 40, rest = 8 } = {}) {
    const q = nz(qRaw).trim().replace(/ +/g, ' ');
    const out = { q, posts: [], postsMore: 0, days: [], cal: [], kx: [] };
    if (q.length < 2) return out;
    const chat = A.chatArr();
    for (let i = chat.length - 1; i >= 0; i--) {
        const m = chat[i];
        if (!m || m.is_system) continue;
        const f = flatOf(m);
        const at = f.low.indexOf(q);
        if (at < 0) continue;
        if (out.posts.length >= posts) { out.postsMore++; continue; }
        out.posts.push({ i, who: m.is_user ? (m.name || A.ctx().name1) : (m.name || ''), html: snip(f.text, f.low, at, q.length) });
    }
    try {
        const sum = A.chatMeta().days?.sum || {};
        for (const [k, v] of Object.entries(sum).sort((a, b) => (a[0] < b[0] ? 1 : -1))) {
            const text = String(v?.text || '');
            const at = nz(text).indexOf(q);
            if (at < 0) continue;
            let label = k;
            try { label = dayLabel(k) || k; } catch { /* */ }
            out.days.push({ key: k, label, from: Number.isFinite(v?.from) ? v.from : null, html: snip(text, nz(text), at, q.length, 60) });
            if (out.days.length >= rest) break;
        }
    } catch (e) { console.warn('[Life] поиск: дни', e); }
    try {
        for (const e of calList()) {
            const t = `${e.title || ''}`;
            const at = nz(t).indexOf(q);
            if (at < 0) continue;
            out.cal.push({ id: e.id, d: e.d, html: `${ddmm(e.d) ? `${esc(ddmm(e.d))} · ` : ''}${snip(t, nz(t), at, q.length, 60)}`, st: e.st, kind: e.kind || '' });
        }
        out.cal.sort((a, b) => String(b.d || '').localeCompare(String(a.d || '')));
        out.cal = out.cal.slice(0, rest);
    } catch (e) { console.warn('[Life] поиск: календарь', e); }
    try {
        for (const x of await kodeksFind(q, rest)) {
            const tl = nz(x.title), at = tl.indexOf(q);
            const ta = at < 0 ? nz(x.text).indexOf(q) : -1;
            out.kx.push({ key: x.key, sec: x.sec, html: at >= 0 ? snip(x.title, tl, at, q.length, 80) : esc(A.cut(x.title, 80)), sub: ta >= 0 ? snip(x.text, nz(x.text), ta, q.length, 40) : '' });
        }
    } catch (e) { console.warn('[Life] поиск: кодекс', e); }
    return out;
}

async function runFind() {
    const d = document.getElementById('lf-mfind');
    const box = d?.querySelector('.lf-mf-res');
    if (!box) return;
    const seq = ++find.seq;
    if (find.q.trim().length < 2) { box.innerHTML = '<div class="lf-ma-hint">Хотя бы две буквы. Ищу сразу везде: в постах (свежие сверху), в днях, в Календаре, в Кодексе мира.</div>'; return; }
    box.innerHTML = '<div class="lf-ma-hint">Ищу…</div>';
    const r = await searchAll(find.q);
    if (seq !== find.seq) return;
    const sec = (t, n, more = 0) => `<div class="lf-mf-h">${t}<small>${n}${more ? `+${more}` : ''}</small></div>`;
    const nameOf = (n) => esc(A.shortName(A.canonName(n) || n) || n);
    const html = [
        r.posts.length ? `${sec('Посты', r.posts.length, r.postsMore)}${r.posts.map(x => `<button class="lf-mf-r" data-mf="post" data-v="${x.i}"><b>#${x.i}</b> ${x.html}${x.who ? ` <small>· ${nameOf(x.who)}</small>` : ''}</button>`).join('')}` : '',
        r.days.length ? `${sec('Дни', r.days.length)}${r.days.map(x => `<button class="lf-mf-r" data-mf="day" data-v="${x.from ?? ''}"><b>${esc(x.label)}</b> — ${x.html}</button>`).join('')}` : '',
        r.cal.length ? `${sec('Календарь', r.cal.length)}${r.cal.map(x => `<button class="lf-mf-r" data-mf="cal" data-v="${esc(x.id)}">${x.html}${x.st && x.st !== 'open' ? ` <small>· ${x.st === 'done' ? 'было' : 'отменено'}</small>` : ''}</button>`).join('')}` : '',
        r.kx.length ? `${sec('Лор и Кодекс', r.kx.length)}${r.kx.map(x => `<button class="lf-mf-r" data-mf="kx" data-v="${esc(x.key)}">${x.html} <small>· ${esc(x.sec)}</small>${x.sub ? `<em>${x.sub}</em>` : ''}</button>`).join('')}` : '',
    ].join('');
    box.innerHTML = html || '<div class="lf-ma-hint">Ничего не нашла.</div>';
}

// ───────────── полоса над чатом ─────────────

export function moonBarHtml() {
    if (!on('bar') || !A?.hasChat?.()) return '';
    return `<button class="lf-mk-ic" data-mk="mn-call" title="Позвонить — сцена-звонок">${icon('phone')}</button><button class="lf-mk-ic" data-mk="mn-find" title="Поиск: посты, дни, Календарь, Кодекс">${icon('search')}</button>`;
}
export function moonBarTitle() {
    if (!on('bar') || !A?.hasChat?.()) return '';
    let t = '';
    try { const l = A.chapters?.() || []; const ch = l[l.length - 1]; t = String(ch?.title || '').trim(); } catch { /* */ }
    return `<button class="lf-mk-ttl" data-mk="mn-hub" title="Открыть Life">☰${t ? ` <b>${esc(A.cut(t, 40))}</b>` : ''}</button>`;
}
export function moonBarClick(kind) {
    if (kind === 'mn-call') { closeAll(); callSheet(); return true; }
    if (kind === 'mn-find') { closeAll(); findSheet(); return true; }
    if (kind === 'mn-hub') { A.openHub?.('scene'); return true; }
    return false;
}

/** Настройки — четыре выключателя (index.js ставит их под «Цветом реплик»). */
export function moonHtml(sw) {
    const c = moonCfg();
    return `${sw('group', 'Подряд от одного — второй пост без аватарки и имени, тонкая полоска его цвета', c, 'moon.group')}
        ${sw('sheet', 'Меню поста снизу — по ⋯ и долгому тапу на аватарку (стоковые кнопки — пунктом «Все кнопки таверны»)', c, 'moon.sheet')}
        ${sw('profile', 'Тап по имени или аватарке — страница героя: где он, одежда, раны, планы, позвонить', c, 'moon.profile')}
        ${sw('bar', 'Над чатом 📞 и 🔍: сцена-звонок и поиск по постам, дням, Календарю и Кодексу', c, 'moon.bar')}`;
}
