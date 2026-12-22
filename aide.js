// 💬 Ассистент 2.0 (1.6) — чат «на полях», не в истории. По мотивам ассистента TavernOS HUD (alewwi), код свой;
// см. NOTICE-HUD.md. Её выбор 15.12 — пп. 45–49:
//  • правит записи Life по просьбе («было → стало», ↶ отменить) и находит пост, откуда запись взялась;
//  • пишет в лорбуки карточками (с ↶), «придумай НПС и запиши», тонкие настройки записи — тем же листом «В лорбук»;
//  • режимы: Сюжет · НПС · Стиль текста · Сыщик; знает выключатели Life и может их переключить (с ↶);
//  • картинки и файлы в вопросе, своя память между чатами;
//  • сессии с поиском, ветки, варианты ‹1/2›, «Продолжить», ответ потоком; видит скрытые посты и свайпы.
// Всё, что ассистент предлагает сделать, — карточкой: сделается только по твоему тапу. «ДОГОВОРИЛИСЬ:» → режиссёру.
// Хранится в chatMeta().aide2 (вне памяти вариантов: свайп поста разговор не откатывает); память — в настройках.

import { postsText } from './reply.js';
import { diff, revert } from './vfx.js';
import { loreCreate, loreDelete, loreBooks, loreWrite } from './lorewrite.js';
import { oocGet, oocPut, oocItems } from './taste.js';

let A = null;
export function initAide(api) { A = api; }
const esc = (v) => A.esc(v);
const str = (v, n = 4000) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim().slice(0, n) : '');
const arr = (v) => (Array.isArray(v) ? v : []);
const clone = (v) => JSON.parse(JSON.stringify(v ?? null));

export const MODES = {
    plot: ['📖', 'Сюжет', 'Обсуждай сюжет: почему персонажи так себя ведут, что они скрывают, что может случиться дальше, куда вести сцену. Предлагай 2–3 конкретных хода, а не общие слова.'],
    npc: ['🧑', 'НПС', 'Придумываешь второстепенных персонажей под этот мир и эпоху: имя, возраст, внешность одной строкой, роль в сцене, манера речи, что он знает и чего хочет, крючок для сюжета. Когда просят «запиши» — дай карточку lore с полной записью.'],
    style: ['✒', 'Стиль текста', 'Разбираешь, КАК написаны ответы модели: ритм, длина, штампы, повторы, кто за кого говорит, POV. Конкретно, с цитатами до 10 слов. Что поправить — предлагай строками для OOC («📌 Всегда») карточкой ooc.'],
    sleuth: ['🔎', 'Сыщик', 'Ищешь по истории: где и когда что было, кто что сказал, откуда взялась запись. Отвечай номерами постов (#123) и короткой цитатой; на каждую находку — карточка src, чтобы перейти к посту.'],
};
const ACTS_HELP = `Можешь предложить действия — в самом конце ответа одной строкой: ДЕЙСТВИЯ: [ … ] (JSON-массив, без \`\`\`). Сама ничего не делаешь: каждое станет карточкой, применит собеседница.
- {"do":"rec","find":"точный кусок записи Life (из того, что видишь в состоянии)","to":"как должно стать","why":"зачем"} — поправить запись Life (секрет, шрам, рану, плашку, факт о человеке…). find — дословно.
- {"do":"src","q":"5–12 слов записи или события"} — найти пост, откуда это.
- {"do":"lore","title":"название","keys":["ключ","ключ"],"text":"текст записи лорбука","book":"имя книги или пусто"} — запись в лорбук.
- {"do":"set","key":"группа.on","v":true|false} — переключить выключатель Life из списка ниже.
- {"do":"ooc","t":"строка пожелания"} — добавить строку в постоянный OOC («📌 Всегда»).
- {"do":"mem","t":"что запомнить"} — в твою память между чатами (только о том, как ей помогать, и устойчивое).
Если договорились о ходе сцены — последней строкой: ДОГОВОРИЛИСЬ: <что модель должна сделать в следующем ответе>.`;

