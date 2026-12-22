// Память вариантов (1.4.0, 12.12.2026). Её просьба: «Пусть при свайпах записанное убирается, а если решу вернуться,
// то вернётся. Потому что меня это бесит».
//
// Всё, что Life и расширки через его мост (Клиника, Дом, Ангар, Арт, Зёрнышко, Мозг, Будуар, Праздники, Сила…)
// записали из ответа модели, принадлежит своему варианту ответа (свайпу). Свайпнула на другой или новый — записанное
// убрано: новый вариант пишется без него, в промпт оно не идёт. Вернулась — вернулось таким, каким было (с картинками,
// дописанным дневником, её правками в этих записях). Её руки — свои события, кнопки, настройки — не трогаю.
//
// Как. Летописец применяет пост (свои вещи + afterPost соседей) — до и после снимаю хранилища расширок в шапке чата
// и запоминаю разницу: что вариант добавил, поменял, убрал. Отложенное (дневник, СМИ, картинки — через пару секунд)
// и сделанное до Летописца, с начала генерации, — ловится по ссылке на пост (`mes`/`i`/`post`): записи этого поста,
// появившиеся, пока вариант на экране, — его. Метка варианта — `extra.lifeVx`: таверна хранит extra у каждого свайпа,
// правку текста метка переживает. Откат и возврат трёхсторонние: поле, которое с тех пор поменял кто-то ещё, не трогаю.
// Держу три последних ответа; дальше записанное остаётся как есть (как до 1.4).

let A = null;
export function initVfx(api) { A = api; }

/** Хранилища в шапке чата, которые пишут Life и модули его моста. */
export const STORES = ['life', 'klinika', 'angar', 'dom', 'artur', 'zernyshko', 'brain', 'hearth', 'hpower', 'power', 'buduar', 'shkaf', 'backstage'];
// своё у Life, что не «записанное из поста»: память Летописца (она и так по вариантам), служебное, её правки и пульты;
// деньги — у них свой учёт свайпов и сверка с Телефоном (0.71), не вмешиваюсь
const SKIP_LIFE = new Set(['chron', 'vfx', 'trace', 'led', 'pm', 'taste', 'fix', 'more', 'cuts', 'reply', 'see',
    'wallet', 'manual', 'modes', 'pult', 'camera', 'rules', 'radio',
    // 1.6: её руки — корзина, разрешённые ступени, закрытая сцена, порядки мест, ассистент, свой вид чата
    'trash', 'trust2', 'closed', 'placelaw', 'aide2', 'look',
    // 1.7: Инстинкты — её имена в чате, отметка копии, последний бросок (служебное; смены настроения — instLog — по вариантам)
    'instNames', 'instStamp', 'instRoll']);
// счётчики версий для кэшей: не откатываю (кэш поверил бы старому числу), а поднимаю после каждого переключения
const SKIP_KEY = new Set(['ver']);
const KEEP_POSTS = 3;
const MAX_VARS = 12;

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const json = (v) => JSON.stringify(v === undefined ? null : v);
const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const eq = (a, b) => json(a) === json(b);
const uid = () => Math.random().toString(36).slice(2, 10);
const warn = (what, e) => { try { console.warn(`[Life] варианты: ${what}`, e); } catch { /* */ } };

function on() { try { return !!A && A.on?.() !== false; } catch { return false; } }
function root() { try { return A?.root?.() || null; } catch { return null; } }
const chat = () => { try { return A?.chatArr?.() || []; } catch { return []; } };

// ───────────── снимок и разница ─────────────

/** Хранилища расширок из шапки чата — копией (без памяти Летописца и служебного). */
export function snap(md = root()) {
    const out = {};
    if (!isObj(md)) return out;
    for (const k of STORES) {
        const v = md[k];
        if (v === undefined) continue;
        if (k === 'life' && isObj(v)) {
            const o = {};
            for (const [kk, vv] of Object.entries(v)) if (!SKIP_LIFE.has(kk)) o[kk] = vv;
            out.life = clone(o);
        } else out[k] = clone(v);
    }
    return out;
}

/** Примета записи в списке: id, uid — или сама запись целиком. */
export function idOf(v) {
    if (!isObj(v)) return null;
    if (typeof v.id === 'string' || typeof v.id === 'number') return `#${v.id}`;
    if (typeof v.uid === 'string' || typeof v.uid === 'number') return `#u${v.uid}`;
    return null;
}
/** Запасная примета записи без id: тот же пост и тот же текст (запись могли дополнить картинкой). */
function soft(v) {
    if (!isObj(v)) return null;
    const t = v.t ?? v.text ?? v.name ?? v.title;
    if (typeof t !== 'string' || !t) return null;
    return `~${v.mes ?? v.i ?? ''}|${t}`;
}
function find(arr, v) {
    const id = idOf(v);
    if (id) return arr.findIndex(x => idOf(x) === id);
    const j = json(v);
    const k = arr.findIndex(x => json(x) === j);
    if (k >= 0) return k;
    const s = soft(v);
    return s ? arr.findIndex(x => !idOf(x) && soft(x) === s) : -1;
}

