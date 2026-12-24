// 🎲 Случайное в книгах — так, чтобы начало запроса не менялось (1.16.2–1.16.3, 23.12.2026). На Астре кончились деньги: один вариант стоит
// пару долларов, и больше половины — вход, 180 тысяч токенов, хотя у двух свайпов подряд он почти один и тот же. Повторное начало запроса
// провайдер отдаёт почти даром (у Астры — в двадцать раз дешевле), но GPT с 5.6 узнаёт его, только если до конца последнего поста игрока
// всё совпало знак в знак. А в середине сидел {{random}}: образцы «Звучит…» в книгах голосов таверна выбирает заново на каждый запрос, и
// из-за двух абзацев на 600 тысяч знаков вход каждый раз оплачивался как новый.
// 1.16.2 бросала кубик один раз на ход. «Прикол свайпов же в том, чтоб получить что-то новое» — верно: двадцать свайпов шли бы под одну и ту
// же пару образцов, и её мотивы лезли бы в каждый. Теперь (1.16.3) образцы уходят из середины и встают сразу под постом игрока: там кэшу они
// не мешают, а на каждый свайп — следующая пара, без повторов, пока не кончатся. Прочий {{random}} в книгах — по-прежнему один на ход.
// Сами книги не меняются: подмена — в копии, которую таверна готовит для этого запроса.

let A = null;
const kept = new Map();       // «книга.uid» → образцы, вынутые из записи: { label, head, lists }
let live = [];               // чьи записи вошли в этот запрос — их образцы и вставить
const times = new Map();     // «ход|вариант» → сколько раз уже просили (отказ, «ещё раз»): образцы каждый раз следующие
let quiet = false;           // служебный запрос — не ответ: в счёт не идёт (1.17.3: два таких перед ответом — и третий свайп получал ту же пару, что первый)

const num = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return (h ^ (h >>> 16)) >>> 0; };