// Подписи выключателей — чтобы ассистент понимал, что он переключает
const LABELS = {
    fight: 'Бой', duel: 'Дуэль', bets: 'Пари', under: 'Под словами', scars: 'Шрамы доверия', diary: 'Дневники', heat: 'Близость 18+', brew: 'Назревает',
    fac: 'Фракции', know: 'Кто что знает', trace: 'Следы', aide: 'Спросить (ассистент)', city: 'Город сегодня', pair: 'Пара', home: 'Быт', powers: 'Силы',
    stats: 'Свои статы', peek: 'Подслушать', flags: 'Флажки', inv: 'Приглашения', house: 'Дом', bills: 'Счета', bicker: 'Перепалки', ach: 'Ачивки', memes: 'Мемы',
    dream: 'Мечта всей жизни', trust2: 'Доверие 2.0', mask: 'Маска и кубик «Заметили?»', turn: 'Поворот', closed: 'Закрытая сцена', star: '⭐ подсказка',
    inbox: '🔔 колокольчик', figure: 'Силуэт', born: 'Возраст и знак', bodyx: 'Живые детали тела', debts: 'Должки', events: 'Ивенты', tail: 'Наружка',
    interro: 'Допросная', board: 'Доска расследования', credits: 'Титры', comic: 'Комикс', eyes: 'Глазами Хеди', alarm: 'Тревога', season: 'Сезон', mapx: 'Карта', wx: 'Погода',
};

// ───────────── хранилище ─────────────

function M() {
    const cm = A.chatMeta();
    if (!cm.aide2 || typeof cm.aide2 !== 'object') cm.aide2 = {};
    const s = cm.aide2;
    if (!Array.isArray(s.sessions)) s.sessions = [];
    // старый разговор (до 1.6) — первой сессией
    const old = cm.aide && Array.isArray(cm.aide.log) ? cm.aide.log : null;
    if (old?.length && !s.migrated) {
        s.sessions.push({ id: 's0', title: 'Разговор до 1.6', mode: 'plot', at: Date.now(), log: old.map(x => x.r === 'a' ? { r: 'a', v: [{ t: x.t }], vi: 0 } : { r: 'u', t: x.t }) });
        s.migrated = true;
    }
    if (!s.sessions.length) s.sessions.push(newSession());
    if (!s.sessions.some(x => x.id === s.cur)) s.cur = s.sessions[s.sessions.length - 1].id;
    return s;
}
function newSession(mode = 'plot') { return { id: `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, title: '', mode, at: Date.now(), log: [] }; }
const cur = () => { const s = M(); return s.sessions.find(x => x.id === s.cur); };
function cfg() {
    const s = A.settings();
    if (!s.aide2 || typeof s.aide2 !== 'object') s.aide2 = {};
    if (!Array.isArray(s.aide2.mem)) s.aide2.mem = [];
    return s.aide2;
}
const vOf = (m) => (m?.r === 'a' ? arr(m.v)[m.vi || 0] || { t: '' } : null);

// ───────────── контекст ─────────────

function postsCtx() {
    const chat = A.chatArr();
    const out = [];
    for (let i = chat.length - 1; i >= 0 && out.length < 8; i--) {
        const m = chat[i];
        if (!m || m.extra?.type === 'narrator') continue;
        const hidden = !!m.is_system;
        if (hidden && !m.mes) continue;
        out.unshift({ n: `#${i}${hidden ? ' [скрыт от модели]' : ''} ${m.name}`, t: A.plainText(m.mes || '') });
    }
    if (out.length) out.splice(0, out.length, postsText(out, 45000));   // 1.9: свежие — целиком (было по 1500 знаков с начала: главного он не видел)
    // свайпы последнего ответа — другие варианты
    const li = A.lastAiIndex();
    const lm = chat[li];
    const sw = arr(lm?.swipes).map((t, n) => ({ t, n })).filter(x => x.n !== (lm?.swipe_id ?? 0) && String(x.t || '').trim()).slice(0, 3);
    if (sw.length) out.push(`Другие варианты (свайпы) поста #${li}:\n${sw.map(x => `— вариант ${x.n + 1} из ${lm.swipes.length}: ${A.cut(A.plainText(x.t), 700)}`).join('\n')}`);
    return out.join('\n\n');
}
function toggles() {
    const s = A.settings();
    return Object.entries(s).filter(([, v]) => v && typeof v === 'object' && !Array.isArray(v) && typeof v.on === 'boolean').map(([k, v]) => `${k}.on=${v.on}${LABELS[k] ? ` (${LABELS[k]})` : ''}`);
}
async function system(mode) {
    const user = A.shortName(A.canonName(A.ctx().name1));
    let books = [];
    try { books = (await loreBooks()).slice(0, 30); } catch { /* */ }
    const mem = cfg().mem.map(x => `- ${x.t}`).join('\n');
    const ooc = (() => { try { const o = oocGet(); return [o.fixed ? `📌 Всегда: ${oocItems(o.fixed).join('; ')}` : '', o.now ? `✎ Сейчас: ${oocItems(o.now).join('; ')}` : ''].filter(Boolean).join('\n'); } catch { return ''; } })();
    return [`Ты — помощник автора ролевой истории, разговор «на полях»: это не часть истории и в неё не попадёт. Собеседница играет за ${user}. Отвечай по-русски, живо и по делу, без воды; опирайся на то, что видишь ниже, а не выдумывай факты истории (если не знаешь — так и скажи).`,
        `Режим: ${MODES[mode]?.[1] || 'Сюжет'}. ${MODES[mode]?.[2] || MODES.plot[2]}`,
        ACTS_HELP,
        `Выключатели Life (для set): ${toggles().join(', ')}`,
        books.length ? `Лорбуки (для lore): ${books.join(', ')}` : '',
        ooc ? `OOC игрока сейчас:\n${ooc}` : '',
        mem ? `Твоя память об этой собеседнице (из прошлых чатов):\n${mem}` : '',
    ].filter(Boolean).join('\n\n');
}
async function ctxBlock() {
    let state = '';
    try { state = (A.promptParts?.() || []).filter(p => p?.text).map(p => `— ${p.label}: ${A.cut(p.text, 900)}`).join('\n'); } catch { /* */ }
    let days = '';
    try { days = A.daysBrief?.() || ''; } catch { /* */ }
    const ws = A.worldState() || {};
    return `Сейчас: ${ws.timestamp?.story_date || '—'} ${ws.timestamp?.story_time || ''}, ${ws.scene?.location || ''}.${days ? `\nПоследние дни:\n${A.cut(days, 3000)}` : ''}${state ? `\n\nЧто Life сейчас держит (то же уходит модели):\n${A.cut(state, 9000)}` : ''}\n\nПоследние посты:\n${postsCtx()}`;
}
function history(log, upto = log.length) {
    return log.slice(0, upto).slice(-12).map(x => {
        if (x.r === 'u') {
            const txt = `${x.t || ''}${x.file ? `\n\n[файл «${x.file.name}»]\n${A.cut(x.file.text || '', 12000)}` : ''}`;
            return x.img ? { role: 'user', content: [{ type: 'text', text: txt || 'Что на картинке?' }, { type: 'image_url', image_url: { url: x.img } }] } : { role: 'user', content: txt };
        }
        return { role: 'assistant', content: vOf(x)?.t || '' };
    });
}

