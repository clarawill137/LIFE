// Оформление постов (0.87) — вариант Б «Тихий», её решение 29.11: «Б, да» (и «да» — метки ставит Life).
// Life просит модель (строка в своей заметке) метить в тексте шёпот, мысли и короткие воспоминания тегами
// <whisper>, <thought>, <memory>. Таверна такие теги не показывает (текст остаётся, тег — нет), поэтому после поста
// Life находит эти куски по сырому тексту и красит: шёпот — мельче и тише, мысли — антиквой, воспоминание — с пунктиром
// слева (целым абзацем) или тише курсивом (посреди фразы); *** — тонкая линия с точкой. Работает на любой версии таверны.
// В контекст модели метки не уходят: перехват Life их снимает (мысль остаётся курсивом, как была). Пресет и регексы
// не трогаются; выключатели — в настройках Life.

let A = null;
export function initFmt(api) { A = api; }

const KINDS = { whisper: 'wh', thought: 'th', memory: 'mem' };
// 1.15: GPT-6.3 Astra пишет и «< thought>» — с пробелом после скобки, и пустые пары «< thought> </thought>»: таверна такое
// показывает буквами. Пробел — не помеха ни покраске, ни чистке; сами буквы с экрана убирает sweepTags.
const TAG = /<\s*(\/?)\s*(whisper|thought|memory)\s*>/gi;
const HAS = /<\s*\/?\s*(?:whisper|thought|memory)\s*>/i;
const LOOSE = /<\s+\/?\s*(?:whisper|thought|memory)\s*>|<\/\s+(?:whisper|thought|memory)\s*>/i;

function cfg() {
    const s = A.settings();
    if (!s.fmt || typeof s.fmt !== 'object') s.fmt = {};
    const c = s.fmt;
    if (c.on === undefined) c.on = true;     // шёпот, мысли, воспоминания
    if (c.hr === undefined) c.hr = true;     // *** — линия с точкой
    return c;
}
export const fmtOn = () => { try { return !!A?.settings?.().enabled && cfg().on !== false; } catch { return false; } };
export const fmtHrOn = () => { try { return !!A?.settings?.().enabled && cfg().hr !== false; } catch { return false; } };

/** Классы на body: оформление и линия *** включаются и выключаются без перерисовки постов. */
export function applyFmt() {
    try {
        document.body.classList.toggle('lf-fmt', fmtOn());
        document.body.classList.toggle('lf-fmt-hr', fmtHrOn());
    } catch { /* */ }
}

// ───────────── модели: строка в заметке ─────────────

export function fmtPrompt(type) {
    if (!fmtOn() || !A?.hasChat?.() || type === 'quiet' || type === 'impersonate') return '';
    return '[Оформление (Life): слова, сказанные шёпотом, оборачивай в <whisper>…</whisper> — только сами слова, тире и «шепнул он» снаружи: — <whisper>Не здесь</whisper>, — шепнул он. Мысли героя про себя — в <thought>…</thought> (вместо курсива). Короткое воспоминание посреди поста — вспышка из прошлого, абзац или фраза — в <memory>…</memory>. Больше ничего не размечай, не вкладывай эти теги друг в друга и не ставь пустых; диалоги, курсив и плашки — как всегда.]';
}

// ───────────── контекст: метки снять ─────────────

const em = (t) => {
    const s = String(t);
    const m = s.match(/^(\s*)([\s\S]*?)(\s*)$/);
    const [, a, body, b] = m;
    if (!body) return s;
    if (/^([*_]).*\1$/s.test(body)) return s;            // уже курсивом
    return `${a}*${body}*${b}`;
};
/** Пустая пара («<thought> </thought>») ничего не говорит: уходит, а с ней и абзац, если она занимала его целиком. */
const EMPTY = /(^|\n)?([ \t]*)<\s*(whisper|thought|memory)\s*>\s*<\s*\/\s*\3\s*>([ \t]*)(\n\s*\n)?/gi;
const dropEmpty = (s) => s.replace(EMPTY, (_, nl, a, k, b, tail) => (nl !== undefined ? nl : tail || (a || b ? ' ' : '')));
/** Текст для модели: <whisper>/<memory> — просто слова, <thought> — курсивом (по абзацам), лишние теги — вон. */
export function stripFmt(text) {
    let s = String(text ?? '');
    if (!HAS.test(s)) return s;
    s = dropEmpty(s);
    s = s.replace(/<\s*thought\s*>([\s\S]*?)<\s*\/\s*thought\s*>/gi, (_, inner) => inner.split(/(\n\s*\n)/).map((part, i) => (i % 2 ? part : em(part))).join(''));
    s = s.replace(/<\s*(whisper|memory)\s*>([\s\S]*?)<\s*\/\s*\1\s*>/gi, '$2');
    return s.replace(TAG, '');
}
/** Перехват генерации: из копии чата (её таверна отдаёт расширениям) метки убрать. */
export function fmtStrip(chat) {
    let n = 0;
    for (const m of Array.isArray(chat) ? chat : []) {
        if (typeof m?.mes !== 'string' || !HAS.test(m.mes)) continue;
        m.mes = stripFmt(m.mes);
        n++;
    }
    return n;
}

