// Цвет реплик (0.88; идеи — Colors у Marinara Engine и Colored dialogue у Vellum Engine, код свой).
// Прямая речь в посте — цветом того, кто говорит. Русский диалог — через тире: «— Тихо, — сказал он. — Держу.»
// Реплика — до «, — » / «. — » перед ремаркой, ремарка — до следующего тире; тире внутри фразы («Я — твой муж»)
// не рвёт. Текст поста не меняется: только оборачиваются куски в <span> на экране (как «Оформление» 0.87).
//
// 0.90 — её решение 29.11: «пусть [Колоризатор] продолжает красить диалоги, чтоб прямая речь отделялась от непрямой,
// но у каждого перса пусть раскраска будет разной. И там древний баг, что в диалоговом абзаце красит весь абзац,
// а не только реплики».
// - Реплики в кавычках тоже наши: «П, — сказал он, — п» / «П», — сказал Стив / Стив сказал: «П». Таверна заворачивает
//   «…» в <q>, а Dialogue Colorizer красит <q> целиком — вместе с ремаркой внутри кавычек. Теперь речь внутри <q> —
//   цветом говорящего, ремарка — обычным цветом текста (span поверх цвета кавычек). Кавычки посреди фразы (названия,
//   «да, мэм» внутри чужой реплики) — как были: их красит Колоризатор или тема.
// - У каждого свой цвет: у карточек и персоны — цвет Колоризатора, если он виден (тема Кабинета его перебивает —
//   тогда тон аватарки); у всех остальных, кто заговорил (Стив, Сэм, Морган…), — свой, подальше от занятых, и он
//   запоминается. Говорящий — первое имя в ремарке; «сказала она» в посте Баки — не Баки: последняя названная
//   женщина в посте, иначе персона. Не понять кого — цвет кавычек темы (речь всё равно отделена).

let A = null;
export function initQcolor(api) { A = api; }

function cfg() {
    const s = A.settings();
    if (!s.qcolor || typeof s.qcolor !== 'object') s.qcolor = {};
    const c = s.qcolor;
    if (c.on === undefined) c.on = true;
    if (!c.map || typeof c.map !== 'object') c.map = {};      // имя → #hex (своё)
    if (!c.auto || typeof c.auto !== 'object') c.auto = {};   // имя → { src, h, s } (из аватарки)
    if (!c.gen || typeof c.gen !== 'object') c.gen = {};      // 0.90: имя → { h, s } (выдан Life, для тех, у кого нет аватарки)
    return c;
}
export const qcolorOn = () => { try { return A.settings().enabled !== false && cfg().on !== false; } catch { return false; } };

// ───────────── реплики — чистые функции ─────────────