// ───────────── разбор ответа ─────────────

const deal = (t) => { const m = String(t).match(/ДОГОВОРИЛИСЬ:\s*(.+)\s*$/i); return m ? m[1].trim() : ''; };
export function parseActs(t) {
    const s = String(t || '');
    const k = s.lastIndexOf('ДЕЙСТВИЯ:');
    if (k < 0) return { text: s.trim(), acts: [] };
    const rest = s.slice(k + 9);
    const a = rest.indexOf('['), b = rest.lastIndexOf(']');
    let acts = [];
    if (a >= 0 && b > a) { try { acts = JSON.parse(rest.slice(a, b + 1)); } catch { acts = []; } }
    const tail = b > a ? rest.slice(b + 1) : '';
    const text = `${s.slice(0, k).trim()}${tail.trim() ? `\n${tail.trim()}` : ''}`.trim();
    return { text, acts: arr(acts).filter(x => x && typeof x === 'object' && ['rec', 'src', 'lore', 'set', 'ooc', 'mem'].includes(x.do)).slice(0, 8).map(x => ({ ...x, st: 'new' })) };
}

// ───────────── спросить ─────────────

let busy = false;
let live = null;   // { sid, text }
let paintT = 0;
function paintLive() {
    if (paintT) return;
    paintT = setTimeout(() => {
        paintT = 0;
        const el = document.querySelector('.lf-aid-live p');
        if (el && live) { el.textContent = live.text; const b = el.closest('.lf-aid'); if (b) b.scrollTop = b.scrollHeight; }
    }, 60);
}
async function run(msgs) {
    const out = await (A.askStream ? A.askStream(msgs, 1600, (t) => { if (live) { live.text = parseActs(t).text; paintLive(); } }, 'Ассистент') : A.askModel(msgs, 1600, 'Ассистент'));
    const text = String(out || '').replace(/```(?:json)?\s*(\[[\s\S]*?\])\s*```/g, '$1').trim();
    if (!text) throw new Error('ассистент ответил пусто — попробуй ещё раз');
    return parseActs(text);
}
async function full(ses, upto) {
    const sys = await system(ses.mode);
    const base = [{ role: 'system', content: sys }, { role: 'user', content: await ctxBlock() }, { role: 'assistant', content: 'Историю вижу. Спрашивай.' }];
    const msgs = [...base, ...history(ses.log, upto)];
    return A.withStory ? A.withStory(msgs, { world: true, max: 12000 }) : msgs;
}
async function ask(ses, q, att) {
    ses.log.push({ r: 'u', t: q.slice(0, 3000), ...(att?.img ? { img: att.img } : {}), ...(att?.file ? { file: att.file } : {}) });
    if (!ses.title) ses.title = A.cut(q || att?.file?.name || 'картинка', 48);
    ses.at = Date.now();
    trimImages(ses);
    A.saveMeta();
    live = { sid: ses.id, text: '' };
    open();
    try {
        const r = await run(await full(ses));
        ses.log.push({ r: 'a', v: [{ t: r.text.slice(0, 8000), acts: r.acts }], vi: 0 });
    } finally { live = null; }
    if (ses.log.length > 120) ses.log.splice(0, ses.log.length - 120);
    A.saveMeta();
}
async function again(ses, n) {
    const m = ses.log[n];
    if (m?.r !== 'a') return;
    live = { sid: ses.id, text: '' };
    open();
    try { const r = await run(await full(ses, n)); m.v.push({ t: r.text.slice(0, 8000), acts: r.acts }); m.vi = m.v.length - 1; } finally { live = null; }
    A.saveMeta();
}
async function cont(ses, n) {
    const m = ses.log[n];
    const v = vOf(m);
    if (!v) return;
    const msgs = [...await full(ses, n), { role: 'assistant', content: v.t }, { role: 'user', content: 'Продолжи с того места, где остановился, — без повторов и без вступления.' }];
    live = { sid: ses.id, text: v.t };
    open();
    try { const r = await run(msgs); v.t = `${v.t}\n${r.text}`.slice(0, 12000); v.acts = [...arr(v.acts), ...r.acts]; } finally { live = null; }
    A.saveMeta();
}
// картинки держу только у трёх последних вопросов — шапка чата не резиновая
function trimImages(ses) { let k = 0; for (let n = ses.log.length - 1; n >= 0; n--) if (ses.log[n].img && ++k > 3) { delete ses.log[n].img; ses.log[n].t = `${ses.log[n].t || ''} [картинка]`; } }

