// Лестница хроники. «Дни» держат перед моделью последние несколько дней; всё, что раньше, она забывала (старые
// посты к тому же скрыты от неё). Здесь прошлое складывается ступенями и пересобирает себя само:
// день → глава (несколько дней подряд — в 3–5 предложений) → арка (несколько глав — в 2–3 предложения).
// Модель каждый ответ получает «Раньше в истории»: арки, за ними главы, за ними ещё не сложенные дни — а дальше
// уже идут «Последние дни». День под булавкой не сжимается никогда: его итог идёт строкой как есть, через
// модель не проходит. Границы глав считаются от начала чата и не съезжают, когда история растёт.
// Свод (Мир → Свод) — другое: большое досье умной моделью, в каждый пост не уходит. Здесь — дёшево и всегда.

import { collectDays, dayLabel, dayStale, dayHollow, redoDays } from './days.js';

let A = null;
export function initSaga(api) { A = api; }
const esc = (v) => A.esc(v);
const str = (v, n = 900) => (typeof v === 'string' ? v.trim().slice(0, n) : '');

function cfg() {
    const s = A.settings();
    if (!s.saga || typeof s.saga !== 'object') s.saga = {};
    const c = s.saga;
    if (c.on === undefined) c.on = false;            // сама ходит к дешёвой модели и добавляет блок в промпт — включается руками
    if (![3, 5, 7].includes(c.per)) c.per = 5;       // дней в главе
    if (![3, 4, 6].includes(c.keep)) c.keep = 4;     // сколько последних глав не складывать в арки
    if (typeof c.chPrompt !== 'string') c.chPrompt = '';   // 0.89: свой промпт главы (пусто — встроенный)
    if (typeof c.arcPrompt !== 'string') c.arcPrompt = '';
    return c;
}
const on = () => cfg().on !== false;
const ARC = 4;        // глав в арке
const GAP = 10;       // разрыв в днях, после которого глава кончается сама

function M() {
    const cm = A.chatMeta();
    if (!cm.saga || typeof cm.saga !== 'object') cm.saga = {};
    const s = cm.saga;
    if (!s.ch || typeof s.ch !== 'object') s.ch = {};       // первый день главы → { sig, text, at, edited }
    if (!s.arcs || typeof s.arcs !== 'object') s.arcs = {}; // первый день арки → { sig, text, at, edited }
    if (!s.pins || typeof s.pins !== 'object') s.pins = {}; // день → true: не сжимать
    return s;
}

const daySum = (k) => { const s = A.chatMeta().days?.sum?.[k]; return s && !s.today && str(s.text) && !dayHollow(k) ? s : null; };   // 1.11: пустышка — не итог, день переспросят
const keyDate = (k) => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(k); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; };
const gapDays = (a, b) => { const x = keyDate(a), y = keyDate(b); return x && y ? Math.round((y - x) / 864e5) : 0; };
const span = (keys, raw = {}) => { const a = keys[0], b = keys[keys.length - 1]; const y = a.slice(0, 4) !== b.slice(0, 4); return a === b ? dayLabel(a, raw[a], true) : `${dayLabel(a, raw[a], y)} — ${dayLabel(b, raw[b], true)}`; };

/**
 * Разложить старые дни по ступеням. days — закрытые дни по порядку ({ key, raw }), recent — сколько последних
 * показывают «Дни». Возвращает { all, chapters, arcs, loose }: all — все главы от начала чата ({ id, keys });
 * arcs — арки ({ id, ids, keys }); chapters — главы, ещё не ушедшие в арки; loose — дни между последней
 * главой и «Днями». Глава кончается, когда набрала per дней или дальше разрыв во времени.
 */
