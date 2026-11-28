// Комикс (0.75, усилен в 0.83 по мотивам BB Comic Forge — код свой). Сцена → страница: умная модель режет посты
// на 3–6 панелей (кадр для художника, подпись, облачка и мысли, звуки боя, вставки), страницу можно ПРАВИТЬ ДО
// рисования — кадр, кто в панели, реплики, звуки, вставки (крупный план, чиби, эмоция, деталь), порядок панелей.
// Рисует уже настроенная рисовалка (Гардероб), панели — параллельно, с лицами из Гардероба и образом на чат;
// одну панель можно перерисовать с пожеланием, прошлые варианты не теряются. Раскладка страницы на выбор
// (классика, сетка, лента для телефона, кино, манга), пресеты стиля (свои — с примером стиля, переносятся файлом),
// наборы черновика (романтика, экшен, юмор, нуар, свои). Увеличить, PNG (страница собирается на холсте вместе
// с облачками), «в чат» — страница под постом, где кончилась сцена (модели не уходит). Выпуски «God Complex #N»
// с поиском, история последних 24 из всех чатов. Автостраница раз в N ответов (по умолчанию выкл: стоит картинок).

import { str, arr } from './hudkit.js';
import { lightbox } from './media.js';
import { download } from './zip.js';

let A = null;
export function initComic(api) {
    A = api;
    try {
        A.painters?.push((el, id) => paintCmx(el, id));
        A.chatClicks?.push((act, el) => cmxChatClick(act, el));
        A.hubInputs?.push((el) => cmxInput(el));
        const c = A.ctx();
        c.eventSource?.on?.(c.eventTypes?.CHARACTER_MESSAGE_RENDERED || 'character_message_rendered', (id, type) => { if (type === 'first_message') return; setTimeout(() => autoPage(Number(id)).catch(e => console.warn('[Life] комикс: авто', e)), 4000); });
    } catch (e) { console.warn('[Life] комикс: подключение', e); }
}
const esc = (v) => A.esc(v);

// ───────────── справочники ─────────────

export const STYLES = {
    retro: ['Старый комикс 40-х', 'vintage 1940s comic book art, bold ink outlines, halftone Ben-Day dots, limited faded colours, newsprint texture'],
    noir: ['Нуар', 'noir comic art, heavy black ink shadows, stark contrast, rain and neon, limited palette'],
    pencil: ['Карандаш', 'graphic novel pencil art, cross-hatching, soft graphite shading'],
    modern: ['Современный', 'modern superhero comic art, clean inks, cinematic colours'],
    manga: ['Манга', 'black ink manga illustration, screentone shading, speed lines, expressive faces, dramatic composition'],
    water: ['Акварель', 'watercolour graphic novel, soft washes over confident ink lines, paper texture, muted palette'],
    pulp: ['Палп 50-х', '1950s pulp magazine painted illustration, saturated colours, dramatic rim light, painterly texture'],
};
export const LAYOUTS = { auto: 'Классика', grid: 'Сетка 2×', tall: 'Лента (телефон)', wide: 'Кино', manga: 'Манга' };
export const INSERTS = {
    close: ['Крупный план', (t) => `a small inset panel with a thin white border showing an extreme close-up: ${t}`],
    chibi: ['Чиби', (t) => `a small chibi (super-deformed, cute) version of the character as an inset, reacting: ${t}`],
    emo: ['Эмоция', (t) => `manga emotion symbols drawn near the character (sweat drop, anger vein, sparkles, gloom lines as fits): ${t}`],
    detail: ['Деталь', (t) => `a small inset panel with a thin white border showing a detail: ${t}`],
};
const POS = { tl: 'верх-лево', tr: 'верх-право', bl: 'низ-лево', br: 'низ-право' };
const POS_EN = { tl: 'top-left corner', tr: 'top-right corner', bl: 'bottom-left corner', br: 'bottom-right corner' };
export const SETS = [
    { id: 'base', name: 'Как в сцене', rules: '' },
    { id: 'romance', name: 'Романтика', rules: 'Больше крупных планов лиц и рук, взгляды и паузы; одна панель — тишина без реплик; вставка-крупный план, если есть деталь (руки, губы, кольцо).' },
    { id: 'action', name: 'Экшен', rules: 'Движение в каждой панели, ракурсы снизу и сверху, звуки боя, короткие реплики; вставка-деталь оружия или удара.' },
    { id: 'gag', name: 'Юмор', rules: 'Одна-две чиби-вставки с реакцией, эмоции-символы, комичная последняя панель.' },
    { id: 'noir', name: 'Нуар', rules: 'Подписи-плашки голосом рассказчика в прошедшем времени, тени, длинные паузы, мало реплик.' },
];
const ASPECTS = [['1:1', 1], ['4:3', 4 / 3], ['3:4', 3 / 4], ['16:9', 16 / 9], ['9:16', 9 / 16], ['3:2', 3 / 2], ['2:3', 2 / 3], ['21:9', 21 / 9]];

// ───────────── хранение ─────────────