// ───────────── действия ─────────────

const SKIP_REC = new Set(['chron', 'vfx', 'aide', 'aide2', 'trash', 'taste', 'anchor', 'cues']);
/** Найти строки с find в записях Life: [{ path, val }]. */
export function recHits(find, md = A.chatMeta()) {
    const out = [];
    const f = String(find || '').trim();
    if (f.length < 3) return out;
    const low = f.toLowerCase();
    const walk = (o, path) => {
        if (out.length >= 30 || o == null) return;
        if (typeof o === 'string') { if (o.includes(f) || o.toLowerCase().includes(low)) out.push({ path, val: o }); return; }
        if (Array.isArray(o)) { o.forEach((x, n) => walk(x, [...path, n])); return; }
        if (typeof o === 'object') for (const [k, v] of Object.entries(o)) { if (!path.length && SKIP_REC.has(k)) continue; walk(v, [...path, k]); }
    };
    walk(md, []);
    return out;
}
function setAt(root, path, v) { let o = root; for (const k of path.slice(0, -1)) o = o[k]; o[path[path.length - 1]] = v; }
function replaceIn(s, f, to) {
    if (s.includes(f)) return s.split(f).join(to);
    const k = s.toLowerCase().indexOf(f.toLowerCase());
    return k >= 0 ? s.slice(0, k) + to + s.slice(k + f.length) : s;
}
/** Посты, откуда это могло взяться: [{ i, score, q }]. */
export function findSource(text) {
    const stem = (w) => w.slice(0, 5);
    const toks = [...new Set(A.norm(text).split(/[^a-zа-яё0-9]+/i).filter(w => w.length > 3).map(stem))];
    if (!toks.length) return [];
    const chat = A.chatArr();
    const out = [];
    for (let i = chat.length - 1; i >= Math.max(0, chat.length - 3000); i--) {
        const m = chat[i];
        if (!m?.mes) continue;
        const words = new Set(A.norm(A.plainText(m.mes)).split(/[^a-zа-яё0-9]+/i).filter(w => w.length > 3).map(stem));
        let chron = '';
        try { chron = A.norm(JSON.stringify(A.chronOf(i) || {})); } catch { /* */ }
        const hit = toks.filter(t => words.has(t)).length / toks.length;
        const hit2 = chron ? toks.filter(t => chron.includes(t)).length / toks.length : 0;
        const score = Math.max(hit, hit2 * 0.95);
        if (score >= 0.5) out.push({ i, score, q: A.cut(A.plainText(m.mes), 90) });
    }
    return out.sort((a, b) => b.score - a.score || b.i - a.i).slice(0, 3);
}
const okKey = (k) => /^[a-z0-9]+\.[a-z]+$/i.test(k) && (() => { const [g, f] = k.split('.'); const o = A.settings()[g]; return !!o && typeof o === 'object' && typeof o[f] === 'boolean'; })();

