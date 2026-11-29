// Цвет реплик (0.88; идеи — Colors у Marinara Engine и Colored dialogue у Vellum Engine, код свой).
// Прямая речь в посте — цветом того, кто говорит. Русский диалог — через тире: «— Тихо, — сказал он. — Держу.»
// Реплика — до «, — » / «. — » перед ремаркой, ремарка — до следующего тире; тире внутри фразы («Я — твой муж»)
// не рвёт. Кто говорит: если в ремарке абзаца названо имя (сказал Стив) — его цвет, иначе — автор поста.
// Цвет — из аватарки (тон, который в ней сильнее всего), подстроен под тему, чтобы читался; свой — в настройках Life.
// Текст поста не меняется: только оборачиваются куски в <span> на экране (как «Оформление» 0.87).

let A = null;
export function initQcolor(api) { A = api; }

function cfg() {
    const s = A.settings();
    if (!s.qcolor || typeof s.qcolor !== 'object') s.qcolor = {};
    const c = s.qcolor;
    if (c.on === undefined) c.on = true;
    if (!c.map || typeof c.map !== 'object') c.map = {};      // имя → #hex (своё)
    if (!c.auto || typeof c.auto !== 'object') c.auto = {};   // имя → { src, h, s } (из аватарки)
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
    const re = /([,.!?…:;»"”])\s[—–]\s/g;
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
/** Кто назван в ремарках строки: первое имя из names (в именительном, с границами слова) или ''. */
export function speakerIn(line, names) {
    const t = String(line || '');
    const rem = speechParts(t).filter(p => !p.speech).map(p => t.slice(p.from, p.to)).join(' ');
    if (!rem) return '';
    for (const n of names) {
        const forms = [...new Set([n.full, ...(n.forms || [])].filter(x => x && x.length >= 2))];
        for (const f of forms) {
            const re = new RegExp(`(?<![а-яёa-z])${f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![а-яёa-z])`, 'i');
            if (re.test(rem)) return n.full;
        }
    }
    return '';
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
/** Разнести похожие тона (ближе 28°) — сдвигом на 45°, по порядку имён. */
export function spread(tones) {
    const out = [];
    for (const t of tones) {
        let h = t.h;
        for (let k = 0; k < 6 && out.some(o => Math.min(Math.abs(o.h - h), 1 - Math.abs(o.h - h)) < 28 / 360); k++) h = (h + 45 / 360) % 1;
        out.push({ ...t, h });
    }
    return out;
}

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
function darkTheme(el) {
    try {
        const m = getComputedStyle(el).color.match(/\d+(\.\d+)?/g);
        if (!m) return true;
        const [r, g, b] = m.map(Number);
        return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 > 0.5;
    } catch { return true; }
}
/** Палитра чата: имя → цвет (своё — как есть, из аватарок — разнесённое и читаемое). Проход по чату — одна на всех. */
let palMemo = { at: 0, dark: null, pal: null, forms: null };
function palette(el) {
    const dark = darkTheme(el);
    if (palMemo.pal && palMemo.dark === dark && Date.now() - palMemo.at < 800) return palMemo.pal;
    const pal = paletteNow(dark);
    palMemo = { at: Date.now(), dark, pal, forms: null };
    return pal;
}
function paletteNow(dark) {
    const c = cfg();
    const names = members();
    const own = {};
    for (const n of names) { const k = Object.keys(c.map).find(x => A.sameName(x, n)); if (k && c.map[k]) own[n] = c.map[k]; }
    const tones = spread(names.filter(n => !own[n]).map(n => ({ n, ...(autoTone(n) || { h: null }) })).filter(t => t.h != null));
    const out = { ...own };
    for (const t of tones) out[t.n] = readable(t, dark);
    return out;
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
        out.push({ full, forms: [short, String(full).split(/\s+/)[0]].filter(Boolean) });
    };
    for (const n of members()) add(n);
    try { for (const p of A.peopleList?.() || []) add(p?.name); } catch { /* */ }
    return out;
}

// ───────────── на экране ─────────────

function unpaint(text) {
    text.querySelectorAll('span.lf-qd').forEach(sp => { const p = sp.parentNode; while (sp.firstChild) p.insertBefore(sp.firstChild, sp); sp.remove(); p.normalize?.(); });
}
/** Строки блока: текстовые узлы подряд, новая строка — после <br>. → [{ nodes, map, flat }] */
function linesOf(block) {
    const lines = [];
    let cur = { nodes: [], map: [], flat: '' };
    const push = () => { if (cur.flat.trim()) lines.push(cur); cur = { nodes: [], map: [], flat: '' }; };
    const walk = (n) => {
        for (const ch of [...n.childNodes]) {
            if (ch.nodeType === 1) {
                if (ch.nodeName === 'BR') { push(); continue; }
                if (ch.matches?.('.lf-own, .lf-frame, script, style, button, .lf-pchips, details, .mes_reasoning_details')) continue;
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
function wrap(f, from, to, color) {
    const first = f.map[from], lastC = f.map[to - 1];
    if (!first || !lastC) return 0;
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
        sp.className = 'lf-qd';
        sp.style.color = color;
        mid.parentNode.insertBefore(sp, mid);
        sp.appendChild(mid);
        n++;
    }
    return n;
}

export function paintQcolor(el, id) {
    const text = el?.querySelector?.('.mes_text');
    if (!text) return;
    const m = A.chatArr()?.[id];
    if (!m || m.is_system || !qcolorOn()) { if (text.querySelector('span.lf-qd')) unpaint(text); text.dataset.lfQc = ''; return; }
    const pal = palette(text);
    const author = m.is_user ? userName() : (A.canonName(m.name || '') || m.name || '');
    const mine = Object.keys(pal).find(n => A.sameName(n, author));
    const sig = `${A.hash(m.mes || '')}|${Object.entries(pal).map(([n, c]) => `${n}=${c}`).join(',')}`;
    // таверна перерисовала тот же текст в том же узле (отмена правки, перевод) — метка осталась, а покраски нет: красить заново
    if (text.dataset.lfQc === sig && (text.dataset.lfQcN === '0' || text.querySelector('span.lf-qd'))) return;
    unpaint(text);
    const forms = nameForms();
    let n = 0;
    for (const block of text.querySelectorAll('p, li, blockquote')) {
        if (block.querySelector('p, li, blockquote')) continue;   // только листья — без двойной покраски
        for (const f of linesOf(block)) {
            const parts = speechParts(f.flat);
            if (!parts.length) continue;
            const named = speakerIn(f.flat, forms);
            const who = named || author;
            const key = Object.keys(pal).find(x => A.sameName(x, who));
            const color = key ? pal[key] : (named ? '' : (mine ? pal[mine] : ''));
            if (!color) continue;
            for (const p of [...parts].reverse()) if (p.speech) n += wrap(f, p.from, p.to, color);
        }
    }
    text.dataset.lfQc = sig;
    text.dataset.lfQcN = String(n);
}

// ───────────── настройки: свой цвет ─────────────

export function qcolorHtml() {
    if (!A?.hasChat?.()) return '';
    const c = cfg();
    const names = members();
    if (!names.length) return '';
    const el = document.querySelector('#chat .mes .mes_text') || document.body;
    const pal = palette(el);
    const hex = (v) => (/^#[0-9a-f]{6}$/i.test(String(v || '')) ? v : '#c8a2c8');
    return `<details class="lf-more"><summary><b>Цвета реплик</b> — свой цвет поверх аватарки</summary>
        <div class="lf-qc-list">${names.map(n => { const k = Object.keys(c.map).find(x => A.sameName(x, n)); const v = k ? c.map[k] : ''; return `<label class="lf-qc-row"><span style="color:${A.esc(pal[n] || 'inherit')}">— ${A.esc(A.shortName?.(n) || n)}</span><input type="color" data-qc-name="${A.esc(n)}" value="${hex(v)}">${v ? `<button class="lf-chip x" data-act="qc-clear" data-name="${A.esc(n)}">из аватарки</button>` : '<small>из аватарки</small>'}</label>`; }).join('')}</div>
    </details>`;
}
function setOwn(n, v) {
    const c = cfg();
    for (const k of Object.keys(c.map)) if (A.sameName(k, n)) delete c.map[k];
    if (/^#[0-9a-f]{6}$/i.test(String(v || ''))) c.map[n] = v;
    palMemo = { at: 0, dark: null, pal: null, forms: null };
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
/** «из аватарки» — снять свой цвет. */
export function qcolorClick(act, el) {
    if (act !== 'qc-clear') return false;
    setOwn(el.dataset.name || '', '');
    return true;
}