const DASH = /^[—–]\s/;
/** Куски строки-реплики: [{ from, to, speech }] по позициям в строке (строка начинается с «— »). */
export function speechParts(line) {
    const t = String(line || '');
    if (!DASH.test(t)) return [];
    const out = [];
    let speech = true;
    let from = t.match(/^[—–]\s+/)[0].length;
    // «…» — это / «Звёздные войны» — у вас… — тире после кавычек внутри реплики; ремарка — только если в кавычках
    // кончилась фраза («…Джеймс.» — Он усмехнулся) или стоит запятая (0.90: из её чата — 24 таких против 1 опечатки)
    const re = /([,.!?…:;]|[.!?…][»"”])\s[—–]\s/g;
    let m;
    while ((m = re.exec(t))) {
        const end = m.index + m[1].length;
        if (end > from) out.push({ from, to: end, speech });
        from = m.index + m[0].length;
        speech = !speech;
    }
    if (from < t.length) out.push({ from, to: t.length, speech });
    return out.filter(p => t.slice(p.from, p.to).trim());
}

/** 0.90: куски цитаты «П, — а, — п» (строка — с кавычками): [{ from, to, speech }] без дыр — тире у ремарки,
 *  кавычки у речи. Внутри <q> цвет кавычек виден везде, где нет нашего span, поэтому покрыто всё. */
export function quoteParts(q) {
    const s = String(q || '');
    if (!s.trim()) return [];
    const out = [];
    let speech = true;
    let from = 0;
    const re = /([,.!?…:;])\s[—–]\s/g;
    const lead = s.match(/^[«"“„]?\s*[—–]\s+/);   // «— Тихо, — сказал он» — тире в начале цитаты не ремарка
    if (lead) re.lastIndex = lead[0].length;
    let m;
    while ((m = re.exec(s))) {
        const cut = speech ? m.index + m[1].length : m.index + m[0].length;
        if (cut > from) out.push({ from, to: cut, speech });
        from = cut;
        speech = !speech;
    }
    if (from < s.length) out.push({ from, to: s.length, speech });
    return out.filter(p => s.slice(p.from, p.to).trim());
}
/** 0.90: кавычки в строке — реплика или нет. 'start' — с начала строки, 'colon' — после двоеточия («сказал: «…»»),
 *  'before' — перед ремаркой («…», — сказал / «…!» — крикнул), 'sent' — с начала фразы и сама кончается .!?… ; '' — посреди фразы (название). */
export function speechQuote(flat, from, to) {
    const t = String(flat || '');
    const before = t.slice(0, from), after = t.slice(to), inner = t.slice(from, to);
    if (!before.replace(/[\s—–]/g, '')) return 'start';
    if (/:\s*$/.test(before)) return 'colon';
    // «П», — сказал / «П!» — крикнул; а «в „Уолдорфе“ — и поцеловал» — это тире в повествовании
    if (/^\s*,\s*[—–]\s/.test(after) || (/[!?…][»"”“]?\s*$/.test(inner) && /^\s*[—–]\s/.test(after))) return 'before';
    if (/[.!?…]\s*$/.test(before) && /[.!?…][»"”“]?\s*$/.test(inner)) return 'sent';
    return '';
}

const escRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const lowKey = (s) => String(s).toLowerCase().replace(/ё/g, 'е');
/** Один regex на все формы всех имён (длинные — первыми) + кто за какой формой: на айфоне — один проход на ремарку. */
const idxMemo = new WeakMap();
function nameIndex(names) {
    let ix = idxMemo.get(names);
    if (ix) return ix;
    const by = new Map();
    names.forEach((n, order) => {
        for (const f of new Set([n.full, ...(n.forms || [])].filter(x => x && x.length >= 2))) {
            const k = lowKey(f);
            if (!by.has(k)) by.set(k, []);
            if (!by.get(k).some(x => x.full === n.full)) by.get(k).push({ full: n.full, order });
        }
    });
    const alts = [...by.keys()].sort((a, b) => b.length - a.length).map(escRe);
    ix = { by, re: alts.length ? new RegExp(`(?<![а-яёa-z])(${alts.join('|')})(?![а-яёa-z])`, 'giu') : null };
    idxMemo.set(names, ix);
    return ix;
}
/** Кто назван в тексте ремарки раньше всех (в именительном, с границами слова): { name, at } или null.
 *  g — пол ремарки: у общей формы (фамилия «Старк») — тот, кто с ним сходится. */
export function firstNamed(rem, names, g = '') {
    const t = String(rem || '');
    if (!t.trim() || !names?.length) return null;
    const ix = nameIndex(names);
    if (!ix.re) return null;
    ix.re.lastIndex = 0;
    const m = ix.re.exec(lowKey(t));
    if (!m) return null;
    const cands = ix.by.get(m[1]) || [];
    const pick = [...cands].sort((a, b) => ((g && genderOf(b.full) === g) - (g && genderOf(a.full) === g)) || a.order - b.order)[0];
    return pick ? { name: pick.full, at: m.index } : null;
}
/** 0.90: все, кто назван в тексте, по порядку: [{ name, at }] (у общей формы — первый по списку). */
export function allNamed(text, names) {
    const t = String(text || '');
    if (!t.trim() || !names?.length) return [];
    const ix = nameIndex(names);
    if (!ix.re) return [];
    const out = [];
    ix.re.lastIndex = 0;
    const low = lowKey(t);
    let m;
    while ((m = ix.re.exec(low))) { const c = ix.by.get(m[1]) || []; for (const x of c) out.push({ name: x.full, at: m.index }); }
    return out;
}
/** Кто назван в ремарках строки: имя или ''. */
export function speakerIn(line, names) {
    const t = String(line || '');
    const rem = speechParts(t).filter(p => !p.speech).map(p => t.slice(p.from, p.to)).join(' ');
    if (!rem) return '';
    return firstNamed(rem, names)?.name || '';
}
/** 0.90: пол ремарки по первым словам: «сказала она» — 'f', «буркнул он» — 'm', иначе ''. */
export function remarkGender(rem) {
    const words = String(rem || '').match(/[А-Яа-яЁё]+/g) || [];
    if (!words.length) return '';
    const low = words.map(lowKey);
    for (const w of low.slice(0, 3)) { if (w === 'она') return 'f'; if (w === 'он') return 'm'; }
    // глагол — только если ремарка продолжает фразу с маленькой буквы («— сказала она»); «— Металлическая рука
    // поднялась…» — подлежащее не человек, по глаголу не судим
    const w0 = words[0], l0 = low[0];
    if (w0[0] === l0[0] && l0.length > 4) {
        if (/(ла|лась)$/.test(l0)) return 'f';
        if (/(л|лся)$/.test(l0) && !/(лл|ль)$/.test(l0)) return 'm';
    }
    return '';
}
const FEM = /^(хеди|хэди|hedy|наташ|натал|natash|natal|елен|елена|yelen|elen|пеппер|пэппер|pepper|вирджини|virgin|морган|morgan|амар|amara|айрис|iris|габриэл|gabriel|васкез|vasquez|шури|shuri|ванд|wand|мари|maria|уинифред|winifred|джули|julia|кэрол|карол|carol|шэрон|шерон|sharon|пегги|peggy|окойе|okoye|мэй|мей|may|лора|лаур|laura|кейт|kate|джейн|jane|дарси|darcy|хоуп|hope|кэсси|cassie|сара|sara|ава\b|ava\b|ясен|ясь)/i;
const MALE_A = /^(илья|никита|саша|миша|гриша|ваня|петя|коля|дима|леша|костя|фома|кузьма|лука|joshua|luca|nikita|sasha)$/i;
/** Пол по имени: 'f' | 'm' (из Life, если там записан; иначе — по имени). */
const gMemo = { at: 0, map: new Map() };
export function genderOf(name) {
    const n = String(name || '').trim();
    if (!n) return '';
    if (Date.now() - gMemo.at > 2000) { gMemo.at = Date.now(); gMemo.map = new Map(); }
    if (gMemo.map.has(n)) return gMemo.map.get(n);
    const g = genderNow(n);
    gMemo.map.set(n, g);
    return g;
}
function genderNow(n) {
    try { const p = (A?.peopleList?.() || []).find(x => A.sameName(x?.name, n)); if (p?.sex === 'f' || p?.sex === 'm') return p.sex; } catch { /* */ }
    const short = String((A?.shortName?.(n)) || n);
    for (const w of [short, n].map(x => x.split(/\s+/)[0].toLowerCase().replace(/ё/g, 'е'))) {
        if (FEM.test(w)) return 'f';
        if (MALE_A.test(w)) return 'm';
    }
    const w = short.split(/\s+/)[0].toLowerCase();
    return /[ая]$/.test(w) ? 'f' : 'm';
}

/** RGB → HSL (0–1). */
export function hsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    const l = (mx + mn) / 2;
    if (mx === mn) return [0, 0, l];
    const d = mx - mn;
    const s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
    const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [h / 6, s, l];
}
/** Пиксели аватарки (RGBA подряд) → { h, s } главного тона или null (серая). */
export function toneOf(px) {
    const bins = new Array(36).fill(0);
    let n = 0, sat = 0;
    for (let i = 0; i + 3 < px.length; i += 4) {
        if (px[i + 3] < 128) continue;
        const [h, s, l] = hsl(px[i], px[i + 1], px[i + 2]);
        if (s < 0.18 || l < 0.12 || l > 0.9) continue;
        bins[Math.floor(h * 36) % 36] += s;
        n++; sat += s;
    }
    if (n < 6) return null;
    let k = 0;
    for (let i = 1; i < 36; i++) if (bins[i] + bins[(i + 35) % 36] * 0.5 + bins[(i + 1) % 36] * 0.5 > bins[k] + bins[(k + 35) % 36] * 0.5 + bins[(k + 1) % 36] * 0.5) k = i;
    return { h: (k + 0.5) / 36, s: sat / n };
}
/** Тон → читаемый цвет под тему (светлый текст на тёмном — светлее, тёмный на светлом — темнее). */
export function readable(tone, darkTheme) {
    const s = Math.max(0.35, Math.min(darkTheme ? 0.65 : 0.6, tone.s));
    return `hsl(${Math.round(tone.h * 360)}, ${Math.round(s * 100)}%, ${darkTheme ? 74 : 34}%)`;
}
const hd = (a, b) => Math.min(Math.abs(a - b), 1 - Math.abs(a - b));
/** Разнести похожие тона (ближе 28°) — сдвигом на 45°, по порядку имён; pinned — занятые тона, их не двигаем. */
export function spread(tones, pinned = []) {
    const out = [];
    for (const t of tones) {
        let h = t.h;
        const near = (x) => out.some(o => hd(o.h, x) < 28 / 360) || pinned.some(p => hd(p, x) < 28 / 360);
        for (let k = 0; k < 7 && near(h); k++) h = (h + 45 / 360) % 1;
        out.push({ ...t, h });
    }
    return out;
}
/** 0.90: свободный тон — дальше всех от занятых (шаг 5°); seed — с какого места смотреть (у каждого имени своё). */
export function freeHue(taken, seed = 0) {
    let best = 0, bestD = -1;
    for (let k = 0; k < 72; k++) {
        const h = (((k * 5 + seed) % 360) + 360) % 360 / 360;
        const d = taken.length ? Math.min(...taken.map(t => hd(t, h))) : 1;
        if (d > bestD + 1e-9) { bestD = d; best = h; }
    }
    return best;
}
/** CSS-цвет (#hex / rgb() / hsl()) → тон 0–1 или null. */
export function hueOf(css) {
    const v = String(css || '').trim();
    let m = v.match(/^#([0-9a-f]{6}|[0-9a-f]{3})(?![0-9a-f])/i);
    if (m) {
        const x = m[1].length === 3 ? m[1].split('').map(c => c + c).join('') : m[1];
        const [h, s] = hsl(parseInt(x.slice(0, 2), 16), parseInt(x.slice(2, 4), 16), parseInt(x.slice(4, 6), 16));
        return s < 0.08 ? null : h;
    }
    m = v.match(/^hsla?\(\s*([\d.]+)/i);
    if (m) return (+m[1] % 360) / 360;
    m = v.match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i);
    if (m) { const [h, s] = hsl(+m[1], +m[2], +m[3]); return s < 0.08 ? null : h; }
    return null;
}
const rgbKey = (css) => {
    const v = String(css || '').trim();
    const m = v.match(/^#([0-9a-f]{6})/i);
    if (m) return [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16)).join(',');
    const r = v.match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i);
    return r ? [r[1], r[2], r[3]].map(x => Math.round(+x)).join(',') : v;
};
const seedOf = (name) => { let h = 7; for (const ch of String(name)) h = (h * 31 + ch.codePointAt(0)) >>> 0; return h % 360; };

// ───────────── цвета людей ─────────────

const ctxOf = () => A.ctx();
const userName = () => A.canonName(ctxOf().name1) || ctxOf().name1 || '';
function members() {
    const out = [];
    try { for (const n of A.groupMembers?.() || []) if (n) out.push(A.canonName(n) || n); } catch { /* */ }
    try { const n2 = ctxOf().name2; if (n2 && !out.some(x => A.sameName(x, n2))) out.push(A.canonName(n2) || n2); } catch { /* */ }
    const u = userName();
    if (u && !out.some(x => A.sameName(x, u))) out.push(u);
    return out;
}
function avatarImg(name) {
    const u = userName();
    const sel = A.sameName(name, u) ? '#chat .mes[is_user="true"] .avatar img' : `#chat .mes[ch_name="${CSS.escape(name)}"] .avatar img`;
    let img = document.querySelector(sel);
    if (!img && !A.sameName(name, u)) img = [...document.querySelectorAll('#chat .mes .avatar img')].find(x => A.sameName(x.closest('.mes')?.getAttribute('ch_name') || '', name)) || null;
    return img;
}
const waiting = new WeakSet();
function autoTone(name) {
    const c = cfg();
    const img = avatarImg(name);
    const src = img?.getAttribute('src') || '';
    const have = c.auto[name];
    if (have && (!src || have.src === src)) return have.h == null ? null : { h: have.h, s: have.s };
    if (!img) return have?.h != null ? { h: have.h, s: have.s } : null;
    if (!img.complete || !img.naturalWidth) {
        if (!waiting.has(img)) { waiting.add(img); img.addEventListener('load', () => A.paintSoon?.(), { once: true }); }
        return have?.h != null ? { h: have.h, s: have.s } : null;
    }
    let tone = null;
    try {
        const cv = document.createElement('canvas');
        cv.width = 28; cv.height = 28;
        const g = cv.getContext('2d', { willReadFrequently: true });
        g.drawImage(img, 0, 0, 28, 28);
        tone = toneOf(g.getImageData(0, 0, 28, 28).data);
    } catch (e) { console.warn('[Life] цвет реплик: аватарка', e); }
    c.auto[name] = tone ? { src, h: tone.h, s: tone.s } : { src, h: null };
    A.saveSettings?.();
    return tone;
}
/** 0.90: цвет Dialogue Colorizer для карточки или персоны — только если он правда виден на экране; иначе ''. */
function dcColor(name) {
    try {
        if (document.body.classList.contains('kab-skin')) return '';   // тема Кабинета красит все кавычки одним цветом поверх него
        const css = ['xdc-chars_style_sheet', 'xdc-personas_style_sheet'].map(id => document.getElementById(id)?.textContent || '').join('\n');
        if (!css.includes('xdc-author_uid')) return '';
        const isUser = A.sameName(name, userName());
        const mes = isUser ? document.querySelector('#chat .mes[is_user="true"][xdc-author_uid]')
            : [...document.querySelectorAll('#chat .mes[xdc-author_uid]')].find(x => x.getAttribute('is_user') !== 'true' && A.sameName(x.getAttribute('ch_name') || '', name));
        let uid = mes?.getAttribute('xdc-author_uid') || '';
        if (!uid && !isUser) { const ch = (ctxOf().characters || []).find(x => x && A.sameName(x.name, name)); if (ch?.avatar) uid = `character|${ch.avatar}`; }
        if (!uid) return '';
        const m = css.match(new RegExp(`\\.mes\\[xdc-author_uid="${escRe(uid)}"\\]\\s*\\.mes_text q\\s*\\{\\s*color:\\s*(#[0-9a-fA-F]{3,8})`));
        if (!m) return '';
        const q = mes?.querySelector('.mes_text q');
        if (q && rgbKey(getComputedStyle(q).color) !== rgbKey(m[1])) return '';   // перебито темой
        return m[1];
    } catch { return ''; }
}
function darkTheme(el) {
    try {
        const m = getComputedStyle(el).color.match(/\d+(\.\d+)?/g);
        if (!m) return true;
        const [r, g, b] = m.map(Number);
        return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 > 0.5;
    } catch { return true; }
}
const ownOf = (n) => { const c = cfg(); const k = Object.keys(c.map).find(x => A.sameName(x, n)); return k && c.map[k] ? c.map[k] : ''; };
/** Палитра чата: имя → цвет (своё — как есть, Колоризатора — как есть, из аватарок — разнесённое и читаемое,
 *  выданные Life — из памяти). Проход по чату — одна на всех. src — откуда цвет (для настроек). */
let palMemo = { at: 0, dark: null, pal: null, src: null, forms: null };
function palette(el) {
    const dark = darkTheme(el);
    if (palMemo.pal && palMemo.dark === dark && Date.now() - palMemo.at < 800) return palMemo.pal;
    const { pal, src } = paletteNow(dark);
    palMemo = { at: Date.now(), dark, pal, src, forms: null };
    return pal;
}
function paletteNow(dark) {
    const c = cfg();
    const names = members();
    const out = {}, src = {};
    const pinned = [];
    const pin = (n, color, from) => { out[n] = color; src[n] = from; const h = hueOf(color); if (h != null) pinned.push(h); };
    for (const n of names) { const own = ownOf(n); if (own) pin(n, own, 'own'); }
    for (const n of names) if (!out[n]) { const d = dcColor(n); if (d) pin(n, d, 'dc'); }
    const genNames = Object.keys(c.gen).filter(n => c.gen[n]?.h != null && !names.some(x => A.sameName(x, n)));
    for (const n of genNames) { const own = ownOf(n); if (own) pin(n, own, 'own'); else pinned.push(c.gen[n].h); }
    const tones = spread(names.filter(n => !out[n]).map(n => ({ n, ...(autoTone(n) || { h: null }) })).filter(t => t.h != null), pinned);
    for (const t of tones) { out[t.n] = readable(t, dark); src[t.n] = 'ava'; }
    for (const n of [...names.filter(x => !out[x]), ...genNames.filter(x => !out[x])]) {
        const g = Object.entries(c.gen).find(([k]) => A.sameName(k, n))?.[1];
        if (g?.h != null) { out[n] = readable(g, dark); src[n] = 'gen'; }
    }
    return { pal: out, src };
}
/** 0.90: у говорящего нет цвета — выдать свой (подальше от занятых) и запомнить. */
function giveColor(name, pal) {
    const c = cfg();
    const taken = Object.values(pal).map(hueOf).filter(h => h != null);
    const h = freeHue(taken, seedOf(name));
    c.gen[name] = { h, s: 0.55 };
    A.saveSettings?.();
    const col = readable(c.gen[name], palMemo.dark !== false);
    pal[name] = col;
    if (palMemo.src) palMemo.src[name] = 'gen';
    return col;
}
function nameForms() {
    if (palMemo.forms && Date.now() - palMemo.at < 800) return palMemo.forms;
    palMemo.forms = nameFormsNow();
    return palMemo.forms;
}
function nameFormsNow() {
    const out = [];
    const seen = new Set();
    const add = (full) => {
        if (!full || seen.has(A.norm(full))) return;
        seen.add(A.norm(full));
        const short = A.shortName?.(full) || '';
        const words = String(full).split(/\s+/).filter(Boolean);
        const last = words.length > 1 && words[words.length - 1].length >= 4 ? words[words.length - 1] : '';   // 0.90: и по фамилии («буркнул Барнс»)
        out.push({ full, forms: [short, words[0], last].filter(Boolean) });
    };
    for (const n of members()) add(n);
    try { for (const p of A.peopleList?.() || []) add(p?.name); } catch { /* */ }
    return out;
}

// ───────────── на экране ─────────────

function unpaint(text) {
    text.querySelectorAll('span.lf-qd, span.lf-qn').forEach(sp => { const p = sp.parentNode; while (sp.firstChild) p.insertBefore(sp.firstChild, sp); sp.remove(); p.normalize?.(); });
}
/** Строки блока: текстовые узлы подряд, новая строка — после <br>. → [{ nodes, map, flat, qs }]; qs — кавычки <q>. */
function linesOf(block) {
    const lines = [];
    let cur = { nodes: [], map: [], flat: '', qs: [] };
    const push = () => { if (cur.flat.trim()) lines.push(cur); cur = { nodes: [], map: [], flat: '', qs: [] }; };
    const walk = (n) => {
        for (const ch of [...n.childNodes]) {
            if (ch.nodeType === 1) {
                if (ch.nodeName === 'BR') { push(); continue; }
                if (ch.matches?.('.lf-own, .lf-frame, script, style, button, .lf-pchips, details, .mes_reasoning_details')) continue;
                if (ch.nodeName === 'Q') { const line = cur, s = cur.flat.length; walk(ch); if (cur === line && cur.flat.length > s) cur.qs.push({ from: s, to: cur.flat.length, el: ch }); continue; }
                walk(ch);
            } else if (ch.nodeType === 3) {
                const t = ch.data;
                for (let i = 0; i < t.length; i++) {
                    const c = t[i];
                    if (/\s/.test(c)) { if (!cur.flat || cur.flat.endsWith(' ')) continue; cur.flat += ' '; } else cur.flat += c;
                    cur.map.push([cur.nodes.length, i]);
                }
                cur.nodes.push(ch);
            }
        }
    };
    walk(block);
    push();
    return lines;
}
function wrap(f, from, to, color, cls = 'lf-qd') {
    const first = f.map[from], lastC = f.map[to - 1];
    if (!first || !lastC || !color) return 0;
    let n = 0;
    for (let ni = lastC[0]; ni >= first[0]; ni--) {
        const node = f.nodes[ni];
        const a = ni === first[0] ? first[1] : 0;
        const b = ni === lastC[0] ? lastC[1] + 1 : node.data.length;
        if (b <= a || !node.data.slice(a, b).trim()) continue;
        let mid = node;
        if (b < node.data.length) node.splitText(b);
        if (a > 0) mid = node.splitText(a);
        const sp = document.createElement('span');
        sp.className = cls;
        sp.style.color = color;
        mid.parentNode.insertBefore(sp, mid);
        sp.appendChild(mid);
        n++;
    }
    return n;
}
const NEUTRAL = 'var(--k-quote, var(--SmartThemeQuoteColor))';
/** Кто говорит: первое имя в ремарке; иначе — по полу ремарки (автор, последний названный того же пола, персона). */
function whoOf(rem, st, before = '') {
    const g = remarkGender(rem);
    const hit = firstNamed(rem, st.forms, g);
    // «— она обняла Хеди»: местоимение раньше имени — подлежащее оно, а имя (несклоняемое) — кого обняли
    const pro = lowKey(rem).search(/(?<![а-я])(он|она)(?![а-я])/);
    const named = hit && !(pro >= 0 && pro < hit.at) ? hit.name : '';
    if (named) { const ng = genderOf(named); if (ng) st.last[ng] = named; return named; }
    if (!g) return st.author;
    // «Морган вбежала в комнату. «Папа сказал!» — она обняла Хеди» — она та, кто назван в этом же абзаце перед репликой
    const near = allNamed(before, st.forms).reverse().find(x => genderOf(x.name) === g)?.name;
    if (near) return near;
    const ag = genderOf(st.author);
    if (!ag || g === ag) return st.author;
    // пол не автора: кто этого пола упоминался в посте последним, кто говорил, иначе персона / участник
    return st.seen[g] || st.last[g] || [userName(), ...members()].find(n => n && !A.sameName(n, st.author) && genderOf(n) === g) || '';
}
/** Кого назвали в тексте (и в повествовании) — по полу, последнего: для «она» в следующих строках. */
function saw(text, st) { for (const x of allNamed(text, st.forms)) { const g = genderOf(x.name); if (g) st.seen[g] = x.name; } }
function colorOf(who, st) {
    if (!who) return NEUTRAL;
    const key = Object.keys(st.pal).find(x => A.sameName(x, who));
    if (key) return st.pal[key];
    if (!st.forms.some(f => A.sameName(f.full, who))) return NEUTRAL;
    return giveColor(who, st.pal);
}
/** Ремарка около кавычек: после — до конца фразы (до следующих кавычек), перед двоеточием — сама фраза. */
const aroundOf = (flat, q, kind) => kind === 'colon'
    ? (flat.slice(0, q.from).split(/[.!?…]\s/).pop() || '')
    : flat.slice(q.to).split(/[«"“„]/)[0].split(/[.!?…](\s|$)/)[0];
function paintLine(f, st) {
    const flat = f.flat;
    if (DASH.test(flat)) {
        const parts = speechParts(flat);
        if (!parts.length) return 0;
        const rem = parts.filter(p => !p.speech).map(p => flat.slice(p.from, p.to)).join(' ');
        const color = colorOf(whoOf(rem, st), st);
        saw(flat, st);
        let n = 0;
        for (const p of [...parts].reverse()) if (p.speech) n += wrap(f, p.from, p.to, color);
        return n;
    }
    // реплики в кавычках: сперва кто (по порядку), потом обёртка (с конца — позиции не съезжают)
    const jobs = [];
    let seenTo = 0;
    for (const q of f.qs) {
        const kind = speechQuote(flat, q.from, q.to);
        if (!kind) continue;
        const qt = flat.slice(q.from, q.to);
        const parts = quoteParts(qt);
        if (!parts.length) continue;
        const inner = parts.filter(p => !p.speech).map(p => qt.slice(p.from, p.to)).join(' ');
        const before = flat.slice(0, q.from);
        saw(flat.slice(seenTo, q.from), st);
        seenTo = q.to;
        const color = colorOf(whoOf(`${inner} ${aroundOf(flat, q, kind)}`, st, before.split(/[«"“„]/).pop()), st);
        let plain = '';
        try { plain = getComputedStyle(q.el.parentElement).color; } catch { /* */ }
        jobs.push({ q, parts, color, plain: plain || 'var(--SmartThemeBodyColor)' });
    }
    saw(flat.slice(seenTo), st);
    let n = 0;
    for (const j of jobs.reverse()) for (const p of [...j.parts].reverse()) n += wrap(f, j.q.from + p.from, j.q.from + p.to, p.speech ? j.color : j.plain, p.speech ? 'lf-qd' : 'lf-qn');
    return n;
}
const palSig = (pal) => Object.entries(pal).map(([n, c]) => `${n}=${c}`).join(',');

export function paintQcolor(el, id) {
    const text = el?.querySelector?.('.mes_text');
    if (!text) return;
    const m = A.chatArr()?.[id];
    if (!m || m.is_system || !qcolorOn()) { if (text.querySelector('span.lf-qd, span.lf-qn')) unpaint(text); text.dataset.lfQc = ''; return; }
    const pal = palette(text);
    const author = m.is_user ? userName() : (A.canonName(m.name || '') || m.name || '');
    const h = A.hash(m.mes || '');
    // таверна перерисовала тот же текст в том же узле (отмена правки, перевод) — метка осталась, а покраски нет: красить заново
    if (text.dataset.lfQc === `${h}|${palSig(pal)}` && (text.dataset.lfQcN === '0' || text.querySelector('span.lf-qd, span.lf-qn'))) return;
    unpaint(text);
    const st = { author, last: {}, seen: {}, pal, forms: nameForms() };
    let n = 0;
    for (const block of text.querySelectorAll('p, li, blockquote')) {
        if (block.querySelector('p, li, blockquote')) continue;   // только листья — без двойной покраски
        for (const f of linesOf(block)) n += paintLine(f, st);
    }
    text.dataset.lfQc = `${h}|${palSig(palMemo.pal || pal)}`;   // выданные по ходу цвета — уже в подписи
    text.dataset.lfQcN = String(n);
}

// ───────────── настройки: свой цвет ─────────────

const SRC_WORD = { own: 'свой', dc: 'как в Колоризаторе', ava: 'из аватарки', gen: 'выдан Life' };
export function qcolorHtml() {
    if (!A?.hasChat?.()) return '';
    const c = cfg();
    const el = document.querySelector('#chat .mes .mes_text') || document.body;
    const pal = palette(el);
    const src = palMemo.src || {};
    const names = [...members(), ...Object.keys(pal).filter(n => !members().some(x => A.sameName(x, n)))];
    if (!names.length) return '';
    const hex = (v) => (/^#[0-9a-f]{6}$/i.test(String(v || '')) ? v : '#c8a2c8');
    return `<details class="lf-more"><summary><b>Цвета реплик</b> — у каждого свой; свой цвет поверх</summary>
        <div class="lf-hint">Реплики — цветом того, кто говорит; ремарка и текст вокруг — обычным, даже внутри «кавычек». У карточек — цвет Колоризатора, у остальных Life выдаёт свой и запоминает.</div>
        <div class="lf-qc-list">${names.map(n => { const k = Object.keys(c.map).find(x => A.sameName(x, n)); const v = k ? c.map[k] : ''; const from = SRC_WORD[src[n]] || 'появится, когда заговорит'; return `<label class="lf-qc-row"><span style="color:${A.esc(pal[n] || 'inherit')}">— ${A.esc(A.shortName?.(n) || n)}</span><input type="color" data-qc-name="${A.esc(n)}" value="${hex(v)}">${v ? `<button class="lf-chip x" data-act="qc-clear" data-name="${A.esc(n)}">как было</button>` : `<small>${from}</small>`}</label>`; }).join('')}</div>
    </details>`;
}
function setOwn(n, v) {
    const c = cfg();
    for (const k of Object.keys(c.map)) if (A.sameName(k, n)) delete c.map[k];
    if (/^#[0-9a-f]{6}$/i.test(String(v || ''))) c.map[n] = v;
    palMemo = { at: 0, dark: null, pal: null, src: null, forms: null };
    A.saveSettings();
    A.paintSoon?.();
    A.render?.();
}
/** Поле цвета (change в хабе). true — обработано. */
export function qcolorInput(el) {
    const n = el?.dataset?.qcName;
    if (!n) return false;
    setOwn(n, el.value);
    return true;
}
/** «как было» — снять свой цвет. */
export function qcolorClick(act, el) {
    if (act !== 'qc-clear') return false;
    setOwn(el.dataset.name || '', '');
    return true;
}
