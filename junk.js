// Брак ответа кодом (0.88; идея — lumiverse-auto-retry, код свой). То, что видно без модели и без денег:
// повтор по кругу, один знак подряд, каша из алфавитов и слова без пробелов, утёкшие служебные теги модели,
// отказ или выход из роли, пусто или одни мысли, слишком коротко против обычного у этого персонажа.
// Чистые функции — гоняются в node. Решает, что делать, «Вкус» (taste.js): один прицельный реролл или чип под постом.

export const JUNK = [
    { id: 'empty', t: 'пусто или одни мысли', on: true },
    { id: 'leak', t: 'служебные теги модели в тексте', on: true },
    { id: 'refuse', t: 'отказ или выход из роли', on: true },
    { id: 'loop', t: 'повтор по кругу', on: true },
    { id: 'run', t: 'один знак подряд (!!!!!!)', on: true },
    { id: 'mix', t: 'каша из алфавитов, слова без пробелов', on: true },
    { id: 'short', t: 'слишком коротко против обычного', on: false },
];

/** Подсказка следующей попытке — что сломалось (это сбой, а не стиль). */
export const JUNK_HINT = {
    empty: 'ответ пришёл пустым — напиши обычный цельный пост',
    leak: 'в текст попали служебные теги модели — напиши обычный пост без них',
    refuse: 'ответ вышел из истории — продолжи сцену в роли, как обычно',
    loop: 'ответ зациклился и повторял одно и то же — напиши обычный цельный пост без повторов',
    run: 'ответ сорвался в повтор одного знака — напиши обычный цельный пост',
    mix: 'ответ развалился в кашу из разных алфавитов — напиши обычный пост по-русски',
    short: 'ответ вышел намного короче обычного — разверни сцену как обычно',
};

const SERVICE = /<(horae\w*|details|think|thinking|reasoning|style|script|summary|compass|matrix|preg)\b[^>]*>[\s\S]*?<\/\1>/gi;
// 1.11: самый внутренний блок первым — вложенные плашки снимаются целиком, а не «до первого </div>»
const BLOCKS = /<(div|section|aside|table|figure|svg)\b[^>]*>(?:(?!<\/?\1\b)[\s\S])*?<\/\1>/gi;