async function doAct(x) {
    switch (x.do) {
        case 'rec': {
            const md = A.chatMeta();
            const hits = recHits(x.find, md);
            if (!hits.length) throw new Error('не нашла такую запись — может, уже поправлена');
            const before = clone(md);
            for (const h of hits) setAt(md, h.path, replaceIn(h.val, str(x.find), str(x.to, 2000)));
            x.ops = diff(before, md);
            x.n = hits.length;
            A.saveMeta(); A.updatePrompt?.();
            return `поправила: ${hits.length}`;
        }
        case 'src': { x.hits = findSource(x.q); return x.hits.length ? `нашла: ${x.hits.length}` : 'не нашла'; }
        case 'lore': { const r = await loreCreate({ book: str(x.book, 120), title: str(x.title, 120), keys: arr(x.keys), text: str(x.text, 6000) }); x.book = r.book; x.uid = r.uid; return `записано в «${r.book}»`; }
        case 'set': {
            if (!okKey(x.key)) throw new Error(`нет такого выключателя: ${x.key}`);
            const [g, f] = x.key.split('.');
            x.prev = A.settings()[g][f];
            A.settings()[g][f] = !!x.v;
            A.saveSettings(); A.updatePrompt?.();
            return `${LABELS[g] || g}: ${x.v ? 'вкл.' : 'выкл.'}`;
        }
        case 'ooc': { const o = oocGet(); x.prev = o.fixed; oocPut('fixed', [o.fixed, str(x.t, 300)].filter(Boolean).join('\n')); A.updatePrompt?.(); return 'в 📌 Всегда'; }
        case 'mem': { const c = cfg(); c.mem.push({ t: str(x.t, 300), at: Date.now() }); if (c.mem.length > 40) c.mem.splice(0, c.mem.length - 40); x.memAt = c.mem[c.mem.length - 1].at; A.saveSettings(); return 'запомнила'; }
    }
    return '';
}
async function undoAct(x) {
    switch (x.do) {
        case 'rec': if (x.ops) { revert(x.ops, A.chatMeta()); A.saveMeta(); A.updatePrompt?.(); } break;
        case 'lore': if (x.book && x.uid != null) await loreDelete(x.book, x.uid); break;
        case 'set': { const [g, f] = String(x.key).split('.'); if (A.settings()[g]) { A.settings()[g][f] = !!x.prev; A.saveSettings(); A.updatePrompt?.(); } break; }
        case 'ooc': oocPut('fixed', x.prev || ''); A.updatePrompt?.(); break;
        case 'mem': { const c = cfg(); c.mem = c.mem.filter(m => m.at !== x.memAt); A.saveSettings(); break; }
    }
}

// ───────────── вид ─────────────

