// Ловушка плавающих кнопок (0.82, идея — MoonThemes, код свой). Чужие расширения вешают свои круглые кнопки поверх
// чата (телефон, доска, гардероб…), на айфоне они закрывают текст. Ловушка собирает их в лоток за тонкой полоской
// у края экрана: тап по полоске — лоток выезжает, тап по кнопке — она работает как обычно.
// Кнопки НЕ переносятся в DOM: расширения ищут их и таскают сами. Кнопке ставится метка, а сгенерированный стиль
// кладёт эту метку в ячейку лотка; стереть стиль кнопки расширение может — ячейку это не сдвинет.
// Свои окна Life, свеча, ✎, Шарик Арта и окна таверны не ловятся никогда. Какие ловить и в каком порядке — в настройках.

let A = null;
export function initTrap(api) { A = api; }

const esc = (v) => A.esc(v);

const NEVER = '[id^="lf-"], [class^="lf-"], [class*=" lf-"], [id^="ar-"], [class*="ar-chibi"], [id^="dc-"], [class*="dc-catch"], #preloader, #load-spinner, #toast-container, #movingDivs, #sheld, #top-bar, #top-settings-holder, #bg1, #bg_custom, #form_sheld, dialog, iframe, canvas, video, audio, script, style, link, .popup, .drawer-content, #character_popup, #dialogue_popup, #shadow_popup';
const NAMES = { 'cl-quick-fab': 'Гардероб', 'DA-floating-container': 'Dream Album', 'moodtube-fab': 'MoodTube' };
const ONE = 40, GAP = 6, PAD = 8, TAB_H = 56;

function cfg() {
    const s = A.settings();
    if (!s.trap || typeof s.trap !== 'object') s.trap = {};
    const c = s.trap;
    if (c.on === undefined) c.on = true;
    if (c.side !== 'right') c.side = 'left';
    if (!Number.isFinite(c.y)) c.y = 0.42;
    if (!Array.isArray(c.order)) c.order = [];
    if (!Array.isArray(c.skip)) c.skip = [];
    if (c.hide === undefined) c.hide = true;    // тап по кнопке — лоток прячется
    if (c.out === undefined) c.out = true;      // тап мимо — прячется
    return c;
}
const on = () => !!A?.settings?.().enabled && cfg().on !== false;

const found = new Map();   // ключ → { el, w, h, asleep }
let tray = null, tab = null, rules = null, obs = null, timer = 0, press = null;
const keyOf = (el) => el.id || String(el.classList?.[0] || '');
const nameOf = (k, el) => NAMES[k] || el?.title || el?.getAttribute?.('aria-label') || k;

function shown(el) {
    const st = getComputedStyle(el);
    if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) < 0.05) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
}

/** Похоже на плавающую кнопку: fixed, видна, небольшая, на неё жмут. Чистая проверка по готовым числам — для тестов. */
export function looksFloating({ position, w, h, vh, pointer, hasButton }) {
    if (position !== 'fixed') return false;
    const short = Math.min(w, h), long = Math.max(w, h);
    if (short < 20 || short > 84 || long > vh * 0.7) return false;
    return !!(pointer || hasButton);
}

function isFloating(el) {
    try {
        if (el.matches(NEVER) || !keyOf(el)) return false;
        const st = getComputedStyle(el);
        if (st.position !== 'fixed' || !shown(el)) return false;
        const r = el.getBoundingClientRect();
        return looksFloating({ position: st.position, w: r.width, h: r.height, vh: window.innerHeight, pointer: /pointer|grab/.test(st.cursor), hasButton: !!el.querySelector('button, [role="button"], i, svg, img') });
    } catch { return false; }
}

function ordered() {
    const order = cfg().order;
    const rank = (k) => { const i = order.indexOf(k); return i < 0 ? order.length : i; };
    return [...found.keys()].sort((a, b) => rank(a) - rank(b));
}

function scan() {
    if (!on()) return;
    let changed = false;
    for (const [k, it] of found) {
        if (!it.el.isConnected) { found.delete(k); changed = true; continue; }
        const asleep = !shown(it.el);
        if (asleep !== !!it.asleep) { it.asleep = asleep; changed = true; }
    }
    for (const el of document.body.children) {
        if (el.hasAttribute('data-lf-trap') || found.has(keyOf(el)) || !isFloating(el)) continue;
        const r = el.getBoundingClientRect();
        found.set(keyOf(el), { el, w: r.width, h: r.height });
        changed = true;
        const c = cfg();
        if (!c.told) { c.told = true; A.saveSettings(); A.toast('info', 'Плавающие кнопки расширений собраны у края экрана — тапни по полоске. Какие ловить — в настройках Life.', '✦ Ловушка кнопок', { timeOut: 6000 }); }
    }
    if (!changed) return;
    document.documentElement.classList.add('lf-trap-quiet');
    layout();
    document.body.getBoundingClientRect();
    document.documentElement.classList.remove('lf-trap-quiet');
}

