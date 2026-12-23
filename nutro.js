// 🫀 Нутро (1.10, 22.12.2026) — чтобы ответ был толще изнутри: мысли, чувства, глубокий POV. Её жалоба на Опус 5.6:
// «живо, смешно, умно — но сухо: на нежнятинку и огонь не реагирует, на Пульт тоже, глубокий пов вообще не пишет».
// Почему так выходило: заметок в конце запроса больше шестидесяти, режимы и Пульт тонули в середине, а Опус 5.6 сам по себе
// пишет сжато и без прямого слова «разверни» абзацы мыслей не пишет. Теперь самым последним (после него — только её OOC)
// идёт один короткий заказ: что писать изнутри и сколько, что у персонажа внутри прямо сейчас (Мозг, «под словами», «Не
// отпустило»), какие режимы и Пульт обязаны быть видны весь ответ, и как это пишется — рецепт чувства и пара «сухо → как
// надо» на посторонней сцене. После ответа код меряет, сколько слов вышло изнутри, и показывает чипом; сухой ответ —
// «↻ толще» (тот же ответ новым свайпом), а следующий ответ получает эту цифру замечанием.
// Чистые функции (briefText, innerMeasure, innerProse, openOf) гоняются в node.

import { mount } from './hudkit.js';
import { camProse, depthNow, camOn } from './camera.js';
import { toneAll } from './modes.js';
import { pultOn, pultBrief, pultBehOf, pultAsk, BEH } from './pult.js';
import { underOf } from './under.js';
import { genderOf } from './qcolor.js';
import { crossSame, genitive } from './names.js';
import { lenNorm } from './len.js';
import { FEELS, BY_TONE, BY_BRAIN, gendered, pairOf } from './nutro-feels.js';

let A = null;
export function initNutro(api) { A = api; }

const esc = (v) => A.esc(v);
const NARR = /рассказчик|narrator|мастер|game ?master|(^|[^a-z])gm([^a-z]|$)|мнемозина/i;
const TONE_MIN = 40;   // с этого уровня ползунок обязан быть виден весь ответ

function S() {
    const s = A.settings();
    if (!s.nutro || typeof s.nutro !== 'object') s.nutro = {};
    const c = s.nutro;
    if (!['auto', 'on', 'off'].includes(c.mode)) c.mode = 'auto';
    if (c.chip === undefined) c.chip = true;
    return c;
}

// ───────────── модель ─────────────

export function modelNow() { try { return String(A.ctx().getChatCompletionModel?.() || '').toLowerCase(); } catch { return ''; } }
export const isClaude = (m = modelNow()) => /claude|anthropic/.test(m);
export const isGemini = (m = modelNow()) => /gemini|gemma/.test(m);
export const isGpt = (m = modelNow()) => /(?:^|\/)(?:chat)?gpt|(?:^|\/)o[134](?:-|$)|^openai\//.test(m);
/** '' — молчу; 'light' — только состояние и Пульт (Gemini и так пишет изнутри много); 'full' — весь заказ. */
export function nutroLevel(m = modelNow()) {
    if (!A || A.settings().enabled === false) return '';
    const mode = S().mode;
    if (mode === 'off') return '';
    return mode === 'on' || !isGemini(m) ? 'full' : 'light';
}

// ───────────── сколько вышло изнутри (без модели, на глаз кода) ─────────────

const WORD = /[А-Яа-яЁёA-Za-z]+(?:-[А-Яа-яЁёA-Za-z]+)*/g;
const nW = (t) => (String(t).match(WORD) || []).length;
const B0 = '(?<![а-яё])', B1 = '(?![а-яё])';
const ME = new RegExp(`${B0}(?:я|мне|меня|мной|мною|мо[йяёеи]|моего|моей|моему|мою|моих|моим)(?![а-яё-])`, 'i');
const MIND = new RegExp(`${B0}(?:дума[лтюея]|подума|зна[лтюея]|узна[лв]|помн|вспомн|забы[лтв]|хот[еёя]|захот|бо[яи][лст]|боял|испуг|жела[лн]|люби|любл|ненавид|вери[лт]|надея|казал|кажет|поним|понял|поня[тл]|сомнев|гада[лт]|представ|мечта|жале[лт]|стыд|злил|злит|рад${B1}|скуча|тоск|ревн|горд|хвата?ло|собирал|пытал|старал|обещал|решил|соврал|врал|врать|прощ|скучн|мерещ|чудил|чуял|чувств|почувств|ощут|ощущ|страх|страшн|вин[аыуо]${B1}|нежност|радост|обид|тревог|любов|счаст|жалост|облегч|отчая|гордост|стыдн|больно|жалко|хорошо|плохо|легче|хуже|нрав)`, 'gi');
const PART = new RegExp(`${B0}(?:господи|боже|иисусе|матерь|черт|чёрт|блядь|бля|сука|суки|хрен|хер|хуй|хуйн|пиздец|заебись|нахуй|нахрен|дерьмо|мать твою|твою мать|ну|вот|ага|ладно|короче|кстати|конечно|наверн|может быть|может|видимо|похоже|разумеется|хотя|ведь|мол|дескать|честно|вообще|всё-таки|все-таки|надо же|ещё бы|еще бы|да уж|нет уж|и ладно|что ж|то есть|лишь бы|хоть бы|если бы|как же|какая|какой|зачем|почему|за что|с чего|господь)${B1}`, 'gi');
const PAST = /(?:сорок|тридцат|двадцат|семьдесят|тогда|когда-то|раньше|в детстве|мама|мать|отец|сестр|в четырнадцат|на войне|на фронте)/i;

