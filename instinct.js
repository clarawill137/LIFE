// 🧭 Инстинкты по настроению (1.7.0, 15.12.2026). Её выбор: «Хуярь все 16» — сверка с Character Chemistry Manager 2.6.4
// (Tane4ka, на основе Fetish Manager от MommyCat; AGPL-3.0) и её гайдом «Mood-Driven Initiative Prompt Guide».
// Идеи — оттуда, код свой (NOTICE-CCM.md).
//
// У каждого персонажа на каждое настроение Life («Внутри» → Состояние, плюс «Ровно» и свои настроения) — короткие
// «инстинкты»: не что сделать, а какой шаг он склонен сделать сам. Конкретное действие модель придумывает по сцене.
// Сила 1–10, шанс — кубик кодом, не больше N на персонажа в ход (по умолчанию 2), всего на ответ — не больше «потолка»,
// без повторов; quiet и «за неё» — без инстинктов, продолжение — с тем же броском. Настроение ставит Летописец (как было)
// или сама модель меткой ⟦LF:алиас=id⟧ в конце ответа — без отдельного запроса; метка вырезается из поста.
// 📌 закрепить — во «Внутри». 18+ здесь нет: близость и романтика — у Будуара (вайбы, фетиши, жесты).

import { STATES, CALM, customStates, stateInfo, prof, innerOn, innerStateOf, innerAutoState, innerPinState, innerPresent, innerAddPart } from './inner.js';
import { ICON_NAMES, icon } from './icons.js';
import { cardText, loreFor } from './lore.js';
import { setMesText } from './mend.js';
import { mount } from './hudkit.js';

let A = null;
const DEF = { on: true, src: 'chron', ind: true, cap: 3, max: 2, moods: {}, bak: {} };
const TITLE = 'Инстинкты';

export function initInst(api) {
    A = api;
    try { innerAddPart((who) => innerBlock(who)); } catch (e) { console.warn('[Life] инстинкты: внутри', e); }
    globalThis.LifeInstincts = {
        backup: () => backup(),
        takeCcm: (who, def, pr) => takeCcm(who, def, pr),
        isIntimate: (def) => ccmIntimate(def),
        moods: () => moodsAll().map(m => ({ id: m.id, name: m.name, icon: m.icon, cond: m.cond })),
    };
}

// ───────────── мелочи ─────────────

const esc = (v) => A.esc(v);
const str = (v, n = 400) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const int = (v, d = 0) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? n : d; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const short = (n) => A.shortName(A.canonName(n));
const norm = (v) => String(v ?? '').toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9 ]+/gi, ' ').replace(/\s+/g, ' ').trim();
const userShort = () => { try { return A.shortName(A.canonName(A.ctx().name1)) || A.ctx().name1 || 'она'; } catch { return 'она'; } };
const isUser = (n) => { try { return A.sameName(n, A.ctx().name1); } catch { return false; } };
const uid = () => `i${Math.random().toString(36).slice(2, 9)}`;
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const roll100 = () => Math.floor(Math.random() * 100) + 1;

export function instCfg() {
    const s = A.settings();
    if (!s.inst || typeof s.inst !== 'object') s.inst = {};
    const c = s.inst;
    for (const [k, v] of Object.entries(DEF)) if (c[k] === undefined) c[k] = JSON.parse(JSON.stringify(v));
    if (!c.moods || typeof c.moods !== 'object') c.moods = {};
    if (!c.bak || typeof c.bak !== 'object') c.bak = {};
    return c;
}
const cfg = () => instCfg();
const M = () => A.chatMeta();

/** Профиль инстинктов персонажа (общий на все чаты; в другой эпохе — профиль облика, как всё во «Внутри»). */
function P(who) {
    const p = prof(who);
    if (!p.inst || typeof p.inst !== 'object') p.inst = {};
    const x = p.inst;
    if (!x.moods || typeof x.moods !== 'object') x.moods = {};
    if (!x.over || typeof x.over !== 'object') x.over = {};
    return x;
}
function aiChars() {
    const out = [];
    try { for (const n of A.groupMembers().map(A.canonName)) if (n && !isUser(n) && !out.some(x => A.sameName(x, n))) out.push(n); } catch { /* */ }
    return out;
}
const fem = (who) => { try { return !!prof(who).fem; } catch { return false; } };

// ───────────── настроения ─────────────

/** Как играть встроенное: «хорошее настроение: шутки…» → условие без подписи. */
const condOf = (s) => String(s[4] || '').replace(/^[^:]+:\s*/, '');

/** Все настроения (общие): Ровно, встроенные Life, свои. */
export function moodsAll() {
    return [CALM, ...STATES, ...customStates()].map(s => ({ id: s[0], name: s[1], nameF: s[2], icon: s[3], cond: s[0].startsWith('m_') ? String(cfg().moods[s[0]]?.cond || '') : condOf(s), custom: s[0].startsWith('m_') }));
}
/** Настроение у этого персонажа: общее + своё поверх (имя, иконка, условие; «не бывает у него»). */
export function moodFor(who, id) {
    const base = moodsAll().find(m => m.id === id);
    if (!base) return null;
    const o = who ? P(who).over[id] || {} : {};
    const f = who ? fem(who) : false;
    return { ...base, label: str(o.name, 40) || (f ? base.nameF : base.name), icon: o.icon || base.icon, cond: str(o.cond, 300) || base.cond, off: !!o.off, own: !!(o.name || o.icon || o.cond || o.off) };
}
export function moodsFor(who) { return moodsAll().map(m => moodFor(who, m.id)).filter(Boolean); }

/** Настроение сейчас: состояние «Внутри» (Летописец, метка ответа или её рука) — иначе «Ровно». */
export function curMood(who) {
    const st = innerStateOf(who);
    const id = st?.id || 'calm';
    const m = moodFor(who, id);
    return m && !m.off ? id : 'calm';
}
function items(who, mood) {
    const x = P(who);
    if (!Array.isArray(x.moods[mood])) x.moods[mood] = [];
    return x.moods[mood];
}
export function fixItem(v) {
    return { id: str(v?.id, 20) || uid(), t: str(v?.t, 60), x: str(v?.x, 400), s: clamp(int(v?.s, 5), 1, 10), c: clamp(int(v?.c, 35), 0, 100), on: v?.on !== false, src: str(v?.src, 10) || 'me' };
}
function maxFor(who) {
    const m = P(who).max;
    return m === null || m === undefined || m === '' ? clamp(int(cfg().max, 2), 0, 6) : clamp(int(m, 2), 0, 6);
}
const instOnFor = (who) => cfg().on !== false && P(who).on !== false && innerOn(who);
/** Подпись персонажа: своё имя в этом чате (п. 13) или короткое. */
export function localName(who) {
    try { const n = M().instNames?.[A.canonName(who)]; return str(n, 40) || short(who); } catch { return short(who); }
}

// ───────────── кубик и заметка модели ─────────────

/** Бросок на ответ: у каждого присутствующего — свои инстинкты по настроению; шанс — кубик, лимит, потом общий потолок. */
export function instRoll(type = 'normal') {
    const c = cfg();
    const out = [];
    const present = shuffle(innerPresent().filter(instOnFor));
    for (const who of present) {
        const mood = curMood(who);
        const pass = items(who, mood).filter(x => x.on && x.x).map(x => ({ x, r: roll100() })).filter(o => o.r <= o.x.c);
        for (const o of shuffle(pass).slice(0, maxFor(who))) out.push({ who, mood, id: o.x.id, t: o.x.t, x: o.x.x, s: o.x.s, c: o.x.c, r: o.r });
    }
    const cap = clamp(int(c.cap, 3), 0, 12);
    return { at: A.chatArr().length, type, ts: Date.now(), items: out.length > cap ? shuffle(out).slice(0, cap) : out, who: present.map(w => [w, curMood(w)]) };
}
const fill = (t, who, U) => String(t || '').replace(/\{\{\s*user\s*\}\}/gi, U).replace(/\{\{\s*char\s*\}\}/gi, short(who));
export function rollText(list) {
    if (!list?.length) return '';
    const U = userShort();
    const lines = list.map(it => `${short(it.who)} (${(moodFor(it.who, it.mood)?.label || it.mood).toLowerCase()}): «${it.t || 'инстинкт'}», сила ${it.s}/10 — ${fill(it.x, it.who, U)}`);
    return `[Инстинкты — что персонаж склонен сделать сам, по своему настроению, в этом ответе. Это импульс, не сценарий: конкретный шаг придумай по сцене, из его характера и привычек; если сейчас совсем не к месту — пропусти. Сила 1 — едва заметный оттенок, 10 — ведёт сцену. Каждый — только своему персонажу, на других не переносить. Не решай за ${U}: её слова, чувства и решения — её. Отношения сами не двигай.\n${lines.join('\n')}]`;
}