/** Шаг пути внутрь записи списка по её id: питомец, вещь — правки внутри них отдельно (момент кошки ≠ её голод). */
const seg = (id) => ({ '#': id });

/**
 * Разница двух снимков. Операции (путь — словари и записи списков по id; сами списки — листья):
 * ['a', путь, ключ, значение] добавлен ключ · ['d', путь, ключ, было] убран · ['s', путь, ключ, было, стало] поменялось
 * ['+', путь, запись, место] запись в списке появилась · ['-', путь, запись, место] пропала · ['m', путь, id, было, стало] запись с id стала не словарём
 */
export function diff(a, b, path = [], out = []) {
    if (!isObj(a) || !isObj(b)) return out;
    for (const k of Object.keys(b)) {
        if (SKIP_KEY.has(k)) continue;
        const nv = b[k];
        if (!Object.prototype.hasOwnProperty.call(a, k)) { out.push(['a', path, k, nv]); continue; }
        const ov = a[k];
        if (eq(ov, nv)) continue;
        if (isObj(ov) && isObj(nv)) diff(ov, nv, [...path, k], out);
        else if (Array.isArray(ov) && Array.isArray(nv)) diffArr(ov, nv, [...path, k], out);
        else out.push(['s', path, k, ov, nv]);
    }
    for (const k of Object.keys(a)) {
        if (SKIP_KEY.has(k) || Object.prototype.hasOwnProperty.call(b, k)) continue;
        out.push(['d', path, k, a[k]]);
    }
    return out;
}
function diffArr(a, b, path, out) {
    const used = new Array(a.length).fill(false);
    const plus = [];
    b.forEach((x, bi) => {
        const id = idOf(x);
        let k;
        if (id) k = a.findIndex((y, ai) => !used[ai] && idOf(y) === id);
        else { const j = json(x); k = a.findIndex((y, ai) => !used[ai] && !idOf(y) && json(y) === j); }
        if (k >= 0) {
            used[k] = true;
            if (id && !eq(a[k], x)) {
                if (isObj(a[k]) && isObj(x)) diff(a[k], x, [...path, seg(id)], out);
                else out.push(['m', path, id, a[k], x]);
            }
        } else plus.push(['+', path, x, bi]);
    });
    a.forEach((y, ai) => { if (!used[ai]) out.push(['-', path, y, ai]); });
    out.push(...plus);
}

function at(obj, path) {
    let o = obj;
    for (const k of path) {
        if (k && typeof k === 'object') { if (!Array.isArray(o)) return undefined; const id = k['#']; o = o.find(x => idOf(x) === id); }
        else { if (!isObj(o)) return undefined; o = o[k]; }
    }
    return o;
}

// ───────────── откат и возврат ─────────────

/** Откатить операции (с конца). Возвращает то, что реально откатилось, — с нынешними значениями, для возврата. */
export function revert(ops, md = root()) {
    const done = [];
    if (!isObj(md) || !Array.isArray(ops)) return done;
    for (let n = ops.length - 1; n >= 0; n--) {
        try { const r = undo1(md, ops[n]); if (r) done.unshift(r); } catch (e) { warn('откат', e); }
    }
    return done;
}
function undo1(md, op) {
    const [t, p] = op;
    if (t === 'a' || t === 'd' || t === 's') {
        const o = at(md, p);
        if (!isObj(o)) return null;
        const k = op[2], has = Object.prototype.hasOwnProperty.call(o, k);
        if (t === 'a') { if (!has) return null; const cur = clone(o[k]); delete o[k]; return ['a', p, k, cur]; }
        if (t === 'd') { if (has) return null; o[k] = clone(op[3]); return ['d', p, k, op[3]]; }
        if (!has || !eq(o[k], op[4])) return null;   // с тех пор поменял кто-то ещё — не моё
        const cur = clone(o[k]); o[k] = clone(op[3]); return ['s', p, k, op[3], cur];
    }
    const arr = at(md, p);
    if (!Array.isArray(arr)) return null;
    if (t === '+') { const k = find(arr, op[2]); if (k < 0) return null; const cur = clone(arr[k]); arr.splice(k, 1); return ['+', p, cur, k]; }
    if (t === '-') { if (find(arr, op[2]) >= 0) return null; arr.splice(Math.min(op[3], arr.length), 0, clone(op[2])); return ['-', p, op[2], op[3]]; }
    if (t === 'm') {
        const k = arr.findIndex(x => idOf(x) === op[2]);
        if (k < 0 || !eq(arr[k], op[4])) return null;
        const cur = clone(arr[k]); arr[k] = clone(op[3]); return ['m', p, op[2], op[3], cur];
    }
    return null;
}