function cfg() {
    const s = A.settings();
    if (!s.comic || typeof s.comic !== 'object') s.comic = {};
    const c = s.comic;
    if (!Array.isArray(c.presets)) c.presets = [];   // свои пресеты стиля { id, name, style, layout, neg, ref }
    if (!Array.isArray(c.sets)) c.sets = [];         // свои наборы черновика { id, name, rules }
    if (!Array.isArray(c.hist)) c.hist = [];         // последние 24 из всех чатов
    if (!Number.isFinite(c.par)) c.par = 3;
    return c;
}
function M() {
    const cm = A.chatMeta();
    if (!cm.cmx || typeof cm.cmx !== 'object') cm.cmx = {};
    const s = cm.cmx;
    if (!Array.isArray(s.issues)) s.issues = [];
    if (!s.cfg || typeof s.cfg !== 'object') s.cfg = {};   // отличия этого чата от общих настроек
    if (!s.look || typeof s.look !== 'object') s.look = {};   // образ на чат: имя → { set, text }
    return s;
}
/** Настройка с учётом чата: своё у чата главнее общего. */
function opt(k, def) { const v = M().cfg[k]; if (v !== undefined && v !== '') return v; const g = cfg()[k]; return g !== undefined && g !== '' ? g : def; }
function year() { try { const d = A.parseDate(A.worldState()?.timestamp?.story_date); return d && !isNaN(d) ? d.getFullYear() : 2024; } catch { return 2024; } }
const uid = () => `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const styleDef = () => opt('style', '') || (year() < 1950 ? 'retro' : 'noir');

/** Пресет стиля: встроенный ключ или свой ({ id: 'my:…' }). → { name, style, layout, neg, ref } */
function preset(key) {
    if (STYLES[key]) return { name: STYLES[key][0], style: STYLES[key][1], layout: '', neg: '', ref: '' };
    const p = cfg().presets.find(x => x.id === key);
    return p ? { name: p.name, style: p.style || STYLES.modern[1], layout: p.layout || '', neg: p.neg || '', ref: p.ref || '' } : { name: STYLES.noir[0], style: STYLES.noir[1], layout: '', neg: '', ref: '' };
}

/** Старые выпуски (0.75) — в новый вид: id панелям, вставки, места облачков, версии. */
function norm(x) {
    if (!x || x._v === 2) return x;
    x.layout = x.layout || 'auto';
    x.state = x.state || (x.panels?.every(p => p.img) ? 'drawn' : 'draft');
    for (const p of arr(x.panels)) {
        p.id = p.id || uid();
        p.who = arr(p.who);
        p.bubbles = arr(p.bubbles).map((b, k) => ({ who: str(b?.who, 40), t: str(b?.t, 160), k: b?.k === 'think' ? 'think' : 'say', pos: POS[b?.pos] ? b.pos : (k % 2 ? 'br' : 'tl') }));
        p.ins = arr(p.ins).filter(v => INSERTS[v?.k]);
        p.ver = arr(p.ver);
    }
    x._v = 2;
    return x;
}

// ───────────── геометрия страницы (одна на экран и на PNG) ─────────────

/** Ряды страницы: [{ cols: [доли ширины], h: высота ряда в долях ширины страницы }]. */
export function rowsOf(layout, n) {
    n = Math.max(1, Math.min(6, n));
    if (layout === 'tall') return Array.from({ length: n }, (_, i) => ({ cols: [1], h: i % 3 === 0 ? 0.78 : 0.62 }));
    if (layout === 'wide') return Array.from({ length: n }, () => ({ cols: [1], h: 0.43 }));
    if (layout === 'grid') { const out = []; for (let i = 0; i < n; i += 2) out.push(i + 1 < n ? { cols: [1, 1], h: 0.5 } : { cols: [1], h: 0.5 }); return out; }
    if (layout === 'manga') {
        const pat = [{ cols: [2, 1], h: 0.5 }, { cols: [1], h: 0.42 }, { cols: [1, 2], h: 0.5 }];
        const out = [];
        let left = n, k = 0;
        while (left > 0) { const r = pat[k % pat.length]; if (r.cols.length > left) { out.push({ cols: [1], h: 0.45 }); left--; } else { out.push(r); left -= r.cols.length; } k++; }
        return out;
    }
    const P = { 1: [[1]], 2: [[1], [1]], 3: [[1], [1, 1]], 4: [[1, 1], [1, 1]], 5: [[1], [1, 1], [1, 1]], 6: [[1, 1], [1, 1], [1, 1]] };
    return P[n].map(cols => ({ cols, h: cols.length > 1 ? 0.5 : 0.45 }));
}
/** Прямоугольники панелей в единицах ширины страницы (ширина 100, поля 3, промежуток 2). → { rects, H } */
export function pageRects(layout, n) {
    const W = 100, M0 = 3, G = 2;
    const inner = W - M0 * 2;
    const rects = [];
    let y = M0;
    for (const r of rowsOf(layout, n)) {
        const sum = r.cols.reduce((a, b) => a + b, 0);
        const free = inner - G * (r.cols.length - 1);
        const h = r.h * inner;
        let x = M0;
        for (const c of r.cols) { const w = free * c / sum; rects.push({ x, y, w, h }); x += w + G; }
        y += h + G;
    }
    return { rects: rects.slice(0, n), H: y - G + M0 };
}
/** Ближайшее соотношение сторон, которое понимает рисовалка. */
export function aspectFor(w, h) {
    const r = w / Math.max(1e-6, h);
    return ASPECTS.reduce((b, a) => (Math.abs(Math.log(a[1] / r)) < Math.abs(Math.log(b[1] / r)) ? a : b))[0];
}

// ───────────── черновик (сценарий) ─────────────

const SYS = `Ты — сценарист комикса по ролевой истории God Complex (AU по Marvel). Разрежь отрывок на 3–6 панелей одной страницы.
Для каждой панели:
- shot — кадр по-английски для художника: кто, где, ракурс, действие, свет. Без текста в кадре.
- cap — подпись-плашка по-русски (необязательно, до 12 слов).
- who — кто В КАДРЕ (имена как в отрывке).
- bubbles — реплики по-русски в облачка: коротко, до 14 слов, только то, что звучит или подразумевается в отрывке; мысли — k "think"; pos — где облачко: tl, tr, bl, br (не закрывать лица).
- sfx — звук для действия (БАХ, КРАК, WHAM) — только если есть действие.
- ins — вставки (0–2 на страницу, только если просится): k "close" (крупный план), "chibi" (чиби-реакция), "emo" (эмоция-символ), "detail" (деталь); t — что именно, по-английски; pos — угол.
Только JSON: {"title":"название выпуска, 2–5 слов","panels":[{"shot":"","cap":"","who":[""],"bubbles":[{"who":"","t":"","k":"say|think","pos":"tl"}],"sfx":"","ins":[{"k":"close","t":"","pos":"tr"}]}]}`;

function excerpt(from, to) {
    const chat = A.chatArr();
    const out = [];
    for (let i = from; i <= to; i++) { const m = chat[i]; if (m && !m.is_system) out.push(`${m.name}: ${String(m.mes || '').replace(/<(details|style|think)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 1800)}`); }
    return out.join('\n\n');
}
function setRules(id) { return (SETS.find(s => s.id === id) || cfg().sets.find(s => s.id === id))?.rules || ''; }

export function cleanPanels(j) {
    return arr(j?.panels).slice(0, 6).map(p => ({
        id: uid(), shot: str(p?.shot, 600), cap: str(p?.cap, 100),
        who: arr(p?.who).map(w => A.canonName(str(w, 40))).filter(Boolean).slice(0, 3),
        bubbles: arr(p?.bubbles).slice(0, 3).map((b, k) => ({ who: str(b?.who, 40), t: str(b?.t, 160), k: b?.k === 'think' ? 'think' : 'say', pos: POS[b?.pos] ? b.pos : (k % 2 ? 'br' : 'tl') })).filter(b => b.t),
        sfx: str(p?.sfx, 18),
        ins: arr(p?.ins).slice(0, 2).filter(v => INSERTS[v?.k] && str(v?.t, 200)).map(v => ({ k: v.k, t: str(v.t, 200), pos: POS[v?.pos] ? v.pos : 'tr' })),
        ver: [],
    })).filter(p => p.shot);
}

/** Сценарий страницы (без картинок). */
export async function script(from, to, set = '', wish = '') {
    const rules = [setRules(set), wish].filter(Boolean).join('\n');
    const msgs = [{ role: 'system', content: SYS + (rules ? `\nПожелания к странице: ${rules}` : '') }, { role: 'user', content: excerpt(from, to) }];
    const j = A.askFillJson ? await A.askFillJson(msgs, 3000, { what: 'комикс' }, {}) : A.extractJson(await A.askModel(msgs, 2400));
    const panels = cleanPanels(j);
    if (panels.length < 2) throw new Error('модель не разрезала сцену на панели');
    return { title: str(j?.title, 60) || 'Без названия', panels };
}

export async function make(from, to, { style = '', layout = '', set = '', wish = '' } = {}) {
    const s = M();
    const sc = await script(from, to, set || opt('set', 'base'), wish);
    const st = style || styleDef();
    const x = { _v: 2, id: `x${Date.now().toString(36)}`, n: Math.max(0, ...s.issues.map(i => i.n || 0)) + 1, title: sc.title, style: st, layout: layout || opt('layout', '') || preset(st).layout || 'auto', panels: sc.panels, from, to, at: A.worldState()?.timestamp?.story_date || '', state: 'draft', made: Date.now() };
    s.issues.unshift(x);
    A.saveMeta();
    return x;
}

// ───────────── рисование ─────────────

/** Образ на чат: выбранный комплект Гардероба, свой текст или «как сейчас». → { text, img } */
function lookOf(name) {
    const L = M().look[A.canonName(name)] || {};
    if (L.text) return { text: L.text, img: '' };
    if (L.set) {
        const set = (A.wardrobeSets?.(name) || []).find(x => x.id === L.set);
        if (set) {
            const items = (set.itemIds || []).map(id => A.wardrobeItem?.(id)?.name).filter(Boolean);
            return { text: [set.name, items.join(', ')].filter(Boolean).join(': '), img: A.setImg?.(set) || '' };
        }
    }
    const worn = (A.wardrobeWorn?.(name) || []).map(x => x?.name).filter(Boolean);
    return { text: worn.join(', '), img: '' };
}

/** Промпт панели — его можно посмотреть и скопировать. */
export function panelPrompt(x, p, { faces = [], looks = [], styleRef = false, note = '' } = {}) {
    const pr = preset(x.style);
    const { rects } = pageRects(x.layout, x.panels.length);
    const k = x.panels.indexOf(p);
    const asp = rects[k] ? aspectFor(rects[k].w, rects[k].h) : '4:3';
    const ins = arr(p.ins).map(v => `Inside this panel, in the ${POS_EN[v.pos] || 'top-right corner'}: ${INSERTS[v.k]?.[1](v.t) || v.t}.`).join(' ');
    return `Comic book panel (${asp}): ${p.shot}`
        + `\nArt style: ${pr.style}.${styleRef ? ' Match the art style of the LAST reference image (style example only — not its people).' : ''}`
        + (faces.length ? `\nCharacters: ${faces.map((w, i) => `${A.shortName(w)} (reference image ${i + 1}, keep the face)`).join(', ')}.` : (p.who.length ? `\nCharacters: ${p.who.map(w => A.shortName(w)).join(', ')}.` : ''))
        + (looks.length ? `\nClothes: ${looks.join('; ')}.` : '')
        + (ins ? `\n${ins}` : '')
        + (note ? `\nFix for this version: ${note}` : '')
        + '\nNo speech bubbles, no captions, no text or letters in the image.'
        + (pr.neg ? `\nAvoid: ${pr.neg}.` : '');
}

async function drawPanel(x, p, note = '') {
    const refs = [], faces = [], looks = [];
    for (const w of p.who.slice(0, 3)) { try { const r = await A.faceRef(w, 640); if (r) { refs.push(r); faces.push(w); } } catch { /* без лица */ } }
    for (const w of p.who) { const L = lookOf(w); if (L.text) looks.push(`${A.shortName(w)} wears ${L.text}`); if (L.img && refs.length < 3) { try { const r = await A.refData(L.img, 640); if (r) { refs.push(r); looks.push(`${A.shortName(w)}'s outfit is shown in reference image ${refs.length}`); } } catch { /* */ } } }
    let styleRef = false;
    const pr = preset(x.style);
    if (pr.ref && refs.length < 4) { try { const r = await A.refData(pr.ref, 768); if (r) { refs.push(r); styleRef = true; } } catch { /* */ } }
    const prompt = panelPrompt(x, p, { faces, looks, styleRef, note });
    const { rects } = pageRects(x.layout, x.panels.length);
    const k = x.panels.indexOf(p);
    const img = await A.drawPicture(prompt, { aspect: rects[k] ? aspectFor(rects[k].w, rects[k].h) : '4:3', max: 1200, prefix: 'life_cmx', who: p.who, refs });
    if (p.img) p.ver = [p.img, ...arr(p.ver)];   // прошлые варианты не теряются
    p.img = img;
    p.prompt = prompt;
    delete p.err;
    A.saveMeta();
}

