// Мемы (1.1). Раз в несколько ответов Летописец делает мем по этой сцене: выбирает формат и пишет подписи — про
// героев и то, что сейчас творится. Мем сверстан кодом (без картинок и чужих персонажей), одет по эпохе истории:
// сороковые — бумага и печатная машинка, Гидра — сталь, сейчас — как в ленте. Под постом — чип «😂 мем», тап
// раскрывает; в Истории → Витрина → Мемы — лента, «Мем сейчас», ★ и «другой формат». Модель мемов не видит.
// Мем привязан к варианту ответа, как ачивка: свайп прячет, вернёшься — вернётся. Снятое не стирается.
// По мотивам «Внутреннего мира» (sloppyvrush/SillyTavern-InnerWorld, блок «Мемы») — форматы и вёрстка свои.

import { endPart, wholePost } from './reply.js';
import { str, arr } from './hudkit.js';
import { eraOf, storyYear } from './era.js';

let A = null;
export function initMemes(api) { A = api; }
const esc = (v) => A.esc(v);
let rev = 0;   // любая перемена в списке — плашки под постами пересчитываются сразу

function cfg() {
    const s = A.settings();
    if (!s.memes || typeof s.memes !== 'object') s.memes = {};
    const c = s.memes;
    if (c.on === undefined) c.on = true;
    if (![0, 3, 6, 10, 15].includes(c.every)) c.every = 6;   // раз в столько ответов; 0 — только руками
    if (c.chip === undefined) c.chip = true;                  // чип под постом
    if (c.open === undefined) c.open = false;                 // свежий мем под постом — сразу раскрыт
    if (c.smart === undefined) c.smart = false;               // «Мем сейчас» — умной моделью
    return c;
}
const on = () => cfg().on !== false;

function M() {
    const cm = A.chatMeta();
    if (!cm.memes || typeof cm.memes !== 'object') cm.memes = {};
    if (!Array.isArray(cm.memes.list)) cm.memes.list = [];
    return cm.memes;
}

/** Вариант ответа: дата свайпа и его номер (как у ачивок). */
function sidOf(m) {
    if (!m) return '';
    const sw = Number(m.swipe_id ?? 0) || 0;
    const sd = (Array.isArray(m.swipe_info) && m.swipe_info[sw]?.send_date) || m.send_date || '';
    return sd ? `${sd}#${sw}` : `h:${A.hash(m.mes || '')}`;
}
function alive(x) {
    if (!x || x.mes == null || x.mes < 0 || !x.sid) return true;
    const chat = A.chatArr();
    if (sidOf(chat[x.mes]) === x.sid) return true;
    for (let d = 1; d <= 12; d++) for (const k of [x.mes - d, x.mes + d]) if (k >= 0 && k < chat.length && sidOf(chat[k]) === x.sid) { x.mes = k; return true; }
    return false;
}
export function memeList({ all = false } = {}) {
    if (!A?.hasChat?.()) return [];
    return M().list.filter(x => alive(x) && (all || !x.off));
}
export const memeCount = () => { try { return on() ? memeList().length : 0; } catch { return 0; } };
const byId = (id) => M().list.find(x => x.id === id) || null;

/** Эпоха для вида: 40s | hydra | now. */
export function eraNow() {
    try { return eraOf(storyYear()) || 'now'; } catch { return 'now'; }
}

// ───────────── форматы ─────────────

const T = (v) => esc(v ?? '');
const L = (v) => (Array.isArray(v) ? v : String(v || '').split(/\s*(?:;|\n)\s*/)).map(x => str(String(x ?? ''), 90)).filter(Boolean);
const splitEmoji = (t) => {
    const s = String(t || '').trim();
    let first = '';
    try { if (typeof Intl !== 'undefined' && Intl.Segmenter) { for (const { segment } of new Intl.Segmenter('ru', { granularity: 'grapheme' }).segment(s)) { first = segment; break; } } } catch { /* */ }
    if (!first) first = [...s][0] || '';
    return /\p{Extended_Pictographic}/u.test(first) ? [first, s.slice(first.length).trim()] : ['', s];
};
const PAPER = { '40s': 'Вечерний вестник', hydra: 'Нью-Йорк · Новости', now: 'Срочно' };

