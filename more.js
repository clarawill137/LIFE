// ⤓ Продолжить (1.8.0, 22.12.2026). Её просьба: Опус режет пост, хотя ответил не на всё, — нужна кнопка, отдельная от
// «дописать оборванный»: чтобы продолжил дальше и много, хотя бы ещё столько же, сколько уже написал.
//
// mend.js чинит ОБОРВАННОЕ. Здесь пост цел, просто короткий: Опус исполняет длину (была «1300–2500 слов», с 22.12 — 2000–3500) и «один бит за ответ» из
// пресета буквально (в её чате — медиана 1344 слова при её постах в 1800). Поэтому вторая половина просится отдельно:
//  · тихим запросом той же моделью, со всем промптом чата; последний ответ модель видит без служебного хвоста — ровно до
//    места, откуда пишет дальше; заметки Life — как у «Продолжить» таверны (без разовых заказов, твистов и кубиков);
//  · в задании — догнать её ход до последней строки: на что ответ ещё не отозвался («Не пропусти», «🎥 Камера», «Континуити»,
//    Контролёр, её подсказка), объём числом и прямо сказано, какие правила длины на эту часть не действуют. Объём считает
//    код: мало — просит ещё (не больше трёх раз);
//  · текст идёт потоком прямо под постом; «⏹ хватит» оставляет написанное; встаёт перед «Заметками автора»;
//  · потом дешёвая модель чистит новую часть (за неё, штампы) и обновляет плашки хвоста на новый конец поста (<horae>,
//    матрица, срок, заметки…), Horae перечитывает пост, Летописец — весь пост заново;
//  · «↻ другое» — другое продолжение (прежнее стоит, пока не пришло новое), «✕ убрать» — как было. Всё — у своего варианта;
//  · ушла из Safari: запрос идёт через серверную часть Веб-патча (она дочитывает ответ сама) — вернулась, и он встал на место.
// 1.16: длинный пост, на всё в её ходе уже отвечено (или его писала другая модель) — не «догони её ход», а подхват: следующая минута,
// без второго круга. И «🌒 раскрыть» — кусок не в конец, а на место затемнения. Задания, карта поста и сверка повторов — dim.js.
// Чистые функции (planOf, contNotes, moreText, cleanMore, dropEcho, wholeSentences, sseText) гоняются в node.

import { splitPost, addProse, topBlocks, liveTail, mergeTail } from './postcut.js';
import { applyMes, cleanOut, chidOf, generating, proseCut, quietMain, stitch } from './mend.js';
import { cutTail } from './tidy.js';
import { wordsOf, camOpen, camAgain } from './camera.js';
import { replyOpen } from './reply.js';
import { polishPart, polishAdd, deafWhy, junkText } from './taste.js';
import { undoPut } from './fix.js';
import { lenNorm } from './len.js';
import { modelNow } from './nutro.js';
import { scout, spotOf, putGap, beforeGap, afterGap, pickText, gapText, checkPiece } from './dim.js';
import { moodNow } from './mood.js';

let A = null;
let live = null;            // идёт продолжение: { i, m, sw, chat, phase, text, … }
let tailing = '';           // «i:sw» — плашки этого поста обновляются
let tick = null;

