// Память Летописца: записи по постам в метаданных чата — «номер поста : вариант : хеш текста».
// Вынесено из index.js, чтобы проверять тестами: ключ поста с памятью, запись по тексту после съехавших номеров,
// бережная обрезка.

export function makeChronMemory({ chatArr, chatMeta, saveMeta, hash, bare = null }) {
    /** Отпечаток поста без картинок (th у записи): SLAY дорисовал кадр — запись остаётся за постом. */
    const textHash = (m) => {
        if (!bare) return '';
        const mes = m?.mes || '', b = bare(mes);
        if (b === mes) { const k = msgKey(m); return k.slice(k.indexOf(':') + 1); }   // картинок нет — хеш уже посчитан
        return hash(b);
    };
    /** Переложить запись под нынешний ключ поста. */
    function move(st, from, i, suf, m) {
        const to = `${i}:${suf}`, oldSuf = from.slice(from.indexOf(':') + 1);
        if (!st[to]) st[to] = st[from];
        delete st[from];
        if (bare) st[to].th = textHash(m);
        if (m.horae_meta?._lifeFix === oldSuf) m.horae_meta._lifeFix = suf;   // правки вещей уже накачены — второй раз не надо
        sufMemo.st = null;
        saveMeta();
        return st[to];
    }
    // Ключ поста — вариант (свайп) и хеш текста. Хеш длинного поста дорог, а спрашивают его на каждый пересчёт
    // у сотен постов — помним, пока текст и вариант те же.
    const keyMemo = new WeakMap();
    function msgKey(m) {
        if (!m || typeof m !== 'object') return `0:${hash('')}`;
        const mes = m.mes || '', sw = m.swipe_id ?? 0;
        const c = keyMemo.get(m);
        if (c && c.mes === mes && c.sw === sw) return c.key;
        const key = `${sw}:${hash(mes)}`;
        keyMemo.set(m, { mes, sw, key });
        return key;
    }
    function chronStore() { const cm = chatMeta(); if (!cm.chron || typeof cm.chron !== 'object') cm.chron = {}; return cm.chron; }

    // Записи лежат под «номер поста : вариант : хеш». Удалили пост в середине чата — номера съехали, а текст тот же:
    // запись ищется по тексту и переезжает на новый номер (иначе всё, что Летописец помнил после удалённого, терялось).
    let sufMemo = { st: null, n: -1, map: null };
    let sufFresh = false;   // 1.9: число записей сверяется раз за такт, а не на каждом посте без записи (их у чата сотни)
    function chronBySuffix(st) {
        if (sufFresh && sufMemo.st === st && sufMemo.map) return sufMemo.map;
        if (!sufFresh) { sufFresh = true; queueMicrotask(() => { sufFresh = false; }); }
        const n = Object.keys(st).length;
        if (sufMemo.st === st && sufMemo.n === n && sufMemo.map) return sufMemo.map;
        const map = new Map();
        map.vars = new Map();   // «номер:вариант» → записи о нём (текст мог быть другим)
        for (const k of Object.keys(st)) {
            const a = k.indexOf(':'), b = k.indexOf(':', a + 1), suf = k.slice(a + 1), v = b > 0 ? k.slice(0, b) : k;
            if (!map.has(suf)) map.set(suf, []); map.get(suf).push(k);
            if (!map.vars.has(v)) map.vars.set(v, []); map.vars.get(v).push(k);
        }
        sufMemo = { st, n, map };
        return map;
    }
    /** Запись ровно об этом тексте (или null: поста не читали, либо текст с тех пор правили). */
    function chronFresh(i) {
        const chat = chatArr();
        const m = chat[i];
        if (!m) return null;
        const st = chronStore();
        const suf = msgKey(m);
        const hit = st[`${i}:${suf}`];
        if (hit) { if (bare && !hit.th) hit.th = textHash(m); return hit; }   // записям до 1.11 — отпечаток без картинок, пока текст ещё тот
        if (m.is_user) return null;
        for (const k of chronBySuffix(st).get(suf) || []) {
            const j = parseInt(k, 10);
            if (j === i || !st[k]) continue;
            const other = chat[j];
            if (other && other !== m && msgKey(other) === suf) continue;   // там свой такой же пост — запись его
            st[`${i}:${suf}`] = st[k];
            delete st[k];
            sufMemo.st = null;
            saveMeta();
            return st[`${i}:${suf}`];
        }
        // тот же вариант и тот же текст, только картинка другая
        if (bare) {
            const list = chronBySuffix(st).vars.get(`${i}:${m.swipe_id ?? 0}`);
            if (list) { let th = null; for (const k of list) if (st[k]?.th && st[k].th === (th ??= textHash(m))) return move(st, k, i, suf, m); }
        }
        return null;
    }

    // 1.11: пост поправили руками, расширение дописало строку, картинку перерисовали в другой вкладке — текст другой, а вариант
    // тот же. Раньше запись терялась целиком: отношения, настроение, мизансцена, чипы и «Дни» считались без этого поста — у
    // старых постов навсегда. Теперь отдаётся запись этого же варианта, пока пост не перечитают (чип «↻ перечитать» остаётся).
    const ms = (v) => { const t = typeof v === 'number' ? v : Date.parse(String(v ?? '')); return Number.isFinite(t) ? t : null; };
    /** Когда этот вариант дописали и когда начали писать следующий ответ: запись о нём сделана между. */
    function spanOf(i) {
        const chat = chatArr(), m = chat[i], inf = m?.swipe_info?.[m.swipe_id ?? 0] || {};
        const from = ms(m?.gen_started) ?? ms(inf.gen_started) ?? ms(inf.send_date) ?? null;
        let to = null;
        for (let j = i + 1; j < chat.length && j < i + 6 && to == null; j++) if (chat[j] && !chat[j].is_user && !chat[j].is_system) to = ms(chat[j].swipe_info?.[0]?.gen_started) ?? ms(chat[j].gen_started);
        return { from, to };
    }
    const ownMemo = new WeakMap();
    function sameVariant(i) {
        const m = chatArr()[i];
        if (!m || m.is_user || m.is_system) return null;
        const st = chronStore(), map = chronBySuffix(st), list = map.vars.get(`${i}:${m.swipe_id ?? 0}`);
        if (!list) return null;
        const suf = msgKey(m), c = ownMemo.get(m);
        if (c && c.i === i && c.suf === suf && c.map === map) return c.k && st[c.k] ? c.k : null;
        const { from, to } = spanOf(i);
        let best = null;
        for (const k of list) {
            if (!st[k]) continue;
            const at = Number(st[k].at) || null;
            // писали до того, как этот вариант появился (перегенерировала поверх), или уже после следующего ответа — чужая
            if (at && from != null && at < from - 5000) continue;
            if (at && to != null && at > to + 10 * 60e3) continue;
            if ((!at || from == null) && best) { best = null; break; }   // времени нет, а кандидатов два — не гадаем
            if (!best || (st[k].at || 0) >= (st[best].at || 0)) best = k;
        }
        ownMemo.set(m, { i, suf, map, k: best });
        return best;
    }
    function chronOf(i) {
        const hit = chronFresh(i);
        if (hit) return hit;
        const k = sameVariant(i);
        return k ? chronStore()[k] : null;
    }
    /** «Оставить как есть»: запись о прежнем тексте — теперь об этом. */
    function chronAdopt(i) {
        const m = chatArr()[i], k = m && !chronFresh(i) ? sameVariant(i) : null;
        if (!k) return false;
        move(chronStore(), k, i, msgKey(m), m);
        return true;
    }
    /** Сообщение поправили снаружи (Реплики подменили реплику) — запись Летописца переезжает на новый текст. */
    function rekeyChron(i, oldMes) {
        const m = chatArr()[i];
        if (!m || oldMes == null) return false;
        const st = chronStore();
        const oldSuf = `${m.swipe_id ?? 0}:${hash(oldMes)}`, suf = msgKey(m);
        if (oldSuf === suf) return false;
        if (m.horae_meta?._lifeFix === oldSuf) m.horae_meta._lifeFix = suf;
        if (!st[`${i}:${oldSuf}`]) return false;
        move(st, `${i}:${oldSuf}`, i, suf, m);
        return true;
    }

    /**
     * Память Летописца не режется по числу записей (раньше — 500, и каждый реролл считался): у старых постов
     * пропадали детали и кадры, а с ними — что узнали о руке, тайнах, мизансцене. Теперь: сначала записи съехавших
     * постов возвращаются на место, потом уходят записи выброшенных рероллов (старше 30 постов), у давних — только
     * тяжёлое служебное (отмена правок вещей); совсем предел — 4000.
     */
    function trimChron() {
        const st = chronStore();
        if (Object.keys(st).length <= 600) return;
        const chat = chatArr();
        const old = chat.length - 30;
        for (let i = 0; i < chat.length; i++) if (chat[i] && !chat[i].is_user && !chronFresh(i) && i < old) chronAdopt(i);
        for (const k of Object.keys(st)) {
            const i = parseInt(k, 10);
            if (!(i < old)) continue;
            const m = chat[i];
            if (!m || k !== `${i}:${msgKey(m)}`) { delete st[k]; continue; }
            if (i < chat.length - 300) { delete st[k].undo; delete st[k].ops; }
        }
        const keys = Object.keys(st);
        if (keys.length > 4000) keys.sort((a, b) => parseInt(a, 10) - parseInt(b, 10)).slice(0, keys.length - 4000).forEach(k => delete st[k]);
        sufMemo.st = null;
    }

    return { msgKey, textHash, chronStore, chronOf, chronFresh, chronAdopt, rekeyChron, trimChron, forget: () => { sufMemo.st = null; } };
}