/**
 * Формат: id, name — подпись, ask — поля для модели, req — обязательные поля, lists — поля-списки [мин, макс],
 * render(d, era) → вёрстка. Формы свои: ни чужих героев, ни фото — только слова, эмодзи и CSS.
 */
export const FORMATS = [
    { id: 'noyes', name: 'Нет / Да', ask: 'no — что герой отвергает; yes — что выбирает вместо', req: ['no', 'yes'],
        render: (d) => `<div class="mm-row"><span class="pic">🙅</span><span class="txt">${T(d.no)}</span></div><div class="mm-row"><span class="pic y">😏</span><span class="txt">${T(d.yes)}</span></div>` },
    { id: 'brain', name: 'Просветление', ask: 'steps — 3–4 строки по нарастающей: от обычного к абсурдно «гениальному»', req: ['steps'], lists: { steps: [3, 4] },
        render: (d) => L(d.steps).slice(0, 4).map((t, k) => `<div class="mm-row l${k + 1}"><span class="txt">${T(t)}</span><span class="pic"><i>🧠</i></span></div>`).join('') },
    { id: 'exit', name: 'Съезд с трассы', ask: 'who — кто за рулём; road — разумное «прямо»; exit — то, что он выбирает на самом деле', req: ['road', 'exit'],
        render: (d) => `<div class="sign"><div class="sl"><b>↑</b><span>${T(d.road)}</span></div><div class="sr"><em>СЪЕЗД</em><b>↗</b><span>${T(d.exit)}</span></div></div>
            <div class="road"><i class="lane"></i><i class="ramp"></i><span class="car"><i>🚗</i>${d.who ? `<small>${T(d.who)}</small>` : ''}</span></div>` },
    { id: 'buttons', name: 'Две кнопки', ask: 'a — первая кнопка; b — вторая кнопка; who — кто мучается выбором', req: ['a', 'b'],
        render: (d) => `<div class="desk"><span class="btn"><small>${T(d.a)}</small><i></i></span><span class="btn"><small>${T(d.b)}</small><i></i></span></div>
            <div class="sweat"><i>😰</i><span>${T(d.who || '')}</span><b>💧</b></div>` },
    { id: 'nobody', name: 'Никто:', ask: 'who — имя героя; act — что он делает без всякой причины', req: ['who', 'act'],
        render: (d) => `<p><b>Никто:</b></p><p><b>Абсолютно никто:</b></p><p><b>${T(d.who)}:</b> ${T(d.act)}</p>` },
    { id: 'expect', name: 'Ожидание / Реальность', ask: 'exp — ожидание; real — реальность', req: ['exp', 'real'],
        render: (d) => `<div class="half a"><small>Ожидание</small><i>✨</i><span>${T(d.exp)}</span></div><div class="half b"><small>Реальность</small><i>🫠</i><span>${T(d.real)}</span></div>` },
    { id: 'starter', name: 'Стартовый набор', ask: 'title — чей набор («Баки после миссии»); items — 4–6 вещей или примет, у каждой эмодзи в начале', req: ['title', 'items'], lists: { items: [3, 6] },
        render: (d) => `<h4>Стартовый набор: ${T(d.title)}</h4><div class="kit">${L(d.items).slice(0, 6).map(t => { const [e, rest] = splitEmoji(t); return `<span><i>${T(e || '▪️')}</i><small>${T(rest)}</small></span>`; }).join('')}</div>` },
    { id: 'iceberg', name: 'Айсберг', ask: 'title — про что айсберг; levels — 4 строки от верхушки (знают все) до самого дна (знают только они)', req: ['levels'], lists: { levels: [3, 5] },
        render: (d) => { const lv = L(d.levels).slice(0, 5); return `<div class="sky">${d.title ? `<h4>${T(d.title)}</h4>` : ''}<div class="lv l1"><span>${T(lv[0])}</span></div></div><div class="sea">${lv.slice(1).map((t, k) => `<div class="lv l${k + 2}"><span>${T(t)}</span></div>`).join('')}</div>`; } },
    { id: 'plan', name: 'План', ask: 's1, s2 — первые шаги плана; s3 — шаг, на котором всё ломается', req: ['s1', 's2', 's3'],
        render: (d) => `${[d.s1, d.s2, d.s3, d.s3].map((t, k) => `<div class="board b${k + 1}"><span><b>${k === 3 ? 3 : k + 1}.</b> ${T(t)}</span>${k === 3 ? '<i>😳</i>' : '<i>👉</i>'}</div>`).join('')}` },
    { id: 'tellme', name: 'Скажи, не говоря', ask: 'x — кем назвать («что ты солдат»); reply — ответ, который выдаёт его с головой; who — кто отвечает', req: ['x', 'reply'],
        render: (d) => `<p class="q">Скажи, ${T(d.x)}, не говоря, ${T(d.x)}</p><div class="ans"><i>🗣</i><span>${d.who ? `<small>${T(d.who)}</small>` : ''}${T(d.reply)}</span></div>` },
    { id: 'align', name: 'Мировоззрение', ask: 'title — про что таблица; cells — 9 коротких ячеек по порядку: законопослушный добрый, нейтральный добрый, хаотичный добрый, законопослушный нейтральный, истинно нейтральный, хаотичный нейтральный, законопослушный злой, нейтральный злой, хаотичный злой', req: ['cells'], lists: { cells: [6, 9] },
        render: (d) => { const c = L(d.cells); const h = ['Порядок', 'Нейтрал', 'Хаос']; const v = ['Добро', 'Нейтрал', 'Зло']; return `${d.title ? `<h4>${T(d.title)}</h4>` : ''}<div class="grid"><span></span>${h.map(x => `<em>${x}</em>`).join('')}${[0, 1, 2].map(r => `<em class="v">${v[r]}</em>${[0, 1, 2].map(k => `<span class="c c${r}${k}">${T(c[r * 3 + k] || '—')}</span>`).join('')}`).join('')}</div>`; } },
    { id: 'tier', name: 'Тир-лист', ask: 'title — что ранжируем; s, a, b, c — что в каждом ряду, через запятую', req: ['s', 'a'],
        render: (d) => `${d.title ? `<h4>${T(d.title)}</h4>` : ''}${['s', 'a', 'b', 'c'].filter(k => d[k]).map(k => `<div class="tr t${k}"><b>${k.toUpperCase()}</b><span>${String(d[k]).split(/\s*,\s*/).filter(Boolean).slice(0, 5).map(x => `<i>${T(x)}</i>`).join('')}</span></div>`).join('')}` },
    { id: 'pov', name: 'POV', ask: 'pov — кто ты в этой сцене («ты — кофеварка на кухне у Баки»); line — подпись-реплика; emoji — один эмодзи настроения', req: ['pov', 'line'],
        render: (d) => `<p class="top">POV: ${T(d.pov)}</p><i class="big">${T(splitEmoji(d.emoji)[0] || '👀')}</i><p class="cap">${T(d.line)}</p>` },
    { id: 'headline', name: 'Заголовок', ask: 'paper — название газеты или канала; head — громкий заголовок; sub — подзаголовок', req: ['head'],
        render: (d, e) => `<div class="mast"><b>${T(d.paper || PAPER[e] || PAPER.now)}</b><small>${e === '40s' ? 'Экстренный выпуск' : e === 'hydra' ? 'Срочно' : 'BREAKING'}</small></div><h3>${T(d.head)}</h3>${d.sub ? `<p>${T(d.sub)}</p>` : ''}<div class="cols"><i></i><i></i><i></i></div>` },
    { id: 'chat', name: 'Переписка', ask: 'msgs — 2–4 реплики: [{"who":"имя","t":"текст"}]', req: ['msgs'],
        render: (d, e) => { const list = arr(d.msgs).slice(0, 4); const first = list[0]?.who || ''; return `${e === '40s' ? '<h5>Телеграмма</h5>' : ''}${list.map(x => `<div class="bub ${A.norm(x.who) === A.norm(first) ? 'l' : 'r'}"><small>${T(x.who)}</small><span>${T(x.t)}${e === '40s' ? ' ТЧК' : ''}</span></div>`).join('')}`; } },
    { id: 'they', name: 'Они не знают', ask: 'who — кто стоит в углу; me — что он знает и молчит («что я…»)', req: ['me'],
        render: (d) => `<div class="crowd">💃🕺🥳🎉🕺💃</div><div class="corner"><span class="th">Они не знают, ${T(d.me)}</span><i>🧍</i>${d.who ? `<small>${T(d.who)}</small>` : ''}</div>` },
    { id: 'then', name: 'Как начиналось / Как идёт', ask: 'then — как всё начиналось; now — как оно сейчас', req: ['then', 'now'],
        render: (d) => `<div class="st a"><small>Как начиналось</small><i>☕</i><span>${T(d.then)}</span></div><div class="st b"><small>Как идёт</small><i>🔥</i><span>${T(d.now)}</span></div>` },
    { id: 'curve', name: 'Колокол', ask: 'low — простая мысль; mid — заумная паника посередине; high — та же простая мысль, но мудро', req: ['low', 'mid', 'high'],
        render: (d) => `<svg viewBox="0 0 300 120" preserveAspectRatio="none" aria-hidden="true"><path d="M0 118 C70 118 95 8 150 8 S230 118 300 118" /></svg>
            <span class="p lo"><i>🙂</i>${T(d.low)}</span><span class="p mi"><i>😭</i>${T(d.mid)}</span><span class="p hi"><i>🧘</i>${T(d.high)}</span>` },
    { id: 'calm', name: 'Всё нормально', ask: 'who — кто сидит посреди пожара; line — что он говорит, будто всё в порядке', req: ['line'],
        render: (d) => `<div class="fire">🔥🔥🔥🔥🔥🔥</div><div class="mid"><i>☕</i>${d.who ? `<small>${T(d.who)}</small>` : ''}</div><div class="fire">🔥🔥🔥🔥🔥🔥</div><p>«${T(d.line)}»</p>` },
    { id: 'wanted', name: 'Розыск', ask: 'who — кого ищут; crime — за что (смешно, по сцене); reward — награда', req: ['who', 'crime'],
        render: (d) => `<h3>Разыскивается</h3><div class="mug"><i>👤</i></div><b class="nm">${T(d.who)}</b><p>за ${T(d.crime)}</p>${d.reward ? `<div class="rw">Награда: ${T(d.reward)}</div>` : ''}` },
    { id: 'review', name: 'Отзыв', ask: 'what — что оцениваем; stars — от 1 до 5; text — сам отзыв; who — кто пишет', req: ['what', 'text'], nums: { stars: [1, 5] },
        render: (d) => { const n = Math.max(1, Math.min(5, Math.round(Number(d.stars) || 3))); return `<div class="stars">${'★'.repeat(n)}<s>${'★'.repeat(5 - n)}</s></div><b class="what">${T(d.what)}</b><p>«${T(d.text)}»</p><small>— ${T(d.who || 'проверенный покупатель')}</small>`; } },
    { id: 'quote', name: 'Великие слова', ask: 'text — пафосная цитата из сцены (или почти); who — кто сказал; when — когда или где', req: ['text', 'who'],
        render: (d) => `<blockquote>${T(d.text)}</blockquote><small>— ${T(d.who)}${d.when ? `, ${T(d.when)}` : ''}</small>` },
    { id: 'bingo', name: 'Бинго', ask: 'title — бинго чего («бинго ссоры Баки и Хеди»); cells — 9 клеток; hit — номера выпавших клеток 1–9', req: ['cells'], lists: { cells: [6, 9] },
        render: (d) => { const c = L(d.cells); const hit = new Set(arr(d.hit).map(Number)); return `<h4>Бинго${d.title ? `: ${T(d.title)}` : ''}</h4><div class="bg">${[0, 1, 2, 3, 4, 5, 6, 7, 8].map(k => `<span class="${hit.has(k + 1) ? 'hit' : ''}">${T(c[k] || '—')}</span>`).join('')}</div>`; } },
    { id: 'poster', name: 'Плакат', ask: 'top — верхняя строка; big — главный лозунг, 2–4 слова; bottom — нижняя строка', req: ['big'],
        render: (d) => `<i class="band"></i>${d.top ? `<small class="t">${T(d.top)}</small>` : ''}<b>${T(d.big)}</b>${d.bottom ? `<small class="b">${T(d.bottom)}</small>` : ''}` },
];
const FMT = Object.fromEntries(FORMATS.map(f => [f.id, f]));