export function ladder(days, recent, per = 5, keep = 4) {
    const old = days.slice(0, Math.max(0, days.length - recent));
    const all = [];
    let cur = [];
    const close = () => { all.push({ id: cur[0], keys: cur }); cur = []; };
    for (const d of old) {
        const g = cur.length ? gapDays(cur[cur.length - 1], d.key) : 0;
        if (cur.length && (g > GAP || g < 0)) close();   // разрыв или другая линия времени
        cur.push(d.key);
        if (cur.length >= per) close();
    }
    const toArc = all.slice(0, Math.max(0, all.length - keep));
    const arcs = [];
    let k = 0;
    for (; k + ARC <= toArc.length; k += ARC) { const part = toArc.slice(k, k + ARC); arcs.push({ id: part[0].id, ids: part.map(c => c.id), keys: part.flatMap(c => c.keys) }); }
    return { all, chapters: all.slice(k), arcs, loose: cur };
}

/** Сколько последних дней показывают «Дни» (days.js): их лестница не трогает. */
function recentN() { const dc = A.settings().days || {}; return dc.on === false ? 0 : [0, 3, 5, 7].includes(dc.n) ? dc.n : 5; }

function plan() {
    const closed = collectDays().slice(0, -1);
    const l = ladder(closed, recentN(), cfg().per, cfg().keep);
    return { ...l, raw: Object.fromEntries(closed.map(d => [d.key, d.raw])), keysOf: Object.fromEntries(l.all.map(c => [c.id, c.keys])) };
}

// ───────────── сжать ─────────────

const CH_SYSTEM = `Ты ведёшь хронику длинной литературной ролевой истории на русском. Тебе дают итоги нескольких игровых дней подряд. Сожми их в одну главу: 3–5 предложений, по порядку, конкретно — что произошло, что решили, что изменилось между людьми, какие раны, обещания и тайны остались. Имена и места — как в итогах. Без оценок, без украшений, ничего не выдумывай. Дни, отмеченные «◆ держать как есть», не пересказывай — они пойдут отдельной строкой.
Ответь только JSON: {"text":"3–5 предложений"}`;
const ARC_SYSTEM = `Ты ведёшь хронику длинной литературной ролевой истории на русском. Тебе дают несколько глав подряд. Сожми их в одну арку: 2–3 предложения — к чему всё пришло: главные события и решения, что изменилось между людьми, что осталось висеть. Имена — как в главах. Без оценок, ничего не выдумывай.
Ответь только JSON: {"text":"2–3 предложения"}`;

const chSig = (keys) => A.hash(keys.map(k => `${k}:${M().pins[k] ? 'pin' : daySum(k)?.text || ''}`).join('|'));
const arcSig = (ids) => A.hash(ids.map(id => `${id}:${M().ch[id]?.text || ''}`).join('|'));
const chReady = (keys) => keys.every(k => daySum(k));
const pinsOf = (keys) => keys.filter(k => M().pins[k] && daySum(k));

const JSON_TAIL = (n) => `\nОтветь только JSON: {"text":"${n}"}`;
const WISH_LINE = '\nЕсли дано «Пожелание» — учти его, но ничего не выдумывай сверх того, что дано.';
const sysCh = () => (cfg().chPrompt.trim() ? `${cfg().chPrompt.trim()}${/"text"/.test(cfg().chPrompt) ? '' : JSON_TAIL('3–5 предложений')}` : CH_SYSTEM);
const sysArc = () => (cfg().arcPrompt.trim() ? `${cfg().arcPrompt.trim()}${/"text"/.test(cfg().arcPrompt) ? '' : JSON_TAIL('2–3 предложения')}` : ARC_SYSTEM);

async function buildChapter(c, raw, wish = '') {
    const free = c.keys.filter(k => !M().pins[k]);
    if (!free.length) return '';   // вся глава под булавками — сжимать нечего
    const input = c.keys.map(k => (M().pins[k] ? `◆ держать как есть — ${dayLabel(k, raw[k], true)}` : `${dayLabel(k, raw[k], true)}: ${daySum(k).text}${daySum(k).open?.length ? ` Открыто: ${daySum(k).open.join('; ')}.` : ''}`)).join('\n');
    const w = String(wish || '').trim().slice(0, 400);
    const j = A.extractJson(await A.askModel([{ role: 'system', content: w ? `${sysCh()}${WISH_LINE}` : sysCh() }, { role: 'user', content: w ? `${input}\n\nПожелание: ${w}` : input }], 900, 'Хроника'));
    const text = str(j?.text, 900);
    if (!text) throw new Error('Летописец не прислал главу');
    return text;
}