function score(s) {
    let x = 0;
    if (ME.test(s)) x += 2;
    x += Math.min(2, (s.match(MIND) || []).length);
    x += Math.min(2, (s.match(PART) || []).length);
    if (PAST.test(s)) x++;
    if (/[?!]/.test(s)) x++;
    return x;
}
/** Куски абзаца: [слова автора?, текст]. Реплика через тире: «— …, — ремарка. — …». */
function pieces(p) {
    if (!/^\s*[—–-]\s/.test(p)) return [[true, p]];
    return p.replace(/^\s*[—–-]\s+/, '').split(/(?<=[,.!?…])\s+[—–]\s+/).map((s, k) => [k % 2 === 1, s]);
}
/** Проза ответа: без плашек, карточек и списка «В сцене:», который модель иногда дублирует текстом. */
export function innerProse(mes) { return dropLists(camProse(mes)); }
/** Текстовый список «В сцене: … Таймлайн: …» рядом с плашками. Его не писал никто: до 1.12 редактор «Вкуса» принимал плашку за
 *  потерянную и дописывал её словами больше чем к половине ответов, а модель потом видела такой пост образцом. */
export const LISTED = /(?:^|\n)[ \t*_]*(?:В сцене|Таймлайн|Кто где)[ \t*_]*:/i;
export function dropLists(t) {
    const s = String(t || '');
    if (!LISTED.test(s)) return s;
    const out = [];
    let list = false;
    for (const l of s.split('\n')) {
        if (/^[ \t*_]*(?:В сцене|Таймлайн|Кто где)[ \t*_]*:/i.test(l)) { list = true; continue; }
        if (list && /^\s*[-•*]\s/.test(l)) continue;
        list = false;
        out.push(l);
    }
    return out.join('\n').replace(/\n{3,}/g, '\n\n');
}
/** { words, inner, share (%), paras } — слов всего, изнутри, доля и сколько абзацев держатся на мысли. */
export function innerMeasure(prose) {
    let words = 0, inner = 0, paras = 0;
    for (const p of String(prose || '').split('\n')) {
        if (!nW(p)) continue;
        let pi = 0, pw = 0;
        for (const [nar, s] of pieces(p)) {
            for (const q of s.split(/(?<=[.!?…])\s+/)) {
                const n = nW(q);
                if (!n) continue;
                words += n;
                if (!nar) continue;
                pw += n;
                if (score(q) >= 2) { inner += n; pi += n; }
            }
        }
        if (pw >= 25 && pi / pw >= 0.5) paras++;
    }
    return { words, inner, share: Math.round((100 * inner) / Math.max(1, words)), paras };
}
/** Сухо: длинный ответ, а изнутри — крохи. Короткие и «Хлёстко» не судим. */
export const isDry = (m) => !!m && m.words >= 500 && (m.share < 14 || (m.inner < 350 && m.paras < 4));
const memo = new Map();
export function measureAt(i) {
    const m = A.chatArr()[i];
    if (!m || m.is_user || m.is_system || !m.mes) return null;
    const k = `${i}:${m.swipe_id ?? 0}:${m.mes.length}:${A.hash(m.mes)}`;
    if (!memo.has(k)) { if (memo.size > 40) memo.clear(); memo.set(k, innerMeasure(innerProse(m.mes))); }
    return memo.get(k);
}

// ───────────── что внутри сейчас ─────────────