/** Вернуть откатанное (по порядку). Возвращает то, что реально вернулось, — его потом и откатывать. */
export function reapply(ops, md = root()) {
    const done = [];
    if (!isObj(md) || !Array.isArray(ops)) return done;
    for (const op of ops) { try { if (redo1(md, op)) done.push(op); } catch (e) { warn('возврат', e); } }
    return done;
}
function redo1(md, op) {
    const [t, p] = op;
    if (t === 'a' || t === 'd' || t === 's') {
        const o = at(md, p);
        if (!isObj(o)) return false;
        const k = op[2], has = Object.prototype.hasOwnProperty.call(o, k);
        if (t === 'a') { if (has) return false; o[k] = clone(op[3]); return true; }
        if (t === 'd') { if (!has || !eq(o[k], op[3])) return false; delete o[k]; return true; }
        if (!has || !eq(o[k], op[3])) return false;
        o[k] = clone(op[4]); return true;
    }
    const arr = at(md, p);
    if (!Array.isArray(arr)) return false;
    if (t === '+') { if (find(arr, op[2]) >= 0) return false; arr.splice(Math.min(op[3], arr.length), 0, clone(op[2])); return true; }
    if (t === '-') { const k = find(arr, op[2]); if (k < 0) return false; arr.splice(k, 1); return true; }
    if (t === 'm') {
        const k = arr.findIndex(x => idOf(x) === op[2]);
        if (k < 0 || !eq(arr[k], op[3])) return false;
        arr[k] = clone(op[4]); return true;
    }
    return false;
}

/**
 * Записанное варианта, пока он на экране: сами данные и так в хранилищах — держу только приметы (ключ, id),
 * чтобы шапка чата не пухла. Записи без id — целиком (по ним и ищу). Убранное и старые значения — целиком.
 */
export function compact(ops) {
    return (ops || []).map(o => {
        if (o[0] === 'a') return ['a', o[1], o[2], null];
        if (o[0] === '+') { const id = idOf(o[2]); if (!id) return o; return ['+', o[1], typeof o[2].id === 'string' || typeof o[2].id === 'number' ? { id: o[2].id } : { uid: o[2].uid }, o[3]]; }
        return o;
    });
}

/** Запись ссылается на пост i. */
const refs = (v, i) => isObj(v) && (v.mes === i || v.i === i || v.post === i);

/**
 * Из разницы — только то, что относится к посту i: новые записи со ссылкой на него и правки внутри таких записей.
 * Внутри того, что вариант уже добавил (base), не беру — при откате оно уйдёт целиком, с нынешним видом.
 */
export function related(ops, now, i, base = []) {
    const under = new Set();
    for (const o of base) {
        if (o[0] === 'a') under.add(json([...o[1], o[2]]));
        else if (o[0] === '+' && idOf(o[2])) under.add(json([...o[1], seg(idOf(o[2]))]));
    }
    const inside = (p) => { for (let n = 1; n <= p.length; n++) if (under.has(json(p.slice(0, n)))) return true; return false; };
    return ops.filter(o => {
        const full = o[0] === 'a' || o[0] === 'd' || o[0] === 's' ? [...o[1], o[2]] : o[0] === 'm' ? [...o[1], seg(o[2])] : o[1];
        if (inside(full)) return false;
        if (o[0] === 'a') return refs(o[3], i);
        if (o[0] === '+') return refs(o[2], i);
        if (o[0] === 'm') return refs(o[4], i);
        if (o[0] === 's') return refs(at(now, o[1]), i);
        return false;   // что пропало потом — не вариант убрал
    });
}

// ───────────── варианты постов ─────────────

let open = null;            // окно Летописца: { i, tok, sw, S0, pre, m }
let mem = {};               // показанный вариант: { i, tok, S1 } — для отложенного (пока страница не перезагружена)
const births = new Map();   // пост → снимок с начала его генерации