async function buildArc(a, wish = '') {
    const s = M();
    const parts = a.ids.map(id => s.ch[id]?.text).filter(Boolean);
    if (!parts.length) return '';   // главы целиком под булавками
    const w = String(wish || '').trim().slice(0, 400);
    const input = parts.map((t, k) => `Глава ${k + 1}: ${t}`).join('\n');
    const j = A.extractJson(await A.askModel([{ role: 'system', content: w ? `${sysArc()}${WISH_LINE}` : sysArc() }, { role: 'user', content: w ? `${input}\n\nПожелание: ${w}` : input }], 700, 'Хроника'));
    const text = str(j?.text, 600);
    if (!text) throw new Error('Летописец не прислал арку');
    return text;
}

// ───────────── 0.89: журнал версий ─────────────
// Пересобрала, поправила руками, дни под главой поменялись — прежний текст уходит в журнал главы (до 12 версий).
// Подпись глав (из чего собрана) вернулась к прежней — версия из журнала возвращается сама, без модели.
const HIST = 12;
const verOf = (r, why = '', noBack = false) => ({ text: String(r.text || ''), sig: r.sig || '', at: r.at || Date.now(), edited: !!r.edited, why, ...(noBack ? { noBack: true } : {}) });
/** Новый текст главы или арки: прежний — в журнал. kind — 'ch' | 'arcs'. */
function putStep(kind, id, rec, why = '', noBack = false) {
    const s = M();
    const old = s[kind][id];
    let hist = Array.isArray(old?.hist) ? old.hist : [];
    if (old && String(old.text || '').trim() && old.text !== rec.text) hist = [verOf(old, why, noBack), ...hist.filter(h => !(h.text === old.text && h.sig === (old.sig || '')))];
    s[kind][id] = { ...rec, hist: hist.slice(0, HIST) };
}
/** Подпись снова та, что у версии в журнале, — вернуть её. */
function fromHist(kind, id, sig) {
    const s = M();
    const cur = s[kind][id];
    if (!cur || cur.edited || !Array.isArray(cur.hist)) return false;
    const k = cur.hist.findIndex(h => h.sig && h.sig === sig && !h.edited && !h.noBack);
    if (k < 0) return false;
    const h = cur.hist[k];
    const rest = cur.hist.filter((_, j) => j !== k);
    const old = String(cur.text || '').trim() ? [verOf(cur, 'дни под ней поменялись')] : [];
    s[kind][id] = { text: h.text, sig, at: Date.now(), back: true, hist: [...old, ...rest].slice(0, HIST) };
    return true;
}
/** Дни главы, итоги которых устарели (посты правили после итога). */
const staleDaysOf = (keys) => { try { return keys.filter(k => dayStale(k)); } catch { return []; } };

/** Что пора собрать: главы без текста или с изменившимися днями (и те, что уже в арках), арки — когда их главы готовы. */
export function stale() {
    const p = plan();
    const s = M();
    const need = [];
    for (const c of p.all) {
        const cur = s.ch[c.id];
        if (cur?.edited || !chReady(c.keys)) continue;
        if (!cur || cur.sig !== chSig(c.keys)) need.push({ kind: 'ch', id: c.id, keys: c.keys });
    }
    for (const a of p.arcs) {
        const cur = s.arcs[a.id];
        if (cur?.edited || !a.ids.every(id => s.ch[id])) continue;
        if (!cur || cur.sig !== arcSig(a.ids)) need.push({ kind: 'arc', id: a.id, ids: a.ids });
    }
    return need;
}

let busy = false;
let last = { err: '', n: 0 };
export const sagaLast = () => last;