function actHtml(x, n, k) {
    const head = { rec: '✎ Поправить запись', src: '🔎 Найти пост', lore: '📚 В лорбук', set: '⚙ Выключатель', ooc: '📌 В OOC', mem: '🧠 Запомнить' }[x.do];
    const body = x.do === 'rec' ? `<s>${esc(A.cut(str(x.find), 160))}</s> → <b>${esc(A.cut(str(x.to), 200))}</b>${x.why ? `<small>${esc(x.why)}</small>` : ''}`
        : x.do === 'src' ? `«${esc(A.cut(str(x.q), 120))}»${arr(x.hits).length ? `<span class="lf-aid-hits">${x.hits.map(h => `<button class="lf-chip" data-act="jump" data-mes="${h.i}">#${h.i} · ${esc(h.q)}</button>`).join('')}</span>` : ''}`
            : x.do === 'lore' ? `<b>${esc(str(x.title, 120))}</b>${arr(x.keys).length ? ` <small>ключи: ${esc(x.keys.join(', '))}</small>` : ''}<span class="lf-aid-lore">${esc(A.cut(str(x.text), 600))}</span>`
                : x.do === 'set' ? `${esc(LABELS[String(x.key).split('.')[0]] || x.key)} → <b>${x.v ? 'включить' : 'выключить'}</b>`
                    : `${esc(str(x.t, 300))}`;
    const btn = x.st === 'done' ? `<span class="lf-aid-ok">✓ ${esc(x.res || 'сделано')}</span>${x.do !== 'src' ? `<button class="lf-link" data-act="aid-undo" data-n="${n}" data-k="${k}">↶ отменить</button>` : ''}`
        : x.st === 'undone' ? '<span class="lf-aid-ok dim">↶ отменено</span>'
            : `<button class="lf-chip on" data-act="aid-do" data-n="${n}" data-k="${k}">${x.do === 'src' ? 'Искать' : 'Применить'}</button>${x.do === 'lore' ? `<button class="lf-link" data-act="aid-lore" data-n="${n}" data-k="${k}">тонкие настройки…</button>` : ''}<button class="lf-link" data-act="aid-skip" data-n="${n}" data-k="${k}">не надо</button>`;
    return `<div class="lf-aid-act a-${x.do}${x.st !== 'new' ? ' done' : ''}"><i>${head}</i><div>${body}</div><div class="lf-aid-actb">${btn}</div></div>`;
}

function msgHtml(ses, m, n) {
    if (m.r === 'u') return `<div class="lf-aid-m u">${m.img ? `<img class="lf-aid-img" src="${esc(m.img)}" alt="">` : ''}${m.file ? `<span class="lf-aid-file">📎 ${esc(m.file.name)}</span>` : ''}<p>${esc(m.t || '')}</p>
        <span class="lf-aid-tools"><button class="lf-link" data-act="aid-branch" data-n="${n}" title="новая сессия отсюда">⑂</button></span></div>`;
    const v = vOf(m);
    const d = deal(v.t);
    const last = n === ses.log.length - 1;
    const nav = m.v.length > 1 ? `<span class="lf-aid-nav"><button class="lf-link" data-act="aid-vi" data-n="${n}" data-d="-1">‹</button>${(m.vi || 0) + 1}/${m.v.length}<button class="lf-link" data-act="aid-vi" data-n="${n}" data-d="1">›</button></span>` : '';
    return `<div class="lf-aid-m a"><p>${esc(d ? v.t.replace(/ДОГОВОРИЛИСЬ:[\s\S]*$/i, '').trim() : v.t)}</p>
        ${d ? `<div class="lf-aid-deal">🎬 ${esc(d)} <button class="lf-chip" data-act="aid-send" data-n="${n}">→ режиссёру</button></div>` : ''}
        ${arr(v.acts).map((x, k) => actHtml(x, n, k)).join('')}
        <span class="lf-aid-tools">${nav}${last ? `<button class="lf-link" data-act="aid-again" data-n="${n}" title="другой вариант">↻</button><button class="lf-link" data-act="aid-cont" data-n="${n}">➜ продолжить</button>` : ''}<button class="lf-link" data-act="aid-pin" data-n="${n}" title="в память ассистента">📌</button><button class="lf-link" data-act="aid-branch" data-n="${n}" title="новая сессия отсюда">⑂</button></span></div>`;
}

let att = null;   // вложение к следующему вопросу: { img } | { file: { name, text } }
let view = 'chat';
let q = '';