/** Заметка модели. consume — настоящий ответ: бросаем заново (свайп и реролл — тоже); продолжение — тот же бросок. */
export function instPrompt(type, consume = false) {
    if (!A) return '';
    const c = cfg();
    if (c.on === false || type === 'quiet' || type === 'impersonate') return '';
    const m = M();
    let roll = m.instRoll || null;
    if (consume && type !== 'continue') { roll = instRoll(type); m.instRoll = roll; try { A.saveMeta(); } catch { /* */ } }
    else if (consume && type === 'continue' && roll && roll.at !== A.chatArr().length - 1) roll = null;
    return roll ? rollText(roll.items) : '';
}

// ───────────── метка настроения в ответе (п. 8) ─────────────

const TR = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'c', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya' };
/** Алиас для метки: латиницей, по первому слову имени; одинаковые — с цифрой. Тот же список — та же раздача. */
export function aliasesOf(list) {
    const out = new Map();
    const used = new Set();
    for (const who of list) {
        const first = String(A.canonName(who) || who).split(/[\s.,]+/)[0].toLowerCase();
        let a = [...first].map(ch => TR[ch] ?? ch).join('').replace(/[^a-z0-9]/g, '') || 'p';
        let k = a;
        for (let n = 2; used.has(k); n++) k = `${a}${n}`;
        used.add(k);
        out.set(who, k);
    }
    return out;
}
const TAG_RE = /(?:⟦|\[\[)\s*LF\s*:\s*([^⟧\]]{1,400})(?:⟧|\]\])/gi;
const TAG_HAS = /(?:⟦|\[\[)\s*LF\s*:/i;

/** Настроение из метки: id, 'ok' или подпись по-русски («игрив», «ровно»). */
function moodFromTag(v, who) {
    const t = norm(v);
    if (!t) return null;
    if (['ok', 'off', 'calm', 'ровно', 'нейтрально', 'neutral', 'none'].includes(t)) return 'calm';
    const all = moodsFor(who).filter(m => !m.off);
    const byId = all.find(m => m.id === t.replace(/\s+/g, '_'));
    if (byId) return byId.id;
    const byName = all.find(m => norm(m.label) === t || norm(m.name) === t || norm(m.nameF) === t || (t.length >= 4 && norm(m.label).startsWith(t.slice(0, 5))));
    return byName ? byName.id : null;
}
/** Разбор метки: пары [кто, настроение] и текст без метки. */
export function parseTag(text, list = aiChars()) {
    const pairs = [];
    const al = aliasesOf(list);
    const whoOf = (k) => {
        const n = norm(k);
        for (const [w, a] of al) if (a === n.replace(/\s+/g, '')) return w;
        return list.find(w => norm(short(w)) === n || norm(A.canonName(w)) === n || norm(String(A.canonName(w)).split(' ')[0]) === n) || null;
    };
    const clean = String(text || '').replace(TAG_RE, (_, body) => {
        for (const part of String(body).split(/[;,]/)) {
            const m = part.match(/^\s*([^=:]+?)\s*[=:]\s*(.+?)\s*$/);
            if (!m) continue;
            const who = whoOf(m[1]);
            const id = who ? moodFromTag(m[2], who) : null;
            if (who && id && !pairs.some(p => p[0] === who)) pairs.push([who, id]);
        }
        return '';
    }).replace(/\n{3,}/g, '\n\n').replace(/\s+$/, '');
    return { pairs, clean };
}

/** Строчка модели: когда настроение ставит она сама меткой (Инстинкты → ⚙ → кто ставит настроение). */
export function instTagPrompt(type) {
    if (!A) return '';
    const c = cfg();
    if (c.on === false || c.src !== 'tag' || type === 'quiet' || type === 'impersonate') return '';
    const list = innerPresent().filter(w => innerOn(w));
    if (!list.length) return '';
    const al = aliasesOf(aiChars().filter(w => innerOn(w)));
    const rows = list.map(w => {
        const st = innerStateOf(w);
        return `${al.get(w) || w} — ${short(w)}: сейчас ${(moodFor(w, curMood(w))?.label || 'ровно').toLowerCase()}${st?.manual ? ' (закреплено — не менять)' : ''}`;
    });
    const ids = moodsAll().map(m => `${m.id} — ${m.name.toLowerCase()}${m.cond ? `: ${m.cond}` : ''}`);
    return `[Настроение персонажей — служебная метка. Если к концу ответа у кого-то из них настроение СМЕНИЛОСЬ, в самом конце ответа, отдельной строкой, напиши ⟦LF:алиас=id; алиас=id⟧ — только сменившихся. Не сменилось — ничего не пиши. Только по тому, что на самом деле в ответе; прежнее настроение — контекст, а не цель; настроение одного на другого не переносить; закреплённых не трогать.\nКто: ${rows.join('; ')}\nНастроения (id — когда): ${ids.join('; ')}]`;
}

/** Ответ пришёл: вырезать метку (в любом режиме — чтобы не осталась в тексте) и, если ставит метка, — применить. */
export async function instTagTake(i) {
    if (!A) return false;
    const m = A.chatArr()[i];
    if (!m || m.is_user || m.is_system || typeof m.mes !== 'string' || !TAG_HAS.test(m.mes)) return false;
    const { pairs, clean } = parseTag(m.mes);
    try { if (clean !== m.mes && clean.trim()) await setMesText(i, clean); } catch (e) { console.warn('[Life] инстинкты: метка', e); }
    const c = cfg();
    if (c.on === false || c.src !== 'tag' || !pairs.length) return true;
    let moved = false;
    for (const [who, id] of pairs) moved = innerAutoState(who, id, 'по метке ответа', i, 'tag') || moved;
    if (moved) { try { A.saveMeta(); A.updatePrompt?.(); A.paintSoon?.(); } catch { /* */ } }
    return true;
}
/** Модели: метки из старых постов не уходят (если где-то осталась). */
export function instTagStrip(chat) {
    for (const m of chat || []) if (m && typeof m.mes === 'string' && TAG_HAS.test(m.mes)) m.mes = m.mes.replace(TAG_RE, '').replace(/\s+$/, '');
}

// ───────────── под постом: смена настроения (п. 11) ─────────────

export function paintInst(el, id) {
    if (!A) return;
    const c = cfg();
    const list = c.on !== false && c.ind !== false ? (M().instLog?.[String(id)] || []) : [];
    if (!list.length) { mount(el, 'lf-inst-ind', '', A.hash); return; }
    const lbl = (who, mid) => (mid ? (moodFor(who, mid)?.label || mid) : 'ровно').toLowerCase();
    const html = `<div class="lf-inst-ind lf-own">${list.map(x => {
        const to = moodFor(x.who, x.to || 'calm');
        return `<span>${icon(to?.icon || 'waves')} ${esc(localName(x.who))} · ${esc(lbl(x.who, x.from))} → <b>${esc(lbl(x.who, x.to))}</b></span>`;
    }).join('')}</div>`;
    mount(el, 'lf-inst-ind', html, A.hash);
}

// ───────────── проверка по гайду (п. 5) ─────────────

const PROACTIVE = /(начина|затева|придумыв|придума|предлага|предлож|зов[её]т|позов|приглаша|замеча|замети|делит|рассказ|ищет|пробу|импровиз|устраива|спрашива|показыва|вспомина|наход|бер[её]т|провер|подход|тян[её]тся|превраща|шутит|поддразн|забот|дела[её]т|сделает|прос[ия]т|отвлека|говорит|скаж|вовлека|тащит|затащ|включа|касается|обнимает|initiat|invent|invit|notic|propos|experiment|shar|seek|improvis|attempt|offer|start|suggest|\bask)/i;
const PASSIVE = /(чувству[ею]т? себя|счастлив|радуется|грустит|нравится ему|ему приятно|\bfeels?\b|\bis happy\b|\benjoys\b)/i;
const CONTROL = /((\{\{\s*user\s*\}\}|она)\s+(чувству|соглаша|хочет|говорит|отвечает|решает|краснеет|смеётся|улыбается|влюбля|не может)|заставля|вынужда|\{\{\s*user\s*\}\}\s+(feels|agrees|says|wants|decides|blushes))/i;
const FORCE = /(признаётся в любви|признание в любви|руку и сердце|выйти за него|поженит|целует впервые|первый поцелуй|переспать|(?<![а-яёa-z0-9])секс|marr(y|iage)|confess(es)? (his |her )?love|first kiss)/i;
const SPECIFIC = /(\d|наперегонки|до ближайш|ближайшего|в парке|в кафе|в баре|на пляже|на крыше|nearest|race to)/i;
const words = (t) => new Set(norm(t).split(' ').filter(w => w.length > 3));
function similar(a, b) {
    const x = words(a), y = words(b);
    if (!x.size || !y.size) return 0;
    let n = 0;
    for (const w of x) if (y.has(w)) n++;
    return n / Math.min(x.size, y.size);
}
/** Флажки по чек-листу гайда: сам ли начинает, не пассивно, не решает за неё, не двигает отношения, не слишком конкретно, не повтор. */
export function lint(x, siblings = []) {
    const t = String(x?.x || '');
    const f = [];
    if (!t.trim()) return ['пусто'];
    if (!PROACTIVE.test(t)) f.push('пассивно — кто начинает?');
    else if (PASSIVE.test(t)) f.push('чувство, а не шаг');
    if (CONTROL.test(t)) f.push('решает за неё');
    if (FORCE.test(t)) f.push('двигает отношения силой');
    if (SPECIFIC.test(t) || t.length > 260) f.push('слишком конкретно');
    const twin = siblings.find(y => y.id !== x.id && y.x && similar(y.x, t) >= 0.6);
    if (twin) f.push(`повтор «${twin.t || 'другого'}»`);
    return f;
}

// ───────────── заготовки по гайду (п. 6) ─────────────

const S = (t, x, s = 5, c = 35) => ({ t, x, s, c });
export const STARTERS = {
    calm: [
        S('Маленький жест', 'Находит естественный повод сделать для {{user}} что-то заботливое — по своему характеру и по моменту.'),
        S('Своё дело', 'Занят чем-то своим и между делом вовлекает {{user}}: показывает, просит помочь или спрашивает мнения.'),
        S('Новая тема', 'Сам заводит разговор — о том, что заметил вокруг или что давно хотел спросить.'),
        S('Поделиться', 'Делится чем-то из своего дня, прошлого или мыслей — коротко и к месту.'),
        S('Что дальше', 'Предлагает, чем заняться дальше, исходя из того, что уже происходит.', 4, 30),
    ],
    good: [
        S('Повод для радости', 'Замечает в происходящем повод для улыбки и делится им с {{user}}.'),
        S('Затея', 'Придумывает небольшую совместную затею, подходящую к месту и времени.'),
        S('Комплимент к месту', 'Находит, что искренне отметить в {{user}}, — своими словами, без пафоса.', 4, 30),
        S('Щедрость', 'Предлагает разделить что-то своё — еду, вещь, время или планы.'),
        S('Шутка в тему', 'Шутит о том, что сейчас происходит, — по своему чувству юмора.'),
    ],
    playful: [
        S('Игривый повод', 'Находит в происходящем игривую возможность и придумывает, как вовлечь {{user}}.', 6, 40),
        S('Мелкая шалость', 'Замечает повод для безобидной шалости и импровизирует по атмосфере.'),
        S('Вызов', 'Придумывает шуточный спор или вызов из того, что уже происходит.'),
        S('Поддразнить', 'Поддразнивает {{user}} — тепло, по-своему, не задевая больного.'),
        S('Игра на ходу', 'Превращает рутину в маленькую игру со своими правилами.', 4, 30),
    ],
    thoughtful: [
        S('Вспомнилось', 'Вспоминает что-то из своего прошлого и находит естественный способ рассказать об этом {{user}}.'),
        S('Вопрос всерьёз', 'Задаёт {{user}} вопрос, который давно его занимает, — и правда слушает ответ.'),
        S('Разница', 'Замечает интересную разницу между своим опытом и опытом {{user}} и сам начинает об этом разговор.'),
        S('Тихая забота', 'Без слов делает что-то полезное, пока думает о своём.', 4, 30),
        S('Мысль вслух', 'Проговаривает вслух мысль, которая не даёт ему покоя, — коротко, без исповеди.'),
    ],
    sulky: [
        S('Забота назло', 'Делает что-то заботливое, демонстративно не глядя на {{user}}: дуется, но не бросает.'),
        S('Намёк', 'Намекает на то, что задело, — по-своему, не прямо.'),
        S('Свой угол', 'Демонстративно занимается своим, но оставляет {{user}} повод подойти.', 4, 30),
        S('Первый шаг', 'Ищет, как помириться, не потеряв лица, — по своему характеру.', 4, 25),
    ],
    irritated: [
        S('Делом, а не словом', 'Сбрасывает раздражение в действие — чинит, убирает, тренируется — и цепляет {{user}} краем.'),
        S('Резкая честность', 'Прямо и коротко говорит, что раздражает, — без жестокости.'),
        S('Пар', 'Ищет, на что направить злость, только не на {{user}}.', 4, 30),
        S('Перегнул', 'Замечает, что перегнул, и по-своему это исправляет.', 4, 25),
    ],
    restless: [
        S('Проверка', 'Сам проверяет то, что тревожит, — двери, окна, телефон, обстановку — и объясняет {{user}} или нет, по характеру.'),
        S('Прикрыть', 'Ищет, как ненавязчиво оградить {{user}} от того, что его тревожит.'),
        S('Занять руки', 'Находит себе дело, чтобы не сорваться, и зовёт {{user}} или нет.', 4, 30),
        S('План', 'Предлагает план на случай, если опасение подтвердится.', 4, 25),
    ],
    tired: [
        S('Ближе', 'Ищет повод оказаться рядом с {{user}} — сесть, привалиться, остаться.'),
        S('Простое предложение', 'Предлагает что-то тихое и простое — поесть, лечь, помолчать вместе.'),
        S('Честно', 'Признаёт усталость по-своему — шуткой, ворчанием или молча.', 4, 30),
        S('Последнее дело', 'Доделывает что-то для {{user}}, хотя валится с ног.', 4, 25),
    ],
    unwell: [
        S('Держится', 'Скрывает, что плохо, и пытается делать всё как обычно — и это видно.'),
        S('Мелкая просьба', 'Просит о чём-то маленьком — воды, тишины, руку — по-своему, не жалуясь.', 4, 30),
        S('Отвлечь', 'Отвлекает {{user}} от своего состояния разговором или делом.', 4, 30),
    ],
    sad: [
        S('К теплу', 'Тянется к {{user}} — касанием, присутствием, вопросом — без объяснений.'),
        S('Воспоминание', 'Делится воспоминанием, которое сейчас тянет, — коротко, по-своему.'),
        S('Ритуал', 'Делает что-то привычное, что его держит, и приглашает {{user}} рядом.', 4, 30),
        S('Забота наоборот', 'Заботится о {{user}}, чтобы не думать о своём.', 4, 30),
    ],
};
/** Свои настроения из гайда — заготовками (п. 6). */
export const STARTER_MOODS = [
    { name: 'Любопытен', nameF: 'Любопытна', icon: 'search', cond: 'Любопытство, интерес, хочется понять или узнать новое.', items: [
        S('Любопытный обмен', 'Замечает интересную разницу между своим опытом и опытом {{user}} и сам начинает разговор об этом.'),
        S('Как это устроено', 'Разбирается в чём-то новом вокруг и вовлекает в это {{user}}.'),
        S('Вопрос в лоб', 'Спрашивает {{user}} о том, что давно хотел узнать.', 4, 30),
        S('Эксперимент', 'Пробует что-то новое — блюдо, путь, способ — и зовёт {{user}} с собой.', 4, 30),
    ] },
    { name: 'Тепло', icon: 'heart', cond: 'Тепло, нежность, ностальгия, привязанность.', items: [
        S('Поделиться воспоминанием', 'Вспоминает значимую традицию или случай из детства и находит естественный способ о нём рассказать.'),
        S('Маленький жест', 'Находит повод сделать для {{user}} что-то заботливое — по характеру и по моменту.'),
        S('Вместе', 'Предлагает что-то сделать вдвоём — без повода.', 4, 30),
        S('Сказать важное', 'Говорит {{user}} что-то тёплое — своими словами, без пафоса.', 4, 25),
    ] },
    { name: 'Смущён', nameF: 'Смущена', icon: 'smile', cond: 'Смущение, восхищение, хочется внимания, тянет поддразнить.', items: [
        S('Внимание', 'Ищет повод попасть в поле зрения {{user}} — неловко и по-своему.'),
        S('Шуткой', 'Прячет смущение за шуткой или подколкой.'),
        S('Показать', 'Будто между делом показывает {{user}} то, чем гордится.', 4, 30),
    ] },
    { name: 'Настороже', icon: 'shield', cond: 'Настороженность, осторожность, доверие растёт медленно.', items: [
        S('Проверка доверия', 'Даёт {{user}} маленький шанс — проверяет, можно ли довериться.'),
        S('Наблюдение', 'Замечает в {{user}} что-то, о чём молчал, и решает, сказать ли.', 4, 30),
        S('Шаг навстречу', 'Делает маленький шаг навстречу — и смотрит, что будет.', 4, 25),
    ] },
];
/** Своё настроение: найти по имени или завести. → id */
export function ensureMood(name, icon0 = 'star', cond = '', nameF = '') {
    const c = cfg();
    const n = str(name, 40);
    if (!n) return null;
    const builtin = moodsAll().find(m => !m.custom && (norm(m.name) === norm(n) || norm(m.nameF) === norm(n)));
    if (builtin) return builtin.id;
    const have = Object.entries(c.moods).find(([, d]) => norm(d?.name) === norm(n));
    if (have) { if (have[1].off) delete have[1].off; return have[0]; }
    let id = `m_${[...norm(n)].map(ch => TR[ch] ?? ch).join('').replace(/[^a-z0-9]/g, '').slice(0, 8) || 'x'}`;
    for (let k = 2; c.moods[id]; k++) id = `${id.replace(/\d+$/, '')}${k}`.slice(0, 14);
    c.moods[id] = { name: n, nameF: str(nameF, 40) || '', icon: ICON_NAMES.includes(icon0) ? icon0 : 'star', cond: str(cond, 300) };
    return id;
}
function addItems(who, mood, list, src = 'me') {
    const have = items(who, mood);
    let n = 0;
    for (const v of list || []) {
        const it = fixItem({ ...v, src });
        if (!it.x || have.some(y => norm(y.x) === norm(it.x) || (it.t && norm(y.t) === norm(it.t) && similar(y.x, it.x) >= 0.5))) continue;
        have.push(it);
        n++;
    }
    return n;
}

// ───────────── машина и проверка умной моделью (пп. 4–5) ─────────────

const GUIDE = `Правила (гайд «Mood-Driven Initiative»):
- Инстинкт — короткий заголовок (2–4 слова) и ОДНА фраза по-русски с активным глаголом: начинает, придумывает, зовёт, замечает, предлагает, пробует, делится, ищет, импровизирует, затевает, показывает, спрашивает.
- Импульс, а не сценарий: гибко, под любую подходящую сцену; без конкретных предметов, мест и событий («вызывает её наперегонки до дерева» — плохо; «придумывает шуточный вызов из того, что происходит» — хорошо).
- Не пассивное чувство («радуется, когда она рядом» — плохо; «находит, как включить её в то, что делает» — хорошо).
- Не ломает момент: без насильно вставленных игр, перебиваний, признаний и больших событий.
- Никогда не решает за {{user}}: её действия, слова, чувства, согласие и решения — её.
- Отношения не двигает силой: близость, доверие, влечение, признания — только как уже сложилось.
- Из характера: культура, юмор, привычки, память, умения, ограничения, отношения — ничего общего и безличного.
- Без повторов: у каждого инстинкта своя цель.
- Пиши {{user}} буквально, вместо имени героини.`;

async function personBrief(who) {
    let card = '';
    let lore = '';
    try { card = cardText(who, 6000); } catch { /* */ }
    try { lore = await loreFor(who, { max: 7000 }); } catch { /* */ }
    return [`Персонаж: ${A.canonName(who)}`, card ? `Карточка:\n${card}` : '', lore ? `Лорбук:\n${lore}` : ''].filter(Boolean).join('\n\n');
}
function haveText(who) {
    return moodsFor(who).map(m => { const l = items(who, m.id); return l.length ? `${m.id} (${m.label}): ${l.map(x => `«${x.t}» ${x.x}`).join(' | ')}` : ''; }).filter(Boolean).join('\n');
}

/** ✨ Машина инстинктов: по карточке и лорбуку — 3–5 настроений по 5–8 инстинктов (или только выбранные). → сколько нового. */
export async function machine(who, only = [], seed = null) {
    const moods = moodsFor(who).filter(m => !m.off && m.id !== 'aroused');
    const list = moods.map(m => `${m.id} — ${m.label}: ${m.cond || m.label}`).join('\n');
    const want = only.length ? `Заполни только эти настроения: ${only.join(', ')}.` : 'Выбери 3–5 настроений, самых живых для него, — из списка или своих новых (в "new").';
    const sys = `Ты пишешь «инстинкты» персонажа для ролевой истории на русском — короткие подсказки, какой шаг он склонен сделать САМ, по своей инициативе, в данном настроении. Конкретное действие модель придумает по сцене: ты задаёшь импульс, не сценарий.\n\n${GUIDE}\n\nОтвет — строго один JSON: {"moods":[{"id":"playful","items":[{"t":"Заголовок","x":"Одна фраза.","s":5,"c":35}]}],"new":[{"name":"Настроение","icon":"star","cond":"Когда: одна короткая фраза про чувства.","items":[...]}]}. s — сила 1–10 (умеренно, чаще 3–7), c — шанс 15–60. 5–8 инстинктов на настроение. Не повторяй то, что уже есть.`;
    const user = [await personBrief(who), `Настроения (id — когда):\n${list}`, want, seed ? `Возьми за основу эти заготовки и подгони под него (характер, речь, привычки):\n${seed}` : '', haveText(who) ? `Уже есть — не повторять:\n${haveText(who)}` : ''].filter(Boolean).join('\n\n');
    const j = await A.askDeepJson([{ role: 'system', content: sys }, { role: 'user', content: user }], 3500, { what: 'инстинкты', check: (x) => Array.isArray(x?.moods) || Array.isArray(x?.new) });
    let n = 0;
    for (const m of Array.isArray(j?.moods) ? j.moods : []) {
        const id = moods.find(x => x.id === str(m?.id, 20))?.id;
        if (id) n += addItems(who, id, Array.isArray(m.items) ? m.items : [], 'ai');
    }
    for (const m of Array.isArray(j?.new) ? j.new : []) {
        const id = ensureMood(m?.name, m?.icon, m?.cond);
        if (id) n += addItems(who, id, Array.isArray(m.items) ? m.items : [], 'ai');
    }
    return n;
}

/** ✓ Проверка по чек-листу гайда умной моделью: вердикт и правка на каждый. → [{ id, ok, why, fix }] */
export async function aiCheck(who, mood) {
    const l = items(who, mood).filter(x => x.x);
    if (!l.length) return [];
    const sys = `Ты проверяешь «инстинкты» персонажа ролевой истории по чек-листу гайда. На каждый: начинает ли он что-то сам? меняется ли конкретный шаг от сцены? свой ли он, из характера? оставляет ли {{user}} свободу? не двигает ли отношения силой? не повтор ли другого?\n\n${GUIDE}\n\nОтвет — строго JSON: [{"id":"…","ok":true,"why":"коротко, если не ок","fix":"переписанная фраза, если не ок"}].`;
    const user = `${await personBrief(who)}\n\nНастроение: ${moodFor(who, mood)?.label}\nИнстинкты:\n${l.map(x => `${x.id} — «${x.t}»: ${x.x}`).join('\n')}`;
    const j = await A.askDeepJson([{ role: 'system', content: sys }, { role: 'user', content: user }], 2500, { what: 'проверка инстинктов', check: (x) => Array.isArray(x) });
    return (Array.isArray(j) ? j : []).map(r => ({ id: str(r?.id, 20), ok: r?.ok !== false, why: str(r?.why, 160), fix: str(r?.fix, 400) })).filter(r => l.some(x => x.id === r.id));
}

// ───────────── Character Chemistry → инстинкты (п. 7) ─────────────

const INTIMATE = /(flirt|spicy|sex|intim|aftercare|after care|arous|lust|erot|kink|seduc|horny|foreplay|секс|флирт|интим|возбужд|страст|похот|прелюд|постел|соблазн|эрот|после близост|после секса)/i;
/** Режим CCM про близость (флирт, искра, секс, после) — это Будуар; остальное — инстинкты Life. */
export function ccmIntimate(def) {
    const id = String(def?.id || '');
    if (['flirt', 'spicy', 'sex', 'aftercare'].includes(id)) return true;
    return INTIMATE.test(`${def?.name || ''} ${def?.condition || def?.cond || ''}`);
}
/** Файл или настройки CCM → [{ name, modes: [{ def, prompts }] }] только не про близость. */
export function ccmParse(j) {
    const env = j?.format === 'character-chemistry-profile' ? { characters: [j.profile], modeDefinitions: j.modeDefinitions }
        : j?.format === 'character-chemistry-manager' ? j.settings
            : j && typeof j === 'object' && Array.isArray(j.characters) ? j : null;
    if (!env || typeof env !== 'object') return null;
    const defs = env.modeDefinitions && typeof env.modeDefinitions === 'object' ? env.modeDefinitions : {};
    const out = [];
    for (const ch of Array.isArray(env.characters) ? env.characters : []) {
        if (!ch || typeof ch !== 'object') continue;
        const local = ch.localModes && typeof ch.localModes === 'object' ? ch.localModes : {};
        const modes = [];
        for (const [mid, prompts] of Object.entries(ch.modes || {})) {
            const def = { id: mid, ...(defs[mid] || {}), ...(local[mid] || {}) };
            if (mid === 'off' || ccmIntimate(def)) continue;
            const pr = (Array.isArray(prompts) ? prompts : []).filter(p => p && (str(p.text) || str(p.label)));
            if (pr.length) modes.push({ def, prompts: pr });
        }
        if (modes.length) out.push({ name: str(ch.name, 80) || 'Без имени', modes });
    }
    return out;
}
const CCM_ICON = { 'fa-star': 'star', 'fa-fire': 'flame', 'fa-heart': 'heart', 'fa-mug-hot': 'coffee', 'fa-moon': 'moon', 'fa-sun': 'sun', 'fa-book': 'book', 'fa-music': 'music', 'fa-leaf': 'tree', 'fa-face-smile': 'smile', 'fa-shield-halved': 'shield', 'fa-house': 'home', 'fa-bolt': 'zap', 'fa-cloud-rain': 'rain', 'fa-gamepad': 'dice', 'fa-handshake': 'handshake', 'fa-user-group': 'users', 'fa-magnifying-glass': 'search', 'fa-gift': 'gift', 'fa-paw': 'paw' };
/** Один промпт CCM в инстинкты персонажа (Будуар зовёт для режимов не про близость). → 1/0 */
export function takeCcm(who, def, pr) {
    if (!who || !pr) return 0;
    const id = ensureMood(def?.name || def?.id || 'Своё', CCM_ICON[def?.icon] || 'star', def?.condition || def?.cond || '');
    if (!id) return 0;
    return addItems(who, id, [{ t: str(pr.label, 60) || str(pr.text, 40), x: pr.text, s: int(pr.strength, 5), c: int(pr.chance, 35), on: pr.enabled !== false }], 'ccm');
}
function ccmHere() { try { const x = A.ctx().extensionSettings?.character_chemistry_manager; return x && Array.isArray(x.characters) && x.characters.length ? x : null; } catch { return null; } }

// ───────────── запасная копия чата (п. 16) ─────────────

function chatKey() {
    try { const c = A.ctx(); const id = c.getCurrentChatId?.() || ''; return id ? `${c.groupId ? 'g' : 'c'}:${id}` : ''; } catch { return ''; }
}
/** Её руки в этом чате — свои имена и 📌 закрепления — копией в настройки: оборвалось сохранение чата — вернётся. */
export function backup() {
    try {
        if (!A.hasChat?.()) return;
        const k = chatKey();
        if (!k) return;
        const c = cfg();
        const m = M();
        const pins = {};
        for (const who of aiChars()) { const st = innerStateOf(who); if (st?.pin) pins[A.canonName(who)] = st.id; }
        const names = { ...(m.instNames || {}) };
        const at = Date.now();
        m.instStamp = at;
        if (!Object.keys(pins).length && !Object.keys(names).length) delete c.bak[k];
        else c.bak[k] = { at, pins, names };
        const keys = Object.entries(c.bak).sort((a, b) => (b[1]?.at || 0) - (a[1]?.at || 0)).map(([x]) => x);
        for (const x of keys.slice(30)) delete c.bak[x];
        A.saveMeta(); A.saveSettings();
    } catch (e) { console.warn('[Life] инстинкты: копия', e); }
}
/** Открыла чат: копия свежее шапки чата — вернуть закрепления и имена. */
export function instChatOpen() {
    try {
        if (!A.hasChat?.()) return false;
        const b = cfg().bak[chatKey()];
        const m = M();
        if (!b || (m.instStamp || 0) >= (b.at || 0)) return false;
        let n = 0;
        if (b.names && Object.keys(b.names).length) { m.instNames = { ...b.names, ...(m.instNames || {}) }; n++; }
        for (const [who, id] of Object.entries(b.pins || {})) { const st = innerStateOf(who); if (!st?.pin && innerPinState(who, id)) n++; }
        m.instStamp = b.at;
        A.saveMeta();
        if (n) A.toast?.('info', 'Вернула закрепления настроений и имена этого чата из запасной копии.', TITLE, { timeOut: 3500 });
        return n > 0;
    } catch { return false; }
}

// ───────────── «Внутри»: блок и окно ─────────────

function bars(x) {
    return `<i class="lf-ist-bars"><em style="--v:${x.s * 10}%"><b>сила ${x.s}</b></em><em style="--v:${x.c}%"><b>🎲 ${x.c}%</b></em></i>`;
}
function cardHtml(who, mood, x, list) {
    const f = lint(x, list);
    return `<div class="lf-ist-c${x.on ? '' : ' off'}">
        <button class="lf-ist-main" data-act="ist-edit" data-name="${esc(who)}" data-mood="${esc(mood)}" data-id="${esc(x.id)}">
            <b>${esc(x.t || 'Без названия')}${x.src === 'ai' ? ' <small>✨</small>' : x.src === 'ccm' ? ' <small>⚗</small>' : ''}</b>
            <span>${esc(x.x)}</span>
            ${bars(x)}
            ${f.length ? `<small class="lf-ist-warn">⚠ ${esc(f.join(' · '))}</small>` : ''}
        </button>
        <button class="lf-ist-tog" data-act="ist-tog" data-name="${esc(who)}" data-mood="${esc(mood)}" data-id="${esc(x.id)}">${x.on ? 'вкл' : 'выкл'}</button>
    </div>`;
}
function lastHtml(who) {
    const r = M().instRoll;
    if (!r?.items) return '';
    const mine = r.items.filter(it => A.sameName(it.who, who));
    const was = (r.who || []).some(([w]) => A.sameName(w, who));
    if (!was) return '';
    return `<div class="lf-ist-last">🎲 В прошлый ответ: ${mine.length ? mine.map(it => `<b>${esc(it.t || 'инстинкт')}</b> <small>${it.s}/10 · выпало ${it.r} из ${it.c}</small>`).join(' · ') : '<small>кубик промолчал</small>'}</div>`;
}

/** Блок во «Внутри» — после «Состояния»: инстинкты на настроение, что сейчас. */
export function innerBlock(who) {
    const c = cfg();
    if (!innerOn(who)) return '';
    if (c.on === false) return `${A.sec('Инстинкты', 'выключены')}<button class="lf-btn ghost full" data-act="ist-on">${icon('target')} Включить инстинкты</button>`;
    const mood = curMood(who);
    const m = moodFor(who, mood);
    const list = items(who, mood);
    const all = moodsFor(who).reduce((n, x) => n + items(who, x.id).length, 0);
    return `${A.sec('Инстинкты', `${(m?.label || '').toLowerCase()} · ${list.filter(x => x.on).length} из ${list.length}`)}
    <div class="lf-ist">
        ${list.length ? list.slice(0, 4).map(x => cardHtml(who, mood, x, list)).join('') + (list.length > 4 ? `<button class="lf-link" data-act="ist-open" data-name="${esc(who)}" data-mood="${esc(mood)}">ещё ${list.length - 4} ›</button>` : '')
            : `<div class="lf-empty small">На «${esc((m?.label || '').toLowerCase())}» у ${esc(localName(who))} инстинктов нет${all ? ` (всего ${all} на других настроениях)` : ''}. ✨ Машина напишет по карточке, 🌱 — заготовки по гайду.</div>`}
        ${lastHtml(who)}
        <div class="lf-actions"><button class="lf-btn" data-act="ist-open" data-name="${esc(who)}" data-mood="${esc(mood)}">${icon('layers')} Все настроения</button><button class="lf-btn" data-act="ist-add" data-name="${esc(who)}" data-mood="${esc(mood)}">${icon('plus')} Инстинкт</button></div>
    </div>`;
}

let ui = { who: '', mood: '' };
/** Окно: все настроения персонажа, инстинкты, машина, заготовки, проверка, Character Chemistry, лимит, своё имя. */
export function instSheet(who, mood = '') {
    ui = { who, mood: mood || (ui.who && A.sameName(ui.who, who) ? ui.mood : '') || curMood(who) };
    if (!moodFor(who, ui.mood)) ui.mood = 'calm';
    const x = P(who);
    const now = curMood(who);
    const ms = moodsFor(who);
    const m = moodFor(who, ui.mood);
    const list = items(who, ui.mood);
    const lim = x.max === null || x.max === undefined || x.max === '' ? null : int(x.max, 2);
    const chips = ms.map(y => `<button class="lf-chip${y.id === ui.mood ? ' on' : ''}${y.off ? ' off' : ''}" data-act="ist-mood" data-name="${esc(who)}" data-mood="${esc(y.id)}">${icon(y.icon)} ${esc(y.label)}${y.id === now ? ' ●' : ''}${items(who, y.id).length ? ` <small>${items(who, y.id).length}</small>` : ''}</button>`).join('');
    A.openSheet(`${icon('target')} Инстинкты — ${esc(localName(who))}`, `
        <div class="lf-hint">Не что сделать, а какой шаг ${esc(short(who))} склонен сделать сам, когда он в этом настроении. Конкретное действие модель придумывает по сцене. ● — настроение сейчас.</div>
        <div class="lf-chips wrap lf-ist-moods">${chips}<button class="lf-chip" data-act="ist-mood-new" data-name="${esc(who)}">${icon('plus')} своё</button></div>
        <div class="lf-ist-mhead">${icon(m.icon)}<span><b>${esc(m.label)}</b>${m.own ? ' <small>своё у него</small>' : ''}<small>${esc(m.cond || '')}</small></span><button class="lf-link" data-act="ist-mood-edit" data-name="${esc(who)}" data-mood="${esc(m.id)}">✎</button></div>
        ${m.off ? '<div class="lf-hint">У него этого настроения не бывает — инстинкты не уходят.</div>' : ''}
        <div class="lf-ist">${list.length ? list.map(y => cardHtml(who, ui.mood, y, list)).join('') : '<div class="lf-empty small">Пусто.</div>'}</div>
        <div class="lf-actions"><button class="lf-btn" data-act="ist-add" data-name="${esc(who)}" data-mood="${esc(ui.mood)}">${icon('plus')} Инстинкт</button><button class="lf-btn" data-act="ist-check" data-name="${esc(who)}" data-mood="${esc(ui.mood)}">${icon('check')} Проверить</button></div>
        ${A.sec('Написать')}
        <div class="lf-actions"><button class="lf-btn" data-act="ist-machine" data-name="${esc(who)}" data-v="one">${icon('sparkles')} Машина: «${esc(m.label)}»</button><button class="lf-btn" data-act="ist-machine" data-name="${esc(who)}" data-v="all">${icon('sparkles')} Машина: 3–5 настроений</button></div>
        <div class="lf-actions"><button class="lf-btn" data-act="ist-start" data-name="${esc(who)}">🌱 Заготовки по гайду</button><button class="lf-btn" data-act="ist-ccm" data-name="${esc(who)}">⚗ Из Character Chemistry</button></div>
        ${A.sec('Сколько за ответ', `у ${esc(short(who))}`)}
        <div class="lf-chips wrap"><button class="lf-chip${lim === null ? ' on' : ''}" data-act="ist-max" data-name="${esc(who)}" data-v="">как везде (${cfg().max})</button>${[0, 1, 2, 3, 4].map(n => `<button class="lf-chip${lim === n ? ' on' : ''}" data-act="ist-max" data-name="${esc(who)}" data-v="${n}">${n}</button>`).join('')}</div>
        <div class="lf-hint">0 — у него инстинкты молчат. Кубик честный: из выпавших берётся не больше лимита, сила на отбор не влияет.</div>
        ${A.sec('В этом чате зову', 'подпись под постом и здесь; профиль не трогает')}
        <div class="lf-inline"><input type="text" data-in="ist-lname" value="${esc(M().instNames?.[A.canonName(who)] || '')}" placeholder="${esc(short(who))}"><button class="lf-btn" data-act="ist-lname" data-name="${esc(who)}">${icon('check')}</button></div>
        ${lastHtml(who)}
        <button class="lf-btn ghost full" data-act="ist-cfg">${icon('settings')} Инстинкты везде: кто ставит настроение, потолок, свои настроения</button>`);
}

function editSheet(who, mood, x) {
    const it = x || fixItem({ t: '', x: '', s: 5, c: 35 });
    const ms = moodsFor(who);
    A.openSheet(`${icon('target')} ${x ? 'Инстинкт' : 'Новый инстинкт'} — ${esc(localName(who))}`, `
        <div class="lf-field"><label>Заголовок</label><input type="text" data-in="ist-t" value="${esc(it.t)}" placeholder="Мелкая шалость"></div>
        <div class="lf-field"><label>Импульс — одна фраза с действием</label><textarea data-in="ist-x" rows="3" placeholder="Замечает повод для безобидной шалости и импровизирует по атмосфере.">${esc(it.x)}</textarea></div>
        <div class="lf-field"><label>Сила — <b data-out="ist-s">${it.s}</b>/10 <small>1 — едва заметный оттенок, 10 — ведёт сцену</small></label><input type="range" min="1" max="10" step="1" value="${it.s}" data-in="ist-s" data-rng="ist-s"></div>
        <div class="lf-field"><label>🎲 Шанс — <b data-out="ist-c">${it.c}</b>%</label><input type="range" min="0" max="100" step="5" value="${it.c}" data-in="ist-c" data-rng="ist-c"></div>
        <div class="lf-field"><label>Настроение</label><select data-in="ist-mood">${ms.map(m => `<option value="${esc(m.id)}" ${m.id === mood ? 'selected' : ''}>${esc(m.label)}</option>`).join('')}</select></div>
        ${x ? `<div class="lf-hint">${esc(lint(it, items(who, mood)).join(' · ') || 'По чек-листу гайда — без замечаний.')}</div>` : '<div class="lf-hint">Хорошо: он начинает сам, шаг подстраивается под сцену, из его характера, её решения — её. Пиши {{user}} вместо её имени.</div>'}
        <button class="lf-btn primary full" data-act="ist-save" data-name="${esc(who)}" data-mood="${esc(mood)}" data-id="${esc(x ? it.id : '')}">${icon('check')} Записать</button>
        ${x ? `<button class="lf-btn ghost full" data-act="ist-del" data-name="${esc(who)}" data-mood="${esc(mood)}" data-id="${esc(it.id)}">${icon('trash')} Удалить</button>` : ''}`);
}

/** Настроение: общее своё (who пуст) или его вариант поверх общего (имя, иконка, условие, «не бывает у него»). */
function moodSheet(id, who = '') {
    const c = cfg();
    const base = id ? moodsAll().find(m => m.id === id) : null;
    const o = who && id ? P(who).over[id] || {} : {};
    const d = id && base?.custom ? c.moods[id] || {} : {};
    const name = who ? (o.name || '') : (d.name || '');
    const ic = who ? (o.icon || base?.icon || 'star') : (d.icon || base?.icon || 'star');
    const cond = who ? (o.cond || '') : (d.cond || '');
    const title = !id ? 'Своё настроение' : who ? `${base?.name} — у ${short(who)}` : base?.name;
    A.openSheet(`${icon(ic)} ${esc(title || 'Настроение')}`, `
        ${who && id ? `<div class="lf-hint">Поверх общего: пустое поле — как у всех (${esc(base?.name)}: ${esc(base?.cond || '')}).</div>` : '<div class="lf-hint">Настроение — по чувствам, не по месту и не по событию: одна короткая фраза. Летописец (или метка ответа) поставит его, когда подходит.</div>'}
        <div class="lf-field"><label>Название</label><input type="text" data-in="ism-name" value="${esc(name)}" placeholder="${esc(who && base ? base.name : 'Любопытен')}"></div>
        ${!who ? `<div class="lf-field"><label>Название для неё (если другое)</label><input type="text" data-in="ism-namef" value="${esc(d.nameF || '')}" placeholder="Любопытна"></div>` : ''}
        <div class="lf-field"><label>Когда — одной фразой</label><textarea data-in="ism-cond" rows="2" placeholder="${esc(who && base ? base.cond : 'Любопытство, интерес, хочется понять новое.')}">${esc(cond)}</textarea></div>
        <div class="lf-field"><label>Иконка</label><input type="hidden" data-in="ism-icon" value="${esc(ic)}"><div class="lf-ico-grid">${ICON_NAMES.map(n => `<button class="${n === ic ? 'on' : ''}" data-act="ism-ico" data-v="${n}" title="${n}">${icon(n)}</button>`).join('')}</div></div>
        <button class="lf-btn primary full" data-act="ism-save" data-mood="${esc(id || '')}" data-name="${esc(who)}">${icon('check')} Записать</button>
        ${who && id ? `<button class="lf-btn ghost full" data-act="ism-off" data-mood="${esc(id)}" data-name="${esc(who)}">${o.off ? 'Бывает у него — вернуть' : 'У него такого не бывает'}</button>${(o.name || o.icon || o.cond || o.off) ? `<button class="lf-btn ghost full" data-act="ism-reset" data-mood="${esc(id)}" data-name="${esc(who)}">↺ Как у всех</button>` : ''}` : ''}
        ${!who && id && base?.custom ? `<button class="lf-btn ghost full" data-act="ism-del" data-mood="${esc(id)}">${icon('trash')} Удалить настроение</button>` : ''}`);
}

function cfgSheet() {
    const c = cfg();
    const own = moodsAll().filter(m => m.custom);
    A.openSheet(`${icon('settings')} Инстинкты везде`, `
        <button class="lf-row lf-ist-row${c.on !== false ? ' on' : ''}" data-act="ist-on"><span><b>${c.on !== false ? '◉' : '○'} Инстинкты по настроению</b><small>у кого в сцене есть инстинкты на его настроение — кубик, и модели уходит импульс</small></span></button>
        ${A.sec('Кто ставит настроение')}
        <div class="lf-seg"><button class="${c.src !== 'tag' ? 'on' : ''}" data-act="ist-src" data-v="chron">🧠 Летописец</button><button class="${c.src === 'tag' ? 'on' : ''}" data-act="ist-src" data-v="tag">🏷 Метка в ответе</button></div>
        <div class="lf-hint">${c.src === 'tag' ? 'Сама модель в конце ответа пишет ⟦LF:алиас=настроение⟧ — без отдельного запроса; метку я вырезаю из поста. Летописец настроение не трогает.' : 'Летописец читает пост и ставит настроение (как было). Метку, если модель её всё же напишет, вырежу.'} 📌 во «Внутри» — закрепить, и никто не тронет.</div>
        <button class="lf-row lf-ist-row${c.ind !== false ? ' on' : ''}" data-act="ist-ind"><span><b>${c.ind !== false ? '◉' : '○'} Под постом: «Баки · игрив → задумчив»</b><small>когда настроение сменилось</small></span></button>
        ${A.sec('Сколько за ответ')}
        <div class="lf-field"><label>У одного персонажа (если у него не своё)</label><div class="lf-chips wrap">${[0, 1, 2, 3, 4].map(n => `<button class="lf-chip${int(c.max, 2) === n ? ' on' : ''}" data-act="ist-gmax" data-v="${n}">${n}</button>`).join('')}</div></div>
        <div class="lf-field"><label>Всего на ответ — потолок</label><div class="lf-chips wrap">${[1, 2, 3, 4, 6].map(n => `<button class="lf-chip${int(c.cap, 3) === n ? ' on' : ''}" data-act="ist-cap" data-v="${n}">${n}</button>`).join('')}</div></div>
        ${A.sec('Свои настроения', own.length ? String(own.length) : '')}
        ${own.length ? `<div class="lf-list">${own.map(m => `<button class="lf-row lf-ist-row" data-act="ist-mood-edit" data-mood="${esc(m.id)}">${icon(m.icon)}<span><b>${esc(m.name)}</b><small>${esc(m.cond || '')}</small></span></button>`).join('')}</div>` : '<div class="lf-hint">Пока только настроения Life. Свои — по гайду: «Любопытен», «Тепло», «Смущён», «Настороже»… Их ставит Летописец или метка ответа, и они видны во «Внутри».</div>'}
        <div class="lf-actions"><button class="lf-btn" data-act="ist-mood-new">${icon('plus')} Своё настроение</button><button class="lf-btn" data-act="ist-start-moods">🌱 Настроения из гайда</button></div>`);
}

function starterSheet(who) {
    const rows = moodsFor(who).filter(m => STARTERS[m.id]).map(m => `<button class="lf-row lf-ist-row" data-act="ist-start-add" data-name="${esc(who)}" data-mood="${esc(m.id)}">${icon(m.icon)}<span><b>${esc(m.label)}</b><small>${STARTERS[m.id].length} заготовок: ${esc(STARTERS[m.id].map(x => x.t).join(', '))}</small></span></button>`).join('');
    const extra = STARTER_MOODS.map((m, k) => `<button class="lf-row lf-ist-row" data-act="ist-start-mood" data-name="${esc(who)}" data-v="${k}">${icon(m.icon)}<span><b>${esc(fem(who) && m.nameF ? m.nameF : m.name)} <small>своё настроение</small></b><small>${esc(m.cond)} ${m.items.length} заготовки</small></span></button>`).join('');
    A.openSheet(`🌱 Заготовки — ${esc(localName(who))}`, `
        <div class="lf-hint">Набор по гайду, по-русски: тап — добавить как есть. «✨ Подогнать под него» — машина перепишет их под его характер, речь и привычки (умная модель).</div>
        <div class="lf-list">${rows}</div>
        ${A.sec('Свои настроения из гайда')}
        <div class="lf-list">${extra}</div>
        <button class="lf-btn primary full" data-act="ist-start-all" data-name="${esc(who)}">${icon('plus')} Добавить всё как есть</button>
        <button class="lf-btn full" data-act="ist-start-fit" data-name="${esc(who)}">${icon('sparkles')} Подогнать под него</button>`);
}

let ccmCache = null;
function ccmSheet(who, P0) {
    ccmCache = P0;
    A.openSheet(`⚗ Из Character Chemistry → ${esc(localName(who))}`, `
        <div class="lf-hint">Беру только режимы не про близость (Playful, Curious, Warm… — свои режимы CCM). Флирт, Spicy, Sex и Aftercare — это Будуар: их он забирает у себя (Будуар → 📚 → ⚗).</div>
        ${P0.length ? `<div class="lf-list">${P0.map((ch, k) => `<button class="lf-row lf-ist-row" data-act="ist-ccm-take" data-name="${esc(who)}" data-v="${k}"><span><b>${esc(ch.name)}</b><small>${esc(ch.modes.map(md => `${md.def.name || md.def.id} (${md.prompts.length})`).join(', '))}</small></span></button>`).join('')}</div>` : '<div class="lf-empty small">Режимов не про близость там нет.</div>'}`);
}
function pickJson(cb) {
    try {
        const inp = document.createElement('input');
        inp.type = 'file';
        inp.accept = 'application/json,.json';
        inp.onchange = async () => { try { const f = inp.files?.[0]; if (f) cb(JSON.parse(await f.text())); } catch (e) { A.toast?.('warning', `Не прочитала файл: ${e.message}`, TITLE); } };
        inp.click();
    } catch (e) { console.warn('[Life] инстинкты: файл', e); }
}

// ───────────── клики ─────────────

export async function instClick(act, el) {
    if (!act.startsWith('ist-') && !act.startsWith('ism-')) return false;
    const c = cfg();
    const who = el.dataset.name ? (aiChars().find(n => A.sameName(n, el.dataset.name)) || A.canonName(el.dataset.name)) : ui.who;
    const mood = el.dataset.mood || ui.mood;
    const box = el.closest('.lf-sheet') || document;
    const val = (k) => String(box.querySelector(`[data-in="${k}"]`)?.value ?? '');
    const saveS = () => { A.saveSettings(); A.updatePrompt?.(); };
    const back = () => { if (ui.who) instSheet(ui.who, ui.mood); else A.closeSheet?.(); A.render?.(); };
    const find = () => (who ? items(who, mood).find(x => x.id === el.dataset.id) : null);
    switch (act) {
        case 'ist-on': c.on = c.on === false; saveS(); A.render?.(); if (box !== document) cfgSheet(); return true;
        case 'ist-open': instSheet(who, mood); return true;
        case 'ist-mood': instSheet(who, mood); return true;
        case 'ist-add': ui = { who, mood }; editSheet(who, mood, null); return true;
        case 'ist-edit': { const x = find(); if (x) { ui = { who, mood }; editSheet(who, mood, x); } return true; }
        case 'ist-tog': { const x = find(); if (x) { x.on = !x.on; saveS(); } if (box !== document) instSheet(who, mood); else A.render?.(); return true; }
        case 'ist-save': {
            const t = val('ist-t').trim();
            const x = val('ist-x').trim();
            if (x.length < 8) { A.toast?.('warning', 'Впиши импульс — одной фразой, с действием', TITLE, { timeOut: 2200 }); return true; }
            const to = moodFor(who, val('ist-mood')) ? val('ist-mood') : mood;
            const it = fixItem({ id: el.dataset.id || uid(), t: t || x.split(/[.,—]/)[0].slice(0, 40), x, s: val('ist-s'), c: val('ist-c'), on: true, src: 'me' });
            const from = items(who, mood);
            const old = from.find(y => y.id === el.dataset.id);
            if (old) { it.on = old.on; it.src = old.src === 'me' ? 'me' : `${old.src}`; from.splice(from.indexOf(old), 1); }
            items(who, to).push(it);
            ui = { who, mood: to };
            saveS(); back(); return true;
        }
        case 'ist-del': {
            const l = items(who, mood);
            const x = l.find(y => y.id === el.dataset.id);
            if (!x || !confirm(`Удалить инстинкт «${x.t || x.x.slice(0, 30)}»?`)) return true;
            l.splice(l.indexOf(x), 1);
            saveS(); back(); return true;
        }
        case 'ist-max': { const v = el.dataset.v; P(who).max = v === '' ? null : clamp(int(v, 2), 0, 6); saveS(); instSheet(who, mood); return true; }
        case 'ist-lname': {
            const m = M();
            if (!m.instNames || typeof m.instNames !== 'object') m.instNames = {};
            const v = str(val('ist-lname'), 40);
            if (v && v !== short(who)) m.instNames[A.canonName(who)] = v; else delete m.instNames[A.canonName(who)];
            backup(); A.paintSoon?.(); instSheet(who, mood); return true;
        }
        case 'ist-cfg': cfgSheet(); return true;
        case 'ist-src': c.src = el.dataset.v === 'tag' ? 'tag' : 'chron'; saveS(); cfgSheet(); return true;
        case 'ist-ind': c.ind = c.ind === false; saveS(); A.paintSoon?.(); cfgSheet(); return true;
        case 'ist-gmax': c.max = clamp(int(el.dataset.v, 2), 0, 6); saveS(); cfgSheet(); return true;
        case 'ist-cap': c.cap = clamp(int(el.dataset.v, 3), 1, 12); saveS(); cfgSheet(); return true;
        case 'ist-mood-new': moodSheet('', ''); if (who) ui.who = who; return true;
        case 'ist-mood-edit': moodSheet(mood, el.dataset.name ? who : ''); return true;
        case 'ism-ico': {
            box.querySelectorAll('.lf-ico-grid button').forEach(b => b.classList.toggle('on', b === el));
            const h = box.querySelector('[data-in="ism-icon"]');
            if (h) h.value = el.dataset.v;
            return true;
        }
        case 'ism-save': {
            const id = el.dataset.mood;
            const name = str(val('ism-name'), 40);
            const cond = str(val('ism-cond'), 300);
            const ic = ICON_NAMES.includes(val('ism-icon')) ? val('ism-icon') : 'star';
            if (el.dataset.name && id) {
                const o = P(who).over[id] || {};
                const base = moodsAll().find(m => m.id === id);
                o.name = name && name !== base?.name ? name : '';
                o.cond = cond;
                o.icon = ic !== base?.icon ? ic : '';
                for (const k of ['name', 'cond', 'icon']) if (!o[k]) delete o[k];
                if (Object.keys(o).length) P(who).over[id] = o; else delete P(who).over[id];
            } else if (id && c.moods[id]) {
                if (!name) { A.toast?.('warning', 'Назови настроение', TITLE, { timeOut: 2000 }); return true; }
                Object.assign(c.moods[id], { name, nameF: str(val('ism-namef'), 40), cond, icon: ic });
            } else {
                if (!name) { A.toast?.('warning', 'Назови настроение', TITLE, { timeOut: 2000 }); return true; }
                const nid = ensureMood(name, ic, cond, val('ism-namef'));
                if (nid && c.moods[nid]) Object.assign(c.moods[nid], { cond, icon: ic });
                if (ui.who) ui.mood = nid || ui.mood;
            }
            saveS(); back(); return true;
        }
        case 'ism-off': { const o = P(who).over[mood] || (P(who).over[mood] = {}); o.off = !o.off; if (!o.off) delete o.off; if (!Object.keys(o).length) delete P(who).over[mood]; saveS(); instSheet(who, mood); return true; }
        case 'ism-reset': delete P(who).over[mood]; saveS(); instSheet(who, mood); return true;
        case 'ism-del': {
            const id = el.dataset.mood;
            if (!c.moods[id] || !confirm(`Удалить настроение «${c.moods[id].name}»? Инстинкты на него у персонажей останутся, но не будут уходить.`)) return true;
            delete c.moods[id];
            saveS(); if (ui.who) { ui.mood = 'calm'; instSheet(ui.who, 'calm'); } else cfgSheet(); return true;
        }
        case 'ist-start': ui.who = who; starterSheet(who); return true;
        case 'ist-start-add': { const n = addItems(who, mood, STARTERS[mood] || [], 'me'); saveS(); A.toast?.('success', n ? `Добавила ${n}` : 'Уже всё есть', TITLE, { timeOut: 1800 }); instSheet(who, mood); return true; }
        case 'ist-start-mood': {
            const m = STARTER_MOODS[int(el.dataset.v, -1)];
            if (!m) return true;
            const id = ensureMood(m.name, m.icon, m.cond, m.nameF);
            const n = id ? addItems(who, id, m.items, 'me') : 0;
            saveS(); A.toast?.('success', `«${m.name}»: +${n}`, TITLE, { timeOut: 1800 }); instSheet(who, id || mood); return true;
        }
        case 'ist-start-moods': { for (const m of STARTER_MOODS) ensureMood(m.name, m.icon, m.cond, m.nameF); saveS(); cfgSheet(); return true; }
        case 'ist-start-all': {
            let n = 0;
            for (const [id, l] of Object.entries(STARTERS)) if (moodFor(who, id)) n += addItems(who, id, l, 'me');
            saveS(); A.toast?.('success', `Добавила ${n}`, TITLE, { timeOut: 1800 }); instSheet(who, curMood(who)); return true;
        }
        case 'ist-start-fit':
        case 'ist-machine': {
            const seed = act === 'ist-start-fit' ? Object.entries(STARTERS).map(([id, l]) => `${id}: ${l.map(x => `«${x.t}» ${x.x}`).join(' | ')}`).join('\n') : null;
            const only = act === 'ist-machine' && el.dataset.v === 'one' ? [mood] : act === 'ist-start-fit' ? Object.keys(STARTERS).filter(id => moodFor(who, id)) : [];
            A.toast?.('info', 'Машина пишет инстинкты…', TITLE, { timeOut: 2500 });
            try {
                const n = await machine(who, only, seed);
                saveS();
                A.toast?.('success', n ? `Новых: ${n}` : 'Нового не придумала', TITLE, { timeOut: 2200 });
            } catch (e) { A.toast?.('warning', `Машина не ответила: ${e.message}`, TITLE, { timeOut: 4000 }); }
            instSheet(who, mood); return true;
        }
        case 'ist-check': {
            A.toast?.('info', 'Сверяю с чек-листом гайда…', TITLE, { timeOut: 2500 });
            try {
                const res = await aiCheck(who, mood);
                const bad = res.filter(r => !r.ok);
                const l = items(who, mood);
                A.openSheet(`${icon('check')} Проверка — ${esc(moodFor(who, mood)?.label || '')}`, `
                    ${bad.length ? bad.map(r => { const x = l.find(y => y.id === r.id); return `<div class="lf-ist-fix"><b>${esc(x?.t || '')}</b><small>⚠ ${esc(r.why)}</small><span>было: ${esc(x?.x || '')}</span>${r.fix ? `<span>стало: <b>${esc(r.fix)}</b></span><button class="lf-btn" data-act="ist-fix" data-name="${esc(who)}" data-mood="${esc(mood)}" data-id="${esc(r.id)}" data-v="${esc(r.fix)}">${icon('check')} Заменить</button>` : ''}</div>`; }).join('')
                        : '<div class="lf-empty small">Всё по чек-листу: он начинает сам, шаг подстраивается под сцену, её решения — её.</div>'}
                    <button class="lf-btn ghost full" data-act="ist-open" data-name="${esc(who)}" data-mood="${esc(mood)}">← К инстинктам</button>`);
            } catch (e) { A.toast?.('warning', `Проверка не ответила: ${e.message}`, TITLE, { timeOut: 4000 }); }
            return true;
        }
        case 'ist-fix': { const x = find(); if (x && el.dataset.v) { x.x = str(el.dataset.v, 400); saveS(); el.closest('.lf-ist-fix')?.remove(); } return true; }
        case 'ist-ccm': {
            const here = ccmHere();
            const go = (j) => { const p0 = ccmParse(j); if (!p0) { A.toast?.('warning', 'Это не Character Chemistry', TITLE); return; } ccmSheet(who, p0); };
            if (here && confirm('Взять из Character Chemistry этой Таверны? (Отмена — выбрать файл экспорта)')) go(here); else pickJson(go);
            return true;
        }
        case 'ist-ccm-take': {
            const ch = ccmCache?.[int(el.dataset.v, -1)];
            if (!ch) return true;
            let n = 0;
            for (const md of ch.modes) for (const pr of md.prompts) n += takeCcm(who, md.def, pr);
            saveS(); A.toast?.('success', `«${ch.name}» → ${short(who)}: +${n}`, TITLE, { timeOut: 2200 }); instSheet(who, curMood(who)); return true;
        }
        default: return false;
    }
}