/** Нарисовать панели (параллельно, по N сразу); уже нарисованные пропускаются. Ошибка одной не роняет остальные. */
export async function drawAll(x, onEach = () => { }) {
    const todo = x.panels.filter(p => !p.img);
    let k = 0;
    const n = Math.max(1, Math.min(6, Number(opt('par', 3)) || 3));
    const run = async () => {
        while (k < todo.length) {
            const p = todo[k++];
            try { await drawPanel(x, p); } catch (e) { p.err = String(e?.message || e).slice(0, 160); A.saveMeta(); }
            onEach(p);
        }
    };
    x.state = 'drawing';
    await Promise.all(Array.from({ length: Math.min(n, todo.length) }, run));
    x.state = x.panels.every(p => p.img) ? 'drawn' : 'draft';
    A.saveMeta();
    if (x.state === 'drawn') remember(x);
}

/** История последних 24 из всех чатов (сами выпуски живут в своих чатах и не стираются). */
function remember(x) {
    const c = cfg();
    let chat = '';
    try { chat = A.ctx().getCurrentChatId?.() || ''; } catch { /* */ }
    const snap = { id: x.id, chat, title: x.title, n: x.n, style: x.style, layout: x.layout, at: x.at, when: Date.now(), panels: x.panels.map(p => ({ img: p.img, cap: p.cap, bubbles: p.bubbles, sfx: p.sfx })) };
    c.hist = [snap, ...c.hist.filter(h => h.id !== x.id)].slice(0, 24);
    A.saveSettings();
}

// ───────────── страница: экран и PNG ─────────────

const pct = (v, H) => `${(v / H * 100).toFixed(3)}%`;
function pageHtml(x, { edit = false, mini = false } = {}) {
    const { rects, H } = pageRects(x.layout, x.panels.length);
    return `<div class="lf-cmx-page st-${esc(x.style)}${mini ? ' mini' : ''}"><div class="lf-cmx-head"><b>GOD COMPLEX #${x.n}</b><span>${esc(x.title)}</span></div>
        <div class="lf-cmx-sheet" style="padding-top:${(H).toFixed(3)}%">${x.panels.map((p, i) => {
        const r = rects[i];
        return `<div class="lf-cmx-p" style="left:${r.x}%;top:${pct(r.y, H)};width:${r.w}%;height:${pct(r.h, H)}">${p.img ? `<img src="${esc(p.img)}" alt="" loading="lazy">` : `<i class="lf-cmx-wait">${p.err ? `не вышло: ${esc(p.err)}` : x.state === 'drawing' ? 'рисую…' : `панель ${i + 1}`}</i>`}
            ${p.cap ? `<div class="lf-cmx-cap">${esc(p.cap)}</div>` : ''}
            ${p.bubbles.map(b => `<div class="lf-cmx-b ${b.k} at-${b.pos || 'tl'}">${b.who && b.k === 'say' ? `<small>${esc(A.shortName(b.who))}</small>` : ''}${esc(b.t)}</div>`).join('')}
            ${p.sfx ? `<div class="lf-cmx-sfx">${esc(p.sfx)}</div>` : ''}
            ${edit && p.img ? `<div class="lf-cmx-tools"><button data-act="cmx-redraw" data-id="${esc(x.id)}" data-p="${esc(p.id)}" title="перерисовать панель">↻</button><button data-act="cmx-prompt" data-id="${esc(x.id)}" data-p="${esc(p.id)}" title="промпт панели">⧉</button>${p.ver?.length ? `<button data-act="cmx-ver" data-id="${esc(x.id)}" data-p="${esc(p.id)}" title="прошлый вариант (${p.ver.length})">↶</button>` : ''}</div>` : ''}
        </div>`;
    }).join('')}</div></div>`;
}

function loadImg(src) {
    return new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error(`не загрузилась картинка ${src}`)); im.src = src; });
}
function wrap(ctx, text, maxW) {
    const words = String(text || '').split(/\s+/).filter(Boolean);
    const lines = [];
    let cur = '';
    for (const w of words) { const t = cur ? `${cur} ${w}` : w; if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; }
    if (cur) lines.push(cur);
    return lines;
}
function rrect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

