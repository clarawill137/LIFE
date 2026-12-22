// Силуэт (1.6) — по мотивам карты тела TavernOS HUD (alewwi), код и рисунок свои; см. NOTICE-HUD.md.
// Её выбор 15.12 — п. 10: «Силуэт тела рисунком: что надето слоями, следы и раны на фигуре». Рентгена и схем
// во время секса нет (её решение 22.11) — это обычная фигура: что на ней сейчас (Гардероб), следы (близость, драка),
// раны (травмы Life), живот по сроку (Зёрнышко), протез — на месте, снят или барахлит (рука Life).
// Персонаж → Жизнь → Психика, сверху. Модели ничего не уходит — только вид.

import { zoneOf, ZONES, hurtList } from './hurt.js';
import { prof } from './inner.js';
import { armInfo, armAt } from './arm.js';
import { pregOf } from './zr.js';

let A = null;
export function initFigure(api) { A = api; }
const esc = (v) => A.esc(v);
const on = () => !!A && A.settings().enabled !== false && A.settings().figure?.on !== false;

const COLORS = [
    [/чёрн|черн|black|антрацит|графит/, '#26262b'], [/бел|white|молочн|кремов|айвори/, '#ece6dc'], [/сер|grey|gray|стальн/, '#8d9096'],
    [/красн|алый|бордо|вишн|red|винн/, '#a8313d'], [/роз|pink|пудр/, '#d995ae'], [/оранж|рыж|терракот|orange/, '#d07a3a'],
    [/жёлт|желт|горчич|yellow/, '#d8b84a'], [/зелён|зелен|хаки|олив|green|изумруд/, '#5f7b4a'], [/голуб|бирюз|sky|light blue/, '#7fb2d6'],
    [/син|деним|джинс|navy|blue|индиго/, '#344a78'], [/фиолет|лилов|сирен|лаванд|purple|баклажан|сливов/, '#6a4b8c'],
    [/коричн|шоколад|кожан|brown|табачн|кэмел|camel|бежев|песочн|beige|tan/, '#8a6646'],
];
function colorOf(e) {
    const t = `${e.name || ''} ${e.desc || ''}`.toLowerCase();
    for (const [re, c] of COLORS) if (re.test(t)) return c;
    return e.slot === 'under' ? '#e7d5d0' : '#6b6f7a';
}
const has = (e, re) => re.test(`${e.name || ''} ${e.desc || ''}`.toLowerCase());

/** Силуэт: женская или мужская фигура 120×260, координаты зон — как у ран (hurt.js), ×2. */
function bodyPath(fem) {
    return fem
        ? 'M60 6c9 0 15 7 15 16s-6 17-15 17-15-8-15-17 6-16 15-16zM53 40h14l1 9 15 5c4 2 6 6 6 11l1 26 4 30-7 2-5-29-2-17-2 32c4 9 6 19 6 30l-3 54 1 40h-11l-2-40-2-48-4 0-2 48-2 40H48l1-40-3-54c0-11 2-21 6-30l-2-32-2 17-5 29-7-2 4-30 1-26c0-5 2-9 6-11l15-5z'
        : 'M60 6c9 0 15 7 15 16s-6 17-15 17-15-8-15-17 6-16 15-16zM52 40h16l1 9 17 5c4 2 6 6 7 11l2 26 4 31-7 2-6-30-3-18-1 36c3 8 4 16 4 26l-3 56 1 42h-11l-2-42-2-46h-4l-2 46-2 42H47l1-42-3-56c0-10 1-18 4-26l-1-36-3 18-6 30-7-2 4-31 2-26c1-5 3-9 7-11l17-5z';
}

function clothes(worn, fem) {
    const out = [];
    const by = (slot) => worn.filter(e => e.slot === slot && e.state !== 'off');
    const L = (c, d, cls = '') => `<path class="lf-fg-c ${cls}" d="${d}" fill="${c}"/>`;
    for (const e of by('under')) {
        const c = colorOf(e);
        if (fem) out.push(L(c, 'M48 66h24v9H48z', 'under'));
        out.push(L(c, 'M47 108h26l-2 12H49z', 'under'));
    }
    for (const e of by('legwear')) out.push(L(colorOf(e), 'M47 130h11l-1 94h-9zM62 130h11l-1 94h-9z', 'leg'));
    for (const e of by('bottom')) {
        const c = colorOf(e);
        if (has(e, /юбк|skirt/)) out.push(L(c, has(e, /макси|длинн|в пол/) ? 'M47 106h26l12 110H35z' : 'M47 106h26l8 44H39z'));
        else if (has(e, /шорт|shorts/)) out.push(L(c, 'M46 106h28l2 32H63l-3-18-3 18H44z'));
        else out.push(L(c, 'M46 106h28l3 118H64l-3-92-2 0-3 92H43z'));
    }
    for (const e of by('dress')) {
        const c = colorOf(e);
        out.push(L(c, has(e, /макси|длинн|в пол/) ? 'M50 52h20l6 50 16 122H28l16-122z' : has(e, /мини|корот/) ? 'M50 52h20l6 50 8 40H36l8-40z' : 'M50 52h20l6 50 12 74H32l12-74z'));
    }
    for (const e of by('top')) {
        const c = colorOf(e);
        const longS = has(e, /рубаш|свитер|водолаз|кофт|блуз|худи|свитшот|лонгслив|джемпер|кардиган|пуловер/) && !has(e, /без рукав|майк|топ(?![а-яёa-z0-9])/);
        out.push(L(c, 'M50 50h20l14 6 2 18-8 4 0 30H42l0-30-8-4 2-18z'));
        out.push(L(c, longS ? 'M84 56l6 10 2 36 3 24-7 2-4-26-4-26zM36 56l-6 10-2 36-3 24 7 2 4-26 4-26z' : 'M84 56l5 8-6 8-5-6zM36 56l-5 8 6 8 5-6z'));
    }
    for (const e of by('outer')) {
        const c = colorOf(e);
        const b = has(e, /пальто|плащ|тренч|шинел|длинн/) ? 176 : 120;
        out.push(L(c, `M50 47L35 55l-2 12 2 ${b - 67}h23V52z`, 'outer'));
        out.push(L(c, `M70 47l15 8 2 12-2 ${b - 67}H62V52z`, 'outer'));
        out.push(L(c, 'M85 55l7 11 2 36 3 24-7 2-4-26-4-26zM35 55l-7 11-2 36-3 24 7 2 4-26 4-26z', 'outer'));
    }
    for (const e of by('shoes')) { const c = colorOf(e); out.push(L(c, 'M46 224h12l1 10H43zM62 224h12l3 10H61z', 'shoe')); }
    for (const e of by('head')) out.push(L(colorOf(e), 'M44 14c2-9 30-9 32 0l4 4H40z', 'hat'));
    return out.join('');
}