/** 1.17.3: что бы ни вставили в страницу и сколько раз — один обход на кадр, перед самой отрисовкой: размеры браузер в этот миг
 *  считает и так. Раньше каждое всплывшее окошко заставляло его пересчитать всю страницу заново. */
let due = 0;
const scanSoon = () => { if (!due) due = requestAnimationFrame(() => { due = 0; scan(); }); };

const isOpen = () => document.documentElement.classList.contains('lf-trap-open');
const setOpen = (v) => document.documentElement.classList.toggle('lf-trap-open', !!v);

function clearSlots(keep = []) {
    document.querySelectorAll('[data-lf-trap]').forEach(el => { if (!keep.includes(el)) { el.removeAttribute('data-lf-trap'); el.removeAttribute('data-lf-trap-one'); } });
}

function layout() {
    if (!tray) return;
    const c = cfg();
    const caught = ordered().filter(k => !c.skip.includes(k)).map(k => found.get(k)).filter(Boolean);
    const awake = caught.filter(x => !x.asleep);
    clearSlots(caught.map(x => x.el));
    caught.filter(x => x.asleep).forEach(x => x.el.setAttribute('data-lf-trap', 'asleep'));
    tab.hidden = tray.hidden = !awake.length;
    if (!awake.length) { rules.textContent = ''; setOpen(false); return; }
    const vh = window.innerHeight, vw = document.documentElement.clientWidth;
    const room = vh - 16 - PAD * 2;
    const cols = [{ items: [], w: 0, h: 0 }];
    for (const it of awake) {
        const one = Math.max(it.w, it.h) <= 64;
        if (one) it.el.setAttribute('data-lf-trap-one', ''); else it.el.removeAttribute('data-lf-trap-one');
        const w = one ? ONE : it.w, h = one ? ONE : it.h;
        let col = cols[cols.length - 1];
        if (col.items.length && col.h + GAP + h > room) { col = { items: [], w: 0, h: 0 }; cols.push(col); }
        col.h += (col.items.length ? GAP : 0) + h;
        col.w = Math.max(col.w, w);
        col.items.push({ el: it.el, w, h });
    }
    const trayW = Math.ceil(cols.reduce((a, x) => a + x.w, 0) + GAP * (cols.length - 1) + PAD * 2);
    const trayH = Math.ceil(Math.max(...cols.map(x => x.h)) + PAD * 2);
    const mid = Math.min(Math.max(TAB_H / 2 + 8, c.y * vh), vh - TAB_H / 2 - 8);
    const top = Math.round(Math.min(Math.max(8, mid - trayH / 2), Math.max(8, vh - trayH - 8)));
    const right = c.side === 'right';
    const shift = right ? trayW + 12 : -trayW - 12;
    const left0 = right ? vw - trayW : 0;
    let css = '', x = PAD, slot = 0;
    for (const col of cols) {
        let y = PAD;
        for (const it of col.items) {
            const left = Math.round(left0 + x + (col.w - it.w) / 2);
            it.el.setAttribute('data-lf-trap', String(slot));
            css += `html body [data-lf-trap="${slot}"]{top:${Math.round(top + y)}px !important;left:${left + shift}px !important}\nhtml.lf-trap-open body [data-lf-trap="${slot}"]{left:${left}px !important}\n`;
            y += it.h + GAP;
            slot++;
        }
        x += col.w + GAP;
    }
    rules.textContent = css;
    Object.assign(tray.style, { top: `${top}px`, width: `${trayW}px`, height: `${trayH}px` });
    tray.dataset.side = tab.dataset.side = right ? 'right' : 'left';
    tab.style.setProperty('--lf-trap-w', `${trayW}px`);
    tab.style.top = `${Math.round(mid - TAB_H / 2)}px`;
}

function onPress(ev) {
    const el = ev.target.closest?.('[data-lf-trap]') || null;
    press = { el, ours: !!(el || ev.target.closest?.('#lf-trap-tray, #lf-trap-tab')), x: ev.clientX, y: ev.clientY };
}
function onRelease(ev) {
    const was = press;
    press = null;
    if (!was || !isOpen() || Math.hypot(ev.clientX - was.x, ev.clientY - was.y) >= 10) return;
    const c = cfg();
    const hide = was.ours ? (was.el && c.hide && ev.target.closest?.('[data-lf-trap]') === was.el) : c.out;
    if (hide) setTimeout(() => setOpen(false), 150);
}