function store() {
    const cm = A.chatMeta();
    if (!isObj(cm.vfx) || cm.vfx.v !== 1) cm.vfx = { v: 1, posts: [] };
    if (!Array.isArray(cm.vfx.posts)) cm.vfx.posts = [];
    return cm.vfx;
}
const tokOf = (m) => (isObj(m?.extra) && typeof m.extra.lifeVx === 'string' ? m.extra.lifeVx : '');
function toksOf(m) {
    const s = new Set();
    const t = tokOf(m);
    if (t) s.add(t);
    for (const si of Array.isArray(m?.swipe_info) ? m.swipe_info : []) if (isObj(si?.extra) && typeof si.extra.lifeVx === 'string') s.add(si.extra.lifeVx);
    return s;
}
function setTok(m, tok) {
    if (!isObj(m.extra)) m.extra = {};
    m.extra.lifeVx = tok;
    const si = Array.isArray(m.swipe_info) ? m.swipe_info[m.swipe_id ?? 0] : null;
    if (isObj(si)) { if (!isObj(si.extra)) si.extra = {}; si.extra.lifeVx = tok; }
}
/** Новый свайп ещё пишется: текста у него нет, extra — от прошлого варианта. */
const freshOf = (m) => Array.isArray(m?.swipes) && typeof m.swipes[m.swipe_id ?? 0] !== 'string';
function entry(i) {
    const m = chat()[i];
    if (!m) return null;
    const have = toksOf(m);
    return store().posts.find(p => p.i === i && Object.keys(p.vars).some(t => have.has(t))) || null;
}
/** То, что вариант записал, вместе с отложенным (пока он на экране). */
function withTail(i, tok, ops) {
    if (mem.tok !== tok || mem.i !== i || !mem.S1) return ops;
    try { const now = snap(); return ops.concat(related(diff(mem.S1, now), now, i, ops)); } catch (e) { warn('отложенное', e); return ops; }
}
function putAway(P, keep) {
    const V = P.cur ? P.vars[P.cur] : null;
    if (V?.on) {
        const back = revert(withTail(P.i, P.cur, V.ops));
        if (keep) { V.ops = back; V.on = false; } else delete P.vars[P.cur];
    }
    if (mem.tok === P.cur) mem = {};
    P.cur = null;
    return !!V;
}
function trim() {
    const st = store();
    st.posts.sort((a, b) => a.i - b.i);
    while (st.posts.length > KEEP_POSTS) st.posts.shift();   // старшие — как есть, записанное остаётся
    for (const P of st.posts) {
        const ks = Object.keys(P.vars).filter(t => t !== P.cur).sort((a, b) => (P.vars[a].at || 0) - (P.vars[b].at || 0));
        while (ks.length > MAX_VARS - 1) delete P.vars[ks.shift()];
    }
}
function done() {
    try { const md = root(); for (const k of STORES) { const s = md?.[k]; if (isObj(s) && typeof s.ver === 'number') s.ver++; } } catch { /* */ }
    try { A.changed?.(); } catch (e) { warn('перерисовка', e); }
    try { A.saveMeta?.(); } catch { /* */ }
}
/** Привести записанное поста к показанному варианту. */
function switchTo(i, P) {
    const m = chat()[i];
    if (!m || !P) return false;
    const fresh = freshOf(m);
    if (fresh && isObj(m.extra) && m.extra.lifeVx) delete m.extra.lifeVx;
    const t = fresh ? '' : tokOf(m);
    const want = t && P.vars[t] ? t : null;
    if (P.cur === want) return false;
    putAway(P, true);
    if (want) {
        const V = P.vars[want];
        if (!V.on) { V.ops = compact(reapply(V.ops)); V.on = true; }
        P.cur = want;
        mem = { i, tok: want, S1: snap() };
    }
    return true;
}

/** Отложенное показанного варианта — в его записанное (вкладку могут закрыть: айфон выгружает фоновые). */
export function vfxFold() {
    if (!on() || !mem.S1) return false;
    try {
        const P = entry(mem.i);
        const V = P && P.cur === mem.tok ? P.vars[mem.tok] : null;
        if (!V?.on) { mem = {}; return false; }
        const now = snap();
        const add = related(diff(mem.S1, now), now, mem.i, V.ops);
        mem.S1 = now;
        if (!add.length) return false;
        V.ops = V.ops.concat(compact(add));
        A.saveMeta?.();
        return true;
    } catch (e) { warn('отложенное', e); return false; }
}

