// Свежесть. Раз в N постов дешёвая модель читает последние посты и выписывает затёртое: словесные тики,
// жесты и мимику, метафоры, ремарки, обращения, повторяющиеся детали — по персонажам и отдельно у рассказчика.
// Модель получает «не повторять» (а фирменное, но слишком частое — «реже»). Список сам обновляется:
// что снова нашлось — крепнет, что пропало — через пару проверок уходит. Руками: снять (больше не ловить) и добавить своё.

// 0.82: «затёрто» считается по тексту, а не на глаз модели. Если стоит anti-slop — берутся его числа (C-value, скрытые им
// обороты не берутся); нет — свой счётчик Life: повторяющиеся обороты 3–6 слов по основам (русские окончания), в
// разных постах, имена — барьер. Счёт уходит дешёвой модели как опора («это посчитано кодом — разнеси по персонажам»),
// а самое частое и не затихшее — сразу в «не повторять». В окне — «По счёту»: ×N, в каких постах, «затих».

import { wholePost } from './reply.js';
import { innerProse } from './nutro.js';
let A = null;
export function initFresh(api) { A = api; }

const esc = (v) => A.esc(v);
const PROSE = '__prose';

function cfg() {
    const s = A.settings();
    if (!s.fresh || typeof s.fresh !== 'object') s.fresh = {};
    const c = s.fresh;
    if (c.on === undefined) c.on = true;
    if (!Number.isFinite(c.every)) c.every = 10;
    return c;
}
export const freshOn = () => cfg().on !== false;

function M() {
    const cm = A.chatMeta();
    if (!cm.fresh || typeof cm.fresh !== 'object') cm.fresh = {};
    const f = cm.fresh;
    if (!f.list || typeof f.list !== 'object') f.list = {};   // имя | __prose → [{ t, less, n, miss, own }]
    if (!Array.isArray(f.ban)) f.ban = [];                  // снятые руками — больше не ловить
    if (!Number.isFinite(f.last)) f.last = -1;              // индекс поста, по который проверено
    return f;
}

