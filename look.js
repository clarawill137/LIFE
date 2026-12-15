// 🎨 Оформление 1.6 — по мотивам оформления TavernOS HUD (alewwi), код и цвета свои; см. NOTICE-HUD.md.
// Её выбор 15.12 — пп. 54–64: ещё темы (к шести прежним — девятнадцать) и свой акцент поверх любой; редактор своей
// темы; тема файлом (выгрузить и загрузить); «Как у Таверны» — хаб в цветах её темы; тема на этот чат; наборы иконок
// (линия · тушь · пиксели · круглые); декор (бумага, буквица, рамки, пластырь, бантики, сургуч); виды для списков
// (список · плитки · лента · компактно); вкладки «Мира» — переставить, скрыть, закрепить; свои аватарки (обрезка,
// масштаб, вставка, ссылка, несколько имён); режим «без эффектов» — без стекла и размытия (сам на медленном телефоне).

import { PALETTES, PALETTE_NAMES } from './control.js';

let A = null;
export function initLook(api) {
    A = api;
    try { registerPalettes(); applyLook(); autoFx(); } catch (e) { console.warn('[Life] оформление', e); }
}
const esc = (v) => A.esc(v);

function cfg() {
    const s = A.settings();
    if (!s.look || typeof s.look !== 'object') s.look = {};
    const c = s.look;
    if (!Array.isArray(c.custom)) c.custom = [];
    if (!c.ico) c.ico = 'line';
    if (!c.dec || typeof c.dec !== 'object') c.dec = {};
    if (!c.views || typeof c.views !== 'object') c.views = {};
    if (!c.tabs || typeof c.tabs !== 'object') c.tabs = { order: [], hide: [], pin: [] };
    if (!c.ava || typeof c.ava !== 'object') c.ava = {};
    if (!['off', 'on', 'auto'].includes(c.fx)) c.fx = 'auto';
    return c;
}

// ───────────── темы ─────────────

// [id, название, [фон, текст, приглушённый, акцент, второй акцент]] — только тёмные: красят и Таверну, и хаб.
// 1.6.1: светлые (Сепия, Мята, Снег, Пудра, Сороковые) убраны — плашки пресета GC (заметки автора, матрица, беременность…)
// пресет красит своими тёмными цветами, светлая Таверна шла пятнами (её скрин 15.12). Светлая есть «Бумага»; своя светлая — в редакторе, с поправками «Бумаги».
const GONE = ['sepia', 'mint', 'snow', 'blush', 'forties'];
export const GEN = [
    ['emerald', 'Изумруд', ['#0f1a17', '#e3efe9', '#7f978e', '#6fd1a4', '#245c48']],
    ['amber', 'Янтарь', ['#1a140c', '#f2e6d3', '#9a8a72', '#f0b45a', '#7a4e16']],
    ['ocean', 'Океан', ['#0b1820', '#dcebf2', '#7895a3', '#5ec2e0', '#1f5670']],
    ['rosewood', 'Палисандр', ['#1d1012', '#f3e3e1', '#a08884', '#e98b8b', '#7d2f35']],
    ['noir', 'Нуар', ['#0c0c0d', '#e8e8e8', '#8a8a8a', '#d6d6d6', '#3a3a3a']],
    ['forest', 'Лес', ['#121a10', '#e6eedd', '#8c9a80', '#a7cf7a', '#3f5e2a']],
    ['neon', 'Неон', ['#0d0b1a', '#e9e4ff', '#8b86b0', '#ff5fd2', '#4b2ad6']],
    ['coffee', 'Кофе', ['#1a1410', '#efe4da', '#9c8b7f', '#c99a6b', '#5c3d26']],
    ['storm', 'Гроза', ['#12161c', '#e1e6ee', '#87909e', '#8fb3d9', '#3b4f6b']],
    ['wine', 'Бордо', ['#180c10', '#f1e2e5', '#9d8389', '#e0566f', '#6e1428']],
    ['gold', 'Шампань', ['#16130e', '#f4ecdc', '#a39880', '#e6c77a', '#7a6430']],
    ['violet', 'Фиалка', ['#160f1e', '#efe7f6', '#9c8fac', '#b98cf0', '#5a2f8c']],
    ['hydra', 'Гидра', ['#140d0d', '#efe3e1', '#9a8582', '#e04a3a', '#5a1410']],
    ['shield', 'Щ.И.Т.', ['#0e121a', '#e2e8f2', '#848fa3', '#7aa3d8', '#2c3e62']],
];