/** Ответ модели → { f, d } или null. */
export function normMeme(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const f = FMT[str(raw.f, 20)];
    if (!f) return null;
    const d = {};
    for (const [k, v] of Object.entries(raw)) {
        if (k === 'f') continue;
        if (k === 'msgs') { d.msgs = arr(v).map(x => ({ who: str(x?.who, 40), t: str(x?.t, 120) })).filter(x => x.t).slice(0, 4); continue; }
        if (k === 'hit') { d.hit = arr(v).map(Number).filter(n => Number.isInteger(n) && n >= 1 && n <= 9).slice(0, 9); continue; }
        if (f.lists?.[k]) { d[k] = L(v).slice(0, f.lists[k][1]); continue; }
        if (f.nums?.[k]) { const n = Number(v); if (Number.isFinite(n)) d[k] = Math.max(f.nums[k][0], Math.min(f.nums[k][1], Math.round(n))); continue; }
        if (typeof v === 'string' || typeof v === 'number') d[k] = str(String(v), 120);
    }
    for (const k of f.req) {
        const v = d[k];
        if (v == null || (Array.isArray(v) ? !v.length : !String(v).trim())) return null;
    }
    for (const [k, [min]] of Object.entries(f.lists || {})) if ((d[k] || []).length < min) return null;
    return { f: f.id, d };
}