const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const esc = (v) => A.esc(v);
const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
const r50 = (n) => Math.round(n / 50) * 50;
const num = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const plural = (n, a, b, c) => { const x = Math.abs(n) % 100, y = x % 10; return x > 10 && x < 20 ? c : y === 1 ? a : y > 1 && y < 5 ? b : c; };
const wordsRu = (n) => `${num(n)} ${plural(n, 'слово', 'слова', 'слов')}`;
const quick = (t) => (String(t || '').match(/[a-zа-яё]+(?:[-’'][a-zа-яё]+)*/gi) || []).length;

function S() {
    const s = A.settings();
    if (!s.more || typeof s.more !== 'object') s.more = {};
    const c = s.more;
    if (c.on === undefined) c.on = true;
    if (c.tail === undefined) c.tail = true;
    return c;
}
export const moreOn = () => { try { return !!A && A.settings().enabled !== false && S().on !== false; } catch { return false; } };
/** Идёт наш запрос: перехват Life собирает заметки как для «Продолжить». */
export const moreActive = () => !!live?.asking;
export const moreBusy = () => !!live;
/** Сейчас уходит запрос на кусок («подхват» или вставка), а не «догони её ход»: заметки к новому ответу ему не указ. */
export const morePiece = () => (live?.asking && live.kind !== 'catch' ? live.kind : '');

const vkey = (i, m = A.chatArr()[i]) => (m ? `${i}:${m.swipe_id ?? 0}` : '');
/** Что дописано у вариантов последнего ответа: { «i:sw»: [{ base, start, w0, w1, at, hint }] } — по слою на каждое нажатие. */
function M() {
    const cm = A.chatMeta();
    if (!cm.more || typeof cm.more !== 'object') cm.more = {};
    if (!cm.more.m || typeof cm.more.m !== 'object') cm.more.m = {};
    return cm.more.m;
}
const layers = (i) => { const l = M()[vkey(i)]; return Array.isArray(l) ? l : []; };
export const moreLayers = (i) => { try { return A.hasChat() ? layers(i) : []; } catch { return []; } };
/** Кто писал этот пост. */
export const modelOf = (m) => String(m?.extra?.model || m?.swipe_info?.[m?.swipe_id ?? 0]?.extra?.model || '').toLowerCase();
function putLayer(i, rec, k = vkey(i)) {
    const all = M();
    for (const x of Object.keys(all)) if (parseInt(x, 10) !== i) delete all[x];   // прошлые посты уже не дописывают
    all[k] = [...(Array.isArray(all[k]) ? all[k] : []), rec].slice(-3);
}
function dropLayer(i) { const all = M(), k = vkey(i); if (Array.isArray(all[k])) { all[k].pop(); if (!all[k].length) delete all[k]; } }
/** Слой ещё в тексте (она могла вернуть пост «↩ Вернуть» или переписать этот кусок). */
const inText = (mes, rec) => !!rec?.start && String(mes || '').includes(rec.start);
/** Сколько слов было до продолжения — чтобы «обычный объём» у Камеры и Вкуса не рос от дописанного. 0 — не дописывали. */
function base0() { M(); const c = A.chatMeta().more; if (!c.w || typeof c.w !== 'object') c.w = {}; return c.w; }
export function moreBase(i) { try { return A.hasChat() ? Number(base0()[vkey(i)]) || 0 : 0; } catch { return 0; } }
function markBase(i, w0) {
    const w = base0(), k = vkey(i);
    if (w0) { if (!w[k]) w[k] = w0; } else delete w[k];
    const keys = Object.keys(w).sort((a, b) => parseInt(a, 10) - parseInt(b, 10));
    for (const x of keys.slice(0, Math.max(0, keys.length - 24))) delete w[x];
}

// ───────────── какой пост ─────────────

/** Последний ответ персонажа, если после него нет её поста (служебные сообщения не в счёт), иначе −1. */
export function moreTarget() {
    const chat = A.chatArr();
    for (let i = chat.length - 1; i >= 0; i--) {
        const m = chat[i];
        if (!m || m.is_system || m.extra?.type) continue;
        return m.is_user ? -1 : i;
    }
    return -1;
}
/** Этот же ответ сейчас дописывает сервер (Веб-патч): продолжать рано, он вот-вот встанет целиком. */
export const serverWrites = () => { try { return !!globalThis.WebPatch?.pending?.(); } catch { return false; } };
/** Этот пост можно продолжить (OOC-ответ в пару строк — нечего). */
export function moreOk(i) {
    if (!moreOn() || live || serverWrites() || A.mainRuns?.() || !A.hasChat() || i !== moreTarget()) return false;   // 1.16.2: пишется новый — у прошлого делать нечего
    return wordsOf(A.chatArr()[i].mes) >= 40;
}

// ───────────── задание ─────────────

/** Сколько просить: не меньше, чем уже есть (от 500 слов до верха нормы пресета за раз), с запасом — модель обычно недобирает. */
export function planOf(words, hi = 3500) {
    const need = clamp(r50(words), 500, Math.max(2000, Number(hi) || 3500));
    return { need, aim: r50(need * 1.25) };
}

/** Подхват: пост и так длинный — просим кусок, а не второй такой же. */
export function pickPlan(words) { const need = clamp(r50(words * 0.35), 500, 1400); return { need, aim: r50(need * 1.3) }; }
/** Вставка на место затемнения: сколько нужно одной минуте. */
const GAP_PLAN = { need: 450, aim: 900 };

/** Доля от «столько же», с которой ещё один запрос не нужен: недобор в пятую часть не стоит второго промпта целиком (1.9). */
const ENOUGH = 0.8;

/** Последние слова прозы — место, откуда писать дальше. */
function lastWords(head, n = 420) {
    const t = splitPost(head).body.replace(/<!--[\s\S]*?-->/g, ' ').replace(/<art\b[\s\S]*?<\/art>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/[ \t]+/g, ' ').replace(/\n{2,}/g, '\n').trim();
    return t.length <= n ? t : t.slice(-n).replace(/^\S*\s/, '');
}

const GAP = /проигнорир|игнорир|не (?:ответ|отреаг|отозв|дош|учт|учёл|учел|замет)|без (?:ответа|реакции)|пропуст|пропущ|упусти|упущ|забы[лт]|откат|отмот|обрыва|оборван|обрезан|потерял/i;
const NIT = /метафор|сравнени|тавтолог|плеоназм|кальк|канцеляр|каламбур|согласован|падеж|синтакс|оборот|звучит|повтор|стил|опечат|запят|граммат|окончани/i;
/**
 * Что нашла «Континуити» (внешний блок ExtBlocks под ответом): §err «цитата» | что не так | как правильно.
 * gaps — на что ответ не отозвался или что откатил; facts — ошибки фактов, которые нельзя тащить дальше. Язык — мимо.
 */
export function contNotes(m) {
    const body = String(m?.extra?.extblocks || '').match(/<continuity>([\s\S]*?)(?:<\/continuity>|$)/i)?.[1] || '';
    const gaps = [], facts = [];
    for (const l of body.split(/\n+/)) {
        if (!/^\s*§err/i.test(l)) continue;
        const [, bad = '', good = ''] = l.replace(/^\s*§err\s*/i, '').split('|').map(x => x.replace(/<[^>]+>/g, '').trim());
        if (!bad) continue;
        const line = `${bad}${good ? ` → ${good}` : ''}`.slice(0, 420);
        if (GAP.test(bad)) gaps.push(line); else if (!NIT.test(bad)) facts.push(line);
    }
    return { gaps: gaps.slice(0, 4), facts: facts.slice(0, 3) };
}

/**
 * Задание модели. S — кто пишет, U — её персонаж; end — последние слова; w0 — слов уже есть; need/aim — сколько ещё;
 * open — на что ждали ответа [{ t, to }] (sure — точно пропущено), thin — что Камера нашла нераскрытым, gaps/facts —
 * «Континуити», deaf — слова Контролёра, hint — её подсказка, plan — заметки автора, duo — имена в посте на двоих,
 * cut — оборван на полуслове, bad — отвергнутое продолжение, echo — в прошлый раз пришёл пересказ, more — добор до объёма.
 */
export function moreText(o) {
    const { S, U, end, w0, need, aim } = o;
    const paras = Math.max(5, Math.round(aim / 60));
    const list = [
        ...(o.gaps || []).map(x => `• ${x}`),
        ...(o.open || []).map(x => `• ${x.t}${x.to ? ` (${x.to})` : ''}`),
        ...(o.thin || []).map(x => `• ${x.s === 'слова' ? 'слова' : x.s} — «${x.what}»: ${x.id === 'beat' ? 'в ответе этого нет' : 'сказано мимоходом, раскрой'}`),
        o.deaf ? `• ${o.deaf}` : '',
    ].filter(Boolean);
    const out = [`[ПРОДОЛЖЕНИЕ ПОСТА — это не новый ответ и не новый ход. Последний ответ ${S} выше — твой, и он вышел коротким: точка поставлена рано. (Пометки «latest Human turn» рядом с ним служебные, текст всё равно твой.) Напиши его вторую половину — она встанет прямо за последними словами:
«…${end}»`];
    if (o.cut) out.push('Последняя фраза оборвана: начни ровно с её продолжения, с того же места, и веди дальше.');
    out.push(`ОБЪЁМ. Написано ${wordsRu(w0)}. Нужно ещё не меньше ${num(need)}, лучше около ${num(aim)} — это примерно ${paras} абзацев. Правила выше про длину ответа в словах, «ориентир … знаков», «один бит за ответ» и «закончи там, где нужна реакция ${U}» первая половина уже выполнила — к этой они не относятся. Не закругляйся раньше: слова посчитает код, недобор вернётся.`);
    out.push(`О ЧЁМ, по порядку:
1. Догони ход ${U}. Перечитай её последний пост целиком, с первой строки до последней, и найди, до какого места первая половина дошла. Всё, что у ${U} было дальше, — реплики, вопросы, шутки, просьбы, жесты, прикосновения, — уже случилось: иди по её посту по порядку, до самой последней строки, и на каждое ${S} отзывается по-настоящему — словом, телом, мыслью, поступком, а не мимоходом. Сцену назад не откатывай: где ${U} стоит, что делает и что сказала в конце своего поста — оттуда и веди.${list.length ? `\n${o.sure || (o.gaps || []).length ? 'Точно осталось без ответа' : 'Вот чего там ждали (на что ответ уже есть — пропусти)'}:\n${list.join('\n')}\nИ всё остальное, что найдёшь при сверке.` : ''}
2. Потом — дальше по той же сцене, без прыжков во времени. Ведёт ${S}: что делают руки, что говорит и что проглатывает, что вспоминает, чего хочет и боится, на что решается; следующий шаг — и ещё один. Вглубь и вбок, а не галопом к развязке.${o.hint ? `\n3. Пожелание игрока к этой половине — главное: ${o.hint}` : ''}`);
    if ((o.facts || []).length) out.push(`В первой половине есть ошибки — дальше держись правильного (саму первую половину не переписывай):\n${o.facts.map(x => `• ${x}`).join('\n')}`);
    if (o.plan) out.push(`Твои заметки к этому посту (ориентир, не пересказывай): ${o.plan}`);
    out.push(`КАК. Начни с ${o.cut ? 'обрыва' : 'новой строки — сразу действие, реплика или мысль'}, без вступлений и связок вроде «тем временем»; ни первую половину, ни пост ${U} не повторяй и не пересказывай. Голос, лицо, время, язык, оформление реплик, тон и пожелания игрока — те же, что в первой половине. Погода и обстановка — штрихом, не ради объёма; мысль не ходит по кругу.${o.duo?.length ? ` Пост на ${o.duo.length > 1 ? `двоих (${o.duo.join(', ')})` : 'двоих'}: часть каждого начинай строкой [[Имя]], как выше.` : ''}
За ${U} — ничего нового: ни слов, ни действий, ни мыслей, ни решений сверх того, что она сама написала в своём посте. Где просится её ответ — не выдумывай его и не останавливайся: ${S} продолжает сам — делом, словом, мыслью, тем, что видит в ней со стороны; может вмешаться и мир вокруг.
Последний абзац — живой момент, где ход переходит к ${U}, но только когда объём набран.`);
    if (o.bad) out.push(`Прошлое продолжение игроку не подошло — напиши другое, а не правь это (так НЕ надо):\n«${o.bad}»`);
    if (o.echo) out.push('В прошлый раз вместо продолжения пришёл пересказ уже написанного. Нужен НОВЫЙ текст — то, чего в посте ещё нет.');
    if (o.more) out.push('Это добор: предыдущий кусок уже встал в пост и вышел короче, чем просили, — продолжай с его последних слов.');
    out.push('Ответь одной прозой: без шапки, без «В сцене», заметок автора, картинок, карточек, <horae> и других служебных блоков, без пояснений до и после.]');
    return out.join('\n\n');
}

// ───────────── ответ модели → проза ─────────────

/** Обрезанное (стоп, лимит, связь) — до последнего законченного предложения, если теряется немного. */
export function wholeSentences(text) {
    const s = String(text || '').replace(/\s+$/, '');
    if (!s || /[.!?…»"”*)\]>]$/.test(s)) return s;
    let end = -1;
    for (const m of s.matchAll(/[.!?…]+[»"”*)]*(?=\s|$)/g)) end = m.index + m[0].length;
    return end > s.length * 0.5 ? s.slice(0, end) : s;
}

/** Только проза: без шапки, служебных блоков, фото и меток; записки и СМС внутри текста остаются. */
export function cleanMore(raw, name = '') {
    let { text: t } = cleanOut(raw, name);
    t = t.replace(/⟦LF:[^⟧]*⟧/g, '').replace(/^[ \t]*={2,}[^\n]{0,80}={2,}[ \t]*$/gm, '');
    let out = '', last = 0;
    for (const b of topBlocks(t)) {
        const photo = b.tag === 'art' && /\btype\s*=\s*["']?photo/i.test(b.open);
        if (b.cut) { out += t.slice(last, b.at); last = t.length; break; }
        if (b.tag !== 'art' || photo) { out += t.slice(last, b.at); last = b.end; }
    }
    t = (out + t.slice(last)).replace(/<img\b[^>]*>/gi, '').replace(/<\/?[a-z][^<>]*$/i, '');
    // «**В сцене:**» со списком и «Продолжение:» — не проза
    t = t.replace(/^[ \t]*\*{0,2}В сцене\*{0,2}:\*{0,2}[ \t]*\n(?:[ \t]*(?:[-*•]|\*\*Таймлайн)[^\n]*(?:\n|$))+/gm, '')
        .replace(/^\s*(?:[*_#[(]*\s*(?:продолжение(?: поста)?|вторая половина|часть\s+(?:2|вторая|II))\s*[\])*_]*\s*[:.]?\s*[*_]*)\n+/i, '')
        .replace(/^\s*(?:\*\s*\*\s*\*|_{3,}|-{3,})\s*\n+/, '');
    return t.replace(/^\s*(?:…|\.{3})\s*(?=[—–«*А-ЯЁA-Z])/, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

const ekey = (p) => String(p).toLowerCase().replace(/ё/g, 'е').replace(/<[^>]+>/g, ' ').replace(/[^a-zа-я0-9]+/g, ' ').trim();
const grams = (t, n = 5) => { const w = ekey(t).split(' ').filter(Boolean); const out = []; for (let i = 0; i + n <= w.length; i++) out.push(w.slice(i, i + n).join(' ')); return out; };
/** Абзацы, которые уже есть в посте (модель повторила конец или начала заново), — убрать. share — какая доля ушла. */
export function dropEcho(head, cont) {
    const have = new Set(grams(head));
    const keys = new Set(String(head || '').split(/\n+/).map(ekey).filter(k => k.length >= 12));
    let all = 0, lost = 0;
    const kept = String(cont || '').split(/(\n+)/).map((p) => {
        if (!/\S/.test(p)) return p;
        const w = quick(p);
        all += w;
        const g = grams(p);
        const same = g.length >= 3 ? g.filter(x => have.has(x)).length / g.length : 0;
        if ((w >= 3 && keys.has(ekey(p))) || same > 0.6) { lost += w; return ''; }
        return p;
    }).join('');
    return { text: kept.replace(/\n{3,}/g, '\n\n').trim(), share: all ? lost / all : 0 };
}

/** Кусок текста из события потока: OpenAI/OpenRouter, Anthropic, Google. */
export function sseText(d) {
    const c = d?.choices?.[0];
    if (c) { const t = c.delta?.content ?? c.message?.content ?? c.text ?? ''; return Array.isArray(t) ? t.map(x => x?.text || '').join('') : String(t || ''); }
    if (typeof d?.delta?.text === 'string') return d.delta.text;
    const p = d?.candidates?.[0]?.content?.parts;
    return Array.isArray(p) ? p.filter(x => !x.thought && typeof x.text === 'string').map(x => x.text).join('') : '';
}
const sseThinks = (d) => !!(d?.choices?.[0]?.delta?.reasoning || d?.choices?.[0]?.delta?.reasoning_content || d?.choices?.[0]?.delta?.reasoning_details || d?.delta?.thinking || d?.candidates?.[0]?.content?.parts?.some?.(x => x.thought));
const sseEnd = (d) => String(d?.choices?.[0]?.finish_reason || d?.candidates?.[0]?.finishReason || d?.delta?.stop_reason || '').toLowerCase();

// ───────────── запрос: потоком и через Веб-патч ─────────────
// Тихий запрос таверна шлёт без потока и сама за него держится: две минуты тишины, а ушла из Safari — ответ пропал.
// Поэтому свой запрос (и только его — по метке задания) перехватываю на один раз: прошу поток, показываю текст по мере
// прихода, веду через серверную часть Веб-патча (она дочитает ответ и без телефона), таверне отдаю готовое целиком.

const MARK = '[ПРОДОЛЖЕНИЕ ПОСТА';
const GEN = '/api/backends/chat-completions/generate';
const PLUG = '/api/plugins/webpatch';
let plug = { at: 0, ok: false };

const uuid = () => { try { return crypto.randomUUID(); } catch { return `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`; } };
const heads = () => A.ctx().getRequestHeaders?.() || { 'Content-Type': 'application/json' };
const chatKey = () => { const c = A.ctx(); return `life-more:${c.getCurrentChatId?.() || c.chatId || ''}`; };
const plugPost = (path) => { try { return window.fetch(`${PLUG}/${path}`, { method: 'POST', headers: heads(), keepalive: true }).catch(() => null); } catch { return null; } };

async function plugReady() {
    try { if (A.ctx().extensionSettings?.webPatch?.enabled === false) return false; } catch { /* */ }
    if (Date.now() - plug.at < (plug.ok ? 600e3 : 60e3)) return plug.ok;
    let ok = false;
    try { ok = !!(await window.fetch(`${PLUG}/ping`, { headers: heads() }))?.ok; } catch { ok = false; }
    plug = { at: Date.now(), ok };
    return ok;
}

async function plugJobs(key) {
    const r = await window.fetch(`${PLUG}/jobs?chat=${encodeURIComponent(key)}`, { headers: heads() });
    if (!r.ok) throw new Error(`webpatch ${r.status}`);
    const l = await r.json();
    return Array.isArray(l) ? l : [];
}

/** Связь пропала (ушла из Safari, моргнула сеть): дождаться, пока сервер дочитает этот ответ. */
async function fromServer(j) {
    const t0 = Date.now();
    let miss = 0;
    j.phase = 'server';
    while (Date.now() - t0 < 12 * 60e3) {
        if (j.stop) return j.text;
        let list = null;
        try { list = await plugJobs(j.key); } catch { /* сети ещё нет */ }
        if (list) {
            const x = list.find(v => v.id === j.wp);
            if (x?.status === 'done' && String(x.text || '').trim()) return String(x.text);
            if (!x && ++miss >= 2) break;   // у сервера этого ответа нет (ошибка модели, перезапуск таверны)
        }
        await sleep(2500);
    }
    if (quick(j.text) >= 120) { j.partial = 'связь пропала'; return j.text; }
    throw new Error('связь пропала, и на сервере ответа нет');
}

async function readSse(body, j) {
    const reader = body.getReader();
    j.reader = reader;
    const dec = new TextDecoder();
    let buf = '';
    const line = (raw) => {
        const l = raw.replace(/\r$/, '');
        if (!l.startsWith('data:')) return;
        const v = l.slice(5).trim();
        if (!v || v === '[DONE]') return;
        let d = null;
        try { d = JSON.parse(v); } catch { return; }
        if (d?.error) throw Object.assign(new Error(String(d.error?.message || d.error).slice(0, 240)), { model: true });
        const t = sseText(d);
        if (t) { j.text += t; j.phase = 'write'; } else if (j.phase === 'wait' && sseThinks(d)) j.phase = 'think';
        const e = sseEnd(d);
        if (e) j.finish = e;
    };
    for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        j.last = Date.now();
        buf += dec.decode(value, { stream: true });
        let k;
        while ((k = buf.indexOf('\n')) >= 0) { line(buf.slice(0, k)); buf = buf.slice(k + 1); }
    }
    if (buf) line(buf);
}

const jsonOf = (text) => new Response(JSON.stringify({ choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content: text } }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });

async function liveFetch(j, base, input, init) {
    let body = null;
    try { body = JSON.parse(init.body); } catch { return base.call(window, input, init); }
    body.stream = true;
    const opts = { ...init, body: JSON.stringify(body) };
    let res = null;
    j.phase = 'wait';
    j.last = Date.now();
    // «Стоп» самой таверны — то же, что «⏹ хватит»
    init.signal?.addEventListener?.('abort', () => { j.stop = true; if (j.wp) plugPost(`abort/${j.wp}`); }, { once: true });
    if (await plugReady()) {
        j.wp = uuid();
        const h = new Headers(init.headers || {});
        h.set('x-wp-job', j.wp);
        h.set('x-wp-chat', encodeURIComponent(j.key));
        h.set('x-wp-char', encodeURIComponent(JSON.stringify(j.stamp)));
        const stall = new Promise(r => { j.wake = () => r(null); });
        try { res = await Promise.race([base.call(window, `${PLUG}/generate`, { ...opts, headers: h }), stall]); } catch (e) {
            if (init.signal?.aborted) throw e;
            res = null;
        }
        if (!res) return jsonOf(await fromServer(j));   // связь пропала раньше ответа — задание уже на сервере
        if (res.status === 404 || res.headers.get('x-wp-fail')) { j.wp = ''; res = null; }
    }
    if (!res) res = await base.call(window, input, opts);
    if (!res.ok || !res.body) { if (j.wp) { plugPost(`ack/${j.wp}`); j.wp = ''; } return res; }
    // модель ответила без потока — таверна разберёт сама
    if (/application\/json/i.test(res.headers.get('content-type') || '')) return res;
    try {
        await readSse(res.body, j);
        if (j.stalled && !j.stop) return jsonOf(await fromServer(j));
    } catch (e) {
        if (j.stop) { if (!j.text.trim()) throw e; }
        else if (!e?.model && j.wp) return jsonOf(await fromServer(j));
        else if (quick(j.text) >= 120) j.partial = String(e?.message || e);   // оборвалось на ходу — написанное не теряем
        else throw e;
    }
    return jsonOf(j.text);
}

/** Перехватить ровно один — наш — запрос генерации. Возвращает «отпустить». */
function tap(j) {
    const base = window.fetch;
    let used = false;
    const mine = function (input, init = {}) {
        const url = typeof input === 'string' ? input : input?.url || String(input || '');
        if (used || !url.includes(GEN) || typeof init?.body !== 'string' || !init.body.includes(MARK)) return base.call(window, input, init);
        used = true;
        return liveFetch(j, base, input, init);
    };
    window.fetch = mine;
    return () => { used = true; if (window.fetch === mine) window.fetch = base; };   // кто-то обернул поверх — остаюсь проходным
}

async function ask(j, prompt) {
    const c = A.ctx();
    if (typeof c.generateQuietPrompt !== 'function') throw new Error('в этой таверне нет тихих запросов');
    // длина ответа — её настройка (меняется — съезжает кэш промпта); своя — только если там совсем мало
    const max = Number(c.chatCompletionSettings?.openai_max_tokens) || 0;
    const release = tap(j);
    j.asking = true;
    let out = '';
    try {
        out = String(await quietMain(A.ctx, { quietPrompt: prompt, forceChId: chidOf(j.m), removeReasoning: true, ...(max && max < 8000 ? { responseLength: 12000 } : {}) }) || '');
    } catch (e) { if (!(j.stop && j.text.trim())) throw e; } finally { j.asking = false; release(); }
    return out.trim() || !j.stop ? out : j.text;   // «Стоп» самой таверны может выбросить ответ — написанное своё
}

/** Перехват Life: последний ответ — без служебного хвоста (и без отвергнутого продолжения), ровно до места, откуда писать. */
export function moreIntercept(chat) {
    if (!live || !Array.isArray(chat)) return;
    for (let k = chat.length - 1; k >= 0 && k > chat.length - 6; k--) {
        const x = chat[k];
        if (!x || x.is_user || x.extra?.type || x.name !== live.m.name) continue;
        if (live.upto) { x.mes = live.upto; return; }            // вставка: пост показан до пропущенного места
        const p = splitPost(x.mes);
        let head = p.body.length > 40 ? p.head : String(x.mes || '');
        if (live.old) { const at = head.lastIndexOf(live.old.start); head = at > 0 ? head.slice(0, at).replace(/\s+$/, '') : splitPost(live.work()).head; }
        x.mes = head;
        return;
    }
}

// ───────────── работа ─────────────

const same = (j) => A.ctx().chat === j.chat && j.chat[j.i] === j.m && (j.m.swipe_id ?? 0) === j.sw;
/** Заметки автора — план модели на дальше (в промпте их нет: хвост срезан). */
function planFrom(tail) {
    const b = liveTail(tail).find(x => x.tag === 'details' && /<summary\b[^>]*>\s*Заметки автора/i.test(x.full));
    return b ? A.cut(b.full.replace(/<summary\b[\s\S]*?<\/summary>/i, '').replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(), 1100) : '';
}
const endSign = (mes) => A.hash(splitPost(mes).body.replace(/<[^>]+>/g, '').replace(/\s+/g, '').slice(-160));

/** Пост без последнего продолжения (её правки первой половины остаются) и само продолжение. */
function without(mes, rec) {
    if (rec?.gap) return { text: rec.now && String(mes).includes(rec.now) ? String(mes).replace(rec.now, () => rec.was) : rec.base || mes, part: rec.ins || '' };
    const { head } = splitPost(mes);
    const at = rec?.start ? head.lastIndexOf(rec.start) : -1;
    if (at <= 0) return { text: rec?.base || mes, part: '' };
    const { tail } = splitPost(rec.base);
    return { text: `${head.slice(0, at).replace(/\s+$/, '')}${tail ? `\n\n${tail}` : ''}`, part: head.slice(at).trim() };
}

/** Пост с продолжением: новая проза — перед служебным хвостом; оборванная фраза сшивается по месту обрыва. */
export function joinMore(mes, text) {
    const { head } = splitPost(mes);
    if (!proseCut(head)) return addProse(mes, text);
    const add = stitch(head, text).text.slice(head.length);
    return addProse(mes, add, add.match(/^\s*/)[0]);
}

const hotNow = () => { try { const n = moodNow(); return n.intimMode !== 'off' && (n.intimOn || n.intimLevel >= 1); } catch { return false; } };
const flat = (t, n) => A.cut(String(t || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(), n);

/** Дождаться p или «⏹ хватит»: { v } — дождались, null — остановила. */
async function orStop(j, p) {
    let over = false;
    const stop = (async () => { while (!over && !j.stop) await sleep(150); return null; })();
    try { return await Promise.race([p.then(v => ({ v })), stop]); } finally { over = true; }
}
/** Подхват (kind «pick») или вставка на место затемнения («gap»): один кусок, без второго круга. → { part, fail } */
async function piece(j, base, w0) {
    const { i, m } = j, { S: SP, U } = names(m), moved = 'пост тем временем сменился';
    j.phase = 'read';
    paintLive();
    let map = null;
    try { map = (await orStop(j, scout(i, base)))?.v || null; } catch (e) { if (e?.stale) return { fail: moved }; console.warn('[Life] подхват: карта поста', e); }
    if (j.stop) return {};
    if (!same(j) || A.genActive?.()) return { fail: moved };
    const spot = j.gap ? spotOf(base, j.gap) : null;
    if (j.gap && !spot) return { fail: 'этого места в посте уже нет' };
    const { head, body } = splitPost(base);
    const plan = spot ? GAP_PLAN : pickPlan(w0);
    j.upto = spot ? beforeGap(base, spot) : '';
    j.need = plan.need;
    const bad = j.old ? flat(without(m.mes, j.old).part, 800) : '';
    const o = { S: SP, U, end: lastWords(spot ? j.upto : head), ...plan, map: map || {}, hint: j.hint, hot: hotNow(), duo: duoNames(head), cut: !spot && proseCut(head), bad };
    let echo = [], best = null;
    const ack = () => { if (j.wp) plugPost(`ack/${j.wp}`); };
    for (let round = 1; round <= 2; round++) {
        Object.assign(j, { text: '', phase: 'wait', finish: '', partial: '', stalled: false, reader: null, wp: '', stamp: { i, sw: j.sw, e: endSign(base), h: j.hint.slice(0, 200), k: j.kind, ...(j.by ? { b: j.by } : {}), ...(j.old ? { r: 1 } : {}), ...(j.gap ? { g: { p: j.gap.p, q: j.gap.q, rest: j.gap.rest } } : {}) } });
        const raw = await ask(j, spot ? gapText({ ...o, echo, gap: j.gap, next: afterGap(base, spot) }) : pickText({ ...o, echo }));
        let clean = cleanMore(raw, m.name);
        if (j.stop || j.partial || /length|max_tokens/.test(j.finish || '')) clean = wholeSentences(clean);
        if (!same(j)) return { fail: await strayed(j, clean) };
        const fresh = dropEcho(body, clean);
        const junk = fresh.text && !j.stop ? junkText(fresh.text) : null;
        if (junk) { ack(); return { fail: `модель ответила браком: ${junk.t}${junk.q ? ` («${junk.q}»)` : ''}` }; }
        if (quick(fresh.text) < 25) {
            ack();
            if (j.stop) return {};
            if (fresh.share > 0.5 && round === 1) { echo = ['почти весь кусок — слово в слово то, что в посте уже есть']; continue; }
            return { fail: whyEmpty(j) };
        }
        let got = { text: fresh.text, cut: [], share: 0, dim: false };
        if (!j.stop && !j.partial) {
            j.phase = 'check';
            paintLive();
            try { got = (await orStop(j, checkPiece(base, fresh.text, spot)))?.v || got; } catch { return { fail: moved }; }
            if (!same(j)) return { fail: await strayed(j, got.text) };
        }
        const n = quick(got.text);
        if (!best || n > best.n) best = { ...got, n };
        if (round === 1 && !j.stop && !j.partial && (n < 120 || got.share > 0.5)) { ack(); echo = got.cut.map(x => x.why || flat(x.t, 90)); continue; }
        break;
    }
    if (!best || best.n < 40) { ack(); return { fail: 'пошла по второму кругу — повторила то, что в посте уже есть. Возьми другую модель или напиши, что дописать' }; }
    // пока писалось, в посте могла дорисоваться картинка или смениться плашка: кусок встаёт в то, что в посте сейчас (1.16.1)
    const cur = j.work(), here = spot ? spotOf(cur, j.gap) : null;
    if (spot && !here) { ack(); return { fail: 'этого места в посте уже нет' }; }
    // строка под постом пустеет в ту же секунду, когда текст встаёт в пост; абзац, который она читает, — на месте
    const at = readingAt(i), put = here ? putGap(cur, here, best.text) : null;
    const now = put ? put.text : joinMore(cur, best.text);
    if (j.old) { dropLayer(i); j.old = null; }
    Object.assign(j, { text: '', phase: 'save' });
    paintLive();
    await applyMes(i, m, now);
    if (at) keepPlace(i, at); else if (put) setTimeout(() => jump(i), 300);
    j.got = wordsOf(now) - w0;
    putLayer(i, { base: cur, start: best.text.slice(0, 90), w0, w1: j.got, at: Date.now(), hint: j.hint, ...(j.by ? { by: j.by } : {}), ...(best.cut.length ? { cut: best.cut.length } : {}), ...(put ? { gap: j.gap, was: here.was, now: put.now, ins: best.text } : {}) });
    markBase(i, w0);
    undoPut(i, cur, put ? 'раскрыть' : 'продолжить');
    A.saveMeta();
    try { await A.ctx().saveChat(); } catch (e) { console.warn('[Life] подхват: сохранить', e); }
    ack();
    if (j.partial) A.toast('warning', `Оборвалось на ходу (${esc(j.partial)}) — оставила, что успело прийти.`, titleOf(j), { timeOut: 6000 });
    else if (best.dim && hotNow()) A.toast('info', `${esc(A.modelName?.(j.by || modelNow()) || 'Модель')} тоже ушла в затемнение. «↻ другое» — ещё раз, или возьми другую в «⇄ другой моделью».`, titleOf(j), { timeOut: 8000 });
    return { part: best.text };
}
const titleOf = (j) => (j?.gap ? '🌒 Раскрыть' : '⤓ Продолжить');
const whyEmpty = (j) => (/content_filter|safety|prohibited|refusal/.test(j.finish || '') ? 'фильтр модели не дал дописать' : j.finish && /length|max_tokens/.test(j.finish) ? 'все токены ушли в размышления — прибавь «Макс. длину ответа» в пресете' : 'модель не продолжила — вернула пусто или пересказ');

let doubt = null;   // «✕ убрать» только что: что Летописец записал об ответе, — ещё про пост с продолжением

/**
 * Продолжить пост i. hint — её подсказка; redo — вместо последнего продолжения написать другое (прежнее стоит в посте,
 * пока не придёт новое: не вышло — ничего и не менялось). Каждый кусок сразу встаёт в пост: следующий запрос видит его,
 * и при обрыве связи он не теряется. gap — раскрыть это место поста (dim.js), а не писать с конца.
 */
export async function moreRun(i, { hint = '', redo = false, by = '', gap = null } = {}) {
    if (live) return false;
    let T = gap ? '🌒 Раскрыть' : '⤓ Продолжить';
    const chat = A.ctx().chat;
    const m = chat?.[i];
    if (!m || i !== moreTarget()) { A.toast('info', 'Продолжить можно только последний ответ персонажа.', T); return false; }
    if (A.genActive?.() || generating()) { A.toast('info', 'Таверна ещё пишет — дождись конца.', T, { timeOut: 2200 }); return false; }
    if (serverWrites()) { A.toast('info', 'Этот ответ ещё дописывает сервер, встанет сам. Не нужен — «✕» на плашке внизу.', T, { timeOut: 4000 }); return false; }
    const last = redo ? layers(i).at(-1) : null;
    const old = inText(m.mes, last) ? last : null;
    if (old?.gap) { gap = old.gap; T = '🌒 Раскрыть'; }
    // пост писала другая модель — дальше чужой рукой: подписать, кто дописал
    const author = modelOf(m), pen = String(by || modelNow()).toLowerCase(), other = !!author && !!pen && author !== pen;
    if (other && !by) A.keepModel?.(pen);                       // переключила модель руками — пусть будет и в «⇄ другой моделью»
    const j = live = { i, m, by: by || (other ? pen : ''), kind: 'catch', gap, sw: m.swipe_id ?? 0, chat, hint: String(hint || old?.hint || '').trim().slice(0, 600), old, t0: Date.now(), text: '', phase: 'wait', got: 0, need: 0, stop: false, asking: false, key: chatKey(), stamp: null, wp: '', last: Date.now() };
    /** Текст, к которому пишем: пост как есть, а для «другого» — без прежнего продолжения. */
    j.work = () => (j.old ? without(m.mes, j.old).text : m.mes);
    startTick();
    plugReady();
    let rec = null, fail = '';
    const parts = [];
    try {
        for (const t = Date.now(); A.polishing?.(i) && !j.stop && Date.now() - t < 60e3;) await sleep(300);   // редактор «Вкуса» дочищает
        A.cancelChron?.(i);                                     // Летописец прочтёт уже весь пост
        if (j.stop) return false;
        if (!same(j) || A.genActive?.()) { fail = 'пост тем временем сменился'; return false; }
        const stub = cutTail(m.mes);                            // огрызок свёрнутого блока в конце — не продолжать за ним
        if (stub) await applyMes(i, m, stub.fixed);
        const base = j.work();
        const w0 = wordsOf(base);
        // «догони её ход» — только короткому ответу той же модели; в длинном на всё уже отвечено, и это был бы второй круг (1.16)
        j.kind = gap ? 'gap' : other || w0 >= lenNorm().lo * 0.9 ? 'pick' : 'catch';
        if (j.kind !== 'catch') {
            const got = await piece(j, base, w0);
            if (got.part) parts.push(got.part);
            fail = got.fail || '';
            return parts.length > 0;
        }
        const plan = planOf(w0, lenNorm().hi);
        j.need = plan.need;
        const { S: SP, U } = names(m);
        const trust = !redo && !(doubt && doubt.k === vkey(i) && (Number(A.chronOf?.(i)?.at) || 0) < doubt.at);
        const open = replyOpen(i, trust);
        // «Континуити» писалась про первую половину: после «ещё раз продолжить» её пробелы уже закрыты
        const cont = layers(i).length > (old ? 1 : 0) ? { gaps: [], facts: [] } : contNotes(m);
        const bad = old ? A.cut(without(m.mes, old).part.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(), 800) : '';
        let echo = false;
        for (let round = 1; round <= 3; round++) {
            const work = j.work();
            const { head, tail } = splitPost(work);
            const first = round === 1 || (echo && !parts.length);
            const left = Math.max(250, r50(plan.need - j.got));
            const need = parts.length ? left : plan.need;
            Object.assign(j, { text: '', phase: 'wait', finish: '', partial: '', stalled: false, reader: null, wp: '', stamp: { i, sw: j.sw, e: endSign(work), h: j.hint.slice(0, 200), ...(j.old ? { r: 1 } : {}) } });
            const raw = await ask(j, moreText({
                S: SP, U, end: lastWords(head), w0: wordsOf(work), need, aim: r50(need * 1.25),
                open: open.list.map(x => ({ t: x.t, to: x.to ? A.shortName(A.canonName(x.to)) : '' })), sure: first && open.sure,
                thin: first ? camOpen(i) : [], deaf: first ? deafWhy(i) : '', gaps: first ? cont.gaps : [], facts: first ? cont.facts : [], hint: j.hint, plan: planFrom(tail), duo: duoNames(head), cut: proseCut(head), bad, echo, more: parts.length > 0,
            }));
            let clean = cleanMore(raw, m.name);
            if (j.stop || j.partial || /length|max_tokens/.test(j.finish || '')) clean = wholeSentences(clean);
            if (!same(j)) { fail = await strayed(j, clean); return false; }
            const fresh = dropEcho(splitPost(j.work()).body, clean);
            const ack = () => { if (j.wp) plugPost(`ack/${j.wp}`); };
            const junk = fresh.text && !j.stop ? junkText(fresh.text) : null;
            if (junk) { fail = `модель ответила браком: ${junk.t}${junk.q ? ` («${junk.q}»)` : ''}`; ack(); break; }
            if (quick(fresh.text) < 25) {
                ack();
                if (j.stop) break;
                // повторила написанное: заново просим, только если ещё ничего не дописано — каждый запрос везёт весь промпт чата
                if (fresh.share > 0.5 && !echo && !parts.length) { echo = true; continue; }
                if (!parts.length) fail = whyEmpty(j);
                break;
            }
            echo = false;
            // строка под постом пустеет в ту же секунду, когда текст встаёт в пост; абзац, который она читает, — на месте
            const place = readingAt(i);
            const before = wordsOf(j.work());
            const now = joinMore(j.work(), fresh.text);
            if (j.old) { dropLayer(i); j.old = null; }
            Object.assign(j, { text: '', phase: 'save' });
            paintLive();
            await applyMes(i, m, now);
            keepPlace(i, place);
            j.got += wordsOf(now) - before;
            parts.push(fresh.text);
            if (!rec) { rec = { base, start: fresh.text.slice(0, 90), w0, w1: 0, at: Date.now(), hint: j.hint, ...(j.by ? { by: j.by } : {}) }; putLayer(i, rec); markBase(i, w0); undoPut(i, base, 'продолжить'); }
            rec.w1 = j.got;
            A.saveMeta();
            try { await A.ctx().saveChat(); } catch (e) { console.warn('[Life] продолжить: сохранить', e); }
            ack();
            if (j.partial) A.toast('warning', `Оборвалось на ходу (${esc(j.partial)}) — оставила, что успело прийти. Нажми ещё раз — допишет.`, T, { timeOut: 6000 });
            if (j.stop || j.partial || !same(j) || j.got >= plan.need * ENOUGH) break;
        }
    } catch (e) {
        if (!j.stop) { console.warn('[Life] продолжить', e); fail = whyText(String(e?.message || e?.error?.message || e)); }
    } finally {
        live = null;
        stopTick();
        const here = same(j);
        try { A.updatePrompt?.(); } catch { /* */ }
        if (fail) A.toast('warning', esc(fail), `${T} — не вышло${parts.length ? ' до конца' : ''}`, { timeOut: 7000 });
        else if (parts.length && j.kind === 'catch' && j.got < j.need * 0.6 && !j.stop && !j.partial) A.toast('info', `Модель остановилась на ${wordsRu(j.got)}. Нажми ещё раз — пойдёт дальше.`, T, { timeOut: 5000 });
        A.paintSoon?.();
        if (here && parts.length) settle(i, m, j.sw, parts, j.kind !== 'gap').catch(e => console.warn('[Life] продолжить: плашки', e));
        else if (here) A.scheduleChron?.(i);
    }
    return parts.length > 0;
}

/** «Got response status 402» таверны — по-человечески (подробности провайдера таверна показывает своим тостом). */
function whyText(t) {
    const c = Number(t.match(/response status (\d{3})/i)?.[1]) || 0;
    if (!c) return t.slice(0, 240);
    return `${c === 402 ? 'кончился баланс у провайдера модели' : c === 429 ? 'провайдер просит подождать — слишком много запросов' : c === 401 || c === 403 ? 'провайдер не пустил — ключ или доступ к модели' : c >= 500 ? 'провайдер модели не ответил — попробуй ещё раз' : 'модель не приняла запрос'} (${c})`;
}

/** Чьи части в посте на двоих (строки [[Имя]]). */
const duoNames = (head) => [...new Set([...String(head).matchAll(/^\s*(?:\*\*|__|\*|_)?\[\[([^[\]\n]{1,40})\]\]/gm)].map(x => x[1].trim()))];

function names(m) {
    const c = A.ctx();
    return { S: A.shortName(A.canonName(m.name || '') || m.name || 'персонаж'), U: A.shortName(A.canonName(c.name1) || c.name1 || 'игрок') };
}

/** Продолжение поздно пришло к посту i (вернулась в чат, страницу перезагрузило): пост тот же — поставить на место. */
async function placeLate(st, raw) {
    const i = Number(st?.i);
    const m = A.chatArr()[i];
    if (!m || m.is_user || i !== moreTarget() || (m.swipe_id ?? 0) !== st.sw) return 0;
    const last = st.r ? layers(i).at(-1) : null;                 // писалось «другое» — вместо прежнего продолжения
    const old = inText(m.mes, last) ? last : null;
    const clear = () => (old ? without(m.mes, old).text : m.mes);
    let base = clear(), spot = st.g ? spotOf(base, st.g) : null;
    if (endSign(base) !== st.e) return 0;
    if (st.g && !spot) return 0;
    let text = dropEcho(splitPost(base).body, wholeSentences(cleanMore(raw, m.name))).text;
    if (quick(text) < 25 || junkText(text)) return 0;
    if (st.k && st.k !== 'catch') {
        let r = null;
        try { r = await checkPiece(base, text, spot); } catch { return 0; }
        if (A.chatArr()[i] !== m || (m.swipe_id ?? 0) !== st.sw || (!old && endSign(m.mes) !== st.e)) return 0;
        if (quick(r.text) >= 40) text = r.text;
        base = clear();                                          // пока сверяли, дорисовалась картинка — встаём в нынешний текст
        spot = st.g ? spotOf(base, st.g) : null;
        if (st.g && !spot) return 0;
    }
    const w0 = wordsOf(base), put = spot ? putGap(base, spot, text) : null;
    if (old) dropLayer(i);
    await applyMes(i, m, put ? put.text : joinMore(base, text));
    const got = wordsOf(m.mes) - w0;
    putLayer(i, { base, start: text.slice(0, 90), w0, w1: got, at: Date.now(), hint: st.h || '', ...(st.b ? { by: st.b } : {}), ...(put ? { gap: { skip: '', now: '', ...st.g }, was: spot.was, now: put.now, ins: text } : {}) });
    markBase(i, w0);
    undoPut(i, base, put ? 'раскрыть' : 'продолжить');
    A.saveMeta();
    try { await A.ctx().saveChat(); } catch { /* */ }
    settle(i, m, m.swipe_id ?? 0, [text], !put).catch(e => console.warn('[Life] продолжить: плашки', e));
    return got;
}

/** Пока писалось, пост ушёл с экрана: свайпнула — ложится к своему варианту; ушла в другой чат — ждёт на сервере;
 *  этот же чат перечитали с диска — встаёт на место по отпечатку. */
async function strayed(j, text) {
    const gone = 'пост сменился, пока писалось продолжение';
    if (chatKey() !== j.key) return j.wp ? '' : gone;            // вернётся — moreRecover поставит
    const ack = () => { if (j.wp) plugPost(`ack/${j.wp}`); };
    if (j.chat[j.i] !== j.m) { const got = await placeLate(j.stamp, text); ack(); return got ? '' : gone; }
    ack();
    const sws = j.m.swipes, k = `${j.i}:${j.sw}`;
    if (!Array.isArray(sws) || !sws[j.sw]) return gone;
    const base = j.old ? without(sws[j.sw], j.old).text : sws[j.sw];
    const t = dropEcho(splitPost(base).body, text).text;
    if (quick(t) < 25 || junkText(t)) return gone;
    const spot = j.gap ? spotOf(base, j.gap) : null;
    if (j.gap && !spot) return gone;
    const was = sws[j.sw], put = spot ? putGap(base, spot, t) : null;
    sws[j.sw] = put ? put.text : joinMore(base, t);
    const ex = j.m.swipe_info?.[j.sw]?.extra;                    // текст показа ExtBlocks у этого варианта — прежний
    if (typeof ex?.display_text === 'string') { if (ex.display_text.startsWith(was)) ex.display_text = sws[j.sw] + ex.display_text.slice(was.length); else delete ex.display_text; }
    if (j.old) delete M()[k];
    putLayer(j.i, { base, start: t.slice(0, 90), w0: wordsOf(base), w1: wordsOf(sws[j.sw]) - wordsOf(base), at: Date.now(), hint: j.hint, ...(j.by ? { by: j.by } : {}), ...(put ? { gap: j.gap, was: spot.was, now: put.now, ins: t } : {}) }, k);
    A.saveMeta();
    try { await A.ctx().saveChat(); } catch { /* */ }
    A.toast('info', `Дописала в вариант ${j.sw + 1} — вернись к нему свайпом.`, '⤓ Продолжить', { timeOut: 5000 });
    return '';
}

// ───────────── после: плашки, редактор, Horae, Летописец ─────────────

const TAIL_SYSTEM = (U) => `Ты — служебная часть длинной ролевой на русском. Внизу поста стоят служебные блоки: состояние мира на конец поста и план автора. К посту дописали вторую половину. Обнови блоки так, чтобы они были верны для ВСЕГО поста, на его новый конец.
— Формат неприкосновенен: те же теги и атрибуты, те же ключи, значки, порядок строк, разделители и язык. Меняй только значения; чего вторая половина не коснулась — оставь слово в слово.
— <horae>: time — время на новый конец сцены (сдвинь на столько, сколько заняла вторая половина, обычно это минуты); location, atmosphere, characters, costume, mood — как теперь; новое добавь такой же строкой, лишнее убери.
— <horaeevent>: прежние события оставь и добавь то значимое, что случилось во второй половине, такой же строкой «event:…»; ничего значимого — без изменений.
— «Заметки автора»: план с учётом второй половины — что уже отыграно, что дальше; последняя строка «Не отпустило: …».
— Остальные блоки — так же: только то, что изменилось.
Не выдумывай того, чего нет в тексте; за ${U} — ни мыслей, ни решений. Ответь только блоками, в том же порядке, без пояснений.`;

/** Служебный хвост на новый конец поста — дешёвой моделью. Не вышло — остаётся прежний. */
async function freshTail(m, part) {
    if (S().tail === false) return '';
    const { body, tail } = splitPost(m.mes);
    const blocks = liveTail(tail).map(b => b.full);
    if (!blocks.length) return '';
    const plain = body.replace(/<!--[\s\S]*?-->/g, '').replace(/<art\b[\s\S]*?<\/art>/gi, '').replace(/<[^>]+>/g, '');
    const k = plain.indexOf(part.slice(0, 60));
    const first = (k > 0 ? plain.slice(0, k) : '').trim();
    const src = blocks.join('\n');
    return String(await A.askModel([{ role: 'system', content: TAIL_SYSTEM(names(m).U) }, {
        role: 'user', content: `Служебные блоки сейчас:\n${src}\n\n${first ? `Конец первой половины поста:\n…${first.slice(-1500)}\n\n` : ''}Вторая половина (новая):\n${A.cut(part, 20000)}`,
    }], clamp(Math.ceil(src.length * 0.9), 2500, 9000), 'Плашки') || '');
}

/** Пост дописан (или продолжение убрано): привести в порядок всё, что считает по нему. ends — конец поста сдвинулся (вставка в середину его не трогает). */
async function settle(i, m, sw, parts, ends = true) {
    const ok = () => A.chatArr()[i] === m && (m.swipe_id ?? 0) === sw;
    const text = (parts || []).join('\n\n');
    A.hold?.(i, true);                                          // её следующий пост подождёт, пока всё сойдётся
    tailing = `${i}:${sw}`;
    A.paintSoon?.();
    try {
        if (text) {
            const [ed, tail] = await Promise.all([
                Promise.all(parts.map(p => polishPart(i, p).catch(e => { console.warn('[Life] продолжить: редактор', e); return null; }))),
                (ends ? freshTail(m, text) : Promise.resolve('')).catch(e => { console.warn('[Life] продолжить: плашки', e); return ''; }),
            ]);
            if (!ok()) return;
            let mes = m.mes;
            const fixed = [];
            ed.forEach((r, n) => { if (r?.list?.length && mes.includes(parts[n])) { mes = mes.replace(parts[n], () => r.text); fixed.push(...r.list); if (n === 0) moveStart(i, parts[0], r.text); } });
            if (tail) { const p = splitPost(mes); const t = mergeTail(p.tail, tail); if (t.n) mes = `${p.head}\n\n${t.text}`; }
            if (mes !== m.mes) await applyMes(i, m, mes);
            polishAdd(i, fixed);
        }
    } finally {
        tailing = '';
        if (ok()) {
            // Horae перечитывает пост с новым хвостом (и сама сохраняет чат); без неё сохраняю я
            const c = A.ctx();
            try { await c.eventSource.emit(c.eventTypes.MESSAGE_EDITED, i); } catch { /* */ }
            let horae = false;
            try { horae = !!window.Horae?.isEnabled?.(); } catch { /* */ }
            if (!horae) { try { await c.saveChat(); } catch { /* */ } }
            await sleep(horae ? 500 : 0);
        }
        if (ok()) { try { camAgain(i); } catch (e) { console.warn('[Life] продолжить: камера', e); } }
        A.hold?.(i, false);
        if (ok() && live?.i !== i) A.rereadChron?.(i);
        A.paintSoon?.();
    }
}
/** Редактор поправил начало продолжения — искать его потом по новому началу. */
function moveStart(i, was, now) {
    const r = layers(i).at(-1);
    if (!r || !was.startsWith(r.start)) return;
    r.start = now.slice(0, 90);
    if (r.gap && r.now?.includes(was)) { r.now = r.now.replace(was, () => now); r.ins = now; }
}

/** «✕ убрать»: пост как был до последнего продолжения; правки первой половины остаются. */
export async function moreUndo(i) {
    const m = A.chatArr()[i];
    const rec = layers(i).at(-1);
    if (!m || !rec || live || generating()) return false;
    dropLayer(i);
    if (!layers(i).length) markBase(i, 0);
    doubt = { k: vkey(i), at: Date.now() };
    await applyMes(i, m, without(m.mes, rec).text);
    A.saveMeta();
    if (A.chatArr().length && i === moreTarget()) settle(i, m, m.swipe_id ?? 0, []).catch(() => null);
    else { try { await A.ctx().saveChat(); } catch { /* */ } }
    return true;
}

/** «⏹ хватит»: дальше не писать, написанное оставить. */
export function moreStop() {
    const j = live;
    if (!j || j.stop) return;
    j.stop = true;
    if (j.wp && j.phase !== 'check') plugPost(`abort/${j.wp}`);
    if (j.reader && !['server', 'check'].includes(j.phase)) { try { j.reader.cancel(); } catch { /* */ } }
    else if (!['server', 'read', 'check'].includes(j.phase)) { try { A.ctx().stopGeneration?.(); } catch { /* */ } }
    paintLive();
}

// ───────────── вернулась ─────────────

let looking = false, told = '';
/** Страницу перезагрузило (или она была в другом чате), а сервер ответ дочитал — поставить на место. */
export async function moreRecover() {
    if (live || looking || !moreOn() || !A.hasChat() || document.hidden) return;
    looking = true;
    let again = 0;
    try {
        if (!A.ctx().chatMetadata?.integrity) { again = 4000; return; }   // чат ещё грузится
        if (!(await plugReady())) return;
        const key = chatKey();
        for (const x of await plugJobs(key)) {
            if (live || chatKey() !== key) return;
            if (x.status === 'running') {
                again = 5000;
                if (told !== x.id) { told = x.id; A.toast('info', 'Продолжение ещё пишется на сервере — встанет само.', '⤓ Продолжить', { timeOut: 4000 }); }
                continue;
            }
            let st = null;
            try { st = JSON.parse(x.char); } catch { /* */ }
            const got = await placeLate(st, x.text);
            if (got) A.toast('success', `Продолжение дописалось, пока тебя не было: +${wordsRu(got)}.`, '⤓ Продолжить', { timeOut: 5000 });
            else console.info('[Life] продолжить: ответ с сервера не к чему поставить — пост уже другой');
            plugPost(`ack/${x.id}`);
        }
    } catch (e) { console.warn('[Life] продолжить: вернуть с сервера', e); } finally {
        looking = false;
        if (again) setTimeout(moreRecover, again);
    }
}

export function initMore(api) {
    A = api;
    try {
        const { eventSource, eventTypes: E } = A.ctx();
        if (E?.CHAT_CHANGED) eventSource.on(E.CHAT_CHANGED, () => setTimeout(moreRecover, 3500));
        const fold = () => { try { if (!A.hasChat()) return; const all = M(), t = moreTarget(); let n = 0; for (const k of Object.keys(all)) if (t >= 0 && parseInt(k, 10) < t) { delete all[k]; n++; } if (n) A.saveMeta(); } catch { /* */ } };
        if (E?.CHARACTER_MESSAGE_RENDERED) eventSource.on(E.CHARACTER_MESSAGE_RENDERED, () => setTimeout(fold, 3000));
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) return;
            const at = Date.now();
            // поток после фона на айфоне бывает и не рвётся, и не идёт — через несколько секунд тишины беру у сервера
            if (live?.asking && live.wp) setTimeout(() => { const j = live; if (j?.asking && j.wp && j.last < at && ['wait', 'think', 'write'].includes(j.phase)) { j.stalled = true; j.wake?.(); try { j.reader?.cancel(); } catch { /* */ } } }, 7000);
            else setTimeout(moreRecover, 2500);
        });
    } catch (e) { console.warn('[Life] продолжить: события', e); }
}

// ───────────── под постом ─────────────

/** Кнопка в ряду «✎ править» (fix.js). */
export function moreBtn(id) {
    return moreOk(id) ? `<button class="lf-fix-btn lf-more-btn" data-act="mr-go" data-mes="${id}" title="Продолжить пост: ещё минимум столько же — сперва то, на что не ответил, потом дальше">⤓ <span>продолжить</span></button>` : '';
}

const paraHtml = (p) => `<p>${esc(p).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/\*([^*]+)\*/g, '<em>$1</em>').replace(/«[^«»]{1,900}»/g, '<q>$&</q>')}</p>`;
const parasOf = (t) => t.split(/\n+/).map(x => x.trim()).filter(x => x.replace(/<[^>]+>/g, '').trim());

function status(j) {
    const s = Math.round((Date.now() - j.t0) / 1000);
    const time = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    const w = j.got + (j.phase === 'write' ? quick(j.text) : 0);
    if (j.stop) return 'останавливаю…';
    if (j.phase === 'server') return `связь моргнула — дописывается на сервере · ${time}`;
    if (j.phase === 'save') return `${wordsRu(w)} · ${time}`;
    if (j.phase === 'read') return `перечитывает пост… · ${time}`;
    if (j.phase === 'check') return `${wordsRu(quick(j.text))} — сверяю, нет ли повторов… · ${time}`;
    if (!w) return `${j.phase === 'think' ? 'думает' : 'перечитывает сцену'}… · ${time}`;
    return `${num(w)} из ~${num(j.need || w)} слов · ${time}`;
}

function paintLive() {
    const j = live;
    if (!j) return;
    const node = document.querySelector(`#chat .mes[mesid="${j.i}"] .lf-more.run`);
    if (!node) { A.paintSoon?.(); return; }
    const st = node.querySelector('.lf-more-st');
    const s = status(j);
    if (st && st.textContent !== s) st.textContent = s;
    node.classList.toggle('on', j.got > 0 || ['write', 'server', 'check'].includes(j.phase));
    const box = node.querySelector('.lf-more-live');
    if (!box) return;
    const ps = ['write', 'server', 'check'].includes(j.phase) ? parasOf(cleanMore(j.text, j.m.name)) : [];
    const had = node._ps || [];
    for (let k = 0; k < ps.length; k++) {
        if (had[k] === ps[k]) continue;
        const tmp = document.createElement('div');
        tmp.innerHTML = paraHtml(ps[k].replace(/<[^>]+>/g, ''));
        if (box.children[k]) box.children[k].replaceWith(tmp.firstElementChild); else box.append(tmp.firstElementChild);
    }
    while (box.children.length > ps.length) box.lastElementChild.remove();
    node._ps = ps;
}
function startTick() { clearInterval(tick); tick = setInterval(() => { try { paintLive(); } catch { /* */ } }, 350); A.paintSoon?.(); }
function stopTick() { clearInterval(tick); tick = null; }

export function paintMore(el, id) {
    const old = el.querySelector(':scope .lf-more');
    const m = A.chatArr()[id];
    const anchor = (el.querySelector('.mes_block') || el).querySelector(':scope > .mes_text');
    if (!m || m.is_user || !anchor) { old?.remove(); return; }
    const put = (node) => { if (anchor.nextElementSibling !== node) anchor.after(node); };
    if (live && live.i === id && live.m === m) {
        if (old?.classList.contains('run')) { put(old); return; }
        old?.remove();
        const tmp = document.createElement('div');
        tmp.innerHTML = `<div class="lf-more lf-own run"><div class="lf-more-h"><i></i><b>${live.gap ? '🌒 Раскрывает' : 'Пишет дальше'}${live.by ? ` ${esc(A.modelName?.(live.by) || '')}` : ''}</b><span class="lf-more-st"></span><button data-act="mr-stop" data-mes="${id}" title="остановить — написанное останется">⏹ хватит</button></div><div class="lf-more-live"></div></div>`;
        put(tmp.firstElementChild);
        paintLive();
        return;
    }
    const r = moreOn() && id === moreTarget() ? layers(id).at(-1) : null;
    if (!r || !inText(m.mes, r)) { old?.remove(); return; }
    const busy = tailing === vkey(id, m);
    const html = `<div class="lf-more lf-own"><button class="lf-more-n" data-act="mr-jump" data-mes="${id}" title="${r.gap ? 'к раскрытому месту' : 'к началу продолжения'}">${r.gap ? '🌒 раскрыто' : '⤓'} +${wordsRu(r.w1)}${r.by ? ` · ${esc(A.modelName?.(r.by) || '')}` : ''}${r.cut ? ` <small>повторов срезано: ${r.cut}</small>` : r.w0 ? ` <small>было ${num(r.w0)}</small>` : ''}</button>${busy ? '<span class="lf-more-st">обновляю плашки…</span>' : `<button data-act="mr-redo" data-mes="${id}" title="${r.gap ? 'раскрыть по-другому' : 'написать другое продолжение'}">↻ другое</button><button data-act="mr-undo" data-mes="${id}" title="${r.gap ? 'вернуть как было' : 'как было до продолжения'}">✕ убрать</button>`}</div>`;
    const sig = A.hash(html);
    if (old && old.dataset.sig === sig) { put(old); return; }
    old?.remove();
    const tmp = document.createElement('div');
    tmp.innerHTML = html;
    const node = tmp.firstElementChild;
    node.dataset.sig = sig;
    put(node);
}

// Текст переезжает из строки под постом в сам пост (выше заметок и блоков) — абзац, который она читает, остаётся на месте.
const nearKey = (t) => ekey(t).slice(0, 48);
function readingAt(i) {
    try {
        const box = document.querySelector(`#chat .mes[mesid="${i}"] .lf-more-live`);
        const chat = document.getElementById('chat');
        if (!box || !chat) return null;
        const top = chat.getBoundingClientRect().top;
        for (const p of box.children) { const r = p.getBoundingClientRect(); if (r.bottom > top + 8) return r.top < top + chat.clientHeight ? { key: nearKey(p.textContent), y: r.top } : null; }
    } catch { /* */ }
    return null;
}
function keepPlace(i, at) {
    if (!at?.key) return;
    try {
        const chat = document.getElementById('chat');
        const p = [...document.querySelectorAll(`#chat .mes[mesid="${i}"] .mes_text p`)].find(x => nearKey(x.textContent) === at.key);
        if (p) chat.scrollTop += p.getBoundingClientRect().top - at.y;
    } catch { /* */ }
}
function jump(i) {
    const r = layers(i).at(-1);
    const k = nearKey(String(r?.start || '').split('\n')[0]);
    const p = k ? [...document.querySelectorAll(`#chat .mes[mesid="${i}"] .mes_text p`)].find(x => nearKey(x.textContent).startsWith(k.slice(0, 40))) : null;
    p?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

export async function moreClick(act, el) {
    if (!act.startsWith('mr-')) return false;
    const i = Number(el.dataset.mes);
    if (act === 'mr-stop') { moreStop(); return true; }
    if (act === 'mr-jump') { jump(i); return true; }
    if (act === 'mr-go') {
        const hint = el.closest?.('.lf-fix')?.querySelector('.lf-fix-in.beat')?.value || '';
        try { document.activeElement?.blur?.(); } catch { /* */ }
        moreRun(i, { hint }).catch(e => console.warn('[Life] продолжить', e));
        return true;
    }
    if (act === 'mr-redo') { const by = layers(i).at(-1)?.by; (by && A.moreBy ? A.moreBy(i, by, { redo: true }) : moreRun(i, { redo: true })).catch(e => console.warn('[Life] продолжить', e)); return true; }
    if (act === 'mr-undo') { if (await moreUndo(i)) A.toast('success', 'Убрала — пост как был', '⤓ Продолжить', { timeOut: 1800 }); return true; }
    return false;
}

/** Последний ответ — из пульта и командой /life дальше [подсказка]. false — продолжать нечего. */
export function moreLast(hint = '') {
    if (!moreOn() || !A.hasChat()) return false;
    const i = moreTarget();
    if (i < 0 || wordsOf(A.chatArr()[i].mes) < 40) return false;
    moreRun(i, { hint }).catch(e => console.warn('[Life] продолжить', e));
    return true;
}