/** Страница одной картинкой: панели, подписи, облачка, звуки — как на экране. → canvas */
export async function pageCanvas(x, width = 1400) {
    const { rects, H } = pageRects(x.layout, x.panels.length);
    const u = width / 100, head = 7 * u;
    const cv = document.createElement('canvas');
    cv.width = width;
    cv.height = Math.round(H * u + head);
    const g = cv.getContext('2d');
    const dark = x.style === 'noir';
    g.fillStyle = dark ? '#0f0e10' : x.style === 'retro' ? '#f1e8d2' : '#f6f2ea';
    g.fillRect(0, 0, cv.width, cv.height);
    g.fillStyle = dark ? '#f0e6d8' : '#151515';
    g.font = `900 ${Math.round(3.4 * u)}px Impact, "Arial Black", sans-serif`;
    g.textBaseline = 'middle';
    g.fillText(`GOD COMPLEX #${x.n}`, 3 * u, head / 2 + u);
    g.font = `italic 600 ${Math.round(2.3 * u)}px Georgia, serif`;
    g.textAlign = 'right';
    g.fillText(A.cut(x.title, 40), cv.width - 3 * u, head / 2 + u);
    g.textAlign = 'left';
    for (let i = 0; i < x.panels.length; i++) {
        const p = x.panels[i], r = rects[i];
        const px = r.x * u, py = r.y * u + head, pw = r.w * u, ph = r.h * u;
        g.save();
        g.beginPath(); g.rect(px, py, pw, ph); g.clip();
        g.fillStyle = '#ddd'; g.fillRect(px, py, pw, ph);
        if (p.img) {
            try {
                const im = await loadImg(p.img);
                const s = Math.max(pw / im.width, ph / im.height);
                const sw = pw / s, sh = ph / s;
                g.drawImage(im, (im.width - sw) / 2, (im.height - sh) / 2, sw, sh, px, py, pw, ph);
            } catch (e) { console.warn('[Life] комикс PNG', e); }
        }
        // подпись
        const fs = Math.max(13, Math.round(1.75 * u));
        if (p.cap) {
            g.font = `700 ${fs}px "Comic Sans MS", "Trebuchet MS", sans-serif`;
            const lines = wrap(g, p.cap, pw * 0.62 - fs);
            const bh = lines.length * fs * 1.2 + fs * 0.7, bw = Math.min(pw * 0.66, Math.max(...lines.map(l => g.measureText(l).width)) + fs);
            g.fillStyle = '#fbe9a6'; g.strokeStyle = '#111'; g.lineWidth = 2;
            g.fillRect(px + 2, py + 2, bw, bh); g.strokeRect(px + 2, py + 2, bw, bh);
            g.fillStyle = '#111';
            lines.forEach((l, k) => g.fillText(l, px + 2 + fs / 2, py + 2 + fs * 0.35 + fs * 1.2 * k + fs * 0.6));
        }
        // облачка
        for (const b of p.bubbles) {
            g.font = `600 ${fs}px "Comic Sans MS", "Trebuchet MS", sans-serif`;
            const name = b.who && b.k === 'say' ? A.shortName(b.who) : '';
            const lines = wrap(g, b.t, pw * 0.42);
            const tw = Math.max(...lines.map(l => g.measureText(l).width), name ? g.measureText(name).width * 0.8 : 0);
            const bw = tw + fs * 1.4, bh = lines.length * fs * 1.22 + fs * 1.1 + (name ? fs * 0.9 : 0);
            const left = /l$/.test(b.pos || 'tl'), top = /^t/.test(b.pos || 'tl');
            const bx = left ? px + pw * 0.05 : px + pw * 0.95 - bw;
            const by = top ? py + ph * (p.cap ? 0.24 : 0.06) : py + ph * 0.94 - bh;
            g.fillStyle = '#fff'; g.strokeStyle = '#111'; g.lineWidth = 2.2;
            if (b.k === 'think') {
                rrect(g, bx, by, bw, bh, Math.min(bh / 2, fs * 1.6)); g.fill(); g.stroke();
                const tx = bx + bw * (left ? 0.75 : 0.25), ty = top ? by + bh : by;
                for (const [d, rr] of [[0.6, 0.45], [1.5, 0.3]]) { g.beginPath(); g.arc(tx, ty + (top ? 1 : -1) * fs * d, fs * rr, 0, Math.PI * 2); g.fill(); g.stroke(); }
            } else {
                rrect(g, bx, by, bw, bh, fs * 0.9); g.fill(); g.stroke();
                const tx = bx + bw * (left ? 0.3 : 0.7), ty = top ? by + bh : by;
                g.beginPath(); g.moveTo(tx - fs * 0.5, ty); g.lineTo(tx + (left ? -1 : 1) * fs * 0.4, ty + (top ? 1 : -1) * fs * 1.2); g.lineTo(tx + fs * 0.5, ty); g.closePath(); g.fill(); g.stroke();
                g.fillStyle = '#fff'; g.fillRect(tx - fs * 0.48, top ? ty - 3 : ty, fs * 0.96, 3);
            }
            g.fillStyle = '#111';
            let yy = by + fs * 0.55 + fs * 0.6;
            if (name) { g.font = `800 ${Math.round(fs * 0.72)}px "Trebuchet MS", sans-serif`; g.fillStyle = '#7a2238'; g.fillText(name.toUpperCase(), bx + fs * 0.7, yy); yy += fs * 0.95; g.fillStyle = '#111'; g.font = `600 ${fs}px "Comic Sans MS", "Trebuchet MS", sans-serif`; }
            lines.forEach((l, k) => g.fillText(l, bx + fs * 0.7, yy + fs * 1.22 * k));
        }
        // звук
        if (p.sfx) {
            g.save();
            g.font = `900 ${Math.round(5.2 * u * Math.min(1, pw / (40 * u)))}px Impact, "Arial Black", sans-serif`;
            const sw = g.measureText(p.sfx).width;
            g.translate(Math.max(px + pw * 0.06, Math.min(px + pw * 0.5, px + pw * 0.94 - sw)), py + ph * 0.55);
            g.rotate(-0.16);
            g.lineWidth = 6; g.strokeStyle = '#111'; g.fillStyle = '#ffd23a';
            g.strokeText(p.sfx, 0, 0); g.fillText(p.sfx, 0, 0);
            g.restore();
        }
        g.restore();
        g.strokeStyle = dark ? '#f0e6d8' : '#111'; g.lineWidth = Math.max(2, u * 0.35);
        g.strokeRect(px, py, pw, ph);
    }
    return cv;
}

// ───────────── автостраница ─────────────

let autoBusy = false;
async function autoPage(i) {
    if (!A?.hasChat?.() || !on() || autoBusy) return;
    const every = Number(opt('every', 0)) || 0;
    if (!every) return;
    const chat = A.chatArr();
    const m = chat[i];
    if (!m || m.is_user || m.is_system || i !== chat.length - 1) return;
    const s = M();
    // этот чат ещё не считался — считать с этого места, а не со всей истории
    if (!Number.isFinite(s.autoLast)) { s.autoLast = i; A.saveMeta(); return; }
    const last = s.autoLast;
    const ai = [];
    for (let k = Math.max(last + 1, 0); k <= i; k++) if (chat[k] && !chat[k].is_user && !chat[k].is_system) ai.push(k);
    if (ai.length < every) return;
    autoBusy = true;
    try {
        const from = Math.max(0, ai[0] - 1);
        s.autoLast = i;
        A.saveMeta();
        const x = await make(from, i, {});
        x.auto = true;
        if (opt('autoDraw', true)) { await drawAll(x); if (opt('autoChat', false) && x.state === 'drawn') { x.chat = x.to; A.saveMeta(); } }
        A.toast('info', `Комикс #${x.n} «${esc(x.title)}» — ${x.state === 'drawn' ? 'готов' : 'черновик ждёт правки'}: Сцена → Комикс`, '🗯 Автостраница', { timeOut: 5000 });
        A.paintSoon?.();
    } finally { autoBusy = false; }
}

// ───────────── экран: Сцена → Комикс ─────────────

const on = () => A.settings().comic?.on !== false;
const ui = { open: '', style: '', layout: '', set: '', q: '', tab: 'make', hq: '', edit: '' };

