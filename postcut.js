// Где в посте проза, а где служебное (1.8.0). Пост пресета GC устроен так: шапка → «В сцене» → проза с карточками и
// фото внутри → хвост: «Заметки автора», досье, <horae>, <horaeevent>, <matrix>, <preg>, <compass>, метки телефона.
// Раньше конец текста искали по ПЕРВОМУ свёрнутому блоку, а у GC он стоит сразу под шапкой: «+ бит» вставал между шапкой
// и «В сцене», а «Отсюда заново», «Притормози» и «Из свайпов» отвечали, что править нечего. Здесь — по-настоящему:
// хвост — служебные блоки подряд в самом конце. Чистые функции, без таверны (гоняются в node).

const OPEN = /<(details|div|art|table|aside|section|figure|svg|horae\w*|matrix|preg|compass|diary|hud|think|thinking|style|script)\b[^>]*>|<!--[\s\S]*?-->/gi;
/** Что считается служебным хвостом (карточка <art> и картинка — это часть рассказа, после них пишут дальше). */
const TAIL = /^(?:#|details|div|table|aside|section|horae\w*|matrix|preg|compass|diary|hud|think|thinking|style|script)$/i;

const isTop = (b) => b.tag === 'div' && /data-gc\s*=\s*["']top["']/i.test(b.open);
const isScene = (b) => b.tag === 'details' && /data-gc\s*=\s*["']scene["']/i.test(b.open);
const blank = (s) => !/\S/.test(s);

/** Конец парного блока с вложенностью: s[from] — начало «<tag». Индекс за «</tag>» или −1. */
function closeAt(s, from, tag) {
    const re = new RegExp(`<(/?)${tag}\\b[^>]*>`, 'gi');
    re.lastIndex = from;
    let depth = 0, m;
    while ((m = re.exec(s))) {
        if (m[1]) { depth--; if (depth === 0) return m.index + m[0].length; } else depth++;
    }
    return -1;
}

/** Блоки верхнего уровня по порядку: { tag ('#' — комментарий), at, end, open, cut (не закрыт) }. */
export function topBlocks(text) {
    const s = String(text || '');
    const out = [];
    const re = new RegExp(OPEN.source, 'gi');
    let m;
    while ((m = re.exec(s))) {
        if (!m[1]) { out.push({ tag: '#', at: m.index, end: m.index + m[0].length, open: m[0] }); continue; }
        const tag = m[1].toLowerCase();
        const end = closeAt(s, m.index, tag);
        if (end < 0) { out.push({ tag, at: m.index, end: s.length, open: m[0], cut: true }); break; }
        out.push({ tag, at: m.index, end, open: m[0] });
        re.lastIndex = end;
    }
    return out;
}

/** Сколько букв прозы — без блоков и тегов. */
const proseLen = (t) => { let out = '', last = 0; for (const b of topBlocks(t)) { out += t.slice(last, b.at); last = b.end; } return (out + t.slice(last)).replace(/<[^>]+>/g, '').replace(/\s+/g, '').length; };

/**
 * Где кончается шапка: верхняя строка и «В сцене». Блок «scene» — шапка, только если стоит в самом начале или под верхней
 * строкой (между ними модель иногда кладёт свой список); такой же блок после прозы — это уже хвост.
 */
function barEnd(s, list) {
    let bar = 0, top = false;
    for (const b of list) {
        if (b.cut) break;
        const gap = s.slice(bar, b.at);
        if (isScene(b)) {
            if (blank(gap) || (top && gap.length < 1800 && proseLen(s.slice(b.end)) > proseLen(gap))) bar = b.end;
            break;
        }
        if (!blank(gap)) break;
        if (isTop(b)) top = true; else if (!/^(?:#|think|thinking|style|script)$/.test(b.tag)) break;
        bar = b.end;
    }
    return bar;
}

/**
 * Пост по частям: head — шапка и вся проза (без пробелов в конце), bar — только шапка с «В сцене», body — только проза,
 * tail — служебный хвост как есть ('' — нет).
 */
export function splitPost(mes) {
    const s = String(mes || '');
    const list = topBlocks(s);
    const bar = barEnd(s, list);
    let cut = s.replace(/\s+$/, '').length;
    let k = list.length;
    while (k > 0) {
        const b = list[k - 1];
        if (b.at < bar || b.end > cut || !blank(s.slice(b.end, cut)) || !TAIL.test(b.tag) || isTop(b)) break;
        cut = b.at;
        k--;
    }
    // «<!-- shot: … -->» — подпись оператора к карточке прямо над ним: остаётся при ней, а не в хвосте
    while (k < list.length && list[k].tag === '#' && /^<!--\s*shot\b/i.test(list[k].open) && blank(s.slice(cut, list[k].at))) cut = list[k++].end;
    cut = Math.max(cut, bar);
    return {
        head: s.slice(0, cut).replace(/\s+$/, ''),
        bar: s.slice(0, bar),
        body: s.slice(bar, cut).trim(),
        tail: s.slice(cut).trim(),
    };
}

/** Прозу — в конец текста, перед служебным хвостом. glue — что между прежним концом и новым (новый абзац или пробел). */
export function addProse(mes, prose, glue = '\n\n') {
    const { head, tail } = splitPost(mes);
    const p = String(prose || '').trim();
    return `${head}${head ? glue : ''}${p}${tail ? `\n\n${tail}` : ''}`;
}

const IMG = /<img\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi;
const orderOf = (tag) => (tag.match(/data-iig-instruction\s*=\s*("[^"]*"|'[^']*')/i) || [])[1] || '';
/** Текст готовился не одну секунду, а картинка в посте за это время дорисовалась: вместо заглушки — та, что уже стоит (1.16.1). */
export function keepImgs(text, now) {
    const t = String(text || '');
    if (!t.includes('[IMG:')) return t;
    const have = new Map();
    for (const tag of String(now || '').match(IMG) || []) if (!tag.includes('[IMG:') && orderOf(tag)) have.set(orderOf(tag), tag);
    return have.size ? t.replace(IMG, (tag) => (tag.includes('[IMG:') && have.get(orderOf(tag))) || tag) : t;
}

/** Заголовок свёрнутого блока. */
export function sumOf(full) {
    const m = String(full || '').match(/<summary\b[^>]*>([\s\S]*?)<\/summary>/i);
    return m ? m[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase() : '';
}

/** Блоки хвоста, у которых есть состояние «на конец поста» (их обновляют после продолжения): [{ tag, full }]. */
const LIVE = /^(?:details|horae\w*|matrix|preg|compass)$/i;
export function liveTail(tail) {
    const t = String(tail || '');
    return topBlocks(t).filter(b => !b.cut && LIVE.test(b.tag)).map(b => ({ tag: b.tag, full: t.slice(b.at, b.end) }));
}

const HEADS = { details: /^<details\b[^>]*>\s*<summary\b[^>]*>/i };
/** Новый блок вместо старого годится: цел, того же вида, не огрызок и не простыня; у <horae> на месте время. */
function fits(was, now, tag) {
    if (now.length < was.length * 0.4 || now.length > was.length * 3 + 600) return false;
    if (tag === 'horae' && /(?:^|\n)\s*time\s*:/i.test(was) && !/(?:^|\n)\s*time\s*:\s*\S/i.test(now)) return false;
    return true;
}

/** Хвост с обновлёнными блоками из ответа модели. Чего в ответе нет или что вышло криво — остаётся старым. → { text, n } */
export function mergeTail(tail, out) {
    const t = String(tail || ''), o = String(out || '');
    const got = topBlocks(o).filter(b => !b.cut);
    const used = new Set();
    let res = '', last = 0, n = 0;
    for (const b of topBlocks(t)) {
        if (b.cut || !LIVE.test(b.tag)) continue;
        const was = t.slice(b.at, b.end);
        const k = got.findIndex((x, j) => !used.has(j) && x.tag === b.tag && (b.tag !== 'details' || sumOf(o.slice(x.at, x.end)) === sumOf(was)));
        if (k < 0) continue;
        let now = o.slice(got[k].at, got[k].end);
        // оформление свёрнутого блока — прежнее, меняется только содержание
        const h0 = was.match(HEADS.details), h1 = now.match(HEADS.details);
        if (b.tag === 'details' && h0 && h1) now = h0[0] + now.slice(h1[0].length);
        if (!fits(was, now, b.tag)) continue;
        used.add(k);
        res += t.slice(last, b.at) + now;
        last = b.end;
        if (now !== was) n++;
    }
    return { text: res + t.slice(last), n };
}