export async function runSaga({ max = 3 } = {}) {
    if (busy || !A?.hasChat?.() || !on()) return 0;
    busy = true;
    last = { err: '', n: 0 };
    let n = 0;
    try {
        const cm = A.chatMeta();
        const raw = Object.fromEntries(collectDays().map(d => [d.key, d.raw]));
        // главы — раньше арок: арка собирается из готовых глав
        for (let round = 0; round < max; round++) {
            const need = stale();
            const w = need.find(x => x.kind === 'ch') || need[0];
            if (!w) break;
            await A.genIdle?.();
            if (A.chatMeta() !== cm) break;
            try {
                const kind = w.kind === 'ch' ? 'ch' : 'arcs';
                const sig = w.kind === 'ch' ? chSig(w.keys) : arcSig(w.ids);
                if (!fromHist(kind, w.id, sig)) {
                    const text = w.kind === 'ch' ? await buildChapter(w, raw) : await buildArc(w);
                    putStep(kind, w.id, { text, sig, at: Date.now() }, 'дни под ней поменялись');
                }
                A.saveMeta();
                n++;
            } catch (e) { console.warn('[Life] хроника', e); last.err = String(e?.message || e); break; }
        }
    } finally { busy = false; }
    last.n = n;
    if (n) { A.updatePrompt(); A.render?.(); }
    return n;
}

let timer = null;
/** После поста: «Дни» собирают свои итоги первыми (их таймер — 2.5 с), лестница — следом. */
export function sagaAfterPost() {
    if (!on()) return;
    clearTimeout(timer);
    timer = setTimeout(() => { runSaga().catch(() => { }); }, 12000);
}

// ───────────── заметка модели ─────────────

const dot = (t) => (/[.!?…»)]$/.test(String(t).trim()) ? String(t).trim() : `${String(t).trim()}.`);
const first = (t) => { const m = /^[\s\S]*?[.!?…](?=\s|$)/.exec(String(t)); return (m ? m[0] : String(t)).trim(); };

/** Строки «Раньше в истории» — от давнего к недавнему. */
export function sagaLines() {
    const p = plan();
    const s = M();
    const lines = [];
    const pinLines = (keys) => pinsOf(keys).map(k => `  ◆ ${dayLabel(k, p.raw[k], true)} — ${dot(daySum(k).text)}`);
    const chLine = (id, keys, short = false) => {
        const c = s.ch[id];
        // глава ещё не собрана — её дни первыми предложениями, чтобы в памяти не было дыры
        const body = c?.text ? (short ? first(c.text) : c.text) : keys.filter(k => !s.pins[k] && daySum(k)).map(k => first(daySum(k).text)).join(' ');
        return body ? `▪ ${span(keys, p.raw)} — ${dot(body)}` : '';
    };
    p.arcs.forEach((a, k) => {
        const old = p.arcs.length > 6 && k < p.arcs.length - 6;     // давних арок много — от них по одной фразе
        const t = s.arcs[a.id]?.text;
        if (t) lines.push(`▬ ${span(a.keys, p.raw)} — ${dot(old ? first(t) : t)}`);
        else for (const id of a.ids) { const l = chLine(id, p.keysOf[id] || [], true); if (l) lines.push(l); }
        lines.push(...pinLines(a.keys));
    });
    for (const c of p.chapters) { const l = chLine(c.id, c.keys); if (l) lines.push(l); lines.push(...pinLines(c.keys)); }
    for (const k of p.loose) { const d = daySum(k); if (d) lines.push(`• ${dayLabel(k, p.raw[k], true)} — ${dot(s.pins[k] ? d.text : A.cut(d.text, 260))}`); }
    return lines;
}

export function sagaPrompt(type) {
    if (!A?.hasChat?.() || !on() || type === 'quiet' || type === 'impersonate') return '';
    let lines = [];
    try { lines = sagaLines(); } catch (e) { console.warn('[Life] хроника: заметка', e); }
    if (!lines.length) return '';
    return `[Раньше в истории — сжато, от давнего к недавнему (▬ арка, ▪ глава, • день, ◆ важное как есть); это было, персонажи это помнят — не противоречь и не пересказывай:\n${lines.join('\n')}]`;
}

// ───────────── вид: Мир → Дни, внизу ─────────────