/** Текст по кускам: { lit } — как есть, { list } — варианты {{random::а::б}}. Макросы внутри вариантов целы; незакрытое — просто текст. */
function split(text) {
    const s = String(text ?? ''), re = /\{\{random::/gi, out = [];
    let at = 0, m;
    while ((m = re.exec(s))) {
        const list = [];
        let k = m.index + m[0].length, from = k, deep = 1;
        while (k < s.length) {
            const two = s.slice(k, k + 2);
            if (two === '{{') { deep++; k += 2; } else if (two === '}}') { if (!--deep) break; k += 2; } else if (two === '::' && deep === 1) { list.push(s.slice(from, k)); from = k += 2; } else k++;
        }
        if (k >= s.length) break;                       // не закрыт — пусть разбирается таверна
        list.push(s.slice(from, k));
        out.push({ lit: s.slice(at, m.index) }, { list: list.map(x => x.trim()) });
        at = re.lastIndex = k + 2;
    }
    out.push({ lit: s.slice(at) });
    return out;
}
/** {{random::а::б}} → вариант, который для этого seed всегда один. */
export function pinRandom(text, seed) { let n = 0; return split(text).map(x => (x.list ? x.list[num(`${seed}|${n++}`) % x.list.length] : x.lit)).join(''); }

/** Запись, которая кончается образцами «Звучит (…):» и одними {{random}}, → { body — без них, label, head, lists }. Иначе null. */
export function cutSamples(content) {
    const s = String(content ?? ''), m = [...s.matchAll(/\n(Звучит \([^()\n]{3,120}\):)[ \t]*\n(?=\s*\{\{random::)/g)].pop();
    if (!m) return null;
    const parts = split(s.slice(m.index + m[0].length));
    if (parts.some(x => x.lit?.trim())) return null;     // после образцов ещё что-то есть — не трогаем
    return { body: s.slice(0, m.index).trimEnd(), label: s.match(/^\s*(\[[^\]\n]{3,80}\])/)?.[1] || '', head: m[1], lists: parts.filter(x => x.list).map(x => x.list) };
}
/** n-й по счёту вариант списка: порядок свой у каждого хода, повторов нет, пока список не кончился. */
export function nthOf(list, seed, n) {
    const order = list.map((_, i) => i);
    let h = num(seed);
    for (let i = order.length - 1; i > 0; i--) { h = num(`${h}|${i}`); const j = h % (i + 1); [order[i], order[j]] = [order[j], order[i]]; }
    return list[order[n % list.length]];
}

/** Какой это ход: на какое место встанет ответ и на что он отвечает. У всех свайпов одного ответа key один, n — номер варианта. */
export function turnOf(chat, chatId = '') {
    const c = Array.isArray(chat) ? chat : [], l = c[c.length - 1];
    let end = c.length, n = 0;
    if (l && !l.is_user && Array.isArray(l.swipes) && (l.swipe_id ?? 0) >= l.swipes.length) { end--; n = l.swipe_id; }      // этот ответ сейчас переписывается свайпом
    let u = end - 1;
    while (u >= 0 && !(c[u]?.is_user && !c[u].is_system)) u--;
    return { key: `${chatId}|${end}|${u < 0 ? '' : num(String(c[u].mes ?? ''))}`, n };
}
export const turnKey = (chat, chatId) => turnOf(chat, chatId).key;

const textOf = (m) => (typeof m?.content === 'string' ? m.content : (Array.isArray(m?.content) ? m.content : []).map(x => x?.text || '').join('\n'));
/** Куда в готовом запросе: сразу под последним постом игрока, а если дописывают готовый ответ — под ним. Последний assistant — начало ответа. */
export function placeOf(chat) {
    let k = -1, end = -1;
    chat.forEach((m, i) => { if (m?.role === 'user') { k = i; if (/^\s*==\s*end of latest Human turn\s*==\s*$/i.test(textOf(m))) end = i; } });
    if (end >= 0) k = end;
    if (k < 0) return Math.max(0, chat.length - 1);
    for (let i = k + 1; i < chat.length - 1; i++) if (chat[i]?.role === 'assistant') k = i;
    return k + 1;
}

const on = () => { try { return A.settings().enabled !== false && (A.ctx().mainApi || 'openai') === 'openai'; } catch { return false; } };

/** Таверна загрузила записи книг к ответу (это копии): образцы вынуть, прочее случайное — закрепить на ход. */
function loaded(d) {
    try {
        if (!on()) return;
        const key = turnKey(A.chatArr(), A.ctx().chatId);
        for (const list of ['chatLore', 'personaLore', 'characterLore', 'globalLore']) for (const e of Array.isArray(d?.[list]) ? d[list] : []) {
            const id = `${e?.world}.${e?.uid}`, has = /\{\{random::/i.test(e?.content || ''), s = has ? cutSamples(e.content) : null;
            if (s) { kept.set(id, { ...s, id }); e.content = s.body; } else { kept.delete(id); if (has) e.content = pinRandom(e.content, `${key}|${id}`); }
        }
    } catch (e) { console.warn('[Life] случайное в книгах', e); }
}
/** Запрос готов: образцы тех, чьи записи вошли, — под пост игрока. */
function ready(d) {
    if (d?.dryRun || !Array.isArray(d?.chat) || !live.length) return;
    const mine = live;
    live = [];
    try {
        const c = A.ctx(), { key, n } = turnOf(A.chatArr(), c.chatId), again = times.get(`${key}|${n}`) || 0;
        if (times.size > 60) times.clear();
        if (!quiet) times.set(`${key}|${n}`, again + 1);
        const text = mine.map(s => [s.label, s.head, s.lists.map((l, i) => nthOf(l, `${key}|${s.id}|${i}`, n + again)).join('\n\n')].filter(Boolean).join('\n')).join('\n\n');
        d.chat.splice(placeOf(d.chat), 0, { role: 'system', content: c.substituteParams?.(text) ?? text });
    } catch (e) { console.warn('[Life] образцы голоса', e); }
}

export function initRoll(api) {
    A = api;
    const { eventSource, eventTypes: E } = A.ctx();
    if (!eventSource || !E?.WORLDINFO_ENTRIES_LOADED || !E.WORLD_INFO_ACTIVATED || !E.CHAT_COMPLETION_PROMPT_READY) return;
    eventSource.on(E.WORLDINFO_ENTRIES_LOADED, loaded);
    eventSource.on(E.WORLD_INFO_ACTIVATED, (list) => { live = (Array.isArray(list) ? list : []).map(e => kept.get(`${e?.world}.${e?.uid}`)).filter(Boolean); });
    eventSource.on(E.CHAT_COMPLETION_PROMPT_READY, ready);
    // после «Подгонки»: она переставляет переписку, а Хорай вставляет свой блок этим же событием
    if (E.GENERATION_STARTED) eventSource.on(E.GENERATION_STARTED, (t, _o, dry) => { if (dry) return; quiet = t === 'quiet'; live = []; try { eventSource.makeLast?.(E.CHAT_COMPLETION_PROMPT_READY, ready); } catch { /* */ } });
}