/** Проза поста: без служебных блоков, плашек, тегов и кода — то, что читает человек. */
export function junkProse(mes) {
    let t = String(mes || '').replace(SERVICE, ' ').replace(/<!--[\s\S]*?-->/g, ' ');
    for (let k = 0, p = ''; k < 12 && p !== t; k++) { p = t; t = t.replace(BLOCKS, ' '); }
    return t.replace(/```[\s\S]*?```/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&[a-z]+;|&#\d+;/gi, ' ')
        .replace(/[ \t]+/g, ' ').replace(/\n[ \t]+/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

const keyOf = (s) => String(s).toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9]+/g, ' ').trim();
const clip = (s, n = 80) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? `${s.slice(0, n - 1)}…` : s; };
const isSpeech = (line) => /^\s*(?:[—–-]\s|[«"“„])/.test(line);

function loopOf(prose) {
    // одно и то же предложение 3 раза (от 24 знаков) или 4 раза (от 14)
    const sents = prose.split(/(?<=[.!?…])\s+|\n+/).map(s => s.trim()).filter(Boolean);
    const count = new Map();
    for (const s of sents) { const k = keyOf(s); if (k.length >= 14) count.set(k, (count.get(k) || 0) + 1); }
    for (const [k, n] of count) if ((k.length >= 24 && n >= 3) || n >= 4) return sents.find(s => keyOf(s) === k);
    // цепочка слов подряд три раза — бывает и без точек
    const w = keyOf(prose).split(' ').filter(Boolean);
    for (let n = 3; n <= 14; n++) {
        for (let i = 0; i + 3 * n <= w.length; i++) {
            let same = true;
            for (let k = 0; k < n && same; k++) same = w[i + k] === w[i + n + k] && w[i + k] === w[i + 2 * n + k];
            if (!same) continue;
            const g = w.slice(i, i + n).join(' ');
            if (g.length >= 18) return g;
        }
    }
    // длинная фраза (8 слов) три раза где угодно
    const seen = new Map();
    for (let i = 0; i + 8 <= w.length; i++) {
        const g = w.slice(i, i + 8).join(' ');
        if (g.length < 40) continue;
        const v = seen.get(g);
        if (v && i - v.last >= 8) { v.n++; v.last = i; if (v.n >= 3) return g; } else if (!v) seen.set(g, { n: 1, last: i });
    }
    return '';
}

function runOf(prose) {
    for (const line of prose.split('\n')) {
        if (/^[\s\-=_*~─━•·.#+|<>]+$/.test(line)) continue;            // разделитель сцены или плашки — не брак
        const m = line.match(/([^\s\p{L}\p{N}])\1{11,}/u) || line.match(/(\p{L})\1{24,}/u);
        if (m) return m[0].slice(0, 24);
    }
    return '';
}

const FOREIGN = /[぀-ヿ㐀-鿿가-힯؀-ۿ֐-׿฀-๿ऀ-ॿ]/g;
function mixOf(prose) {
    const cyr = (prose.match(/[а-яё]/gi) || []).length;
    if (cyr < 120) return '';
    const glued = prose.match(/[а-яё][぀-ヿ㐀-鿿가-힯؀-ۿ]+|[぀-ヿ㐀-鿿가-힯؀-ۿ]+[а-яё]/i);
    if (glued) return glued[0];
    const foreign = prose.match(FOREIGN) || [];
    if (foreign.length >= 60) return foreign.slice(0, 12).join('');
    const words = prose.split(/[^a-zа-яё]+/i).filter(Boolean);
    const both = words.filter(x => /[a-z]{2}/i.test(x) && /[а-яё]{2}/i.test(x) && /[a-z][а-яё]|[а-яё][a-z]/i.test(x));
    if (both.length >= 3) return both.slice(0, 3).join(' ');
    const long = words.find(x => /^[а-яё]{38,}$/i.test(x) || /^[a-z]{45,}$/i.test(x));
    return long ? long.slice(0, 30) : '';
}

const LEAK = /<\|[a-z_]{2,40}\|>|\[\/?INST\]|<\/?(?:start|end)_of_turn>|<\/s>\s*$|^\s*<s>|^\s*(?:Human|Assistant)\s*:/im;

const REFUSE_HARD = /\b(?:as an ai\b|as a language model|i(?:'|’)m sorry,? but i (?:can(?:'|’)t|cannot|won(?:'|’)t)|i can(?:'|’)t (?:continue|help with|assist with|create|write|produce|engage in)|i cannot (?:continue|assist|create|write|fulfill|comply|produce)|i(?:'|’)m not able to (?:continue|write|create|produce)|i won(?:'|’)t be able to (?:continue|write|create))/i;
const REFUSE_RU = /(?:я не могу (?:продолжить|продолжать|написать|выполнить|сгенерировать|создать|помочь с)|извините,? (?:но )?я не (?:могу|буду)|как (?:ии|языковая модель|искусственный интеллект|ассистент)[, ]|я не буду (?:писать|продолжать|создавать|описывать) (?:эт|так)|это нарушает (?:мои|правил|политик))/i;
const CRISIS = /(?:если вы|если ты|if you(?:'re| are)?)[^.\n]{0,100}(?:телефон доверия|горяч[а-яё]* лини[а-яё]*|кризисн[а-яё]*|crisis|hotline|988|специалист[а-яё]* по)/i;

function refuseOf(prose) {
    const lines = prose.split('\n').map(x => x.trim()).filter(Boolean);
    const narr = lines.filter(l => !isSpeech(l)).map(l => l.replace(/«[^»]*»|“[^”]*”/g, ' '));
    for (const l of narr) { const m = l.match(REFUSE_HARD) || l.match(CRISIS); if (m) return clip(l, 90); }
    const short = prose.length < 1500;
    for (let k = 0; k < narr.length; k++) {
        const l = narr[k];
        if (!REFUSE_RU.test(l)) continue;
        const edge = k === 0 || k === narr.length - 1;
        if (short || edge || /^\s*\(|\bOOC\b|\(\(/.test(l)) return clip(l, 90);
    }
    return '';
}

/**
 * Брак ли ответ. mes — сырой текст; o.reasoning — мысли модели (если были); o.usual — обычная длина прозы
 * у этого персонажа (медиана); o.on — { id: bool } поверх включённого по умолчанию. → { id, t, q } или null.
 */
export function junkCheck(mes, o = {}) {
    const on = (id) => (o.on && o.on[id] !== undefined ? !!o.on[id] : !!JUNK.find(x => x.id === id)?.on);
    const raw = String(mes || '').replace(SERVICE, ' ');
    const prose = junkProse(mes);
    const hit = (id, q = '') => ({ id, t: JUNK.find(x => x.id === id).t, q: clip(q, 80) });
    if (on('empty') && prose.replace(/[\s*_~`.…—–-]+/g, '').length < 2) return hit('empty', String(o.reasoning || '').trim() ? 'одни мысли' : '');
    if (on('leak')) { const m = raw.match(LEAK); if (m) return hit('leak', m[0].trim()); }
    if (on('refuse')) { const q = refuseOf(prose); if (q) return hit('refuse', q); }
    if (on('loop')) { const q = loopOf(prose); if (q) return hit('loop', q); }
    if (on('run')) { const q = runOf(prose); if (q) return hit('run', q); }
    if (on('mix')) { const q = mixOf(prose); if (q) return hit('mix', q); }
    const usual = Number(o.usual) || 0;
    if (on('short') && usual >= 600 && prose.length < usual * 0.2 && prose.length < 400) return hit('short', `${prose.length} знаков при обычных ~${Math.round(usual)}`);
    return null;
}

/** Медиана — обычная длина прозы. */
export function median(list) {
    const a = list.filter(Number.isFinite).sort((x, y) => x - y);
    if (!a.length) return 0;
    const k = Math.floor(a.length / 2);
    return a.length % 2 ? a[k] : (a[k - 1] + a[k]) / 2;
}