function bindTab() {
    let drag = null;
    tab.addEventListener('pointerdown', (e) => { drag = { y: e.clientY, moved: false }; try { tab.setPointerCapture(e.pointerId); } catch { /* */ } });
    tab.addEventListener('pointermove', (e) => {
        if (!drag) return;
        if (Math.abs(e.clientY - drag.y) > 6) drag.moved = true;
        if (!drag.moved) return;
        cfg().y = e.clientY / window.innerHeight;
        document.documentElement.classList.add('lf-trap-drag');
        layout();
    });
    tab.addEventListener('pointerup', () => {
        if (drag?.moved) A.saveSettings();
        else if (drag) { scan(); setOpen(!isOpen()); }
        drag = null;
        document.documentElement.classList.remove('lf-trap-drag');
    });
    tab.addEventListener('pointercancel', () => { drag = null; document.documentElement.classList.remove('lf-trap-drag'); });
    for (const t of ['mousedown', 'touchstart']) tab.addEventListener(t, (e) => e.stopPropagation(), { passive: true });
}

function start() {
    if (tray) return;
    tray = Object.assign(document.createElement('div'), { id: 'lf-trap-tray', hidden: true });
    tab = Object.assign(document.createElement('div'), { id: 'lf-trap-tab', hidden: true, title: 'Плавающие кнопки расширений' });
    rules = Object.assign(document.createElement('style'), { id: 'lf-trap-rules' });
    document.head.append(rules);
    document.body.append(tray, tab);
    bindTab();
    document.addEventListener('pointerdown', onPress, true);
    document.addEventListener('pointerup', onRelease, true);
    window.addEventListener('resize', layout);
    obs = new MutationObserver(scanSoon);
    obs.observe(document.body, { childList: true });
    timer = setInterval(scanSoon, 2500);
    scan();
}

function stop() {
    if (!tray) return;
    obs?.disconnect();
    clearInterval(timer);
    cancelAnimationFrame(due); due = 0;
    document.removeEventListener('pointerdown', onPress, true);
    document.removeEventListener('pointerup', onRelease, true);
    window.removeEventListener('resize', layout);
    clearSlots();
    setOpen(false);
    tray.remove(); tab.remove(); rules.remove();
    tray = tab = rules = obs = null;
    found.clear();
}

/** Включить/выключить по настройке (на загрузке — с задержкой: расширения вешают кнопки поздно). */
export function syncTrap(delay = 0) {
    if (!A) return;
    const go = () => { if (on()) start(); else stop(); };
    if (delay) setTimeout(go, delay); else go();
}

// ───────────── настройки ─────────────

export function trapHtml() {
    if (!A) return '';
    const c = cfg();
    const list = ordered();
    return `${A.sec('Ловушка кнопок', 'чужие плавающие кнопки — в лоток у края')}
    <div class="lf-chips wrap"><button class="lf-chip${c.on ? ' on' : ''}" data-act="tp-on">${c.on ? 'ловит' : 'выключена'}</button>
        <button class="lf-chip" data-act="tp-side">полоска ${c.side === 'right' ? 'справа' : 'слева'}</button>
        <button class="lf-chip${c.hide ? ' on' : ''}" data-act="tp-hide">прятать после нажатия</button>
        <button class="lf-chip${c.out ? ' on' : ''}" data-act="tp-out">прятать по тапу мимо</button></div>
    ${c.on ? `<div class="lf-trap-list">${list.map((k, n) => `<div class="lf-trap-row"><button class="lf-chip${c.skip.includes(k) ? '' : ' on'}" data-act="tp-skip" data-k="${esc(k)}">${c.skip.includes(k) ? '○' : '●'} ${esc(A.cut(nameOf(k, found.get(k)?.el), 36))}</button><button class="lf-chip" data-act="tp-mv" data-k="${esc(k)}" data-d="-1"${n === 0 ? ' disabled' : ''}>↑</button><button class="lf-chip" data-act="tp-mv" data-k="${esc(k)}" data-d="1"${n === list.length - 1 ? ' disabled' : ''}>↓</button></div>`).join('') || '<div class="lf-empty small">Плавающих кнопок сейчас нет.</div>'}</div>` : ''}
    <div class="lf-hint">● — кнопка в лотке, ○ — остаётся на своём месте. Полоску у края можно тянуть вверх-вниз. Окна Life, свеча, ✎ и Шарик не ловятся.</div>`;
}

export function trapClick(act, el) {
    if (!act.startsWith('tp-')) return false;
    const c = cfg();
    switch (act) {
        case 'tp-on': c.on = !c.on; break;
        case 'tp-side': c.side = c.side === 'right' ? 'left' : 'right'; break;
        case 'tp-hide': c.hide = !c.hide; break;
        case 'tp-out': c.out = !c.out; break;
        case 'tp-skip': { const k = el.dataset.k; c.skip = c.skip.includes(k) ? c.skip.filter(x => x !== k) : [...c.skip, k]; break; }
        case 'tp-mv': {
            const list = ordered();
            const from = list.indexOf(el.dataset.k), to = from + Number(el.dataset.d);
            if (from < 0 || to < 0 || to >= list.length) return true;
            list.splice(to, 0, list.splice(from, 1)[0]);
            c.order = list;
            break;
        }
        default: return false;
    }
    A.saveSettings();
    syncTrap();
    layout();
    A.render?.();
    return true;
}