// ───────────── экран: найти куски по сырому тексту и покрасить ─────────────

const ENT = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ' };
/** Сырой кусок → текст, как его покажет таверна: без тегов и звёздочек, пробелы схлопнуты. */
export function plainOf(t) {
    return String(t ?? '')
        .replace(/<[^>]*>/g, '')
        .replace(/&(?:amp|lt|gt|quot|#39|nbsp);/g, (x) => ENT[x])
        .replace(/\\([*_~`])/g, (_, ch) => String.fromCharCode(0xE000 + '*_~`'.indexOf(ch)))
        .replace(/(\*{1,3}|_{1,3}|~~)/g, '')
        .replace(/[\uE000-\uE003]/g, (ch) => '*_~`'[ch.charCodeAt(0) - 0xE000])
        .replace(/\s+/g, ' ')
        .trim();
}
/** Куски по порядку: [{ k: 'wh'|'th'|'mem', text, para }] — по абзацам; para — кусок целиком занимает свой абзац. */
export function segmentsOf(raw) {
    const s = String(raw ?? '');
    if (!HAS.test(s)) return [];
    const out = [];
    const stack = [];
    let last = 0;
    const push = (chunk, startAt) => {
        const k = stack[stack.length - 1];
        if (!k) return;
        // абзацы — отдельно, чтобы рамка воспоминания шла по абзацу
        const parts = chunk.split(/\n\s*\n/);
        let off = startAt;
        parts.forEach((p, i) => {
            const text = plainOf(p);
            if (text) out.push({ k, text, at: off + (p.match(/^\s*/)?.[0].length || 0) });
            off += p.length + (i < parts.length - 1 ? (chunk.slice(off - startAt + p.length).match(/^\n\s*\n/)?.[0].length || 2) : 0);
        });
    };
    TAG.lastIndex = 0;
    let m;
    while ((m = TAG.exec(s))) {
        push(s.slice(last, m.index), last);
        const k = KINDS[m[2].toLowerCase()];
        if (m[1]) { const i = stack.lastIndexOf(k); if (i >= 0) stack.splice(i); }   // закрыли (и всё, что внутри не закрыто)
        else stack.push(k);
        last = m.index + m[0].length;
    }
    push(s.slice(last), last);
    // целым абзацем — если вокруг куска в его абзаце нет другого текста
    const paras = [];
    let pos = 0;
    s.split(/(\n\s*\n)/).forEach((p, i) => { if (i % 2 === 0) paras.push([pos, pos + p.length, p]); pos += p.length; });
    for (const x of out) {
        const pa = paras.find(([a, b]) => x.at >= a && x.at <= b);
        x.para = !!pa && plainOf(pa[2].replace(TAG, '')) === x.text;
        delete x.at;
    }
    return out;
}

/** Текстовые узлы поста одной строкой (пробелы схлопнуты) и карта: символ → [узел, смещение]. */
function flatOf(root) {
    const nodes = [];
    const map = [];
    let flat = '';
    const doc = root.ownerDocument || document;
    const walker = doc.createTreeWalker(root, 4, {
        acceptNode: (n) => (n.parentElement?.closest('.lf-own, .lf-frame, script, style, button, .lf-pchips') ? 2 : 1),
    });
    while (walker.nextNode()) {
        const n = walker.currentNode;
        const t = n.data;
        for (let i = 0; i < t.length; i++) {
            const ch = t[i];
            if (/\s/.test(ch)) { if (!flat || flat.endsWith(' ')) continue; flat += ' '; }
            else flat += ch;
            map.push([nodes.length, i]);
        }
        nodes.push(n);
    }
    return { nodes, map, flat };
}

function unpaint(text) {
    text.querySelectorAll('span.lf-f').forEach(sp => { const p = sp.parentNode; while (sp.firstChild) p.insertBefore(sp.firstChild, sp); sp.remove(); p.normalize?.(); });
    text.querySelectorAll('.lf-f-memb').forEach(p => p.classList.remove('lf-f-memb'));
    text.querySelectorAll('br.lf-f-edge').forEach(b => b.classList.remove('lf-f-edge'));
}
/** Перевод строки сразу после <memory> или перед </memory> — в рамке это пустая строка; спрятать (только у нас). */
function edgeBreaks(p) {
    const kids = [...p.childNodes];
    const blank = (n) => n.nodeType === 3 && !n.data.trim();
    for (const list of [kids, kids.slice().reverse()]) {
        for (const n of list) {
            if (blank(n)) continue;
            if (n.nodeName === 'BR') { n.classList.add('lf-f-edge'); continue; }
            break;
        }
    }
}

/** Обернуть кусок [from, to) строки flat — по текстовым узлам (кусок может идти через курсив и кавычки). */
function wrap(f, from, to, k) {
    const doc = f.nodes[0]?.ownerDocument || document;
    const first = f.map[from], lastC = f.map[to - 1];
    if (!first || !lastC) return [];
    const spans = [];
    for (let ni = lastC[0]; ni >= first[0]; ni--) {
        const node = f.nodes[ni];
        const a = ni === first[0] ? first[1] : 0;
        const b = ni === lastC[0] ? lastC[1] + 1 : node.data.length;
        if (b <= a || !node.data.slice(a, b).trim()) continue;
        let mid = node;
        if (b < node.data.length) node.splitText(b);
        if (a > 0) mid = node.splitText(a);
        const sp = doc.createElement('span');
        sp.className = `lf-f lf-f-${k}`;
        mid.parentNode.insertBefore(sp, mid);
        sp.appendChild(mid);
        spans.unshift(sp);
    }
    return spans;
}

/** Метку с пробелом («< thought>») таверна показывает буквами: убрать их, а опустевший абзац — спрятать. */
function sweepTags(text) {
    const doc = text.ownerDocument || document;
    const walker = doc.createTreeWalker(text, 4);
    const hit = [];
    while (walker.nextNode()) if (LOOSE.test(walker.currentNode.data)) hit.push(walker.currentNode);
    for (const n of hit) {
        n.data = n.data.replace(TAG, '');
        const p = n.parentElement?.closest('p');
        if (p && text.contains(p) && !p.textContent.trim() && !p.querySelector('img, video, audio, button, iframe, hr')) p.classList.add('lf-f-void');
    }
    return hit.length;
}

/** Покрасить пост: el — .mes, raw — его сырой текст. Возвращает, сколько кусков нашлось. */
export function paintText(text, raw) {
    unpaint(text);
    if (LOOSE.test(String(raw ?? ''))) sweepTags(text);
    const segs = segmentsOf(raw);
    if (!segs.length) return 0;
    const f = flatOf(text);
    // сначала найти все места (по порядку), потом оборачивать с конца — смещения не съезжают
    const hits = [];
    let from = 0;
    for (const s of segs) {
        let at = f.flat.indexOf(s.text, from);
        if (at < 0) at = f.flat.indexOf(s.text);
        if (at < 0) continue;
        hits.push({ ...s, at, end: at + s.text.length });
        from = at + s.text.length;
    }
    hits.sort((a, b) => b.at - a.at);
    let n = 0;
    for (const h of hits) {
        if (hits.some(o => o !== h && o.at < h.end && h.at < o.end && o.at > h.at)) continue;   // наложились — второй не трогаем
        const spans = wrap(f, h.at, h.end, h.k);
        if (!spans.length) continue;
        n++;
        if (h.k === 'mem' && h.para) {
            const p = spans[0].closest('p, li, blockquote, div');
            if (p && p !== text && plainOf(p.textContent) === h.text) { p.classList.add('lf-f-memb'); edgeBreaks(p); }
        }
    }
    return n;
}

const sigOf = (raw) => { let h = 5381; const s = String(raw); for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return `${s.length}:${(h >>> 0).toString(36)}`; };

/** Отрисовщик поста (painters): покрасить один раз на текст; таверна перерисовала пост — заново. */
const memo = new WeakMap();   // сообщение → { mes, has, sig }: не считать заново на каждом проходе по чату
function infoOf(m) {
    const raw = String(m?.mes ?? '');
    if (!m || typeof m !== 'object') return { has: HAS.test(raw), sig: sigOf(raw), raw };
    const c = memo.get(m);
    if (c && c.mes === m.mes) return c;
    const v = { mes: m.mes, raw, has: HAS.test(raw), sig: '' };
    v.sig = v.has ? sigOf(raw) : '';
    memo.set(m, v);
    return v;
}
export function paintFmt(el, id) {
    const text = el?.querySelector?.('.mes_text');
    if (!text) return;
    const info = infoOf(A.chatArr()?.[id]);
    const raw = info.raw;
    const on = fmtOn() && info.has;
    const sig = on ? info.sig : '';
    const has = !!text.querySelector('span.lf-f');
    if (text.dataset.lfFmt === sig && (!on || has || text.dataset.lfFmtN === '0')) return;
    if (!on) { if (has || text.querySelector('.lf-f-memb')) unpaint(text); text.dataset.lfFmt = ''; return; }
    const n = paintText(text, raw);
    text.dataset.lfFmt = sig;
    text.dataset.lfFmtN = String(n);
}