function body() {
    const s = M();
    const ses = cur();
    const modes = Object.entries(MODES).map(([k, [ic, l]]) => `<button class="lf-chip${ses.mode === k ? ' on' : ''}" data-act="aid-mode" data-v="${k}">${ic} ${l}</button>`).join('');
    const top = `<div class="lf-aid-top"><div class="lf-chips">${modes}</div><div class="lf-chips"><button class="lf-chip" data-act="aid-view" data-v="list">🗂 Сессии · ${s.sessions.length}</button><button class="lf-chip" data-act="aid-new">＋ новая</button><button class="lf-chip" data-act="aid-view" data-v="mem">🧠 Память · ${cfg().mem.length}</button></div></div>`;
    if (view === 'list') {
        const ql = A.norm(q);
        const list = s.sessions.slice().reverse().filter(x => !ql || A.norm(`${x.title} ${x.log.map(m => m.r === 'u' ? m.t : vOf(m)?.t).join(' ')}`).includes(ql));
        return `${top}<div class="lf-inline"><input type="text" data-in="aid-find" value="${esc(q)}" placeholder="найти в разговорах"><button class="lf-btn small" data-act="aid-find">🔎</button></div>
        <div class="lf-aid-list">${list.map(x => `<div class="lf-aid-li${x.id === s.cur ? ' on' : ''}"><button data-act="aid-go" data-id="${x.id}"><b>${esc(MODES[x.mode]?.[0] || '💬')} ${esc(x.title || 'без названия')}</b><small>${x.log.length} · ${new Date(x.at).toLocaleDateString('ru-RU')}</small></button><button class="lf-link" data-act="aid-del" data-id="${x.id}">✕</button></div>`).join('') || '<div class="lf-hint">Ничего не нашлось.</div>'}</div>`;
    }
    if (view === 'mem') {
        return `${top}<div class="lf-hint">Это ассистент помнит во всех чатах — как тебе помогать. 📌 у ответа или карточка «Запомнить» добавляют сюда.</div>
        <div class="lf-aid-list">${cfg().mem.map((x, k) => `<div class="lf-aid-li"><span>${esc(x.t)}</span><button class="lf-link" data-act="aid-memdel" data-k="${k}">✕</button></div>`).join('') || '<div class="lf-hint">Пока пусто.</div>'}</div>
        <div class="lf-inline"><input type="text" data-in="aid-memt" placeholder="что помнить всегда"><button class="lf-btn small" data-act="aid-memadd">${A.icon('plus')}</button></div>
        <button class="lf-link" data-act="aid-view" data-v="chat">← к разговору</button>`;
    }
    const rows = ses.log.map((m, n) => msgHtml(ses, m, n)).join('');
    const liveRow = live && live.sid === ses.id ? `<div class="lf-aid-m a lf-aid-live"><p>${esc(live.text || '…')}</p></div>` : '';
    return `${top}<div class="lf-aid">${rows || liveRow ? `${rows}${liveRow}` : `<div class="lf-hint">${esc(MODES[ses.mode][2])}<br>Пример: ${{ plot: '«почему он промолчал?», «куда это может пойти?»', npc: '«придумай бармена для этого бара и запиши»', style: '«почему он всё время говорит за Хеди?»', sleuth: '«когда он впервые назвал её куколкой?»' }[ses.mode]}</div>`}</div>
    ${att ? `<div class="lf-aid-att">${att.img ? `<img src="${esc(att.img)}" alt="">` : `📎 ${esc(att.file.name)}`}<button class="lf-link" data-act="aid-unatt">✕</button></div>` : ''}
    <div class="lf-aid-in"><label class="lf-btn small ghost lf-aid-clip" title="картинка или текстовый файл">📎<input type="file" data-aid-file accept="image/*,.txt,.md,.json,.csv,.html" hidden></label><textarea rows="2" data-in="aid-q" placeholder="Твой вопрос…"></textarea><button class="lf-btn primary" data-act="aid-ask">${A.icon('check')}</button></div>`;
}