/** Мем → вёрстка. */
export function memeHtml(x) {
    const f = FMT[x?.f];
    if (!f) return '';
    const era = ['40s', 'hydra', 'now'].includes(x.era) ? x.era : 'now';
    let inner = '';
    try { inner = f.render(x.d || {}, era); } catch (e) { console.warn('[Life] мем', e); return ''; }
    return `<figure class="lf-meme f-${f.id} e-${era}"><div class="lf-mm">${inner}</div><figcaption><span>${esc(f.name)}</span><i>✦ Life</i></figcaption></figure>`;
}

// ───────────── Летописец ─────────────

const fmtList = (skip = '') => FORMATS.filter(f => f.id !== skip).map(f => `- ${f.id} «${f.name}»: ${f.ask}`).join('\n');
const ERA_WORD = { '40s': 'сороковые, война — без смартфонов и интернета', hydra: 'Гидра, 2010-е', now: 'наши дни' };

function memeRule(era) {
    return `
meme — в этот раз ОБЯЗАТЕЛЬНО: мем по ЭТОЙ сцене — про героев и то, что сейчас творится, как в фандомных пабликах: смешно, тепло или с чёрным юмором, но без злобы к героям. Эпоха истории: ${ERA_WORD[era] || ERA_WORD.now} — шутки и реалии под неё. Выбери ОДИН формат, который лучше всего ложится на сцену (не каждый раз один и тот же), и заполни его поля коротко: подпись — до 10 слов, без кавычек вокруг. Формат: {"f":"id формата", …поля}. Форматы:
${fmtList()}`;
}