export function sagaHtml() {
    if (!A?.hasChat?.()) return '';
    const c = cfg();
    const head = A.sec('Хроника', c.on ? 'дни → главы → арки' : 'выключена');
    const cfgRow = `<div class="lf-chips wrap">
        <button class="lf-chip${c.on ? ' on' : ''}" data-act="sg-on">${A.icon('power')} ${c.on ? 'идёт модели' : 'не идёт'}</button>
        ${[3, 5, 7].map(n => `<button class="lf-chip${c.per === n ? ' on' : ''}" data-act="sg-per" data-v="${n}">глава — ${n} ${A.plural(n, 'день', 'дня', 'дней')}</button>`).join('')}
        ${[3, 4, 6].map(n => `<button class="lf-chip${c.keep === n ? ' on' : ''}" data-act="sg-keep" data-v="${n}">главами — последние ${n}</button>`).join('')}
        <button class="lf-chip${c.chPrompt || c.arcPrompt ? ' on' : ''}" data-act="sg-prompts">${A.icon('pencil')} промпт сжатия${c.chPrompt || c.arcPrompt ? ' · свой' : ''}</button></div>`;
    if (!c.on) return `${head}${cfgRow}<div class="lf-hint">Выключена. Включишь («не идёт» → «идёт модели») — старые дни сами сложатся в главы, главы — в арки, и модель будет видеть всё прошлое сжато. Складывает дешёвая модель, по три главы за раз после поста: в длинном чате сначала догонит историю (запрос на каждые ${c.per} закрытых ${A.plural(c.per, 'день', 'дня', 'дней')}), дальше — один запрос на новую главу.</div>`;
    const p = plan();
    const s = M();
    const need = stale();
    const range = Object.fromEntries(collectDays().map(d => [d.key, d]));
    const dayRow = (k) => { const d = daySum(k); const r = range[k]; return `<div class="lf-sg-d${s.pins[k] ? ' pin' : ''}"><button data-act="sg-pin" data-k="${esc(k)}" title="${s.pins[k] ? 'сжимать как все' : 'не сжимать'}">${s.pins[k] ? '◆' : '◇'}</button><span><b>${esc(dayLabel(k, p.raw[k], true))}</b> ${d ? esc(A.cut(d.text, 150)) : '<i>итог дня ещё не собран</i>'}${r ? ` <button class="lf-sg-jump" data-act="jump" data-mes="${r.from}" title="посты дня">#${r.from}${r.to > r.from ? `–${r.to}` : ''}</button>` : ''}</span></div>`; };
    const card = (kind, id, keys, text, edited, ready) => {
        const rec = s[kind === 'arc' ? 'arcs' : 'ch'][id];
        const nh = Array.isArray(rec?.hist) ? rec.hist.length : 0;
        const sd = staleDaysOf(keys);
        return `<details class="lf-sg-c ${kind}"><summary><b>${kind === 'arc' ? '▬ Арка' : '▪ Глава'} · ${esc(span(keys, p.raw))}</b><span>${text ? esc(text) : ready ? '<i>ещё не собрана</i>' : '<i>ждёт итогов дней (Мир → Дни → «Собрать все дни»)</i>'}</span>${sd.length ? `<em class="lf-sg-stale">${A.icon('refresh')} посты ${sd.length > 1 ? `${sd.length} дней` : 'дня'} правили — устарела</em>` : ''}</summary>
        <div class="lf-chips wrap"><button class="lf-chip" data-act="sg-edit" data-kind="${kind}" data-id="${esc(id)}">${A.icon('pencil')} править</button><button class="lf-chip" data-act="sg-redo" data-kind="${kind}" data-id="${esc(id)}">${A.icon('refresh')} пересобрать</button>${text ? `<button class="lf-chip" data-act="sg-wish" data-kind="${kind}" data-id="${esc(id)}">${A.icon('sparkles')} с пожеланием</button>` : ''}${nh ? `<button class="lf-chip" data-act="sg-hist" data-kind="${kind}" data-id="${esc(id)}">🕘 ${nh}</button>` : ''}${sd.length ? `<button class="lf-chip on" data-act="sg-fix" data-kind="${kind}" data-id="${esc(id)}">${A.icon('refresh')} пересобрать дни и её</button>` : ''}${edited ? '<span class="lf-sg-ed">правлено руками — сама не перезапишется</span>' : ''}</div>
        ${keys.map(dayRow).join('')}</details>`;
    };
    const arcs = p.arcs.map(a => card('arc', a.id, a.keys, s.arcs[a.id]?.text || '', s.arcs[a.id]?.edited, a.ids.every(id => s.ch[id]))).join('');
    const chs = p.chapters.map(ch => card('ch', ch.id, ch.keys, s.ch[ch.id]?.text || '', s.ch[ch.id]?.edited, chReady(ch.keys))).join('');
    const loose = p.loose.length ? `<div class="lf-sg-loose"><small>Ещё не сложены в главу:</small>${p.loose.map(dayRow).join('')}</div>` : '';
    const empty = !arcs && !chs && !loose;
    return `${head}${cfgRow}
    ${empty ? '<div class="lf-hint">Пока всё прошлое помещается в «Последние дни». Когда дней станет больше, старые сами сложатся в главы, главы — в арки.</div>' : `<div class="lf-sg">${arcs}${chs}${loose}</div>`}
    ${need.length ? `<button class="lf-btn full" data-act="sg-run">${A.icon('refresh')} Собрать сейчас · ${need.length}</button>` : ''}
    <div class="lf-hint">◇ у дня — булавка «не сжимать»: его итог пойдёт модели как есть, на любой ступени. Свод (Мир → Свод) — отдельное большое досье, в каждый пост не уходит.</div>`;
}

const wishPrev = { kind: '', id: '', text: '', wish: '' };
function wishSheetSg(kind, id) {
    const s = M();
    const cur = s[kind][id]?.text || '';
    const ready = wishPrev.kind === kind && wishPrev.id === id && wishPrev.text;
    const dk = kind === 'arcs' ? 'arc' : 'ch';
    A.openSheet(`${A.icon('refresh')} ${kind === 'arcs' ? 'Арка' : 'Глава'} — с пожеланием`, `
        <div class="lf-field"><label>Что учесть</label><textarea data-in="sg-wish" rows="3" placeholder="оставь, кто кому что пообещал, и про шрам">${esc(wishPrev.kind === kind && wishPrev.id === id ? wishPrev.wish : '')}</textarea></div>
        <button class="lf-btn ${ready ? '' : 'primary '}full" data-act="sg-wish-go" data-kind="${dk}" data-id="${esc(id)}">${A.icon('sparkles')} ${ready ? 'Ещё вариант' : 'Собрать вариант'}</button>
        ${ready ? `<div class="lf-cmp"><div class="lf-ver now"><small>было</small><p>${esc(cur || '—')}</p></div><div class="lf-ver new"><small>новое</small><p>${esc(wishPrev.text)}</p></div></div>
        <div class="lf-actions"><button class="lf-btn primary" data-act="sg-wish-ok" data-kind="${dk}" data-id="${esc(id)}">${A.icon('check')} Взять новое</button><button class="lf-btn ghost" data-act="sg-wish-no" data-kind="${dk}" data-id="${esc(id)}">Оставить как было</button></div>` : ''}
        <div class="lf-hint">Прежний текст уйдёт в журнал версий — вернуть можно в любой момент.</div>`);
}

export async function sagaClick(act, el) {
    if (!act.startsWith('sg-')) return false;
    const c = cfg();
    const s = M();
    const kind = el.dataset.kind === 'arc' ? 'arcs' : 'ch';
    const id = el.dataset.id;
    switch (act) {
        case 'sg-on': c.on = !c.on; A.saveSettings(); break;
        case 'sg-per': c.per = Number(el.dataset.v); A.saveSettings(); break;
        case 'sg-keep': c.keep = Number(el.dataset.v); A.saveSettings(); break;
        case 'sg-pin': { const k = el.dataset.k; if (s.pins[k]) delete s.pins[k]; else s.pins[k] = true; A.saveMeta(); sagaAfterPost(); break; }
        case 'sg-run': await A.withBusy(el, async () => { const n = await runSaga({ max: 12 }); A.toast(last.err ? 'warning' : 'success', last.err ? esc(last.err) : n ? `Собрано: ${n}` : 'Всё уже собрано', '✦ Хроника', { timeOut: 3000 }); }, 'Собираю…'); break;
        case 'sg-redo': {
            const p = plan();
            const raw = p.raw;
            await A.withBusy(el, async () => {
                try {
                    if (kind === 'ch') {
                        const keys = p.keysOf[id] || [];
                        if (!chReady(keys)) throw new Error('у главы ещё не все итоги дней — Мир → Дни → «Собрать все дни»');
                        putStep('ch', id, { text: await buildChapter({ id, keys }, raw), sig: chSig(keys), at: Date.now() }, 'пересобрана руками');
                    } else {
                        const a = p.arcs.find(x => x.id === id);
                        if (a && !a.ids.every(x => s.ch[x])) throw new Error('у арки ещё не все главы собраны');
                        if (a) putStep('arcs', id, { text: await buildArc(a), sig: arcSig(a.ids), at: Date.now() }, 'пересобрана руками');
                    }
                    A.saveMeta();
                } catch (e) { A.toast('warning', esc(String(e?.message || e)), '✦ Хроника', { timeOut: 5000 }); }
            }, 'Собираю…');
            break;
        }
        // 0.89: журнал, пожелание, устаревшие дни, свой промпт
        case 'sg-hist': {
            const rec = s[kind][id] || {};
            const list = Array.isArray(rec.hist) ? rec.hist : [];
            const at = (t) => { try { const d = new Date(t); return `${d.getDate()}.${String(d.getMonth() + 1).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; } catch { return ''; } };
            A.openSheet(`🕘 ${kind === 'arcs' ? 'Арка' : 'Глава'} · версии`, `${rec.text ? `<div class="lf-ver now"><small>сейчас${rec.edited ? ' · правлено руками' : ''}${rec.back ? ' · вернулась из журнала' : ''}</small><p>${esc(rec.text)}</p></div>` : ''}
                ${list.map((h, n) => `<div class="lf-ver"><small>${esc(at(h.at))}${h.why ? ` · ушла: ${esc(h.why)}` : ''}</small><p>${esc(h.text)}</p><button class="lf-chip" data-act="sg-back" data-kind="${el.dataset.kind}" data-id="${esc(id)}" data-n="${n}">${A.icon('undo')} вернуть эту</button></div>`).join('') || '<div class="lf-empty small">Других версий нет.</div>'}`);
            return true;
        }
        case 'sg-back': {
            const rec = s[kind][id];
            const n = Number(el.dataset.n);
            const h = rec?.hist?.[n];
            if (!h) return true;
            const rest = rec.hist.filter((_, j) => j !== n);
            const old = String(rec.text || '').trim() ? [verOf(rec, 'вернула другую версию')] : [];
            s[kind][id] = { text: h.text, sig: rec.sig || h.sig, at: Date.now(), edited: true, hist: [...old, ...rest].slice(0, HIST) };
            A.saveMeta(); A.closeSheet();
            break;
        }
        case 'sg-wish': {
            if (wishPrev.kind !== kind || wishPrev.id !== id) Object.assign(wishPrev, { kind, id, text: '', wish: '' });
            wishSheetSg(kind, id);
            return true;
        }
        case 'sg-wish-go': {
            const p = plan();
            wishPrev.wish = (el.closest('.lf-sheet') || document).querySelector('[data-in="sg-wish"]')?.value?.trim() || '';
            await A.withBusy(el, async () => {
                try {
                    if (kind === 'ch' && !chReady(p.keysOf[id] || [])) throw new Error('у главы ещё не все итоги дней');
                    if (kind === 'ch') wishPrev.text = await buildChapter({ id, keys: p.keysOf[id] || [] }, p.raw, wishPrev.wish);
                    else { const a = p.arcs.find(x => x.id === id); if (a) wishPrev.text = await buildArc(a, wishPrev.wish); }
                    Object.assign(wishPrev, { kind, id });
                } catch (e) { A.toast('warning', esc(String(e?.message || e)), '✦ Хроника', { timeOut: 5000 }); }
            }, 'Собираю…');
            wishSheetSg(kind, id);
            return true;
        }
        case 'sg-wish-ok': {
            if (wishPrev.kind !== kind || wishPrev.id !== id || !wishPrev.text) return true;
            const p = plan();
            const sig = kind === 'ch' ? chSig(p.keysOf[id] || []) : (() => { const a = p.arcs.find(x => x.id === id); return a ? arcSig(a.ids) : ''; })();
            putStep(kind, id, { text: wishPrev.text, sig, at: Date.now() }, `пересобрана с пожеланием${wishPrev.wish ? `: ${wishPrev.wish.slice(0, 60)}` : ''}`);
            Object.assign(wishPrev, { kind: '', id: '', text: '', wish: '' });
            A.saveMeta(); A.closeSheet();
            break;
        }
        case 'sg-wish-no': Object.assign(wishPrev, { kind: '', id: '', text: '', wish: '' }); A.closeSheet(); return true;
        case 'sg-fix': {
            const p = plan();
            const keys = kind === 'ch' ? (p.keysOf[id] || []) : (p.arcs.find(x => x.id === id)?.keys || []);
            await A.withBusy(el, async () => {
                try { await redoDays(staleDaysOf(keys)); await runSaga({ max: 6 }); }
                catch (e) { A.toast('warning', esc(String(e?.message || e)), '✦ Хроника', { timeOut: 5000 }); }
            }, 'Собираю…');
            break;
        }
        case 'sg-prompts': {
            A.openSheet(`${A.icon('pencil')} Промпт сжатия`, `<div class="lf-hint">Пусто — встроенный. Ответ всё равно JSON {"text": …} — допишу сама, если в твоём промпте этого нет.</div>
                <div class="lf-field"><label>Глава (несколько дней → 3–5 предложений)</label><textarea rows="6" data-in="sg-chp" placeholder="${esc(CH_SYSTEM.split('\n')[0].slice(0, 160))}…">${esc(c.chPrompt)}</textarea></div>
                <div class="lf-field"><label>Арка (несколько глав → 2–3 предложения)</label><textarea rows="5" data-in="sg-arcp" placeholder="${esc(ARC_SYSTEM.split('\n')[0].slice(0, 160))}…">${esc(c.arcPrompt)}</textarea></div>
                <button class="lf-btn primary full" data-act="sg-prompts-save">${A.icon('check')} Сохранить</button>
                ${c.chPrompt || c.arcPrompt ? `<button class="lf-btn ghost full" data-act="sg-prompts-reset">${A.icon('undo')} Вернуть встроенные</button>` : ''}`);
            return true;
        }
        case 'sg-prompts-save': {
            const box = el.closest('.lf-sheet') || document;
            c.chPrompt = String(box.querySelector('[data-in="sg-chp"]')?.value || '').trim().slice(0, 4000);
            c.arcPrompt = String(box.querySelector('[data-in="sg-arcp"]')?.value || '').trim().slice(0, 4000);
            A.saveSettings(); A.closeSheet();
            break;
        }
        case 'sg-prompts-reset': c.chPrompt = ''; c.arcPrompt = ''; A.saveSettings(); A.closeSheet(); break;
        case 'sg-edit': {
            A.openSheet(`${A.icon('pencil')} ${kind === 'arcs' ? 'Арка' : 'Глава'}`, `<div class="lf-field"><textarea rows="7" data-in="sg-text">${esc(s[kind][id]?.text || '')}</textarea></div>
                <button class="lf-btn primary full" data-act="sg-save" data-kind="${el.dataset.kind}" data-id="${esc(id)}">${A.icon('check')} Сохранить</button>
                <div class="lf-hint">Правленое руками Летописец не перезапишет. «Пересобрать» — вернуть ему.</div>`);
            return true;
        }
        case 'sg-save': {
            const t = str((el.closest('.lf-sheet') || document).querySelector('[data-in="sg-text"]')?.value, 900);
            if (t) putStep(kind, id, { ...(s[kind][id] || {}), text: t, edited: true, at: Date.now() }, 'правка руками');
            else if (s[kind][id]) putStep(kind, id, { hist: s[kind][id].hist, at: Date.now() }, 'стёрта руками', true);
            A.saveMeta(); A.closeSheet();
            break;
        }
        default: return false;
    }
    A.updatePrompt(); A.render();
    return true;
}
