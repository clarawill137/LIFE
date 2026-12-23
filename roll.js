// 🎲 Одна и та же случайность на весь ход (1.16.2, 23.12.2026). На Астре кончились деньги: один вариант стоит пару долларов, и больше
// половины — вход, 180 тысяч токенов, хотя у двух свайпов подряд он почти один и тот же. Повторное начало запроса провайдер отдаёт
// почти даром (у Астры — в двадцать раз дешевле), но GPT с 5.6 узнаёт его, только если до конца последнего поста игрока всё совпало
// знак в знак. А в середине сидел {{random}}: образцы «Звучит…» в книгах голосов таверна выбирает заново на каждый запрос, и из-за
// двух абзацев на 600 тысяч знаков вход каждый раз оплачивался как новый.
// Теперь кубик бросается один раз на ход: новый ход — новые образцы, свайп и «заново» — те же. Разными свайпы делают заметка «↻ Свайп»
// (again.js) и сама модель. Записи в книгах не меняются: подмена — в копии, которую таверна готовит для этого запроса.

let A = null;

const num = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return (h ^ (h >>> 16)) >>> 0; };

/** {{random::а::б}} → вариант, который для этого seed всегда один. Макросы внутри вариантов целы; незакрытое и «через запятую» не трогаем. */
export function pinRandom(text, seed) {
    const s = String(text ?? ''), re = /\{\{random::/gi;
    let out = '', at = 0, n = 0, m;
    while ((m = re.exec(s))) {
        const list = [];
        let k = m.index + m[0].length, from = k, deep = 1;
        while (k < s.length) {
            const two = s.slice(k, k + 2);
            if (two === '{{') { deep++; k += 2; } else if (two === '}}') { if (!--deep) break; k += 2; } else if (two === '::' && deep === 1) { list.push(s.slice(from, k)); from = k += 2; } else k++;
        }
        if (k >= s.length) break;                       // не закрыт — пусть разбирается таверна
        list.push(s.slice(from, k));
        out += s.slice(at, m.index) + list[num(`${seed}|${n++}`) % list.length].trim();
        at = re.lastIndex = k + 2;
    }
    return out + s.slice(at);
}

/** Какой это ход: на какое место встанет ответ и на что он отвечает. У всех свайпов одного ответа ключ один. */
export function turnKey(chat, chatId = '') {
    const c = Array.isArray(chat) ? chat : [], l = c[c.length - 1];
    let end = c.length;
    if (l && !l.is_user && Array.isArray(l.swipes) && (l.swipe_id ?? 0) >= l.swipes.length) end--;      // этот ответ сейчас переписывается свайпом
    let u = end - 1;
    while (u >= 0 && !(c[u]?.is_user && !c[u].is_system)) u--;
    return `${chatId}|${end}|${u < 0 ? '' : num(String(c[u].mes ?? ''))}`;
}

export function initRoll(api) {
    A = api;
    const { eventSource, eventTypes: E } = A.ctx();
    if (!eventSource || !E?.WORLDINFO_ENTRIES_LOADED) return;
    eventSource.on(E.WORLDINFO_ENTRIES_LOADED, (d) => {
        try {
            if (A.settings().enabled === false) return;
            const c = A.ctx(), key = turnKey(A.chatArr(), c.chatId);
            for (const list of ['chatLore', 'personaLore', 'characterLore', 'globalLore']) for (const e of Array.isArray(d?.[list]) ? d[list] : []) if (/\{\{random::/i.test(e?.content || '')) e.content = pinRandom(e.content, `${key}|${e.world}.${e.uid}`);
        } catch (e) { console.warn('[Life] случайное на ход', e); }
    });
}