/** Сколько ответов (не её постов) после поста last до i включительно. */
function botsSince(last, i) {
    const chat = A.chatArr();
    let n = 0;
    for (let k = Math.max(0, last + 1); k <= i && k < chat.length; k++) if (chat[k] && !chat[k].is_user && !chat[k].is_system) n++;
    return n;
}

export function memeChron(i) {
    if (!A?.hasChat?.() || !on()) return null;
    const c = cfg();
    if (!c.every) return null;
    const s = M();
    const at = Number.isInteger(i) ? i : A.chatArr().length - 1;
    const m = A.chatArr()[at];
    if (!m || m.is_user) return null;
    // этот вариант уже с мемом (перечитать) — оставить его как есть
    const sid = sidOf(m);
    if (s.list.some(x => x.src === 'post' && x.mes === at && x.sid === sid)) return null;
    // счёт — от последнего живого мема: свайпнула ответ с мемом — новому варианту можно свой
    const last = Math.max(-1, ...memeList({ all: true }).filter(x => x.src === 'post' && x.mes < at).map(x => x.mes));
    if (botsSince(last, at) < c.every) return null;
    return { key: '"meme": null', rule: memeRule(eraNow()), tokens: 220, input: '' };
}

export function memeAfterPost(i, j, m) {
    if (!on()) return;
    const msg = m || A.chatArr()[i];
    if (!msg || msg.is_user || msg.is_system || !j || !('meme' in j)) return;
    const s = M();
    const sid = sidOf(msg);
    const r = normMeme(j.meme);
    if (!r) return;
    s.list = s.list.filter(x => !(x.src === 'post' && x.mes === i && x.sid === sid));
    const x = push({ ...r, mes: i, sid, src: 'post' });
    if (cfg().open) opened.add(x.id);
    A.saveMeta(); rev++;
    A.paintSoon?.();
}