function markDots(who) {
    let marks = [];
    try { marks = (A.chatMeta().heat?.marks || []).filter(m => A.sameName(m.who, who)); } catch { /* */ }
    return marks.slice(-8).map(m => {
        const z = zoneOf({ part: m.where, t: m.what });
        const p = ZONES[z];
        return p ? `<circle class="lf-fg-mark" cx="${p[0] * 2}" cy="${p[1] * 2}" r="3.4"><title>${esc(m.what)}${m.where ? ` — ${esc(m.where)}` : ''}</title></circle>` : '';
    }).join('');
}

function woundDots(list) {
    return list.map(w => {
        const z = zoneOf(w);
        const p = ZONES[z];
        return p ? `<circle class="lf-fg-wound${w.old ? ' old' : ''}" cx="${p[0] * 2 + 2}" cy="${p[1] * 2 + 1}" r="${w.old ? 2.6 : 4}"><title>${esc(w.t)}</title></circle>` : '';
    }).join('');
}

/** Психика персонажа: силуэт и легенда. */
export function figureHtml(who) {
    if (!on() || !A.hasChat()) return '';
    const name = A.canonName(who);
    let fem = false;
    try { fem = !!prof(name)?.fem; } catch { /* */ }
    let worn = [];
    try { worn = A.wardrobeWorn?.(name) || []; } catch { /* */ }
    const wounds = (() => { try { return hurtList(name); } catch { return []; } })();
    let arm = null, armSt = null;
    try { arm = armInfo(name); if (arm) armSt = armAt(name); } catch { /* */ }
    let preg = null;
    try { preg = pregOf(name); } catch { /* */ }
    const week = preg?.week || 0;
    const belly = week >= 12 ? Math.min(18, Math.round((week - 10) * 0.6)) : 0;
    // протез: левая рука персонажа — справа на картинке (смотрим в лицо)
    const left = !arm?.side || /лев/.test(arm.side);
    const armPath = left ? 'M86 56l6 10 2 36 3 24-7 2-4-26-4-26z' : 'M34 56l-6 10-2 36-3 24 7 2 4-26 4-26z';
    const armSvg = arm ? (armSt?.st === 'off' ? `<path class="lf-fg-arm off" d="${armPath}"/>` : `<path class="lf-fg-arm${armSt?.st && armSt.st !== 'on' ? ' bad' : ''}" d="${armPath}"/>`) : '';
    const svg = `<svg class="lf-fg" viewBox="0 0 120 260" aria-label="силуэт">
        <path class="lf-fg-body" d="${bodyPath(fem)}"/>
        ${belly ? `<path class="lf-fg-belly" d="M48 92c0-6 24-6 24 0 ${4 + belly} 4 ${4 + belly} 20 0 24-6 4-18 4-24 0z"/>` : ''}
        ${clothes(worn, fem)}${armSvg}${markDots(name)}${woundDots(wounds)}</svg>`;
    const wornTxt = worn.filter(e => e.slot !== 'hair' && e.slot !== 'makeup' && e.state !== 'off').map(e => e.name).filter(Boolean);
    const marks = (A.chatMeta().heat?.marks || []).filter(m => A.sameName(m.who, name)).slice(-6);
    const rows = [
        wornTxt.length ? `<div><b>надето</b> ${esc(wornTxt.join(', '))}</div>` : '<div><b>надето</b> <i>Гардероб не знает — или ничего</i></div>',
        marks.length ? `<div class="mk"><b>следы</b> ${esc(marks.map(m => `${m.what}${m.where ? ` (${m.where})` : ''}`).join(', '))}</div>` : '',
        wounds.length ? `<div class="wd"><b>раны</b> ${esc(wounds.map(w => w.t).join(', '))}</div>` : '',
        arm ? `<div><b>${esc(arm.what)}</b> ${armSt?.st === 'off' ? `снят${armSt.where ? ` — ${esc(armSt.where)}` : ''}` : armSt?.st && armSt.st !== 'on' ? esc(armSt.note || armSt.st) : 'на месте'}</div>` : '',
        week ? `<div><b>срок</b> ${week} нед.</div>` : '',
    ].filter(Boolean).join('');
    return `${A.sec('Силуэт', 'что на нём сейчас')}<div class="lf-fg-w">${svg}<div class="lf-fg-l">${rows}</div></div>`;
}