function editorHtml(x) {
    const cast = [...new Set([...(A.groupMembers?.() || []), A.ctx().name1].map(n => A.canonName(n)).filter(Boolean))];
    const opts = (list, cur) => list.map(([v, l]) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(l)}</option>`).join('');
    const posO = (cur) => opts(Object.entries(POS), cur);
    return `<div class="lf-cmx-ed">${x.panels.map((p, i) => `<div class="lf-cmx-edp" data-pid="${esc(p.id)}">
        <div class="lf-cmx-edh"><b>Панель ${i + 1}</b>${p.img ? '<small>нарисована — правка подписей сразу, кадра — после ↻</small>' : ''}
            <span><button data-act="cmx-mv" data-id="${esc(x.id)}" data-p="${esc(p.id)}" data-d="-1"${i ? '' : ' disabled'}>↑</button><button data-act="cmx-mv" data-id="${esc(x.id)}" data-p="${esc(p.id)}" data-d="1"${i < x.panels.length - 1 ? '' : ' disabled'}>↓</button><button data-act="cmx-pdel" data-id="${esc(x.id)}" data-p="${esc(p.id)}" title="убрать панель">✕</button></span></div>
        <label>Кадр (для художника)</label><textarea data-cx="shot" rows="3">${esc(p.shot)}</textarea>
        <div class="lf-cmx-who">${p.who.map(w => `<button class="lf-chip on" data-act="cmx-who-x" data-id="${esc(x.id)}" data-p="${esc(p.id)}" data-w="${esc(w)}">${esc(A.shortName(w))} ×</button>`).join('')}
            ${p.who.length < 3 ? `<select data-cx="who-add"><option value="">+ в кадре…</option>${cast.filter(n => !p.who.includes(n)).map(n => `<option value="${esc(n)}">${esc(A.shortName(n))}</option>`).join('')}</select>` : ''}</div>
        <label>Подпись-плашка</label><input data-cx="cap" value="${esc(p.cap)}" placeholder="необязательно">
        <label>Реплики</label>${p.bubbles.map((b, k) => `<div class="lf-cmx-row2" data-b="${k}"><select data-cx="b-who"><option value="">—</option>${opts(cast.map(n => [n, A.shortName(n)]), A.canonName(b.who))}</select><select data-cx="b-k">${opts([['say', 'говорит'], ['think', 'думает']], b.k)}</select><select data-cx="b-pos">${posO(b.pos)}</select><button data-act="cmx-b-x" data-id="${esc(x.id)}" data-p="${esc(p.id)}" data-k="${k}">✕</button><input data-cx="b-t" value="${esc(b.t)}"></div>`).join('')}
            ${p.bubbles.length < 4 ? `<button class="lf-chip" data-act="cmx-b-add" data-id="${esc(x.id)}" data-p="${esc(p.id)}">+ реплика</button>` : ''}
        <label>Звук</label><input data-cx="sfx" value="${esc(p.sfx)}" placeholder="БАХ, КРАК — только в действии">
        <label>Вставки</label>${p.ins.map((v, k) => `<div class="lf-cmx-row2" data-v="${k}"><select data-cx="v-k">${opts(Object.entries(INSERTS).map(([k2, [l]]) => [k2, l]), v.k)}</select><select data-cx="v-pos">${posO(v.pos)}</select><button data-act="cmx-v-x" data-id="${esc(x.id)}" data-p="${esc(p.id)}" data-k="${k}">✕</button><input data-cx="v-t" value="${esc(v.t)}" placeholder="что именно (можно по-русски)"></div>`).join('')}
            ${p.ins.length < 2 ? `<div class="lf-chips wrap">${Object.entries(INSERTS).map(([k2, [l]]) => `<button class="lf-chip" data-act="cmx-v-add" data-id="${esc(x.id)}" data-p="${esc(p.id)}" data-k="${k2}">+ ${l}</button>`).join('')}</div>` : ''}
    </div>`).join('')}
    ${x.panels.length < 6 ? `<button class="lf-chip" data-act="cmx-padd" data-id="${esc(x.id)}">+ панель</button>` : ''}</div>`;
}

function lookHtml() {
    const cast = [...new Set((A.groupMembers?.() || []).map(n => A.canonName(n)).filter(Boolean))].slice(0, 6);
    if (!cast.length) return '';
    return `${A.sec('Образ на этот чат', 'из Гардероба')}${cast.map(n => {
        const L = M().look[n] || {};
        const sets = A.wardrobeSets?.(n) || [];
        return `<div class="lf-cmx-look"><b>${esc(A.shortName(n))}</b><select data-cx="look-set" data-w="${esc(n)}"><option value="">как сейчас</option>${sets.map(st => `<option value="${esc(st.id)}"${L.set === st.id ? ' selected' : ''}>${esc(st.name || 'комплект')}</option>`).join('')}<option value="__text"${L.text ? ' selected' : ''}>своими словами</option></select>${L.text || L.set === '__text' ? `<input data-cx="look-text" data-w="${esc(n)}" value="${esc(L.text || '')}" placeholder="во что одет">` : ''}</div>`;
    }).join('')}`;
}

function presetsHtml() {
    const c = cfg();
    return `${A.sec('Свои пресеты стиля', 'стиль · раскладка · что не рисовать · пример')}${c.presets.map(p => `<div class="lf-cmx-pre"><span><b>${esc(p.name)}</b><small>${esc(A.cut(p.style, 70))}${p.layout ? ` · ${esc(LAYOUTS[p.layout] || p.layout)}` : ''}${p.ref ? ' · с примером' : ''}</small></span>
        <button class="lf-chip" data-act="cmx-pre-edit" data-k="${esc(p.id)}">✎</button><button class="lf-chip" data-act="cmx-pre-out" data-k="${esc(p.id)}">⇩</button></div>`).join('') || '<div class="lf-hint">Своих нет. Пресет — стиль словами, раскладка, «чего не рисовать» и картинка-пример стиля; переносится файлом.</div>'}
    <div class="lf-chips wrap"><button class="lf-chip" data-act="cmx-pre-new">+ пресет</button><label class="lf-chip">⇧ из файла<input type="file" accept=".json,application/json" data-cx="pre-in" hidden></label></div>
    ${A.sec('Наборы черновика', 'чего держаться сценаристу')}<div class="lf-chips wrap">${[...SETS, ...cfg().sets].map(s => `<button class="lf-chip${(ui.set || opt('set', 'base')) === s.id ? ' on' : ''}" data-act="cmx-set" data-v="${esc(s.id)}" title="${esc(s.rules)}">${esc(s.name)}</button>`).join('')}<button class="lf-chip" data-act="cmx-set-new">+ свой набор</button></div>`;
}

function autoHtml() {
    const every = Number(opt('every', 0)) || 0;
    const mine = M().cfg.every !== undefined;
    return `${A.sec('Автостраница', every ? `раз в ${every} ${A.plural(every, 'ответ', 'ответа', 'ответов')}` : 'выключена')}
    <div class="lf-chips wrap">${[0, 2, 3, 5, 8].map(n => `<button class="lf-chip${every === n ? ' on' : ''}" data-act="cmx-every" data-v="${n}">${n ? `раз в ${n}` : 'выкл'}</button>`).join('')}</div>
    <div class="lf-chips wrap"><button class="lf-chip${opt('autoDraw', true) ? ' on' : ''}" data-act="cmx-flag" data-k="autoDraw">сразу рисовать</button><button class="lf-chip${opt('autoChat', false) ? ' on' : ''}" data-act="cmx-flag" data-k="autoChat">готовую — в чат</button>
        <button class="lf-chip" data-act="cmx-par">рисовать по ${Number(opt('par', 3)) || 3} сразу</button><button class="lf-chip${mine ? ' on' : ''}" data-act="cmx-scope">${mine ? 'настройки этого чата' : 'общие настройки'}</button></div>
    <div class="lf-hint">Автостраница стоит картинок: ${opt('autoDraw', true) ? 'черновик и 3–6 панелей' : 'только черновик, рисуешь сама'} раз в N ответов. «Настройки этого чата» — стиль, раскладка, набор и авто только здесь; общие — во всех чатах.</div>`;
}

function libHtml() {
    const s = M();
    const q = A.norm(ui.q);
    const hit = s.issues.map(norm).filter(i => !q || A.norm([i.title, ...i.panels.flatMap(p => [p.cap, ...p.bubbles.map(b => b.t), ...p.who])].join(' ')).includes(q));
    return `${s.issues.length > 3 ? `<input type="search" class="lf-cmx-q" data-cx="q" value="${esc(ui.q)}" placeholder="Найти выпуск: название, реплика, кто">` : ''}
        ${hit.map(i => `<button class="lf-cmx-row${i.id === ui.open ? ' on' : ''}" data-act="cmx-open" data-id="${esc(i.id)}">${i.panels.find(p => p.img) ? `<img src="${esc(i.panels.find(p => p.img).img)}" alt="">` : '<i class="lf-cmx-dr">✎</i>'}<span><b>#${i.n} · ${esc(i.title)}</b><small>${i.state === 'draft' ? 'черновик · ' : ''}${esc(preset(i.style).name)} · ${esc(LAYOUTS[i.layout] || '')} · ${i.panels.length} ${A.plural(i.panels.length, 'панель', 'панели', 'панелей')}${i.at ? ` · ${esc(i.at)}` : ''}${i.chat != null ? ' · в чате' : ''}${i.auto ? ' · авто' : ''}</small></span></button>`).join('') || (q ? '<div class="lf-empty small">Не нашлось.</div>' : '')}`;
}

function histHtml() {
    const c = cfg();
    const q = A.norm(ui.hq);
    const list = c.hist.filter(h => !q || A.norm(`${h.title} ${h.chat}`).includes(q));
    if (!c.hist.length) return '<div class="lf-hint">Пока пусто: сюда попадают нарисованные страницы из всех чатов, последние 24.</div>';
    return `<input type="search" class="lf-cmx-q" data-cx="hq" value="${esc(ui.hq)}" placeholder="Название или чат">
        <div class="lf-cmx-hist">${list.map(h => `<button data-act="cmx-hist" data-id="${esc(h.id)}">${h.panels[0]?.img ? `<img src="${esc(h.panels[0].img)}" alt="">` : ''}<b>#${h.n} ${esc(A.cut(h.title, 26))}</b><small>${esc(A.cut(String(h.chat || '').replace(/ - \d{4}-.*$/, ''), 28))}</small></button>`).join('')}</div>`;
}

export function cmxSceneHtml() {
    if (!A?.hasChat?.() || !on()) return '';
    const s = M();
    s.issues.forEach(norm);
    const x = s.issues.find(i => i.id === ui.open);
    const last = A.chatArr().length - 1;
    const st = ui.style || styleDef();
    const lay = ui.layout || opt('layout', '') || preset(st).layout || 'auto';
    const tabs = [['make', 'Страница'], ['lib', `Выпуски${s.issues.length ? ` · ${s.issues.length}` : ''}`], ['set', 'Стиль и образ'], ['auto', 'Авто'], ['hist', 'История']];
    let body = '';
    if (ui.tab === 'make') {
        body = `<div class="lf-chips wrap">${[...Object.entries(STYLES).map(([k, [l]]) => [k, l]), ...cfg().presets.map(p => [p.id, `★ ${p.name}`])].map(([k, l]) => `<button class="lf-chip${st === k ? ' on' : ''}" data-act="cmx-style" data-v="${esc(k)}">${esc(l)}</button>`).join('')}</div>
        <div class="lf-chips wrap">${Object.entries(LAYOUTS).map(([k, l]) => `<button class="lf-chip${lay === k ? ' on' : ''}" data-act="cmx-layout" data-v="${k}">${l}</button>`).join('')}</div>
        <div class="lf-field"><label>Сцена: с поста по последний (#${last})</label><input data-cmxf="from" type="number" value="${Math.max(0, last - 1)}"></div>
        <div class="lf-field"><label>Пожелание к странице (необязательно)</label><input data-cmxf="wish" placeholder="например: финал — его рука на её плече, без слов"></div>
        <button class="lf-btn primary wide" data-act="cmx-make">✎ Черновик страницы</button>
        <div class="lf-hint">Сначала черновик: правишь кадр, кто в панели, реплики, звуки и вставки — потом «Рисовать».</div>`;
        if (x) {
            const drawn = x.panels.filter(p => p.img).length;
            body += `${A.sec(`#${x.n} · ${x.title}`, `${drawn}/${x.panels.length} нарисовано`)}
            <div class="lf-chips wrap"><button class="lf-chip${ui.edit === x.id ? ' on' : ''}" data-act="cmx-edit" data-id="${esc(x.id)}">✎ ${ui.edit === x.id ? 'скрыть правку' : 'править'}</button>
                ${drawn < x.panels.length ? `<button class="lf-chip on" data-act="cmx-draw" data-id="${esc(x.id)}">🎨 Рисовать ${x.panels.length - drawn}</button>` : ''}
                ${drawn ? `<button class="lf-chip" data-act="cmx-zoom" data-id="${esc(x.id)}">⤢ увеличить</button><button class="lf-chip" data-act="cmx-png" data-id="${esc(x.id)}">⇩ PNG</button><button class="lf-chip${x.chat != null ? ' on' : ''}" data-act="cmx-chat" data-id="${esc(x.id)}">${x.chat != null ? '✓ в чате' : '↧ в чат'}</button>` : ''}
                <select data-cx="x-layout" data-id="${esc(x.id)}">${Object.entries(LAYOUTS).map(([k, l]) => `<option value="${k}"${x.layout === k ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
            ${ui.edit === x.id || x.state === 'draft' && !drawn ? editorHtml(x) : ''}
            ${pageHtml(x, { edit: true })}
            <div class="lf-hint">↻ на панели — перерисовать (можно с пожеланием), ↶ — прошлый вариант, ⧉ — промпт. «В чат» — страница под постом #${x.to}, модели не уходит.</div>`;
        }
    } else if (ui.tab === 'lib') body = libHtml() + (x ? pageHtml(x, { edit: true }) : '');
    else if (ui.tab === 'set') body = presetsHtml() + lookHtml();
    else if (ui.tab === 'auto') body = autoHtml();
    else body = histHtml();
    return `${A.sec('Комикс', s.issues.length ? `выпусков ${s.issues.length}` : '')}
        <div class="lf-chips lf-cmx-tabs">${tabs.map(([k, l]) => `<button class="lf-chip${ui.tab === k ? ' on' : ''}" data-act="cmx-tab" data-v="${k}">${l}</button>`).join('')}</div>${body}`;
}
export const cmxState = () => { try { return M().issues.length ? `#${M().issues[0].n}` : ''; } catch { return ''; } };

// ───────────── правка: поля → выпуск ─────────────

const issue = (id) => M().issues.find(i => i.id === id) || null;
const panelOf = (x, pid) => x?.panels.find(p => p.id === pid) || null;

/** Все поля правки из окна — в выпуск (на любой клик и на change: ничего не теряется). */
function syncEditor(box) {
    const ed = box?.querySelector?.('.lf-cmx-ed');
    if (!ed) return;
    const x = issue(ui.edit) || issue(ui.open);
    if (!x) return;
    for (const pe of ed.querySelectorAll('.lf-cmx-edp')) {
        const p = panelOf(x, pe.dataset.pid);
        if (!p) continue;
        const v = (sel) => pe.querySelector(`:scope > [data-cx="${sel}"]`)?.value;
        p.shot = str(v('shot') ?? p.shot, 600) || p.shot;
        p.cap = str(v('cap') ?? p.cap, 100);
        p.sfx = str(v('sfx') ?? p.sfx, 18);
        pe.querySelectorAll('[data-b]').forEach(row => { const b = p.bubbles[Number(row.dataset.b)]; if (!b) return; b.who = row.querySelector('[data-cx="b-who"]').value; b.k = row.querySelector('[data-cx="b-k"]').value === 'think' ? 'think' : 'say'; b.pos = row.querySelector('[data-cx="b-pos"]').value; b.t = str(row.querySelector('[data-cx="b-t"]').value, 160); });
        pe.querySelectorAll('[data-v]').forEach(row => { const it = p.ins[Number(row.dataset.v)]; if (!it) return; it.k = row.querySelector('[data-cx="v-k"]').value; it.pos = row.querySelector('[data-cx="v-pos"]').value; it.t = str(row.querySelector('[data-cx="v-t"]').value, 200); });
        p.bubbles = p.bubbles.filter(b => b.t);
    }
    A.saveMeta();
}

export function cmxInput(el) {
    const k = el?.dataset?.cx;
    if (!k) return false;
    const box = el.closest('#lf-app') || document;
    if (k === 'q') { ui.q = el.value; A.render(); return true; }
    if (k === 'hq') { ui.hq = el.value; A.render(); return true; }
    if (k === 'who-add') { const pe = el.closest('.lf-cmx-edp'); syncEditor(box); const x = issue(ui.edit) || issue(ui.open); const p = panelOf(x, pe?.dataset.pid); if (p && el.value && !p.who.includes(el.value)) p.who.push(el.value); A.saveMeta(); A.render(); return true; }
    if (k === 'x-layout') { const x = issue(el.dataset.id); if (x) { syncEditor(box); x.layout = LAYOUTS[el.value] ? el.value : 'auto'; A.saveMeta(); A.render(); } return true; }
    if (k === 'look-set') { const w = el.dataset.w; const L = M().look[w] = M().look[w] || {}; if (el.value === '__text') { L.set = '__text'; } else { L.set = el.value; delete L.text; } if (!L.set && !L.text) delete M().look[w]; A.saveMeta(); A.render(); return true; }
    if (k === 'look-text') { const w = el.dataset.w; const L = M().look[w] = M().look[w] || {}; L.text = str(el.value, 200); L.set = L.text ? '' : '__text'; A.saveMeta(); return true; }
    if (k === 'pre-in') {
        const f = el.files?.[0];
        el.value = '';
        if (f) f.text().then(t => { const j = JSON.parse(t); if (j?.type !== 'life-comic-preset' || !j.style) throw new Error('это не пресет комикса Life'); cfg().presets.push({ id: `my:${Date.now().toString(36)}`, name: str(j.name, 40) || 'Пресет', style: str(j.style, 600), layout: LAYOUTS[j.layout] ? j.layout : '', neg: str(j.neg, 300), ref: str(j.ref, 300) }); A.saveSettings(); A.render(); A.toast('success', 'Пресет добавлен', '🗯 Комикс', { timeOut: 1600 }); }).catch(e => A.toast('warning', esc(String(e?.message || e)), '🗯 Комикс'));
        return true;
    }
    if (el.closest('.lf-cmx-ed')) { syncEditor(box); return true; }
    return false;
}

// ───────────── клики ─────────────

async function askLine(title, value = '', hint = '') {
    return new Promise((res) => {
        A.openSheet(title, `<div class="lf-field"><input type="text" data-in="cmx-ask" value="${esc(value)}" placeholder="${esc(hint)}"></div><div class="lf-actions"><button class="lf-btn primary" data-act="cmx-ask-ok">Готово</button><button class="lf-btn ghost" data-act="cmx-ask-no">Отмена</button></div>`);
        askCb = res;
    });
}
let askCb = null;

export async function cmxClick(act, el) {
    if (!act.startsWith('cmx-')) return false;
    const box = el.closest('#lf-app') || document;
    if (act === 'cmx-ask-ok' || act === 'cmx-ask-no') {
        const v = act === 'cmx-ask-ok' ? String((el.closest('.lf-sheet') || document).querySelector('[data-in="cmx-ask"]')?.value || '') : null;
        A.closeSheet?.();
        const cb = askCb; askCb = null; cb?.(v);
        return true;
    }
    syncEditor(box);
    const x = el.dataset.id ? issue(el.dataset.id) : null;
    const p = x && el.dataset.p ? panelOf(x, el.dataset.p) : null;
    switch (act) {
        case 'cmx-tab': ui.tab = el.dataset.v; break;
        case 'cmx-style': ui.style = el.dataset.v; { const L = preset(el.dataset.v).layout; if (L) ui.layout = L; } if (M().cfg.style !== undefined || M().cfg.every !== undefined) M().cfg.style = el.dataset.v; else cfg().style = el.dataset.v; A.saveSettings(); A.saveMeta(); break;
        case 'cmx-layout': ui.layout = el.dataset.v; if (M().cfg.every !== undefined || M().cfg.style !== undefined) M().cfg.layout = el.dataset.v; else cfg().layout = el.dataset.v; A.saveSettings(); A.saveMeta(); break;
        case 'cmx-set': ui.set = el.dataset.v; if (M().cfg.every !== undefined) M().cfg.set = el.dataset.v; else cfg().set = el.dataset.v; A.saveSettings(); A.saveMeta(); break;
        case 'cmx-open': ui.open = ui.open === el.dataset.id ? '' : el.dataset.id; if (ui.open) ui.tab = ui.tab === 'lib' ? 'lib' : 'make'; break;
        case 'cmx-make': {
            const last = A.chatArr().length - 1;
            const from = Math.max(0, Math.min(last, Number(box.querySelector('[data-cmxf="from"]')?.value) || last));
            const wish = String(box.querySelector('[data-cmxf="wish"]')?.value || '').trim();
            const nx = await A.withBusy(el, () => make(from, last, { style: ui.style, layout: ui.layout, set: ui.set, wish }), 'Режу на панели…');
            if (!nx) return true;
            ui.open = nx.id; ui.edit = nx.id; ui.tab = 'make';
            break;
        }
        case 'cmx-edit': ui.edit = ui.edit === x?.id ? '' : (x?.id || ''); break;
        case 'cmx-draw': {
            if (!x) return true;
            ui.edit = '';
            A.render();
            try { await drawAll(x, () => A.render()); } catch (e) { A.toast('warning', esc(String(e?.message || e)), '🗯 Комикс'); }
            const bad = x.panels.filter(q => q.err).length;
            if (bad) A.toast('warning', `${bad} ${A.plural(bad, 'панель', 'панели', 'панелей')} не нарисовались — «Рисовать» ещё раз`, '🗯 Комикс', { timeOut: 4000 });
            break;
        }
        case 'cmx-redraw': {
            if (!p) return true;
            const note = await askLine('↻ Перерисовать панель', '', 'что исправить (необязательно): например, «он без перчатки», «ракурс сверху»');
            if (note === null) return true;
            const shot = el.closest('.lf-cmx-p');
            shot?.classList.add('busy');
            try { await drawPanel(x, p, note.trim()); remember(x); } catch (e) { A.toast('warning', esc(String(e?.message || e)), '🗯 Комикс'); }
            break;
        }
        case 'cmx-ver': {
            if (!p?.ver?.length) return true;
            const prev = p.ver.shift();
            p.ver.push(p.img);   // по кругу: ни один вариант не пропадает
            p.img = prev;
            A.saveMeta(); remember(x);
            break;
        }
        case 'cmx-prompt': {
            if (!p) return true;
            const text = p.prompt || panelPrompt(x, p, { faces: p.who });
            A.openSheet(`⧉ Промпт панели ${x.panels.indexOf(p) + 1}`, `<textarea class="lf-cmx-prompt" readonly rows="12">${esc(text)}</textarea><div class="lf-actions"><button class="lf-btn primary" data-act="cmx-copy">Скопировать</button></div><div class="lf-hint">${p.prompt ? 'Так панель рисовалась в последний раз.' : 'Панель ещё не рисовалась — так она пойдёт рисоваться.'}</div>`);
            return true;
        }
        case 'cmx-copy': { const t = (el.closest('.lf-sheet') || document).querySelector('.lf-cmx-prompt')?.value || ''; try { await navigator.clipboard.writeText(t); A.toast('success', 'Скопировано', '⧉', { timeOut: 1200 }); } catch { /* выделить руками */ } return true; }
        case 'cmx-mv': { const k = x.panels.indexOf(p); const to = k + Number(el.dataset.d); if (k < 0 || to < 0 || to >= x.panels.length) return true; x.panels.splice(to, 0, x.panels.splice(k, 1)[0]); A.saveMeta(); break; }
        case 'cmx-pdel': { if (x.panels.length <= 1) return true; x.panels.splice(x.panels.indexOf(p), 1); x.cut = [...(x.cut || []), p]; A.saveMeta(); break; }   // убранная панель хранится в x.cut
        case 'cmx-padd': x.panels.push({ id: uid(), shot: 'Quiet beat: the characters from the previous panel, a moment later.', cap: '', who: [...(x.panels[x.panels.length - 1]?.who || [])], bubbles: [], sfx: '', ins: [], ver: [] }); x.state = 'draft'; A.saveMeta(); break;
        case 'cmx-who-x': p.who = p.who.filter(w => w !== el.dataset.w); A.saveMeta(); break;
        case 'cmx-b-add': p.bubbles.push({ who: p.who[0] || '', t: '…', k: 'say', pos: p.bubbles.length % 2 ? 'br' : 'tl' }); A.saveMeta(); break;
        case 'cmx-b-x': p.bubbles.splice(Number(el.dataset.k), 1); A.saveMeta(); break;
        case 'cmx-v-add': p.ins.push({ k: el.dataset.k, t: p.who[0] ? A.shortName(p.who[0]) : '', pos: 'tr' }); A.saveMeta(); break;
        case 'cmx-v-x': p.ins.splice(Number(el.dataset.k), 1); A.saveMeta(); break;
        case 'cmx-zoom': { const cv = await A.withBusy(el, () => pageCanvas(x, 1600), 'Собираю…'); if (cv) lightbox(cv.toDataURL('image/jpeg', 0.92), `GOD COMPLEX #${x.n} · ${x.title}`); return true; }
        case 'cmx-png': {
            const cv = await A.withBusy(el, () => pageCanvas(x, 2000), 'Собираю…');
            if (!cv) return true;
            cv.toBlob(b => { if (b) download(`God Complex №${x.n} — ${String(x.title).replace(/[\\/:*?"<>|#]+/g, ' ').trim()}.png`, b, 'image/png'); }, 'image/png');
            return true;
        }
        case 'cmx-chat': x.chat = x.chat != null ? null : x.to; A.saveMeta(); A.paintSoon?.(); break;
        case 'cmx-every': {
            const v = Number(el.dataset.v) || 0;
            if (M().cfg.every !== undefined) M().cfg.every = v; else cfg().every = v;
            if (v && !Number.isFinite(M().autoLast)) M().autoLast = A.chatArr().length - 1;   // считать с этого места, не со всей истории
            A.saveSettings(); A.saveMeta();
            break;
        }
        case 'cmx-flag': { const k = el.dataset.k; const cur = opt(k, k === 'autoDraw'); if (M().cfg.every !== undefined) M().cfg[k] = !cur; else cfg()[k] = !cur; A.saveSettings(); A.saveMeta(); break; }
        case 'cmx-par': { const n = Number(opt('par', 3)) || 3; cfg().par = n >= 6 ? 1 : n + 1; A.saveSettings(); break; }
        case 'cmx-scope': {
            const s = M();
            if (s.cfg.every !== undefined) s.cfg = {};   // назад к общим
            else s.cfg = { every: Number(cfg().every) || 0, style: cfg().style || '', layout: cfg().layout || '', set: cfg().set || '', autoDraw: cfg().autoDraw ?? true, autoChat: !!cfg().autoChat };
            A.saveMeta();
            break;
        }
        case 'cmx-pre-new': case 'cmx-pre-edit': {
            const c = cfg();
            const cur = act === 'cmx-pre-edit' ? c.presets.find(q => q.id === el.dataset.k) : null;
            A.openSheet(cur ? `✎ ${esc(cur.name)}` : '+ Пресет стиля', `
                <div class="lf-field"><label>Название</label><input data-in="cp-name" value="${esc(cur?.name || '')}" placeholder="Мой нуар"></div>
                <div class="lf-field"><label>Стиль (лучше по-английски)</label><textarea data-in="cp-style" rows="3" placeholder="ink wash noir, rain, Brooklyn 1940s, muted teal and amber">${esc(cur?.style || '')}</textarea></div>
                <div class="lf-field"><label>Раскладка</label><select data-in="cp-layout"><option value="">как выбрано</option>${Object.entries(LAYOUTS).map(([k, l]) => `<option value="${k}"${cur?.layout === k ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
                <div class="lf-field"><label>Чего не рисовать</label><input data-in="cp-neg" value="${esc(cur?.neg || '')}" placeholder="photorealism, extra fingers, text"></div>
                <div class="lf-field"><label>Пример стиля (картинка)</label>${cur?.ref ? `<img class="lf-cmx-ref" src="${esc(cur.ref)}" alt="">` : ''}<input type="file" accept="image/*" data-in="cp-ref"></div>
                <div class="lf-actions"><button class="lf-btn primary" data-act="cmx-pre-save" data-k="${esc(cur?.id || '')}">Сохранить</button>${cur ? `<button class="lf-btn ghost" data-act="cmx-pre-del" data-k="${esc(cur.id)}">Убрать</button>` : ''}</div>`);
            return true;
        }
        case 'cmx-pre-save': {
            const sh = el.closest('.lf-sheet') || document;
            const c = cfg();
            const val = (k) => String(sh.querySelector(`[data-in="${k}"]`)?.value || '').trim();
            let cur = c.presets.find(q => q.id === el.dataset.k);
            if (!cur) { cur = { id: `my:${Date.now().toString(36)}` }; c.presets.push(cur); }
            Object.assign(cur, { name: val('cp-name').slice(0, 40) || 'Пресет', style: val('cp-style').slice(0, 600) || STYLES.modern[1], layout: LAYOUTS[val('cp-layout')] ? val('cp-layout') : '', neg: val('cp-neg').slice(0, 300) });
            const f = sh.querySelector('[data-in="cp-ref"]')?.files?.[0];
            if (f) { try { cur.ref = await A.withBusy(el, async () => A.uploadImage(await A.fileToJpeg(f, 900), 'life_cmx_ref'), 'Гружу…') || cur.ref; } catch (e) { A.toast('warning', esc(String(e?.message || e)), '🗯 Комикс'); } }
            A.saveSettings(); A.closeSheet?.();
            break;
        }
        case 'cmx-pre-del': { const c = cfg(); c.presets = c.presets.filter(q => q.id !== el.dataset.k); A.saveSettings(); A.closeSheet?.(); break; }
        case 'cmx-pre-out': {
            const q = cfg().presets.find(r => r.id === el.dataset.k);
            if (q) download(`${q.name}.lifecomic.json`, JSON.stringify({ type: 'life-comic-preset', v: 1, name: q.name, style: q.style, layout: q.layout, neg: q.neg, ref: q.ref }, null, 2), 'application/json');
            return true;
        }
        case 'cmx-set-new': {
            const name = await askLine('+ Набор черновика: название', '', 'например: «Флешбек 40-х»');
            if (!name) return true;
            const rules = await askLine(`Набор «${name}»: чего держаться`, '', 'одной строкой: сепия, подписи-воспоминания, без звуков');
            if (!rules) return true;
            cfg().sets.push({ id: `set:${Date.now().toString(36)}`, name: name.slice(0, 30), rules: rules.slice(0, 400) });
            A.saveSettings();
            break;
        }
        case 'cmx-hist': {
            const h = cfg().hist.find(q => q.id === el.dataset.id);
            if (!h) return true;
            const local = issue(h.id);
            if (local) { ui.open = h.id; ui.tab = 'make'; break; }
            const cv = await A.withBusy(el, () => pageCanvas(norm({ ...h, _v: 0, panels: h.panels.map(q => ({ ...q, shot: '', who: [] })) }), 1400), 'Собираю…');
            if (cv) lightbox(cv.toDataURL('image/jpeg', 0.9), `#${h.n} · ${h.title} · ${h.chat || ''}`);
            return true;
        }
        default: return false;
    }
    A.render();
    return true;
}

// ───────────── в чате: страница под постом ─────────────

export function paintCmx(el, id) {
    const old = el.querySelector(':scope .lf-cmx-inchat');
    if (!A?.hasChat?.() || !on()) { old?.remove(); return; }
    const list = M().issues.filter(x => x.chat === id && x.panels?.some(p => p.img)).map(norm);
    if (!list.length) { old?.remove(); return; }
    const html = `<div class="lf-own lf-cmx-inchat">${list.map(x => `<div class="lf-cmx-chatpage" data-act="cmx-c-zoom" data-id="${esc(x.id)}">${pageHtml(x, { mini: true })}</div>`).join('')}</div>`;
    const sig = A.hash(html);
    if (old && old.dataset.sig === sig) return;
    old?.remove();
    const host = el.querySelector('.mes_block') || el;
    host.insertAdjacentHTML('beforeend', html);
    host.querySelector(':scope > .lf-cmx-inchat').dataset.sig = sig;
}

async function cmxChatClick(act, el) {
    if (act !== 'cmx-c-zoom') return false;
    const x = issue(el.dataset.id);
    if (!x) return true;
    try { const cv = await pageCanvas(x, 1600); lightbox(cv.toDataURL('image/jpeg', 0.92), `GOD COMPLEX #${x.n} · ${x.title}`); } catch (e) { A.toast('warning', esc(String(e?.message || e)), '🗯 Комикс'); }
    return true;
}

export const _cmx = { M, ui, pageHtml, norm, cfg };