/** Таверна начала генерацию: свайп — сперва убрать записанное прошлым вариантом; снимок — для того, что запишется до Летописца. */
export function vfxGenStart(type) {
    if (!on() || type === 'quiet' || type === 'impersonate') return;
    vfxFold();
    try {
        const c = chat();
        let i = c.length;
        if (type === 'swipe' || type === 'continue') i = c.length - 1;
        else if (type === 'regenerate' && c.length && !c[c.length - 1]?.is_user) i = c.length - 1;
        if (type === 'swipe') { const P = entry(i); if (P && switchTo(i, P)) done(); }
        births.set(i, snap());
        for (const k of [...births.keys()]) if (k < i - 3) births.delete(k);
    } catch (e) { warn('начало генерации', e); }
}

/** Летописец сейчас применит пост i: убрать то, что стоит у этого поста от другого (или этого же) варианта, снять «до». */
export function vfxBegin(i) {
    if (!on()) return null;
    try {
        const m = chat()[i];
        if (!m || m.is_user) return null;
        let P = entry(i);
        let tok = tokOf(m);
        const sw = m.swipe_id ?? 0;
        if (tok && (!P || !P.vars[tok] || P.vars[tok].sw !== sw)) tok = '';   // метка от прошлого варианта или чужая
        let reverted = false;
        if (P?.cur) reverted = putAway(P, P.cur !== tok);   // тот же вариант — Летописец перечитывает: записанное заново
        if (!tok) tok = `v${uid()}`;
        setTok(m, tok);
        const S0 = snap();
        let pre = [];
        const B = births.get(i);
        if (B && !reverted) { try { pre = related(diff(B, S0), S0, i); } catch (e) { warn('до Летописца', e); } }
        births.delete(i);
        open = { i, tok, sw, S0, pre, m };
        return open;
    } catch (e) { warn('начало', e); return null; }
}

/** Летописец применил пост: запомнить, что записал этот вариант. */
export function vfxEnd(h) {
    if (!h || open !== h) return;
    open = null;
    try {
        const S1 = snap();
        const ops = h.pre.concat(diff(h.S0, S1));
        const st = store();
        let P = entry(h.i);
        if (!P) { P = { i: h.i, cur: null, vars: {} }; st.posts.push(P); }
        P.vars[h.tok] = { sw: h.sw, on: true, ops: compact(ops), at: Date.now() };
        P.cur = h.tok;
        mem = { i: h.i, tok: h.tok, S1 };
        trim();
        // свайпнули, пока Летописец применял, — сразу к показанному
        const m = chat()[h.i];
        if ((m !== h.m || tokOf(m) !== h.tok) && switchTo(h.i, P)) done();
        else try { A.saveMeta?.(); } catch { /* */ }
    } catch (e) { warn('конец', e); }
}

/** Свайп: записанное — у своего варианта. */
export function vfxSwiped(id) {
    if (!on()) return false;
    try {
        const i = Number(id);
        if (!Number.isFinite(i)) return false;
        const P = entry(i);
        if (!P) return store().posts.length ? vfxResync() : false;
        const ch = switchTo(i, P);
        if (ch) done();
        return ch;
    } catch (e) { warn('свайп', e); return false; }
}

/** Посты удалили или сдвинули, свайп удалили, чат открыли: номера — заново, записанное удалённым — убрать. */
export function vfxResync() {
    if (!on()) return false;
    try {
        const st = store();
        const c = chat();
        let changed = false;
        for (const P of [...st.posts]) {
            const toks = Object.keys(P.vars);
            const has = (m) => { const s = toksOf(m); return toks.some(t => s.has(t)); };
            let idx = c[P.i] && has(c[P.i]) ? P.i : -1;
            if (idx < 0) for (let k = c.length - 1; k >= Math.max(0, c.length - 40); k--) if (has(c[k])) { idx = k; break; }
            if (idx < 0) {   // пост удалили — записанное им уходит
                if (putAway(P, false)) changed = true;
                st.posts.splice(st.posts.indexOf(P), 1);
                changed = true;
                continue;
            }
            if (idx !== P.i) { P.i = idx; changed = true; }
            const live = toksOf(c[idx]);
            for (const t of toks) {
                if (live.has(t)) continue;   // свайп удалили
                if (P.cur === t) putAway(P, false);
                delete P.vars[t];
                changed = true;
            }
            if (switchTo(idx, P)) changed = true;
        }
        if (changed) { trim(); done(); }
        return changed;
    } catch (e) { warn('сверка', e); return false; }
}

/** Сменили чат — то, что держится в памяти страницы, от прошлого чата. */
export function vfxChat() { open = null; mem = {}; births.clear(); }

/** Для теста и «Что нового»: сколько вариантов помнится. */
export function vfxInfo() {
    try { return store().posts.map(P => ({ i: P.i, cur: P.cur, vars: Object.keys(P.vars).length })); } catch { return []; }
}