const hex = (h) => { const m = String(h || '').trim().match(/^#?([0-9a-f]{6})$/i); const v = m ? m[1] : '808080'; return [0, 2, 4].map(i => parseInt(v.slice(i, i + 2), 16)); };
const hx = (c) => `#${c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const rgb = (c) => c.map(v => Math.round(v)).join(', ');
const rgba = (c, a) => `rgba(${rgb(c)}, ${a})`;

/** Переменные темы из пяти цветов: --t-* (вся Таверна) и, у тёмных, --lf-* (хаб). */
export function themeVars(sw, light = false) {
    const [bg, tx, dm, ac, ac2] = sw.map(hex);
    const W = [255, 255, 255], K = [0, 0, 0];
    const card = mix(bg, tx, light ? 0.03 : 0.06), card2 = mix(bg, tx, light ? 0.07 : 0.11), bg2 = mix(bg, tx, light ? 0.02 : 0.035);
    const lc = light ? mix(tx, bg, 0.2) : mix(tx, bg, 0.05);
    const v = {
        '--t-bg': hx(bg), '--t-panel': rgba(mix(bg, tx, 0.02), light ? 0.98 : 0.96), '--t-bar': rgba(bg, light ? 0.94 : 0.9), '--t-pop': rgba(mix(bg, tx, 0.04), light ? 0.98 : 0.97),
        '--t-card': rgba(card, light ? 0.9 : 0.8), '--t-card-user': rgba(mix(bg, ac2, light ? 0.16 : 0.45), light ? 0.92 : 0.58), '--t-fade': hx(card), '--t-fade-user': hx(mix(bg, ac2, light ? 0.14 : 0.4)),
        '--t-input': rgba(mix(bg, tx, 0.04), light ? 0.96 : 0.92), '--t-text': hx(tx), '--t-text2': hx(mix(tx, bg, 0.15)), '--t-dim': hx(dm), '--t-em': hx(mix(tx, dm, 0.5)),
        '--t-quote': hx(mix(ac, tx, light ? 0.1 : 0.2)), '--t-accent': hx(ac), '--t-accent2': hx(ac2), '--t-name': hx(mix(tx, light ? K : W, 0.3)), '--t-name-user': hx(mix(ac, tx, 0.35)),
        '--t-line': rgba(lc, light ? 0.13 : 0.11), '--t-line2': rgba(lc, light ? 0.24 : 0.22), '--t-shadow': rgba(K, light ? 0.13 : 0.45), '--t-field': light ? rgba(W, 0.7) : rgba(mix(bg, K, 0.6), 0.32),
        '--t-bgimg': light ? '.16' : '.45',
    };
    if (!light) Object.assign(v, {
        '--lf-bg': hx(bg), '--lf-bg2': hx(bg2), '--lf-card': hx(card), '--lf-card2': hx(card2), '--lf-line': rgba(lc, 0.13), '--lf-line2': rgba(lc, 0.24),
        '--lf-wine': hx(mix(ac2, bg, 0.25)), '--lf-wine2': hx(ac2), '--lf-wine3': hx(mix(ac2, ac, 0.35)), '--lf-rose': hx(ac), '--lf-rose2': hx(mix(ac, tx, 0.45)),
        '--lf-text': hx(tx), '--lf-text2': hx(mix(tx, bg, 0.12)), '--lf-dim': hx(dm), '--lf-dim2': hx(mix(dm, bg, 0.3)),
        '--lf-bg2-rgb': rgb(bg2), '--lf-card-rgb': rgb(card), '--lf-card2-rgb': rgb(card2), '--lf-wine-rgb': rgb(mix(ac2, bg, 0.25)), '--lf-wine2-rgb': rgb(ac2), '--lf-wine3-rgb': rgb(mix(ac2, ac, 0.35)),
        '--lf-rose-rgb': rgb(ac), '--lf-rose2-rgb': rgb(mix(ac, tx, 0.45)), '--lf-text-rgb': rgb(tx), '--lf-text2-rgb': rgb(mix(tx, bg, 0.12)), '--lf-line-rgb': rgb(lc),
    });
    return v;
}
const block = (sel, v) => `${sel} {\n${Object.entries(v).map(([k, x]) => `    ${k}: ${x};`).join('\n')}\n}`;

let registered = false;
function registerPalettes() {
    try { const cc = A.settings().cc; if (cc && GONE.includes(cc.palette)) { cc.palette = 'graphite'; A.saveSettings(); } } catch { /* */ }
    const all = [...GEN, ...cfg().custom.map(x => [x.id, x.name, x.sw, !!x.light]), ['tavern', 'Как у Таверны', ['#2b2b2f', '#dcdcdc', '#8e8e93', '#a8a8b8', '#55555f']]];
    // 1.6.1: и признак «светлая» ([3]) — по нему applyTheme даёт своей светлой поправки «Бумаги»; правка своей темы
    // (цвета, светлая) — сразу в список, а не только после перезагрузки
    for (const [id, name, sw, light] of all) {
        const at = PALETTES.findIndex(p => p[0] === id);
        if (at < 0) PALETTES.push([id, name, sw, !!light]);
        else PALETTES[at] = [id, name, sw, !!light];
        PALETTE_NAMES[id] = name;
    }
    // убрать удалённые свои
    for (let k = PALETTES.length - 1; k >= 0; k--) { const id = PALETTES[k][0]; if (id.startsWith('c_') && !cfg().custom.some(x => x.id === id)) { PALETTES.splice(k, 1); delete PALETTE_NAMES[id]; } }
    registered = true;
    paintCss();
}
function tavernVars() {
    // «Как у Таверны»: хаб в цветах её собственной темы (SmartTheme), саму Таверну не перекрашиваю
    let cs = null;
    try { cs = getComputedStyle(document.documentElement); } catch { return {}; }
    const get = (k) => cs.getPropertyValue(k).trim();
    const toHex = (v) => { const m = String(v).match(/rgba?\((\d+)[, ]+(\d+)[, ]+(\d+)/); return m ? hx([+m[1], +m[2], +m[3]]) : /^#[0-9a-f]{6}$/i.test(v) ? v : ''; };
    const bg = toHex(get('--SmartThemeBlurTintColor')) || '#232326', tx = toHex(get('--SmartThemeBodyColor')) || '#dcdcdc', ac = toHex(get('--SmartThemeQuoteColor')) || '#c8a2c8', ac2 = toHex(get('--SmartThemeUnderlineColor')) || '#6b5b95', dm = toHex(get('--SmartThemeEmColor')) || '#9a9a9a';
    const v = themeVars([bg, tx, dm, ac, ac2], false);
    return Object.fromEntries(Object.entries(v).filter(([k]) => k.startsWith('--lf-')));
}
function paintCss() {
    let el = document.getElementById('lf-look-gen');
    if (!el) { el = document.createElement('style'); el.id = 'lf-look-gen'; document.head.append(el); }
    const c = cfg();
    const css = [
        ...GEN.map(([id, , sw, light]) => block(`html body.lf-theme.lf-pal-${id}`, themeVars(sw, !!light))),
        ...c.custom.map(x => block(`html body.lf-theme.lf-pal-${x.id}`, themeVars(x.sw, !!x.light))),
        block('body.lf-pal-tavern', tavernVars()),
    ];
    if (c.accent) {
        const a = hex(c.accent);
        css.push(block('html body.lf-theme.lf-acc', { '--t-accent': c.accent, '--t-quote': hx(mix(a, [240, 240, 240], 0.15)), '--t-name-user': hx(mix(a, [240, 240, 240], 0.3)), '--lf-rose': c.accent, '--lf-rose2': hx(mix(a, [255, 255, 255], 0.45)), '--lf-rose-rgb': rgb(a), '--lf-rose2-rgb': rgb(mix(a, [255, 255, 255], 0.45)) }));
    }
    el.textContent = css.join('\n');
}
/** «Как у Таверны»: перечитать её цвета (её тема и Moonlit только что включились обратно). */
export function tavernPaint() { if (A && registered) paintCss(); }

/** Тема этого чата (если задана) — control.js спрашивает перед тем, как красить. */
export function chatPalette() {
    try { const p = A?.hasChat?.() ? A.chatMeta().look?.palette : ''; return p && PALETTE_NAMES[p] ? p : ''; } catch { return ''; }
}
/** 1.7.1: снять тему этого чата — плитка темы теперь для всех чатов (control.js pickPalette). */
export function clearChatPalette() {
    if (!A?.hasChat?.()) return;
    const cm = A.chatMeta();
    if (!cm.look?.palette) return;
    cm.look = { ...cm.look, palette: '' };
    A.saveMeta();
}

// ───────────── вид: иконки, декор, эффекты, виды ─────────────

export const ICONS = [['line', 'Линия'], ['ink', 'Тушь'], ['pixel', 'Пиксели'], ['round', 'Круглые']];
export const DECOR = [['paper', '📜 Старая бумага'], ['caps', '🅰 Буквица в постах'], ['frame', '🖼 Рамки'], ['tape', '🩹 Пластырь на карточках'], ['bow', '🎀 Бантики'], ['seal', '🔴 Сургуч на дневниках']];
export const BLOCKS = [['scars', 'Шрамы', '.lf-scr'], ['bets', 'Пари', '.lf-bets'], ['inv', 'Приглашения', '.lf-inv'], ['city', 'Город', '.lf-cty'], ['know', 'Кто что знает', '.lf-kws'], ['diary', 'Дневники и сны', '.lf-dy'], ['pets', 'Привычки питомца', '.lf-pet-habits'], ['aide', 'Сессии ассистента', '.lf-aid-list']];
export const BVIEWS = [['list', 'Список'], ['tiles', 'Плитки'], ['strip', 'Лента'], ['compact', 'Компактно']];

let slow = false;
function autoFx() {
    if (cfg().fx !== 'auto') return;
    try {
        if ((navigator.hardwareConcurrency || 8) <= 2) { slow = true; applyLook(); return; }
        let n = 0, t0 = 0;
        const tick = (t) => { if (!t0) t0 = t; if (++n < 120) requestAnimationFrame(tick); else { slow = (t - t0) / n > 40; if (slow) applyLook(); } };
        setTimeout(() => { if (!document.hidden) requestAnimationFrame(tick); }, 15000);
    } catch { /* */ }
}
export const fxOff = () => { const c = cfg(); return c.fx === 'on' || (c.fx === 'auto' && slow); };

export function applyLook() {
    if (!A) return;
    const c = cfg();
    const b = document.body;
    if (!b) return;
    for (const [k] of ICONS) b.classList.toggle(`lf-ico-${k}`, c.ico === k && k !== 'line');
    for (const [k] of DECOR) b.classList.toggle(`lf-dec-${k}`, !!c.dec[k]);
    for (const [k] of BLOCKS) for (const [v] of BVIEWS) b.classList.toggle(`lf-bv-${k}-${v}`, (c.views[k] || 'list') === v && v !== 'list');
    b.classList.toggle('lf-acc', !!c.accent);
    b.classList.toggle('lf-nofx', fxOff());
    if (c.ico === 'ink' && !document.getElementById('lf-ink-svg')) {
        const d = document.createElement('div');
        d.id = 'lf-ink-svg';
        d.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
        d.innerHTML = '<svg width="0" height="0" aria-hidden="true"><filter id="lf-ink"><feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="1" seed="7" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="1.1"/></filter></svg>';
        b.append(d);
    }
    if (registered) paintCss();
}

// ───────────── свои аватарки ─────────────

/** { src, x, y, z } для имени (или любого из его имён), иначе null. */
export function lookAva(name) {
    if (!A || !name) return null;
    const c = cfg();
    const n = A.norm(A.canonName(name) || name);
    for (const [k, v] of Object.entries(c.ava)) if (v?.src && (A.norm(k) === n || (v.names || []).some(x => A.norm(x) === n))) return v;
    return null;
}
export const avaStyle = (v) => `object-position:${v.x ?? 50}% ${v.y ?? 50}%;transform:scale(${v.z ?? 1});transform-origin:${v.x ?? 50}% ${v.y ?? 50}%`;

// ───────────── вкладки «Мира» ─────────────

/** После отрисовки: порядок, скрытые, закреплённые; ✎ — правка. */
function tabsAfter(app) {
    const seg = [...(app?.querySelectorAll?.('.lf-seg') || [])].find(x => x.querySelector('[data-act="world-tab"]'));
    if (!seg || seg.dataset.lk) return;
    seg.dataset.lk = '1';
    const t = cfg().tabs;
    const items = [...seg.querySelectorAll('[data-act="world-tab"]')];
    const key = (b) => b.dataset.v;
    const rank = (b) => { const p = t.pin.indexOf(key(b)); const o = t.order.indexOf(key(b)); return (p >= 0 ? p - 1000 : 0) + (o >= 0 ? o : 500 + items.indexOf(b)); };
    items.sort((a, b) => rank(a) - rank(b)).forEach(b => {
        seg.append(b);
        b.classList.toggle('lf-tab-pin', t.pin.includes(key(b)));
        if (t.hide.includes(key(b)) && !b.classList.contains('on')) b.classList.add('lf-tab-hid');
    });
    const ed = document.createElement('button');
    ed.className = 'lf-tab-ed';
    ed.type = 'button';
    ed.textContent = '✎';
    ed.title = 'Переставить, скрыть, закрепить вкладки';
    ed.addEventListener('click', (ev) => { ev.preventDefault(); ev.stopPropagation(); tabsSheet(items.map(b => [key(b), b.textContent.trim()])); });
    seg.append(ed);
}
let tabsCache = [];
function tabsSheet(list) {
    tabsCache = list;
    const t = cfg().tabs;
    const ord = list.slice().sort((a, b) => { const r = (k) => (t.pin.includes(k) ? -1000 + t.pin.indexOf(k) : 0) + (t.order.includes(k) ? t.order.indexOf(k) : 500 + list.findIndex(x => x[0] === k)); return r(a[0]) - r(b[0]); });
    A.openSheet('✎ Вкладки «Мира»', `<div class="lf-hint">Тяни строку за ☰, чтобы переставить (или стрелками); 👁 — скрыть, 📌 — закрепить первой.</div>
        <div class="lf-lk-tabs" data-lk-tabs>${ord.map(([k, l]) => `<div class="lf-lk-tab" data-k="${esc(k)}"><span class="lf-lk-grip">☰</span><b>${esc(l)}</b>
            <button class="lf-link" data-act="lo-up" data-k="${esc(k)}">↑</button><button class="lf-link" data-act="lo-dn" data-k="${esc(k)}">↓</button>
            <button class="lf-link${t.hide.includes(k) ? ' off' : ''}" data-act="lo-hide" data-k="${esc(k)}">${t.hide.includes(k) ? '🙈' : '👁'}</button><button class="lf-link${t.pin.includes(k) ? ' on' : ''}" data-act="lo-pin" data-k="${esc(k)}">📌</button></div>`).join('')}</div>
        <button class="lf-link" data-act="lo-tabs-reset">сбросить</button>`, (box) => dragList(box?.querySelector?.('[data-lk-tabs]')));
}
function dragList(wrap) {
    if (!wrap) return;
    let cur = null;
    wrap.addEventListener('pointerdown', (ev) => { const g = ev.target.closest('.lf-lk-grip'); if (!g) return; cur = g.closest('.lf-lk-tab'); cur.classList.add('drag'); ev.preventDefault(); try { wrap.setPointerCapture(ev.pointerId); } catch { /* */ } });
    wrap.addEventListener('pointermove', (ev) => {
        if (!cur) return;
        const over = document.elementFromPoint(ev.clientX, ev.clientY)?.closest?.('.lf-lk-tab');
        if (!over || over === cur || over.parentElement !== wrap) return;
        const r = over.getBoundingClientRect();
        wrap.insertBefore(cur, ev.clientY < r.top + r.height / 2 ? over : over.nextSibling);
    });
    const end = () => { if (!cur) return; cur.classList.remove('drag'); cur = null; cfg().tabs.order = [...wrap.querySelectorAll('.lf-lk-tab')].map(x => x.dataset.k); A.saveSettings(); A.render?.(); };
    wrap.addEventListener('pointerup', end);
    wrap.addEventListener('pointercancel', end);
}

// ───────────── окно «Оформление» ─────────────

function swatch(sw) { return `<span class="lf-lk-sw">${sw.map(c => `<i style="background:${esc(c)}"></i>`).join('')}</span>`; }

export function lookSheet() {
    const c = cfg();
    const cm = A.hasChat?.() ? A.chatMeta().look || {} : {};
    const pal = (id, name, sw) => `<button class="lf-lk-pal" data-act="lo-pal" data-v="${esc(id)}">${swatch(sw)}<small>${esc(name)}</small></button>`;
    A.openSheet('🎨 Оформление', `
        ${A.sec('Темы', `${PALETTES.length} — тап, и сразу`)}
        <div class="lf-lk-pals">${PALETTES.map(([id, name, sw]) => pal(id, name, sw)).join('')}</div>
        <div class="lf-field"><label>Свой акцент поверх любой темы</label><div class="lf-inline"><input type="color" data-in="lk-accent" value="${esc(c.accent || '#d9687b')}"><button class="lf-btn small" data-act="lo-accent">Поставить</button>${c.accent ? '<button class="lf-link" data-act="lo-accent-off">убрать</button>' : ''}</div></div>
        ${A.hasChat?.() ? `<div class="lf-field"><label>Тема только для этого чата</label><select data-in="lk-chatpal"><option value="">— как везде —</option>${PALETTES.map(([id, name]) => `<option value="${esc(id)}"${cm.palette === id ? ' selected' : ''}>${esc(name)}</option>`).join('')}</select><button class="lf-btn small" data-act="lo-chatpal">OK</button></div>` : ''}
        ${A.sec('Своя тема')}
        <div class="lf-lk-ed">${['фон', 'текст', 'приглушённый', 'акцент', 'второй акцент'].map((l, k) => `<label><input type="color" data-in="lk-c${k}" value="${['#1a1418', '#ece2de', '#938480', '#e07a8f', '#6d2a3a'][k]}"><small>${l}</small></label>`).join('')}</div>
        <div class="lf-inline"><input type="text" data-in="lk-name" placeholder="название"><label class="lf-switch small" title="плашки пресета останутся тёмными — может пестрить"><input type="checkbox" data-in="lk-light"><span></span>светлая</label><button class="lf-btn small" data-act="lo-save">${A.icon('check')}</button></div>
        ${c.custom.length ? `<div class="lf-lk-own">${c.custom.map(x => `<div class="lf-lk-own-r">${swatch(x.sw)}<b>${esc(x.name)}</b><button class="lf-link" data-act="lo-export" data-id="${esc(x.id)}">⬇ файл</button><button class="lf-link" data-act="lo-del" data-id="${esc(x.id)}">✕</button></div>`).join('')}</div>` : ''}
        <label class="lf-btn ghost small">⬆ Загрузить тему файлом<input type="file" accept=".json,application/json" data-lk-file hidden></label>
        ${A.sec('Иконки')}<div class="lf-chips">${ICONS.map(([k, l]) => `<button class="lf-chip${c.ico === k ? ' on' : ''}" data-act="lo-ico" data-v="${k}">${A.icon('heart')} ${l}</button>`).join('')}</div>
        ${A.sec('Декор')}<div class="lf-chips wrap">${DECOR.map(([k, l]) => `<button class="lf-chip${c.dec[k] ? ' on' : ''}" data-act="lo-dec" data-v="${k}">${l}</button>`).join('')}</div>
        ${A.sec('Виды списков')}${BLOCKS.map(([k, l]) => `<div class="lf-lk-bv"><span>${esc(l)}</span><div class="lf-chips">${BVIEWS.map(([v, vl]) => `<button class="lf-chip${(c.views[k] || 'list') === v ? ' on' : ''}" data-act="lo-bv" data-b="${k}" data-v="${v}">${vl}</button>`).join('')}</div></div>`).join('')}
        ${A.sec('Эффекты')}<div class="lf-chips">${[['auto', 'сами по телефону'], ['off', 'со стеклом и размытием'], ['on', 'без эффектов']].map(([k, l]) => `<button class="lf-chip${c.fx === k ? ' on' : ''}" data-act="lo-fx" data-v="${k}">${l}</button>`).join('')}</div>
        ${c.fx === 'auto' ? `<div class="lf-hint">${slow ? 'Телефон не тянет — эффекты сейчас выключены сами.' : 'Тянет — эффекты на месте.'}</div>` : ''}
        ${A.sec('Свои аватарки')}${avaList()}`, (box) => {
        const f = box?.querySelector?.('[data-lk-file]');
        if (f) f.addEventListener('change', async () => { const file = f.files?.[0]; if (!file) return; try { importTheme(JSON.parse(await file.text())); } catch (e) { A.toast('warning', `Не тема Life: ${esc(String(e?.message || e))}`, '🎨'); } lookSheet(); });
    });
}

function avaList() {
    const c = cfg();
    const cast = [...new Set([A.canonName(A.ctx().name1), ...(A.groupMembers?.() || []).map(A.canonName), ...Object.keys(c.ava)])].filter(Boolean);
    return `<div class="lf-lk-avas">${cast.map(n => { const v = c.ava[n]; return `<button class="lf-lk-ava" data-act="lo-ava" data-who="${esc(n)}">${v?.src ? `<span class="lf-ava md"><img src="${esc(v.src)}" alt="" style="${avaStyle(v)}"></span>` : A.ava(n, 'md')}<small>${esc(A.shortName(n))}</small></button>`; }).join('')}</div>`;
}
function avaSheet(who) {
    const c = cfg();
    const v = c.ava[who] || { x: 50, y: 50, z: 1, names: [] };
    A.openSheet(`🖼 Аватарка · ${esc(A.shortName(who))}`, `
        <div class="lf-lk-crop"><span class="lf-ava xl"><img data-lk-prev src="${esc(v.src || '')}" alt="" style="${avaStyle(v)}"></span></div>
        <div class="lf-field"><label>Картинка</label><div class="lf-inline"><label class="lf-btn small ghost">📁 файл<input type="file" accept="image/*" data-lk-ava hidden></label><button class="lf-btn small ghost" data-act="lo-ava-paste" data-who="${esc(who)}">📋 вставить</button></div>
            <div class="lf-inline"><input type="url" data-in="lk-ava-url" placeholder="или ссылка https://…" value="${/^https?:/.test(v.src || '') ? esc(v.src) : ''}"><button class="lf-btn small" data-act="lo-ava-url" data-who="${esc(who)}">OK</button></div></div>
        ${[['z', 'Масштаб', 1, 3, 0.05], ['x', 'По горизонтали', 0, 100, 1], ['y', 'По вертикали', 0, 100, 1]].map(([k, l, a, b, st]) => `<div class="lf-field"><label>${l}</label><input type="range" min="${a}" max="${b}" step="${st}" value="${v[k] ?? (k === 'z' ? 1 : 50)}" data-lk-r="${k}"></div>`).join('')}
        <div class="lf-field"><label>Другие имена <small>(через запятую: эта аватарка и у них — «Баки, Солдат, Джеймс»)</small></label><input type="text" data-in="lk-ava-names" value="${esc((v.names || []).join(', '))}"></div>
        <div class="lf-actions"><button class="lf-btn primary" data-act="lo-ava-save" data-who="${esc(who)}">${A.icon('check')} Сохранить</button>${c.ava[who] ? `<button class="lf-btn ghost" data-act="lo-ava-del" data-who="${esc(who)}">убрать свою</button>` : ''}</div>`, (box) => {
        const img = box?.querySelector?.('[data-lk-prev]');
        const st = { ...v };
        avaDraft = st;
        for (const r of box?.querySelectorAll?.('[data-lk-r]') || []) r.addEventListener('input', () => { st[r.dataset.lkR] = Number(r.value); if (img) img.setAttribute('style', avaStyle(st)); });
        const f = box?.querySelector?.('[data-lk-ava]');
        if (f) f.addEventListener('change', async () => {
            const file = f.files?.[0];
            if (!file) return;
            try { const data = await A.fileToJpeg(file, 640, 0.86); st.src = A.uploadImage ? await A.uploadImage(data, 'life_ava') : data; if (img) img.src = st.src; } catch (e) { A.toast('warning', esc(String(e?.message || e)), '🖼'); }
        });
    });
}
let avaDraft = null;

function importTheme(j) {
    if (j?.type !== 'life-theme' || !Array.isArray(j.sw) || j.sw.length !== 5) throw new Error('нет цветов');
    const c = cfg();
    const id = `c_${Date.now().toString(36)}`;
    c.custom.push({ id, name: String(j.name || 'Тема').slice(0, 30), sw: j.sw.map(x => hx(hex(x))), light: !!j.light });
    A.saveSettings(); registerPalettes();
    A.toast('success', `Тема «${esc(j.name || 'Тема')}» добавлена`, '🎨');
}
function exportTheme(x) {
    const blob = new Blob([JSON.stringify({ type: 'life-theme', v: 1, name: x.name, sw: x.sw, light: !!x.light }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `life-theme-${x.name.replace(/[^\p{L}\p{N} _-]+/gu, '').trim() || 'theme'}.json`;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

export async function lookClick(act, el) {
    if (!act.startsWith('lo-')) return false;
    const c = cfg();
    const box = el.closest('.lf-sheet') || document;
    const v = (k) => box.querySelector(`[data-in="${k}"]`);
    const again = () => { A.saveSettings(); applyLook(); A.applyTheme?.(); };
    switch (act) {
        case 'lo-open': lookSheet(); return true;
        case 'lo-pal': A.setPalette?.(el.dataset.v); applyLook(); return true;
        case 'lo-accent': c.accent = v('lk-accent')?.value || ''; again(); lookSheet(); return true;
        case 'lo-accent-off': delete c.accent; again(); lookSheet(); return true;
        case 'lo-chatpal': { const cm = A.chatMeta(); cm.look = { ...(cm.look || {}), palette: v('lk-chatpal')?.value || '' }; A.saveMeta(); A.applyTheme?.(); lookSheet(); return true; }
        case 'lo-save': {
            const sw = [0, 1, 2, 3, 4].map(k => v(`lk-c${k}`)?.value || '#808080');
            const name = v('lk-name')?.value?.trim() || `Своя ${c.custom.length + 1}`;
            const id = `c_${Date.now().toString(36)}`;
            c.custom.push({ id, name: name.slice(0, 30), sw, light: !!v('lk-light')?.checked });
            A.saveSettings(); registerPalettes(); A.setPalette?.(id); applyLook(); lookSheet();
            return true;
        }
        case 'lo-del': c.custom = c.custom.filter(x => x.id !== el.dataset.id); A.saveSettings(); registerPalettes(); again(); lookSheet(); return true;
        case 'lo-export': { const x = c.custom.find(y => y.id === el.dataset.id); if (x) exportTheme(x); return true; }
        case 'lo-ico': c.ico = el.dataset.v; again(); lookSheet(); return true;
        case 'lo-dec': c.dec[el.dataset.v] = !c.dec[el.dataset.v]; again(); lookSheet(); return true;
        case 'lo-bv': c.views[el.dataset.b] = el.dataset.v; again(); lookSheet(); return true;
        case 'lo-fx': c.fx = el.dataset.v; again(); lookSheet(); return true;
        case 'lo-ava': avaSheet(el.dataset.who); return true;
        case 'lo-ava-url': { const u = v('lk-ava-url')?.value?.trim(); if (/^https?:\/\//.test(u || '') && avaDraft) { avaDraft.src = u; const img = box.querySelector('[data-lk-prev]'); if (img) img.src = u; } return true; }
        case 'lo-ava-paste': {
            try {
                const items = await navigator.clipboard.read();
                for (const it of items) { const t = it.types.find(x => x.startsWith('image/')); if (t) { const blob = await it.getType(t); const data = await A.fileToJpeg(new File([blob], 'paste.png', { type: t }), 640, 0.86); avaDraft.src = A.uploadImage ? await A.uploadImage(data, 'life_ava') : data; const img = box.querySelector('[data-lk-prev]'); if (img) img.src = avaDraft.src; return true; } }
                A.toast('info', 'В буфере нет картинки', '🖼');
            } catch { A.toast('warning', 'Браузер не дал прочитать буфер — сохрани картинку файлом', '🖼'); }
            return true;
        }
        case 'lo-ava-save': {
            if (!avaDraft?.src) { A.toast('warning', 'Сначала картинку', '🖼'); return true; }
            const names = String(v('lk-ava-names')?.value || '').split(/[,;]/).map(x => x.trim()).filter(Boolean).slice(0, 12);
            c.ava[el.dataset.who] = { src: avaDraft.src, x: avaDraft.x ?? 50, y: avaDraft.y ?? 50, z: avaDraft.z ?? 1, names };
            A.saveSettings(); A.closeSheet?.(); A.render?.(); A.paintSoon?.();
            return true;
        }
        case 'lo-ava-del': delete c.ava[el.dataset.who]; A.saveSettings(); lookSheet(); A.render?.(); return true;
        case 'lo-up': case 'lo-dn': {
            const t = c.tabs;
            const ord = (t.order.length ? t.order : tabsCache.map(x => x[0])).slice();
            for (const [k] of tabsCache) if (!ord.includes(k)) ord.push(k);
            const i = ord.indexOf(el.dataset.k), j = i + (act === 'lo-up' ? -1 : 1);
            if (i >= 0 && j >= 0 && j < ord.length) [ord[i], ord[j]] = [ord[j], ord[i]];
            t.order = ord; A.saveSettings(); tabsSheet(tabsCache); A.render?.();
            return true;
        }
        case 'lo-hide': { const t = c.tabs; const k = el.dataset.k; t.hide = t.hide.includes(k) ? t.hide.filter(x => x !== k) : [...t.hide, k]; A.saveSettings(); tabsSheet(tabsCache); A.render?.(); return true; }
        case 'lo-pin': { const t = c.tabs; const k = el.dataset.k; t.pin = t.pin.includes(k) ? t.pin.filter(x => x !== k) : [...t.pin, k]; A.saveSettings(); tabsSheet(tabsCache); A.render?.(); return true; }
        case 'lo-tabs-reset': c.tabs = { order: [], hide: [], pin: [] }; A.saveSettings(); tabsSheet(tabsCache); A.render?.(); return true;
    }
    return false;
}

export function lookAfter(app) { try { tabsAfter(app); } catch (e) { console.warn('[Life] вкладки', e); } }