const same = (a, b) => A.norm(a).replace(/[«»"'.,!?…—-]/g, '').trim() === A.norm(b).replace(/[«»"'.,!?…—-]/g, '').trim();

// ───────────── счёт по тексту (без модели) ─────────────

const STOP = new Set('и в во не что он на я с со как а то все всё она так его но да ты к у же вы за бы по только ее её мне было вот от меня еще ещё нет о об из ему теперь когда даже ну вдруг ли если уже или ни быть был него до вас нибудь опять уж вам ведь там потом себя ничего ей может они тут где есть надо ней для мы тебя их чем была сам чтоб без будто чего раз тоже себе под будет ж тогда кто этот того потому этого какой совсем ним здесь этом один почти мой тем чтобы нее сейчас были куда зачем всех никогда можно при наконец два другой хоть после над больше тот через эти нас про всего них какая много разве три эту моя впрочем хорошо свою этой перед иногда лучше чуть том нельзя такой им более всегда конечно всю между это свой своё своей свои своих её им ему ими the a an and of to in is it'.split(' '));
const ENDS = ['иями', 'ями', 'ами', 'ого', 'его', 'ому', 'ему', 'ыми', 'ими', 'ией', 'ией', 'иях', 'ах', 'ях', 'ов', 'ев', 'ей', 'ой', 'ий', 'ый', 'ая', 'яя', 'ое', 'ее', 'ые', 'ие', 'ом', 'ем', 'ам', 'ям', 'ую', 'юю', 'ешь', 'ете', 'ет', 'ут', 'ют', 'ит', 'ат', 'ят', 'ала', 'ило', 'али', 'или', 'ала', 'ял', 'ал', 'ил', 'ыл', 'ла', 'ло', 'ли', 'лся', 'лась', 'лось', 'лись', 'ся', 'сь', 'ть', 'а', 'я', 'о', 'е', 'ы', 'и', 'у', 'ю', 'ь', 'й'];
/** Основа слова: снять окончание, основа — не короче трёх букв. */
export function stemRu(w) {
    let x = String(w || '').toLowerCase().replace(/ё/g, 'е');
    if (x.length <= 3 || !/[а-я]/.test(x)) return x;
    for (let pass = 0; pass < 2; pass++) {
        const e = ENDS.find(end => x.endsWith(end) && x.length - end.length >= 3);
        if (!e) break;
        x = x.slice(0, -e.length);
    }
    return x;
}

/**
 * Повторяющиеся обороты: posts — [{ i, text }], names — имена (барьер). → [{ t, n, posts, first, last, at: [номера] }].
 * Не через границу фразы и не через имя; 3–6 слов, в них хотя бы два не служебных; трижды и в двух постах.
 * Кусок длинного оборота с тем же счётом выбрасывается — остаётся оборот целиком.
 */
export function countWorn(posts, names = [], o = {}) {
    const c = wornCounter(names);
    for (const p of posts) c.add(p);
    return c.done(o);
}
/** Тот же счёт по одному посту: сорок ответов по 20 000 знаков — это почти секунда, и считать их можно кусками между делом. */
function wornCounter(names = []) {
    const nameSet = new Set(names.flatMap(n => String(n || '').toLowerCase().replace(/ё/g, 'е').split(/[\s.-]+/)).filter(x => x.length > 1).map(stemRu));
    const grams = new Map();   // ключ основ → { n, posts, first, last, run, k, len — откуда взять сам оборот, at: посты, own: последний пост }
    const known = new Map();   // слово → { w, st, stop, full }: одни и те же слова идут сотнями
    const wordOf = (w) => { let x = known.get(w); if (!x) { const st = stemRu(w), stop = STOP.has(w.toLowerCase()); known.set(w, x = { w, st, stop, full: !stop && st.length > 2 }); } return x; };
    const add = (p) => {
        const segs = String(p.text || '').replace(/ё/g, 'е').split(/[.!?…;:()«»"“”„\n]+|\s[—–-]\s/);
        for (const seg of segs) {
            const words = seg.match(/[A-Za-zА-Яа-я][A-Za-zА-Яа-я-]*/g) || [];
            // имена — барьер: оборот не перешагивает через имя
            const runs = [[]];
            for (const w of words) { const x = wordOf(w); if (nameSet.has(x.st)) runs.push([]); else runs[runs.length - 1].push(x); }
            for (const run of runs) {
                // 1.17.3: ключ и счёт значимых слов наращиваются по слову, а не собираются заново на каждую длину; порядок обхода прежний
                const keys = new Array(run.length), full = new Array(run.length);
                for (let len = 1; len <= 6; len++) {
                    for (let k = 0; k + len <= run.length; k++) {
                        const tail = run[k + len - 1];
                        keys[k] = len === 1 ? tail.st : `${keys[k]} ${tail.st}`;
                        full[k] = (len === 1 ? 0 : full[k]) + (tail.full ? 1 : 0);
                        if (len < 3 || full[k] < 2 || tail.stop) continue;
                        const key = keys[k];
                        const g = grams.get(key);
                        // большинство оборотов встречается один раз: для них не заводим ни списков, ни готового текста
                        if (!g) { grams.set(key, { n: 1, posts: 1, first: p.i, last: p.i, run, k, len, at: null, own: p }); continue; }
                        g.n++;
                        if (g.own === p) continue;
                        (g.at ||= [g.last]).push(p.i);
                        g.own = p; g.posts++;
                        if (p.i > g.last) g.last = p.i;
                        if (p.i < g.first) g.first = p.i;
                    }
                }
            }
        }
    };
    const done = ({ min = 3, top = 30 } = {}) => {
        const cand = [...grams.entries()].filter(([, g]) => g.n >= min && g.posts >= 2);
        // кусок длинного оборота — вон, если длинный встречается почти так же часто
        // 1.9: у каждого длинного — счёт его кускам, а не сравнение всех со всеми (на 40 постах по 20 000 знаков — секунда на заметку)
        const longer = new Map();
        for (const [k2, g2] of cand) {
            const w = k2.split(' ');
            for (let len = 3; len < w.length; len++) for (let k = 0; k + len <= w.length; k++) { const sub = w.slice(k, k + len).join(' '); if ((longer.get(sub) || 0) < g2.n) longer.set(sub, g2.n); }
        }
        const keep = cand.filter(([k, g]) => !((longer.get(k) || 0) >= g.n * 0.8));
        return keep.map(([key, g]) => ({ key, t: g.run.slice(g.k, g.k + g.len).map(x => x.w).join(' ').toLowerCase(), n: g.n, posts: g.posts, first: g.first, last: g.last, at: g.at }))
            .sort((a, b) => b.n * (1 + a.t.split(' ').length / 6) - a.n * (1 + b.t.split(' ').length / 6) || b.n - a.n).slice(0, top);
    };
    return { add, done };
}

/** Затих: тишина после последнего раза вдвое длиннее его обычного шага (как у anti-slop). */
export function cooled(x, nowIdx) {
    if (!x || (x.n || 0) < 3 || !Number.isFinite(x.first) || !Number.isFinite(x.last)) return false;
    const step = (x.last - x.first) / Math.max(1, x.n - 1);
    return nowIdx - x.last > Math.max(6, step * 2);
}

let wornCache = null;   // { sig, chat, list, src }
let wornT = 0, wornRun = 0, wornGoing = '';

/** Что считать: последние 40 ответов и имена — через них оборот не перешагивает. */
function wornInput() {
    const chat = A.chatArr(), posts = [];
    for (let i = chat.length - 1; i >= 0 && posts.length < 40; i--) { const m = chat[i]; if (m && !m.is_user && !m.is_system) posts.push({ i, text: innerProse(m.mes) }); }   // 1.11: проза без шапки: «°C мокрый снег» из плашки — не затёртый оборот
    posts.reverse();
    let names = [];
    try { names = [...A.groupMembers(), A.ctx().name1, A.ctx().name2].filter(Boolean); } catch { /* */ }
    return { posts, names };
}
/** Пересчёт между делом: по посту за раз, страница не замирает. Открыла другой чат или начался новый счёт — бросаем. */
async function recount(sig) {
    if (wornCache?.sig === sig || wornGoing === sig) return;   // уже посчитано или считается
    wornGoing = sig;
    try { await recountSlices(sig); } finally { if (wornGoing === sig) wornGoing = ''; }
}
async function recountSlices(sig) {
    const run = ++wornRun, id = A.ctx().getCurrentChatId?.(), first = wornCache?.chat !== id;
    const { posts, names } = wornInput(), c = wornCounter(names);
    let t = performance.now();
    for (const p of posts) {
        c.add(p);
        if (performance.now() - t < 20) continue;
        await new Promise(r => setTimeout(r, 12));
        if (run !== wornRun || A.ctx().getCurrentChatId?.() !== id) return;
        t = performance.now();
    }
    wornCache = { sig, chat: id, list: c.done(), src: 'Life' };
    if (first) A.updatePrompt?.();
}

/** Затёртое по счёту: anti-slop, если стоит и посчитал этот чат; иначе свой счётчик по последним 40 ответам. */
export function wornNow(need = false) {
    if (!A?.hasChat?.()) return { list: [], src: '' };
    const chat = A.chatArr();
    // считаются только ответы: её новый пост ничего в счёте не меняет — и пересчитывать из-за него сорок ответов незачем (1.9)
    let li = chat.length - 1;
    while (li >= 0 && (!chat[li] || chat[li].is_user || chat[li].is_system)) li--;
    const sig = `${A.ctx().getCurrentChatId?.() || ''}:${li}:${String(chat[li]?.mes || '').length}:${A.hash(String(chat[li]?.mes || '').slice(-400))}`;
    const as = globalThis.antislop;
    const r = as?.state?.result;
    if (r && Array.isArray(r.top) && as.state.hasChat !== false) {
        const ign = new Set((as.settings?.ignored || []).map(e => e?.key));
        const key = (it) => (Array.isArray(it?.stems) && it.stems.length ? it.stems.join(' ') : String(it?.text || '').trim().toLowerCase());
        const list = r.top.filter(it => it?.text && !ign.has(key(it))).slice(0, 30).map(it => ({ t: String(it.text).trim(), n: Number(it.count) || 0, first: it.firstMessage, last: it.lastMessage, cv: it.cvalue }));
        return { list, src: 'anti-slop', index: Number.isFinite(r.index) ? r.index : null };
    }
    if (wornCache?.sig === sig) return wornCache;
    // 1.9: заметка перед ответом счёта не ждёт: прежний отстал на один пост — досчитаю в паузе; счёта ещё не было — появится через
    // пару секунд. Ждут только те, кому он нужен прямо сейчас (need): панель «Свежесть» и проверка моделью.
    const mine = wornCache && wornCache.chat === A.ctx().getCurrentChatId?.();
    if (mine || !need) {
        clearTimeout(wornT);
        wornT = setTimeout(() => { recount(sig).catch(e => console.warn('[Life] свежесть: счёт', e)); }, 2500);
        return mine ? wornCache : { list: [], src: '' };
    }
    wornRun++;
    const { posts, names } = wornInput();
    let list = [];
    try { list = countWorn(posts, names); } catch (e) { console.warn('[Life] свежесть: счёт', e); }
    wornCache = { sig, chat: A.ctx().getCurrentChatId?.(), list, src: 'Life' };
    return wornCache;
}

// ───────────── проверка ─────────────

const SYSTEM = `Ты редактор длинной русской литературной ролевой. Найди ЗАТЁРТОЕ — то, что кочует из поста в пост и уже режет глаз:
словесные тики и обороты, жесты и мимика (хмыкнул, уголок губ дёрнулся, провёл рукой по волосам), метафоры и сравнения, ремарки к репликам, обращения, конструкции фраз, повторяющиеся детали обстановки, запахи и звуки.
Отдельно по каждому персонажу (его реплики и описания его действий) и отдельно — проза рассказчика.
Только то, что встречается в 3+ постах или явно навязчиво; 3–8 пунктов на персонажа, каждый 1–6 слов, как это звучит в тексте.
Фирменное словечко или манера персонажа, которые должны остаться, но звучат слишком часто, — пометь "less": true (их не убирать, а реже). Имена, служебные слова и нормальную лексику не выписывай.
Ответь только JSON: {"chars":{"Имя":[{"t":"…","less":false}]},"prose":[{"t":"…","less":false}]}`;

let running = false;

export async function runFresh({ force = false } = {}) {
    if (running || !A.hasChat() || !freshOn()) return 0;
    const chat = A.chatArr();
    const f = M();
    const ai = [];
    for (let i = chat.length - 1; i >= 0 && ai.length < 14; i--) if (chat[i] && !chat[i].is_user && !chat[i].is_system) ai.push(i);
    if (ai.length < 4) return 0;
    const newer = ai.filter(i => i > f.last).length;
    if (!force && newer < (Number(cfg().every) || 10)) return 0;
    running = true;
    const cm = A.chatMeta();
    try {
        await A.genIdle?.();
        const posts = ai.reverse().map(i => `### ${chat[i].name || ''} (#${i})\n${wholePost(innerProse(chat[i].mes), 6000)}`).join('\n\n');
        const have = Object.entries(f.list).map(([k, v]) => `${k === PROSE ? 'проза' : k}: ${v.map(x => x.t).join('; ')}`).join('\n');
        const w = wornNow(true);
        const lastI = chat.length - 1;
        const counted = w.list.filter(x => !cooled(x, lastI) && !f.ban.some(b => same(b, x.t))).slice(0, 20);
        const cnt = counted.length ? `Посчитано по тексту (${w.src === 'anti-slop' ? 'anti-slop' : 'кодом'}, без модели) — эти обороты правда повторяются: ${counted.map(x => `«${x.t}» ×${x.n}${Number.isFinite(x.first) ? ` (#${x.first}–#${x.last})` : ''}`).join('; ')}.\nРазнеси их по персонажам и прозе в своём ответе; что из этого нормальная речь, имя или нужная деталь, а не затёртость, — пропусти.\n\n` : '';
        const input = `${cnt}${have ? `Уже в списке (проверь, держится ли):\n${have}\n\n` : ''}${f.ban.length ? `Не выписывать (снято игроком): ${f.ban.slice(-40).join('; ')}\n\n` : ''}Последние посты:\n\n${posts}`;
        const out = await A.askModel([{ role: 'system', content: SYSTEM }, { role: 'user', content: input }], 1500);
        const j = A.extractJson(out);
        if (!j || A.chatMeta() !== cm) return 0;
        const found = {};
        for (const [name, arr] of Object.entries(j.chars || {})) if (Array.isArray(arr)) found[A.canonName(name)] = arr;
        if (Array.isArray(j.prose)) found[PROSE] = j.prose;
        let n = 0;
        const keys = new Set([...Object.keys(f.list), ...Object.keys(found)]);
        for (const k of keys) {
            const cur = f.list[k] || [];
            const fresh = (found[k] || []).map(x => (typeof x === 'string' ? { t: x } : x)).map(x => ({ t: String(x?.t || '').trim().slice(0, 60), less: !!x?.less })).filter(x => x.t && !f.ban.some(b => same(b, x.t)));
            const next = [];
            for (const it of cur) {
                const hit = fresh.find(x => same(x.t, it.t));
                if (it.own) next.push(it);
                else if (hit) next.push({ ...it, n: (it.n || 1) + 1, miss: 0, less: hit.less || it.less });
                else if ((it.miss || 0) < 1) next.push({ ...it, miss: (it.miss || 0) + 1 });
            }
            for (const x of fresh) if (!next.some(it => same(it.t, x.t))) { next.push({ t: x.t, less: x.less, n: 1, miss: 0 }); n++; }
            if (next.length) f.list[k] = next.slice(-14); else delete f.list[k];
        }
        f.last = chat.length - 1;
        f.at = Date.now();
        A.saveMeta();
        A.updatePrompt();
        return n;
    } finally { running = false; }
}

export function freshAfterPost() {
    if (!freshOn()) return;
    setTimeout(() => { runFresh().catch(e => console.warn('[Life] свежесть', e)); }, 4000);
}

// ───────────── заметка ─────────────

function lineFor(arr) {
    const ban = arr.filter(x => !x.less).sort((a, b) => (b.n || 1) - (a.n || 1)).slice(0, 10).map(x => x.t);
    const less = arr.filter(x => x.less).slice(0, 4).map(x => x.t);
    return [ban.join('; '), less.length ? `реже: ${less.join('; ')}` : ''].filter(Boolean).join('; ');
}

export function freshPrompt(type) {
    if (!A?.hasChat?.() || !freshOn() || type === 'quiet' || type === 'impersonate') return '';
    const f = M();
    const here = (A.worldState().scene?.characters_present || []).map(A.canonName);
    const parts = [];
    for (const [k, arr] of Object.entries(f.list)) {
        if (k === PROSE || !arr.length) continue;
        if (A.sameName(k, A.ctx().name1)) continue;
        if (here.length && !here.some(h => A.sameName(h, k))) continue;
        const l = lineFor(arr);
        if (l) parts.push(`${A.shortName(k)} — ${l}`);
    }
    const pr = f.list[PROSE]?.length ? lineFor(f.list[PROSE]) : '';
    if (pr) parts.push(`проза — ${pr}`);
    // 0.82: по счёту — самое частое и не затихшее, чего ещё нет в списке
    try {
        const w = wornNow();
        const lastI = A.chatArr().length - 1;
        const have = Object.values(f.list).flat().map(x => x.t);
        const hot = w.list.filter(x => x.n >= 4 && !cooled(x, lastI) && !f.ban.some(b => same(b, x.t)) && !have.some(h => same(h, x.t) || A.norm(h).includes(A.norm(x.t)))).slice(0, 6);
        if (hot.length) parts.push(`по счёту в тексте — ${hot.map(x => `«${x.t}» ×${x.n}`).join('; ')}`);
    } catch (e) { console.warn('[Life] свежесть: счёт', e); }
    if (!parts.length) return '';
    return `[Свежесть — это в истории уже затёрто: не используй ни дословно, ни пересказом, найди новое (а «реже» — можно, но редко): ${parts.join('. ')}.]`;
}

// ───────────── вид ─────────────

export function freshHtml() {
    if (!A?.hasChat?.()) return '';
    const f = M();
    const c = cfg();
    const rows = Object.entries(f.list).sort(([a], [b]) => (a === PROSE) - (b === PROSE));
    const chip = (k, x, n) => `<span class="lf-fr-chip${x.less ? ' less' : ''}${x.own ? ' own' : ''}" title="${x.n > 1 ? `ловилось ${x.n} раза` : ''}">${x.less ? '↓ ' : ''}${esc(x.t)}${x.n > 2 ? ` <i>×${x.n}</i>` : ''}<button data-act="fr-del" data-k="${esc(k)}" data-n="${n}">${A.icon('x')}</button></span>`;
    return `${A.sec('Свежесть', f.at ? `проверено на #${f.last}` : 'ещё не проверяла')}
    <div class="lf-fresh">
        ${rows.length ? rows.map(([k, arr]) => `<div class="lf-fr-row"><b>${k === PROSE ? 'Рассказчик' : esc(A.shortName(k))}</b><div class="lf-fr-chips">${arr.map((x, n) => chip(k, x, n)).join('')}<button class="lf-fr-add" data-act="fr-add" data-k="${esc(k)}">${A.icon('plus')}</button></div></div>`).join('')
            : '<div class="lf-empty small">Затёртого пока не нашлось — проверка идёт сама раз в несколько постов.</div>'}
    </div>
    ${wornHtml()}
    <div class="lf-actions">
        <button class="lf-btn" data-act="fr-run">${A.icon('refresh')} Проверить сейчас</button>
        <button class="lf-btn" data-act="fr-add" data-k="">${A.icon('plus')} Своё</button>
    </div>
    <div class="lf-field"><label>Проверять каждые</label><div class="lf-seg">${[[0, 'Выкл'], [6, '6'], [10, '10'], [16, '16']].map(([v, l]) => `<button class="${(c.on === false ? 0 : c.every) === v ? 'on' : ''}" data-act="fr-every" data-v="${v}">${l}</button>`).join('')}</div></div>
    <div class="lf-hint">Модель получает «не повторять» по тем, кто в сцене, и по прозе; «↓» — фирменное, но слишком частое: реже, а не никогда. ✕ — снять и больше не ловить.</div>`;
}

function wornHtml() {
    const w = wornNow(true);
    const f = M();
    const lastI = A.chatArr().length - 1;
    const list = w.list.filter(x => !f.ban.some(b => same(b, x.t))).slice(0, 18);
    if (!list.length) return `<div class="lf-hint">По счёту повторов пока нет${w.src === 'anti-slop' ? ' (anti-slop: нажми «Проанализировать чат» у него в расширениях)' : ''}.</div>`;
    return `<div class="lf-pu-sub">По счёту в тексте · ${w.src === 'anti-slop' ? `anti-slop${w.index != null ? ` · индекс ${Math.round(w.index)}` : ''}` : 'Life, последние 40 ответов'}</div>
    <div class="lf-worn">${list.map(x => { const cool = cooled(x, lastI); return `<div class="lf-worn-r${cool ? ' cool' : ''}"><span>«${esc(x.t)}»</span><b>×${x.n}</b><small>${Number.isFinite(x.first) ? `#${x.first}–<button class="lf-link" data-act="jump" data-mes="${x.last}">#${x.last}</button>` : ''}${cool ? ' · затих' : ''}</small><button data-act="fr-worn-x" data-t="${esc(x.t)}" title="не считать затёртым">${A.icon('x')}</button></div>`; }).join('')}</div>
    <div class="lf-hint">Посчитано без модели: ${w.src === 'anti-slop' ? 'числа anti-slop (скрытое там сюда не попадает)' : 'обороты 3–6 слов в разных постах'}. Частое и не затихшее уходит модели в «не повторять» сразу; при проверке модель разносит их по персонажам. ✕ — не считать.</div>`;
}

export async function freshClick(act, el) {
    if (!act.startsWith('fr-')) return false;
    const f = M();
    const done = () => { A.saveMeta(); A.updatePrompt(); A.render(); return true; };
    switch (act) {
        case 'fr-worn-x': { const t = String(el.dataset.t || '').trim(); if (t && !f.ban.some(b => same(b, t))) f.ban.push(t); return done(); }
        case 'fr-run': await A.withBusy(el, async () => { const n = await runFresh({ force: true }); A.toast('success', n ? `Нового затёртого: ${n}` : 'Нового не нашлось', '✦ Свежесть', { timeOut: 2200 }); }, 'Читаю…'); A.render(); return true;
        case 'fr-every': { const v = Number(el.dataset.v); cfg().on = v > 0; if (v > 0) cfg().every = v; A.saveSettings(); A.updatePrompt(); A.render(); return true; }
        case 'fr-del': {
            const arr = f.list[el.dataset.k];
            const x = arr?.[Number(el.dataset.n)];
            if (!x) return true;
            arr.splice(Number(el.dataset.n), 1);
            if (!x.own && !f.ban.some(b => same(b, x.t))) f.ban.push(x.t);
            if (!arr.length) delete f.list[el.dataset.k];
            return done();
        }
        case 'fr-add': {
            const names = [PROSE, ...A.groupMembers().map(A.canonName)];
            A.openSheet(`${A.icon('sparkles')} Своё затёртое`, `
                <div class="lf-field"><label>Чьё</label><select data-in="fr-k">${names.map(n => `<option value="${esc(n)}"${n === el.dataset.k ? ' selected' : ''}>${n === PROSE ? 'Рассказчик (проза)' : esc(n)}</option>`).join('')}</select></div>
                <div class="lf-field"><label>Что (через ;)</label><input type="text" data-in="fr-t" placeholder="уголок губ; запах оружейного масла"></div>
                <label class="lf-switch"><input type="checkbox" data-in="fr-less"><span></span>Не запрещать, а реже</label>
                <button class="lf-btn primary full" data-act="fr-save">${A.icon('check')} Добавить</button>`);
            return true;
        }
        case 'fr-save': {
            const box = el.closest('.lf-sheet') || document;
            const k = box.querySelector('[data-in="fr-k"]')?.value || PROSE;
            const less = !!box.querySelector('[data-in="fr-less"]')?.checked;
            const ts = (box.querySelector('[data-in="fr-t"]')?.value || '').split(';').map(x => x.trim()).filter(Boolean);
            if (!ts.length) return true;
            const arr = f.list[k] || (f.list[k] = []);
            for (const t of ts) if (!arr.some(x => same(x.t, t))) arr.push({ t: t.slice(0, 60), less, n: 1, own: true });
            f.ban = f.ban.filter(b => !ts.some(t => same(b, t)));
            A.closeSheet();
            return done();
        }
    }
    return false;
}