function push(rec) {
    const s = M();
    const x = { id: `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, era: eraNow(), at: Date.now(), ...rec };
    s.list.push(x);
    if (s.list.length > 300) {
        const dead = s.list.filter(y => !alive(y));
        const drop = new Set((dead.length ? dead : s.list.filter(y => y.off && !y.fav)).slice(0, s.list.length - 300).map(y => y.id));
        s.list = s.list.filter(y => !drop.has(y.id));
    }
    return x;
}

// ───────────── мем руками ─────────────

const SYS = `Ты делаешь мемы по ролевой истории на русском — как в фандомных пабликах: про героев и то, что сейчас творится в сцене. Смешно, тепло или с чёрным юмором, но без злобы к героям. Не пересказывай сцену — найди в ней шутку.
Выбери ОДИН формат и заполни его поля коротко: подпись — до 10 слов, без кавычек вокруг. Ответь только JSON: {"f":"id формата", …поля}.
Форматы:
`;

async function makeFor(i, { not = '', only = '' } = {}) {
    const chat = A.chatArr();
    const m = chat[i];
    if (!m) throw new Error('нет поста');
    let prev = '';
    for (let k = i - 1; k >= 0 && !prev; k--) if (chat[k] && !chat[k].is_system) prev = endPart(A.plainText(chat[k].mes), 900);
    let cast = [];
    try { cast = (A.castNames?.(A.worldState()) || []).slice(0, 8); } catch { /* */ }
    const era = eraNow();
    const pick = only && FMT[only] ? `Формат — строго ${only}.` : not ? `Не формат ${not} — возьми другой.` : '';
    const user = `Эпоха истории: ${ERA_WORD[era] || ERA_WORD.now}.${cast.length ? ` Герои: ${cast.join(', ')}.` : ''}${pick ? ` ${pick}` : ''}\n\n${prev ? `Перед этим:\n${prev}\n\n` : ''}Пост:\n${wholePost(A.plainText(m.mes), 24000)}`;
    const ask = cfg().smart && A.askDeepJson ? A.askDeepJson : A.askJson;
    const j = await ask([{ role: 'system', content: SYS + fmtList() }, { role: 'user', content: user }], 900, { check: (x) => !!normMeme(x), what: 'Мем' });
    return normMeme(j);
}

const lastPost = () => {
    const chat = A.chatArr();
    for (let k = chat.length - 1; k >= 0; k--) if (chat[k] && !chat[k].is_user && !chat[k].is_system) return k;
    return -1;
};

// ───────────── вид ─────────────

const opened = new Set();
const ui = { f: '', busy: '' };

const actsHtml = (x, where) => `<div class="lf-meme-acts">
    <button class="lf-chip${x.fav ? ' on' : ''}" data-act="mem-fav" data-id="${esc(x.id)}">${x.fav ? '★' : '☆'}</button>
    <button class="lf-chip" data-act="mem-redo" data-id="${esc(x.id)}"${ui.busy === x.id ? ' disabled' : ''}>${ui.busy === x.id ? '…' : '↻ другой формат'}</button>
    ${where === 'hub' && x.mes >= 0 ? `<button class="lf-chip" data-act="jump" data-mes="${x.mes}">#${x.mes}</button>` : ''}
    ${x.off ? `<button class="lf-chip" data-act="mem-on" data-id="${esc(x.id)}">↩ вернуть</button>` : `<button class="lf-chip" data-act="mem-off" data-id="${esc(x.id)}">✕</button>`}
</div>`;

/** История → Витрина → Мемы. */
export function memesHtml() {
    const c = cfg();
    const head = `<div class="lf-pagehead"><h1>Мемы</h1><span class="lf-subtitle">${A.icon('smile')} По сценам вашей истории — сами раз в несколько ответов. Модель их не видит</span></div>`;
    if (!c.on) return `${head}<div class="lf-empty small">Мемы выключены.</div><div class="lf-chips wrap"><button class="lf-chip" data-act="mem-tog" data-k="on">${A.icon('power')} Включить</button></div>`;
    const all = memeList({ all: true });
    const list = all.filter(x => !x.off && (ui.f !== 'fav' || x.fav)).slice().reverse();
    const off = all.filter(x => x.off);
    const favN = all.filter(x => !x.off && x.fav).length;
    return `${head}
    <button class="lf-btn primary full" data-act="mem-now"${ui.busy === 'now' ? ' disabled' : ''}>${ui.busy === 'now' ? '<span class="lf-spin"></span> Придумываю…' : '😂 Мем сейчас — по последнему ответу'}</button>
    ${all.length ? `<div class="lf-chips wrap"><button class="lf-chip${!ui.f ? ' on' : ''}" data-act="mem-f" data-v="">Все · ${all.length - off.length}</button><button class="lf-chip${ui.f === 'fav' ? ' on' : ''}" data-act="mem-f" data-v="fav">★ Избранное · ${favN}</button></div>` : ''}
    ${list.length ? `<div class="lf-memes">${list.slice(0, 60).map(x => `<div class="lf-meme-w">${memeHtml(x)}${actsHtml(x, 'hub')}</div>`).join('')}</div>` : `<div class="lf-empty small">${all.length ? 'Тут пусто.' : `Пока ни одного. Первый появится сам${c.every ? ` — раз в ${c.every} ${A.plural(c.every, 'ответ', 'ответа', 'ответов')}` : ''}, или жми «Мем сейчас».`}</div>`}
    ${A.sec('Как часто', c.every ? `раз в ${c.every} ${A.plural(c.every, 'ответ', 'ответа', 'ответов')}` : 'только руками')}
    <div class="lf-chips wrap">${[[0, 'только руками'], [3, '3'], [6, '6'], [10, '10'], [15, '15']].map(([k, t]) => `<button class="lf-chip${c.every === k ? ' on' : ''}" data-act="mem-every" data-v="${k}">${t}</button>`).join('')}</div>
    <div class="lf-chips wrap">
        <button class="lf-chip${c.chip ? ' on' : ''}" data-act="mem-tog" data-k="chip">чип под постом</button>
        <button class="lf-chip${c.open ? ' on' : ''}" data-act="mem-tog" data-k="open">сразу раскрыт</button>
        <button class="lf-chip${c.smart ? ' on' : ''}" data-act="mem-tog" data-k="smart">«Мем сейчас» — умной моделью</button>
    </div>
    <div class="lf-hint">Мем пишет Летописец тем же запросом, что и остальное, — отдельно не платишь. «Мем сейчас» и «другой формат» — отдельный запрос. Форматов ${FORMATS.length}; в сороковых мем одет в бумагу, в Гидре — в сталь.</div>
    ${off.length ? `<details class="lf-nv-day"><summary>${A.icon('undo')}<span><b>Снятые</b><small>${off.length}</small></span>${A.icon('chevD', 'dim')}</summary>
        <div class="lf-memes dim">${off.slice().reverse().slice(0, 30).map(x => `<div class="lf-meme-w">${memeHtml(x)}${actsHtml(x, 'hub')}</div>`).join('')}</div></details>` : ''}`;
}

/** Живые мемы для плашек: один расчёт на проход по постам. */
let live = { t: 0, key: '', list: [] };
function liveList() {
    const chat = A.chatArr();
    const key = `${rev}:${chat.length}:${M().list.length}:${sidOf(chat[chat.length - 1])}`;
    if (key === live.key && Date.now() - live.t < 400) return live.list;
    live = { t: Date.now(), key, list: memeList() };
    return live.list;
}

export function paintMeme(el, id) {
    const c = on() ? cfg() : null;
    const list = c?.chip ? liveList().filter(x => x.mes === id) : [];
    const old = el.querySelector(':scope .lf-memec');
    if (!list.length) { old?.remove(); return; }
    const html = `<div class="lf-memec lf-own">${list.map(x => {
        const open = opened.has(x.id);
        return `<button class="lf-memec-b${open ? ' on' : ''}" data-act="mem-open" data-id="${esc(x.id)}">😂 <span>мем</span><small>${esc(FMT[x.f]?.name || '')}</small></button>${open ? `<div class="lf-memec-box">${memeHtml(x)}${actsHtml(x, 'chat')}</div>` : ''}`;
    }).join('')}</div>`;
    const sig = A.hash(html);
    if (old && old.dataset.sig === sig) return;
    const tmp = document.createElement('div');
    tmp.innerHTML = html;
    const node = tmp.firstElementChild;
    node.dataset.sig = sig;
    if (old) old.replaceWith(node); else (el.querySelector('.mes_block') || el).append(node);
}

// ───────────── клики ─────────────

export async function memeClick(act, el) {
    if (!act?.startsWith('mem-')) return false;
    const c = cfg();
    switch (act) {
        case 'mem-open': { const id = el.dataset.id; if (opened.has(id)) opened.delete(id); else opened.add(id); A.paintSoon?.(); return true; }
        case 'mem-f': ui.f = el.dataset.v || ''; break;
        case 'mem-every': c.every = Number(el.dataset.v) || 0; A.saveSettings(); break;
        case 'mem-tog': { const k = el.dataset.k; if (['on', 'chip', 'open', 'smart'].includes(k)) c[k] = !c[k]; A.saveSettings(); A.paintSoon?.(); break; }
        case 'mem-fav': case 'mem-off': case 'mem-on': {
            const x = byId(el.dataset.id);
            if (!x) return true;
            if (act === 'mem-fav') x.fav = !x.fav;
            else x.off = act === 'mem-off';
            A.saveMeta(); rev++;
            A.paintSoon?.();
            break;
        }
        case 'mem-now': {
            if (ui.busy) return true;
            const i = lastPost();
            if (i < 0) { A.toast('info', 'В чате ещё нет ответа', '😂 Мемы'); return true; }
            ui.busy = 'now';
            A.render();
            try {
                const r = await makeFor(i);
                if (!r) throw new Error('модель не прислала мем');
                const m = A.chatArr()[i];
                const x = push({ ...r, mes: i, sid: sidOf(m), src: 'me' });
                opened.add(x.id);
                A.saveMeta(); rev++;
                A.paintSoon?.();
            } catch (e) {
                console.warn('[Life] мем', e);
                A.toast('warning', esc(String(e?.message || e)), '😂 Мемы');
            } finally { ui.busy = ''; }
            break;
        }
        case 'mem-redo': {
            const x = byId(el.dataset.id);
            if (!x || ui.busy) return true;
            ui.busy = x.id;
            A.paintSoon?.();
            if (A.ui?.open) A.render();
            try {
                const i = x.mes >= 0 ? x.mes : lastPost();
                const r = await makeFor(i, { not: x.f });
                if (!r) throw new Error('модель не прислала мем');
                Object.assign(x, r, { era: x.era || eraNow(), redo: (x.redo || 0) + 1 });
                A.saveMeta(); rev++;
            } catch (e) {
                console.warn('[Life] мем', e);
                A.toast('warning', esc(String(e?.message || e)), '😂 Мемы');
            } finally { ui.busy = ''; A.paintSoon?.(); }
            break;
        }
        default: return false;
    }
    if (A.ui?.open) A.render();
    return true;
}

export function memeRecs(i) {
    if (!on()) return [];
    return memeList().filter(x => x.mes === i).map(x => ({ id: `mem:${x.id}`, g: 'Мемы', icon: 'smile', t: `😂 мем: ${FMT[x.f]?.name || x.f}`, del: () => { x.off = true; rev++; } }));
}

export const _memes = { cfg, M, botsSince, normMeme, opened };