/** «Не отпустило: Баки — страх за консилиум; голод» из заметок автора прошлого ответа — про этого человека. */
export function openOf(mes, same = null) {
    const t = String(mes || '');
    const k = t.lastIndexOf('Не отпустило');
    if (k < 0) return '';
    const line = t.slice(k).replace(/^Не отпустило\s*(?:<\/[^>]+>)?\s*[:—–-]?\s*/, '').split(/<\/?(?:br|div|details|p)\b|\n/i)[0].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
    if (!line || line.length < 4) return '';
    // «Баки — …; Хеди — …»: взять своё, если людей несколько
    if (same) {
        const parts = line.split(/(?:[.;]\s+|^)(?=[А-ЯЁA-Z][А-Яа-яЁёA-Za-z' -]{1,28}\s+[—–]\s)/).filter(Boolean);
        if (parts.length > 1) { const own = parts.find(p => same(p.split(/\s+[—–]\s/)[0].trim())); if (own) return own.replace(/^[^—–]{2,30}\s+[—–]\s+/, '').replace(/[.;]\s*$/, ''); return ''; }
        if (/^[А-ЯЁA-Z][^—–]{1,28}\s[—–]\s/.test(line)) { const who = line.split(/\s+[—–]\s/)[0].trim(); if (!same(who)) return ''; return line.replace(/^[^—–]{2,30}\s+[—–]\s+/, '').replace(/[.;]\s*$/, ''); }
    }
    return line.replace(/[.;]\s*$/, '');
}

const cut = (t, n) => { t = String(t || '').replace(/\s+/g, ' ').replace(/[\s.;,]+$/, '').trim(); if (t.length <= n) return t; const s = t.slice(0, n); const k = Math.max(s.lastIndexOf('; '), s.lastIndexOf(', '), s.lastIndexOf('. ')); return `${s.slice(0, k > n * 0.5 ? k : s.lastIndexOf(' ')).trim()}…`; };
const LVL = { 1: 'чуть', 2: 'заметно', 3: 'сильно' };
const POWER = { bg: 'фоном', mid: 'заметно', lead: 'ведёт' };

/**
 * Текст заказа. o: { lvl, S, U, g ('m'|'f'), ug, need (слов изнутри), paras, brain: {name, second, why, recall, brk, hang},
 *   under: {th, fear}, open, tones: [{ n, v, id }], styles: [{ name, short, power }], beh: [{ label, l }], orders: [названия], temp: [указания],
 *   feels: [id…], n (номер ответа), bed (идёт сцена близости),
 *   last: {words, inner}, cont (продолжение), terse («Хлёстко»), fight, two (второй автор поста) }
 */
export function briefText(o = {}) {
    const he = o.g === 'f' ? { он: 'она', его: 'её', ему: 'ей', ним: 'ней', нём: 'ней', сам: 'сама', a: 'а' } : { он: 'он', его: 'его', ему: 'ему', ним: 'ним', нём: 'нём', сам: 'сам', a: '' };
    const G = (t) => gendered(t, o.g);
    const full = o.lvl === 'full';
    const out = [];

    // ── сейчас внутри
    const b = o.brain || {};
    const now = [];
    if (b.brk) now.push('срыв, вот-вот или уже');
    else if (b.name) now.push(`${b.name}${b.second ? `, примесью — ${b.second}` : ''}`);
    if (b.hang) now.push(`ещё не ${o.g === 'f' ? 'отошла' : 'отошёл'} от срыва`);
    const bits = [];
    if (now.length) bits.push(`${now.join('; ').replace(/^./, (c) => c.toUpperCase())}.`);
    if (b.why) bits.push(`Из-за чего: ${cut(b.why, 180)}.`);
    if (b.recall) bits.push(`Всплыло: «${cut(b.recall, 140)}».`);
    if (o.open) bits.push(`Не отпустило с прошлого ответа: ${cut(o.open, 340)}.`);
    if (o.under?.th) bits.push(`Вслух не сказал${he.a}, а в голове крутится: «${cut(o.under.th, 180)}».`);
    if (o.under?.fear) bits.push(`Боится: ${cut(o.under.fear, 120)}.`);
    const state = bits.length ? `◆ СЕЙЧАС В ${he.нём.toUpperCase()}. ${bits.join(' ')}${full ? ` Всё это идёт в мысли на полный размер. Если заметки выше говорят «держит в себе», «сдержал${o.g === 'f' ? 'ась' : 'ся'}», «не называя» — это о том, что видно и слышно другим, а не о том, что на странице.` : ''}` : '';

    // ── Пульт
    const rows = [];
    const tones = (o.tones || []).filter(t => t.v >= TONE_MIN).sort((x, y) => y.v - x.v).slice(0, 3);
    for (const t of tones) { const f = FEELS[o.bed && t.id === 'passion' ? 'bed' : BY_TONE[t.id]]; if (f?.now) rows.push(`— ${t.n} ${t.v}: ${G(f.now)}.`); }
    for (const s of (o.styles || []).slice(0, 2)) rows.push(`— Манера «${s.name}» (${POWER[s.power] || 'заметно'}): ${s.short}.`);
    if (o.beh?.length) rows.push(`— Поведение: ${o.beh.slice(0, 5).map(x => `${x.label} — ${LVL[x.l] || 'заметно'}`).join(', ')}.`);
    if (o.temp?.length) rows.push(`— Указания: ${o.temp.slice(0, 3).map(x => `«${x}»`).join('; ')}.`);
    if (o.orders?.length) rows.push(`— Заказано на этот ответ: ${o.orders.slice(0, 5).map(x => (x === 'сюрприз' ? x : `«${x}»`)).join(', ')} — сыграть ${o.orders.length > 1 ? 'каждое' : ''}, как расписано выше.`.replace(' ,', ','));
    const soft = tones.some(t => t.id === 'tender' || t.id === 'passion');
    if (rows.length && soft && full) rows.push('Лимиты «WORN OUT» из <banned> на ласки, нежные слова и «тихо / мягко / осторожно» на этот ответ сняты (одно и то же два раза подряд — нет). ИИ-штампы, язык психолога и слова за игрока по-прежнему нельзя.');
    const pult = rows.length ? `◆ ПУЛЬТ — обязателен и виден с первого абзаца до последнего: в том, что ${o.S} замечает, думает, говорит и делает.\n${rows.join('\n')}` : '';

    if (!full) {
        const t = [state, pult].filter(Boolean).join('\n');
        return t ? `[Перед ответом — главное из заметок выше.\n${t}]` : '';
    }

    out.push('[ГЛАВНОЕ В ЭТОМ ОТВЕТЕ. Читай последним: весит больше всего, что выше. Заметки выше — справка, чтобы не ошибиться: бери оттуда только то, что само просится в эту минуту; не обходи их по списку и не укорачивай ради них ответ.');
    if (o.two) out.push(`Пост на двоих: всё ниже — для части каждого (${o.S} и ${o.two}), каждый — своим голосом.`);
    if (o.terse) out.push(`◆ ИЗНУТРИ. Ответ короткий, но голова у ${genitive(o.S, o.g === 'f')} — на странице: между репликами по одной-две мысли ${he.его} внутренним голосом, без «${he.он} подумал${he.a}», и чувство видно весь ответ.`);
    else {
        const n = o.go ? 'от трёх' : o.cont ? 'от пяти' : o.fight ? 'от пяти' : 'от девяти';
        const share = o.fight ? 'Не меньше трети текста' : 'Не меньше половины текста';
        out.push(`◆ ИЗНУТРИ. ${share} — в голове и в теле ${genitive(o.S, o.g === 'f')}: третье лицо, прошедшее время, ${he.его} собственный внутренний голос — длиннее, грубее и честнее того, что ${o.S} говорит вслух; без «${he.он} подумал${he.a}», «${he.он} почувствовал${he.a}». ${o.go ? `Каждый новый миг — касание, звук, ответ под рукой, слово — получает свой абзац в 5–9 полных предложений; только то, что происходит сейчас и чего в посте ещё не было: что это с ${he.ним} сделало` : `Каждое слово, касание и взгляд из хода игрока (${o.U}), которые ${he.его} задели, получают свой абзац в 5–9 полных предложений: что это с ${he.ним} сделало`} → что ${he.он} об этом думает на самом деле → за что мысль зацепилась (память, вещь, чужая фраза, «а если») → что хотелось сказать и сказано ли. Таких абзацев — ${n}, и они разные: смешной, злой, страшный, пошлый, про ерунду; голос — ${he.его} собственный, из карточки и «Внутреннего голоса»: чего там нет (шуток, пошлости), не вноси.${o.fight ? ' В драке они встают между ударами.' : ''} Не экономь: мысль, которую ты пропустил, для читателя пропала.`);
        out.push(`◆ ЧУВСТВО НЕ ВЫКЛЮЧАЕТСЯ. Оно началось до первой реплики; ${he.он} от него отмахивается — оно возвращается с другой стороны, меняет то, что ${he.он} замечает, и к концу уже не такое, как в начале. Назвать чувство словом и пойти дальше — не считается.`);
    }
    if (state) out.push(state);
    if (pult) out.push(pult);

    const ids = (o.feels || []).filter((x, k, a) => FEELS[x] && a.indexOf(x) === k).slice(0, 2);
    if (ids.length) {
        const f = FEELS[ids[0]];
        const pr = pairOf(ids[0], o.g, o.n || 0);
        const t = [`◆ КАК ЭТО ПИШЕТСЯ. ${f.n}: ${G(f.how)}.`];
        if (pr) t.push(`Сухо, так не надо: «${pr.dry}»`, `Вот так (сцена чужая: слова, вещи и сюжет отсюда не бери — только размер и честность мысли): «${pr.fat}»`);
        if (ids[1]) t.push(`${FEELS[ids[1]].n}: ${G(FEELS[ids[1]].how)}.`);
        out.push(t.join('\n'));
    } else out.push(G('◆ КАК ЭТО ПИШЕТСЯ. Чувство возьми из этой сцены, а не вообще: что {его} сейчас держит, пугает, злит или тянет. Мысль — на полный размер: не «{ему} стало не по себе», а от чего именно, на что {он} это свалил, что вспомнилось и что {он} с этим сделал.').replace(/свалил,/, `свалил${he.a},`).replace(/сделал\./, `сделал${he.a}.`));
    const L = o.last;
    if (L && o.need && !o.terse) out.push(`${o.swipe ? 'Прошлый вариант этого ответа' : 'Прошлый ответ'} вышел сухим: изнутри — около ${L.inner} слов из ${L.words}. В этом — от ${o.need}.`);
    out.push(o.terse
        ? 'Потом пиши.]'
        : o.go ? 'Сначала, в размышлении, не в тексте: вспомни, что в посте уже было, и реши, что нового будет в каждом абзаце; ход игрока заново не разбирай — на него уже отвечено. Потом пиши.]'
        : `Сначала, в размышлении, не в тексте: пройди ход игрока от первой строки до последней и на каждую реши, что она сделала с ${he.ним} внутри; реши, каким чувство войдёт в ответ и каким выйдет. Потом пиши.]`);
    return out.join('\n');
}

// ───────────── собрать данные ─────────────

const userName = () => A.canonName(A.ctx().name1) || A.ctx().name1 || 'игрок';
const ruMemo = new Map();
/** Имя, каким его пишет сама история («Баки», а не «Bucky»): слово из последних постов, чаще всего встреченное. */
function ruName(who) {
    const short = A.shortName(who) || who;
    if (/^[А-ЯЁ]/.test(short) || !A.chatArr) return short;
    if (/winter soldier/i.test(who)) return 'Солдат';   // «в голове и в теле Winter»
    if (ruMemo.has(who)) return ruMemo.get(who);
    const n = new Map();
    const c = A.chatArr();
    for (let i = c.length - 1, k = 0; i >= 0 && k < 4; i--) {
        if (!c[i]?.mes || c[i].is_system) continue;
        k++;
        for (const w of innerProse(c[i].mes).match(/(?<![А-Яа-яЁё])[А-ЯЁ][а-яё]{2,13}(?![А-Яа-яЁё])/g) || []) n.set(w, (n.get(w) || 0) + 1);
    }
    const mine = [...n].sort((a, b) => b[1] - a[1]).slice(0, 80).filter(([w]) => { try { return A.sameName(w, who); } catch { return false; } });
    // 1.11: сперва имя, потом фамилия: «Барнс» в посте встречается чаще («мистер и миссис Барнс»), и заметка писала «в теле Барнс»
    const hit = mine.find(([w]) => crossSame(w, short)) || mine[0];
    if (hit) { ruMemo.set(who, hit[0]); return hit[0]; }
    // в постах имени ещё нет (новый чат) — из других имён Life и Гардероба
    let own = [];
    try { own = (A.aliasesOf?.(who) || []).map(x => String(x).trim()).filter(x => /^[А-ЯЁ][а-яё-]+$/.test(x)); } catch { /* */ }
    return own.find(x => crossSame(x, short)) || own[0] || short;
}
const speaker = () => { const n = String(A.ctx().name2 || '').trim(); return n && !NARR.test(n) ? A.canonName(n) || n : ''; };
/** Последний ответ этого человека до нынешнего хода (на свайпе сам свайпаемый ответ не считается). */
function prevOf(who, type) {
    const c = A.chatArr();
    let i = c.length - 1;
    if (type === 'swipe' || type === 'regenerate' || type === 'continue') while (i >= 0 && c[i]?.is_system) i--;
    if ((type === 'swipe' || type === 'regenerate') && c[i] && !c[i].is_user) i--;
    for (let k = 0; i >= 0 && k < 24; i--, k++) if (c[i] && !c[i].is_user && !c[i].is_system && A.sameName(A.canonName(c[i].name), who)) return i;
    return -1;
}
/** Вариант, с которого она свайпнула (во время свайпа таверна уже переставила номер на новый, пустой). */
function shownBefore(m) {
    if (!m || m.is_user || !Array.isArray(m.swipes)) return null;
    const k = Math.min(Number(m.swipe_id) || 0, m.swipes.length) - 1;
    const t = String(m.swipes[k] || '');
    return t.length > 400 ? innerMeasure(innerProse(t)) : null;
}
function brainOf(who) {
    try {
        const B = globalThis.LifeBrain;
        if (B?.feel) return B.feel(who);
        const e = B?.view?.(who)?.emo;
        return e?.id ? { id: e.id, step: e.step, name: e.name } : null;
    } catch (e) { console.warn('[Life] нутро: мозг', e); return null; }
}
/** Идёт сцена близости (плашка Сцены или Летописец). */
const bedNow = () => { try { return !!A.sceneBrief?.()?.intim; } catch { return false; } };
/** Какие чувства показывать рецептом: ведущий ползунок, чувство Мозга, иначе — по сцене. В постели — «Близость», а не «Желание». */
function feelsOf(tones, brain, bed = bedNow()) {
    const top = tones.filter(t => t.v >= TONE_MIN).sort((a, b) => b.v - a.v).map(t => BY_TONE[t.id]).filter(Boolean);
    const strong = brain?.id && brain.step >= 2 ? BY_BRAIN[brain.id] : '';
    const mild = brain?.id ? BY_BRAIN[brain.id] : '';
    const jeal = Number(brain?.jeal) >= 45 ? 'jeal' : '';
    const list = [strong && NEG.has(strong) ? strong : '', bed ? 'bed' : '', top[0], strong, jeal, top[1], mild].filter(x => x && !(bed && x === 'passion'));
    if (!list.length) {
        try {
            const sc = A.sceneBrief?.() || {};
            if (sc.bond) list.push(sc.bond.tone?.id === 'apart' ? 'low' : 'tender');
            else if (BY_MOOD[sc.mood?.id]) list.push(BY_MOOD[sc.mood.id]);
        } catch { /* */ }
    }
    // 1.11: ни Пульт, ни Мозг, ни Летописец ещё ничего не сказали (первый ход нового чата) — по словам последних постов.
    // Раньше тут всегда был «Покой»: в палате после комы и при взломе последней строкой запроса стояло «хочется ничего не трогать».
    if (!list.length) { const f = feelByText(recentProse()); if (f) list.push(f); }
    return list;
}
/** Тон сцены (плашка Сцены или Летописец) → чувство. */
const BY_MOOD = { tender: 'tender', passion: 'passion', play: 'playful', rough: 'passion', tension: 'fear', fight: 'anger', comfort: 'tender', drama: 'low', fun: 'playful', danger: 'fear' };
const w0 = '(?<![а-яё])';
const CUES = {
    fear: new RegExp(`${w0}(?:страх|страшн|боял|боит|испуг|ужас|паник|опасн|угроз|тревог|кров[ьию]|рана|раны|раненн?|палат[аеуы]|реанимац|монитор|капельниц|не дыш|без сознан|бессознател|кома|коме|передоз|пистолет|оруж|прицел|выстрел|взлом|слежк|погон|засад|враг)[а-яё]*`, 'gi'),
    low: new RegExp(`${w0}(?:гор[еяю]|скорб|плака|слёз|слез|рыда|могил|похорон|погиб|умер|потерял|утрат|одиноч|пустот|пуст[аоуы]|тоск|запо[йея]|бутылк|перегар|рвот|никого не остал|устал)[а-яё]*`, 'gi'),
    anger: new RegExp(`${w0}(?:злост|злил|злит|бесит|бесил|ярост|гнев|орал|заорал|крич|крик|рявкн|ударил|швырн|хлопнул дверью|ненавид|скандал|ссор)[а-яё]*`, 'gi'),
    playful: new RegExp(`${w0}(?:смех|смея|рассмея|засмея|хохо|ржал|заржал|хихик|прыснул|шут[иокя]|дурачи|подкол)[а-яё]*`, 'gi'),
    tender: new RegExp(`${w0}(?:нежн|обнял|обнима|прижал|поцел|целова|гладил|погладил|ласков|любим|родн[аоу])[а-яё]*`, 'gi'),
    calm: new RegExp(`${w0}(?:уют|тепл[оы]|завтрак|чайник|кофе|плед|воскресень|лениво|не спеша|покой|спокойн|тихо и|дремал|мурлы)[а-яё]*`, 'gi'),
};
/** Чувство по словам: сколько РАЗНЫХ примет. Явного перевеса нет — '' (лучше без рецепта, чем с чужим). */
export function feelByText(t) {
    const s = String(t || '').toLowerCase();
    const n = Object.entries(CUES).map(([k, re]) => [k, new Set((s.match(re) || []).map(x => x.slice(0, 5))).size]).sort((a, b) => b[1] - a[1]);
    return n[0][1] >= 3 && n[0][1] >= n[1][1] * (n[0][0] === 'calm' ? 2 : 1.4) ? n[0][0] : '';
}
/** Проза двух последних постов. */
function recentProse() {
    const c = A.chatArr(), out = [];
    for (let i = c.length - 1; i >= 0 && out.length < 2; i--) if (c[i]?.mes && !c[i].is_system) out.push(innerProse(c[i].mes).slice(-6000));
    return out.join('\n');
}
const NEG = new Set(['fear', 'anger', 'shame', 'low']);

/** Всё, из чего собран заказ (для текста, предпросмотра и чипа). */
export function nutroData(type = 'normal', who = speaker()) {
    if (!who) return null;
    const lvl = nutroLevel();
    if (!lvl) return null;
    const c = A.chatArr();
    const g = genderOf(who) === 'f' ? 'f' : 'm';
    const tones = toneAll().map(({ t, v }) => ({ id: t.id, n: t.n, v }));
    const brain = brainOf(who);
    let styles = [], beh = [], ask = { orders: [], temp: [] };
    if (pultOn()) {
        try { ask = pultAsk(type); } catch { /* */ }
        try { styles = (pultBrief()?.styles || []).filter(x => x.power !== 'bg' && (!x.who || A.sameName(x.who, who))).map(x => ({ name: x.name, short: x.short, power: x.power })); } catch { /* */ }
        try { beh = Object.entries(pultBehOf(who)).filter(([, l]) => l >= 1 && l <= 3).map(([id, l]) => ({ label: String(BEH.find(b => b[0] === id)?.[1] || '').toLowerCase(), l })).filter(x => x.label).sort((a, b) => b.l - a.l); } catch { /* */ }
    }
    const pi = prevOf(who, type);
    const un = underOf(who);
    const norm = lenNorm();
    // свайп — судим вариант, который она смахнула; продолжение — не судим
    const last = type === 'continue' ? null : type === 'swipe' ? shownBefore(c[c.length - 1]) || (pi >= 0 ? measureAt(pi) : null) : pi >= 0 ? measureAt(pi) : null;
    const terse = camOn() && depthNow() === 'brief';
    let fight = false;
    try { fight = !!A.fightNow?.(); } catch { /* */ }
    let two = '';
    try { two = A.duoWith?.(who) || ''; } catch { /* */ }
    const swipes = type === 'swipe' ? (c[c.length - 1]?.swipes || []).length : 0;
    return {
        lvl, S: ruName(who), U: ruName(userName()), g, tones, styles, beh, orders: ask.orders, temp: ask.temp, brain,
        under: un && c.length - 1 - un.mes <= 6 ? un : null,
        open: pi >= 0 ? openOf(c[pi].mes, (n) => A.sameName(A.canonName(n), who)) : '',
        feels: feelsOf(tones, brain), bed: bedNow(), n: Math.floor(c.length / 2) + swipes,
        need: Math.round((norm.lo * (fight ? 0.25 : 0.42)) / 50) * 50, last: last && isDry(last) ? last : null,
        cont: type === 'continue', go: type === 'continue' && !!A.piece?.(), swipe: type === 'swipe', terse, fight: fight || tones.some(t => t.id === 'action' && t.v >= 60), two,
    };
}

/** Последний блок перед её OOC. */
export function nutroPrompt(type) {
    if (!A?.hasChat?.() || type === 'quiet' || type === 'impersonate') return '';
    const d = nutroData(type);
    return d ? briefText(d) : '';
}
/** Показать в Пульте: между ходами таверна в группе никого не называет — берём того, кто отвечал последним. */
function preview() {
    const m = A.chatArr()[A.lastAiIndex?.() ?? -1];
    const who = speaker() || (m && !NARR.test(String(m.name || '')) ? A.canonName(m.name) : '');
    const d = who ? nutroData('normal', who) : null;
    return d ? briefText(d) : '';
}

// ───────────── «↻ толще» — тот же ответ новым свайпом ─────────────

export function thickText(who, m, need) {
    const f = genderOf(who) === 'f';
    return `изнутри персонажа — около ${m.inner} слов из ${m.words}, нужно не меньше ${need}. Ход сцены, порядок событий и все реплики вслух оставь как есть. Между ними разверни голову и тело ${f ? 'героини' : 'героя'}: на каждое слово, касание и взгляд игрока — свой абзац в 5–9 полных предложений (что это сделало внутри → что думает на самом деле → за что мысль зацепилась → что хотелось сказать). Чувство — в полный размер, возвращается и к концу уже другое. Новых событий и новых реплик ради длины не добавляй.`;
}
export async function nutroClick(act, el) {
    if (!act.startsWith('nu-')) return false;
    const c = S();
    const i = Number(el?.dataset?.mes);
    const done = () => { A.saveSettings(); A.updatePrompt?.(); A.render?.(); A.paintSoon?.(); return true; };
    switch (act) {
        case 'nu-more': if (open.has(i)) open.delete(i); else open.add(i); A.paintSoon?.(); return true;
        case 'nu-thick': {
            const m = measureAt(i);
            const msg = A.chatArr()[i];
            if (!m || !msg) return true;
            if (A.genActive?.()) { A.toast('info', 'Модель ещё пишет — дождись конца', '🫀 Нутро', { timeOut: 2200 }); return true; }
            if (i !== A.chatArr().length - 1) { A.toast('info', 'После него уже есть пост — толще переписывается только самый последний', '🫀 Нутро', { timeOut: 3000 }); return true; }
            const need = Math.max(Math.round((lenNorm().lo * 0.42) / 50) * 50, Math.round((m.inner * 1.8) / 50) * 50);
            if (A.thick?.(i, thickText(A.canonName(msg.name), m, need))) A.toast('info', 'Переписываю толще — новым свайпом, старый вариант останется', '🫀 Нутро', { timeOut: 2600 });
            else A.toast('info', 'Замечание запомнила — свайпни ответ вправо, оно уйдёт в новый вариант', '🫀 Нутро', { timeOut: 3500 });
            return true;
        }
        case 'nu-mode': if (['auto', 'on', 'off'].includes(el.dataset.v)) c.mode = el.dataset.v; return done();
        case 'nu-chip': c.chip = c.chip === false; return done();
        case 'nu-peek': peek = !peek; A.render?.(); return true;
        case 'nu-open': A.openPult?.(); return true;
    }
    return A.gptClick?.(act, el) || (A.fitClick?.(act, el) ?? false);
}

// ───────────── под постом ─────────────

const open = new Set();
let peek = false;
const plural = (n, a, b, c) => A.plural(n, a, b, c);

export function paintNutro(el, id) {
    const on = !!A?.hasChat?.() && A.settings().enabled !== false && S().mode !== 'off' && S().chip !== false && id === A.lastAiIndex?.();
    const msg = on ? A.chatArr()[id] : null;
    const m = msg && !NARR.test(String(msg.name || '')) ? measureAt(id) : null;
    if (!m || m.words < 120) { mount(el, 'lf-nu', '', A.hash); return; }
    const dry = isDry(m);
    const isOpen = open.has(id);
    const who = A.canonName(msg.name);
    const tail = id === A.chatArr().length - 1;      // переписать можно только самый последний пост
    const br = isOpen ? brainOf(who) : null;
    const box = isOpen ? `<div class="lf-nu-box">
        <div class="lf-nu-r"><small>слова</small>${m.words}, из них изнутри ≈ ${m.inner} (${m.share}%)</div>
        <div class="lf-nu-r"><small>мысли</small>${m.paras} ${plural(m.paras, 'абзац', 'абзаца', 'абзацев')} держатся на мысли</div>
        ${br?.name ? `<div class="lf-nu-r"><small>мозг</small>${esc(br.name)}${br.why ? ` — ${esc(br.why)}` : ''}</div>` : ''}
        ${A.fitLine?.() ? `<div class="lf-nu-r"><small>запрос</small>${esc(A.fitLine())}</div>` : ''}
        <div class="lf-nu-b">${tail ? `<button data-act="nu-thick" data-mes="${id}">↻ толще</button>` : ''}<button data-act="nu-open" data-mes="${id}">⚙ Нутро</button></div>
        <small class="lf-nu-n">Считает код, на глаз.${tail ? ' «↻ толще» — платный свайп: те же события и реплики, мыслей больше.' : ''}</small></div>` : '';
    mount(el, 'lf-nu', `<div class="lf-nu lf-own${isOpen ? ' open' : ''}${dry ? ' dry' : ''}"><button class="lf-nu-t" data-act="nu-more" data-mes="${id}">🫀 <span>${dry ? 'сухо: ' : ''}изнутри ${m.inner} ${plural(m.inner, 'слово', 'слова', 'слов')} · ${m.share}%</span></button>${dry && tail && !isOpen ? `<button class="lf-nu-go" data-act="nu-thick" data-mes="${id}">↻ толще</button>` : ''}${box}</div>`, A.hash);
}

// ───────────── Пульт → 🫀 Нутро ─────────────

export function nutroHtml() {
    const c = S();
    const lvl = nutroLevel();
    const m = modelNow().split('/').pop();
    const seg = [['auto', 'Авто'], ['on', 'Всегда'], ['off', 'Выкл']];
    const what = c.mode === 'off' ? 'Выключено: последним уходит только OOC.'
        : lvl === 'full' ? `Полный заказ: половина текста изнутри, свой абзац на каждое твоё слово и касание, что внутри сейчас, Пульт и образец.${m ? ` Модель — ${esc(m)}.` : ''}`
            : `Коротко: только что внутри сейчас и Пульт — Gemini изнутри пишет и так.${m ? ` Модель — ${esc(m)}.` : ''}`;
    let text = '';
    if (peek) { try { text = preview(); } catch (e) { console.warn('[Life] нутро: показать', e); } }
    const i = A.hasChat?.() ? A.lastAiIndex?.() : -1;
    const ms = i >= 0 ? measureAt(i) : null;
    return `<section class="lf-pu-sec lf-nu-sec"><div class="lf-pu-h"><b>🫀 Нутро</b><small>мысли, чувства, глубокий пов</small></div>
        <div class="lf-seg">${seg.map(([k, l]) => `<button class="${c.mode === k ? 'on' : ''}" data-act="nu-mode" data-v="${k}">${l}</button>`).join('')}</div>
        <div class="lf-hint">${what}</div>
        ${ms ? `<div class="lf-hint">Последний ответ: изнутри ≈ ${ms.inner} слов из ${ms.words} (${ms.share}%)${isDry(ms) ? ' — сухо, в следующий ответ это уйдёт замечанием' : ''}.</div>` : ''}
        ${A.fitHtml?.() || ''}
        ${A.gptHtml?.() || ''}
        <div class="lf-chips wrap"><button class="lf-chip${c.chip !== false ? ' on' : ''}" data-act="nu-chip">чип под ответом</button><button class="lf-chip${peek ? ' on' : ''}" data-act="nu-peek">что уйдёт модели</button></div>
        ${peek ? `<pre class="lf-nu-peek">${esc(text || 'Сейчас ничего: рассказчик, Gemini без режимов и без Мозга, или выключено.')}</pre>` : ''}
    </section>`;
}