function open() {
    A.openSheet('💬 Ассистент', body(), (box) => {
        const b = box?.querySelector?.('.lf-aid'); if (b) b.scrollTop = b.scrollHeight;
        const f = box?.querySelector?.('[data-aid-file]');
        if (f) f.addEventListener('change', async () => {
            const file = f.files?.[0];
            if (!file) return;
            try {
                if (/^image\//.test(file.type)) att = { img: await A.fileToJpeg(file, 768, 0.72) };
                else att = { file: { name: file.name.slice(0, 80), text: (await file.text()).slice(0, 40000) } };
            } catch (e) { A.toast('warning', esc(String(e?.message || e)), '💬 Ассистент'); }
            open();
        });
    });
}

/** Спросить в новой сессии (Мир → ⚙ «Что-то не так?» и соседи). */
export async function aideAsk(text, title = '') {
    const s = M();
    const ns = newSession('plot');
    ns.title = title || A.cut(text, 48);
    s.sessions.push(ns); s.cur = ns.id; view = 'chat';
    if (busy) { open(); return; }
    busy = true;
    try { await ask(ns, text, null); } catch (e) { A.toast('warning', esc(String(e?.message || e)), '💬 Ассистент'); } finally { busy = false; }
    open();
}

export function aideSceneHtml() {
    if (!A?.hasChat?.() || A.settings().aide?.on === false) return '';
    return `<button class="lf-btn ghost full" data-act="aid-open">💬 Спросить · ассистент</button>`;
}

export async function aideClick(act, el) {
    if (!act.startsWith('aid-')) return false;
    const s = M();
    const ses = cur();
    const n = Number(el.dataset.n), k = Number(el.dataset.k);
    const m = ses?.log[n];
    const x = m ? arr(vOf(m)?.acts)[k] : null;
    switch (act) {
        case 'aid-open': view = 'chat'; open(); return true;
        case 'aid-view': view = el.dataset.v || 'chat'; open(); return true;
        case 'aid-mode': ses.mode = MODES[el.dataset.v] ? el.dataset.v : 'plot'; A.saveMeta(); open(); return true;
        case 'aid-new': { const ns = newSession(ses.mode); s.sessions.push(ns); s.cur = ns.id; view = 'chat'; A.saveMeta(); open(); return true; }
        case 'aid-go': s.cur = el.dataset.id; view = 'chat'; A.saveMeta(); open(); return true;
        case 'aid-del': if (globalThis.confirm?.('Удалить этот разговор?') !== false) { s.sessions = s.sessions.filter(y => y.id !== el.dataset.id); A.saveMeta(); } open(); return true;
        case 'aid-find': q = (el.closest('.lf-sheet') || document).querySelector('[data-in="aid-find"]')?.value?.trim() || ''; open(); return true;
        case 'aid-branch': {
            const ns = newSession(ses.mode);
            ns.log = clone(ses.log.slice(0, n + 1));
            ns.title = `⑂ ${A.cut(ses.title || 'ветка', 40)}`;
            s.sessions.push(ns); s.cur = ns.id; view = 'chat'; A.saveMeta(); open();
            return true;
        }
        case 'aid-unatt': att = null; open(); return true;
        case 'aid-ask': {
            if (busy) return true;
            const box = el.closest('.lf-sheet') || document;
            const text = box.querySelector('[data-in="aid-q"]')?.value?.trim() || '';
            if (!text && !att) return true;
            busy = true;
            const a = att; att = null;
            try { await ask(ses, text, a); } catch (e) { A.toast('warning', esc(String(e?.message || e)), '💬 Ассистент'); } finally { busy = false; }
            open();
            return true;
        }
        case 'aid-again': case 'aid-cont': {
            if (busy) return true;
            busy = true;
            try { await (act === 'aid-again' ? again(ses, n) : cont(ses, n)); } catch (e) { A.toast('warning', esc(String(e?.message || e)), '💬 Ассистент'); } finally { busy = false; }
            open();
            return true;
        }
        case 'aid-vi': if (m?.r === 'a') { m.vi = Math.max(0, Math.min(m.v.length - 1, (m.vi || 0) + Number(el.dataset.d))); A.saveMeta(); } open(); return true;
        case 'aid-pin': { const t = m?.r === 'a' ? vOf(m).t : m?.t; if (t) { cfg().mem.push({ t: A.cut(t, 300), at: Date.now() }); A.saveSettings(); A.toast('success', 'В памяти ассистента — во всех чатах', '🧠', { timeOut: 1800 }); } return true; }
        case 'aid-memadd': { const t = (el.closest('.lf-sheet') || document).querySelector('[data-in="aid-memt"]')?.value?.trim(); if (t) { cfg().mem.push({ t: t.slice(0, 300), at: Date.now() }); A.saveSettings(); } open(); return true; }
        case 'aid-memdel': cfg().mem.splice(k, 1); A.saveSettings(); open(); return true;
        case 'aid-do': {
            if (!x || x.st === 'done') return true;
            try { x.res = await A.withBusy(el, () => doAct(x), '…'); x.st = 'done'; } catch (e) { A.toast('warning', esc(String(e?.message || e)), '💬 Ассистент'); }
            A.saveMeta(); open();
            return true;
        }
        case 'aid-undo': if (x && x.st === 'done') { try { await undoAct(x); x.st = 'undone'; } catch (e) { A.toast('warning', esc(String(e?.message || e)), '💬 Ассистент'); } A.saveMeta(); } open(); return true;
        case 'aid-skip': if (x) { x.st = 'undone'; A.saveMeta(); } open(); return true;
        case 'aid-lore': if (x) { loreWrite({ title: x.title, text: x.text, keys: arr(x.keys), book: x.book, src: 'Ассистент', onSaved: (r) => { x.book = r.book; x.uid = r.uid; x.st = 'done'; x.res = `записано в «${r.book}»`; A.saveMeta(); } }); } return true;
        case 'aid-send': {
            const d = deal(vOf(m)?.t || '');
            if (!d) return true;
            A.chatMeta().director = { text: d, once: true, after: A.lastAiIndex() };
            A.saveMeta(); A.updatePrompt();
            A.toast('success', 'Уйдёт модели один раз — со следующим ответом', '✦ Режиссёр', { timeOut: 2200 });
            return true;
        }
    }
    return false;
}
